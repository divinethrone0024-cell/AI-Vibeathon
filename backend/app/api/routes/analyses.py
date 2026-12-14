"""Upload, list and status endpoints. Require the `video.analyze` permission."""
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, Request, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import VIDEO_ANALYZE, require_permission
from app.core.config import get_settings
from app.core.errors import AppError
from app.database.connection import get_db
from app.database.models import User
from app.schemas.analysis import (
    AnalysisCreated,
    AnalysisList,
    AnalysisStatus,
    AnalysisSummary,
    Status,
)
from app.services import analysis_service, audit_service
from app.workers import analysis_worker

router = APIRouter(prefix="/api/v1/analyses", tags=["analyses"])


@router.post("", response_model=AnalysisCreated, status_code=202)
def create_analysis(
    request: Request,
    background_tasks: BackgroundTasks,
    video: UploadFile = File(..., description="CCTV video (mp4, mov, avi, mkv, webm)"),
    config: str = Form(..., description="Analysis configuration as a JSON string"),
    user: User = Depends(require_permission(VIDEO_ANALYZE)),
    db: Session = Depends(get_db),
):
    """Upload a video and queue it for analysis. Returns immediately."""
    max_bytes = get_settings().max_upload_bytes
    if video.size is not None and video.size > max_bytes:
        raise AppError(
            413, "file_too_large", f"File exceeds the {get_settings().max_upload_mb} MB limit"
        )
    parsed = analysis_service.parse_config(config)  # validate before touching disk
    analysis = analysis_service.create_analysis(db, video, parsed, user)
    audit_service.record(
        "analysis.created",
        "video",
        f"Uploaded '{analysis.original_filename}' for analysis",
        user=user,
        request=request,
        resource_type="analysis",
        resource_id=analysis.id,
        details={"filename": analysis.original_filename, "config": analysis.configuration},
    )
    background_tasks.add_task(analysis_worker.submit, analysis.id)
    return AnalysisCreated(
        analysis_id=analysis.id, status="queued", message="Video submitted for analysis"
    )


@router.get("", response_model=AnalysisList)
def list_analyses(
    status: Annotated[Status | None, Query(description="Only this status")] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    user: User = Depends(require_permission(VIDEO_ANALYZE)),
    db: Session = Depends(get_db),
):
    """History of analyses for the user's organization, newest first, with pagination."""
    rows, total = analysis_service.list_analyses(db, user, status, limit, offset)
    return AnalysisList(
        items=[
            AnalysisSummary(
                analysis_id=a.id,
                status=a.status,
                original_filename=a.original_filename,
                total_events=count if a.status == "completed" else None,
                pending_review=pending if a.status == "completed" else None,
                error_message=a.error_message,
                created_at=a.created_at,
                started_at=a.started_at,
                completed_at=a.completed_at,
            )
            for a, count, pending in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{analysis_id}", response_model=AnalysisStatus)
def get_analysis_status(
    analysis_id: str,
    request: Request,
    user: User = Depends(require_permission(VIDEO_ANALYZE)),
    db: Session = Depends(get_db),
):
    analysis = analysis_service.get_scoped_analysis(db, analysis_id, user, request)
    return AnalysisStatus(
        analysis_id=analysis.id,
        status=analysis.status,
        progress=None,
        original_filename=analysis.original_filename,
        error_message=analysis.error_message,
        created_at=analysis.created_at,
        started_at=analysis.started_at,
        completed_at=analysis.completed_at,
    )
