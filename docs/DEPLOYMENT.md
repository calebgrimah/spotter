# Spotter — A-to-Z Railway Deployment Guide

This guide walks you through deploying the entire Spotter monorepo (**Django API**, **React Web App**, **PostgreSQL**, and optional **Redis**) on **[Railway](https://railway.com)** using Docker — with automatic HTTPS domains (`*.up.railway.app`), automatic database migrations, healthchecks, and **zero cold starts**.

---

## Architecture on Railway

Inside **one Railway Project**, you will have:

1. **PostgreSQL** *(Railway managed database plugin)*
2. **Redis** *(Optional — Railway managed cache plugin; Django falls back to in-memory cache if omitted)*
3. **`spotter-backend`** *(Docker service from `backend/` using `backend/Dockerfile` + `backend/railway.json`)*
4. **`spotter-web`** *(Docker service from repo root `/` using `apps/web/Dockerfile` + `railway.web.json`)*

```text
Browser ──HTTPS──▶ spotter-web (Nginx SPA, $PORT)
                       │  VITE_API_URL
                       ▼
                  spotter-backend (Gunicorn + Django, $PORT)
                       ├──▶ PostgreSQL (${{Postgres.DATABASE_URL}})
                       ├──▶ Redis (${{Redis.REDIS_URL}}, optional)
                       └──▶ OSRM / Open-Meteo / Nominatim (public APIs, no keys)
```

---

## Step 1: Verify Your GitHub Repository & CI

1. Make sure your latest code is pushed to GitHub on `main`:
   ```bash
   git push origin main
   ```
2. Open your repository's **Actions** tab and confirm all 3 CI jobs pass:
   - `Backend (Lint, Typecheck, Security & Pytest)`
   - `Frontend & Shared (Typecheck, Lint, Vitest & Build)`
   - `Docker Production Images (Railway Ready)`

---

## Step 2: Create a Railway Project & Add PostgreSQL (+ Optional Redis)

1. Log in at [https://railway.com](https://railway.com) with your GitHub account.
2. Click **New Project** → **Empty Project**.
3. Click **+ New** → **Database** → **Add PostgreSQL**.
   - Railway provisions a managed PostgreSQL instance and exposes `${{Postgres.DATABASE_URL}}` automatically.
4. *(Optional, recommended for faster repeat weather/route caching)* Click **+ New** → **Database** → **Add Redis**.
   - Railway exposes `${{Redis.REDIS_URL}}` automatically.

---

## Step 3: Deploy Service 1 — Django Backend (`spotter-backend`)

Deploy the backend **first** so you have its public URL ready for the web build in Step 4.

1. In your Railway project, click **+ New** → **GitHub Repo** → select `spotter`.
2. Click the newly created service card, rename it to `spotter-backend`, and open **Settings**:
   - **Source → Root Directory:** `backend`
   - Railway automatically detects `backend/railway.json` and `backend/Dockerfile` (which runs `python manage.py migrate --noinput` on startup, binds Gunicorn to `0.0.0.0:${PORT:-8000}`, and exposes the `/api/health/` healthcheck).
3. Open the **Variables** tab and add:

   | Variable | Value |
   | :--- | :--- |
   | `DJANGO_DEBUG` | `False` |
   | `DJANGO_SECRET_KEY` | `<generate a long random string, e.g. python3 -c "import secrets; print(secrets.token_urlsafe(50))">` |
   | `DJANGO_ALLOWED_HOSTS` | `.up.railway.app` |
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `REDIS_URL` | `${{Redis.REDIS_URL}}` *(omit if you didn't add Redis)* |
   | `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` *(you will update this to your Railway Web URL in Step 5)* |
   | `WEB_CONCURRENCY` | `2` |

   > **Built-in Railway Integration:** `backend/config/settings.py` automatically reads Railway's injected `RAILWAY_PUBLIC_DOMAIN` and adds it to both `ALLOWED_HOSTS` and `CSRF_TRUSTED_ORIGINS`, plus enables `SECURE_PROXY_SSL_HEADER` so HTTPS & Django Admin login work without redirect or CSRF errors.

4. Open **Settings → Networking → Public Networking** and click **Generate Domain**.
   - Copy your live backend URL, e.g.:
     ```text
     https://spotter-backend-production.up.railway.app
     ```
5. Wait for the deployment to turn **Active** (green), then verify:
   - **Health Check:** Open `https://<your-backend>.up.railway.app/api/health/`
     ```json
     {
       "status": "healthy",
       "database": "ok",
       "version": "1.0.0",
       "timestamp": "..."
     }
     ```
   - **Swagger API Docs:** Open `https://<your-backend>.up.railway.app/api/docs/`

---

## Step 4: Deploy Service 2 — React Web App (`spotter-web`)

> **Why Root Directory MUST stay `/` (repo root):** `apps/web` imports `@repo/shared` from `packages/shared/`. Building from the monorepo root gives Docker access to both `packages/shared/` and `apps/web/`.

1. In the **same** Railway project, click **+ New** → **GitHub Repo** → select `spotter` again.
2. Rename the service to `spotter-web` and leave **Settings → Source → Root Directory** blank (`/`).
3. Open the **Variables** tab and add these two variables:

   | Variable | Value |
   | :--- | :--- |
   | `RAILWAY_DOCKERFILE_PATH` | `apps/web/Dockerfile` |
   | `VITE_API_URL` | `https://<your-backend>.up.railway.app` *(exact URL from Step 3, **no trailing slash**)* |

   > **Why `RAILWAY_DOCKERFILE_PATH`?** Railway's legacy Config-as-Code (`railway.json`) UI setting was deprecated. Setting `RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile` in **Variables** is Railway's official, UI-independent way to point a monorepo root service at a nested Dockerfile.
   >
   > **Important:** Vite embeds `VITE_API_URL` into the static JavaScript bundle **at Docker build time** (`ARG VITE_API_URL`). Always set `VITE_API_URL` before deploying—if you ever change it later, trigger a **Redeploy** on `spotter-web`.

4. *(Optional)* Under **Settings → Deploy → Healthcheck Path**, enter `/healthz`.
5. Open **Settings → Networking → Public Networking** and click **Generate Domain**.
   - Railway injects `$PORT` automatically, and `apps/web/Dockerfile` uses Nginx's `envsubst` template (`listen ${PORT};`) so Nginx binds Railway's assigned port with zero manual port configuration.
   - Copy your live web URL, e.g.:
     ```text
     https://spotter-web-production.up.railway.app
     ```

---

## Step 5: Connect CORS Between Web & Backend

1. Open **`spotter-backend` → Variables**.
2. Update `CORS_ALLOWED_ORIGINS` to your exact Railway Web URL (**no trailing slash**):
   ```text
   https://spotter-web-production.up.railway.app
   ```
   *(If you also want local Vite dev to call the Railway backend, comma-separate: `https://spotter-web-production.up.railway.app,http://localhost:5173`.)*
3. Save — Railway automatically redeploys `spotter-backend` (~30–60s).

---

## Step 6: Create a Django Admin Superuser on Railway (Optional)

If you want to log into `https://<your-backend>.up.railway.app/admin/`:

**Option A — Railway CLI (fastest):**
```bash
npm i -g @railway/cli
railway login
railway link   # select your spotter project & spotter-backend service
railway run python manage.py createsuperuser
```

**Option B — One-off command in Railway Dashboard:**
Open `spotter-backend` → **Shell / SSH** and run:
```bash
python manage.py createsuperuser
```

Sign in at `https://<your-backend>.up.railway.app/admin/` using your **email** and password.

---

## Step 7: End-to-End Production Smoke Test

Open `https://<your-web>.up.railway.app` and verify every single requirement:

1. **Top-right API badge** shows green `Healthy · DB: ok`.
2. **OpenFreeMap vector map** loads cleanly with zero API key prompts.
3. Click **Chicago → Denver**, set load weight to **42,000 lb**, choose **Every 25 mi**, and click **Analyze Safest Routes**.
4. Verify:
   - **3 distinct routes** render in the sidebar and on the map.
   - **#1 Recommended** badge, rationale banner, risk distribution bars, and checkpoint ETA timelines display accurately.
   - Clicking any checkpoint flies the map to it and opens the ETA + Wind/Rain/Snow + Load Rule popup.
   - Scrubbing or pressing **Play** on the **0–48h Corridor Forecast** slider smoothly animates the WebGL weather heatmap and moves the **animated semi-truck marker** along the route.
   - Toggling **Risk / Wind / Rain / Snow** updates the heatmap instantaneously.
   - Clicking **Risk Rules** opens the threshold reference dialog.

---

## Troubleshooting Checklist

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| Top-right API badge says **Offline** | `VITE_API_URL` missing, has a trailing `/`, or was added *after* the build | Set `VITE_API_URL=https://<backend>.up.railway.app` on `spotter-web` and click **Redeploy** |
| Browser console shows **CORS error** | `CORS_ALLOWED_ORIGINS` doesn't match the exact `spotter-web` URL | Update `CORS_ALLOWED_ORIGINS` on `spotter-backend` with exact `https://...` origin (no trailing slash) |
| **502 Bad Gateway** on `spotter-web` | Target port mismatch | Ensure `RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile` is set; Nginx automatically binds Railway's `$PORT` via `envsubst` |
| **400 DisallowedHost** on backend | Custom domain not allowed | Add `.up.railway.app` (or your custom domain) to `DJANGO_ALLOWED_HOSTS` |
| **403 CSRF failed** on `/admin/` login | Custom domain not in `CSRF_TRUSTED_ORIGINS` | `RAILWAY_PUBLIC_DOMAIN` is auto-trusted; for custom domains add `https://<domain>` to `CSRF_TRUSTED_ORIGINS` |
| Backend build fails finding `requirements.txt` | Root Directory not set to `/backend` | Set `spotter-backend` → **Settings → Root Directory** to `/backend` |
| Web build fails finding `packages/shared` | Root Directory accidentally set to `apps/web` | Clear `spotter-web` **Root Directory** (leave blank) and set `RAILWAY_DOCKERFILE_PATH=apps/web/Dockerfile` in **Variables** |
