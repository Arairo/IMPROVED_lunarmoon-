// NASA's height-uncertainty map for the 20 m south-pole terrain (LDEM_80S_20MPP_ADJ_ERR,
// Barker et al. 2023), averaged to 400 m: public/data/sp_height_err.{u8z,json}, built by
// tools/drive_check_fetch.py. Used by the Drive step's wobble test (routeConfidence.js).

/** errAt(x, y): 1-sigma height error (m) at south-polar x, y, or null outside / no data. */
export function createErrGrid(meta, u8) {
  const { size: n, cellSize: c, halfExtent: H, centreX = 0, centreY = 0, noData = 255 } = meta;
  const val = (i, j) => { const v = u8[j * n + i]; return v === noData ? NaN : v / 10; };
  return (x, y) => {
    // Cell centres at -H + (i + 0.5) c; rows from +y down.
    const fx = (x - centreX + H) / c - 0.5, fy = (H - (y - centreY)) / c - 0.5;
    if (!(fx >= 0 && fy >= 0 && fx <= n - 1 && fy <= n - 1)) return null;
    const i = Math.min(n - 2, Math.floor(fx)), j = Math.min(n - 2, Math.floor(fy)), tx = fx - i, ty = fy - j;
    const w = [[i, j, (1 - tx) * (1 - ty)], [i + 1, j, tx * (1 - ty)], [i, j + 1, (1 - tx) * ty], [i + 1, j + 1, tx * ty]];
    let s = 0, ws = 0;
    for (const [a, b, k] of w) { const v = val(a, b); if (Number.isFinite(v) && k > 0) { s += v * k; ws += k; } }
    return ws > 0 ? s / ws : null;
  };
}

/** Fetch and unpack the grid in the browser (gzip via DecompressionStream). Null if missing. */
export async function loadErrGrid(baseUrl) {
  try {
    const meta = await (await fetch(`${baseUrl}sp_height_err.json`)).json();
    const res = await fetch(`${baseUrl}${meta.file}`);
    if (!res.ok) return null;
    const stream = new Blob([await res.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'));
    return { meta, errAt: createErrGrid(meta, new Uint8Array(await new Response(stream).arrayBuffer())) };
  } catch {
    return null;
  }
}
