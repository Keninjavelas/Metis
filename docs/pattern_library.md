# Metis Architecture Pattern Library

This document defines the standard architectural patterns that the Constraint-Satisfaction Pattern Engine evaluates and selects based on requirements, constraints, and non-functional requirements.

## Selection Algorithm (Constraint Satisfaction)

The pattern engine uses a weighted constraint-satisfaction approach rather than simple decision trees. Each pattern is scored against active constraints:

**Scoring Formula:**
```
Pattern Score = Σ(Constraint Weight × Satisfaction Score)
```

Where:
- **Constraint Weight**: Adjustable weight (0.5-1.0) that can be tuned via user feedback
- **Satisfaction Score**: 0.0-1.0 based on how well the pattern satisfies the constraint

### Constraint Categories

1. **Compliance Constraints** (weight: 0.95)
   - PCI-DSS Compliance
   - HIPAA Compliance
   - SOC2 Compliance
   - GDPR Compliance

2. **Scalability Constraints** (weight: 0.90)
   - Concurrent users > 100k
   - Events per minute > 1M
   - Uptime requirement >= 99.95%

3. **Data Constraints** (weight: 0.85)
   - Data volume > 10TB
   - Requires real-time dashboards
   - Machine learning training requirements

4. **Operational Constraints** (weight: 0.80)
   - Time to market priority
   - Team size constraints
   - Operational overhead tolerance

### Pattern Details

### 1. Modular Monolith
**Characteristics:** Single deployable codebase, logical namespace separation, single relational database.
**Best for:** Small teams, time-to-market critical, simpler operational overhead.
**Mandatory constraints:** Data consistency prioritized over independent scaling.
**Anti-patterns:** Multi-tenant SaaS with strict isolation requirements.

### 2. Event-Driven Microservices
**Characteristics:** Independent stateless services, Event Bus (Kafka/RabbitMQ), Database-per-service.
**Best for:** High scalability, multiple independent domains, asynchronous workflows.
**Mandatory constraints:** Eventual consistency modeling, operational complexity tolerance.
**Anti-patterns:** Single engineering team, low traffic volume.

### 3. CQRS & Event Sourcing
**Characteristics:** Immutable event log, strict read/write separation.
**Best for:** Financial ledgers, absolute auditability requirements, asymmetric read/write ratios.
**Mandatory constraints:** Event replay capabilities, event schema evolution strategy.
**Anti-patterns:** Simple CRUD applications, low audit requirements.

### 4. Serverless API
**Characteristics:** Compute layer scales to zero (Lambda/Cloud Functions), Managed NoSQL.
**Best for:** Highly spiky traffic, unpredictable workloads, low operational overhead.
**Mandatory constraints:** Cold-start latency tolerance, stateless design.
**Anti-patterns:** Long-running compute tasks, consistent high throughput.

### 5. Data Lakehouse
**Characteristics:** High-throughput ingestion (Kinesis), Object Storage + Parquet, Stream Processor (Spark/Flink).
**Best for:** Analytics workloads, machine learning training, batch/stream unification.
**Mandatory constraints:** Lambda or Kappa architecture, data governance.
**Anti-patterns:** Transactional OLTP workloads, low-latency queries.

### 6. PCI-DSS Segmentation (FinTech)
**Characteristics:** Strict network isolation, tokenization gateway, dedicated VPC.
**Best for:** Payment processing, cardholder data handling, regulated financial services.
**Mandatory constraints:** PCI-DSS v4.0 compliance, encryption at rest/transit.
**Anti-patterns:** Public cloud storage without encryption, shared databases.

### 7. Event-Driven Ledger (FinTech)
**Characteristics:** Immutable transaction log, event sourcing for financial data.
**Best for:** Banking systems, trading platforms, audit-critical financial applications.
**Mandatory constraints:** Atomic transactions, replay capability, strict ordering.
**Anti-patterns:** Eventually acceptable inconsistency, non-financial data.

## Feedback Loop

The pattern engine includes a feedback mechanism where users can rate pattern selections (1-5). High-rated patterns increase the weight of their associated constraints, and low-rated patterns decrease them. This allows the engine to learn from successful architectures over time.

See `/patterns/feedback` endpoint for recording feedback and `/patterns/constraint-weights` for viewing current weights.
