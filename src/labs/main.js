import './labs.css';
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
import { planFlight, flightPath, phaseTimes, siteDirection, ROUTES, LAUNCH_SITES, LANDERS } from '../core/flight.js';
import { hasWebGL, showNoWebGL, noScene } from '../ui/webgl.js';

const DAY = 86400000;
const BASE_MS = Date.UTC(2027, 2, 1, 12); // 1 Mar 2027 12:00 UTC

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

// =============================================================================
// LAB 1: Solar Power & Panel Geometry
// =============================================================================
function labSolar() {
  const def = { latDeg: -89, mode: 'horizontal', areaM2: 2.0, effPct: 29, sunAzDeg: 180 };
  const s = { ...def };
  const sunElForLat = (latDeg) => clamp(90 - Math.abs(latDeg) + 1.5, 1.5, 90);

  return {
    id: 'solar',
    kicker: 'Lab 1 · Energy & Geometry',
    title: 'Solar Power & Panel Geometry',
    sub: 'Explore how lunar latitude and solar-array orientation govern power generation.',
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><rect width="240" height="120" fill="#070a12"/><path d="M0 98 Q120 88 240 98 L240 120 L0 120 Z" fill="#1e293b"/><circle cx="188" cy="34" r="14" fill="#ffb300"/><line x1="110" y1="80" x2="188" y2="34" stroke="#ffb300" stroke-width="1.5" stroke-dasharray="4 4" opacity=".6"/><rect x="102" y="84" width="16" height="14" rx="3" fill="#94a3b8"/><line x1="88" y1="68" x2="132" y2="78" stroke="#38bdf8" stroke-width="5" stroke-linecap="round"/></svg>`,
    formula: 'P = I₀ · cos(θ_incidence) · A · η   (I₀ ≈ 1361 W/m² at 1 AU)',
    citations: [
      'Total Solar Irradiance I₀ = 1361 W/m² at 1 AU (Kopp & Lean 2011, SORCE/TIM).',
      'Lunar axial obliquity 1.54° relative to the ecliptic (NASA JPL Horizons / IAU).',
      'Panel incidence cosine model in src/core/power.js.',
    ],
    reset: () => Object.assign(s, def),
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 680 340" data-svg role="img" aria-label="Sun angle and solar panel geometry diagram"></svg></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="el"><small>Max Sun elevation</small><b data-v="el"></b></div>
          <div class="lb-stat" data-st="cos"><small>cos(incidence)</small><b data-v="cos"></b></div>
          <div class="lb-stat" data-st="w"><small>Array output</small><b data-v="w"></b></div>
          <div class="lb-stat" data-st="kwh"><small>24 h energy (if lit)</small><b data-v="kwh"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field">
          <div class="lb-field-top"><label for="l1Lat">Landing latitude</label><output data-o="lat"></output></div>
          <input id="l1Lat" type="range" min="-90" max="0" step="1" value="${s.latDeg}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><span>Solar array orientation</span></div>
          <div class="lb-seg" data-seg="mode">
            ${Object.entries(PANEL_MODES).map(([k, v]) => `<button type="button" data-val="${k}" class="${s.mode === k ? 'is-on' : ''}">${v.label.split(' (')[0]}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l1Area">Panel area (m²)</label><output data-o="area"></output></div>
          <input id="l1Area" type="range" min="0.5" max="6" step="0.5" value="${s.areaM2}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l1Eff">Solar cell efficiency (%)</label><output data-o="eff"></output></div>
          <input id="l1Eff" type="range" min="10" max="40" step="1" value="${s.effPct}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l1Az">Sun azimuth (for fixed vertical)</label><output data-o="az"></output></div>
          <input id="l1Az" type="range" min="0" max="355" step="5" value="${s.sunAzDeg}">
        </div>`;
    },
    bind: (stage, ctrl, updateChallenge) => {
      const update = () => {
        const sunEl = sunElForLat(s.latDeg);
        const cfg = { ...DEFAULT_POWER_CONFIG, mode: s.mode, areaM2: s.areaM2, efficiency: s.effPct / 100, fixedAzDeg: 0 };
        const cos = incidenceCos(s.mode, sunEl, s.sunAzDeg, 0);
        const p = solarPower({ sunElDeg: sunEl, sunAzDeg: s.sunAzDeg, horizonElDeg: -2, sunDistM: 149597870700 }, cfg);

        ctrl.querySelector('[data-o="lat"]').textContent = `${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'Eq' : 'S'}`;
        ctrl.querySelector('[data-o="area"]').textContent = `${s.areaM2.toFixed(1)} m²`;
        ctrl.querySelector('[data-o="eff"]').textContent = `${s.effPct}%`;
        ctrl.querySelector('[data-o="az"]').textContent = `${s.sunAzDeg}°`;

        stage.querySelector('[data-v="el"]').textContent = `${sunEl.toFixed(1)}°`;
        stage.querySelector('[data-v="cos"]').textContent = `${(cos * 100).toFixed(0)}%`;
        stage.querySelector('[data-v="w"]').textContent = `${Math.round(p.watts)} W`;
        stage.querySelector('[data-v="kwh"]').textContent = `${((p.watts * 24) / 1000).toFixed(1)} kWh`;

        const wBox = stage.querySelector('[data-st="w"]');
        wBox.className = `lb-stat ${p.watts >= 300 ? 'is-ok' : p.watts >= 120 ? 'is-warn' : 'is-bad'}`;

        // Draw SVG geometry diagram
        const svg = stage.querySelector('[data-svg]');
        const cx = 340, gy = 268;
        const rad = (sunEl * Math.PI) / 180;
        const sx = cx + Math.cos(rad) * 210, sy = gy - Math.sin(rad) * 210;
        const panelAngle = s.mode === 'horizontal' ? 0 : s.mode === 'two_axis' ? 90 - sunEl : 90;
        const pRad = (panelAngle * Math.PI) / 180;
        const px1 = cx - Math.cos(pRad) * 44, py1 = (gy - 46) - Math.sin(pRad) * 44;
        const px2 = cx + Math.cos(pRad) * 44, py2 = (gy - 46) + Math.sin(pRad) * 44;

        svg.innerHTML = `
          <rect width="680" height="340" fill="#070a12"/>
          <path d="M0 ${gy} Q 340 ${gy - 14} 680 ${gy} L680 340 L0 340 Z" fill="#222836" stroke="#475569"/>
          <line x1="60" y1="${gy}" x2="620" y2="${gy}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="5 5"/>
          <line x1="${cx}" y1="${gy - 46}" x2="${sx.toFixed(1)}" y2="${sy.toFixed(1)}" stroke="rgba(255,179,0,0.45)" stroke-width="2" stroke-dasharray="4 4"/>
          <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="18" fill="#ffb300" opacity="0.25"/>
          <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="10" fill="#ffb300"/>
          <text x="${sx.toFixed(1)}" y="${(sy - 20).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="13" font-weight="700">Sun (${sunEl.toFixed(1)}°)</text>
          <rect x="${cx - 18}" y="${gy - 34}" width="36" height="34" rx="6" fill="#94a3b8"/>
          <line x1="${cx}" y1="${gy - 34}" x2="${cx}" y2="${gy - 46}" stroke="#cbd5e1" stroke-width="4"/>
          <line x1="${px1.toFixed(1)}" y1="${py1.toFixed(1)}" x2="${px2.toFixed(1)}" y2="${py2.toFixed(1)}" stroke="#38bdf8" stroke-width="7" stroke-linecap="round"/>
          <text x="20" y="28" fill="#94a3b8" font-size="12" font-weight="700">PANEL GEOMETRY AT ${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'EQUATOR' : 'SOUTH'}</text>
          <text x="20" y="48" fill="#e2e8f0" font-size="13">${PANEL_MODES[s.mode].label} · ${Math.round(p.watts)} W</text>`;

        updateChallenge(
          s.latDeg <= -85 && s.mode === 'vertical_tracking' && p.watts >= 400,
          'Classroom Challenge: At a South Pole site (≤ −85°), configure a panel mode & size that generates at least 400 W.'
        );
      };
      ctrl.querySelector('#l1Lat').addEventListener('input', (e) => { s.latDeg = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Area').addEventListener('input', (e) => { s.areaM2 = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Eff').addEventListener('input', (e) => { s.effPct = Number(e.target.value); update(); });
      ctrl.querySelector('#l1Az').addEventListener('input', (e) => { s.sunAzDeg = Number(e.target.value); update(); });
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
        const el = sunElForLat(lat);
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
  const def = { siteId: 'ridge', mastM: 2, dayOffset: 0 };
  const s = { ...def };
  return {
    id: 'horizon',
    kicker: 'Lab 2 · Terrain & Optics',
    title: 'Horizons, Shadows & Mast Height',
    sub: 'See how crater rims block the low polar Sun and how the 0.5° solar disk creates partial shadows.',
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><rect width="240" height="120" fill="#070a12"/><circle cx="152" cy="54" r="14" fill="#ffb300" opacity=".25"/><circle cx="152" cy="54" r="8" fill="#ffb300"/><path d="M0 120 L0 74 L38 66 L76 82 L118 52 L152 60 L194 46 L240 70 L240 120 Z" fill="#262e40" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'visibleDisk = f((el_sun − el_horizon) / r_sun),   r_sun ≈ 0.266°',
    citations: [
      'Lunar terrain skylines from NASA LRO LOLA altimetry (20 m south-pole tiles, 240 m polar grid, 1.9 km global DEM).',
      'Solar angular radius & circular-segment disk occlusion in src/core/power.js.',
      'Validated against LROC NAC mosaics (93.5% shadow agreement; docs/VALIDATION.md).',
    ],
    reset: () => Object.assign(s, def),
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 720 280" data-svg role="img" aria-label="360 degree lunar terrain skyline"></svg></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="el"><small>Sun elevation</small><b data-v="el"></b></div>
          <div class="lb-stat" data-st="hor"><small>Terrain horizon</small><b data-v="hor"></b></div>
          <div class="lb-stat" data-st="frac"><small>Solar disk visible</small><b data-v="frac"></b></div>
          <div class="lb-stat" data-st="lit30"><small>30-day sunlit</small><b data-v="lit30"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field">
          <div class="lb-field-top"><label for="l2Site">Landing site</label></div>
          <select id="l2Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l2Mast">Mast height (m)</label><output data-o="mast"></output></div>
          <input id="l2Mast" type="range" min="0.5" max="50" step="0.5" value="${s.mastM}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l2Day">Time in lunar month</label><output data-o="day"></output></div>
          <input id="l2Day" type="range" min="0" max="29.5" step="0.25" value="${s.dayOffset}">
        </div>`;
    },
    bind: (stage, ctrl, updateChallenge) => {
      let cachedKey = '', cachedCtx = null, cachedScan = null;
      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, mastHeightM: s.mastM };
        const key = `${site.id}|${s.mastM}`;
        if (key !== cachedKey) {
          cachedKey = key;
          cachedCtx = prepareSite(site, null, cfg);
          cachedScan = scanWindow(cachedCtx, BASE_MS, 30, cfg);
        }
        const ms = BASE_MS + s.dayOffset * DAY;
        const ev = evaluate(ms, cachedCtx, cfg, { withDsn: false });

        ctrl.querySelector('[data-o="mast"]').textContent = `${s.mastM.toFixed(1)} m`;
        ctrl.querySelector('[data-o="day"]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        stage.querySelector('[data-v="el"]').textContent = `${ev.sun.el.toFixed(2)}°`;
        stage.querySelector('[data-v="hor"]').textContent = `${ev.sun.horizon.toFixed(2)}°`;
        stage.querySelector('[data-v="frac"]').textContent = `${Math.round(ev.sun.fraction * 100)}%`;
        stage.querySelector('[data-v="lit30"]').textContent = `${Math.round(cachedScan.stats.litFraction * 100)}%`;

        const fBox = stage.querySelector('[data-st="frac"]');
        fBox.className = `lb-stat ${ev.sun.fraction >= 0.99 ? 'is-ok' : ev.sun.fraction > 0 ? 'is-warn' : 'is-bad'}`;

        const svg = stage.querySelector('[data-svg]');
        const W = 720, H = 280, padL = 16, padR = 704, padT = 26, padB = 240;
        let maxEl = 12;
        for (let az = 0; az < 360; az += 2) maxEl = Math.max(maxEl, horizonAt(cachedCtx.horizon, az));
        maxEl = clamp(Math.ceil(Math.max(maxEl, ev.sun.el) + 4), 12, 85);
        const yMin = -6;
        const xOf = (az) => padL + (az / 360) * (padR - padL);
        const yOf = (el) => padB - ((clamp(el, yMin, maxEl) - yMin) / (maxEl - yMin)) * (padB - padT);

        let poly = `M${padL} ${padB} `;
        for (let az = 0; az <= 360; az += 2) poly += `L${xOf(az).toFixed(1)} ${yOf(horizonAt(cachedCtx.horizon, az % 360)).toFixed(1)} `;
        poly += `L${padR} ${padB} Z`;
        const sx = xOf(ev.sun.az), sy = yOf(ev.sun.el);

        svg.innerHTML = `
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <line x1="${padL}" y1="${yOf(0).toFixed(1)}" x2="${padR}" y2="${yOf(0).toFixed(1)}" stroke="rgba(255,255,255,0.22)" stroke-dasharray="4 4"/>
          <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="22" fill="#ffb300" opacity="${ev.sun.fraction > 0 ? 0.35 : 0.08}"/>
          <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="9" fill="#ffb300" opacity="${ev.sun.fraction > 0 ? 1 : 0.35}"/>
          <path d="${poly}" fill="#262e40" stroke="#94a3b8" stroke-width="1.5"/>
          <text x="${padL + 6}" y="18" fill="#94a3b8" font-size="11" font-weight="700">360° LOLA HORIZON · ${site.short || site.name} (${s.mastM} m mast)</text>
          <text x="${padL + 6}" y="${padB + 22}" fill="#94a3b8" font-size="11">0° N</text>
          <text x="${xOf(180).toFixed(1)}" y="${padB + 22}" text-anchor="middle" fill="#94a3b8" font-size="11">180° S</text>
          <text x="${padR}" y="${padB + 22}" text-anchor="end" fill="#94a3b8" font-size="11">360° N</text>`;

        updateChallenge(
          ev.sun.fraction > 0.05 && ev.sun.fraction < 0.95,
          'Classroom Challenge: Scrub the lunar month to catch the Sun partially clipped by the terrain (5%–95% disk visible).'
        );
      };
      ctrl.querySelector('#l2Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l2Mast').addEventListener('input', (e) => { s.mastM = Number(e.target.value); update(); });
      ctrl.querySelector('#l2Day').addEventListener('input', (e) => { s.dayOffset = Number(e.target.value); update(); });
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
  const def = { siteId: 'ridge', preset: 's_mga', kbps: 256, dayOffset: 0 };
  const s = { ...def };
  return {
    id: 'comms',
    kicker: 'Lab 3 · Radio & Ephemeris',
    title: 'Earth Libration & RF Link Budget',
    sub: 'Watch Earth wobble across the polar horizon and test how distance, antenna gain, and data rate set link margin.',
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><rect width="240" height="120" fill="#070a12"/><ellipse cx="120" cy="48" rx="44" ry="18" fill="none" stroke="rgba(56,189,248,.45)" stroke-width="1.8"/><circle cx="156" cy="44" r="9" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.5"/><path d="M0 120 L0 84 L70 76 L140 88 L240 72 L240 120 Z" fill="#262e40" stroke="#94a3b8" stroke-width="1.5"/></svg>`,
    formula: 'FSPL = 20·log₁₀(4πd/λ),   Margin = EIRP + G/T − FSPL − 10·log₁₀(R_b) − k_B − req',
    citations: [
      'Earth-Moon range and optical libration via astronomy-engine (checked against NASA JPL Horizons to < 0.01°).',
      'DSN 34 m Beam-Waveguide stations: Goldstone (USA), Madrid (Spain), Canberra (Australia).',
      'RF link budget & grazing terrain loss model in src/core/comms.js.',
    ],
    reset: () => Object.assign(s, def),
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 680 280" data-svg role="img" aria-label="Earth libration path over terrain"></svg></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="los"><small>Line of sight</small><b data-v="los"></b></div>
          <div class="lb-stat" data-st="dist"><small>Earth range</small><b data-v="dist"></b></div>
          <div class="lb-stat" data-st="lt"><small>One-way light time</small><b data-v="lt"></b></div>
          <div class="lb-stat" data-st="margin"><small>Link margin</small><b data-v="margin"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field">
          <div class="lb-field-top"><label for="l3Site">Landing site</label></div>
          <select id="l3Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><span>Radio &amp; antenna preset</span></div>
          <div class="lb-seg" data-seg="preset">
            ${Object.entries(RADIO_PRESETS).map(([k, v]) => `<button type="button" data-val="${k}" class="${s.preset === k ? 'is-on' : ''}">${v.band}-band (${v.txGainDbi} dBi)</button>`).join('')}
          </div>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l3Kbps">Target data rate (kbps)</label><output data-o="kbps"></output></div>
          <input id="l3Kbps" type="range" min="16" max="2048" step="16" value="${s.kbps}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l3Day">Day of lunar month</label><output data-o="day"></output></div>
          <input id="l3Day" type="range" min="0" max="29.5" step="0.25" value="${s.dayOffset}">
        </div>`;
    },
    bind: (stage, ctrl, updateChallenge) => {
      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, comms: { ...DEFAULT_COMMS_CONFIG, preset: s.preset, dataRateBps: s.kbps * 1000 } };
        const ctx = prepareSite(site, null, cfg);
        const ms = BASE_MS + s.dayOffset * DAY;
        const ev = evaluate(ms, ctx, cfg, { withDsn: true });

        ctrl.querySelector('[data-o="kbps"]').textContent = `${s.kbps} kbps`;
        ctrl.querySelector('[data-o="day"]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;

        stage.querySelector('[data-v="los"]').textContent = ev.earth.los ? `${ev.earth.clearance.toFixed(1)}° up` : 'Blocked';
        stage.querySelector('[data-v="dist"]').textContent = `${Math.round(ev.earth.distM / 1000).toLocaleString('en-GB')} km`;
        stage.querySelector('[data-v="lt"]').textContent = `${ev.earth.lightTimeS.toFixed(2)} s`;
        stage.querySelector('[data-v="margin"]').textContent = ev.earth.los ? `${ev.link.margin.toFixed(1)} dB` : 'No link';

        stage.querySelector('[data-st="los"]').className = `lb-stat ${ev.earth.los ? 'is-ok' : 'is-bad'}`;
        stage.querySelector('[data-st="margin"]').className = `lb-stat ${!ev.earth.los || ev.link.margin < 0 ? 'is-bad' : ev.link.margin < 3 ? 'is-warn' : 'is-ok'}`;

        // Plot Earth's 28-day libration loop
        const pts = [];
        for (let d = 0; d <= 28; d += 0.5) {
          const e2 = evaluate(BASE_MS + d * DAY, ctx, cfg, { withDsn: false });
          pts.push({ az: e2.earth.az, el: e2.earth.el, hor: e2.earth.horizon });
        }
        const minAz = Math.min(...pts.map((p) => p.az)) - 4, maxAz = Math.max(...pts.map((p) => p.az)) + 4;
        const minEl = Math.min(-6, ...pts.map((p) => p.el)) - 2, maxEl = Math.max(8, ...pts.map((p) => p.el)) + 3;
        const W = 680, H = 280;
        const xOf = (az) => 30 + ((az - minAz) / Math.max(1, maxAz - minAz)) * (W - 60);
        const yOf = (el) => H - 30 - ((el - minEl) / Math.max(1, maxEl - minEl)) * (H - 60);
        const trail = pts.map((p, idx) => `${idx ? 'L' : 'M'}${xOf(p.az).toFixed(1)} ${yOf(p.el).toFixed(1)}`).join(' ');
        const horPath = `M30 ${H - 30} ` + pts.map((p) => `L${xOf(p.az).toFixed(1)} ${yOf(p.hor).toFixed(1)}`).join(' ') + ` L${W - 30} ${H - 30} Z`;
        const ex = xOf(ev.earth.az), ey = yOf(ev.earth.el);
        const dsnUp = (ev.dsn || []).filter((d) => d.visible).map((d) => d.name).join(', ') || 'None';

        stage.querySelector('[data-svg]').innerHTML = `
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <path d="${trail}" fill="none" stroke="rgba(56,189,248,0.45)" stroke-width="2"/>
          <path d="${horPath}" fill="#262e40" stroke="#94a3b8" stroke-width="1.5"/>
          <circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="10" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2" opacity="${ev.earth.los ? 1 : 0.4}"/>
          <text x="18" y="22" fill="#94a3b8" font-size="11" font-weight="700">EARTH LIBRATION WOBBLE · DSN IN VIEW: ${dsnUp}</text>`;

        updateChallenge(
          ev.earth.los && ev.link.margin >= 3 && s.kbps >= 1000,
          'Classroom Challenge: Achieve a ≥ 1,000 kbps direct-to-Earth link with at least +3.0 dB margin.'
        );
      };
      ctrl.querySelector('#l3Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l3Kbps').addEventListener('input', (e) => { s.kbps = Number(e.target.value); update(); });
      ctrl.querySelector('#l3Day').addEventListener('input', (e) => { s.dayOffset = Number(e.target.value); update(); });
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
      const ctx = prepareSite(site, null, cfg);
      const rows = [['Day', 'Earth El (deg)', 'Clearance (deg)', 'Range (km)', 'Link Margin (dB)']];
      for (let d = 0; d <= 29; d++) {
        const ev = evaluate(BASE_MS + d * DAY, ctx, cfg, { withDsn: false });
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
  const def = { siteId: 'ridge', loadW: 120, capKwh: 8, effPct: 95 };
  const s = { ...def };
  return {
    id: 'battery',
    kicker: 'Lab 4 · Conservation of Energy',
    title: 'Energy Balance & Battery Sizing',
    sub: 'Size a lander battery to survive lunar shadows while accounting for charge/discharge round-trip losses.',
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><rect width="240" height="120" fill="#070a12"/><line x1="16" y1="90" x2="224" y2="90" stroke="#ffd60a" stroke-dasharray="4 4" opacity=".5"/><path d="M16 32 L70 32 L110 86 L150 38 L195 38 L224 64" fill="none" stroke="#30d158" stroke-width="3" stroke-linejoin="round"/></svg>`,
    formula: 'ΔE_batt = (P_solar − P_load)·η_chg·Δt  (charging)   |   −(P_load − P_solar)/η_dis·Δt  (discharging)',
    citations: [
      '30-day solar power series computed from NASA LOLA skylines + ephemeris.',
      'Energy-conserving battery state-of-charge simulator in src/core/power.js.',
    ],
    reset: () => Object.assign(s, def),
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box"><svg viewBox="0 0 700 280" data-svg role="img" aria-label="30-day battery state of charge curve"></svg></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="min"><small>Min battery SOC</small><b data-v="min"></b></div>
          <div class="lb-stat" data-st="empty"><small>Hours empty</small><b data-v="empty"></b></div>
          <div class="lb-stat" data-st="need"><small>Ideal battery needed</small><b data-v="need"></b></div>
          <div class="lb-stat" data-st="avg"><small>Avg solar power</small><b data-v="avg"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field">
          <div class="lb-field-top"><label for="l4Site">Landing site</label></div>
          <select id="l4Site">${LAB_SITES.map((x) => `<option value="${x.id}" ${s.siteId === x.id ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l4Load">Continuous load (W)</label><output data-o="load"></output></div>
          <input id="l4Load" type="range" min="40" max="300" step="10" value="${s.loadW}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l4Cap">Battery capacity (kWh)</label><output data-o="cap"></output></div>
          <input id="l4Cap" type="range" min="1" max="40" step="1" value="${s.capKwh}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l4Eff">One-way battery efficiency (%)</label><output data-o="eff"></output></div>
          <input id="l4Eff" type="range" min="70" max="100" step="1" value="${s.effPct}">
        </div>`;
    },
    bind: (stage, ctrl, updateChallenge) => {
      const update = () => {
        const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
        const cfg = { ...DEFAULT_CONFIG, power: { ...DEFAULT_POWER_CONFIG, loadW: s.loadW, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 } };
        const ctx = prepareSite(site, null, cfg);
        const sc = scanWindow(ctx, BASE_MS, 30, cfg);
        const capWh = s.capKwh * 1000;
        const sim = simulateBattery(sc.series.watts, sc.series.dtH, {
          loadW: s.loadW, capacityWh: capWh, initialFrac: 1, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100,
        });

        ctrl.querySelector('[data-o="load"]').textContent = `${s.loadW} W`;
        ctrl.querySelector('[data-o="cap"]').textContent = `${s.capKwh} kWh`;
        ctrl.querySelector('[data-o="eff"]').textContent = `${s.effPct}%`;

        const minPct = Math.round(sim.minSocFrac * 100);
        stage.querySelector('[data-v="min"]').textContent = `${minPct}%`;
        stage.querySelector('[data-v="empty"]').textContent = `${sim.hoursEmpty.toFixed(1)} h`;
        stage.querySelector('[data-v="need"]').textContent = `${sc.stats.batteryKWh.toFixed(1)} kWh`;
        stage.querySelector('[data-v="avg"]').textContent = `${Math.round(sc.stats.avgPowerW)} W`;

        stage.querySelector('[data-st="min"]').className = `lb-stat ${minPct >= 20 ? 'is-ok' : minPct > 0 ? 'is-warn' : 'is-bad'}`;
        stage.querySelector('[data-st="empty"]').className = `lb-stat ${sim.hoursEmpty === 0 ? 'is-ok' : 'is-bad'}`;

        const W = 700, H = 280, padL = 42, padR = 680, padT = 26, padB = 246;
        const N = sim.socWh.length;
        let line = '', area = `M${padL} ${padB} `;
        for (let i = 0; i < N; i += 2) {
          const px = padL + (i / (N - 1)) * (padR - padL);
          const py = padB - clamp(sim.socWh[i] / capWh, 0, 1) * (padB - padT);
          line += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)} `;
          area += `L${px.toFixed(1)} ${py.toFixed(1)} `;
        }
        area += `L${padR} ${padB} Z`;
        const resY = padB - 0.2 * (padB - padT);

        stage.querySelector('[data-svg]').innerHTML = `
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <line x1="${padL}" y1="${resY.toFixed(1)}" x2="${padR}" y2="${resY.toFixed(1)}" stroke="rgba(255,214,10,0.45)" stroke-dasharray="5 5"/>
          <text x="${padL + 6}" y="${(resY - 5).toFixed(1)}" fill="#ffd60a" font-size="11">20% reserve</text>
          <path d="${area}" fill="rgba(48,209,88,0.2)"/>
          <path d="${line}" fill="none" stroke="${sim.hoursEmpty > 0 ? '#ff6961' : '#30d158'}" stroke-width="2.5"/>
          <text x="${padL}" y="18" fill="#94a3b8" font-size="11" font-weight="700">30-DAY BATTERY STATE OF CHARGE · ${site.short || site.name}</text>
          <text x="10" y="${padT + 8}" fill="#94a3b8" font-size="11">100%</text>
          <text x="16" y="${padB}" fill="#94a3b8" font-size="11">0%</text>`;

        updateChallenge(
          sim.hoursEmpty === 0 && minPct >= 20 && s.capKwh <= 15,
          'Classroom Challenge: At Connecting Ridge, keep battery SOC ≥ 20% for all 30 days using ≤ 15 kWh capacity.'
        );
      };
      ctrl.querySelector('#l4Site').addEventListener('change', (e) => { s.siteId = e.target.value; update(); });
      ctrl.querySelector('#l4Load').addEventListener('input', (e) => { s.loadW = Number(e.target.value); update(); });
      ctrl.querySelector('#l4Cap').addEventListener('input', (e) => { s.capKwh = Number(e.target.value); update(); });
      ctrl.querySelector('#l4Eff').addEventListener('input', (e) => { s.effPct = Number(e.target.value); update(); });
      update();
    },
    exportRows: () => {
      const site = sites.find((x) => x.id === s.siteId) || LAB_SITES[0];
      const cfg = { ...DEFAULT_CONFIG, power: { ...DEFAULT_POWER_CONFIG, loadW: s.loadW, chargeEff: s.effPct / 100, dischargeEff: s.effPct / 100 } };
      const sc = scanWindow(prepareSite(site, null, cfg), BASE_MS, 30, cfg);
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
  const def = { route: 'direct', launchSite: 'ksc', dryKg: 700, isp: 320 };
  const s = { ...def };
  let scene3d = null;
  return {
    id: 'rocket',
    kicker: 'Lab 5 · Orbital Mechanics',
    title: 'Rocket Equation & Lunar Trajectories',
    sub: 'Compare Earth-to-Moon transfer routes, launch-pad spin boosts, and exponential propellant mass.',
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><rect width="240" height="120" fill="#070a12"/><path d="M38 86 C86 14 156 16 202 60" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="4 4"/><circle cx="38" cy="86" r="14" fill="#2563eb"/><circle cx="202" cy="60" r="9" fill="#94a3b8"/></svg>`,
    formula: 'm_prop = m_dry · (exp(Δv / (g₀·I_sp)) − 1) · 1.05',
    citations: [
      'Patched-conic vis-viva & Kepler transfer model in src/core/flight.js.',
      'Calibrated against Apollo 11 burns (within ~0.05 km/s) and IM-1, Chandrayaan-3, Blue Ghost M1, and SLIM timelines.',
    ],
    reset: () => Object.assign(s, def),
    cleanup: () => { scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box lb-flight-box"><canvas data-fly aria-label="3D Earth to Moon trajectory"></canvas></div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Trip duration</small><b data-v="days"></b></div>
          <div class="lb-stat"><small>Lander Δv</small><b data-v="dv"></b></div>
          <div class="lb-stat"><small>Propellant mass</small><b data-v="prop"></b></div>
          <div class="lb-stat"><small>Earth spin boost</small><b data-v="boost"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field">
          <div class="lb-field-top"><span>Transfer route</span></div>
          <div class="lb-seg" data-seg="route">
            ${Object.values(ROUTES).map((r) => `<button type="button" data-val="${r.id}" class="${s.route === r.id ? 'is-on' : ''}">${r.label}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l5Pad">Launch pad</label></div>
          <select id="l5Pad">${LAUNCH_SITES.map((p) => `<option value="${p.id}" ${s.launchSite === p.id ? 'selected' : ''}>${p.name} (${p.lat.toFixed(1)}°)</option>`).join('')}</select>
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l5Dry">Lander dry mass (kg)</label><output data-o="dry"></output></div>
          <input id="l5Dry" type="range" min="300" max="5000" step="100" value="${s.dryKg}">
        </div>
        <div class="lb-field">
          <div class="lb-field-top"><label for="l5Isp">Engine Isp (s)</label><output data-o="isp"></output></div>
          <input id="l5Isp" type="range" min="250" max="450" step="5" value="${s.isp}">
        </div>`;
    },
    bind: async (stage, ctrl, updateChallenge) => {
      const canvas = stage.querySelector('[data-fly]');
      if (hasWebGL()) {
        const { createFlightScene } = await import('../scene/flightScene.js');
        if (!canvas.isConnected) return;
        scene3d = createFlightScene(canvas);
      } else {
        showNoWebGL(canvas.parentElement, 'Trajectory 3D');
        scene3d = noScene();
      }

      const update = () => {
        const plan = planFlight(BASE_MS, { route: s.route, launchSite: s.launchSite, lander: 'small' });
        const ve = (9.80665 * s.isp) / 1000;
        const propKg = s.dryKg * (Math.exp(plan.landerDv / ve) - 1) * 1.05;
        plan.site = { lat: -89.45, lon: -137.31, name: 'South Pole' };
        plan.siteDir = siteDirection(-89.45, -137.31, plan.touchdownMs);
        const path = flightPath(plan, 0, phaseTimes(plan, 90));
        scene3d.setPlan(plan, path);
        scene3d.setIndex(Math.floor(path.length * 0.55));

        ctrl.querySelector('[data-o="dry"]').textContent = `${s.dryKg.toLocaleString('en-GB')} kg`;
        ctrl.querySelector('[data-o="isp"]').textContent = `${s.isp} s`;
        stage.querySelector('[data-v="days"]').textContent = `${plan.doorToDoorDays < 20 ? plan.doorToDoorDays.toFixed(1) : Math.round(plan.doorToDoorDays)} d`;
        stage.querySelector('[data-v="dv"]').textContent = `${plan.landerDv.toFixed(2)} km/s`;
        stage.querySelector('[data-v="prop"]').textContent = `${Math.round(propKg).toLocaleString('en-GB')} kg`;
        stage.querySelector('[data-v="boost"]').textContent = `+${plan.launchGeom.spinBoostKms.toFixed(2)} km/s`;

        updateChallenge(
          propKg < s.dryKg * 1.4,
          'Classroom Challenge: Find a route & engine Isp where propellant mass is less than 1.4× the lander’s dry mass.'
        );
      };
      ctrl.querySelector('#l5Pad').addEventListener('change', (e) => { s.launchSite = e.target.value; update(); });
      ctrl.querySelector('#l5Dry').addEventListener('input', (e) => { s.dryKg = Number(e.target.value); update(); });
      ctrl.querySelector('#l5Isp').addEventListener('input', (e) => { s.isp = Number(e.target.value); update(); });
      ctrl.querySelectorAll('[data-seg="route"] button').forEach((b) => b.addEventListener('click', () => {
        s.route = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="route"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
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
const LABS = [labSolar(), labHorizon(), labComms(), labBattery(), labRocket()];
const root = document.getElementById('labsRoot');
root.innerHTML = `
  <header class="lb-top">
    <div class="lb-brand">
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="21" cy="10" r="3" fill="#ffb300"/></svg>
      <div><h1>Lunar Science Labs</h1><span>Interactive classroom simulations · Powered by NASA LOLA &amp; JPL-checked physics</span></div>
    </div>
    <div class="lb-actions">
      <button type="button" class="lb-chip" data-all-labs hidden>${icon('chevronLeft', 14)} All Labs</button>
      <button type="button" class="lb-chip lb-icon-btn" data-theme-btn aria-label="Toggle light or dark theme" title="Light / dark"></button>
      <a class="lb-chip" href="./#beginner">Beginner Mode</a>
      <a class="lb-chip" href="./#pro">Professional Planner</a>
    </div>
  </header>
  <section class="lb-catalog" data-catalog hidden></section>
  <main class="lb-wrap" data-workspace hidden>
    <section class="lb-stage-card" data-stage-card></section>
    <aside class="lb-ctrl-card" data-ctrl-card></aside>
  </main>`;

applyTheme(document.documentElement.dataset.theme || 'dark');
root.querySelector('[data-theme-btn]').addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
});

const catalogEl = root.querySelector('[data-catalog]');
const workEl = root.querySelector('[data-workspace]');
const allLabsBtn = root.querySelector('[data-all-labs]');

let activeLab = null;
function openCatalog() {
  activeLab?.cleanup?.();
  activeLab = null;
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
  allLabsBtn.hidden = true;
  workEl.hidden = true;
  catalogEl.hidden = false;
  catalogEl.innerHTML = `
    <div class="lb-cat-head">
      <h2>Choose a Simulation Lab</h2>
      <p>Each lab runs on the same NASA LOLA terrain, JPL-checked ephemeris, and physics engine as the full planner. Pick a topic to begin.</p>
    </div>
    <div class="lb-grid">${LABS.map((l) => `
      <button type="button" class="lb-card" data-lab="${l.id}">
        <div class="lb-card-thumb">${l.thumb}</div>
        <div class="lb-card-body">
          <small>${l.kicker}</small>
          <h3>${l.title}</h3>
          <p>${l.sub}</p>
          <span class="lb-card-go">Open Lab →</span>
        </div>
      </button>`).join('')}
    </div>`;
  catalogEl.querySelectorAll('[data-lab]').forEach((b) => b.addEventListener('click', () => {
    location.hash = `lab=${b.dataset.lab}`;
  }));
}

function openLab(id) {
  activeLab?.cleanup?.();
  const lab = LABS.find((l) => l.id === id) || LABS[0];
  activeLab = lab;
  if (location.hash !== `#lab=${lab.id}`) history.replaceState(null, '', `#lab=${lab.id}`);
  allLabsBtn.hidden = false;
  catalogEl.hidden = true;
  workEl.hidden = false;

  const stageCard = root.querySelector('[data-stage-card]');
  const ctrlCard = root.querySelector('[data-ctrl-card]');

  stageCard.innerHTML = `
    <div class="lb-head">
      <div><h2>${lab.title}</h2><p>${lab.sub}</p></div>
      <div class="lb-head-acts">
        <button type="button" class="lb-btn" data-a="reset">${icon('reset', 14)} Reset</button>
        <button type="button" class="lb-btn is-primary" data-a="csv">${icon('download', 14)} Export CSV</button>
      </div>
    </div>
    <div data-stage></div>`;

  ctrlCard.innerHTML = `
    <div class="lb-controls" data-ctrls></div>
    <div class="lb-challenge" data-challenge></div>
    <div class="lb-box"><h3>Physics Model</h3><div class="lb-formula">${lab.formula}</div></div>
    <div class="lb-box"><h3>Data &amp; Sources</h3><ul class="lb-cites">${lab.citations.map((c) => `<li>${c}</li>`).join('')}</ul></div>`;

  const stageEl = stageCard.querySelector('[data-stage]');
  const ctrlEl = ctrlCard.querySelector('[data-ctrls]');
  const chEl = ctrlCard.querySelector('[data-challenge]');
  const updateChallenge = (done, text) => {
    chEl.classList.toggle('is-done', !!done);
    chEl.innerHTML = `<b>${icon(done ? 'check' : 'sparkles', 15)} ${done ? 'Challenge Complete!' : 'Lab Challenge'}</b><p>${text}</p>`;
  };

  lab.renderStage(stageEl);
  lab.renderControls(ctrlEl);
  lab.bind(stageEl, ctrlEl, updateChallenge);

  stageCard.querySelector('[data-a="reset"]').addEventListener('click', () => { lab.reset(); openLab(lab.id); });
  stageCard.querySelector('[data-a="csv"]').addEventListener('click', () => downloadCsv(`lunar-lab-${lab.id}.csv`, lab.exportRows()));
}

allLabsBtn.addEventListener('click', openCatalog);
function route() {
  const id = location.hash.match(/lab=([a-z]+)/)?.[1];
  if (id && LABS.some((l) => l.id === id)) openLab(id);
  else openCatalog();
}
window.addEventListener('hashchange', route);
route();
