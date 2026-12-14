"""Event schemas, including the human review fields."""
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Same values as EventStatus in frontend/src/types/contracts.ts
ReviewStatus = Literal["pending", "confirmed", "dismissed", "escalated"]
REVIEW_STATUS_VALUES: tuple[str, ...] = ("pending", "confirmed", "dismissed", "escalated")


class EventOut(BaseModel):
    event_id: str
    event_type: str
    track_id: int | None = None
    timestamp_seconds: float
    frame_index: int | None = None
    details: dict[str, Any] | None = None
    evidence_url: str | None = None
    # The AI only raises candidates: every event starts "pending" until a person decides.
    review_status: ReviewStatus = "pending"
    reviewed_by: str | None = None  # reviewer's email
    reviewed_at: datetime | None = None
    review_note: str | None = None


class ReviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: ReviewStatus
    note: str | None = Field(default=None, max_length=1000)

    @field_validator("note")
    @classmethod
    def _note(cls, value: str | None) -> str | None:
        value = (value or "").strip()
        return value or None
