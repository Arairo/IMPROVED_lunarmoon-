# Classroom Labs handoff: turning each lab into a mission

For **Pratyush**, continuing the Labs rework. Written 6 December 2026 on branch
`claude/nice-mccarthy-mumgen`; see "Where the code is" below.

- **The plan and its research:** [labs-rework-plan.md](labs-rework-plan.md). It covers why
  each lab gets a driving question, a prediction, three challenge levels and a debrief, and
  what each of the 12 should ask.
- **Done:** the shared engine, and labs 1 (Solar) and 2 (Horizons) converted.
- **Left:** labs 3–12. This page is the recipe.

## 1. What a mission is (play one first)

Open `labs.html#lab=solar` and play it through: that is the target for every lab.

1. **Brief:** the driving question and one paragraph of context. Controls are hidden.
2. **Predict:** pick an answer. It is saved and shown again at the end.
3. **Levels 1–3:**
   - Each has a goal, a live progress bar, an optional score, a hint, and a **Lock it in**
     button once the goal is met.
   - Only the controls that level reveals are shown.
   - A level can preset the lab's state (`setup`).
   - Reaching the goal gives ★, and the best possible score gives ★★.
4. **Explain:** "Why did that work?", with 3–4 options and feedback on each. The right one
   unlocks the next level.
5. **Debrief:**
   - The answer to the question, the prediction beside it, what was found at each level, and
     the real mission link.
   - A link to try it in the planner.
   - All controls unlock (free play).

A **For teachers** panel sits under the mission at every stage.

Progress is saved in `localStorage['lsp.labs.missions']`. The catalogue card shows the
question and the stars.

## 2. Where the code is

| File | What it holds |
|---|---|
| `src/labs/challenge.js` | The engine: `mountMission()` and the pure helpers `revealedAt()` and `rateScore()`. You shouldn't need to change it. |
| `src/labs/missions.js` | **Mission content.** `SOLAR_MISSION` and `HORIZON_MISSION` are the examples to copy. |
| `src/labs/main.js` | The lab shell (`openLab`), labs 1–5, and the wiring: `mission:` and `state:` on the lab, `data-ctl`, `ctx.setMetrics`. |
| `src/labs/extraLabs.js` | Labs 6–12 (yours). |
| `src/labs/labs.css` | `.lm-*` classes are the mission panel. |
| `test/labsMissions.spec.js` | Unit tests for every mission (add yours to `MISSIONS`). |
| `test/smoke-e2e.cjs` | The browser test plays Solar to level 2 ("Classroom Labs: a mission runs…"). |

## 3. The recipe: converting one lab (about half a day each)

Do it in this order. Each step is small.

### Step 1: run the numbers before writing any text
**This matters most.** The plan was written before checking the lab's model. When I ran
Horizons, March 2027 turned out to be a bad month: the ridge was lit 48%, and nothing met the
50-hour rule. So the real lesson was the season, and the lab gained a month control. Expect
the same surprises.

Write a small Node script that calls the lab's own physics (the functions it imports from
`src/core/`), and print a table over the controls. For example, the Horizons script:

```js
import sites from './src/data/sites.js';
import { prepareSite, scanWindow, DEFAULT_CONFIG } from './src/core/analysis.js';
const ridge = sites.find((s) => s.id === 'ridge');
for (let mast = 0.5; mast <= 50; mast += 0.5) {
  const cfg = { ...DEFAULT_CONFIG, mastHeightM: mast };
  const st = scanWindow(prepareSite(ridge, null, cfg), Date.UTC(2027, 0, 1, 12), 30, cfg).stats;
  console.log(mast, st.longestDarkH.toFixed(0), Math.round(st.litFraction * 100));
}
```

If the lab's physics lives inside `extraLabs.js` (not in `src/core/`), move the formula into
a small exported function so the script and the tests can call it.

From the table, choose for each level:
- **A target that the starting setup misses.** A level that starts already solved teaches
  nothing; I had to fix that in Solar level 2.
- **A best possible score,** if the level has a score.
- **Write the numbers in a comment above the mission,** as `missions.js` does.

### Step 2: make the lab mission-ready (in its definition)

```js
return {
  id: 'battery',
  state: s,                 // the lab's live state object: a level's `setup` is merged into it
  mission: BATTERY_MISSION, // from missions.js
  ...
```

- **Tag each control block** that a level should reveal: `data-ctl="load"`, `data-ctl="cap"`,
  and so on. Put it on the `.lb-field` wrapper, not the input.
- **Tag read-outs or toggles that would give the answer away** with `data-ctl` too. For
  example, Solar's "Vertical vs Horiz." read-out is `data-ctl="ratio"` and no level reveals
  it, so it appears only in free play.
- **In `update()`**, after the drawing, report what the checks need:

```js
ctx.setMetrics?.({ minSocPct, hoursEmpty, capKwh: s.capKwh, siteId: s.siteId });
```

- **Make `renderControls`/`bind` read their initial values from `s`,** as Solar and Horizons
  do. `setup` works by setting `s` and re-opening the lab.
- **Add any control the plan needs** that the lab lacks (see the table in section 5).

### Step 3: write the mission in `missions.js`

Copy `SOLAR_MISSION` and fill it in.

| Field | What it holds |
|---|---|
| `question` | Must end with "?" |
| `context` | One or two sentences |
| `predict` | `prompt`, `options` (`{id, label}`), `answer` (an option id), and `why` (shown in the debrief) |
| `levels[]` (exactly 3) | One object per level; fields in the next table |
| `debrief` | `answer` (one or two sentences), `mission` (may contain one `<a>` to a real source), and `planner: {label, href}` |
| `freePlay` | The state for after the debrief |
| `teacher` | `goal`, `misconceptions[]`, `discuss[]`, and `assumptions`. **Always state the model's simplifications here.** |

Each level has:

| Field | What it holds |
|---|---|
| `title`, `goal`, `hint` | Short texts. The goal says **what to achieve, never which setting**. |
| `reveal` | Control keys to show at this level. They add up across levels. |
| `setup` | State to preset at the start of the level |
| `check(m)` | Returns true when the goal is met. `m` is your `setMetrics` object. Judge on the **displayed** value when rounding matters (Horizons level 2 uses `Math.round(hours) < 50`, because 49.8 h reads as "50 h"). |
| `progress(m)` | Returns `{value, target, label}` for the bar |
| `score` (optional) | `{label, value(m), better: 'lower'\|'higher', bestPossible, format}` |
| `explain` | `{prompt, options: [{text, correct, feedback}]}`, with **exactly one correct option** and feedback on every option |
| `recap` | One line: what this level showed |
| `answer` | For the teacher panel |

Also keep the student on the level's terms. If a level is about one month or site, include it
in `check`: Horizons level 2 requires January, otherwise picking October skips the challenge.

### Step 4: test

1. **Unit tests.** Add your mission to `MISSIONS` in `test/labsMissions.spec.js` and add a
   test like "Solar: the checks pass with the answers…". Feed the real model's numbers from
   step 1 into each level's `check`: pass with the answer, fail at the setup.
2. **Run them:** `npm test`, and `npx vite build`.
3. **Play it in the browser, on a laptop and on a phone.** Look for:
   - Each level starts unsolved.
   - Only the intended controls show.
   - The debrief unlocks everything.
   - No sideways scroll on a phone.
4. **The full browser test:** `npx vite preview --port 5180`, then
   `node test/smoke-e2e.cjs http://localhost:5180/`.

## 4. Rules that keep it honest and fun

- **Never put the answer in the goal.** The old challenges said "Set launch angle to 45°", so
  nobody discovered anything. The unit test checks for common give-aways, but read the goals yourself.
- **Every number comes from the lab's own model.** Don't invent targets; run them (step 1).
- **Real-world facts need a source.** Cite in `debrief.mission` and the lab's `citations`.
  - Check what the source actually says. For example, NASA doesn't say whether VIPER's
    panels are vertical, so Solar doesn't claim it.
  - Write measurements with their uncertainty, e.g. LCROSS: 5.6 ± 2.9% water.
- **Say what the model simplifies** in `teacher.assumptions`. For example, Solar's Sun path is
  a simple ±1.5° wave.
- **The Lumi tour can spoil the answer.** Each lab's `tourSteps` texts were written before
  missions; Solar's tour says "vertical panels face the Sun head-on!". Rewrite the `why` lines
  so they explain the controls, not the result.

## 5. The 10 labs left: controls they have, and what the plan needs

The questions and levels are in [labs-rework-plan.md](labs-rework-plan.md). The "has" column
is from the current code; check the details before building.

| # | Lab (file) | Controls it has | Likely missing for the plan |
|---|---|---|---|
| 3 | Radio link (`main.js` `labComms`) | site, band preset, kbps, day scrub | **Dish size** (level 2: "smallest dish"); a **relay option** (level 3, Gateway). Or reframe level 2 as "highest data rate with ≥ 3 dB" |
| 4 | Battery (`labBattery`) | site, load W, capacity kWh, efficiency | **A night load / instruments-off setting** (level 3). Score = battery mass, so it needs Wh per kg |
| 5 | Rocket (`labRocket`) | route, launch pad, Isp, dry mass | **Refuelling in lunar orbit** (level 3) |
| 6 | Gravity → landing dust (`extraLabs` `labGravity`) | body, angle, speed | **Air drag toggle**, speeds up to about 2 km/s, low launch angles (1–3°), a target and distance marker, and "goes into orbit" above about 1.68 km/s |
| 7 | Temperature (`labThermal`) | latitude, albedo, emissivity | **A permanently shadowed floor** option (level 2); **heater and insulation** (level 3) |
| 8 | Eclipse (`labEclipse`) | distance, orbit offset | Use the **real 5.1° orbit tilt** (the old challenge used 1.5°); a lander **battery** (level 3) |
| 9 | Rover (`labRover`) | soil, slope, speed, mass, motor, force-diagram toggle | **Straight vs zig-zag** (level 3): path length, effective slope, energy |
| 10 | Craters (`labCrater`) | diameter, velocity, density | Mostly fits. Level 1 needs a **target crater diameter** (Shackleton, 21 km) |
| 11 | Tides (`labTides`) | day scrub, distance, a tidal-lock toggle | **A spin-rate control** (level 1: find one turn per orbit) to replace the on/off lock toggle |
| 12 | Ice mining (`labIsru`) | ice %, power, days | Fits. Show the **±2.9% uncertainty** (level 2) and an energy per kg that is clearly labelled |

**Suggested order:**
1. Battery (4), Rocket (5) and ISRU (12): they fit their current controls best.
2. Then Rover (9), Craters (10) and Tides (11).
3. Last, the ones needing new physics: Radio (3), Gravity/dust (6), Temperature (7) and Eclipse (8).

## 6. Small things noticed on the way

- **Fixed in this branch:**
  - Solar's "Fixed vertical" button used the mode name `vertical_fixed`, but `power.js`
    calls it `fixed_vertical`. It silently behaved like a tracking panel, and its label
    lookup could throw. Worth searching the other labs for mode names too.
  - On phones the Labs pages were wider than the screen (the header buttons didn't wrap).
  - The mission panel now sits above the simulation on narrow screens.
- **Not fixed:** the catalogue's Lumi tour still says "These 5 interactive labs" and "Browse
  all 5 labs" (there are 12).
- **Two lab ideas for later:**
  - A grouped "mission path" on the catalogue: Get there → Land → Power → Operate → Big picture.
  - Badges for finishing a group.

Ammar's project rules apply here too: commits as `Arairo` for his own work, no personal data
in files, plain honest wording (never "mission-grade"), and tests passing before pushing.
