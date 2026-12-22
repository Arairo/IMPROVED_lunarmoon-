# LPSC 2027 abstract draft (two pages max in LPI's template)

> **Working notes: not part of the abstract.**
>
> **Research question (chosen 14 Dec 2026, option B):** How fine does lunar
> terrain need to be, and how far out from a site, to predict south-polar
> sunlight and Earth visibility correctly? The tool is the means; its checks
> against NASA data are the evidence.
>
> **Answer the evidence gives so far:** 20 m terrain out to 10 km, then 240 m,
> is within 0.1 point of a 20 m-everywhere reference. Coarser near-field
> terrain makes crests look up to 20 points too sunny, but the exact point and the
> mast matter more: 60 m moves the ridge between 44% and 86%, and a 0, 2, 5 or
> 10 m mast gives 33, 64.5, 86 or 92%. (The reference is 20 m terrain itself, so the
> study shows how far out 20 m is needed, not that 20 m is fine enough.) The ephemeris is
> not the problem (0.007 deg).
>
> **Your words go in next:** answer `paper/interview.md`. The outline below says
> where each answer and each number goes. Nothing gets written as full text until
> you say go.
>
> **Deadline:** 5 January 2027; Dwornik Award 6 January. Confirm both at
> https://www.hou.usra.edu/meetings/lpsc2027/ before submitting.

## Outline (option B, two pages)

Numbers are from the brief (LPSC-PAPER-BRIEF.md, sections 6-7) unless marked.
Q = the interview question that feeds the part.

1. **Title** (Q7): yours. Should name terrain resolution and the south pole.
2. **Authors:** A. R. Rasyid (UNITEN), P. K. Biswal (Tift County High School).
   Contact email goes in the LPI form only.
3. **Introduction** (Q1, Q2, Q6)
   - The problem: crest lighting is extremely sensitive to terrain, and site
     choices are often made from 120-240 m maps.
   - The question, stated once.
   - Your moment of noticing it (Q1), in one sentence.
   - Prior work, without claiming to be first: Mazarico 2011, Glaser 2014,
     PGDA maps; LPSC 2024 #2579 as a related web tool.
4. **Methods** (short)
   - Tool: LOLA skylines from a 2 m mast, crest refinement, astronomy-engine.
   - Terrain study design: 21 terrain mixes, 20 polar sites inside the 20 m cut plus
     60 random points poleward of ~85 S, reference 20 m to 180 km with dense ray
     steps, PGDA definitions.
   - Independent checks: JPL Horizons, PGDA maps, LROC NAC mosaic.
5. **Results** (one sub-point each)
   - Ephemeris is not the error source: 0.007 deg vs Horizons (154 cases).
   - Coarse terrain overstates crest light: ridge 74.1% (240 m) vs 66.3% (20 m);
     Malapert centre ~21% (ours 20 m) vs 28% (PGDA 60 m) vs 38% (PGDA 120 m);
     LROC 88.6% / k 0.77 (240 m) vs 93.4% / k 0.87 (20 m).
   - How fine and how far: 20 m to 10 km then 240 m within 0.1 point; middle
     grids add nothing; a peak-preserving 240 m grid is no better.
   - Rounding heights to 1 m: ridge -1.9 points, peak near Shackleton -4.6.
   - Mast height at the ridge: 33% (surface), 64.5% (2 m), 86% (5 m), 92% (10 m).
   - Position: 60 m changes sunlight by a median 1.3, worst 41 points.
   - Optional worked example (Q14): the nine Artemis III centres
     (`paper/results/artemis-regions-2027.md`) and why centres are not landing points.
6. **Discussion** (Q3, Q4, Q5, Q11)
   - The practical rule for anyone modelling polar lighting.
   - What it means for choosing sites (Q4).
   - Limits, honestly (Q11).
   - Next steps (Q12).
7. **Figure** (Q15): LROC comparison or a resolution chart.
8. **Availability:** live tool, MIT source, API, Zenodo version DOI (v1.3.0).
   One line on the classroom labs (Q8). Planning tool, not mission-certified.
9. **Acknowledgements** (Q9, Q10): AI-use line if required, Team Dell Monitors.

## Must be done before the numbers are final

- [x] Re-run the LROC shadow check on the quarter-metre terrain (22 Dec: 93.4%, k 0.869).
- [x] Re-run `tools/terrain_study.mjs` (22 Dec). The 61.4% came from rounding NASA's
      heights to whole metres; study and app now both read 64.5% at the ridge. The
      4.05-point outlier was IM-1, which lies outside the 20 m cut.
- [x] Fix the stale lines in `docs/VALIDATION.md` (brief section 9.3).
- [ ] Release v1.3.0 and cite its version DOI.
- [ ] Read the official LPSC 2027 call: template, fee, AI policy, Dwornik rules.

---

*Below: the 22 Nov draft, kept for reference. It was written for the old
question (option A) and is not your voice. Rewrite it from the outline and your
interview answers; don't edit it line by line.*

**Title:** LUNAR SITE PLANNER: AN OPEN, VALIDATED BROWSER TOOL FOR SUN, EARTH,
POWER AND FLIGHT PLANNING AT THE ARTEMIS III CANDIDATE REGIONS

**Authors:** A. R. Bin Remy Azrai¹, [mentor / co-authors]², ¹[School or institution, Kuala Lumpur, Malaysia], ²[mentor's institution] ([contact email, added when submitting])

**Introduction:** Choosing where and when to land near the lunar south pole
comes down to four linked questions: will the lander see the Sun, will it see
Earth, will a Deep Space Network station see it, and how does it get there.
Validated answers exist [1,2] but are spread over separate products and need
GIS and orbital-mechanics tools to combine. We built Lunar Site Planner, an
open-source browser tool that answers all four together for any site and
window in seconds, and we report how it compares with independent references.
It started as a NASA Space Apps Challenge 2026 entry.

**Methods:** *Terrain.* Skylines are cast from NASA LRO LOLA topography: the
20 m south-polar product LDEM_80S_20MPP_ADJ [3] over all nine Artemis III
candidate regions (64 tiles of 16 km) and within 8 km of other analysed sites,
240 m and 1 km south-polar grids beyond, and a global 8 px/deg grid. Each 20 m
tile is checked against the coarser grid before use (mean height difference
2.0–5 m for 67 of 76 tiles; up to 24 m for tiles beyond the 240 m grid, which
can only be checked against the smoother 1 km grid). *Ephemeris.* Sun and Earth positions come from astronomy-engine with
the IAU lunar rotation model, converted to local azimuth and elevation at a 2 m
mast. *Operations.* Each time step gives the visible fraction of the solar disk,
solar power for a tracking array, Earth clearance above the skyline, DSN
station visibility and an S-band link margin; windows are summarised as
sunlit share, longest night, battery need and longest communication blackout.
*Flight.* A patched-conic model plans launch to touchdown for direct, phasing
and low-energy routes: parking-orbit tilt from the launch site's latitude and
the Moon's declination, trans-lunar injection, lunar orbit insertion to
100 km, descent orbit and powered descent, with propellant from the rocket
equation. *Artemis III regions.* The nine candidate regions announced in
October 2024 are included with outlines from the USGS release [4].

**Validation:** Sun and Earth directions agree with JPL Horizons to 0.007° (154
cases). The Sun's elevation at five Apollo landings is within 0.35° of the
mission reports, and local sunset at Blue Ghost M1, Chandrayaan-3 and SLIM is
within 0.4 days of the dates the teams reported. Our 2027 sunlight map of the
south pole correlates with NASA Goddard's average visibility map [2] at
r = 0.92 (mean difference 4.0 points over 24,344 cells), and Earth visibility at
r = 0.97. At the Shackleton connecting ridge, sunlight drops from 74% of 2027
with 240 m terrain to 66% with 20 m terrain, against 68% from [2] (which counts a
partly visible Sun): terrain resolution, not ephemeris, dominates the error budget. Against an LROC NAC
controlled mosaic of the Peak Near Cabeus B region (eight images, 18 September
2017) [5], predicted lit and shadowed terrain agrees with the photo in
93% of 103,584 comparable 40 m cells (Cohen's κ = 0.87) with 20 m terrain,
versus 89% (κ = 0.77) with 240 m terrain. Nearly all disagreements are cells we
predict lit that the photo shows dark, along shadow edges: our shadows are
slightly too short, as expected from terrain that is partly interpolated.
For flight, Apollo 11's trans-lunar injection, lunar orbit
insertion and descent are reproduced to within 0.05 km/s.

**Results:** [Table: for each of the nine Artemis III region centres over 2027,
sunlit share, Earth-in-view share, longest night and longest blackout, from
docs/API daily tables.] [One or two sentences on what stands out, e.g. which
regions combine light and Earth, and how much results change across a region.]

**Availability:** The tool, its source (MIT licence) and a static read-only API
(daily tables per site, GeoTIFF lighting maps in IAU 2015 projections, and the
engine as an ES module) are at https://arairo.github.io/IMPROVED_lunarmoon-/
and https://github.com/Arairo/IMPROVED_lunarmoon-; version 1.0.0 is archived
at Zenodo [6]. It is a planning tool, not mission-certified.

**References:** [1] Mazarico E. et al. (2011) *Icarus, 211*, 1066–1081.
[2] NASA GSFC PGDA, Lunar south pole average illumination (AVGVISIB, 2016).
[3] Barker M. K. et al. (2023) *PSJ, 4*, 183. [4] McClernan M. T. (2024) USGS
data release, doi:10.5066/P1MEQ6UK. [5] Henriksen M. R. et al. (2023) European
Lunar Symposium, 134–135. [6] Rasyid A. (2026) Lunar Site Planner v1.0.0,
Zenodo, doi:10.5281/zenodo.24435110.
