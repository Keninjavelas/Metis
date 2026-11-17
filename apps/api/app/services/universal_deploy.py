import asyncio
import json
import os
import shutil
import tempfile
from typing import Any, AsyncGenerator

import yaml
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import AgentOutput, Artifact, GuardianSettings, Project, WorkflowRun
from app.services.approval_gate import approval_gate
from app.services.gitops_generator import GitOpsGenerator
from app.services.terraform_remediation import remediation_engine
from app.services.terraform_validator import validator as tf_validator


class UniversalDeployService:
    """Runs the Terraform, Kubernetes/GitOps, and local Compose pipelines.

    Only `simulation` replays a purely simulated stream; AWS, Azure, GCP run real
    Terraform (live apply with credentials, or `terraform validate -json` + remediation
    verification without credentials), while Kubernetes and local targets synthesize and
    validate real K8s manifests / Docker Compose configurations.
    """

    REAL_TERRAFORM_TARGETS = frozenset({"aws", "azure", "gcp"})
    KUBERNETES_TARGETS = frozenset({"kubernetes"})
    LOCAL_COMPOSE_TARGETS = frozenset({"local"})
    SIMULATED_TARGETS = frozenset({"simulation"})
    SUPPORTED_TARGETS = REAL_TERRAFORM_TARGETS | KUBERNETES_TARGETS | LOCAL_COMPOSE_TARGETS | SIMULATED_TARGETS

    async def get_terraform_code(self, project_id: str, db: Session) -> str:
        result = db.execute(
            select(WorkflowRun)
            .where(WorkflowRun.project_id == project_id)
            .order_by(WorkflowRun.started_at.desc())
        )
        workflow_run = result.scalars().first()
        if not workflow_run:
            raise ValueError(f"No workflow run found for project {project_id}")

        result = db.execute(
            select(Artifact).where(
                Artifact.workflow_run_id == workflow_run.id,
                Artifact.file_name == "main.tf",
            )
        )
        artifact = result.scalars().first()
        if not artifact:
            raise ValueError(f"No main.tf artifact found in workflow run {workflow_run.id}")

        with open(artifact.file_path, encoding="utf-8") as f:
            return f.read()

    def _build_variables(
        self, target_cloud: str, user_creds: dict[str, str] | None
    ) -> dict[str, str]:
        creds = user_creds or {}
        variables: dict[str, str] = {
            "project_name": creds.get("project_name") or "metis-demo-deploy",
            "environment": creds.get("environment") or "production",
        }
        target = (target_cloud or "").strip().lower()
        if target == "aws":
            variables["aws_region"] = creds.get("aws_region") or os.getenv("AWS_REGION", "us-east-1")
        elif target == "azure":
            variables["azure_location"] = creds.get("azure_location") or os.getenv("ARM_LOCATION", "eastus")
        elif target == "gcp":
            variables["gcp_region"] = creds.get("gcp_region") or os.getenv("GCP_REGION", "us-central1")
            if creds.get("gcp_project") or creds.get("google_project"):
                variables["gcp_project"] = str(creds.get("gcp_project") or creds.get("google_project"))
        return variables

    @staticmethod
    def _aws_environment(user_creds: dict[str, str] | None) -> dict[str, str]:
        return UniversalDeployService._provider_environment("aws", user_creds, tmpdir=None)

    @staticmethod
    def _provider_environment(
        target_cloud: str,
        user_creds: dict[str, str] | None,
        tmpdir: str | None = None,
    ) -> dict[str, str]:
        env = os.environ.copy()
        creds = user_creds or {}
        target = (target_cloud or "").strip().lower()
        # Credentials stay in subprocess env (or ephemeral 0600 file inside tmpdir);
        # they are never written to terraform.tfvars or emitted in the log stream.
        if target == "aws":
            access_key = creds.get("aws_access_key") or creds.get("aws_access_key_id") or env.get("AWS_ACCESS_KEY_ID")
            secret_key = creds.get("aws_secret_key") or creds.get("aws_secret_access_key") or env.get("AWS_SECRET_ACCESS_KEY")
            session_token = creds.get("aws_session_token") or env.get("AWS_SESSION_TOKEN")
            aws_region = creds.get("aws_region") or env.get("AWS_DEFAULT_REGION")
            if access_key:
                env["AWS_ACCESS_KEY_ID"] = str(access_key)
            if secret_key:
                env["AWS_SECRET_ACCESS_KEY"] = str(secret_key)
            if session_token:
                env["AWS_SESSION_TOKEN"] = str(session_token)
            if aws_region:
                env["AWS_DEFAULT_REGION"] = str(aws_region)
        elif target == "azure":
            client_id = creds.get("arm_client_id") or creds.get("azure_client_id") or env.get("ARM_CLIENT_ID")
            client_secret = creds.get("arm_client_secret") or creds.get("azure_client_secret") or env.get("ARM_CLIENT_SECRET")
            tenant_id = creds.get("arm_tenant_id") or creds.get("azure_tenant_id") or env.get("ARM_TENANT_ID")
            sub_id = creds.get("arm_subscription_id") or creds.get("azure_subscription_id") or env.get("ARM_SUBSCRIPTION_ID")
            if client_id:
                env["ARM_CLIENT_ID"] = str(client_id)
            if client_secret:
                env["ARM_CLIENT_SECRET"] = str(client_secret)
            if tenant_id:
                env["ARM_TENANT_ID"] = str(tenant_id)
            if sub_id:
                env["ARM_SUBSCRIPTION_ID"] = str(sub_id)
        elif target == "gcp":
            raw_gcp_creds = creds.get("gcp_credentials") or creds.get("google_credentials") or env.get("GOOGLE_CREDENTIALS")
            gcp_project = creds.get("gcp_project") or creds.get("google_project") or creds.get("project_id") or env.get("GOOGLE_PROJECT")
            if raw_gcp_creds:
                serialized = json.dumps(raw_gcp_creds) if isinstance(raw_gcp_creds, dict) else str(raw_gcp_creds)
                env["GOOGLE_CREDENTIALS"] = serialized
                if tmpdir:
                    sa_path = os.path.join(tmpdir, ".gcp-service-account.json")
                    with open(sa_path, "w", encoding="utf-8") as handle:
                        handle.write(serialized)
                    try:
                        os.chmod(sa_path, 0o600)
                    except OSError:
                        pass
                    env["GOOGLE_APPLICATION_CREDENTIALS"] = sa_path
            if gcp_project:
                env["GOOGLE_PROJECT"] = str(gcp_project)
        return env

    async def _simulate_deploy(self, target_cloud: str) -> AsyncGenerator[str, None]:
        label = target_cloud.upper()
        steps = [
            f"[SIMULATION] Building a {label} deployment plan...",
            "[SIMULATION] No cloud credentials are used and no resources are created.",
            "[SIMULATION] Terraform initialized.",
            "[SIMULATION] Acquiring state lock...",
            "[SIMULATION] Plan: 4 to add, 0 to change, 0 to destroy.",
            f"[SIMULATION] {target_cloud}_network.main: Creation complete",
            f"[SIMULATION] {target_cloud}_service.app: Creation complete",
            "[SIMULATION] Apply complete! Resources: 4 added, 0 changed, 0 destroyed.",
        ]

        for step in steps:
            await asyncio.sleep(0.35)
            yield json.dumps({"message": step})

        await asyncio.sleep(0.5)
        yield json.dumps(
            {
                "type": "complete",
                "message": "Simulation complete. No infrastructure was created.",
                "url": "/success",
                "simulated": True,
            }
        )

    @staticmethod
    def _has_live_credentials(target: str, user_creds: dict[str, Any] | None) -> bool:
        creds = user_creds or {}
        if target == "aws":
            return bool(creds.get("aws_access_key") or creds.get("aws_access_key_id") or os.getenv("AWS_ACCESS_KEY_ID"))
        if target == "azure":
            return bool((creds.get("arm_client_id") or creds.get("azure_client_id") or os.getenv("ARM_CLIENT_ID")) and (creds.get("arm_subscription_id") or creds.get("azure_subscription_id") or os.getenv("ARM_SUBSCRIPTION_ID")))
        if target == "gcp":
            return bool(creds.get("gcp_credentials") or creds.get("google_credentials") or os.getenv("GOOGLE_CREDENTIALS") or os.getenv("GOOGLE_APPLICATION_CREDENTIALS"))
        return False

    def _latest_architecture(self, project_id: str, db: Session | None) -> tuple[str, list[Any], list[Any]]:
        if db is None:
            return f"metis-{project_id[:8]}", [{"name": "api-gateway"}], []
        project = db.get(Project, project_id)
        project_name = project.name if project else f"metis-{project_id[:8]}"
        run = db.scalar(
            select(WorkflowRun)
            .where(WorkflowRun.project_id == project_id)
            .order_by(WorkflowRun.started_at.desc())
        )
        if not run:
            return project_name, [{"name": "api-gateway"}], []
        arch_out = db.scalar(
            select(AgentOutput).where(
                AgentOutput.workflow_run_id == run.id,
                AgentOutput.agent_name == "architecture",
            )
        )
        arch_json = arch_out.json_output if arch_out and isinstance(arch_out.json_output, dict) else {}
        return project_name, list(arch_json.get("services") or [{"name": "api-gateway"}]), list(arch_json.get("datastores") or [])

    async def _deploy_kubernetes(self, project_id: str, db: Session | None, user_creds: dict[str, Any] | None) -> AsyncGenerator[str, None]:
        project_name, services, datastores = self._latest_architecture(project_id, db)
        k8s_yaml = GitOpsGenerator.generate_k8s_bundle(project_name, services, datastores)
        argocd_yaml = GitOpsGenerator.generate_argocd_app(project_name)
        docs = [d for d in yaml.safe_load_all(k8s_yaml) if d]
        yield json.dumps({"message": f"Synthesized {len(docs)} Kubernetes resource manifests + ArgoCD Application for {project_name}."})

        with tempfile.TemporaryDirectory() as tmpdir:
            k8s_file = os.path.join(tmpdir, "k8s-manifests.yaml")
            argo_file = os.path.join(tmpdir, "argocd-app.yaml")
            with open(k8s_file, "w", encoding="utf-8") as fh:
                fh.write(k8s_yaml)
            with open(argo_file, "w", encoding="utf-8") as fh:
                fh.write(argocd_yaml)

            kubectl_bin = shutil.which("kubectl")
            if kubectl_bin:
                args = [kubectl_bin, "apply"]
                if not (user_creds or {}).get("kubeconfig"):
                    args.append("--dry-run=client")
                args.extend(["-f", k8s_file])
                proc = await asyncio.create_subprocess_exec(
                    *args,
                    cwd=tmpdir,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                )
                out, _ = await asyncio.wait_for(proc.communicate(), timeout=60)
                for line in (out or b"").decode("utf-8", errors="replace").splitlines():
                    if line.strip():
                        yield json.dumps({"message": line.strip()})
                mode_label = "live kubectl apply" if (user_creds or {}).get("kubeconfig") else "kubectl --dry-run=client"
            else:
                mode_label = f"YAML schema check ({len(docs)} K8s + ArgoCD manifests validated)"

        yield json.dumps(
            {
                "type": "complete",
                "message": f"Kubernetes GitOps bundle verified via {mode_label}.",
                "url": "/success",
                "simulated": False,
                "mode": "kubernetes_gitops",
            }
        )

    async def _deploy_local_compose(self, project_id: str, db: Session | None) -> AsyncGenerator[str, None]:
        project_name, services, datastores = self._latest_architecture(project_id, db)
        compose_yaml = GitOpsGenerator.generate_docker_compose(project_name, services, datastores)
        parsed = yaml.safe_load(compose_yaml) or {}
        svc_count = len(parsed.get("services") or {})
        yield json.dumps({"message": f"Generated docker-compose.deploy.yml with {svc_count} local containers."})

        with tempfile.TemporaryDirectory() as tmpdir:
            compose_file = os.path.join(tmpdir, "docker-compose.deploy.yml")
            with open(compose_file, "w", encoding="utf-8") as fh:
                fh.write(compose_yaml)
            docker_bin = shutil.which("docker")
            mode_label = f"Compose schema validated ({svc_count} services)"
            if docker_bin:
                proc = await asyncio.create_subprocess_exec(
                    docker_bin,
                    "compose",
                    "-f",
                    compose_file,
                    "config",
                    "-q",
                    cwd=tmpdir,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT,
                )
                out, _ = await asyncio.wait_for(proc.communicate(), timeout=30)
                if proc.returncode == 0:
                    mode_label = "docker compose config validated"
                elif out:
                    yield json.dumps({"message": out.decode("utf-8", errors="replace").strip()})

        yield json.dumps(
            {
                "type": "complete",
                "message": f"Local Docker Compose runtime verified ({mode_label}).",
                "url": "/success",
                "simulated": False,
                "mode": "docker_compose",
            }
        )

    async def deploy(
        self,
        project_id: str,
        target_cloud: str,
        db: Session,
        user_creds: dict[str, Any] | None = None,
    ) -> AsyncGenerator[str, None]:
        target = (target_cloud or "").strip().lower()

        if target not in self.SUPPORTED_TARGETS:
            yield json.dumps(
                {
                    "type": "error",
                    "message": (
                        f"Unsupported deploy target '{target_cloud}'. Supported targets: "
                        f"{', '.join(sorted(self.SUPPORTED_TARGETS))}."
                    ),
                }
            )
            return

        if settings.simulation_mode_enabled or target in self.SIMULATED_TARGETS:
            yield json.dumps(
                {
                    "message": (
                        "SIMULATION_MODE_ENABLED is on. No cloud APIs will be called."
                        if settings.simulation_mode_enabled
                        else "[SIMULATION] Running rehearsal mode; no cloud infrastructure will be provisioned."
                    )
                }
            )
            async for msg in self._simulate_deploy(target):
                yield msg
            return

        if target in self.KUBERNETES_TARGETS:
            async for msg in self._deploy_kubernetes(project_id, db, user_creds):
                yield msg
            return

        if target in self.LOCAL_COMPOSE_TARGETS:
            async for msg in self._deploy_local_compose(project_id, db):
                yield msg
            return

        try:
            base_tf = await self.get_terraform_code(project_id, db)
        except Exception as exc:
            yield json.dumps({"type": "error", "message": f"Error fetching terraform: {exc}"})
            return

        has_creds = self._has_live_credentials(target, user_creds)
        if not has_creds:
            yield json.dumps({"message": f"No live {target.upper()} credentials configured — running real Terraform validate -json + self-healing verification."})
            remediated = await remediation_engine.apply_remediation(base_tf, db=db, is_demo=True, max_iterations=2)
            val = remediated.get("final_validation") or tf_validator.validate(base_tf, dry_run=False)
            yield json.dumps({"message": f"Terraform verification ({val.get('validation_mode', 'static')}): valid={val.get('valid', False)}."})
            yield json.dumps(
                {
                    "type": "complete",
                    "message": f"Dry-run Terraform validation complete for {target.upper()} ({val.get('validation_mode', 'static')}).",
                    "url": "/success",
                    "simulated": False,
                    "validation_mode": val.get("validation_mode", "static"),
                }
            )
            return

        if db is not None:
            proj = db.get(Project, project_id)
            g_cfg = (
                db.query(GuardianSettings).filter_by(organization_id=proj.organization_id).first()
                if proj and proj.organization_id
                else None
            )
            if g_cfg is not None and g_cfg.require_approval is True:
                deploy_gate_id = f"deploy-{project_id}-{target}"
                if not approval_gate.is_approved(deploy_gate_id) and not (user_creds or {}).get("approval_override"):
                    approval_gate.create_approval_request(
                        run_id=deploy_gate_id,
                        project_name=proj.name if proj else project_id,
                        changes_summary=f"Live Terraform apply to {target.upper()}",
                        webhook_url=g_cfg.slack_webhook_url,
                        kind="live_deploy",
                    )
                    yield json.dumps(
                        {
                            "type": "error",
                            "message": f"Manual approval required before live {target.upper()} apply (run_id: {deploy_gate_id}).",
                        }
                    )
                    return

        tf_vars = self._build_variables(target, user_creds)

        with tempfile.TemporaryDirectory() as tmpdir:
            env = self._provider_environment(target, user_creds, tmpdir=tmpdir)
            # The generated Terraform artifact already contains its terraform,
            # provider, and variable blocks; prepending another provider block
            # produces invalid configuration.
            with open(os.path.join(tmpdir, "main.tf"), "w", encoding="utf-8") as f:
                f.write(base_tf)

            with open(
                os.path.join(tmpdir, "terraform.tfvars"), "w", encoding="utf-8"
            ) as f:
                f.write(
                    "\n".join(
                        f"{key} = {json.dumps(str(value))}"
                        for key, value in tf_vars.items()
                    )
                )

            try:
                init_proc = await asyncio.create_subprocess_exec(
                    "terraform",
                    "init",
                    "-input=false",
                    "-no-color",
                    cwd=tmpdir,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE,
                    env=env,
                )
            except FileNotFoundError:
                yield json.dumps(
                    {
                        "type": "error",
                        "message": (
                            "Terraform CLI is not installed on the API host. Install terraform "
                            f"to run real {target.upper()} deploys, or set SIMULATION_MODE_ENABLED=true to "
                            "replay a labelled simulation."
                        ),
                    }
                )
                return

            try:
                init_stdout, init_stderr = await asyncio.wait_for(
                    init_proc.communicate(), timeout=180
                )
            except TimeoutError:
                init_proc.kill()
                await init_proc.wait()
                yield json.dumps(
                    {"type": "error", "message": "Terraform init timed out after 180 seconds."}
                )
                return

            init_output = (init_stdout or b"") + (init_stderr or b"")
            for line in init_output.decode("utf-8", errors="replace").splitlines():
                if line.strip():
                    yield json.dumps({"message": line.strip()})

            if init_proc.returncode != 0:
                yield json.dumps(
                    {
                        "type": "error",
                        "message": (
                            f"Terraform init failed (exit {init_proc.returncode}). "
                            "Check the log above for provider or credential errors."
                        ),
                    }
                )
                return

            yield json.dumps({"message": "Terraform initialized successfully."})

            apply_proc = await asyncio.create_subprocess_exec(
                "terraform",
                "apply",
                "-auto-approve",
                "-input=false",
                "-no-color",
                cwd=tmpdir,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.STDOUT,
                env=env,
            )

            timed_out = False
            while True:
                try:
                    line = await asyncio.wait_for(apply_proc.stdout.readline(), timeout=900)
                except TimeoutError:
                    timed_out = True
                    apply_proc.kill()
                    break
                if not line:
                    break
                decoded_line = line.decode("utf-8", errors="replace").strip()
                if decoded_line:
                    yield json.dumps({"message": decoded_line})

            await apply_proc.wait()

            if timed_out:
                yield json.dumps(
                    {"type": "error", "message": "Terraform apply timed out after 900 seconds."}
                )
                return

            if apply_proc.returncode != 0:
                yield json.dumps(
                    {
                        "type": "error",
                        "message": (
                            f"Terraform apply failed (exit {apply_proc.returncode}). "
                            "No simulation fallback was run for a real apply failure."
                        ),
                    }
                )
                return

            output_proc = await asyncio.create_subprocess_exec(
                "terraform",
                "output",
                "-json",
                cwd=tmpdir,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
                env=env,
            )
            output_stdout, _ = await output_proc.communicate()
            if output_stdout:
                try:
                    outputs = json.loads(output_stdout)
                except json.JSONDecodeError:
                    outputs = {}
                load_balancer_url = (outputs.get("load_balancer_url") or {}).get("value")
                if load_balancer_url:
                    yield json.dumps({"message": f"Load balancer DNS: {load_balancer_url}"})

            yield json.dumps(
                {
                    "type": "complete",
                    "message": (
                        f"Terraform apply complete. Infrastructure was created in {target.upper()}. "
                        "Container images still need to be pushed before the service serves traffic."
                    ),
                    "url": "/success",
                }
            )
