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
      { week: 7, tag: "SCARICO + CONTROLLO", runs: [
        run("w7r1", "Tempo", "Controllo ritmo gara", "12 km: 3 km facili → 6 km a {RP}/km (ritmo dell’obiettivo attuale) → 3 km facili. Gel al minuto 30. Esito dai lap, con la FC media degli ultimi 2 km del blocco: FC ≤ 173 → sali di un obiettivo · 174–180 → resti · ≥ 181 → scendi di uno (lo sforzo percepito non conta).", 12, "{RP}/km nel blocco", "≤ 173 per salire"),
      ] },
      { week: 8, tag: "FESTE: FLESSIBILE", runs: [
        run("w8r1", "Speed", "Fartlek 1 min/1 min", "8 km: 3 km facili → 8 × 1 min a 5:00/km con 1 min facile in mezzo → facile fino a 8 km.", 8, "≈ 5:00/km nelle ripetute", "leggila a fine ripetuta", true),
        run("w8r2", "Long Run", "Lungo con ritmo", "17 km: 12 km facili → 5 km a {RP+4}/km. Gel ai minuti 30, 60 e 90.", 17, "6:45–7:30/km → {RP+4}/km", "≤ 153 → ≤ 172"),
      ] },
      { week: 9, runs: [
        run("w9r1", "Tempo", "Tempo spezzato", "9 km: 2 km facili → 3 × 8 min a {T}/km (recupero 2 min di trotto) → facile.", 9, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi", true),
        run("w9r2", "Long Run", "Lungo con ritmo", "16 km: 12 km facili → 4 km a 5:45/km. Gel ai minuti 30, 60 e 90.", 16, "6:45–7:30/km → 5:45/km", "≤ 153 → ≤ 170"),
      ] },
    ]
  },
  {
    phase: 2, phaseTitle: "Costruzione prima della pausa", weeks: [
      { week: 10, runs: [
        run("w10r1", "Tempo", "Soglia 2 × 12 min", "10 km: 2 km facili → 2 × 12 min a {T}/km (recupero 3 min di trotto) → facile fino a 10 km.", 10, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi"),
        run("w10r2", "Long Run", "Lungo con ritmo gara", "18 km: 12 km facili → 6 km a {RP+2}/km. Gel ai minuti 30, 60 e 90.", 18, "6:45–7:30/km → {RP+2}/km", "≤ 153 → ≤ 175"),
        run("w10r3", "Easy", "Facile con allunghi", "7 km facili. Alla fine 6 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 8, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 11, tag: "CONTROLLO PRIMA DELLA PAUSA", runs: [
        run("w11r1", "Tempo", "Soglia 2 × 10 min", "8 km: 2 km facili → 2 × 10 min a {T}/km (recupero 2 min di trotto) → facile fino a 8 km.", 8, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi"),
        run("w11r2", "Long Run", "Controllo ritmo gara", "16 km: 8 km facili → 6 km a {RP}/km → 2 km facili. Gel ai minuti 30 e 60. Esito dai lap, con la FC media degli ultimi 2 km del blocco: FC ≤ 173 → sali di un obiettivo · 174–180 → resti · ≥ 181 → scendi di uno (lo sforzo percepito non conta).", 16, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 173 per salire"),
        run("w11r3", "Easy", "Facile prima del viaggio", "7 km facili e costanti, gambe sciolte prima della partenza.", 7, "6:45–7:30/km", "≤ 150", true),
      ] },
    ]
  },
  {
    phase: 3, phaseTitle: "Vacanza in Messico", weeks: [
      { week: 12, tag: "VACANZA", note: "Dal 19 gennaio al 7 febbraio niente corsa. Cammina tanto, nuota, goditi il viaggio: tre settimane di pausa costano un po’ di forma, che torna in 2–3 settimane di ripresa.", runs: [] },
      { week: 13, tag: "VACANZA", note: "Settimana di vacanza: nessuna corsa in programma.", runs: [] },
      { week: 14, tag: "VACANZA", note: "Ultima settimana di vacanza: nessuna corsa. Dall’8 febbraio si riparte piano.", runs: [] },
    ]
  },
  {
    phase: 4, phaseTitle: "Ripresa e ritmo gara", weeks: [
      { week: 15, tag: "RIPRESA", runs: [
        run("w15r1", "Easy", "Ripartenza", "7 km facili. Alla fine 4 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 7, "6:45–7:30/km", "≤ 150"),
        run("w15r2", "Long Run", "Lungo di rientro", "12 km facili e costanti. Se la FC a riposo è oltre 62 o le gambe sono pesanti, accorcia a 10 km.", 12, "6:45–7:30/km", "136–153"),
        run("w15r3", "Easy", "Facile", "6 km facili e costanti.", 6, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 16, runs: [
        run("w16r1", "Tempo", "Tempo spezzato", "9 km: 2 km facili → 3 × 8 min a {T}/km (recupero 2 min di trotto) → facile.", 9, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi"),
        run("w16r2", "Long Run", "Lungo con finale", "15 km: 12 km facili → 3 km a {RP}/km. Gel ai minuti 30 e 60.", 15, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
        run("w16r3", "Easy", "Facile con allunghi", "7 km facili. Alla fine 6 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 8, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 17, tag: "TEST 10 KM", runs: [
        run("w17r1", "Easy", "Facile con allunghi", "6 km facili. Alla fine 4 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 6.5, "6:45–7:30/km", "≤ 150"),
        run("w17r2", "Speed", "TEST 10 KM", "13 km totali: 2 km di riscaldamento + 4 allunghi → 10 km al massimo regolare (primi 2 km a {K10+5}, poi libero) → 1 km di defaticamento. Mattina, colazione e scarpe di gara. Riferimento: 53:27 del 1° novembre. Esito: ≤ 49:30 → A · fino a 51:30 → B · oltre → C (e controlla stanchezza o fastidi).", 13, "≈ {K10}/km", "180+ nel finale"),
        run("w17r3", "Easy", "Facile dopo il test", "10 km facili e costanti, il giorno dopo il test.", 10, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 18, runs: [
        run("w18r1", "Tempo", "Doppio tempo", "10 km: 2 km facili → 2 × 15 min a {T}/km (recupero 3 min di trotto) → facile.", 10, "{T-3}–{T+2}/km nei blocchi", "172–180 nei blocchi"),
        run("w18r2", "Long Run", "Lungo con 8 km a ritmo gara", "18 km: 10 km facili → 8 km a {RP}/km. Gel ai minuti 30, 60 e 90.", 18, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
        run("w18r3", "Easy", "Facile con allunghi", "8 km facili. Alla fine 6 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 9, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 19, tag: "PICCO + SIMULATORE", runs: [
        run("w19r1", "Speed", "Ripetute da 1000", "10 km: 2 km facili → 5 × 1000 m a {I}/km (recupero 2 min di trotto) → facile.", 10, "{I}–{I+5}/km nelle ripetute", "leggila a fine ripetuta"),
        run("w19r2", "Long Run", "SIMULATORE (20 km)", "20 km: 10 km facili → 10 km a {RP}/km. Stessa colazione e stessi gel della gara (minuti 30, 60, 90). Esito dai lap, con la FC media degli ultimi 3 km: FC ≤ 173 → sali di un obiettivo · 174–180 → resti · ≥ 181 → scendi di uno (lo sforzo percepito non conta).", 20, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
        run("w19r3", "Easy", "Facile", "8 km facili e costanti.", 8, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 20, runs: [
        run("w20r1", "Tempo", "2 × 4 km a ritmo gara", "11 km: 2 km facili → 2 × 4 km a {RP}/km (recupero 3 min di trotto) → facile.", 11, "{RP}/km nei blocchi", "≤ 175 nei blocchi"),
        run("w20r2", "Long Run", "Rifinitura", "16 km: 11 km facili → 5 km a {RP}/km. Da qui in poi si scarica.", 16, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
        run("w20r3", "Easy", "Facile con allunghi", "7 km facili. Alla fine 6 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 8, "6:45–7:30/km", "≤ 150", true),
      ] },
    ]
  },
  {
    phase: 5, phaseTitle: "Scarico e gara", weeks: [
      { week: 21, tag: "TAPER", runs: [
        run("w21r1", "Tempo", "Richiamo ritmo gara", "10 km: 2 km facili → 3 × 1,5 km a {RP}/km (recupero 2 min di trotto) → facile.", 10, "{RP}/km nei blocchi", "≤ 175 nei blocchi"),
        run("w21r2", "Long Run", "Ultimo lungo", "12 km: 9 km facili → 3 km a {RP}/km.", 12, "6:45–7:30/km → {RP}/km", "≤ 153 → ≤ 175"),
        run("w21r3", "Easy", "Facile con allunghi", "6 km facili. Alla fine 4 allunghi da 20 s (≈4:50/km, veloci ma rilassati) camminando 40 s tra uno e l'altro.", 6.5, "6:45–7:30/km", "≤ 150", true),
      ] },
      { week: 22, tag: "SETTIMANA DI GARA", runs: [
        run("w22r1", "Easy", "Scarico pre-gara", "5 km: 2 km facili → 3 × 1 min a {RP}/km (recupero 2 min) → facile. Poi riposo, carboidrati e sonno.", 5, "{RP}/km nelle ripetute", "≤ 153 facile"),
        run("w22r3", "Easy", "Sciolta del giorno prima", "3 km facili. Alla fine 3 allunghi da 20 s (veloci ma rilassati) camminando 40 s tra uno e l'altro.", 3.5, "6:45–7:30/km", "≤ 150", true),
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
  w9r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 8 min a {T}" }], why: "Più minuti a soglia in blocchi brevi, con meno fatica." },
  w9r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z3–Z4", what: "ultimi 4 km a 5:45" }], why: "Spingere a gambe già stanche: è il tuo punto debole." },
  w8r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z5", what: "8 × 1 min a 5:00" }], why: "Ripetute brevi per mantenere velocità e meccanica di corsa." },
  w8r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "ultimi 5 km a {RP+4}" }], why: "Il blocco veloce cresce: 5 km ormai vicini al ritmo gara." },
  w7r1: { zones: [{ z: "Z2", what: "3 km iniziali e 3 km finali" }, { z: "Z4", what: "6 km a {RP}" }], why: "Primo controllo: capisci se il ritmo dell’obiettivo attuale è sostenibile; se sì, sali di livello." },
  w10r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 12 min a {T}" }], why: "Soglia in due blocchi: alza il ritmo che reggi a lungo." },
  w10r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "6 km a {RP+2}" }], why: "Il blocco a ritmo gara si allunga: allena la resistenza dopo i 12 km." },
  w10r3: { zones: [{ z: "Z2", what: "7 km" }, { z: "Z5", what: "6 allunghi da 20 s" }], why: "Facoltativa: volume facile in più e allunghi per la meccanica. Saltala se sei stanco." },
  w11r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 10 min a {T}" }], why: "Soglia più corta: tieni le gambe fresche per il controllo del weekend." },
  w11r2: { zones: [{ z: "Z2", what: "8 km iniziali e 2 finali" }, { z: "Z4", what: "6 km a {RP}" }], why: "Controllo prima della pausa: se reggi il ritmo dell’obiettivo con la FC bassa, sali di livello." },
  w11r3: { zones: [{ z: "Z2", what: "7 km" }], why: "Facoltativa: chilometri facili prima del viaggio." },
  w15r1: { zones: [{ z: "Z2", what: "7 km" }, { z: "Z5", what: "4 allunghi da 20 s" }], why: "Dopo tre settimane ferme: ripartire facile, senza ritmi." },
  w15r2: { zones: [{ z: "Z2", what: "12 km" }], why: "Ricostruisce la tenuta aerobica persa in vacanza, senza intensità." },
  w15r3: { zones: [{ z: "Z2", what: "6 km" }], why: "Facoltativa: un’uscita facile in più accelera la ripresa." },
  w16r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 8 min a {T}" }], why: "Rientro della soglia in blocchi brevi: se nel blocco la FC supera 180, rallenta." },
  w16r2: { zones: [{ z: "Z2", what: "12 km" }, { z: "Z4", what: "3 km a {RP}" }], why: "Il lungo torna a crescere, con un breve finale a ritmo gara." },
  w16r3: { zones: [{ z: "Z2", what: "7 km" }, { z: "Z5", what: "6 allunghi da 20 s" }], why: "Facoltativa: volume facile e velocità di gambe." },
  w17r1: { zones: [{ z: "Z2", what: "6 km" }, { z: "Z5", what: "4 allunghi da 20 s" }], why: "Uscita leggera per arrivare fresco al test." },
  w17r2: { zones: [{ z: "Z2", what: "2 km + 1 km" }, { z: "Z4–Z5", what: "10 km a tutta, regolare" }], why: "Test dopo la ripresa: fissa l’obiettivo per le ultime sei settimane." },
  w17r3: { zones: [{ z: "Z2", what: "10 km" }], why: "Facoltativa: corsa facile di scarico dopo il test." },
  w18r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 15 min a {T}" }], why: "Trenta minuti a soglia in due blocchi: alzano il ritmo che reggi a lungo." },
  w18r2: { zones: [{ z: "Z2", what: "10 km" }, { z: "Z4", what: "8 km a {RP}" }], why: "Otto km a ritmo gara con le gambe già cariche: allena la tenuta." },
  w18r3: { zones: [{ z: "Z2", what: "8 km" }, { z: "Z5", what: "6 allunghi da 20 s" }], why: "Facoltativa: volume facile in più nella settimana di costruzione." },
  w19r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z5", what: "5 × 1000 m a {I}" }], why: "Ripetute più lunghe per spingere in alto la velocità aerobica." },
  w19r2: { zones: [{ z: "Z2", what: "10 km" }, { z: "Z4", what: "10 km a {RP}" }], why: "Simulatore: mezza gara a ritmo gara dopo 10 km, con colazione e gel di gara. È l’ultimo controllo." },
  w19r3: { zones: [{ z: "Z2", what: "8 km" }], why: "Facoltativa: solo se le gambe sono fresche dopo le ripetute." },
  w20r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "2 × 4 km a {RP}" }], why: "Blocchi a ritmo gara con recupero: consolidano il passo." },
  w20r2: { zones: [{ z: "Z2", what: "11 km" }, { z: "Z4", what: "5 km a {RP}" }], why: "Ultima prova lunga di ritmo prima di scaricare." },
  w20r3: { zones: [{ z: "Z2", what: "7 km" }, { z: "Z5", what: "6 allunghi da 20 s" }], why: "Facoltativa: gambe vivaci senza aggiungere fatica." },
  w21r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 1,5 km a {RP}" }], why: "Taper: ritmo gara in piccole dosi per restare brillante senza fatica." },
  w21r2: { zones: [{ z: "Z2", what: "9 km" }, { z: "Z4", what: "3 km a {RP}" }], why: "Lungo accorciato: mantieni l’abitudine senza stancarti." },
  w21r3: { zones: [{ z: "Z2", what: "6 km" }, { z: "Z5", what: "4 allunghi da 20 s" }], why: "Facoltativa: sciolta con allunghi." },
  w22r1: { zones: [{ z: "Z2", what: "riscaldamento e resto" }, { z: "Z4", what: "3 × 1 min a {RP}" }], why: "Ultimo richiamo: sveglia le gambe prima della gara." },
  w22r3: { zones: [{ z: "Z2", what: "3 km" }, { z: "Z5", what: "3 allunghi" }], why: "Facoltativa: 15 minuti per sciogliere le gambe il giorno prima." },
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
// tenK = equivalent 10 km (Daniels VDOT), the week-17 test threshold.
export const RACE_GOALS = [
  { label: "A", time: "1:50", real: "5:13", garmin: "5:11", tenK: "4:57", note: "Ambizioso: richiede circa +3,5 VDOT rispetto al 10 km del 1° novembre. Si raggiunge passando i controlli." },
  { label: "B", time: "1:54", real: "5:24", garmin: "5:22", tenK: "5:09", note: "Un 10 km sotto 51:30 al test della settimana 17 lo rende realistico." },
  { label: "C", time: "1:59", real: "5:38", garmin: "5:36", tenK: "5:18", note: "Punto di partenza: il tuo 10 km (53:27) vale una mezza in ~1:58:30, serve la tenuta per correrla." },
];

export const PASSAGES = [
  { goal: "A · 1:50", k5: "26:00", k10: "52:00", k15: "1:18:00", k20: "1:44:00", fin: "1:49:42" },
  { goal: "B · 1:54", k5: "27:00", k10: "54:00", k15: "1:21:00", k20: "1:48:00", fin: "1:53:56" },
  { goal: "C · 1:59", k5: "28:10", k10: "56:20", k15: "1:24:30", k20: "1:52:40", fin: "1:58:51" },
];

export const GATES = [
  // step: the block is run at the current goal's pace; up / stay / down one level. abs: the 10 km test sets the goal.
  { when: "Sett. 7 · 6 km a ritmo obiettivo (in 12 km)", kind: "step", a: "FC finale ≤ 173", b: "FC 174–180", c: "FC ≥ 181" },
  { when: "Sett. 11 · 6 km a ritmo obiettivo (in 16 km), prima della pausa", kind: "step", a: "FC finale ≤ 173", b: "FC 174–180", c: "FC ≥ 181" },
  { when: "Sett. 17 · test 10 km", kind: "abs", a: "≤ 49:30", b: "49:31–51:30", c: "oltre 51:30" },
  { when: "Sett. 19 · 10 km a ritmo obiettivo (in 20 km)", kind: "step", a: "FC ultimi 3 km ≤ 173", b: "FC 174–180", c: "FC ≥ 181" },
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

