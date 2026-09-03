"""
Reverse PR & IaC Ingestion Engine (Batch 2 - Feature 4)

Ingests existing `main.tf` repositories or raw HCL manifests and auto-generates
missing ADRs, requirements briefs, and Mermaid architecture diagrams from legacy code.
"""

import re
from typing import Dict, Any, List


class ReverseIaCIngestionEngine:
    """
    Parses legacy Terraform HCL code and generates architectural reverse documentation.
    """

    @staticmethod
    def parse_hcl_resources(terraform_code: str) -> List[Dict[str, str]]:
        """Parses resource blocks from raw Terraform HCL."""
        pattern = r'resource\s+"([^"]+)"\s+"([^"]+)"'
        matches = re.findall(pattern, terraform_code)
        resources = []
        for res_type, res_name in matches:
            resources.append({"type": res_type, "name": res_name})
        return resources

    @classmethod
    def reverse_engineer_architecture(cls, terraform_code: str) -> Dict[str, Any]:
        """
        Reverse-engineers project brief, ADRs, and diagram definitions from Terraform code.
        """
        resources = cls.parse_hcl_resources(terraform_code)
        res_names = [r['name'] for r in resources]
        res_types = [r['type'] for r in resources]

        generated_brief = f"Ingested legacy infrastructure containing {len(resources)} resources ({', '.join(res_types[:5])})."

        generated_adr = {
            "title": "ADR: Ingested Legacy Infrastructure",
            "decision": f"Reverse-engineered architecture from {len(resources)} Terraform resources.",
            "context": f"Existing cloud state includes components: {', '.join(res_names[:5])}.",
            "status": "Accepted"
        }

        mermaid_diagram = "graph TD\n"
        for idx, res in enumerate(resources):
            clean_id = f"node_{idx}"
            mermaid_diagram += f"    {clean_id}[\"{res['type']}: {res['name']}\"]\n"

        return {
            "ingested_resources_count": len(resources),
            "generated_brief": generated_brief,
            "generated_adr": generated_adr,
            "mermaid_diagram": mermaid_diagram
        }


reverse_ingestion_engine = ReverseIaCIngestionEngine()
