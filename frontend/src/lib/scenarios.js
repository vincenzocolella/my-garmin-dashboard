// Demo scenarios (labels only): kept apart from the generator so the main bundle stays small.
export const SCENARIOS = {
  balanced: { label: 'Bilanciato', desc: 'Blocco di costruzione progressivo, recupero adeguato.' },
  overtraining: { label: 'Overtraining', desc: 'Ultime 3 settimane: volume +70%, easy run troppo veloci, leg day prima delle ripetute.' },
  peak: { label: 'Peak Form', desc: 'Scarico pre-gara di 12 giorni: TSB positivo, HRV in salita.' },
  sleep_deprivation: { label: 'Sleep Deprivation', desc: 'Ultimi 10 giorni a ~5h di sonno, stress serale alto.' },
};
