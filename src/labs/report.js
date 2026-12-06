// Classroom report export (.html), teacher passcode gate, and classroom deep-link helpers.
import { renderScatterPlot } from './academic.js';

export const DEFAULT_TEACHER_CODE = 'apollo';
const TEACHER_SESSION_KEY = 'lsp.labs.teacher.unlocked';
const TEACHER_CODE_KEY = 'lsp.labs.teacher.code';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function getTeacherCode() {
  try { return localStorage.getItem(TEACHER_CODE_KEY) || DEFAULT_TEACHER_CODE; } catch { return DEFAULT_TEACHER_CODE; }
}

export function setTeacherCode(next) {
  const clean = String(next || '').trim();
  if (!clean) return false;
  try { localStorage.setItem(TEACHER_CODE_KEY, clean); } catch {}
  return true;
}

export function isTeacherUnlocked() {
  try { return sessionStorage.getItem(TEACHER_SESSION_KEY) === '1'; } catch { return false; }
}

export function unlockTeacher(input) {
  const expected = getTeacherCode().trim().toLowerCase();
  const given = String(input ?? '').trim().toLowerCase();
  if (!given || given !== expected) return false;
  try { sessionStorage.setItem(TEACHER_SESSION_KEY, '1'); } catch {}
  return true;
}

export function lockTeacher() {
  try { sessionStorage.removeItem(TEACHER_SESSION_KEY); } catch {}
}

export function buildClassroomUrl(baseHref, { labId, track = 'hs', mode = 'guided' }) {
  const base = String(baseHref || '').split('#')[0];
  const params = [`lab=${encodeURIComponent(labId)}`, `track=${track === 'college' ? 'college' : 'hs'}`];
  if (mode === 'sandbox') params.push('mode=sandbox');
  return `${base}#${params.join('&')}`;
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
  missionProg = null,
  predResult = null,
  ccPick = null,
  ccFirstTry = null,
}) {
  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  const trackLabel = track === 'college' ? 'AP / College' : 'High School';
  const cols = lab.notebookCols || [];
  const plotHtml = recorded.length >= 2 ? renderScatterPlot(cols, recorded, plotX, plotY, fitType) : '<p class="muted">Fewer than 2 trials recorded; no scatter plot generated.</p>';

  const postQuestions = acad?.postLab || [];
  const answers = Array.isArray(note.postAnswers) ? note.postAnswers : [];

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
        <div><b>Track:</b> ${esc(trackLabel)}</div>
        <div><b>Date:</b> ${esc(dateStr)}</div>
      </div>
    </header>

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
</body>
</html>`;
}
