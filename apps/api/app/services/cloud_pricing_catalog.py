"""Deterministic multi-cloud SKU unit-pricing catalog.

Provides baseline monthly unit prices (in USD) across AWS, Azure, and GCP so
cost estimates and Monte Carlo simulations reflect real architecture topologies
rather than static flat guesses.
"""

from __future__ import annotations

from typing import Any

CLOUD_SKU_CATALOG: dict[str, dict[str, Any]] = {
    "aws": {
        "display_name": "AWS",
        "region": "us-east-1",
        "skus": {
            "compute_container": {"sku": "ECS Fargate (2 vCPU / 4 GB x2 tasks)", "unit_monthly_usd": 146.0},
            "compute_k8s_node": {"sku": "EKS + m6i.large Managed Node", "unit_monthly_usd": 198.0},
            "compute_serverless": {"sku": "AWS Lambda + API Gateway (10M req)", "unit_monthly_usd": 65.0},
            "database_multi_az": {"sku": "RDS PostgreSQL db.m6g.large Multi-AZ", "unit_monthly_usd": 412.0},
            "database_single_az": {"sku": "RDS PostgreSQL db.m6g.large Single-AZ", "unit_monthly_usd": 206.0},
            "cache_cluster": {"sku": "ElastiCache Redis cache.r6g.large", "unit_monthly_usd": 182.0},
            "load_balancer": {"sku": "Application Load Balancer + WAF", "unit_monthly_usd": 62.0},
            "nat_gateway": {"sku": "NAT Gateway (Multi-AZ HA)", "unit_monthly_usd": 98.0},
            "object_storage_tb": {"sku": "S3 Standard + KMS (1 TB)", "unit_monthly_usd": 25.0},
            "egress_per_tb": {"sku": "CloudFront / Internet Data Egress per TB", "unit_monthly_usd": 90.0},
        },
        "optimizations": [
            "1-Year Compute Savings Plan reduces Fargate/EKS spend by ~28%",
            "VPC Gateway Endpoints avoid NAT processing fees for S3/DynamoDB traffic",
        ],
    },
    "azure": {
        "display_name": "Azure",
        "region": "eastus2",
        "skus": {
            "compute_container": {"sku": "Azure App Service P1v3 / Container Apps (x2)", "unit_monthly_usd": 154.0},
            "compute_k8s_node": {"sku": "AKS Standard_D2s_v5 Node Pool", "unit_monthly_usd": 204.0},
            "compute_serverless": {"sku": "Azure Functions Premium EP1", "unit_monthly_usd": 74.0},
            "database_multi_az": {"sku": "Azure SQL / PostgreSQL Flexible Zone-Redundant", "unit_monthly_usd": 428.0},
            "database_single_az": {"sku": "Azure SQL / PostgreSQL Flexible Single-Zone", "unit_monthly_usd": 214.0},
            "cache_cluster": {"sku": "Azure Cache for Redis Standard C1", "unit_monthly_usd": 168.0},
            "load_balancer": {"sku": "Azure Application Gateway v2 + WAF", "unit_monthly_usd": 145.0},
            "nat_gateway": {"sku": "Azure NAT Gateway + Static PIPs", "unit_monthly_usd": 76.0},
            "object_storage_tb": {"sku": "Azure Blob Hot LRS + Key Vault (1 TB)", "unit_monthly_usd": 24.0},
            "egress_per_tb": {"sku": "Azure Internet Bandwidth Egress per TB", "unit_monthly_usd": 87.0},
        },
        "optimizations": [
            "Azure Reservations (1-Year) cut App Service / SQL compute by ~31%",
            "Private Link endpoints reduce public Gateway data processing charges",
        ],
    },
    "gcp": {
        "display_name": "GCP",
        "region": "us-central1",
        "skus": {
            "compute_container": {"sku": "Cloud Run v2 Dedicated (2 vCPU / 4 GB x2)", "unit_monthly_usd": 138.0},
            "compute_k8s_node": {"sku": "GKE Autopilot / e2-standard-4 Pool", "unit_monthly_usd": 188.0},
            "compute_serverless": {"sku": "Cloud Run Scale-to-Zero + API Gateway", "unit_monthly_usd": 58.0},
            "database_multi_az": {"sku": "Cloud SQL PostgreSQL HA (db-custom-2-7680)", "unit_monthly_usd": 395.0},
            "database_single_az": {"sku": "Cloud SQL PostgreSQL Zonal (db-custom-2-7680)", "unit_monthly_usd": 198.0},
            "cache_cluster": {"sku": "Memorystore Redis Standard HA (5 GB)", "unit_monthly_usd": 176.0},
            "load_balancer": {"sku": "Cloud Load Balancing + Cloud Armor WAF", "unit_monthly_usd": 56.0},
            "nat_gateway": {"sku": "Cloud NAT + Private Google Access", "unit_monthly_usd": 64.0},
            "object_storage_tb": {"sku": "Cloud Storage Standard + Cloud KMS (1 TB)", "unit_monthly_usd": 22.0},
            "egress_per_tb": {"sku": "Cloud CDN / Premium Tier Egress per TB", "unit_monthly_usd": 85.0},
        },
        "optimizations": [
            "Committed Use Discounts (CUDs) save ~37% on Cloud SQL and GKE baseline nodes",
            "Private Service Connect keeps internal DB/Redis traffic off egress billing",
        ],
    },
}


def normalize_cloud_provider(provider: str | None) -> str:
    norm = (provider or "aws").strip().lower()
    if norm in CLOUD_SKU_CATALOG:
        return norm
    if "azure" in norm:
        return "azure"
    if "gcp" in norm or "google" in norm:
        return "gcp"
    return "aws"


def estimate_architecture_cost(
    architecture: dict[str, Any] | Any,
    *,
    provider: str | None = None,
    traffic_tb_monthly: float = 2.0,
    multi_az: bool | None = None,
) -> dict[str, Any]:
    """Compute a grounded monthly/annual SKU cost breakdown from architecture components."""
    arch_dict = (
        architecture
        if isinstance(architecture, dict)
        else (architecture.model_dump() if hasattr(architecture, "model_dump") else {})
    )
    resolved_provider = normalize_cloud_provider(
        provider or arch_dict.get("infrastructure_provider")
    )
    entry = CLOUD_SKU_CATALOG[resolved_provider]
    skus = entry["skus"]

    services = list(arch_dict.get("services") or [])
    datastores = list(arch_dict.get("datastores") or [])
    apis = list(arch_dict.get("apis") or [])
    deployment_model = str(arch_dict.get("deployment_model") or "").lower()
    scaling_strategy = str(arch_dict.get("scaling_strategy") or "").lower()

    if multi_az is None:
        multi_az = "single" not in deployment_model and "dev" not in deployment_model

    compute_key = "compute_container"
    if "kubernetes" in deployment_model or "eks" in deployment_model or "aks" in deployment_model or "gke" in deployment_model:
        compute_key = "compute_k8s_node"
    elif "serverless" in deployment_model or "lambda" in scaling_strategy:
        compute_key = "compute_serverless"

    service_count = max(1, len(services))
    compute_unit = skus[compute_key]["unit_monthly_usd"]
    compute_cost = round(service_count * compute_unit, 2)

    # Storage + Datastores / Managed Services
    db_cost = 0.0
    cache_cost = 0.0
    cost_drivers: list[str] = [f"{service_count}x {skus[compute_key]['sku']} (${compute_cost:,.2f}/mo)"]

    has_relational = False
    has_cache = False
    for ds in datastores:
        ds_name = str(ds.get("name", ds) if isinstance(ds, dict) else ds).lower()
        if any(tok in ds_name for tok in ("redis", "cache", "memcache")):
            has_cache = True
            cache_cost += skus["cache_cluster"]["unit_monthly_usd"]
        else:
            has_relational = True
            db_key = "database_multi_az" if multi_az else "database_single_az"
            db_cost += skus[db_key]["unit_monthly_usd"]

    if not has_relational and not has_cache:
        db_key = "database_multi_az" if multi_az else "database_single_az"
        db_cost = skus[db_key]["unit_monthly_usd"]
        has_relational = True

    if has_relational:
        db_key = "database_multi_az" if multi_az else "database_single_az"
        cost_drivers.append(f"{skus[db_key]['sku']} (${db_cost:,.2f}/mo)")
    if has_cache:
        cost_drivers.append(f"{skus['cache_cluster']['sku']} (${cache_cost:,.2f}/mo)")

    # Object storage + backups scale modestly with service & datastore footprint
    storage_tb = max(1.0, round(0.5 * len(datastores or [1]) + 0.25 * service_count, 2))
    storage_cost = round(storage_tb * skus["object_storage_tb"]["unit_monthly_usd"] + db_cost * 0.12, 2)

    # Networking: Load balancers (at least 1 per API cluster), NAT gateway, outbound egress
    api_count = max(1, len(apis))
    lb_cost = skus["load_balancer"]["unit_monthly_usd"] * (1 if api_count <= 2 else 2)
    nat_cost = skus["nat_gateway"]["unit_monthly_usd"]
    effective_egress_tb = max(1.0, traffic_tb_monthly + 0.5 * (service_count - 1))
    egress_cost = round(effective_egress_tb * skus["egress_per_tb"]["unit_monthly_usd"], 2)
    networking_cost = round(lb_cost + nat_cost + egress_cost, 2)

    cost_drivers.append(
        f"{skus['load_balancer']['sku']} + NAT + {effective_egress_tb:.1f}TB egress (${networking_cost:,.2f}/mo)"
    )

    managed_services_cost = round(db_cost + cache_cost, 2)
    monthly_total = round(compute_cost + storage_cost + networking_cost + managed_services_cost, 2)
    annual_total = round(monthly_total * 12.0, 2)

    return {
        "provider": entry["display_name"],
        "provider_key": resolved_provider,
        "region": entry["region"],
        "monthly_total": monthly_total,
        "annual_total": annual_total,
        "breakdown": {
            "compute": compute_cost,
            "storage": storage_cost,
            "networking": networking_cost,
            "managed_services": managed_services_cost,
        },
        "monte_carlo_components": {
            "elastic_compute": compute_cost,
            "elastic_egress": round(egress_cost, 2),
            "fixed_base": round(storage_cost + managed_services_cost + lb_cost + nat_cost, 2),
        },
        "cost_drivers": cost_drivers,
        "optimization_opportunities": list(entry["optimizations"]),
    }


def build_prompt_pricing_reference(provider: str | None = None) -> str:
    """Compact SKU price sheet string for grounding live LLM cost estimations."""
    resolved = normalize_cloud_provider(provider)
    entry = CLOUD_SKU_CATALOG[resolved]
    lines = [f"{entry['display_name']} ({entry['region']}) SKU unit rates (USD/month):"]
    for info in entry["skus"].values():
        lines.append(f"- {info['sku']}: ${info['unit_monthly_usd']:.2f}")
    return "\n".join(lines)
