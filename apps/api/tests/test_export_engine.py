import io
import json
import zipfile

from app.services.export_engine import MetisExportEngine


def test_export_zip_keeps_binary_artifacts_and_serializable_manifest():
    archive = MetisExportEngine.export_project_zip(
        project_id="p-1",
        project_name="Payments",
        brief="Build payments",
        artifacts=[
            {"filename": "architecture.json", "content": b'{"services": []}'},
        ],
        adrs=[],
    )

    with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
        manifest = json.loads(bundle.read("metis.json"))
        assert manifest["artifacts_count"] == 1
        assert manifest["artifacts"][0]["filename"] == "architecture.json"
        assert "content" not in manifest["artifacts"][0]
        assert bundle.read("artifacts/architecture.json") == b'{"services": []}'
