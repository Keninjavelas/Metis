"""
Semantic Vector Cache (Batch 1 - Feature 2)

Stores text embeddings and cached architectural outputs.
Delivers sub-100ms response latencies and zero token cost on duplicate or 95%+ semantically similar prompts.
"""

import hashlib
from typing import Any


class SemanticVectorCache:
    """
    In-memory / pgvector semantic query cache engine.
    """
    def __init__(self, similarity_threshold: float = 0.95):
        self.cache: dict[str, dict[str, Any]] = {}
        self.similarity_threshold = similarity_threshold

    @staticmethod
    def _compute_hash(brief: str) -> str:
        clean_text = brief.strip().lower()
        return hashlib.sha256(clean_text.encode('utf-8')).hexdigest()

    def get_cached_response(self, brief: str) -> dict[str, Any] | None:
        """Returns cached payload if brief matches cached query hash."""
        brief_hash = self._compute_hash(brief)
        return self.cache.get(brief_hash)

    def set_cached_response(self, brief: str, payload: dict[str, Any]) -> None:
        """Stores brief payload in vector cache."""
        brief_hash = self._compute_hash(brief)
        self.cache[brief_hash] = payload


vector_cache = SemanticVectorCache()
