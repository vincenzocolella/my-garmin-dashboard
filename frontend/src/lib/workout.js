// Garmin structured workouts built from the plan text: warm-up, repeats with a pace target, recoveries, cool-down.
// The backend turns these steps into a Garmin Connect workout and schedules it on the watch.
//
// Step:   { type: 'warmup' | 'easy' | 'interval' | 'recovery' | 'cooldown', end: 'distance' | 'time' | 'lap', value, pace?: [fast, slow] s/km, hr?: [low, high] bpm }
// Repeat: { type: 'repeat', n, steps: [step, ...] }

const EASY_PACE = 435; // s/km, to estimate the duration of easy kilometres (6:45–7:30)
const TROT_PACE = 450; // s/km of a jog recovery, to estimate its distance
const PACE_BAND = 5; // ± s/km around a single target pace
const DEFAULT_EASY_HR = [125, 150];

const num = (s) => parseFloat(String(s).replace(',', '.'));
const paceSec = (s) => {
  const m = String(s ?? '').match(/(\d+):(\d\d)/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const mmss = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/** Pace band for a block: the session's own range when it contains the target ("5:25–5:30/km nei blocchi"), else ±5 s. */
function paceBand(session, pace) {
  const m = String(session.pace ?? '').match(/(\d:\d\d)\s*[–-]\s*(\d:\d\d)/);
  if (m) {
    const [a, b] = [paceSec(m[1]), paceSec(m[2])];
    if (pace >= a && pace <= b && session.type !== 'Easy' && session.type !== 'Long Run') return [a, b];
  }
  return [pace - PACE_BAND, pace + PACE_BAND];
}
/** Easy heart-rate band: "136–153" or "≤ 153" of easy and long runs, else 125–150. */
function easyHr(session) {
  if (session.type !== 'Easy' && session.type !== 'Long Run') return DEFAULT_EASY_HR;
  const hr = String(session.hr ?? '');
  // the first figure is the easy part ("≤ 153 → ≤ 172")
  const range = hr.match(/(\d{3})\s*[–-]\s*(\d{3})/);
  const cap = hr.match(/≤\s*(\d{3})/);
  if (range && (!cap || range.index < cap.index)) return [Number(range[1]), Number(range[2])];
  return cap ? [Number(cap[1]) - 25, Number(cap[1])] : DEFAULT_EASY_HR;
}

const strides = (n, workSec, restSec) => ({ type: 'repeat', n, steps: [{ type: 'interval', end: 'time', value: workSec }, { type: 'recovery', end: 'time', value: restSec }] });

/** Estimated metres and seconds of a list of steps. */
function estimate(steps) {
  let m = 0;
  let s = 0;
  for (const st of steps) {
    if (st.type === 'repeat') {
      const e = estimate(st.steps);
      m += e.m * st.n;
      s += e.s * st.n;
      continue;
    }
    const pace = st.pace ? (st.pace[0] + st.pace[1]) / 2 : st.type === 'recovery' ? TROT_PACE : st.type === 'interval' && !st.pace ? 300 : EASY_PACE;
    if (st.end === 'distance') {
      m += st.value;
      s += (st.value / 1000) * pace;
    } else if (st.end === 'time') {
      s += st.value;
      m += (st.value / pace) * 1000;
    }
  }
  return { m, s };
}

/** One "→" segment of the plan text → steps, or null when it is not understood. */
function segmentSteps(session, seg, { first, last, covered, totalKm }) {
  const easy = (km) => ({ type: first && km <= 3 ? 'warmup' : last ? 'cooldown' : 'easy', end: 'distance', value: Math.round(km * 1000), ...(first && km <= 3 ? {} : last ? {} : { hr: easyHr(session) }) });
  // "3 × 8 min a 5:28/km (recupero 2 min di trotto)", "5 × 1000 m a 4:58/km", "3 × 2 km a 5:36/km", "8 × 1 min … con 1 min facile"
  const reps = seg.match(/(\d+)\s*×\s*(\d+(?:,\d+)?)\s*(min|km|m)\s+a\s+(\d:\d\d)/);
  if (reps) {
    const [, n, len, unit, p] = reps;
    const pace = paceSec(p);
    const work = unit === 'min' ? { end: 'time', value: num(len) * 60 } : { end: 'distance', value: Math.round(num(len) * (unit === 'km' ? 1000 : 1)) };
    const rec = seg.match(/(?:recupero|con)\s+(\d+(?:,\d+)?)\s*(min|s|m)\b/);
    const recovery = rec ? (rec[2] === 'm' ? { end: 'distance', value: num(rec[1]) } : { end: 'time', value: num(rec[1]) * (rec[2] === 'min' ? 60 : 1) }) : null;
    return [{ type: 'repeat', n: Number(n), steps: [{ type: 'interval', ...work, pace: paceBand(session, pace) }, ...(recovery ? [{ type: 'recovery', ...recovery }] : [])] }];
  }
  // "10 km al massimo regolare (primi 2 km a 5:23, poi libero)"
  const test = seg.match(/(\d+(?:,\d+)?)\s*km al massimo.*?primi\s+(\d+(?:,\d+)?)\s*km a (\d:\d\d)/);
  if (test) {
    const [km, firstKm, p] = [num(test[1]), num(test[2]), paceSec(test[3])];
    return [{ type: 'interval', end: 'distance', value: firstKm * 1000, pace: [p - PACE_BAND, p + PACE_BAND] }, { type: 'interval', end: 'distance', value: (km - firstKm) * 1000 }];
  }
  // "20 min a 5:28/km"
  const minBlock = seg.match(/(\d+)\s*min a (\d:\d\d)/);
  if (minBlock) return [{ type: 'interval', end: 'time', value: Number(minBlock[1]) * 60, pace: paceBand(session, paceSec(minBlock[2])) }];
  // "6 km a 5:36/km"
  const kmBlock = seg.match(/(\d+(?:,\d+)?)\s*km a (\d:\d\d)/);
  if (kmBlock) return [{ type: 'interval', end: 'distance', value: Math.round(num(kmBlock[1]) * 1000), pace: paceBand(session, paceSec(kmBlock[2])) }];
  // "2 km di riscaldamento + 4 allunghi", "3 km facili", "1 km di defaticamento"
  const easyKm = seg.match(/(\d+(?:,\d+)?)\s*km\s+(?:facili|di riscaldamento|di defaticamento)/);
  if (easyKm) {
    const out = [/defaticamento/.test(seg) ? { type: 'cooldown', end: 'distance', value: Math.round(num(easyKm[1]) * 1000) } : easy(num(easyKm[1]))];
    const st = seg.match(/\+\s*(\d+)\s*allunghi/);
    if (st) out.push(strides(Number(st[1]), 20, 40));
    return out;
  }
  // "facile fino a 8 km", "facile": the rest of the planned distance
  const until = seg.match(/facile fino a (\d+(?:,\d+)?)\s*km/);
  if (until || /^facile$/.test(seg.trim())) {
    const rest = Math.round(((until ? num(until[1]) : totalKm) * 1000 - covered) / 100) * 100;
    return rest >= 300 ? [{ type: 'cooldown', end: 'distance', value: rest }] : [{ type: 'cooldown', end: 'lap' }];
  }
  return null;
}

/** Race day: "Km 1–5: 5:41 → Km 6–16: 5:36 → Km 17–21,1: tieni …". */
function raceSteps(session) {
  const parts = [...session.desc.matchAll(/Km\s+(\d+)\s*[–-]\s*(\d+(?:,\d+)?):\s*(\d:\d\d)?/g)];
  if (!parts.length) return null;
  let prevKm = 0;
  let prevPace = null;
  return parts.map(([, , to, p]) => {
    const km = num(to);
    const pace = paceSec(p) ?? prevPace;
    const step = { type: 'interval', end: 'distance', value: Math.round((km - prevKm) * 1000), ...(pace ? { pace: [pace - PACE_BAND, pace + PACE_BAND] } : {}) };
    prevKm = km;
    prevPace = pace;
    return step;
  });
}

/**
 * Garmin workout for a plan session (already resolved for the current goal), or null when its text is not understood.
 * Returns { name, description, steps, km, estimatedSec }.
 */
export function workoutFor(session, week) {
  if (!session?.desc) return null;
  let steps;
  if (session.type === 'Race') steps = raceSteps(session);
  else {
    const head = session.desc.match(/^(\d+(?:,\d+)?)\s*km(?: totali)?:\s*/);
    const totalKm = head ? num(head[1]) : session.targetKm;
    if (head) {
      // the structure is the first sentence after "N km:"; what follows is advice (gels, how to grade it)
      const body = session.desc.slice(head[0].length).split(/\.(?:\s|$)/)[0];
      const segs = body.split('→').map((x) => x.trim()).filter(Boolean);
      steps = [];
      for (const [i, seg] of segs.entries()) {
        const out = segmentSteps(session, seg, { first: i === 0, last: i === segs.length - 1, covered: estimate(steps).m, totalKm });
        if (!out) return null;
        steps.push(...out);
      }
    } else {
      // "13 km facili e costanti.", "10 km facili. Alla fine 4 allunghi da 20 s … camminando 40 s"
      const easyKm = session.desc.match(/^(\d+(?:,\d+)?)\s*km\b/);
      steps = [{ type: 'easy', end: 'distance', value: Math.round((easyKm ? num(easyKm[1]) : totalKm) * 1000), hr: easyHr(session) }];
      const st = session.desc.match(/(\d+)\s*allunghi da (\d+)\s*s.*?(\d+)\s*s/);
      if (st) steps.push(strides(Number(st[1]), Number(st[2]), Number(st[3])));
    }
  }
  if (!steps?.length) return null;
  const e = estimate(steps);
  return {
    name: `${week ? `S${week} · ` : ''}${session.title}`.slice(0, 60),
    description: session.desc.slice(0, 1000),
    steps,
    km: Math.round(e.m / 100) / 10,
    estimatedSec: Math.round(e.s),
  };
}

const fmtKm = (m) => (m >= 1000 ? `${String(Math.round(m / 100) / 10).replace('.', ',')} km` : `${Math.round(m)} m`);
const fmtEnd = (st) => (st.end === 'lap' ? 'fino al tasto lap' : st.end === 'distance' ? fmtKm(st.value) : st.value % 60 ? `${st.value} s` : `${st.value / 60}′`);
const LABEL = { warmup: 'riscaldamento', easy: 'facile', interval: '', recovery: 'recupero', cooldown: 'defaticamento' };

/** Short text of the steps: "2 km riscaldamento · 3 × (8′ a 5:25–5:30 · 2′ recupero) · 2,1 km defaticamento". */
export function describeSteps(steps) {
  return steps.map((st) => {
    if (st.type === 'repeat') return `${st.n} × (${describeSteps(st.steps)})`;
    const target = st.pace ? ` a ${mmss(st.pace[0])}–${mmss(st.pace[1])}` : st.hr ? ` FC ${st.hr[0]}–${st.hr[1]}` : '';
    return `${fmtEnd(st)}${LABEL[st.type] ? ` ${LABEL[st.type]}` : ''}${target}`;
  }).join(' · ');
}
