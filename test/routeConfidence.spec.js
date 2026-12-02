// The wobble test: re-planning on terrain nudged by its height error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planRoute, VEHICLES } from '../src/core/route.js';
import { routeConfidence, noiseField, judge, routeShiftM } from '../src/core/routeConfidence.js';
import { createErrGrid } from '../src/core/heightErr.js';
import { toSouthPolar, fromSouthPolar } from '../src/core/geo.js';

const run = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const START = { lat: -88, lon: 30 };
const s0 = toSouthPolar(START.lat, START.lon);
const synthetic = (f) => ({ heightAt(lat, lon) { const { x, y } = toSouthPolar(lat, lon); return { height: f(x - s0.x, y - s0.y), cell: 20 }; } });
const goalAt = (dx, dy) => fromSouthPolar(s0.x + dx, s0.y + dy);

test('noise field: repeatable, mean about 0 and variance about 1', () => {
  const n = noiseField(3), m = noiseField(3);
  let s = 0, ss = 0, k = 0;
  for (let x = 0; x < 6000; x += 37) for (let y = 0; y < 6000; y += 41) { const v = n(x, y); s += v; ss += v * v; k++; assert.equal(v, m(x, y)); }
  assert.ok(Math.abs(s / k) < 0.1, `mean ${s / k}`);
  assert.ok(Math.abs(ss / k - 1) < 0.2, `variance ${ss / k}`);
});

test('no height error: every re-plan is the same route (high)', () => {
  const t = synthetic((dx) => 0.05 * dx);
  const goal = goalAt(2500, 800);
  const r = run(planRoute(t, START, goal, VEHICLES.viper));
  const c = run(routeConfidence(t, START, goal, VEHICLES.viper, r, { errAt: () => 0, runs: 5 }));
  assert.equal(c.found, 5);
  assert.equal(c.sameLine, 5);
  assert.equal(c.level, 'high');
  assert.ok(c.shifts.every((s) => s < 1));
});

test('a gap exactly at the slope limit: nudging the heights closes it in some runs (not high)', () => {
  // A 120 m wall with 45° sides; the only way through is a ramp at almost exactly 15°.
  const tan = Math.tan((14.9 * Math.PI) / 180);
  const f = (dx, dy) => {
    const wall = Math.max(0, 120 - Math.abs(dx - 1500));
    const inGap = dy > 400 && dy < 700;
    return inGap ? Math.min(120, Math.max(0, dx - 1050) * tan) * (dx < 1500 ? 1 : 0) + (dx >= 1500 ? Math.max(0, 120 - (dx - 1500) * tan) : 0) : wall;
  };
  const t = synthetic(f), goal = goalAt(3000, 0);
  const r = run(planRoute(t, START, goal, VEHICLES.viper));
  assert.ok(r.ok, r.reason);
  const c = run(routeConfidence(t, START, goal, VEHICLES.viper, r, { errAt: () => 1.5, runs: 10 }));
  assert.ok(c.found < 10, `found ${c.found} of 10`);
  assert.notEqual(c.level, 'high');
  assert.ok(c.marginDeg < 1);
});

test('judge: plain-words levels and the slope-margin warning', () => {
  assert.equal(judge({ runs: 20, found: 20, sameLine: 18, marginDeg: 5 }).level, 'high');
  assert.equal(judge({ runs: 20, found: 19, sameLine: 10, marginDeg: 5 }).level, 'medium');
  assert.equal(judge({ runs: 20, found: 10, sameLine: 10, marginDeg: 5 }).level, 'low');
  assert.equal(judge({ runs: 20, found: 20, sameLine: 20, marginDeg: 0.5 }).tight, true);
  assert.match(judge({ runs: 20, found: 20, sameLine: 20, marginDeg: 0.5 }).tightText, /within 0.5°/);
  assert.equal(judge({ runs: 20, found: 20, sameLine: 20, marginDeg: 1.5 }).tight, false);
});

test('route shift: the largest gap between two routes, both ways', () => {
  const a = [{ x: 0, y: 0 }, { x: 100, y: 0 }], b = [{ x: 0, y: 30 }, { x: 100, y: 0 }, { x: 200, y: 0 }];
  assert.equal(routeShiftM(a, b), 100);
});

test('height-error grid: reads 0.1 m units, skips no-data, null outside', () => {
  const n = 4, u8 = new Uint8Array([10, 10, 10, 10, 10, 20, 20, 10, 10, 20, 255, 10, 10, 10, 10, 10]);
  const e = createErrGrid({ size: n, cellSize: 400, halfExtent: 800, noData: 255 }, u8);
  assert.equal(e(-600, 600), 1);       // centre of the top-left cell
  assert.equal(e(-200, 200), 2);       // centre of row 1, column 1
  assert.ok(Math.abs(e(0, 0) - 2) < 1e-9, `${e(0, 0)}`); // between 2, 2, 2 and no-data
  assert.equal(e(5000, 0), null);
});
