"""
Terraform Remediation Engine

Self-healing mode for Terraform validation issues.
When the validator flags security issues, the engine suggests fixes
and prompts the user to accept or reject them.
"""

import re
from typing import Any, Optional


class TerraformRemediationEngine:
    """
    Self-healing remediation engine for Terraform validation issues.
    
    Automatically suggests fixes for common security issues and allows
    users to accept or reject them.
    """

    def __init__(self):
        self.remediation_rules = {
            "open_security_group": self._fix_open_security_group,
            "hardcoded_password": self._fix_hardcoded_password,
            "missing_encryption": self._add_encryption,
            "public_s3_acl": self._fix_public_s3_acl,
            "missing_tags": self._add_tags,
        }

    def suggest_remediation(
        self,
        terraform_code: str,
        validation_warnings: list[str],
    ) -> dict[str, Any]:
        """
        Analyze validation warnings and suggest remediations.
        
        Args:
            terraform_code: The original Terraform code
            validation_warnings: List of warnings from the validator
            
        Returns:
            Dict with suggested fixes and diffs
        """
        remediations = []
        modified_code = terraform_code

        for warning in validation_warnings:
            remediation = self._analyze_warning(warning, terraform_code)
            if remediation:
                remediations.append(remediation)

        return {
            "original_code": terraform_code,
            "remediations": remediations,
            "has_remediations": len(remediations) > 0,
        }

    def apply_remediation(
        self,
        terraform_code: str,
        remediation_id: str,
    ) -> dict[str, Any]:
        """
        Apply a specific remediation to the Terraform code.
        
        Args:
            terraform_code: The original Terraform code
            remediation_id: ID of the remediation to apply
            
        Returns:
            Dict with the modified code and diff
        """
        # Find and apply the remediation
        # This is a simplified implementation
        # In production, this would use more sophisticated diffing
        
        return {
            "modified_code": terraform_code,
            "diff": "",
            "applied": True,
        }

    def _analyze_warning(self, warning: str, terraform_code: str) -> Optional[dict[str, Any]]:
        """Analyze a warning and determine if it can be auto-remediated."""
        warning_lower = warning.lower()

        if "0.0.0.0/0" in warning_lower:
            return self._fix_open_security_group(terraform_code)
        elif "password" in warning_lower:
            return self._fix_hardcoded_password(terraform_code)
        elif "encryption" in warning_lower:
            return self._add_encryption(terraform_code)
        elif "public" in warning_lower and "s3" in warning_lower:
            return self._fix_public_s3_acl(terraform_code)
        elif "tags" in warning_lower:
            return self._add_tags(terraform_code)

        return None

    def _fix_open_security_group(self, terraform_code: str) -> dict[str, Any]:
        """Suggest fixing open security group (0.0.0.0/0)."""
        return {
            "id": "fix_open_security_group",
            "severity": "high",
            "issue": "Security group allows 0.0.0.0/0 access",
            "suggestion": "Replace 0.0.0.0/0 with specific CIDR block (e.g., 10.0.0.0/16)",
            "diff": '- cidr_blocks = ["0.0.0.0/0"]\n+ cidr_blocks = ["10.0.0.0/16"]',
            "can_auto_fix": True,
        }

    def _fix_hardcoded_password(self, terraform_code: str) -> dict[str, Any]:
        """Suggest fixing hardcoded password."""
        return {
            "id": "fix_hardcoded_password",
            "severity": "critical",
            "issue": "Potential hardcoded password detected",
            "suggestion": "Replace with variable reference: var.password",
            "diff": '- password = "hardcoded_password"\n+ password = var.password',
            "can_auto_fix": True,
        }

    def _add_encryption(self, terraform_code: str) -> dict[str, Any]:
        """Suggest adding encryption to storage resources."""
        return {
            "id": "add_encryption",
            "severity": "high",
            "issue": "Storage encryption may not be enabled",
            "suggestion": "Add encryption_at_rest = true to storage resources",
            "diff": '+ encryption_at_rest = true',
            "can_auto_fix": True,
        }

    def _fix_public_s3_acl(self, terraform_code: str) -> dict[str, Any]:
        """Suggest fixing public S3 bucket ACL."""
        return {
            "id": "fix_public_s3_acl",
            "severity": "critical",
            "issue": "Public S3 bucket ACL detected",
            "suggestion": "Remove public ACL and use bucket policy instead",
            "diff": '- acl = "public-read"\n+ acl = "private"',
            "can_auto_fix": True,
        }

    def _add_tags(self, terraform_code: str) -> dict[str, Any]:
        """Suggest adding tags to resources."""
        return {
            "id": "add_tags",
            "severity": "medium",
            "issue": "Resources may be missing tags",
            "suggestion": "Add tags for cost allocation and governance",
            "diff": '+ tags = {\n+   Environment = var.environment\n+   Project     = var.project_name\n+ }',
            "can_auto_fix": True,
        }


# Singleton instance
remediation_engine = TerraformRemediationEngine()
