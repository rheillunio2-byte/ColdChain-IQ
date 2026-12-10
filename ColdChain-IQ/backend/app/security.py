"""Authentication helpers (standard library only).

Two kinds of caller:
  * machines (devices, scripts) use the shared `X-API-Key` header;
  * people use the admin login, which returns a signed, expiring bearer token.
"""
import base64
import hashlib
import hmac
import json
import secrets
import time

from fastapi import Header, HTTPException

from .config import settings

_ITERATIONS = 240_000
_DUMMY_HASH = ""  # filled lazily so wrong-username logins cost the same as wrong-password ones


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _ITERATIONS)
    # ":" separators (not "$") so the value survives .env / docker-compose variable interpolation
    return f"pbkdf2_sha256:{_ITERATIONS}:{_b64(salt)}:{_b64(digest)}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, iterations, salt, digest = stored.split(":")
        if scheme != "pbkdf2_sha256":
            return False
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), _unb64(salt), int(iterations))
        return hmac.compare_digest(candidate, _unb64(digest))
    except (ValueError, TypeError):
        return False


def check_login(username: str, password: str) -> bool:
    global _DUMMY_HASH
    if not _DUMMY_HASH:
        _DUMMY_HASH = hash_password("dummy")
    user_ok = hmac.compare_digest(username.encode(), settings.admin_username.encode())
    pass_ok = verify_password(password, settings.admin_password_hash if user_ok else _DUMMY_HASH)
    return user_ok and pass_ok


def auth_configured() -> bool:
    return bool(settings.admin_password_hash) and len(settings.auth_secret) >= 32


def auth_mode() -> str:
    """login = sign in with the admin account; open = dev only, nothing configured; locked = read-only UI."""
    if auth_configured():
        return "login"
    if settings.env == "development" and not settings.api_key:
        return "open"
    return "locked"


def make_token(username: str) -> tuple[str, int]:
    exp = int(time.time()) + settings.token_ttl_minutes * 60
    body = _b64(json.dumps({"sub": username, "exp": exp}, separators=(",", ":")).encode())
    sig = _b64(hmac.new(settings.auth_secret.encode(), body.encode(), hashlib.sha256).digest())
    return f"{body}.{sig}", exp


def read_token(token: str) -> str | None:
    if not auth_configured():
        return None
    try:
        body, sig = token.split(".")
        expected = _b64(hmac.new(settings.auth_secret.encode(), body.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig.encode(), expected.encode()):
            return None
        claims = json.loads(_unb64(body))
        if claims["exp"] < time.time() or claims["sub"] != settings.admin_username:
            return None
        return claims["sub"]
    except (ValueError, KeyError, TypeError):
        return None


def bearer(authorization: str) -> str | None:
    return read_token(authorization[7:].strip()) if authorization.lower().startswith("bearer ") else None


def _key_ok(given: str) -> bool:
    return bool(settings.api_key) and hmac.compare_digest(given.encode(), settings.api_key.encode())


def require_api_key(x_api_key: str = Header(default="")):
    """Machine ingestion. An unset key is tolerated only in development."""
    if not settings.api_key:
        if settings.env == "development":
            return
        raise HTTPException(503, "API_KEY is not configured on the server.")
    if not _key_ok(x_api_key):
        raise HTTPException(401, "Invalid or missing API key.")


def require_writer(authorization: str = Header(default=""), x_api_key: str = Header(default="")):
    """Management writes: admin bearer token, or the API key (scripts), or open mode in development."""
    if bearer(authorization) or _key_ok(x_api_key) or auth_mode() == "open":
        return
    if settings.env != "development" and not settings.api_key and not auth_configured():
        raise HTTPException(503, "Authentication is not configured on the server.")
    raise HTTPException(401, "Sign in or provide a valid API key.", headers={"WWW-Authenticate": "Bearer"})
