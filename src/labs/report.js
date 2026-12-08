// Classroom report export (.html), teacher passcode gate, and classroom deep-link helpers.
import { renderScatterPlot } from './academic.js';

const DEFAULT_TEACHER_HASH = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TEACHER_CODE_HASH) || '9e8ce59c8899c0f1';
const TEACHER_SESSION_KEY = 'lsp.labs.teacher.unlocked';
const TEACHER_HASH_KEY = 'lsp.labs.teacher.hash';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function hashTeacherCode(code) {
  const norm = String(code ?? '').trim().toLowerCase();
  const h1 = fnv1aHex(`lsp-teacher-v1:${norm}`);
  const h2 = fnv1aHex(`${h1}:lunar-labs`);
  return `${h1}${h2}`;
}

export function hasCustomTeacherCode() {
  try { return !!localStorage.getItem(TEACHER_HASH_KEY); } catch { return false; }
}

function getTeacherHash() {
  try { return localStorage.getItem(TEACHER_HASH_KEY) || DEFAULT_TEACHER_HASH; } catch { return DEFAULT_TEACHER_HASH; }
}

export function setTeacherCode(next) {
  const clean = String(next || '').trim();
  if (!clean) return false;
  try { localStorage.setItem(TEACHER_HASH_KEY, hashTeacherCode(clean)); } catch {}
  return true;
}

export function isTeacherUnlocked() {
  try { return sessionStorage.getItem(TEACHER_SESSION_KEY) === '1'; } catch { return false; }
}

export function unlockTeacher(input) {
  const given = String(input ?? '').trim();
  if (!given || hashTeacherCode(given) !== getTeacherHash()) return false;
  try { sessionStorage.setItem(TEACHER_SESSION_KEY, '1'); } catch {}
  return true;
}

export function lockTeacher() {
  try { sessionStorage.removeItem(TEACHER_SESSION_KEY); } catch {}
}

export function buildClassroomUrl(baseHref, { labId, track = 'hs', mode = 'guided', lockTrack = false, noHints = false, course = '', seed = '' }) {
  const base = String(baseHref || '').split('#')[0];
  const params = [`lab=${encodeURIComponent(labId)}`, `track=${track === 'college' ? 'college' : 'hs'}`];
  if (mode === 'sandbox' || mode === 'practical') params.push(`mode=${mode}`);
  if (lockTrack) params.push('lockTrack=1');
  if (noHints) params.push('noHints=1');
  if (String(course || '').trim()) params.push(`course=${encodeURIComponent(String(course).trim())}`);
  if (String(seed || '').trim()) params.push(`seed=${encodeURIComponent(String(seed).trim())}`);
  return `${base}#${params.join('&')}`;
}

export function fnv1aHex(str) {
  let h = 0x811c9dc5;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function seededUnit(seed, salt = '') {
  const hex = fnv1aHex(`${seed}|${salt}`);
  return parseInt(hex, 16) / 0xffffffff;
}

export function getPracticalSpec(labId, seed = 'default') {
  const u = seededUnit(seed || 'default', labId);
  if (labId === 'solar') {
    const val = Math.round(18 + u * 18);
    return { labId, label: 'Unknown Cell Efficiency η', value: val, unit: '%', tolAbs: 2, hint: 'Log array output P (W) at known latitude, area A, and cos(θ), then solve η = 100 · P / (1361 · cos(θ) · A).' };
  }
  if (labId === 'horizon') {
    const val = Number((6 + u * 36).toFixed(1));
    return { labId, label: 'Unknown Mast Height H', value: val, unit: 'm', tolAbs: 3.0, hint: 'Measure 30-day sunlit % at Connecting Ridge in January and compare against the 2 m baseline skyline to deduce mast height H.' };
  }
  if (labId === 'comms') {
    const val = Number((6 + u * 20).toFixed(1));
    return { labId, label: 'Unknown Tx Antenna Gain G_tx', value: val, unit: 'dBi', tolAbs: 1.5, hint: 'Log link margin (dB) at a known data rate and compare with the reference link budget to deduce antenna gain G_tx.' };
  }
  if (labId === 'battery') {
    const val = Math.round((40 + u * 140) / 5) * 5;
    return { labId, label: 'Unknown Continuous Load P_load', value: val, unit: 'W', tolAbs: 10, hint: 'Measure minimum SOC (%) across different battery capacities (e.g. at Apollo 11) to deduce the hidden continuous load P_load.' };
  }
  if (labId === 'rocket') {
    const val = Math.round((260 + u * 180) / 5) * 5;
    return { labId, label: 'Unknown Engine Isp', value: val, unit: 's', tolPct: 5, hint: 'Log propellant mass m_prop vs. lander Δv and dry mass m_dry, then solve Isp = Δv / (g₀ · ln(1 + m_prop / (1.05 · m_dry))).' };
  }
  if (labId === 'gravity') {
    const val = Number((1.1 + u * 4.3).toFixed(2));
    return { labId, label: 'Mystery World g', value: val, unit: 'm/s²', tolPct: 5, hint: 'Switch World to Mystery World, log 3+ (v₀, Range) trials, and solve g = v₀²·sin(2θ)/R.' };
  }
  if (labId === 'thermal') {
    const val = Number((0.18 + u * 0.6).toFixed(2));
    return { labId, label: 'Unknown Surface Albedo A', value: val, unit: 'albedo', tolAbs: 0.04, hint: 'Measure noon surface temperature T and solve A = 1 − (ε·σ·T⁴) / (I₀·cos Z).' };
  }
  if (labId === 'eclipse') {
    const val = Math.round((356400 + u * 50300) / 500) * 500;
    return { labId, label: 'Unknown Moon Distance d', value: val, unit: 'km', tolPct: 3, hint: 'Measure Moon angular size θ_moon = 2·R_moon/d (R_moon = 1,737.4 km) and solve d = 2·1737.4 / (θ_moon · π/180).' };
  }
  if (labId === 'rover') {
    const val = Number((0.24 + u * 0.32).toFixed(2));
    return { labId, label: 'Unknown Regolith Friction μ', value: val, unit: 'μ', tolAbs: 0.04, hint: 'Select Unknown Regolith, find the steepest slope α_max before Wheel Slip triggers, and solve μ = tan(α_max) + 0.08.' };
  }
  if (labId === 'crater') {
    const val = Math.round((1100 + u * 6500) / 50) * 50;
    return { labId, label: 'Unknown Impactor Density ρ', value: val, unit: 'kg/m³', tolPct: 10, hint: 'Measure impactor diameter D, speed v, and kinetic energy E (Mt TNT), then solve ρ from E = ½·(π/6·D³·ρ)·v².' };
  }
  if (labId === 'tides') {
    const val = Math.round((260000 + u * 145000) / 1000) * 1000;
    return { labId, label: 'Unknown Moon Distance d', value: val, unit: 'km', tolPct: 3, hint: 'Read the Moon 1/d³ tidal factor F_moon and solve d = 384,400 · F_moon^(−1/3).' };
  }
  if (labId === 'isru') {
    const val = Number((1.6 + u * 5.6).toFixed(1));
    return { labId, label: 'Unknown Ore Ice Grade', value: val, unit: 'wt%', tolAbs: 0.4, hint: 'Enable Unknown Ice Grade, log water/fuel mass vs. regolith mined (t), and compute wt% = 100 · (m_water / m_regolith).' };
  }
  return null;
}

export function checkPracticalGuess(spec, guess) {
  if (!spec || !Number.isFinite(guess)) return null;
  const absErr = Math.abs(guess - spec.value);
  const pctErr = spec.value !== 0 ? (absErr / Math.abs(spec.value)) * 100 : absErr * 100;
  const pass = spec.tolAbs != null ? absErr <= spec.tolAbs : pctErr <= (spec.tolPct ?? 5);
  return { pass, guess, actual: spec.value, absErr, pctErr };
}

export function downloadTextFile(filename, content, mimeType = 'text/html;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildStudentReportHtml({
  lab,
  acad,
  note = {},
  track = 'hs',
  recorded = [],
  plotX = 0,
  plotY = 1,
  fitType = 'linear',
  xTransform = 'raw',
  yTransform = 'raw',
  missionProg = null,
  predResult = null,
  ccPick = null,
  ccFirstTry = null,
  protocolDone = 0,
  protocolTotal = 0,
  practicalResult = null,
  mode = 'guided',
  seed = '',
}) {
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const isoDate = new Date().toISOString();
  const trackLabel = track === 'college' ? 'AP / College' : 'High School';
  const cols = lab.notebookCols || [];
  const plotHtml = recorded.length >= 2 ? renderScatterPlot(cols, recorded, plotX, plotY, fitType, { xTransform, yTransform }) : '<p class="muted">Fewer than 2 trials recorded; no scatter plot generated.</p>';

  const postQuestions = acad?.postLab || [];
  const answers = Array.isArray(note.postAnswers) ? note.postAnswers : [];
  const stars = missionProg ? Object.values(missionProg.stars || {}).reduce((a, b) => a + b, 0) : 0;
  const maxStars = (lab.mission?.levels?.length || 0) * 2;
  const ccChosen = ccPick != null && Number.isFinite(ccPick) && acad?.conceptCheck ? acad.conceptCheck.options[ccPick] : null;
  const ccCorrect = acad?.conceptCheck ? ccPick === acad.conceptCheck.answerIdx : null;

  const payload = {
    schema: 'lsp-lab-submission-v1',
    exportedAt: isoDate,
    labId: lab.id,
    labTitle: lab.title,
    track,
    mode,
    seed: seed || null,
    student: note.student || '',
    course: note.course || '',
    hypothesis: note.hypothesis || '',
    conclusion: note.conclusion || '',
    postQuestions,
    postAnswers: answers,
    mission: lab.mission ? {
      stars,
      maxStars,
      phase: missionProg?.phase || 'brief',
      prediction: missionProg?.prediction || null,
    } : null,
    predResult: predResult || null,
    conceptCheck: acad?.conceptCheck ? {
      picked: ccPick,
      correct: ccCorrect,
      firstTry: ccFirstTry,
    } : null,
    protocol: { done: protocolDone, total: protocolTotal },
    practical: practicalResult || null,
    trialsCount: recorded.length,
    plot: { xCol: plotX, yCol: plotY, fitType, xTransform, yTransform },
    notebookCols: cols,
    recorded,
  };
  const payloadJson = JSON.stringify(payload);
  const envelope = JSON.stringify({ ...payload, checksum: fnv1aHex(payloadJson) }).replace(/<\//g, '<\\/');

  let missionHtml = '';
  if (lab.mission && missionProg) {
    const predOpt = lab.mission.predict?.options?.find((o) => o.id === missionProg.prediction);
    const stars = Object.values(missionProg.stars || {}).reduce((a, b) => a + b, 0);
    const maxStars = (lab.mission.levels?.length || 0) * 2;
    missionHtml = `
      <section class="card">
        <h2>Mission Progress</h2>
        <p><b>Driving Question:</b> ${esc(lab.mission.question)}</p>
        <p><b>Initial Prediction:</b> ${esc(predOpt?.label || 'Not recorded')}</p>
        <p><b>Stars Earned:</b> ${stars} / ${maxStars}</p>
      </section>`;
  }

  let ccHtml = '';
  if (acad?.conceptCheck) {
    const chosen = ccPick != null && Number.isFinite(ccPick) ? acad.conceptCheck.options[ccPick] : null;
    const isCorrect = ccPick === acad.conceptCheck.answerIdx;
    const firstTag = ccFirstTry === true ? ' · 1st try' : ccFirstTry === false ? ' · retried' : '';
    ccHtml = `
      <section class="card">
        <h2>Concept Check</h2>
        <p><b>Question:</b> ${esc(acad.conceptCheck.q)}</p>
        <p><b>Student Answer:</b> ${chosen ? `${esc(chosen)} (${isCorrect ? 'Correct' : 'Incorrect'}${firstTag})` : 'Not answered'}</p>
      </section>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(lab.title)} — Lab Report (${esc(note.student || 'Student')})</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px 20px; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', system-ui, sans-serif; color: #0f172a; background: #f8fafc; line-height: 1.5; }
    main { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 28px; }
    header { border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 20px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    h2 { margin: 0 0 10px; font-size: 14px; text-transform: uppercase; letter-spacing: .05em; color: #0369a1; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; font-size: 13px; color: #334155; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 14px; break-inside: avoid; }
    .formula { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; background: #f1f5f9; padding: 8px 10px; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
    th { font-family: inherit; font-size: 11px; text-transform: uppercase; color: #475569; background: #f8fafc; }
    .lb-plot-meta { display: flex; justify-content: space-between; font-size: 12.5px; font-family: ui-monospace, Menlo, monospace; margin: 10px 0 6px; }
    .lb-plot-svg { width: 100%; height: auto; border-radius: 8px; background: #070a12; display: block; }
    .ans { white-space: pre-wrap; background: #f8fafc; border-left: 3px solid #0284c7; padding: 8px 10px; border-radius: 4px; margin: 6px 0 12px; font-size: 13.5px; }
    .rubric { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 8px; margin-bottom: 16px; }
    .rubric-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px 10px; }
    .rubric-item small { display: block; font-size: 10.5px; text-transform: uppercase; letter-spacing: .04em; color: #64748b; }
    .rubric-item b { font-size: 14px; color: #0f172a; }
    .muted { color: #64748b; font-size: 13px; }
    @media print { body { background: #fff; padding: 0; } main { border: 0; padding: 0; } }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${esc(lab.title)}</h1>
      <div class="meta">
        <div><b>Student:</b> ${esc(note.student || '—')}</div>
        <div><b>Course / Period:</b> ${esc(note.course || '—')}</div>
        <div><b>Track:</b> ${esc(trackLabel)}${mode === 'practical' ? ' · Lab Practical' : ''}</div>
        <div><b>Date:</b> ${esc(dateStr)}</div>
      </div>
    </header>

    <section class="rubric" aria-label="Completion Summary">
      <div class="rubric-item"><small>Mission Stars</small><b>${lab.mission ? `${stars} / ${maxStars}` : '—'}</b></div>
      <div class="rubric-item"><small>Concept Check</small><b>${ccChosen ? (ccCorrect ? (ccFirstTry ? 'Correct (1st try)' : 'Correct (retried)') : 'Incorrect') : 'Not answered'}</b></div>
      <div class="rubric-item"><small>Trials Logged</small><b>${recorded.length}${protocolTotal ? ` (Protocol ${protocolDone}/${protocolTotal})` : ''}</b></div>
      <div class="rubric-item"><small>Written Responses</small><b>${[note.hypothesis, ...answers, note.conclusion].filter((x) => String(x || '').trim()).length} / ${2 + postQuestions.length}</b></div>
      ${practicalResult ? `<div class="rubric-item"><small>Practical Deduction</small><b>${practicalResult.pass ? 'PASS' : 'MISS'} (${practicalResult.guess} ${esc(practicalResult.unit)})</b></div>` : ''}
    </section>

    <section class="card">
      <h2>Experimental Design &amp; Hypothesis</h2>
      ${acad ? `<p><b>Research Question:</b> ${esc(acad.question)}</p>` : ''}
      <p class="formula">${esc(lab.formula)}</p>
      <p><b>Hypothesis:</b></p>
      <div class="ans">${esc(note.hypothesis || 'No hypothesis entered.')}</div>
      ${predResult ? `<p><b>Quantitative Prediction Test:</b> ${esc(predResult)}</p>` : ''}
    </section>

    ${missionHtml}

    <section class="card">
      <h2>Recorded Data (${recorded.length} ${recorded.length === 1 ? 'trial' : 'trials'})</h2>
      ${recorded.length ? `<table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${recorded.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted">No trials recorded.</p>'}
      <div style="margin-top:12px">${plotHtml}</div>
    </section>

    ${ccHtml}

    ${postQuestions.length ? `
    <section class="card">
      <h2>Post-Lab Analysis</h2>
      ${postQuestions.map((q, i) => `<p><b>${i + 1}. ${esc(q)}</b></p><div class="ans">${esc(answers[i] || 'No response entered.')}</div>`).join('')}
    </section>` : ''}

    <section class="card">
      <h2>Conclusion &amp; Error Analysis</h2>
      <div class="ans">${esc(note.conclusion || 'No conclusion entered.')}</div>
    </section>
  </main>
  <script type="application/json" id="lsp-submission">${envelope}</script>
</body>
</html>`;
}

export function parseStudentReportHtml(htmlText) {
  const m = String(htmlText || '').match(/<script[^>]*id=["']lsp-submission["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return { ok: false, error: 'Missing #lsp-submission data block (file may be from an older version or another page).' };
  try {
    const raw = m[1].replace(/<\\\//g, '</').trim();
    const parsed = JSON.parse(raw);
    if (parsed?.schema !== 'lsp-lab-submission-v1') return { ok: false, error: 'Unsupported submission schema.' };
    const { checksum, ...rest } = parsed;
    const expected = fnv1aHex(JSON.stringify(rest));
    return { ok: true, data: rest, checksumValid: checksum === expected };
  } catch (err) {
    return { ok: false, error: `Invalid submission JSON: ${err.message}` };
  }
}

export function buildLmsPromptText({ lab, acad, track = 'hs', shareUrl = '', practicalSpec = null }) {
  const trackLabel = track === 'college' ? 'AP / College' : 'High School';
  const protoLines = (acad?.protocol || []).map((p, i) => `   ${i + 1}. ${p.label}`).join('\n');
  const postLines = (acad?.postLab || []).map((q, i) => `   ${i + 1}. ${q}`).join('\n');
  return [
    `# ${lab.title} (${trackLabel}${practicalSpec ? ' · Lab Practical' : ''})`,
    '',
    `**Open Simulation:** ${shareUrl}`,
    '',
    `**Research Question:** ${acad?.question || lab.sub}`,
    `**Key Equation:** ${lab.formula}`,
    '',
    '## Instructions',
    '1. Enter your Name, Course/Period, and initial **Hypothesis** in the Pre-Lab box before changing controls.',
    '2. Complete the guided **Mission** (Brief → Predict → 3 Levels → Explain).',
    protoLines ? `3. Log controlled trials in your **Lab Notebook** (+ Log Trial) covering:\n${protoLines}` : '3. Log at least 4 controlled trials in your **Lab Notebook**.',
    '4. Open **2. Check** to complete the Quantitative Prediction Gate and Concept Check' + (practicalSpec ? `, then deduce **${practicalSpec.label}**` : '') + '.',
    '5. Open **3. Analyze** to plot X vs. Y, inspect the curve fit & R², and answer the **4. Report** Post-Lab questions and Conclusion.',
    '6. Click **Download .html Report** and upload the `.html` file here.',
    '',
    postLines ? `## Post-Lab Questions\n${postLines}` : '',
  ].filter(Boolean).join('\n');
}

export function buildPrintableWorksheetHtml({ lab, acad, track = 'hs' }) {
  const trackLabel = track === 'college' ? 'AP / College' : 'High School';
  const cols = lab.notebookCols || [];
  const post = acad?.postLab || [];
  const proto = acad?.protocol || [];
  const blankRows = Array.from({ length: 6 }, () => `<tr>${cols.map(() => '<td style="height:26px"></td>').join('')}</tr>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(lab.title)} — Student Worksheet (${esc(trackLabel)})</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Inter', sans-serif; color: #0f172a; margin: 24px; line-height: 1.45; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    .meta { display: flex; gap: 24px; font-size: 13px; margin-bottom: 14px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; }
    .box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; break-inside: avoid; }
    h2 { margin: 0 0 6px; font-size: 12.5px; text-transform: uppercase; letter-spacing: .04em; color: #0369a1; }
    .line { border-bottom: 1px solid #94a3b8; height: 22px; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 12px; }
    th, td { border: 1px solid #94a3b8; padding: 5px 6px; text-align: left; }
    th { background: #f1f5f9; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>${esc(lab.title)} — ${esc(trackLabel)} Lab Sheet</h1>
  <div class="meta"><span><b>Name:</b> ________________________</span><span><b>Period/Section:</b> ____________</span><span><b>Date:</b> ____________</span></div>
  <div class="box">
    <h2>1. Research Question &amp; Model</h2>
    <p style="margin:0 0 4px">${esc(acad?.question || lab.sub)}</p>
    <p style="margin:0;font-family:monospace;font-size:12px"><b>Equation:</b> ${esc(lab.formula)}</p>
    ${acad?.variables ? `<p style="margin:4px 0 0;font-size:12px"><b>Ind:</b> ${esc(acad.variables.ind)} · <b>Dep:</b> ${esc(acad.variables.dep)} · <b>Ctrl:</b> ${esc(acad.variables.ctrl)}</p>` : ''}
  </div>
  <div class="box">
    <h2>2. Hypothesis</h2>
    <div class="line"></div><div class="line"></div>
  </div>
  <div class="box">
    <h2>3. Data Collection${proto.length ? ' &amp; Protocol' : ''}</h2>
    ${proto.length ? `<ul style="margin:0 0 6px;padding-left:18px;font-size:12px">${proto.map((p) => `<li>☐ ${esc(p.label)}</li>`).join('')}</ul>` : ''}
    <table><thead><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${blankRows}</tbody></table>
  </div>
  <div class="box">
    <h2>4. Post-Lab Analysis</h2>
    ${post.map((q, i) => `<p style="margin:6px 0 2px;font-size:12.5px"><b>${i + 1}. ${esc(q)}</b></p><div class="line"></div><div class="line"></div>`).join('')}
  </div>
  <div class="box">
    <h2>5. Conclusion &amp; Error Analysis</h2>
    <div class="line"></div><div class="line"></div><div class="line"></div>
  </div>
</body>
</html>`;
}

export function buildGradebookCsv(submissions = []) {
  const header = ['Student', 'Course / Period', 'Lab', 'Track', 'Mode', 'Stars', 'Max Stars', 'Concept Check', 'Trials', 'Protocol', 'Practical', 'Written Count', 'Checksum OK', 'Rubric Score', 'Teacher Notes'];
  const rows = submissions.map((s) => {
    const d = s.data || {};
    const cc = d.conceptCheck ? (d.conceptCheck.correct ? (d.conceptCheck.firstTry ? 'Correct (1st)' : 'Correct (retry)') : 'Incorrect') : '—';
    const written = [d.hypothesis, ...(d.postAnswers || []), d.conclusion].filter((x) => String(x || '').trim()).length;
    const prac = d.practical ? `${d.practical.pass ? 'PASS' : 'MISS'} (${d.practical.guess} vs ${d.practical.actual})` : '—';
    return [
      d.student || 'Unnamed',
      d.course || '',
      d.labTitle || d.labId || '',
      d.track || '',
      d.mode || 'guided',
      d.mission?.stars ?? '',
      d.mission?.maxStars ?? '',
      cc,
      d.trialsCount ?? 0,
      d.protocol?.total ? `${d.protocol.done}/${d.protocol.total}` : '—',
      prac,
      written,
      s.checksumValid ? 'Yes' : 'Modified',
      s.rubricScore ?? '',
      s.teacherNotes ?? '',
    ];
  });
  return [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
}
