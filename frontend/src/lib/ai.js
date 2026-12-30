import { apiFetch } from './api';
import { fmtDuration, fmtH, fmtPace, round } from './util';
import { overtrainingRisk } from './insights';
import { GYM_LOAD, GYM_PLAN } from './gymPlan';
import { dailySummary } from './summary';

export const PROVIDERS = {
  backend: 'Backend FastAPI (Gemini su server)',
  gemini: 'Gemini (chiave nel browser)',
  openai: 'OpenAI (chiave nel browser)',
  heuristic: 'Solo motore euristico',
};

export function aiAvailable(settings, backendStatus) {
  switch (settings.aiProvider) {
    case 'backend': return Boolean(backendStatus?.ai);
    case 'gemini': return Boolean(settings.geminiKey);
    case 'openai': return Boolean(settings.openaiKey);
    default: return false;
  }
}

// --------------------------------------------------------------------- context
export function buildContext(a) {
  const intr = a.ans.intraday;
  const r = a.readiness;
  const p = a.pmc.latest;
  const loadByDate = new Map();
  a.activities.forEach((x) => loadByDate.set(x.date, (loadByDate.get(x.date) ?? 0) + x.pmcLoad));
  return {
    oggi: a.today,
    finestra: a.rangeLabel,
    sorgente: a.scenario ? `${a.source}:${a.scenario}` : a.source,
    profilo: { fc_max: a.profile.maxHr, fc_riposo: a.profile.restHr, vo2max: a.race.vo2max, bisogno_sonno_h: a.sleep.need },
    readiness: {
      scala: '75 = tua norma, ogni deviazione standard dalla tua baseline 60gg vale 15 punti',
      score: r.score, fascia: r.band.label, delta_vs_media30: r.delta, media_periodo: r.periodMean,
      componenti_0_100: { sistema_nervoso_40pct: r.autonomic, sonno_30pct: r.sleep, stress_ieri_15pct: r.stress, carico_allenamento_15pct: r.load },
      hrv_notte_z_ln: round(r.hrvZ, 2), hrv_7gg_in_unita_swc: round(r.hrv7Z, 2), hrv_7gg_ms: r.hrv7ms, zona_normale_hrv_ms: [round(r.hrvBase.swcLo), round(r.hrvBase.swcHi)], fc_riposo_delta: round(r.rhrDelta, 1), rapporto_fatica_forma: r.loadRatio,
    },
    oggi_vitali: { hrv_ms: a.latest.hrv, hrv_status: a.latest.hrvStatus, fc_riposo: a.latest.rhr, stress_medio: a.latest.stress, bb_max: a.latest.bbMax, bb_min: a.latest.bbMin, passi: a.latest.steps, respirazione_notte: a.latest.respiration ?? null, spo2_notte: a.latest.spo2 ?? null, sonno: fmtH(a.sleep.lastNight?.hours), sonno_score: a.sleep.lastNight?.score },
    longevity: {
      score: a.longevity.score, finestra_giorni: a.longevity.window, eta: a.longevity.age, sesso: a.longevity.sex, copertura_pct: a.longevity.coverage,
      componenti: a.longevity.parts.map((x) => ({ voce: x.label, peso_pct: x.weight, punteggio: x.score, valore: x.value, riferimento: x.ref })),
      leve_principali: a.longevity.levers.map((x) => x.label),
    },
    riepilogo: dailySummary(a).context,
    sonno: { media7: fmtH(a.sleep.avg7), debito7: fmtH(a.sleep.debt7), efficienza7_pct: a.sleep.efficiency7, deep7_pct: a.sleep.deepPct7, rem7_pct: a.sleep.remPct7, score7: a.sleep.score7, periodo: { media: fmtH(a.sleep.period.avg), score: a.sleep.period.score, efficienza_pct: a.sleep.period.efficiency, deep_pct: a.sleep.period.deepPct, rem_pct: a.sleep.period.remPct, notti_sotto_6h: `${a.sleep.period.shortNights}/${a.sleep.period.nights}` } },
    stress_energia_periodo: a.ans.period,
    sistema_nervoso_oggi: intr ? { stress_notturno: intr.nightStress, ricarica_bb_notte: intr.bbGain, stress_medio_veglia: intr.dayMean, finestre: intr.windows.map((w) => `${w.label} ${intr.rows[w.from].label}-${intr.rows[w.to].label}`) } : null,
    carico: p ? { ctl: p.ctl, atl: p.atl, tsb: p.tsb, acwr: p.acwr, zona_tsb: a.pmc.zone?.label, ramp_rate_ctl_sett: a.pmc.rampRate } : null,
    corsa: {
      km_settimana_4sett: a.race.weeklyKm,
      ef_trend_pct: a.efficiency.trendPct,
      decoupling_medio_pct: a.efficiency.avgDecoupling,
      zone_pct_z12_z3_z45: a.zones.pct,
      easy_troppo_veloci: `${a.zones.easyTooHard}/${a.zones.easyCount}`,
      previsioni_da_sforzo_reale: a.race.effort ? { riferimento: `${round(a.race.effort.km, 1)} km in ${fmtDuration(a.race.effort.time)} il ${a.race.effort.date}`, ...Object.fromEntries(a.race.predictions.map((x) => [x.label, fmtDuration(x.model)])) } : null,
      nota_vo2max: 'il VO2max Garmin sovrastima le prestazioni reali di questo atleta: non usarlo per stimare tempi di gara',
    },
    forza: {
      sedute_settimana: a.strength.perWeek,
      tonnellaggio_periodo_kg: a.strength.tonnage,
      rpe_medio: a.strength.avgRpe,
      quota_neuromuscolare_pct: a.strength.nmShare,
      conflitti: a.strength.conflicts.slice(0, 6).map((c) => `${c.date} ${c.strength.strength?.focus ?? 'forza'} → ${c.run.name} (${c.gapH} h)`),
    },
    scheda_palestra: { attrezzi: GYM_LOAD, sedute: GYM_PLAN.map((p) => `${p.title} (${p.focus}): ${p.exercises.map((e) => `${e.name} ${e.sets}`).join(', ')}`), progressione: 'aumenta il peso quando chiudi tutte le serie al massimo delle ripetizioni; gambe ridotte di proposito (corre già molto), addominali liberi a fine seduta' },
    rischio_overtraining_0_100: overtrainingRisk(a),
    sonno_regolarita: { letto_medio: a.sleep.bedtimeAvg, sveglia_media: a.sleep.wakeAvg, sd_letto_min: a.sleep.bedtimeSdMin, sd_sveglia_min: a.sleep.wakeSdMin, corr_sonno_hrv: a.sleep.sleepHrvCorr, hrv_ms_per_ora_sonno: a.sleep.hrvPerHour, notti_sotto_6h_14gg: a.sleep.shortNights14 },
    malesseri: {
      attivo_ora: a.illness.current.active,
      segnali_oggi: a.illness.current.today?.signals,
      giorni_analizzati: a.illness.stats.daysScanned,
      episodi: a.illness.episodes.slice(0, 8).map((e) => ({ dal: e.start, al: e.end, giorni: e.days, tipo: e.label, confidenza: e.confidence, fc_riposo_max_delta: e.markers.rhr, hrv_min_pct: e.markers.hrv, respirazione_max_delta: e.markers.resp, carico_prima_x: e.loadRatio, sonno_prima_delta: fmtH(e.sleepBefore, { signed: true }), sedute_dure_durante: e.hardDuring.length, rientro_giorni: e.recoveryDays })),
    },
    piano_mezza: planContext(a.plan),
    zone_fc: { fonte: a.hrZoneCfg.label, zone_bpm: a.hrZoneCfg.ranges.map(([lo, hi], i) => `Z${i + 1} ${lo}-${hi}`) },
    serie_giornaliere: {
      colonne: ['data', 'hrv', 'fc_riposo', 'sonno', 'sonno_score', 'stress', 'bb_max', 'carico'],
      righe: a.hrvRhr.map((d, i) => {
        const s = a.sleep.rows[i];
        const day = a.ans.daily[i];
        return [d.date, d.hrv, d.rhr, fmtH(s?.total), s?.score, day?.stress, day?.bbMax, round(loadByDate.get(d.date) ?? 0)];
      }),
    },
    attivita: a.activities
      .filter((x) => x.date >= a.rangeStart)
      .slice(-30)
      .map((x) => ({
        data: x.date, tipo: x.kind, nome: x.name,
        km: x.distance ? round(x.distance / 1000, 2) : undefined,
        min: round(x.duration / 60), passo: x.pace ? fmtPace(x.pace) : undefined,
        fc: x.avgHr, fc_max: x.maxHr, cadenza: x.cadence ?? undefined,
        te: x.aerobicTE != null ? `${x.aerobicTE}/${x.anaerobicTE}` : undefined,
        decoupling: x.decoupling ?? undefined, rpe: x.rpe ?? undefined,
        focus: x.strength?.focus ?? undefined, volume_kg: x.strength?.volumeKg ?? undefined,
        carico: round(x.pmcLoad),
      })),
  };
}

function planContext(p) {
  const brief = (s) => ({ id: s.id, tipo: s.type, titolo: s.title, km: s.targetKm, ritmo: s.pace, fc: s.hr, facoltativa: s.optional, stato: s.state, corsa_abbinata: s.match ? { data: s.match.run.date, km: round(s.match.run.distance / 1000, 2), passo: fmtPace(s.match.run.pace), fc: s.match.run.avgHr, punteggio: s.match.score } : null, note: s.compliance?.notes.map((n) => n.text) });
  return {
    obiettivo: 'mezza maratona del 4 aprile 2027: obiettivi A 1:50, B 1:54, C 1:59. Si parte dalla C: blocchi a ritmo gara, soglia e ripetute usano i ritmi dell’obiettivo attuale; ai controlli (sett. 7, 11, 19), valutati dalla FC media degli ultimi km del blocco e mai dallo sforzo percepito, si sale con FC ≤ 173 (e blocco al ritmo obiettivo), si resta con 174–180, si scende con ≥ 181 (la FC ottica ha ±3-5 bpm di errore: non trarre conclusioni da differenze di pochi battiti); il test 10 km (sett. 17) fissa l’obiettivo (≤ 49:30 A, ≤ 51:30 B). 2 uscite obbligatorie a settimana (qualità + lungo) + 1 facoltativa facile, meno importante; dal 19 gennaio al 7 febbraio vacanza in Messico senza corsa (settimane 12–14), poi ripresa graduale',
    ritmi_obiettivo_attuale: { ritmo_gara: fmtPace(p.paces.RP), soglia: fmtPace(p.paces.T), ripetute: fmtPace(p.paces.I) },
    cambi_obiettivo: p.goalHistory,
    settimana: `${p.weekNo}/${p.totalWeeks}`, fase: p.current.phaseTitle, tag: p.current.tag ?? null,
    obiettivo_attuale: p.goal, ritmo_gara_garmin: p.goalPace,
    aderenza_pct: p.adherence, chiavi_fatte: p.keyDone, chiavi_parziali: p.keyPartial, chiavi_saltate: p.keyMissed, saltate_di_fila: p.consecutiveMissed,
    questa_settimana: p.current.sessions.map(brief),
    sessioni_fatte_in_anticipo: (p.early ?? []).map((s) => ({ settimana: s.week, titolo: s.title, data: s.match?.run.date })),
    chiave_da_recuperare: p.recovery ? { ...brief(p.recovery), settimana: p.recovery.week, recuperabile_fino_al: p.recovery.recoverUntil, recuperata_in_ritardo: Boolean(p.recovery.match?.late) } : null,
    settimana_scorsa: p.weeks.find((w) => w.week === p.weekNo - 1)?.sessions.map(brief) ?? [],
    prossima_settimana: p.weeks.find((w) => w.week === p.weekNo + 1)?.sessions.map((s) => ({ titolo: s.title, desc: s.desc, km: s.targetKm, facoltativa: s.optional })) ?? [],
    consiglio_facoltativa: p.optionalAdvice?.text ?? null,
    controlli: p.gates.map((g) => ({ settimana: g.week, quando: g.when, esito: g.grade, dettaglio: g.detail })),
    abitudini: { giorno_lungo: p.habits.longDayName, leg_day: p.habits.legDays, leg_day_nelle_48h_prima_del_lungo: p.habits.legClash },
    fc_riposo_allarme_3gg: p.rhrAlarm,
  };
}

// --------------------------------------------------------------------- prompts
const BASE = `Sei l’assistente di Garmin Dashboard, esperto di dati Garmin, fisiologia dello sport e allenamento di corsa e forza.
Rispondi SEMPRE in italiano. Basati solo sui dati JSON forniti: se un dato manca dillo, non inventarlo.
Cita numeri precisi (con unità). Scrivi sempre le durate in ore e minuti (es. 7h10, 45 min), mai in ore decimali. Non fare diagnosi mediche: se i dati suggeriscono un problema di salute, consiglia di consultare un medico.
Formato: testo semplice, elenchi con "•", niente markdown con asterischi o titoli con #.`;

// One voice (merge of the former analyst, drill sergeant and strategist)
const STYLE = 'Stile: coach esperto e diretto. Analitico ma comprensibile: pochi numeri ben scelti, sempre spiegati in parole semplici. Onesto anche quando i dati non sono buoni, senza sarcasmo né giri di parole. Collega le scelte di oggi ai risultati di lungo periodo (mezza maratona, salute, prevenzione degli infortuni). Consigli concreti, in ordine di priorità.';

const TASKS = {
  judge: 'AI LIFE & BODY JUDGE: dai un giudizio d’insieme su salute, recupero, sonno, stress e allenamento (piano mezza compreso) ragionando sulle cause. Collega i dati tra loro invece di elencarli (es. recupero in calo con carico stabile → la fatica viene da sonno o stress; corse facili troppo veloci → fatica senza base). Pochissimi numeri: al massimo 2-3, solo se decisivi; mai elenchi di valori, z-score o sigle non spiegate. La FC ottica dell’orologio sbaglia di qualche battito: non trarre conclusioni da differenze minime. Struttura: una frase di verdetto; "Il quadro:" 2-3 punti di analisi causa-effetto; "Cosa funziona:" 1-2 punti; "Cosa cambierei:" 2-3 consigli concreti; "Oggi:" la sessione o il riposo ideale e perché. Massimo 230 parole.',
  summary: 'COME STAI: racconta il mio stato complessivo come farebbe una persona esperta che conosce bene i miei dati, in modo interpretativo e poco tecnico. Usa soprattutto "riepilogo" (ieri, stanotte, oggi_finora, settimana) e il resto dei dati come contesto. Focus su salute, sonno, stress, energia e recupero; nomina l’allenamento solo se spiega qualcosa. Niente sigle (HRV, TSB, ACWR, z-score) senza tradurle in parole semplici, pochi numeri e solo quelli che contano. Struttura: una frase di sintesi; "Ieri:" (giornata e come si è chiusa); "Stanotte:"; "Oggi:" SOLO se riepilogo.oggi_disponibile è true, altrimenti non nominare la giornata di oggi oltre al risveglio; "Settimana:" (tendenze e cosa le spiega); "Per oggi:" 2-3 consigli pratici di stile di vita. Massimo 230 parole. ',
  sleep: 'AI SLEEP COACH: analizza architettura del sonno (profondo, REM, veglia), debito, regolarità degli orari, legame tra ore di sonno e HRV, effetto di allenamenti serali e stress notturno. Chiudi con prescrizioni concrete e personalizzate (orario di letto preciso calcolato dalla sveglia media). Massimo 230 parole.',
  illness: 'AI HEALTH DETECTIVE: analizza gli episodi di malessere rilevati (malattia, sovraccarico, debito di sonno, stress), il loro contesto (carico e sonno prima, allenamenti durante, tempi di rientro) e lo stato attuale. Individua i trigger ricorrenti e dai un protocollo di prevenzione e di rientro. Ricorda che è un’analisi statistica e non una diagnosi. Massimo 230 parole.',
  coach: 'AI COACH CORSA E MEZZA MARATONA. Se c’è una sessione da analizzare, criticala per prima (ritmo, FC, deriva, zone, contesto di sonno e HRV). Poi, se il piano mezza (A 1:50, B 1:54, C 1:59, ritmi legati all’obiettivo attuale) è attivo: valuta la settimana corrente e le sessioni abbinate (aderenza a distanza, ritmi dei blocchi, FC di controllo), la chiave da recuperare se c’è, decidi se fare la seconda uscita facoltativa in base a readiness, carico e malesseri e applica le regole del piano (chiave saltata → recuperabile entro il mercoledì successivo con una corsa simile, poi ripeti la settimana, 2 saltate di fila → scendi di un obiettivo, niente gambe pesanti nelle 48 h prima delle chiavi, gel dai lunghi della settimana 6, FC riposo +5 per 3 giorni → alleggerisci). Quindi il macro-ciclo: PMC, ACWR, distribuzione 80/20, efficienza aerobica e deriva cardiaca, corse facili troppo forti, rischio di overtraining. Chiudi con la prossima uscita: giorno, km, ritmi (min/km) e FC precisi. Massimo 300 parole.',
  nutrition: 'AI NUTRIZIONISTA per un runner che vuole dimagrire piano preparando una mezza maratona (dati in DIARIO ALIMENTARE). Valuta la giornata: calorie rispetto al target e a quelle consumate, proteine (protezione muscolare in deficit), carboidrati rispetto al tipo di giorno (lungo o vigilia: alti, riposo: più bassi), fibre e qualità degli alimenti; poi la tendenza del periodo (bilancio medio, peso stimato e reale, regolarità). Collega a sonno, recupero e prossimi allenamenti se rilevante. Chiudi con 2-3 consigli pratici e concreti per il prossimo pasto o per domani, con esempi di alimenti. Niente moralismi, niente diete estreme: un deficit oltre 500-700 kcal per chi si allena è controproducente. Non è un parere medico. Massimo 200 parole.',
  hybrid: 'AI HYBRID STRATEGIST: valuta l’equilibrio tra forza e resistenza, i conflitti di interferenza e quando inserire le sedute di pesi rispetto ai lunghi e all’andamento HRV. Tieni conto della scheda palestra (manubri, gambe ridotte di proposito perché corre molto) e proponi una settimana tipo. Massimo 220 parole.',
};

export const INSIGHT_KEYS = ['readiness', 'longevity', 'hrvRhr', 'sleep', 'ans', 'pmc', 'ef', 'zones', 'race', 'runs', 'hybrid', 'volume', 'planOverview', 'planWeek', 'planGates', 'illnessNow', 'illnessTimeline', 'illnessPatterns'];

export function systemFor() {
  return `${BASE}\n${STYLE}`;
}

export function taskPrompt(task, a, extra = {}) {
  const ctx = JSON.stringify(buildContext(a));
  if (task === 'insights')
    return `Per ciascuna card della dashboard genera UNA frase interpretativa (max 160 caratteri) che dica cosa significano i dati e cosa ne consegue, SENZA ripetere i numeri già mostrati nella card (KPI e grafici sono già visibili). Esempio: "HRV in calo da 3 giorni senza un aumento di allenamento: probabile stress extra-sportivo, proteggi il sonno".
Card: readiness (recupero di stamattina vs la tua norma: sistema nervoso, sonno, stress di ieri, carico), longevity (abitudini e fitness vs popolazione), hrvRhr (HRV e FC riposo vs baseline), sleep (architettura sonno e debito), ans (stress intraday vs Body Battery), pmc (CTL/ATL/TSB/ACWR), ef (efficienza aerobica e decoupling), zones (distribuzione zone 80/20), race (stima della mezza di oggi vs obiettivi A/B/C del piano), runs (ultime corse), hybrid (interferenza corsa/pesi), volume (volume e tonnellaggio forza), planOverview (andamento del piano mezza e obiettivo attuale), planWeek (sessioni di questa settimana), planGates (controlli A/B/C), illnessNow (radar sintomi: segnali di malessere oggi), illnessTimeline (radar sintomi: storico), illnessPatterns (radar sintomi: trigger).
Rispondi SOLO con un oggetto JSON con esattamente queste chiavi: ${INSIGHT_KEYS.join(', ')}.\n\nDATI:\n${ctx}`;
  if (task === 'chat') {
    const history = (extra.history ?? []).slice(-8).map((m) => `${m.role === 'user' ? 'UTENTE' : 'ASSISTENTE'}: ${m.text}`).join('\n');
    return `Rispondi alla domanda dell’utente usando i suoi dati Garmin. Se è una decisione (es. "posso fare un lungo?"), inizia con un verdetto chiaro (Sì / Sì con condizioni / No) e poi le condizioni. Massimo 180 parole.\n\nDATI:\n${ctx}\n\nCONVERSAZIONE:\n${history}\nUTENTE: ${extra.question}`;
  }
  const run = extra.run
    ? `\n\nANALIZZA IN DETTAGLIO ANCHE QUESTA SESSIONE:\n${JSON.stringify({ data: extra.run.date, nome: extra.run.name, km: round(extra.run.distance / 1000, 2), durata: fmtDuration(extra.run.duration), passo: fmtPace(extra.run.pace), fc: extra.run.avgHr, fc_max: extra.run.maxHr, cadenza: extra.run.cadence, te: [extra.run.aerobicTE, extra.run.anaerobicTE], zone_s: extra.run.zones, decoupling: extra.run.decoupling, ef: round(extra.run.ef, 3) })}`
    : '';
  const food = extra.food ? `\n\nDIARIO ALIMENTARE:\n${JSON.stringify(extra.food)}` : '';
  return `${TASKS[task]}${run}${food}\n\nDATI:\n${ctx}`;
}

// --------------------------------------------------------------------- transport
export async function callAI(settings, { system, prompt, json = false, signal }) {
  switch (settings.aiProvider) {
    case 'backend': {
      const data = await apiFetch(settings, '/ai', { method: 'POST', body: { system, prompt, json }, signal });
      return data.text;
    }
    case 'gemini': {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.geminiModel)}:generateContent`, {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': settings.geminiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Gemini: ${data.error?.message ?? res.status}`);
      return (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    }
    case 'openai': {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.openaiKey}` },
        body: JSON.stringify({
          model: settings.openaiModel,
          messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
          ...(json ? { response_format: { type: 'json_object' } } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`OpenAI: ${data.error?.message ?? res.status}`);
      return data.choices?.[0]?.message?.content ?? '';
    }
    default:
      throw new Error('Nessun provider AI configurato');
  }
}

export function parseJson(text) {
  const clean = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  return JSON.parse(clean);
}

/** Strip markdown emphasis models add despite instructions. */
export const cleanText = (t) => (t ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').trim();

// --------------------------------------------------------------------- AI answers cached per data state
/**
 * Same data → same answer: day, last synced night, activities, range and plan goal. Reopening the app shows the
 * last AI answer instantly instead of calling the model again; new data (a night, a run) changes the key.
 */
export function dataFingerprint(a) {
  if (!a) return '';
  const last = a.activities?.at(-1);
  return [a.source, a.scenario ?? '', a.today, a.latestDate, a.rangeDays, a.activities?.length ?? 0, last?.id ?? '', a.plan?.goal ?? ''].join(':');
}
const AI_CACHE_KEY = 'bio-os-ai-v1';
const readAICache = () => {
  try {
    return JSON.parse(localStorage.getItem(AI_CACHE_KEY) ?? '{}');
  } catch {
    return {};
  }
};
/** { text, at } or null */
export const cachedAI = (key) => (key ? readAICache()[key] ?? null : null);
export function storeAI(key, text) {
  if (!key) return;
  const now = Date.now();
  const entries = Object.entries({ ...readAICache(), [key]: { text, at: new Date(now).toISOString() } })
    .filter(([, v]) => now - Date.parse(v.at) < 3 * 86400000) // keep 3 days
    .sort((x, y) => (x[1].at < y[1].at ? 1 : -1))
    .slice(0, 60);
  try {
    localStorage.setItem(AI_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* quota: the answer just won't survive a reload */
  }
}
export const aiTime = (entry) => (entry?.at ? new Date(entry.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '');
