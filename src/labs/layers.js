// 4-Layer Interactive Learning System renderers:
//   Layer 1: Labs Hub (clean hero, topic shelves, compact decluttered cards)
//   Layer 2: Universal Bench Chrome, Camera Presets, Callout Labels, Playbar Enhancer,
//            Progressive Disclosure, Live Readings Trial Log & Plot, Metadata Cards
//   Layer 3: Easy Read Companion (9-part template + sticky 1-of-9 progress bar)
//   Layer 4: Full Practical Guide (Quick Answers, Theory, Worked Tables, Viva Q&A)

import { icon } from '../experience/icons.js';
import { LAB_CONTENT } from './labContent.js';
import { LAB_ACADEMIC, LAB_TEACHER_META, renderScatterPlot } from './academic.js';
import { missionStars } from './challenge.js';
import { playLabSound } from './soundKit.js';
import { populateStudioThumbs } from './thumb3d.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

let catalogOpenView = 'lab';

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
    const thumbSvg = String(l.thumb || '').replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ');
    const stars = missionStars(l.id);
    const maxStars = l.mission ? 2 * l.mission.levels.length : 6;
    const hrefView = catalogOpenView === 'read' ? '&view=read' : '';
    return `
      <a class="lb-card" href="#lab=${esc(l.id)}${hrefView}" data-lab-card="${esc(l.id)}" data-lab="${esc(l.id)}">
        <div class="lb-card-thumb">
          <div class="lb-card-thumb-stage" data-thumb-stage="${esc(l.id)}">${thumbSvg}</div>
        </div>
        <div class="lb-card-body">
          <h3>${esc(l.title)}</h3>
          <p class="lb-card-desc">${esc(l.sub)}</p>
          <div class="lb-card-foot">
            <span class="lb-card-meta">${esc(l.level)} · ${esc(l.time)}</span>
            <span class="lb-card-progress ${stars > 0 ? 'is-earned' : ''}" aria-label="${stars} of ${maxStars} stars">
              <span class="lb-card-star">${stars > 0 ? '★' : '☆'} ${stars}/${maxStars}</span>
              <span class="lb-card-arrow" aria-hidden="true">→</span>
            </span>
          </div>
        </div>
      </a>`;
  };

  container.innerHTML = `
    <section class="lb-hero">
      <div class="lb-hero-top">
        <span class="lb-hero-kicker">Zero login · Real NASA LOLA &amp; JPL datasets</span>
        <h2>Explore lunar physics through real mission experiments.</h2>
        <p class="lb-hero-sub">Twelve interactive simulations with progressive challenges, live trial logging, and built-in quizzes—built straight on the Moon data driving Artemis planning.</p>
      </div>
    </section>
    <div class="lb-hero-bar">
      <div class="lb-filters" role="group" aria-label="Filter by category">
        <button type="button" data-shelf="all" class="${activeShelf === 'all' ? 'is-on' : ''}">All Topics</button>
        ${SHELVES.map((sh) => `<button type="button" data-shelf="${sh.id}" class="${activeShelf === sh.id ? 'is-on' : ''}">${esc(sh.title)}</button>`).join('')}
      </div>
      <div class="lb-cat-controls">
        <div class="lb-lvl-filters" role="group" aria-label="Filter by difficulty level">
          <button type="button" data-lf="all" class="${levelFilter === 'all' ? 'is-on' : ''}">All (${labs.length})</button>
          <button type="button" data-lf="hs" class="${levelFilter === 'hs' ? 'is-on' : ''}">High School</button>
          <button type="button" data-lf="college" class="${levelFilter === 'college' ? 'is-on' : ''}">Intro College</button>
        </div>
        <button type="button" class="lb-cat-easy ${catalogOpenView === 'read' ? 'is-on' : ''}" data-cat-easy aria-pressed="${catalogOpenView === 'read'}" title="Open selected labs directly in Easy Read view">Easy Read</button>
      </div>
    </div>
    <div class="lb-shelves">
      ${shelvesToShow.map((sh) => {
        const items = filtered.filter((l) => l.category === sh.id);
        if (!items.length) return '';
        const pillAction = activeShelf === sh.id ? 'all' : sh.id;
        const pillLabel = activeShelf === sh.id ? `← View all ${labs.length}` : `${items.length} ${items.length === 1 ? 'lab' : 'labs'} →`;
        const isSparse = items.length === 1 || (levelFilter !== 'all' && items.length <= 2);
        return `
          <section class="lb-shelf">
            <div class="lb-shelf-head">
              <div>
                <h3>${esc(sh.title)}</h3>
                <p>${esc(sh.desc)}</p>
              </div>
              <button type="button" class="lb-shelf-pill" data-shelf="${pillAction}">${pillLabel}</button>
            </div>
            <div class="lb-grid ${isSparse ? 'is-sparse' : ''}" data-count="${items.length}">${items.map(renderCard).join('')}</div>
          </section>`;
      }).join('')}
    </div>
    <footer class="lb-footer">
      <div class="lb-footer-grid">
        <div>
          <div class="lb-footer-brand">
            <svg width="20" height="20" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="21" cy="10" r="3" fill="#ffb300"/></svg>
            <span>Lunar Science Labs</span>
          </div>
          <p class="lb-footer-note">Interactive lunar physics and engineering experiments grounded in NASA LOLA altimetry and JPL ephemerides for Artemis-era exploration.</p>
          <span class="lb-footer-pill">Zero login required · Works offline after load</span>
        </div>
        <div>
          <h4>Lab Tracks</h4>
          <div class="lb-footer-links">
            ${SHELVES.map((sh) => `<button type="button" data-footer-shelf="${sh.id}">${esc(sh.title)}</button>`).join('')}
          </div>
        </div>
        <div>
          <h4>Tools &amp; Attribution</h4>
          <div class="lb-footer-links">
            <a href="./#pro">Mission Site Planner →</a>
            <button type="button" data-footer-theme>Toggle Light / Dark Theme</button>
            <button type="button" data-footer-eff>Toggle Efficient Mode</button>
          </div>
          <p class="lb-footer-attr">Data grounded in NASA LRO LOLA terrain grids and JPL Horizons ephemerides.</p>
        </div>
      </div>
      <div class="lb-footer-bottom">
        <span>Lunar Science Labs · Open physics &amp; engineering curriculum toolkit</span>
        <button type="button" class="lb-footer-reset" data-clear-all>Reset saved progress</button>
      </div>
    </footer>`;

  container.querySelectorAll('[data-lf]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onLevelChange(b.dataset.lf); }));
  container.querySelectorAll('[data-shelf]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onShelfChange(b.dataset.shelf); }));
  container.querySelectorAll('[data-footer-shelf]').forEach((b) => b.addEventListener('click', () => {
    playLabSound('click');
    const instant = document.documentElement.hasAttribute('data-efficient')
      || window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    window.scrollTo({ top: 0, behavior: instant ? 'instant' : 'smooth' });
    onShelfChange(b.dataset.footerShelf);
  }));
  container.querySelector('[data-footer-theme]')?.addEventListener('click', () => {
    document.querySelector('[data-theme-toggle]')?.click();
  });
  container.querySelector('[data-footer-eff]')?.addEventListener('click', () => {
    document.querySelector('[data-eff-btn]')?.click();
  });
  container.querySelector('[data-cat-easy]')?.addEventListener('click', (e) => {
    playLabSound('click');
    catalogOpenView = catalogOpenView === 'read' ? 'lab' : 'read';
    const isOn = catalogOpenView === 'read';
    e.currentTarget.classList.toggle('is-on', isOn);
    e.currentTarget.setAttribute('aria-pressed', String(isOn));
    container.querySelectorAll('.lb-card[data-lab]').forEach((card) => {
      card.setAttribute('href', `#lab=${card.dataset.lab}${isOn ? '&view=read' : ''}`);
    });
  });
  container.querySelectorAll('[data-lab]').forEach((b) => b.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    playLabSound('click');
    onOpenLab(b.dataset.lab, catalogOpenView);
  }));
  container.querySelector('[data-clear-all]')?.addEventListener('click', () => { playLabSound('click'); onResetProgress(); });
  populateStudioThumbs(container);
}

// =============================================================================
// LAYER 2: UNIVERSAL VIEWPORT CHROME, CAMERA PRESETS, PLAYBAR SPEED & LABELS
// =============================================================================
const LAB_SPEEDS = [0.25, 0.5, 1];
let currentLabSpeed = 1;
if (typeof window !== 'undefined' && window.__labSpeed == null) {
  window.__labSpeed = 1;
}

export function getLabSpeed() {
  return currentLabSpeed;
}

export function mountViewportChrome({ stageCard, lab }) {
  const stageHost = stageCard.querySelector('[data-stage]');
  const content = LAB_CONTENT[lab.id] || {};
  const vpControls = document.createElement('div');
  vpControls.className = 'lb-vp-bar';
  vpControls.hidden = true;
  vpControls.innerHTML = `
    <span class="lb-fig-hint" data-vp-hint>DRAG TO ORBIT · SCROLL TO ZOOM</span>
    <div class="lb-vp-grp" role="group" aria-label="Bench camera and display controls">
      <button type="button" data-vp-preset="iso" title="Isometric view">Iso</button>
      <button type="button" data-vp-preset="top" title="Top-down view">Top</button>
      <button type="button" data-vp-preset="side" title="Side view">Side</button>
      <span class="lb-vp-sep" aria-hidden="true"></span>
      <button type="button" data-vp-turn aria-pressed="false">Auto-turn</button>
      <button type="button" data-toggle="seethrough" aria-pressed="false">X-ray</button>
      <button type="button" data-toggle="view2d" aria-pressed="false" hidden>2D Schematic</button>
      <button type="button" data-zoom="reset">Reset view</button>
    </div>`;

  stageHost.after(vpControls);

  let zoom = 1;
  let labelsOn = false;
  let userManual2D = null;
  let lastTarget = null;

  const view2dBtn = vpControls.querySelector('[data-toggle="view2d"]');
  const turnBtn = vpControls.querySelector('[data-vp-turn]');
  const xrayBtn = vpControls.querySelector('[data-toggle="seethrough"]');
  const labelsBtn = vpControls.querySelector('[data-toggle="labels"]');
  const hintEl = vpControls.querySelector('[data-vp-hint]');
  const presetBtns = vpControls.querySelectorAll('[data-vp-preset]');

  const syncLabelsOverlay = () => {
    const box = stageHost.querySelector('.lb-canvas-box');
    if (!box) return;
    let overlay = box.querySelector('[data-vp-labels]');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.className = 'lb-vp-labels';
      overlay.dataset.vpLabels = '';
      overlay.hidden = true;
      const callouts = content.callouts || [];
      overlay.innerHTML = callouts.map((c) => `<span class="lb-vp-tag" style="left:${c.x}%;top:${c.y}%">${esc(c.text)}</span>`).join('');
      box.appendChild(overlay);
    }
    overlay.hidden = !labelsOn;
    box.classList.toggle('has-labels', labelsOn);
    stageHost.querySelectorAll('[data-toggle="labels"]').forEach((b) => {
      b.setAttribute('aria-pressed', String(labelsOn));
      b.classList.toggle('is-on', labelsOn);
    });
  };

  const apply2dFallback = () => {
    const isEff = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-efficient');
    const h3d = stageHost.querySelector('[data-3d-host]');
    const hasCanvas3d = !!h3d?.querySelector('canvas');
    const alt2d = stageHost.querySelector('.lb-2d-alt');
    const show2d = userManual2D !== null ? userManual2D : isEff;

    if (h3d && alt2d) {
      h3d.hidden = !hasCanvas3d || show2d;
      alt2d.hidden = !hasCanvas3d ? false : !show2d;
    } else if (h3d && isEff) {
      h3d.hidden = true;
    } else if (h3d && !isEff && userManual2D === null) {
      h3d.hidden = !hasCanvas3d;
    }

    if (view2dBtn) {
      view2dBtn.setAttribute('aria-pressed', String(show2d && !!alt2d));
      view2dBtn.classList.toggle('is-on', show2d && !!alt2d);
    }
    if (hintEl) {
      hintEl.textContent = (show2d && alt2d) || isEff
        ? '2D SCHEMATIC VIEW (EFFICIENT / 2D)'
        : 'DRAG TO ORBIT · SCROLL TO ZOOM';
    }
    const showCamBtns = !(show2d && alt2d) && !(isEff && h3d?.hidden);
    presetBtns.forEach((b) => { b.hidden = !showCamBtns; });
    if (turnBtn) turnBtn.hidden = !showCamBtns;
    if (xrayBtn) xrayBtn.hidden = !showCamBtns;
  };

  const enhancePlaybar = () => {
    const bar = stageHost.querySelector('.lb-playbar');
    if (!bar) return;
    if (!bar.querySelector('[data-play-reset]')) {
      const rstBtn = document.createElement('button');
      rstBtn.type = 'button';
      rstBtn.className = 'lb-btn lb-play-reset';
      rstBtn.dataset.playReset = '';
      rstBtn.title = 'Rewind timeline to start';
      rstBtn.textContent = 'Reset';
      rstBtn.addEventListener('click', () => {
        playLabSound('tick');
        const playBtn = bar.querySelector('[data-a="play"]');
        if (playBtn && /Pause|Driving/i.test(playBtn.textContent || '')) playBtn.click();
        const scrub = bar.querySelector('[data-scrub]');
        if (scrub) {
          scrub.value = scrub.min || '0';
          scrub.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
      const playBtn = bar.querySelector('[data-a="play"]');
      if (playBtn) playBtn.after(rstBtn);
      else bar.prepend(rstBtn);
    }

    if (!bar.querySelector('[data-speed-seg]')) {
      const spdWrap = document.createElement('div');
      spdWrap.className = 'lb-speed-seg';
      spdWrap.dataset.speedSeg = '';
      spdWrap.setAttribute('role', 'group');
      spdWrap.setAttribute('aria-label', 'Playback speed');
      spdWrap.innerHTML = LAB_SPEEDS.map((sp) => (
        `<button type="button" data-spd="${sp}" class="${currentLabSpeed === sp ? 'is-on' : ''}">${sp}×</button>`
      )).join('');
      spdWrap.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => {
          playLabSound('click');
          currentLabSpeed = Number(b.dataset.spd);
          if (typeof window !== 'undefined') window.__labSpeed = currentLabSpeed;
          stageHost.querySelectorAll('[data-speed-seg] button').forEach((x) => x.classList.toggle('is-on', Number(x.dataset.spd) === currentLabSpeed));
        });
      });
      bar.appendChild(spdWrap);
    } else {
      bar.querySelectorAll('[data-speed-seg] button').forEach((x) => x.classList.toggle('is-on', Number(x.dataset.spd) === currentLabSpeed));
    }

    if (!bar.querySelector('[data-toggle="labels"]') && (content.callouts || []).length) {
      const lblBtn = document.createElement('button');
      lblBtn.type = 'button';
      lblBtn.className = 'lb-btn lb-play-reset';
      lblBtn.dataset.toggle = 'labels';
      lblBtn.setAttribute('aria-pressed', String(labelsOn));
      lblBtn.textContent = 'Labels';
      lblBtn.addEventListener('click', () => {
        playLabSound('click');
        labelsOn = !labelsOn;
        syncLabelsOverlay();
      });
      bar.appendChild(lblBtn);
    }
  };

  const syncVisibility = () => {
    const curTarget = stageHost.__vpTarget || null;
    vpControls.hidden = !curTarget;
    if (curTarget !== lastTarget) {
      lastTarget = curTarget;
      zoom = 1;
      userManual2D = null;
      for (const b of [view2dBtn, turnBtn, xrayBtn]) {
        b?.setAttribute('aria-pressed', 'false');
        b?.classList.remove('is-on');
      }
      presetBtns.forEach((b) => b.classList.remove('is-on'));
    }
    if (view2dBtn) {
      const hasAlt2d = !!stageHost.querySelector('.lb-2d-alt');
      view2dBtn.hidden = !hasAlt2d;
    }
    enhancePlaybar();
    syncLabelsOverlay();
    apply2dFallback();
  };
  setTimeout(syncVisibility, 0);

  const onEffChange = () => {
    userManual2D = null;
    syncVisibility();
  };
  if (typeof window !== 'undefined') window.addEventListener('lsp-efficient', onEffChange);

  stageHost.addEventListener('wheel', (e) => {
    const h3d = stageHost.querySelector('[data-3d-host]');
    if (!stageHost.__vpTarget || (h3d && h3d.hidden) || !e.target.closest('.lb-canvas-box')) return;
    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      zoom = Math.max(0.6, Math.min(2.0, zoom + (e.deltaY < 0 ? 0.1 : -0.1)));
      stageHost.__vpTarget?.setZoom?.(zoom);
    }
  }, { passive: false });

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      playLabSound('click');
      const preset = btn.dataset.vpPreset;
      turnBtn?.setAttribute('aria-pressed', 'false');
      turnBtn?.classList.remove('is-on');
      presetBtns.forEach((b) => b.classList.toggle('is-on', b === btn));
      stageHost.__vpTarget?.setView?.(preset);
    });
  });

  turnBtn.addEventListener('click', (e) => {
    playLabSound('click');
    const btn = e.currentTarget;
    const on = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-on', on);
    if (on) presetBtns.forEach((b) => b.classList.remove('is-on'));
    stageHost.__vpTarget?.setView?.(on ? 'turntable' : 'front');
  });

  xrayBtn.addEventListener('click', (e) => {
    playLabSound('click');
    const btn = e.currentTarget;
    const next = btn.getAttribute('aria-pressed') !== 'true';
    btn.setAttribute('aria-pressed', String(next));
    btn.classList.toggle('is-on', next);
    stageHost.querySelector('.lb-canvas-box')?.classList.toggle('is-seethrough', next);
    stageHost.__vpTarget?.setSeeThrough?.(next);
  });

  view2dBtn?.addEventListener('click', () => {
    playLabSound('click');
    const alt2d = stageHost.querySelector('.lb-2d-alt');
    const currently2d = alt2d ? !alt2d.hidden : false;
    userManual2D = !currently2d;
    apply2dFallback();
  });

  vpControls.querySelector('[data-zoom="reset"]').addEventListener('click', () => {
    playLabSound('tick');
    zoom = 1;
    turnBtn?.setAttribute('aria-pressed', 'false');
    turnBtn?.classList.remove('is-on');
    presetBtns.forEach((b) => b.classList.remove('is-on'));
    stageHost.__vpTarget?.setZoom?.(1);
    stageHost.__vpTarget?.setView?.('front');
  });

  return {
    updateTelemetry() { syncVisibility(); },
    cleanup() {
      if (typeof window !== 'undefined') window.removeEventListener('lsp-efficient', onEffChange);
      stageHost.__vpTarget?.dispose?.();
      stageHost.__vpTarget = null;
    },
  };
}

// =============================================================================
// PROGRESSIVE DISCLOSURE (Challenge core parameters vs. "More parameters")
// =============================================================================
export function applyProgressiveDisclosure({ ctrlEl, lab, runner, coreByLevel }) {
  if (!ctrlEl) return;
  const allCtls = [...ctrlEl.querySelectorAll('[data-ctl]')];
  if (allCtls.length <= 2) return;

  // Preserve open state across slider updates if already mounted
  const prevDetails = ctrlEl.querySelector('.lb-more-params');
  const wasOpen = prevDetails ? prevDetails.open : false;
  if (prevDetails) {
    allCtls.forEach((node) => ctrlEl.appendChild(node));
    prevDetails.remove();
  }

  if (!runner || runner.mode !== 'challenge') return;
  const idx = runner.levelIdx ?? 0;
  const coreKeys = coreByLevel?.[lab.id]?.[idx] || lab.mission?.levels?.[idx]?.reveal;
  if (!Array.isArray(coreKeys) || !coreKeys.length) return;

  const coreSet = new Set(coreKeys);
  const secondary = allCtls.filter((el) => !coreSet.has(el.dataset.ctl));
  if (!secondary.length) return;

  const details = document.createElement('details');
  details.className = 'lb-more-params';
  if (wasOpen) details.open = true;
  details.innerHTML = `<summary>More parameters (${secondary.length})</summary><div class="lb-more-params-body"></div>`;
  const body = details.querySelector('.lb-more-params-body');
  secondary.forEach((el) => body.appendChild(el));
  ctrlEl.appendChild(details);
}

// =============================================================================
// LAYER 2C: FLOATING STAGE HUD (TABLE | GRAPH | EQUATION), CSV EXPORT & PLOT
// =============================================================================
export function mountDataLogger({ host, lab, downloadCsv }) {
  const acad = LAB_ACADEMIC[lab.id] || {};
  const cols = lab.notebookCols || ['Reading 1', 'Reading 2', 'Reading 3', 'Result'];
  const rows = [];
  let latestSnap = null;
  let autoLogEnabled = true;
  let activeHudTab = 'table';
  let collapsed = false;

  host.innerHTML = `
    <section class="lb-hud-overlay" data-hud-overlay aria-label="Readings table, regression plot, and live equation HUD">
      <div class="lb-hud-head">
        <div class="lb-hud-tabs" role="tablist" aria-label="HUD views">
          <button type="button" role="tab" data-hud-tab="table" class="is-on" aria-selected="true">Table</button>
          <button type="button" role="tab" data-hud-tab="graph" aria-selected="false">Graph</button>
          <button type="button" role="tab" data-hud-tab="eq" aria-selected="false">Equation</button>
        </div>
        <button type="button" class="lb-hud-collapsed-pill" data-hud-mini-pill hidden>DATA HUD (0 trials) +</button>
        <div class="lb-hud-acts">
          <button type="button" class="lb-hud-btn is-accent" data-log-add title="Capture current bench run">+ Log</button>
          <button type="button" class="lb-hud-btn" data-log-csv title="Export logged runs to CSV">CSV</button>
          <button type="button" class="lb-hud-btn lb-hud-collapse" data-hud-toggle aria-expanded="true" aria-label="Collapse Data HUD" title="Collapse Data HUD">−</button>
        </div>
      </div>
      <div class="lb-hud-body" data-hud-body>
        <div class="lb-hud-pane" data-hud-pane="table">
          <div class="lb-table-wrap">
            <table class="lb-obs-table">
              <thead><tr><th>#</th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
              <tbody data-obs-body><tr><td colspan="${cols.length + 1}" class="lb-obs-empty">Adjust controls and click <b>+ Log</b> to record your first trial.</td></tr></tbody>
            </table>
          </div>
          <div class="lb-hud-foot">
            <span class="lb-hud-meta" data-log-count>0 trials logged</span>
            <label class="lb-hud-autochk" title="Automatically record passing challenge runs"><input type="checkbox" data-log-auto checked> Auto</label>
            <button type="button" class="lb-hud-clear" data-log-clear>Clear</button>
          </div>
        </div>
        <div class="lb-hud-pane" data-hud-pane="graph" hidden>
          <div class="lb-plot-box">
            <div class="lb-plot-ctrl" data-plot-ctrl></div>
            <div data-plot-box>
              <div class="lb-plot-empty">Log ≥ 2 trials to plot relationships and fit R².</div>
            </div>
          </div>
        </div>
        <div class="lb-hud-pane" data-hud-pane="eq" hidden>
          <div class="lb-formula-card">
            <span class="lb-formula-lbl">Governing Equation &amp; Live Substitution</span>
            <div class="lb-formula">${esc(lab.formula)}</div>
            <div class="lb-live-eq" data-log-live-eq>Adjust sliders on the bench to evaluate live values.</div>
          </div>
          <div class="lb-protocol" data-protocol></div>
        </div>
      </div>
    </section>`;

  const overlayEl = host.querySelector('[data-hud-overlay]');
  const bodyWrapEl = host.querySelector('[data-hud-body]');
  const tabsWrap = host.querySelector('.lb-hud-tabs');
  const miniPillEl = host.querySelector('[data-hud-mini-pill]');
  const actsWrap = host.querySelector('.lb-hud-acts');
  const collapseBtn = host.querySelector('[data-hud-toggle]');
  const tabBtns = [...host.querySelectorAll('[data-hud-tab]')];
  const paneEls = [...host.querySelectorAll('[data-hud-pane]')];

  const bodyEl = host.querySelector('[data-obs-body]');
  const protoEl = host.querySelector('[data-protocol]');
  const plotEl = host.querySelector('[data-plot-box]');
  const plotCtrlEl = host.querySelector('[data-plot-ctrl]');
  const countEl = host.querySelector('[data-log-count]');
  const liveEqEl = host.querySelector('[data-log-live-eq]');
  const autoBox = host.querySelector('[data-log-auto]');

  const plotCols = lab.defaultPlot || [0, cols.length - 1];
  let plotX = plotCols[0] ?? 0;
  let plotY = plotCols[1] ?? Math.max(0, cols.length - 1);
  let fitType = 'linear';

  const syncHudChrome = () => {
    overlayEl?.classList.toggle('is-collapsed', collapsed);
    if (bodyWrapEl) bodyWrapEl.hidden = collapsed;
    if (tabsWrap) tabsWrap.hidden = collapsed;
    if (actsWrap) actsWrap.hidden = collapsed;
    if (miniPillEl) {
      miniPillEl.hidden = !collapsed;
      miniPillEl.textContent = `DATA HUD (${rows.length} ${rows.length === 1 ? 'trial' : 'trials'}) +`;
    }
    if (collapseBtn) {
      collapseBtn.setAttribute('aria-expanded', String(!collapsed));
      collapseBtn.textContent = collapsed ? '+' : '−';
    }
  };

  const setHudTab = (nextTab) => {
    activeHudTab = nextTab;
    if (collapsed) {
      collapsed = false;
      syncHudChrome();
    }
    tabBtns.forEach((b) => {
      const on = b.dataset.hudTab === nextTab;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
    });
    paneEls.forEach((p) => {
      p.hidden = p.dataset.hudPane !== nextTab;
    });
  };

  tabBtns.forEach((b) => {
    b.addEventListener('click', () => {
      playLabSound('click');
      setHudTab(b.dataset.hudTab);
    });
  });

  collapseBtn?.addEventListener('click', () => {
    playLabSound('click');
    collapsed = !collapsed;
    syncHudChrome();
  });
  miniPillEl?.addEventListener('click', () => {
    playLabSound('click');
    collapsed = false;
    syncHudChrome();
  });

  const renderPlotControls = () => {
    const opts = cols.map((c, i) => `<option value="${i}">${esc(c)}</option>`).join('');
    plotCtrlEl.innerHTML = `
      <span>X:</span><select data-px aria-label="Plot X column">${opts}</select>
      <span>Y:</span><select data-py aria-label="Plot Y column">${opts}</select>
      <span>Fit:</span>
      <select data-pfit aria-label="Regression fit model">
        <option value="linear">Linear</option>
        <option value="quadratic">Quadratic</option>
        <option value="power">Power Law</option>
        <option value="exponential">Exponential</option>
      </select>`;
    const sx = plotCtrlEl.querySelector('[data-px]');
    const sy = plotCtrlEl.querySelector('[data-py]');
    const sf = plotCtrlEl.querySelector('[data-pfit]');
    if (sx) sx.value = String(plotX);
    if (sy) sy.value = String(plotY);
    if (sf) sf.value = fitType;
    sx?.addEventListener('change', (e) => { plotX = Number(e.target.value); renderTableAndPlot(); });
    sy?.addEventListener('change', (e) => { plotY = Number(e.target.value); renderTableAndPlot(); });
    sf?.addEventListener('change', (e) => { fitType = e.target.value; renderTableAndPlot(); });
  };

  const renderProtocol = () => {
    const checks = acad.protocol || [];
    if (!checks.length) { protoEl.hidden = true; return; }
    const doneCount = checks.filter((p) => { try { return p.check(rows); } catch { return false; } }).length;
    protoEl.innerHTML = `
      <div class="lb-proto-top"><b>Protocol Checks</b><span>${doneCount} / ${checks.length}</span></div>
      <div class="lb-proto-list">
        ${checks.map((p) => {
          let ok = false;
          try { ok = p.check(rows); } catch {}
          return `<span class="lb-proto-item ${ok ? 'is-ok' : ''}">${ok ? '✓' : '○'} ${esc(p.label)}</span>`;
        }).join('')}
      </div>`;
  };

  const renderTableAndPlot = () => {
    const label = `${rows.length} ${rows.length === 1 ? 'trial' : 'trials'} logged`;
    if (countEl) countEl.textContent = label;
    if (miniPillEl) miniPillEl.textContent = `DATA HUD (${rows.length} ${rows.length === 1 ? 'trial' : 'trials'}) +`;
    if (!rows.length) {
      bodyEl.innerHTML = `<tr><td colspan="${cols.length + 1}" class="lb-obs-empty">Adjust controls and click <b>+ Log</b> to record your first trial.</td></tr>`;
      plotEl.innerHTML = `<div class="lb-plot-empty">Log ≥ 2 trials to plot regression fit &amp; R².</div>`;
    } else {
      const lastIdx = rows.length - 1;
      bodyEl.innerHTML = rows.map((r, idx) => (
        `<tr class="${idx === lastIdx ? 'is-active-row' : ''}"><td>${idx + 1}</td>${r.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`
      )).join('');
      if (rows.length >= 2) {
        plotEl.innerHTML = renderScatterPlot(cols, rows, plotX, plotY, fitType);
      } else {
        plotEl.innerHTML = `<div class="lb-plot-empty">Log 1 more trial to plot ${esc(cols[plotY] || 'output')} vs. ${esc(cols[plotX] || 'input')}.</div>`;
      }
    }
    renderProtocol();
  };

  const buildRow = () => {
    if (Array.isArray(latestSnap) && latestSnap.length) {
      return cols.map((_, i) => String(latestSnap[i] ?? '—'));
    }
    const stats = [...document.querySelectorAll('.lb-readouts .lb-stat b')].map((b) => b.textContent.trim());
    const ctrlVals = [...document.querySelectorAll('.lb-controls output, .lb-controls select, .lb-controls .lb-seg button.is-on')].map((el) => el.value || el.textContent.trim());
    return cols.map((_, i) => stats[i] || ctrlVals[i] || '—');
  };

  const recordCurrent = ({ dedupe = false } = {}) => {
    const row = buildRow();
    if (dedupe && rows.length) {
      const prev = rows[rows.length - 1];
      if (prev.length === row.length && prev.every((v, idx) => v === row[idx])) return;
    }
    rows.push(row);
    if (!dedupe) playLabSound('record');
    renderTableAndPlot();
    const wrap = host.querySelector('.lb-hud-body .lb-table-wrap');
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
  };

  autoBox?.addEventListener('change', (e) => { autoLogEnabled = e.target.checked; });
  host.querySelector('[data-log-add]')?.addEventListener('click', () => {
    if (collapsed) { collapsed = false; syncHudChrome(); }
    recordCurrent({ dedupe: false });
  });
  host.querySelector('[data-log-clear]')?.addEventListener('click', () => {
    rows.length = 0;
    playLabSound('click');
    renderTableAndPlot();
  });
  host.querySelector('[data-log-csv]')?.addEventListener('click', () => {
    playLabSound('record');
    const dataRows = rows.length ? [cols, ...rows] : (lab.exportRows ? lab.exportRows() : [cols]);
    downloadCsv?.(`lunar-readings-${lab.id}.csv`, dataRows);
  });

  renderPlotControls();
  renderTableAndPlot();
  syncHudChrome();

  return {
    setSnap(arr) {
      if (Array.isArray(arr)) latestSnap = arr;
    },
    setEquation(txt) {
      if (liveEqEl && txt) liveEqEl.textContent = txt;
    },
    logManual() {
      if (collapsed) { collapsed = false; syncHudChrome(); }
      recordCurrent({ dedupe: false });
    },
    autoLog() {
      if (autoLogEnabled) recordCurrent({ dedupe: true });
    },
    getRows() {
      return rows;
    },
  };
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
        <small>04 · Study &amp; Guides</small>
        <h4>Companions &amp; Study Loop</h4>
        <p>Switch tabs above or jump right to an illustrated primer, formal manual, quiz check, or flip flashcards.</p>
        <div class="lb-meta-btns">
          <button type="button" class="lb-btn" data-open-read>Easy Read →</button>
          <button type="button" class="lb-btn" data-open-guide>Practical Guide →</button>
          <button type="button" class="lb-btn is-primary" data-open-quiz>Quiz →</button>
        </div>
      </section>
    </div>`;

  host.querySelector('[data-open-read]').addEventListener('click', () => { playLabSound('click'); onNavigate('read'); });
  host.querySelector('[data-open-guide]').addEventListener('click', () => { playLabSound('click'); onNavigate('guide'); });
  host.querySelector('[data-open-quiz]').addEventListener('click', () => { playLabSound('click'); onNavigate('quiz'); });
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
            <button type="button" class="lb-btn is-primary" data-go-lab>Open in Interactive Lab →</button>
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
            <button type="button" class="lb-btn is-primary" data-go-lab>Open the Lab Bench →</button>
            <button type="button" class="lb-btn" data-go-quiz>Take Concept Quiz →</button>
            <button type="button" class="lb-btn" data-go-guide>Practical Guide →</button>
          </div>
          <ul class="lb-cites">${lab.citations.map((ct) => `<li>${ct}</li>`).join('')}</ul>
        </section>
      </article>
    </div>`;

  container.querySelectorAll('[data-go-lab]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onNavigate('lab'); }));
  container.querySelectorAll('[data-go-guide]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onNavigate('guide'); }));
  container.querySelectorAll('[data-go-quiz]').forEach((b) => b.addEventListener('click', () => { playLabSound('click'); onNavigate('quiz'); }));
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
          <span class="er-badge">Practical &amp; Reference Manual</span>
          <h1>${esc(lab.title)}</h1>
          <p>${esc(c.meta?.aimFormal || lab.sub)}</p>
        </div>
        <div class="pg-head-acts">
          <button type="button" class="lb-btn" data-go-read>Easy Read Primer</button>
          <button type="button" class="lb-btn" data-go-quiz>Quiz →</button>
          <button type="button" class="lb-btn is-primary" data-go-lab>Open Lab Bench →</button>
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
  container.querySelector('[data-go-quiz]')?.addEventListener('click', () => { playLabSound('click'); onNavigate('quiz'); });
}
