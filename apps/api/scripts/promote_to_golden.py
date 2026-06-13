import os
import shutil
import json
import argparse
from datetime import datetime

def promote(scenario_id: str, status: str, notes: str):
    source_dir = f"../../data/audit_outputs/{scenario_id}"
    target_dir = f"../../data/golden_outputs/{scenario_id}"
    
    if not os.path.exists(source_dir):
        print(f"Error: No audit output found at {source_dir}")
        return
        
    os.makedirs(target_dir, exist_ok=True)
    
    # Copy all files
    for filename in os.listdir(source_dir):
        src = os.path.join(source_dir, filename)
        dst = os.path.join(target_dir, filename)
        shutil.copy2(src, dst)
        
    # Write metadata
    metadata = {
        "scenario_id": scenario_id,
        "status": status,
        "approved_by": "Aryan Kapoor",
        "approved_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "notes": notes,
        "provider": "gpt-4o",
        "prompt_version": "v1"
    }
    
    with open(os.path.join(target_dir, "metadata.json"), "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)
        
    print(f"✅ Promoted {scenario_id} to golden_outputs with status: {status}")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Promote audit output to golden")
    parser.add_argument("scenario_id", help="The scenario ID to promote")
    parser.add_argument("--status", choices=["Approved", "Needs Revision", "Rejected"], default="Approved", help="Approval status")
    parser.add_argument("--notes", default="Consultant-grade output", help="Review notes")
    
    args = parser.parse_args()
    promote(args.scenario_id, args.status, args.notes)
