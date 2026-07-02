"""
Integration Routes

Provides endpoints for integrating Metis artifacts with external tools like Jira.
"""

from datetime import datetime
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User, WorkflowRun
from app.schemas.domain import ADROutput
from app.services.jira_integration import create_jira_client

router = APIRouter(prefix="/integrations", tags=["integrations"])


class JiraConfig(BaseModel):
    base_url: str = Field(..., description="Jira instance URL (e.g., https://yourcompany.atlassian.net)")
    email: str = Field(..., description="Jira user email")
    api_token: str = Field(..., description="Jira API token")


class CreateJiraTicketRequest(BaseModel):
    project_key: str = Field(..., description="Jira project key (e.g., PROJ)")
    workflow_run_id: str = Field(..., description="Workflow run ID containing ADRs")
    jira_config: JiraConfig = Field(..., description="Jira connection configuration")


class CreateJiraEpicRequest(BaseModel):
    project_key: str = Field(..., description="Jira project key (e.g., PROJ)")
    workflow_run_id: str = Field(..., description="Workflow run ID containing ADRs")
    jira_config: JiraConfig = Field(..., description="Jira connection configuration")


@router.post("/jira/test-connection", response_model=None)
async def test_jira_connection(
    config: JiraConfig,
) -> dict[str, bool]:
    """Test connection to Jira instance."""
    client = create_jira_client(config.base_url, config.email, config.api_token)
    is_connected = await client.test_connection()
    return {"connected": is_connected}


@router.post("/jira/projects", response_model=None)
async def list_jira_projects(
    config: JiraConfig,
) -> list[dict]:
    """List accessible Jira projects."""
    client = create_jira_client(config.base_url, config.email, config.api_token)
    projects = await client.get_projects()
    return projects


@router.post("/jira/create-ticket", response_model=None)
async def create_jira_ticket(
    request: CreateJiraTicketRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Create a Jira ticket from an ADR.
    
    This endpoint takes a workflow run, extracts the ADR, and creates a corresponding
    Jira ticket with proper formatting, labels, and priority mapping.
    """
    # Get the workflow run
    workflow_run = db.get(WorkflowRun, request.workflow_run_id)
    if not workflow_run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow run not found",
        )

    # Check organization access
    if workflow_run.project.organization_id != current_user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this workflow run",
        )

    # Extract ADR from workflow run
    if not workflow_run.adrs or len(workflow_run.adrs) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No ADRs found in this workflow run",
        )

    adr_data = workflow_run.adrs[0]
    adr = ADROutput(**adr_data)

    # Create Jira client and ticket
    client = create_jira_client(
        request.jira_config.base_url,
        request.jira_config.email,
        request.jira_config.api_token,
    )

    try:
        result = await client.create_adr_ticket(
            project_key=request.project_key,
            adr=adr,
            project_name=workflow_run.project.name,
            context={"patterns": workflow_run.project.frameworks},
        )
        
        # Log the Jira ticket ID for bi-directional sync foundation
        # In a full implementation, this would be stored in a separate table
        # For now, we'll add it to the workflow run metadata
        if not workflow_run.metadata:
            workflow_run.metadata = {}
        workflow_run.metadata["jira_tickets"] = workflow_run.metadata.get("jira_tickets", [])
        workflow_run.metadata["jira_tickets"].append({
            "ticket_key": result.get("key"),
            "ticket_id": result.get("id"),
            "created_at": datetime.utcnow().isoformat(),
            "adr_index": 0,  # Track which ADR this ticket corresponds to
        })
        db.commit()
        
        return {
            "success": True,
            "ticket_key": result.get("key"),
            "ticket_id": result.get("id"),
            "self": result.get("self"),
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create Jira ticket: {str(e)}",
        )


@router.post("/jira/create-epic", response_model=None)
async def create_jira_epic(
    request: CreateJiraEpicRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict[str, Any]:
    """
    Create a Jira Epic with multiple ADRs as child tickets.
    
    This endpoint creates an Epic and then creates individual tickets for each ADR
    in the workflow run, linking them to the epic.
    """
    # Get the workflow run
    workflow_run = db.get(WorkflowRun, request.workflow_run_id)
    if not workflow_run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow run not found",
        )

    # Check organization access
    if workflow_run.project.organization_id != current_user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this workflow run",
        )

    # Extract ADRs from workflow run
    if not workflow_run.adrs or len(workflow_run.adrs) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No ADRs found in this workflow run",
        )

    adrs = [ADROutput(**adr_data) for adr_data in workflow_run.adrs]

    # Create Jira client and epic
    client = create_jira_client(
        request.jira_config.base_url,
        request.jira_config.email,
        request.jira_config.api_token,
    )

    try:
        result = await client.create_adr_epic(
            project_key=request.project_key,
            adrs=adrs,
            project_name=workflow_run.project.name,
            context={"patterns": workflow_run.project.frameworks},
        )
        return {
            "success": True,
            "epic_key": result["epic"].get("key"),
            "epic_id": result["epic"].get("id"),
            "child_tickets": result["total"],
            "children": [
                {
                    "key": child.get("key"),
                    "id": child.get("id"),
                }
                for child in result["children"]
            ],
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to create Jira epic: {str(e)}",
        )
