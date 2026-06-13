from sqlalchemy.orm import Session
from sqlalchemy import select
from typing import List, Dict, Any
import math

from app.models.entities import KnowledgeChunk, Project, WorkflowRun
from app.services.encryption import decrypt
from app.core.config import settings
import httpx

def embed_text(text: str) -> List[float]:
    """
    Generate embeddings for text.
    Uses OpenAI if configured, otherwise falls back to a deterministic dummy embedding.
    """
    if settings.llm_provider == "openai" and settings.openai_api_key:
        try:
            with httpx.Client() as client:
                res = client.post(
                    "https://api.openai.com/v1/embeddings",
                    headers={"Authorization": f"Bearer {settings.openai_api_key}"},
                    json={"input": text, "model": "text-embedding-3-small"}
                )
                res.raise_for_status()
                return res.json()["data"][0]["embedding"]
        except Exception as e:
            print(f"Embedding error: {e}")
            pass
    
    # Deterministic dummy embedding for local dev/testing
    # We use character frequency to give it *some* variation so search isn't completely random
    embedding = [0.0] * 1536
    for i, char in enumerate(text[:1536]):
        embedding[i % 1536] += ord(char) / 1000.0
    
    # Normalize
    norm = math.sqrt(sum(x * x for x in embedding))
    if norm > 0:
        embedding = [x / norm for x in embedding]
    return embedding


def cosine_similarity(v1: List[float], v2: List[float]) -> float:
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


def search_knowledge(db: Session, organization_id: str, query: str, top_k: int = 5) -> List[Dict[str, Any]]:
    """
    Performs semantic search across the organization's knowledge chunks.
    Simulates pgvector locally using in-memory cosine similarity.
    """
    query_emb = embed_text(query)
    
    # Fetch all chunks for the org (acceptable for MVP, pgvector would do this in DB)
    chunks = db.scalars(
        select(KnowledgeChunk).where(KnowledgeChunk.organization_id == organization_id)
    ).all()
    
    scored_chunks = []
    for c in chunks:
        if c.embedding:
            score = cosine_similarity(query_emb, c.embedding)
            scored_chunks.append((score, c))
            
    # Sort by score descending
    scored_chunks.sort(key=lambda x: x[0], reverse=True)
    
    results = []
    for score, chunk in scored_chunks[:top_k]:
        results.append({
            "id": chunk.id,
            "project_id": chunk.project_id,
            "resource_type": chunk.resource_type,
            "content": chunk.content,
            "similarity": score
        })
        
    return results
