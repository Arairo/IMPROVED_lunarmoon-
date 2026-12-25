// Right-hand panel: where you are, whether there is power and Earth in view at the time
// shown, and when that changes. Everything else is in Professional's Check step.

import { SITE_GROUPS } from '../../core/sites.js';
import { compass, deg, escapeHtml, fmtDuration, fmtLatLon, fmtUtc, pct } from './format.js';
import { term } from './glossary.js';

const PRECISION = {
  surveyed: 'surveyed position',
  reported: 'reported position',
  approx: 'approximate position',
  custom: 'custom point',
  computed: 'point chosen from LOLA terrain',
  'region centre': 'centre of the candidate region (spots inside it vary)',
};

// Plain-language status text. Status is always shown as shape + text + colour.
const POWER_TEXT = { go: 'Meets load', marginal: 'Below load', 'no-go': 'No sunlight' };
const COMMS_TEXT = { go: 'Available', marginal: 'Degraded', 'no-go': 'Unavailable' };
const status = (cls, text) => `<span class="status ${cls}">${text}</span>`;

export function renderSkeleton(root, site, ctx) {
  const group = site.group ? SITE_GROUPS[site.group] : 'Custom point';
  root.innerHTML = `
    <div class="site-title">
      <div>
        <h2>${escapeHtml(site.name)}</h2>
        <p class="site-meta"><span class="mono">${fmtLatLon(site.lat, site.lon)}</span> · ${escapeHtml(group)}${site.group === 'computed' || !site.group ? '' : ` · ${escapeHtml(PRECISION[site.precision ?? 'custom'] ?? site.precision)}`}</p>
        <p class="site-meta">Terrain: ${escapeHtml(ctx.horizon.source)}${ctx.horizon.terrain ? ` · ground <span class="mono">${ctx.groundHeight >= 0 ? '+' : '−'}${Math.abs(ctx.groundHeight).toFixed(0)} m</span>` : ''} ${term('lola')}</p>
      </div>
      <div class="actions">
        <button id="copyLink" class="small ghost" title="Copy a link to this scenario">Copy link</button>
      </div>
    </div>
    ${ctx.horizon.terrain ? '' : `<div class="note">The global LOLA terrain is still loading (or not built yet), so this horizon is the bare lunar sphere for now.</div>`}
    <div class="verdicts">
      <div class="verdict" id="vPower"></div>
      <div class="verdict" id="vComms"></div>
    </div>
    <div class="countdowns">
      <div class="countdown sun" id="cdSun"></div>
      <div class="countdown earth" id="cdEarth"></div>
    </div>
    <p class="fine">Click the ground in 3D to stand somewhere else. All the numbers and charts are in Professional, step 3.</p>
  `;
}

// While a "?" button inside a block is focused, pressed or hovered, rebuilding the
// block (every frame during playback) would remove it mid-click.
const busy = (el) => el.contains(document.activeElement) || !!el.querySelector('.gloss:hover, .gloss:active');

export function renderNow(root, { now, events, config }) {
  const vPower = root.querySelector('#vPower');
  if (!vPower) return;
  const sun = now.sun;
  // 8. "No sunlight" only when no part of the Sun is above the terrain.
  const powerText = now.powerStatus === 'no-go' && sun.fraction > 0 ? 'No array output' : POWER_TEXT[now.powerStatus];
  vPower.className = `verdict ${now.powerStatus}`;
  if (!busy(vPower)) vPower.innerHTML = `
    <div class="label"><span>Power</span>${status(now.powerStatus, powerText)}</div>
    <div class="big">${sun.watts >= 1 ? `${sun.watts.toFixed(0)} W` : '0 W'}</div>
    <div class="sub">Load ${config.power.loadW} W · Sun ${deg(sun.el)} at ${sun.az.toFixed(0)}° ${compass(sun.az)} · ${pct(sun.fraction)} of disk above terrain ${term('disk')}</div>`;

  const earth = now.earth;
  const vComms = root.querySelector('#vComms');
  vComms.className = `verdict ${now.commsStatus}`;
  vComms.innerHTML = `
    <div class="label"><span>Earth link</span>${status(now.commsStatus, COMMS_TEXT[now.commsStatus])}</div>
    <div class="big">${deg(earth.clearance, 1)}</div>
    <div class="sub">Earth centre ${earth.clearance >= 0 ? 'above' : 'below'} terrain · ${earth.lightTimeS.toFixed(2)} s one-way${now.commsReasons.length ? ` · ${escapeHtml(now.commsReasons[0])}` : ''}</div>`;

  const cd = (sel, kind, ev, upNow, labels) => {
    const target = root.querySelector(sel);
    const title = upNow ? labels.set : labels.rise;
    if (!ev) {
      target.innerHTML = `<div class="label">${title}</div><div class="value">Not within 40 days</div><div class="when">${kind} ${upNow ? 'stays up' : 'stays down'}</div>`;
      return;
    }
    target.innerHTML = `<div class="label">${title} in</div><div class="value">${fmtDuration(ev.ms - now.ms)}</div><div class="when">${fmtUtc(ev.ms)}</div>`;
  };
  cd('#cdSun', 'Sun', events.sun, sun.fraction > 0, { set: 'Sunset', rise: 'Sunrise' });
  cd('#cdEarth', 'Earth centre', events.earth, earth.los, { set: 'Earth centre sets', rise: 'Earth centre rises' });

}
