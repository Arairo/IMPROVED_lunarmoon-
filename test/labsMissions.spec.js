// Classroom Labs missions (src/labs/missions.js) and the engine's pure parts
// (src/labs/challenge.js): every mission is complete, never gives the answer away in a
// goal, and its checks pass and fail where the lab's own model says they should.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SOLAR_MISSION, HORIZON_MISSION } from '../src/labs/missions.js';
import { revealedAt, rateScore } from '../src/labs/challenge.js';
import sites from '../src/data/sites.js';
import { prepareSite, scanWindow, DEFAULT_CONFIG } from '../src/core/analysis.js';

const MISSIONS = { solar: SOLAR_MISSION, horizon: HORIZON_MISSION };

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
  const spoilers = /\b(set (the )?\w+ to|switch to|select|choose (vertical|horizontal|two-axis|tracking)|vertical tracking|shackleton crater floor|16\.5)\b/i;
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
  assert.equal(l1.check(m(ridge, 2, 2)), false, 'March: below 80%');
  assert.equal(l1.check(m(ridge, 2, 9)), true, 'October: above 80%');
  assert.equal(l2.check(m(ridge, 2, 0)), false, 'January, 2 m mast: 100 h dark');
  assert.equal(l2.check(m(ridge, 16, 0)), false, '16 m still reads 50 h');
  assert.equal(l2.check(m(ridge, 16.5, 0)), true, '16.5 m is the shortest that works');
  assert.equal(l2.check(m(ridge, 2, 9)), false, 'a different month does not count');
  assert.equal(l3.check(m(ridge, 2, 9)), false);
  assert.equal(l3.check(m(shack, 2, 9)), true);
});
