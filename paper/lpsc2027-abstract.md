# LPSC 2027 abstract draft (two pages max in LPI's template)

> **Working notes: not part of the abstract.**
>
> **Research question (as the draft stands):** Can an open browser tool built
> only on public LOLA terrain and a standard ephemeris reproduce NASA's
> reference lighting and Earth-visibility products, and real LROC shadows,
> closely enough for south-polar landing-site planning? What limits its
> accuracy?
>
> **Answer so far:** Yes: r = 0.92 against NASA PGDA sunlight and 93.5% agreement
> with an LROC shadow photo. Terrain resolution, not the ephemeris, dominates
> the error.
>
> **Still open:** the Results section (the nine Artemis III regions over 2027)
> adds a second question: how do the regions compare? Decide whether that
> stays as a short application of the tool or gets cut to keep the abstract
> on one question.
>
> **Deadline:** 5 January 2027 per the earlier notes; Dwornik Award 6 January.
> Check https://www.hou.usra.edu/meetings/lpsc2027/ before submitting.
>
> **Changed since the 22 Nov draft:** Shackleton ridge 64% -> 66% (VALIDATION.md,
> after the 7 Dec quarter-metre height change); resolved "TO CHECK" note removed.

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
