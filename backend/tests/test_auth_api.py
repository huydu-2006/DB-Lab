"""Sign-in / sign-up API tests against the SQL Server USERS table (dev fallback mode).

These exercise the real database flow: register writes a row into USERS,
login resolves it, sync upserts Clerk-style identities, /me reads the DB.
"""

import jwt
from sqlalchemy import text

from app.core.config import settings
from app.core.security import create_dev_token
from app.db.session import engine


def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def register(client, **overrides) -> dict:
    payload = {
        "email": "ron@bk88.vn",
        "full_name": "Ron Smith",
        "team_name": "BK United",
    }
    payload.update(overrides)
    response = client.post("/api/auth/dev/register", json=payload)
    assert response.status_code == 201, response.text
    return response.json()


# ---- sign-up (dev register) ----


def test_dev_register_persists_user_in_db(client):
    register(client, email="new@bk88.vn", full_name="New Player")
    with engine.connect() as conn:
        row = conn.execute(
            text("SELECT full_name, role, auth_provider FROM USERS WHERE email = :e"),
            {"e": "new@bk88.vn"},
        ).mappings().one()
    assert row["full_name"] == "New Player"
    assert row["role"] == "CUSTOMER"
    assert row["auth_provider"] == "CLERK"


def test_dev_register_rejects_duplicate_email(client):
    register(client, email="dup@bk88.vn", full_name="First")
    response = client.post(
        "/api/auth/dev/register",
        json={"email": "DUP@bk88.vn", "full_name": "Second"},
    )
    assert response.status_code == 409


def test_dev_register_rejects_duplicate_phone(client):
    register(client, email="first@bk88.vn", phone="0900000001")
    response = client.post("/api/auth/dev/register", json={
        "email": "second@bk88.vn", "full_name": "Second", "phone": "0900000001",
    })
    assert response.status_code == 409


def test_dev_register_allows_multiple_users_without_phone(client):
    """Regression: SQL Server UNIQUE rejects duplicate NULLs; the schema uses a
    filtered unique index so several phone-less accounts can coexist."""
    register(client, email="a@bk88.vn", full_name="No Phone A")
    register(client, email="b@bk88.vn", full_name="No Phone B")
    with engine.connect() as conn:
        count = conn.execute(
            text("SELECT COUNT(*) AS n FROM USERS WHERE phone IS NULL")
        ).mappings().one()
    assert count["n"] == 2


def test_dev_register_validates_payload(client):
    response = client.post(
        "/api/auth/dev/register",
        json={"email": "not-an-email", "full_name": ""},
    )
    assert response.status_code == 422


# ---- sign-in (dev login) ----


def test_dev_login_returns_profile_and_working_token(client):
    register(client, email="player@bk88.vn", full_name="Nam Frog")
    response = client.post("/api/auth/dev/login", json={"email": "player@bk88.vn"})
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["full_name"] == "Nam Frog"
    assert body["user"]["role"] == "CUSTOMER"

    me = client.get("/api/auth/me", headers=auth_header(body["token"]))
    assert me.status_code == 200
    assert me.json()["email"] == "player@bk88.vn"


def test_dev_login_unknown_email_is_404(client):
    response = client.post("/api/auth/dev/login", json={"email": "ghost@bk88.vn"})
    assert response.status_code == 404


# ---- Clerk sync (production sign-in/sign-up path) ----


def test_sync_creates_user_on_first_sign_in(client):
    token = create_dev_token("user_google123", "kid@gmail.com", "Kid Goblin")
    response = client.post("/api/auth/sync", headers=auth_header(token))
    assert response.status_code == 200
    body = response.json()
    assert body["clerk_user_id"] == "user_google123"
    assert body["role"] == "CUSTOMER"

    with engine.connect() as conn:
        count = conn.execute(
            text("SELECT COUNT(*) AS n FROM USERS WHERE clerk_user_id = :c"),
            {"c": "user_google123"},
        ).mappings().one()
    assert count["n"] == 1


def test_sync_is_idempotent_and_keeps_the_edited_profile(client):
    def sync(email: str, phone: str) -> dict:
        claims = jwt.decode(create_dev_token("user_u1", email, "Clerk Name"), options={"verify_signature": False})
        token = jwt.encode({**claims, "phone_number": phone}, settings.dev_auth_secret, algorithm="HS256")
        response = client.post("/api/auth/sync", headers=auth_header(token))
        assert response.status_code == 200, response.text
        return {**response.json(), "token": token}

    first = sync("old@bk88.vn", "0911111111")
    assert (first["full_name"], first["phone"]) == ("Clerk Name", "0911111111")
    client.patch("/api/auth/me", headers=auth_header(first["token"]),
                 json={"full_name": "My Name", "phone": "0922222222"})

    again = sync("new@bk88.vn", "0911111111")
    assert (again["full_name"], again["phone"], again["email"]) == ("My Name", "0922222222", "new@bk88.vn")
    with engine.connect() as conn:
        assert conn.execute(text("SELECT COUNT(*) FROM USERS")).scalar() == 1, "sync must update, not duplicate"


def test_sync_without_email_claim_is_rejected(client):
    token = create_dev_token("user_noemail", "", "")
    response = client.post("/api/auth/sync", headers=auth_header(token))
    assert response.status_code == 400


# ---- session guards ----


def test_me_without_token_is_401(client):
    assert client.get("/api/auth/me").status_code == 401


def test_me_with_garbage_token_is_401(client):
    response = client.get("/api/auth/me", headers=auth_header("garbage.token.here"))
    assert response.status_code == 401


def test_me_rejects_unsynced_identity(client):
    token = create_dev_token("user_never_synced", "ns@bk88.vn", "Ghost")
    response = client.get("/api/auth/me", headers=auth_header(token))
    assert response.status_code == 401
    assert "sync" in response.json()["detail"].lower()


# ---- profile updates (PATCH /api/auth/me) ----


def test_patch_me_updates_name_phone_and_team_and_allows_clearing_optional(client):
    reg = register(client, email="prof@bk88.vn", full_name="Original Name", team_name="Old FC")
    headers = auth_header(reg["token"])

    updated = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"full_name": "  Updated Name  ", "phone": " 0912345678 ", "team_name": "BK Stars"},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["full_name"] == "Updated Name"
    assert updated.json()["phone"] == "0912345678"
    assert updated.json()["team_name"] == "BK Stars"

    cleared = client.patch(
        "/api/auth/me",
        headers=headers,
        json={"phone": "   ", "team_name": ""},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["phone"] is None
    assert cleared.json()["team_name"] is None
    assert cleared.json()["full_name"] == "Updated Name"


def test_patch_me_rejects_duplicate_phone_and_invalid_payloads(client):
    register(client, email="owner1@bk88.vn", full_name="One", phone="0909999999")
    second = register(client, email="owner2@bk88.vn", full_name="Two")
    headers = auth_header(second["token"])

    assert client.patch("/api/auth/me", json={"full_name": "Anon"}).status_code == 401
    assert client.patch("/api/auth/me", headers=headers, json={}).status_code == 422
    assert client.patch("/api/auth/me", headers=headers, json={"full_name": "  "}).status_code == 422
    assert client.patch("/api/auth/me", headers=headers, json={"role": "ADMIN"}).status_code == 422
    assert client.patch(
        "/api/auth/me", headers=headers, json={"phone": "0909999999"}
    ).status_code == 409


def test_phone_must_look_like_a_phone_number(client):
    headers = auth_header(register(client)["token"])

    def patch(phone):
        return client.patch("/api/auth/me", headers=headers, json={"phone": phone}).status_code

    assert [patch(p) for p in ("abc", "1234567", "0901 abc 567", "0" * 16)] == [422] * 4
    assert [patch(p) for p in ("0901234567", "+84 901 234 567", "0901.234.567")] == [200] * 3
    assert client.post("/api/auth/dev/register", json={
        "email": "bad@bk88.vn", "full_name": "Bad", "phone": "abc",
    }).status_code == 422
