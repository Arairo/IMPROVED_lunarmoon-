const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.goto('file:///tmp/claude-0/v2/tut/tut.html', { waitUntil: 'networkidle' }); await p.evaluate(() => window.ready());
  const want = process.argv[2] ? process.argv[2].split(',') : null;
  const ts = await p.evaluate(() => window.SC.flatMap((s) => { const L = s.b - s.a; return [[s.id, 'k', s.a + 1.1], ...s.callouts.map((c, i) => [s.id, i, s.a + L * (c[0] + (c[1] - c[0]) * 0.62)])]; }));
  fs.rmSync('bt', { recursive: true, force: true }); fs.mkdirSync('bt'); let n = 0;
  for (const [id, i, t] of ts) { if (want && !want.includes(id)) continue; await p.evaluate((t) => window.render(t), t); await p.screenshot({ path: `bt/${String(n++).padStart(3, '0')}_${id}_${i}.jpg`, type: 'jpeg', quality: 85 }); }
  console.log(n); await b.close(); })();
