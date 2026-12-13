"""Event response schemas."""
from typing import Any

from pydantic import BaseModel


class EventOut(BaseModel):
    event_id: str
    event_type: str
    track_id: int | None = None
    timestamp_seconds: float
    frame_index: int | None = None
    details: dict[str, Any] | None = None
    evidence_url: str | None = None
