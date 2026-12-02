#!/usr/bin/env node
// Drive accuracy check: the route planner against NASA's own maps.
//
//   python3 tools/drive_check_fetch.py data-raw/drive     (GitHub Actions: needs NASA)
//   node tools/drive_check.mjs data-raw/drive
//
// 1. Slopes. The planner's slopes (the app's 20 m tiles, its own slope formula) against
//    NASA's 20 m slope map LDSM_80S_20MPP_ADJ, cell for cell around 8 test sites, and
//    whether both agree on "too steep" at the 15° and 20° limits. The same formula on
//    NASA's unrounded heights is reported too, to separate rounding from method.
// 2. Routes. Test routes from those sites, read off NASA's slope map: how much of each
//    route NASA says is steeper than the vehicle's limit, and by more than NASA's own
//    slope uncertainty (LDSM_80S_20MPP_ADJ_ERR).
// 3. Sunlight along routes. Average Sun visibility at the route checkpoints (every
//    250 m, the app's skylines) against NASA PGDA's 60 m map (AVGVISIB_85S_060M_201608),
//    like for like (visible share of the disk, 18.6-year cycle, 2 m above the ground).
// 4. Wobble test. Slope change caused by the nudged terrain, against NASA's slope
//    uncertainty (is the nudge the right size?), the 400 m height-error grid against the
//    20 m one, and the wobble result for every test route.
// Writes docs/validation/drive-check.{json,md} and public/data/drive_check_summary.json (the
// numbers the Drive step quotes).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import zlib from 'node:zlib';
import { createTerrain, computeHorizon } from '../src/core/horizon.js';
import { createGlobalGrid } from '../src/core/globalDem.js';
import { planRoute, slopeGrid, VEHICLES } from '../src/core/route.js';
import { routeConfidence, noiseField, NOISE_SPACING_M } from '../src/core/routeConfidence.js';
import { createErrGrid } from '../src/core/heightErr.js';
import { destination, fromSouthPolar, toSouthPolar } from '../src/core/geo.js';
import { moonFixedState } from '../src/core/ephemeris.js';
import { visibleDiskFraction } from '../src/core/power.js';
import { readGrid, readHiresTiles } from './lib/grids.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'public/data');
const inDir = process.argv[2] || 'data-raw/drive';
const QUICK = process.argv.includes('--quick');
const R = 1737400, DEG = Math.PI / 180;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const f32 = (p) => new Float32Array(fs.readFileSync(p).buffer.slice(0));
const run = (g) => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const r2 = (v, k = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** k) / 10 ** k : null);
const quantile = (arr, q) => { const a = Float64Array.from(arr).sort(); if (!a.length) return NaN; const i = (a.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); };
let commit = 'not recorded';
try { commit = execSync('git rev-parse HEAD', { cwd: root }).toString().trim(); } catch {}

// ---- Terrain (as the app uses it) ---------------------------------------------------
const gm = readJson(path.join(dataDir, 'global_dem.json'));
const global = createGlobalGrid(gm, new Int16Array(fs.readFileSync(path.join(dataDir, 'global_dem.bin')).buffer.slice(0)));
const terrain = createTerrain([...readHiresTiles(dataDir), readGrid('sp_fine', dataDir), readGrid('sp_coarse', dataDir)], global);
const sites = Object.fromEntries(readJson(path.join(root, 'src/data/sites.json')).map((s) => [s.id, s]));
const errMeta = readJson(path.join(dataDir, 'sp_height_err.json'));
const errAt = createErrGrid(errMeta, new Uint8Array(zlib.gunzipSync(fs.readFileSync(path.join(dataDir, errMeta.file)))));

// ---- NASA windows ---------------------------------------------------------------------
const areaIds = fs.readdirSync(inDir).filter((f) => /^[a-z0-9-]+\.json$/.test(f) && !f.startsWith('err')).map((f) => f.replace('.json', ''));
const areas = areaIds.map((id) => {
  const m = readJson(path.join(inDir, `${id}.json`));
  const get = (k) => f32(path.join(inDir, `${id}_${k}.f32`));
  return { ...m, slopeN: get('slope'), slopeErrN: get('slopeerr'), demN: get('dem'), demErrN: get('demerr'), sunN: get('sun60') };
});
if (!areas.length) throw new Error(`no NASA windows in ${inDir}: run tools/drive_check_fetch.py first`);
/** Value of a north-up window (row 0 at yTop) at x, y: nearest cell. */
const at = (arr, n, x0, yTop, cell, x, y) => {
  const i = Math.floor((x - x0) / cell), j = Math.floor((yTop - y) / cell);
  return i >= 0 && j >= 0 && i < n && j < n ? arr[j * n + i] : NaN;
};
/** Median of the 3x3 cells around x, y (as for the PGDA site comparison: one 60 m pixel can sit in a pit). */
const at3 = (arr, n, x0, yTop, cell, x, y) => {
  const i = Math.floor((x - x0) / cell), j = Math.floor((yTop - y) / cell), v = [];
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (a >= 0 && b >= 0 && a < n && b < n && Number.isFinite(arr[b * n + a])) v.push(arr[b * n + a]);
  return v.length ? quantile(v, 0.5) : NaN;
};

// ---- 1. Slopes, cell for cell -----------------------------------------------------------
const LIMITS = [15, 20];
const slopeRows = [];
const agg = { ours: [], method: [], within: 0, n: 0, cls: Object.fromEntries(LIMITS.map((L) => [L, { nasaSteep: 0, missed: 0, missedBeyondErr: 0, falseAlarm: 0, cells: 0 }])) };
const calib = [];
for (const A of areas) {
  const n = A.n, c = A.cell;
  // The app's heights at NASA's cell centres (exactly the tile values where 20 m tiles exist).
  const g = { nx: n, ny: n, cell: c, h: new Float32Array(n * n) }, gm2 = { nx: n, ny: n, cell: c, h: new Float32Array(n * n) };
  const is20 = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // slopeGrid wants row 0 at the lowest y: flip NASA's north-up rows.
    const x = A.x0 + (i + 0.5) * c, y = A.yTop - (n - 1 - j + 0.5) * c;
    const { lat, lon } = fromSouthPolar(x, y);
    const s = terrain.heightAt(lat, lon);
    const k = j * n + i, kn = (n - 1 - j) * n + i;
    g.h[k] = s ? s.height : NaN;
    is20[k] = s && s.cell <= 20 ? 1 : 0;
    gm2.h[k] = A.demN[kn];
  }
  const ours = slopeGrid(g), method = slopeGrid(gm2);
  const d = [], dm = [];
  let within = 0;
  const cls = Object.fromEntries(LIMITS.map((L) => [L, { nasaSteep: 0, missed: 0, missedBeyondErr: 0, falseAlarm: 0, cells: 0 }]));
  for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
    const k = j * n + i, kn = (n - 1 - j) * n + i;
    const sN = A.slopeN[kn], eN = A.slopeErrN[kn];
    if (!is20[k] || !Number.isFinite(sN) || !Number.isFinite(ours[k]) || ours[k] >= 90) continue;
    d.push(ours[k] - sN);
    if (Number.isFinite(method[k]) && method[k] < 90) dm.push(method[k] - sN);
    if (Number.isFinite(eN) && Math.abs(ours[k] - sN) <= eN) within++;
    for (const L of LIMITS) {
      const t = cls[L];
      t.cells++;
      if (sN > L) { t.nasaSteep++; if (ours[k] <= L) { t.missed++; if (Number.isFinite(eN) && sN - eN > L) t.missedBeyondErr++; } }
      else if (ours[k] > L) t.falseAlarm++;
    }
  }
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  const row = {
    id: A.id, cells: d.length,
    biasDeg: r2(d.reduce((s, v) => s + v, 0) / d.length), rmsDeg: r2(rms(d)), p95AbsDeg: r2(quantile(d.map(Math.abs), 0.95)),
    withinNasaErrShare: r2(within / d.length, 3),
    methodOnlyRmsDeg: r2(rms(dm)), nasaSlopeErrMedianDeg: r2(quantile(Array.from(A.slopeErrN).filter(Number.isFinite), 0.5)),
    limits: Object.fromEntries(LIMITS.map((L) => [L, { ...cls[L], missedShareOfSteep: r2(cls[L].missed / Math.max(1, cls[L].nasaSteep), 4), falseAlarmShare: r2(cls[L].falseAlarm / Math.max(1, cls[L].cells), 4) }])),
  };
  slopeRows.push(row);
  // Every 7th cell for the pooled numbers (a spread of millions of values would overflow the call stack).
  for (let q = 0; q < d.length; q += 7) agg.ours.push(d[q]);
  for (let q = 0; q < dm.length; q += 7) agg.method.push(dm[q]);
  agg.within += within; agg.n += d.length;
  for (const L of LIMITS) for (const k of ['nasaSteep', 'missed', 'missedBeyondErr', 'falseAlarm', 'cells']) agg.cls[L][k] += cls[L][k];
  console.log(`slopes ${A.id}: ${row.cells} cells, bias ${row.biasDeg}°, rms ${row.rmsDeg}° (method only ${row.methodOnlyRmsDeg}°), within NASA error ${(row.withinNasaErrShare * 100).toFixed(1)}%, 20°: missed ${row.limits[20].missed}/${row.limits[20].nasaSteep}`);

  // Wobble calibration: slope change from one nudge, against NASA's slope uncertainty.
  const noise = noiseField(7);
  const gw = { nx: n, ny: n, cell: c, h: new Float32Array(n * n) };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = A.x0 + (i + 0.5) * c, y = A.yTop - (n - 1 - j + 0.5) * c;
    const e = errAt(x, y);
    gw.h[k] = g.h[k] + (Number.isFinite(e) ? e : 1) * noise(x, y);
  }
  const sw = slopeGrid(gw), dd = [];
  for (let k = 0; k < n * n; k += 3) if (is20[k] && ours[k] < 90 && sw[k] < 90) dd.push(sw[k] - ours[k]);
  const errs20 = [], errs400 = [];
  for (let j = 0; j < n; j += 20) for (let i = 0; i < n; i += 20) {
    const e = A.demErrN[j * n + i], x = A.x0 + (i + 0.5) * c, y = A.yTop - (j + 0.5) * c;
    if (Number.isFinite(e)) { errs20.push(e); const e4 = errAt(x, y); if (Number.isFinite(e4)) errs400.push(e4); }
  }
  calib.push({ id: A.id, nudgeSlopeRmsDeg: r2(Math.sqrt(dd.reduce((s, v) => s + v * v, 0) / dd.length)), nasaSlopeErrMedianDeg: row.nasaSlopeErrMedianDeg, heightErr20mMedianM: r2(quantile(errs20, 0.5)), heightErr400mMedianM: r2(quantile(errs400, 0.5)) });
}
const rmsAll = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
const slopeSummary = {
  cells: agg.n, rmsDeg: r2(rmsAll(agg.ours)), biasDeg: r2(agg.ours.reduce((s, v) => s + v, 0) / agg.ours.length), p95AbsDeg: r2(quantile(agg.ours.map(Math.abs), 0.95)),
  methodOnlyRmsDeg: r2(rmsAll(agg.method)), withinNasaErrShare: r2(agg.within / agg.n, 3),
  limits: Object.fromEntries(LIMITS.map((L) => [L, { ...agg.cls[L], missedShareOfSteep: r2(agg.cls[L].missed / Math.max(1, agg.cls[L].nasaSteep), 4), missedBeyondErrShareOfSteep: r2(agg.cls[L].missedBeyondErr / Math.max(1, agg.cls[L].nasaSteep), 4), falseAlarmShare: r2(agg.cls[L].falseAlarm / Math.max(1, agg.cls[L].cells), 4) }])),
};

// ---- 2-4. Routes ------------------------------------------------------------------------
const PLAN = [['viper', 0, 3000], ['viper', 120, 3000], ['viper', 240, 3000], ['ltvCrew', 60, 3000], ['ltvCrew', 180, 3000], ['ltvCrew', 300, 3000], ['ltvCrew', 30, 10000]];
const states = [];
{
  const t0 = Date.UTC(2009, 0, 1), t1 = t0 + 18.6 * 365.25 * 86400000, step = (QUICK ? 72 : 12) * 3600000;
  for (let t = t0; t < t1; t += step) states.push(moonFixedState(t));
}
function sunShare(lat, lon) {
  const h = computeHorizon(terrain, lat, lon, { mastHeight: 2, azStepDeg: 2 });
  const r0 = R + h.groundHeight + 2;
  const cl = Math.cos(lat * DEG), sl = Math.sin(lat * DEG), co = Math.cos(lon * DEG), so = Math.sin(lon * DEG);
  const up = [cl * co, cl * so, sl], east = [-so, co, 0], north = [-sl * co, -sl * so, cl], n = h.elevations.length;
  let sun = 0;
  for (const st of states) {
    const v = st.sun, dv = [v[0] - up[0] * r0, v[1] - up[1] * r0, v[2] - up[2] * r0], L = Math.hypot(...dv);
    const el = Math.asin((dv[0] * up[0] + dv[1] * up[1] + dv[2] * up[2]) / L) / DEG;
    let az = Math.atan2(dv[0] * east[0] + dv[1] * east[1], dv[0] * north[0] + dv[1] * north[1] + dv[2] * north[2]) / DEG;
    if (az < 0) az += 360;
    const f = (az / 360) * n, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    sun += visibleDiskFraction(el, h.elevations[i0] * (1 - t) + h.elevations[i1] * t, Math.asin(695700e3 / L) / DEG);
  }
  return (100 * sun) / states.length;
}
const routeRows = [], sunPairs = [];
for (const A of areas) {
  const site = sites[A.id];
  for (const [vid, az, dist] of PLAN) {
    const v = VEHICLES[vid];
    let r = null, goal = null;
    // If the exact destination is too steep, try a little nearer or farther along the same bearing.
    for (const dd of [0, 150, -150, 300, -300, 500]) {
      goal = destination(site.lat, site.lon, az, dist + dd);
      r = run(planRoute(terrain, site, goal, v));
      if (r.ok || !/destination is steeper/.test(r.reason || '')) break;
    }
    const row = { site: A.id, vehicle: vid, azDeg: az, distM: dist, ok: r.ok };
    if (!r.ok) { row.reason = r.reason; routeRows.push(row); console.log(`route ${A.id} ${vid} ${az}° ${dist} m: ${r.reason}`); continue; }
    const L = v.maxSlopeDeg;
    let over = 0, overErr = 0, maxN = 0, n = 0;
    for (const p of r.points) {
      const sN = at(A.slopeN, A.n, A.x0, A.yTop, A.cell, p.x, p.y), eN = at(A.slopeErrN, A.n, A.x0, A.yTop, A.cell, p.x, p.y);
      if (!Number.isFinite(sN)) continue;
      n++; maxN = Math.max(maxN, sN);
      if (sN > L) over++;
      if (Number.isFinite(eN) && sN - eN > L) overErr++;
    }
    Object.assign(row, { lengthM: Math.round(r.lengthM), cellM: r.cellM, points: n, plannerMaxSlopeDeg: r2(r.maxSlopeDeg, 1), nasaMaxSlopeDeg: r2(maxN, 1), nasaOverLimitShare: r2(over / n, 4), nasaOverLimitBeyondErrShare: r2(overErr / n, 4) });
    const conf = run(routeConfidence(terrain, site, goal, v, r, { errAt, runs: QUICK ? 6 : 20 }));
    Object.assign(row, { wobble: { level: conf.level, found: conf.found, sameLine: conf.sameLine, runs: conf.runs, toleranceM: conf.toleranceM, medianShiftM: r2(quantile(conf.shifts, 0.5), 0), marginDeg: r2(conf.marginDeg, 1) } });
    // Sunlight at the checkpoints of the 3 km VIPER routes.
    if (vid === 'viper' && dist === 3000) {
      const step = QUICK ? 1000 : 250, k = Math.max(1, Math.round(r.lengthM / step));
      for (let q = 0; q <= k; q++) {
        const s = (r.lengthM * q) / k;
        const p = r.points.reduce((b, pt) => (Math.abs(pt.distM - s) < Math.abs(b.distM - s) ? pt : b), r.points[0]);
        const pg = at3(A.sunN, A.sun60.n, A.sun60.x0, A.sun60.yTop, A.sun60.cell, p.x, p.y);
        if (!Number.isFinite(pg)) continue;
        const pgdaPct = A.sun60.max <= 1.0001 ? pg * 100 : pg;
        sunPairs.push({ site: A.id, azDeg: az, distM: Math.round(s), ours: r2(sunShare(p.lat, p.lon), 1), pgda: r2(pgdaPct, 1) });
      }
    }
    routeRows.push(row);
    console.log(`route ${A.id} ${vid} ${az}° ${dist} m: ${row.lengthM} m, NASA max ${row.nasaMaxSlopeDeg}° (planner ${row.plannerMaxSlopeDeg}°), over limit ${(row.nasaOverLimitShare * 100).toFixed(2)}% (beyond NASA error ${(row.nasaOverLimitBeyondErrShare * 100).toFixed(2)}%), wobble ${conf.level} ${conf.sameLine}/${conf.found}/${conf.runs}`);
  }
}
const okRoutes = routeRows.filter((x) => x.ok);
const pts = okRoutes.reduce((s, x) => s + x.points, 0);
const routeSummary = {
  planned: okRoutes.length, refused: routeRows.length - okRoutes.length, pointsChecked: pts,
  pointsOverLimitShare: r2(okRoutes.reduce((s, x) => s + x.nasaOverLimitShare * x.points, 0) / pts, 4),
  pointsOverLimitBeyondErrShare: r2(okRoutes.reduce((s, x) => s + x.nasaOverLimitBeyondErrShare * x.points, 0) / pts, 4),
  routesWithAnyPointBeyondErr: okRoutes.filter((x) => x.nasaOverLimitBeyondErrShare > 0).length,
  wobble: Object.fromEntries(['high', 'medium', 'low'].map((l) => [l, okRoutes.filter((x) => x.wobble.level === l).length])),
};
const sunStats = (() => {
  const n = sunPairs.length; if (!n) return null;
  const xs = sunPairs.map((p) => p.ours), ys = sunPairs.map((p) => p.pgda);
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0, syy = 0, sad = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; sad += Math.abs(xs[i] - ys[i]); }
  const ad = sunPairs.map((p) => Math.abs(p.ours - p.pgda));
  return { checkpoints: n, r: r2(sxy / Math.sqrt(sxx * syy), 3), meanAbsDiffPts: r2(sad / n, 1), medianAbsDiffPts: r2(quantile(ad, 0.5), 1), p90AbsDiffPts: r2(quantile(ad, 0.9), 1), biasPts: r2(mx - my, 1), oursMean: r2(mx, 1), pgdaMean: r2(my, 1) };
})();
console.log('slopes', JSON.stringify(slopeSummary));
console.log('routes', JSON.stringify(routeSummary));
console.log('sunlight', JSON.stringify(sunStats));

// ---- Write -------------------------------------------------------------------------------
const failedCases = [
  ...okRoutes.filter((x) => x.nasaOverLimitBeyondErrShare > 0).map((x) => ({ case: `${x.site} ${x.vehicle} ${x.azDeg}° ${x.distM} m`, why: `${(x.nasaOverLimitBeyondErrShare * 100).toFixed(2)}% of points steeper than the limit on NASA's slope map by more than NASA's slope error (max ${x.nasaMaxSlopeDeg}°)` })),
];
const rec = {
  schemaVersion: 1,
  kind: 'rover routes: slopes and route sunlight vs NASA maps; wobble test',
  applicationCommit: commit,
  datasetVersion: `public/data/manifest.json sha256 ${createHash('sha256').update(fs.readFileSync(path.join(dataDir, 'manifest.json'))).digest('hex')}`,
  validationDateUtc: new Date().toISOString(),
  reference: 'NASA GSFC PGDA product 90 (Barker et al. 2023): LDSM_80S_20MPP_ADJ (slope), LDSM_80S_20MPP_ADJ_ERR, LDEM_80S_20MPP_ADJ_ERR; PGDA product 69: AVGVISIB_85S_060M_201608 (average Sun visibility)',
  caseCount: slopeSummary.cells + pts + (sunStats?.checkpoints || 0),
  sites: areas.map((a) => a.id),
  dates: { sunlight: '18.6-year cycle from 2009-01-01, 12-hour steps' + (QUICK ? ' (quick run: 72-hour steps)' : '') },
  configuration: { windowHalfM: 16000, slopeFormula: 'central differences on the 20 m grid (src/core/route.js slopeGrid)', limitsDeg: LIMITS, routes: PLAN.map(([v, az, d]) => `${v} ${az}° ${d} m`), wobble: { runs: QUICK ? 6 : 20, noiseSpacingM: NOISE_SPACING_M, heightError: 'LDEM_80S_20MPP_ADJ_ERR averaged to 400 m (public/data/sp_height_err.*)' }, quick: QUICK },
  metrics: { slopes: slopeSummary, routes: routeSummary, sunlight: sunStats, wobbleCalibration: calib },
  failedCases,
  slopeRows, routeRows, sunPairs,
};
const outDir = path.join(root, 'docs/validation');
fs.writeFileSync(path.join(outDir, 'drive-check.json'), JSON.stringify(rec, null, 1));
// The few numbers the Drive step's "How sure is this?" card quotes.
fs.writeFileSync(path.join(dataDir, 'drive_check_summary.json'), JSON.stringify({
  generated: rec.validationDateUtc, commit, quick: QUICK, details: 'docs/validation/drive-check.md',
  slopes: { cells: slopeSummary.cells, rmsDeg: slopeSummary.rmsDeg, withinNasaErrShare: slopeSummary.withinNasaErrShare, missedAt20: slopeSummary.limits[20].missedBeyondErrShareOfSteep, missedAt15: slopeSummary.limits[15].missedBeyondErrShareOfSteep },
  routes: routeSummary, sunlight: sunStats,
}, null, 1));

const pct = (v, k = 1) => (v == null ? '–' : `${(v * 100).toFixed(k)}%`);
const L20 = slopeSummary.limits[20], L15 = slopeSummary.limits[15];
const md = `# Drive accuracy check

Generated ${rec.validationDateUtc} at commit \`${commit.slice(0, 12)}\` by \`tools/drive_check.mjs\` (GitHub workflow \`drive-check.yml\`). Machine-readable: [drive-check.json](drive-check.json).

The rover route planner (Professional mode, step 5) checked against NASA's own maps, which it does not use: the 20 m slope map and its error map (PGDA product 90, Barker et al. 2023) and the 60 m average-sunlight map (PGDA product 69). Test areas: ±16 km around ${areas.length} sites (${areas.map((a) => a.id).join(', ')}).

## 1. Slopes, cell for cell (${slopeSummary.cells.toLocaleString('en')} cells of 20 m)

| | Result |
|---|---|
| Planner slope minus NASA slope | RMS ${slopeSummary.rmsDeg}°, bias ${slopeSummary.biasDeg}°, 95% within ${slopeSummary.p95AbsDeg}° |
| Within NASA's own slope uncertainty | ${pct(slopeSummary.withinNasaErrShare)} of cells |
| Same formula on NASA's unrounded heights | RMS ${slopeSummary.methodOnlyRmsDeg}° (so the rest comes from the app's 1 m height rounding) |
| NASA says steeper than 20°, planner says passable | ${pct(L20.missedShareOfSteep, 2)} of those cells (${L20.missed.toLocaleString('en')} of ${L20.nasaSteep.toLocaleString('en')}); beyond NASA's error: ${pct(L20.missedBeyondErrShareOfSteep, 2)} |
| NASA says steeper than 15°, planner says passable | ${pct(L15.missedShareOfSteep, 2)} (${L15.missed.toLocaleString('en')} of ${L15.nasaSteep.toLocaleString('en')}); beyond NASA's error: ${pct(L15.missedBeyondErrShareOfSteep, 2)} |
| Planner says too steep, NASA says passable (20° / 15°) | ${pct(L20.falseAlarmShare, 2)} / ${pct(L15.falseAlarmShare, 2)} of all cells |

| Site | Cells | RMS | Bias | Within NASA error | Missed at 20° | Missed at 15° |
|---|---|---|---|---|---|---|
${slopeRows.map((x) => `| ${x.id} | ${x.cells.toLocaleString('en')} | ${x.rmsDeg}° | ${x.biasDeg}° | ${pct(x.withinNasaErrShare)} | ${x.limits[20].missed}/${x.limits[20].nasaSteep} | ${x.limits[15].missed}/${x.limits[15].nasaSteep} |`).join('\n')}

## 2. Test routes on NASA's slope map (${routeSummary.planned} routes, ${routeSummary.pointsChecked.toLocaleString('en')} points)

Points steeper than the vehicle's limit on NASA's map: ${pct(routeSummary.pointsOverLimitShare, 2)}; steeper by more than NASA's own slope error: ${pct(routeSummary.pointsOverLimitBeyondErrShare, 2)} (${routeSummary.routesWithAnyPointBeyondErr} of ${routeSummary.planned} routes have any such point). ${routeSummary.refused} test destinations were refused (no way through, or too steep to stop at), as the app would.

| Site | Vehicle | Bearing, distance | Length | Steepest: planner / NASA | Over limit (NASA) | Beyond NASA error | Wobble |
|---|---|---|---|---|---|---|---|
${routeRows.map((x) => (x.ok ? `| ${x.site} | ${x.vehicle} | ${x.azDeg}°, ${x.distM / 1000} km | ${(x.lengthM / 1000).toFixed(2)} km | ${x.plannerMaxSlopeDeg}° / ${x.nasaMaxSlopeDeg}° | ${pct(x.nasaOverLimitShare, 2)} | ${pct(x.nasaOverLimitBeyondErrShare, 2)} | ${x.wobble.level} (${x.wobble.sameLine}/${x.wobble.runs} same line) |` : `| ${x.site} | ${x.vehicle} | ${x.azDeg}°, ${x.distM / 1000} km | refused | | | | ${x.reason} |`)).join('\n')}

## 3. Sunlight along the routes vs NASA PGDA (${sunStats?.checkpoints ?? 0} checkpoints)

${sunStats ? `Average Sun visibility over an 18.6-year cycle at the checkpoints of the 3 km VIPER-class routes (every 250 m): r = ${sunStats.r}, mean |difference| ${sunStats.meanAbsDiffPts} points (median ${sunStats.medianAbsDiffPts}, 90% within ${sunStats.p90AbsDiffPts}), ours ${sunStats.oursMean}% vs NASA ${sunStats.pgdaMean}% on average. NASA's map is 60 m (3x3 median used, as for the sites in pgda.json); the app uses 20 m terrain near each point, so single points on ridges can differ a lot (see terrain-study.md).` : 'No checkpoints inside the 60 m map.'}

## 4. Wobble test

Each re-plan nudges the terrain by NASA's height error (smooth over ${NOISE_SPACING_M} m). Is the nudge the right size? The slope change it causes, against NASA's slope uncertainty:

| Site | Slope change from one nudge (RMS) | NASA slope error (median) | Height error, 20 m map (median) | Same, 400 m grid in the app |
|---|---|---|---|---|
${calib.map((x) => `| ${x.id} | ${x.nudgeSlopeRmsDeg}° | ${x.nasaSlopeErrMedianDeg}° | ${x.heightErr20mMedianM} m | ${x.heightErr400mMedianM} m |`).join('\n')}

Wobble results for the test routes: ${routeSummary.wobble.high} high, ${routeSummary.wobble.medium} medium, ${routeSummary.wobble.low} low.

## What this does not check

- Rocks, small craters and steps smaller than about 20–40 m: not in any 20 m map, NASA's included.
- Soil strength, wheel slip and how a real rover handles a slope: the vehicle limits are published design values (docs/research/notes/traverse_constraints.md).
- Driving speeds: planning values, not measurements.
- That anyone could drive these routes: no rover has driven there. This compares the planner with NASA's maps, the best reference that exists.
`;
fs.writeFileSync(path.join(outDir, 'drive-check.md'), md);
console.log('wrote docs/validation/drive-check.{json,md}');
