"""Guardian orchestrator: scheduled drift detection and remediation flow.

Runs daily, fetches diffs, and triggers remediation flow only when diffs exist.
This implementation is headless and intentionally conservative: it refuses to
call the LLM when the diff is empty, and it respects token limits by truncating
large diffs.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
from datetime import datetime
from typing import Any

try:
    from apscheduler.schedulers.background import BackgroundScheduler
except Exception:  # pragma: no cover - fallback for test environments without APScheduler
    class BackgroundScheduler:  # minimal noop scheduler used during tests
        def __init__(self, *args, **kwargs):
            pass

        def add_job(self, *args, **kwargs):
            return None

        def start(self):
            return None

        def shutdown(self, wait: bool = False):
            return None
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import GuardianSettings
from app.schemas.domain import GuideResponse
from app.services import git_integration
from app.services.approval_gate import approval_gate
from app.services.baseline_service import BaselineService
from app.services.cloud_scanner import get_cloud_diff, parse_tfstate_or_hcl_topology
from app.services.incident_correlation import IncidentCorrelationEngine
from app.services.llm import generate_or_fallback
from app.services.slack_bot import SlackBotService
from app.services.structured_logging import log as s_log

logger = logging.getLogger(__name__)

def _approx_token_count(s: str) -> int:
    return max(1, len(s) // 4)


def _truncate_diff_for_llm(diff: dict[str, Any]) -> dict[str, Any]:
    # Use configured token budget
    budget = getattr(settings, "guardian_max_input_tokens", 1000)
    payload = json.dumps(diff, default=str)
    approx_tokens = _approx_token_count(payload)
    if approx_tokens <= budget:
        return diff

    # Deterministic schema-aware summarization
    def _is_sensitive_key(k: str) -> bool:
        lowered = k.lower()
        return any(s in lowered for s in ("secret", "password", "private", "key", "token", "credentials"))

    def _compact_item(item: Any) -> Any:
        # Keep primitives and shallow non-sensitive fields; flatten nested structures
        if isinstance(item, dict):
            compacted = {}
            for k in sorted(item.keys()):
                if _is_sensitive_key(k):
                    continue
                v = item[k]
                if isinstance(v, (str, int, float, bool)):
                    compacted[k] = v
                else:
                    compacted[k] = str(v)
            return compacted
        elif isinstance(item, (list, tuple)):
            return [_compact_item(x) for x in item[:2]]
        else:
            return item

    compact: dict[str, Any] = {k: {} for k in ("added", "removed", "modified")}
    for section in ("added", "removed", "modified"):
        sec = diff.get(section, {}) or {}
        for rtype, items in sorted(sec.items()):
            kept_raw = items[:2]
            kept = [_compact_item(i) for i in kept_raw]
            remainder = items[2:]
            rem_hash = None
            if remainder:
                h = hashlib.sha256(json.dumps(remainder, sort_keys=True, default=str).encode("utf-8")).hexdigest()
                rem_hash = h
            # Determine schema keys observed in examples
            schema_keys = set()
            for ex in kept_raw:
                if isinstance(ex, dict):
                    schema_keys.update(k for k in ex.keys() if not _is_sensitive_key(k))
            compact[section][rtype] = {
                "count": len(items),
                "examples": kept,
                "remainder_hash": rem_hash,
                "schema": sorted(schema_keys),
            }
    compact["truncated"] = True
    compact["original_approx_tokens"] = approx_tokens
    compact["token_budget"] = budget
    return compact


VALID_CLOUD_PROVIDERS = {"aws", "azure", "gcp"}


def _resolve_cloud_provider(frameworks: list[str] | None) -> str:
    for candidate in frameworks or []:
        if isinstance(candidate, str) and candidate.strip().lower() in VALID_CLOUD_PROVIDERS:
            return candidate.strip().lower()
    return "aws"


class GuardianOrchestrator:
    def __init__(self, db: Session):
        self.db = db
        self.baseline_service = BaselineService(db)
        self.scheduler = BackgroundScheduler()

    def _run_for_project(self, project) -> None:
        project_id = project.id
        provider = _resolve_cloud_provider(getattr(project, "frameworks", None))
        # Load credentials from project/provider configuration (out of scope)
        credentials = {}
        guardian_run_id = f"guardian-{project_id}-{int(datetime.utcnow().timestamp())}"

        # Per-run counters for LLM call and tokens
        llm_calls = 0
        tokens_used = {"input": 0, "output": 0}

        baseline = self.baseline_service.get_latest_baseline(project_id, provider)
        baseline_snapshot = baseline.state_snapshot if baseline else None
        if baseline_snapshot is None:
            baseline_snapshot = self._load_latest_terraform_baseline(project_id, provider)

        diff = get_cloud_diff(provider, credentials, project_id=project_id, baseline_snapshot=baseline_snapshot)

        if not any(diff.get(k) for k in ("added", "removed", "modified")):
            logger.info(json.dumps({"message": "No drift detected", "project_id": project_id}))
            return

        minimal = _truncate_diff_for_llm(diff)

        prompt = (
            "Here is the infrastructure drift. Generate safe Terraform HCL to revert these resources to their baseline state. "
            "Follow exact naming conventions. Only output Terraform code files in JSON-wrapped format."
        )

        # Respect token budget by truncating payload

        # Call LLM to generate remediation Terraform
        try:
            # Use generate_or_fallback to produce a GuideResponse with terraform in `answer`
            brief_text = prompt + "\nContext:\n" + json.dumps(minimal)
            # generate_or_fallback is async; run it synchronously here
            # Enforce per-run limits before calling
            max_calls = getattr(settings, "max_llm_calls_per_run", 50)
            token_budget = getattr(settings, "guardian_max_input_tokens", 1000)
            if llm_calls >= max_calls:
                s_log("warning", "LLM call limit reached", guardian_run_id=guardian_run_id, project_id=project_id)
                return

            result, metadata = asyncio.run(
                generate_or_fallback(
                    db=self.db,
                    task_name="guardian_remediation",
                    brief=brief_text,
                    response_model=GuideResponse,
                    context={"project_id": project_id, "diff_preview": minimal},
                    is_demo=False,
                )
            )

            # Update counters
            llm_calls += 1
            tok = metadata.get("token_count", {"input": 0, "output": 0})
            tokens_used["input"] += tok.get("input", 0)
            tokens_used["output"] += tok.get("output", 0)

            # Enforce token budget (considering input+output)
            if tokens_used["input"] + tokens_used["output"] > token_budget:
                s_log(
                    "error",
                    "Token budget exceeded",
                    guardian_run_id=guardian_run_id,
                    project_id=project_id,
                    tokens_used=tokens_used,
                    token_budget=token_budget,
                )
                return

            terraform_code = result.answer

            # Validate via TerraformValidator
            from app.services.terraform_validator import validator

            validation = validator.validate(terraform_code, dry_run=True)
            if not validation.get("valid"):
                logger.error(json.dumps({"message": "Terraform validation failed", "details": validation, "project_id": project_id}))
                # Single retry: feed back validation errors to the LLM
                retry_brief = brief_text + "\nValidationErrors:\n" + json.dumps(validation)
                # Retry once, but enforce call and token limits
                if llm_calls + 1 > max_calls:
                    s_log("warning", "LLM retry skipped due to max calls", guardian_run_id=guardian_run_id, project_id=project_id)
                    return

                retry_result, retry_meta = asyncio.run(
                    generate_or_fallback(
                        db=self.db,
                        task_name="guardian_remediation",
                        brief=retry_brief,
                        response_model=GuideResponse,
                        context={"project_id": project_id, "diff_preview": minimal, "validation": validation},
                        is_demo=False,
                    )
                )

                llm_calls += 1
                rtok = retry_meta.get("token_count", {"input": 0, "output": 0})
                tokens_used["input"] += rtok.get("input", 0)
                tokens_used["output"] += rtok.get("output", 0)

                if tokens_used["input"] + tokens_used["output"] > token_budget:
                    s_log(
                        "error",
                        "Token budget exceeded after retry",
                        guardian_run_id=guardian_run_id,
                        project_id=project_id,
                        tokens_used=tokens_used,
                        token_budget=token_budget,
                    )
                    return

                terraform_code = retry_result.answer
                validation = validator.validate(terraform_code, dry_run=True)
                if not validation.get("valid"):
                    logger.error(json.dumps({"message": "Terraform validation retry failed", "details": validation, "project_id": project_id}))
                    return

            # Do not advance the baseline here: the remediation PR is only a
            # proposal until it is merged and applied. The next scan will
            # capture the real post-remediation state.

            # Enforce optional manual approval gate & dispatch formatted Slack alerts when configured
            org_id = getattr(project, "organization_id", None)
            guardian_cfg = (
                self.db.query(GuardianSettings).filter_by(organization_id=org_id).first()
                if isinstance(org_id, str) and org_id
                else None
            )
            raw_name = getattr(project, "name", None)
            project_label = raw_name if isinstance(raw_name, str) and raw_name else project_id
            raw_slack_url = getattr(guardian_cfg, "slack_webhook_url", None) if guardian_cfg is not None else None
            slack_url = (
                raw_slack_url
                if isinstance(raw_slack_url, str) and raw_slack_url.startswith("https://")
                else None
            )
            if guardian_cfg is not None and getattr(guardian_cfg, "require_approval", False) is True:
                if not approval_gate.is_approved(guardian_run_id):
                    approval_req = approval_gate.create_approval_request(
                        run_id=guardian_run_id,
                        project_name=project_label,
                        changes_summary=json.dumps(minimal)[:240],
                        webhook_url=slack_url,
                    )
                    s_log(
                        "info",
                        "Guardian remediation queued for manual approval",
                        project_id=project_id,
                        guardian_run_id=guardian_run_id,
                        approval_status=approval_req["status"],
                    )
                    return

            # Create a PR with the proposed Terraform (git integration handles remote)
            try:
                affected = sorted(
                    {
                        bucket
                        for sec in ("added", "modified", "removed")
                        for bucket in (diff.get(sec) or {}).keys()
                    }
                )
                usg_graph = self._load_latest_state_graph(project_id)
                correlation = IncidentCorrelationEngine.correlate_incident(
                    incident_id=guardian_run_id,
                    title=f"Cloud Drift on {project_label}",
                    affected_services=affected or [provider],
                    root_cause="Unapproved infrastructure drift detected against baseline snapshot.",
                    state_graph=usg_graph,
                    drift_diff=diff,
                )
                pr = git_integration.create_pr(
                    project_id=project_id,
                    title=f"guardian/remediation/{project_id}",
                    files={"main.tf": terraform_code, "README.md": "Proposed remediation by Guardian"},
                    body=json.dumps({"guardian_run_id": guardian_run_id, "correlation": correlation}),
                )
                s_log("info", "Guardian remediation PR created", pr=pr, project_id=project_id, guardian_run_id=guardian_run_id)
                if slack_url:
                    alert_payload = SlackBotService.format_guardian_alert(
                        project_name=project_label,
                        guardian_run_id=guardian_run_id,
                        provider=provider,
                        diff_summary=minimal,
                        approval_required=False,
                        pr_url=pr.get("pr_url") if isinstance(pr, dict) else None,
                    )
                    try:
                        import urllib.request

                        req = urllib.request.Request(
                            slack_url,
                            data=json.dumps(alert_payload).encode("utf-8"),
                            headers={"Content-Type": "application/json"},
                            method="POST",
                        )
                        with urllib.request.urlopen(req, timeout=5):
                            pass
                    except Exception:
                        pass
            except Exception:
                s_log("error", "Failed to create PR", project_id=project_id, guardian_run_id=guardian_run_id)

        except Exception:
            s_log("error", "Guardian run failed", project_id=project_id, guardian_run_id=guardian_run_id)

    def _load_latest_state_graph(self, project_id: str) -> dict[str, Any] | None:
        from sqlalchemy import select

        from app.models.entities import AgentOutput, WorkflowRun

        if not hasattr(self.db, "scalar"):
            return None
        row = self.db.scalar(
            select(AgentOutput)
            .join(WorkflowRun, AgentOutput.workflow_run_id == WorkflowRun.id)
            .where(
                WorkflowRun.project_id == project_id,
                AgentOutput.agent_name == "unified_state_graph",
            )
            .order_by(AgentOutput.created_at.desc())
        )
        return row.json_output if row and isinstance(row.json_output, dict) else None

    def _load_latest_terraform_baseline(self, project_id: str, provider: str) -> dict[str, Any] | None:
        from pathlib import Path

        from sqlalchemy import select

        from app.models.entities import Artifact, WorkflowRun

        artifact = self.db.scalar(
            select(Artifact)
            .join(WorkflowRun, Artifact.workflow_run_id == WorkflowRun.id)
            .where(
                WorkflowRun.project_id == project_id,
                Artifact.artifact_type == "terraform",
                Artifact.file_name == "main.tf",
            )
            .order_by(Artifact.created_at.desc())
        )
        if not artifact or not artifact.file_path:
            return None
        try:
            hcl = Path(artifact.file_path).read_text(encoding="utf-8")
            return parse_tfstate_or_hcl_topology(hcl, provider=provider)
        except Exception:
            return None

    def schedule_daily(self, *, run_immediately: bool = True):
        interval = settings.guardian_interval_hours or 24
        kwargs: dict[str, Any] = {"id": "guardian_daily_scan", "replace_existing": True}
        if run_immediately:
            kwargs["next_run_time"] = datetime.now()
        self.scheduler.add_job(self.run_all_projects, "interval", hours=interval, **kwargs)
        self.scheduler.start()

    def shutdown(self) -> None:
        if hasattr(self.scheduler, "shutdown"):
            try:
                self.scheduler.shutdown(wait=False)
            except Exception:
                pass

    def run_all_projects(self, organization_id: str | None = None):
        # Lazy import to avoid circular deps at module import time
        from sqlalchemy import select

        from app.models.entities import Project

        statement = select(Project)
        if organization_id:
            statement = statement.where(Project.organization_id == organization_id)
        projects = self.db.scalars(statement).all()
        for project in projects:
            try:
                self._run_for_project(project)
            except Exception:
                logger.exception("Error running guardian for project %s", project.id)


def build_orchestrator(db: Session) -> GuardianOrchestrator:
    return GuardianOrchestrator(db)


__all__ = ["GuardianOrchestrator", "build_orchestrator"]
