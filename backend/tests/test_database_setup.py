"""Schema and seed behaviour against the SQL Server test database."""

from datetime import timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.clock import now_vn
from app.db import init_db
from app.db.scheduling import price_window
from app.db.session import engine
from tests.test_booking_api import auth, make_user, seeded  # noqa: F401 - fixture


def add_rule(field_id: int, day: int, start: str, end: str) -> None:
    with engine.begin() as conn:
        conn.execute(
            text("INSERT INTO PRICING_RULES (field_id, day_of_week, start_time, end_time, "
                 "price_per_hour, label) VALUES (:f, :d, :s, :e, 1, 'PEAK')"),
            {"f": field_id, "d": day, "s": start, "e": end},
        )


def test_pricing_rules_reject_overlap_but_allow_adjacent_windows(seeded):  # noqa: F811
    field_id = seeded["field_id"]
    with pytest.raises(DBAPIError, match="Pricing conflict"):
        add_rule(field_id, 1, "16:30", "17:30")
    add_rule(field_id, 1, "23:00", "23:30")
    with pytest.raises(DBAPIError, match="Pricing conflict"), engine.begin() as conn:
        conn.execute(text("UPDATE PRICING_RULES SET start_time = '22:00' WHERE start_time = '23:00'"))
    with engine.begin() as conn:  # a price-only change must still work
        conn.execute(text("UPDATE PRICING_RULES SET price_per_hour = 2"))


def test_lifetime_value_excludes_cancelled_and_no_show(client, seeded):  # noqa: F811
    player = make_user(client, "ltv@example.com")["user"]["user_id"]
    admin = make_user(client, "ltv-admin@example.com", "ADMIN")
    with engine.begin() as conn:
        for hour, status in enumerate(
            ("PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "NO_SHOW"), start=10
        ):
            conn.execute(
                text("INSERT INTO BOOKINGS (user_id, field_id, booking_date, start_time, end_time, "
                     "status, pitch_amount) VALUES (:u, :f, '2030-01-02', :s, :e, :st, 100000)"),
                {"u": player, "f": seeded["field_id"], "s": f"{hour}:00", "e": f"{hour + 1}:00",
                 "st": status},
            )
    report = client.get("/api/reports/revenue", headers=auth(admin["token"])).json()
    assert report["top_customers"] == [{  # the admin has no bookings, so is not listed
        "user_id": player, "full_name": "Ltv", "total_bookings": 5,
        "lifetime_value": 300000.0, "cancellations": 1, "no_shows": 1,
    }]


def test_utilization_covers_the_whole_period_and_skips_future_matches(client, seeded):  # noqa: F811
    admin = make_user(client, "util-admin@example.com", "ADMIN")
    today = now_vn().date()
    with engine.begin() as conn:
        # Open 06:00-23:00 (17h): 3h24 is 20% of one day. The other two are outside 10 days.
        for offset in (-2, 1, -10):
            conn.execute(
                text("INSERT INTO BOOKINGS (user_id, field_id, booking_date, start_time, end_time, "
                     "status, pitch_amount) VALUES (:u, :f, :d, '10:00', '13:24', 'CONFIRMED', 1)"),
                {"u": admin["user"]["user_id"], "f": seeded["field_id"],
                 "d": today + timedelta(days=offset)},
            )
    report = client.get("/api/reports/revenue?days=10", headers=auth(admin["token"])).json()
    assert [(r["name"], round(r["avg_utilization_pct"], 2), round(r["booked_hours"], 2))
            for r in report["utilization"]] == [("Test Pitch", 2.0, 3.4), ("Maint Pitch", 0.0, 0.0)]


def test_created_at_defaults_are_vietnam_time_and_legacy_defaults_migrate(client):
    find = text("SELECT name, definition FROM sys.default_constraints "
                "WHERE parent_object_id = OBJECT_ID('USERS') AND definition LIKE '%date%'")
    with engine.begin() as conn:
        name = conn.execute(find).one().name
        conn.execute(text(f"ALTER TABLE USERS DROP CONSTRAINT [{name}]"))
        conn.execute(text("ALTER TABLE USERS ADD DEFAULT GETDATE() FOR created_at"))
    init_db.run_script(engine, init_db.SQL_DIR / "01_schema.sql")
    make_user(client, "clock@example.com")
    with engine.connect() as conn:
        assert "getdate" not in conn.execute(find).one().definition
        created = conn.execute(text("SELECT created_at FROM USERS")).scalar_one()
    assert abs(created - now_vn().replace(tzinfo=None)) < timedelta(minutes=1)


def test_seed_prices_match_backend_and_rerun_survives_a_taken_slot(seeded, monkeypatch):  # noqa: F811
    monkeypatch.setattr("sys.argv", ["init_db"])
    init_db.main()
    with engine.begin() as conn:
        rows = conn.execute(text(
            "SELECT b.*, p.amount FROM BOOKINGS b LEFT JOIN PAYMENTS p ON p.booking_id = b.booking_id "
            "ORDER BY b.booking_date"
        )).mappings().all()
        assert [r["booking_date"] for r in rows] == [
            now_vn().date() + timedelta(days=n) for n in (2, 3)]
        for row, minutes in zip(rows, (90, 60)):
            assert float(row["pitch_amount"]) == price_window(
                conn, row["field_id"], row["booking_date"],
                row["start_time"].strftime("%H:%M"), minutes)
        assert float(rows[0]["amount"]) == round(float(rows[0]["pitch_amount"]) * 0.3)
        # another customer now holds the sample slots
        conn.execute(text("UPDATE BOOKINGS SET user_id = "
                          "(SELECT user_id FROM USERS WHERE email = 'charles@bk88.vn')"))
    init_db.main()
    with engine.connect() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM BOOKINGS")).scalar() == 2


def test_legacy_staff_and_payment_methods_migrate(client, seeded):  # noqa: F811
    user = make_user(client, "legacy@example.com")["user"]["user_id"]
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE USERS DROP CONSTRAINT CHK_USERS_role"))
        conn.execute(text("ALTER TABLE USERS ADD CONSTRAINT CHK_USERS_role "
                          "CHECK (role IN (N'CUSTOMER', N'STAFF', N'ADMIN'))"))
        conn.execute(text("ALTER TABLE PAYMENTS DROP CONSTRAINT CHK_PAYMENTS_method"))
        conn.execute(text("ALTER TABLE PAYMENTS ADD CONSTRAINT CHK_PAYMENTS_method "
                          "CHECK (payment_method IN (N'CASH', N'BANK_TRANSFER', N'E_WALLET', N'CARD'))"))
        conn.execute(text("UPDATE USERS SET role = 'STAFF'"))
        conn.execute(text("INSERT INTO BOOKINGS (user_id, field_id, booking_date, start_time, end_time) "
                          "VALUES (:u, :f, '2030-01-02', '10:00', '11:00')"),
                     {"u": user, "f": seeded["field_id"]})
        for method in ("CASH", "E_WALLET", "CARD"):
            conn.execute(text("INSERT INTO PAYMENTS (booking_id, amount, payment_type, payment_method) "
                              "SELECT booking_id, 1, 'FULL', :m FROM BOOKINGS"), {"m": method})
    for _ in range(2):  # the second run must be a no-op
        init_db.run_script(engine, init_db.SQL_DIR / "01_schema.sql")
    with engine.connect() as conn:
        assert conn.execute(text("SELECT role FROM USERS")).scalars().all() == ["CUSTOMER"]
        assert conn.execute(text("SELECT payment_method FROM PAYMENTS ORDER BY payment_id")).scalars().all() == [
            "CASH", "BANK_TRANSFER", "BANK_TRANSFER"]
    for statement in ("UPDATE USERS SET role = 'STAFF'", "UPDATE PAYMENTS SET payment_method = 'CARD'"):
        with pytest.raises(DBAPIError, match="CHK_"), engine.begin() as conn:
            conn.execute(text(statement))
