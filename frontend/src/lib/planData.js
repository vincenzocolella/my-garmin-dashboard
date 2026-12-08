// Ported from github.com/vincenzocolella/training-app (src/App.tsx). Edit the plan here.

export const PLAN_START = '2026-11-02'; // Monday of week 1
export const RACE_DATE = '2027-04-04';

const run = (id, type, title, desc, targetKm, pace, hr, optional) => ({ id, type, title, desc, targetKm, pace, hr, optional: Boolean(optional) });

export const TRAINING_PLAN = [
  {
    phase: 1, phaseTitle: "Recupero e base di tenuta", weeks: [
      { week: 1, tag: "RECUPERO", runs: [
        run("w1r1", "Easy", "Ripartenza dopo il 10 km", "6 km facili e costanti, gambe libere. Dopo la mezza del 25 ottobre e il 10 km a tutta del 1° novembre è l'unica uscita: se le gambe sono pesanti o la FC a riposo è oltre 62, cammina e rimanda.", 6, "6:45–7:30/km", "≤ 150"),
      ] },
      { week: 2, runs: [
        run("w2r1", "Long Run", "Lungo di base", "12 km costanti a ritmo da chiacchierata (frasi complete). Obiettivo: rimettere chilometri nelle gambe senza stress.", 12, "6:45–7:30/km", "136–153"),
      ] },
      { week: 3, runs: [
        run("w3r1", "Tempo", "Tempo breve", "8 km: 2 km facili → 2 × 8 min a {T}/km (“comodamente duro”, recupero 3 min di trotto) → facile fino a 8 km.", 8, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi", true),
        run("w3r2", "Long Run", "Lungo", "13 km facili e costanti.", 13, "6:45–7:30/km", "136–153"),
      ] },
      { week: 4, runs: [
        run("w4r1", "Tempo", "Tempo continuo", "9 km: 2 km facili → 20 min a {T}/km → facile fino a 9 km.", 9, "{T-3}–{T+2}/km nel blocco", "172–180 nel blocco", true),
        run("w4r2", "Long Run", "Lungo con finale", "14 km: 11 km facili → 3 km a 6:00/km (Z3, ancora in controllo).", 14, "6:45–7:30/km → 6:00/km", "≤ 153 → ≤ 165"),
      ] },
      { week: 5, tag: "SCARICO", runs: [
        run("w5r1", "Easy", "Scarico con allunghi", "10 km facili. Alla fine 4 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 10, "6:45–7:30/km", "≤ 153"),
      ] },
      { week: 6, runs: [
        run("w6r1", "Long Run", "Lungo progressivo e gel", "15 km: 11 km facili → 4 km a 5:50/km. Prova il fueling: gel ai minuti 30, 60 e 90, ognuno con acqua.", 15, "6:45–7:30/km → 5:50/km", "≤ 153 → ≤ 168"),
      ] },
      { week: 7, runs: [
        run("w7r1", "Tempo", "Tempo spezzato", "9 km: 2 km facili → 3 × 8 min a {T}/km (recupero 2 min di trotto) → facile.", 9, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi", true),
        run("w7r2", "Long Run", "Lungo con ritmo", "16 km: 12 km facili → 4 km a 5:45/km. Gel ai minuti 30, 60 e 90.", 16, "6:45–7:30/km → 5:45/km", "≤ 153 → ≤ 170"),
      ] },
      { week: 8, tag: "FESTE: FLESSIBILE", runs: [
        run("w8r1", "Speed", "Fartlek 1 min/1 min", "8 km: 3 km facili → 8 × 1 min a 5:00/km con 1 min facile in mezzo → facile fino a 8 km.", 8, "≈ 5:00/km nelle ripetute", "leggila a fine ripetuta", true),
        run("w8r2", "Long Run", "Lungo con ritmo", "17 km: 12 km facili → 5 km a {RP+4}/km. Gel ai minuti 30, 60 e 90.", 17, "6:45–7:30/km → {RP+4}/km", "≤ 153 → ≤ 172"),
      ] },
      { week: 9, tag: "SCARICO + CONTROLLO", runs: [
        run("w9r1", "Tempo", "Controllo ritmo gara", "12 km: 3 km facili → 6 km a {RP}/km (ritmo dell’obiettivo attuale) → 3 km facili. Gel al minuto 30. Esito, calcolato dai lap (FC degli ultimi 2 km, deriva cardiaca e ritmo del blocco): FC finale ≤ 173, deriva ≤ 4% e ritmo tenuto → sali di un obiettivo · FC ≥ 181, deriva ≥ 8% o ultimo km sotto ritmo → scendi di uno · altrimenti resti.", 12, "{RP}/km nel blocco", "≤ 173 per salire"),
      ] },
    ]
  },
  {
    phase: 2, phaseTitle: "Costruzione della resistenza", weeks: [
      { week: 10, runs: [
        run("w10r1", "Long Run", "Lungo con ritmo gara", "18 km: 12 km facili → 6 km a {RP+2}/km. Gel ai minuti 30, 60 e 90.", 18, "6:45–7:30/km → {RP+2}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 11, runs: [
        run("w11r1", "Tempo", "Doppio tempo", "10 km: 2 km facili → 2 × 15 min a {T}/km (recupero 3 min di trotto) → facile.", 10, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi", true),
        run("w11r2", "Long Run", "Lungo facile", "16 km facili con gel ai minuti 30, 60 e 90. Settimana di accumulo: nessun ritmo da inseguire.", 16, "6:45–7:30/km", "136–153"),
      ] },
      { week: 12, runs: [
        run("w12r1", "Speed", "Ripetute da 1000", "10 km: 2 km facili → 5 × 1000 m a {I}/km (recupero 2 min di trotto) → facile.", 10, "{I}–{I+5}/km nelle ripetute", "leggila a fine ripetuta", true),
        run("w12r2", "Long Run", "Lungo con 8 km a ritmo gara", "18 km: 10 km facili → 8 km a {RP}/km. Gel ai minuti 30, 60 e 90.", 18, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 13, tag: "SCARICO + TEST 10 KM", runs: [
        run("w13r1", "Speed", "TEST 10 KM", "13 km totali: 2 km di riscaldamento + 4 allunghi → 10 km al massimo regolare (primi 2 km a {K10+5}, poi libero) → 1 km di defaticamento. Mattina, colazione e scarpe di gara. Riferimento: 53:27 del 1° novembre. Esito: ≤ 49:30 → A · fino a 51:30 → B · oltre → C (e controlla stanchezza o fastidi).", 13, "≈ {K10}/km", "180+ nel finale"),
      ] },
      { week: 14, runs: [
        run("w14r1", "Long Run", "Lungo con ritmo gara", "19 km: 11 km facili → 8 km a {RP}/km. Gel ai minuti 30, 60 e 90.", 19, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 15, runs: [
        run("w15r1", "Tempo", "Tempo 25 min", "10 km: 2 km facili → 25 min a {T}/km → facile.", 10, "{T-3}–{T+2}/km nel blocco", "172–180 nel blocco", true),
        run("w15r2", "Long Run", "SIMULATORE 1 (20 km)", "20 km: 10 km facili → 10 km a {RP}/km. Stessa colazione e stessi gel della gara (minuti 30, 60, 90). Esito dai lap (ultimi 3 km e deriva del blocco): FC finale ≤ 173, deriva ≤ 4% e ritmo tenuto → sali di un obiettivo · FC ≥ 181, deriva ≥ 8% o ultimo km sotto ritmo → scendi di uno · altrimenti resti.", 20, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 16, runs: [
        run("w16r1", "Speed", "Ripetute da 800", "9 km: 2 km facili → 6 × 800 m a {I-3}/km (recupero 400 m di trotto) → facile.", 9, "{I-3}–{I+2}/km nelle ripetute", "leggila a fine ripetuta", true),
        run("w16r2", "Long Run", "Lungo di recupero con finale", "18 km: 14 km facili → 4 km a {RP}/km.", 18, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
    ]
  },
  {
    phase: 3, phaseTitle: "Ritmo gara", weeks: [
      { week: 17, tag: "SCARICO", runs: [
        run("w17r1", "Tempo", "3 × 2 km a ritmo gara", "12 km: 3 km facili → 3 × 2 km a {RP}/km (recupero 2 min di trotto) → facile.", 12, "{RP}/km nei blocchi", "≤ 175 nei blocchi"),
      ] },
      { week: 18, runs: [
        run("w18r1", "Tempo", "Soglia lunga", "10 km: 2 km facili → 2 × 12 min a {T}/km (recupero 3 min di trotto) → facile.", 10, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi", true),
        run("w18r2", "Long Run", "SIMULATORE 2 (20 km, picco)", "20 km: 8 km facili → 12 km a {RP}/km. Colazione e gel come in gara. È la prova finale, valutata dai lap: FC finale ≤ 173, deriva ≤ 4% e ritmo tenuto → sali di un obiettivo · FC ≥ 181, deriva ≥ 8% o ultimo km sotto ritmo → scendi di uno · altrimenti resti. Se arrivi stanco, riduci il blocco a 8 km.", 20, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 19, runs: [
        run("w19r1", "Tempo", "2 × 4 km a ritmo gara", "11 km: 2 km facili → 2 × 4 km a {RP}/km (recupero 3 min di trotto) → facile.", 11, "{RP}/km nei blocchi", "≤ 175 nei blocchi", true),
        run("w19r2", "Long Run", "Lungo con finale", "16 km: 12 km facili → 4 km a {RP}/km.", 16, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
      { week: 20, runs: [
        run("w20r1", "Long Run", "Rifinitura", "14 km: 9 km facili → 5 km a {RP}/km. Da qui in poi si scarica.", 14, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
      ] },
    ]
  },
  {
    phase: 4, phaseTitle: "Scarico e gara", weeks: [
      { week: 21, tag: "TAPER", runs: [
        run("w21r1", "Tempo", "Richiamo ritmo gara", "10 km: 2 km facili → 3 × 1,5 km a {RP}/km (recupero 2 min di trotto) → facile.", 10, "{RP}/km nei blocchi", "≤ 175 nei blocchi"),
      ] },
      { week: 22, tag: "SETTIMANA DI GARA", runs: [
        run("w22r1", "Easy", "Scarico pre-gara", "5 km: 2 km facili → 3 × 1 min a {RP}/km (recupero 2 min) → facile. Poi riposo, carboidrati e sonno.", 5, "{RP}/km nelle ripetute", "≤ 153 facile", true),
        run("w22r2", "Race", "🏁 GIORNO DI GARA — Mezza maratona", "Km 1–5: {RP+5} → Km 6–16: {RP} → Km 17–21,1: tieni, accelera dal 19 se hai gambe. Gel ai minuti 30, 60 e 90. Nessun km sotto {RP-5} prima del km 16.", 21.1, "{RP}/km sul Garmin (obiettivo {GOAL})", "controllo ≤ 178 nei km 6–15"),
      ] },
    ]
  }
];

const RUN_INFO = {
  w1r1: { zones: [{ z: "Z2", what: "6 km facili" }], why: "Smaltire la fatica di mezza e 10 km a tutta, senza aggiungere stress." },
  w2r1: { zones: [{ z: "Z2", what: "12 km" }], why: "Rimette chilometri nelle gambe e ricostruisce la base aerobica." },
  w3r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 8 min a {T}" }], why: "Alza la soglia: il ritmo che reggi a lungo senza accumulare fatica." },
  w3r2: { zones: [{ z: "Z2", what: "13 km" }], why: "Allunga la tenuta aerobica di un chilometro alla volta." },
  w4r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "20 min a {T}" }], why: "Un blocco unico a soglia: impari a reggere lo sforzo costante." },
  w4r2: { zones: [{ z: "Z2", what: "11 km" }, { z: "Z3", what: "ultimi 3 km a 6:00" }], why: "Finire più veloce abitua le gambe a spingere da stanche." },
  w5r1: { zones: [{ z: "Z2", what: "10 km" }, { z: "Z5", what: "4 allunghi da 20 s" }], why: "Settimana di scarico: gambe fresche e allunghi per restare brillante." },
  w6r1: { zones: [{ z: "Z2", what: "11 km" }, { z: "Z3–Z4", what: "ultimi 4 km a 5:50" }], why: "Prova insieme finale veloce e gel, i due punti deboli della mezza." },
  w7r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 8 min a {T}" }], why: "Più minuti a soglia in blocchi brevi, con meno fatica." },
  w7r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z3–Z4", what: "ultimi 4 km a 5:45" }], why: "Spingere a gambe già stanche: è il tuo punto debole." },
  w8r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z5", what: "8 × 1 min a 5:00" }], why: "Ripetute brevi per mantenere velocità e meccanica di corsa." },
  w8r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "ultimi 5 km a {RP+4}" }], why: "Il blocco veloce cresce: 5 km ormai vicini al ritmo gara." },
  w9r1: { zones: [{ z: "Z2", what: "3 km iniziali e 3 km finali" }, { z: "Z4", what: "6 km a {RP}" }], why: "Primo controllo: capisci se il ritmo dell’obiettivo attuale è sostenibile; se sì, sali di livello." },
  w10r1: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "6 km a {RP+2}" }], why: "Il blocco a ritmo gara si allunga: allena la resistenza dopo i 12 km." },
  w11r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 15 min a {T}" }], why: "Trenta minuti a soglia in due blocchi: alzano il ritmo che reggi a lungo." },
  w11r2: { zones: [{ z: "Z2", what: "16 km con gel" }], why: "Settimana di accumulo: chilometri facili e prova dei gel, senza ritmi." },
  w12r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z5", what: "5 × 1000 m a {I}" }], why: "Ripetute più lunghe per spingere in alto la velocità aerobica massima." },
  w12r2: { zones: [{ z: "Z2", what: "10 km" }, { z: "Z4", what: "8 km a {RP}" }], why: "Otto km a ritmo gara con le gambe già cariche: allena la tenuta." },
  w13r1: { zones: [{ z: "Z2", what: "2 km + 1 km" }, { z: "Z4–Z5", what: "10 km a tutta, regolare" }], why: "Test: misura la tua velocità e conferma se resti sull'obiettivo A." },
  w14r1: { zones: [{ z: "Z2", what: "11 km" }, { z: "Z4", what: "8 km a {RP}" }], why: "Lungo più lungo con lo stesso blocco: allunga la resistenza." },
  w15r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "25 min a {T}" }], why: "Tiene alta la soglia nella settimana del primo simulatore." },
  w15r2: { zones: [{ z: "Z2", what: "10 km" }, { z: "Z4", what: "10 km a {RP}" }], why: "Simulatore: mezza gara a ritmo gara dopo 10 km, con colazione e gel di gara." },
  w16r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z5", what: "6 × 800 m a {I-3}" }], why: "Ripetute brevi per tenere vivace la velocità dopo il simulatore." },
  w16r2: { zones: [{ z: "Z2", what: "14 km" }, { z: "Z4", what: "4 km a {RP}" }], why: "Lungo di recupero con finale a ritmo gara: scarichi senza perdere il passo." },
  w17r1: { zones: [{ z: "Z2", what: "3 km iniziali e finali" }, { z: "Z4", what: "3 × 2 km a {RP}" }], why: "Settimana di scarico: ritmo gara in blocchi corti per abituarti al passo." },
  w18r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 12 min a {T}" }], why: "Soglia lunga prima del simulatore finale." },
  w18r2: { zones: [{ z: "Z2", what: "8 km" }, { z: "Z4", what: "12 km a {RP}" }], why: "Prova finale: 12 km a ritmo gara dopo 8 facili, come in gara." },
  w19r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 4 km a {RP}" }], why: "Blocchi a ritmo gara con recupero: consolidano il passo." },
  w19r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "4 km a {RP}" }], why: "Lungo più corto dopo il picco, con un finale a ritmo gara." },
  w20r1: { zones: [{ z: "Z2", what: "9 km" }, { z: "Z4", what: "5 km a {RP}" }], why: "Ultima prova lunga di ritmo prima di scaricare." },
  w21r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 1,5 km a {RP}" }], why: "Taper: ritmo gara in piccole dosi per restare brillante senza fatica." },
  w22r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 1 min a {RP}" }], why: "Ultimo richiamo: sveglia le gambe prima della gara." },
  w22r2: { zones: [{ z: "Z4", what: "km 1–16: {RP+5} poi {RP}" }, { z: "Z4–Z5", what: "km 17–21: tieni, volata nell'ultimo" }], why: "È il giorno: parti prudente, tieni {RP} e accelera solo dal km 19." },
};

TRAINING_PLAN.forEach((p) => p.weeks.forEach((w) => w.runs.forEach((r) => Object.assign(r, RUN_INFO[r.id] ?? {}))));

export const ZONE_COLORS = { Z1: "#6B8EFF", Z2: "#00C4A7", Z3: "#D4A017", Z4: "#FF4B00", Z5: "#E23B3B" };

export const TYPE_COLORS = {
  "Speed": { bg: "#FF4B00", light: "rgba(255,75,0,0.12)", text: "#FF4B00" },
  "Tempo": { bg: "#D4A017", light: "rgba(212,160,23,0.12)", text: "#D4A017" },
  "Long Run": { bg: "#00C4A7", light: "rgba(0,196,167,0.12)", text: "#00C4A7" },
  "Easy": { bg: "#6B8EFF", light: "rgba(107,142,255,0.12)", text: "#6B8EFF" },
  "Race": { bg: "#CC2A2A", light: "rgba(204,42,42,0.15)", text: "#FF4444" },
};

export const TYPE_LABELS = {
  "Speed": "Veloce",
  "Tempo": "Soglia",
  "Long Run": "Lungo",
  "Easy": "Facile",
  "Race": "Gara",
};

// The plan starts from C and moves up (or down) one level at each checkpoint: block paces follow the current goal.
// tenK = equivalent 10 km (Daniels VDOT), the week-13 test threshold.
export const RACE_GOALS = [
  { label: "A", time: "1:50", real: "5:13", garmin: "5:11", tenK: "4:57", note: "Ambizioso: richiede circa +3,5 VDOT rispetto al 10 km del 1° novembre. Si raggiunge passando i controlli." },
  { label: "B", time: "1:54", real: "5:24", garmin: "5:22", tenK: "5:09", note: "Un 10 km sotto 51:30 al test della settimana 13 lo rende realistico." },
  { label: "C", time: "1:59", real: "5:38", garmin: "5:36", tenK: "5:18", note: "Punto di partenza: il tuo 10 km (53:27) vale una mezza in ~1:58:30, serve la tenuta per correrla." },
];

export const PASSAGES = [
  { goal: "A · 1:50", k5: "26:00", k10: "52:00", k15: "1:18:00", k20: "1:44:00", fin: "1:49:42" },
  { goal: "B · 1:54", k5: "27:00", k10: "54:00", k15: "1:21:00", k20: "1:48:00", fin: "1:53:56" },
  { goal: "C · 1:59", k5: "28:10", k10: "56:20", k15: "1:24:30", k20: "1:52:40", fin: "1:58:51" },
];

export const GATES = [
  // step: the block is run at the current goal's pace; up / stay / down one level. abs: the 10 km test sets the goal.
  { when: "Sett. 9 · 6 km a ritmo obiettivo (in 12 km)", kind: "step", a: "FC finale ≤ 173, deriva ≤ 4%, ritmo tenuto", b: "nessun margine chiaro né cedimento", c: "FC ≥ 181, deriva ≥ 8% o ritmo che cala" },
  { when: "Sett. 13 · test 10 km", kind: "abs", a: "≤ 49:30", b: "49:31–51:30", c: "oltre 51:30" },
  { when: "Sett. 15 · 10 km a ritmo obiettivo (in 20 km)", kind: "step", a: "FC ultimi 3 km ≤ 173, deriva ≤ 4%, ritmo tenuto", b: "nessun margine chiaro né cedimento", c: "FC ≥ 181, deriva ≥ 8% o ritmo che cala" },
  { when: "Sett. 18 · 12 km a ritmo obiettivo (in 20 km)", kind: "step", a: "FC ultimi 3 km ≤ 173, deriva ≤ 4%, ritmo tenuto", b: "nessun margine chiaro né cedimento", c: "FC ≥ 181, deriva ≥ 8% o ritmo che cala" },
];

export const PACE_TABLE = [
  { t: "Facile / lungo (parte facile)", pace: "6:45–7:30", hr: "≤ 153", feel: "Frasi complete" },
  { t: "Progressivo (Z3)", pace: "5:50–6:10", hr: "154–165", feel: "Frasi brevi" },
  { t: "Tempo (soglia)", pace: "{T-3}–{T+2}", hr: "172–180", feel: "Comodamente duro" },
  { t: "Ritmo gara (obiettivo attuale)", pace: "{RP}", hr: "172–178", feel: "Sforzo 6–7 su 10" },
  { t: "Ripetute da 800–1000 m", pace: "{I-3}–{I+5}", hr: "a fine ripetuta", feel: "Duro ma controllato" },
  { t: "Allunghi da 20 s", pace: "≈ 4:50", hr: "—", feel: "Veloci ma rilassati" },
];

export const HR_ZONES = [
  { z: "Z1", bpm: "≤ 135", pct: "30–57% FCR", use: "Riscaldamento, camminata" },
  { z: "Z2", bpm: "136–153", pct: "57–70%", use: "Facili e parte facile dei lunghi" },
  { z: "Z3", bpm: "154–165", pct: "70–79%", use: "Progressivi" },
  { z: "Z4", bpm: "166–180", pct: "79–90%", use: "Ritmo gara e soglia" },
  { z: "Z5", bpm: "≥ 181", pct: "90–100%", use: "Ripetute, volata finale" },
];

