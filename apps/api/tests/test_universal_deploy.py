import asyncio
import json
from pathlib import Path

import pytest

from app.core.config import settings
from app.services.universal_deploy import UniversalDeployService


async def collect(stream):
    return [json.loads(chunk) async for chunk in stream]


@pytest.fixture(autouse=True)
def no_sleep(monkeypatch):
    async def _sleep(_seconds):
        return None

    monkeypatch.setattr(asyncio, "sleep", _sleep)


@pytest.mark.asyncio
async def test_simulation_target_is_labelled_simulation(monkeypatch):
    monkeypatch.setattr(settings, "simulation_mode_enabled", False)
    service = UniversalDeployService()

    events = await collect(service.deploy("project-1", "simulation", None))

    assert events[-1]["type"] == "complete"
    assert events[-1]["simulated"] is True
    assert events[-1]["url"] == "/success"
    assert any("[SIMULATION]" in event.get("message", "") for event in events)
    assert all(
        event.get("simulated") or "[SIMULATION]" in event.get("message", "")
        for event in events
    )


@pytest.mark.asyncio
@pytest.mark.parametrize("target,expected_mode", [("kubernetes", "kubernetes_gitops"), ("local", "docker_compose")])
async def test_kubernetes_and_local_targets_synthesize_and_verify_real_configs(target, expected_mode, monkeypatch):
    monkeypatch.setattr(settings, "simulation_mode_enabled", False)
    service = UniversalDeployService()

    events = await collect(service.deploy("project-1", target, None))

    assert events[-1]["type"] == "complete"
    assert events[-1]["simulated"] is False
    assert events[-1]["mode"] == expected_mode
    assert events[-1]["url"] == "/success"


@pytest.mark.asyncio
async def test_simulation_mode_forces_aws_without_touching_the_database(monkeypatch):
    monkeypatch.setattr(settings, "simulation_mode_enabled", True)
    service = UniversalDeployService()

    events = await collect(service.deploy("project-1", "aws", None))

    assert any("SIMULATION_MODE_ENABLED" in event.get("message", "") for event in events)
    assert events[-1]["simulated"] is True
    assert events[-1]["url"] == "/success"


@pytest.mark.asyncio
async def test_unsupported_target_returns_a_single_error(monkeypatch):
    monkeypatch.setattr(settings, "simulation_mode_enabled", False)
    service = UniversalDeployService()

    events = await collect(service.deploy("project-1", "oracle", None))

    assert len(events) == 1
    assert events[0]["type"] == "error"
    assert "Unsupported deploy target" in events[0]["message"]


@pytest.mark.asyncio
async def test_aws_uses_the_generated_artifact_verbatim_and_keeps_secrets_out_of_tfvars(
    monkeypatch,
):
    monkeypatch.setattr(settings, "simulation_mode_enabled", False)
    service = UniversalDeployService()
    generated = (
        'terraform {\n  required_providers {\n    aws = { source = "hashicorp/aws" }\n'
        "  }\n}\n"
    )

    async def fake_terraform_code(_project_id, _db):
        return generated

    monkeypatch.setattr(service, "get_terraform_code", fake_terraform_code)

    captured = {}

    async def fake_exec(*args, **kwargs):
        captured["args"] = args
        captured["main_tf"] = (Path(kwargs["cwd"]) / "main.tf").read_text()
        captured["tfvars"] = (Path(kwargs["cwd"]) / "terraform.tfvars").read_text()
        captured["env"] = kwargs["env"]
        raise FileNotFoundError("terraform")

    monkeypatch.setattr(asyncio, "create_subprocess_exec", fake_exec)

    events = await collect(
        service.deploy(
            "project-1",
            "aws",
            None,
            {
                "aws_access_key": "AKIATEST",
                "aws_secret_key": "super-secret",
                "aws_region": "eu-west-1",
            },
        )
    )

    assert captured["args"] == ("terraform", "init", "-input=false", "-no-color")
    assert captured["main_tf"] == generated
    assert 'aws_region = "eu-west-1"' in captured["tfvars"]
    assert "aws_access_key" not in captured["tfvars"]
    assert "AKIATEST" not in captured["tfvars"]
    assert "super-secret" not in captured["tfvars"]
    assert captured["env"]["AWS_ACCESS_KEY_ID"] == "AKIATEST"
    assert captured["env"]["AWS_SECRET_ACCESS_KEY"] == "super-secret"
    assert events[-1]["type"] == "error"
    assert "Terraform CLI is not installed" in events[-1]["message"]
