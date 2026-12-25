// Captures every tutorial/promo screen from the production build (dark theme, 2x) in one
// pass, and records where each feature is on every shot (rects.json, as fractions of the
// 1600 x 1000 window) so highlight boxes and camera moves land on the real element.
//   npm run build && npx vite preview --port 5180 --strictPort
//   node capture.cjs [all | site,check,drive,...]  -> /tmp/claude-0/v2/cap/*.png + rects.json
const { chromium, devices } = require('playwright');
const fs = require('fs');
const O = '/tmp/claude-0/v2/cap/';
const BASE = 'http://localhost:5180/';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const seen = () => { try { for (const k of ['lsp.proWelcome2', 'lsp.cmpWelcome', 'lsp.controlsSeen', 'lsp.cmpTourSeen', 'lsp.welcomeOff', 'lsp.flightTourSeen', 'lsp.mapTourSeen']) localStorage.setItem(k, '1'); localStorage.setItem('lsp.theme', 'dark'); localStorage.setItem('lsp.sound', 'off'); } catch {} };
// What to measure: CSS selector, or ['text', ancestor levels | min height] for an element found by its text.
const SPEC = {
  rail: '.xp-flow:not(.xp-report)', best: '.f-best', search: '#siteFilterInput', groups: '#siteListContainer', artemis: '.site-group[data-group="artemis"]', coords: '#toggleCustomCoordBtn',
  pill: '#xp-notch', globe: '#globeViewport', timeline: '#timelineWrap', layersBtn: '[data-x="layers"]', menu: '.xp-menu', layerCard: '.xp-layer-card', modes: '.l-modes',
  steps: '.xp-flow .f-steps, .xp-flow nav', cal: '[data-cal]', calLegend: '.c-legend', find: '[data-find]', verdict: '.f-overall', fix: '.f-fix', fixDate: '[data-fix-date]', undo: '[data-fix-undo]', full: '[data-full]', lines: ['text', 'Earth contact:', 50],
  power: ['text', 'Power: GO', 50], earth: ['text', 'Earth contact:', 50], slopeLine: ['text', 'Ground slope:', 50],
  how: ['details', 'worked out'], move: '.p-btns', whatifOut: ['text', 'Moved 1 km', 30], areaBtn: '[data-disp]', area: '[data-disp-out]', near: '[data-near]', nearOut: '[data-near-out]', dates: '[data-day], [data-slip]',
  driveMap: '#driveViewport', veh: '.dv-vehs, [data-veh]', where: ['text', 'Where to?', 90], driveV: '[data-result] .f-v', driveStats: '.dv-stats', sure: '[data-sure]', watch: '[data-watch]', driveBar: '.dv-bar',
  flightSide: '.fl-side', flightTabs: '.fl-tabs', burns: '.fl-table', routes: '.fl-cmp', flightBar: '.fl-bar', flightStats: '.fl-stats', flightCaption: '.fl-caption',
  cmpWinner: ['text', 'gives the lander power', 60], cmpCards: ['text', 'Touchdown', 300],
  report: '#xp-report', reportTools: '#xp-report .r-tools', expand: '[data-r="wide"]', reportSummary: '.xp-flow:not(.xp-report) .f-report, .xp-flow:not(.xp-report) [data-report]', terrainBtn: '[data-terrain]', openBtn: '[data-r="open"]',
  lumi: ['text', 'Answers come from', 300], lumiAnswer: ['text', 'right now', 60], tour: ['text', 'Welcome to Professional', 60],
  trustStats: ['text', 'checks against NASA', 60], trustTable: ['text', 'CHECKED AGAINST WHAT FLEW', 20],
  back: 'a.mode-link', t3dPower: '#vPower', t3dEarth: '#vEarth', stand: '#viewStandSun', standE: '#viewStandEarth', cesium: '.cesium-widget, #cesiumContainer',
  help: '[data-x="help"]', tourItem: ['text', 'Show me around', 24], trustItem: ['text', 'Accuracy, data and sources', 24], lumiBtn: '[data-x="lumi"]', play: '#playPauseBtn', polarTab: '#tabPolarBtn', polarOverlay: ['text', 'SOUTH-POLE LOLA OVERLAY', 60],
};
const measure = (p) => p.evaluate((SPEC) => {
  const W = innerWidth, H = innerHeight, out = {};
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.right > 0 && r.top < H && r.left < W; };
  const grow = (e, minH) => { while (e && e.parentElement && e.getBoundingClientRect().height < minH) e = e.parentElement; return e; };
  const byText = (t) => { let best = null; for (const e of document.querySelectorAll('body *')) { if (!vis(e) || !(e.innerText || '').includes(t)) continue; if (!best || e.innerText.length < best.innerText.length) best = e; } return best; };
  for (const [k, s] of Object.entries(SPEC)) {
    let e = null;
    if (typeof s === 'string') e = [...document.querySelectorAll(s)].find(vis);
    else if (s[0] === 'text') e = grow(byText(s[1]), s[2]);
    else if (s[0] === 'sel') { e = document.querySelector(s[1]); for (let i = 0; i < s[2] && e; i++) e = e.parentElement; }
    else if (s[0] === 'details') e = [...document.querySelectorAll('details')].find((d) => vis(d) && (d.querySelector('summary')?.textContent || '').includes(s[1]));
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    out[k] = [r.left / W, r.top / H, r.right / W, r.bottom / H].map((v) => +Math.min(1, Math.max(0, v)).toFixed(4));
  }
  return out;
}, SPEC);
(async () => {
  fs.mkdirSync(O, { recursive: true });
  const rects = fs.existsSync(O + 'rects.json') ? JSON.parse(fs.readFileSync(O + 'rects.json', 'utf8')) : {};
  const b = await chromium.launch({ args: GL });
  const log = (...a) => console.log(...a);
  const run = async (name, fn) => { try { await fn(); } catch (e) { log('FAIL', name, e.message.split('\n')[0]); } };
  const W = (p, ms) => p.waitForTimeout(ms);
  const shot = async (p, n) => { await p.screenshot({ path: O + n + '.png' }); rects[n] = await measure(p); fs.writeFileSync(O + 'rects.json', JSON.stringify(rects, null, 0)); log('shot', n, Object.keys(rects[n]).length); };
  const clickText = async (p, t) => { const ok = await p.evaluate((t) => { const els = [...document.querySelectorAll('button, [role^=menuitem], li, a, summary')].filter((e) => e.offsetParent && e.innerText.split('\n')[0].trim().startsWith(t)); const e = els[els.length - 1]; if (e) e.click(); return !!e; }, t); if (!ok) throw new Error('no item ' + t); };
  const go = (p, i) => p.$eval(`[data-go="${i}"]`, (x) => x.click());
  const only = process.argv[2] || 'all';
  const want = (n) => only === 'all' || only.split(',').includes(n);
  const NOGO = '#pro&id=ridge&t=2026-11-16T22:00Z', GOOD = '#pro&id=ridge&t=2026-11-19T22:00Z';
  /** A fresh page per part, so nothing done for one shot shows up in the next. */
  const part = async (name, hash, fn) => {
    if (!want(name)) return;
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }); await ctx.addInitScript(seen); const p = await ctx.newPage();
    p.on('pageerror', (e) => log('pageerror', name, e.message));
    await run(name, async () => { await p.goto(BASE + hash, { waitUntil: 'load' }); await p.waitForFunction(() => /Best overall/.test(document.querySelector('.f-best')?.parentElement?.textContent || document.body.textContent), null, { timeout: 60000 }); await W(p, 4000); await fn(p); });
    await ctx.close();
  };
  const into = (p, sel, block = 'center') => p.evaluate(([s, b]) => document.querySelector(s)?.scrollIntoView({ block: b }), [sel, block]);

  if (want('landing')) {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }); await ctx.addInitScript(seen); const p = await ctx.newPage();
    await p.goto(BASE, { waitUntil: 'load' });
    for (let i = 0; i < 8; i++) { await W(p, i === 0 ? 300 : 450); await shot(p, `land${i}`); }
    await W(p, 2500); await shot(p, 'land_end');
    await ctx.close();
  }
  await part('site', NOGO, async (p) => {
    await shot(p, 'site');
    await p.fill('#siteFilterInput', 'Shackleton'); await W(p, 800); await shot(p, 'site_search'); await p.fill('#siteFilterInput', ''); await W(p, 500);
    await p.click('.site-group[data-group="artemis"] > summary'); await W(p, 700); await shot(p, 'site_group'); await p.click('.site-group[data-group="artemis"] > summary');
    await p.click('#toggleCustomCoordBtn'); await W(p, 600); await shot(p, 'site_coords');
  });
  await part('layers', NOGO, async (p) => {
    await p.click('[data-x="layers"]'); await W(p, 700); await shot(p, 'layers_menu');
    await clickText(p, 'Sunlight'); await W(p, 4000); await shot(p, 'layer_sun_now');
    await p.click('.l-modes [data-m="window"]'); await W(p, 4000); await shot(p, 'layer_sun_window');
    await p.click('.l-modes [data-m="year"]'); await W(p, 4000); await shot(p, 'layer_sun_year');
    for (const [t, n] of [['Earth in view', 'layer_earth'], ['Sun + Earth together', 'layer_both'], ['Never sunlit', 'layer_shadow'], ['Height', 'layer_height'], ['Slope', 'layer_slope']]) {
      await run(n, async () => { await p.click('[data-x="layers"]'); await W(p, 600); await clickText(p, t); await W(p, 4000); await shot(p, n); });
    }
  });
  await part('polar', NOGO, async (p) => {
    await p.click('#tabPolarBtn'); await W(p, 5000); await shot(p, 'polar');
    for (const [v, n] of [['illum', 'polar_sun'], ['earth', 'polar_earth']]) { await p.$eval(`input[name="polarOverlay"][value="${v}"]`, (r) => r.click()); await W(p, 4000); await shot(p, n); }
  });
  await part('play', NOGO, async (p) => {
    const tl = await p.evaluate(() => { const r = document.getElementById('timelineCanvas').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    for (let i = 0; i < 40; i++) { await p.mouse.click(tl.x + tl.w * (0.08 + 0.9 * i / 39), tl.y + tl.h * 0.4); await W(p, 350); await shot(p, `tl${String(i).padStart(2, '0')}`); }
  });
  // Date: both ways to choose. Check: NO GO, then the way out, then what is folded underneath.
  await part('check', NOGO, async (p) => {
    await go(p, 1); await W(p, 2500); await shot(p, 'date0');
    await into(p, '.c-legend', 'end'); await W(p, 700); await shot(p, 'date_cal');
    await go(p, 2); await W(p, 2500); await shot(p, 'check_nogo');
    await p.click('[data-fix-date]'); await W(p, 3500); await shot(p, 'check_fixed');
    await into(p, '[data-full]', 'end'); await W(p, 600); await shot(p, 'check_folded');
    await p.click('[data-full] > summary'); await W(p, 900); await into(p, '[data-full]', 'start'); await W(p, 900); await shot(p, 'check_full');
    await p.click('[data-full] > summary'); await W(p, 400);
    await p.evaluate(() => { const d = [...document.querySelectorAll('details')].find((x) => x.offsetParent && /worked out/i.test(x.querySelector('summary')?.textContent || '')); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }); await W(p, 800); await shot(p, 'check_more');
  });
  await part('whatif', GOOD, async (p) => {
    await go(p, 3); await W(p, 2500); await shot(p, 'whatif');
    await run('area', async () => { await clickText(p, 'Check the landing area'); await p.waitForFunction(() => /touches down/.test(document.querySelector('[data-disp-out]')?.textContent || ''), null, { timeout: 60000 }); await W(p, 800); await shot(p, 'whatif_area'); });
    await run('near', async () => { await p.click('[data-near]'); await p.waitForFunction(() => /Checked \d+/.test(document.querySelector('[data-near-out]')?.textContent || ''), null, { timeout: 90000 }); await into(p, '[data-near-out]'); await W(p, 800); await shot(p, 'whatif_near'); });
    await run('n', async () => { await p.click('button[data-dir="N"]'); await W(p, 5000); await shot(p, 'whatif_n'); });
  });
  await part('drive', GOOD, async (p) => {
    await go(p, 4); await W(p, 4000);
    await p.click('[data-z="6000"]').catch(() => {}); await W(p, 1500); await shot(p, 'drive0');
    await p.$eval('[data-veh="ltvCrew"]', (x) => x.click()); await W(p, 1200); await shot(p, 'drive_veh');
    const plan = async (km, az, n) => {
      await p.selectOption('[data-qd]', km); await p.selectOption('[data-qa]', az); await p.$eval('[data-qset]', (x) => x.click());
      await W(p, 1500); await p.waitForFunction(() => document.querySelector('[data-sure] .dv-lvl'), null, { timeout: 120000 }); await W(p, 1500);
      await into(p, '[data-result] .f-v', 'start'); await W(p, 700); await shot(p, n);
    };
    await plan('2', '0', 'drive_bad'); await plan('5', '270', 'drive_ok');
    for (let i = 0; i < 24; i++) { await p.$eval('[data-d="scrub"]', (x, v) => { x.value = String(v); x.dispatchEvent(new Event('input', { bubbles: true })); }, Math.round(1000 * i / 23)); await W(p, 450); await shot(p, `dv${String(i).padStart(2, '0')}`); }
  });
  await part('flight', GOOD, async (p) => {
    await go(p, 1); await W(p, 800); await p.$eval('[data-flight]', (x) => x.click()); await W(p, 6000); await shot(p, 'flight0');
    const r = await (await p.$('[data-f="scrub"]')).boundingBox();
    await p.mouse.click(r.x + r.width * 0.5, r.y + r.height / 2); await W(p, 2500); await shot(p, 'flight2');
    await p.$eval('[data-tab="burns"]', (x) => x.click()); await W(p, 1200); await shot(p, 'flight_burns');
    await p.$eval('[data-tab="compare"]', (x) => x.click()); await W(p, 1200); await shot(p, 'flight_routes');
  });
  await part('compare', GOOD, async (p) => { await go(p, 3); await W(p, 1000); await p.$eval('[data-cmp="best"]', (x) => x.click()); await W(p, 4000); if (/What do you want to compare/.test(await p.evaluate(() => document.body.innerText))) await clickText(p, 'Compare now').catch(() => p.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.offsetParent && /My plan vs the best spot/.test(b.innerText)).pop()?.click())); await W(p, 6000); await shot(p, 'cmp1'); });
  await part('report', GOOD, async (p) => {
    await go(p, 5); await W(p, 2500); await shot(p, 'report');
    await p.$eval('[data-r="open"]', (x) => x.click()); await W(p, 2500); await shot(p, 'report_col');
    await p.$eval('[data-r="wide"]', (x) => x.click()); await W(p, 2000); await shot(p, 'report_wide');
  });
  await part('help', GOOD, async (p) => {
    await p.click('[data-x="help"]'); await W(p, 800); await shot(p, 'help'); await p.keyboard.press('Escape'); await W(p, 500);
    await run('lumi', async () => { await p.click('[data-x="lumi"]'); await W(p, 1500); const inp = p.locator('textarea, input[placeholder*="best date"], input[placeholder*="Try"]').first(); await inp.fill('Is it GO right now?'); await inp.press('Enter'); await W(p, 3500); await shot(p, 'lumi2'); await p.keyboard.press('Escape'); await W(p, 800); });
    await p.click('[data-x="help"]'); await W(p, 800); await clickText(p, 'Accuracy, data and sources'); await W(p, 2000); await shot(p, 'trust');
  });
  await part('terrain', GOOD, async (p) => {
    await go(p, 2); await W(p, 1500); await into(p, '[data-terrain]'); await W(p, 600); await shot(p, 'terrain_btn');
    await Promise.all([p.waitForURL(/planner\.html/, { timeout: 60000 }), p.$eval('[data-terrain]', (x) => x.click())]);
    await p.waitForFunction(() => !!(window.lunarApp && document.querySelector('#vPower .big')), null, { timeout: 120000 }); await W(p, 16000); await shot(p, 'terrain0');
    await p.click('#viewStandSun'); await W(p, 14000); await shot(p, 'terrain_sun');
    await p.click('#viewStandEarth'); await W(p, 14000); await shot(p, 'terrain_earth');
    await Promise.all([p.waitForURL(/#pro/, { timeout: 60000 }), p.$eval('a.mode-link', (a) => a.click())]); await W(p, 8000); await shot(p, 'terrain_back');
  });
  if (want('phone')) {
    const ctx = await b.newContext({ ...devices['iPhone 14 Pro'] }); await ctx.addInitScript(seen); const p = await ctx.newPage();
    await p.goto(BASE + '#pro', { waitUntil: 'load' }); await W(p, 9000);
    await p.screenshot({ path: O + 'phone_pro.png' });
    await p.$eval('[data-go="2"]', (x) => x.click()).catch(() => {}); await W(p, 2500); await p.screenshot({ path: O + 'phone_check.png' });
    await ctx.close();
  }
  await b.close();
})();
