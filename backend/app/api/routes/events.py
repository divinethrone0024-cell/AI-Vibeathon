"""Human review of detected events."""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import ensure_permission, get_current_user
from app.api.routes.results import event_out
from app.database.connection import get_db
from app.database.models import User
from app.schemas.event import EventOut, ReviewRequest
from app.services import analysis_service, review_service

router = APIRouter(prefix="/api/v1/analyses", tags=["events"])


@router.patch("/{analysis_id}/events/{event_id}/review", response_model=EventOut)
def review_event(
    analysis_id: str,
    event_id: str,
    body: ReviewRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Confirm, dismiss, escalate (or reopen) an AI-detected event.

    The permission needed depends on the decision (see `review_service.REVIEW_PERMISSIONS`).
    Returns the updated event. Every change is recorded in the audit log.
    """
    ensure_permission(user, review_service.REVIEW_PERMISSIONS[body.status], request)
    analysis = analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    event = review_service.review_event(
        db, analysis, event_id, user, body.status, body.note, request
    )
    return event_out(analysis_id, event)
