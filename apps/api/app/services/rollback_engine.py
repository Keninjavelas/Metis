"""
Rollback Engine (Pillar 3 - Portability Expansion)

Compares current Terraform HCL against the previous baseline/run HCL (when available)
to synthesize a state-diff `rollback.tf` manifest and executable `rollback.sh`
recovery script alongside every workflow run's Terraform bundle.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

_RESOURCE_RE = re.compile(r'resource\s+"([^"]+)"\s+"([^"]+)"')


def _extract_resource_addresses(hcl: str) -> list[str]:
    return [f"{rtype}.{rname}" for rtype, rname in _RESOURCE_RE.findall(hcl or "")]


class RollbackEngine:
    """Automated reverse Terraform rollback manifest and recovery script generator."""

    @classmethod
    def generate_recovery_plan(
        cls,
        target_tf_code: str,
        *,
        previous_tf_code: str | None = None,
        previous_state_hash: str | None = None,
    ) -> dict[str, Any]:
        target_addrs = _extract_resource_addresses(target_tf_code)
        prev_addrs = _extract_resource_addresses(previous_tf_code or "")

        target_set = set(target_addrs)
        prev_set = set(prev_addrs)

        added_resources = [addr for addr in target_addrs if addr not in prev_set]
        removed_resources = [addr for addr in prev_addrs if addr not in target_set]
        retained_resources = [addr for addr in target_addrs if addr in prev_set]

        source_for_hash = previous_tf_code if previous_tf_code is not None else target_tf_code
        state_hash = previous_state_hash or hashlib.sha256((source_for_hash or "").encode("utf-8")).hexdigest()[:12]

        restore_hcl = previous_tf_code.strip() if previous_tf_code and previous_tf_code.strip() else target_tf_code.strip()
        rollback_tf = cls.generate_rollback_tf(
            restore_hcl,
            previous_state_hash=state_hash,
            added_resources=added_resources,
            removed_resources=removed_resources,
        )

        target_flags = " ".join(f"-target={addr}" for addr in (removed_resources or prev_addrs)[:20])
        destroy_cmds = "\n".join(
            f'terraform destroy -auto-approve -input=false -target="{addr}"' for addr in added_resources
        )
        apply_cmd = (
            f"terraform apply -auto-approve -input=false {target_flags}".strip()
            if target_flags
            else "terraform apply -auto-approve -input=false"
        )
        rollback_sh = (
            "#!/usr/bin/env bash\n"
            "set -euo pipefail\n"
            f"# Metis Automated Rollback Script (Target baseline hash: {state_hash})\n"
            'WORKDIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"\n'
            'cp "$WORKDIR/rollback.tf" "$WORKDIR/main.tf"\n'
            "terraform init -input=false -no-color\n"
            + (f"{destroy_cmds}\n" if destroy_cmds else "")
            + f"{apply_cmd}\n"
        )

        return {
            "state_hash": state_hash,
            "has_previous_baseline": bool(previous_tf_code and previous_tf_code.strip()),
            "added_resources": added_resources,
            "removed_resources": removed_resources,
            "retained_resources": retained_resources,
            "rollback_tf": rollback_tf,
            "rollback_sh": rollback_sh,
        }

    @staticmethod
    def generate_rollback_tf(
        original_tf_code: str,
        previous_state_hash: str = "v1_stable",
        previous_tf_code: str | None = None,
        added_resources: list[str] | None = None,
        removed_resources: list[str] | None = None,
    ) -> str:
        """Synthesizes a rollback.tf manifest configured to restore prior resource state."""
        restore_body = (previous_tf_code or original_tf_code or "").strip()
        added_comment = ", ".join(added_resources or []) or "none"
        removed_comment = ", ".join(removed_resources or []) or "none"
        has_terraform_block = bool(re.search(r"(?m)^\s*terraform\s*\{", restore_body))
        terraform_header = (
            ""
            if has_terraform_block
            else "terraform {\n  required_version = \">= 1.5.0\"\n}\n\n"
        )
        header = (
            "# =========================================================\n"
            "# METIS AUTOMATED ROLLBACK MANIFEST\n"
            f"# Target State Hash: {previous_state_hash}\n"
            f"# Added Resources to Destroy: {added_comment}\n"
            f"# Baseline Resources to Restore: {removed_comment}\n"
            "# Generated for emergency 1-click incident reversion.\n"
            "# =========================================================\n\n"
            f"{terraform_header}"
        )
        has_force_var = 'variable "force_rollback"' in restore_body
        rollback_override = (
            ""
            if has_force_var
            else """
variable "force_rollback" {
  type        = bool
  default     = true
  description = "Set to true to force immediate rollback to previous known-good state."
}

output "rollback_status" {
  value = var.force_rollback ? "ROLLBACK_INITIATED" : "NOOP"
}
"""
        )
        return header + restore_body + ("\n" + rollback_override if rollback_override else "\n")
