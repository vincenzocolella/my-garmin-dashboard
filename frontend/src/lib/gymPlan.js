// Home strength program with dumbbells, two sessions (A/B). Legs reduced to what running does not train
// (hamstrings, calves, glutes, lateral hip); quad-dominant work dropped because the runs already cover it.
// Abs are done freely afterwards: each sheet ends with a generic "Esercizio addominale".

export const GYM_LOAD = 'Manubri';

export const GYM_RULES = [
  { title: '2 sedute a settimana', text: 'Alterna A e B. Circa 40 minuti, riscaldamento compreso.' },
  { title: 'Progressione', text: 'Quando chiudi tutte le serie al massimo delle ripetizioni con ancora 1–2 ripetizioni in canna, la volta dopo aumenta il peso. Se non puoi, passa al livello successivo dell’esercizio.' },
  { title: 'Recuperi', text: '60–90 secondi tra le serie.' },
  { title: 'Incastro con la corsa', text: 'Scheda A a inizio settimana, B a metà settimana. Nessuna delle due nelle 48 ore prima del lungo o di un controllo.' },
  { title: 'Settimane dei controlli e della gara', text: 'Nelle settimane 7, 13, 15 e 18 fai solo una seduta, a inizio settimana, con 2 serie per esercizio. Nelle ultime due settimane prima della gara solo parte alta.' },
  { title: 'Riscaldamento (5 minuti)', text: '2 giri senza pesi: 10 ponti glutei, 10 affondi indietro alternati, 10 cerchi con le braccia, 10 rotazioni del busto.' },
];

const ABS = { name: 'Esercizio addominale', sets: 'a scelta', load: '', how: 'L’esercizio per gli addominali che preferisci, fatto liberamente a fine seduta.', muscles: 'Addominali', levels: [], abs: true };

export const GYM_PLAN = [
  {
    key: 'A',
    title: 'Scheda A',
    focus: 'Spinta, femorali, polpacci',
    exercises: [
      {
        name: 'Floor press',
        sets: '3 × 8–12',
        load: '1 manubrio per mano',
        how: 'Steso a terra con le ginocchia piegate, manubri all’altezza del petto, gomiti a 45° dal busto. Scendi finché i tricipiti toccano il pavimento, resta fermo 1 secondo, poi spingi forte verso l’alto.',
        muscles: 'Pettorali, tricipiti, spalle anteriori',
        levels: ['Pausa di 1 s a terra', 'Pausa di 2 s a terra e discesa in 3 s', '“1 e ½”: sali a metà, riscendi, poi su fino in fondo'],
      },
      {
        name: 'Rematore a un braccio con appoggio',
        sets: '3 × 10–12 per lato',
        load: '1 manubrio',
        how: 'Mano e ginocchio sul divano, schiena piatta. Tira il gomito verso l’anca, stringi la scapola in alto per 1 secondo, poi scendi in 3 secondi. Il busto non ruota.',
        muscles: 'Gran dorsale, romboidi, deltoide posteriore, bicipiti',
        levels: ['1 s in alto, 3 s in discesa', '2 s in alto', 'Discesa in 4 s e 3 s in alto nell’ultima ripetizione di ogni serie'],
      },
      {
        name: 'Stacco rumeno a una gamba',
        sets: '3 × 8–10 per lato',
        load: '1 manubrio per mano',
        how: 'In piedi su una gamba, ginocchio appena flesso e fermo. Spingi il bacino indietro e lascia salire la gamba libera dietro di te, busto e gamba in linea, manubri che scendono lungo la gamba d’appoggio. Scendi in 3 secondi finché senti tirare il femorale, poi risali stringendo il gluteo. Bacino orizzontale: non ruotarlo verso l’esterno.',
        muscles: 'Femorali, glutei, stabilità di caviglia e anca',
        levels: ['Stacco rumeno a due gambe con discesa in 3 s', '“Kickstand”: piede dietro appoggiato in punta per l’equilibrio', 'A una gamba completo'],
      },
      {
        name: 'Shoulder press in piedi',
        sets: '3 × 8–12',
        load: '1 manubrio per mano',
        how: 'Piedi larghi quanto le spalle, glutei e addome contratti per non inarcare la schiena. Spingi sopra la testa fino quasi a tendere i gomiti, poi scendi controllato.',
        muscles: 'Spalle, tricipiti, core',
        levels: ['Come descritto', 'Discesa in 3 s', 'A un braccio alla volta: il core lavora per non piegarti di lato'],
      },
      {
        name: 'Polpacci a una gamba sul gradino',
        sets: '3 × 12–15 per lato',
        load: '1 manubrio nella mano dello stesso lato',
        how: 'Avampiede sul bordo di un gradino, tallone nel vuoto, l’altra mano al muro per l’equilibrio. Sali in punta più in alto che puoi e resta 2 secondi, poi scendi in 3 secondi fino a sentire allungare il polpaccio sotto il livello del gradino.',
        muscles: 'Polpacci, tendine d’Achille',
        levels: ['A due gambe', 'A una gamba', 'A una gamba + 1 serie a ginocchio leggermente piegato'],
      },
      {
        name: 'Alzate laterali',
        sets: '3 × 12–15',
        load: '1 manubrio per mano',
        how: 'In piedi, manubri lungo i fianchi, gomiti appena flessi. Solleva le braccia di lato fino all’altezza delle spalle, come se versassi da due brocche, poi scendi in 3 secondi senza dondolare.',
        muscles: 'Spalle, trapezio',
        levels: ['Come descritto', 'Pausa di 1 s in alto', 'Discesa in 4 s'],
      },
      {
        name: 'Curl alternato',
        sets: '2 × 10–12',
        load: '1 manubrio per mano',
        how: 'Gomiti fermi ai fianchi, ruota il polso verso l’esterno mentre sali, scendi in 3 secondi senza dondolare.',
        muscles: 'Bicipiti, brachiale',
        levels: ['Come descritto', 'Discesa in 4 s', 'Pausa di 2 s a metà salita'],
      },
      ABS,
    ],
  },
  {
    key: 'B',
    title: 'Scheda B',
    focus: 'Tirata, glutei, stabilità laterale',
    exercises: [
      {
        name: 'Floor press a un braccio',
        sets: '3 × 8–12 per lato',
        load: '1 manubrio',
        how: 'Steso con le ginocchia piegate, un manubrio all’altezza del petto, l’altro braccio a terra di lato. Gomito a 45°, pausa di 1 secondo a terra, poi spingi. Contrai addome e glutei perché il busto non ruoti.',
        muscles: 'Pettorali, tricipiti, spalle anteriori, core',
        levels: ['Pausa di 1 s', 'Pausa di 2 s e discesa in 3 s', 'Con le gambe tese: il core lavora di più per non ruotare'],
      },
      {
        name: 'Rematore a busto flesso',
        sets: '3 × 10–12',
        load: '1 manubrio per mano',
        how: 'Ginocchia flesse, bacino indietro, busto inclinato a circa 45° con la schiena piatta. Tira i due manubri verso l’ombelico stringendo le scapole per 1 secondo, poi scendi in 3 secondi. Il busto resta fermo.',
        muscles: 'Dorsali, romboidi, trapezio, lombari',
        levels: ['1 s in alto', '2 s in alto e discesa in 3 s', 'Alternato: un braccio alla volta, l’altro resta tirato su'],
      },
      {
        name: 'Hip thrust a una gamba',
        sets: '3 × 10–12 per lato',
        load: '1 manubrio sul bacino',
        how: 'Spalle appoggiate al bordo del divano, un piede a terra sotto il ginocchio, l’altra gamba sollevata. Manubrio sul bacino tenuto con le mani. Spingi col tallone fino ad avere corpo e coscia in linea, stringi il gluteo 2 secondi, poi scendi piano.',
        muscles: 'Glutei, femorali',
        levels: ['Ponte glutei a due gambe a terra con manubrio', 'Hip thrust a due gambe con le spalle sul divano', 'Hip thrust a una gamba'],
      },
      {
        name: 'Arnold press',
        sets: '3 × 8–12',
        load: '1 manubrio per mano',
        how: 'In piedi o seduto, manubri davanti al petto con i palmi verso di te. Spingi verso l’alto ruotando i polsi finché i palmi guardano avanti in cima, poi scendi ripercorrendo la rotazione, lento.',
        muscles: 'Spalle, tricipiti',
        levels: ['Come descritto', 'Discesa in 3 s', 'In piedi su una gamba sola (alterna serie)'],
      },
      {
        name: 'Affondo laterale',
        sets: '3 × 8 per lato',
        load: '1 manubrio a due mani al petto',
        how: 'Piedi larghi circa il doppio delle spalle, punte avanti. Spingi il bacino indietro e piega un ginocchio scendendo di lato, l’altra gamba resta tesa. Petto alto, ginocchio sopra il piede. Risali spingendo col piede piegato.',
        muscles: 'Adduttori, glutei, quadricipiti',
        levels: ['A corpo libero, mani al petto', 'Con il manubrio al petto', 'Con il manubrio e 2 s di pausa in basso'],
      },
      {
        name: 'Distensioni sopra la testa',
        sets: '2 × 12–15',
        load: '1 manubrio a due mani',
        how: 'Manubrio impugnato a due mani dietro la testa, gomiti vicini alle orecchie e fermi. Estendi le braccia verso l’alto, poi scendi in 3 secondi.',
        muscles: 'Tricipiti',
        levels: ['Come descritto', 'Discesa in 4 s', 'Pausa di 2 s in basso'],
      },
      {
        name: 'Curl a martello',
        sets: '2 × 10–12',
        load: '1 manubrio per mano',
        how: 'Palmi rivolti verso il corpo per tutto il movimento, gomiti fermi ai fianchi. Sali senza ruotare il polso, scendi in 3 secondi.',
        muscles: 'Brachiale, bicipiti, avambracci',
        levels: ['Come descritto', 'Discesa in 4 s', 'Alternato con pausa di 2 s in alto'],
      },
      ABS,
    ],
  },
];
