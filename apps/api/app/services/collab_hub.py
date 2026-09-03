"""
Collaborative Canvas Hub (Pillar 4 - UX Expansion)

WebSocket connection manager syncing React Flow canvas state (nodes, edges, node selections)
across multiple concurrent users (Architect, Security, FinOps) in real-time.
"""

from typing import Any

from fastapi import WebSocket


class CollabCanvasHub:
    """
    Real-time collaborative canvas session manager.
    """
    def __init__(self):
        self.active_connections: dict[str, list[WebSocket]] = {}

    async def connect(self, project_id: str, websocket: WebSocket):
        await websocket.accept()
        if project_id not in self.active_connections:
            self.active_connections[project_id] = []
        self.active_connections[project_id].append(websocket)

    def disconnect(self, project_id: str, websocket: WebSocket):
        if project_id in self.active_connections:
            if websocket in self.active_connections[project_id]:
                self.active_connections[project_id].remove(websocket)

    async def broadcast(self, project_id: str, message: dict[str, Any], sender: WebSocket):
        if project_id in self.active_connections:
            for connection in self.active_connections[project_id]:
                if connection != sender:
                    try:
                        await connection.send_json(message)
                    except Exception:
                        pass


collab_hub_instance = CollabCanvasHub()
