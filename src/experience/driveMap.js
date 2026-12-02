// The Drive view's map: shaded relief of the LOLA 20 m terrain around the landing site,
// ground too steep for the vehicle tinted red, how far the vehicle may go (a ring, dimmed
// outside), where there is no 20 m terrain (hatched), the route, its stops, and (in the
// replay) the rover and the shadows at that moment. The ring and the route draw
// themselves in, except in efficient mode or when the system asks to reduce motion.
//
// Shadows: every map cell looks toward the Sun across the terrain on the map, and the
// Sun must also clear the skyline beyond the map (one far skyline from the landing site,
// computed past the map's edge so nearby hills are not counted twice). Distant mountains
// barely shift over a few km, so one far skyline serves the whole map.

import { fromSouthPolar, toSouthPolar, enuBasis } from '../core/geo.js';
import { computeHorizon, horizonAt } from '../core/horizon.js';
import { moonFixedState, topocentric } from '../core/ephemeris.js';
import { RAD } from '../core/constants.js';
import { reducedMotion } from '../ui/motion.js';

const R = 1737400;

export function createDriveMap(canvas, { onPick, onHover } = {}) {
  const ctx = canvas.getContext('2d');
  let area = null;
  let reach = null; // { m, label }
  // Draw-in progress (0..1) of the reach ring and of the route.
  const anim = { ring: 1, route: 1 };
  const raf = {};
  function animate(key, ms) {
    cancelAnimationFrame(raf[key]);
    if (reducedMotion()) { anim[key] = 1; draw(); return; }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      anim[key] = 1 - (1 - t) ** 3; // ease out
      draw();
      if (t < 1) raf[key] = requestAnimationFrame(step);
    };
    anim[key] = 0;
    raf[key] = requestAnimationFrame(step);
  }
  let maxSlope = 15;
  let route = null, stops = [], goal = null;
  let roverS = null, sunNow = null;
  let mask = null, maskKey = '';
  const base = document.createElement('canvas');

  // ---- Terrain around the site -------------------------------------------------
  function setArea(terrain, site, halfM, n = halfM >= 12000 ? 360 : 240) {
    const c = toSouthPolar(site.lat, site.lon);
    const cell = (2 * halfM) / n;
    const h = new Float32Array(n * n);
    const coarse = new Uint8Array(n * n); // 1 where there is no 20 m terrain
    let finest = Infinity, hmax = -Infinity;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = c.x - halfM + (i + 0.5) * cell, y = c.y + halfM - (j + 0.5) * cell;
        const p = fromSouthPolar(x, y);
        const s = terrain.heightAt(p.lat, p.lon);
        const v = s ? s.height : NaN;
        h[j * n + i] = v;
        coarse[j * n + i] = !s || s.cell > 20 ? 1 : 0;
        if (s && s.cell < finest) finest = s.cell;
        if (v > hmax) hmax = v;
      }
    }
    // Far skyline from the landing site, starting where the map ends.
    const far = computeHorizon(terrain, site.lat, site.lon, { mastHeight: 2, azStepDeg: 2, minDistM: halfM * 1.45 }); // past the map's corners (1.41 x half)
    const ground = terrain.heightAt(site.lat, site.lon);
    area = { site, cx: c.x, cy: c.y, half: halfM, n, cell, h, coarse, hmax, finest, far: { elevations: far.elevations }, siteCtx: { lat: site.lat, lon: site.lon, height: (ground?.height ?? 0) + 2, basis: enuBasis(site.lat, site.lon) } };
    mask = null; maskKey = '';
    paintBase();
    draw();
    return area;
  }

  function slopeAt(i, j) {
    const { n, h, cell } = area;
    const l = h[j * n + Math.max(0, i - 1)], r = h[j * n + Math.min(n - 1, i + 1)];
    const u = h[Math.max(0, j - 1) * n + i], d = h[Math.min(n - 1, j + 1) * n + i];
    const dx = (r - l) / (2 * cell), dy = (u - d) / (2 * cell); // row 0 is +y
    return { dx, dy, deg: Math.atan(Math.hypot(dx, dy)) * RAD };
  }

  function paintBase() {
    if (!area) return;
    const { n } = area;
    base.width = n; base.height = n;
    const b = base.getContext('2d');
    const img = b.createImageData(n, n);
    // Light from the upper left of the map for relief (not the real Sun).
    const L = [-0.5, 0.5, 0.707];
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i, o = k * 4;
        if (!Number.isFinite(area.h[k])) { img.data[o + 3] = 0; continue; }
        const s = slopeAt(i, j);
        const nn = Math.hypot(s.dx, s.dy, 1);
        const shade = Math.max(0, (-s.dx * L[0] - s.dy * L[1] + L[2]) / nn);
        let r = 34 + 170 * shade, g = 36 + 168 * shade, bl = 42 + 160 * shade;
        if (s.deg > maxSlope) { const a = 0.5; r = r * (1 - a) + 235 * a; g = g * (1 - a) + 70 * a; bl = bl * (1 - a) + 60 * a; }
        if (mask && !mask[k]) { r *= 0.42; g *= 0.46; bl = bl * 0.55 + 18; }
        // No 20 m terrain here (no routes): blue-grey diagonal hatching.
        if (area.coarse[k]) { const stripe = (i + j) % 8 < 3; r = r * 0.45 + (stripe ? 70 : 30); g = g * 0.45 + (stripe ? 90 : 40); bl = bl * 0.45 + (stripe ? 130 : 70); }
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = bl; img.data[o + 3] = 255;
      }
    }
    b.putImageData(img, 0, 0);
  }

  // ---- Shadows at one moment --------------------------------------------------------
  /** Sun direction at the site at `ms`; recomputes the lit/shadow mask when it changes. */
  function setTime(ms) {
    if (!area || ms == null) { sunNow = null; if (mask) { mask = null; paintBase(); } return; }
    const topo = topocentric(moonFixedState(ms), area.siteCtx);
    sunNow = { az: topo.sun.az, el: topo.sun.el, farHz: horizonAt(area.far, topo.sun.az) };
    // Quantised so the replay does not redo the whole mask every frame.
    const key = `${(Math.round(sunNow.az * 2) / 2).toFixed(1)}|${(Math.round(sunNow.el * 20) / 20).toFixed(2)}|${sunNow.el <= sunNow.farHz}`;
    if (key !== maskKey) { maskKey = key; mask = shadowMask(sunNow); paintBase(); }
  }

  function shadowMask({ az, el, farHz }) {
    const { n, h, cell, cx, cy, half, hmax } = area;
    const out = new Uint8Array(n * n);
    if (el <= farHz) return out; // the Sun is behind the mountains beyond the map: all dark
    // The Sun's direction across the map, from its azimuth at the landing site and the
    // site's own north. (Turning that azimuth by each cell's north would rotate the
    // shadows by the difference in longitude: up to ~50° at the corners of a 24 km map.)
    const tanEl = Math.tan(el / RAD), a = az / RAD, ca = Math.cos(a), sa = Math.sin(a);
    const srho = Math.hypot(cx, cy) || 1, snx = cx / srho, sny = cy / srho;
    const dx = snx * ca + sny * sa, dy = sny * ca - snx * sa; // map x right, y up
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * n + i, h0 = h[k];
        if (!Number.isFinite(h0)) continue;
        let lit = 1;
        const eye = h0 + 2;
        for (let s = 1; ; s++) {
          const d = s * cell;
          if (hmax - eye < tanEl * d) break; // nothing on the map can be that high
          const ii = Math.round(i + dx * s), jj = Math.round(j - dy * s);
          if (ii < 0 || jj < 0 || ii >= n || jj >= n) break;
          const hq = h[jj * n + ii];
          if (hq - (d * d) / (2 * R) - eye > tanEl * d) { lit = 0; break; }
        }
        out[k] = lit;
      }
    }
    return out;
  }

  // ---- Drawing ---------------------------------------------------------------------
  // The map square sits in the space the overlays above and below leave free.
  let insets = { top: 0, bottom: 0 };
  const view = () => {
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    const free = Math.max(120, hgt - insets.top - insets.bottom);
    const size = Math.min(w, free);
    return { w, h: hgt, size, ox: (w - size) / 2, oy: insets.top + (free - size) / 2 };
  };
  const toPx = (x, y) => {
    const v = view();
    return [v.ox + ((x - (area.cx - area.half)) / (2 * area.half)) * v.size, v.oy + (((area.cy + area.half) - y) / (2 * area.half)) * v.size];
  };
  const fromPx = (px, py) => {
    const v = view();
    return { x: area.cx - area.half + ((px - v.ox) / v.size) * 2 * area.half, y: area.cy + area.half - ((py - v.oy) / v.size) * 2 * area.half };
  };

  function draw() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    if (!w || !hgt) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(hgt * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, w, hgt);
    if (!area) return;
    const v = view();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base, v.ox, v.oy, v.size, v.size);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeRect(v.ox + 0.5, v.oy + 0.5, v.size - 1, v.size - 1);
    if (reach && area.site) drawReach(v);

    if (route) {
      const pts = route.points.map((p) => toPx(p.x, p.y));
      // While the route draws itself in, only the part up to `traced` metres shows.
      const traced = anim.route < 1 ? anim.route * route.lengthM : null;
      const line = (upto, color, width) => {
        ctx.beginPath();
        let started = false;
        for (let k = 0; k < pts.length; k++) {
          if (upto != null && route.points[k].distM > upto) break;
          if (!started) { ctx.moveTo(...pts[k]); started = true; } else ctx.lineTo(...pts[k]);
        }
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      };
      line(traced, 'rgba(0,0,0,0.6)', 7);
      line(traced, 'rgba(255,255,255,0.85)', 3);
      if (traced != null) { const p = pointAtS(traced), [px, py] = toPx(p.x, p.y); ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
      if (roverS != null) { line(roverS, 'rgba(0,0,0,0.6)', 7); line(roverS, '#ffb300', 3.5); }
      for (const st of stops) {
        if (traced != null && st.distM > traced) continue; // stops appear as the trace passes them
        const [px, py] = toPx(st.x, st.y);
        ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = st.tooLongDark ? '#ff453a' : '#ffd60a'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#05070c'; ctx.stroke();
      }
    }
    // Landing site and destination, with their labels kept apart on short drives.
    const pxOf = (p) => { const q = toSouthPolar(p.lat, p.lon); return toPx(q.x, q.y); };
    const sp = area.site ? pxOf(area.site) : null, gp = goal ? pxOf(goal) : null;
    let siteLy = sp ? sp[1] - 14 : 0, goalLy = gp ? gp[1] + 18 : 0;
    if (sp && gp && Math.abs(sp[0] - gp[0]) < 90 && Math.abs(siteLy - goalLy) < 18) {
      // Put each label on the side away from the other point.
      if (gp[1] >= sp[1]) { siteLy = sp[1] - 14; goalLy = gp[1] + 18; if (Math.abs(siteLy - goalLy) < 18) { siteLy = Math.min(sp[1], gp[1]) - 30; goalLy = Math.max(sp[1], gp[1]) + 20; } }
      else { siteLy = sp[1] + 24; goalLy = gp[1] - 30; }
    }
    if (sp) {
      const [px, py] = sp;
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fillStyle = '#30d158'; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#05070c'; ctx.stroke();
      label(px, siteLy, 'Landing site');
    }
    if (gp) {
      const [px, py] = gp;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 22); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px, py - 22); ctx.lineTo(px + 13, py - 17); ctx.lineTo(px, py - 12); ctx.closePath(); ctx.fillStyle = '#bf5af2'; ctx.fill();
      label(px, goalLy, 'Destination');
    }
    if (route && roverS != null) {
      const p = pointAtS(roverS);
      const [px, py] = toPx(p.x, p.y);
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffb300'; ctx.stroke();
    }
    compassAndScale(v);
  }

  /** Dim the map beyond the vehicle's reach, and draw the reach ring (drawing itself in). */
  function drawReach(v) {
    const s = toSouthPolar(area.site.lat, area.site.lon);
    const [cx, cy] = toPx(s.x, s.y);
    const r = (reach.m / (2 * area.half)) * v.size;
    ctx.save();
    ctx.beginPath(); ctx.rect(v.ox, v.oy, v.size, v.size); ctx.clip();
    if (r < v.size * 0.75) {
      ctx.beginPath(); ctx.rect(v.ox, v.oy, v.size, v.size); ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
      ctx.fillStyle = `rgba(5,7,12,${0.55 * anim.ring})`; ctx.fill('evenodd');
    }
    const a0 = -Math.PI / 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a0 + 2 * Math.PI * anim.ring);
    ctx.setLineDash([7, 6]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,214,10,0.9)'; ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    if (anim.ring >= 1 && cy - r > v.oy + 10) {
      ctx.font = '600 12px -apple-system, Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      const t = reach.label, w = ctx.measureText(t).width + 14;
      ctx.fillStyle = 'rgba(5,7,12,0.8)'; ctx.fillRect(cx - w / 2, cy - r - 11, w, 20);
      ctx.fillStyle = '#ffd60a'; ctx.fillText(t, cx, cy - r + 3);
    }
  }

  function label(x, y, text) {
    ctx.font = '600 12px -apple-system, Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = '#fff'; ctx.fillText(text, x, y);
  }

  function compassAndScale(v) {
    // North (away from the pole) and the direction of the pole, at the landing site.
    const x0 = v.ox + v.size - 34, y0 = v.oy + 34;
    const s = toSouthPolar(area.site.lat, area.site.lon), rho = Math.hypot(s.x, s.y) || 1;
    const nx = s.x / rho, ny = s.y / rho;
    // Screen direction of local north (map y is up, the canvas y is down).
    const ux = nx, uy = -ny;
    ctx.save();
    ctx.translate(x0, y0);
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fillStyle = 'rgba(5,7,12,0.75)'; ctx.fill();
    // Arrowhead pointing north, with the N just beyond its tip.
    ctx.beginPath();
    ctx.moveTo(ux * 9, uy * 9);
    ctx.lineTo(-ux * 9 - uy * 6, -uy * 9 + ux * 6);
    ctx.lineTo(-ux * 4, -uy * 4);
    ctx.lineTo(-ux * 9 + uy * 6, -uy * 9 - ux * 6);
    ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.font = '700 10px -apple-system, Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffd60a';
    ctx.fillText('N', ux * 16, uy * 16);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
    // Scale bar
    const km = area.half >= 20000 ? 10 : area.half >= 10000 ? 5 : area.half >= 5000 ? 2 : area.half >= 2500 ? 1 : 0.5;
    const len = ((km * 1000) / (2 * area.half)) * v.size;
    const bx = v.ox + 14, by = v.oy + v.size - 16;
    ctx.fillStyle = 'rgba(5,7,12,0.7)'; ctx.fillRect(bx - 6, by - 16, len + 12, 24);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + len, by); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by + 4); ctx.moveTo(bx + len, by - 4); ctx.lineTo(bx + len, by + 4); ctx.stroke();
    ctx.font = '600 11px -apple-system, Inter, system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    ctx.fillText(`${km} km`, bx + len / 2 - 12, by - 6);
  }

  function pointAtS(s) {
    const pts = route.points;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].distM <= s) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi], t = b.distM > a.distM ? Math.min(1, Math.max(0, (s - a.distM) / (b.distM - a.distM))) : 0;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  canvas.addEventListener('click', (e) => {
    if (!area || !onPick) return;
    const r = canvas.getBoundingClientRect();
    const v = view();
    const px = e.clientX - r.left, py = e.clientY - r.top;
    if (px < v.ox || py < v.oy || px > v.ox + v.size || py > v.oy + v.size) return;
    const { x, y } = fromPx(px, py);
    const p = probe(px, py);
    onPick({ ...fromSouthPolar(x, y), inReach: p?.inReach ?? true, has20: p?.has20 ?? true, distM: p?.distM ?? 0 });
  });
  /** What is under the pointer: distance from the landing site, whether 20 m terrain is there. */
  function probe(px, py) {
    const v = view();
    if (px < v.ox || py < v.oy || px > v.ox + v.size || py > v.oy + v.size) return null;
    const { x, y } = fromPx(px, py);
    const s = toSouthPolar(area.site.lat, area.site.lon);
    const i = Math.floor(((x - (area.cx - area.half)) / (2 * area.half)) * area.n), j = Math.floor((((area.cy + area.half) - y) / (2 * area.half)) * area.n);
    const k = Math.min(area.n - 1, Math.max(0, j)) * area.n + Math.min(area.n - 1, Math.max(0, i));
    const distM = Math.hypot(x - s.x, y - s.y);
    return { x, y, distM, inReach: !reach || distM <= reach.m, has20: !area.coarse[k] };
  }
  canvas.addEventListener('pointermove', (e) => {
    if (!area || !onHover) return;
    const r = canvas.getBoundingClientRect();
    const p = probe(e.clientX - r.left, e.clientY - r.top);
    canvas.style.cursor = !p ? '' : p.inReach && p.has20 ? 'crosshair' : 'not-allowed';
    onHover(p);
  });
  canvas.addEventListener('pointerleave', () => { canvas.style.cursor = ''; onHover?.(null); });
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => draw()) : null;
  ro?.observe(canvas);

  return {
    setArea,
    get area() { return area; },
    clearArea() { area = null; mask = null; maskKey = ''; route = null; stops = []; roverS = null; draw(); },
    setInsets(t, b) { if (t !== insets.top || b !== insets.bottom) { insets = { top: t, bottom: b }; draw(); } },
    setVehicleSlope(deg) { if (deg !== maxSlope) { maxSlope = deg; paintBase(); draw(); } },
    setRoute(r, st = [], { animate: anim0 = false } = {}) {
      const fresh = r && r !== route;
      route = r;
      stops = (st || []).map((x) => ({ ...x, ...(toSouthPolar(x.lat, x.lon)) }));
      if (fresh && anim0) animate('route', Math.min(1800, 700 + r.lengthM / 10));
      else { if (fresh || !r) { cancelAnimationFrame(raf.route); anim.route = 1; } draw(); } // the same route again keeps drawing in
    },
    /** How far the vehicle may go (m) and the ring's label; `animate` draws the ring in. */
    setReach(m, labelText, { animate: anim0 = false, force = false } = {}) {
      const changed = !reach || reach.m !== m || reach.label !== labelText;
      reach = m ? { m, label: labelText } : null;
      if ((changed || force) && anim0 && reach) animate('ring', 650); else draw();
    },
    setGoal(g) { goal = g; draw(); },
    setRover(s, ms) { roverS = s; setTime(ms); draw(); },
    clearRover() { roverS = null; setTime(null); draw(); },
    get sun() { return sunNow; },
    litShare() { if (!mask) return null; let a = 0, n = 0; for (let k = 0; k < mask.length; k++) if (Number.isFinite(area.h[k])) { n++; a += mask[k]; } return n ? a / n : null; },
    draw,
  };
}
