from app.schemas.domain import DemoScenario

DEMO_SCENARIOS: list[DemoScenario] = [
    DemoScenario(
        id="fintech-payments-1",
        title="Benchmark Scenario 1",
        subtitle="FinTech / Payments",
        description="Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime. N...",
        requirements_text="""
Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime. Needs to handle real-time fraud detection.
""",
        tags=["FinTech / Payments"],
    ),
    DemoScenario(
        id="fintech-payments-2",
        title="Benchmark Scenario 2",
        subtitle="FinTech / Payments",
        description="Design a cross-border remittance system supporting 15 currencies. Must integrate with legacy banking...",
        requirements_text="""
Design a cross-border remittance system supporting 15 currencies. Must integrate with legacy banking mainframes via SFTP while providing a modern REST API to mobile clients.
""",
        tags=["FinTech / Payments"],
    ),
    DemoScenario(
        id="fintech-payments-3",
        title="Benchmark Scenario 3",
        subtitle="FinTech / Payments",
        description="Create a cryptocurrency wallet backend supporting Bitcoin and Ethereum. Must include cold-storage mu...",
        requirements_text="""
Create a cryptocurrency wallet backend supporting Bitcoin and Ethereum. Must include cold-storage multi-sig workflows and sub-second transaction broadcasting.
""",
        tags=["FinTech / Payments"],
    ),
    DemoScenario(
        id="fintech-payments-4",
        title="Benchmark Scenario 4",
        subtitle="FinTech / Payments",
        description="We need a stock trading execution engine for retail investors. Must support 50,000 concurrent websoc...",
        requirements_text="""
We need a stock trading execution engine for retail investors. Must support 50,000 concurrent websocket connections for live ticker data and ensure strict FIFO ordering of trades.
""",
        tags=["FinTech / Payments"],
    ),
    DemoScenario(
        id="healthcare-5",
        title="Benchmark Scenario 5",
        subtitle="Healthcare",
        description="Build a HIPAA-compliant patient portal for 500 hospitals across the US. Must allow patients to view ...",
        requirements_text="""
Build a HIPAA-compliant patient portal for 500 hospitals across the US. Must allow patients to view lab results securely and book appointments.
""",
        tags=["Healthcare"],
    ),
    DemoScenario(
        id="healthcare-6",
        title="Benchmark Scenario 6",
        subtitle="Healthcare",
        description="Design an IoT data ingestion platform for wearable medical devices. Needs to process continuous hear...",
        requirements_text="""
Design an IoT data ingestion platform for wearable medical devices. Needs to process continuous heart rate data for 100,000 patients and trigger emergency alerts if anomalies are detected.
""",
        tags=["Healthcare"],
    ),
    DemoScenario(
        id="healthcare-7",
        title="Benchmark Scenario 7",
        subtitle="Healthcare",
        description="Create an AI-assisted radiology imaging database. Must store 50TB of DICOM images per month securely...",
        requirements_text="""
Create an AI-assisted radiology imaging database. Must store 50TB of DICOM images per month securely and allow doctors to query historical records with sub-second latency.
""",
        tags=["Healthcare"],
    ),
    DemoScenario(
        id="healthcare-8",
        title="Benchmark Scenario 8",
        subtitle="Healthcare",
        description="Develop a telemedicine video consultation platform. Needs end-to-end encryption, integration with in...",
        requirements_text="""
Develop a telemedicine video consultation platform. Needs end-to-end encryption, integration with insurance claims systems, and fallback mechanisms for poor internet connections.
""",
        tags=["Healthcare"],
    ),
    DemoScenario(
        id="e-commerce-retail-9",
        title="Benchmark Scenario 9",
        subtitle="E-Commerce & Retail",
        description="Build an online marketplace supporting 50,000 concurrent users. Must handle Black Friday traffic spi...",
        requirements_text="""
Build an online marketplace supporting 50,000 concurrent users. Must handle Black Friday traffic spikes without going down, specifically isolating the checkout service from the browse service.
""",
        tags=["E-Commerce & Retail"],
    ),
    DemoScenario(
        id="e-commerce-retail-10",
        title="Benchmark Scenario 10",
        subtitle="E-Commerce & Retail",
        description="Design a global inventory synchronization system for a retailer with 2,000 physical stores and an on...",
        requirements_text="""
Design a global inventory synchronization system for a retailer with 2,000 physical stores and an online presence. Must ensure eventual consistency is resolved within 5 minutes to prevent overselling.
""",
        tags=["E-Commerce & Retail"],
    ),
    DemoScenario(
        id="e-commerce-retail-11",
        title="Benchmark Scenario 11",
        subtitle="E-Commerce & Retail",
        description="Create a personalized recommendation engine for an e-commerce site with 10 million SKUs. Needs to up...",
        requirements_text="""
Create a personalized recommendation engine for an e-commerce site with 10 million SKUs. Needs to update recommendations in real-time based on user clickstreams.
""",
        tags=["E-Commerce & Retail"],
    ),
    DemoScenario(
        id="e-commerce-retail-12",
        title="Benchmark Scenario 12",
        subtitle="E-Commerce & Retail",
        description="Build a headless commerce backend serving a Next.js frontend and native iOS app. Needs lightning-fas...",
        requirements_text="""
Build a headless commerce backend serving a Next.js frontend and native iOS app. Needs lightning-fast product catalog queries and robust webhook integrations for third-party logistics (3PL).
""",
        tags=["E-Commerce & Retail"],
    ),
    DemoScenario(
        id="enterprise-saas-13",
        title="Benchmark Scenario 13",
        subtitle="Enterprise SaaS",
        description="Build a B2B CRM platform for enterprise customers. Must support strict multi-tenancy, Role-Based Acc...",
        requirements_text="""
Build a B2B CRM platform for enterprise customers. Must support strict multi-tenancy, Role-Based Access Control (RBAC), and Single Sign-On (SAML/OIDC) for Fortune 500 clients.
""",
        tags=["Enterprise SaaS"],
    ),
    DemoScenario(
        id="enterprise-saas-14",
        title="Benchmark Scenario 14",
        subtitle="Enterprise SaaS",
        description="Design a distributed document collaboration tool similar to Google Docs. Needs Operational Transform...",
        requirements_text="""
Design a distributed document collaboration tool similar to Google Docs. Needs Operational Transformation (OT) or CRDTs to resolve conflicting edits in real-time.
""",
        tags=["Enterprise SaaS"],
    ),
    DemoScenario(
        id="enterprise-saas-15",
        title="Benchmark Scenario 15",
        subtitle="Enterprise SaaS",
        description="Create an automated marketing email platform. Must reliably dispatch 10 million emails per day, trac...",
        requirements_text="""
Create an automated marketing email platform. Must reliably dispatch 10 million emails per day, track open/click rates asynchronously, and automatically handle bounces/spam complaints.
""",
        tags=["Enterprise SaaS"],
    ),
    DemoScenario(
        id="enterprise-saas-16",
        title="Benchmark Scenario 16",
        subtitle="Enterprise SaaS",
        description="Develop a workforce management scheduling system. Needs to solve complex constraint algorithms for e...",
        requirements_text="""
Develop a workforce management scheduling system. Needs to solve complex constraint algorithms for employee shifts while keeping the UI responsive.
""",
        tags=["Enterprise SaaS"],
    ),
    DemoScenario(
        id="data-platforms-internal-systems-17",
        title="Benchmark Scenario 17",
        subtitle="Data Platforms & Internal Systems",
        description="Build a real-time analytics platform processing 10 million events per minute. Needs to aggregate dat...",
        requirements_text="""
Build a real-time analytics platform processing 10 million events per minute. Needs to aggregate data into dashboards for business analysts while retaining raw data in a data lake.
""",
        tags=["Data Platforms & Internal Systems"],
    ),
    DemoScenario(
        id="data-platforms-internal-systems-18",
        title="Benchmark Scenario 18",
        subtitle="Data Platforms & Internal Systems",
        description="Design a central identity and authentication broker for a corporate intranet with 30 legacy applicat...",
        requirements_text="""
Design a central identity and authentication broker for a corporate intranet with 30 legacy applications. Must seamlessly upgrade users from LDAP to modern OAuth2.
""",
        tags=["Data Platforms & Internal Systems"],
    ),
    DemoScenario(
        id="data-platforms-internal-systems-19",
        title="Benchmark Scenario 19",
        subtitle="Data Platforms & Internal Systems",
        description="Create a global content delivery and caching architecture for a streaming video service. Needs to mi...",
        requirements_text="""
Create a global content delivery and caching architecture for a streaming video service. Needs to minimize origin server load and reduce latency for users in remote regions.
""",
        tags=["Data Platforms & Internal Systems"],
    ),
    DemoScenario(
        id="data-platforms-internal-systems-20",
        title="Benchmark Scenario 20",
        subtitle="Data Platforms & Internal Systems",
        description="Build an internal developer platform (IDP). Needs to automate the provisioning of AWS infrastructure...",
        requirements_text="""
Build an internal developer platform (IDP). Needs to automate the provisioning of AWS infrastructure using GitOps principles and provide a self-service catalog for engineers.
""",
        tags=["Data Platforms & Internal Systems"],
    ),
]

def get_demo_scenario_by_id(id: str) -> DemoScenario | None:
    return next((s for s in DEMO_SCENARIOS if s.id == id), None)
