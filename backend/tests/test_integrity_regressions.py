from datetime import date, datetime, timedelta
from decimal import Decimal
from unittest.mock import MagicMock

from fastapi import FastAPI
from fastapi.testclient import TestClient

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.core.clock import APP_TIME_ZONE
from app.core.security import get_current_user
from app.db import scheduling
from app.db.scheduling import build_slot_starts
from app.routers import bookings, payments
from app.routers.auth import DevRegisterIn
from app.routers.payments import PaymentCreateIn


def test_dev_auth_requires_explicit_configuration():
    config = Settings(_env_file=None, dev_auth_enabled=False, dev_auth_secret="")
    assert not config.dev_enabled


def test_enabled_dev_auth_requires_nonempty_secret():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, dev_auth_enabled=True, dev_auth_secret="")


def test_registration_rejects_role_input():
    with pytest.raises(ValidationError):
        DevRegisterIn(email="player@example.com", full_name="Player", role="ADMIN")


def test_partial_closing_slot_is_omitted():
    assert build_slot_starts("21:00", "21:45") == [1260]


def test_payment_rejects_fractional_cents():
    with pytest.raises(ValidationError):
        PaymentCreateIn(booking_id=1, amount=Decimal("10.001"),
                        payment_type="FULL", payment_method="CASH")


@pytest.mark.parametrize("method", ["E_WALLET", "CARD"])
def test_payment_accepts_only_cash_and_bank_transfer(method):
    with pytest.raises(ValidationError):
        PaymentCreateIn(booking_id=1, payment_type="DEPOSIT", payment_method=method)


@pytest.fixture
def customer_api():
    app = FastAPI()
    app.include_router(bookings.router)
    app.include_router(payments.router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": 1, "role": "CUSTOMER"}
    return TestClient(app)


@pytest.mark.parametrize("day_offset, start", [(-1, "20:00"), (0, "09:00"), (14, "20:00")])
def test_booking_cutoff_uses_vietnam_time(customer_api, monkeypatch, day_offset, start):
    now = datetime(2030, 1, 10, 12, tzinfo=APP_TIME_ZONE)
    monkeypatch.setattr(bookings, "now_vn", lambda: now)
    response = customer_api.post("/api/bookings", json={
        "field_id": 1, "booking_date": (now.date() + timedelta(days=day_offset)).isoformat(),
        "start_time": start, "duration_minutes": 60,
    })
    assert response.status_code == 422


@pytest.mark.parametrize("kind", ["FULL", "REMAINDER", "REFUND"])
def test_customers_cannot_record_paid_transactions(customer_api, kind):
    response = customer_api.post("/api/payments", json={
        "booking_id": 1, "amount": 100, "payment_type": kind, "payment_method": "CASH",
    })
    assert response.status_code == 403


@pytest.mark.parametrize("start, end, expected", [
    ("2030-01-02 10:15", "2030-01-02 10:45", ["taken", "taken", "free"]),
    ("2030-01-01 20:00", "2030-01-03 08:00", ["taken", "taken", "taken"]),
])
def test_maintenance_checks_full_datetime_overlap(monkeypatch, start, end, expected):
    monkeypatch.setattr(scheduling, "now_vn", lambda: datetime(2030, 1, 1, tzinfo=APP_TIME_ZONE))
    monkeypatch.setattr(scheduling, "fetch_field", lambda *_: {
        "status": "ACTIVE", "open_time": "10:00", "close_time": "11:30",
    })
    monkeypatch.setattr(scheduling, "slot_price_per_hour", lambda *_: 100)
    conn = MagicMock()
    bookings_result = MagicMock()
    bookings_result.mappings.return_value.all.return_value = []
    maintenance_result = MagicMock()
    maintenance_result.mappings.return_value.all.return_value = [{
        "start_datetime": datetime.fromisoformat(start),
        "end_datetime": datetime.fromisoformat(end),
    }]
    conn.execute.side_effect = [bookings_result, maintenance_result]
    assert [slot["state"] for slot in scheduling.slot_states(conn, 1, date(2030, 1, 2))] == expected
