from app.schemas.domain import DemoScenario

# Specialized FinTech demo scenarios
# Metis now focuses on FinTech as its primary vertical
DEMO_SCENARIOS: list[DemoScenario] = [
    DemoScenario(
        id="fintech-payments-1",
        title="PCI-Compliant Digital Payments Platform",
        subtitle="FinTech / Payments",
        description="Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime. Includes real-time fraud detection, tokenization, and immutable ledger.",
        requirements_text="""
Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime. Needs to handle real-time fraud detection, tokenization of cardholder data, and maintain an immutable transaction ledger for audit compliance.
""",
        tags=["FinTech / Payments"],
        show_first=True,
    ),
    DemoScenario(
        id="fintech-payments-2",
        title="Cross-Border Remittance System",
        subtitle="FinTech / Payments",
        description="Design a cross-border remittance system supporting 15 currencies. Integrates with legacy banking mainframes via SFTP while providing modern REST API to mobile clients.",
        requirements_text="""
Design a cross-border remittance system supporting 15 currencies across US, EU, and APAC regions. Must integrate with legacy banking mainframes via SFTP while providing a modern REST API to mobile clients with real-time FX rates.
""",
        tags=["FinTech / Payments"],
    ),
    DemoScenario(
        id="fintech-payments-3",
        title="Cryptocurrency Wallet Backend",
        subtitle="FinTech / Crypto",
        description="Create a cryptocurrency wallet backend supporting Bitcoin and Ethereum. Includes cold-storage multi-sig workflows and sub-second transaction broadcasting.",
        requirements_text="""
Create a cryptocurrency wallet backend supporting Bitcoin and Ethereum blockchains. Must include cold-storage multi-sig workflows for institutional custody, sub-second transaction broadcasting, and real-time balance tracking across multiple wallets.
""",
        tags=["FinTech / Crypto"],
    ),
    DemoScenario(
        id="fintech-trading-4",
        title="Stock Trading Execution Engine",
        subtitle="FinTech / Trading",
        description="Build a stock trading execution engine for retail investors. Supports 50,000 concurrent websocket connections for live ticker data with strict FIFO ordering.",
        requirements_text="""
We need a stock trading execution engine for retail investors handling US equities. Must support 50,000 concurrent websocket connections for live ticker data, ensure strict FIFO ordering of trades, and integrate with clearing houses for settlement.
""",
        tags=["FinTech / Trading"],
    ),
    DemoScenario(
        id="fintech-lending-5",
        title="Digital Lending Platform",
        subtitle="FinTech / Lending",
        description="Build an automated lending platform with credit scoring, loan origination, and compliance reporting. Must support fair lending regulations and audit trails.",
        requirements_text="""
Build a digital lending platform that automates credit scoring, loan origination, and servicing. Must comply with fair lending regulations (ECOA), maintain complete audit trails for regulatory reporting, and integrate with credit bureaus for real-time scoring.
""",
        tags=["FinTech / Lending"],
    ),
    DemoScenario(
        id="fintech-insurance-6",
        title="Insurance Claims Processing System",
        subtitle="FinTech / Insurance",
        description="Design an insurance claims processing system with AI-assisted fraud detection, automated workflow, and regulatory reporting for multiple jurisdictions.",
        requirements_text="""
Design an insurance claims processing system for property and casualty insurance. Must include AI-assisted fraud detection, automated adjudication workflows, multi-jurisdictional regulatory reporting, and integration with external adjuster systems.
""",
        tags=["FinTech / Insurance"],
    ),
]

def get_demo_scenario_by_id(id: str) -> DemoScenario | None:
    return next((s for s in DEMO_SCENARIOS if s.id == id), None)
