import { useState } from 'react';
import { AlertTriangle, ChevronDown, ClipboardList, Dumbbell, GitCompareArrows, Radar as RadarIcon, Scale } from 'lucide-react';
import { C, Radar, TimeChart } from '../components/charts/Charts';
import { AIBox, Card, Kpi, Legend } from '../components/ui';
import { FOCUS_OPTIONS } from '../lib/analytics';
import { GYM_CHANGES, GYM_LOAD, GYM_PLAN, GYM_RULES } from '../lib/gymPlan';
import { hybridText } from '../lib/insights';
import { fmt, fmtDay, fmtDuration } from '../lib/util';


function GymPlanCard({ a }) {
  const [sheet, setSheet] = useState('A');
  const [open, setOpen] = useState({});
  const [showChanges, setShowChanges] = useState(false);
  const plan = GYM_PLAN.find((s) => s.key === sheet);
  const longDay = a.plan?.habits?.longDayName ?? 'domenica';
  const DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const li = DAYS.indexOf(longDay);
  const dayAt = (d) => DAYS[(li + d + 7) % 7];
  const letters = {};
  plan.exercises.forEach((e) => (letters[e.pair] = (letters[e.pair] ?? 0) + 1));
  const seen = {};
  return (
    <Card title="Scheda palestra" subtitle={`${GYM_LOAD} · 2 sedute a settimana`} icon={ClipboardList} info="gymPlan" className="lg:col-span-3">
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {GYM_PLAN.map((s) => (
              <button key={s.key} type="button" onClick={() => setSheet(s.key)}
                className={`rounded-md border px-3 py-1.5 text-xs transition ${sheet === s.key ? 'border-cyan/60 bg-cyan/10 text-cyan' : 'border-edge text-gray-400 hover:text-gray-200'}`}>
                {s.title}
              </button>
            ))}
            <span className="text-[11px] text-gray-500">{plan.focus}</span>
          </div>
          <ol className="space-y-2">
            {plan.exercises.map((e) => {
              seen[e.pair] = (seen[e.pair] ?? 0) + 1;
              const tag = letters[e.pair] > 1 ? `${e.pair}${'abc'[seen[e.pair] - 1]}` : `${e.pair}`;
              const id = `${sheet}-${e.name}`;
              return (
                <li key={id} className="rounded-lg border border-edge bg-void/50">
                  <button type="button" onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))} className="flex w-full items-start gap-3 px-3 py-2 text-left">
                    <span className="num mt-0.5 w-6 shrink-0 text-xs font-bold text-cyan">{tag}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-gray-100">{e.name}{e.optional && <span className="ml-2 rounded border border-edge px-1 text-[10px] font-normal text-gray-500">facoltativo</span>}</span>
                      <span className="block text-[11px] text-gray-500">{e.muscles}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="num block text-xs font-semibold text-gray-200">{e.sets}</span>
                      <span className="block text-[10px] text-gray-500">{e.load}</span>
                    </span>
                    <ChevronDown size={14} className={`mt-1 shrink-0 text-gray-500 transition ${open[id] ? 'rotate-180' : ''}`} />
                  </button>
                  {open[id] && (
                    <div className="border-t border-edge px-3 pb-3 pt-2 text-xs leading-relaxed text-gray-300">
                      <p>{e.how}</p>
                      <div className="mt-2 text-[10px] uppercase tracking-[0.16em] text-gray-500">Livelli · passa al successivo quando chiudi tutte le serie al massimo delle ripetizioni</div>
                      <ol className="mt-1 space-y-0.5">
                        {e.levels.map((l, i) => <li key={l}><b className="num text-cyan">{i + 1}.</b> {l}</li>)}
                      </ol>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-[11px] text-gray-500">Stesso numero = coppia: alterna una serie dell’uno e una dell’altro. Tocca un esercizio per esecuzione e livelli.</p>
        </div>
        <div className="space-y-3">
          <div className="rounded-lg border border-cyan/30 bg-cyan/5 p-3 text-xs text-gray-300">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan">Quando farle</div>
            Il tuo lungo cade di solito di <b className="text-gray-100">{longDay}</b>: Scheda A di <b className="text-gray-100">{dayAt(1)}</b> o <b className="text-gray-100">{dayAt(2)}</b>, Scheda B di <b className="text-gray-100">{dayAt(3)}</b> o <b className="text-gray-100">{dayAt(4)}</b>. Mai nelle 48 ore prima del lungo.
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-gray-300">
            {GYM_RULES.map((r) => <li key={r.title}><b className="text-gray-100">{r.title}.</b> {r.text}</li>)}
          </ul>
          <button type="button" onClick={() => setShowChanges((v) => !v)} className="flex items-center gap-1 text-[11px] text-cyan hover:underline">
            <ChevronDown size={12} className={`transition ${showChanges ? 'rotate-180' : ''}`} />Cosa è cambiato rispetto alla tua scheda
          </button>
          {showChanges && (
            <ul className="space-y-1.5 text-[11px] leading-relaxed text-gray-400">
              {GYM_CHANGES.map((c) => <li key={c}>• {c}</li>)}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

function HybridCard({ a }) {
  const conflicts = a.strength.conflicts;
  return (
    <Card title="Hybrid Interference Monitor" subtitle="Carico cardiovascolare (TRIMP) vs neuromuscolare (sRPE/4) per settimana · conflitti di recupero" icon={GitCompareArrows} insightKey="hybrid" className="lg:col-span-2">
      <TimeChart rows={a.strength.weekly} height={210} xFormat={(d) => `sett ${fmtDay(d)}`} right={{ label: 'km' }}
        series={[
          { key: 'cardio', label: 'Carico cardio', type: 'bar', color: C.cyan },
          { key: 'nm', label: 'Carico neuromuscolare', type: 'bar', color: C.violet },
          { key: 'km', label: 'km corsa', axis: 'right', color: C.amber, dots: true },
        ]} />
      <Legend items={[{ label: 'Cardio (TRIMP)', color: C.cyan }, { label: 'Neuromuscolare (sRPE/4)', color: C.violet }, { label: 'km/settimana', color: C.amber }]} />
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-gray-500"><AlertTriangle size={12} className="text-amber" />Conflitti di recupero ({conflicts.length})</div>
        {conflicts.length ? (
          <ul className="scrollbar-thin max-h-44 space-y-1.5 overflow-y-auto text-xs">
            {conflicts.slice(0, 12).map((c, i) => (
              <li key={i} className={`flex flex-wrap items-center gap-x-2 rounded border-l-2 bg-void/50 px-3 py-1.5 ${c.severity === 'high' ? 'border-crimson' : 'border-amber'}`}>
                <span className="num text-gray-500">{fmtDay(c.date)}</span>
                {c.kind === 'leg→run' ? (
                  <span className="text-gray-300"><b className="text-violet">{c.strength.name}</b> → {c.gapH} h dopo → <b className="text-cyan">{c.run.name}</b> {c.run.hard ? '(qualità)' : '(lungo)'}</span>
                ) : (
                  <span className="text-gray-300"><b className="text-cyan">{c.run.name}</b> → {c.gapH} h dopo → <b className="text-violet">{c.strength.name}</b></span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-emerald">Nessun leg day seguito da qualità/lungo entro 48 h. Ottima pianificazione.</p>
        )}
      </div>
    </Card>
  );
}

function BalanceCard({ a }) {
  return (
    <Card title="Hybrid Balance · 7 giorni" subtitle="50 = in linea con la media delle ultime 4 settimane" icon={RadarIcon} info="balance">
      <div className="flex justify-center"><Radar axes={a.strength.radar} size={290} /></div>
      <p className="mt-2 text-[11px] leading-relaxed text-gray-500">Carichi normalizzati sul cronico (×50), intensità = % tempo Z4-5 ×2.5, freschezza = 50 + 1.5×TSB.</p>
    </Card>
  );
}

function VolumeCard({ a, setOverrides }) {
  const s = a.strength;
  const setOverride = (id, patch) => setOverrides((o) => ({ ...o, [id]: { ...o[id], ...patch } }));
  return (
    <Card title="Volume & Tonnellaggio" subtitle="Sessioni di forza registrate dall’orologio · RPE e focus modificabili" icon={Scale} insightKey="volume" className="lg:col-span-3">
      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Kpi label="Sessioni" value={a.totals.strength} sub={`${fmt(s.perWeek, 1)}/settimana`} />
        <Kpi label="Tonnellaggio" value={fmt(s.tonnage)} unit="kg" />
        <Kpi label="RPE medio" value={fmt(s.avgRpe, 1)} tone={(s.avgRpe ?? 0) >= 8.5 ? 'warn' : undefined} />
        <Kpi label="Quota NM" value={fmt(s.nmShare)} unit="%" sub="del carico totale" />
        <Kpi label="Conflitti" value={s.conflicts.length} tone={s.conflicts.length ? 'warn' : 'good'} />
      </div>
      <TimeChart rows={s.weekly} height={170} xFormat={(d) => `sett ${fmtDay(d)}`} left={{ label: 'kg' }} right={{ min: 0, label: 'sedute' }}
        series={[
          { key: 'tonnage', label: 'Tonnellaggio', type: 'bar', color: C.violet, format: (v) => `${fmt(v)} kg` },
          { key: 'sessions', label: 'Sedute', axis: 'right', color: C.emerald, dots: true },
        ]} />
      <div className="scrollbar-thin mt-4 max-h-80 overflow-auto">
        <table className="w-full min-w-[680px] text-xs">
          <thead className="sticky top-0 bg-panel text-left text-[10px] uppercase tracking-wider text-gray-500">
            <tr><th className="py-2">Data</th><th>Sessione</th><th>Durata</th><th>FC</th><th>kcal</th><th>Volume</th><th>RPE</th><th>Focus</th></tr>
          </thead>
          <tbody className="num text-gray-300">
            {s.sessions.map((x) => (
              <tr key={x.id} className="border-t border-edge">
                <td className="py-1.5">{fmtDay(x.date)}</td>
                <td className="font-sans">{x.name}</td>
                <td>{fmtDuration(x.duration)}</td>
                <td>{fmt(x.avgHr)}</td>
                <td>{fmt(x.calories)}</td>
                <td>{x.strength?.volumeKg ? `${fmt(x.strength.volumeKg)} kg` : '—'}</td>
                <td>
                  <select className="rounded border border-edge bg-void px-1 py-0.5" value={x.rpe ?? ''} onChange={(e) => setOverride(x.id, { rpe: e.target.value ? Number(e.target.value) : undefined })}>
                    <option value="">—</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </td>
                <td>
                  <select className="rounded border border-edge bg-void px-1 py-0.5 font-sans" value={x.strength?.focus ?? ''} onChange={(e) => setOverride(x.id, { focus: e.target.value || undefined })}>
                    <option value="">N/D</option>
                    {FOCUS_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {!s.sessions.length && <tr><td colSpan={8} className="py-6 text-center font-sans text-gray-600">Nessuna sessione di forza nel periodo</td></tr>}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export function StrengthTab({ a, setOverrides, overrides }) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <GymPlanCard a={a} />
      <HybridCard a={a} />
      <BalanceCard a={a} />
      <VolumeCard a={a} overrides={overrides} setOverrides={setOverrides} />
      <AIBox title="AI Hybrid Strategist" icon={Dumbbell} task="hybrid" heuristic={hybridText} className="lg:col-span-3" />
    </div>
  );
}
