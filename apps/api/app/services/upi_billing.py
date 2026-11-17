"""Direct Single-QR UPI checkout and UTR verification workflow.

Security invariants:
- `settings.upi_vpa` is read exclusively server-side from environment variables.
  It is never stored in database audit logs, never shipped in public bundles,
  and never returned on unauthenticated endpoints.
- Submitting a UTR records a `pending` AuditEvent and never escalates an
  organization's subscription tier until a Platform Admin approves it.
"""
from __future__ import annotations

import base64
import io
import re
from urllib.parse import quote
from uuid import uuid4

import qrcode
import qrcode.image.svg
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import AuditEvent, Organization, SubscriptionTier, User
from app.services import audit

_VPA_RE = re.compile(r"^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$")
_UTR_RE = re.compile(r"^[A-Za-z0-9]{10,22}$")


def amount_inr_for_tier(tier: str) -> int:
    normalized = tier.lower().strip()
    if normalized == "pro":
        return int(settings.upi_pro_amount_inr)
    if normalized == "team":
        return int(settings.upi_team_amount_inr)
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="UPI checkout supports only 'pro' and 'team' tiers.",
    )


def mask_vpa(vpa: str) -> str:
    if "@" not in vpa:
        return "***"
    handle, domain = vpa.split("@", 1)
    visible = handle[:2] if len(handle) > 2 else handle[:1]
    return f"{visible}***@{domain}"


def is_upi_configured() -> bool:
    vpa = (settings.upi_vpa or "").strip()
    return bool(vpa and _VPA_RE.match(vpa))


def render_qr_svg_data_url(payload: str) -> str:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buf = io.BytesIO()
    img.save(buf)
    encoded = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/svg+xml;base64,{encoded}"


def build_upi_session(tier: str, current_user: User) -> dict:
    normalized = tier.lower().strip()
    amount_inr = amount_inr_for_tier(normalized)
    vpa = (settings.upi_vpa or "").strip()
    if not vpa or not _VPA_RE.match(vpa):
        if settings.app_env == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Direct UPI payments are not configured on this deployment.",
            )
        return {
            "mode": "sandbox",
            "configured": False,
            "tier": normalized,
            "currency": "INR",
            "amount_inr": amount_inr,
            "checkout_url": f"/settings/billing?sandbox_checkout={normalized}",
            "embed": False,
        }

    merchant_name = (settings.upi_merchant_name or "Metis").strip()[:48]
    org_short = (current_user.organization_id or "ORG")[:6].upper()
    tx_ref = f"METIS{normalized.upper()[:3]}{uuid4().hex[:10].upper()}"
    note = f"Metis {normalized.title()} {org_short}"
    upi_uri = (
        f"upi://pay?pa={quote(vpa, safe='@._-')}"
        f"&pn={quote(merchant_name)}"
        f"&tr={quote(tx_ref)}"
        f"&tn={quote(note)}"
        f"&am={amount_inr}.00&cu=INR"
    )
    return {
        "mode": "upi",
        "configured": True,
        "tier": normalized,
        "currency": "INR",
        "amount_inr": amount_inr,
        "merchant_name": merchant_name,
        "payee_masked": mask_vpa(vpa),
        "tx_ref": tx_ref,
        "upi_intent_url": upi_uri,
        "qr_data_url": render_qr_svg_data_url(upi_uri),
        "checkout_url": f"/settings/billing?upi_checkout={normalized}",
        "embed": False,
    }


def submit_utr_payment(
    db: Session,
    *,
    current_user: User,
    tier: str,
    utr: str,
    tx_ref: str | None = None,
) -> dict:
    normalized_tier = tier.lower().strip()
    amount_inr = amount_inr_for_tier(normalized_tier)
    clean_utr = (utr or "").strip().upper()
    if not _UTR_RE.match(clean_utr):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid UTR reference. Enter 10-22 alphanumeric characters from your UPI app.",
        )

    existing_events = db.scalars(
        select(AuditEvent).where(AuditEvent.action == "upi_payment.submitted")
    ).all()
    for ev in existing_events:
        meta = ev.metadata_json or {}
        if str(meta.get("utr", "")).upper() == clean_utr:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This UTR reference has already been submitted.",
            )

    request_id = str(uuid4())
    clean_tx_ref = (tx_ref or "").strip()[:64] or None
    audit.record(
        db,
        organization_id=current_user.organization_id,
        actor=current_user,
        action="upi_payment.submitted",
        resource_type="organization",
        resource_id=current_user.organization_id,
        metadata={
            "request_id": request_id,
            "tier": normalized_tier,
            "amount_inr": amount_inr,
            "utr": clean_utr,
            "tx_ref": clean_tx_ref,
            "status": "pending",
            "submitted_by_email": current_user.email,
        },
    )
    db.commit()
    return {
        "request_id": request_id,
        "status": "pending",
        "tier": normalized_tier,
        "amount_inr": amount_inr,
        "utr": clean_utr,
        "tx_ref": clean_tx_ref,
    }


def list_upi_requests(
    db: Session,
    *,
    organization_id: str | None = None,
    status_filter: str | None = None,
) -> list[dict]:
    stmt = select(AuditEvent).where(
        AuditEvent.action.in_(
            ["upi_payment.submitted", "upi_payment.approved", "upi_payment.rejected"]
        )
    )
    if organization_id is not None:
        stmt = stmt.where(AuditEvent.organization_id == organization_id)
    events = db.scalars(stmt.order_by(AuditEvent.created_at.asc())).all()

    org_names = {
        org.id: org.name
        for org in db.scalars(select(Organization)).all()
    }

    requests_by_id: dict[str, dict] = {}
    for ev in events:
        meta = ev.metadata_json or {}
        req_id = str(meta.get("request_id") or "")
        if not req_id:
            continue
        if ev.action == "upi_payment.submitted":
            requests_by_id[req_id] = {
                "request_id": req_id,
                "organization_id": ev.organization_id,
                "organization_name": org_names.get(ev.organization_id, "Unknown"),
                "tier": str(meta.get("tier") or "pro"),
                "amount_inr": int(meta.get("amount_inr") or 0),
                "utr": str(meta.get("utr") or ""),
                "tx_ref": meta.get("tx_ref"),
                "submitted_by_email": meta.get("submitted_by_email") or ev.actor_email,
                "status": "pending",
                "notes": None,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
                "resolved_at": None,
            }
        elif req_id in requests_by_id:
            requests_by_id[req_id]["status"] = (
                "approved" if ev.action == "upi_payment.approved" else "rejected"
            )
            requests_by_id[req_id]["notes"] = meta.get("notes")
            requests_by_id[req_id]["resolved_by"] = ev.actor_email
            requests_by_id[req_id]["resolved_at"] = (
                ev.created_at.isoformat() if ev.created_at else None
            )

    items = list(reversed(list(requests_by_id.values())))
    if status_filter and status_filter.lower() in {"pending", "approved", "rejected"}:
        target = status_filter.lower()
        items = [item for item in items if item["status"] == target]
    return items


def decide_upi_request(
    db: Session,
    *,
    admin_user: User,
    request_id: str,
    decision: str,
    notes: str | None = None,
) -> dict:
    normalized_decision = decision.strip().lower()
    if normalized_decision not in {"approve", "reject"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Decision must be 'approve' or 'reject'.",
        )

    all_requests = list_upi_requests(db)
    target = next((item for item in all_requests if item["request_id"] == request_id), None)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="UPI payment request not found.",
        )
    if target["status"] != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"UPI payment request already resolved as '{target['status']}'.",
        )

    org = db.get(Organization, target["organization_id"])
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target organization not found.",
        )

    clean_notes = (notes or "").strip()[:300] or None
    if normalized_decision == "approve":
        old_tier = (
            org.subscription_tier.value
            if hasattr(org.subscription_tier, "value")
            else str(org.subscription_tier)
        )
        new_tier = SubscriptionTier(target["tier"])
        org.subscription_tier = new_tier
        audit.record(
            db,
            organization_id=org.id,
            actor=admin_user,
            action="upi_payment.approved",
            resource_type="organization",
            resource_id=org.id,
            metadata={
                "request_id": request_id,
                "utr": target["utr"],
                "tier": new_tier.value,
                "amount_inr": target["amount_inr"],
                "notes": clean_notes,
            },
        )
        audit.record(
            db,
            organization_id=org.id,
            actor=admin_user,
            action="subscription.updated",
            resource_type="organization",
            resource_id=org.id,
            metadata={
                "old_tier": old_tier,
                "new_tier": new_tier.value,
                "provider": "upi_direct",
                "request_id": request_id,
            },
        )
        final_status = "approved"
    else:
        audit.record(
            db,
            organization_id=org.id,
            actor=admin_user,
            action="upi_payment.rejected",
            resource_type="organization",
            resource_id=org.id,
            metadata={
                "request_id": request_id,
                "utr": target["utr"],
                "tier": target["tier"],
                "amount_inr": target["amount_inr"],
                "notes": clean_notes,
            },
        )
        final_status = "rejected"

    db.commit()
    return {
        "request_id": request_id,
        "organization_id": org.id,
        "status": final_status,
        "tier": target["tier"],
        "notes": clean_notes,
    }
