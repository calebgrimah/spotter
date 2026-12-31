# Spotter — Weather-Aware Truck Routing

A production-ready, SOLID-compliant **React + Django** monorepo that helps truck drivers choose the safest route based on **real-time hourly weather forecasts**, **load weight rules**, and **travel time** — complete with interactive **3-route comparison**, **10 / 25 / 50 mile ETA checkpoint sampling**, and a **GPU-accelerated 0–48 hour corridor weather heatmap**.

---

## Architecture Overview

```text
spotter/
├── backend/                     # Django 5 + DRF REST API (Clean Architecture & SOLID)
│   ├── config/                  # Settings, URLs, WSGI/ASGI, JSON logging, JWT, OpenAPI
│   ├── api/
│   │   ├── models.py            # Pure domain models (Custom email User, RouteAnalysis)
│   │   ├── selectors.py         # Read-only typed DB queries
│   │   ├── risk_engine.py       # Pure weather risk, load rules & 4-tier recommendation engine
│   │   ├── geometry.py          # Geodesic sampling (10/25/50 mi), detours & corridor grids
│   │   ├── providers.py         # Dependency-inverted Geocoding, Routing & Weather providers
│   │   ├── services.py          # Business logic services (HealthCheckService, RoutePlanningService)
│   │   ├── serializers.py       # Validation & serialization only
│   │   ├── views.py             # Thin HTTP controllers
│   │   ├── exceptions.py        # Global JSON error envelope handler
│   │   └── tests/               # Pytest unit & integration tests
│   └── Dockerfile               # Multi-stage non-root Gunicorn + WhiteNoise image
├── packages/
│   └── shared/                  # @repo/shared — Zero-DOM TypeScript package (Web + Mobile)
│       └── src/
│           ├── schemas/         # Zod schemas & inferred types
│           ├── api/             # Axios factory with 401 refresh queue
│           └── store/           # Cross-platform Zustand auth store factory
├── apps/
│   └── web/                     # Vite + React 19 + TypeScript + Tailwind v4 + shadcn/ui + MapLibre GL
│       ├── src/
│       │   ├── api/             # Web API client instance
│       │   ├── store/           # Web auth store (injects localStorage)
│       │   ├── hooks/           # TanStack Query hooks
│       │   └── components/      # Modular UI, MapLibre map, 0–48h forecast slider
│       └── Dockerfile           # Multi-stage Vite -> Nginx SPA + gzip image
├── .github/workflows/ci.yml     # Parallel Backend & Frontend/Shared CI pipeline
├── docker-compose.yml           # PostgreSQL 16 + Redis 7 (healthchecked)
├── Makefile                     # Self-documenting developer workflow commands
└── .pre-commit-config.yaml      # Ruff, ESLint, Prettier hooks
```

### SOLID Design Principles Applied

- **Single Responsibility (SRP):** Django separates models (`models.py`), read queries (`selectors.py`), pure risk math (`risk_engine.py`), geodesic math (`geometry.py`), external I/O (`providers.py`), orchestration (`services.py`), validation (`serializers.py`), and HTTP transport (`views.py`).
- **Open/Closed (OCP):** Risk thresholds and provider protocols can be extended (e.g., swapping OSRM for OpenRouteService or Mapbox) without modifying `RoutePlanningService`.
- **Liskov Substitution (LSP):** Any `GeocodingProvider`, `RoutingProvider`, or `WeatherProvider` implementation (live HTTP or deterministic test fake) can be injected interchangeably.
- **Interface Segregation (ISP):** Narrow, read-only selectors and focused provider protocols keep dependencies minimal.
- **Dependency Inversion (DIP):** `packages/shared` depends on injected `StateStorage` and token callbacks rather than browser globals (`localStorage`, `window`), enabling seamless reuse in React Native / Expo.

---

## Weather Risk, Load Rules & Route Recommendation

### Checkpoint Weather Thresholds

| Condition | Low | Moderate | High | Severe | No Travel |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Wind** | `< 25 mph` | `25–34 mph` | `35–44 mph` | `45–54 mph` | `≥ 55 mph` |
| **Rain** | `< 0.10 in/hr` | `0.10–0.25` | `0.25–0.50` | `0.50–1.00` | `> 1.00` |
| **Snow** | `< 0.5 in/hr` | `0.5–1.0` | `1.0–2.0` | `2.0–3.0` | `> 3.0` |

### Load Weight Rules

- **Wind ≥ 55 mph** → **No Travel** for any load
- **Wind 45–54 mph + Load > 30,000 lb** → **No Travel**
- **Wind 35–44 mph + Load > 40,000 lb** → **Severe**

### Route Recommendation Priority

Routes are ranked lexicographically to prefer:
1. Fewest **No Travel** & **Severe** miles
2. Fewest **High** miles
3. Lowest **average risk score** (distance-weighted)
4. Shortest **travel time**

---

## Documentation Guides

- **[Local Development & Architecture Guide](docs/LOCAL_DEVELOPMENT.md)** — Prerequisites, monorepo flow, `make` workflow, adding endpoints/components, and testing.
- **[A-to-Z Railway Deployment Guide](docs/DEPLOYMENT.md)** — Step-by-step Railway Docker deployment (PostgreSQL, Redis, Django backend, Nginx React web app, env vars, CORS, and troubleshooting).
- **[Loom Walkthrough Script](docs/walkthrough/LOOM_SCRIPT.md)** — Complete 5–10 minute demo runbook and talking points mapped to the evaluation rubric.

---

## Quick Start

```bash
# 1. One-time setup (Python venv, backend deps, JS workspaces, .env files, migrations)
make setup

# 2. Start Postgres/Redis (if Docker is running), Django API (:8000), and Vite Web (:5173)
make dev
```

Open:
- **Web App:** http://localhost:5173
- **Swagger / OpenAPI Docs:** http://localhost:8000/api/docs/
- **API Health Check:** http://localhost:8000/api/health/

---

## Makefile Commands

Run `make` or `make help` anytime to see the color-coded cheat sheet:

| Command | Description |
| :--- | :--- |
| `make setup` | Create Python venv, install backend & JS deps, copy `.env` templates, migrate DB |
| `make dev` | Start Docker services, Django dev server (`:8000`), and Vite (`:5173`) concurrently |
| `make db-up` / `make db-down` | Start or stop PostgreSQL 16 and Redis 7 containers |
| `make migrate` | Run `makemigrations` and `migrate` |
| `make superuser` | Create a Django admin superuser |
| `make shell` | Open Django interactive shell |
| `make ui-add c=dialog` | Add a shadcn/ui component to `apps/web` |
| `make test` | Run all backend (Pytest + coverage) and JS (Vitest) test suites |
| `make test-be` / `make test-fe` | Run backend or frontend/shared tests individually |
| `make lint` | Run `ruff`, `mypy`, ESLint, and `tsc --noEmit` |
| `make security` | Run `bandit`, `pip-audit`, and `npm audit` |
| `make docker-build` | Build production Docker images for backend and web |

---

## Environment Variables

See [`.env.example`](.env.example), [`backend/.env.example`](backend/.env.example), and [`apps/web/.env.example`](apps/web/.env.example):

- `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`
- `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` (leave `POSTGRES_HOST` blank for automatic local SQLite fallback)
- `REDIS_URL` (leave blank for automatic local in-memory cache fallback)
- `OSRM_BASE_URL`, `OPEN_METEO_BASE_URL`, `NOMINATIM_BASE_URL` (free public defaults — no API keys required)
- `VITE_API_URL` (default `http://localhost:8000`)

---

## Production Deployment (Railway + Docker)

This repo includes Railway Config-as-Code files ([`backend/railway.json`](backend/railway.json) and [`railway.web.json`](railway.web.json)) plus production multi-stage Dockerfiles:

1. Create a **Railway Project** and add **PostgreSQL** (and optional **Redis**).
2. Add **Service 1 (`spotter-backend`)** from this GitHub repo with **Root Directory** = `backend`, set `DJANGO_DEBUG=False`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS=.up.railway.app`, and `DATABASE_URL=${{Postgres.DATABASE_URL}}`, then **Generate Domain**.
3. Add **Service 2 (`spotter-web`)** from the same repo with **Root Directory** left blank (`/`), set `RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile` and `VITE_API_URL=https://<your-backend>.up.railway.app` in **Variables**, then **Generate Domain**.
4. Set `CORS_ALLOWED_ORIGINS=https://<your-web>.up.railway.app` on `spotter-backend`.

See the full step-by-step walkthrough in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

---

## Adding a Mobile App (`apps/mobile`) Later

Because `@repo/shared` contains zero browser or DOM dependencies:

1. Scaffold an Expo app inside `apps/mobile/` (automatically picked up by root `"workspaces": ["apps/*", "packages/*"]`).
2. Add `"@repo/shared": "*"` to `apps/mobile/package.json`.
3. Inject `expo-secure-store` (or `AsyncStorage`) into `createAuthStore(secureStorage)` and pass its token getters to `createApiClient({ baseURL, ... })`.
4. Reuse all Zod schemas (`RoutePlanRequestSchema`, `RoutePlanResponseSchema`, `HealthStatusSchema`), TypeScript types, and `RISK_METADATA` directly on iOS and Android.
