import hashlib
import math
import re
from typing import Any

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import KnowledgeChunk, WorkflowRun
from app.services.vector_cache import vector_cache

EMBEDDING_DIM = 1536


def _l2_normalize(vector: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in vector))
    if norm > 0.0:
        return [x / norm for x in vector]
    # Guarantee a valid unit vector even for empty inputs
    unit = [0.0] * len(vector)
    if unit:
        unit[0] = 1.0
    return unit


def _feature_hash_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """Deterministic L2-normalized signed feature-hashing embedding in R^1536."""
    vector = [0.0] * dim
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    if not tokens:
        vector[0] = 1.0
        return vector

    features: list[tuple[str, float]] = []
    for token in tokens:
        features.append((f"w:{token}", 2.0))
        if len(token) >= 3:
            for idx in range(len(token) - 2):
                features.append((f"c3:{token[idx:idx + 3]}", 0.75))
    for idx in range(len(tokens) - 1):
        features.append((f"b2:{tokens[idx]}_{tokens[idx + 1]}", 1.5))

    for feat, weight in features:
        digest = hashlib.sha256(feat.encode("utf-8")).digest()
        bucket = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vector[bucket] += sign * weight

    return _l2_normalize(vector)


def _fit_embedding_dim(raw: list[float], dim: int = EMBEDDING_DIM) -> list[float]:
    if len(raw) == dim:
        return _l2_normalize([float(x) for x in raw])
    if len(raw) > dim:
        return _l2_normalize([float(x) for x in raw[:dim]])
    padded = [float(x) for x in raw] + [0.0] * (dim - len(raw))
    return _l2_normalize(padded)


def embed_text(text: str) -> list[float]:
    """Generate 1536-dim L2-normalized embeddings backed by VectorCache (OpenAI, Gemini, or SHA-256 feature hashing)."""
    cached = vector_cache.get_embedding(text)
    if cached is not None:
        return cached

    result: list[float] | None = None
    if settings.llm_provider == "openai" and settings.openai_api_key:
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.post(
                    "https://api.openai.com/v1/embeddings",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={"input": text, "model": "text-embedding-3-small"},
                )
                res.raise_for_status()
                result = _fit_embedding_dim(res.json()["data"][0]["embedding"])
        except Exception:
            pass

    if result is None and settings.llm_provider == "gemini" and settings.gemini_api_key:
        try:
            with httpx.Client(timeout=10.0) as client:
                res = client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key={settings.gemini_api_key}",
                    json={"content": {"parts": [{"text": text}]}},
                )
                res.raise_for_status()
                values = (res.json().get("embedding") or {}).get("values") or []
                if values:
                    result = _fit_embedding_dim(values)
        except Exception:
            pass

    if result is None:
        result = _feature_hash_embedding(text)
    vector_cache.set_embedding(text, result)
    return result


def cosine_similarity(v1: list[float], v2: list[float]) -> float:
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0
    dot_product = sum(a * b for a, b in zip(v1, v2))
    norm_a = math.sqrt(sum(a * a for a in v1))
    norm_b = math.sqrt(sum(b * b for b in v2))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot_product / (norm_a * norm_b)


def ingest_project_artifacts(db: Session, organization_id: str, project_id: str):
    """
    Extracts architecture decisions, threats, and services from a project's latest workflow run
    and chunks them into the KnowledgeBase for RAG.
    """
    # 1. Clear existing chunks for this project to prevent duplicates on re-ingest
    db.query(KnowledgeChunk).filter(KnowledgeChunk.project_id == project_id).delete()
    
    # 2. Get latest workflow run
    run = db.scalar(
        select(WorkflowRun)
        .where(WorkflowRun.project_id == project_id)
        .order_by(WorkflowRun.started_at.desc())
        .limit(1)
    )
    
    if not run:
        return
        
    chunks_to_insert = []
    
    # Extract agent outputs
    outputs = {output.agent_name: output.json_output for output in run.agent_outputs}
    
    # Process Architecture
    arch_data = outputs.get("architecture", {})
    if arch_data:
        services = arch_data.get("services", [])
        for svc in services:
            content = f"Service: {svc.get('name')}\nResponsibility: {svc.get('responsibility')}"
            chunks_to_insert.append({
                "resource_type": "architecture",
                "content": content
            })
            
    # Process Risks
    risk_data = outputs.get("risks", {})
    if risk_data:
        risks = risk_data.get("risks", [])
        for r in risks:
            content = f"Risk: {r.get('title')}\nCategory: {r.get('category')}\nSeverity: {r.get('severity')}\nMitigation: {r.get('mitigation')}"
            chunks_to_insert.append({
                "resource_type": "risk",
                "content": content
            })

    # Embed and insert
    for item in chunks_to_insert:
        emb = embed_text(item["content"])
        chunk = KnowledgeChunk(
            organization_id=organization_id,
            project_id=project_id,
            resource_type=item["resource_type"],
            content=item["content"],
            embedding=emb
        )
        db.add(chunk)
        
    db.commit()


def search_knowledge(db: Session, organization_id: str, query: str, top_k: int = 5) -> list[dict[str, Any]]:
    """Hybrid semantic (cosine) + lexical (BM25-style keyword overlap) search across org chunks."""
    query_emb = embed_text(query)
    query_tokens = set(re.findall(r"[a-z0-9]+", (query or "").lower()))

    chunks = db.scalars(
        select(KnowledgeChunk).where(KnowledgeChunk.organization_id == organization_id)
    ).all()

    scored_chunks = []
    for c in chunks:
        if not c.embedding:
            continue
        sem_score = cosine_similarity(query_emb, c.embedding)
        doc_tokens = set(re.findall(r"[a-z0-9]+", (c.content or "").lower()))
        lexical_score = (len(query_tokens & doc_tokens) / max(len(query_tokens), 1)) if query_tokens else 0.0
        hybrid_score = round((0.7 * sem_score) + (0.3 * lexical_score), 6)
        scored_chunks.append((hybrid_score, sem_score, lexical_score, c))

    scored_chunks.sort(key=lambda x: x[0], reverse=True)

    return [
        {
            "id": chunk.id,
            "project_id": chunk.project_id,
            "resource_type": chunk.resource_type,
            "content": chunk.content,
            "similarity": hybrid_score,
            "semantic_score": round(sem_score, 6),
            "lexical_score": round(lexical_score, 6),
        }
        for hybrid_score, sem_score, lexical_score, chunk in scored_chunks[:top_k]
    ]
