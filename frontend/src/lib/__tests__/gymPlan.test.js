import { describe, expect, it } from 'vitest';
import { GYM_PLAN } from '../gymPlan';

describe('gym program (dumbbells, A/B)', () => {
  it('has sheets A and B, every exercise with sets and muscles, real exercises with 3 levels', () => {
    expect(GYM_PLAN.map((s) => s.key)).toEqual(['A', 'B']);
    for (const s of GYM_PLAN) {
      for (const e of s.exercises) {
        expect(e.sets.length).toBeGreaterThan(0);
        expect(e.muscles).not.toMatch(/\(/); // no parentheses
        if (!e.abs) expect(e.levels).toHaveLength(3);
      }
    }
  });
  it('legs reduced: at most 2 leg exercises per sheet, no quad-dominant squats', () => {
    const legs = /gamba|polpacci|hip thrust|affondo|squat|stacco/i;
    for (const s of GYM_PLAN) expect(s.exercises.filter((e) => legs.test(e.name)).length).toBeLessThanOrEqual(2);
    expect(GYM_PLAN.flatMap((s) => s.exercises.map((e) => e.name)).join(' ')).not.toMatch(/squat/i);
  });
  it('abs: a generic placeholder at the end of each sheet', () => {
    for (const s of GYM_PLAN) {
      expect(s.exercises.at(-1).name).toBe('Esercizio addominale');
      expect(s.exercises.filter((e) => /dead bug|plank/i.test(e.name))).toHaveLength(0);
    }
  });
});
