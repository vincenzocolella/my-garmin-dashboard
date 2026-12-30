import { describe, expect, it } from 'vitest';
import { matchPlan, matchScore, pacesFor, parseReps, resolveText, structureFit } from '../plan';

// week 3 = 16-22 Nov 2026 (key: Long Run 13 km), week 4 = 23-29 Nov (key: Long Run 14 km)
const TODAY = '2026-11-23';
let id = 0;
const run = (date, km, extra = {}) => ({ id: ++id, kind: 'run', date, start: `${date} 09:00:00`, distance: km * 1000, duration: km * 400, hard: false, avgHr: 145, ...extra });
const keyOf = (weeks, n) => weeks.find((w) => w.week === n).sessions.find((s) => !s.optional);

describe('matchScore', () => {
  it('rejects runs of a very different length', () => {
    const long13 = { type: 'Long Run', targetKm: 13 };
    expect(matchScore(long13, run(TODAY, 13))).toBe(1);
    expect(matchScore(long13, run(TODAY, 6))).toBe(0);
    expect(matchScore(long13, run(TODAY, 25))).toBe(0);
  });
});

describe('late recovery of a missed key session', () => {
  it('a missed key session stays recoverable until Wednesday', () => {
    const { weeks } = matchPlan([], TODAY);
    expect(keyOf(weeks, 3).state).toBe('missed');
    expect(keyOf(weeks, 3).recoverable).toBe(true);
    expect(keyOf(matchPlan([], "2026-11-26").weeks, 3).recoverable).toBe(false);
  });
  it('13 km on Monday recover last week’s 13 km long run, this week’s stays to do', () => {
    const { weeks } = matchPlan([run(TODAY, 13)], TODAY);
    expect(keyOf(weeks, 3).state).toBe('done');
    expect(keyOf(weeks, 3).match.late).toBe(true);
    expect(keyOf(weeks, 4).state).toBe('todo');
    expect(weeks.find((w) => w.week === 4).extra).toHaveLength(0);
  });
  it('a later 14 km still counts for this week', () => {
    const { weeks } = matchPlan([run(TODAY, 13), run('2026-11-28', 14)], '2026-11-29');
    expect(keyOf(weeks, 3).state).toBe('done');
    expect(keyOf(weeks, 4).state).toBe('done');
  });
  it('a short easy run does not recover a long run', () => {
    const { weeks } = matchPlan([run(TODAY, 6)], TODAY);
    expect(keyOf(weeks, 3).state).toBe('missed');
    expect(weeks.find((w) => w.week === 4).extra).toHaveLength(1);
  });
  it('after Wednesday a run goes to the current week', () => {
    const { weeks } = matchPlan([run('2026-11-26', 13)], '2026-11-26');
    expect(keyOf(weeks, 3).state).toBe('missed');
    expect(keyOf(weeks, 4).state).not.toBe('todo');
  });
});

describe('goals A 1:50 · B 1:54 · C 1:59 and goal-dependent paces', () => {
  // week 7 = 14-20 Dec 2026 (checkpoint: 6 km at goal pace in 12 km), week 8 = 21-27 Dec, week 10 = 4-10 Jan, week 13 = 25-31 Jan (10 km test)
  const laps = (easyKm, block, easyAfter = 0) => [
    ...Array.from({ length: easyKm }, () => [1000, 420, 148]),
    ...block.map(([pace, hr]) => [1000, pace, hr]),
    ...Array.from({ length: easyAfter }, () => [1000, 430, 150]),
  ];
  const gateRun = (pace, hr) => run('2026-12-19', 12, { laps: laps(3, Array.from({ length: 6 }, () => [pace, hr]), 3), duration: 12 * 400 });
  const long = (date, km) => run(date, km, { duration: km * 420 });
  // key sessions of weeks 1-6 done, so missed-session rules don't interfere
  const keysDone = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15]].map(([d, km]) => long(d, km));

  it('paces per goal: race, threshold (−8 s), repeats (−38 s)', () => {
    expect(pacesFor('C')).toMatchObject({ RP: 336, T: 328, I: 298 });
    expect(pacesFor('B').RP).toBe(322);
    expect(pacesFor('A').RP).toBe(311);
    expect(resolveText('6 km a {RP}/km, soglia {T-3}–{T+2}', 'B')).toBe('6 km a 5:22/km, soglia 5:11–5:16');
  });
  it('the plan starts at C with the C paces', () => {
    const { goal, weeks } = matchPlan(keysDone, '2026-12-14');
    expect(goal).toBe('C');
    expect(weeks.find((w) => w.week === 7).sessions[0].desc).toContain('5:36/km');
  });
  it('checkpoint held comfortably at goal pace → one level up, next weeks use the new paces', () => {
    const { goal, gates, weeks } = matchPlan([...keysDone, gateRun(335, 170)], '2026-12-22');
    expect(gates[0].newGoal).toBe('B');
    expect(goal).toBe('B');
    expect(weeks.find((w) => w.week === 10).sessions.find((s) => s.id === 'w10r2').desc).toContain('5:24/km'); // {RP+2} at B
  });
  it('a hard checkpoint never goes below C, a slow block cannot promote', () => {
    expect(matchPlan([...keysDone, gateRun(335, 181)], '2026-12-22').goal).toBe('C');
    expect(matchPlan([...keysDone, gateRun(350, 165)], '2026-12-22').goal).toBe('C');
  });
  it('the 10 km test sets the goal directly', () => {
    // week 17 (22-28 Feb), after the holiday
    const test = run('2027-02-27', 13, { laps: laps(2, Array.from({ length: 10 }, () => [295, 182]), 1), duration: 13 * 330, hard: true });
    const { goal, gates } = matchPlan([...keysDone, gateRun(335, 170), test], '2027-03-01');
    expect(gates.find((g) => g.runId === 'w17r2').grade).toBe('A');
    expect(goal).toBe('A');
  });
  it('two key sessions missed in a row → one level down', () => {
    // promoted to B in week 7, then weeks 8 and 9 skipped
    const { goal, history } = matchPlan([...keysDone, gateRun(335, 170)], '2027-01-08');
    expect(goal).toBe('C');
    expect(history.at(-1).why).toMatch(/saltate/);
  });
});

describe('checkpoints: wide HR band, never the self-reported effort', () => {
  const easy = [1000, 420, 148];
  const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15]]
    .map(([d, km], i) => ({ id: 500 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const gate = (pace, hr, extra = {}) => {
    const laps = [easy, easy, easy, ...Array.from({ length: 6 }, () => [1000, pace, hr]), easy, easy, easy];
    return { id: 1, kind: 'run', date: '2026-12-19', start: '2026-12-19 09:00:00', distance: 12000, duration: laps.reduce((t, l) => t + l[1], 0), hard: false, laps, ...extra };
  };
  const after = (pace, hr, extra) => matchPlan([...keys, gate(pace, hr, extra)], '2026-12-22').gates[0];

  it('RPE is ignored: a 10/10 does not stop a promotion, a 3/10 does not give one', () => {
    expect(after(334, 172, { rpe: 10 }).newGoal).toBe('B');
    expect(after(334, 177, { rpe: 3 }).newGoal).toBe('C');
  });
  it('one bpm does not flip the decision: 174 to 180 all stay', () => {
    for (const hr of [174, 175, 176, 178, 180]) expect(after(334, hr).detail).toMatch(/resti su C/);
  });
  it('≤ 173 at goal pace goes up, ≥ 181 goes down, a slow block cannot go up', () => {
    expect(after(334, 173).newGoal).toBe('B');
    expect(after(334, 181).detail).toMatch(/scendi/);
    expect(after(350, 165).detail).toMatch(/più lento del ritmo obiettivo/);
  });
});

describe('sessions done early', () => {
  // weeks 1-6 key sessions done; week 7 checkpoint (14-20 Dec) run on Saturday 12 Dec instead
  const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-07', 15]]
    .map(([d, km], i) => ({ id: 700 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const easy = [1000, 420, 148];
  const laps = [easy, easy, easy, ...Array.from({ length: 6 }, () => [1000, 335, 170]), easy, easy, easy];
  const control = { id: 1, kind: 'run', date: '2026-12-12', start: '2026-12-12 09:00:00', distance: 12000, duration: laps.reduce((t, l) => t + l[1], 0), hard: true, laps };
  const keyOfWeek = (weeks, n) => weeks.find((w) => w.week === n).sessions.find((s) => !s.optional);

  it('the week-7 checkpoint run two days early counts for week 7 and is graded', () => {
    const { weeks, gates, goal } = matchPlan([...keys, control], '2026-12-12');
    const k7 = keyOfWeek(weeks, 7);
    expect(k7.state).toBe('done');
    expect(k7.match.early).toBe(true);
    expect(gates[0].newGoal).toBe('B');
    expect(goal).toBe('B');
    expect(weeks.find((w) => w.week === 6).extra).toHaveLength(0); // not listed as an extra run of week 6
  });
  it('an easy Saturday run does not count early for next week’s sessions', () => {
    const easyRun = { id: 2, kind: 'run', date: '2026-12-12', start: '2026-12-12 09:00:00', distance: 8000, duration: 8 * 420, hard: false };
    const { weeks } = matchPlan([...keys, easyRun], '2026-12-12');
    expect(weeks.find((w) => w.week === 7).sessions.every((s) => !s.match)).toBe(true);
    expect(weeks.find((w) => w.week === 6).extra).toHaveLength(1);
  });
});

describe('next week’s session done early, any day of the week', () => {
  const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-07', 15]]
    .map(([d, km], i) => ({ id: 800 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const easy = [1000, 420, 148];
  const ctrlLaps = [easy, easy, easy, ...Array.from({ length: 6 }, () => [1000, 335, 170]), easy, easy, easy];
  const control = { id: 1, kind: 'run', date: '2026-12-12', start: '2026-12-12 09:00:00', distance: 12000, duration: ctrlLaps.reduce((t, l) => t + l[1], 0), hard: true, laps: ctrlLaps };
  const run16 = (extra) => ({ id: 2, kind: 'run', date: '2026-12-16', start: '2026-12-16 18:00:00', distance: 10000, duration: 10 * 390, hard: false, ...extra });
  const s8 = (weeks) => weeks.find((w) => w.week === 8).sessions.find((s) => s.id === 'w8r1');

  it('a 10 km fartlek on Wednesday of week 7 counts as week 8’s “Fartlek 1 min/1 min”, done', () => {
    const { weeks } = matchPlan([...keys, control, run16({ anaerobicTE: 2.1, teLabel: 'VO2MAX' })], '2026-12-16');
    expect(s8(weeks).state).toBe('done');
    expect(s8(weeks).match.early).toBe(true);
    expect(weeks.find((w) => w.week === 7).extra).toHaveLength(0);
  });
  it('an easy 10 km the same day does not count as the fartlek', () => {
    const { weeks } = matchPlan([...keys, control, run16({ anaerobicTE: 0.3, teLabel: 'BASE' })], '2026-12-16');
    expect(s8(weeks).match).toBeNull();
    expect(weeks.find((w) => w.week === 7).extra).toHaveLength(1);
  });
});

describe('structured Garmin workouts are recognised from their laps', () => {
  // 26 Dec 2026 (Saturday of week 8): 2 km easy → 3 × 8 min at T with 2 min recoveries, recorded as a Garmin workout
  // (8 min steps split by the 1 km auto-lap, 2 min recovery laps of exactly 120.0 s) = week 9's "Tempo spezzato"
  const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-07', 15], ['2026-12-19', 12], ['2026-12-23', 17]]
    .map(([d, km], i) => ({ id: 900 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const laps = [[1000, 410, 141], [1000, 413.1, 153], [1000, 320.8, 171], [475, 159.2, 178], [264, 120, 167], [1000, 325.8, 175], [486, 154.2, 179],
    [258, 120, 166], [1000, 336.4, 175], [474, 143.7, 182], [1000, 334.9, 175], [1000, 330.3, 177], [900, 304.5, 178], [166, 54.3, 182]];
  const workout = { id: 1, kind: 'run', date: '2026-12-26', start: '2026-12-26 10:00:00', distance: 10020, duration: 3527, anaerobicTE: 0, teLabel: 'VO2MAX', laps };
  const session = (weeks, id) => weeks.flatMap((w) => w.sessions).find((s) => s.id === id);
  const w9r1 = { desc: '9 km: 2 km facili → 3 × 8 min a 5:28/km (recupero 2 min di trotto) → facile.' };
  const w8r1 = { desc: '8 km: 3 km facili → 8 × 1 min a 5:00/km con 1 min facile in mezzo → facile fino a 8 km.' };

  it('reads repeats and recoveries from the session text', () => {
    expect(parseReps(w9r1)).toEqual({ n: 3, recSec: 120 });
    expect(parseReps(w8r1)).toEqual({ n: 8, recSec: 60 });
    expect(parseReps({ desc: '17 km: 12 km facili → 5 km a 5:40/km.' })).toBeNull();
  });
  it('2 min recovery laps fit 3 × 8 min, not the 1 min/1 min fartlek; auto-laps alone say nothing', () => {
    expect(structureFit(w9r1, laps)).toBe(1);
    expect(structureFit(w8r1, laps)).toBe(-1);
    expect(structureFit(w9r1, Array.from({ length: 10 }, () => [1000, 330, 170]))).toBe(0);
  });
  it('on Saturday of week 8 it counts early for week 9, not as week 8’s fartlek', () => {
    const { weeks } = matchPlan([...keys, workout], '2026-12-26');
    expect(session(weeks, 'w8r1').match).toBeNull();
    expect(session(weeks, 'w9r1').state).toBe('done');
    expect(session(weeks, 'w9r1').match.early).toBe(true);
    expect(weeks.find((w) => w.week === 8).extra).toHaveLength(0);
  });
  it('still counted once week 9 starts', () => {
    expect(session(matchPlan([...keys, workout], '2026-12-29').weeks, 'w9r1').state).toBe('done');
  });
  it('the 16 Dec fartlek (auto-laps only) counts for week 8, the 26 Dec workout for week 9', () => {
    // real laps of 16 Dec: 3 km easy, about 3 km hard, easy to 10 km, no structured workout
    const fartlek = { id: 2, kind: 'run', date: '2026-12-16', start: '2026-12-16 18:00:00', distance: 10000, duration: 3900, anaerobicTE: 2.1, teLabel: 'LACTATE_THRESHOLD',
      laps: [[1000, 418, 131], [1000, 402, 151], [1000, 428, 152], [1000, 314, 169], [1000, 326, 178], [1000, 335, 174], [1000, 421, 159], [1000, 424, 150], [1000, 410, 152], [1000, 423, 154]] };
    const control = { id: 3, kind: 'run', date: '2026-12-12', start: '2026-12-12 09:00:00', distance: 12000, duration: 4560, hard: true,
      laps: [[1000, 383, 131], [1000, 415, 132], [1000, 433, 157], ...Array.from({ length: 7 }, () => [1000, 338, 176]), [1000, 467, 153], [1000, 463, 145]] };
    const { weeks } = matchPlan([...keys.filter((k) => k.date !== '2026-12-19'), control, fartlek, workout], '2026-12-26');
    expect(session(weeks, 'w7r1').match.run.id).toBe(3);
    expect(session(weeks, 'w8r1').match.run.id).toBe(2);
    expect(session(weeks, 'w9r1').match.run.id).toBe(1);
    expect(weeks.filter((w) => w.week >= 7 && w.week <= 8).every((w) => w.extra.length === 0)).toBe(true);
  });
  it('the same run with auto-laps only still counts as this week’s fartlek', () => {
    const auto = { ...workout, laps: Array.from({ length: 10 }, () => [1000, 352, 170]) };
    const { weeks } = matchPlan([...keys, auto], '2026-12-26');
    expect(session(weeks, 'w8r1').match?.run.id).toBe(1);
    expect(session(weeks, 'w9r1').match).toBeNull();
  });
});

describe('two mandatory sessions a week, one optional, holiday 19 Jan – 7 Feb', () => {
  const longs = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15], ['2026-12-19', 12], ['2026-12-23', 17], ['2026-12-28', 16]]
    .map(([d, km], i) => ({ id: 1000 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const week = (weeks, n) => weeks.find((w) => w.week === n);

  it('from week 10: two mandatory sessions and one optional easy run, weeks 12-14 without runs', () => {
    const { weeks } = matchPlan([], '2027-01-04');
    for (const n of [10, 11, 15, 16, 17, 18, 19, 20, 21, 22]) {
      expect(week(weeks, n).sessions.filter((s) => !s.optional), `week ${n}`).toHaveLength(2);
      expect(week(weeks, n).sessions.filter((s) => s.optional), `week ${n}`).toHaveLength(1);
    }
    for (const n of [12, 13, 14]) expect(week(weeks, n).sessions).toHaveLength(0);
    expect(week(weeks, 12).start).toBe('2027-01-18');
    expect(week(weeks, 15).start).toBe('2027-02-08');
  });
  it('the holiday does not count as missed sessions and does not lower the goal', () => {
    const w10 = [{ id: 1, date: '2027-01-06', km: 10, hard: true }, { id: 2, date: '2027-01-10', km: 18 }, { id: 3, date: '2027-01-13', km: 8, hard: true }, { id: 4, date: '2027-01-17', km: 16 }]
      .map(({ id, date, km, hard }) => ({ id, kind: 'run', date, start: `${date} 09:00:00`, distance: km * 1000, duration: km * 400, hard: Boolean(hard) }));
    const { weeks, history } = matchPlan([...longs, ...w10], '2027-02-08');
    expect(week(weeks, 10).sessions.filter((s) => !s.optional).every((s) => s.state === 'done')).toBe(true);
    expect(week(weeks, 11).sessions.filter((s) => !s.optional).every((s) => s.state === 'done')).toBe(true);
    expect(history.filter((h) => /saltate/.test(h.why))).toHaveLength(0);
  });
  it('a run in Mexico is an extra run, not a plan session', () => {
    const beach = { id: 9, kind: 'run', date: '2027-01-27', start: '2027-01-27 08:00:00', distance: 6000, duration: 2400, hard: false };
    const { weeks } = matchPlan([...longs, beach], '2027-01-28');
    expect(week(weeks, 13).extra).toHaveLength(1);
  });
  it('the optional run is not needed: both mandatory sessions done = week done, no missed session', () => {
    const tempo = { id: 5, kind: 'run', date: '2027-01-06', start: '2027-01-06 18:00:00', distance: 10000, duration: 3900, hard: true };
    const long = { id: 6, kind: 'run', date: '2027-01-10', start: '2027-01-10 09:00:00', distance: 18000, duration: 18 * 420, hard: false };
    const { weeks } = matchPlan([...longs, tempo, long], '2027-01-11');
    const w = week(weeks, 10);
    expect(w.sessions.find((s) => s.id === 'w10r1').match.run.id).toBe(5);
    expect(w.sessions.find((s) => s.id === 'w10r2').match.run.id).toBe(6);
    expect(w.sessions.find((s) => s.optional).state).toBe('skipped');
  });
});
