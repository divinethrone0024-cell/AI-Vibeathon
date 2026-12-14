"""Authentication and authorization dependencies."""
from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core import permissions, security
from app.core.errors import AppError
from app.database.connection import get_db
from app.database.models import User
from app.services import audit_service

_bearer = HTTPBearer(auto_error=False)

VIDEO_ANALYZE = "video.analyze"
AUDIT_VIEW = "audit.view"


def _not_authenticated(message: str = "Authentication required") -> AppError:
    return AppError(401, "not_authenticated", message, headers={"WWW-Authenticate": "Bearer"})


def _load_user(db: Session, claims: dict) -> User:
    user = db.get(User, claims["sub"])
    # Re-read from the DB on every request: deactivation / role changes apply immediately.
    if user is None or not user.is_active:
        raise _not_authenticated("Invalid token")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise _not_authenticated()
    return _load_user(db, security.decode_token(credentials.credentials, "access"))


def _deny(user: User, permission: str, request: Request) -> AppError:
    audit_service.record(
        "access.denied",
        "auth",
        f"{user.email} ({user.role}) attempted an action requiring '{permission}'",
        "Failed",
        user=user,
        request=request,
        details={"permission": permission, "path": request.url.path, "method": request.method},
    )
    return AppError(403, "forbidden", "You do not have permission to perform this action")


def ensure_permission(user: User, permission: str, request: Request) -> None:
    """Raise 403 (and audit it) unless the user's role holds `permission`."""
    if not permissions.has_permission(user.role, permission):
        raise _deny(user, permission, request)


def require_permission(permission: str):
    """Dependency factory: the user must be signed in AND hold `permission`."""

    def dependency(request: Request, user: User = Depends(get_current_user)) -> User:
        ensure_permission(user, permission, request)
        return user

    return dependency


def get_media_user(
    analysis_id: str,
    request: Request,
    token: str | None = Query(default=None, description="Short-lived media token"),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    """For evidence images / video, which <img> and <video> tags fetch without headers.

    Accepts the normal Bearer token, or a media token (from POST .../media-token) that is
    valid for this one analysis only and expires in minutes.
    """
    if credentials is not None:
        user = _load_user(db, security.decode_token(credentials.credentials, "access"))
    elif token:
        user = _load_user(db, security.decode_token(token, "media", analysis_id))
    else:
        raise _not_authenticated()
    if not permissions.has_permission(user.role, VIDEO_ANALYZE):
        raise _deny(user, VIDEO_ANALYZE, request)
    return user
