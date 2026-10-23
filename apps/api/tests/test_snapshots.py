from types import SimpleNamespace

from app.api.routes.snapshots import _architecture_payload


def _run_with_architecture(payload: dict):
    output = SimpleNamespace(agent_name="architecture", json_output=payload)
    return SimpleNamespace(agent_outputs=[output])


def test_architecture_payload_accepts_string_and_dict_entries():
    project = SimpleNamespace(name="Payments", description="Payments platform", source_text="brief")
    run = _run_with_architecture(
        {
            "services": ["Tokenization API", {"name": "Ledger Service", "responsibility": "Double-entry ledger"}],
            "datastores": ["PostgreSQL", {"name": "Redis", "purpose": "Session cache"}],
            "apis": ["REST API", {"name": "Webhook API", "protocol": "HTTPS", "description": "Provider callbacks"}],
        }
    )

    payload = _architecture_payload(project, run)
    labels = [node["label"] for node in payload["nodes"]]

    assert labels == [
        "Tokenization API",
        "Ledger Service",
        "PostgreSQL",
        "Redis",
        "REST API",
        "Webhook API",
    ]
    assert payload["edges"]
    ledger = next(node for node in payload["nodes"] if node["label"] == "Ledger Service")
    assert ledger["description"] == "Double-entry ledger"
    redis = next(node for node in payload["nodes"] if node["label"] == "Redis")
    assert redis["type"] == "Datastore"
    assert redis["description"] == "Session cache"


def test_architecture_payload_falls_back_to_brief():
    project = SimpleNamespace(name="Empty Project", description=None, source_text="A brief without outputs")
    payload = _architecture_payload(project, None)

    assert payload["nodes"] == [
        {
            "id": "brief",
            "label": "Empty Project",
            "type": "Architecture",
            "description": "A brief without outputs",
            "isApi": True,
        }
    ]
    assert payload["edges"] == []
