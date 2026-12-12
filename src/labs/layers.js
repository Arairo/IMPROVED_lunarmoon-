// 4-Layer Interactive Learning System renderers:
//   Layer 1: Labs Hub (categorized shelves, View all, compact card anatomy)
//   Layer 2: Universal 3D Viewport Chrome, Live Data Logger & Plot, Below-the-Fold Metadata
//   Layer 3: Easy Read Companion (9-part template + sticky 1-of-9 progress bar)
//   Layer 4: Full Practical Guide (Quick Answers, Theory, Worked Tables, Viva Q&A)

import { icon } from '../experience/icons.js';
import { LAB_CONTENT } from './labContent.js';
import { LAB_ACADEMIC, LAB_TEACHER_META, renderScatterPlot } from './academic.js';
import { missionStars, missionDone } from './challenge.js';
import { getSoundLevel, setSoundLevel, playLabSound } from './soundKit.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const SHELVES = [
  { id: 'energy', title: 'Energy & Thermal', desc: 'Solar geometry, radiative balance, and lunar-night power storage.' },
  { id: 'optics', title: 'Optics & Geology', desc: 'LOLA polar horizons, eclipses, and hypervelocity impact cratering.' },
  { id: 'orbital', title: 'Orbital & Gravity', desc: 'Tsiolkovsky trajectories, vacuum kinematics, RF links, and tidal forces.' },
  { id: 'surface', title: 'Surface & ISRU', desc: 'Rover slope traction and polar water-ice propellant extraction.' },
];

// =============================================================================
// LAYER 1: THE LABS HUB
// =============================================================================
export function renderHub({ container, labs, levelFilter, activeShelf, onLevelChange, onShelfChange, onOpenLab, onResetProgress }) {
  const isCollege = (lvl) => /college/i.test(String(lvl || ''));
  const filtered = labs.filter((l) => {
    const okLvl = levelFilter === 'all' || (levelFilter === 'college' ? isCollege(l.level) : !isCollege(l.level));
    const okCat = activeShelf === 'all' || l.category === activeShelf;
    return okLvl && okCat;
  });

  const shelvesToShow = activeShelf === 'all'
    ? SHELVES.filter((sh) => filtered.some((l) => l.category === sh.id))
    : SHELVES.filter((sh) => sh.id === activeShelf);

  const renderCard = (l) => {
    const c = LAB_CONTENT[l.id] || {};
    const stars = missionStars(l.id);
    const maxStars = l.mission ? 2 * l.mission.levels.length : 0;
    const lvlCls = isCollege(l.level) ? 'is-college' : 'is-hs';
    return `
      <article class="lb-card" data-lab-card="${l.id}">
        <button type="button" class="lb-card-launch" data-lab="${l.id}">
          <div class="lb-card-thumb">
            ${l.thumb}
            <span class="lb-card-lvl ${lvlCls}">${esc(l.level)}</span>
          </div>
          <div class="lb-card-body">
            <small>${esc(l.kicker)}</small>
            <h3>${esc(l.title)}</h3>
            <p class="lb-card-tags">${esc(c.conceptTags || l.sub)}</p>
          </div>
        </button>
        <div class="lb-card-foot">
          <span class="lb-card-meta">${esc(l.time)}${maxStars ? ` · <span class="lb-stars" aria-label="${stars} of ${maxStars} stars">${'★'.repeat(stars)}${'☆'.repeat(maxStars - stars)}</span>` : ''}</span>
          <div class="lb-card-links">
            <button type="button" class="lb-card-mini" data-go-read="${l.id}">Easy Read</button>
            <button type="button" class="lb-card-go" data-lab="${l.id}">${l.mission && missionDone(l.id) ? 'Explore →' : 'Open →'}</button>
          </div>
        </div>
      </article>`;
  };

  container.innerHTML = `
    <div class="lb-hero">
      <div>
        <h2>Your textbook lunar experiments on a bench you can turn and look inside.</h2>
        <p class="lb-hero-sub">Pick any lab to start — no login required.</p>
      </div>
      <div class="lb-cat-controls">
        <div class="lb-lvl-filters" role="group" aria-label="Filter by difficulty level">
          <button type="button" data-lf="all" class="${levelFilter === 'all' ? 'is-on' : ''}">All (${labs.length})</button>
          <button type="button" data-lf="hs" class="${levelFilter === 'hs' ? 'is-on' : ''}">High School</button>
          <button type="button" data-lf="college" class="${levelFilter === 'college' ? 'is-on' : ''}">Intro College</button>
        </div>
      </div>
    </div>
    <div class="lb-shelves">
      ${shelvesToShow.map((sh) => {
        const items = filtered.filter((l) => l.category === sh.id);
        if (!items.length) return '';
        return `
          <section class="lb-shelf">
            <div class="lb-shelf-head">
              <div>
                <h3>${esc(sh.title)}</h3>
                <p>${esc(sh.desc)}</p>
              </div>
            </div>
            <div class="lb-grid">${items.map(renderCard).join('')}</div>
          </section>`;
      }).join('')}
    </div>
    <div class="lb-hub-foot">
      <button type="button" class="lb-card-mini" data-clear-all>Reset saved stars</button>
    </div>`;

  container.querySelectorAll('[data-lf]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onLevelChange(b.dataset.lf); }));
  container.querySelectorAll('[data-shelf]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onShelfChange(b.dataset.shelf); }));
  container.querySelectorAll('[data-lab]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onOpenLab(b.dataset.lab, 'lab'); }));
  container.querySelectorAll('[data-go-read]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onOpenLab(b.dataset.goRead, 'read'); }));
  container.querySelectorAll('[data-go-guide]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onOpenLab(b.dataset.goGuide, 'guide'); }));
  container.querySelector('[data-clear-all]')?.addEventListener('click', () => { playLabSound('click'); onResetProgress(); });
}

// =============================================================================
// LAYER 2: UNIVERSAL VIEWPORT CHROME & TELEMETRY
// =============================================================================
export function mountViewportChrome({ stageCard, lab }) {
  const stageHost = stageCard.querySelector('[data-stage]');
  const vpControls = document.createElement('div');
  vpControls.className = 'lb-vp-bar';
  vpControls.hidden = true;
  vpControls.innerHTML = `
    <span class="lb-fig-hint">Drag 3D scene to turn · scroll to zoom</span>
    <div class="lb-vp-grp" role="group" aria-label="3D view controls">
      <button type="button" data-vp-turn aria-pressed="false">Auto-turn</button>
      <button type="button" data-toggle="seethrough" aria-pressed="false">X-ray</button>
      <button type="button" data-toggle="view2d" aria-pressed="false" hidden>2D Schematic</button>
      <button type="button" data-zoom="reset">Reset view</button>
    </div>`;

  stageHost.after(vpControls);

  let zoom = 1;
  const view2dBtn = vpControls.querySelector('[data-toggle="view2d"]');
  const turnBtn = vpControls.querySelector('[data-vp-turn]');
  const xrayBtn = vpControls.querySelector('[data-toggle="seethrough"]');
  let lastTarget = null;
  const syncVisibility = () => {
    const curTarget = stageHost.__vpTarget || null;
    vpControls.hidden = !curTarget;
    if (curTarget !== lastTarget) {
      lastTarget = curTarget;
      zoom = 1;
      for (const b of [view2dBtn, turnBtn, xrayBtn]) {
        b?.setAttribute('aria-pressed', 'false');
        b?.classList.remove('is-on');
      }
    }
    if (view2dBtn) {
      const hasAlt2d = !!stageHost.querySelector('.lb-2d-alt');
      view2dBtn.hidden = !hasAlt2d;
    }
  };
  setTimeout(syncVisibility, 0);

  stageHost.addEventListener('wheel', (e) => {
    const h3d = stageHost.querySelector('[data-3d-host]');
    if (!stageHost.__vpTarget || (h3d && h3d.hidden) || !e.target.closest('.lb-canvas-box')) return;
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      zoom = Math.max(0.6, Math.min(2.0, zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
      stageHost.__vpTarget?.setZoom?.(zoom);
    }
  }, { passive: false });

  vpControls.querySelector('[data-vp-turn]').addEventListener('click', (e) => {
    playLabSound('click');
    const btn = e.currentTarget;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-on', on);
    stageHost.__vpTarget?.setView?.(on ? 'turntable' : 'front');
  });

  vpControls.querySelector('[data-toggle="seethrough"]').addEventListener('click', (e) => {
    playLabSound('click');
    const btn = e.currentTarget;
    const next = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(next));
    btn.classList.toggle('is-on', next);
    stageHost.__vpTarget?.setSeeThrough?.(next);
  });

  view2dBtn?.addEventListener('click', (e) => {
    playLabSound('click');
    const btn = e.currentTarget;
    const show2d = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(show2d));
    btn.classList.toggle('is-on', show2d);
    const h3d = stageHost.querySelector('[data-3d-host]');
    const alt2d = stageHost.querySelector('.lb-2d-alt');
    if (h3d) h3d.hidden = show2d;
    if (alt2d) alt2d.hidden = !show2d;
  });

  vpControls.querySelector('[data-zoom="reset"]').addEventListener('click', () => {
    playLabSound('tick');
    zoom = 1;
    const turnBtn = vpControls.querySelector('[data-vp-turn]');
    turnBtn?.setAttribute('aria-pressed', 'false');
    turnBtn?.classList.remove('is-on');
    stageHost.__vpTarget?.setZoom?.(1);
    stageHost.__vpTarget?.setView?.('front');
  });

  return {
    updateTelemetry() { syncVisibility(); },
    cleanup() {
      stageHost.__vpTarget?.dispose?.();
      stageHost.__vpTarget = null;
    },
  };
}

// =============================================================================
// LAYER 2C: AUTO-POPULATING OBSERVATION TABLE, PROTOCOL TRACKER & LIVE PLOT
// =============================================================================
export function mountDataLogger({ host, lab }) {
  const acad = LAB_ACADEMIC[lab.id] || {};
  const cols = lab.notebookCols || ['Trial', 'Reading 1', 'Reading 2', 'Result'];
  const rows = [];

  host.innerHTML = `
    <div class="lb-logger">
      <div class="lb-logger-head">
        <div>
          <h4>Observation Table &amp; Live Plot</h4>
          <p>Record readings directly from the bench to populate your observation table, check protocol rules, and plot relationships.</p>
        </div>
        <div class="lb-logger-acts">
          <button type="button" class="lb-btn is-primary" data-log-add>+ Record Reading</button>
          <button type="button" class="lb-btn" data-log-clear>Clear</button>
        </div>
      </div>
      <div class="lb-protocol" data-protocol></div>
      <div class="lb-logger-grid">
        <div class="lb-table-wrap">
          <table class="lb-obs-table">
            <thead><tr><th>#</th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody data-obs-body><tr><td colspan="${cols.length + 1}" class="lb-obs-empty">Adjust controls on the bench and click <b>+ Record Reading</b> to log your first trial.</td></tr></tbody>
          </table>
        </div>
        <div class="lb-plot-box" data-plot-box>
          <div class="lb-plot-empty">Log ≥ 2 readings to generate the live graph and regression fit.</div>
        </div>
      </div>
    </div>`;

  const bodyEl = host.querySelector('[data-obs-body]');
  const protoEl = host.querySelector('[data-protocol]');
  const plotEl = host.querySelector('[data-plot-box]');
  const plotCols = lab.defaultPlot || [0, cols.length - 1];

  const renderProtocol = () => {
    const checks = acad.protocol || [];
    if (!checks.length) { protoEl.hidden = true; return; }
    const doneCount = checks.filter((p) => { try { return p.check(rows); } catch { return false; } }).length;
    protoEl.innerHTML = `
      <div class="lb-proto-top"><b>Standards &amp; Protocol Tracker</b><span>${doneCount} / ${checks.length} complete</span></div>
      <div class="lb-proto-list">
        ${checks.map((p) => {
          let ok = false;
          try { ok = p.check(rows); } catch {}
          return `<span class="lb-proto-item ${ok ? 'is-ok' : ''}">${ok ? '✓' : '○'} ${esc(p.label)}</span>`;
        }).join('')}
      </div>`;
  };

  const renderTableAndPlot = () => {
    if (!rows.length) {
      bodyEl.innerHTML = `<tr><td colspan="${cols.length + 1}" class="lb-obs-empty">Adjust controls on the bench and click <b>+ Record Reading</b> to log your first trial.</td></tr>`;
      plotEl.innerHTML = `<div class="lb-plot-empty">Log ≥ 2 readings to generate the live graph and regression fit.</div>`;
    } else {
      bodyEl.innerHTML = rows.map((r, idx) => `<tr><td>${idx + 1}</td>${r.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('');
      if (rows.length >= 2) {
        const numericCols = cols.map((_, ci) => ci).filter((ci) => rows.some((r) => Number.isFinite(parseFloat(String(r[ci]).replace(/[^0-9eE.+-]/g, '')))));
        const xi = numericCols.includes(plotCols[0]) ? plotCols[0] : (numericCols[0] ?? 0);
        const yi = numericCols.includes(plotCols[1]) ? plotCols[1] : (numericCols[numericCols.length - 1] ?? 1);
        plotEl.innerHTML = renderScatterPlot(rows, cols, xi, yi, 'linear', 'none', 'none');
      } else {
        plotEl.innerHTML = `<div class="lb-plot-empty">Log 1 more reading to plot ${esc(cols[plotCols[1]] || 'output')} vs. ${esc(cols[plotCols[0]] || 'input')}.</div>`;
      }
    }
    renderProtocol();
  };

  const recordCurrent = () => {
    const exported = lab.exportRows ? lab.exportRows() : [];
    const sample = exported[1] || [];
    const stats = [...document.querySelectorAll('.lb-readouts .lb-stat b')].map((b) => b.textContent.trim());
    const ctrlVals = [...document.querySelectorAll('.lb-controls output, .lb-controls select, .lb-controls .lb-seg button.is-on')].map((el) => el.value || el.textContent.trim());
    const row = cols.map((_, i) => stats[i] || ctrlVals[i] || sample[i] || '—');
    rows.push(row);
    playLabSound('record');
    renderTableAndPlot();
  };

  host.querySelector('[data-log-add]').addEventListener('click', recordCurrent);
  host.querySelector('[data-log-clear]').addEventListener('click', () => {
    rows.length = 0;
    playLabSound('click');
    renderTableAndPlot();
  });

  renderTableAndPlot();
}

// =============================================================================
// LAYER 2D: BELOW-THE-FOLD METADATA BLOCK (4 COMPACT REFERENCE CARDS)
// =============================================================================
export function renderMetadataBlock({ host, lab, onNavigate }) {
  const c = LAB_CONTENT[lab.id] || {};
  const m = c.meta || {};
  const t = LAB_TEACHER_META[lab.id] || {};

  host.innerHTML = `
    <div class="lb-meta-grid">
      <section class="lb-meta-card">
        <small>01 · Aim</small>
        <h4>Objective</h4>
        <p>${esc(m.aimFormal || lab.sub)}</p>
        <p class="lb-meta-plain">${esc(m.aimPlain || '')}</p>
      </section>
      <section class="lb-meta-card">
        <small>02 · What you’ll explore</small>
        <h4>Key Mechanisms</h4>
        <ul>${(m.explore || []).map((item) => `<li>${esc(item)}</li>`).join('')}</ul>
      </section>
      <section class="lb-meta-card">
        <small>03 · Who it’s for</small>
        <h4>Level &amp; Standards</h4>
        <p><b>${esc(lab.level)}</b> · ${esc(lab.time)}</p>
        <p>${esc(m.whoFor || t.standards || '')}</p>
      </section>
      <section class="lb-meta-card is-guide-cta">
        <small>04 · Companions</small>
        <h4>Written Guides</h4>
        <p>Need an intuitive walkthrough or a formal exam-ready manual with worked tables and viva Q&amp;As?</p>
        <div class="lb-meta-btns">
          <button type="button" class="lb-btn" data-open-read>Easy Read Primer →</button>
          <button type="button" class="lb-btn is-primary" data-open-guide>Full Practical Guide →</button>
        </div>
      </section>
    </div>`;

  host.querySelector('[data-open-read]').addEventListener('click', () => { playLabSound('click'); onNavigate('read'); });
  host.querySelector('[data-open-guide]').addEventListener('click', () => { playLabSound('click'); onNavigate('guide'); });
}

// =============================================================================
// LAYER 3: THE "EASY READ" COMPANION (9-PART TEMPLATE)
// =============================================================================
export function renderEasyRead({ container, lab, onNavigate }) {
  const c = LAB_CONTENT[lab.id];
  const er = c?.easyRead;
  if (!er) { container.innerHTML = '<p>Easy Read guide unavailable.</p>'; return; }

  const stepNames = [
    'Overview',
    'In 20 seconds',
    'The idea',
    'Meet the kit',
    'The steps',
    'What matters',
    'The maths',
    'Watch out',
    'Quick check',
  ];

  container.innerHTML = `
    <div class="er-wrap">
      <div class="er-progress-bar">
        <div class="er-progress-inner">
          <span class="er-step-count" data-er-count>1 of 9</span>
          <div class="er-step-pills">
            ${stepNames.map((n, i) => `<button type="button" class="er-pill ${i === 0 ? 'is-on' : ''}" data-er-jump="${i + 1}">${i + 1}. ${esc(n)}</button>`).join('')}
          </div>
        </div>
      </div>

      <article class="er-doc">
        <section class="er-sec er-hero" data-er-step="1">
          <span class="er-badge">Easy Read Companion · ${esc(er.readTime)}</span>
          <h1>${esc(lab.title)}</h1>
          <p class="er-hook">${esc(er.hook)}</p>
          <div class="er-hero-acts">
            <button type="button" class="lb-btn is-primary" data-go-lab>Do it in the 3D lab →</button>
            <button type="button" class="lb-btn" data-scroll-steps>Read the steps ↓</button>
          </div>
        </section>

        <section class="er-sec er-card" data-er-step="2">
          <small>2 of 9 · In 20 seconds</small>
          <h2>The whole lab in 3 lines</h2>
          <ol class="er-20s">
            ${er.twentySeconds.map((line) => `<li>${esc(line)}</li>`).join('')}
          </ol>
        </section>

        <section class="er-sec er-card" data-er-step="3">
          <small>3 of 9 · The idea + Think of it like this</small>
          <h2>How it works</h2>
          <p>${esc(er.idea)}</p>
          <div class="er-formula">${esc(lab.formula)}</div>
          <div class="er-analogy"><b>Think of it like this:</b> ${esc(er.analogy)}</div>
        </section>

        <section class="er-sec" data-er-step="4">
          <small>4 of 9 · Meet the kit</small>
          <h2>What’s on your bench</h2>
          <div class="er-kit-grid">
            ${er.kit.map((k) => `
              <div class="er-kit-card">
                <h4>${esc(k.name)}</h4>
                <p><b>What it does:</b> ${esc(k.role)}</p>
                <p class="er-watch"><b>Watch for:</b> ${esc(k.watch)}</p>
              </div>`).join('')}
          </div>
        </section>

        <section class="er-sec" id="erSteps" data-er-step="5">
          <small>5 of 9 · Do it in ${er.moves.length} moves</small>
          <h2>Step-by-step moves</h2>
          <div class="er-moves">
            ${er.moves.map((m, i) => `
              <div class="er-move">
                <div class="er-move-num">${i + 1}</div>
                <div>
                  <h4>${esc(m.title)}</h4>
                  <p>${esc(m.action)}</p>
                  <p class="er-why"><b>Why:</b> ${esc(m.why)}</p>
                </div>
              </div>`).join('')}
          </div>
        </section>

        <section class="er-sec er-card is-accent" data-er-step="6">
          <small>6 of 9 · The moment that matters</small>
          <h2>Where most people trip up</h2>
          <p>${esc(er.momentThatMatters)}</p>
          <div class="er-myth">
            <b>Myth check: ${esc(er.mythQ)}</b>
            <p>${esc(er.mythA)}</p>
          </div>
        </section>

        <section class="er-sec er-card" data-er-step="7">
          <small>7 of 9 · Your readings + The maths, slowly</small>
          <h2>Sample readings &amp; arithmetic</h2>
          <div class="lb-table-wrap">
            <table class="lb-obs-table">
              <thead><tr>${er.sampleTable.cols.map((col) => `<th>${esc(col)}</th>`).join('')}</tr></thead>
              <tbody>${er.sampleTable.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
            </table>
          </div>
          <ol class="er-math-steps">
            ${er.mathSlowly.map((s) => `<li>${esc(s)}</li>`).join('')}
          </ol>
        </section>

        <section class="er-sec" data-er-step="8">
          <small>8 of 9 · Watch out</small>
          <h2>Common mistakes &amp; bias direction</h2>
          <div class="er-mistakes">
            ${er.mistakes.map((m) => `
              <div class="er-mistake-row">
                <span>${esc(m.err)}</span>
                <span class="er-impact ${/high/i.test(m.impact) ? 'is-high' : /low/i.test(m.impact) ? 'is-low' : 'is-wrong'}">${esc(m.impact)}</span>
              </div>`).join('')}
          </div>
          <div class="er-safety">
            <h4>3 Rules to Check First</h4>
            <ul>${er.safetyRules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
          </div>
        </section>

        <section class="er-sec er-card" data-er-step="9">
          <small>9 of 9 · Quick check + Your turn</small>
          <h2>Say your answer first. Then open it.</h2>
          <div class="er-qa-list">
            ${er.quickCheck.map((q) => `
              <details class="er-qa">
                <summary>${esc(q.q)} <span>Show answer</span></summary>
                <p>${esc(q.a)}</p>
              </details>`).join('')}
          </div>
          <div class="er-footer-cta">
            <button type="button" class="lb-btn is-primary" data-go-lab>Open the 3D Lab →</button>
            <button type="button" class="lb-btn" data-go-guide>Read the Formal Practical Guide →</button>
          </div>
          <ul class="lb-cites">${lab.citations.map((ct) => `<li>${ct}</li>`).join('')}</ul>
        </section>
      </article>
    </div>`;

  container.querySelectorAll('[data-go-lab]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onNavigate('lab'); }));
  container.querySelectorAll('[data-go-guide]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onNavigate('guide'); }));
  container.querySelector('[data-scroll-steps]')?.addEventListener('click', () => {
    document.getElementById('erSteps')?.scrollIntoView({ behavior: 'smooth' });
  });

  const pills = container.querySelectorAll('[data-er-jump]');
  const countEl = container.querySelector('[data-er-count]');
  pills.forEach((p) => p.addEventListener('click', () => {
    const step = p.dataset.erJump;
    container.querySelector(`[data-er-step="${step}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));

  if (typeof IntersectionObserver !== 'undefined') {
    const io = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!visible) return;
      const step = visible.target.getAttribute('data-er-step');
      if (countEl) countEl.textContent = `${step} of 9`;
      pills.forEach((p) => p.classList.toggle('is-on', p.dataset.erJump === step));
    }, { rootMargin: '-20% 0px -60% 0px' });
    container.querySelectorAll('[data-er-step]').forEach((sec) => io.observe(sec));
  }
}

// =============================================================================
// LAYER 4: THE FULL PRACTICAL / REFERENCE GUIDE
// =============================================================================
export function renderPracticalGuide({ container, lab, onNavigate }) {
  const c = LAB_CONTENT[lab.id];
  const pg = c?.practicalGuide;
  if (!pg) { container.innerHTML = '<p>Practical guide unavailable.</p>'; return; }

  container.innerHTML = `
    <div class="pg-wrap">
      <div class="pg-head">
        <div>
          <span class="er-badge">Layer 4 · Formal Practical &amp; Reference Manual</span>
          <h1>${esc(lab.title)}</h1>
          <p>${esc(c.meta?.aimFormal || lab.sub)}</p>
        </div>
        <div class="pg-head-acts">
          <button type="button" class="lb-btn" data-go-read>Easy Read Primer</button>
          <button type="button" class="lb-btn is-primary" data-go-lab>Launch 3D Lab →</button>
        </div>
      </div>

      <section class="pg-quick">
        <h3>Quick Answers Cheat Sheet</h3>
        <ul>${pg.quickAnswers.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>
      </section>

      <section class="pg-sec">
        <h3>1. Theory &amp; Boundary Limitations</h3>
        <p>${esc(pg.theory)}</p>
        <div class="pg-note"><b>Limitations &amp; Assumptions:</b> ${esc(pg.limitations)}</div>
      </section>

      <section class="pg-sec">
        <h3>2. Curriculum &amp; Data Standards</h3>
        <p>${esc(pg.standards)}</p>
      </section>

      <section class="pg-sec">
        <h3>3. Apparatus, Setup &amp; Instrument Reading</h3>
        <p><b>Assembly &amp; Setup:</b> ${esc(pg.apparatusSetup)}</p>
        <p><b>Reading Instruments:</b> ${esc(pg.instrumentReading)}</p>
      </section>

      <section class="pg-sec">
        <h3>4. Formal Procedure, Observation Table &amp; Worked Calculations</h3>
        <p>${esc(pg.procedure)}</p>
        <div class="lb-table-wrap">
          <table class="lb-obs-table">
            <thead><tr>${pg.workedTable.cols.map((col) => `<th>${esc(col)}</th>`).join('')}</tr></thead>
            <tbody>${pg.workedTable.rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="pg-calc"><b>Worked Calculation:</b> ${esc(pg.workedCalc)}</div>
        <div class="pg-ext"><b>Advanced Extension:</b> ${esc(pg.extension)}</div>
      </section>

      <section class="pg-sec pg-two">
        <div>
          <h3>5. Precautions</h3>
          <ul>${pg.precautions.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
        </div>
        <div>
          <h3>6. Sources of Error</h3>
          <ul>${pg.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
        </div>
      </section>

      <section class="pg-sec">
        <h3>7. Viva / Oral Exam Q&amp;A</h3>
        <div class="pg-viva">
          ${pg.viva.map((v, i) => `
            <div class="pg-viva-item">
              <b>Q${i + 1}: ${esc(v.q)}</b>
              <p>${esc(v.a)}</p>
            </div>`).join('')}
        </div>
      </section>

      <section class="pg-sec">
        <h3>8. Troubleshooting FAQ &amp; Bibliography</h3>
        ${pg.faq.map((f) => `<p><b>${esc(f.q)}</b><br>${esc(f.a)}</p>`).join('')}
        <ul class="lb-cites">${lab.citations.map((ct) => `<li>${ct}</li>`).join('')}</ul>
      </section>
    </div>`;

  container.querySelector('[data-go-lab]')?.addEventListener('click', () => { playLabSound('click'); onNavigate('lab'); });
  container.querySelector('[data-go-read]')?.addEventListener('click', () => { playLabSound('click'); onNavigate('read'); });
}
