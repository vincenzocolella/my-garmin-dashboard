# Garmin Dashboard

Personal Garmin dashboard (Forerunner 165): vitals & recovery, sport & weights, plus an AI "judge" (Gemini).

```
backend/   FastAPI + garminconnect (unofficial) + google-genai
frontend/  React 19 + Vite + Tailwind v4
```

## Local setup

Requires Python ≥ 3.10 and Node ≥ 20 (Tailwind v4).

```bash
# backend
cd backend
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # fill in GEMINI_API_KEY, APP_TOKEN, optionally GARMIN_EMAIL/PASSWORD
python login.py               # one-time Garmin login (asks for the MFA code if enabled), saves tokens
uvicorn main:app --reload     # http://localhost:8000

# frontend
cd ../frontend
cp .env.example .env
npm install && npm run dev    # http://localhost:5173 — enter APP_TOKEN on first visit
```

## Dashboard

Three tabs plus a global time selector (7g/30g/90g/Max = all cached history, up to 12 months) that drives charts, period KPIs, sleep regularity, longevity window and the symptom radar. Every card has an **ⓘ** button explaining what the metric is, how it is computed and how to read it ([frontend/src/lib/info.js](frontend/src/lib/info.js)).

- **Health & Recovery**: "Come stai", a plain-language summary of yesterday, last night, today so far (after 11:00) and the last 7 days, with lifestyle advice (heuristic or AI). Readiness (0-100, 75 = your normal, 15 points per SD vs your 60-day baseline): nervous system 40% (7-day ln-HRV vs the ±½ SD band, nightly HRV, RHR), sleep 30%, yesterday's stress 15%, training load 15%. Longevity index against population evidence, weighted by mortality evidence (VO2max percentile for age/sex, activity minutes, steps, strength, RHR, sleep duration and regularity, HRV, stress), with its weekly trend over all history (each point on the previous 30 days). HRV/RHR with 7-day rolling HRV; sleep architecture, debt and regularity; intraday stress vs Body Battery; AI Sleep Coach.
- **Running & half marathon** (one tab): running analysis on top, then the half-marathon preparation. One AI Coach covers both (session critique, plan week, load, next run); the race card compares today's estimate (from your best recent 5/10 km effort, not from the watch VO2max) with goals A/B/C. The plan: goals A 1:50 · B 1:54 · C 1:59, starting from C; block, threshold and interval paces follow the current goal, the HR checkpoints (weeks 7/11/19) move it one level up or down and the 10 km test (week 17) sets it. From week 10: two mandatory sessions a week (quality + long run) and one optional easy run; 19 January – 7 February (weeks 12–14) is a holiday with no running, then a gradual return. Adapted from the 22-week half-marathon plan from [training-app](https://github.com/vincenzocolella/training-app) ([frontend/src/lib/planData.js](frontend/src/lib/planData.js)). Garmin runs are matched automatically to planned sessions; pace blocks and control HR are checked from 1 km laps; the checkpoints are graded automatically from the laps; the optional run is advised from readiness/load/wellness. A missed mandatory session can be recovered until the following Wednesday; two missed in a row lower the goal one level. **Invia a Garmin**: every session not done yet has a button that turns its text into a structured Garmin workout (warm-up, repeats with the current goal paces, recoveries, cool-down; easy kilometres with a heart-rate cap) and schedules it on the chosen day in Garmin Connect; the watch downloads it at its next sync. Sending a session again replaces its previous workout. Runs recorded with a structured workout are matched from their recovery laps.
  Running analysis: PMC (CTL/ATL with a TSB scale, ACWR chart), aerobic efficiency (pace at the top of Z2 over time, EF trend, decoupling) on an equivalent pace corrected for grade (per-lap climb/descent: 1 m up ≈ 6 m flat, 1 m down ≈ −3 m, Minetti) and temperature (Garmin activity weather: +0.35%/°C above 15 °C, +0.2%/°C below 5 °C) — the plan checkpoints use the same correction, HR zones & 80/20 check, sortable runs table with per-run analysis, runs overview.
- **Strength**: home program (sheets A/B for two 12 kg dumbbells, fixed load, 3 progression levels per exercise, scheduled around the long run), cardio vs neuromuscular load, interference conflicts, balance radar, tonnage, editable RPE/focus, AI Hybrid Strategist.
- **Food** (Alimentazione): describe meals in words, the AI counts calories and macros (editable), favorites for recurring meals; target = Garmin calories burned − 350 kcal (half on quality days, none on the long-run day and the day before, never below resting metabolism), protein 1.8 g/kg, carbs by day type; daily verdict (over target / over burned), period chart, weigh-ins, estimated weight change, AI nutritionist. Saved on the device and synced phone ↔ PC through the backend (free Upstash Redis: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`).
- **Symptom radar** (bottom of the health tab): scans up to 12 months for periods when you were likely unwell. A day is flagged when RHR↑ and HRV↓ deviate together from a robust 30-day baseline (median/MAD), or when the overnight breathing rate rises with one of them; overnight SpO2 (Pulse Ox enabled during sleep), stress, sleep and Body Battery support the index. Skin temperature is not used (the Forerunner 165 does not measure it). Days are grouped into episodes, classified (illness / overreaching / sleep debt / stress), and shown with the training done during the episode and the recovery time. AI Health Detective.

Installable on the phone (PWA: manifest + offline shell, tabs loaded on demand and prefetched when idle); when the backend is unreachable the app shows the last data synced on that device instead of demo data.

Tests: `cd frontend && npm test` (Vitest: formatting, readiness scale, ranges, longevity, symptom radar, plan matching and recovery, daily summary).

AI everywhere, with one voice (analytical but plain, direct, long-term minded): global Judge (regenerated when the app is opened and the data changed); AI answers are cached per data state, so reopening the app shows them without a new model call, per-card micro-insights (one batched JSON call), "Chiedi ai tuoi dati" chat. Providers: backend (Gemini on the server, recommended), Gemini/OpenAI key in the browser, or the deterministic **heuristic engine** (always available, offline).

Daily vitals are cached in the browser: each load only fetches missing days, and up to 365 days of history are backfilled in the background in 31-day chunks.

**Demo** mode with 4 scenarios (200 days, 2 injected illness episodes, plan-shaped key sessions with laps) and JSON import/export, from ⚙️ Settings.

## Endpoints (all `/api/*` require `Authorization: Bearer $APP_TOKEN`)

| Route | Content |
|---|---|
| `GET /api/telemetry?days=30&since=YYYY-MM-DD` | daily vitals (only days ≥ `since` plus the last 2) (HRV, RHR, sleep stages, stress, Body Battery, steps), today's intraday stress/BB, activities for 222 days (HR zones, cadence, TE, 1 km laps and decoupling from splits, sets/tonnage/focus for strength), VO2max, Garmin race predictions |
| `GET /api/days?start=&end=` | daily vitals only, ≤ 31 days per call (history backfill) |
| `GET /api/status` | which features are configured (Garmin, Gemini model) |
| `POST /api/garmin/workout` | `{key, date, name, steps}` → structured workout in Garmin Connect, scheduled on `date` (replaces the one sent before for the same session) |
| `GET /api/garmin/workouts` | plan sessions already sent (stored in Upstash Redis) |
| `POST /api/ai` | `{system, prompt, json}` → Gemini text |
| `GET /health` | no auth, for the host's health check |

Caching: past days 24 h, recent days/activities 5 min, per-activity details 7 days. The first 30-day load makes ~65 Garmin calls (~180 for 90 days); after that, almost none. `?refresh=true` (the "Sync & Judge Now" button) re-reads only the last 2 days.

## Deploy

1. **Backend → Render / Railway** (web service — on Render free tier the `Keep backend awake` GitHub Actions workflow pings `/health` every 10 min so it never sleeps, start command `uvicorn main:app --host 0.0.0.0 --port $PORT`, root `backend/`).
   Env vars: `GEMINI_API_KEY`, `APP_TOKEN`, `ALLOWED_ORIGINS=https://<your-frontend>`, and
   `GARMIN_TOKENS` = the JSON printed by `python login.py --print` (these hosts' disks are ephemeral,
   and logging in from a datacenter IP with a password often gets blocked or asks for MFA).
2. **Frontend → Vercel / Netlify**, root `frontend/`, env var `VITE_API_BASE=https://<your-backend>/api`.

Notes:
- `APP_TOKEN` matters: without it, anyone who finds the URL can read your health data and burn your Gemini quota.
  The token is never embedded in the frontend bundle; you type it in the browser (it's stored in localStorage).
- The Render free tier sleeps after inactivity, so the first request can take ~30-60 s.
- `garminconnect` is an unofficial library. If Garmin changes its login, update it (`pip install -U garminconnect`).
