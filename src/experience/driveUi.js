// Drive: plan a short drive from the landing site (Professional mode, step 5).
//
// The centre of the screen becomes a map of the 20 m LOLA terrain around the landing
// site (driveMap.js); the step panel holds the vehicle, the destination and the results.
// Engine: src/core/route.js (where to drive) and src/core/drive.js (when to drive).

import { VEHICLES, planRoute, COST } from '../core/route.js';
import { routeCheckpoints, departureStudy, isSafe, DRIVE_LIMITS, CHECKPOINT_M, STEP_MIN, SUN_NEEDED } from '../core/drive.js';
import { runSliced } from '../core/planning.js';
import { getSharedTerrain, ensureHiresTile } from '../core/horizon.js';
import { destination, toSouthPolar, fromSouthPolar } from '../core/geo.js';
import { createDriveMap } from './driveMap.js';
import { profileChart, driveTimelineChart } from './driveCharts.js';
import { icon } from './icons.js';
import { reducedMotion } from '../ui/motion.js';
import { routeConfidence, DEFAULT_RUNS, SLOPE_ERR_P95_DEG } from '../core/routeConfidence.js';
import { loadErrGrid } from '../core/heightErr.js';

const HOUR = 3600000, DAY = 86400000;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const when = (ms) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }) + ' UTC';
const dur = (h) => (h >= 48 ? `${(h / 24).toFixed(1)} days` : h >= 1 ? `${h.toFixed(h >= 10 ? 0 : 1)} h` : `${Math.round(h * 60)} min`);
const km = (m) => `${(m / 1000).toFixed(m >= 10000 ? 1 : 2)} km`;
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** Map half-widths: 6, 12, 24 and 48 km across (48 km shows the longest reach, 20 km, whole). */
const ZOOMS = [3000, 6000, 12000, 24000];
/** Drive planning needs the 20 m tiles: within ~160 km of the pole (about 84.7° S). */
export const DRIVE_LAT = -84.6;

export function mountDrive({ app, viewTabs, switchSubView, openStep, getGlobe }) {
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
    <div class="dv-legend"><span><i class="dv-k-reach"></i> How far this vehicle may go</span><span><i class="dv-k-steep"></i> Too steep for this vehicle</span><span><i class="dv-k-coarse"></i> No 20 m terrain (no routes)</span><span class="dv-l-extra"><i class="dv-k-shadow"></i> In shadow (during the replay)</span><span class="dv-l-extra"><i class="dv-k-stop"></i> Stop</span></div>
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
  const map = createDriveMap(canvas, { onPick: (p) => pick(p), onHover: (p) => hover(p) });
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
      <p class="dv-reach" data-reach></p>
      <p class="f-note" data-veh-note></p></div>
    <div class="f-card"><b>Where to?</b>
      <p class="f-note" data-goal>Click the map to set a destination, or:</p>
      <div class="f-row f-wrap dv-quick"><select data-qd aria-label="Distance">${[0.5, 1, 2, 3, 5, 8, 10, 15, 20].map((d) => `<option value="${d}"${d === 2 ? ' selected' : ''}>${d} km</option>`).join('')}</select>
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
  const status = (t) => { const el = $('[data-status]'); el.textContent = t || ''; if (t && !t.startsWith('Click the map or press Set') && !t.startsWith('Driving needs')) delete el.dataset.hint; };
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
    $('[data-reach]').innerHTML = `Plans up to <b>${vehicle().maxKm} km</b> from the landing site, on NASA’s 20 m terrain (within about 160 km of the south pole).`;
    // Quick distances beyond this vehicle's reach can't be chosen.
    const qd = $('[data-qd]');
    [...qd.options].forEach((o) => { o.disabled = Number(o.value) > vehicle().maxKm; });
    if (Number(qd.value) > vehicle().maxKm) qd.value = [...qd.options].filter((o) => !o.disabled).pop().value;
    $('[data-goal]').innerHTML = goalWords();
    $('[data-leave]').value = String(st.offsetH);
    if (![...$('[data-leave]').options].some((o) => o.value === String(st.offsetH))) {
      const o = document.createElement('option'); o.value = String(st.offsetH); o.textContent = `${dur(st.offsetH)} after touchdown`; $('[data-leave]').appendChild(o); $('[data-leave]').value = String(st.offsetH);
    }
    // A disabled button is silent, so say why in the status line next to it (the busy
    // steps write their own progress text, so leave those alone).
    // Only truly disabled while planning. With no destination (or off the pole) the button
    // stays pressable so that pressing it can explain itself, and is marked aria-disabled.
    const planBtn = $('[data-plan]');
    const blocked = !st.goal || !isPolar();
    planBtn.disabled = st.busy;
    planBtn.classList.toggle('is-blocked', blocked && !st.busy);
    const why = st.busy ? '' : !isPolar() ? 'Driving needs the 20 m south-pole terrain: pick a south-polar site in step 1.' : !st.goal ? 'Click the map or press Set first to choose a destination.' : '';
    const statusEl = $('[data-status]');
    if (why) { status(why); statusEl.dataset.hint = '1'; }
    else if (statusEl.dataset.hint) { status(''); delete statusEl.dataset.hint; }
    planBtn.setAttribute('aria-disabled', planBtn.disabled || blocked ? 'true' : 'false');
    if (why) planBtn.title = why; else planBtn.removeAttribute('title');
    pane.querySelectorAll('[data-z]').forEach((b) => b.classList.toggle('is-on', Number(b.dataset.z) === st.half));
    hint.innerHTML = !isPolar()
      ? 'Drive planning works near the south pole, where NASA’s 20 m terrain is loaded (within about 160 km of the pole). Pick a south-polar site in step 1.'
      : st.goal ? `${esc(vehicle().label)} · ${goalWords().replace(' Click the map to move it.', '')}` : `<b>Click the map</b> inside the ring to choose where the ${esc(vehicle().short)} should go (up to ${vehicle().maxKm} km).`;
    hint.classList.remove('is-warn');
    hintBase = hint.innerHTML;
  }

  // ---- Pointer feedback: say why a spot can't be chosen before it is clicked ---------
  let hintBase = '';
  const whyNot = (p) => (!p.has20
    ? 'No 20 m terrain there: routes are planned only on NASA’s 20 m data (within about 160 km of the south pole).'
    : !p.inReach ? `Too far: the ${esc(vehicle().short)} is planned up to ${vehicle().maxKm} km from the landing site (this spot is ${km(p.distM)}).` : null);
  function hover(p) {
    if (!isPolar()) return;
    const why = p && whyNot(p);
    hint.classList.toggle('is-warn', !!why);
    hint.innerHTML = why || (p && !st.goal ? `${hintBase} <span class="dv-dist">${km(p.distM)} from the landing site</span>` : hintBase);
  }
  function pick(p) {
    const why = whyNot(p);
    if (why) { hint.classList.add('is-warn'); hint.innerHTML = why; return; }
    setGoal(p);
  }
  /** The smallest map that shows the vehicle's whole reach ring. */
  const fitReach = () => ZOOMS.find((z) => z >= vehicle().maxKm * 1000 * 1.1) ?? ZOOMS[ZOOMS.length - 1];
  const setReach = (animate, force = false) => map.setReach(vehicle().maxKm * 1000, `${vehicle().short}: up to ${vehicle().maxKm} km`, { animate, force });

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
    // Points no more than ~12 km apart: each loads the 20 m tiles within 10 km of it.
    const k = Math.max(1, Math.ceil(h / 12000)), pts = [];
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) pts.push(fromSouthPolar(c.x + (a * h) / k, c.y + (b * h) / k));
    let terrain = null;
    try { terrain = await loadAround(pts); } catch { terrain = null; }
    if (key !== st.areaKey) return;
    if (!terrain) { st.areaKey = ''; hint.textContent = 'The terrain could not be loaded. Check the connection and open this step again.'; return; }
    map.setArea(terrain, app.site, st.half);
    map.setVehicleSlope(vehicle().maxSlopeDeg);
    setReach(false);
    map.setGoal(st.goal);
    if (st.result) map.setRoute(st.result.route, st.result.sim.stops);
    renderControls();
  }

  // ---- How sure? NASA's height error and the GitHub check's summary (loaded once) -----
  let errGrid, checkSummary;
  const errReady = () => (errGrid !== undefined ? Promise.resolve(errGrid) : loadErrGrid(`${BASE}/`).then((g) => (errGrid = g)));
  const checkReady = () => (checkSummary !== undefined ? Promise.resolve(checkSummary)
    : fetch(`${BASE}/drive_check_summary.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => (checkSummary = j)));

  /** The wobble test for the current result, in the background; updates the card as it goes. */
  async function checkSure(r, terrain) {
    const run = st.run, stale = () => run !== st.run || st.result !== r;
    r.conf = { busy: true, done: 0, runs: DEFAULT_RUNS };
    renderSure();
    const [eg] = await Promise.all([errReady(), checkReady()]);
    if (stale()) return;
    r.errSiteM = eg?.errAt(toSouthPolar(r.site.lat, r.site.lon).x, toSouthPolar(r.site.lat, r.site.lon).y) ?? null;
    const conf = await runSliced(routeConfidence(terrain, r.site, r.goal, r.vehicle, r.route, {
      errAt: eg?.errAt || null,
      onRun: (k) => { if (!stale()) { r.conf.done = k; renderSure(); } },
    }), { isCancelled: stale });
    if (!conf || stale()) return;
    r.conf = { ...conf, busy: false, errSource: eg ? 'nasa' : 'fallback' };
    renderSure();
    window.dispatchEvent(new Event('lsp-drive'));
  }

  function sureHtml(r) {
    const c = r.conf, v = r.vehicle;
    const lvl = c && !c.busy ? c.level : null;
    const badge = lvl ? `<span class="dv-lvl is-${lvl}">${lvl === 'high' ? 'High confidence' : lvl === 'medium' ? 'Medium confidence' : 'Low confidence'}</span>` : '';
    const nasa = checkSummary?.routes;
    const plan = !c ? '' : c.busy
      ? `<p class="f-note dv-busy">Re-planning on terrain nudged by NASA’s height error… ${c.done} of ${c.runs}</p>`
      : `<p class="dv-sure-text">${esc(c.text)}</p>${c.tight ? `<p class="dv-sure-warn">! ${esc(c.tightText)}</p>` : ''}`;
    return `<div class="f-card dv-sure" data-sure><div class="dv-sure-head"><b>How sure is this?</b>${badge}</div>
      ${plan}
      <ul class="dv-sure-list">
        <li class="ok">Never steeper than ${v.maxSlopeDeg}° on any 20 m cell along the way (NASA LOLA terrain)</li>
        <li class="ok">Sun and Earth checked every ${CHECKPOINT_M} m against the full skyline</li>
        ${nasa ? `<li class="ok">Planner checked against NASA’s own 20 m slope map: on ${nasa.planned} test routes, ${(nasa.pointsOverLimitBeyondErrShare * 100).toFixed(nasa.pointsOverLimitBeyondErrShare < 0.001 ? 2 : 1)}% of points were steeper than the limit by more than NASA’s slope error</li>` : ''}
        <li class="est">${r.errSiteM != null ? `Heights here are known to about ±${r.errSiteM < 0.95 ? r.errSiteM.toFixed(2) : r.errSiteM.toFixed(1)} m (NASA’s error map)` : 'NASA’s height-error map is not loaded, so the re-plans assume ±1 m everywhere'}; slopes match NASA’s own slope map to ${checkSummary?.slopes ? `${checkSummary.slopes.rmsDeg}° on average (95% within ${SLOPE_ERR_P95_DEG}°)` : `about ${SLOPE_ERR_P95_DEG}°`}</li>
        <li class="est">Rocks, small craters and steps under about 20–40 m are not in any map of the pole</li>
        <li class="est">Speeds are planning values, not measurements</li>
      </ul>
      <p class="f-note">A screening plan for choosing where to go, not a path to drive. <a href="https://github.com/Arairo/IMPROVED_lunarmoon-/blob/main/docs/validation/drive-check.md" target="_blank" rel="noopener">How the planner was checked ↗</a></p></div>`;
  }
  function renderSure() {
    const el = resultEl.querySelector('[data-sure]');
    if (el && st.result) el.outerHTML = sureHtml(st.result);
  }

  // ---- Planning -------------------------------------------------------------------------
  function setGoal(p) {
    st.goal = { lat: p.lat, lon: p.lon };
    // Fit the map to the drive: the smallest size that shows both ends with room around.
    const a = toSouthPolar(app.site.lat, app.site.lon), b = toSouthPolar(p.lat, p.lon);
    const need = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 1.25;
    const fit = ZOOMS.find((z) => z >= need) ?? ZOOMS[ZOOMS.length - 1];
    if (fit !== st.half) { st.half = fit; if (app.view === 'drive') ensureArea(); }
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
      map.setRoute(route, sim.stops, { animate: true });
      renderResult();
      status('');
      window.dispatchEvent(new Event('lsp-drive'));
      checkSure(st.result, terrain);
    } finally {
      if (!stale()) { st.busy = false; renderControls(); }
    }
  }

  /** How long the simulation actually followed this drive, against the limit. */
  function followedFor(sim) {
    const days = (sim.track[sim.track.length - 1].t - sim.departMs) / DAY;
    return days >= DRIVE_LIMITS.simDays - 0.5 ? `Followed for the full ${DRIVE_LIMITS.simDays}-day limit` : `Followed for ${days.toFixed(1)} days`;
  }

  function verdictOf(r) {
    const { sim, study, vehicle: v } = r;
    if (!sim.arrived) return { tone: 'red', mark: '✕', head: 'Does not get there', text: `${followedFor(sim)} (see “Why ${DRIVE_LIMITS.searchDays} and ${DRIVE_LIMITS.simDays} days?” below), it covered only ${km(sim.distanceM)} of ${km(r.route.lengthM)}. ${sim.drivingH < 0.5 ? 'The start never has ' + (v.needEarth ? 'sunlight and Earth together' : 'sunlight') + ' then' : 'It keeps waiting for ' + (v.needEarth ? 'sunlight and Earth' : 'sunlight')}.` };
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
      ? (best.offsetH === 0 ? `<p class="f-note">Leaving as planned is already the fastest safe start among the departures tried over the next ${DRIVE_LIMITS.searchDays} days.</p>`
        : `<p class="f-note"><b>Fastest safe start in the next ${DRIVE_LIMITS.searchDays} days:</b> leave ${when(r.departMs + best.offsetH * HOUR)}, arrive in ${dur(best.sim.totalH)}. <button type="button" class="f-linkbtn" data-best>Leave then</button></p>`)
      : `<p class="f-note"><b>Tried every departure in the next ${DRIVE_LIMITS.searchDays} days: none is safe</b> with these rules. Try another destination or vehicle.</p>`;
    // The two numbers answer different questions; say so once, next to both of them.
    const windowsTxt = `<p class="f-note dv-windows"><b>Why ${DRIVE_LIMITS.searchDays} and ${DRIVE_LIMITS.simDays} days?</b> Departures are tried every ${DRIVE_LIMITS.everyH} h over the next ${DRIVE_LIMITS.searchDays} days. That is one lunar day, so every kind of lighting at the start is tried once. Each of those drives is then followed for up to ${DRIVE_LIMITS.simDays} days, so one that must wait out a two-week lunar night still has time to arrive.</p>`;
    const stops = sim.stops.slice(0, 6).map((s, i) => `<li class="${s.tooLongDark ? 'is-bad' : ''}"><b>Stop ${i + 1}</b> · ${km(s.distM)} along · waits ${dur(s.hours)} (${s.reason})${s.darkHours > 0 ? `, ${dur(s.darkHours)} dark` : ''}</li>`).join('');
    resultEl.innerHTML = `
      <div class="f-v ${vd.tone}"><span class="f-light">${vd.mark}</span><div><b>${vd.head}</b><small>${esc(vd.text)}</small></div></div>
      <div class="dv-stats">
        <div><small>Route</small><b>${km(route.lengthM)}</b><span>${km(route.straightM)} in a straight line</span></div>
        <div><small>Time</small><b>${sim.arrived ? dur(sim.totalH) : '—'}</b><span>${dur(sim.drivingH)} moving</span></div>
        <div><small>Steepest</small><b>${route.maxGradeDeg.toFixed(1)}°</b><span>limit ${v.maxSlopeDeg}°</span></div>
        <div><small>Stops</small><b>${sim.stops.length}</b><span>${sim.stops.length ? `longest dark ${dur(sim.longestDarkH)}` : 'none'}</span></div>
      </div>
      ${sureHtml(r)}
      <div class="f-row f-wrap"><button type="button" class="f-primary" data-watch>${icon('play', 14)} Watch the drive</button><button type="button" data-3d>${icon('mountain', 14)} In Terrain 3D ↗</button></div>
      ${profileChart(route, sim)}
      ${driveTimelineChart(sim, v)}
      ${stops ? `<div class="f-card dv-stops"><b>Stops</b><ul>${stops}</ul>${sim.stops.length > 6 ? `<p class="f-note">and ${sim.stops.length - 6} more</p>` : ''}</div>` : ''}
      <div class="f-card"><b>If you leave earlier or later</b>
        <table class="dv-sens"><thead><tr><th>Leave</th><th>Takes</th><th>Longest dark</th><th>Safe</th></tr></thead><tbody>${sens}</tbody></table>${bestTxt}${windowsTxt}</div>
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
    st.vehicle = b.dataset.veh; map.setVehicleSlope(vehicle().maxSlopeDeg);
    // A destination beyond the new vehicle's reach is dropped (with a word why).
    let dropped = false;
    if (st.goal && app.site) {
      const a = toSouthPolar(app.site.lat, app.site.lon), g = toSouthPolar(st.goal.lat, st.goal.lon);
      if (Math.hypot(g.x - a.x, g.y - a.y) > vehicle().maxKm * 1000) { st.goal = null; st.result = null; map.setGoal(null); map.setRoute(null); resultEl.innerHTML = ''; stopReplay(); dropped = true; }
    }
    if (!st.goal) { const z = fitReach(); if (z !== st.half) { st.half = z; if (app.view === 'drive') ensureArea(); } }
    setReach(true);
    renderControls();
    if (dropped) { hint.classList.add('is-warn'); hint.innerHTML = `The destination was beyond the ${esc(vehicle().short)}’s ${vehicle().maxKm} km reach. Click inside the ring to choose a new one.`; }
    if (st.goal) plan();
  }));
  $('[data-qset]').addEventListener('click', () => {
    if (!isPolar()) return;
    const dkm = Number($('[data-qd]').value), azLocal = Number($('[data-qa]').value);
    setGoal(destination(app.site.lat, app.site.lon, azLocal, dkm * 1000));
  });
  $('[data-leave]').addEventListener('change', (e) => { st.offsetH = Number(e.target.value); if (st.result) retime(); });
  $('[data-plan]').addEventListener('click', () => {
    const btn = $('[data-plan]');
    if (btn.getAttribute('aria-disabled') === 'true' && !btn.disabled) {
      // Pressed with nothing to plan: say what is missing, and flash the message.
      const el = $('[data-status]');
      status(isPolar() ? 'Set a destination first: click the map or press Set.' : 'Driving needs the 20 m south-pole terrain: pick a south-polar site in step 1.');
      el.dataset.hint = '1';
      el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash');
      if (isPolar()) $('[data-qset]')?.focus();
      return;
    }
    plan();
  });
  pane.querySelectorAll('[data-z]').forEach((b) => b.addEventListener('click', () => { st.half = Number(b.dataset.z); ensureArea(); renderControls(); }));

  // ---- Opening the step: from the Moon down to the map ---------------------------------
  // The 3D Moon flies to the landing site while the terrain loads, then the map opens out
  // of it (an iris from the centre) and the reach ring draws itself. Skipped in efficient
  // mode, for reduced motion, and when the Moon is not on screen.
  let revealing = false, opening = null;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  function show() {
    if (app.view === 'drive' || opening) return opening;
    const globe = getGlobe?.();
    const globeOn = app.view === 'globe' && !document.getElementById('globeViewport')?.classList.contains('hidden');
    if (reducedMotion() || !globe || !globeOn || !app.site) { switchSubView('drive'); return null; }
    if (!st.goal && !st.result) st.half = fitReach();
    opening = (async () => {
      globe.flyToSite(app.site);
      st.areaKey = '';
      const ready = isPolar() ? ensureArea() : Promise.resolve();
      await Promise.all([wait(850), ready.catch(() => {})]);
      if (app.view !== 'globe') return; // the person moved on meanwhile
      // The map opens over the Moon (still showing underneath), then takes over.
      revealing = true;
      pane.classList.remove('hidden');
      pane.classList.add('dv-reveal');
      map.draw();
      if (map.area) setReach(true, true);
      await wait(720);
      pane.classList.remove('dv-reveal');
      switchSubView('drive');
      revealing = false;
    })().finally(() => { opening = null; });
    return opening;
  }
  window.addEventListener('lsp-view', (e) => {
    const on = e.detail === 'drive';
    pane.classList.toggle('hidden', !on);
    tab.classList.toggle('is-on', on);
    tab.setAttribute('aria-selected', String(on));
    if (on) {
      if (!st.goal && !st.result && !revealing && st.areaKey === '') st.half = fitReach();
      ensureArea(); requestAnimationFrame(() => map.draw());
    } else play(false);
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
      confidence: r.conf && !r.conf.busy ? { level: r.conf.level, summary: r.conf.text, rePlans: r.conf.runs, gotThrough: r.conf.found, sameLine: r.conf.sameLine, sameLineToleranceM: r.conf.toleranceM, slopeMarginDeg: +r.conf.marginDeg.toFixed(1), heightError: r.conf.errSource === 'nasa' ? 'NASA LDEM_80S_20MPP_ADJ_ERR (400 m average)' : '1 m everywhere (NASA error map not loaded)' } : null,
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
      ${r.conf && !r.conf.busy ? `<p><b>How sure: ${r.conf.level}.</b> ${esc(r.conf.text)}${r.conf.tight ? ` ${esc(r.conf.tightText)}` : ''}</p>` : ''}
      <p class="f-note">A planning sketch on 20 m terrain: it cannot show boulders or small steps.</p></section>`;
  }

  renderControls();
  const subtitle = () => { const r = st.result; return r ? `${km(r.route.lengthM)} · ${r.sim.arrived ? dur(r.sim.totalH) : 'does not arrive'}` : ''; };
  return { panel, refresh, show, applyParam, driveParam, summary, reportHtml, subtitle, get hasResult() { return !!st.result; }, play };
}
