from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from typing import List, Any, Dict

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import User
from app.services import audit
from app.services.knowledge import search_knowledge

router = APIRouter(prefix="/search", tags=["search"])

class SearchRequest(BaseModel):
    query: str
    top_k: int = 5

class SearchResult(BaseModel):
    id: str
    project_id: str
    resource_type: str
    content: str
    similarity: float

class SearchResponse(BaseModel):
    results: List[SearchResult]

@router.post("/knowledge", response_model=SearchResponse)
def search_org_knowledge(
    payload: SearchRequest,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Semantic search across the organization's approved architecture decisions."""
    
    results = search_knowledge(
        db=db, 
        organization_id=current_user.organization_id, 
        query=payload.query, 
        top_k=payload.top_k
    )
    
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="search.knowledge",
        resource_type="organization",
        resource_id=current_user.organization_id,
        request=request,
        metadata={"query": payload.query}
    )
    db.commit()
    
    return SearchResponse(results=results)
