"""Add workflow run integration links for external trackers."""

revision = "f2b7c1d4a8e9"
down_revision = "d9e52a7b3c41"
branch_labels = None
depends_on = None

from alembic import op
import sqlalchemy as sa


def upgrade() -> None:
    with op.batch_alter_table("workflow_runs") as batch:
        batch.add_column(sa.Column("integration_links", sa.JSON(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("workflow_runs") as batch:
        batch.drop_column("integration_links")
