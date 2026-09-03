#!/usr/bin/env python3
"""
Generate placeholder PNG screenshots for docs/SCREENSHOTS.md.
Run once from the repo root:  python scripts/generate_placeholder_assets.py
Requires: pillow (already in requirements.txt)
"""
import os
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
    HAS_PILLOW = True
except ImportError:
    HAS_PILLOW = False

ASSETS_DIR = Path(__file__).parent.parent / "assets"

SCREENSHOTS = [
    ("01_Landing_Page.png", "Landing Page"),
    ("02_Login_Page.png", "Login Page"),
    ("03_Demo_Selection.png", "Demo Selection Dashboard"),
    ("04_Project_Dashboard.png", "Project Dashboard"),
    ("05_Requirements.png", "Requirements Analysis"),
    ("06_Pattern_Selection.png", "Pattern Selection"),
    ("07_Architecture_Output.png", "Architecture Output"),
    ("08_Architecture_Diagram.png", "Architecture Diagram"),
    ("09_Alternatives_Analysis.png", "Alternatives Analysis"),
    ("10_Risk_Analysis.png", "Risk Analysis"),
    ("11_Threat_Modeling.png", "Threat Modeling"),
    ("12_Compliance_Mapping.png", "Compliance Mapping"),
    ("13_Cost_Modeling.png", "Cost Modeling"),
    ("14_ADR_Generation.png", "ADR Generation"),
    ("15_Delivery_Plan.png", "Delivery Plan"),
    ("16_Traceability_View.png", "Traceability View"),
    ("17_Architecture_Review_Mode.png", "Architecture Review Mode"),
    ("18_Knowledge_Base.png", "Organizational Knowledge Base"),
    ("19_AI_Provider_Configuration.png", "AI Provider Configuration"),
]


def make_placeholder(path: Path, label: str) -> None:
    if HAS_PILLOW:
        img = Image.new("RGB", (1280, 720), color=(247, 248, 250))
        draw = ImageDraw.Draw(img)
        draw.rectangle([0, 0, 1279, 719], outline=(229, 231, 235), width=2)
        # Title bar
        draw.rectangle([0, 0, 1279, 48], fill=(31, 35, 40))
        draw.text((20, 14), "🏗️ Metis — " + label, fill=(255, 255, 255))
        # Placeholder body text
        draw.text((560, 340), label, fill=(87, 96, 106))
        img.save(str(path), "PNG")
    else:
        # Minimal 1×1 white PNG if Pillow unavailable
        PNG_1x1 = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
            b"\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        path.write_bytes(PNG_1x1)


def main() -> None:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    for filename, label in SCREENSHOTS:
        dest = ASSETS_DIR / filename
        if dest.exists():
            print(f"  skip  {filename}")
            continue
        make_placeholder(dest, label)
        print(f"  wrote {filename}")
    print(f"\nDone — {len(SCREENSHOTS)} placeholders in {ASSETS_DIR}")


if __name__ == "__main__":
    main()
