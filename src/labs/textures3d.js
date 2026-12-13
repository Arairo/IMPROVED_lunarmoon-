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

export function getRegolithTexture(variant = 'highland') {
  const key = `regolith:${variant}`;
  if (cache.has(key)) return cache.get(key);

  const palettes = {
    highland: { base: '#556074', hi: 'rgba(182, 196, 218, 0.22)', lo: 'rgba(20, 26, 38, 0.26)', rim: 'rgba(203, 213, 225, 0.22)', speck: '#94a3b8' },
    mare: { base: '#2c3445', hi: 'rgba(94, 108, 134, 0.18)', lo: 'rgba(10, 14, 24, 0.34)', rim: 'rgba(148, 163, 184, 0.16)', speck: '#64748b' },
    rim: { base: '#707b90', hi: 'rgba(226, 232, 240, 0.24)', lo: 'rgba(30, 41, 59, 0.22)', rim: 'rgba(241, 245, 249, 0.26)', speck: '#cbd5e1' },
    mars: { base: '#8c472b', hi: 'rgba(217, 119, 66, 0.22)', lo: 'rgba(58, 22, 12, 0.30)', rim: 'rgba(245, 162, 112, 0.22)', speck: '#d97742' },
    earth: { base: '#3d6346', hi: 'rgba(116, 168, 108, 0.22)', lo: 'rgba(24, 42, 28, 0.28)', rim: 'rgba(154, 184, 130, 0.18)', speck: '#789c68' },
    mystery: { base: '#433864', hi: 'rgba(167, 139, 250, 0.20)', lo: 'rgba(17, 14, 34, 0.32)', rim: 'rgba(196, 181, 253, 0.22)', speck: '#a78bfa' },
  };
  const pal = palettes[variant] || palettes.highland;
  const rand = mulberry32(variant.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 1337));

  const tex = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, s, s);

    // Multi-scale dust mottling (wrapped across tile seams)
    for (let i = 0; i < 220; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 12 + rand() * 44;
      const bright = rand() > 0.48;
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          if (x + ox + r < 0 || x + ox - r > s || y + oy + r < 0 || y + oy - r > s) continue;
          const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          g.addColorStop(0, bright ? pal.hi : pal.lo);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Impact micro-craters with raised sunlit/bright rims
    for (let i = 0; i < 42; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const r = 5 + rand() * 20;
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          if (x + ox + r * 1.4 < 0 || x + ox - r * 1.4 > s || y + oy + r * 1.4 < 0 || y + oy - r * 1.4 > s) continue;
          const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r * 1.3);
          g.addColorStop(0, pal.lo);
          g.addColorStop(0.62, pal.lo);
          g.addColorStop(0.82, pal.rim);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(x + ox, y + oy, r * 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fine mineral grain & regolith pebbles
    for (let i = 0; i < 1600; i++) {
      ctx.globalAlpha = 0.08 + rand() * 0.16;
      ctx.fillStyle = rand() > 0.5 ? pal.speck : '#0f172a';
      const px = rand() * s;
      const py = rand() * s;
      const sz = 0.8 + rand() * 1.8;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.globalAlpha = 1;
  }, { repeat: 3, srgb: true });

  cache.set(key, tex);
  return tex;
}

export function getRegolithNormalTexture() {
  if (cache.has('regolithNormal')) return cache.get('regolithNormal');
  const rand = mulberry32(42091);
  const craters = Array.from({ length: 55 }, () => ({
    x: rand(),
    y: rand(),
    r: 0.02 + rand() * 0.065,
    d: 0.4 + rand() * 0.6,
  }));
  const tex = heightToNormalTexture(256, (u, v) => {
    let z = 0.08 * Math.sin(u * Math.PI * 8) * Math.cos(v * Math.PI * 8)
      + 0.04 * Math.sin((u + v) * Math.PI * 18)
      + (rand() - 0.5) * 0.04;
    for (const c of craters) {
      let dx = u - c.x;
      let dy = v - c.y;
      if (dx > 0.5) dx -= 1;
      if (dx < -0.5) dx += 1;
      if (dy > 0.5) dy -= 1;
      if (dy < -0.5) dy += 1;
      const dist = Math.hypot(dx, dy);
      if (dist < c.r) {
        const t = dist / c.r;
        z -= c.d * (1 - t * t);
      } else if (dist < c.r * 1.35) {
        const t = (dist - c.r) / (c.r * 0.35);
        z += c.d * 0.24 * Math.sin(t * Math.PI);
      }
    }
    return z;
  }, 2.4, 3);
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
  const tex = makeCanvas(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, '#5f6b82');     // Upper regolith dust
    g.addColorStop(0.18, '#475267');  // Compacted regolith
    g.addColorStop(0.45, '#333d50');  // Fractured megaregolith
    g.addColorStop(0.74, '#222938');  // Mare basalt bedrock
    g.addColorStop(1, '#171c28');     // Deep lunar crust
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // Wavy bedding seams & breccia clasts
    for (let band = 0; band < 7; band++) {
      const by = (band + 1) * (s / 8);
      ctx.strokeStyle = band % 2 === 0 ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const y = by + Math.sin(x * 0.05 + band) * 3;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let i = 0; i < 140; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(148, 163, 184, 0.16)' : 'rgba(15, 23, 42, 0.35)';
      ctx.beginPath();
      ctx.ellipse(rand() * s, rand() * s, 2 + rand() * 7, 1 + rand() * 3.5, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { srgb: true });
  cache.set('strata', tex);
  return tex;
}

function loadNasaImageIntoTexture(tex, relPath, onLoaded) {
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
    onLoaded?.(tex);
  };
  img.src = `${base}${relPath}`;
}

export function getEarthTexture(onLoaded) {
  if (cache.has('earth')) return cache.get('earth');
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
  loadNasaImageIntoTexture(tex, 'data/earth_blue_marble_2k.jpg', onLoaded);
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
  if (cache.has('moon')) return cache.get('moon');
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
  loadNasaImageIntoTexture(tex, 'data/moonGlobal.jpg', onLoaded);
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
