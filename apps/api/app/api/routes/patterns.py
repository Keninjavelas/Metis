"""Architecture Pattern Library API.

Provides CRUD for reusable reference architectures, golden templates,
compliance patterns, security patterns, and deployment patterns.
"""
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import ArchitecturePattern, User, UserRole
from app.schemas.api import ArchitecturePatternCreate, ArchitecturePatternRead
from app.services import audit

router = APIRouter(prefix="/patterns", tags=["patterns"])


@router.get("", response_model=list[ArchitecturePatternRead])
def list_patterns(
    category: str | None = None,
    tag: str | None = None,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all architecture patterns for the caller's organization."""
    query = (
        select(ArchitecturePattern)
        .where(ArchitecturePattern.organization_id == current_user.organization_id)
    )
    if category:
        query = query.where(ArchitecturePattern.category == category)
    if tag:
        query = query.where(ArchitecturePattern.tags.contains([tag]))
    query = query.order_by(ArchitecturePattern.created_at.desc())
    patterns = db.scalars(query).all()
    return [ArchitecturePatternRead.model_validate(p) for p in patterns]


@router.get("/{pattern_id}", response_model=ArchitecturePatternRead)
def get_pattern(
    pattern_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    pattern = db.scalar(
        select(ArchitecturePattern).where(
            ArchitecturePattern.id == pattern_id,
            ArchitecturePattern.organization_id == current_user.organization_id,
        )
    )
    if not pattern:
        raise HTTPException(status_code=404, detail="Pattern not found.")
    return ArchitecturePatternRead.model_validate(pattern)


@router.post("", response_model=ArchitecturePatternRead, status_code=status.HTTP_201_CREATED)
def create_pattern(
    payload: ArchitecturePatternCreate,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new architecture pattern. Admins/architects only."""
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(status_code=403, detail="Requires admin or architect role.")

    pattern = ArchitecturePattern(
        organization_id=current_user.organization_id,
        name=payload.name,
        description=payload.description,
        category=payload.category,
        tags=payload.tags,
        pattern_data=payload.pattern_data,
        created_by=current_user.id,
    )
    db.add(pattern)
    db.flush()
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="pattern.created",
        resource_type="architecture_pattern",
        resource_id=pattern.id,
        request=request,
        metadata={"name": pattern.name, "category": pattern.category},
    )
    db.commit()
    db.refresh(pattern)
    return ArchitecturePatternRead.model_validate(pattern)


@router.patch("/{pattern_id}/approve", response_model=ArchitecturePatternRead)
def approve_pattern(
    pattern_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Approve a pattern. Admin/architect only."""
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(status_code=403, detail="Requires admin or architect role.")

    pattern = db.scalar(
        select(ArchitecturePattern).where(
            ArchitecturePattern.id == pattern_id,
            ArchitecturePattern.organization_id == current_user.organization_id,
        )
    )
    if not pattern:
        raise HTTPException(status_code=404, detail="Pattern not found.")

    pattern.is_approved = True
    pattern.approved_by = current_user.id
    pattern.approved_at = datetime.now(UTC)

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="pattern.approved",
        resource_type="architecture_pattern",
        resource_id=pattern.id,
        request=request,
    )
    db.commit()
    db.refresh(pattern)
    return ArchitecturePatternRead.model_validate(pattern)


@router.delete("/{pattern_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_pattern(
    pattern_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a pattern. Admin only."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can delete patterns.")

    pattern = db.scalar(
        select(ArchitecturePattern).where(
            ArchitecturePattern.id == pattern_id,
            ArchitecturePattern.organization_id == current_user.organization_id,
        )
    )
    if not pattern:
        raise HTTPException(status_code=404, detail="Pattern not found.")

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="pattern.deleted",
        resource_type="architecture_pattern",
        resource_id=pattern.id,
        request=request,
    )
    db.delete(pattern)
    db.commit()
