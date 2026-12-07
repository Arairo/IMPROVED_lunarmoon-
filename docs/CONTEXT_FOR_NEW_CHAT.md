# Context for a new chat: Lunar Site Planner

Paste or attach this at the start of a new AI chat so it knows the project. Last
updated 6 December 2026.

## The project

**Lunar Site Planner**: a free browser app that shows when a Moon lander at a given site
and date has **sunlight for power** and **Earth in view for radio**. It uses the real
terrain skyline from NASA LRO LOLA. It also plans the flight from Earth and a rover drive
after touchdown.

- **Live:** https://arairo.github.io/IMPROVED_lunarmoon-/ (Classroom Labs: `/labs.html`,
  Terrain 3D: `/planner.html`)
- **Repo:** https://github.com/Arairo/IMPROVED_lunarmoon- (this one: all development)
- **Submitted version:** https://github.com/Arairo/NASA_lunarmoon-, the version from the
  hackathon. **FROZEN: never change it** (reading is fine).
- **DOI (Zenodo):** 10.5281/zenodo.24435109 (all versions); v1.0.0 = 10.5281/zenodo.24435110.
  v1.0.0 lists Ammar as the only author. From v1.2 both authors are listed. Each GitHub
  *release* makes a new Zenodo version.
- **Origin:** NASA Space Apps Challenge 2026, Kuala Lumpur, Team Dell Monitors.
- **Awards:** Winner, Best Use of Technology (Malaysia), and Global Nominee (one of 10 KL
  projects sent to global judging).

## People and credit (README "Team Dell Monitors" section; CONTRIBUTORS.md was removed on purpose, to avoid disputes over a detailed ledger)

- **Ammar Rasyid bin Remy Azrai.**
  - GitHub `Arairo`, ORCID 0009-0003-0437-2119, Universiti Tenaga Nasional (UNITEN).
  - Lead developer, maintainer and first author; owns the repos.
  - Built almost all of the event version and the core of the improved one: science engine,
    terrain, validation, Pro mode, flight, Drive, Terrain 3D, Lumi, efficient mode, docs, videos.
- **Pratyush Kumar Biswal.**
  - GitHub `27coder`, ORCID 0009-0008-9553-7201, Tift County High School.
  - Co-lead and second author.
  - Created the Classroom Labs (12 labs), reworked Beginner mode, and smoothed the flight
    animation. He pushes to `main` directly.
- **Ahmad Ibrahim Shahmi:** research at the event, including CesiumJS.
- **Muhammad Nawfal bin Khairul Azlan:** design choices and finding errors at the event.
- **Kevin Yanlin Li Li:** the early god's-eye view in the first commit; nothing after.
- **AI assistance:** developed with AI coding tools; commits made with Claude Code carry
  `Co-Authored-By` lines.

## Rules to follow (from Ammar)

- **Privacy:** never put Ammar's IC number, phone number or personal email in any file or commit.
- **Commits** are authored as `Arairo <190914421+Arairo@users.noreply.github.com>`.
- **Plan first:** propose a plan, wait for "go", then build.
- **Pushing:**
  - Push to `main` only when Ammar asks. Work happens on a branch (currently
    `claude/nice-mccarthy-mumgen`).
  - Don't open pull requests unless asked.
- **Before pushing, everything must pass:**
  - `npm test` (unit tests) and `npx vite build`.
  - The browser smoke test: `node test/smoke-e2e.cjs http://localhost:5180/` after
    `npx vite preview --port 5180`.
  - The Terrain 3D suite: `node test/browser-e2e.cjs http://localhost:5180/planner.html`.
  - Check the UI with screenshots at laptop and phone sizes.
- **Wording:** plain and honest. Never call it "mission-grade"; it is a screening and planning tool.
- **Videos:** under 25 MB, and raw recordings never go in the repo.
- **Deferred or private:**
  - Bahasa Melayu is deferred.
  - Keep the private Pratyush notes file private.

## How it is built

- **Stack:**
  - Vite and vanilla JavaScript.
  - Three.js for the 3D Moon, CesiumJS for Terrain 3D.
  - astronomy-engine for Sun and Earth positions; Node's built-in test runner and
    Playwright for tests.
- **Engine:** `src/core/` covers skylines, power, radio, flight, `route.js` (rover routes)
  and `drive.js` (when to drive).
- **Data:**
  - NASA LOLA terrain: 20 m tiles within about 160 km of the south pole and over the
    Artemis III regions, then 240 m and 1 km grids, then the global grid.
  - NASA's data servers are only reachable from GitHub Actions, so the data workflows run there.
- **Modes:**
  - Landing page; Beginner (guided, with Lumi); Professional (six steps: Site, Date, Check,
    What if, Drive, Report).
  - Terrain 3D; Classroom Labs.
  - Lumi is a rule-based helper that runs in the browser, not a chatbot.
- **Efficient mode:** a ⚡ button at the top of every page. It turns off animations and
  visual extras, and is remembered across pages and tabs.

## Accuracy (docs/VALIDATION.md, docs/validation/)

- **Sun and Earth positions** vs NASA JPL Horizons: 154 cases, worst 0.007°.
- **Sunlight and Earth-in-view maps** vs NASA Goddard PGDA: r = 0.92 and 0.97.
- **Real shadows** vs LROC photos: 93.5% agreement (κ 0.87).
- **Apollo landings:** Sun height within 0.35°. Sunsets at Blue Ghost, Chandrayaan-3 and SLIM within 0.4 days.
- **Drive planner** vs NASA's own 20 m slope map:
  - Slopes off by 0.66° RMS; 95% within 1.3°.
  - 0.05% of test-route points steeper than the limit beyond NASA's error.
  - Route sunlight r = 0.976.
- **"How sure is this?":** each plan is re-planned 20 times on terrain nudged by NASA's
  height error, calibrated to NASA's slope error.

## State on 7 December 2026

- Main has everything: the Drive work, credits, efficient mode, and the Classroom Labs with
  missions for all 12 labs. Pratyush built labs 3–12 on the mission engine, plus the
  academic tools, the report and the teacher guide.
- Credits live in `CITATION.cff`, `.zenodo.json` and the README team section only. Keep
  them short and role-based: no commit or line counts, no "who created what" claims.

## Ideas not started (ask before doing)

1. **Finer terrain heights:** store heights in finer steps than 1 m. Slope error drops from
   0.66° to about 0.35°, but the data grows from about 72 MB to about 95 MB.
2. **Drives longer than 8 km:** these are planned on a 40 m grid. Check their slopes against
   the 20 m data (worst seen: 20.7° on a route for a 20° vehicle).
3. **Re-record the tutorial and promo videos:** they show 5 steps instead of 6, have no Drive
   chapter, and credit only the team. Wait until Pratyush's updates settle.
4. **Release v1.2.0** on GitHub, which also makes a new Zenodo version with both authors.
5. **Abstract for LPSC 2027** (Lunar and Planetary Science Conference): usually due in early January.
6. **Other:**
   - Test on a real phone.
   - Fix the Beginner header on phones.
   - Delete the two `gemini/` branches; they are fully merged. Only the owner can delete
     them, in GitHub → Branches.
