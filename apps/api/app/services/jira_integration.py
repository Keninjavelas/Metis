"""
Jira Integration for ADRs

Turns Architecture Decision Records into Jira tickets with one click.
This makes Metis artifacts actionable in existing workflows.
"""

from typing import Any
from urllib.parse import urlparse

import httpx

from app.core.config import settings
from app.schemas.domain import ADROutput


def validate_jira_base_url(base_url: str) -> str:
    """Validate a Jira base URL against the configured host allow-list.

    Raises ValueError for non-HTTPS URLs, embedded credentials, paths, or hosts
    outside ``settings.jira_allowed_hosts``. This blocks SSRF through the
    caller-supplied URL.
    """
    parsed = urlparse(base_url)
    if parsed.scheme != "https":
        raise ValueError("Jira base URL must use https.")
    if parsed.username or parsed.password:
        raise ValueError("Jira base URL must not contain credentials.")
    if parsed.query or parsed.fragment:
        raise ValueError("Jira base URL must not contain a query or fragment.")
    if parsed.path not in ("", "/"):
        raise ValueError("Jira base URL must not include a path.")
    try:
        _ = parsed.port
    except ValueError as exc:
        raise ValueError("Jira base URL contains an invalid port.") from exc

    host = (parsed.hostname or "").lower().rstrip(".")
    if not host:
        raise ValueError("Jira base URL must include a host.")

    for allowed in settings.jira_allowed_hosts:
        allowed = allowed.strip().lower().rstrip(".")
        if not allowed:
            continue
        if allowed.startswith("."):
            if host.endswith(allowed) and host != allowed[1:]:
                return base_url
        elif host == allowed:
            return base_url
    raise ValueError(
        f"Jira host '{host}' is not allowed. Configure JIRA_ALLOWED_HOSTS to permit it."
    )


class JiraIntegration:
    """Integrates Metis ADRs with Jira for actionable architecture decisions."""

    def __init__(self, base_url: str, email: str, api_token: str):
        self.base_url = validate_jira_base_url(base_url).rstrip("/")
        self.email = email
        self.api_token = api_token
        self.auth = (email, api_token)

    async def create_adr_ticket(
        self,
        project_key: str,
        adr: ADROutput,
        project_name: str,
        context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Create a Jira ticket from an Architecture Decision Record.
        """
        # Build ticket description
        description = self._build_adr_description(adr, project_name)

        # Build Jira API payload
        payload = {
            "fields": {
                "project": {"key": project_key},
                "summary": f"[ADR] {adr.decision}",
                "description": description,
                "issuetype": {"name": "Task"},  # Can be configured
                "priority": {"name": self._map_priority(adr)},
                "labels": self._build_labels(adr, context),
            }
        }

        # Create the ticket
        url = f"{self.base_url}/rest/api/3/issue"
        headers = {"Content-Type": "application/json"}

        async with httpx.AsyncClient(auth=self.auth, timeout=30) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            return response.json()

    async def create_adr_epic(
        self,
        project_key: str,
        adrs: list[ADROutput],
        project_name: str,
        context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Create a Jira Epic with multiple ADRs as child tickets.
        """
        # Create the epic first
        epic_summary = f"Architecture Decisions: {project_name}"
        epic_description = f"This epic contains all architecture decisions for {project_name}.\n\n"

        payload = {
            "fields": {
                "project": {"key": project_key},
                "summary": epic_summary,
                "description": {
                    "type": "doc",
                    "version": 1,
                    "content": [
                        {
                            "type": "paragraph",
                            "content": [
                                {
                                    "type": "text",
                                    "text": epic_description,
                                }
                            ],
                        }
                    ],
                },
                "issuetype": {"name": "Epic"},
                "priority": {"name": "High"},
                "labels": ["architecture", "adr", "metis"],
            }
        }

        url = f"{self.base_url}/rest/api/3/issue"
        headers = {"Content-Type": "application/json"}

        async with httpx.AsyncClient(auth=self.auth, timeout=30) as client:
            response = await client.post(url, json=payload, headers=headers)
            response.raise_for_status()
            epic_data = response.json()
            epic_key = epic_data["key"]
            epic_data["id"]

        # Create child tickets for each ADR
        child_tickets = []
        for adr in adrs:
            child_ticket = await self.create_adr_ticket(
                project_key=project_key,
                adr=adr,
                project_name=project_name,
                context=context,
            )
            # Link child to epic
            await self._link_to_epic(child_ticket["key"], epic_key)
            child_tickets.append(child_ticket)

        return {
            "epic": epic_data,
            "children": child_tickets,
            "total": len(child_tickets),
        }

    async def _link_to_epic(self, issue_key: str, epic_key: str) -> None:
        """Link an issue to an epic."""
        url = f"{self.base_url}/rest/agile/1.0/issue/{issue_key}"
        payload = {"fields": {"customfield_10000": epic_key}}  # Epic link field

        async with httpx.AsyncClient(auth=self.auth, timeout=30) as client:
            response = await client.put(url, json=payload)
            response.raise_for_status()

    def _build_adr_description(self, adr: ADROutput, project_name: str) -> str:
        """Build Jira description from ADR."""
        description = f"""h1. Architecture Decision Record

*Project: {project_name}*

h2. Decision
{adr.decision}

h2. Context
{adr.context}

h2. Alternatives Considered
{chr(10).join(f"- {alt}" for alt in adr.alternatives_considered)}

h2. Pros
{chr(10).join(f"- {pro}" for pro in adr.pros)}

h2. Cons
{chr(10).join(f"- {con}" for con in adr.cons)}

h2. Rejected Alternatives
{chr(10).join(f"- {alt}" for alt in adr.rejected_alternatives)}

h2. Final Recommendation
{adr.final_recommendation}

h2. Expected Consequences
{chr(10).join(f"- {cons}" for cons in adr.expected_consequences)}

---
*Generated by Metis Architecture Engine*
"""
        return description

    def _map_priority(self, adr: ADROutput) -> str:
        """Map ADR characteristics to Jira priority."""
        # Simple heuristic - can be enhanced
        if any(
            critical in adr.decision.lower()
            for critical in ["security", "compliance", "critical", "pci", "hipaa"]
        ):
            return "Highest"
        elif any(high in adr.decision.lower() for high in ["performance", "scalability"]):
            return "High"
        else:
            return "Medium"

    def _build_labels(self, adr: ADROutput, context: dict[str, Any] | None) -> list[str]:
        """Build Jira labels from ADR and context."""
        labels = ["architecture", "adr", "metis"]

        # Add domain-specific labels
        decision_lower = adr.decision.lower()
        if "pci" in decision_lower or "payment" in decision_lower:
            labels.append("fintech")
        if "hipaa" in decision_lower or "healthcare" in decision_lower:
            labels.append("healthcare")
        if "multi-tenant" in decision_lower or "saas" in decision_lower:
            labels.append("saas")

        # Add context-specific labels
        if context:
            raw_patterns = context.get("patterns")
            if isinstance(raw_patterns, dict):
                patterns = raw_patterns.get("patterns", [])
            elif isinstance(raw_patterns, list):
                patterns = raw_patterns
            else:
                patterns = []
            for pattern in patterns:
                if isinstance(pattern, dict):
                    pattern_name = pattern.get("name", "").lower().replace(" ", "-")
                elif isinstance(pattern, str):
                    pattern_name = pattern.lower().replace(" ", "-")
                else:
                    pattern_name = ""
                if pattern_name:
                    labels.append(f"pattern:{pattern_name}")

        return labels

    async def test_connection(self) -> bool:
        """Test the Jira API connection."""
        url = f"{self.base_url}/rest/api/3/myself"
        async with httpx.AsyncClient(auth=self.auth, timeout=10) as client:
            response = await client.get(url)
            return response.status_code == 200

    async def get_projects(self) -> list[dict[str, Any]]:
        """Get list of accessible Jira projects."""
        url = f"{self.base_url}/rest/api/3/project"
        async with httpx.AsyncClient(auth=self.auth, timeout=30) as client:
            response = await client.get(url)
            response.raise_for_status()
            return response.json()


def create_jira_client(
    base_url: str, email: str, api_token: str
) -> JiraIntegration:
    """Factory function to create a Jira integration client."""
    return JiraIntegration(base_url, email, api_token)
