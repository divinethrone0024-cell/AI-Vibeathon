"""Upload + status endpoints."""
from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.database.connection import get_db
from app.schemas.analysis import AnalysisCreated, AnalysisStatus
from app.services import analysis_service
from app.workers import analysis_worker

router = APIRouter(prefix="/api/v1/analyses", tags=["analyses"])


@router.post("", response_model=AnalysisCreated, status_code=202)
def create_analysis(
    background_tasks: BackgroundTasks,
    video: UploadFile = File(..., description="CCTV video (mp4, mov, avi, mkv, webm)"),
    config: str = Form(..., description="Analysis configuration as a JSON string"),
    db: Session = Depends(get_db),
):
    """Upload a video and queue it for analysis. Returns immediately."""
    max_bytes = get_settings().max_upload_bytes
    if video.size is not None and video.size > max_bytes:
        raise AppError(
            413, "file_too_large", f"File exceeds the {get_settings().max_upload_mb} MB limit"
        )
    parsed = analysis_service.parse_config(config)  # validate before touching disk
    analysis = analysis_service.create_analysis(db, video, parsed)
    background_tasks.add_task(analysis_worker.submit, analysis.id)
    return AnalysisCreated(
        analysis_id=analysis.id, status="queued", message="Video submitted for analysis"
    )


@router.get("/{analysis_id}", response_model=AnalysisStatus)
def get_analysis_status(analysis_id: str, db: Session = Depends(get_db)):
    analysis = analysis_service.get_analysis_or_404(db, analysis_id)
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
