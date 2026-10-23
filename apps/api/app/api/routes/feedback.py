
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.entities import User, UserFeedback, UserRole

router = APIRouter(prefix="/feedback", tags=["feedback"])

class FeedbackCreate(BaseModel):
    type: str
    description: str

class FeedbackResponse(BaseModel):
    id: str
    type: str
    description: str
    status: str

@router.post("", response_model=FeedbackResponse)
def submit_feedback(
    payload: FeedbackCreate,
    current_user: User | None = Depends(get_optional_current_user),
    db=Depends(get_db)
):
    feedback = UserFeedback(
        user_id=current_user.id if current_user else None,
        type=payload.type,
        description=payload.description
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return feedback

@router.get("", response_model=list[FeedbackResponse])
def list_feedback(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db)
):
    if current_user.role != UserRole.ADMIN:
        return []

    results = db.scalars(
        select(UserFeedback)
        .join(User, UserFeedback.user_id == User.id)
        .where(User.organization_id == current_user.organization_id)
        .order_by(UserFeedback.created_at.desc())
    ).all()
    return results
