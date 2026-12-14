"""Request/response schemas for analyses.

All geometry is NORMALIZED (0..1) so it is independent of video resolution.
The AI pipeline converts to pixels itself.
"""
import math
from datetime import datetime
from typing import Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    ValidationInfo,
    field_validator,
)

from app.schemas.event import EventOut

Status = Literal["queued", "processing", "completed", "failed"]
Point = tuple[float, float]


def _orient(a: Point, b: Point, c: Point) -> float:
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def _segments_cross(p1: Point, p2: Point, p3: Point, p4: Point) -> bool:
    d1, d2 = _orient(p3, p4, p1), _orient(p3, p4, p2)
    d3, d4 = _orient(p1, p2, p3), _orient(p1, p2, p4)
    return d1 * d2 < 0 and d3 * d4 < 0


def _polygon_area(points: list[Point]) -> float:
    s = 0.0
    for i, (x1, y1) in enumerate(points):
        x2, y2 = points[(i + 1) % len(points)]
        s += x1 * y2 - x2 * y1
    return abs(s) / 2


def _check_points(points: list[Point], name: str) -> list[Point]:
    for x, y in points:
        if not (0.0 <= x <= 1.0 and 0.0 <= y <= 1.0):
            raise ValueError(f"{name}: coordinates must be between 0 and 1, got ({x}, {y})")
    return points


def _check_polygon(pts: list[Point], name: str) -> list[Point]:
    """A usable zone: 3-64 normalized points, real area, edges that do not cross."""
    _check_points(pts, name)
    if len(pts) < 3:
        raise ValueError(f"{name} needs at least 3 points")
    if len(pts) > 64:
        raise ValueError(f"{name} has too many points (max 64)")
    if _polygon_area(pts) < 1e-4:
        raise ValueError(f"{name} is too small or its points are collinear")
    n = len(pts)
    for i in range(n):
        for j in range(i + 1, n):
            if j == i + 1 or (i == 0 and j == n - 1):
                continue  # neighbouring edges share a vertex
            if _segments_cross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]):
                raise ValueError(f"{name} edges must not cross each other")
    return pts


# The six detection features of the AI engine (VideoAnalysisPipeline.FEATURES).
# To support a new feature: add its name here, a sub-model below, and one mapping in
# app/services/ai_service.py. Nothing else in the API or database has to change.
FEATURES: tuple[str, ...] = (
    "intrusion",
    "line_crossing",
    "unattended_object",
    "loitering",
    "wrong_way",
    "crowd",
)
# Features that need no configuration and therefore run by default (like the AI engine).
DEFAULT_ON_FEATURES: frozenset[str] = frozenset({"intrusion", "line_crossing", "unattended_object"})
# Features that run by default only when their configuration block is supplied.
CONFIGURED_FEATURES: tuple[str, ...] = ("loitering", "wrong_way", "crowd")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoiteringConfig(_Strict):
    """A person staying inside `zone` for `duration_seconds` raises a `loitering` event.

    Field names and defaults are those of ai_engine LoiteringDetector.
    """

    zone: list[Point] = Field(description="Loitering zone polygon, >= 3 points, normalized 0..1")
    duration_seconds: float = Field(default=10.0, gt=0, le=3600)
    exit_grace_seconds: float = Field(default=1.0, ge=0, le=60)
    track_timeout_seconds: float = Field(default=5.0, ge=0, le=300)

    @field_validator("zone")
    @classmethod
    def _zone(cls, pts):
        return _check_polygon(pts, "loitering.zone")


class WrongWayConfig(_Strict):
    """A vehicle moving against `allowed_direction` raises a `wrong_way_vehicle` event.

    Field names and defaults are those of ai_engine WrongWayDetector.
    `allowed_direction` is (dx, dy) in image coordinates: (1, 0) right, (0, 1) down.
    `zone` optionally limits where the rule applies (the road region).
    """

    allowed_direction: tuple[float, float]
    zone: list[Point] | None = Field(default=None, description="Optional road region polygon")
    history_seconds: float = Field(default=2.0, gt=0, le=60)
    min_observations: int = Field(default=4, ge=2, le=100)
    min_displacement: float = Field(
        default=0.03, gt=0, le=1, description="Fraction of the frame diagonal"
    )
    angle_threshold_degrees: float = Field(default=120.0, gt=0, le=180)
    confirm_observations: int = Field(default=3, ge=1, le=100)
    track_timeout_seconds: float = Field(default=5.0, ge=0, le=300)

    @field_validator("allowed_direction")
    @classmethod
    def _direction(cls, value):
        dx, dy = value
        if not (math.isfinite(dx) and math.isfinite(dy)):
            raise ValueError("allowed_direction must be finite numbers")
        if abs(dx) > 100 or abs(dy) > 100:
            raise ValueError("allowed_direction components must be between -100 and 100")
        if math.hypot(dx, dy) < 1e-6:
            raise ValueError("allowed_direction must be a non-zero (dx, dy)")
        return value

    @field_validator("zone")
    @classmethod
    def _zone(cls, pts):
        return None if pts is None else _check_polygon(pts, "wrong_way.zone")


class CrowdConfig(_Strict):
    """More than `occupancy_threshold` people in `zone` raises `crowd_density_exceeded`;
    a rise of `rapid_increase_count` within `rapid_window_seconds` raises `rapid_gathering`.

    Field names and defaults are those of ai_engine CrowdDensityDetector.
    """

    zone: list[Point] = Field(description="Monitored region polygon, >= 3 points, normalized 0..1")
    occupancy_threshold: int = Field(default=10, ge=0, le=10_000)
    rapid_increase_count: int = Field(default=5, ge=1, le=10_000)
    rapid_window_seconds: float = Field(default=10.0, gt=0, le=3600)
    confirm_seconds: float = Field(default=1.0, ge=0, le=60)
    occlusion_grace_seconds: float = Field(default=1.0, ge=0, le=60)
    clear_seconds: float = Field(default=3.0, ge=0, le=600)

    @field_validator("zone")
    @classmethod
    def _zone(cls, pts):
        return _check_polygon(pts, "crowd.zone")


class AnalysisConfig(_Strict):
    """Processing configuration sent by the frontend as JSON.

    Mirrors what the AI engine's VideoAnalysisPipeline accepts (see
    ai_engine/pipeline_config.example.json). Anything else is rejected rather than silently
    ignored, and `model_path` is deliberately NOT accepted: the model is chosen by the server.

    Features
    --------
    `enabled_features` switches individual features on or off. When omitted (or when a feature
    is not mentioned) the AI engine's own defaults apply: `intrusion`, `line_crossing` and
    `unattended_object` are ON; `loitering`, `wrong_way` and `crowd` are ON only when their
    configuration block is supplied. An old request containing just `restricted_zone` and
    `virtual_line` therefore behaves exactly as before.

    Conditional requirements
    ------------------------
    `restricted_zone` is required when `intrusion` is on, `virtual_line` when `line_crossing` is
    on, and `loitering` / `wrong_way` / `crowd` blocks when those features are on.
    `unattended_object` has no settings.

    After validation `enabled_features` always holds all six resolved booleans, so the stored
    configuration records exactly what ran.

    (Field order matters: validators of later fields read the values of earlier ones.)
    """

    loitering: LoiteringConfig | None = None
    wrong_way: WrongWayConfig | None = None
    crowd: CrowdConfig | None = None
    enabled_features: dict[str, StrictBool] | None = Field(
        default=None,
        validate_default=True,
        description="Feature name -> on/off. Names: " + ", ".join(FEATURES),
    )

    restricted_zone: list[Point] | None = Field(
        default=None,
        validate_default=True,
        description="Restricted-zone polygon, >= 3 points, normalized 0..1 (needed for intrusion)",
    )
    virtual_line: list[Point] | None = Field(
        default=None,
        validate_default=True,
        description="Virtual line, exactly 2 points, normalized 0..1 (needed for line_crossing)",
    )

    frame_stride: int = Field(default=5, ge=1, le=60, description="Analyse every Nth frame")
    confidence_threshold: float = Field(default=0.1, gt=0, le=1)
    target_width: int = Field(default=854, ge=160, le=1920, description="Max frame width (px)")
    target_height: int = Field(default=480, ge=120, le=1080, description="Max frame height (px)")

    @field_validator("enabled_features")
    @classmethod
    def _resolve_features(cls, overrides, info: ValidationInfo):
        overrides = dict(overrides or {})
        unknown = sorted(set(overrides) - set(FEATURES))
        if unknown:
            raise ValueError(
                f"unknown feature(s) {unknown}; supported features: {list(FEATURES)}"
            )
        resolved = {
            name: (name in DEFAULT_ON_FEATURES) or (info.data.get(name) is not None)
            for name in FEATURES
        }
        resolved.update(overrides)
        if not any(resolved.values()):
            raise ValueError("at least one detection feature must be enabled")
        for name in CONFIGURED_FEATURES:
            if resolved[name] and info.data.get(name) is None and name in info.data:
                raise ValueError(
                    f"'{name}' is enabled but its '{name}' configuration block is missing"
                )
        return resolved

    @field_validator("restricted_zone")
    @classmethod
    def _zone(cls, pts, info: ValidationInfo):
        features = info.data.get("enabled_features")
        if pts is None:
            if features is not None and features["intrusion"]:
                raise ValueError("restricted_zone is required when intrusion is enabled")
            return None
        return _check_polygon(pts, "restricted_zone")

    @field_validator("virtual_line")
    @classmethod
    def _line(cls, pts, info: ValidationInfo):
        features = info.data.get("enabled_features")
        if pts is None:
            if features is not None and features["line_crossing"]:
                raise ValueError("virtual_line is required when line_crossing is enabled")
            return None
        _check_points(pts, "virtual_line")
        if len(pts) != 2:
            raise ValueError("virtual_line needs exactly 2 points")
        (x1, y1), (x2, y2) = pts
        if ((x1 - x2) ** 2 + (y1 - y2) ** 2) ** 0.5 < 1e-3:
            raise ValueError("virtual_line points are the same")
        return pts

    def to_storage(self) -> dict[str, Any]:
        """JSON form saved in analyses.configuration (resolved defaults, no nulls)."""
        return self.model_dump(mode="json", exclude_none=True)


class AnalysisCreated(BaseModel):
    analysis_id: str
    status: Status
    message: str


class AnalysisStatus(BaseModel):
    analysis_id: str
    status: Status
    # Real progress is not tracked yet, so this is always null (never an invented %).
    progress: float | None = None
    original_filename: str
    error_message: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None


class AnalysisSummary(BaseModel):
    """One row of the history list."""

    analysis_id: str
    status: Status
    original_filename: str
    # Number of detected events; null until the analysis is completed.
    total_events: int | None = None
    # Events still waiting for a human decision; null until the analysis is completed.
    pending_review: int | None = None
    error_message: str | None = None
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None


class AnalysisList(BaseModel):
    items: list[AnalysisSummary]
    total: int  # matching rows across all pages
    limit: int
    offset: int


class AnalysisResults(BaseModel):
    analysis_id: str
    status: Status
    total_events: int
    event_counts: dict[str, int]
    # How many events are in each review status (all four keys always present).
    review_counts: dict[str, int]
    events: list[EventOut]
    annotated_video_url: str | None
    video_info: dict[str, Any] | None = None
    # Which of the six detection features ran (feature name -> bool); null if unknown.
    enabled_features: dict[str, bool] | None = None
    configuration: dict[str, Any]
