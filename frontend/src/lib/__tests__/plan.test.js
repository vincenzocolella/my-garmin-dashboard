import { describe, expect, it } from 'vitest';
import { matchPlan, matchScore, pacesFor, resolveText } from '../plan';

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
  // week 9 = 28 Dec 2026 – 3 Jan 2027 (checkpoint: 6 km at goal pace in 12 km), week 10 = 4-10 Jan, week 13 = 25-31 Jan (10 km test)
  const laps = (easyKm, block, easyAfter = 0) => [
    ...Array.from({ length: easyKm }, () => [1000, 420, 148]),
    ...block.map(([pace, hr]) => [1000, pace, hr]),
    ...Array.from({ length: easyAfter }, () => [1000, 430, 150]),
  ];
  const gateRun = (pace, hr) => run('2027-01-02', 12, { laps: laps(3, Array.from({ length: 6 }, () => [pace, hr]), 3), duration: 12 * 400 });
  const long = (date, km) => run(date, km, { duration: km * 420 });
  // key sessions of weeks 1-8 done, so missed-session rules don't interfere
  const keysDone = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15], ['2026-12-20', 16], ['2026-12-27', 17]].map(([d, km]) => long(d, km));

  it('paces per goal: race, threshold (−8 s), repeats (−38 s)', () => {
    expect(pacesFor('C')).toMatchObject({ RP: 336, T: 328, I: 298 });
    expect(pacesFor('B').RP).toBe(322);
    expect(pacesFor('A').RP).toBe(311);
    expect(resolveText('6 km a {RP}/km, soglia {T-3}–{T+2}', 'B')).toBe('6 km a 5:22/km, soglia 5:11–5:16');
  });
  it('the plan starts at C with the C paces', () => {
    const { goal, weeks } = matchPlan(keysDone, '2026-12-28');
    expect(goal).toBe('C');
    expect(weeks.find((w) => w.week === 9).sessions[0].desc).toContain('5:36/km');
  });
  it('checkpoint held comfortably at goal pace → one level up, next weeks use the new paces', () => {
    const { goal, gates, weeks } = matchPlan([...keysDone, gateRun(335, 170)], '2027-01-05');
    expect(gates[0].newGoal).toBe('B');
    expect(goal).toBe('B');
    expect(weeks.find((w) => w.week === 10).sessions[0].desc).toContain('5:24/km'); // {RP+2} at B
  });
  it('a hard checkpoint never goes below C, a slow block cannot promote', () => {
    expect(matchPlan([...keysDone, gateRun(335, 181)], '2027-01-05').goal).toBe('C');
    expect(matchPlan([...keysDone, gateRun(350, 165)], '2027-01-05').goal).toBe('C');
  });
  it('the 10 km test sets the goal directly', () => {
    const test = run('2027-01-30', 13, { laps: laps(2, Array.from({ length: 10 }, () => [295, 182]), 1), duration: 13 * 330 });
    const { goal, gates } = matchPlan([...keysDone, gateRun(335, 170), test], '2027-02-01');
    expect(gates[1].grade).toBe('A');
    expect(goal).toBe('A');
  });
  it('two key sessions missed in a row → one level down', () => {
    // promoted to B in week 9, then weeks 10 and 11 skipped
    const { goal, history } = matchPlan([...keysDone, gateRun(335, 170)], '2027-01-21');
    expect(goal).toBe('C');
    expect(history.at(-1).why).toMatch(/saltate/);
  });
});

describe('checkpoints: robust to the wrist sensor, never use the self-reported effort', () => {
  const easy = [1000, 420, 148];
  const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15], ['2026-12-20', 16], ['2026-12-27', 17]]
    .map(([d, km], i) => ({ id: 500 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
  const gate = (block, extra = {}) => {
    const laps = [easy, easy, easy, ...block, easy, easy, easy];
    return { id: 1, kind: 'run', date: '2027-01-02', start: '2027-01-02 09:00:00', distance: 12000, duration: laps.reduce((t, l) => t + l[1], 0), hard: false, laps, ...extra };
  };
  const goalAfter = (block, extra) => matchPlan([...keys, gate(block, extra)], '2027-01-05').gates[0];
  const steady = (hr) => Array.from({ length: 6 }, () => [1000, 334, hr]);

  it('RPE is ignored: a 10/10 does not stop a promotion the data supports', () => {
    expect(goalAfter(steady(168), { rpe: 10 }).newGoal).toBe('B');
  });
  it('one bpm does not flip the decision: 175 and 176 both stay', () => {
    expect(goalAfter(steady(175)).newGoal).toBe('C');
    expect(goalAfter(steady(176)).newGoal).toBe('C');
    expect(goalAfter(steady(176)).detail).toMatch(/resti/);
  });
  it('a strong cardiac drift inside the block is a reason to step down', () => {
    // promote first (week 9), then week 15 is not reached here: test the drift on the week-9 block from B by
    // checking the decision text: HR rising 150 → 172 at the same pace = drift > 8%
    const drifting = [[1000, 334, 150], [1000, 334, 152], [1000, 334, 155], [1000, 334, 166], [1000, 334, 170], [1000, 334, 172]];
    const g = goalAfter(drifting);
    expect(g.drift).toBeGreaterThanOrEqual(8);
    expect(g.detail).toMatch(/deriva/);
    expect(g.newGoal).toBe('C'); // down from C stays C
  });
  it('a fading last km is a reason to step down; without HR there is no promotion', () => {
    const fading = [...Array.from({ length: 5 }, () => [1000, 334, 166]), [1000, 352, 168]];
    expect(goalAfter(fading).detail).toMatch(/ultimo km/);
    expect(goalAfter(Array.from({ length: 6 }, () => [1000, 334, null])).newGoal).toBe('C');
  });
});
