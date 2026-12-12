// When to drive: a route from src/core/route.js played forward in time.
//
// The vehicle drives only while the rules of its preset hold where it is (Sun up for
// power; Earth in view for remotely driven rovers) and otherwise waits. Sunlight and
// Earth are checked at checkpoints along the route, each with its own full LOLA skyline
// (the same computeHorizon the rest of the app uses), so shadows that move across the
// route are seen. The path itself is chosen for slope (route.js); this decides when to
// move along it, where the stops are, and whether any stop is dark for too long.

import { computeHorizon } from './horizon.js';
import { enuBasis } from './geo.js';
import { moonFixedState, topocentric } from './ephemeris.js';
import { horizonAt } from './horizon.js';
import { visibleDiskFraction, sunAngularRadiusDeg } from './power.js';

const HOUR = 3600000;
export const CHECKPOINT_M = 250;
export const STEP_MIN = 15;
/** Share of the Sun's disk that must be above the skyline to drive on solar power. */
export const SUN_NEEDED = 0.5;

/**
 * Skylines at checkpoints every CHECKPOINT_M along the route (and at both ends).
 * A generator (one checkpoint per step) so the page stays responsive.
 */
export function* routeCheckpoints(terrain, route, { mastHeight = 2, spacingM = CHECKPOINT_M } = {}) {
  const pts = route.points, L = route.lengthM;
  const n = Math.max(1, Math.round(L / spacingM));
  const out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const d = (L * k) / n;
    while (j < pts.length - 1 && pts[j + 1].distM < d) j++;
    const p = pts[Math.min(j + (pts[j + 1] && pts[j + 1].distM - d < d - pts[j].distM ? 1 : 0), pts.length - 1)];
    const h = computeHorizon(terrain, p.lat, p.lon, { mastHeight, azStepDeg: 2 });
    out.push({ distM: d, lat: p.lat, lon: p.lon, height: h.groundHeight + mastHeight, basis: enuBasis(p.lat, p.lon), horizon: { elevations: h.elevations }, source: h.source, siteCellM: h.quality?.siteCellM ?? null });
    yield;
  }
  return out;
}

/** Sun share of disk above the skyline and Earth-in-view at a checkpoint and time. */
export function lightAt(cp, state) {
  const topo = topocentric(state, cp);
  const sunHz = horizonAt(cp.horizon, topo.sun.az);
  const sun = visibleDiskFraction(topo.sun.el, sunHz, sunAngularRadiusDeg(topo.sun.distM));
  const earthHz = horizonAt(cp.horizon, topo.earth.az);
  return { sun, earth: topo.earth.el > earthHz, sunEl: topo.sun.el, sunAz: topo.sun.az };
}

/** Sun/Earth state at every STEP_MIN from `fromMs` for `hours` (shared by all departures). */
export function stateTable(fromMs, hours) {
  const step = STEP_MIN * 60000, n = Math.ceil((hours * HOUR) / step) + 1;
  const t0 = Math.floor(fromMs / step) * step;
  const states = new Array(n);
  for (let i = 0; i < n; i++) states[i] = moonFixedState(t0 + i * step);
  return { t0, step, states };
}

/**
 * The two windows the drive tool uses, shown to the user by name so they are never confused:
 *   searchDays: how far ahead departure times are tried (every `everyH` hours) when looking for the
 *               fastest safe start. 30 days is one lunar day (29.5 days), so every kind of
 *               lighting at the start is tried once.
 *   simDays:    how long each of those drives is followed before it counts as "does not get there".
 *               It is longer than searchDays so a drive that must wait out a full lunar night
 *               (about two weeks) still has time to arrive.
 */
export const DRIVE_LIMITS = { simDays: 40, searchDays: 30, everyH: 6 };

/**
 * Play the route forward from `departMs`. Returns
 *   { arrived, departMs, arriveMs, totalH, drivingH, waitingH, darkWaitH, longestDarkH,
 *     runs: [{ mode: 'drive'|'wait', t0, t1, s0, s1, sun, earth }],
 *     stops: [{ distM, lat, lon, t0, t1, hours, darkHours, reason, tooLongDark }],
 *     track: [{ t, s }] (every step, for the replay) }
 */
export function simulateDrive(route, checkpoints, vehicle, departMs, table, { maxDays = DRIVE_LIMITS.simDays } = {}) {
  const L = route.lengthM, pts = route.points, step = table.step;
  const speed = (vehicle.speedKmH * 1000) / 3600000; // m per ms
  const cpAt = (s) => checkpoints[Math.min(checkpoints.length - 1, Math.max(0, Math.round((s / L) * (checkpoints.length - 1))))];
  const gradeAt = (s) => {
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].distM <= s) lo = m; else hi = m; }
    return pts[lo].gradeDeg;
  };
  // Leave at the first 15-minute step at or after the requested time; times below are
  // measured from that step, so the track, arrival and totals agree.
  let i = Math.max(0, Math.ceil((departMs - table.t0) / step - 1e-9));
  const startMs = table.t0 + i * step;
  const iEnd = Math.min(table.states.length - 1, i + Math.ceil((maxDays * 24 * HOUR) / step));
  let s = 0;
  const track = [], runs = [];
  let driving = 0, waiting = 0, darkWait = 0;
  for (; i < iEnd && s < L; i++) {
    const t = table.t0 + i * step;
    const cp = cpAt(s);
    const lt = lightAt(cp, table.states[i]);
    const sunOk = lt.sun >= SUN_NEEDED, earthOk = lt.earth;
    const go = (!vehicle.needSun || sunOk) && (!vehicle.needEarth || earthOk);
    const s0 = s;
    if (go) {
      const up = Math.max(0, gradeAt(s));
      const f = 1 - 0.5 * Math.min(1, up / vehicle.maxSlopeDeg); // slower uphill
      s = Math.min(L, s + speed * f * step);
      driving += step;
    } else {
      waiting += step;
      if (!sunOk) darkWait += step;
    }
    track.push({ t, s: s0, sun: lt.sun, earth: earthOk });
    const mode = go ? 'drive' : 'wait';
    const last = runs[runs.length - 1];
    if (last && last.mode === mode && last.sun === sunOk && last.earth === earthOk) { last.t1 = t + step; last.s1 = s; }
    else runs.push({ mode, t0: t, t1: t + step, s0, s1: s, sun: sunOk, earth: earthOk });
  }
  const arrived = s >= L;
  const arriveMs = arrived ? table.t0 + i * step : null;
  track.push({ t: table.t0 + i * step, s, sun: null, earth: null });
  // Stops: consecutive waits at one place, with how much of each was dark.
  const stops = [];
  for (const r of runs) {
    if (r.mode !== 'wait') continue;
    const last = stops[stops.length - 1];
    if (last && Math.abs(last.distM - r.s0) < 1 && last.t1 === r.t0) {
      last.t1 = r.t1; last.hours = (last.t1 - last.t0) / HOUR;
      if (!r.sun) last.darkHours += (r.t1 - r.t0) / HOUR;
      const why = !r.sun ? 'sun' : 'earth';
      if (last.reasons[last.reasons.length - 1] !== why) last.reasons.push(why);
    } else {
      const p = pointAt(pts, r.s0);
      stops.push({ distM: r.s0, lat: p.lat, lon: p.lon, t0: r.t0, t1: r.t1, hours: (r.t1 - r.t0) / HOUR, darkHours: r.sun ? 0 : (r.t1 - r.t0) / HOUR, reasons: [!r.sun ? 'sun' : 'earth'] });
    }
  }
  // Ignore flickers shorter than one step at a shadow edge.
  const realStops = stops.filter((x) => x.hours > (STEP_MIN / 60) * 1.01).map((x) => ({
    ...x, reasons: undefined,
    // In the order they happened, e.g. "no sunlight, then Earth out of view".
    reason: x.reasons.slice(0, 3).map((w) => (w === 'sun' ? 'no sunlight' : 'Earth out of view')).join(', then ') + (x.reasons.length > 3 ? ', …' : ''),
    tooLongDark: x.darkHours > vehicle.maxDarkH,
  }));
  return {
    arrived, departMs: startMs, requestedMs: departMs, arriveMs,
    totalH: ((arriveMs ?? table.t0 + i * step) - startMs) / HOUR,
    drivingH: driving / HOUR, waitingH: waiting / HOUR, darkWaitH: darkWait / HOUR,
    longestDarkH: Math.max(0, ...realStops.map((x) => x.darkHours)),
    distanceM: s,
    runs, stops: realStops, track,
  };
}

/** Route point (interpolated) at distance s. */
export function pointAt(pts, s) {
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].distM <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi];
  const t = b.distM > a.distM ? Math.min(1, Math.max(0, (s - a.distM) / (b.distM - a.distM))) : 0;
  return { lat: a.lat + (b.lat - a.lat) * t, lon: a.lon + (((b.lon - a.lon + 540) % 360) - 180) * t, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, h: a.h + (b.h - a.h) * t };
}

/** A plan is safe when it arrives and no stop is darker for longer than the vehicle survives. */
export const isSafe = (sim) => sim.arrived && !sim.stops.some((x) => x.tooLongDark);

/**
 * Same route, different departure times: `offsetsH` around `departMs` (sensitivity), and
 * the best departure in the next `searchDays` (every `everyH` hours): arrives, safe,
 * earliest arrival.
 */
export function departureStudy(route, checkpoints, vehicle, departMs, { offsetsH = [-4, -2, 0, 2, 4], searchDays = DRIVE_LIMITS.searchDays, everyH = DRIVE_LIMITS.everyH, maxDays = DRIVE_LIMITS.simDays } = {}) {
  const table = stateTable(departMs + Math.min(0, ...offsetsH) * HOUR, (searchDays + maxDays) * 24 + Math.max(0, ...offsetsH) - Math.min(0, ...offsetsH) + 2);
  const sens = offsetsH.map((h) => ({ offsetH: h, sim: simulateDrive(route, checkpoints, vehicle, departMs + h * HOUR, table, { maxDays }) }));
  let best = null;
  for (let h = 0; h <= searchDays * 24; h += everyH) {
    const sim = simulateDrive(route, checkpoints, vehicle, departMs + h * HOUR, table, { maxDays });
    if (!isSafe(sim)) continue;
    if (!best || sim.arriveMs < best.sim.arriveMs) best = { offsetH: h, sim };
  }
  return { table, sens, best };
}
