"""
Semantic Vector Cache (Batch 1 - Feature 2)

Stores text embeddings and cached architectural outputs with optional Redis backing
and bounded in-memory LRU fallback.
"""

from __future__ import annotations

import hashlib
import json
from collections import OrderedDict
from typing import Any

from app.core.config import settings


class SemanticVectorCache:
    """In-memory LRU + optional Redis semantic & embedding cache."""

    def __init__(self, similarity_threshold: float = 0.95, max_items: int = 512):
        self.cache: OrderedDict[str, dict[str, Any]] = OrderedDict()
        self.embedding_cache: OrderedDict[str, list[float]] = OrderedDict()
        self.similarity_threshold = similarity_threshold
        self.max_items = max_items
        self._redis = None
        try:
            if settings.redis_url and settings.app_env != "test":
                import redis

                client = redis.Redis.from_url(settings.redis_url, socket_timeout=0.5)
                client.ping()
                self._redis = client
        except Exception:
            self._redis = None

    @staticmethod
    def _compute_hash(brief: str) -> str:
        clean_text = (brief or "").strip().lower()
        return hashlib.sha256(clean_text.encode("utf-8")).hexdigest()

    def get_embedding(self, text: str) -> list[float] | None:
        key = self._compute_hash(text)
        if key in self.embedding_cache:
            self.embedding_cache.move_to_end(key)
            return list(self.embedding_cache[key])
        if self._redis is not None:
            try:
                raw = self._redis.get(f"metis:emb:{key}")
                if raw:
                    vec = json.loads(raw)
                    self.set_embedding(text, vec, persist_redis=False)
                    return vec
            except Exception:
                pass
        return None

    def set_embedding(self, text: str, embedding: list[float], *, persist_redis: bool = True) -> None:
        key = self._compute_hash(text)
        self.embedding_cache[key] = list(embedding)
        self.embedding_cache.move_to_end(key)
        while len(self.embedding_cache) > self.max_items:
            self.embedding_cache.popitem(last=False)
        if persist_redis and self._redis is not None:
            try:
                self._redis.setex(f"metis:emb:{key}", 3600, json.dumps(embedding))
            except Exception:
                pass

    def get_cached_response(self, brief: str) -> dict[str, Any] | None:
        brief_hash = self._compute_hash(brief)
        if brief_hash in self.cache:
            self.cache.move_to_end(brief_hash)
            return self.cache[brief_hash]
        if self._redis is not None:
            try:
                raw = self._redis.get(f"metis:vec:{brief_hash}")
                if raw:
                    return json.loads(raw)
            except Exception:
                pass
        return None

    def set_cached_response(self, brief: str, payload: dict[str, Any]) -> None:
        brief_hash = self._compute_hash(brief)
        self.cache[brief_hash] = payload
        self.cache.move_to_end(brief_hash)
        while len(self.cache) > self.max_items:
            self.cache.popitem(last=False)
        if self._redis is not None:
            try:
                self._redis.setex(f"metis:vec:{brief_hash}", 3600, json.dumps(payload, default=str))
            except Exception:
                pass


VectorCache = SemanticVectorCache
vector_cache = SemanticVectorCache()
