"""
Metisfile Exporter (Devour Layer - Feature 5.7)

Allows exporting full project context (brief, prompts, generated ADRs, Terraform modules,
and history) into a portable .metis archive or JSON manifest for repository versioning.
"""

import io
import json
import zipfile
from typing import Any


class MetisExportEngine:
    """
    Handles serialization and archive packaging of Metis projects.
    """

    @staticmethod
    def generate_metis_manifest(
        project_id: str,
        project_name: str,
        brief: str,
        artifacts: list[dict[str, Any]],
        adrs: list[dict[str, Any]]
    ) -> dict[str, Any]:
        """Generates structured .metis JSON manifest.

        Artifact contents are stored as files in the archive, so the manifest
        records metadata only. Including raw bytes here would make the manifest
        unserializable and duplicate every artifact inside it.
        """
        artifact_index = []
        for item in artifacts:
            entry = {key: value for key, value in item.items() if key != "content"}
            content = item.get("content", "")
            entry["size_bytes"] = (
                len(content)
                if isinstance(content, (bytes, str))
                else len(json.dumps(content))
            )
            artifact_index.append(entry)

        return {
            "metis_version": "2.0.0",
            "project": {
                "id": project_id,
                "name": project_name,
                "brief": brief,
            },
            "artifacts_count": len(artifacts),
            "adrs_count": len(adrs),
            "artifacts": artifact_index,
            "architecture_decisions": adrs
        }

    @classmethod
    def export_project_zip(
        cls,
        project_id: str,
        project_name: str,
        brief: str,
        artifacts: list[dict[str, Any]],
        adrs: list[dict[str, Any]]
    ) -> bytes:
        """Packages project files into an in-memory ZIP buffer."""
        buffer = io.BytesIO()
        manifest = cls.generate_metis_manifest(project_id, project_name, brief, artifacts, adrs)

        with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zip_file:
            # Write metis.json manifest
            zip_file.writestr("metis.json", json.dumps(manifest, indent=2))
            
            # Write brief markdown
            zip_file.writestr("README.md", f"# {project_name}\n\n## Project Brief\n{brief}\n")

            # Write artifacts
            for idx, art in enumerate(artifacts):
                filename = art.get("filename", f"artifact_{idx + 1}.json")
                content = art.get("content", "")
                if isinstance(content, dict):
                    content = json.dumps(content, indent=2)
                zip_file.writestr(f"artifacts/{filename}", content)

            # Write ADRs
            for idx, adr in enumerate(adrs):
                title = adr.get("title", f"ADR-{idx + 1}").replace(" ", "_")
                body = f"# {title}\n\n**Status:** {adr.get('status', 'Accepted')}\n\n{adr.get('content', '')}"
                zip_file.writestr(f"adrs/{idx + 1:03d}_{title}.md", body)

        buffer.seek(0)
        return buffer.getvalue()
