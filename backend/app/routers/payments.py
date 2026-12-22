"""Deposit / settlement / refund recording for bookings."""

from decimal import Decimal, ROUND_HALF_UP

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import text

from app.core.clock import now_vn
from app.core.security import get_current_user
from app.db.session import engine

router = APIRouter(prefix="/api", tags=["payments"])


class PaymentCreateIn(BaseModel):
    booking_id: int
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    payment_type: str = Field(pattern="^(DEPOSIT|FULL|REMAINDER|REFUND)$")
    payment_method: str | None = Field(default=None, pattern="^(CASH|BANK_TRANSFER|E_WALLET|CARD)$")


@router.post("/payments", status_code=status.HTTP_201_CREATED)
async def record_payment(
    payload: PaymentCreateIn,
    user: dict = Depends(get_current_user),
) -> dict:
    is_deposit = payload.payment_type == "DEPOSIT"
    is_refund = payload.payment_type == "REFUND"
    is_customer = user["role"] == "CUSTOMER"
    if (is_customer and not is_deposit) or (is_refund and user["role"] != "ADMIN"):
        raise HTTPException(status.HTTP_403_FORBIDDEN,
                            detail="Only authorized staff can record this payment type")

    with engine.begin() as conn:
        booking = conn.execute(
            text(
                "SELECT booking_id, user_id, total_amount, pitch_amount, status "
                "FROM BOOKINGS WITH (UPDLOCK, HOLDLOCK) WHERE booking_id = :bid"
            ),
            {"bid": payload.booking_id},
        ).mappings().first()
        if booking is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Booking not found")
        if is_customer and booking["user_id"] != user["user_id"]:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="You can only pay for your own bookings")
        allowed = ("PENDING", "CONFIRMED") if is_customer else ("PENDING", "CONFIRMED", "COMPLETED")
        if not is_refund and booking["status"] not in allowed:
            raise HTTPException(status.HTTP_409_CONFLICT,
                                detail=f"Cannot record a payment on a booking with status {booking['status']}")

        entries = conn.execute(
            text(
                "SELECT payment_id, amount, payment_type, payment_status, payment_method "
                "FROM PAYMENTS WHERE booking_id = :bid AND payment_status IN ('PAID', 'PENDING') ORDER BY payment_id"
            ),
            {"bid": payload.booking_id},
        ).mappings().all()
        paid = sum(
            (p["amount"] if p["payment_type"] != "REFUND" else -p["amount"]
             for p in entries if p["payment_status"] == "PAID"),
            Decimal("0"),
        )
        pending = next((p for p in entries if p["payment_type"] == "DEPOSIT"
                        and p["payment_status"] == "PENDING"), None)
        if is_customer and pending:
            return _payment_payload(_payment_row(conn, pending["payment_id"]))

        balance = booking["total_amount"] - paid
        amount = payload.amount
        method = payload.payment_method
        if is_deposit:
            # A fully refunded deposit no longer counts, so a new one is allowed.
            if paid > 0 and any(p["payment_type"] == "DEPOSIT" and p["payment_status"] == "PAID" for p in entries):
                raise HTTPException(status.HTTP_409_CONFLICT, detail="A deposit has already been paid")
            if is_customer:
                amount = (booking["pitch_amount"] * Decimal("0.30")).quantize(
                    Decimal("1"), rounding=ROUND_HALF_UP
                )
            elif pending:
                if amount is None:
                    amount = pending["amount"]
                if method is None:
                    method = pending["payment_method"]
        if method is None:
            raise HTTPException(422, detail="A payment method is required")
        if amount is None or amount <= 0:
            raise HTTPException(422, detail="A positive amount is required")
        limit = paid if is_refund else balance
        if amount > limit:
            label = "refundable amount" if is_refund else "outstanding balance"
            raise HTTPException(422,
                                detail=f"Amount exceeds the {label} ({limit:,.2f} ₫)")

        # A deposit request records intent. A staff member records receipt after verification.
        paid_at = None if is_customer else now_vn().replace(tzinfo=None)
        values = {
            "bid": payload.booking_id, "uid": user["user_id"], "amt": amount,
            "ptype": payload.payment_type, "pmethod": method,
            "state": "PENDING" if is_customer else "PAID", "paid_at": paid_at,
        }
        if pending and is_deposit:
            payment_id = pending["payment_id"]
            conn.execute(
                text(
                    "UPDATE PAYMENTS SET recorded_by = :uid, amount = :amt, "
                    "payment_method = :pmethod, payment_status = :state, paid_at = :paid_at "
                    "WHERE payment_id = :pid"
                ),
                {**values, "pid": payment_id},
            )
        else:
            payment_id = conn.execute(
                text(
                    "INSERT INTO PAYMENTS (booking_id, recorded_by, amount, payment_type, "
                    "                       payment_method, payment_status, paid_at) "
                    "OUTPUT INSERTED.payment_id "
                    "VALUES (:bid, :uid, :amt, :ptype, :pmethod, :state, :paid_at)"
                ),
                values,
            ).scalar()
        if pending and not is_refund and amount == balance and not is_deposit:
            conn.execute(text("UPDATE PAYMENTS SET payment_status = 'FAILED' WHERE payment_id = :pid"),
                         {"pid": pending["payment_id"]})
        row = _payment_row(conn, payment_id)
    return _payment_payload(row)


def _payment_row(conn, payment_id: int):
    return conn.execute(
        text(
            "SELECT payment_id, booking_id, recorded_by, amount, payment_type, "
            "       payment_method, payment_status, paid_at "
            "FROM PAYMENTS WHERE payment_id = :pid"
        ),
        {"pid": payment_id},
    ).mappings().one()


def _payment_payload(row) -> dict:
    return {
        "id": row["payment_id"],
        "booking_id": row["booking_id"],
        "recorded_by": row["recorded_by"],
        "amount": float(row["amount"]),
        "payment_type": row["payment_type"],
        "payment_method": row["payment_method"],
        "payment_status": row["payment_status"],
        "paid_at": row["paid_at"].isoformat() if row["paid_at"] else None,
    }


@router.get("/bookings/{booking_id}/payments")
async def booking_payments(
    booking_id: int,
    user: dict = Depends(get_current_user),
) -> list[dict]:
    with engine.connect() as conn:
        booking = conn.execute(
            text("SELECT user_id FROM BOOKINGS WHERE booking_id = :bid"),
            {"bid": booking_id},
        ).mappings().first()
        if booking is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, detail="Booking not found")
        if booking["user_id"] != user["user_id"] and user["role"] not in ("STAFF", "ADMIN"):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Not your booking")
        rows = conn.execute(
            text(
                "SELECT payment_id, booking_id, amount, payment_type, payment_method, "
                "       payment_status, paid_at FROM PAYMENTS "
                "WHERE booking_id = :bid ORDER BY payment_id"
            ),
            {"bid": booking_id},
        ).mappings().all()
    return [
        {
            "id": r["payment_id"],
            "booking_id": r["booking_id"],
            "amount": float(r["amount"]),
            "payment_type": r["payment_type"],
            "payment_method": r["payment_method"],
            "payment_status": r["payment_status"],
            "paid_at": r["paid_at"].isoformat() if r["paid_at"] else None,
        }
        for r in rows
    ]
