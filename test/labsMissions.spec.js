// Classroom Labs missions (src/labs/missions.js) and the engine's pure parts
// (src/labs/challenge.js): every mission is complete, never gives the answer away in a
// goal, and its checks pass and fail where the lab's own model says they should.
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
import { revealedAt, rateScore } from '../src/labs/challenge.js';
import sites from '../src/data/sites.js';
import { prepareSite, scanWindow, DEFAULT_CONFIG } from '../src/core/analysis.js';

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

test('every mission has a question, a prediction with one answer, three levels and a debrief', () => {
  for (const [id, m] of Object.entries(MISSIONS)) {
    assert.ok(m.question.endsWith('?'), `${id}: the question is a question`);
    assert.ok(m.context && m.debrief.answer && m.debrief.mission, `${id}: context and debrief`);
    assert.ok(m.predict.options.some((o) => o.id === m.predict.answer), `${id}: the prediction's answer is one of its options`);
    assert.equal(m.levels.length, 3, `${id}: three levels`);
    for (const [k, L] of m.levels.entries()) {
      const where = `${id} level ${k + 1}`;
      for (const f of ['title', 'goal', 'hint', 'recap', 'answer']) assert.ok(L[f], `${where}: ${f}`);
      assert.equal(typeof L.check, 'function', `${where}: check`);
      assert.ok(L.reveal?.length, `${where}: reveals at least one control`);
      const correct = L.explain.options.filter((o) => o.correct);
      assert.equal(correct.length, 1, `${where}: exactly one right explanation`);
      assert.ok(L.explain.options.every((o) => o.feedback), `${where}: feedback on every choice`);
      if (L.score) assert.ok(['lower', 'higher'].includes(L.score.better) && Number.isFinite(L.score.bestPossible), `${where}: score`);
    }
    assert.ok(m.teacher?.goal && m.teacher?.assumptions, `${id}: teacher notes`);
  }
});

test('goals state what to achieve, not which setting to use', () => {
  // Words that would hand over the answer (the old challenges said "Set X to Y" / "Switch to Z").
  const spoilers = /\b(set (the )?\w+ to|switch to|select|choose (vertical|horizontal|two-axis|tracking)|vertical tracking|shackleton crater floor)\b/i;
  for (const [id, m] of Object.entries(MISSIONS)) {
    for (const [k, L] of m.levels.entries()) assert.doesNotMatch(L.goal, spoilers, `${id} level ${k + 1} goal gives the answer away`);
  }
  // Level-specific: the Horizons month hunt must not name a sunny month.
  assert.doesNotMatch(HORIZON_MISSION.levels[0].goal, /january|august|september|october|november|december/i);
});

test('engine: controls are revealed level by level, and the best score earns a second star', () => {
  assert.deepEqual([...revealedAt(SOLAR_MISSION, 0)], ['mode']);
  assert.deepEqual([...revealedAt(SOLAR_MISSION, 1)].sort(), ['area', 'mode']);
  const L = SOLAR_MISSION.levels[1];
  assert.deepEqual(rateScore(L, 1.5), { stars: 2, best: true });
  assert.deepEqual(rateScore(L, 2.5), { stars: 1, best: false });
  assert.deepEqual(rateScore({}, NaN), { stars: 1, best: false });
});

test('Solar: the checks pass with the answers and fail where the levels start', () => {
  const [l1, l2, l3] = SOLAR_MISSION.levels;
  assert.equal(l1.check({ latDeg: -89, watts: 15 }), false);
  assert.equal(l1.check({ latDeg: -89, watts: 592 }), true);
  assert.equal(l2.check({ latDeg: -89, avgW: 188 }), false); // fixed upright, 1.5 m²
  assert.equal(l2.check({ latDeg: -89, avgW: 321 }), true); // tracking, 1.5 m²
  assert.equal(l3.check({ latDeg: 0, mode: 'two_axis', avgW: 304 }), false, 'tracking is not allowed at the equator level');
  assert.equal(l3.check({ latDeg: 0, mode: 'horizontal', avgW: 370 }), true);
});

test('Horizons: the level answers hold with the real skyline model', () => {
  const ridge = sites.find((s) => s.id === 'ridge');
  const shack = sites.find((s) => s.id === 'shackleton');
  const stats = (site, mastM, month) => {
    const cfg = { ...DEFAULT_CONFIG, mastHeightM: mastM };
    return scanWindow(prepareSite(site, null, cfg), Date.UTC(2027, month, 1, 12), 30, cfg).stats;
  };
  const m = (site, mastM, month) => { const s = stats(site, mastM, month); return { siteId: site.id, mastM, month, litFraction: s.litFraction, longestDarkH: s.longestDarkH }; };
  const [l1, l2, l3] = HORIZON_MISSION.levels;
  // HORIZON_NUMBERS (generated from the terrain) must match the model, and the levels with it.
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

test('Extra missions (3-12): level checks pass and fail as expected', () => {
  assert.equal(COMMS_MISSION.levels[0].check({ siteId: 'ridge', los: true, margin: 4 }), true);
  assert.equal(COMMS_MISSION.levels[2].check({ siteId: 'ce4', los: false }), true);
  assert.equal(BATTERY_MISSION.levels[0].check({ siteId: 'ridge', hoursEmpty: 0, minPct: 24, capKwh: 10 }), true);
  assert.equal(ROCKET_MISSION.levels[0].check({ dryKg: 1000, wetKg: 2900 }), true);
  assert.equal(GRAVITY_MISSION.levels[0].check({ body: 'moon', range: 120.8 }), true);
  assert.equal(THERMAL_MISSION.levels[0].check({ latDeg: 0, tempC: 118 }), true);
  assert.equal(ECLIPSE_MISSION.levels[0].check({ phase: 'Total (Blood Moon)', irr: 0 }), true);
  assert.equal(ROVER_MISSION.levels[0].check({ blocked: false, slopeDeg: 14, massKg: 600, motorW: 500 }), true);
  assert.equal(ROVER_MISSION.levels[0].setup.soil, 'compact');
  assert.equal(ROCKET_MISSION.levels[1].check({ spinBoostKms: 0.414 }), true);
  assert.equal(ROCKET_MISSION.levels[2].check({ lambda: 0.403, days: 125 }), true);
  assert.equal(ECLIPSE_MISSION.levels[2].check({ umbraDeg: 0.76 }), true);
  assert.equal(BATTERY_MISSION.levels[0].check({ siteId: 'ridge', hoursEmpty: 0, minPct: 22, capKwh: 18 }), true);
  assert.equal(CRATER_MISSION.levels[0].check({ complex: true, dcKm: 15.4 }), true);
  assert.equal(TIDES_MISSION.levels[0].check({ type: 'Spring Tide', amp: 1.46 }), true);
  assert.equal(ISRU_MISSION.levels[0].check({ unknownIce: false, icePct: 5.6, usableProp: 2100 }), true);
  const roverL2Prog = ROVER_MISSION.levels[1].progress({ slipping: true, slopeDeg: 19 });
  assert.equal(roverL2Prog.value, roverL2Prog.target, 'Rover Level 2 progress reaches 100% when wheel slip triggers');
});
