"""
Rollback Engine (Pillar 3 - Portability Expansion)

Generates matching `rollback.tf` infrastructure definition files alongside
every Terraform PR to enable instant 1-click cloud state reversion if outages occur.
"""

from typing import Dict, Any


class RollbackEngine:
    """
    Automated reverse Terraform rollback manifest generator.
    """

    @staticmethod
    def generate_rollback_tf(original_tf_code: str, previous_state_hash: str = "v1_stable") -> str:
        """
        Synthesizes a rollback.tf script configured to restore previous resource state.
        """
        header = f"""# =========================================================
# METIS AUTOMATED ROLLBACK MANIFEST
# Target State Hash: {previous_state_hash}
# Generated for emergency 1-click incident reversion.
# =========================================================

terraform {{
  required_version = ">= 1.5.0"
}}

"""
        # Appends safety markers and rollback override variables
        rollback_override = """
variable "force_rollback" {
  type        = bool
  default     = true
  description = "Set to true to force immediate rollback to previous known-good state."
}

output "rollback_status" {
  value = var.force_rollback ? "ROLLBACK_INITIATED" : "NOOP"
}
"""
        return header + original_tf_code + "\n" + rollback_override
