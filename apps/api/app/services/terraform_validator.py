"""
Terraform Validator

Validates generated Terraform code before outputting to prevent security issues.
Runs terraform validate and terraform plan in sandbox mode.
"""

import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any
import json


class TerraformValidator:
    """Validates Terraform code for syntax and basic security checks."""

    def __init__(self):
        self.required_terraform_version = ">= 1.0"
        self.terraform_available = shutil.which("terraform") is not None
        
        if not self.terraform_available:
            import logging
            logging.warning(
                "Terraform CLI not found. Falling back to static regex validation only. "
                "Install Terraform for full validation capabilities."
            )

    def validate(
        self,
        terraform_code: str,
        variables_code: str | None = None,
        dry_run: bool = True,
    ) -> dict[str, Any]:
        """
        Validate Terraform code with multiple checks.
        
        Args:
            terraform_code: The main Terraform HCL code
            variables_code: Optional variables.tf code
            dry_run: If True, run terraform plan without applying
            
        Returns:
            Dict with validation results including:
            - valid: bool
            - syntax_errors: list of errors
            - security_warnings: list of security issues
            - plan_output: terraform plan output (if dry_run=True)
            - estimated_cost: cost estimation if available
            - validation_mode: "full" or "static" (fallback)
        """
        results = {
            "valid": True,
            "syntax_errors": [],
            "security_warnings": [],
            "plan_output": None,
            "estimated_cost": None,
            "validation_mode": "full" if self.terraform_available else "static",
        }

        # Always run static security checks (these don't require Terraform CLI)
        results["security_warnings"] = self._security_checks(terraform_code)

        # If Terraform CLI is not available, only do static validation
        if not self.terraform_available:
            results["syntax_errors"].append(
                "Terraform CLI not installed. Only static regex validation performed. "
                "Install Terraform for full syntax validation and terraform plan."
            )
            return results

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir_path = Path(tmpdir)
            
            # Write Terraform files
            main_tf = tmpdir_path / "main.tf"
            main_tf.write_text(terraform_code, encoding="utf-8")
            
            if variables_code:
                variables_tf = tmpdir_path / "variables.tf"
                variables_tf.write_text(variables_code, encoding="utf-8")

            # Run terraform init
            try:
                init_result = subprocess.run(
                    ["terraform", "init"],
                    cwd=tmpdir_path,
                    capture_output=True,
                    text=True,
                    timeout=60,
                )
                if init_result.returncode != 0:
                    results["valid"] = False
                    results["syntax_errors"].append(f"Terraform init failed: {init_result.stderr}")
                    return results
            except subprocess.TimeoutExpired:
                results["valid"] = False
                results["syntax_errors"].append("Terraform init timed out")
                return results
            except FileNotFoundError:
                results["valid"] = False
                results["syntax_errors"].append("Terraform CLI not found. Please install Terraform.")
                return results

            # Run terraform validate
            try:
                validate_result = subprocess.run(
                    ["terraform", "validate"],
                    cwd=tmpdir_path,
                    capture_output=True,
                    text=True,
                    timeout=30,
                )
                if validate_result.returncode != 0:
                    results["valid"] = False
                    results["syntax_errors"].append(f"Validation failed: {validate_result.stderr}")
            except subprocess.TimeoutExpired:
                results["valid"] = False
                results["syntax_errors"].append("Terraform validate timed out")

            # Run terraform fmt -check to ensure consistent formatting
            try:
                fmt_result = subprocess.run(
                    ["terraform", "fmt", "-check"],
                    cwd=tmpdir_path,
                    capture_output=True,
                    text=True,
                    timeout=30,
                )
                if fmt_result.returncode != 0:
                    results["syntax_errors"].append("Code formatting is inconsistent. Run terraform fmt.")
            except subprocess.TimeoutExpired:
                results["syntax_errors"].append("Terraform fmt timed out")

            # Dry run with terraform plan if requested
            if dry_run and results["valid"]:
                plan_output = self._run_terraform_plan(tmpdir_path)
                results["plan_output"] = plan_output

        return results

    def _security_checks(self, terraform_code: str) -> list[str]:
        """Perform basic security checks on Terraform code."""
        warnings = []
        code_lower = terraform_code.lower()

        # Check for hardcoded credentials
        if "password" in code_lower and "var." not in code_lower:
            warnings.append("Potential hardcoded password detected. Use variables instead.")

        # Check for open security groups
        if 'cidr_blocks = ["0.0.0.0/0"]' in terraform_code:
            warnings.append("Security group allows 0.0.0.0/0 access. Consider restricting to specific IPs.")

        # Check for unencrypted storage
        if "storage_encrypted = false" in terraform_code or "encryption_at_rest" not in code_lower:
            warnings.append("Storage encryption may not be enabled. Consider enabling encryption at rest.")

        # Check for public S3 buckets
        if "acl" in code_lower and "public" in code_lower:
            warnings.append("Public S3 bucket ACL detected. Review bucket access policies.")

        # Check for missing tags
        if "tags" not in code_lower:
            warnings.append("Resources may be missing tags for cost allocation and governance.")

        return warnings

    def _run_terraform_plan(self, working_dir: Path) -> dict[str, Any]:
        """Run terraform plan and return the output."""
        try:
            # Run plan with JSON output for parsing
            plan_result = subprocess.run(
                ["terraform", "plan", "-out=tfplan"],
                cwd=working_dir,
                capture_output=True,
                text=True,
                timeout=120,
            )

            if plan_result.returncode != 0:
                return {
                    "success": False,
                    "output": plan_result.stdout + plan_result.stderr,
                }

            # Convert plan to JSON
            show_result = subprocess.run(
                ["terraform", "show", "-json", "tfplan"],
                cwd=working_dir,
                capture_output=True,
                text=True,
                timeout=30,
            )

            if show_result.returncode == 0:
                plan_json = json.loads(show_result.stdout)
                return {
                    "success": True,
                    "output": plan_result.stdout,
                    "json": plan_json,
                    "resource_changes": len(plan_json.get("resource_changes", [])),
                }

            return {
                "success": True,
                "output": plan_result.stdout,
            }

        except subprocess.TimeoutExpired:
            return {
                "success": False,
                "output": "Terraform plan timed out",
            }
        except json.JSONDecodeError:
            return {
                "success": True,
                "output": plan_result.stdout,
            }


# Singleton instance
validator = TerraformValidator()
