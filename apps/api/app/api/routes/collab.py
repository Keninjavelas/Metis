import json
import logging
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import Project, User
from app.services.auth import create_ws_ticket, decode_ws_ticket
from app.services.collab_hub import collab_hub_instance

logger = logging.getLogger(__name__)

router = APIRouter(prefix="", tags=["collaboration"])

# Store connected user presences per project
# project_id -> { connection_id: { user_id, user_name, color, cursor } }
_PRESENCE_STORE: dict[str, dict[WebSocket, dict[str, Any]]] = {}


@router.post("/ws/collab/{project_id}/ticket")
def create_collab_ticket(
    project_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Exchange a bearer session for a short-lived WebSocket ticket."""
    project = db.scalar(
        select(Project.id).where(
            Project.id == project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")
    return {"ticket": create_ws_ticket(user=current_user, project_id=project_id), "expires_in": 60}


@router.websocket("/ws/collab/{project_id}")
async def websocket_collab_endpoint(
    websocket: WebSocket,
    project_id: str,
    ticket: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    claims = decode_ws_ticket(ticket, project_id=project_id) if ticket else None
    user = db.get(User, claims["sub"]) if claims else None
    project = None
    if user is not None and user.is_active and user.organization_id == claims.get("org"):
        project = db.scalar(
            select(Project.id).where(
                Project.id == project_id,
                Project.organization_id == user.organization_id,
            )
        )
    if claims is None or user is None or project is None:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    await collab_hub_instance.connect(project_id, websocket)

    if project_id not in _PRESENCE_STORE:
        _PRESENCE_STORE[project_id] = {}

    try:
        while True:
            data_text = await websocket.receive_text()
            message = json.loads(data_text)

            msg_type = message.get("type")
            sender_info = message.get("user", {})

            if msg_type == "join":
                # Identity comes from the authenticated ticket, never the payload.
                _PRESENCE_STORE[project_id][websocket] = {
                    "id": user.id,
                    "name": user.full_name or user.email,
                    "color": sender_info.get("color", "#10b981"),
                }
                # Broadcast active user list
                active_users = list(_PRESENCE_STORE[project_id].values())
                presence_msg = {
                    "type": "presence_update",
                    "users": active_users,
                }
                await collab_hub_instance.broadcast(project_id, presence_msg, sender=None)

            elif msg_type in {
                "node_update",
                "edge_update",
                "topology_mutation",
                "canvas_sync",
                "cursor_move",
            }:
                # Broadcast LWW change & structural topology mutations to all peers
                await collab_hub_instance.broadcast(project_id, message, sender=websocket)

    except WebSocketDisconnect:
        collab_hub_instance.disconnect(project_id, websocket)
        if project_id in _PRESENCE_STORE and websocket in _PRESENCE_STORE[project_id]:
            del _PRESENCE_STORE[project_id][websocket]
            active_users = list(_PRESENCE_STORE[project_id].values())
            await collab_hub_instance.broadcast(
                project_id,
                {"type": "presence_update", "users": active_users},
                sender=None,
            )
    except Exception as e:
        logger.exception(f"WebSocket collab error: {e}")
        collab_hub_instance.disconnect(project_id, websocket)
        if project_id in _PRESENCE_STORE and websocket in _PRESENCE_STORE[project_id]:
            del _PRESENCE_STORE[project_id][websocket]
