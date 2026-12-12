// Rover route planner: known answers on synthetic terrain, and the limits on real LOLA terrain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planRoute, VEHICLES, astar, sampleGrid, slopeGrid, stepCost } from '../src/core/route.js';
import { simulateDrive, stateTable, departureStudy, pointAt, isSafe, DRIVE_LIMITS } from '../src/core/drive.js';
import { toSouthPolar, fromSouthPolar, destination, enuBasis } from '../src/core/geo.js';
import { createTerrain } from '../src/core/horizon.js';
import { readGrid, readHiresTiles } from '../tools/lib/grids.mjs';

const run = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const START = { lat: -88, lon: 30 };
const s0 = toSouthPolar(START.lat, START.lon);

/** Terrain from a function of (dx, dy) metres from START, reported as 20 m data. */
const synthetic = (f) => ({
  heightAt(lat, lon) { const { x, y } = toSouthPolar(lat, lon); return { height: f(x - s0.x, y - s0.y), cell: 20 }; },
});
const goalAt = (dx, dy) => fromSouthPolar(s0.x + dx, s0.y + dy);

test('flat ground: the route is (almost) the straight line', () => {
  const r = run(planRoute(synthetic(() => 0), START, goalAt(3000, 1000), VEHICLES.viper));
  assert.ok(r.ok, r.reason);
  assert.ok(r.lengthM < r.straightM * 1.01, `${r.lengthM} vs ${r.straightM}`);
  assert.ok(r.maxSlopeDeg < 0.01);
});

// A 200 m high wall 2 km east, with 45° sides, and a 400 m wide gap at y = 600..1000.
const wall = (dx, dy) => {
  const inGap = dy > 600 && dy < 1000;
  const d = Math.abs(dx - 2000);
  return inGap ? 0 : Math.max(0, 200 - d);
};

test('a wall with a gap: the route goes through the gap and never exceeds the slope limit', () => {
  const r = run(planRoute(synthetic(wall), START, goalAt(4000, 0), VEHICLES.viper));
  assert.ok(r.ok, r.reason);
  const crossing = r.points.find((p) => Math.abs(p.x - s0.x - 2000) < 30);
  assert.ok(crossing && crossing.y - s0.y > 600 && crossing.y - s0.y < 1000, `crossed at y = ${crossing && crossing.y - s0.y}`);
  assert.ok(r.maxGradeDeg <= VEHICLES.viper.maxSlopeDeg + 0.5, `grade ${r.maxGradeDeg}`);
  assert.ok(r.maxSlopeDeg <= VEHICLES.viper.maxSlopeDeg + 0.5, `slope ${r.maxSlopeDeg}`);
});

test('a wall without a gap: no route, with a reason', () => {
  const r = run(planRoute(synthetic((dx) => Math.max(0, 200 - Math.abs(dx - 2000))), START, goalAt(4000, 0), VEHICLES.viper));
  assert.equal(r.ok, false);
  assert.match(r.reason, /steeper than 15°/);
});

test('a ramp of 18°: too steep for a VIPER-class rover (15°), fine for the LTV (20°)', () => {
  const tan18 = Math.tan((18 * Math.PI) / 180);
  const ramp = (dx) => Math.min(Math.max(0, dx - 1000), 600) * tan18; // climbs 195 m
  const goal = goalAt(2500, 0);
  assert.equal(run(planRoute(synthetic(ramp), START, goal, { ...VEHICLES.viper, maxKm: 15 })).ok, false);
  const r = run(planRoute(synthetic(ramp), START, goal, VEHICLES.ltvCrew));
  assert.ok(r.ok, r.reason);
  assert.ok(r.climbM > 150, `climb ${r.climbM}`);
});

test('too far for the vehicle, or no 20 m terrain: refused with a reason', () => {
  const far = run(planRoute(synthetic(() => 0), START, goalAt(3000, 0), VEHICLES.walk));
  assert.match(far.reason, /up to 2 km/);
  const coarse = { heightAt: () => ({ height: 0, cell: 240 }) };
  assert.match(run(planRoute(coarse, START, goalAt(1000, 0), VEHICLES.viper)).reason, /20 m terrain/);
});

// ---- Timing along a route ------------------------------------------------------
const flatRoute = run(planRoute(synthetic(() => 0), START, goalAt(2000, 0), VEHICLES.ltvCrew));
const cps = (elevation) => [0, 1].map((k) => {
  const p = pointAt(flatRoute.points, k * flatRoute.lengthM);
  return { distM: k * flatRoute.lengthM, lat: p.lat, lon: p.lon, height: 2, basis: enuBasis(p.lat, p.lon), horizon: { elevations: new Float32Array(180).fill(elevation) } };
});
const T0 = Date.UTC(2027, 0, 1);

test('no hills in the way, Sun always up at the pole: driving time = distance / speed', () => {
  const v = { ...VEHICLES.ltvCrew, needSun: true, needEarth: false };
  const sim = simulateDrive(flatRoute, cps(-10), v, T0, stateTable(T0, 48));
  assert.ok(sim.arrived);
  const expectH = flatRoute.lengthM / 1000 / v.speedKmH;
  assert.ok(Math.abs(sim.drivingH - expectH) <= 0.25 + 1e-9, `${sim.drivingH} vs ${expectH}`);
  assert.equal(sim.stops.length, 0);
});

test('a skyline that hides the Sun: the rover waits in the dark, never arrives, and is unsafe', () => {
  const v = { ...VEHICLES.viper, needEarth: false };
  const sim = simulateDrive(flatRoute, cps(10), v, T0, stateTable(T0, 24 * 5), { maxDays: 4 });
  assert.equal(sim.arrived, false);
  assert.equal(sim.distanceM, 0);
  assert.ok(sim.darkWaitH > 90);
  assert.equal(isSafe(sim), false);
});

test('departure study: sensitivity runs for each offset and the best safe departure', () => {
  const v = { ...VEHICLES.ltvCrew, needEarth: false };
  const st = departureStudy(flatRoute, cps(-10), v, T0, { offsetsH: [-2, 0, 2], searchDays: 2, everyH: 12, maxDays: 2 });
  assert.equal(st.sens.length, 3);
  assert.ok(st.best && st.best.sim.arrived);
});

// ---- Real LOLA terrain ---------------------------------------------------------
test('real 20 m terrain: every point of every route keeps to the vehicle slope limit', () => {
  const terrain = createTerrain([...readHiresTiles(), readGrid('sp_fine'), readGrid('sp_coarse')]);
  const sites = JSON.parse(readFileSync(new URL('../src/data/sites.json', import.meta.url), 'utf8'));
  // Includes a crewed-rover drive down a 17-23° slope that once cut a corner (21.5°).
  const cases = [['peak-shackleton', 'walk', 45, 1500], ['peak-shackleton', 'ltvCrew', 270, 3000], ['best-1', 'ltvCrew', 135, 2000], ['peak-shackleton', 'viper', 0, 3000]];
  let planned = 0;
  for (const [id, v, az, d] of cases) {
    const s = sites.find((x) => x.id === id);
    const r = run(planRoute(terrain, s, destination(s.lat, s.lon, az, d), VEHICLES[v]));
    if (!r.ok) continue;
    planned++;
    const lim = VEHICLES[v].maxSlopeDeg + 0.05;
    assert.equal(r.finestM, 20, id);
    for (const p of r.points) {
      assert.ok(Math.abs(p.gradeDeg) <= lim, `${id} ${v}: grade ${p.gradeDeg.toFixed(2)} at ${p.distM.toFixed(0)} m`);
      assert.ok(p.slopeDeg <= lim, `${id} ${v}: ground slope ${p.slopeDeg.toFixed(2)} at ${p.distM.toFixed(0)} m`);
    }
    assert.ok(r.lengthM >= r.straightM * 0.99 && r.lengthM < r.straightM * 2.5);
    // The zig-zags really were pulled straight (not dropped back to the 8-neighbour path).
    assert.equal(r.smoothed, true, `${id} ${v}: not straightened`);
    assert.ok(r.lengthM < r.rawLengthM, `${id} ${v}: ${r.lengthM} vs raw ${r.rawLengthM}`);
  }
  assert.ok(planned >= 3, `${planned} routes planned`);
});

// ---- Best route under the planner's own rules -----------------------------------
test('real 20 m terrain: the fast search (A*) finds exactly the cheapest path an exhaustive search finds', () => {
  const terrain = createTerrain([...readHiresTiles(), readGrid('sp_fine'), readGrid('sp_coarse')]);
  const sites = JSON.parse(readFileSync(new URL('../src/data/sites.json', import.meta.url), 'utf8'));
  const cases = [['peak-shackleton', 'viper', 60, 2500], ['ridge', 'ltvCrew', 270, 2000], ['haworth', 'viper', 0, 2500], ['best-1', 'ltvCrew', 135, 2000]];
  let compared = 0;
  for (const [id, vid, az, d] of cases) {
    const s = sites.find((x) => x.id === id), v = VEHICLES[vid];
    const goal = destination(s.lat, s.lon, az, d);
    const g = sampleGrid(terrain, s, goal, { cell: 20 }), slope = slopeGrid(g);
    const a = toSouthPolar(s.lat, s.lon), b = toSouthPolar(goal.lat, goal.lon);
    const [si, sj, gi, gj] = [a.x, a.y, b.x, b.y].map((q, k) => Math.round((q - (k % 2 ? g.y0 : g.x0)) / 20));
    const path = run(astar(g, slope, si, sj, gi, gj, v.maxSlopeDeg));
    // Exhaustive: Dijkstra over every cell (no heuristic), the same moves and step costs.
    const { nx, ny, h } = g, N = nx * ny, cost = new Float64Array(N).fill(Infinity), done = new Uint8Array(N);
    const start = sj * nx + si, end = gj * nx + gi;
    cost[start] = 0;
    const open = [start];
    while (open.length) {
      let bi = 0;
      for (let q = 1; q < open.length; q++) if (cost[open[q]] < cost[open[bi]]) bi = q;
      const k = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (done[k]) continue;
      done[k] = 1;
      const i = k % nx, j = (k - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue;
        const q = jj * nx + ii;
        if (done[q] || !Number.isFinite(h[q])) continue;
        const c = cost[k] + stepCost(di && dj ? 20 * Math.SQRT2 : 20, h[q] - h[k], Math.max(slope[q], slope[k]), v.maxSlopeDeg);
        if (c < cost[q]) { cost[q] = c; open.push(q); }
      }
    }
    if (!path) { assert.equal(cost[end], Infinity, `${id}: A* found nothing but a path exists`); continue; }
    let c = 0;
    for (let q = 1; q < path.length; q++) {
      const p0 = path[q - 1], p1 = path[q], diag = (p0 % nx !== p1 % nx) && (Math.floor(p0 / nx) !== Math.floor(p1 / nx));
      c += stepCost(diag ? 20 * Math.SQRT2 : 20, h[p1] - h[p0], Math.max(slope[p0], slope[p1]), v.maxSlopeDeg);
    }
    assert.ok(Math.abs(c - cost[end]) < 1e-6 * cost[end], `${id} ${vid}: A* ${c.toFixed(3)} vs exhaustive ${cost[end].toFixed(3)}`);
    compared++;
  }
  assert.ok(compared >= 3, `${compared} compared`);
});

// ---- Long drives (40 m search grid) keep the 20 m slope limit ---------------------
test('long drives: on the 40 m grid, no point of the route is steeper than the limit at 20 m', () => {
  const terrain = createTerrain([...readHiresTiles(), readGrid('sp_fine'), readGrid('sp_coarse')]);
  const sites = JSON.parse(readFileSync(new URL('../src/data/sites.json', import.meta.url), 'utf8'));
  let checked = 0;
  for (const [id, az] of [['a3-g2', 30], ['faustini', 30], ['peak-shackleton', 30]]) {
    const s = sites.find((x) => x.id === id), goal = destination(s.lat, s.lon, az, 10000);
    const r = run(planRoute(terrain, s, goal, VEHICLES.ltvCrew));
    if (!r.ok) continue;
    assert.equal(r.cellM, 40);
    // An independent 20 m grid: the true steepness along the route.
    const f = sampleGrid(terrain, s, goal, { cell: 20 }), fs = slopeGrid(f);
    let mx = 0;
    for (const p of r.points) mx = Math.max(mx, fs[Math.round((p.y - f.y0) / 20) * f.nx + Math.round((p.x - f.x0) / 20)]);
    assert.ok(mx <= VEHICLES.ltvCrew.maxSlopeDeg + 0.05, `${id}: ${mx.toFixed(2)}° at 20 m`);
    assert.ok(r.maxSlopeDeg >= mx - 0.5, `${id}: planner reports ${r.maxSlopeDeg.toFixed(1)}°, true ${mx.toFixed(1)}°`);
    checked++;
  }
  assert.ok(checked >= 2, `${checked} long routes checked`);
});

test('1.2: the drive tool names its two windows once (40-day simulation, 30-day departure search)', () => {
  assert.deepEqual(DRIVE_LIMITS, { simDays: 40, searchDays: 30, everyH: 6 });
  // The page explains the two numbers this way, so keep them true: the search covers one lunar
  // day (29.53 days), and each drive is followed long enough to sit out a ~14.8-day lunar night.
  assert.ok(DRIVE_LIMITS.searchDays >= 29.53, 'departure search covers a full lunar day');
  assert.ok(DRIVE_LIMITS.simDays >= DRIVE_LIMITS.searchDays && DRIVE_LIMITS.simDays >= 29.53 / 2 + 14, 'each drive can wait out a lunar night');
  const src = departureStudy.toString();
  assert.match(src, /DRIVE_LIMITS\.searchDays/);
  assert.match(src, /DRIVE_LIMITS\.simDays/);
  assert.match(src, /DRIVE_LIMITS\.everyH/);
});
