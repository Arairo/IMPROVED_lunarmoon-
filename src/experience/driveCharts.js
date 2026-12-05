// Drive charts (SVG strings): the height profile of a route, and when the rover moves.
// Same visual language as reportCharts.js (.rc-* classes and colour tokens).

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HOUR = 3600000;
const fig = (title, svg, caption, alt) => `<figure class="rc dv-fig" role="group" aria-label="${esc(title)}"><figcaption class="rc-title">${esc(title)}</figcaption>${svg.replace('<svg ', `<svg role="img" aria-label="${esc(alt)}" `)}<p class="rc-cap">${caption}</p></figure>`;

/** Height along the route, coloured by how steep each stretch is against the vehicle's limit. */
export function profileChart(route, sim = null) {
  const W = 400, H = 180, L = 54, Rt = 10, T = 14, B = 34;
  const pts = route.points, len = route.lengthM, lim = route.limitDeg;
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) { lo = Math.min(lo, p.h); hi = Math.max(hi, p.h); }
  const pad = Math.max(10, (hi - lo) * 0.12);
  lo -= pad; hi += pad;
  const X = (d) => L + (d / len) * (W - L - Rt), Y = (h) => T + (1 - (h - lo) / (hi - lo)) * (H - T - B);
  let area = `M${X(0)} ${H - B} `;
  for (const p of pts) area += `L${X(p.distM).toFixed(1)} ${Y(p.h).toFixed(1)} `;
  area += `L${X(len)} ${H - B} Z`;
  // Line segments coloured by grade: easy / moderate / near the limit.
  let segs = '';
  for (let k = 1; k < pts.length; k++) {
    const g = Math.abs(pts[k - 1].gradeDeg) / lim;
    const cls = g >= 0.8 ? 'dv-steep' : g >= 0.5 ? 'dv-mid' : 'dv-easy';
    segs += `<line x1="${X(pts[k - 1].distM).toFixed(1)}" y1="${Y(pts[k - 1].h).toFixed(1)}" x2="${X(pts[k].distM).toFixed(1)}" y2="${Y(pts[k].h).toFixed(1)}" class="${cls}"/>`;
  }
  const km = len / 1000, step = km > 8 ? 4 : km > 4 ? 2 : km > 2 ? 1 : km > 0.8 ? 0.5 : 0.2;
  let ticks = '';
  for (let d = 0; d <= km + 1e-9; d += step) ticks += `<text x="${X(d * 1000).toFixed(1)}" y="${H - B + 16}" class="rc-tick" text-anchor="middle">${+d.toFixed(1)} km</text>`;
  const yt = [lo + pad, hi - pad].map((h) => `<text x="${L - 6}" y="${Y(h) + 4}" class="rc-tick" text-anchor="end">${Math.round(h)} m</text>`).join('');
  const stopMarks = (sim?.stops || []).map((s) => `<circle cx="${X(s.distM).toFixed(1)}" cy="${Y(interp(pts, s.distM)).toFixed(1)}" r="5" class="${s.tooLongDark ? 'dv-stop-bad' : 'dv-stop'}"/>`).join('');
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="rc-svg"><path d="${area}" class="dv-area"/>${segs}${stopMarks}<line x1="${L}" x2="${W - Rt}" y1="${H - B}" y2="${H - B}" class="rc-grid"/>${ticks}${yt}</svg>`;
  return fig('Height along the route', svg,
    `Green: gentle; amber: over half the ${lim}° limit; red: within 20% of it. Climbs ${Math.round(route.climbM)} m and drops ${Math.round(route.descentM)} m in total; steepest stretch ${route.maxGradeDeg.toFixed(1)}°.${sim?.stops?.length ? ' Dots: stops (red if too long in the dark).' : ''}`,
    `Height profile over ${km.toFixed(1)} km from ${Math.round(lo + pad)} to ${Math.round(hi - pad)} m; steepest ${route.maxGradeDeg.toFixed(1)} degrees.`);
}

function interp(pts, s) {
  let lo = 0, hi = pts.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].distM <= s) lo = m; else hi = m; }
  const a = pts[lo], b = pts[hi], t = b.distM > a.distM ? (s - a.distM) / (b.distM - a.distM) : 0;
  return a.h + (b.h - a.h) * Math.min(1, Math.max(0, t));
}

/** Three rows over the drive: moving or waiting, Sun on the rover, Earth in view. */
export function driveTimelineChart(sim, vehicle) {
  const W = 400, H = 156, L = 104, Rt = 10, T = 10;
  const t0 = sim.departMs, t1 = sim.arriveMs ?? sim.track[sim.track.length - 1].t;
  const span = Math.max(HOUR, t1 - t0);
  const X = (t) => L + ((t - t0) / span) * (W - L - Rt);
  const rows = [{ y: T, label: 'Moving' }, { y: T + 30, label: 'Sunlight' }, { y: T + 60, label: 'Earth in view' }];
  let bars = '';
  for (const r of sim.runs) {
    const x = X(r.t0), w = Math.max(0.6, X(r.t1) - X(r.t0));
    if (r.mode === 'drive') bars += `<rect x="${x.toFixed(1)}" y="${rows[0].y}" width="${w.toFixed(1)}" height="20" rx="3" class="rc-both"/>`;
    if (r.sun) bars += `<rect x="${x.toFixed(1)}" y="${rows[1].y}" width="${w.toFixed(1)}" height="20" rx="3" class="rc-sun"/>`;
    if (r.earth) bars += `<rect x="${x.toFixed(1)}" y="${rows[2].y}" width="${w.toFixed(1)}" height="20" rx="3" class="rc-earth"/>`;
  }
  const labels = rows.map((r) => `<text x="${L - 8}" y="${r.y + 14}" class="rc-lab" text-anchor="end">${r.label}</text><rect x="${L}" y="${r.y}" width="${W - L - Rt}" height="20" rx="3" class="rc-track"/>`).join('');
  const days = span / (24 * HOUR);
  const unit = days > 3 ? 24 * HOUR : days > 1 ? 6 * HOUR : HOUR;
  const every = Math.max(1, Math.ceil(span / unit / 5));
  let ticks = '';
  for (let k = 0, t = t0; t <= t1 + 1; k++, t = t0 + k * unit * every) {
    const lab = unit >= 24 * HOUR ? `Day ${1 + Math.round((t - t0) / (24 * HOUR))}` : `${Math.round((t - t0) / HOUR)} h`;
    ticks += `<text x="${X(t).toFixed(1)}" y="${T + 100}" class="rc-tick" text-anchor="middle">${lab}</text>`;
  }
  const end = sim.arrived ? `<text x="${X(t1) - 2}" y="${T + 118}" class="rc-tick" text-anchor="end">arrives</text>` : `<text x="${X(t1) - 2}" y="${T + 118}" class="rc-tick dv-bad-t" text-anchor="end">not there yet</text>`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="rc-svg">${labels}${bars}${ticks}${end}</svg>`;
  const rules = [vehicle.needSun ? 'sunlight' : null, vehicle.needEarth ? 'Earth in view' : null].filter(Boolean).join(' and ');
  return fig('When the rover moves', svg,
    `It drives only with ${rules || 'no conditions'}; otherwise it waits where it is. Checked every 15 minutes with the real skyline at points every 250 m along the route.`,
    `Drive of ${(span / HOUR).toFixed(1)} hours: ${sim.drivingH.toFixed(1)} h moving, ${sim.waitingH.toFixed(1)} h waiting${sim.arrived ? '' : ', does not arrive within the time checked'}.`);
}
