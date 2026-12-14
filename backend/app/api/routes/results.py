"""Results, evidence image and annotated video endpoints."""
from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import VIDEO_ANALYZE, get_media_user, require_permission
from app.core import security
from app.core.errors import AppError
from app.database.connection import get_db
from app.database.models import Analysis, Event, User
from app.schemas.analysis import AnalysisResults
from app.schemas.auth import MediaToken
from app.schemas.event import EventOut
from app.services import analysis_service, audit_service, review_service, storage_service

router = APIRouter(prefix="/api/v1/analyses", tags=["results"])


def _base_url(analysis_id: str) -> str:
    return f"/api/v1/analyses/{analysis_id}"


def _require_completed(analysis: Analysis) -> None:
    if analysis.status == "completed":
        return
    message = {
        "queued": "Analysis is still queued",
        "processing": "Analysis is still processing",
        "failed": f"Analysis failed: {analysis.error_message or 'unknown error'}",
    }.get(analysis.status, "Analysis is not completed")
    raise AppError(409, f"analysis_{analysis.status}", message, {"status": analysis.status})


def event_out(analysis_id: str, event: Event) -> EventOut:
    return EventOut(
        event_id=event.event_id,
        event_type=event.event_type,
        track_id=event.track_id,
        timestamp_seconds=event.timestamp_seconds,
        frame_index=event.frame_index,
        details=event.event_details,
        evidence_url=(
            f"{_base_url(analysis_id)}/evidence/{event.event_id}" if event.evidence_path else None
        ),
        review_status=event.review_status,
        reviewed_by=event.reviewed_by_email,
        reviewed_at=event.reviewed_at,
        review_note=event.review_note,
    )


def _viewed(request: Request, user: User, action: str, description: str, analysis: Analysis, **details):
    audit_service.record(
        action,
        "video",
        description,
        user=user,
        request=request,
        organization_id=analysis.organization_id,
        resource_type="analysis",
        resource_id=analysis.id,
        details=details or None,
    )


@router.post("/{analysis_id}/media-token", response_model=MediaToken)
def create_media_token(
    analysis_id: str,
    request: Request,
    user: User = Depends(require_permission(VIDEO_ANALYZE)),
    db: Session = Depends(get_db),
):
    """Short-lived token for this analysis's evidence/video URLs (`?token=...`).

    Browsers cannot attach an Authorization header to <img src> / <video src>, so the
    frontend requests one of these and appends it to the URLs it gets from /results.
    """
    analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    token, expires_in = security.create_media_token(user.id, analysis_id)
    return MediaToken(token=token, expires_in=expires_in)


@router.get("/{analysis_id}/results", response_model=AnalysisResults)
def get_results(
    analysis_id: str,
    request: Request,
    user: User = Depends(require_permission(VIDEO_ANALYZE)),
    db: Session = Depends(get_db),
):
    analysis = analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    _require_completed(analysis)
    _viewed(request, user, "results.viewed", f"Viewed results of '{analysis.original_filename}'", analysis)

    events = db.scalars(
        select(Event)
        .where(Event.analysis_id == analysis_id)
        .order_by(Event.timestamp_seconds, Event.id)
    ).all()
    counts = analysis_service.event_counts(db, analysis_id)
    return AnalysisResults(
        analysis_id=analysis.id,
        status=analysis.status,
        total_events=len(events),
        event_counts=counts,
        review_counts=review_service.review_counts(db, analysis_id),
        events=[event_out(analysis_id, e) for e in events],
        annotated_video_url=(
            f"{_base_url(analysis_id)}/video" if analysis.output_video_path else None
        ),
        video_info=analysis.video_metadata,
        enabled_features=analysis_service.effective_features(analysis.configuration),
        configuration=analysis.configuration,
    )


@router.get("/{analysis_id}/evidence/{event_id}")
def get_evidence(
    analysis_id: str,
    event_id: str,
    request: Request,
    user: User = Depends(get_media_user),
    db: Session = Depends(get_db),
):
    analysis = analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    event = db.scalar(
        select(Event).where(Event.analysis_id == analysis_id, Event.event_id == event_id)
    )
    if event is None:
        raise AppError(404, "event_not_found", f"Event '{event_id}' not found")
    if not event.evidence_path:
        raise AppError(404, "evidence_not_found", "This event has no evidence image")
    path = storage_service.resolve(event.evidence_path)
    if not path.is_file():
        raise AppError(404, "evidence_not_found", "Evidence image is missing from storage")
    _viewed(request, user, "evidence.viewed", f"Viewed evidence {event_id}", analysis, event_id=event_id)
    return FileResponse(path, media_type="image/jpeg")


@router.get("/{analysis_id}/video")
def get_annotated_video(
    analysis_id: str,
    request: Request,
    user: User = Depends(get_media_user),
    db: Session = Depends(get_db),
):
    analysis = analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    _require_completed(analysis)
    if not analysis.output_video_path:
        raise AppError(404, "video_not_found", "No annotated video for this analysis")
    path = storage_service.resolve(analysis.output_video_path)
    if not path.is_file():
        raise AppError(404, "video_not_found", "Annotated video is missing from storage")
    # Log playback once, not for every Range chunk the browser requests while seeking.
    range_header = request.headers.get("range")
    if not range_header or range_header.replace(" ", "").startswith("bytes=0-"):
        _viewed(request, user, "video.viewed", f"Played annotated video of '{analysis.original_filename}'", analysis)
    # FileResponse supports HTTP Range requests, so browsers can seek.
    return FileResponse(path, media_type="video/mp4")
