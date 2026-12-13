"""audit_logs table (append-only on PostgreSQL)

Revision ID: 0003
Revises: 0002
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

from app.database.audit_triggers import CREATE_APPEND_ONLY, DROP_APPEND_ONLY

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

JSON_TYPE = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
BIG_PK = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "audit_logs",
        sa.Column("id", BIG_PK, primary_key=True, autoincrement=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("organization_id", sa.String(64)),
        sa.Column("actor_user_id", sa.String(32)),
        sa.Column("actor_email", sa.String(255), nullable=False),
        sa.Column("actor_role", sa.String(32)),
        sa.Column("action", sa.String(64), nullable=False),
        sa.Column("module", sa.String(32), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("result", sa.String(16), nullable=False),
        sa.Column("resource_type", sa.String(32)),
        sa.Column("resource_id", sa.String(64)),
        sa.Column("ip_address", sa.String(64)),
        sa.Column("details", JSON_TYPE),
        sa.CheckConstraint("result IN ('Success','Failed','Stopped')", name="ck_audit_result"),
    )
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])
    op.create_index("ix_audit_org_time", "audit_logs", ["organization_id", "created_at"])
    op.create_index("ix_audit_action_time", "audit_logs", ["action", "created_at"])
    op.create_index("ix_audit_actor_action_time", "audit_logs", ["actor_email", "action", "created_at"])

    if op.get_bind().dialect.name == "postgresql":
        for statement in CREATE_APPEND_ONLY:
            op.execute(statement)


def downgrade() -> None:
    if op.get_bind().dialect.name == "postgresql":
        for statement in DROP_APPEND_ONLY:
            op.execute(statement)
    op.drop_index("ix_audit_actor_action_time", table_name="audit_logs")
    op.drop_index("ix_audit_action_time", table_name="audit_logs")
    op.drop_index("ix_audit_org_time", table_name="audit_logs")
    op.drop_index("ix_audit_logs_created_at", table_name="audit_logs")
    op.drop_table("audit_logs")
