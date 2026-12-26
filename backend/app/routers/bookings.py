"""Transactional booking endpoints.

Concurrency (defense in depth, mirroring the DB triggers):
1. `SELECT ... WITH (UPDLOCK, HOLDLOCK)` serializes the overlap check per
   (field_id, booking_date) range until the INSERT commits;
2. `trg_bookings_no_overlap_ins` rejects anything that slips through
   (mapped to HTTP 409 here).

Service line items decrement `SERVICES.stock_quantity` in the same
transaction; the `trg_bsvc_recalc_*` triggers keep `service_amount` and the
computed `total_amount` in sync automatically.
"""

from datetime import date, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, ProgrammingError, SQLAlchemyError

from app.core.clock import now_vn
from app.core.security import get_current_user
from app.core.validation import PhoneStr
from app.db.scheduling import (
    MAX_BOOKING_MINUTES,
    MIN_BOOKING_MINUTES,
    SLOT_MINUTES,
    build_slot_starts,
    fetch_field,
    matching_maintenance,
    minutes_of,
    price_window,
)
from app.db.session import engine

router = APIRouter(prefix="/api/bookings", tags=["bookings"])

STATUS_TRANSITIONS = {
    "PENDING": {"CONFIRMED", "CANCELLED"},
    "CONFIRMED": {"COMPLETED", "NO_SHOW", "CANCELLED"},
}
BOOKING_WINDOW_DAYS = 14


class WalkInIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=150)
    phone: PhoneStr | None = None


class BookingCreateIn(BaseModel):
    field_id: int
    booking_date: date
    start_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    duration_minutes: int = Field(ge=MIN_BOOKING_MINUTES, le=MAX_BOOKING_MINUTES)
    walk_in: WalkInIn | None = None

    # must be a multiple of the slot grid
    def validate_grid(self) -> None:
        if self.duration_minutes % SLOT_MINUTES != 0:
            raise HTTPException(
                422,
                detail=f"duration_minutes must be a multiple of {SLOT_MINUTES}",
            )


class RecurringCreateIn(BookingCreateIn):
    weeks: int = Field(ge=2, le=12)


class StatusUpdateIn(BaseModel):
    status: str = Field(pattern="^(PENDING|CONFIRMED|COMPLETED|CANCELLED|NO_SHOW)$")


class ServiceAddIn(BaseModel):
    service_id: int
    quantity: int = Field(gt=0)


def _fmt_time(value: object) -> str:
    return value.strftime("%H:%M") if hasattr(value, "strftime") else str(value)


def _booking_payload(row: dict) -> dict:
    data = dict(row)
    for key in ("start_time", "end_time"):
        data[key] = _fmt_time(data[key])
    if isinstance(data.get("booking_date"), date):
        data["booking_date"] = data["booking_date"].isoformat()
    data["pitch_amount"] = float(data.get("pitch_amount") or 0)
    data["service_amount"] = float(data.get("service_amount") or 0)
    data["total_amount"] = float(data.get("total_amount") or 0)
    data["paid_amount"] = float(data.get("paid_amount") or 0)
    data["pending_deposit_amount"] = float(data.get("pending_deposit_amount") or 0)
    return data


def _booking_select(*, lock: bool = False) -> str:
    lock_hint = " WITH (UPDLOCK, HOLDLOCK)" if lock else ""
    return (
        "SELECT b.booking_id, b.user_id, COALESCE(b.walk_in_name, u.full_name) AS user_name, "
        "       b.walk_in_name, b.walk_in_phone, b.field_id, "
        "       f.name AS field_name, b.booking_date, b.start_time, b.end_time, "
        "       b.status, b.pitch_amount, b.service_amount, b.total_amount, b.notes, "
        "       COALESCE((SELECT SUM(CASE WHEN p.payment_type = 'REFUND' THEN -p.amount ELSE p.amount END) "
        "                 FROM PAYMENTS p WHERE p.booking_id = b.booking_id "
        "                 AND p.payment_status = 'PAID'), 0) AS paid_amount, "
        "       pending.amount AS pending_deposit_amount, pending.payment_method AS pending_deposit_method "
        f"FROM BOOKINGS b{lock_hint} "
        "JOIN USERS u ON u.user_id = b.user_id "
        "JOIN FIELDS f ON f.field_id = b.field_id "
        "OUTER APPLY (SELECT TOP 1 p.amount, p.payment_method FROM PAYMENTS p "
        "             WHERE p.booking_id = b.booking_id AND p.payment_type = 'DEPOSIT' "
        "             AND p.payment_status = 'PENDING' ORDER BY p.payment_id) pending "
    )


def _load_booking(conn, booking_id: int, *, lock: bool = False) -> dict | None:
    row = conn.execute(
        text(_booking_select(lock=lock) + "WHERE b.booking_id = :bid"),
        {"bid": booking_id},
    ).mappings().first()
    return _booking_payload(dict(row)) if row else None


def _load_services(conn, booking_id: int) -> list[dict]:
    rows = conn.execute(
        text(
            "SELECT bs.booking_service_id, bs.service_id, s.name AS service_name, "
            "       s.unit, bs.quantity, bs.unit_price_snapshot, bs.subtotal "
            "FROM BOOKING_SERVICES bs JOIN SERVICES s ON s.service_id = bs.service_id "
            "WHERE bs.booking_id = :bid ORDER BY bs.booking_service_id"
        ),
        {"bid": booking_id},
    ).mappings().all()
    return [
        {
            "id": r["booking_service_id"],
            "service_id": r["service_id"],
            "name": r["service_name"],
            "unit": r["unit"],
            "quantity": int(r["quantity"]),
            "unit_price": float(r["unit_price_snapshot"]),
            "subtotal": float(r["subtotal"]),
        }
        for r in rows
    ]


def _check_start(day: date, start_time: str, *, walk_in: bool = False, any_date: bool = False) -> None:
    """Reject past slots, and dates past the booking window unless any_date is set."""
    now = now_vn()
    start_at = datetime.combine(day, datetime.strptime(start_time, "%H:%M").time(), tzinfo=now.tzinfo)
    # Guests at the desk may take the slot that is running right now.
    earliest = now - timedelta(minutes=SLOT_MINUTES) if walk_in else now
    too_late = not any_date and day >= now.date() + timedelta(days=BOOKING_WINDOW_DAYS)
    if start_at < earliest or too_late:
        raise HTTPException(422,
                            detail="Choose a future slot within the next 14 calendar days")


def _insert_booking(conn, payload: BookingCreateIn, day: date, user: dict) -> dict:
    """Check, price and insert one booking inside the caller's transaction."""
    start = minutes_of(payload.start_time)
    end = start + payload.duration_minutes
    end_hhmm = f"{end // 60:02d}:{end % 60:02d}"

    field = fetch_field(conn, payload.field_id, lock=True)
    if field is None or field["status"] != "ACTIVE":
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            detail="Pitch not found or not active",
        )
    grid = build_slot_starts(field["open_time"], field["close_time"])
    if start not in grid:
        raise HTTPException(
            422,
            detail=f"start_time must be within the opening window "
                   f"{field['open_time']}–{field['close_time']} on the {SLOT_MINUTES}-minute grid",
        )
    if end > grid[-1] + SLOT_MINUTES:
        raise HTTPException(
            422,
            detail=f"The booking would run past closing time ({field['close_time']}).",
        )
    maint = matching_maintenance(conn, payload.field_id, day, payload.start_time, end_hhmm)
    if maint is not None:
        reason = (maint["description"] or "").strip()
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Slot conflict: the pitch is under maintenance in this window"
                   + (f" ({reason})" if reason else ""),
        )

    # serialize the range check against concurrent bookings
    conflict = conn.execute(
        text(
            "SELECT COUNT(1) FROM BOOKINGS WITH (UPDLOCK, HOLDLOCK) "
            "WHERE field_id = :fid AND booking_date = :d "
            "  AND status IN ('PENDING', 'CONFIRMED') "
            "  AND CONVERT(time, :st) < end_time AND CONVERT(time, :et) > start_time"
        ),
        {"fid": payload.field_id, "d": day, "st": payload.start_time, "et": end_hhmm},
    ).scalar()
    if conflict:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            detail="Slot conflict: this pitch is already booked in the requested time window",
        )

    amount = price_window(conn, payload.field_id, day, payload.start_time, payload.duration_minutes)
    guest = payload.walk_in
    try:
        # NOTE: OUTPUT INSERTED cannot be used here — BOOKINGS has enabled
        # triggers (SQL Server error 334) — so the new row is identified
        # from the unique slot instead.
        conn.execute(
            text(
                "INSERT INTO BOOKINGS (user_id, field_id, booking_date, start_time, end_time, "
                "                      status, pitch_amount, walk_in_name, walk_in_phone) "
                "VALUES (:uid, :fid, :d, :st, :et, :status, :amt, :guest, :phone)"
            ),
            {
                "uid": user["user_id"],
                "fid": payload.field_id,
                "d": day,
                "st": payload.start_time,
                "et": end_hhmm,
                "status": "CONFIRMED" if guest else "PENDING",
                "amt": amount,
                "guest": guest.name if guest else None,
                "phone": guest.phone if guest else None,
            },
        )
        booking_id = conn.execute(
            text(
                "SELECT TOP 1 booking_id FROM BOOKINGS "
                "WHERE user_id = :uid AND field_id = :fid AND booking_date = :d "
                "  AND start_time = :st AND status IN ('PENDING', 'CONFIRMED') "
                "ORDER BY booking_id DESC"
            ),
            {
                "uid": user["user_id"],
                "fid": payload.field_id,
                "d": day,
                "st": payload.start_time,
            },
        ).scalar()
    except (ProgrammingError, IntegrityError, SQLAlchemyError) as exc:
        if "Slot conflict" in str(exc):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail="Slot conflict: this pitch is already booked in the requested time window",
            ) from exc
        raise

    result = _load_booking(conn, booking_id)
    result["services"] = []
    return result


def _check_walk_in(payload: BookingCreateIn, user: dict) -> None:
    if payload.walk_in and user["role"] != "ADMIN":
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Only the desk can record walk-in bookings")


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_booking(
    payload: BookingCreateIn,
    user: dict = Depends(get_current_user),
) -> dict:
    """Book one slot. With walk_in (desk only) it is for a guest and confirmed at once."""
    payload.validate_grid()
    _check_walk_in(payload, user)
    _check_start(payload.booking_date, payload.start_time, walk_in=payload.walk_in is not None)
    with engine.begin() as conn:
        return _insert_booking(conn, payload, payload.booking_date, user)


@router.post("/recurring", status_code=status.HTTP_201_CREATED)
async def create_recurring_booking(
    payload: RecurringCreateIn,
    user: dict = Depends(get_current_user),
) -> list[dict]:
    """Book the same slot every week, all weeks or none.

    Customers stay inside the 14-day window, so they get two weeks at most.
    """
    payload.validate_grid()
    _check_walk_in(payload, user)
    days = [payload.booking_date + timedelta(weeks=n) for n in range(payload.weeks)]
    for n, day in enumerate(days):
        _check_start(day, payload.start_time, walk_in=payload.walk_in is not None,
                     any_date=n > 0 and user["role"] == "ADMIN")
    with engine.begin() as conn:
        bookings = []
        for day in days:
            try:
                bookings.append(_insert_booking(conn, payload, day, user))
            except HTTPException as exc:
                if exc.status_code != status.HTTP_409_CONFLICT:
                    raise
                raise HTTPException(exc.status_code, detail=f"{day.isoformat()}: {exc.detail}") from exc
        return bookings


@router.get("")
async def list_bookings(
    scope: str = Query(default="mine", pattern="^(mine|all)$"),
    user: dict = Depends(get_current_user),
) -> list[dict]:
    if scope == "all" and user["role"] != "ADMIN":
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            detail="Only Admin can list all bookings",
        )
    where = "" if scope == "all" else "WHERE b.user_id = :uid AND b.walk_in_name IS NULL"
    params = {} if scope == "all" else {"uid": user["user_id"]}

    with engine.connect() as conn:
        bookings = [
            _booking_payload(dict(r))
            for r in conn.execute(
                text(_booking_select() + where + " ORDER BY b.booking_date DESC, b.start_time"),
                params,
            ).mappings()
        ]
        for booking in bookings:
            booking["services"] = _load_services(conn, booking["booking_id"])
    return bookings


@router.get("/{booking_id}/invoice")
async def booking_invoice(booking_id: int, user: dict = Depends(get_current_user)) -> dict:
    """Everything a printed invoice or receipt needs, computed from the live booking."""
    with engine.connect() as conn:
        booking = _load_booking(conn, booking_id)
        if booking is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Booking not found")
        if booking["user_id"] != user["user_id"] and user["role"] != "ADMIN":
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Not your booking")
        contact = conn.execute(
            text("SELECT f.address, u.phone FROM BOOKINGS b JOIN FIELDS f ON f.field_id = b.field_id "
                 "JOIN USERS u ON u.user_id = b.user_id WHERE b.booking_id = :bid"),
            {"bid": booking_id},
        ).mappings().one()
        services = _load_services(conn, booking_id)
        payments = conn.execute(
            text("SELECT payment_id, amount, payment_type, payment_method, paid_at FROM PAYMENTS "
                 "WHERE booking_id = :bid AND payment_status = 'PAID' ORDER BY paid_at, payment_id"),
            {"bid": booking_id},
        ).mappings().all()
    void = booking["status"] in ("CANCELLED", "NO_SHOW")
    return {
        "invoice_no": f"BK-{booking_id}",
        "issued_at": now_vn().replace(tzinfo=None).isoformat(timespec="seconds"),
        "booking_status": booking["status"],
        "customer_name": booking["user_name"],
        "customer_phone": booking["walk_in_phone"] if booking["walk_in_name"] else contact["phone"],
        "pitch": booking["field_name"],
        "address": contact["address"],
        "booking_date": booking["booking_date"],
        "start_time": booking["start_time"],
        "end_time": booking["end_time"],
        "pitch_amount": booking["pitch_amount"],
        "services": services,
        "service_amount": booking["service_amount"],
        "total_amount": booking["total_amount"],
        "payments": [
            {
                "id": p["payment_id"],
                "amount": float(p["amount"]),
                "payment_type": p["payment_type"],
                "payment_method": p["payment_method"],
                "paid_at": p["paid_at"].isoformat(),
            }
            for p in payments
        ],
        "paid_amount": booking["paid_amount"],
        # Nothing more is collected on a cancelled or no-show booking.
        "balance_due": 0.0 if void else booking["total_amount"] - booking["paid_amount"],
    }


@router.patch("/{booking_id}/status")
async def update_status(
    booking_id: int,
    payload: StatusUpdateIn,
    user: dict = Depends(get_current_user),
) -> dict:
    with engine.begin() as conn:
        booking = _load_booking(conn, booking_id, lock=True)
        if booking is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Booking not found")

        is_admin = user["role"] == "ADMIN"
        if not is_admin and (booking["user_id"] != user["user_id"] or payload.status != "CANCELLED"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="You can only cancel your own bookings")

        current = booking["status"]
        target = payload.status
        if target == current:
            booking["services"] = _load_services(conn, booking_id)
            return booking
        if target not in STATUS_TRANSITIONS.get(current, ()):
            raise HTTPException(status.HTTP_409_CONFLICT,
                                detail=f"Cannot transition from {current} to {target}")

        day = date.fromisoformat(booking["booking_date"])
        now = now_vn()
        start_at = datetime.combine(day, datetime.strptime(booking["start_time"], "%H:%M").time(),
                                    tzinfo=now.tzinfo)
        end_at = datetime.combine(day, datetime.strptime(booking["end_time"], "%H:%M").time(),
                                  tzinfo=now.tzinfo)
        if ((not is_admin and now >= start_at)
            or (target == "NO_SHOW" and now < start_at)
            or (target == "COMPLETED" and now < end_at)):
            raise HTTPException(status.HTTP_409_CONFLICT,
                                detail="This status change is unavailable at this time")

        if target == "CANCELLED":
            conn.execute(
                text("UPDATE PAYMENTS SET payment_status = 'FAILED' "
                     "WHERE booking_id = :bid AND payment_status = 'PENDING'"),
                {"bid": booking_id},
            )
            conn.execute(
                text(
                    "UPDATE s SET stock_quantity = s.stock_quantity + bs.quantity "
                    "FROM SERVICES s WITH (UPDLOCK, HOLDLOCK) "
                    "JOIN BOOKING_SERVICES bs ON bs.service_id = s.service_id "
                    "WHERE bs.booking_id = :bid"
                ),
                {"bid": booking_id},
            )
        try:
            conn.execute(
                text("UPDATE BOOKINGS SET status = :s WHERE booking_id = :bid"),
                {"s": payload.status, "bid": booking_id},
            )
        except SQLAlchemyError as exc:
            if "Slot conflict" in str(exc):
                raise HTTPException(
                    status.HTTP_409_CONFLICT, detail=str(exc)
                ) from exc
            raise
        updated = _load_booking(conn, booking_id)
        updated["services"] = _load_services(conn, booking_id)
    return updated


@router.post("/{booking_id}/services", status_code=status.HTTP_201_CREATED)
async def add_booking_service(
    booking_id: int,
    payload: ServiceAddIn,
    user: dict = Depends(get_current_user),
) -> dict:
    with engine.begin() as conn:
        booking = _load_booking(conn, booking_id, lock=True)
        if booking is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Booking not found")
        if booking["user_id"] != user["user_id"] and user["role"] != "ADMIN":
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, detail="You can only modify your own bookings"
            )
        if booking["status"] not in ("PENDING", "CONFIRMED"):
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail="Services can only be added to pending or confirmed bookings",
            )
        # Admin may still add post-match consumables; customers may not.
        now = now_vn()
        end_at = datetime.combine(
            date.fromisoformat(booking["booking_date"]),
            datetime.strptime(booking["end_time"], "%H:%M").time(), tzinfo=now.tzinfo,
        )
        if user["role"] != "ADMIN" and now >= end_at:
            raise HTTPException(
                status.HTTP_409_CONFLICT, detail="This match has ended; services can no longer be added"
            )

        service = conn.execute(
            text("SELECT service_id, unit_price, stock_quantity FROM SERVICES "
                 "WITH (UPDLOCK, HOLDLOCK) WHERE service_id = :sid AND is_active = 1"),
            {"sid": payload.service_id},
        ).mappings().first()
        if service is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Service not found")
        if int(service["stock_quantity"]) < payload.quantity:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                detail=f"Insufficient stock for this service "
                       f"({service['stock_quantity']} left)",
            )
        try:
            conn.execute(
                text(
                    "UPDATE SERVICES SET stock_quantity = stock_quantity - :q "
                    "WHERE service_id = :sid"
                ),
                {"q": payload.quantity, "sid": payload.service_id},
            )
            conn.execute(
                text(
                    "INSERT INTO BOOKING_SERVICES (booking_id, service_id, quantity, "
                    "                               unit_price_snapshot) "
                    "VALUES (:bid, :sid, :q, :p)"
                ),
                {
                    "bid": booking_id,
                    "sid": payload.service_id,
                    "q": payload.quantity,
                    "p": float(service["unit_price"]),
                },
            )
        except IntegrityError as exc:  # duplicate (booking_id, service_id)
            if "UQ_BOOKING_SERVICE" in str(exc):
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    detail="This service is already on the booking; increase the "
                           "quantity there instead",
                ) from exc
            raise

        updated = _load_booking(conn, booking_id)
        updated["services"] = _load_services(conn, booking_id)
    return updated
