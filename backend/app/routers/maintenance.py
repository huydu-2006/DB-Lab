"""Admin maintenance schedule management (MAINTENANCE_LOGS).

Defense in depth mirrors the booking overlap flow:
1. `SELECT ... WITH (UPDLOCK, HOLDLOCK)` checks active `BOOKINGS` inside
   `engine.begin()` and returns HTTP 409 naming the conflicting booking;
2. `trg_maintenance_no_booking_overlap` rejects any concurrent overlap at the
   database layer (THROW 50001, also mapped to HTTP 409 here).
"""

from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError, SQLAlchemyError

from app.core.clock import APP_TIME_ZONE
from app.core.security import require_role
from app.db.scheduling import fetch_field
from app.db.session import engine

router = APIRouter(prefix="/api/maintenance", tags=["maintenance"])


def _to_vn_naive(dt: datetime) -> datetime:
    """Normalize input datetimes to Vietnam local wall-clock (naive DATETIME2)."""
    if dt.tzinfo is not None:
        return dt.astimezone(APP_TIME_ZONE).replace(tzinfo=None)
    return dt


class MaintenanceCreateIn(BaseModel):
    field_id: int
    start_datetime: datetime
    end_datetime: datetime
    description: str | None = Field(default=None, max_length=500)
    cost: Decimal = Field(default=Decimal("0"), ge=0, max_digits=12, decimal_places=2)

    @model_validator(mode="after")
    def validate_window(self) -> "MaintenanceCreateIn":
        self.start_datetime = _to_vn_naive(self.start_datetime)
        self.end_datetime = _to_vn_naive(self.end_datetime)
        if self.end_datetime <= self.start_datetime:
            raise ValueError("end_datetime must be after start_datetime")
        if self.description is not None:
            cleaned = self.description.strip()
            self.description = cleaned or None
        return self


def _maintenance_payload(row: dict) -> dict:
    return {
        "id": int(row["maintenance_id"]),
        "field_id": int(row["field_id"]),
        "field_name": row["field_name"],
        "start_datetime": row["start_datetime"].isoformat(timespec="seconds"),
        "end_datetime": row["end_datetime"].isoformat(timespec="seconds"),
        "description": row["description"],
        "cost": float(row["cost"] or 0),
    }


def _select_maintenance_sql() -> str:
    return (
        "SELECT m.maintenance_id, m.field_id, f.name AS field_name, "
        "       m.start_datetime, m.end_datetime, m.description, m.cost "
        "FROM MAINTENANCE_LOGS m "
        "JOIN FIELDS f ON f.field_id = m.field_id "
    )


@router.get("")
async def list_maintenance(
    field_id: int | None = Query(default=None),
    _user: dict = Depends(require_role("ADMIN")),
) -> list[dict]:
    """List scheduled maintenance windows (Admin only)."""
    where = "WHERE m.field_id = :fid " if field_id is not None else ""
    params = {"fid": field_id} if field_id is not None else {}
    with engine.connect() as conn:
        rows = conn.execute(
            text(_select_maintenance_sql() + where + "ORDER BY m.start_datetime DESC, m.maintenance_id DESC"),
            params,
        ).mappings().all()
    return [_maintenance_payload(dict(row)) for row in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_maintenance(
    payload: MaintenanceCreateIn,
    _user: dict = Depends(require_role("ADMIN")),
) -> dict:
    """Schedule a pitch maintenance window (Admin only); 409 if an active booking overlaps."""
    with engine.begin() as conn:
        field = fetch_field(conn, payload.field_id, lock=True)
        if field is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Pitch not found")

        conflict = conn.execute(
            text(
                "SELECT TOP 1 booking_id, booking_date, "
                "       CONVERT(varchar(5), start_time, 108) AS start_time, "
                "       CONVERT(varchar(5), end_time, 108) AS end_time "
                "FROM BOOKINGS WITH (UPDLOCK, HOLDLOCK) "
                "WHERE field_id = :fid "
                "  AND status IN ('PENDING', 'CONFIRMED') "
                "  AND booking_date BETWEEN CAST(:start_dt AS DATE) AND CAST(:end_dt AS DATE) "
                "  AND DATEADD(DAY, DATEDIFF(DAY, 0, booking_date), CAST(start_time AS DATETIME2)) < :end_dt "
                "  AND DATEADD(DAY, DATEDIFF(DAY, 0, booking_date), CAST(end_time AS DATETIME2)) > :start_dt "
                "ORDER BY booking_date, start_time"
            ),
            {
                "fid": payload.field_id,
                "start_dt": payload.start_datetime,
                "end_dt": payload.end_datetime,
            },
        ).mappings().first()
        if conflict is not None:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=(
                    f"Slot conflict: booking BK-{conflict['booking_id']} "
                    f"({conflict['booking_date']} {conflict['start_time']}–{conflict['end_time']}) "
                    "overlaps this maintenance window"
                ),
            )

        try:
            # OUTPUT INSERTED fails on MAINTENANCE_LOGS because of trg_maintenance_no_booking_overlap
            # (SQL Server error 334), so we re-select the inserted row inside the same transaction.
            conn.execute(
                text(
                    "INSERT INTO MAINTENANCE_LOGS "
                    "  (field_id, start_datetime, end_datetime, description, cost) "
                    "VALUES (:fid, :start_dt, :end_dt, :desc, :cost)"
                ),
                {
                    "fid": payload.field_id,
                    "start_dt": payload.start_datetime,
                    "end_dt": payload.end_datetime,
                    "desc": payload.description,
                    "cost": payload.cost,
                },
            )
            maintenance_id = conn.execute(
                text(
                    "SELECT TOP 1 maintenance_id FROM MAINTENANCE_LOGS "
                    "WHERE field_id = :fid AND start_datetime = :start_dt "
                    "  AND end_datetime = :end_dt "
                    "ORDER BY maintenance_id DESC"
                ),
                {
                    "fid": payload.field_id,
                    "start_dt": payload.start_datetime,
                    "end_dt": payload.end_datetime,
                },
            ).scalar()
        except (ProgrammingError, IntegrityError, SQLAlchemyError) as exc:
            message = str(exc)
            if "Slot conflict" in message or "50001" in message:
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    detail="Slot conflict: an active booking overlaps this maintenance window",
                ) from exc
            raise

        created = conn.execute(
            text(_select_maintenance_sql() + "WHERE m.maintenance_id = :mid"),
            {"mid": maintenance_id},
        ).mappings().one()
    return _maintenance_payload(dict(created))


@router.delete("/{maintenance_id}")
async def delete_maintenance(
    maintenance_id: int,
    _user: dict = Depends(require_role("ADMIN")),
) -> dict:
    """Delete a scheduled maintenance window (Admin only)."""
    with engine.begin() as conn:
        result = conn.execute(
            text("DELETE FROM MAINTENANCE_LOGS WHERE maintenance_id = :mid"),
            {"mid": maintenance_id},
        )
        if result.rowcount == 0:
            raise HTTPException(
                status.HTTP_404_NOT_FOUND, detail="Maintenance window not found"
            )
    return {"deleted": maintenance_id}
