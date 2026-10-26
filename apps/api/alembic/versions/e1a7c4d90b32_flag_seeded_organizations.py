"""Flag organizations that the demo seed created rather than a real signup.

Backfill keys on scripts/seed_guests.py's own identities: it finds its tenant by
organization name and its member by email, so either still identifies the seed
data if the org was renamed afterwards.
"""

revision = "e1a7c4d90b32"
down_revision = "2aabf8119c58"
branch_labels = None
depends_on = None

from alembic import op
import sqlalchemy as sa

_SEEDED_ORG_NAMES = ("Guest Org",)
_SEEDED_USER_EMAILS = ("guest@metis.local",)

organizations = sa.table(
    "organizations",
    sa.column("id", sa.String),
    sa.column("name", sa.String),
    sa.column("is_seeded", sa.Boolean),
)
users = sa.table(
    "users",
    sa.column("email", sa.String),
    sa.column("organization_id", sa.String),
)


def upgrade() -> None:
    op.add_column(
        "organizations",
        sa.Column("is_seeded", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.execute(
        organizations.update()
        .values(is_seeded=True)
        .where(organizations.c.name.in_(_SEEDED_ORG_NAMES))
    )
    op.execute(
        organizations.update()
        .values(is_seeded=True)
        .where(
            organizations.c.id.in_(
                sa.select(users.c.organization_id).where(users.c.email.in_(_SEEDED_USER_EMAILS))
            )
        )
    )


def downgrade() -> None:
    op.drop_column("organizations", "is_seeded")
