#!/usr/bin/env python3
"""Fetch what the Drive accuracy check (tools/drive_check.mjs) compares against, and
NASA's height-error map for the app's wobble test. Runs in GitHub Actions (the dev
sandbox can't reach NASA); reads windows of NASA's cloud-optimised GeoTIFFs directly.

  python3 tools/drive_check_fetch.py OUT_DIR

All from NASA GSFC PGDA product 90 (Barker et al. 2023), on the same 20 m south-polar
stereographic grid as the app's terrain tiles (LDEM_80S_20MPP_ADJ):
  LDSM_80S_20MPP_ADJ       slope (degrees), NASA's own
  LDSM_80S_20MPP_ADJ_ERR   slope uncertainty
  LDEM_80S_20MPP_ADJ       height (float; the app's tiles are the same heights rounded to 1 m)
  LDEM_80S_20MPP_ADJ_ERR   height uncertainty
and PGDA product 69's 60 m average Sun visibility (AVGVISIB_85S_060M_201608).

Writes to OUT_DIR, for each test site (+-HALF around it):
  <id>.json                                  window position and file info
  <id>_slope.f32 / _slopeerr / _dem / _demerr  float32, row 0 at +y (north-up), NaN = no data
  <id>_sun60.f32 (+ geotransform in <id>.json)
and for the app:
  public/data/sp_height_err.u8z + .json       height error on a 400 m grid out to
                                              172 km from the pole: uint8, 0.1 m units,
                                              255 = no data, gzip
"""
import gzip, json, math, os, sys, time
import numpy as np
from osgeo import gdal

gdal.UseExceptions()
gdal.SetConfigOption('GDAL_HTTP_MAX_RETRY', '6')
gdal.SetConfigOption('GDAL_HTTP_RETRY_DELAY', '3')
gdal.SetConfigOption('CPL_VSIL_CURL_ALLOWED_EXTENSIONS', '.TIF,.tif')
gdal.SetConfigOption('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')

B = 'https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/'
PRODUCTS = {
    'slope': B + 'LDSM_80S_20MPP_ADJ.TIF',
    'slopeerr': B + 'LDSM_80S_20MPP_ADJ_ERR.TIF',
    'dem': B + 'LDEM_80S_20MPP_ADJ.TIF',
    'demerr': B + 'LDEM_80S_20MPP_ADJ_ERR.TIF',
}
SUN60 = 'https://pgda.gsfc.nasa.gov/data/MoonIllumination/AVGVISIB_85S_060M_201608.TIF'
R = 1737400.0
HALF = 16000.0  # metres around each site
# Test sites: NASA's Artemis III candidate regions and well-known polar sites, chosen to
# cover ridges, crater rims and plains (ids from src/data/sites.json).
SITE_IDS = ['ridge', 'peak-shackleton', 'haworth', 'a3-mm', 'a3-n1', 'a3-g2', 'nobile', 'faustini']
ERR_HALF, ERR_CELL = 172000.0, 400.0

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
sites = {s['id']: s for s in json.load(open(os.path.join(root, 'src', 'data', 'sites.json')))}


def xy(lat, lon):
    rho = 2 * R * math.tan(math.pi / 4 + math.radians(lat) / 2)
    return rho * math.sin(math.radians(lon)), rho * math.cos(math.radians(lon))


def opened(url):
    for attempt in range(6):
        try:
            return gdal.Open('/vsicurl/' + url)
        except RuntimeError as e:
            print(f'open failed ({attempt + 1}/6): {str(e)[:160]}', flush=True)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError('could not open ' + url)


def read(ds, x0, y0, nx, ny):
    """Pixels [x0, x0+nx) x [y0, y0+ny) as float32 with NaN for no data (clipped to the file)."""
    a = np.full((ny, nx), np.nan, dtype=np.float32)
    xs0, ys0 = max(0, x0), max(0, y0)
    xs1, ys1 = min(ds.RasterXSize, x0 + nx), min(ds.RasterYSize, y0 + ny)
    if xs1 <= xs0 or ys1 <= ys0:
        return a
    b = ds.GetRasterBand(1)
    for attempt in range(6):
        try:
            v = b.ReadAsArray(xs0, ys0, xs1 - xs0, ys1 - ys0)
            if v is not None:
                break
        except RuntimeError as e:
            print(f'read failed ({attempt + 1}/6): {str(e)[:160]}', flush=True)
        time.sleep(3 * (attempt + 1))
    else:
        raise RuntimeError('window read kept failing')
    v = v.astype(np.float32)
    nd = b.GetNoDataValue()
    if nd is not None and not math.isnan(nd):
        v[v == nd] = np.nan
    v = v * (b.GetScale() or 1) + (b.GetOffset() or 0)
    a[ys0 - y0:ys1 - y0, xs0 - x0:xs1 - x0] = v
    return a


def describe(ds):
    b = ds.GetRasterBand(1)
    return {'size': [ds.RasterXSize, ds.RasterYSize], 'geotransform': ds.GetGeoTransform(), 'noData': None if b.GetNoDataValue() is None or math.isnan(b.GetNoDataValue()) else b.GetNoDataValue(),
            'dtype': gdal.GetDataTypeName(b.DataType), 'scale': b.GetScale(), 'offset': b.GetOffset(), 'units': b.GetUnitType() or None, 'description': b.GetDescription() or None}


files = {k: opened(u) for k, u in PRODUCTS.items()}
info = {k: describe(d) for k, d in files.items()}
for k, v in info.items():
    print(k, json.dumps(v), flush=True)
gt = info['dem']['geotransform']
for k, v in info.items():
    if v['geotransform'] != gt or v['size'] != info['dem']['size']:
        sys.exit(f'{k} is not on the same grid as the terrain: {v["geotransform"]} {v["size"]}')
unit = 1000.0 if abs(gt[1]) < 5 else 1.0
cell = abs(gt[1]) * unit
sun_ds = opened(SUN60)
sun_info = describe(sun_ds)
print('sun60', json.dumps(sun_info), flush=True)

for sid in SITE_IDS:
    s = sites[sid]
    x, y = xy(s['lat'], s['lon'])
    n = int(round(2 * HALF / cell))
    # Pixel window on the 20 m grid; edges on pixel edges, like the app's tiles.
    px0 = int(round(((x - HALF) / unit - gt[0]) / gt[1]))
    py0 = int(round(((y + HALF) / unit - gt[3]) / gt[5]))
    meta = {'id': sid, 'lat': s['lat'], 'lon': s['lon'], 'siteX': x, 'siteY': y, 'n': n, 'cell': cell,
            'x0': (gt[0] + px0 * gt[1]) * unit, 'yTop': (gt[3] + py0 * gt[5]) * unit,
            'rowOrder': 'row 0 at +y (north-up), column 0 at -x', 'products': PRODUCTS}
    t = time.time()
    for k, ds in files.items():
        a = read(ds, px0, py0, n, n)
        a.tofile(os.path.join(out, f'{sid}_{k}.f32'))
        meta[k] = {'valid': int(np.isfinite(a).sum()), 'min': float(np.nanmin(a)) if np.isfinite(a).any() else None,
                   'median': float(np.nanmedian(a)) if np.isfinite(a).any() else None, 'max': float(np.nanmax(a)) if np.isfinite(a).any() else None}
    # 60 m Sun visibility around the site
    sg = sun_info['geotransform']
    su = 1000.0 if abs(sg[1]) < 5 else 1.0
    sn = int(round(2 * HALF / (abs(sg[1]) * su)))
    sx0 = int(round(((x - HALF) / su - sg[0]) / sg[1]))
    sy0 = int(round(((y + HALF) / su - sg[3]) / sg[5]))
    a = read(sun_ds, sx0, sy0, sn, sn)
    a.tofile(os.path.join(out, f'{sid}_sun60.f32'))
    meta['sun60'] = {'n': sn, 'cell': abs(sg[1]) * su, 'x0': (sg[0] + sx0 * sg[1]) * su, 'yTop': (sg[3] + sy0 * sg[5]) * su,
                     'max': float(np.nanmax(a)) if np.isfinite(a).any() else None, 'url': SUN60}
    json.dump(meta, open(os.path.join(out, f'{sid}.json'), 'w'), indent=1)
    print(f'{sid}: {n}x{n} cells in {time.time() - t:.0f} s;', {k: meta[k] for k in PRODUCTS}, flush=True)

# --- Height error for the app: 400 m averages (from the file's own overviews) --------
t = time.time()
tmp = os.path.join(out, 'err400.tif')
e = None
# NASA's server now and then refuses one range request (HTTP 403): try the whole warp again.
for attempt in range(5):
    try:
        if os.path.exists(tmp):
            os.remove(tmp)
        wds = gdal.Warp(tmp, files['demerr'], outputBounds=[-ERR_HALF / unit, -ERR_HALF / unit, ERR_HALF / unit, ERR_HALF / unit],
                        xRes=ERR_CELL / unit, yRes=ERR_CELL / unit, resampleAlg='average', outputType=gdal.GDT_Float32, dstNodata=float('nan'))
        if wds is None:
            raise RuntimeError('warp returned nothing')
        e = wds.GetRasterBand(1).ReadAsArray().astype(np.float32)  # keep wds alive while reading
        wds = None
        print(f'height-error grid: {np.isfinite(e).mean():.4%} of cells read', flush=True)
        if not np.isfinite(e).mean() > 0.99:
            raise RuntimeError(f'only {np.isfinite(e).mean():.2%} of the grid was read')
        break
    except RuntimeError as err:
        print(f'height-error warp failed ({attempt + 1}/5): {str(err)[:200]}', flush=True)
        time.sleep(20 * (attempt + 1))
        files['demerr'] = opened(PRODUCTS['demerr'])
if e is None:
    sys.exit('could not build the height-error grid')
np.save(os.path.join(out, 'err400.npy'), e)
q = np.where(np.isfinite(e), np.clip(np.round(e * 10), 0, 254), 255).astype(np.uint8)
dst = os.path.join(root, 'public', 'data')
with gzip.GzipFile(os.path.join(dst, 'sp_height_err.u8z'), 'wb', compresslevel=9, mtime=0) as f:
    f.write(q.tobytes())
size = q.shape[0]
json.dump({
    'name': 'sp_height_err', 'projection': 'south-polar-stereographic', 'radius': R,
    'halfExtent': ERR_HALF, 'cellSize': ERR_CELL, 'size': size, 'centreX': 0, 'centreY': 0,
    'dtype': 'uint8', 'units': 'metres x 10 (1-sigma height uncertainty)', 'noData': 255,
    'rowOrder': 'row 0 at +y, column 0 at -x', 'encoding': 'uint8, gzip', 'file': 'sp_height_err.u8z',
    'source': 'NASA GSFC PGDA: LDEM_80S_20MPP_ADJ_ERR (Barker et al. 2023, https://pgda.gsfc.nasa.gov/products/90), averaged to 400 m',
    'stats': {'medianM': float(np.nanmedian(e)), 'p95M': float(np.nanpercentile(e, 95)), 'maxM': float(np.nanmax(e)), 'validShare': float(np.isfinite(e).mean())},
}, open(os.path.join(dst, 'sp_height_err.json'), 'w'), indent=1)
print(f'height-error grid {size}x{size} in {time.time() - t:.0f} s; median {np.nanmedian(e):.2f} m, p95 {np.nanpercentile(e, 95):.2f} m', flush=True)
