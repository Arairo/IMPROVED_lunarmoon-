const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage(); await p.goto('file:///tmp/claude-0/v2/tut/tut.html');
 const { D, T } = await p.evaluate(() => ({ D: window.DURATION, T: window.T })); await b.close();
 const r = (x) => +x.toFixed(3), s = (k) => r(T[k].start + 0.35);
 fs.writeFileSync('voice.json', JSON.stringify(Object.fromEntries(Object.entries(T).map(([k, v]) => [k, r(v.voice)]))));
 fs.writeFileSync('cues.json', JSON.stringify({ duration: r(D), title: 5.0, groove: s('screen'), end: r(D - 9), whoosh: ['screen', 'site', 'date', 'check', 'whatif', 'drive', 'report', 'outro'].map(s) }) + '\n');
})();
