import './labs.css';
import '../ui/efficient.css';
import { bindEfficientButton } from '../ui/motion.js';
import { mountMission, missionStars, missionDone, missionProgress, clearMissionProgress } from './challenge.js';
import { SOLAR_MISSION, HORIZON_MISSION, MONTHS } from './missions.js';
import { COMMS_MISSION, BATTERY_MISSION, ROCKET_MISSION } from './extraMissions.js';
import {
  buildClassroomUrl,
  buildGradebookCsv,
  buildLmsPromptText,
  buildPrintableWorksheetHtml,
  buildStudentReportHtml,
  checkPracticalGuess,
  downloadTextFile,
  getPracticalSpec,
  isTeacherUnlocked,
  lockTeacher,
  parseStudentReportHtml,
  setTeacherCode,
  unlockTeacher,
} from './report.js';
import '@fontsource/inter/400.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/700.css';

import sites from '../data/sites.js';
import { icon } from '../experience/icons.js';
import { clamp, SYNODIC_MONTH_DAYS } from '../core/constants.js';
import { PANEL_MODES, SOLAR_CONSTANT_W_M2, DEFAULT_POWER_CONFIG, incidenceCos, solarPower, simulateBattery } from '../core/power.js';
import { prepareSite, scanWindow, evaluate, DEFAULT_CONFIG } from '../core/analysis.js';
import { horizonAt } from '../core/horizon.js';
import { RADIO_PRESETS, DEFAULT_COMMS_CONFIG } from '../core/comms.js';
import { planFlight, flightPath, phaseTimes, siteDirection, ROUTES, LAUNCH_SITES } from '../core/flight.js';
import { flightTimeline } from '../experience/flightPacing.js';
import { createSpotlight } from '../experience/spotlight.js';
import { labGravity, labThermal, labEclipse, labRover, labCrater, labTides, labIsru } from './extraLabs.js';
import { LAB_ACADEMIC, LAB_TEACHER_META, computeReplicateStats, getAcademicForTrack, renderScatterPlot, rowsToTsv } from './academic.js';
import { hasWebGL, showNoWebGL, noScene } from '../ui/webgl.js';

const DAY = 86400000;
const BASE_MS = Date.UTC(2027, 2, 1, 12);
const JAN_MS = Date.UTC(2027, 0, 1, 12);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('lsp.theme', theme); } catch {}
  const btn = document.querySelector('[data-theme-btn]');
  if (btn) btn.innerHTML = icon(theme === 'dark' ? 'sun' : 'moon', 16);
}
applyTheme((() => { try { return localStorage.getItem('lsp.theme') || 'dark'; } catch { return 'dark'; } })());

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
// LAB 1: Solar Power & Panel Geometry
// =============================================================================
function labSolar() {
  const def = { latDeg: -89, mode: 'horizontal', areaM2: 2.0, effPct: 29, sunAzDeg: 0, compareGhost: true, playing: false };
  const s = { ...def };
  let raf = 0;
  const sunElForLat = (latDeg, azDeg) => {
    const maxEl = clamp(90 - Math.abs(latDeg) + 1.5, 1.5, 90);
    if (Math.abs(latDeg) > 75) return 1.5 * Math.cos((azDeg * Math.PI) / 180);
    return maxEl * Math.sin((azDeg * Math.PI) / 180);
  };

  return {
    id: 'solar',
    state: s,
    mission: SOLAR_MISSION,
    category: 'energy',
    level: 'High School',
    time: '10–15 min',
    kicker: 'Lab 1 · Energy & Geometry',
    title: 'Solar Power & Panel Geometry',
    sub: 'Sweep the Sun across the sky to see why flat top-deck panels fail at the South Pole while vertical tracking panels thrive.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'What you’re looking at', body: 'Top: your lander and its solar panel as the Sun moves. Bottom: how much power (Watts) it makes across a full 360° lunar day.', why: 'At the Moon’s South Pole, the Sun stays almost sideways (~1.5° up). Flat roof panels barely catch any rays, whereas vertical panels face the Sun head-on!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Sweep the Sun', body: 'Press Sweep Sun (or drag the slider) to move the Sun around all 360° of the lunar sky and watch the power curve update live.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Live power numbers', body: 'cos(incidence) shows how directly sunlight hits the panel (100% = head-on). Vertical vs Horiz. shows how many times stronger a vertical wing is here.', mood: 'think' },
      { target: '.lb-controls', title: 'Experiment with geometry', body: 'Slide Landing latitude from −90° (South Pole) to 0° (Equator) and switch between Horizontal, Vertical Tracking, and Two-Axis panels.', why: 'Apollo 11 landed near the equator where the Sun goes high overhead, so flat panels worked great. Artemis at the South Pole needs upright panels!', mood: 'happy' },
      { target: '.lb-challenges', title: 'Classroom Challenges', body: 'Complete these 3 goals to unlock the full lab—they check your live settings automatically!', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tReg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient><linearGradient id="tFoil1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcd34d"/><stop offset="60%" stop-color="#d97706"/><stop offset="100%" stop-color="#92400e"/></linearGradient><radialGradient id="tSun1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="35%" stop-color="#ffb300" stop-opacity="0.8"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky1)"/>${THUMB_STARS}<path d="M0 96 L45 87 L98 94 L152 84 L205 93 L240 88 L240 120 L0 120 Z" fill="#131b2e"/><circle cx="186" cy="34" r="28" fill="url(#tSun1)"/><circle cx="186" cy="34" r="7" fill="#fef08a"/><g stroke="#fbbf24" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55"><line x1="186" y1="34" x2="108" y2="70"/><line x1="186" y1="26" x2="88" y2="66"/></g><path d="M0 98 Q120 88 240 98 L240 120 L0 120 Z" fill="url(#tReg1)" stroke="rgba(148,163,184,0.22)"/><g stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round"><line x1="100" y1="90" x2="93" y2="99"/><line x1="116" y1="90" x2="123" y2="99"/></g><polygon points="97,79 119,79 121,91 95,91" fill="url(#tFoil1)"/><line x1="108" y1="79" x2="108" y2="70" stroke="#cbd5e1" stroke-width="2"/><line x1="86" y1="65" x2="130" y2="75" stroke="#0284c7" stroke-width="5.5" stroke-linecap="round"/><line x1="86" y1="65" x2="130" y2="75" stroke="#38bdf8" stroke-width="3" stroke-linecap="round"/></svg>`,
    formula: 'P = I₀ · cos(θ_incidence) · A · η   (I₀ = 1361 W/m² at 1 AU)',
    citations: [
      'Total Solar Irradiance I₀ = 1361 W/m² at 1 AU — <a href="https://lasp.colorado.edu/sorce/" target="_blank" rel="noopener">Kopp &amp; Lean (2011), SORCE/TIM</a>.',
      'Lunar axial obliquity 1.54° relative to the ecliptic — <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a>.',
      'Cosine incidence model in <code>src/core/power.js</code>.',
    ],
    notebookCols: ['Lat (°)', 'Mode', 'Sun El (°)', 'cos(θ)', 'Power (W)'],
    defaultPlot: [0, 4],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 700 350" data-svg role="img" aria-label="Sun angle, panel geometry, and 360 degree power curve"></svg></div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Sweep Sun</span></button>
          <input type="range" min="0" max="355" step="5" value="${s.sunAzDeg}" data-scrub aria-label="Sun azimuth">
          <span data-az-lbl>Az ${s.sunAzDeg}°</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Sun elevation</small><b data-v="el"></b></div>
          <div class="lb-stat"><small>cos(incidence)</small><b data-v="cos"></b></div>
          <div class="lb-stat" data-st="w"><small>Array output</small><b data-v="w"></b></div>
          <div class="lb-stat" data-ctl="ratio"><small>Vertical vs Horiz.</small><b data-v="ratio"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="lat">
          <div class="lb-field-top"><label for="l1Lat">Landing latitude</label><output data-o="lat"></output></div>
          <input id="l1Lat" type="range" min="-90" max="0" step="1" value="${s.latDeg}">
        </div>
        <div class="lb-field" data-ctl="mode">
          <div class="lb-field-top"><span>Solar array orientation</span></div>
          <div class="lb-seg" data-seg="mode">
            ${[['vertical_tracking', 'Vertical tracking'], ['horizontal', 'Horizontal'], ['fixed_vertical', 'Fixed vertical'], ['two_axis', 'Two-axis']].map(([k, lbl]) => `<button type="button" data-val="${k}" class="${s.mode === k ? 'is-on' : ''}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="area">
          <div class="lb-field-top"><label for="l1Area">Panel area (m²)</label><output data-o="area"></output></div>
          <input id="l1Area" type="range" min="0.5" max="6" step="0.5" value="${s.areaM2}">
        </div>
        <div class="lb-field" data-ctl="eff">
          <div class="lb-field-top"><label for="l1Eff">Solar cell efficiency (%)</label><output data-o="eff"></output></div>
          <input id="l1Eff" type="range" min="10" max="40" step="1" value="${s.effPct}">
        </div>
        <label class="lb-toggle" data-ctl="ghost"><input type="checkbox" id="l1Ghost" ${s.compareGhost ? 'checked' : ''}> Compare Vertical Tracking vs. Horizontal curve</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');

      const update = () => {
        const isPracEff = !!ctx.practicalSpec;
        const effPct = isPracEff ? ctx.practicalSpec.value : s.effPct;
        const sunEl = sunElForLat(s.latDeg, s.sunAzDeg);
        const lit = sunEl > -0.25;
        const cfg = (m) => ({ ...DEFAULT_POWER_CONFIG, mode: m, areaM2: s.areaM2, efficiency: effPct / 100, fixedAzDeg: 0 });
        const cos = lit ? incidenceCos(s.mode, Math.max(0, sunEl), s.sunAzDeg, 0) : 0;
        const p = lit ? solarPower({ sunElDeg: Math.max(0, sunEl), sunAzDeg: s.sunAzDeg, horizonElDeg: -2, sunDistM: 149597870700 }, cfg(s.mode)) : { watts: 0 };
        const pVert = lit ? solarPower({ sunElDeg: Math.max(0, sunEl), sunAzDeg: s.sunAzDeg, horizonElDeg: -2, sunDistM: 149597870700 }, cfg('vertical_tracking')).watts : 0;
        const pHor = lit ? solarPower({ sunElDeg: Math.max(0, sunEl), sunAzDeg: s.sunAzDeg, horizonElDeg: -2, sunDistM: 149597870700 }, cfg('horizontal')).watts : 0;

        ctrl.querySelector('[data-o="lat"]').textContent = `${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'Eq' : 'S'}`;
        ctrl.querySelector('[data-o="area"]').textContent = `${s.areaM2.toFixed(1)} m²`;
        ctrl.querySelector('[data-o="eff"]').textContent = isPracEff ? '? (Practical)' : `${s.effPct}%`;
        const effSlider = ctrl.querySelector('#l1Eff');
        if (effSlider) effSlider.disabled = isPracEff;
        stage.querySelector('[data-az-lbl]').textContent = `Az ${Math.round(s.sunAzDeg)}°`;
        scrub.value = s.sunAzDeg;

        stage.querySelector('[data-v="el"]').textContent = `${sunEl.toFixed(1)}°`;
        stage.querySelector('[data-v="cos"]').textContent = `${(cos * 100).toFixed(0)}%`;
        stage.querySelector('[data-v="w"]').textContent = `${Math.round(p.watts)} W`;
        stage.querySelector('[data-v="ratio"]').textContent = pHor > 1 ? `${(pVert / pHor).toFixed(1)}×` : (pVert > 0 ? '∞' : '–');
        stage.querySelector('[data-st="w"]').className = `lb-stat ${p.watts >= 300 ? 'is-ok' : p.watts >= 120 ? 'is-warn' : 'is-bad'}`;

        // Geometry (top) + 360° power curve (bottom)
        const svg = stage.querySelector('[data-svg]');
        const cx = 350, gy = 166;
        const visEl = clamp(sunEl, -12, 90);
        const rad = (visEl * Math.PI) / 180;
        const sx = cx + Math.cos(rad) * 145, sy = gy - Math.sin(rad) * 128;
        const panelAngle = s.mode === 'horizontal' ? 0 : s.mode === 'two_axis' ? 90 - Math.max(0, sunEl) : 90;
        const pRad = (panelAngle * Math.PI) / 180;
        const halfWing = 16 + s.areaM2 * 6.5;
        const px1 = cx - Math.cos(pRad) * halfWing, py1 = (gy - 42) - Math.sin(pRad) * halfWing;
        const px2 = cx + Math.cos(pRad) * halfWing, py2 = (gy - 42) + Math.sin(pRad) * halfWing;

        // Curve over 0..360° (fixed 6 m² @ 40% ceiling so area & efficiency visibly scale the curve)
        const cL = 52, cR = 674, cT = 234, cB = 320;
        const peakMax = Math.round(6 * 0.4 * SOLAR_CONSTANT_W_M2);
        const curveFor = (m, closeArea = false) => {
          let d = '';
          for (let a = 0; a <= 360; a += 5) {
            const e = sunElForLat(s.latDeg, a);
            const w = e > -0.25 ? solarPower({ sunElDeg: Math.max(0, e), sunAzDeg: a, horizonElDeg: -2, sunDistM: 149597870700 }, cfg(m)).watts : 0;
            const px = cL + (a / 360) * (cR - cL);
            const py = cB - (w / peakMax) * (cB - cT - 6);
            d += `${a === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)} `;
          }
          if (closeArea) d += `L${cR} ${cB} L${cL} ${cB} Z`;
          return d;
        };
        const curX = cL + (s.sunAzDeg / 360) * (cR - cL);
        const curY = cB - (p.watts / peakMax) * (cB - cT - 6);
        const shadowLen = lit ? clamp(38 / Math.max(0.18, Math.sin(Math.max(0.08, rad))), 14, 120) : 0;

        svg.innerHTML = `
          <defs>
            <linearGradient id="lbSky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbReg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient>
            <linearGradient id="lbFoil" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fcd34d"/><stop offset="55%" stop-color="#d97706"/><stop offset="100%" stop-color="#92400e"/></linearGradient>
            <radialGradient id="lbSunGlow"><stop offset="0%" stop-color="#fffbeb"/><stop offset="25%" stop-color="#ffb300" stop-opacity="0.85"/><stop offset="60%" stop-color="#f59e0b" stop-opacity="0.22"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
            <linearGradient id="lbArea1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.02"/></linearGradient>
            <clipPath id="lbSkyClip1"><rect x="0" y="0" width="700" height="202"/></clipPath>
          </defs>
          <rect width="700" height="350" fill="#070a12"/>
          <g clip-path="url(#lbSkyClip1)">
            <rect width="700" height="202" fill="url(#lbSky1)"/>
            ${STARS_SVG}
            <path d="M0 164 L95 152 L175 160 L265 148 L360 158 L460 149 L565 161 L645 152 L700 162 L700 202 L0 202 Z" fill="#131b2e"/>
            ${lit ? `
              <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="46" fill="url(#lbSunGlow)"/>
              <g stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="5 5" opacity="${(0.18 + cos * 0.45).toFixed(2)}">
                <line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${cx}" y2="${gy - 42}"/>
                <line x1="${sx.toFixed(1)}" y1="${(sy - 10).toFixed(1)}" x2="${px1.toFixed(1)}" y2="${py1.toFixed(1)}"/>
                <line x1="${sx.toFixed(1)}" y1="${(sy + 10).toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}"/>
              </g>` : ''}
            <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="9.5" fill="${lit ? '#fef08a' : '#78350f'}" opacity="${lit ? 1 : 0.45}"/>
            <path d="M0 ${gy} Q 350 ${gy - 12} 700 ${gy} L700 202 L0 202 Z" fill="url(#lbReg1)" stroke="rgba(148,163,184,0.22)" stroke-width="1"/>
            <ellipse cx="140" cy="182" rx="22" ry="4" fill="#0f172a" stroke="rgba(148,163,184,0.2)"/>
            <ellipse cx="555" cy="186" rx="28" ry="4.5" fill="#0f172a" stroke="rgba(148,163,184,0.2)"/>
            ${lit ? `<polygon points="${cx - 14},${gy} ${cx + 14},${gy} ${(cx - shadowLen).toFixed(1)},${gy + 7} ${(cx - shadowLen - 16).toFixed(1)},${gy + 7}" fill="rgba(2,6,23,0.65)"/>` : ''}
            <!-- NASA-style Lunar Lander -->
            <g stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round">
              <line x1="${cx - 11}" y1="${gy - 12}" x2="${cx - 21}" y2="${gy + 1}"/>
              <line x1="${cx + 11}" y1="${gy - 12}" x2="${cx + 21}" y2="${gy + 1}"/>
              <line x1="${cx - 25}" y1="${gy + 1}" x2="${cx - 17}" y2="${gy + 1}" stroke-width="3"/>
              <line x1="${cx + 17}" y1="${gy + 1}" x2="${cx + 25}" y2="${gy + 1}" stroke-width="3"/>
            </g>
            <polygon points="${cx - 7},${gy - 8} ${cx + 7},${gy - 8} ${cx + 10},${gy - 2} ${cx - 10},${gy - 2}" fill="#475569"/>
            <polygon points="${cx - 14},${gy - 28} ${cx + 14},${gy - 28} ${cx + 17},${gy - 10} ${cx - 17},${gy - 10}" fill="url(#lbFoil)" stroke="#fef3c7" stroke-width="0.8" stroke-opacity="0.45"/>
            <rect x="${cx - 8}" y="${gy - 24}" width="16" height="9" rx="2" fill="#1e293b" opacity="0.6"/>
            <line x1="${cx}" y1="${gy - 28}" x2="${cx}" y2="${gy - 42}" stroke="#cbd5e1" stroke-width="3"/>
            <line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}" stroke="#0284c7" stroke-width="8" stroke-linecap="round"/>
            <line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}" stroke="#38bdf8" stroke-width="4.5" stroke-linecap="round" opacity="${(0.45 + cos * 0.55).toFixed(2)}"/>
            <text x="${sx.toFixed(1)}" y="${(sy - 16).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="10" font-weight="700">${lit ? 'SUN' : 'BELOW HORIZON'}</text>
          </g>
          <text x="20" y="24" fill="#cbd5e1" font-size="11" font-weight="600">${PANEL_MODES[s.mode].label} · ${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'Eq' : 'S'}</text>
          <text x="${cL}" y="222" fill="#cbd5e1" font-size="11.5" font-weight="600">Power over 360° Sun cycle</text>
          <text x="${cR}" y="222" text-anchor="end" fill="#94a3b8" font-size="11"><tspan fill="#38bdf8">● Selected</tspan>${s.compareGhost ? '  <tspan fill="#4ade80">● Vertical</tspan>  <tspan fill="#f97316">● Horizontal</tspan>' : ''}</text>
          <rect x="${cL}" y="${cT}" width="${cR - cL}" height="${cB - cT}" fill="#0c1220" stroke="rgba(255,255,255,0.1)" rx="8"/>
          <line x1="${cL}" y1="${(cT + cB) / 2}" x2="${cR}" y2="${(cT + cB) / 2}" stroke="rgba(255,255,255,0.06)"/>
          <text x="${cL - 6}" y="${cT + 10}" text-anchor="end" fill="#64748b" font-size="9.5">${Math.round(peakMax)}W</text>
          <text x="${cL - 6}" y="${cB}" text-anchor="end" fill="#64748b" font-size="9.5">0W</text>
          <path d="${curveFor(s.mode, true)}" fill="url(#lbArea1)"/>
          ${s.compareGhost ? `<path d="${curveFor('horizontal')}" fill="none" stroke="#f97316" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.8"/>
            <path d="${curveFor('vertical_tracking')}" fill="none" stroke="#4ade80" stroke-width="1.5" stroke-dasharray="4 3" opacity="0.8"/>` : ''}
          <path d="${curveFor(s.mode)}" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
          <line x1="${curX.toFixed(1)}" y1="${cT}" x2="${curX.toFixed(1)}" y2="${cB}" stroke="#fbbf24" stroke-width="1.5" opacity="0.8"/>
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.5" fill="#fbbf24" stroke="#070a12" stroke-width="1.5"/>
          <text x="${cL}" y="${cB + 15}" fill="#94a3b8" font-size="10">0°</text>
          <text x="${(cL + cR) / 2}" y="${cB + 15}" text-anchor="middle" fill="#94a3b8" font-size="10">180° (Sun Azimuth)</text>
          <text x="${cR}" y="${cB + 15}" text-anchor="end" fill="#94a3b8" font-size="10">360°</text>`;

        ctx.setChallenges([
          { done: s.latDeg <= -85 && s.mode === 'horizontal' && p.watts < 60, title: '1. Observe Polar Failure', text: 'Set latitude ≤ −85° S with a Horizontal panel and record why output collapses.' },
          { done: s.latDeg <= -85 && s.mode === 'vertical_tracking' && p.watts >= 400 && s.areaM2 <= 1.8, title: '2. Smallest 400 W South Pole Array', text: 'At ≤ −85° S with Vertical Tracking, find the smallest panel area (≤ 1.8 m²) delivering ≥ 400 W.' },
          { done: Math.abs(s.latDeg) <= 10 && s.mode === 'horizontal' && p.watts >= 400, title: '3. Contrast with the Equator', text: 'Move near the equator (≤ 10°) with a Horizontal panel to see why Apollo 11 used flat arrays.' },
        ]);
        ctx.setSnap([`${s.latDeg}°`, PANEL_MODES[s.mode].label.split(' ')[0], `${sunEl.toFixed(1)}°`, `${(cos * 100).toFixed(0)}%`, `${Math.round(p.watts)} W`]);
        // Average over the whole Sun cycle (the same 5° steps as the curve), for the mission and live math.
        let sum = 0, n = 0;
        for (let a = 0; a < 360; a += 5) {
          const e = sunElForLat(s.latDeg, a);
          sum += e > -0.25 ? solarPower({ sunElDeg: Math.max(0, e), sunAzDeg: a, horizonElDeg: -2, sunDistM: 149597870700 }, cfg(s.mode)).watts : 0; n++;
        }
        const avgW = sum / n;
        ctx.setEquation?.(lit ? `P = 1361 × ${cos.toFixed(2)} × ${s.areaM2.toFixed(1)} m² × ${isPracEff ? 'η' : (effPct / 100).toFixed(2)} = ${Math.round(p.watts)} W | Day avg: ${Math.round(avgW)} W` : `Sun below horizon → P = 0 W | Day avg: ${Math.round(avgW)} W`);
        ctx.setPrediction?.({ label: 'Array output', value: p.watts, unit: 'W' });
        ctx.setMetrics?.({ watts: p.watts, avgW, mode: s.mode, latDeg: s.latDeg, areaM2: s.areaM2 });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.sunAzDeg = (s.sunAzDeg + dt * 90) % 360;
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
      ctrl.querySelector('#l1Lat').addEventListener('input', (e) => { s.latDeg = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Area').addEventListener('input', (e) => { s.areaM2 = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Eff').addEventListener('input', (e) => { s.effPct = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Ghost').addEventListener('change', (e) => { s.compareGhost = e.target.checked; update(); });
      ctrl.querySelectorAll('[data-seg="mode"] button').forEach((b) => b.addEventListener('click', () => {
        s.mode = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="mode"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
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
  // The 30 days studied start on the 1st of the chosen month of 2027 (season matters at the pole).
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
    tourSteps: [
      { target: '.lb-canvas-box', title: '360° Horizon & Solar Zoom', body: 'Left: the 360° mountain skyline around your lander from real NASA LOLA laser scans. Right: a 10× zoom showing how much of the 0.53° Sun disk clears the ridge.', why: 'The Sun isn’t a single point—it’s 0.53° wide. At the poles, a ridge often slices the Sun in half for hours!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Watch a full lunar month', body: 'Press Play Month (or scrub Day 1–30) to watch the Sun circle the horizon and dip behind crater rims.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Sun vs. Terrain', body: 'Compare Sun elevation against Terrain horizon. When Sun elevation is lower than the terrain, Solar disk visible drops toward 0%.', mood: 'think' },
      { target: '.lb-controls', title: 'Raise the Mast', body: 'Switch between real landing sites (like Connecting Ridge or Shackleton Crater) and raise Mast height up to 50 m to peek over nearby hills.', why: 'Even a 20 m tower at the South Pole can turn a shadowed landing pad into one of the sunniest spots on the Moon!', mood: 'happy' },
      { target: '.lb-challenges', title: 'Classroom Challenges', body: 'Try catching a partial eclipse on the ridge, raising a mast, and verifying Shackleton Crater’s permanent shadow.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><linearGradient id="tTerr2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><radialGradient id="tSun2"><stop offset="0%" stop-color="#fffbeb"/><stop offset="35%" stop-color="#ffb300" stop-opacity="0.8"/><stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky2)"/>${THUMB_STARS}<circle cx="152" cy="54" r="24" fill="url(#tSun2)"/><circle cx="152" cy="54" r="8" fill="#fef08a"/><path d="M0 120 L0 74 L38 66 L76 82 L118 52 L152 60 L194 46 L240 70 L240 120 Z" fill="url(#tTerr2)" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'visibleDisk = f((el_sun − el_horizon) / r_sun),   r_sun ≈ 0.266°',
    citations: [
      'Lunar terrain skylines from <a href="https://pgda.gsfc.nasa.gov/products/78" target="_blank" rel="noopener">NASA LRO LOLA altimetry</a> (20 m south-pole tiles, 240 m polar grid, 1.9 km global DEM).',
      'Solar angular radius & circular-segment disk occlusion in <code>src/core/power.js</code>.',
      'Validated against LROC NAC mosaics (93.5% shadow agreement; <code>docs/VALIDATION.md</code>).',
    ],
    notebookCols: ['Site', 'Mast (m)', 'Day', 'Disk Visible (%)', '30d Sunlit (%)'],
    defaultPlot: [1, 4],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 720 300" data-svg role="img" aria-label="360 degree lunar terrain skyline with solar disk zoom"></svg></div>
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
      let cachedKey = '', cachedCtx = null, cachedScan = null, baseCtx = null, baseId = '';

      const update = () => {
        const isPracMast = !!ctx.practicalSpec;
        const effMast = isPracMast ? ctx.practicalSpec.value : s.mastM;
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, mastHeightM: effMast };
        if (site.id !== baseId) { baseId = site.id; baseCtx = prepareSite(site, null, { ...DEFAULT_CONFIG, mastHeightM: 2 }); }
        const key = `${site.id}|${effMast}|${s.month}`;
        if (key !== cachedKey) {
          cachedKey = key;
          cachedCtx = prepareSite(site, null, cfg);
          cachedScan = scanWindow(cachedCtx, startMs(), 30, cfg);
        }
        const ms = startMs() + s.dayOffset * DAY;
        const ev = evaluate(ms, cachedCtx, cfg, { withDsn: false });

        ctrl.querySelector('[data-o="mast"]').textContent = isPracMast ? '? (Practical)' : `${s.mastM.toFixed(1)} m`;
        const mastSlider = ctrl.querySelector('#l2Mast');
        if (mastSlider) mastSlider.disabled = isPracMast;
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

        // Zoomed-in 0.53° solar disk inset on the right (x=556..702)
        const zx = 629, zy = 148, zScale = 80; // 1° = 80 px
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
          <text x="629" y="280" text-anchor="middle" fill="#fbbf24" font-size="12" font-weight="700" class="lb-maskable">${Math.round(ev.sun.fraction * 100)}% visible</text>`;

        ctx.setChallenges([
          { done: ev.sun.fraction > 0.05 && ev.sun.fraction < 0.95, title: '1. Catch Partial Occlusion', text: 'Scrub the month to catch the 0.53° Sun disk sliced by a ridge (5%–95% visible).' },
          { done: s.siteId === 'ridge' && cachedScan.stats.litFraction >= 0.65, title: '2. Minimum Mast for ≥ 65% Duty Cycle', text: 'At Connecting Ridge, find the minimum mast height that achieves ≥ 65% 30-day sunlight.' },
          { done: s.siteId === 'shackleton' && cachedScan.stats.litFraction === 0, title: '3. Permanent Shadow Cold Trap', text: 'Inspect Shackleton crater floor to verify 0% sunlight (cold trap for water ice).' },
        ]);
        ctx.setSnap([site.short || site.name, isPracMast ? '?' : `${s.mastM} m`, `${(s.dayOffset + 1).toFixed(1)}`, `${Math.round(ev.sun.fraction * 100)}%`, `${Math.round(cachedScan.stats.litFraction * 100)}%`]);
        ctx.setEquation?.(`(el_sun − el_hor) / 0.266° = (${ev.sun.el.toFixed(2)}° − (${ev.sun.horizon.toFixed(2)}°)) / 0.266° = ${((ev.sun.el - ev.sun.horizon) / 0.266).toFixed(2)} → ${Math.round(ev.sun.fraction * 100)}% disk visible`);
        ctx.setPrediction?.({ label: 'Solar disk visible', value: ev.sun.fraction * 100, unit: '%' });
        ctx.setMetrics?.({ siteId: site.id, mastM: effMast, month: s.month, litFraction: cachedScan.stats.litFraction, longestDarkH: cachedScan.stats.longestDarkH });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 6) % 29.5;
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
  return {
    id: 'comms',
    state: s,
    mission: COMMS_MISSION,
    category: 'orbital',
    level: 'AP / Intro College',
    time: '15 min',
    kicker: 'Lab 3 · Radio & Ephemeris',
    title: 'Earth Libration & RF Link Budget',
    sub: 'Watch Earth wobble across the polar horizon, track Deep Space Network handoffs, and balance your RF link budget.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Earth’s 28-Day Wobble', body: 'This tracks Earth’s position in the lunar sky over 28 days relative to local mountains, plus which NASA Deep Space Network dish can see it.', why: 'Even though the same side of the Moon faces Earth, optical libration makes Earth bob ±7°—enough for polar hills to block your radio!', mood: 'happy' },
      { target: '[data-waterfall]', title: 'RF Link Budget', body: 'See every decibel in your radio connection: transmitter power (EIRP), 384,000 km distance loss (FSPL), and terrain grazing loss.', mood: 'think' },
      { target: '.lb-readouts', title: 'Line of Sight & Margin', body: 'Light time (~1.28 s) is the one-way speed-of-light delay. Link margin above +3 dB means clean, reliable data.', mood: 'curious' },
      { target: '.lb-controls', title: 'Pick Antenna & Speed', body: 'Switch between S-band and X-band dishes, change data rate (kbps), or jump to Chang’e 4 on the far side to see a total blackout.', mood: 'happy' },
      { target: '.lb-challenges', title: 'Classroom Challenges', body: 'Hit 1,000+ kbps cleanly, verify the far-side blackout, and catch grazing diffraction near the horizon.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tTerr3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient><radialGradient id="tEarth3" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient><radialGradient id="tHalo3"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.45"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky3)"/>${THUMB_STARS}<line x1="120" y1="115" x2="156" y2="44" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.45"/><ellipse cx="120" cy="48" rx="44" ry="18" fill="none" stroke="rgba(56,189,248,.45)" stroke-width="1.6"/><circle cx="156" cy="44" r="19" fill="url(#tHalo3)"/><circle cx="156" cy="44" r="9.5" fill="url(#tEarth3)" stroke="#bae6fd" stroke-width="1.2"/><path d="M152 41 q3 -2 6 0 q-2 3 -6 0 Z" fill="#4ade80" opacity="0.65"/><path d="M0 120 L0 84 L70 76 L140 88 L240 72 L240 120 Z" fill="url(#tTerr3)" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'FSPL = 20·log₁₀(4πd/λ),   Margin = EIRP + G/T − FSPL − 10·log₁₀(R_b) − k_B − req',
    citations: [
      'Earth-Moon range & optical libration via <code>astronomy-engine</code> (checked against <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a> to &lt; 0.01°).',
      '<a href="https://eyes.nasa.gov/apps/dsn-now/dsn.html" target="_blank" rel="noopener">NASA Deep Space Network</a> 34 m Beam-Waveguide stations (Goldstone, Madrid, Canberra).',
      'RF link budget & grazing loss model in <code>src/core/comms.js</code>.',
    ],
    notebookCols: ['Site', 'Band', 'Rate (kbps)', 'Range (km)', 'Margin (dB)'],
    defaultPlot: [2, 4],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 700 280" data-svg role="img" aria-label="Earth libration wobble and DSN visibility"></svg></div>
        <div class="lb-playbar" data-ctl="day">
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
      let cachedSiteId = '', sctx = null, pts = null, refAz = 0;
      const unwrapAz = (az, ref) => {
        let a = az;
        while (a - ref > 180) a -= 360;
        while (a - ref < -180) a += 360;
        return a;
      };

      const update = () => {
        const isPracGain = !!ctx.practicalSpec;
        const activePreset = isPracGain ? 's_mga' : s.preset;
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_COMMS_CONFIG, preset: activePreset, dataRateBps: s.kbps * 1000 } };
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
        const radio = RADIO_PRESETS[activePreset];
        const gainDelta = isPracGain ? (ctx.practicalSpec.value - radio.txGainDbi) : 0;
        const effMargin = ev.link.margin + gainDelta;
        const effEirp = ev.link.eirpDbw + gainDelta;
        const effMaxRate = ev.link.maxRateBps * Math.pow(10, gainDelta / 10);
        ctrl.querySelectorAll('[data-seg="preset"] button').forEach((b) => { b.disabled = isPracGain; });

        ctrl.querySelector('[data-o="kbps"]').textContent = `${s.kbps} kbps`;
        stage.querySelector('[data-day-lbl]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        scrub.value = s.dayOffset;

        stage.querySelector('[data-v="los"]').textContent = ev.earth.los ? `${ev.earth.clearance.toFixed(1)}° up` : 'Blocked';
        stage.querySelector('[data-v="dist"]').textContent = `${Math.round(ev.earth.distM / 1000).toLocaleString('en-GB')} km`;
        stage.querySelector('[data-v="lt"]').textContent = `${ev.earth.lightTimeS.toFixed(2)} s`;
        stage.querySelector('[data-v="margin"]').textContent = ev.earth.los ? `${effMargin.toFixed(1)} dB` : 'No link';
        stage.querySelector('[data-st="los"]').className = `lb-stat ${ev.earth.los ? 'is-ok' : 'is-bad'}`;
        stage.querySelector('[data-st="margin"]').className = `lb-stat ${!ev.earth.los || effMargin < 0 ? 'is-bad' : effMargin < 3 ? 'is-warn' : 'is-ok'}`;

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
        wf.innerHTML = `<h4>Link Budget Terms (${isPracGain ? 'S-band · ? dBi (Practical)' : radio.label})</h4>
          <div class="lb-stack-leg">
            <span>EIRP: <b>${isPracGain ? '? dBW' : `${effEirp.toFixed(1)} dBW`}</b></span>
            <span>FSPL: <b>−${ev.link.fspl.toFixed(1)} dB</b></span>
            <span>Grazing loss: <b>−${ev.link.grazing.toFixed(1)} dB</b></span>
            <span>Max clean rate: <b>${(effMaxRate / 1000).toFixed(0)} kbps</b></span>
          </div>`;

        ctx.setChallenges([
          { done: ev.earth.los && effMargin >= 3 && s.kbps >= 2000 && ev.earth.distM >= 395e6, title: '1. Constrained Apogee Downlink', text: 'Near apogee (≥ 395,000 km), achieve ≥ 2,000 kbps with ≥ +3.0 dB margin.' },
          { done: s.siteId === 'ce4' && !ev.earth.los, title: '2. Far-Side Blackout', text: 'Switch to Chang’e 4 to verify why far-side missions require a relay satellite.' },
          { done: s.siteId === 'ridge' && ev.earth.los && ev.link.grazing > 0, title: '3. Grazing Diffraction', text: 'At Connecting Ridge, scrub until Earth sits < 2° above the horizon (grazing loss > 0 dB).' },
        ]);
        ctx.setSnap([site.short || site.name, `${radio.band}-band`, `${s.kbps}`, `${Math.round(ev.earth.distM / 1000)}`, ev.earth.los ? `${effMargin.toFixed(1)}` : 'Blocked']);
        ctx.setEquation?.(ev.earth.los ? `Margin = ${isPracGain ? 'EIRP(?)' : `${effEirp.toFixed(1)} dBW`} − FSPL(${ev.link.fspl.toFixed(1)}) − Graz(${ev.link.grazing.toFixed(1)}) + G/T − rate = ${effMargin.toFixed(1)} dB` : 'Line of sight blocked → No RF link');
        ctx.setPrediction?.({ label: 'Link margin', value: ev.earth.los ? effMargin : 0, unit: 'dB' });
        ctx.setMetrics?.({ siteId: site.id, los: ev.earth.los, margin: effMargin, kbps: s.kbps });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 4) % 29.5;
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
        else {
          s.playing = true;
          last = 0;
          cancelAnimationFrame(raf);
          playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`;
          raf = requestAnimationFrame(step);
        }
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
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Solar Power vs. Battery Level', body: 'Top chart: incoming solar power (gold) vs. constant rover power draw (dashed). Bottom chart: your battery’s state of charge (0–100%) over 30 days.', why: 'When the Sun sets, solar power drops to 0 W. If your battery hits 0%, the rover freezes—unless you pick a sunny polar ridge or carry a bigger battery.', mood: 'happy' },
      { target: '.lb-playbar', title: 'Play the 30-Day Cycle', body: 'Press Play 30 Days or drag the scrubber to watch the battery charge during sunlight and drain during shadow.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Survival Metrics', body: 'Min battery SOC should stay above 20% for safety, and Hours empty must stay at 0.0 h. Ideal battery needed shows the exact kWh required!', mood: 'think' },
      { target: '.lb-controls', title: 'Size Your Power System', body: 'Try switching from Connecting Ridge to Apollo 11 to see how a 14-day equatorial night changes battery size, or lower efficiency to see heat losses.', mood: 'happy' },
      { target: '.lb-challenges', title: 'Classroom Challenges', body: 'Size a polar battery, survive a 14-day night, and test round-trip efficiency losses.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSoc4" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#30d158" stop-opacity="0.35"/><stop offset="100%" stop-color="#30d158" stop-opacity="0.02"/></linearGradient></defs><rect width="240" height="120" fill="#070a12"/><rect x="12" y="14" width="216" height="92" rx="8" fill="#0c1220" stroke="rgba(255,255,255,0.08)"/><line x1="16" y1="90" x2="224" y2="90" stroke="#ffd60a" stroke-dasharray="4 4" opacity=".45"/><path d="M16 42 L68 42 L106 94 L148 46 L195 46 L224 72 L224 102 L16 102 Z" fill="url(#tSoc4)"/><path d="M16 42 L68 42 L106 94 L148 46 L195 46 L224 72" fill="none" stroke="#30d158" stroke-width="2.5" stroke-linejoin="round"/><path d="M16 26 L72 26 L108 88 L146 30 L198 30 L224 58" fill="none" stroke="#ffb300" stroke-width="1.5" opacity="0.65"/><circle cx="148" cy="46" r="3.5" fill="#30d158" stroke="#070a12" stroke-width="1.2"/></svg>`,
    formula: 'ΔE_batt = (P_solar − P_load)·η_chg·Δt  (charging)  |  −(P_load − P_solar)/η_dis·Δt  (discharging)',
    citations: [
      '30-day solar power series from NASA LRO LOLA skylines + ephemeris.',
      'Energy-conserving battery state-of-charge simulator in <code>src/core/power.js</code> (verified by unit tests in <code>test/powerCommsEdges.spec.js</code>).',
    ],
    notebookCols: ['Site', 'Load (W)', 'Battery (kWh)', 'Eff (%)', 'Min SOC (%)'],
    defaultPlot: [2, 4],
    noiseCols: [4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 700 340" data-svg role="img" aria-label="Dual chart of solar vs load power and battery state of charge"></svg></div>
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
      let N = 100, cachedSiteId = '', cachedSc = null, cachedSimKey = '', cachedSim = null;

      const update = () => {
        const isPracLoad = !!ctx.practicalSpec;
        const effLoad = isPracLoad ? ctx.practicalSpec.value : s.loadW;
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, power: { ...DEFAULT_POWER_CONFIG, loadW: effLoad, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 } };
        if (site.id !== cachedSiteId) {
          cachedSiteId = site.id;
          cachedSc = scanWindow(prepareSite(site, null, cfg), JAN_MS, 30, cfg);
        }
        const sc = cachedSc;
        const capWh = s.capKwh * 1000;
        const simKey = `${site.id}|${effLoad}|${s.capKwh}|${s.effPct}`;
        if (simKey !== cachedSimKey) {
          cachedSimKey = simKey;
          cachedSim = simulateBattery(sc.series.watts, sc.series.dtH, { loadW: effLoad, capacityWh: capWh, initialFrac: 1, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 });
        }
        const sim = cachedSim;
        N = sim.socWh.length;
        scrub.max = N - 1;
        s.cursorIdx = clamp(s.cursorIdx, 0, N - 1);
        scrub.value = s.cursorIdx;

        ctrl.querySelector('[data-o="load"]').textContent = isPracLoad ? '? (Practical)' : `${s.loadW} W`;
        const loadSlider = ctrl.querySelector('#l4Load');
        if (loadSlider) loadSlider.disabled = isPracLoad;
        ctrl.querySelector('[data-o="cap"]').textContent = `${s.capKwh} kWh`;
        ctrl.querySelector('[data-o="eff"]').textContent = `${s.effPct}%`;

        const minPct = Math.round(sim.minSocFrac * 100);
        const netNow = Math.round(sc.series.watts[s.cursorIdx] - effLoad);
        const dayNow = Math.floor((sc.series.times[s.cursorIdx] - JAN_MS) / DAY) + 1;
        stage.querySelector('[data-flow-lbl]').textContent = `Day ${dayNow} · ${netNow >= 0 ? `+${netNow} W chg` : `${netNow} W dis`}`;
        stage.querySelector('[data-v="min"]').textContent = `${minPct}%`;
        stage.querySelector('[data-v="empty"]').textContent = `${sim.hoursEmpty.toFixed(1)} h`;
        stage.querySelector('[data-v="need"]').textContent = `${sc.stats.batteryKWh.toFixed(1)} kWh`;
        stage.querySelector('[data-v="net"]').textContent = `${netNow >= 0 ? `+${netNow}` : netNow} W`;
        stage.querySelector('[data-st="min"]').className = `lb-stat ${minPct >= 20 ? 'is-ok' : minPct > 0 ? 'is-warn' : 'is-bad'}`;
        stage.querySelector('[data-st="empty"]').className = `lb-stat ${sim.hoursEmpty === 0 ? 'is-ok' : 'is-bad'}`;

        // Dual track SVG: top = Solar vs Load, bottom = Battery SOC
        const W = 700, padL = 44, padR = 680;
        const pT = 36, pB = 136, sT = 192, sB = 296;
        const maxW = Math.max(effLoad * 1.4, ...sc.series.watts, 100);
        const loadY = pB - (effLoad / maxW) * (pB - pT);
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
          <text x="${padL}" y="19" fill="#cbd5e1" font-size="11.5" font-weight="600">Solar power (gold) vs. Load (${isPracLoad ? '? W' : `${effLoad} W`} dashed)</text>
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

        ctx.setChallenges([
          { done: sim.hoursEmpty === 0 && minPct >= 20 && s.capKwh <= 15, title: '1. Size for Polar Survival (≥ 20% Reserve)', text: 'At Connecting Ridge, keep battery SOC ≥ 20% for 30 days using ≤ 15 kWh.' },
          { done: s.siteId === 'a11' && sim.hoursEmpty === 0 && minPct >= 20, title: '2. Survive a 14-Day Night', text: 'Switch to Apollo 11 and size a battery that keeps ≥ 20% reserve through the two-week night.' },
          { done: s.effPct < 80 && sim.hoursEmpty > 0, title: '3. Round-Trip Losses (η²)', text: 'Lower battery efficiency below 80% to observe how round-trip heat losses accelerate depletion.' },
        ]);
        ctx.setSnap([site.short || site.name, isPracLoad ? '?' : `${effLoad} W`, `${s.capKwh} kWh`, `${s.effPct}%`, `${minPct}%`]);
        ctx.setEquation?.(`P_net = ${Math.round(sc.series.watts[s.cursorIdx])} W − ${isPracLoad ? '?' : effLoad} W = ${netNow >= 0 ? '+' : ''}${netNow} W | Ideal battery needed = ${sc.stats.batteryKWh.toFixed(1)} kWh`);
        ctx.setPrediction?.({ label: 'Ideal battery needed', value: sc.stats.batteryKWh, unit: 'kWh' });
        ctx.setMetrics?.({ siteId: site.id, hoursEmpty: sim.hoursEmpty, minPct, capKwh: s.capKwh, effPct: s.effPct });
      };

      let last = 0, cursorFloat = s.cursorIdx;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        cursorFloat = (cursorFloat + dt * 360) % N;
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
    level: 'AP / Intro College',
    time: '15–20 min',
    kicker: 'Lab 5 · Orbital Mechanics',
    title: 'Rocket Equation & Lunar Trajectories',
    sub: 'Animate real Earth-to-Moon transfer trajectories, launch-pad spin boosts, and exponential propellant mass.',
    tourSteps: [
      { target: '.lb-canvas-box', title: '3D Earth-to-Moon Trajectory', body: 'Drag to rotate this live 3D transfer orbit from Earth to the Moon’s South Pole.', why: 'Different transfer routes trade flight time for fuel: Direct takes 3–4 days with big braking burns, while Low-Energy uses Sun gravity over ~100 days to save fuel!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Fly the Mission', body: 'Press Fly Trajectory or drag the scrubber to watch launch, translunar injection, lunar orbit insertion, and touchdown.', mood: 'curious' },
      { target: '[data-massbar]', title: 'The Rocket Equation', body: 'Because fuel itself has mass that must be accelerated, propellant grows exponentially with Δv—often more than half your total launch weight!', mood: 'think' },
      { target: '.lb-controls', title: 'Routes, Launch Pads & Isp', body: 'Switch routes, try an equatorial launch pad like Sriharikota for a bigger Earth-spin boost, or raise Engine Isp to cut propellant mass.', mood: 'happy' },
      { target: '.lb-challenges', title: 'Classroom Challenges', body: 'Beat the exponential mass penalty, grab an equatorial spin boost, and test the low-energy trade-off.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky5" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><radialGradient id="tEarth5" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="55%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient><radialGradient id="tMoon5" cx="35%" cy="35%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="65%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky5)"/>${THUMB_STARS}<path d="M38 86 C86 14 156 16 202 60" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 4" opacity="0.85"/><circle cx="38" cy="86" r="15" fill="url(#tEarth5)" stroke="#bae6fd" stroke-width="1"/><path d="M33 82 q4 -3 8 0 q-3 4 -8 0 Z" fill="#4ade80" opacity="0.6"/><circle cx="202" cy="60" r="9.5" fill="url(#tMoon5)"/><circle cx="199" cy="58" r="2" fill="#64748b" opacity="0.5"/><circle cx="204" cy="63" r="1.5" fill="#64748b" opacity="0.5"/><circle cx="122" cy="34" r="3.5" fill="#fbbf24"/></svg>`,
    formula: 'm_prop = m_dry · (exp(Δv / (g₀·I_sp)) − 1) · 1.05',
    citations: [
      'Patched-conic vis-viva & Kepler transfer model in <code>src/core/flight.js</code>.',
      'Calibrated against <a href="https://www.nasa.gov/history/alsj/a11/a11.html" target="_blank" rel="noopener">Apollo 11</a> burns (within ~0.05 km/s) and IM-1, Chandrayaan-3, Blue Ghost M1, and SLIM timelines (<code>test/flight.spec.js</code>).',
    ],
    notebookCols: ['Route', 'Pad', 'Isp (s)', 'Δv (km/s)', 'Fuel (kg)'],
    defaultPlot: [2, 4],
    noiseCols: [3, 4],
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
        const isPracIsp = !!ctx.practicalSpec;
        const effIsp = isPracIsp ? ctx.practicalSpec.value : s.isp;
        const ve = (9.80665 * effIsp) / 1000;
        const propKg = s.dryKg * (Math.exp(plan.landerDv / ve) - 1) * 1.05;
        const wetKg = s.dryKg + propKg;

        ctrl.querySelector('[data-o="dry"]').textContent = `${s.dryKg.toLocaleString('en-GB')} kg`;
        ctrl.querySelector('[data-o="isp"]').textContent = isPracIsp ? '? (Practical)' : `${s.isp} s`;
        const ispSlider = ctrl.querySelector('#l5Isp');
        if (ispSlider) ispSlider.disabled = isPracIsp;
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

        ctx.setChallenges([
          { done: s.dryKg >= 1000 && wetKg <= 3000, title: '1. 3,000 kg Launch Fairing Cap', text: 'Deliver ≥ 1,000 kg dry payload while keeping total wet mass ≤ 3,000 kg.' },
          { done: s.launchSite === 'shar' && plan.launchGeom.spinBoostKms > 0.4, title: '2. Equatorial Spin Boost', text: 'Switch to Sriharikota (13.7° N) to see how launching closer to the equator adds free velocity.' },
          { done: s.route === 'lowenergy' && plan.doorToDoorDays > 80, title: '3. Maximize Payload Fraction λ', text: 'Compare Direct vs. Phasing vs. Low-Energy to maximize λ = m_dry / m_wet (trades 100+ d flight time).' },
        ]);
        ctx.setSnap([ROUTES[s.route].label, plan.launchSite.short, isPracIsp ? '?' : `${effIsp}`, `${plan.landerDv.toFixed(2)}`, `${Math.round(propKg)}`]);
        ctx.setEquation?.(`m_prop = ${s.dryKg} × (exp(${plan.landerDv.toFixed(2)} / ${isPracIsp ? 'v_e' : ve.toFixed(2)}) − 1) × 1.05 = ${Math.round(propKg)} kg | λ = ${lambda.toFixed(3)}`);
        ctx.setPrediction?.({ label: 'Propellant mass', value: propKg, unit: 'kg' });
        ctx.setMetrics?.({ dryKg: s.dryKg, wetKg, spinBoostKms: plan.launchGeom.spinBoostKms, lambda, days: plan.doorToDoorDays });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + dt / tl.duration);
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
          if (plan && path) {
            scene3d.setPlan(plan, path);
            showPos(s.u);
          }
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
const root = document.getElementById('labsRoot');
root.innerHTML = `
  <header class="lb-top">
    <div class="lb-brand">
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="21" cy="10" r="3" fill="#ffb300"/></svg>
      <div><h1>Lunar Science Labs</h1><span>Interactive lunar physics · NASA LOLA &amp; JPL data</span></div>
    </div>
    <div class="lb-actions">
      <button type="button" class="lb-chip" data-all-labs hidden>${icon('chevronLeft', 14)} All Labs</button>
      <button type="button" class="lb-chip" data-teacher-btn>${icon('help', 14)} Teacher Guide</button>
      <button type="button" class="lb-chip is-lumi" data-tour-btn>${icon('route', 14)} Lumi Tour</button>
      <button type="button" class="lb-chip lb-icon-btn" data-eff-btn>${icon('zap', 15)}</button>
      <button type="button" class="lb-chip lb-icon-btn" data-theme-btn aria-label="Toggle light or dark theme" title="Light / dark"></button>
      <a class="lb-chip" href="./#beginner">Beginner</a>
      <a class="lb-chip" href="./#pro">Pro Planner</a>
    </div>
  </header>
  <section class="lb-catalog" data-catalog hidden></section>
  <main class="lb-wrap" data-workspace hidden>
    <section class="lb-stage-card" data-stage-card></section>
    <aside class="lb-ctrl-card" data-ctrl-card></aside>
  </main>
  <div class="lb-modal-backdrop lb-no-print" data-teacher-modal hidden></div>`;

applyTheme(document.documentElement.dataset.theme || 'dark');
bindEfficientButton(root.querySelector('[data-eff-btn]'));
root.querySelector('[data-theme-btn]').addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

const catalogEl = root.querySelector('[data-catalog]');
const workEl = root.querySelector('[data-workspace]');
const allLabsBtn = root.querySelector('[data-all-labs]');

let activeLab = null, activeTour = null, catFilter = 'all';
const loadStore = (k) => { try { return JSON.parse(localStorage.getItem(k) || '{}') || {}; } catch { return {}; } };
const saveStore = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

const solvedRaw = loadStore('lsp.labs.solved');
const solvedByLab = new Map(Object.entries(solvedRaw).map(([id, arr]) => [id, new Set(Array.isArray(arr) ? arr : [])]));
const notebookByLab = loadStore('lsp.labs.notebook');
const notesByLab = loadStore('lsp.labs.notes');

const catalogTour = () => createSpotlight([
  { target: '.lb-cat-head', title: 'Welcome to Lunar Science Labs!', body: `I’m Lumi! These ${LABS.length} interactive labs use real NASA LOLA terrain and JPL-checked physics so you can experiment like a mission engineer.`, mood: 'happy' },
  { target: '.lb-filters', title: 'Filter by topic', body: `Browse all ${LABS.length} labs or narrow down to Energy & Thermal, Optics & Geology, Orbital & Gravity, or Surface & ISRU.`, mood: 'curious' },
  { target: '.lb-grid', title: 'Pick a lab to start', body: 'Click any card to open its simulation. Inside every lab, click Lumi Tour at the top anytime and I’ll walk you through every chart and slider!', mood: 'cheer' },
], { label: 'Labs Tour' });

root.querySelector('[data-tour-btn]').addEventListener('click', () => {
  activeTour?.stop?.();
  if (activeLab) {
    const steps = activeLab.tourSteps
      .map((st) => {
        if (activeLab.mission && st.target === '.lb-challenges') {
          return { ...st, target: '.lb-mission', title: 'Guided Mission', body: 'Work through Brief → Predict → 3 Levels → Explain to master the physics.' };
        }
        return st;
      })
      .filter((st) => {
        if (st.target === '.lb-controls' && root.querySelector('[data-ctrl-card] .lb-controls.lb-locked')) return false;
        return true;
      });
    activeTour = createSpotlight([
      ...steps,
      { target: '[data-a="log-trial"]', title: 'Lab Notebook & Report', body: 'Click + Log Trial anytime to save a measurement, then open 3. Analyze & 4. Report to plot curves and export your .html or PDF report.', mood: 'cheer' },
    ], { label: activeLab.title });
  } else {
    activeTour = catalogTour();
  }
  activeTour.start();
});

const teacherModal = root.querySelector('[data-teacher-modal]');
const batchSubs = [];
let expandedSubIdx = null;
let closeTeacherModal = () => { teacherModal.hidden = true; };
function openTeacherModal(preselectLabId = null) {
  const prevFocus = document.activeElement;
  const targetLab = LABS.find((l) => l.id === (preselectLabId || activeLab?.id)) || LABS[0];
  let selectedId = targetLab.id;
  let linkTrack = 'hs';
  let linkMode = 'guided';
  let linkLockTrack = false;
  let linkNoHints = false;
  let linkCourse = '';
  let linkSeed = 'PHYS-101-A';
  let modalTab = 'setup';

  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeTeacherModal(); }
  };
  closeTeacherModal = () => {
    teacherModal.hidden = true;
    document.removeEventListener('keydown', onKey);
    if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus();
  };
  document.addEventListener('keydown', onKey);

  const renderModal = () => {
    const unlocked = isTeacherUnlocked();
    if (!unlocked) {
      teacherModal.innerHTML = `
        <div class="lb-modal" role="dialog" aria-modal="true" aria-label="Teacher Guide Login">
          <div class="lb-modal-hd">
            <h3>Teacher Guide &amp; Answer Keys</h3>
            <button type="button" class="lb-btn" data-tm-close>Close</button>
          </div>
          <p style="margin:0 0 10px;font-size:13.5px;color:var(--lb-ink-2)">Enter the classroom passcode to view answer keys, target misconceptions, pacing notes, and the Classroom Link Builder.</p>
          <form data-tm-form style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="password" class="lb-modal-input" data-tm-pass placeholder="Enter teacher passcode..." autocomplete="off" style="flex:1;min-width:180px">
            <button type="submit" class="lb-btn is-primary">Unlock</button>
          </form>
          <p data-tm-err style="margin:8px 0 0;font-size:12.5px;color:var(--lb-bad-ink)" hidden>Incorrect passcode. Try again.</p>
          <p style="margin:10px 0 0;font-size:12px;color:var(--lb-ink-3)">Classroom convenience only (stored in browser, not server-side security). Click Lock before leaving a shared device.</p>
        </div>`;
      teacherModal.querySelector('[data-tm-close]').addEventListener('click', closeTeacherModal);
      teacherModal.querySelector('[data-tm-form]').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = teacherModal.querySelector('[data-tm-pass]').value;
        if (unlockTeacher(val)) renderModal();
        else teacherModal.querySelector('[data-tm-err]').hidden = false;
      });
      teacherModal.querySelector('[data-tm-pass]')?.focus();
      return;
    }

    const lab = LABS.find((l) => l.id === selectedId) || LABS[0];
    const acad = getAcademicForTrack(lab.id, linkTrack);
    const tMeta = LAB_TEACHER_META[lab.id];
    const m = lab.mission;
    const practicalSpec = linkMode === 'practical' ? getPracticalSpec(lab.id, linkSeed) : null;
    const shareUrl = buildClassroomUrl(location.href, {
      labId: lab.id,
      track: linkTrack,
      mode: linkMode,
      lockTrack: linkLockTrack,
      noHints: linkNoHints,
      course: linkCourse,
      seed: linkMode === 'practical' ? linkSeed : '',
    });

    const renderBatchBody = () => {
      const okCount = batchSubs.filter((s) => s.ok).length;
      const warnCount = batchSubs.filter((s) => s.ok && !s.checksumValid).length;
      return `
        <div class="lb-modal-sec" style="margin-top:0;padding-top:0;border-top:0">
          <h4>Offline Batch Grader (Canvas / Google Classroom)</h4>
          <p style="margin:0 0 8px">Drop downloaded student <code>.html</code> lab reports here to grade them locally in your browser. Nothing is uploaded.</p>
          <label class="lb-dropzone" data-tm-drop>
            <input type="file" multiple accept=".html,text/html" data-tm-files hidden>
            <b>Choose or drop student <code>.html</code> reports</b>
            <span>Supports multiple files from any Lunar Science Lab</span>
          </label>
          ${batchSubs.length ? `
            <div class="lb-batch-bar">
              <span><b>${okCount}</b> valid report${okCount === 1 ? '' : 's'}${warnCount ? ` · <span style="color:var(--lb-warn-ink)">${warnCount} modified checksum</span>` : ''}</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="lb-btn is-primary" data-tm-gb-csv>${icon('download', 13)} Export Gradebook CSV</button>
                <button type="button" class="lb-btn" data-tm-gb-clear>Clear</button>
              </div>
            </div>
            <div style="overflow-x:auto">
              <table class="lb-nb-table lb-grade-table">
                <thead><tr><th>Student</th><th>Lab</th><th>Track</th><th>Stars</th><th>Concept</th><th>Trials</th><th>Written</th><th>Score</th><th></th></tr></thead>
                <tbody>
                  ${batchSubs.map((sub, idx) => {
                    if (!sub.ok) return `<tr><td colspan="9" style="color:var(--lb-bad-ink)">${esc(sub.fileName)}: ${esc(sub.error)}</td></tr>`;
                    const d = sub.data;
                    const ccTxt = d.conceptCheck ? (d.conceptCheck.correct ? (d.conceptCheck.firstTry ? '✓ 1st' : '✓ retry') : '✗') : '—';
                    const written = [d.hypothesis, ...(d.postAnswers || []), d.conclusion].filter((x) => String(x || '').trim()).length;
                    const totW = 2 + (d.postQuestions?.length || 0);
                    return `<tr>
                      <td><b>${esc(d.student || 'Unnamed')}</b>${sub.checksumValid ? '' : ' <span title="Report edited after export" style="color:var(--lb-warn-ink)">⚠</span>'}<br><small style="color:var(--lb-ink-3)">${esc(d.course || '—')}</small></td>
                      <td>${esc(d.labId)}</td>
                      <td>${esc(d.track === 'college' ? 'AP/Col' : 'HS')}${d.mode === 'practical' ? '·Prac' : ''}</td>
                      <td>${d.mission ? `${d.mission.stars}/${d.mission.maxStars}` : '—'}</td>
                      <td>${ccTxt}</td>
                      <td>${d.trialsCount}${d.protocol?.total ? ` (${d.protocol.done}/${d.protocol.total})` : ''}</td>
                      <td>${written}/${totW}</td>
                      <td><input type="text" class="lb-modal-input" data-tm-score="${idx}" value="${esc(sub.rubricScore || '')}" placeholder="/100" style="width:62px;padding:4px 6px;font-size:12px"></td>
                      <td><button type="button" class="lb-btn" data-tm-exp="${idx}" style="padding:4px 8px;font-size:11px">${expandedSubIdx === idx ? 'Hide' : 'Read'}</button></td>
                    </tr>
                    ${expandedSubIdx === idx ? `<tr><td colspan="9" class="lb-grade-detail">
                      <p><b>Hypothesis:</b> ${esc(d.hypothesis || '—')}</p>
                      ${(d.postQuestions || []).map((q, qi) => `<p><b>Q${qi + 1}:</b> ${esc(q)}<br><i>Ans:</i> ${esc(d.postAnswers?.[qi] || '—')}</p>`).join('')}
                      <p><b>Conclusion:</b> ${esc(d.conclusion || '—')}</p>
                      ${d.practical ? `<p><b>Practical:</b> ${d.practical.pass ? 'PASS' : 'MISS'} — Guessed ${esc(d.practical.guess)} vs Actual ${esc(d.practical.actual)} ${esc(d.practical.unit)}</p>` : ''}
                      <label style="display:block;margin-top:6px;font-size:11.5px">Teacher Notes: <input type="text" class="lb-modal-input" data-tm-note="${idx}" value="${esc(sub.teacherNotes || '')}" placeholder="Feedback for gradebook CSV..." style="width:100%;margin-top:3px;padding:5px 8px;font-size:12px"></label>
                    </td></tr>` : ''}`;
                  }).join('')}
                </tbody>
              </table>
            </div>` : ''}
        </div>`;
    };

    teacherModal.innerHTML = `
      <div class="lb-modal" role="dialog" aria-modal="true" aria-label="Teacher Guide">
        <div class="lb-modal-hd">
          <h3>Teacher Guide</h3>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="lb-btn" data-tm-lock>Lock</button>
            <button type="button" class="lb-btn" data-tm-close>Close</button>
          </div>
        </div>
        <div class="lb-tabs" style="grid-template-columns:1fr 1fr;margin-bottom:12px">
          <button type="button" data-tm-tab="setup" class="${modalTab === 'setup' ? 'is-on' : ''}">1. Curriculum &amp; Links</button>
          <button type="button" data-tm-tab="grade" class="${modalTab === 'grade' ? 'is-on' : ''}">2. Grade Submissions (${batchSubs.length})</button>
        </div>
        ${modalTab === 'grade' ? renderBatchBody() : `
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <label style="font-size:12.5px;font-weight:600">Lab:</label>
          <select class="lb-modal-input" data-tm-lab style="flex:1;min-width:200px">
            ${LABS.map((l) => `<option value="${l.id}" ${l.id === lab.id ? 'selected' : ''}>${l.title}</option>`).join('')}
          </select>
        </div>
        <div class="lb-modal-sec">
          <h4>Classroom Assignment Link</h4>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
            <select class="lb-modal-input" data-tm-track>
              <option value="hs" ${linkTrack === 'hs' ? 'selected' : ''}>High School Track</option>
              <option value="college" ${linkTrack === 'college' ? 'selected' : ''}>AP / College Track</option>
            </select>
            <select class="lb-modal-input" data-tm-mode>
              <option value="guided" ${linkMode === 'guided' ? 'selected' : ''}>Guided Inquiry</option>
              <option value="sandbox" ${linkMode === 'sandbox' ? 'selected' : ''}>Sandbox / Demo</option>
              <option value="practical" ${linkMode === 'practical' ? 'selected' : ''}>Lab Practical (Unknown)</option>
            </select>
            <input type="text" class="lb-modal-input" data-tm-course value="${esc(linkCourse)}" placeholder="Course (e.g. AP Physics 1)" style="flex:1;min-width:140px">
          </div>
          <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-bottom:8px;font-size:12.5px">
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" data-tm-locktrack ${linkLockTrack ? 'checked' : ''}> Lock track</label>
            <label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" data-tm-nohints ${linkNoHints ? 'checked' : ''}> Disable hints</label>
            ${linkMode === 'practical' ? `<label style="display:inline-flex;align-items:center;gap:6px">Section Seed: <input type="text" class="lb-modal-input" data-tm-seed value="${esc(linkSeed)}" style="width:120px;padding:4px 8px;font-size:12px"></label>` : ''}
          </div>
          ${linkMode === 'practical' ? (practicalSpec
            ? `<p style="margin:0 0 8px;font-size:12.5px;color:var(--lb-gold-ink)"><b>Seed Key (${esc(linkSeed)}):</b> ${esc(practicalSpec.label)} = <b>${practicalSpec.value} ${esc(practicalSpec.unit)}</b></p>`
            : `<p style="margin:0 0 8px;font-size:12.5px;color:var(--lb-ink-3)">All 12 labs support seeded Lab Practical unknowns.</p>`) : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
            <button type="button" class="lb-btn is-primary" data-tm-copy>Copy Link</button>
            <button type="button" class="lb-btn" data-tm-lms>Copy LMS Prompt</button>
            <button type="button" class="lb-btn" data-tm-ws>Print Worksheet</button>
          </div>
          <code style="display:block;font-size:11.5px;word-break:break-all;padding:6px 8px;border-radius:8px;background:var(--lb-surface-2)">${shareUrl}</code>
        </div>
        ${tMeta ? `<div class="lb-modal-sec">
          <h4>Standards &amp; Pacing</h4>
          <p style="margin:0 0 4px"><b>Alignment:</b> ${tMeta.standards}</p>
          <p style="margin:0"><b>Pacing:</b> ${tMeta.pacing}</p>
        </div>` : ''}
        ${m?.teacher ? `<div class="lb-modal-sec">
          <h4>Learning Goal &amp; Misconceptions</h4>
          <p style="margin:0 0 6px"><b>Goal:</b> ${m.teacher.goal}</p>
          ${m.teacher.misconceptions?.length ? `<ul style="margin:0 0 6px;padding-left:18px">${m.teacher.misconceptions.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
          <p style="margin:0 0 4px"><b>Level Answer Keys:</b></p>
          <ol style="margin:0 0 6px;padding-left:18px">${m.levels.map((x) => `<li>${x.answer || ''}</li>`).join('')}</ol>
          ${m.teacher.discuss?.length ? `<p style="margin:0 0 4px"><b>Class Discussion:</b></p><ul style="margin:0 0 6px;padding-left:18px">${m.teacher.discuss.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
          ${m.teacher.assumptions ? `<p style="margin:0"><b>Model Assumptions:</b> ${m.teacher.assumptions}</p>` : ''}
        </div>` : ''}
        ${acad ? `<div class="lb-modal-sec">
          <h4>Concept Check &amp; Model Key</h4>
          <p style="margin:0 0 6px"><b>Equation:</b> <code>${lab.formula}</code></p>
          <p style="margin:0 0 6px"><b>Concept Check Key:</b> ${acad.conceptCheck.options[acad.conceptCheck.answerIdx]} — ${acad.conceptCheck.explain}</p>
          <p style="margin:0"><b>Variables:</b> Vary <i>${acad.variables.ind}</i>, measure <i>${acad.variables.dep}</i> (hold <i>${acad.variables.ctrl}</i>).</p>
        </div>` : ''}
        <div class="lb-modal-sec">
          <h4>Change Teacher Passcode</h4>
          <p style="margin:0 0 8px;font-size:12px;color:var(--lb-ink-3)">This browser-only passcode is a casual student speed-bump, not server-side security. Click <b>Lock</b> above before leaving a shared classroom device.</p>
          <form data-tm-chpass style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input type="text" class="lb-modal-input" data-tm-newpass placeholder="New passcode..." style="flex:1;min-width:160px">
            <button type="submit" class="lb-btn">Save Passcode</button>
          </form>
        </div>`}
      </div>`;

    teacherModal.querySelector('[data-tm-close]').addEventListener('click', closeTeacherModal);
    teacherModal.querySelector('[data-tm-lock]').addEventListener('click', () => { lockTeacher(); renderModal(); });
    teacherModal.querySelectorAll('[data-tm-tab]').forEach((b) => b.addEventListener('click', () => { modalTab = b.dataset.tmTab; renderModal(); }));
    if (modalTab === 'setup') {
      teacherModal.querySelector('[data-tm-lab]').focus();
      teacherModal.querySelector('[data-tm-lab]').addEventListener('change', (e) => { selectedId = e.target.value; renderModal(); });
      teacherModal.querySelector('[data-tm-track]').addEventListener('change', (e) => { linkTrack = e.target.value; renderModal(); });
      teacherModal.querySelector('[data-tm-mode]').addEventListener('change', (e) => { linkMode = e.target.value; renderModal(); });
      teacherModal.querySelector('[data-tm-course]').addEventListener('input', (e) => { linkCourse = e.target.value; });
      teacherModal.querySelector('[data-tm-course]').addEventListener('change', () => renderModal());
      teacherModal.querySelector('[data-tm-locktrack]').addEventListener('change', (e) => { linkLockTrack = e.target.checked; renderModal(); });
      teacherModal.querySelector('[data-tm-nohints]').addEventListener('change', (e) => { linkNoHints = e.target.checked; renderModal(); });
      teacherModal.querySelector('[data-tm-seed]')?.addEventListener('change', (e) => { linkSeed = e.target.value || 'PHYS-101-A'; renderModal(); });
      teacherModal.querySelector('[data-tm-copy]').addEventListener('click', (e) => {
        navigator.clipboard?.writeText(shareUrl).catch(() => {});
        e.target.textContent = 'Copied!';
        setTimeout(() => { e.target.textContent = 'Copy Link'; }, 1400);
      });
      teacherModal.querySelector('[data-tm-lms]').addEventListener('click', (e) => {
        const txt = buildLmsPromptText({ lab, acad, track: linkTrack, shareUrl, practicalSpec });
        navigator.clipboard?.writeText(txt).catch(() => {});
        e.target.textContent = 'Prompt Copied!';
        setTimeout(() => { e.target.textContent = 'Copy LMS Prompt'; }, 1400);
      });
      teacherModal.querySelector('[data-tm-ws]').addEventListener('click', () => {
        const html = buildPrintableWorksheetHtml({ lab, acad, track: linkTrack });
        const w = window.open('', '_blank', 'noopener');
        if (w) { w.document.write(html); w.document.close(); w.focus(); setTimeout(() => w.print(), 250); }
        else downloadTextFile(`lunar-lab-${lab.id}-worksheet.html`, html);
      });
      teacherModal.querySelector('[data-tm-chpass]').addEventListener('submit', (e) => {
        e.preventDefault();
        const inp = teacherModal.querySelector('[data-tm-newpass]');
        if (setTeacherCode(inp.value)) { inp.value = ''; inp.placeholder = 'Saved!'; }
      });
    } else {
      const ingestFiles = async (fileList) => {
        for (const f of [...fileList]) {
          const text = await f.text();
          const res = parseStudentReportHtml(text);
          batchSubs.push({ ...res, fileName: f.name, rubricScore: '', teacherNotes: '' });
        }
        renderModal();
      };
      const dropEl = teacherModal.querySelector('[data-tm-drop]');
      const fileIn = teacherModal.querySelector('[data-tm-files]');
      fileIn?.addEventListener('change', (e) => { if (e.target.files?.length) ingestFiles(e.target.files); });
      dropEl?.addEventListener('dragover', (e) => { e.preventDefault(); dropEl.classList.add('is-over'); });
      dropEl?.addEventListener('dragleave', () => dropEl.classList.remove('is-over'));
      dropEl?.addEventListener('drop', (e) => { e.preventDefault(); dropEl.classList.remove('is-over'); if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files); });
      teacherModal.querySelector('[data-tm-gb-clear]')?.addEventListener('click', () => { batchSubs.length = 0; expandedSubIdx = null; renderModal(); });
      teacherModal.querySelector('[data-tm-gb-csv]')?.addEventListener('click', () => {
        downloadTextFile('lunar-labs-gradebook.csv', buildGradebookCsv(batchSubs.filter((s) => s.ok)), 'text/csv;charset=utf-8');
      });
      teacherModal.querySelectorAll('[data-tm-exp]').forEach((b) => b.addEventListener('click', () => {
        const idx = Number(b.dataset.tmExp);
        expandedSubIdx = expandedSubIdx === idx ? null : idx;
        renderModal();
      }));
      teacherModal.querySelectorAll('[data-tm-score]').forEach((inp) => inp.addEventListener('input', () => {
        batchSubs[Number(inp.dataset.tmScore)].rubricScore = inp.value;
      }));
      teacherModal.querySelectorAll('[data-tm-note]').forEach((inp) => inp.addEventListener('input', () => {
        batchSubs[Number(inp.dataset.tmNote)].teacherNotes = inp.value;
      }));
    }
  };

  teacherModal.hidden = false;
  renderModal();
}

teacherModal.addEventListener('click', (e) => { if (e.target === teacherModal) closeTeacherModal(); });
root.querySelector('[data-teacher-btn]').addEventListener('click', () => openTeacherModal());

function openCatalog() {
  activeTour?.stop?.();
  activeLab?.cleanup?.();
  activeLab = null;
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
  allLabsBtn.hidden = true;
  workEl.hidden = true;
  catalogEl.hidden = false;

  const list = catFilter === 'all' ? LABS : LABS.filter((l) => l.category === catFilter);
  catalogEl.innerHTML = `
    <div class="lb-cat-head">
      <div><h2>Choose a Simulation Lab</h2><p>Interactive lunar physics labs for high school and college classrooms. Every simulation uses real NASA LOLA terrain, JPL ephemeris, and structured Predict → Investigate → Report inquiry.</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="lb-filters" role="group" aria-label="Filter labs">
          <button type="button" data-f="all" class="${catFilter === 'all' ? 'is-on' : ''}">All (${LABS.length})</button>
          <button type="button" data-f="energy" class="${catFilter === 'energy' ? 'is-on' : ''}">Energy &amp; Thermal</button>
          <button type="button" data-f="optics" class="${catFilter === 'optics' ? 'is-on' : ''}">Optics &amp; Geology</button>
          <button type="button" data-f="orbital" class="${catFilter === 'orbital' ? 'is-on' : ''}">Orbital &amp; Gravity</button>
          <button type="button" data-f="surface" class="${catFilter === 'surface' ? 'is-on' : ''}">Surface &amp; ISRU</button>
        </div>
        <label class="lb-chip" style="cursor:pointer" title="Load a previously downloaded .html report to resume your work"><input type="file" accept=".html,text/html" data-load-draft hidden>Load Saved .html</label>
        <button type="button" class="lb-chip" data-clear-all title="Clear all student progress and notebooks on this device">New Class Reset</button>
      </div>
    </div>
    <div class="lb-predict-res is-bad" data-cat-draft-err hidden style="margin:0 0 12px"></div>
    <div class="lb-grid">${list.map((l) => `
      <button type="button" class="lb-card" data-lab="${l.id}">
        <div class="lb-card-thumb">${l.thumb}<span class="lb-card-lvl">${l.level}</span></div>
        <div class="lb-card-body">
          <small>${l.kicker}${l.mission ? ' · <span class="lb-card-mission">Mission</span>' : ''}</small>
          <h3>${l.title}</h3>
          <p>${l.mission ? `<b>${l.mission.question}</b>` : l.sub}</p>
          <div class="lb-card-foot"><span class="lb-card-meta">${l.time}${l.mission ? ` · <span class="lb-stars" aria-label="${missionStars(l.id)} of ${2 * l.mission.levels.length} stars">${'★'.repeat(missionStars(l.id))}${'☆'.repeat(2 * l.mission.levels.length - missionStars(l.id))}</span>` : ''}</span><span class="lb-card-go">${l.mission ? (missionDone(l.id) ? 'Play again →' : 'Start mission →') : 'Open Lab →'}</span></div>
        </div>
      </button>`).join('')}
    </div>`;
  catalogEl.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { catFilter = b.dataset.f; openCatalog(); }));
  catalogEl.querySelectorAll('[data-lab]').forEach((b) => b.addEventListener('click', () => { location.hash = `lab=${b.dataset.lab}`; }));
  catalogEl.querySelector('[data-load-draft]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = parseStudentReportHtml(await file.text());
    const errEl = catalogEl.querySelector('[data-cat-draft-err]');
    const restored = res.ok ? restoreSubmissionDraft(res) : { ok: false, error: res.error };
    if (!restored.ok) {
      if (errEl) { errEl.hidden = false; errEl.textContent = restored.error; }
      return;
    }
    const d = restored.data;
    const warn = restored.checksumValid ? '' : ' (note: report checksum did not match — file was edited after export)';
    openLab(d.labId, {
      track: d.track,
      mode: d.mode,
      seed: d.seed || '',
      activeTab: 'report',
      draftBanner: `Loaded saved report for ${d.student || 'Student'} (${d.trialsCount ?? 0} trials)${warn}.`,
    });
  });
  catalogEl.querySelector('[data-clear-all]')?.addEventListener('click', () => {
    const hasWork = Object.keys(notebookByLab).some((k) => notebookByLab[k]?.length) || Object.keys(notesByLab).length > 0;
    if (hasWork && !window.confirm('Clear all student progress, notebooks, and reports across all 12 labs on this device?')) return;
    clearMissionProgress();
    Object.keys(notebookByLab).forEach((k) => delete notebookByLab[k]);
    Object.keys(notesByLab).forEach((k) => delete notesByLab[k]);
    solvedByLab.clear();
    saveStore('lsp.labs.notebook', notebookByLab);
    saveStore('lsp.labs.notes', notesByLab);
    saveStore('lsp.labs.solved', {});
    openCatalog();
  });
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '');
  const parts = Object.fromEntries(raw.split('&').filter(Boolean).map((p) => {
    const [k, v] = p.split('=');
    return [decodeURIComponent(k), decodeURIComponent(v || '')];
  }));
  return {
    labId: parts.lab || '',
    track: parts.track === 'college' ? 'college' : parts.track === 'hs' ? 'hs' : '',
    sandbox: parts.mode === 'sandbox',
    mode: parts.mode === 'sandbox' ? 'sandbox' : parts.mode === 'practical' ? 'practical' : 'guided',
    lockTrack: parts.lockTrack === '1',
    noHints: parts.noHints === '1',
    course: parts.course || '',
    seed: parts.seed || '',
  };
}

function restoreSubmissionDraft(parsed, { expectedLabId = null } = {}) {
  const d = parsed?.data;
  if (!parsed?.ok || !d?.labId) return { ok: false, error: parsed?.error || 'Invalid report file.' };
  if (!LABS.some((l) => l.id === d.labId)) return { ok: false, error: `Unknown lab "${d.labId}" in saved report.` };
  if (expectedLabId && d.labId !== expectedLabId) {
    return { ok: false, error: `This report is for "${d.labTitle || d.labId}", not the current lab. Load it from All Labs instead.` };
  }
  notesByLab[d.labId] = {
    student: d.student || '',
    course: d.course || '',
    hypothesis: d.hypothesis || '',
    conclusion: d.conclusion || '',
    postAnswers: Array.isArray(d.postAnswers) ? [...d.postAnswers] : [],
    predResultText: d.predResult || '',
    predAttempts: 0,
    ccPick: Number.isInteger(d.conceptCheck?.picked) ? d.conceptCheck.picked : null,
    ccFirstTry: d.conceptCheck?.firstTry ?? null,
    practicalResult: d.practical || null,
    plot: d.plot || null,
  };
  notebookByLab[d.labId] = Array.isArray(d.recorded) ? d.recorded.map((r) => [...r]) : [];
  saveStore('lsp.labs.notes', notesByLab);
  saveStore('lsp.labs.notebook', notebookByLab);
  return { ok: true, data: d, checksumValid: parsed.checksumValid };
}

function openLab(id, opts = {}) {
  activeTour?.stop?.();
  activeLab?.cleanup?.();
  const lab = LABS.find((l) => l.id === id) || LABS[0];
  activeLab = lab;

  let track = opts.track || (lab.level?.includes('College') ? 'college' : 'hs');
  let sandboxMode = !!opts.sandbox || opts.mode === 'sandbox';
  const mode = opts.mode || (sandboxMode ? 'sandbox' : 'guided');
  const lockTrack = !!opts.lockTrack;
  const noHints = !!opts.noHints || mode === 'practical';
  const seed = opts.seed || '';
  const practicalSpec = mode === 'practical' ? getPracticalSpec(lab.id, seed || 'default') : null;

  if (practicalSpec) {
    if (lab.id === 'gravity') lab.state.body = 'mystery';
    if (lab.id === 'rover') lab.state.soil = 'unknown';
    if (lab.id === 'isru') lab.state.unknownIce = true;
  }

  const syncHash = () => {
    const next = buildClassroomUrl(location.href, {
      labId: lab.id,
      track,
      mode: sandboxMode ? 'sandbox' : mode,
      lockTrack,
      noHints,
      course: opts.course || '',
      seed: mode === 'practical' ? seed : '',
    }).split('#')[1];
    if (location.hash !== `#${next}`) history.replaceState(null, '', `#${next}`);
  };
  syncHash();

  allLabsBtn.hidden = false;
  catalogEl.hidden = true;
  workEl.hidden = false;

  const stageCard = root.querySelector('[data-stage-card]');
  const ctrlCard = root.querySelector('[data-ctrl-card]');

  let acad = getAcademicForTrack(lab.id, track);
  const note = notesByLab[lab.id] || { student: '', course: '', hypothesis: '', conclusion: '', postAnswers: [] };
  if (!Array.isArray(note.postAnswers)) note.postAnswers = [];
  if (opts.course && !note.course) note.course = opts.course;
  notesByLab[lab.id] = note;
  const saveNote = () => saveStore('lsp.labs.notes', notesByLab);

  let activeTab = opts.activeTab || 'investigate';
  let blindMode = false;
  let sensorNoise = track === 'college' || mode === 'practical';
  let noiseFactor = 1;
  let predResultText = note.predResultText || '';
  let predAttempts = Number(note.predAttempts) || 0;
  let ccPick = Number.isInteger(note.ccPick) ? note.ccPick : null;
  let ccFirstTry = note.ccFirstTry ?? null;
  let practicalResult = note.practicalResult || null;

  const rollNoise = () => { noiseFactor = sensorNoise ? 1 + (Math.random() * 0.04 - 0.02) : 1; };
  rollNoise();

  stageCard.innerHTML = `
    <div class="lb-head">
      <div>
        <h2>${lab.title}${practicalSpec ? ' <span class="lb-prac-pill">Lab Practical</span>' : ''}</h2>
        <div class="lb-track-bar">
          <div class="lb-pill-seg" role="group" aria-label="Classroom track">
            <button type="button" data-track="hs" class="${track === 'hs' ? 'is-on' : ''}" ${lockTrack ? 'disabled title="Track locked by teacher link"' : ''}>High School</button>
            <button type="button" data-track="college" class="${track === 'college' ? 'is-on' : ''}" ${lockTrack ? 'disabled title="Track locked by teacher link"' : ''}>AP / College</button>
          </div>
          ${mode !== 'practical' ? `<button type="button" class="lb-chip ${sandboxMode ? 'is-active' : ''}" data-sandbox-btn title="Unlock all controls for live classroom demo">${sandboxMode ? 'Sandbox ON' : 'Sandbox / Demo'}</button>` : `<span class="lb-chip is-active">Seed: ${esc(seed || 'default')}</span>`}
        </div>
      </div>
      <div class="lb-head-acts">
        <button type="button" class="lb-btn" data-a="new-student" title="Clear student name, notebook & progress for next class">${icon('reset', 14)} New Student</button>
        <button type="button" class="lb-btn" data-a="reset" title="Reset simulation sliders">Reset Sim</button>
      </div>
    </div>
    <div class="lb-sensor-bar">
      <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer">
        <input type="checkbox" data-noise ${sensorNoise ? 'checked' : ''} ${mode === 'practical' ? 'disabled title="Sensor noise required in Lab Practical mode"' : ''}> Lab Sensors (±2% noise)
      </label>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
        <span class="lb-blind-badge" data-blind-badge hidden>Blind Mode ON — readouts masked</span>
        <button type="button" class="lb-btn" data-blind-toggle>Mask Readouts</button>
        <button type="button" class="lb-btn is-ok" data-a="log-trial">${icon('plus', 14)} Log Trial</button>
      </div>
    </div>
    <div data-stage></div>
    <details class="lb-details" ${lab.mission ? '' : 'open'}><summary>Physics Model &amp; Live Math</summary><div class="lb-details-body">
      <div class="lb-formula">${lab.formula}</div>
      <div class="lb-live-eq" data-live-eq></div>
      ${acad ? `<ul class="lb-vars"><li><b>Question:</b> ${acad.question}</li><li><b>Independent:</b> ${acad.variables.ind}</li><li><b>Dependent:</b> ${acad.variables.dep}</li><li><b>Controlled:</b> ${acad.variables.ctrl}</li></ul>` : ''}
    </div></details>
    <details class="lb-details"><summary>Data &amp; Sources (${lab.citations.length})</summary><div class="lb-details-body"><ul class="lb-cites">${lab.citations.map((c) => `<li>${c}</li>`).join('')}</ul></div></details>`;

  ctrlCard.innerHTML = `
    <div class="lb-tabs" role="tablist" aria-label="Lab guide sections">
      <button type="button" role="tab" data-tab="investigate" class="is-on" aria-selected="true">1. Investigate</button>
      <button type="button" role="tab" data-tab="check" aria-selected="false">2. Check</button>
      <button type="button" role="tab" data-tab="analyze" aria-selected="false">3. Analyze (<span data-trial-count>0</span>)</button>
      <button type="button" role="tab" data-tab="report" aria-selected="false">4. Report</button>
    </div>
    <div data-right-tab="investigate">
      <details class="lb-prelab" ${!note.hypothesis ? 'open' : ''}>
        <summary>Pre-Lab: Name &amp; Hypothesis <span data-prelab-badge></span></summary>
        <div class="lb-nb-fields" style="margin-top:8px">
          <div class="lb-nb-meta">
            <div><label>Student Name</label><input type="text" data-n="student" placeholder="Name" value="${esc(note.student || '')}"></div>
            <div><label>Course / Period</label><input type="text" data-n="course" placeholder="Physics / Astro 101" value="${esc(note.course || '')}"></div>
          </div>
          <div><label>Hypothesis (Write before collecting data)</label><textarea rows="2" data-n="hypothesis" placeholder="If [independent variable] increases, then [dependent variable] will... because...">${esc(note.hypothesis || '')}</textarea></div>
        </div>
      </details>
      ${lab.mission ? '<div class="lb-mission" data-mission></div>' : ''}
      <div class="lb-controls" data-ctrls></div>
      <div class="lb-proto" data-proto></div>
      ${lab.mission ? '' : '<div class="lb-challenges" data-challenges></div>'}
    </div>
    <div data-right-tab="check" hidden>
      ${practicalSpec ? `<div class="lb-exp-part lb-prac-box">
        <h4>Lab Practical · Unknown Parameter</h4>
        <p>${esc(practicalSpec.hint)}</p>
        <div class="lb-predict-row">
          <input type="number" step="any" placeholder="Enter deduced ${esc(practicalSpec.label)} (${esc(practicalSpec.unit)})" data-prac-in value="${practicalResult?.guess ?? ''}">
          <button type="button" class="lb-btn is-primary" data-prac-btn>Submit Practical</button>
        </div>
        <div class="lb-predict-res" data-prac-res aria-live="polite" ${practicalResult ? '' : 'hidden'}>${practicalResult ? `Submitted <b>${practicalResult.guess} ${esc(practicalSpec.unit)}</b> — <b>${practicalResult.pass ? 'PASS' : 'Outside tolerance'}</b>` : ''}</div>
      </div>` : ''}
      <div class="lb-exp-part">
        <h4>Quantitative Prediction Gate</h4>
        <p data-track-check-tip></p>
        <div class="lb-predict" data-predict style="margin-top:0">
          <div class="lb-predict-hd"><h4>Predict → Lock &amp; Test → % Error</h4><span data-pred-lbl style="font:600 12px var(--lb-font);color:var(--lb-ink-2)"></span></div>
          <div class="lb-predict-row">
            <input type="number" step="any" placeholder="Enter your calculated prediction..." data-pred-in aria-label="Predicted value">
            <button type="button" class="lb-btn is-primary" data-pred-btn>Lock &amp; Run Test</button>
          </div>
          <div class="lb-predict-res" data-pred-res aria-live="polite" hidden></div>
        </div>
      </div>
      ${acad?.conceptCheck ? `<div class="lb-exp-part">
        <h4>Concept Check</h4>
        <p class="lb-concept-q">${acad.conceptCheck.q}</p>
        <div class="lb-concept-opts" data-cc>${acad.conceptCheck.options.map((o, idx) => `<button type="button" data-cc-i="${idx}">${o}</button>`).join('')}</div>
        <p class="lb-concept-exp" data-cc-exp aria-live="polite" hidden>${acad.conceptCheck.explain}</p>
      </div>` : ''}
    </div>
    <div data-right-tab="analyze" hidden>
      <div class="lb-exp-part">
        <h4>Controlled Data Collection</h4>
        <p data-track-analyze-tip></p>
      </div>
      <div class="lb-notebook" data-nb style="margin-top:0"></div>
    </div>
    <div data-right-tab="report" hidden>
      <div class="lb-exp-part">
        <h4>Report Readiness</h4>
        <div class="lb-ready" data-ready></div>
      </div>
      <div class="lb-exp-part">
        <h4>Student Lab Report</h4>
        <div class="lb-nb-fields" style="margin-top:0">
          <div class="lb-nb-meta">
            <div><label>Student Name</label><input type="text" data-n="student" placeholder="Name" value="${esc(note.student || '')}"></div>
            <div><label>Course / Period</label><input type="text" data-n="course" placeholder="Physics / Astro 101" value="${esc(note.course || '')}"></div>
          </div>
          <div><label>Hypothesis</label><textarea rows="2" data-n="hypothesis" placeholder="If [independent variable] changes, then [dependent variable] will... because...">${esc(note.hypothesis || '')}</textarea></div>
        </div>
      </div>
      ${acad?.postLab?.length ? `<div class="lb-exp-part">
        <h4>Post-Lab Analysis Questions (${track === 'college' ? 'AP / College' : 'High School'})</h4>
        <p class="lb-cer-tip" data-cer-tip>${esc(acad.cerTip)}</p>
        <div class="lb-postlab-list" data-postlab-list>${acad.postLab.map((q, i) => `
          <div class="lb-postlab-q">
            <label for="pl-${lab.id}-${i}">${i + 1}. ${q}</label>
            <textarea id="pl-${lab.id}-${i}" rows="2" data-pl="${i}" placeholder="Write your explanation using evidence from your trials...">${esc(note.postAnswers[i] || '')}</textarea>
          </div>`).join('')}
        </div>
      </div>` : ''}
      <div class="lb-exp-part">
        <h4>Conclusion &amp; Error Analysis</h4>
        <div class="lb-nb-fields" style="margin-top:0">
          <textarea rows="3" data-n="conclusion" placeholder="Summarize what your data showed, whether your hypothesis was supported, and sources of error...">${esc(note.conclusion || '')}</textarea>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button type="button" class="lb-btn is-primary" data-a="html">${icon('download', 14)} Download .html Report</button>
          <label class="lb-btn" style="cursor:pointer" title="Resume from a previously downloaded .html report"><input type="file" accept=".html,text/html" data-a="load-html" hidden>Load Saved .html</label>
          <button type="button" class="lb-btn" data-a="print">${icon('print', 14)} Print / Save PDF</button>
          <button type="button" class="lb-btn" data-a="csv">${icon('download', 14)} Model Sweep CSV</button>
        </div>
        <div class="lb-predict-res ${opts.draftBanner ? 'is-ok' : ''}" data-draft-res aria-live="polite" ${opts.draftBanner ? '' : 'hidden'}>${esc(opts.draftBanner || '')}</div>
      </div>
    </div>`;

  const stageEl = stageCard.querySelector('[data-stage]');
  const ctrlEl = ctrlCard.querySelector('[data-ctrls]');
  const chEl = ctrlCard.querySelector('[data-challenges]');
  const nbEl = ctrlCard.querySelector('[data-nb]');
  const liveEqEl = stageCard.querySelector('[data-live-eq]');
  const blindBtn = stageCard.querySelector('[data-blind-toggle]');
  const blindBadge = stageCard.querySelector('[data-blind-badge]');
  const sandboxBtn = stageCard.querySelector('[data-sandbox-btn]');

  const syncTrackTips = () => {
    const checkTip = ctrlCard.querySelector('[data-track-check-tip]');
    const analyzeTip = ctrlCard.querySelector('[data-track-analyze-tip]');
    if (checkTip) {
      checkTip.textContent = track === 'college'
        ? 'AP / College Mode: Mask readouts, compute your prediction by hand from the equation, and verify within ±5% error.'
        : 'High School Mode: Estimate the output before revealing readouts, then check your intuition with the Concept Check.';
    }
    if (analyzeTip) {
      analyzeTip.textContent = track === 'college'
        ? 'Vary one independent variable across at least 4 trials (with ±2% sensor noise enabled) and inspect the curve fit & R².'
        : 'Log at least 3–4 trials with + Log Trial to see the pattern in your data table and graph.';
    }
  };
  syncTrackTips();

  const syncBlindUi = () => {
    stageEl.classList.toggle('is-blind-masked', blindMode);
    stageCard.classList.toggle('is-blind-masked', blindMode);
    if (blindBadge) blindBadge.hidden = !blindMode;
    if (blindBtn) blindBtn.textContent = blindMode ? 'Reveal Readouts' : 'Mask Readouts';
  };

  const switchTab = (next) => {
    activeTab = next;
    ctrlCard.querySelectorAll('[data-tab]').forEach((b) => {
      const on = b.dataset.tab === next;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    ctrlCard.querySelectorAll('[data-right-tab]').forEach((p) => {
      p.hidden = p.dataset.rightTab !== next;
    });
  };
  if (activeTab !== 'investigate') switchTab(activeTab);

  ctrlCard.querySelector('[data-prac-btn]')?.addEventListener('click', () => {
    const inp = ctrlCard.querySelector('[data-prac-in]');
    const resEl = ctrlCard.querySelector('[data-prac-res]');
    if (recorded.length < 3) {
      if (resEl) {
        resEl.hidden = false;
        resEl.className = 'lb-predict-res is-warn';
        resEl.textContent = `Log at least 3 trials in your Lab Notebook (${recorded.length}/3 logged) before submitting your practical deduction.`;
      }
      return;
    }
    const guess = Number(inp?.value);
    if (!Number.isFinite(guess) || inp.value.trim() === '' || !practicalSpec) return;
    const r = checkPracticalGuess(practicalSpec, guess);
    practicalResult = { ...r, unit: practicalSpec.unit, label: practicalSpec.label };
    note.practicalResult = practicalResult;
    saveNote();
    if (resEl) {
      resEl.hidden = false;
      resEl.className = `lb-predict-res ${r.pass ? 'is-ok' : 'is-bad'}`;
      resEl.innerHTML = `Submitted <b>${r.guess} ${esc(practicalSpec.unit)}</b> — <b>${r.pass ? 'PASS (within tolerance!)' : 'Outside tolerance — re-check your measurements and fit.'}</b>`;
    }
    renderReady();
  });

  ctrlCard.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  stageCard.querySelectorAll('[data-track]').forEach((b) => b.addEventListener('click', () => {
    if (lockTrack) return;
    track = b.dataset.track;
    acad = getAcademicForTrack(lab.id, track);
    stageCard.querySelectorAll('[data-track]').forEach((x) => x.classList.toggle('is-on', x === b));
    sensorNoise = track === 'college' || mode === 'practical';
    const noiseCb = stageCard.querySelector('[data-noise]');
    if (noiseCb) noiseCb.checked = sensorNoise;
    const cerEl = ctrlCard.querySelector('[data-cer-tip]');
    if (cerEl && acad) cerEl.textContent = acad.cerTip;
    const postHeading = ctrlCard.querySelector('[data-right-tab="report"] h4 + .lb-cer-tip')?.previousElementSibling;
    if (postHeading) postHeading.textContent = `Post-Lab Analysis Questions (${track === 'college' ? 'AP / College' : 'High School'})`;
    const plList = ctrlCard.querySelector('[data-postlab-list]');
    if (plList && acad?.postLab) {
      plList.querySelectorAll('label').forEach((lbl, i) => {
        if (acad.postLab[i]) lbl.textContent = `${i + 1}. ${acad.postLab[i]}`;
      });
    }
    rollNoise();
    rebindLab();
    syncTrackTips();
    renderNb();
    syncHash();
  }));

  const applyCellNoise = (cell, factor) => {
    if (!sensorNoise || factor === 1) return cell;
    if (typeof cell === 'number') return Number((cell * factor).toPrecision(4));
    const m = String(cell).match(/^([+\-\u2212]?\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (!m) return cell;
    const hasComma = m[1].includes(',');
    const numStr = m[1].replace(/,/g, '').replace(/\u2212/g, '-');
    const val = Number(numStr);
    if (!Number.isFinite(val)) return cell;
    const dec = (numStr.split('.')[1] || '').length;
    let next = val * factor;
    if (m[2].trim() === '%' && val >= 0 && val <= 100) next = clamp(next, 0, 100);
    const prefix = m[1].startsWith('+') && next >= 0 ? '+' : '';
    let formatted = next.toFixed(Math.min(4, dec));
    if (hasComma) {
      const [intPart, fracPart] = formatted.split('.');
      formatted = Number(intPart).toLocaleString('en-GB') + (fracPart != null ? `.${fracPart}` : '');
    }
    if (m[1].startsWith('\u2212') && formatted.startsWith('-')) formatted = `\u2212${formatted.slice(1)}`;
    return `${prefix}${formatted}${m[2]}`;
  };

  const jitterLiveReadouts = () => {
    if (!sensorNoise) return;
    stageEl.querySelectorAll('.lb-stat b').forEach((el) => {
      el.textContent = applyCellNoise(el.textContent, noiseFactor);
    });
  };

  stageCard.querySelector('[data-noise]').addEventListener('change', (e) => {
    if (mode === 'practical') { e.target.checked = true; return; }
    sensorNoise = e.target.checked;
    rollNoise();
    rebindLab();
  });
  blindBtn.addEventListener('click', () => { blindMode = !blindMode; syncBlindUi(); });

  const renderCcState = () => {
    if (ccPick == null || !acad?.conceptCheck) return;
    const ans = acad.conceptCheck.answerIdx;
    ctrlCard.querySelectorAll('[data-cc-i]').forEach((b, k) => {
      b.classList.remove('is-right', 'is-wrong');
      if (k === ans) b.classList.add('is-right');
      else if (k === ccPick) b.classList.add('is-wrong');
    });
    const exp = ctrlCard.querySelector('[data-cc-exp]');
    if (exp) exp.hidden = false;
  };
  renderCcState();

  ctrlCard.querySelectorAll('[data-cc-i]').forEach((btn) => btn.addEventListener('click', () => {
    const pick = Number(btn.dataset.ccI);
    if (ccFirstTry == null) ccFirstTry = pick === acad.conceptCheck.answerIdx;
    ccPick = pick;
    note.ccPick = ccPick;
    note.ccFirstTry = ccFirstTry;
    saveNote();
    renderCcState();
  }));

  let predTarget = { label: 'Output', value: 0, unit: '' };
  const predIn = ctrlCard.querySelector('[data-pred-in]');
  const predRes = ctrlCard.querySelector('[data-pred-res]');
  if (predResultText) {
    predRes.hidden = false;
    predRes.className = 'lb-predict-res';
    predRes.textContent = predResultText;
  }
  ctrlCard.querySelector('[data-pred-btn]').addEventListener('click', () => {
    const guess = Number(predIn.value);
    if (!Number.isFinite(guess) || predIn.value.trim() === '') return;
    if (blindMode) { blindMode = false; syncBlindUi(); }
    predAttempts += 1;
    const actual = predTarget.value;
    const absErr = Math.abs(guess - actual);
    const pctErr = Math.abs(actual) > 1e-6 ? (absErr / Math.abs(actual)) * 100 : (absErr === 0 ? 0 : 100);
    const ok = pctErr <= 5;
    predRes.hidden = false;
    predRes.className = `lb-predict-res ${ok ? 'is-ok' : pctErr <= 15 ? 'is-warn' : 'is-bad'}`;
    predResultText = `Predicted ${guess} ${predTarget.unit} vs. Actual ${actual.toFixed(2)} ${predTarget.unit} (${pctErr.toFixed(1)}% error, attempt #${predAttempts})`;
    note.predResultText = predResultText;
    note.predAttempts = predAttempts;
    saveNote();
    predRes.innerHTML = `Predicted <b>${guess} ${predTarget.unit}</b> vs. Actual <b>${actual.toFixed(2)} ${predTarget.unit}</b> — <b>${pctErr.toFixed(1)}% error</b> (${ok ? 'Within 5% tolerance!' : 'Check your equation substitution and try again.'})`;
  });

  const syncPreLabBadge = () => {
    const b = ctrlCard.querySelector('[data-prelab-badge]');
    if (b) b.textContent = note.hypothesis?.trim() ? '✓ Saved' : 'Write before testing';
  };
  syncPreLabBadge();

  ctrlCard.querySelectorAll('[data-n]').forEach((inp) => inp.addEventListener('input', () => {
    const k = inp.dataset.n;
    note[k] = inp.value;
    ctrlCard.querySelectorAll(`[data-n="${k}"]`).forEach((other) => { if (other !== inp) other.value = inp.value; });
    saveNote();
    syncPreLabBadge();
    renderReady();
  }));
  ctrlCard.querySelectorAll('[data-pl]').forEach((inp) => inp.addEventListener('input', () => {
    note.postAnswers[Number(inp.dataset.pl)] = inp.value;
    saveNote();
    renderReady();
  }));

  let currentSnap = [];
  let [plotX, plotY] = Array.isArray(lab.defaultPlot) ? lab.defaultPlot : [0, Math.max(1, lab.notebookCols.length - 1)];
  let fitType = 'linear';
  let xTransform = 'raw';
  let yTransform = 'raw';
  if (note.plot) {
    if (Number.isInteger(note.plot.xCol)) plotX = note.plot.xCol;
    if (Number.isInteger(note.plot.yCol)) plotY = note.plot.yCol;
    if (note.plot.fitType) fitType = note.plot.fitType;
    if (note.plot.xTransform) xTransform = note.plot.xTransform;
    if (note.plot.yTransform) yTransform = note.plot.yTransform;
  }
  const recorded = Array.isArray(notebookByLab[lab.id]) ? notebookByLab[lab.id] : [];
  notebookByLab[lab.id] = recorded;

  const protoEl = ctrlCard.querySelector('[data-proto]');
  const getProtoStatus = () => {
    const list = acad?.protocol || [];
    const results = list.map((p) => ({ ...p, done: p.check(recorded) }));
    return { results, done: results.filter((r) => r.done).length, total: results.length };
  };
  const renderProto = () => {
    if (!protoEl) return;
    const { results, done, total } = getProtoStatus();
    if (!total) { protoEl.innerHTML = ''; return; }
    protoEl.innerHTML = `
      <div class="lb-challenges-hd"><span>Investigation Protocol</span><span>${done} / ${total} logged</span></div>
      ${results.map((r) => `<div class="lb-proto-item ${r.done ? 'is-done' : ''}">${icon(r.done ? 'check' : 'plus', 13)} <span>${esc(r.label)}</span></div>`).join('')}`;
  };

  function renderReady() {
    const readyEl = ctrlCard.querySelector('[data-ready]');
    if (!readyEl) return;
    const proto = getProtoStatus();
    const mDone = !!practicalSpec || !lab.mission || missionDone(lab.id);
    const plNeed = acad?.postLab?.length || 0;
    const plHave = (note.postAnswers || []).filter((x) => String(x || '').trim()).length;
    const items = [
      { ok: !!note.student?.trim(), label: 'Student name' },
      { ok: !!note.hypothesis?.trim(), label: 'Pre-lab hypothesis' },
      { ok: mDone, label: lab.mission ? 'Mission completed' : 'Challenges' },
      { ok: recorded.length >= 3 && (!proto.total || proto.done === proto.total), label: `Trials (${recorded.length}${proto.total ? ` · ${proto.done}/${proto.total} protocol` : ''})` },
      { ok: !acad?.conceptCheck || ccPick != null, label: 'Concept Check' },
      { ok: plHave >= plNeed, label: `Post-Lab (${plHave}/${plNeed})` },
      { ok: !!note.conclusion?.trim(), label: 'Conclusion' },
    ];
    if (practicalSpec) items.push({ ok: !!practicalResult, label: 'Practical submitted' });
    const doneN = items.filter((x) => x.ok).length;
    readyEl.innerHTML = `
      <div class="lb-ready-hd"><span>${doneN} / ${items.length} sections ready</span></div>
      <div class="lb-ready-grid">${items.map((x) => `<span class="lb-ready-pill ${x.ok ? 'is-ok' : ''}">${x.ok ? '✓' : '○'} ${esc(x.label)}</span>`).join('')}</div>`;
  }

  const renderNb = () => {
    const tc = ctrlCard.querySelector('[data-trial-count]');
    if (tc) tc.textContent = String(recorded.length);
    const repStats = track === 'college' ? computeReplicateStats(lab.notebookCols, recorded, plotX, plotY) : [];
    const txOpts = [['raw', 'Raw'], ['sq', 'x²'], ['ln', 'ln(x)'], ['inv3', '1/x³'], ['pow4', 'x⁴']];
    nbEl.innerHTML = `
      <div class="lb-nb-head">
        <h3>Lab Notebook · ${recorded.length} ${recorded.length === 1 ? 'trial' : 'trials'}</h3>
        <div class="lb-nb-acts">
          <button type="button" class="lb-btn is-ok" data-a="record">${icon('plus', 14)} Log Trial</button>
          ${recorded.length ? '<button type="button" class="lb-btn" data-a="nb-tsv">Copy TSV</button><button type="button" class="lb-btn" data-a="nb-csv">CSV</button><button type="button" class="lb-btn" data-a="nb-clear">Clear</button>' : ''}
        </div>
      </div>
      ${recorded.length ? `<table class="lb-nb-table"><thead><tr>${lab.notebookCols.map((c) => `<th>${esc(c)}</th>`).join('')}<th></th></tr></thead><tbody>${recorded.map((r, ri) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}<td><button type="button" class="lb-nb-del" data-del-row="${ri}" aria-label="Delete trial ${ri + 1}">×</button></td></tr>`).join('')}</tbody></table>
        <div class="lb-plotter">
          <div class="lb-plot-ctrl">
            <span>Plot X:</span><select data-px>${lab.notebookCols.map((c, i) => `<option value="${i}" ${i === plotX ? 'selected' : ''}>${c}</option>`).join('')}</select>
            <span>Y:</span><select data-py>${lab.notebookCols.map((c, i) => `<option value="${i}" ${i === plotY ? 'selected' : ''}>${c}</option>`).join('')}</select>
            <span>Fit:</span><select data-pfit>
              <option value="linear" ${fitType === 'linear' ? 'selected' : ''}>Linear (y = mx + b)</option>
              <option value="quadratic" ${fitType === 'quadratic' ? 'selected' : ''}>Quadratic (y = ax² + bx + c)</option>
              <option value="power" ${fitType === 'power' ? 'selected' : ''}>Power Law (y = a·x^k)</option>
              <option value="exponential" ${fitType === 'exponential' ? 'selected' : ''}>Exponential (y = a·e^(bx))</option>
            </select>
          </div>
          ${track === 'college' ? `<div class="lb-plot-ctrl">
            <span>Linearize X:</span><select data-tx>${txOpts.map(([k, lbl]) => `<option value="${k}" ${xTransform === k ? 'selected' : ''}>${lbl}</option>`).join('')}</select>
            <span>Y:</span><select data-ty>${txOpts.map(([k, lbl]) => `<option value="${k}" ${yTransform === k ? 'selected' : ''}>${lbl.replace(/x/g, 'y')}</option>`).join('')}</select>
          </div>` : ''}
          ${renderScatterPlot(lab.notebookCols, recorded, plotX, plotY, fitType, { xTransform: track === 'college' ? xTransform : 'raw', yTransform: track === 'college' ? yTransform : 'raw' })}
          ${repStats.length ? `<div class="lb-rep-stats"><b>Replicate Mean ± SD (${esc(lab.notebookCols[plotX])} → ${esc(lab.notebookCols[plotY])}):</b> ${repStats.map((r) => `<span>${esc(r.xLabel)} (n=${r.n}): ${r.mean.toFixed(2)} ± ${r.sd.toFixed(2)}</span>`).join(' · ')}</div>` : ''}
        </div>` : '<p style="margin:8px 0 0;font-size:12.5px;color:var(--lb-ink-3)">Use <b>+ Log Trial</b> above the simulation to capture measurements as you vary an independent parameter.</p>'}`;

    nbEl.querySelector('[data-px]')?.addEventListener('change', (e) => { plotX = Number(e.target.value); renderNb(); });
    nbEl.querySelector('[data-py]')?.addEventListener('change', (e) => { plotY = Number(e.target.value); renderNb(); });
    nbEl.querySelector('[data-pfit]')?.addEventListener('change', (e) => { fitType = e.target.value; renderNb(); });
    nbEl.querySelector('[data-tx]')?.addEventListener('change', (e) => { xTransform = e.target.value; renderNb(); });
    nbEl.querySelector('[data-ty]')?.addEventListener('change', (e) => { yTransform = e.target.value; renderNb(); });
    nbEl.querySelector('[data-a="record"]')?.addEventListener('click', recordCurrentRun);
    nbEl.querySelectorAll('[data-del-row]').forEach((b) => b.addEventListener('click', () => {
      recorded.splice(Number(b.dataset.delRow), 1);
      saveStore('lsp.labs.notebook', notebookByLab);
      renderNb();
    }));
    nbEl.querySelector('[data-a="nb-clear"]')?.addEventListener('click', () => {
      recorded.length = 0;
      saveStore('lsp.labs.notebook', notebookByLab);
      renderNb();
    });
    nbEl.querySelector('[data-a="nb-tsv"]')?.addEventListener('click', (e) => {
      navigator.clipboard?.writeText(rowsToTsv(lab.notebookCols, recorded)).catch(() => {});
      e.target.textContent = 'Copied TSV!';
      setTimeout(() => { e.target.textContent = 'Copy TSV'; }, 1400);
    });
    nbEl.querySelector('[data-a="nb-csv"]')?.addEventListener('click', () => downloadCsv(`lunar-lab-${lab.id}-notebook.csv`, [lab.notebookCols, ...recorded]));
    renderProto();
    renderReady();
  };

  const noiseSet = new Set(Array.isArray(lab.noiseCols) ? lab.noiseCols : [lab.notebookCols.length - 1]);
  const recordCurrentRun = () => {
    if (!currentSnap.length) return;
    rollNoise();
    recorded.push(currentSnap.map((c, idx) => {
      if (!noiseSet.has(idx)) return c;
      const f = sensorNoise ? 1 + (Math.random() * 0.04 - 0.02) : 1;
      return applyCellNoise(c, f);
    }));
    saveStore('lsp.labs.notebook', notebookByLab);
    renderNb();
  };
  stageCard.querySelector('[data-a="log-trial"]').addEventListener('click', recordCurrentRun);
  renderNb();

  const solved = solvedByLab.get(lab.id) || new Set();
  solvedByLab.set(lab.id, solved);

  const setChallenges = (items) => {
    if (!chEl) return;
    let added = false;
    items.forEach((x, idx) => {
      const key = x.title || idx;
      if (x.done && !solved.has(key)) { solved.add(key); added = true; }
    });
    if (added) {
      saveStore('lsp.labs.solved', Object.fromEntries([...solvedByLab.entries()].map(([k, v]) => [k, [...v]])));
    }
    const merged = items.map((x, idx) => ({ ...x, done: x.done || solved.has(x.title || idx) }));
    const doneCount = merged.filter((x) => x.done).length;
    chEl.innerHTML = `
      <div class="lb-challenges-hd"><span>Classroom Challenges</span><span>${doneCount} / ${merged.length} done</span></div>
      ${merged.map((x) => `<div class="lb-ch ${x.done ? 'is-done' : ''}"><b>${icon(x.done ? 'check' : 'sparkles', 14)} ${x.title}</b><span>${x.text}</span></div>`).join('')}`;
  };

  const missionHost = ctrlCard.querySelector('[data-mission]');
  if (missionHost && window.matchMedia?.('(max-width: 960px)').matches) stageCard.querySelector('.lb-head').after(missionHost);

  let mission = null;
  const labCtx = {
    practicalSpec,
    setChallenges,
    setSnap: (row) => { currentSnap = row; jitterLiveReadouts(); },
    setEquation: (txt) => { if (liveEqEl) liveEqEl.textContent = txt; },
    setPrediction: (t) => {
      predTarget = t;
      const lbl = ctrlCard.querySelector('[data-pred-lbl]');
      if (lbl) lbl.textContent = `Target: ${t.label} (${t.unit})`;
    },
    setMetrics: (x) => mission?.setMetrics(x),
  };

  function rebindLab() {
    lab.cleanup?.();
    lab.renderStage(stageEl);
    lab.renderControls(ctrlEl);
    syncBlindUi();
    mission?.refreshGates();
    lab.bind(stageEl, ctrlEl, labCtx);
  }

  mission = lab.mission ? mountMission({
    lab,
    host: missionHost,
    ctrlEl,
    stageEl,
    sandboxMode,
    practicalMode: !!practicalSpec,
    noHints,
    onProgress: () => renderReady(),
    relaunch: (partial) => { Object.assign(lab.state, partial); rebindLab(); },
  }) : null;

  lab.renderStage(stageEl);
  lab.renderControls(ctrlEl);
  mission?.refreshGates();
  lab.bind(stageEl, ctrlEl, labCtx);

  sandboxBtn?.addEventListener('click', () => {
    sandboxMode = !sandboxMode;
    sandboxBtn.classList.toggle('is-active', sandboxMode);
    sandboxBtn.textContent = sandboxMode ? 'Sandbox ON' : 'Sandbox / Demo';
    syncHash();
    mission?.setSandbox(sandboxMode);
  });

  stageCard.querySelector('[data-a="reset"]').addEventListener('click', () => {
    lab.reset();
    if (practicalSpec) {
      if (lab.id === 'gravity') lab.state.body = 'mystery';
      if (lab.id === 'rover') lab.state.soil = 'unknown';
      if (lab.id === 'isru') lab.state.unknownIce = true;
    }
    rebindLab();
  });

  stageCard.querySelector('[data-a="new-student"]').addEventListener('click', () => {
    const hasWork = recorded.length > 0 || note.student || note.hypothesis || note.conclusion || note.postAnswers?.some(Boolean);
    if (hasWork && !window.confirm('Clear this student’s name, notebook trials, and mission progress for this lab?')) return;
    clearMissionProgress(lab.id);
    delete notesByLab[lab.id];
    saveStore('lsp.labs.notes', notesByLab);
    recorded.length = 0;
    saveStore('lsp.labs.notebook', notebookByLab);
    solved.clear();
    saveStore('lsp.labs.solved', Object.fromEntries([...solvedByLab.entries()].map(([k, v]) => [k, [...v]])));
    lab.reset();
    openLab(lab.id, { ...opts, track, sandbox: sandboxMode });
  });

  ctrlCard.querySelector('[data-a="html"]').addEventListener('click', () => {
    const proto = getProtoStatus();
    const html = buildStudentReportHtml({
      lab,
      acad,
      note,
      track,
      recorded,
      plotX,
      plotY,
      fitType,
      xTransform: track === 'college' ? xTransform : 'raw',
      yTransform: track === 'college' ? yTransform : 'raw',
      missionProg: lab.mission ? missionProgress(lab.id) : null,
      predResult: predResultText,
      ccPick,
      ccFirstTry,
      protocolDone: proto.done,
      protocolTotal: proto.total,
      practicalResult,
      mode,
      seed,
    });
    const slug = (note.student || 'student').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'student';
    downloadTextFile(`lunar-lab-${lab.id}-${slug}.html`, html);
  });

  ctrlCard.querySelector('[data-a="load-html"]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const resEl = ctrlCard.querySelector('[data-draft-res]');
    const parsed = parseStudentReportHtml(await file.text());
    if (!parsed.ok) {
      if (resEl) { resEl.hidden = false; resEl.className = 'lb-predict-res is-bad'; resEl.textContent = parsed.error; }
      return;
    }
    if (parsed.data.labId !== lab.id) {
      if (resEl) { resEl.hidden = false; resEl.className = 'lb-predict-res is-bad'; resEl.textContent = `This report is for "${parsed.data.labTitle || parsed.data.labId}", not "${lab.title}". Load it from All Labs instead.`; }
      return;
    }
    const hasWork = recorded.length > 0 || note.student || note.hypothesis || note.conclusion || note.postAnswers?.some(Boolean);
    if (hasWork && !window.confirm('Replace current lab notes and trials with the saved .html report?')) return;
    const restored = restoreSubmissionDraft(parsed, { expectedLabId: lab.id });
    if (!restored.ok) {
      if (resEl) { resEl.hidden = false; resEl.className = 'lb-predict-res is-bad'; resEl.textContent = restored.error; }
      return;
    }
    const d = restored.data;
    const warn = restored.checksumValid ? '' : ' (note: report checksum did not match — file was edited after export)';
    openLab(lab.id, {
      ...opts,
      track: lockTrack ? track : (d.track || track),
      mode: opts.mode || d.mode || mode,
      seed: opts.seed || d.seed || seed,
      activeTab: 'report',
      draftBanner: `Loaded saved report for ${d.student || 'Student'} (${d.trialsCount ?? 0} trials)${warn}.`,
    });
  });

  ctrlCard.querySelector('[data-a="print"]').addEventListener('click', () => {
    stageCard.querySelectorAll('.lb-details').forEach((d) => { d.open = true; });
    window.print();
  });

  ctrlCard.querySelector('[data-a="csv"]').addEventListener('click', () => downloadCsv(`lunar-lab-${lab.id}.csv`, lab.exportRows()));
}

allLabsBtn.addEventListener('click', openCatalog);
function route() {
  const parsed = parseHash();
  if (parsed.labId && LABS.some((l) => l.id === parsed.labId)) openLab(parsed.labId, parsed);
  else openCatalog();
}
window.addEventListener('hashchange', route);
route();
