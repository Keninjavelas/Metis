"""
No-Code Connector SDK (Batch 2 - Feature 6)

Provides declarative YAML connector parsing, schema validation, and execution
for custom plugin integrations in Metis.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

import httpx
import yaml


class NoCodeConnectorSDK:
    """Parses, validates, and executes YAML-based plugin & integration connectors."""

    @staticmethod
    def parse_connector_yaml(yaml_content: str) -> dict[str, Any]:
        """Parses connector or architecture plugin YAML specification."""
        try:
            data = yaml.safe_load(yaml_content) or {}
            if not isinstance(data, dict):
                return {"status": "INVALID", "error": "Connector YAML must decode to a mapping."}
            return {
                "status": "VALID",
                "name": data.get("name", "custom-connector"),
                "version": str(data.get("version", "1.0.0")),
                "target_endpoint": data.get("endpoint", ""),
                "auth_type": (data.get("auth") or {}).get("type", "bearer") if isinstance(data.get("auth"), dict) else "none",
                "headers": data.get("headers", {}) if isinstance(data.get("headers"), dict) else {},
                "components": data.get("components", []) if isinstance(data.get("components"), list) else [],
                "connections": data.get("connections", []) if isinstance(data.get("connections"), list) else [],
            }
        except Exception as e:
            return {"status": "INVALID", "error": str(e)}

    @classmethod
    def execute_connector(
        cls,
        yaml_content: str,
        payload: dict[str, Any] | None = None,
        *,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        parsed = cls.parse_connector_yaml(yaml_content)
        if parsed.get("status") != "VALID":
            return {"executed": False, "status": "INVALID", "error": parsed.get("error")}

        endpoint = (parsed.get("target_endpoint") or "").strip()
        if not endpoint or dry_run:
            return {
                "executed": True,
                "mode": "dry_run",
                "name": parsed["name"],
                "endpoint": endpoint or None,
                "components_validated": len(parsed.get("components") or []),
                "payload_keys": sorted((payload or {}).keys()),
            }

        url = urlparse(endpoint)
        if url.scheme != "https" or url.hostname in {"localhost", "127.0.0.1", "169.254.169.254"}:
            return {"executed": False, "status": "BLOCKED", "error": "Live connector endpoints must use non-local HTTPS URLs."}

        with httpx.Client(timeout=8.0) as client:
            resp = client.post(endpoint, json=payload or {}, headers=parsed.get("headers") or {})
            return {
                "executed": resp.is_success,
                "mode": "live",
                "name": parsed["name"],
                "status_code": resp.status_code,
            }


ConnectorSDK = NoCodeConnectorSDK
connector_sdk = NoCodeConnectorSDK()
