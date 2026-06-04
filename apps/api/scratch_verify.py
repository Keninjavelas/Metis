import asyncio
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.db.session import Base
from app.models.entities import Project, WorkflowRun, AgentOutput, Artifact
from app.workflows.orchestrator import execute_workflow
from app.core.config import settings
import json

# Ensure artifact and data directories exist
os.makedirs(settings.artifact_dir, exist_ok=True)
os.makedirs("./data", exist_ok=True)

engine = create_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

async def main():
    print(f"Using Provider: {settings.llm_provider}")
    db = SessionLocal()
    try:
        # Create a sample project
        print("Creating project...")
        source_text = "Build a PCI-compliant digital payments platform serving 5 million users on AWS with 99.95% uptime."
        project = Project(
            name="Test Verification Project",
            description="A test project to verify end-to-end functionality.",
            source_text=source_text,
            frameworks=["PCI DSS", "SOC2"]
        )
        db.add(project)
        db.commit()
        db.refresh(project)
        print(f"Project created with ID: {project.id}")

        print("Executing workflow...")
        run = await execute_workflow(db=db, project=project)
        print(f"Workflow finished with status: {run.status}")

        print("\n--- AGENT OUTPUTS ---")
        outputs = db.query(AgentOutput).filter(AgentOutput.workflow_run_id == run.id).all()
        for output in outputs:
            print(f"\n[{output.agent_name.upper()}]")
            print(json.dumps(output.json_output, indent=2))

        print("\n--- GENERATED ARTIFACTS ---")
        artifacts = db.query(Artifact).filter(Artifact.workflow_run_id == run.id).all()
        for artifact in artifacts:
            size = os.path.getsize(artifact.file_path) if os.path.exists(artifact.file_path) else 0
            print(f"- {artifact.file_name} ({artifact.artifact_type}) [{size} bytes]")
            print(f"  Path: {artifact.file_path}")

    finally:
        db.close()

if __name__ == "__main__":
    asyncio.run(main())
