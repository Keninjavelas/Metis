import os
import json
from app.db.session import SessionLocal
from app.services.demo_scenarios import DEMO_SCENARIOS
from app.services.benchmarking import run_benchmark_scenario
from app.models.entities import Organization

import argparse

def run_audit(limit: int = None, specific_ids: list[str] = None):
    db = SessionLocal()
    
    org = db.query(Organization).first()
    if not org:
        print("No organization found. Please run initial setup.")
        return
        
    output_dir = "../../data/audit_outputs"
    os.makedirs(output_dir, exist_ok=True)
    
    scenarios_to_run = DEMO_SCENARIOS
    if specific_ids:
        scenarios_to_run = [s for s in DEMO_SCENARIOS if s.id in specific_ids]
    elif limit:
        scenarios_to_run = DEMO_SCENARIOS[:limit]
        
    print(f"Starting Intelligence Audit for {len(scenarios_to_run)} scenarios...")
    
    for scenario in scenarios_to_run:
        print(f"\n--- Running: {scenario.title} ({scenario.id}) ---")
        
        # This will create a project, run the workflow, score it, and save the BenchmarkRun
        benchmark = run_benchmark_scenario(db, scenario.id, org.id)
        
        print(f"  Score: {benchmark.total_score * 100:.0f}%")
        print(f"  Regression Detected: {benchmark.regression_detected}")
        
        # Save output to file for manual inspection
        scenario_dir = os.path.join(output_dir, scenario.id)
        os.makedirs(scenario_dir, exist_ok=True)
        
        # We need the workflow run outputs. It's stored in the benchmark's workflow_run
        from app.models.entities import WorkflowRun
        run = db.query(WorkflowRun).get(benchmark.workflow_run_id)
        
        if run and run.agent_outputs:
            outputs_dict = {o.agent_name: o.json_output for o in run.agent_outputs}
            
            # Dump full outputs
            with open(os.path.join(scenario_dir, "outputs.json"), "w", encoding="utf-8") as f:
                json.dump(outputs_dict, f, indent=2)
                
            # Also dump individual components for easier reading if present
            for key, val in outputs_dict.items():
                if isinstance(val, dict) or isinstance(val, list):
                    with open(os.path.join(scenario_dir, f"{key}.json"), "w", encoding="utf-8") as f:
                        json.dump(val, f, indent=2)
                elif isinstance(val, str):
                    with open(os.path.join(scenario_dir, f"{key}.md"), "w", encoding="utf-8") as f:
                        f.write(val)
                
            print(f"  Saved outputs to {scenario_dir}/")
        else:
            print(f"  Failed to retrieve agent outputs for {scenario.id}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run Metis Intelligence Audit")
    parser.add_argument("--limit", type=int, help="Limit the number of scenarios to run")
    parser.add_argument("--ids", nargs="+", help="Specific scenario IDs to run")
    args = parser.parse_args()
    
    run_audit(limit=args.limit, specific_ids=args.ids)
