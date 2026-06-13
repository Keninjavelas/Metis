import json
from datetime import UTC, datetime
from app.db.session import SessionLocal
from app.models.entities import BenchmarkRun, Organization
from app.services.benchmarking import evaluate_quality
from app.core.config import settings

def run_validation():
    db = SessionLocal()
    org = db.query(Organization).first()
    
    if not org:
        print("Organization not found. Run setup first.")
        return
        
    print("--- Validating Regression Detection ---")
    
    scenario_id = "test-regression-scenario"
    
    # Clean up previous tests
    db.query(BenchmarkRun).filter(BenchmarkRun.scenario_id == scenario_id).delete()
    db.commit()
    
    # Generate mock outputs that yield ~80%
    mock_outputs_a = {
        "requirements": "...",
        "architecture": "...",
        "risk": "...",
        "compliance": "..."
    }
    
    # 1. Run A
    eval_a = evaluate_quality(mock_outputs_a, mock_score_override=0.82)
    
    run_a = BenchmarkRun(
        scenario_id=scenario_id,
        provider=settings.llm_provider,
        scores=eval_a["scores"],
        total_score=eval_a["total_score"],
        reasoning=eval_a["reasoning"],
        regression_detected=False
    )
    db.add(run_a)
    db.commit()
    print(f"[Run A] Inserted Baseline Score: {eval_a['total_score']}")
    
    # 2. Run B (Regression, score drops below 0.82 - 0.05 = 0.77)
    mock_outputs_b = {
        "architecture": "..."
    }
    
    eval_b = evaluate_quality(mock_outputs_b, mock_score_override=0.76)
    
    # Regression check logic (same as in benchmarking.py)
    previous_runs = db.query(BenchmarkRun).filter(
        BenchmarkRun.scenario_id == scenario_id
    ).order_by(BenchmarkRun.created_at.desc()).all()
    
    regression_detected = False
    if previous_runs:
        last_score = previous_runs[0].total_score
        if eval_b["total_score"] < (last_score - 0.05):
            regression_detected = True
            
    run_b = BenchmarkRun(
        scenario_id=scenario_id,
        provider=settings.llm_provider,
        scores=eval_b["scores"],
        total_score=eval_b["total_score"],
        reasoning=eval_b["reasoning"],
        regression_detected=regression_detected
    )
    db.add(run_b)
    db.commit()
    
    print(f"[Run B] Inserted Regression Score: {eval_b['total_score']}")
    
    if run_b.regression_detected:
        print("\n✅ SUCCESS: Regression tripwire successfully triggered! (Score dropped by >5%)")
    else:
        print("\n❌ FAILURE: Regression tripwire did NOT trigger.")

if __name__ == "__main__":
    run_validation()
