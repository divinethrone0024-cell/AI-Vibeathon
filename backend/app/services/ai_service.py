"""The ONLY module that talks to the AI engine (ai_engine/).

Contract expected from the AI engineer (see the request sent to them):

    pipeline = VideoAnalysisPipeline(config_dict)
    pipeline.run(video_path="/abs/input.mp4", output_dir="/abs/output_dir")

which must write, inside output_dir:
    unified_events.json, unified_analysis.mp4, evidence/EVT-xxxxxx.jpg

If the contract changes, only this file changes.
"""
import json
import logging
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.core.config import get_settings

logger = logging.getLogger(__name__)

PIPELINE_MODULE = "ai_engine.pipeline.video_analysis_pipeline"
PIPELINE_CLASS = "VideoAnalysisPipeline"
EVENTS_FILE = "unified_events.json"
VIDEO_FILE = "unified_analysis.mp4"


class AIPipelineError(Exception):
    """Failure whose message is safe to show to API clients."""


class AIPipelineUnavailable(AIPipelineError):
    """The ai_engine package (or the pipeline module) cannot be imported."""


@dataclass
class ParsedEvent:
    event_id: str
    event_type: str
    timestamp_seconds: float
    track_id: int | None = None
    frame_index: int | None = None
    details: dict[str, Any] = field(default_factory=dict)
    evidence_file: Path | None = None  # absolute path


@dataclass
class AIResult:
    events: list[ParsedEvent]
    annotated_video: Path
    video_metadata: dict[str, Any] | None = None


def _load_pipeline_class():
    engine_dir = get_settings().ai_engine_dir
    if engine_dir and str(engine_dir) not in sys.path:
        sys.path.insert(0, str(engine_dir))
    try:
        module = __import__(PIPELINE_MODULE, fromlist=[PIPELINE_CLASS])
        return getattr(module, PIPELINE_CLASS)
    except (ImportError, AttributeError) as exc:
        logger.error("Cannot load %s.%s: %s", PIPELINE_MODULE, PIPELINE_CLASS, exc)
        raise AIPipelineUnavailable(
            "The AI pipeline is not installed on this server"
        ) from exc


def build_pipeline_config(config: dict[str, Any]) -> dict[str, Any]:
    """Map the API configuration to the pipeline's config (normalized 0..1 coordinates)."""
    return {**config, "model_path": get_settings().ai_model_path}


def run_pipeline(video_path: Path, output_dir: Path, config: dict[str, Any]) -> AIResult:
    pipeline_cls = _load_pipeline_class()
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        pipeline = pipeline_cls(build_pipeline_config(config))
        pipeline.run(video_path=str(video_path), output_dir=str(output_dir))
    except AIPipelineError:
        raise
    except Exception as exc:  # noqa: BLE001  - the AI code can raise anything
        logger.exception("AI pipeline crashed for %s", video_path.name)
        raise AIPipelineError(f"AI pipeline failed: {type(exc).__name__}: {exc}") from exc

    return parse_outputs(output_dir)


def parse_outputs(output_dir: Path) -> AIResult:
    events_file = output_dir / EVENTS_FILE
    video_file = output_dir / VIDEO_FILE
    if not events_file.is_file():
        raise AIPipelineError(f"AI pipeline did not produce {EVENTS_FILE}")
    if not video_file.is_file():
        raise AIPipelineError(f"AI pipeline did not produce {VIDEO_FILE}")

    try:
        payload = json.loads(events_file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise AIPipelineError(f"{EVENTS_FILE} is not valid JSON") from exc

    # Accept {"video": {...}, "events": [...]} or a bare list of events.
    if isinstance(payload, list):
        raw_events, video_info = payload, None
    elif isinstance(payload, dict) and isinstance(payload.get("events"), list):
        raw_events, video_info = payload["events"], payload.get("video")
    else:
        raise AIPipelineError(f"{EVENTS_FILE} has an unexpected structure")

    events = [_parse_event(raw, output_dir) for raw in raw_events]
    ids = [e.event_id for e in events]
    if len(ids) != len(set(ids)):
        raise AIPipelineError("AI pipeline produced duplicate event IDs")
    return AIResult(events=events, annotated_video=video_file, video_metadata=video_info)


def _parse_event(raw: Any, output_dir: Path) -> ParsedEvent:
    if not isinstance(raw, dict):
        raise AIPipelineError("An event in the AI output is not an object")
    try:
        event_id = str(raw["event_id"])
        event_type = str(raw["event_type"])
        timestamp = float(raw["timestamp_seconds"])
    except (KeyError, TypeError, ValueError) as exc:
        raise AIPipelineError(f"AI event is missing/invalid required field: {exc}") from exc

    details = dict(raw.get("details") or raw.get("event_details") or {})
    for key in ("class_name", "confidence", "reference_point"):
        if key in raw and key not in details:
            details[key] = raw[key]

    return ParsedEvent(
        event_id=event_id,
        event_type=event_type,
        timestamp_seconds=timestamp,
        track_id=_to_int(raw.get("track_id")),
        frame_index=_to_int(raw.get("frame_index", raw.get("evidence_frame_index"))),
        details=details,
        evidence_file=_evidence_file(raw.get("evidence_path"), output_dir, event_id),
    )


def _to_int(value: Any) -> int | None:
    try:
        return None if value is None else int(value)
    except (TypeError, ValueError):
        return None


def _evidence_file(value: Any, output_dir: Path, event_id: str) -> Path | None:
    if not value:
        return None
    base = output_dir.resolve()
    candidate = (base / str(value)).resolve()
    if base not in candidate.parents or not candidate.is_file():
        logger.warning("Evidence file for %s missing or outside output dir: %s", event_id, value)
        return None
    return candidate
