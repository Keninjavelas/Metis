"""
Integration Routes

Provides endpoints for integrating Metis artifacts with external tools like Jira.
"""

from datetime import UTC, datetime
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User, WorkflowRun
from app.schemas.domain import ADROutput
from app.services.jira_integration import JiraIntegration, create_jira_client

router = APIRouter(prefix="/integrations", tags=["integrations"])


class JiraConfig(BaseModel):
    base_url: str = Field(..., description="Jira instance URL (e.g., https://yourcompany.atlassian.net)")
    email: str = Field(..., description="Jira user email")
    api_token: str = Field(..., description="Jira API token")


def _build_client(config: JiraConfig) -> JiraIntegration:
    try:
        return create_jira_client(config.base_url, config.email, config.api_token)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc


def _load_workflow_run(db: Session, run_id: str, user: User) -> WorkflowRun:
    workflow_run = db.get(WorkflowRun, run_id)
    if not workflow_run:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Workflow run not found",
        )
    if workflow_run.project.organization_id != user.organization_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied to this workflow run",
        )
    return workflow_run


def _parse_adrs(workflow_run: WorkflowRun) -> list[ADROutput]:
    if not workflow_run.adrs:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No ADRs found in this workflow run",
        )
    try:
        return [ADROutput(**adr_data) for adr_data in workflow_run.adrs]
    except (ValidationError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Stored ADRs are malformed and cannot be exported.",
        ) from exc


def _append_link(workflow_run: WorkflowRun, link: dict[str, Any]) -> None:
    workflow_run.integration_links = [*(workflow_run.integration_links or []), link]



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
    current_user: User = Depends(get_current_user),
) -> dict[str, bool]:
    """Test connection to Jira instance."""
    client = _build_client(config)
    try:
        is_connected = await client.test_connection()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not reach the Jira instance.",
        ) from exc
    return {"connected": is_connected}


@router.post("/jira/projects", response_model=None)
async def list_jira_projects(
    config: JiraConfig,
    current_user: User = Depends(get_current_user),
) -> list[dict]:
    """List accessible Jira projects."""
    client = _build_client(config)
    try:
        return await client.get_projects()
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not fetch Jira projects. Check the URL, email, and API token.",
        ) from exc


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
    workflow_run = _load_workflow_run(db, request.workflow_run_id, current_user)
    adrs = _parse_adrs(workflow_run)

    client = _build_client(request.jira_config)

    try:
        result = await client.create_adr_ticket(
            project_key=request.project_key,
            adr=adrs[0],
            project_name=workflow_run.project.name,
            context={"patterns": workflow_run.project.frameworks},
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to create Jira ticket: {exc}",
        ) from exc

    _append_link(
        workflow_run,
        {
            "provider": "jira",
            "ticket_key": result.get("key"),
            "ticket_id": result.get("id"),
            "created_at": datetime.now(UTC).isoformat(),
            "adr_index": 0,
        },
    )
    db.commit()

    return {
        "success": True,
        "ticket_key": result.get("key"),
        "ticket_id": result.get("id"),
        "self": result.get("self"),
    }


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
    workflow_run = _load_workflow_run(db, request.workflow_run_id, current_user)
    adrs = _parse_adrs(workflow_run)

    client = _build_client(request.jira_config)

    try:
        result = await client.create_adr_epic(
            project_key=request.project_key,
            adrs=adrs,
            project_name=workflow_run.project.name,
            context={"patterns": workflow_run.project.frameworks},
        )
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to create Jira epic: {exc}",
        ) from exc

    _append_link(
        workflow_run,
        {
            "provider": "jira",
            "epic_key": result["epic"].get("key"),
            "epic_id": result["epic"].get("id"),
            "child_keys": [child.get("key") for child in result["children"]],
            "created_at": datetime.now(UTC).isoformat(),
        },
    )
    db.commit()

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
