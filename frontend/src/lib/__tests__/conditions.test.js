import { describe, expect, it } from 'vitest';
import { computeAnalytics } from '../analytics';
import { flatDistance, heatPenalty, hrHeatOffset, lapEquivPace, runConditions } from '../conditions';
import { matchPlan } from '../plan';

describe('grade and temperature', () => {
  it('a climb costs ~6 m of flat per metre, a descent gives back ~3', () => {
    expect(flatDistance(1000, 40, 10)).toBe(1210);
    expect(flatDistance(1000, 0, 100)).toBe(850); // never below 85%
    expect(lapEquivPace([1000, 390, 150, 40, 10], 12)).toBeCloseTo(390 / 1.21, 1); // 6:30 uphill ≈ 5:22 on the flat
  });
  it('heat and cold slow the pace, mild temperatures do not', () => {
    expect(heatPenalty(10)).toBe(0);
    expect(heatPenalty(25)).toBeCloseTo(0.035);
    expect(heatPenalty(0)).toBeCloseTo(0.01);
    expect(heatPenalty(null)).toBe(0);
    expect(hrHeatOffset(26)).toBe(6);
    expect(hrHeatOffset(40)).toBe(8);
  });
  it('whole-run fallback uses the total climb as a loop', () => {
    const c = runConditions({ distance: 10000, duration: 3600, elevation: 100, laps: null, weather: { tempC: 10 } });
    expect(c.climb).toBe(100);
    expect(c.gradePct).toBe(3); // +300 m equivalent on 10 km
    expect(c.equivPace).toBeCloseTo(360 / 1.03, 1);
  });
});

describe('efficiency and checkpoints use the equivalent pace', () => {
  const lapsFlat = Array.from({ length: 10 }, () => [1000, 360, 150, 0, 0]);
  const lapsHilly = Array.from({ length: 10 }, () => [1000, 360 * 1.2, 150, 40, 10]); // 20% slower, +40/−10 m per km
  const act = (id, date, laps) => ({ id, date, start: `${date} 09:00:00`, kind: 'run', type: 'running', name: 'x', distance: 10000, duration: laps.reduce((t, l) => t + l[1], 0), avgHr: 150, laps, weather: { tempC: 10 } });
  it('a hilly run at the same effort has (almost) the same EF as a flat one', () => {
    const a = computeAnalytics({ today: '2026-12-10', days: [], activities: [act(1, '2026-12-01', lapsFlat), act(2, '2026-12-05', lapsHilly)], profile: {} }, { rangeDays: 30 });
    const [flat, hilly] = [1, 2].map((id) => a.activities.find((x) => x.id === id));
    expect(hilly.efRaw).toBeLessThan(flat.efRaw * 0.9);
    expect(Math.abs(hilly.ef / flat.ef - 1)).toBeLessThan(0.02);
  });
  it('a checkpoint block run uphill can still promote', () => {
    // week 9 checkpoint: 6 km at the C pace 5:36 → uphill at 6:20 raw ≈ 5:14 flat-equivalent, HR 170
    const easy = [1000, 420, 148, 0, 0];
    const laps = [easy, easy, easy, ...Array.from({ length: 6 }, () => [1000, 380, 170, 40, 10]), easy, easy, easy];
    const keys = [['2026-11-08', 6], ['2026-11-15', 12], ['2026-11-22', 13], ['2026-11-29', 14], ['2026-12-06', 10], ['2026-12-13', 15], ['2026-12-20', 16], ['2026-12-27', 17]]
      .map(([d, km], i) => ({ id: 100 + i, kind: 'run', date: d, start: `${d} 09:00:00`, distance: km * 1000, duration: km * 420, hard: false }));
    const gate = { id: 1, kind: 'run', date: '2027-01-02', start: '2027-01-02 09:00:00', distance: 12000, duration: laps.reduce((t, l) => t + l[1], 0), hard: false, laps, weather: { tempC: 8 } };
    const { gates } = matchPlan([...keys, gate], '2027-01-05');
    expect(gates[0].newGoal).toBe('B');
    expect(gates[0].detail).toMatch(/in piano/);
  });
});
