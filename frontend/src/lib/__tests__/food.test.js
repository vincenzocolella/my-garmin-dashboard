import { describe, expect, it } from 'vitest';
import { analyzeDay, analyzePeriod, bmrEstimate, dayType, expenditure, KCAL_PER_KG, targets, totals } from '../food';
import { addDays } from '../util';

// minimal analytics object: today 2026-12-10 (Thursday), long run usually on Sunday, key long run still to do
const today = '2026-12-10';
const rows = Array.from({ length: 20 }, (_, i) => ({ date: addDays(today, i - 19), totalKcal: 2600, bmrKcal: 1800, activeKcal: 600 }));
const a = {
  today, rangeStart: addDays(today, -6), rangeDays: 7, rowsAll: rows, activities: [],
  plan: { habits: { longDayName: 'domenica' }, current: { sessions: [{ type: 'Long Run', optional: false, state: 'todo' }] } },
};
const body = { weightKg: 75, heightCm: 180, age: 29, sex: 'M', bmr: bmrEstimate({ weightKg: 75, heightCm: 180, age: 29, sex: 'M' }) };
const food = (days) => ({ days, favorites: [], weights: [] });
const items = (kcal, protein = 140) => [{ id: '1', meal: 'pranzo', name: 'x', kcal, protein, carbs: 200, fat: 70, fiber: 30 }];

describe('energy', () => {
  it('Mifflin-St Jeor resting metabolism', () => {
    expect(body.bmr).toBe(1735); // 750 + 1125 − 145 + 5
    expect(bmrEstimate({ weightKg: 75, heightCm: 180, age: 29, sex: 'F' })).toBe(1569);
  });
  it('past days use the Garmin total, today an end-of-day estimate', () => {
    expect(expenditure(a, addDays(today, -1), body)).toMatchObject({ total: 2600, final: true });
    const t = expenditure(a, today, body);
    expect(t.final).toBe(false);
    expect(t.total).toBe(body.bmr + 600); // full-day resting (never today's partial value) + usual active
  });
  it('days without the Garmin total fall back to resting + active', () => {
    const b = { ...a, rowsAll: [{ date: addDays(today, -1), activeKcal: 500 }] };
    expect(expenditure(b, addDays(today, -1), body)).toMatchObject({ total: 1735 + 500, estimated: true });
  });
});

describe('targets follow the training day', () => {
  it('normal day: burned − 350, protein 1.8 g/kg', () => {
    const t = targets(a, addDays(today, -1), body, 'lose');
    expect(t.kcal).toBe(2250);
    expect(t.protein).toBe(135);
  });
  it('no deficit on the day before the long run and on the long-run day', () => {
    expect(dayType(a, '2026-12-12').key).toBe('preLong'); // Saturday
    expect(targets(a, '2026-12-12', body, 'lose').deficit).toBe(0);
    const withLong = { ...a, activities: [{ date: addDays(today, -1), kind: 'run', long: true }] };
    expect(targets(withLong, addDays(today, -1), body, 'lose')).toMatchObject({ deficit: 0, kcal: 2600 });
  });
  it('half deficit on a quality day, never below the resting metabolism', () => {
    const q = { ...a, activities: [{ date: addDays(today, -1), kind: 'run', hard: true }] };
    expect(targets(q, addDays(today, -1), body, 'lose').deficit).toBe(175);
    const low = { ...a, rowsAll: [{ date: addDays(today, -1), totalKcal: 1900 }] };
    expect(targets(low, addDays(today, -1), body, 'lose').kcal).toBeGreaterThanOrEqual(body.bmr - 10);
  });
});

describe('day and period analysis', () => {
  const y = addDays(today, -1);
  it('flags eating more than burned, and more than the target', () => {
    expect(analyzeDay(a, food({ [y]: { items: items(2700) } }), y, body, 'lose').overBurned).toBe(true);
    const over = analyzeDay(a, food({ [y]: { items: items(2400) } }), y, body, 'lose');
    expect(over.overTarget).toBe(true);
    expect(over.overBurned).toBe(false);
    expect(analyzeDay(a, food({ [y]: { items: items(2200) } }), y, body, 'lose').verdict.tone).toBe('good');
  });
  it('estimated weight change from the logged days', () => {
    const days = Object.fromEntries([1, 2, 3, 4].map((k) => [addDays(today, -k), { items: items(2600 - 770) }]));
    const p = analyzePeriod(a, food(days), body, 'lose');
    expect(p.logged).toBe(4);
    expect(p.avgBalance).toBe(-770);
    expect(p.estKg).toBe(Math.round(((-770 * 4) / KCAL_PER_KG) * 10) / 10);
  });
  it('totals', () => {
    expect(totals([{ kcal: 100.4, protein: 5 }, { kcal: 200, protein: '3' }])).toMatchObject({ kcal: 300, protein: 8, carbs: 0 });
  });
});

describe('resting calories accrue during the day (Garmin)', () => {
  // complete days: 1850 resting; today, mid-afternoon, Garmin reports only the part accrued so far
  const rows2 = [...Array.from({ length: 14 }, (_, i) => ({ date: addDays(today, i - 14), totalKcal: 2100, bmrKcal: 1850, activeKcal: 250 })), { date: today, totalKcal: 1500, bmrKcal: 1315, activeKcal: 185 }];
  const b2 = { ...a, rowsAll: rows2 };
  it('the resting metabolism comes from complete days, not from today’s partial value', async () => {
    const { bodyOf } = await import('../food');
    expect(bodyOf(b2, { weights: [] }, { age: 29 }, {}).bmr).toBe(1850);
  });
  it('today’s end-of-day estimate uses the full-day resting value', () => {
    const bodyG = { ...body, bmr: 1850 };
    expect(expenditure(b2, today, bodyG).total).toBe(1850 + 250);
  });
  it('a past day saved while still in progress is not taken at face value', () => {
    const b3 = { ...a, rowsAll: [{ date: addDays(today, -1), totalKcal: 1400, bmrKcal: 1200, activeKcal: 200 }] };
    expect(expenditure(b3, addDays(today, -1), { ...body, bmr: 1850 })).toMatchObject({ total: 2050, estimated: true });
  });
});
