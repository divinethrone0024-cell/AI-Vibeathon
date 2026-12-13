"""Audit trail: who did what, when, from where.

Entries are written in their OWN short transaction so they are saved even when the request
that caused them fails or is rolled back (e.g. a failed login). A failure to write an audit
line is logged loudly but does not take the surveillance workflow down with it.
"""
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database.connection import SessionLocal
from app.database.models import AuditLog, User

logger = logging.getLogger(__name__)

SYSTEM_ACTOR = "system"
_SENSITIVE = ("password", "token", "secret", "authorization")
_MAX_DESCRIPTION = 1000


def _clean(value: Any, depth: int = 0) -> Any:
    """Drop anything that looks like a credential before it can reach the log."""
    if depth > 4:
        return "…"
    if isinstance(value, dict):
        return {
            str(k): _clean(v, depth + 1)
            for k, v in value.items()
            if not any(word in str(k).lower() for word in _SENSITIVE)
        }
    if isinstance(value, (list, tuple)):
        return [_clean(v, depth + 1) for v in value][:50]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value[:500] if isinstance(value, str) else value
    return str(value)[:500]


def client_ip(request: Request | None) -> str | None:
    return request.client.host if request is not None and request.client else None


def record(
    action: str,
    module: str,
    description: str,
    result: str = "Success",
    *,
    user: User | None = None,
    actor_email: str | None = None,
    actor_role: str | None = None,
    organization_id: str | None = None,
    request: Request | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    details: dict | None = None,
) -> None:
    try:
        if user is not None:
            actor_email = user.email
            actor_role = user.role
            organization_id = organization_id or user.organization_id
        entry = AuditLog(
            organization_id=organization_id,
            actor_user_id=user.id if user is not None else None,
            actor_email=(actor_email or SYSTEM_ACTOR)[:255],
            actor_role=actor_role,
            action=action,
            module=module,
            description=description[:_MAX_DESCRIPTION],
            result=result,
            resource_type=resource_type,
            resource_id=resource_id,
            ip_address=client_ip(request),
            details=_clean(details) if details else None,
        )
        with SessionLocal() as db:
            db.add(entry)
            db.commit()
    except Exception:  # noqa: BLE001
        logger.exception("AUDIT WRITE FAILED for action=%s resource=%s", action, resource_id)


def recent_failed_logins(db: Session, email: str, window_minutes: int) -> int:
    """Failed logins for this email since the later of (window start, last successful login)."""
    since = datetime.now(timezone.utc) - timedelta(minutes=window_minutes)
    last_success = db.scalar(
        select(func.max(AuditLog.created_at)).where(
            AuditLog.actor_email == email, AuditLog.action == "auth.login_success"
        )
    )
    if last_success is not None:
        if last_success.tzinfo is None:  # SQLite returns naive datetimes
            last_success = last_success.replace(tzinfo=timezone.utc)
        since = max(since, last_success)
    return (
        db.scalar(
            select(func.count())
            .select_from(AuditLog)
            .where(
                AuditLog.actor_email == email,
                AuditLog.action == "auth.login_failed",
                AuditLog.created_at > since,
            )
        )
        or 0
    )


def search(
    db: Session,
    *,
    organization_id: str | None,
    action: str | None = None,
    module: str | None = None,
    result: str | None = None,
    actor: str | None = None,
    text: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[AuditLog], int]:
    """Newest first. organization_id=None means 'all organizations' (super admin only)."""
    conditions = []
    if organization_id is not None:
        conditions.append(AuditLog.organization_id == organization_id)
    if action:
        conditions.append(AuditLog.action == action)
    if module:
        conditions.append(AuditLog.module == module)
    if result:
        conditions.append(AuditLog.result == result)
    if actor:
        conditions.append(AuditLog.actor_email.ilike(f"%{_escape_like(actor)}%", escape="\\"))
    if text:
        conditions.append(AuditLog.description.ilike(f"%{_escape_like(text)}%", escape="\\"))
    if date_from:
        conditions.append(AuditLog.created_at >= date_from)
    if date_to:
        conditions.append(AuditLog.created_at <= date_to)

    total = db.scalar(select(func.count()).select_from(AuditLog).where(*conditions)) or 0
    rows = db.scalars(
        select(AuditLog)
        .where(*conditions)
        .order_by(AuditLog.created_at.desc(), AuditLog.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return list(rows), total


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
