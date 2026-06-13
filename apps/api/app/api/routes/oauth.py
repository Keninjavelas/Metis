from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
import httpx
import urllib.parse
from sqlalchemy import select

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import User, UserRole, Identity, Organization
from app.services.auth import create_access_token
from app.schemas.api import TokenResponse, UserRead

router = APIRouter(prefix="/auth/oauth", tags=["oauth"])

@router.get("/google/login")
def google_login():
    if not settings.google_client_id:
        raise HTTPException(status_code=500, detail="Google OAuth is not configured")
    
    redirect_uri = f"{settings.frontend_url}/api/auth/callback/google" # Using frontend URL as redirect URI to handle it there and send code to backend, or handle completely in backend. Let's do backend callback.
    redirect_uri = f"{settings.frontend_url.replace('3000', '8000')}/api/v1/auth/oauth/google/callback"
    
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "consent"
    }
    url = f"https://accounts.google.com/o/oauth2/v2/auth?{urllib.parse.urlencode(params)}"
    return RedirectResponse(url)

@router.get("/google/callback")
async def google_callback(code: str, request: Request, db = Depends(get_db)):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=500, detail="Google OAuth is not configured")
        
    redirect_uri = f"{settings.frontend_url.replace('3000', '8000')}/api/v1/auth/oauth/google/callback"
    
    # 1. Exchange code for token
    async with httpx.AsyncClient() as client:
        token_response = await client.post(
            "https://oauth2.googleapis.com/token",
            data={
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "code": code,
                "grant_type": "authorization_code",
                "redirect_uri": redirect_uri
            }
        )
        if token_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange Google code")
            
        token_data = token_response.json()
        access_token = token_data.get("access_token")
        
        # 2. Get User Info
        user_response = await client.get(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {access_token}"}
        )
        if user_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to fetch Google profile")
            
        profile = user_response.json()
        
    email = profile.get("email")
    email_verified = profile.get("email_verified", False)
    provider_user_id = profile.get("sub")
    name = profile.get("name", email.split('@')[0])
    
    if not email or not email_verified:
        raise HTTPException(status_code=400, detail="Google account must have a verified email")
        
    return _handle_oauth_login(db, "google", provider_user_id, email, name, request)


@router.get("/github/login")
def github_login():
    if not settings.github_client_id:
        raise HTTPException(status_code=500, detail="GitHub OAuth is not configured")
    
    redirect_uri = f"{settings.frontend_url.replace('3000', '8000')}/api/v1/auth/oauth/github/callback"
    
    params = {
        "client_id": settings.github_client_id,
        "redirect_uri": redirect_uri,
        "scope": "user:email",
    }
    url = f"https://github.com/login/oauth/authorize?{urllib.parse.urlencode(params)}"
    return RedirectResponse(url)


@router.get("/github/callback")
async def github_callback(code: str, request: Request, db = Depends(get_db)):
    if not settings.github_client_id or not settings.github_client_secret:
        raise HTTPException(status_code=500, detail="GitHub OAuth is not configured")
        
    redirect_uri = f"{settings.frontend_url.replace('3000', '8000')}/api/v1/auth/oauth/github/callback"
    
    async with httpx.AsyncClient() as client:
        # 1. Exchange code
        token_response = await client.post(
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data={
                "client_id": settings.github_client_id,
                "client_secret": settings.github_client_secret,
                "code": code,
                "redirect_uri": redirect_uri
            }
        )
        if token_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange GitHub code")
            
        token_data = token_response.json()
        access_token = token_data.get("access_token")
        
        # 2. Get User Profile
        user_response = await client.get(
            "https://api.github.com/user",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        profile = user_response.json()
        provider_user_id = str(profile.get("id"))
        name = profile.get("name") or profile.get("login")
        
        # 3. Get User Email (GitHub hides email in main profile often)
        email_response = await client.get(
            "https://api.github.com/user/emails",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        emails = email_response.json()
        
    primary_email = None
    for em in emails:
        if em.get("primary") and em.get("verified"):
            primary_email = em.get("email")
            break
            
    if not primary_email:
        # Fallback to any verified email
        for em in emails:
            if em.get("verified"):
                primary_email = em.get("email")
                break
                
    if not primary_email:
        raise HTTPException(status_code=400, detail="GitHub account must have a verified email")
        
    return _handle_oauth_login(db, "github", provider_user_id, primary_email, name, request)


def _handle_oauth_login(db, provider: str, provider_user_id: str, email: str, name: str, request: Request):
    # 1. Check if identity exists
    identity = db.scalar(
        select(Identity).where(
            Identity.provider == provider, 
            Identity.provider_user_id == provider_user_id
        )
    )
    
    if identity:
        user = identity.user
    else:
        # 2. Account Linking: Check if user exists with this email
        user = db.scalar(select(User).where(User.email == email))
        
        if not user:
            # 3. Create new user + default org
            org = Organization(name=f"{name}'s Organization")
            db.add(org)
            db.flush()
            
            user = User(
                email=email,
                full_name=name,
                role=UserRole.ADMIN,
                organization_id=org.id,
                email_verified=True,
                is_active=True
            )
            db.add(user)
            db.flush()
            
        # Create identity mapping
        identity = Identity(
            user_id=user.id,
            provider=provider,
            provider_user_id=provider_user_id
        )
        db.add(identity)
        db.commit()
        db.refresh(user)

    # 4. Generate JWT
    access_token = create_access_token(user=user)
    
    # 5. Redirect back to frontend with token
    # In a real app, you'd use a short-lived auth code or secure HTTP-only cookie.
    # For MVP, passing token via hash fragment.
    redirect_url = f"{settings.frontend_url}/login/callback#token={access_token}"
    return RedirectResponse(redirect_url)
