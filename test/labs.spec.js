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
