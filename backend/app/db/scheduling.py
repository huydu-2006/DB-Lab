"""Scheduling domain helpers shared by the fields/booking routers.

Mirrors the frontend slot grid (booking.ts): a booking starts on any quarter
hour between the pitch's open/close times, prime-time pricing from PRICING_RULES, and the
half-open interval overlap predicate that the database triggers enforce.
"""

from datetime import date, datetime, timedelta

from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.core.clock import now_vn

SLOT_MINUTES = 15
MIN_BOOKING_MINUTES = 60
MAX_BOOKING_MINUTES = 180


def _fmt_time(value: object) -> str:
    return value.strftime("%H:%M") if hasattr(value, "strftime") else str(value)


def day_of_week_0_sunday(day: date) -> int:
    """Bookings/Pricing use 0=Sun..6=Sat (DB convention)."""
    return (day.weekday() + 1) % 7


def minutes_of(hhmm: str) -> int:
    hours, minutes = hhmm.split(":")
    return int(hours) * 60 + int(minutes)


def hhmm(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def build_slot_starts(open_at: str, close_at: str) -> list[int]:
    """Every slot start (minutes from midnight) in [open, close)."""
    open_min, close_min = minutes_of(open_at), minutes_of(close_at)
    return list(range(open_min, close_min - SLOT_MINUTES + 1, SLOT_MINUTES))


def fetch_field(conn: Connection, field_id: int, *, lock: bool = False) -> dict | None:
    source = "FIELDS WITH (UPDLOCK, HOLDLOCK)" if lock else "FIELDS"
    row = conn.execute(
        text(
            "SELECT field_id, name, address, district, field_type, surface_type, "
            "       base_price_per_hour, rating, review_count, amenities, "
            "       open_time, close_time, status "
            f"FROM {source} WHERE field_id = :fid"
        ),
        {"fid": field_id},
    ).mappings().first()
    if row is None:
        return None
    field = dict(row)
    field["open_time"] = _fmt_time(field["open_time"])
    field["close_time"] = _fmt_time(field["close_time"])
    field["amenities"] = field["amenities"] or ""
    return field


def slot_rates(conn: Connection, field_id: int, day: date, starts: list[int]) -> list[float]:
    """Hourly rate for each slot start: its PRICING_RULES window, else the base price."""
    base = conn.execute(
        text("SELECT base_price_per_hour FROM FIELDS WHERE field_id = :fid"),
        {"fid": field_id},
    ).scalar()
    rules = [
        (minutes_of(_fmt_time(row["start_time"])), minutes_of(_fmt_time(row["end_time"])),
         row["price_per_hour"])
        for row in conn.execute(
            text("SELECT start_time, end_time, price_per_hour FROM PRICING_RULES "
                 "WHERE field_id = :fid AND day_of_week = :dow"),
            {"fid": field_id, "dow": day_of_week_0_sunday(day)},
        ).mappings()
    ]
    return [
        float(next((price for opens, closes, price in rules
                    if opens <= start and start + SLOT_MINUTES <= closes), base))
        for start in starts
    ]


def occupied_intervals(
    conn: Connection, field_id: int, day: date
) -> tuple[list[tuple[datetime, datetime]], list[tuple[datetime, datetime, str | None]]]:
    """Return booking and maintenance intervals overlapping the date."""
    day_start = datetime.combine(day, datetime.min.time())
    day_end = day_start + timedelta(days=1)
    bookings = conn.execute(
        text(
            "SELECT start_time, end_time FROM BOOKINGS "
            "WHERE field_id = :fid AND booking_date = :d "
            "  AND status IN ('PENDING', 'CONFIRMED')"
        ),
        {"fid": field_id, "d": day},
    ).mappings().all()
    maintenance = conn.execute(
        text(
            "SELECT start_datetime, end_datetime, description FROM MAINTENANCE_LOGS "
            "WHERE field_id = :fid AND start_datetime < :day_end AND end_datetime > :day_start "
            "ORDER BY start_datetime"
        ),
        {"fid": field_id, "day_start": day_start, "day_end": day_end},
    ).mappings().all()
    return (
        [(datetime.combine(day, row["start_time"]), datetime.combine(day, row["end_time"]))
         for row in bookings],
        [(row["start_datetime"], row["end_datetime"], row.get("description"))
         for row in maintenance],
    )


def slot_states(
    conn: Connection, field_id: int, day: date, *, include_running: bool = False
) -> list[dict]:
    """Every slot with its state, optional maintenance reason, and per-hour price.

    When include_running=True (walk-in desk check-in), the slot currently in
    progress is evaluated against bookings and maintenance instead of "past".
    """
    field = fetch_field(conn, field_id)
    if field is None:
        return []
    taken, maintenance = occupied_intervals(conn, field_id, day)
    now = now_vn().replace(tzinfo=None)
    day_start = datetime.combine(day, datetime.min.time())

    slots = []
    starts = build_slot_starts(field["open_time"], field["close_time"])
    for minute, rate in zip(starts, slot_rates(conn, field_id, day, starts)):
        state = "free"
        reason: str | None = None
        slot_start = day_start + timedelta(minutes=minute)
        slot_end = slot_start + timedelta(minutes=SLOT_MINUTES)
        is_past = slot_end <= now if include_running else slot_start < now
        if is_past:
            state = "past"
        elif field["status"] == "MAINTENANCE":
            state = "maintenance"
            reason = "Pitch closed for maintenance"
        else:
            maint_hit = next(
                (
                    entry
                    for entry in maintenance
                    if slot_start < entry[1] and slot_end > entry[0]
                ),
                None,
            )
            if maint_hit is not None:
                state = "maintenance"
                desc = (maint_hit[2] or "").strip() if maint_hit[2] else ""
                reason = desc or None
            elif field["status"] != "ACTIVE" or any(
                slot_start < end and slot_end > start for start, end in taken
            ):
                state = "taken"

        slot_payload = {
            "start": hhmm(minute),
            "end": hhmm(minute + SLOT_MINUTES),
            "state": state,
            "price_per_hour": rate,
        }
        if state == "maintenance" and reason:
            slot_payload["reason"] = reason
        slots.append(slot_payload)
    return slots


def price_window(
    conn: Connection, field_id: int, day: date, start_hhmm: str, duration_minutes: int
) -> float:
    """Total pitch price for a booking window: each quarter hour at its own rate."""
    start = minutes_of(start_hhmm)
    starts = list(range(start, start + duration_minutes, SLOT_MINUTES))
    return round(sum(slot_rates(conn, field_id, day, starts)) * SLOT_MINUTES / 60)


def matching_maintenance(
    conn: Connection, field_id: int, day: date, start_hhmm: str, end_hhmm: str
) -> dict | None:
    day_start = datetime.combine(day, datetime.min.time())
    row = conn.execute(
        text("SELECT TOP 1 maintenance_id, start_datetime, end_datetime, description "
             "FROM MAINTENANCE_LOGS WITH (UPDLOCK, HOLDLOCK) "
             "WHERE field_id = :fid AND start_datetime < :day_end AND end_datetime > :day_start "
             "  AND start_datetime < :win_end AND end_datetime > :win_start "
             "ORDER BY start_datetime"),
        {
            "fid": field_id,
            "day_start": day_start,
            "day_end": day_start + timedelta(days=1),
            "win_start": datetime.combine(day, datetime.strptime(start_hhmm, "%H:%M").time()),
            "win_end": datetime.combine(day, datetime.strptime(end_hhmm, "%H:%M").time()),
        },
    ).mappings().first()
    return dict(row) if row is not None else None
