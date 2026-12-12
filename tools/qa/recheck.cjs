// QA recheck: re-runs every scenario from the 2026-12-11 QA reports against a site
// and prints what a tester would see, at desktop, tablet and phone widths.
//
//   node tools/qa/recheck.cjs                                       # the live site
//   node tools/qa/recheck.cjs http://localhost:4174/IMPROVED_lunarmoon-/   # a local build
//
// Local build first:  BASE_PATH=/IMPROVED_lunarmoon-/ npm run build
//                     BASE_PATH=/IMPROVED_lunarmoon-/ npx vite preview --port 4174 --strictPort
// Needs Playwright (npm i --no-save playwright && npx playwright install chromium).
// Expected results for the current main are listed in FIX_INSTRUCTIONS_ROUND2.md.
const { chromium } = require('playwright');
const BASE = (process.argv[2] || 'https://arairo.github.io/IMPROVED_lunarmoon-/').replace(/\/?$/, '/');
const W = [[1458, 812], [1024, 768], [768, 1024], [768, 493], [390, 844]];
const vis = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return 'missing'; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return (r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none') ? 'visible' : 'hidden'; }, sel);
const txt = (page, sel) => page.evaluate((s) => (document.querySelector(s)?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 230), sel);
const clickJs = (page, sel) => page.evaluate((s) => { const e = document.querySelector(s); if (e) e.click(); return !!e; }, sel);
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of W) {
    console.log(`\n===== ${w}x${h} · ${BASE} =====`);
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript(() => { try { localStorage.setItem('lsp.welcomeOff', '1'); localStorage.setItem('lsp.proWelcome2', '1'); } catch {} });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + 'index.html#pro&id=ridge', { waitUntil: 'load', timeout: 90000 });
    await page.waitForTimeout(5000);
    // Below 1024 px the steps live in the bottom "Steps" tab, as a phone user would open it.
    if (w < 1024) { await clickJs(page, '[data-mob="site"]'); await page.waitForTimeout(800); }
    // 2.1 / 1.1: Date step
    await clickJs(page, 'button[data-go="1"]'); await page.waitForTimeout(2000);
    await page.evaluate(() => document.querySelector('.xp-cal .c-legend')?.scrollIntoView());
    console.log('2.1 legend:', await vis(page, '.xp-cal .c-legend'), '|', await txt(page, '.xp-cal .c-legend'));
    console.log('2.1 day classes:', await page.$$eval('.xp-cal .c-day', (els) => [...new Set(els.map((e) => e.className.split(' ')[1]))].join(',')));
    console.log('1.1 start:', await page.$eval('[data-dt]', (e) => e.value));
    console.log('1.1 find button:', await vis(page, '[data-find]'));
    await clickJs(page, '[data-find]'); await page.waitForTimeout(2500);
    console.log('1.1 finder says:', await txt(page, '[data-find-out]'));
    console.log('1.1 date now:', await page.$eval('[data-dt]', (e) => e.value));
    await clickJs(page, 'button[data-go="2"]'); await page.waitForTimeout(2500);
    console.log('1.1 check verdict:', await txt(page, '[data-verdict] .f-overall'));
    console.log('2.2 assessment label:', await page.evaluate(() => [...document.querySelectorAll('#assessmentRoot *')].filter((e) => !e.children.length).map((e) => e.textContent.trim()).find((t) => /· (GO|NO GO)/.test(t)) || '(none)'));
    console.log('2.2 notch:', await txt(page, '.n-top'));
    // 3.1
    console.log('3.1 spacecraft chip:', await vis(page, '[data-x="spacecraft"]'), 'aria=', await page.$eval('[data-x="spacecraft"]', (e) => e.getAttribute('aria-label')).catch(() => null));
    console.log('3.1 old #settingsOpenBtn:', await vis(page, '#settingsOpenBtn'), 'aria=', await page.$eval('#settingsOpenBtn', (e) => JSON.stringify(e.getAttribute('aria-label'))));
    console.log('3.1 settings menu button:', await vis(page, '[data-x="settings"]'), ' Edit spacecraft link:', await vis(page, '[data-assume]'));
    // 2.3 / 1.2 Drive
    await clickJs(page, 'button[data-go="4"]'); await page.waitForTimeout(2500);
    await page.evaluate(() => document.querySelector('[data-plan]')?.scrollIntoView());
    console.log('2.3 plan button:', await vis(page, '[data-plan]'), 'disabled=', await page.$eval('[data-plan]', (e) => e.disabled));
    console.log('2.3 status:', await vis(page, '[data-status]'), '|', await txt(page, '[data-status]'));
    console.log('2.3 goal text:', await txt(page, '[data-goal]'));
    await page.evaluate(() => { const v = [...document.querySelectorAll('[data-veh]')].find((b) => /viper/i.test(b.textContent)); v?.click(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => { const s = document.querySelector('[data-qd]'); s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); const a = document.querySelector('[data-qa]'); a.value = '0'; a.dispatchEvent(new Event('change', { bubbles: true })); });
    await clickJs(page, '[data-qset]');
    await page.waitForFunction(() => /Arrives|Does not get there|Too long|No route/.test(document.querySelector('[data-result]')?.innerText || ''), null, { timeout: 90000 }).catch(() => {});
    const res = await txt(page, '[data-result]');
    console.log('1.2 result:', res.slice(0, 200));
    console.log('1.2 start line:', await page.evaluate(() => [...document.querySelectorAll('[data-result] .f-note')].map((e) => e.innerText.replace(/\s+/g, ' ')).find((t) => /safe start|departure/i.test(t)) || '(none)'));
    // 3.2 / 1.3 Lumi
    await clickJs(page, '[data-x="lumi"]'); await page.waitForTimeout(800);
    for (const q of ['how do lunar nights work?', 'best date at the ridge in 2027']) {
      await page.evaluate((q) => { const i = document.querySelector('.l-form input'); i.value = q; i.form.requestSubmit(); }, q);
      await page.waitForTimeout(2500);
      const last = await page.evaluate(() => { const m = [...document.querySelectorAll('.l-msg, [class*="l-m"]')].filter((e) => !e.children.length || e.innerText.length > 20); return (m[m.length - 1]?.innerText || '').replace(/\s+/g, ' ').slice(0, 260); });
      console.log(`3.2/1.3 Lumi "${q}":`, last);
    }
    console.log('page errors:', errs.slice(0, 2));
    await ctx.close();
    // 2.4 welcome
    const c2 = await b.newContext({ viewport: { width: w, height: h } });
    const p2 = await c2.newPage();
    await p2.goto(BASE + 'index.html#pro&id=ridge', { waitUntil: 'load', timeout: 90000 }); await p2.waitForTimeout(4500);
    const shown1 = !!(await p2.$('.xp-welcome'));
    await clickJs(p2, '.wl-skip2'); await p2.waitForTimeout(600);
    await p2.goto(BASE + 'planner.html#from=pro', { waitUntil: 'load', timeout: 90000 }); await p2.waitForTimeout(4500);
    const back = await p2.evaluate(() => { const e = [...document.querySelectorAll('a,button')].find((x) => /Back to Professional/i.test(x.textContent)); if (!e) return 'missing'; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? 'visible' : 'hidden'; });
    await p2.evaluate(() => [...document.querySelectorAll('a,button')].find((x) => /Back to Professional/i.test(x.textContent))?.click());
    await p2.waitForTimeout(4500);
    console.log(`2.4 welcome first=${shown1} backLink=${back} welcomeAgain=${!!(await p2.$('.xp-welcome'))}`);
    await c2.close();
  }
  await b.close();
})();
