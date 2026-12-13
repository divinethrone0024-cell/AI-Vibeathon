"""Request/response schemas for analyses.

All geometry is NORMALIZED (0..1) so it is independent of video resolution.
The AI pipeline converts to pixels itself.
"""
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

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


class AnalysisConfig(BaseModel):
    """Processing configuration sent by the frontend as JSON."""

    model_config = ConfigDict(extra="forbid")

    restricted_zone: list[Point] | None = Field(
        default=None, description="Polygon, >= 3 points, normalized 0..1"
    )
    virtual_line: list[Point] | None = Field(
        default=None, description="Exactly 2 points, normalized 0..1"
    )
    detect_unattended: bool = False
    unattended_min_seconds: float = Field(default=20.0, gt=0, le=3600)
    unattended_owner_radius: float = Field(default=0.15, gt=0, le=1)

    frame_stride: int = Field(default=5, ge=1, le=60)
    confidence_threshold: float = Field(default=0.35, gt=0, le=1)
    image_size: int = Field(default=640, ge=160, le=1920, multiple_of=32)
    track_timeout_seconds: float = Field(default=5.0, gt=0, le=60)

    @field_validator("restricted_zone")
    @classmethod
    def _zone(cls, pts):
        if pts is None:
            return pts
        _check_points(pts, "restricted_zone")
        if len(pts) < 3:
            raise ValueError("restricted_zone needs at least 3 points")
        if len(pts) > 64:
            raise ValueError("restricted_zone has too many points (max 64)")
        if _polygon_area(pts) < 1e-4:
            raise ValueError("restricted_zone is too small or its points are collinear")
        n = len(pts)
        for i in range(n):
            for j in range(i + 1, n):
                if j == i + 1 or (i == 0 and j == n - 1):
                    continue  # neighbouring edges share a vertex
                if _segments_cross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]):
                    raise ValueError("restricted_zone edges must not cross each other")
        return pts

    @field_validator("virtual_line")
    @classmethod
    def _line(cls, pts):
        if pts is None:
            return pts
        _check_points(pts, "virtual_line")
        if len(pts) != 2:
            raise ValueError("virtual_line needs exactly 2 points")
        (x1, y1), (x2, y2) = pts
        if ((x1 - x2) ** 2 + (y1 - y2) ** 2) ** 0.5 < 1e-3:
            raise ValueError("virtual_line points are the same")
        return pts

    @model_validator(mode="after")
    def _at_least_one_rule(self):
        if not (self.restricted_zone or self.virtual_line or self.detect_unattended):
            raise ValueError(
                "Enable at least one rule: restricted_zone, virtual_line or detect_unattended"
            )
        return self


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
    events: list[EventOut]
    annotated_video_url: str | None
    video_info: dict[str, Any] | None = None
    configuration: dict[str, Any]
