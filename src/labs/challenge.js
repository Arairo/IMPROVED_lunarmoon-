// Discovery Challenge runner for Lunar Science Labs.
//
// Controls stay unlocked from the moment a lab opens. Each lab offers:
//   - 3 progressive challenges designed around trial -> visual failure/surprise -> "OHH!"
//   - Live "What just happened?" diagnostics driven by the simulation state
//   - Free Play mode at any time with a single click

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

/** Saved discovery progress of one lab. */
export function missionProgress(labId) {
  const raw = load()[labId] || {};
  const solved = raw.solved && typeof raw.solved === 'object' ? { ...raw.solved } : {};
  const stars = raw.stars && typeof raw.stars === 'object' ? { ...raw.stars } : {};
  // Migrate older mission saves where stars implied solved levels.
  for (const k of Object.keys(stars)) {
    if (stars[k] > 0) solved[k] = true;
  }
  const mode = raw.mode === 'free' ? 'free' : raw.mode === 'summary' || raw.phase === 'debrief' ? 'summary' : 'challenge';
  const level = Number.isInteger(raw.level) ? raw.level : 0;
  return {
    mode,
    level,
    solved,
    best: raw.best && typeof raw.best === 'object' ? { ...raw.best } : {},
    stars,
    phase: raw.phase || (Object.keys(solved).length >= 3 ? 'debrief' : 'level'),
  };
}

function store(labId, prog) {
  const all = load();
  all[labId] = prog;
  save(all);
}

/** Stars earned in a lab (0-6): one per challenge solved, one more for the best possible score. */
export const missionStars = (labId) => Object.values(missionProgress(labId).stars).reduce((a, b) => a + b, 0);
export const missionDone = (labId) => {
  const p = missionProgress(labId);
  return p.mode === 'summary' || p.phase === 'debrief' || Object.keys(p.solved).length >= 3;
};

/** How a score compares with the target and the best possible value. */
export function rateScore(level, value) {
  const sc = level.score;
  if (!sc || !Number.isFinite(value)) return { stars: 1, best: false };
  const better = (a, b) => (sc.better === 'lower' ? a <= b : a >= b);
  return { stars: better(value, sc.bestPossible) ? 2 : 1, best: better(value, sc.bestPossible) };
}

/**
 * Mount the unified Discovery Challenge panel into `host`.
 * Controls remain unlocked at all times; `relaunch(setup)` loads a challenge or Free Play preset.
 */
export function mountDiscovery({ lab, host, relaunch, onProgress = null }) {
  const m = lab.mission;
  let prog = missionProgress(lab.id);
  let metrics = null;
  let hintOpen = false;
  let solvedNow = false;
  let lastDiagKey = '';

  if (prog.level < 0 || prog.level >= m.levels.length) prog.level = 0;

  // Seed lab.state with the active challenge (or freePlay) before first render.
  const initSetup = prog.mode === 'challenge'
    ? m.levels[prog.level]?.setup
    : (prog.mode === 'free' || prog.mode === 'summary') ? m.freePlay : null;
  if (initSetup) {
    lab.onChallengeSwitch?.(initSetup);
    Object.assign(lab.state, initSetup);
  } else {
    lab.onChallengeSwitch?.({});
  }

  const commit = () => {
    const allSolved = m.levels.every((_, idx) => prog.solved[String(idx)]);
    prog.phase = prog.mode === 'summary' || allSolved ? 'debrief' : 'level';
    store(lab.id, prog);
    onProgress?.(prog);
  };

  const level = () => m.levels[prog.level] || m.levels[0];

  function selectChallenge(i) {
    prog.mode = 'challenge';
    prog.level = i;
    hintOpen = false;
    solvedNow = false;
    commit();
    const setup = m.levels[i]?.setup;
    relaunch(setup ? { ...setup } : {}, { challengeIdx: i });
    render();
  }

  function enterFreePlay() {
    prog.mode = 'free';
    hintOpen = false;
    solvedNow = false;
    commit();
    relaunch(m.freePlay ? { ...m.freePlay } : {}, { challengeIdx: -1 });
    render();
  }

  function showSummary() {
    prog.mode = 'summary';
    commit();
    render();
  }

  function navHtml() {
    const totalStars = m.levels.reduce((sum, _, idx) => sum + (prog.stars[String(idx)] || 0), 0);
    const maxStars = m.levels.length * 2;
    return `
      <div class="lm-nav-row">
        <div class="lm-pills" role="tablist" aria-label="Lab challenges">
          ${m.levels.map((L, idx) => {
            const k = String(idx);
            const active = prog.mode === 'challenge' && prog.level === idx;
            const done = !!prog.solved[k];
            const st = prog.stars[k] || 0;
            return `<button type="button" role="tab" aria-selected="${active}" class="lm-pill ${active ? 'is-on' : ''} ${done ? 'is-done' : ''}" data-m-lvl="${idx}" title="${esc(L.title)}">
              ${done ? icon('check', 12) : `<span>${idx + 1}</span>`}
              <span class="lm-pill-lbl">Try ${idx + 1}</span>
              ${st === 2 ? '<i aria-label="Best score">★★</i>' : ''}
            </button>`;
          }).join('')}
          <button type="button" role="tab" aria-selected="${prog.mode === 'free'}" class="lm-pill ${prog.mode === 'free' ? 'is-on' : ''}" data-m="free-tab">Free Play</button>
        </div>
        <span class="lm-stars-pill" title="${totalStars} of ${maxStars} stars">${'★'.repeat(totalStars)}${'☆'.repeat(maxStars - totalStars)}</span>
      </div>`;
  }

  function render() {
    if (prog.mode === 'summary') {
      const stars = m.levels.reduce((sum, _, idx) => sum + (prog.stars[String(idx)] || 0), 0);
      const maxStars = m.levels.length * 2;
      host.innerHTML = `
        ${navHtml()}
        <div class="lm-card lm-debrief">
          <b>${icon('trophy', 15)} All ${m.levels.length} discoveries unlocked · ${'★'.repeat(stars)}${'☆'.repeat(maxStars - stars)}</b>
          <p class="lm-answer">${esc(m.debrief.answer)}</p>
          <ul class="lm-found">${m.levels.filter((x) => x.recap).map((x) => `<li>${esc(x.recap)}</li>`).join('')}</ul>
          <p class="lm-real"><b>In a real mission:</b> ${m.debrief.mission}</p>
          <div class="lm-acts">
            ${m.debrief.planner ? `<a class="lb-btn is-primary" href="${m.debrief.planner.href}">${esc(m.debrief.planner.label)} →</a>` : ''}
            <button type="button" class="lb-btn" data-m="free-tab">Free Play</button>
            <button type="button" class="lb-btn" data-m="replay">Start from Try 1</button>
          </div>
        </div>`;
      wire();
      return;
    }

    if (prog.mode === 'free') {
      host.innerHTML = `
        ${navHtml()}
        <div class="lm-card lm-free">
          <small>Free Play</small>
          <h4>Experiment openly</h4>
          <p>Change any variable below and compare against your previous try on the stage.</p>
          <div class="lm-diag" data-diag aria-live="polite" hidden></div>
        </div>`;
      wire();
      updateLive();
      return;
    }

    const L = level();
    const k = String(prog.level);
    const alreadyDone = !!prog.solved[k];
    lastDiagKey = '';
    host.innerHTML = `
      ${navHtml()}
      <div class="lm-card lm-level">
        <div class="lm-lvl-top">
          <small>Challenge ${prog.level + 1} of ${m.levels.length}</small>
          ${alreadyDone ? `<span class="lm-badge-done">${icon('check', 12)} Solved ${'★'.repeat(prog.stars[k] || 1)}</span>` : ''}
        </div>
        <h4>${esc(L.title)}</h4>
        <p>${esc(L.goal)}</p>
        <div class="lm-live" data-live aria-live="polite"></div>
        <div class="lm-diag" data-diag aria-live="polite" hidden></div>
        <div class="lm-hint-row">
          <button type="button" class="lm-linkbtn" data-m="hint">${hintOpen ? 'Hide hint' : 'Need a nudge?'}</button>
          ${alreadyDone && prog.level + 1 < m.levels.length ? '<button type="button" class="lm-linkbtn" data-m="next">Next challenge →</button>' : ''}
        </div>
        <p class="lm-hint" data-hint ${hintOpen ? '' : 'hidden'}>${esc(L.hint || '')}</p>
      </div>`;
    wire();
    updateLive();
  }

  function updateLive() {
    if (!metrics) return;
    const diagBox = host.querySelector('[data-diag]');
    if (prog.mode === 'free') {
      const diag = m.diagnose?.(metrics, lab.state, -1);
      if (diagBox) {
        if (diag?.text) {
          diagBox.hidden = false;
          diagBox.className = `lm-diag is-${diag.tone || 'info'}`;
          diagBox.innerHTML = `${diag.title ? `<b>${esc(diag.title)}</b>` : ''}<span>${esc(diag.text)}</span>`;
        } else {
          diagBox.hidden = true;
        }
      }
      return;
    }
    if (prog.mode !== 'challenge') return;

    const L = level();
    const liveBox = host.querySelector('[data-live]');
    const pass = !!L.check(metrics, lab.state);
    const pr = L.progress?.(metrics, lab.state);
    const sv = L.score ? L.score.value(metrics, lab.state) : NaN;
    const k = String(prog.level);

    let changedProg = false;
    if (pass) {
      const r = rateScore(L, sv);
      if (!prog.solved[k]) {
        prog.solved[k] = true;
        changedProg = true;
      }
      if ((prog.stars[k] || 0) < r.stars) {
        prog.stars[k] = r.stars;
        changedProg = true;
      }
      if (Number.isFinite(sv)) {
        const prev = prog.best[k];
        if (prev == null || (L.score.better === 'lower' ? sv < prev : sv > prev)) {
          prog.best[k] = sv;
          changedProg = true;
        }
      }
      if (changedProg) {
        commit();
        // Refresh nav pill check/stars without blowing away the active challenge body.
        const pill = host.querySelector(`[data-m-lvl="${prog.level}"]`);
        if (pill) {
          pill.classList.add('is-done');
          const st = prog.stars[k] || 1;
          pill.innerHTML = `${icon('check', 12)}<span class="lm-pill-lbl">Try ${prog.level + 1}</span>${st === 2 ? '<i aria-label="Best score">★★</i>' : ''}`;
        }
        const tot = m.levels.reduce((s, _, idx) => s + (prog.stars[String(idx)] || 0), 0);
        const starPill = host.querySelector('.lm-stars-pill');
        if (starPill) starPill.textContent = '★'.repeat(tot) + '☆'.repeat(m.levels.length * 2 - tot);
      }
      solvedNow = true;
    }

    if (liveBox) {
      let bar = '';
      if (pr) {
        const f = pr.target > 0 ? Math.max(0, Math.min(1, pr.value / pr.target)) : (pass ? 1 : 0);
        bar = `<div class="lm-bar ${pass ? 'is-ok' : ''}"><span style="width:${(f * 100).toFixed(0)}%"></span></div><small>${esc(pr.label)}</small>`;
      }
      const scoreTxt = L.score && Number.isFinite(sv)
        ? `<small class="lm-score">${esc(L.score.label)}: <b>${L.score.format ? L.score.format(sv) : sv}</b>${prog.best[k] != null ? ` · best ${L.score.format ? L.score.format(prog.best[k]) : prog.best[k]}` : ''}</small>`
        : '';
      liveBox.innerHTML = `${bar}${scoreTxt}`;
    }

    if (diagBox) {
      const diag = L.diagnose?.(metrics, lab.state) || m.diagnose?.(metrics, lab.state, prog.level);
      if (pass) {
        const r = rateScore(L, sv);
        const nextKey = `ok:${prog.level}:${r.stars}:${prog.level + 1 < m.levels.length}`;
        if (nextKey !== lastDiagKey) {
          lastDiagKey = nextKey;
          const nextBtn = prog.level + 1 < m.levels.length
            ? `<button type="button" class="lb-btn is-primary lm-next-btn" data-m="next">Next: Challenge ${prog.level + 2} →</button>`
            : `<button type="button" class="lb-btn is-primary lm-next-btn" data-m="summary">See Key Takeaways →</button>`;
          const starMsg = r.best ? 'Best possible! ★★' : L.score ? 'Solved ★ — can you optimize it for ★★?' : 'Solved ★';
          diagBox.hidden = false;
          diagBox.className = 'lm-diag is-ok';
          diagBox.innerHTML = `
            <b>${icon('check', 14)} ${esc(starMsg)}</b>
            <span>${esc(L.recap || diag?.text || '')}</span>
            ${nextBtn}`;
          diagBox.querySelector('[data-m="next"]')?.addEventListener('click', () => selectChallenge(prog.level + 1));
          diagBox.querySelector('[data-m="summary"]')?.addEventListener('click', showSummary);
        }
      } else if (diag?.text) {
        const dKey = `d:${diag.tone || 'info'}:${diag.title || ''}:${diag.text}`;
        if (dKey !== lastDiagKey) {
          lastDiagKey = dKey;
          diagBox.hidden = false;
          diagBox.className = `lm-diag is-${diag.tone || 'info'}`;
          diagBox.innerHTML = `${diag.title ? `<b>${esc(diag.title)}</b>` : ''}<span>${esc(diag.text)}</span>`;
        }
      } else if (lastDiagKey !== 'none') {
        lastDiagKey = 'none';
        diagBox.hidden = true;
      }
    }
  }

  function wire() {
    host.querySelectorAll('[data-m-lvl]').forEach((b) => b.addEventListener('click', () => selectChallenge(Number(b.dataset.mLvl))));
    host.querySelector('[data-m="free-tab"]')?.addEventListener('click', enterFreePlay);
    host.querySelector('[data-m="hint"]')?.addEventListener('click', () => {
      hintOpen = !hintOpen;
      const h = host.querySelector('[data-hint]');
      const btn = host.querySelector('[data-m="hint"]');
      if (h) h.hidden = !hintOpen;
      if (btn) btn.textContent = hintOpen ? 'Hide hint' : 'Need a nudge?';
    });
    host.querySelector('[data-m="next"]')?.addEventListener('click', () => selectChallenge(prog.level + 1));
    host.querySelector('[data-m="replay"]')?.addEventListener('click', () => selectChallenge(0));
  }

  render();
  return {
    setMetrics(x) {
      metrics = x;
      updateLive();
    },
    get mode() { return prog.mode; },
    get levelIdx() { return prog.level; },
    get solvedNow() { return solvedNow; },
    resetChallenge() {
      if (prog.mode === 'challenge') selectChallenge(prog.level);
      else enterFreePlay();
    },
  };
}
