// Browser smoke test of the core journeys, run in CI against the production build.
//
//   npm run build && npx vite preview --port 4174 &
//   node test/smoke-e2e.cjs http://localhost:4174/
//
// Needs Playwright with Chromium (CI installs it; see .github/workflows/deploy.yml).
// Each check is independent and reports PASS/FAIL; exit code 1 if any fail.
// The older, much longer test/browser-e2e.cjs drives the Terrain 3D page (planner.html).
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');

const BASE = (process.argv[2] || 'http://localhost:4174/').replace(/\/?$/, '/');
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const results = [];
const quiet = () => { try { localStorage.setItem('lsp.proWelcome2', '1'); localStorage.setItem('lsp.controlsSeen', '1'); localStorage.setItem('lsp.introSeen', '1'); } catch {} };
const assert = (c, m) => { if (!c) throw new Error(m); };

async function check(name, fn) {
  const t0 = Date.now();
  try { const d = await fn(); results.push(['PASS', name, d || '', Date.now() - t0]); }
  catch (e) { results.push(['FAIL', name, String(e.message || e).slice(0, 400), Date.now() - t0]); }
}
async function open(browser, hash, { viewport = { width: 1366, height: 820 }, block = null } = {}) {
  const ctx = await browser.newContext({ viewport, acceptDownloads: true });
  await ctx.addInitScript(quiet);
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (block) await page.route(block, (r) => r.abort());
  await page.goto(BASE + hash, { waitUntil: 'load', timeout: 90000 });
  return { ctx, page, errors };
}
const goStep = (page, i) => page.$eval(`[data-go="${i}"]`, (b) => b.click());
const sub = (page, k) => page.$eval(`[data-sub="${k}"]`, (e) => e.textContent);

(async () => {
  const browser = await chromium.launch({ args: GL });

  // Both pages (index.html and planner.html), desktop and phone: no console errors,
  // no uncaught exceptions and no failed requests for our own files (JS, CSS, fonts,
  // data). Third-party failures (none are expected: everything is self-hosted) and
  // aborted requests are reported but do not fail the check.
  for (const [label, hash, vp] of [
    ['Landing + Pro, desktop', '#pro&id=ridge', { width: 1366, height: 820 }],
    ['Landing + Pro, phone', '#pro&id=ridge', { width: 390, height: 844 }],
    ['Terrain 3D, desktop', 'planner.html#from=pro&id=ridge', { width: 1366, height: 820 }],
    ['Terrain 3D, phone', 'planner.html#from=pro&id=ridge', { width: 390, height: 844 }],
  ]) {
    await check(`Entry point loads cleanly: ${label}`, async () => {
      const ctx = await browser.newContext({ viewport: vp });
      await ctx.addInitScript(quiet);
      const page = await ctx.newPage();
      const origin = new URL(BASE).origin;
      const problems = [];
      page.on('pageerror', (e) => problems.push(`exception: ${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error' && !/WebGL|GPU stall|GL_|swiftshader/i.test(m.text())) problems.push(`console: ${m.text().slice(0, 160)}`); });
      page.on('response', (r) => { if (r.url().startsWith(origin) && r.status() >= 400) problems.push(`HTTP ${r.status()} ${r.url().slice(origin.length)}`); });
      page.on('requestfailed', (r) => { if (r.url().startsWith(origin) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) problems.push(`failed ${r.url().slice(origin.length)}: ${r.failure()?.errorText}`); });
      const loaded = [];
      page.on('requestfinished', (r) => { if (/\.(js|css|woff2?|json|bin|i16z)(\?|$)/.test(r.url())) loaded.push(r.url().split('.').pop().split('?')[0]); });
      await page.goto(BASE + hash, { waitUntil: 'load', timeout: 90000 });
      await page.waitForTimeout(hash.startsWith('planner') ? 9000 : 6000);
      const kinds = [...new Set(loaded)].sort().join(',');
      assert(/js/.test(kinds) && /css/.test(kinds) && /woff/.test(kinds) && /json/.test(kinds), `critical assets missing: ${kinds}`);
      assert(!problems.length, problems.slice(0, 6).join(' | '));
      await ctx.close();
      return `loaded ${kinds}`;
    });
  }

  await check('Beginner mode loads its first chapter', async () => {
    const { ctx, page, errors } = await open(browser, '#beginner');
    await page.waitForSelector('.w-say, .w-scene', { timeout: 60000 });
    const t = await page.$eval('.w-say, .w-scene', (e) => e.innerText.slice(0, 80));
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return t.replace(/\s+/g, ' ');
  });

  await check('Beginner with a saved spot of your own: full terrain loads first (not the 5 km fallback)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('lsp.walk', JSON.stringify({ step: 2, visited: 2, startMs: Date.UTC(2026, 10, 16, 22), site: { id: 'custom-x', name: 'Your spot', short: 'Your spot', lat: -89.3, lon: -140, group: 'custom' } })); } catch {} });
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    const got = [];
    page.on('requestfinished', (r) => { if (/sp_fine\.bin|global_dem\.bin/.test(r.url())) got.push(r.url().split('/').pop()); });
    await page.goto(BASE + '#beginner', { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('.w-say', { timeout: 60000 });
    await page.waitForTimeout(1500);
    assert(got.includes('sp_fine.bin'), `terrain requests: ${got.join(', ') || 'none'}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `loaded ${got.join(', ')} before the chapter`;
  });

  await check('Landing page does not download the terrain grids', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 } });
    const page = await ctx.newPage();
    const got = [];
    page.on('requestfinished', (r) => { if (/\.bin$/.test(r.url())) got.push(r.url().split('/').pop()); });
    await page.goto(BASE, { waitUntil: 'load', timeout: 90000 });
    await page.waitForTimeout(4000);
    assert(!got.length, `downloaded ${got.join(', ')}`);
    await ctx.close();
    return 'no .bin files';
  });

  await check('Terrain 3D and back: site, date, step, settings and compare list are kept', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=a3-mp&t=2027-03-01T00:00Z');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    await goStep(page, 1);
    await page.$eval('[data-dt]', (i) => { i.value = '2027-06-15T12:00'; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(() => /15 Jun 2027/.test(document.querySelector('[data-sub="date"]')?.textContent || ''), null, { timeout: 30000 });
    await page.$eval('#settingsOpenBtn', (b) => b.click());
    await page.$eval('#settingsForm', (f) => { f.loadW.value = '250'; f.requestSubmit(); });
    await page.waitForTimeout(800);
    await goStep(page, 2);
    await page.getByRole('button', { name: /Add this plan to compare/ }).first().click();
    await page.waitForTimeout(600);
    const before = { site: await sub(page, 'site'), date: await sub(page, 'date'), compare: await page.$eval('#modeCompareBtn', (b) => b.textContent.replace(/\D+/g, '')) };
    await goStep(page, 2);
    // "See it up close" -> Terrain 3D, then its "Back to Professional" link.
    await Promise.all([page.waitForURL(/planner\.html/, { timeout: 60000 }), page.$eval('[data-terrain]', (b) => b.click())]);
    await page.waitForSelector('a.mode-link', { timeout: 60000 });
    // Terrain 3D uses the Professional plan's spacecraft settings.
    await page.$eval('#settingsBtn', (b) => b.click());
    const t3dLoad = await page.$eval('#settingsForm', (f) => f.loadW.value);
    await page.keyboard.press('Escape');
    assert(t3dLoad === '250', `Terrain 3D load ${t3dLoad}`);
    await Promise.all([page.waitForURL(/#pro/, { timeout: 60000 }), page.$eval('a.mode-link', (a) => a.click())]);
    await page.waitForFunction(() => /15 Jun 2027/.test(document.querySelector('[data-sub="date"]')?.textContent || ''), null, { timeout: 60000 });
    const after = { site: await sub(page, 'site'), date: await sub(page, 'date'), compare: await page.$eval('#modeCompareBtn', (b) => b.textContent.replace(/\D+/g, '')) };
    const step = await page.$eval('[data-go][aria-current="step"]', (b) => b.dataset.go);
    await page.$eval('#settingsOpenBtn', (b) => b.click());
    const load = await page.$eval('#settingsForm', (f) => f.loadW.value);
    assert(after.site === before.site, `site ${before.site} -> ${after.site}`);
    assert(after.date === before.date, `date ${before.date} -> ${after.date}`);
    assert(after.compare === before.compare && before.compare === '1', `compare ${before.compare} -> ${after.compare}`);
    assert(step === '2', `step ${step}`);
    assert(load === '250', `load ${load}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `${after.site} · ${after.date} · step ${Number(step) + 1} · compare ${after.compare} · load ${load} W`;
  });

  await check('Pro mode: site, date, Check verdict, power and radio settings, compare, flight, exports', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=ridge&t=2027-03-01T00:00Z');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    const out = { site: await sub(page, 'site'), verdict: await sub(page, 'check') };
    // The Help menu says which build this is, so a stale tab can be told from a fresh one.
    await page.$eval('[data-x="help"]', (b) => b.click());
    await page.waitForSelector('.m-head', { state: 'attached' });
    const stamp = await page.$$eval('.m-head', (els) => els.map((e) => e.textContent).find((t) => /^Version /.test(t)) || '');
    assert(/^Version \d+\.\d+\.\d+/.test(stamp), `build stamp in Help menu: "${stamp}"`);
    assert(await page.evaluate(() => /^\d+\.\d+\.\d+$/.test(window.LSP_BUILD?.version || '')), 'window.LSP_BUILD is set');
    await page.keyboard.press('Escape');
    // Change the date in the Date step.
    await goStep(page, 1);
    await page.$eval('[data-dt]', (i) => { i.value = '2027-06-15T12:00'; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForFunction(() => /15 Jun 2027/.test(document.querySelector('[data-sub="date"]')?.textContent || ''), null, { timeout: 30000 });
    // Power and radio assumptions through the settings dialog.
    await page.$eval('#settingsOpenBtn', (b) => b.click());
    await page.$eval('#settingsForm', (f) => { f.loadW.value = '300'; f.dataRateKbps.value = '1000'; f.minClearanceDeg.value = '0'; f.requestSubmit(); });
    await page.waitForTimeout(1500);
    // Check step after the change.
    await goStep(page, 2);
    await page.waitForSelector('.f-step[data-step="2"] .f-overall', { timeout: 30000 });
    out.after = await page.$eval('.f-step[data-step="2"] .f-overall', (e) => e.textContent.trim().split('\n')[0]);
    // Add the plan to compare.
    const addBtn = page.getByRole('button', { name: /Add this plan to compare/ });
    await addBtn.first().click();
    await page.waitForTimeout(800);
    out.compare = await page.$eval('#modeCompareBtn', (b) => b.textContent.replace(/\s+/g, ' ').trim());
    assert(/1/.test(out.compare), `compare count: ${out.compare}`);
    // Flight tab: the burn table.
    await page.$eval('[data-x="flight"]', (b) => b.click());
    await page.waitForTimeout(2500);
    await page.$eval('[data-tab="burns"]', (b) => b.click());
    const burns = await page.$$eval('.fl-table tr', (r) => r.length);
    assert(burns >= 6, `burn rows ${burns}`);
    // Dragging the timeline moves the flight (it used to jump back to the start).
    await page.locator('[data-f="scrub"]').fill('500');
    await page.waitForTimeout(600);
    const scrubbed = { value: await page.$eval('[data-f="scrub"]', (i) => i.value), caption: await page.$eval('.fl-caption', (e) => e.innerText) };
    assert(scrubbed.value === '500' && !/Day 0\.00/.test(scrubbed.caption), `scrub: ${JSON.stringify(scrubbed)}`);
    await page.$eval('#tabGlobeBtn, [data-x="globe"]', (b) => b.click()).catch(() => {});
    // Report: JSON and CSV downloads carry provenance and assumptions.
    await goStep(page, 5);
    await page.waitForTimeout(1500);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lsp-'));
    const save = async (sel) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.$eval(sel, (b) => b.click())]); const p = path.join(dir, d.suggestedFilename()); await d.saveAs(p); return fs.readFileSync(p, 'utf8'); };
    const json = JSON.parse(await save('[data-r="json"]'));
    assert(json.reportVersion === 2 && json.build && json.build.version, 'build info');
    assert(json.site.terrainQuality && json.site.terrainQuality.tier, 'terrain quality');
    assert(json.spacecraft.power.loadW === 300, `load from settings: ${json.spacecraft.power.loadW}`);
    assert(json.spacecraft.comms.minClearanceDeg === 0, `0° clearance kept: ${json.spacecraft.comms.minClearanceDeg}`);
    assert(json.assumptions && json.assumptions.communications.notModelled.length > 3, 'radio assumptions');
    assert(json.flight.modelInfo && /preliminary/.test(json.flight.modelInfo.status), 'flight model status');
    // Second audit: uncertainty kinds kept apart; the verdict is a labelled screening.
    assert(json.uncertainty && json.uncertainty.terrain && json.uncertainty.model && json.uncertainty.input && json.uncertainty.referenceComparisons, 'uncertainty kinds');
    assert(/landing approval/.test(json.verdictAtTouchdown.rules) && json.verdictAtTouchdown.meaning, 'verdict is a screening');
    assert(/exact window length/.test(json.method.energySum), 'integration method stated');
    assert(Array.isArray(json.datasets) && json.datasets.some((d) => d.files.some((f) => /^[0-9a-f]{64}$/.test(f.sha256))), 'dataset checksums');
    assert(json.ephemerisCheck.status === 'checked', 'epoch label');
    const csv = await save('[data-r="csv"]');
    assert(/^# Lunar Site Planner time series/.test(csv) && /# Generated .* by Lunar Site Planner/.test(csv) && /manifest\.json/.test(csv), 'CSV header provenance');
    assert(csv.split('\n').filter((l) => /^\d{4}-/.test(l)).length > 100, 'CSV rows');
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return JSON.stringify(out);
  });

  await check('Drive (step 5): plan a route from the ridge, replay it, reopen it from a link, open it in Terrain 3D', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=ridge&t=2027-03-07T18:00Z');
    await page.waitForSelector('[data-go="4"]', { state: 'attached' });
    await goStep(page, 4);
    await page.waitForFunction(() => !document.getElementById('driveViewport')?.classList.contains('hidden'), null, { timeout: 30000 });
    // The vehicle's reach is stated before anything is planned, and quick distances beyond it are disabled.
    const reach = await page.$eval('[data-reach]', (e) => e.innerText);
    assert(/up to 15 km/.test(reach), `reach ${reach}`);
    assert(await page.$eval('[data-qd] option[value="20"]', (o) => o.disabled), 'a 20 km quick distance is disabled for a 15 km vehicle');
    // Before any destination is set the button looks inactive, but pressing it says what to do.
    assert(await page.$eval('[data-plan]', (b) => b.getAttribute('aria-disabled') === 'true'), 'Plan the drive is aria-disabled with no destination');
    assert(/Click the map or press Set/.test(await page.$eval('[data-status]', (e) => e.textContent)), 'the status line already says what to do');
    await page.$eval('[data-status]', (e) => { e.textContent = ''; });
    await page.$eval('[data-plan]', (b) => b.click());
    const pressed = await page.$eval('[data-status]', (e) => e.textContent);
    assert(/Set a destination first/.test(pressed), `pressing Plan the drive with no destination: "${pressed}"`);
    assert(!(await page.$('[data-result] .f-v')), 'nothing was planned');
    await page.$eval('[data-veh="ltvCrew"]', (b) => b.click());
    await page.selectOption('[data-qd]', '1');
    await page.selectOption('[data-qa]', '270');
    await page.$eval('[data-qset]', (b) => b.click());
    await page.waitForFunction(() => document.querySelector('[data-result] .f-v'), null, { timeout: 120000 });
    const verdict = await page.$eval('[data-result] .f-v', (e) => e.innerText.replace(/\s+/g, ' '));
    assert(/Arrives|Does not get there|Too long in the dark/.test(verdict), `verdict ${verdict}`);
    const charts = await page.$$eval('[data-result] figure.rc', (f) => f.length);
    assert(charts === 2, `charts ${charts}`);
    // The 30-day departure search and the 40-day drive limit are explained next to each other.
    assert(/Why 30 and 40 days\?/.test(await page.$eval('[data-result] .dv-windows', (e) => e.textContent)), 'drive windows are explained');
    // How sure: the wobble test finishes with a level and says what it did.
    await page.waitForFunction(() => document.querySelector('[data-sure] .dv-lvl'), null, { timeout: 120000 });
    const sure = await page.$eval('[data-sure]', (e) => e.innerText.replace(/\s+/g, ' '));
    assert(/(High|Medium|Low) confidence/.test(sure) && /re-plans/.test(sure) && /not a path to drive/.test(sure), `sure ${sure}`);
    // Replay moves the rover and the clock.
    await page.$eval('[data-d="scrub"]', (i) => { i.value = '700'; i.dispatchEvent(new Event('input', { bubbles: true })); });
    const cap = await page.$eval('.dv-cap', (e) => e.innerText);
    assert(/Day \d+ .* km of /.test(cap), `caption ${cap}`);
    // The share link carries the drive; Terrain 3D replans it.
    assert(!errors.length, errors.join(' | '));
    // A shared link with drive=… opens step 5 and plans the same drive again.
    const p2 = await ctx.newPage();
    await p2.goto(BASE + '#pro&id=ridge&t=2027-03-07T18:00Z&drive=-89.44,-137.9,ltvCrew,0', { waitUntil: 'load' });
    await p2.waitForFunction(() => document.querySelector('[data-result] .f-v'), null, { timeout: 120000 });
    const shared = await p2.$eval('[data-veh].is-on', (b) => b.dataset.veh);
    assert(shared === 'ltvCrew', `shared link vehicle ${shared}`);
    await p2.close();
    const p3 = await ctx.newPage();
    const e3 = []; p3.on('pageerror', (e) => e3.push(e.message));
    await p3.goto(BASE.replace(/\/?$/, '/') + 'planner.html#from=pro&site=-89.45000,-137.31000&t=2027-03-07T18:00Z&drive=-89.44,-137.9,ltvCrew,0', { waitUntil: 'load' });
    await p3.waitForFunction(() => document.querySelector('.dr-box') && !document.querySelector('.dr-box').hidden, null, { timeout: 120000 });
    const sum = await p3.$eval('.dr-box', (e) => e.innerText.replace(/\s+/g, ' '));
    assert(/km, steepest/.test(sum) && !e3.length, `${sum} ${e3.join(' | ')}`);
    await ctx.close();
    return `${verdict.slice(0, 60)}… · Terrain 3D: ${sum.slice(0, 50)}…`;
  });

  await check('QA 2026-12-11: finder, Check, labels, calendar legend, Lumi', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=ridge&t=2026-11-16T22:00Z');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    // Date step: every calendar colour has a legend entry, and the finder label states the 2 degree rule.
    await goStep(page, 1);
    const legend = await page.$eval('.xp-cal .c-legend', (e) => e.textContent);
    for (const w of ['Best', 'Short or low Earth', 'Power only', 'No sunlight']) assert(legend.includes(w), `legend lacks "${w}": ${legend}`);
    const classes = await page.$$eval('.xp-cal .c-day', (els) => [...new Set(els.map((e) => e.className.split(' ')[1]))]);
    assert(classes.every((c) => ['green', 'amber', 'power', 'red'].includes(c)), `calendar classes ${classes}`);
    assert(classes.includes('power') && classes.includes('green'), `calendar shows both power-only and best days: ${classes}`);
    assert(/Earth ≥ 2°/.test(await page.$eval('.f-find label', (e) => e.textContent)), 'the finder label says Earth ≥ 2°');
    // "Find the next good date" must not return a day the Check step rejects for Earth clearance.
    await page.$eval('[data-find]', (b) => b.click());
    await page.waitForFunction(() => /Found:|already works/.test(document.querySelector('[data-find-out]')?.textContent || ''), null, { timeout: 60000 });
    await goStep(page, 2);
    await page.waitForFunction(() => document.querySelector('[data-verdict] .f-overall'), null, { timeout: 60000 });
    const verdict = await page.$eval('[data-verdict] .f-overall', (e) => e.innerText.replace(/\s+/g, ' '));
    const assess = await page.$eval('#assessmentRoot', (e) => e.innerText);
    assert(!/Earth only [\d.]+° above terrain/.test(assess), `Check rejects the finder's date for low Earth: ${verdict}`);
    assert(/^GO/.test(verdict), `verdict at the finder's date: ${verdict}`);
    // The status label says "Now" only for the present: this date is in the past or future, so it must show the date.
    const labels = await page.$$eval('#assessmentRoot *', (els) => els.filter((e) => !e.children.length).map((e) => e.textContent.trim()).filter((t) => /· (GO|NO GO)/.test(t)));
    assert(labels.length && labels.every((t) => /^At \d+ \w+ \d\d:\d\d UTC · /.test(t)), `status labels ${JSON.stringify(labels)}`);
    // Ask Lumi: a general question, and the best-date wording.
    await page.$eval('[data-x="lumi"]', (b) => b.click());
    const ask = async (q) => {
      const n = await page.$$eval('.l-msg.lumi', (m) => m.length);
      await page.$eval('.l-form input', (i, q) => { i.value = q; i.form.requestSubmit(); }, q);
      await page.waitForFunction((n) => document.querySelectorAll('.l-msg.lumi').length > n, n, { timeout: 30000 });
      return page.$$eval('.l-msg.lumi .l-bub', (m) => m[m.length - 1].textContent);
    };
    const nights = await ask('how do lunar nights work?');
    assert(/29\.5 Earth days/.test(nights), `Lumi on lunar nights: ${nights.slice(0, 120)}`);
    const best = await ask('best date at the ridge in 2027');
    assert(/in a row/.test(best) && /Check step then looks at the next/.test(best), `Lumi best date: ${best.slice(0, 200)}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `${verdict.slice(0, 24)} · legend ${classes.join('/')}`;
  });

  await check('QA 2026-12-12 at 768x493: start guide is part of step 1, mode toggle state, Spacecraft label, legend reachable', async () => {
    // The tester's window. No `quiet` here: a new visitor sees the start guide inside step 1, never a pop-up over the app.
    const ctx = await browser.newContext({ viewport: { width: 768, height: 493 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('lsp.controlsSeen', '1'); localStorage.setItem('lsp.introSeen', '1'); } catch {} });
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + '#pro&id=ridge', { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('.xp-guide', { state: 'visible', timeout: 30000 });
    await page.waitForFunction(() => /GO/.test(document.querySelector('.xp-guide [data-s="state"]').textContent), null, { timeout: 30000 });
    assert(!(await page.$('[aria-modal="true"]:visible')), 'something covers the app on arrival');
    // Closing it is remembered, and Help brings it back.
    await page.click('.xp-guide [data-s="close"]');
    assert(!(await page.isVisible('.xp-guide')), 'guide still open after closing');
    // Plan | Compare is a toggle: the one you are in is marked as pressed.
    const pressed = () => page.$$eval('nav[aria-label="Workspace modes"] > button', (bs) => bs.map((b) => b.getAttribute('aria-pressed')).join(','));
    assert(await pressed() === 'true,false', `toggle at start: ${await pressed()}`);
    await page.$eval('#modeCompareBtn', (b) => b.click());
    await page.waitForTimeout(600);
    assert(await pressed() === 'false,true', `toggle on Compare: ${await pressed()}`);
    await page.keyboard.press('Escape');
    await page.$eval('#modeExplorerBtn', (b) => b.click());
    await page.waitForTimeout(800);
    assert(await pressed() === 'true,false', `toggle back: ${await pressed()}`);
    assert(!(await page.isVisible('.xp-guide')), 'guide came back after Compare -> Plan');
    // The Spacecraft chip is visible and says so in words at this width.
    const chip = await page.$eval('[data-x="spacecraft"]', (b) => ({ txt: b.innerText.trim(), w: b.getBoundingClientRect().width }));
    assert(chip.w > 0 && chip.txt === 'Spacecraft', `spacecraft chip ${JSON.stringify(chip)}`);
    // Terrain 3D -> Back to Professional: the guide stays closed.
    await page.goto(BASE + 'planner.html#from=pro&id=ridge', { waitUntil: 'load', timeout: 90000 });
    assert(await page.$eval('#settingsBtn', (b) => b.getBoundingClientRect().width > 0), 'Terrain 3D Spacecraft button visible at 768');
    await Promise.all([page.waitForURL(/#pro/, { timeout: 60000 }), page.$eval('a.mode-link', (a) => a.click())]);
    await page.waitForFunction(() => document.querySelector('[data-sub="site"]'), null, { timeout: 60000 });
    await page.waitForTimeout(1500);
    assert(!(await page.isVisible('.xp-guide')), 'guide came back after Terrain 3D -> Back to Professional');
    await page.click('[data-x="help"]');
    await page.click('.xp-menu.is-open button:has-text("Show the start guide")');
    assert(await page.isVisible('.xp-guide'), 'Help did not bring the guide back');
    await page.click('.xp-guide [data-s="close"]');
    // Date step: the calendar legend can be scrolled into view, and Next stays on screen.
    // Below 1024px the steps sit behind the "Steps" tab at the bottom.
    await page.$eval('[data-mob="site"]', (b) => b.click());
    await goStep(page, 1);
    await page.waitForSelector('.xp-cal .c-legend', { state: 'attached' });
    await page.$eval('.xp-cal .c-legend', (e) => e.scrollIntoView({ block: 'center' }));
    const lg = await page.$eval('.xp-cal .c-legend', (e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
    assert(lg.bottom > lg.top && lg.top >= 0 && lg.bottom <= 493, `legend not reachable: ${JSON.stringify(lg)}`);
    const nav = await page.$eval('#paneSite .f-nav', (e) => { const r = e.getBoundingClientRect(); return r.bottom <= 493 + 1 && r.height > 0; });
    assert(nav, 'Back/Next not visible with the legend in view');
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return 'guide in place and closable, toggle ok, Spacecraft labelled, legend reachable';
  });

  await check('Layout: one name per place, every control labelled and at least 24 px, one row of header, phones start on the steps', async () => {
    const out = [];
    for (const [w, h, phone] of [[1366, 768, false], [1024, 760, false], [820, 1100, true], [390, 664, true], [360, 640, true]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
      const page = await ctx.newPage();
      page.setDefaultTimeout(60000);
      await page.goto(BASE + '#pro&id=ridge', { waitUntil: 'load', timeout: 90000 });
      await page.waitForFunction(() => /GO/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
      const controls = () => page.evaluate(() => [...document.querySelectorAll('button, select, input:not([type=hidden]), [role=tab]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && !e.closest('.xp-marks') && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); }).map((e) => { const r = e.getBoundingClientRect(); return { name: (e.innerText || e.getAttribute('aria-label') || e.title || e.placeholder || e.type).trim().split('\n')[0], w: r.width, h: r.height }; }));
      const seen = [await controls()];
      const head = await page.$eval('body > header', (e) => e.getBoundingClientRect().height);
      assert(head <= 66, `${w}px: header is ${Math.round(head)} px tall`);
      if (phone) {
        assert(await page.isVisible('.xp-guide') && await page.isVisible('#paneSite .f-next'), `${w}px: no next step on arrival`);
        await page.click('[data-mob="view"]');
        await page.waitForTimeout(600);
        seen.push(await controls());
        // Opening the flight from step 2 must show it, not leave it on a hidden tab.
        await page.click('[data-mob="site"]');
        await goStep(page, 1);
        await page.click('[data-flight]');
        await page.waitForTimeout(500);
        assert(await page.isVisible('#flightViewport'), `${w}px: the flight opened out of sight`);
      }
      for (const list of seen) {
        const small = list.filter((c) => Math.min(c.w, c.h) < 23.5);
        assert(!small.length, `${w}px: too small: ${small.map((c) => c.name).join(', ')}`);
        const names = list.map((c) => c.name).filter((n) => n.length > 2);
        const twice = names.filter((n, i) => names.indexOf(n) !== i);
        assert(!twice.length, `${w}px: two controls called ${twice.join(', ')}`);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}px: sideways scroll`);
      out.push(`${w}: ${seen[0].length}`);
      await ctx.close();
    }
    return `controls on arrival ${out.join(', ')}`;
  });

  await check('Fewer things at once: site groups, a way out of NO GO, folded numbers, no pop-up in Terrain 3D, scrubber lines up', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=ridge&t=2026-11-16T22:00Z');
    await page.waitForFunction(() => /NO GO/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    // Site: only the group you are in is open; a search opens the groups with a match; a group stays as you left it.
    const openGroups = () => page.$$eval('.site-group', (g) => g.filter((d) => d.open).map((d) => d.dataset.group).join(','));
    assert(await openGroups() === 'computed', `open on arrival: ${await openGroups()}`);
    await page.fill('#siteFilterInput', 'apollo');
    assert(await openGroups() === 'apollo', `open for "apollo": ${await openGroups()}`);
    await page.fill('#siteFilterInput', 'zzz');
    assert(/No site by that name/.test(await page.$eval('#siteListContainer', (e) => e.innerText)), 'no message for an empty search');
    await page.fill('#siteFilterInput', '');
    await page.click('.site-group[data-group="artemis"] > summary');
    await page.click('[data-pick-site="a3-n2"]');
    await page.waitForFunction(() => /Nobile/.test(document.querySelector('[data-sub="site"]').textContent));
    assert(/artemis/.test(await openGroups()), `the group closed after picking from it: ${await openGroups()}`);
    await page.click('.site-group[data-group="computed"] > summary').catch(() => {});
    await page.$eval('[data-pick-site="ridge"]', (b) => b.click());
    // Check: NO GO offers a way out, it works, says what it changed, and can be undone.
    await goStep(page, 2);
    await page.waitForSelector('[data-fix-date]');
    assert(!(await page.isVisible('#assessmentRoot')), 'the full numbers are open on arrival');
    await page.click('[data-fix-date]');
    await page.waitForFunction(() => /^GO/.test(document.querySelector('.f-overall')?.innerText || ''), null, { timeout: 30000 });
    const said = await page.$eval('.f-fix', (e) => e.innerText);
    assert(/Moved the landing from 16 Nov 2026 to 19 Nov 2026|Moved the landing from 16 Nov 2026 to 18 Nov 2026/.test(said), said);
    await page.click('[data-fix-undo]');
    await page.waitForFunction(() => /^NO GO/.test(document.querySelector('.f-overall')?.innerText || ''), null, { timeout: 30000 });
    assert(/16 Nov 2026/.test(await sub(page, 'date')), 'undo did not bring the date back');
    await page.click('[data-fix-site]');
    await page.waitForFunction(() => !/Connecting/.test(document.querySelector('[data-sub="site"]').textContent), null, { timeout: 30000 });
    await page.click('[data-fix-undo]');
    await page.waitForFunction(() => /Connecting/.test(document.querySelector('[data-sub="site"]').textContent), null, { timeout: 30000 });
    // The charts draw when the numbers are opened.
    await page.click('[data-full] > summary');
    await page.waitForTimeout(500);
    const inked = await page.$$eval('#assessmentRoot canvas', (cs) => cs.map((c) => { const d = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data; return d ? d.some((v) => v > 0) : false; }));
    assert(inked.every(Boolean), `empty charts: ${inked}`);
    // Clicking the first and last pixel of the bars gives the ends of the window.
    const box = await page.$eval('#timelineCanvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await page.mouse.click(box.x + 66, box.y + box.h / 2);
    const t0 = await page.$eval('#timelineCanvas', (c) => Number(c.getAttribute('aria-valuenow')));
    await page.mouse.click(box.x + box.w - 10, box.y + box.h / 2);
    const t1 = await page.$eval('#timelineCanvas', (c) => Number(c.getAttribute('aria-valuenow')));
    assert(t0 <= 1 && t1 >= 99, `scrubber ends ${t0} and ${t1}`);
    // Terrain 3D opened by a Professional link, with nothing saved: no window over it.
    await page.evaluate(() => { sessionStorage.clear(); });
    const p2 = await ctx.newPage();
    await p2.goto(BASE + 'planner.html#from=pro&id=ridge', { waitUntil: 'load', timeout: 90000 });
    await p2.waitForTimeout(3000);
    assert(!(await p2.$('dialog.welcome[open]')), 'the welcome window covers Terrain 3D');
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return said.replace(/\s+/g, ' ').slice(0, 90);
  });

  await check('Terrain 3D is one job: no duplicates, a moved site comes back, and the 5 km search is in What if', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=a3-ma&t=2027-03-01T00:00Z');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    // The search finds spots, says how many it checked, moves there, and Undo returns.
    await goStep(page, 3);
    await page.click('[data-near]');
    await page.waitForFunction(() => /Checked \d+ points/.test(document.querySelector('[data-near-out]')?.textContent || ''), null, { timeout: 120000 });
    const near = await page.$eval('[data-near-out]', (e) => e.innerText.replace(/\s+/g, ' '));
    const here = Number(near.match(/(\d+)% here/)?.[1]), found = [...near.matchAll(/(\d+)% [\d.]+ (?:km|m) \S+, (\d+)° slope/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert(found.length && found.every(([p, slope]) => p >= here + 1 && slope <= 10), near);
    await page.click('[data-near-go="0"]');
    await page.waitForFunction(() => / km | m /.test(document.querySelector('[data-sub="site"]').textContent), null, { timeout: 30000 });
    await page.click('.xp-plan [data-undo]');
    await page.waitForFunction(() => document.querySelector('[data-sub="site"]').textContent === 'Malapert Massif', null, { timeout: 30000 });
    // Terrain 3D from the Report step: nothing Professional already has.
    await goStep(page, 5);
    await Promise.all([page.waitForURL(/planner\.html/, { timeout: 60000 }), page.$eval('[data-terrain]', (b) => b.click())]);
    await page.waitForFunction(() => window.lunarApp && document.querySelector('#vPower .big'), null, { timeout: 60000 });
    const extra = await page.$$eval('#siteList, #compareDrawer, #polarMap, dialog.welcome, #videoBtn, #tourBtn, #learnBtn, #addThis, #skyplot', (e) => e.map((x) => x.id));
    assert(!extra.length, `still there: ${extra}`);
    // Move the site there, reload, go back: Professional has the new spot, the same step and date.
    await page.evaluate(() => { location.hash = 'site=-86.05000,1.00000&t=2027-03-01T00:00Z&w=30&from=pro'; });
    await page.waitForFunction(() => Math.abs(window.lunarApp.site.lat + 86.05) < 1e-6);
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => window.lunarApp?.site && Math.abs(window.lunarApp.site.lat + 86.05) < 1e-6 && document.querySelector('#vPower .big'), null, { timeout: 60000 });
    await Promise.all([page.waitForURL(/#pro/, { timeout: 60000 }), page.$eval('a.mode-link', (a) => a.click())]);
    await page.waitForFunction(() => /Custom point/.test(document.querySelector('[data-sub="site"]')?.textContent || ''), null, { timeout: 60000 });
    assert(/1 Mar 2027/.test(await sub(page, 'date')), `date ${await sub(page, 'date')}`);
    assert(await page.$eval('[data-go][aria-current="step"]', (b) => b.dataset.go) === '5', 'the Report step was not restored');
    // A shared Terrain 3D link, no saved plan: Back opens the same place and date.
    await page.evaluate(() => sessionStorage.clear());
    const p2 = await ctx.newPage();
    await p2.goto(BASE + 'planner.html#id=im2&t=2027-05-02T00:00Z', { waitUntil: 'load', timeout: 90000 });
    await p2.waitForFunction(() => document.querySelector('#vPower .big'), null, { timeout: 60000 });
    await Promise.all([p2.waitForURL(/#pro/, { timeout: 60000 }), p2.$eval('a.mode-link', (a) => a.click())]);
    await p2.waitForFunction(() => /IM-2/.test(document.querySelector('[data-sub="site"]')?.textContent || '') && /2 May 2027/.test(document.querySelector('[data-sub="date"]')?.textContent || ''), null, { timeout: 60000 });
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return near.slice(0, 150);
  });

  await check('Lunar Science Labs: opens directly with unlocked controls, runs Solar challenge, no phone overflow', async () => {
    const { ctx, page, errors } = await open(browser, '');
    await page.goto(BASE.replace(/\/?$/, '/') + 'labs.html#lab=solar', { waitUntil: 'load' });
    await page.waitForSelector('.lb-controls');
    assert(await page.$('.lb-lvl-badge'), 'shows High School / Intro College rating badge');
    await page.click('[data-seg="mode"] [data-val="vertical_tracking"]');
    await page.waitForSelector('.lm-diag.is-ok [data-m="next"]');
    await page.click('[data-m="next"]');
    await page.waitForFunction(() => /Challenge 2 of 3/.test(document.querySelector('.lm-level')?.textContent || ''));
    const scroll = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert(scroll[0] <= scroll[1], `no sideways scroll ${scroll}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return 'challenge 1 solved, challenge 2 open';
  });

  await check('Efficient mode: remembered, no animations or transitions', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=ridge');
    await page.waitForSelector('[data-x="settings"]');
    await page.$eval('[data-x="settings"]', (b) => b.click());
    await page.evaluate(() => [...document.querySelectorAll('.xp-menu:not([hidden]) button')].find((b) => /Efficient mode/.test(b.textContent)).click());
    const on = await page.evaluate(() => [document.documentElement.hasAttribute('data-efficient'), parseFloat(getComputedStyle(document.querySelector('.xp-chip')).transitionDuration)]);
    assert(on[0] && on[1] < 0.001, `efficient ${JSON.stringify(on)}`);
    await page.reload({ waitUntil: 'load' });
    assert(await page.evaluate(() => document.documentElement.hasAttribute('data-efficient')), 'remembered after reload');
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return 'on, remembered';
  });

  await check('Phone size (iPhone 14): no sideways scroll, Check step reachable', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&id=a11', { viewport: { width: 390, height: 844 } });
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    const sw = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert(sw[0] <= sw[1], `scrollWidth ${sw[0]} > ${sw[1]}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `width ${sw[0]}/${sw[1]}`;
  });

  await check('Terrain files unavailable: a custom south-polar point is flagged "Approximate terrain"', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&site=-86.2,40', { block: /data\/(sp_fine|sp_coarse|global_dem)\.(bin|json)/ });
    await page.waitForTimeout(4000);
    const w = await page.$$eval('.lsp-terrain-warn', (els) => els.map((e) => e.textContent));
    assert(w.length && /Approximate terrain/.test(w[0]), `warnings: ${JSON.stringify(w)}`);
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return w[0].slice(0, 70);
  });

  await check('Invalid inputs: bad coordinates and dates in a shared link are ignored, not crashed on', async () => {
    const { ctx, page, errors } = await open(browser, '#pro&site=999,abc&t=not-a-date');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    const site = await sub(page, 'site');
    assert(!/NaN|undefined|Infinity/.test(await page.evaluate(() => document.body.innerText)), 'no NaN/undefined on the page');
    assert(!errors.length, errors.join(' | '));
    await ctx.close();
    return `fell back to ${site}`;
  });
  await browser.close();

  await check('No WebGL: the 3D views explain themselves and the numbers still work', async () => {
    const b = await chromium.launch({ args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
    const { page, errors } = await open(b, '#pro&id=ridge');
    await page.waitForFunction(() => /GO|CARE/.test(document.querySelector('[data-sub="check"]')?.textContent || ''), null, { timeout: 60000 });
    const note = await page.$eval('#globeViewport .lsp-nowebgl', (e) => e.textContent).catch(() => null);
    assert(note && /WebGL/.test(note), 'notice on the 3D Moon');
    const polar = await page.$eval('#polarViewport', (e) => !e.classList.contains('hidden'));
    assert(polar, 'South-Pole Map shown instead');
    await page.$eval('[data-x="flight"]', (x) => x.click());
    await page.waitForTimeout(1500);
    const fl = await page.$('#flightViewport .lsp-nowebgl');
    assert(fl, 'notice on the Flight view');
    await page.goto(BASE + 'planner.html#id=ridge', { waitUntil: 'load', timeout: 90000 });
    await page.waitForSelector('.no-3d', { timeout: 60000 });
    assert(/W/.test(await page.$eval('#vPower .big', (e) => e.textContent)), 'Terrain 3D numbers without WebGL');
    assert(!errors.length, errors.join(' | '));
    await b.close();
    return 'notice + 2D map';
  });

  const pass = results.filter((r) => r[0] === 'PASS').length;
  for (const [s, n, d, ms] of results) console.log(`${s === 'PASS' ? 'PASS' : 'FAIL'} ${n} (${(ms / 1000).toFixed(1)} s)${d ? `\n     ${d}` : ''}`);
  console.log(`\n${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
