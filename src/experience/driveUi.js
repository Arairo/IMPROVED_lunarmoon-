// Drive: plan a short drive from the landing site (Professional mode, step 5).
//
// The centre of the screen becomes a map of the 20 m LOLA terrain around the landing
// site (driveMap.js); the step panel holds the vehicle, the destination and the results.
// Engine: src/core/route.js (where to drive) and src/core/drive.js (when to drive).

import { VEHICLES, planRoute, COST } from '../core/route.js';
import { routeCheckpoints, departureStudy, isSafe, CHECKPOINT_M, STEP_MIN, SUN_NEEDED } from '../core/drive.js';
import { runSliced } from '../core/planning.js';
import { getSharedTerrain, ensureHiresTile } from '../core/horizon.js';
import { destination, toSouthPolar, fromSouthPolar } from '../core/geo.js';
import { createDriveMap } from './driveMap.js';
import { profileChart, driveTimelineChart } from './driveCharts.js';
import { icon } from './icons.js';

const HOUR = 3600000, DAY = 86400000;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (ms) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }) + ' UTC';
const dur = (h) => (h >= 48 ? `${(h / 24).toFixed(1)} days` : h >= 1 ? `${h.toFixed(h >= 10 ? 0 : 1)} h` : `${Math.round(h * 60)} min`);
const km = (m) => `${(m / 1000).toFixed(m >= 10000 ? 1 : 2)} km`;
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const ZOOMS = [3000, 6000, 12000];
/** Drive planning needs the 20 m tiles: within ~160 km of the pole (about 84.7° S). */
export const DRIVE_LAT = -84.6;

export function mountDrive({ app, viewTabs, switchSubView, openStep }) {
  const host = document.getElementById('globeViewport')?.parentElement;
  if (!host || !viewTabs) return null;
  const st = { vehicle: 'viper', goal: null, offsetH: 0, half: 3000, result: null, busy: false, run: 0, areaKey: '' };
  app.drive = st;

  // ---- View tab + centre pane ----------------------------------------------------
  const tab = document.createElement('button');
  tab.type = 'button';
  tab.className = 'xp-viewtab';
  tab.setAttribute('role', 'tab');
  tab.setAttribute('aria-selected', 'false');
  tab.dataset.x = 'drive';
  tab.title = 'Plan a drive from the landing site';
  tab.innerHTML = `${icon('route', 14)} <span>Drive</span>`;
  viewTabs.insertBefore(tab, viewTabs.querySelector('[data-x="layers"]'));
  tab.addEventListener('click', () => { openStep?.(); show(); });

  const pane = document.createElement('div');
  pane.id = 'driveViewport';
  pane.className = 'absolute inset-0 hidden xp-drive';
  pane.innerHTML = `
    <canvas class="dv-canvas" aria-label="Map of the terrain around the landing site. Click to set where to drive."></canvas>
    <div class="dv-top"><div class="dv-hint" aria-live="polite"></div>
      <div class="dv-zoom" role="group" aria-label="Map size">${ZOOMS.map((z) => `<button type="button" data-z="${z}">${(2 * z) / 1000} km</button>`).join('')}</div></div>
    <div class="dv-legend"><span><i class="dv-k-steep"></i> Too steep for this vehicle</span><span><i class="dv-k-shadow"></i> In shadow (during the replay)</span><span><i class="dv-k-stop"></i> Stop</span></div>
    <div class="dv-bar" hidden>
      <button type="button" class="dv-play" data-d="play" aria-label="Play the drive">${icon('play', 18)}</button>
      <input type="range" min="0" max="1000" value="0" data-d="scrub" aria-label="Drive time">
      <button type="button" data-d="speed" title="Replay speed">1×</button>
      <div class="dv-cap" aria-live="off"></div>
    </div>`;
  host.appendChild(pane);
  const canvas = pane.querySelector('.dv-canvas');
  const hint = pane.querySelector('.dv-hint');
  const bar = pane.querySelector('.dv-bar');
  const cap = pane.querySelector('.dv-cap');
  const scrub = pane.querySelector('[data-d="scrub"]');
  const map = createDriveMap(canvas, { onPick: (p) => setGoal(p) });
  // Keep the map clear of the hint above and the replay bar below.
  const fit = () => {
    const pr = pane.getBoundingClientRect();
    const top = pane.querySelector('.dv-top').getBoundingClientRect();
    const barH = bar.hidden ? 0 : bar.getBoundingClientRect().height + 20;
    map.setInsets(Math.max(0, top.bottom - pr.top + 8), barH);
  };
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(fit); ro.observe(pane); ro.observe(pane.querySelector('.dv-top')); ro.observe(bar); }

  // ---- Step panel -----------------------------------------------------------------
  const panel = document.createElement('div');
  panel.className = 'dv-panel';
  panel.innerHTML = `
    <div class="f-card"><b>Vehicle</b>
      <div class="f-pills dv-veh" role="radiogroup" aria-label="Vehicle">${Object.entries(VEHICLES).map(([k, v]) => `<button type="button" role="radio" data-veh="${k}">${esc(v.short)}</button>`).join('')}</div>
      <p class="f-note" data-veh-note></p></div>
    <div class="f-card"><b>Where to?</b>
      <p class="f-note" data-goal>Click the map to set a destination, or:</p>
      <div class="f-row f-wrap dv-quick"><select data-qd aria-label="Distance"><option value="0.5">0.5 km</option><option value="1">1 km</option><option value="2" selected>2 km</option><option value="3">3 km</option><option value="5">5 km</option><option value="8">8 km</option></select>
      <select data-qa aria-label="Direction">${COMPASS.map((c, i) => `<option value="${i * 45}">${c}</option>`).join('')}</select>
      <button type="button" data-qset>Set</button></div>
      <label class="f-field" style="margin-top:10px">Leave
        <select data-leave><option value="0">at touchdown</option><option value="6">6 h after touchdown</option><option value="24">1 day after</option><option value="72">3 days after</option><option value="168">7 days after</option></select></label>
      <div class="f-row"><button type="button" class="f-primary" data-plan disabled>Plan the drive</button><span class="f-note dv-status" data-status aria-live="polite"></span></div>
    </div>
    <div data-result></div>`;
  const $ = (s) => panel.querySelector(s);
  const resultEl = $('[data-result]');

  // ---- Helpers ----------------------------------------------------------------------
  const isPolar = () => app.site && app.site.lat <= DRIVE_LAT;
  const vehicle = () => VEHICLES[st.vehicle];
  const status = (t) => { $('[data-status]').textContent = t || ''; };
  const goalWords = () => {
    if (!st.goal) return 'Click the map to set a destination, or:';
    const a = toSouthPolar(app.site.lat, app.site.lon), b = toSouthPolar(st.goal.lat, st.goal.lon);
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    // Bearing from the landing site: local north points away from the pole.
    const rho = Math.hypot(a.x, a.y) || 1, nx = a.x / rho, ny = a.y / rho;
    const dx = b.x - a.x, dy = b.y - a.y;
    const az = ((Math.atan2(dx * ny - dy * nx, dx * nx + dy * ny) * 180) / Math.PI + 360) % 360;
    return `Destination: <b>${km(d)} ${COMPASS[Math.round(az / 45) % 8]}</b> of the landing site. Click the map to move it.`;
  };

  function renderControls() {
    panel.querySelectorAll('[data-veh]').forEach((b) => { const on = b.dataset.veh === st.vehicle; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', String(on)); });
    $('[data-veh-note]').textContent = vehicle().note;
    $('[data-goal]').innerHTML = goalWords();
    $('[data-leave]').value = String(st.offsetH);
    if (![...$('[data-leave]').options].some((o) => o.value === String(st.offsetH))) {
      const o = document.createElement('option'); o.value = String(st.offsetH); o.textContent = `${dur(st.offsetH)} after touchdown`; $('[data-leave]').appendChild(o); $('[data-leave]').value = String(st.offsetH);
    }
    $('[data-plan]').disabled = !st.goal || st.busy || !isPolar();
    pane.querySelectorAll('[data-z]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.z) === st.half));
    hint.innerHTML = !isPolar()
      ? 'Drive planning works near the south pole, where NASA’s 20 m terrain is loaded (within about 160 km of the pole). Pick a south-polar site in step 1.'
      : st.goal ? `${esc(vehicle().label)} · ${goalWords().replace(' Click the map to move it.', '')}` : `<b>Click the map</b> to choose where the ${esc(vehicle().short)} should go.`;
  }

  // ---- Terrain around the site --------------------------------------------------------
  const BASE = `${import.meta.env.BASE_URL}data`;
  async function loadAround(points) {
    await app.ensureTerrain?.();
    await Promise.all(points.map((p) => ensureHiresTile(p.lat, p.lon, BASE).catch(() => false)));
    return getSharedTerrain();
  }
  async function ensureArea() {
    if (!isPolar()) { st.areaKey = ''; map.clearArea(); renderControls(); return; }
    const key = `${app.site.lat},${app.site.lon}|${st.half}`;
    if (key === st.areaKey) return;
    st.areaKey = key;
    hint.textContent = 'Loading the 20 m terrain around the landing site…';
    const c = toSouthPolar(app.site.lat, app.site.lon), h = st.half;
    const corners = [[-h, -h], [h, -h], [-h, h], [h, h]].map(([dx, dy]) => fromSouthPolar(c.x + dx, c.y + dy));
    let terrain = null;
    try { terrain = await loadAround([app.site, ...corners]); } catch { terrain = null; }
    if (key !== st.areaKey) return;
    if (!terrain) { st.areaKey = ''; hint.textContent = 'The terrain could not be loaded. Check the connection and open this step again.'; return; }
    map.setArea(terrain, app.site, st.half);
    map.setVehicleSlope(vehicle().maxSlopeDeg);
    map.setGoal(st.goal);
    if (st.result) map.setRoute(st.result.route, st.result.sim.stops);
    renderControls();
  }

  // ---- Planning -------------------------------------------------------------------------
  function setGoal(p) {
    st.goal = { lat: p.lat, lon: p.lon };
    // Zoom the map out if the destination would be off it.
    const a = toSouthPolar(app.site.lat, app.site.lon), b = toSouthPolar(p.lat, p.lon);
    const need = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 1.15;
    if (need > st.half) { st.half = ZOOMS.find((z) => z >= need) ?? ZOOMS[ZOOMS.length - 1]; if (app.view === 'drive') ensureArea(); }
    map.setGoal(st.goal);
    renderControls();
    plan();
  }

  async function plan() {
    if (!st.goal || !isPolar()) return;
    const run = ++st.run;
    const stale = () => run !== st.run;
    st.busy = true; renderControls();
    stopReplay();
    const site = app.site, goal = st.goal, v = vehicle();
    try {
      status('Loading terrain…');
      const mid = { lat: (site.lat + goal.lat) / 2, lon: site.lon + ((((goal.lon - site.lon) + 540) % 360) - 180) / 2 };
      const terrain = await loadAround([site, goal, mid]);
      if (stale()) return;
      status('Finding a route…');
      const route = await runSliced(planRoute(terrain, site, goal, v), { isCancelled: stale });
      if (!route || stale()) return;
      if (!route.ok) { st.result = null; map.setRoute(null); resultEl.innerHTML = `<div class="f-v red"><span class="f-light">✕</span><div><b>No route</b><small>${esc(route.reason)}</small></div></div>`; status(''); return; }
      status(`Checking sunlight along the route (${Math.round(route.lengthM / CHECKPOINT_M) + 1} points)…`);
      const cps = await runSliced(routeCheckpoints(terrain, route), { isCancelled: stale });
      if (!cps || stale()) return;
      status('Timing the drive…');
      await new Promise((r) => setTimeout(r, 0));
      const departMs = app.windowStartMs + st.offsetH * HOUR;
      const study = departureStudy(route, cps, v, departMs, { offsetsH: offsets() });
      if (stale() || app.site !== site) return;
      const sim = study.sens.find((x) => x.offsetH === 0).sim;
      st.result = { route, cps, study, sim, vehicle: v, vehicleId: st.vehicle, departMs, site: { ...site }, goal: { ...goal } };
      map.setRoute(route, sim.stops);
      renderResult();
      status('');
      window.dispatchEvent(new Event('lsp-drive'));
    } finally {
      if (!stale()) { st.busy = false; renderControls(); }
    }
  }

  function verdictOf(r) {
    const { sim, study, vehicle: v } = r;
    if (!sim.arrived) return { tone: 'red', mark: '✕', head: 'Does not get there', text: `In ${Math.round((sim.track[sim.track.length - 1].t - sim.departMs) / DAY)} days it covers ${km(sim.distanceM)} of ${km(r.route.lengthM)}: ${sim.drivingH < 0.5 ? 'the start never has ' + (v.needEarth ? 'sunlight and Earth together' : 'sunlight') + ' then' : 'it keeps waiting for ' + (v.needEarth ? 'sunlight and Earth' : 'sunlight')}.` };
    const dark = sim.stops.find((x) => x.tooLongDark);
    if (dark) return { tone: 'red', mark: '✕', head: 'Too long in the dark', text: `A stop ${km(dark.distM)} along waits ${dur(dark.darkHours)} without sunlight; this vehicle is planned for at most ${v.maxDarkH} h in the dark.` };
    const shaky = study.sens.filter((x) => !isSafe(x.sim)).length;
    const nearLimit = sim.longestDarkH > v.maxDarkH * 0.5;
    if (shaky || nearLimit) return { tone: 'amber', mark: '!', head: 'Arrives, with care', text: [shaky ? `leaving ${study.sens.filter((x) => !isSafe(x.sim)).map((x) => `${x.offsetH > 0 ? '+' : '−'}${Math.abs(x.offsetH)} h`).join(', ')} would not be safe` : null, nearLimit ? `the longest dark stop (${dur(sim.longestDarkH)}) is over half what it survives` : null].filter(Boolean).join('; ') + '.' };
    return { tone: 'green', mark: '✓', head: 'Arrives safely', text: `Every stop is within what this vehicle can take in the dark, and leaving up to 4 h earlier or later works too.` };
  }

  function renderResult() {
    const r = st.result;
    if (!r) { resultEl.innerHTML = ''; return; }
    const { route, sim, study, vehicle: v } = r;
    const vd = verdictOf(r);
    const sens = study.sens.map((x) => `<tr class="${x.offsetH === 0 ? 'is-now' : ''}"><td>${x.offsetH === 0 ? 'As planned' : `${x.offsetH > 0 ? '+' : '−'}${Math.abs(x.offsetH)} h`}</td><td>${x.sim.arrived ? dur(x.sim.totalH) : '—'}</td><td>${x.sim.arrived ? dur(x.sim.longestDarkH) : '—'}</td><td>${isSafe(x.sim) ? '<span class="dv-ok">safe</span>' : '<span class="dv-bad">no</span>'}</td></tr>`).join('');
    const best = study.best;
    const bestTxt = best
      ? (best.offsetH === 0 ? '<p class="f-note">Leaving as planned is already the fastest safe start in the next 30 days.</p>'
        : `<p class="f-note"><b>Fastest safe start in the next 30 days:</b> leave ${when(r.departMs + best.offsetH * HOUR)}, arrive in ${dur(best.sim.totalH)}. <button type="button" class="f-linkbtn" data-best>Leave then</button></p>`)
      : '<p class="f-note"><b>No safe start in the next 30 days</b> with these rules. Try another destination or vehicle.</p>';
    const stops = sim.stops.slice(0, 6).map((s, i) => `<li class="${s.tooLongDark ? 'is-bad' : ''}"><b>Stop ${i + 1}</b> · ${km(s.distM)} along · waits ${dur(s.hours)} (${s.reason})${s.darkHours > 0 ? `, ${dur(s.darkHours)} dark` : ''}</li>`).join('');
    resultEl.innerHTML = `
      <div class="f-v ${vd.tone}"><span class="f-light">${vd.mark}</span><div><b>${vd.head}</b><small>${esc(vd.text)}</small></div></div>
      <div class="dv-stats">
        <div><small>Route</small><b>${km(route.lengthM)}</b><span>${km(route.straightM)} in a straight line</span></div>
        <div><small>Time</small><b>${sim.arrived ? dur(sim.totalH) : '—'}</b><span>${dur(sim.drivingH)} moving</span></div>
        <div><small>Steepest</small><b>${route.maxGradeDeg.toFixed(1)}°</b><span>limit ${v.maxSlopeDeg}°</span></div>
        <div><small>Stops</small><b>${sim.stops.length}</b><span>${sim.stops.length ? `longest dark ${dur(sim.longestDarkH)}` : 'none'}</span></div>
      </div>
      <div class="f-row f-wrap"><button type="button" class="f-primary" data-watch>${icon('play', 14)} Watch the drive</button><button type="button" data-3d>${icon('mountain', 14)} In Terrain 3D ↗</button></div>
      ${profileChart(route, sim)}
      ${driveTimelineChart(sim, v)}
      ${stops ? `<div class="f-card dv-stops"><b>Stops</b><ul>${stops}</ul>${sim.stops.length > 6 ? `<p class="f-note">and ${sim.stops.length - 6} more</p>` : ''}</div>` : ''}
      <div class="f-card"><b>If you leave earlier or later</b>
        <table class="dv-sens"><thead><tr><th>Leave</th><th>Takes</th><th>Longest dark</th><th>Safe</th></tr></thead><tbody>${sens}</tbody></table>${bestTxt}</div>
      <details class="f-more"><summary>How this is worked out, and its limits</summary>
        <p class="f-note">The route is the cheapest way across NASA’s LOLA terrain (${route.cellM} m grid, ${route.finestM} m data), never steeper than ${v.maxSlopeDeg}° along the way or across the ground. Steeper ground costs more (weight ${COST.slope}) and so does climbing (${COST.climb} m of flat driving per metre up); these weights are our choice, as no published lunar values exist. Then the drive is played forward in ${STEP_MIN}-minute steps: it moves only with at least ${Math.round(SUN_NEEDED * 100)}% of the Sun’s disk above the real skyline${v.needEarth ? ' and Earth’s centre in view' : ''}, checked at points every ${CHECKPOINT_M} m with the full LOLA skyline. ${esc(v.note)}</p>
        <p class="f-note"><b>Limits:</b> 20 m terrain cannot show boulders, small craters or 20 cm steps, and no rock map covers the pole, so this is a planning sketch, not a path to drive. Earth in view is geometry, not a radio link.</p></details>`;
    resultEl.querySelector('[data-watch]').addEventListener('click', () => { show(); play(true); });
    resultEl.querySelector('[data-3d]').addEventListener('click', () => open3d());
    resultEl.querySelector('[data-best]')?.addEventListener('click', () => { st.offsetH = best.offsetH + st.offsetH; renderControls(); retime(); });
    // Replay bar
    bar.hidden = false;
    scrub.value = '0';
    setReplay(0);
  }

  /** Departure offsets to compare: up to 4 h either way, never before touchdown. */
  const offsets = () => [-4, -2, 0, 2, 4].filter((h) => st.offsetH + h >= 0);

  /** Same route, new departure: only the timing is redone (debounced, off the click). */
  let retimeTimer = 0;
  function retime() {
    const r = st.result;
    if (!r) return plan();
    clearTimeout(retimeTimer);
    const run = ++st.run;
    status('Re-timing the drive…');
    retimeTimer = setTimeout(() => {
      if (run !== st.run || st.result !== r) return;
      const departMs = app.windowStartMs + st.offsetH * HOUR;
      const study = departureStudy(r.route, r.cps, r.vehicle, departMs, { offsetsH: offsets() });
      if (run !== st.run || st.result !== r) return;
      Object.assign(r, { study, sim: study.sens.find((x) => x.offsetH === 0).sim, departMs });
      map.setRoute(r.route, r.sim.stops);
      renderResult();
      status('');
      window.dispatchEvent(new Event('lsp-drive'));
    }, 250);
  }

  // ---- Replay ---------------------------------------------------------------------------
  let playing = false, speed = 1, raf = 0, lastT = 0, u = 0;
  const span = () => { const s = st.result?.sim; return s ? (s.arriveMs ?? s.track[s.track.length - 1].t) - s.departMs : 0; };
  function stateAt(ms) {
    const tr = st.result.sim.track;
    let lo = 0, hi = tr.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m].t <= ms) lo = m; else hi = m; }
    const a = tr[lo], b = tr[hi], f = b.t > a.t ? Math.min(1, Math.max(0, (ms - a.t) / (b.t - a.t))) : 0;
    return { s: a.s + (b.s - a.s) * f, sun: a.sun, earth: a.earth, moving: b.s > a.s };
  }
  function setReplay(frac) {
    u = Math.min(1, Math.max(0, frac));
    const r = st.result;
    if (!r) return;
    const ms = r.sim.departMs + u * span();
    const x = stateAt(ms);
    map.setRover(x.s, ms);
    scrub.value = String(Math.round(u * 1000));
    const dayN = 1 + Math.floor((ms - r.sim.departMs) / DAY);
    cap.innerHTML = `<b>Day ${dayN}</b> · ${when(ms)} · ${x.moving ? 'driving' : u >= 1 && r.sim.arrived ? 'arrived' : 'waiting'} · ${km(x.s)} of ${km(r.route.lengthM)} · Sun ${x.sun == null ? '—' : x.sun >= SUN_NEEDED ? 'up' : x.sun > 0 ? 'partly' : 'down'} · Earth ${x.earth == null ? '—' : x.earth ? 'in view' : 'hidden'}`;
  }
  function frame(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
    setReplay(u + (dt / 20) * speed);
    if (u >= 1) { play(false); return; }
    raf = requestAnimationFrame(frame);
  }
  function play(on) {
    if (!st.result) return;
    playing = on;
    pane.querySelector('[data-d="play"]').innerHTML = icon(on ? 'pause' : 'play', 18);
    pane.querySelector('[data-d="play"]').setAttribute('aria-label', on ? 'Pause' : 'Play the drive');
    if (on) { if (u >= 1) setReplay(0); lastT = performance.now(); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf);
  }
  function stopReplay() { play(false); map.clearRover(); bar.hidden = true; }
  pane.querySelector('[data-d="play"]').addEventListener('click', () => play(!playing));
  scrub.addEventListener('input', () => { play(false); setReplay(Number(scrub.value) / 1000); });
  pane.querySelector('[data-d="speed"]').addEventListener('click', (e) => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; e.currentTarget.textContent = `${speed}×`; });

  // ---- Terrain 3D -------------------------------------------------------------------------
  function open3d() {
    const r = st.result;
    if (!r) return;
    const p = new URLSearchParams({ from: 'pro', site: `${r.site.lat.toFixed(5)},${r.site.lon.toFixed(5)}`, t: new Date(r.sim.departMs).toISOString().slice(0, 16) + 'Z', drive: driveParam() });
    window.open(`${import.meta.env.BASE_URL}planner.html#${p.toString()}`, '_blank', 'noopener');
  }
  /** goal lat,lon,vehicle,leave-offset-hours: enough to plan the same drive again. */
  function driveParam() {
    return st.goal ? `${st.goal.lat.toFixed(5)},${st.goal.lon.toFixed(5)},${st.vehicle},${st.offsetH}` : '';
  }

  // ---- Wiring -------------------------------------------------------------------------------
  panel.querySelectorAll('[data-veh]').forEach((b) => b.addEventListener('click', () => {
    st.vehicle = b.dataset.veh; map.setVehicleSlope(vehicle().maxSlopeDeg); renderControls(); if (st.goal) plan();
  }));
  $('[data-qset]').addEventListener('click', () => {
    if (!isPolar()) return;
    const dkm = Number($('[data-qd]').value), azLocal = Number($('[data-qa]').value);
    setGoal(destination(app.site.lat, app.site.lon, azLocal, dkm * 1000));
  });
  $('[data-leave]').addEventListener('change', (e) => { st.offsetH = Number(e.target.value); if (st.result) retime(); });
  $('[data-plan]').addEventListener('click', () => plan());
  pane.querySelectorAll('[data-z]').forEach((b) => b.addEventListener('click', () => { st.half = Number(b.dataset.z); ensureArea(); renderControls(); }));

  function show() { switchSubView('drive'); }
  window.addEventListener('lsp-view', (e) => {
    const on = e.detail === 'drive';
    pane.classList.toggle('hidden', !on);
    tab.classList.toggle('is-on', on);
    tab.setAttribute('aria-selected', String(on));
    if (on) { ensureArea(); requestAnimationFrame(() => map.draw()); } else play(false);
  });

  // A new site or date makes the old drive stale.
  let siteKey = '';
  function refresh() {
    const k = `${app.site?.lat},${app.site?.lon}`;
    if (k !== siteKey) {
      siteKey = k; st.result = null; st.areaKey = '';
      // Any plan still running belongs to the old site.
      st.run++; st.busy = false; clearTimeout(retimeTimer);
      // Keep the destination only if this vehicle could still reach it from the new site.
      if (st.goal && app.site) {
        const a = toSouthPolar(app.site.lat, app.site.lon), b = toSouthPolar(st.goal.lat, st.goal.lon);
        if (app.site.lat > DRIVE_LAT || Math.hypot(b.x - a.x, b.y - a.y) > vehicle().maxKm * 1000) st.goal = null;
      }
      map.setGoal(st.goal); map.setRoute(null); resultEl.innerHTML = ''; stopReplay();
      if (app.view === 'drive') ensureArea();
    } else if (st.result && !st.busy && st.result.departMs !== app.windowStartMs + st.offsetH * HOUR) {
      retime();
    }
    renderControls();
  }

  /** Apply a shared link's drive=lat,lon,vehicle,offset and plan it. */
  function applyParam(s) {
    const [lat, lon, veh, off] = String(s || '').split(',');
    if (!Number.isFinite(+lat) || !Number.isFinite(+lon)) return false;
    if (VEHICLES[veh]) st.vehicle = veh;
    st.offsetH = Number.isFinite(+off) ? +off : 0;
    setGoal({ lat: +lat, lon: +lon });
    return true;
  }

  /** For the report and the JSON export. */
  function summary() {
    const r = st.result;
    if (!r) return null;
    const vd = verdictOf(r);
    return {
      vehicle: r.vehicle.label, verdict: vd.head, verdictDetail: vd.text,
      from: { lat: r.site.lat, lon: r.site.lon }, to: r.goal,
      departUtc: new Date(r.sim.departMs).toISOString(), arriveUtc: r.sim.arriveMs ? new Date(r.sim.arriveMs).toISOString() : null,
      routeKm: +(r.route.lengthM / 1000).toFixed(3), straightKm: +(r.route.straightM / 1000).toFixed(3),
      climbM: Math.round(r.route.climbM), descentM: Math.round(r.route.descentM), steepestDeg: +r.route.maxGradeDeg.toFixed(1), slopeLimitDeg: r.vehicle.maxSlopeDeg,
      totalHours: +r.sim.totalH.toFixed(2), movingHours: +r.sim.drivingH.toFixed(2), stops: r.sim.stops.map((s) => ({ alongKm: +(s.distM / 1000).toFixed(2), hours: +s.hours.toFixed(2), darkHours: +s.darkHours.toFixed(2), reason: s.reason, tooLongInDark: s.tooLongDark })),
      sensitivity: r.study.sens.map((x) => ({ leaveOffsetH: x.offsetH, arrives: x.sim.arrived, hours: x.sim.arrived ? +x.sim.totalH.toFixed(2) : null, safe: isSafe(x.sim) })),
      method: `A* on a ${r.route.cellM} m grid of LOLA ${r.route.finestM} m terrain, slope limit ${r.vehicle.maxSlopeDeg}°, cost weights slope ${COST.slope} / climb ${COST.climb}; timing in ${STEP_MIN}-min steps with full LOLA skylines every ${CHECKPOINT_M} m. A planning sketch: 20 m terrain cannot show boulders or small steps.`,
      path: r.route.points.filter((_, i, a) => i % Math.max(1, Math.round(a.length / 60)) === 0 || i === a.length - 1).map((p) => [+p.lat.toFixed(5), +p.lon.toFixed(5)]),
    };
  }
  function reportHtml() {
    const r = st.result;
    if (!r) return '';
    const vd = verdictOf(r);
    return `<section class="r-sec r-drive"><h3>Drive: ${esc(r.vehicle.label)}</h3>
      <p><b>${vd.head}.</b> ${esc(vd.text)} ${km(r.route.lengthM)} from the landing site, leaving ${when(r.sim.departMs)}${r.sim.arriveMs ? `, arriving ${when(r.sim.arriveMs)} (${dur(r.sim.totalH)}, ${dur(r.sim.drivingH)} moving)` : ''}; steepest ${r.route.maxGradeDeg.toFixed(1)}° (limit ${r.vehicle.maxSlopeDeg}°), ${r.sim.stops.length} stop${r.sim.stops.length === 1 ? '' : 's'}.</p>
      ${profileChart(r.route, r.sim)}${driveTimelineChart(r.sim, r.vehicle)}
      <p class="f-note">A planning sketch on 20 m terrain: it cannot show boulders or small steps.</p></section>`;
  }

  renderControls();
  const subtitle = () => { const r = st.result; return r ? `${km(r.route.lengthM)} · ${r.sim.arrived ? dur(r.sim.totalH) : 'does not arrive'}` : ''; };
  return { panel, refresh, show, applyParam, driveParam, summary, reportHtml, subtitle, get hasResult() { return !!st.result; }, play };
}
