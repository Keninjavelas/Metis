from __future__ import annotations

import json
import re
from typing import Any

import httpx
from pydantic import BaseModel

from app.core.config import settings
from app.schemas.domain import (
    ArchitectureOutput,
    ComplianceFrameworkOutput,
    ComplianceOutput,
    DeliveryPlanOutput,
    RequirementsExtraction,
    RiskItem,
    RiskOutput,
    ServiceDefinition,
)


def _sentences(text: str) -> list[str]:
    return [item.strip(" -\n\t") for item in re.split(r"[.\n]+", text) if item.strip()]


class BaseProvider:
    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> BaseModel:
        raise NotImplementedError


class DeterministicProvider(BaseProvider):
    def _requirements(self, brief: str) -> RequirementsExtraction:
        lines = _sentences(brief)
        functional = list(dict.fromkeys(lines[:6]))
        if "platform" in brief.lower():
            functional.append("Provide an internal dashboard for architecture, risks, compliance, and roadmap outputs.")
        if "api" in brief.lower():
            functional.append("Expose an external API surface for partner or merchant integration.")
        if "fraud" in brief.lower():
            functional.append("Support fraud monitoring, suspicious activity flagging, and analyst review workflows.")

        non_functional = []
        text = brief.lower()
        if "pci" in text:
            non_functional.append("Maintain PCI DSS alignment across payment data flows and supporting systems.")
        if "soc2" in text or "audit" in text:
            non_functional.append("Support SOC 2 style controls for access, monitoring, and change management.")
        if "99.95" in text or "uptime" in text:
            non_functional.append("Design for 99.95% service availability with graceful degradation.")
        if "million" in text or "scale" in text or "5 million" in text:
            non_functional.append("Scale predictably for large user traffic, partner growth, and burst events.")
        non_functional.append("Provide observability, traceability, and auditable decision records.")

        constraints = []
        if "aws" in text:
            constraints.append("Primary deployment target is AWS.")
        constraints.append("Human review remains required before final artifact approval.")
        constraints.append("Outputs must be exportable as JSON, DOCX, PDF, PPTX, SVG, and PNG.")

        assumptions = [
            "The organization can provide subject matter reviewers for architecture and compliance sign-off.",
            "Critical integrations such as identity, billing, or monitoring can be connected through well-defined APIs.",
            "The initial MVP prioritizes deterministic outputs and editable artifacts over perfect domain depth.",
        ]

        stakeholders = [
            "Executive sponsor",
            "Solution architect",
            "Security and compliance lead",
            "Engineering manager",
            "Delivery manager",
        ]
        if "merchant" in text or "partner" in text:
            stakeholders.append("External partner or merchant team")

        return RequirementsExtraction(
            functional_requirements=list(dict.fromkeys(functional)),
            non_functional_requirements=list(dict.fromkeys(non_functional)),
            constraints=constraints,
            assumptions=assumptions,
            stakeholders=list(dict.fromkeys(stakeholders)),
        )

    def _architecture(self, brief: str, context: dict[str, Any] | None) -> ArchitectureOutput:
        requirements = context.get("requirements") if context else None
        services = [
            ServiceDefinition(name="Intake Workspace", responsibility="Captures project briefs, uploaded files, and analyst notes."),
            ServiceDefinition(name="Workflow Orchestrator", responsibility="Executes the requirement, architecture, risk, compliance, and planning stages."),
            ServiceDefinition(name="Artifact Generator", responsibility="Builds JSON, DOCX, PDF, PPTX, SVG, and PNG deliverables."),
            ServiceDefinition(name="Provider Gateway", responsibility="Abstracts external LLM providers and local deterministic execution."),
            ServiceDefinition(name="Project API", responsibility="Serves project, workflow, output, and artifact management endpoints."),
        ]
        text = brief.lower()
        if "payment" in text or "payments" in text:
            services.extend(
                [
                    ServiceDefinition(name="Payments Domain Service", responsibility="Owns payment flows, transaction state, and settlement orchestration."),
                    ServiceDefinition(name="Fraud Analysis Service", responsibility="Scores risky behavior and routes suspicious cases for review."),
                ]
            )
        if "partner" in text or "merchant" in text or "api" in text:
            services.append(
                ServiceDefinition(name="Partner Integration API", responsibility="Provides secure integration endpoints and onboarding workflows for external consumers.")
            )

        datastores = [
            "PostgreSQL for projects, workflow runs, outputs, and metadata.",
            "Redis for Celery queues and transient caching.",
            "MinIO-compatible object storage for generated artifacts.",
        ]

        apis = [
            "REST API for project intake and workflow execution.",
            "Artifact download endpoints for generated deliverables.",
            "Provider adapter interfaces for OpenAI, Anthropic, Gemini, and Ollama.",
        ]

        deployment_model = "Containerized local-first stack with frontend, API, worker, database, cache, and object storage services."
        if "aws" in text:
            deployment_model += " The target production topology maps cleanly to AWS managed networking and compute boundaries."

        scaling_strategy = "Scale the web and API tiers horizontally, isolate artifact generation in worker capacity, and protect stateful services with managed persistence and backups."
        if requirements:
            scaling_strategy += (
                " Prioritize capacity planning around "
                f"{len(requirements.get('functional_requirements', []))} core functional requirements."
            )

        return ArchitectureOutput(
            services=services,
            datastores=datastores,
            apis=apis,
            deployment_model=deployment_model,
            scaling_strategy=scaling_strategy,
        )

    def _risks(self, brief: str) -> RiskOutput:
        text = brief.lower()
        risks = [
            RiskItem(
                title="Ambiguous business inputs create weak downstream artifacts",
                category="Technical",
                severity="High",
                mitigation="Require source validation, editable review checkpoints, and captured assumptions before approval.",
            ),
            RiskItem(
                title="Generated architecture may under-specify security controls",
                category="Security",
                severity="High",
                mitigation="Include explicit compliance control mapping and security review sign-off in the workflow.",
            ),
            RiskItem(
                title="Artifact generation can become a performance bottleneck",
                category="Scalability",
                severity="Medium",
                mitigation="Offload long-running exports to worker queues and scale workers independently.",
            ),
            RiskItem(
                title="Workflow output drift across providers may reduce consistency",
                category="Operational",
                severity="Medium",
                mitigation="Validate every stage against typed schemas and keep a deterministic fallback provider.",
            ),
        ]
        if "pci" in text:
            risks.append(
                RiskItem(
                    title="Sensitive payment scope may expand unintentionally",
                    category="Compliance",
                    severity="High",
                    mitigation="Segment cardholder data boundaries and review every integration against PCI scope rules.",
                )
            )
        return RiskOutput(risks=risks)

    def _compliance(self, brief: str, context: dict[str, Any] | None) -> ComplianceOutput:
        text = brief.lower()
        frameworks = []

        pci = ComplianceFrameworkOutput(
            name="PCI DSS",
            controls=[
                "Network segmentation around cardholder data flows.",
                "Least-privilege access to payment systems.",
                "Centralized logging and review of sensitive actions.",
            ],
            gaps=[
                "Card data classification and tokenization approach must be confirmed.",
                "Key management and secrets rotation process is not yet specified.",
            ],
            recommendations=[
                "Adopt tokenization wherever possible to reduce PCI scope.",
                "Document incident response and vulnerability management procedures.",
                "Add encryption-in-transit and encryption-at-rest requirements to architecture sign-off.",
            ],
        )
        soc2 = ComplianceFrameworkOutput(
            name="SOC2",
            controls=[
                "Identity and access governance for privileged users.",
                "Monitoring, alerting, and audit evidence retention.",
                "Change management and approval traceability.",
            ],
            gaps=[
                "Formal vendor review process is not described.",
                "Backup and restoration evidence flows need operational ownership.",
            ],
            recommendations=[
                "Define control owners across security, engineering, and operations.",
                "Store workflow outputs and approval records as audit evidence.",
                "Add recurring access review and incident drill tasks to the roadmap.",
            ],
        )

        if "pci" in text or not text:
            frameworks.append(pci)
        frameworks.append(soc2)

        if context and context.get("risks"):
            for framework in frameworks:
                framework.recommendations.append("Cross-check each high-severity risk against the control library before approval.")

        return ComplianceOutput(frameworks=frameworks)

    def _delivery(self, context: dict[str, Any] | None) -> DeliveryPlanOutput:
        services = context.get("architecture", {}).get("services", []) if context else []
        epics = [
            "Project intake and requirement normalization",
            "Architecture and governance generation",
            "Artifact production and review experience",
        ]
        stories = [
            "As a solution engineer, I can submit a brief and receive structured requirements.",
            "As an architect, I can review generated services, data stores, and deployment guidance.",
            "As a compliance lead, I can inspect PCI DSS and SOC2 gaps with recommendations.",
            "As a delivery manager, I can download a sprint-ready plan and executive summary deck.",
        ]
        tasks = [
            "Implement project intake API and upload parsing.",
            "Implement sequential agent orchestration with typed outputs.",
            "Persist workflow runs, outputs, and artifacts in PostgreSQL.",
            "Generate report, deck, and diagram exports for every completed run.",
            "Create dashboard views for projects, runs, outputs, and downloads.",
        ]
        if services:
            tasks.append(f"Review service boundaries across {len(services)} generated architecture components.")

        return DeliveryPlanOutput(epics=epics, stories=stories, tasks=tasks)

    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> BaseModel:
        mapping = {
            "requirements": self._requirements,
            "architecture": self._architecture,
            "risks": self._risks,
            "compliance": self._compliance,
            "delivery": self._delivery,
        }
        if task_name in {"architecture", "compliance"}:
            value = mapping[task_name](brief, context)
        elif task_name == "delivery":
            value = mapping[task_name](context)
        else:
            value = mapping[task_name](brief)
        return response_model.model_validate(value)


class JSONHttpProvider(BaseProvider):
    provider_name = "generic"

    async def _request(self, body: dict[str, Any]) -> str:
        raise NotImplementedError

    async def generate_structured(
        self,
        *,
        task_name: str,
        brief: str,
        response_model: type[BaseModel],
        context: dict[str, Any] | None = None,
    ) -> BaseModel:
        system_prompt = (
            "You are Metis, a solution engineering system. "
            "Return only valid JSON matching the requested schema."
        )
        request_body = {
            "task_name": task_name,
            "schema": response_model.model_json_schema(),
            "brief": brief,
            "context": context or {},
            "system_prompt": system_prompt,
        }
        raw = await self._request(request_body)
        parsed = json.loads(raw)
        return response_model.model_validate(parsed)


class OpenAIProvider(JSONHttpProvider):
    provider_name = "openai"

    async def _request(self, body: dict[str, Any]) -> str:
        headers = {
            "Authorization": f"Bearer {settings.openai_api_key}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": "gpt-4.1-mini",
            "messages": [
                {"role": "system", "content": body["system_prompt"]},
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}"
                    ),
                },
            ],
            "response_format": {"type": "json_object"},
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post("https://api.openai.com/v1/chat/completions", headers=headers, json=payload)
            response.raise_for_status()
            return response.json()["choices"][0]["message"]["content"]


class AnthropicProvider(JSONHttpProvider):
    provider_name = "anthropic"

    async def _request(self, body: dict[str, Any]) -> str:
        headers = {
            "x-api-key": settings.anthropic_api_key or "",
            "anthropic-version": "2023-06-01",
            "content-type": "application/json",
        }
        payload = {
            "model": "claude-3-5-sonnet-latest",
            "max_tokens": 4096,
            "system": body["system_prompt"],
            "messages": [
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                        "Return only JSON."
                    ),
                }
            ],
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post("https://api.anthropic.com/v1/messages", headers=headers, json=payload)
            response.raise_for_status()
            return response.json()["content"][0]["text"]


class GeminiProvider(JSONHttpProvider):
    provider_name = "gemini"

    async def _request(self, body: dict[str, Any]) -> str:
        params = {"key": settings.gemini_api_key or ""}
        payload = {
            "contents": [
                {
                    "parts": [
                        {
                            "text": (
                                f"{body['system_prompt']}\n\n"
                                f"Task: {body['task_name']}\n"
                                f"Brief:\n{body['brief']}\n\n"
                                f"Context:\n{json.dumps(body['context'])}\n\n"
                                f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                                "Return only JSON."
                            )
                        }
                    ]
                }
            ]
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(
                "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent",
                params=params,
                json=payload,
            )
            response.raise_for_status()
            return response.json()["candidates"][0]["content"]["parts"][0]["text"]


class OllamaProvider(JSONHttpProvider):
    provider_name = "ollama"

    async def _request(self, body: dict[str, Any]) -> str:
        payload = {
            "model": "llama3.1",
            "stream": False,
            "messages": [
                {"role": "system", "content": body["system_prompt"]},
                {
                    "role": "user",
                    "content": (
                        f"Task: {body['task_name']}\n"
                        f"Brief:\n{body['brief']}\n\n"
                        f"Context:\n{json.dumps(body['context'])}\n\n"
                        f"JSON schema:\n{json.dumps(body['schema'])}\n\n"
                        "Return only JSON."
                    ),
                },
            ],
        }
        async with httpx.AsyncClient(timeout=60) as client:
            response = await client.post(f"{settings.ollama_base_url}/api/chat", json=payload)
            response.raise_for_status()
            return response.json()["message"]["content"]


def get_provider() -> BaseProvider:
    providers: dict[str, BaseProvider] = {
        "deterministic": DeterministicProvider(),
        "openai": OpenAIProvider(),
        "anthropic": AnthropicProvider(),
        "gemini": GeminiProvider(),
        "ollama": OllamaProvider(),
    }
    return providers.get(settings.llm_provider, DeterministicProvider())


async def generate_or_fallback(
    *,
    task_name: str,
    brief: str,
    response_model: type[BaseModel],
    context: dict[str, Any] | None = None,
) -> BaseModel:
    provider = get_provider()
    try:
        return await provider.generate_structured(
            task_name=task_name,
            brief=brief,
            response_model=response_model,
            context=context,
        )
    except Exception:
        if not settings.provider_fallback or isinstance(provider, DeterministicProvider):
            raise
        fallback = DeterministicProvider()
        return await fallback.generate_structured(
            task_name=task_name,
            brief=brief,
            response_model=response_model,
            context=context,
        )
