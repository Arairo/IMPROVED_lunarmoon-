// Main application bootstrap: Mission Explorer (Pro mode) and Scenario Compare.
import './tailwind.css';
import './styles.css';
import './ui/efficient.css';
import sitesData from './data/sites.js';
import { clamp, SITE_GROUPS, SITE_BADGES, SYNODIC_MONTH_DAYS } from './core/constants.js';
import { prepareSite, scanWindow, evaluate } from './core/analysis.js';
import { DEFAULT_COMMS_CONFIG } from './core/comms.js';
import { DEFAULT_POWER_CONFIG, POWER_SCENARIOS, matchScenario } from './core/power.js';
import { esc, fmtLatLon, fmtUtc } from './ui/format.js';
import { createGlobeRenderer } from './scene/globeRenderer.js';
import { hasWebGL, showNoWebGL } from './ui/webgl.js';
import { createPolarMapRenderer, ramp } from './ui/polarMap.js';
import { drawTimeline, TIMELINE_PAD } from './ui/timeline.js';
import { loadGlobalDem, setGlobalDem } from './core/globalDem.js';
import { loadTerrain, setSharedTerrain, ensureHiresTile } from './core/horizon.js';
import { renderAssessmentPanel } from './ui/assessment.js';
import { addScenario, renderCompareTable, exportCompareCsv } from './ui/compare.js';
import { snapshotSession, saveSession, loadSession, mergeConfig } from './ui/session.js';
import { createTour, openGlossary, showToast } from './ui/modals.js';
import { initExperience } from './experience/index.js';

export const app = {
  mode: 'explorer',
  view: 'globe',
  sites: sitesData,
  site: sitesData[0],
  ctx: null,
  scan: null,
  lastNow: null,
  timeMs: Date.UTC(2026, 10, 16, 22, 0, 0),
  windowStartMs: Date.UTC(2026, 10, 16, 22, 0, 0),
  windowDays: 30,
  playing: false,
  speed: 3600,
  siteOpen: {}, // site groups the person opened or closed by hand
  learnExplain: false,
  engineerTelemetry: false,
  realLighting: true,
  polarOverlay: 'none',
  scenarios: [],
  config: {
    mastHeightM: 2.0,
    // Engine defaults (incl. battery charge/discharge efficiencies), so Terrain 3D and
    // exported reports carry the full set.
    power: { ...DEFAULT_POWER_CONFIG, mode: 'vertical_tracking', areaM2: 2.0, efficiency: 0.29, fixedAzDeg: 0, loadW: 120 },
    // Start from the engine defaults so the link budget has every term it needs
    // (losses, required Eb/N0, DSN minimum elevation).
    comms: { ...DEFAULT_COMMS_CONFIG, preset: 's_mga', minClearanceDeg: 2.0, targetMarginDb: 3.0, dataRateBps: 256000 },
  },
  ui: {
    siteCollapsed: false,
    resultsCollapsed: false,
    timelineCollapsed: false,
    focusMode: false,
  },
};

try {
  const savedUi = JSON.parse(localStorage.getItem('lsp.uiState') || '{}');
  if (typeof savedUi.siteCollapsed === 'boolean') app.ui.siteCollapsed = savedUi.siteCollapsed;
  if (typeof savedUi.resultsCollapsed === 'boolean') app.ui.resultsCollapsed = savedUi.resultsCollapsed;
  if (typeof savedUi.timelineCollapsed === 'boolean') app.ui.timelineCollapsed = savedUi.timelineCollapsed;
} catch {}

let globe = null;
let polar = null;
let xp = null;
const xpApi = { copyLink: () => copyScenarioLink(), compareSites: (...a) => compareSites(...a), app, sites: sitesData, selectSite: (...a) => selectSite(...a), setTime: (...a) => setTime(...a), switchMode: (...a) => switchMode(...a), getGlobe: () => globe, switchSubView: (v) => switchSubView(v), setHint: () => {}, saveSession: () => saveSession(snapshotSession(app, { step: xp?.flowStep?.() ?? 0 })) };

export function onLayoutChange() {
  window.dispatchEvent(new Event('resize'));
  if (polar) polar.draw();
}

export function toggleSitePanel(forceCollapse = null) {
  const pane = document.getElementById('paneSite');
  const expandBtn = document.getElementById('expandSiteBtn');
  if (!pane) return;
  const shouldCollapse = forceCollapse !== null ? forceCollapse : !pane.classList.contains('is-collapsed');
  pane.classList.toggle('is-collapsed', shouldCollapse);
  if (expandBtn) expandBtn.classList.toggle('hidden', !shouldCollapse);
  app.ui.siteCollapsed = shouldCollapse;
  try { localStorage.setItem('lsp.uiState', JSON.stringify(app.ui)); } catch {}
  setTimeout(onLayoutChange, 260);
}

export function toggleResultsPanel(forceCollapse = null) {
  const pane = document.getElementById('paneResults');
  const expandBtn = document.getElementById('expandResultsBtn');
  if (!pane) return;
  const shouldCollapse = forceCollapse !== null ? forceCollapse : !pane.classList.contains('is-collapsed');
  pane.classList.toggle('is-collapsed', shouldCollapse);
  if (expandBtn) expandBtn.classList.toggle('hidden', !shouldCollapse);
  app.ui.resultsCollapsed = shouldCollapse;
  try { localStorage.setItem('lsp.uiState', JSON.stringify(app.ui)); } catch {}
  setTimeout(onLayoutChange, 260);
}

export function toggleTimeline(forceCollapse = null) {
  const wrap = document.getElementById('timelineWrap');
  const canvas = document.getElementById('timelineCanvas');
  const icon = document.getElementById('timelineToggleIcon');
  const label = document.getElementById('timelineToggleLabel');
  if (!wrap) return;
  const shouldCollapse = forceCollapse !== null ? forceCollapse : !wrap.classList.contains('is-collapsed');
  wrap.classList.toggle('is-collapsed', shouldCollapse);
  if (canvas) canvas.classList.toggle('hidden', shouldCollapse);
  if (icon) icon.textContent = shouldCollapse ? '▴' : '▾';
  if (label) label.textContent = shouldCollapse ? 'Show timeline' : 'Hide timeline';
  app.ui.timelineCollapsed = shouldCollapse;
  try { localStorage.setItem('lsp.uiState', JSON.stringify(app.ui)); } catch {}
  setTimeout(onLayoutChange, 260);
}

export function toggleFocusMode() {
  app.ui.focusMode = !app.ui.focusMode;
  const label = document.getElementById('focusModeLabel');
  if (label) label.textContent = app.ui.focusMode ? 'Restore View' : 'Maximize';
  if (app.ui.focusMode) {
    toggleSitePanel(true);
    toggleResultsPanel(true);
    toggleTimeline(true);
    showToast('Focus Mode: sidebars & timeline minimized');
  } else {
    toggleSitePanel(false);
    toggleResultsPanel(false);
    toggleTimeline(false);
    showToast('Restored standard layout');
  }
}

/** Put several sites on the same window side by side in the Compare tab. */
function compareSites(list) {
  // A fresh head-to-head of exactly these sites on the current touchdown date.
  const seen = new Set();
  app.scenarios = [];
  for (const site of list) {
    if (!site || seen.has(`${site.id}|${site.lat}|${site.lon}`)) continue;
    seen.add(`${site.id}|${site.lat}|${site.lon}`);
    addScenario(app, site, app.windowStartMs, (site.short || site.name).replace(/ \(.*\)$/, ''));
  }
  app.compareBaseId = app.scenarios[0]?.id;
  app.cmpShow = app.scenarios.slice(0, 3).map((s) => s.id);
  app.cmpView = 'result';
  switchMode('compare');
}

/** Link that reopens Professional mode on this site and date. */
export function scenarioLink() {
  const p = new URLSearchParams();
  if (app.site.id && !String(app.site.id).startsWith('custom')) p.set('id', app.site.id);
  else p.set('site', `${app.site.lat.toFixed(4)},${app.site.lon.toFixed(4)}`);
  p.set('t', new Date(app.windowStartMs).toISOString().slice(0, 16) + 'Z');
  // A planned drive (step 5): destination, vehicle and departure offset.
  const d = app.drive;
  if (d?.goal && d.result) p.set('drive', `${d.goal.lat.toFixed(5)},${d.goal.lon.toFixed(5)},${d.vehicle},${d.offsetH}`);
  return `${location.origin}${location.pathname}#pro&${p.toString()}`;
}

async function copyScenarioLink() {
  const link = scenarioLink();
  try {
    await navigator.clipboard.writeText(link);
    showToast('Link copied: it reopens this site and date');
  } catch {
    showToast(link);
  }
}

/** Read #pro&id=…&t=… (or &site=lat,lon) so shared links reopen the same scenario. */
function readScenarioHash() {
  const raw = location.hash.slice(1);
  if (!raw.startsWith('pro&')) return null;
  const p = new URLSearchParams(raw.slice(4));
  let site = p.get('id') ? app.sites.find((s) => s.id === p.get('id')) : null;
  if (!site && p.get('site')) {
    const [lat, lon] = p.get('site').split(',').map(Number);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      site = { id: `custom-${lat.toFixed(2)}`, name: `Custom point ${fmtLatLon(lat, lon, 2)}`, short: 'Custom point', lat, lon, group: 'computed' };
    }
  }
  const t = Date.parse(p.get('t') || '');
  return { site, t: Number.isFinite(t) ? t : null, resume: p.get('resume') === '1', drive: p.get('drive') || null };
}

export function selectSite(site, fly = false) {
  if (!site) return;
  app.site = site;
  xp?.busy();
  // A custom point, or any site with a mast other than 2 m, needs the full terrain for
  // its skyline; until it arrives the result is flagged "approximate" and it is
  // recomputed when the terrain lands (ensureTerrain, loadHiresFor).
  if (needsLiveSkyline(site)) ensureTerrain();
  app.ctx = prepareSite(site, null, app.config);
  app.scan = scanWindow(app.ctx, app.windowStartMs, app.windowDays, app.config);
  const heading = document.getElementById('timelineHeading');
  if (heading) heading.textContent = `Operations timeline · ${site.short || site.name}`;
  renderSiteList();
  updateCurrentTime(true);
  if (fly && globe) globe.flyToSite(site);
  if (polar) polar.draw();
  loadHiresFor(site);
}

/** True when the site's skyline is computed live (not the precomputed 2 m one). */
function needsLiveSkyline(site) {
  return String(site?.id || '').startsWith('custom') || Math.abs((app.config.mastHeightM ?? 2) - 2) > 1e-6;
}

// 20 m terrain near the big south-polar sites, fetched only when needed. A live skyline
// is recomputed once the tiles under it arrive (it was built from the 240 m grid).
function loadHiresFor(site) {
  ensureHiresTile(site.lat, site.lon, `${import.meta.env.BASE_URL}data`)
    .then((added) => {
      if (!added) return;
      if (app.site === site && needsLiveSkyline(site)) selectSite(site, false);
      window.dispatchEvent(new Event('lsp-terrain'));
    })
    .catch(() => {});
}

export function updateCurrentTime(recompute = false) {
  if (!app.ctx) return;
  if (recompute || app.timeMs < app.scan.startMs || app.timeMs > app.scan.endMs) {
    app.scan = scanWindow(app.ctx, app.windowStartMs, app.windowDays, app.config);
  }
  app.lastNow = evaluate(app.timeMs, app.ctx, app.config, { withDsn: true });
  const dtInput = document.getElementById('datetimeInput');
  if (dtInput) dtInput.value = new Date(app.timeMs).toISOString().slice(0, 16);
  window.dispatchEvent(new CustomEvent('lsp-time', { detail: app.timeMs }));
  if (globe) {
    globe.setVectors(app.lastNow.state);
    globe.setSite(app.site);
  }
  renderAssessmentPanel(document.getElementById('assessmentRoot'), app, {
    onAddCompare: () => {
      addScenario(app, app.site, app.windowStartMs, `${app.site.short || app.site.name}`);
      showToast('Added current site & window to Compare Lab');
      switchMode('compare');
    },
    onCopyLink: copyScenarioLink,
    onOpenGlossary: (k) => openGlossary(k),
    onCollapseResults: () => toggleResultsPanel(true),
  });
  const tl = document.getElementById('timelineCanvas');
  drawTimeline(tl, app.scan, app.timeMs, app.config);
  // Screen readers: where the scrubber is in the window, as a percentage and a date.
  if (tl && app.scan) {
    const f = (app.timeMs - app.scan.startMs) / Math.max(1, app.scan.endMs - app.scan.startMs);
    tl.setAttribute('aria-valuenow', String(Math.round(Math.max(0, Math.min(1, f)) * 100)));
    tl.setAttribute('aria-valuetext', `${new Date(app.timeMs).toISOString().slice(0, 16).replace('T', ' ')} UTC`);
  }
  xp?.update();
}

export function setTime(ms, reanchor = false) {
  app.timeMs = ms;
  if (reanchor || ms < app.windowStartMs || ms > app.windowStartMs + app.windowDays * 86400000) {
    app.windowStartMs = ms;
    updateCurrentTime(true);
  } else {
    updateCurrentTime(false);
  }
}

/** Highlight the window-length buttons for app.windowDays. */
function syncWindowButtons() {
  document.querySelectorAll('.win-btn').forEach((b) => {
    b.className = Number(b.dataset.win) === app.windowDays
      ? 'win-btn px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white'
      : 'win-btn px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100';
  });
}

/** Put back the Pro state saved before going to Terrain 3D (src/ui/session.js). */
function restoreSession(s) {
  if (!s) return false;
  const resolve = (ref) => app.sites.find((x) => x.id === ref.id && x.lat === ref.lat && x.lon === ref.lon)
    || { id: String(ref.id || '').startsWith('custom') ? ref.id : `custom-${ref.lat.toFixed(2)}`, name: ref.name || `Custom point ${fmtLatLon(ref.lat, ref.lon, 2)}`, short: ref.short || 'Custom point', lat: ref.lat, lon: ref.lon, group: 'computed' };
  mergeConfig(app.config, s.config);
  // Compare list first: each plan with its own window length and settings.
  const keepConfig = app.config;
  for (const c of s.scenarios) {
    app.config = mergeConfig(JSON.parse(JSON.stringify(keepConfig)), c.config);
    app.windowDays = [15, 30, 90, 365].includes(c.windowDays) ? c.windowDays : s.windowDays;
    addScenario(app, resolve(c.site), c.startMs, c.label || 'Plan');
  }
  app.config = keepConfig;
  app.windowDays = s.windowDays;
  syncWindowButtons();
  app.windowStartMs = s.windowStartMs;
  app.timeMs = s.timeMs;
  selectSite(resolve(s.site), true);
  if (s.view !== 'globe') switchSubView(s.view);
  xp?.goStep?.(s.step);
  if (s.mode === 'compare') switchMode('compare');
  return true;
}

/** Open a Compare scenario in the planner with its own date AND window length. */
function openScenario(sc) {
  if (sc.windowDays && sc.windowDays !== app.windowDays) {
    app.windowDays = sc.windowDays;
    document.querySelectorAll('.win-btn').forEach((b) => {
      b.className = Number(b.dataset.win) === sc.windowDays
        ? 'win-btn px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white'
        : 'win-btn px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100';
    });
  }
  app.windowStartMs = sc.startMs;
  app.timeMs = sc.startMs;
  selectSite(sc.site, true);
  switchMode('explorer');
}

export function switchMode(mode) {
  app.mode = mode;
  document.getElementById('explorerView')?.classList.toggle('hidden', mode !== 'explorer');
  document.getElementById('compareView')?.classList.toggle('hidden', mode !== 'compare');

  const setBtn = (id, active) => {
    const b = document.getElementById(id);
    if (!b) return;
    b.className = active
      ? 'px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 bg-white text-slate-900 shadow-sm'
      : 'px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 text-slate-600 hover:text-slate-900';
    // The pair is a toggle: the selected one says so to screen readers and is styled as selected.
    b.setAttribute('aria-pressed', String(active));
  };
  setBtn('modeExplorerBtn', mode === 'explorer');
  setBtn('modeCompareBtn', mode === 'compare');

  if (mode === 'compare') {
    renderCompareTable(document.getElementById('compareTableContainer'), app, openScenario);
  } else {
    requestAnimationFrame(() => {
      globe?.render();
      polar?.draw();
      updateCurrentTime(false);
    });
  }
}

export function switchSubView(view) {
  app.view = view;
  document.body.dataset.view = view;
  // On phones the centre is a tab: call it by what is in it.
  const mobLabel = document.querySelector('[data-mob="view"] span')?.lastChild;
  if (mobLabel) mobLabel.textContent = ` ${{ polar: 'Map', flight: 'Flight', drive: 'Drive map' }[view] || 'Moon'}`;
  const isPolar = view === 'polar';
  const isGlobe = view === 'globe';
  document.getElementById('globeViewport')?.classList.toggle('hidden', !isGlobe);
  document.getElementById('polarViewport')?.classList.toggle('hidden', !isPolar);
  document.getElementById('flightViewport')?.classList.toggle('hidden', view !== 'flight');
  document.getElementById('driveViewport')?.classList.toggle('hidden', view !== 'drive');
  const tabGlobeBtn = document.getElementById('tabGlobeBtn');
  const tabPolarBtn = document.getElementById('tabPolarBtn');
  const on = 'px-3 py-1 rounded-md text-xs font-semibold bg-slate-900 text-white shadow-sm';
  const off = 'px-3 py-1 rounded-md text-xs font-semibold text-slate-600 hover:text-slate-900';
  if (tabGlobeBtn) { tabGlobeBtn.className = isGlobe ? on : off; tabGlobeBtn.setAttribute('aria-selected', String(isGlobe)); }
  if (tabPolarBtn) { tabPolarBtn.className = isPolar ? on : off; tabPolarBtn.setAttribute('aria-selected', String(isPolar)); }
  window.dispatchEvent(new CustomEvent('lsp-view', { detail: view }));
  requestAnimationFrame(() => {
    if (isPolar) polar?.draw();
    else if (isGlobe) globe?.render();
  });
}

export function renderSiteList() {
  const q = (document.getElementById('siteFilterInput')?.value || '').trim().toLowerCase();
  const groups = {};
  for (const s of app.sites) {
    if (q && !`${s.name} ${SITE_GROUPS[s.group] || ''}`.toLowerCase().includes(q)) continue;
    (groups[s.group] = groups[s.group] || []).push(s);
  }
  const order = ['artemis', 'computed', 'south', 'clps', 'apollo', 'intl'];
  const container = document.getElementById('siteListContainer');
  if (!container) return;

  // A search opens every group with a match; otherwise only the group you are in is open.
  const isOpen = (g) => (q ? true : app.siteOpen[g] ?? groups[g].some((s) => s.id === app.site?.id));
  container.innerHTML = order
    .filter((g) => groups[g] && groups[g].length)
    .map((g) => `
      <details class="site-group" data-group="${g}" ${isOpen(g) ? 'open' : ''}>
        <summary><b>${esc(SITE_GROUPS[g])}</b><span>${groups[g].length}</span></summary>
        <div class="space-y-1">
          ${groups[g].map((s) => {
            const isSel = app.site && app.site.id === s.id;
            const badge = SITE_BADGES[s.id];
            const name = g === 'artemis' ? s.short || s.name : s.name; // the group heading already says Artemis III
            return `
              <button type="button" data-pick-site="${esc(s.id)}" class="w-full text-left px-2.5 py-2 rounded-xl border transition flex items-center justify-between gap-2 ${isSel ? 'bg-blue-50/90 border-blue-600 shadow-sm' : 'bg-white border-transparent hover:bg-slate-50 hover:border-slate-200'}">
                <div class="min-w-0">
                  <div class="font-semibold text-xs text-slate-900 truncate">${esc(name)}</div>
                  <div class="mono text-[10px] text-slate-500">${s.lat.toFixed(1)}°, ${s.lon.toFixed(1)}°</div>
                </div>
                ${badge ? `<span class="flex-none text-[10px] font-semibold px-1.5 py-0.5 rounded border ${badge.cls}">${esc(badge.text)}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      </details>
    `).join('') || '<p class="text-xs text-slate-400 p-3 text-center">No site by that name. Try “Shackleton”, “Apollo” or “Chang’e”, or type coordinates.</p>';
  if (!q) container.querySelectorAll('.site-group > summary').forEach((s) => s.addEventListener('click', () => { const d = s.parentElement; app.siteOpen[d.dataset.group] = !d.open; }));

  container.querySelectorAll('[data-pick-site]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = app.sites.find((s) => s.id === btn.dataset.pickSite);
      if (target) selectSite(target, true);
    });
  });
}

function boot() {
  const rampBar = document.getElementById('polarRampBar');
  if (rampBar) {
    rampBar.style.background = `linear-gradient(90deg, ${[0, 0.25, 0.5, 0.75, 1].map((t) => `rgb(${ramp(t).join(',')})`).join(', ')})`;
  }

  globe = createGlobeRenderer(document.getElementById('globeCanvas'), (pick) => {
    const custom = {
      id: `custom-${pick.lat.toFixed(2)}`,
      name: `Custom point ${fmtLatLon(pick.lat, pick.lon, 2)}`,
      short: 'Custom point',
      lat: pick.lat,
      lon: pick.lon,
      group: 'computed',
    };
    selectSite(custom, false);
  }, { onHint: (t) => xpApi.setHint(t) });
  // No WebGL: say so on the 3D view and open the 2D South-Pole Map instead.
  if (!hasWebGL()) { showNoWebGL(document.getElementById('globeViewport'), 'The 3D Moon'); setTimeout(() => switchSubView('polar'), 0); }

  polar = createPolarMapRenderer(document.getElementById('polarCanvas'), (pick) => {
    if (pick.site) return selectSite(pick.site, true);
    const custom = {
      id: `custom-${pick.lat.toFixed(2)}`,
      name: `Custom point ${fmtLatLon(pick.lat, pick.lon, 2)}`,
      short: 'Custom point',
      lat: pick.lat,
      lon: pick.lon,
      group: 'computed',
    };
    selectSite(custom, false);
  }, () => app);

  document.getElementById('modeExplorerBtn')?.addEventListener('click', () => switchMode('explorer'));
  document.getElementById('modeCompareBtn')?.addEventListener('click', () => switchMode('compare'));

  document.getElementById('tabGlobeBtn')?.addEventListener('click', () => switchSubView('globe'));
  document.getElementById('tabPolarBtn')?.addEventListener('click', () => switchSubView('polar'));

  document.getElementById('camPoleBtn')?.addEventListener('click', () => { switchSubView('globe'); globe?.southPole(); });
  document.getElementById('camSiteBtn')?.addEventListener('click', () => { switchSubView('globe'); globe?.flyToSite(app.site); });
  document.getElementById('camWholeBtn')?.addEventListener('click', () => { switchSubView('globe'); globe?.overview(); });
  document.getElementById('camSystemBtn')?.addEventListener('click', () => { switchSubView('globe'); globe?.earthMoon(); });
  document.getElementById('camStandSunBtn')?.addEventListener('click', () => {
    switchSubView('globe');
    globe?.lookAlong('sun');
    showToast(`Looking toward Sun: Az ${app.lastNow?.sun.az.toFixed(0)}°, El ${app.lastNow?.sun.el.toFixed(1)}°`);
  });
  document.getElementById('camStandEarthBtn')?.addEventListener('click', () => {
    switchSubView('globe');
    globe?.lookAlong('earth');
    showToast(`Looking toward Earth: Az ${app.lastNow?.earth.az.toFixed(0)}°, El ${app.lastNow?.earth.el.toFixed(1)}°`);
  });
  document.getElementById('lightingModeBtn')?.addEventListener('click', (e) => {
    app.realLighting = !app.realLighting;
    e.currentTarget.setAttribute('aria-pressed', String(app.realLighting));
    e.currentTarget.innerHTML = `<span class="inline-flex items-center gap-1">${app.realLighting ? `<svg class="xp-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg> Real Sunlight` : `<svg class="xp-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/></svg> Even Light`}</span>`;
    globe?.setLighting(app.realLighting);
  });

  document.getElementById('globeZoomInBtn')?.addEventListener('click', () => globe?.zoomBy(0.75));
  document.getElementById('globeZoomOutBtn')?.addEventListener('click', () => globe?.zoomBy(1.32));
  document.getElementById('polarZoomInBtn')?.addEventListener('click', () => polar?.zoomBy(0.68));
  document.getElementById('polarZoomOutBtn')?.addEventListener('click', () => polar?.zoomBy(1.45));
  document.getElementById('polarResetBtn')?.addEventListener('click', () => polar?.reset());

  document.querySelectorAll('input[name="polarOverlay"]').forEach((r) => {
    r.addEventListener('change', () => {
      app.polarOverlay = r.value;
      document.getElementById('polarScaleBarWrap')?.classList.toggle('hidden', r.value === 'none');
      polar?.draw();
    });
  });

  document.getElementById('siteFilterInput')?.addEventListener('input', renderSiteList);

  document.getElementById('toggleCustomCoordBtn')?.addEventListener('click', () => {
    document.getElementById('coordForm')?.classList.toggle('hidden');
  });
  document.getElementById('coordForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = document.getElementById('coordInput').value.trim();
    const m = raw.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
    const errEl = document.getElementById('coordError');
    if (!m || Math.abs(Number(m[1])) > 90 || Math.abs(Number(m[2])) > 180) {
      if (errEl) {
        errEl.textContent = 'Enter valid degrees, e.g. -89.45, -137.3';
        errEl.classList.remove('hidden');
      }
      return;
    }
    if (errEl) errEl.classList.add('hidden');
    const lat = Number(m[1]), lon = Number(m[2]);
    selectSite({ id: `custom-${lat.toFixed(2)}`, name: `Custom point ${fmtLatLon(lat, lon, 2)}`, short: 'Custom point', lat, lon, group: 'computed' }, true);
  });

  document.getElementById('datetimeInput')?.addEventListener('change', (e) => {
    if (!e.target.value) return; // an empty field would parse as 1 January 2000
    const ms = Date.parse(e.target.value + ':00Z');
    if (Number.isFinite(ms)) setTime(ms, true);
  });
  document.getElementById('stepBackDayBtn')?.addEventListener('click', () => setTime(app.timeMs - 86400000));
  document.getElementById('stepBackHourBtn')?.addEventListener('click', () => setTime(app.timeMs - 3600000));
  document.getElementById('stepFwdHourBtn')?.addEventListener('click', () => setTime(app.timeMs + 3600000));
  document.getElementById('stepFwdDayBtn')?.addEventListener('click', () => setTime(app.timeMs + 86400000));
  document.getElementById('speedSelect')?.addEventListener('change', (e) => { app.speed = Number(e.target.value); });
  document.getElementById('nowBtn')?.addEventListener('click', () => setTime(Date.UTC(2026, 10, 16, 22, 0, 0), true));

  let lastTick = 0;
  function playLoop(t) {
    if (!app.playing) return;
    const dt = lastTick ? Math.min(0.25, (t - lastTick) / 1000) : 0;
    lastTick = t;
    setTime(app.timeMs + dt * app.speed * 1000);
    requestAnimationFrame(playLoop);
  }
  document.getElementById('playPauseBtn')?.addEventListener('click', (e) => {
    app.playing = !app.playing;
    e.currentTarget.textContent = app.playing ? 'Pause' : 'Play';
    lastTick = 0;
    if (app.playing) requestAnimationFrame(playLoop);
  });

  document.querySelectorAll('.win-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      app.windowDays = Number(btn.dataset.win);
      document.querySelectorAll('.win-btn').forEach((b) => {
        b.className = b === btn
          ? 'win-btn px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white'
          : 'win-btn px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100';
      });
      updateCurrentTime(true);
    });
  });

  const tlCanvas = document.getElementById('timelineCanvas');
  if (tlCanvas) {
    let scrubbing = false;
    const scrubAt = (clientX) => {
      const rect = tlCanvas.getBoundingClientRect();
      const f = clamp((clientX - rect.left - TIMELINE_PAD.l) / Math.max(1, rect.width - TIMELINE_PAD.l - TIMELINE_PAD.r), 0, 1);
      setTime(Math.round(app.scan.startMs + f * (app.scan.endMs - app.scan.startMs)));
    };
    tlCanvas.addEventListener('pointerdown', (e) => {
      scrubbing = true;
      tlCanvas.setPointerCapture(e.pointerId);
      scrubAt(e.clientX);
    });
    tlCanvas.addEventListener('pointermove', (e) => {
      if (scrubbing) scrubAt(e.clientX);
    });
    tlCanvas.addEventListener('pointerup', () => {
      scrubbing = false;
    });
  }

  document.getElementById('learnToggleBtn')?.addEventListener('click', (e) => {
    app.learnExplain = !app.learnExplain;
    e.currentTarget.setAttribute('aria-pressed', String(app.learnExplain));
    e.currentTarget.classList.toggle('bg-blue-50', app.learnExplain);
    e.currentTarget.classList.toggle('border-blue-500', app.learnExplain);
    renderAssessmentPanel(document.getElementById('assessmentRoot'), app, {
      onAddCompare: () => { addScenario(app, app.site, app.windowStartMs, `${app.site.short || app.site.name}`); switchMode('compare'); },
      onCopyLink: copyScenarioLink,
      onOpenGlossary: openGlossary,
      onCollapseResults: () => toggleResultsPanel(true),
    });
  });

  const tour = createTour([
    {
      title: '1. Clean Workspace & Mode Switcher',
      body: 'Switch between Plan and Compare from the top header.',
      action: () => switchMode('explorer'),
    },
    {
      title: '2. South Pole Contrast: Crater vs. Ridge',
      body: 'Click any landing site on the left—or filter by Best-Lit, South Pole, CLPS, or Apollo. Let’s inspect Shackleton Crater Floor (a permanently shadowed cold trap).',
      action: () => selectSite(app.sites.find((s) => s.id === 'shackleton'), true),
    },
    {
      title: '3. Compare with Shackleton Connecting Ridge',
      body: 'Just a few kilometres higher on the crater rim, Shackleton Connecting Ridge stays in sunlight over 85% of the lunar month!',
      action: () => selectSite(app.sites.find((s) => s.id === 'ridge'), true),
    },
    {
      title: '4. 2D South-Pole LOLA Illumination Map',
      body: 'Switch to the South-Pole Map and turn on the 2027 Solar Disk overlay to see sunlit ridges across the entire polar region.',
      action: () => {
        switchSubView('polar');
        app.polarOverlay = 'illum';
        const radio = document.querySelector('input[name="polarOverlay"][value="illum"]');
        if (radio) radio.checked = true;
        document.getElementById('polarScaleBarWrap')?.classList.remove('hidden');
        polar?.draw();
      },
    },
  ]);

  document.getElementById('tourStartBtn')?.addEventListener('click', () => tour.start());

  // Open the Spacecraft dialog filled from the settings actually in use, so
  // values typed and then cancelled never linger.
  document.getElementById('settingsOpenBtn')?.addEventListener('click', () => {
    const f = document.getElementById('settingsForm');
    if (f) {
      f.mode.value = app.config.power.mode;
      f.areaM2.value = app.config.power.areaM2;
      f.efficiency.value = +(app.config.power.efficiency * 100).toFixed(1);
      f.loadW.value = app.config.power.loadW;
      f.batteryEffPct.value = Math.round((app.config.power.chargeEff ?? 0.95) * 100);
      f.scenario.value = matchScenario(app.config.power);
      f.querySelector('[data-scenario-note]').textContent = POWER_SCENARIOS[f.scenario.value]?.note || '';
      f.mastHeightM.value = app.config.mastHeightM;
      f.preset.value = app.config.comms.preset;
      f.dataRateKbps.value = Math.round(app.config.comms.dataRateBps / 1000);
      f.minClearanceDeg.value = app.config.comms.minClearanceDeg;
    }
    document.getElementById('settingsModal')?.classList.remove('hidden');
    setTimeout(() => f?.querySelector('select, input')?.focus(), 30);
  });
  // Esc closes whichever dialog is open.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    for (const id of ['settingsModal', 'glossaryModal']) {
      const m = document.getElementById(id);
      if (m && !m.classList.contains('hidden')) { m.classList.add('hidden'); e.stopPropagation(); }
    }
  });
  // Example scenarios fill the fields they change; editing a field returns to "My own settings".
  const sf = document.getElementById('settingsForm');
  sf?.scenario?.addEventListener('change', () => {
    const s = POWER_SCENARIOS[sf.scenario.value];
    sf.querySelector('[data-scenario-note]').textContent = s?.note || '';
    if (!s) return;
    sf.efficiency.value = +(s.efficiency * 100).toFixed(1);
    sf.loadW.value = s.loadW;
    sf.batteryEffPct.value = Math.round(s.chargeEff * 100);
  });
  for (const n of ['efficiency', 'loadW', 'batteryEffPct']) sf?.[n]?.addEventListener('input', () => { sf.scenario.value = 'custom'; sf.querySelector('[data-scenario-note]').textContent = ''; });
  document.getElementById('settingsCloseX')?.addEventListener('click', () => document.getElementById('settingsModal')?.classList.add('hidden'));
  document.getElementById('settingsCancelBtn')?.addEventListener('click', () => document.getElementById('settingsModal')?.classList.add('hidden'));
  document.getElementById('settingsForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    app.config.power.mode = f.mode.value;
    app.config.power.areaM2 = Math.max(0.1, Number.isFinite(Number(f.areaM2.value)) ? Number(f.areaM2.value) : 2);
    app.config.power.efficiency = clamp((Number(f.efficiency.value) || 29) / 100, 0.05, 0.45);
    app.config.power.loadW = Math.max(5, Number(f.loadW.value) || 120);
    const be = clamp((Number(f.batteryEffPct.value) || 95) / 100, 0.5, 1);
    app.config.power.chargeEff = be;
    app.config.power.dischargeEff = be;
    app.config.mastHeightM = clamp(Number(f.mastHeightM.value) || 2, 0.5, 50);
    app.config.comms.preset = f.preset.value;
    app.config.comms.dataRateBps = Math.max(1, Number(f.dataRateKbps.value) || 256) * 1000;
    // 0 is a valid clearance, so don't fall back with `|| 2`.
    const clr = Number(f.minClearanceDeg.value);
    app.config.comms.minClearanceDeg = clamp(f.minClearanceDeg.value !== '' && Number.isFinite(clr) ? clr : 2, 0, 15);
    document.getElementById('settingsModal')?.classList.add('hidden');
    selectSite(app.site, false);
    showToast('Updated spacecraft assumptions');
  });

  document.getElementById('glossaryCloseBtn')?.addEventListener('click', () => document.getElementById('glossaryModal')?.classList.add('hidden'));

  document.getElementById('cmpAddCurrentBtn')?.addEventListener('click', () => {
    addScenario(app, app.site, app.windowStartMs, `${app.site.short || app.site.name}`);
    showToast('Added current site & window to Compare Lab');
    renderCompareTable(document.getElementById('compareTableContainer'), app, openScenario);
  });

  document.getElementById('cmpSlipBtn')?.addEventListener('click', () => {
    const base = app.windowStartMs;
    addScenario(app, app.site, base, `${app.site.short || app.site.name} · as planned`);
    for (let k = 1; k <= 3; k++) {
      addScenario(app, app.site, Math.round(base + k * SYNODIC_MONTH_DAYS * 86400000), `${app.site.short || app.site.name} · slip +${k} mo`);
    }
    showToast('Added baseline + 3 synodic month launch slips');
    renderCompareTable(document.getElementById('compareTableContainer'), app, openScenario);
  });

  document.getElementById('cmpNearbyBtn')?.addEventListener('click', () => {
    ['ridge', 'best-1', 'best-2', 'peak-shackleton'].filter((id) => id !== app.site.id).forEach((id) => {
      const s = app.sites.find((x) => x.id === id);
      if (s) addScenario(app, s, app.windowStartMs, `Alt: ${s.short || s.name}`);
    });
    showToast('Added top nearby LOLA sunlit terrain alternatives');
    renderCompareTable(document.getElementById('compareTableContainer'), app, openScenario);
  });

  document.getElementById('cmpClearBtn')?.addEventListener('click', () => {
    app.scenarios = [];
    app.compareBaseChosen = false;
    app.compareBaseId = null;
    const countEl = document.getElementById('headerCompareCount');
    if (countEl) countEl.textContent = '0';
    renderCompareTable(document.getElementById('compareTableContainer'), app, openScenario);
  });

  document.getElementById('cmpExportBtn')?.addEventListener('click', () => {
    const ok = exportCompareCsv(app.scenarios);
    if (!ok) showToast('Add scenarios first to export CSV');
  });

  document.querySelectorAll('[data-mob]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mob;
      switchMode('explorer');
      document.getElementById('paneSite')?.classList.toggle('hidden', m !== 'site');
      document.getElementById('paneView')?.classList.toggle('hidden', m !== 'view');
      document.getElementById('paneResults')?.classList.toggle('hidden', m !== 'results');
      document.querySelectorAll('[data-mob]').forEach((b) => {
        const on = b === btn;
        b.classList.toggle('text-blue-600', on);
        b.classList.toggle('border-t-2', on);
        b.classList.toggle('border-blue-600', on);
        b.classList.toggle('text-slate-600', !on);
      });
      if (m === 'view') setTimeout(onLayoutChange, 50);
    });
  });

  // Panel minimize / maximize controls
  document.getElementById('collapseSiteBtn')?.addEventListener('click', () => toggleSitePanel(true));
  document.getElementById('expandSiteBtn')?.addEventListener('click', () => toggleSitePanel(false));
  document.getElementById('expandResultsBtn')?.addEventListener('click', () => toggleResultsPanel(false));
  document.getElementById('toggleTimelineBtn')?.addEventListener('click', () => toggleTimeline());
  document.getElementById('focusModeBtn')?.addEventListener('click', () => toggleFocusMode());

  window.addEventListener('keydown', (e) => {
    // Shortcuts belong to Professional mode only, and never steal keys from
    // form fields, buttons, links, open dialogs or the spotlight tour.
    if (document.body.dataset.mode !== 'pro' || app.mode === 'compare') return;
    if (e.target.closest?.('input, textarea, select, button, a, summary, [role="button"], [contenteditable="true"]')) return;
    if (document.querySelector('#xp-spot.is-on, .xp-video, #settingsModal:not(.hidden), #glossaryModal:not(.hidden)')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      document.getElementById('playPauseBtn')?.click();
    } else if (e.key === '[' || (e.altKey && e.key === '1')) {
      e.preventDefault();
      toggleSitePanel();
    } else if (e.key === ']' || (e.altKey && e.key === '3')) {
      e.preventDefault();
      toggleResultsPanel();
    } else if (e.key === 't' || (e.altKey && e.key === '2')) {
      e.preventDefault();
      toggleTimeline();
    } else if (e.key === 'f') {
      e.preventDefault();
      toggleFocusMode();
    }
  });

  // Restore saved panel states
  if (app.ui.siteCollapsed) toggleSitePanel(true);
  if (app.ui.resultsCollapsed) toggleResultsPanel(true);
  if (app.ui.timelineCollapsed) toggleTimeline(true);

  // On phones the panes are tabs: start on the steps, where the next thing to do is.
  if (window.matchMedia?.('(max-width: 1023px)').matches) {
    document.querySelector('[data-mob="site"]')?.click();
    if (!app.ui.timelineCollapsed) toggleTimeline(true);
  }
  const shared = readScenarioHash(); // read before the experience layer tidies the URL
  app.pendingDrive = shared?.drive || null;
  xp = initExperience(xpApi);
  window.addEventListener('lsp-theme', () => updateCurrentTime(false));
  if (shared?.t) { app.timeMs = app.windowStartMs = shared.t; }
  selectSite(shared?.site || app.sites.find((s) => s.id === 'ridge') || app.sites[0], true);
  if (shared?.resume) restoreSession(loadSession());
  // Full terrain grids (240 m / 1 km south pole + whole-Moon LOLA, ~14.5 MB) are
  // only needed for custom points, nudges and the slope / landing-area checks:
  // listed sites use precomputed skylines. So they load in Professional mode
  // shortly after first paint, or when a custom point is chosen anywhere,
  // but not on the intro page or for Beginner's listed sites.
  const startIfPro = () => { if (document.body.dataset.mode === 'pro') setTimeout(ensureTerrain, 1200); };
  startIfPro();
  new MutationObserver(startIfPro).observe(document.body, { attributes: true, attributeFilter: ['data-mode'] });
}

let terrainPromise = null;
/** Load the full terrain grids once; resolves when they are in use. */
function ensureTerrain() {
  if (!terrainPromise) {
    terrainPromise = (async () => {
      const base = `${import.meta.env.BASE_URL}data`;
      const [polar, g] = await Promise.all([loadTerrain(base).catch(() => null), loadGlobalDem(base).catch(() => null)]);
      if (g) setGlobalDem(g);
      if (polar) { polar.global = g; setSharedTerrain(polar); }
      if (app.site && needsLiveSkyline(app.site)) selectSite(app.site, false);
      window.dispatchEvent(new Event('lsp-terrain'));
      if (app.site) loadHiresFor(app.site);
      return !!(polar || g);
    })();
  }
  return terrainPromise;
}
app.ensureTerrain = ensureTerrain;

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
