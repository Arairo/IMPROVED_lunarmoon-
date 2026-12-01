// Terrain 3D: replay a drive planned in Professional mode (step 5).
//
// The link carries drive=lat,lon,vehicle,leave-offset-hours; the same engine plans it
// again here (src/core/route.js, src/core/drive.js), the route is drawn on the 3D
// terrain, and the replay moves the rover while the scene's clock (and so the Sun and
// the shadows on the terrain) follows the drive.

import { VEHICLES, planRoute } from '../../core/route.js';
import { routeCheckpoints, departureStudy, pointAt, isSafe } from '../../core/drive.js';
import { runSliced } from '../../core/planning.js';
import { addHiresTileTo } from '../../core/horizon.js';

const HOUR = 3600000, DAY = 86400000;
const when = (ms) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }) + ' UTC';
const dur = (h) => (h >= 48 ? `${(h / 24).toFixed(1)} days` : h >= 1 ? `${h.toFixed(1)} h` : `${Math.round(h * 60)} min`);

export function createDriveReplay({ app, getScene, setTime, setStatus, dataUrl, host }) {
  let r = null, playing = false, u = 0, raf = 0, last = 0, speed = 1;
  const box = document.createElement('div');
  box.className = 'dr-box';
  box.hidden = true;
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Drive replay');
  box.innerHTML = `<div class="dr-head"><b data-dr="title">Drive</b><button type="button" class="dr-x" data-dr="close" aria-label="Close the drive replay">×</button></div>
    <p class="dr-sum" data-dr="sum"></p>
    <div class="dr-row"><button type="button" class="dr-play" data-dr="play" aria-label="Play the drive">▶</button>
      <input type="range" min="0" max="1000" value="0" data-dr="scrub" aria-label="Drive time">
      <button type="button" class="dr-speed" data-dr="speed">1×</button>
      <button type="button" class="dr-speed" data-dr="look">View route</button></div>
    <p class="dr-cap" data-dr="cap" aria-live="off"></p>`;
  host.appendChild(box);
  const $ = (k) => box.querySelector(`[data-dr="${k}"]`);

  const span = () => (r ? (r.sim.arriveMs ?? r.sim.track[r.sim.track.length - 1].t) - r.sim.departMs : 0);
  function sAt(ms) {
    const tr = r.sim.track;
    let lo = 0, hi = tr.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m].t <= ms) lo = m; else hi = m; }
    const a = tr[lo], b = tr[hi], f = b.t > a.t ? Math.min(1, Math.max(0, (ms - a.t) / (b.t - a.t))) : 0;
    return { s: a.s + (b.s - a.s) * f, moving: b.s > a.s, sun: a.sun, earth: a.earth };
  }
  function seek(frac) {
    if (!r) return;
    u = Math.min(1, Math.max(0, frac));
    const ms = r.sim.departMs + u * span();
    const x = sAt(ms);
    setTime(ms);
    getScene()?.setRover(pointAt(r.route.points, x.s));
    $('scrub').value = String(Math.round(u * 1000));
    $('cap').textContent = `Day ${1 + Math.floor((ms - r.sim.departMs) / DAY)} · ${when(ms)} · ${x.moving ? 'driving' : u >= 1 && r.sim.arrived ? 'arrived' : 'waiting'} · ${(x.s / 1000).toFixed(2)} of ${(r.route.lengthM / 1000).toFixed(2)} km`;
  }
  function frame(now) {
    if (!playing) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    seek(u + (dt / 25) * speed);
    if (u >= 1) { play(false); return; }
    raf = requestAnimationFrame(frame);
  }
  function play(on) {
    playing = on;
    $('play').textContent = on ? '❚❚' : '▶';
    $('play').setAttribute('aria-label', on ? 'Pause' : 'Play the drive');
    if (on) { if (u >= 1) seek(0); last = performance.now(); raf = requestAnimationFrame(frame); } else cancelAnimationFrame(raf);
  }
  $('play').addEventListener('click', () => play(!playing));
  $('scrub').addEventListener('input', () => { play(false); seek(Number($('scrub').value) / 1000); });
  $('speed').addEventListener('click', () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('speed').textContent = `${speed}×`; });
  $('look').addEventListener('click', () => getScene()?.flyToRoute(r?.route.points));
  $('close').addEventListener('click', () => { play(false); box.hidden = true; getScene()?.clearRoute(); });

  /** Plan the drive from a link parameter and show it. True when it worked. */
  async function load(param) {
    const [lat, lon, vid, off] = String(param || '').split(',');
    const v = VEHICLES[vid] || VEHICLES.viper;
    const goal = { lat: Number(lat), lon: Number(lon) };
    if (!Number.isFinite(goal.lat) || !Number.isFinite(goal.lon) || !app.terrain || !app.site) return false;
    setStatus('Planning the drive from Professional mode…');
    const site = app.site;
    const mid = { lat: (site.lat + goal.lat) / 2, lon: site.lon + ((((goal.lon - site.lon) + 540) % 360) - 180) / 2 };
    const added = await Promise.all([goal, mid].map((p) => addHiresTileTo(app.terrain, p.lat, p.lon, dataUrl).catch(() => false)));
    if (added.some(Boolean)) getScene()?.reloadTerrain?.();
    const route = await runSliced(planRoute(app.terrain, site, goal, v));
    if (!route?.ok) { setStatus(`Drive: ${route?.reason || 'no route'}`); return false; }
    const cps = await runSliced(routeCheckpoints(app.terrain, route));
    // The link's time is the departure (Professional mode sends it that way).
    const departMs = app.windowStartMs;
    const study = departureStudy(route, cps, v, departMs, { offsetsH: [0], searchDays: 0 });
    const sim = study.sens[0].sim;
    const thin = route.points.filter((_, i, a) => i % Math.max(1, Math.round(a.length / 400)) === 0 || i === a.length - 1);
    r = { route, sim, vehicle: v };
    const scene = getScene();
    scene?.setRoute(thin, { stops: sim.stops.map((s) => ({ ...s, h: pointAt(route.points, s.distM).h })), start: { ...route.points[0] }, goal: { ...route.points[route.points.length - 1] } });
    scene?.flyToRoute(thin);
    $('title').textContent = `Drive · ${v.label}`;
    $('sum').textContent = `${(route.lengthM / 1000).toFixed(2)} km, steepest ${route.maxGradeDeg.toFixed(1)}° (limit ${v.maxSlopeDeg}°). ${sim.arrived ? `Arrives in ${dur(sim.totalH)} (${dur(sim.drivingH)} moving), ${sim.stops.length} stop${sim.stops.length === 1 ? '' : 's'}${isSafe(sim) ? '.' : ', one too long in the dark.'}` : 'Does not arrive within 40 days.'} Press play: the Sun and the shadows follow the drive.`;
    box.hidden = false;
    seek(0);
    setStatus('Drive loaded: press play to watch it');
    return true;
  }

  return { load, get active() { return !!r && !box.hidden; } };
}
