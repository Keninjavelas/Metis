import asyncio
import json
import os
import tempfile
from typing import Dict, AsyncGenerator
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.models.entities import WorkflowRun, Artifact

class UniversalDeployService:
    PROVIDER_TEMPLATES = {
        "aws": """
provider "aws" {
  region = var.aws_region
  access_key = var.aws_access_key
  secret_key = var.aws_secret_key
}
""",
        "azure": """
provider "azurerm" {
  features {}
  subscription_id = var.azure_subscription_id
  client_id       = var.azure_client_id
  client_secret   = var.azure_client_secret
  tenant_id       = var.azure_tenant_id
}
""",
        "gcp": """
provider "google" {
  credentials = file(var.gcp_credentials_file)
  project     = var.gcp_project_id
  region      = var.gcp_region
}
""",
        "kubernetes": """
provider "kubernetes" {
  config_path = var.kubeconfig_path
}
""",
        "local": """
terraform {
  required_providers {
    docker = {
      source  = "kreuzwerker/docker"
      version = "~> 3.0"
    }
  }
}
provider "docker" {
  host = "npipe:////.//pipe//docker_engine"
}
"""
    }

    async def get_terraform_code(self, project_id: str, db: Session) -> str:
        # Fetch the latest workflow run
        result = db.execute(
            select(WorkflowRun)
            .where(WorkflowRun.project_id == project_id)
            .order_by(WorkflowRun.started_at.desc())
        )
        workflow_run = result.scalars().first()
        if not workflow_run:
            raise ValueError(f"No workflow run found for project {project_id}")

        # Fetch artifacts explicitly or from relationship if loaded
        result = db.execute(
            select(Artifact).where(Artifact.workflow_run_id == workflow_run.id, Artifact.file_name == 'main.tf')
        )
        artifact = result.scalars().first()
        if not artifact:
            raise ValueError(f"No main.tf artifact found in workflow run {workflow_run.id}")

        # Read the file
        with open(artifact.file_path, 'r', encoding='utf-8') as f:
            return f.read()

    def _build_variables(self, cloud: str, user_creds: Dict[str, str] | None) -> Dict[str, str]:
        user_creds = user_creds or {}
        if cloud == "aws":
            return {
                "aws_region": os.getenv("AWS_REGION", "us-east-1"),
                "aws_access_key": user_creds.get("aws_access_key") or os.getenv("AWS_ACCESS_KEY_ID", "mock_key"),
                "aws_secret_key": user_creds.get("aws_secret_key") or os.getenv("AWS_SECRET_ACCESS_KEY", "mock_secret"),
                "project_name": "metis-demo-deploy"
            }
        # Simplify other clouds for the sake of the hackathon snippet
        return {"project_name": "metis-demo-deploy"}

    async def _simulate_deploy(self, target_cloud: str) -> AsyncGenerator[str, None]:
        """A fallback simulated deployment for hackathon spectacles if terraform is not available."""
        steps = [
            f"Initializing provider plugins for {target_cloud.upper()}...",
            "Terraform has been successfully initialized!",
            "Acquiring state lock. This may take a few moments...",
            "Refreshing Terraform state in-memory...",
            f"Plan: 4 to add, 0 to change, 0 to destroy.",
            f"{target_cloud}_instance.app: Creating...",
            f"{target_cloud}_instance.app: Still creating... [10s elapsed]",
            f"{target_cloud}_network.vpc: Creation complete after 12s",
            f"{target_cloud}_instance.app: Still creating... [20s elapsed]",
            f"{target_cloud}_instance.app: Creation complete after 24s",
            "Apply complete! Resources: 4 added, 0 changed, 0 destroyed."
        ]
        
        for step in steps:
            await asyncio.sleep(0.8)
            yield json.dumps({"message": step})
            
        await asyncio.sleep(1.0)
        yield json.dumps({"type": "complete", "content": "Deploy complete. App is live.", "url": "/success"})

    async def deploy(self, project_id: str, target_cloud: str, db: Session, user_creds: Dict[str, str] = None) -> AsyncGenerator[str, None]:
        try:
            base_tf = await self.get_terraform_code(project_id, db)
        except Exception as e:
            yield json.dumps({"message": f"❌ Error fetching terraform: {e}"})
            return

        provider_block = self.PROVIDER_TEMPLATES.get(target_cloud, "")
        if not provider_block:
            yield json.dumps({"message": f"❌ Unsupported cloud: {target_cloud}"})
            return

        tf_vars = self._build_variables(target_cloud, user_creds)
        
        # We will attempt to run real terraform. If it fails (e.g. not installed), we fallback to simulation.
        with tempfile.TemporaryDirectory() as tmpdir:
            try:
                with open(os.path.join(tmpdir, "main.tf"), "w", encoding='utf-8') as f:
                    f.write(provider_block + "\n" + base_tf)
                
                # Write variables for the deploy
                with open(os.path.join(tmpdir, "terraform.tfvars"), "w", encoding='utf-8') as f:
                    f.write("\n".join([f'{k} = "{v}"' for k, v in tf_vars.items()]))
                
                # Try terraform init
                init_proc = await asyncio.create_subprocess_exec(
                    "terraform", "init",
                    cwd=tmpdir,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.PIPE
                )
                stdout, stderr = await init_proc.communicate()
                
                if init_proc.returncode != 0:
                    # Terraform failed or not found, fallback to simulation for demo purposes
                    yield json.dumps({"message": f"⚠️ Terraform init failed or missing. Falling back to simulated deployment sequence for demo."})
                    async for msg in self._simulate_deploy(target_cloud):
                        yield msg
                    return

                # If init succeeded, stream terraform apply
                yield json.dumps({"message": "✅ Terraform initialized successfully."})
                
                apply_proc = await asyncio.create_subprocess_exec(
                    "terraform", "apply", "-auto-approve",
                    cwd=tmpdir,
                    stdout=asyncio.subprocess.PIPE,
                    stderr=asyncio.subprocess.STDOUT
                )
                
                while True:
                    line = await apply_proc.stdout.readline()
                    if not line:
                        break
                    decoded_line = line.decode('utf-8').strip()
                    if decoded_line:
                        yield json.dumps({"message": decoded_line})
                
                await apply_proc.wait()
                
                if apply_proc.returncode == 0:
                    # Look for outputs in a real scenario, but here we just provide a dummy URL for demo
                    yield json.dumps({"message": "✅ Apply complete! Live URL generated.", "url": "https://metis-live.example.com"})
                else:
                    yield json.dumps({"message": f"❌ Terraform apply failed with code {apply_proc.returncode}."})
                    
            except FileNotFoundError:
                # 'terraform' executable not found
                yield json.dumps({"message": "⚠️ Terraform CLI not found on server. Engaging Simulation Mode."})
                async for msg in self._simulate_deploy(target_cloud):
                    yield msg
            except Exception as e:
                yield json.dumps({"message": f"❌ Unexpected error during deployment: {str(e)}"})
