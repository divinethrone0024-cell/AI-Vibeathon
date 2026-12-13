"""Login logic: mirrors the portal rules in frontend/src/auth/auth.ts, enforced server-side."""
import logging
from datetime import datetime, timezone

from fastapi import Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import permissions, security
from app.core.config import get_settings
from app.core.errors import AppError
from app.database.models import User
from app.schemas.auth import LoginRequest, LoginResponse, UserOut
from app.services import audit_service

logger = logging.getLogger(__name__)

INVALID = "Invalid email, password, role or organization"


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        organization=user.organization_name,
        organization_id=user.organization_id,
        permissions=permissions.permissions_for(user.role),
    )


def _fail(request: Request, body: LoginRequest, reason: str, user: User | None) -> AppError:
    audit_service.record(
        "auth.login_failed",
        "auth",
        f"Failed login for {body.email}",
        "Failed",
        actor_email=body.email,
        actor_role=body.role,
        organization_id=(user.organization_id if user else None) or body.organization_id,
        request=request,
        details={"reason": reason, "portal_role": body.role},
    )
    # One generic message for every cause, so the response never reveals which part was wrong.
    return AppError(401, "invalid_credentials", INVALID)


def login(db: Session, body: LoginRequest, request: Request) -> LoginResponse:
    settings = get_settings()

    if (
        audit_service.recent_failed_logins(db, body.email, settings.login_lockout_minutes)
        >= settings.login_max_attempts
    ):
        audit_service.record(
            "auth.login_blocked",
            "auth",
            f"Login blocked for {body.email}: too many failed attempts",
            "Failed",
            actor_email=body.email,
            actor_role=body.role,
            request=request,
        )
        raise AppError(
            429,
            "too_many_attempts",
            f"Too many failed attempts. Try again in {settings.login_lockout_minutes} minutes.",
            headers={"Retry-After": str(settings.login_lockout_minutes * 60)},
        )

    user = db.scalar(select(User).where(User.email == body.email))
    if user is None:
        security.burn_password_time(body.password)
        raise _fail(request, body, "unknown_email", None)
    if not security.verify_password(body.password, user.password_hash):
        raise _fail(request, body, "wrong_password", user)
    if not user.is_active:
        raise _fail(request, body, "inactive_user", user)
    if user.role != body.role:
        raise _fail(request, body, "role_mismatch", user)
    if user.role == "super_admin":
        if body.organization_id:
            raise _fail(request, body, "org_given_for_super_admin", user)
    elif not body.organization_id or body.organization_id != (user.organization_id or "").upper():
        raise _fail(request, body, "organization_mismatch", user)

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    token, expires_in = security.create_access_token(user.id)
    audit_service.record(
        "auth.login_success", "auth", f"{user.email} signed in", user=user, request=request
    )
    return LoginResponse(access_token=token, expires_in=expires_in, user=user_out(user))
