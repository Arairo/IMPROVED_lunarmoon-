// Beginner mode: "Mission: Land on the Moon". Six interactive chapters with Lumi:
//   Brief → Sunny spot (guess on real NASA lighting data) → Pick a day (forecast)
//   → Fly (3D launch & landing) → Survive 30 days (power, battery, radio, skyline)
//   → Mission badge.
// Every number comes from the same engine as Professional mode (src/core).

import { prepareSite, scanWindow, evaluate } from '../core/analysis.js';
import { horizonAt } from '../core/horizon.js';
import { simulateBattery } from '../core/power.js';
import { SYNODIC_MONTH_DAYS, clamp } from '../core/constants.js';
import { esc, fmtHours } from '../ui/format.js';
import { setLumi } from './lumi.js';
import { play, syncSoundLabels } from './sound.js';
import { findNextWindow } from '../core/planning.js';
import { createCalendar } from './calendar.js';
import { icon } from './icons.js';
import { planFlight, flightPath, phaseTimes, siteDirection, moonState, LAUNCH_SITES } from '../core/flight.js';
import { flightTimeline } from './flightPacing.js';
import { hasWebGL, showNoWebGL, noScene } from '../ui/webgl.js';
import { moonFixedState } from '../core/ephemeris.js';
import { reducedMotion, efficient, setEfficient } from '../ui/motion.js';
const moonThumbs = () => import('../scene/moonThumb.js');

const DAY = 86400000;
const R = 1737400;
const DEG = Math.PI / 180;
const BASE = `${import.meta.env?.BASE_URL ?? '/'}data`;

const FEATURED = [
  { id: 'ridge', title: 'The sunny ridge', blurb: 'A high rim beside Shackleton crater at the south pole.', tag: 'South pole · high ground', art: 'linear-gradient(160deg,#ffb300 0%,#ff7a00 35%,#1b2130 36%,#0b0f17 100%)' },
  { id: 'shackleton', title: 'Inside a deep crater', blurb: 'The floor of Shackleton crater, 4 km deep.', tag: 'South pole · crater floor', art: 'radial-gradient(circle at 50% 120%,#0b0f17 45%,#3a3f4b 46%,#1b2130 70%,#070a12 100%)' },
  { id: 'a11', title: 'Apollo 11', blurb: 'Where people first walked on the Moon, near the equator.', tag: 'Equator · 1969', art: 'linear-gradient(180deg,#070a12 0%,#070a12 40%,#8e93a0 41%,#5a606e 100%)' },
  { id: 'ce4', title: 'The far side', blurb: 'Chang’e 4’s landing spot, on the side that faces away from us.', tag: 'Far side · China', art: 'radial-gradient(circle at 80% 20%,#ffb300 0 8%,transparent 9%),linear-gradient(180deg,#070a12 55%,#4a4f5c 56%)' },
];

const MISSIONS_BASE = `${import.meta.env?.BASE_URL ?? '/'}missions`;
const MISSIONS = [
  {
    id: 'driller', name: 'Polar Ice Driller', tag: 'Drill for water ice & beam data home', color: '#38bdf8',
    art: `<img src="${MISSIONS_BASE}/driller.jpg" alt="Polar Ice Driller lander drilling into lunar ice" loading="lazy">`,
    tasks: [
      { id: 'drill', label: 'Power up the drill', need: 'sun', hours: 24, desc: '24 h of sunlight' },
      { id: 'lab', label: 'Science & live telemetry', need: 'both', hours: 48, desc: '48 h of Sun + Earth together' },
      { id: 'send', label: 'Send the ice map home', need: 'earth', hours: 12, desc: '12 h of Earth radio' },
    ],
  },
  {
    id: 'hopper', name: 'Solar Hopper', tag: 'Charge up & hop across craters', color: '#f59e0b',
    art: `<img src="${MISSIONS_BASE}/hopper.jpg" alt="Solar Hopper lander firing thrusters over a lunar crater" loading="lazy">`,
    tasks: [
      { id: 'charge', label: 'Charge hop capacitors', need: 'sun', hours: 36, desc: '36 h of sunlight' },
      { id: 'hop', label: 'Guided hop & landing', need: 'both', hours: 24, desc: '24 h of Sun + Earth together' },
      { id: 'check', label: 'Post-hop check-in', need: 'earth', hours: 12, desc: '12 h of Earth radio' },
    ],
  },
  {
    id: 'beacon', name: 'Lunar Beacon', tag: 'Keep a steady radio & weather watch', color: '#30d158',
    art: `<img src="${MISSIONS_BASE}/beacon.jpg" alt="Lunar Beacon lander transmitting radio waves toward Earth" loading="lazy">`,
    tasks: [
      { id: 'warm', label: 'Warm up instruments', need: 'sun', hours: 12, desc: '12 h of sunlight' },
      { id: 'cal', label: 'Calibrate with Earth', need: 'both', hours: 24, desc: '24 h of Sun + Earth together' },
      { id: 'ping', label: 'Long-watch radio beacon', need: 'earth', hours: 72, desc: '72 h of Earth radio' },
    ],
  },
];

const CHAPTERS = ['Brief', 'Mission', 'Sunny spot', 'Pick a day', 'Fly', 'Survive', 'Badge'];

const ROUTE_KID = {
  direct: { name: 'Fast and thirsty', line: 'Straight there in ~5 days, like Apollo 11. Needs a big braking burn at the Moon.' },
  phasing: { name: 'Patient and thrifty', line: 'Loops around Earth for weeks, a little higher each time, like Chandrayaan-3.' },
  lowenergy: { name: 'The long way round', line: 'Swings out 1.5 million km and lets the Sun steer it back, like Japan’s SLIM.' },
};

export const RULES_NOTE = 'These traffic lights use our own rules of thumb, not an official NASA standard. Power: red if the Sun is down at landing; amber if it sets within 7 days or part of it is hidden; otherwise green. Earth: red if Earth’s centre is behind the terrain; amber if it sets within 3 days or sits less than 2° above the skyline; otherwise green.';

function nextChange(arr, times, idx = 0) {
  const cur = !!arr[idx];
  for (let i = idx + 1; i < arr.length; i++) if (!!arr[i] !== cur) return times[i];
  return null;
}

export function verdicts(scan) {
  const s = scan.series, t0 = s.times[0];
  const sunUp = s.lit[0] === 1;
  const sunSet = sunUp ? nextChange(s.lit, s.times) : null;
  const fullDisk = s.sunFrac[0] >= 0.99;
  const power = !sunUp ? 'red' : (sunSet && sunSet - t0 < 7 * DAY) || !fullDisk ? 'amber' : 'green';
  const earthUp = s.los[0] === 1;
  const earthSet = earthUp ? nextChange(s.los, s.times) : null;
  const earth = !earthUp ? 'red' : (earthSet && earthSet - t0 < 3 * DAY) || s.earthClear[0] < 2 ? 'amber' : 'green';
  const overall = power === 'red' || earth === 'red' ? 'red' : power === 'amber' || earth === 'amber' ? 'amber' : 'green';
  const nextSunrise = sunUp ? null : nextChange(s.lit, s.times);
  const nextEarthrise = earthUp ? null : nextChange(s.los, s.times);
  return { power, earth, overall, sunSet, earthSet, nextSunrise, nextEarthrise, t0 };
}

/** Stars for surviving the 30 days: share of the time with sunlight and Earth together. */
export function missionStars(scan) {
  const s = scan.series;
  let both = 0;
  for (let i = 0; i < s.times.length; i++) if (s.lit[i] === 1 && s.los[i] === 1) both++;
  const f = both / s.times.length;
  return { both: f, stars: f >= 0.45 ? 3 : f >= 0.2 ? 2 : f > 0.02 ? 1 : 0 };
}

/** Stars for the sunny-spot guess, compared with the best spot on the map. */
export function guessStars(value, best) {
  const r = best > 0 ? value / best : 0;
  return r >= 0.8 ? 3 : r >= 0.5 ? 2 : r > 0.1 ? 1 : 0;
}

const LIGHT = { green: ['GO', '✓'], amber: ['GO WITH CARE', '!'], red: ['NO GO', '✕'] };
const fmtDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtShortDate = (ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const fmtWhen = (ms) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }) + ' UTC';
const starRow = (n, size = 26) => `<span class="w-stars" aria-label="${n} of 3 stars">${[0, 1, 2].map((k) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="${k < n ? 'on' : ''}"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`).join('')}</span>`;

function badgeScore(surviveStars, guess, taskScore = 0) {
  const spotPts = (guess?.stars ?? 0) * 100;
  const survPts = surviveStars * 100;
  const taskPts = taskScore || 0;
  const total = spotPts + survPts + taskPts;
  const stars = total >= 700 ? 3 : total >= 400 ? 2 : total >= 150 ? 1 : 0;
  return { spotPts, survPts, taskPts, total, max: 900, stars };
}

function missionRank(stars) {
  if (stars === 3) return { title: 'Flight Director', note: 'Top marks across site selection, survival, and mission tasks!' };
  if (stars === 2) return { title: 'Lunar Explorer', note: 'Solid mission! Smart planning and timing paid off.' };
  if (stars === 1) return { title: 'Tough Survivor', note: 'A bumpy month, but your lander stayed in the game.' };
  return { title: 'Brave Pioneer', note: 'Even tough landings teach us where not to park!' };
}

function skyline(ctx, scan, loadW = 100) {
  const s = scan.series, N = s.times.length;
  const W = 860, H = 392;
  const skyLeft = 18, skyRight = 842, skyW = skyRight - skyLeft, skyTop = 34, skyBottom = 152;
  const tlLeft = 118, tlRight = 842, tlW = tlRight - tlLeft;

  let sumSin = 0, sumCos = 0, maxEl = 10;
  for (let k = 0; k < 360; k += 2) maxEl = Math.max(maxEl, horizonAt(ctx.horizon, k));
  for (let i = 0; i < N; i++) {
    sumSin += Math.sin(s.earthAz[i] * DEG);
    sumCos += Math.cos(s.earthAz[i] * DEG);
    maxEl = Math.max(maxEl, s.sunEl[i], s.earthEl[i]);
  }
  const earthMean = (((Math.atan2(sumSin, sumCos) / DEG) % 360) + 360) % 360;
  const azCenter = ((Math.round(earthMean / 90) * 90) % 360 + 360) % 360;
  const relAz = (az) => ((((az - azCenter) % 360) + 540) % 360) - 180;
  const sxOf = (az) => skyLeft + ((relAz(az) + 180) / 360) * skyW;

  const yMin = -6, yMax = clamp(Math.ceil(maxEl + 4), 12, 92);
  const syOf = (el) => skyBottom - ((clamp(el, yMin, yMax) - yMin) / (yMax - yMin)) * (skyBottom - skyTop);

  let ground = `M${skyLeft} ${skyBottom} `, edge = '';
  for (let d = -180; d <= 180; d += 2) {
    const px = skyLeft + ((d + 180) / 360) * skyW;
    const py = syOf(horizonAt(ctx.horizon, ((azCenter + d) % 360 + 360) % 360));
    const pt = `${px.toFixed(1)} ${py.toFixed(1)}`;
    ground += `L${pt} `;
    edge += `${d === -180 ? 'M' : 'L'}${pt} `;
  }
  ground += `L${skyRight} ${skyBottom} Z`;

  const buildTrail = (azArr, elArr) => {
    let d = '', prevX = null;
    for (let i = 0; i < N; i++) {
      const px = sxOf(azArr[i]), py = syOf(elArr[i]);
      const cmd = prevX === null || Math.abs(px - prevX) > skyW * 0.45 ? 'M' : 'L';
      d += `${cmd}${px.toFixed(1)} ${py.toFixed(1)} `;
      prevX = px;
    }
    return d;
  };
  const sunTrail = buildTrail(s.sunAz, s.sunEl);
  const earthTrail = buildTrail(s.earthAz, s.earthEl);

  const dirName = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  const compass = [-180, -90, 0, 90, 180].map((d) => {
    const px = skyLeft + ((d + 180) / 360) * skyW;
    const label = dirName[((azCenter + d) % 360 + 360) % 360];
    const anchor = d === -180 ? 'start' : d === 180 ? 'end' : 'middle';
    const cls = d === 0 ? 'lbl lbl-center' : 'lbl';
    return `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${skyBottom}" y2="${skyBottom + 5}" stroke="#6b7280"/><text x="${px.toFixed(1)}" y="${skyBottom + 17}" text-anchor="${anchor}" class="${cls}">${label}</text>`;
  }).join('');

  const txOf = (i) => tlLeft + (i / Math.max(1, N - 1)) * tlW;
  const pTop = 214, pH = 48, pBot = pTop + pH;
  const rTop = 274, rH = 28;
  const bTop = 314, bH = 26;

  let maxW = Math.max(loadW * 1.4, 1);
  for (let i = 0; i < N; i++) maxW = Math.max(maxW, s.watts[i]);
  const powerY = (i) => {
    const frac = s.lit[i] === 1 ? clamp(Math.max(0.14, s.watts[i] / maxW), 0.14, 1) : 0;
    return pBot - frac * (pH - 4);
  };
  let powerArea = `M${tlLeft} ${pBot} `, powerLine = '';
  for (let i = 0; i < N; i++) {
    const px = txOf(i).toFixed(1), py = powerY(i).toFixed(1);
    powerArea += `L${px} ${py} `;
    powerLine += `${i ? 'L' : 'M'}${px} ${py} `;
  }
  powerArea += `L${tlRight} ${pBot} Z`;

  const runs = (pred, y, h, fill) => {
    let out = '', start = -1;
    const flush = (end) => {
      const x0 = Math.max(tlLeft, start === 0 ? tlLeft : (txOf(start - 1) + txOf(start)) * 0.5);
      const x1 = Math.min(tlRight, end === N - 1 ? tlRight : (txOf(end) + txOf(end + 1)) * 0.5);
      const w = Math.max(3, x1 - x0);
      out += `<rect x="${x0.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="4" fill="${fill}"/>`;
    };
    for (let i = 0; i < N; i++) {
      const ok = pred(i);
      if (ok && start < 0) start = i;
      else if (!ok && start >= 0) { flush(i - 1); start = -1; }
    }
    if (start >= 0) flush(N - 1);
    return out;
  };
  const radioRects = runs((i) => s.los[i] === 1, rTop + 3, rH - 6, '#38bdf8');
  const bothRects = runs((i) => s.lit[i] === 1 && s.los[i] === 1, bTop + 3, bH - 6, '#30d158');

  let sunCount = 0, earthCount = 0, bothCount = 0;
  for (let i = 0; i < N; i++) {
    if (s.lit[i] === 1) sunCount++;
    if (s.los[i] === 1) earthCount++;
    if (s.lit[i] === 1 && s.los[i] === 1) bothCount++;
  }
  const sunPct = Math.round((sunCount / Math.max(1, N)) * 100);
  const earthPct = Math.round((earthCount / Math.max(1, N)) * 100);
  const bothPct = Math.round((bothCount / Math.max(1, N)) * 100);

  const dayTicks = [1, 5, 10, 15, 20, 25, 30].map((d) => {
    const frac = clamp((d - 1) / 29, 0, 1);
    const px = tlLeft + frac * tlW;
    const anchor = d === 1 ? 'start' : d === 30 ? 'end' : 'middle';
    return `<line x1="${px.toFixed(1)}" x2="${px.toFixed(1)}" y1="${pTop}" y2="${bTop + bH}" stroke="rgba(255,255,255,0.08)"/><text x="${px.toFixed(1)}" y="${bTop + bH + 17}" text-anchor="${anchor}" class="lbl">Day ${d}</text>`;
  }).join('');

  const svg = `<svg class="w-sky" viewBox="0 0 ${W} ${H}" role="img" aria-label="Live sky above lander and 30-day survival timeline">
    <defs>
      <radialGradient id="wSunGlow"><stop offset="0" stop-color="#ffb300" stop-opacity="0.8"/><stop offset="1" stop-color="#ffb300" stop-opacity="0"/></radialGradient>
      <linearGradient id="wGroundGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c4352"/><stop offset="1" stop-color="#1a1f2b"/></linearGradient>
      <linearGradient id="wPowerGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd60a" stop-opacity="0.65"/><stop offset="1" stop-color="#ff9f0a" stop-opacity="0.16"/></linearGradient>
      <clipPath id="wSkyClip"><rect x="${skyLeft}" y="${skyTop}" width="${skyW}" height="${skyBottom - skyTop}" rx="10"/></clipPath>
    </defs>
    <rect width="${W}" height="${H}" class="sky" rx="14"/>
    <text x="${skyLeft}" y="22" class="hd">LIVE VIEW FROM YOUR LANDER</text>
    <g transform="translate(${skyRight}, 18)" text-anchor="end">
      <circle cx="-212" cy="-3" r="4.5" fill="#ffb300"/><text x="-203" y="1" text-anchor="start" class="lbl">Sun</text>
      <circle cx="-158" cy="-3" r="4.5" fill="#38bdf8"/><text x="-149" y="1" text-anchor="start" class="lbl">Earth</text>
      <rect x="-98" y="-8" width="12" height="9" rx="2" fill="#3c4352" stroke="#8b93a5" stroke-width="1"/><text x="-82" y="1" text-anchor="start" class="lbl">Hills block sky</text>
    </g>
    <rect x="${skyLeft}" y="${skyTop}" width="${skyW}" height="${skyBottom - skyTop}" rx="10" fill="#0b101b" stroke="rgba(255,255,255,0.08)"/>
    <g clip-path="url(#wSkyClip)">
      <line x1="${skyLeft}" x2="${skyRight}" y1="${syOf(0).toFixed(1)}" y2="${syOf(0).toFixed(1)}" class="lvl"/>
      <text x="${skyLeft + 8}" y="${(syOf(0) - 5).toFixed(1)}" class="lbl">Eye-level horizon (0°)</text>
      <text x="${skyRight - 8}" y="${skyTop + 14}" text-anchor="end" class="lbl">+${yMax}° sky</text>
      <path d="${sunTrail}" fill="none" stroke="rgba(255,179,0,0.32)" stroke-width="1.6" stroke-dasharray="3 4"/>
      <path d="${earthTrail}" fill="none" stroke="rgba(56,189,248,0.4)" stroke-width="1.6"/>
      <circle data-b="sunglow" r="30" fill="url(#wSunGlow)" class="body"/>
      <circle data-b="sun" r="9.5" fill="#ffb300" class="body"/>
      <circle data-b="earth" r="8" fill="#38bdf8" stroke="#bfe9ff" stroke-width="1.5" class="body"/>
      <path d="${ground}" fill="url(#wGroundGrad)"/><path d="${edge}" class="ground-edge"/>
    </g>
    ${compass}
    <text data-b="sunlbl" class="tag">Sun</text><text data-b="earthlbl" class="tag">Earth</text>

    <line x1="${skyLeft}" x2="${skyRight}" y1="179" y2="179" stroke="rgba(255,255,255,0.1)"/>
    <text x="${skyLeft}" y="193" class="hd">30-DAY SURVIVAL TIMELINE</text>
    <text x="${skyRight}" y="193" text-anchor="end" class="lbl"><tspan fill="#ffd60a">● Sun ${sunPct}%</tspan> · <tspan fill="#38bdf8">● Earth ${earthPct}%</tspan> · <tspan fill="#30d158">● Both ${bothPct}%</tspan></text>

    <text x="${skyLeft}" y="${pTop + 21}" class="tl-lbl">Power (Sun)</text>
    <text x="${skyLeft}" y="${pTop + 36}" class="tl-sub">Solar watts</text>
    <rect x="${tlLeft}" y="${pTop}" width="${tlW}" height="${pH}" rx="6" class="tl-bg"/>
    <path d="${powerArea}" fill="url(#wPowerGrad)"/>
    <path d="${powerLine}" fill="none" stroke="#ffd60a" stroke-width="1.8" stroke-linejoin="round"/>
    ${sunCount === 0 ? `<text x="${tlLeft + tlW / 2}" y="${pTop + 28}" text-anchor="middle" class="tl-empty">No sunlight this month — stays in shadow</text>` : ''}

    <text x="${skyLeft}" y="${rTop + 14}" class="tl-lbl">Radio (Earth)</text>
    <text x="${skyLeft}" y="${rTop + 27}" class="tl-sub">Line of sight</text>
    <rect x="${tlLeft}" y="${rTop}" width="${tlW}" height="${rH}" rx="6" class="tl-bg"/>
    ${radioRects}
    ${earthCount === 0 ? `<text x="${tlLeft + tlW / 2}" y="${rTop + 19}" text-anchor="middle" class="tl-empty">Earth never rises above the horizon</text>` : ''}

    <text x="${skyLeft}" y="${bTop + 13}" class="tl-lbl">Both together</text>
    <text x="${skyLeft}" y="${bTop + 25}" class="tl-sub">Safe to work</text>
    <rect x="${tlLeft}" y="${bTop}" width="${tlW}" height="${bH}" rx="6" class="tl-bg"/>
    ${bothRects}
    ${bothCount === 0 ? `<text x="${tlLeft + tlW / 2}" y="${bTop + 17}" text-anchor="middle" class="tl-empty">Power and radio never overlap</text>` : ''}

    ${dayTicks}
    <rect data-b="futureVeil" y="${pTop}" height="${bTop + bH - pTop}" fill="#070a12" opacity="0.46" pointer-events="none"/>
    <line data-b="playhead" y1="${pTop - 4}" y2="${bTop + bH + 3}" stroke="#ffffff" stroke-width="2" pointer-events="none"/>
    <circle data-b="tlSunDot" r="4.5" fill="#ffd60a" stroke="#070a12" stroke-width="1.5" pointer-events="none"/>
    <circle data-b="tlEarthDot" cy="${rTop + rH / 2}" r="4.5" fill="#38bdf8" stroke="#070a12" stroke-width="1.5" pointer-events="none"/>
    <rect data-b="nowBox" y="${pTop - 17}" width="54" height="15" rx="7.5" fill="#ffffff" pointer-events="none"/>
    <text data-b="nowLbl" y="${pTop - 6}" text-anchor="middle" class="now-pill" pointer-events="none">Day 1</text>
    <text x="${tlLeft + tlW / 2}" y="${H - 9}" text-anchor="middle" class="tl-sub">Click or drag anywhere on the 30-day timeline to jump to that day</text>
    <rect data-tl x="${tlLeft}" y="${pTop - 10}" width="${tlW}" height="${bTop + bH - pTop + 22}" fill="transparent" class="tl-hit"/>
  </svg>`;

  const place = (root, i) => {
    const set = (k, attrs) => { const el = root.querySelector(`[data-b="${k}"]`); if (el) for (const a in attrs) el.setAttribute(a, attrs[a]); };
    const sx = sxOf(s.sunAz[i]), sy = syOf(s.sunEl[i]);
    const ex = sxOf(s.earthAz[i]), ey = syOf(s.earthEl[i]);
    const sunHidden = s.lit[i] !== 1, earthHidden = s.los[i] !== 1;
    set('sun', { cx: sx.toFixed(1), cy: sy.toFixed(1), opacity: sunHidden ? 0.35 : 1 });
    set('sunglow', { cx: sx.toFixed(1), cy: sy.toFixed(1), opacity: sunHidden ? 0 : 1 });
    set('earth', { cx: ex.toFixed(1), cy: ey.toFixed(1), opacity: earthHidden ? 0.35 : 1 });

    const clampX = (x) => clamp(x + 12, skyLeft + 6, skyRight - 96);
    const placeY = (y) => (y < skyTop + 22 ? y + 20 : y - 12);
    let slx = clampX(sx), sly = placeY(sy);
    let elx = clampX(ex), ely = placeY(ey);
    if (Math.abs(slx - elx) < 92 && Math.abs(sly - ely) < 18) {
      if (sly <= ely) { sly = Math.max(skyTop + 14, sly - 10); ely = Math.min(skyBottom - 6, sly + 18); }
      else { ely = Math.max(skyTop + 14, ely - 10); sly = Math.min(skyBottom - 6, ely + 18); }
    }
    set('sunlbl', { x: slx.toFixed(1), y: sly.toFixed(1), opacity: sunHidden ? 0.72 : 1 });
    set('earthlbl', { x: elx.toFixed(1), y: ely.toFixed(1), opacity: earthHidden ? 0.72 : 1 });
    const sunTxt = root.querySelector('[data-b="sunlbl"]');
    const earthTxt = root.querySelector('[data-b="earthlbl"]');
    const signed = (v) => { const r = Math.round(v); return `${r < 0 ? '−' : '+'}${Math.abs(r)}°`; };
    if (sunTxt) sunTxt.textContent = sunHidden ? 'Sun · hidden' : `Sun ${signed(s.sunEl[i])}`;
    if (earthTxt) earthTxt.textContent = earthHidden ? 'Earth · hidden' : `Earth ${signed(s.earthEl[i])}`;

    const px = txOf(i);
    const dayNum = Math.min(30, Math.floor((s.times[i] - s.times[0]) / DAY) + 1);
    set('playhead', { x1: px.toFixed(1), x2: px.toFixed(1) });
    set('futureVeil', { x: px.toFixed(1), width: Math.max(0, tlRight - px).toFixed(1) });
    set('tlSunDot', { cx: px.toFixed(1), cy: powerY(i).toFixed(1), opacity: sunHidden ? 0.35 : 1 });
    set('tlEarthDot', { cx: px.toFixed(1), opacity: earthHidden ? 0.35 : 1 });
    const pillX = clamp(px - 27, tlLeft, tlRight - 54);
    set('nowBox', { x: pillX.toFixed(1) });
    set('nowLbl', { x: (pillX + 27).toFixed(1) });
    const nowLbl = root.querySelector('[data-b="nowLbl"]');
    if (nowLbl) nowLbl.textContent = `Day ${dayNum}`;
  };

  const indexFromClientX = (svgEl, clientX) => {
    const rect = svgEl.getBoundingClientRect();
    const vx = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    return Math.round(clamp((vx - tlLeft) / tlW, 0, 1) * Math.max(0, N - 1));
  };

  return { svg, place, indexFromClientX };
}

// ---- South-pole lighting map for the sunny-spot game -----------------------
let illumCache = null;
async function loadIllum() {
  if (illumCache) return illumCache;
  const [illum, img] = await Promise.all([
    fetch(`${BASE}/sp_illum_2027.json`).then((r) => r.json()),
    new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = `${BASE}/sp_wac_450m.jpg`; }),
  ]);
  illumCache = { illum, img };
  return illumCache;
}
const IMG_HALF = 460000;
const toLatLon = (x, y) => { const rho = Math.hypot(x, y); return { lat: -(90 - (2 * Math.atan(rho / (2 * R))) / DEG), lon: Math.atan2(x, y) / DEG }; };
function illumAt(il, x, y) {
  const n = il.size, half = il.halfExtent, cell = il.cellSize;
  const c = Math.floor((x + half) / cell), r = Math.floor((half - y) / cell);
  if (c < 0 || r < 0 || c >= n || r >= n) return null;
  return il.illum[r * n + c] / il.scale;
}

/** Extract human-friendly mission events along a 30-day scan. */
function extractEvents(scan) {
  const s = scan.series, N = s.times.length, t0 = s.times[0];
  const ev = new Array(N);
  let last = s.lit[0] && s.los[0]
    ? 'Touchdown! Sunlight and Earth are both up.'
    : s.lit[0]
      ? 'Touchdown! Sunlight is up, but Earth is hidden.'
      : 'Touchdown in the dark — running on battery.';
  for (let i = 0; i < N; i++) {
    if (i > 0) {
      const dayNum = Math.floor((s.times[i] - t0) / DAY) + 1;
      const sunFlip = s.lit[i] !== s.lit[i - 1];
      const earthFlip = s.los[i] !== s.los[i - 1];
      if (sunFlip && s.lit[i] === 1) last = `Day ${dayNum}: Sun peeked above the hills — panels charging!`;
      else if (sunFlip && s.lit[i] === 0) last = `Day ${dayNum}: Sunset! Switching to lander battery.`;
      else if (earthFlip && s.los[i] === 1) last = `Day ${dayNum}: Earth rose into view — radio link open!`;
      else if (earthFlip && s.los[i] === 0) last = `Day ${dayNum}: Earth slipped behind hills — radio quiet.`;
    }
    ev[i] = last;
  }
  return ev;
}

export function createWalk({ app, sites, onOpenPro, onToggleTheme, onToggleSound }) {
  const st = {
    step: 0, visited: 0, name: '', patch: 'driller', site: null,
    startMs: Date.UTC(2026, 10, 16, 22), dayPickedFor: null,
    ctx: null, scan: null, v: null, battery: null, events: null, computeKey: '',
    idx: 0, playing: false, speed: 1, done: false, result: null, taskDone: {}, score: 0,
    guess: null, guesses: [], bestSpot: null, landPick: null, mapView: 'map', whereFor: null,
    route: 'direct', launchSite: 'ksc', flight: null, landed: false,
    slips: null, readAloud: false, demoShown: false,
  };
  try { st.name = localStorage.getItem('lsp.plannerName') || ''; } catch {}

  const SAVE_KEY = 'lsp.walk';
  const save = () => {
    try {
      const s = st.site;
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        step: st.step, visited: st.visited, startMs: st.startMs, dayPickedFor: st.dayPickedFor,
        patch: st.patch, route: st.route, launchSite: st.launchSite, landed: st.landed,
        guess: st.guess, guesses: st.guesses, landPick: st.landPick,
        site: s && (String(s.id).startsWith('custom') ? { id: s.id, name: s.name, short: s.short, lat: s.lat, lon: s.lon, group: 'custom' } : { id: s.id }),
      }));
    } catch {}
  };
  const restore = () => {
    try {
      const v = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!v || !(v.step > 0)) return 0;
      const site = v.site?.group === 'custom' ? v.site : sites.find((x) => x.id === v.site?.id);
      Object.assign(st, {
        visited: v.visited || 0,
        startMs: v.startMs || st.startMs,
        dayPickedFor: v.dayPickedFor || (site ? site.id : null),
        patch: MISSIONS.some((p) => p.id === v.patch) ? v.patch : 'driller',
        route: ROUTE_KID[v.route] ? v.route : 'direct',
        launchSite: LAUNCH_SITES.some((l) => l.id === v.launchSite) ? v.launchSite : 'ksc',
        guess: v.guess || null,
        guesses: Array.isArray(v.guesses) ? v.guesses : (v.guess ? [v.guess] : []),
        landPick: v.landPick || null,
      });
      if (site) st.site = site;
      return site ? Math.min(v.step, 5) : Math.min(v.step, 2);
    } catch { return 0; }
  };

  const root = document.createElement('section');
  root.id = 'xp-walk';
  root.className = 'w-story';
  root.setAttribute('aria-label', 'Beginner mode: Mission, land on the Moon');
  root.innerHTML = `
    <div class="w-top">
      <div class="w-brand"><svg width="20" height="20" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="8" r="2.5" fill="#ffb300"/></svg> Mission: Land on the Moon</div>
      <nav class="w-path" aria-label="Mission chapters"></nav>
      <button type="button" class="xp-chip xp-icon-btn" data-a="read" aria-pressed="false" title="Read each step aloud" aria-label="Read aloud">${icon('speech', 16)}</button>
      <button type="button" class="xp-chip xp-icon-btn" data-a="sound" data-sound-label aria-label="Mute sounds" title="Sound on / off"></button>
      <button type="button" class="xp-chip xp-icon-btn" data-a="efficient" aria-pressed="${efficient()}" aria-label="Efficient mode: no animations" title="Efficient mode: no animations or visual extras">${icon('zap', 16)}</button>
      <button type="button" class="xp-chip xp-icon-btn" data-a="theme" data-theme-label aria-label="Switch light or dark mode" title="Light / dark"></button>
      <button type="button" class="xp-chip" data-a="pro">Professional mode</button>
    </div>
    <div class="w-main"><div class="w-scene"></div></div>
    <div class="w-dock"><div class="w-dock-inner">
      <button type="button" class="xp-btn xp-btn-ghost" data-a="back">Back</button>
      <button type="button" class="xp-btn xp-btn-primary" data-a="next">Continue</button>
    </div></div>`;
  document.body.appendChild(root);

  const scene = root.querySelector('.w-scene');
  const nextBtn = root.querySelector('[data-a="next"]');
  const backBtn = root.querySelector('[data-a="back"]');
  const readBtn = root.querySelector('[data-a="read"]');

  let goTimer = 0;
  let stepCleanups = [];
  let flyScene = null;
  let computeSeq = 0;

  function cleanupActive() {
    clearTimeout(goTimer);
    goTimer = 0;
    st.playing = false;
    window.speechSynthesis?.cancel();
    for (const fn of stepCleanups) { try { fn(); } catch {} }
    stepCleanups = [];
    if (flyScene) { try { flyScene.dispose?.(); } catch {} flyScene = null; }
  }

  root.querySelector('[data-a="pro"]').addEventListener('click', () => {
    cleanupActive();
    onOpenPro(st.site, st.startMs, false);
  });
  root.querySelector('[data-a="theme"]').addEventListener('click', onToggleTheme);
  root.querySelector('[data-a="sound"]').addEventListener('click', () => onToggleSound?.());
  const effBtn = root.querySelector('[data-a="efficient"]');
  effBtn.addEventListener('click', () => setEfficient(!efficient()));
  window.addEventListener('lsp-efficient', () => effBtn.setAttribute('aria-pressed', String(efficient())));
  syncSoundLabels();

  backBtn.addEventListener('click', () => go(st.step - 1));
  nextBtn.addEventListener('click', () => (STEPS[st.step].next ? STEPS[st.step].next() : go(st.step + 1)));

  if (!('speechSynthesis' in window)) readBtn.hidden = true;
  readBtn.addEventListener('click', () => {
    st.readAloud = !st.readAloud;
    readBtn.setAttribute('aria-pressed', String(st.readAloud));
    readBtn.classList.toggle('is-on', st.readAloud);
    if (st.readAloud) speak(); else window.speechSynthesis?.cancel();
  });

  function speak() {
    if (!st.readAloud || !window.speechSynthesis) return;
    const sayEl = scene.querySelector('.w-say');
    if (!sayEl) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(sayEl.innerText.replace(/\s+/g, ' '));
    u.rate = 1.0;
    window.speechSynthesis.speak(u);
  }

  const why = (title, html) => `<details class="w-why"><summary><span>›</span> ${title}</summary><div class="why-body">${html}</div></details>`;
  const say = (h, ...ps) => `<div class="w-say"><h2>${h}</h2>${ps.map((p) => `<p>${p}</p>`).join('')}</div>`;
  const patchOf = (id = st.patch) => MISSIONS.find((p) => p.id === id) || MISSIONS[0];

  function scanKey() {
    if (!st.site) return '';
    return `${st.site.id}|${st.site.lat.toFixed(4)}|${st.site.lon.toFixed(4)}|${st.startMs}|${JSON.stringify(app.config)}`;
  }

  function compute(done) {
    const key = scanKey();
    if (st.scan && st.computeKey === key) { done?.(); return; }
    const seq = ++computeSeq;
    const siteSnap = st.site;
    const msSnap = st.startMs;
    setTimeout(() => {
      if (seq !== computeSeq || !siteSnap) return;
      const ctx = prepareSite(siteSnap, null, app.config);
      const scan = scanWindow(ctx, msSnap, 30, app.config);
      const v = verdicts(scan);
      const loadW = app.config.power?.loadW ?? 120;
      const battCap = Math.max(1, loadW * 48); // 48-hour survival battery
      const battery = simulateBattery(scan.series.watts, scan.series.dtH, {
        loadW,
        capacityWh: battCap,
        initialFrac: 1,
        chargeEff: app.config.power?.chargeEff ?? 0.95,
        dischargeEff: app.config.power?.dischargeEff ?? 0.95,
      });
      st.ctx = ctx;
      st.scan = scan;
      st.v = v;
      st.battery = battery;
      st.events = extractEvents(scan);
      st.computeKey = key;
      st.idx = 0;
      st.slips = null;
      done?.();
    }, 20);
  }

  function setSite(site) {
    st.site = site;
    st.scan = null; st.ctx = null; st.v = null; st.battery = null; st.events = null; st.computeKey = '';
    st.flight = null; st.landed = false; st.done = false; st.result = null;
    nextBtn.disabled = !st.site;
    if (String(site?.id || '').startsWith('custom') && app.ensureTerrain) {
      nextBtn.disabled = true;
      app.ensureTerrain().finally(() => { if (st.site === site) nextBtn.disabled = false; });
    }
  }

  function resetMission(toStep = 1) {
    cleanupActive();
    Object.assign(st, {
      visited: toStep,
      site: null,
      dayPickedFor: null,
      guess: null,
      guesses: [],
      bestSpot: null,
      landPick: null,
      mapView: 'map',
      whereFor: null,
      flight: null,
      landed: false,
      scan: null,
      ctx: null,
      v: null,
      battery: null,
      events: null,
      computeKey: '',
      idx: 0,
      done: false,
      result: null,
      taskDone: {},
      score: 0,
      slips: null,
    });
    save();
    go(toStep);
  }

  // ------------------------------------------------------------------ chapters
  const STEPS = [
    // 0 · Brief
    {
      mood: 'happy',
      render: () => `<div class="w-hero">
          <svg class="w-hero-art" viewBox="0 0 600 170" aria-hidden="true">
            <defs><radialGradient id="wE" cx=".35" cy=".35"><stop offset="0" stop-color="#7dd3fc"/><stop offset="1" stop-color="#1d4ed8"/></radialGradient><radialGradient id="wM" cx=".35" cy=".35"><stop offset="0" stop-color="#e5e7eb"/><stop offset="1" stop-color="#6b7280"/></radialGradient></defs>
            <path d="M70 120 C 220 -20, 400 -10, 540 95" fill="none" stroke="#fbbf24" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round" class="w-hero-trail"/>
            <circle cx="70" cy="120" r="42" fill="url(#wE)"/><circle cx="540" cy="100" r="24" fill="url(#wM)"/>
            <g class="w-hero-rocket">${rocketSvg()}</g>
          </svg>
          ${say('Mission: Land on the Moon', 'You’re the mission planner. Your job: land a robot on the Moon and keep it alive for a month.', 'To survive, it needs two things every day. Six quick steps, and I’ll guide you through each one.')}
          <div class="w-rules">
            <div class="w-rule"><i class="sun">${icon('sun', 18)}</i><div><b>1. Catch the Sun</b><span>Sunlight powers the solar panels and keeps the battery charged.</span></div></div>
            <div class="w-rule"><i class="earth">${icon('globe', 18)}</i><div><b>2. Keep Earth in view</b><span>No hills in the way means your lander can radio home.</span></div></div>
          </div>
          <label class="w-name" style="margin-top:18px;max-width:360px">Planner name<input type="text" maxlength="28" placeholder="Your name (optional)" value="${esc(st.name)}" data-name autocomplete="nickname"></label>
          ${why('Why is everyone going to the Moon’s south pole?', 'Craters near the south pole hold water ice that has stayed frozen for billions of years: water for drinking, air and rocket fuel. But the Sun there never climbs high, and Earth sits right on the horizon. That makes power and radio contact tricky, and that’s exactly what you’re about to plan for.')}
        </div>`,
      bind: () => {
        scene.querySelector('[data-name]').addEventListener('input', (e) => {
          st.name = e.target.value.trim();
          try { localStorage.setItem('lsp.plannerName', st.name); } catch {}
        });
      },
      cta: 'Pick my mission',
    },

    // 1 · Pick Mission Type
    {
      mood: 'happy',
      reaction: 'hop',
      render: () => `${say('What’s your mission?', 'Every lunar lander has a different job. Pick your mission type — this decides the <b>3 survival tasks</b> you’ll need to pull off once you land.')}
        <div class="w-content">
          <div class="w-mission-cards">${MISSIONS.map((p) => `
            <button type="button" class="w-mcard ${st.patch === p.id ? 'is-picked' : ''}" data-patch="${p.id}" style="--pc:${p.color}">
              <div class="w-mcard-art">${p.art}</div>
              <div class="w-mcard-head"><b>${p.name}</b><span>${p.tag}</span></div>
              <ul class="w-mcard-tasks">${p.tasks.map((t) => `<li>${icon(t.need === 'sun' ? 'sun' : t.need === 'earth' ? 'globe' : 'sparkles', 13)} <span>${t.label}</span></li>`).join('')}</ul>
            </button>`).join('')}
          </div>
        </div>`,
      bind: () => {
        scene.querySelectorAll('[data-patch]').forEach((b) => b.addEventListener('click', () => {
          st.patch = b.dataset.patch;
          scene.querySelectorAll('[data-patch]').forEach((x) => x.classList.toggle('is-picked', x === b));
          play('pop');
          save();
        }));
      },
      cta: 'Find a landing spot',
    },

    // 1 · Find the sunny spot
    {
      mood: () => (st.guess ? (st.guess.stars >= 2 ? 'happy' : 'think') : 'think'),
      reaction: () => (st.guess?.stars === 3 ? 'cheer' : 'hop'),
      render: () => {
        const g = st.guess;
        const gs = st.guesses || [];
        const revealed = gs.length >= 3 || (g && st.mapRevealed);
        const left = Math.max(0, 3 - gs.length);
        const guessList = gs.length ? `<div class="w-guess-list">${gs.map((p, idx) => {
          const isBest = g && p.x === g.x && p.y === g.y;
          return `<span class="w-gchip ${isBest ? 'is-best' : ''}">#${idx + 1}: <b>${Math.round(p.value * 100)}%</b>${isBest && gs.length > 1 ? ' ★' : ''}</span>`;
        }).join('')}</div>` : '';
        const result = !g ? '' : `<div class="w-guess ${g.stars >= 2 ? 'good' : ''}">${starRow(g.stars)}
            <div><div class="w-guess-top"><b>${g.value > 0 ? `Best of your ${gs.length} ${gs.length === 1 ? 'guess' : 'guesses'}: ${Math.round(g.value * 100)}% sunlight.` : 'All your guesses were in permanent shadow!'}</b><span class="w-pts-tag">+${g.stars * 100} / 300 pts</span></div>
            <span>${!revealed ? `${left} ${left === 1 ? 'guess' : 'guesses'} left — tap another ridge to beat ${Math.round(g.value * 100)}%!` : g.stars === 3 ? 'Brilliant! You found one of the best-lit ridges on the Moon.' : g.stars === 2 ? `Good eye! The very best spot nearby gets ${Math.round(g.best * 100)}%.` : g.value > 0 ? `The best spot nearby gets ${Math.round(g.best * 100)}%. High ridges win; crater floors lose.` : 'Crater floors here never see the Sun. Great for ice, terrible for solar panels.'}</span>
            ${guessList}</div></div>`;
        return `${say(revealed ? 'Here’s the real sunlight map!' : 'Find the sunny spot.', revealed ? 'Bright gold = lots of sunlight in 2027. Dark purple = shadow. Tap anywhere else to explore, or pick a famous landing site.' : `You get <b>3 guesses</b> on this 150 km south-pole photo. Tap where you think the Sun shines longest — we’ll land at your sunniest guess!`)}
          <div class="w-content"><div class="w-game">
            <div class="w-game-map">
              <div class="w-mapbox">
                ${st.site ? `<div class="w-maptabs" role="tablist" aria-label="Map view">
                  <button type="button" role="tab" data-mview="map" aria-selected="${st.mapView === 'map'}" class="${st.mapView === 'map' ? 'is-on' : ''}">${icon('sun', 13)} Sunlight map</button>
                  <button type="button" role="tab" data-mview="globe" aria-selected="${st.mapView === 'globe'}" class="${st.mapView === 'globe' ? 'is-on' : ''}">${icon('globe', 13)} 3D Moon</button>
                </div>` : ''}
                <canvas class="w-map" width="520" height="520" aria-label="South-pole map: tap to guess the sunniest spot"></canvas>
                <div class="w-map-hint">${revealed ? 'Tap anywhere to move your pin' : gs.length ? `Guess ${gs.length + 1} of 3: tap the map` : 'Tap the map (3 guesses)'}</div>
                <div class="w-demo" hidden aria-hidden="true"><svg class="w-cursor" viewBox="0 0 24 24" width="34" height="34"><path d="M4 2l15 9.5-6.6 1.4 3.7 7.3-2.9 1.4-3.6-7.3L4 19z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg><span class="w-ripple"></span><span class="w-demo-tag"></span></div>
                <div class="w-where" ${st.site && st.mapView === 'globe' ? '' : 'hidden'}><canvas class="w-where-moon" aria-label="Where this landing site is on the Moon"></canvas><div class="w-where-cap"></div></div>
              </div>
              <div class="w-map-foot">
                ${g && !revealed ? '<button type="button" class="w-link" data-a="reveal">Reveal map now</button>' : ''}
                ${g ? '<button type="button" class="w-link w-retry" data-a="retry">Hide map &amp; guess again</button>' : ''}
                ${revealed ? '<span class="w-map-legend"><i></i> Dark = 0% · <u></u> Bright = 80%+ Sun</span>' : ''}
              </div>
            </div>
            <div class="w-game-side">${result}
              ${g ? `<div class="w-landopts">
                  <button type="button" class="w-opt ${st.landPick === 'guess' && st.site ? 'is-picked' : ''}" data-land="guess"><b>Land at my best tapped spot</b><span>${g.value > 0 ? `${Math.round(g.value * 100)}% sunlight in 2027` : 'Brave choice: 0% sunlight (permanent shadow)'}</span></button>
                  ${revealed ? `<button type="button" class="w-opt ${st.landPick === 'best' && st.site ? 'is-picked' : ''}" data-land="best"><b>Jump to the sunniest spot</b><span>${Math.round(g.best * 100)}% sunlight, high on a polar ridge</span></button>` : ''}
                </div>
                <p class="w-note">Or try a famous place:</p>
                <div class="w-cards w-cards-sm">${FEATURED.map((f) => `<button type="button" class="w-card ${st.site?.id === f.id ? 'is-picked' : ''}" data-site="${f.id}"><div class="c-art" style="background:${f.art}"></div><h3>${f.title}</h3><span class="c-tag">${f.tag}</span></button>`).join('')}</div>`
                : `<div class="w-legend-wait">${icon('sun', 20)}<span>The Sun at the pole never climbs high. It circles the horizon, so <b>high crater rims</b> catch the most light!</span></div>`}
            </div></div>
            ${why('Where does this map come from?', 'The picture is NASA’s Lunar Reconnaissance Orbiter camera mosaic. The sunlight colours are our own calculation from NASA LOLA laser-altimeter heights: for every 1 km square, how often the Sun is above the hills during 2027. NASA Goddard publishes a similar map, and ours matches its pattern closely.')}</div>`;
      },
      bind: () => bindGame(),
      ready: () => !!st.site,
      cta: 'This is where we land',
    },

    // 2 · Pick a day
    {
      mood: 'happy',
      render: () => `${say('When do we touch down?', `We’re landing at <b>${esc(st.site.name)}</b>. Pick a day on the Moon’s weather forecast — one lunar day lasts a whole Earth month, so timing is everything.`)}
        <div class="w-content"><p class="w-picked" data-picked hidden></p><div class="w-forecast">
          <div class="w-calbox">
            <div class="w-calhead"><b>Moon forecast</b><span>For <b>${esc(st.site.short || st.site.name)}</b> — tap any day to test it</span></div>
            <div data-cal></div>
          </div>
          <div class="w-fc-side">
            <div class="w-daymoon">
              <canvas aria-label="The Moon on this day: where sunlight falls, with your landing spot"></canvas>
              <div class="w-daymoon-cap" aria-live="polite"></div>
              <div class="w-daymoon-scrub">
                <button type="button" class="xp-btn xp-btn-ghost w-mplay" data-a="playMonth">${icon('play', 14)} <span>Play month</span></button>
                <input type="range" min="0" max="29" value="0" step="0.25" data-a="monthScrub" aria-label="Preview day of the lunar month" />
              </div>
            </div>
            <div class="w-fc-summary" data-fc-summary></div>
            <button type="button" class="xp-btn xp-btn-primary w-findbtn" data-a="findDate">${icon('sparkles', 16)} Find the next perfect day</button>
            <p class="w-note" data-find-out aria-live="polite"></p>
          </div>
        </div></div>`,
      bind: () => bindCalendar(),
      cta: 'Get the rocket ready',
    },

    // 3 · Fly
    {
      mood: () => (st.landed ? 'wow' : 'happy'),
      reaction: () => (st.landed ? 'cheer' : 'hop'),
      render: () => {
        const f = st.flight || planFlight(st.startMs, { route: st.route, launchSite: st.launchSite });
        return `${say(st.landed ? 'Touchdown!' : 'How do we get there?', st.landed ? `The lander is safely down at <b>${esc(st.site.short || st.site.name)}</b>! Now the real test: can it survive 30 days?` : 'Pick a route and a launch pad. Faster isn’t always better: arriving fast means braking hard, which burns way more fuel.')}
          <div class="w-content">
            <div class="w-routes">${(() => {
              const keys = Object.keys(ROUTE_KID);
              const plans = keys.map((r) => ({ r, p: planFlight(st.startMs, { route: r, launchSite: st.launchSite }) }));
              const maxDays = Math.max(...plans.map((x) => x.p.doorToDoorDays), 1);
              const maxFuel = Math.max(...plans.map((x) => x.p.propKg), 1);
              return plans.map(({ r, p }) => {
                const info = ROUTE_KID[r];
                const timePct = Math.max(4, Math.round((p.doorToDoorDays / maxDays) * 100));
                const fuelPct = Math.max(4, Math.round((p.propKg / maxFuel) * 100));
                return `<button type="button" class="w-opt ${st.route === r ? 'is-picked' : ''}" data-route="${r}">
                <b>${info.name}</b>
                <span>${info.line}</span>
                <div class="w-route-bars">
                  <div><small>Trip: ${p.doorToDoorDays < 20 ? p.doorToDoorDays.toFixed(1) : Math.round(p.doorToDoorDays)} days</small><div class="w-rbar"><i style="width:${timePct}%;background:#38bdf8"></i></div></div>
                  <div><small>Fuel: ${Math.round(p.propKg).toLocaleString('en-GB')} kg</small><div class="w-rbar"><i style="width:${fuelPct}%;background:#fbbf24"></i></div></div>
                </div>
              </button>`;
              }).join('');
            })()}</div>
            <div class="w-pad-row">
              <span class="w-pad-lbl">${icon('mapPin', 14)} Launch pad:</span>
              <div class="w-pads">${LAUNCH_SITES.map((ls) => `<button type="button" class="w-pad ${st.launchSite === ls.id ? 'is-picked' : ''}" data-pad="${ls.id}">${ls.short}</button>`).join('')}</div>
            </div>
            <div class="w-flybox">
              <canvas class="w-fly" aria-label="The flight from Earth to the Moon"></canvas>
              <div class="w-fly-cap" aria-live="polite">${st.landed ? `Touchdown at ${esc(st.site.short || st.site.name)}!` : 'Ready on the launch pad'}</div>
              <div class="w-fly-telem" data-telem>
                <span><small>Phase</small><b data-t="phase">Launch pad</b></span>
                <span><small>Mission day</small><b data-t="day">Day 0.0</b></span>
                <span><small>From Earth</small><b data-t="dist">6,578 km</b></span>
              </div>
              <button type="button" class="w-recentre" data-a="recentre" hidden>${icon('rocket', 14)} Follow spacecraft</button>
              <div class="w-fly-hint">Drag to orbit · Scroll to zoom</div>
              <div class="w-count-big" aria-hidden="true"></div>
            </div>
            <div class="w-fly-ctrl">
              <button type="button" class="xp-btn xp-btn-primary" data-a="launch">${icon('rocket', 16)} <span data-launch-txt>${st.landed ? 'Fly it again' : 'Launch!'}</span></button>
              <button type="button" class="xp-btn xp-btn-ghost" data-a="flyPause" hidden>${icon('pause', 15)} <span>Pause</span></button>
              <div class="w-speed" role="group" aria-label="Flight speed">
                <button type="button" data-fspeed="1" class="is-on">1×</button>
                <button type="button" data-fspeed="2">2×</button>
                <button type="button" data-fspeed="4">4×</button>
              </div>
              <input type="range" min="0" max="1000" value="${st.landed ? 1000 : 0}" data-a="flyScrub" aria-label="Flight progress" />
              <button type="button" class="w-link" data-a="flySkip">Skip to landing</button>
            </div>
            <p class="w-note" data-fly-dates>Launch ${fmtDate(f.launchMs)} from ${esc(f.launchSite.short)} · touchdown ${fmtDate(f.touchdownMs)}</p>
            ${why('Why do some missions take months?', 'Leaving Earth is the same for everyone, but stopping at the Moon is not. Arrive fast and you must brake hard, which burns lots of fuel. Take a long, curvy route and the Sun’s pull slows you down for free, so you arrive gently. Japan’s SLIM took 4 months; Apollo 11 took 4 days.')}
          </div>`;
      },
      bind: () => bindFlight(),
      enter: () => { if (!st.scan) compute(); },
      cta: 'See if we survive',
      ready: () => true,
    },

    // 4 · Survive 30 days
    {
      mood: () => (!st.scan ? 'think' : st.done ? (st.result.stars >= 2 ? 'happy' : 'worried') : 'think'),
      reaction: () => (st.done && st.result?.stars === 3 ? 'cheer' : 'hop'),
      render: () => {
        if (!st.scan) return `${say('Unpacking the lander…', 'Reading the real terrain around your site and working out where the Sun and Earth will be for 30 days.')}<div class="w-loading"><div class="w-spinner"></div>Calculating 30 days of sky</div>`;
        const v = st.v;
        const mission = patchOf();
        const resultHtml = `<div class="w-result" data-result ${st.done ? '' : 'hidden'}>
          <div data-result-stars>${st.done ? starRow(st.result.stars, 34) : ''}</div>
          <div class="w-chips"><span class="w-chip ${v.power}">${icon('sun', 15)} Power at landing: ${LIGHT[v.power][0]}</span><span class="w-chip ${v.earth}">${icon('globe', 15)} Radio at landing: ${LIGHT[v.earth][0]}</span></div>
          <div class="w-facts">
            <div class="w-fact"><div class="k">Sunlight</div><div class="v">${Math.round(st.scan.stats.litFraction * 100)}%</div></div>
            <div class="w-fact"><div class="k">Earth in view</div><div class="v">${Math.round(st.scan.stats.earthCentreFraction * 100)}%</div></div>
            <div class="w-fact"><div class="k">30-Day Light</div><div class="v" data-light-pts>+${st.result ? st.result.stars * 100 : 0} / 300</div></div>
            <div class="w-fact"><div class="k">Mission Tasks</div><div class="v" data-score-val>+${st.score} / 300</div></div>
          </div>
          ${st.done && st.result.stars < 3 ? `<div class="w-row" style="justify-content:center;margin-top:12px"><button type="button" class="xp-btn xp-btn-ghost" data-a="tryDate">${icon('calendar', 15)} Try a better date</button></div>` : ''}
        </div>`;
        return `${say(st.done ? (st.result.stars >= 2 ? 'Mission survived!' : st.result.stars === 1 ? 'It made it, just.' : 'The lander went quiet.') : 'Survive 30 days.', st.done ? surviveLine() : `Press play and <b>click each ${esc(mission.name)} task</b> when its window is open to score points!`)}
          <div class="w-content"><div class="w-panel"><div data-sky>${skyline(st.ctx, st.scan, app.config.power.loadW).svg}</div>
            <div class="w-meters">
              <div class="w-meter sun"><span>${icon('sun', 16)} Power</span><div class="bar"><i data-m="sun"></i></div><b data-mv="sun"></b></div>
              <div class="w-meter batt"><span>${icon('zap', 16)} Battery (48 h)</span><div class="bar"><i data-m="batt"></i></div><b data-mv="batt"></b></div>
              <div class="w-meter earth"><span>${icon('globe', 16)} Radio</span><div class="bar"><i data-m="earth"></i></div><b data-mv="earth"></b></div>
              <div class="w-meter day"><span>${icon('calendar', 16)} Day</span><b data-mv="day"></b></div>
            </div>
            <div class="w-event-row">
              <div class="w-event-pill" data-ev aria-live="polite"></div>
              <div class="w-score-pill" data-score>${st.score} / 300 pts</div>
            </div>
            <div class="w-tasks" data-tasks>
              ${mission.tasks.map((t) => {
                const done = !!st.taskDone[t.id];
                return `<button type="button" class="w-task ${done ? 'is-done' : ''}" data-task="${t.id}"><div class="w-task-top"><b>${t.label}</b><span data-tv="${t.id}">${done ? '✓ +100 pts' : 'Waiting'}</span></div><small>${t.desc}</small></button>`;
              }).join('')}
            </div>
            <div class="w-controls">
              <button type="button" class="xp-btn xp-btn-primary w-play" data-a="play" aria-label="Play">${icon(st.playing ? 'pause' : 'play', 18)}</button>
              <div class="w-speed" role="group" aria-label="Playback speed">
                <button type="button" data-sspeed="1" class="${st.speed === 1 ? 'is-on' : ''}">1×</button>
                <button type="button" data-sspeed="3" class="${st.speed === 3 ? 'is-on' : ''}">3×</button>
                <button type="button" data-sspeed="6" class="${st.speed === 6 ? 'is-on' : ''}">6×</button>
              </div>
              <input type="range" min="0" max="${st.scan.series.times.length - 1}" value="${st.idx}" aria-label="Time over the next 30 days"/>
              <button type="button" class="w-link" data-a="skip">Skip to end</button>
            </div>
            <p class="w-live" aria-live="polite"></p></div>
            ${resultHtml}
            ${why('What am I looking at?', 'Top: the real view around your lander, centered on where Earth sits so it never jumps across the edge. The dark hills come from NASA’s LOLA laser altimeter; when the Sun (gold) or Earth (blue) dips behind the hills, it is blocked. Bottom: the full 30-day forecast showing when solar power charges the battery (gold), when Earth radio can hear us (blue), and when you have both at once (green).')}
            ${why('Why does the Sun behave like this?', 'The Moon’s axis is tilted only about 1.5°. Near the poles the Sun never climbs high: it circles the whole sky once every 29.5 days, just skimming the horizon, so a hill kilometres away can block it for days. Near the equator it’s simpler: about two weeks of day, then two weeks of night. Earth barely moves at all, because the Moon always keeps the same face towards us.')}
            <p class="w-note">${RULES_NOTE}</p></div>`;
      },
      enter: () => {
        st.done = false;
        st.result = null;
        st.taskDone = {};
        st.score = 0;
        if (!st.scan || st.computeKey !== scanKey()) {
          compute(() => { if (st.step === 5) render(5); });
        }
      },
      bind: () => bindSurvive(),
      ready: () => !!st.scan,
      cta: 'Get my mission badge',
    },

    // 5 · Badge
    {
      mood: 'happy',
      reaction: () => {
        const res = st.result || (st.scan ? missionStars(st.scan) : { stars: 0, both: 0 });
        return badgeScore(res.stars, st.guess, st.score).stars >= 2 ? 'cheer' : 'hop';
      },
      render: () => {
        const res = st.result || (st.scan ? missionStars(st.scan) : { stars: 0, both: 0 });
        const f = st.flight || planFlight(st.startMs, { route: st.route, launchSite: st.launchSite });
        const sc = badgeScore(res.stars, st.guess, st.score);
        const rank = missionRank(sc.stars);
        const patch = patchOf();
        return `${say('Mission complete!', 'You just did what real mission planners do: chose a site, picked a date, planned the flight and checked power and radio.')}
          <div class="w-content">
            <div class="w-badge ${sc.stars >= 2 && !reducedMotion() && !efficient() ? 'is-celebrate' : ''}" id="wBadge">
              <div class="b-ring" style="--pc:${patch.color}">${rocketSvg(54)}</div>
              <small>Lunar Site Planner · ${esc(patch.name)} Patch</small>
              <h3>${esc(st.name || 'Mission planner')}</h3>
              <div class="b-rank">${esc(rank.title)} · ${sc.total} / ${sc.max} pts</div>
              <p>landed at <b>${esc(st.site.name)}</b> on <b>${fmtDate(st.startMs)}</b>, flying from ${esc(f.launchSite.short)} on the ${esc(ROUTE_KID[f.route].name.toLowerCase())} route (${f.doorToDoorDays < 20 ? f.doorToDoorDays.toFixed(1) : Math.round(f.doorToDoorDays)} days).</p>
              ${starRow(sc.stars, 38)}
              <p class="b-rank-note">${esc(rank.note)}</p>
              <div class="b-pts"><span>Site Guess <b>${sc.spotPts}/300</b></span><span>30-Day Light <b>${sc.survPts}/300</b></span><span>Mission Tasks <b>${sc.taskPts}/300</b></span></div>
              <div class="b-facts"><span>${icon('sun', 14)} ${st.scan ? Math.round(st.scan.stats.litFraction * 100) : '–'}% sunlight</span><span>${icon('globe', 14)} ${st.scan ? Math.round(st.scan.stats.earthCentreFraction * 100) : '–'}% Earth in view</span><span>${icon('check', 14)} ${Math.round(res.both * 100)}% both</span></div>
              <small class="b-foot">Real NASA terrain and Sun and Earth positions · ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</small>
            </div>
            <div class="w-row" style="justify-content:center">
              <button type="button" class="xp-btn xp-btn-primary" data-a="print">${icon('printer', 16)} Print or save my badge</button>
              <button type="button" class="xp-btn xp-btn-ghost" data-a="openpro">Open this mission in Professional mode</button>
              <a class="xp-btn xp-btn-ghost" href="./labs.html" style="text-decoration:none">Explore the Physics in Lunar Science Labs →</a>
            </div>
            <div class="w-bonus">
              <h4>Bonus rounds</h4>
              <button type="button" class="w-opt" data-a="slip"><b>What if the rocket is late?</b><span>Rockets get delayed all the time. Check the same landing one, two and three months later.</span></button>
              <button type="button" class="w-opt" data-a="challenge"><b>Challenge: land somewhere harder</b><span>${st.site.id === 'shackleton' ? 'Try the far side, where Earth never rises.' : 'Try the floor of Shackleton crater. Can you get any stars?'}</span></button>
              <button type="button" class="w-opt" data-a="again"><b>Plan a new mission</b><span>Start fresh from the sunny-spot map.</span></button>
              <div data-slips></div>
            </div>
          </div>`;
      },
      bind: () => {
        scene.querySelector('[data-a="print"]').addEventListener('click', () => {
          document.body.classList.add('w-print-badge');
          window.print();
          setTimeout(() => document.body.classList.remove('w-print-badge'), 500);
        });
        scene.querySelector('[data-a="openpro"]').addEventListener('click', () => {
          cleanupActive();
          onOpenPro(st.site, st.startMs, true);
        });
        scene.querySelector('[data-a="again"]').addEventListener('click', () => resetMission(2));
        scene.querySelector('[data-a="challenge"]').addEventListener('click', () => {
          setSite(sites.find((s) => s.id === (st.site.id === 'shackleton' ? 'ce4' : 'shackleton')));
          st.landPick = null;
          go(5);
        });
        scene.querySelector('[data-a="slip"]').addEventListener('click', () => showSlips());
      },
      cta: 'New mission',
      next: () => resetMission(2),
    },
  ];

  // ---- Chapter 1: the sunny-spot game -----------------------------------------
  async function bindGame() {
    const canvas = scene.querySelector('.w-map');
    const ctx = canvas.getContext('2d');
    const { illum, img } = await loadIllum();
    if (!canvas.isConnected) return;

    const HALF = illum.halfExtent;
    const W = canvas.width;
    const toPx = (x, y) => [((x + HALF) / (2 * HALF)) * W, ((HALF - y) / (2 * HALF)) * W];
    const fromPx = (px, py) => [(px / W) * 2 * HALF - HALF, HALF - (py / W) * 2 * HALF];

    let best = { v: 0, x: 0, y: 0 };
    const n = illum.size;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const v = illum.illum[r * n + c] / illum.scale;
      if (v > best.v) best = { v, x: -HALF + (c + 0.5) * illum.cellSize, y: HALF - (r + 0.5) * illum.cellSize };
    }
    // Always populate bestSpot so "Land at the sunniest spot" works even after a restore.
    st.bestSpot = { ...toLatLon(best.x, best.y), value: best.v };

    const ov = document.createElement('canvas'); ov.width = n; ov.height = n;
    const oc = ov.getContext('2d'), od = oc.createImageData(n, n);
    const ramp = (v) => (v <= 0 ? [30, 27, 75, 200] : v < 0.3 ? [124, 58, 237, 150 + v * 150] : v < 0.6 ? [249, 115, 22, 170] : [253, 224, 71, 200 + v * 50]);
    for (let i = 0; i < n * n; i++) { const [rr, gg, bb, aa] = ramp(illum.illum[i] / illum.scale); od.data.set([rr, gg, bb, aa], i * 4); }
    oc.putImageData(od, 0, 0);

    function ring(x, y, col, label) {
      ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, 7); ctx.fill();
      ctx.font = '700 13px system-ui'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3;
      ctx.strokeText(label, x + 14, y + 4); ctx.fillText(label, x + 14, y + 4);
    }

    function draw() {
      ctx.fillStyle = '#05070c'; ctx.fillRect(0, 0, W, W);
      if (img) {
        const s = img.width / (2 * IMG_HALF);
        const sx = (IMG_HALF - HALF) * s, sw = 2 * HALF * s;
        ctx.drawImage(img, sx, sx, sw, sw, 0, 0, W, W);
      }
      const gs = st.guesses || [];
      const revealed = gs.length >= 3 || (st.guess && st.mapRevealed);
      if (revealed) {
        ctx.globalAlpha = 0.72; ctx.imageSmoothingEnabled = true; ctx.drawImage(ov, 0, 0, W, W); ctx.globalAlpha = 1;
        const [bx, by] = toPx(best.x, best.y);
        ring(bx, by, '#4ade80', `Sunniest (${Math.round(best.v * 100)}%)`);
      }
      gs.forEach((p, idx) => {
        const [gx, gy] = toPx(p.x, p.y);
        const isBest = st.guess && p.x === st.guess.x && p.y === st.guess.y;
        ring(gx, gy, isBest ? '#fbbf24' : '#94a3b8', `#${idx + 1} (${Math.round(p.value * 100)}%)`);
      });
      const [px0, py0] = toPx(0, 0);
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(px0, py0, 3, 0, 7); ctx.fill();
      ctx.font = '600 12px system-ui'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 3;
      ctx.strokeText('South pole', px0 + 6, py0 - 6); ctx.fillText('South pole', px0 + 6, py0 - 6);
      const km20 = (20000 / (2 * HALF)) * W;
      ctx.fillRect(16, W - 22, km20, 3); ctx.strokeText('20 km', 16, W - 28); ctx.fillText('20 km', 16, W - 28);
    }
    draw();

    // First-time snappy cursor demo
    const demo = scene.querySelector('.w-demo');
    let demoStop = null;
    if (!st.guess && !st.demoShown && !reducedMotion() && !efficient()) {
      st.demoShown = true;
      let pick = null, bestD = Infinity;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const v = illum.illum[r * n + c] / illum.scale;
        if (v < 0.3 || v > 0.5) continue;
        const x = -HALF + (c + 0.5) * illum.cellSize, y = HALF - (r + 0.5) * illum.cellSize;
        const d = Math.hypot(x + 30000, y - 25000);
        if (d < bestD) { bestD = d; pick = { x, y, v }; }
      }
      if (pick) demoStop = runDemo(pick);
    }
    function runDemo(pick) {
      const box = canvas.getBoundingClientRect();
      const [tx, ty] = toPx(pick.x, pick.y).map((q) => (q / W) * box.width);
      const cur = demo.querySelector('.w-cursor'), rip = demo.querySelector('.w-ripple'), tag = demo.querySelector('.w-demo-tag');
      demo.hidden = false;
      let raf = 0, stopped = false;
      const t0 = performance.now(), sx = box.width * 0.88, sy = box.height * 0.9;
      const stop = () => { stopped = true; cancelAnimationFrame(raf); demo.hidden = true; demo.classList.remove('is-clicked'); };
      const frame = (now) => {
        if (stopped || !canvas.isConnected) return;
        const t = (now - t0) / 1000;
        const u = Math.min(1, Math.max(0, (t - 0.15) / 1.0)), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
        const x = sx + (tx - sx) * e + Math.sin(e * Math.PI) * 32, y = sy + (ty - sy) * e - Math.sin(e * Math.PI) * 24;
        cur.style.transform = `translate(${x - 4}px, ${y - 2}px) scale(${t > 1.2 && t < 1.38 ? 0.82 : 1})`;
        if (t > 1.22 && !demo.classList.contains('is-clicked')) {
          demo.classList.add('is-clicked');
          rip.style.left = `${tx}px`; rip.style.top = `${ty}px`;
          tag.style.left = `${tx}px`; tag.style.top = `${ty}px`;
          tag.textContent = `Example: ${Math.round(pick.v * 100)}% sunlight`;
          play('click');
        }
        if (t > 2.8) {
          stop();
          const hint = scene.querySelector('.w-map-hint');
          if (hint && !st.guess) { hint.textContent = 'Your turn: tap where it’s sunniest'; hint.classList.add('is-go'); }
          return;
        }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      stepCleanups.push(stop);
      return stop;
    }

    // 3D Moon locator view (toggled by Map | 3D Moon tab)
    const where = scene.querySelector('.w-where');
    let whereRaf = 0;
    stepCleanups.push(() => cancelAnimationFrame(whereRaf));
    async function showWhere(site, animate) {
      if (!site || !where) return;
      st.whereFor = site.id;
      const mc = where.querySelector('canvas'), capEl = where.querySelector('.w-where-cap');
      const { getMoonThumbs, ease } = await moonThumbs();
      const m = await getMoonThumbs();
      if (!mc.isConnected) return;
      const polar = site.lat < -75;
      const label = site.short || site.name;
      const near = Math.abs(((site.lon + 540) % 360) - 180) <= 90;
      const side = site.lat < -75 ? 'where Earth skims the horizon and the Sun circles low all month' : near ? 'on the side of the Moon that faces Earth' : 'on the far side, where Earth is never in the sky';
      const band = site.lat < -75 ? 'right by the south pole' : site.lat < -50 ? 'in the southern highlands' : Math.abs(site.lat) < 25 ? 'near the Moon’s equator' : site.lat > 50 ? 'far in the north' : site.lat > 0 ? 'in the northern half' : 'in the southern half';
      capEl.innerHTML = `<b>${esc(label)}</b><span>${Math.abs(site.lat).toFixed(1)}° ${site.lat < 0 ? 'S' : 'N'}, ${Math.abs(site.lon).toFixed(1)}° ${site.lon < 0 ? 'W' : 'E'} · ${band}, ${side}.</span>`;
      const end = polar ? { lat: site.lat, lon: site.lon, dist: 1.42, fov: 26 } : { lat: site.lat, lon: site.lon, dist: 1.9, fov: 28 };
      const start = { lat: polar ? -25 : site.lat * 0.4, lon: site.lon - 70, dist: 4.6, fov: 30 };
      const upAt = (k) => { const a = new Float32Array([0, 1, 0]); if (!polar) return null; const b = [0, 0, 1]; const v = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; const l = Math.hypot(...v); return v.map((q) => q / l); };
      const frame = (k) => {
        const e = ease(k);
        const v = { lat: start.lat + (end.lat - start.lat) * e, lon: start.lon + (end.lon - start.lon) * e, dist: start.dist + (end.dist - start.dist) * e, fov: start.fov + (end.fov - start.fov) * e, up: upAt(e) };
        const pins = m.draw(mc, { ...v, pins: [{ lat: site.lat, lon: site.lon, hidden: k < 0.85, color: '#fbbf24', r: 6 }] });
        const p = pins[0];
        if (k >= 0.85 && p.front) {
          const g = mc.getContext('2d'), sc = mc.width / (mc.clientWidth || mc.width);
          g.save(); g.scale(sc, sc);
          const drop = Math.max(0, 1 - (k - 0.85) / 0.15) * 18;
          g.font = '700 14px system-ui'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.75)'; g.fillStyle = '#fff';
          g.strokeText(label, p.x + 12, p.y - 10 - drop); g.fillText(label, p.x + 12, p.y - 10 - drop);
          g.restore();
        }
      };
      if (!animate || reducedMotion() || efficient()) { frame(1); return; }
      const t0 = performance.now();
      let popped = false;
      const step = (now) => {
        if (!mc.isConnected || st.mapView !== 'globe') return;
        const k = Math.min(1, (now - t0) / 2000);
        frame(k);
        if (k >= 0.85 && !popped) { popped = true; play('pop'); }
        if (k < 1) whereRaf = requestAnimationFrame(step);
      };
      whereRaf = requestAnimationFrame(step);
    }
    if (st.site && st.mapView === 'globe') showWhere(st.site, st.whereFor !== st.site.id);

    scene.querySelectorAll('[data-mview]').forEach((b) => b.addEventListener('click', () => {
      st.mapView = b.dataset.mview;
      scene.querySelectorAll('[data-mview]').forEach((x) => {
        const on = x === b;
        x.classList.toggle('is-on', on);
        x.setAttribute('aria-selected', String(on));
      });
      where.hidden = st.mapView !== 'globe';
      if (st.mapView === 'globe' && st.site) showWhere(st.site, true);
      play('tick');
    }));

    canvas.addEventListener('pointerdown', () => demoStop?.());
    canvas.addEventListener('click', (e) => {
      demoStop?.();
      const r = canvas.getBoundingClientRect();
      const [x, y] = fromPx(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * W);
      const value = illumAt(illum, x, y) ?? 0;
      const ll = toLatLon(x, y);
      const tap = { x, y, value, ...ll };
      if (!Array.isArray(st.guesses)) st.guesses = [];
      if (st.guesses.length < 3 && !st.mapRevealed) {
        st.guesses.push(tap);
      } else {
        // After reveal, tapping explores and updates the highest-sunlight slot if higher, or moves the active pin.
        st.guesses[st.guesses.length - 1] = tap;
      }
      const top = st.guesses.reduce((a, b) => (b.value > a.value ? b : a), st.guesses[0]);
      st.guess = { ...top, best: best.v, stars: guessStars(top.value, best.v) };
      st.landPick = 'guess';
      st.mapView = 'map';
      setSite({ id: `custom-${top.lat.toFixed(3)}-${top.lon.toFixed(3)}`, name: 'Your best tapped spot', short: 'Your spot', lat: top.lat, lon: top.lon, group: 'custom' });
      play(st.guess.stars >= 2 ? 'go' : 'care');
      save();
      render(2);
    });
    scene.querySelector('[data-a="reveal"]')?.addEventListener('click', () => {
      st.mapRevealed = true;
      save();
      render(2);
    });

    scene.querySelectorAll('[data-land]').forEach((b) => b.addEventListener('click', () => {
      const p = b.dataset.land === 'guess' ? st.guess : st.bestSpot;
      if (!p) return;
      setSite({ id: `custom-${p.lat.toFixed(3)}-${p.lon.toFixed(3)}`, name: b.dataset.land === 'guess' ? 'Your spot near the south pole' : 'The sunniest spot on the map', short: b.dataset.land === 'guess' ? 'Your spot' : 'Sunniest spot', lat: p.lat, lon: p.lon, group: 'custom' });
      st.landPick = b.dataset.land;
      st.mapView = 'globe';
      save();
      render(2);
    }));
    scene.querySelectorAll('[data-site]').forEach((b) => b.addEventListener('click', () => {
      st.landPick = null;
      st.mapView = 'globe';
      setSite(sites.find((s) => s.id === b.dataset.site));
      save();
      render(2);
    }));
    scene.querySelector('[data-a="retry"]')?.addEventListener('click', () => {
      st.guess = null; st.guesses = []; st.mapRevealed = false; st.landPick = null; st.mapView = 'map'; setSite(null); save(); render(2);
    });
  }

  // ---- Chapter 2: Pick a day ---------------------------------------------------
  function bindCalendar() {
    if (st.dayPickedFor !== st.site.id) {
      st.dayPickedFor = st.site.id;
      const res = findNextWindow(st.site, Date.now(), app.config, { minDays: 3 });
      const pickedEl = scene.querySelector('[data-picked]');
      if (res) {
        st.startMs = res.ms; st.scan = null; st.computeKey = ''; st.flight = null;
        pickedEl.innerHTML = `${icon('sparkles', 16)} I picked the next perfect day for you: <b>${fmtDate(res.ms)}</b>. Tap any other day to experiment.`;
      } else {
        pickedEl.innerHTML = `${icon('moon', 16)} No day in the next year has sunlight and Earth together for 3 days here. Try it anyway, or go back and pick a sunnier spot.`;
      }
      pickedEl.hidden = false;
      save();
    }

    const ctx = prepareSite(st.site, null, app.config);
    const moonCanvas = scene.querySelector('.w-daymoon canvas'), moonCap = scene.querySelector('.w-daymoon-cap');
    const summaryEl = scene.querySelector('[data-fc-summary]');
    const scrub = scene.querySelector('[data-a="monthScrub"]');
    const playBtn = scene.querySelector('[data-a="playMonth"]');

    let thumbs = null, monthPlaying = false, monthRaf = 0;
    const stopMonth = () => {
      monthPlaying = false;
      cancelAnimationFrame(monthRaf);
      if (playBtn) playBtn.innerHTML = `${icon('play', 14)} <span>Play month</span>`;
    };
    stepCleanups.push(stopMonth);

    const polar = st.site.lat < -60;
    const drawMoon = (ms) => {
      if (!moonCanvas.isConnected) return;
      const e = evaluate(ms, ctx, app.config, { withDsn: false });
      const sun = e.sun.fraction > 0, earth = e.earth.los;
      if (thumbs) {
        const state = moonFixedState(ms);
        const col = sun && earth ? '#22c55e' : sun ? '#f59e0b' : '#ef4444';
        const view = polar ? { lat: -90, lon: 0, dist: 4.6, earthFlat: true } : { lat: st.site.lat, lon: st.site.lon, dist: 4.4 };
        thumbs.draw(moonCanvas, { ...view, sun: state.sun, earth: polar ? state.earth : null, pins: [{ lat: st.site.lat, lon: st.site.lon, color: col, r: 6 }] });
      }
      moonCap.innerHTML = `<b>${fmtDate(ms)}</b><span>${sun && earth ? 'Sun up and Earth in view' : sun ? 'Sun up, Earth hidden' : 'Night at your spot'}${polar ? ' · south pole view' : ''}</span>`;
      if (summaryEl) {
        summaryEl.innerHTML = `
          <div class="w-fstat ${sun ? 'is-ok' : 'is-bad'}">${icon('sun', 15)} <span>Sun: <b>${sun ? (e.sun.fraction >= 0.99 ? 'Full disk' : 'Partial') : 'Below hills'}</b></span></div>
          <div class="w-fstat ${earth ? 'is-ok' : 'is-bad'}">${icon('globe', 15)} <span>Earth: <b>${earth ? `${e.earth.clearance.toFixed(1)}° up` : 'Hidden'}</b></span></div>`;
      }
    };

    moonThumbs().then(({ getMoonThumbs }) => getMoonThumbs()).then((t) => { thumbs = t; drawMoon(st.startMs); });
    const onImg = () => { if (!moonCanvas.isConnected) { window.removeEventListener('lsp-moonthumb', onImg); return; } if (!monthPlaying) drawMoon(st.startMs); };
    window.addEventListener('lsp-moonthumb', onImg);
    stepCleanups.push(() => window.removeEventListener('lsp-moonthumb', onImg));

    const cal = createCalendar({
      getSite: () => st.site, getConfig: () => app.config, getSelectedMs: () => st.startMs, compact: true,
      onPick: (ms) => {
        stopMonth();
        scrub.value = 0;
        st.startMs = ms; st.scan = null; st.computeKey = ''; st.flight = null;
        save();
        cal.refresh();
        drawMoon(ms);
        play('tick');
      },
      onHover: (ms) => { if (!monthPlaying) drawMoon(ms ?? st.startMs); },
    });
    scene.querySelector('[data-cal]').appendChild(cal.el);
    cal.refresh();
    drawMoon(st.startMs);

    scrub.addEventListener('input', () => {
      stopMonth();
      const d = Number(scrub.value);
      drawMoon(st.startMs + d * DAY);
    });

    playBtn.addEventListener('click', () => {
      if (monthPlaying) { stopMonth(); drawMoon(st.startMs); return; }
      monthPlaying = true;
      playBtn.innerHTML = `${icon('pause', 14)} <span>Pause</span>`;
      const startDay = Number(scrub.value) >= 29 ? 0 : Number(scrub.value);
      const t0 = performance.now(), dur = (reducedMotion() || efficient()) ? 200 : 7000;
      const step = (now) => {
        if (!monthPlaying || !moonCanvas.isConnected) return;
        const k = Math.min(1, (now - t0) / dur);
        const d = startDay + k * (SYNODIC_MONTH_DAYS - startDay);
        scrub.value = d.toFixed(2);
        drawMoon(st.startMs + d * DAY);
        if (k < 1) monthRaf = requestAnimationFrame(step);
        else { stopMonth(); scrub.value = 0; drawMoon(st.startMs); }
      };
      monthRaf = requestAnimationFrame(step);
    });

    scene.querySelector('[data-a="findDate"]').addEventListener('click', () => {
      stopMonth();
      scrub.value = 0;
      const outEl = scene.querySelector('[data-find-out]');
      const res = findNextWindow(st.site, st.startMs, app.config, { minDays: 3 });
      if (!res) {
        outEl.textContent = 'I searched the next 12 months: there is no time here with sunlight and Earth in view together for 3 days. Try another place!';
        setLumi(scene.querySelector('[data-lumi]'), 'worried', 'hop', 140);
        return;
      }
      st.startMs = res.ms; st.scan = null; st.computeKey = ''; st.flight = null;
      save();
      cal.refresh();
      drawMoon(res.ms);
      outEl.textContent = `Found one: ${fmtDate(res.ms)}. Sunlight and Earth stay in view together for about ${((res.endMs - res.ms) / DAY).toFixed(0)} days.`;
      setLumi(scene.querySelector('[data-lumi]'), 'happy', 'cheer', 140);
      play('go');
    });
  }

  // ---- Chapter 3: launch and land -----------------------------------------------
  async function bindFlight() {
    const canvas = scene.querySelector('.w-fly');
    const cap = scene.querySelector('.w-fly-cap');
    const big = scene.querySelector('.w-count-big');
    const recentre = scene.querySelector('[data-a="recentre"]');
    const launchBtn = scene.querySelector('[data-a="launch"]');
    const launchTxt = scene.querySelector('[data-launch-txt]');
    const pauseBtn = scene.querySelector('[data-a="flyPause"]');
    const scrub = scene.querySelector('[data-a="flyScrub"]');
    const skipBtn = scene.querySelector('[data-a="flySkip"]');
    const datesEl = scene.querySelector('[data-fly-dates]');
    const phEl = scene.querySelector('[data-t="phase"]');
    const dayEl = scene.querySelector('[data-t="day"]');
    const distEl = scene.querySelector('[data-t="dist"]');

    const { createFlightScene } = await import('../scene/flightScene.js');
    if (!canvas.isConnected) return;

    const gl = hasWebGL();
    if (!gl) showNoWebGL(canvas.parentElement, 'The flight');
    if (flyScene) { flyScene.dispose?.(); flyScene = null; }
    flyScene = !gl ? noScene() : createFlightScene(canvas, { onHint: (h) => { if (h === 'follow-off') recentre.hidden = false; } });
    recentre.addEventListener('click', () => { flyScene.setFollow(true); recentre.hidden = true; });

    let plan = null, path = null, timeline = null;
    let flyRaf = 0, flyPlaying = false, flyPaused = false, flySpeed = 1, flyU = 0, countAbort = null;

    const stopFlight = () => {
      flyPlaying = false; flyPaused = false;
      cancelAnimationFrame(flyRaf);
      countAbort?.();
      countAbort = null;
      big.textContent = '';
      if (pauseBtn) pauseBtn.hidden = true;
      if (launchBtn) launchBtn.disabled = false;
    };
    stepCleanups.push(stopFlight);

    const idxAt = (t) => { let lo = 0, hi = path.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (path[m].t < t) lo = m + 1; else hi = m; } return lo; };

    const show = (u) => {
      flyU = clamp(u, 0, 1);
      if (scrub) scrub.value = Math.round(flyU * 1000);
      const t = timeline.timeAt(flyU);
      let i = flyU >= 1 ? path.length - 1 : idxAt(t);
      let frac = 0;
      if (flyU < 1 && i < path.length - 1) {
        if (path[i].t > t && i > 0) i--;
        const span = path[i + 1].t - path[i].t;
        if (span > 0) frac = clamp((t - path[i].t) / span, 0, 1);
      }
      const fast = timeline.isFastForward(flyU);
      flyScene.setFastForward(fast);
      flyScene.setIndex(i, frac);
      const ph = plan.phases.find((p) => t >= p.start && t <= p.end) || plan.phases.at(-1);
      const d = (t - plan.launchMs) / DAY;
      const distKm = Math.round(Math.hypot(...path[i].pos));
      if (phEl) phEl.textContent = ph.label.split(',')[0];
      if (dayEl) dayEl.textContent = `Day ${d.toFixed(1)}`;
      if (distEl) distEl.textContent = `${distKm.toLocaleString('en-GB')} km`;
      cap.textContent = flyU >= 1
        ? `Touchdown at ${plan.site.name}!`
        : fast ? `Fast-forward: ${Math.round((ph.end - ph.start) / DAY)} days circling the Moon · day ${d.toFixed(1)}`
        : `${ph.label} · day ${d.toFixed(1)}`;
    };

    const loadPlan = () => {
      stopFlight();
      plan = planFlight(st.startMs, { route: st.route, launchSite: st.launchSite });
      plan.site = { lat: st.site.lat, lon: st.site.lon, name: st.site.short || st.site.name };
      plan.siteDir = siteDirection(st.site.lat, st.site.lon, plan.touchdownMs);
      path = flightPath(plan, 0, phaseTimes(plan, 120));
      st.flight = plan;
      flyScene.setPlan(plan, path);
      timeline = flightTimeline(plan, { scale: 1.15 });
      if (datesEl) datesEl.textContent = `Launch ${fmtDate(plan.launchMs)} from ${plan.launchSite.short} · touchdown ${fmtDate(plan.touchdownMs)}`;
      show(st.landed ? 1 : 0);
      if (!st.landed) cap.textContent = `Ready at ${plan.launchSite.short}`;
      if (launchTxt) launchTxt.textContent = st.landed ? 'Fly it again' : 'Launch!';
    };

    const markLanded = () => {
      st.landed = true;
      flyPlaying = false; flyPaused = false;
      if (pauseBtn) pauseBtn.hidden = true;
      if (launchBtn) launchBtn.disabled = false;
      if (launchTxt) launchTxt.textContent = 'Fly it again';
      const sayH = scene.querySelector('.w-say h2');
      const sayP = scene.querySelector('.w-say p');
      if (sayH) sayH.textContent = 'Touchdown!';
      if (sayP) sayP.innerHTML = `The lander is safely down at <b>${esc(st.site.short || st.site.name)}</b>! Now the real test: can it survive 30 days?`;
      setLumi(scene.querySelector('[data-lumi]'), 'wow', 'cheer', 140);
      play('go');
      save();
    };

    loadPlan();

    scene.querySelectorAll('[data-route]').forEach((b) => b.addEventListener('click', () => {
      st.route = b.dataset.route;
      st.landed = false;
      scene.querySelectorAll('[data-route]').forEach((x) => x.classList.toggle('is-picked', x === b));
      play('tick');
      save();
      loadPlan();
    }));

    scene.querySelectorAll('[data-pad]').forEach((b) => b.addEventListener('click', () => {
      st.launchSite = b.dataset.pad;
      st.landed = false;
      scene.querySelectorAll('[data-pad]').forEach((x) => x.classList.toggle('is-picked', x === b));
      play('tick');
      save();
      loadPlan();
    }));

    scene.querySelectorAll('[data-fspeed]').forEach((b) => b.addEventListener('click', () => {
      flySpeed = Number(b.dataset.fspeed) || 1;
      scene.querySelectorAll('[data-fspeed]').forEach((x) => x.classList.toggle('is-on', x === b));
    }));

    scrub.addEventListener('input', () => {
      stopFlight();
      const u = Number(scrub.value) / 1000;
      show(u);
      if (u >= 1 && !st.landed) markLanded();
    });

    skipBtn.addEventListener('click', () => {
      stopFlight();
      show(1);
      markLanded();
    });

    pauseBtn.addEventListener('click', () => {
      if (!flyPlaying) return;
      flyPaused = !flyPaused;
      pauseBtn.innerHTML = flyPaused ? `${icon('play', 15)} <span>Resume</span>` : `${icon('pause', 15)} <span>Pause</span>`;
      if (!flyPaused) {
        let last = 0;
        const step = (ts) => {
          if (!flyPlaying || flyPaused || !canvas.isConnected) return;
          const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
          flyU = Math.min(1, flyU + (dt * flySpeed) / timeline.duration);
          show(flyU);
          if (flyU < 1) flyRaf = requestAnimationFrame(step);
          else markLanded();
        };
        flyRaf = requestAnimationFrame(step);
      }
    });

    launchBtn.addEventListener('click', async () => {
      stopFlight();
      launchBtn.disabled = true;
      st.landed = false;
      flyScene.resetView(); recentre.hidden = true; show(0); cap.textContent = 'Counting down…';
      let cancelled = false;
      countAbort = () => { cancelled = true; };
      if (!reducedMotion() && !efficient()) {
        for (const c of ['3', '2', '1', 'Liftoff!']) {
          if (cancelled || !canvas.isConnected) return;
          big.textContent = c; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop');
          play(c === 'Liftoff!' ? 'whoosh' : 'tick');
          await new Promise((r) => setTimeout(r, 480));
        }
      }
      if (cancelled || !canvas.isConnected) return;
      big.textContent = '';
      flyPlaying = true; flyPaused = false;
      pauseBtn.hidden = false;
      pauseBtn.innerHTML = `${icon('pause', 15)} <span>Pause</span>`;
      let last = 0;
      const step = (ts) => {
        if (!flyPlaying || flyPaused || !canvas.isConnected) return;
        const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0; last = ts;
        flyU = Math.min(1, flyU + (dt * flySpeed) / timeline.duration);
        show(flyU);
        if (flyU < 1) flyRaf = requestAnimationFrame(step);
        else markLanded();
      };
      flyRaf = requestAnimationFrame(step);
    });
  }

  // ---- Chapter 4: survive 30 days ------------------------------------------------
  function surviveLine() {
    const r = st.result, s = st.scan.stats;
    if (r.stars === 3) return `Power and radio together ${Math.round(r.both * 100)}% of the month. The team could drive, drill and send pictures home.`;
    if (r.stars === 2) return `Power and radio together ${Math.round(r.both * 100)}% of the time. It works, with careful planning around the gaps.`;
    if (r.stars === 1) return `Power and radio only overlapped ${Math.round(r.both * 100)}% of the time. Long silent spells: a tough mission.`;
    return s.litFraction === 0 ? 'No sunlight at all here this month: the battery ran flat. Great for finding ice, not for solar power.' : s.earthCentreFraction === 0 ? 'Earth never rose above the skyline, so we could never talk to it. Missions here need a relay satellite.' : 'Sunlight and Earth were never up at the same time. A very hard place to work.';
  }

  function bindSurvive() {
    if (!st.scan) return;
    const load = app.config.power.loadW;
    const sk = skyline(st.ctx, st.scan, load);
    const holder = scene.querySelector('[data-sky]');
    const range = scene.querySelector('input[type=range]');
    const live = scene.querySelector('.w-live');
    const evEl = scene.querySelector('[data-ev]');
    const playBtn = scene.querySelector('[data-a="play"]');
    const s = st.scan.series, N = s.times.length;
    const battCap = st.battery?.capacityWh || Math.max(1, load * 48);

    const sunCum = new Float32Array(N), earthCum = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      sunCum[i] = (i ? sunCum[i - 1] : 0) + (s.lit[i] === 1 ? 1 : 0);
      earthCum[i] = (i ? earthCum[i - 1] : 0) + (s.los[i] === 1 ? 1 : 0);
    }
    const mission = patchOf();
    const isTaskReady = (t, i) => {
      const sunUp = s.lit[i] === 1, earthUp = s.los[i] === 1;
      return t.need === 'sun' ? sunUp : t.need === 'earth' ? earthUp : (sunUp && earthUp);
    };

    const upd = () => {
      const i = st.idx;
      sk.place(holder, i);
      const sunNow = s.lit[i] === 1, earthNow = s.los[i] === 1;
      const pw = Math.min(1, s.watts[i] / Math.max(1, load * 1.5));
      const socFrac = st.battery ? clamp(st.battery.socWh[i] / battCap, 0, 1) : (sunNow ? 1 : 0.4);
      const netW = Math.round(s.watts[i] - load);
      scene.querySelector('[data-m="sun"]').style.width = `${(sunNow ? Math.max(0.12, pw) : 0) * 100}%`;
      const battBar = scene.querySelector('[data-m="batt"]');
      battBar.style.width = `${Math.round(socFrac * 100)}%`;
      battBar.classList.toggle('is-low', socFrac < 0.25);
      scene.querySelector('[data-m="earth"]').style.width = `${earthNow ? 100 : 0}%`;
      scene.querySelector('[data-mv="sun"]').textContent = sunNow ? `${Math.round(s.watts[i])} W` : '0 W (dark)';
      scene.querySelector('[data-mv="batt"]').textContent = `${Math.round(socFrac * 100)}% (${netW >= 0 ? `+${netW}` : `${netW}`} W)`;
      scene.querySelector('[data-mv="earth"]').textContent = earthNow ? 'In touch' : 'Earth hidden';
      scene.querySelector('[data-mv="day"]').textContent = `${Math.floor((s.times[i] - s.times[0]) / DAY) + 1} of 30 · ${fmtWhen(s.times[i])}`;
      if (evEl && st.events) evEl.textContent = st.events[i];
      for (const t of mission.tasks) {
        const done = !!st.taskDone[t.id];
        const ready = !done && isTaskReady(t, i);
        const row = scene.querySelector(`[data-task="${t.id}"]`);
        const val = scene.querySelector(`[data-tv="${t.id}"]`);
        if (row) {
          row.classList.toggle('is-done', done);
          row.classList.toggle('is-ready', ready);
        }
        if (val) val.textContent = done ? '✓ +100 pts' : ready ? 'Click now!' : 'Waiting';
      }
      const scoreEl = scene.querySelector('[data-score]');
      if (scoreEl) scoreEl.textContent = `${st.score} / 300 pts`;
      const scoreVal = scene.querySelector('[data-score-val]');
      if (scoreVal) scoreVal.textContent = `+${st.score} / 300`;
      live.textContent = `So far: sunlight ${Math.round((sunCum[i] / (i + 1)) * 100)}% of the time, Earth in view ${Math.round((earthCum[i] / (i + 1)) * 100)}%.`;
    };

    const revealResult = () => {
      st.playing = false;
      playBtn.innerHTML = icon('play', 18);
      if (st.done) return;
      st.done = true;
      st.result = missionStars(st.scan);
      play(st.result.stars >= 2 ? 'go' : st.result.stars === 1 ? 'care' : 'nogo');
      // Update result card and Lumi in place so the skyline SVG & accordions never flash or collapse.
      const resBox = scene.querySelector('[data-result]');
      if (resBox) {
        const starSlot = resBox.querySelector('[data-result-stars]');
        const lightPts = resBox.querySelector('[data-light-pts]');
        if (starSlot) starSlot.innerHTML = starRow(st.result.stars, 34);
        if (lightPts) lightPts.textContent = `+${st.result.stars * 100} / 300`;
        resBox.hidden = false;
        if (st.result.stars < 3 && !resBox.querySelector('[data-a="tryDate"]')) {
          const wrap = document.createElement('div');
          wrap.className = 'w-row';
          wrap.style.cssText = 'justify-content:center;margin-top:12px';
          wrap.innerHTML = `<button type="button" class="xp-btn xp-btn-ghost" data-a="tryDate">${icon('calendar', 15)} Try a better date</button>`;
          wrap.querySelector('[data-a="tryDate"]').addEventListener('click', () => go(3));
          resBox.appendChild(wrap);
        }
      }
      const sayH = scene.querySelector('.w-say h2');
      const sayP = scene.querySelector('.w-say p');
      if (sayH) sayH.textContent = st.result.stars >= 2 ? 'Mission survived!' : st.result.stars === 1 ? 'It made it, just.' : 'The lander went quiet.';
      if (sayP) sayP.textContent = surviveLine();
      setLumi(scene.querySelector('[data-lumi]'), st.result.stars >= 2 ? 'happy' : 'worried', st.result.stars === 3 ? 'cheer' : 'hop', 140);
      speak();
    };

    scene.querySelectorAll('[data-task]').forEach((btn) => btn.addEventListener('click', () => {
      const t = mission.tasks.find((x) => x.id === btn.dataset.task);
      if (!t || st.taskDone[t.id]) return;
      if (isTaskReady(t, st.idx)) {
        st.taskDone[t.id] = true;
        st.score += 100;
        play('go');
        upd();
      } else {
        play('care');
        btn.classList.remove('is-miss'); void btn.offsetWidth; btn.classList.add('is-miss');
        const val = btn.querySelector(`[data-tv="${t.id}"]`);
        if (val) val.textContent = t.need === 'sun' ? 'Need Sun!' : t.need === 'earth' ? 'Need Earth!' : 'Need both!';
      }
    }));

    scene.querySelector('[data-a="tryDate"]')?.addEventListener('click', () => go(3));

    let raf = 0, last = 0, acc = 0;
    const stopPlay = () => { st.playing = false; cancelAnimationFrame(raf); playBtn.innerHTML = icon('play', 18); };
    stepCleanups.push(stopPlay);

    const loop = (t) => {
      if (!st.playing || !scene.contains(range)) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0; last = t;
      // ~12 s full-month playback at 1× speed (about 120 samples/s)
      acc += dt * 120 * st.speed;
      const adv = Math.floor(acc);
      if (adv >= 1) {
        acc -= adv;
        st.idx = Math.min(N - 1, st.idx + adv);
        range.value = st.idx;
        upd();
        if (st.idx >= N - 1) { revealResult(); return; }
      }
      raf = requestAnimationFrame(loop);
    };

    range.addEventListener('input', () => {
      if (st.playing) stopPlay();
      st.idx = Number(range.value);
      upd();
      if (st.idx >= N - 1) revealResult();
    });

    scene.querySelectorAll('[data-sspeed]').forEach((b) => b.addEventListener('click', () => {
      st.speed = Number(b.dataset.sspeed) || 3;
      scene.querySelectorAll('[data-sspeed]').forEach((x) => x.classList.toggle('is-on', x === b));
    }));

    playBtn.addEventListener('click', () => {
      st.playing = !st.playing;
      playBtn.innerHTML = icon(st.playing ? 'pause' : 'play', 18);
      if (st.playing) {
        if (st.idx >= N - 1) st.idx = 0;
        last = 0; acc = 0;
        raf = requestAnimationFrame(loop);
      } else {
        cancelAnimationFrame(raf);
      }
    });

    scene.querySelector('[data-a="skip"]').addEventListener('click', () => {
      stopPlay();
      st.idx = N - 1;
      range.value = st.idx;
      upd();
      revealResult();
    });

    const tlHit = holder.querySelector('[data-tl]');
    const svgEl = holder.querySelector('svg');
    if (tlHit && svgEl) {
      let dragging = false;
      const scrubAt = (e) => {
        if (st.playing) stopPlay();
        st.idx = sk.indexFromClientX(svgEl, e.clientX);
        range.value = st.idx;
        upd();
        if (st.idx >= N - 1) revealResult();
      };
      tlHit.addEventListener('pointerdown', (e) => {
        dragging = true;
        tlHit.setPointerCapture?.(e.pointerId);
        scrubAt(e);
      });
      tlHit.addEventListener('pointermove', (e) => { if (dragging) scrubAt(e); });
      const endDrag = () => { dragging = false; };
      tlHit.addEventListener('pointerup', endDrag);
      tlHit.addEventListener('pointercancel', endDrag);
    }

    upd();
    if (st.playing && !st.done) raf = requestAnimationFrame(loop);
  }

  // ---- Bonus: launch slips ----------------------------------------------------------
  function showSlips() {
    const box = scene.querySelector('[data-slips]');
    box.innerHTML = '<div class="w-loading"><div class="w-spinner"></div>Checking later dates</div>';
    const rows = [];
    const run = (k) => {
      if (k > 3) {
        box.innerHTML = `<div class="w-slips">${rows.map((r) => `
          <div class="w-slip"><div><b>${r.label}</b><div class="lbl">${fmtShortDate(r.ms)}</div></div>
            <div><div class="lbl">Sunlight ${Math.round(r.sun * 100)}%</div><div class="bar"><i style="width:${r.sun * 100}%;background:#ffb300"></i></div></div>
            <div><div class="lbl">Earth in view ${Math.round(r.earth * 100)}%</div><div class="bar"><i style="width:${r.earth * 100}%;background:#38bdf8"></i></div></div>
            ${starRow(r.stars, 18)}</div>`).join('')}</div>
          <p class="w-note">A month changes a lot: the Sun’s path and Earth’s wobble only roughly repeat, and near the pole one degree decides whether the Sun clears a ridge.</p>`;
        return;
      }
      const ms = Math.round(st.startMs + k * SYNODIC_MONTH_DAYS * DAY);
      const ctx = st.ctx || prepareSite(st.site, null, app.config);
      const sc = scanWindow(ctx, ms, 30, app.config);
      rows.push({ label: k === 0 ? 'As planned' : `${k} month${k > 1 ? 's' : ''} late`, ms, sun: sc.stats.litFraction, earth: sc.stats.earthCentreFraction, stars: missionStars(sc).stars });
      setTimeout(() => run(k + 1), 10);
    };
    setTimeout(() => run(0), 20);
  }

  // ---- Shell ---------------------------------------------------------------------------
  function renderPath(i) {
    const nav = root.querySelector('.w-path');
    const frac = i / (CHAPTERS.length - 1);
    nav.innerHTML = `<svg class="w-path-art" viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true">
        <path d="M14 26 Q 200 -8 386 22" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="2" stroke-dasharray="3 6"/>
        <path d="M14 26 Q 200 -8 386 22" fill="none" stroke="#fbbf24" stroke-width="2.5" pathLength="1" stroke-dasharray="${frac} 1"/>
      </svg>
      <span class="w-planet e" aria-hidden="true"></span><span class="w-planet m" aria-hidden="true"></span>
      <span class="w-rocket" style="left:calc(14px + (100% - 28px) * ${frac})" aria-hidden="true">${rocketSvg(22)}</span>
      <ol>${CHAPTERS.map((c, k) => `<li><button type="button" data-ch="${k}" class="${k === i ? 'is-on' : k <= st.visited ? 'is-done' : ''}" ${k <= st.visited && k !== i ? '' : 'disabled'} aria-current="${k === i ? 'step' : 'false'}"><span class="w-ch-n">${k + 1}</span><span class="w-ch-t">. ${c}</span></button></li>`).join('')}</ol>`;
    nav.querySelectorAll('[data-ch]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.ch))));
  }

  function render(i) {
    cleanupActive();
    const step = STEPS[i];
    const mood = typeof step.mood === 'function' ? step.mood() : step.mood;
    const reaction = typeof step.reaction === 'function' ? step.reaction() : step.reaction || 'hop';
    scene.innerHTML = `<div class="w-lumi" data-lumi></div><div>${step.render()}</div>`;
    setLumi(scene.querySelector('[data-lumi]'), mood, reaction, 140);
    step.bind?.();
    nextBtn.textContent = step.cta || 'Continue';
    nextBtn.disabled = step.ready ? !step.ready() : false;
    backBtn.style.visibility = i === 0 ? 'hidden' : 'visible';
    renderPath(i);
    speak();
  }

  function go(i) {
    if (i < 0 || i >= STEPS.length) return;
    if (i > 2 && !st.site) i = 2;
    cleanupActive();
    play('tick');
    const doIt = () => {
      st.step = i;
      st.visited = Math.max(st.visited, i);
      save();
      render(i);
      STEPS[i].enter?.();
      root.scrollTo({ top: 0, behavior: (reducedMotion() || efficient()) ? 'auto' : 'smooth' });
    };
    if (scene.childElementCount && !reducedMotion() && !efficient()) {
      scene.classList.add('is-out');
      goTimer = setTimeout(() => { scene.classList.remove('is-out'); doIt(); }, 220);
    } else {
      doIt();
    }
  }

  return {
    open() {
      const step = restore();
      if (step >= 2 && String(st.site?.id || '').startsWith('custom') && app.ensureTerrain) {
        app.ensureTerrain().finally(() => go(step));
      } else {
        go(step);
      }
    },
    close() {
      cleanupActive();
    },
    restart() {
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      resetMission(0);
    },
    root,
  };
}

function rocketSvg(size = 30) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="w-rocket-ico"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" fill="#fb923c" stroke="#fb923c"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" fill="#f8fafc"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/><circle cx="16" cy="8" r="1.6" fill="#38bdf8" stroke="none"/></svg>`;
}
