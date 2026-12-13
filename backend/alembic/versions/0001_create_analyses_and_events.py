"""create analyses and events

Revision ID: 0001
Revises:
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

JSON_TYPE = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "analyses",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("original_filename", sa.String(255), nullable=False),
        sa.Column("video_path", sa.String(512), nullable=False),
        sa.Column("output_video_path", sa.String(512)),
        sa.Column("status", sa.String(16), nullable=False, server_default="queued"),
        sa.Column("configuration", JSON_TYPE, nullable=False),
        sa.Column("video_metadata", JSON_TYPE),
        sa.Column("error_message", sa.Text()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("started_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "status IN ('queued','processing','completed','failed')", name="ck_analyses_status"
        ),
    )
    op.create_index("ix_analyses_status_created_at", "analyses", ["status", "created_at"])

    op.create_table(
        "events",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "analysis_id",
            sa.String(64),
            sa.ForeignKey("analyses.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_id", sa.String(64), nullable=False),
        sa.Column("event_type", sa.String(64), nullable=False),
        sa.Column("track_id", sa.Integer()),
        sa.Column("timestamp_seconds", sa.Float(), nullable=False),
        sa.Column("frame_index", sa.Integer()),
        sa.Column("event_details", JSON_TYPE),
        sa.Column("evidence_path", sa.String(512)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("analysis_id", "event_id", name="uq_events_analysis_event"),
        sa.CheckConstraint("timestamp_seconds >= 0", name="ck_events_timestamp_nonneg"),
    )
    op.create_index("ix_events_analysis_type", "events", ["analysis_id", "event_type"])
    op.create_index("ix_events_analysis_time", "events", ["analysis_id", "timestamp_seconds"])


def downgrade() -> None:
    op.drop_index("ix_events_analysis_time", table_name="events")
    op.drop_index("ix_events_analysis_type", table_name="events")
    op.drop_table("events")
    op.drop_index("ix_analyses_status_created_at", table_name="analyses")
    op.drop_table("analyses")
