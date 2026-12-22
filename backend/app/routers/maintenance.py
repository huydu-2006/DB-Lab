"""Pitch maintenance windows (Admin only)."""

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, NaiveDatetime, model_validator
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.security import require_role
from app.db.scheduling import fetch_field
from app.db.session import engine

router = APIRouter(
    prefix="/api/maintenance", tags=["maintenance"], dependencies=[Depends(require_role("ADMIN"))]
)

_SELECT = (
    "SELECT m.maintenance_id, m.field_id, f.name AS field_name, m.start_datetime, "
    "       m.end_datetime, m.description, m.cost "
    "FROM MAINTENANCE_LOGS m JOIN FIELDS f ON f.field_id = m.field_id "
)


class MaintenanceCreateIn(BaseModel):
    """Times are Vietnam wall-clock times without an offset, e.g. 2026-12-24T08:00."""

    model_config = ConfigDict(extra="forbid")
    field_id: int
    start_datetime: NaiveDatetime
    end_datetime: NaiveDatetime
    description: str | None = Field(default=None, max_length=500)
    cost: Decimal = Field(default=Decimal(0), ge=0, max_digits=12, decimal_places=2)

    @model_validator(mode="after")
    def check_window(self):
        if self.end_datetime <= self.start_datetime:
            raise ValueError("end_datetime must be after start_datetime")
        return self


def _payload(row) -> dict:
    return {
        "id": row["maintenance_id"],
        "field_id": row["field_id"],
        "field_name": row["field_name"],
        "start_datetime": row["start_datetime"].isoformat(),
        "end_datetime": row["end_datetime"].isoformat(),
        "description": row["description"],
        "cost": float(row["cost"]),
    }


@router.get("")
async def list_maintenance(field_id: int | None = None) -> list[dict]:
    """All windows, newest first; optionally for one pitch."""
    where = "" if field_id is None else "WHERE m.field_id = :fid "
    params = {} if field_id is None else {"fid": field_id}
    with engine.connect() as conn:
        rows = conn.execute(
            text(_SELECT + where + "ORDER BY m.start_datetime DESC, m.maintenance_id DESC"), params
        ).mappings().all()
    return [_payload(row) for row in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_maintenance(payload: MaintenanceCreateIn) -> dict:
    """Close a pitch for a period; refused while an active booking falls inside it."""
    try:
        with engine.begin() as conn:
            # The pitch lock serializes this with create_booking and with other windows.
            if fetch_field(conn, payload.field_id, lock=True) is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Field not found")
            conn.execute(
                text("INSERT INTO MAINTENANCE_LOGS (field_id, start_datetime, end_datetime, description, cost) "
                     "VALUES (:field_id, :start_datetime, :end_datetime, :description, :cost)"),
                payload.model_dump(),
            )
            row = conn.execute(
                text(_SELECT + "WHERE m.maintenance_id = "
                     "(SELECT MAX(maintenance_id) FROM MAINTENANCE_LOGS WHERE field_id = :fid)"),
                {"fid": payload.field_id},
            ).mappings().one()
            return _payload(row)
    except DBAPIError as exc:
        if "Slot conflict" not in str(exc.orig):
            raise
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Slot conflict: an active booking overlaps this maintenance window",
        ) from exc


@router.delete("/{maintenance_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_maintenance(maintenance_id: int) -> None:
    """Remove a window, which reopens its slots."""
    with engine.begin() as conn:
        found = conn.execute(
            text("SELECT 1 FROM MAINTENANCE_LOGS WITH (UPDLOCK, HOLDLOCK) WHERE maintenance_id = :mid"),
            {"mid": maintenance_id},
        ).scalar()
        if found is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Maintenance window not found")
        conn.execute(
            text("DELETE FROM MAINTENANCE_LOGS WHERE maintenance_id = :mid"), {"mid": maintenance_id}
        )
