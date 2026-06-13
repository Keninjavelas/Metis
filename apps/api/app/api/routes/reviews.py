"""Architecture Review Workflow API.

Implements the governance lifecycle:
  draft → submitted → in_review → approved/rejected → superseded/archived

States:
  - DRAFT: Just created, not yet submitted
  - SUBMITTED: Submitted for review, awaiting reviewer assignment
  - IN_REVIEW: Assigned to a reviewer, review in progress
  - APPROVED: Review passed
  - REJECTED: Review failed
  - CHANGES_REQUESTED: Reviewer requested changes
  - SUPERSEDED: Replaced by a newer review
  - ARCHIVED: Retired from active use
"""
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.entities import (
    ArchitectureReview,
    Organization,
    Project,
    ReviewComment,
    ReviewDecision,
    ReviewStatus,
    User,
    UserRole,
    WorkflowRun,
)
from app.schemas.api import (
    ArchitectureReviewCreate,
    ArchitectureReviewRead,
    ReviewAssign,
    ReviewCommentCreate,
    ReviewCommentRead,
    ReviewDecisionPayload,
    ReviewSubmit,
)
from app.services import audit, entitlements

router = APIRouter(prefix="/reviews", tags=["reviews"])


@router.get("", response_model=list[ArchitectureReviewRead])
def list_reviews(
    status_filter: str | None = None,
    project_id: str | None = None,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all architecture reviews for the caller's organization."""
    query = (
        select(ArchitectureReview)
        .options(selectinload(ArchitectureReview.comments))
        .where(ArchitectureReview.organization_id == current_user.organization_id)
    )
    if status_filter:
        try:
            rs = ReviewStatus(status_filter)
            query = query.where(ArchitectureReview.status == rs)
        except ValueError:
            pass
    if project_id:
        query = query.where(ArchitectureReview.project_id == project_id)
    query = query.order_by(ArchitectureReview.created_at.desc())
    reviews = db.scalars(query).all()
    return [ArchitectureReviewRead.model_validate(r) for r in reviews]


@router.get("/{review_id}", response_model=ArchitectureReviewRead)
def get_review(
    review_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    review = db.scalar(
        select(ArchitectureReview)
        .options(selectinload(ArchitectureReview.comments))
        .where(
            ArchitectureReview.id == review_id,
            ArchitectureReview.organization_id == current_user.organization_id,
        )
    )
    if not review:
        raise HTTPException(status_code=404, detail="Review not found.")
    return ArchitectureReviewRead.model_validate(review)


@router.post("", response_model=ArchitectureReviewRead, status_code=status.HTTP_201_CREATED)
def create_review(
    payload: ArchitectureReviewCreate,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new architecture review in DRAFT state.

    Only admins and architects can create reviews. The workflow run must
    belong to a project owned by the caller's organization.
    """
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(status_code=403, detail="Requires admin or architect role.")

    # Verify project + run ownership
    project = db.scalar(
        select(Project).where(
            Project.id == payload.project_id,
            Project.organization_id == current_user.organization_id,
        )
    )
    if not project:
        raise HTTPException(status_code=404, detail="Project not found.")

    run = db.scalar(
        select(WorkflowRun).where(
            WorkflowRun.id == payload.workflow_run_id,
            WorkflowRun.project_id == payload.project_id,
        )
    )
    if not run:
        raise HTTPException(status_code=404, detail="Workflow run not found.")

    # Enterprise-only check
    org = db.get(Organization, current_user.organization_id)
    entitlements.enforce(db, org=org, feature="governance")

    review = ArchitectureReview(
        organization_id=current_user.organization_id,
        workflow_run_id=payload.workflow_run_id,
        project_id=payload.project_id,
        status=ReviewStatus.DRAFT,
    )
    db.add(review)
    db.flush()
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.created",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
        metadata={"project_id": project.id, "workflow_run_id": run.id},
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


@router.post("/{review_id}/submit", response_model=ArchitectureReviewRead)
def submit_review(
    review_id: str,
    payload: ReviewSubmit,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit a DRAFT review for approval. Transitions to SUBMITTED or IN_REVIEW."""
    review = _get_org_review(db, review_id, current_user.organization_id)
    if review.status != ReviewStatus.DRAFT:
        raise HTTPException(status_code=400, detail="Only draft reviews can be submitted.")

    review.status = ReviewStatus.SUBMITTED
    review.submitted_by = current_user.id
    review.submitted_at = datetime.now(UTC)

    # Auto-assign reviewer if provided
    if payload.reviewer_id:
        reviewer = db.scalar(
            select(User).where(
                User.id == payload.reviewer_id,
                User.organization_id == current_user.organization_id,
            )
        )
        if reviewer:
            review.reviewer_id = reviewer.id
            review.assigned_at = datetime.now(UTC)
            review.status = ReviewStatus.IN_REVIEW

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.submitted",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
        metadata={"reviewer_id": payload.reviewer_id},
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


@router.post("/{review_id}/assign", response_model=ArchitectureReviewRead)
def assign_reviewer(
    review_id: str,
    payload: ReviewAssign,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Assign a reviewer to a SUBMITTED review. Admin only."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can assign reviewers.")

    review = _get_org_review(db, review_id, current_user.organization_id)
    if review.status not in {ReviewStatus.SUBMITTED, ReviewStatus.IN_REVIEW}:
        raise HTTPException(status_code=400, detail="Review is not in a state that allows assignment.")

    reviewer = db.scalar(
        select(User).where(
            User.id == payload.reviewer_id,
            User.organization_id == current_user.organization_id,
        )
    )
    if not reviewer:
        raise HTTPException(status_code=404, detail="Reviewer not found.")

    review.reviewer_id = reviewer.id
    review.assigned_at = datetime.now(UTC)
    review.status = ReviewStatus.IN_REVIEW

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.assigned",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
        metadata={"reviewer_id": reviewer.id},
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


from fastapi import BackgroundTasks

@router.post("/{review_id}/decide", response_model=ArchitectureReviewRead)
def decide_review(
    review_id: str,
    payload: ReviewDecisionPayload,
    request: Request,
    background_tasks: BackgroundTasks,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Make a decision on an IN_REVIEW review: approve, reject, or request changes."""
    review = _get_org_review(db, review_id, current_user.organization_id)

    if review.status != ReviewStatus.IN_REVIEW:
        raise HTTPException(status_code=400, detail="Review must be in_review to make a decision.")

    # Only assigned reviewer or admin can decide
    if current_user.id != review.reviewer_id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only the assigned reviewer or admin can decide.")

    decision = payload.decision
    now = datetime.now(UTC)

    # Add the decision comment
    comment = ReviewComment(
        review_id=review.id,
        author_id=current_user.id,
        decision=decision,
        body=payload.body,
    )
    db.add(comment)

    if decision == ReviewDecision.APPROVE:
        review.status = ReviewStatus.APPROVED
        review.decided_at = now
        review.decided_by = current_user.id
        review.decision_notes = payload.body
        
        # Trigger RAG Ingestion into Organizational Knowledge Base
        from app.services.knowledge import ingest_project_artifacts
        from fastapi import BackgroundTasks
        background_tasks.add_task(ingest_project_artifacts, db, current_user.organization_id, review.project_id)
        
    elif decision == ReviewDecision.REJECT:
        review.status = ReviewStatus.REJECTED
        review.decided_at = now
        review.decided_by = current_user.id
        review.decision_notes = payload.body
    elif decision == ReviewDecision.REQUEST_CHANGES:
        review.status = ReviewStatus.CHANGES_REQUESTED
        review.decision_notes = payload.body
    # COMMENT doesn't change status

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action=f"review.{decision.value}",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
        metadata={"decision": decision.value, "new_status": review.status.value},
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


@router.post("/{review_id}/resubmit", response_model=ArchitectureReviewRead)
def resubmit_review(
    review_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Resubmit a review after changes were requested. Transitions back to SUBMITTED."""
    review = _get_org_review(db, review_id, current_user.organization_id)
    if review.status != ReviewStatus.CHANGES_REQUESTED:
        raise HTTPException(status_code=400, detail="Only reviews with requested changes can be resubmitted.")

    review.status = ReviewStatus.SUBMITTED
    review.decided_at = None
    review.decided_by = None
    review.decision_notes = None

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.resubmitted",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


@router.post("/{review_id}/supersede", response_model=ArchitectureReviewRead)
def supersede_review(
    review_id: str,
    new_review_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a review as superseded by a newer review."""
    if current_user.role not in {UserRole.ADMIN, UserRole.ARCHITECT}:
        raise HTTPException(status_code=403, detail="Requires admin or architect role.")

    old_review = _get_org_review(db, review_id, current_user.organization_id)
    new_review = _get_org_review(db, new_review_id, current_user.organization_id)

    if old_review.project_id != new_review.project_id:
        raise HTTPException(status_code=400, detail="Reviews must be for the same project.")

    old_review.status = ReviewStatus.SUPERSEDED
    old_review.superseded_by = new_review.id
    new_review.supersedes = old_review.id

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.superseded",
        resource_type="architecture_review",
        resource_id=old_review.id,
        request=request,
        metadata={"superseded_by": new_review.id},
    )
    db.commit()
    db.refresh(old_review)
    return ArchitectureReviewRead.model_validate(old_review)


@router.post("/{review_id}/archive", response_model=ArchitectureReviewRead)
def archive_review(
    review_id: str,
    request: Request,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Archive a review. Admin only."""
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Only admins can archive reviews.")

    review = _get_org_review(db, review_id, current_user.organization_id)
    review.status = ReviewStatus.ARCHIVED

    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="review.archived",
        resource_type="architecture_review",
        resource_id=review.id,
        request=request,
    )
    db.commit()
    db.refresh(review)
    return ArchitectureReviewRead.model_validate(review)


@router.post("/{review_id}/comments", response_model=ReviewCommentRead, status_code=status.HTTP_201_CREATED)
def add_comment(
    review_id: str,
    payload: ReviewCommentCreate,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a comment to a review."""
    review = _get_org_review(db, review_id, current_user.organization_id)

    comment = ReviewComment(
        review_id=review.id,
        author_id=current_user.id,
        decision=payload.decision,
        body=payload.body,
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return ReviewCommentRead.model_validate(comment)


@router.get("/{review_id}/comments", response_model=list[ReviewCommentRead])
def list_comments(
    review_id: str,
    db=Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all comments on a review."""
    _get_org_review(db, review_id, current_user.organization_id)
    comments = db.scalars(
        select(ReviewComment)
        .where(ReviewComment.review_id == review_id)
        .order_by(ReviewComment.created_at.asc())
    ).all()
    return [ReviewCommentRead.model_validate(c) for c in comments]


def _get_org_review(db, review_id: str, org_id: str) -> ArchitectureReview:
    """Fetch a review and verify it belongs to the given organization."""
    review = db.scalar(
        select(ArchitectureReview)
        .options(selectinload(ArchitectureReview.comments))
        .where(
            ArchitectureReview.id == review_id,
            ArchitectureReview.organization_id == org_id,
        )
    )
    if not review:
        raise HTTPException(status_code=404, detail="Review not found.")
    return review
