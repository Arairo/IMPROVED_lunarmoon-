import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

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
import {
  LAB_ACADEMIC,
  LAB_TEACHER_META,
  computeReplicateStats,
  getAcademicForTrack,
  renderScatterPlot,
  rowsToTsv,
} from '../src/labs/academic.js';
import {
  buildClassroomUrl,
  buildGradebookCsv,
  buildLmsPromptText,
  buildPrintableWorksheetHtml,
  buildStudentReportHtml,
  checkPracticalGuess,
  getPracticalSpec,
  isTeacherUnlocked,
  lockTeacher,
  parseStudentReportHtml,
  unlockTeacher,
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

  // Teacher passcode gate (hashed, no plaintext default in report.js)
  const reportSrc = fs.readFileSync(new URL('../src/labs/report.js', import.meta.url), 'utf8');
  assert.ok(!/DEFAULT_TEACHER_CODE|['"]apollo['"]/i.test(reportSrc), 'report.js does not contain plaintext default passcode');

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

test('Phase 1 & 2: track differentiation, protocols, exponential/linearized fits, replicate stats, and TSV', () => {
  const expected = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];
  for (const id of expected) {
    const hs = getAcademicForTrack(id, 'hs');
    const col = getAcademicForTrack(id, 'college');
    assert.ok(Array.isArray(hs.protocol) && hs.protocol.length >= 2, `${id} has investigation protocol`);
    assert.ok(Array.isArray(col.postLab) && col.postLab.length >= 2, `${id} has college postLab`);
    assert.notEqual(hs.postLab[0], col.postLab[0], `${id} differentiates HS vs College postLab prompts`);
  }

  const expRows = [[0, 2], [1, 2 * Math.E], [2, 2 * Math.E * Math.E]];
  const expSvg = renderScatterPlot(['x', 'y'], expRows, 0, 1, 'exponential');
  assert.ok(expSvg.includes('e^(1.0000x)') && expSvg.includes('R² = <b>1.000</b>'), 'exponential fit recovers e^x');

  const linT4 = renderScatterPlot(['q', 'T'], [[100, 10], [200, Math.pow(200, 0.25) * 10 / Math.pow(100, 0.25)]], 0, 1, 'linear', { yTransform: 'pow4' });
  assert.ok(linT4.includes('(T)⁴') && linT4.includes('R² = <b>1.000</b>'), 'y^4 linearization works');

  const reps = computeReplicateStats(['v', 'R'], [['10', 60], ['10', 62], ['14', 120]], 0, 1);
  assert.equal(reps.length, 1);
  assert.equal(reps[0].n, 2);
  assert.equal(reps[0].mean, 61);

  const tsv = rowsToTsv(['A', 'B'], [[1, 2], [3, 4]]);
  assert.equal(tsv, 'A\tB\n1\t2\n3\t4');
});

test('Phase 3 & 4: report JSON envelope round-trip, tamper check, LMS/worksheet helpers, and practical seeds', () => {
  const url = buildClassroomUrl('https://example.com/labs.html', {
    labId: 'gravity',
    track: 'college',
    mode: 'practical',
    lockTrack: true,
    noHints: true,
    course: 'PHYS 101',
    seed: 'SEC-A',
  });
  assert.ok(url.includes('mode=practical') && url.includes('lockTrack=1') && url.includes('noHints=1') && url.includes('seed=SEC-A'));

  const allLabIds = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];
  for (const id of allLabIds) {
    const a = getPracticalSpec(id, 'SEC-A');
    const b = getPracticalSpec(id, 'SEC-B');
    assert.ok(a && a.label && a.unit && Number.isFinite(a.value), `${id} has practical spec`);
    assert.notEqual(a.value, b.value, `${id} practical spec varies by seed`);
  }

  const spec1 = getPracticalSpec('gravity', 'SEC-A');
  const spec2 = getPracticalSpec('gravity', 'SEC-A');
  const spec3 = getPracticalSpec('gravity', 'SEC-B');
  assert.equal(spec1.value, spec2.value, 'practical seed is deterministic');
  assert.notEqual(spec1.value, spec3.value, 'different seeds produce different unknowns');
  assert.equal(checkPracticalGuess(spec1, spec1.value).pass, true);
  assert.equal(checkPracticalGuess(spec1, spec1.value * 1.5).pass, false);

  const html = buildStudentReportHtml({
    lab: { id: 'gravity', title: 'Lunar Gravity', formula: 'R = v0^2 / g', notebookCols: ['v0', 'R'] },
    acad: getAcademicForTrack('gravity', 'college'),
    note: { student: 'Marie Curie', course: 'PHYS 101', hypothesis: 'R scales as v0^2', conclusion: 'Verified.', postAnswers: ['Slope = 1/g.', 'Confirmed.'] },
    track: 'college',
    mode: 'practical',
    seed: 'SEC-A',
    recorded: [[10, 35.2], [14, 69.0]],
    practicalResult: { pass: true, guess: spec1.value, actual: spec1.value, unit: 'm/s²', pctErr: 0 },
  });

  const parsed = parseStudentReportHtml(html);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.checksumValid, true);
  assert.equal(parsed.data.student, 'Marie Curie');
  assert.equal(parsed.data.practical.pass, true);

  const tampered = parseStudentReportHtml(html.replaceAll('Marie Curie', 'Other Student'));
  assert.equal(tampered.ok, true);
  assert.equal(tampered.checksumValid, false, 'detects edited report HTML');

  const csv = buildGradebookCsv([{ ...parsed, rubricScore: '98', teacherNotes: 'Great work' }]);
  assert.ok(csv.includes('Marie Curie') && csv.includes('98') && csv.includes('Great work'));

  const prompt = buildLmsPromptText({ lab: { title: 'Lunar Gravity', formula: 'R = v0^2 / g', sub: 'Sub' }, acad: getAcademicForTrack('gravity', 'hs'), shareUrl: url, practicalSpec: spec1 });
  assert.ok(prompt.includes('Mystery World g') && prompt.includes(url));

  const ws = buildPrintableWorksheetHtml({ lab: { title: 'Lunar Gravity', formula: 'R = v0^2 / g', notebookCols: ['v0', 'R'] }, acad: getAcademicForTrack('gravity', 'hs'), track: 'hs' });
  assert.ok(ws.includes('Student Worksheet') && ws.includes('Hypothesis'));

  // Linearized report round-trip preserves transforms in SVG + JSON payload
  const linHtml = buildStudentReportHtml({
    lab: { id: 'thermal', title: 'Thermal', formula: 'T^4 ~ q', notebookCols: ['Lat', 'q', 'Day', 'C', 'T (K)'] },
    acad: getAcademicForTrack('thermal', 'college'),
    track: 'college',
    recorded: [[0, 100, 1, -73, 200], [0, 200, 2, -35, 238], [0, 400, 3, 10, 283]],
    plotX: 1,
    plotY: 4,
    fitType: 'linear',
    yTransform: 'pow4',
  });
  const linParsed = parseStudentReportHtml(linHtml);
  assert.equal(linParsed.ok, true);
  assert.equal(linParsed.data.plot.yTransform, 'pow4');
  assert.ok(linHtml.includes('(T (K))⁴'), 'exported report SVG includes linearized y-axis');

  // Tides td1 protocol checks distance (col 1), not day (col 0)
  const td1 = LAB_ACADEMIC.tides.protocol.find((p) => p.id === 'td1');
  assert.equal(td1.check([['1', '384400'], ['2', '384400'], ['3', '384400'], ['4', '384400']]), false, 'td1 ignores varying days at fixed distance');
  assert.equal(td1.check([['1', '356400'], ['1', '370000'], ['1', '390000'], ['1', '406700']]), true, 'td1 passes with 4 distinct distances');

  // Thermal th1 protocol still passes when q_abs (col 1) is masked as ? in practical mode
  const th1 = LAB_ACADEMIC.thermal.protocol.find((p) => p.id === 'th1');
  assert.equal(th1.check([['0', '?', '1.0', '-120', '153'], ['0', '?', '3.0', '-10', '263'], ['0', '?', '5.0', '75', '348'], ['0', '?', '8.0', '118', '391']]), true);
});
