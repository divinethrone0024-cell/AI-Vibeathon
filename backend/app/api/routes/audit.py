from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import AUDIT_VIEW, require_permission
from app.database.connection import get_db
from app.database.models import User
from app.schemas.audit import AuditLogList, AuditLogOut, AuditResult
from app.services import audit_service

router = APIRouter(prefix="/api/v1/audit-logs", tags=["audit"])


@router.get("", response_model=AuditLogList)
def list_audit_logs(
    action: Annotated[str | None, Query(max_length=64, description="Exact action, e.g. auth.login_failed")] = None,
    module: Annotated[str | None, Query(max_length=32)] = None,
    result: AuditResult | None = None,
    actor: Annotated[str | None, Query(max_length=255, description="Email contains")] = None,
    q: Annotated[str | None, Query(max_length=200, description="Description contains")] = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    organization_id: Annotated[str | None, Query(description="Super admin only")] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
    user: User = Depends(require_permission(AUDIT_VIEW)),
    db: Session = Depends(get_db),
):
    """Audit trail, newest first. Organization users only ever see their own organization."""
    if user.role == "super_admin":
        scope = organization_id.strip().upper() if organization_id else None  # None = everything
    else:
        scope = user.organization_id
    rows, total = audit_service.search(
        db,
        organization_id=scope,
        action=action,
        module=module,
        result=result,
        actor=actor,
        text=q,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
    )
    return AuditLogList(
        items=[
            AuditLogOut(
                id=r.id,
                timestamp=r.created_at,
                organization_id=r.organization_id,
                actor=r.actor_email,
                actor_role=r.actor_role,
                action=r.action,
                module=r.module,
                description=r.description,
                result=r.result,
                resource_type=r.resource_type,
                resource_id=r.resource_id,
                ip_address=r.ip_address,
                details=r.details,
            )
            for r in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )
