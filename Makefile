.PHONY: install dev test lint

install:
	pip install -r apps/api/requirements.txt
	cd apps/web && npm install

dev:
	docker compose up -d

test:
	cd apps/api && python -m pytest tests

lint:
	cd apps/api && ruff check .
	cd apps/web && npm run lint
