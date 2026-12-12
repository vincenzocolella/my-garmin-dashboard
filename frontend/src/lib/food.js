// Food diary: what you eat (described in words, counted by the AI), against what Garmin says you burned,
// with a target that follows the training day (no deficit around the long run).
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import { callAI, parseJson } from './ai';
import { addDays, diffDays, isNum, linreg, localToday, mean, round, sum, toDate } from './util';

export const MEALS = [
  { key: 'colazione', label: 'Colazione' },
  { key: 'pranzo', label: 'Pranzo' },
  { key: 'spuntino', label: 'Spuntini' },
  { key: 'cena', label: 'Cena' },
];
export const mealForNow = (d = new Date()) => {
  const h = d.getHours() + d.getMinutes() / 60;
  return h < 10.5 ? 'colazione' : h < 15 ? 'pranzo' : h < 18.5 ? 'spuntino' : 'cena';
};

/** ~7700 kcal ≈ 1 kg of body weight (fat tissue): used for the estimated weight change. */
export const KCAL_PER_KG = 7700;
export const GOALS = {
  lose: { label: 'Perdere peso', deficit: 350 },
  maintain: { label: 'Mantenere', deficit: 0 },
  gain: { label: 'Aumentare', deficit: -250 },
};
export const FIBER_TARGET = 30;
const DAY_NAMES = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

// --------------------------------------------------------------------- body & energy
/** Mifflin-St Jeor resting metabolic rate (kcal/day). */
export function bmrEstimate({ weightKg, heightCm, age, sex }) {
  if (!isNum(weightKg) || !isNum(heightCm) || !isNum(age)) return null;
  return Math.round(10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'F' ? -161 : 5));
}

/** Weight: last weigh-in in the diary, else the Garmin profile, else settings. */
export function bodyOf(a, food, settings = {}, profile = {}) {
  const lastWeigh = [...(food?.weights ?? [])].sort((x, y) => (x.date < y.date ? 1 : -1))[0];
  const weightKg = lastWeigh?.kg ?? profile.weightKg ?? (Number(settings.weightKg) || null);
  const heightCm = profile.heightCm ?? (Number(settings.heightCm) || null);
  const age = Number(settings.age) || profile.age || null;
  const sex = settings.sex || profile.sex || 'M';
  // resting metabolism: Garmin's own value (latest day that has it), else Mifflin-St Jeor (175 cm if height unknown)
  // Garmin accrues resting calories during the day: only complete days (before today) give the full-day value.
  // Median of the last 14 complete days, robust to a day saved while it was still in progress.
  const fullDays = (a.rowsAll ?? []).filter((r) => r.date < a.today && diffDays(a.today, r.date) <= 14 && isNum(r.bmrKcal) && r.bmrKcal > 800).map((r) => r.bmrKcal).sort((x, y) => x - y);
  const garminBmr = fullDays.length ? fullDays[Math.floor(fullDays.length / 2)] : null;
  const est = bmrEstimate({ weightKg, heightCm: heightCm ?? 175, age: age ?? 35, sex });
  return { weightKg, heightCm, age, sex, bmr: garminBmr ?? est, bmrSource: garminBmr ? 'Garmin' : isNum(est) ? 'stima' : null };
}

/**
 * Calories burned on a day. Past days: Garmin total (or resting + active). Today: burned so far and an end-of-day
 * estimate (resting for the whole day + the larger of today's active calories and your usual daily active calories).
 */
export function expenditure(a, date, body) {
  const rows = a.rowsAll;
  const row = rows.find((r) => r.date === date);
  if (date < a.today) {
    // a day saved while still in progress has partial resting calories: fall back to the full-day estimate
    const partial = isNum(row?.bmrKcal) && isNum(body.bmr) && row.bmrKcal < body.bmr * 0.85;
    const bmr = partial ? body.bmr : row?.bmrKcal ?? body.bmr;
    if (!partial && isNum(row?.totalKcal) && row.totalKcal > 0) return { total: row.totalKcal, final: true };
    if (isNum(bmr) && isNum(row?.activeKcal)) return { total: bmr + row.activeKcal, final: true, estimated: true };
    return { total: null, final: true };
  }
  const bmr = body.bmr; // today: the full-day resting value, not the part accrued so far
  const usualActive = mean(rows.filter((r) => r.date < a.today && diffDays(a.today, r.date) <= 14).map((r) => r.activeKcal));
  const now = new Date();
  const dayFrac = (now.getHours() * 60 + now.getMinutes()) / 1440;
  const soFar = isNum(row?.totalKcal) && row.totalKcal > 0 ? row.totalKcal : isNum(bmr) ? bmr * dayFrac + (row?.activeKcal ?? 0) : null;
  const projected = isNum(bmr) ? bmr + Math.max(row?.activeKcal ?? 0, usualActive ?? 0) : null;
  return { total: projected, soFar: isNum(soFar) ? Math.round(soFar) : null, final: false };
}

/** What kind of day it is for food: long run (or the day before), quality, strength, rest. */
export function dayType(a, date) {
  const acts = a.activities.filter((x) => x.date === date);
  const longDay = a.plan?.habits?.longDayName;
  const dow = DAY_NAMES[toDate(date).getUTCDay()];
  const dowNext = DAY_NAMES[toDate(addDays(date, 1)).getUTCDay()];
  const keyTodo = a.plan?.current?.sessions?.some((s) => !s.optional && s.type === 'Long Run' && s.state === 'todo');
  if (acts.some((x) => x.kind === 'run' && x.long) || (date >= a.today && keyTodo && dow === longDay)) return { key: 'long', label: 'Giorno del lungo', note: 'niente deficit, carboidrati alti: ti servono per correre e recuperare' };
  if (date >= a.today && keyTodo && dowNext === longDay) return { key: 'preLong', label: 'Vigilia del lungo', note: 'niente deficit e carboidrati alti: domani corri lungo' };
  if (acts.some((x) => x.kind === 'run' && x.hard)) return { key: 'quality', label: 'Giorno di qualità', note: 'deficit ridotto: hai chiesto molto al fisico' };
  if (acts.some((x) => x.kind === 'run')) return { key: 'run', label: 'Giorno di corsa', note: 'deficit normale, carboidrati intorno all’allenamento' };
  if (acts.some((x) => x.kind === 'strength')) return { key: 'strength', label: 'Giorno di forza', note: 'proteine alte, deficit normale' };
  return { key: 'rest', label: 'Giorno di riposo', note: 'deficit normale, meno carboidrati' };
}

const CARBS_G_KG = { long: 6, preLong: 6, quality: 5, run: 4.5, strength: 3.5, rest: 3 };

/**
 * Daily target. Calories = burned − deficit (deficit only on normal days, never below the resting metabolism).
 * Protein 1.8 g/kg when losing weight (preserves muscle, 1.6 otherwise), fat ≥ 0.8 g/kg, carbs by day type.
 */
export function targets(a, date, body, goalKey = 'lose') {
  const exp = expenditure(a, date, body);
  const type = dayType(a, date);
  const goal = GOALS[goalKey] ?? GOALS.lose;
  let deficit = goal.deficit;
  if (deficit > 0 && (type.key === 'long' || type.key === 'preLong')) deficit = 0;
  else if (deficit > 0 && type.key === 'quality') deficit = Math.round(deficit * 0.5);
  const kcal = isNum(exp.total) ? Math.max(exp.total - deficit, body.bmr ?? 0) : null;
  const kg = body.weightKg;
  return {
    kcal: isNum(kcal) ? Math.round(kcal / 10) * 10 : null,
    deficit,
    type,
    expenditure: exp,
    protein: isNum(kg) ? Math.round(kg * (goalKey === 'lose' || goalKey === 'gain' ? 1.8 : 1.6)) : null,
    fat: isNum(kg) ? Math.round(kg * 0.8) : null,
    carbs: isNum(kg) ? Math.round(kg * CARBS_G_KG[type.key]) : null,
    fiber: FIBER_TARGET,
  };
}

// --------------------------------------------------------------------- totals & analysis
const NUTRIENTS = ['kcal', 'protein', 'carbs', 'fat', 'fiber'];
export function totals(items = []) {
  return Object.fromEntries(NUTRIENTS.map((k) => [k, Math.round(sum(items.map((i) => Number(i[k]) || 0)))]));
}

/** One day: eaten, target, burned, balance and a verdict in plain words. */
export function analyzeDay(a, food, date, body, goalKey) {
  const items = food?.days?.[date]?.items ?? [];
  const eaten = totals(items);
  const t = targets(a, date, body, goalKey);
  const burned = t.expenditure.final ? t.expenditure.total : t.expenditure.soFar;
  const logged = items.length > 0;
  const overTarget = logged && isNum(t.kcal) && eaten.kcal > t.kcal + 50;
  const overBurned = logged && t.expenditure.final && isNum(t.expenditure.total) && eaten.kcal > t.expenditure.total;
  const balance = logged && isNum(t.expenditure.total) ? eaten.kcal - t.expenditure.total : null;
  let verdict = null;
  if (logged) {
    if (overBurned) verdict = { tone: 'bad', text: `Hai mangiato più di quanto hai consumato (+${eaten.kcal - t.expenditure.total} kcal).` };
    else if (overTarget) verdict = { tone: 'warn', text: `Sopra il target di ${eaten.kcal - t.kcal} kcal, ma ancora sotto quello che hai consumato.` };
    else if (isNum(balance) && balance < -900 && t.expenditure.final) verdict = { tone: 'warn', text: `Deficit molto ampio (${balance} kcal): con questi allenamenti rischi di recuperare male e perdere muscolo.` };
    else if (isNum(t.kcal)) verdict = { tone: 'good', text: t.expenditure.final ? 'Nel target.' : `Ti restano ${Math.max(0, t.kcal - eaten.kcal)} kcal per oggi.` };
  }
  return { date, items, eaten, target: t, burned, balance, logged, overTarget, overBurned, verdict, proteinOk: logged && isNum(t.protein) && eaten.protein >= t.protein * 0.9 };
}

/** Period summary over the logged days of the selected range. */
export function analyzePeriod(a, food, body, goalKey) {
  // from the first day with meals logged (no empty weeks before the diary started), within the selected range
  const firstLogged = Object.entries(food?.days ?? {}).filter(([, e]) => e?.items?.length).map(([d]) => d).sort()[0];
  const start = firstLogged && firstLogged > a.rangeStart ? firstLogged : a.rangeStart;
  const dates = [];
  for (let d = start; d <= a.today; d = addDays(d, 1)) dates.push(d);
  const days = dates.map((d) => analyzeDay(a, food, d, body, goalKey));
  const done = days.filter((d) => d.logged && d.date < a.today);
  const withBal = done.filter((d) => isNum(d.balance));
  const totalBalance = sum(withBal.map((d) => d.balance));
  const weights = [...(food?.weights ?? [])].filter((w) => w.date >= a.rangeStart).sort((x, y) => (x.date < y.date ? -1 : 1));
  const wReg = linreg(weights.map((w) => ({ x: diffDays(w.date, a.rangeStart), y: w.kg })));
  return {
    days,
    logged: done.length,
    span: dates.length - 1,
    start,
    avgEaten: round(mean(done.map((d) => d.eaten.kcal))),
    avgBurned: round(mean(withBal.map((d) => d.target.expenditure.total))),
    avgBalance: round(mean(withBal.map((d) => d.balance))),
    estKg: withBal.length ? round(totalBalance / KCAL_PER_KG, 1) : null,
    overTarget: done.filter((d) => d.overTarget).length,
    overBurned: done.filter((d) => d.overBurned).length,
    proteinOkPct: done.length ? Math.round((done.filter((d) => d.proteinOk).length / done.length) * 100) : null,
    weights,
    weightTrendWeek: wReg && weights.length >= 3 ? round(wReg.slope * 7, 2) : null,
  };
}

// --------------------------------------------------------------------- AI: words → foods
const PARSE_SYSTEM = `Sei un nutrizionista. Rispondi SOLO con JSON valido, senza testo attorno.`;
export async function parseMealText(settings, text) {
  const prompt = `Stima calorie e macronutrienti di quello che ho mangiato. Se le quantità mancano usa porzioni italiane standard e dillo nella nota. Usa valori da tabelle nutrizionali (CREA, USDA). Separa ogni alimento.
Rispondi con: {"items":[{"name":"nome breve","qty":"quantità (es. 80 g, 2 pezzi)","kcal":0,"protein":0,"carbs":0,"fat":0,"fiber":0}],"note":"assunzioni in una frase"}
Numeri in grammi (kcal per l’energia), arrotondati.

PASTO: ${text}`;
  const out = parseJson(await callAI(settings, { system: PARSE_SYSTEM, prompt, json: true }));
  const items = (out.items ?? []).map((i) => ({
    name: String(i.name ?? 'alimento').slice(0, 80),
    qty: String(i.qty ?? '').slice(0, 40),
    ...Object.fromEntries(NUTRIENTS.map((k) => [k, Math.max(0, Math.round(Number(i[k]) || 0))])),
  })).filter((i) => i.kcal > 0 || i.protein > 0);
  return { items, note: String(out.note ?? '').slice(0, 300) };
}

// --------------------------------------------------------------------- storage: device first, synced through the backend
const LOCAL_KEY = 'bio-os-food-v1';
const readLocal = () => {
  try {
    return { days: {}, favorites: [], weights: [], pending: { days: [], meta: false }, ...JSON.parse(localStorage.getItem(LOCAL_KEY) ?? '{}') };
  } catch {
    return { days: {}, favorites: [], weights: [], pending: { days: [], meta: false } };
  }
};
const writeLocal = (s) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(s));
  } catch {
    /* quota: kept in memory */
  }
};
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/**
 * Food diary state. Every change is saved on the device first and then pushed to the backend; changes that could
 * not be sent stay "pending" and are retried at the next load. `remote`: off | syncing | ok | error | unconfigured.
 */
export function useFoodDiary(conn, { enabled, storageAvailable }) {
  const [state, setState] = useState(readLocal);
  const [remote, setRemote] = useState({ status: 'off', error: '' });
  const ref = useRef(state);

  // every change: computed now from the latest state, saved on the device, then rendered
  const commit = useCallback((updater) => {
    const next = updater(ref.current);
    ref.current = next;
    writeLocal(next);
    setState(next);
    return next;
  }, []);

  const pushDay = useCallback(async (date) => {
    const entry = ref.current.days[date] ?? { items: [], updatedAt: new Date().toISOString() };
    await apiFetch(conn, '/food/day', { method: 'POST', body: { date, entry } });
    commit((s) => ({ ...s, pending: { ...s.pending, days: s.pending.days.filter((d) => d !== date) } }));
  }, [conn, commit]);
  const pushMeta = useCallback(async () => {
    await apiFetch(conn, '/food/meta', { method: 'POST', body: { favorites: ref.current.favorites, weights: ref.current.weights } });
    commit((s) => ({ ...s, pending: { ...s.pending, meta: false } }));
  }, [conn, commit]);

  // sync: push what is pending, then take the server's copy for everything else
  const sync = useCallback(async () => {
    if (!enabled) return;
    if (!storageAvailable) {
      setRemote({ status: 'unconfigured', error: '' });
      return;
    }
    setRemote({ status: 'syncing', error: '' });
    try {
      for (const d of [...ref.current.pending.days]) await pushDay(d);
      if (ref.current.pending.meta) await pushMeta();
      const today = localToday();
      const res = await apiFetch(conn, `/food?start=${addDays(today, -365)}&end=${today}`);
      commit((s) => ({
        ...s,
        days: { ...s.days, ...Object.fromEntries(Object.entries(res.days ?? {}).filter(([d]) => !s.pending.days.includes(d))) },
        favorites: s.pending.meta ? s.favorites : res.favorites ?? s.favorites,
        weights: s.pending.meta ? s.weights : res.weights ?? s.weights,
      }));
      setRemote({ status: 'ok', error: '', at: new Date() });
    } catch (e) {
      setRemote({ status: e.status === 503 ? 'unconfigured' : 'error', error: e.message });
    }
  }, [enabled, storageAvailable, conn, commit, pushDay, pushMeta]);

  useEffect(() => {
    sync();
  }, [sync]);

  const saveDay = useCallback((date, updater) => {
    commit((s) => {
      const prev = s.days[date] ?? { items: [] };
      const entry = { ...prev, items: updater(prev.items ?? []), updatedAt: new Date().toISOString() };
      return { ...s, days: { ...s.days, [date]: entry }, pending: { ...s.pending, days: [...new Set([...s.pending.days, date])] } };
    });
    if (enabled && storageAvailable) pushDay(date).then(() => setRemote((r) => ({ ...r, status: 'ok', error: '', at: new Date() }))).catch((e) => setRemote({ status: 'error', error: e.message }));
  }, [commit, enabled, storageAvailable, pushDay]);
  const saveMeta = useCallback((patch) => {
    commit((s) => ({ ...s, ...patch(s), pending: { ...s.pending, meta: true } }));
    if (enabled && storageAvailable) pushMeta().then(() => setRemote((r) => ({ ...r, status: 'ok', error: '', at: new Date() }))).catch((e) => setRemote({ status: 'error', error: e.message }));
  }, [commit, enabled, storageAvailable, pushMeta]);

  const api = {
    addItems: (date, meal, items, source) => saveDay(date, (list) => [...list, ...items.map((i) => ({ ...i, id: uid(), meal, source, at: new Date().toISOString() }))]),
    updateItem: (date, id, patch) => saveDay(date, (list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i))),
    removeItem: (date, id) => saveDay(date, (list) => list.filter((i) => i.id !== id)),
    saveFavorite: (name, items) => saveMeta((s) => ({ favorites: [...s.favorites.filter((f) => f.name !== name), { id: uid(), name, items: items.map(({ id, meal, at, source, ...rest }) => rest) }] })),
    removeFavorite: (id) => saveMeta((s) => ({ favorites: s.favorites.filter((f) => f.id !== id) })),
    addWeight: (date, kg) => saveMeta((s) => ({ weights: [...s.weights.filter((w) => w.date !== date), { date, kg }].sort((x, y) => (x.date < y.date ? -1 : 1)) })),
    sync,
  };
  return { food: state, remote, ...api };
}

// --------------------------------------------------------------------- heuristic nutritionist
/** Plain-language feedback on the day and the period (shown before / instead of the AI). */
export function nutritionText(day, period, body) {
  const t = day.target;
  const e = day.eaten;
  const lines = [];
  if (!day.logged) {
    lines.push(`Nessun pasto registrato per questo giorno. Target: ${isNum(t.kcal) ? `${t.kcal} kcal` : 'non disponibile'} (${t.type.label.toLowerCase()}: ${t.type.note}).`);
  } else {
    if (day.verdict) lines.push(day.verdict.text);
    if (isNum(t.protein) && e.protein < t.protein * 0.9) lines.push(`• Proteine basse (${e.protein} g su ${t.protein}): in deficit sono loro a proteggere i muscoli. Aggiungine a ogni pasto: yogurt greco, uova, legumi, pesce, carne bianca.`);
    else if (isNum(t.protein)) lines.push('• Proteine a posto: è la cosa più importante mentre si dimagrisce allenandosi.');
    if (['long', 'preLong'].includes(t.type.key) && isNum(t.carbs) && e.carbs < t.carbs * 0.8) lines.push(`• Pochi carboidrati per un giorno così (${e.carbs} g su ~${t.carbs}): il lungo li consuma tutti, ricaricali con pasta, riso, pane, patate.`);
    else if (t.type.key === 'rest' && isNum(t.carbs) && e.carbs > t.carbs * 1.4) lines.push('• Molti carboidrati per un giorno di riposo: spostane una parte nei giorni di corsa.');
    if (e.fiber < 20) lines.push(`• Poche fibre (${e.fiber} g): verdura, frutta, legumi e cereali integrali saziano e aiutano a reggere il deficit.`);
    if (isNum(t.fat) && e.fat < t.fat * 0.7 && t.expenditure.final) lines.push('• Grassi troppo bassi: servono a ormoni e vitamine, un filo d’olio e frutta secca bastano.');
  }
  lines.push('', 'PERIODO');
  if (period.logged < 3) lines.push('• Registra almeno qualche giorno di fila per vedere le tendenze.');
  else {
    lines.push(`• ${period.logged} giorni registrati: in media ${period.avgEaten} kcal mangiate contro ${period.avgBurned} consumate (${period.avgBalance > 0 ? '+' : ''}${period.avgBalance} al giorno).`);
    if (period.avgBalance > 0) lines.push('• In questo periodo non sei in deficit: per dimagrire basta togliere poco, partendo da snack e bevande.');
    else if (period.avgBalance < -800) lines.push('• Deficit medio troppo ampio per chi si allena: rischi stanchezza, malanni e perdita di muscolo. Meglio 300-500 kcal.');
    else if (isNum(period.estKg)) lines.push(`• Il bilancio vale circa ${period.estKg} kg nel periodo: un ritmo sostenibile.`);
    if (isNum(period.weightTrendWeek)) lines.push(`• La bilancia dice ${period.weightTrendWeek > 0 ? '+' : ''}${period.weightTrendWeek} kg a settimana${period.weightTrendWeek < -0.7 ? ': troppo veloce, rallenta' : ''}.`);
    if (isNum(period.proteinOkPct) && period.proteinOkPct < 60) lines.push(`• Proteine sufficienti solo nel ${period.proteinOkPct}% dei giorni: è il primo punto da sistemare.`);
  }
  if (!isNum(body.weightKg)) lines.push('', 'Inserisci il tuo peso per avere target di proteine e carboidrati personalizzati.');
  return lines.join('\n');
}
