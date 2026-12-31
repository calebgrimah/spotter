# Spotter — Local Development & Architecture Guide

This guide explains how the monorepo is structured, how data flows end-to-end, and how to run, develop, debug, and extend Spotter locally.

---

## 1. Prerequisites

| Tool | Required Version | Check Command |
| :--- | :--- | :--- |
| **Python** | 3.12+ | `python3 --version` |
| **Node.js & npm** | Node 20+, npm 10+ | `node --version && npm --version` |
| **Git** | Any recent version | `git --version` |
| **Docker** *(Optional)* | Docker Desktop / Engine | `docker --version` |

> **No Docker? No problem.** Django automatically falls back to local **SQLite** (`backend/db.sqlite3`) and **in-memory cache** (`LocMemCache`) whenever `POSTGRES_HOST` and `REDIS_URL` are blank. You can develop and run all tests without Docker!

---

## 2. First-Time Local Setup

Run one command from the repository root:

```bash
make setup
```

What `make setup` does automatically:
1. Creates an isolated Python virtual environment at `backend/.venv`.
2. Installs all backend runtime, test, lint, type, and security dependencies from `backend/requirements.txt`.
3. Runs `npm install` at the root, linking `@repo/shared` into `apps/web` via npm workspaces.
4. Copies `.env.example` → `.env`, `backend/.env.example` → `backend/.env`, and `apps/web/.env.example` → `apps/web/.env` (without overwriting existing files).
5. Runs Django database migrations (`manage.py migrate`).
6. Installs git pre-commit hooks if `pre-commit` is installed.

---

## 3. Starting the Dev Environment

```bash
make dev
```

This starts everything in one terminal (press `Ctrl+C` to stop all processes cleanly):
- **PostgreSQL 16 & Redis 7** via Docker Compose *(if Docker daemon is running; otherwise skips gracefully)*
- **Django REST API:** http://localhost:8000
- **Swagger / OpenAPI Docs:** http://localhost:8000/api/docs/
- **Vite React Web App:** http://localhost:5173

If you prefer separate terminals:
```bash
# Terminal 1 — Backend
cd backend && .venv/bin/python manage.py runserver 0.0.0.0:8000

# Terminal 2 — Frontend
npm run dev:web
```

---

## 4. How the Monorepo Is Organized

```text
spotter/
├── backend/                     # Django 5 + DRF REST API
│   ├── config/
│   │   ├── settings.py          # Env loading, DB/Cache fallbacks, JWT, CORS, Logging, Security
│   │   └── urls.py              # /admin/, /api/docs/, /api/token/, /api/...
│   └── api/
│       ├── models.py            # Pure ORM models (Custom email User, RouteAnalysis)
│       ├── selectors.py         # Read-only DB queries with strict type hints
│       ├── risk_engine.py       # Pure Wind/Rain/Snow/Load rules & 4-tier route ranking
│       ├── geometry.py          # Haversine sampling (10/25/50 mi), detours, corridor grid, simplification
│       ├── providers.py         # Geocoding, OSRM routing, Open-Meteo weather (pooled + parallel + cached)
│       ├── services.py          # Orchestration services (HealthCheckService, RoutePlanningService)
│       ├── serializers.py       # Request validation & response serialization only
│       ├── views.py             # Thin HTTP controllers
│       ├── exceptions.py        # Global JSON error envelope handler
│       └── tests/               # Pytest unit & API tests
│
├── packages/shared/             # @repo/shared (zero browser/DOM dependencies)
│   └── src/
│       ├── schemas/             # Zod schemas & inferred TS types (common.ts, routing.ts)
│       ├── api/                 # createApiClient.ts (Axios factory + 401 refresh queue)
│       ├── store/               # createAuthStore.ts (Zustand factory + StateStorage adapter)
│       └── __tests__/           # Vitest unit tests
│
└── apps/web/                    # Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui + MapLibre GL
    └── src/
        ├── api/client.ts        # Instantiates @repo/shared createApiClient with VITE_API_URL
        ├── store/authStore.ts   # Instantiates @repo/shared createAuthStore with localStorage
        ├── hooks/               # TanStack Query hooks (useHealthCheck, useRoutePlanner, useGeocodeSearch)
        └── components/
            ├── ui/              # Reusable shadcn/ui primitives (button, card, badge, input, label, sonner)
            ├── TripPlannerForm.tsx
            ├── RouteMap.tsx     # Lazy-loaded WebGL MapLibre map + heatmap + live truck ETA marker
            ├── ForecastSliderBar.tsx
            ├── RouteComparisonPanel.tsx
            ├── RiskRulesModal.tsx
            ├── RiskBadge.tsx
            ├── HealthStatusCard.tsx
            └── ErrorBoundary.tsx
```

---

## 5. End-to-End Request Flow (How It All Connects)

When a driver clicks **Analyze Safest Routes**:

1. **Web (`TripPlannerForm.tsx` → `useRoutePlanner.ts`):**
   - Calls `apiClient.planRoutes(payload)` from `@repo/shared`.
   - `RouteComparisonSkeleton` displays immediately in the sidebar.
2. **Backend Controller (`views.py` → `RoutePlanView`):**
   - Validates input with `RoutePlanRequestSerializer`, builds a typed `RoutePlanCommand` dataclass (decoupled from HTTP), and calls `RoutePlanningService.plan_routes(command)`.
3. **Orchestration (`services.py`):**
   - Resolves origin & destination concurrently (`NominatimGeocodingProvider` — fast Open-Meteo primary, Nominatim fallback).
   - Queries `OsrmRoutingProvider` for 3 distinct drivable routes (uses parallel perpendicular detour waypoints if OSRM returns fewer than 3).
   - Samples checkpoints every **10 / 25 / 50 miles** along full-precision polylines with proportional ETAs (`geometry.py`).
   - Builds a corridor-hugging bounding grid (up to 42 points) for the **0–48 hour heatmap**.
   - Batch-fetches hourly forecasts via `OpenMeteoWeatherProvider` using `0.05°` spatial deduplication, pooled `httpx.Client`, parallel chunks, and caching.
   - Scores every checkpoint at its exact ETA using `risk_engine.py` (Wind/Rain/Snow thresholds + Load Weight rules), summarizes segment-weighted risk mileage, and ranks all 3 routes.
   - Simplifies route polylines (Douglas-Peucker) for lightweight browser rendering and returns the full JSON payload (3 routes + 49 hourly heatmap frames).
4. **Web Validation & Rendering (`@repo/shared` → `RouteMap.tsx`):**
   - `RoutePlanResponseSchema.parse(data)` validates the response at runtime.
   - MapLibre GL renders all 3 routes, clickable risk-coded checkpoints, and the GPU weather heatmap.
   - Dragging or playing the **0–48h slider** updates the WebGL heatmap and live truck position marker in-memory in `<1ms` with zero extra network calls.

---

## 6. Daily Development Workflow & `make` Cheat Sheet

Run `make` (or `make help`) anytime to see all commands:

| Command | When to Use |
| :--- | :--- |
| `make dev` | Start Postgres/Redis + Django (`:8000`) + Vite (`:5173`) |
| `make test` | Run all 53 backend Pytest tests (with coverage) + 6 JS Vitest tests |
| `make test-be` / `make test-fe` | Run only backend or only frontend/shared tests |
| `make lint` | Run `ruff`, strict `mypy`, ESLint, and `tsc --noEmit` |
| `make security` | Run `bandit`, `pip-audit`, and `npm audit` |
| `make migrate` | Create and apply new Django migrations after editing `api/models.py` |
| `make superuser` | Create a Django admin user (`http://localhost:8000/admin/`) |
| `make shell` | Open interactive Django shell to inspect models or test services |
| `make ui-add c=dialog` | Install a new shadcn/ui component into `apps/web/src/components/ui/` |
| `make db-up` / `make db-down` | Start or stop Docker Postgres & Redis containers |
| `make docker-build` | Verify production Docker builds for both `backend` and `apps/web` |

---

## 7. Common Development Tasks

### Adding a New API Endpoint (SOLID Pattern)
1. **Domain / Logic:** Add pure functions or a service method in `backend/api/services.py` (accepting typed primitives/dataclasses, never `request`).
2. **DB Read:** If querying the DB, add a typed read-only function in `backend/api/selectors.py`.
3. **Validation:** Add request/response serializers in `backend/api/serializers.py`.
4. **Controller:** Add a thin `APIView` in `backend/api/views.py` and register it in `backend/api/urls.py`.
5. **Shared Contract:** Add the Zod schema + method to `packages/shared/src/schemas/` and `packages/shared/src/api/createApiClient.ts` so both web and future mobile apps share the exact typed contract.
6. **Tests:** Add Pytest tests in `backend/api/tests/` and Vitest tests in `packages/shared/src/__tests__/` or `apps/web/src/`.

### Switching Between SQLite and Docker Postgres Locally
- **SQLite (default):** Leave `POSTGRES_HOST=` blank in `backend/.env`.
- **Docker Postgres:** Run `make db-up`, set `POSTGRES_HOST=localhost` in `backend/.env`, and run `make migrate`.

### Testing External APIs vs. Deterministic Tests
- Backend unit tests (`make test-be`) inject deterministic fake providers (`FakeGeocodingProvider`, `FakeRoutingProvider`, `FakeWeatherProvider`), so tests run in ~1.5s offline with zero external network flakiness.
- Live external APIs (OSRM, Open-Meteo, Nominatim) are called when running `make dev` and cached in Django's cache for fast repeat queries.

---

## 8. Before You Commit / Push

Run the exact same checks as GitHub Actions CI locally:

```bash
make lint && make test && npm run build:web
```

If all three pass, your PR will pass CI cleanly.
