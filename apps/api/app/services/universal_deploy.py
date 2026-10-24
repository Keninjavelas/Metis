import asyncio
import json
import os
import tempfile
from typing import AsyncGenerator

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.entities import Artifact, WorkflowRun


class UniversalDeployService:
    """Runs the Terraform artifact produced by the pipeline.

    Only AWS output is executable Terraform today. Every other target is an
    explicitly-labelled simulation so the UI never claims to have provisioned
    infrastructure it did not create.
    """

    REAL_TERRAFORM_TARGETS = frozenset({"aws"})
    SIMULATED_TARGETS = frozenset({"azure", "gcp", "kubernetes", "local", "simulation"})
    SUPPORTED_TARGETS = REAL_TERRAFORM_TARGETS | SIMULATED_TARGETS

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
        return {
            "project_name": creds.get("project_name") or "metis-demo-deploy",
            "environment": creds.get("environment") or "production",
            "aws_region": creds.get("aws_region") or os.getenv("AWS_REGION", "us-east-1"),
        }

    @staticmethod
    def _aws_environment(user_creds: dict[str, str] | None) -> dict[str, str]:
        env = os.environ.copy()
        creds = user_creds or {}
        access_key = creds.get("aws_access_key") or env.get("AWS_ACCESS_KEY_ID")
        secret_key = creds.get("aws_secret_key") or env.get("AWS_SECRET_ACCESS_KEY")
        session_token = creds.get("aws_session_token") or env.get("AWS_SESSION_TOKEN")
        # Credentials stay in the subprocess environment; they are never
        # written to terraform.tfvars or emitted in the log stream.
        if access_key:
            env["AWS_ACCESS_KEY_ID"] = access_key
        if secret_key:
            env["AWS_SECRET_ACCESS_KEY"] = secret_key
        if session_token:
            env["AWS_SESSION_TOKEN"] = session_token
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

    async def deploy(
        self,
        project_id: str,
        target_cloud: str,
        db: Session,
        user_creds: dict[str, str] | None = None,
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

        if settings.simulation_mode_enabled:
            yield json.dumps(
                {"message": "SIMULATION_MODE_ENABLED is on. No cloud APIs will be called."}
            )
            async for msg in self._simulate_deploy(target):
                yield msg
            return

        if target not in self.REAL_TERRAFORM_TARGETS:
            yield json.dumps(
                {
                    "message": (
                        f"[SIMULATION] {target.upper()} has no executable Terraform output yet, "
                        "so this run replays a labelled simulation instead of provisioning "
                        "infrastructure."
                    )
                }
            )
            async for msg in self._simulate_deploy(target):
                yield msg
            return

        try:
            base_tf = await self.get_terraform_code(project_id, db)
        except Exception as exc:
            yield json.dumps({"type": "error", "message": f"Error fetching terraform: {exc}"})
            return

        tf_vars = self._build_variables(target, user_creds)
        env = self._aws_environment(user_creds)

        with tempfile.TemporaryDirectory() as tmpdir:
            # The generated AWS artifact already contains its terraform,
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
                            "to run real AWS deploys, or set SIMULATION_MODE_ENABLED=true to "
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
                        "Terraform apply complete. Infrastructure was created in AWS. "
                        "Container images still need to be pushed before the service serves traffic."
                    ),
                    "url": "/success",
                }
            )
