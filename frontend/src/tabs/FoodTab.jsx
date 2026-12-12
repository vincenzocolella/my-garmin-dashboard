import { useEffect, useMemo, useState } from 'react';
import { Apple, ChevronLeft, ChevronRight, Cloud, CloudOff, Cpu, Loader2, Pencil, Plus, RotateCcw, Scale, Sparkles, Star, Trash2, TrendingDown, UtensilsCrossed, X } from 'lucide-react';
import { C, TimeChart } from '../components/charts/Charts';
import { Button, Card, Kpi, Legend, TONE, useAI } from '../components/ui';
import { aiTime, cachedAI, dataFingerprint, storeAI } from '../lib/ai';
import { analyzeDay, analyzePeriod, bodyOf, GOALS, mealForNow, MEALS, nutritionText, parseMealText, useFoodDiary } from '../lib/food';
import { useStored } from '../lib/settings';
import { addDays, fmt, fmtWeekday, isNum, signed } from '../lib/util';

const input = 'rounded-md border border-edge bg-void px-2 py-1 text-xs text-gray-100 focus:border-cyan/60 focus:outline-none';
const NUM_FIELDS = [['kcal', 'kcal'], ['protein', 'P'], ['carbs', 'C'], ['fat', 'G'], ['fiber', 'F']];

function SyncBadge({ remote, onSync }) {
  const map = {
    ok: { icon: Cloud, cls: 'text-emerald', text: 'Sincronizzato' },
    syncing: { icon: Loader2, cls: 'text-amber', text: 'Sincronizzo…', spin: true },
    error: { icon: CloudOff, cls: 'text-crimson', text: 'Non sincronizzato: riprovo al prossimo avvio' },
    unconfigured: { icon: CloudOff, cls: 'text-amber', text: 'Solo su questo dispositivo: archivio non configurato' },
    off: { icon: CloudOff, cls: 'text-gray-500', text: 'Solo su questo dispositivo' },
  };
  const m = map[remote.status] ?? map.off;
  const Icon = m.icon;
  return (
    <button type="button" onClick={onSync} title={remote.error || 'Sincronizza ora'} className={`flex items-center gap-1.5 rounded-md border border-edge px-2 py-1 text-[11px] ${m.cls}`}>
      <Icon size={12} className={m.spin ? 'animate-spin' : ''} /> {m.text}
    </button>
  );
}

function ItemRow({ item, onSave, onRemove }) {
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState(item);
  useEffect(() => setDraft(item), [item]);
  if (edit) {
    return (
      <li className="flex flex-wrap items-center gap-1.5 py-1.5">
        <input className={`${input} w-40`} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <input className={`${input} w-20`} value={draft.qty ?? ''} placeholder="quantità" onChange={(e) => setDraft({ ...draft, qty: e.target.value })} />
        {NUM_FIELDS.map(([k, l]) => (
          <label key={k} className="flex items-center gap-1 text-[10px] text-gray-500">{l}
            <input className={`${input} w-14`} type="number" min="0" value={draft[k] ?? 0} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) || 0 })} />
          </label>
        ))}
        <Button variant="primary" onClick={() => { onSave(draft); setEdit(false); }}>Salva</Button>
        <Button onClick={() => { setDraft(item); setEdit(false); }}>Annulla</Button>
      </li>
    );
  }
  return (
    <li className="flex items-center gap-2 py-1.5 text-xs">
      <span className="min-w-0 flex-1 truncate text-gray-200">{item.name}{item.qty && <span className="text-gray-500"> · {item.qty}</span>}</span>
      <span className="num w-14 text-right font-semibold text-gray-100">{fmt(item.kcal)}</span>
      <span className="num hidden w-28 text-right text-[10px] text-gray-500 sm:inline">P {fmt(item.protein)} · C {fmt(item.carbs)} · G {fmt(item.fat)}</span>
      <button type="button" onClick={() => setEdit(true)} className="text-gray-500 hover:text-cyan" aria-label="Modifica"><Pencil size={12} /></button>
      <button type="button" onClick={onRemove} className="text-gray-500 hover:text-crimson" aria-label="Elimina"><Trash2 size={12} /></button>
    </li>
  );
}

function AddFood({ diary, date, available }) {
  const ai = useAI();
  const [meal, setMeal] = useState(mealForNow);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const analyze = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await parseMealText(ai.settings, text);
      if (!res.items.length) throw new Error('Non ho riconosciuto alimenti: prova a descriverli meglio (es. “80 g di pasta al pomodoro”).');
      setPreview(res);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  const manual = () => setPreview({ items: [{ name: text.trim() || 'alimento', qty: '', kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }], note: 'Inserimento manuale: completa i valori.' });
  const confirm = () => {
    diary.addItems(date, meal, preview.items, available ? 'ai' : 'manual');
    setPreview(null);
    setText('');
  };
  const setItem = (i, patch) => setPreview((p) => ({ ...p, items: p.items.map((x, k) => (k === i ? { ...x, ...patch } : x)) }));
  return (
    <div className="rounded-lg border border-edge bg-void/40 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select className={input} value={meal} onChange={(e) => setMeal(e.target.value)}>
          {MEALS.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
        </select>
        <span className="text-[11px] text-gray-500">Descrivi cosa hai mangiato, anche a parole</span>
      </div>
      <textarea className={`${input} mt-2 h-20 w-full resize-y text-[13px]`} value={text} onChange={(e) => setText(e.target.value)}
        placeholder="es. 80 g di pasta al pomodoro con parmigiano, insalata con un cucchiaio d’olio, una mela" />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant={available ? 'primary' : 'ghost'} onClick={analyze} disabled={!available || !text.trim() || loading} title={available ? '' : 'Configura un provider AI nelle impostazioni'}>
          {loading ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}{loading ? 'Calcolo…' : 'Calcola con AI'}
        </Button>
        <Button onClick={manual}><Plus size={12} />A mano</Button>
      </div>
      {error && <p className="mt-2 text-xs text-crimson">{error}</p>}
      {preview && (
        <div className="mt-3 rounded-md border border-cyan/30 bg-cyan/5 p-2.5">
          <div className="mb-1 text-[10px] uppercase tracking-[0.16em] text-cyan">Controlla e aggiungi a {MEALS.find((m) => m.key === meal)?.label.toLowerCase()}</div>
          <ul className="space-y-1.5">
            {preview.items.map((it, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <input className={`${input} w-40`} value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
                <input className={`${input} w-20`} value={it.qty} placeholder="quantità" onChange={(e) => setItem(i, { qty: e.target.value })} />
                {NUM_FIELDS.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-1 text-[10px] text-gray-500">{l}
                    <input className={`${input} w-14`} type="number" min="0" value={it[k]} onChange={(e) => setItem(i, { [k]: Number(e.target.value) || 0 })} />
                  </label>
                ))}
                <button type="button" onClick={() => setPreview((p) => ({ ...p, items: p.items.filter((_, k) => k !== i) }))} className="text-gray-500 hover:text-crimson" aria-label="Togli"><X size={13} /></button>
              </li>
            ))}
          </ul>
          {preview.note && <p className="mt-1.5 text-[11px] text-gray-500">{preview.note}</p>}
          <div className="mt-2 flex gap-2">
            <Button variant="primary" onClick={confirm} disabled={!preview.items.length}>Aggiungi ({fmt(preview.items.reduce((t, x) => t + (x.kcal || 0), 0))} kcal)</Button>
            <Button onClick={() => setPreview(null)}>Annulla</Button>
          </div>
        </div>
      )}
      {diary.food.favorites.length > 0 && (
        <div className="mt-3">
          <div className="mb-1 text-[10px] uppercase tracking-[0.16em] text-gray-500">Preferiti · un tocco per aggiungerli a {MEALS.find((m) => m.key === meal)?.label.toLowerCase()}</div>
          <div className="flex flex-wrap gap-1.5">
            {diary.food.favorites.map((f) => (
              <span key={f.id} className="flex items-center gap-1 rounded-full border border-edge bg-void/60 pl-2.5 pr-1 text-[11px] text-gray-300">
                <button type="button" onClick={() => diary.addItems(date, meal, f.items, 'favorite')} className="py-1 hover:text-cyan">
                  <Star size={10} className="mr-1 inline text-amber" />{f.name} <span className="num text-gray-500">{fmt(f.items.reduce((t, x) => t + (x.kcal || 0), 0))}</span>
                </button>
                <button type="button" onClick={() => diary.removeFavorite(f.id)} className="rounded-full p-0.5 text-gray-600 hover:text-crimson" aria-label={`Elimina ${f.name}`}><X size={10} /></button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function DayCard({ a, diary, date, setDate, day, available }) {
  const byMeal = MEALS.map((m) => ({ ...m, items: day.items.filter((i) => i.meal === m.key) }));
  const saveFav = (meal) => {
    const name = window.prompt('Nome del preferito', `${meal.label} tipo`);
    if (name?.trim()) diary.saveFavorite(name.trim(), meal.items);
  };
  return (
    <Card title="Pasti" subtitle="Scrivi cosa mangi: l’AI calcola calorie e macro, tu controlli e confermi" icon={UtensilsCrossed} info="foodDiary" className="lg:col-span-2"
      actions={<SyncBadge remote={diary.remote} onSync={diary.sync} />}>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => setDate(addDays(date, -1))} className="rounded-md border border-edge p-1 text-gray-400 hover:text-cyan" aria-label="Giorno prima"><ChevronLeft size={14} /></button>
        <span className="num min-w-28 text-center text-sm font-semibold text-gray-100">{date === a.today ? 'Oggi' : fmtWeekday(date)}</span>
        <button type="button" onClick={() => setDate(addDays(date, 1))} disabled={date >= a.today} className="rounded-md border border-edge p-1 text-gray-400 hover:text-cyan disabled:opacity-30" aria-label="Giorno dopo"><ChevronRight size={14} /></button>
        {date !== a.today && <button type="button" onClick={() => setDate(a.today)} className="text-[11px] text-cyan hover:underline">torna a oggi</button>}
      </div>
      <AddFood diary={diary} date={date} available={available} />
      <div className="mt-4 space-y-3">
        {byMeal.map((m) => (
          <div key={m.key}>
            <div className="flex items-baseline justify-between border-b border-edge pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-400">{m.label}</span>
              <span className="flex items-center gap-2">
                {m.items.length > 0 && <button type="button" onClick={() => saveFav(m)} className="text-[10px] text-gray-500 hover:text-amber" title="Salva come preferito"><Star size={11} className="inline" /> salva</button>}
                <span className="num text-xs text-gray-300">{fmt(m.items.reduce((t, x) => t + (x.kcal || 0), 0))} kcal</span>
              </span>
            </div>
            {m.items.length ? (
              <ul className="divide-y divide-edge/60">
                {m.items.map((it) => <ItemRow key={it.id} item={it} onSave={(d) => diary.updateItem(date, it.id, d)} onRemove={() => diary.removeItem(date, it.id)} />)}
              </ul>
            ) : <p className="py-1.5 text-[11px] text-gray-600">niente</p>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function Bar({ label, value, target, unit = 'g', color, min }) {
  const pct = isNum(target) && target > 0 ? Math.min(100, (value / target) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-[11px]"><span className="text-gray-400">{label}</span><span className="num text-gray-200">{fmt(value)}{isNum(target) && <span className="text-gray-500"> / {min ? '≥ ' : ''}{fmt(target)} {unit}</span>}</span></div>
      <div className="mt-0.5 h-1.5 rounded-full bg-edge"><div className="h-1.5 rounded-full" style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  );
}

function BalanceCard({ day, body, goal, setGoal }) {
  const t = day.target;
  const left = isNum(t.kcal) ? t.kcal - day.eaten.kcal : null;
  const pct = isNum(t.kcal) && t.kcal > 0 ? Math.min(100, (day.eaten.kcal / t.kcal) * 100) : 0;
  const barColor = day.overBurned ? C.crimson : day.overTarget ? C.amber : C.emerald;
  return (
    <Card title="Bilancio del giorno" subtitle={`${t.type.label} · ${t.type.note}`} icon={Scale} info="foodBalance">
      <div className="flex items-end justify-between">
        <div>
          <div className="num text-3xl font-bold text-gray-100">{fmt(day.eaten.kcal)}<span className="ml-1 text-sm font-normal text-gray-500">/ {fmt(t.kcal)} kcal</span></div>
          <div className={`text-xs ${isNum(left) && left < 0 ? 'text-amber' : 'text-gray-400'}`}>{isNum(left) ? (left >= 0 ? `ne restano ${fmt(left)}` : `${fmt(-left)} oltre il target`) : 'target non disponibile'}</div>
        </div>
        <select className={input} value={goal} onChange={(e) => setGoal(e.target.value)} title="Obiettivo">
          {Object.entries(GOALS).map(([k, g]) => <option key={k} value={k}>{g.label}</option>)}
        </select>
      </div>
      <div className="mt-2 h-2.5 rounded-full bg-edge"><div className="h-2.5 rounded-full transition-all" style={{ width: `${pct}%`, background: barColor }} /></div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Kpi label={t.expenditure.final ? 'Consumate' : 'Consumate finora'} value={fmt(t.expenditure.final ? t.expenditure.total : t.expenditure.soFar)} unit="kcal" sub={t.expenditure.final ? (t.expenditure.estimated ? 'stima: basale + attività' : 'da Garmin') : `stima fine giornata ${fmt(t.expenditure.total)}`} />
        <Kpi label="Deficit previsto" value={t.deficit > 0 ? fmt(t.deficit) : t.deficit < 0 ? `+${fmt(-t.deficit)}` : '0'} unit="kcal" sub={t.deficit === 0 && goal === 'lose' ? 'sospeso per l’allenamento' : GOALS[goal].label.toLowerCase()} />
      </div>
      {day.verdict && <p className={`mt-3 rounded-md border-l-2 ${TONE[day.verdict.tone].border} bg-void/60 px-3 py-2 text-xs text-gray-300`}>{day.verdict.text}</p>}
      <div className="mt-3 space-y-2">
        <Bar label="Proteine" value={day.eaten.protein} target={t.protein} color={C.violet} />
        <Bar label="Carboidrati" value={day.eaten.carbs} target={t.carbs} color={C.amber} />
        <Bar label="Grassi" value={day.eaten.fat} target={t.fat} color={C.cyan} min />
        <Bar label="Fibre" value={day.eaten.fiber} target={t.fiber} color={C.emerald} min />
      </div>
      <p className="mt-2 text-[10px] text-gray-600">{isNum(body.weightKg) ? `Su ${fmt(body.weightKg, 1)} kg` : 'Peso non disponibile: inseriscilo qui sotto o nelle impostazioni'}{isNum(body.bmr) ? ` · metabolismo basale ${fmt(body.bmr)} kcal (${body.bmrSource})` : ''}</p>
    </Card>
  );
}

function PeriodCard({ a, period, diary }) {
  const [kg, setKg] = useState('');
  const rows = period.days.map((d) => ({ date: d.date, eaten: d.logged ? d.eaten.kcal : null, burned: d.target.expenditure.final ? d.target.expenditure.total : null, target: d.target.kcal }));
  return (
    <Card title="Andamento" subtitle={period.start > a.rangeStart ? `Mangiato contro consumato · dal ${period.start.slice(8)}/${period.start.slice(5, 7)}, primo giorno con pasti registrati` : `Mangiato contro consumato · ${a.rangeLabel}`} icon={TrendingDown} info="foodPeriod" className="lg:col-span-3">
      <div className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
        <Kpi label="Giorni registrati" value={`${period.logged}/${period.span}`} />
        <Kpi label="Mangiate (media)" value={fmt(period.avgEaten)} unit="kcal" />
        <Kpi label="Consumate (media)" value={fmt(period.avgBurned)} unit="kcal" />
        <Kpi label="Bilancio medio" value={signed(period.avgBalance)} unit="kcal" tone={isNum(period.avgBalance) ? (period.avgBalance > 0 ? 'bad' : period.avgBalance < -800 ? 'warn' : 'good') : undefined} />
        <Kpi label="Peso stimato" value={isNum(period.estKg) ? `${signed(period.estKg, 1)}` : '—'} unit="kg" sub="dal bilancio dei giorni registrati" />
        <Kpi label="Oltre il consumo" value={period.overBurned} unit="giorni" tone={period.overBurned ? 'warn' : undefined} sub={`${period.overTarget} oltre il target`} />
        <Kpi label="Proteine ok" value={fmt(period.proteinOkPct)} unit="%" tone={isNum(period.proteinOkPct) ? (period.proteinOkPct >= 70 ? 'good' : 'warn') : undefined} sub="dei giorni registrati" />
      </div>
      <TimeChart rows={rows} height={220} left={{ label: 'kcal' }}
        series={[
          { key: 'eaten', label: 'Mangiate', type: 'bar', color: C.emerald, format: (v) => `${fmt(v)} kcal` },
          { key: 'burned', label: 'Consumate', type: 'bar', color: C.slate, opacity: 0.6, format: (v) => `${fmt(v)} kcal` },
          { key: 'target', label: 'Target', color: C.amber, dash: '4 3', width: 1.5, format: (v) => `${fmt(v)} kcal` },
        ]}
        barColor={(r, s) => (s?.key === 'eaten' && isNum(r.burned) && r.eaten > r.burned ? C.crimson : undefined)}
        emptyText="Nessun pasto registrato nel periodo" />
      <Legend items={[{ label: 'Mangiate', color: C.emerald }, { label: 'Consumate (Garmin)', color: C.slate }, { label: 'Target', color: C.amber }]} />
      <div className="mt-4 grid gap-4 border-t border-edge pt-3 lg:grid-cols-3">
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-[0.16em] text-gray-500">Peso</div>
          <div className="flex items-center gap-2">
            <input className={`${input} w-24`} type="number" step="0.1" min="30" max="200" value={kg} onChange={(e) => setKg(e.target.value)} placeholder="kg oggi" />
            <Button onClick={() => { if (Number(kg) > 30) { diary.addWeight(a.today, Number(kg)); setKg(''); } }} disabled={!(Number(kg) > 30)}><Plus size={12} />Registra</Button>
          </div>
          <p className="mt-2 text-[11px] text-gray-500">{isNum(period.weightTrendWeek) ? `Tendenza: ${signed(period.weightTrendWeek, 2)} kg a settimana. Un calo di 0,2–0,5 kg a settimana è quello che non pesa sugli allenamenti.` : 'Pesati 2-3 volte a settimana, al mattino, per vedere la tendenza.'}</p>
        </div>
        <div className="lg:col-span-2">
          <TimeChart rows={period.weights} height={120} left={{ label: 'kg', format: (v) => fmt(v, 1) }} series={[{ key: 'kg', label: 'Peso', color: C.violet, dots: true, format: (v) => `${fmt(v, 1)} kg` }]} emptyText="Nessuna pesata nel periodo" />
        </div>
      </div>
    </Card>
  );
}

function NutritionCoach({ a, day, period, body }) {
  const ai = useAI();
  const foodCtx = useMemo(() => ({
    giorno: day.date,
    tipo_giorno: day.target.type.label,
    mangiato: day.eaten,
    target: { kcal: day.target.kcal, proteine: day.target.protein, carboidrati: day.target.carbs, grassi_min: day.target.fat, fibre: day.target.fiber, deficit: day.target.deficit },
    consumate: day.target.expenditure,
    alimenti: day.items.map((i) => `${i.meal}: ${i.name}${i.qty ? ` (${i.qty})` : ''} ${i.kcal} kcal`),
    periodo: { giorni_registrati: period.logged, media_mangiate: period.avgEaten, media_consumate: period.avgBurned, bilancio_medio: period.avgBalance, peso_stimato_kg: period.estKg, giorni_oltre_consumo: period.overBurned, proteine_ok_pct: period.proteinOkPct, tendenza_peso_kg_sett: period.weightTrendWeek },
    peso_kg: body.weightKg,
  }), [day, period, body]);
  const key = `nutrition:${dataFingerprint(a)}:${day.date}:${day.items.length}:${day.eaten.kcal}`;
  const [result, setResult] = useState(null);
  const [savedAt, setSavedAt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const hit = cachedAI(key);
    setResult(hit?.text ?? null);
    setSavedAt(aiTime(hit));
  }, [key]);
  const run = async () => {
    setLoading(true);
    setError('');
    try {
      const text = await ai.generate('nutrition', { food: foodCtx });
      storeAI(key, text);
      setResult(text);
      setSavedAt(aiTime({ at: new Date().toISOString() }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };
  return (
    <Card title="Nutrizionista" subtitle="Cosa dicono i tuoi pasti rispetto ad allenamenti, recupero e obiettivo" icon={Apple} className="lg:col-span-3"
      actions={<>
        {result && <Button onClick={() => setResult(null)}><Cpu size={12} />Euristica</Button>}
        <Button variant={ai.available ? 'primary' : 'ghost'} onClick={run} disabled={!ai.available || loading}>
          {loading ? <Loader2 size={12} className="animate-spin" /> : result ? <RotateCcw size={12} /> : <Sparkles size={12} />}{loading ? 'Analisi…' : result ? 'Rigenera' : 'Analizza con AI'}
        </Button>
      </>}>
      {error && <p className="mb-2 text-xs text-crimson">{error}</p>}
      <div className="whitespace-pre-wrap text-[13px] leading-relaxed text-gray-300">{result ?? nutritionText(day, period, body)}</div>
      <div className="mt-3 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-gray-600">
        {result ? <><Sparkles size={10} className="text-cyan" /> generato da AI{savedAt ? ` alle ${savedAt}` : ''} · non sostituisce un nutrizionista</> : <><Cpu size={10} /> motore euristico · non sostituisce un nutrizionista</>}
      </div>
    </Card>
  );
}

export function FoodTab({ a, settings, backendStatus, garminProfile }) {
  const ai = useAI();
  const conn = useMemo(() => ({ apiBase: settings.apiBase, appToken: settings.appToken }), [settings.apiBase, settings.appToken]);
  const diary = useFoodDiary(conn, { enabled: settings.dataSource === 'garmin', storageAvailable: Boolean(backendStatus?.storage) });
  const [goal, setGoal] = useStored('bio-os-food-goal', 'lose');
  const [date, setDate] = useState(a.today);
  const body = useMemo(() => bodyOf(a, diary.food, settings, garminProfile ?? {}), [a, diary.food, settings, garminProfile]);
  const day = useMemo(() => analyzeDay(a, diary.food, date, body, goal), [a, diary.food, date, body, goal]);
  const period = useMemo(() => analyzePeriod(a, diary.food, body, goal), [a, diary.food, body, goal]);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
      <DayCard a={a} diary={diary} date={date} setDate={setDate} day={day} available={ai.available} />
      <BalanceCard day={day} body={body} goal={goal} setGoal={setGoal} />
      <NutritionCoach a={a} day={day} period={period} body={body} />
      <PeriodCard a={a} period={period} diary={diary} />
    </div>
  );
}
