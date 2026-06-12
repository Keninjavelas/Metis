# Metis Traceability Rules

The most critical differentiator of the Metis platform is **Determinism through Traceability**. 
Every downstream architectural decision, risk, compliance control, and delivery epic MUST be explicitly traceable to an upstream requirement. 

We enforce this by requiring agents to embed a `[Trace: ID]` suffix in their outputs.

## Traceability Chain

### Stage 1: Requirements Extraction
The Requirements Agent establishes the foundational identifiers.
- Functional Requirements must be prefixed with `[REQ-1]`, `[REQ-2]`, etc.
- Non-Functional Requirements must be prefixed with `[NFR-1]`, `[NFR-2]`, etc.
- Constraints must be prefixed with `[CON-1]`, `[CON-2]`, etc.

### Stage 2: Architecture
The Architecture Agent generates services and scaling strategies.
- Every Service MUST map to a Functional Requirement.
  *Example:* `"responsibility": "Terminates TLS and captures PCI data. [Trace: REQ-1]"`
- The Scaling Strategy MUST map to a Non-Functional Requirement.
  *Example:* `"scaling_strategy": "Multi-AZ active-active deployment. [Trace: NFR-1]"`
- Architecture IDs (`SVC-1`, `SVC-2`) are established here.

### Stage 3: Risk Assessment
The Risk Agent identifies failure modes.
- Every Risk MUST map to an Architecture Component (e.g., `SVC-1`) or a specific Requirement.
- Every Mitigation MUST explicitly reference the component it modifies.
  *Example:* `"mitigation": "Implement Multi-Region failover for the Payment Gateway. [Trace: NFR-1, SVC-1]"`
- Risk IDs (`RSK-1`, `RSK-2`) are established here.

### Stage 4: Compliance
The Compliance Agent assesses regulatory gaps.
- Every Gap or Recommendation MUST map to a Risk, Service, or Requirement.
  *Example:* `"recommendations": ["Deploy AWS WAF with PCI ruleset in front of Payment Gateway. [Trace: REQ-2, RSK-2]"]`
- Control IDs (`CTL-1`, `CTL-2`) are established here.

### Stage 5: Delivery Planning
The Delivery Agent writes the Agile execution plan.
- **Rule:** No orphaned tasks are allowed.
- Every Task MUST trace back to a Risk Mitigation (`RSK-X`), a Compliance Control (`CTL-X`), or a core Functional Requirement (`REQ-X`).
  *Example:* `"task": "Implement Tokenization logic in Gateway [Trace: RSK-2, SVC-1]"`
