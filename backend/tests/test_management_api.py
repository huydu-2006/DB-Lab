"""Admin management of courts, prices and maintenance, plus late extras and repeat deposits."""

from datetime import timedelta

import pytest
from sqlalchemy import text

from app.core.clock import now_vn
from app.db import init_db
from app.db.session import engine
from tests.test_booking_api import TOMORROW, auth, make_user, seeded  # noqa: F401 - fixture

COURT = {
    "name": "BK-88 Arena – Court 9", "field_type": "5v5", "surface_type": "ARTIFICIAL_TURF",
    "base_price_per_hour": 200000, "amenities": ["CAFE", "PARKING", "CAFE"],
    "open_time": "06:00", "close_time": "22:00",
}


@pytest.fixture()
def admin(client, seeded):  # noqa: F811, ARG001
    return auth(make_user(client, "boss@bk88.vn", "ADMIN")["token"])


@pytest.fixture()
def player(client, seeded):  # noqa: F811, ARG001
    return auth(make_user(client, "player@bk88.vn")["token"])


def book(client, headers, field_id, start="18:00"):
    response = client.post("/api/bookings", headers=headers, json={
        "field_id": field_id, "booking_date": TOMORROW.isoformat(),
        "start_time": start, "duration_minutes": 60})
    assert response.status_code == 201, response.text
    return response.json()


def rates(client, field_id):
    return {(r["day_of_week"], r["start_time"]): r["price_per_hour"]
            for r in client.get(f"/api/fields/{field_id}/pricing").json()}


def test_management_writes_require_admin(client, player, seeded):  # noqa: F811
    fid = seeded["field_id"]
    for method, path, body in (
        ("POST", "/api/fields", COURT),
        ("PATCH", f"/api/fields/{fid}", {"status": "INACTIVE"}),
        ("PUT", f"/api/fields/{fid}/pricing", []),
        ("GET", "/api/maintenance", None),
        ("POST", "/api/maintenance", {}),
        ("DELETE", "/api/maintenance/1", None),
    ):
        assert client.request(method, path, json=body, headers=player).status_code == 403, path
        assert client.request(method, path, json=body).status_code == 401, path


def test_create_court_is_priced_and_bookable(client, admin, player):
    created = client.post("/api/fields", headers=admin, json=COURT)
    assert created.status_code == 201, created.text
    court = created.json()
    assert court["address"] == "1 Test St" and court["status"] == "ACTIVE"  # the first venue
    assert court["amenities"] == ["Parking", "Café"]
    for amenities, labels in ((["SHOWERS", "CAFE"], ["Showers", "Café"]), ([], [])):
        saved = client.patch(f"/api/fields/{court['id']}", headers=admin, json={"amenities": amenities})
        assert saved.status_code == 200 and saved.json()["amenities"] == labels
    prices = rates(client, court["id"])
    assert len(prices) == 14
    assert [prices[k] for k in ((1, "06:00"), (0, "06:00"), (1, "17:00"), (6, "17:00"))] == [
        200000, 220000, 230000, 250000]
    book(client, player, court["id"])
    assert client.post("/api/fields", headers=admin, json=COURT).status_code == 409


@pytest.mark.parametrize("change", [
    {"name": "Sân Tao Đàn"}, {"open_time": "06:15"}, {"close_time": "05:00"},
    {"amenities": ["SAUNA"]}, {"base_price_per_hour": 0}, {"address": "elsewhere"},
])
def test_create_court_rejects_invalid_input(client, admin, change):
    assert client.post("/api/fields", headers=admin, json={**COURT, **change}).status_code == 422


@pytest.mark.parametrize("hours, starts", [
    (("06:00", "15:00"), {"06:00"}), (("18:00", "23:00"), {"18:00"}),
])
def test_courts_on_one_side_of_prime_time_get_one_window(client, admin, hours, starts):
    court = client.post("/api/fields", headers=admin, json={
        **COURT, "open_time": hours[0], "close_time": hours[1]}).json()
    assert {start for _, start in rates(client, court["id"])} == starts


def test_new_base_price_scales_rules_and_keeps_other_fields(client, admin, seeded):  # noqa: F811
    fid = seeded["field_id"]
    response = client.patch(f"/api/fields/{fid}", headers=admin, json={"base_price_per_hour": 300000})
    assert response.status_code == 200, response.text
    assert response.json()["basePricePerHour"] == 300000 and response.json()["name"] == "Test Pitch"
    assert set(rates(client, fid).values()) == {300000, 345000}
    assert client.patch(f"/api/fields/{fid}", headers=admin, json={}).status_code == 422
    assert client.patch(f"/api/fields/{fid}", headers=admin, json={"status": None}).status_code == 422
    assert client.patch("/api/fields/9999", headers=admin, json={"status": "ACTIVE"}).status_code == 404


def test_court_with_upcoming_booking_cannot_be_closed(client, admin, player, seeded):  # noqa: F811
    path = f"/api/fields/{seeded['field_id']}"
    booking = book(client, player, seeded["field_id"])  # 18:00-19:00
    for change in ({"status": "INACTIVE"}, {"close_time": "18:30"}, {"open_time": "18:30"}):
        assert client.patch(path, headers=admin, json=change).status_code == 409, change
    assert client.patch(path, headers=admin, json={"close_time": "19:00"}).status_code == 200
    client.patch(f"/api/bookings/{booking['booking_id']}/status", headers=admin, json={"status": "CANCELLED"})
    assert client.patch(path, headers=admin, json={"status": "INACTIVE"}).json()["status"] == "INACTIVE"


def test_replace_prices_is_all_or_nothing(client, admin, seeded):  # noqa: F811
    path = f"/api/fields/{seeded['field_id']}/pricing"
    rule = {"day_of_week": 1, "start_time": "06:00", "end_time": "12:00", "price_per_hour": 150000,
            "label": "OFF_PEAK"}
    before = client.get(path).json()
    clash = client.put(path, headers=admin, json=[rule, {**rule, "start_time": "11:30", "end_time": "13:00"}])
    assert clash.status_code == 422 and client.get(path).json() == before
    saved = client.put(path, headers=admin, json=[rule, {**rule, "start_time": "12:00", "end_time": "13:00"}])
    assert saved.status_code == 200 and len(saved.json()) == 2
    assert client.put(path, headers=admin, json=[{**rule, "end_time": "06:00"}]).status_code == 422


def test_maintenance_blocks_slots_and_respects_bookings(client, admin, player, seeded):  # noqa: F811
    fid = seeded["field_id"]
    book(client, player, fid)  # 18:00-19:00
    window = {"field_id": fid, "start_datetime": f"{TOMORROW}T08:00", "end_datetime": f"{TOMORROW}T10:00",
              "description": "Lưới mới", "cost": 500000}
    created = client.post("/api/maintenance", headers=admin, json=window)
    assert created.status_code == 201, created.text
    assert created.json()["description"] == "Lưới mới" and created.json()["cost"] == 500000

    def eight_am():
        slots = client.get(f"/api/fields/{fid}/availability?date={TOMORROW}").json()["slots"]
        return next(s for s in slots if s["start"] == "08:00")

    assert eight_am()["state"] == "maintenance"
    assert eight_am()["reason"] == "Lưới mới"
    clash = client.post("/api/maintenance", headers=admin, json={**window, "end_datetime": f"{TOMORROW}T18:30"})
    assert clash.status_code == 409
    for bad in ({"end_datetime": window["start_datetime"]}, {"start_datetime": f"{TOMORROW}T08:00Z"}):
        assert client.post("/api/maintenance", headers=admin, json={**window, **bad}).status_code == 422
    assert client.post("/api/maintenance", headers=admin, json={**window, "field_id": 999}).status_code == 404
    assert [m["id"] for m in client.get(f"/api/maintenance?field_id={fid}", headers=admin).json()] == [
        created.json()["id"]]
    path = f"/api/maintenance/{created.json()['id']}"
    assert client.delete(path, headers=admin).status_code == 204
    assert client.delete(path, headers=admin).status_code == 404
    assert eight_am()["state"] == "free"


def test_only_admin_adds_services_after_the_match(client, admin, player, seeded):  # noqa: F811
    bid = book(client, player, seeded["field_id"])["booking_id"]
    with engine.begin() as conn:
        conn.execute(text("UPDATE BOOKINGS SET booking_date = :d, status = 'CONFIRMED'"),
                     {"d": now_vn().date() - timedelta(days=1)})
    path, line = f"/api/bookings/{bid}/services", {"service_id": seeded["service_id"], "quantity": 1}
    assert client.post(path, headers=player, json=line).status_code == 409
    assert client.post(path, headers=admin, json=line).status_code == 201


def test_deposit_can_be_requested_again_only_after_a_full_refund(client, admin, player, seeded):  # noqa: F811
    bid = book(client, player, seeded["field_id"])["booking_id"]

    def pay(headers, kind, **extra):
        return client.post("/api/payments", headers=headers, json={
            "booking_id": bid, "payment_type": kind, "payment_method": "CASH", **extra}).status_code

    assert pay(player, "DEPOSIT") == pay(admin, "DEPOSIT") == 201  # 69,000
    assert pay(admin, "REFUND", amount=60000) == 201
    assert pay(player, "DEPOSIT") == 409
    assert pay(admin, "REFUND", amount=9000) == 201
    assert pay(player, "DEPOSIT") == pay(admin, "DEPOSIT") == 201


def test_seed_rerun_keeps_edited_prices(client, admin, seeded):  # noqa: F811, ARG001
    init_db.run_script(engine, init_db.SQL_DIR / "02_seed.sql")
    court = next(f for f in client.get("/api/fields").json() if f["name"].endswith("Court 1"))
    path = f"/api/fields/{court['id']}/pricing"
    assert len(client.get(path).json()) == 14
    only = client.put(path, headers=admin, json=[{
        "day_of_week": 1, "start_time": "18:00", "end_time": "20:00", "price_per_hour": 999000, "label": "PEAK"}])
    init_db.run_script(engine, init_db.SQL_DIR / "02_seed.sql")
    assert client.get(path).json() == only.json()
