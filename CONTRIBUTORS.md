# Who did what

Lunar Site Planner was built for the NASA Space Apps Challenge 2026 (Kuala Lumpur) by
Team Dell Monitors, and developed further in this repository. This page says who did
what, from the Git history of this repository and of the version submitted during the
event ([Arairo/NASA_lunarmoon-](https://github.com/Arairo/NASA_lunarmoon-), frozen).

**Authors, in citation order:** Ammar Rasyid bin Remy Azrai (lead), Pratyush Kumar
Biswal (co-lead). See [CITATION.cff](CITATION.cff).

## Ammar Rasyid bin Remy Azrai: lead developer and maintainer

Universiti Tenaga Nasional (UNITEN) · GitHub [Arairo](https://github.com/Arairo) · ORCID [0009-0003-0437-2119](https://orcid.org/0009-0003-0437-2119)

Started the project and owns the repositories. At the event he built the app that was
submitted: 21 of the 24 non-merge commits in the submitted repository (Pratyush made 2, and 1 is a credits fix made with Claude). Since then
(about 118 commits here), he has led and directed:

- **Science engine:** Sun and Earth positions, skylines from NASA LOLA terrain, solar power and
  direct-to-Earth radio, sunrise and sunset searches (`src/core/`).
- **Terrain pipeline:** LOLA grids, NASA PGDA 20 m tiles across the south-polar region and the
  Artemis III candidate regions, and the terrain-resolution study (`tools/`, data workflows).
- **Validation:** checks against NASA JPL Horizons, NASA Goddard PGDA lighting maps, an LROC
  photograph, Apollo and CLPS landings, and the Drive accuracy check
  (`docs/VALIDATION.md`, `docs/validation/`).
- **Professional mode:** the six-step flow, the 3D Moon, the timeline, What if, Compare Lab and
  the report and exports.
- **The rest of the app:**
  - Flight planner, the Drive (rover route) planner with its "How sure is this?" test, and the
    Terrain 3D view (CesiumJS).
  - Lumi, efficient mode, the landing page and About section.
  - The original Beginner walk, the public API, and the tests and CI.
  - The documentation, the tutorial and promo videos, and the Zenodo release and DOI.

## Pratyush Kumar Biswal: co-lead

GitHub [27coder](https://github.com/27coder) · ORCID [0009-0008-9553-7201](https://orcid.org/0009-0008-9553-7201)

Team co-lead at the event, where he made bug fixes to the submitted app. In this
repository (12 commits, about 5,100 lines added):

- **Classroom Labs**, which he created: `labs.html` and `src/labs/`.
  - The suite of 12 interactive lunar science labs in the style of PhET simulations,
    including the solar power and panel geometry lab.
  - Lumi tours of the labs, CSV export, and their tests (`test/labs.spec.js`).
- **Beginner mode rework** (`src/experience/walk.js`, about two thirds of its current lines):
  - Interactive gameplay: a 3-guess hunt on the south-pole map.
  - Mission types (Polar Ice Driller, Solar Hopper, Lunar Beacon) with live survival tasks.
  - One scoring system across the chapters, with badge stars.
  - Flight and month scrubbers, telemetry and the 48-hour battery meter.
  - Made the new Beginner animations respect efficient mode (which Ammar added).
  - Fixes to state, navigation, light mode and the phone layout.
- **Flight animation:** smoother camera and pacing, no start-up flash (`src/scene/flightScene.js`,
  `src/core/flight.js`).
- **Beginner step 2:** layout polish and the reworked 30-day survival graph.

## Team Dell Monitors

Members of the team at the NASA Space Apps Challenge 2026, from Ammar's account of the
event (their work there is not in the Git history):

- **Ahmad Ibrahim Shahmi:** early research for the event version, including CesiumJS for
  the 3D terrain view.
- **Muhammad Nawfal bin Khairul Azlan:** helped choose the designs and found errors during
  testing.
- **Kevin Yanlin Li Li:** provided the early god's-eye view of the Moon that went into the
  very first commit of the event version. No contributions after that.

## AI assistance

Software in this repository was developed with AI coding assistance. Commits written
with Claude Code say so in a `Co-Authored-By` line. The people above chose what to
build, checked the results and are responsible for the work.

## How these figures were counted

Commits and lines come from `git log --no-merges` on `main` (6 December 2026). They
exclude the lockfile, data files, images and videos, and commits by bots (data
workflows, Dependabot). Line counts measure size, not difficulty or importance.
