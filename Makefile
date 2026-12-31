.DEFAULT_GOAL := help

PYTHON := python3
VENV := backend/.venv
VENV_BIN := $(VENV)/bin
PIP := $(VENV_BIN)/pip
PY := $(VENV_BIN)/python
PYTEST := $(VENV_BIN)/pytest
RUFF := $(VENV_BIN)/ruff
MYPY := $(VENV_BIN)/mypy
BANDIT := $(VENV_BIN)/bandit
PIP_AUDIT := $(VENV_BIN)/pip-audit

CYAN := \033[36m
GREEN := \033[32m
YELLOW := \033[33m
BOLD := \033[1m
RESET := \033[0m

.PHONY: help setup dev db-up db-down migrate superuser shell ui-add test test-be test-fe lint security docker-build

help: ## Show this categorized command cheat sheet
	@echo ""
	@echo "$(BOLD)Spotter — Weather-Aware Truck Routing Monorepo$(RESET)"
	@echo ""
	@awk 'BEGIN {FS = ":.*## "; printf "$(CYAN)%-18s$(RESET) %s\n", "Target", "Description"; printf "%-18s %s\n", "------", "-----------"} \
		/^[a-zA-Z0-9_-]+:.*## / { printf "$(GREEN)%-18s$(RESET) %s\n", $$1, $$2 }' $(MAKEFILE_LIST)
	@echo ""

# =============================================================================
# Setup & Development
# =============================================================================
setup: ## Create Python venv, install backend & JS deps, copy .env files, install pre-commit hooks
	@echo "$(CYAN)>>> Setting up Python virtual environment...$(RESET)"
	$(PYTHON) -m venv $(VENV)
	$(PIP) install --upgrade pip
	$(PIP) install -r backend/requirements.txt
	@echo "$(CYAN)>>> Installing JS workspace dependencies...$(RESET)"
	npm install
	@echo "$(CYAN)>>> Copying environment templates...$(RESET)"
	@test -f .env || cp .env.example .env
	@test -f backend/.env || cp backend/.env.example backend/.env
	@test -f apps/web/.env || cp apps/web/.env.example apps/web/.env
	@echo "$(CYAN)>>> Running initial database migrations...$(RESET)"
	cd backend && ../$(PY) manage.py migrate
	@echo "$(CYAN)>>> Installing pre-commit hooks (if available)...$(RESET)"
	@if command -v pre-commit >/dev/null 2>&1; then pre-commit install; else echo "$(YELLOW)pre-commit not installed globally; skipping hook install.$(RESET)"; fi
	@echo "$(GREEN)>>> Setup complete! Run 'make dev' to start.$(RESET)"

dev: ## Start Docker services (Postgres/Redis), Django dev server, and Vite web server concurrently
	@echo "$(CYAN)>>> Starting Postgres and Redis (if Docker is running)...$(RESET)"
	@docker compose up -d 2>/dev/null || echo "$(YELLOW)Docker daemon unavailable; Django will use local SQLite & in-memory cache fallback.$(RESET)"
	@echo "$(CYAN)>>> Starting Django API (port 8000) and Vite Web (port 5173)...$(RESET)"
	@trap 'kill 0' EXIT; \
		(cd backend && ../$(PY) manage.py runserver 0.0.0.0:8000) & \
		(npm run dev:web) & \
		wait

# =============================================================================
# Infrastructure & Database
# =============================================================================
db-up: ## Start PostgreSQL 16 and Redis 7 containers
	docker compose up -d

db-down: ## Stop Docker containers
	docker compose down

migrate: ## Run Django makemigrations and migrate
	cd backend && ../$(PY) manage.py makemigrations && ../$(PY) manage.py migrate

superuser: ## Create a Django admin superuser
	cd backend && ../$(PY) manage.py createsuperuser

shell: ## Open the Django interactive shell
	cd backend && ../$(PY) manage.py shell

# =============================================================================
# UI Components
# =============================================================================
ui-add: ## Add a shadcn/ui component to apps/web (usage: make ui-add c=dialog)
	@if [ -z "$(c)" ]; then echo "$(YELLOW)Usage: make ui-add c=<component>$(RESET)"; exit 1; fi
	cd apps/web && npx shadcn@latest add $(c)

# =============================================================================
# Testing, Linting & Security
# =============================================================================
test: test-be test-fe ## Run all backend (Pytest) and frontend/shared (Vitest) test suites with coverage

test-be: ## Run backend Pytest suite with coverage
	cd backend && ../$(PYTEST) --cov=api --cov-report=term-missing

test-fe: ## Run frontend and shared Vitest suites
	npm run test

lint: ## Run ruff, mypy (backend), ESLint, and tsc --noEmit (frontend/shared)
	@echo "$(CYAN)>>> Backend: ruff check$(RESET)"
	$(RUFF) check backend
	@echo "$(CYAN)>>> Backend: mypy$(RESET)"
	cd backend && ../$(MYPY) api config
	@echo "$(CYAN)>>> Frontend & Shared: ESLint$(RESET)"
	npm run lint
	@echo "$(CYAN)>>> Frontend & Shared: TypeScript strict check$(RESET)"
	npm run typecheck

security: ## Run pip-audit & bandit (backend) and npm audit (frontend)
	@echo "$(CYAN)>>> Backend: bandit static security analysis$(RESET)"
	$(BANDIT) -r backend/api backend/config -x backend/api/tests
	@echo "$(CYAN)>>> Backend: pip-audit$(RESET)"
	$(PIP_AUDIT) -r backend/requirements.txt || true
	@echo "$(CYAN)>>> Frontend: npm audit$(RESET)"
	npm audit --audit-level=high || true

# =============================================================================
# Production Docker Builds
# =============================================================================
docker-build: ## Build production Docker images for backend and web
	docker build -t spotter-backend:latest ./backend
	docker build -t spotter-web:latest -f ./apps/web/Dockerfile .
