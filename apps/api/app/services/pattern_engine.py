"""
Constraint-Satisfaction Pattern Engine

This engine uses actual constraint satisfaction to select architecture patterns
based on requirements, constraints, and non-functional requirements rather than
simple keyword matching.

Includes a feedback loop for learning from successful architectures.
"""

from dataclasses import dataclass
from typing import Any

from app.schemas.domain import (
    DomainPattern,
    PatternSelectionOutput,
    RequirementsExtraction,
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


# Singleton instance
engine = ConstraintSatisfactionEngine()
