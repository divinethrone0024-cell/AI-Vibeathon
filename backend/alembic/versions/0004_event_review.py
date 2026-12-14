"""human review status on events

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("events") as batch:
        batch.add_column(
            sa.Column("review_status", sa.String(16), nullable=False, server_default="pending")
        )
        batch.add_column(sa.Column("reviewed_by", sa.String(32)))
        batch.add_column(sa.Column("reviewed_by_email", sa.String(255)))
        batch.add_column(sa.Column("reviewed_at", sa.DateTime(timezone=True)))
        batch.add_column(sa.Column("review_note", sa.Text()))
        batch.create_check_constraint(
            "ck_events_review_status",
            "review_status IN ('pending','confirmed','dismissed','escalated')",
        )
        batch.create_foreign_key(
            "fk_events_reviewed_by_users", "users", ["reviewed_by"], ["id"], ondelete="SET NULL"
        )
        batch.create_index("ix_events_analysis_review", ["analysis_id", "review_status"])


def downgrade() -> None:
    with op.batch_alter_table("events") as batch:
        batch.drop_index("ix_events_analysis_review")
        batch.drop_constraint("fk_events_reviewed_by_users", type_="foreignkey")
        batch.drop_constraint("ck_events_review_status", type_="check")
        batch.drop_column("review_note")
        batch.drop_column("reviewed_at")
        batch.drop_column("reviewed_by_email")
        batch.drop_column("reviewed_by")
        batch.drop_column("review_status")
