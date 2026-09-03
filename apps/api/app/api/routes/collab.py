import json
import logging
from typing import Dict, Any, List
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.collab_hub import collab_hub_instance

logger = logging.getLogger(__name__)

router = APIRouter(prefix="", tags=["collaboration"])

# Store connected user presences per project
# project_id -> { connection_id: { user_id, user_name, color, cursor } }
_PRESENCE_STORE: Dict[str, Dict[WebSocket, Dict[str, Any]]] = {}


@router.websocket("/ws/collab/{project_id}")
async def websocket_collab_endpoint(websocket: WebSocket, project_id: str):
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
                _PRESENCE_STORE[project_id][websocket] = sender_info
                # Broadcast active user list
                active_users = list(_PRESENCE_STORE[project_id].values())
                presence_msg = {
                    "type": "presence_update",
                    "users": active_users,
                }
                await collab_hub_instance.broadcast(project_id, presence_msg, sender=None)

            elif msg_type == "node_update" or msg_type == "canvas_sync" or msg_type == "cursor_move":
                # Broadcast LWW change to all peers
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
