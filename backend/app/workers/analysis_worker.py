"""Background processing of analysis jobs.

One worker thread: YOLO on CPU is heavy, so jobs run one at a time and the rest wait in
status 'queued'. A task queue (Celery/Redis) would add infrastructure with no benefit for a
single-machine deployment; swap `submit()` if that ever changes.
"""
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from sqlalchemy import select, update

from app.database.connection import SessionLocal
from app.database.models import Analysis, Event
from app.services import ai_service, audit_service, storage_service

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="analysis-worker")

GENERIC_ERROR = "Analysis failed due to an internal error. See server logs."


def _now() -> datetime:
    return datetime.now(timezone.utc)


def submit(analysis_id: str) -> None:
    """Queue a job and return immediately."""
    _executor.submit(run_analysis, analysis_id)


def run_analysis(analysis_id: str) -> None:
    """Process one analysis. Never raises: failures are recorded on the analysis row."""
    with SessionLocal() as db:
        # Atomic claim: only one runner can move queued -> processing.
        claimed = db.execute(
            update(Analysis)
            .where(Analysis.id == analysis_id, Analysis.status == "queued")
            .values(status="processing", started_at=_now(), error_message=None)
        ).rowcount
        db.commit()
        if not claimed:
            logger.warning("Analysis %s is not queued; skipping", analysis_id)
            return

        analysis = db.get(Analysis, analysis_id)
        video_abs = storage_service.resolve(analysis.video_path)
        out_dir = storage_service.output_dir(analysis_id)
        config = dict(analysis.configuration)
        logger.info("Analysis %s: processing started", analysis_id)

        try:
            result = ai_service.run_pipeline(video_abs, out_dir, config)

            for e in result.events:
                db.add(
                    Event(
                        analysis_id=analysis_id,
                        event_id=e.event_id,
                        event_type=e.event_type,
                        track_id=e.track_id,
                        timestamp_seconds=e.timestamp_seconds,
                        frame_index=e.frame_index,
                        event_details=e.details,
                        evidence_path=(
                            storage_service.relative(e.evidence_file) if e.evidence_file else None
                        ),
                    )
                )
            analysis.output_video_path = storage_service.relative(result.annotated_video)
            analysis.video_metadata = result.video_metadata
            analysis.status = "completed"
            analysis.completed_at = _now()
            db.commit()
            logger.info("Analysis %s: completed with %d events", analysis_id, len(result.events))
            audit_service.record(
                "analysis.completed",
                "video",
                f"Analysis of '{analysis.original_filename}' completed with {len(result.events)} events",
                organization_id=analysis.organization_id,
                resource_type="analysis",
                resource_id=analysis_id,
                details={"total_events": len(result.events)},
            )
        except Exception as exc:  # noqa: BLE001
            db.rollback()
            if isinstance(exc, ai_service.AIPipelineError):
                logger.error("Analysis %s failed: %s", analysis_id, exc)
                message = str(exc)
            else:
                logger.exception("Analysis %s failed unexpectedly", analysis_id)
                message = GENERIC_ERROR
            _mark_failed(analysis_id, message)
            audit_service.record(
                "analysis.failed",
                "video",
                f"Analysis of '{analysis.original_filename}' failed",
                "Failed",
                organization_id=analysis.organization_id,
                resource_type="analysis",
                resource_id=analysis_id,
                details={"reason": message},
            )


def _mark_failed(analysis_id: str, message: str) -> None:
    with SessionLocal() as db:
        db.execute(
            update(Analysis)
            .where(Analysis.id == analysis_id)
            .values(status="failed", error_message=message[:2000], completed_at=_now())
        )
        db.commit()


def recover_jobs() -> None:
    """On startup: fail jobs interrupted by a restart, and re-queue ones that never started."""
    with SessionLocal() as db:
        db.execute(
            update(Analysis)
            .where(Analysis.status == "processing")
            .values(
                status="failed",
                error_message="Processing was interrupted by a server restart",
                completed_at=_now(),
            )
        )
        db.commit()
        queued = db.scalars(
            select(Analysis.id).where(Analysis.status == "queued").order_by(Analysis.created_at)
        ).all()
    for analysis_id in queued:
        logger.info("Re-queueing analysis %s after restart", analysis_id)
        submit(analysis_id)
