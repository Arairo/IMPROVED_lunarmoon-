import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.cancelAnimationFrame ??= () => {};

import {
  labGravity,
  labThermal,
  labEclipse,
  labRover,
  labCrater,
  labTides,
  labIsru,
} from '../src/labs/extraLabs.js';
import { LAB_ACADEMIC, renderScatterPlot } from '../src/labs/academic.js';

const EXTRA_LABS = [
  labGravity(),
  labThermal(),
  labEclipse(),
  labRover(),
  labCrater(),
  labTides(),
  labIsru(),
];

test('Extra labs (6-12): unique IDs, valid categories, and complete metadata', () => {
  const ids = new Set();
  const validCategories = new Set(['energy', 'optics', 'orbital', 'surface']);

  for (const lab of EXTRA_LABS) {
    assert.ok(lab.id && typeof lab.id === 'string', 'lab has string id');
    assert.ok(!ids.has(lab.id), `duplicate lab id: ${lab.id}`);
    ids.add(lab.id);

    assert.ok(validCategories.has(lab.category), `invalid category for ${lab.id}: ${lab.category}`);
    assert.ok(lab.title && lab.sub && lab.formula, `${lab.id} has title, sub, and formula`);
    assert.ok(Array.isArray(lab.tourSteps) && lab.tourSteps.length >= 4, `${lab.id} has Lumi tour steps`);
    assert.ok(Array.isArray(lab.citations) && lab.citations.length >= 2, `${lab.id} has citations`);
    assert.ok(Array.isArray(lab.notebookCols) && lab.notebookCols.length >= 3, `${lab.id} has notebook columns`);
    assert.ok(typeof lab.thumb === 'string' && lab.thumb.includes('<svg'), `${lab.id} has SVG thumbnail`);
  }
});

test('Extra labs (6-12): exportRows produces valid CSV data without NaN or undefined', () => {
  for (const lab of EXTRA_LABS) {
    const rows = lab.exportRows();
    assert.ok(Array.isArray(rows) && rows.length >= 2, `${lab.id} exports header + data rows`);
    const cols = rows[0].length;
    assert.ok(cols >= 2, `${lab.id} has at least 2 CSV columns`);
    for (const row of rows) {
      assert.equal(row.length, cols, `${lab.id} row length matches header`);
      for (const cell of row) {
        assert.notEqual(cell, undefined, `${lab.id} cell is defined`);
        assert.ok(!String(cell).includes('NaN'), `${lab.id} cell is not NaN: ${cell}`);
      }
    }
    lab.reset();
    lab.cleanup();
  }
});

test('LAB_ACADEMIC covers all 12 labs with conceptCheck and postLab questions', () => {
  const expected = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];
  for (const id of expected) {
    const entry = LAB_ACADEMIC[id];
    assert.ok(entry, `LAB_ACADEMIC has ${id}`);
    assert.ok(entry.question && entry.variables?.ind && entry.variables?.dep, `${id} has question and variables`);
    assert.ok(entry.conceptCheck?.options?.length >= 3, `${id} has conceptCheck`);
    assert.ok(Array.isArray(entry.postLab) && entry.postLab.length >= 2, `${id} has postLab questions`);
  }
});

test('renderScatterPlot fits linear, quadratic, and power-law (log-log) curves accurately', () => {
  const cols = ['X', 'Y'];

  const linRows = [[1, 3], [2, 5], [3, 7], [4, 9]];
  const linSvg = renderScatterPlot(cols, linRows, 0, 1, 'linear');
  assert.ok(linSvg.includes('y = 2.000x + 1.00') && linSvg.includes('R² = <b>1.000</b>'), 'linear fit recovers slope & intercept');

  const quadRows = [[0, 0], [1, 1], [2, 4], [3, 9], [4, 16]];
  const quadSvg = renderScatterPlot(cols, quadRows, 0, 1, 'quadratic');
  assert.ok(quadSvg.includes('1.000x²') && quadSvg.includes('R² = <b>1.000</b>'), 'quadratic fit recovers x² curve');

  const powRows = [10, 20, 40, 60].map((v) => [v, (3 * Math.pow(v, 0.44)).toFixed(4)]);
  const powSvg = renderScatterPlot(cols, powRows, 0, 1, 'power');
  assert.ok(powSvg.includes('x^(0.440)') && powSvg.includes('R² = <b>1.000</b>'), 'power-law fit recovers exponent 0.440');
});
