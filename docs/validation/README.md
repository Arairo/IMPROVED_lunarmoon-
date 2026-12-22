# Validation records

One JSON file per check, in a small shared format (second audit, section 6.2), so a
result can be traced to the code and data it came from:

| Field | Meaning |
|---|---|
| `schemaVersion` | Format version (1) |
| `kind` | What is checked (astronomy, terrain shadows, …) |
| `applicationCommit` | Git commit that produced the numbers, or `"not recorded"` for older runs |
| `datasetVersion` | SHA-256 of `public/data/manifest.json` (which lists every data file's checksum) |
| `validationDateUtc` | When the comparison was made |
| `reference` | The independent source, with product names and versions |
| `caseCount`, `sites`, `dates` | What was compared |
| `configuration` | Settings that affect the result (mast height, criteria, thresholds) |
| `metrics` | Error distributions (median, 95th percentile, maximum), not just a headline |
| `failedCases` | Every case outside the stated limit; an empty list means none |

| File | Check | Made by |
|---|---|---|
| `jpl-horizons.json` | Sun and Earth azimuth/elevation vs NASA JPL Horizons (154 cases) | `node tools/validation_records.mjs` (recomputed with the current code from stored JPL values) |
| `pgda.json` | Sunlight / Earth-visibility maps and sites vs NASA GSFC PGDA | same, from `public/data/pgda_check.json` (PGDA workflow) |
| `lroc.json` | Lit / shadowed pixels vs LROC photographs | same, from `public/data/lroc_check.json` (LROC workflow) |
| `azimuth-resolution.json` | Skyline sampling: 2°, 1°, 0.5° and shipped vs a 0.25° reference | `node tools/azimuth_resolution.mjs` |
| `drive-check.json` (+ `drive-check.md`) | Rover route planner vs NASA's 20 m slope map and its error maps, test routes on it, route sunlight vs PGDA's 60 m map, wobble-test calibration (8 south-polar sites) | Drive accuracy check workflow (`tools/drive_check_fetch.py`, `tools/drive_check.mjs`) |
| `terrain-study.json` (+ `terrain-study.md`) | Terrain resolution by distance band (20 m to 3/10/20/30 km, 40–240 m middle grids) vs 20 m everywhere, plus whole-metre rounding, mast height and a 60 m shift, at 22 sites and 60 random points near the pole | Terrain resolution study workflow (`tools/pgda_mosaic.py`, `tools/terrain_study.mjs`) |

Each record covers only what it says: the JPL check validates celestial positions at
those sites and times, not terrain, power or radio. See `docs/VALIDATION.md` for the
discussion. Re-run them when the model, a reference frame, the terrain or the data
pipeline changes.
