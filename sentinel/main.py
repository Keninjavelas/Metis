"""
Sentinel Reverse Connector

Lightweight agent designed to run inside an enterprise VPC/network.
Reads local cloud credentials (AWS/Azure/GCP), performs a real resource scan
using the Metis cloud_scanner library, computes an anonymized JSON diff against
the last known baseline, and securely relays only the diff to the Metis platform.

Usage:
    # Dry-run (print diff only, no network call)
    python sentinel/main.py

    # Push diff to Metis backend
    python sentinel/main.py --push

Environment variables:
    METIS_API_URL        - Metis backend URL (default: http://localhost:8000)
    METIS_API_TOKEN      - Bearer token for the /api/v1/sentinel/diff endpoint
    METIS_PROJECT_ID     - Optional project to associate the drift report with
    CLOUD_PROVIDER       - aws | azure | gcp  (default: aws)
    AWS_DEFAULT_REGION   - AWS region (default: us-east-1)
    AWS_ACCESS_KEY_ID    - AWS access key (optional, falls back to IAM role)
    AWS_SECRET_ACCESS_KEY- AWS secret key (optional, falls back to IAM role)
    AWS_SESSION_TOKEN    - AWS session token (optional)
    AZURE_SUBSCRIPTION_ID- Required for Azure scanning
    AZURE_TENANT_ID      - Azure tenant (optional, uses DefaultAzureCredential)
    AZURE_CLIENT_ID      - Azure client ID (optional)
    AZURE_CLIENT_SECRET  - Azure client secret (optional)
"""

from __future__ import annotations

import json
import os
import sys
import hashlib
import urllib.request
import urllib.error
from typing import Any

# Allow running from repo root without installing the package
_REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)

try:
    from apps.api.app.services.cloud_scanner import get_cloud_diff
    _SCANNER_AVAILABLE = True
except ImportError:
    _SCANNER_AVAILABLE = False


def _hash(value: str) -> str:
    """One-way hash for anonymizing sensitive values (account IDs, etc.)."""
    return hashlib.sha256(value.encode("utf-8")).hexdigest()[:16]


def _build_credentials(provider: str) -> dict[str, Any]:
    """Collect credential hints from environment variables for the given provider."""
    if provider == "aws":
        creds: dict[str, Any] = {
            "region": os.environ.get("AWS_DEFAULT_REGION", "us-east-1"),
        }
        if os.environ.get("AWS_ACCESS_KEY_ID"):
            creds["aws_access_key_id"] = os.environ["AWS_ACCESS_KEY_ID"]
        if os.environ.get("AWS_SECRET_ACCESS_KEY"):
            creds["aws_secret_access_key"] = os.environ["AWS_SECRET_ACCESS_KEY"]
        if os.environ.get("AWS_SESSION_TOKEN"):
            creds["aws_session_token"] = os.environ["AWS_SESSION_TOKEN"]
        return creds

    if provider == "azure":
        creds = {}
        for key in ("AZURE_SUBSCRIPTION_ID", "AZURE_TENANT_ID", "AZURE_CLIENT_ID"):
            env_val = os.environ.get(key)
            if env_val:
                creds[key.lower()] = env_val
        if os.environ.get("AZURE_CLIENT_SECRET"):
            creds["azure_client_secret"] = os.environ["AZURE_CLIENT_SECRET"]
        return creds

    # gcp — relies on Application Default Credentials
    return {}


def _anonymize_diff(diff: dict[str, Any]) -> dict[str, Any]:
    """
    Redact any remaining sensitive strings inside the diff payload.
    The cloud_scanner already sanitizes private IPs and credentials; this
    provides a final pass to hash account-level identifiers that may appear
    in resource IDs returned by the provider SDK.
    """
    raw = json.dumps(diff)
    # Replace AWS account IDs (12-digit numbers) with hashed equivalents
    import re
    def _replace_account(match: re.Match[str]) -> str:
        return _hash(match.group(0))

    sanitized = re.sub(r"\b\d{12}\b", _replace_account, raw)
    return json.loads(sanitized)


def scan(provider: str) -> dict[str, Any]:
    """Perform a live cloud scan and return a compact diff payload."""
    if not _SCANNER_AVAILABLE:
        print(
            "[Sentinel] WARNING: cloud_scanner module not found. "
            "Run from the repository root or install the Metis API package. "
            "Falling back to empty diff.",
            file=sys.stderr,
        )
        return {
            "provider": provider,
            "region": os.environ.get("AWS_DEFAULT_REGION", "unknown"),
            "drift_detected": False,
            "diff": {"added": {}, "removed": {}, "modified": {}},
            "error": "cloud_scanner module unavailable",
        }

    credentials = _build_credentials(provider)
    print(f"[Sentinel] Scanning {provider.upper()} resources...", file=sys.stderr)

    diff = get_cloud_diff(provider=provider, credentials=credentials)
    anonymized = _anonymize_diff(diff)

    has_drift = any(
        bool(anonymized.get(section))
        for section in ("added", "removed", "modified")
    )

    return {
        "provider": provider,
        "region": credentials.get("region", os.environ.get("AWS_DEFAULT_REGION", "us-east-1")),
        "anonymized_account_hash": _hash(
            os.environ.get("AWS_ACCOUNT_ID")
            or os.environ.get("AZURE_SUBSCRIPTION_ID")
            or "default"
        ),
        "drift_detected": has_drift,
        "diff": anonymized,
        "project_id": os.environ.get("METIS_PROJECT_ID") or None,
    }


def push_diff_to_metis(metis_endpoint: str, api_token: str, payload: dict[str, Any]) -> bool:
    """Relay the anonymized diff securely to the Metis API backend."""
    req = urllib.request.Request(
        f"{metis_endpoint}/api/v1/sentinel/diff",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status in (200, 201)
    except urllib.error.HTTPError as err:
        print(f"[Sentinel] HTTP error relaying payload: {err.code} {err.reason}", file=sys.stderr)
        return False
    except Exception as err:
        print(f"[Sentinel] Error relaying payload: {err}", file=sys.stderr)
        return False


def main() -> None:
    metis_url = os.environ.get("METIS_API_URL", "http://localhost:8000")
    api_token = os.environ.get("METIS_API_TOKEN", "")
    provider = os.environ.get("CLOUD_PROVIDER", "aws").lower().strip()

    print(f"[Sentinel] Running Enterprise VPC Scanner (provider={provider})...")
    payload = scan(provider)

    drift_status = "⚠️  DRIFT DETECTED" if payload.get("drift_detected") else "✅  No drift"
    print(f"[Sentinel] Scan complete — {drift_status}")

    if "--push" in sys.argv:
        if not api_token:
            print(
                "[Sentinel] ERROR: METIS_API_TOKEN is not set. Cannot push diff without authentication.",
                file=sys.stderr,
            )
            sys.exit(1)
        success = push_diff_to_metis(metis_url, api_token, payload)
        if success:
            print("[Sentinel] Payload successfully sent to Metis platform.")
        else:
            print("[Sentinel] Failed to push payload to Metis.", file=sys.stderr)
            sys.exit(1)
    else:
        print("[Sentinel] Dry run — output payload:")
        print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
