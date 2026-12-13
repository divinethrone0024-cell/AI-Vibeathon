from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel

AuditResult = Literal["Success", "Failed", "Stopped"]


class AuditLogOut(BaseModel):
    id: int
    timestamp: datetime
    organization_id: str | None = None
    actor: str  # email, or "system"
    actor_role: str | None = None
    action: str
    module: str
    description: str
    result: AuditResult
    resource_type: str | None = None
    resource_id: str | None = None
    ip_address: str | None = None
    details: dict[str, Any] | None = None


class AuditLogList(BaseModel):
    items: list[AuditLogOut]
    total: int
    limit: int
    offset: int
