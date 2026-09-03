"""
Metis Core CLI Entrypoint

Allows running local offline Metis builds, generating infrastructure packages,
and running dry-run simulations directly from terminal commands.

Usage:
  python cli.py build --brief "Build a high-traffic payment gateway on AWS"
"""

import sys
import os

# Add apps/api to path so app modules can be resolved directly
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "apps", "api"))

from scripts.metis_cli import main

if __name__ == "__main__":
    main()
