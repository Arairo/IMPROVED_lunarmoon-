import test from 'node:test';
import assert from 'node:assert/strict';
import { nudgeSite, windowStats, describeChange, findNextWindow, positionRange, nearbySpots } from '../src/core/planning.js';
import { surfaceDistance } from '../src/core/geo.js';
import { DEFAULT_CONFIG, prepareSite, evaluate, screenNow, earthLinkOk } from '../src/core/analysis.js';

const RIDGE = { id: 'ridge', name: 'Shackleton connecting ridge', short: 'Connecting ridge', lat: -89.45, lon: -137.31 };
const FLOOR = { id: 'shackleton', name: 'Shackleton crater floor', lat: -89.67, lon: 129.8 };
const T0 = Date.UTC(2026, 10, 16, 22);

test('nudgeSite moves the requested distance in the requested direction', () => {
  for (const [dir, km] of [['N', 1], ['S', 0.25], ['E', 5], ['W', 10]]) {
    const s = nudgeSite(RIDGE, dir, km);
    const d = surfaceDistance(RIDGE.lat, RIDGE.lon, s.lat, s.lon);
    assert.ok(Math.abs(d - km * 1000) < 1, `${dir} ${km} km moved ${d.toFixed(1)} m`);
  }
  assert.ok(nudgeSite(RIDGE, 'N', 1).lat > RIDGE.lat, 'north increases latitude');
  assert.ok(nudgeSite(RIDGE, 'S', 1).lat < RIDGE.lat, 'south decreases latitude');
  assert.throws(() => nudgeSite(RIDGE, 'X', 1));
});

test('describeChange reports rounded differences consistently', () => {
  const a = { sun: 0.544, earth: 0.544, darkH: 0 };
  const b = { sun: 0.544, earth: 0.556, darkH: 0 };
  assert.equal(describeChange('Moved', a, b), 'Moved: Earth in view 54% → 56% (+2).');
  assert.match(describeChange('Moved', a, a), /almost nothing changes/);
});

test('findNextWindow finds a window at the sunny ridge and none in a permanently shadowed crater', () => {
  const w = findNextWindow(RIDGE, T0, DEFAULT_CONFIG, { minDays: 3 });
  assert.ok(w, 'ridge has a 3-day window within a year');
  assert.ok(w.endMs - w.ms >= 3 * 86400000);
  assert.equal(findNextWindow(FLOOR, T0, DEFAULT_CONFIG, { minDays: 1 }), null);
});

test('1.1: the date the finder returns passes the Check step\'s Earth-clearance rule', () => {
  const min = DEFAULT_CONFIG.comms.minClearanceDeg;
  const ctx = prepareSite(RIDGE, null, DEFAULT_CONFIG);
  const w = findNextWindow(RIDGE, T0, DEFAULT_CONFIG, { minDays: 3 });
  assert.ok(w);
  const e = evaluate(w.ms, ctx, DEFAULT_CONFIG, { withDsn: false });
  assert.ok(e.earth.clearance >= min, `finder date has Earth ${e.earth.clearance.toFixed(2)}° up, want >= ${min}°`);
  assert.ok(!e.commsReasons.some((r) => /Earth only/.test(r)), 'Check does not warn about low Earth');
  assert.notEqual(screenNow({ ...e, commsStatus: 'go', powerStatus: 'go' }), 'red');
});

test('1.1: earthLinkOk is the single rule behind Check and the finder', () => {
  assert.equal(earthLinkOk(0.1), false);
  assert.equal(earthLinkOk(DEFAULT_CONFIG.comms.minClearanceDeg), true);
  assert.equal(earthLinkOk(3, { comms: { minClearanceDeg: 5 } }), false);
});

test('1.1: a stricter minimum clearance never gives an earlier finder date', () => {
  const strict = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_CONFIG.comms, minClearanceDeg: 5 } };
  const a = findNextWindow(RIDGE, T0, DEFAULT_CONFIG, { minDays: 3 });
  const b = findNextWindow(RIDGE, T0, strict, { minDays: 3 });
  if (a && b) assert.ok(b.ms >= a.ms);
});

test('1.1: every green calendar day has Earth at least the minimum clearance at touchdown', async () => {
  const { landingCalendar } = await import('../src/core/planning.js');
  const ctx = prepareSite(RIDGE, null, DEFAULT_CONFIG);
  const cal = landingCalendar(RIDGE, T0, 60, DEFAULT_CONFIG, { hourUtc: 22 });
  const greens = cal.filter((d) => d.rating === 'green');
  assert.ok(greens.length > 0);
  for (const d of greens) {
    const e = evaluate(d.ms, ctx, DEFAULT_CONFIG, { withDsn: false });
    assert.ok(e.earth.clearance >= DEFAULT_CONFIG.comms.minClearanceDeg, `${new Date(d.ms).toISOString()} clearance ${e.earth.clearance.toFixed(2)}`);
    assert.equal(d.earthLow, false);
  }
});

test('windowStats and positionRange return fractions in [0, 1]', () => {
  const s = windowStats(RIDGE, T0, DEFAULT_CONFIG);
  for (const k of ['sun', 'earth', 'both']) assert.ok(s[k] >= 0 && s[k] <= 1, k);
  assert.ok(s.both <= Math.min(s.sun, s.earth) + 1e-9, 'both cannot exceed either');
  const r = positionRange(RIDGE, T0, DEFAULT_CONFIG);
  assert.ok(r.sun[0] <= r.sun[1] && r.earth[0] <= r.earth[1]);
});

test('landingCalendar rates each day with the same rules as findNextWindow', async () => {
  const { landingCalendar } = await import('../src/core/planning.js');
  const cal = landingCalendar(RIDGE, T0, 35, DEFAULT_CONFIG, { hourUtc: 22 });
  assert.equal(cal.length, 35);
  for (const d of cal) {
    assert.ok(['green', 'amber', 'power', 'red'].includes(d.rating));
    if (d.rating === 'red') assert.equal(d.sun, false);
    if (d.rating === 'power') assert.ok(d.sun && !d.earth, 'power-only day: Sun up, Earth hidden');
    if (d.sun && !d.earth) assert.equal(d.rating, 'power');
    if (d.rating === 'amber') assert.ok(d.sun && d.earth, 'amber day: Sun and Earth both above the terrain');
    if (d.rating === 'green') assert.ok(d.sun && d.earth && d.bothH >= 72);
  }
  // Day 0 matches findNextWindow from the same instant.
  const nw = findNextWindow(RIDGE, cal[0].ms, DEFAULT_CONFIG, { minDays: 3 });
  if (cal[0].rating === 'green') assert.ok(nw && nw.ms - cal[0].ms < 2 * 3600000);
  // Over a full lunar day the ridge has at least one green and the crater floor none.
  assert.ok(cal.some((d) => d.rating === 'green'));
  assert.ok(landingCalendar(FLOOR, T0, 35, DEFAULT_CONFIG).every((d) => d.rating === 'red'));
});

test('describeChange never reports a change that rounds to nothing', () => {
  const a = { sun: 0.5, earth: 0.5, darkH: 348.2 };
  const b = { sun: 0.5, earth: 0.5, darkH: 349.0 };
  assert.match(describeChange('Slip', a, b), /almost nothing changes/);
});

test('launchDateSeries matches windowStats for a launch day', async () => {
  const { launchDateSeries, windowStats } = await import('../src/core/planning.js');
  const series = launchDateSeries(RIDGE, T0, 60, DEFAULT_CONFIG);
  assert.equal(series.length, 60);
  const k = 17;
  const ws = windowStats(RIDGE, series[k].ms, DEFAULT_CONFIG, 30, 2 * 3600000);
  assert.ok(Math.abs(series[k].both - ws.both) < 0.01, `${series[k].both} vs ${ws.both}`);
  assert.ok(series.every((d) => d.both >= 0 && d.both <= d.sun + 1e-9 && d.both <= d.earth + 1e-9));
});

test('landing dispersion and robust aim are consistent', async () => {
  const { landingDispersion, robustAim, discPoints } = await import('../src/core/planning.js');
  const { surfaceDistance } = await import('../src/core/geo.js');
  const pts = discPoints(RIDGE, 500, 25);
  assert.equal(pts.length, 25);
  assert.ok(pts.every((p) => surfaceDistance(RIDGE.lat, RIDGE.lon, p.lat, p.lon) <= 501));
  const d = landingDispersion(RIDGE, T0, DEFAULT_CONFIG, { radiusM: 500, n: 9 });
  assert.ok(d.min <= d.p10 && d.p10 <= d.p50 && d.p50 <= d.max);
  assert.ok(d.worst.both === d.min);
  const r = robustAim(RIDGE, T0, DEFAULT_CONFIG, { radiusM: 500, n: 7 });
  const centre = landingDispersion(RIDGE, T0, DEFAULT_CONFIG, { radiusM: 500, n: 7 });
  assert.ok(r.dispersion.p10 >= centre.p10 - 1e-9, 'the robust aim is never worse than aiming at the centre');
});

// The sliced (non-blocking) versions run the same code in pieces: same answers.
import { landingDispersion as ldSync, robustAim as raSync, landingDispersionAsync, robustAimAsync } from '../src/core/planning.js';
test('Landing dispersion and safer aim: sliced versions give identical results and can be cancelled', async () => {
  const site = { id: 'ridge', lat: -89.45, lon: -137.31 };
  const t0 = Date.UTC(2027, 0, 1);
  const cfg = (await import('../src/core/analysis.js')).DEFAULT_CONFIG;
  const a = ldSync(site, t0, cfg, { radiusM: 400, n: 7, days: 10 });
  const b = await landingDispersionAsync(site, t0, cfg, { radiusM: 400, n: 7, days: 10 }, { sliceMs: 1 });
  assert.deepEqual(b, a);
  const c = raSync(site, t0, cfg, { radiusM: 400, n: 5, days: 10 });
  const d = await robustAimAsync(site, t0, cfg, { radiusM: 400, n: 5, days: 10 }, { sliceMs: 1 });
  assert.deepEqual(d, c);
  let calls = 0;
  const cancelled = await robustAimAsync(site, t0, cfg, { radiusM: 400, n: 5, days: 10 }, { sliceMs: 0, isCancelled: () => ++calls > 3 });
  assert.equal(cancelled, null);
});

test('nearbySpots: only better, flat enough, well-separated spots, best first', () => {
  const malapert = { id: 'x', name: 'Malapert Massif', lat: -85.9948, lon: -0.236 };
  const r = nearbySpots(malapert, T0, DEFAULT_CONFIG, { ringsKm: [1.2, 3] });
  assert.equal(r.checked, 8 + 15);
  assert.ok(r.spots.length <= 3);
  r.spots.forEach((s, i) => {
    assert.ok(s.both >= r.base.both + 0.02, 'beats the site by 2 points');
    if (i) assert.ok(r.spots[i - 1].both >= s.both, 'best first');
    for (const o of r.spots.slice(i + 1)) assert.ok(surfaceDistance(s.lat, s.lon, o.lat, o.lon) >= 900, 'at least 900 m apart');
  });
  // Ground that is too steep everywhere leaves nothing to suggest, but was still looked at.
  const steep = nearbySpots(malapert, T0, DEFAULT_CONFIG, { ringsKm: [1.2], slopeAt: () => 25 });
  assert.equal(steep.checked, 8);
  assert.equal(steep.spots.length, 0);
});
