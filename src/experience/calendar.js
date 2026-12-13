// Landing calendar: a month view where each day is coloured by how good a
// touchdown at the chosen site would be that day. Four colours, each in the legend:
//   green: Sun up and Earth clear of the terrain (the Check step's minimum) for 3+ days;
//   amber: Sun up and Earth above the terrain, but low or for less than 3 days;
//   power: Sun up, Earth hidden (power, but no direct radio);
//   red:   Sun down, no power.
// Click a day to pick it.

import { landingCalendar } from '../core/planning.js';
import { icon } from './icons.js';

const DAY = 86400000;
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtRun = (h) => (h >= 14 * 24 ? '14+ days' : h >= 48 ? `${(h / 24).toFixed(1)} days` : `${Math.round(h)} h`);

// The legend names; every tooltip starts with one of them, so the two always use the same words.
export const DAY_LABEL = { green: 'Best', amber: 'Short or low Earth', power: 'Power only', red: 'No sunlight' };

export function describeDay(d, minClearanceDeg = 2) {
  const rating = d.rating === 'amber' && !d.earth ? 'power' : d.rating;
  const why = rating === 'red' ? 'the Sun is down at touchdown, so no solar power'
    : rating === 'power' ? 'the Sun is up, but Earth is hidden, so no direct radio link'
    : d.earthLow ? `the Sun is up, but Earth is less than ${minClearanceDeg}° above the skyline, so the radio link is weak`
    : rating === 'green' ? `the Sun and Earth are up together for ${fmtRun(d.bothH)}`
    : `the Sun and Earth are up together for only ${fmtRun(d.bothH)} (under 3 days)`;
  return `${DAY_LABEL[rating]}: ${why}`;
}

/**
 * opts: { getSite, getConfig, getSelectedMs, onPick(ms), compact }
 * Returns { el, refresh(force) }.
 */
export function createCalendar({ getSite, getConfig, getSelectedMs, onPick, onHover = null, compact = false }) {
  const el = document.createElement('div');
  el.className = `xp-cal${compact ? ' is-compact' : ''}`;
  el.innerHTML = `
    <div class="c-head">
      <button type="button" class="c-nav" data-m="-1" aria-label="Previous month">${icon('chevronLeft', 16)}</button>
      <b class="c-title" aria-live="polite"></b>
      <button type="button" class="c-nav" data-m="1" aria-label="Next month">${icon('chevronRight', 16)}</button>
    </div>
    <div class="c-week">${WEEK.map((w) => `<span>${w.slice(0, compact ? 1 : 3)}</span>`).join('')}</div>
    <div class="c-grid" role="grid"></div>
    <div class="c-legend" role="list" aria-label="What the colours mean"><span role="listitem"><i class="green"></i><b>Best</b>: power and radio for 3+ days</span><span role="listitem"><i class="amber"></i><b>Short or low Earth</b>: under 3 days, or Earth under <span data-lgmin>2</span>°</span><span role="listitem"><i class="power"></i><b>Power only</b>: Earth hidden, no radio</span><span role="listitem"><i class="red"></i><b>No sunlight</b></span></div>
    <p class="c-tip" aria-live="polite"></p>`;
  const grid = el.querySelector('.c-grid');
  grid.addEventListener('mouseleave', () => onHover?.(null));
  const tip = el.querySelector('.c-tip');
  let month = null; // UTC ms of the 1st of the shown month
  let key = '';
  let lastSel = null;

  const firstOfMonth = (ms) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
  const addMonths = (ms, k) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1); };

  el.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => {
    month = addMonths(month ?? firstOfMonth(getSelectedMs()), Number(b.dataset.m));
    refresh(true);
  }));

  function refresh(force = false) {
    const site = getSite();
    if (!site) return;
    const sel = getSelectedMs();
    // Follow the touchdown date when it changes from elsewhere (Find, slips, Lumi).
    const selDayNow = Math.floor(sel / DAY);
    if (month === null || (selDayNow !== lastSel && firstOfMonth(sel) !== month)) month = firstOfMonth(sel);
    lastSel = selDayNow;
    const hourUtc = new Date(sel).getUTCHours() + new Date(sel).getUTCMinutes() / 60;
    const k = `${site.lat},${site.lon}|${month}|${hourUtc}|${JSON.stringify(getConfig())}|${Math.floor(sel / DAY)}`;
    if (!force && k === key) return;
    key = k;
    el.querySelector('.c-title').textContent = MONTH.format(month);
    el.querySelector('[data-lgmin]').textContent = getConfig().comms?.minClearanceDeg ?? 2;
    const lead = (new Date(month).getUTCDay() + 6) % 7; // Monday-first
    const daysIn = new Date(addMonths(month, 1) - DAY).getUTCDate();
    let cal = [];
    try { cal = landingCalendar(site, month, daysIn, getConfig(), { hourUtc }); } catch { cal = []; }
    const selDay = Math.floor(sel / DAY);
    const today = Math.floor(Date.now() / DAY);
    let html = '<span class="c-pad"></span>'.repeat(lead);
    cal.forEach((d, i) => {
      const dn = Math.floor(d.dayMs / DAY);
      const bar = Math.min(1, d.bothH / (14 * 24));
      html += `<button type="button" class="c-day ${d.rating}${dn === selDay ? ' is-sel' : ''}${dn === today ? ' is-today' : ''}" data-i="${i}" role="gridcell"
        aria-label="${LONG.format(d.dayMs)}: ${describeDay(d, getConfig().comms?.minClearanceDeg)}" title="${LONG.format(d.dayMs)} · ${describeDay(d, getConfig().comms?.minClearanceDeg)}">
        <span class="c-n">${i + 1}</span><span class="c-bar"><span style="width:${Math.round(bar * 100)}%"></span></span></button>`;
    });
    grid.innerHTML = html;
    grid.querySelectorAll('.c-day').forEach((b) => {
      const d = cal[Number(b.dataset.i)];
      b.addEventListener('mouseenter', () => { tip.textContent = `${LONG.format(d.dayMs)}: ${describeDay(d, getConfig().comms?.minClearanceDeg)}`; onHover?.(d.ms); });
      b.addEventListener('focus', () => { tip.textContent = `${LONG.format(d.dayMs)}: ${describeDay(d, getConfig().comms?.minClearanceDeg)}`; });
      b.addEventListener('click', () => { onPick(d.ms); tip.textContent = `Picked ${LONG.format(d.dayMs)}: ${describeDay(d, getConfig().comms?.minClearanceDeg)}`; });
    });
    const sd = cal.find((d) => Math.floor(d.dayMs / DAY) === selDay);
    if (!tip.textContent || force) tip.textContent = sd ? `${LONG.format(sd.dayMs)}: ${describeDay(sd, getConfig().comms?.minClearanceDeg)}` : 'Hover a day to see why it has that colour.';
  }
  /** Jump the view to the month that contains `ms`. */
  function show(ms) { month = firstOfMonth(ms); refresh(true); }
  return { el, refresh, show };
}
