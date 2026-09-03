"""Simple structured logging helper used by Guardian and related services.

Logs JSON payloads (message + metadata) to the module logger. This is
intentionally lightweight; can be replaced with a proper JSON log formatter
and integration with system logging/observability.
"""
from __future__ import annotations

import json
import logging
from typing import Any

logger = logging.getLogger("metis.structured")


def log(level: str, message: str, **metadata: Any) -> None:
    payload = {"message": message}
    payload.update(metadata)
    try:
        line = json.dumps(payload, default=str)
    except Exception:
        line = json.dumps({"message": message, "meta_error": "serializing metadata failed"})
    if level == "info":
        logger.info(line)
    elif level == "warning":
        logger.warning(line)
    elif level == "error":
        logger.error(line)
    else:
        logger.debug(line)


__all__ = ["log"]
