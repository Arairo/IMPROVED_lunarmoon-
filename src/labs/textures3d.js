// Museum-grade procedural PBR CanvasTextures & real NASA texture loaders for 3D lab scenes.
import * as THREE from 'three';

const cache = new Map();

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width, drawFn, { height = width, repeat = 1, srgb = false } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  tex._canvasCtx = ctx;
  return tex;
}

function heightToNormalTexture(size, heightFn, strength = 2.6, repeat = 1) {
  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      h[y * size + x] = heightFn(x / size, y / size, x, y);
    }
  }
  return makeCanvas(size, (ctx, s) => {
    const img = ctx.createImageData(s, s);
    const d = img.data;
    const sample = (x, y) => h[((y + s) % s) * s + ((x + s) % s)];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
        const inv = 1 / Math.hypot(dx, dy, 1);
        const idx = (y * s + x) * 4;
        d[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat, srgb: false });
}

function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function periodicValueNoise(u, v, period, seed) {
  const x = u * period;
  const y = v * period;
  const ix0 = Math.floor(x);
  const iy0 = Math.floor(y);
  const fx = x - ix0;
  const fy = y - iy0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wx0 = ((ix0 % period) + period) % period;
  const wy0 = ((iy0 % period) + period) % period;
  const wx1 = (wx0 + 1) % period;
  const wy1 = (wy0 + 1) % period;
  const n00 = hash2(wx0, wy0, seed);
  const n10 = hash2(wx1, wy0, seed);
  const n01 = hash2(wx0, wy1, seed);
  const n11 = hash2(wx1, wy1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u, v, basePeriod = 4, octaves = 4, seed = 91) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = basePeriod;
  for (let o = 0; o < octaves; o++) {
    sum += amp * periodicValueNoise(u, v, freq, seed + o * 101);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function getRegolithHeightField(size = 384) {
  const key = `regolithField:${size}`;
  if (cache.has(key)) return cache.get(key);
  const rand = mulberry32(42091);
  const h = new Float32Array(size * size);
  const ej = new Float32Array(size * size);

  // Continuous multi-octave undulating silicate regolith + micro-grain base
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warpX = (periodicValueNoise(u + 0.13, v + 0.37, 6, 33) - 0.5) * 0.08;
      const warpY = (periodicValueNoise(u + 0.71, v + 0.19, 6, 47) - 0.5) * 0.08;
      const large = periodicFbm(u + warpX, v + warpY, 4, 4, 17) - 0.5;
      const fine = periodicValueNoise(u, v, 32, 211) - 0.5;
      const grit = (hash2(x, y, 991) - 0.5) * 0.09;
      h[y * size + x] = large * 0.68 + fine * 0.22 + grit;
    }
  }

  // Natural eroded multi-scale lunar craters stamped directly into heightfield
  const craters = Array.from({ length: 64 }, (_, i) => ({
    cx: rand(),
    cy: rand(),
    r: (i < 10 ? 0.052 : 0.015) + rand() * (i < 10 ? 0.036 : 0.03),
    depth: (i < 10 ? 0.28 : 0.14) + rand() * 0.16,
    phase: rand() * Math.PI * 2,
    young: i < 7,
  }));

  for (const c of craters) {
    const reach = c.r * (c.young ? 2.1 : 1.5);
    const pr = Math.ceil(reach * size);
    const px0 = Math.round(c.cx * size);
    const py0 = Math.round(c.cy * size);
    for (let dy = -pr; dy <= pr; dy++) {
      const yy = ((py0 + dy) % size + size) % size;
      const ny = dy / size;
      for (let dx = -pr; dx <= pr; dx++) {
        const dist0 = Math.hypot(dx / size, ny);
        if (dist0 > reach) continue;
        const xx = ((px0 + dx) % size + size) % size;
        const ang = Math.atan2(ny, dx / size);
        const rimWarp = 1 + 0.08 * Math.sin(ang * 3 + c.phase) + 0.04 * Math.cos(ang * 7 - c.phase);
        const rEff = c.r * rimWarp;
        const idx = yy * size + xx;
        if (dist0 < rEff) {
          const t = dist0 / rEff;
          const profile = Math.pow(1 - t * t, 1.35);
          h[idx] -= c.depth * profile;
        } else if (dist0 < rEff * 1.48) {
          const t = (dist0 - rEff) / (rEff * 0.48);
          const lift = Math.sin(t * Math.PI) * (1 - t * 0.4);
          h[idx] += c.depth * 0.22 * lift;
          if (c.young) ej[idx] += lift * (0.14 + 0.09 * Math.sin(ang * 11 + c.phase));
        } else if (c.young) {
          const t = (dist0 - rEff * 1.48) / (reach - rEff * 1.48);
          const ray = Math.max(0, Math.sin(ang * 10 + c.phase) * 0.55 + Math.cos(ang * 17 - c.phase) * 0.45);
          ej[idx] += Math.exp(-t * t * 3.2) * ray * 0.14;
        }
      }
    }
  }

  const res = { size, h, ej };
  cache.set(key, res);
  return res;
}

export function getRegolithTexture(variant = 'highland') {
  const key = `regolith:${variant}`;
  if (cache.has(key)) return cache.get(key);

  const palettes = {
    highland: { lo: [74, 82, 98], mid: [108, 118, 136], hi: [152, 164, 184] },
    mare: { lo: [34, 41, 56], mid: [54, 64, 84], hi: [88, 100, 124] },
    rim: { lo: [88, 98, 118], mid: [132, 144, 166], hi: [186, 198, 218] },
    mars: { lo: [92, 46, 28], mid: [148, 76, 46], hi: [204, 124, 78] },
    earth: { lo: [42, 68, 48], mid: [68, 106, 74], hi: [116, 154, 108] },
    mystery: { lo: [46, 36, 74], mid: [82, 66, 126], hi: [138, 118, 194] },
  };
  const pal = palettes[variant] || palettes.highland;
  const field = getRegolithHeightField(384);
  const s = field.size;
  const seedOff = variant.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 1337);

  const tex = makeCanvas(s, (ctx) => {
    const img = ctx.createImageData(s, s);
    const d = img.data;
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const idx = y * s + x;
        const nVal = field.h[idx];
        const xp = (x + 2) % s;
        const xm = (x - 2 + s) % s;
        const yp = (y + 2) % s;
        const ym = (y - 2 + s) % s;
        const slopeLit = (field.h[y * s + xp] - field.h[y * s + xm]) * 0.25
          + (field.h[yp * s + x] - field.h[ym * s + x]) * 0.25;
        const grain = (hash2(x, y, seedOff) - 0.5) * 0.14;
        const dustFbm = periodicFbm(x / s, y / s, 3, 3, 551) - 0.5;
        // Soft natural mineral dust contrast (prevents dark threshold rings; 3D craters + normal map provide deep shadows)
        const tRaw = 0.5 + dustFbm * 0.42 + nVal * 0.34 + slopeLit * 0.22 + field.ej[idx] * 0.4 + grain;
        const t = Math.max(0.06, Math.min(0.94, tRaw));
        let r, g, b;
        if (t < 0.5) {
          const k = t * 2;
          r = pal.lo[0] + (pal.mid[0] - pal.lo[0]) * k;
          g = pal.lo[1] + (pal.mid[1] - pal.lo[1]) * k;
          b = pal.lo[2] + (pal.mid[2] - pal.lo[2]) * k;
        } else {
          const k = (t - 0.5) * 2;
          r = pal.mid[0] + (pal.hi[0] - pal.mid[0]) * k;
          g = pal.mid[1] + (pal.hi[1] - pal.mid[1]) * k;
          b = pal.mid[2] + (pal.hi[2] - pal.mid[2]) * k;
        }
        const p = idx * 4;
        d[p] = Math.round(r);
        d[p + 1] = Math.round(g);
        d[p + 2] = Math.round(b);
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat: 2, srgb: true });

  cache.set(key, tex);
  return tex;
}

export function getRegolithNormalTexture() {
  if (cache.has('regolithNormal')) return cache.get('regolithNormal');
  const field = getRegolithHeightField(384);
  const s = field.size;
  const strength = 4.2;
  const tex = makeCanvas(s, (ctx) => {
    const img = ctx.createImageData(s, s);
    const d = img.data;
    const sample = (x, y) => field.h[((y + s) % s) * s + ((x + s) % s)];
    for (let y = 0; y < s; y++) {
      for (let x = 0; x < s; x++) {
        const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
        const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
        const inv = 1 / Math.hypot(dx, dy, 1);
        const idx = (y * s + x) * 4;
        d[idx] = Math.round(((-dx * inv) * 0.5 + 0.5) * 255);
        d[idx + 1] = Math.round(((-dy * inv) * 0.5 + 0.5) * 255);
        d[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat: 2, srgb: false });
  cache.set('regolithNormal', tex);
  return tex;
}

export function getSolarCellTexture() {
  if (cache.has('solar')) return cache.get('solar');
  const tex = makeCanvas(512, (ctx, s) => {
    // Dark carbon composite substrate
    ctx.fillStyle = '#061124';
    ctx.fillRect(0, 0, s, s);

    const cols = 6;
    const rows = 4;
    const cw = s / cols;
    const ch = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + 4;
        const y = r * ch + 4;
        const w = cw - 8;
        const h = ch - 8;
        const cut = 7;

        // Chamfered octagonal triple-junction GaAs cell shape
        ctx.beginPath();
        ctx.moveTo(x + cut, y);
        ctx.lineTo(x + w - cut, y);
        ctx.lineTo(x + w, y + cut);
        ctx.lineTo(x + w, y + h - cut);
        ctx.lineTo(x + w - cut, y + h);
        ctx.lineTo(x + cut, y + h);
        ctx.lineTo(x, y + h - cut);
        ctx.lineTo(x, y + cut);
        ctx.closePath();

        const g = ctx.createLinearGradient(x, y, x + w, y + h);
        g.addColorStop(0, '#0a2d57');
        g.addColorStop(0.42, '#134e8a');
        g.addColorStop(0.75, '#0e3c6b');
        g.addColorStop(1, '#082547');
        ctx.fillStyle = g;
        ctx.fill();

        ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Fine silver collector grid fingers
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
        ctx.lineWidth = 0.8;
        for (let k = 1; k < 8; k++) {
          const fy = y + (h * k) / 8;
          ctx.beginPath();
          ctx.moveTo(x + 2, fy);
          ctx.lineTo(x + w - 2, fy);
          ctx.stroke();
        }

        // Dual silver busbars
        ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
        ctx.fillRect(x + w * 0.31 - 1, y + 2, 2, h - 4);
        ctx.fillRect(x + w * 0.69 - 1, y + 2, 2, h - 4);

        // Golden interconnect bypass diode pads at corners
        ctx.fillStyle = 'rgba(251, 191, 36, 0.68)';
        ctx.fillRect(x + 2, y + 2, 4, 4);
        ctx.fillRect(x + w - 6, y + h - 6, 4, 4);
      }
    }
  }, { srgb: true });
  cache.set('solar', tex);
  return tex;
}

export function getKaptonColorTexture() {
  if (cache.has('kaptonColor')) return cache.get('kaptonColor');
  const rand = mulberry32(84211);
  const tex = makeCanvas(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#f59e0b');
    g.addColorStop(0.45, '#fbbf24');
    g.addColorStop(0.8, '#d97706');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Crinkled specular amber/gold foil facets
    for (let i = 0; i < 160; i++) {
      const x = rand() * s;
      const y = rand() * s;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(254, 243, 199, 0.24)' : 'rgba(146, 64, 14, 0.22)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 32, y + (rand() - 0.5) * 32);
      ctx.lineTo(x + (rand() - 0.5) * 32, y + (rand() - 0.5) * 32);
      ctx.closePath();
      ctx.fill();
    }

    // Aerospace Kapton quilt pocket seams + brass grommet fasteners
    const step = 64;
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.42)';
    ctx.lineWidth = 1.6;
    for (let p = -s; p <= s * 2; p += step) {
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p + s, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p + s, 0); ctx.lineTo(p, s); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.26)';
    ctx.lineWidth = 0.8;
    for (let y = 0; y <= s; y += step) {
      for (let x = 0; x <= s; x += step) {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }, { repeat: 2, srgb: true });
  cache.set('kaptonColor', tex);
  return tex;
}

export function getCarbonWeaveTexture() {
  if (cache.has('carbonWeave')) return cache.get('carbonWeave');
  const tex = makeCanvas(64, (ctx, s) => {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, s, s);
    const cell = 8;
    for (let y = 0; y < s; y += cell) {
      for (let x = 0; x < s; x += cell) {
        const alt = ((x + y) / cell) % 2 === 0;
        ctx.fillStyle = alt ? '#1e293b' : '#293548';
        ctx.fillRect(x, y, cell - 1, cell - 1);
      }
    }
  }, { repeat: 6, srgb: true });
  cache.set('carbonWeave', tex);
  return tex;
}

export function getRadiatorLouverTexture() {
  if (cache.has('radiator')) return cache.get('radiator');
  const tex = makeCanvas(128, (ctx, s) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, s, s);
    for (let y = 6; y < s; y += 12) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(6, y, s - 12, 3);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(6, y + 3, s - 12, 5);
    }
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, s - 4, s - 4);
  }, { srgb: true });
  cache.set('radiator', tex);
  return tex;
}

export function getKaptonBumpTexture() {
  if (cache.has('kaptonBump')) return cache.get('kaptonBump');
  const rand = mulberry32(99173);
  const tex = makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    // Faceted crinkle triangles & foil fold creases
    for (let i = 0; i < 190; i++) {
      const x1 = rand() * s;
      const y1 = rand() * s;
      const ang = rand() * Math.PI * 2;
      const len = 14 + rand() * 40;
      const v = rand() > 0.5 ? 205 : 55;
      ctx.strokeStyle = `rgba(${v},${v},${v},${0.22 + rand() * 0.22})`;
      ctx.lineWidth = 1 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + Math.cos(ang) * len, y1 + Math.sin(ang) * len);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const v = 95 + Math.floor(rand() * 70);
      ctx.fillStyle = `rgba(${v},${v},${v},0.16)`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 44, y + (rand() - 0.5) * 44);
      ctx.lineTo(x + (rand() - 0.5) * 44, y + (rand() - 0.5) * 44);
      ctx.closePath();
      ctx.fill();
    }
  });
  cache.set('kaptonBump', tex);
  return tex;
}

export function getKaptonNormalTexture() {
  if (cache.has('kaptonNormal')) return cache.get('kaptonNormal');
  const rand = mulberry32(77311);
  const folds = Array.from({ length: 48 }, () => ({
    ax: rand(),
    ay: rand(),
    fx: 3 + rand() * 14,
    fy: 3 + rand() * 14,
    ph: rand() * Math.PI * 2,
    amp: 0.08 + rand() * 0.14,
  }));
  const tex = heightToNormalTexture(256, (u, v) => {
    let val = 0;
    for (const f of folds) {
      val += f.amp * Math.abs(Math.sin((u - f.ax) * f.fx + (v - f.ay) * f.fy + f.ph));
    }
    return val;
  }, 1.85, 2);
  cache.set('kaptonNormal', tex);
  return tex;
}

export function getBrushedMetalTexture() {
  if (cache.has('metal')) return cache.get('metal');
  const rand = mulberry32(51234);
  const tex = makeCanvas(256, (ctx, s) => {
    ctx.fillStyle = '#adb8c7';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 240; i++) {
      const y = rand() * s;
      const v = rand() > 0.5 ? 215 : 130;
      ctx.strokeStyle = `rgba(${v},${v + 5},${v + 12},0.18)`;
      ctx.lineWidth = 0.7 + rand() * 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(s, y + (rand() - 0.5) * 2);
      ctx.stroke();
    }
  }, { srgb: true });
  cache.set('metal', tex);
  return tex;
}

export function getStrataTexture() {
  if (cache.has('strata')) return cache.get('strata');
  const rand = mulberry32(81818);
  const tex = makeCanvas(512, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#647087');     // Loose silicate regolith topsoil
    g.addColorStop(0.14, '#4c576e');  // Compacted regolith breccia
    g.addColorStop(0.42, '#343e52');  // Fractured megaregolith block
    g.addColorStop(0.72, '#21293a');  // Deep noritic / mare basalt
    g.addColorStop(1, '#141a26');     // Unfractured lower crust
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Wavy bedding planes & impact-fractured megaregolith fault seams
    for (let band = 0; band < 10; band++) {
      const by = (band + 0.8) * (s / 11);
      ctx.strokeStyle = band % 2 === 0 ? 'rgba(186, 200, 222, 0.2)' : 'rgba(10, 14, 24, 0.48)';
      ctx.lineWidth = band < 3 ? 2 : 1.5;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const y = by + Math.sin(x * 0.035 + band * 1.4) * 5 + Math.cos(x * 0.09 - band) * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Angular breccia & basalt clasts embedded across strata depths
    for (let i = 0; i < 240; i++) {
      const bx = rand() * s;
      const by = rand() * s;
      const rx = 2.5 + rand() * 11;
      const ry = 1.5 + rand() * 5;
      ctx.fillStyle = rand() > 0.45 ? 'rgba(164, 178, 200, 0.18)' : 'rgba(12, 16, 28, 0.42)';
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate((rand() - 0.5) * 0.7);
      ctx.beginPath();
      ctx.moveTo(-rx, -ry * 0.5);
      ctx.lineTo(rx * 0.4, -ry);
      ctx.lineTo(rx, ry * 0.3);
      ctx.lineTo(-rx * 0.3, ry);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }, { repeat: 2, srgb: true });
  cache.set('strata', tex);
  return tex;
}

function loadNasaImageIntoTexture(tex, relPath) {
  if (typeof Image === 'undefined') return;
  const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || '/';
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const ctx = tex._canvasCtx;
    const c = tex.image;
    if (ctx && c?.width && c?.height) {
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
    } else {
      tex.image = img;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    tex._nasaReady = true;
    if (tex._onLoadCbs) {
      const cbs = [...tex._onLoadCbs];
      tex._onLoadCbs.clear();
      cbs.forEach((cb) => cb(tex));
    }
  };
  img.src = `${base}${relPath}`;
}

function attachTexLoadCb(tex, onLoaded) {
  if (!onLoaded) return;
  if (tex._nasaReady) {
    onLoaded(tex);
    return;
  }
  tex._onLoadCbs = tex._onLoadCbs || new Set();
  tex._onLoadCbs.add(onLoaded);
}

export function getEarthTexture(onLoaded) {
  if (cache.has('earth')) {
    const existing = cache.get('earth');
    attachTexLoadCb(existing, onLoaded);
    return existing;
  }
  const tex = makeCanvas(1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0f3f6b');
    g.addColorStop(0.5, '#1b649c');
    g.addColorStop(1, '#0f3f6b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#387756';
    const blobs = [
      [220, 180, 110, 40], [280, 260, 70, 55], [540, 150, 150, 45],
      [580, 240, 96, 60], [780, 175, 130, 50], [840, 310, 84, 32],
    ];
    for (const [bx, by, rx, ry] of blobs) {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillRect(0, h - 24, w, 24);
  }, { height: 512, srgb: true });
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set('earth', tex);
  attachTexLoadCb(tex, onLoaded);
  loadNasaImageIntoTexture(tex, 'data/earth_blue_marble_2k.jpg');
  return tex;
}

export function getEarthCloudsTexture() {
  if (cache.has('earthClouds')) return cache.get('earthClouds');
  const rand = mulberry32(20408);
  const tex = makeCanvas(1024, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const x = rand() * w;
      const y = h * 0.14 + rand() * (h * 0.72);
      const latAtten = Math.sin((y / h) * Math.PI);
      const rx = 28 + rand() * 88;
      const ry = 4 + rand() * 14;
      const alpha = (0.18 + rand() * 0.28) * latAtten;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate((rand() - 0.5) * 0.28);
      ctx.scale(1, ry / rx);
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { height: 512, srgb: true });
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set('earthClouds', tex);
  return tex;
}

export function getMoonTexture(onLoaded) {
  if (cache.has('moon')) {
    const existing = cache.get('moon');
    attachTexLoadCb(existing, onLoaded);
    return existing;
  }
  const rand = mulberry32(31415);
  const tex = makeCanvas(1024, (ctx, w, h) => {
    ctx.fillStyle = '#9aa5b4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(51, 65, 85, 0.58)';
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 48 + rand() * 88, 22 + rand() * 38, rand(), 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 110; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 3 + rand() * 14;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.24)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { height: 512, srgb: true });
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cache.set('moon', tex);
  attachTexLoadCb(tex, onLoaded);
  loadNasaImageIntoTexture(tex, 'data/moonGlobal.jpg');
  return tex;
}

export function getSunGlowTexture() {
  if (cache.has('sunglow')) return cache.get('sunglow');
  const tex = makeCanvas(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255, 251, 235, 1)');
    g.addColorStop(0.18, 'rgba(253, 224, 110, 0.72)');
    g.addColorStop(0.45, 'rgba(245, 178, 66, 0.24)');
    g.addColorStop(0.75, 'rgba(245, 158, 11, 0.06)');
    g.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, { srgb: true });
  cache.set('sunglow', tex);
  return tex;
}

export function getSoftParticleTexture() {
  if (cache.has('particle')) return cache.get('particle');
  const tex = makeCanvas(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.45, 'rgba(255, 255, 255, 0.45)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, { srgb: true });
  cache.set('particle', tex);
  return tex;
}
