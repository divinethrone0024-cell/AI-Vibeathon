"""users table; analyses get organization_id and created_by

Revision ID: 0002
Revises: 0001
"""
import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(32), primary_key=True),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("name", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("organization_id", sa.String(64)),
        sa.Column("organization_name", sa.String(255)),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("last_login_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "role IN ('super_admin','organization_admin','operator','analyst','viewer')",
            name="ck_users_role",
        ),
        sa.CheckConstraint(
            "(role = 'super_admin' AND organization_id IS NULL) "
            "OR (role <> 'super_admin' AND organization_id IS NOT NULL)",
            name="ck_users_role_org",
        ),
    )
    op.create_index("ix_users_email", "users", ["email"], unique=True)
    op.create_index("ix_users_organization_id", "users", ["organization_id"])

    with op.batch_alter_table("analyses") as batch:
        batch.add_column(sa.Column("organization_id", sa.String(64)))
        batch.add_column(sa.Column("created_by", sa.String(32)))
        batch.create_foreign_key(
            "fk_analyses_created_by_users", "users", ["created_by"], ["id"], ondelete="SET NULL"
        )
        batch.create_index("ix_analyses_organization_id", ["organization_id"])


def downgrade() -> None:
    with op.batch_alter_table("analyses") as batch:
        batch.drop_index("ix_analyses_organization_id")
        batch.drop_constraint("fk_analyses_created_by_users", type_="foreignkey")
        batch.drop_column("created_by")
        batch.drop_column("organization_id")
    op.drop_index("ix_users_organization_id", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
