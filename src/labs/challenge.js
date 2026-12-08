// Challenge engine for the Classroom Labs.
//
// Every converted lab follows the same path, built on predict-observe-explain and
// "challenge first, explanation after":
//   1. Mission brief  - one driving question tied to a real mission.
//   2. Predict        - a quick guess before the controls unlock (saved).
//   3. Three levels   - each a goal with a target (never "set X to Y"); controls are
//                       revealed level by level; checked live; optional score with a
//                       best-possible value for a second star.
//   4. Explain        - after each level, pick why it worked (feedback on every choice).
//   5. Debrief        - the answer, the prediction beside it, the real mission, the planner.
//
// A lab opts in by adding `mission` (the content) and `state` (its live state object) to
// its definition, tagging its control blocks with data-ctl="<key>", and calling
// ctx.setMetrics({...}) from its update(). Examples: src/labs/missions.js, extraMissions.js.

import { icon } from '../experience/icons.js';

const KEY = 'lsp.labs.missions';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
const save = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function clearMissionProgress(labId) {
  const all = load();
  if (labId) delete all[labId];
  else Object.keys(all).forEach((k) => delete all[k]);
  save(all);
}

/** Saved progress of one lab: { phase, level, prediction, explained: {}, best: {}, stars: {} }. */
export function missionProgress(labId) {
  const p = load()[labId] || {};
  return { phase: 'brief', level: 0, prediction: null, explained: {}, best: {}, stars: {}, ...p };
}
function store(labId, prog) { const all = load(); all[labId] = prog; save(all); }

/** Stars earned in a lab (0-6): one per level passed, one more for the best possible score. */
export const missionStars = (labId) => Object.values(missionProgress(labId).stars).reduce((a, b) => a + b, 0);
export const missionDone = (labId) => missionProgress(labId).phase === 'debrief';

/** Which control keys are visible at a level (cumulative over the levels so far). */
export function revealedAt(mission, level) {
  const keys = new Set(mission.alwaysShow || []);
  for (let i = 0; i <= level && i < mission.levels.length; i++) (mission.levels[i].reveal || []).forEach((k) => keys.add(k));
  return keys;
}

/** How a score compares with the target and the best possible value. */
export function rateScore(level, value) {
  const sc = level.score;
  if (!sc || !Number.isFinite(value)) return { stars: 1, best: false };
  const better = (a, b) => (sc.better === 'lower' ? a <= b : a >= b);
  return { stars: better(value, sc.bestPossible) ? 2 : 1, best: better(value, sc.bestPossible) };
}

/**
 * Mount the mission panel. `host` is an empty element in the lab's side column; `ctrlEl`
 * holds the lab's controls (blocks tagged data-ctl). `relaunch(partialState)` re-opens the
 * lab with some state preset (used at the start of a level). Returns { setMetrics, destroy }.
 */
export function mountMission({ lab, host, ctrlEl, stageEl = null, relaunch, sandboxMode = false, practicalMode = false, noHints = false, onProgress = null }) {
  const m = lab.mission;
  let prog = missionProgress(lab.id);
  let metrics = null;
  let passedNow = false;
  let sandbox = !!sandboxMode;
  const practical = !!practicalMode;

  const commit = () => { store(lab.id, prog); onProgress?.(prog); };
  const level = () => m.levels[prog.level];

  function gateControls() {
    const open = sandbox || practical || (prog.phase !== 'brief' && prog.phase !== 'predict');
    const shown = sandbox || practical || prog.phase === 'debrief' ? null : revealedAt(m, prog.level);
    ctrlEl.classList.toggle('lb-locked', !open);
    // Controls (and any read-out that would give the answer away) tagged data-ctl are
    // shown only once their level reveals them; everything shows in the debrief or sandbox.
    [ctrlEl, stageEl].filter(Boolean).forEach((root) => root.querySelectorAll('[data-ctl]').forEach((el) => {
      el.hidden = shown ? !shown.has(el.dataset.ctl) : false;
    }));
  }

  function startLevel(i) {
    prog.level = i; prog.phase = 'level'; commit();
    passedNow = false;
    const setup = m.levels[i].setup;
    if (setup) relaunch({ ...setup });
    render();
  }

  function render() {
    gateControls();
    if (practical) {
      host.innerHTML = `<div class="lm-sandbox-note">Lab Practical Mode — All instruments unlocked · Hints disabled</div>
        <div class="lm-card"><small>Lab Practical</small><h3 class="lm-q">${esc(m.question)}</h3><p class="lm-note">Design controlled trials with <b>+ Log Trial</b>, analyze your curve fit in <b>3. Analyze</b>, and submit your unknown parameter in <b>2. Check</b>.</p></div>`;
      return;
    }
    const L = level();
    const head = `<div class="lm-head"><span class="lm-kicker">${icon('rocket', 13)} Mission</span><span class="lm-step">${progressDots()}</span></div>`;
    const sandboxBanner = sandbox ? '<div class="lm-sandbox-note">Sandbox / Demo Mode — all controls unlocked</div>' : '';
    if (prog.phase === 'brief') {
      host.innerHTML = `${sandboxBanner}${head}<h3 class="lm-q">${esc(m.question)}</h3><p class="lm-ctx">${esc(m.context)}</p>
        <button type="button" class="lb-btn is-primary lm-go" data-m="to-predict">Start the mission →</button>`;
    } else if (prog.phase === 'predict') {
      host.innerHTML = `${sandboxBanner}${head}<h3 class="lm-q">${esc(m.question)}</h3>
        <div class="lm-card"><b>${icon('sparkles', 14)} First, predict</b><p>${esc(m.predict.prompt)}</p>
        <div class="lm-opts">${m.predict.options.map((o) => `<button type="button" class="lm-opt" data-pred="${o.id}">${esc(o.label)}</button>`).join('')}</div>
        <p class="lm-note">There's no penalty for a wrong guess. It's saved so you can compare at the end.</p></div>`;
    } else if (prog.phase === 'level' || prog.phase === 'explain') {
      const prior = [...Array(prog.level)].map((_, k) => m.levels[k]).filter((x) => x.recap).map((x) => `<li>${esc(x.recap)}</li>`).join('');
      host.innerHTML = `${sandboxBanner}${head}
        <div class="lm-card lm-level"><small>Level ${prog.level + 1} of ${m.levels.length}</small><h4>${esc(L.title)}</h4><p>${esc(L.goal)}</p>
          <div class="lm-live" data-live aria-live="polite"></div>
          ${prog.phase === 'level' && !noHints ? `<div class="lm-hint-row"><button type="button" class="lm-linkbtn" data-m="hint">Stuck? A hint</button></div><p class="lm-hint" data-hint hidden>${esc(L.hint || '')}</p>` : ''}
        </div>
        ${prog.phase === 'explain' ? explainHtml(L) : ''}
        ${prior ? `<details class="lm-recap"><summary>What you found so far</summary><ul>${prior}</ul></details>` : ''}`;
      updateLive();
    } else {
      const pred = m.predict.options.find((o) => o.id === prog.prediction);
      const right = m.predict.options.find((o) => o.id === m.predict.answer);
      const stars = missionStars(lab.id);
      host.innerHTML = `${sandboxBanner}${head}
        <div class="lm-card lm-debrief"><b>${icon('trophy', 15)} Mission complete · ${'★'.repeat(stars)}${'☆'.repeat(2 * m.levels.length - stars)}</b>
          <h3 class="lm-q">${esc(m.question)}</h3>
          <p class="lm-answer">${esc(m.debrief.answer)}</p>
          ${right ? `<p class="lm-pred ${pred?.id === right.id ? 'is-right' : ''}">You predicted <b>${esc(pred?.label || '—')}</b>. ${pred?.id === right.id ? 'Spot on!' : `The answer: <b>${esc(right.label)}</b>.`} ${esc(m.predict.why || '')}</p>` : ''}
          <ul class="lm-found">${m.levels.filter((x) => x.recap).map((x) => `<li>${esc(x.recap)}</li>`).join('')}</ul>
          <p class="lm-real"><b>On a real mission:</b> ${m.debrief.mission}</p>
          <div class="lm-acts">${m.debrief.planner ? `<a class="lb-btn is-primary" href="${m.debrief.planner.href}">${esc(m.debrief.planner.label)} →</a>` : ''}
            <button type="button" class="lb-btn" data-m="replay">Play again</button><button type="button" class="lb-btn" data-m="free">Free play</button></div>
        </div>`;
    }
    wire();
  }

  function progressDots() {
    const n = m.levels.length;
    const at = prog.phase === 'brief' ? -2 : prog.phase === 'predict' ? -1 : prog.phase === 'debrief' ? n : prog.level;
    const dot = (k, label) => `<i class="${k < at ? 'is-done' : k === at ? 'is-on' : ''}" title="${label}"></i>`;
    return `${dot(-1, 'Predict')}${m.levels.map((x, k) => dot(k, `Level ${k + 1}`)).join('')}${dot(n, 'Debrief')}`;
  }

  function explainHtml(L) {
    const ex = L.explain;
    const pick = prog.explained[prog.level];
    const chosen = ex.options[pick];
    return `<div class="lm-card lm-explain"><b>${icon('help', 14)} Why did that work?</b><p>${esc(ex.prompt)}</p>
      <div class="lm-opts lm-col">${ex.options.map((o, k) => `<button type="button" class="lm-opt ${pick === k ? (o.correct ? 'is-right' : 'is-wrong') : ''}" data-ex="${k}">${esc(o.text)}</button>`).join('')}</div>
      ${chosen ? `<p class="lm-fb ${chosen.correct ? 'is-right' : 'is-wrong'}" aria-live="polite">${chosen.correct ? '✓' : '✗'} ${esc(chosen.feedback)}</p>` : ''}
      ${chosen?.correct ? `<button type="button" class="lb-btn is-primary lm-go" data-m="next">${prog.level + 1 < m.levels.length ? `Next: Level ${prog.level + 2} →` : 'See the answer →'}</button>` : ''}</div>`;
  }

  function updateLive() {
    const box = host.querySelector('[data-live]');
    if (!box || !metrics) return;
    const L = level();
    const pr = L.progress?.(metrics);
    const pass = !!L.check(metrics);
    const sv = L.score ? L.score.value(metrics) : NaN;
    const rate = pass ? rateScore(L, sv) : null;
    const bestKey = String(prog.level);
    let bar = '';
    if (pr) {
      const f = Math.max(0, Math.min(1, pr.value / pr.target));
      bar = `<div class="lm-bar ${pass ? 'is-ok' : ''}"><span style="width:${(f * 100).toFixed(0)}%"></span></div><small>${esc(pr.label)}</small>`;
    }
    const scoreTxt = L.score && Number.isFinite(sv) ? `<small class="lm-score">${esc(L.score.label)}: <b>${L.score.format ? L.score.format(sv) : sv}</b>${prog.best[bestKey] != null ? ` · your best ${L.score.format ? L.score.format(prog.best[bestKey]) : prog.best[bestKey]}` : ''}</small>` : '';
    box.innerHTML = `${bar}${scoreTxt}${pass ? `<div class="lm-pass">${icon('check', 14)} Goal reached${rate?.best ? ' with the best possible score ★★' : L.score ? ' ★ · can you do better?' : ' ★'}</div>` : ''}
      ${pass && prog.phase === 'level' ? '<button type="button" class="lb-btn is-ok lm-go" data-m="lock">Lock it in →</button>' : ''}`;
    box.querySelector('[data-m="lock"]')?.addEventListener('click', lockIn);
    passedNow = pass;
  }

  function lockIn() {
    if (!passedNow) return;
    const L = level();
    const sv = L.score ? L.score.value(metrics) : NaN;
    const r = rateScore(L, sv);
    const k = String(prog.level);
    if (Number.isFinite(sv)) {
      const prev = prog.best[k];
      if (prev == null || (L.score.better === 'lower' ? sv < prev : sv > prev)) prog.best[k] = sv;
    }
    prog.stars[k] = Math.max(prog.stars[k] || 0, r.stars);
    prog.phase = 'explain';
    commit();
    render();
  }

  function wire() {
    host.querySelector('[data-m="to-predict"]')?.addEventListener('click', () => { prog.phase = 'predict'; commit(); render(); });
    host.querySelectorAll('[data-pred]').forEach((b) => b.addEventListener('click', () => { prog.prediction = b.dataset.pred; commit(); startLevel(0); }));
    host.querySelector('[data-m="hint"]')?.addEventListener('click', () => { const h = host.querySelector('[data-hint]'); if (h) h.hidden = false; });
    host.querySelectorAll('[data-ex]').forEach((b) => b.addEventListener('click', () => { prog.explained[prog.level] = Number(b.dataset.ex); commit(); render(); }));
    host.querySelector('[data-m="next"]')?.addEventListener('click', () => {
      if (prog.level + 1 < m.levels.length) startLevel(prog.level + 1);
      else { prog.phase = 'debrief'; commit(); relaunch(m.freePlay ? { ...m.freePlay } : {}); render(); }
    });
    // Play again from the brief; best scores and stars are kept.
    host.querySelector('[data-m="replay"]')?.addEventListener('click', () => { prog = { ...missionProgress('__none__'), best: prog.best, stars: prog.stars }; commit(); render(); });
    // Free play: every control is already unlocked in the debrief; just bring them into view.
    host.querySelector('[data-m="free"]')?.addEventListener('click', () => ctrlEl.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }

  render();
  return {
    setMetrics(x) { metrics = x; if (prog.phase === 'level' || prog.phase === 'explain') updateLive(); },
    setSandbox(flag) { sandbox = !!flag; render(); },
    refreshGates: gateControls,
    get phase() { return prog.phase; },
  };
}
