import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';
import './theme-apple.css';
import '../ui/efficient.css';
import { bindEfficientButton } from '../ui/motion.js';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './theme-pro.css';
import { createMoonScene } from './scene/moonScene.js';
import { loadTerrain, addHiresTileTo } from '../core/horizon.js';
import { loadGlobalDem } from '../core/globalDem.js';
import { DEFAULT_CONFIG, evaluate, isEarthUp, isSunUp, nextTransition, prepareSite, scan } from '../core/analysis.js';
import { COMPUTED_SITES as CURATED_COMPUTED, SITES, parseCoordinates } from '../core/sites.js';
import { RADIO_PRESETS } from '../core/comms.js';
import { PANEL_MODES } from '../core/power.js';
import { surfaceDistance } from '../core/geo.js';
import { renderNow, renderSkeleton } from './ui/assessment.js';
import { createTimeline } from './ui/timeline.js';
import { fmtLatLon, fromLocalInputValue, toLocalInputValue } from './ui/format.js';
import { findBestSpots } from '../experience/bestSpots.js';
import { createDriveReplay } from './ui/driveReplay.js';
import { loadSession, saveSession, mergeConfig } from '../ui/session.js';

// Shared light/dark theme with the main app (dark by default).
const savedTheme = (() => { try { return localStorage.getItem('lsp.theme'); } catch { return null; } })();
document.documentElement.dataset.theme = savedTheme || 'dark';

const DATA = `${import.meta.env.BASE_URL}data`;
const $ = (sel) => document.querySelector(sel);
const STEP_FOR_WINDOW = { 15: 10, 30: 20, 90: 60, 365: 180 }; // minutes

const app = {
  terrain: null,
  scene: null,
  config: structuredClone(DEFAULT_CONFIG),
  ionToken: '',
  timeMs: Math.floor(Date.now() / 3600000) * 3600000,
  windowStartMs: null,
  windowDays: 30,
  playing: false,
  speed: 3600,
  site: null,
  ctx: null,
  scan: null,
  events: { sun: null, earth: null },
  sites: [...CURATED_COMPUTED, ...SITES],
  illum: null,
};
app.windowStartMs = app.timeMs;

// ------------------------------------------------------------------ persistence
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem('lsp.prefs') || '{}');
    if (p.power) Object.assign(app.config.power, p.power);
    if (p.comms) Object.assign(app.config.comms, p.comms);
    if (Number.isFinite(p.mastHeightM)) app.config.mastHeightM = p.mastHeightM;
    app.ionToken = localStorage.getItem('lsp.ionToken') || '';
  } catch {
    /* private mode */
  }
}
function savePrefs() {
  try {
    localStorage.setItem('lsp.prefs', JSON.stringify({ power: app.config.power, comms: app.config.comms, mastHeightM: app.config.mastHeightM }));
    if (app.ionToken) localStorage.setItem('lsp.ionToken', app.ionToken);
    else localStorage.removeItem('lsp.ionToken');
  } catch {
    /* ignore */
  }
}

function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  const out = {};
  if (h.get('site')) {
    const c = parseCoordinates(h.get('site'));
    if (c) out.site = c;
  }
  if (h.get('id')) out.id = h.get('id');
  if (h.get('t')) {
    const ms = Date.parse(h.get('t'));
    if (Number.isFinite(ms)) out.t = ms;
  }
  if (h.get('w') && STEP_FOR_WINDOW[h.get('w')]) out.w = Number(h.get('w'));
  return out;
}
function scenarioLink() {
  const p = new URLSearchParams();
  if (app.site.id && !app.site.id.startsWith('custom')) p.set('id', app.site.id);
  p.set('site', `${app.site.lat.toFixed(5)},${app.site.lon.toFixed(5)}`);
  p.set('t', new Date(app.windowStartMs).toISOString().slice(0, 16) + 'Z');
  p.set('w', app.windowDays);
  return `${location.origin}${location.pathname}#${p.toString()}`;
}
// The address bar also remembers that Professional opened this page, so a reload keeps its plan.
const pageLink = () => scenarioLink() + (app.fromPro ? '&from=pro' : '');

// ------------------------------------------------------------------ status
function setStatus(msg) {
  if (!msg) {
    $('#sceneStatus').textContent = '';
    return;
  }
  const el = $('#sceneStatus');
  el.textContent = msg;
  clearTimeout(setStatus.t);
  if (msg) setStatus.t = setTimeout(() => (el.textContent = ''), 9000);
}

// ------------------------------------------------------------------ core flow
function computeScan(ctx, startMs, days) {
  return scan(ctx, { startMs, endMs: startMs + days * 86400000, stepMs: STEP_FOR_WINDOW[days] * 60000 }, app.config);
}

function selectSite(site, { fly = false } = {}) {
  if (!site) return;
  app.site = site;
  app.ctx = prepareSite(site, app.terrain, app.config);
  // 20 m LOLA terrain near the main south-polar sites: fetch it, then redo the
  // skyline and the 3D tiles with it.
  addHiresTileTo(app.terrain, site.lat, site.lon, DATA).then((added) => {
    if (!added || app.site !== site) return;
    app.scene?.reloadTerrain?.();
    selectSite(site);
    setStatus('20 m LOLA terrain loaded around this site');
  }).catch(() => {});
  app.scene?.setSelected(site);
  renderSkeleton($('#assessment'), site, app.ctx);
  $('#copyLink').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(scenarioLink());
      setStatus('Scenario link copied');
    } catch {
      setStatus(scenarioLink());
    }
  });
  recomputeWindow();
  if (fly) app.scene?.flyToSite(site);
  history.replaceState(null, '', pageLink());
}

// Best overall and best flown landing spots for the current 30-day window,
// shown on the 3D Moon with dashed lines to Earth.
let bestKey = '', bestCancel = null, bestTimer = 0;
function refreshBestSpots() {
  if (!app.scene?.setHighlights) return;
  const key = `${app.windowStartMs}|${JSON.stringify(app.config)}`;
  if (key === bestKey) return;
  bestKey = key;
  bestCancel?.();
  clearTimeout(bestTimer);
  bestTimer = setTimeout(() => {
    bestCancel = findBestSpots({
      sites: app.sites.filter((s) => !String(s.id).startsWith('custom')),
      startMs: app.windowStartMs,
      config: app.config,
      onDone: ({ flown, overall }) => {
        const pct = (f) => `${Math.round(f * 100)}% power + Earth`;
        const list = [];
        if (overall) list.push({ lat: overall.site.lat, lon: overall.site.lon, color: '#1fa855', title: 'Best overall', sub: `${overall.site.short ?? overall.site.name} · ${pct(overall.ops)}` });
        if (flown && flown.site.id !== overall?.site.id) list.push({ lat: flown.site.lat, lon: flown.site.lon, color: '#9b4dca', title: 'Best flown site', sub: `${flown.site.short ?? flown.site.name} · ${pct(flown.ops)}` });
        app.scene.setHighlights(list);
      },
    });
  }, 600);
}

function recomputeWindow() {
  refreshBestSpots();
  app.scan = computeScan(app.ctx, app.windowStartMs, app.windowDays);
  app.eventsKey = null;
  $('#timelineTitle').textContent = `Operations timeline · ${app.site.short ?? app.site.name}`;
  updateNow(true);
}

/** Next sunset/sunrise and Earthset/Earthrise: from the window scan, else a forward search. */
function findEvents(now) {
  const s = app.scan.series;
  const i0 = Math.floor((now.ms - app.scan.startMs) / app.scan.stepMs);
  const sunUp = isSunUp(now);
  const earthUp = isEarthUp(now);
  const refine = (pred, from, lo, hi) => {
    while (hi - lo > 30000) {
      const mid = Math.round((lo + hi) / 2);
      if (pred(evaluate(mid, app.ctx, app.config, { withDsn: false })) === from) lo = mid;
      else hi = mid;
    }
    return { ms: hi };
  };
  const fromScan = (arr, pred, from) => {
    if (i0 < 0 || i0 >= s.times.length - 1) return undefined;
    for (let i = Math.max(0, i0 + 1); i < s.times.length; i++) {
      if (!!arr[i] !== from) return refine(pred, from, Math.max(now.ms, s.times[i - 1]), s.times[i]);
    }
    return undefined;
  };
  let sun = fromScan(s.lit, isSunUp, sunUp);
  let earth = fromScan(s.los, isEarthUp, earthUp);
  const key = `${app.site.lat},${app.site.lon},${app.windowStartMs},${app.windowDays},${sunUp},${earthUp}`;
  if (sun === undefined || earth === undefined) {
    const c = app.eventsCache;
    const stale = (ev) => ev && ev.ms <= now.ms;
    if (app.eventsKey !== key || !c || now.ms < c.fromMs || stale(c.sun) || stale(c.earth)) {
      app.eventsCache = {
        fromMs: now.ms,
        sun: nextTransition(app.ctx, now.ms, isSunUp, app.config),
        earth: nextTransition(app.ctx, now.ms, isEarthUp, app.config),
      };
      app.eventsKey = key;
    }
    sun ??= app.eventsCache.sun;
    earth ??= app.eventsCache.earth;
  }
  return { sun, earth };
}

let lastUi = 0;
function updateNow(force = false) {
  if (!app.ctx) return;
  const now = evaluate(app.timeMs, app.ctx, app.config);
  app.scene?.setState(now.state, app.ctx);
  const t = performance.now();
  if (!force && t - lastUi < 90) return;
  lastUi = t;
  $('#datetime').value = toLocalInputValue(app.timeMs);
  renderNow($('#assessment'), { now, events: findEvents(now), config: app.config });
  timeline.update({
    scan: app.scan,
    now: app.timeMs,
    loadW: app.config.power.loadW,
    minClearanceDeg: app.config.comms.minClearanceDeg,
    targetMarginDb: app.config.comms.targetMarginDb,
  });
  app.lastNow = now;
}

function setTime(ms, { reanchor = false } = {}) {
  app.timeMs = ms;
  const end = app.windowStartMs + app.windowDays * 86400000;
  if (reanchor || ms < app.windowStartMs || ms > end) {
    app.windowStartMs = ms;
    recomputeWindow();
    history.replaceState(null, '', pageLink());
  } else updateNow();
}

// ------------------------------------------------------------------ playback
let lastFrame = 0;
function frame(t) {
  if (!app.playing) return;
  const dt = lastFrame ? Math.min(0.25, (t - lastFrame) / 1000) : 0;
  lastFrame = t;
  setTime(app.timeMs + dt * app.speed * 1000);
  requestAnimationFrame(frame);
}
function setPlaying(on) {
  app.playing = on;
  $('#playPause').textContent = on ? 'Pause' : 'Play';
  $('#playPause').setAttribute('aria-label', on ? 'Pause' : 'Play');
  lastFrame = 0;
  if (on) requestAnimationFrame(frame);
  else updateNow(true);
}

// ------------------------------------------------------------------ settings
function openSettings() {
  const f = $('#settingsForm');
  f.mode.innerHTML = Object.entries(PANEL_MODES).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  f.preset.innerHTML = Object.entries(RADIO_PRESETS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join('');
  const { power, comms } = app.config;
  f.mode.value = power.mode;
  f.areaM2.value = power.areaM2;
  f.efficiency.value = (power.efficiency * 100).toFixed(1);
  f.fixedAzDeg.value = power.fixedAzDeg;
  f.loadW.value = power.loadW;
  f.mastHeightM.value = app.config.mastHeightM;
  f.preset.value = comms.preset;
  f.dataRateKbps.value = comms.dataRateBps / 1000;
  f.minClearanceDeg.value = comms.minClearanceDeg;
  f.targetMarginDb.value = comms.targetMarginDb;
  f.ionToken.value = app.ionToken;
  $('#settings').showModal();
}
function applySettings() {
  const f = $('#settingsForm');
  const num = (el, fallback) => (Number.isFinite(Number(el.value)) && el.value !== '' ? Number(el.value) : fallback);
  const p = app.config.power;
  p.mode = f.mode.value;
  p.areaM2 = num(f.areaM2, p.areaM2);
  p.efficiency = num(f.efficiency, p.efficiency * 100) / 100;
  p.fixedAzDeg = num(f.fixedAzDeg, p.fixedAzDeg);
  p.loadW = num(f.loadW, p.loadW);
  app.config.mastHeightM = num(f.mastHeightM, app.config.mastHeightM);
  const c = app.config.comms;
  c.preset = f.preset.value;
  c.dataRateBps = num(f.dataRateKbps, c.dataRateBps / 1000) * 1000;
  c.minClearanceDeg = num(f.minClearanceDeg, c.minClearanceDeg);
  c.targetMarginDb = num(f.targetMarginDb, c.targetMarginDb);
  const token = f.ionToken.value.trim();
  const tokenChanged = token !== app.ionToken;
  app.ionToken = token;
  savePrefs();
  // Opened from Professional mode: hand the new settings back to it as well.
  if (app.proSession) {
    const snap = loadSession();
    if (snap) { snap.config = structuredClone(app.config); snap.savedAt = Date.now(); saveSession(snap); app.proSession = snap; }
  }
  selectSite(app.site);
  if (tokenChanged && token) app.scene?.enableIon(token).then(reportIon);
}
function reportIon(r) {
  if (!r.terrain) return;
  setStatus(`Cesium Moon Terrain loaded${r.artemis ? ' with the Artemis candidate landing regions' : ''}. Analysis still uses the bundled LOLA grids.`);
  $('#terrainBtn').hidden = false;
}

function syncWindowButtons() {
  document.querySelectorAll('[data-window]').forEach((b) => {
    const on = Number(b.dataset.window) === app.windowDays;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', String(on));
  });
}

// ------------------------------------------------------------------ narrow-screen sections
const isNarrow = () => window.matchMedia('(max-width: 860px)').matches;
function showPane(name) {
  document.body.dataset.pane = name;
  document.querySelectorAll('[data-pane-target]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.paneTarget === name)));
  requestAnimationFrame(() => {
    timeline.draw();
    updateNow(true);
  });
}

/** Apply a #site=…&t=…&w=… link to the running app (also used on hashchange). */
function applyHash(hash) {
  if (hash.w) {
    app.windowDays = hash.w;
    syncWindowButtons();
  }
  if (hash.t) app.timeMs = app.windowStartMs = hash.t;
  let site = hash.id ? app.sites.find((s) => s.id === hash.id) : null;
  if (!site && hash.site) site = { id: 'custom-link', name: `Custom point ${fmtLatLon(hash.site.lat, hash.site.lon, 2)}`, short: 'Custom point', ...hash.site, precision: 'custom' };
  return site;
}

// ------------------------------------------------------------------ wiring
const timeline = createTimeline($('#timeline'), { onScrub: (ms) => setTime(ms) });
function pickHandler(p) {
  if (p.site) return selectSite(p.site, { fly: false });
  const site = {
    id: `custom-${p.lat.toFixed(4)}-${p.lon.toFixed(4)}`,
    name: `Custom point ${fmtLatLon(p.lat, p.lon, 2)}`,
    short: 'Custom point',
    lat: p.lat,
    lon: p.lon,
    precision: 'custom',
  };
  selectSite(site);
}

function wire() {
  $('#datetime').addEventListener('change', () => {
    const ms = fromLocalInputValue($('#datetime').value);
    if (ms != null) setTime(ms, { reanchor: true });
  });
  const step = (ms) => setTime(app.timeMs + ms);
  $('#stepBackDay').addEventListener('click', () => step(-86400000));
  $('#stepBackHour').addEventListener('click', () => step(-3600000));
  $('#stepFwdHour').addEventListener('click', () => step(3600000));
  $('#stepFwdDay').addEventListener('click', () => step(86400000));
  $('#playPause').addEventListener('click', () => setPlaying(!app.playing));
  $('#speed').addEventListener('change', () => (app.speed = Number($('#speed').value)));
  $('#nowBtn').addEventListener('click', () => setTime(Math.floor(Date.now() / 60000) * 60000, { reanchor: true }));
  $('#settingsBtn').addEventListener('click', openSettings);
  // Apply on submit (synchronous) rather than on the dialog's later 'close' event.
  $('#settingsForm').addEventListener('submit', (e) => {
    if (e.submitter?.value === 'save') applySettings();
  });
  document.querySelectorAll('[data-window]').forEach((b) =>
    b.addEventListener('click', () => {
      app.windowDays = Number(b.dataset.window);
      syncWindowButtons();
      if (app.timeMs < app.windowStartMs || app.timeMs >= app.windowStartMs + app.windowDays * 86400000) app.windowStartMs = app.timeMs;
      recomputeWindow();
      history.replaceState(null, '', pageLink());
    }),
  );
  document.querySelectorAll('[data-pane-target]').forEach((b) => b.addEventListener('click', () => showPane(b.dataset.paneTarget)));
  // Back to Professional: with its saved plan if there is one, at the spot you moved to.
  $('a.mode-link').addEventListener('click', (e) => {
    const snap = app.proSession && loadSession();
    if (!snap) {
      const p = new URLSearchParams(new URL(scenarioLink()).hash.slice(1));
      e.currentTarget.href = `./#pro&${p.toString()}`;
      return;
    }
    if (snap.site.lat === app.site.lat && snap.site.lon === app.site.lon) return;
    const { id, name, short, lat, lon, group = 'computed' } = app.site;
    saveSession({ ...snap, site: { id, name, short, lat, lon, group }, savedAt: Date.now() });
  });
  window.addEventListener('hashchange', () => {
    const hash = readHash();
    if (!hash.site && !hash.id && !hash.t && !hash.w) {
      history.replaceState(null, '', pageLink());
      return;
    }
    const site = applyHash(hash);
    if (site) selectSite(site, { fly: true });
    else {
      if (app.timeMs < app.windowStartMs || app.timeMs >= app.windowStartMs + app.windowDays * 86400000) app.windowStartMs = app.timeMs;
      recomputeWindow();
      history.replaceState(null, '', pageLink());
    }
  });
  // "Skip to results" moves focus without changing the scenario URL.
  $('.skip-link').addEventListener('click', (e) => {
    e.preventDefault();
    if (isNarrow()) showPane('results');
    $('#assessment').focus();
  });
  // Cancel closes the settings without applying; Apply is the form's only submit button,
  // so Enter in any field applies the settings.
  $('#settingsCancel').addEventListener('click', () => $('#settings').close('cancel'));
  $('#viewSystem').addEventListener('click', () => app.scene?.earthMoonView());
  bindEfficientButton($('#efficientBtn'));
  $('#themeBtn')?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('lsp.theme', next); } catch {}
    $('#themeBtn').textContent = next === 'dark' ? '☀︎' : '☾';
    recomputeWindow(); // canvases read the colour tokens when they draw
  });
  $('#themeBtn') && ($('#themeBtn').textContent = document.documentElement.dataset.theme === 'dark' ? '☀︎' : '☾');
  {
    const steps = [1, 3, 6];
    let k = 0;
    $('#reliefBtn')?.addEventListener('click', (e) => {
      k = (k + 1) % steps.length;
      app.scene?.setTerrainExaggeration(steps[k]);
      e.currentTarget.textContent = `Relief ×${steps[k]}`;
      e.currentTarget.setAttribute('aria-pressed', String(steps[k] > 1));
    });
  }
  $('#viewOverview').addEventListener('click', () => app.scene?.overview());
  $('#viewPole').addEventListener('click', () => app.scene?.southPole());
  $('#viewSite').addEventListener('click', () => app.scene?.flyToSite(app.site));
  $('#viewStandSun').addEventListener('click', () => app.lastNow && app.scene?.siteView(app.ctx, app.lastNow.sun.az, Math.max(0, app.lastNow.sun.el)));
  $('#viewStandEarth').addEventListener('click', () => app.lastNow && app.scene?.siteView(app.ctx, app.lastNow.earth.az, Math.max(0, app.lastNow.earth.el)));
  $('#lightingBtn').addEventListener('click', () => {
    const real = $('#lightingBtn').getAttribute('aria-pressed') !== 'true';
    $('#lightingBtn').setAttribute('aria-pressed', String(real));
    $('#lightingBtn').textContent = real ? 'Real sunlight' : 'Even lighting';
    app.scene?.setLighting(real ? 'real' : 'flat');
  });
  $('#terrainBtn').addEventListener('click', () => {
    const ion = $('#terrainBtn').getAttribute('aria-pressed') !== 'true';
    $('#terrainBtn').setAttribute('aria-pressed', String(ion));
    $('#terrainBtn').textContent = ion ? 'Terrain: Cesium ion' : 'Terrain: bundled LOLA';
    app.scene?.setIonTerrainVisible(ion);
  });
  window.addEventListener('keydown', (e) => {
    // Leave keys to the focused control: buttons need Space, tabs and the
    // timeline slider need the arrow keys.
    if (e.target.closest('input, select, textarea, dialog, button, a, [role="tab"], [role="slider"], canvas, [popover]')) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space') {
      e.preventDefault();
      setPlaying(!app.playing);
    } else if (e.code === 'ArrowRight') step(e.shiftKey ? 86400000 : 3600000);
    else if (e.code === 'ArrowLeft') step(e.shiftKey ? -86400000 : -3600000);
  });
  let resizeT;
  window.addEventListener('resize', () => {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      timeline.draw();
      updateNow(true);
    }, 120);
  });
}

async function boot() {
  window.lunarApp = app; // handy for demos, debugging and the browser tests
  loadPrefs();
  wire();
  app.fromPro = new URLSearchParams(location.hash.slice(1)).get('from') === 'pro';
  // Same spacecraft settings as the Professional plan that opened this page, so
  // both pages show the same power, battery and radio numbers.
  app.proSession = app.fromPro ? loadSession() : null;
  if (app.proSession?.config) mergeConfig(app.config, app.proSession.config);
  $('#assessment').innerHTML = '<div class="empty">Loading…</div>';
  // The terrain grids (14.5 MB) download together, in the background. Listed sites
  // have precomputed skylines, so their numbers show first (a 4G phone waited ~18 s
  // for them before; docs/PERFORMANCE.md); the 3D terrain and any custom point's
  // skyline follow when the grids arrive.
  const terrainReady = Promise.all([
    loadTerrain(DATA).catch((err) => { setStatus(`Terrain grids failed to load (${err.message}); horizons fall back to a bare sphere`); return null; }),
    loadGlobalDem(DATA).catch(() => null), // whole-Moon LOLA where the polar grids end
  ]).then(([t, g]) => { if (t) t.global = g; return t; });
  try {
    const res = await fetch(`${DATA}/sp_illum_2027.json`);
    if (res.ok) {
      app.illum = await res.json();
      app.illum.best.slice(0, 3).forEach((b, i) => {
        if (app.sites.some((s) => surfaceDistance(s.lat, s.lon, b.lat, b.lon) < 2500)) return;
        app.sites.splice(CURATED_COMPUTED.length + i, 0, {
          id: `best-${i}`,
          name: `Best-lit cell #${i + 1} (1 km map, 2027)`,
          short: `Best-lit #${i + 1}`,
          group: 'computed',
          lat: b.lat,
          lon: b.lon,
          precision: 'computed',
          note: `One of the best-lit cells in this tool's 1 km map for 2027: on average ${Math.round(b.illum * 100)}% of the solar disk was above the terrain, and Earth's centre was above it ${Math.round(b.earth * 100)}% of the time. The window summary counts any part of the disk, so it reads higher.`,
        });
      });
    }
  } catch {
    /* overlay is optional */
  }

  // A link names a curated site by id; a custom point travels as coordinates only.
  // Read before anything rewrites the URL (scenarioLink() has no drive part).
  const driveParam = new URLSearchParams(location.hash.slice(1)).get('drive');
  let initial = applyHash(readHash());
  syncWindowButtons();
  initial ??= app.sites.find((s) => s.id === 'ridge') ?? app.sites[0];

  // Analysis first, so the panel is useful even while the terrain and WebGL load.
  selectSite(initial);
  setStatus('Loading LOLA terrain for the 3D view…');
  app.terrain = await terrainReady;
  if (app.terrain) {
    // Same site again with the full grids (custom points get their real skyline).
    selectSite(app.site);
    setStatus('LOLA terrain loaded');
  }

  try {
    app.scene = await createMoonScene($('#cesium'), { terrain: app.terrain, onPick: pickHandler, onStatus: setStatus });
    app.scene.setSites(app.sites);
    app.scene.setSelected(app.site);
    refreshBestSpots();
    app.scene.overview();
    // A drive planned in Professional mode (step 5): draw it and offer the replay.
    if (driveParam && app.terrain) {
      const replay = createDriveReplay({ app, getScene: () => app.scene, setTime, setStatus, dataUrl: DATA, host: $('#cesium').parentElement });
      setTimeout(() => replay.load(driveParam).then((ok) => { if (!ok) app.scene.flyToSite(app.site); }), 1200);
    } else setTimeout(() => app.scene.flyToSite(app.site), 2300);
    updateNow(true);
    const ionToken = app.ionToken || import.meta.env.VITE_CESIUM_ION_TOKEN || '';
    if (ionToken) app.scene.enableIon(ionToken).then(reportIon);
  } catch (err) {
    console.error('3D scene failed:', err?.message, err?.stack);
    const box = document.createElement('div');
    box.className = 'no-3d';
    box.innerHTML = '<b>This device can’t show the 3D view.</b><p>The numbers and the timeline here still work. Professional has a flat south-pole map.</p>';
    $('#cesium').replaceChildren(box);
  }
}

boot();
