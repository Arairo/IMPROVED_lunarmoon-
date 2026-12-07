// How sure is a route? The "wobble test".
//
// NASA's 20 m terrain comes with a height-error map (LDEM_80S_20MPP_ADJ_ERR, Barker et
// al. 2023): how far each height could be off. Here the terrain is nudged by that error
// (a smooth random field, a fresh one each run, scaled by the error at each spot) and the
// route is planned again. If the route keeps its line and still gets through in most
// runs, it does not hinge on terrain detail finer than the data can pin down; if it
// jumps to another corridor, or a run finds no way through, it does.
//
// The noise is smooth over NOISE_SPACING_M (the 20 m product is built from LOLA tracks
// a few tens of metres apart, so neighbouring heights share their error). The spacing
// is calibrated so the slope change matches NASA's own slope-error map
// (LDSM_80S_20MPP_ADJ_ERR): with 60 m the nudges moved slopes by 0.26-0.49° (RMS) where
// NASA's slope error is 0.39-0.57° (median) at 8 test sites, about 25% too gentle, so
// it is 45 m. tools/drive_check.mjs re-checks this (docs/validation/drive-check.md).

import { planRoute } from './route.js';
import { toSouthPolar } from './geo.js';

export const NOISE_SPACING_M = 45;
export const DEFAULT_RUNS = 20;
/** Height error (1 sigma, m) used where no error map is loaded. */
export const FALLBACK_ERR_M = 1;

/** Deterministic pseudo-random standard normal for lattice node (i, j) and a seed. */
function gauss(i, j, seed) {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  const next = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const u = Math.max(1e-12, next()), v = next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * A smooth random field of mean 0 and (on average) variance 1: normal values on a
 * lattice every `spacing` metres, interpolated bilinearly (which lowers the average
 * variance to 4/9, hence the factor 1.5).
 */
export function noiseField(seed, spacing = NOISE_SPACING_M) {
  return (x, y) => {
    const fx = x / spacing, fy = y / spacing;
    const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
    const a = gauss(i, j, seed), b = gauss(i + 1, j, seed), c = gauss(i, j + 1, seed), d = gauss(i + 1, j + 1, seed);
    return 1.5 * ((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty);
  };
}

/**
 * The terrain with every height moved by err(x, y) x noise(x, y). `errAt(x, y)` gives
 * the 1-sigma height error in metres at south-polar x, y (null where unknown).
 */
export function nudgedTerrain(terrain, errAt, seed, spacing = NOISE_SPACING_M) {
  const n = noiseField(seed, spacing);
  return {
    heightAt(lat, lon) {
      const s = terrain.heightAt(lat, lon);
      if (!s || !Number.isFinite(s.height)) return s;
      const { x, y } = toSouthPolar(lat, lon);
      const e = errAt?.(x, y);
      return { ...s, height: s.height + (Number.isFinite(e) ? e : FALLBACK_ERR_M) * n(x, y) };
    },
  };
}

/** Largest distance (m) from any point of route a to the nearest point of route b, and back. */
export function routeShiftM(a, b) {
  const one = (p, q) => {
    let worst = 0;
    for (const u of p) {
      let best = Infinity;
      for (const v of q) { const d = (u.x - v.x) ** 2 + (u.y - v.y) ** 2; if (d < best) best = d; }
      if (best > worst) worst = best;
    }
    return Math.sqrt(worst);
  };
  return Math.max(one(a, b), one(b, a));
}

/** What a set of nudged runs says, in plain words. */
/** The planner's slopes against NASA's 20 m slope map: 95% of cells within this (docs/validation/drive-check.md). */
export const SLOPE_ERR_P95_DEG = 0.8; // 0.75° with quarter-metre terrain heights (1.26° with whole metres)

export function judge({ runs, found, sameLine, marginDeg, slopeErrDeg = SLOPE_ERR_P95_DEG }) {
  const fFound = found / runs, fSame = sameLine / runs;
  const level = fFound >= 0.9 && fSame >= 0.8 ? 'high' : fFound >= 0.7 ? 'medium' : 'low';
  const text = level === 'high'
    ? `With the terrain nudged by NASA’s own height error, ${sameLine} of ${runs} re-plans kept this route’s line${found < runs ? ` and ${found} still got through` : ''}.`
    : level === 'medium'
      ? `With the terrain nudged by NASA’s own height error, ${found} of ${runs} re-plans still got through, but only ${sameLine} kept this line: the best way depends on details the 20 m data cannot pin down.`
      : `With the terrain nudged by NASA’s own height error, only ${found} of ${runs} re-plans got through: whether this way is passable depends on details finer than the data can pin down.`;
  const tight = Number.isFinite(marginDeg) && marginDeg < slopeErrDeg;
  return { level, text, tight, tightText: tight ? `The steepest stretch is within ${marginDeg.toFixed(1)}° of the limit, and the planner’s slopes are good to about ${slopeErrDeg}° (95% of cells, checked against NASA’s slope map): it may be a little steeper there.` : null };
}

/**
 * Re-plan `route` `runs` times on nudged terrain. A generator (yields often, so a page
 * stays responsive); `onRun(k, runs)` reports progress. Returns
 *   { runs, found, sameLine, toleranceM, shifts: [m], lengths: [m], marginDeg, level, text, tight, tightText }
 */
export function* routeConfidence(terrain, start, goal, vehicle, route, { errAt = null, runs = DEFAULT_RUNS, seed0 = 1, onRun = null, spacing = NOISE_SPACING_M } = {}) {
  // "Same line": within 3% of the route length of the original everywhere (at least
  // 100 m, and 4 grid cells), so a long route is not judged on a few cells' wiggle.
  const toleranceM = Math.round(Math.max(100, 4 * (route.cellM || 20), 0.03 * (route.lengthM || 0)));
  let found = 0, sameLine = 0;
  const shifts = [], lengths = [];
  for (let k = 0; k < runs; k++) {
    const r = yield* planRoute(nudgedTerrain(terrain, errAt, seed0 + k, spacing), start, goal, vehicle, { cell: route.cellM });
    if (r.ok) {
      found++;
      const s = routeShiftM(route.points, r.points);
      shifts.push(Math.round(s));
      lengths.push(Math.round(r.lengthM));
      if (s <= toleranceM) sameLine++;
    }
    onRun?.(k + 1, runs);
    yield;
  }
  const marginDeg = vehicle.maxSlopeDeg - Math.max(route.maxSlopeDeg ?? 0, Math.abs(route.maxGradeDeg ?? 0));
  return { runs, found, sameLine, toleranceM, shifts, lengths, marginDeg, ...judge({ runs, found, sameLine, marginDeg }) };
}
