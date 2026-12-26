import { describe, expect, it } from 'vitest';
import { planWeeksFor } from '../plan';
import { describeSteps, workoutFor } from '../workout';

const sessions = planWeeksFor('C').flatMap((w) => w.runs.map((s) => ({ s, week: w.week })));
const byId = (id) => sessions.find((x) => x.s.id === id);

describe('Garmin workouts from the plan text', () => {
  it('every session of the plan, at every goal, becomes a workout close to its planned distance', () => {
    for (const { s, week } of ['C', 'B', 'A'].flatMap((g) => planWeeksFor(g).flatMap((w) => w.runs.map((x) => ({ s: x, week: w.week }))))) {
      const wo = workoutFor(s, week);
      expect(wo, s.id).not.toBeNull();
      expect(Math.abs(wo.km - s.targetKm) / s.targetKm, s.id).toBeLessThanOrEqual(0.1);
    }
  });
  it('week 9 “Tempo spezzato”: warm-up, 3 × 8 min at threshold with 2 min recoveries, cool-down', () => {
    const { s, week } = byId('w9r1');
    const wo = workoutFor(s, week);
    expect(wo.name).toBe('S9 · Tempo spezzato');
    expect(wo.steps[0]).toEqual({ type: 'warmup', end: 'distance', value: 2000 });
    expect(wo.steps[1]).toEqual({ type: 'repeat', n: 3, steps: [{ type: 'interval', end: 'time', value: 480, pace: [325, 330] }, { type: 'recovery', end: 'time', value: 120 }] });
    expect(wo.steps[2].type).toBe('cooldown');
    expect(describeSteps(wo.steps)).toBe('2 km riscaldamento · 3 × (8′ a 5:25–5:30 · 2′ recupero) · 1,8 km defaticamento');
  });
  it('long runs: easy kilometres with a heart-rate cap, then the block at its pace', () => {
    const { s, week } = byId('w8r2');
    expect(workoutFor(s, week).steps).toEqual([
      { type: 'easy', end: 'distance', value: 12000, hr: [128, 153] },
      { type: 'interval', end: 'distance', value: 5000, pace: [335, 345] },
    ]);
  });
  it('paces follow the goal', () => {
    const b = planWeeksFor('B').flatMap((w) => w.runs).find((s) => s.id === 'w7r1');
    expect(workoutFor(b, 7).steps[1].pace).toEqual([317, 327]); // 5:22 at B
  });
  it('race day: one step per section of the race plan', () => {
    const { s, week } = byId('w22r2');
    expect(workoutFor(s, week).steps.map((x) => x.value)).toEqual([5000, 11000, 5100]);
  });
  it('unknown text gives no workout instead of a wrong one', () => {
    expect(workoutFor({ type: 'Tempo', targetKm: 8, desc: '8 km: corri come ti senti → poi vediamo.' }, 1)).toBeNull();
  });
});
