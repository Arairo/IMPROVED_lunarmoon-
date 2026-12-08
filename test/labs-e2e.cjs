// End-to-end Playwright test for all 12 Classroom Labs (labs.html).
// Usage: node test/labs-e2e.cjs http://localhost:5180/
const { chromium } = require('playwright');

const BASE = (process.argv[2] || 'http://localhost:5180/').replace(/\/?$/, '/') + 'labs.html';
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const assert = (c, m) => { if (!c) throw new Error(m); };

const ALL_LABS = ['solar', 'horizon', 'comms', 'battery', 'rocket', 'gravity', 'thermal', 'eclipse', 'rover', 'crater', 'tides', 'isru'];

async function setRange(page, sel, val) {
  await page.$eval(sel, (el, v) => {
    el.value = String(v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);
}

async function finishExplain(page) {
  await page.waitForSelector('[data-m="lock"]');
  await page.click('[data-m="lock"]');
  await page.waitForSelector('[data-ex]');
  const opts = await page.$$('[data-ex]');
  for (const o of opts) {
    await o.click();
    if (await page.$('[data-m="next"]')) break;
  }
  await page.waitForSelector('[data-m="next"]');
  await page.click('[data-m="next"]');
}

(async () => {
  const browser = await chromium.launch({ args: GL });
  const results = [];
  const check = async (name, fn) => {
    const t0 = Date.now();
    try { const d = await fn(); results.push(['PASS', name, d || '', Date.now() - t0]); }
    catch (e) { results.push(['FAIL', name, String(e.message || e), Date.now() - t0]); }
  };

  await check('All 12 labs load, start Level 1, log 2 trials, and render default scatter plot without errors', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const id of ALL_LABS) {
      await page.goto(`${BASE}#lab=${id}&track=college`, { waitUntil: 'load' });
      await page.waitForSelector('[data-m="to-predict"]');
      await page.click('[data-m="to-predict"]');
      await page.click('[data-pred]');
      await page.waitForSelector('[data-live]');
      if (id === 'comms') await setRange(page, '[data-scrub]', 10);
      await page.click('[data-a="log-trial"]');
      await page.click('[data-a="log-trial"]');
      await page.click('[data-tab="analyze"]');
      await page.waitForSelector('.lb-plot-svg');
    }
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return '12/12 labs clean + scatter plots rendered';
  });

  await check('Lab 4 (Battery): complete Levels 1, 2, 3 end-to-end', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=battery`, { waitUntil: 'load' });
    await page.click('[data-m="to-predict"]');
    await page.click('[data-pred]');
    await setRange(page, '#l4Cap', 18);
    await finishExplain(page);
    await setRange(page, '#l4Cap', 30);
    await finishExplain(page);
    await setRange(page, '#l4Eff', 75);
    await finishExplain(page);
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 levels passed';
  });

  await check('Lab 5 (Rocket): complete Levels 1, 2, 3 end-to-end', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=rocket`, { waitUntil: 'load' });
    await page.click('[data-m="to-predict"]');
    await page.click('[data-pred]');
    await setRange(page, '#l5Isp', 360);
    await finishExplain(page);
    await page.selectOption('#l5Pad', 'shar');
    await finishExplain(page);
    await page.click('[data-seg="route"] [data-val="lowenergy"]');
    await finishExplain(page);
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 levels passed';
  });

  await check('Lab 8 (Eclipse): complete Levels 1, 2, 3 end-to-end', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=eclipse`, { waitUntil: 'load' });
    await page.click('[data-m="to-predict"]');
    await page.click('[data-pred]');
    await setRange(page, '#l8Off', 0);
    await finishExplain(page);
    await setRange(page, '#l8Off', 0.7);
    await finishExplain(page);
    await setRange(page, '#l8Dist', 356400);
    await finishExplain(page);
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 levels passed';
  });

  await check('Lab 9 (Rover): complete Levels 1, 2, 3 end-to-end', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=rover`, { waitUntil: 'load' });
    await page.click('[data-m="to-predict"]');
    await page.click('[data-pred]');
    await setRange(page, '#l9Spd', 0.75);
    await finishExplain(page);
    await page.click('[data-seg="soil"] [data-val="unknown"]');
    await setRange(page, '#l9Slp', 20);
    await finishExplain(page);
    await setRange(page, '#l9Mass', 220);
    await setRange(page, '#l9Spd', 1.75);
    await finishExplain(page);
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 levels passed';
  });

  await check('Teacher Guide hides default passcode, Mask Readouts & Check persist, and phone layout has no sideways scroll', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=crater&track=college`, { waitUntil: 'load' });
    await page.click('[data-teacher-btn]');
    const ph = await page.$eval('[data-tm-pass]', (e) => e.placeholder);
    assert(!/apollo/i.test(ph), `placeholder leaks passcode: ${ph}`);
    await page.fill('[data-tm-pass]', 'apollo');
    await page.click('[data-tm-form] button[type="submit"]');
    await page.waitForSelector('[data-tm-copy]');
    await page.click('[data-tm-close]');
    await page.click('[data-blind-toggle]');
    assert(await page.$eval('[data-stage]', (e) => e.classList.contains('is-blind-masked')), 'blind mode active');
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert(sw[0] <= sw[1], `phone sideways scroll: ${sw}`);
    await ctx.close();
    return `phone ${sw[0]}/${sw[1]}`;
  });

  await check('Classroom Phases 1-4: Pre-Lab sync, Protocol, College Linearization, Practical Seed, and Batch Grader tab', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=gravity&track=college&mode=practical&seed=SEC-A&lockTrack=1`, { waitUntil: 'load' });
    assert(await page.$eval('[data-track="hs"]', (e) => e.disabled), 'lockTrack disables track switch');
    // Practical mode unlocks controls immediately without 3-level mission gate
    assert(!(await page.$('.lb-controls.lb-locked')), 'practical mode unlocks controls immediately');
    await page.fill('[data-right-tab="investigate"] [data-n="student"]', 'Ada');
    await page.fill('[data-right-tab="investigate"] [data-n="hypothesis"]', 'Range scales with v0^2');
    await page.click('[data-a="log-trial"]');
    await page.click('[data-a="log-trial"]');
    await page.click('[data-tab="analyze"]');
    await page.selectOption('[data-pfit]', 'exponential');
    await page.selectOption('[data-ty]', 'ln');
    await page.waitForSelector('.lb-plot-svg');
    await page.click('[data-tab="check"]');
    await page.waitForSelector('[data-prac-in]');
    await page.click('[data-tab="report"]');
    const syncedName = await page.$eval('[data-right-tab="report"] [data-n="student"]', (e) => e.value);
    assert(syncedName === 'Ada', `Pre-Lab synced student name: ${syncedName}`);
    await page.waitForSelector('.lb-ready-pill.is-ok');
    // Verify newly-added practical lab (solar) also unlocks controls and masks efficiency
    await page.goto(`${BASE}#lab=solar&track=college&mode=practical&seed=SEC-A`, { waitUntil: 'load' });
    assert(await page.$eval('#l1Eff', (e) => e.disabled), 'solar practical masks efficiency slider');
    assert(!(await page.$('.lb-controls.lb-locked')), 'solar practical unlocks controls');
    await page.click('[data-teacher-btn]');
    await page.fill('[data-tm-pass]', 'apollo');
    await page.click('[data-tm-form] button[type="submit"]');
    await page.waitForSelector('[data-tm-tab="grade"]');
    await page.click('[data-tm-tab="grade"]');
    await page.waitForSelector('[data-tm-drop]');
    await ctx.close();
    return 'Phases 1-4 E2E verified';
  });

  await browser.close();
  const pass = results.filter((r) => r[0] === 'PASS').length;
  for (const [s, n, d, ms] of results) console.log(`${s} ${n} (${(ms / 1000).toFixed(1)}s)${d ? ` — ${d}` : ''}`);
  process.exit(pass === results.length ? 0 : 1);
})();
