"""Start the API for Playwright runs with the demo workspace seeded."""

import uvicorn

from app.db.session import init_db
from scripts.seed_guests import seed_guests


def main() -> None:
    init_db()
    seed_guests()
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, log_level="warning")


if __name__ == "__main__":
    main()
