import './labs.css';
import '../ui/efficient.css';
import { bindEfficientButton } from '../ui/motion.js';
import { mountDiscovery, missionStars, missionDone, clearMissionProgress } from './challenge.js';
import { SOLAR_MISSION, HORIZON_MISSION, MONTHS } from './missions.js';
import { COMMS_MISSION, BATTERY_MISSION, ROCKET_MISSION } from './extraMissions.js';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/700.css';

import sites from '../data/sites.js';
import { icon } from '../experience/icons.js';
import { clamp } from '../core/constants.js';
import { PANEL_MODES, SOLAR_CONSTANT_W_M2, DEFAULT_POWER_CONFIG, incidenceCos, solarPower, simulateBattery } from '../core/power.js';
import { prepareSite, scanWindow, evaluate, DEFAULT_CONFIG } from '../core/analysis.js';
import { horizonAt } from '../core/horizon.js';
import { RADIO_PRESETS, DEFAULT_COMMS_CONFIG } from '../core/comms.js';
import { planFlight, flightPath, phaseTimes, siteDirection, ROUTES, LAUNCH_SITES } from '../core/flight.js';
import { flightTimeline } from '../experience/flightPacing.js';
import { labGravity, labThermal, labEclipse, labRover, labCrater, labTides, labIsru } from './extraLabs.js';
import { hasWebGL, showNoWebGL, noScene } from '../ui/webgl.js';
import { createSolar3D } from './solar3d.js';
import { populateStudioThumbs } from './thumb3d.js';
import { createHorizon3D, createComms3D, createBattery3D } from './extra3d.js';
import {
  renderHub,
  mountViewportChrome,
  mountDataLogger,
  renderMetadataBlock,
  renderEasyRead,
  renderPracticalGuide,
  applyProgressiveDisclosure,
  getLabSpeed,
} from './layers.js';
import { renderQuiz, renderKeyCards } from './studyLoop.js';
import { playLabSound } from './soundKit.js';

const DAY = 86400000;
const BASE_MS = Date.UTC(2027, 2, 1, 12);
const JAN_MS = Date.UTC(2027, 0, 1, 12);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function resolveTheme(mode) {
  if (mode === 'system') {
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return mode === 'light' ? 'light' : 'dark';
}

function applyTheme(mode) {
  const actual = resolveTheme(mode);
  document.documentElement.dataset.theme = actual;
  document.documentElement.dataset.themeMode = mode;
  try { localStorage.setItem('lsp.themeMode', mode); localStorage.setItem('lsp.theme', actual); } catch {}
  document.querySelectorAll('[data-theme-mode]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.themeMode === mode);
  });
}
applyTheme((() => { try { return localStorage.getItem('lsp.themeMode') || localStorage.getItem('lsp.theme') || 'dark'; } catch { return 'dark'; } })());

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const LAB_SITES = ['ridge', 'shackleton', 'a3-mp', 'a3-cb', 'a11', 'ce4'].map((id) => sites.find((s) => s.id === id)).filter(Boolean);

const STARS_SVG = Array.from({ length: 48 }, (_, i) => {
  const h1 = Math.abs(Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1;
  const h2 = Math.abs(Math.sin(i * 93.989 + 67.345) * 24634.6345) % 1;
  const x = (h1 * 688 + 6).toFixed(1);
  const y = (h2 * 165 + 6).toFixed(1);
  const r = i % 5 === 0 ? 1.4 : i % 2 === 0 ? 1.0 : 0.7;
  const o = (0.25 + (i % 7) * 0.08).toFixed(2);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#e2e8f0" opacity="${o}"/>`;
}).join('');

const THUMB_STARS = Array.from({ length: 24 }, (_, i) => {
  const h1 = Math.abs(Math.sin(i * 19.13 + 31.7) * 19384.23) % 1;
  const h2 = Math.abs(Math.sin(i * 71.7 + 11.3) * 31847.91) % 1;
  const x = (h1 * 230 + 5).toFixed(1);
  const y = (h2 * 85 + 4).toFixed(1);
  const r = i % 4 === 0 ? 1.1 : 0.7;
  const o = (0.3 + (i % 6) * 0.09).toFixed(2);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="#e2e8f0" opacity="${o}"/>`;
}).join('');

// =============================================================================
// LAB 1 (Prototype): Solar Power & Panel Geometry
// =============================================================================
function labSolar() {
  const def = {
    latDeg: -89,
    mode: 'horizontal',
    areaM2: 1.5,
    effPct: 29,
    sunAzDeg: 0,
    compareGhost: true,
    playing: false,
    prevCfg: null,
  };
  const s = { ...def };
  let raf = 0;
  let solar3d = null;

  const sunElForLat = (latDeg, azDeg) => {
    const maxEl = clamp(90 - Math.abs(latDeg) + 1.5, 1.5, 90);
    if (Math.abs(latDeg) > 75) return 1.5 * Math.cos((azDeg * Math.PI) / 180);
    return maxEl * Math.sin((azDeg * Math.PI) / 180);
  };

  const snapCfg = () => ({
    latDeg: s.latDeg,
    mode: s.mode,
    areaM2: s.areaM2,
    effPct: s.effPct,
  });

  const cycleAvg = (cfgObj) => {
    const c = { ...DEFAULT_POWER_CONFIG, mode: cfgObj.mode, areaM2: cfgObj.areaM2, efficiency: cfgObj.effPct / 100, fixedAzDeg: 0 };
    let sum = 0, n = 0;
    for (let a = 0; a < 360; a += 5) {
      const e = sunElForLat(cfgObj.latDeg, a);
      sum += e > -0.25 ? solarPower({ sunElDeg: Math.max(0, e), sunAzDeg: a, horizonElDeg: -2, sunDistM: 149597870700 }, c).watts : 0;
      n++;
    }
    return sum / n;
  };

  return {
    id: 'solar',
    state: s,
    mission: SOLAR_MISSION,
    category: 'energy',
    level: 'High School',
    time: '10 min',
    kicker: 'Lab 1 · Energy & Geometry',
    title: 'Solar Power & Panel Geometry',
    sub: 'Compare side elevation and top-down Sun angle to see why polar landers need upright tracking wings while Apollo used flat panels.',
    notebookCols: ['Lat (°)', 'Mode', 'Area (m²)', 'Power (W)', 'Avg (W)'],
    defaultPlot: [0, 3],
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Side View, Top Compass & 360° Curve', body: 'Top-left: side view showing the Sun angle vs. panel normal (⊥). Top-right: overhead compass showing the Sun orbiting 360° around the lander. Bottom: full-day power curve with your previous try as a dashed ghost.', why: 'At the South Pole the Sun stays ~1.5° above the horizon, grazing across a flat roof. Standing the panel upright turns a 3% catch into 100%!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Sweep the Sun', body: 'Press Sweep Sun (or drag the slider) to watch the Sun orbit around the compass and see when a fixed panel goes dark.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Angle, Output & Cycle Average', body: 'Watch how cos(θ) drops to near 0% on grazing rays and climbs to 100% head-on.', mood: 'think' },
      { target: '.lb-controls', title: 'Compare Setups Freely', body: 'Switch orientation or slide Latitude between −90° S (Pole) and 0° (Equator) — your previous curve stays dashed on the chart so you can see why it changed!', mood: 'happy' },
      { target: '.lb-mission', title: '3 Discovery Challenges', body: 'Work through the 3 challenges or switch to Free Play anytime.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tReg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient><linearGradient id="tFoil1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcd34d"/><stop offset="60%" stop-color="#d97706"/><stop offset="100%" stop-color="#92400e"/></linearGradient><radialGradient id="tSun1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="35%" stop-color="#ffb300" stop-opacity="0.8"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky1)"/>${THUMB_STARS}<path d="M0 96 L45 87 L98 94 L152 84 L205 93 L240 88 L240 120 L0 120 Z" fill="#131b2e"/><circle cx="186" cy="34" r="28" fill="url(#tSun1)"/><circle cx="186" cy="34" r="7" fill="#fef08a"/><g stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55"><line x1="186" y1="34" x2="108" y2="70"/><line x1="186" y1="26" x2="88" y2="66"/></g><path d="M0 98 Q120 88 240 98 L240 120 L0 120 Z" fill="url(#tReg1)" stroke="rgba(148,163,184,0.22)"/><g stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round"><line x1="100" y1="90" x2="93" y2="99"/><line x1="116" y1="90" x2="123" y2="99"/></g><polygon points="97,79 119,79 121,91 95,91" fill="url(#tFoil1)"/><line x1="108" y1="79" x2="108" y2="70" stroke="#cbd5e1" stroke-width="2"/><line x1="86" y1="65" x2="130" y2="75" stroke="#0284c7" stroke-width="5.5" stroke-linecap="round"/><line x1="86" y1="65" x2="130" y2="75" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/></svg>`,
    formula: 'P = I₀ · cos(θ_incidence) · A · η   (I₀ = 1361 W/m² at 1 AU)',
    citations: [
      'Total Solar Irradiance I₀ = 1361 W/m² at 1 AU — <a href="https://lasp.colorado.edu/sorce/" target="_blank" rel="noopener">Kopp &amp; Lean (2011), SORCE/TIM</a>.',
      'Lunar axial obliquity 1.54° relative to the ecliptic — <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a>.',
      'Cosine incidence model in <code>src/core/power.js</code>.',
    ],
    reset: () => {
      cancelAnimationFrame(raf);
      Object.assign(s, def);
      s.prevCfg = null;
    },
    onChallengeSwitch: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      s.prevCfg = null;
    },
    cleanup: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      solar3d?.dispose?.();
      solar3d = null;
    },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host" data-3d-host hidden>
            <span class="lb-3d-badge" data-3d-badge></span>
            <svg viewBox="0 0 176 176" class="lb-solar-compass" data-solar-compass role="img" aria-label="Top-down Sun orbit azimuth compass"></svg>
          </div>
          <svg viewBox="0 0 700 205" data-svg class="lb-2d-chart" role="img" aria-label="Power across 360 degree Sun cycle"></svg>
          <div class="lb-2d-alt" data-2d-alt hidden>
            <svg viewBox="0 0 700 355" data-svg-alt role="img" aria-label="Sun angle side view, top compass, and 360 degree power curve"></svg>
          </div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Sweep Sun</span></button>
          <input type="range" min="0" max="355" step="5" value="${s.sunAzDeg}" data-scrub aria-label="Sun azimuth">
          <span data-az-lbl>Az ${s.sunAzDeg}°</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Sun height</small><b data-v="el"></b></div>
          <div class="lb-stat" data-st="cos"><small>Direct hit · cos(θ)</small><b data-v="cos"></b></div>
          <div class="lb-stat" data-st="w"><small>Power now · Day avg</small><b data-v="w"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="mode">
          <div class="lb-field-top"><span>Solar panel orientation</span></div>
          <div class="lb-seg lb-seg-4" data-seg="mode">
            ${[['horizontal', 'Horizontal', 'Horizontal (flat roof)'], ['fixed_vertical', 'Vertical', 'Fixed vertical panel (0° Az)'], ['vertical_tracking', '1-axis', 'Vertical tracking (follows azimuth)'], ['two_axis', 'Two-axis', 'Two-axis gimbal (tracks azimuth + elevation)']].map(([k, lbl, tip]) => `<button type="button" data-val="${k}" title="${tip}" class="${s.mode === k ? 'is-on' : ''}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="lat">
          <div class="lb-field-top"><label for="l1Lat">Landing latitude</label><output data-o="lat"></output></div>
          <input id="l1Lat" type="range" min="-90" max="0" step="1" value="${s.latDeg}">
        </div>
        <div class="lb-field" data-ctl="area">
          <div class="lb-field-top"><label for="l1Area">Panel area (m²)</label><output data-o="area"></output></div>
          <input id="l1Area" type="range" min="0.5" max="6" step="0.5" value="${s.areaM2}">
        </div>
        <div class="lb-field" data-ctl="eff">
          <div class="lb-field-top"><label for="l1Eff">Solar cell efficiency (%)</label><output data-o="eff"></output></div>
          <input id="l1Eff" type="range" min="10" max="40" step="1" value="${s.effPct}">
        </div>
        <div class="lb-toggle-row">
          <label class="lb-toggle" data-ctl="ghost"><input type="checkbox" id="l1Ghost" ${s.compareGhost ? 'checked' : ''}> Compare vs. previous try</label>
          <button type="button" class="lb-btn" data-pin-ghost style="padding:5px 10px;font-size:11.5px">Pin current as ghost</button>
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const compassEl = stage.querySelector('[data-solar-compass]');

      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        solar3d = createSolar3D(host3d);
        stage.__vpTarget = solar3d;
      }

      const applyChange = (fn) => {
        const before = snapCfg();
        fn();
        const after = snapCfg();
        if (before.mode !== after.mode || before.latDeg !== after.latDeg || before.areaM2 !== after.areaM2) {
          s.prevCfg = before;
        }
        update();
      };

      const update = () => {
        const sunEl = sunElForLat(s.latDeg, s.sunAzDeg);
        const lit = sunEl > -0.25;
        const cfg = (c) => ({ ...DEFAULT_POWER_CONFIG, mode: c.mode, areaM2: c.areaM2, efficiency: c.effPct / 100, fixedAzDeg: 0 });
        const curCfg = snapCfg();
        const cos = lit ? incidenceCos(s.mode, Math.max(0, sunEl), s.sunAzDeg, 0) : 0;
        const p = lit ? solarPower({ sunElDeg: Math.max(0, sunEl), sunAzDeg: s.sunAzDeg, horizonElDeg: -2, sunDistM: 149597870700 }, cfg(curCfg)) : { watts: 0 };
        const avgW = cycleAvg(curCfg);
        const thetaDeg = Math.round((Math.acos(clamp(cos, 0, 1)) * 180) / Math.PI);

        ctrl.querySelector('[data-o="lat"]').textContent = `${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'Eq' : 'S'}`;
        ctrl.querySelector('[data-o="area"]').textContent = `${s.areaM2.toFixed(1)} m²`;
        ctrl.querySelector('[data-o="eff"]').textContent = `${s.effPct}%`;
        stage.querySelector('[data-az-lbl]').textContent = `Az ${Math.round(s.sunAzDeg)}°`;
        scrub.value = s.sunAzDeg;

        stage.querySelector('[data-v="el"]').textContent = `${sunEl.toFixed(1)}°`;
        stage.querySelector('[data-v="cos"]').textContent = lit ? `${(cos * 100).toFixed(0)}% (θ=${thetaDeg}°)` : '0% (dark)';
        stage.querySelector('[data-v="w"]').textContent = `${Math.round(p.watts)} W · ${Math.round(avgW)} W avg`;
        stage.querySelector('[data-st="cos"]').className = `lb-stat ${cos >= 0.7 ? 'is-ok' : cos >= 0.2 ? 'is-warn' : 'is-bad'}`;
        stage.querySelector('[data-st="w"]').className = `lb-stat ${p.watts >= 350 ? 'is-ok' : p.watts >= 120 ? 'is-warn' : 'is-bad'}`;

        // Full-width bottom 360° power curve (3D mode) + full 2D schematic fallback (2D / Efficient mode)
        const svgChart = stage.querySelector('[data-svg]');
        const svgAlt = stage.querySelector('[data-svg-alt]');
        const cx = 205, gy = 166;
        const visEl = clamp(sunEl, -12, 90);
        const rad = (visEl * Math.PI) / 180;
        const sunSide = Math.cos((s.sunAzDeg * Math.PI) / 180) >= 0 ? 1 : -1;
        const sx = cx + sunSide * Math.cos(rad) * 145, sy = gy - Math.sin(rad) * 124;

        const panelAngle = s.mode === 'horizontal' ? 0 : s.mode === 'two_axis' ? 90 - Math.max(0, sunEl) : 90;
        const pRad = (panelAngle * Math.PI) / 180;
        const halfWing = 15 + s.areaM2 * 5.2;
        const pcx = cx, pcy = gy - 44;
        const px1 = pcx - Math.cos(pRad) * halfWing, py1 = pcy - Math.sin(pRad) * halfWing;
        const px2 = pcx + Math.cos(pRad) * halfWing, py2 = pcy + Math.sin(pRad) * halfWing;

        const nSide = s.mode === 'fixed_vertical' ? 1 : sunSide;
        const nAngle = s.mode === 'horizontal' ? 90 : s.mode === 'two_axis' ? Math.max(0, sunEl) : 0;
        const nRad = (nAngle * Math.PI) / 180;
        const nx = pcx + nSide * Math.cos(nRad) * 44, ny = pcy - Math.sin(nRad) * 44;
        const sunRayDx = sx - pcx, sunRayDy = sy - pcy;
        const sunRayLen = Math.hypot(sunRayDx, sunRayDy) || 1;
        const ux = pcx + (sunRayDx / sunRayLen) * 50, uy = pcy + (sunRayDy / sunRayLen) * 50;

        const angleColor = !lit ? '#64748b' : cos >= 0.7 ? '#4ade80' : cos >= 0.2 ? '#fbbf24' : '#ff6961';
        const angleBadge = !lit
          ? 'Below horizon'
          : cos <= 0.01 && s.mode === 'fixed_vertical'
            ? 'Sun behind fixed panel · 0%'
            : `θ = ${thetaDeg}° · ${Math.round(cos * 100)}% hit`;

        const azRad = ((s.sunAzDeg - 90) * Math.PI) / 180;
        const pYawDeg = (s.mode === 'vertical_tracking' || s.mode === 'two_axis') ? s.sunAzDeg : 0;
        const pYawRad = (pYawDeg * Math.PI) / 180;

        const renderCompassBody = (ox, oy, oR) => {
          const sunOx = ox + Math.cos(azRad) * oR, sunOy = oy + Math.sin(azRad) * oR;
          const halfBar = Math.round(oR * 0.31);
          const wx1 = ox - Math.cos(pYawRad) * halfBar, wy1 = oy - Math.sin(pYawRad) * halfBar;
          const wx2 = ox + Math.cos(pYawRad) * halfBar, wy2 = oy + Math.sin(pYawRad) * halfBar;
          const lookX = ox + Math.sin(pYawRad) * Math.round(oR * 0.24);
          const lookY = oy - Math.cos(pYawRad) * Math.round(oR * 0.24);
          return `
            <circle cx="${ox}" cy="${oy}" r="${oR}" fill="none" stroke="rgba(255,255,255,0.16)" stroke-dasharray="4 3"/>
            <text x="${ox}" y="${oy - oR - 5}" text-anchor="middle" fill="#94a3b8" font-size="9">0°</text>
            <text x="${ox + oR + 10}" y="${oy + 3}" text-anchor="middle" fill="#64748b" font-size="9">90°</text>
            <text x="${ox}" y="${oy + oR + 11}" text-anchor="middle" fill="#64748b" font-size="9">180°</text>
            <text x="${ox - oR - 12}" y="${oy + 3}" text-anchor="middle" fill="#64748b" font-size="9">270°</text>
            <line x1="${ox}" y1="${oy}" x2="${sunOx.toFixed(1)}" y2="${sunOy.toFixed(1)}" stroke="#fbbf24" stroke-width="1.3" stroke-dasharray="3 3" opacity="${lit ? 0.7 : 0.22}"/>
            <circle cx="${sunOx.toFixed(1)}" cy="${sunOy.toFixed(1)}" r="6.5" fill="${lit ? '#fef08a' : '#78350f'}" stroke="#f59e0b" stroke-width="1.2"/>
            ${s.mode === 'horizontal'
              ? `<rect x="${ox - 12}" y="${oy - 12}" width="24" height="24" rx="4" fill="#0284c7" stroke="#38bdf8" stroke-width="1.8"/><text x="${ox}" y="${oy + 3}" text-anchor="middle" fill="#e0f2fe" font-size="8" font-weight="700">FLAT</text>`
              : `<line x1="${wx1.toFixed(1)}" y1="${wy1.toFixed(1)}" x2="${wx2.toFixed(1)}" y2="${wy2.toFixed(1)}" stroke="#475569" stroke-width="7" stroke-linecap="round"/>
                 <line x1="${wx1.toFixed(1)}" y1="${wy1.toFixed(1)}" x2="${wx2.toFixed(1)}" y2="${wy2.toFixed(1)}" stroke="#38bdf8" stroke-width="3.5" stroke-linecap="round"/>
                 <line x1="${ox}" y1="${oy}" x2="${lookX.toFixed(1)}" y2="${lookY.toFixed(1)}" stroke="#38bdf8" stroke-width="2" stroke-linecap="round"/>
                 <circle cx="${ox}" cy="${oy}" r="4.2" fill="#fbbf24"/>`}`;
        };

        const peakMax = Math.round(Math.max(600, s.areaM2 * (s.effPct / 100) * SOLAR_CONSTANT_W_M2 * 1.15));
        const prevAvg = s.prevCfg ? cycleAvg(s.prevCfg) : null;
        const prevLabel = s.prevCfg ? `${PANEL_MODES[s.prevCfg.mode].label.split(',')[0]} · ${Math.abs(s.prevCfg.latDeg)}° (${Math.round(prevAvg)} W avg)` : '';
        const makeCurveSvg = (cL, cR, cT, cB, uid) => {
          const curveFor = (c, closeArea = false) => {
            const pc = cfg(c);
            let d = '';
            for (let a = 0; a <= 360; a += 5) {
              const e = sunElForLat(c.latDeg, a);
              const w = e > -0.25 ? solarPower({ sunElDeg: Math.max(0, e), sunAzDeg: a, horizonElDeg: -2, sunDistM: 149597870700 }, pc).watts : 0;
              const px = cL + (a / 360) * (cR - cL);
              const py = cB - (w / peakMax) * (cB - cT - 6);
              d += `${a === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)} `;
            }
            if (closeArea) d += `L${cR} ${cB} L${cL} ${cB} Z`;
            return d;
          };
          const curX = cL + (s.sunAzDeg / 360) * (cR - cL);
          const curY = cB - (p.watts / peakMax) * (cB - cT - 6);
          return `
            <text x="${cL}" y="${cT - 12}" fill="#cbd5e1" font-size="11.5" font-weight="600">Power across 360° Sun cycle</text>
            <text x="${cR}" y="${cT - 12}" text-anchor="end" fill="#94a3b8" font-size="10.5"><tspan fill="#38bdf8">● Current (${Math.round(avgW)} W avg)</tspan>${s.compareGhost && s.prevCfg ? `  <tspan fill="#f97316">--- Prev: ${esc(prevLabel)}</tspan>` : ''}</text>
            <rect x="${cL}" y="${cT}" width="${cR - cL}" height="${cB - cT}" fill="#0c1220" stroke="rgba(255,255,255,0.1)" rx="8"/>
            <line x1="${cL}" y1="${(cT + cB) / 2}" x2="${cR}" y2="${(cT + cB) / 2}" stroke="rgba(255,255,255,0.06)"/>
            <text x="${cL - 6}" y="${cT + 10}" text-anchor="end" fill="#64748b" font-size="9.5">${peakMax}W</text>
            <text x="${cL - 6}" y="${cB}" text-anchor="end" fill="#64748b" font-size="9.5">0W</text>
            <path d="${curveFor(curCfg, true)}" fill="url(#${uid})"/>
            ${s.compareGhost && s.prevCfg ? `<path d="${curveFor(s.prevCfg)}" fill="none" stroke="#f97316" stroke-width="1.8" stroke-dasharray="5 4" opacity="0.9"/>` : ''}
            <path d="${curveFor(curCfg)}" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
            <line x1="${curX.toFixed(1)}" y1="${cT}" x2="${curX.toFixed(1)}" y2="${cB}" stroke="#fbbf24" stroke-width="1.5" opacity="0.8"/>
            <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.5" fill="#fbbf24" stroke="#070a12" stroke-width="1.5"/>
            <text x="${cL}" y="${cB + 15}" fill="#94a3b8" font-size="10">0°</text>
            <text x="${(cL + cR) / 2}" y="${cB + 15}" text-anchor="middle" fill="#94a3b8" font-size="10">180° (Sun Azimuth)</text>
            <text x="${cR}" y="${cB + 15}" text-anchor="end" fill="#94a3b8" font-size="10">360°</text>`;
        };

        if (svgChart) {
          svgChart.innerHTML = `
            <defs>
              <linearGradient id="lbArea1Chart" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/></linearGradient>
            </defs>
            <rect width="700" height="205" fill="#070a12"/>
            ${makeCurveSvg(54, 676, 36, 174, 'lbArea1Chart')}`;
        }

        if (compassEl) {
          compassEl.innerHTML = `
            <text x="88" y="18" text-anchor="middle" fill="#cbd5e1" font-size="10" font-weight="650">Sun Orbit (Az)</text>
            ${renderCompassBody(88, 90, 52)}
            <text x="88" y="166" text-anchor="middle" fill="#94a3b8" font-size="9">${s.mode === 'fixed_vertical' ? 'Locked 0°' : s.mode === 'horizontal' ? 'Flat deck' : 'Faces Sun'}</text>`;
        }

        if (svgAlt) {
          const shadowLen = lit ? clamp(38 / Math.max(0.18, Math.sin(Math.max(0.08, rad))), 14, 120) : 0;
          svgAlt.innerHTML = `
            <defs>
              <linearGradient id="lbSky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
              <linearGradient id="lbReg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient>
              <linearGradient id="lbFoil" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcd34d"/><stop offset="55%" stop-color="#d97706"/><stop offset="100%" stop-color="#92400e"/></linearGradient>
              <radialGradient id="lbSunGlow"><stop offset="0%" stop-color="#fffbeb"/><stop offset="25%" stop-color="#ffb300" stop-opacity="0.85"/><stop offset="60%" stop-color="#f59e0b" stop-opacity="0.22"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
              <linearGradient id="lbArea1Alt" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/></linearGradient>
              <clipPath id="lbSkyClip1"><rect x="0" y="0" width="452" height="202"/></clipPath>
            </defs>
            <rect width="700" height="355" fill="#070a12"/>
            <g clip-path="url(#lbSkyClip1)">
              <rect width="452" height="202" fill="url(#lbSky1)"/>
              ${STARS_SVG}
              <path d="M0 164 L95 152 L175 160 L265 148 L360 158 L452 150 L452 202 L0 202 Z" fill="#131b2e"/>
              ${lit ? `
                <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="42" fill="url(#lbSunGlow)"/>
                <g stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="5 5" opacity="${(0.28 + cos * 0.55).toFixed(2)}">
                  <line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${pcx}" y2="${pcy}"/>
                  <line x1="${sx.toFixed(1)}" y1="${(sy - 10).toFixed(1)}" x2="${px1.toFixed(1)}" y2="${py1.toFixed(1)}"/>
                  <line x1="${sx.toFixed(1)}" y1="${(sy + 10).toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}"/>
                </g>` : ''}
              <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="9" fill="${lit ? '#fef08a' : '#78350f'}" opacity="${lit ? 1 : 0.45}"/>
              <path d="M0 ${gy} Q 226 ${gy - 10} 452 ${gy} L452 202 L0 202 Z" fill="url(#lbReg1)" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
              ${lit ? `<polygon points="${cx - 14},${gy} ${cx + 14},${gy} ${(cx - shadowLen).toFixed(1)},${gy + 7} ${(cx - shadowLen - 16).toFixed(1)},${gy + 7}" fill="rgba(2,6,23,0.65)"/>` : ''}
              <g stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round">
                <line x1="${cx - 11}" y1="${gy - 12}" x2="${cx - 21}" y2="${gy + 1}"/>
                <line x1="${cx + 11}" y1="${gy - 12}" x2="${cx + 21}" y2="${gy + 1}"/>
                <line x1="${cx - 25}" y1="${gy + 1}" x2="${cx - 17}" y2="${gy + 1}" stroke-width="3"/>
                <line x1="${cx + 17}" y1="${gy + 1}" x2="${cx + 25}" y2="${gy + 1}" stroke-width="3"/>
              </g>
              <polygon points="${cx - 7},${gy - 8} ${cx + 7},${gy - 8} ${cx + 10},${gy - 2} ${cx - 10},${gy - 2}" fill="#475569"/>
              <polygon points="${cx - 14},${gy - 28} ${cx + 14},${gy - 28} ${cx + 17},${gy - 10} ${cx - 17},${gy - 10}" fill="url(#lbFoil)" stroke="#fef3c7" stroke-width="0.8" stroke-opacity="0.45"/>
              <line x1="${cx}" y1="${gy - 28}" x2="${cx}" y2="${pcy}" stroke="#cbd5e1" stroke-width="3"/>
              <line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}" stroke="#0284c7" stroke-width="8" stroke-linecap="round"/>
              <line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" opacity="${(0.45 + cos * 0.55).toFixed(2)}"/>
              <line x1="${pcx}" y1="${pcy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="3 2"/>
              ${lit ? `<line x1="${pcx}" y1="${pcy}" x2="${ux.toFixed(1)}" y2="${uy.toFixed(1)}" stroke="#fbbf24" stroke-width="1.5" opacity="0.7"/>` : ''}
              <text x="${sx.toFixed(1)}" y="${(sy - 15).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="9.5" font-weight="700">${lit ? `SUN ${sunEl.toFixed(1)}°` : 'BELOW'}</text>
              <rect x="14" y="10" width="166" height="22" rx="11" fill="rgba(7,10,18,0.8)" stroke="${angleColor}" stroke-opacity="0.5"/>
              <text x="97" y="25" text-anchor="middle" fill="${angleColor}" font-size="10.5" font-weight="700">${angleBadge}</text>
            </g>
            <rect x="462" y="8" width="224" height="190" rx="12" fill="#0c1220" stroke="rgba(255,255,255,0.12)"/>
            <text x="574" y="25" text-anchor="middle" fill="#cbd5e1" font-size="10.5" font-weight="650">Top-Down Sun Orbit (Azimuth)</text>
            ${renderCompassBody(574, 102, 64)}
            <text x="574" y="191" text-anchor="middle" fill="#94a3b8" font-size="9.5">${s.mode === 'fixed_vertical' ? 'Locked facing 0°' : s.mode === 'horizontal' ? 'Facing straight up' : 'Turns to face Sun'}</text>
            ${makeCurveSvg(52, 674, 236, 322, 'lbArea1Alt')}`;
        }

        solar3d?.update({ sunEl, sunAzDeg: s.sunAzDeg, mode: s.mode, areaM2: s.areaM2, lit });
        if (badge3d) {
          badge3d.textContent = angleBadge;
          badge3d.style.color = angleColor;
          badge3d.style.borderColor = angleColor;
        }
        ctx.setEquation?.(lit ? `P = 1361 × ${cos.toFixed(2)} × ${s.areaM2.toFixed(1)} m² × ${(s.effPct / 100).toFixed(2)} = ${Math.round(p.watts)} W | Cycle avg: ${Math.round(avgW)} W` : `Sun below horizon → P = 0 W | Cycle avg: ${Math.round(avgW)} W`);
        ctx.setSnap?.([String(s.latDeg), PANEL_MODES[s.mode]?.label.split(',')[0] || s.mode, s.areaM2.toFixed(1), String(Math.round(p.watts)), String(Math.round(avgW))]);
        ctx.setMetrics?.({ watts: p.watts, avgW, mode: s.mode, latDeg: s.latDeg, areaM2: s.areaM2, sunEl, cos });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.sunAzDeg = (s.sunAzDeg + dt * 80 * getLabSpeed()) % 360;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => {
        s.playing = false;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Sweep Sun</span>`;
      };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.sunAzDeg = Number(scrub.value); update(); });
      ctrl.querySelector('#l1Lat').addEventListener('input', (e) => applyChange(() => { s.latDeg = Number(e.target.value); }));
      ctrl.querySelector('#l1Area').addEventListener('input', (e) => applyChange(() => { s.areaM2 = Number(e.target.value); }));
      ctrl.querySelector('#l1Eff').addEventListener('input', (e) => { s.effPct = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Ghost').addEventListener('change', (e) => { s.compareGhost = e.target.checked; update(); });
      ctrl.querySelector('[data-pin-ghost]')?.addEventListener('click', () => { s.prevCfg = snapCfg(); s.compareGhost = true; ctrl.querySelector('#l1Ghost').checked = true; update(); });
      ctrl.querySelectorAll('[data-seg="mode"] button').forEach((b) => b.addEventListener('click', () => {
        applyChange(() => {
          s.mode = b.dataset.val;
          ctrl.querySelectorAll('[data-seg="mode"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        });
      }));
      update();
    },
    exportRows: () => {
      const rows = [['Latitude (deg)', 'Max Sun El (deg)', 'Horizontal (W)', 'Vertical Tracking (W)', 'Two-Axis (W)']];
      for (let lat = 0; lat >= -90; lat -= 10) {
        const el = clamp(90 - Math.abs(lat) + 1.5, 1.5, 90);
        const cfg = (m) => ({ ...DEFAULT_POWER_CONFIG, mode: m, areaM2: s.areaM2, efficiency: s.effPct / 100 });
        const w = (m) => Math.round(solarPower({ sunElDeg: el, sunAzDeg: 180, horizonElDeg: -2, sunDistM: 149597870700 }, cfg(m)).watts);
        rows.push([lat, el.toFixed(1), w('horizontal'), w('vertical_tracking'), w('two_axis')]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 2: Horizons, Shadows & Mast Height
// =============================================================================
function labHorizon() {
  const def = { siteId: 'ridge', mastM: 2, dayOffset: 0, month: 2, show2mGhost: true, playing: false };
  const s = { ...def };
  let raf = 0;
  let scene3d = null;
  const startMs = () => Date.UTC(2027, s.month, 1, 12);
  return {
    id: 'horizon',
    state: s,
    mission: HORIZON_MISSION,
    category: 'optics',
    level: 'High School',
    time: '15 min',
    kicker: 'Lab 2 · Terrain & Optics',
    title: 'Horizons, Shadows & Mast Height',
    sub: 'Watch the 0.53° solar disk skim real NASA LOLA crater rims and see how raising a mast clears nearby hills.',
    notebookCols: ['Site', 'Mast (m)', 'Month', 'Disk (%)', '30d Sun (%)'],
    defaultPlot: [1, 4],
    tourSteps: [
      { target: '.lb-canvas-box', title: '360° Horizon & Solar Zoom', body: 'Left: the 360° mountain skyline around your lander from real NASA LOLA laser scans. Right: a 10× zoom showing how much of the 0.53° Sun disk clears the ridge.', why: 'The Sun isn’t a single point—it’s 0.53° wide. At the poles, a ridge often slices the Sun in half for hours!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Watch a full lunar month', body: 'Press Play Month (or scrub Day 1–30) to watch the Sun circle the horizon and dip behind crater rims.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Sun vs. Terrain', body: 'Compare Sun elevation against Terrain horizon. When Sun elevation is lower than the terrain, Solar disk visible drops toward 0%.', mood: 'think' },
      { target: '.lb-controls', title: 'Raise the Mast', body: 'Switch between real landing sites (like Connecting Ridge or Shackleton Crater) and raise Mast height up to 50 m to peek over nearby hills.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Work through the 3 challenges or explore freely.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><linearGradient id="tTerr2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><radialGradient id="tSun2"><stop offset="0%" stop-color="#fffbeb"/><stop offset="35%" stop-color="#ffb300" stop-opacity="0.8"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky2)"/>${THUMB_STARS}<circle cx="152" cy="54" r="24" fill="url(#tSun2)"/><circle cx="152" cy="54" r="8" fill="#fef08a"/><path d="M0 120 L0 74 L38 66 L76 82 L118 52 L152 60 L194 46 L240 70 L240 120 Z" fill="url(#tTerr2)" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'visibleDisk = f((el_sun − el_horizon) / r_sun),   r_sun ≈ 0.266°',
    citations: [
      'Lunar terrain skylines from <a href="https://pgda.gsfc.nasa.gov/products/78" target="_blank" rel="noopener">NASA LRO LOLA altimetry</a> (20 m south-pole tiles, 240 m polar grid, 1.9 km global DEM).',
      'Solar angular radius & circular-segment disk occlusion in <code>src/core/power.js</code>.',
      'Validated against LROC NAC mosaics (93.5% shadow agreement; <code>docs/VALIDATION.md</code>).',
    ],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      scene3d?.dispose?.();
      scene3d = null;
    },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <svg viewBox="0 0 720 300" data-svg class="lb-2d-chart" role="img" aria-label="360 degree lunar terrain skyline with solar disk zoom"></svg>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Month</span></button>
          <input type="range" min="0" max="29.5" step="0.25" value="${s.dayOffset}" data-scrub aria-label="Day in lunar month">
          <span data-day-lbl>Day 1.0</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Sun elevation</small><b data-v="el"></b></div>
          <div class="lb-stat"><small>Terrain horizon</small><b data-v="hor"></b></div>
          <div class="lb-stat" data-st="frac"><small>Solar disk visible</small><b data-v="frac"></b></div>
          <div class="lb-stat"><small>30-day sunlit</small><b data-v="lit30"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="month">
          <div class="lb-field-top"><label for="l2Month">Month (2027)</label></div>
          <select id="l2Month">${MONTHS.map((m, i) => `<option value="${i}" ${s.month === i ? 'selected' : ''}>${m}</option>`).join('')}</select>
        </div>
        <div class="lb-field" data-ctl="site">
          <div class="lb-field-top"><label for="l2Site">Landing site</label></div>
          <select id="l2Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field" data-ctl="mast">
          <div class="lb-field-top"><label for="l2Mast">Mast height (m)</label><output data-o="mast"></output></div>
          <input id="l2Mast" type="range" min="0.5" max="50" step="0.5" value="${s.mastM}">
        </div>
        <label class="lb-toggle" data-ctl="ghost"><input type="checkbox" id="l2Ghost" ${s.show2mGhost ? 'checked' : ''}> Show 2 m baseline horizon (dashed)</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');

      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        scene3d = createHorizon3D(host3d);
        stage.__vpTarget = scene3d;
      }
      let cachedKey = '', cachedCtx = null, cachedScan = null, baseCtx = null, baseId = '';

      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, mastHeightM: s.mastM };
        if (site.id !== baseId) { baseId = site.id; baseCtx = prepareSite(site, null, { ...DEFAULT_CONFIG, mastHeightM: 2 }); }
        const key = `${site.id}|${s.mastM}|${s.month}`;
        if (key !== cachedKey) {
          cachedKey = key;
          cachedCtx = prepareSite(site, null, cfg);
          cachedScan = scanWindow(cachedCtx, startMs(), 30, cfg);
        }
        const ms = startMs() + s.dayOffset * DAY;
        const ev = evaluate(ms, cachedCtx, cfg, { withDsn: false });

        ctrl.querySelector('[data-o="mast"]').textContent = `${s.mastM.toFixed(1)} m`;
        stage.querySelector('[data-day-lbl]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        scrub.value = s.dayOffset;

        stage.querySelector('[data-v="el"]').textContent = `${ev.sun.el.toFixed(2)}°`;
        stage.querySelector('[data-v="hor"]').textContent = `${ev.sun.horizon.toFixed(2)}°`;
        stage.querySelector('[data-v="frac"]').textContent = `${Math.round(ev.sun.fraction * 100)}%`;
        stage.querySelector('[data-v="lit30"]').textContent = `${Math.round(cachedScan.stats.litFraction * 100)}%`;
        stage.querySelector('[data-st="frac"]').className = `lb-stat ${ev.sun.fraction >= 0.99 ? 'is-ok' : ev.sun.fraction > 0 ? 'is-warn' : 'is-bad'}`;

        const svg = stage.querySelector('[data-svg]');
        const W = 720, H = 300, padL = 38, padR = 542, padT = 42, padB = 262;
        let maxEl = 12;
        for (let az = 0; az < 360; az += 2) maxEl = Math.max(maxEl, horizonAt(cachedCtx.horizon, az));
        maxEl = clamp(Math.ceil(Math.max(maxEl, ev.sun.el) + 4), 12, 85);
        const yMin = -6;
        const xOf = (az) => padL + (az / 360) * (padR - padL);
        const yOf = (el) => padB - ((clamp(el, yMin, maxEl) - yMin) / (maxEl - yMin)) * (padB - padT);

        let poly = `M${padL} ${padB} `, ghost = '';
        for (let az = 0; az <= 360; az += 2) {
          poly += `L${xOf(az).toFixed(1)} ${yOf(horizonAt(cachedCtx.horizon, az % 360)).toFixed(1)} `;
          ghost += `${az === 0 ? 'M' : 'L'}${xOf(az).toFixed(1)} ${yOf(horizonAt(baseCtx.horizon, az % 360)).toFixed(1)} `;
        }
        poly += `L${padR} ${padB} Z`;
        const sx = xOf(ev.sun.az), sy = yOf(ev.sun.el);

        const zx = 629, zy = 148, zScale = 80;
        const diskR = ev.sun.sunRadiusDeg * zScale;
        const horY = zy + (ev.sun.el - ev.sun.horizon) * zScale;

        svg.innerHTML = `
          <defs>
            <linearGradient id="lbSky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
            <linearGradient id="lbTerr2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
            <radialGradient id="lbSun2"><stop offset="0%" stop-color="#fffbeb"/><stop offset="30%" stop-color="#ffb300" stop-opacity="0.85"/><stop offset="65%" stop-color="#f59e0b" stop-opacity="0.22"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
            <radialGradient id="lbDisk2"><stop offset="0%" stop-color="#fffef0"/><stop offset="65%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#d97706"/></radialGradient>
            <clipPath id="lbHorClip"><rect x="${padL}" y="${padT}" width="${padR - padL}" height="${padB - padT}" rx="10"/></clipPath>
            <clipPath id="lbZoomClip"><rect x="556" y="42" width="146" height="220" rx="10"/></clipPath>
          </defs>
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <text x="${padL}" y="27" fill="#cbd5e1" font-size="11.5" font-weight="600">360° LOLA Horizon · ${site.short || site.name}</text>
          <rect x="${padL}" y="${padT}" width="${padR - padL}" height="${padB - padT}" rx="10" fill="url(#lbSky2)" stroke="rgba(255,255,255,0.14)"/>
          <g clip-path="url(#lbHorClip)">
            ${STARS_SVG}
            <line x1="${padL}" y1="${yOf(0).toFixed(1)}" x2="${padR}" y2="${yOf(0).toFixed(1)}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="4 4"/>
            <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="34" fill="url(#lbSun2)" opacity="${ev.sun.fraction > 0 ? 1 : 0.25}"/>
            <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="7.5" fill="#fef08a" opacity="${ev.sun.fraction > 0 ? 1 : 0.35}"/>
            ${s.show2mGhost ? `<path d="${ghost}" fill="none" stroke="#f97316" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.85"/>` : ''}
            <path d="${poly}" fill="url(#lbTerr2)" stroke="#94a3b8" stroke-width="1.5"/>
          </g>
          <text x="${padL - 6}" y="${yOf(0).toFixed(1)}" dy="3" text-anchor="end" fill="#64748b" font-size="9.5">0°</text>
          <text x="${padL - 6}" y="${padT + 10}" text-anchor="end" fill="#64748b" font-size="9.5">${maxEl}°</text>
          <text x="${padL + 4}" y="${padB + 18}" fill="#94a3b8" font-size="10.5">0° N</text>
          <text x="${xOf(180).toFixed(1)}" y="${padB + 18}" text-anchor="middle" fill="#94a3b8" font-size="10.5">180° S</text>
          <text x="${padR - 4}" y="${padB + 18}" text-anchor="end" fill="#94a3b8" font-size="10.5">360° N</text>
          <rect x="556" y="42" width="146" height="220" rx="10" fill="url(#lbSky2)" stroke="rgba(255,255,255,0.14)"/>
          <g clip-path="url(#lbZoomClip)">
            <circle cx="${zx}" cy="${zy}" r="${(diskR * 1.9).toFixed(1)}" fill="url(#lbSun2)" opacity="0.55"/>
            <circle cx="${zx}" cy="${zy}" r="${diskR.toFixed(1)}" fill="url(#lbDisk2)"/>
            <rect x="556" y="${clamp(horY, 42, 262).toFixed(1)}" width="146" height="220" fill="url(#lbTerr2)" opacity="0.96"/>
            <line x1="556" y1="${clamp(horY, 42, 262).toFixed(1)}" x2="702" y2="${clamp(horY, 42, 262).toFixed(1)}" stroke="#cbd5e1" stroke-width="2"/>
          </g>
          <text x="629" y="27" text-anchor="middle" fill="#cbd5e1" font-size="11.5" font-weight="600">0.53° Solar Disk Zoom</text>
          <text x="629" y="280" text-anchor="middle" fill="#fbbf24" font-size="12" font-weight="700">${Math.round(ev.sun.fraction * 100)}% visible</text>`;

        scene3d?.update({
          siteId: site.id,
          horizon: cachedCtx.horizon,
          horizonAtFn: horizonAt,
          mastM: s.mastM,
          sunEl: ev.sun.el,
          sunAz: ev.sun.az,
          fraction: ev.sun.fraction,
          show2mGhost: s.show2mGhost,
        });
        if (badge3d) {
          badge3d.textContent = `${site.short || site.name} · Mast ${s.mastM.toFixed(1)} m · ${Math.round(ev.sun.fraction * 100)}% disk`;
        }

        ctx.setEquation?.(`(el_sun − el_hor) / 0.266° = (${ev.sun.el.toFixed(2)}° − (${ev.sun.horizon.toFixed(2)}°)) / 0.266° = ${((ev.sun.el - ev.sun.horizon) / 0.266).toFixed(2)} → ${Math.round(ev.sun.fraction * 100)}% disk visible`);
        ctx.setSnap?.([site.short || site.name, s.mastM.toFixed(1), MONTHS[s.month].slice(0, 3), String(Math.round(ev.sun.fraction * 100)), String(Math.round(cachedScan.stats.litFraction * 100))]);
        ctx.setMetrics?.({ siteId: site.id, mastM: s.mastM, month: s.month, litFraction: cachedScan.stats.litFraction, longestDarkH: cachedScan.stats.longestDarkH });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 6 * getLabSpeed()) % 29.5;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => {
        s.playing = false;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Play Month</span>`;
      };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.dayOffset = Number(scrub.value); update(); });
      ctrl.querySelector('#l2Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l2Month').addEventListener('change', (e) => { s.month = Number(e.target.value); update(); });
      ctrl.querySelector('#l2Mast').addEventListener('input', (e) => { s.mastM = Number(e.target.value); update(); });
      ctrl.querySelector('#l2Ghost').addEventListener('change', (e) => { s.show2mGhost = e.target.checked; update(); });
      update();
    },
    exportRows: () => {
      const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
      const cfg = { ...DEFAULT_CONFIG, mastHeightM: s.mastM };
      const ctx = prepareSite(site, null, cfg);
      const rows = [['Azimuth (deg)', 'Horizon Elevation (deg)']];
      for (let az = 0; az < 360; az += 5) rows.push([az, horizonAt(ctx.horizon, az).toFixed(2)]);
      return rows;
    },
  };
}

// =============================================================================
// LAB 3: Earth Libration & RF Link Budget
// =============================================================================
function labComms() {
  const def = { siteId: 'ridge', preset: 's_mga', kbps: 256, dayOffset: 0, playing: false };
  const s = { ...def };
  let raf = 0;
  let scene3d = null;
  return {
    id: 'comms',
    state: s,
    mission: COMMS_MISSION,
    category: 'orbital',
    level: 'Intro College',
    time: '15 min',
    kicker: 'Lab 3 · Radio & Ephemeris',
    title: 'Earth Libration & RF Link Budget',
    sub: 'Watch Earth wobble across the polar horizon, track Deep Space Network handoffs, and balance your RF link budget.',
    notebookCols: ['Site', 'Band', 'Rate (kbps)', 'Margin (dB)', 'LOS'],
    defaultPlot: [2, 3],
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Earth’s 28-Day Wobble', body: 'This tracks Earth’s position in the lunar sky over 28 days relative to local mountains, plus which NASA Deep Space Network dish can see it.', why: 'Even though the same side of the Moon faces Earth, optical libration makes Earth bob ±7°—enough for polar hills to block your radio!', mood: 'happy' },
      { target: '[data-waterfall]', title: 'RF Link Budget', body: 'See every decibel in your radio connection: transmitter power (EIRP), 384,000 km distance loss (FSPL), and terrain grazing loss.', mood: 'think' },
      { target: '.lb-readouts', title: 'Line of Sight & Margin', body: 'Light time (~1.28 s) is the one-way speed-of-light delay. Link margin above +3 dB means clean, reliable data.', mood: 'curious' },
      { target: '.lb-controls', title: 'Pick Antenna & Speed', body: 'Switch between S-band and X-band dishes, change data rate (kbps), or jump to Chang’e 4 on the far side to see a total blackout.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Complete the 3 challenges or explore freely.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tTerr3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><radialGradient id="tEarth3" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient><radialGradient id="tHalo3"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.45"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky3)"/>${THUMB_STARS}<line x1="120" y1="115" x2="156" y2="44" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.45"/><ellipse cx="120" cy="48" rx="44" ry="18" fill="none" stroke="rgba(56,189,248,.45)" stroke-width="1.6"/><circle cx="156" cy="44" r="19" fill="url(#tHalo3)"/><circle cx="156" cy="44" r="9.5" fill="url(#tEarth3)" stroke="#bae6fd" stroke-width="1.2"/><path d="M152 41 q3 -2 6 0 q-2 3 -6 0 Z" fill="#4ade80" opacity="0.65"/><path d="M0 120 L0 84 L70 76 L140 88 L240 72 L240 120 Z" fill="url(#tTerr3)" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'FSPL = 20·log₁₀(4πd/λ),   Margin = EIRP + G/T − FSPL − 10·log₁₀(R_b) − k_B − req',
    citations: [
      'Earth-Moon range & optical libration via <code>astronomy-engine</code> (checked against <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a> to &lt; 0.01°).',
      '<a href="https://eyes.nasa.gov/apps/dsn-now/dsn.html" target="_blank" rel="noopener">NASA Deep Space Network</a> 34 m Beam-Waveguide stations (Goldstone, Madrid, Canberra).',
      'RF link budget & grazing loss model in <code>src/core/comms.js</code>.',
    ],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      scene3d?.dispose?.();
      scene3d = null;
    },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <svg viewBox="0 0 700 280" data-svg class="lb-2d-chart" role="img" aria-label="Earth libration wobble and DSN visibility"></svg>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Libration</span></button>
          <input type="range" min="0" max="29.5" step="0.05" value="${s.dayOffset}" data-scrub aria-label="Day of lunar month">
          <span data-day-lbl>Day 1.0</span>
        </div>
        <div class="lb-subchart" data-waterfall></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="los"><small>Line of sight</small><b data-v="los"></b></div>
          <div class="lb-stat"><small>Earth range</small><b data-v="dist"></b></div>
          <div class="lb-stat"><small>Light time (1-way)</small><b data-v="lt"></b></div>
          <div class="lb-stat" data-st="margin"><small>Link margin</small><b data-v="margin"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="site">
          <div class="lb-field-top"><label for="l3Site">Landing site</label></div>
          <select id="l3Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field" data-ctl="preset">
          <div class="lb-field-top"><span>Radio &amp; antenna preset</span></div>
          <div class="lb-seg" data-seg="preset">
            ${Object.entries(RADIO_PRESETS).map(([k, v]) => `<button type="button" data-val="${k}" class="${s.preset === k ? 'is-on' : ''}">${v.band}-band (${v.txGainDbi} dBi)</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="kbps">
          <div class="lb-field-top"><label for="l3Kbps">Target data rate (kbps)</label><output data-o="kbps"></output></div>
          <input id="l3Kbps" type="range" min="16" max="2048" step="16" value="${s.kbps}">
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');

      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        scene3d = createComms3D(host3d);
        stage.__vpTarget = scene3d;
      }
      let cachedSiteId = '', sctx = null, pts = null, refAz = 0;
      const unwrapAz = (az, ref) => {
        let a = az;
        while (a - ref > 180) a -= 360;
        while (a - ref < -180) a += 360;
        return a;
      };

      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_COMMS_CONFIG, preset: s.preset, dataRateBps: s.kbps * 1000 } };
        if (site.id !== cachedSiteId) {
          cachedSiteId = site.id;
          sctx = prepareSite(site, null, cfg);
          pts = [];
          for (let d = 0; d <= 28; d += 0.5) {
            const e2 = evaluate(BASE_MS + d * DAY, sctx, cfg, { withDsn: false });
            if (d === 0) refAz = e2.earth.az;
            pts.push({ az: unwrapAz(e2.earth.az, refAz), el: e2.earth.el });
          }
        }
        const ms = BASE_MS + s.dayOffset * DAY;
        const ev = evaluate(ms, sctx, cfg, { withDsn: true });
        const radio = RADIO_PRESETS[s.preset];

        ctrl.querySelector('[data-o="kbps"]').textContent = `${s.kbps} kbps`;
        stage.querySelector('[data-day-lbl]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        scrub.value = s.dayOffset;

        stage.querySelector('[data-v="los"]').textContent = ev.earth.los ? `${ev.earth.clearance.toFixed(1)}° up` : 'Blocked';
        stage.querySelector('[data-v="dist"]').textContent = `${Math.round(ev.earth.distM / 1000).toLocaleString('en-GB')} km`;
        stage.querySelector('[data-v="lt"]').textContent = `${ev.earth.lightTimeS.toFixed(2)} s`;
        stage.querySelector('[data-v="margin"]').textContent = ev.earth.los ? `${ev.link.margin.toFixed(1)} dB` : 'No link';
        stage.querySelector('[data-st="los"]').className = `lb-stat ${ev.earth.los ? 'is-ok' : 'is-bad'}`;
        stage.querySelector('[data-st="margin"]').className = `lb-stat ${!ev.earth.los || ev.link.margin < 0 ? 'is-bad' : ev.link.margin < 3 ? 'is-warn' : 'is-ok'}`;

        const minAz = Math.min(...pts.map((p) => p.az)) - 4, maxAz = Math.max(...pts.map((p) => p.az)) + 4;
        const minEl = Math.min(-6, ...pts.map((p) => p.el)) - 2, maxEl = Math.max(8, ...pts.map((p) => p.el)) + 3;
        const W = 700, H = 280;
        const pL = 38, pR = 676, pT = 40, pB = 250;
        const xOf = (az) => pL + ((az - minAz) / Math.max(1, maxAz - minAz)) * (pR - pL);
        const yOf = (el) => pB - ((el - minEl) / Math.max(1, maxEl - minEl)) * (pB - pT);
        const trail = pts.map((p, idx) => `${idx ? 'L' : 'M'}${xOf(p.az).toFixed(1)} ${yOf(p.el).toFixed(1)}`).join(' ');
        let horPath = `M${pL} ${pB} `;
        for (let i = 0; i <= 48; i++) {
          const az = minAz + (i / 48) * (maxAz - minAz);
          const h = horizonAt(sctx.horizon, ((az % 360) + 360) % 360);
          horPath += `L${xOf(az).toFixed(1)} ${yOf(h).toFixed(1)} `;
        }
        horPath += `L${pR} ${pB} Z`;
        const ex = xOf(unwrapAz(ev.earth.az, refAz)), ey = yOf(ev.earth.el);
        const dsnTxt = (ev.dsn || []).map((d) => `${d.name}: ${d.visible ? `${Math.round(d.el)}°` : 'below'}`).join(' · ');

        stage.querySelector('[data-svg]').innerHTML = `
          <defs>
            <linearGradient id="lbSky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbTerr3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
            <radialGradient id="lbEarth3" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient>
            <radialGradient id="lbEarthHalo"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.45"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>
            <clipPath id="lbCommsClip"><rect x="${pL}" y="${pT}" width="${pR - pL}" height="${pB - pT}" rx="10"/></clipPath>
          </defs>
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <text x="${pL}" y="25" fill="#cbd5e1" font-size="11.5" font-weight="600">Earth 28-day libration</text>
          <text x="${pR}" y="25" text-anchor="end" fill="#94a3b8" font-size="10.5">DSN: ${dsnTxt}</text>
          <rect x="${pL}" y="${pT}" width="${pR - pL}" height="${pB - pT}" rx="10" fill="url(#lbSky3)" stroke="rgba(255,255,255,0.14)"/>
          <g clip-path="url(#lbCommsClip)">
            ${STARS_SVG}
            ${ev.earth.los ? `<line x1="${(pL + pR) / 2}" y1="${pB}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="5 5" opacity="0.45"/>` : ''}
            <path d="${trail}" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
            <path d="${horPath}" fill="url(#lbTerr3)" stroke="#94a3b8" stroke-width="1.5"/>
            <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="24" fill="url(#lbEarthHalo)" opacity="${ev.earth.los ? 1 : 0.2}"/>
            <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="12" fill="url(#lbEarth3)" stroke="#bae6fd" stroke-width="1.5" opacity="${ev.earth.los ? 1 : 0.35}"/>
            <path d="M${(ex - 5).toFixed(1)} ${(ey - 4).toFixed(1)} q4 -3 8 0 q-3 4 -8 0 Z" fill="#4ade80" opacity="${ev.earth.los ? 0.6 : 0.2}"/>
            <path d="M${(ex - 7).toFixed(1)} ${(ey + 3).toFixed(1)} q7 -2 12 2" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity="${ev.earth.los ? 0.55 : 0.2}"/>
            <text x="${ex.toFixed(1)}" y="${(ey - 17).toFixed(1)}" text-anchor="middle" fill="${ev.earth.los ? '#e0f2fe' : '#fca5a5'}" font-size="10" font-weight="700">${ev.earth.los ? 'EARTH' : 'BLOCKED'}</text>
          </g>`;

        const wf = stage.querySelector('[data-waterfall]');
        wf.innerHTML = `<h4>Link Budget Terms (${radio.label})</h4>
          <div class="lb-stack-leg">
            <span>EIRP: <b>${ev.link.eirpDbw.toFixed(1)} dBW</b></span>
            <span>FSPL: <b>−${ev.link.fspl.toFixed(1)} dB</b></span>
            <span>Grazing loss: <b>−${ev.link.grazing.toFixed(1)} dB</b></span>
            <span>Max clean rate: <b>${(ev.link.maxRateBps / 1000).toFixed(0)} kbps</b></span>
          </div>`;

        scene3d?.update({
          siteId: site.id,
          horizon: sctx.horizon,
          horizonAtFn: horizonAt,
          earthAz: ev.earth.az,
          earthEl: ev.earth.el,
          los: ev.earth.los,
          margin: ev.link.margin,
          preset: s.preset,
          librationPts: pts,
        });
        if (badge3d) {
          badge3d.textContent = `${radio.band}-band · ${ev.earth.los ? `Margin ${ev.link.margin.toFixed(1)} dB` : 'Earth Blocked'}`;
        }

        ctx.setEquation?.(ev.earth.los ? `Margin = EIRP(${ev.link.eirpDbw.toFixed(1)} dBW) − FSPL(${ev.link.fspl.toFixed(1)}) − Graz(${ev.link.grazing.toFixed(1)}) + G/T − rate = ${ev.link.margin.toFixed(1)} dB` : 'Line of sight blocked → No RF link');
        ctx.setSnap?.([site.short || site.name, radio.label, String(s.kbps), ev.earth.los ? ev.link.margin.toFixed(1) : 'Blocked', ev.earth.los ? 'Clear' : 'Blocked']);
        ctx.setMetrics?.({ siteId: site.id, los: ev.earth.los, margin: ev.link.margin, kbps: s.kbps });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 4 * getLabSpeed()) % 29.5;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => {
        s.playing = false;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Play Libration</span>`;
      };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.dayOffset = Number(scrub.value); update(); });
      ctrl.querySelector('#l3Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l3Kbps').addEventListener('input', (e) => { s.kbps = Number(e.target.value); update(); });
      ctrl.querySelectorAll('[data-seg="preset"] button').forEach((b) => b.addEventListener('click', () => {
        s.preset = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="preset"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
    },
    exportRows: () => {
      const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
      const cfg = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_COMMS_CONFIG, preset: s.preset, dataRateBps: s.kbps * 1000 } };
      const sctx = prepareSite(site, null, cfg);
      const rows = [['Day', 'Earth El (deg)', 'Clearance (deg)', 'Range (km)', 'Margin (dB)']];
      for (let d = 0; d <= 29; d++) {
        const ev = evaluate(BASE_MS + d * DAY, sctx, cfg, { withDsn: false });
        rows.push([d + 1, ev.earth.el.toFixed(2), ev.earth.clearance.toFixed(2), Math.round(ev.earth.distM / 1000), ev.earth.los ? ev.link.margin.toFixed(2) : 'Blocked']);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 4: Energy Balance & Battery Sizing
// =============================================================================
function labBattery() {
  const def = { siteId: 'ridge', loadW: 120, capKwh: 8, effPct: 95, cursorIdx: 0, playing: false };
  const s = { ...def };
  let raf = 0;
  let scene3d = null;
  return {
    id: 'battery',
    state: s,
    mission: BATTERY_MISSION,
    category: 'energy',
    level: 'High School',
    time: '15 min',
    kicker: 'Lab 4 · Conservation of Energy',
    title: 'Energy Balance & Battery Sizing',
    sub: 'Track solar surplus and night-time deficit across 30 days to size a survival battery with round-trip losses.',
    notebookCols: ['Site', 'Load (W)', 'Cap (kWh)', 'Eff (%)', 'Min SOC (%)'],
    defaultPlot: [2, 4],
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Solar Power vs. Battery Level', body: 'Top chart: incoming solar power (gold) vs. constant rover power draw (dashed). Bottom chart: your battery’s state of charge (0–100%) over 30 days.', why: 'When the Sun sets, solar power drops to 0 W. If your battery hits 0%, the rover freezes—unless you pick a sunny polar ridge or carry a bigger battery.', mood: 'happy' },
      { target: '.lb-playbar', title: 'Play the 30-Day Cycle', body: 'Press Play 30 Days or drag the scrubber to watch the battery charge during sunlight and drain during shadow.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Survival Metrics', body: 'Min battery SOC should stay above 20% for safety, and Hours empty must stay at 0.0 h.', mood: 'think' },
      { target: '.lb-controls', title: 'Size Your Power System', body: 'Try switching from Connecting Ridge to Apollo 11 to see how a 14-day equatorial night changes battery size.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Complete the 3 challenges or explore freely.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tSoc4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#30d158" stop-opacity="0.38"/><stop offset="100%" stop-color="#30d158" stop-opacity="0.02"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky4)"/>${THUMB_STARS}<line x1="0" y1="96" x2="240" y2="96" stroke="#ffd60a" stroke-dasharray="4 4" opacity=".45"/><path d="M0 44 L56 44 L102 98 L150 48 L202 48 L240 76 L240 120 L0 120 Z" fill="url(#tSoc4)"/><path d="M0 44 L56 44 L102 98 L150 48 L202 48 L240 76" fill="none" stroke="#30d158" stroke-width="2.5" stroke-linejoin="round"/><path d="M0 26 L60 26 L104 92 L148 30 L204 30 L240 60" fill="none" stroke="#ffb300" stroke-width="1.5" opacity="0.65"/><circle cx="150" cy="48" r="3.5" fill="#30d158" stroke="#070a12" stroke-width="1.2"/></svg>`,
    formula: 'ΔE_batt = (P_solar − P_load)·η_chg·Δt  (charging)  |  −(P_load − P_solar)/η_dis·Δt  (discharging)',
    citations: [
      '30-day solar power series from NASA LRO LOLA skylines + ephemeris.',
      'Energy-conserving battery state-of-charge simulator in <code>src/core/power.js</code> (verified by unit tests in <code>test/powerCommsEdges.spec.js</code>).',
    ],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      scene3d?.dispose?.();
      scene3d = null;
    },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <svg viewBox="0 0 700 340" data-svg class="lb-2d-chart" role="img" aria-label="Dual chart of solar vs load power and battery state of charge"></svg>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play 30 Days</span></button>
          <input type="range" min="0" max="100" step="1" value="0" data-scrub aria-label="Time in 30-day window">
          <span data-flow-lbl>Day 1</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="min"><small>Min battery SOC</small><b data-v="min"></b></div>
          <div class="lb-stat" data-st="empty"><small>Hours empty</small><b data-v="empty"></b></div>
          <div class="lb-stat"><small>Ideal battery needed</small><b data-v="need"></b></div>
          <div class="lb-stat"><small>Net power now</small><b data-v="net"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="site">
          <div class="lb-field-top"><label for="l4Site">Landing site</label></div>
          <select id="l4Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field" data-ctl="load">
          <div class="lb-field-top"><label for="l4Load">Continuous load (W)</label><output data-o="load"></output></div>
          <input id="l4Load" type="range" min="40" max="300" step="10" value="${s.loadW}">
        </div>
        <div class="lb-field" data-ctl="cap">
          <div class="lb-field-top"><label for="l4Cap">Battery capacity (kWh)</label><output data-o="cap"></output></div>
          <input id="l4Cap" type="range" min="1" max="50" step="1" value="${s.capKwh}">
        </div>
        <div class="lb-field" data-ctl="eff">
          <div class="lb-field-top"><label for="l4Eff">One-way battery efficiency (%)</label><output data-o="eff"></output></div>
          <input id="l4Eff" type="range" min="70" max="100" step="1" value="${s.effPct}">
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');

      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        scene3d = createBattery3D(host3d);
        stage.__vpTarget = scene3d;
      }
      let N = 100, cachedSiteId = '', cachedSc = null, cachedSimKey = '', cachedSim = null;

      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, power: { ...DEFAULT_POWER_CONFIG, loadW: s.loadW, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 } };
        if (site.id !== cachedSiteId) {
          cachedSiteId = site.id;
          cachedSc = scanWindow(prepareSite(site, null, cfg), JAN_MS, 30, cfg);
        }
        const sc = cachedSc;
        const capWh = s.capKwh * 1000;
        const simKey = `${site.id}|${s.loadW}|${s.capKwh}|${s.effPct}`;
        if (simKey !== cachedSimKey) {
          cachedSimKey = simKey;
          cachedSim = simulateBattery(sc.series.watts, sc.series.dtH, { loadW: s.loadW, capacityWh: capWh, initialFrac: 1, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 });
        }
        const sim = cachedSim;
        N = sim.socWh.length;
        scrub.max = N - 1;
        s.cursorIdx = clamp(s.cursorIdx, 0, N - 1);
        scrub.value = s.cursorIdx;

        ctrl.querySelector('[data-o="load"]').textContent = `${s.loadW} W`;
        ctrl.querySelector('[data-o="cap"]').textContent = `${s.capKwh} kWh`;
        ctrl.querySelector('[data-o="eff"]').textContent = `${s.effPct}%`;

        const minPct = Math.round(sim.minSocFrac * 100);
        const netNow = Math.round(sc.series.watts[s.cursorIdx] - s.loadW);
        const dayNow = Math.floor((sc.series.times[s.cursorIdx] - JAN_MS) / DAY) + 1;
        stage.querySelector('[data-flow-lbl]').textContent = `Day ${dayNow} · ${netNow >= 0 ? `+${netNow} W chg` : `${netNow} W dis`}`;
        stage.querySelector('[data-v="min"]').textContent = `${minPct}%`;
        stage.querySelector('[data-v="empty"]').textContent = `${sim.hoursEmpty.toFixed(1)} h`;
        stage.querySelector('[data-v="need"]').textContent = `${sc.stats.batteryKWh.toFixed(1)} kWh`;
        stage.querySelector('[data-v="net"]').textContent = `${netNow >= 0 ? `+${netNow}` : netNow} W`;
        stage.querySelector('[data-st="min"]').className = `lb-stat ${minPct >= 20 ? 'is-ok' : minPct > 0 ? 'is-warn' : 'is-bad'}`;
        stage.querySelector('[data-st="empty"]').className = `lb-stat ${sim.hoursEmpty === 0 ? 'is-ok' : 'is-bad'}`;

        const W = 700, padL = 44, padR = 680;
        const pT = 36, pB = 136, sT = 192, sB = 296;
        const maxW = Math.max(s.loadW * 1.4, ...sc.series.watts, 100);
        const loadY = pB - (s.loadW / maxW) * (pB - pT);
        let pLine = '', pArea = `M${padL} ${pB} `, sLine = '', sArea = `M${padL} ${sB} `;
        for (let i = 0; i < N; i += 2) {
          const px = padL + (i / (N - 1)) * (padR - padL);
          const pyP = pB - (sc.series.watts[i] / maxW) * (pB - pT);
          const pyS = sB - clamp(sim.socWh[i] / capWh, 0, 1) * (sB - sT);
          pLine += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${pyP.toFixed(1)} `;
          pArea += `L${px.toFixed(1)} ${pyP.toFixed(1)} `;
          sLine += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${pyS.toFixed(1)} `;
          sArea += `L${px.toFixed(1)} ${pyS.toFixed(1)} `;
        }
        pArea += `L${padR} ${pB} Z`;
        sArea += `L${padR} ${sB} Z`;
        const curX = padL + (s.cursorIdx / (N - 1)) * (padR - padL);
        const curPy = pB - (sc.series.watts[s.cursorIdx] / maxW) * (pB - pT);
        const curSy = sB - clamp(sim.socWh[s.cursorIdx] / capWh, 0, 1) * (sB - sT);
        const resY = sB - 0.2 * (sB - sT);
        const socColor = sim.hoursEmpty > 0 ? '#ff6961' : '#30d158';

        stage.querySelector('[data-svg]').innerHTML = `
          <defs>
            <linearGradient id="lbGoldFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffb300" stop-opacity="0.34"/><stop offset="100%" stop-color="#ffb300" stop-opacity="0.02"/></linearGradient>
            <linearGradient id="lbSocFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${socColor}" stop-opacity="0.32"/><stop offset="100%" stop-color="${socColor}" stop-opacity="0.02"/></linearGradient>
          </defs>
          <rect width="${W}" height="340" fill="#070a12"/>
          <text x="${padL}" y="19" fill="#cbd5e1" font-size="11.5" font-weight="600">Solar power (gold) vs. Load (${s.loadW} W dashed)</text>
          <rect x="${padL}" y="28" width="${padR - padL}" height="114" rx="8" fill="#0c1220" stroke="rgba(255,255,255,0.1)"/>
          <path d="${pArea}" fill="url(#lbGoldFill)"/>
          <path d="${pLine}" fill="none" stroke="#ffb300" stroke-width="2"/>
          <line x1="${padL}" y1="${loadY.toFixed(1)}" x2="${padR}" y2="${loadY.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="5 4" opacity="0.65"/>
          <text x="${padL - 6}" y="${pT + 6}" text-anchor="end" fill="#64748b" font-size="9.5">${Math.round(maxW)}W</text>
          <text x="${padL - 6}" y="${pB}" text-anchor="end" fill="#64748b" font-size="9.5">0W</text>

          <text x="${padL}" y="172" fill="#cbd5e1" font-size="11.5" font-weight="600">Battery state of charge (0–100%)</text>
          <rect x="${padL}" y="182" width="${padR - padL}" height="120" rx="8" fill="#0c1220" stroke="rgba(255,255,255,0.1)"/>
          <line x1="${padL}" y1="${resY.toFixed(1)}" x2="${padR}" y2="${resY.toFixed(1)}" stroke="#ffd60a" stroke-dasharray="5 5" opacity="0.5"/>
          <path d="${sArea}" fill="url(#lbSocFill)"/>
          <path d="${sLine}" fill="none" stroke="${socColor}" stroke-width="2.5"/>
          <text x="${padL - 6}" y="${sT + 4}" text-anchor="end" fill="#64748b" font-size="9.5">100%</text>
          <text x="${padL - 6}" y="${resY.toFixed(1)}" dy="3" text-anchor="end" fill="#a16207" font-size="9">20%</text>
          <text x="${padL - 6}" y="${sB}" text-anchor="end" fill="#64748b" font-size="9.5">0%</text>

          <line x1="${curX.toFixed(1)}" y1="28" x2="${curX.toFixed(1)}" y2="302" stroke="#38bdf8" stroke-width="1.5" opacity="0.8"/>
          <circle cx="${curX.toFixed(1)}" cy="${curPy.toFixed(1)}" r="4" fill="#ffb300" stroke="#070a12" stroke-width="1.5"/>
          <circle cx="${curX.toFixed(1)}" cy="${curSy.toFixed(1)}" r="4" fill="${socColor}" stroke="#070a12" stroke-width="1.5"/>
          <text x="${padL}" y="320" fill="#94a3b8" font-size="10">Day 1</text>
          <text x="${(padL + padR) / 2}" y="320" text-anchor="middle" fill="#94a3b8" font-size="10">Day 15</text>
          <text x="${padR}" y="320" text-anchor="end" fill="#94a3b8" font-size="10">Day 30</text>`;

        const curSocFrac = clamp(sim.socWh[s.cursorIdx] / capWh, 0, 1);
        scene3d?.update({
          solarW: sc.series.watts[s.cursorIdx],
          loadW: s.loadW,
          socFrac: curSocFrac,
          capKwh: s.capKwh,
          emptyNow: sim.socWh[s.cursorIdx] <= 1,
        });
        if (badge3d) {
          badge3d.textContent = `SOC ${Math.round(curSocFrac * 100)}% · ${s.capKwh} kWh pack · ${netNow >= 0 ? 'Charging' : 'Discharging'}`;
        }

        ctx.setEquation?.(`P_net = ${Math.round(sc.series.watts[s.cursorIdx])} W − ${s.loadW} W = ${netNow >= 0 ? '+' : ''}${netNow} W | Ideal battery needed = ${sc.stats.batteryKWh.toFixed(1)} kWh`);
        ctx.setSnap?.([site.short || site.name, String(s.loadW), String(s.capKwh), String(s.effPct), String(minPct)]);
        ctx.setMetrics?.({ siteId: site.id, hoursEmpty: sim.hoursEmpty, minPct, capKwh: s.capKwh, effPct: s.effPct });
      };

      let last = 0, cursorFloat = s.cursorIdx;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        cursorFloat = (cursorFloat + dt * 360 * getLabSpeed()) % N;
        s.cursorIdx = Math.floor(cursorFloat) % N;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => {
        s.playing = false;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Play 30 Days</span>`;
      };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cursorFloat = s.cursorIdx; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.cursorIdx = Number(scrub.value); update(); });
      ctrl.querySelector('#l4Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l4Load').addEventListener('input', (e) => { s.loadW = Number(e.target.value); update(); });
      ctrl.querySelector('#l4Cap').addEventListener('input', (e) => { s.capKwh = Number(e.target.value); update(); });
      ctrl.querySelector('#l4Eff').addEventListener('input', (e) => { s.effPct = Number(e.target.value); update(); });
      update();
    },
    exportRows: () => {
      const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
      const cfg = { ...DEFAULT_CONFIG, power: { ...DEFAULT_POWER_CONFIG, loadW: s.loadW, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 } };
      const sc = scanWindow(prepareSite(site, null, cfg), JAN_MS, 30, cfg);
      const sim = simulateBattery(sc.series.watts, sc.series.dtH, { loadW: s.loadW, capacityWh: s.capKwh * 1000, initialFrac: 1, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 });
      const rows = [['Step', 'Solar (W)', 'Battery SOC (%)']];
      for (let i = 0; i < sc.series.times.length; i += 4) rows.push([i, Math.round(sc.series.watts[i]), ((sim.socWh[i] / (s.capKwh * 1000)) * 100).toFixed(1)]);
      return rows;
    },
  };
}

// =============================================================================
// LAB 5: Rocket Equation & Lunar Trajectories
// =============================================================================
function labRocket() {
  const def = { route: 'direct', launchSite: 'ksc', dryKg: 700, isp: 320, u: 0, playing: false };
  const s = { ...def };
  let scene3d = null, raf = 0;
  return {
    id: 'rocket',
    state: s,
    mission: ROCKET_MISSION,
    category: 'orbital',
    level: 'Intro College',
    time: '15–20 min',
    kicker: 'Lab 5 · Orbital Mechanics',
    title: 'Rocket Equation & Lunar Trajectories',
    sub: 'Animate real Earth-to-Moon transfer trajectories, launch-pad spin boosts, and exponential propellant mass.',
    notebookCols: ['Route', 'Launch Pad', 'Isp (s)', 'Prop (kg)', 'λ Fraction'],
    defaultPlot: [2, 3],
    tourSteps: [
      { target: '.lb-canvas-box', title: '3D Earth-to-Moon Trajectory', body: 'Drag to rotate this live 3D transfer orbit from Earth to the Moon’s South Pole.', why: 'Different transfer routes trade flight time for fuel: Direct takes 3–4 days with big braking burns, while Low-Energy uses Sun gravity over ~100 days to save fuel!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Fly the Mission', body: 'Press Fly Trajectory or drag the scrubber to watch launch, translunar injection, lunar orbit insertion, and touchdown.', mood: 'curious' },
      { target: '[data-massbar]', title: 'The Rocket Equation', body: 'Because fuel itself has mass that must be accelerated, propellant grows exponentially with Δv—often more than half your total launch weight!', mood: 'think' },
      { target: '.lb-controls', title: 'Routes, Launch Pads & Isp', body: 'Switch routes, try an equatorial launch pad like Sriharikota for a bigger Earth-spin boost, or raise Engine Isp to cut propellant mass.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Complete the 3 challenges or explore freely.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky5" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><radialGradient id="tEarth5" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient><radialGradient id="tMoon5" cx="35%" cy="35%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="65%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky5)"/>${THUMB_STARS}<path d="M38 86 C86 14 156 16 202 60" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 4" opacity="0.85"/><circle cx="38" cy="86" r="15" fill="url(#tEarth5)" stroke="#bae6fd" stroke-width="1"/><path d="M33 82 q4 -3 8 0 q-3 4 -8 0 Z" fill="#4ade80" opacity="0.6"/><circle cx="202" cy="60" r="9.5" fill="url(#tMoon5)"/><circle cx="199" cy="58" r="2" fill="#64748b" opacity="0.5"/><circle cx="204" cy="63" r="1.5" fill="#64748b" opacity="0.5"/><circle cx="122" cy="34" r="3.5" fill="#fbbf24"/></svg>`,
    formula: 'm_prop = m_dry · (exp(Δv / (g₀·I_sp)) − 1) · 1.05',
    citations: [
      'Patched-conic vis-viva & Kepler transfer model in <code>src/core/flight.js</code>.',
      'Calibrated against <a href="https://www.nasa.gov/history/alsj/a11/a11.html" target="_blank" rel="noopener">Apollo 11</a> burns (within ~0.05 km/s) and IM-1, Chandrayaan-3, Blue Ghost M1, and SLIM timelines (<code>test/flight.spec.js</code>).',
    ],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box lb-flight-box"><canvas data-fly aria-label="3D Earth to Moon trajectory"></canvas></div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Fly Trajectory</span></button>
          <input type="range" min="0" max="1000" step="5" value="0" data-scrub aria-label="Flight progress">
          <span data-ph-lbl>Coasting</span>
        </div>
        <div class="lb-subchart" data-massbar></div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Trip duration</small><b data-v="days"></b></div>
          <div class="lb-stat"><small>Lander Δv</small><b data-v="dv"></b></div>
          <div class="lb-stat"><small>Propellant mass</small><b data-v="prop"></b></div>
          <div class="lb-stat"><small>Earth spin boost</small><b data-v="boost"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="route">
          <div class="lb-field-top"><span>Transfer route</span></div>
          <div class="lb-seg" data-seg="route">
            ${Object.values(ROUTES).map((r) => `<button type="button" data-val="${r.id}" class="${s.route === r.id ? 'is-on' : ''}">${r.label}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="pad">
          <div class="lb-field-top"><label for="l5Pad">Launch pad</label></div>
          <select id="l5Pad">${LAUNCH_SITES.map((p) => `<option value="${p.id}" ${s.launchSite === p.id ? 'selected' : ''}>${p.name} (${p.lat.toFixed(1)}°)</option>`).join('')}</select>
        </div>
        <div class="lb-field" data-ctl="dry">
          <div class="lb-field-top"><label for="l5Dry">Lander dry mass (kg)</label><output data-o="dry"></output></div>
          <input id="l5Dry" type="range" min="300" max="5000" step="100" value="${s.dryKg}">
        </div>
        <div class="lb-field" data-ctl="isp">
          <div class="lb-field-top"><label for="l5Isp">Engine Isp (s)</label><output data-o="isp"></output></div>
          <input id="l5Isp" type="range" min="250" max="450" step="5" value="${s.isp}">
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const canvas = stage.querySelector('[data-fly]');
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      scene3d = noScene();

      let plan = null, path = null, tl = null, cachedKey = '';
      const idxAt = (t) => { let lo = 0, hi = path.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (path[m].t < t) lo = m + 1; else hi = m; } return lo; };

      const showPos = (u) => {
        s.u = clamp(u, 0, 1);
        scrub.value = Math.round(s.u * 1000);
        const t = tl.timeAt(s.u);
        const i = s.u >= 1 ? path.length - 1 : idxAt(t);
        scene3d.setFastForward(tl.isFastForward(s.u));
        scene3d.setIndex(i, 0);
        const ph = plan.phases.find((p) => t >= p.start && t <= p.end) || plan.phases.at(-1);
        stage.querySelector('[data-ph-lbl]').textContent = `${ph.label.split(',')[0]} · Day ${((t - plan.launchMs) / DAY).toFixed(1)}`;
      };

      const update = () => {
        const key = `${s.route}|${s.launchSite}`;
        if (key !== cachedKey) {
          cachedKey = key;
          plan = planFlight(BASE_MS, { route: s.route, launchSite: s.launchSite, lander: 'small' });
          plan.site = { lat: -89.45, lon: -137.31, name: 'South Pole' };
          plan.siteDir = siteDirection(-89.45, -137.31, plan.touchdownMs);
          path = flightPath(plan, 0, phaseTimes(plan, 100));
          tl = flightTimeline(plan, { scale: 1.0 });
          scene3d.setPlan(plan, path);
          showPos(s.u);
        }
        const ve = (9.80665 * s.isp) / 1000;
        const propKg = s.dryKg * (Math.exp(plan.landerDv / ve) - 1) * 1.05;
        const wetKg = s.dryKg + propKg;

        ctrl.querySelector('[data-o="dry"]').textContent = `${s.dryKg.toLocaleString('en-GB')} kg`;
        ctrl.querySelector('[data-o="isp"]').textContent = `${s.isp} s`;
        stage.querySelector('[data-v="days"]').textContent = `${plan.doorToDoorDays < 20 ? plan.doorToDoorDays.toFixed(1) : Math.round(plan.doorToDoorDays)} d`;
        stage.querySelector('[data-v="dv"]').textContent = `${plan.landerDv.toFixed(2)} km/s`;
        stage.querySelector('[data-v="prop"]').textContent = `${Math.round(propKg).toLocaleString('en-GB')} kg`;
        stage.querySelector('[data-v="boost"]').textContent = `+${plan.launchGeom.spinBoostKms.toFixed(2)} km/s`;

        const dryPct = Math.round((s.dryKg / wetKg) * 100);
        const propPct = 100 - dryPct;
        const lambda = s.dryKg / wetKg;
        const fairingOk = wetKg <= 3000;
        stage.querySelector('[data-massbar]').innerHTML = `
          <h4>Rocket Equation Mass Breakdown (Wet: ${Math.round(wetKg).toLocaleString('en-GB')} kg · λ = ${lambda.toFixed(3)} · Fairing ≤ 3,000 kg: <span style="color:${fairingOk ? '#30d158' : '#ff453a'}">${fairingOk ? 'PASS' : 'OVER CAP'}</span>)</h4>
          <div class="lb-stack">
            <span style="width:${dryPct}%;background:#38bdf8">${dryPct}% Dry</span>
            <span style="width:${propPct}%;background:#f59e0b">${propPct}% Propellant</span>
          </div>`;

        const padName = LAUNCH_SITES.find((p) => p.id === s.launchSite)?.name || s.launchSite;
        ctx.setEquation?.(`m_prop = ${s.dryKg} × (exp(${plan.landerDv.toFixed(2)} / ${ve.toFixed(2)}) − 1) × 1.05 = ${Math.round(propKg)} kg | λ = ${lambda.toFixed(3)}`);
        ctx.setSnap?.([ROUTES[s.route]?.label || s.route, padName, String(s.isp), String(Math.round(propKg)), lambda.toFixed(3)]);
        scene3d?.setPropellantRatio?.(propKg, s.dryKg);
        ctx.setMetrics?.({ dryKg: s.dryKg, wetKg, spinBoostKms: plan.launchGeom.spinBoostKms, lambda, days: plan.doorToDoorDays });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + (dt * getLabSpeed()) / tl.duration);
        showPos(s.u);
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => {
        s.playing = false;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Fly Trajectory</span>`;
      };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); showPos(Number(scrub.value) / 1000); });
      ctrl.querySelector('#l5Pad').addEventListener('change', (e) => { s.launchSite = e.target.value; update(); });
      ctrl.querySelector('#l5Dry').addEventListener('input', (e) => { s.dryKg = Number(e.target.value); update(); });
      ctrl.querySelector('#l5Isp').addEventListener('input', (e) => { s.isp = Number(e.target.value); update(); });
      ctrl.querySelectorAll('[data-seg="route"] button').forEach((b) => b.addEventListener('click', () => {
        s.route = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="route"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
      if (hasWebGL()) {
        import('../scene/flightScene.js').then(({ createFlightScene }) => {
          if (!canvas.isConnected) return;
          scene3d = createFlightScene(canvas);
          stage.__vpTarget = scene3d;
          if (plan && path) {
            scene3d.setPlan(plan, path);
            showPos(s.u);
          }
          update();
        });
      } else {
        showNoWebGL(canvas.parentElement, 'Trajectory 3D');
      }
    },
    exportRows: () => {
      const rows = [['Route', 'Duration (days)', 'Lander dv (km/s)', 'Propellant (kg)']];
      const ve = (9.80665 * s.isp) / 1000;
      for (const r of Object.keys(ROUTES)) {
        const p = planFlight(BASE_MS, { route: r, launchSite: s.launchSite });
        const prop = s.dryKg * (Math.exp(p.landerDv / ve) - 1) * 1.05;
        rows.push([ROUTES[r].label, p.doorToDoorDays.toFixed(1), p.landerDv.toFixed(2), Math.round(prop)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// Shell & Router
// =============================================================================
const LABS = [
  labSolar(), labHorizon(), labComms(), labBattery(), labRocket(),
  labGravity(), labThermal(), labEclipse(), labRover(), labCrater(), labTides(), labIsru(),
];
const isCollegeLevel = (lvl) => /college/i.test(String(lvl || ''));
const levelLabel = (lvl) => (isCollegeLevel(lvl) ? 'Intro College' : 'High School');
const levelCls = (lvl) => (isCollegeLevel(lvl) ? 'is-college' : 'is-hs');

const HERO_3D_LABS = new Set(['rocket', 'gravity', 'eclipse', 'rover', 'crater', 'tides', 'isru']);
const CORE_BY_LEVEL = {
  solar: { 0: ['mode', 'lat', 'ghost'], 1: ['mode', 'lat', 'ghost'] },
  horizon: { 0: ['month', 'site'], 1: ['month', 'mast', 'ghost', 'site'], 2: ['site', 'month'] },
  comms: { 0: ['site'], 1: ['preset', 'kbps', 'site'] },
  battery: { 0: ['cap', 'load'], 1: ['site', 'load', 'cap'] },
  rocket: { 0: ['dry', 'isp'], 1: ['pad', 'route'] },
  gravity: { 0: ['angle', 'body'], 1: ['v0', 'angle', 'target'] },
  thermal: { 0: ['lat'], 1: ['lat', 'albedo'] },
  eclipse: { 0: ['offset'], 1: ['offset', 'dist'], 2: ['dist', 'offset'] },
  rover: { 0: ['speed', 'slope'], 1: ['soil', 'slope', 'mass'] },
  crater: { 0: ['diam', 'vel'] },
  tides: { 0: ['dist'], 1: ['dist'] },
  isru: { 0: ['power', 'ice', 'days'], 1: ['of', 'boil', 'power', 'days'] },
};

const root = document.getElementById('labsRoot');
root.innerHTML = `
  <header class="lb-top">
    <div class="lb-brand">
      <button type="button" class="lb-chip" data-all-labs hidden>${icon('chevronLeft', 14)} All Labs</button>
      <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="21" cy="10" r="3" fill="#ffb300"/></svg>
      <div class="lb-brand-copy"><h1 data-brand-title>Lunar Science Labs</h1><span data-brand-sub>Interactive physics · NASA LOLA &amp; JPL</span></div>
    </div>
    <div class="lb-layer-tabs" data-layer-tabs hidden role="navigation" aria-label="Lab modes">
      <button type="button" data-layer-view="lab" class="is-on">Lab</button>
      <button type="button" data-layer-view="read">Easy Read</button>
      <button type="button" data-layer-view="guide">Practical Guide</button>
      <button type="button" data-layer-view="quiz">Quiz</button>
      <button type="button" data-layer-view="cards">Key Cards</button>
    </div>
    <div class="lb-actions">
      <button type="button" class="lb-chip lb-icon-btn" data-eff-btn title="Efficient mode">${icon('zap', 15)}</button>
      <button type="button" class="lb-chip lb-icon-btn" data-theme-toggle aria-label="Toggle light or dark theme" title="Toggle theme"></button>
      <a class="lb-chip is-cta" href="./#pro">Planner</a>
    </div>
  </header>
  <section class="lb-catalog" data-catalog hidden></section>
  <main class="lb-workspace-shell" data-workspace-shell hidden>
    <div class="lb-wrap" data-workspace>
      <section class="lb-stage-card" data-stage-card></section>
      <div class="lb-split-handle" data-split-handle role="separator" aria-orientation="vertical" aria-label="Resize 3D stage and control sidebar" tabindex="0"></div>
      <aside class="lb-ctrl-card" data-ctrl-card></aside>
    </div>
  </main>
  <section class="lb-companion" data-companion hidden></section>`;

const themeToggleBtn = root.querySelector('[data-theme-toggle]');
const brandTitleEl = root.querySelector('[data-brand-title]');
const brandSubEl = root.querySelector('[data-brand-sub]');
const syncThemeBtn = () => {
  const isDark = document.documentElement.dataset.theme === 'dark';
  if (themeToggleBtn) themeToggleBtn.innerHTML = icon(isDark ? 'sun' : 'moon', 15);
};
applyTheme(document.documentElement.dataset.themeMode || 'dark');
const effBtn = root.querySelector('[data-eff-btn]');
bindEfficientButton(effBtn);
effBtn?.addEventListener('click', () => {
  requestAnimationFrame(() => {
    if (!catalogEl.hidden && !document.documentElement.hasAttribute('data-efficient')) {
      populateStudioThumbs(catalogEl);
    }
  });
});
syncThemeBtn();
themeToggleBtn?.addEventListener('click', () => {
  playLabSound('click');
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  syncThemeBtn();
});

const catalogEl = root.querySelector('[data-catalog]');
const workShellEl = root.querySelector('[data-workspace-shell]');
const workspaceEl = root.querySelector('[data-workspace]');
const splitHandleEl = root.querySelector('[data-split-handle]');
const companionEl = root.querySelector('[data-companion]');
const allLabsBtn = root.querySelector('[data-all-labs]');
const layerTabsEl = root.querySelector('[data-layer-tabs]');

{
  const savedPct = parseFloat(sessionStorage.getItem('lsp.splitLeft') || '64');
  const clampPct = (v) => Math.max(50, Math.min(74, Number.isFinite(v) ? v : 64));
  const applySplit = (pct) => {
    const next = clampPct(pct);
    workspaceEl?.style.setProperty('--lb-split-left', `${next.toFixed(1)}%`);
    try { sessionStorage.setItem('lsp.splitLeft', next.toFixed(1)); } catch {}
  };
  applySplit(savedPct);

  if (splitHandleEl && workspaceEl) {
    let dragging = false;
    const onMove = (clientX) => {
      const rect = workspaceEl.getBoundingClientRect();
      if (!rect.width) return;
      applySplit(((clientX - rect.left) / rect.width) * 100);
      window.dispatchEvent(new Event('resize'));
    };
    splitHandleEl.addEventListener('pointerdown', (e) => {
      dragging = true;
      splitHandleEl.classList.add('is-dragging');
      document.body.style.userSelect = 'none';
      splitHandleEl.setPointerCapture?.(e.pointerId);
    });
    window.addEventListener('pointermove', (e) => { if (dragging) onMove(e.clientX); });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      splitHandleEl.classList.remove('is-dragging');
      document.body.style.userSelect = '';
      window.dispatchEvent(new Event('resize'));
    });
    splitHandleEl.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const cur = parseFloat(workspaceEl.style.getPropertyValue('--lb-split-left') || '64');
      applySplit(cur + (e.key === 'ArrowRight' ? 2 : -2));
      window.dispatchEvent(new Event('resize'));
    });
  }
}

let activeLab = null, activeView = 'lab', activeVpChrome = null, activeShelf = 'all', levelFilter = 'all';
let lastCatalogScrollY = 0;

function syncLabTabLabel(lab) {
  const labTabBtn = layerTabsEl.querySelector('[data-layer-view="lab"]');
  if (!labTabBtn || !lab) return;
  const isEff = document.documentElement.hasAttribute('data-efficient');
  const usesHero3D = HERO_3D_LABS.has(lab.id) && hasWebGL() && !isEff;
  labTabBtn.textContent = usesHero3D ? '3D Lab' : 'Interactive Lab';
}

function setLayerTabs(view, lab) {
  activeView = view;
  layerTabsEl.hidden = false;
  syncLabTabLabel(lab || activeLab);
  layerTabsEl.querySelectorAll('[data-layer-view]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.layerView === view);
  });
}

window.addEventListener('lsp-efficient', () => {
  if (!activeLab) return;
  syncLabTabLabel(activeLab);
  if (activeView === 'quiz' || activeView === 'cards') {
    openCompanion(activeLab.id, activeView);
  }
});

layerTabsEl.querySelectorAll('[data-layer-view]').forEach((b) => {
  b.addEventListener('click', () => {
    if (!activeLab) return;
    playLabSound('click');
    const v = b.dataset.layerView;
    location.hash = v === 'lab' ? `lab=${activeLab.id}` : `lab=${activeLab.id}&view=${v}`;
  });
});

function openCatalog({ restoreScroll = false } = {}) {
  activeVpChrome?.cleanup?.();
  activeVpChrome = null;
  activeLab?.cleanup?.();
  activeLab = null;
  if (brandTitleEl) brandTitleEl.textContent = 'Lunar Science Labs';
  if (brandSubEl) brandSubEl.textContent = 'Interactive physics · NASA LOLA & JPL';
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
  allLabsBtn.hidden = true;
  layerTabsEl.hidden = true;
  document.body.classList.remove('is-lab-view', 'is-studio-split');
  workShellEl.hidden = true;
  companionEl.hidden = true;
  catalogEl.hidden = false;

  renderHub({
    container: catalogEl,
    labs: LABS,
    levelFilter,
    activeShelf,
    onLevelChange: (lvl) => { levelFilter = lvl; openCatalog(); },
    onShelfChange: (sh) => { activeShelf = sh; openCatalog(); },
    onOpenLab: (id, view) => {
      if (!catalogEl.hidden) lastCatalogScrollY = window.scrollY || 0;
      location.hash = view === 'lab' ? `lab=${id}` : `lab=${id}&view=${view}`;
    },
    onResetProgress: () => {
      clearMissionProgress();
      openCatalog();
    },
  });

  if (restoreScroll && lastCatalogScrollY > 0) {
    const targetY = lastCatalogScrollY;
    lastCatalogScrollY = 0;
    window.scrollTo({ top: targetY, behavior: 'instant' });
    requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: 'instant' }));
  }
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '');
  const parts = Object.fromEntries(raw.split('&').filter(Boolean).map((p) => {
    const [k, v] = p.split('=');
    return [decodeURIComponent(k), decodeURIComponent(v || '')];
  }));
  return { labId: parts.lab || '', view: parts.view || 'lab' };
}

function openLab(id) {
  if (!catalogEl.hidden && window.scrollY > 0) lastCatalogScrollY = window.scrollY;
  activeVpChrome?.cleanup?.();
  activeVpChrome = null;
  activeLab?.cleanup?.();
  const labIdx = Math.max(0, LABS.findIndex((l) => l.id === id));
  const lab = LABS[labIdx] || LABS[0];
  activeLab = lab;

  if (brandTitleEl) brandTitleEl.textContent = lab.title;
  if (brandSubEl) brandSubEl.textContent = `${lab.kicker} · NASA LOLA & JPL`;

  const nextHash = `lab=${encodeURIComponent(lab.id)}`;
  if (location.hash !== `#${nextHash}`) history.replaceState(null, '', `#${nextHash}`);

  allLabsBtn.hidden = false;
  document.body.classList.add('is-lab-view', 'is-studio-split');
  setLayerTabs('lab', lab);
  catalogEl.hidden = true;
  companionEl.hidden = true;
  workShellEl.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });

  const stageCard = root.querySelector('[data-stage-card]');
  const ctrlCard = root.querySelector('[data-ctrl-card]');

  stageCard.innerHTML = `
    <div class="lb-hud-host" data-hud-host></div>
    <div class="lb-stage-viewport" data-stage></div>`;

  ctrlCard.innerHTML = `
    <div class="lb-ctrl-scroll" data-ctrl-scroll>
      <div class="lb-ctrl-head-inline">
        <div class="lb-title-row">
          <h2>${lab.title}</h2>
          <span class="lb-lvl-badge ${levelCls(lab.level)}">${esc(levelLabel(lab.level))}</span>
        </div>
        <p class="lb-hook-q">${esc(lab.mission?.question || lab.sub)}</p>
      </div>
      ${lab.mission ? '<div class="lb-mission" data-mission></div>' : ''}
      <div class="lb-controls" data-ctrls></div>
      <details class="lb-drawer lb-ref-drawer" data-ref-drawer>
        <summary>Background, Standards &amp; Full Sweep Export</summary>
        <div class="lb-drawer-body">
          <div class="lb-formula-row">
            <div>
              <div class="lb-formula" data-formula-box></div>
              <div class="lb-live-eq" data-live-eq></div>
            </div>
            <button type="button" class="lb-btn" data-a="csv">${icon('download', 13)} Export Sweep CSV</button>
          </div>
          <section class="lb-meta-shell" data-meta-host></section>
          <ul class="lb-cites" data-cites-list></ul>
        </div>
      </details>
    </div>
    <div class="lb-ctrl-dock" data-ctrl-dock>
      <button type="button" class="lb-btn is-primary" data-dock-log>+ Log Trial</button>
      <button type="button" class="lb-btn" data-a="reset" title="Reset this challenge">${icon('reset', 14)} Reset</button>
      <button type="button" class="lb-btn is-ok" data-dock-next hidden>Next challenge →</button>
    </div>`;

  const hudHost = stageCard.querySelector('[data-hud-host]');
  const stageEl = stageCard.querySelector('[data-stage]');
  const ctrlEl = ctrlCard.querySelector('[data-ctrls]');
  const missionHost = ctrlCard.querySelector('[data-mission]');
  const metaHost = ctrlCard.querySelector('[data-meta-host]');
  const formulaBox = ctrlCard.querySelector('[data-formula-box]');
  const liveEqEl = ctrlCard.querySelector('[data-live-eq]');
  const citesList = ctrlCard.querySelector('[data-cites-list]');
  const dockNextBtn = ctrlCard.querySelector('[data-dock-next]');
  if (formulaBox) formulaBox.textContent = lab.formula;
  if (citesList) citesList.innerHTML = (lab.citations || []).map((ct) => `<li>${ct}</li>`).join('');

  activeVpChrome = mountViewportChrome({ stageCard, lab, labIndex: labIdx });
  const dataLogger = mountDataLogger({ host: hudHost, lab, downloadCsv });

  const syncDockNext = () => {
    if (!dockNextBtn || !missionHost) return;
    const inlineNext = missionHost.querySelector('.lm-diag [data-m="next"], .lm-diag [data-m="summary"]');
    dockNextBtn.hidden = !inlineNext;
    if (inlineNext) dockNextBtn.textContent = inlineNext.textContent;
  };
  dockNextBtn?.addEventListener('click', () => {
    const inlineNext = missionHost?.querySelector('.lm-diag [data-m="next"], .lm-diag [data-m="summary"]');
    inlineNext?.click();
  });

  let runner = null;
  let lastLoggedSolveKey = '';
  const labCtx = {
    setChallenges: () => {},
    setSnap: (arr) => dataLogger?.setSnap(arr),
    setPrediction: () => {},
    autoLogTrial: () => dataLogger?.autoLog(),
    setEquation: (txt) => {
      if (liveEqEl) liveEqEl.textContent = txt;
      dataLogger?.setEquation(txt);
    },
    setMetrics: (x) => {
      const wasSolved = runner?.solvedNow;
      runner?.setMetrics(x);
      if (runner?.solvedNow && !wasSolved) {
        const key = `${lab.id}:${runner.levelIdx}`;
        if (key !== lastLoggedSolveKey) {
          lastLoggedSolveKey = key;
          dataLogger?.autoLog();
        }
      }
      syncDockNext();
      activeVpChrome?.updateTelemetry(stageEl);
    },
  };

  function rebindLab() {
    lab.cleanup?.();
    lastLoggedSolveKey = '';
    lab.renderStage(stageEl);
    lab.renderControls(ctrlEl);
    applyProgressiveDisclosure({ ctrlEl, lab, runner, coreByLevel: CORE_BY_LEVEL });
    lab.bind(stageEl, ctrlEl, labCtx);
    syncDockNext();
    activeVpChrome?.updateTelemetry(stageEl);
  }

  runner = lab.mission ? mountDiscovery({
    lab,
    host: missionHost,
    relaunch: (partial) => {
      if (lab.onChallengeSwitch) lab.onChallengeSwitch(partial);
      Object.assign(lab.state, partial);
      rebindLab();
    },
  }) : null;

  lab.renderStage(stageEl);
  lab.renderControls(ctrlEl);
  applyProgressiveDisclosure({ ctrlEl, lab, runner, coreByLevel: CORE_BY_LEVEL });
  lab.bind(stageEl, ctrlEl, labCtx);
  syncDockNext();
  activeVpChrome?.updateTelemetry(stageEl);

  renderMetadataBlock({
    host: metaHost,
    lab,
    onNavigate: (view) => { location.hash = `lab=${lab.id}&view=${view}`; },
  });

  ctrlCard.querySelector('[data-dock-log]')?.addEventListener('click', () => {
    dataLogger?.logManual();
  });
  ctrlCard.querySelector('[data-a="reset"]').addEventListener('click', () => {
    playLabSound('click');
    if (runner) runner.resetChallenge();
    else { lab.reset(); rebindLab(); }
  });
  ctrlCard.querySelector('[data-a="csv"]')?.addEventListener('click', () => {
    playLabSound('record');
    downloadCsv(`lunar-lab-${lab.id}.csv`, lab.exportRows());
  });
}

function openCompanion(id, view) {
  activeVpChrome?.cleanup?.();
  activeVpChrome = null;
  activeLab?.cleanup?.();
  const lab = LABS.find((l) => l.id === id) || LABS[0];
  activeLab = lab;

  if (brandTitleEl) brandTitleEl.textContent = lab.title;
  if (brandSubEl) brandSubEl.textContent = `${lab.kicker} · NASA LOLA & JPL`;

  allLabsBtn.hidden = false;
  document.body.classList.add('is-lab-view');
  document.body.classList.remove('is-studio-split');
  setLayerTabs(view, lab);
  catalogEl.hidden = true;
  workShellEl.hidden = true;
  companionEl.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });

  const onNavigate = (nextView) => {
    location.hash = nextView === 'lab' ? `lab=${lab.id}` : `lab=${lab.id}&view=${nextView}`;
  };

  if (view === 'read') renderEasyRead({ container: companionEl, lab, onNavigate });
  else if (view === 'quiz') renderQuiz({ container: companionEl, lab, onNavigate });
  else if (view === 'cards') renderKeyCards({ container: companionEl, lab, onNavigate });
  else renderPracticalGuide({ container: companionEl, lab, onNavigate });
}

allLabsBtn.addEventListener('click', () => { playLabSound('click'); openCatalog({ restoreScroll: true }); });
function route() {
  const parsed = parseHash();
  if (parsed.labId && LABS.some((l) => l.id === parsed.labId)) {
    if (['read', 'guide', 'quiz', 'cards'].includes(parsed.view)) openCompanion(parsed.labId, parsed.view);
    else openLab(parsed.labId);
  } else {
    openCatalog({ restoreScroll: !!activeLab });
  }
}
window.addEventListener('hashchange', route);
route();
