import { icon } from '../experience/icons.js';
import { clamp } from '../core/constants.js';
import { SOLAR_CONSTANT_W_M2 } from '../core/power.js';
import { getLabSpeed } from './layers.js';
import { hasWebGL } from '../ui/webgl.js';
import { createGravity3D, createRover3D, createCrater3D, createTides3D } from './lab3d.js';
import { createThermal3D, createEclipse3D, createIsru3D } from './extra3d.js';
import {
  GRAVITY_MISSION,
  THERMAL_MISSION,
  ECLIPSE_MISSION,
  ROVER_MISSION,
  CRATER_MISSION,
  TIDES_MISSION,
  ISRU_MISSION,
} from './extraMissions.js';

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
// LAB 6: Lunar Gravity & Projectile Motion
// =============================================================================
export function labGravity() {
  const GRAV = {
    moon: { label: 'Moon (1.62 m/s²)', g: 1.622 },
    mars: { label: 'Mars (3.72 m/s²)', g: 3.721 },
    earth: { label: 'Earth (9.81 m/s²)', g: 9.80665 },
    mystery: { label: 'Mystery World (? m/s²)', g: 2.84, hidden: true },
  };
  const def = { body: 'moon', v0: 14, angleDeg: 45, u: 0, playing: false, targetX: 185, mysteryGuessed: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'gravity',
    state: s,
    mission: GRAVITY_MISSION,
    category: 'orbital',
    level: 'High School',
    time: '10–15 min',
    kicker: 'Lab 6 · Kinematics & Gravity',
    title: 'Lunar Gravity & Projectile Motion',
    sub: 'Launch a ball or sample canister in 1/6th lunar gravity with zero air resistance and compare its arc to Earth.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Vacuum Trajectory Arc', body: 'Solid cyan curve: your launch on the selected world. Dashed orange curve: the exact same launch on Earth for comparison.', why: 'With 1/6th of Earth’s gravity (1.62 m/s²) and no air drag, a lunar golf ball or kicked regolith flies 6× farther and stays aloft 6× longer!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Play the Launch', body: 'Press Play Launch or drag the progress slider to watch the projectile travel along its parabola.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Range, Height & Hang Time', body: 'Compare Maximum Range, Peak Height, and Flight Time against the Earth baseline.', mood: 'think' },
      { target: '.lb-controls', title: 'Gravity, Speed & Angle', body: 'Switch between Moon, Mars, and Earth, and test how a 45° launch maximizes range in a vacuum.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Try the 3 guided challenges or jump into Free Play anytime.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tReg6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky6)"/>${THUMB_STARS}<path d="M24 96 Q 116 14 214 96" fill="none" stroke="#38bdf8" stroke-width="2.5"/><path d="M24 96 Q 48 68 70 96" fill="none" stroke="#f97316" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.8"/><path d="M0 96 L240 96 L240 120 L0 120 Z" fill="url(#tReg6)"/><circle cx="144" cy="54" r="4.5" fill="#fef08a"/></svg>`,
    formula: 'R = v₀² · sin(2θ) / g,   H = (v₀ · sin θ)² / (2g),   T = 2 v₀ sin θ / g',
    citations: [
      'Lunar surface gravity g = 1.622 m/s² — <a href="https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html" target="_blank" rel="noopener">NASA Lunar Fact Sheet</a>.',
      'Apollo 14 golf shot & Apollo 15 vacuum hammer-feather drop — <a href="https://www.nasa.gov/history/alsj/a15/a15.html" target="_blank" rel="noopener">NASA Apollo Lunar Surface Journal</a>.',
    ],
    notebookCols: ['World', 'v₀ (m/s)', 'Angle (°)', 'Range (m)', 'Hang Time (s)'],
    defaultPlot: [1, 3],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 300" data-svg role="img" aria-label="Projectile motion arc in lunar vs Earth gravity"></svg></div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Launch</span></button>
          <input type="range" min="0" max="1000" step="5" value="${Math.round(s.u * 1000)}" data-scrub aria-label="Flight progress">
          <span data-t-lbl>t = 0.0 s</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="rng"><small>Max range</small><b data-v="rng"></b></div>
          <div class="lb-stat"><small>Peak height</small><b data-v="alt"></b></div>
          <div class="lb-stat"><small>Flight time</small><b data-v="time"></b></div>
          <div class="lb-stat"><small>vs. Earth range</small><b data-v="ratio"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="body">
          <div class="lb-field-top"><span>Gravity environment</span></div>
          <div class="lb-seg" data-seg="body">
            ${Object.entries(GRAV).map(([k, v]) => `<button type="button" data-val="${k}" class="${s.body === k ? 'is-on' : ''}">${v.label.split(' (')[0]}</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="target">
          <div class="lb-field-top"><span>Target Crater Distance</span><button type="button" class="lb-btn" data-new-tgt style="padding:3px 8px;font-size:11px">New Target</button></div>
          <output data-o="tgt" style="font:600 12px var(--lb-mono);color:var(--lb-accent)">${s.targetX} m (±3% hit zone)</output>
        </div>
        <div class="lb-field" data-ctl="v0">
          <div class="lb-field-top"><label for="l6V">Launch speed v₀ (m/s)</label><output data-o="v0"></output></div>
          <input id="l6V" type="range" min="4" max="30" step="1" value="${s.v0}">
        </div>
        <div class="lb-field" data-ctl="angle">
          <div class="lb-field-top"><label for="l6Ang">Launch angle θ (°)</label><output data-o="ang"></output></div>
          <input id="l6Ang" type="range" min="10" max="85" step="1" value="${s.angleDeg}">
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createGravity3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const g = s.body === 'mystery' && ctx.practicalSpec ? ctx.practicalSpec.value : GRAV[s.body].g;
        const gE = GRAV.earth.g;
        const th = (s.angleDeg * Math.PI) / 180;
        const vx = s.v0 * Math.cos(th), vy = s.v0 * Math.sin(th);
        const tMax = (2 * vy) / g, range = vx * tMax, hMax = (vy * vy) / (2 * g);
        const tMaxE = (2 * vy) / gE, rangeE = vx * tMaxE;
        const tNow = s.u * tMax;
        const xNow = vx * tNow, yNow = Math.max(0, vy * tNow - 0.5 * g * tNow * tNow);

        ctrl.querySelector('[data-o="v0"]').textContent = `${s.v0} m/s`;
        ctrl.querySelector('[data-o="ang"]').textContent = `${s.angleDeg}°`;
        stage.querySelector('[data-t-lbl]').textContent = `t = ${tNow.toFixed(1)} s`;
        scrub.value = Math.round(s.u * 1000);

        stage.querySelector('[data-v="rng"]').textContent = `${range.toFixed(1)} m`;
        stage.querySelector('[data-v="alt"]').textContent = `${hMax.toFixed(1)} m`;
        stage.querySelector('[data-v="time"]').textContent = `${tMax.toFixed(1)} s`;
        stage.querySelector('[data-v="ratio"]').textContent = `${(range / Math.max(0.1, rangeE)).toFixed(1)}×`;
        stage.querySelector('[data-st="rng"]').className = `lb-stat ${range >= 120 ? 'is-ok' : 'is-warn'}`;

        const W = 700, H = 300, pL = 48, pR = 670, gy = 250, pT = 40;
        const maxX = 560;
        const maxY = 280;
        const xOf = (x) => pL + (x / maxX) * (pR - pL);
        const yOf = (y) => gy - (y / maxY) * (gy - pT);

        const arc = (grav, tEnd) => {
          let d = '';
          for (let i = 0; i <= 40; i++) {
            const tt = (i / 40) * tEnd;
            const px = xOf(vx * tt);
            const py = yOf(Math.max(0, vy * tt - 0.5 * grav * tt * tt));
            d += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)} `;
          }
          return d;
        };

        const hitErr = Math.abs(range - s.targetX) / Math.max(1, s.targetX);
        const isHit = hitErr <= 0.03;
        const tx = xOf(s.targetX);

        scene3d?.update({ g, gEarth: gE, v0: s.v0, angleDeg: s.angleDeg, u: s.u, targetX: s.targetX, body: s.body });
        if (badge3d) {
          badge3d.textContent = `${GRAV[s.body].label} · ${isHit ? 'TARGET HIT!' : `Target ${s.targetX} m`}`;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <linearGradient id="lbSky6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbReg6" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient>
          </defs>
          <rect width="${W}" height="${H}" fill="url(#lbSky6)"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600">${GRAV[s.body].label} · Vacuum (0 drag)</text>
          <text x="${pR}" y="24" text-anchor="end" fill="#94a3b8" font-size="11"><tspan fill="#38bdf8">● Selected</tspan>  <tspan fill="#f97316">● Earth reference</tspan>  <tspan fill="${isHit ? '#30d158' : '#f43f5e'}">◎ Target (${s.targetX} m)</tspan></text>
          <path d="M0 ${gy} L${W} ${gy} L${W} ${H} L0 ${H} Z" fill="url(#lbReg6)" stroke="rgba(148,163,184,0.22)"/>
          <ellipse cx="${tx.toFixed(1)}" cy="${gy}" rx="12" ry="4" fill="rgba(244,63,94,0.2)" stroke="${isHit ? '#30d158' : '#f43f5e'}" stroke-width="2"/>
          <text x="${tx.toFixed(1)}" y="${gy - 10}" text-anchor="middle" fill="${isHit ? '#30d158' : '#fda4af'}" font-size="10" font-weight="700">${isHit ? 'TARGET HIT!' : `${s.targetX} m`}</text>
          <path d="${arc(gE, tMaxE)}" fill="none" stroke="#f97316" stroke-width="1.6" stroke-dasharray="4 4" opacity="0.8"/>
          <path d="${arc(g, tMax)}" fill="none" stroke="#38bdf8" stroke-width="2.5"/>
          <circle cx="${xOf(xNow).toFixed(1)}" cy="${yOf(yNow).toFixed(1)}" r="6" fill="#fef08a" stroke="#38bdf8" stroke-width="2"/>
          <text x="${pL}" y="${gy + 20}" fill="#94a3b8" font-size="10">0 m</text>
          <text x="${(pL + pR) / 2}" y="${gy + 20}" text-anchor="middle" fill="#94a3b8" font-size="10">${Math.round(maxX / 2)} m</text>
          <text x="${pR}" y="${gy + 20}" text-anchor="end" fill="#94a3b8" font-size="10">${maxX} m</text>`;
        }

        ctx.setChallenges([
          { done: isHit, title: '1. Hit the Target Crater', text: `Tune v₀ and θ so your landing lands within ±3% of the ${s.targetX} m crater.` },
          { done: s.body === 'moon' && s.angleDeg === 45 && range >= 120, title: '2. Vacuum Optimum', text: 'On the Moon, reach ≥ 120 m at the 45° vacuum optimum.' },
          { done: s.body === 'mystery' && s.u >= 0.9, title: '3. Deduce Mystery World g', text: 'Switch to Mystery World, complete a full flight, and solve g = 2·v₀·sin(θ) / T.' },
        ]);
        ctx.setSnap([GRAV[s.body].label.split(' ')[0], `${s.v0}`, `${s.angleDeg}°`, `${range.toFixed(1)}`, `${tMax.toFixed(1)}`]);
        ctx.setEquation?.(GRAV[s.body].hidden
          ? `R = ${s.v0}² × sin(${2 * s.angleDeg}°) / g_mystery = ${range.toFixed(1)} m  (g = ??? — solve from R & T)`
          : `R = ${s.v0}² × sin(${2 * s.angleDeg}°) / ${g.toFixed(3)} = ${range.toFixed(1)} m`);
        ctx.setPrediction?.(GRAV[s.body].hidden && !ctx.practicalSpec
          ? { label: 'Mystery World g', value: g, unit: 'm/s²' }
          : { label: 'Max range', value: range, unit: 'm' });
        ctx.setMetrics?.({ body: s.body, range, isHit, targetX: s.targetX, u: s.u });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + dt * 0.35 * getLabSpeed());
        update();
        if (s.u >= 1) ctx.autoLogTrial?.();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Play Launch</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.u = Number(scrub.value) / 1000; update(); });
      ctrl.querySelector('[data-new-tgt]')?.addEventListener('click', () => {
        s.targetX = 80 + Math.round(Math.random() * 34) * 10;
        const out = ctrl.querySelector('[data-o="tgt"]');
        if (out) out.textContent = `${s.targetX} m (±3% hit zone)`;
        update();
      });
      ctrl.querySelector('#l6V').addEventListener('input', (e) => { s.v0 = Number(e.target.value); update(); });
      ctrl.querySelector('#l6Ang').addEventListener('input', (e) => { s.angleDeg = Number(e.target.value); update(); });
      ctrl.querySelectorAll('[data-seg="body"] button').forEach((b) => b.addEventListener('click', () => {
        s.body = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="body"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
    },
    exportRows: () => {
      const rows = [['World', 'g (m/s^2)', 'Range (m)', 'Peak Height (m)', 'Flight Time (s)']];
      const th = (s.angleDeg * Math.PI) / 180;
      const vx = s.v0 * Math.cos(th), vy = s.v0 * Math.sin(th);
      for (const [, v] of Object.entries(GRAV)) {
        if (v.hidden) continue;
        const t = (2 * vy) / v.g;
        rows.push([v.label.split(' ')[0], v.g, (vx * t).toFixed(2), ((vy * vy) / (2 * v.g)).toFixed(2), t.toFixed(2)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 7: Lunar Surface Temperature & Radiative Equilibrium
// =============================================================================
export function labThermal() {
  const SIGMA = 5.670374e-8;
  const def = { latDeg: 0, albedo: 0.12, emiss: 0.95, dayOffset: 7.4, thermalLag: false, playing: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  const tempAt = (latDeg, day, albedo, emiss) => {
    const phase = (day / 29.53) * Math.PI * 2;
    const cosZ = Math.cos((latDeg * Math.PI) / 180) * Math.sin(phase);
    const qSun = cosZ > 0 ? (1 - albedo) * SOLAR_CONSTANT_W_M2 * cosZ : 0;
    const qBase = 0.15; // ~40 K cosmic/geothermal floor in lunar night/PSR
    const T = Math.pow((qSun + qBase) / (emiss * SIGMA), 0.25);
    return { T, C: T - 273.15, qSun };
  };

  const buildThermalCurve = (latDeg, albedo, emiss, thermalLag) => {
    const steps = 296; // 0.1 day resolution
    const dtSec = (29.53 / steps) * 86400;
    const C_th = 2.4e6; // effective regolith thermal inertia skin (J/m²/K)
    const qBase = 0.15;
    if (!thermalLag) {
      return Array.from({ length: steps + 1 }, (_, i) => tempAt(latDeg, (i / steps) * 29.53, albedo, emiss));
    }
    let T = 120;
    const out = new Array(steps + 1);
    for (let cyc = 0; cyc < 2; cyc++) {
      for (let i = 0; i <= steps; i++) {
        const day = (i / steps) * 29.53;
        const phase = (day / 29.53) * Math.PI * 2;
        const cosZ = Math.cos((latDeg * Math.PI) / 180) * Math.sin(phase);
        const qSun = cosZ > 0 ? (1 - albedo) * SOLAR_CONSTANT_W_M2 * cosZ : 0;
        const dT = ((qSun + qBase - emiss * SIGMA * T * T * T * T) / C_th) * dtSec;
        T = clamp(T + dT, 40, 450);
        if (cyc === 1) out[i] = { T, C: T - 273.15, qSun };
      }
    }
    return out;
  };

  return {
    id: 'thermal',
    state: s,
    mission: THERMAL_MISSION,
    category: 'energy',
    level: 'Intro College',
    time: '15 min',
    kicker: 'Lab 7 · Thermodynamics & Radiation',
    title: 'Surface Temperature & Radiative Balance',
    sub: 'Model the Moon’s +120 °C to −170 °C temperature swing across a 29.5-day cycle using Stefan-Boltzmann radiation.',
    tourSteps: [
      { target: '.lb-canvas-box', title: '29.5-Day Thermal Swing', body: 'With no atmosphere to trap or spread heat, lunar regolith heats up fast in sunlight and radiates directly to deep space at night.', why: 'Apollo equatorial sites hit ~120 °C at noon and plunge below −170 °C at night. Permanently shadowed polar craters stay near −233 °C (40 K), trapping water ice!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Step Through Day & Night', body: 'Press Play Cycle or scrub Day 1–30 to watch surface temperature race up and down with solar elevation.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Kelvin, Celsius & Peak Swing', body: 'Watch both absolute Kelvin (K) and Celsius (°C), plus absorbed solar flux (W/m²).', mood: 'think' },
      { target: '.lb-controls', title: 'Latitude, Albedo & Emissivity', body: 'Move to the South Pole (−89°) to see mild polar temperatures, or increase Albedo to reflect more sunlight away.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Hit equatorial noon (>110 °C), test high-albedo cooling, and inspect sunset thermal lag.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky7" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tTherm" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ef4444" stop-opacity="0.45"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.04"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky7)"/>${THUMB_STARS}<path d="M0 98 C34 98 52 24 84 24 C116 24 134 98 168 98 L240 98 L240 120 L0 120 Z" fill="url(#tTherm)"/><path d="M0 98 C34 98 52 24 84 24 C116 24 134 98 168 98 L240 98" fill="none" stroke="#f97316" stroke-width="2.5"/><circle cx="84" cy="24" r="4.5" fill="#fbbf24" stroke="#070a12" stroke-width="1.2"/></svg>`,
    formula: 'T = [ ((1 − A) · I₀ · cos Z + q₀) / (ε · σ) ]^(1/4),   σ = 5.67×10⁻⁸ W/m²K⁴',
    citations: [
      'Lunar surface temperatures & PSR ~40 K measurements — <a href="https://www.diviner.ucla.edu/" target="_blank" rel="noopener">NASA LRO Diviner (Paige et al., 2010)</a>.',
      'Stefan-Boltzmann constant σ = 5.670374×10⁻⁸ W·m⁻²·K⁻⁴ — <a href="https://physics.nist.gov/cgi-bin/cuu/Value?sigma" target="_blank" rel="noopener">NIST CODATA</a>.',
    ],
    notebookCols: ['Lat (°)', 'q_abs (W/m²)', 'Day', 'Temp (°C)', 'Temp (K)'],
    defaultPlot: [1, 4],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <svg viewBox="0 0 700 300" data-svg class="lb-2d-chart" role="img" aria-label="Lunar surface temperature across a 29.5 day cycle"></svg>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Cycle</span></button>
          <input type="range" min="0" max="29.5" step="0.1" value="${s.dayOffset}" data-scrub aria-label="Day in synodic month">
          <span data-day-lbl>Day ${(s.dayOffset + 1).toFixed(1)}</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="temp"><small>Surface temp</small><b data-v="c"></b></div>
          <div class="lb-stat"><small>Absolute temp</small><b data-v="k"></b></div>
          <div class="lb-stat"><small>Absorbed flux</small><b data-v="q"></b></div>
          <div class="lb-stat"><small>Peak noon</small><b data-v="peak"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="lat">
          <div class="lb-field-top"><label for="l7Lat">Latitude</label><output data-o="lat"></output></div>
          <input id="l7Lat" type="range" min="-90" max="0" step="1" value="${s.latDeg}">
        </div>
        <div class="lb-field" data-ctl="albedo">
          <div class="lb-field-top"><label for="l7Alb">Surface Bond albedo A</label><output data-o="alb"></output></div>
          <input id="l7Alb" type="range" min="0.05" max="0.80" step="0.01" value="${s.albedo}">
        </div>
        <div class="lb-field" data-ctl="emiss">
          <div class="lb-field-top"><label for="l7Em">IR emissivity ε</label><output data-o="em"></output></div>
          <input id="l7Em" type="range" min="0.50" max="1.00" step="0.01" value="${s.emiss}">
        </div>
        <label class="lb-toggle" data-ctl="lag"><input type="checkbox" id="l7Lag" ${s.thermalLag ? 'checked' : ''}> Enable Regolith Thermal Inertia (C·dT/dt lag)</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        scene3d = createThermal3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const isPracAlb = !!ctx.practicalSpec;
        const effAlb = isPracAlb ? ctx.practicalSpec.value : s.albedo;
        const curve = buildThermalCurve(s.latDeg, effAlb, s.emiss, s.thermalLag);
        const idx = clamp(Math.round((s.dayOffset / 29.53) * (curve.length - 1)), 0, curve.length - 1);
        const cur = curve[idx];
        const noon = curve.reduce((best, pt) => (pt.T > best.T ? pt : best), curve[0]);

        ctrl.querySelector('[data-o="lat"]').textContent = `${Math.abs(s.latDeg)}° ${s.latDeg === 0 ? 'Eq' : 'S'}`;
        ctrl.querySelector('[data-o="alb"]').textContent = isPracAlb ? '? (Practical)' : s.albedo.toFixed(2);
        const albSlider = ctrl.querySelector('#l7Alb');
        if (albSlider) albSlider.disabled = isPracAlb;
        ctrl.querySelector('[data-o="em"]').textContent = s.emiss.toFixed(2);
        stage.querySelector('[data-day-lbl]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        scrub.value = s.dayOffset;

        stage.querySelector('[data-v="c"]').textContent = `${cur.C >= 0 ? '+' : ''}${Math.round(cur.C)} °C`;
        stage.querySelector('[data-v="k"]').textContent = `${Math.round(cur.T)} K`;
        stage.querySelector('[data-v="q"]').textContent = isPracAlb ? '? (Practical)' : `${Math.round(cur.qSun)} W/m²`;
        stage.querySelector('[data-v="peak"]').textContent = `${noon.C >= 0 ? '+' : ''}${Math.round(noon.C)} °C`;
        stage.querySelector('[data-st="temp"]').className = `lb-stat ${cur.C > 60 ? 'is-bad' : cur.C < -100 ? 'is-warn' : 'is-ok'}`;

        const W = 700, H = 300, pL = 54, pR = 676, pT = 40, pB = 262;
        const minK = 30, maxK = 420;
        const xOf = (d) => pL + (d / 29.53) * (pR - pL);
        const yOf = (K) => pB - ((clamp(K, minK, maxK) - minK) / (maxK - minK)) * (pB - pT);

        let line = '', area = `M${pL} ${pB} `;
        curve.forEach((pt, i) => {
          const d = (i / (curve.length - 1)) * 29.53;
          const px = xOf(d), py = yOf(pt.T);
          line += `${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)} `;
          area += `L${px.toFixed(1)} ${py.toFixed(1)} `;
        });
        area += `L${pR} ${pB} Z`;
        const curX = xOf(s.dayOffset), curY = yOf(cur.T);
        const zeroY = yOf(273.15);

        stage.querySelector('[data-svg]').innerHTML = `
          <defs>
            <linearGradient id="lbThFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f97316" stop-opacity="0.35"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0.04"/></linearGradient>
          </defs>
          <rect width="${W}" height="${H}" fill="#070a12"/>
          <text x="${pL}" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600">Surface temperature over 29.5-day cycle (${s.thermalLag ? 'Thermal Inertia ON' : 'Instant Radiative Equilibrium'})</text>
          <rect x="${pL}" y="${pT}" width="${pR - pL}" height="${pB - pT}" rx="8" fill="#0c1220" stroke="rgba(255,255,255,0.1)"/>
          <line x1="${pL}" y1="${zeroY.toFixed(1)}" x2="${pR}" y2="${zeroY.toFixed(1)}" stroke="rgba(56,189,248,0.35)" stroke-dasharray="4 4"/>
          <path d="${area}" fill="url(#lbThFill)"/>
          <path d="${line}" fill="none" stroke="#f97316" stroke-width="2.5"/>
          <line x1="${curX.toFixed(1)}" y1="${pT}" x2="${curX.toFixed(1)}" y2="${pB}" stroke="#fbbf24" stroke-width="1.5"/>
          <circle cx="${curX.toFixed(1)}" cy="${curY.toFixed(1)}" r="4.5" fill="#fbbf24" stroke="#070a12" stroke-width="1.5"/>
          <text x="${pL - 6}" y="${pT + 8}" text-anchor="end" fill="#64748b" font-size="9.5">+147°C</text>
          <text x="${pL - 6}" y="${zeroY.toFixed(1)}" dy="3" text-anchor="end" fill="#38bdf8" font-size="9.5">0°C</text>
          <text x="${pL - 6}" y="${pB}" text-anchor="end" fill="#64748b" font-size="9.5">−243°C</text>
          <text x="${pL}" y="${pB + 18}" fill="#94a3b8" font-size="10">Day 1</text>
          <text x="${(pL + pR) / 2}" y="${pB + 18}" text-anchor="middle" fill="#94a3b8" font-size="10">Day 15</text>
          <text x="${pR}" y="${pB + 18}" text-anchor="end" fill="#94a3b8" font-size="10">Day 30</text>`;

        scene3d?.update({ latDeg: s.latDeg, dayOffset: s.dayOffset, albedo: effAlb, tempK: cur.T, qSun: cur.qSun, thermalLag: s.thermalLag });
        if (badge3d) {
          badge3d.textContent = `${cur.C >= 0 ? '+' : ''}${Math.round(cur.C)} °C (${Math.round(cur.T)} K) · Albedo ${isPracAlb ? '?' : s.albedo.toFixed(2)}`;
        }

        ctx.setChallenges([
          { done: Math.abs(s.latDeg) <= 10 && cur.C >= 110, title: '1. Equatorial Noon', text: 'Find lunar noon near the equator (≤ 10°) where surface temp exceeds +110 °C.' },
          { done: s.thermalLag && s.dayOffset >= 15 && cur.T > 95, title: '2. Thermal Inertia Sunset Lag', text: 'Enable Regolith Thermal Inertia and check Day 16+ to see gradual cooling after sunset.' },
          { done: s.albedo >= 0.6 && noon.C < 60, title: '3. Recover T ∝ q^0.25 Scaling', text: 'Record ≥ 4 daytime q_abs vs T (K) trials and use Power Law (Log-Log) fit to verify exponent k ≈ 0.25.' },
        ]);
        ctx.setSnap([`${s.latDeg}°`, isPracAlb ? '?' : `${Math.round(cur.qSun)}`, `${(s.dayOffset + 1).toFixed(1)}`, `${Math.round(cur.C)}`, `${Math.round(cur.T)}`]);
        ctx.setEquation?.(isPracAlb
          ? `T = ((1 − A)·I₀·cos Z / (${s.emiss.toFixed(2)} × 5.67e-8))^0.25 = ${Math.round(cur.T)} K (solve for A)`
          : `T = ((${Math.round(cur.qSun)} + 0.15) / (${s.emiss.toFixed(2)} × 5.67e-8))^0.25 = ${Math.round(cur.T)} K (${s.thermalLag ? 'with C·dT/dt lag' : 'steady-state'})`);
        ctx.setPrediction?.({ label: 'Surface temperature', value: cur.C, unit: '°C' });
        ctx.setMetrics?.({ latDeg: s.latDeg, albedo: s.albedo, tempC: cur.C, tempK: cur.T, noonC: noon.C, thermalLag: s.thermalLag, dayOffset: s.dayOffset });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 3.5 * getLabSpeed()) % 29.5;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Play Cycle</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.dayOffset = Number(scrub.value); update(); });
      ctrl.querySelector('#l7Lat').addEventListener('input', (e) => { s.latDeg = Number(e.target.value); update(); });
      ctrl.querySelector('#l7Alb').addEventListener('input', (e) => { s.albedo = Number(e.target.value); update(); });
      ctrl.querySelector('#l7Em').addEventListener('input', (e) => { s.emiss = Number(e.target.value); update(); });
      ctrl.querySelector('#l7Lag').addEventListener('change', (e) => { s.thermalLag = e.target.checked; update(); });
      update();
    },
    exportRows: () => {
      const rows = [['Day', 'Temp (K)', 'Temp (C)', 'Absorbed Flux (W/m^2)']];
      const curve = buildThermalCurve(s.latDeg, s.albedo, s.emiss, s.thermalLag);
      for (let d = 0; d <= 29; d++) {
        const idx = clamp(Math.round((d / 29.53) * (curve.length - 1)), 0, curve.length - 1);
        const r = curve[idx];
        rows.push([d + 1, r.T.toFixed(1), r.C.toFixed(1), Math.round(r.qSun)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 8: Lunar Eclipses & Earth's Umbra
// =============================================================================
export function labEclipse() {
  const def = { distKm: 384400, offsetDeg: 0.0, u: 0.0, playing: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'eclipse',
    state: s,
    mission: ECLIPSE_MISSION,
    category: 'optics',
    level: 'High School',
    time: '10–15 min',
    kicker: 'Lab 8 · Shadows & Geometry',
    title: 'Lunar Eclipses & Earth’s Umbra',
    sub: 'Sweep the Moon through Earth’s shadow cone to see how umbra, penumbra, and orbital tilt create total and partial eclipses.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Earth’s Shadow Cone', body: 'Sunlight from the left casts two concentric shadow zones behind Earth: the pale Penumbra and the dark central Umbra.', why: 'During a total lunar eclipse, solar-powered landers on the Moon lose 100% of direct sunlight for up to 107 minutes—even during lunar noon!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Watch the Crossing', body: 'Press Play Crossing to move the Moon across Earth’s shadow and watch solar power plunge inside the umbra.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Eclipse Phase & Solar Power', body: 'See whether the Moon is in Totality (Blood Moon), Partial Eclipse, Penumbral, or Full Sun.', mood: 'think' },
      { target: '.lb-controls', title: 'Orbital Tilt & Distance', body: 'Adjust the Moon’s vertical offset from the ecliptic plane (Earth-Moon tilt is 5.145°) and Earth-Moon distance (apogee vs. perigee).', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Achieve totality, graze the umbra edge, and see how distance changes shadow width.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky8" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><radialGradient id="tEarth8" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="60%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky8)"/>${THUMB_STARS}<polygon points="64,34 240,14 240,106 64,86" fill="rgba(148,163,184,0.12)"/><polygon points="64,38 240,48 240,72 64,82" fill="rgba(2,6,23,0.78)"/><circle cx="64" cy="60" r="22" fill="url(#tEarth8)"/><circle cx="184" cy="60" r="8" fill="#b91c1c" stroke="#fca5a5" stroke-width="1"/></svg>`,
    formula: 'θ_umbra ≈ (R_⊕ / d) − (R_⊙ − R_⊕) / AU,   R_moon ≈ 0.26°',
    citations: [
      'Lunar eclipse shadow geometry — <a href="https://eclipse.gsfc.nasa.gov/lunar.html" target="_blank" rel="noopener">NASA GSFC Eclipse Predictions</a>.',
      'Moon orbital inclination 5.145° & semi-major axis 384,400 km — <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a>.',
    ],
    notebookCols: ['Distance (km)', 'Offset (°)', 'Phase', 'Irradiance (W/m²)'],
    defaultPlot: [1, 3],
    noiseCols: [3],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 280" data-svg role="img" aria-label="Moon crossing Earth umbra and penumbra shadow cones"></svg></div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Crossing</span></button>
          <input type="range" min="0" max="1000" step="5" value="${Math.round(s.u * 1000)}" data-scrub aria-label="Crossing progress">
          <span data-ph-lbl>Approach</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="ph"><small>Eclipse phase</small><b data-v="ph"></b></div>
          <div class="lb-stat"><small>Umbra radius</small><b data-v="umb"></b></div>
          <div class="lb-stat" data-st="irr"><small>Solar irradiance</small><b data-v="irr"></b></div>
          <div class="lb-stat"><small>Moon angular size</small><b data-v="msz"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="offset">
          <div class="lb-field-top"><label for="l8Off">Ecliptic tilt offset (°)</label><output data-o="off"></output></div>
          <input id="l8Off" type="range" min="-2.0" max="2.0" step="0.05" value="${s.offsetDeg}">
        </div>
        <div class="lb-field" data-ctl="dist">
          <div class="lb-field-top"><label for="l8Dist">Earth–Moon distance (km)</label><output data-o="dist"></output></div>
          <input id="l8Dist" type="range" min="356400" max="406700" step="1000" value="${s.distKm}">
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createEclipse3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const isPracDist = !!ctx.practicalSpec;
        const effDist = isPracDist ? ctx.practicalSpec.value : s.distKm;
        const rEarthKm = 6371, rMoonKm = 1737.4;
        const rUmbraKm = rEarthKm - (effDist * (696340 - rEarthKm)) / 149597870;
        const rPenumKm = rEarthKm + (effDist * (696340 + rEarthKm)) / 149597870;
        const umbraDeg = (rUmbraKm / effDist) * (180 / Math.PI);
        const penumDeg = (rPenumKm / effDist) * (180 / Math.PI);
        const moonDeg = (rMoonKm / effDist) * (180 / Math.PI);

        // Crossing sweeps xDeg from -2.2 to +2.2 across shadow axis
        const xDeg = -2.2 + s.u * 4.4;
        const sepDeg = Math.hypot(xDeg, s.offsetDeg);
        let phase = 'Full Sun', irr = SOLAR_CONSTANT_W_M2;
        if (sepDeg + moonDeg <= umbraDeg) { phase = 'Total (Blood Moon)'; irr = 0; }
        else if (sepDeg - moonDeg < umbraDeg) {
          phase = 'Partial Umbral';
          const frac = clamp((sepDeg - (umbraDeg - moonDeg)) / (2 * moonDeg), 0, 1);
          irr = Math.round(SOLAR_CONSTANT_W_M2 * frac * 0.6);
        } else if (sepDeg - moonDeg < penumDeg) {
          phase = 'Penumbral';
          const frac = clamp((sepDeg - umbraDeg) / (penumDeg - umbraDeg), 0.25, 0.98);
          irr = Math.round(SOLAR_CONSTANT_W_M2 * frac);
        }

        ctrl.querySelector('[data-o="off"]').textContent = `${s.offsetDeg >= 0 ? '+' : ''}${s.offsetDeg.toFixed(2)}°`;
        ctrl.querySelector('[data-o="dist"]').textContent = isPracDist ? '? (Practical)' : `${s.distKm.toLocaleString('en-GB')} km`;
        const distSlider = ctrl.querySelector('#l8Dist');
        if (distSlider) distSlider.disabled = isPracDist;
        stage.querySelector('[data-ph-lbl]').textContent = `${xDeg >= 0 ? '+' : ''}${xDeg.toFixed(2)}°`;
        scrub.value = Math.round(s.u * 1000);

        stage.querySelector('[data-v="ph"]').textContent = phase;
        stage.querySelector('[data-v="umb"]').textContent = `${umbraDeg.toFixed(2)}°`;
        stage.querySelector('[data-v="irr"]').textContent = `${Math.round(irr)} W/m²`;
        stage.querySelector('[data-v="msz"]').textContent = `${(moonDeg * 2).toFixed(2)}°`;
        stage.querySelector('[data-st="ph"]').className = `lb-stat ${phase.startsWith('Total') ? 'is-bad' : phase === 'Full Sun' ? 'is-ok' : 'is-warn'}`;
        stage.querySelector('[data-st="irr"]').className = `lb-stat ${irr === 0 ? 'is-bad' : irr < 1200 ? 'is-warn' : 'is-ok'}`;

        // Cross-section view looking down Earth's shadow axis (center = 350, 145)
        const cx = 350, cy = 145, scale = 56;
        const mx = cx + xDeg * scale, my = cy - s.offsetDeg * scale;
        const mR = moonDeg * scale, uR = umbraDeg * scale, pR = penumDeg * scale;
        const moonFill = phase.startsWith('Total') ? '#b91c1c' : phase === 'Partial Umbral' ? '#ea580c' : '#e2e8f0';

        scene3d?.update({ distKm: effDist, offsetDeg: s.offsetDeg, xDeg, umbraDeg, penumDeg, moonDeg, phase });
        if (badge3d) {
          badge3d.textContent = `${phase} · ${Math.round(irr)} W/m² · Umbra ${umbraDeg.toFixed(2)}°`;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <radialGradient id="lbUmb8"><stop offset="0%" stop-color="#450a0a" stop-opacity="0.92"/><stop offset="85%" stop-color="#020617" stop-opacity="0.95"/><stop offset="100%" stop-color="#020617" stop-opacity="0.6"/></radialGradient>
          </defs>
          <rect width="700" height="280" fill="#070a12"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600">Cross-section of Earth’s shadow at ${isPracDist ? '? km' : `${effDist.toLocaleString('en-GB')} km`}</text>
          <circle cx="${cx}" cy="${cy}" r="${pR.toFixed(1)}" fill="rgba(148,163,184,0.14)" stroke="rgba(148,163,184,0.3)" stroke-dasharray="4 4"/>
          <circle cx="${cx}" cy="${cy}" r="${uR.toFixed(1)}" fill="url(#lbUmb8)" stroke="rgba(248,113,113,0.4)" stroke-width="1.2"/>
          <line x1="120" y1="${my.toFixed(1)}" x2="580" y2="${my.toFixed(1)}" stroke="rgba(56,189,248,0.28)" stroke-dasharray="4 4"/>
          <circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${mR.toFixed(1)}" fill="${moonFill}" stroke="#f8fafc" stroke-width="1.2"/>
          <text x="${cx}" y="${(cy + uR + 14).toFixed(1)}" text-anchor="middle" fill="#94a3b8" font-size="10">Umbra</text>
          <text x="${cx}" y="${(cy + pR + 14).toFixed(1)}" text-anchor="middle" fill="#64748b" font-size="10">Penumbra</text>`;
        }

        const totSpanDeg = Math.abs(s.offsetDeg) < (umbraDeg - moonDeg)
          ? 2 * Math.sqrt(Math.max(0, (umbraDeg - moonDeg) ** 2 - s.offsetDeg ** 2))
          : 0;
        const totHr = totSpanDeg / 0.549;

        ctx.setChallenges([
          { done: phase.startsWith('Total') && effDist <= 365000, title: '1. Perigee Total Eclipse', text: 'At perigee (≤ 365,000 km), pass the Moon inside Earth’s umbra and record totality duration.' },
          { done: phase.startsWith('Total') && effDist >= 400000, title: '2. Compare Apogee Umbra Width', text: 'Move to apogee (≥ 400,000 km) and measure how distance shrinks Earth’s angular umbra θ_umbra.' },
          { done: Math.abs(s.offsetDeg) >= 1.5 && phase === 'Full Sun', title: '3. Why Eclipses Are Rare', text: 'Tilt the orbit ≥ 1.5° off the ecliptic to see why most Full Moons miss Earth’s shadow.' },
        ]);
        ctx.setSnap([isPracDist ? '?' : `${effDist}`, `${s.offsetDeg.toFixed(2)}°`, phase, `${Math.round(irr)}`]);
        ctx.setEquation?.(`θ_umbra = ${umbraDeg.toFixed(2)}° | Totality ≈ ${totHr.toFixed(2)} h | Sep = ${sepDeg.toFixed(2)}° → ${Math.round(irr)} W/m²`);
        ctx.setPrediction?.({ label: 'Solar irradiance', value: irr, unit: 'W/m²' });
        ctx.setMetrics?.({ phase, irr, umbraDeg, distKm: effDist, offsetDeg: s.offsetDeg });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + dt * 0.22 * getLabSpeed());
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Play Crossing</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.u = Number(scrub.value) / 1000; update(); });
      ctrl.querySelector('#l8Off').addEventListener('input', (e) => { s.offsetDeg = Number(e.target.value); update(); });
      ctrl.querySelector('#l8Dist').addEventListener('input', (e) => { s.distKm = Number(e.target.value); update(); });
      update();
    },
    exportRows: () => {
      const rEarthKm = 6371, rMoonKm = 1737.4;
      const rUmbraKm = rEarthKm - (s.distKm * (696340 - rEarthKm)) / 149597870;
      const rPenumKm = rEarthKm + (s.distKm * (696340 + rEarthKm)) / 149597870;
      const umbraDeg = (rUmbraKm / s.distKm) * (180 / Math.PI);
      const penumDeg = (rPenumKm / s.distKm) * (180 / Math.PI);
      const moonDeg = (rMoonKm / s.distKm) * (180 / Math.PI);
      const rows = [['Crossing (deg)', 'Separation (deg)', 'Phase', 'Irradiance (W/m^2)']];
      for (let i = 0; i <= 20; i++) {
        const xDeg = -2.2 + (i / 20) * 4.4;
        const sepDeg = Math.hypot(xDeg, s.offsetDeg);
        let phase = 'Full Sun', irr = SOLAR_CONSTANT_W_M2;
        if (sepDeg + moonDeg <= umbraDeg) { phase = 'Total (Blood Moon)'; irr = 0; }
        else if (sepDeg - moonDeg < umbraDeg) {
          phase = 'Partial Umbral';
          const frac = clamp((sepDeg - (umbraDeg - moonDeg)) / (2 * moonDeg), 0, 1);
          irr = Math.round(SOLAR_CONSTANT_W_M2 * frac * 0.6);
        } else if (sepDeg - moonDeg < penumDeg) {
          phase = 'Penumbral';
          const frac = clamp((sepDeg - umbraDeg) / (penumDeg - umbraDeg), 0.25, 0.98);
          irr = Math.round(SOLAR_CONSTANT_W_M2 * frac);
        }
        rows.push([xDeg.toFixed(2), sepDeg.toFixed(2), phase, Math.round(irr)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 9: Rover Mobility & Crater Slopes
// =============================================================================
export function labRover() {
  const SOILS = {
    compact: { label: 'Compact Highland', mu: 0.48, crr: 0.04 },
    mare: { label: 'Soft Mare Dust', mu: 0.32, crr: 0.08 },
    rim: { label: 'Fluffy Crater Rim', mu: 0.22, crr: 0.12 },
  };
  const def = {
    soil: 'compact',
    massKg: 600,
    slopeDeg: 14,
    speedMs: 2.5,
    motorW: 500,
    showFbd: true,
    u: 0,
    playing: false,
    runPhase: 'ready',
    prevRun: null,
    lastRun: null,
    lastChanged: null,
    triedMassOnSlip: false,
  };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'rover',
    state: s,
    mission: ROVER_MISSION,
    category: 'surface',
    level: 'High School',
    time: '10–15 min',
    kicker: 'Lab 9 · Mechanics & Traction',
    title: 'Rover Mobility & Crater Slopes',
    sub: 'Configure your rover, hit Drive Slope, and see why wheels slip or motors stall on crater walls.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Slope Climb & Force Diagram', body: 'Watch the rover attempt the 100 m climb with live force vectors: wheel traction (green) vs. downhill gravity + rolling drag (orange). A dashed ghost shows your previous attempt.', why: 'If uphill push beats soil traction (μ·F_N), wheels spin and slide back. If power P = F·v exceeds your motor Watt cap, the motor stalls partway up!', mood: 'happy' },
      { target: '[data-bars]', title: 'Grip & Motor Limits', body: 'See in real time which limit is about to break before or during your climb.', mood: 'think' },
      { target: '.lb-playbar', title: 'Test Your Setup', body: 'Adjust sliders, then press Drive Slope to test whether the rover reaches the 100 m summit or breaks down on the hill.', mood: 'curious' },
      { target: '.lb-controls', title: 'Terrain, Slope, Speed & Mass', body: 'Try adding mass when wheels slip, or lowering speed when the motor stalls, and watch what actually fixes the physics.', mood: 'happy' },
      { target: '.lb-mission', title: '3 Discovery Challenges', body: 'Work through the 3 challenges — watch the live diagnostic box explain what just happened after every run!', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tReg9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky9)"/>${THUMB_STARS}<path d="M0 105 L240 52 L240 120 L0 120 Z" fill="url(#tReg9)" stroke="#94a3b8" stroke-width="1.2"/><g transform="translate(115,69) rotate(-12.5)"><line x1="0" y1="-12" x2="34" y2="-12" stroke="#4ade80" stroke-width="2"/><line x1="0" y1="-12" x2="-26" y2="-12" stroke="#ff6961" stroke-width="2"/><rect x="-18" y="-12" width="36" height="10" rx="3" fill="#eab308"/><circle cx="-12" cy="2" r="5.5" fill="#475569" stroke="#cbd5e1" stroke-width="1.5"/><circle cx="12" cy="2" r="5.5" fill="#475569" stroke="#cbd5e1" stroke-width="1.5"/></g></svg>`,
    formula: 'F_req = m·g·(sin α + C_rr·cos α) ≤ μ·m·g·cos α,   P_req = F_req·v / η + 65 W ≤ P_motor',
    citations: [
      'Apollo LRV mass, motor power (~745 W total), & ~20° slope limit — <a href="https://www.nasa.gov/history/alsj/lrvhand.html" target="_blank" rel="noopener">NASA Apollo Lunar Roving Vehicle Handbook</a>.',
      'Lunar regolith friction & rolling resistance — Bekker / NASA SP-289.',
    ],
    notebookCols: ['Regolith', 'Slope (°)', 'Speed (m/s)', 'Mass (kg)', 'Power (W)', 'Status'],
    defaultPlot: [1, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    onChallengeSwitch: () => {
      cancelAnimationFrame(raf);
      s.playing = false;
      s.u = 0;
      s.runPhase = 'ready';
      s.prevRun = null;
      s.lastRun = null;
      s.lastChanged = null;
      s.triedMassOnSlip = false;
    },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 280" data-svg role="img" aria-label="Lunar rover slope climb and free body diagram"></svg></div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Drive Slope</span></button>
          <input type="range" min="0" max="1000" step="5" value="${Math.round(s.u * 1000)}" data-scrub aria-label="Climb distance">
          <span data-d-lbl>0 m / 100 m</span>
        </div>
        <div class="lb-subchart" data-bars></div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="stat"><small>Climb status</small><b data-v="stat"></b></div>
          <div class="lb-stat" data-st="pwr"><small>Motor power</small><b data-v="pwr"></b></div>
          <div class="lb-stat"><small>5 kWh range</small><b data-v="rng"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="soil">
          <div class="lb-field-top"><span>Regolith surface (μ, C_rr)</span></div>
          <div class="lb-seg" data-seg="soil">
            ${Object.entries(SOILS).map(([k, v]) => `<button type="button" data-val="${k}" class="${s.soil === k ? 'is-on' : ''}">${v.label.split(' ')[1]} (μ=${v.mu})</button>`).join('')}
          </div>
        </div>
        <div class="lb-field" data-ctl="slope">
          <div class="lb-field-top"><label for="l9Slp">Crater slope α (°)</label><output data-o="slp"></output></div>
          <input id="l9Slp" type="range" min="0" max="26" step="1" value="${s.slopeDeg}">
        </div>
        <div class="lb-field" data-ctl="speed">
          <div class="lb-field-top"><label for="l9Spd">Drive speed v (m/s)</label><output data-o="spd"></output></div>
          <input id="l9Spd" type="range" min="0.25" max="3.5" step="0.25" value="${s.speedMs}">
        </div>
        <div class="lb-field" data-ctl="mass">
          <div class="lb-field-top"><label for="l9Mass">Rover mass m (kg)</label><output data-o="mass"></output></div>
          <input id="l9Mass" type="range" min="100" max="1000" step="20" value="${s.massKg}">
        </div>
        <div class="lb-field" data-ctl="motor">
          <div class="lb-field-top"><label for="l9Mot">Motor power limit (W)</label><output data-o="mot"></output></div>
          <input id="l9Mot" type="range" min="200" max="1200" step="50" value="${s.motorW}">
        </div>
        <label class="lb-toggle" data-ctl="fbd"><input type="checkbox" id="l9Fbd" ${s.showFbd ? 'checked' : ''}> Show Force Arrows (FBD)</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createRover3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const physics = () => {
        const soil = SOILS[s.soil] || SOILS.compact;
        const gM = 1.622, eta = 0.78, pBase = 65;
        const rad = (s.slopeDeg * Math.PI) / 180;
        const fn = s.massKg * gM * Math.cos(rad);
        const fGrav = s.massKg * gM * Math.sin(rad);
        const fRoll = soil.crr * fn;
        const fReq = fGrav + fRoll;
        const fMax = soil.mu * fn;
        const pReq = (fReq * s.speedMs) / eta + pBase;
        const slipping = fReq > fMax;
        const stalled = !slipping && pReq > s.motorW;
        const blocked = slipping || stalled;
        const rangeKm = blocked ? 0 : ((5000 / pReq) * 3600 * s.speedMs) / 1000;
        return { soil, rad, fn, fReq, fMax, pReq, slipping, stalled, blocked, rangeKm };
      };

      const commitPrevRunIfTweaked = () => {
        if (s.lastRun) {
          s.prevRun = { ...s.lastRun };
          s.lastRun = null;
        }
        s.u = 0;
        s.runPhase = 'ready';
      };

      const update = () => {
        const p = physics();
        const { soil, rad, fn, fReq, fMax, pReq, slipping, stalled, blocked, rangeKm } = p;
        const failCap = slipping ? 0.22 : stalled ? 0.36 : 1;
        // During slip, rover spins up to ~0.26 then slides back to 0.18
        let effU = s.u;
        if (slipping && s.runPhase === 'driving') {
          effU = s.u < 0.28 ? s.u : Math.max(0.18, 0.28 - (s.u - 0.28) * 1.4);
        } else if (blocked) {
          effU = Math.min(s.u, failCap);
        }
        const distM = Math.round(effU * 100);
        const status = s.runPhase === 'passed'
          ? 'Summit Reached!'
          : s.runPhase === 'slipped'
            ? 'Wheel Slip!'
            : s.runPhase === 'stalled'
              ? 'Motor Stalled!'
              : s.runPhase === 'driving'
                ? 'Climbing…'
                : blocked
                  ? (slipping ? 'Will Slip' : 'Will Stall')
                  : 'Ready to Drive';

        ctrl.querySelector('[data-o="slp"]').textContent = `${s.slopeDeg}°`;
        ctrl.querySelector('[data-o="spd"]').textContent = `${s.speedMs.toFixed(2)} m/s`;
        ctrl.querySelector('[data-o="mass"]').textContent = `${s.massKg} kg`;
        ctrl.querySelector('[data-o="mot"]').textContent = `${s.motorW} W`;
        stage.querySelector('[data-d-lbl]').textContent = `${distM} m / 100 m`;
        scrub.value = Math.round(s.u * 1000);

        stage.querySelector('[data-v="stat"]').textContent = status;
        stage.querySelector('[data-v="pwr"]').textContent = `${Math.round(pReq)} / ${s.motorW} W`;
        stage.querySelector('[data-v="rng"]').textContent = blocked ? '0 km (stuck)' : `${rangeKm.toFixed(1)} km`;
        stage.querySelector('[data-st="stat"]').className = `lb-stat ${s.runPhase === 'passed' ? 'is-ok' : (s.runPhase === 'slipped' || s.runPhase === 'stalled' || blocked) ? 'is-bad' : 'is-warn'}`;
        stage.querySelector('[data-st="pwr"]').className = `lb-stat ${stalled ? 'is-bad' : pReq > s.motorW * 0.8 ? 'is-warn' : 'is-ok'}`;

        const tracPct = clamp((fReq / Math.max(1, fMax)) * 100, 0, 100);
        const pwrPct = clamp((pReq / Math.max(1, s.motorW)) * 100, 0, 100);
        stage.querySelector('[data-bars]').innerHTML = `
          <h4>Grip vs. Motor Load (${soil.label}: μ=${soil.mu}, C_rr=${soil.crr})</h4>
          <div class="lb-stack-leg" style="margin-top:0;margin-bottom:6px">
            <span>Tire grip used: <b>${Math.round(fReq)} / ${Math.round(fMax)} N (${Math.round((fReq / Math.max(1, fMax)) * 100)}%)</b></span>
            <span>Motor power: <b>${Math.round(pReq)} / ${s.motorW} W (${Math.round((pReq / Math.max(1, s.motorW)) * 100)}%)</b></span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="lb-stack"><span style="width:${tracPct.toFixed(0)}%;background:${slipping ? '#ff453a' : tracPct > 80 ? '#f59e0b' : '#30d158'}">Grip</span></div>
            <div class="lb-stack"><span style="width:${pwrPct.toFixed(0)}%;background:${stalled ? '#ff453a' : pwrPct > 80 ? '#f59e0b' : '#38bdf8'}">Motor</span></div>
          </div>`;

        const W = 700, H = 280, x0 = 60, y0 = 238, run = 580;
        const rise = Math.tan(rad) * run * 0.42;
        const posAt = (frac) => {
          const rx = x0 + 34 + frac * (run - 84);
          const ry = y0 - ((rx - x0) / run) * rise;
          return { rx, ry };
        };
        const { rx, ry } = posAt(effU);
        const angSvg = (-Math.atan2(rise, run) * 180) / Math.PI;
        const fScale = 52 / Math.max(1, fn);
        const vecBack = Math.min(72, fReq * fScale);
        const vecUp = Math.min(72, Math.min(fReq, fMax) * fScale);
        const vecNorm = Math.min(58, fn * fScale);
        const isSpin = (s.runPhase === 'slipped' || (s.runPhase === 'driving' && slipping));
        const dust = isSpin
          ? `<circle cx="-20" cy="-2" r="3.2" fill="#94a3b8" opacity="0.7"/><circle cx="-29" cy="-6" r="2.5" fill="#94a3b8" opacity="0.5"/><circle cx="-36" cy="-3" r="1.8" fill="#cbd5e1" opacity="0.4"/>`
          : '';
        const stallSparks = s.runPhase === 'stalled'
          ? `<circle cx="0" cy="-16" r="9" fill="none" stroke="#ff6961" stroke-width="1.6" stroke-dasharray="3 3"/><text x="0" y="-36" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700">OVERLOAD</text>`
          : '';

        let ghostSvg = '';
        if (s.prevRun) {
          const gp = posAt(s.prevRun.u);
          ghostSvg = `
            <g transform="translate(${gp.rx.toFixed(1)}, ${gp.ry.toFixed(1)}) rotate(${angSvg.toFixed(2)})" opacity="0.45">
              <rect x="-24" y="-22" width="48" height="12" rx="4" fill="none" stroke="#fbbf24" stroke-width="1.5" stroke-dasharray="4 3"/>
              <circle cx="-15" cy="-7" r="7" fill="none" stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="3 3"/>
              <circle cx="15" cy="-7" r="7" fill="none" stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="3 3"/>
            </g>
            <line x1="${gp.rx.toFixed(1)}" y1="${gp.ry.toFixed(1)}" x2="${gp.rx.toFixed(1)}" y2="${(gp.ry - 48).toFixed(1)}" stroke="#fbbf24" stroke-width="1.3" stroke-dasharray="3 3" opacity="0.7"/>
            <text x="${gp.rx.toFixed(1)}" y="${(gp.ry - 52).toFixed(1)}" text-anchor="middle" fill="#fbbf24" font-size="9.5" font-weight="600">Prev: ${s.prevRun.label}</text>`;
        }

        const summitX = x0 + run - 26, summitY = y0 - rise;
        const headTone = s.runPhase === 'passed' ? '#4ade80' : (s.runPhase === 'slipped' || s.runPhase === 'stalled') ? '#fca5a5' : '#cbd5e1';
        const headMsg = s.runPhase === 'passed'
          ? `SUMMIT REACHED · ${Math.round(pReq)} W · ${rangeKm.toFixed(1)} km range`
          : s.runPhase === 'slipped'
            ? `WHEEL SLIP AT ${distM} m · F_req (${Math.round(fReq)} N) > Grip (${Math.round(fMax)} N)`
            : s.runPhase === 'stalled'
              ? `MOTOR STALLED AT ${distM} m · ${Math.round(pReq)} W > ${s.motorW} W cap`
              : `${soil.label} · ${s.slopeDeg}° slope · Click Drive Slope to test`;

        scene3d?.update({
          slopeDeg: s.slopeDeg,
          u: effU,
          slip: slipping,
          stall: stalled,
          soil: s.soil,
          showFbd: s.showFbd,
          prevRun: s.prevRun,
          runPhase: s.runPhase,
        });
        if (badge3d) {
          badge3d.textContent = headMsg;
          badge3d.style.color = headTone;
          badge3d.style.borderColor = headTone;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <linearGradient id="lbSky9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbReg9" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2a3347"/><stop offset="100%" stop-color="#111726"/></linearGradient>
          </defs>
          <rect width="${W}" height="${H}" fill="url(#lbSky9)"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="${headTone}" font-size="11.5" font-weight="650">${headMsg}</text>
          <path d="M0 ${y0} L${x0} ${y0} L${x0 + run} ${summitY.toFixed(1)} L${W} ${summitY.toFixed(1)} L${W} ${H} L0 ${H} Z" fill="url(#lbReg9)" stroke="#94a3b8" stroke-width="1.5"/>
          <line x1="${summitX}" y1="${summitY.toFixed(1)}" x2="${summitX}" y2="${(summitY - 32).toFixed(1)}" stroke="#30d158" stroke-width="2"/>
          <polygon points="${summitX},${(summitY - 32).toFixed(1)} ${summitX + 18},${(summitY - 26).toFixed(1)} ${summitX},${(summitY - 20).toFixed(1)}" fill="#30d158"/>
          <text x="${summitX - 4}" y="${(summitY - 36).toFixed(1)}" text-anchor="end" fill="#86efac" font-size="9.5" font-weight="700">100 m Summit</text>
          ${ghostSvg}
          <g transform="translate(${rx.toFixed(1)}, ${ry.toFixed(1)}) rotate(${angSvg.toFixed(2)})">
            <rect x="-24" y="-22" width="48" height="12" rx="4" fill="#eab308" stroke="#fef3c7" stroke-width="0.8"/>
            <line x1="8" y1="-22" x2="12" y2="-34" stroke="#cbd5e1" stroke-width="2"/>
            <circle cx="12" cy="-35" r="3" fill="#38bdf8"/>
            <circle cx="-15" cy="-7" r="7" fill="#334155" stroke="${isSpin ? '#ff6961' : '#cbd5e1'}" stroke-width="2"/>
            <circle cx="15" cy="-7" r="7" fill="#334155" stroke="${isSpin ? '#ff6961' : '#cbd5e1'}" stroke-width="2"/>
            ${dust}
            ${stallSparks}
            ${s.showFbd ? `
              <line x1="0" y1="-16" x2="0" y2="${(-16 - vecNorm).toFixed(1)}" stroke="#38bdf8" stroke-width="2.2"/>
              <text x="5" y="${(-18 - vecNorm).toFixed(1)}" fill="#38bdf8" font-size="9.5" font-weight="700">F_N</text>
              <line x1="0" y1="-16" x2="${vecUp.toFixed(1)}" y2="-16" stroke="${slipping ? '#ff6961' : '#4ade80'}" stroke-width="2.5"/>
              <text x="${(vecUp + 5).toFixed(1)}" y="-13" fill="${slipping ? '#ff6961' : '#4ade80'}" font-size="9.5" font-weight="700">F_trac</text>
              <line x1="0" y1="-16" x2="${(-vecBack).toFixed(1)}" y2="-16" stroke="#f97316" stroke-width="2.2"/>
              <text x="${(-vecBack - 4).toFixed(1)}" y="-22" text-anchor="end" fill="#fb923c" font-size="9.5" font-weight="700">mg·sinα + roll</text>
            ` : ''}
          </g>`;
        }

        ctx.setSnap?.([soil.label, `${s.slopeDeg}`, s.speedMs.toFixed(2), `${s.massKg}`, `${Math.round(pReq)}`, status]);
        ctx.setEquation?.(`F_req = ${Math.round(fReq)} N (max grip ${Math.round(fMax)} N) | P_req = ${Math.round(pReq)} W (cap ${s.motorW} W)`);
        ctx.setMetrics?.({
          soil: s.soil,
          slopeDeg: s.slopeDeg,
          speedMs: s.speedMs,
          massKg: s.massKg,
          motorW: s.motorW,
          blocked,
          slipping,
          stalled,
          status,
          fReq,
          fMax,
          pReq,
          rangeKm,
          runPhase: s.runPhase,
          distM,
          lastChanged: s.lastChanged,
          triedMassOnSlip: s.triedMassOnSlip,
        });
      };

      const finishRun = () => {
        s.playing = false;
        cancelAnimationFrame(raf);
        const p = physics();
        if (p.slipping) {
          s.u = 0.18;
          s.runPhase = 'slipped';
          s.lastRun = { u: 0.18, distM: 18, status: 'Wheel Slip!', label: `Slipped (${s.slopeDeg}°)` };
        } else if (p.stalled) {
          s.u = 0.36;
          s.runPhase = 'stalled';
          s.lastRun = { u: 0.36, distM: 36, status: 'Motor Stalled!', label: `Stalled (${Math.round(p.pReq)} W)` };
        } else {
          s.u = 1;
          s.runPhase = 'passed';
          s.lastRun = { u: 1, distM: 100, status: 'Summit Reached!', label: `Summit (${s.speedMs.toFixed(2)} m/s)` };
        }
        playBtn.innerHTML = `${icon('play', 14)} <span>Drive Slope</span>`;
        update();
        ctx.autoLogTrial?.();
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        const p = physics();
        const target = p.slipping ? 0.35 : p.stalled ? 0.36 : 1.0;
        const rate = (p.stalled ? 0.42 : 0.72) * getLabSpeed();
        s.u = Math.min(target, s.u + dt * rate);
        if (s.u >= target) {
          finishRun();
          return;
        }
        update();
        raf = requestAnimationFrame(step);
      };

      const stopPlay = () => {
        s.playing = false;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('play', 14)} <span>Drive Slope</span>`;
      };

      playBtn.addEventListener('click', () => {
        if (s.playing) { stopPlay(); return; }
        if (s.lastRun) { s.prevRun = { ...s.lastRun }; s.lastRun = null; }
        s.u = 0;
        s.runPhase = 'driving';
        if (document.documentElement.hasAttribute('data-efficient')) {
          finishRun();
          return;
        }
        s.playing = true;
        last = 0;
        cancelAnimationFrame(raf);
        playBtn.innerHTML = `${icon('pause', 14)} <span>Driving…</span>`;
        raf = requestAnimationFrame(step);
      });

      scrub.addEventListener('input', () => {
        stopPlay();
        s.u = Number(scrub.value) / 1000;
        const p = physics();
        const failCap = p.slipping ? 0.22 : p.stalled ? 0.36 : 1;
        if ((!p.blocked && s.u >= 0.99) || (p.blocked && s.u >= failCap)) finishRun();
        else { s.runPhase = 'ready'; update(); }
      });

      const onControl = (field, fn) => {
        stopPlay();
        commitPrevRunIfTweaked();
        fn();
        s.lastChanged = field;
        update();
      };

      ctrl.querySelector('#l9Slp').addEventListener('input', (e) => onControl('slope', () => { s.slopeDeg = Number(e.target.value); }));
      ctrl.querySelector('#l9Spd').addEventListener('input', (e) => onControl('speed', () => { s.speedMs = Number(e.target.value); }));
      ctrl.querySelector('#l9Mass').addEventListener('input', (e) => onControl('mass', () => {
        const next = Number(e.target.value);
        const p = physics();
        if (p.slipping && next > s.massKg) s.triedMassOnSlip = true;
        s.massKg = next;
      }));
      ctrl.querySelector('#l9Mot').addEventListener('input', (e) => onControl('motor', () => { s.motorW = Number(e.target.value); }));
      ctrl.querySelector('#l9Fbd').addEventListener('change', (e) => { s.showFbd = e.target.checked; update(); });
      ctrl.querySelectorAll('[data-seg="soil"] button').forEach((b) => b.addEventListener('click', () => onControl('soil', () => {
        s.soil = b.dataset.val;
        s.triedMassOnSlip = false;
        ctrl.querySelectorAll('[data-seg="soil"] button').forEach((x) => x.classList.toggle('is-on', x === b));
      })));
      update();
    },
    exportRows: () => {
      const soil = SOILS[s.soil] || SOILS.compact;
      const rows = [['Slope (deg)', 'F_req (N)', 'F_max (N)', 'Power (W)', 'Status']];
      for (let a = 0; a <= 26; a += 2) {
        const rad = (a * Math.PI) / 180;
        const fn = s.massKg * 1.622 * Math.cos(rad);
        const fReq = s.massKg * 1.622 * (soil.crr * Math.cos(rad) + Math.sin(rad));
        const fMax = soil.mu * fn;
        const p = (fReq * s.speedMs) / 0.78 + 65;
        rows.push([a, Math.round(fReq), Math.round(fMax), Math.round(p), fReq > fMax ? 'Slip' : p > s.motorW ? 'Stall' : 'OK']);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 10: Impact Crater Scaling & Kinetic Energy
// =============================================================================
export function labCrater() {
  const def = { diamM: 80, velKms: 20, densityKgM3: 3000, u: 0.25, playing: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'crater',
    state: s,
    mission: CRATER_MISSION,
    category: 'optics',
    level: 'Intro College',
    time: '15 min',
    kicker: 'Lab 10 · Planetary Geology',
    title: 'Impact Crater Scaling & Energy',
    sub: 'Simulate hypervelocity asteroid impacts and see how kinetic energy (½mv²) carves simple vs. central-peak craters.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Hypervelocity Impact Cross-Section', body: 'Watch the incoming meteoroid strike the lunar crust, excavate a transient cavity, and form either a bowl-shaped simple crater or a central-peak complex crater.', why: 'Above ~15 km diameter on the Moon, gravity causes the crater walls to slump inward and the floor rebounds into a central peak—just like Tycho!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Animate the Impact', body: 'Press Play Impact to watch the approach, flash, ejecta curtain, and final crater profile.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Energy, TNT & Crater Size', body: 'Because E = ½mv², doubling impact velocity quadruples kinetic energy!', mood: 'think' },
      { target: '.lb-controls', title: 'Size, Speed & Composition', body: 'Compare porous ice/comet impactors (1,000 kg/m³) against stony (3,000 kg/m³) and iron asteroids (7,800 kg/m³).', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Form a central-peak complex crater (>15 km), test an iron asteroid, and compare speed vs. mass.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><linearGradient id="tReg10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky10)"/>${THUMB_STARS}<path d="M0 78 L58 78 L72 68 Q 120 104 168 68 L182 78 L240 78 L240 120 L0 120 Z" fill="url(#tReg10)" stroke="#94a3b8" stroke-width="1.5"/><line x1="158" y1="18" x2="120" y2="66" stroke="#fbbf24" stroke-width="2" stroke-dasharray="3 3"/><circle cx="120" cy="66" r="10" fill="#f97316" opacity="0.5"/><circle cx="158" cy="18" r="5" fill="#cbd5e1"/></svg>`,
    formula: 'E_k = ½ · (ρ · 4/3 π r³) · v²,   D_crater ≈ 1.16 · (ρ_i/ρ_t)^(1/3) · D_i^0.78 · v^0.44 · g^(−0.22)',
    citations: [
      'Pi-group crater scaling — Melosh (1989), <i>Impact Cratering</i>; Holsapple (1993), <i>Annual Review of Earth &amp; Planetary Sciences</i>.',
      'Simple-to-complex lunar crater transition (~15 km) — <a href="https://lroc.sasu.asu.edu/" target="_blank" rel="noopener">NASA LRO Camera (LROC)</a>.',
    ],
    notebookCols: ['Impactor (m)', 'Speed (km/s)', 'Energy (Mt)', 'Crater (km)', 'Type'],
    defaultPlot: [1, 3],
    noiseCols: [2, 3],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 280" data-svg role="img" aria-label="Impact crater cross-section and ejecta"></svg></div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Play Impact</span></button>
          <input type="range" min="0" max="1000" step="5" value="${Math.round(s.u * 1000)}" data-scrub aria-label="Impact timeline">
          <span data-ph-lbl>Approach</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat"><small>Kinetic energy</small><b data-v="mt"></b></div>
          <div class="lb-stat" data-st="diam"><small>Crater diameter</small><b data-v="dc"></b></div>
          <div class="lb-stat"><small>Crater depth</small><b data-v="dp"></b></div>
          <div class="lb-stat"><small>Morphology</small><b data-v="morph"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="diam">
          <div class="lb-field-top"><label for="l10D">Impactor diameter (m)</label><output data-o="d"></output></div>
          <input id="l10D" type="range" min="10" max="2000" step="10" value="${s.diamM}">
        </div>
        <div class="lb-field" data-ctl="vel">
          <div class="lb-field-top"><label for="l10V">Impact speed (km/s)</label><output data-o="v"></output></div>
          <input id="l10V" type="range" min="10" max="72" step="1" value="${s.velKms}">
        </div>
        <div class="lb-field" data-ctl="rho">
          <div class="lb-field-top"><span>Impactor density</span></div>
          <div class="lb-seg" data-seg="rho">
            ${[[1000, 'Ice (1.0)'], [3000, 'Rock (3.0)'], [7800, 'Iron (7.8)']].map(([r, lbl]) => `<button type="button" data-val="${r}" class="${s.densityKgM3 === r ? 'is-on' : ''}">${lbl}</button>`).join('')}
          </div>
        </div>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createCrater3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const isPracRho = !!ctx.practicalSpec;
        const effRho = isPracRho ? ctx.practicalSpec.value : s.densityKgM3;
        const rM = s.diamM / 2;
        const massKg = effRho * (4 / 3) * Math.PI * rM * rM * rM;
        const vMs = s.velKms * 1000;
        const ekJ = 0.5 * massKg * vMs * vMs;
        const mtTnt = ekJ / 4.184e15;
        const rhoT = 2700, gM = 1.622;
        const dcM = 1.16 * Math.pow(effRho / rhoT, 1 / 3) * Math.pow(s.diamM, 0.78) * Math.pow(vMs, 0.44) * Math.pow(gM, -0.22);
        ctrl.querySelectorAll('[data-seg="rho"] button').forEach((b) => { b.disabled = isPracRho; });
        const dcKm = dcM / 1000;
        const complex = dcKm >= 15;
        const depthKm = complex ? 0.35 * Math.pow(dcKm, 0.3) : 0.2 * dcKm;

        ctrl.querySelector('[data-o="d"]').textContent = `${s.diamM} m`;
        ctrl.querySelector('[data-o="v"]').textContent = `${s.velKms} km/s`;
        scrub.value = Math.round(s.u * 1000);

        stage.querySelector('[data-v="mt"]').textContent = mtTnt >= 1000 ? `${(mtTnt / 1000).toFixed(1)} Gt` : mtTnt >= 1 ? `${mtTnt.toFixed(1)} Mt` : `${(mtTnt * 1000).toFixed(0)} kt`;
        stage.querySelector('[data-v="dc"]').textContent = dcKm >= 1 ? `${dcKm.toFixed(2)} km` : `${Math.round(dcM)} m`;
        stage.querySelector('[data-v="dp"]').textContent = depthKm >= 1 ? `${depthKm.toFixed(2)} km` : `${Math.round(depthKm * 1000)} m`;
        stage.querySelector('[data-v="morph"]').textContent = complex ? 'Complex (Peak)' : 'Simple Bowl';
        stage.querySelector('[data-st="diam"]').className = `lb-stat ${complex ? 'is-warn' : 'is-ok'}`;

        const cx = 350, gy = 172;
        const halfW = clamp(34 + Math.log10(Math.max(80, dcM)) * 44, 58, 235);
        const grow = s.u < 0.22 ? 0 : clamp((s.u - 0.22) / 0.4, 0, 1);
        const slump = s.u < 0.6 ? 0 : clamp((s.u - 0.6) / 0.35, 0, 1);
        const cw = halfW * grow;
        const transientD = 72 * grow;
        const cd = complex ? transientD * (1 - 0.32 * slump) : transientD;
        const peakH = complex ? cd * 0.56 * slump : 0;
        const rimH = (complex ? 15 : 13) * grow;

        // Smooth simple bowl vs. terraced complex crater with uplifted central peak
        let bowl = '';
        if (!complex || slump < 0.05) {
          bowl = `M0 ${gy} L${(cx - cw - 26).toFixed(1)} ${gy} Q ${(cx - cw - 8).toFixed(1)} ${(gy - rimH * 0.6).toFixed(1)} ${(cx - cw).toFixed(1)} ${(gy - rimH).toFixed(1)} Q ${cx} ${(gy + cd * 1.6).toFixed(1)} ${(cx + cw).toFixed(1)} ${(gy - rimH).toFixed(1)} Q ${(cx + cw + 8).toFixed(1)} ${(gy - rimH * 0.6).toFixed(1)} ${(cx + cw + 26).toFixed(1)} ${gy} L700 ${gy} L700 280 L0 280 Z`;
        } else {
          // Terraced walls + melt floor + smooth central peak
          const t1x = cw * 0.84, t1y = cd * 0.34;
          const t2x = cw * 0.68, t2y = cd * 0.72;
          const flx = cw * 0.48;
          bowl = `M0 ${gy} L${(cx - cw - 28).toFixed(1)} ${gy} Q ${(cx - cw - 8).toFixed(1)} ${(gy - rimH * 0.7).toFixed(1)} ${(cx - cw).toFixed(1)} ${(gy - rimH).toFixed(1)} `
            + `L${(cx - t1x).toFixed(1)} ${(gy + t1y).toFixed(1)} L${(cx - t1x + 8).toFixed(1)} ${(gy + t1y).toFixed(1)} `
            + `L${(cx - t2x).toFixed(1)} ${(gy + t2y).toFixed(1)} L${(cx - t2x + 7).toFixed(1)} ${(gy + t2y).toFixed(1)} `
            + `L${(cx - flx).toFixed(1)} ${(gy + cd).toFixed(1)} L${(cx - cw * 0.16).toFixed(1)} ${(gy + cd).toFixed(1)} `
            + `Q ${cx} ${(gy + cd - peakH * 1.4).toFixed(1)} ${(cx + cw * 0.16).toFixed(1)} ${(gy + cd).toFixed(1)} `
            + `L${(cx + flx).toFixed(1)} ${(gy + cd).toFixed(1)} `
            + `L${(cx + t2x - 7).toFixed(1)} ${(gy + t2y).toFixed(1)} L${(cx + t2x).toFixed(1)} ${(gy + t2y).toFixed(1)} `
            + `L${(cx + t1x - 8).toFixed(1)} ${(gy + t1y).toFixed(1)} L${(cx + t1x).toFixed(1)} ${(gy + t1y).toFixed(1)} `
            + `L${(cx + cw).toFixed(1)} ${(gy - rimH).toFixed(1)} Q ${(cx + cw + 8).toFixed(1)} ${(gy - rimH * 0.7).toFixed(1)} ${(cx + cw + 28).toFixed(1)} ${gy} L700 ${gy} L700 280 L0 280 Z`;
        }

        const impProg = clamp(s.u / 0.22, 0, 1);
        const ix = cx + 115 * (1 - impProg), iy = 22 + (gy - 22) * impProg;
        const impR = clamp(3.5 + Math.log10(s.diamM / 10) * 3.5, 4, 11);
        const shockP = s.u >= 0.22 && s.u <= 0.55 ? (s.u - 0.22) / 0.33 : 0;
        const shockR = shockP * 190;
        const flashR = s.u >= 0.20 && s.u <= 0.42 ? (1 - Math.abs(s.u - 0.27) / 0.15) * 66 : 0;

        // Ballistic ejecta curtain & boulders (u = 0.28..0.82)
        let ejectaSvg = '';
        if (s.u >= 0.26 && s.u <= 0.85) {
          const ep = (s.u - 0.26) / 0.59;
          const ejOp = (1 - ep * 0.85).toFixed(2);
          for (let k = -4; k <= 4; k++) {
            if (k === 0) continue;
            const side = k < 0 ? -1 : 1;
            const frac = Math.abs(k) / 4;
            const dx = side * (cw * (0.4 + frac * 0.5) + ep * (70 + frac * 110));
            const dy = -Math.sin(ep * Math.PI) * (55 + (1 - frac) * 45) + ep * 12;
            ejectaSvg += `<circle cx="${(cx + dx).toFixed(1)}" cy="${(gy + dy).toFixed(1)}" r="${(2 + (1 - frac) * 1.8).toFixed(1)}" fill="${ep < 0.35 ? '#fbbf24' : '#94a3b8'}" opacity="${ejOp}"/>`;
          }
          // Ejecta cone lines
          ejectaSvg += `<path d="M${(cx - cw * 0.55).toFixed(1)} ${gy} L${(cx - cw - ep * 65).toFixed(1)} ${(gy - 55 * Math.sin(ep * Math.PI)).toFixed(1)}" stroke="#cbd5e1" stroke-width="1.5" opacity="${(0.35 * (1 - ep)).toFixed(2)}"/>`;
          ejectaSvg += `<path d="M${(cx + cw * 0.55).toFixed(1)} ${gy} L${(cx + cw + ep * 65).toFixed(1)} ${(gy - 55 * Math.sin(ep * Math.PI)).toFixed(2)}" stroke="#cbd5e1" stroke-width="1.5" opacity="${(0.35 * (1 - ep)).toFixed(2)}"/>`;
        }

        // Melt pool / breccia lens glow at floor
        const meltSvg = grow > 0.2 ? `<ellipse cx="${cx}" cy="${(gy + cd - 2).toFixed(1)}" rx="${(cw * (complex ? 0.42 : 0.26)).toFixed(1)}" ry="4" fill="#ea580c" opacity="${(0.65 * (1 - s.u * 0.45)).toFixed(2)}"/>` : '';

        const phTxt = s.u < 0.22 ? 'Incoming' : s.u < 0.40 ? 'Shockwave' : s.u < 0.65 ? 'Ejecta Curtain' : complex ? 'Wall Slump & Peak' : 'Final Bowl';
        stage.querySelector('[data-ph-lbl]').textContent = phTxt;

        scene3d?.update({
          u: s.u,
          craterNorm: clamp(dcKm / 30, 0.08, 1),
          complex,
          densityKgM3: effRho,
          diamM: s.diamM,
        });
        if (badge3d) {
          badge3d.textContent = `${complex ? 'Complex Peak Crater' : 'Simple Bowl Crater'} · ${dcKm >= 1 ? `${dcKm.toFixed(2)} km` : `${Math.round(dcM)} m`}`;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <linearGradient id="lbSky10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbReg10" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#334155"/><stop offset="45%" stop-color="#1e293b"/><stop offset="100%" stop-color="#0f172a"/></linearGradient>
            <radialGradient id="lbFlash10"><stop offset="0%" stop-color="#fffbeb"/><stop offset="45%" stop-color="#f97316" stop-opacity="0.85"/><stop offset="100%" stop-color="#f97316" stop-opacity="0"/></radialGradient>
            <clipPath id="lbCrust10"><path d="${bowl}"/></clipPath>
          </defs>
          <rect width="700" height="280" fill="url(#lbSky10)"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600" class="lb-maskable">${complex ? 'Complex Crater (Terraces + Central Peak)' : 'Simple Bowl Crater'} · ${dcKm >= 1 ? `${dcKm.toFixed(2)} km` : `${Math.round(dcM)} m`} wide</text>
          <path d="${bowl}" fill="url(#lbReg10)" stroke="#94a3b8" stroke-width="1.5"/>
          <g clip-path="url(#lbCrust10)">
            <line x1="0" y1="${gy + 26}" x2="700" y2="${gy + 26}" stroke="rgba(148,163,184,0.16)" stroke-dasharray="6 4"/>
            <line x1="0" y1="${gy + 60}" x2="700" y2="${gy + 60}" stroke="rgba(148,163,184,0.12)" stroke-dasharray="6 4"/>
            ${shockP > 0 ? `<circle cx="${cx}" cy="${gy}" r="${shockR.toFixed(1)}" fill="none" stroke="#fbbf24" stroke-width="2" opacity="${(0.65 * (1 - shockP)).toFixed(2)}"/>
              <circle cx="${cx}" cy="${gy}" r="${(shockR * 0.65).toFixed(1)}" fill="none" stroke="#f97316" stroke-width="1.5" opacity="${(0.5 * (1 - shockP)).toFixed(2)}"/>` : ''}
          </g>
          ${meltSvg}
          ${ejectaSvg}
          ${s.u < 0.24 ? `<line x1="${cx + 115}" y1="22" x2="${ix.toFixed(1)}" y2="${iy.toFixed(1)}" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 4" opacity="0.65"/>
            <circle cx="${ix.toFixed(1)}" cy="${iy.toFixed(1)}" r="${impR.toFixed(1)}" fill="#cbd5e1" stroke="#f97316" stroke-width="1.8"/>` : ''}
          ${flashR > 0 ? `<circle cx="${cx}" cy="${gy}" r="${flashR.toFixed(1)}" fill="url(#lbFlash10)"/>` : ''}
          <line x1="${(cx - cw).toFixed(1)}" y1="264" x2="${(cx + cw).toFixed(1)}" y2="264" stroke="#64748b" stroke-width="1.2"/>
          <text x="${cx}" y="275" text-anchor="middle" fill="#94a3b8" font-size="10" class="lb-maskable">Scale: ${dcKm >= 1 ? `${dcKm.toFixed(1)} km` : `${Math.round(dcM)} m`} rim-to-rim</text>`;
        }

        ctx.setChallenges([
          { done: dcKm >= 14.5 && dcKm <= 16.5, title: '1. Locate 15 km Transition Energy', text: 'Tune D_i and v to bracket the simple-to-complex transition (14.5–16.5 km) and record its Mt energy.' },
          { done: s.densityKgM3 === 7800 && mtTnt >= 100, title: '2. Velocity Sweep (α ≈ 0.44)', text: 'Hold D_i fixed, record ≥ 4 speeds (e.g. 10–60 km/s), and use Power Law Log-Log fit to recover α ≈ 0.44.' },
          { done: complex && s.velKms >= 20, title: '3. Impactor Sweep (β ≈ 0.78)', text: 'Hold v fixed, record ≥ 4 diameters D_i, and use Power Law Log-Log fit to recover β ≈ 0.78.' },
        ]);
        ctx.setSnap([`${s.diamM} m`, `${s.velKms}`, `${mtTnt.toFixed(1)}`, `${dcKm.toFixed(2)}`, complex ? 'Complex' : 'Simple']);
        ctx.setEquation?.(`E_k = ${mtTnt.toFixed(2)} Mt | D_c ∝ D_i^0.78 · v^0.44 = ${dcKm.toFixed(2)} km (${complex ? '≥15 km Complex' : '<15 km Simple'})`);
        ctx.setPrediction?.({ label: 'Crater diameter', value: dcKm, unit: 'km' });
        ctx.setMetrics?.({ dcKm, complex, mtTnt, densityKgM3: s.densityKgM3, velKms: s.velKms });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + dt * 0.35 * getLabSpeed());
        update();
        if (s.u >= 1) ctx.autoLogTrial?.();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Play Impact</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.u = Number(scrub.value) / 1000; update(); });
      ctrl.querySelector('#l10D').addEventListener('input', (e) => { s.diamM = Number(e.target.value); update(); });
      ctrl.querySelector('#l10V').addEventListener('input', (e) => { s.velKms = Number(e.target.value); update(); });
      ctrl.querySelectorAll('[data-seg="rho"] button').forEach((b) => b.addEventListener('click', () => {
        s.densityKgM3 = Number(b.dataset.val);
        ctrl.querySelectorAll('[data-seg="rho"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
    },
    exportRows: () => {
      const rows = [['Speed (km/s)', 'Energy (Mt)', 'Crater Diam (km)']];
      const rM = s.diamM / 2, mass = s.densityKgM3 * (4 / 3) * Math.PI * rM ** 3;
      for (let v = 10; v <= 70; v += 5) {
        const ek = 0.5 * mass * (v * 1000) ** 2;
        const dc = 1.16 * Math.pow(s.densityKgM3 / 2700, 1 / 3) * Math.pow(s.diamM, 0.78) * Math.pow(v * 1000, 0.44) * Math.pow(1.622, -0.22);
        rows.push([v, (ek / 4.184e15).toFixed(2), (dc / 1000).toFixed(3)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 11: Earth-Moon Tides & Tidal Locking
// =============================================================================
export function labTides() {
  const def = { distKm: 384400, dayOffset: 0, locked: true, playing: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'tides',
    state: s,
    mission: TIDES_MISSION,
    category: 'orbital',
    level: 'High School',
    time: '10–15 min',
    kicker: 'Lab 11 · Gravitation & Orbits',
    title: 'Earth–Moon Tides & Tidal Locking',
    sub: 'Orbit the Moon around Earth to watch Spring vs. Neap ocean bulges, 1/d³ tidal scaling, and 1:1 tidal locking.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Spring & Neap Tides', body: 'Sunlight comes from the left. When the Moon aligns with the Sun (New or Full), lunar and solar tides combine into tall Spring Tides; at 90° (Quarter Moon), they partially cancel into Neap Tides.', why: 'Notice the red marker on the Moon: because its spin matches its 27.3-day orbit (1:1 tidal locking), the same face always points at Earth!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Orbit the Moon', body: 'Press Orbit Moon or drag the Day slider to watch the tidal bulge follow the Moon around Earth.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Tide Type & 1/d³ Force', body: 'Watch relative tidal strength jump dramatically at perigee (closest approach) because tidal force scales as 1/d³!', mood: 'think' },
      { target: '.lb-controls', title: 'Distance & Tidal Locking', body: 'Move the Moon closer (e.g. ancient Moon at 250,000 km) or toggle 1:1 Tidal Lock to see why non-locked moons spin unevenly.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Create a Spring Tide, a Neap Tide, and test the 1/d³ force jump at close range.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky11" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient><radialGradient id="tEarth11" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="60%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient></defs><rect width="240" height="120" fill="url(#tSky11)"/>${THUMB_STARS}<ellipse cx="120" cy="60" rx="74" ry="42" fill="none" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3 3"/><ellipse cx="120" cy="60" rx="34" ry="20" fill="rgba(56,189,248,0.22)" stroke="rgba(56,189,248,0.45)"/><circle cx="120" cy="60" r="15" fill="url(#tEarth11)"/><circle cx="194" cy="60" r="7" fill="#cbd5e1"/></svg>`,
    formula: 'a_tide = 2 G M R / d³   (Spring = Moon + Sun,   Neap = Moon − Sun)',
    citations: [
      'Tidal locking & Earth–Moon tidal acceleration — <a href="https://science.nasa.gov/moon/tides/" target="_blank" rel="noopener">NASA Science: Moon Tides</a>.',
      'Mean Earth–Moon distance 384,400 km & orbital eccentricity 0.0549 — <a href="https://ssd.jpl.nasa.gov/horizons/" target="_blank" rel="noopener">NASA JPL Horizons</a>.',
    ],
    notebookCols: ['Day', 'Distance (km)', 'Tide Type', 'Moon Force (×)', 'Combined Tide'],
    defaultPlot: [1, 3],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 280" data-svg role="img" aria-label="Earth ocean tidal bulges and tidally locked Moon orbit"></svg></div>
        </div>
        <div class="lb-playbar" data-ctl="day">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Orbit Moon</span></button>
          <input type="range" min="0" max="29.5" step="0.1" value="${s.dayOffset}" data-scrub aria-label="Orbital day">
          <span data-day-lbl>Day 1.0</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="tide"><small>Tide phase</small><b data-v="type"></b></div>
          <div class="lb-stat"><small>Moon 1/d³ factor</small><b data-v="rel"></b></div>
          <div class="lb-stat"><small>Net ocean bulge</small><b data-v="amp"></b></div>
          <div class="lb-stat"><small>Moon spin</small><b data-v="spin"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="dist">
          <div class="lb-field-top"><label for="l11Dist">Earth–Moon distance (km)</label><output data-o="dist"></output></div>
          <input id="l11Dist" type="range" min="250000" max="410000" step="2000" value="${s.distKm}">
        </div>
        <label class="lb-toggle" data-ctl="lock"><input type="checkbox" id="l11Lock" ${s.locked ? 'checked' : ''}> 1:1 Tidal Locking (same side faces Earth)</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createTides3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const isPracDist = !!ctx.practicalSpec;
        const effDist = isPracDist ? ctx.practicalSpec.value : s.distKm;
        const ang = (s.dayOffset / 29.53) * Math.PI * 2;
        const moonRel = Math.pow(384400 / effDist, 3);
        const sunRel = 0.46; // Sun's tidal force on Earth is ~46% of Moon's
        // Combined tidal amplitude (normalized to mean lunar tide = 1.0)
        const cos2 = Math.cos(2 * ang);
        const amp = Math.sqrt(moonRel * moonRel + sunRel * sunRel + 2 * moonRel * sunRel * cos2);
        const absCos = Math.abs(Math.cos(ang));
        const type = absCos > 0.85 ? 'Spring Tide' : absCos < 0.3 ? 'Neap Tide' : 'Intermediate';

        const eraTag = effDist < 356400 ? 'Ancient (~4 Gyr ago)' : effDist <= 360000 ? 'Modern Perigee' : effDist >= 404000 ? 'Modern Apogee' : 'Modern Orbit';
        ctrl.querySelector('[data-o="dist"]').textContent = isPracDist ? '? (Practical)' : `${s.distKm.toLocaleString('en-GB')} km · ${eraTag}`;
        const distSlider = ctrl.querySelector('#l11Dist');
        if (distSlider) distSlider.disabled = isPracDist;
        stage.querySelector('[data-day-lbl]').textContent = `Day ${(s.dayOffset + 1).toFixed(1)}`;
        scrub.value = s.dayOffset;

        stage.querySelector('[data-v="type"]').textContent = type;
        stage.querySelector('[data-v="rel"]').textContent = `${moonRel.toFixed(2)}×`;
        stage.querySelector('[data-v="amp"]').textContent = `${amp.toFixed(2)}×`;
        stage.querySelector('[data-v="spin"]').textContent = s.locked ? '1:1 Locked' : 'Unlocked';
        stage.querySelector('[data-st="tide"]').className = `lb-stat ${type === 'Spring Tide' ? 'is-ok' : type === 'Neap Tide' ? 'is-warn' : ''}`;

        const cx = 370, cy = 140;
        const orbR = 55 + ((effDist - 250000) / (410000 - 250000)) * 55;
        const mx = cx - Math.cos(ang) * orbR, my = cy - Math.sin(ang) * orbR;
        const angDeg = (ang * 180) / Math.PI;
        const bulgeRx = 26 + amp * 16, bulgeRy = 22 + Math.max(2, 6 - amp * 2);
        const spinDeg = s.locked ? angDeg : angDeg * 3.2;

        scene3d?.update({ phaseRad: ang, distKm: effDist, roche: effDist < 25000, locked: s.locked });
        if (badge3d) {
          badge3d.textContent = `${type} · ${amp.toFixed(2)}× bulge · ${s.locked ? '1:1 Locked' : 'Unlocked Spin'}`;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <radialGradient id="lbEarth11" cx="35%" cy="35%"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="60%" stop-color="#0284c7"/><stop offset="100%" stop-color="#1e3a8a"/></radialGradient>
            <radialGradient id="lbMoon11" cx="35%" cy="35%"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="65%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></radialGradient>
          </defs>
          <rect width="700" height="280" fill="#070a12"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600" class="lb-maskable">Sunlight →  ·  ${type} (${amp.toFixed(2)}× bulge)</text>
          <g stroke="#fbbf24" stroke-width="1.2" opacity="0.45">
            <line x1="22" y1="90" x2="72" y2="90"/><line x1="22" y1="140" x2="72" y2="140"/><line x1="22" y1="190" x2="72" y2="190"/>
          </g>
          <text x="22" y="76" fill="#fbbf24" font-size="10" font-weight="700">SUNLIGHT</text>
          <circle cx="${cx}" cy="${cy}" r="${orbR.toFixed(1)}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-dasharray="4 4"/>
          <ellipse cx="${cx}" cy="${cy}" rx="${bulgeRx.toFixed(1)}" ry="${bulgeRy.toFixed(1)}" transform="rotate(${angDeg.toFixed(1)} ${cx} ${cy})" fill="rgba(56,189,248,0.24)" stroke="rgba(56,189,248,0.55)" stroke-width="1.2"/>
          <circle cx="${cx}" cy="${cy}" r="20" fill="url(#lbEarth11)" stroke="#bae6fd" stroke-width="1"/>
          <g transform="translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${spinDeg.toFixed(1)})">
            <circle cx="0" cy="0" r="10" fill="url(#lbMoon11)"/>
            <circle cx="6.5" cy="0" r="2.2" fill="#ef4444"/>
          </g>`;
        }

        ctx.setChallenges([
          { done: type === 'Spring Tide', title: '1. Spring Tide Alignment', text: 'Align the Moon with the Sun (Day 1 or Day 15) to measure peak Spring bulge (1 + 0.46×).' },
          { done: type === 'Neap Tide', title: '2. Isolate Solar 0.46× at Neap', text: 'Move to Day 8 or Day 22 (90° quadrature) to measure Neap bulge (1 − 0.46×) and Spring/Neap ratio.' },
          { done: moonRel >= 2.5, title: '3. The 1/d³ Power Law', text: 'Bring the Moon below 285,000 km and record ≥ 4 distances to verify the 1/d³ tidal scaling.' },
        ]);
        ctx.setSnap([`${(s.dayOffset + 1).toFixed(1)}`, isPracDist ? '?' : `${effDist}`, type, `${moonRel.toFixed(2)}`, `${amp.toFixed(2)}`]);
        ctx.setEquation?.(`F_moon = (384400 / ${isPracDist ? '?' : effDist})³ = ${moonRel.toFixed(2)}× | F_sun = 0.46× | Net = ${amp.toFixed(2)}× (${type})`);
        ctx.setPrediction?.({ label: 'Moon 1/d³ factor', value: moonRel, unit: '×' });
        ctx.setMetrics?.({ type, amp, moonRel, locked: s.locked });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.dayOffset = (s.dayOffset + dt * 3.0 * getLabSpeed()) % 29.5;
        update();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Orbit Moon</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.dayOffset = Number(scrub.value); update(); });
      ctrl.querySelector('#l11Dist').addEventListener('input', (e) => { s.distKm = Number(e.target.value); update(); });
      ctrl.querySelector('#l11Lock').addEventListener('change', (e) => { s.locked = e.target.checked; update(); });
      update();
    },
    exportRows: () => {
      const rows = [['Distance (km)', 'Moon Force (x)', 'Spring Tide (x)', 'Neap Tide (x)']];
      for (let d = 250000; d <= 410000; d += 10000) {
        const m = Math.pow(384400 / d, 3);
        rows.push([d, m.toFixed(2), (m + 0.46).toFixed(2), Math.abs(m - 0.46).toFixed(2)]);
      }
      return rows;
    },
  };
}

// =============================================================================
// LAB 12: Lunar Ice Mining & Propellant (ISRU)
// =============================================================================
export function labIsru() {
  const def = { powerKw: 8, icePct: 3.0, days: 20, ofRatio: '6:1', boiloffPct: 8, unknownIce: false, u: 0, playing: false };
  const s = { ...def };
  let raf = 0, scene3d = null;

  return {
    id: 'isru',
    state: s,
    mission: ISRU_MISSION,
    category: 'surface',
    level: 'Intro College',
    time: '15–20 min',
    kicker: 'Lab 12 · Chemistry & Resources',
    title: 'Lunar Ice Mining & Propellant (ISRU)',
    sub: 'Convert polar crater water ice into liquid oxygen (LOX) and hydrogen (LH₂) rocket fuel via solar electrolysis.',
    tourSteps: [
      { target: '.lb-canvas-box', title: 'Ice-to-Rocket-Fuel Plant', body: 'Shadowed polar regolith (left) is heated to sublimate water vapor, then split by solar electrolysis (2 H₂O → 2 H₂ + O₂) into LOX and LH₂ tanks (right).', why: 'In 2009, NASA’s LCROSS impactor measured ~5.6 wt% water ice in Cabeus crater—enough to make rocket fuel on the Moon instead of hauling it from Earth!', mood: 'happy' },
      { target: '.lb-playbar', title: 'Run the Plant', body: 'Press Run Plant to animate water mining and watch the LOX/LH₂ propellant tanks fill over your campaign.', mood: 'curious' },
      { target: '.lb-readouts', title: 'Propellant & Regolith Needed', body: 'By stoichiometry, 1 kg of water yields 888 g of O₂ and 112 g of H₂—plus see how many tonnes of icy dirt must be dug!', mood: 'think' },
      { target: '.lb-controls', title: 'Power, Ice Grade & Duration', body: 'Increase plant power (kW), test LCROSS-grade 5.6% ice vs. 1% lean soil, and extend campaign days.', mood: 'happy' },
      { target: '.lb-mission', title: 'Discovery Challenges', body: 'Produce 2,000+ kg of propellant, test 6:1 hydrolox boil-off, and assay an unknown crater.', mood: 'cheer' },
    ],
    thumb: `<svg viewBox="0 0 240 120" aria-hidden="true"><defs><linearGradient id="tSky12" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient></defs><rect width="240" height="120" fill="url(#tSky12)"/>${THUMB_STARS}<rect x="26" y="42" width="44" height="46" rx="6" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5"/><text x="48" y="69" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="700">H₂O</text><line x1="70" y1="65" x2="104" y2="65" stroke="#fbbf24" stroke-width="2" stroke-dasharray="3 3"/><rect x="104" y="42" width="42" height="46" rx="6" fill="#0c1220" stroke="#fbbf24" stroke-width="1.5"/><rect x="168" y="34" width="22" height="54" rx="5" fill="#0284c7" opacity="0.85"/><rect x="196" y="48" width="20" height="40" rx="5" fill="#f97316" opacity="0.85"/></svg>`,
    formula: '2 H₂O + ΔE → 2 H₂ + O₂   (88.8% O₂ + 11.2% H₂ by mass, ~5.5 kWh/kg H₂O)',
    citations: [
      'LCROSS Cabeus crater ~5.6 wt% water ice — <a href="https://www.science.org/doi/10.1126/science.1189543" target="_blank" rel="noopener">Colaprete et al. (2010), Science</a>.',
      'Water electrolysis & thermal extraction energy (~5.5 kWh/kg H₂O) — <a href="https://www.nasa.gov/isru/" target="_blank" rel="noopener">NASA In-Situ Resource Utilization (ISRU)</a>.',
    ],
    notebookCols: ['Power (kW)', 'Ice (wt%)', 'Days', 'LOX+LH2 (kg)', 'Soil (t)'],
    defaultPlot: [0, 3],
    noiseCols: [3, 4],
    reset: () => { cancelAnimationFrame(raf); Object.assign(s, def); },
    cleanup: () => { cancelAnimationFrame(raf); s.playing = false; scene3d?.dispose?.(); scene3d = null; },
    renderStage: (el) => {
      el.innerHTML = `
        <div class="lb-canvas-box">
          <div class="lb-3d-host is-hero" data-3d-host hidden><span class="lb-3d-badge" data-3d-badge></span></div>
          <div class="lb-2d-alt" data-2d-alt><svg viewBox="0 0 700 280" data-svg role="img" aria-label="ISRU water ice mining and electrolysis propellant plant"></svg></div>
        </div>
        <div class="lb-playbar">
          <button type="button" class="lb-btn is-primary" data-a="play">${icon('play', 14)} <span>Run Plant</span></button>
          <input type="range" min="0" max="1000" step="5" value="${Math.round(s.u * 1000)}" data-scrub aria-label="Campaign progress">
          <span data-day-lbl>Day 0</span>
        </div>
        <div class="lb-readouts">
          <div class="lb-stat" data-st="prop"><small>Usable propellant</small><b data-v="prop"></b></div>
          <div class="lb-stat"><small>Usable LOX / Vented</small><b data-v="lox"></b></div>
          <div class="lb-stat"><small>Net LH₂ (after boil-off)</small><b data-v="lh2"></b></div>
          <div class="lb-stat"><small>Regolith mined</small><b data-v="soil"></b></div>
        </div>`;
    },
    renderControls: (el) => {
      el.innerHTML = `
        <div class="lb-field" data-ctl="of">
          <div class="lb-field-top"><span>Engine O:F Mixture Ratio</span></div>
          <div class="lb-seg" data-seg="of">
            <button type="button" data-val="6:1" class="${s.ofRatio === '6:1' ? 'is-on' : ''}">6:1 Hydrolox</button>
            <button type="button" data-val="8:1" class="${s.ofRatio === '8:1' ? 'is-on' : ''}">8:1 Stoichiometric</button>
          </div>
        </div>
        <div class="lb-field" data-ctl="power">
          <div class="lb-field-top"><label for="l12Pwr">Solar plant power (kW)</label><output data-o="pwr"></output></div>
          <input id="l12Pwr" type="range" min="2" max="50" step="1" value="${s.powerKw}">
        </div>
        <div class="lb-field" data-ctl="ice">
          <div class="lb-field-top"><label for="l12Ice">Regolith water ice (wt%)</label><output data-o="ice"></output></div>
          <input id="l12Ice" type="range" min="0.5" max="10.0" step="0.1" value="${s.icePct}">
        </div>
        <div class="lb-field" data-ctl="boil">
          <div class="lb-field-top"><label for="l12Boil">Cryogenic boil-off loss (%)</label><output data-o="boil"></output></div>
          <input id="l12Boil" type="range" min="0" max="20" step="1" value="${s.boiloffPct}">
        </div>
        <div class="lb-field" data-ctl="days">
          <div class="lb-field-top"><label for="l12Days">Campaign length (days)</label><output data-o="days"></output></div>
          <input id="l12Days" type="range" min="5" max="180" step="5" value="${s.days}">
        </div>
        <label class="lb-toggle" data-ctl="unknown"><input type="checkbox" id="l12Unk" ${s.unknownIce ? 'checked' : ''}> Unknown Ice Grade (Mystery Site)</label>`;
    },
    bind: (stage, ctrl, ctx) => {
      const scrub = stage.querySelector('[data-scrub]');
      const playBtn = stage.querySelector('[data-a="play"]');
      const host3d = stage.querySelector('[data-3d-host]');
      const badge3d = stage.querySelector('[data-3d-badge]');
      const alt2d = stage.querySelector('[data-2d-alt]');
      const svgEl = stage.querySelector('[data-svg]');
      if (hasWebGL() && host3d) {
        host3d.hidden = false;
        if (alt2d) alt2d.hidden = true;
        scene3d = createIsru3D(host3d);
        stage.__vpTarget = scene3d;
      }

      const update = () => {
        const effIce = s.unknownIce ? (ctx.practicalSpec ? ctx.practicalSpec.value : 3.4) : s.icePct;
        const kwhPerKg = 4.6 + 0.9 * (5.6 / Math.max(0.5, effIce));
        const totalKwh = s.powerKw * 24 * s.days;
        const h2oKg = totalKwh / kwhPerKg;
        const loxStoich = h2oKg * (15.999 / 18.015);
        const lh2Raw = h2oKg - loxStoich;
        const lh2Kg = lh2Raw * (1 - s.boiloffPct / 100);
        const loxNet = loxStoich * (1 - (s.boiloffPct * 0.25) / 100);
        const loxKg = s.ofRatio === '6:1' ? Math.min(loxNet, 6 * lh2Kg) : loxNet;
        const excessO2 = Math.max(0, loxNet - loxKg);
        const usableProp = loxKg + lh2Kg;
        const soilTonnes = h2oKg / (effIce / 100) / 1000;

        const prog = s.u;
        const curProp = usableProp * prog;

        ctrl.querySelector('[data-o="pwr"]').textContent = `${s.powerKw} kW`;
        ctrl.querySelector('[data-o="ice"]').textContent = s.unknownIce ? '? wt% (Mystery)' : `${s.icePct.toFixed(1)}%`;
        ctrl.querySelector('[data-o="boil"]').textContent = `${s.boiloffPct}%`;
        ctrl.querySelector('[data-o="days"]').textContent = `${s.days} d`;
        stage.querySelector('[data-day-lbl]').textContent = `Day ${Math.round(s.u * s.days)} / ${s.days}`;
        scrub.value = Math.round(s.u * 1000);

        stage.querySelector('[data-v="prop"]').textContent = `${Math.round(usableProp).toLocaleString('en-GB')} kg`;
        stage.querySelector('[data-v="lox"]').textContent = `${Math.round(loxKg)} kg (+${Math.round(excessO2)} O₂)`;
        stage.querySelector('[data-v="lh2"]').textContent = `${Math.round(lh2Kg).toLocaleString('en-GB')} kg`;
        stage.querySelector('[data-v="soil"]').textContent = `${soilTonnes.toFixed(1)} t (${Math.round(h2oKg)} kg H₂O)`;
        stage.querySelector('[data-st="prop"]').className = `lb-stat ${usableProp >= 1000 ? 'is-ok' : 'is-warn'}`;

        const fillFrac = clamp((curProp > 0 ? curProp : 0) / Math.max(1000, usableProp), 0, 1);
        const loxH = Math.round(126 * fillFrac), lh2H = Math.round(86 * fillFrac);
        const flowDot1 = 192 + ((s.u * 6) % 1) * 56;
        const flowDot2 = 424 + ((s.u * 6) % 1) * 56;
        const iceLabel = s.unknownIce ? '? wt%' : `${s.icePct.toFixed(1)} wt%`;

        scene3d?.update({
          powerKw: s.powerKw,
          icePct: s.icePct,
          unknownIce: s.unknownIce,
          boiloffPct: s.boiloffPct,
          fillFrac,
          excessO2,
          playing: s.playing,
        });
        if (badge3d) {
          badge3d.textContent = `${s.powerKw} kW · ${iceLabel} ice · ${Math.round(curProp).toLocaleString('en-GB')} kg propellant`;
        }
        if (svgEl) {
          svgEl.innerHTML = `
          <defs>
            <linearGradient id="lbSky12" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#04070e"/><stop offset="100%" stop-color="#0d1526"/></linearGradient>
            <linearGradient id="lbLox12" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></linearGradient>
            <linearGradient id="lbLh212" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fb923c"/><stop offset="100%" stop-color="#c2410c"/></linearGradient>
          </defs>
          <rect width="700" height="280" fill="url(#lbSky12)"/>
          ${STARS_SVG}
          <text x="20" y="24" fill="#cbd5e1" font-size="11.5" font-weight="600">2 H₂O → 2 H₂ + O₂ · ${s.powerKw} kW solar @ ${iceLabel} · O:F ${s.ofRatio}</text>
          <text x="676" y="24" text-anchor="end" fill="#94a3b8" font-size="10.5" class="lb-maskable">Usable output: ${Math.round(curProp).toLocaleString('en-GB')} / ${Math.round(usableProp).toLocaleString('en-GB')} kg</text>
          <rect x="44" y="88" width="140" height="120" rx="12" fill="#182032" stroke="#38bdf8" stroke-width="1.5"/>
          <text x="114" y="136" text-anchor="middle" fill="#bae6fd" font-size="15" font-weight="700">Icy Regolith</text>
          <text x="114" y="156" text-anchor="middle" fill="#94a3b8" font-size="11.5">${iceLabel} H₂O</text>
          <text x="114" y="176" text-anchor="middle" fill="#64748b" font-size="10.5">${soilTonnes.toFixed(1)} t mined</text>
          <line x1="184" y1="148" x2="256" y2="148" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="5 4"/>
          ${s.playing ? `<circle cx="${flowDot1.toFixed(1)}" cy="148" r="4" fill="#38bdf8"/>` : ''}
          <line x1="336" y1="62" x2="336" y2="88" stroke="#cbd5e1" stroke-width="2.5"/>
          <line x1="304" y1="62" x2="368" y2="62" stroke="#38bdf8" stroke-width="5" stroke-linecap="round"/>
          <rect x="256" y="88" width="160" height="120" rx="12" fill="#0c1220" stroke="#fbbf24" stroke-width="1.5"/>
          <text x="336" y="136" text-anchor="middle" fill="#fbbf24" font-size="15" font-weight="700">Electrolysis</text>
          <text x="336" y="156" text-anchor="middle" fill="#94a3b8" font-size="11.5">${kwhPerKg.toFixed(1)} kWh / kg</text>
          <text x="336" y="176" text-anchor="middle" fill="#64748b" font-size="10.5">${s.boiloffPct}% cryo boil-off</text>
          <line x1="416" y1="148" x2="486" y2="148" stroke="#30d158" stroke-width="2.5" stroke-dasharray="5 4"/>
          ${s.playing ? `<circle cx="${flowDot2.toFixed(1)}" cy="148" r="4" fill="#4ade80"/>` : ''}
          <rect x="488" y="68" width="76" height="140" rx="10" fill="#0c1220" stroke="rgba(255,255,255,0.18)"/>
          ${loxH > 0 ? `<rect x="492" y="${(204 - loxH).toFixed(1)}" width="68" height="${loxH}" rx="6" fill="url(#lbLox12)" opacity="0.9"/>` : ''}
          <text x="526" y="144" text-anchor="middle" fill="#e0f2fe" font-size="11" font-weight="700">${Math.round(loxKg * prog)} kg</text>
          <text x="526" y="226" text-anchor="middle" fill="#38bdf8" font-size="11.5" font-weight="700">LOX (${s.ofRatio})</text>
          <rect x="582" y="108" width="66" height="100" rx="10" fill="#0c1220" stroke="rgba(255,255,255,0.18)"/>
          ${lh2H > 0 ? `<rect x="586" y="${(204 - lh2H).toFixed(1)}" width="58" height="${lh2H}" rx="6" fill="url(#lbLh212)" opacity="0.9"/>` : ''}
          <text x="615" y="164" text-anchor="middle" fill="#ffedd5" font-size="11" font-weight="700">${Math.round(lh2Kg * prog)} kg</text>
          <text x="615" y="226" text-anchor="middle" fill="#fb923c" font-size="11.5" font-weight="700">LH₂</text>`;
        }

        ctx.setChallenges([
          { done: s.ofRatio === '6:1' && usableProp >= 1000 && excessO2 > 0, title: '1. 6:1 Hydrolox O:F Optimization', text: 'Burn at 6:1 O:F (with cryo boil-off) to produce ≥ 1,000 kg usable fuel and measure excess O₂.' },
          { done: !s.unknownIce && Math.abs(s.icePct - 5.6) < 0.25 && usableProp >= 2000, title: '2. Cabeus Crater Grade', text: 'Use LCROSS-measured 5.6% water ice and scale power/days to exceed 2,000 kg.' },
          { done: s.unknownIce && soilTonnes > 0, title: '3. Deduce Unknown Ice Grade', text: 'Enable Unknown Ice Grade and solve wt% from extracted H₂O mass and regolith tonnes mined.' },
        ]);
        ctx.setSnap([`${s.powerKw}`, s.unknownIce ? '?' : `${s.icePct.toFixed(1)}%`, `${s.days}`, `${Math.round(usableProp)}`, `${soilTonnes.toFixed(1)}`]);
        ctx.setEquation?.(s.unknownIce
          ? `H₂O ≈ ${Math.round(h2oKg)} kg | Soil = ${soilTonnes.toFixed(1)} t | O:F ${s.ofRatio} → ${Math.round(usableProp)} kg usable (${Math.round(excessO2)} kg excess O₂)`
          : `H₂O = (${s.powerKw}×24×${s.days})/${kwhPerKg.toFixed(1)} = ${Math.round(h2oKg)} kg | O:F ${s.ofRatio} → ${Math.round(usableProp)} kg (${Math.round(excessO2)} kg O₂ vented)`);
        ctx.setPrediction?.(s.unknownIce && !ctx.practicalSpec
          ? { label: 'Unknown Ice Grade', value: effIce, unit: 'wt%' }
          : { label: 'Usable propellant', value: usableProp, unit: 'kg' });
        ctx.setMetrics?.({ ofRatio: s.ofRatio, powerKw: s.powerKw, icePct: s.icePct, boiloffPct: s.boiloffPct, unknownIce: s.unknownIce, usableProp, excessO2, soilTonnes });
      };

      let last = 0;
      const step = (ts) => {
        if (!s.playing || !stage.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
        last = ts;
        s.u = s.u >= 1 ? 0 : Math.min(1, s.u + dt * 0.25 * getLabSpeed());
        update();
        if (s.u >= 1) ctx.autoLogTrial?.();
        raf = requestAnimationFrame(step);
      };
      const stopPlay = () => { s.playing = false; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('play', 14)} <span>Run Plant</span>`; };
      playBtn.addEventListener('click', () => {
        if (s.playing) stopPlay();
        else { s.playing = true; last = 0; cancelAnimationFrame(raf); playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`; raf = requestAnimationFrame(step); }
      });
      scrub.addEventListener('input', () => { stopPlay(); s.u = Number(scrub.value) / 1000; update(); });
      ctrl.querySelector('#l12Pwr').addEventListener('input', (e) => { s.powerKw = Number(e.target.value); update(); });
      ctrl.querySelector('#l12Ice').addEventListener('input', (e) => { s.icePct = Number(e.target.value); update(); });
      ctrl.querySelector('#l12Boil').addEventListener('input', (e) => { s.boiloffPct = Number(e.target.value); update(); });
      ctrl.querySelector('#l12Days').addEventListener('input', (e) => { s.days = Number(e.target.value); update(); });
      ctrl.querySelector('#l12Unk').addEventListener('change', (e) => { s.unknownIce = e.target.checked; update(); });
      ctrl.querySelectorAll('[data-seg="of"] button').forEach((b) => b.addEventListener('click', () => {
        s.ofRatio = b.dataset.val;
        ctrl.querySelectorAll('[data-seg="of"] button').forEach((x) => x.classList.toggle('is-on', x === b));
        update();
      }));
      update();
    },
    exportRows: () => {
      const rows = [['Ice (wt%)', 'kWh/kg H2O', 'Propellant (kg)', 'Soil Mined (t)']];
      for (let ice = 1; ice <= 10; ice += 1) {
        const kwh = 4.6 + 0.9 * (5.6 / ice);
        const h2o = (s.powerKw * 24 * s.days) / kwh;
        rows.push([ice, kwh.toFixed(2), Math.round(h2o), (h2o / (ice / 100) / 1000).toFixed(2)]);
      }
      return rows;
    },
  };
}
