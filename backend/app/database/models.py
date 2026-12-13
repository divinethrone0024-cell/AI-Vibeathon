"""ORM models. Large files stay on disk; only relative paths are stored here."""
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base

# JSONB on PostgreSQL, plain JSON elsewhere (e.g. SQLite in quick tests).
JsonType = JSON().with_variant(JSONB(), "postgresql")

STATUSES = ("queued", "processing", "completed", "failed")


class Analysis(Base):
    __tablename__ = "analyses"
    __table_args__ = (
        CheckConstraint(
            "status IN ('queued','processing','completed','failed')",
            name="ck_analyses_status",
        ),
        Index("ix_analyses_status_created_at", "status", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    original_filename: Mapped[str] = mapped_column(String(255))
    # Paths are relative to STORAGE_DIR so they are portable and never leak the host layout.
    video_path: Mapped[str] = mapped_column(String(512))
    output_video_path: Mapped[str | None] = mapped_column(String(512))
    status: Mapped[str] = mapped_column(String(16), default="queued", server_default="queued")
    configuration: Mapped[dict] = mapped_column(JsonType)
    video_metadata: Mapped[dict | None] = mapped_column(JsonType)
    error_message: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    events: Mapped[list["Event"]] = relationship(
        back_populates="analysis",
        cascade="all, delete-orphan",
        order_by="Event.timestamp_seconds",
    )


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        UniqueConstraint("analysis_id", "event_id", name="uq_events_analysis_event"),
        CheckConstraint("timestamp_seconds >= 0", name="ck_events_timestamp_nonneg"),
        Index("ix_events_analysis_type", "analysis_id", "event_type"),
        Index("ix_events_analysis_time", "analysis_id", "timestamp_seconds"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    analysis_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("analyses.id", ondelete="CASCADE")
    )
    event_id: Mapped[str] = mapped_column(String(64))  # e.g. EVT-000001
    event_type: Mapped[str] = mapped_column(String(64))
    track_id: Mapped[int | None] = mapped_column(Integer)
    timestamp_seconds: Mapped[float] = mapped_column(Float)
    frame_index: Mapped[int | None] = mapped_column(Integer)
    event_details: Mapped[dict | None] = mapped_column(JsonType)
    evidence_path: Mapped[str | None] = mapped_column(String(512))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )

    analysis: Mapped[Analysis] = relationship(back_populates="events")
