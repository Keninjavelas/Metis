"""initial schema"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "organizations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("subscription_tier", sa.Enum("STARTER", "PRO", "TEAM", "ENTERPRISE", name="subscriptiontier"), nullable=False, server_default="STARTER"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "users",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("hashed_password", sa.String(length=255), nullable=True),
        sa.Column("role", sa.Enum("ADMIN", "ARCHITECT", "REVIEWER", "VIEWER", name="userrole"), nullable=False, server_default="VIEWER"),
        sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_users_email", "users", ["email"])
    op.create_index("ix_users_organization_id", "users", ["organization_id"])
    op.create_table(
        "provider_configurations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("provider_type", sa.String(length=40), nullable=False),
        sa.Column("provider_name", sa.String(length=120), nullable=False),
        sa.Column("endpoint_url", sa.Text(), nullable=True),
        sa.Column("model_name", sa.String(length=255), nullable=True),
        sa.Column("encrypted_api_key", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "projects",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=False, server_default=""),
        sa.Column("source_text", sa.Text(), nullable=False),
        sa.Column("source_filename", sa.String(length=255), nullable=True),
        sa.Column("frameworks", sa.JSON(), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("demo_scenario_id", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_projects_organization_id", "projects", ["organization_id"])
    op.create_table(
        "workflow_runs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("project_id", sa.String(length=36), sa.ForeignKey("projects.id"), nullable=False),
        sa.Column("status", sa.String(length=40), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False, server_default="0"),
        sa.Column("summary", sa.Text(), nullable=True),
        
        sa.Column("health_score", sa.Integer(), nullable=True),
        sa.Column("security_score", sa.Integer(), nullable=True),
        sa.Column("scalability_score", sa.Integer(), nullable=True),
        sa.Column("reliability_score", sa.Integer(), nullable=True),
        sa.Column("cost_efficiency_score", sa.Integer(), nullable=True),
        sa.Column("maintainability_score", sa.Integer(), nullable=True),
        
        sa.Column("estimated_monthly_cost", sa.Float(), nullable=True),
        sa.Column("estimated_annual_cost", sa.Float(), nullable=True),
        sa.Column("cost_breakdown", sa.JSON(), nullable=True),
        
        sa.Column("threat_model", sa.JSON(), nullable=True),
        sa.Column("adrs", sa.JSON(), nullable=True),
        sa.Column("alternatives", sa.JSON(), nullable=True),
        
        sa.Column("provider_used", sa.String(length=120), nullable=True),
        sa.Column("total_tokens", sa.JSON(), nullable=True),
        sa.Column("estimated_cost_usd", sa.JSON(), nullable=True),
        sa.Column("execution_time_ms", sa.JSON(), nullable=True),
        sa.Column("prompt_version", sa.String(length=40), nullable=True),
        sa.Column("pattern_library_version", sa.String(length=40), nullable=True),
        sa.Column("workflow_version", sa.String(length=40), nullable=True),
        
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_workflow_runs_project_id", "workflow_runs", ["project_id"])
    op.create_table(
        "agent_outputs",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("workflow_run_id", sa.String(length=36), sa.ForeignKey("workflow_runs.id"), nullable=False),
        sa.Column("agent_name", sa.String(length=120), nullable=False),
        sa.Column("json_output", sa.JSON(), nullable=False),
        sa.Column("execution_time_ms", sa.JSON(), nullable=True),
        sa.Column("token_count", sa.JSON(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_agent_outputs_workflow_run_id", "agent_outputs", ["workflow_run_id"])
    op.create_table(
        "artifacts",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("workflow_run_id", sa.String(length=36), sa.ForeignKey("workflow_runs.id"), nullable=False),
        sa.Column("artifact_type", sa.String(length=40), nullable=False),
        sa.Column("file_name", sa.String(length=255), nullable=False),
        sa.Column("file_path", sa.Text(), nullable=False),
        sa.Column("content_type", sa.String(length=120), nullable=False),
        sa.Column("storage_url", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_artifacts_workflow_run_id", "artifacts", ["workflow_run_id"])


def downgrade() -> None:
    op.drop_index("ix_artifacts_workflow_run_id", table_name="artifacts")
    op.drop_table("artifacts")
    op.drop_index("ix_agent_outputs_workflow_run_id", table_name="agent_outputs")
    op.drop_table("agent_outputs")
    op.drop_index("ix_workflow_runs_project_id", table_name="workflow_runs")
    op.drop_table("workflow_runs")
    op.drop_index("ix_projects_organization_id", table_name="projects")
    op.drop_table("projects")
    op.drop_table("provider_configurations")
    op.drop_index("ix_users_organization_id", table_name="users")
    op.drop_index("ix_users_email", table_name="users")
    op.drop_table("users")
    op.drop_table("organizations")
