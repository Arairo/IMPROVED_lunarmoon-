# Fix instructions, round 2: the "still present" QA report (2026-12-11 evening)

**For:** a coding agent (Sonnet 5.5, high effort) working in this repository.
**Input:** `lunar-site-planner-issues-remaining.md`, a recheck of https://arairo.github.io/IMPROVED_lunarmoon-/ that says items 1.1, 1.2, 2.2, 2.3 and 3.2 are still present, and that 2.1, 2.4, 3.1 and 1.3 could not be confirmed.
**Branch:** `claude/gifted-cray-qz4gte`. One commit per item below. Do **not** push to `main` unless the user asks.

---

## 0. Read this first: the recheck tested the old site

Before you change anything, understand what was found while preparing these instructions. Most of the "still present" items are **already fixed on `main`** (commit `82d80ff`, from `FIX_INSTRUCTIONS.md`). The recheck saw the version from before that.

**Evidence.** Each value the recheck quotes can only come from the old code:

| Item | Recheck saw (old code) | Current `main` gives (checked in a browser, desktop and phone) |
|---|---|---|
| 1.1 finder | 18 Nov 12:00 UTC, Check "GO WITH CARE: Earth only 0.1°" | **19 Nov 22:00 UTC**, Check **GO**, Earth +2.0° |
| 1.2 drive | "In 40 days it covers 0.62 km of 2.18 km" / "No safe start in the next 30 days" | "Stopped after the **40-day drive limit** …: it covered 0.62 km of 2.18 km" / "Tried every departure in the next **30 days**: none is safe … (each is simulated for up to 40 days)" |
| 2.2 label | "Now · GO WITH CARE" | "**At 19 Nov 22:00 UTC** · GO" (and "At 18 Nov 12:00 UTC · GO WITH CARE" when 18 Nov is chosen) |
| 2.3 drive hint | no message | status line: "**Click the map or press Set first to choose a destination.**" |
| 3.2 Lumi | "I didn't catch that" | the lunar-day explanation ("One lunar day … lasts about 29.5 Earth days …") |
| 2.1 calendar | Earth-hidden days "tinted amber at low opacity" | Earth-hidden days are a **blue-grey dashed "Power only: no radio"** state, with a 4-entry legend |
| 1.3 Lumi | "2027-01-11 18:00 UTC, lasting 8.9 days" | "**2027-01-13 04:00 UTC** … for **7.5 days** in a row … The Check step then looks at the next 30 days" |

**Timing.** GitHub Actions run `48914404933` built and deployed `82d80ff`. It finished at **2026-12-12 01:49 UTC = 2026-12-11 19:49 Mexico City time**. The recheck says "evening, Mexico City time". It was most likely done before 19:49, or in a tab left open from the first review (the app is a single page, so an open tab keeps the old code until it is reloaded). The site has no service worker, and Vite gives every asset a hashed name, so one normal reload loads the new version.

**What you cannot do from the cloud sandbox:** `arairo.github.io` and the Actions artifact storage are blocked by the network policy. Do not try to work around this. Use the checks in step 0.1 instead, and ask the user to recheck the live site in their own browser (step 0.3).

### 0.1 Confirm what is deployed (do this first, takes one minute)

```bash
git fetch origin main && git rev-parse --short origin/main
```
```bash
gh api "repos/Arairo/IMPROVED_lunarmoon-/deployments?environment=github-pages&per_page=1" --jq '.[0] | [.sha[0:7], .created_at] | @tsv'
```
```bash
gh api "repos/Arairo/IMPROVED_lunarmoon-/actions/runs?branch=main&per_page=1" --jq '.workflow_runs[0] | [.head_sha[0:7], .conclusion, .updated_at] | @tsv'
```
The deployed sha must equal `origin/main`. If it does not, or the last run failed, **stop and report that**. A failed deploy is then the real problem. Read its log with `gh api repos/Arairo/IMPROVED_lunarmoon-/actions/runs/<id>/jobs`.

### 0.2 Re-run the recheck against a local build of `main`

The QA scenarios are scripted in `tools/qa/recheck.cjs` (added with these instructions). Build exactly as CI does and run it:

```bash
BASE_PATH=/IMPROVED_lunarmoon-/ npm run build
```
```bash
BASE_PATH=/IMPROVED_lunarmoon-/ npx vite preview --port 4174 --strictPort
```
(run that one in the background), then:
```bash
NODE_PATH=$(npm root -g) node tools/qa/recheck.cjs http://localhost:4174/IMPROVED_lunarmoon-/
```
Every line should match the right-hand column of the table above. Stop the preview server afterwards, by its own process only.

### 0.3 Tell the user how to recheck the live site

Put this in your final message to the user, word for word or close to it:

> The fixes went live at 19:49 Mexico City time on 11 Dec. To recheck: close every open tab of the site, open it fresh (or press Ctrl+Shift+R / Cmd+Shift+R), and check that **Help → About this project** shows version `1.3.0 · <commit>`, where the commit matches the latest `main` (item A below adds this). Use a window at least 1321 px wide to see the Spacecraft button with its label. On a phone or narrow window, open the **Steps** tab at the bottom first.
>
> To check the live site automatically, run `node tools/qa/recheck.cjs` on your own computer (it needs Node and Playwright).

---

## 1. Real problems still in the code (fix these)

Testing `main` at 1458, 1024, 768 and 390 px wide found these remaining gaps. They are small, but they explain part of what the tester saw.

### A. No way to tell which version of the site you are looking at  ★ do first

**Problem.** The site only shows its build (version and commit) inside the exported report (`src/experience/flow.js` ~line 244). A tester cannot see whether they are on the new build. That is exactly how this round of false "still present" reports happened.

**Fix.**
1. In `src/experience/index.js`, import the build info: `import { BUILD } from '../core/buildInfo.js';` (the same import `flow.js` uses).
2. In the **Help** menu (`createMenu(tools.querySelector('[data-x="help"]'), () => [ … ])`, ~line 114), add a final non-clickable header row after the existing items:
   ```js
   { sep: true },
   { head: `Version ${BUILD.version}${BUILD.commit ? ` · ${BUILD.commit.slice(0, 7)}` : ''}${BUILD.builtAt ? ` · built ${String(BUILD.builtAt).slice(0, 10)}` : ''}` },
   ```
   `menu.js` already supports `{ head }` items, escaped through `esc()`.
3. Also append the same short text to the "About this project" entry's `sub`, so it shows in the About menu line as well: `sub: \`Team, data, the 60-second promo · v${BUILD.version}${BUILD.commit ? ' · ' + BUILD.commit.slice(0, 7) : ''}\``.
4. Add `window.LSP_BUILD = BUILD;` next to where `index.js` sets up the app, so a tester can type `LSP_BUILD` in the browser console.
5. Check `vite.config.js` (~lines 6–20): `BUILD.commit` comes from `GITHUB_SHA` in CI, or from `git rev-parse` locally. Make sure it is set in the Pages build. If `builtAt` is not a string, format it with `new Date(...).toISOString()`.
6. **Test:** in `test/smoke-e2e.cjs`, in the existing "Pro mode: …" check (~line 149), open the Help menu and assert the text matches `/Version \d+\.\d+\.\d+/`.

### B. 3.1: Spacecraft button missing below 1320 px, and the hidden original has no accessible name

**Problem.**
- The new `[data-x="spacecraft"]` chip is hidden by `@media (max-width: 1320px)` at the end of `src/experience/experience.css`. Measurements of the header height with an icon-only chip, compared with the same page without it:

  | Width (px) | 390 | 768 | 1024 | 1100 | 1200 | 1280 | 1320 |
  |---|---|---|---|---|---|---|---|
  | header without chip | 152 | 142 | 98 | 98 | 98 | 53 | 53 |
  | header with icon chip | 152 | 142 | 98 | 98 | 98 | **98 (wraps)** | 53 |

  So the chip only causes a wrap in a narrow band somewhere between 1201 and 1320 px. Everywhere else an icon-only chip fits.
- The original `#settingsOpenBtn` in `index.html` (~line 93) has a `title` but no `aria-label`. It is hidden in Professional mode (`.xp-orig`), but screen readers and tools (like the tester's) still find it and report "aria-label is empty".

**Fix.**
1. Find the exact band. Use a small Playwright loop: for widths from 1200 to 1320 in steps of 5, load `index.html#pro&id=ridge` (with `localStorage` `lsp.welcomeOff=1` and `lsp.proWelcome2=1` set by `addInitScript`), measure `document.querySelector('header').getBoundingClientRect().height` with the chip hidden and shown. Call the smallest width where the header without the chip is one row `W_LOW`.
2. Replace the last rule in `experience.css`:
   ```css
   @media (max-width: 1320px) { .xp-headtools [data-x='spacecraft'] { display: none; } }
   ```
   with:
   ```css
   /* Icon-only chip fits everywhere except the band where the header is one row with no room to spare. */
   @media (min-width: W_LOW px) and (max-width: 1320px) { .xp-headtools [data-x='spacecraft'] { display: none; } }
   ```
   (put the measured number in place of `W_LOW`). Keep the existing `.xp-hide-md` rule that drops the word "Spacecraft" below 1440 px.
3. On phones (≤ 720 px) give the chip the same compact style as Help: add `.xp-headtools .xp-chip[data-x='spacecraft']` to the existing rule `.xp-headtools .xp-chip[data-x='help'] { width: 34px; padding: 0; justify-content: center; }` inside `@media (max-width: 720px)` (~line 878).
4. In `index.html`, add `aria-label="Spacecraft settings"` to `#settingsOpenBtn`. In `planner.html` (~line 55), `#settingsBtn` has visible text "Spacecraft". Add `aria-label="Spacecraft settings"` there too, so both modes use the same name.
5. **Check:** re-measure the header height at 390, 768, 1024, 1100, 1200, `W_LOW − 5`, `W_LOW`, 1320, 1321, 1458 and 1920. It must equal the "without chip" height at every width. Click the chip at 390 and 1458 and check that `#settingsModal` opens. (It is `position: fixed`, so test visibility with `getBoundingClientRect().height > 50` and not with `offsetParent`.)

### C. 2.3: pressing "Plan the drive" without a destination still does nothing

**Problem.** The hint is now shown in the status line as soon as the Drive step opens. But the button is truly `disabled`, so **pressing** it gives no reaction. The tester pressed it and reported "no new message". The report asks for feedback on press.

**Fix (in `src/experience/driveUi.js`):**
1. In `renderControls()`, where the round-1 fix sets `planBtn.disabled = !st.goal || st.busy || !isPolar();`:
   - Only truly disable while busy: `planBtn.disabled = st.busy;`
   - Mark the other cases as blocked without disabling: `const blocked = !st.goal || !isPolar(); planBtn.setAttribute('aria-disabled', blocked ? 'true' : 'false'); planBtn.classList.toggle('is-blocked', blocked);`
   - Keep the existing `why` text, `status(why)`, the `data-hint` bookkeeping and the `title`.
2. Replace the click handler `$('[data-plan]').addEventListener('click', () => plan());` (~line 440) with:
   ```js
   $('[data-plan]').addEventListener('click', () => {
     if ($('[data-plan]').getAttribute('aria-disabled') === 'true') {
       const el = $('[data-status]');
       status(isPolar() ? 'Set a destination first: click the map or press Set.' : 'Driving needs the 20 m south-pole terrain: pick a south-polar site in step 1.');
       el.dataset.hint = '1';
       el.classList.remove('is-flash'); void el.offsetWidth; el.classList.add('is-flash');
       if (isPolar()) $('[data-qset]')?.focus();
       return;
     }
     plan();
   });
   ```
   `plan()` already returns early without a goal, so it stays safe.
3. CSS in `src/experience/experience.css` (next to the other `.dv-` rules):
   ```css
   .f-primary.is-blocked { opacity: 0.55; cursor: not-allowed; }
   .dv-status.is-flash { animation: dv-flash 0.9s ease; }
   @keyframes dv-flash { 0%, 100% { color: inherit; } 30% { color: var(--xp-warn-ink, #9a5b00); } }
   @media (prefers-reduced-motion: reduce) { .dv-status.is-flash { animation: none; font-weight: 600; } }
   ```
   Also respect the app's own Efficient mode if it has a body class for it (search `experience.css` for `efficient`) and turn the animation off there.
4. The status text must stay inside its `aria-live="polite"` span, so screen readers hear it on press.
5. **Test:** in `test/smoke-e2e.cjs`, in the "Drive (step 5)" check (~line 209), **before** choosing a destination: assert `[data-plan]` has `aria-disabled="true"`, click it, and assert `[data-status]` text matches `/Set a destination first/`. Then continue the existing steps. Check that the rest of that test still passes (it clicks `[data-qset]`, which plans automatically).

### D. The finder card still says "Sun + Earth for N days"

**Problem.** Since round 1, "Find the next good date" requires Earth at least `minClearanceDeg` (2°) above the skyline. But the control next to it still reads "Sun + Earth for [3] days" (`src/experience/flow.js` ~line 79, and `src/experience/plan.js` ~line 43). That undersells the rule and invites the same "but Earth is up" confusion.

**Fix.**
1. `flow.js` ~line 79: change the label to
   `Sun up and Earth ≥ <span data-minclr>2</span>° for <select data-min>…</select> days`.
   In the step-2 refresh function (the one that sets `dt.value`, ~line 330), add:
   `s2.querySelector('[data-minclr]').textContent = app.config.comms.minClearanceDeg;`
   so the number follows the Spacecraft settings.
2. `plan.js` ~line 43: the same text, and change the `aria-label` to `"Minimum days with the Sun up and Earth clear of the skyline"`. Update the number in that card's own refresh.
3. Beginner mode (`walk.js`) keeps its child-friendly wording. Do not change it.
4. **Check:** at 390 px the Date card must still fit on one or two lines with no sideways scroll (the smoke test "Phone size (iPhone 14)" covers the scroll).

### E. Make CI prove the QA fixes, so they cannot silently come back

**Problem.** The round-1 fixes are covered by unit tests, but not by the browser test that CI runs before every deploy (`test/smoke-e2e.cjs`, run by `.github/workflows/deploy.yml`).

**Fix.** Add one new `await check('QA 2026-12-11: finder, Check, labels, calendar legend, Lumi', async () => { … })` block to `test/smoke-e2e.cjs`. Use the same `open(browser, hash)` helper and `goStep(page, n)` the other checks use. It must open `'#pro&id=ridge&t=2026-11-16T22:00Z'` and assert:
1. Step 2: `.xp-cal .c-legend` text contains all four of `Best`, `Short or low Earth`, `Power only`, `No sunlight`, and every `.c-day` has one of the classes `green`, `amber`, `power`, `red`.
2. Clicking `[data-find]` sets `[data-dt]` to `2026-11-19T22:00`. If a later data or physics change moves this date, assert the **rule** instead: after the jump, the Check step's verdict is not "GO WITH CARE" for an Earth-clearance reason (`#assessmentRoot` contains no `Earth only`).
3. Step 3: `[data-verdict] .f-overall` starts with `GO`, and no text node in `#assessmentRoot` matches `/^Now ·/` (the time is not the present).
4. Lumi: open `[data-x="lumi"]`, submit `how do lunar nights work?` and assert the last reply contains `29.5 Earth days`. Submit `best date at the ridge in 2027` and assert it contains `in a row` and `The Check step then looks at the next`.
5. No page errors (`errors` empty), like the other checks.

Run it locally against the preview build (step 0.2, port 4174):
```bash
node test/smoke-e2e.cjs http://localhost:4174/IMPROVED_lunarmoon-/
```
All checks must pass (16 before, 17 after).

---

## 2. Items that need no code change (state this in the report)

- **1.3 (Lumi window).** Lumi and the Date step call the same `findNextWindow()` (unit test `1.3: … asks the same question the Date step asks` in `test/assistant.spec.js`). The "N days" is how long the Sun and Earth stay usable after touchdown. The 30 days is the Check step's analysis window. The reply now says both. Nothing to fix.
- **2.4 (welcome dialog).** Rechecked at 1458, 1024, 768 and 390 px: the dialog shows on the first visit and does not return after Explorer → "Back to Professional". The "Back to Professional" link is visible at all four widths. Nothing to fix.
- **2.1 "legend not found at narrow width".** Below 1024 px the steps are in the bottom **Steps** tab. Once that tab is open, the legend is visible at 768 and 390 px (screenshot checked). The legend is always in the page markup, so a text search should find it. Nothing to fix beyond item E's test.
- **4.1 (Zenodo).** The recheck agrees this is fixed.

---

## 3. Ground rules (same as round 1)

1. Run `npm ci && npm test` first and note the baseline (167 pass at `82d80ff`).
2. One commit per item: `fix(round2-A): …`, `fix(round2-B): …`, etc. End each message with the attribution lines the session gives you.
3. Never weaken or skip a test to get green. If an existing smoke-test assertion conflicts with item C (for example, one that expects `[data-plan]` to be `disabled`), update it to the new `aria-disabled` behaviour and say so in the commit message.
4. Keep the copy style: plain English, short sentences, British spelling, GO / GO WITH CARE / NO GO.
5. Finish with `npm test`, `BASE_PATH=/IMPROVED_lunarmoon-/ npm run build`, the smoke test (step E), and `tools/qa/recheck.cjs` against the local preview at all four widths.
6. Push to `claude/gifted-cray-qz4gte` only. Ask the user before pushing to `main`. Remember that pushing to `main` deploys the live site. After a deploy, re-do step 0.1 to confirm the deployed sha.

## 4. Final report to the user

- Step 0 result: deployed sha vs `origin/main`, and the deploy time in UTC and Mexico City time.
- For A–E: fixed / not fixed, files changed, how it was checked (including the header-height table for B with the measured `W_LOW`).
- The `npm test` and smoke-test counts before and after.
- The live-site recheck instructions from step 0.3.
