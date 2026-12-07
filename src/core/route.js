// Rover route planning on LOLA terrain near the south pole.
//
// A strategic route sketch, not a drivable path: 20 m terrain cannot show boulders or
// 20 cm steps (docs/research/terrain-resolution-and-rover-routes.md). The route is the
// cheapest path on a square grid in south-polar stereographic metres, where a step is
// forbidden if the ground is steeper than the vehicle's limit (both along the step and
// across the cell), and otherwise costs its length, more on slopes and for climbing.
// The search is A* (8 neighbours), then the zig-zags are pulled straight wherever a
// straight line stays within the limits and costs no more.

import { fromSouthPolar, toSouthPolar } from './geo.js';
import { RAD } from './constants.js';

/**
 * Vehicle presets. Numbers from the sources collected in docs/research/notes/
 * traverse_constraints.md; "speed" is the average over a day including the stops a
 * real rover makes to look around and plan (VIPER's planners assumed ~1 cm/s average
 * for a 10 cm/s rover).
 */
export const VEHICLES = {
  viper: {
    label: 'VIPER-class rover', short: 'VIPER-class',
    maxSlopeDeg: 15, speedKmH: 0.036, needSun: true, needEarth: true, maxDarkH: 50, maxKm: 15,
    note: '15° slope limit (VIPER design value); about 0.9 km a day on average (10 cm/s while driving, mostly stopped); drives only in sunlight with Earth in view; survives about 50 h of darkness.',
  },
  ltvRemote: {
    label: 'Crewed rover, driven from Earth (LTV)', short: 'LTV remote',
    maxSlopeDeg: 20, speedKmH: 0.25, needSun: true, needEarth: true, maxDarkH: 50, maxKm: 20,
    note: '20° slope (NASA LTV requirement); 6 km per 24 h when driven remotely (LTV-SYS-071); needs sunlight and Earth in view. Darkness survival is an assumption.',
  },
  ltvCrew: {
    label: 'Crewed rover with astronauts (LTV)', short: 'LTV crewed',
    maxSlopeDeg: 20, speedKmH: 5, needSun: true, needEarth: false, maxDarkH: 2, maxKm: 15,
    note: '20° slope (NASA LTV requirement); 5 km/h is a planning value (no published top speed); up to 2 h in shadow on a moonwalk (xEVA concept of operations).',
  },
  walk: {
    label: 'Astronauts on foot', short: 'On foot',
    maxSlopeDeg: 15, speedKmH: 2, needSun: true, needEarth: false, maxDarkH: 2, maxKm: 2,
    note: '15° slope (a common walking limit), about 2 km/h, within about 2 km of the lander (walk-back rule); up to 2 h in shadow.',
  },
};

/** Height (m) at south-polar x, y from a terrain object (src/core/horizon.js createTerrain). */
export function heightXY(terrain, x, y) {
  const { lat, lon } = fromSouthPolar(x, y);
  const h = terrain.heightAt(lat, lon);
  return h ? h.height : NaN;
}

/**
 * Sample the terrain on a square grid covering start and goal (with a margin).
 * Returns { x0, y0, cell, nx, ny, h: Float32Array (row 0 at y0, rising y) , finest }.
 */
export function sampleGrid(terrain, start, goal, { cell = 20, marginM = null, box = null } = {}) {
  let x0, y0, nx, ny;
  if (box) ({ x0, y0, nx, ny } = box);
  else {
    const a = toSouthPolar(start.lat, start.lon), b = toSouthPolar(goal.lat, goal.lon);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    const m = marginM ?? Math.max(1500, 0.35 * d);
    x0 = Math.min(a.x, b.x) - m; y0 = Math.min(a.y, b.y) - m;
    nx = Math.ceil((Math.abs(b.x - a.x) + 2 * m) / cell) + 1;
    ny = Math.ceil((Math.abs(b.y - a.y) + 2 * m) / cell) + 1;
  }
  const h = new Float32Array(nx * ny);
  let finest = Infinity;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * cell, y = y0 + j * cell;
      const { lat, lon } = fromSouthPolar(x, y);
      const s = terrain.heightAt(lat, lon);
      h[j * nx + i] = s ? s.height : NaN;
      if (s && s.cell < finest) finest = s.cell;
    }
  }
  return { x0, y0, cell, nx, ny, h, finest };
}

/**
 * For a coarse grid (cell > 20 m): the steepest 20 m slope inside each coarse cell.
 * Long drives are searched on a 40 m grid to stay fast, but a 40 m slope averages away
 * short steep stretches: on NASA's 20 m slope map, 10 km test routes planned that way
 * reached 20.7° for a 20° vehicle (docs/validation/drive-check.md). Sampling the terrain
 * at 20 m once and keeping each coarse cell's steepest fine slope keeps the limit honest.
 */
export function fineSlopeMax(terrain, g, fine = 20) {
  const k = Math.max(1, Math.round(g.cell / fine));
  if (k === 1) return null;
  // The fine grid shares the coarse grid's origin; coarse cell (i, j) is centred on fine
  // node (i*k, j*k) and covers the fine nodes within half a coarse cell of it.
  const fg = sampleGrid(terrain, null, null, { cell: g.cell / k, box: { x0: g.x0 - g.cell, y0: g.y0 - g.cell, nx: (g.nx + 1) * k + 1, ny: (g.ny + 1) * k + 1 } });
  const fs = slopeGrid(fg);
  const out = new Float32Array(g.nx * g.ny);
  const r = Math.floor(k / 2);
  for (let j = 0; j < g.ny; j++) {
    for (let i = 0; i < g.nx; i++) {
      const ci = (i + 1) * k, cj = (j + 1) * k;
      let m = 0;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        const v = fs[(cj + dj) * fg.nx + ci + di];
        if (v > m) m = v;
      }
      out[j * g.nx + i] = m;
    }
  }
  return out;
}

/** Steepest slope (deg) of each cell from its neighbours (central differences). */
export function slopeGrid(g) {
  const { nx, ny, h, cell } = g;
  const s = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const l = h[j * nx + Math.max(0, i - 1)], r = h[j * nx + Math.min(nx - 1, i + 1)];
      const d = h[Math.max(0, j - 1) * nx + i], u = h[Math.min(ny - 1, j + 1) * nx + i];
      const dx = (r - l) / ((Math.min(nx - 1, i + 1) - Math.max(0, i - 1)) * cell);
      const dy = (u - d) / ((Math.min(ny - 1, j + 1) - Math.max(0, j - 1)) * cell);
      const v = Math.atan(Math.hypot(dx, dy)) * RAD;
      s[k] = Number.isFinite(v) && Number.isFinite(h[k]) ? v : 90;
    }
  }
  return s;
}

// Cost of one step: its length, more on steep ground, plus climbing (energy). The
// weights are planning choices (no published lunar values), shown in the result.
export const COST = { slope: 1.5, climb: 8 };

export function stepCost(d, dz, cellSlopeDeg, maxSlopeDeg) {
  const grade = Math.atan(Math.abs(dz) / d) * RAD;
  if (grade > maxSlopeDeg || cellSlopeDeg > maxSlopeDeg) return Infinity;
  const f = cellSlopeDeg / maxSlopeDeg;
  return d * (1 + COST.slope * f * f) + (dz > 0 ? COST.climb * dz : 0);
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length; k.push(key); v.push(val);
    while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], lastK = k.pop(), lastV = v.pop();
    if (k.length) {
      let i = 0; const n = k.length;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && k[c + 1] < k[c]) c++;
        if (k[c] >= lastK) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lastK; v[i] = lastV;
    }
    return top;
  }
}

/**
 * Cheapest path on the grid from cell (si, sj) to (gi, gj), as a list of cell indices,
 * or null when every way is blocked. A generator: it yields every ~20000 expansions so
 * a page can stay responsive (run it with runSync / runSliced).
 */
export function* astar(g, slope, si, sj, gi, gj, maxSlopeDeg) {
  const { nx, ny, h, cell } = g;
  const N = nx * ny, cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
  const start = sj * nx + si, goal = gj * nx + gi;
  const heur = (k) => Math.hypot((k % nx) - gi, Math.floor(k / nx) - gj) * cell;
  const heap = new Heap();
  cost[start] = 0; heap.push(heur(start), start);
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let n = 0;
  while (heap.size) {
    const k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    if (k === goal) break;
    if (++n % 20000 === 0) yield;
    const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of D) {
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
      const q = jj * nx + ii;
      if (done[q] || !Number.isFinite(h[q])) continue;
      const d = di && dj ? cell * Math.SQRT2 : cell;
      const c = cost[k] + stepCost(d, h[q] - h[k], Math.max(slope[q], slope[k]), maxSlopeDeg);
      if (c < cost[q]) { cost[q] = c; from[q] = k; heap.push(c + heur(q), q); }
    }
  }
  if (!done[goal]) return null;
  const path = [];
  for (let k = goal; k !== -1; k = from[k]) path.push(k);
  return path.reverse();
}

/** Cost of a straight segment between two grid points (Infinity if it breaks a limit). */
function segmentCost(g, slope, a, b, maxSlopeDeg) {
  const { nx, h, cell } = g;
  const ax = a % nx, ay = (a - ax) / nx, bx = b % nx, by = (b - bx) / nx;
  // Quarter-cell steps, and the steepest of the four cells around each sample, so a
  // straight line cannot slip between two cell centres across steep ground.
  const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 4));
  let c = 0, px = ax, py = ay, ph = h[a];
  for (let s = 1; s <= steps; s++) {
    const x = ax + ((bx - ax) * s) / steps, y = ay + ((by - ay) * s) / steps;
    const hh = bilinear(g, x, y);
    // Every cell within half a cell of the sample (symmetric, also on grid nodes).
    const x0 = Math.max(0, Math.floor(x - 0.5 + 1e-9)), y0 = Math.max(0, Math.floor(y - 0.5 + 1e-9));
    const x1 = Math.min(nx - 1, Math.ceil(x + 0.5 - 1e-9)), y1 = Math.min(g.ny - 1, Math.ceil(y + 0.5 - 1e-9));
    let sl = 0;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) sl = Math.max(sl, slope[yy * nx + xx]);
    const d = Math.hypot(x - px, y - py) * cell;
    if (!Number.isFinite(hh)) return Infinity;
    c += stepCost(d, hh - ph, sl, maxSlopeDeg);
    if (!Number.isFinite(c)) return Infinity;
    px = x; py = y; ph = hh;
  }
  return c;
}

function bilinear(g, x, y) {
  const { nx, ny, h } = g;
  const i = Math.min(nx - 2, Math.max(0, Math.floor(x))), j = Math.min(ny - 2, Math.max(0, Math.floor(y)));
  const tx = x - i, ty = y - j;
  const k = j * nx + i;
  return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - ty) + (h[k + nx] * (1 - tx) + h[k + nx + 1] * tx) * ty;
}

/** Pull the zig-zags straight where a straight line is allowed and costs no more (+2%). */
export function smoothPath(g, slope, path, maxSlopeDeg) {
  if (path.length < 3) return path.slice();
  // Cumulative cost along the A* path, with exactly the step cost A* used (a stricter
  // re-check could make a legal step Infinity, and Infinity <= Infinity would then
  // accept any shortcut).
  const { nx, h, cell } = g;
  const cum = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const d = Math.hypot((b % nx) - (a % nx), Math.floor(b / nx) - Math.floor(a / nx)) * cell;
    cum.push(cum[i - 1] + stepCost(d, h[b] - h[a], Math.max(slope[a], slope[b]), maxSlopeDeg));
  }
  const out = [path[0]];
  let i = 0;
  while (i < path.length - 1) {
    let best = i + 1;
    // Look ahead in growing jumps, then keep the farthest point that works.
    for (let j = path.length - 1; j > i + 1; j -= Math.max(1, Math.floor((j - i) / 8))) {
      const c = segmentCost(g, slope, path[i], path[j], maxSlopeDeg);
      if (Number.isFinite(c) && c <= (cum[j] - cum[i]) * 1.02) { best = j; break; }
    }
    out.push(path[best]);
    i = best;
  }
  return out;
}

/**
 * Plan a route. `terrain` is a createTerrain object, `start`/`goal` are { lat, lon }.
 * A generator (yields while it works); the result is null-safe:
 *   { ok: false, reason } or
 *   { ok: true, points: [{lat, lon, x, y, distM, h, gradeDeg, slopeDeg}], lengthM,
 *     straightM, climbM, descentM, maxGradeDeg, maxSlopeDeg, cellM, finestM, vehicle }
 */
export function* planRoute(terrain, start, goal, vehicle = VEHICLES.viper, { cell = null } = {}) {
  const a = toSouthPolar(start.lat, start.lon), b = toSouthPolar(goal.lat, goal.lon);
  const straightM = Math.hypot(b.x - a.x, b.y - a.y);
  if (straightM < 50) return { ok: false, reason: 'The destination is less than 50 m away.' };
  if (straightM > vehicle.maxKm * 1000) return { ok: false, reason: `The destination is ${(straightM / 1000).toFixed(1)} km away; trips for ${vehicle.label.toLowerCase()} are planned up to ${vehicle.maxKm} km.` };
  const c = cell ?? (straightM > 8000 ? 40 : 20);
  const g = sampleGrid(terrain, start, goal, { cell: c });
  yield;
  if (!(g.finest <= 20)) return { ok: false, reason: 'No 20 m terrain here: routes are planned only where NASA’s 20 m LOLA terrain is loaded (within about 160 km of the south pole).' };
  // On a coarse grid, each cell carries the steepest 20 m slope inside it (fineSlopeMax).
  const coarse = slopeGrid(g), fineMax = fineSlopeMax(terrain, g);
  const slope = fineMax ? coarse.map((v, k) => Math.max(v, fineMax[k])) : coarse;
  const cellOf = (p) => [Math.round((p.x - g.x0) / c), Math.round((p.y - g.y0) / c)];
  const [si, sj] = cellOf(a), [gi, gj] = cellOf(b);
  const max = vehicle.maxSlopeDeg;
  if (slope[sj * g.nx + si] > max) return { ok: false, reason: `The landing spot itself is steeper than ${max}°.` };
  if (slope[gj * g.nx + gi] > max) return { ok: false, reason: `The destination is steeper than ${max}°, the limit for ${vehicle.label.toLowerCase()}. Try a spot nearby.` };
  const raw = yield* astar(g, slope, si, sj, gi, gj, max);
  if (!raw) return { ok: false, reason: `No way through: every path is steeper than ${max}° somewhere. Try another destination or vehicle.` };
  // The straightened path must still keep to the limit everywhere it is sampled; if it
  // does not (a corner cut across steep ground), keep the A* path itself, which does.
  let prof = profile(g, slope, smoothPath(g, slope, raw, max), a, b, max), smoothed = true;
  if (prof.maxGradeDeg > max + 0.05 || prof.maxSlopeDeg > max + 0.05) { prof = profile(g, slope, raw, a, b, max); smoothed = false; }
  return { ok: true, ...prof, smoothed, rawLengthM: profile(g, slope, raw, a, b, max).lengthM, straightM, cellM: c, finestM: g.finest, vehicle, grid: g, slope };
}

/** Points every ~cell along the path, with distance, height, grade along the way and ground slope. */
export function profile(g, slope, path, a, b, max) {
  const { nx, cell } = g;
  const pts = [];
  const toXY = (k) => { const i = k % nx, j = (k - i) / nx; return [i, j]; };
  let dist = 0, climb = 0, descent = 0, maxGrade = 0, maxSl = 0, prev = null;
  const add = (gx, gy) => {
    const x = g.x0 + gx * cell, y = g.y0 + gy * cell, h = bilinear(g, gx, gy);
    const sl = slope[Math.round(gy) * nx + Math.round(gx)];
    if (prev) {
      const d = Math.hypot(x - prev.x, y - prev.y);
      dist += d;
      const dz = h - prev.h;
      if (dz > 0) climb += dz; else descent -= dz;
      const gr = d > 0 ? Math.atan(dz / d) * RAD : 0;
      maxGrade = Math.max(maxGrade, Math.abs(gr));
      prev.gradeDeg = gr;
    }
    maxSl = Math.max(maxSl, sl);
    const { lat, lon } = fromSouthPolar(x, y);
    prev = { lat, lon, x, y, distM: dist, h, gradeDeg: 0, slopeDeg: sl };
    pts.push(prev);
  };
  for (let s = 0; s < path.length; s++) {
    const [ix, iy] = toXY(path[s]);
    if (s === 0) { add(ix, iy); continue; }
    const [px, py] = toXY(path[s - 1]);
    const n = Math.max(1, Math.round(Math.hypot(ix - px, iy - py)));
    for (let t = 1; t <= n; t++) add(px + ((ix - px) * t) / n, py + ((iy - py) * t) / n);
  }
  if (pts.length > 1) pts[pts.length - 1].gradeDeg = pts[pts.length - 2].gradeDeg;
  return { points: pts, lengthM: dist, climbM: climb, descentM: descent, maxGradeDeg: maxGrade, maxSlopeDeg: maxSl, limitDeg: max };
}
