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

test('Extra labs (6-12): unique IDs, valid categories, difficulty ratings, and metadata', () => {
  const ids = new Set();
  const validCategories = new Set(['energy', 'optics', 'orbital', 'surface']);
  const validLevels = new Set(['High School', 'Intro College']);

  for (const lab of EXTRA_LABS) {
    assert.ok(lab.id && typeof lab.id === 'string', 'lab has string id');
    assert.ok(!ids.has(lab.id), `duplicate lab id: ${lab.id}`);
    ids.add(lab.id);

    assert.ok(validCategories.has(lab.category), `invalid category for ${lab.id}: ${lab.category}`);
    assert.ok(validLevels.has(lab.level), `invalid difficulty rating for ${lab.id}: ${lab.level}`);
    assert.ok(lab.title && lab.sub && lab.formula, `${lab.id} has title, sub, and formula`);
    assert.ok(Array.isArray(lab.tourSteps) && lab.tourSteps.length >= 4, `${lab.id} has Lumi tour steps`);
    assert.ok(Array.isArray(lab.citations) && lab.citations.length >= 2, `${lab.id} has citations`);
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

test('Lab 8 (Eclipse): exportRows sweeps crossing angle and computes phase and irradiance', () => {
  const ecl = labEclipse();
  const rows = ecl.exportRows();
  assert.equal(rows[0][0], 'Crossing (deg)');
  assert.equal(rows[0][2], 'Phase');
  assert.equal(rows[0][3], 'Irradiance (W/m^2)');
  const phases = new Set(rows.slice(1).map((r) => r[2]));
  const irrs = rows.slice(1).map((r) => r[3]);
  assert.ok(phases.has('Total (Blood Moon)'), 'includes totality at 0 deg offset');
  assert.ok(phases.has('Full Sun'), 'includes Full Sun outside shadow');
  assert.ok(irrs.includes(0) && irrs.some((v) => v > 1000), 'irradiance sweeps from 0 to full sun');
});

test('Lab 6 (Gravity): exportRows omits hidden Mystery world g', () => {
  const rows = labGravity().exportRows();
  assert.ok(!rows.some((r) => String(r[0]).toLowerCase().includes('mystery')), 'Mystery world is not exported in CSV');
});
