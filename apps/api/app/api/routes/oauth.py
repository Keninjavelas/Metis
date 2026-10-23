import secrets
import urllib.parse

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select

from app.core.config import settings
from app.db.session import get_db
from app.models.entities import Identity, Organization, User, UserRole
from app.services.auth import issue_session_token

router = APIRouter(prefix="/auth/oauth", tags=["oauth"])

_OAUTH_STATE_COOKIE = "metis_oauth_state"
_OAUTH_STATE_PATH = "/auth/oauth"
_OAUTH_STATE_TTL_SECONDS = 600


def _state_cookie_secure() -> bool:
    return settings.app_env == "production" or settings.backend_url.startswith("https://")


def _redirect_with_state(url: str, provider: str) -> RedirectResponse:
    state = secrets.token_urlsafe(32)
    separator = "&" if "?" in url else "?"
    response = RedirectResponse(f"{url}{separator}state={urllib.parse.quote(state)}")
    response.set_cookie(
        key=_OAUTH_STATE_COOKIE,
        value=f"{provider}:{state}",
        max_age=_OAUTH_STATE_TTL_SECONDS,
        httponly=True,
        samesite="lax",
        secure=_state_cookie_secure(),
        path=_OAUTH_STATE_PATH,
    )
    return response


def _validate_state(request: Request, provider: str, state: str | None) -> None:
    stored = request.cookies.get(_OAUTH_STATE_COOKIE)
    expected = f"{provider}:{state}" if state else ""
    if not stored or not expected or not secrets.compare_digest(stored, expected):
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state. Please try again.")


@router.get("/google/login")
def google_login():
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google OAuth is not configured")

    redirect_uri = f"{settings.backend_url}/auth/oauth/google/callback"

    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "access_type": "offline",
        "prompt": "consent"
    }
    url = f"https://accounts.google.com/o/oauth2/v2/auth?{urllib.parse.urlencode(params)}"
    return _redirect_with_state(url, "google")

@router.get("/google/callback")
async def google_callback(
    code: str,
    request: Request,
    state: str | None = None,
    db=Depends(get_db),
):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google OAuth is not configured")
    _validate_state(request, "google", state)
        
    redirect_uri = f"{settings.backend_url}/auth/oauth/google/callback"
    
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
        if not access_token:
            raise HTTPException(status_code=400, detail="Google did not return an access token")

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
        raise HTTPException(status_code=503, detail="GitHub OAuth is not configured")

    redirect_uri = f"{settings.backend_url}/auth/oauth/github/callback"

    params = {
        "client_id": settings.github_client_id,
        "redirect_uri": redirect_uri,
        "scope": "user:email",
    }
    url = f"https://github.com/login/oauth/authorize?{urllib.parse.urlencode(params)}"
    return _redirect_with_state(url, "github")


@router.get("/github/callback")
async def github_callback(
    code: str,
    request: Request,
    state: str | None = None,
    db=Depends(get_db),
):
    if not settings.github_client_id or not settings.github_client_secret:
        raise HTTPException(status_code=503, detail="GitHub OAuth is not configured")
    _validate_state(request, "github", state)
        
    redirect_uri = f"{settings.backend_url}/auth/oauth/github/callback"
    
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
        if not access_token:
            raise HTTPException(status_code=400, detail="GitHub did not return an access token")

        # 2. Get User Profile
        user_response = await client.get(
            "https://api.github.com/user",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        if user_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to fetch GitHub profile")
        profile = user_response.json()
        provider_user_id = str(profile.get("id"))
        if not profile.get("id"):
            raise HTTPException(status_code=400, detail="GitHub did not return an account id")
        name = profile.get("name") or profile.get("login")

        # 3. Get User Email (GitHub hides email in main profile often)
        email_response = await client.get(
            "https://api.github.com/user/emails",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github.v3+json"
            }
        )
        if email_response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to fetch GitHub email addresses")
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

    return _handle_oauth_login(
        db, "github", provider_user_id, primary_email, name or primary_email.split("@")[0], request
    )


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

        if user and not user.is_active:
            raise HTTPException(status_code=403, detail="This account is disabled.")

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

    # 4. Generate JWT backed by a server-side session
    client = request.client
    access_token = issue_session_token(
        db,
        user=user,
        ip_address=client.host if client else None,
        user_agent=request.headers.get("user-agent"),
    )
    
    # 5. Redirect back to frontend with token
    # In a real app, you'd use a short-lived auth code or secure HTTP-only cookie.
    # For MVP, passing token via hash fragment.
    redirect_url = f"{settings.frontend_url}/login/callback#token={access_token}"
    response = RedirectResponse(redirect_url)
    response.delete_cookie(_OAUTH_STATE_COOKIE, path=_OAUTH_STATE_PATH)
    return response
