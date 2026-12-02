# Drive accuracy check

Generated 2026-12-02T12:35:19.538Z at commit `123911ad40c5` by `tools/drive_check.mjs` (GitHub workflow `drive-check.yml`). Machine-readable: [drive-check.json](drive-check.json).

The rover route planner (Professional mode, step 5) checked against NASA's own maps, which it does not use: the 20 m slope map and its error map (PGDA product 90, Barker et al. 2023) and the 60 m average-sunlight map (PGDA product 69). Test areas: ±16 km around 8 sites (a3-g2, a3-mm, a3-n1, faustini, haworth, nobile, peak-shackleton, ridge).

## 1. Slopes, cell for cell (20,428,832 cells of 20 m)

| | Result |
|---|---|
| Planner slope minus NASA slope | RMS 0.66°, bias 0.05°, 95% within 1.26° |
| Within NASA's own slope uncertainty | 53.4% of cells |
| Same formula on NASA's unrounded heights | RMS 0.35° (so the rest comes from the app's 1 m height rounding) |
| NASA says steeper than 20°, planner says passable | 4.24% of those cells (116,452 of 2,747,675); beyond NASA's error: 1.13% |
| NASA says steeper than 15°, planner says passable | 2.91% (193,091 of 6,645,275); beyond NASA's error: 0.89% |
| Planner says too steep, NASA says passable (20° / 15°) | 0.80% / 1.50% of all cells |

| Site | Cells | RMS | Bias | Within NASA error | Missed at 20° | Missed at 15° |
|---|---|---|---|---|---|---|
| a3-g2 | 2,553,604 | 0.67° | 0.06° | 48.3% | 10806/179990 | 25015/658897 |
| a3-mm | 2,553,604 | 0.65° | 0.04° | 54.1% | 19965/483700 | 22454/962813 |
| a3-n1 | 2,553,604 | 0.63° | 0.03° | 58.2% | 24482/761627 | 24471/1335101 |
| faustini | 2,553,604 | 0.65° | 0.06° | 56.7% | 19621/310334 | 33682/1068791 |
| haworth | 2,553,604 | 0.68° | 0.07° | 44.9% | 11904/194780 | 25512/638402 |
| nobile | 2,553,604 | 0.62° | 0.05° | 65.1% | 8429/135251 | 11562/395865 |
| peak-shackleton | 2,553,604 | 0.67° | 0.06° | 50.7% | 4559/140951 | 22926/513068 |
| ridge | 2,553,604 | 0.66° | 0.05° | 49.3% | 16686/541042 | 27469/1072338 |

## 2. Test routes on NASA's slope map (50 routes, 8,345 points)

Points steeper than the vehicle's limit on NASA's map: 0.17%; steeper by more than NASA's own slope error: 0.05% (4 of 50 routes have any such point). 6 test destinations were refused (no way through, or too steep to stop at), as the app would.

| Site | Vehicle | Bearing, distance | Length | Steepest: planner / NASA | Over limit (NASA) | Beyond NASA error | Wobble |
|---|---|---|---|---|---|---|---|
| a3-g2 | viper | 0°, 3 km | 3.88 km | 14.9° / 15.3° | 1.84% | 0.00% | medium (7/20 same line) |
| a3-g2 | viper | 120°, 3 km | 3.11 km | 15° / 14.6° | 0.00% | 0.00% | medium (10/20 same line) |
| a3-g2 | viper | 240°, 3 km | refused | | | | The destination is steeper than 15°, the limit for viper-class rover. Try a spot nearby. |
| a3-g2 | ltvCrew | 60°, 3 km | 3.02 km | 17.3° / 17.3° | 0.00% | 0.00% | high (20/20 same line) |
| a3-g2 | ltvCrew | 180°, 3 km | 3.07 km | 17.8° / 17.7° | 0.00% | 0.00% | high (20/20 same line) |
| a3-g2 | ltvCrew | 300°, 3 km | 3.07 km | 15.4° / 14.5° | 0.00% | 0.00% | high (18/20 same line) |
| a3-g2 | ltvCrew | 30°, 10 km | 10.16 km | 17.7° / 19.7° | 0.00% | 0.00% | high (19/20 same line) |
| a3-mm | viper | 0°, 3 km | 3.21 km | 14.7° / 14° | 0.00% | 0.00% | medium (11/20 same line) |
| a3-mm | viper | 120°, 3 km | 3.15 km | 14.1° / 14° | 0.00% | 0.00% | high (20/20 same line) |
| a3-mm | viper | 240°, 3 km | 3.01 km | 10.5° / 11.3° | 0.00% | 0.00% | high (20/20 same line) |
| a3-mm | ltvCrew | 60°, 3 km | 3.13 km | 15.2° / 15.9° | 0.00% | 0.00% | high (20/20 same line) |
| a3-mm | ltvCrew | 180°, 3 km | 3.07 km | 19.5° / 19.9° | 0.00% | 0.00% | high (18/20 same line) |
| a3-mm | ltvCrew | 300°, 3 km | 3.22 km | 13° / 13.2° | 0.00% | 0.00% | high (18/20 same line) |
| a3-mm | ltvCrew | 30°, 10 km | 10.24 km | 14.5° / 15.5° | 0.00% | 0.00% | high (20/20 same line) |
| a3-n1 | viper | 0°, 3 km | refused | | | | The landing spot itself is steeper than 15°. |
| a3-n1 | viper | 120°, 3 km | refused | | | | The landing spot itself is steeper than 15°. |
| a3-n1 | viper | 240°, 3 km | refused | | | | The landing spot itself is steeper than 15°. |
| a3-n1 | ltvCrew | 60°, 3 km | 3.47 km | 19.9° / 20.2° | 0.60% | 0.00% | medium (3/20 same line) |
| a3-n1 | ltvCrew | 180°, 3 km | 3.35 km | 16.1° / 16.3° | 0.00% | 0.00% | medium (10/20 same line) |
| a3-n1 | ltvCrew | 300°, 3 km | 3.07 km | 16.4° / 16.3° | 0.00% | 0.00% | medium (14/20 same line) |
| a3-n1 | ltvCrew | 30°, 10 km | refused | | | | The destination is steeper than 20°, the limit for crewed rover with astronauts (ltv). Try a spot nearby. |
| faustini | viper | 0°, 3 km | 3.09 km | 11.1° / 10.5° | 0.00% | 0.00% | high (18/20 same line) |
| faustini | viper | 120°, 3 km | 3.20 km | 10.1° / 10.5° | 0.00% | 0.00% | high (20/20 same line) |
| faustini | viper | 240°, 3 km | 3.10 km | 8.6° / 9.8° | 0.00% | 0.00% | high (18/20 same line) |
| faustini | ltvCrew | 60°, 3 km | 3.63 km | 10.6° / 9.8° | 0.00% | 0.00% | high (20/20 same line) |
| faustini | ltvCrew | 180°, 3 km | 3.03 km | 7.5° / 7.9° | 0.00% | 0.00% | high (20/20 same line) |
| faustini | ltvCrew | 300°, 3 km | 3.01 km | 10° / 10.3° | 0.00% | 0.00% | high (20/20 same line) |
| faustini | ltvCrew | 30°, 10 km | 10.47 km | 18.4° / 19.6° | 0.00% | 0.00% | medium (8/20 same line) |
| haworth | viper | 0°, 3 km | 3.09 km | 11.9° / 12.2° | 0.00% | 0.00% | high (19/20 same line) |
| haworth | viper | 120°, 3 km | 3.25 km | 7.2° / 6° | 0.00% | 0.00% | medium (15/20 same line) |
| haworth | viper | 240°, 3 km | 3.00 km | 6.7° / 6.9° | 0.00% | 0.00% | high (20/20 same line) |
| haworth | ltvCrew | 60°, 3 km | 3.00 km | 7.1° / 6.3° | 0.00% | 0.00% | high (19/20 same line) |
| haworth | ltvCrew | 180°, 3 km | 3.07 km | 8.9° / 8.9° | 0.00% | 0.00% | high (20/20 same line) |
| haworth | ltvCrew | 300°, 3 km | 3.00 km | 7.6° / 8.2° | 0.00% | 0.00% | high (20/20 same line) |
| haworth | ltvCrew | 30°, 10 km | 10.04 km | 11.4° / 12.2° | 0.00% | 0.00% | high (20/20 same line) |
| nobile | viper | 0°, 3 km | 3.15 km | 12.4° / 12.8° | 0.00% | 0.00% | medium (9/20 same line) |
| nobile | viper | 120°, 3 km | 3.12 km | 13.3° / 14.3° | 0.00% | 0.00% | medium (7/20 same line) |
| nobile | viper | 240°, 3 km | 3.37 km | 11.6° / 12.4° | 0.00% | 0.00% | high (16/20 same line) |
| nobile | ltvCrew | 60°, 3 km | 3.16 km | 14.6° / 14.6° | 0.00% | 0.00% | medium (13/20 same line) |
| nobile | ltvCrew | 180°, 3 km | 3.03 km | 11.2° / 10.7° | 0.00% | 0.00% | high (20/20 same line) |
| nobile | ltvCrew | 300°, 3 km | 3.03 km | 15.2° / 14.9° | 0.00% | 0.00% | high (20/20 same line) |
| nobile | ltvCrew | 30°, 10 km | 10.26 km | 13.3° / 14.1° | 0.00% | 0.00% | high (20/20 same line) |
| peak-shackleton | viper | 0°, 3 km | 3.07 km | 11.9° / 12° | 0.00% | 0.00% | medium (9/20 same line) |
| peak-shackleton | viper | 120°, 3 km | 3.06 km | 12.9° / 13° | 0.00% | 0.00% | high (20/20 same line) |
| peak-shackleton | viper | 240°, 3 km | 3.46 km | 14.8° / 15° | 0.00% | 0.00% | medium (15/20 same line) |
| peak-shackleton | ltvCrew | 60°, 3 km | 3.02 km | 13.3° / 13.1° | 0.00% | 0.00% | high (20/20 same line) |
| peak-shackleton | ltvCrew | 180°, 3 km | 3.05 km | 12.9° / 13° | 0.00% | 0.00% | high (20/20 same line) |
| peak-shackleton | ltvCrew | 300°, 3 km | 4.57 km | 20° / 20.4° | 2.45% | 0.49% | medium (3/20 same line) |
| peak-shackleton | ltvCrew | 30°, 10 km | 10.44 km | 14.4° / 13.8° | 0.00% | 0.00% | medium (14/20 same line) |
| ridge | viper | 0°, 3 km | 3.36 km | 15° / 15.6° | 0.64% | 0.64% | medium (11/20 same line) |
| ridge | viper | 120°, 3 km | refused | | | | No way through: every path is steeper than 15° somewhere. Try another destination or vehicle. |
| ridge | viper | 240°, 3 km | 3.24 km | 14.8° / 15.3° | 0.66% | 0.00% | high (18/20 same line) |
| ridge | ltvCrew | 60°, 3 km | 3.14 km | 19.9° / 19.9° | 0.00% | 0.00% | medium (6/20 same line) |
| ridge | ltvCrew | 180°, 3 km | 3.42 km | 19.5° / 20.4° | 1.23% | 0.61% | medium (11/20 same line) |
| ridge | ltvCrew | 300°, 3 km | 3.08 km | 14.1° / 13.8° | 0.00% | 0.00% | high (19/20 same line) |
| ridge | ltvCrew | 30°, 10 km | 11.49 km | 19.2° / 20.7° | 0.36% | 0.36% | high (18/20 same line) |

## 3. Sunlight along the routes vs NASA PGDA (261 checkpoints)

Average Sun visibility over an 18.6-year cycle at the checkpoints of the 3 km VIPER-class routes (every 250 m): r = 0.976, mean |difference| 2.1 points (median 1.2, 90% within 5.6), ours 26.2% vs NASA 25.5% on average. NASA's map is 60 m (3x3 median used, as for the sites in pgda.json); the app uses 20 m terrain near each point, so single points on ridges can differ a lot (see terrain-study.md).

## 4. Wobble test

Each re-plan nudges the terrain by NASA's height error (smooth over 60 m). Is the nudge the right size? The slope change it causes, against NASA's slope uncertainty:

| Site | Slope change from one nudge (RMS) | NASA slope error (median) | Height error, 20 m map (median) | Same, 400 m grid in the app |
|---|---|---|---|---|
| a3-g2 | 0.28° | 0.41° | 0.19 m | 0.2 m |
| a3-mm | 0.34° | 0.46° | 0.2 m | 0.3 m |
| a3-n1 | 0.38° | 0.49° | 0.22 m | 0.3 m |
| faustini | 0.39° | 0.49° | 0.23 m | 0.3 m |
| haworth | 0.26° | 0.39° | 0.19 m | 0.2 m |
| nobile | 0.49° | 0.57° | 0.31 m | 0.4 m |
| peak-shackleton | 0.33° | 0.43° | 0.2 m | 0.25 m |
| ridge | 0.29° | 0.41° | 0.19 m | 0.2 m |

Wobble results for the test routes: 32 high, 18 medium, 0 low.

## What this does not check

- Rocks, small craters and steps smaller than about 20–40 m: not in any 20 m map, NASA's included.
- Soil strength, wheel slip and how a real rover handles a slope: the vehicle limits are published design values (docs/research/notes/traverse_constraints.md).
- Driving speeds: planning values, not measurements.
- That anyone could drive these routes: no rover has driven there. This compares the planner with NASA's maps, the best reference that exists.
