"""reconcile ORM schema drift

Revision ID: 2aabf8119c58
Revises: f2b7c1d4a8e9
Create Date: 2026-10-25

Adds models that were introduced without migrations (sessions, identities,
knowledge chunks, scan baselines, architecture reviews/patterns) and aligns
constraints that had drifted from the ORM metadata.
"""

import sqlalchemy as sa

from alembic import op

revision = "2aabf8119c58"
down_revision = "f2b7c1d4a8e9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "architecture_patterns",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("pattern_data", sa.JSON(), nullable=False),
        sa.Column("is_approved", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("approved_by", sa.String(length=36), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["approved_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["created_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_architecture_patterns_organization_id"),
        "architecture_patterns",
        ["organization_id"],
        unique=False,
    )
    op.create_index(
        "ix_pattern_org_category",
        "architecture_patterns",
        ["organization_id", "category"],
        unique=False,
    )

    op.create_table(
        "identities",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("provider", sa.String(length=40), nullable=False),
        sa.Column("provider_user_id", sa.String(length=255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_identities_provider"), "identities", ["provider"], unique=False)
    op.create_index(
        "ix_identities_provider_user",
        "identities",
        ["provider", "provider_user_id"],
        unique=True,
    )
    op.create_index(
        op.f("ix_identities_provider_user_id"),
        "identities",
        ["provider_user_id"],
        unique=False,
    )
    op.create_index(op.f("ix_identities_user_id"), "identities", ["user_id"], unique=False)

    op.create_table(
        "knowledge_chunks",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("resource_type", sa.String(length=50), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("embedding", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_knowledge_chunks_organization_id"),
        "knowledge_chunks",
        ["organization_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_knowledge_chunks_project_id"),
        "knowledge_chunks",
        ["project_id"],
        unique=False,
    )

    op.create_table(
        "scan_baselines",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column("cloud_provider", sa.String(length=40), nullable=False),
        sa.Column("snapshot_checksum", sa.String(length=64), nullable=False),
        sa.Column("full_state_hash", sa.String(length=64), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("state_snapshot", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_scan_baselines_captured_at"),
        "scan_baselines",
        ["captured_at"],
        unique=False,
    )
    op.create_index(
        op.f("ix_scan_baselines_cloud_provider"),
        "scan_baselines",
        ["cloud_provider"],
        unique=False,
    )
    op.create_index(
        op.f("ix_scan_baselines_full_state_hash"),
        "scan_baselines",
        ["full_state_hash"],
        unique=False,
    )
    op.create_index(
        op.f("ix_scan_baselines_project_id"),
        "scan_baselines",
        ["project_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_scan_baselines_snapshot_checksum"),
        "scan_baselines",
        ["snapshot_checksum"],
        unique=False,
    )

    op.create_table(
        "user_sessions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("token_jti", sa.String(length=64), nullable=False),
        sa.Column("device_info", sa.String(length=255), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_user_sessions_token_jti"),
        "user_sessions",
        ["token_jti"],
        unique=True,
    )
    op.create_index(
        op.f("ix_user_sessions_user_id"),
        "user_sessions",
        ["user_id"],
        unique=False,
    )

    op.create_table(
        "architecture_reviews",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("organization_id", sa.String(length=36), nullable=False),
        sa.Column("workflow_run_id", sa.String(length=36), nullable=False),
        sa.Column("project_id", sa.String(length=36), nullable=False),
        sa.Column(
            "status",
            sa.Enum(
                "DRAFT",
                "SUBMITTED",
                "IN_REVIEW",
                "APPROVED",
                "REJECTED",
                "CHANGES_REQUESTED",
                "SUPERSEDED",
                "ARCHIVED",
                name="reviewstatus",
            ),
            nullable=False,
        ),
        sa.Column("submitted_by", sa.String(length=36), nullable=True),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewer_id", sa.String(length=36), nullable=True),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("decided_by", sa.String(length=36), nullable=True),
        sa.Column("decision_notes", sa.Text(), nullable=True),
        sa.Column("superseded_by", sa.String(length=36), nullable=True),
        sa.Column("supersedes", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["decided_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"]),
        sa.ForeignKeyConstraint(["project_id"], ["projects.id"]),
        sa.ForeignKeyConstraint(["reviewer_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["submitted_by"], ["users.id"]),
        sa.ForeignKeyConstraint(["superseded_by"], ["architecture_reviews.id"]),
        sa.ForeignKeyConstraint(["supersedes"], ["architecture_reviews.id"]),
        sa.ForeignKeyConstraint(["workflow_run_id"], ["workflow_runs.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_architecture_reviews_organization_id"),
        "architecture_reviews",
        ["organization_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_architecture_reviews_project_id"),
        "architecture_reviews",
        ["project_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_architecture_reviews_status"),
        "architecture_reviews",
        ["status"],
        unique=False,
    )
    op.create_index(
        op.f("ix_architecture_reviews_workflow_run_id"),
        "architecture_reviews",
        ["workflow_run_id"],
        unique=False,
    )
    op.create_index(
        "ix_review_org_status",
        "architecture_reviews",
        ["organization_id", "status"],
        unique=False,
    )

    op.create_table(
        "review_comments",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("review_id", sa.String(length=36), nullable=False),
        sa.Column("author_id", sa.String(length=36), nullable=False),
        sa.Column(
            "decision",
            sa.Enum(
                "APPROVE",
                "REJECT",
                "REQUEST_CHANGES",
                "COMMENT",
                name="reviewdecision",
            ),
            nullable=True,
        ),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["review_id"], ["architecture_reviews.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_review_comments_review_id"),
        "review_comments",
        ["review_id"],
        unique=False,
    )

    with op.batch_alter_table("provider_configurations") as batch_op:
        batch_op.add_column(
            sa.Column("is_valid", sa.Boolean(), server_default="1", nullable=False),
        )
        batch_op.add_column(
            sa.Column("last_error", sa.Text(), nullable=True),
        )
        batch_op.create_foreign_key(
            "fk_provider_configurations_organization_id_organizations",
            "organizations",
            ["organization_id"],
            ["id"],
        )

    with op.batch_alter_table("usage_records") as batch_op:
        batch_op.drop_constraint(
            op.f("ix_usage_org_period_metric"),
            type_="unique",
        )
        batch_op.create_index(
            "ix_usage_org_period_metric",
            ["organization_id", "period", "metric"],
            unique=True,
        )

    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_users_email"), table_name="users")
    op.create_index(op.f("ix_users_email"), "users", ["email"], unique=False)

    with op.batch_alter_table("usage_records") as batch_op:
        batch_op.drop_index("ix_usage_org_period_metric")
        batch_op.create_unique_constraint(
            op.f("ix_usage_org_period_metric"),
            ["organization_id", "period", "metric"],
        )

    with op.batch_alter_table("provider_configurations") as batch_op:
        batch_op.drop_constraint(
            "fk_provider_configurations_organization_id_organizations",
            type_="foreignkey",
        )
        batch_op.drop_column("last_error")
        batch_op.drop_column("is_valid")

    op.drop_index(op.f("ix_review_comments_review_id"), table_name="review_comments")
    op.drop_table("review_comments")
    op.drop_index("ix_review_org_status", table_name="architecture_reviews")
    op.drop_index(
        op.f("ix_architecture_reviews_workflow_run_id"),
        table_name="architecture_reviews",
    )
    op.drop_index(
        op.f("ix_architecture_reviews_status"),
        table_name="architecture_reviews",
    )
    op.drop_index(
        op.f("ix_architecture_reviews_project_id"),
        table_name="architecture_reviews",
    )
    op.drop_index(
        op.f("ix_architecture_reviews_organization_id"),
        table_name="architecture_reviews",
    )
    op.drop_table("architecture_reviews")
    op.execute("DROP TYPE IF EXISTS reviewstatus")

    op.drop_index(op.f("ix_user_sessions_user_id"), table_name="user_sessions")
    op.drop_index(op.f("ix_user_sessions_token_jti"), table_name="user_sessions")
    op.drop_table("user_sessions")

    op.drop_index(op.f("ix_scan_baselines_snapshot_checksum"), table_name="scan_baselines")
    op.drop_index(op.f("ix_scan_baselines_project_id"), table_name="scan_baselines")
    op.drop_index(op.f("ix_scan_baselines_full_state_hash"), table_name="scan_baselines")
    op.drop_index(op.f("ix_scan_baselines_cloud_provider"), table_name="scan_baselines")
    op.drop_index(op.f("ix_scan_baselines_captured_at"), table_name="scan_baselines")
    op.drop_table("scan_baselines")

    op.drop_index(op.f("ix_knowledge_chunks_project_id"), table_name="knowledge_chunks")
    op.drop_index(
        op.f("ix_knowledge_chunks_organization_id"),
        table_name="knowledge_chunks",
    )
    op.drop_table("knowledge_chunks")

    op.drop_index(op.f("ix_identities_user_id"), table_name="identities")
    op.drop_index(op.f("ix_identities_provider_user_id"), table_name="identities")
    op.drop_index("ix_identities_provider_user", table_name="identities")
    op.drop_index(op.f("ix_identities_provider"), table_name="identities")
    op.drop_table("identities")

    op.drop_index("ix_pattern_org_category", table_name="architecture_patterns")
    op.drop_index(
        op.f("ix_architecture_patterns_organization_id"),
        table_name="architecture_patterns",
    )
    op.drop_table("architecture_patterns")
    op.execute("DROP TYPE IF EXISTS reviewdecision")
