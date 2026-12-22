"""Pitch, price and availability endpoints (public reading, Admin writing)."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, IntegrityError

from app.core.clock import now_vn
from app.core.security import require_role
from app.db.scheduling import fetch_field, slot_states
from app.db.session import engine

router = APIRouter(prefix="/api/fields", tags=["fields"])


AMENITIES = {
    "FLOODLIGHTS": "Floodlights",
    "CHANGING_ROOMS": "Changing rooms",
    "PARKING": "Parking",
    "SHOWERS": "Showers",
    "CAFE": "Café",
    "FREE_WIFI": "Free Wi-Fi",
    "EQUIPMENT_HIRE": "Equipment hire",
    "FIRST_AID": "First aid",
}
# The one venue (SPEC 8.2): every court has this address.
VENUE = {
    "address": "88 Phan Đăng Lưu, Bình Thạnh",
    "district": "Bình Thạnh",
    "latitude": Decimal("10.803300"),
    "longitude": Decimal("106.687000"),
}

CourtName = Annotated[str, Field(pattern=r"^BK-88 Arena – Court [1-9]\d{0,3}$")]
GridTime = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):(00|30)$")]
Price = Annotated[Decimal, Field(ge=1000, max_digits=12, decimal_places=2)]
Amenity = Literal[tuple(AMENITIES)]


class FieldCreateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: CourtName
    field_type: Literal["5v5", "7v7", "11v11"]
    surface_type: Literal["ARTIFICIAL_TURF", "NATURAL_GRASS"]
    base_price_per_hour: Price
    amenities: list[Amenity] = []
    open_time: GridTime
    close_time: GridTime


class FieldUpdateIn(BaseModel):
    """Only the fields that are sent change; the defaults below are never written."""

    model_config = ConfigDict(extra="forbid")
    name: CourtName = ""
    field_type: Literal["5v5", "7v7", "11v11"] = "5v5"
    surface_type: Literal["ARTIFICIAL_TURF", "NATURAL_GRASS"] = "ARTIFICIAL_TURF"
    base_price_per_hour: Price = Decimal(0)
    amenities: list[Amenity] = []
    open_time: GridTime = ""
    close_time: GridTime = ""
    status: Literal["ACTIVE", "MAINTENANCE", "INACTIVE"] = "ACTIVE"


class PriceRuleIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    day_of_week: int = Field(ge=0, le=6)  # 0 = Sunday
    start_time: GridTime
    end_time: GridTime
    price_per_hour: Price
    label: Literal["OFF_PEAK", "PEAK", "WEEKEND"]

    @model_validator(mode="after")
    def check_window(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time must be after start_time")
        return self


def _field_payload(row: dict) -> dict:
    return {
        "id": row["field_id"],
        "name": row["name"],
        "address": row["address"],
        "district": row["district"],
        # WGS-84 coordinates for map links; NULL when unknown (frontend then
        # links by address text).
        "latitude": float(row["latitude"]) if row["latitude"] is not None else None,
        "longitude": float(row["longitude"]) if row["longitude"] is not None else None,
        "type": {"5v5": "5-a-side", "7v7": "7-a-side", "11v11": "11-a-side"}.get(
            row["field_type"], row["field_type"]
        ),
        "surface": {
            "ARTIFICIAL_TURF": "Artificial turf",
            "NATURAL_GRASS": "Natural grass",
        }.get(row["surface_type"], row["surface_type"]),
        "basePricePerHour": float(row["base_price_per_hour"]),
        "rating": float(row["rating"]),
        "reviews": int(row["review_count"]),
        "amenities": [
            AMENITIES[token.strip()]
            for token in (row["amenities"] or "").split(",")
            if token.strip()
        ],
        "openAt": row["open_time"],
        "closeAt": row["close_time"],
        "status": row["status"],
    }


@router.get("")
async def list_fields(
    field_type: str | None = Query(default=None, pattern="^(5v5|7v7|11v11)$"),
    status_filter: str | None = Query(default=None, alias="status"),
) -> list[dict]:
    """List pitches with optional type/status filters (public)."""
    query = (
        "SELECT field_id, name, address, district, latitude, longitude, "
        "       field_type, surface_type, "
        "       base_price_per_hour, rating, review_count, amenities, "
        "       CONVERT(varchar(5), open_time, 108) AS open_time, "
        "       CONVERT(varchar(5), close_time, 108) AS close_time, status "
        "FROM FIELDS WHERE (:t IS NULL OR field_type = :t) "
        "  AND (:s IS NULL OR status = :s) ORDER BY field_id"
    )
    params = {"t": field_type, "s": status_filter}
    with engine.connect() as conn:
        rows = conn.execute(text(query), params).mappings().all()
    return [_field_payload(dict(row)) for row in rows]


@router.get("/availability")
async def fields_availability(day: date = Query(alias="date")) -> list[dict]:
    """Free/total slot counts and per-slot states for every ACTIVE field on a date (public)."""
    with engine.connect() as conn:
        fields = conn.execute(
            text(
                "SELECT field_id FROM FIELDS "
                "WHERE status = 'ACTIVE' ORDER BY field_id"
            )
        ).scalars().all()
        summary = []
        for field_id in fields:
            slots = slot_states(conn, field_id, day)
            summary.append(
                {
                    "field_id": field_id,
                    "free": sum(1 for slot in slots if slot["state"] == "free"),
                    "total": len(slots),
                    # One entry per 30-minute slot, in grid order, for the pitch card's day strip and live rates.
                    "states": [slot["state"] for slot in slots],
                    "prices": [slot["price_per_hour"] for slot in slots],
                }
            )
    return summary


@router.get("/{field_id}/availability")
async def field_availability(
    field_id: int,
    day: date = Query(alias="date"),
    include_running: bool = Query(default=False),
) -> dict:
    """30-minute slot grid with states and prices for one pitch/date (public)."""
    with engine.connect() as conn:
        field = fetch_field(conn, field_id)
        if field is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Field not found")
        slots = slot_states(conn, field_id, day, include_running=include_running)
    return {
        "field_id": field_id,
        "date": day.isoformat(),
        "openAt": field["open_time"],
        "closeAt": field["close_time"],
        "slots": slots,
    }


def _load_field(conn, field_id: int) -> dict:
    row = conn.execute(
        text("SELECT * FROM FIELDS WHERE field_id = :fid"), {"fid": field_id}
    ).mappings().one()
    times = {key: row[key].strftime("%H:%M") for key in ("open_time", "close_time")}
    return _field_payload({**row, **times})


def _name_conflict(exc: IntegrityError) -> HTTPException:
    if "UQ_FIELDS_name" not in str(exc.orig):
        raise exc
    return HTTPException(status.HTTP_409_CONFLICT, detail="A pitch with this name already exists")


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_field(
    payload: FieldCreateIn, user: dict = Depends(require_role("ADMIN"))  # noqa: ARG001
) -> dict:
    """Add a court with the venue's address and the standard price tiers."""
    if payload.close_time <= payload.open_time:
        raise HTTPException(422, detail="close_time must be after open_time")
    values = {**payload.model_dump(), **VENUE, "amenities": ",".join(dict.fromkeys(payload.amenities))}
    try:
        with engine.begin() as conn:
            field_id = conn.execute(
                text(
                    f"INSERT INTO FIELDS ({', '.join(values)}) OUTPUT INSERTED.field_id "
                    f"VALUES ({', '.join(':' + key for key in values)})"
                ),
                values,
            ).scalar_one()
            # Same tiers as 02_seed.sql: prime from 17:00 (+15%, weekend +25%), weekend day +10%.
            conn.execute(
                text(
                    "INSERT INTO PRICING_RULES (field_id, day_of_week, start_time, end_time, price_per_hour, label) "
                    "SELECT f.field_id, d.dow, w.start_time, w.end_time, "
                    "       ROUND(f.base_price_per_hour * CASE WHEN d.dow IN (0, 6) THEN w.weekend ELSE w.weekday END, -3), "
                    "       CASE WHEN w.weekday > 1 THEN 'PEAK' WHEN d.dow IN (0, 6) THEN 'WEEKEND' ELSE 'OFF_PEAK' END "
                    "FROM FIELDS f "
                    "CROSS JOIN (VALUES (0),(1),(2),(3),(4),(5),(6)) AS d(dow) "
                    "CROSS APPLY (VALUES "
                    "  (f.open_time, CASE WHEN f.close_time < '17:00' THEN f.close_time ELSE CAST('17:00' AS TIME) END, 1.00, 1.10), "
                    "  (CASE WHEN f.open_time > '17:00' THEN f.open_time ELSE CAST('17:00' AS TIME) END, f.close_time, 1.15, 1.25) "
                    ") AS w(start_time, end_time, weekday, weekend) "
                    "WHERE f.field_id = :fid AND w.start_time < w.end_time"
                ),
                {"fid": field_id},
            )
            return _load_field(conn, field_id)
    except IntegrityError as exc:
        raise _name_conflict(exc) from exc


@router.patch("/{field_id}")
async def update_field(
    field_id: int, payload: FieldUpdateIn, user: dict = Depends(require_role("ADMIN"))  # noqa: ARG001
) -> dict:
    """Edit or deactivate a court. A new base price scales the court's price rules with it."""
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(422, detail="Send at least one field to change")
    if "amenities" in changes:
        changes["amenities"] = ",".join(dict.fromkeys(changes["amenities"]))
    try:
        with engine.begin() as conn:
            current = fetch_field(conn, field_id, lock=True)
            if current is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Field not found")
            after = {**current, **changes}
            if after["close_time"] <= after["open_time"]:
                raise HTTPException(422, detail="close_time must be after open_time")
            now = now_vn()
            stranded = conn.execute(
                text(
                    "SELECT COUNT(*) FROM BOOKINGS WITH (UPDLOCK, HOLDLOCK) "
                    "WHERE field_id = :fid AND status IN ('PENDING', 'CONFIRMED') "
                    "  AND (booking_date > :today OR (booking_date = :today AND end_time > CONVERT(time, :now))) "
                    "  AND (:status <> 'ACTIVE' OR start_time < CONVERT(time, :open) OR end_time > CONVERT(time, :close))"
                ),
                {"fid": field_id, "today": now.date(), "now": now.strftime("%H:%M"),
                 "status": after["status"], "open": after["open_time"], "close": after["close_time"]},
            ).scalar_one()
            if stranded and changes.keys() & {"status", "open_time", "close_time"}:
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    detail=f"{stranded} upcoming booking(s) on this pitch conflict with the change; cancel them first",
                )
            conn.execute(
                text(f"UPDATE FIELDS SET {', '.join(f'{key} = :{key}' for key in changes)} WHERE field_id = :fid"),
                {**changes, "fid": field_id},
            )
            old, new = current["base_price_per_hour"], after["base_price_per_hour"]
            if new != old and old > 0:
                conn.execute(
                    text("UPDATE PRICING_RULES SET price_per_hour = ROUND(price_per_hour * :new / :old, -3) "
                         "WHERE field_id = :fid"),
                    {"new": new, "old": old, "fid": field_id},
                )
            return _load_field(conn, field_id)
    except IntegrityError as exc:
        raise _name_conflict(exc) from exc


def _price_rules(conn, field_id: int) -> list[dict]:
    rows = conn.execute(
        text("SELECT rule_id, day_of_week, start_time, end_time, price_per_hour, label "
             "FROM PRICING_RULES WHERE field_id = :fid ORDER BY day_of_week, start_time"),
        {"fid": field_id},
    ).mappings().all()
    return [
        {
            "id": r["rule_id"],
            "day_of_week": r["day_of_week"],
            "start_time": r["start_time"].strftime("%H:%M"),
            "end_time": r["end_time"].strftime("%H:%M"),
            "price_per_hour": float(r["price_per_hour"]),
            "label": r["label"],
        }
        for r in rows
    ]


@router.get("/{field_id}/pricing")
async def list_price_rules(field_id: int) -> list[dict]:
    """Weekly price windows of one court (public). Uncovered slots use the base price."""
    with engine.connect() as conn:
        if fetch_field(conn, field_id) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Field not found")
        return _price_rules(conn, field_id)


@router.put("/{field_id}/pricing")
async def replace_price_rules(
    field_id: int,
    rules: list[PriceRuleIn],
    user: dict = Depends(require_role("ADMIN")),  # noqa: ARG001
) -> list[dict]:
    """Replace a court's whole price table. Existing bookings keep their price."""
    try:
        with engine.begin() as conn:
            if fetch_field(conn, field_id, lock=True) is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Field not found")
            conn.execute(text("DELETE FROM PRICING_RULES WHERE field_id = :fid"), {"fid": field_id})
            for rule in rules:
                conn.execute(
                    text("INSERT INTO PRICING_RULES (field_id, day_of_week, start_time, end_time, "
                         "                           price_per_hour, label) "
                         "VALUES (:fid, :day_of_week, :start_time, :end_time, :price_per_hour, :label)"),
                    {**rule.model_dump(), "fid": field_id},
                )
            return _price_rules(conn, field_id)
    except DBAPIError as exc:
        if "Pricing conflict" not in str(exc.orig):
            raise
        raise HTTPException(422, detail="Two price windows overlap on the same day") from exc


services_router = APIRouter(prefix="/api/services", tags=["services"])


@services_router.get("")
async def list_services(active_only: bool = True) -> list[dict]:
    """Add-on matchday service catalogue (public)."""
    query = (
        "SELECT service_id, name, unit, unit_price, stock_quantity, is_active "
        "FROM SERVICES ORDER BY service_id"
    )
    with engine.connect() as conn:
        rows = [dict(r) for r in conn.execute(text(query)).mappings().all()]
    if active_only:
        rows = [r for r in rows if r["is_active"]]
    return [
        {
            "id": r["service_id"],
            "name": r["name"],
            "unit": r["unit"],
            "unitPrice": float(r["unit_price"]),
            "stock": int(r["stock_quantity"]),
        }
        for r in rows
    ]
