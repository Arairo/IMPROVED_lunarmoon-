# Terrain resolution study

Generated 2026-12-22T09:49:46.716Z by tools/terrain_study.mjs (commit c1f9770).

Skylines (0.5 deg azimuth steps, 2 m mast) from NASA PGDA LDEM_80S_20MPP_ADJ cut to +-180 km and block-averaged copies of it, in distance bands from the observer; beyond 180 km the app's 1 km polar grid and whole-Moon grid. Reference: 20 m everywhere, ray steps 0.3% of distance (the app uses 1.5%). Shares as NASA PGDA AVGVISIB: visible fraction of the Sun's disk, Earth when any of its disk is above the skyline, 18.6-year cycle from 2009.

Differences are in percentage points of the sunlight (or Earth-in-view) share, against the reference.

The reference stores heights in 0.25 m steps. Not counted in the statistics, because they lie outside the 20 m mosaic: a3-cb, im1.

| Variant | Terrain | Sites: sun median / max | Random points: sun median / 90% / max | Earth max (sites / points) | Sites vs PGDA 60 m: median / max |
|---|---|---|---|---|---|
| shipped | tiles, then sp_fine | 0 / 0.01 | 0 / 0.01 / 0.04 | 0.05 / 0.01 | 1.09 / 9 |
| shippedCustom | tiles near the point, then sp_fine | - / - | 0.01 / 0.05 / 2.43 | - / 20.77 | - / - |
| near10 | m20 to 10 km, then sp_fine | 0.01 / 0.08 | 0.01 / 0.05 / 0.08 | 0.19 / 0.07 | 1.1 / 9.04 |
| near20 | m20 to 20 km, then sp_fine | 0 / 0.07 | 0.01 / 0.03 / 0.04 | 0.09 / 0.07 | 1.08 / 9.04 |
| near30 | m20 to 30 km, then sp_fine | 0 / 0.06 | 0.01 / 0.02 / 0.04 | 0.05 / 0.07 | 1.09 / 9.01 |
| tiles_m60 | tiles, then m60 | 0 / 0.01 | 0 / 0 / 0.02 | 0.01 / 0.01 | 1.09 / 9 |
| tiles_m120 | tiles, then m120 | 0 / 0.01 | 0 / 0 / 0.02 | 0.02 / 0.01 | 1.09 / 9 |
| tiles_m240 | tiles, then m240 | 0 / 0.01 | 0 / 0.01 / 0.05 | 0.06 / 0.01 | 1.09 / 9 |
| tiles_m240max | tiles, then m240max | 0 / 0.03 | 0 / 0.04 / 0.12 | 0.4 / 0.09 | 1.09 / 9 |
| near5_m60 | m20 to 5 km, then m60 | 0 / 0.02 | 0 / 0.02 / 0.02 | 0.06 / 0.06 | 1.08 / 9.01 |
| near10_m60 | m20 to 10 km, then m60 | 0 / 0.02 | 0 / 0.01 / 0.02 | 0.05 / 0.03 | 1.08 / 9.01 |
| near10_m120 | m20 to 10 km, then m120 | 0 / 0.03 | 0.01 / 0.02 / 0.03 | 0.11 / 0.05 | 1.08 / 9.02 |
| near10_m40_30_m120 | m20 to 10 km, then m40 to 30 km, then m120 | 0 / 0.03 | 0 / 0.01 / 0.02 | 0.02 / 0.03 | 1.08 / 9.01 |
| near3_m60_50_m240 | m20 to 3 km, then m60 to 50 km, then m240 | 0 / 0.04 | 0.01 / 0.03 / 0.05 | 0.06 / 0.1 | 1.09 / 9.01 |
| near10_m60_50_m240 | m20 to 10 km, then m60 to 50 km, then m240 | 0 / 0.03 | 0.01 / 0.02 / 0.04 | 0.05 / 0.03 | 1.08 / 9.01 |
| near10_m120max | m20 to 10 km, then m120max | 0.01 / 0.09 | 0.02 / 0.1 / 0.13 | 0.36 / 0.95 | 1.15 / 8.98 |
| all60 | m60 | 0.04 / 13.5 | 0.03 / 0.34 / 2.71 | 3.23 / 2.15 | 0.97 / 21.99 |
| all120 | m120 | 0.14 / 15.32 | 0.05 / 0.56 / 7.2 | 7.53 / 5.11 | 0.99 / 22.26 |
| all240 | m240 | 0.4 / 19.76 | 0.15 / 2.18 / 11.97 | 8.69 / 20.74 | 1.21 / 20.99 |
| m20_whole_metres | m20 rounded to 1 m | 0.03 / 4.63 | 0.01 / 0.13 / 0.5 | 2.7 / 2.03 | 1.09 / 7.44 |
| m20_appSteps | m20 | 0 / 0.01 | 0 / 0 / 0.01 | 0.01 / 0.01 | 1.09 / 9 |
| reference | 20 m to 180 km, dense steps | 0 | 0 | 0 | 1.09 / 9 |

Moving a site 60 m changes its sunlight share by a median 1.26 points (worst 41.4).

## Download size if shipped as 16 km packed tiles

| Grid | Average tile | Whole +-180 km | A 50 km disc |
|---|---|---|---|
| m20 | 355 KB | 175 MB | 10.6 MB |
| m40 | 118 KB | 58 MB | 3.5 MB |
| m60 | 62 KB | 30 MB | 1.8 MB |
| m120 | 20 KB | 10 MB | 0.6 MB |
| m240 | 6 KB | 3 MB | 0.2 MB |

## Sites

| Site | Reference sun / Earth | Shipped | near10_m60 | PGDA 60 m | At the surface | 60 m away |
|---|---|---|---|---|---|---|
| a3-cb | 33.84 / 30.47 | 32.5 (-1.34) | 33.84 (+0) | - | 33.19 | 33.59-54.63 |
| a3-hw | 10.17 / 44.08 | 10.18 (+0) | 10.18 (+0) | 9.1 | 2.76 | 6.24-13.84 |
| a3-ma | 20.62 / 52.45 | 20.62 (+0.01) | 20.62 (+0.01) | 27.9 | 11.21 | 5.14-38.12 |
| a3-mp | 24.42 / 66.21 | 24.42 (+0) | 24.42 (+0) | 25.6 | 22.63 | 19.89-25.99 |
| a3-mm | 20.32 / 41.96 | 20.31 (+0) | 20.31 (+0) | 21.7 | 17.5 | 16.49-23.06 |
| a3-n1 | 30 / 35.78 | 30 (+0) | 30 (+0) | 28.6 | 29.37 | 29-31.25 |
| a3-n2 | 41.01 / 68.89 | 41.02 (+0) | 41.02 (+0) | - | 40.22 | 40.19-41.45 |
| a3-g2 | 36.07 / 54.86 | 36.07 (+0) | 36.08 (+0) | 37.2 | 35.8 | 35.59-36.11 |
| a3-sp | 1.9 / 41.44 | 1.89 (+0) | 1.9 (+0) | 2.9 | 1.75 | 1.69-2.06 |
| ridge | 64.5 / 47.93 | 64.5 (+0) | 64.51 (+0) | 55.5 | 33.16 | 44.32-85.72 |
| peak-shackleton | 64.09 / 57.14 | 64.09 (+0.01) | 64.1 (+0.02) | 55.6 | 28.85 | 43.27-84.22 |
| shackleton | 0 / 0 | 0 (+0) | 0 (+0) | 0 | 0 | 0-0 |
| best-1 | 63.52 / 61.24 | 63.53 (+0) | 63.54 (+0.01) | 59.4 | 45.1 | 52.45-74.44 |
| best-2 | 49.37 / 53.46 | 49.37 (+0) | 49.38 (+0.01) | 50 | 44.07 | 43.06-69.72 |
| degerlache | 0.02 / 0 | 0.02 (+0) | 0.02 (+0) | 0.1 | 0.02 | 0.01-0.02 |
| shoemaker | 0 / 24.23 | 0 (+0) | 0 (+0) | 0 | 0 | 0-0 |
| haworth | 0 / 0.77 | 0 (+0) | 0 (+0) | 0 | 0 | 0-0 |
| faustini | 0 / 1.7 | 0 (+0) | 0 (+0) | 0 | 0 | 0-0 |
| nobile | 34.45 / 29.85 | 34.46 (+0) | 34.46 (+0) | 35.7 | 34.44 | 34.42-34.49 |
| lcross | 0 / 18.64 | 0 (+0) | 0 (+0) | 0 | 0 | 0-0 |
| im1 | 42.89 / 100 | 38.83 (-4.06) | 42.89 (+0) | - | 42.73 | 42.64-43.17 |
| im2 | 45.31 / 93.63 | 45.31 (+0) | 45.32 (+0.01) | 46.4 | 44.76 | 44.68-45.51 |

## What moves the answer at each site

Sunlight share, %. One thing changes per column; everything else is as in the reference (20 m terrain, 2 m mast).

| Site | Reference | 60 m grid | 120 m grid | 240 m grid | Heights rounded to 1 m | 60 m away | Mast 0.1 m | Mast 5 m | Mast 10 m |
|---|---|---|---|---|---|---|---|---|---|
| a3-hw | 10.17 | 11.35 | 12.04 | 12.31 | 9.21 | 6.24-13.84 | 2.76 | 15.21 | 19.48 |
| a3-ma | 20.62 | 23.11 | 35.94 | 40.37 | 20.46 | 5.14-38.12 | 11.21 | 33.6 | 45.05 |
| a3-mp | 24.42 | 24.92 | 25.77 | 26.81 | 24.47 | 19.89-25.99 | 22.63 | 26.02 | 27.96 |
| a3-mm | 20.32 | 21.16 | 23.62 | 30.53 | 20.61 | 16.49-23.06 | 17.5 | 25.96 | 37.32 |
| a3-n1 | 30 | 30.04 | 30.06 | 29.94 | 30 | 29-31.25 | 29.37 | 30.32 | 30.89 |
| a3-n2 | 41.01 | 40.96 | 40.93 | 40.6 | 40.96 | 40.19-41.45 | 40.22 | 41.64 | 42.54 |
| a3-g2 | 36.07 | 36.06 | 36.21 | 36.47 | 36.04 | 35.59-36.11 | 35.8 | 36.41 | 36.74 |
| a3-sp | 1.9 | 1.93 | 2 | 2.22 | 1.87 | 1.69-2.06 | 1.75 | 2.16 | 2.67 |
| ridge | 64.5 | 73.75 | 76.99 | 73.3 | 62.6 | 44.32-85.72 | 33.16 | 86.46 | 92.01 |
| peak-shackleton | 64.09 | 77.59 | 77.86 | 76.59 | 59.45 | 43.27-84.22 | 28.85 | 84.81 | 84.89 |
| shackleton | 0 | 0 | 0 | 0 | 0 | 0-0 | 0 | 0 | 0 |
| best-1 | 63.52 | 65.85 | 62.26 | 66.6 | 63.41 | 52.45-74.44 | 45.1 | 75.6 | 77.91 |
| best-2 | 49.37 | 49.73 | 48.87 | 52.47 | 49.63 | 43.06-69.72 | 44.07 | 60.37 | 73.56 |
| degerlache | 0.02 | 0.02 | 0.02 | 0.02 | 0.02 | 0.01-0.02 | 0.02 | 0.02 | 0.02 |
| shoemaker | 0 | 0 | 0 | 0 | 0 | 0-0 | 0 | 0 | 0 |
| haworth | 0 | 0 | 0 | 0 | 0 | 0-0 | 0 | 0 | 0 |
| faustini | 0 | 0 | 0 | 0 | 0 | 0-0 | 0 | 0 | 0 |
| nobile | 34.45 | 34.46 | 34.46 | 34.47 | 34.45 | 34.42-34.49 | 34.44 | 34.47 | 34.51 |
| lcross | 0 | 0 | 0 | 0 | 0 | 0-0 | 0 | 0 | 0 |
| im2 | 45.31 | 45.3 | 45.5 | 45.7 | 45.31 | 44.68-45.51 | 44.76 | 45.98 | 46.67 |
