# Spotter — 5–10 Minute Loom Walkthrough Script & Demo Runbook

**Target Length:** ~7.5 – 8.5 minutes *(right in the sweet spot of the 5–10 minute requirement)*  
**Goal:** Clearly demonstrate **100% of the Spotter evaluation rubric** with zero filler:
- **40%** Routes, weather, risk & recommendation logic
- **40%** UI, map & heatmap smoothness and performance
- **15%** Code quality (SOLID, Clean Architecture, TypeScript/mypy strictness, tests)
- **5%** Documentation & walkthrough clarity

---

## Pre-Recording Setup Checklist (Do This 5 Minutes Before Hitting Record)

1. **Verify the live Railway deployment:**
   - Open `https://<your-backend>.up.railway.app/api/health/` and confirm it returns `{"status": "healthy", "database": "ok", ...}`.
2. **Pre-open these exact 4 browser tabs in order:**
   - **Tab 1:** Live hosted Spotter web app (`https://<your-web>.up.railway.app`) — fresh state, zoomed to `100%`.
   - **Tab 2:** Live Swagger API Docs (`https://<your-backend>.up.railway.app/api/docs/`).
   - **Tab 3:** GitHub repository (showing `README.md`, folder structure, and green GitHub Actions CI tab).
   - **Tab 4:** *(Optional)* VS Code / IDE open to:
     - `backend/api/risk_engine.py`
     - `backend/api/geometry.py`
     - `backend/api/providers.py`
     - `packages/shared/src/schemas/routing.ts`
     - `apps/web/src/components/RouteMap.tsx`
3. **Clean up your screen:**
   - Hide bookmarks bar (`Ctrl/Cmd + Shift + B`), mute notifications (Do Not Disturb), close unrelated tabs.
   - Set Loom to **Screen + Camera (small bubble in bottom-left or top-right)** so it doesn't cover the **0–48h Forecast Slider** at the bottom of the map or the **Trip Parameters** sidebar on the left. *(Tip: top-right of the map below the zoom controls or bottom-left of the sidebar is cleanest.)*
4. **Pick a corridor with interesting weather** right before recording (check **Chicago → Denver**, **Seattle → Salt Lake**, or **Minneapolis → Omaha** so you can show real wind/rain/snow risk differentiation!).

---

## Time-Stamped Walkthrough Script

---

### Section 1: Introduction & Overview (`0:00 – 0:45`)

**[ON SCREEN — Tab 1: Live Spotter App]**
- Keep the clean split-screen UI visible: Spotter header, live green `API: Healthy · DB: ok` badge, left Trip Parameters sidebar, and right MapLibre map.

**[SAY]:**
> "Hi! I'm [Your Name], and this is my walkthrough of **Spotter**, a weather-aware truck routing application built with **React, TypeScript, and Django** in a SOLID-compliant monorepo.
>
> The goal of Spotter is to help truck drivers pick the safest route—not just the fastest—by combining **3 real drivable route options**, **hourly weather forecasts sampled at each checkpoint's exact ETA**, **load-weight wind escalation rules**, and a **0-to-48-hour interactive corridor weather heatmap**.
>
> Right now you're looking at the live hosted application running in Docker on **Railway**—Nginx React web frontend, Django REST API backend, and managed PostgreSQL—and you can see the live health indicator in the top-right confirming the API and database are healthy."

---

### Section 2: Trip Inputs, Load Rules & 3-Route Recommendation (`0:45 – 3:00`)

**[ON SCREEN — Tab 1: Left Sidebar (`TripPlannerForm`)]**
1. **[POINT / CLICK]** Show the **Quick corridors** presets (e.g., click **Chicago → Denver** or type a city to briefly show the live geocoding autocomplete dropdown).
2. **[CLICK]** Point to the **Swap** button and **Departure Date & Time** picker.
3. **[DRAG]** Drag the **Load Weight** slider from `20,000 lb` → `35,000 lb` → `45,000 lb` so the reviewer sees the live load-rule callout dynamically switch from Standard → Medium-Heavy (`>30k lb`) → Heavy (`>40k lb`).
4. **[CLICK]** Point to the **Weather Sampling Interval** segmented control (`Every 10 mi` / `Every 25 mi` / `Every 50 mi`) and select `Every 25 mi`.
5. **[CLICK]** Click **Analyze Safest Routes**. *(Notice the skeleton loading cards appear cleanly while fetching.)*

**[SAY]:**
> "On the left, a driver enters their origin and destination—either via live geocoding autocomplete or one-click freight corridor presets—along with their departure date and time, load weight, and weather sampling interval of 10, 25, or 50 miles.
>
> Watch the load-rule banner underneath the weight slider: at 25,000 pounds, base wind thresholds apply. Once I cross **30,000 pounds**, 45-to-54 mph winds escalate to **No Travel**. And above **40,000 pounds**, 35-to-44 mph winds escalate to **Severe**—matching the exact Spotter load rules.
>
> Let's set this to 42,000 pounds, sample every 25 miles, and click **Analyze Safest Routes**."

**[ON SCREEN — Tab 1: Results Appear]**
6. **[HIGHLIGHT]** Point to the emerald **Recommended Route Rationale** banner at the top of the results.
7. **[HIGHLIGHT]** Point to all **3 route cards** (`#1 Recommended`, `#2`, `#3`), their total miles, duration, ETA, proportional color-coded risk bar, and the 4-column breakdown (`No Travel`, `Severe`, `High`, `Avg Risk`).
8. **[CLICK]** Click **Checkpoints** to expand the checkpoint timeline on Route #1, then click a specific checkpoint row so the map smoothly flies to it and opens the popup.
9. **[CLICK]** Click the **Risk Rules** button in the top header to flash the exact Wind/Rain/Snow & Load Weight threshold table, then press `Escape` to close it.

**[SAY]:**
> "We immediately get back **3 distinct drivable route options**, ranked by the exact Spotter recommendation priority: fewest No Travel and Severe miles first, then fewest High miles, then lowest distance-weighted average risk, and finally shortest travel time.
>
> At the top, the rationale banner explains *why* Route #1 won. Each route card shows total distance, travel time, ETA, a proportional risk-mileage bar, and exact counts for No Travel, Severe, High miles, and Average Risk.
>
> If I expand the checkpoints, every 25 miles along the route shows the truck's **estimated arrival time at that mile marker**, the hourly wind, rain, and snow forecast *at that exact ETA*, its risk classification, and any triggered load rule. Clicking any checkpoint flies the map straight to it. And drivers can click **Risk Rules** in the header anytime to inspect the exact thresholds."

---

### Section 3: Map, 0–48 Hour Heatmap & Smoothness (`3:00 – 4:30`)

**[ON SCREEN — Tab 1: Right Map Panel (`RouteMap` + `ForecastSliderBar`)]**
1. **[CLICK]** Click on one of the alternate route polylines directly on the map — notice it highlights on top, updates the floating top-left **On-Map Route Summary HUD**, and switches the checkpoints to that route. Click back to Route #1.
2. **[CLICK]** Click 1–2 color-coded checkpoint circles directly on the map to show the crisp popup (Mile, Risk badge, ETA, Wind/Rain/Snow).
3. **[DRAG]** Slowly scrub the **0–48h Corridor Forecast** slider from `+0h` → `+24h` → `+48h`.
4. **[CLICK]** Click the **Play** button on the forecast slider to animate smoothly across the 48-hour window!
5. **[POINT]** Point out the **dark teal/white truck position marker** moving along the selected route as time advances!
6. **[CLICK]** While playing or scrubbing, toggle the heatmap metric tabs: **Risk** → **Wind** → **Rain** → **Snow**, and briefly toggle **Heatmap / Hidden** on and off.
7. **[CLICK]** Test `Every 10 mi` or `Every 50 mi` quickly if you want to show dynamic re-sampling (optional, ~15s).

**[SAY]:**
> "Now let's look at the map and heatmap performance, which is built on **MapLibre GL (WebGL)** for hardware-accelerated 60fps rendering.
>
> All 3 routes are interactive—I can click any route directly on the map to highlight it, update the floating route summary HUD, and inspect its checkpoints. Clicking any checkpoint shows its ETA and exact weather breakdown.
>
> Down at the bottom is the **0-to-48-hour corridor weather heatmap**. Notice how instantaneous this is as I scrub the slider—or press **Play** to animate the next 48 hours. There are **zero network requests** while scrubbing because the backend precomputes all 49 hourly corridor frames in a single compact payload, and MapLibre updates the WebGL heatmap source in under a millisecond.
>
> Also watch that **teal-and-white marker** moving along the highway as the slider advances—that's the truck's interpolated live ETA position at `+Xh`, so the driver can see exactly where they'll be relative to moving storms. I can also switch the heatmap between **Overall Risk**, **Wind**, **Rain**, and **Snow**, or toggle it off for a clean road view."

---

### Section 4: Backend Architecture, SOLID Design & Performance (`4:30 – 6:30`)

**[ON SCREEN — Switch to Tab 2 (Swagger `/api/docs/`) briefly, then IDE / Tab 3 (GitHub)]**
1. **[SHOW — Tab 2]** Quickly show `/api/docs/` (`GET /api/health/`, `GET /api/geocode/`, `POST /api/routes/plan/`, `GET /api/routes/history/`, JWT `/api/token/`).
2. **[SHOW — `backend/api/risk_engine.py`]** Scroll briefly past `classify_wind_risk`, `classify_rain_risk`, `classify_snow_risk`, `evaluate_weather_risk`, and `route_recommendation_sort_key`.
3. **[SHOW — `backend/api/geometry.py`]** Point to `sample_route_checkpoints`, `build_corridor_grid`, and `simplify_polyline`.
4. **[SHOW — `backend/api/providers.py`]** Point to the `Protocol` interfaces (`GeocodingProvider`, `RoutingProvider`, `WeatherProvider`), spatial deduplication (`0.05°` quantization), and parallel `ThreadPoolExecutor` + pooled `httpx.Client` with retry/backoff.
5. **[SHOW — `backend/api/services.py` & `exceptions.py`]** Point out how `RoutePlanningService` accepts a typed `RoutePlanCommand` dataclass (never an HTTP `request`), and how `custom_exception_handler` enforces a consistent JSON error envelope.

**[SAY]:**
> "Let's take a quick look under the hood. Here's our auto-generated OpenAPI/Swagger documentation at `/api/docs/`.
>
> On the backend, I structured Django strictly around **SOLID principles and Clean Architecture**:
> - **`risk_engine.py`** is a pure, stateless, zero-I/O domain module implementing the exact Wind, Rain, Snow, and Load Weight rules, segment-weighted risk aggregation, and the 4-tier lexicographic route ranking.
> - **`geometry.py`** handles geodesic Haversine checkpoint sampling every 10, 25, or 50 miles with proportional ETAs, perpendicular detour waypoints so we *always* return 3 distinct drivable routes even on straight corridors, a **corridor-hugging heatmap grid** that drops wasted bounding-box corners, and **Douglas-Peucker polyline simplification**—so we sample on full-precision geometry but ship ~70–80% smaller payloads to the browser.
> - **`providers.py`** uses **Dependency Inversion** with `Protocol` interfaces for geocoding, OSRM routing, and Open-Meteo weather. For performance, it deduplicates nearby checkpoints within `0.05°` (~3 miles, matching Open-Meteo's model grid), fetches chunks and detours **in parallel** over a pooled `httpx.Client` with transient retry/backoff, and caches responses.
> - **`views.py`** stays completely thin—just validating input, passing a typed `RoutePlanCommand` to `services.py`, and returning structured responses with a global JSON error envelope in `exceptions.py`."

---

### Section 5: Monorepo, `@repo/shared`, Code Quality & Tests (`6:30 – 7:45`)

**[ON SCREEN — Tab 3 (GitHub repo) or IDE]**
1. **[SHOW]** Root monorepo structure: `backend/`, `packages/shared/`, `apps/web/`, `Makefile`, `docker-compose.yml`, `.github/workflows/ci.yml`.
2. **[SHOW — `packages/shared/src/`]** Highlight that `@repo/shared` has **zero browser/DOM dependencies** (`axios`, `zod`, `zustand`) with Dependency-Inverted `createApiClient` (401 token refresh queue) and `createAuthStore` (`StateStorage` adapter)—so a future React Native / Expo mobile app can reuse all schemas, types, and API logic immediately.
3. **[SHOW — `apps/web/vite.config.ts`]** Mention `manualChunks` code-splitting + lazy-loaded `RouteMap` (reducing the initial entry chunk from ~456 kB gzip down to ~101 kB gzip).
4. **[SHOW — GitHub Actions CI or Terminal]** Show `make test` and `make lint` passing:
   - **53 Backend Pytest tests** (covering every wind/rain/snow/load boundary condition, 10/25/50 mi sampling, route recommendation tie-breaking, spatial deduplication, corridor grids, and API endpoints)
   - **6 Frontend/Shared Vitest tests**
   - **Strict `ruff`, `mypy` (0 errors across 22 files), `bandit` (0 security issues), ESLint, and `tsc --noEmit`**.

**[SAY]:**
> "At the workspace level, this is an npm monorepo with `backend/`, `apps/web/`, and `packages/shared/`.
>
> `packages/shared` (`@repo/shared`) holds all Zod validation schemas, TypeScript types, the Axios client factory with automatic 401 refresh queueing, and a Zustand auth store factory—with **zero DOM dependencies**—so adding a React Native mobile app later reuses all business contracts cleanly.
>
> On the frontend, `RouteMap` is lazy-loaded and MapLibre/React/Query are code-split via Vite `manualChunks`, keeping initial load fast.
>
> Everything is backed by a self-documenting `Makefile` (`make setup`, `make dev`, `make test`, `make lint`, `make security`) and parallel GitHub Actions CI. We have **53 backend Pytest tests**—explicitly testing every single wind, rain, snow, and load-weight boundary—plus **6 Vitest tests**, passing strict `mypy`, `ruff`, `bandit`, ESLint, and TypeScript checks with zero errors."

---

### Section 6: Wrap-Up (`7:45 – 8:15`)

**[ON SCREEN — Tab 1: Live Spotter App with routes & heatmap visible]**

**[SAY]:**
> "To wrap up: we have a production-ready, Dockerized React + Django monorepo that uses free public APIs with caching and parallel batching, implements every Spotter weather, load-weight, and recommendation rule accurately, and delivers a smooth 60fps WebGL map and 0-to-48-hour corridor heatmap.
>
> All setup, local development, and deployment docs are in the repository's `README.md` and `docs/` folder. Thanks for watching—happy to answer any questions!"

---

## Rubric Coverage Verification Matrix

Before uploading your Loom, double-check that your recording clearly showed every row:

| Evaluation Weight | Requirement | Where You Showed It |
| :---: | :--- | :--- |
| **40%** | Origin, destination, departure time, load weight inputs | Section 2 (`0:45 – 1:45`) |
| **40%** | 3 route options generated from routing API | Section 2 (`1:45 – 2:15`) |
| **40%** | Weather sampled every 10 / 25 / 50 mi at checkpoint ETA | Section 2 (`1:30`, `2:25`) + Section 4 (`5:15`) |
| **40%** | Exact Wind / Rain / Snow thresholds + 3 Load Weight rules | Section 2 (`1:15`, `2:45`) + Section 4 (`4:50`) |
| **40%** | Best route recommendation priority + transparent rationale | Section 2 (`1:55`) + Section 4 (`5:05`) |
| **40%** | All routes, checkpoints, risk levels, ETAs, summaries on map | Section 2 & Section 3 (`2:00 – 3:40`) |
| **40%** | Smooth 0–48h corridor weather heatmap + slider + Play animation | Section 3 (`3:40 – 4:30`) |
| **15%** | SOLID architecture, clean code, strict types, tests & CI | Section 4 & Section 5 (`4:30 – 7:45`) |
| **5%** | Clear walkthrough, hosted live app, thorough docs | Entire video + `README.md` / `docs/` |

---

## Quick Delivery Tips

- **Speak naturally, don't read robotically:** Use the `[SAY]` blocks as talking points in your own voice.
- **If an external API takes 2–3 seconds during recording:** Keep talking smoothly—mention *"Right now the backend is querying OSRM for 3 corridors, sampling every 25 miles, and batch-fetching 48 hours of Open-Meteo forecasts in parallel..."*—that turns wait time into an architecture highlight!
- **Stay under 9 minutes:** Reviewers love crisp, confident 7–8 minute walkthroughs that respect their time while proving deep ownership of the codebase.
