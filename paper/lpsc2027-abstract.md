# LPSC 2027 abstract: outline and working notes

For Ammar and Pratyush. This page holds the facts, rules, outline and open jobs.
**The sentences of the abstract are yours to write.** Claude's 22 Nov draft was
removed on 25 Dec because it wasn't your work; it is still in the Git history.

**Pratyush, start here:** read "The question" and "The outline", then answer
[interview-pratyush.md](interview-pratyush.md). Ammar's questions are in
[interview.md](interview.md). Answer separately, then compare.

## The question

**How close to a landing site does terrain have to be sharp to predict its sunlight?**

Why this and not "we built a tool": about ten other Space Apps 2026 teams have public
projects that do the same job. This question has a number for an answer, our code can
measure it, and a planner can use it.

### What changed on 25 December

The earlier notes said "20 m terrain out to 10 km, then 240 m". That is enough, but
nothing shows it is *needed*: `tools/terrain_study.mjs` never tried less than 3 km, and
3 km did as well as 10 km.

A rough test asked what happens closer in: 20 m terrain inside a radius, the app's 240 m
grid outside it, 2 m mast, 18.6 years, at the 57 study points that get sunlight.

| 20 m terrain out to | Points off by more than 1 point of sunlight | Worst error |
|---|---|---|
| nowhere (240 m only) | 14 of 57 | 20.1 |
| 100 m | 13 of 57 | 6.5 |
| 200 m | 5 of 57 | 4.1 |
| 300 m | 2 of 57 | 1.2 |
| 1 km | 0 of 57 | 0.7 |
| 3 km | 0 of 57 | 0.3 |
| 10 km | 0 of 57 | 0.1 |

**Do not quote this table.** It came from a scratch script made by Claude, not from the
study workflow, and it is not a validation record. It says the question is worth asking.
The numbers in the abstract must come from your own run. One almost-dark point, left out
of the 57, stayed 3 points off until the radius reached 1 km.

**What it cannot say:** the reference is itself 20 m terrain, much of it interpolated
between laser tracks. So this measures how far **out** 20 m matters, not whether 20 m is
**fine enough**.

## The outline

Two pages, including figure and references. Q = question in `interview.md`,
P = question in `interview-pratyush.md`. The shares are a suggestion, not an LPSC rule.

| Part | Share | What it has to say | Facts to use | Fed by |
|---|---|---|---|---|
| Title | 1 line | The finding, or the question. Not the app's name. | – | Q7, P5 |
| Introduction | 20% | Near the pole the Sun skims the horizon, so small hills decide who gets light. What earlier work found. What nobody has measured. Our one question. | Barker 2021, Gläser 2014, Mazarico 2011 | Q1, Q2, P2 |
| Methods | 25% | Enough for someone to repeat it: terrain, points, mast height, years, reference, how the radius was varied. | 20 m LOLA (Barker 2023); 20 sites and 60 random points; 2 m mast; 18.6 years | your run |
| Results | 35% | Error against radius. Then what else moves the answer: 60 m of position, and mast height. | "Safe numbers" below, and your run | Q3, Q4, P3 |
| Discussion | 15% | What a planner should do. What we cannot claim. | "What it cannot say" above | Q5, Q11, P4 |
| End matter | 5% | Five or six references you have read, thanks, one line on AI tools, where the code is. | Zenodo DOI for v1.3.0 | Q9, Q10 |

**Figure:** sunlight error against the radius of 20 m terrain, one line each for crest,
slope and flat points. This is a better fit than the choices in Q15.

**Leave out:** the app's features, flight planning, the Labs, the Space Apps story, and
every check that does not help answer the question.

## Numbers that are safe to use

All from `docs/validation/`.

- Connecting ridge, 18.6-year average, 2 m mast: 64.5% sunlight with 20 m terrain; 73.8, 77.0 and 73.3% with 60, 120 and 240 m.
- Same point, mast at 0.1, 2, 5 and 10 m: 33.2, 64.5, 86.5 and 92.0%.
- Same point, moved 60 m in eight directions: 44.3 to 85.7%.
- Sun and Earth directions: worst 0.007° against JPL Horizons, 154 cases.
- Shadows against LROC photos: 93.4% of 103,589 cells agree with 20 m terrain, 88.6% with 240 m. One region, one day.

## Earlier work

Read the first one in full, both of you, before writing that anything is new.

- **Barker et al. 2021**, [doi:10.1016/j.pss.2020.105119](https://doi.org/10.1016/j.pss.2020.105119) ([free copy](https://ntrs.nasa.gov/api/citations/20205009660/downloads/Mike%20Barker_%20Paper_%20Improved%20Lola.pdf)): the closest work. Four sites, 100 random versions of the terrain each. Ground from tens of metres to about 1 km away dominates the uncertainty, far more at 1 m height than at 5 m. What we may add: a measured radius, at many more points, for Earth view as well as sunlight.
- Gläser et al. 2014, [doi:10.1016/j.icarus.2014.08.013](https://doi.org/10.1016/j.icarus.2014.08.013): sunlight at the connecting ridge at 0, 2 and 10 m; discusses data resolution.
- Mazarico et al. 2011, [doi:10.1016/j.icarus.2010.10.030](https://doi.org/10.1016/j.icarus.2010.10.030): the horizon method and the 240 m maps.
- Barker et al. 2023, [doi:10.3847/PSJ/acf3e1](https://doi.org/10.3847/PSJ/acf3e1): the 20 m terrain we use.
- Bertone et al. 2026, [doi:10.3847/PSJ/ae5b70](https://doi.org/10.3847/PSJ/ae5b70): 5 m terrain made from photos for 13 Artemis regions.

## Jobs

Must be done before the numbers go in:

- [ ] Add radii of 0.1, 0.2, 0.3, 0.5, 1 and 2 km to `VARIANTS` in `tools/terrain_study.mjs` (copy the pattern of `near10`) and run the *Terrain resolution study* workflow. About six lines. Write them yourselves: you will be asked about them.
- [ ] Report sunlit points separately. 23 of the 80 points are almost always dark, so their error is near zero and pulls every median down.
- [ ] Explain why the ridge reads 64.5% here and 55.5% on NASA's 60 m map. Start with the height above ground NASA's map assumes.
- [ ] Explain why every mismatch with the LROC photo is dark ground we call lit.

Good to have:

- [ ] Run the 60 m move and the mast heights at the random points too, not only at the 20 chosen sites.
- [ ] Label each point crest, slope or flat by a rule fixed before looking at the results.

Decisions:

- [ ] Who presents, and where. Posters are in person only. Ask LPI what happens to a remote author who is given a poster.
- [ ] Topic. Suggested: "Special Session: Science that Enables the Moon Base, and Science Enabled by the Moon Base", or "Moon: Surface and Interior". Avoid the poster-only topics if nobody can travel.
- [ ] Release v1.3.0 and cite that version's DOI.

## Dates

| By | What |
|---|---|
| 26 Dec | Both sets of questions answered. LPI emailed. |
| 27 Dec | Both have read Barker 2021. Each has written down a guess for the radius. |
| 28 Dec | Radii added, workflow run, result compared with the guesses |
| 30 Dec | Figure made, ridge gap explained |
| 1 Jan | First full draft in the LPI template |
| 2 Jan | A lecturer and a friend have read it |
| 4 Jan | Paid and uploaded. The file can still be replaced for free. |
| **6 Jan, 1:59 p.m. in Malaysia** (5 Jan, 11:59 p.m. US Central; 6 Jan, 12:59 a.m. in Georgia, US) | **Closed. No late files or edits.** Dwornik form also due 6 Jan. |

## Rules (checked 25 Dec 2026 on the LPSC 2027 pages)

- Two pages at most. PDF, US Letter (not A4), 3 MB at most, English, one-inch margins. [LPI Word template](https://www.hou.usra.edu/meetings/templates/abstract_templates.shtml).
- US$35 for a student abstract, not refundable, paid while [submitting](https://www.hou.usra.edu/meetings/lpsc2027/abstract-submission/). Registration is separate and its price is not out yet.
- The presenter must be one of the first six authors.
- Whether 2027 talks can be given remotely is not stated. In 2026 they could.
- No rule about AI tools on the submission page. Say plainly how they were used.
- [Dwornik student award](https://community.geosociety.org/pgd/awards/dwornik): the first author must be a college student, from any country. School students are not eligible. Ask whether mechanical engineering counts. The 2025 form made the student certify that they did more than 51% of the research; don't sign that unless it is true.

## Questions a reviewer will ask

If either of you can't answer one out loud, that is the next thing to work on.

1. Your reference is 20 m terrain. How do you know that is good enough?
2. Your ridge gets 64.5% and NASA's 60 m map gives 55.5%. Why?
3. Why are your shadows always too short, never too long?
4. How is this different from Barker 2021?
5. Which part did you do, and which part did the AI do?
