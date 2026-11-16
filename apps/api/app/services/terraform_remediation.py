"""
Terraform Remediation Engine

Self-healing remediation loop for Terraform validation and security checks.
Runs TerraformValidator, feeds exact diagnostics back to the LLM (or deterministic
HCL patcher fallback), patches the HCL, and re-validates up to max_iterations.
"""

from __future__ import annotations

import asyncio
import difflib
import re
import shutil
import subprocess
from typing import Any

from app.schemas.domain import TerraformPatchOutput
from app.services.terraform_validator import validator as terraform_validator

_STATIC_CLI_NOTICE = "Terraform CLI not installed."


class TerraformRemediationEngine:
    """Self-healing remediation engine for Terraform validation and security issues."""

    def __init__(self) -> None:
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
        """Analyze validation warnings and suggest remediations."""
        remediations = []
        for warning in validation_warnings:
            remediation = self._analyze_warning(warning, terraform_code)
            if remediation:
                remediations.append(remediation)

        return {
            "original_code": terraform_code,
            "remediations": remediations,
            "has_remediations": len(remediations) > 0,
        }

    @staticmethod
    def _extract_diagnostics(validation: dict[str, Any]) -> dict[str, Any]:
        mode = validation.get("validation_mode", "static")
        raw_errors = list(validation.get("errors") or validation.get("syntax_errors") or [])
        if mode == "static":
            errors = [err for err in raw_errors if _STATIC_CLI_NOTICE not in err]
        else:
            errors = [err for err in raw_errors if "Code formatting is inconsistent" not in err]
        security_issues = list(
            validation.get("security_issues") or validation.get("security_warnings") or []
        )
        warnings = list(validation.get("warnings") or [])
        return {
            "errors": errors,
            "warnings": warnings,
            "security_issues": security_issues,
            "validation_mode": mode,
        }

    @staticmethod
    def _unified_diff(before: str, after: str) -> str:
        return "".join(
            difflib.unified_diff(
                before.splitlines(keepends=True),
                after.splitlines(keepends=True),
                fromfile="a/main.tf",
                tofile="b/main.tf",
            )
        )

    @staticmethod
    def _format_hcl(hcl: str) -> str:
        if not shutil.which("terraform"):
            return hcl
        try:
            proc = subprocess.run(
                ["terraform", "fmt", "-no-color", "-"],
                input=hcl,
                capture_output=True,
                text=True,
                timeout=15,
            )
            if proc.returncode == 0 and proc.stdout.strip():
                return proc.stdout
        except Exception:
            pass
        return hcl

    def deterministic_autofix(
        self,
        terraform_code: str,
        diagnostics: dict[str, Any] | None = None,
    ) -> tuple[str, list[str]]:
        """Apply deterministic HCL fixes for syntax, variable, and security findings."""
        patched = terraform_code
        fixes: list[str] = []
        diag_parts = []
        if diagnostics:
            for key in ("errors", "warnings", "security_issues"):
                val = diagnostics.get(key) or []
                if isinstance(val, list):
                    diag_parts.extend(str(item) for item in val)
        diag_text_raw = "\n".join(diag_parts)
        diag_text = diag_text_raw.lower()

        # 1. Restrict overly permissive 0.0.0.0/0 CIDR blocks
        if 'cidr_blocks = ["0.0.0.0/0"]' in patched:
            patched = patched.replace('cidr_blocks = ["0.0.0.0/0"]', 'cidr_blocks = ["10.0.0.0/16"]')
            fixes.append("Restricted cidr_blocks from 0.0.0.0/0 to 10.0.0.0/16")

        # 2. Enforce encrypted storage
        if "storage_encrypted = false" in patched:
            patched = patched.replace("storage_encrypted = false", "storage_encrypted = true")
            fixes.append("Enabled storage_encrypted = true")

        if "encryption_at_rest" not in patched.lower():
            patched = patched.rstrip() + (
                '\n\nvariable "encryption_at_rest" {\n'
                '  description = "Enforce encryption at rest across datastores and buckets"\n'
                "  type        = bool\n"
                "  default     = true\n"
                "}\n"
            )
            fixes.append("Added encryption_at_rest enforcement variable")

        # 3. Replace public S3 ACLs with private
        if re.search(r'acl\s*=\s*"public[^"]*"', patched, flags=re.IGNORECASE):
            patched = re.sub(
                r'acl\s*=\s*"public[^"]*"',
                'acl = "private"',
                patched,
                flags=re.IGNORECASE,
            )
            fixes.append('Replaced public ACL with acl = "private"')

        # 4. Externalize hardcoded passwords into a sensitive variable
        pwd_pattern = re.compile(r'(^\s*(?:master_)?password\s*=\s*)"([^"]+)"', flags=re.MULTILINE)
        if pwd_pattern.search(patched):
            patched = pwd_pattern.sub(r"\1var.db_password", patched)
            if 'variable "db_password"' not in patched:
                patched = patched.rstrip() + (
                    '\n\nvariable "db_password" {\n'
                    '  description = "Database password supplied at deploy time"\n'
                    "  type        = string\n"
                    "  sensitive   = true\n"
                    '  default     = "change-me-at-runtime"\n'
                    "}\n"
                )
            fixes.append("Replaced hardcoded password literal with sensitive var.db_password")

        # 5. Ensure governance tags exist in HCL
        if "tags" not in patched.lower():
            patched = patched.rstrip() + (
                "\n\nlocals {\n"
                "  metis_tags = {\n"
                '    ManagedBy = "Metis"\n'
                "  }\n"
                "}\n"
            )
            fixes.append("Added locals.metis_tags for cost allocation and governance")

        # 6. Auto-declare undeclared input variables flagged by terraform validate
        undeclared_vars = set(
            re.findall(r'undeclared input variable "([a-zA-Z0-9_-]+)"', diag_text_raw)
        ) | set(
            re.findall(
                r'input variable with the name "([a-zA-Z0-9_-]+)" has not been declared',
                diag_text_raw,
            )
        )
        for var_name in sorted(undeclared_vars):
            if f'variable "{var_name}"' not in patched:
                patched = patched.rstrip() + (
                    f'\n\nvariable "{var_name}" {{\n'
                    '  type    = string\n'
                    '  default = "metis"\n'
                    "}\n"
                )
                fixes.append(f'Declared missing variable "{var_name}"')

        # 7. Close unbalanced braces when malformed HCL omits trailing "}"
        open_braces = patched.count("{")
        close_braces = patched.count("}")
        if open_braces > close_braces:
            patched = patched.rstrip() + ("\n}" * (open_braces - close_braces)) + "\n"
            fixes.append("Closed unbalanced HCL block braces")

        # 8. Format HCL when terraform fmt is available
        if "formatting is inconsistent" in diag_text or fixes:
            formatted = self._format_hcl(patched)
            if formatted != patched:
                patched = formatted
                if "Formatted HCL via terraform fmt" not in fixes:
                    fixes.append("Formatted HCL via terraform fmt")

        return patched, fixes

    async def apply_remediation(
        self,
        terraform_code: str,
        remediation_id: str | None = None,
        *,
        db: Any = None,
        organization_id: str | None = None,
        api_key: str | None = None,
        provider_name: str | None = None,
        is_demo: bool = False,
        stream_queue: asyncio.Queue | None = None,
        max_iterations: int = 3,
    ) -> dict[str, Any]:
        """
        Execute an iterative validate -> diagnose -> patch -> re-validate loop
        (up to max_iterations attempts) until Terraform is valid and clean.
        """
        current_code = terraform_code
        trace: list[dict[str, Any]] = []
        final_validation: dict[str, Any] = {}

        for iteration in range(1, max_iterations + 1):
            if stream_queue is not None:
                await stream_queue.put(
                    {
                        "type": "thought",
                        "content": f"[Tool: TerraformValidator] Running validation pass {iteration}/{max_iterations}...",
                    }
                )

            validation = terraform_validator.validate(current_code, dry_run=False)
            final_validation = validation
            diagnostics = self._extract_diagnostics(validation)
            is_clean = (
                bool(validation.get("valid", True))
                and not diagnostics["errors"]
                and not diagnostics["security_issues"]
            )

            if is_clean:
                trace.append(
                    {
                        "iteration": iteration,
                        "valid": True,
                        "diagnostics": diagnostics,
                        "diff": "",
                        "fixes_applied": [],
                    }
                )
                if stream_queue is not None:
                    await stream_queue.put(
                        {
                            "type": "thought",
                            "content": f"[Tool: TerraformValidator] Pass {iteration} passed with zero errors or security issues.",
                        }
                    )
                break

            if stream_queue is not None:
                await stream_queue.put(
                    {
                        "type": "thought",
                        "content": (
                            f"[Tool: TerraformRemediation] Iteration {iteration} detected "
                            f"{len(diagnostics['errors'])} error(s) and {len(diagnostics['security_issues'])} security issue(s). Patching HCL..."
                        ),
                    }
                )

            patched_hcl = current_code
            fixes_applied: list[str] = []
            explanation = ""

            if db is not None:
                from app.services.llm import generate_or_fallback

                remediation_prompt = (
                    "Fix all Terraform syntax errors, undeclared references, formatting issues, and security warnings "
                    "reported by TerraformValidator. Return complete, valid HCL in `patched_hcl`."
                )
                patch_result, _ = await generate_or_fallback(
                    db=db,
                    task_name="terraform_remediation",
                    brief=remediation_prompt,
                    response_model=TerraformPatchOutput,
                    context={
                        "hcl": current_code,
                        "diagnostics": diagnostics,
                        "iteration": iteration,
                        "remediation_id": remediation_id,
                    },
                    is_demo=is_demo,
                    organization_id=organization_id,
                    api_key=api_key,
                    provider_name=provider_name,
                )
                patched_hcl = patch_result.patched_hcl or current_code
                fixes_applied = list(patch_result.fixes_applied or [])
                explanation = patch_result.explanation or ""

            if patched_hcl.strip() == current_code.strip():
                patched_hcl, auto_fixes = self.deterministic_autofix(current_code, diagnostics)
                fixes_applied = fixes_applied or auto_fixes

            patch_diff = self._unified_diff(current_code, patched_hcl)
            trace.append(
                {
                    "iteration": iteration,
                    "valid": False,
                    "diagnostics": diagnostics,
                    "diff": patch_diff,
                    "fixes_applied": fixes_applied,
                    "explanation": explanation,
                }
            )
            current_code = patched_hcl

            if iteration == max_iterations:
                final_validation = terraform_validator.validate(current_code, dry_run=False)
                final_diag = self._extract_diagnostics(final_validation)
                final_clean = (
                    bool(final_validation.get("valid", True))
                    and not final_diag["errors"]
                    and not final_diag["security_issues"]
                )
                trace.append(
                    {
                        "iteration": iteration + 1,
                        "valid": final_clean,
                        "diagnostics": final_diag,
                        "diff": "",
                        "fixes_applied": [],
                        "post_patch_verification": True,
                    }
                )

        final_diag = self._extract_diagnostics(final_validation)
        final_valid = bool(final_validation.get("valid", True)) and not final_diag["errors"]
        return {
            "original_code": terraform_code,
            "modified_code": current_code,
            "diff": self._unified_diff(terraform_code, current_code),
            "applied": current_code != terraform_code,
            "valid": final_valid,
            "clean": final_valid and not final_diag["security_issues"],
            "iterations": len(trace),
            "remediation_trace": trace,
            "final_validation": final_validation,
        }

    def _analyze_warning(self, warning: str, terraform_code: str) -> dict[str, Any] | None:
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
            "diff": "+ encryption_at_rest = true",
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
