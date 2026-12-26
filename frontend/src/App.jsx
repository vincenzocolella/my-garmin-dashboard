import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Header, RANGES } from './components/Header';
import { JudgePanel } from './components/JudgePanel';
import { AIProvider, ErrorBoundary } from './components/ui';
import { aiAvailable } from './lib/ai';
import { computeAnalytics } from './lib/analytics';
import { apiFetch } from './lib/api';
import { SCENARIOS } from './lib/scenarios';
import { useSettings, useStored } from './lib/settings';
import { addDays, localToday } from './lib/util';
import { HealthTab } from './tabs/HealthTab';

// loaded on demand: the first screen only needs the health tab
const RunningTab = lazy(() => import('./tabs/RunningTab').then((m) => ({ default: m.RunningTab })));
const StrengthTab = lazy(() => import('./tabs/StrengthTab').then((m) => ({ default: m.StrengthTab })));
const FoodTab = lazy(() => import('./tabs/FoodTab').then((m) => ({ default: m.FoodTab })));
const SettingsModal = lazy(() => import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })));
const ChatDrawer = lazy(() => import('./components/ChatDrawer').then((m) => ({ default: m.ChatDrawer })));
const loadDemo = async (scenario) => (await import('./lib/demo')).generateDemo(scenario);
const TabLoading = () => (
  <div className="flex items-center justify-center gap-3 py-24 text-sm text-gray-500"><Loader2 className="animate-spin text-cyan" size={18} /> Carico la scheda…</div>
);

const DAYS_CACHE_KEY = 'bio-os-days-v1';
// last activities/profile/intraday from Garmin: with the cached days, the app still shows real data offline
const LAST_KEY = 'bio-os-last-v1';
const readLast = (base) => {
  try {
    const c = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
    return c?.base === base ? c : null;
  } catch {
    return null;
  }
};
const HISTORY_DAYS = 365; // "Max" range: everything the browser has cached, backfilled in the background

function readDaysCache(base) {
  try {
    const c = JSON.parse(localStorage.getItem(DAYS_CACHE_KEY) ?? '{}');
    return c.base === base ? c.days ?? {} : {};
  } catch {
    return {};
  }
}
function writeDaysCache(base, days) {
  const keep = addDays(localToday(), -(HISTORY_DAYS + 10));
  const pruned = Object.fromEntries(Object.entries(days).filter(([d]) => d >= keep));
  try {
    localStorage.setItem(DAYS_CACHE_KEY, JSON.stringify({ base, days: pruned }));
  } catch {
    /* quota exceeded: the app still works, it just refetches */
  }
}
// days cached before overnight respiration/SpO2 existed: refetch the recent ones so the symptom radar has a baseline
const REFETCH_DAYS = 60;
const legacyBackend = { current: false }; // old backend without those fields: don't refetch in a loop
// a day saved while it was still in progress (fetchedOn = that same day) is partial: fetch it again once it is over.
// Rows cached before fetchedOn existed: refetched once if recent.
const provisional = (day, date, today) => date < today && (day.fetchedOn ? day.fetchedOn <= date : date >= addDays(today, -14));
const needsFetch = (day, date, today) => !day || provisional(day, date, today) || (!legacyBackend.current && !('respiration' in day) && date >= addDays(today, -REFETCH_DAYS));
/** Last synced Garmin data on this device (days + activities), shown instantly while the backend answers. */
function cachedDataset(base) {
  const last = readLast(base);
  const today = localToday();
  const days = daysFromCache(readDaysCache(base), today);
  return last && days.length ? { ...last, today, days, intraday: last.intraday?.date === today ? last.intraday : null } : null;
}
// details the browser already has: the backend can skip those Garmin calls
// runs: laps with climb/descent ([m, s, bpm, climb, descent]) and the weather fetched (older cached runs lack them → fetched again once)
const hasDetails = (a) => (a.kind === 'run' ? Array.isArray(a.laps) && 'weather' in a && (a.laps.length === 0 || a.laps[0].length >= 5) : a.kind === 'strength' ? a.strength?.volumeKg != null : false);
/** Restore laps / sets the backend skipped because the browser already had them. */
function mergeDetails(activities, previous) {
  const prev = new Map((previous ?? []).filter(hasDetails).map((a) => [a.id, a]));
  return activities.map((a) => {
    const p = prev.get(a.id);
    if (!p || hasDetails(a)) return a;
    return a.kind === 'run' ? { ...a, laps: p.laps, decoupling: p.decoupling, weather: p.weather } : { ...a, strength: { ...(a.strength ?? {}), ...p.strength } };
  });
}
const sleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms);
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new DOMException('aborted', 'AbortError')); });
});
// network error or 502-504 = Render free tier still waking up: worth retrying; Garmin login errors are not
const waking = (e) => [0, 502, 503, 504].includes(e.status) && !/Login Garmin|limitando/.test(e.message);

const daysFromCache = (cache, today) => Object.values(cache).filter((d) => d.date >= addDays(today, -(HISTORY_DAYS - 1)) && d.date <= today).sort((x, y) => (x.date < y.date ? -1 : 1));

export default function App() {
  const [settings, updateSettings] = useSettings();
  const [overrides, setOverrides] = useStored('bio-os-overrides', {});
  const [range, setRange] = useStored('bio-os-range', 30);
  const [tab, setTab] = useStored('bio-os-tab', 'health');
  useEffect(() => {
    if (tab === 'wellness') setTab('health'); // the illness tab now lives in the health tab (Radar sintomi)
    if (tab === 'plan') setTab('running'); // the half-marathon plan now lives at the bottom of the running tab
  }, [tab, setTab]);
  useEffect(() => {
    if (!RANGES.includes(range)) setRange(30); // 14g was removed
  }, [range, setRange]);
  const [dataset, setDataset] = useState(null);
  const [imported, setImported] = useState(null);
  const [status, setStatus] = useState({ state: 'idle' });
  const [backendStatus, setBackendStatus] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');
  const [chatOpen, setChatOpen] = useState(false);
  const chatLoaded = useRef(false); // mount the chat on first open, then keep it (and its history)
  if (chatOpen) chatLoaded.current = true;
  const [judgeTrigger, setJudgeTrigger] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [history, setHistory] = useState({ loading: false, done: 0, total: 0 });
  const inflight = useRef(null);
  const backfilled = useRef('');

  const { dataSource, scenario, apiBase, appToken } = settings;
  // baselines need 30+ days even on 7g; older days for 90g/Max come from the browser cache + background backfill
  const fetchDays = range === 'max' || range > 30 ? 90 : 30;
  const conn = useMemo(() => ({ apiBase, appToken }), [apiBase, appToken]);

  const load = useCallback(
    async ({ refresh = false } = {}) => {
      if (dataSource === 'demo') {
        setDataset(await loadDemo(scenario));
        setStatus({ state: 'demo', at: new Date() });
        return;
      }
      if (dataSource === 'import' && imported) {
        setDataset(imported);
        setStatus({ state: 'import', at: new Date() });
        return;
      }
      inflight.current?.abort();
      const ctrl = new AbortController();
      inflight.current = ctrl;
      setStatus((s) => ({ ...s, state: 'loading', note: '' }));
      // show the data already on this device immediately, fresh data replaces it when it arrives
      const offline = cachedDataset(conn.apiBase);
      if (offline) setDataset((prev) => prev ?? offline);
      try {
        // past days never change: ask the backend only for days missing from the browser cache
        const cache = readDaysCache(conn.apiBase);
        const today = localToday();
        let since = addDays(today, -1);
        for (let d = addDays(today, -(fetchDays - 1)); d <= addDays(today, -2); d = addDays(d, 1)) {
          if (needsFetch(cache[d], d, today)) {
            since = d;
            break;
          }
        }
        const last = readLast(conn.apiBase);
        // most recent first: the backend only fetches details for the latest activities anyway
        const known = (last?.activities ?? []).filter(hasDetails).sort((x, y) => String(y.start ?? y.date).localeCompare(String(x.start ?? x.date))).slice(0, 40).map((a) => a.id).join(',');
        const url = `/telemetry?days=${fetchDays}&since=${since}${refresh ? '&refresh=true' : ''}${known ? `&known=${known}` : ''}`;
        let ds;
        for (let attempt = 1; ; attempt++) {
          try {
            ds = await apiFetch(conn, url, { signal: ctrl.signal });
            break;
          } catch (e) {
            if (e.name === 'AbortError' || attempt >= 3 || !waking(e)) throw e;
            setStatus((st) => ({ ...st, state: 'loading', note: `backend in avvio, nuovo tentativo ${attempt + 1}/3…` }));
            await sleep(attempt * 6000, ctrl.signal);
          }
        }
        ds.activities = mergeDetails(ds.activities ?? [], last?.activities);
        if (ds.days.length && !ds.days.some((d) => 'respiration' in d)) legacyBackend.current = true;
        ds.days.forEach((d) => (cache[d.date] = { ...d, fetchedOn: today }));
        writeDaysCache(conn.apiBase, cache);
        try {
          localStorage.setItem(LAST_KEY, JSON.stringify({ base: conn.apiBase, source: ds.source, today: ds.today, generatedAt: ds.generatedAt, activities: ds.activities, profile: ds.profile, intraday: ds.intraday }));
        } catch {
          /* quota: offline fallback just won't have activities */
        }
        setDataset({ ...ds, days: daysFromCache(cache, today) });
        setStatus({ state: 'live', at: new Date() });
      } catch (e) {
        if (e.name === 'AbortError') return;
        if (e.status === 401) {
          setSettingsNotice('Il proxy ha rifiutato la chiave di accesso: inserisci l’APP_TOKEN corretto.');
          setSettingsOpen(true);
        }
        setStatus({ state: 'error', error: e.message, at: new Date() });
        // offline / backend asleep: last synced Garmin data from this device, demo only if there is none
        const fallback = offline ?? (await loadDemo(scenario));
        setDataset((prev) => (prev && prev.source !== 'demo' ? prev : fallback));
      }
    },
    [dataSource, scenario, imported, conn, fetchDays],
  );

  useEffect(() => {
    load();
  }, [load]);

  // background backfill of up to HISTORY_DAYS of daily vitals (wellness scan), 31 days per request
  useEffect(() => {
    if (dataSource !== 'garmin' || status.state !== 'live' || backfilled.current === conn.apiBase) return undefined;
    backfilled.current = conn.apiBase;
    let alive = true;
    (async () => {
      const today = localToday();
      const cache = readDaysCache(conn.apiBase);
      const missing = [];
      for (let d = addDays(today, -(HISTORY_DAYS - 1)); d <= addDays(today, -2); d = addDays(d, 1)) if (needsFetch(cache[d], d, today)) missing.push(d);
      const chunks = [];
      for (const d of missing) {
        const last = chunks.at(-1);
        if (last && addDays(last.end, 1) === d && last.n < 31) {
          last.end = d;
          last.n++;
        } else chunks.push({ start: d, end: d, n: 1 });
      }
      if (!chunks.length) return;
      setHistory({ loading: true, done: 0, total: chunks.length });
      for (const [i, c] of chunks.reverse().entries()) {
        if (!alive) return;
        try {
          const res = await apiFetch(conn, `/days?start=${c.start}&end=${c.end}`);
          res.days.forEach((d) => (cache[d.date] = { ...d, fetchedOn: today }));
          writeDaysCache(conn.apiBase, cache);
          setDataset((prev) => (prev?.source === 'garmin' ? { ...prev, days: daysFromCache(cache, today) } : prev));
          setHistory({ loading: i + 1 < chunks.length, done: i + 1, total: chunks.length });
        } catch {
          setHistory((h) => ({ ...h, loading: false, error: true }));
          return;
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [dataSource, status.state, conn]);

  // once the first screen is up, fetch the other tabs in the background (fast start, still available offline)
  useEffect(() => {
    if (!dataset) return undefined;
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 2000));
    const id = idle(() => {
      import('./tabs/RunningTab');
      import('./tabs/StrengthTab');
      import('./tabs/FoodTab');
    });
    return () => (window.cancelIdleCallback ?? clearTimeout)(id);
  }, [Boolean(dataset)]); // eslint-disable-line react-hooks/exhaustive-deps

  // pseudo-live polling
  useEffect(() => {
    if (dataSource !== 'garmin') return undefined;
    const id = setInterval(() => load(), Math.max(2, Number(settings.pollMinutes) || 10) * 60000);
    return () => clearInterval(id);
  }, [load, dataSource, settings.pollMinutes]);

  // backend capabilities (AI on server) — also used while viewing demo data
  useEffect(() => {
    let alive = true;
    apiFetch(conn, '/status').then((s) => alive && setBackendStatus(s)).catch(() => alive && setBackendStatus(null));
    return () => {
      alive = false;
    };
  }, [conn]);

  const analytics = useMemo(
    () =>
      dataset
        ? computeAnalytics(dataset, {
            rangeDays: range,
            settings: { maxHr: settings.maxHr, restHr: settings.restHr, sleepNeedH: settings.sleepNeedH, zoneSource: settings.zoneSource, age: settings.age, sex: settings.sex },
            overrides,
          })
        : null,
    [dataset, range, settings.maxHr, settings.restHr, settings.sleepNeedH, settings.zoneSource, settings.age, settings.sex, overrides],
  );

  const syncAndJudge = async () => {
    setSyncing(true);
    await load({ refresh: true });
    setSyncing(false);
    setJudgeTrigger((t) => t + 1);
  };

  const fallbackBanner = dataSource === 'garmin' && status.state === 'error';

  return (
    <div className="min-h-screen bg-void font-sans text-gray-200">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(0,240,255,0.06),transparent_55%)]" />
      <Header tab={tab} setTab={setTab} range={range} setRange={setRange} status={status} dataset={dataset} dataSource={dataSource}
        onSync={syncAndJudge} syncing={syncing} onSettings={() => { setSettingsNotice(''); setSettingsOpen(true); }} onChat={() => setChatOpen(true)}
        aiAvailable={aiAvailable(settings, backendStatus)} />

      <main className="relative mx-auto max-w-[1600px] space-y-5 px-4 py-5 md:px-6">
        {fallbackBanner && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber/40 bg-amber/10 px-4 py-2 text-xs text-amber">
            <AlertTriangle size={14} />
            <span>{status.error}</span>
            <span className="text-amber/70">{dataset?.source === 'demo' ? `· visualizzo dati demo (${SCENARIOS[dataset.scenario]?.label})` : '· visualizzo l’ultimo dato sincronizzato'}</span>
            <button type="button" className="ml-auto underline" onClick={() => load()}>Riprova</button>
          </div>
        )}
        {dataset?.source === 'demo' && dataSource === 'demo' && (
          <div className="rounded-lg border border-violet/30 bg-violet/10 px-4 py-2 text-xs text-violet">
            Modalità demo · scenario <b>{SCENARIOS[dataset.scenario]?.label}</b>: {SCENARIOS[dataset.scenario]?.desc} Cambia scenario o passa ai dati Garmin dalle impostazioni.
          </div>
        )}

        {!analytics ? (
          <div className="flex items-center justify-center gap-3 py-32 text-sm text-gray-500">
            <Loader2 className="animate-spin text-cyan" size={18} /> Sincronizzazione dati Garmin…
          </div>
        ) : (
          <AIProvider settings={settings} analytics={analytics} backendStatus={backendStatus}>
            <ErrorBoundary>
              <JudgePanel trigger={judgeTrigger} ready={['live', 'demo', 'import'].includes(status.state) || (status.state === 'error' && Boolean(dataset))} />
              {(tab === 'health' || tab === 'wellness') && <HealthTab a={analytics} history={history} />}
              <Suspense fallback={<TabLoading />}>
                {tab === 'running' && <RunningTab a={analytics} settings={settings} backendStatus={backendStatus} />}
                {tab === 'strength' && <StrengthTab a={analytics} overrides={overrides} setOverrides={setOverrides} />}
                {tab === 'food' && <FoodTab a={analytics} settings={settings} backendStatus={backendStatus} garminProfile={dataset?.profile} />}
              </Suspense>
            </ErrorBoundary>
            {chatLoaded.current && (
              <Suspense fallback={null}>
                <ChatDrawer open={chatOpen} onClose={() => setChatOpen(false)} />
              </Suspense>
            )}
          </AIProvider>
        )}
        <footer style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }} className="pt-2 text-center text-[10px] uppercase tracking-[0.2em] text-gray-700">
          Garmin Dashboard · dati via proxy non ufficiale · non è un dispositivo medico
        </footer>
      </main>

      {settingsOpen && (
        <Suspense fallback={null}>
        <SettingsModal settings={settings} dataset={dataset} notice={settingsNotice}
          onSave={updateSettings} onClose={() => setSettingsOpen(false)}
          onImport={(ds) => { setImported(ds); updateSettings({ dataSource: 'import' }); }}
          onClearCache={() => { localStorage.removeItem(DAYS_CACHE_KEY); backfilled.current = ''; load({ refresh: true }); }} />
        </Suspense>
      )}
    </div>
  );
}
