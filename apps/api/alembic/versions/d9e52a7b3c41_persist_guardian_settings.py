"""Persist Guardian settings per organization."""

revision = "d9e52a7b3c41"
down_revision = "c7d41f2a9e10"
branch_labels = None
depends_on = None

from alembic import op
import sqlalchemy as sa


def upgrade() -> None:
    op.create_table(
        "guardian_settings",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("frequency", sa.String(length=20), nullable=False),
        sa.Column("run_time", sa.String(length=5), nullable=False),
        sa.Column("require_approval", sa.Boolean(), nullable=False),
        sa.Column("slack_webhook_url", sa.String(length=500), nullable=True),
        sa.Column("last_run_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_status", sa.String(length=255), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_guardian_settings_organization_id",
        "guardian_settings",
        ["organization_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index("ix_guardian_settings_organization_id", table_name="guardian_settings")
    op.drop_table("guardian_settings")
