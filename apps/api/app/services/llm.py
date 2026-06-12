from __future__ import annotations

import json
import re
from typing import Any

import httpx
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import select

from app.core.config import settings
from app.models.entities import ProviderConfiguration
from app.services.encryption import decrypt
from app.schemas.domain import (
    ArchitectureOutput,
    ComplianceFrameworkOutput,
    ComplianceOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskItem,
    RiskOutput,
    ArchitectureReviewOutput,
    AlternativesOutput,
    CostModelingOutput,
    ThreatModelOutput,
    ADROutput,
    ArchitectureHealthScores,
    ArchitectureOption,
    CloudCostEstimate,
    CostBreakdown,
    ThreatItem,
    GuideResponse,
    ServiceDefinition,
)


def _sentences(text: str) -> list[str]:
    return [item.strip(" -\n\t") for item in re.split(r"[.\n]+", text) if item.strip()]


class BaseProvider:
    provider_name = "base"

    def __init__(self, config: ProviderConfiguration | None = None):
        self.config = config

    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> tuple[BaseModel, dict[str, Any]]:
        raise NotImplementedError


class DeterministicProvider(BaseProvider):
    provider_name = "deterministic"

    def _get_scenario(self, brief: str) -> str:
        text = brief.lower()
        if "acme" in text or "payment" in text or "pci" in text:
            return "fintech"
        if "careflow" in text or "healthcare" in text or "hipaa" in text or "patient" in text:
            return "healthcare"
        if "insighthub" in text or "saas analytics" in text or "multi-tenant" in text:
            return "saas"
        return "generic"

    def _requirements(self, brief: str) -> RequirementsExtraction:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return RequirementsExtraction(
                functional_requirements=[
                    "Process credit/debit card transactions, ACH transfers, and alternative payment methods.",
                    "Perform real-time fraud detection and flag suspicious activity for analyst review.",
                    "Provide a merchant portal with transaction history, reporting, and reconciliation tools.",
                    "Expose secure APIs for merchant and partner integrations.",
                    "Maintain PCI DSS Level 1 compliance across all cardholder data flows.",
                    "Support multi-region deployment with automatic failover.",
                ],
                non_functional_requirements=[
                    "99.95% service availability with <200ms P99 latency for critical transactions.",
                    "Horizontal scalability to handle 500k+ registered users and peak transaction volumes.",
                    "End-to-end encryption for all payment data in transit and at rest.",
                    "Immutable audit logs for all system and payment events.",
                    "Graceful degradation during partial outages to maintain core functionality.",
                ],
                constraints=[
                    "Primary deployment on AWS with multi-region (us-east-1 and us-west-2) redundancy.",
                    "Tokenization required for all stored card data to minimize PCI scope.",
                    "No third-party payment processors directly handling raw PAN data.",
                ],
                assumptions=[
                    "Merchants will integrate via REST APIs or provided SDKs.",
                    "Regulatory compliance reviews will be conducted quarterly.",
                    "The security team will provide ongoing threat intelligence feeds.",
                ],
                stakeholders=[
                    "Executive sponsor",
                    "Solution architect",
                    "Security and compliance lead",
                    "Engineering manager",
                    "Merchant success team",
                    "Fraud analysts",
                ],
            )
        elif scenario == "healthcare":
            return RequirementsExtraction(
                functional_requirements=[
                    "Provide patient portal for secure messaging, appointment scheduling, and medical record access.",
                    "Integrate with existing EHR systems (Epic, Cerner) via FHIR APIs.",
                    "Enforce role-based access controls for patients, providers, admins, and billing staff.",
                    "Maintain HIPAA-compliant audit logging for all access to PHI.",
                    "Send automated appointment reminders via email and SMS.",
                    "Support secure video consultations between providers and patients.",
                ],
                non_functional_requirements=[
                    "99.9% service availability for core patient-facing features.",
                    "All PHI encrypted at rest and in transit with AES-256.",
                    "Data residency strictly in US-based regions only.",
                    "Full audit trail with 7-year retention for all access to sensitive data.",
                    "Single sign-on (SSO) for provider and admin users via SAML 2.0.",
                ],
                constraints=[
                    "No PHI may be stored outside of US regions.",
                    "EHR integration must use certified FHIR R4 APIs.",
                    "All vendor solutions must sign BAA agreements.",
                ],
                assumptions=[
                    "Existing EHR systems provide stable FHIR endpoints.",
                    "Patients will create accounts via secure email verification.",
                    "Healthcare organization has existing SSO infrastructure.",
                ],
                stakeholders=[
                    "Executive sponsor",
                    "Solution architect",
                    "Security and compliance lead",
                    "Clinical informatics team",
                    "Patient experience lead",
                    "Billing department",
                ],
            )
        elif scenario == "saas":
            return RequirementsExtraction(
                functional_requirements=[
                    "Deliver multi-tenant SaaS analytics with strict tenant isolation.",
                    "Provide real-time dashboards with sub-second query latency for key metrics.",
                    "Integrate with cloud data warehouses (Snowflake, BigQuery, Redshift).",
                    "Expose REST APIs for customer integrations and embedded analytics.",
                    "Support role-based access control (RBAC) for tenant team members.",
                    "Provide usage-based billing and cost attribution per tenant.",
                ],
                non_functional_requirements=[
                    "99.99% uptime for the control plane and 99.9% for data plane.",
                    "Scale to 100 initial customers, with 1000+ target in Year 2.",
                    "Global region support (APAC, EMEA, North America) with data locality.",
                    "Isolated compute and storage per tenant to prevent noisy neighbors.",
                    "Sub-second query response time for aggregated metrics (up to 1B rows).",
                ],
                constraints=[
                    "Support both AWS and GCP as primary deployment targets.",
                    "Tenant data must remain in their selected region.",
                    "No cross-tenant data sharing allowed under any circumstances.",
                ],
                assumptions=[
                    "Customers will connect their own data warehouses via secure credentials.",
                    "Initial launch will prioritize North America and EMEA regions.",
                    "Usage metering will be based on query volume and storage.",
                ],
                stakeholders=[
                    "Executive sponsor",
                    "Solution architect",
                    "Product manager",
                    "Engineering manager",
                    "Customer success team",
                    "DevOps lead",
                ],
            )
        else:
            lines = _sentences(brief)
            functional = list(dict.fromkeys(lines[:6]))
            if "platform" in brief.lower():
                functional.append("Provide an internal dashboard for architecture, risks, compliance, and roadmap outputs.")
            if "api" in brief.lower():
                functional.append("Expose an external API surface for partner or merchant integration.")
            if "fraud" in brief.lower():
                functional.append("Support fraud monitoring, suspicious activity flagging, and analyst review workflows.")
            non_functional = []
            text = brief.lower()
            if "pci" in text:
                non_functional.append("Maintain PCI DSS alignment across payment data flows and supporting systems.")
            if "soc2" in text or "audit" in text:
                non_functional.append("Support SOC 2 style controls for access, monitoring, and change management.")
            if "99.95" in text or "uptime" in text:
                non_functional.append("Design for 99.95% service availability with graceful degradation.")
            if "million" in text or "scale" in text or "5 million" in text:
                non_functional.append("Scale predictably for large user traffic, partner growth, and burst events.")
            non_functional.append("Provide observability, traceability, and auditable decision records.")
            constraints = []
            if "aws" in text:
                constraints.append("Primary deployment target is AWS.")
            constraints.append("Human review remains required before final artifact approval.")
            constraints.append("Outputs must be exportable as JSON, DOCX, PDF, PPTX, SVG, and PNG.")
            assumptions = [
                "The organization can provide subject matter reviewers for architecture and compliance sign-off.",
                "Critical integrations such as identity, billing, or monitoring can be connected through well-defined APIs.",
                "The initial MVP prioritizes deterministic outputs and editable artifacts over perfect domain depth.",
            ]
            stakeholders = [
                "Executive sponsor",
                "Solution architect",
                "Security and compliance lead",
                "Engineering manager",
                "Delivery manager",
            ]
            if "merchant" in text or "partner" in text:
                stakeholders.append("External partner or merchant team")
            return RequirementsExtraction(
                functional_requirements=list(dict.fromkeys(functional)),
                non_functional_requirements=list(dict.fromkeys(non_functional)),
                constraints=constraints,
                assumptions=assumptions,
                stakeholders=list(dict.fromkeys(stakeholders)),
            )

    def _architecture(self, brief: str, context: dict[str, Any] | None) -> ArchitectureOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return ArchitectureOutput(
                services=[
                    ServiceDefinition(name="Merchant Portal", responsibility="Provides UI for merchants to manage transactions, view reports, and reconcile payments. [Trace: REQ-3]"),
                    ServiceDefinition(name="API Gateway", responsibility="Handles authentication, rate limiting, and routing for merchant APIs. [Trace: REQ-4]"),
                    ServiceDefinition(name="Payment Processing Service", responsibility="Orchestrates payment flows, communicates with acquirers/processors, manages transaction state. [Trace: REQ-1]"),
                    ServiceDefinition(name="Fraud Detection Service", responsibility="Real-time transaction scoring, anomaly detection, and suspicious activity flagging. [Trace: REQ-2]"),
                    ServiceDefinition(name="Tokenization Service", responsibility="Tokenizes and detokenizes PAN data to minimize PCI scope. [Trace: REQ-5]"),
                    ServiceDefinition(name="Reporting & Analytics Service", responsibility="Generates transaction reports, reconciliation data, and merchant dashboards. [Trace: REQ-3]"),
                    ServiceDefinition(name="Audit Log Service", responsibility="Captures immutable audit logs for all system and payment events. [Trace: REQ-5]"),
                ],
                datastores=[
                    "PostgreSQL (for transaction and merchant data, encrypted at rest)",
                    "Redis (for caching and session management)",
                    "S3/GCS (for encrypted report storage)",
                    "AWS KMS/GCP KMS (for key management)",
                ],
                apis=[
                    "REST Merchant API (authenticated, rate-limited)",
                    "Webhook API (for payment status updates)",
                    "Internal gRPC APIs (for inter-service communication)",
                ],
                deployment_model="Multi-region Kubernetes (EKS) on AWS with active-active failover",
                scaling_strategy="Horizontal pod autoscaling for payment and fraud services based on transaction volume; cluster autoscaling for node capacity. [Trace: NFR-2]",
            )
        elif scenario == "healthcare":
            return ArchitectureOutput(
                services=[
                    ServiceDefinition(name="Patient Portal", responsibility="Patient UI for messaging, appointments, and medical record access. [Trace: REQ-1]"),
                    ServiceDefinition(name="Provider Portal", responsibility="Provider UI for scheduling, chart access, and video consultations. [Trace: REQ-1]"),
                    ServiceDefinition(name="Auth Service", responsibility="Handles SSO, RBAC, and session management for all users. [Trace: REQ-3]"),
                    ServiceDefinition(name="EHR Integration Service", responsibility="FHIR R4 API integration with Epic/Cerner EHR systems. [Trace: REQ-2]"),
                    ServiceDefinition(name="Messaging Service", responsibility="Secure, HIPAA-compliant messaging between patients and providers. [Trace: REQ-1]"),
                    ServiceDefinition(name="Scheduling Service", responsibility="Manages appointments, sends email/SMS reminders. [Trace: REQ-5]"),
                    ServiceDefinition(name="Audit Log Service", responsibility="Immutable audit trail for all PHI access. [Trace: REQ-4]"),
                ],
                datastores=[
                    "PostgreSQL (encrypted at rest, US regions only) for user and appointment data",
                    "Redis (for caching, no PHI stored)",
                    "S3/GCS (encrypted buckets for documents and recordings)",
                    "AWS KMS/GCP KMS (for key management)",
                ],
                apis=[
                    "FHIR R4 API (for EHR integration)",
                    "REST Patient/Provider APIs (authenticated via SSO)",
                    "Internal gRPC APIs (service-to-service)",
                ],
                deployment_model="Single-region Kubernetes (EKS/GKE) in US with multiple AZs",
                scaling_strategy="Horizontal pod autoscaling based on portal traffic; read replicas for PostgreSQL to handle read-heavy EHR syncs. [Trace: NFR-1]",
            )
        elif scenario == "saas":
            return ArchitectureOutput(
                services=[
                    ServiceDefinition(name="Tenant Management Service", responsibility="Manages tenant onboarding, isolation, and configuration. [Trace: REQ-1]"),
                    ServiceDefinition(name="Dashboard Service", responsibility="Serves real-time dashboards and visualizations to end users. [Trace: REQ-2]"),
                    ServiceDefinition(name="Query Engine", responsibility="Executes analytical queries against connected data warehouses. [Trace: REQ-2]"),
                    ServiceDefinition(name="Data Warehouse Connector", responsibility="Securely connects to Snowflake/BigQuery/Redshift per tenant. [Trace: REQ-3]"),
                    ServiceDefinition(name="API Gateway", responsibility="Handles tenant auth, rate limiting, and API routing. [Trace: REQ-4]"),
                    ServiceDefinition(name="Usage Metering Service", responsibility="Tracks query volume and storage for billing. [Trace: REQ-6]"),
                ],
                datastores=[
                    "Citus/PostgreSQL (for tenant metadata and configuration)",
                    "Redis (for query result caching)",
                    "S3/GCS (for dashboard assets and export storage)",
                ],
                apis=[
                    "REST Customer API (for integrations and embedded analytics)",
                    "Internal gRPC APIs (service-to-service)",
                ],
                deployment_model="Multi-region Kubernetes with regional control plane and per-region data planes",
                scaling_strategy="Per-tenant query isolation with separate compute pools; horizontal autoscaling for query engines. [Trace: NFR-4]",
            )
        else:
            requirements = context.get("requirements") if context else None
            services = [
                ServiceDefinition(name="Intake Workspace", responsibility="Captures project briefs, uploaded files, and analyst notes. [Trace: REQ-1]"),
                ServiceDefinition(name="Workflow Orchestrator", responsibility="Executes the requirement, architecture, risk, compliance, and planning stages. [Trace: REQ-2]"),
                ServiceDefinition(name="Artifact Generator", responsibility="Builds JSON, DOCX, PDF, PPTX, SVG, and PNG deliverables. [Trace: REQ-3]"),
            ]
            text = brief.lower()
            if "payment" in text or "payments" in text:
                services.extend(
                    [
                        ServiceDefinition(name="Payments Domain Service", responsibility="Owns payment flows, transaction state, and settlement orchestration. [Trace: REQ-4]"),
                    ]
                )
            datastores = ["PostgreSQL", "Redis", "MinIO"]
            apis = ["REST API", "Artifact API", "Provider Adapter"]
            return ArchitectureOutput(
                services=services,
                datastores=datastores,
                apis=apis,
                deployment_model="Containerized local-first stack",
                scaling_strategy="Scale the web and API tiers horizontally. [Trace: NFR-1]",
            )

    def _risks(self, brief: str) -> RiskOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return RiskOutput(
                risks=[
                    RiskItem(
                        title="Third-party payment processor outage disrupts transactions",
                        category="Operational",
                        severity="High",
                        mitigation="Implement multi-processor routing and circuit breakers.",
                    ),
                    RiskItem(
                        title="Failed PCI DSS audit due to scope creep",
                        category="Compliance",
                        severity="Critical",
                        mitigation="Maintain strict network segmentation and regular compliance scans.",
                    ),
                ]
            )
        elif scenario == "healthcare":
            return RiskOutput(
                risks=[
                    RiskItem(
                        title="HIPAA violation due to accidental PHI disclosure",
                        category="Compliance",
                        severity="Critical",
                        mitigation="Implement strict RBAC and DLP, conduct regular employee training.",
                    ),
                    RiskItem(
                        title="EHR system downtime prevents patient care",
                        category="Operational",
                        severity="High",
                        mitigation="Cache critical patient data locally and implement offline scheduling.",
                    ),
                ]
            )
        elif scenario == "saas":
            return RiskOutput(
                risks=[
                    RiskItem(
                        title="Slow dashboard performance leads to customer churn",
                        category="Performance",
                        severity="High",
                        mitigation="Implement query result caching and per-tenant resource isolation.",
                    ),
                    RiskItem(
                        title="Security breach exposes customer analytics data",
                        category="Security",
                        severity="Critical",
                        mitigation="Use strong tenant isolation and encryption, perform regular pen tests.",
                    ),
                ]
            )
        else:
            return RiskOutput(
                risks=[
                    RiskItem(
                        title="Ambiguous business inputs create weak downstream artifacts",
                        category="Technical",
                        severity="High",
                        mitigation="Require source validation, editable review checkpoints, and captured assumptions before approval. [Trace: REQ-1]",
                    )
                ]
            )

    def _compliance(self, brief: str, context: dict[str, Any] | None) -> ComplianceOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return ComplianceOutput(
                frameworks=[
                    ComplianceFrameworkOutput(
                        name="PCI DSS Level 1",
                        controls=[
                            "Network segmentation around cardholder data environment (CDE)",
                            "Tokenization of all stored PAN data",
                            "End-to-end encryption of card data in transit",
                            "Immutable audit logs for all CDE access",
                        ],
                        gaps=[
                            "Need to define exact CDE boundaries",
                            "Need to implement quarterly vulnerability scans",
                        ],
                        recommendations=[
                            "Conduct quarterly penetration tests",
                            "Implement automated compliance monitoring",
                        ],
                    )
                ]
            )
        elif scenario == "healthcare":
            return ComplianceOutput(
                frameworks=[
                    ComplianceFrameworkOutput(
                        name="HIPAA Security Rule",
                        controls=[
                            "Access control (RBAC) for all PHI",
                            "Audit controls with 7-year log retention",
                            "Integrity controls (encryption at rest and in transit)",
                            "Contingency plan (disaster recovery and backups)",
                        ],
                        gaps=[
                            "Need to complete BAA agreements with all vendors",
                            "Need to implement database activity monitoring (DAM)",
                        ],
                        recommendations=[
                            "Conduct annual HIPAA security risk assessment",
                            "Implement employee HIPAA training program",
                        ],
                    )
                ]
            )
        elif scenario == "saas":
            return ComplianceOutput(
                frameworks=[
                    ComplianceFrameworkOutput(
                        name="SOC 2 Type II",
                        controls=[
                            "Security (access management, vulnerability management)",
                            "Availability (disaster recovery, uptime monitoring)",
                            "Confidentiality (data encryption, tenant isolation)",
                            "Processing integrity (change management)",
                        ],
                        gaps=[
                            "Need to implement formal change management process",
                            "Need to set up 24/7 uptime monitoring",
                        ],
                        recommendations=[
                            "Work with a third-party auditor for SOC 2 readiness",
                            "Implement automated compliance evidence collection",
                        ],
                    )
                ]
            )
        else:
            return ComplianceOutput(
                frameworks=[
                    ComplianceFrameworkOutput(
                        name="PCI DSS",
                        controls=["Network segmentation around cardholder data flows."],
                        gaps=["Card data classification and tokenization approach must be confirmed."],
                        recommendations=["Adopt tokenization wherever possible to reduce PCI scope. [Trace: RSK-1]"],
                    )
                ]
            )

    def _delivery(self, brief: str, context: dict[str, Any] | None) -> DeliveryPlanOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return DeliveryPlanOutput(
                epics=["E1: Core Payment Processing", "E2: Merchant Portal", "E3: Fraud Detection", "E4: Compliance & Security"],
                stories=[
                    "As a merchant, I want to process card payments so I can accept customer purchases.",
                    "As a fraud analyst, I want to review flagged transactions so I can prevent fraud.",
                ],
                tasks=[
                    "Implement payment processing service with acquirer integration.",
                    "Build tokenization service to minimize PCI scope.",
                    "Develop real-time fraud detection engine.",
                ]
            )
        elif scenario == "healthcare":
            return DeliveryPlanOutput(
                epics=["E1: Patient Portal", "E2: Provider Portal", "E3: EHR Integration", "E4: Security & Compliance"],
                stories=[
                    "As a patient, I want to schedule appointments online so I don't have to call the office.",
                    "As a provider, I want to view patient medical records so I can make informed care decisions.",
                ],
                tasks=[
                    "Implement FHIR R4 integration with EHR systems.",
                    "Build secure messaging between patients and providers.",
                    "Set up HIPAA-compliant audit logging.",
                ]
            )
        elif scenario == "saas":
            return DeliveryPlanOutput(
                epics=["E1: Tenant Onboarding", "E2: Analytics Dashboard", "E3: Data Warehouse Connectors", "E4: API & Embedding"],
                stories=[
                    "As a customer admin, I want to create a new tenant so my team can start using the platform.",
                    "As an analyst, I want to build custom dashboards so I can visualize my data.",
                ],
                tasks=[
                    "Implement tenant isolation with per-tenant schemas.",
                    "Build query engine with warehouse connectors.",
                    "Develop real-time dashboarding UI.",
                ]
            )
        else:
            return DeliveryPlanOutput(
                epics=["E1: Project intake and requirement normalization"],
                stories=["As a solution engineer, I can submit a brief and receive structured requirements."],
                tasks=["Implement project intake API and upload parsing. [Trace: REQ-1]"]
            )

    def _review(self, brief: str, context: dict[str, Any] | None) -> ArchitectureReviewOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return ArchitectureReviewOutput(
                scores=ArchitectureHealthScores(
                    health=88,
                    security=92,
                    scalability=85,
                    reliability=90,
                    cost_efficiency=78,
                    maintainability=82
                ),
                key_risks=[
                    RiskItem(
                        title="PCI DSS scope creep if tokenization boundaries are not strictly enforced",
                        category="Security/Compliance",
                        severity="Critical",
                        impact="Expanded PCI scope leading to higher audit costs and compliance risk.",
                        likelihood="Medium",
                        mitigation="Implement strict network segmentation and access controls around tokenization service."
                    ),
                    RiskItem(
                        title="Fraud detection latency may increase during peak transaction volumes",
                        category="Performance",
                        severity="High",
                        impact="Delayed fraud decisions leading to missed fraudulent transactions.",
                        likelihood="Medium",
                        mitigation="Use dedicated read replicas for fraud feature data and precompute common risk scores."
                    ),
                ],
                recommended_improvements=[
                    "Implement chaos engineering for multi-region failover testing.",
                    "Add circuit breakers in payment processing to isolate acquirer outages.",
                    "Adopt Graviton3 instances for EKS nodes to reduce cost and improve performance.",
                ],
                executive_summary="The architecture provides strong security and reliability for a PCI-compliant payment gateway. Key focus areas should be enforcing tokenization boundaries, optimizing fraud detection performance, and testing failover procedures regularly."
            )
        elif scenario == "healthcare":
            return ArchitectureReviewOutput(
                scores=ArchitectureHealthScores(
                    health=86,
                    security=94,
                    scalability=76,
                    reliability=89,
                    cost_efficiency=80,
                    maintainability=84
                ),
                key_risks=[
                    RiskItem(
                        title="EHR integration outages could disrupt patient care",
                        category="Reliability",
                        severity="High",
                        impact="Providers unable to access patient records or schedule appointments.",
                        likelihood="Medium",
                        mitigation="Implement local caching of critical patient data and offline scheduling capabilities."
                    ),
                    RiskItem(
                        title="Accidental PHI exposure due to misconfigured RBAC",
                        category="Security/Compliance",
                        severity="Critical",
                        impact="HIPAA violations and significant regulatory penalties.",
                        likelihood="Medium",
                        mitigation="Automate RBAC policy validation and perform regular access reviews."
                    ),
                ],
                recommended_improvements=[
                    "Add automated BAA tracking for all third-party vendors.",
                    "Implement database activity monitoring (DAM) for PHI access.",
                    "Use dedicated healthcare-compliant cloud regions with enhanced privacy controls.",
                ],
                executive_summary="The architecture prioritizes HIPAA compliance and security, as required for a healthcare patient platform. Key improvements should focus on EHR integration resilience and access control automation."
            )
        elif scenario == "saas":
            return ArchitectureReviewOutput(
                scores=ArchitectureHealthScores(
                    health=85,
                    security=86,
                    scalability=92,
                    reliability=88,
                    cost_efficiency=82,
                    maintainability=84
                ),
                key_risks=[
                    RiskItem(
                        title="Noisy neighbor effect could degrade performance for other tenants",
                        category="Performance/Isolation",
                        severity="High",
                        impact="One tenant's large queries affecting query latency for all tenants.",
                        likelihood="Medium",
                        mitigation="Implement per-tenant query queues and resource limits."
                    ),
                    RiskItem(
                        title="Cross-tenant data leakage due to misconfigured isolation",
                        category="Security",
                        severity="Critical",
                        impact="Loss of customer trust and potential legal action.",
                        likelihood="Low",
                        mitigation="Use tenant-specific database schemas and encryption keys, plus regular penetration testing."
                    ),
                ],
                recommended_improvements=[
                    "Add query result caching with per-tenant invalidation.",
                    "Implement usage alerting for tenants approaching their plan limits.",
                    "Use columnar storage for analytical data to improve query performance.",
                ],
                executive_summary="The architecture is well-suited for a multi-tenant SaaS analytics platform, with strong scalability and isolation primitives. Key improvements should focus on preventing noisy neighbors and adding usage observability."
            )
        else:
            return ArchitectureReviewOutput(
                scores=ArchitectureHealthScores(
                    health=85,
                    security=82,
                    scalability=78,
                    reliability=88,
                    cost_efficiency=92,
                    maintainability=80
                ),
                key_risks=[
                    RiskItem(
                        title="Potential bottleneck in payment processing",
                        category="Performance",
                        severity="High",
                        impact="Transaction latency could exceed 2s during peak load.",
                        likelihood="Medium",
                        mitigation="Implement horizontal scaling for the payment service."
                    )
                ],
                recommended_improvements=[
                    "Adopt Amazon EventBridge for async processing",
                    "Move to Graviton3 instances for RDS"
                ],
                executive_summary="The architecture is solid but requires optimization for high-traffic scalability."
            )

    def _alternatives(self, brief: str, context: dict[str, Any] | None) -> AlternativesOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return AlternativesOutput(
                options=[
                    ArchitectureOption(
                        name="Option A (Recommended): Multi-Region Kubernetes (EKS)",
                        description="Active-active Kubernetes deployment across us-east-1 and us-west-2 with strict network segmentation.",
                        pros=["High availability", "Strong isolation for PCI scope", "Predictable performance"],
                        cons=["Higher infrastructure cost", "More complex operations"],
                        risks=["Multi-region data sync complexity"],
                        estimated_cost="~$12,500/mo",
                        complexity="High",
                        operational_overhead="Medium"
                    ),
                    ArchitectureOption(
                        name="Option B: Serverless with Lambda + Step Functions",
                        description="Fully serverless payment processing using AWS Lambda, Step Functions, and DynamoDB.",
                        pros=["Pay-per-use billing", "Minimal operational overhead"],
                        cons=["Lambda cold starts may affect latency", "Limited control over execution environment"],
                        risks=["Vendor lock-in to AWS serverless ecosystem"],
                        estimated_cost="~$3,800/mo",
                        complexity="Medium",
                        operational_overhead="Low"
                    ),
                ],
                recommendation_rationale="Option A is recommended for a fintech payment gateway due to its predictable performance and stronger control over the execution environment, which is critical for PCI compliance and low-latency transaction processing."
            )
        elif scenario == "healthcare":
            return AlternativesOutput(
                options=[
                    ArchitectureOption(
                        name="Option A (Recommended): Single-Region Kubernetes with EHR Integration",
                        description="Kubernetes deployment in a single US region with FHIR R4 integration and strict PHI access controls.",
                        pros=["Simpler compliance with US data residency", "Predictable performance", "Good control over PHI flows"],
                        cons=["Higher regional downtime risk", "More operations overhead than serverless"],
                        risks=["EHR API instability"],
                        estimated_cost="~$7,200/mo",
                        complexity="Medium",
                        operational_overhead="Medium"
                    ),
                    ArchitectureOption(
                        name="Option B: Fully Managed SaaS Platform (e.g., Epic/Cerner App Orchard)",
                        description="Leverage a fully managed healthcare platform with built-in EHR integrations.",
                        pros=["Pre-built HIPAA compliance", "Minimal development time", "Proven EHR integrations"],
                        cons=["Vendor lock-in", "Higher long-term costs", "Less customization flexibility"],
                        risks=["Limited control over roadmap and features"],
                        estimated_cost="~$15,000+/mo (licensing fees)",
                        complexity="Low",
                        operational_overhead="Low"
                    ),
                ],
                recommendation_rationale="Option A is recommended as it provides the right balance of customization, control over PHI, and cost predictability, while still allowing for strong HIPAA compliance."
            )
        elif scenario == "saas":
            return AlternativesOutput(
                options=[
                    ArchitectureOption(
                        name="Option A (Recommended): Multi-Region Kubernetes with Per-Tenant Isolation",
                        description="Regional Kubernetes clusters with per-tenant compute pools and isolated data stores.",
                        pros=["Strong tenant isolation", "Global low latency", "Scalable to 1000+ tenants"],
                        cons=["Higher infrastructure cost", "More complex tenant management"],
                        risks=["Noisy neighbors if not properly isolated"],
                        estimated_cost="~$8,500/mo (for 100 tenants)",
                        complexity="High",
                        operational_overhead="Medium"
                    ),
                    ArchitectureOption(
                        name="Option B: Serverless SaaS with AWS ECS Fargate or Cloud Run",
                        description="Serverless container deployment with per-tenant tasks or jobs.",
                        pros=["Pay-per-use scaling", "Lower cost for small tenant counts", "Less operational overhead"],
                        cons=["Potential for cold starts affecting dashboard performance", "Less control over tenant isolation"],
                        risks=["Vendor lock-in"],
                        estimated_cost="~$2,800/mo (for 100 tenants)",
                        complexity="Medium",
                        operational_overhead="Low"
                    ),
                ],
                recommendation_rationale="Option A is recommended for a multi-tenant SaaS analytics platform as it provides the strongest isolation and most predictable performance, which are critical for enterprise customers."
            )
        else:
            return AlternativesOutput(
                options=[
                    ArchitectureOption(
                        name="Option A (Recommended)",
                        description="Standard serverless/containerized hybrid.",
                        pros=["Cost-effective", "Scalable"],
                        cons=["Cold start potential"],
                        risks=["AWS service limits"],
                        estimated_cost="~$1.2k/mo",
                        complexity="Medium",
                        operational_overhead="Low"
                    ),
                    ArchitectureOption(
                        name="Option B (Cost Optimized)",
                        description="Fully serverless architecture.",
                        pros=["Lowest cost", "No idle time billing"],
                        cons=["Limited execution time"],
                        risks=["Vendor lock-in"],
                        estimated_cost="~$400/mo",
                        complexity="Low",
                        operational_overhead="Minimal"
                    ),
                ],
                recommendation_rationale="Option A provides the best balance between performance and cost for enterprise workloads."
            )

    def _cost_modeling(self, brief: str, context: dict[str, Any] | None) -> CostModelingOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return CostModelingOutput(
                estimates=[
                    CloudCostEstimate(
                        provider="AWS",
                        monthly_total=12500.0,
                        annual_total=150000.0,
                        breakdown=CostBreakdown(
                            compute=6200.0,
                            storage=800.0,
                            networking=2100.0,
                            managed_services=3400.0
                        ),
                        cost_drivers=["Multi-region EKS nodes", "Managed RDS Aurora", "KMS key management"],
                        optimization_opportunities=["Use Graviton3 instances for 30% cost savings", "Commit to Savings Plans for EKS and RDS"]
                    )
                ],
                growth_projections={"year_2": 22000.0, "year_3": 31000.0}
            )
        elif scenario == "healthcare":
            return CostModelingOutput(
                estimates=[
                    CloudCostEstimate(
                        provider="AWS",
                        monthly_total=7200.0,
                        annual_total=86400.0,
                        breakdown=CostBreakdown(
                            compute=3200.0,
                            storage=600.0,
                            networking=800.0,
                            managed_services=2600.0
                        ),
                        cost_drivers=["EKS nodes in a compliant region", "HIPAA-compliant managed services", "Encrypted backup storage"],
                        optimization_opportunities=["Use Reserved Instances for steady-state workloads", "Implement data archiving for old medical records"]
                    )
                ],
                growth_projections={"year_2": 11000.0, "year_3": 15000.0}
            )
        elif scenario == "saas":
            return CostModelingOutput(
                estimates=[
                    CloudCostEstimate(
                        provider="AWS",
                        monthly_total=8500.0,
                        annual_total=102000.0,
                        breakdown=CostBreakdown(
                            compute=4500.0,
                            storage=900.0,
                            networking=700.0,
                            managed_services=2400.0
                        ),
                        cost_drivers=["Per-tenant compute pools", "Citus for tenant metadata", "Global networking"],
                        optimization_opportunities=["Use Spot instances for non-critical workloads", "Implement query result caching to reduce warehouse costs"]
                    )
                ],
                growth_projections={"year_2": 19000.0, "year_3": 35000.0}
            )
        else:
            return CostModelingOutput(
                estimates=[
                    CloudCostEstimate(
                        provider="AWS",
                        monthly_total=1240.0,
                        annual_total=14880.0,
                        breakdown=CostBreakdown(
                            compute=680.0,
                            storage=140.0,
                            networking=120.0,
                            managed_services=300.0
                        ),
                        cost_drivers=["ECS Fargate", "Aurora Serverless"],
                        optimization_opportunities=["Switch to Graviton instances"]
                    )
                ],
                growth_projections={"year_2": 18000.0, "year_3": 24000.0}
            )

    def _threat_modeling(self, brief: str, context: dict[str, Any] | None) -> ThreatModelOutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return ThreatModelOutput(
                threat_inventory=[
                    ThreatItem(
                        title="Payment Card Skimming via Compromised Merchant Portal",
                        description="Attackers inject skimmers on the merchant portal to steal PAN data before tokenization.",
                        likelihood="Medium",
                        impact="Critical",
                        severity="Critical",
                        detection_strategy="Use Content Security Policy (CSP) and monitor for unexpected network calls to unauthorized domains.",
                        mitigation_strategy="Host the merchant portal on a dedicated, segmented PCI-compliant infrastructure with strict CSP, and scan for skimmer detection tools.",
                        ownership="Security & Merchant Experience",
                        mapping=["STRIDE: Spoofing/Tampering", "OWASP Top 10: A03 Injection"]
                    ),
                    ThreatItem(
                        title="Insider Threat from Fraud Detection Bypass",
                        description="Insiders with access to the fraud detection systems manipulate transaction data to approve fraudulent transactions.",
                        likelihood="Low",
                        impact="Critical",
                        severity="High",
                        detection_strategy="Implement fine-grained RBAC, enforce dual control, and monitor access patterns for anomalies.",
                        mitigation_strategy="Use separate teams for transaction processing and fraud review, enforce dual control for high-value transactions, and monitor all admin actions with immutable audit logs.",
                        ownership="Security & Fraud Teams",
                        mapping=["STRIDE: Elevation of Privilege", "OWASP Top 10: A05 Security Misconfiguration"]
                    ),
                ]
            )
        elif scenario == "healthcare":
            return ThreatModelOutput(
                threat_inventory=[
                    ThreatItem(
                        title="PHI Exfiltration via Compromised EHR Integration",
                        description="Attackers compromise the EHR integration service to exfiltrate large amounts of patient health information.",
                        likelihood="Medium",
                        impact="Critical",
                        severity="Critical",
                        detection_strategy="Implement network traffic analysis and DLP (Data Loss Prevention) on all EHR communication.",
                        mitigation_strategy="Use strict network segmentation, DLP tools, and rate limiting for EHR API calls, plus end-to-end encryption for all PHI.",
                        ownership="Security & Clinical Informatics",
                        mapping=["STRIDE: Information Disclosure", "HIPAA Security Rule: Access Control"]
                    ),
                    ThreatItem(
                        title="Ransomware Encrypting Medical Records",
                        description="Ransomware encrypts patient records, preventing providers from accessing critical information needed for patient care.",
                        likelihood="Medium",
                        impact="Critical",
                        severity="Critical",
                        detection_strategy="Use file integrity monitoring (FIM) and monitor for unusual encryption activity.",
                        mitigation_strategy="Implement immutable, air-gapped backups, plus regular disaster recovery testing, least privilege access, and endpoint protection.",
                        ownership="Security & IT",
                        mapping=["STRIDE: Denial of Service", "HIPAA Security Rule: Contingency Planning"]
                    ),
                ]
            )
        elif scenario == "saas":
            return ThreatModelOutput(
                threat_inventory=[
                    ThreatItem(
                        title="Cross-Tenant Data Access via Vulnerable Tenant Isolation",
                        description="Attackers exploit a misconfiguration or vulnerability to access another tenant's data.",
                        likelihood="Low",
                        impact="Critical",
                        severity="Critical",
                        detection_strategy="Implement runtime vulnerability scanning and tenant isolation testing.",
                        mitigation_strategy="Use tenant-specific schemas, encryption keys, and compute resources, perform regular penetration testing focused on isolation.",
                        ownership="Security & Engineering",
                        mapping=["STRIDE: Elevation of Privilege", "OWASP Top 10: A01 Broken Access Control"]
                    ),
                    ThreatItem(
                        title="Credential Stuffing on Customer Accounts",
                        description="Attackers use credential stuffing to gain access to customer admin accounts, then steal or modify analytics data.",
                        likelihood="Medium",
                        impact="High",
                        severity="High",
                        detection_strategy="Monitor for multiple failed login attempts from unusual IPs.",
                        mitigation_strategy="Require MFA for all admin accounts, use rate limiting on login endpoints, and implement anomaly detection for login attempts.",
                        ownership="Security & Customer Success",
                        mapping=["STRIDE: Spoofing", "OWASP Top 10: A07 Identification and Authentication Failures"]
                    ),
                ]
            )
        else:
            return ThreatModelOutput(
                threat_inventory=[
                    ThreatItem(
                        title="Unauthorized Access to API",
                        description="Attackers might bypass auth to access payment data.",
                        likelihood="Low",
                        impact="Critical",
                        severity="High",
                        detection_strategy="Log and monitor all 401/403 responses.",
                        mitigation_strategy="Enforce mTLS and JWT validation.",
                        ownership="Security Team",
                        mapping=["STRIDE: Spoofing", "OWASP A1"]
                    ),
                ]
            )

    def _adrs(self, brief: str, context: dict[str, Any] | None) -> ADROutput:
        scenario = self._get_scenario(brief)
        if scenario == "fintech":
            return ADROutput(
                decision="Use tokenization service for all cardholder data storage",
                context="Need to minimize PCI DSS scope while storing payment card data.",
                alternatives_considered=["Store encrypted PANs directly in the database", "Use a third-party tokenization provider"],
                pros=["Reduced PCI scope", "Stronger security posture", "Simpler compliance audits"],
                cons=["Additional operational complexity", "Dependency on the tokenization service availability"],
                rejected_alternatives=["Store encrypted PANs directly in the database (keeps sensitive data in scope)"],
                final_recommendation="Implement a dedicated, in-house tokenization service to replace PANs with tokens before any other processing.",
                expected_consequences=["Significant reduction in PCI audit scope and cost", "Need for high-availability tokenization service"]
            )
        elif scenario == "healthcare":
            return ADROutput(
                decision="Adopt FHIR R4 standard for all EHR integrations",
                context="Need standardized integration with multiple EHR systems (Epic, Cerner, etc.) while maintaining HIPAA compliance.",
                alternatives_considered=["Build custom integrations for each EHR", "Use HL7 v2"],
                pros=["Standardized data model", "Widely adopted by major EHR vendors", "Better interoperability"],
                cons=["Some EHRs have incomplete FHIR R4 support", "Requires careful mapping of internal data models"],
                rejected_alternatives=["HL7 v2 (old, less interoperable)"],
                final_recommendation="Use FHIR R4 as the standard interface for all EHR integrations.",
                expected_consequences=["Easier integration with new EHR systems in the future", "Better data consistency across platforms"]
            )
        elif scenario == "saas":
            return ADROutput(
                decision="Implement per-tenant database schemas for strong isolation",
                context="Need strict tenant isolation to prevent cross-tenant data leaks while maintaining scalability.",
                alternatives_considered=["Single schema with tenant_id column", "Separate database per tenant"],
                pros=["Strong isolation", "Simpler security model", "Easy to move or restore individual tenants"],
                cons=["Higher operational complexity for schema migrations", "Slightly higher resource overhead"],
                rejected_alternatives=["Single schema (insufficient isolation for enterprise customers)"],
                final_recommendation="Use separate PostgreSQL schemas for each tenant, with dedicated roles and permissions.",
                expected_consequences=["Higher customer trust due to strong isolation", "Need for automated schema management tools"]
            )
        else:
            return ADROutput(
                decision="Selection of Aurora Serverless v2",
                context="Need for a relational database with auto-scaling capabilities.",
                alternatives_considered=["RDS PostgreSQL", "DynamoDB"],
                pros=["Scalability", "Pay-per-use"],
                cons=["Slightly higher cost than fixed RDS"],
                rejected_alternatives=["DynamoDB (NoSQL not suitable for transactions)"],
                final_recommendation="Adopt Aurora Serverless v2 for all regional deployments.",
                expected_consequences=["Simplified operations", "Automated backups"]
            )

    @staticmethod
    def _workspace_section(context: dict[str, Any] | None, name: str) -> dict[str, Any]:
        workspace = (context or {}).get("workspace", {})
        value = workspace.get(name, {})
        return value if isinstance(value, dict) else {}

    @staticmethod
    def _workspace_list(context: dict[str, Any] | None, name: str) -> list[Any]:
        workspace = (context or {}).get("workspace", {})
        value = workspace.get(name, [])
        return value if isinstance(value, list) else []

    @staticmethod
    def _guide_response(
        *,
        title: str,
        answer: str,
        key_points: list[str],
        citations: list[str],
        suggested_questions: list[str],
    ) -> GuideResponse:
        return GuideResponse(
            title=title,
            answer=answer,
            key_points=key_points[:4],
            citations=list(dict.fromkeys(citations)),
            suggested_questions=suggested_questions[:4],
        )

    def _guide_contextual(self, brief: str, context: dict[str, Any] | None) -> GuideResponse:
        prompt = brief.strip()
        topic = (context or {}).get("topic", prompt) or "this item"
        topic_lower = f"{topic} {prompt}".lower()

        summary = self._workspace_section(context, "run").get("summary", "")
        scores = self._workspace_section(context, "scores")
        architecture = self._workspace_section(context, "architecture")
        review = self._workspace_section(context, "review")
        risk_output = self._workspace_section(context, "risks")
        threat_output = self._workspace_section(context, "threat_modeling")
        compliance = self._workspace_section(context, "compliance")
        cost_modeling = self._workspace_section(context, "cost_modeling")
        adrs = self._workspace_list(context, "adrs")
        frameworks = self._workspace_list(context, "frameworks")

        if any(word in topic_lower for word in ["score", "health", "security", "reliability", "scalability", "maintainability"]):
            sorted_scores = sorted(
                ((name.replace("_", " ").title(), value) for name, value in scores.items() if isinstance(value, int | float)),
                key=lambda item: item[1],
            )
            weakest = [f"{name}: {value}/100" for name, value in sorted_scores[:2]]
            strongest = [f"{name}: {value}/100" for name, value in sorted_scores[-2:]][::-1]
            return self._guide_response(
                title=f"Explaining {topic}",
                answer=(
                    f"{topic} is a grounded architecture signal for the current project, not a standalone verdict. "
                    f"It reflects the latest review outputs and should be read alongside the underlying risks, recommendations, and trade-offs."
                ),
                key_points=weakest + strongest + ([summary] if summary else []),
                citations=["Architecture Review", "Workflow Summary"],
                suggested_questions=[
                    "What is pulling this score down the most?",
                    "Which recommendation would improve this score fastest?",
                    "How does this score affect deployment risk?",
                ],
            )

        if any(word in topic_lower for word in ["cost", "estimate", "monthly", "spend"]):
            estimates = cost_modeling.get("estimates", [])
            estimate = estimates[0] if estimates else {}
            breakdown = estimate.get("breakdown", {})
            drivers = estimate.get("cost_drivers", [])
            return self._guide_response(
                title=f"Explaining {topic}",
                answer=(
                    f"The current estimate is based on the latest solution shape in the workspace. "
                    f"{estimate.get('provider', 'Primary cloud')} is projected at ${estimate.get('monthly_total', 0):,.0f} per month "
                    f"because compute, managed services, and storage dominate the modeled footprint."
                ),
                key_points=[
                    f"Compute: ${breakdown.get('compute', 0):,.0f}/mo",
                    f"Managed services: ${breakdown.get('managed_services', 0):,.0f}/mo",
                    f"Storage + networking: ${breakdown.get('storage', 0) + breakdown.get('networking', 0):,.0f}/mo",
                    *(drivers[:1] if drivers else ["Cost tracks the current recommended deployment model."]),
                ],
                citations=["Cost Modeling", "Architecture Review"],
                suggested_questions=[
                    "Which cost driver should we optimize first?",
                    "How would the cost change with a simpler architecture?",
                    "What trade-offs come with the cheaper option?",
                ],
            )

        if any(word in topic_lower for word in ["risk", "threat", "security finding"]):
            risks = risk_output.get("risks", [])
            threats = threat_output.get("threat_inventory", [])
            top_risk = risks[0] if risks else {}
            top_threat = threats[0] if threats else {}
            answer = top_risk.get("mitigation") or top_threat.get("mitigation_strategy") or "This item needs a mitigation plan tied to the current design."
            return self._guide_response(
                title=f"Explaining {topic}",
                answer=(
                    f"This finding matters because it can directly affect delivery confidence, security posture, or operational resilience. "
                    f"The current workspace points to {top_risk.get('title') or top_threat.get('title') or 'a meaningful delivery concern'} as the main issue."
                ),
                key_points=[
                    top_risk.get("title") or top_threat.get("title") or "Primary concern identified in the latest run.",
                    top_risk.get("mitigation") or top_threat.get("mitigation_strategy") or answer,
                    top_threat.get("mapping", ["Mapped to STRIDE/OWASP controls."])[0] if top_threat else "Review security controls against the threat model.",
                ],
                citations=["Risk Register", "Threat Model"],
                suggested_questions=[
                    "What is the highest deployment risk?",
                    "Which control reduces this risk the most?",
                    "How does this affect compliance readiness?",
                ],
            )

        if any(word in topic_lower for word in ["adr", "decision", "alternative"]):
            adr = adrs[0] if adrs else {}
            return self._guide_response(
                title=f"Explaining {topic}",
                answer=(
                    f"This decision is grounded in the current architecture and the alternatives considered for the project. "
                    f"The workspace recommends {adr.get('decision', 'the current option')} because it best balances delivery, cost, and operational fit."
                ),
                key_points=[
                    adr.get("context", "Decision context comes from the latest architecture analysis."),
                    adr.get("final_recommendation", "Recommendation remains aligned to the current project goals."),
                    *(adr.get("alternatives_considered", [])[:2] or ["Alternatives were evaluated before recommending the current direction."]),
                ],
                citations=["ADR", "Architecture Alternatives"],
                suggested_questions=[
                    "What alternatives were considered?",
                    "Why was this option preferred?",
                    "What consequences should we plan for?",
                ],
            )

        if any(word in topic_lower for word in ["compliance", "control", "finding"]):
            framework = (compliance.get("frameworks") or [{}])[0]
            gaps = framework.get("gaps", [])
            recommendations = framework.get("recommendations", [])
            return self._guide_response(
                title=f"Explaining {topic}",
                answer=(
                    f"This compliance view is derived from the frameworks attached to the project and the current architecture and risk outputs. "
                    f"It highlights where the design already aligns and where evidence or controls are still missing."
                ),
                key_points=[
                    f"Frameworks in scope: {', '.join(frameworks) or framework.get('name', 'None specified')}",
                    *(gaps[:2] or ["No major gaps were surfaced in the latest pass."]),
                    *(recommendations[:1] or ["Use this finding to prioritize the next control improvement."]),
                ],
                citations=["Compliance Assessment", "Project Frameworks"],
                suggested_questions=[
                    "Which compliance requirement affects this design most?",
                    "What evidence is missing for review?",
                    "Which gap should we remediate first?",
                ],
            )

        services = architecture.get("services", [])
        improvements = review.get("recommended_improvements", [])
        return self._guide_response(
            title=f"Explaining {topic}",
            answer=(
                f"This explanation is grounded in the current project artifacts and latest workflow outputs. "
                f"It should be used to clarify the architecture, not replace the workspace itself."
            ),
            key_points=[
                summary or "Use the latest workflow run to interpret this item in project context.",
                f"Architecture currently models {len(services)} services.",
                *(improvements[:2] or ["Recommended improvements are captured in the architecture review."]),
            ],
            citations=["Project Brief", "Workflow Summary"],
            suggested_questions=[
                "Why was this architecture recommended?",
                "What is the biggest deployment risk?",
                "Which artifact should I review next?",
            ],
        )

    def _guide_project_query(self, brief: str, context: dict[str, Any] | None) -> GuideResponse:
        question = brief.strip()
        question_lower = question.lower()

        project = self._workspace_section(context, "project")
        run = self._workspace_section(context, "run")
        requirements = self._workspace_section(context, "requirements")
        architecture = self._workspace_section(context, "architecture")
        risk_output = self._workspace_section(context, "risks")
        threat_output = self._workspace_section(context, "threat_modeling")
        compliance = self._workspace_section(context, "compliance")
        cost_modeling = self._workspace_section(context, "cost_modeling")
        adrs = self._workspace_list(context, "adrs")
        alternatives = self._workspace_list(context, "alternatives")
        demo_scenario = self._workspace_section(context, "demo_scenario")

        if demo_scenario and any(word in question_lower for word in ["demo", "scenario", "example", "showcase", "explain this"]):
            return self._guide_response(
                title=f"Explaining {demo_scenario.get('title', project.get('name', 'demo scenario'))}",
                answer=(
                    f"{demo_scenario.get('title', 'This demo scenario')} is a curated solution engineering example designed to demonstrate how Metis "
                    f"analyzes a realistic architecture problem from requirements through risks, compliance, cost, ADRs, and delivery outputs."
                ),
                key_points=[
                    demo_scenario.get("subtitle", "A scenario grounded in real-world architecture concerns."),
                    demo_scenario.get("description", "Use this scenario to explore the full Metis workflow."),
                    f"Frameworks in scope: {', '.join(project.get('frameworks', [])) or 'Scenario tags define the main review focus.'}",
                    "Launch the demo project to generate a full workspace with architecture, risks, compliance, cost, and ADR outputs.",
                ],
                citations=["Demo Scenario", "Scenario Requirements"],
                suggested_questions=[
                    "What architecture is this demo likely to recommend?",
                    "Which risks are most important in this scenario?",
                    "Which compliance requirements shape this design?",
                ],
            )

        if any(word in question_lower for word in ["microservice", "microservices", "architecture", "services", "topology"]):
            services = architecture.get("services", [])
            return self._guide_response(
                title="Project architecture explanation",
                answer=(
                    f"The current project direction favors a service-oriented architecture because the workspace breaks the system into "
                    f"{len(services)} distinct responsibilities and ties them to scale, traceability, and controlled delivery."
                ),
                key_points=[
                    *(item.get("name", "Unnamed service") for item in services[:3]),
                    architecture.get("deployment_model", "Deployment model follows the architecture output."),
                    architecture.get("scaling_strategy", "Scaling strategy is defined in the architecture output."),
                ],
                citations=["Architecture Output", "Requirements"],
                suggested_questions=[
                    "What is the biggest deployment risk?",
                    "What alternatives were considered?",
                    "How does this affect cost?",
                ],
            )

        if any(word in question_lower for word in ["risk", "deployment risk", "biggest risk", "threat"]):
            risks = risk_output.get("risks", [])
            threats = threat_output.get("threat_inventory", [])
            top_risk = risks[0] if risks else {}
            top_threat = threats[0] if threats else {}
            return self._guide_response(
                title="Highest project risk",
                answer=(
                    f"The biggest near-term risk is {top_risk.get('title') or top_threat.get('title') or 'the lack of a completed workflow review'}. "
                    f"It matters because it can slow delivery, weaken confidence in the recommendation, or create exposure at deployment time."
                ),
                key_points=[
                    top_risk.get("mitigation") or top_threat.get("mitigation_strategy") or "Capture a mitigation plan before release approval.",
                    top_risk.get("severity", "High"),
                    top_threat.get("mapping", ["Threat mapping should be reviewed."])[0] if top_threat else "Risk register should be reviewed with stakeholders.",
                ],
                citations=["Risk Register", "Threat Model", "Workflow Summary"],
                suggested_questions=[
                    "Which control reduces this risk first?",
                    "How does this risk affect compliance?",
                    "What decision should we revisit because of this risk?",
                ],
            )

        if any(word in question_lower for word in ["compliance", "control", "requirement", "regulatory"]):
            frameworks = project.get("frameworks", [])
            framework = (compliance.get("frameworks") or [{}])[0]
            return self._guide_response(
                title="Compliance impact on this project",
                answer=(
                    f"The main compliance pressures come from {', '.join(frameworks) or framework.get('name', 'the selected project frameworks')}. "
                    f"These requirements shape architecture choices, evidence collection, and the order of mitigation work."
                ),
                key_points=[
                    *(framework.get("controls", [])[:2] or ["Review control coverage against the current design."]),
                    *(framework.get("gaps", [])[:2] or ["No major gaps were surfaced in the latest pass."]),
                ],
                citations=["Compliance Assessment", "Project Frameworks"],
                suggested_questions=[
                    "Which compliance gap should we close first?",
                    "What evidence is missing for audit review?",
                    "How do these controls affect the architecture?",
                ],
            )

        if any(word in question_lower for word in ["alternative", "considered", "why was", "recommend", "recommended"]):
            adr = adrs[0] if adrs else {}
            alternative = alternatives[0] if alternatives else {}
            return self._guide_response(
                title="Recommendation rationale",
                answer=(
                    f"The current recommendation reflects the best trade-off available in the workspace between delivery speed, scalability, and operational burden. "
                    f"It aligns the architecture output with the recorded decision rationale."
                ),
                key_points=[
                    alternative.get("description", "The recommended option is optimized for the current project constraints."),
                    adr.get("final_recommendation", "See the ADR for the final recommendation."),
                    *(adr.get("alternatives_considered", [])[:2] or ["Alternative options were reviewed before selection."]),
                ],
                citations=["Architecture Alternatives", "ADR"],
                suggested_questions=[
                    "What would make us choose a different option?",
                    "What are the consequences of this decision?",
                    "How does this recommendation affect cost?",
                ],
            )

        if any(word in question_lower for word in ["cost", "monthly", "spend", "budget"]):
            estimates = cost_modeling.get("estimates", [])
            estimate = estimates[0] if estimates else {}
            return self._guide_response(
                title="Project cost explanation",
                answer=(
                    f"The current model projects approximately ${estimate.get('monthly_total', 0):,.0f} per month for the primary cloud option. "
                    f"That estimate follows the architecture currently under review rather than a generic reference design."
                ),
                key_points=[
                    *(estimate.get("cost_drivers", [])[:2] or ["Compute and managed services are the main drivers."]),
                    *(estimate.get("optimization_opportunities", [])[:2] or ["Optimization opportunities depend on the selected architecture option."]),
                ],
                citations=["Cost Modeling", "Architecture Output"],
                suggested_questions=[
                    "What trade-offs come with the cheaper option?",
                    "Which service contributes most to cost?",
                    "How would multi-region affect the estimate?",
                ],
            )

        functional_requirements = requirements.get("functional_requirements", [])
        return self._guide_response(
            title="Project-aware guidance",
            answer=(
                f"This answer is grounded in the current project brief, frameworks, and latest generated artifacts for {project.get('name', 'this project')}. "
                f"If you need a more specific answer, ask about a score, risk, ADR, compliance impact, or cost driver."
            ),
            key_points=[
                run.get("summary", "No completed workflow summary is available yet."),
                *(functional_requirements[:2] or ["Requirements will become more specific after a workflow run."]),
                f"Frameworks in scope: {', '.join(project.get('frameworks', [])) or 'None specified'}",
            ],
            citations=["Project Brief", "Workflow Summary", "Requirements"],
            suggested_questions=[
                "What is the biggest deployment risk?",
                "Why was this architecture recommended?",
                "Which compliance requirements affect this design?",
            ],
        )

    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> tuple[BaseModel, dict[str, Any]]:
        mapping = {
            "requirements": self._requirements,
            "architecture": self._architecture,
            "review": self._review,
            "alternatives": self._alternatives,
            "cost_modeling": self._cost_modeling,
            "threat_modeling": self._threat_modeling,
            "adrs": self._adrs,
            "guide_contextual": self._guide_contextual,
            "guide_project_query": self._guide_project_query,
            "risks": self._risks,
            "compliance": self._compliance,
            "delivery": self._delivery,
        }
        if task_name in {"architecture", "compliance", "review", "alternatives", "cost_modeling", "threat_modeling", "adrs", "guide_contextual", "guide_project_query"}:
            value = mapping[task_name](brief, context)
        elif task_name == "delivery":
            value = mapping[task_name](context)
        else:
            value = mapping[task_name](brief)
        
        return response_model.model_validate(value), {
            "provider_name": self.provider_name,
            "token_count": {"input": 0, "output": 0},
        }


class JSONHttpProvider(BaseProvider):
    provider_name = "generic"

    async def _request(self, body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        raise NotImplementedError

    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> tuple[BaseModel, dict[str, Any]]:
        if task_name.startswith("guide_"):
            system_prompt = (
                "You are Metis Guide, an intelligence layer inside a solution engineering workspace. "
                "Ground every answer only in the provided project and workflow context. "
                "Do not behave like a general-purpose chatbot. "
                "If the context is missing, say that directly instead of inventing details. "
                "Return only valid JSON matching the requested schema."
            )
        else:
            system_prompt = (
                "You are Metis, a solution engineering system. "
                "Return only valid JSON matching the requested schema."
            )
        request_body = {
            "task_name": task_name,
            "schema": response_model.model_json_schema(),
            "brief": brief,
            "context": context or {},
            "system_prompt": system_prompt,
        }
        raw, metadata = await self._request(request_body)
        parsed = json.loads(raw)
        return response_model.model_validate(parsed), {
            "provider_name": self.provider_name,
            "token_count": metadata.get("token_count"),
        }


class OpenAIProvider(JSONHttpProvider):
    provider_name = "openai"

    async def _request(self, body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        api_key = decrypt(self.config.encrypted_api_key) if self.config else settings.openai_api_key
        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        model_name = self.config.model_name if self.config and self.config.model_name else "gpt-4o-mini"
        payload = {
            "model": model_name,
            "messages": [
                {"role": "system", "content": body["system_prompt"]},
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}"
                    ),
                },
            ],
            "response_format": {"type": "json_object"},
        }
        endpoint = self.config.endpoint_url if self.config and self.config.endpoint_url else "https://api.openai.com/v1/chat/completions"
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(endpoint, headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            usage = data.get("usage", {})
            return data["choices"][0]["message"]["content"], {
                "token_count": {
                    "input": usage.get("prompt_tokens", 0),
                    "output": usage.get("completion_tokens", 0),
                }
            }


class AnthropicProvider(JSONHttpProvider):
    provider_name = "anthropic"

    async def _request(self, body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        api_key = decrypt(self.config.encrypted_api_key) if self.config else settings.anthropic_api_key
        headers = {
            "x-api-key": api_key or "",
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        model_name = self.config.model_name if self.config and self.config.model_name else "claude-3-5-sonnet-latest"
        payload = {
            "model": model_name,
            "max_tokens": 4096,
            "system": body["system_prompt"],
            "messages": [
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                        "Return only JSON."
                    ),
                }
            ],
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            response.raise_for_status()
            data = response.json()
            usage = data.get("usage", {})
            return data["content"][0]["text"], {
                "token_count": {
                    "input": usage.get("input_tokens", 0),
                    "output": usage.get("output_tokens", 0),
                }
            }


class GeminiProvider(JSONHttpProvider):
    provider_name = "gemini"

    async def _request(self, body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        api_key = decrypt(self.config.encrypted_api_key) if self.config else settings.gemini_api_key
        params = {"key": api_key or ""}
        model_name = self.config.model_name if self.config and self.config.model_name else "gemini-1.5-pro"
        payload = {
            "contents": [
                {
                    "parts": [
                        {
                            "text": (
                                f"{body['system_prompt']}\n\n"
                                f"Task: {body['task_name']}\n"
                                f"Brief:\n{body['brief']}\n\n"
                                f"Context:\n{json.dumps(body['context'])}\n\n"
                                f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                                "Return only JSON."
                            )
                        }
                    ]
                }
            ]
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent",
                params=params,
                json=payload,
            )
            response.raise_for_status()
            data = response.json()
            usage = data.get("usageMetadata", {})
            return data["candidates"][0]["content"]["parts"][0]["text"], {
                "token_count": {
                    "input": usage.get("promptTokenCount", 0),
                    "output": usage.get("candidatesTokenCount", 0),
                }
            }


class OllamaProvider(JSONHttpProvider):
    provider_name = "ollama"

    async def _request(self, body: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        model_name = self.config.model_name if self.config and self.config.model_name else "llama3.1"
        payload = {
            "model": model_name,
            "stream": False,
            "messages": [
                {"role": "system", "content": body["system_prompt"]},
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                        "Return only JSON."
                    ),
                },
            ],
        }
        base_url = self.config.endpoint_url if self.config and self.config.endpoint_url else getattr(settings, "ollama_base_url", "http://localhost:11434")
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(f"{base_url}/api/chat", json=payload)
            response.raise_for_status()
            data = response.json()
            return data["message"]["content"], {
                "token_count": {
                    "input": data.get("prompt_eval_count", 0),
                    "output": data.get("eval_count", 0),
                }
            }


class ProviderResolver:
    def __init__(self, db: Session):
        self.db = db

    def resolve(self, is_demo: bool = False) -> BaseProvider:
        if is_demo:
            return DeterministicProvider()
            
        configs = self.db.scalars(select(ProviderConfiguration).order_by(ProviderConfiguration.created_at.desc())).all()
        byok = next((c for c in configs if c.provider_type == "byok"), None)
        local = next((c for c in configs if c.provider_type == "local"), None)
        system = next((c for c in configs if c.provider_type == "system"), None)

        active_config = byok or local or system

        if active_config:
            if active_config.provider_name == "ollama":
                return OllamaProvider(config=active_config)
            elif active_config.provider_name == "openai" or active_config.provider_name == "generic":
                return OpenAIProvider(config=active_config)
            elif active_config.provider_name == "anthropic":
                return AnthropicProvider(config=active_config)
            elif active_config.provider_name == "gemini":
                return GeminiProvider(config=active_config)

        # Fallback to deterministic
        return DeterministicProvider()


async def generate_or_fallback(
    *,
    db: Session,
    task_name: str,
    brief: str,
    response_model: type[BaseModel],
    context: dict[str, Any] | None = None,
    is_demo: bool = False,
) -> tuple[BaseModel, dict[str, Any]]:
    resolver = ProviderResolver(db)
    provider = resolver.resolve(is_demo=is_demo)
    try:
        return await provider.generate_structured(
            task_name=task_name,
            brief=brief,
            response_model=response_model,
            context=context,
        )
    except Exception as e:
        print(f"Provider failed: {e}")
        if isinstance(provider, DeterministicProvider):
            raise
        fallback = DeterministicProvider()
        return await fallback.generate_structured(
            task_name=task_name,
            brief=brief,
            response_model=response_model,
            context=context,
        )
