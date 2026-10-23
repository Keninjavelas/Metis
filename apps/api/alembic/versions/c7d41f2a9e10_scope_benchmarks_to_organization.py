"""Scope benchmark runs to an organization."""

revision = "c7d41f2a9e10"
down_revision = "8abbee8799e5"
branch_labels = None
depends_on = None

from alembic import op
import sqlalchemy as sa


def upgrade() -> None:
    with op.batch_alter_table("benchmark_runs") as batch:
        batch.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch.create_foreign_key(
            "fk_benchmark_runs_organization_id",
            "organizations",
            ["organization_id"],
            ["id"],
        )
        batch.create_index(
            "ix_benchmark_runs_organization_id", ["organization_id"], unique=False
        )


def downgrade() -> None:
    with op.batch_alter_table("benchmark_runs") as batch:
        batch.drop_index("ix_benchmark_runs_organization_id")
        batch.drop_constraint("fk_benchmark_runs_organization_id", type_="foreignkey")
        batch.drop_column("organization_id")
