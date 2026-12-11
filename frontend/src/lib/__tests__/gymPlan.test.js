import { describe, expect, it } from 'vitest';
import { GYM_PLAN } from '../gymPlan';

describe('gym program (two 12 kg dumbbells, fixed load)', () => {
  it('has sheets A and B, every exercise with sets, muscles and 3 progression levels', () => {
    expect(GYM_PLAN.map((s) => s.key)).toEqual(['A', 'B']);
    for (const s of GYM_PLAN) {
      expect(s.exercises.length).toBeGreaterThanOrEqual(7);
      for (const e of s.exercises) {
        expect(e.sets).toMatch(/\d/);
        expect(e.muscles.length).toBeGreaterThan(3);
        expect(e.levels).toHaveLength(3);
      }
    }
  });
  it('pairs exercises two by two (supersets)', () => {
    for (const s of GYM_PLAN) {
      const count = {};
      s.exercises.forEach((e) => (count[e.pair] = (count[e.pair] ?? 0) + 1));
      expect(Object.values(count).every((n) => n <= 2)).toBe(true);
    }
  });
  it('covers what a half-marathon runner needs: single-leg work, calves, lateral hip', () => {
    const names = GYM_PLAN.flatMap((s) => s.exercises.map((e) => e.name.toLowerCase())).join(' | ');
    expect(names).toMatch(/bulgaro/);
    expect(names).toMatch(/una gamba/);
    expect(names).toMatch(/polpacci/);
    expect(names).toMatch(/laterale/);
  });
});
