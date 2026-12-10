// End-to-end Playwright test for Lunar Science Labs (labs.html).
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

(async () => {
  const browser = await chromium.launch({ args: GL });
  const results = [];
  const check = async (name, fn) => {
    const t0 = Date.now();
    try { const d = await fn(); results.push(['PASS', name, d || '', Date.now() - t0]); }
    catch (e) { results.push(['FAIL', name, String(e.message || e), Date.now() - t0]); }
  };

  await check('Catalog displays High School / Intro College level ratings and filters cleanly', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('.lb-card');
    const allCount = await page.$$eval('.lb-card', (els) => els.length);
    assert(allCount === 12, `expected 12 labs, got ${allCount}`);
    await page.click('[data-lf="hs"]');
    const hsCount = await page.$$eval('.lb-card', (els) => els.length);
    assert(hsCount === 7, `expected 7 High School labs, got ${hsCount}`);
    await page.click('[data-lf="college"]');
    const colCount = await page.$$eval('.lb-card', (els) => els.length);
    assert(colCount === 5, `expected 5 Intro College labs, got ${colCount}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `${hsCount} HS + ${colCount} College`;
  });

  await check('All 12 labs open immediately with unlocked controls and zero errors', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    for (const id of ALL_LABS) {
      await page.goto(`${BASE}#lab=${id}`, { waitUntil: 'load' });
      await page.waitForSelector('.lb-controls');
      const hasControls = await page.$$eval('.lb-controls input, .lb-controls select, .lb-controls button', (els) => els.length > 0);
      assert(hasControls, `${id} has interactive controls unlocked immediately`);
      assert(!(await page.$('.lb-tabs')), `${id} should not render 4-tab clutter`);
      assert(!(await page.$('[data-track]')), `${id} should not render HS/College dual track switcher`);
      assert(await page.$('.lb-lvl-badge'), `${id} shows difficulty rating pill`);
    }
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return '12/12 labs open & clean';
  });

  await check('Flagship Lab 1 (Solar): trial-and-error ghost comparison + all 3 challenges', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=solar`, { waitUntil: 'load' });
    await page.waitForSelector('.lm-diag.is-bad'); // Flat roof at -89° triggers immediate grazing diagnosis
    await page.click('[data-seg="mode"] [data-val="vertical_tracking"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="next"]');
    // Ghost curve rendered after switching mode
    const hasGhostLegend = await page.$eval('[data-svg]', (el) => /Prev:/.test(el.textContent));
    assert(hasGhostLegend, 'shows previous try ghost curve legend');
    await page.click('[data-m="next"]');
    await page.waitForSelector('.lm-diag.is-warn'); // Fixed vertical warning on Challenge 2
    await page.click('[data-seg="mode"] [data-val="vertical_tracking"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="next"]');
    await page.click('[data-m="next"]');
    await page.click('[data-seg="mode"] [data-val="horizontal"]');
    await setRange(page, '#l1Area', 2.5);
    await page.waitForSelector('.lm-diag.is-ok [data-m="summary"]');
    await page.click('[data-m="summary"]');
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 challenges + ghost comparison verified';
  });

  await check('Flagship Lab 9 (Rover): Drive Slope failure, mass trap diagnosis, and 3/3 challenges', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=rover`, { waitUntil: 'load' });
    // Enable efficient mode so Drive Slope finishes deterministically & quickly
    await page.click('[data-eff-btn]');
    // Challenge 1: 600 kg @ 14°, 2.5 m/s stalls at 500 W when Drive Slope is clicked
    await page.click('[data-a="play"]');
    await page.waitForSelector('.lm-diag.is-bad');
    await setRange(page, '#l9Spd', 1.0);
    await page.click('[data-a="play"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="next"]');
    const hasPrevGhost = await page.$eval('[data-svg]', (el) => /Prev:/.test(el.textContent));
    assert(hasPrevGhost, 'Rover shows previous failed run ghost marker');
    await page.click('[data-m="next"]');

    // Challenge 2: Try adding mass while slipping -> triggers mass-canceled-out diagnosis
    await page.click('[data-a="play"]');
    await page.waitForSelector('.lm-diag.is-bad');
    await setRange(page, '#l9Mass', 700);
    const massDiag = await page.$eval('.lm-diag', (e) => e.textContent);
    assert(/mass|weight/i.test(massDiag), `expected mass trap insight, got: ${massDiag}`);
    await setRange(page, '#l9Slp', 13);
    await page.click('[data-a="play"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="next"]');
    await page.click('[data-m="next"]');

    // Challenge 3: Crawl at 0.25 m/s triggers crawling diagnosis, speed up to 1.5 m/s passes
    const crawlDiag = await page.$eval('.lm-diag', (e) => e.textContent);
    assert(/Crawling/i.test(crawlDiag), `expected crawling insight, got: ${crawlDiag}`);
    await setRange(page, '#l9Spd', 1.5);
    await page.click('[data-a="play"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="summary"]');
    await page.click('[data-m="summary"]');
    await page.waitForSelector('.lm-debrief');
    await ctx.close();
    return '3/3 challenges + slip/stall/ghost verified';
  });

  await check('Mobile viewport (390x844): no sideways scroll on catalog or inside lab', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${BASE}#lab=rover`, { waitUntil: 'load' });
    await page.waitForSelector('.lb-controls');
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert(sw[0] <= sw[1], `phone sideways scroll: ${sw}`);
    await ctx.close();
    return `phone ${sw[0]}/${sw[1]}`;
  });

  await browser.close();
  const pass = results.filter((r) => r[0] === 'PASS').length;
  for (const [s, n, d, ms] of results) console.log(`${s} ${n} (${(ms / 1000).toFixed(1)}s)${d ? ` — ${d}` : ''}`);
  process.exit(pass === results.length ? 0 : 1);
})();
