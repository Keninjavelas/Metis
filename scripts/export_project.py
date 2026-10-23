"""
Export a Metis project into a portable .metis archive.

Usage:
    python scripts/export_project.py --project-id <ID> --out project.metis
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps" / "api"))

from sqlalchemy import select  # noqa: E402

from app.db.session import SessionLocal  # noqa: E402
from app.models.entities import AgentOutput, Artifact, Project, WorkflowRun  # noqa: E402
from app.services.export_engine import MetisExportEngine  # noqa: E402


def export_project(db, project_id: str, out_path: str) -> Path:
    project = db.get(Project, project_id)
    if not project:
        raise SystemExit(f"Project {project_id} not found.")

    run = db.scalar(
        select(WorkflowRun)
        .where(WorkflowRun.project_id == project_id)
        .order_by(WorkflowRun.version.desc())
    )
    if not run:
        raise SystemExit(f"Project {project_id} has no workflow runs to export.")

    outputs = {
        output.agent_name: output.json_output
        for output in db.scalars(
            select(AgentOutput).where(AgentOutput.workflow_run_id == run.id)
        ).all()
    }

    artifacts = []
    for artifact in db.scalars(
        select(Artifact).where(Artifact.workflow_run_id == run.id)
    ).all():
        path = Path(artifact.file_path)
        if not path.is_file():
            continue
        artifacts.append(
            {
                "filename": artifact.file_name,
                "content": path.read_bytes(),
            }
        )

    adr = outputs.get("adrs")
    adrs = []
    if adr:
        adrs.append(
            {
                "title": adr.get("decision", "Architecture Decision"),
                "status": "Accepted",
                "content": json.dumps(adr, indent=2),
            }
        )

    archive = MetisExportEngine.export_project_zip(
        project_id=project.id,
        project_name=project.name,
        brief=project.source_text,
        artifacts=artifacts,
        adrs=adrs,
    )

    target = Path(out_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(archive)
    return target


def main():
    parser = argparse.ArgumentParser(description="Export a Metis project archive")
    parser.add_argument("--project-id", required=True)
    parser.add_argument("--out", default="project.metis")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        target = export_project(db, args.project_id, args.out)
    finally:
        db.close()
    print(f"[Metis Export] Wrote {target}")


if __name__ == "__main__":
    main()
