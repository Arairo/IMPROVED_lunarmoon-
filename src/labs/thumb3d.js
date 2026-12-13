// Offscreen Three.js studio miniature thumbnail renderer for the Lunar Science Labs catalog.
// Renders all 12 3D lab models through ONE temporary WebGLRenderer on transparent studio backdrops
// with bright RoomEnvironment PBR lighting and soft contact shadows, then caches crisp 4:3 PNGs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  mulberry32,
  makeGoldFoilMat,
  makeMetalMat,
  makeCarbonMat,
  makeRadiatorMat,
  makeSolarPanelMat,
  buildTriangularTrussMastSegment,
  buildLanderModel,
  buildSolarWingAssembly,
  buildParabolicDishAssembly,
  buildLunarTerrainPatch,
  buildContouredRectSkirt,
  sampleLunarRelief,
  evalLunarCraters,
  createAngularBoulderGeo,
} from './kit3d.js';
import {
  getEarthTexture,
  getEarthCloudsTexture,
  getMoonTexture,
  getRegolithTexture,
  getRegolithNormalTexture,
  getStrataTexture,
} from './textures3d.js';

const thumbCache = new Map();
let activeJobId = 0;

const NASA_TEXTURE_LABS = new Set(['comms', 'rocket', 'eclipse', 'tides']);

function buildOrbitalPlanetPair(earthR = 0.56, moonR = 0.24) {
  const earthMat = new THREE.MeshStandardMaterial({
    map: getEarthTexture(),
    roughness: 0.48,
    metalness: 0.05,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(earthR, 36, 28), earthMat);
  earth.castShadow = true;
  earth.receiveShadow = true;

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(earthR * 1.028, 32, 22),
    new THREE.MeshStandardMaterial({
      map: getEarthCloudsTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    })
  );
  earth.add(clouds);

  const moonMat = new THREE.MeshStandardMaterial({
    map: getMoonTexture(),
    roughness: 0.86,
    metalness: 0.04,
  });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(moonR, 28, 22), moonMat);
  moon.castShadow = true;
  moon.receiveShadow = true;

  return { earth, moon, moonMat };
}

function buildMiniDiorama(id) {
  const root = new THREE.Group();
  const metalMat = makeMetalMat(0xd4dde8, 0.24, 0.86);
  const darkMat = makeMetalMat(0x2d3748, 0.42, 0.8);
  const foilMat = makeGoldFoilMat();
  const carbonMat = makeCarbonMat();
  const radMat = makeRadiatorMat();

  if (id === 'solar') {
    const pad = buildLunarTerrainPatch({
      radius: 1.95,
      segs: 48,
      seed: 101,
      craters: [[-1.1, 0.9, 0.52, 0.14], [1.15, -0.85, 0.58, 0.15]],
      rocks: 10,
      flatCenterR: 0.85,
    });
    pad.group.position.y = 0.38;
    root.add(pad.group);

    const lander = buildLanderModel({ withDish: true });
    lander.group.scale.setScalar(0.88);
    lander.group.position.y = 0.38;
    root.add(lander.group);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.52, 10), metalMat);
    mast.position.set(0, 1.46, 0);
    mast.castShadow = true;
    root.add(mast);

    const wing = buildSolarWingAssembly({ width: 1.44, height: 0.86, showArrow: true });
    wing.root.position.set(0, 1.72, 0);
    wing.panelGroup.rotation.x = Math.PI / 2 - 0.12;
    wing.panelGroup.rotation.z = -0.18;
    root.add(wing.root);
    return { root, cam: [3.4, 2.55, 3.85], target: [0, 0.92, 0], fov: 32 };
  }

  if (id === 'horizon') {
    const pad = buildLunarTerrainPatch({
      radius: 2.05,
      segs: 48,
      seed: 202,
      craters: [[-1.2, 0.85, 0.5, 0.12], [1.1, 0.95, 0.48, 0.12]],
      rocks: 10,
      flatCenterR: 0.78,
    });
    pad.group.position.y = 0.38;
    root.add(pad.group);

    // Sculpted back mountain rim arc
    const rimGeo = new THREE.BufferGeometry();
    const verts = [];
    const cols = [];
    const idx = [];
    const segs = 40;
    const rings = 8;
    for (let r = 0; r <= rings; r++) {
      const rf = r / rings;
      const rad = 1.45 + rf * 0.75;
      for (let s = 0; s <= segs; s++) {
        const a = Math.PI * 0.82 + (s / segs) * Math.PI * 1.16;
        const ridge = Math.sin((s / segs) * Math.PI) * (0.58 + 0.24 * Math.sin(a * 5)) * Math.sin(rf * Math.PI);
        verts.push(Math.cos(a) * rad, 0.36 + ridge, Math.sin(a) * rad);
        const shade = 0.7 + ridge * 0.45;
        cols.push(shade * 0.92, shade * 0.96, shade);
      }
    }
    const stride = segs + 1;
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = r * stride + s;
        const b = a + stride;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    rimGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    rimGeo.setIndex(idx);
    rimGeo.computeVertexNormals();
    const rim = new THREE.Mesh(
      rimGeo,
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: getRegolithTexture('highland'),
        normalMap: getRegolithNormalTexture(),
        roughness: 0.9,
        side: THREE.DoubleSide,
      })
    );
    rim.castShadow = true;
    rim.receiveShadow = true;
    root.add(rim);

    const lander = buildLanderModel({ withDish: false });
    lander.group.scale.setScalar(0.68);
    lander.group.position.y = 0.38;
    root.add(lander.group);

    for (let i = 0; i < 2; i++) {
      const m = buildTriangularTrussMastSegment({ radius: 0.088 - i * 0.015, height: 0.62, bays: 3, chordR: 0.011, mat: i === 0 ? metalMat : darkMat });
      m.position.y = 1.38 + i * 0.58;
      root.add(m);
    }
    const wing = buildSolarWingAssembly({ width: 0.95, height: 0.58, showArrow: false });
    wing.root.scale.setScalar(0.75);
    wing.root.position.y = 2.28;
    wing.panelGroup.rotation.x = Math.PI / 2 - 0.15;
    root.add(wing.root);
    return { root, cam: [3.6, 2.6, 4.2], target: [0, 1.2, 0], fov: 32 };
  }

  if (id === 'comms') {
    const pad = buildLunarTerrainPatch({
      radius: 1.9,
      segs: 46,
      seed: 303,
      craters: [[1.05, 0.9, 0.5, 0.12], [-1.15, -0.75, 0.55, 0.13]],
      rocks: 9,
      flatCenterR: 0.78,
    });
    pad.group.position.y = 0.38;
    root.add(pad.group);

    const lander = buildLanderModel({ withDish: false });
    lander.group.scale.setScalar(0.74);
    lander.group.position.set(-0.35, 0.38, 0.15);
    root.add(lander.group);

    const dish = buildParabolicDishAssembly({ radius: 0.44, accentColor: 0x0284c7 });
    dish.azGroup.position.set(-0.35, 1.15, 0.15);
    dish.azGroup.rotation.y = 0.9;
    dish.elGroup.rotation.x = -0.62;
    root.add(dish.azGroup);

    const { earth } = buildOrbitalPlanetPair(0.36, 0.15);
    earth.position.set(1.12, 2.05, -0.55);
    root.add(earth);

    const p0 = new THREE.Vector3(-0.32, 1.35, 0.12);
    const p1 = new THREE.Vector3(1.12, 2.05, -0.55);
    const dir = p1.clone().sub(p0);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    for (const frac of [0.28, 0.5, 0.72]) {
      const wave = new THREE.Mesh(
        new THREE.TorusGeometry(0.08 + frac * 0.18, 0.014, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.65 })
      );
      wave.position.copy(p0).addScaledVector(dir, frac);
      wave.quaternion.copy(q);
      root.add(wave);
    }
    return { root, cam: [3.35, 2.45, 4.05], target: [0.2, 1.15, -0.1], fov: 32 };
  }

  if (id === 'battery') {
    const pad = buildLunarTerrainPatch({
      radius: 2.3,
      segs: 44,
      seed: 404,
      craters: [[-1.4, -1.2, 0.52, 0.11], [1.45, 1.25, 0.55, 0.12]],
      rocks: 8,
      flatCenterR: 1.55,
    });
    pad.group.position.y = 0.36;
    root.add(pad.group);

    const rig = new THREE.Group();
    rig.position.y = 0.36;
    const deck = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.1, 1.25, 2, 0.02), carbonMat);
    deck.position.y = 0.35;
    deck.castShadow = true;
    rig.add(deck);
    for (const lx of [-1.05, 1.05]) {
      for (const lz of [-0.5, 0.5]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.36, 8), foilMat);
        leg.position.set(lx * 1.08, 0.18, lz * 1.1);
        leg.rotation.z = -Math.sign(lx) * 0.22;
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.035, 12), metalMat);
        fp.position.set(lx * 1.16, 0.02, lz * 1.16);
        rig.add(leg, fp);
      }
    }
    // Left solar mast & wing
    const mast = buildTriangularTrussMastSegment({ radius: 0.06, height: 0.92, bays: 4, chordR: 0.01, mat: metalMat });
    mast.position.set(-0.92, 0.84, 0);
    rig.add(mast);
    const wing = buildSolarWingAssembly({ width: 0.96, height: 0.66, showArrow: false });
    wing.root.position.set(-0.92, 1.32, 0);
    wing.panelGroup.rotation.x = Math.PI / 2 - 0.18;
    rig.add(wing.root);

    // Center cutaway Kapton battery rack with glowing emerald SOC cells
    const bay = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.64, 0.78, 2, 0.02), foilMat);
    bay.position.set(0, 0.72, -0.04);
    bay.castShadow = true;
    rig.add(bay);
    for (let c = 0; c < 6; c++) {
      const cell = new THREE.Mesh(
        new RoundedBoxGeometry(0.08, 0.44, 0.2, 2, 0.01),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.75 })
      );
      cell.position.set(-0.35 + c * 0.14, 0.72, 0.34);
      rig.add(cell);
    }

    // Right finned heater chassis
    const loadChassis = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.5, 0.68, 2, 0.02), darkMat);
    loadChassis.position.set(0.92, 0.66, 0);
    loadChassis.castShadow = true;
    rig.add(loadChassis);
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.8 });
    for (let i = 0; i < 3; i++) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), coilMat);
      coil.position.set(0.92, 0.52 + i * 0.1, 0.36);
      rig.add(coil);
    }
    root.add(rig);
    return { root, cam: [3.25, 2.3, 4.15], target: [0, 0.94, 0], fov: 32 };
  }

  if (id === 'rocket') {
    const { earth, moon } = buildOrbitalPlanetPair(0.68, 0.32);
    earth.position.set(-0.92, 0.95, 0.1);
    moon.position.set(1.18, 1.55, -0.35);
    root.add(earth, moon);

    const orbRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.01, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    orbRing.position.copy(earth.position);
    orbRing.rotation.x = Math.PI / 2 - 0.32;
    root.add(orbRing);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.38, 0.98, 0.45),
      new THREE.Vector3(0.05, 1.48, 0.42),
      new THREE.Vector3(0.62, 1.66, 0.06),
      new THREE.Vector3(0.98, 1.54, -0.18),
    ]);
    const arc = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 36, 0.022, 8, false),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45 })
    );
    root.add(arc);

    const craft = buildLanderModel({ withDish: false });
    craft.group.scale.setScalar(0.28);
    craft.group.position.set(0.18, 1.56, 0.36);
    craft.group.rotation.z = -1.15;
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.34, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf97316, emissiveIntensity: 1.0 })
    );
    plume.position.set(-0.02, 1.47, 0.36);
    plume.rotation.z = 1.9;
    root.add(craft.group, plume);
    return { root, cam: [0.4, 2.05, 4.65], target: [0.1, 1.15, 0], fov: 32 };
  }

  if (id === 'gravity') {
    const w = 4.2;
    const d = 2.0;
    const gY = (x, z) => {
      const az = Math.abs(z);
      if (az < 0.45) return 0;
      const b = Math.min(1, (az - 0.45) / 0.45);
      return (sampleLunarRelief(x, z, 606) * 1.1 + evalLunarCraters(x, z, [[-1.0, 0.72, 0.42, 0.1], [1.1, -0.72, 0.48, 0.11]]).y) * b;
    };
    const tGeo = new THREE.PlaneGeometry(w, d, 44, 22);
    tGeo.rotateX(-Math.PI / 2);
    const tPos = tGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) tPos.setY(i, gY(tPos.getX(i), tPos.getZ(i)));
    tGeo.computeVertexNormals();
    const slab = new THREE.Group();
    slab.position.y = 0.36;
    const topMesh = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({ map: getRegolithTexture('highland'), normalMap: getRegolithNormalTexture(), roughness: 0.92 })
    );
    topMesh.receiveShadow = true;
    const skirtMat = new THREE.MeshStandardMaterial({ map: getStrataTexture(), roughness: 0.92, side: THREE.DoubleSide });
    slab.add(topMesh, buildContouredRectSkirt({ width: w, depth: d, segsX: 44, segsZ: 22, heightAt: gY, bottomY: -0.34, strataMat: skirtMat }));

    // Launcher at x = -1.55
    const launcher = new THREE.Group();
    launcher.position.set(-1.52, 0, 0);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.1, 14), darkMat);
    base.position.y = 0.05;
    const gun = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.14, 0.16, 2, 0.02), foilMat);
    gun.position.set(0.14, 0.24, 0);
    gun.rotation.z = 0.65;
    launcher.add(base, gun);
    slab.add(launcher);

    // Bullseye target at x = +1.45
    const tgtRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 28), new THREE.MeshStandardMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
    tgtRing.rotation.x = -Math.PI / 2;
    tgtRing.position.set(1.42, 0.015, 0);
    const tgtCore = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), new THREE.MeshStandardMaterial({ color: 0xfacc15, side: THREE.DoubleSide }));
    tgtCore.rotation.x = -Math.PI / 2;
    tgtCore.position.set(1.42, 0.018, 0);
    slab.add(tgtRing, tgtCore);

    // Parabolic flight arc & winged probe
    const pts = [];
    for (let i = 0; i <= 28; i++) {
      const f = i / 28;
      pts.push(new THREE.Vector3(-1.3 + f * 2.72, 0.36 + Math.sin(f * Math.PI) * 1.15, 0));
    }
    const arc = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.024, 8, false),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x38bdf8, emissiveIntensity: 0.55 })
    );
    slab.add(arc);

    const probe = new THREE.Group();
    probe.position.set(0.08, 1.5, 0);
    const pb = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.2, 12), foilMat);
    pb.rotation.z = Math.PI / 2;
    const pn = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 12), metalMat);
    pn.rotation.z = -Math.PI / 2;
    pn.position.x = 0.18;
    probe.add(pb, pn);
    slab.add(probe);
    root.add(slab);
    return { root, cam: [0.55, 2.55, 5.45], target: [0, 0.85, 0], fov: 32 };
  }

  if (id === 'thermal') {
    const sw = 2.85;
    const thCraters = [[-0.65, 0.45, 0.62, 0.2], [0.68, -0.58, 0.54, 0.16]];
    const thY = (x, z) => {
      const pad = Math.min(1, Math.max(0, (Math.hypot(x - 0.55, z - 0.45) - 0.34) / 0.35));
      return sampleLunarRelief(x, z, 707) * 0.8 + evalLunarCraters(x, z, thCraters).y * pad;
    };
    const tGeo = new THREE.PlaneGeometry(sw, sw, 40, 40);
    tGeo.rotateX(-Math.PI / 2);
    const tPos = tGeo.attributes.position;
    const cols = new Float32Array(tPos.count * 3);
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      tPos.setY(i, thY(x, z));
      const { shade } = evalLunarCraters(x, z, thCraters);
      const frost = Math.max(0, 1 - Math.hypot(x + 0.65, z - 0.45) / 0.55);
      const b = Math.max(0.68, Math.min(1.15, 0.95 + shade));
      cols[i * 3] = b * (1 - frost * 0.12);
      cols[i * 3 + 1] = b;
      cols[i * 3 + 2] = Math.min(1.2, b * (1.03 + frost * 0.18));
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    tGeo.computeVertexNormals();

    const slice = new THREE.Group();
    slice.position.y = 0.42;
    const mesh = new THREE.Mesh(
      tGeo,
      new THREE.MeshStandardMaterial({ map: getRegolithTexture('highland'), normalMap: getRegolithNormalTexture(), vertexColors: true, roughness: 0.9 })
    );
    mesh.receiveShadow = true;
    const strataMat = new THREE.MeshStandardMaterial({ map: getStrataTexture(), roughness: 0.92, side: THREE.DoubleSide });
    slice.add(mesh, buildContouredRectSkirt({ width: sw, depth: sw, segsX: 40, segsZ: 40, heightAt: thY, bottomY: -0.4, strataMat }));

    const randR = mulberry32(711);
    const rMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
    for (let i = 0; i < 8; i++) {
      const rx = (randR() - 0.5) * 2.2;
      const rz = (randR() - 0.5) * 2.2;
      if (Math.hypot(rx - 0.55, rz - 0.45) < 0.45) continue;
      const rs = 0.045 + randR() * 0.06;
      const r = new THREE.Mesh(createAngularBoulderGeo(rs, 740 + i), rMat);
      r.position.set(rx, thY(rx, rz) + rs * 0.15, rz);
      r.castShadow = true;
      slice.add(r);
    }

    // Diviner radiometer tripod
    const tripod = new THREE.Group();
    tripod.position.set(0.55, thY(0.55, 0.45), 0.45);
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.62, 6), metalMat);
      leg.position.set(Math.cos(a) * 0.18, 0.29, Math.sin(a) * 0.18);
      leg.rotation.z = Math.cos(a) * 0.42;
      leg.rotation.x = -Math.sin(a) * 0.42;
      leg.castShadow = true;
      tripod.add(leg);
    }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.72, 8), metalMat);
    mast.position.y = 0.62;
    const box = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.19, 0.25, 2, 0.02), foilMat);
    box.position.y = 1.02;
    box.castShadow = true;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.33, 0.04, 16), radMat);
    cap.position.y = 1.2;
    const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.015, 8, 24), darkMat);
    capRim.rotation.x = Math.PI / 2;
    capRim.position.y = 1.2;
    const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xea580c, emissiveIntensity: 0.7 }));
    probe.position.set(-0.36, 0.08, -0.18);
    tripod.add(mast, box, cap, capRim, probe);
    slice.add(tripod);
    root.add(slice);
    return { root, cam: [2.8, 2.35, 3.25], target: [0, 0.66, 0], fov: 32 };
  }

  if (id === 'eclipse') {
    const { earth, moon, moonMat } = buildOrbitalPlanetPair(0.58, 0.26);
    earth.position.set(-1.12, 1.02, 0.15);
    moonMat.color.setHex(0xdc2626);
    moonMat.emissive = new THREE.Color(0x7f1d1d);
    moonMat.emissiveIntensity = 0.55;
    moon.position.set(1.18, 1.02, -0.15);
    root.add(earth, moon);

    const umbra = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.2, 2.75, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xb91c1c, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    umbra.rotation.z = Math.PI / 2;
    umbra.rotation.y = 0.12;
    umbra.position.set(0.18, 1.02, -0.02);
    const penumbra = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.85, 2.8, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x64748b, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    );
    penumbra.rotation.z = Math.PI / 2;
    penumbra.rotation.y = 0.12;
    penumbra.position.set(0.2, 1.02, -0.02);
    root.add(penumbra, umbra);
    return { root, cam: [0.35, 2.0, 4.75], target: [0, 1.0, 0], fov: 32 };
  }

  if (id === 'rover') {
    const slope = new THREE.Group();
    slope.position.set(0, 0.55, 0);
    slope.rotation.z = 0.24; // 14 deg visible ramp incline

    const w = 3.8;
    const d = 1.85;
    const rY = (x, z) => {
      const az = Math.abs(z);
      if (az > 0.46) return sampleLunarRelief(x, z, 909) * 0.9 + (az - 0.46) * 0.15;
      if (Math.abs(az - 0.34) < 0.12) return -0.02;
      return 0;
    };
    const rGeo = new THREE.PlaneGeometry(w, d, 42, 20);
    rGeo.rotateX(-Math.PI / 2);
    const rPos = rGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) rPos.setY(i, rY(rPos.getX(i), rPos.getZ(i)));
    rGeo.computeVertexNormals();
    const rampTop = new THREE.Mesh(
      rGeo,
      new THREE.MeshStandardMaterial({ map: getRegolithTexture('highland'), normalMap: getRegolithNormalTexture(), roughness: 0.92 })
    );
    rampTop.receiveShadow = true;
    const strataMat = new THREE.MeshStandardMaterial({ map: getStrataTexture(), roughness: 0.92, side: THREE.DoubleSide });
    slope.add(rampTop, buildContouredRectSkirt({ width: w, depth: d, segsX: 42, segsZ: 20, heightAt: rY, bottomY: -0.32, strataMat }));

    // Detailed VIPER Rover Miniature
    const rover = new THREE.Group();
    rover.position.set(-0.22, 0, 0);
    const body = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.28, 0.68, 2, 0.03), foilMat);
    body.position.y = 0.38;
    body.castShadow = true;
    const topDeck = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.05, 0.64, 2, 0.015), radMat);
    topDeck.position.y = 0.54;
    const rearSol = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.035, 0.62, 2, 0.01), makeSolarPanelMat());
    rearSol.position.set(-0.36, 0.68, 0);
    rearSol.rotation.z = 0.3;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.44, 8), metalMat);
    mast.position.set(0.36, 0.74, 0.1);
    const camHead = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.11, 0.24, 2, 0.015), foilMat);
    camHead.position.set(0.38, 0.98, 0.1);
    rover.add(body, topDeck, rearSol, mast, camHead);

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.35 });
    for (const wx of [-0.46, 0, 0.46]) {
      for (const wz of [-0.42, 0.42]) {
        const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.12, 16), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(wx, 0.15, wz);
        tire.castShadow = true;
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 10), metalMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.copy(tire.position);
        rover.add(tire, rim);
      }
    }
    const fArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0.15, 0.58, 0), 0.78, 0x16a34a, 0.14, 0.08);
    const nArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.15, 0.58, 0), 0.68, 0x0284c7, 0.14, 0.08);
    rover.add(fArrow, nArrow);
    slope.add(rover);
    root.add(slope);
    return { root, cam: [2.7, 2.25, 4.35], target: [0, 0.72, 0], fov: 32 };
  }

  if (id === 'crater') {
    const cs = 3.0;
    const crY = (x, z) => {
      const r = Math.hypot(x, z);
      if (r < 0.85) return -0.42 * (1 - (r / 0.85) ** 2);
      if (r < 1.2) return 0.11 * Math.sin(((r - 0.85) / 0.35) * Math.PI);
      return sampleLunarRelief(x, z, 1010) * 0.45;
    };
    const cGeo = new THREE.PlaneGeometry(cs, cs, 48, 48);
    cGeo.rotateX(-Math.PI / 2);
    const pos = cGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, crY(x, z));
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const ray = r >= 0.85 && r < 1.45 ? Math.max(0, Math.sin(ang * 9)) * (1 - (r - 0.85) / 0.6) * 0.25 : 0;
      const b = r < 0.85 ? 0.76 + (r / 0.85) * 0.22 : 0.96 + ray;
      cols[i * 3] = b;
      cols[i * 3 + 1] = b;
      cols[i * 3 + 2] = Math.min(1.2, b * 1.02);
    }
    cGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    cGeo.computeVertexNormals();

    const slab = new THREE.Group();
    slab.position.y = 0.56;
    const top = new THREE.Mesh(
      cGeo,
      new THREE.MeshStandardMaterial({ map: getRegolithTexture('highland'), normalMap: getRegolithNormalTexture(), vertexColors: true, roughness: 0.9 })
    );
    top.receiveShadow = true;
    const strataMat = new THREE.MeshStandardMaterial({ map: getStrataTexture(), roughness: 0.92, side: THREE.DoubleSide });
    slab.add(top, buildContouredRectSkirt({ width: cs, depth: cs, segsX: 48, segsZ: 48, heightAt: crY, bottomY: -0.56, strataMat }));

    const melt = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 24),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.95 })
    );
    melt.rotation.x = -Math.PI / 2;
    melt.position.y = -0.36;
    slab.add(melt);

    const ast = new THREE.Mesh(createAngularBoulderGeo(0.24, 1088), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 }));
    ast.position.set(0.68, 1.05, -0.32);
    ast.castShadow = true;
    const trail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.09, 1.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf97316, emissiveIntensity: 0.65, transparent: true, opacity: 0.55 })
    );
    trail.position.set(0.35, 0.52, -0.16);
    trail.rotation.set(0.18, 0, -0.58);
    slab.add(ast, trail);
    root.add(slab);
    return { root, cam: [2.85, 2.35, 3.25], target: [0, 0.58, 0], fov: 32 };
  }

  if (id === 'tides') {
    const { earth, moon } = buildOrbitalPlanetPair(0.62, 0.24);
    earth.position.set(-0.35, 1.02, 0);
    moon.position.set(1.38, 1.02, -0.2);
    root.add(earth, moon);

    const bulge = new THREE.Mesh(
      new THREE.SphereGeometry(0.69, 28, 22),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.34, roughness: 0.25, depthWrite: false })
    );
    bulge.position.copy(earth.position);
    bulge.scale.set(1.24, 0.94, 0.96);
    bulge.rotation.y = -0.12;
    root.add(bulge);

    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.012, 6, 64),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })
    );
    orbit.position.copy(earth.position);
    orbit.rotation.x = Math.PI / 2;
    root.add(orbit);
    return { root, cam: [1.15, 2.45, 4.45], target: [0.35, 0.96, 0], fov: 32 };
  }

  // ISRU
  const pad = buildLunarTerrainPatch({
    radius: 2.4,
    segs: 44,
    seed: 1212,
    craters: [[1.35, -1.2, 0.48, 0.1], [-1.4, 1.15, 0.5, 0.11]],
    rocks: 8,
    flatCenterR: 1.75,
  });
  pad.group.position.y = 0.38;
  root.add(pad.group);

  // Left: tripod auger + ice crystal bank
  const mound = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 0.42, 16),
    new THREE.MeshStandardMaterial({ map: getRegolithTexture('rim'), roughness: 0.9 })
  );
  mound.position.set(-1.18, 0.56, 0);
  const ice = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55 })
  );
  ice.position.set(-1.12, 0.82, 0.12);
  const auger = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.72, 8), foilMat);
  auger.position.set(-1.12, 1.05, 0);
  root.add(mound, ice, auger);

  // Center: PEM reactor + solar wing
  const rxFrame = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.62, 0.72, 2, 0.02), foilMat);
  rxFrame.position.set(0, 0.72, 0);
  rxFrame.castShadow = true;
  const rxMast = buildTriangularTrussMastSegment({ radius: 0.06, height: 0.58, bays: 3, chordR: 0.01, mat: metalMat });
  rxMast.position.set(0, 1.32, 0);
  const rxWing = buildSolarWingAssembly({ width: 1.1, height: 0.54, showArrow: false });
  rxWing.root.position.set(0, 1.64, 0);
  rxWing.panelGroup.rotation.x = Math.PI / 2 - 0.15;
  root.add(rxFrame, rxMast, rxWing.root);

  // Right: twin sunshielded LOX & LH2 dewars
  for (const [tx, tz, tr, th, colHex] of [[1.08, -0.26, 0.28, 0.76, 0x38bdf8], [1.46, 0.3, 0.24, 0.62, 0xf97316]]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr, th, 18), new THREE.MeshStandardMaterial({ color: colHex, emissive: colHex, emissiveIntensity: 0.45, roughness: 0.2 }));
    tank.position.set(tx, 0.38 + th / 2 + 0.14, tz);
    tank.castShadow = true;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(tr, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), radMat);
    cap.position.set(tx, 0.38 + th + 0.14, tz);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(tr * 1.48, tr * 1.05, 0.2, 16, 1, true), foilMat);
    shield.position.set(tx, 0.52, tz);
    root.add(tank, cap, shield);
  }
  return { root, cam: [3.45, 2.75, 4.95], target: [0.06, 0.92, 0], fov: 32 };
}

function snapStudioThumb(renderer, scene, camera, pmrem, id) {
  const { root, cam, target, fov } = buildMiniDiorama(id);
  scene.add(root);
  camera.fov = fov;
  camera.position.set(...cam);
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(root);
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => m.dispose());
    }
  });
  return url;
}

function renderBatch(container, idsToRender) {
  if (!idsToRender.length || typeof document === 'undefined') return;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  } catch {
    return; // Clean SVG fallback if WebGL is disabled
  }
  renderer.setPixelRatio(1);
  renderer.setSize(600, 400, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const scene = new THREE.Scene();
  scene.environment = envTex;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.15);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfffbeb, 1.85);
  key.position.set(4.8, 7.2, 5.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 20;
  key.shadow.camera.left = -3.2;
  key.shadow.camera.right = 3.2;
  key.shadow.camera.top = 3.2;
  key.shadow.camera.bottom = -3.2;
  key.shadow.bias = -0.0005;
  scene.add(key);
  const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.72);
  rimLight.position.set(-4.5, 3.0, -4.0);
  scene.add(rimLight);

  // Subtle floor shadow catcher so apparatuses float with a realistic soft studio contact shadow
  const shadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 14),
    new THREE.ShadowMaterial({ opacity: 0.16 })
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -0.02;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  const camera = new THREE.PerspectiveCamera(32, 1.5, 0.1, 60);

  for (const id of idsToRender) {
    try {
      const url = snapStudioThumb(renderer, scene, camera, pmrem, id);
      thumbCache.set(id, url);
      applyThumbUrl(container, id, url);
    } catch {
      // Leave clean SVG fallback if an individual scene fails
    }
  }

  envTex.dispose();
  pmrem.dispose();
  renderer.dispose();
}

function applyThumbUrl(container, id, url) {
  const stage = container.querySelector(`[data-thumb-stage="${id}"]`);
  if (!stage || !url) return;
  let img = stage.querySelector('img.lb-thumb-3d');
  if (!img) {
    img = document.createElement('img');
    img.className = 'lb-thumb-3d';
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    img.decoding = 'async';
    stage.appendChild(img);
  }
  img.src = url;
  stage.classList.add('has-3d');
}

/** Populates cached 4:3 studio 3D thumbnails onto visible catalog cards; falls back cleanly in Efficient Mode. */
export function populateStudioThumbs(container) {
  if (!container || document.documentElement.hasAttribute('data-efficient')) return;
  const stages = [...container.querySelectorAll('[data-thumb-stage]')];
  if (!stages.length) return;

  const missing = [];
  for (const st of stages) {
    const id = st.dataset.thumbStage;
    if (thumbCache.has(id)) {
      applyThumbUrl(container, id, thumbCache.get(id));
    } else {
      missing.push(id);
    }
  }

  const jobId = ++activeJobId;
  const eTex = getEarthTexture();
  const mTex = getMoonTexture();
  const needE = !eTex._nasaReady;
  const needM = !mTex._nasaReady;

  if (missing.length) {
    renderBatch(container, missing);
  }

  // Re-render Earth/Moon cards cleanly once high-res NASA textures finish async load
  const needsAsyncRefresh = (needE || needM) && stages.some((st) => NASA_TEXTURE_LABS.has(st.dataset.thumbStage));
  if (needsAsyncRefresh) {
    const refreshNasaCards = () => {
      if (jobId !== activeJobId || document.documentElement.hasAttribute('data-efficient')) return;
      const targets = [...container.querySelectorAll('[data-thumb-stage]')]
        .map((st) => st.dataset.thumbStage)
        .filter((id) => NASA_TEXTURE_LABS.has(id));
      if (targets.length) renderBatch(container, targets);
    };
    if (needE) getEarthTexture(refreshNasaCards);
    if (needM) getMoonTexture(refreshNasaCards);
  }
}
