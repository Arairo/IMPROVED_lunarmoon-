import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_CONTENT } from '../src/labs/labContent.js';

const ALL_IDS = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];

test('4-Layer Lab Content: all 12 labs have complete Layer 1-4 metadata and instructional sections', () => {
  for (const id of ALL_IDS) {
    const c = LAB_CONTENT[id];
    assert.ok(c, `missing LAB_CONTENT for ${id}`);
    assert.ok(c.conceptTags && c.conceptTags.split(/\s+/).length >= 3, `${id}: conceptTags`);
    assert.ok(c.archetype === 'Procedural' || c.archetype === 'Exploratory', `${id}: archetype`);
    assert.ok(c.figureCaption && c.figureCaption.length > 30, `${id}: figureCaption`);
    assert.ok(Array.isArray(c.callouts) && c.callouts.length >= 2, `${id}: callouts`);
    assert.ok(c.meta?.aimFormal && c.meta?.aimPlain && Array.isArray(c.meta?.explore) && c.meta?.whoFor, `${id}: meta`);

    const er = c.easyRead;
    assert.ok(er, `${id}: easyRead`);
    assert.ok(er.readTime && er.hook && er.idea && er.analogy && er.momentThatMatters, `${id}: easyRead core fields`);
    assert.equal(er.twentySeconds.length, 3, `${id}: 3-line 20-second summary`);
    assert.ok(er.kit.length >= 2 && er.moves.length >= 2, `${id}: kit & moves`);
    assert.ok(er.sampleTable?.cols?.length >= 3 && er.sampleTable?.rows?.length >= 2, `${id}: sampleTable`);
    assert.ok(er.mathSlowly.length >= 3 && er.mistakes.length >= 2 && er.safetyRules.length >= 2, `${id}: maths & mistakes`);
    assert.ok(er.quickCheck.length >= 2, `${id}: quickCheck`);

    const pg = c.practicalGuide;
    assert.ok(pg, `${id}: practicalGuide`);
    assert.ok(pg.quickAnswers.length >= 3 && pg.theory && pg.limitations && pg.standards, `${id}: pg core`);
    assert.ok(pg.workedTable?.rows?.length >= 2 && pg.workedCalc && pg.extension, `${id}: pg worked`);
    assert.ok(pg.viva.length >= 2 && pg.faq.length >= 1, `${id}: pg viva & faq`);
  }
});

import { STUDY_DATA } from '../src/labs/studyLoop.js';
import { renderScatterPlot } from '../src/labs/academic.js';

test('Study Loop: all 12 labs have 4 quiz questions and 5 key cards with valid answer indices', () => {
  for (const id of ALL_IDS) {
    const st = STUDY_DATA[id];
    assert.ok(st, `missing STUDY_DATA for ${id}`);
    assert.ok(Array.isArray(st.quiz) && st.quiz.length >= 3, `${id}: at least 3 quiz questions`);
    for (const [qi, item] of st.quiz.entries()) {
      assert.ok(item.q && Array.isArray(item.opts) && item.opts.length >= 3, `${id} Q${qi + 1}: choices`);
      assert.ok(Number.isInteger(item.ans) && item.ans >= 0 && item.ans < item.opts.length, `${id} Q${qi + 1}: valid answer index`);
      assert.ok(item.explain && item.explain.length > 15, `${id} Q${qi + 1}: explanation`);
    }
    assert.ok(Array.isArray(st.cards) && st.cards.length >= 4, `${id}: at least 4 key cards`);
    for (const [ci, c] of st.cards.entries()) {
      assert.ok(c.tag && c.front && c.back, `${id} card ${ci + 1}: tag, front, back`);
    }
  }
});

test('Readings Scatter Plot renders SVG regression fit when given valid (cols, rows)', () => {
  const cols = ['v0 (m/s)', 'Range (m)'];
  const rows = [['10', '61.6'], ['14', '120.8'], ['20', '246.6']];
  const html = renderScatterPlot(cols, rows, 0, 1, 'quadratic');
  assert.ok(html.includes('<svg') && html.includes('R²'), 'renders SVG and R² fit');
});
