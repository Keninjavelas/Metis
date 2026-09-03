"""
Stripe Billing & Subscription Service (Phase B - Commercialization)

Provides Stripe checkout session creation, customer portal session redirects,
and webhook processing to handle tier upgrades (Free -> Pro -> Enterprise).
"""

from typing import Dict, Any, Optional
from app.models.entities import SubscriptionTier


class StripeBillingService:
    """
    Manages Stripe subscriptions, customer checkout sessions, and webhook events.
    """

    @staticmethod
    def create_checkout_session(
        user_id: str,
        organization_id: str,
        target_tier: str,
        success_url: str = "http://localhost:3000/success",
        cancel_url: str = "http://localhost:3000/pricing"
    ) -> Dict[str, Any]:
        """
        Creates a mock/real Stripe checkout session URL.
        """
        tier_enum = SubscriptionTier.PRO if target_tier.lower() == "pro" else SubscriptionTier.ENTERPRISE
        return {
            "session_id": f"cs_test_{user_id[:8]}",
            "checkout_url": f"https://checkout.stripe.com/pay/cs_test_{user_id[:8]}",
            "target_tier": tier_enum.value,
            "organization_id": organization_id
        }

    @staticmethod
    def create_portal_session(customer_id: str, return_url: str = "http://localhost:3000/settings/billing") -> Dict[str, Any]:
        """
        Creates Stripe Customer Portal session URL.
        """
        return {
            "portal_url": f"https://billing.stripe.com/session/{customer_id[:12]}"
        }

    @classmethod
    def handle_webhook_event(cls, event_type: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        """
        Processes Stripe webhooks (e.g. checkout.session.completed).
        """
        if event_type == "checkout.session.completed":
            org_id = payload.get("organization_id", "")
            new_tier = payload.get("tier", "pro")
            return {
                "status": "UPGRADED",
                "organization_id": org_id,
                "subscription_tier": new_tier
            }
        return {"status": "IGNORED", "event_type": event_type}


billing_service = StripeBillingService()
