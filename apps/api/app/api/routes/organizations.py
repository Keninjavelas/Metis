from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.db.session import get_db
from app.models.entities import Organization, User, UserRole, SubscriptionTier
from app.schemas.api import OrganizationRead, UserRead
from pydantic import BaseModel, Field

router = APIRouter(prefix="/organizations", tags=["organizations"])

class OrganizationCreate(BaseModel):
    name: str
    subscription_tier: SubscriptionTier = SubscriptionTier.STARTER

class UserCreate(BaseModel):
    email: str
    full_name: str
    role: UserRole = UserRole.VIEWER
    password: str | None = None


async def get_current_user(db=Depends(get_db)) -> User:
    # MVP/Local-first: Return the first admin or create one
    user = db.scalar(select(User).where(User.role == UserRole.ADMIN))
    if not user:
        org = db.scalar(select(Organization))
        if not org:
            org = Organization(name="Default Organization")
            db.add(org)
            db.commit()
            db.refresh(org)
        user = User(
            email="admin@metis.local",
            full_name="System Admin",
            role=UserRole.ADMIN,
            organization_id=org.id
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return user


def require_role(allowed_roles: list[UserRole]):
    def role_checker(user: User = Depends(get_current_user)):
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not enough permissions"
            )
        return user
    return role_checker

@router.get("", response_model=list[OrganizationRead])
def list_organizations(db=Depends(get_db)) -> list[OrganizationRead]:
    orgs = db.scalars(
        select(Organization)
        .options(selectinload(Organization.users))
    ).all()
    return [OrganizationRead.model_validate(org) for org in orgs]

@router.post("", response_model=OrganizationRead, status_code=status.HTTP_201_CREATED)
def create_organization(org_in: OrganizationCreate, db=Depends(get_db), current_user=Depends(require_role([UserRole.ADMIN]))) -> OrganizationRead:
    org = Organization(
        name=org_in.name,
        subscription_tier=org_in.subscription_tier
    )
    db.add(org)
    db.commit()
    db.refresh(org)
    return OrganizationRead.model_validate(org)

@router.get("/{org_id}", response_model=OrganizationRead)
def get_organization(org_id: str, db=Depends(get_db), current_user=Depends(require_role([UserRole.ADMIN, UserRole.ARCHITECT, UserRole.REVIEWER, UserRole.VIEWER]))) -> OrganizationRead:
    org = db.scalar(
        select(Organization)
        .options(selectinload(Organization.users))
        .where(Organization.id == org_id)
    )
    if not org:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")
    return OrganizationRead.model_validate(org)

@router.post("/{org_id}/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
def add_user_to_org(org_id: str, user_in: UserCreate, db=Depends(get_db)) -> UserRead:
    # Check if org exists
    org = db.get(Organization, org_id)
    if not org:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Organization not found.")
    
    # Check if email taken
    existing_user = db.scalar(select(User).where(User.email == user_in.email))
    if existing_user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered.")

    user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        role=user_in.role,
        organization_id=org_id,
        hashed_password=user_in.password # In production, hash this!
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserRead.model_validate(user)
