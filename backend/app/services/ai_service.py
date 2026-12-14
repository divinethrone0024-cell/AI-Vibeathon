"""The ONLY module that talks to the AI engine (ai_engine/).

Real contract (verified against ai_engine/pipeline/video_analysis_pipeline.py and
ai_engine/pipeline_config.example.json):

    pipeline = VideoAnalysisPipeline(
        normalized_zone, normalized_line, model_path, frame_stride,
        target_width, target_height, confidence_threshold,
        loitering, wrong_way, crowd, enabled_features,
    )
    summary = pipeline.run(video_path, output_dir)

`enabled_features` maps the six feature names (intrusion, line_crossing, unattended_object,
loitering, wrong_way, crowd) to booleans. An enabled feature needs its configuration
(normalized_zone / normalized_line / the loitering, wrong_way or crowd dict); the constructor
raises ValueError otherwise. unattended_object needs none.

run() writes, inside output_dir:
    unified_events.json   {source_video, video_metadata, processing, total_events,
                           event_counts, events:[{event_id, event_type, track_id,
                           timestamp_seconds, detected_at_utc, details,
                           evidence:{frame_index, reference_point, image_path}}]}
    unified_analysis.mp4  (written as mp4v: re-encoded here to H.264 for browsers)
    evidence/EVT-xxxxxx.jpg

Event types are NOT restricted to a known list: whatever `event_type` string the engine emits
is stored, and detector-specific data (`details`, plus any extra fields such as confidence,
bbox or severity if the engine adds them) is kept as structured JSON.

If the AI engine changes, only this file changes.
"""
import json
import logging
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from app.core.config import get_settings
from app.schemas.analysis import AnalysisConfig

logger = logging.getLogger(__name__)

PIPELINE_MODULE = "ai_engine.pipeline.video_analysis_pipeline"
PIPELINE_CLASS = "VideoAnalysisPipeline"
EVENTS_FILE = "unified_events.json"
VIDEO_FILE = "unified_analysis.mp4"

# video_metadata also contains the server-side file path ("source"): never pass that on.
PUBLIC_VIDEO_FIELDS = ("fps", "total_frames", "width", "height", "duration_seconds")


class AIPipelineError(Exception):
    """Failure whose message is safe to show to API clients."""


class AIPipelineUnavailable(AIPipelineError):
    """The ai_engine package (or its dependencies, e.g. ultralytics) cannot be imported."""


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


def _feature_settings(block: Any) -> dict[str, Any]:
    """A feature's sub-model -> the plain dict the AI engine expects (None values dropped so
    the engine's own defaults apply)."""
    return block.model_dump(mode="json", exclude_none=True)


def build_pipeline_kwargs(config: dict[str, Any]) -> dict[str, Any]:
    """Stored configuration -> VideoAnalysisPipeline constructor arguments.

    Re-validated here (filling defaults) so a config saved by an older version of the API
    gives a clear failure instead of a KeyError deep inside a worker thread. Configurations
    saved before the six-feature upgrade resolve to the three original features.

    Every feature is passed explicitly in `enabled_features`, so behaviour never depends on
    the engine's implicit defaults; the settings of a disabled feature are not passed at all.
    """
    try:
        cfg = AnalysisConfig.model_validate(config)
    except ValidationError as exc:
        fields = ", ".join(sorted({".".join(str(p) for p in e["loc"]) for e in exc.errors()}))
        raise AIPipelineError(f"Stored analysis configuration is invalid ({fields})") from exc

    enabled = dict(cfg.enabled_features)
    kwargs: dict[str, Any] = {
        "model_path": get_settings().ai_model_file,
        "frame_stride": cfg.frame_stride,
        "target_width": cfg.target_width,
        "target_height": cfg.target_height,
        "confidence_threshold": cfg.confidence_threshold,
        "enabled_features": enabled,
    }
    if enabled["intrusion"]:
        kwargs["normalized_zone"] = [tuple(p) for p in cfg.restricted_zone]
    if enabled["line_crossing"]:
        kwargs["normalized_line"] = [tuple(p) for p in cfg.virtual_line]
    if enabled["loitering"]:
        kwargs["loitering"] = _feature_settings(cfg.loitering)
    if enabled["wrong_way"]:
        kwargs["wrong_way"] = _feature_settings(cfg.wrong_way)
    if enabled["crowd"]:
        kwargs["crowd"] = _feature_settings(cfg.crowd)
    return kwargs


def _safe_message(exc: BaseException, *hide: Path) -> str:
    """Error text for API clients, with server paths removed."""
    text = f"{type(exc).__name__}: {exc}"
    for path in (*hide, get_settings().storage_root):
        text = text.replace(str(path), "<storage>")
    return text[:500]


def run_pipeline(video_path: Path, output_dir: Path, config: dict[str, Any]) -> AIResult:
    pipeline_cls = _load_pipeline_class()
    output_dir.mkdir(parents=True, exist_ok=True)

    kwargs = build_pipeline_kwargs(config)
    try:
        # A NEW pipeline per job: it owns a fresh YOLO tracker and fresh rule detectors, so
        # jobs never share track or detector state. Never cache or reuse this object.
        pipeline = pipeline_cls(**kwargs)
    except (ValueError, TypeError) as exc:
        # The engine validates its settings in the constructor (before loading the model).
        logger.error("AI engine rejected the configuration for %s: %s", video_path.name, exc)
        raise AIPipelineError(
            f"The AI engine rejected the analysis configuration: {_safe_message(exc, video_path)}"
        ) from exc
    except Exception as exc:  # noqa: BLE001  - e.g. the model file cannot be loaded
        logger.exception("AI pipeline could not start for %s", video_path.name)
        raise AIPipelineError(f"AI pipeline failed: {_safe_message(exc, video_path)}") from exc

    try:
        pipeline.run(video_path=str(video_path), output_dir=str(output_dir))
    except AIPipelineError:
        raise
    except Exception as exc:  # noqa: BLE001  - the AI code can raise anything
        logger.exception("AI pipeline crashed for %s", video_path.name)
        raise AIPipelineError(f"AI pipeline failed: {_safe_message(exc, video_path)}") from exc

    result = parse_outputs(output_dir)
    make_browser_playable(result.annotated_video)
    return result


# ---------------- outputs ----------------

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
    if not isinstance(payload, dict) or not isinstance(payload.get("events"), list):
        raise AIPipelineError(f"{EVENTS_FILE} has an unexpected structure")

    events = [_parse_event(raw, output_dir) for raw in payload["events"]]
    ids = [e.event_id for e in events]
    if len(ids) != len(set(ids)):
        raise AIPipelineError("AI pipeline produced duplicate event IDs")

    meta = payload.get("video_metadata") or {}
    public_meta = {k: meta[k] for k in PUBLIC_VIDEO_FIELDS if k in meta} or None
    return AIResult(events=events, annotated_video=video_file, video_metadata=public_meta)


# Keys of an AI event / its "evidence" block that have their own place in the stored event.
_EVENT_CORE_KEYS = {"event_id", "event_type", "track_id", "timestamp_seconds",
                    "detected_at_utc", "details", "evidence"}
_EVIDENCE_CORE_KEYS = {"frame_index", "image_path", "reference_point"}


def _scrub(value: Any, hide: tuple[str, ...]) -> Any:
    """Remove server paths from any string inside structured details."""
    if isinstance(value, str):
        for path in hide:
            value = value.replace(path, "<storage>")
        return value
    if isinstance(value, dict):
        return {str(k): _scrub(v, hide) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_scrub(v, hide) for v in value]
    return value


def _parse_event(raw: Any, output_dir: Path) -> ParsedEvent:
    if not isinstance(raw, dict):
        raise AIPipelineError("An event in the AI output is not an object")
    try:
        event_id = str(raw["event_id"])
        event_type = str(raw["event_type"])
        timestamp = float(raw["timestamp_seconds"])
    except (KeyError, TypeError, ValueError) as exc:
        raise AIPipelineError(f"AI event is missing/invalid required field: {exc}") from exc

    evidence = raw.get("evidence")
    evidence = evidence if isinstance(evidence, dict) else {}
    raw_details = raw.get("details")
    details = dict(raw_details) if isinstance(raw_details, dict) else {}

    if evidence.get("reference_point") is not None:
        details["reference_point"] = evidence["reference_point"]
    # Future-proofing: keep detector-specific data the engine may add outside "details"
    # (e.g. confidence, bbox, severity on the event; extra evidence fields such as a bbox or
    # additional image/clip references). Existing keys are never overwritten.
    for key, value in raw.items():
        if key not in _EVENT_CORE_KEYS and value is not None:
            details.setdefault(key, value)
    for key, value in evidence.items():
        if key not in _EVIDENCE_CORE_KEYS and value is not None:
            details.setdefault(key, value)

    hide = (str(output_dir), str(get_settings().storage_root))
    return ParsedEvent(
        event_id=event_id,
        event_type=event_type,
        timestamp_seconds=timestamp,
        track_id=_to_int(raw.get("track_id")),
        frame_index=_to_int(evidence.get("frame_index")),
        details=_scrub(details, hide),
        evidence_file=_evidence_file(evidence.get("image_path"), output_dir, event_id),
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


# ---------------- browser-playable video ----------------

def find_ffmpeg() -> str | None:
    configured = get_settings().ffmpeg_path
    if configured:
        return configured if Path(configured).is_file() else None
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:  # bundled binary installed by `pip install imageio-ffmpeg`
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:  # noqa: BLE001
        return None


def make_browser_playable(video_file: Path) -> bool:
    """The AI pipeline writes MPEG-4 Part 2 ("mp4v"), which browsers refuse to play.
    Re-encode to H.264 in place. Never fails the analysis: the events are still valid."""
    ffmpeg = find_ffmpeg()
    if ffmpeg is None:
        logger.warning(
            "ffmpeg not found: annotated video stays mp4v and will NOT play in browsers. "
            "Run `pip install imageio-ffmpeg` or set FFMPEG_PATH."
        )
        return False
    temp = video_file.with_suffix(".h264.mp4")
    command = [
        ffmpeg, "-y", "-loglevel", "error", "-i", str(video_file),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", str(temp),
    ]
    try:
        subprocess.run(
            command,
            check=True,
            capture_output=True,
            timeout=get_settings().video_transcode_timeout_seconds,
        )
        temp.replace(video_file)
        return True
    except subprocess.CalledProcessError as exc:
        logger.error("ffmpeg failed: %s", exc.stderr.decode(errors="replace")[-500:])
    except Exception:  # noqa: BLE001
        logger.exception("Video re-encode failed")
    temp.unlink(missing_ok=True)
    return False
