// Shared museum-grade 3D stage, Space IBL environment, OrbitControls, and aerospace mechanical builders.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  getRegolithTexture,
  getRegolithNormalTexture,
  getSolarCellTexture,
  getKaptonColorTexture,
  getKaptonBumpTexture,
  getKaptonNormalTexture,
  getCarbonWeaveTexture,
  getRadiatorLouverTexture,
  getBrushedMetalTexture,
  getSoftParticleTexture,
} from './textures3d.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Procedural space/lunar reflection environment so metals & Kapton foil gleam like real hardware. */
export function makeSpaceEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x060a14);

  const panels = [
    { pos: [12, 16, 10], scale: [10, 10, 1], color: 0xfff3d6, intensity: 4.5 },   // Solar highlight
    { pos: [-14, 9, -10], scale: [14, 10, 1], color: 0x60a5fa, intensity: 2.2 },  // Earthshine cool fill
    { pos: [0, -10, 0], scale: [26, 26, 1], color: 0x475569, intensity: 1.4 },    // Lunar regolith bounce
    { pos: [0, 14, -14], scale: [12, 6, 1], color: 0x93c5fd, intensity: 1.6 },    // Rim highlight
  ];
  const created = [];
  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.scale[0], p.scale[1]);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(...p.pos);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    created.push(g, m);
  }
  const rt = pmrem.fromScene(envScene, 0.04);
  for (const res of created) res.dispose();
  pmrem.dispose();
  return rt;
}

export function makeScene3D(container, {
  theta = 0.35,
  phi = 1.15,
  dist = 8.0,
  target = [0, 0.9, 0],
  bg = 0x060a14,
  fogDensity = 0.015,
  fov = 38,
  starCount = 380,
} = {}) {
  const w = container.clientWidth || 680;
  const h = container.clientHeight || 300;
  const isEff = () => document.documentElement.hasAttribute('data-efficient');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(isEff() ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const dom = renderer.domElement;
  dom.className = 'lb-3d-canvas';
  dom.style.display = 'block';
  dom.style.width = '100%';
  dom.style.height = '100%';
  dom.style.touchAction = 'none';

  container.querySelectorAll('.lb-3d-canvas').forEach((c) => c.remove());
  container.appendChild(dom);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  if (fogDensity > 0) scene.fog = new THREE.FogExp2(bg, fogDensity);

  const envRT = makeSpaceEnvironment(renderer);
  scene.environment = envRT.texture;

  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.08, 220);
  const look = new THREE.Vector3(...target);
  const baseDist = dist;
  const baseTheta = theta;
  const basePhi = phi;

  const setCamSpherical = (th, ph, d) => {
    camera.position.set(
      look.x + d * Math.sin(ph) * Math.sin(th),
      look.y + d * Math.cos(ph),
      look.z + d * Math.sin(ph) * Math.cos(th),
    );
    camera.lookAt(look);
  };
  setCamSpherical(theta, phi, dist);

  const controls = new OrbitControls(camera, dom);
  controls.target.copy(look);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = false; // Wheel zoom is coordinated with viewport chrome via setZoom()
  controls.rotateSpeed = 0.78;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = 1.52;
  controls.autoRotate = false;
  controls.autoRotateSpeed = 1.6;
  controls.update();

  // Multi-magnitude starfield with realistic spectral tints
  {
    const rand = mulberry32(2027);
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = rand() * Math.PI * 2;
      const b = Math.acos(0.02 + 0.98 * rand());
      const r = 68 + rand() * 22;
      pos[i * 3] = r * Math.sin(b) * Math.cos(a);
      pos[i * 3 + 1] = r * Math.cos(b);
      pos[i * 3 + 2] = r * Math.sin(b) * Math.sin(a);
      const lum = 0.45 + rand() * 0.55;
      const temp = rand();
      col[i * 3] = lum * (temp > 0.7 ? 1.0 : 0.88);
      col[i * 3 + 1] = lum * 0.94;
      col[i * 3 + 2] = lum * (temp < 0.35 ? 1.0 : 0.84);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 0.22,
      vertexColors: true,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }));
    scene.add(stars);
  }

  // Three-point museum space lighting
  const hemi = new THREE.HemisphereLight(0x8fa8c8, 0x1e2533, 0.95);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.55);
  rim.position.set(-8, 5, -7);
  scene.add(rim);
  const key = new THREE.DirectionalLight(0xfff5db, 2.35);
  key.position.set(8, 12, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 38;
  const sd = 7.5;
  key.shadow.camera.left = -sd;
  key.shadow.camera.right = sd;
  key.shadow.camera.top = sd;
  key.shadow.camera.bottom = -sd;
  key.shadow.bias = -0.0004;
  scene.add(key);

  let seeThrough = false;
  let onSeeThroughFn = null;
  let onFrameFn = null;
  let desiredZoom = 1;

  dom.style.cursor = 'grab';
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    dom.style.cursor = 'grabbing';
  });
  controls.addEventListener('end', () => {
    dom.style.cursor = 'grab';
  });

  let raf = 0;
  let disposed = false;
  let lastTs = 0;
  let elapsed = 0;
  const offsetVec = new THREE.Vector3();

  const tick = (ts) => {
    if (disposed || !dom.isConnected) return;
    const dt = lastTs ? Math.min(0.08, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;

    if (controls.autoRotate) {
      controls.autoRotateSpeed = 1.6 * (window.__labSpeed || 1);
    }
    controls.update();

    // Maintain smooth zoom ratio without fighting OrbitControls drag
    const targetDist = Math.max(baseDist * 0.48, Math.min(baseDist * 1.9, baseDist / desiredZoom));
    offsetVec.copy(camera.position).sub(controls.target);
    const curD = offsetVec.length();
    if (curD > 0.01 && Math.abs(curD - targetDist) > 0.004) {
      const nextD = curD + (targetDist - curD) * 0.18;
      offsetVec.setLength(nextD);
      camera.position.copy(controls.target).add(offsetVec);
    }

    onFrameFn?.(dt, elapsed);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => {
    if (!container.isConnected) return;
    const nw = container.clientWidth || 680;
    const nh = container.clientHeight || 300;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  }) : null;
  ro?.observe(container);

  return {
    scene,
    camera,
    controls,
    lights: { hemi, rim, key },
    onSeeThrough: (fn) => { onSeeThroughFn = fn; },
    onFrame: (fn) => { onFrameFn = fn; },
    setCameraTarget: (vec) => {
      look.copy(vec);
      controls.target.copy(vec);
      controls.update();
    },
    api: {
      setView(preset) {
        controls.autoRotate = false;
        if (preset === 'turntable') {
          controls.autoRotate = true;
        } else if (preset === 'front' || preset === 'iso') {
          setCamSpherical(baseTheta, basePhi, baseDist / desiredZoom);
        } else if (preset === 'back') {
          setCamSpherical(baseTheta + Math.PI, basePhi, baseDist / desiredZoom);
        } else if (preset === 'above' || preset === 'top') {
          setCamSpherical(0.01, 0.22, baseDist / desiredZoom);
        } else if (preset === 'side') {
          setCamSpherical(Math.PI / 2, Math.PI / 2 - 0.12, baseDist / desiredZoom);
        }
        controls.update();
      },
      setZoom(z) {
        desiredZoom = Math.max(0.55, Math.min(2.2, z));
      },
      setSeeThrough(flag) {
        seeThrough = !!flag;
        onSeeThroughFn?.(seeThrough);
      },
      dispose() {
        disposed = true;
        cancelAnimationFrame(raf);
        ro?.disconnect();
        controls.dispose();
        scene.traverse((obj) => {
          obj.geometry?.dispose?.();
          const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
          for (const m of mats) m.dispose?.();
        });
        envRT.dispose();
        renderer.dispose();
        dom.remove();
      },
    },
  };
}

// =============================================================================
// Shared Materials
// =============================================================================
export function makeGoldFoilMat(opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: 0xfde68a,
    map: getKaptonColorTexture(),
    metalness: 0.84,
    roughness: 0.30,
    normalMap: getKaptonNormalTexture(),
    normalScale: new THREE.Vector2(0.9, 0.9),
    bumpMap: getKaptonBumpTexture(),
    bumpScale: 0.018,
    envMapIntensity: 1.4,
    transparent: true,
    opacity: 1,
    ...opts,
  });
}

export function makeCarbonMat(opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: 0x334155,
    map: getCarbonWeaveTexture(),
    roughness: 0.42,
    metalness: 0.38,
    envMapIntensity: 1.0,
    ...opts,
  });
}

export function makeRadiatorMat(opts = {}) {
  return new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    map: getRadiatorLouverTexture(),
    roughness: 0.34,
    metalness: 0.22,
    envMapIntensity: 1.1,
    ...opts,
  });
}

function addStrutBetween(parent, a, b, radius, mat, radialSegments = 6) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  if (len < 1e-4) return null;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegments), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Unit-height open 3-chord aerospace triangular lattice mast segment centered at y = 0 (y in [-0.5, 0.5]). */
export function buildTriangularTrussMastSegment({
  radius = 0.09,
  height = 1.0,
  bays = 4,
  chordR = 0.011,
  mat,
  braceMat,
} = {}) {
  const g = new THREE.Group();
  const cMat = mat || makeMetalMat(0xcbd5e1, 0.26, 0.84);
  const bMat = braceMat || makeMetalMat(0x64748b, 0.38, 0.78);
  const verts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    verts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius));
  }
  const y0 = -height * 0.5;
  const dy = height / bays;
  // 3 main vertical longerons + corner joints
  for (let i = 0; i < 3; i++) {
    const chord = new THREE.Mesh(new THREE.CylinderGeometry(chordR, chordR * 1.04, height, 8), cMat);
    chord.position.set(verts[i].x, 0, verts[i].y);
    chord.castShadow = true;
    g.add(chord);
  }
  for (let b = 0; b <= bays; b++) {
    const y = y0 + b * dy;
    const collarR = chordR * 0.72;
    for (let i = 0; i < 3; i++) {
      const n = (i + 1) % 3;
      const pA = new THREE.Vector3(verts[i].x, y, verts[i].y);
      const pB = new THREE.Vector3(verts[n].x, y, verts[n].y);
      addStrutBetween(g, pA, pB, collarR, cMat, 5);
      if (b < bays) {
        const pNext = b % 2 === 0
          ? new THREE.Vector3(verts[n].x, y + dy, verts[n].y)
          : new THREE.Vector3(verts[i].x, y + dy, verts[i].y);
        const pStart = b % 2 === 0 ? pA : pB;
        addStrutBetween(g, pStart, pNext, chordR * 0.58, bMat, 5);
      }
    }
  }
  return g;
}

export function makeMetalMat(color = 0xb8c4d4, roughness = 0.28, metalness = 0.84, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    map: getBrushedMetalTexture(),
    roughness,
    metalness,
    envMapIntensity: 1.25,
    ...opts,
  });
}

export function makeSolarPanelMat(opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    map: getSolarCellTexture(),
    roughness: 0.16,
    metalness: 0.35,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    emissive: 0x0369a1,
    emissiveIntensity: 0.16,
    envMapIntensity: 1.35,
    ...opts,
  });
}

// =============================================================================
// Detailed Aerospace Sub-Assemblies
// =============================================================================

/** Parabolic high-gain dish with LatheGeometry reflector, backing ribs, 3-strut feed tripod & 2-axis gimbal. */
export function buildParabolicDishAssembly({ radius = 0.36, accentColor = 0x38bdf8 } = {}) {
  const azGroup = new THREE.Group();
  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.86);
  const darkMat = makeMetalMat(0x334155, 0.45, 0.75);
  const dishMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.24,
    metalness: 0.48,
    side: THREE.DoubleSide,
    envMapIntensity: 1.2,
  });

  // Azimuth rotary pedestal + yoke fork
  const base = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.22, radius * 0.26, radius * 0.26, 16), darkMat);
  base.position.y = radius * 0.13;
  azGroup.add(base);

  const yokeH = radius * 0.62;
  const yokeW = radius * 0.56;
  const yokeBot = new THREE.Mesh(new RoundedBoxGeometry(yokeW, radius * 0.1, radius * 0.16, 2, 0.015), metalMat);
  yokeBot.position.y = radius * 0.28;
  azGroup.add(yokeBot);

  for (const sgn of [-1, 1]) {
    const arm = new THREE.Mesh(new RoundedBoxGeometry(radius * 0.08, yokeH, radius * 0.14, 2, 0.012), metalMat);
    arm.position.set(sgn * (yokeW * 0.5 - radius * 0.04), radius * 0.28 + yokeH * 0.5, 0);
    azGroup.add(arm);
  }

  const elGroup = new THREE.Group();
  elGroup.position.set(0, radius * 0.28 + yokeH * 0.85, 0);
  azGroup.add(elGroup);

  // Parabolic profile via LatheGeometry (pointing +Y in dish local space, rotated toward +Z)
  const dishHolder = new THREE.Group();
  dishHolder.rotation.x = Math.PI / 2;
  elGroup.add(dishHolder);

  const depth = radius * 0.34;
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = t * radius;
    const y = depth * t * t;
    pts.push(new THREE.Vector2(r, y));
  }
  const dishGeo = new THREE.LatheGeometry(pts, 32);
  const dishMesh = new THREE.Mesh(dishGeo, dishMat);
  dishMesh.castShadow = true;
  dishMesh.receiveShadow = true;
  dishHolder.add(dishMesh);

  // Rim stiffening ring
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, radius * 0.025, 8, 32), metalMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = depth;
  dishHolder.add(rim);

  // Rear structural hub + 6 radial ribs
  const rearHub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.2, radius * 0.24, radius * 0.14, 16), darkMat);
  rearHub.position.y = -radius * 0.05;
  dishHolder.add(rearHub);

  // 3-strut titanium feed horn tripod
  const focalY = radius * 0.74;
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const p1 = new THREE.Vector3(Math.cos(ang) * radius * 0.88, depth * 0.78, Math.sin(ang) * radius * 0.88);
    const p2 = new THREE.Vector3(0, focalY, 0);
    const len = p1.distanceTo(p2);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.018, radius * 0.022, len, 6), metalMat);
    strut.position.copy(p1).add(p2).multiplyScalar(0.5);
    strut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    dishHolder.add(strut);
  }

  // Feed waveguide + glowing subreflector cap
  const feedBody = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.055, radius * 0.08, radius * 0.24, 12), darkMat);
  feedBody.position.y = focalY - radius * 0.04;
  const feedGlow = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.055, 12, 12),
    new THREE.MeshStandardMaterial({ color: accentColor, emissive: accentColor, emissiveIntensity: 0.9, roughness: 0.2 })
  );
  feedGlow.position.y = focalY + radius * 0.08;
  dishHolder.add(feedBody, feedGlow);

  return { azGroup, elGroup, dishHolder, dishMesh, feedGlow, metalMat, darkMat, dishMat };
}

/** Articulated Solar Wing with azimuth rotor, elevation yoke, carbon backing ribs, and clearcoat PV cells. */
export function buildSolarWingAssembly({ width = 1.48, height = 0.94, showArrow = true } = {}) {
  const root = new THREE.Group();
  const metalMat = makeMetalMat(0xcbd5e1, 0.24, 0.85);
  const darkMetal = makeMetalMat(0x475569, 0.35, 0.82);
  const carbonMat = makeCarbonMat();
  const foilMat = makeGoldFoilMat();
  const cellMat = makeSolarPanelMat();

  // Azimuth motor collar & Kapton thermal skirt
  const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 16), darkMetal);
  root.add(motor);
  const motorRing = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.098, 0.036, 16), foilMat);
  motorRing.position.y = -0.04;
  root.add(motorRing);

  // Machined elevation U-yoke + gold actuator hinges
  const yoke = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.06, 0.12, 2, 0.015), metalMat);
  yoke.position.y = 0.09;
  root.add(yoke);
  for (const sgn of [-1, 1]) {
    const ear = new THREE.Mesh(new RoundedBoxGeometry(0.04, 0.12, 0.1, 2, 0.01), metalMat);
    ear.position.set(sgn * 0.14, 0.14, 0);
    root.add(ear);
    const knuckle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.06, 10), foilMat);
    knuckle.rotation.z = Math.PI / 2;
    knuckle.position.set(sgn * 0.17, 0.17, 0);
    root.add(knuckle);
  }

  const panelGroup = new THREE.Group();
  panelGroup.position.y = 0.17;
  root.add(panelGroup);

  // Aluminum bezel frame + PV cell face + textured carbon backplate
  const frame = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.06, 0.042, height + 0.06, 2, 0.012),
    metalMat
  );
  frame.castShadow = true;
  frame.receiveShadow = true;
  panelGroup.add(frame);

  const cellPlate = new THREE.Mesh(new THREE.BoxGeometry(width, 0.048, height), [
    metalMat, metalMat, cellMat, carbonMat, metalMat, metalMat,
  ]);
  cellPlate.castShadow = true;
  panelGroup.add(cellPlate);

  // Edge bezel clamp brackets & busbar rail caps
  for (const sx of [-width * 0.36, 0, width * 0.36]) {
    for (const sz of [-1, 1]) {
      const clamp = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.056, 0.045, 2, 0.008), darkMetal);
      clamp.position.set(sx, 0, sz * (height * 0.5 + 0.018));
      panelGroup.add(clamp);
    }
  }

  // Rear carbon structural spine ribs & anodized power junction box
  const spine = new THREE.Mesh(new RoundedBoxGeometry(width * 0.88, 0.032, 0.075, 2, 0.008), carbonMat);
  spine.position.y = -0.036;
  panelGroup.add(spine);
  for (const rx of [-width * 0.32, 0, width * 0.32]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.025, height * 0.88), carbonMat);
    rib.position.set(rx, -0.034, 0);
    panelGroup.add(rib);
  }
  const jbox = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.055, 0.15, 2, 0.01), darkMetal);
  jbox.position.set(0, -0.046, 0);
  panelGroup.add(jbox);
  const jboxLead = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.025, 0.07, 2, 0.006), foilMat);
  jboxLead.position.set(0, -0.072, 0);
  panelGroup.add(jboxLead);

  let normalArrow = null;
  if (showArrow) {
    normalArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.04, 0), 0.75, 0x38bdf8, 0.16, 0.085);
    panelGroup.add(normalArrow);
  }

  return { root, panelGroup, cellMat, normalArrow };
}

/** High-detail Artemis-class Lunar Lander with RCS quads, lathed descent bell, 4 shock-strut legs, & X-ray internals. */
export function buildLanderModel({ withDish = true } = {}) {
  const group = new THREE.Group();
  const foilMat = makeGoldFoilMat();
  const foilAccentMat = makeGoldFoilMat({ color: 0xfcd34d, roughness: 0.26 });
  const metalMat = makeMetalMat(0xb8c4d4, 0.26, 0.85);
  const darkMetal = makeMetalMat(0x334155, 0.42, 0.78);
  const whiteRadMat = makeRadiatorMat();

  const outerMeshes = [];
  const addOuter = (m) => { outerMeshes.push(m); group.add(m); return m; };

  // Main octagonal gold MLI bus
  const body = addOuter(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.62, 0.56, 8), foilMat));
  body.position.y = 0.72;
  body.castShadow = true;
  body.receiveShadow = true;

  // Lower & upper machined aluminum structural collar rings
  const botRing = new THREE.Mesh(new THREE.CylinderGeometry(0.635, 0.635, 0.06, 8), darkMetal);
  botRing.position.y = 0.44;
  botRing.castShadow = true;
  const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.055, 8), metalMat);
  topDeck.position.y = 1.02;
  topDeck.castShadow = true;
  topDeck.receiveShadow = true;
  group.add(botRing, topDeck);

  // Corner gold MLI thermal blankets & white radiator louvers on alternating faces
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2;
    const radPanel = addOuter(new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.36, 0.04, 2, 0.01), i % 2 === 0 ? whiteRadMat : foilAccentMat));
    radPanel.position.set(Math.sin(ang) * 0.56, 0.72, Math.cos(ang) * 0.56);
    radPanel.rotation.y = ang;

    // 45° Corner RCS thruster quad pods (4 nozzles each!)
    const cAng = ang + Math.PI / 4;
    const quad = new THREE.Group();
    quad.position.set(Math.sin(cAng) * 0.61, 0.96, Math.cos(cAng) * 0.61);
    quad.rotation.y = cAng;
    const pod = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.1, 0.12, 2, 0.015), darkMetal);
    quad.add(pod);
    const nozzleGeo = new THREE.CylinderGeometry(0.012, 0.025, 0.055, 8, 1, true);
    const nDirs = [
      [[0, 0.055, 0.03], [0, 0, 0]],
      [[0, -0.055, 0.03], [Math.PI, 0, 0]],
      [[0.058, 0, 0.03], [0, 0, -Math.PI / 2]],
      [[-0.058, 0, 0.03], [0, 0, Math.PI / 2]],
    ];
    for (const [np, nr] of nDirs) {
      const nz = new THREE.Mesh(nozzleGeo, metalMat);
      nz.position.set(...np);
      nz.rotation.set(...nr);
      quad.add(nz);
    }
    group.add(quad);
  }

  // Lathed parabolic regeneratively cooled descent engine bell
  const bellPts = [
    new THREE.Vector2(0.09, 0.24),
    new THREE.Vector2(0.075, 0.19),
    new THREE.Vector2(0.14, 0.11),
    new THREE.Vector2(0.21, 0.02),
    new THREE.Vector2(0.24, -0.06),
  ];
  const bellGeo = new THREE.LatheGeometry(bellPts, 24);
  const bellMat = new THREE.MeshStandardMaterial({ color: 0x3b4559, metalness: 0.88, roughness: 0.28, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  const nozzle = new THREE.Mesh(bellGeo, bellMat);
  nozzle.position.y = 0.24;
  nozzle.castShadow = true;
  group.add(nozzle);
  for (const ry of [0.22, 0.29]) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(ry === 0.22 ? 0.215 : 0.165, 0.012, 6, 24), metalMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    group.add(rib);
  }

  // Internal X-ray core assembly: titanium propellant spheres + glowing Li-ion battery core + avionics
  const innerGroup = new THREE.Group();
  group.add(innerGroup);

  const coreBat = new THREE.Mesh(
    new RoundedBoxGeometry(0.32, 0.26, 0.32, 3, 0.03),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8, roughness: 0.25 })
  );
  coreBat.position.y = 0.72;
  innerGroup.add(coreBat);

  const tankMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const oxMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.65, roughness: 0.25, emissive: 0x0369a1, emissiveIntensity: 0.25 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 14), i % 2 === 0 ? tankMat : oxMat);
    tank.position.set(Math.cos(a) * 0.3, 0.68, Math.sin(a) * 0.3);
    innerGroup.add(tank);
    // Feed manifold piping linking propellant spheres to descent engine center
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6), metalMat);
    pipe.position.set(Math.cos(a) * 0.15, 0.52, Math.sin(a) * 0.15);
    pipe.rotation.z = Math.cos(a) * 0.65;
    pipe.rotation.x = -Math.sin(a) * 0.65;
    innerGroup.add(pipe);
  }

  // Dual vernier attitude thruster nozzles flanking engine skirt
  for (const sgn of [-1, 1]) {
    const vNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.036, 0.11, 10, 1, true), bellMat);
    vNozzle.position.set(sgn * 0.34, 0.36, 0);
    vNozzle.rotation.z = -sgn * 0.16;
    group.add(vNozzle);
  }

  // 4 Articulated telescoping shock-absorber landing legs & crush-core dish footpads
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const topAnchor = new THREE.Vector3(Math.cos(ang) * 0.52, 0.74, Math.sin(ang) * 0.52);
    const botAnchor = new THREE.Vector3(Math.cos(ang) * 0.56, 0.44, Math.sin(ang) * 0.56);
    const footPos = new THREE.Vector3(Math.cos(ang) * 0.88, 0.04, Math.sin(ang) * 0.88);

    // Primary telescoping upper strut + chrome damper piston
    const mid = topAnchor.clone().lerp(footPos, 0.55);
    const upperLen = topAnchor.distanceTo(mid);
    const upperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, upperLen, 10), foilMat);
    upperStrut.position.copy(topAnchor).add(mid).multiplyScalar(0.5);
    upperStrut.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(topAnchor).normalize());
    upperStrut.castShadow = true;
    group.add(upperStrut);

    const lowerLen = mid.distanceTo(footPos);
    const lowerPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, lowerLen, 10), metalMat);
    lowerPiston.position.copy(mid).add(footPos).multiplyScalar(0.5);
    lowerPiston.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), footPos.clone().sub(mid).normalize());
    lowerPiston.castShadow = true;
    group.add(lowerPiston);

    // A-frame twin secondary drag struts from lower collar to knee joint
    for (const sgn of [-1, 1]) {
      const perp = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).multiplyScalar(sgn * 0.14);
      const aStart = botAnchor.clone().add(perp);
      const sLen = aStart.distanceTo(mid);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, sLen, 6), darkMetal);
      brace.position.copy(aStart).add(mid).multiplyScalar(0.5);
      brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(aStart).normalize());
      group.add(brace);
    }

    // Lathed circular crushable footpad with upturned dust-skid rim
    const padPts = [
      new THREE.Vector2(0, 0.015),
      new THREE.Vector2(0.15, 0.004),
      new THREE.Vector2(0.21, 0.045),
      new THREE.Vector2(0.195, 0.055),
      new THREE.Vector2(0.14, 0.02),
      new THREE.Vector2(0.05, 0.045),
      new THREE.Vector2(0, 0.045),
    ];
    const pad = new THREE.Mesh(new THREE.LatheGeometry(padPts, 18), metalMat);
    pad.position.set(footPos.x, 0, footPos.z);
    pad.castShadow = true;
    pad.receiveShadow = true;
    group.add(pad);
  }

  // Top deck Star Tracker optical baffle + omni whip antenna
  const starTracker = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.14, 12), darkMetal);
  starTracker.position.set(0.28, 1.09, -0.24);
  starTracker.rotation.set(-0.35, 0, -0.25);
  group.add(starTracker);

  const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.34, 6), metalMat);
  whip.position.set(0.32, 1.21, 0.25);
  group.add(whip);

  let dishAssembly = null;
  if (withDish) {
    dishAssembly = buildParabolicDishAssembly({ radius: 0.2, accentColor: 0x38bdf8 });
    dishAssembly.azGroup.position.set(-0.28, 1.04, 0.22);
    dishAssembly.azGroup.rotation.y = -0.6;
    dishAssembly.elGroup.rotation.x = -0.45;
    group.add(dishAssembly.azGroup);
  }

  const setXRay = (flag) => {
    const op = flag ? 0.2 : 1.0;
    foilMat.opacity = op;
    foilAccentMat.opacity = op;
    whiteRadMat.opacity = flag ? 0.22 : 1.0;
    whiteRadMat.transparent = flag;
    foilMat.depthWrite = !flag;
    foilAccentMat.depthWrite = !flag;
  };

  return { group, outerMeshes, innerGroup, dishAssembly, setXRay };
}

/** Sculpted lunar terrain patch with craters, regolith normal map, and scattered angular basalt rocks. */
export function buildLunarTerrainPatch({
  radius = 7.5,
  segs = 72,
  seed = 101,
  craters = [
    [-2.8, -1.9, 1.2, 0.24],
    [3.3, 2.2, 1.45, 0.28],
    [-3.7, 2.7, 0.95, 0.19],
    [2.5, -3.2, 1.25, 0.22],
    [5.2, -1.1, 1.9, 0.36],
    [-5.0, -3.5, 2.1, 0.40],
  ],
  rocks = 26,
  variant = 'highland',
  flatCenterR = 1.25,
} = {}) {
  const rand = mulberry32(seed);
  const geo = new THREE.CircleGeometry(radius, segs, 0, Math.PI * 2);
  // CircleGeometry doesn't subdivide radially, so use PlaneGeometry masked or polar radial grid!
  geo.dispose();

  const rings = Math.max(24, Math.floor(segs * 0.6));
  const sectors = Math.max(36, segs);
  const pGeo = new THREE.BufferGeometry();
  const verts = [];
  const uvs = [];
  const indices = [];

  for (let rIdx = 0; rIdx <= rings; rIdx++) {
    const rf = rIdx / rings;
    const rad = rf * radius;
    for (let sIdx = 0; sIdx <= sectors; sIdx++) {
      const ang = (sIdx / sectors) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      let y = 0.035 * Math.sin(x * 0.55) * Math.cos(z * 0.48) + 0.018 * Math.cos(x * 1.1 - z * 0.9);
      const d0 = Math.hypot(x, z);
      if (d0 > flatCenterR) {
        const blend = Math.min(1, (d0 - flatCenterR) / 0.8);
        let cy = 0;
        for (const [cx, cz, cr, cd] of craters) {
          const r = Math.hypot(x - cx, z - cz);
          if (r < cr) {
            const t = r / cr;
            cy -= cd * (1 - t * t);
          } else if (r < cr * 1.32) {
            const t = (r - cr) / (cr * 0.32);
            cy += cd * 0.24 * Math.sin(t * Math.PI);
          }
        }
        if (d0 > radius * 0.72) {
          cy += (d0 - radius * 0.72) * 0.16 * (0.65 + 0.35 * Math.sin(ang * 5 + 0.7));
        }
        y += cy * blend;
      } else {
        y *= 0.25;
      }
      verts.push(x, y, z);
      uvs.push(x / (radius * 2) + 0.5, z / (radius * 2) + 0.5);
    }
  }
  const stride = sectors + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < sectors; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  pGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  pGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  pGeo.setIndex(indices);
  pGeo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: getRegolithTexture(variant),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.94,
    metalness: 0.04,
  });

  const group = new THREE.Group();
  const terrain = new THREE.Mesh(pGeo, mat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // Dark basalt diorama pedestal skirt
  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x161d2c, roughness: 0.9, metalness: 0.1 });
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 0.36, sectors, 1, false), skirtMat);
  skirt.position.y = -0.19;
  skirt.receiveShadow = true;
  group.add(skirt);

  // Scattered angular lunar basalt rocks
  const rockMat = new THREE.MeshStandardMaterial({
    color: variant === 'mars' ? 0x5c2d1c : variant === 'earth' ? 0x57534e : 0x64748b,
    roughness: 0.88,
    metalness: 0.06,
  });
  for (let i = 0; i < rocks; i++) {
    const a = rand() * Math.PI * 2;
    const distR = flatCenterR + 0.25 + rand() * (radius - flatCenterR - 0.9);
    const rx = Math.cos(a) * distR;
    const rz = Math.sin(a) * distR;
    const rScale = 0.04 + Math.pow(rand(), 2) * 0.16;
    const rg = new THREE.DodecahedronGeometry(rScale, 0);
    const pos = rg.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      pos.setY(k, pos.getY(k) * (0.55 + rand() * 0.35));
    }
    rg.computeVertexNormals();
    const rock = new THREE.Mesh(rg, rockMat);
    rock.position.set(rx, rScale * 0.35, rz);
    rock.rotation.set(rand() * 0.6, rand() * Math.PI * 2, rand() * 0.6);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);
  }

  return { group, terrain, mat, rockMat };
}

/** 360-degree 3D mountain skyline mesh + glowing crest contour built directly from real NASA LOLA horizon angles. */
export function buildLolaHorizonRing({ innerR = 4.2, outerR = 11.5, azSamples = 180, heightScale = 1.0 } = {}) {
  const geo = new THREE.BufferGeometry();
  const rings = 10;
  const verts = [];
  const colors = [];
  const indices = [];

  for (let r = 0; r <= rings; r++) {
    const rf = r / rings;
    const rad = innerR + (outerR - innerR) * rf;
    for (let s = 0; s <= azSamples; s++) {
      const az = (s / azSamples) * 360;
      const azRad = (az * Math.PI) / 180;
      verts.push(Math.sin(azRad) * rad, 0, Math.cos(azRad) * rad);
      const shade = 0.46 + rf * 0.42;
      colors.push(shade * 0.9, shade * 0.96, shade * 1.06);
    }
  }
  const stride = azSamples + 1;
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < azSamples; s++) {
      const a = r * stride + s;
      const b = a + stride;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: getRegolithTexture('highland'),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.88,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;

  // Crisp glowing horizon ridge crest contour line
  const crestPts = Array.from({ length: azSamples }, () => new THREE.Vector3());
  const crestGeo = new THREE.BufferGeometry().setFromPoints(crestPts);
  const crestLine = new THREE.LineLoop(
    crestGeo,
    new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.65 })
  );
  mesh.add(crestLine);

  const updateHorizon = (horizonAtFn, horizonData) => {
    const pos = geo.attributes.position;
    const col = geo.attributes.color;
    const cPos = crestGeo.attributes.position;
    const crestRing = Math.round(rings * 0.78);
    for (let r = 0; r <= rings; r++) {
      const rf = r / rings;
      const rad = innerR + (outerR - innerR) * rf;
      for (let s = 0; s <= azSamples; s++) {
        const az = (s / azSamples) * 360;
        const elDeg = horizonData ? horizonAtFn(horizonData, az % 360) : 2.5 * Math.sin((az * Math.PI) / 90);
        const ridgeProfile = rf < 0.78 ? Math.pow(rf / 0.78, 1.35) : 1.0 - (rf - 0.78) * 1.4;
        const h = Math.max(-0.2, Math.tan((Math.max(-2, elDeg) * Math.PI) / 180) * outerR * 0.95 * heightScale * ridgeProfile);
        const idx = r * stride + s;
        pos.setY(idx, h);
        const crest = Math.min(1, 0.52 + Math.max(0, h) * 0.28);
        col.setXYZ(idx, crest * 0.88, crest * 0.95, crest * 1.06);
        if (r === crestRing && s < azSamples) {
          cPos.setXYZ(s, pos.getX(idx), h + 0.03, pos.getZ(idx));
        }
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    cPos.needsUpdate = true;
    geo.computeVertexNormals();
  };

  return { mesh, mat, crestLine, updateHorizon };
}

/** Lightweight animated particle cloud helper for dust, cryo vapor, boil-off, and energy streams. */
export function buildParticleStream({ count = 48, color = 0x94a3b8, size = 0.16, additive = false, opacity = 0.75 } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const meta = Array.from({ length: count }, (_, i) => ({
    phase: i / count,
    vx: 0,
    vy: 0,
    vz: 0,
  }));
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    map: getSoftParticleTexture(),
    color,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, mat, pos, meta, count };
}
