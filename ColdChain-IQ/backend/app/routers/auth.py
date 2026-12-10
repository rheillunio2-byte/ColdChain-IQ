import time

from fastapi import APIRouter, Header, HTTPException, Request
from pydantic import BaseModel, Field

from ..config import settings
from ..security import auth_configured, auth_mode, bearer, check_login, make_token

router = APIRouter(prefix="/api/auth", tags=["auth"])
_failures: dict[str, list[float]] = {}
MAX_FAILURES, WINDOW_S = 5, 300


class LoginIn(BaseModel):
    username: str = Field(max_length=100)
    password: str = Field(max_length=200)


@router.get("/status")
def status():
    return {"mode": auth_mode()}


@router.get("/me")
def me(authorization: str = Header(default="")):
    user = bearer(authorization)
    if not user:
        raise HTTPException(401, "Not signed in.")
    return {"username": user}


@router.post("/login")
def login(body: LoginIn, request: Request):
    if not auth_configured():
        raise HTTPException(503, "Login is not configured (set ADMIN_PASSWORD_HASH and AUTH_SECRET).")
    key = f"{request.client.host if request.client else '?'}|{body.username.lower()}"
    now = time.time()
    recent = [t for t in _failures.get(key, []) if now - t < WINDOW_S]
    if len(recent) >= MAX_FAILURES:
        raise HTTPException(429, "Too many failed attempts. Try again in a few minutes.")
    if not check_login(body.username, body.password):
        _failures[key] = recent + [now]
        raise HTTPException(401, "Incorrect username or password.")
    _failures.pop(key, None)
    token, exp = make_token(settings.admin_username)
    return {"token": token, "expires_at": exp, "username": settings.admin_username}
