import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarCheck, ChevronDown, Gauge, ListChecks, Loader2, Medal, Target, Watch } from 'lucide-react';
import { Card, Kpi, TONE } from '../components/ui';
import { BASELINES, raceTips, RACE_DATE, resolveText, RULES } from '../lib/plan';
import { PACE_TABLE, PASSAGES, RACE_GOALS, TYPE_COLORS, TYPE_LABELS, ZONE_COLORS } from '../lib/planData';
import { apiFetch } from '../lib/api';
import { describeSteps, workoutFor } from '../lib/workout';
import { fmt, fmtDay, fmtDuration, fmtPace, fmtWeekday } from '../lib/util';

const STATE = {
  done: { icon: '✓', label: 'Fatta', cls: 'text-emerald border-emerald/50 bg-emerald/10' },
  partial: { icon: '◐', label: 'Parziale', cls: 'text-amber border-amber/50 bg-amber/10' },
  missed: { icon: '✗', label: 'Saltata', cls: 'text-crimson border-crimson/50 bg-crimson/10' },
  skipped: { icon: '–', label: 'Non fatta (facoltativa)', cls: 'text-gray-500 border-edge' },
  todo: { icon: '●', label: 'Da fare', cls: 'text-cyan border-cyan/50 bg-cyan/10' },
  future: { icon: '○', label: 'In programma', cls: 'text-gray-500 border-edge' },
};
const GRADE = { A: 'text-emerald border-emerald/50 bg-emerald/10', B: 'text-amber border-amber/50 bg-amber/10', C: 'text-crimson border-crimson/50 bg-crimson/10' };
const zoneColor = (z) => ZONE_COLORS[(z.match(/Z\d/g) ?? ['Z2']).at(-1)] ?? '#888';
const raceDay = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${RACE_DATE}T00:00:00Z`));

/** State of a week from its mandatory sessions; 'vacation' when it has none. */
function weekState(w) {
  const keys = w.sessions.filter((s) => !s.optional).map((s) => s.state);
  if (!keys.length) return 'vacation';
  if (keys.includes('missed')) return 'missed';
  if (keys.every((s) => s === 'done')) return 'done';
  if (keys.includes('todo')) return 'todo';
  if (keys.some((s) => s === 'done' || s === 'partial')) return 'partial';
  return 'future';
}
function VacationNote({ w }) {
  return <div className="rounded-lg border border-violet/40 bg-violet/5 p-3 text-xs text-gray-300">🌴 {w.note ?? 'Settimana senza corse in programma.'}</div>;
}

function StateBadge({ state, recoverable }) {
  const s = recoverable ? { icon: '↺', label: 'Saltata · recuperabile', cls: 'text-amber border-amber/50 bg-amber/10' } : STATE[state] ?? STATE.future;
  return <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${s.cls}`}>{s.icon} {s.label}</span>;
}

// --------------------------------------------------------------------- structured workouts → Garmin Connect → watch
const GarminCtx = createContext(null);

function useGarminWorkouts(settings, backendStatus, today) {
  const enabled = settings?.dataSource === 'garmin' && Boolean(backendStatus?.garmin);
  const conn = useMemo(() => ({ apiBase: settings?.apiBase ?? '', appToken: settings?.appToken }), [settings?.apiBase, settings?.appToken]);
  const [sent, setSent] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    apiFetch(conn, '/garmin/workouts').then((r) => alive && setSent(r.sent ?? {})).catch(() => {});
    return () => { alive = false; };
  }, [enabled, conn]);
  const send = useCallback(async (key, date, wo) => {
    const r = await apiFetch(conn, '/garmin/workout', { method: 'POST', body: { key, date, name: wo.name, description: wo.description, estimatedSec: wo.estimatedSec, steps: wo.steps } });
    setSent((s) => ({ ...s, [key]: r }));
    return r;
  }, [conn]);
  return useMemo(() => ({ enabled, sent, send, today }), [enabled, sent, send, today]);
}

function SendToGarmin({ s, week }) {
  const g = useContext(GarminCtx);
  const wo = useMemo(() => workoutFor(s, week?.week), [s, week?.week]);
  const today = g?.today;
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => (week && week.start > today ? week.start : today));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (!g?.enabled || !wo || s.state === 'done') return null;
  const prev = g.sent[s.id];
  const submit = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await g.send(s.id, date, wo);
      setMsg({ tone: 'good', text: `✓ In calendario Garmin per ${fmtWeekday(r.date)} ${fmtDay(r.date)}. Sincronizza l’orologio con l’app Garmin Connect: lo trovi come allenamento del giorno.` });
    } catch (e) {
      setMsg({ tone: 'bad', text: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-1.5 rounded-md border border-cyan/40 px-2 py-1 text-[11px] text-cyan hover:bg-cyan/10">
        <Watch size={12} /> {prev ? `Inviato a Garmin per ${fmtWeekday(prev.date)} ${fmtDay(prev.date)} · reinvia` : 'Invia a Garmin'}
      </button>
      {open && (
        <div className="mt-2 rounded-md border border-edge bg-void/60 p-2.5 text-[11px] text-gray-300">
          <div className="text-gray-400">Passi sull’orologio (~{fmt(wo.km, 1)} km · {Math.round(wo.estimatedSec / 60)}′):</div>
          <div className="num mt-1 text-gray-200">{describeSteps(wo.steps)}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-gray-400">Giorno
              <input type="date" value={date} min={today} onChange={(e) => setDate(e.target.value)} className="rounded border border-edge bg-void px-1.5 py-0.5 text-gray-200" />
            </label>
            <button type="button" disabled={busy || !date} onClick={submit} className="flex items-center gap-1.5 rounded-md bg-cyan/15 px-2.5 py-1 font-semibold text-cyan hover:bg-cyan/25 disabled:opacity-50">
              {busy ? <Loader2 size={12} className="animate-spin" /> : <Watch size={12} />} {prev ? 'Reinvia' : 'Invia'}
            </button>
          </div>
          <div className="mt-1.5 text-gray-500">Ritmi dell’obiettivo attuale. Reinviando, l’allenamento precedente di questa sessione viene sostituito.</div>
          {msg && <div className={`mt-1.5 ${msg.tone === 'good' ? 'text-emerald' : 'text-crimson'}`}>{msg.text}</div>}
        </div>
      )}
    </div>
  );
}

function Session({ s, compact, week }) {
  const tc = TYPE_COLORS[s.type] ?? TYPE_COLORS.Easy;
  const run = s.match?.run;
  return (
    <div className="rounded-lg border border-edge bg-void/50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider" style={{ background: tc.light, color: tc.text }}>{TYPE_LABELS[s.type]}</span>
          {s.optional && <span className="rounded border border-edge px-1.5 py-0.5 text-[10px] text-gray-400">facoltativa</span>}
          <span className="text-sm font-semibold text-gray-100">{s.title}</span>
        </div>
        <StateBadge state={s.state} recoverable={s.recoverable} />
      </div>
      {!compact && <p className="mt-2 text-xs leading-relaxed text-gray-300">{s.desc}</p>}
      <div className="num mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-gray-400">
        <span><b className="text-gray-200">{s.targetKm} km</b></span>
        {s.pace && <span>ritmo {s.pace}</span>}
        {s.hr && <span>FC {s.hr}</span>}
      </div>
      {!compact && s.zones?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {s.zones.map((z) => {
            const c = zoneColor(z.z);
            return <span key={z.z + z.what} className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: `${c}24`, color: c, border: `1px solid ${c}55` }}>{z.z} · {z.what}</span>;
          })}
        </div>
      )}
      {!compact && s.why && <p className="mt-2 text-[11px] italic text-gray-500">Perché: {s.why}</p>}
      <SendToGarmin s={s} week={week} />
      {run && (
        <div className="mt-3 rounded-md border border-cyan/25 bg-cyan/5 p-2.5">
          <div className="num text-[11px] text-cyan">
            Garmin {fmtDay(run.date)} · {fmt(run.distance / 1000, 2)} km · {fmtDuration(run.duration)} · {fmtPace(run.pace)}/km · FC {fmt(run.avgHr)}
            <span className="ml-2 text-gray-500">somiglianza {Math.round(s.match.score * 100)}%</span>
            {s.match.late && <span className="ml-2 rounded bg-amber/15 px-1 text-amber">recuperata in ritardo</span>}
            {s.match.early && <span className="ml-2 rounded bg-cyan/15 px-1 text-cyan">fatta in anticipo</span>}
          </div>
          {s.compliance?.notes.map((n, i) => (
            <div key={i} className={`mt-1 text-[11px] ${n.tone === 'good' ? 'text-emerald' : n.tone === 'warn' ? 'text-amber' : 'text-gray-400'}`}>{n.tone === 'good' ? '' : '• '}{n.text}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function Overview({ a }) {
  const p = a.plan;
  return (
    <Card title={`Piano mezza maratona · ${raceDay}`} subtitle="22 settimane · 2 uscite obbligatorie a settimana + 1 facoltativa · vacanza dal 19 gennaio al 7 febbraio · si parte dall’obiettivo C e si sale ai controlli" icon={Target} insightKey="planOverview" info="planOverview" className="lg:col-span-3">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Settimana" value={`${p.weekNo}/${p.totalWeeks}`} sub={p.current.phaseTitle} />
        <Kpi label="Obiettivo attuale" value={p.goal} sub={`${RACE_GOALS.find((g) => g.label.startsWith(p.goal))?.time} · ${p.goalPace}/km Garmin`} tone={p.goal === 'A' ? 'good' : p.goal === 'B' ? 'info' : undefined} big />
        <Kpi label="Aderenza obbligatorie" value={fmt(p.adherence)} unit="%" tone={(p.adherence ?? 100) >= 85 ? 'good' : (p.adherence ?? 100) >= 60 ? 'warn' : 'bad'} />
        <Kpi label="Obbligatorie fatte" value={`${p.keyDone}/${p.keyDue}`} sub={p.keyPartial ? `${p.keyPartial} parziali` : undefined} />
        <Kpi label="Obbligatorie saltate" value={p.keyMissed} tone={p.keyMissed ? 'warn' : undefined} sub={p.consecutiveMissed ? `${p.consecutiveMissed} di fila` : undefined} />
        <Kpi label="Km sessioni" value={fmt(p.matchedKm, 1)} sub={`chiavi previste ${fmt(p.plannedKmToDate, 0)} km`} />
      </div>
      <div className="mt-4 flex gap-0.5" role="img" aria-label="Avanzamento settimane">
        {p.weeks.map((w) => {
          const st = weekState(w);
          const col = { done: '#10B981', partial: '#F59E0B', missed: '#EF4444', todo: '#00F0FF', vacation: '#A78BFA' }[st] ?? '#1F2937';
          return <div key={w.week} title={`Sett. ${w.week}: ${st === 'vacation' ? 'vacanza' : STATE[st]?.label ?? ''}`} className={`h-2 flex-1 rounded-sm ${w.weekState === 'current' ? 'ring-1 ring-cyan' : ''}`} style={{ background: col }} />;
        })}
      </div>
    </Card>
  );
}

function ThisWeek({ a }) {
  const p = a.plan;
  const w = p.current;
  const adv = p.optionalAdvice;
  const advTone = { do: 'good', skip: 'bad', later: 'info', optional: 'warn' }[adv?.verdict];
  const next = p.weeks.find((x) => x.week === w.week + 1);
  const nextOpen = next?.sessions.filter((s) => s.state !== 'done') ?? [];
  return (
    <Card title={`Settimana ${w.week} · ${fmtDay(w.start)}–${fmtDay(w.end)}${w.tag ? ` · ${w.tag}` : ''}`} subtitle={w.phaseTitle} icon={CalendarCheck} insightKey="planWeek" className="lg:col-span-2">
      {p.recovery && (
        <div className="mb-3 rounded-lg border border-amber/40 bg-amber/5 p-2">
          <div className="mb-2 px-1 text-[11px] text-amber">
            {p.recovery.match
              ? `Recuperata la chiave della settimana ${p.recovery.week} con la corsa di ${fmtWeekday(p.recovery.match.run.date)}${w.sessions.some((x) => !x.optional && x.state === "todo") ? ": la chiave di questa settimana resta da fare" : ""}.`
              : `Chiave della settimana ${p.recovery.week} saltata: puoi ancora recuperarla entro ${fmtWeekday(p.recovery.recoverUntil)}. Una corsa simile in questi giorni verrà contata per lei.`}
          </div>
          <Session s={p.recovery} compact />
        </div>
      )}
      <div className="space-y-3">
        {w.sessions.length === 0 && <VacationNote w={w} />}
        {w.sessions.map((s) => <Session key={s.id} s={s} week={w} />)}
      </div>
      {p.early.length > 0 && (
        <div className="mt-3 rounded-lg border border-cyan/40 bg-cyan/5 p-2">
          <div className="mb-2 px-1 text-[11px] text-cyan">Già fatta in anticipo per la settimana {p.early[0].week}: conta per quella settimana{p.early.some((s) => p.gates.some((g) => g.runId === s.id && g.newGoal)) ? ' e il controllo è già valutato' : ''}.</div>
          {p.early.map((s) => <Session key={s.id} s={s} compact />)}
        </div>
      )}
      {nextOpen.length > 0 && (
        <div className="mt-3 rounded-lg border border-edge bg-void/40 p-2">
          <div className="mb-2 px-1 text-[11px] text-gray-400">Prossima settimana · {next.week} · {fmtDay(next.start)}–{fmtDay(next.end)}{next.tag ? ` · ${next.tag}` : ''}: puoi già mandarle all’orologio.</div>
          <div className="space-y-2">{nextOpen.map((s) => <Session key={s.id} s={s} week={next} compact />)}</div>
        </div>
      )}
      {adv && (
        <div className={`mt-3 rounded-md border-l-2 ${TONE[advTone].border} bg-void/60 px-3 py-2 text-xs text-gray-300`}>
          <b className={TONE[advTone].text}>Facoltativa: {{ do: 'consigliata', skip: 'meglio saltarla', later: 'dopo le obbligatorie', optional: 'a sensazione' }[adv.verdict]}</b> · {adv.text}
        </div>
      )}
      <div className="mt-3 text-[11px] text-gray-500">
        Lungo di solito di <b className="text-gray-300">{p.habits.longDayName}</b>
        {p.habits.legClash.length ? <span className="text-amber"> · leg day di {p.habits.legClash.join(' e ')} troppo vicini al lungo (regola 48 h)</span> : ' · nessun leg day nelle 48 h prima'}
        {p.gelsActive && ' · gel ai minuti 30/60/90 nei lunghi'}
      </div>
      {w.extra.length > 0 && (
        <div className="mt-3 text-[11px] text-gray-500">
          Altre corse della settimana fuori piano: {w.extra.map((r) => `${fmtDay(r.date)} ${fmt(r.distance / 1000, 1)} km`).join(' · ')}
        </div>
      )}
    </Card>
  );
}

function Gates({ a }) {
  return (
    <Card title="Controlli" subtitle="Valutati dai lap: fanno salire o scendere l’obiettivo" icon={Gauge} insightKey="planGates">
      <div className="space-y-2.5">
        {a.plan.gates.map((g) => (
          <div key={g.runId} className="rounded-lg border border-edge bg-void/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-200">{g.when}</span>
              {g.grade ? <span className={`rounded border px-2 py-0.5 text-sm font-bold ${GRADE[g.grade]}`}>{g.grade}</span> : <span className="text-[10px] text-gray-500">{g.week && g.week >= a.plan.weekNo ? 'in programma' : '—'}</span>}
            </div>
            <div className="mt-1 text-[11px] text-gray-400">{g.detail}</div>
            <div className="mt-1.5 grid grid-cols-3 gap-1 text-[10px]">
              {g.kind === 'abs'
                ? <><span className="text-emerald">A · {g.a}</span><span className="text-amber">B · {g.b}</span><span className="text-crimson">C · {g.c}</span></>
                : <><span className="text-emerald">↑ sali · {g.a}</span><span className="text-amber">= resta · {g.b}</span><span className="text-crimson">↓ scendi · {g.c}</span></>}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** The half-marathon target: today's estimate (VDOT model + Garmin) against goals A/B/C, then passages and strategy. */
function Race({ a }) {
  const rc = a.race;
  const half = rc.predictions.find((p) => p.key === 'half');
  const goalSec = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 3600 + m * 60;
  };
  const est = half?.model ?? null;
  const reach = est ? RACE_GOALS.find((g) => est <= goalSec(g.time) + 59) : null;
  return (
    <Card title={`Gara · ${raceDay}`} subtitle={rc.effort ? `Dove sei oggi rispetto agli obiettivi · stima dal tuo miglior sforzo recente (${rc.vdotSource})` : 'Serve una corsa recente a ritmo sostenuto per stimare la mezza'} icon={Medal} insightKey="race" info="planRace">
      <div className="mb-3 grid grid-cols-3 gap-3">
        <Kpi label="Stima mezza oggi" value={fmtDuration(est)} sub={half?.potential && half.potential < est - 30 ? `potenziale ${fmtDuration(half.potential)} con più volume` : half?.pace ? `${fmtPace(half.pace)}/km` : undefined} tone={reach ? (reach.label.startsWith('A') ? 'good' : 'warn') : 'bad'} />
        <Kpi label="Riferimento" value={rc.effort ? fmtDuration(rc.effort.time) : '—'} sub={rc.effort ? `${fmt(rc.effort.km, 1)} km · ${fmtDay(rc.effort.date)}` : undefined} />
        <Kpi label="Volume" value={fmt(rc.weeklyKm, 1)} unit="km/sett" tone={rc.weeklyKm < 25 ? 'warn' : undefined} sub="sotto 40 la stima è penalizzata" />
      </div>
      <div className="space-y-2">
        {RACE_GOALS.map((g) => {
          const ok = est && est <= goalSec(g.time) + 59;
          return (
            <div key={g.label} className={`rounded-lg border ${ok ? 'border-emerald/40' : 'border-edge'} bg-void/50 p-2.5`}>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-gray-200">{g.label} {ok && <span className="ml-1 text-[10px] text-emerald">alla portata oggi</span>}</span>
                <span className="num text-lg font-bold text-cyan">{g.time}</span>
              </div>
              <div className="num text-[11px] text-gray-400">{g.real}/km reali · {g.garmin}/km Garmin</div>
              <div className="text-[11px] text-gray-500">{g.note}</div>
            </div>
          );
        })}
      </div>
      <table className="mt-3 w-full text-[11px]">
        <thead><tr className="text-left text-[10px] uppercase text-gray-500"><th>Obiettivo</th><th>5 km</th><th>10 km</th><th>15 km</th><th>20 km</th></tr></thead>
        <tbody className="num">
          {PASSAGES.map((r) => <tr key={r.goal} className="border-t border-edge text-gray-300"><td className="py-1 font-sans">{r.goal}</td><td>{r.k5}</td><td>{r.k10}</td><td>{r.k15}</td><td>{r.k20}</td></tr>)}
        </tbody>
      </table>
      <ul className="mt-3 space-y-1 text-[11px] leading-relaxed text-gray-400">
        {raceTips(a.plan.goal).map((t) => <li key={t}>• {t}</li>)}
      </ul>
      <div className="mt-3 border-t border-edge pt-2 text-[11px] text-gray-500">
        <div className="mb-1 text-[10px] uppercase tracking-[0.16em]">Altre distanze (stima oggi)</div>
        <div className="num flex flex-wrap gap-x-4 text-gray-300">{rc.predictions.filter((p) => p.key !== 'half').map((p) => <span key={p.key}>{p.label} {fmtDuration(p.model)}</span>)}</div>
        {BASELINES.map((b) => <div key={b.date} className="mt-1"><b className="text-gray-300">{fmtDay(b.date)} {b.label}</b> · {fmtDuration(b.time)} · FC {b.hr} · {b.note}</div>)}
      </div>
    </Card>
  );
}

function PacesRules({ a }) {
  return (
    <Card title="Ritmi e regole del piano" subtitle="Ritmi da leggere sul Garmin · le zone FC sono nella card 80/20" icon={ListChecks} info="planZones">
      <table className="w-full text-xs">
        <tbody>
          {PACE_TABLE.map((r) => (
            <tr key={r.t} className="border-t border-edge">
              <td className="py-1.5 text-gray-300">{r.t}</td>
              <td className="num font-semibold text-gray-100">{resolveText(r.pace, a.plan.goal)}</td>
              <td className="num text-gray-500">{r.hr}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="mt-4 space-y-2 border-t border-edge pt-3 text-xs leading-relaxed text-gray-300">
        {RULES.map((r) => <li key={r.title}><b className="text-gray-100">{r.title}.</b> {r.text}</li>)}
      </ul>
    </Card>
  );
}

function FullPlan({ a }) {
  const [open, setOpen] = useState(() => ({ [a.plan.weekNo]: true }));
  const phases = [...new Set(a.plan.weeks.map((w) => w.phase))];
  return (
    <Card title="Piano completo" subtitle="22 settimane · 2 obbligatorie + 1 facoltativa · stato di ogni sessione" icon={BookOpen} info="planFull" className="lg:col-span-2">
      <div className="space-y-4">
        {phases.map((ph) => {
          const weeks = a.plan.weeks.filter((w) => w.phase === ph);
          return (
            <div key={ph}>
              <div className="mb-1.5 text-[10px] uppercase tracking-[0.18em] text-cyan">Fase {ph} · {weeks[0].phaseTitle}</div>
              <div className="space-y-1.5">
                {weeks.map((w) => (
                  <div key={w.week} className={`rounded-lg border ${w.weekState === 'current' ? 'border-cyan/50' : 'border-edge'} bg-void/40`}>
                    <button type="button" onClick={() => setOpen((o) => ({ ...o, [w.week]: !o[w.week] }))} className="flex w-full items-center gap-3 px-3 py-2 text-left">
                      <span className="num w-7 text-sm font-bold text-gray-300">{w.week}</span>
                      <span className="num w-24 shrink-0 text-[11px] text-gray-500">{fmtDay(w.start)}–{fmtDay(w.end)}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-gray-300">
                        {w.tag && <span className="mr-1.5 rounded bg-violet/15 px-1 text-[9px] font-semibold text-violet">{w.tag}</span>}
                        {w.sessions.length ? w.sessions.map((s) => `${s.title}${s.optional ? ' (facolt.)' : ''}`).join(' + ') : 'niente corsa'}
                      </span>
                      <span className="flex gap-1">{w.sessions.map((s) => <span key={s.id} title={STATE[s.state].label} className={`text-xs ${STATE[s.state].cls.split(' ')[0]}`}>{STATE[s.state].icon}</span>)}</span>
                      <ChevronDown size={14} className={`shrink-0 text-gray-500 transition ${open[w.week] ? 'rotate-180' : ''}`} />
                    </button>
                    {open[w.week] && <div className="space-y-2 px-3 pb-3">{w.sessions.length === 0 && <VacationNote w={w} />}{w.sessions.map((s) => <Session key={s.id} s={s} week={w} />)}</div>}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** "Preparazione mezza maratona": appended at the bottom of the running tab. */
export function PlanSection({ a, settings, backendStatus }) {
  const garmin = useGarminWorkouts(settings, backendStatus, a.today);
  return (
    <GarminCtx.Provider value={garmin}>
      <div className="flex items-center gap-3 pt-4 lg:col-span-3">
        <Target size={16} className="text-cyan" />
        <h2 className="text-sm font-semibold uppercase tracking-[0.2em] text-gray-200">Preparazione mezza maratona</h2>
        <span className="text-xs text-gray-500">obiettivo attuale {a.plan.goal} ({a.plan.goalTime}) · gara il {raceDay}</span>
        <div className="h-px flex-1 bg-edge" />
      </div>
      <Overview a={a} />
      <ThisWeek a={a} />
      <Gates a={a} />
      <FullPlan a={a} />
      <div className="min-w-0 space-y-5">
        <Race a={a} />
        <PacesRules a={a} />
      </div>
    </GarminCtx.Provider>
  );
}
