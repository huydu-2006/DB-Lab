"""Walk-in bookings, weekly bookings and invoices."""

from datetime import datetime, timedelta

import pytest
from sqlalchemy import text

from app.core.clock import APP_TIME_ZONE
from app.db import scheduling
from app.db.session import engine
from app.routers import bookings
from tests.test_booking_api import TOMORROW, auth, make_user, seeded  # noqa: F401 - fixture

GUEST = {"name": "Anh Nam", "phone": "0911222333"}


@pytest.fixture()
def api(client, seeded):  # noqa: F811
    desk = auth(make_user(client, "desk@bk88.vn", "ADMIN")["token"])
    player = auth(make_user(client, "player@bk88.vn")["token"])

    def post(path, headers, **body):
        return client.post(f"/api/bookings{path}", headers=headers, json={
            "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
            "start_time": "18:00", "duration_minutes": 60, **body})

    return client, post, desk, player


def booking_count():
    with engine.connect() as conn:
        return conn.execute(text("SELECT COUNT(*) FROM BOOKINGS")).scalar()


def test_walk_in_is_confirmed_under_the_guest_name(api):
    client, post, desk, player = api
    assert post("", player, walk_in=GUEST).status_code == 403
    assert post("", desk, walk_in={"name": "  "}).status_code == 422
    assert post("", desk, walk_in={**GUEST, "phone": "abc"}).status_code == 422
    created = post("", desk, walk_in=GUEST)
    assert created.status_code == 201, created.text
    assert (created.json()["status"], created.json()["user_name"]) == ("CONFIRMED", "Anh Nam")
    assert post("", player).status_code == 409  # the slot is taken
    assert client.get("/api/bookings", headers=desk).json() == []  # not the desk's own booking
    assert client.get("/api/bookings?scope=all", headers=desk).json()[0]["walk_in_phone"] == "0911222333"
    assert client.get("/api/reports/revenue", headers=desk).json()["top_customers"] == []


@pytest.mark.parametrize("minutes_late, walk_in, expected", [
    (10, GUEST, 201), (10, None, 422), (20, GUEST, 422),
])
def test_only_walk_ins_may_take_the_running_slot(api, monkeypatch, minutes_late, walk_in, expected):
    _, post, desk, _ = api
    start = datetime(TOMORROW.year, TOMORROW.month, TOMORROW.day, 18, tzinfo=APP_TIME_ZONE)
    monkeypatch.setattr(bookings, "now_vn", lambda: start + timedelta(minutes=minutes_late))
    assert post("", desk, walk_in=walk_in).status_code == expected


def test_field_availability_include_running_for_walk_ins(api, seeded, monkeypatch):  # noqa: F811
    client, post, desk, _ = api
    start = datetime(TOMORROW.year, TOMORROW.month, TOMORROW.day, 18, tzinfo=APP_TIME_ZONE)
    now_running = lambda: start + timedelta(minutes=10)  # noqa: E731
    monkeypatch.setattr(bookings, "now_vn", now_running)
    monkeypatch.setattr(scheduling, "now_vn", now_running)

    fid = seeded["field_id"]
    day = TOMORROW.isoformat()
    regular = client.get(f"/api/fields/{fid}/availability?date={day}").json()["slots"]
    walk_in_grid = client.get(
        f"/api/fields/{fid}/availability?date={day}&include_running=true"
    ).json()["slots"]
    assert next(s for s in regular if s["start"] == "18:00")["state"] == "past"
    assert next(s for s in walk_in_grid if s["start"] == "18:00")["state"] == "free"
    assert next(s for s in walk_in_grid if s["start"] == "17:45")["state"] == "past"

    assert post("", desk, walk_in=GUEST).status_code == 201
    after = client.get(
        f"/api/fields/{fid}/availability?date={day}&include_running=true"
    ).json()["slots"]
    assert next(s for s in after if s["start"] == "18:00")["state"] == "taken"


def test_weekly_booking_limits_by_role(api):
    _, post, desk, player = api
    assert post("/recurring", player, weeks=3).status_code == 422
    assert post("/recurring", desk, weeks=13).status_code == 422
    assert booking_count() == 0
    mine = post("/recurring", player, weeks=2)
    assert mine.status_code == 201, mine.text
    assert [b["booking_date"] for b in mine.json()] == [
        (TOMORROW + timedelta(weeks=n)).isoformat() for n in range(2)]
    team = post("/recurring", desk, weeks=12, start_time="20:00", walk_in=GUEST)
    assert team.status_code == 201 and len(team.json()) == 12
    assert {b["status"] for b in team.json()} == {"CONFIRMED"}


def test_weekly_booking_is_all_or_nothing(api):
    _, post, desk, player = api
    third = (TOMORROW + timedelta(weeks=1)).isoformat()
    assert post("", player, booking_date=third).status_code == 201
    clash = post("/recurring", desk, weeks=4)
    assert clash.status_code == 409 and clash.json()["detail"].startswith(third)
    assert booking_count() == 1


def test_invoice_adds_up_and_is_private(api, seeded):  # noqa: F811
    client, post, desk, player = api
    bid = post("", player).json()["booking_id"]
    client.post(f"/api/bookings/{bid}/services", headers=player,
                json={"service_id": seeded["service_id"], "quantity": 2})
    pay = {"booking_id": bid, "payment_type": "DEPOSIT", "payment_method": "CASH"}
    client.post("/api/payments", headers=player, json=pay)
    path = f"/api/bookings/{bid}/invoice"
    assert client.get(path, headers=player).json()["payments"] == []  # pending is not paid
    client.post("/api/payments", headers=desk, json=pay)

    invoice = client.get(path, headers=player).json()
    assert invoice["invoice_no"] == f"BK-{bid}" and invoice["customer_name"] == "Player"
    assert (invoice["pitch_amount"], invoice["service_amount"], invoice["total_amount"]) == (230000, 20000, 250000)
    assert (invoice["paid_amount"], invoice["balance_due"]) == (69000, 181000)
    assert [(p["payment_type"], p["amount"]) for p in invoice["payments"]] == [("DEPOSIT", 69000)]

    other = auth(make_user(client, "other@bk88.vn")["token"])
    assert client.get(path, headers=other).status_code == 403
    assert client.get("/api/bookings/9999/invoice", headers=desk).status_code == 404
    client.patch(f"/api/bookings/{bid}/status", headers=desk, json={"status": "CANCELLED"})
    assert client.get(path, headers=desk).json()["balance_due"] == 0

    walk_in = post("", desk, walk_in=GUEST).json()["booking_id"]
    guest = client.get(f"/api/bookings/{walk_in}/invoice", headers=desk).json()
    assert (guest["customer_name"], guest["customer_phone"]) == ("Anh Nam", "0911222333")
