"""Business logic for creating and reading analyses (no HTTP and no AI code here)."""
import json
import logging

from fastapi import Request, UploadFile
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.database.models import Analysis, Event, User
from app.schemas.analysis import AnalysisConfig
from app.services import audit_service, storage_service

logger = logging.getLogger(__name__)


def parse_config(raw: str) -> AnalysisConfig:
    """Turn the 'config' form field (a JSON string) into a validated AnalysisConfig."""
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise AppError(422, "invalid_config", f"config is not valid JSON: {exc.msg}") from exc
    if not isinstance(data, dict):
        raise AppError(422, "invalid_config", "config must be a JSON object")
    try:
        return AnalysisConfig.model_validate(data)
    except ValidationError as exc:
        details = [
            {
                "field": ".".join(str(p) for p in e["loc"]) or "config",
                "message": e["msg"].removeprefix("Value error, "),
            }
            for e in exc.errors()
        ]
        raise AppError(
            422, "invalid_config", "Analysis configuration is invalid", {"details": details}
        ) from exc


def effective_features(configuration: dict | None) -> dict[str, bool] | None:
    """Which detection features ran for a stored configuration (None if it cannot be read).

    Rows saved before the six-feature upgrade have no `enabled_features`; re-validating them
    fills in the defaults they actually ran with (intrusion, line crossing, unattended object).
    """
    try:
        return dict(AnalysisConfig.model_validate(configuration or {}).enabled_features)
    except ValidationError:
        return None


def create_analysis(
    db: Session, upload: UploadFile, config: AnalysisConfig, user: User
) -> Analysis:
    """Validate + store the upload, then insert a queued analysis row."""
    display_name = storage_service.safe_display_name(upload.filename)
    ext = storage_service.validate_type(display_name, upload.content_type)

    analysis_id = storage_service.new_analysis_id()
    video_rel = storage_service.save_upload(upload, analysis_id, ext)

    analysis = Analysis(
        id=analysis_id,
        original_filename=display_name,
        organization_id=user.organization_id,
        created_by=user.id,
        video_path=video_rel,
        status="queued",
        configuration=config.to_storage(),
    )
    try:
        db.add(analysis)
        db.commit()
    except Exception:
        db.rollback()
        storage_service.remove_analysis_files(analysis_id)
        logger.exception("Could not save analysis %s", analysis_id)
        raise
    db.refresh(analysis)
    logger.info("Analysis %s queued (%s)", analysis_id, display_name)
    return analysis


def get_analysis_or_404(db: Session, analysis_id: str) -> Analysis:
    analysis = db.get(Analysis, analysis_id) if storage_service.is_valid_analysis_id(analysis_id) else None
    if analysis is None:
        raise AppError(404, "analysis_not_found", f"Analysis '{analysis_id}' not found")
    return analysis


def list_analyses(
    db: Session, user: User, status: str | None, limit: int, offset: int
) -> tuple[list[tuple[Analysis, int, int]], int]:
    """Newest first, limited to the user's organization.

    Returns ([(analysis, event_count, pending_review_count)], total_matching)."""
    event_count = (
        select(func.count(Event.id))
        .where(Event.analysis_id == Analysis.id)
        .correlate(Analysis)
        .scalar_subquery()
    )
    pending_count = (
        select(func.count(Event.id))
        .where(Event.analysis_id == Analysis.id, Event.review_status == "pending")
        .correlate(Analysis)
        .scalar_subquery()
    )
    query = select(Analysis, event_count, pending_count)
    count_query = select(func.count()).select_from(Analysis)
    if status:
        query = query.where(Analysis.status == status)
        count_query = count_query.where(Analysis.status == status)
    if user.role != "super_admin":
        query = query.where(Analysis.organization_id == user.organization_id)
        count_query = count_query.where(Analysis.organization_id == user.organization_id)
    rows = db.execute(
        query.order_by(Analysis.created_at.desc(), Analysis.id.desc()).limit(limit).offset(offset)
    ).all()
    total = db.scalar(count_query) or 0
    return [(a, n, p) for a, n, p in rows], total


def can_access(user: User, analysis: Analysis) -> bool:
    """Tenant isolation: users only touch their own organization's analyses.
    The platform super admin is not tied to an organization and can see all."""
    if user.role == "super_admin":
        return True
    return analysis.organization_id is not None and analysis.organization_id == user.organization_id


def get_scoped_analysis(
    db: Session, analysis_id: str, user: User, request: Request | None = None
) -> Analysis:
    """404 for unknown AND for other organizations' analyses (never confirm they exist)."""
    analysis = get_analysis_or_404(db, analysis_id)
    if not can_access(user, analysis):
        audit_service.record(
            "access.denied",
            "video",
            f"{user.email} tried to open an analysis of another organization",
            "Failed",
            user=user,
            request=request,
            resource_type="analysis",
            resource_id=analysis_id,
            details={"owner_organization_id": analysis.organization_id},
        )
        raise AppError(404, "analysis_not_found", f"Analysis '{analysis_id}' not found")
    return analysis


def event_counts(db: Session, analysis_id: str) -> dict[str, int]:
    rows = db.execute(
        select(Event.event_type, func.count())
        .where(Event.analysis_id == analysis_id)
        .group_by(Event.event_type)
        .order_by(Event.event_type)
    ).all()
    return {event_type: count for event_type, count in rows}
