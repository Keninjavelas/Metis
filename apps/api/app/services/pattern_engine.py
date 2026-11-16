"""
Constraint-Satisfaction Pattern Engine

This engine uses actual constraint satisfaction to select architecture patterns
based on requirements, constraints, and non-functional requirements rather than
simple keyword matching.

Includes a feedback loop for learning from successful architectures.
"""

import json
from dataclasses import dataclass
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.schemas.domain import (
    ComplianceFrameworkOutput,
    DomainPattern,
    PatternSelectionOutput,
    RequirementsExtraction,
    ThreatItem,
)


@dataclass
class ArchitectureConstraint:
    """Represents a constraint that must be satisfied by the architecture."""
    name: str
    weight: float  # 0.0 to 1.0, higher = more important
    required_patterns: list[str]  # Patterns that satisfy this constraint
    anti_patterns: list[str]  # Patterns that violate this constraint


@dataclass
class PatternScore:
    """Score for a pattern based on constraint satisfaction."""
    pattern_name: str
    score: float
    satisfied_constraints: list[str]
    unsatisfied_constraints: list[str]
    reasoning: str


class ConstraintSatisfactionEngine:
    """
    Intelligent pattern selection engine that uses constraint satisfaction
    to rank architecture options based on requirements and constraints.
    """

    # Define constraint rules with adjustable weights
    CONSTRAINTS = {
        "pci_compliance": ArchitectureConstraint(
            name="PCI-DSS Compliance",
            weight=0.95,
            required_patterns=[
                "PCI-DSS Segmentation",
                "Event-Driven Ledger",
                "Tokenization Gateway",
            ],
            anti_patterns=["Public Cloud Storage", "Shared Database"],
        ),
        "psd2_compliance": ArchitectureConstraint(
            name="PSD2 Open Banking & SCA Compliance",
            weight=0.95,
            required_patterns=[
                "PSD2 Open Banking & SCA",
                "Zero-Trust Network Access",
                "Event-Driven Ledger",
            ],
            anti_patterns=["Public Cloud Storage", "Synchronous Only"],
        ),
        "hipaa_compliance": ArchitectureConstraint(
            name="HIPAA Compliance",
            weight=0.95,
            required_patterns=[
                "HIPAA Boundary Architecture",
                "PHI Vault",
                "Audit Logging",
            ],
            anti_patterns=["Public API Gateway", "Shared Tenancy"],
        ),
        "high_throughput": ArchitectureConstraint(
            name="High Throughput (>100k RPS)",
            weight=0.85,
            required_patterns=[
                "Event Sourcing",
                "CQRS",
                "Read Replicas",
                "CDN",
            ],
            anti_patterns=["Monolithic", "Single Database"],
        ),
        "low_latency": ArchitectureConstraint(
            name="Low Latency (<100ms)",
            weight=0.85,
            required_patterns=[
                "Edge Computing",
                "In-Memory Cache",
                "CDN",
            ],
            anti_patterns=["Cold Storage", "Batch Processing"],
        ),
        "multi_tenant": ArchitectureConstraint(
            name="Multi-Tenancy",
            weight=0.90,
            required_patterns=[
                "Multi-Tenant Data Isolation",
                "Tenant Isolation",
                "Row-Level Security",
                "Tenant Router",
            ],
            anti_patterns=["Shared Schema", "Single Tenant"],
        ),
        "data_lake": ArchitectureConstraint(
            name="Data Lake / Analytics",
            weight=0.80,
            required_patterns=[
                "Lambda Architecture",
                "Data Lake Storage",
                "Stream Processing",
            ],
            anti_patterns=["OLTP Only", "No Analytics"],
        ),
        "event_driven": ArchitectureConstraint(
            name="Event-Driven Architecture",
            weight=0.75,
            required_patterns=[
                "Event Bus",
                "Message Queue",
                "Event Sourcing",
            ],
            anti_patterns=["Synchronous Only", "Tight Coupling"],
        ),
        "high_availability": ArchitectureConstraint(
            name="High Availability (99.9%+)",
            weight=0.90,
            required_patterns=[
                "Multi-AZ High Availability",
                "Multi-AZ Deployment",
                "Auto-scaling",
                "Load Balancing",
                "Failover",
            ],
            anti_patterns=["Single Zone", "No Redundancy"],
        ),
        "cost_sensitive": ArchitectureConstraint(
            name="Cost Sensitive",
            weight=0.70,
            required_patterns=[
                "Serverless",
                "Spot Instances",
                "Auto-scaling",
            ],
            anti_patterns=["Reserved Instances", "Over-provisioned"],
        ),
        "security_focused": ArchitectureConstraint(
            name="Security Focused",
            weight=0.90,
            required_patterns=[
                "Zero Trust",
                "Encryption at Rest",
                "Identity Broker",
                "WAF",
            ],
            anti_patterns=["Public Endpoints", "No Encryption"],
        ),
    }

    # Define pattern library with actual architectural patterns
    PATTERNS = {
        "PCI-DSS Segmentation": DomainPattern(
            name="PCI-DSS Segmentation",
            description="Strict network isolation for cardholder data with tokenization at the edge",
            required_components=[
                "Tokenization API",
                "Dedicated VPC",
                "WAF",
                "Encryption Gateway",
                "Audit Logger",
            ],
        ),
        "Event-Driven Ledger": DomainPattern(
            name="Event-Driven Ledger",
            description="Immutable event ledger for financial transactions with replay capability",
            required_components=[
                "Kafka",
                "Event Database",
                "Ledger Service",
                "Replay Engine",
            ],
        ),
        "HIPAA Boundary Architecture": DomainPattern(
            name="HIPAA Boundary Architecture",
            description="Encrypted PHI enclaves with strict access controls and audit trails",
            required_components=[
                "PHI Vault",
                "Audit Logger",
                "SAML SSO",
                "Encryption Service",
                "Access Control",
            ],
        ),
        "Multi-Tenant Data Isolation": DomainPattern(
            name="Multi-Tenant Data Isolation",
            description="Row-level security with tenant-aware routing and data segregation",
            required_components=[
                "Tenant Router",
                "Tenant Policy Engine",
                "Row-Level Security",
                "Tenant Context",
            ],
        ),
        "Lambda Architecture": DomainPattern(
            name="Lambda Architecture",
            description="Batch and streaming pipeline for real-time and batch analytics",
            required_components=[
                "Data Lake",
                "Stream Processor",
                "Batch Processor",
                "Serving Layer",
                "OLAP Database",
            ],
        ),
        "CQRS / Event Sourcing": DomainPattern(
            name="CQRS / Event Sourcing",
            description="Command Query Responsibility Segregation with event sourcing for high write throughput",
            required_components=[
                "Event Bus",
                "Read Projections",
                "Write Log",
                "Event Store",
                "Projection Service",
            ],
        ),
        "High-Traffic Checkout Engine": DomainPattern(
            name="High-Traffic Checkout Engine",
            description="Isolates checkout from browse to handle traffic spikes during peak periods",
            required_components=[
                "Checkout Service",
                "Inventory Cache",
                "CDN",
                "Queue",
                "Payment Gateway",
            ],
        ),
        "Zero-Trust Network Access": DomainPattern(
            name="Zero-Trust Network Access",
            description="Identity-aware proxy with no implicit trust, continuous verification",
            required_components=[
                "IDP Broker",
                "VPN",
                "SSO Gateway",
                "MFA",
                "Policy Engine",
            ],
        ),
        "Serverless Microservices": DomainPattern(
            name="Serverless Microservices",
            description="Serverless functions for cost-effective scaling with managed infrastructure",
            required_components=[
                "API Gateway",
                "Lambda Functions",
                "Managed Database",
                "Event Bridge",
                "Monitoring",
            ],
        ),
        "Edge Computing with CDN": DomainPattern(
            name="Edge Computing with CDN",
            description="Distributed edge computing for low-latency global access",
            required_components=[
                "CDN",
                "Edge Functions",
                "Global Load Balancer",
                "Regional Caches",
            ],
        ),
        "Multi-AZ High Availability": DomainPattern(
            name="Multi-AZ High Availability",
            description="Multi-availability-zone deployment with auto-scaling and failover load balancing",
            required_components=[
                "Global Load Balancer",
                "Auto-Scaling Group",
                "Multi-AZ Database",
                "Health Checker",
            ],
        ),
        "PSD2 Open Banking & SCA": DomainPattern(
            name="PSD2 Open Banking & SCA",
            description="Strong Customer Authentication (SCA), FAPI/OAuth2 dynamic linking, and consent auditing",
            required_components=[
                "OAuth2 FAPI Gateway",
                "SCA MFA Verifier",
                "Consent Ledger",
                "Audit Logger",
                "WAF",
            ],
        ),
    }

    def _extract_constraints(self, requirements: RequirementsExtraction) -> list[str]:
        """Extract relevant constraints from requirements."""
        text = " ".join(
            requirements.functional_requirements
            + requirements.non_functional_requirements
            + requirements.constraints
        ).lower()

        active_constraints = []

        # PCI-DSS detection
        if any(
            keyword in text
            for keyword in ["pci", "payment", "cardholder", "credit card", "fintech"]
        ):
            active_constraints.append("pci_compliance")

        # PSD2 Open Banking detection
        if any(
            keyword in text
            for keyword in ["psd2", "open banking", "sca", "strong customer authentication", "sepa"]
        ):
            active_constraints.append("psd2_compliance")

        # HIPAA detection
        if any(
            keyword in text
            for keyword in ["hipaa", "phi", "patient", "healthcare", "medical"]
        ):
            active_constraints.append("hipaa_compliance")

        # High throughput detection
        if any(
            keyword in text
            for keyword in [
                "million",
                "high throughput",
                "100k",
                "concurrent",
                "scale",
            ]
        ):
            active_constraints.append("high_throughput")

        # Low latency detection
        if any(
            keyword in text
            for keyword in ["low latency", "real-time", "sub-second", "<100ms"]
        ):
            active_constraints.append("low_latency")

        # Multi-tenant detection
        if any(
            keyword in text
            for keyword in ["multi-tenant", "multi tenancy", "multi-tenancy", "saas", "b2b", "tenant", "isolation"]
        ):
            active_constraints.append("multi_tenant")

        # Data lake detection
        if any(
            keyword in text
            for keyword in ["data lake", "analytics", "data warehouse", "bi", "reporting"]
        ):
            active_constraints.append("data_lake")

        # Event-driven detection
        if any(
            keyword in text
            for keyword in ["event", "kafka", "message queue", "async", "streaming"]
        ):
            active_constraints.append("event_driven")

        # High availability detection
        if any(
            keyword in text
            for keyword in [
                "99.9",
                "high availability",
                "sla",
                "uptime",
                "redundancy",
                "multi-az",
                "fault tolerance",
                "disaster recovery",
            ]
        ):
            active_constraints.append("high_availability")

        # Cost sensitive detection
        if any(
            keyword in text
            for keyword in ["cost", "budget", "expensive", "optimize cost", "cheap"]
        ):
            active_constraints.append("cost_sensitive")

        # Security focused detection
        if any(
            keyword in text
            for keyword in [
                "security",
                "compliance",
                "audit",
                "encryption",
                "zero trust",
            ]
        ):
            active_constraints.append("security_focused")

        return active_constraints

    def _score_pattern(
        self, pattern_name: str, active_constraints: list[str]
    ) -> PatternScore:
        """Score a pattern based on how well it satisfies active constraints."""
        pattern = self.PATTERNS.get(pattern_name)
        if not pattern:
            return PatternScore(
                pattern_name=pattern_name,
                score=0.0,
                satisfied_constraints=[],
                unsatisfied_constraints=[],
                reasoning="Pattern not found in library",
            )

        satisfied = []
        unsatisfied = []
        total_weight = 0.0
        satisfied_weight = 0.0

        for constraint_name in active_constraints:
            constraint = self.CONSTRAINTS.get(constraint_name)
            if not constraint:
                continue

            total_weight += constraint.weight

            # Check if pattern satisfies this constraint
            if pattern_name in constraint.required_patterns:
                satisfied.append(constraint_name)
                satisfied_weight += constraint.weight
            elif pattern_name in constraint.anti_patterns:
                unsatisfied.append(constraint_name)
                # Penalize heavily for anti-patterns
                satisfied_weight -= constraint.weight * 2

        # Normalize score
        if total_weight > 0:
            score = max(0.0, min(1.0, satisfied_weight / total_weight))
        else:
            score = 0.5  # Neutral score if no constraints

        reasoning = f"Score: {score:.2f}. "
        if satisfied:
            reasoning += f"Satisfies: {', '.join(satisfied)}. "
        if unsatisfied:
            reasoning += f"Conflicts with: {', '.join(unsatisfied)}. "
        if not satisfied and not unsatisfied:
            reasoning += "No specific constraint matches."

        return PatternScore(
            pattern_name=pattern_name,
            score=score,
            satisfied_constraints=satisfied,
            unsatisfied_constraints=unsatisfied,
            reasoning=reasoning,
        )

    def select_patterns(
        self, requirements: RequirementsExtraction, context: dict[str, Any] | None = None
    ) -> PatternSelectionOutput:
        """
        Select and rank architecture patterns based on constraint satisfaction.
        """
        active_constraints = self._extract_constraints(requirements)

        # Score all patterns
        scored_patterns = []
        for pattern_name in self.PATTERNS.keys():
            score = self._score_pattern(pattern_name, active_constraints)
            scored_patterns.append(score)

        # Sort by score (descending)
        scored_patterns.sort(key=lambda x: x.score, reverse=True)

        # Select top patterns (those with score > 0.3 or top 3)
        selected_patterns = []
        for score in scored_patterns[:5]:  # Top 5 patterns
            if score.score > 0.3 or len(selected_patterns) < 3:
                pattern = self.PATTERNS[score.pattern_name]
                # Add score to pattern description for transparency
                enhanced_pattern = DomainPattern(
                    name=pattern.name,
                    description=f"{pattern.description} (Constraint Score: {score.score:.2f})",
                    required_components=pattern.required_components,
                )
                selected_patterns.append(enhanced_pattern)

        # Build reasoning
        reasoning_parts = [
            f"Identified {len(active_constraints)} key constraints: {', '.join(active_constraints)}",
            f"Evaluated {len(self.PATTERNS)} architecture patterns",
            f"Selected {len(selected_patterns)} patterns with highest constraint satisfaction",
        ]
        reasoning = ". ".join(reasoning_parts)

        return PatternSelectionOutput(
            patterns=selected_patterns,
            reasoning=reasoning,
        )

    def record_feedback(
        self,
        requirements: RequirementsExtraction,
        selected_pattern: str,
        rating: int,  # 1-5 rating from user
        context: dict[str, Any] | None = None,
    ) -> None:
        """
        Record user feedback on pattern selection to improve future recommendations.
        
        This implements a feedback loop where high-rated patterns increase the weight
        of their associated constraints, and low-rated patterns decrease them.
        """
        active_constraints = self._extract_constraints(requirements)
        
        # Adjust constraint weights based on rating
        # Rating 5: Increase weights by 10%
        # Rating 4: Increase weights by 5%
        # Rating 3: No change
        # Rating 2: Decrease weights by 5%
        # Rating 1: Decrease weights by 10%
        
        weight_adjustment = 0.0
        if rating >= 4:
            weight_adjustment = 0.05 if rating == 4 else 0.10
        elif rating <= 2:
            weight_adjustment = -0.05 if rating == 2 else -0.10
        
        if weight_adjustment != 0:
            for constraint_name in active_constraints:
                if constraint_name in self.CONSTRAINTS:
                    constraint = self.CONSTRAINTS[constraint_name]
                    # Ensure weight stays within reasonable bounds [0.5, 1.0]
                    new_weight = max(0.5, min(1.0, constraint.weight + weight_adjustment))
                    constraint.weight = new_weight

    def get_constraint_weights(self) -> dict[str, float]:
        """Get current constraint weights (useful for debugging and monitoring)."""
        return {name: constraint.weight for name, constraint in self.CONSTRAINTS.items()}

    def persist_weights(
        self,
        db: Session,
        weights: dict[str, float] | None = None,
        *,
        organization_id: str | None = None,
    ) -> dict[str, float]:
        """Persist constraint weights to UserFeedback table for durability across restarts."""
        from app.models.entities import UserFeedback

        payload = dict(weights or self.get_constraint_weights())
        record_type = f"pattern_weights:{organization_id}" if organization_id else "pattern_weights:global"
        existing = db.scalar(
            select(UserFeedback).where(UserFeedback.type == record_type)
        )
        serialized = json.dumps(payload, sort_keys=True)
        if existing:
            existing.description = serialized
            existing.status = "active"
        else:
            db.add(
                UserFeedback(
                    user_id=None,
                    type=record_type,
                    description=serialized,
                    status="active",
                )
            )
        db.commit()
        return payload

    def load_persisted_weights(
        self,
        db: Session,
        *,
        organization_id: str | None = None,
    ) -> dict[str, float]:
        """Load persisted global (and optionally tenant-specific) constraint weights."""
        from app.models.entities import UserFeedback

        merged = self.get_constraint_weights()
        types_to_check = ["pattern_weights:global"]
        if organization_id:
            types_to_check.append(f"pattern_weights:{organization_id}")

        for record_type in types_to_check:
            row = db.scalar(select(UserFeedback).where(UserFeedback.type == record_type))
            if not row:
                continue
            try:
                stored = json.loads(row.description or "{}")
            except Exception:
                continue
            if isinstance(stored, dict):
                for key, val in stored.items():
                    if key in self.CONSTRAINTS and isinstance(val, (int, float)):
                        clamped = max(0.5, min(1.0, float(val)))
                        merged[key] = clamped
                        if record_type == "pattern_weights:global":
                            self.CONSTRAINTS[key].weight = clamped
        return merged


def _arch_inventory(architecture: dict[str, Any] | Any) -> dict[str, Any]:
    arch_dict = (
        architecture
        if isinstance(architecture, dict)
        else (architecture.model_dump() if hasattr(architecture, "model_dump") else {})
    )
    service_names: list[str] = []
    service_descs: list[str] = []
    for item in arch_dict.get("services") or []:
        if isinstance(item, dict):
            service_names.append(str(item.get("name", "")))
            service_descs.append(str(item.get("responsibility", "")))
        else:
            service_names.append(str(getattr(item, "name", item)))
            service_descs.append(str(getattr(item, "responsibility", "")))

    datastores = [
        str(d.get("name", d) if isinstance(d, dict) else d)
        for d in (arch_dict.get("datastores") or [])
    ]
    apis = [
        str(a.get("name", a) if isinstance(a, dict) else a)
        for a in (arch_dict.get("apis") or [])
    ]
    connections = list(arch_dict.get("connections") or [])
    deployment_model = str(arch_dict.get("deployment_model") or "")
    corpus = " ".join(service_names + service_descs + datastores + apis + [deployment_model]).lower()
    return {
        "services": [s for s in service_names if s],
        "datastores": [d for d in datastores if d],
        "apis": [a for a in apis if a],
        "connections": connections,
        "deployment_model": deployment_model,
        "corpus": corpus,
    }


def generate_stride_threats(
    architecture: dict[str, Any] | Any,
    *,
    brief: str = "",
    boardroom_constraints: list[str] | None = None,
) -> list[ThreatItem]:
    """Generate component-grounded STRIDE threats from the generated architecture graph."""
    inv = _arch_inventory(architecture)
    api_target = inv["apis"][0] if inv["apis"] else "Public API Gateway"
    service_target = inv["services"][0] if inv["services"] else "Core Application Service"
    secondary_service = inv["services"][1] if len(inv["services"]) > 1 else service_target
    datastore_target = inv["datastores"][0] if inv["datastores"] else "Primary Datastore"
    audit_target = next(
        (s for s in inv["services"] if "audit" in s.lower() or "ledger" in s.lower()),
        service_target,
    )
    corpus = inv["corpus"] + " " + " ".join(boardroom_constraints or []).lower() + " " + brief.lower()
    has_waf = "waf" in corpus
    has_mfa = any(tok in corpus for tok in ("mfa", "sca", "sso", "idp", "oauth", "auth"))

    threats: list[ThreatItem] = [
        ThreatItem(
            title=f"Token & Identity Spoofing on {api_target}",
            description=f"Forged or replayed bearer tokens targeting {api_target} before reaching {service_target}.",
            likelihood="Medium" if not has_mfa else "Low",
            impact="Critical",
            severity="High" if not has_mfa else "Medium",
            detection_strategy=f"Monitor abnormal JWT failures and anomalous IP velocity on {api_target}.",
            mitigation_strategy=f"Enforce short-lived mTLS/OIDC tokens, MFA/SCA verification, and schema validation at {api_target}.",
            ownership="Application Security",
            mapping=["STRIDE: Spoofing", "OWASP API2:2023"],
        ),
        ThreatItem(
            title=f"Payload & Ledger Tampering in {service_target}",
            description=f"Unauthorized request mutation between {api_target} and {service_target} or direct writes bypassing validation.",
            likelihood="Medium",
            impact="High",
            severity="High",
            detection_strategy=f"Enable HMAC request signing verification and integrity checks on {service_target}.",
            mitigation_strategy=f"Sign inter-service payloads, enforce strict IAM service roles, and validate invariants in {service_target}.",
            ownership="Platform Engineering",
            mapping=["STRIDE: Tampering", "OWASP A08:2021"],
        ),
        ThreatItem(
            title=f"Audit Trail Repudiation on {audit_target}",
            description=f"Disputed state-changing operations if {audit_target} lacks tamper-evident immutable logging.",
            likelihood="Low",
            impact="High",
            severity="Medium",
            detection_strategy=f"Alert on log sink drops or clock-skew gaps on {audit_target}.",
            mitigation_strategy=f"Stream signed write-once audit events from {audit_target} into append-only storage.",
            ownership="Security Operations",
            mapping=["STRIDE: Repudiation", "SOC2 CC7.2"],
        ),
        ThreatItem(
            title=f"Sensitive Data Exfiltration from {datastore_target}",
            description=f"Exposure of sensitive records at rest or via misconfigured backups/queries in {datastore_target}.",
            likelihood="Low",
            impact="Critical",
            severity="High",
            detection_strategy=f"Enable query anomaly detection and KMS decrypt alerts on {datastore_target}.",
            mitigation_strategy=f"Enforce KMS customer-managed encryption, TLS-only connections, and private subnet isolation for {datastore_target}.",
            ownership="Data Security",
            mapping=["STRIDE: Information Disclosure", "OWASP A02:2021"],
        ),
        ThreatItem(
            title=f"Volumetric & Layer-7 DoS against {api_target}",
            description=f"Burst traffic exhausting compute/connections between {api_target} and {datastore_target}.",
            likelihood="High" if not has_waf else "Medium",
            impact="High",
            severity="High" if not has_waf else "Medium",
            detection_strategy=f"Track 5xx saturation, P99 latency spikes, and DB pool exhaustion on {service_target}.",
            mitigation_strategy=f"Deploy WAF rate limiting on {api_target}, circuit breakers in {service_target}, and connection pooling to {datastore_target}.",
            ownership="Site Reliability Engineering",
            mapping=["STRIDE: Denial of Service", "OWASP API4:2023"],
        ),
        ThreatItem(
            title=f"Lateral Privilege Escalation across {secondary_service}",
            description=f"Over-permissive runtime IAM roles allowing {secondary_service} to access unrelated tenants or datastores.",
            likelihood="Low",
            impact="Critical",
            severity="High",
            detection_strategy=f"Run continuous IAM permission analyzer and anomaly alerts on {secondary_service}.",
            mitigation_strategy=f"Apply least-privilege scoped roles, zero-trust network policies, and tenant-level isolation on {secondary_service}.",
            ownership="Cloud Security",
            mapping=["STRIDE: Elevation of Privilege", "OWASP API5:2023"],
        ),
    ]
    return threats


def evaluate_architecture_compliance(
    architecture: dict[str, Any] | Any,
    *,
    frameworks_hint: list[str] | None = None,
    brief: str = "",
    boardroom_constraints: list[str] | None = None,
) -> list[ComplianceFrameworkOutput]:
    """Evaluate compliance frameworks dynamically against architectural controls present."""
    inv = _arch_inventory(architecture)
    corpus = inv["corpus"] + " " + " ".join(boardroom_constraints or []).lower()

    has_waf = "waf" in corpus or "armor" in corpus
    has_kms_enc = any(tok in corpus for tok in ("encrypt", "kms", "vault", "tokenization", "tls"))
    has_private_net = any(tok in corpus for tok in ("vpc", "private", "subnet", "segmentation", "multi-az", "boundary"))
    has_audit = any(tok in corpus for tok in ("audit", "ledger", "log", "monitoring"))
    has_auth_mfa = any(tok in corpus for tok in ("mfa", "sca", "sso", "idp", "oauth", "fapi", "rbac", "policy", "access control"))
    has_tokenization = "tokenization" in corpus or "vault" in corpus

    primary_svc = inv["services"][0] if inv["services"] else "Core Service"
    primary_db = inv["datastores"][0] if inv["datastores"] else "Primary Datastore"
    primary_api = inv["apis"][0] if inv["apis"] else "API Ingress"

    framework_specs: dict[str, tuple[str, list[tuple[str, bool, str, str]]]] = {
        "psd2": (
            "PSD2",
            [
                (f"Strong Customer Authentication (SCA) & FAPI OAuth2 at {primary_api}", has_auth_mfa, "Add SCA/MFA verifier and FAPI dynamic linking gateway", "Enforce 2-factor dynamic linking per payment authorization"),
                (f"Edge WAF & anti-tampering API protection on {primary_api}", has_waf, "Deploy WAF in blocking mode ahead of Open Banking APIs", "Configure OWASP Core Rule Set + mutual TLS (QWAC)"),
                (f"Signed immutable consent & transaction ledger in {primary_db}", has_audit and has_kms_enc, "Add immutable consent audit trail with KMS encryption", "Retain PSD2 non-repudiation consent logs for statutory period"),
            ],
        ),
        "pci": (
            "PCI-DSS v4.0",
            [
                (f"Network segmentation & private subnet isolation around {primary_db}", has_private_net, "Isolate cardholder workloads in private VPC subnets", "Restrict egress and block direct public ingress to DB tier"),
                (f"Cardholder tokenization & KMS encryption at rest ({primary_db})", has_kms_enc and has_tokenization, "Add tokenization gateway and KMS CMK encryption", "Rotate encryption keys annually per PCI-DSS Req 3.6"),
                (f"WAF protection & audit logging across {primary_api} -> {primary_svc}", has_waf and has_audit, "Enable WAF + centralized immutable security audit logs", "Stream logs to SIEM with 1-year retention (Req 10)"),
            ],
        ),
        "hipaa": (
            "HIPAA",
            [
                (f"Encrypted PHI boundary & secrets vaulting for {primary_db}", has_kms_enc, "Enforce FIPS 140-2/KMS encryption on all PHI stores", "Execute BAA with cloud provider and rotate KMS keys"),
                (f"Role-based access control & SSO/MFA before {primary_svc}", has_auth_mfa, "Mandate SAML SSO + MFA + least-privilege RBAC", "Enforce automatic session timeout and unique user IDs"),
                (f"Tamper-evident PHI access audit trail across {primary_svc}", has_audit, "Deploy centralized Audit Logger for all PHI reads/writes", "Review access logs weekly for anomalous exports"),
            ],
        ),
        "gdpr": (
            "GDPR",
            [
                (f"Data minimization, KMS encryption & pseudonymization on {primary_db}", has_kms_enc, "Encrypt PII columns with KMS and support crypto-shredding", "Implement automated DSR erasure/export workflows"),
                (f"Access governance & tenant isolation across {primary_svc}", has_auth_mfa and has_private_net, "Enforce row-level tenant isolation and RBAC policies", "Document processing boundaries & EU regional pinning"),
                (f"Breach detection audit trail & monitoring on {primary_api}", has_audit, "Enable 72-hour breach detection telemetry & audit logs", "Alert security officer automatically on bulk PII reads"),
            ],
        ),
        "soc2": (
            "SOC2 Type II",
            [
                (f"Change & access control boundaries around {primary_svc}", has_auth_mfa or has_private_net, "Enforce RBAC, SSO, and private network segmentation", "Require peer review and automated CI policy checks"),
                (f"Encryption in transit & at rest across {primary_db}", has_kms_enc, "Mandate TLS 1.2+ and KMS encryption at rest", "Track certificate expiry and key rotation in CMDB"),
                (f"Continuous security monitoring & audit logging on {primary_api}", has_audit, "Add centralized audit logging and anomaly alerting", "Capture quarterly access reviews and evidence snapshots"),
            ],
        ),
    }

    combined_hints = " ".join(frameworks_hint or []).lower() + " " + brief.lower()
    selected_keys: list[str] = []
    if any(k in combined_hints for k in ("psd2", "open banking", "sca", "sepa")):
        selected_keys.append("psd2")
    if any(k in combined_hints for k in ("pci", "payment", "cardholder", "fintech")):
        selected_keys.append("pci")
    if any(k in combined_hints for k in ("hipaa", "phi", "health", "patient", "medical")):
        selected_keys.append("hipaa")
    if any(k in combined_hints for k in ("gdpr", "eu ", "europe", "privacy", "global")):
        selected_keys.append("gdpr")
    if any(k in combined_hints for k in ("soc2", "saas", "enterprise")) or not selected_keys:
        selected_keys.append("soc2")

    results: list[ComplianceFrameworkOutput] = []
    for key in selected_keys:
        fw_name, checks = framework_specs[key]
        controls = [desc for desc, present, _, _ in checks if present]
        gaps = [gap for _, present, gap, _ in checks if not present]
        recommendations = [rec for _, _, _, rec in checks]
        results.append(
            ComplianceFrameworkOutput(
                name=fw_name,
                controls=controls,
                gaps=gaps,
                recommendations=recommendations,
            )
        )
    return results


# Singleton instance
engine = ConstraintSatisfactionEngine()
