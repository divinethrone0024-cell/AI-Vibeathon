"""Password hashing (scrypt, standard library) and JWT creation/validation."""
import base64
import hashlib
import hmac
import os
from datetime import datetime, timedelta, timezone
from functools import cache

import jwt

from app.core.config import get_settings
from app.core.errors import AppError

ALGORITHM = "HS256"
MIN_SECRET_LENGTH = 32
MIN_PASSWORD_LENGTH = 8

_N, _R, _P = 2**15, 8, 1


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=n, r=r, p=p, maxmem=256 * n * r, dklen=32
    )


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    return f"scrypt${_N}${_R}${_P}${_b64(salt)}${_b64(_scrypt(password, salt, _N, _R, _P))}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, n, r, p, salt, digest = stored.split("$")
        if scheme != "scrypt":
            return False
        actual = _scrypt(password, base64.b64decode(salt), int(n), int(r), int(p))
        return hmac.compare_digest(actual, base64.b64decode(digest))
    except Exception:  # noqa: BLE001  - malformed hash must never raise to the caller
        return False


@cache
def _dummy_hash() -> str:
    return hash_password("dummy-password-for-timing")


def burn_password_time(password: str) -> None:
    """Do the same work as a real check, so unknown emails cannot be told apart by timing."""
    verify_password(password, _dummy_hash())


def check_password_strength(password: str) -> None:
    if len(password) < MIN_PASSWORD_LENGTH:
        raise ValueError(f"Password must be at least {MIN_PASSWORD_LENGTH} characters")


# ---------------- JWT ----------------

def ensure_secret_configured() -> str:
    secret = get_settings().jwt_secret
    if len(secret) < MIN_SECRET_LENGTH:
        raise RuntimeError(
            "JWT_SECRET is missing or shorter than 32 characters. Set it in backend/.env. "
            'Generate one with: python -c "import secrets; print(secrets.token_urlsafe(48))"'
        )
    return secret


def _encode(claims: dict, lifetime: timedelta) -> tuple[str, int]:
    now = datetime.now(timezone.utc)
    payload = {**claims, "iat": now, "exp": now + lifetime}
    token = jwt.encode(payload, ensure_secret_configured(), algorithm=ALGORITHM)
    return token, int(lifetime.total_seconds())


def create_access_token(user_id: str) -> tuple[str, int]:
    minutes = get_settings().jwt_expire_minutes
    return _encode({"sub": user_id, "scope": "access"}, timedelta(minutes=minutes))


def create_media_token(user_id: str, analysis_id: str) -> tuple[str, int]:
    """Short-lived token valid for ONE analysis's evidence/video, usable in <img>/<video> URLs."""
    seconds = get_settings().media_token_expire_seconds
    return _encode(
        {"sub": user_id, "scope": "media", "aid": analysis_id}, timedelta(seconds=seconds)
    )


def decode_token(token: str, scope: str, analysis_id: str | None = None) -> dict:
    """Validate signature, expiry and scope. Raises AppError(401) on any problem."""
    try:
        claims = jwt.decode(
            token,
            ensure_secret_configured(),
            algorithms=[ALGORITHM],
            options={"require": ["exp", "iat", "sub"]},
            leeway=10,
        )
    except jwt.ExpiredSignatureError as exc:
        raise _unauthorized("Token has expired") from exc
    except jwt.PyJWTError as exc:
        raise _unauthorized("Invalid token") from exc
    if claims.get("scope") != scope:
        raise _unauthorized("Invalid token")
    if scope == "media" and claims.get("aid") != analysis_id:
        raise _unauthorized("Invalid token")
    return claims


def _unauthorized(message: str) -> AppError:
    return AppError(
        401, "not_authenticated", message, headers={"WWW-Authenticate": "Bearer"}
    )
