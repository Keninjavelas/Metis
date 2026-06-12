from app.schemas.domain import DemoScenario


DEMO_SCENARIOS: list[DemoScenario] = [
    DemoScenario(
        id="fintech-payment-gateway",
        title="FinTech Payment Gateway",
        subtitle="PCI-DSS • Fraud Detection • Scale",
        description="Showcases architecture, threat modeling, compliance, cost analysis, and ADR generation for a high-risk fintech use case.",
        requirements_text="""
AcmePay
500k users
Payment processing
Fraud detection
PCI-DSS
99.95% uptime
Multi-region deployment

## Description
AcmePay is a fintech startup building a modern payment gateway for online merchants and marketplaces.

## Requirements
- PCI DSS Level 1 compliance (cardholder data processing).
- Payment flows for credit/debit cards, ACH transfers, and alternative methods.
- Real-time fraud detection and alerting.
- Customer portal for transaction history and management.
- Admin analytics dashboard for platform performance and risk.
- 500,000 registered users target in Year 1.
- 99.95% service availability objective.
- Primary deployment on AWS with multi-region failover.
""",
        tags=["PCI-DSS", "FinTech", "Fraud", "Multi-Region"],
        show_first=True,
    ),
    DemoScenario(
        id="healthcare-patient-platform",
        title="Healthcare Patient Platform",
        subtitle="HIPAA • PHI • Governance",
        description="Demonstrates compliance analysis, risk assessment, traceability, and governance for a healthcare patient engagement product.",
        requirements_text="""
Patient engagement platform
Appointment scheduling
Medical records integration
HIPAA compliance
Sensitive data handling

## Description
CareFlow is a platform that helps patients and providers manage appointments, medical records, and secure communication.

## Requirements
- HIPAA compliance for Protected Health Information (PHI).
- Secure messaging between providers and patients.
- Integration with EHR (Electronic Health Record) systems.
- Appointment scheduling and reminders via email and SMS.
- Patient portal with access to medical records, prescriptions, and billing history.
- Role-based access for patients, providers, admins, and staff.
- Audit logging for all access to sensitive data.
- Strict data residency in US-based regions.
""",
        tags=["HIPAA", "Healthcare", "PHI", "Audit"],
    ),
    DemoScenario(
        id="saas-analytics-platform",
        title="SaaS Analytics Platform",
        subtitle="Multi-Tenant • Scale • Cost",
        description="Highlights alternative architectures, scalability tradeoffs, cost optimization, and delivery planning for a B2B analytics product.",
        requirements_text="""
Multi-tenant analytics platform
100 enterprise customers
Real-time dashboards
Data warehouse
Global scale

## Description
InsightHub is a multi-tenant SaaS platform providing business intelligence and real-time analytics dashboards to enterprise customers.

## Requirements
- 100 initial enterprise customers, with 1000 as Year 2 target.
- Multi-tenant isolation of customer data and compute.
- Real-time dashboarding with sub-second query latency for key metrics.
- Data warehouse integration (supports both AWS and GCP options).
- API access for customer integrations.
- Role-based access controls for team members within each tenant.
- Global region support (APAC, EMEA, North America).
- Cost-aware architecture that scales with customer growth.
""",
        tags=["Multi-Tenant", "Analytics", "Scale", "Cost"],
    ),
]

def get_demo_scenario_by_id(id: str) -> DemoScenario | None:
    return next((s for s in DEMO_SCENARIOS if s.id == id), None)
