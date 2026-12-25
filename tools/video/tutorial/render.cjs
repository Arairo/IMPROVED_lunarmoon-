// Renders tut.html to one video file per segment, then joins them without encoding again.
//   node render.cjs            all segments, two at a time -> video.mp4 (no sound)
//   node render.cjs 7,8        only these segments, then join (after changing one scene)
// A finished segment is kept; delete seg/ to draw everything again.
const { chromium } = require('playwright'); const { spawn, execFileSync } = require('child_process'); const fs = require('fs'); const path = require('path');
const FPS = 30, LEN = 12, WORKERS = 2, DIR = __dirname; // LEN: seconds per segment
const URL = 'file://' + path.join(DIR, 'tut.html');
const seg = (i) => path.join(DIR, 'seg', `${String(i).padStart(3, '0')}.mp4`);
async function segment(p, i, f0, f1) {
  const tmp = seg(i).replace('.mp4', '.part.mp4');
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-pix_fmt', 'yuv420p', '-r', String(FPS), tmp], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, no) => ff.on('close', (c) => (c === 0 ? ok() : no(new Error('ffmpeg ' + c)))));
  for (let f = f0; f < f1; f++) {
    await p.evaluate((t) => window.render(t), f / FPS);
    if (!ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 92 }))) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await done; fs.renameSync(tmp, seg(i)); console.log('segment', i, f0, f1);
}
(async () => {
  fs.mkdirSync(path.join(DIR, 'seg'), { recursive: true });
  const only = process.argv[2] ? process.argv[2].split(',').map(Number) : null; if (only) only.forEach((i) => fs.rmSync(seg(i), { force: true }));
  let N = 0, todo = null;
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
    p.on('pageerror', (e) => console.error('pageerror', e.message));
    await p.goto(URL, { waitUntil: 'networkidle' }); await p.evaluate(() => window.ready());
    if (!todo) { N = Math.round((await p.evaluate(() => window.DURATION)) * FPS); todo = Array.from({ length: Math.ceil(N / (LEN * FPS)) }, (_, i) => i).filter((i) => !fs.existsSync(seg(i))); }
    while (todo.length) { const i = todo.shift(); await segment(p, i, i * LEN * FPS, Math.min(N, (i + 1) * LEN * FPS)); }
    await b.close();
  }));
  const n = Math.ceil(N / (LEN * FPS)); fs.writeFileSync(path.join(DIR, 'seg/list.txt'), Array.from({ length: n }, (_, i) => `file '${seg(i)}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(DIR, 'seg/list.txt'), '-c', 'copy', path.join(DIR, 'video.mp4')]);
  console.log('video.mp4', N, 'frames');
})();
