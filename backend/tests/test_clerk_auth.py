"""Clerk mode end to end: RS256 tokens checked against a local JWKS server."""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm
from sqlalchemy import text

from app.core import security
from app.core.config import settings
from app.db.session import engine

ISSUER = "https://clerk.test"


@pytest.fixture()
def sign(client, monkeypatch):  # noqa: ARG001 - client gives a clean USERS table
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwks = json.dumps({"keys": [
        {**RSAAlgorithm.to_jwk(key.public_key(), as_dict=True), "kid": "k1", "use": "sig", "alg": "RS256"}
    ]}).encode()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            self.send_response(200)
            self.end_headers()
            self.wfile.write(jwks)

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setattr(settings, "clerk_jwks_url", f"http://127.0.0.1:{server.server_port}/jwks")
    monkeypatch.setattr(settings, "clerk_issuer", ISSUER)
    monkeypatch.setattr(security, "_clerk_jwk_client", None)

    def make(signing_key=key, **claims):
        now = int(time.time())
        body = {"sub": "user_clerk1", "iss": ISSUER, "iat": now, "exp": now + 60,
                "email": "real@example.com", "name": "Real User", **claims}
        token = jwt.encode(body, signing_key, algorithm="RS256", headers={"kid": "k1"})
        return {"Authorization": f"Bearer {token}"}

    yield make
    server.shutdown()
    server.server_close()


def test_clerk_user_syncs_as_customer_and_keeps_a_promoted_role(client, sign):
    assert client.get("/api/auth/me", headers=sign()).status_code == 401  # not synced yet
    synced = client.post("/api/auth/sync", headers=sign(role="ADMIN"))
    assert synced.status_code == 200 and synced.json()["role"] == "CUSTOMER"
    with engine.begin() as conn:
        conn.execute(text("UPDATE USERS SET role = 'ADMIN'"))
    assert client.post("/api/auth/sync", headers=sign()).json()["role"] == "ADMIN"
    assert client.get("/api/auth/me", headers=sign()).json()["email"] == "real@example.com"


def test_clerk_mode_rejects_bad_tokens(client, sign):
    stranger = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    dev = {"Authorization": f"Bearer {security.create_dev_token('user_clerk1', 'a@b.vn', 'A')}"}
    for headers in (sign(signing_key=stranger), sign(iss="https://evil.test"), sign(exp=1), dev):
        assert client.post("/api/auth/sync", headers=headers).status_code == 401
    assert client.post("/api/auth/sync", headers=sign(email=None)).status_code == 400
