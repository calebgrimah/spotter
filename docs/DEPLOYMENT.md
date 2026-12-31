# Spotter — A-to-Z Free Production Deployment Guide

This guide walks you through deploying the entire Spotter monorepo for **\$0/month** (no credit card required) using:

- **Database:** [Neon](https://neon.tech) (Free Forever PostgreSQL)
- **Backend API (`backend/`):** [Render](https://render.com) (Free Docker Web Service via `render.yaml`)
- **Web App (`apps/web`):** [Vercel](https://vercel.com) (Free Hobby CDN via `vercel.json`)

*(Bonus: Alternative Railway Docker instructions are included at the bottom.)*

---

## Step 1: Push Your Code to GitHub

1. Create a new repository on GitHub (e.g., `spotter-weather-routing`).
2. Commit and push from your local workspace:
   ```bash
   git add .
   git commit -m "feat: Spotter weather-aware truck routing monorepo"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. Verify that **GitHub Actions CI** (`.github/workflows/ci.yml`) turns green under the **Actions** tab.

---

## Step 2: Create Your Free PostgreSQL Database on Neon

1. Sign up / log in at [https://neon.tech](https://neon.tech) (free tier, no credit card).
2. Click **New Project**:
   - **Project name:** `spotter`
   - **Postgres version:** `16`
   - **Region:** Pick one close to your Render region (e.g., US East / Ohio or Virginia).
3. On the project dashboard, click **Connect** and copy the **Connection string** (direct or pooled):
   ```text
   postgresql://neondb_owner:<password>@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require
   ```
4. Save this value — you will paste it into Render as `DATABASE_URL` in Step 3.

> **Why Neon?** Render's own free Postgres expires after 30 days. Neon's free tier does not expire, and `backend/config/settings.py` natively parses `DATABASE_URL` with `sslmode=require`.

---

## Step 3: Deploy the Django Backend on Render

1. Sign up / log in at [https://render.com](https://render.com) with your GitHub account.
2. Click **New +** → **Blueprint** (recommended, uses `render.yaml` automatically).
   - Connect your GitHub repository.
   - Render detects `render.yaml` and creates the `spotter-api` Docker Web Service on the **Free** plan.
3. Fill in the two prompted environment variables:
   - `DATABASE_URL` → Paste your Neon connection string from Step 2.
   - `CORS_ALLOWED_ORIGINS` → Temporarily enter `http://localhost:5173` (you will add your Vercel URL in Step 5).
4. Click **Apply** and wait ~3–5 minutes for the Docker image to build and boot.
   - On startup, `backend/Dockerfile` automatically runs `python manage.py migrate --noinput` and starts Gunicorn bound to `$PORT`.
5. Copy your live backend URL (e.g., `https://spotter-api-xxxx.onrender.com`).
6. **Verify Backend Health:**
   - Open `https://spotter-api-xxxx.onrender.com/api/health/`
   - You should see:
     ```json
     {
       "status": "healthy",
       "database": "ok",
       "version": "1.0.0",
       "timestamp": "..."
     }
     ```
   - Open `https://spotter-api-xxxx.onrender.com/api/docs/` to verify Swagger UI loads cleanly.

*(Manual alternative without Blueprint: New + → Web Service → Runtime: Docker → Root Directory: `backend` → Dockerfile Path: `./Dockerfile` → Health Check Path: `/api/health/` → add env vars `DJANGO_DEBUG=False`, `DJANGO_SECRET_KEY=<random>`, `DJANGO_ALLOWED_HOSTS=.onrender.com`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`.)*

---

## Step 4: Deploy the React Frontend on Vercel

1. Sign up / log in at [https://vercel.com](https://vercel.com) with your GitHub account.
2. Click **Add New…** → **Project** and import your GitHub repository.
3. Leave **Root Directory** as `.` (monorepo root) — Vercel automatically reads `vercel.json`:
   - **Install Command:** `npm install`
   - **Build Command:** `npm run build --workspace=@repo/web`
   - **Output Directory:** `apps/web/dist`
   - **SPA Rewrite:** All routes rewrite to `/index.html`
4. Under **Environment Variables**, add:
   - **Name:** `VITE_API_URL`
   - **Value:** `https://spotter-api-xxxx.onrender.com` *(no trailing slash!)*
5. Click **Deploy**. In ~45 seconds you will get your live frontend URL (e.g., `https://spotter-xxxx.vercel.app`).

---

## Step 5: Connect CORS Between Vercel and Render

1. Go back to your **Render** dashboard → `spotter-api` → **Environment**.
2. Update `CORS_ALLOWED_ORIGINS` to your exact Vercel URL (no trailing slash):
   ```text
   https://spotter-xxxx.vercel.app
   ```
   *(If you want local dev to hit it too, comma-separate: `https://spotter-xxxx.vercel.app,http://localhost:5173`)*
3. Save changes — Render will automatically redeploy (~1 min).

---

## Step 6: End-to-End Production Smoke Test

Open `https://spotter-xxxx.vercel.app` and verify:

1. **Top-right API Health badge** turns green (`Healthy` · `DB: ok`).
2. Click a quick corridor preset (e.g., **Chicago → Denver**), set load weight to **42,000 lb**, pick **Every 25 mi**, and click **Analyze Safest Routes**.
3. Confirm:
   - 3 distinct routes appear in the sidebar and on the MapLibre map.
   - The `#1 Recommended` badge and rationale banner display.
   - Clicking a checkpoint on the map or sidebar opens the ETA + Wind/Rain/Snow + Load Rule popup.
   - Scrubbing or pressing **Play** on the **0–48h Corridor Forecast** slider smoothly animates the WebGL weather heatmap and moves the live truck position dot along the route.
   - Switching **Risk / Wind / Rain / Snow** updates the heatmap immediately.
   - Clicking **Risk Rules** opens the threshold reference dialog.

---

## Step 7: Keep Render Warm for Evaluators & Your Loom Walkthrough

Render's free tier spins down after 15 minutes of inactivity (~30–50s wake-up on the first request).

- **Quick option:** Open `https://spotter-api-xxxx.onrender.com/api/health/` 1 minute before recording your Loom walkthrough or sending the link.
- **Automated free option:** Create a free monitor at [cron-job.org](https://cron-job.org) or [UptimeRobot](https://uptimerobot.com) to send a `GET` request to `https://spotter-api-xxxx.onrender.com/api/health/` every 14 minutes.

---

## Troubleshooting Checklist

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| Top-right API badge shows **Offline** | `VITE_API_URL` missing or has a typo, or Render is still waking up | Check Vercel env var `VITE_API_URL` (redeploy after changing Vite env vars, since they are baked in at build time) |
| Browser console shows **CORS error** | `CORS_ALLOWED_ORIGINS` doesn't match the exact Vercel URL | Verify exact `https://...` origin with no trailing slash in Render env vars |
| **DisallowedHost (400)** from Django | Custom domain not listed in `DJANGO_ALLOWED_HOSTS` | Add your Render hostname (or `.onrender.com`) to `DJANGO_ALLOWED_HOSTS` |
| **SSL / database connection error** | Neon requires TLS | Ensure `?sslmode=require` is at the end of `DATABASE_URL` |
| **Infinite HTTPS redirect loop** | Proxy header missing | Already handled by `SECURE_PROXY_SSL_HEADER` in `settings.py`; if needed, set `SECURE_SSL_REDIRECT=False` |

---

## Alternative: Deploying Both Services with Docker on Railway

If you prefer a single platform with zero cold starts during a 30-day assessment window (\$5 free trial credit):

1. Create a new project on [Railway](https://railway.app) and add a **PostgreSQL** service.
2. Add Service 1 (`backend`): Connect GitHub repo → Root Directory: `backend` → uses `backend/Dockerfile` automatically. Set:
   - `DJANGO_DEBUG=False`
   - `DJANGO_SECRET_KEY=<random>`
   - `DJANGO_ALLOWED_HOSTS=.up.railway.app`
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `CORS_ALLOWED_ORIGINS=https://<your-web-service>.up.railway.app`
3. Add Service 2 (`web`): Connect same GitHub repo → Root Directory: `/` → Dockerfile Path: `apps/web/Dockerfile` → set `VITE_API_URL=https://<your-backend-service>.up.railway.app` and `PORT=80`.
