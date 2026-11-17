"""Deterministic cloud inventory scanning and diffing.

The scanner collects a minimal, sanitized state snapshot from supported cloud
providers and compares it against a prior baseline. Only structural changes are
returned so the result stays compact enough for downstream LLM prompts.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
from collections.abc import Callable, Iterable, Mapping
from datetime import UTC, datetime
from typing import Any, Protocol

logger = logging.getLogger(__name__)
from app.services.circuit_breaker import ProviderState, circuit_breaker_instance
from app.services.structured_logging import log as s_log

DEFAULT_RESOURCE_TYPES = ("ec2", "s3", "rds", "vpc")
MAX_CHANGED_FIELDS = 5
MAX_ITEMS_PER_BUCKET = 5
MAX_STRING_LENGTH = 120
SENSITIVE_KEY_PATTERNS = (
    "password",
    "secret",
    "token",
    "private_key",
    "access_key",
    "client_secret",
    "private_ip",
    "public_ip",
    "credential",
)
PRIVATE_IP_PATTERN = re.compile(r"\b10(?:\.\d{1,3}){3}\b|\b192\.168(?:\.\d{1,3}){2}\b|\b172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}\b")


class CloudScannerBase(Protocol):
    def scan(self, resource_types: Iterable[str] | None = None) -> dict[str, Any]:
        ...


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _normalize_provider(provider: str) -> str:
    value = provider.strip().lower()
    if value not in {"aws", "azure", "gcp"}:
        raise ValueError(f"Unsupported provider: {provider}")
    return value


_RESOURCE_CATEGORY_KEYWORDS: dict[str, tuple[str, ...]] = {
    "ec2": ("ec2", "compute", "virtualmachine", "virtual_machine", "containerservice", "kubernetes", "app", "cloud_run", "linux_web_app", "instance"),
    "s3": ("s3", "storage", "blob", "bucket", "storage_account"),
    "rds": ("rds", "sql", "postgres", "mysql", "cosmos", "database", "mssql", "redis"),
    "vpc": ("vpc", "network", "virtualnetwork", "virtual_network", "vnet", "subnet", "subnetwork", "firewall", "security_group"),
}


def _canonical_resource_category(raw_type: str | None) -> str:
    lowered = (raw_type or "").lower()
    for bucket, keywords in _RESOURCE_CATEGORY_KEYWORDS.items():
        if any(kw in lowered for kw in keywords):
            return bucket
    return "ec2"


def _matches_cloud_bucket(bucket: str, raw_type: str | None) -> bool:
    lowered = (raw_type or "").lower()
    if not lowered:
        return True
    keywords = _RESOURCE_CATEGORY_KEYWORDS.get(bucket, (bucket,))
    return any(kw in lowered for kw in keywords)


def _normalize_resource_types(resource_types: Iterable[str] | None) -> tuple[str, ...]:
    if resource_types is None:
        return DEFAULT_RESOURCE_TYPES
    normalized = tuple(sorted({item.strip().lower() for item in resource_types if item and item.strip()}))
    return normalized or DEFAULT_RESOURCE_TYPES


def _is_sensitive_key(key: str | None) -> bool:
    if not key:
        return False
    lowered = key.lower()
    normalized = re.sub(r"[^a-z0-9]+", "", lowered)
    return any(pattern in lowered or pattern.replace("_", "") in normalized for pattern in SENSITIVE_KEY_PATTERNS)


def _truncate_string(value: str) -> str:
    if len(value) <= MAX_STRING_LENGTH:
        return value
    return value[: MAX_STRING_LENGTH - 3] + "..."


def _sanitize_value(value: Any, key: str | None = None) -> Any:
    if _is_sensitive_key(key):
        return None

    if isinstance(value, dict):
        sanitized: dict[str, Any] = {}
        for child_key, child_value in value.items():
            if _is_sensitive_key(str(child_key)):
                continue
            cleaned = _sanitize_value(child_value, str(child_key))
            if cleaned is not None:
                sanitized[str(child_key)] = cleaned
        return sanitized

    if isinstance(value, (list, tuple, set)):
        items = []
        for item in value:
            cleaned = _sanitize_value(item, key)
            if cleaned is not None:
                items.append(cleaned)
        return items

    if isinstance(value, datetime):
        return value.astimezone(UTC).isoformat()

    if hasattr(value, "isoformat") and callable(value.isoformat):
        try:
            return value.isoformat()
        except Exception:  # pragma: no cover - defensive fallback
            pass

    if isinstance(value, str):
        if PRIVATE_IP_PATTERN.search(value):
            return "[redacted]"
        return _truncate_string(value)

    if isinstance(value, (int, float, bool)) or value is None:
        return value

    return _truncate_string(str(value))


def _stable_json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _resource_identity(resource_type: str, resource: Mapping[str, Any]) -> str:
    for candidate in ("id", "resource_id", "arn", "name", "project_id"):
        raw = resource.get(candidate)
        if raw not in (None, ""):
            return str(raw)
    fingerprint = hashlib.sha256(_stable_json(resource).encode("utf-8")).hexdigest()[:16]
    return f"{resource_type}-{fingerprint}"


def _resource_summary(resource: Mapping[str, Any]) -> dict[str, Any]:
    summary: dict[str, Any] = {}
    for key in ("name", "type", "state", "status", "instance_type", "region", "location", "zone", "project_id"):
        if key in resource:
            summary[key] = resource[key]
    return summary


def _flatten_snapshot(snapshot: Mapping[str, Any] | None) -> dict[str, dict[str, Any]]:
    if not snapshot:
        return {}

    resources = snapshot.get("resources", {})
    flat: dict[str, dict[str, Any]] = {}
    for resource_type, bucket in resources.items():
        if not isinstance(bucket, Mapping):
            continue
        for resource_id, resource in bucket.items():
            if not isinstance(resource, Mapping):
                continue
            flat[f"{resource_type}:{resource_id}"] = {
                "resource_type": str(resource_type),
                "resource_id": str(resource_id),
                "summary": _resource_summary(resource),
                "hash": hashlib.sha256(_stable_json(resource).encode("utf-8")).hexdigest(),
                "state": resource,
            }
    return flat


def _sanitize_snapshot(snapshot: Mapping[str, Any] | None) -> dict[str, Any] | None:
    if snapshot is None:
        return None

    sanitized_snapshot: dict[str, Any] = {}
    for key, value in snapshot.items():
        if key == "resources" and isinstance(value, Mapping):
            sanitized_resources: dict[str, dict[str, Any]] = {}
            for resource_type, bucket in value.items():
                if not isinstance(bucket, Mapping):
                    continue
                sanitized_bucket: dict[str, Any] = {}
                for resource_id, resource in bucket.items():
                    if not isinstance(resource, Mapping):
                        continue
                    cleaned = _sanitize_value(resource)
                    sanitized_bucket[str(resource_id)] = cleaned if isinstance(cleaned, dict) else {}
                sanitized_resources[str(resource_type)] = sanitized_bucket
            sanitized_snapshot[key] = sanitized_resources
        else:
            sanitized_snapshot[key] = _sanitize_value(value, str(key))
    return sanitized_snapshot


def _summarize_changes(before: Mapping[str, Any], after: Mapping[str, Any]) -> dict[str, Any]:
    changed_fields: dict[str, Any] = {}
    candidate_keys = sorted(set(before) | set(after))
    for key in candidate_keys:
        if key in {"hash", "state"}:
            continue
        if before.get(key) == after.get(key):
            continue
        changed_fields[key] = {
            "before": _sanitize_value(before.get(key), key),
            "after": _sanitize_value(after.get(key), key),
        }
        if len(changed_fields) >= MAX_CHANGED_FIELDS:
            break
    if not changed_fields:
        changed_fields["state"] = {"before": "[unchanged]", "after": "[unchanged]"}
    return changed_fields


def parse_tfstate_or_hcl_topology(
    raw_text: str,
    *,
    provider: str | None = None,
) -> dict[str, Any]:
    """Parse Terraform `.tfstate` JSON or `.tf` HCL into a normalized scanner snapshot."""
    text = (raw_text or "").strip()
    resources: dict[str, dict[str, Any]] = {}
    detected_provider = _normalize_provider(provider) if provider else "aws"

    if not text:
        return {"provider": detected_provider, "resources": resources}

    if text.startswith("{"):
        try:
            state = json.loads(text)
            for item in state.get("resources") or []:
                if not isinstance(item, Mapping):
                    continue
                rtype = str(item.get("type") or "unknown")
                rname = str(item.get("name") or "resource")
                bucket = resources.setdefault(rtype, {})
                instances = item.get("instances") or [{}]
                for idx, inst in enumerate(instances):
                    attrs = dict((inst or {}).get("attributes") or {})
                    inst_id = str(attrs.get("id") or f"{rtype}.{rname}" + (f"[{idx}]" if len(instances) > 1 else ""))
                    attrs.setdefault("tf_name", rname)
                    attrs.setdefault("resource_category", _canonical_resource_category(rtype))
                    bucket[inst_id] = _sanitize_value(attrs) or {"tf_name": rname}
            return {"provider": detected_provider, "resources": resources, "source_format": "tfstate"}
        except Exception:
            pass

    # Fallback HCL block parser: resource "<type>" "<name>" { ... }
    import re

    for match in re.finditer(r'resource\s+"([^"]+)"\s+"([^"]+)"\s*\{', text):
        rtype = match.group(1)
        rname = match.group(2)
        if rtype.startswith("azurerm_"):
            detected_provider = "azure"
        elif rtype.startswith("google_"):
            detected_provider = "gcp"
        elif rtype.startswith("aws_"):
            detected_provider = "aws"

        start = match.end()
        depth = 1
        pos = start
        while pos < len(text) and depth > 0:
            if text[pos] == "{":
                depth += 1
            elif text[pos] == "}":
                depth -= 1
            pos += 1
        body = text[start : pos - 1]
        attrs: dict[str, Any] = {"tf_name": rname, "resource_category": _canonical_resource_category(rtype)}
        for attr_match in re.finditer(r'^\s*([a-zA-Z0-9_]+)\s*=\s*(.+)$', body, flags=re.MULTILINE):
            key = attr_match.group(1)
            val = attr_match.group(2).strip().strip('"')
            if not val.endswith("{") and not val.startswith("{"):
                attrs[key] = val
        bucket = resources.setdefault(rtype, {})
        bucket[f"{rtype}.{rname}"] = _sanitize_value(attrs) or {"tf_name": rname}

    return {"provider": detected_provider, "resources": resources, "source_format": "hcl"}


def compute_state_delta(
    current_snapshot: Mapping[str, Any],
    baseline_snapshot: Mapping[str, Any] | None,
) -> dict[str, dict[str, list[dict[str, Any]]]]:
    if baseline_snapshot and "resources" not in baseline_snapshot:
        if isinstance(baseline_snapshot.get("tfstate"), str):
            baseline_snapshot = parse_tfstate_or_hcl_topology(
                baseline_snapshot["tfstate"], provider=baseline_snapshot.get("provider")
            )
        elif isinstance(baseline_snapshot.get("hcl"), str):
            baseline_snapshot = parse_tfstate_or_hcl_topology(
                baseline_snapshot["hcl"], provider=baseline_snapshot.get("provider")
            )

    current_snapshot = _sanitize_snapshot(current_snapshot) or {}
    baseline_snapshot = _sanitize_snapshot(baseline_snapshot) or {}
    current_flat = _flatten_snapshot(current_snapshot)
    baseline_flat = _flatten_snapshot(baseline_snapshot)

    added: dict[str, list[dict[str, Any]]] = {}
    removed: dict[str, list[dict[str, Any]]] = {}
    modified: dict[str, list[dict[str, Any]]] = {}

    current_keys = sorted(current_flat)
    baseline_keys = sorted(baseline_flat)

    for key in current_keys:
        if key not in baseline_flat:
            bucket, _, resource_id = key.partition(":")
            added.setdefault(bucket, []).append(
                {
                    "id": resource_id,
                    "summary": current_flat[key]["summary"],
                }
            )
            continue

        if current_flat[key]["hash"] != baseline_flat[key]["hash"]:
            bucket, _, resource_id = key.partition(":")
            modified.setdefault(bucket, []).append(
                {
                    "id": resource_id,
                    "changes": _summarize_changes(baseline_flat[key]["state"], current_flat[key]["state"]),
                }
            )

    for key in baseline_keys:
        if key not in current_flat:
            bucket, _, resource_id = key.partition(":")
            removed.setdefault(bucket, []).append(
                {
                    "id": resource_id,
                    "summary": baseline_flat[key]["summary"],
                }
            )

    return {"added": added, "removed": removed, "modified": modified}


def _build_snapshot(provider: str, resource_types: Iterable[str], resources: dict[str, dict[str, Any]]) -> dict[str, Any]:
    snapshot = {
        "provider": provider,
        "captured_at": _now_iso(),
        "resources": resources,
        "resource_counts": {resource_type: len(bucket) for resource_type, bucket in resources.items()},
    }
    return snapshot


def _maybe_compact_diff(diff: dict[str, Any]) -> dict[str, Any]:
    total_items = sum(
        len(items)
        for category in diff.values()
        if isinstance(category, Mapping)
        for items in category.values()
        if isinstance(items, list)
    )
    if total_items <= MAX_ITEMS_PER_BUCKET:
        return diff

    compacted: dict[str, Any] = {"added": {}, "removed": {}, "modified": {}}
    for section_name in ("added", "removed", "modified"):
        section = diff.get(section_name, {})
        if not isinstance(section, Mapping):
            continue
        for resource_type, entries in section.items():
            if not isinstance(entries, list):
                continue
            compacted[section_name][resource_type] = entries[:MAX_ITEMS_PER_BUCKET]
            if len(entries) > MAX_ITEMS_PER_BUCKET:
                compacted[section_name][resource_type + "_truncated"] = len(entries) - MAX_ITEMS_PER_BUCKET
    return compacted


class AWSScanner:
    def __init__(self, credentials: Mapping[str, Any], client_factory: Callable[..., Any] | None = None):
        self.credentials = dict(credentials)
        self.client_factory = client_factory
        self.region = self.credentials.get("aws_region") or self.credentials.get("region") or os.getenv("AWS_REGION")

    def _create_client(self, service_name: str) -> Any:
        if self.client_factory is not None:
            return self.client_factory(service_name, self.credentials)

        try:
            import boto3
        except ImportError as exc:  # pragma: no cover - exercised when dependency is missing
            raise RuntimeError("boto3 is required for AWS scanning") from exc

        client_kwargs: dict[str, Any] = {}
        if self.region:
            client_kwargs["region_name"] = self.region
        if self.credentials.get("aws_access_key_id"):
            client_kwargs["aws_access_key_id"] = self.credentials.get("aws_access_key_id")
        if self.credentials.get("aws_secret_access_key"):
            client_kwargs["aws_secret_access_key"] = self.credentials.get("aws_secret_access_key")
        if self.credentials.get("aws_session_token"):
            client_kwargs["aws_session_token"] = self.credentials.get("aws_session_token")
        return boto3.client(service_name, **client_kwargs)

    def scan(self, resource_types: Iterable[str] | None = None) -> dict[str, Any]:
        if circuit_breaker_instance.get_state("aws") == ProviderState.OPEN:
            raise RuntimeError("Circuit breaker OPEN for aws cloud scanner")
        resource_types_tuple = _normalize_resource_types(resource_types)
        resources: dict[str, dict[str, Any]] = {}

        try:
            for resource_type in resource_types_tuple:
                if resource_type == "ec2":
                    resources[resource_type] = self._scan_ec2()
                elif resource_type == "s3":
                    resources[resource_type] = self._scan_s3()
                elif resource_type == "rds":
                    resources[resource_type] = self._scan_rds()
                elif resource_type == "vpc":
                    resources[resource_type] = self._scan_vpc()
                else:
                    resources[resource_type] = {}
            circuit_breaker_instance.record_success("aws")
            return _build_snapshot("aws", resource_types_tuple, resources)
        except Exception:
            circuit_breaker_instance.record_failure("aws")
            raise

    def _scan_ec2(self) -> dict[str, Any]:
        client = self._create_client("ec2")
        instances: dict[str, Any] = {}
        paginator = getattr(client, "get_paginator", lambda *_: None)("describe_instances")
        pages = paginator.paginate() if paginator is not None else [client.describe_instances()]
        for page in pages:
            for reservation in page.get("Reservations", []):
                for instance in reservation.get("Instances", []):
                    sanitized = _sanitize_value(instance)
                    resource_id = _resource_identity("ec2", sanitized)
                    instances[resource_id] = {
                        "id": resource_id,
                        "name": _extract_tag(instance.get("Tags", []), "Name"),
                        "state": instance.get("State", {}).get("Name"),
                        "instance_type": instance.get("InstanceType"),
                        "availability_zone": instance.get("Placement", {}).get("AvailabilityZone"),
                        "vpc_id": instance.get("VpcId"),
                        "subnet_id": instance.get("SubnetId"),
                        "tags": _sanitize_value(instance.get("Tags", []), "tags"),
                        "details": sanitized,
                    }
        return instances

    def _scan_s3(self) -> dict[str, Any]:
        client = self._create_client("s3")
        buckets: dict[str, Any] = {}
        response = client.list_buckets()
        for bucket in response.get("Buckets", []):
            sanitized = _sanitize_value(bucket)
            resource_id = _resource_identity("s3", sanitized)
            buckets[resource_id] = {
                "id": resource_id,
                "name": bucket.get("Name"),
                "created_at": bucket.get("CreationDate"),
                "details": sanitized,
            }
        return buckets

    def _scan_rds(self) -> dict[str, Any]:
        client = self._create_client("rds")
        databases: dict[str, Any] = {}
        paginator = getattr(client, "get_paginator", lambda *_: None)("describe_db_instances")
        pages = paginator.paginate() if paginator is not None else [client.describe_db_instances()]
        for page in pages:
            for db in page.get("DBInstances", []):
                sanitized = _sanitize_value(db)
                resource_id = _resource_identity("rds", sanitized)
                databases[resource_id] = {
                    "id": resource_id,
                    "name": db.get("DBInstanceIdentifier"),
                    "state": db.get("DBInstanceStatus"),
                    "engine": db.get("Engine"),
                    "instance_class": db.get("DBInstanceClass"),
                    "details": sanitized,
                }
        return databases

    def _scan_vpc(self) -> dict[str, Any]:
        client = self._create_client("ec2")
        network: dict[str, Any] = {}
        paginator = getattr(client, "get_paginator", lambda *_: None)("describe_vpcs")
        pages = paginator.paginate() if paginator is not None else [client.describe_vpcs()]
        for page in pages:
            for vpc in page.get("Vpcs", []):
                sanitized = _sanitize_value(vpc)
                resource_id = _resource_identity("vpc", sanitized)
                network[resource_id] = {
                    "id": resource_id,
                    "state": "available" if vpc.get("State") == "available" else vpc.get("State"),
                    "cidr_block": vpc.get("CidrBlock"),
                    "is_default": vpc.get("IsDefault"),
                    "details": sanitized,
                }
        return network


class AzureScanner:
    def __init__(self, credentials: Mapping[str, Any], client_factory: Callable[..., Any] | None = None):
        self.credentials = dict(credentials)
        self.client_factory = client_factory

    def _create_client(self) -> Any:
        if self.client_factory is not None:
            return self.client_factory(self.credentials)

        try:
            from azure.identity import ClientSecretCredential, DefaultAzureCredential
            from azure.mgmt.resource import ResourceManagementClient
        except ImportError as exc:  # pragma: no cover - exercised when dependency is missing
            raise RuntimeError("azure-identity and azure-mgmt-resource are required for Azure scanning") from exc

        subscription_id = self.credentials.get("azure_subscription_id") or os.getenv("AZURE_SUBSCRIPTION_ID")
        if not subscription_id:
            raise ValueError("Azure scanning requires azure_subscription_id")

        tenant_id = self.credentials.get("azure_tenant_id") or os.getenv("AZURE_TENANT_ID")
        client_id = self.credentials.get("azure_client_id") or os.getenv("AZURE_CLIENT_ID")
        client_secret = self.credentials.get("azure_client_secret") or os.getenv("AZURE_CLIENT_SECRET")
        if tenant_id and client_id and client_secret:
            credential = ClientSecretCredential(tenant_id=tenant_id, client_id=client_id, client_secret=client_secret)
        else:
            credential = DefaultAzureCredential(exclude_interactive_browser_credential=True)

        return ResourceManagementClient(credential, subscription_id)

    def scan(self, resource_types: Iterable[str] | None = None) -> dict[str, Any]:
        if circuit_breaker_instance.get_state("azure") == ProviderState.OPEN:
            raise RuntimeError("Circuit breaker OPEN for azure cloud scanner")
        resource_types_tuple = _normalize_resource_types(resource_types)
        try:
            client = self._create_client()
            resources: dict[str, dict[str, Any]] = {}

            for resource_type in resource_types_tuple:
                bucket: dict[str, Any] = {}
                for resource in client.resources.list():
                    if resource_type not in {"ec2", "s3", "rds", "vpc"}:
                        continue
                    if getattr(resource, "type", None) and not _matches_cloud_bucket(resource_type, resource.type):
                        continue
                    raw_obj = (
                        resource.as_dict()
                        if hasattr(resource, "as_dict")
                        else (dict(resource) if isinstance(resource, Mapping) else vars(resource))
                    )
                    sanitized = _sanitize_value(raw_obj)
                    resource_id = _resource_identity(resource_type, sanitized)
                    bucket[resource_id] = {
                        "id": resource_id,
                        "name": sanitized.get("name") or sanitized.get("resource_name"),
                        "location": sanitized.get("location"),
                        "type": sanitized.get("type"),
                        "details": sanitized,
                    }
                resources[resource_type] = bucket

            circuit_breaker_instance.record_success("azure")
            return _build_snapshot("azure", resource_types_tuple, resources)
        except Exception:
            circuit_breaker_instance.record_failure("azure")
            raise


class GCPScanner:
    def __init__(self, credentials: Mapping[str, Any], client_factory: Callable[..., Any] | None = None):
        self.credentials = dict(credentials)
        self.client_factory = client_factory

    def _create_client(self) -> Any:
        if self.client_factory is not None:
            return self.client_factory(self.credentials)

        try:
            from google.auth import default as google_auth_default
            from google.cloud.resourcemanager_v3 import ProjectsClient
            from google.oauth2 import service_account
        except ImportError as exc:  # pragma: no cover - exercised when dependency is missing
            raise RuntimeError("google-cloud-resource-manager is required for GCP scanning") from exc

        raw_creds = (
            self.credentials.get("gcp_credentials")
            or self.credentials.get("google_credentials")
            or os.getenv("GCP_CREDENTIALS")
            or os.getenv("GOOGLE_CREDENTIALS")
        )
        if raw_creds:
            if isinstance(raw_creds, str):
                candidate = raw_creds.strip()
                if os.path.isfile(candidate):
                    creds = service_account.Credentials.from_service_account_file(candidate)
                else:
                    try:
                        info = json.loads(candidate)
                    except json.JSONDecodeError as exc:
                        raise ValueError("Invalid inline GCP credentials JSON.") from exc
                    if not isinstance(info, Mapping):
                        raise ValueError("Inline GCP credentials JSON must decode to an object.")
                    creds = service_account.Credentials.from_service_account_info(dict(info))
            elif isinstance(raw_creds, Mapping):
                creds = service_account.Credentials.from_service_account_info(dict(raw_creds))
            else:
                raise ValueError("Unsupported gcp_credentials type; expected dict or JSON string.")
            return ProjectsClient(credentials=creds)

        credentials, _ = google_auth_default()
        return ProjectsClient(credentials=credentials)

    def scan(self, resource_types: Iterable[str] | None = None) -> dict[str, Any]:
        if circuit_breaker_instance.get_state("gcp") == ProviderState.OPEN:
            raise RuntimeError("Circuit breaker OPEN for gcp cloud scanner")
        resource_types_tuple = _normalize_resource_types(resource_types)
        try:
            client = self._create_client()
            resources: dict[str, dict[str, Any]] = {}

            for resource_type in resource_types_tuple:
                bucket: dict[str, Any] = {}
                if resource_type not in {"ec2", "s3", "rds", "vpc"}:
                    resources[resource_type] = bucket
                    continue

                listed_resources = list(client.search_projects()) if hasattr(client, "search_projects") else []
                for project in listed_resources:
                    project_dict = project.to_dict() if hasattr(project, "to_dict") else dict(project)
                    raw_type = project_dict.get("type") or project_dict.get("resource_type")
                    if raw_type and not _matches_cloud_bucket(resource_type, str(raw_type)):
                        continue
                    sanitized = _sanitize_value(project_dict)
                    resource_id = _resource_identity(resource_type, sanitized)
                    bucket[resource_id] = {
                        "id": resource_id,
                        "name": sanitized.get("display_name") or sanitized.get("name"),
                        "state": sanitized.get("state"),
                        "type": sanitized.get("type") or "gcp.project",
                        "details": sanitized,
                    }
                resources[resource_type] = bucket

            circuit_breaker_instance.record_success("gcp")
            return _build_snapshot("gcp", resource_types_tuple, resources)
        except Exception:
            circuit_breaker_instance.record_failure("gcp")
            raise


def _extract_tag(tags: Iterable[Mapping[str, Any]], tag_name: str) -> str | None:
    for tag in tags:
        if tag.get("Key") == tag_name:
            return tag.get("Value")
    return None


def _build_scanner(provider: str, credentials: Mapping[str, Any], *, client_factory: Callable[..., Any] | None = None) -> CloudScannerBase:
    provider_name = _normalize_provider(provider)
    if provider_name == "aws":
        return AWSScanner(credentials, client_factory=client_factory)
    if provider_name == "azure":
        return AzureScanner(credentials, client_factory=client_factory)
    return GCPScanner(credentials, client_factory=client_factory)


def get_cloud_diff(
    provider: str,
    credentials: Mapping[str, Any],
    *,
    resource_types: Iterable[str] | None = None,
    project_id: str | None = None,
    baseline_snapshot: Mapping[str, Any] | None = None,
    baseline_loader: Callable[..., Mapping[str, Any] | None] | None = None,
    scanner_factory: Callable[[str, Mapping[str, Any]], CloudScannerBase] | None = None,
) -> dict[str, Any]:
    """Return a compact state delta for the requested provider.

    The function accepts optional baseline and scanner injection points so the
    implementation can be tested deterministically without live cloud access.
    """

    provider_name = _normalize_provider(provider)
    try:
        s_log("info", "Starting cloud diff", provider=provider_name, project_id=project_id)
    except Exception:
        pass

    scanner = scanner_factory(provider_name, credentials) if scanner_factory else _build_scanner(provider_name, credentials)
    current_snapshot = scanner.scan(resource_types=resource_types)

    if baseline_snapshot is None and baseline_loader is not None:
        try:
            baseline_snapshot = baseline_loader(project_id=project_id, provider=provider_name)
        except TypeError:
            try:
                baseline_snapshot = baseline_loader(provider_name)
            except TypeError:
                baseline_snapshot = baseline_loader()

    diff = compute_state_delta(current_snapshot, baseline_snapshot)
    compact = _maybe_compact_diff(diff)
    try:
        counts = {
            k: sum(len(v) for v in compact.get(k, {}).values() if isinstance(v, list))
            for k in ("added", "removed", "modified")
        }
        s_log("info", "Computed cloud diff", provider=provider_name, project_id=project_id, counts=counts)
    except Exception:
        pass
    return compact


__all__ = [
    "AWSScanner",
    "AzureScanner",
    "CloudScannerBase",
    "GCPScanner",
    "compute_state_delta",
    "get_cloud_diff",
    "parse_tfstate_or_hcl_topology",
]