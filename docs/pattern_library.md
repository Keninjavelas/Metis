# Metis Architecture Pattern Library

This document defines the standard architectural patterns that the Architecture Agent must select from before generating service topologies.

## Selection Algorithm (Decision Trees)
The LLM must evaluate the following IF/THEN rules in order. The first rule that matches the requirements wins.

### 1. Data Lakehouse & Streaming Analytics
```text
IF
  (events_per_minute > 1M OR data_volume > 10TB)
  AND
  (requires_real_time_dashboards OR machine_learning_training)
THEN
  Pattern = Data Lakehouse & Streaming Analytics
```

### 2. CQRS & Event Sourcing
```text
IF
  (requires_absolute_auditability = TRUE)
  AND
  (read_write_ratio_is_highly_asymmetric = TRUE OR domain = "Financial Ledger")
THEN
  Pattern = CQRS & Event Sourcing
```

### 3. Event-Driven Microservices
```text
IF
  (concurrent_users > 100k OR uptime_requirement >= 99.95%)
  AND
  (multiple_independent_domains = TRUE)
  AND
  (asynchronous_workflows_acceptable = TRUE)
THEN
  Pattern = Event-Driven Microservices
```

### 4. Serverless API
```text
IF
  (traffic_pattern = "Highly Spiky" OR traffic_pattern = "Unpredictable")
  AND
  (long_running_compute_tasks = FALSE)
  AND
  (operational_overhead_tolerance = "Low")
THEN
  Pattern = Serverless API
```

### 5. Modular Monolith
```text
IF
  (NO OTHER RULES MATCH)
  AND
  (time_to_market_priority = "High")
  AND
  (single_engineering_team = TRUE)
THEN
  Pattern = Modular Monolith
```

---

## Pattern Details

### 1. Modular Monolith
**Characteristics:** Single deployable codebase, logical namespace separation, single relational database.
**Mandatory constraints:** Data consistency prioritized over independent scaling.

### 2. Event-Driven Microservices
**Characteristics:** Independent stateless services, Event Bus (Kafka/RabbitMQ), Database-per-service.
**Mandatory constraints:** Eventual consistency modeling.

### 3. CQRS & Event Sourcing
**Characteristics:** Immutable event log, strict read/write separation.
**Mandatory constraints:** Event replay capabilities.

### 4. Serverless API
**Characteristics:** Compute layer scales to zero (Lambda/Cloud Functions), Managed NoSQL.
**Mandatory constraints:** Cold-start latency tolerance.

### 5. Data Lakehouse
**Characteristics:** High-throughput ingestion (Kinesis), Object Storage + Parquet, Stream Processor (Spark/Flink).
**Mandatory constraints:** Lambda or Kappa architecture for batch/stream unifying.
