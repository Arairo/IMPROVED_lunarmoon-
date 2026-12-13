# Fix instructions: Lunar Site Planner QA issues (2026-12-11)

**For:** a coding agent (Sonnet 5.5, high effort) working in this repository.
**Source:** a manual QA report of https://arairo.github.io/IMPROVED_lunarmoon-/ (items 1.1 to 4.1 below keep its numbering).
**Goal:** fix the listed issues with small, focused changes, add a test for each logic fix, and leave the rest of the app's behaviour unchanged.

The root causes below were found by reading the code. Line numbers are approximate. Search for the quoted strings if lines have moved.

---

## 0. Ground rules (read first)

1. **Work on branch `claude/gifted-cray-qz4gte`.** Commit after each numbered item, with a message like `fix(1.1): use one Earth-link rule in finder, calendar and Check`.
2. **Run the unit tests before you start**, so you know the baseline:
   ```bash
   npm ci && npm test
   ```
   Write down any test that already fails. Do not "fix" a test that was failing before you started unless the fix is part of an item below.
3. **Do not change the physics.** `src/core/ephemeris.js`, `horizon.js`, `power.js`, `comms.js` (except where an item says so) and all of `src/data/` stay as they are. Every issue here is about rules, labels or UI, not about ephemeris.
4. **One rule, one place.** Where two parts of the app disagree, put the rule in `src/core/` and call it from both parts. Do not copy the threshold into a second file.
5. **Never weaken or skip a test to get green.** If a test hard-codes a date that changes because of fix 1.1, update the expected value **only after** you check by hand that the new value is correct (see 1.1 step 6), and say so in the commit message.
6. **Keep the writing style.** The UI copy is plain English, short sentences, British spelling ("colour", "favourable"), and uses the words GO / GO WITH CARE / NO GO. Match it.
7. **Check every logic fix on three sites:** Shackleton connecting ridge (`ridge`, -89.45, -137.31), Mons Mouton, and an Apollo site (for example Apollo 11). Use the 2026-11-16 22:00 UTC start used in `test/planning.spec.js`.
8. When finished, run `npm test` and `npm run build`. If you can, also start `npm run dev` and use Playwright (already installed; `require('playwright')`, `chromium.launch()`) to check the UI items in a real browser.

---

## Priority 1: Correctness and trust

### 1.1 "Find the next good date" and the calendar disagree with the Check step  ★ most important

**Root cause (confirmed in the code).** There are two different Earth rules:

| Where | Rule used | File |
|---|---|---|
| Check step verdict | `clearance ≥ config.comms.minClearanceDeg` (2°) or the status becomes **marginal** → GO WITH CARE | `src/core/analysis.js`, `evaluate()`, around lines 88–97 (`commsReasons.push(\`Earth only …° above terrain (want ≥ …°)\`)`) |
| Finder | `lit[i] && los[i]`, where `los = clearance > 0` | `src/core/planning.js`, `findNextWindow()` |
| Calendar colours | the same `lit && los` run | `src/core/planning.js`, `landingCalendar()` |
| Lumi "best date" | calls `findNextWindow()` | `src/experience/assistant.js`, `case 'bestDate'` |
| Walk / Beginner | calls `findNextWindow()` | `src/experience/walk.js` ~lines 1150 and 1245 |
| Plan step | calls `findNextWindow()` | `src/experience/plan.js` ~line 114 |

So the finder returns 2026-11-18 12:00 UTC, when Earth is only 0.1° above the terrain. That is `los = true`, so the finder and calendar call it good. The Check step then sees 0.1° < 2° and says GO WITH CARE.

**Fix plan.**

1. **Add one shared rule** in `src/core/analysis.js`, next to `isSunUp` / `isEarthUp` (near `screenNow`, ~line 323):
   ```js
   /** Earth high enough above the terrain for a clean direct link (the Check step's rule). */
   export const earthLinkOk = (clearanceDeg, config = DEFAULT_CONFIG) =>
     clearanceDeg >= (config.comms?.minClearanceDeg ?? DEFAULT_CONFIG.comms.minClearanceDeg);
   ```
   Use it inside `evaluate()` too: replace `clearance < config.comms.minClearanceDeg` with `!earthLinkOk(clearance, config)`. That way the Check step and the finder share the same code, not only the same number.

2. **Add an `earthOk` series to `scan()`** (same file, ~line 200 onwards). Allocate `const earthOk = new Uint8Array(n);`, set `earthOk[i] = r.earth.los && earthLinkOk(r.earth.clearance, config) ? 1 : 0;`, and return it in `series`. Do **not** change `los` or `visible`. They feed the "Earth in view" statistics, the CSV export (`src/core/exportCsv.js`), the timeline and the PGDA-comparable numbers, and those should keep their geometric meaning.

3. **Use `earthOk` in the planning functions** in `src/core/planning.js`:
   - `findNextWindow()`: the run test becomes `lit[i] && earthOk[i]`.
   - `landingCalendar()`: the run for `bothH` uses `lit[i] && earthOk[i]`. Keep `earth: !!los[i]` (Earth geometrically up), and **add** `earthLow: !!los[i] && !earthOk[i]` so the calendar can explain itself (see 2.1).
   - Update the JSDoc on both functions so it says "Earth at least `minClearanceDeg` above the terrain".
   - Leave `windowStats()` and `launchDateSeries()` alone for now (they report shares, not a go/no-go). Add a one-line comment saying they use geometric line of sight on purpose.

4. **Check the user-facing text that describes the rule** and update it to mention the clearance:
   - `src/experience/flow.js` ~line 121–126: "The Sun and Earth stay up together for X days" → "The Sun is up and Earth is at least 2° above the skyline for X days". Read the number from `app.config.comms.minClearanceDeg`. Do not hard-code 2.
   - The same strings in `src/experience/assistant.js` (`case 'bestDate'`) and `src/experience/walk.js`.

5. **Make sure the calendar refreshes when the setting changes.** `src/experience/calendar.js` already puts `JSON.stringify(getConfig())` in its cache key, so a change to the minimum clearance in Spacecraft settings should recolour it. Check this in the browser.

6. **Tests.** In `test/planning.spec.js`:
   - Add a regression test: from `T0 = Date.UTC(2026, 10, 16, 22)` at `RIDGE`, call `findNextWindow(..., { minDays: 3 })`, then call `evaluate(res.ms, prepareSite(RIDGE, null, DEFAULT_CONFIG), DEFAULT_CONFIG)` and assert that `screenNow(...)` is **not** `'amber'` because of clearance (assert `e.earth.clearance >= DEFAULT_CONFIG.comms.minClearanceDeg`).
   - Add a test that every `landingCalendar` day rated `'green'` has `earthOk` at touchdown (evaluate it and check the clearance).
   - Add a test that raising `minClearanceDeg` to e.g. 5° never gives an **earlier** finder result than 2°.
   - The existing test `landingCalendar rates each day with the same rules as findNextWindow` (~line 44) must still pass. Update it if it rebuilt the old rule by hand.
   - Run `npm test`. `test/assistant.spec.js`, `test/auditFixes.spec.js` and `test/screenNow.spec.js` may hard-code dates or strings that change. For each one that fails, evaluate the new date by hand. If the clearance there is ≥ 2°, update the expected value. If not, there is a bug in your change.

7. **Docs.** If `docs/API.md` documents `findNextWindow` or `landingCalendar`, update the description of the rule there.

**Done when:** at the Shackleton ridge from 16 Nov 2026, "Find the next good date" returns a date for which Check says **GO** (or GO WITH CARE only for a non-Earth reason, such as no DSN or a thin link margin). The calendar never shows green on a day where Check flags the Earth clearance.

> Note: after this fix, GO WITH CARE can still appear on a "Best" day for **other** reasons (no DSN station in view at that hour, link margin < target, or power below load). That is correct. If you want the calendar to match Check exactly, use the full `screenNow()` result at touchdown for the day's colour instead. That costs a DSN computation per day, so only do it if the 1.1 fix still leaves visible mismatches in testing, and if you do, write down why.

---

### 1.2 Drive panel: "In 40 days …" and "No safe start in the next 30 days" in the same view

**Root cause.** `src/core/drive.js` uses two windows on purpose:
- `simulateDrive(..., { maxDays = 40 })`: how long one drive is simulated before giving up.
- `departureStudy(..., { searchDays = 30, ... maxDays = 40 })`: which departure times are tried (the next 30 days).

`src/experience/driveUi.js` shows both numbers with no label:
- ~line 285: `In ${…} days it covers X of Y` (the 40-day simulation limit)
- ~lines 302–304: `Fastest safe start in the next 30 days` / `No safe start in the next 30 days`

**Fix plan.**
1. Do not change the numbers. Make the labels say what each one measures. Read both values from one exported constant so the text cannot drift:
   - In `src/core/drive.js`, export `DRIVE_LIMITS = { simDays: 40, searchDays: 30 }` and use it as the defaults.
   - Line 285: "Gave up after the 40-day drive limit: it covered 0.62 km of 2.18 km. …"
   - Lines 302–304: "Tried every departure in the next 30 days: none is safe with these rules." and "Fastest safe departure in the next 30 days: …".
2. Optional: a small "?" or `<details>` line under the result: "Each departure is simulated for up to 40 days; departures are tried every 6 h over the next 30 days."
3. Test: in `test/route.spec.js` (or a new `test/drive.spec.js`), assert that `departureStudy` defaults equal `DRIVE_LIMITS`.

**Done when:** the reproduction (VIPER-class, 2 km north of the ridge) shows two numbers that each say what they mean.

---

### 1.3 Lumi: wrong site or window? (Verify)

**What the code shows.** Lumi's `bestDate` uses the **same** `findNextWindow()` as the finder (`assistant.js` `case 'bestDate'`). "In 2027" is parsed by `findDate()` in `src/experience/assistantParse.js` (~line 87) as 1 Jan 2027 00:00 UTC. "the ridge" resolves to the `ridge` site (`assistantParse.js` line 6). The "8.9 days" is **how long the Sun and Earth stay up together after that landing**, not the length of the analysis window. So this is most likely a **wording** problem plus the 1.1 bug, not a wrong-site bug.

**Fix plan.**
1. After 1.1, run the same question again ("best date at the ridge in 2027") and check that the result matches the Date step's finder for the same site and start date (set the planner to 2027-01-01 and press Find).
2. Change Lumi's reply to keep the two ideas apart, for example:
   "Earliest landing at **Shackleton connecting ridge** on or after 1 Jan 2027: **11 Jan 2027 18:00 UTC**. After touchdown, the Sun is up and Earth is at least 2° above the skyline for **8.9 days** in a row. (The Check step then looks at the 30 days from touchdown.)"
3. Add a test to `test/assistant.spec.js`: for "best date at the ridge in 2027", the parsed `{ site.id, from }` is `{ 'ridge', Date.UTC(2027,0,1) }`, and the date Lumi returns equals `findNextWindow(ridge, from, DEFAULT_CONFIG, { minDays: 3 }).ms`.

**Done when:** Lumi and the Date step give the same date for the same question, and the reply says what the "N days" means.

---

## Priority 2: Labels and clarity

### 2.1 Calendar colour not in the legend

**Root cause (confirmed).** The "grey/olive" days are the `amber` cells. In `src/experience/experience.css` (~lines 820–832):
- the cell: `.c-day.amber { background: color-mix(… var(--xp-warn) 16%, transparent) }` (very pale, looks grey or olive)
- the legend swatch: `.c-legend i.amber { background: var(--xp-warn) }` (full-strength yellow)

So the legend swatch does not look like the cells. Also, `amber` covers **two** different cases with one label, "Power only":
- Sun up, Earth hidden (`describeDay`: "Sun up, but Earth hidden: no direct radio link")
- Sun and Earth up together, but for less than 3 days

**Fix plan.**
1. Make each legend swatch use the **same** fill as its cell. Put the colours in CSS custom properties (`--cal-green`, `--cal-amber`, `--cal-red`, plus a new one below) and use them for both `.c-day.X` and `.c-legend i.X`, in light **and** dark theme (`html[data-theme='dark']`).
2. Split the amber case into two ratings in `landingCalendar()` (`src/core/planning.js`):
   - `'green'`: Sun up, Earth link OK (from 1.1) for ≥ `minDays`. Legend: **"Best: power + radio for 3+ days"**
   - `'amber'`: Sun up, Earth link OK, but for less than `minDays`, **or** Earth up but low (`earthLow`). Legend: **"Short or low Earth"**
   - `'power'` (new): Sun up, Earth hidden. Legend: **"Power only: no radio"**
   - `'red'`: Sun down. Legend: **"No sunlight"**
   Give `'power'` its own colour (for example a light blue-grey with a dashed border) that is easy to tell apart from amber in both themes and for colour-blind users. Do not rely on hue alone: add a small pattern or icon. Check contrast with at least 3:1 for the swatch against the background.
3. Update `describeDay()` in `src/experience/calendar.js` so each rating has its own sentence, and the `earthLow` case says "Earth only X° above the skyline (want ≥ 2°)".
4. Update the header comment in `calendar.js` and the JSDoc on `landingCalendar`.
5. Search for other users of the `rating` values (`grep -rn "rating" src/experience src/ui src/planner`). Beginner mode (`walk.js`) may reuse the calendar. Make sure it handles `'power'`.
6. Lumi has a `calendar` explain entry (`assistantParse.js` TERMS, text in `assistant.js`). Update that text to the four colours.
7. Test: in `test/planning.spec.js`, assert that every day's `rating` is one of the four values, and that a day with `sun && !earth` is `'power'`.

**Done when:** every colour on the November 2026 ridge calendar has a matching legend entry, and 16 Nov's cell, legend and tooltip all agree.

---

### 2.2 "Now" used for the selected touchdown time

**Where.** The label is hard-coded in:
- `src/experience/notch.js` ~line 51: `` `Now · ${state[0]}` ``
- `src/ui/assessment.js` ~lines 56–58: `'Now · GO: …'`, `'Now · NO GO: …'`, `'Now · GO WITH CARE: …'`

IMPROVEMENTS.md item 3.22 says the app should show "Now" or "at touchdown". So this is a regression or an unfinished item.

**Fix plan.**
1. Add one helper (for example in `src/ui/format.js`): `timeLabel(app)` → `'Now'` if `|app.timeMs − Date.now()| < 30 min` and the clock is live/playing, otherwise `'At touchdown'` (Check step) or the short UTC date (`'18 Nov 12:00 UTC'`) elsewhere. Pick one rule and use it in both files.
2. Replace the hard-coded `Now ·` with `${timeLabel(app)} ·`.
3. Lumi's `statusText()` (`assistant.js`) says "GO right now". Use the same helper there ("GO at 18 Nov 12:00 UTC").
4. Test: a small unit test for `timeLabel` with a past time, a future time, and a time within 30 min of now.

**Done when:** with the touchdown set to 18 Nov, the Check step reads "At touchdown · GO …" (or the date), never "Now".

---

### 2.3 Drive: "Plan the drive" does nothing with no destination

**Root cause.** `src/experience/driveUi.js` ~line 127 disables the button: `$('[data-plan]').disabled = !st.goal || st.busy || !isPolar();`. A disabled button gives no feedback when clicked, and nothing says why it is disabled.

**Fix plan.**
1. When the button is disabled, write the reason in the existing status span `[data-status]` (line 93, already `aria-live="polite"`):
   - no goal → "Click the map or press Set to choose a destination first."
   - not polar → "Driving needs the 20 m polar terrain. Pick a site within about 5° of the pole." (check `isPolar()` for the real limit and use that)
   - busy → "Planning…"
2. Do it in the same function that sets `disabled`, so the text and the state always change together. Clear the message once a goal is set.
3. Also set `aria-disabled` / `title` with the same reason, for hover and screen readers.

**Done when:** opening Drive with no destination shows the hint without any click, and the hint goes away when a destination is set.

---

### 2.4 Welcome dialog returns on mode switch (Verify)

**What the code shows.** `src/experience/index.js`:
- ~line 313: on every entry to Professional mode, `else if (store.get('lsp.proWelcome2') !== '1') showWelcome();`
- ~line 352, in `chooser()`: the key is saved **only** if the "don't show again" checkbox (`[data-again]`) is ticked.

So if the user closes the dialog without ticking the box, it comes back every time they switch back to Professional mode. That matches the report.

**Fix plan (keep it simple).**
1. Add a per-session flag: once the welcome has been shown in this page load, don't show it again in this page load (`sessionStorage` key `lsp.proWelcomeShown`, or a module-level `let welcomeShown = false`).
2. Keep the `localStorage` "don't show again" behaviour exactly as it is.
3. Do the same for the Compare welcome (`CMP_KEY`, ~line 404) if it has the same pattern.
4. Optional: have "Skip" and choosing "Watch video" / "Take tour" count as "seen" for the session as well.

**Done when:** dismissing the dialog once and then going Explorer → Professional → Explorer → Professional shows it only once. Reloading without ticking the box shows it again. Ticking the box hides it for good.

---

## Priority 3: Discoverability and UX

### 3.1 Spacecraft settings hard to find

**What the code shows.** The original `#settingsOpenBtn` in `index.html` (~line 93) gets the class `xp-orig` in `src/experience/index.js` ~line 102, and `.xp-orig { display: none !important; }` (`experience.css` ~line 839) hides it in Professional mode. It is now reached through **Settings → "Spacecraft assumptions…"** (`index.js` ~line 135), plus a `[data-assume]` link in the Check step (`flow.js` ~line 135). So the button is hidden on purpose, but it is hard to find.

**Fix plan.**
1. Add a visible entry point where people need it:
   - In the Check step verdict area, show the assumptions in one line with an edit button, e.g. "Assumes a 2.0 m² array, 2° minimum Earth clearance · **Edit spacecraft**". Use the existing `[data-assume]` handler. Make sure it is a real `<button>`, keyboard-focusable, with a clear label.
   - Optional: a small "Spacecraft" icon button in the top bar next to Settings, at widths ≥ 1024 px. Check that it doesn't overflow the header at 1280, 1458 and 1920 px (IMPROVEMENTS 3.1 and 3.11 mention header clipping before).
2. Make sure the dialog opens from Professional, Explorer and Beginner modes (if Beginner should have it at all; if not, leave Beginner alone).
3. Check: at 1458×812, a new user can find spacecraft settings in under two clicks from the Check step.

---

### 3.2 Lumi cannot answer "how do lunar nights work?"

**Root cause (confirmed).** `src/experience/assistantParse.js` ~line 201 only looks up explain topics (`TERMS`) if the question starts with words like `why`, `what is`, `explain`, `how (far|cold|hot|long|much|big|strong)`, … It doesn't include "how do/does/is/are … work". So "how do lunar nights work?" never reaches the `lunarday` topic, even though that topic exists (`/lunar (day|night)…/`) and has an answer in `assistant.js` (`lunarday:`).

Be careful: line 164 sends `how (do|does) (i|this|it) work` to the **tour**. Do not break that.

**Fix plan.**
1. Add `how (do|does|is|are|did)` and `what happens` to the question-word regex on line 201. The tour rule on line 164 runs first and only matches `i|this|it`, so "how does it work" still opens the tour.
2. Add a fallback: if no question word matched but the text has a **strong** topic term (`libration`, `lunar night/day`, `regolith`, `dsn`, …), still return `explain`. Reuse the pattern on line 206.
3. Add or extend short topics the QA report asked for, in the same style as the existing ones in `assistant.js` (2–4 sentences, plain English):
   - `lunarday` already exists. Check that it covers "lunar night" well, and mention that the poles differ.
   - `libration` already exists. Check that "why does Earth move in the sky" reaches it.
   - New `window30`: "Why 30 days?" → explain that the planner looks at the 30 days after touchdown because one lunar day is ~29.5 Earth days, so 30 days covers one full cycle of sunlight and night. Pattern: `/30.?day|thirty days|why (a )?month|analysis window/`.
4. Tests in `test/assistant.spec.js`: "how do lunar nights work?" → `{ type: 'explain', term: 'lunarday' }`; "how does it work" → `{ type: 'tour' }` (unchanged); "why 30 days?" → `window30`.

---

## Priority 4: Content and packaging

### 4.1 Zenodo preview: "Too many files inside the ZIP file"

This is a limit of the Zenodo previewer, not a bug in the site. GitHub-to-Zenodo releases archive the **whole repository**, including `public/data/**` (terrain tiles, many files).

**Fix plan (do not publish a release; prepare the changes and tell the maintainers).**
1. Count the files in a release archive: `git archive --format=zip HEAD -o /tmp/claude-0/s/425669214668/scratchpad/arch.zip && unzip -l …/arch.zip | tail -1`.
2. Add `export-ignore` lines to `.gitattributes` for things not needed to cite or rebuild the work (for example `test/**/*.cjs` screenshots, `tools/tutorial/**` media, generated tiles that a workflow can rebuild). **Do not** export-ignore anything that `npm run build` or the tests need, and do not change the existing `eol=lf` rules (they protect checksums in `test/manifest.spec.js`).
3. Check `.zenodo.json` and `CITATION.cff`: the `version` should match `package.json` (`1.3.0`). If they differ, fix them so they match.
4. Add a short "Archive contents" note to the README or `docs/` explaining that the full terrain data is in the GitHub repo / release assets, if you remove it from the archive.
5. Report in the summary whether the archive is now under ~1000 files (a common previewer limit; say this is an estimate). The maintainers make the actual new Zenodo release.

---

## Not tested by QA: optional checks after the fixes

Do these only after all the items above are done and committed. Report what you find. Don't fix large problems without asking.

- **Narrow layouts.** Playwright at 390×844 (phone) and 768×1024 (tablet): Date step calendar and legend (with the 4th colour from 2.1), Drive status hint (2.3), the spacecraft link (3.1).
- **Share links.** Load `planner.html#…` with `from`, `t`, `w`, `id` set, and check that the site, time and window are restored. See `src/ui/session.js` and `test/session.spec.js`.
- **Exports.** In Playwright, click JSON and CSV (`flow.js` `data-r="json"` / `"csv"`). Check that the download happens and the CSV header matches `src/core/exportCsv.js`.
- **Keyboard.** Tab through the Date step calendar: each day button gets focus and the tooltip (`.c-tip`) updates on focus (already wired in `calendar.js`).
- `npm run test:e2e` and `npm run test:smoke` need a running dev/preview server on the ports in `package.json`. Run them if you can.

---

## Order of work and final report

1. 1.1 (shared Earth rule) → commit
2. 2.1 (calendar legend and 4th state; builds on 1.1's `earthLow`) → commit
3. 1.3 (Lumi wording and test; re-check after 1.1) → commit
4. 1.2, 2.2, 2.3, 2.4 → one commit each
5. 3.2, 3.1 → one commit each
6. 4.1 → commit (packaging only)

At the end, write a short report with:
- for each item: **fixed / partly fixed / not fixed**, the files changed, and how you checked it;
- before → after for the main reproduction: ridge, 16 Nov 2026 → finder date, Check verdict, clearance in degrees;
- the `npm test` result before and after (pass/fail counts), plus every test whose expected value you changed and why;
- anything you noticed but left alone.

Do **not** open a pull request or push to any other branch unless the user asks.
