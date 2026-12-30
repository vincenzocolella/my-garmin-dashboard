// Sub-2:00 half-marathon plan: auto-matching of Garmin runs to planned sessions,
// block analysis from laps, A/B/C checkpoints and weekly recommendations.
import { GATES, PLAN_START, RACE_DATE, RACE_GOALS, TRAINING_PLAN } from './planData';
import { flatDistance, heatPenalty, hrHeatOffset } from './conditions';
import { addDays, diffDays, isNum, mean, round, toDate } from './util';

export { PLAN_START, RACE_DATE };

export const RULES = [
  { title: '1 uscita chiave a settimana', text: 'Il lungo. La seconda uscita, una qualità breve, è facoltativa e capita a settimane alterne: circa 6 uscite al mese. Saltarla non compromette il piano.' },
  { title: 'Obiettivi A 1:50 · B 1:54 · C 1:59', text: 'Si parte dalla C: i blocchi a ritmo gara, la soglia e le ripetute usano i ritmi dell’obiettivo attuale. Ai controlli delle settimane 7, 15 e 18, con la FC media degli ultimi km del blocco: ≤ 173 sali di un livello, 174–180 resti, ≥ 181 scendi. La fascia neutra di 7 bpm assorbe l’errore del sensore al polso e lo sforzo percepito non conta. Il test 10 km della settimana 13 fissa l’obiettivo direttamente.' },
  { title: 'Se salti un’uscita chiave', text: 'Puoi recuperarla fino al mercoledì successivo, altrimenti ripeti la settimana. Se ne salti due di fila, scendi di un obiettivo.' },
  { title: 'Il lavoro che conta è dentro i lunghi', text: 'Blocchi a ritmo gara da 4 → 6 → 8 → 10 → 12 km: allenano la resistenza che ti è mancata nella mezza (calo ai km 17–20).' },
  { title: 'Pesi', text: 'Li gestisci tu. Unico vincolo di calendario: niente gambe pesanti nelle 48 ore prima delle uscite chiave.' },
  { title: 'Gel', text: 'Ai minuti 30, 60 e 90 già dai lunghi della settimana 6, sempre lo stesso prodotto della gara.' },
  { title: 'Freddo o ghiaccio', text: 'Sposta l’uscita di un giorno o usa il tapis roulant. Con il freddo il sensore ottico peggiora: fidati della sensazione.' },
  { title: 'Dolore', text: 'Oltre 3/10 o che cambia l’appoggio: salta la corsa. Se dura 7 giorni, vai da un fisioterapista.' },
  { title: 'FC a riposo', text: 'Se resta +5 bpm sopra la tua baseline per 3 giorni, alleggerisci.' },
  { title: 'Cadenza', text: 'Oggi corri a circa 157 passi al minuto: nei blocchi e negli allunghi prova passi più corti e rapidi (165+), costa meno alle gambe nei km finali.' },
];

const RACE_TIPS = [
  'Km 1–5 a {RP+5}/km. Mai più veloce: la FC salirà subito per l’adrenalina, ignorala.',
  'Km 6–16 a {RP}/km, sforzo 6–7 su 10. FC di controllo ≤ 178: se tocchi 180 prima del km 10 hai già pagato troppo.',
  'Km 17–21,1: tieni il ritmo. Se le gambe rispondono accelera dal km 19, volata solo nell’ultimo km.',
  'Nessun km sotto {RP-5} prima del km 16. Gel ai minuti 30, 60 e 90.',
];
/** Race strategy at the pace of the given goal. */
export const raceTips = (goal) => RACE_TIPS.map((t) => resolveText(t, goal));

export const BASELINES = [
  { date: '2026-10-25', label: 'Mezza di partenza', km: 21.1, time: 2 * 3600 + 12 * 60 + 2, hr: 177, note: 'Calo ai km 17–20 (+17 s/km a FC invariata), gel solo a ~km 7 e ~km 15.' },
  { date: '2026-11-01', label: '10 km a tutta', km: 10.01, time: 53 * 60 + 27, hr: 174, note: 'Split negativo 27:27 / 26:00: equivale a una mezza in 1:58:27 (VDOT ≈ 37).' },
];

const paceSec = (s) => {
  const m = String(s ?? '').match(/(\d+):(\d\d)/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

// --------------------------------------------------------------------- goals and goal-dependent paces
const GOALS = Object.fromEntries(RACE_GOALS.map((g) => [g.label[0], g]));
/** Levels from the easiest: the plan starts at C, checkpoints move one level up or down. */
export const LEVELS = ['C', 'B', 'A'];
export const START_GOAL = 'C';
export const goalPace = (g) => (GOALS[g] ?? GOALS[START_GOAL]).garmin;
export const goalTime = (g) => (GOALS[g] ?? GOALS[START_GOAL]).time;
const stepGoal = (g, d) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, LEVELS.indexOf(g) + d))];

/**
 * Paces (s/km, as read on the Garmin) for a goal. RP = race pace; T = threshold, 8 s faster (5:28 at C, the pace
 * you already hold at HR 172-180); I = 800-1000 m repeats, 38 s faster; K10 = equivalent 10 km (week-13 test).
 */
export function pacesFor(goal) {
  const g = GOALS[goal] ?? GOALS[START_GOAL];
  const rp = paceSec(g.garmin);
  return { goal, RP: rp, T: rp - 8, I: rp - 38, K10: paceSec(g.tenK), GOAL: g.time };
}
/** Replace {RP}, {T+2}, {I-3}, {K10}, {GOAL} in the plan text with the paces of `goal`. */
export function resolveText(text, goal) {
  if (typeof text !== 'string') return text;
  const p = pacesFor(goal);
  return text.replace(/\{(RP|T|I|K10)([+-]\d+)?\}/g, (_, k, d) => mmss(p[k] + Number(d ?? 0))).replace(/\{GOAL\}/g, p.GOAL);
}
const resolveSession = (s, goal) => ({
  ...s,
  title: resolveText(s.title, goal), desc: resolveText(s.desc, goal), pace: resolveText(s.pace, goal), hr: resolveText(s.hr, goal), why: resolveText(s.why, goal),
  zones: s.zones?.map((z) => ({ ...z, what: resolveText(z.what, goal) })),
  goal,
});

const RAW_WEEKS = TRAINING_PLAN.flatMap((p) =>
  p.weeks.map((w) => ({ ...w, phase: p.phase, phaseTitle: p.phaseTitle, start: addDays(PLAN_START, (w.week - 1) * 7), end: addDays(PLAN_START, (w.week - 1) * 7 + 6) })),
);
export const planWeeksFor = (goal) => RAW_WEEKS.map((w) => ({ ...w, runs: w.runs.map((s) => resolveSession(s, goal)) }));
/** The plan at the starting goal (used by the demo generator). */
export const PLAN_WEEKS = planWeeksFor(START_GOAL);

// --------------------------------------------------------------------- parsing the plan text
export function parseBlock(session) {
  const d = session.desc;
  const reps = d.match(/(\d+)\s*×\s*(\d+(?:,\d+)?)\s*km a (\d:\d\d)/);
  if (reps) return { km: Number(reps[1]) * parseFloat(reps[2].replace(',', '.')), pace: paceSec(reps[3]), reps: Number(reps[1]) };
  const blocks = [...d.matchAll(/(\d+(?:,\d+)?)\s*km a (\d:\d\d)\/km/g)];
  if (blocks.length) {
    const m = blocks.at(-1);
    return { km: parseFloat(m[1].replace(',', '.')), pace: paceSec(m[2]) };
  }
  if (/10 km al massimo/.test(d)) return { km: 10, pace: null, test: true };
  const mReps = d.match(/(\d+)\s*×\s*(\d+)\s*m a (\d:\d\d)/);
  if (mReps) return { km: (Number(mReps[1]) * Number(mReps[2])) / 1000, pace: paceSec(mReps[3]), reps: Number(mReps[1]), approx: Number(mReps[2]) < 1000 };
  // time-based blocks: "2 × 8 min a 5:28/km", "20 min a 5:28/km" -> equivalent distance at the target pace
  const minReps = d.match(/(\d+)\s*×\s*(\d+)\s*min a (\d:\d\d)/);
  if (minReps) {
    const pace = paceSec(minReps[3]);
    return { km: Math.round(((Number(minReps[1]) * Number(minReps[2]) * 60) / pace) * 10) / 10, pace, reps: Number(minReps[1]), minutes: Number(minReps[1]) * Number(minReps[2]), short: Number(minReps[2]) < 3 };
  }
  const minBlock = d.match(/(\d+)\s*min a (\d:\d\d)/);
  if (minBlock) {
    const pace = paceSec(minBlock[2]);
    return { km: Math.round(((Number(minBlock[1]) * 60) / pace) * 10) / 10, pace, minutes: Number(minBlock[1]) };
  }
  return null;
}
const hrCap = (session) => {
  const caps = [...String(session.hr ?? '').matchAll(/≤\s*(\d{3})/g)];
  return caps.length ? Number(caps.at(-1)[1]) : null;
};
const easyRange = (session) => {
  const m = String(session.pace ?? '').match(/(\d:\d\d)\s*[–-]\s*(\d:\d\d)/);
  return m ? [paceSec(m[1]), paceSec(m[2])] : null;
};

// --------------------------------------------------------------------- laps
/** Fastest block of `km` from laps [[m, s, bpm]]: contiguous for continuous blocks, best laps for repeats. */
export function findBlock(laps, km, { contiguous = true, lastKm = 2 } = {}) {
  const L = (laps ?? []).filter((l) => l[0] > 150 && l[1] > 0);
  if (!L.length) return null;
  const target = km * 1000 * 0.96;
  let best = null;
  if (contiguous) {
    for (let i = 0; i < L.length; i++) {
      let dist = 0;
      let time = 0;
      for (let j = i; j < L.length; j++) {
        dist += L[j][0];
        time += L[j][1];
        if (dist >= target) {
          const pace = (time / dist) * 1000;
          if (!best || pace < best.pace) best = { idx: Array.from({ length: j - i + 1 }, (_, k) => i + k), pace, time, dist };
          break;
        }
      }
    }
  } else {
    const order = L.map((l, i) => ({ i, pace: l[1] / l[0] })).sort((a, b) => a.pace - b.pace);
    let dist = 0;
    let time = 0;
    const idx = [];
    for (const o of order) {
      idx.push(o.i);
      dist += L[o.i][0];
      time += L[o.i][1];
      if (dist >= target) break;
    }
    if (dist >= target) best = { idx: idx.sort((a, b) => a - b), pace: (time / dist) * 1000, time, dist };
  }
  if (!best) return null;
  const hrOf = (ids) => {
    const w = ids.filter((k) => isNum(L[k][2]));
    const t = w.reduce((s, k) => s + L[k][1], 0);
    return t ? w.reduce((s, k) => s + L[k][2] * L[k][1], 0) / t : null;
  };
  const tail = [];
  let d = 0;
  for (let k = best.idx.length - 1; k >= 0 && d < lastKm * 1000 * 0.96; k--) {
    tail.push(best.idx[k]);
    d += L[best.idx[k]][0];
  }
  const flat = best.idx.reduce((t, k) => t + flatDistance(L[k][0], L[k][3], L[k][4]), 0);
  return { ...best, km: round(best.dist / 1000, 2), hrAvg: round(hrOf(best.idx)), hrLast: round(hrOf(tail)), lastKm, gradePace: (best.time / flat) * 1000 };
}

// --------------------------------------------------------------------- workout structure
/** Repeats written in the session text: "3 × 8 min a … (recupero 2 min …)", "8 × 1 min … con 1 min facile". */
export function parseReps(session) {
  const d = String(session.desc ?? '');
  const m = d.match(/(\d+)\s*×\s*(\d+(?:,\d+)?)\s*(min|km|m)\b/);
  if (!m) return null;
  const rec = d.match(/(?:recupero|con)\s+(\d+(?:,\d+)?)\s*(min|s)\b/);
  const recSec = rec ? parseFloat(rec[1].replace(',', '.')) * (rec[2] === 'min' ? 60 : 1) : null;
  return { n: Number(m[1]), recSec };
}
const AUTO_LAP = (l) => Math.abs(l[0] - 1000) <= 10;
// a step of a structured Garmin workout ends on the second: a lap that is not an auto-lap and lasts a round 15 s
const isTimedStep = (l) => !AUTO_LAP(l) && l[1] >= 30 && Math.abs(l[1] - 15 * Math.round(l[1] / 15)) <= 0.6;
/**
 * Does a run recorded with a structured workout follow the session's repeats? Its recovery laps last exactly the
 * written recovery. 1 = yes, −1 = the run has timed steps but not these, 0 = can't tell (auto-laps only, no repeats).
 */
export function structureFit(session, laps) {
  const reps = parseReps(session);
  if (!reps?.recSec || !laps?.length) return 0;
  const timed = laps.filter(isTimedStep);
  if (timed.length < 2) return 0;
  const recoveries = timed.filter((l) => Math.abs(l[1] - reps.recSec) <= 2).length;
  if (recoveries >= Math.max(1, Math.ceil((reps.n - 1) / 2))) return 1;
  return recoveries === 0 ? -1 : 0;
}

// --------------------------------------------------------------------- matching
const isLong = (a) => a.distance >= 11000 || a.duration >= 70 * 60;
// Garmin's training-effect labels for intensity work; short repeats (fartlek) hide inside 1 km laps, so
// the label and the anaerobic training effect recognise them better than the laps
const QUALITY_LABELS = ['TEMPO', 'LACTATE_THRESHOLD', 'VO2MAX', 'ANAEROBIC_CAPACITY', 'SPEED'];
const isQuality = (a) => a.hard || (a.highPct ?? 0) >= 12 || (a.anaerobicTE ?? 0) >= 1.5 || QUALITY_LABELS.includes(String(a.teLabel ?? '').toUpperCase());
/** Same kind of run as the session (required to count a run for another week's session). */
const sameKind = (session, a) => ({ 'Long Run': isLong(a), Tempo: isQuality(a), Speed: isQuality(a), Race: a.distance >= 19000, Easy: !isQuality(a) }[session.type] ?? false);

/** 0..1 similarity between a planned session and an actual Garmin run. */
export function matchScore(session, a) {
  const km = a.distance / 1000;
  const ratio = km / session.targetKm;
  if (ratio < 0.55 || ratio > 1.6) return 0;
  // shorter than planned costs more than longer: 10 km for an 8 km session still completes it
  const dist = ratio < 1 ? 1 - Math.min(1, (1 - ratio) / 0.45) : 1 - Math.min(1, (ratio - 1) / 0.8);
  const type = {
    'Long Run': isLong(a) ? 1 : 0.35,
    Tempo: isQuality(a) ? 1 : 0.45,
    Speed: isQuality(a) ? 1 : 0.45,
    Race: km >= 19 ? 1 : 0,
    Easy: isQuality(a) ? 0.6 : 1,
  }[session.type] ?? 0.5;
  // a structured workout whose recoveries match the session's says more than distance and intensity
  const fit = structureFit(session, a.laps);
  return round(Math.min(1, Math.max(0, 0.6 * dist + 0.4 * type + 0.15 * fit)), 2);
}

function compliance(session, a, block) {
  const notes = [];
  const out = { km: round(a.distance / 1000, 2), kmPct: round((a.distance / 1000 / session.targetKm) * 100), pace: a.pace, avgHr: a.avgHr, rpe: a.rpe, notes };
  const cap = hrCap(session);
  if (block?.short) {
    notes.push({ tone: 'info', text: 'ripetute brevi: con i lap da 1 km non si possono misurare, guida il ritmo' });
  } else if (block && a.laps?.length) {
    const b = findBlock(a.laps, block.km, { contiguous: !block.reps, lastKm: block.km >= 10 ? 3 : 2 });
    if (b) {
      out.block = { ...b, targetPace: block.pace, hrCap: cap };
      if (block.approx) notes.push({ tone: 'info', text: `ripetute da meno di 1 km: stima dai lap più veloci` });
      if (isNum(block.pace)) {
        out.block.paceDelta = round(b.pace - block.pace);
        if (b.pace - block.pace > 8) notes.push({ tone: 'warn', text: `blocco da ${block.km} km a ${fmtP(b.pace)}/km, ${round(b.pace - block.pace)} s/km più lento del target ${fmtP(block.pace)}` });
        else if (block.pace - b.pace > 10) notes.push({ tone: 'warn', text: `blocco a ${fmtP(b.pace)}/km: ${round(block.pace - b.pace)} s/km più veloce del target, sprechi energie` });
        else notes.push({ tone: 'good', text: `blocco da ${b.km} km a ${fmtP(b.pace)}/km (target ${fmtP(block.pace)}) ✓` });
      }
      if (cap && isNum(b.hrLast)) notes.push(b.hrLast > cap + HR_MARGIN ? { tone: 'warn', text: `FC ultimi ${b.lastKm} km ${b.hrLast} bpm, sopra il controllo ${cap}` } : { tone: 'good', text: `FC ultimi ${b.lastKm} km ${b.hrLast} bpm (≤ ${cap}) ✓` });
    } else notes.push({ tone: 'info', text: `blocco da ${block.km} km non trovato nei lap` });
  } else if (block) {
    notes.push({ tone: 'info', text: 'lap non disponibili: valutazione del blocco impossibile' });
  } else if (session.type === 'Easy' || session.type === 'Long Run') {
    const range = easyRange(session);
    if (range && isNum(a.pace)) {
      if (a.pace < range[0] - 10) notes.push({ tone: 'warn', text: `passo medio ${fmtP(a.pace)}/km: troppo veloce per un’uscita facile (${session.pace})` });
      else notes.push({ tone: 'good', text: `passo medio ${fmtP(a.pace)}/km nel range facile ✓` });
    }
    if (cap && isNum(a.avgHr) && a.avgHr > cap + HR_MARGIN) notes.push({ tone: 'warn', text: `FC media ${a.avgHr} sopra il tetto ${cap}` });
  }
  if (out.kmPct < 85) notes.push({ tone: 'warn', text: `distanza ${out.km} km su ${session.targetKm} (${out.kmPct}%)` });
  return out;
}

const fmtP = (sec) => (isNum(sec) ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}` : '—');

/** A missed key session can still be recovered in the first days of the following week (Mon–Wed). */
export const RECOVERY_DAYS = 3;
/**
 * A session can also be done early: a run of the previous week that neither that week nor the late recovery
 * used can count for this week's session, if it is the same kind of run and similar enough.
 */
export const EARLY_DAYS = 7;

/**
 * Weeks in order: each uses the paces of the goal valid at that time; checkpoints move the goal one level
 * (the 10 km test sets it directly) and two missed key sessions in a row move it one level down.
 * Returns { weeks, gates, goal, history }.
 */
export function matchPlan(activities, today) {
  const runs = activities.filter((a) => a.kind === 'run' && a.date >= PLAN_START);
  const used = new Set();
  let goal = START_GOAL;
  let missedRow = 0;
  const weeks = [];
  const gates = [];
  const history = [];
  for (const [wi, raw] of RAW_WEEKS.entries()) {
    const w = { ...raw, runs: raw.runs.map((s) => resolveSession(s, goal)) };
    // a structured workout that follows one of next week's sessions (and none of this week's) is left to next week
    const nextRuns = (RAW_WEEKS[wi + 1]?.runs ?? []).map((s) => resolveSession(s, goal));
    const forNextWeek = (s, a) => structureFit(s, a.laps) !== 1 && nextRuns.some((ns) => sameKind(ns, a) && structureFit(ns, a.laps) === 1);
    const weekState = w.end < today ? 'past' : w.start <= today ? 'current' : 'future';
    const weekRuns = runs.filter((a) => a.date >= w.start && a.date <= w.end);
    // runs done early: runs of the previous week it did not use (that week was processed first)
    const earlyRuns = runs.filter((a) => a.date >= addDays(w.start, -EARLY_DAYS) && a.date < w.start && !used.has(a.id));
    const pairs = [];
    w.runs.forEach((s, si) => [...weekRuns, ...earlyRuns].forEach((a) => {
      const early = a.date < w.start;
      if (!early && forNextWeek(s, a)) return;
      const score = matchScore(s, a);
      // key session wins ties; a run inside the week wins over one done early
      if (early ? score >= 0.6 && sameKind(s, a) : score >= 0.5) pairs.push({ si, a, early, score: score + (s.optional ? 0 : 0.01) - (early ? 0.02 : 0) });
    }));
    pairs.sort((x, y) => y.score - x.score);
    const assigned = {};
    for (const p of pairs) {
      if (assigned[p.si] || used.has(p.a.id)) continue;
      assigned[p.si] = p;
      used.add(p.a.id);
    }
    // late recovery: key sessions still open take a similar run from the next RECOVERY_DAYS days
    const recoverUntil = addDays(w.end, RECOVERY_DAYS);
    if (weekState === 'past') {
      const lateRuns = runs.filter((a) => a.date > w.end && a.date <= recoverUntil && !used.has(a.id));
      w.runs.forEach((s, si) => {
        if (s.optional || assigned[si]) return;
        const best = lateRuns.filter((a) => !used.has(a.id)).map((a) => ({ si, a, score: matchScore(s, a), late: true })).filter((p) => p.score >= 0.6).sort((x, y) => y.score - x.score)[0];
        if (best) {
          assigned[si] = best;
          used.add(best.a.id);
        }
      });
    }
    const sessions = w.runs.map((s, si) => {
      const m = assigned[si];
      const block = parseBlock(s);
      const state = m
        ? m.score >= 0.75 && m.a.distance / 1000 >= s.targetKm * 0.85 ? 'done' : 'partial'
        : weekState === 'past' ? (s.optional ? 'skipped' : 'missed') : weekState === 'current' ? 'todo' : 'future';
      const recoverable = state === 'missed' && today <= recoverUntil;
      return { ...s, block, state, recoverable, recoverUntil, match: m ? { run: m.a, score: round(m.score, 2), late: Boolean(m.late), early: Boolean(m.early) } : null, compliance: m ? compliance(s, m.a, block) : null };
    });
    const week = { ...w, goal, weekState, sessions, weekRuns };
    weeks.push(week);

    // checkpoints of this week
    GATE_DEFS.forEach((def, i) => {
      const s = sessions.find((x) => x.id === def.runId);
      if (!s) return;
      const g = evaluateGate(def, GATES[i], s, week, goal);
      gates.push(g);
      if (g.newGoal && g.newGoal !== goal) history.push({ week: w.week, from: goal, to: g.newGoal, why: `controllo ${g.when}` });
      if (g.newGoal) goal = g.newGoal;
    });
    // two mandatory sessions missed in a row (across weeks; holiday weeks have none): one level down
    if (weekState === 'past') {
      for (const key of sessions.filter((x) => !x.optional && !x.recoverable)) {
        missedRow = key.state === 'missed' ? missedRow + 1 : 0;
        if (missedRow === 2) {
          const down = stepGoal(goal, -1);
          if (down !== goal) history.push({ week: w.week, from: goal, to: down, why: '2 uscite obbligatorie saltate di fila' });
          goal = down;
          missedRow = 0;
        }
      }
    }
  }
  // extra runs at the end: a run done early for the next week is not "extra" in its own week
  weeks.forEach((w) => {
    w.extra = w.weekRuns.filter((a) => !used.has(a.id));
    delete w.weekRuns;
  });
  return { weeks, gates, goal, history };
}

// --------------------------------------------------------------------- checkpoints
const GATE_DEFS = [
  { runId: 'w7r1', kind: 'hr', blockKm: 6, lastKm: 2 }, // week 7 (14-20 Dec): before the holidays
  { runId: 'w11r2', kind: 'hr', blockKm: 6, lastKm: 2 }, // week 11 (11-17 Jan): before the holiday in Mexico
  { runId: 'w17r2', kind: 'time10k' }, // week 17 (22-28 Feb): after the return
  { runId: 'w19r2', kind: 'hr', blockKm: 10, lastKm: 3 },
];
/**
 * Checkpoint rule: HR of the last km of the block, run at the goal pace. The neutral band is 7 bpm wide because an
 * optical wrist sensor is off by a few beats: one beat must not change the plan. RPE is never used (self-reported).
 */
export const GATE_RULES = { hrUp: 173, hrDown: 181 };
const HR_MARGIN = 4; // HR caps in the session notes: only flag clear excesses
const TEST_A = 49 * 60 + 30;
const TEST_B = 51 * 60 + 30;

/** HR checkpoints: block at the current goal's pace → up / stay / down one level. 10 km test: sets the goal directly. */
function evaluateGate(def, info, s, week, goal) {
  const base = { ...info, week: week.week, runId: def.runId, state: s.state, goalBefore: goal, grade: null, newGoal: null, detail: null };
  const run = s.match?.run;
  if (!run) return { ...base, detail: week.weekState === 'past' ? `Controllo non eseguito: l’obiettivo resta ${goal}` : 'In programma' };
  if (def.kind === 'time10k') {
    const b = findBlock(run.laps, 10, { lastKm: 2 });
    if (!b) return { ...base, detail: 'Servono i lap da 1 km per misurare i 10 km' };
    const t = (b.time / b.dist) * 10000;
    const grade = t <= TEST_A ? 'A' : t <= TEST_B ? 'B' : 'C';
    return { ...base, grade, newGoal: grade, value: t, detail: `10 km in ${mmss(t)} → obiettivo ${grade}` };
  }
  const target = pacesFor(goal).RP;
  const b = findBlock(run.laps, def.blockKm, { lastKm: def.lastKm });
  if (!b || !isNum(b.hrLast)) return { ...base, detail: 'Lap o FC non disponibili per valutare il blocco' };
  const R = GATE_RULES;
  // conditions: the block's pace on flat ground and in mild temperature, HR minus the heat effect
  const tempC = run.weather?.tempC;
  const pace = b.gradePace / (1 + heatPenalty(tempC));
  const hr = b.hrLast - hrHeatOffset(tempC);
  const adjusted = Math.abs(pace - b.pace) >= 2 || hr !== b.hrLast;
  const onPace = pace <= target + 5; // a block slower than the goal pace cannot promote
  const dir = hr >= R.hrDown ? -1 : hr <= R.hrUp && onPace ? 1 : 0;
  const newGoal = stepGoal(goal, dir);
  return {
    ...base, grade: newGoal, newGoal,
    detail: `Blocco ${b.km} km a ${mmss(b.pace)}/km${adjusted ? ` (${mmss(pace)} in piano e a temperatura mite${isNum(tempC) ? `, ${round(tempC)} °C` : ''})` : ''} · ritmo obiettivo ${goal}: ${mmss(target)} · FC ultimi ${def.lastKm} km ${b.hrLast}${hr !== b.hrLast ? ` (${hr} al netto del caldo)` : ''} → ${dir > 0 ? 'sali a' : dir < 0 ? 'scendi a' : 'resti su'} ${newGoal}${dir === 0 && !onPace && hr <= R.hrUp ? ' (blocco più lento del ritmo obiettivo)' : ''}`,
  };
}

// --------------------------------------------------------------------- weekly status & recommendations
const DAY_NAMES = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
const dow = (iso) => toDate(iso).getUTCDay();

export function planStatus(a) {
  const today = a.today;
  const { weeks, gates, goal, history } = matchPlan(a.activities, today);
  const current = weeks.find((w) => w.weekState === 'current') ?? (today < PLAN_START ? weeks[0] : weeks.at(-1));
  const past = weeks.filter((w) => w.weekState === 'past');
  const key = past.flatMap((w) => w.sessions.filter((s) => !s.optional));
  let consecutiveMissed = 0;
  for (const s of [...key].reverse()) {
    if (s.recoverable) continue; // still recoverable this week: not missed yet
    if (s.state !== 'missed') break;
    consecutiveMissed++;
  }
  // last week's key session, while it can still be recovered (or was just recovered)
  const prevWeek = weeks.find((w) => w.week === current.week - 1);
  const recovery = prevWeek?.sessions.find((s) => !s.optional && (s.recoverable || (s.match?.late && today <= s.recoverUntil))) ?? null;
  // next week's sessions already done early (e.g. a checkpoint run a couple of days before its week)
  const nextWeek = weeks.find((w) => w.week === current.week + 1);
  const early = nextWeek ? nextWeek.sessions.filter((s) => s.match?.early).map((s) => ({ ...s, week: nextWeek.week })) : [];

  // habits from the last 8 weeks of Garmin data
  const recent = a.activities.filter((x) => diffDays(today, x.date) < 56);
  const mode = (xs) => {
    const c = {};
    xs.forEach((x) => (c[x] = (c[x] ?? 0) + 1));
    return Object.entries(c).sort((p, q) => q[1] - p[1])[0]?.[0];
  };
  const longDay = Number(mode(recent.filter((x) => x.kind === 'run' && isLong(x)).map((x) => dow(x.date))) ?? 0);
  const legDays = [...new Set(recent.filter((x) => x.kind === 'strength' && ['Lower', 'Full Body'].includes(x.strength?.focus)).map((x) => dow(x.date)))];
  const legClash = legDays.filter((d) => [1, 2].includes((longDay - d + 7) % 7));

  // rule: resting HR +5 for 3 days
  const rhrBase = a.readiness.rhrBase?.mean;
  const last3 = a.hrvRhr.slice(-3);
  const rhrAlarm = isNum(rhrBase) && last3.length === 3 && last3.every((d) => isNum(d.rhr) && d.rhr >= rhrBase + 5);

  // second (optional) session of the week
  const optional = current.sessions.find((s) => s.optional);
  const pending = current.sessions.filter((s) => !s.optional && s.state !== 'done' && s.state !== 'partial');
  let optionalAdvice = null;
  if (optional && current.weekState === 'current' && optional.state !== 'done') {
    const r = a.readiness.score ?? 80;
    const tsb = a.pmc.latest?.tsb ?? 0;
    const acwr = a.pmc.latest?.acwr ?? 1;
    if (a.illness?.current?.active) optionalAdvice = { verdict: 'skip', text: 'Saltala: ci sono segnali di malessere in corso. Proteggi le uscite obbligatorie.' };
    else if (r < 65 || tsb < -20 || acwr > 1.3 || rhrAlarm) optionalAdvice = { verdict: 'skip', text: `Saltala questa settimana (readiness ${r}, TSB ${round(tsb, 1)}, ACWR ${round(acwr, 2)}): il piano regge senza.` };
    else if (pending.length) optionalAdvice = { verdict: 'later', text: `Prima le obbligatorie (${pending.map((s) => s.title).join(' e ')}); la facoltativa dopo, solo se hai recuperato (readiness ≥ 70).` };
    else if (r >= 70) optionalAdvice = { verdict: 'do', text: `Consigliata: readiness ${r} e carico sotto controllo. Chilometri facili in più sono il modo più sicuro per migliorare.` };
    else optionalAdvice = { verdict: 'optional', text: `A sensazione: readiness ${r}. Falla solo se le gambe sono fresche, altrimenti non perdi nulla.` };
  }

  const keyDone = key.filter((s) => s.state === 'done').length;
  const keyPartial = key.filter((s) => s.state === 'partial').length;
  const matchedKm = weeks.flatMap((w) => w.sessions).reduce((s, x) => s + (x.match ? x.match.run.distance / 1000 : 0), 0);
  const plannedKmToDate = past.flatMap((w) => w.sessions.filter((s) => !s.optional)).reduce((s, x) => s + x.targetKm, 0);

  return {
    weeks,
    current,
    recovery: recovery ? { ...recovery, week: prevWeek.week } : null,
    early,
    weekNo: current.week,
    totalWeeks: weeks.length,
    daysToRace: diffDays(RACE_DATE, today),
    gates,
    goal,
    goalPace: goalPace(goal),
    goalTime: goalTime(goal),
    paces: pacesFor(goal),
    goalHistory: history,
    keyDone,
    keyPartial,
    keyMissed: key.filter((s) => s.state === 'missed').length,
    keyDue: key.length,
    consecutiveMissed,
    matchedKm: round(matchedKm, 1),
    plannedKmToDate: round(plannedKmToDate, 1),
    adherence: key.length ? round(((keyDone + keyPartial * 0.5) / key.length) * 100) : null,
    habits: { longDay, longDayName: DAY_NAMES[longDay], legDays: legDays.map((d) => DAY_NAMES[d]), legClash: legClash.map((d) => DAY_NAMES[d]) },
    rhrAlarm,
    optionalAdvice,
    gelsActive: current.week >= 6,
    longRunPaceAvg: round(mean(past.flatMap((w) => w.sessions).filter((s) => s.type === 'Long Run' && s.match).map((s) => s.match.run.pace))),
  };
}
