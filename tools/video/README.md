# Video pipeline (Professional tutorial, promo, 30-second cut)

The tutorial was re-made on 25 Dec 2026 for the v1.4 screen; the promo and the
30-second cut are from 23 Nov 2026 and still show the older screen. All three are built from **real screen captures of the
production build**. An HTML "composition" animates them and is rendered frame by
frame, so every zoom and fade is smooth. The soundtrack is generated in code. Nothing
here is a one-off: when the app changes, re-run only the parts that changed.

| Video | File in `public/tutorial/` | Length | Size |
|---|---|---|---|
| Professional tutorial, 17 chapters, narrated | `pro-tutorial.mp4` (+ `pro-tutorial.vtt` captions, `pro-tutorial.chapters.vtt`) | 3:38 | 23.6 MiB |
| Promo, music only | `lunar-site-planner-promo.mp4` | 1:00 | 15.4 MiB |
| Social cut, music only | `lunar-site-planner-demo-30s.mp4` | 0:30 | 7.9 MiB |

Every file must stay **under 25 MiB**. Captions are burned in, and the tutorial's
are also in the .vtt file. Raw captures and frames never go in the repo.

The work directory is `/tmp/claude-0/v2` (`cap/`, `tut/`, `promo/`); copy these
scripts there. Serve the production build first:
`npm run build && npx vite preview --port 5180 --strictPort`.

| Step | Command | Re-run when |
|---|---|---|
| 1. Capture | `node capture.cjs` (everything) or `node capture.cjs check,drive` (only the parts that changed; names are in the file); `node capture-beginner.cjs` | the UI changed |
| 2. Narration | edit `tutorial/script.json` (`text` = captions, `say` = what the voice reads), then `python3 tts.py` → `lines.json` | a line changed |
| 3. Composition | `python3 build.py` (tutorial: `tut.tpl.html` + `lines.json` → `tut.html`); `promo/promo.html` (`#short` = 30-second cut) | scenes, zooms or titles changed |
| 4. Check frames | `node peek.cjs site@0.5 check@0.8 …` (scene@fraction, or seconds); `node beats.cjs` draws one still per highlight box | always, before step 5 |
| 5. Render | tutorial: `node render.cjs` → `video.mp4` (12-second segments in `seg/`; `node render.cjs 7,8` redraws only those); promo: `node render.cjs`, `CUT=short node render.cjs` | after 1-3 |
| 6. Captions | `node vtt.cjs` → `tutorial-pro.vtt`, `tutorial-pro.chapters.vtt` | the narration changed |
| 7. Music + mix | tutorial: `node cues.cjs` first (writes `cues.json` and `voice.json`); `python3 promo/music.py cues.json music.wav`; tutorial: `python3 mix.py` (ducks under the voice) | the length changed |
| 8. Encode | see below | always |

```bash
# tutorial: two-pass to stay under 25 MiB
ffmpeg -i video.mp4 -c:v libx264 -preset slow -b:v 800k -pass 1 -an -f mp4 /dev/null
ffmpeg -i video.mp4 -i mix.wav -c:v libx264 -preset slow -b:v 800k -pass 2 -pix_fmt yuv420p -c:a aac -b:a 96k -movflags +faststart pro-tutorial.mp4
# promo and 30-second cut
ffmpeg -framerate 30 -i frames/%05d.jpg -i music.wav -c:v libx264 -preset slow -crf 22 -maxrate 3M -bufsize 6M -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart -shortest lunar-site-planner-promo.mp4
```

The story follows one plan from start to finish. On the default date the
connecting ridge is NO GO (Earth hidden). In the Check step, "Find a date that
works here" moves the landing to 19 Nov 2026, which is GO. Captures after that
must stay on that date: don't press Reset Date. The drive uses the crewed LTV:
2 km north is "Too long in the dark" (8 days), 5 km west "Arrives, with care".
If a later version of the app gives other answers, change the narration too.

Playwright is installed globally here, so set `NODE_PATH` to the global
`node_modules` before running the `.cjs` files from the work directory.

The Kokoro TTS model files (`kokoro-v1.0.int8.onnx`, `voices-v1.0.bin`) are not in
the repo. Run `pip install kokoro-onnx soundfile`, then download the files from the
kokoro-onnx releases into `/tmp/claude-0/tts/`. Every video carries an
"SI-assisted" label. The first tutorial (`lunar-site-planner-tutorial.mp4`, made for the
old Terrain 3D page) was removed on 25 Dec 2026; it is still in the Git history.
