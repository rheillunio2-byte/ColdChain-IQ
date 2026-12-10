import time

from app import security
from app.config import settings
from tests.test_api import post

SHIP = {"id": "CC-A", "product": "Fish", "category": "seafood", "origin": "a", "destination": "b"}


def enable_login(pw="correct-horse-1"):
    settings.admin_password_hash = security.hash_password(pw)
    settings.auth_secret = "x" * 40


def login(c, pw="correct-horse-1", user="admin"):
    return c.post("/api/auth/login", json={"username": user, "password": pw})


def test_password_hash_roundtrip():
    h = security.hash_password("s3cret-pass")
    assert security.verify_password("s3cret-pass", h) and not security.verify_password("nope", h)
    assert not security.verify_password("x", "garbage")


def test_open_mode_in_development_only(client):
    assert client.get("/api/auth/status").json()["mode"] == "open"
    assert client.post("/api/shipments", json=SHIP).status_code == 201
    settings.env = "production"
    assert client.get("/api/auth/status").json()["mode"] == "locked"
    assert client.post("/api/shipments", json={**SHIP, "id": "CC-B"}).status_code == 503


def test_login_flow_and_bearer_writes(client):
    enable_login()
    assert client.get("/api/auth/status").json()["mode"] == "login"
    assert client.post("/api/shipments", json=SHIP).status_code == 401           # no longer open
    assert login(client, pw="wrong").status_code == 401
    assert login(client, user="root").status_code == 401
    token = login(client).json()["token"]
    h = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/auth/me", headers=h).json() == {"username": "admin"}
    assert client.post("/api/shipments", json=SHIP, headers=h).status_code == 201
    assert client.patch("/api/shipments/CC-A", json={"status": "in_transit"}, headers=h).status_code == 200
    assert client.get("/api/shipments").status_code == 200                        # reads stay public


def test_bad_tampered_and_expired_tokens_rejected(client):
    enable_login()
    token = login(client).json()["token"]
    body, sig = token.split(".")
    for bad in (f"{body}.{sig[:-2]}xx", f"{body}x.{sig}", "garbage", ""):
        assert client.post("/api/shipments", json=SHIP, headers={"Authorization": f"Bearer {bad}"}).status_code == 401
    settings.token_ttl_minutes = -1
    expired = login(client).json()["token"]
    settings.token_ttl_minutes = 480
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_login_throttled_after_repeated_failures(client):
    enable_login()
    for _ in range(5):
        assert login(client, pw="bad").status_code == 401
    assert login(client, pw="bad").status_code == 429
    assert login(client).status_code == 429          # even the right password waits out the window


def test_login_unconfigured_is_503(client):
    assert login(client).status_code == 503


def test_api_key_still_works_for_scripts_and_ingestion_stays_key_only(setup):
    enable_login()
    settings.api_key = "k" * 12
    assert setup.post("/api/shipments", json={**SHIP, "id": "CC-K"}, headers={"X-API-Key": "k" * 12}).status_code == 201
    token = login(setup).json()["token"]
    # an admin token must not be usable to push telemetry: devices use the key
    r = setup.post("/api/telemetry", json={"device_id": "DEV-REAL", "temperature_c": 2}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 401
    assert post(setup).status_code == 401
