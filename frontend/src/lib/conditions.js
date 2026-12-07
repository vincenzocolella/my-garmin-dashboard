// Running conditions: grade and temperature turned into an "equivalent pace" (flat ground, 5-15 °C),
// so that efficiency trends and plan checkpoints compare like with like.
import { isNum } from './util';

/**
 * Grade: each metre of climb costs about as much as 6 m on the flat, each metre of descent gives back about 3
 * (Minetti 2002 energy cost of running at ±5% grade, conservative on downhills where runners save less in practice).
 */
export const CLIMB_M = 6;
export const DESCENT_M = 3;
/** Temperature: pace worsens ~0.35%/°C above 15 °C and ~0.2%/°C below 5 °C (Ely 2007, Vihma 2010, race data). */
export const HEAT_FROM = 15;
export const HEAT_PCT = 0.35;
export const COLD_FROM = 5;
export const COLD_PCT = 0.2;
/** HR in the heat: about +1 bpm per °C above 20 °C (used for the plan checkpoints' HR thresholds). */
export const HR_HEAT_FROM = 20;

/** Flat-equivalent distance of a stretch with known climb and descent (never below 85% of the real distance). */
export const flatDistance = (dist, climb, descent) => Math.max(dist * 0.85, dist + CLIMB_M * (climb || 0) - DESCENT_M * (descent || 0));

/** Fraction by which the temperature slowed the pace (0.035 = 3.5% slower than in ideal conditions). */
export function heatPenalty(tempC) {
  if (!isNum(tempC)) return 0;
  return (HEAT_PCT * Math.max(0, tempC - HEAT_FROM) + COLD_PCT * Math.max(0, COLD_FROM - tempC)) / 100;
}
export const hrHeatOffset = (tempC) => (isNum(tempC) ? Math.min(8, Math.max(0, tempC - HR_HEAT_FROM)) : 0);

/** Laps carry climb/descent from the backend as [m, s, bpm, climb, descent] (older cached laps: [m, s, bpm]). */
export const lapHasGrade = (l) => isNum(l?.[3]) || isNum(l?.[4]);

/** Equivalent pace (s/km) of a single lap, in a run at `tempC`. */
export function lapEquivPace(lap, tempC) {
  const [m, s, , climb, descent] = lap;
  return (s / flatDistance(m, climb, descent)) * 1000 / (1 + heatPenalty(tempC));
}

/**
 * Whole-run conditions. Uses per-lap climb/descent when available, else the total climb (assumed to come back
 * down on a loop: net CLIMB_M − DESCENT_M per metre).
 */
export function runConditions(a) {
  if (!a?.distance || !a?.duration) return null;
  const tempC = a.weather?.tempC ?? null;
  const graded = (a.laps ?? []).filter(lapHasGrade);
  let climb = null;
  let descent = null;
  let flat;
  if (graded.length && graded.length === a.laps.length) {
    climb = graded.reduce((t, l) => t + (l[3] || 0), 0);
    descent = graded.reduce((t, l) => t + (l[4] || 0), 0);
    flat = a.laps.reduce((t, l) => t + flatDistance(l[0], l[3], l[4]), 0);
    flat *= a.distance / Math.max(1, a.laps.reduce((t, l) => t + l[0], 0)); // laps may not add up to the total exactly
  } else if (isNum(a.elevation)) {
    climb = a.elevation;
    flat = flatDistance(a.distance, a.elevation, a.elevation);
  } else flat = a.distance;
  const heat = heatPenalty(tempC);
  const pace = (a.duration / a.distance) * 1000;
  const equivPace = (a.duration / flat) * 1000 / (1 + heat);
  return {
    tempC,
    dewC: a.weather?.dewC ?? null,
    climb: isNum(climb) ? Math.round(climb) : null,
    descent: isNum(descent) ? Math.round(descent) : null,
    gradePct: Math.round((flat / a.distance - 1) * 1000) / 10, // + = the terrain made it harder
    heatPct: Math.round(heat * 1000) / 10,
    pace,
    equivPace,
    corrected: Math.abs(equivPace - pace) >= 1,
  };
}
