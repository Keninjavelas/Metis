"""Phase A: SaaS foundations (auth, audit, usage, provider isolation, version history)

Revision ID: 0002_phase_a
Revises: 0001_initial
Create Date: 2026-06-12
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_phase_a"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # --- User account state ---
    op.add_column("users", sa.Column("is_active", sa.Boolean(), nullable=False, server_default="1"))
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default="0"))
    op.add_column("users", sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("users", sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("password_reset_token_hash", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("password_reset_expires_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("email_verification_token_hash", sa.String(length=255), nullable=True))
    op.add_column("users", sa.Column("email_verification_expires_at", sa.DateTime(timezone=True), nullable=True))

    # --- Organization email_verified ---
    op.add_column("organizations", sa.Column("email_verified", sa.Boolean(), nullable=False, server_default="0"))

    # --- Project soft-archive ---
    op.add_column("projects", sa.Column("archived_at", sa.DateTime(timezone=True), nullable=True))

    # --- WorkflowRun versioning ---
    op.add_column("workflow_runs", sa.Column("version", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("workflow_runs", sa.Column("label", sa.String(length=120), nullable=True))
    op.create_index("ix_workflow_runs_project_version", "workflow_runs", ["project_id", "version"], unique=True)

    # --- Artifact size for usage metering ---
    op.add_column("artifacts", sa.Column("size_bytes", sa.Integer(), nullable=True))

    # --- ProviderConfiguration organization_id for per-tenant BYOK ---
    # ForeignKey constraints cannot be added via ALTER TABLE in SQLite; use
    # batch mode to copy-and-recreate the table with the constraint attached.
    with op.batch_alter_table("provider_configurations") as batch_op:
        batch_op.add_column(sa.Column("organization_id", sa.String(length=36), nullable=True))
        batch_op.add_column(sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("last_rotated_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_index("ix_provider_configurations_organization_id", ["organization_id"])

    # --- Audit events ---
    op.create_table(
        "audit_events",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("actor_user_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("actor_email", sa.String(length=255), nullable=True),
        sa.Column("action", sa.String(length=80), nullable=False),
        sa.Column("resource_type", sa.String(length=80), nullable=False),
        sa.Column("resource_id", sa.String(length=36), nullable=True),
        sa.Column("ip_address", sa.String(length=64), nullable=True),
        sa.Column("user_agent", sa.String(length=255), nullable=True),
        sa.Column("metadata", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_audit_events_organization_id", "audit_events", ["organization_id"])
    op.create_index("ix_audit_events_actor_user_id", "audit_events", ["actor_user_id"])
    op.create_index("ix_audit_events_action", "audit_events", ["action"])
    op.create_index("ix_audit_events_resource_type", "audit_events", ["resource_type"])
    op.create_index("ix_audit_events_resource_id", "audit_events", ["resource_id"])
    op.create_index("ix_audit_events_created_at", "audit_events", ["created_at"])
    op.create_index("ix_audit_org_action_time", "audit_events", ["organization_id", "action", "created_at"])

    # --- Usage records ---
    op.create_table(
        "usage_records",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("period", sa.String(length=20), nullable=False),
        sa.Column("metric", sa.String(length=40), nullable=False),
        sa.Column("value", sa.Float(), nullable=False, server_default="0"),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("organization_id", "period", "metric", name="ix_usage_org_period_metric"),
    )
    op.create_index("ix_usage_records_organization_id", "usage_records", ["organization_id"])
    op.create_index("ix_usage_records_period", "usage_records", ["period"])
    op.create_index("ix_usage_records_metric", "usage_records", ["metric"])


def downgrade() -> None:
    op.drop_index("ix_usage_records_metric", table_name="usage_records")
    op.drop_index("ix_usage_records_period", table_name="usage_records")
    op.drop_index("ix_usage_records_organization_id", table_name="usage_records")
    op.drop_table("usage_records")

    op.drop_index("ix_audit_org_action_time", table_name="audit_events")
    op.drop_index("ix_audit_events_created_at", table_name="audit_events")
    op.drop_index("ix_audit_events_resource_id", table_name="audit_events")
    op.drop_index("ix_audit_events_resource_type", table_name="audit_events")
    op.drop_index("ix_audit_events_action", table_name="audit_events")
    op.drop_index("ix_audit_events_actor_user_id", table_name="audit_events")
    op.drop_index("ix_audit_events_organization_id", table_name="audit_events")
    op.drop_table("audit_events")

    op.drop_index("ix_provider_configurations_organization_id", table_name="provider_configurations")
    op.drop_column("provider_configurations", "last_rotated_at")
    op.drop_column("provider_configurations", "last_used_at")
    op.drop_column("provider_configurations", "organization_id")

    op.drop_column("artifacts", "size_bytes")

    op.drop_index("ix_workflow_runs_project_version", table_name="workflow_runs")
    op.drop_column("workflow_runs", "label")
    op.drop_column("workflow_runs", "version")

    op.drop_column("projects", "archived_at")

    op.drop_column("organizations", "email_verified")

    op.drop_column("users", "email_verification_expires_at")
    op.drop_column("users", "email_verification_token_hash")
    op.drop_column("users", "password_reset_expires_at")
    op.drop_column("users", "password_reset_token_hash")
    op.drop_column("users", "last_login_at")
    op.drop_column("users", "locked_until")
    op.drop_column("users", "failed_login_attempts")
    op.drop_column("users", "email_verified")
    op.drop_column("users", "is_active")
