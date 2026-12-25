# LPSC 2027 abstract: working notes

Facts, rules and decisions only. The abstract itself is written by Ammar and
Pratyush, from the answers in `paper/interview.md`. (The Claude-written draft of
22 Nov was removed on 25 Dec; it is still in the Git history.)

## Rules (checked 25 Dec 2026 on the LPSC 2027 pages)

- Deadline **5 January 2027, 11:59 p.m. US Central = 6 January, 1:59 p.m. in Malaysia**. No late or revised abstracts.
- Two pages at most, everything included. PDF, US Letter (not A4), 3 MB at most, English, one-inch margins. Use the LPI Word template.
- US$35 for a student abstract, not refundable, paid while submitting. Registration is separate.
- The presenter must be among the first six authors.
- Posters are in person only. Whether 2027 talks can be given remotely is not stated (in 2026 they could). Ask LPI.
- The submission page has no rule about AI tools. Say plainly how they were used.
- Dwornik student award: form due 6 January; the first author must be a college student, from any country. School students are not eligible. The 2025 form asked the student to certify that they did more than 51% of the research.

## The question

**How close to a site does terrain have to be sharp to predict its sunlight?**

What was wrong with the earlier version ("20 m out to 10 km, then 240 m"):
`tools/terrain_study.mjs` never tried a radius under 3 km, and 3 km already did as
well as 10 km. So 10 km is enough, but nothing shows it is needed. A scratch run on
25 Dec (not a record, not in the repo) suggests the real limit is a few hundred
metres. It has to be run properly before any number goes in.

And the reference is itself 20 m terrain, much of it interpolated between laser
tracks, so the study can say how **far out** 20 m matters, not whether 20 m is
**fine enough**. NASA's 5 m site grids (PGDA product 78) could test that.

## Prior work to be honest about

- Barker et al. 2021, doi:10.1016/j.pss.2020.105119: height errors to illumination at four sites with 100 random terrains; says terrain from tens of metres to about 1 km away dominates. **Closest to this work. Read it first.**
- Gläser et al. 2014, doi:10.1016/j.icarus.2014.08.013: illumination at the connecting ridge at 0, 2 and 10 m; discusses data resolution.
- Mazarico et al. 2011, doi:10.1016/j.icarus.2010.10.030: the horizon method and the 240 m maps.
- Barker et al. 2023, doi:10.3847/PSJ/acf3e1: the 20 m terrain used here.
- Bertone et al. 2026, doi:10.3847/PSJ/ae5b70: 5 m terrain from photos for 13 Artemis regions.

## Numbers that are safe to use (from `docs/validation/`)

- Sun and Earth directions: worst 0.007° against JPL Horizons, 154 cases.
- Connecting ridge, 18.6-year average, 2 m mast: 64.5% with 20 m terrain, 73.8 / 77.0 / 73.3% with 60 / 120 / 240 m.
- Same point, mast 0.1 / 2 / 5 / 10 m: 33.2 / 64.5 / 86.5 / 92.0%.
- Same point moved 60 m in eight directions: 44.3 to 85.7%.
- Shadows against LROC photos: 93.4% of 103,589 cells with 20 m, 88.6% with 240 m. One region, one day.

## To fix or explain before submitting

- [ ] Add radii of 0.1, 0.2, 0.3, 0.5, 1 and 2 km to `VARIANTS` in `tools/terrain_study.mjs` and re-run the workflow.
- [ ] Report lit points separately. 23 of the 80 points almost never see the Sun, which pulls every median to zero.
- [ ] Run the 60 m move and the mast heights at the random points too, not only at the 20 chosen sites.
- [ ] Explain why the ridge reads 64.5% here and 55.5% on NASA's 60 m map. A reviewer will ask.
- [ ] Explain why every LROC miss is a dark cell we call lit (12.0% of dark cells, 0% of lit ones).
- [ ] Release v1.3.0 and cite that version's DOI.
- [ ] Decide who presents, where, and which topic.
