from __future__ import annotations

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.entities import Plugin, PluginStatus, User, UserRole
from app.services.connector_sdk import connector_sdk

router = APIRouter(prefix="/api/plugins", tags=["plugins"])


class PluginCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str = ""
    yaml_config: str = Field(min_length=1)
    category: str = "Infrastructure"


class PluginRead(BaseModel):
    id: str
    name: str
    description: str
    yaml_config: str
    category: str
    author: str
    author_id: str | None
    status: PluginStatus
    download_count: int
    created_at: str | None
    updated_at: str | None


DEFAULT_PLUGINS = [
    {
        "name": "AWS Serverless Payments",
        "category": "AWS",
        "author_name": "Metis Core Team",
        "description": "API Gateway, Lambda, DynamoDB, and SQS starter for payment orchestration.",
        "yaml_config": """name: aws-serverless-payments
version: 1.0.0
components:
  - type: aws_apigateway
    name: payments_api
  - type: aws_lambda
    name: payment_service
  - type: aws_dynamodb
    name: payments_table
  - type: aws_sqs
    name: settlement_queue
connections:
  - source: payments_api
    target: payment_service
  - source: payment_service
    target: payments_table
""",
    },
    {
        "name": "PCI Zero-Trust Edge",
        "category": "Security",
        "author_name": "Security Guild",
        "description": "WAF, GuardDuty, private networking, and least-privilege controls for card data flows.",
        "yaml_config": """name: pci-zero-trust-edge
version: 1.0.0
components:
  - type: aws_waf
    name: edge_waf
  - type: aws_guardduty
    name: threat_detection
  - type: aws_vpc
    name: private_network
connections:
  - source: edge_waf
    target: private_network
""",
    },
]


def _seed_default_plugins(db: Session) -> None:
    if db.scalar(select(Plugin.id).limit(1)):
        return
    for item in DEFAULT_PLUGINS:
        db.add(
            Plugin(
                name=item["name"],
                description=item["description"],
                yaml_config=item["yaml_config"],
                category=item["category"],
                author_name=item["author_name"],
                status=PluginStatus.APPROVED,
                download_count=42,
            )
        )
    db.commit()


def _serialize(plugin: Plugin) -> PluginRead:
    return PluginRead(
        id=plugin.id,
        name=plugin.name,
        description=plugin.description,
        yaml_config=plugin.yaml_config,
        category=plugin.category,
        author=plugin.author_name,
        author_id=plugin.author_id,
        status=plugin.status,
        download_count=plugin.download_count,
        created_at=plugin.created_at.isoformat() if plugin.created_at else None,
        updated_at=plugin.updated_at.isoformat() if plugin.updated_at else None,
    )


@router.get("")
def list_plugins(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=24, ge=1, le=100),
    q: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    _seed_default_plugins(db)

    stmt = select(Plugin).where(Plugin.status == PluginStatus.APPROVED)
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Plugin.name.ilike(pattern),
                Plugin.description.ilike(pattern),
                Plugin.category.ilike(pattern),
            )
        )

    plugins = db.scalars(
        stmt.order_by(Plugin.download_count.desc(), Plugin.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return [_serialize(plugin).model_dump() for plugin in plugins]


@router.post("", status_code=status.HTTP_201_CREATED)
def submit_plugin(
    payload: PluginCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    plugin = Plugin(
        name=payload.name.strip(),
        description=payload.description.strip(),
        yaml_config=payload.yaml_config.strip(),
        category=payload.category.strip() or "Infrastructure",
        author_id=current_user.id,
        author_name=current_user.full_name or current_user.email,
        status=PluginStatus.PENDING,
        download_count=0,
    )
    db.add(plugin)
    db.commit()
    db.refresh(plugin)
    return {
        "id": plugin.id,
        "status": plugin.status,
        "message": "Plugin submitted for approval.",
    }


@router.get("/{plugin_id}")
def get_plugin(
    plugin_id: str,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
):
    plugin = db.get(Plugin, plugin_id)
    if not plugin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")
    can_view_unapproved = current_user is not None and (
        plugin.author_id == current_user.id or current_user.role == UserRole.ADMIN
    )
    if plugin.status != PluginStatus.APPROVED and not can_view_unapproved:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")
    return _serialize(plugin).model_dump()


@router.put("/{plugin_id}/approve")
def approve_plugin(
    plugin_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")

    plugin = db.get(Plugin, plugin_id)
    if not plugin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")
    if plugin.author_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Authors cannot approve their own plugin submissions.",
        )

    plugin.status = PluginStatus.APPROVED
    plugin.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(plugin)
    return _serialize(plugin).model_dump()


@router.get("/{plugin_id}/install")
def install_plugin(plugin_id: str, db: Session = Depends(get_db)):
    plugin = db.get(Plugin, plugin_id)
    if not plugin or plugin.status != PluginStatus.APPROVED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")

    plugin.download_count += 1
    plugin.updated_at = datetime.now(UTC)
    db.commit()
    return {
        "id": plugin.id,
        "name": plugin.name,
        "yaml_config": plugin.yaml_config,
        "download_count": plugin.download_count,
    }


class PluginExecutePayload(BaseModel):
    payload: dict = Field(default_factory=dict)
    dry_run: bool = True


@router.post("/{plugin_id}/test")
def test_plugin_connector(
    plugin_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Validate a plugin YAML configuration with NoCodeConnectorSDK."""
    plugin = db.get(Plugin, plugin_id)
    if not plugin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")
    return connector_sdk.parse_connector_yaml(plugin.yaml_config)


@router.post("/{plugin_id}/execute")
def execute_plugin_connector(
    plugin_id: str,
    body: PluginExecutePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Execute or dry-run a plugin connector via NoCodeConnectorSDK."""
    plugin = db.get(Plugin, plugin_id)
    if not plugin or (plugin.status != PluginStatus.APPROVED and plugin.author_id != current_user.id and current_user.role != UserRole.ADMIN):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plugin not found.")
    return connector_sdk.execute_connector(plugin.yaml_config, body.payload, dry_run=body.dry_run)
