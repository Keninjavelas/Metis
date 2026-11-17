"""
Reverse PR & IaC Ingestion Engine (Batch 2 - Feature 4)

Ingests existing `main.tf` HCL, Terraform `.tfstate` JSON, or `docker-compose.yml`
YAML and synthesizes normalized architecture services, datastores, connections,
requirements briefs, framework hints, ADRs, and Mermaid diagrams.
"""

from __future__ import annotations

import json
import re
from typing import Any

import yaml


class ReverseIaCIngestionEngine:
    """Parses HCL, `.tfstate`, or Compose files into normalized Metis architecture."""

    _DATASTORE_HINTS = ("db", "rds", "sql", "postgres", "mysql", "mongo", "redis", "cache", "s3", "storage", "bucket", "dynamo")

    @staticmethod
    def parse_hcl_resources(terraform_code: str) -> list[dict[str, str]]:
        pattern = r'resource\s+"([^"]+)"\s+"([^"]+)"'
        return [{"type": rtype, "name": rname} for rtype, rname in re.findall(pattern, terraform_code or "")]

    @staticmethod
    def parse_tfstate_resources(raw_json: str) -> list[dict[str, str]]:
        try:
            data = json.loads(raw_json)
        except Exception:
            return []
        out = []
        for res in data.get("resources") or []:
            if isinstance(res, dict) and res.get("type"):
                out.append({"type": str(res["type"]), "name": str(res.get("name") or "resource")})
        return out

    @staticmethod
    def parse_compose_resources(raw_yaml: str) -> tuple[list[dict[str, str]], list[tuple[str, str]]]:
        try:
            data = yaml.safe_load(raw_yaml) or {}
        except Exception:
            return [], []
        if not isinstance(data, dict) or not isinstance(data.get("services"), dict):
            return [], []
        resources = []
        edges: list[tuple[str, str]] = []
        for svc_name, cfg in data["services"].items():
            image = str((cfg or {}).get("image") or svc_name)
            resources.append({"type": f"docker.{image.split(':')[0]}", "name": str(svc_name)})
            for dep in (cfg or {}).get("depends_on") or []:
                edges.append((str(svc_name), str(dep)))
        return resources, edges

    @classmethod
    def reverse_engineer_architecture(cls, raw_input: str) -> dict[str, Any]:
        """Reverse-engineers normalized architecture, requirements, frameworks, ADRs, and diagrams."""
        text = (raw_input or "").strip()
        source_format = "hcl"
        compose_edges: list[tuple[str, str]] = []
        if text.startswith("{"):
            resources = cls.parse_tfstate_resources(text)
            source_format = "tfstate"
        else:
            hcl_resources = cls.parse_hcl_resources(text)
            if hcl_resources:
                resources = hcl_resources
                source_format = "hcl"
            else:
                resources, compose_edges = cls.parse_compose_resources(text)
                source_format = "docker_compose"

        provider = "aws"
        frameworks: list[str] = []
        for r in resources:
            rt = r["type"].lower()
            if rt.startswith("azurerm_"):
                provider = "azure"
            elif rt.startswith("google_"):
                provider = "gcp"
            elif rt.startswith("docker."):
                provider = "local"

        if "waf" in text.lower() or "kms" in text.lower() or "pci" in text.lower():
            frameworks.append("PCI DSS")
        if provider.upper() not in frameworks:
            frameworks.append(provider.upper())

        services: list[dict[str, str]] = []
        datastores: list[dict[str, str]] = []
        for res in resources:
            rt = res["type"].lower()
            label = f"{res['name']} ({res['type']})"
            if any(h in rt or h in res["name"].lower() for h in cls._DATASTORE_HINTS):
                datastores.append({"name": label, "purpose": f"Persistent {res['type']} resource"})
            else:
                services.append({"name": label, "responsibility": f"Imported {res['type']} workload"})

        if not services and datastores:
            services.append({"name": "Ingress API Gateway", "responsibility": "Primary workload entrypoint"})

        connections: list[dict[str, str]] = []
        if compose_edges:
            name_map = {r["name"]: f"{r['name']} ({r['type']})" for r in resources}
            for src, dst in compose_edges:
                connections.append({"source": name_map.get(src, src), "target": name_map.get(dst, dst), "label": "depends_on"})
        elif services and datastores:
            for ds in datastores:
                connections.append({"source": services[0]["name"], "target": ds["name"], "label": "persists"})

        res_names = [r["name"] for r in resources]
        res_types = [r["type"] for r in resources]
        inferred_reqs = [
            f"Operate imported {r['type']} component '{r['name']}' under {provider.upper()} guardrails"
            for r in resources[:8]
        ] or ["Maintain parity with imported infrastructure definition"]

        generated_brief = (
            f"Imported {source_format} infrastructure containing {len(resources)} resource(s) "
            f"on {provider.upper()}: {', '.join(res_types[:6]) or 'none'}."
        )
        generated_adr = {
            "decision": f"Adopt baseline for imported {provider.upper()} topology ({len(resources)} resources)",
            "context": f"Reverse-engineered from {source_format}: {', '.join(res_names[:5]) or 'baseline'}.",
            "alternatives_considered": ["Greenfield redesign", "In-place managed migration"],
            "pros": ["Preserves existing cloud resource state", "Enables immediate drift & cost auditing"],
            "cons": ["Legacy naming conventions carried forward"],
            "final_recommendation": "Manage imported resources under Metis Guardian drift monitoring.",
        }

        mermaid_diagram = "graph TD\n"
        for idx, res in enumerate(resources):
            mermaid_diagram += f'    node_{idx}["{res["type"]}: {res["name"]}"]\n'

        return {
            "source_format": source_format,
            "provider": provider,
            "frameworks": frameworks,
            "ingested_resources_count": len(resources),
            "resources": resources,
            "services": services,
            "datastores": datastores,
            "connections": connections,
            "inferred_requirements": inferred_reqs,
            "generated_brief": generated_brief,
            "generated_adr": generated_adr,
            "mermaid_diagram": mermaid_diagram,
        }


ReverseIngestionEngine = ReverseIaCIngestionEngine
reverse_ingestion_engine = ReverseIaCIngestionEngine()
