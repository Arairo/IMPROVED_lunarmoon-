#!/usr/bin/env node
// Prints the numbers the Classroom Labs missions are built on (src/labs/missions.js), from
// the current data, so the missions can be re-checked after a terrain rebuild. Same model
// as the Horizons lab (prepareSite without loaded terrain, 30 days from the 1st of a month).
//
//   node tools/labs_numbers.mjs
import sites from '../src/data/sites.js';
import { prepareSite, scanWindow, DEFAULT_CONFIG } from '../src/core/analysis.js';

const site = (id) => sites.find((s) => s.id === id);
const stats = (id, mastM, month) => {
  const cfg = { ...DEFAULT_CONFIG, mastHeightM: mastM };
  return scanWindow(prepareSite(site(id), null, cfg), Date.UTC(2027, month, 1, 12), 30, cfg).stats;
};
console.log('Horizons lab: Connecting Ridge, 2 m mast, sunlit share by month (2027):');
console.log('  ' + Array.from({ length: 12 }, (_, m) => `${m + 1}:${Math.round(stats('ridge', 2, m).litFraction * 100)}%`).join(' '));
console.log('Horizons lab: Connecting Ridge, January, longest dark spell by mast height:');
let first = null;
const row = [];
for (let mast = 0.5; mast <= 50; mast += 0.5) {
  const h = Math.round(stats('ridge', mast, 0).longestDarkH);
  if (mast === 2 || mast % 2 === 0) row.push(`${mast}:${h}h`);
  if (first == null && h < 50) first = { mast, h };
}
console.log('  ' + row.join(' '));
console.log(`  shortest mast with every dark spell under 50 h: ${first ? `${first.mast} m (${first.h} h)` : 'none up to 50 m'}`);
console.log('Horizons lab: October, 2 m mast, sunlit share by site:');
console.log('  ' + ['ridge', 'shackleton', 'a3-mp', 'a3-cb', 'a11', 'ce4'].map((id) => `${id}:${Math.round(stats(id, 2, 9).litFraction * 100)}%`).join(' '));
