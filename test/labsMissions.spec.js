// Discovery Labs missions (src/labs/missions.js & extraMissions.js) and runner helpers (src/labs/challenge.js):
// every mission has a driving question, three challenges, never gives the answer away in a goal,
// and its checks pass and fail where the lab's own model says they should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLAR_MISSION, HORIZON_MISSION } from '../src/labs/missions.js';
import { HORIZON_NUMBERS as HN } from '../src/labs/horizonNumbers.js';
import {
  COMMS_MISSION,
  BATTERY_MISSION,
  ROCKET_MISSION,
  GRAVITY_MISSION,
  THERMAL_MISSION,
  ECLIPSE_MISSION,
  ROVER_MISSION,
  CRATER_MISSION,
  TIDES_MISSION,
  ISRU_MISSION,
} from '../src/labs/extraMissions.js';
import { rateScore } from '../src/labs/challenge.js';
import sites from '../src/data/sites.js';
import { prepareSite, scanWindow, evaluate, DEFAULT_CONFIG } from '../src/core/analysis.js';
import { DEFAULT_COMMS_CONFIG } from '../src/core/comms.js';
import { planFlight } from '../src/core/flight.js';

const MISSIONS = {
  solar: SOLAR_MISSION,
  horizon: HORIZON_MISSION,
  comms: COMMS_MISSION,
  battery: BATTERY_MISSION,
  rocket: ROCKET_MISSION,
  gravity: GRAVITY_MISSION,
  thermal: THERMAL_MISSION,
  eclipse: ECLIPSE_MISSION,
  rover: ROVER_MISSION,
  crater: CRATER_MISSION,
  tides: TIDES_MISSION,
  isru: ISRU_MISSION,
};

test('every mission has a question, context, three challenges, and debrief takeaways', () => {
  for (const [id, m] of Object.entries(MISSIONS)) {
    assert.ok(m.question.endsWith('?'), `${id}: the question is a question`);
    assert.ok(m.context && m.debrief.answer && m.debrief.mission, `${id}: context and debrief`);
    assert.equal(m.levels.length, 3, `${id}: three challenges`);
    for (const [k, L] of m.levels.entries()) {
      const where = `${id} challenge ${k + 1}`;
      for (const f of ['title', 'goal', 'hint', 'recap', 'answer']) assert.ok(L[f], `${where}: ${f}`);
      assert.equal(typeof L.check, 'function', `${where}: check`);
      if (L.score) assert.ok(['lower', 'higher'].includes(L.score.better) && Number.isFinite(L.score.bestPossible), `${where}: score`);
    }
  }
});

test('goals state what to achieve, not which setting to use', () => {
  const spoilers = /\b(set (the )?\w+ to|switch to|select|choose (vertical|horizontal|two-axis|tracking)|vertical tracking|shackleton crater floor)\b/i;
  for (const [id, m] of Object.entries(MISSIONS)) {
    for (const [k, L] of m.levels.entries()) assert.doesNotMatch(L.goal, spoilers, `${id} challenge ${k + 1} goal gives the answer away`);
  }
  assert.doesNotMatch(HORIZON_MISSION.levels[0].goal, /january|august|september|october|november|december/i);
});

test('runner: best score earns a second star', () => {
  const L = SOLAR_MISSION.levels[1];
  assert.deepEqual(rateScore(L, 1.5), { stars: 2, best: true });
  assert.deepEqual(rateScore(L, 2.5), { stars: 1, best: false });
  assert.deepEqual(rateScore({}, NaN), { stars: 1, best: false });
});

test('Solar: challenge checks and live diagnostics match the physics model', () => {
  const [l1, l2, l3] = SOLAR_MISSION.levels;
  assert.equal(l1.check({ latDeg: -89, areaM2: 1.5, watts: 15 }), false);
  assert.equal(l1.check({ latDeg: -89, areaM2: 2.0, watts: 600 }), false, 'enlarging panel fails Challenge 1');
  assert.equal(l1.check({ latDeg: -89, areaM2: 1.5, watts: 592 }), true);
  assert.equal(l2.check({ latDeg: -89, areaM2: 1.5, avgW: 188 }), false); // fixed upright, 1.5 m²
  assert.equal(l2.check({ latDeg: -89, areaM2: 1.5, avgW: 321 }), true); // tracking, 1.5 m²
  assert.equal(l3.check({ latDeg: 0, mode: 'two_axis', avgW: 304 }), false, 'tracking is not allowed at the equator challenge');
  assert.equal(l3.check({ latDeg: 0, mode: 'horizontal', avgW: 370 }), true);
  assert.ok(l1.diagnose({ latDeg: -89, areaM2: 1.5, mode: 'horizontal', sunEl: 1.5, cos: 0.03, watts: 15 })?.title);
});

test('Horizons: challenge answers hold with the real skyline model', () => {
  const ridge = sites.find((s) => s.id === 'ridge');
  const shack = sites.find((s) => s.id === 'shackleton');
  const stats = (site, mastM, month) => {
    const cfg = { ...DEFAULT_CONFIG, mastHeightM: mastM };
    return scanWindow(prepareSite(site, null, cfg), Date.UTC(2027, month, 1, 12), 30, cfg).stats;
  };
  const m = (site, mastM, month) => { const s = stats(site, mastM, month); return { siteId: site.id, mastM, month, litFraction: s.litFraction, longestDarkH: s.longestDarkH }; };
  const [l1, l2, l3] = HORIZON_MISSION.levels;
  const sunny = HN.ridgeLit.findIndex((v) => v >= 80);
  assert.equal(Math.round(m(ridge, 2, 2).litFraction * 100), HN.ridgeLit[2], 'March share as generated');
  assert.equal(l1.check(m(ridge, 2, 2)), false, 'March: below 80%');
  assert.equal(l1.check(m(ridge, 2, sunny)), true, `${sunny + 1}: above 80%`);
  assert.equal(l2.check(m(ridge, 2, 0)), false, 'January, 2 m mast: too long in the dark');
  assert.equal(l2.check(m(ridge, HN.mast - 0.5, 0)), false, `${HN.mast - 0.5} m still too dark`);
  assert.equal(l2.check(m(ridge, HN.mast, 0)), true, `${HN.mast} m is the shortest that works`);
  assert.equal(HORIZON_MISSION.levels[1].score.bestPossible, HN.mast);
  assert.doesNotMatch(HORIZON_MISSION.levels[1].goal, new RegExp(`\\b${HN.mast}\\b`), 'the goal does not give the mast height');
  assert.equal(l2.check(m(ridge, 2, 9)), false, 'a different month does not count');
  assert.equal(l3.check(m(ridge, 2, 9)), false);
  assert.equal(l3.check(m(shack, 2, 9)), true);
});

test('Rover: commit-and-run checks and mass-misconception diagnostics', () => {
  const [r1, r2, r3] = ROVER_MISSION.levels;
  assert.equal(r1.check({ runPhase: 'ready', blocked: false, slopeDeg: 14, massKg: 600, motorW: 500 }), false, 'must press Drive Slope to pass');
  assert.equal(r1.check({ runPhase: 'passed', blocked: false, slopeDeg: 14, massKg: 600, motorW: 500 }), true);
  assert.equal(r2.check({ runPhase: 'slipped', soil: 'mare', blocked: true, slopeDeg: 18 }), false);
  assert.equal(r2.check({ runPhase: 'passed', soil: 'mare', blocked: false, slopeDeg: 13 }), true);
  assert.ok(r2.diagnose({ soil: 'mare', triedMassOnSlip: true, slipping: true, fReq: 400, fMax: 320 })?.title.includes('weight'));
  assert.equal(r3.check({ runPhase: 'passed', blocked: false, slopeDeg: 12, massKg: 600, motorW: 600, rangeKm: 51.2 }), true);
});

test('Extra missions (3-12): challenge checks pass and fail as expected', () => {
  assert.equal(COMMS_MISSION.levels[0].check({ siteId: 'ridge', los: true, margin: 4 }), true);
  assert.equal(COMMS_MISSION.levels[2].check({ siteId: 'ce4', los: false }), true);
  assert.equal(BATTERY_MISSION.levels[0].check({ siteId: 'ridge', hoursEmpty: 0, minPct: 24, capKwh: 10 }), true);
  assert.equal(ROCKET_MISSION.levels[0].check({ dryKg: 1200, wetKg: 2995 }), true);
  assert.equal(ROCKET_MISSION.levels[0].check({ dryKg: 1000, wetKg: 2732 }), false, 'the old starting point no longer passes');
  assert.equal(GRAVITY_MISSION.levels[0].check({ body: 'moon', range: 120.8 }), true);
  assert.equal(THERMAL_MISSION.levels[0].check({ latDeg: 0, tempC: 118 }), true);
  assert.equal(ECLIPSE_MISSION.levels[0].check({ phase: 'Total (Blood Moon)', irr: 0 }), true);
  assert.equal(ROCKET_MISSION.levels[1].check({ spinBoostKms: 0.414 }), true);
  assert.equal(ROCKET_MISSION.levels[2].check({ lambda: 0.403, days: 125 }), true);
  assert.equal(ECLIPSE_MISSION.levels[2].check({ umbraDeg: 0.76 }), true);
  assert.equal(BATTERY_MISSION.levels[0].check({ siteId: 'ridge', hoursEmpty: 0, minPct: 22, capKwh: 18 }), true);
  assert.equal(CRATER_MISSION.levels[0].check({ complex: true, dcKm: 15.4 }), true);
  assert.equal(TIDES_MISSION.levels[0].check({ type: 'Spring Tide', amp: 1.46 }), true);
  assert.equal(ISRU_MISSION.levels[0].check({ unknownIce: false, icePct: 5.6, usableProp: 2100 }), true);
});

// Same model as the labs (src/labs/main.js), so the goals stay reachable but never start solved.
const LAB_MS = Date.UTC(2027, 2, 1, 12);

test('Rocket challenge 1: starts over the cap, 330 s solves it, 1,500 kg is the most that fits', () => {
  const l = ROCKET_MISSION.levels[0];
  const wet = (dryKg, isp) => {
    const { landerDv } = planFlight(LAB_MS, { route: l.setup.route, launchSite: l.setup.launchSite, lander: 'small' });
    return { dryKg, wetKg: dryKg * (1 + (Math.exp(landerDv / ((9.80665 * isp) / 1000)) - 1) * 1.05) };
  };
  assert.equal(l.check(wet(l.setup.dryKg, l.setup.isp)), false, 'not solved on opening');
  assert.equal(l.check(wet(1200, 325)), false);
  assert.equal(l.check(wet(1200, 330)), true);
  assert.equal(l.score.bestPossible, 1500);
  assert.equal(l.check(wet(1500, 435)), false);
  assert.equal(l.check(wet(1500, 440)), true);
  assert.equal(l.check(wet(1600, 450)), false);
});

test('Comms challenge 2: only the X-band dish has the margin, and it starts unsolved', () => {
  const l = COMMS_MISSION.levels[1];
  const best = (preset) => {
    const cfg = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_COMMS_CONFIG, preset, dataRateBps: l.setup.kbps * 1000 } };
    const site = prepareSite(sites.find((x) => x.id === l.setup.siteId), null, cfg);
    let top = { los: false, margin: -99, kbps: l.setup.kbps };
    for (let d = 0; d <= 29.5; d += 0.25) {
      const e = evaluate(LAB_MS + d * 86400000, site, cfg, { withDsn: false });
      if (e.earth.los && e.link.margin > top.margin) top = { los: true, margin: e.link.margin, kbps: l.setup.kbps };
    }
    return top;
  };
  assert.equal(l.check(best('s_lga')), false);
  assert.equal(l.check(best('s_mga')), false, 'the starting antenna never passes, on any day');
  const x = best('x_hga');
  assert.equal(l.check(x), true);
  assert.ok(x.margin >= l.score.bestPossible, `best possible ${l.score.bestPossible} dB is reachable (${x.margin.toFixed(2)})`);
});
