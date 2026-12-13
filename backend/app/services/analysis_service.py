"""Business logic for creating and reading analyses (no HTTP and no AI code here)."""
import json
import logging

from fastapi import UploadFile
from pydantic import ValidationError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.database.models import Analysis, Event
from app.schemas.analysis import AnalysisConfig
from app.services import storage_service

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


def create_analysis(db: Session, upload: UploadFile, config: AnalysisConfig) -> Analysis:
    """Validate + store the upload, then insert a queued analysis row."""
    display_name = storage_service.safe_display_name(upload.filename)
    ext = storage_service.validate_type(display_name, upload.content_type)

    analysis_id = storage_service.new_analysis_id()
    video_rel = storage_service.save_upload(upload, analysis_id, ext)

    analysis = Analysis(
        id=analysis_id,
        original_filename=display_name,
        video_path=video_rel,
        status="queued",
        configuration=config.model_dump(mode="json"),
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


def event_counts(db: Session, analysis_id: str) -> dict[str, int]:
    rows = db.execute(
        select(Event.event_type, func.count())
        .where(Event.analysis_id == analysis_id)
        .group_by(Event.event_type)
        .order_by(Event.event_type)
    ).all()
    return {event_type: count for event_type, count in rows}
