"""
Terraform Validator

Validates generated Terraform code before outputting to prevent security issues.
Runs terraform validate and terraform plan in sandbox mode.
"""

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
from pathlib import Path
from typing import Any

_WARM_CACHE_LOCK = threading.Lock()
_IMPLICIT_PROVIDER_PREFIXES = {
    "aws_": ("aws", "hashicorp/aws"),
    "azurerm_": ("azurerm", "hashicorp/azurerm"),
    "google_": ("google", "hashicorp/google"),
    "random_": ("random", "hashicorp/random"),
    "kubernetes_": ("kubernetes", "hashicorp/kubernetes"),
    "helm_": ("helm", "hashicorp/helm"),
}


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
            "errors": [],
            "warnings": [],
            "security_warnings": [],
            "security_issues": [],
            "plan_output": None,
            "estimated_cost": None,
            "validation_mode": "full" if self.terraform_available else "static",
        }

        # Always run static security checks (these don't require Terraform CLI)
        security_findings = self._security_checks(terraform_code)
        results["security_warnings"] = security_findings
        results["security_issues"] = list(security_findings)

        # If Terraform CLI is not available, only do static validation
        if not self.terraform_available:
            notice = (
                "Terraform CLI not installed. Only static regex validation performed. "
                "Install Terraform for full syntax validation and terraform plan."
            )
            results["syntax_errors"].append(notice)
            results["warnings"].append(notice)
            return results

        env = os.environ.copy()
        if not env.get("TF_PLUGIN_CACHE_DIR"):
            cache_dir = Path(tempfile.gettempdir()) / "metis-tf-plugin-cache"
            cache_dir.mkdir(parents=True, exist_ok=True)
            env["TF_PLUGIN_CACHE_DIR"] = str(cache_dir)

        warm_dir = self._ensure_warm_provider_workspace(terraform_code, env)

        with tempfile.TemporaryDirectory() as tmpdir:
            tmpdir_path = Path(tmpdir)
            linked_tf_dir: Path | None = None

            try:
                # Write Terraform files
                main_tf = tmpdir_path / "main.tf"
                main_tf.write_text(terraform_code, encoding="utf-8")

                if variables_code:
                    variables_tf = tmpdir_path / "variables.tf"
                    variables_tf.write_text(variables_code, encoding="utf-8")

                used_warm_cache = False
                if warm_dir is not None:
                    lock_src = warm_dir / ".terraform.lock.hcl"
                    tf_src = warm_dir / ".terraform"
                    lock_dst = tmpdir_path / ".terraform.lock.hcl"
                    tf_dst = tmpdir_path / ".terraform"
                    if tf_src.exists():
                        if lock_src.exists():
                            shutil.copy2(lock_src, lock_dst)
                        linked_tf_dir = self._link_or_copy_dir(tf_src, tf_dst)
                        used_warm_cache = True

                if not used_warm_cache:
                    init_err = self._run_terraform_init(tmpdir_path, env)
                    if init_err:
                        results["valid"] = False
                        results["syntax_errors"].append(init_err)
                        results["errors"].append(init_err)
                        return results

                # Run terraform validate -json for structured diagnostics
                try:
                    validate_result = subprocess.run(
                        ["terraform", "validate", "-json", "-no-color"],
                        cwd=tmpdir_path,
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=30,
                    )
                    if (
                        validate_result.returncode != 0
                        and used_warm_cache
                        and self._needs_reinit(validate_result.stdout, validate_result.stderr)
                    ):
                        # Warm cache didn't satisfy all providers in this config; fall back to clean init.
                        self._remove_path(tmpdir_path / ".terraform")
                        self._remove_path(tmpdir_path / ".terraform.lock.hcl")
                        linked_tf_dir = None
                        init_err = self._run_terraform_init(tmpdir_path, env)
                        if init_err:
                            results["valid"] = False
                            results["syntax_errors"].append(init_err)
                            results["errors"].append(init_err)
                            return results
                        validate_result = subprocess.run(
                            ["terraform", "validate", "-json", "-no-color"],
                            cwd=tmpdir_path,
                            env=env,
                            capture_output=True,
                            text=True,
                            timeout=30,
                        )

                    if validate_result.returncode != 0:
                        results["valid"] = False
                        parsed_errors = self._parse_validate_json(
                            validate_result.stdout, validate_result.stderr
                        )
                        results["syntax_errors"].extend(parsed_errors)
                        results["errors"].extend(parsed_errors)
                except subprocess.TimeoutExpired:
                    results["valid"] = False
                    results["syntax_errors"].append("Terraform validate timed out")
                    results["errors"].append("Terraform validate timed out")
                except FileNotFoundError:
                    err = "Terraform CLI not found. Please install Terraform."
                    results["valid"] = False
                    results["syntax_errors"].append(err)
                    results["errors"].append(err)
                    return results

                # Run terraform fmt -check to ensure consistent formatting
                try:
                    fmt_result = subprocess.run(
                        ["terraform", "fmt", "-check"],
                        cwd=tmpdir_path,
                        env=env,
                        capture_output=True,
                        text=True,
                        timeout=30,
                    )
                    if fmt_result.returncode != 0:
                        fmt_msg = "Code formatting is inconsistent. Run terraform fmt."
                        results["syntax_errors"].append(fmt_msg)
                        results["warnings"].append(fmt_msg)
                except subprocess.TimeoutExpired:
                    results["syntax_errors"].append("Terraform fmt timed out")
                    results["warnings"].append("Terraform fmt timed out")

                # Dry run with terraform plan if requested
                if dry_run and results["valid"]:
                    plan_output = self._run_terraform_plan(tmpdir_path, env=env)
                    results["plan_output"] = plan_output
            finally:
                # Explicitly detach symlink/junction before TemporaryDirectory removes tmpdir
                if linked_tf_dir is not None and linked_tf_dir.exists():
                    self._remove_path(linked_tf_dir)

        return results

    @staticmethod
    def _extract_provider_fingerprint_hcl(terraform_code: str) -> str:
        """Build a canonical `terraform { required_providers { ... } }` HCL snippet for warm caching."""
        detected: dict[str, str] = {}
        for prefix, (alias, source) in _IMPLICIT_PROVIDER_PREFIXES.items():
            if re.search(rf'\b(?:resource|data)\s+"{prefix}[a-z0-9_]+"', terraform_code):
                detected[alias] = source

        match = re.search(r"required_providers\s*\{", terraform_code)
        if match:
            brace_start = match.end() - 1
            depth = 0
            for idx in range(brace_start, len(terraform_code)):
                ch = terraform_code[idx]
                if ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth == 0:
                        block = terraform_code[match.start() : idx + 1].strip()
                        missing = [
                            f'    {alias} = {{ source = "{source}" }}'
                            for alias, source in sorted(detected.items())
                            if not re.search(rf'\b{re.escape(alias)}\s*=', block)
                        ]
                        if missing:
                            insert_at = block.rfind("}")
                            block = block[:insert_at].rstrip() + "\n" + "\n".join(missing) + "\n  }"
                        return f"terraform {{\n  {block}\n}}\n"

        if not detected:
            return ""
        lines = [
            f'    {alias} = {{ source = "{source}" }}'
            for alias, source in sorted(detected.items())
        ]
        return "terraform {\n  required_providers {\n" + "\n".join(lines) + "\n  }\n}\n"

    @classmethod
    def _ensure_warm_provider_workspace(
        cls, terraform_code: str, env: dict[str, str]
    ) -> Path | None:
        """Initialize provider plugins once per provider fingerprint in a shared warm directory."""
        providers_hcl = cls._extract_provider_fingerprint_hcl(terraform_code)
        if not providers_hcl:
            return None

        cache_key = hashlib.sha256(providers_hcl.encode("utf-8")).hexdigest()[:16]
        warm_dir = Path(tempfile.gettempdir()) / "metis-tf-warm-init" / cache_key
        ready_marker = warm_dir / ".ready"

        with _WARM_CACHE_LOCK:
            if (
                ready_marker.exists()
                and (warm_dir / ".terraform").exists()
            ):
                return warm_dir

            warm_dir.mkdir(parents=True, exist_ok=True)
            (warm_dir / "main.tf").write_text(providers_hcl, encoding="utf-8")
            try:
                proc = subprocess.run(
                    ["terraform", "init", "-backend=false", "-input=false", "-no-color"],
                    cwd=warm_dir,
                    env=env,
                    capture_output=True,
                    text=True,
                    timeout=120,
                )
            except (subprocess.TimeoutExpired, FileNotFoundError):
                return None

            if proc.returncode == 0 and (warm_dir / ".terraform").exists():
                ready_marker.write_text("ok", encoding="utf-8")
                return warm_dir
        return None

    @staticmethod
    def _link_or_copy_dir(src: Path, dst: Path) -> Path:
        """Symlink or Windows-junction `src` to `dst`, falling back to a recursive copy."""
        if dst.exists() or dst.is_symlink():
            TerraformValidator._remove_path(dst)
        try:
            os.symlink(src, dst, target_is_directory=True)
            return dst
        except OSError:
            pass
        if os.name == "nt":
            proc = subprocess.run(
                ["cmd", "/c", "mklink", "/J", str(dst), str(src)],
                capture_output=True,
                text=True,
            )
            if proc.returncode == 0 and dst.exists():
                return dst
        shutil.copytree(src, dst)
        return dst

    @staticmethod
    def _remove_path(target: Path) -> None:
        if not target.exists() and not target.is_symlink():
            return
        if target.is_symlink():
            target.unlink()
            return
        if os.name == "nt":
            try:
                # Junction points behave like empty directories to os.rmdir without deleting targets
                os.rmdir(target)
                return
            except OSError:
                pass
        if target.is_dir():
            shutil.rmtree(target, ignore_errors=True)
        else:
            target.unlink(missing_ok=True)

    @staticmethod
    def _run_terraform_init(working_dir: Path, env: dict[str, str]) -> str | None:
        try:
            init_result = subprocess.run(
                ["terraform", "init", "-backend=false", "-input=false", "-no-color"],
                cwd=working_dir,
                env=env,
                capture_output=True,
                text=True,
                timeout=60,
            )
            if init_result.returncode != 0:
                return f"Terraform init failed: {init_result.stderr}"
        except subprocess.TimeoutExpired:
            return "Terraform init timed out"
        except FileNotFoundError:
            return "Terraform CLI not found. Please install Terraform."
        return None

    @staticmethod
    def _needs_reinit(stdout: str, stderr: str) -> bool:
        combined = f"{stdout}\n{stderr}".lower()
        markers = (
            "could not load plugin",
            "inconsistent dependency lock file",
            "missing required provider",
            "required plugins are not installed",
            "please run \"terraform init\"",
        )
        return any(marker in combined for marker in markers)

    @staticmethod
    def _parse_validate_json(stdout: str, stderr: str) -> list[str]:
        """Extract clean diagnostic messages from `terraform validate -json`."""
        try:
            payload = json.loads(stdout or "{}")
            diagnostics = payload.get("diagnostics", [])
            messages = []
            for diag in diagnostics:
                summary = diag.get("summary", "Validation error")
                detail = diag.get("detail", "")
                rng = diag.get("range") or {}
                start = rng.get("start") or {}
                line = start.get("line")
                loc = f"line {line}: " if line else ""
                messages.append(f"{loc}{summary}" + (f" - {detail}" if detail else ""))
            if messages:
                return messages
        except json.JSONDecodeError:
            pass
        return [f"Validation failed: {stderr or stdout}"]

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

        # Check for unencrypted storage across AWS/Azure/GCP attributes
        encryption_markers = (
            "encryption_at_rest",
            "storage_encrypted = true",
            "transparent_data_encryption_enabled = true",
            "encryption_key_name",
        )
        if "storage_encrypted = false" in terraform_code or not any(
            marker in code_lower for marker in encryption_markers
        ):
            warnings.append("Storage encryption may not be enabled. Consider enabling encryption at rest.")

        # Check for public S3 buckets
        if "acl" in code_lower and "public" in code_lower:
            warnings.append("Public S3 bucket ACL detected. Review bucket access policies.")

        # Check for missing tags or labels
        if "tags" not in code_lower and "labels" not in code_lower:
            warnings.append("Resources may be missing tags for cost allocation and governance.")

        return warnings

    def _run_terraform_plan(self, working_dir: Path, env: dict[str, str] | None = None) -> dict[str, Any]:
        """Run terraform plan and return the output."""
        try:
            # Run plan with JSON output for parsing
            plan_result = subprocess.run(
                ["terraform", "plan", "-out=tfplan", "-no-color"],
                cwd=working_dir,
                env=env,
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
                env=env,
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
