"""Human review of AI-detected events.

The AI engine only raises *candidates*. Nothing here (or anywhere in the backend) marks an
event as confirmed automatically: a signed-in person must do it, and every decision is
written to the audit log with who, when, the previous status and their note.
"""
from datetime import datetime, timezone

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.database.models import Analysis, Event, User
from app.schemas.event import REVIEW_STATUS_VALUES
from app.services import audit_service

# Which existing frontend permission (frontend/src/auth/auth.ts) allows each decision:
#   operator / analyst / admins  alerts.acknowledge -> confirm a detection
#   operator / org admin / admin alerts.resolve     -> dismiss it as a false alarm
#   operator / org admin / admin alerts.update      -> escalate, or reopen a decision
# Change a rule here and nowhere else.
REVIEW_PERMISSIONS: dict[str, str] = {
    "confirmed": "alerts.acknowledge",
    "dismissed": "alerts.resolve",
    "escalated": "alerts.update",
    "pending": "alerts.update",  # reopening a decision
}


def review_event(
    db: Session,
    analysis: Analysis,
    event_id: str,
    user: User,
    status: str,
    note: str | None,
    request: Request | None = None,
) -> Event:
    # Lock the row so two reviewers acting at once cannot both "win" silently.
    event = db.scalar(
        select(Event)
        .where(Event.analysis_id == analysis.id, Event.event_id == event_id)
        .with_for_update()
    )
    if event is None:
        raise AppError(404, "event_not_found", f"Event '{event_id}' not found")

    previous = event.review_status
    if previous == status:
        db.rollback()  # release the lock
        raise AppError(
            409,
            "review_unchanged",
            f"Event is already '{status}'",
            {"review_status": previous, "reviewed_by": event.reviewed_by_email},
        )

    event.review_status = status
    event.reviewed_by = user.id
    event.reviewed_by_email = user.email
    event.reviewed_at = datetime.now(timezone.utc)
    event.review_note = note
    db.commit()
    db.refresh(event)

    audit_service.record(
        "event.reviewed",
        "video",
        f"{user.email} set {event_id} from '{previous}' to '{status}'",
        user=user,
        request=request,
        organization_id=analysis.organization_id,
        resource_type="analysis",
        resource_id=analysis.id,
        details={"event_id": event_id, "from": previous, "to": status, "note": note},
    )
    return event


def review_counts(db: Session, analysis_id: str) -> dict[str, int]:
    rows = dict(
        db.execute(
            select(Event.review_status, func.count())
            .where(Event.analysis_id == analysis_id)
            .group_by(Event.review_status)
        ).all()
    )
    return {status: rows.get(status, 0) for status in REVIEW_STATUS_VALUES}
