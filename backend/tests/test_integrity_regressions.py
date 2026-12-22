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
from app.routers import bookings, maintenance, payments
from app.routers.auth import DevRegisterIn
from app.routers.maintenance import MaintenanceCreateIn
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
    ("2030-01-02 10:15", "2030-01-02 10:45", ["maintenance", "maintenance", "free"]),
    ("2030-01-01 20:00", "2030-01-03 08:00", ["maintenance", "maintenance", "maintenance"]),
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
        "description": "Floodlight repair",
    }]
    conn.execute.side_effect = [bookings_result, maintenance_result]
    slots = scheduling.slot_states(conn, 1, date(2030, 1, 2))
    assert [slot["state"] for slot in slots] == expected
    assert slots[0]["reason"] == "Floodlight repair"
    if expected[-1] == "free":
        assert "reason" not in slots[-1]


def test_maintenance_separates_taken_and_maintenance_slots(monkeypatch):
    monkeypatch.setattr(scheduling, "now_vn", lambda: datetime(2030, 1, 1, tzinfo=APP_TIME_ZONE))
    monkeypatch.setattr(scheduling, "fetch_field", lambda *_: {
        "status": "ACTIVE", "open_time": "10:00", "close_time": "11:30",
    })
    monkeypatch.setattr(scheduling, "slot_price_per_hour", lambda *_: 100)
    conn = MagicMock()
    bookings_result = MagicMock()
    bookings_result.mappings.return_value.all.return_value = [{
        "start_time": datetime.strptime("10:00", "%H:%M").time(),
        "end_time": datetime.strptime("10:30", "%H:%M").time(),
    }]
    maintenance_result = MagicMock()
    maintenance_result.mappings.return_value.all.return_value = [{
        "start_datetime": datetime(2030, 1, 2, 11, 0),
        "end_datetime": datetime(2030, 1, 2, 11, 30),
        "description": "Turf brushing",
    }]
    conn.execute.side_effect = [bookings_result, maintenance_result]
    slots = scheduling.slot_states(conn, 1, date(2030, 1, 2))
    assert [slot["state"] for slot in slots] == ["taken", "free", "maintenance"]
    assert "reason" not in slots[0]
    assert slots[2]["reason"] == "Turf brushing"


def test_maintenance_input_validation():
    with pytest.raises(ValidationError):
        MaintenanceCreateIn(
            field_id=1,
            start_datetime="2030-01-02T12:00:00",
            end_datetime="2030-01-02T12:00:00",
        )
    with pytest.raises(ValidationError):
        MaintenanceCreateIn(
            field_id=1,
            start_datetime="2030-01-02T12:00:00",
            end_datetime="2030-01-02T11:00:00",
        )
    with pytest.raises(ValidationError):
        MaintenanceCreateIn(
            field_id=1,
            start_datetime="2030-01-02T08:00:00",
            end_datetime="2030-01-02T10:00:00",
            cost=Decimal("-1"),
        )
    valid = MaintenanceCreateIn(
        field_id=1,
        start_datetime="2030-01-02T08:00:00+07:00",
        end_datetime="2030-01-02T10:00:00+07:00",
        description="   ",
    )
    assert valid.start_datetime == datetime(2030, 1, 2, 8, 0)
    assert valid.end_datetime == datetime(2030, 1, 2, 10, 0)
    assert valid.description is None


@pytest.mark.parametrize("role", ["CUSTOMER", "STAFF"])
def test_maintenance_endpoints_require_admin(role):
    app = FastAPI()
    app.include_router(maintenance.router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": 2, "role": role}
    api = TestClient(app)
    assert api.get("/api/maintenance").status_code == 403
    assert api.post("/api/maintenance", json={
        "field_id": 1,
        "start_datetime": "2030-01-02T08:00:00",
        "end_datetime": "2030-01-02T10:00:00",
    }).status_code == 403
    assert api.delete("/api/maintenance/1").status_code == 403


def test_maintenance_post_maps_booking_overlap_to_409(monkeypatch):
    app = FastAPI()
    app.include_router(maintenance.router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": 1, "role": "ADMIN"}
    api = TestClient(app)

    conn = MagicMock()
    conflict_res = MagicMock()
    conflict_res.mappings.return_value.first.return_value = {
        "booking_id": 42,
        "booking_date": date(2030, 1, 2),
        "start_time": "18:00",
        "end_time": "19:30",
    }
    conn.execute.return_value = conflict_res

    class _FakeBegin:
        def __enter__(self):
            return conn

        def __exit__(self, *_):
            return False

    fake_engine = MagicMock()
    fake_engine.begin.return_value = _FakeBegin()
    monkeypatch.setattr(maintenance, "engine", fake_engine)
    monkeypatch.setattr(maintenance, "fetch_field", lambda *_a, **_kw: {"field_id": 1})

    resp = api.post("/api/maintenance", json={
        "field_id": 1,
        "start_datetime": "2030-01-02T18:30:00",
        "end_datetime": "2030-01-02T20:00:00",
        "description": "Net repair",
    })
    assert resp.status_code == 409
    assert "BK-42" in resp.json()["detail"]


def test_maintenance_post_maps_trigger_50001_to_409(monkeypatch):
    from sqlalchemy.exc import ProgrammingError

    app = FastAPI()
    app.include_router(maintenance.router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": 1, "role": "ADMIN"}
    api = TestClient(app)

    conn = MagicMock()
    no_conflict = MagicMock()
    no_conflict.mappings.return_value.first.return_value = None
    conn.execute.side_effect = [
        no_conflict,
        ProgrammingError("INSERT", {}, Exception("50001 Slot conflict: an active booking overlaps")),
    ]

    class _FakeBegin:
        def __enter__(self):
            return conn

        def __exit__(self, *_):
            return False

    fake_engine = MagicMock()
    fake_engine.begin.return_value = _FakeBegin()
    monkeypatch.setattr(maintenance, "engine", fake_engine)
    monkeypatch.setattr(maintenance, "fetch_field", lambda *_a, **_kw: {"field_id": 1})

    resp = api.post("/api/maintenance", json={
        "field_id": 1,
        "start_datetime": "2030-01-02T18:30:00",
        "end_datetime": "2030-01-02T20:00:00",
    })
    assert resp.status_code == 409
    assert "Slot conflict" in resp.json()["detail"]


def test_maintenance_list_create_and_delete_unit(monkeypatch):
    app = FastAPI()
    app.include_router(maintenance.router)
    app.dependency_overrides[get_current_user] = lambda: {"user_id": 1, "role": "ADMIN"}
    api = TestClient(app)

    conn = MagicMock()

    class _FakeCtx:
        def __enter__(self):
            return conn

        def __exit__(self, *_):
            return False

    fake_engine = MagicMock()
    fake_engine.connect.return_value = _FakeCtx()
    fake_engine.begin.return_value = _FakeCtx()
    monkeypatch.setattr(maintenance, "engine", fake_engine)

    # GET /api/maintenance
    list_res = MagicMock()
    list_res.mappings.return_value.all.return_value = [{
        "maintenance_id": 7,
        "field_id": 3,
        "field_name": "BK-88 Arena – Court 3",
        "start_datetime": datetime(2030, 1, 2, 13, 0),
        "end_datetime": datetime(2030, 1, 2, 15, 0),
        "description": "Turf brushing",
        "cost": Decimal("350000.00"),
    }]
    conn.execute.return_value = list_res
    listed = api.get("/api/maintenance")
    assert listed.status_code == 200
    assert listed.json() == [{
        "id": 7,
        "field_id": 3,
        "field_name": "BK-88 Arena – Court 3",
        "start_datetime": "2030-01-02T13:00:00",
        "end_datetime": "2030-01-02T15:00:00",
        "description": "Turf brushing",
        "cost": 350000.0,
    }]

    # POST /api/maintenance with unknown pitch -> 404
    monkeypatch.setattr(maintenance, "fetch_field", lambda *_a, **_kw: None)
    missing = api.post("/api/maintenance", json={
        "field_id": 999,
        "start_datetime": "2030-01-02T13:00:00",
        "end_datetime": "2030-01-02T15:00:00",
    })
    assert missing.status_code == 404

    # DELETE /api/maintenance -> 200 when deleted, 404 when missing
    del_ok = MagicMock(rowcount=1)
    del_miss = MagicMock(rowcount=0)
    conn.execute.side_effect = [del_ok, del_miss]
    assert api.delete("/api/maintenance/7").json() == {"deleted": 7}
    assert api.delete("/api/maintenance/999").status_code == 404
