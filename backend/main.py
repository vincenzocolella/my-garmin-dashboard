"""Garmin Dashboard API — proxy between Garmin Connect, the React dashboard and Gemini.

Routes (all /api routes require `Authorization: Bearer $APP_TOKEN` when APP_TOKEN is set):
  GET  /health                      liveness, no auth
  GET  /api/status                  which features are configured
  GET  /api/telemetry?days=30       full dataset (daily vitals, intraday, activities, profile)
  GET  /api/days?start=&end=        daily vitals only (history backfill, <= 31 days)
  POST /api/ai                      {system, prompt, json} -> Gemini text
  GET  /api/food?start=&end=        food diary days + favorites + weights (Upstash Redis)
  POST /api/food/day                {date, entry} save one day of the food diary
  POST /api/food/meta               {favorites?, weights?} save favorites / weigh-ins
  GET  /api/garmin/workouts          plan sessions already sent to Garmin Connect
  POST /api/garmin/workout           {key, date, name, steps} create a structured workout, schedule it, sync the watch
"""

import json
import logging
import os
import urllib.request
import secrets
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

load_dotenv()

GARMIN_EMAIL = os.getenv("GARMIN_EMAIL")
GARMIN_PASSWORD = os.getenv("GARMIN_PASSWORD")
# Directory with saved tokens, or an inline JSON token string (from `python login.py --print`).
GARMIN_TOKENS = os.getenv("GARMIN_TOKENS") or str(Path.home() / ".garminconnect")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
APP_TOKEN = os.getenv("APP_TOKEN", "")
# Food diary storage (free Upstash Redis, REST API): the token stays on the server
KV_URL = (os.getenv("UPSTASH_REDIS_REST_URL") or "").rstrip("/")
KV_TOKEN = os.getenv("UPSTASH_REDIS_REST_TOKEN") or ""
ALLOWED_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",") if o.strip()]
CACHE_TTL_S = int(os.getenv("CACHE_TTL_S", "300"))
TZ = ZoneInfo(os.getenv("TIMEZONE", "Europe/Rome"))  # Render runs in UTC; "today" must be the user's today
WORKERS = int(os.getenv("GARMIN_WORKERS", "3"))
MAX_DETAIL_FETCH = 25  # per-activity detail calls (splits / exercise sets) per request
HISTORY_DAYS = 365  # how far back the dashboard keeps history (browser backfill + activities)

log = logging.getLogger("garmin-dashboard")

app = FastAPI(title="Garmin Dashboard API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


def today_local() -> date:
    return datetime.now(TZ).date()


# --------------------------------------------------------------------------- auth
def require_token(authorization: str = Header(default="")) -> None:
    if not APP_TOKEN:
        return
    supplied = authorization.removeprefix("Bearer ").strip()
    if not secrets.compare_digest(supplied, APP_TOKEN):
        raise HTTPException(status_code=401, detail="Token di accesso mancante o errato")


# --------------------------------------------------------------------------- garmin client
_client: Garmin | None = None
_client_lock = threading.Lock()
# After a failed login, wait before trying again: every dashboard request (and the 10-minute polling)
# would otherwise retry the login, and repeated attempts get the account rate limited by Garmin.
LOGIN_COOLDOWN_S = int(os.getenv("GARMIN_LOGIN_COOLDOWN_S", "120"))
_login_failure: tuple[float, int, str] | None = None
TOKENS_HINT = (
    "Token Garmin scaduti o rifiutati: sul tuo computer esegui `python login.py --print` nella cartella backend "
    "e incolla il risultato nella variabile GARMIN_TOKENS su Render (oppure imposta GARMIN_EMAIL e GARMIN_PASSWORD "
    "per il rinnovo automatico, se non usi la verifica in due passaggi)."
)


def garmin() -> Garmin:
    global _client, _login_failure
    with _client_lock:
        if _client is None:
            if _login_failure and time.monotonic() - _login_failure[0] < LOGIN_COOLDOWN_S:
                raise HTTPException(_login_failure[1], _login_failure[2])
            try:
                # garminconnect >= 0.3 loads saved tokens (path or inline JSON), falls back to
                # email/password if they are missing/invalid, and re-saves tokens when given a path.
                # Inline JSON (Render) cannot be re-saved: refreshed tokens live only in this process.
                g = Garmin(GARMIN_EMAIL, GARMIN_PASSWORD)
                g.login(GARMIN_TOKENS)
                _client = g
                _login_failure = None
            except GarminConnectTooManyRequestsError:
                _login_failure = (time.monotonic(), 429, "Garmin sta limitando i login (429). Riprova tra qualche minuto.")
                raise HTTPException(429, _login_failure[2])
            except GarminConnectAuthenticationError as e:
                log.warning("Garmin login rejected: %s", e)
                _login_failure = (time.monotonic(), 502, f"Login Garmin fallito ({e}). {TOKENS_HINT}")
                raise HTTPException(502, _login_failure[2])
            except Exception as e:
                log.warning("Garmin login failed: %s", e)
                _login_failure = (time.monotonic(), 502, f"Garmin non raggiungibile ({e}): errore temporaneo, riprova tra un paio di minuti.")
                raise HTTPException(502, _login_failure[2])
        return _client


def garmin_call(fn):
    """Run fn(client); on an auth error drop the cached client and retry once."""
    global _client
    for attempt in (1, 2):
        g = garmin()
        try:
            return fn(g)
        except GarminConnectAuthenticationError:
            with _client_lock:
                _client = None
            if attempt == 2:
                raise HTTPException(502, "Sessione Garmin scaduta")
        except GarminConnectTooManyRequestsError:
            raise HTTPException(429, "Garmin rate limit (429). Riprova più tardi.")
        except GarminConnectConnectionError as e:
            raise HTTPException(502, f"Errore Garmin: {e}")


def soft_call(fn):
    """Like garmin_call but returns None on per-item failures (missing data for one day, etc.).
    Rate limiting and login failures still propagate, since every following call would fail too."""
    try:
        return garmin_call(fn)
    except HTTPException as e:
        if e.status_code == 429 or "Login" in str(e.detail) or "non raggiungibile" in str(e.detail):
            raise
        log.warning("Garmin call failed: %s", e.detail)
        return None
    except Exception as e:  # malformed payloads, 404 for days without data, ...
        log.warning("Garmin call failed: %s", e)
        return None


# --------------------------------------------------------------------------- TTL cache
_cache: dict[str, tuple[float, float, object]] = {}
_cache_lock = threading.Lock()


def cached(key: str, producer, ttl: float = CACHE_TTL_S):
    now = time.monotonic()
    with _cache_lock:
        hit = _cache.get(key)
        if hit and now - hit[0] < hit[1]:
            return hit[2]
    value = producer()
    with _cache_lock:
        _cache[key] = (now, ttl, value)
    return value


def invalidate(prefixes: tuple[str, ...]) -> None:
    with _cache_lock:
        for k in [k for k in _cache if k.startswith(prefixes)]:
            del _cache[k]


def _dig(d, *keys):
    for k in keys:
        if not isinstance(d, dict):
            return None
        d = d.get(k)
    return d


# --------------------------------------------------------------------------- daily vitals
def load_day(d: date) -> dict:
    ds = d.isoformat()
    age = (today_local() - d).days
    ttl = CACHE_TTL_S if age <= 1 else 24 * 3600  # recent days still change (late sync), older ones don't

    def fetch():
        stats = soft_call(lambda g: g.get_stats(ds)) or {}
        sleep = soft_call(lambda g: g.get_sleep_data(ds)) or {}
        dto = sleep.get("dailySleepDTO") or {}
        hrv = sleep.get("avgOvernightHrv")
        hrv_status = sleep.get("hrvStatus")
        if hrv is None:
            h = soft_call(lambda g: g.get_hrv_data(ds)) or {}
            hrv = _dig(h, "hrvSummary", "lastNightAvg")
            hrv_status = hrv_status or _dig(h, "hrvSummary", "status")
        # overnight breathing rate and blood oxygen: early markers of illness (SpO2 only if Pulse Ox is enabled)
        spo2_sum = sleep.get("wellnessSpO2SleepSummaryDTO") or {}
        spo2 = dto.get("averageSpO2Value") or dto.get("avgSpO2") or spo2_sum.get("averageSPO2")
        spo2_low = dto.get("lowestSpO2Value") or spo2_sum.get("lowestSPO2")
        if spo2 is None and dto.get("sleepTimeSeconds"):
            sp = soft_call(lambda g: g.get_spo2_data(ds)) or {}
            spo2 = sp.get("avgSleepSpO2") or sp.get("averageSpO2")
            spo2_low = spo2_low or sp.get("lowestSpO2")
        return {
            "date": ds,
            "hrv": hrv,
            "hrvStatus": hrv_status,
            "rhr": stats.get("restingHeartRate") or sleep.get("restingHeartRate"),
            "stress": stats.get("averageStressLevel") if (stats.get("averageStressLevel") or -1) >= 0 else None,
            "bbMax": stats.get("bodyBatteryHighestValue"),
            "bbMin": stats.get("bodyBatteryLowestValue"),
            "bbCharged": stats.get("bodyBatteryChargedValue"),
            "bbDrained": stats.get("bodyBatteryDrainedValue"),
            "respiration": dto.get("averageRespirationValue"),
            "respirationLow": dto.get("lowestRespirationValue"),
            "spo2": spo2,
            "spo2Low": spo2_low,
            "steps": stats.get("totalSteps"),
            "activeKcal": stats.get("activeKilocalories"),
            "totalKcal": stats.get("totalKilocalories"),
            "bmrKcal": stats.get("bmrKilocalories"),
            # WHO-style activity minutes: moderate + vigorous (vigorous counts double in Garmin's weekly goal)
            "intensityMin": (stats.get("moderateIntensityMinutes") or 0) + 2 * (stats.get("vigorousIntensityMinutes") or 0)
            if stats.get("moderateIntensityMinutes") is not None or stats.get("vigorousIntensityMinutes") is not None
            else None,
            "sleep": {
                "score": _dig(dto, "sleepScores", "overall", "value"),
                "total": dto.get("sleepTimeSeconds"),
                "deep": dto.get("deepSleepSeconds"),
                "rem": dto.get("remSleepSeconds"),
                "light": dto.get("lightSleepSeconds"),
                "awake": dto.get("awakeSleepSeconds"),
                "start": dto.get("sleepStartTimestampLocal"),
                "end": dto.get("sleepEndTimestampLocal"),
            }
            if dto.get("sleepTimeSeconds")
            else None,
        }

    return cached(f"day:{ds}", fetch, ttl)


def load_intraday(d: date) -> dict:
    ds = d.isoformat()

    def fetch():
        s = soft_call(lambda g: g.get_stress_data(ds)) or {}
        stress = [[p[0], p[1]] for p in (s.get("stressValuesArray") or []) if p and len(p) >= 2 and p[1] is not None]
        bb = [[p[0], p[2]] for p in (s.get("bodyBatteryValuesArray") or []) if p and len(p) >= 3 and p[2] is not None]
        return {"date": ds, "stress": stress, "bodyBattery": bb}

    return cached(f"intraday:{ds}", fetch)


# --------------------------------------------------------------------------- activities
LOWER = {"SQUAT", "DEADLIFT", "LUNGE", "LEG_CURL", "LEG_PRESS", "CALF_RAISE", "HIP_RAISE", "HIP_STABILITY",
         "HIP_SWING", "LEG_EXTENSION", "STEP_UP", "GLUTE_BRIDGE"}
UPPER = {"BENCH_PRESS", "ROW", "PULL_UP", "SHOULDER_PRESS", "CURL", "TRICEPS_EXTENSION", "LATERAL_RAISE",
         "PUSH_UP", "CHEST_FLY", "FLYE", "SHRUG", "LAT_PULLDOWN", "SHOULDER_STABILITY", "DIP"}
CORE = {"CRUNCH", "PLANK", "SIT_UP", "CORE", "LEG_RAISE", "HYPEREXTENSION"}


def _activity_kind(type_key: str | None) -> str:
    t = type_key or ""
    if "running" in t:
        return "run"
    if t == "strength_training":
        return "strength"
    return "other"


def _num(v):
    return round(v) if isinstance(v, (int, float)) else None


def _split_detail(splits: dict | None) -> dict:
    """Compact laps [[m, s, bpm, climb m, descent m]] (plan checkpoints, grade-adjusted pace) + Pa:HR decoupling."""
    laps = [l for l in (splits or {}).get("lapDTOs") or [] if l.get("duration") and l.get("distance")]
    return {
        "laps": [[round(l["distance"]), round(l["duration"], 1), _num(l.get("averageHR")), _num(l.get("elevationGain")), _num(l.get("elevationLoss"))]
                 for l in laps],
        "decoupling": _decoupling([l for l in laps if l.get("averageHR")]),
    }


def _weather(raw) -> dict | None:
    """Weather-station conditions Garmin attaches to an activity (temperatures come in °F)."""
    if not isinstance(raw, dict) or not isinstance(raw.get("temp"), (int, float)):
        return None
    c = lambda f: round((f - 32) * 5 / 9, 1) if isinstance(f, (int, float)) else None  # noqa: E731
    temp = c(raw.get("temp"))
    if temp is None or not -40 <= temp <= 50:
        return None
    return {"tempC": temp, "dewC": c(raw.get("dewPoint")), "humidity": raw.get("relativeHumidity")}


def _decoupling(laps: list[dict]) -> float | None:
    """Pa:HR decoupling between first and second half of the run, in %."""
    total = sum(l["duration"] for l in laps)
    if len(laps) < 2 or total < 20 * 60:
        return None
    halves, acc = ([], []), 0.0
    for l in laps:
        halves[0 if acc + l["duration"] / 2 <= total / 2 else 1].append(l)
        acc += l["duration"]
    if not halves[0] or not halves[1]:
        return None

    def ef(ls):
        dur = sum(l["duration"] for l in ls)
        speed = sum(l["distance"] for l in ls) / dur
        hr = sum(l["averageHR"] * l["duration"] for l in ls) / dur
        return speed / hr

    first, second = ef(halves[0]), ef(halves[1])
    return round((first - second) / first * 100, 1)


def _strength_detail(sets_payload: dict | None) -> dict | None:
    sets = [s for s in (sets_payload or {}).get("exerciseSets") or [] if s.get("setType") == "ACTIVE"]
    if not sets:
        return None
    volume, reps, focus = 0.0, 0, {"Lower": 0, "Upper": 0, "Core": 0}
    for s in sets:
        r = s.get("repetitionCount") or 0
        w = s.get("weight") or 0
        w = w / 1000 if w > 300 else w  # Garmin stores set weight in grams
        volume += r * w
        reps += r
        cat = ((s.get("exercises") or [{}])[0].get("category") or "").upper()
        for name, group in (("Lower", LOWER), ("Upper", UPPER), ("Core", CORE)):
            if cat in group:
                focus[name] += 1
    n = sum(focus.values()) or 1
    if focus["Lower"] / n >= 0.3 and focus["Upper"] / n >= 0.3:
        main = "Full Body"
    else:
        main = max(focus, key=focus.get) if sum(focus.values()) else None
    return {"sets": len(sets), "reps": reps, "volumeKg": round(volume), "focus": main}


def _activity(a: dict) -> dict:
    type_key = _dig(a, "activityType", "typeKey")
    zones = [a.get(f"hrTimeInZone_{i}") for i in range(1, 6)]
    rpe = a.get("directWorkoutRpe")
    return {
        "id": a.get("activityId"),
        "date": (a.get("startTimeLocal") or "")[:10],
        "start": a.get("startTimeLocal"),
        "type": type_key,
        "kind": _activity_kind(type_key),
        "name": a.get("activityName"),
        "distance": a.get("distance") or 0,
        "duration": a.get("duration") or 0,
        "avgHr": a.get("averageHR"),
        "maxHr": a.get("maxHR"),
        "avgSpeed": a.get("averageSpeed"),
        "cadence": a.get("averageRunningCadenceInStepsPerMinute"),
        "calories": a.get("calories"),
        "aerobicTE": a.get("aerobicTrainingEffect"),
        "anaerobicTE": a.get("anaerobicTrainingEffect"),
        "teLabel": a.get("trainingEffectLabel"),  # Garmin's own classification (BASE, TEMPO, VO2MAX, SPEED, ...)
        "garminLoad": a.get("activityTrainingLoad"),
        "elevation": a.get("elevationGain"),
        "vo2max": a.get("vO2MaxValue"),
        "avgPower": a.get("avgPower"),
        "zones": zones if any(z is not None for z in zones) else None,
        "rpe": (rpe / 10 if rpe and rpe > 10 else rpe),
        "decoupling": None,
        "laps": None,
        "strength": {"sets": a.get("activeSets") or a.get("totalSets"), "reps": a.get("totalReps"),
                     "volumeKg": None, "focus": None} if type_key == "strength_training" else None,
    }


def load_activities(start: date, end: date, known: frozenset[int] = frozenset()) -> list[dict]:
    """`known`: activity ids whose details (laps, sets) the browser already has: not fetched again."""
    def fetch():
        raw = garmin_call(lambda g: g.get_activities_by_date(start.isoformat(), end.isoformat())) or []
        return [_activity(a) for a in raw]

    acts = cached(f"activities:{start}:{end}", fetch)

    # Per-activity details never change once recorded -> cache for a week, fetch only the most recent ones.
    recent = [a for a in sorted(acts, key=lambda a: a["start"] or "", reverse=True)
              if (a["kind"] == "run" and a["duration"] >= 20 * 60) or a["kind"] == "strength"][:MAX_DETAIL_FETCH]
    todo = [a for a in recent if a["id"] not in known]

    def enrich(a):
        if a["kind"] == "run":
            detail = cached(f"splits2:{a['id']}",
                            lambda: _split_detail(soft_call(lambda g: g.get_activity_splits(a["id"]))), 7 * 86400)
            weather = cached(f"weather:{a['id']}", lambda: _weather(soft_call(lambda g: g.get_activity_weather(a["id"]))), 7 * 86400)
            a.update(detail, weather=weather)
        else:
            detail = cached(f"sets:{a['id']}",
                            lambda: _strength_detail(soft_call(lambda g: g.get_activity_exercise_sets(a["id"]))), 7 * 86400)
            if detail:
                a["strength"] = {**(a["strength"] or {}), **{k: v for k, v in detail.items() if v is not None}}

    with ThreadPoolExecutor(WORKERS) as ex:
        list(ex.map(enrich, todo))
    return acts


def _hr_zones(raw) -> dict | None:
    """Heart-rate zones configured in Garmin Connect (running profile, else default)."""
    items = raw if isinstance(raw, list) else [raw] if isinstance(raw, dict) else []
    z = next((x for x in items if x.get("sport") == "RUNNING"), None) or next((x for x in items if x.get("sport") == "DEFAULT"), None)
    if not z:
        return None
    floors = [z.get(f"zone{i}Floor") for i in range(1, 6)]
    if not all(isinstance(f, (int, float)) for f in floors):
        return None
    return {
        "sport": z.get("sport"),
        "method": z.get("trainingMethod"),
        "maxHr": z.get("maxHeartRateUsed"),
        "restHr": z.get("restingHeartRateUsed"),
        "lthr": z.get("lactateThresholdHeartRateUsed"),
        "floors": [round(f) for f in floors],
    }


def _lactate(raw) -> dict | None:
    sh = (raw or {}).get("speed_and_heart_rate") or {}
    if not sh.get("heartRate"):
        return None
    return {"hr": sh.get("heartRate"), "speed": sh.get("speed"), "date": sh.get("calendarDate")}


def _user(raw) -> dict:
    """Age and sex from the Garmin user settings (used for age/sex norms of the longevity index)."""
    u = (raw.get("userData") if isinstance(raw, dict) else None) or {}
    birth, age = u.get("birthDate"), None
    if isinstance(birth, str) and len(birth) >= 10:
        try:
            b = date.fromisoformat(birth[:10])
            t = today_local()
            age = t.year - b.year - ((t.month, t.day) < (b.month, b.day))
        except ValueError:
            age = None
    sex = {"MALE": "M", "FEMALE": "F"}.get(str(u.get("gender") or "").upper())
    weight = u.get("weight")  # grams
    height = u.get("height")  # cm
    return {
        "age": age,
        "sex": sex,
        "weightKg": round(weight / 1000, 1) if isinstance(weight, (int, float)) and weight > 1000 else None,
        "heightCm": round(height) if isinstance(height, (int, float)) and 100 < height < 250 else None,
    }


def load_profile(d: date) -> dict:
    ds = d.isoformat()

    def fetch():
        mm = soft_call(lambda g: g.get_max_metrics(ds))
        mm = mm[0] if isinstance(mm, list) and mm else mm or {}
        rp = soft_call(lambda g: g.get_race_predictions()) or {}
        rp = rp[0] if isinstance(rp, list) and rp else rp
        preds = {k: rp.get(src) for k, src in (("5k", "time5K"), ("10k", "time10K"),
                                               ("half", "timeHalfMarathon"), ("marathon", "timeMarathon"))}
        return {
            "vo2max": _dig(mm, "generic", "vo2MaxPreciseValue") or _dig(mm, "generic", "vo2MaxValue"),
            "racePredictions": preds if any(preds.values()) else None,
            "hrZones": _hr_zones(soft_call(lambda g: g.get_heart_rate_zones())),
            "lactateThreshold": _lactate(soft_call(lambda g: g.get_lactate_threshold())),
            **_user(soft_call(lambda g: g.get_user_profile())),
        }

    return cached(f"profile:{ds}", fetch, 3 * 3600)


# --------------------------------------------------------------------------- routes
@app.get("/health")
def health():
    return {"ok": True}


@app.get("/api/status", dependencies=[Depends(require_token)])
def status():
    return {"garmin": bool(GARMIN_TOKENS or GARMIN_EMAIL), "ai": bool(GEMINI_API_KEY), "model": GEMINI_MODEL, "storage": bool(KV_URL and KV_TOKEN)}


@app.get("/api/telemetry", dependencies=[Depends(require_token)])
def telemetry(days: int = Query(30, ge=7, le=365), refresh: bool = False, since: date | None = None,
              known: str = Query("", max_length=4000)):
    """`since`: the browser already caches older days, so only days >= since (and always the last 2) are fetched.
    `known`: comma-separated activity ids whose details the browser already caches."""
    known_ids = frozenset(int(x) for x in known.split(",") if x.strip().isdigit())
    today = today_local()
    if refresh:
        recent = tuple(f"day:{today - timedelta(i)}" for i in range(2))
        invalidate(recent + ("intraday:", "activities:", "profile:"))

    dates = [today - timedelta(i) for i in range(days - 1, -1, -1)]
    if since:
        dates = [d for d in dates if d >= since or (today - d).days <= 1]
    # Independent Garmin reads run side by side (the first load after a cold start used to do them one after another).
    # Activities for a full year (one cheap call): the "Max" range and the wellness scan need training load
    # around older episodes, +42 days so the chronic load (CTL) is warmed up at the start of the window.
    with ThreadPoolExecutor(3) as side:
        f_acts = side.submit(load_activities, today - timedelta(max(days, HISTORY_DAYS) + 42), today, known_ids)
        f_intraday = side.submit(load_intraday, today)
        f_profile = side.submit(load_profile, today)
        with ThreadPoolExecutor(WORKERS) as ex:
            day_rows = list(ex.map(load_day, dates))
        activities, intraday, profile = f_acts.result(), f_intraday.result(), f_profile.result()

    return {
        "source": "garmin",
        "generatedAt": datetime.now(TZ).isoformat(timespec="seconds"),
        "today": today.isoformat(),
        "days": day_rows,
        "intraday": intraday,
        "activities": activities,
        "profile": profile,
    }


@app.get("/api/days", dependencies=[Depends(require_token)])
def days_range(start: date, end: date):
    """Daily vitals only, for backfilling history in chunks (max 31 days per call)."""
    if end < start or (end - start).days > 30:
        raise HTTPException(422, "Intervallo massimo 31 giorni")
    end = min(end, today_local())
    dates = [start + timedelta(i) for i in range((end - start).days + 1)]
    with ThreadPoolExecutor(WORKERS) as ex:
        return {"days": list(ex.map(load_day, dates))}


class AIRequest(BaseModel):
    system: str = Field(max_length=8_000)
    prompt: str = Field(max_length=120_000)
    json_output: bool = Field(default=False, alias="json")


@app.post("/api/ai", dependencies=[Depends(require_token)])
def ai(req: AIRequest):
    if not GEMINI_API_KEY:
        raise HTTPException(503, "GEMINI_API_KEY non configurata sul backend")
    try:
        client = genai.Client(api_key=GEMINI_API_KEY)
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=req.prompt,
            config=types.GenerateContentConfig(
                system_instruction=req.system,
                response_mime_type="application/json" if req.json_output else None,
            ),
        )
    except Exception as e:
        raise HTTPException(502, f"Errore Gemini: {e}")
    return {"text": response.text or "", "model": GEMINI_MODEL}


# --------------------------------------------------------------------------- food diary (Upstash Redis)
MAX_DOC = 200_000  # bytes per stored document


def kv(*command):
    """One Redis command through the Upstash REST API."""
    if not (KV_URL and KV_TOKEN):
        raise HTTPException(503, "Archivio non configurato: imposta UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN su Render")
    req = urllib.request.Request(KV_URL, data=json.dumps(list(command)).encode(), method="POST",
                                 headers={"Authorization": f"Bearer {KV_TOKEN}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            body = json.loads(res.read().decode())
    except Exception as e:
        raise HTTPException(502, f"Archivio non raggiungibile: {e}")
    if "error" in body:
        raise HTTPException(502, f"Errore archivio: {body['error']}")
    return body.get("result")


def _loads(raw, fallback):
    try:
        return json.loads(raw) if raw else fallback
    except (TypeError, ValueError):
        return fallback


def _dump(value) -> str:
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    if len(raw.encode()) > MAX_DOC:
        raise HTTPException(413, "Documento troppo grande")
    return raw


@app.get("/api/food", dependencies=[Depends(require_token)])
def food_get(start: date, end: date):
    if end < start or (end - start).days > 400:
        raise HTTPException(422, "Intervallo massimo 400 giorni")
    dates = [start + timedelta(i) for i in range((end - start).days + 1)]
    values = kv("MGET", *[f"food:day:{d}" for d in dates], "food:favorites", "food:weights") or []
    days = {d.isoformat(): _loads(v, None) for d, v in zip(dates, values[: len(dates)]) if v}
    return {"days": days, "favorites": _loads(values[-2] if len(values) >= 2 else None, []),
            "weights": _loads(values[-1] if values else None, [])}


class FoodDay(BaseModel):
    date: date
    entry: dict


@app.post("/api/food/day", dependencies=[Depends(require_token)])
def food_day(body: FoodDay):
    kv("SET", f"food:day:{body.date}", _dump(body.entry))
    return {"ok": True}


class FoodMeta(BaseModel):
    favorites: list | None = None
    weights: list | None = None


@app.post("/api/food/meta", dependencies=[Depends(require_token)])
def food_meta(body: FoodMeta):
    if body.favorites is not None:
        kv("SET", "food:favorites", _dump(body.favorites))
    if body.weights is not None:
        kv("SET", "food:weights", _dump(body.weights))
    return {"ok": True}


# --------------------------------------------------------------------------- structured workouts -> Garmin Connect
# The dashboard builds the steps from the plan text (frontend/src/lib/workout.js); here they become a Garmin workout,
# scheduled on the chosen day. The watch downloads it at its next sync and offers it as the workout of the day.
SENT_KEY = "workouts:sent"  # Redis hash: plan session id -> {workoutId, date}, so a session sent again replaces the old one

_STEP_TYPES = {"warmup": (1, "warmup"), "cooldown": (2, "cooldown"), "interval": (3, "interval"), "easy": (3, "interval"),
               "recovery": (4, "recovery")}
_END = {"lap": (1, "lap.button"), "time": (2, "time"), "distance": (3, "distance")}
_NO_TARGET = {"workoutTargetTypeId": 1, "workoutTargetTypeKey": "no.target", "displayOrder": 1}


class WorkoutStep(BaseModel):
    type: Literal["warmup", "easy", "interval", "recovery", "cooldown", "repeat"]
    end: Literal["time", "distance", "lap"] | None = None
    value: float | None = Field(default=None, ge=0, le=60_000)  # s or m
    pace: list[float] | None = Field(default=None, min_length=2, max_length=2)  # [fast, slow] s/km
    hr: list[int] | None = Field(default=None, min_length=2, max_length=2)  # [low, high] bpm
    n: int | None = Field(default=None, ge=1, le=50)
    steps: list["WorkoutStep"] | None = Field(default=None, max_length=10)


WorkoutStep.model_rebuild()  # resolve the nested "WorkoutStep" reference


class WorkoutPush(BaseModel):
    key: str = Field(pattern=r"^[A-Za-z0-9_-]{1,40}$")  # plan session id, e.g. w9r1
    date: date
    name: str = Field(min_length=1, max_length=80)
    description: str = Field(default="", max_length=1000)
    estimatedSec: int = Field(default=0, ge=0, le=6 * 3600)
    steps: list[WorkoutStep] = Field(min_length=1, max_length=30)


def _garmin_steps(steps: list[WorkoutStep], order: list[int]) -> list[dict]:
    """Garmin workout-service step DTOs; stepOrder runs through nested repeats too."""
    out = []
    for s in steps:
        order[0] += 1
        if s.type == "repeat":
            if not s.n or not s.steps:
                raise HTTPException(422, "Ripetuta senza numero o senza passi")
            out.append({
                "type": "RepeatGroupDTO", "stepOrder": order[0],
                "stepType": {"stepTypeId": 6, "stepTypeKey": "repeat", "displayOrder": 6},
                "numberOfIterations": s.n, "smartRepeat": False, "skipLastRestStep": True,
                "endCondition": {"conditionTypeId": 7, "conditionTypeKey": "iterations", "displayOrder": 7, "displayable": False},
                "endConditionValue": float(s.n),
                "workoutSteps": _garmin_steps(s.steps, order),
            })
            continue
        end = s.end or "lap"
        if end != "lap" and not s.value:
            raise HTTPException(422, f"Passo '{s.type}' senza durata o distanza")
        type_id, type_key = _STEP_TYPES[s.type]
        cond_id, cond_key = _END[end]
        step = {
            "type": "ExecutableStepDTO", "stepOrder": order[0],
            "stepType": {"stepTypeId": type_id, "stepTypeKey": type_key, "displayOrder": type_id},
            "endCondition": {"conditionTypeId": cond_id, "conditionTypeKey": cond_key, "displayOrder": cond_id, "displayable": True},
            "endConditionValue": float(s.value) if end != "lap" else None,
            "targetType": _NO_TARGET,
        }
        if s.pace and min(s.pace) > 0:
            fast, slow = sorted(s.pace)
            # pace zone in m/s: the slower pace is the lower limit
            step |= {"targetType": {"workoutTargetTypeId": 6, "workoutTargetTypeKey": "pace.zone", "displayOrder": 1},
                     "targetValueOne": round(1000 / slow, 4), "targetValueTwo": round(1000 / fast, 4)}
        elif s.hr:
            low, high = sorted(s.hr)
            step |= {"targetType": {"workoutTargetTypeId": 4, "workoutTargetTypeKey": "heart.rate.zone", "displayOrder": 1},
                     "targetValueOne": low, "targetValueTwo": high}
        if s.type == "easy":
            step["description"] = "facile"
        out.append({k: v for k, v in step.items() if v is not None})
    return out


def garmin_workout_payload(body: WorkoutPush) -> dict:
    sport = {"sportTypeId": 1, "sportTypeKey": "running", "displayOrder": 1}
    return {
        "workoutName": body.name, "description": body.description or None, "sportType": sport,
        "estimatedDurationInSecs": body.estimatedSec,
        "workoutSegments": [{"segmentOrder": 1, "sportType": sport, "workoutSteps": _garmin_steps(body.steps, [0])}],
    }


def _sent() -> dict:
    if not (KV_URL and KV_TOKEN):
        return {}
    flat = kv("HGETALL", SENT_KEY) or []
    return {flat[i]: _loads(flat[i + 1], {}) for i in range(0, len(flat) - 1, 2)}


def _garmin_write(what: str, fn):
    try:
        return garmin_call(fn)
    except HTTPException:
        raise
    except Exception as e:  # HTTP errors of the workout service
        log.warning("Garmin %s failed: %s", what, e)
        raise HTTPException(502, f"Garmin ha rifiutato {what}: {e}")


@app.get("/api/garmin/workouts", dependencies=[Depends(require_token)])
def workouts_sent():
    return {"sent": _sent()}


@app.post("/api/garmin/workout", dependencies=[Depends(require_token)])
def workout_push(body: WorkoutPush):
    payload = garmin_workout_payload(body)
    old = _sent().get(body.key) if KV_URL and KV_TOKEN else None
    created = _garmin_write("l'allenamento", lambda g: g.upload_workout(payload))
    workout_id = (created or {}).get("workoutId")
    if not workout_id:
        raise HTTPException(502, "Garmin non ha restituito l'id dell'allenamento")
    scheduled = _garmin_write("la data in calendario", lambda g: g.schedule_workout(workout_id, body.date.isoformat()))
    # the watch would get it at its next sync anyway: this only asks Garmin to push it sooner
    soft_call(lambda g: g.send_scheduled_workouts_to_devices() if hasattr(g, "send_scheduled_workouts_to_devices") else None)
    # the same session sent again (new date, new goal paces) replaces the previous workout and its calendar entry
    if old and old.get("workoutId") and old["workoutId"] != workout_id:
        soft_call(lambda g: g.delete_workout(old["workoutId"]))
    entry = {"workoutId": workout_id, "date": body.date.isoformat(), "name": body.name,
             "scheduleId": (scheduled or {}).get("workoutScheduleId") if isinstance(scheduled, dict) else None,
             "sentAt": datetime.now(TZ).isoformat(timespec="seconds")}
    if KV_URL and KV_TOKEN:
        kv("HSET", SENT_KEY, body.key, _dump(entry))
    return {"ok": True, **entry}
