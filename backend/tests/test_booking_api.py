"""API tests for fields/availability, transactional bookings, services,
payments, and admin reports against the SQL Server test database."""

from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.clock import now_vn
from app.db.session import engine

TOMORROW = now_vn().date() + timedelta(days=1)


@pytest.fixture()
def seeded(client):  # noqa: ARG001 - client guarantees a clean USERS table
    """Fresh domain data: one priced pitch, one maintenance-blocked pitch,
    one stocked service."""
    with engine.begin() as conn:
        for table in (
            "BOOKING_SERVICES",
            "PAYMENTS",
            "BOOKINGS",
            "MAINTENANCE_LOGS",
            "PRICING_RULES",
            "FIELDS",
            "VENUES",
            "SERVICES",
        ):
            conn.execute(text(f"DELETE FROM {table}"))
            conn.execute(text(f"DBCC CHECKIDENT ('{table}', RESEED, 0)"))

        conn.execute(
            text(
                "INSERT INTO VENUES (address, district, latitude, longitude) "
                "VALUES ('1 Test St', 'D1', 10.776500, 106.697200), ('2 Test St', 'D1', NULL, NULL)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO FIELDS (venue_id, name, field_type, surface_type, "
                "                    base_price_per_hour, open_time, close_time) "
                "SELECT venue_id, CASE address WHEN '1 Test St' THEN 'Test Pitch' ELSE 'Maint Pitch' END, "
                "       '5v5', 'ARTIFICIAL_TURF', 200000, '06:00', '23:00' "
                "FROM VENUES ORDER BY address"
            )
        )
        prices = "INSERT INTO PRICING_RULES (field_id, day_of_week, start_time, end_time, " \
                 "price_per_hour, label) " \
                 "SELECT field_id, d, '06:00', '17:00', 200000, 'OFF_PEAK' " \
                 "FROM FIELDS CROSS JOIN (VALUES (0),(1),(2),(3),(4),(5),(6)) d(d)"
        conn.execute(text(prices))
        conn.execute(
            text(
                "INSERT INTO PRICING_RULES (field_id, day_of_week, start_time, end_time, "
                "price_per_hour, label) "
                "SELECT field_id, d, '17:00', '23:00', 230000, 'PEAK' "
                "FROM FIELDS CROSS JOIN (VALUES (0),(1),(2),(3),(4),(5),(6)) d(d)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO SERVICES (name, unit, unit_price, stock_quantity) "
                "VALUES ('Test Water', 'BOTTLE', 10000, 5)"
            )
        )
        conn.execute(
            text(
                "INSERT INTO MAINTENANCE_LOGS (field_id, start_datetime, end_datetime, "
                "                               description) "
                "SELECT field_id, :day_start, :day_end, 'Repainting' FROM FIELDS "
                "WHERE name = 'Maint Pitch'"
            ),
            {
                "day_start": f"{TOMORROW.isoformat()} 08:00:00",
                "day_end": f"{TOMORROW.isoformat()} 12:00:00",
            },
        )

        field_id, maint_field_id, service_id = conn.execute(
            text("SELECT (SELECT field_id FROM FIELDS WHERE name = 'Test Pitch'), "
                 "       (SELECT field_id FROM FIELDS WHERE name = 'Maint Pitch'), "
                 "       (SELECT service_id FROM SERVICES WHERE name = 'Test Water')")
        ).one()
    return {
        "field_id": int(field_id),
        "maint_field_id": int(maint_field_id),
        "service_id": int(service_id),
    }


def make_user(client, email: str, role: str = "CUSTOMER") -> dict:
    response = client.post(
        "/api/auth/dev/register",
        json={"email": email, "full_name": email.split("@")[0].title()},
    )
    assert response.status_code == 201, response.text
    result = response.json()
    if role != "CUSTOMER":
        with engine.begin() as conn:
            conn.execute(text("UPDATE USERS SET role = :role WHERE user_id = :id"),
                         {"role": role, "id": result["user"]["user_id"]})
    return result


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


# ---- fields & availability (public) ----


def test_fields_listed_publicly(client, seeded):  # noqa: ARG001
    response = client.get("/api/fields")
    assert response.status_code == 200
    fields = response.json()
    assert {f["name"] for f in fields} == {"Test Pitch", "Maint Pitch"}
    body = fields[0]
    assert body["type"] == "5-a-side"
    assert body["surface"] == "Artificial turf"
    assert body["basePricePerHour"] == 200000.0
    assert body["latitude"] == 10.7765
    assert body["longitude"] == 106.6972
    assert fields[1]["latitude"] is None  # coords optional


def test_field_availability_counts(client, seeded):
    response = client.get(f"/api/fields/availability?date={TOMORROW.isoformat()}")
    assert response.status_code == 200
    summary = {entry["field_id"]: entry for entry in response.json()}
    # maintenance blocks 08:00-12:00 = 16 slots
    entry = summary[seeded["maint_field_id"]]
    assert entry["total"] == 68          # 06:00 -> 23:00 = 17h = 68 slots
    assert entry["free"] == 68 - 16
    assert len(entry["states"]) == 68
    assert entry["states"][8:24] == ["maintenance"] * 16  # 08:00-12:00 maintenance
    assert len(entry["prices"]) == 68
    assert entry["prices"][0] == 200000.0
    assert entry["prices"][-1] == 230000.0


def test_field_slot_grid_and_prices(client, seeded):
    response = client.get(
        f"/api/fields/{seeded['field_id']}/availability?date={TOMORROW.isoformat()}"
    )
    assert response.status_code == 200
    body = response.json()
    assert body["openAt"] == "06:00" and body["closeAt"] == "23:00"
    slots = body["slots"]
    assert len(slots) == 68
    by_start = {slot["start"]: slot for slot in slots}
    assert by_start["12:00"]["state"] == "free"
    assert by_start["12:00"]["price_per_hour"] == 200000.0
    assert by_start["18:00"]["price_per_hour"] == 230000.0


def test_unknown_field_is_404(client, seeded):  # noqa: ARG001
    assert client.get(f"/api/fields/9999/availability?date={TOMORROW.isoformat()}").status_code == 404


# ---- booking creation ----


def test_quarter_hour_booking_is_priced_by_the_minute(client, seeded):
    user = make_user(client, "booker@bk88.vn")

    def book(start, minutes):
        return client.post(
            "/api/bookings",
            json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
                  "start_time": start, "duration_minutes": minutes},
            headers=auth(user["token"]),
        )

    created = book("16:45", 75)
    assert created.status_code == 201, created.text
    assert created.json()["end_time"] == "18:00"
    assert created.json()["total_amount"] == 200000 * 0.25 + 230000  # 15 min standard, 1h prime
    assert book("17:45", 60).status_code == 409
    assert book("18:00", 60).status_code == 201


def test_create_booking_prices_rule_rates(client, seeded):
    user = make_user(client, "booker@bk88.vn")
    response = client.post(
        "/api/bookings",
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "18:00",
            "duration_minutes": 90,
        },
        headers=auth(user["token"]),
    )
    assert response.status_code == 201, response.text
    booking = response.json()
    assert booking["status"] == "PENDING"
    assert booking["total_amount"] == 230000.0 * 1.5   # 1.5h prime
    assert booking["start_time"] == "18:00" and booking["end_time"] == "19:30"


def test_overlapping_booking_rejected_409(client, seeded):
    user = make_user(client, "booker@bk88.vn")
    client.post(
        "/api/bookings",
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "18:00",
            "duration_minutes": 90,
        },
        headers=auth(user["token"]),
    )
    response = client.post(
        "/api/bookings",
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "19:00",
            "duration_minutes": 60,
        },
        headers=auth(user["token"]),
    )
    assert response.status_code == 409
    assert "Slot conflict" in response.json()["detail"]


def test_maintenance_window_blocks_booking(client, seeded):
    user = make_user(client, "booker@bk88.vn")
    response = client.post(
        "/api/bookings",
        json={
            "field_id": seeded["maint_field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "10:00",
            "duration_minutes": 60,
        },
        headers=auth(user["token"]),
    )
    assert response.status_code == 409
    assert "maintenance" in response.json()["detail"]
    assert "Repainting" in response.json()["detail"]

    grid = client.get(
        f"/api/fields/{seeded['maint_field_id']}/availability?date={TOMORROW.isoformat()}"
    ).json()["slots"]
    slot_10 = next(slot for slot in grid if slot["start"] == "10:00")
    assert slot_10["state"] == "maintenance"
    assert slot_10["reason"] == "Repainting"


def test_off_grid_and_past_closing_rejected(client, seeded):
    user = make_user(client, "booker@bk88.vn")
    for payload in (
        {"start_time": "18:05", "duration_minutes": 60},   # off the grid
        {"start_time": "22:15", "duration_minutes": 60},   # runs past closing
        {"start_time": "18:00", "duration_minutes": 45},   # shorter than an hour
        {"start_time": "18:00", "duration_minutes": 70},   # not a quarter-hour length
        {"start_time": "18:00", "duration_minutes": 195},  # longer than three hours
    ):
        response = client.post(
            "/api/bookings",
            json={"field_id": seeded["field_id"],
                  "booking_date": TOMORROW.isoformat(), **payload},
            headers=auth(user["token"]),
        )
        assert response.status_code == 422, response.text


# ---- listing & RBAC ----


def test_list_bookings_scope_rules(client, seeded):  # noqa: ARG001
    customer = make_user(client, "cust@bk88.vn")
    admin = make_user(client, "bigadmin@bk88.vn", role="ADMIN")

    client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    )
    mine = client.get("/api/bookings", headers=auth(customer["token"]))
    assert mine.status_code == 200 and len(mine.json()) == 1

    # a customer cannot list everyone's bookings
    assert client.get(
        "/api/bookings?scope=all", headers=auth(customer["token"])
    ).status_code == 403

    # admin can
    everything = client.get("/api/bookings?scope=all", headers=auth(admin["token"]))
    assert everything.status_code == 200
    assert {b["user_name"] for b in everything.json()} == {"Cust"}


# ---- status transitions ----


def test_owner_can_cancel_but_not_confirm(client, seeded):
    customer = make_user(client, "cust@bk88.vn")
    admin = make_user(client, "bigadmin@bk88.vn", role="ADMIN")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()

    confirm = client.patch(
        f"/api/bookings/{booking['booking_id']}/status",
        json={"status": "CONFIRMED"},
        headers=auth(customer["token"]),
    )
    assert confirm.status_code == 403

    cancel = client.patch(
        f"/api/bookings/{booking['booking_id']}/status",
        json={"status": "CANCELLED"},
        headers=auth(customer["token"]),
    )
    assert cancel.status_code == 200 and cancel.json()["status"] == "CANCELLED"

    # admin confirm their own is fine on a fresh booking
    booking2 = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "20:00", "duration_minutes": 60},
        headers=auth(admin["token"]),
    ).json()
    confirmed = client.patch(
        f"/api/bookings/{booking2['booking_id']}/status",
        json={"status": "CONFIRMED"},
        headers=auth(admin["token"]),
    )
    assert confirmed.status_code == 200 and confirmed.json()["status"] == "CONFIRMED"


def test_cancelled_slot_can_be_rebooked(client, seeded):
    customer = make_user(client, "cust@bk88.vn")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()
    client.patch(
        f"/api/bookings/{booking['booking_id']}/status",
        json={"status": "CANCELLED"},
        headers=auth(customer["token"]),
    )
    rebook = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    )
    assert rebook.status_code == 201


# ---- add-on services & stock ----


def test_add_service_deducts_stock_and_recalculates(client, seeded):
    customer = make_user(client, "cust@bk88.vn")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()

    response = client.post(
        f"/api/bookings/{booking['booking_id']}/services",
        json={"service_id": seeded["service_id"], "quantity": 3},
        headers=auth(customer["token"]),
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["service_amount"] == 30000.0
    assert body["total_amount"] == 230000.0 + 30000.0

    with engine.connect() as conn:
        stock = conn.execute(
            text("SELECT stock_quantity FROM SERVICES WHERE service_id = :s"),
            {"s": seeded["service_id"]},
        ).scalar()
    assert int(stock) == 5 - 3

    # duplicate line item is rejected with a helpful message
    dup = client.post(
        f"/api/bookings/{booking['booking_id']}/services",
        json={"service_id": seeded["service_id"], "quantity": 1},
        headers=auth(customer["token"]),
    )
    assert dup.status_code == 409


def test_insufficient_stock_is_409(client, seeded):
    customer = make_user(client, "cust@bk88.vn")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()
    response = client.post(
        f"/api/bookings/{booking['booking_id']}/services",
        json={"service_id": seeded["service_id"], "quantity": 99},
        headers=auth(customer["token"]),
    )
    assert response.status_code == 409
    assert "Insufficient stock" in response.json()["detail"]


# ---- payments ----


def test_deposit_and_over_balance_rules(client, seeded):
    admin = make_user(client, "desk@bk88.vn", role="ADMIN")
    customer = make_user(client, "cust@bk88.vn")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()

    deposit = client.post(
        "/api/payments",
        json={
            "booking_id": booking["booking_id"],
            "amount": 1,
            "payment_type": "DEPOSIT",
            "payment_method": "CASH",
        },
        headers=auth(customer["token"]),
    )
    assert deposit.status_code == 201
    assert deposit.json()["payment_status"] == "PENDING"
    assert deposit.json()["paid_at"] is None
    assert deposit.json()["amount"] == 69000

    admin_headers = auth(admin["token"])
    customer_headers = auth(customer["token"])
    pending_booking = client.get("/api/bookings?scope=all", headers=admin_headers).json()[0]
    assert pending_booking["pending_deposit_amount"] == 69000
    assert pending_booking["pending_deposit_method"] == "CASH"
    assert pending_booking["paid_amount"] == 0

    retry = client.post("/api/payments", headers=customer_headers, json={
        "booking_id": booking["booking_id"], "payment_type": "DEPOSIT", "payment_method": "CASH",
    })
    assert retry.status_code == 201, retry.text
    assert retry.json() == deposit.json()

    confirm = client.post("/api/payments", headers=admin_headers, json={
        "booking_id": booking["booking_id"], "payment_type": "DEPOSIT",
    })
    assert confirm.status_code == 201, confirm.text
    assert confirm.json()["payment_status"] == "PAID"
    assert confirm.json()["payment_method"] == "CASH"
    assert confirm.json()["id"] == deposit.json()["id"]
    assert confirm.json()["amount"] == 69000
    assert confirm.json()["paid_at"] is not None
    paid_booking = client.get("/api/bookings?scope=all", headers=admin_headers).json()[0]
    assert paid_booking["paid_amount"] == 69000
    assert paid_booking["pending_deposit_amount"] == 0

    over = client.post(
        "/api/payments",
        json={
            "booking_id": booking["booking_id"],
            "amount": 9999999,
            "payment_type": "FULL",
            "payment_method": "BANK_TRANSFER",
        },
        headers=auth(admin["token"]),
    )
    assert over.status_code == 422
    assert "balance" in over.json()["detail"]

    listing = client.get(
        f"/api/bookings/{booking['booking_id']}/payments",
        headers=auth(customer["token"]),
    )
    assert listing.status_code == 200
    assert len(listing.json()) == 1
    assert listing.json()[0]["id"] == deposit.json()["id"]
    assert listing.json()[0]["payment_status"] == "PAID"


def test_cannot_pay_for_someone_elses_booking(client, seeded):
    owner = make_user(client, "owner@bk88.vn")
    intruder = make_user(client, "intruder@bk88.vn")
    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(owner["token"]),
    ).json()
    response = client.post(
        "/api/payments",
        json={
            "booking_id": booking["booking_id"],
            "amount": 1000,
            "payment_type": "DEPOSIT",
            "payment_method": "CASH",
        },
        headers=auth(intruder["token"]),
    )
    assert response.status_code == 403


# ---- reports (Admin only) ----


def test_reports_rbac_and_content(client, seeded):
    admin = make_user(client, "bigadmin@bk88.vn", role="ADMIN")
    customer = make_user(client, "cust@bk88.vn")

    booking = client.post(
        "/api/bookings",
        json={"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
              "start_time": "18:00", "duration_minutes": 60},
        headers=auth(customer["token"]),
    ).json()
    paid = client.post(
        "/api/payments",
        json={
            "booking_id": booking["booking_id"],
            "amount": 230000,
            "payment_type": "FULL",
            "payment_method": "BANK_TRANSFER",
        },
        headers=auth(admin["token"]),
    )

    assert paid.status_code == 201, paid.text

    forbidden = client.get("/api/reports/revenue", headers=auth(customer["token"]))
    assert forbidden.status_code == 403

    report = client.get("/api/reports/revenue?days=30", headers=auth(admin["token"]))
    assert report.status_code == 200
    body = report.json()
    assert body["total_revenue"] == 230000.0
    assert body["revenue_by_field"][0]["name"] == "Test Pitch"
    assert body["status_counts"]["PENDING"] == 1


def test_cancellation_is_terminal_and_restocks_once(client, seeded):
    customer = make_user(client, "player@bk88.vn")
    admin = make_user(client, "desk@bk88.vn", role="ADMIN")
    draft = {"field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
             "start_time": "18:00", "duration_minutes": 60}
    response = client.post("/api/bookings", headers=auth(customer["token"]), json=draft)
    assert response.status_code == 201, response.text
    bid = response.json()["booking_id"]
    assert client.post(f"/api/bookings/{bid}/services", headers=auth(customer["token"]),
                       json={"service_id": seeded["service_id"], "quantity": 2}).status_code == 201
    for _ in range(2):
        assert client.patch(f"/api/bookings/{bid}/status", headers=auth(customer["token"]),
                            json={"status": "CANCELLED"}).status_code == 200
    with engine.connect() as conn:
        assert conn.execute(text("SELECT stock_quantity FROM SERVICES")).scalar_one() == 5
    assert client.post("/api/bookings", headers=auth(customer["token"]), json=draft).status_code == 201
    assert client.patch(f"/api/bookings/{bid}/status", headers=auth(admin["token"]),
                        json={"status": "CONFIRMED"}).status_code == 409
    with pytest.raises(DBAPIError, match="Slot conflict"):
        with engine.begin() as conn:
            conn.execute(text("UPDATE BOOKINGS SET status = 'CONFIRMED' WHERE booking_id = :bid"),
                         {"bid": bid})


def test_refund_after_cancellation_updates_balance_and_revenue(client, seeded):
    customer = make_user(client, "player@bk88.vn")
    admin = make_user(client, "manager@bk88.vn", role="ADMIN")
    booking = client.post("/api/bookings", headers=auth(customer["token"]), json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "18:00", "duration_minutes": 60,
    })
    assert booking.status_code == 201, booking.text
    bid = booking.json()["booking_id"]
    payload = {"booking_id": bid, "payment_method": "CASH", "payment_type": "FULL", "amount": 230000}
    assert client.post("/api/payments", headers=auth(customer["token"]), json=payload).status_code == 403
    assert client.post("/api/payments", headers=auth(admin["token"]), json=payload).status_code == 201
    assert client.patch(f"/api/bookings/{bid}/status", headers=auth(customer["token"]),
                        json={"status": "CANCELLED"}).status_code == 200
    payload.update(payment_type="REFUND", amount=230000.01)
    assert client.post("/api/payments", headers=auth(admin["token"]), json=payload).status_code == 422
    payload["amount"] = 30000
    assert client.post("/api/payments", headers=auth(admin["token"]), json=payload).status_code == 201
    mine = client.get("/api/bookings", headers=auth(customer["token"])).json()
    assert mine[0]["paid_amount"] == 200000
    report = client.get("/api/reports/revenue", headers=auth(admin["token"])).json()
    assert report["total_revenue"] == 200000


def test_database_maintenance_triggers_reject_overlap_in_both_directions(client, seeded):
    customer = make_user(client, "maintenance@bk88.vn")
    params = {"uid": customer["user"]["user_id"], "fid": seeded["maint_field_id"],
              "day": TOMORROW, "start": "09:00", "end": "10:00"}
    insert_booking = text("""
        INSERT INTO BOOKINGS (user_id, field_id, booking_date, start_time, end_time, pitch_amount)
        VALUES (:uid, :fid, :day, :start, :end, 200000)
    """)
    with pytest.raises(DBAPIError, match="50001"):
        with engine.begin() as conn:
            conn.execute(insert_booking, params)

    # Maintenance ends at noon. The touching boundary must remain bookable.
    with engine.begin() as conn:
        conn.execute(insert_booking, {**params, "start": "12:00", "end": "13:00"})

    with pytest.raises(DBAPIError, match="50001"):
        with engine.begin() as conn:
            conn.execute(text("UPDATE BOOKINGS SET start_time = '11:30' WHERE field_id = :fid"), params)

    window = {"fid": params["fid"], "start": f"{TOMORROW.isoformat()} 12:30:00",
              "end": f"{TOMORROW.isoformat()} 13:30:00"}
    with pytest.raises(DBAPIError, match="50001"):
        with engine.begin() as conn:
            conn.execute(text("""
                INSERT INTO MAINTENANCE_LOGS (field_id, start_datetime, end_datetime)
                VALUES (:fid, :start, :end)
            """), window)

    with pytest.raises(DBAPIError, match="50001"):
        with engine.begin() as conn:
            conn.execute(text("UPDATE MAINTENANCE_LOGS SET end_datetime = :end WHERE field_id = :fid"),
                         window)



def test_full_settlement_invalidates_pending_deposit(client, seeded):
    admin = make_user(client, "settlement-desk@bk88.vn", role="ADMIN")
    customer = make_user(client, "settlement-customer@bk88.vn")
    customer_headers = auth(customer["token"])
    admin_headers = auth(admin["token"])
    booking = client.post("/api/bookings", headers=customer_headers, json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "18:00", "duration_minutes": 60,
    })
    assert booking.status_code == 201, booking.text
    bid = booking.json()["booking_id"]
    request = {"booking_id": bid, "payment_type": "DEPOSIT", "payment_method": "CASH"}
    assert client.post("/api/payments", headers=customer_headers, json=request).status_code == 201

    full = {**request, "payment_type": "FULL", "amount": booking.json()["total_amount"]}
    assert client.post("/api/payments", headers=admin_headers, json=full).status_code == 201
    listing = client.get(f"/api/bookings/{bid}/payments", headers=admin_headers)
    assert listing.status_code == 200
    assert {line["payment_type"]: line["payment_status"] for line in listing.json()} == {
        "DEPOSIT": "FAILED", "FULL": "PAID",
    }
    after = client.get("/api/bookings?scope=all", headers=admin_headers).json()[0]
    assert after["pending_deposit_amount"] == 0
    assert after["paid_amount"] == booking.json()["total_amount"]


# ---- maintenance schedule API (Admin only) ----


def test_maintenance_crud_and_bidirectional_overlap_409(client, seeded):
    admin = make_user(client, "maint-admin@bk88.vn", role="ADMIN")
    customer = make_user(client, "maint-customer@bk88.vn")

    # Customers cannot list or create maintenance schedules
    headers = auth(customer["token"])
    assert client.get("/api/maintenance", headers=headers).status_code == 403
    assert client.post(
        "/api/maintenance",
        headers=headers,
        json={
            "field_id": seeded["field_id"],
            "start_datetime": f"{TOMORROW.isoformat()}T14:00:00",
            "end_datetime": f"{TOMORROW.isoformat()}T16:00:00",
        },
    ).status_code == 403

    admin_headers = auth(admin["token"])
    initial = client.get("/api/maintenance", headers=admin_headers)
    assert initial.status_code == 200
    assert len(initial.json()) == 1
    assert initial.json()[0]["description"] == "Repainting"

    # 1. Customer books 18:00-19:30 -> Admin tries to schedule maintenance over it -> 409
    booking = client.post(
        "/api/bookings",
        headers=auth(customer["token"]),
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "18:00",
            "duration_minutes": 90,
        },
    )
    assert booking.status_code == 201, booking.text
    conflict = client.post(
        "/api/maintenance",
        headers=admin_headers,
        json={
            "field_id": seeded["field_id"],
            "start_datetime": f"{TOMORROW.isoformat()}T19:00:00",
            "end_datetime": f"{TOMORROW.isoformat()}T21:00:00",
            "description": "Floodlight swap",
        },
    )
    assert conflict.status_code == 409
    assert "Slot conflict" in conflict.json()["detail"]

    # 2. Admin schedules maintenance on a free window 14:00-16:00 -> 201
    created = client.post(
        "/api/maintenance",
        headers=admin_headers,
        json={
            "field_id": seeded["field_id"],
            "start_datetime": f"{TOMORROW.isoformat()}T14:00:00",
            "end_datetime": f"{TOMORROW.isoformat()}T16:00:00",
            "description": "Goal net replacement",
            "cost": 250000,
        },
    )
    assert created.status_code == 201, created.text
    mid = created.json()["id"]
    assert created.json()["description"] == "Goal net replacement"
    assert created.json()["cost"] == 250000.0

    # Customer sees maintenance state + reason and is blocked with 409 when booking 14:30-15:30
    slots = client.get(
        f"/api/fields/{seeded['field_id']}/availability?date={TOMORROW.isoformat()}"
    ).json()["slots"]
    slot_1430 = next(slot for slot in slots if slot["start"] == "14:30")
    assert slot_1430["state"] == "maintenance"
    assert slot_1430["reason"] == "Goal net replacement"

    blocked = client.post(
        "/api/bookings",
        headers=auth(customer["token"]),
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "14:30",
            "duration_minutes": 60,
        },
    )
    assert blocked.status_code == 409
    assert "Goal net replacement" in blocked.json()["detail"]

    # 3. Deleting the maintenance window frees the slots and allows booking
    deleted = client.delete(f"/api/maintenance/{mid}", headers=admin_headers)
    assert deleted.status_code == 204
    assert client.delete(f"/api/maintenance/{mid}", headers=admin_headers).status_code == 404

    reopened = client.post(
        "/api/bookings",
        headers=auth(customer["token"]),
        json={
            "field_id": seeded["field_id"],
            "booking_date": TOMORROW.isoformat(),
            "start_time": "14:30",
            "duration_minutes": 60,
        },
    )
    assert reopened.status_code == 201


@pytest.mark.parametrize("target, water_stock", [("NO_SHOW", 5), ("COMPLETED", 3), ("CANCELLED", 5)])
def test_terminal_booking_returns_service_stock_once(client, seeded, monkeypatch, target, water_stock):
    from datetime import datetime

    from app.routers import bookings

    admin = auth(make_user(client, "stock-admin@example.com", role="ADMIN")["token"])
    customer = auth(make_user(client, "stock-player@example.com")["token"])
    ball = client.post("/api/services", headers=admin, json={
        "name": "Ball", "unit": "MATCH", "unit_price": 12000,
        "stock_quantity": 3, "is_consumable": False,
    })
    assert ball.status_code == 201, ball.text
    ball_id = ball.json()["id"]
    booking = client.post("/api/bookings", headers=customer, json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "18:00", "duration_minutes": 60,
    })
    assert booking.status_code == 201, booking.text
    path = f"/api/bookings/{booking.json()['booking_id']}"
    for service_id in (seeded["service_id"], ball_id):
        added = client.post(path + "/services", headers=customer, json={
            "service_id": service_id, "quantity": 2,
        })
        assert added.status_code == 201, added.text
    assert client.patch(path + "/status", headers=admin, json={"status": "CONFIRMED"}).status_code == 200

    changed = client.patch(f"/api/services/{ball_id}", headers=admin, json={
        "unit_price": 99999, "is_active": False, "is_consumable": True,
    })
    assert changed.status_code == 200, changed.text
    end = datetime.combine(TOMORROW, datetime.strptime("19:00", "%H:%M").time(), now_vn().tzinfo)
    monkeypatch.setattr(bookings, "now_vn", lambda: end)
    for _ in range(2):
        updated = client.patch(path + "/status", headers=admin, json={"status": target})
        assert updated.status_code == 200, updated.text
        assert updated.json()["service_amount"] == 44000
    stock = {row["id"]: row["stock"] for row in
             client.get("/api/services", params={"active_only": "false"}).json()}
    assert stock == {seeded["service_id"]: water_stock, ball_id: 3}

    assert client.patch(f"/api/services/{ball_id}", headers=admin, json={"is_active": True}).status_code == 200
    next_booking = client.post("/api/bookings", headers=customer, json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "20:00", "duration_minutes": 60,
    })
    assert next_booking.status_code == 201, next_booking.text
    next_id = next_booking.json()["booking_id"]
    reused = client.post(f"/api/bookings/{next_id}/services", headers=customer,
                         json={"service_id": ball_id, "quantity": 3})
    assert reused.status_code == 201, reused.text


@pytest.mark.parametrize("target, deposit_status", [
    ("CANCELLED", "FAILED"), ("NO_SHOW", "FAILED"), ("COMPLETED", "PENDING"),
])
def test_void_booking_closes_pending_deposit(client, seeded, monkeypatch, target, deposit_status):
    from datetime import datetime

    from app.routers import bookings

    admin = auth(make_user(client, "deposit-admin@example.com", role="ADMIN")["token"])
    customer = auth(make_user(client, "deposit-player@example.com")["token"])
    booking = client.post("/api/bookings", headers=customer, json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "18:00", "duration_minutes": 60,
    })
    assert booking.status_code == 201, booking.text
    bid = booking.json()["booking_id"]
    deposit = client.post("/api/payments", headers=customer, json={
        "booking_id": bid, "payment_type": "DEPOSIT", "payment_method": "CASH",
    })
    assert deposit.json()["payment_status"] == "PENDING", deposit.text
    path = f"/api/bookings/{bid}/status"
    assert client.patch(path, headers=admin, json={"status": "CONFIRMED"}).status_code == 200

    end = datetime.combine(TOMORROW, datetime.strptime("19:00", "%H:%M").time(), now_vn().tzinfo)
    monkeypatch.setattr(bookings, "now_vn", lambda: end)
    updated = client.patch(path, headers=admin, json={"status": target})
    assert updated.status_code == 200, updated.text
    assert (updated.json()["pending_deposit_amount"] > 0) == (deposit_status == "PENDING")
    payments = client.get(f"/api/bookings/{bid}/payments", headers=admin).json()
    assert [p["payment_status"] for p in payments] == [deposit_status]


def test_admin_service_management(client, seeded):
    admin = auth(make_user(client, "catalogue-admin@example.com", role="ADMIN")["token"])
    customer = auth(make_user(client, "catalogue-player@example.com")["token"])
    services = "/api/services"
    existing = f"{services}/{seeded['service_id']}"
    payload = {"name": "Referee", "unit": "HOUR", "unit_price": 50000,
               "stock_quantity": 1, "is_consumable": False}
    assert client.post(services, headers=customer, json=payload).status_code == 403
    assert client.patch(existing, headers=customer, json={"stock_delta": 1}).status_code == 403
    assert client.post(services, headers=admin, json=payload | {"unit_price": -1}).status_code == 422
    created = client.post(services, headers=admin, json=payload)
    assert created.status_code == 201, created.text
    item = created.json()
    assert item["isConsumable"] is False and item["isActive"] is True
    assert client.post(services, headers=admin, json=payload).status_code == 409
    path = f"{services}/{item['id']}"
    assert client.patch(path, headers=admin, json={"stock_delta": -2}).status_code == 409
    assert client.patch(path, headers=admin, json={"stock_quantity": 0, "stock_delta": 1}).status_code == 422
    assert client.patch(existing, headers=admin, json={"name": "Referee"}).status_code == 409
    assert client.patch(f"{services}/2147483647", headers=admin, json={"is_active": False}).status_code == 404
    updated = client.patch(path, headers=admin, json={
        "name": "Match referee", "stock_delta": 4, "unit_price": 90000, "is_active": False,
    })
    assert updated.status_code == 200, updated.text
    assert updated.json() == item | {"name": "Match referee", "stock": 5,
                                     "unitPrice": 90000, "isActive": False}
    assert item["id"] not in {row["id"] for row in client.get(services).json()}
    assert updated.json() in client.get(services, params={"active_only": "false"}).json()


def test_stock_delta_and_booking_deduction_compose(client, seeded):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier

    admin = auth(make_user(client, "restock-admin@example.com", role="ADMIN")["token"])
    customer = auth(make_user(client, "restock-player@example.com")["token"])
    draft = client.post("/api/bookings", headers=customer, json={
        "field_id": seeded["field_id"], "booking_date": TOMORROW.isoformat(),
        "start_time": "18:00", "duration_minutes": 60,
    })
    assert draft.status_code == 201, draft.text
    bid, sid = draft.json()["booking_id"], seeded["service_id"]
    start = Barrier(2)

    def restock():
        start.wait(timeout=5)
        return client.patch(f"/api/services/{sid}", headers=admin, json={"stock_delta": 4})

    def book():
        start.wait(timeout=5)
        return client.post(f"/api/bookings/{bid}/services", headers=customer,
                           json={"service_id": sid, "quantity": 2})

    with ThreadPoolExecutor(max_workers=2) as pool:
        restocked, reserved = pool.submit(restock), pool.submit(book)
        assert restocked.result(timeout=15).status_code == 200
        assert reserved.result(timeout=15).status_code == 201
    assert client.get("/api/services").json()[0]["stock"] == 7
