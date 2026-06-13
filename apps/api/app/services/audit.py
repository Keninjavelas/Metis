"""Audit logging service.

Records immutable, append-only events for every security- and data-relevant
action. Used by enterprise procurement, security reviews, and incident
response.
"""
from __future__ import annotations

from typing import Any

from fastapi import Request
from sqlalchemy.orm import Session

from app.models.entities import AuditEvent, User


def _client_ip(request: Request | None) -> str | None:
    if request is None:
        return None
    if getattr(request, "client", None) and request.client:
        return request.client.host
    return None


def _user_agent(request: Request | None) -> str | None:
    if request is None:
        return None
    return request.headers.get("user-agent")


def record(
    db: Session,
    *,
    organization_id: str,
    actor: User | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    request: Request | None = None,
    metadata: dict[str, Any] | None = None,
) -> AuditEvent:
    """Insert a single audit event. Callers should commit the surrounding
    transaction; this function only flushes.
    """
    event = AuditEvent(
        organization_id=organization_id,
        actor_user_id=actor.id if actor else None,
        actor_email=actor.email if actor else None,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        ip_address=_client_ip(request),
        user_agent=_user_agent(request),
        metadata_json=metadata,
    )
    db.add(event)
    db.flush()
    return event
