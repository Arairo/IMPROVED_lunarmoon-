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
import { LAB_ACADEMIC, LAB_TEACHER_META, renderScatterPlot } from '../src/labs/academic.js';
import {
  buildClassroomUrl,
  buildStudentReportHtml,
  unlockTeacher,
  isTeacherUnlocked,
  lockTeacher,
} from '../src/labs/report.js';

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
    assert.ok(Array.isArray(lab.defaultPlot) && lab.defaultPlot.length === 2, `${lab.id} has defaultPlot`);
    assert.ok(Array.isArray(lab.noiseCols) && lab.noiseCols.length >= 1, `${lab.id} has noiseCols`);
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

test('LAB_TEACHER_META covers all 12 labs with standards and pacing', () => {
  const expected = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];
  for (const id of expected) {
    assert.ok(LAB_TEACHER_META[id]?.standards && LAB_TEACHER_META[id]?.pacing, `${id} has standards & pacing`);
  }
});

test('Classroom helpers: buildClassroomUrl, buildStudentReportHtml, and teacher gate', () => {
  const url = buildClassroomUrl('https://example.com/labs.html#lab=solar', { labId: 'crater', track: 'college', mode: 'sandbox' });
  assert.equal(url, 'https://example.com/labs.html#lab=crater&track=college&mode=sandbox');

  const html = buildStudentReportHtml({
    lab: { id: 'gravity', title: 'Lunar Gravity', formula: 'R = v0^2 / g', notebookCols: ['v0 (m/s)', 'Range (m)'] },
    acad: LAB_ACADEMIC.gravity,
    note: { student: 'Ada Lovelace', course: 'AP Physics 1', hypothesis: 'Range scales with v0^2', conclusion: 'Confirmed.', postAnswers: ['30° and 60° match.', '6x farther.'] },
    track: 'college',
    recorded: [[10, 61.6], [14, 120.8]],
    plotX: 0,
    plotY: 1,
    fitType: 'quadratic',
    predResult: 'Predicted 120 m vs. Actual 120.8 m (0.7% error)',
    ccPick: 0,
  });
  assert.ok(html.includes('<!doctype html>'), 'generates standalone HTML document');
  assert.ok(html.includes('Ada Lovelace') && html.includes('AP Physics 1'), 'includes student metadata');
  assert.ok(html.includes('30° and 60° match.'), 'includes typed post-lab answers');
  assert.ok(html.includes('<svg'), 'embeds scatter plot SVG');

  // Teacher passcode gate
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  assert.equal(isTeacherUnlocked(), false);
  assert.equal(unlockTeacher('wrong'), false);
  assert.equal(isTeacherUnlocked(), false);
  assert.equal(unlockTeacher('Apollo'), true);
  assert.equal(isTeacherUnlocked(), true);
  lockTeacher();
  assert.equal(isTeacherUnlocked(), false);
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

test('buildStudentReportHtml escapes HTML characters in student inputs', () => {
  const html = buildStudentReportHtml({
    lab: { id: 'solar', title: 'Solar', formula: 'P = I0', notebookCols: ['X', 'Y'] },
    acad: LAB_ACADEMIC.solar,
    note: { student: '"><script>alert(1)</script>', hypothesis: '<b>bold</b>', postAnswers: ['</textarea>x'] },
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(html.includes('&lt;/textarea&gt;x'));
});

test('Lab 6 (Gravity): exportRows omits hidden Mystery world g', () => {
  const rows = labGravity().exportRows();
  assert.ok(!rows.some((r) => String(r[0]).toLowerCase().includes('mystery')), 'Mystery world is not exported in CSV');
});
