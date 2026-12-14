"""ORM models. Large files stay on disk; only relative paths are stored here."""
from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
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
ROLES = ("super_admin", "organization_admin", "operator", "analyst", "viewer")
AUDIT_RESULTS = ("Success", "Failed", "Stopped")
# Matches EventStatus in frontend/src/types/contracts.ts. Events start as "pending": the AI only
# raises candidates, a person decides what they mean.
REVIEW_STATUSES = ("pending", "confirmed", "dismissed", "escalated")

# BIGINT on PostgreSQL; SQLite only auto-increments plain INTEGER keys.
BigIntPk = BigInteger().with_variant(Integer, "sqlite")


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('super_admin','organization_admin','operator','analyst','viewer')",
            name="ck_users_role",
        ),
        # super_admin belongs to the platform (no organization); everyone else to exactly one.
        CheckConstraint(
            "(role = 'super_admin' AND organization_id IS NULL) "
            "OR (role <> 'super_admin' AND organization_id IS NOT NULL)",
            name="ck_users_role_org",
        ),
    )

    id: Mapped[str] = mapped_column(String(32), primary_key=True)  # e.g. USR-001
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)  # stored lowercase
    name: Mapped[str] = mapped_column(String(255))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(32))
    organization_id: Mapped[str | None] = mapped_column(String(64), index=True)
    organization_name: Mapped[str | None] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuditLog(Base):
    """Append-only record of who did what. Never updated or deleted (DB trigger on PostgreSQL)."""

    __tablename__ = "audit_logs"
    __table_args__ = (
        CheckConstraint("result IN ('Success','Failed','Stopped')", name="ck_audit_result"),
        Index("ix_audit_org_time", "organization_id", "created_at"),
        Index("ix_audit_action_time", "action", "created_at"),
        Index("ix_audit_actor_action_time", "actor_email", "action", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigIntPk, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    organization_id: Mapped[str | None] = mapped_column(String(64))
    # Deliberately no foreign key: log lines must outlive a deleted user.
    actor_user_id: Mapped[str | None] = mapped_column(String(32))
    actor_email: Mapped[str] = mapped_column(String(255))
    actor_role: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(64))  # e.g. auth.login_failed
    module: Mapped[str] = mapped_column(String(32))  # auth | video | audit | ...
    description: Mapped[str] = mapped_column(Text)
    result: Mapped[str] = mapped_column(String(16))
    resource_type: Mapped[str | None] = mapped_column(String(32))
    resource_id: Mapped[str | None] = mapped_column(String(64))
    ip_address: Mapped[str | None] = mapped_column(String(64))
    details: Mapped[dict | None] = mapped_column(JsonType)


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
    # Tenant that owns this analysis (null = created by the platform super admin).
    organization_id: Mapped[str | None] = mapped_column(String(64), index=True)
    created_by: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="SET NULL")
    )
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
        Index("ix_events_analysis_review", "analysis_id", "review_status"),
        CheckConstraint(
            "review_status IN ('pending','confirmed','dismissed','escalated')",
            name="ck_events_review_status",
        ),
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
    # Human review of the AI's candidate event (last decision; full history is in audit_logs).
    review_status: Mapped[str] = mapped_column(
        String(16), default="pending", server_default="pending"
    )
    reviewed_by: Mapped[str | None] = mapped_column(
        String(32), ForeignKey("users.id", ondelete="SET NULL")
    )
    reviewed_by_email: Mapped[str | None] = mapped_column(String(255))  # kept if the user is deleted
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    review_note: Mapped[str | None] = mapped_column(Text)

    analysis: Mapped[Analysis] = relationship(back_populates="events")
