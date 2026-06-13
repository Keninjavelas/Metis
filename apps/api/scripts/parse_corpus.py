import re

def parse_corpus():
    with open("../../docs/benchmark_corpus.md", "r", encoding="utf-8") as f:
        content = f.read()
    
    sections = re.split(r"##\s+", content)[1:]
    
    python_code = "from app.schemas.domain import DemoScenario\n\nDEMO_SCENARIOS: list[DemoScenario] = [\n"
    
    for section in sections:
        lines = section.strip().split("\n")
        category = lines[0].strip()
        
        for line in lines[1:]:
            line = line.strip()
            if not line or not line[0].isdigit():
                continue
                
            match = re.match(r"(\d+)\.\s+\"(.*)\"", line)
            if not match:
                continue
                
            idx = match.group(1)
            req_text = match.group(2)
            
            # Create a simple id from the category and idx
            safe_cat = category.lower().replace(" / ", "-").replace(" & ", "-").replace(" ", "-")
            scenario_id = f"{safe_cat}-{idx}"
            
            python_code += f"""    DemoScenario(
        id="{scenario_id}",
        title="Benchmark Scenario {idx}",
        subtitle="{category}",
        description="{req_text[:100]}...",
        requirements_text=\"\"\"
{req_text}
\"\"\",
        tags=["{category}"],
    ),
"""
    
    python_code += "]\n\n"
    python_code += "def get_demo_scenario_by_id(id: str) -> DemoScenario | None:\n"
    python_code += "    return next((s for s in DEMO_SCENARIOS if s.id == id), None)\n"
    
    with open("app/services/demo_scenarios.py", "w", encoding="utf-8") as f:
        f.write(python_code)

if __name__ == "__main__":
    parse_corpus()
