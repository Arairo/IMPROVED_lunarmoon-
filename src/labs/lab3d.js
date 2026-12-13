// Museum-grade Three.js 3D apparatus scenes for Gravity, Rover, Crater, and Tides labs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  makeScene3D,
  mulberry32,
  makeGoldFoilMat,
  makeMetalMat,
  makeCarbonMat,
  makeRadiatorMat,
  makeSolarPanelMat,
  buildLunarTerrainPatch,
  buildContouredRectSkirt,
  sampleLunarRelief,
  evalLunarCraters,
  createAngularBoulderGeo,
  buildParabolicDishAssembly,
  buildParticleStream,
} from './kit3d.js';
import {
  getRegolithTexture,
  getRegolithNormalTexture,
  getEarthTexture,
  getEarthCloudsTexture,
  getMoonTexture,
  getStrataTexture,
  getSunGlowTexture,
} from './textures3d.js';

// =============================================================================
// LAB 6: Lunar Gravity & Projectile Motion 3D
// =============================================================================
export function createGravity3D(container) {
  const h = makeScene3D(container, {
    theta: 0.08,
    phi: 1.18,
    dist: 12.6,
    target: [-0.4, 1.25, 0],
    bg: 0x060a14,
    fogDensity: 0.014,
  });
  const { scene, lights } = h;

  const WORLD_THEME = {
    moon: { variant: 'highland', bg: 0x060a14, hemiTop: 0x8fa8c8, rock: 0x64748b },
    mars: { variant: 'mars', bg: 0x160a08, hemiTop: 0xfdba74, rock: 0x7c2d12 },
    earth: { variant: 'earth', bg: 0x08192c, hemiTop: 0x7dd3fc, rock: 0x57534e },
    mystery: { variant: 'mystery', bg: 0x0c071b, hemiTop: 0xc4b5fd, rock: 0x6d28d9 },
  };

  // Sculpted range terrain slab with rolling highland flanks & contoured geological cutaway skirt
  const terrainW = 14.0;
  const terrainD = 5.4;
  const segsX = 80;
  const segsZ = 34;
  const tGeo = new THREE.PlaneGeometry(terrainW, terrainD, segsX, segsZ);
  tGeo.rotateX(-Math.PI / 2);
  const tPos = tGeo.attributes.position;
  const tCols = new Float32Array(tPos.count * 3);
  const rand = mulberry32(606);
  const craters = [
    [-2.5, -1.65, 0.85, 0.16],
    [0.8, 1.55, 1.05, 0.2],
    [3.8, -1.45, 0.95, 0.18],
    [-4.2, 1.72, 0.72, 0.14],
    [5.3, 1.35, 0.85, 0.17],
  ];
  const gravityY = (x, z) => {
    const az = Math.abs(z);
    if (az <= 0.65) return 0;
    const t = Math.min(1, (az - 0.65) / 0.75);
    const blend = t * t * (3 - 2 * t);
    const { y: cy } = evalLunarCraters(x, z, craters);
    const rel = sampleLunarRelief(x, z, 606);
    const flankRise = az > 1.75 ? (az - 1.75) * 0.24 : 0;
    return (rel * 1.15 + cy + flankRise) * blend;
  };
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const az = Math.abs(z);
    const blend = az <= 0.65 ? 0 : Math.min(1, (az - 0.65) / 0.75);
    tPos.setY(i, gravityY(x, z));
    const { shade } = evalLunarCraters(x, z, craters);
    const bright = Math.max(0.66, Math.min(1.16, 0.94 + shade * blend));
    tCols[i * 3] = bright;
    tCols[i * 3 + 1] = bright;
    tCols[i * 3 + 2] = Math.min(1.2, bright * 1.02);
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  tGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: getRegolithTexture('highland'),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(1.0, 1.0),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });
  const ground = new THREE.Mesh(tGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  const slabMat = new THREE.MeshStandardMaterial({
    map: getStrataTexture(),
    roughness: 0.92,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const slab = buildContouredRectSkirt({
    width: terrainW,
    depth: terrainD,
    segsX,
    segsZ,
    heightAt: gravityY,
    bottomY: -0.42,
    strataMat: slabMat,
  });
  scene.add(slab);

  // Flush-seated angular basalt outcrops + companion scree along background flanks
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
  });
  for (let i = 0; i < 20; i++) {
    const rx = (rand() - 0.5) * 12.2;
    const rz = (rand() > 0.5 ? 1 : -1) * (1.05 + rand() * 1.35);
    const rs = 0.055 + rand() * 0.14;
    const rMesh = new THREE.Mesh(createAngularBoulderGeo(rs, 620 + i * 31), rockMat);
    rMesh.position.set(rx, gravityY(rx, rz) + rs * 0.14, rz);
    rMesh.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    rMesh.castShadow = true;
    rMesh.receiveShadow = true;
    scene.add(rMesh);
  }

  // Range ruler grid rail along Z = 0.75
  const railMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 });
  const rulerBar = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.015, 0.03), railMat);
  rulerBar.position.set(0.1, 0.015, 0.75);
  scene.add(rulerBar);
  for (let i = 0; i <= 10; i++) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, i % 2 === 0 ? 0.22 : 0.12), railMat);
    tick.position.set(-5.0 + i * 1.02, 0.016, 0.75);
    scene.add(tick);
  }

  // Articulated Electromagnetic / Spring Rail Launcher Turret at x = -5.0
  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.85);
  const darkMat = makeMetalMat(0x334155, 0.4, 0.78);
  const goldMat = makeGoldFoilMat();
  const launcherBase = new THREE.Group();
  launcherBase.position.set(-5.0, 0, 0);
  scene.add(launcherBase);

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.14, 16), darkMat);
  plinth.position.y = 0.07;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  launcherBase.add(plinth);

  for (const sz of [-0.22, 0.22]) {
    const stanchion = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.36, 0.08, 2, 0.015), metalMat);
    stanchion.position.set(0, 0.3, sz);
    stanchion.castShadow = true;
    launcherBase.add(stanchion);
  }

  const barrelPivot = new THREE.Group();
  barrelPivot.position.set(0, 0.42, 0);
  launcherBase.add(barrelPivot);

  const breech = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.24, 0.28, 2, 0.025), goldMat);
  breech.castShadow = true;
  barrelPivot.add(breech);

  // Twin electromagnetic accelerator rails + glowing capacitor rings + muzzle collar
  for (const rz of [-0.085, 0.085]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.06, 0.045, 2, 0.01), metalMat);
    rail.position.set(0.38, 0, rz);
    rail.castShadow = true;
    barrelPivot.add(rail);
  }
  const shroudSpine = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.035, 0.08, 2, 0.008), darkMat);
  shroudSpine.position.set(0.36, -0.09, 0);
  const breechCap = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.12, 0.3, 2, 0.015), makeMetalMat(0x38bdf8, 0.25, 0.5, { emissive: 0x0284c7, emissiveIntensity: 0.7 }));
  breechCap.position.set(-0.08, 0.12, 0);
  const muzzleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 0.08, 16), metalMat);
  muzzleCollar.rotation.z = Math.PI / 2;
  muzzleCollar.position.set(0.78, 0, 0);
  barrelPivot.add(shroudSpine, breechCap, muzzleCollar);
  const coilMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9, roughness: 0.2 });
  for (const cx of [0.22, 0.44, 0.66]) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 8, 20), coilMat);
    coil.rotation.y = Math.PI / 2;
    coil.position.set(cx, 0, 0);
    barrelPivot.add(coil);
  }

  // Target crater ring & pulsing vertical beacon
  const targetGroup = new THREE.Group();
  targetGroup.position.set(2, 0.018, 0);
  const targetOuter = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.52, 36), new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide }));
  targetOuter.rotation.x = -Math.PI / 2;
  const targetInner = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.24, 24), new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide }));
  targetInner.rotation.x = -Math.PI / 2;
  targetInner.position.y = 0.004;
  const targetBeacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.06, 1.1, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false })
  );
  targetBeacon.position.y = 0.55;
  targetGroup.add(targetOuter, targetInner, targetBeacon);
  scene.add(targetGroup);

  // Instrumented Ballistic Lunar Telemetry Probe + Conical Nosecone + Tail Fins
  const probe = new THREE.Group();
  const probeBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.24, 16),
    goldMat
  );
  probeBody.rotation.z = Math.PI / 2;
  probeBody.castShadow = true;
  const probeNose = new THREE.Mesh(
    new THREE.ConeGeometry(0.12, 0.24, 16),
    metalMat
  );
  probeNose.rotation.z = -Math.PI / 2;
  probeNose.position.x = 0.24;
  probeNose.castShadow = true;
  const probeNozzle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.055, 0.09, 14),
    darkMat
  );
  probeNozzle.rotation.z = Math.PI / 2;
  probeNozzle.position.x = -0.16;
  const probeBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.128, 0.128, 0.055, 16),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })
  );
  probeBand.rotation.z = Math.PI / 2;
  probe.add(probeBody, probeNose, probeNozzle, probeBand);
  for (let f = 0; f < 4; f++) {
    const finAngle = (f * Math.PI) / 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.016), metalMat);
    fin.position.set(-0.11, Math.cos(finAngle) * 0.14, Math.sin(finAngle) * 0.14);
    fin.rotation.x = finAngle;
    probe.add(fin);
  }
  scene.add(probe);

  const velArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 1, 0).normalize(), new THREE.Vector3(), 0.75, 0x38bdf8, 0.16, 0.08);
  scene.add(velArrow);

  // Ghost Earth reference projectile
  const earthBall = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 16, 16),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.55, transparent: true, opacity: 0.72 })
  );
  scene.add(earthBall);

  // Apex drop line + marker halo
  const apexLineMat = new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.55 });
  const apexLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), apexLineMat);
  scene.add(apexLine);
  const apexRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 8, 24), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 }));
  scene.add(apexRing);

  // Impact dust puff particles
  const dust = buildParticleStream({ count: 28, color: 0xcbd5e1, size: 0.22, opacity: 0.65 });
  dust.points.visible = false;
  scene.add(dust.points);

  let arcMesh = null;
  let earthLine = null;
  let currentWorld = 'moon';
  let pulsePhase = 0;

  h.onSeeThrough((flag) => {
    groundMat.opacity = flag ? 0.32 : 1;
    slabMat.opacity = flag ? 0.28 : 1;
    groundMat.depthWrite = !flag;
    slabMat.depthWrite = !flag;
  });

  h.onFrame((dt) => {
    pulsePhase += dt * 3;
    probe.rotation.x += dt * 2.4;
    targetBeacon.material.opacity = 0.18 + 0.12 * Math.sin(pulsePhase);
  });

  return {
    ...h.api,
    update({ g, gEarth, v0, angleDeg, u, targetX, body = 'moon' }) {
      if (body !== currentWorld) {
        currentWorld = body;
        const theme = WORLD_THEME[body] || WORLD_THEME.moon;
        groundMat.map = getRegolithTexture(theme.variant);
        groundMat.needsUpdate = true;
        rockMat.color.setHex(theme.rock);
        scene.background.setHex(theme.bg);
        if (scene.fog) scene.fog.color.setHex(theme.bg);
        lights.hemi.color.setHex(theme.hemiTop);
      }

      const th = (angleDeg * Math.PI) / 180;
      barrelPivot.rotation.z = th;

      const vx = v0 * Math.cos(th);
      const vy = v0 * Math.sin(th);
      const tTot = (2 * vy) / g;
      const range = vx * tTot;
      const hPeak = (vy * vy) / (2 * g);
      const maxX = Math.max(25, range * 1.15, targetX * 1.15);
      const scaleX = 10.0 / maxX;
      const scaleY = Math.min(scaleX, 4.1 / Math.max(2, hPeak));

      if (arcMesh) { scene.remove(arcMesh); arcMesh.geometry.dispose(); }
      if (earthLine) { scene.remove(earthLine); earthLine.geometry.dispose(); }

      const startX = -5.0;
      const pts = [];
      for (let i = 0; i <= 48; i++) {
        const t = (i / 48) * tTot;
        pts.push(new THREE.Vector3(startX + vx * t * scaleX, Math.max(0.03, (vy * t - 0.5 * g * t * t) * scaleY + 0.12), 0));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      arcMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 52, 0.042, 8, false),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
      );
      scene.add(arcMesh);

      const tE = (2 * vy) / gEarth;
      const ptsE = [];
      for (let i = 0; i <= 32; i++) {
        const t = (i / 32) * tE;
        ptsE.push(new THREE.Vector3(startX + vx * t * scaleX, Math.max(0.03, (vy * t - 0.5 * gEarth * t * t) * scaleY + 0.12), 0.18));
      }
      const eGeo = new THREE.BufferGeometry().setFromPoints(ptsE);
      earthLine = new THREE.Line(eGeo, new THREE.LineDashedMaterial({ color: 0xf97316, dashSize: 0.22, gapSize: 0.14 }));
      earthLine.computeLineDistances();
      scene.add(earthLine);

      // Apex drop line
      const apexX = startX + (range * 0.5) * scaleX;
      const apexY = hPeak * scaleY + 0.12;
      const apPos = apexLine.geometry.attributes.position;
      apPos.setXYZ(0, apexX, 0.02, 0);
      apPos.setXYZ(1, apexX, apexY, 0);
      apPos.needsUpdate = true;
      apexLine.computeLineDistances();
      apexRing.position.set(apexX, apexY, 0);

      // Projectile + tangent velocity vector
      const tNow = u * tTot;
      const px = startX + vx * tNow * scaleX;
      const py = Math.max(0.14, (vy * tNow - 0.5 * g * tNow * tNow) * scaleY + 0.12);
      probe.position.set(px, py, 0);
      const vyNow = vy - g * tNow;
      const dir = new THREE.Vector3(vx * scaleX, vyNow * scaleY, 0);
      const spdLen = Math.max(0.35, Math.min(1.05, dir.length() * 0.15));
      if (dir.lengthSq() > 1e-6) {
        dir.normalize();
        probe.rotation.z = Math.atan2(dir.y, dir.x);
        velArrow.position.copy(probe.position);
        velArrow.setDirection(dir);
        velArrow.setLength(spdLen, 0.16, 0.08);
      }

      // Earth comparison projectile at same elapsed time
      const tNowE = Math.min(tNow, tE);
      earthBall.position.set(
        startX + vx * tNowE * scaleX,
        Math.max(0.11, (vy * tNowE - 0.5 * gEarth * tNowE * tNowE) * scaleY + 0.12),
        0.18
      );

      // Target crater + hit highlight + touchdown dust burst
      const tPosX = startX + targetX * scaleX;
      targetGroup.position.x = tPosX;
      const isHit = Math.abs(range - targetX) / Math.max(1, targetX) <= 0.03;
      const tgtHex = isHit ? 0x30d158 : 0xf43f5e;
      targetOuter.material.color.setHex(tgtHex);
      targetBeacon.material.color.setHex(tgtHex);

      const landX = startX + range * scaleX;
      if (u >= 0.94) {
        dust.points.visible = true;
        const p = (u - 0.94) / 0.06;
        for (let i = 0; i < dust.count; i++) {
          const a = (i / dust.count) * Math.PI * 2;
          const r = 0.15 + p * (0.45 + (i % 4) * 0.18);
          dust.pos[i * 3] = landX + Math.cos(a) * r;
          dust.pos[i * 3 + 1] = 0.05 + Math.sin(p * Math.PI) * (0.28 + (i % 3) * 0.1);
          dust.pos[i * 3 + 2] = Math.sin(a) * r;
        }
        dust.geo.attributes.position.needsUpdate = true;
      } else {
        dust.points.visible = false;
      }
    },
  };
}

// =============================================================================
// LAB 9: Rover Mobility & Crater Slopes 3D (6-Wheel Rocker-Bogie VIPER Rover)
// =============================================================================
export function createRover3D(container) {
  const h = makeScene3D(container, {
    theta: 0.48,
    phi: 1.14,
    dist: 7.5,
    target: [-0.25, 0.8, 0],
    bg: 0x060a14,
    fogDensity: 0.018,
  });
  const { scene } = h;

  const slopeGroup = new THREE.Group();
  scene.add(slopeGroup);

  const SOIL_COLOR = {
    compact: { variant: 'highland', tint: 0xffffff, dust: 0x94a3b8 },
    mare: { variant: 'mare', tint: 0xdbeafe, dust: 0x475569 },
    rim: { variant: 'rim', tint: 0xf8fafc, dust: 0xcbd5e1 },
  };

  // Sculpted Crater Wall Slope Terrain with wheel rut channels, rocky flanks & contoured strata edge
  const rampW = 8.4;
  const rampD = 3.6;
  const rSegsX = 88;
  const rSegsZ = 36;
  const rGeo = new THREE.PlaneGeometry(rampW, rampD, rSegsX, rSegsZ);
  rGeo.rotateX(-Math.PI / 2);
  const rPos = rGeo.attributes.position;
  const rCols = new Float32Array(rPos.count * 3);
  const rand = mulberry32(909);
  const rampCraters = [
    [-2.1, -1.32, 0.58, 0.11],
    [1.4, 1.34, 0.64, 0.13],
    [-0.45, 1.38, 0.48, 0.09],
    [2.65, -1.34, 0.52, 0.1],
  ];
  const rampY = (x, z) => {
    const az = Math.abs(z);
    if (az > 0.74) {
      const t = Math.min(1, (az - 0.74) / 0.6);
      const blend = t * t * (3 - 2 * t);
      const { y: cy } = evalLunarCraters(x, z, rampCraters);
      const rel = sampleLunarRelief(x, z, 909);
      const bank = az > 1.25 ? (az - 1.25) * 0.16 : 0;
      return (rel * 1.1 + cy + bank) * blend;
    }
    const trackDist = Math.abs(az - 0.52);
    if (trackDist < 0.16) {
      const k = 1 - trackDist / 0.16;
      return -0.022 * k * k + 0.004 * Math.sin(x * 22);
    }
    if (trackDist < 0.25) return 0.01 * (1 - (trackDist - 0.16) / 0.09);
    return sampleLunarRelief(x, z, 909) * 0.12;
  };
  for (let i = 0; i < rPos.count; i++) {
    const x = rPos.getX(i);
    const z = rPos.getZ(i);
    rPos.setY(i, rampY(x, z));
    const az = Math.abs(z);
    const inTrack = Math.abs(az - 0.52) < 0.16 ? 0.84 : 1.0;
    const { shade } = evalLunarCraters(x, z, rampCraters);
    const blend = az > 0.74 ? Math.min(1, (az - 0.74) / 0.6) : 0;
    const bright = Math.max(0.68, Math.min(1.14, (0.94 + shade * blend) * inTrack));
    rCols[i * 3] = bright;
    rCols[i * 3 + 1] = bright;
    rCols[i * 3 + 2] = Math.min(1.18, bright * 1.02);
  }
  rGeo.setAttribute('color', new THREE.BufferAttribute(rCols, 3));
  rGeo.computeVertexNormals();

  const rampMat = new THREE.MeshStandardMaterial({
    map: getRegolithTexture('highland'),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(1.05, 1.05),
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });
  const rampMesh = new THREE.Mesh(rGeo, rampMat);
  rampMesh.receiveShadow = true;
  slopeGroup.add(rampMesh);

  const rampBaseMat = new THREE.MeshStandardMaterial({
    map: getStrataTexture(),
    roughness: 0.92,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const rampBase = buildContouredRectSkirt({
    width: rampW,
    depth: rampD,
    segsX: rSegsX,
    segsZ: rSegsZ,
    heightAt: rampY,
    bottomY: -0.38,
    strataMat: rampBaseMat,
  });
  slopeGroup.add(rampBase);

  // Flush-seated angular basalt boulders beside the rover track
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
  });
  for (let i = 0; i < 18; i++) {
    const rx = (rand() - 0.5) * 7.2;
    const rz = (rand() > 0.5 ? 1 : -1) * (0.88 + rand() * 0.7);
    const rs = 0.045 + rand() * 0.11;
    const rock = new THREE.Mesh(createAngularBoulderGeo(rs, 950 + i * 29), rockMat);
    rock.position.set(rx, rampY(rx, rz) + rs * 0.13, rz);
    rock.rotation.set((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4);
    rock.castShadow = true;
    rock.receiveShadow = true;
    slopeGroup.add(rock);
  }

  // Summit Survey Beacon & Flag at 100 m (x = 3.35)
  const metalMat = makeMetalMat(0xcbd5e1, 0.26, 0.85);
  const darkMat = makeMetalMat(0x334155, 0.4, 0.78);
  const summitGroup = new THREE.Group();
  summitGroup.position.set(3.35, rampY(3.35, -0.82), -0.82);
  slopeGroup.add(summitGroup);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 1.05, 10), metalMat);
  pole.position.y = 0.525;
  pole.castShadow = true;
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0x30d158, emissive: 0x30d158, emissiveIntensity: 0.7 });
  const beaconBulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 14), beaconMat);
  beaconBulb.position.y = 1.08;
  const flag = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.24, 0.025, 2, 0.008), beaconMat);
  flag.position.set(0.22, 0.9, 0);
  summitGroup.add(pole, beaconBulb, flag);

  // 6-Wheel Articulated Lunar Rover (VIPER / Artemis class)
  const rover = new THREE.Group();
  slopeGroup.add(rover);

  const foilMat = makeGoldFoilMat();
  const whiteMat = makeRadiatorMat({ transparent: true, opacity: 1 });
  const carbonMat = makeCarbonMat();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x263143, roughness: 0.72, metalness: 0.38 });
  const grouserMat = makeMetalMat(0xdbeafe, 0.28, 0.85);
  const hubGlowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, roughness: 0.3 });

  // Gold Kapton MLI Electronics Body + Radiator Top Deck + Front Sensor Bumper + TRIDENT Drill
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.34, 0.84, 3, 0.04), foilMat);
  body.position.y = 0.48;
  body.castShadow = true;
  body.receiveShadow = true;
  rover.add(body);

  const topDeck = new THREE.Mesh(new RoundedBoxGeometry(1.38, 0.055, 0.8, 2, 0.015), whiteMat);
  topDeck.position.y = 0.67;
  topDeck.castShadow = true;
  rover.add(topDeck);

  // Front carbon HazCam bumper + cyan LiDAR bar + TRIDENT ice drill assembly
  const frontBumper = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.14, 0.78, 2, 0.02), carbonMat);
  frontBumper.position.set(0.72, 0.42, 0);
  const lidarBar = new THREE.Mesh(
    new RoundedBoxGeometry(0.05, 0.045, 0.42, 2, 0.008),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.9, roughness: 0.2 })
  );
  lidarBar.position.set(0.77, 0.44, 0);
  rover.add(frontBumper, lidarBar);
  for (const hz of [-0.28, 0.28]) {
    const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.038, 0.05, 10), metalMat);
    haz.rotation.z = Math.PI / 2;
    haz.position.set(0.76, 0.42, hz);
    rover.add(haz);
  }
  const drillHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.44, 10), metalMat);
  drillHousing.position.set(0.74, 0.46, 0.22);
  const drillBit = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 8), darkMat);
  drillBit.rotation.x = Math.PI;
  drillBit.position.set(0.74, 0.18, 0.22);
  rover.add(drillHousing, drillBit);

  // Internal X-ray battery modules + motor controller core
  const innerBat = new THREE.Mesh(
    new RoundedBoxGeometry(0.76, 0.2, 0.5, 2, 0.025),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85 })
  );
  innerBat.position.y = 0.47;
  rover.add(innerBat);

  // Rear tilted solar array + structural carbon hinges
  const rearSolar = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.038, 0.76, 2, 0.01), makeSolarPanelMat());
  rearSolar.position.set(-0.44, 0.84, 0);
  rearSolar.rotation.z = 0.32;
  rearSolar.castShadow = true;
  rover.add(rearSolar);
  for (const sz of [-0.24, 0.24]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), carbonMat);
    hinge.position.set(-0.44, 0.74, sz);
    rover.add(hinge);
  }

  // Pan-tilt stereo NavCam Mast + gold Kapton shroud + triple optics
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.044, 0.58, 10), metalMat);
  mast.position.set(0.46, 0.94, 0.14);
  mast.castShadow = true;
  const camHead = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.14, 0.32, 2, 0.02), whiteMat);
  camHead.position.set(0.48, 1.24, 0.14);
  camHead.castShadow = true;
  const camHood = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.15, 0.34, 2, 0.015), foilMat);
  camHood.position.set(0.45, 1.24, 0.14);
  rover.add(mast, camHood, camHead);
  for (const lz of [0.05, 0.14, 0.23]) {
    const isCenter = lz === 0.14;
    const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(isCenter ? 0.038 : 0.034, isCenter ? 0.038 : 0.034, 0.055, 12), foilMat);
    lensRing.rotation.z = Math.PI / 2;
    lensRing.position.set(0.57, 1.24, lz);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(isCenter ? 0.026 : 0.024, isCenter ? 0.026 : 0.024, 0.062, 12),
      new THREE.MeshStandardMaterial({ color: isCenter ? 0xfbbf24 : 0x38bdf8, emissive: isCenter ? 0xd97706 : 0x38bdf8, emissiveIntensity: 0.85 })
    );
    lens.rotation.z = Math.PI / 2;
    lens.position.set(0.575, 1.24, lz);
    rover.add(lensRing, lens);
  }

  const roverDish = buildParabolicDishAssembly({ radius: 0.18, accentColor: 0x38bdf8 });
  roverDish.azGroup.position.set(-0.15, 0.69, -0.2);
  roverDish.azGroup.rotation.y = 0.5;
  roverDish.elGroup.rotation.x = -0.5;
  rover.add(roverDish.azGroup);

  // Differential averaging linkage beam across top of chassis
  const diffBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.88, 10), metalMat);
  diffBar.rotation.x = Math.PI / 2;
  diffBar.position.set(-0.08, 0.72, 0);
  const diffCenterPivot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.06, 12), darkMat);
  diffCenterPivot.position.set(-0.08, 0.71, 0);
  rover.add(diffBar, diffCenterPivot);

  // 6 Detailed Chevron-Grouser Spoked Wheels + Articulated Rocker-Bogie Suspension
  const wheelGroups = [];
  const wheelXs = [-0.58, 0.0, 0.58];
  const wheelZs = [-0.52, 0.52];
  const wheelR = 0.185;
  const wheelW = 0.15;

  const makeWheel = () => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 20), tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    // Spun-aluminum side rims + 6 spoked ribs
    for (const sgn of [-1, 1]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR * 0.84, 0.016, 6, 20), metalMat);
      rim.position.z = sgn * (wheelW * 0.48);
      wg.add(rim);
    }
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(wheelR * 1.55, 0.02, wheelW + 0.012), metalMat);
      spoke.rotation.z = (s * Math.PI) / 3;
      wg.add(spoke);
    }
    // 12 raised titanium traction grousers around tire circumference
    for (let g = 0; g < 12; g++) {
      const a = (g / 12) * Math.PI * 2;
      const cleat = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, wheelW * 0.94), grouserMat);
      cleat.position.set(Math.cos(a) * wheelR, Math.sin(a) * wheelR, 0);
      cleat.rotation.z = a + Math.PI / 2;
      wg.add(cleat);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, wheelW + 0.028, 12), hubGlowMat);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    return wg;
  };

  for (const wz of wheelZs) {
    const sideSign = Math.sign(wz);
    // Differential pivot hub on chassis side
    const pivotPos = new THREE.Vector3(-0.08, 0.48, wz * 0.84);
    const bogieJoint = new THREE.Vector3(0.28, 0.34, wz * 0.94);

    // Rear rocker strut + front bogie beam
    const addStrut = (p1, p2, r = 0.022) => {
      const len = p1.distanceTo(p2);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), metalMat);
      m.position.copy(p1).add(p2).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
      m.castShadow = true;
      rover.add(m);
    };
    addStrut(pivotPos, new THREE.Vector3(-0.58, wheelR, wz));
    addStrut(pivotPos, bogieJoint);
    addStrut(bogieJoint, new THREE.Vector3(0.0, wheelR, wz), 0.018);
    addStrut(bogieJoint, new THREE.Vector3(0.58, wheelR, wz), 0.018);

    const diffPin = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 10), darkMat);
    diffPin.rotation.x = Math.PI / 2;
    diffPin.position.set(-0.08, 0.48, wz * 0.82 - sideSign * 0.02);
    rover.add(diffPin);

    for (const wx of wheelXs) {
      const wg = makeWheel();
      wg.position.set(wx, wheelR, wz);
      rover.add(wg);
      wheelGroups.push(wg);
    }
  }

  // Ghost previous-run wireframe rover
  const ghostRover = new THREE.Group();
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, wireframe: true, transparent: true, opacity: 0.45 });
  const gBox = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.32, 0.8), ghostMat);
  gBox.position.y = 0.48;
  ghostRover.add(gBox);
  for (const wx of wheelXs) {
    for (const wz of wheelZs) {
      const gw = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 12), ghostMat);
      gw.rotation.x = Math.PI / 2;
      gw.position.set(wx, wheelR, wz);
      ghostRover.add(gw);
    }
  }
  ghostRover.visible = false;
  slopeGroup.add(ghostRover);

  // Free-Body Diagram 3D Force Vectors
  const fbdGroup = new THREE.Group();
  fbdGroup.position.set(0, 0.68, 0);
  const normArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.95, 0x38bdf8, 0.18, 0.095);
  const pullArrow = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(), 1.05, 0xf97316, 0.18, 0.095);
  const driveArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1.05, 0x4ade80, 0.18, 0.095);
  fbdGroup.add(normArrow, pullArrow, driveArrow);
  rover.add(fbdGroup);

  // Animated slipping dust plumes & stall overload ring
  const slipDust = buildParticleStream({ count: 36, color: 0x94a3b8, size: 0.22, opacity: 0.62 });
  slipDust.points.visible = false;
  rover.add(slipDust.points);

  const stallRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.03, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xff453a, transparent: true, opacity: 0 })
  );
  stallRing.rotation.x = Math.PI / 2;
  stallRing.position.y = 0.56;
  rover.add(stallRing);

  h.onSeeThrough((flag) => {
    rampMat.opacity = flag ? 0.35 : 1;
    rampBaseMat.opacity = flag ? 0.3 : 1;
    rampMat.depthWrite = !flag;
    rampBaseMat.depthWrite = !flag;
    foilMat.opacity = flag ? 0.22 : 1;
    foilMat.depthWrite = !flag;
    whiteMat.opacity = flag ? 0.25 : 1;
    whiteMat.depthWrite = !flag;
  });

  let curSoil = 'compact';
  let isSlippingNow = false;
  let isStalledNow = false;
  let wheelPhase = 0;

  h.onFrame((dt, elapsed) => {
    if (isSlippingNow) {
      wheelPhase -= dt * 16;
      wheelGroups.forEach((w) => { w.rotation.z = wheelPhase; });
      slipDust.points.visible = true;
      for (let i = 0; i < slipDust.count; i++) {
        const m = slipDust.meta[i];
        const t = (elapsed * 1.6 + m.phase) % 1;
        const wx = wheelXs[i % 3];
        const wz = wheelZs[Math.floor(i / 3) % 2];
        slipDust.pos[i * 3] = wx - t * 0.95;
        slipDust.pos[i * 3 + 1] = 0.05 + Math.sin(t * Math.PI) * 0.32 + (i % 3) * 0.04;
        slipDust.pos[i * 3 + 2] = wz + Math.sin(i * 4.1) * 0.12;
      }
      slipDust.geo.attributes.position.needsUpdate = true;
    } else {
      slipDust.points.visible = false;
    }

    if (isStalledNow) {
      stallRing.material.opacity = 0.45 + 0.35 * Math.sin(elapsed * 8);
      stallRing.scale.setScalar(0.95 + 0.12 * Math.sin(elapsed * 8));
      hubGlowMat.color.setHex(0xff453a);
      hubGlowMat.emissive.setHex(0xff453a);
      hubGlowMat.emissiveIntensity = 0.9 + 0.5 * Math.sin(elapsed * 8);
    } else {
      stallRing.material.opacity = 0;
      hubGlowMat.color.setHex(isSlippingNow ? 0xfbbf24 : 0x38bdf8);
      hubGlowMat.emissive.setHex(isSlippingNow ? 0xd97706 : 0x0284c7);
      hubGlowMat.emissiveIntensity = 0.45;
    }
  });

  return {
    ...h.api,
    update({ slopeDeg, u, slip, stall, soil = 'compact', showFbd = true, prevRun = null, runPhase = 'ready' }) {
      if (soil !== curSoil) {
        curSoil = soil;
        const sc = SOIL_COLOR[soil] || SOIL_COLOR.compact;
        rampMat.map = getRegolithTexture(sc.variant);
        rampMat.color.setHex(sc.tint);
        rampMat.needsUpdate = true;
        slipDust.mat.color.setHex(sc.dust);
      }

      slopeGroup.rotation.z = (slopeDeg * Math.PI) / 180;
      rover.position.x = -2.55 + u * 5.2;

      isSlippingNow = !!(slip && (runPhase === 'slipped' || runPhase === 'driving'));
      isStalledNow = !!(stall && (runPhase === 'stalled' || runPhase === 'driving'));
      if (!isSlippingNow) {
        wheelGroups.forEach((w) => { w.rotation.z = -u * 18; });
      }

      foilMat.color.setHex(isStalledNow ? 0xfb7185 : isSlippingNow ? 0xfbbf24 : 0xfde68a);
      fbdGroup.visible = !!showFbd;
      driveArrow.setColor(slip ? 0xff453a : stall ? 0xfbbf24 : 0x4ade80);
      beaconMat.emissiveIntensity = runPhase === 'passed' ? 1.4 : 0.45;

      if (prevRun && typeof prevRun.u === 'number') {
        ghostRover.visible = true;
        ghostRover.position.x = -2.55 + prevRun.u * 5.2;
      } else {
        ghostRover.visible = false;
      }
    },
  };
}

// =============================================================================
// LAB 10: Impact Crater Scaling & Kinetic Energy 3D (Geological Cutaway Slab)
// =============================================================================
export function createCrater3D(container) {
  const h = makeScene3D(container, {
    theta: 0.42,
    phi: 1.04,
    dist: 7.8,
    target: [0, 0.25, 0],
    bg: 0x060a14,
    fogDensity: 0.015,
  });
  const { scene } = h;

  const size = 7.6;
  const gridN = 88;
  const geo = new THREE.PlaneGeometry(size, size, gridN, gridN);
  geo.rotateX(-Math.PI / 2);
  const basePos = geo.attributes.position.array.slice();
  const baseHeights = new Float32Array(geo.attributes.position.count);
  const baseShades = new Float32Array(geo.attributes.position.count);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  // Natural pre-impact outer highland craters & gentle regolith micro-relief outside impact center
  const oldCraters = [
    [-2.75, -2.55, 0.72, 0.11],
    [2.85, 2.5, 0.82, 0.13],
    [-2.6, 2.75, 0.62, 0.1],
  ];
  const baseRelief = (x, z) => {
    const r0 = Math.hypot(x, z);
    const mask = r0 < 1.1 ? (r0 / 1.1) ** 2 : 1;
    const { y: cy } = evalLunarCraters(x, z, oldCraters);
    return (sampleLunarRelief(x, z, 1010) * 0.75 + cy) * mask;
  };
  for (let i = 0; i < geo.attributes.position.count; i++) {
    const x = basePos[i * 3];
    const z = basePos[i * 3 + 2];
    baseHeights[i] = baseRelief(x, z);
    const { shade } = evalLunarCraters(x, z, oldCraters);
    baseShades[i] = shade;
  }

  const regMat = new THREE.MeshStandardMaterial({
    map: getRegolithTexture('highland'),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(1.05, 1.05),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const terrain = new THREE.Mesh(geo, regMat);
  terrain.receiveShadow = true;
  terrain.castShadow = true;
  scene.add(terrain);

  // Corner basalt boulders around slab rim seated at pre-impact elevation
  const randCorner = mulberry32(1018);
  const cornerRockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
  });
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.35;
    const r = 3.15 + randCorner() * 0.45;
    const rx = Math.cos(ang) * r;
    const rz = Math.sin(ang) * r;
    const rs = 0.055 + randCorner() * 0.08;
    const boulder = new THREE.Mesh(createAngularBoulderGeo(rs, 1020 + i * 19), cornerRockMat);
    boulder.position.set(rx, baseRelief(rx, rz) + rs * 0.14, rz);
    boulder.rotation.set(randCorner() * 0.3, randCorner() * Math.PI * 2, randCorner() * 0.3);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    scene.add(boulder);
  }

  // 4 Vertical Stratified Geological Cutaway Skirt Walls + Floor Plate
  const strataMat = new THREE.MeshStandardMaterial({
    map: getStrataTexture(),
    roughness: 0.9,
    metalness: 0.05,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const slabDepth = 1.45;
  const wallGeos = [];
  const makeSideWall = (isZ, sign) => {
    const wg = new THREE.PlaneGeometry(size, slabDepth, gridN, 1);
    const wm = new THREE.Mesh(wg, strataMat);
    if (isZ) {
      wm.position.set(0, -slabDepth / 2, sign * (size / 2));
      if (sign < 0) wm.rotation.y = Math.PI;
    } else {
      wm.position.set(sign * (size / 2), -slabDepth / 2, 0);
      wm.rotation.y = sign > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    scene.add(wm);
    wallGeos.push({ wg, isZ, sign });
  };
  makeSideWall(true, 1);
  makeSideWall(true, -1);
  makeSideWall(false, 1);
  makeSideWall(false, -1);

  const floorPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 })
  );
  floorPlate.rotation.x = Math.PI / 2;
  floorPlate.position.y = -slabDepth;
  scene.add(floorPlate);

  // Subsurface X-ray shock compression hemisphere beneath impact point (hidden unless X-ray active)
  const shockSubMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    wireframe: true,
    transparent: true,
    opacity: 0,
  });
  const shockSub = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), shockSubMat);
  shockSub.visible = false;
  scene.add(shockSub);

  // Composition-authentic Impactor Assembly (Ice / Rock / Iron) + Entry Plasma Halo + Tail Cone
  const impGroup = new THREE.Group();
  const astGeo = new THREE.DodecahedronGeometry(0.36, 1);
  const astPos = astGeo.attributes.position;
  const randAst = mulberry32(4411);
  for (let i = 0; i < astPos.count; i++) {
    const f = 0.78 + randAst() * 0.42;
    astPos.setXYZ(i, astPos.getX(i) * f, astPos.getY(i) * f, astPos.getZ(i) * f);
  }
  astGeo.computeVertexNormals();
  const astMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.72,
    metalness: 0.2,
  });
  const asteroid = new THREE.Mesh(astGeo, astMat);
  asteroid.castShadow = true;
  const tailCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.45, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.45, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  tailCone.position.set(0.46, 0.65, 0);
  tailCone.rotation.z = -Math.atan2(2.4, 3.4);
  const plasmaGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSunGlowTexture(),
    color: 0xf97316,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.72,
  }));
  plasmaGlow.scale.set(1.65, 1.65, 1);
  impGroup.add(asteroid, tailCone, plasmaGlow);
  scene.add(impGroup);

  const entryLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(2.4, 3.4, 0), new THREE.Vector3(0, 0, 0)]),
    new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.18, gapSize: 0.12, transparent: true, opacity: 0.65 })
  );
  entryLine.computeLineDistances();
  scene.add(entryLine);

  // Incandescent Impact Melt Pool + Dynamic PointLight Flash
  const meltMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 1.5,
    roughness: 0.35,
    transparent: true,
    opacity: 0,
  });
  const meltPool = new THREE.Mesh(new THREE.CircleGeometry(0.65, 32), meltMat);
  meltPool.rotation.x = -Math.PI / 2;
  scene.add(meltPool);

  const flashLight = new THREE.PointLight(0xf97316, 0, 12);
  flashLight.position.set(0, 0.8, 0);
  scene.add(flashLight);

  // Expanding Shockwave Dome + Ground Seismic Wave Ring
  const shockDome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xfdba74, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(shockDome);

  const seismicRing = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0, depthWrite: false })
  );
  seismicRing.rotation.x = -Math.PI / 2;
  seismicRing.position.y = 0.04;
  scene.add(seismicRing);

  // Translucent Volumetric Ejecta Curtain Plume Cone
  const ejectaCurtainMat = new THREE.MeshBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ejectaCurtain = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.34, 1.0, 32, 1, true),
    ejectaCurtainMat
  );
  ejectaCurtain.visible = false;
  scene.add(ejectaCurtain);

  // 32 Tumbling 3D Ejecta Boulders
  const randEj = mulberry32(777);
  const ejecta = Array.from({ length: 32 }, (_, i) => {
    const r = 0.045 + randEj() * 0.085;
    const m = new THREE.Mesh(
      new THREE.DodecahedronGeometry(r, 0),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, emissive: 0x7c2d12, emissiveIntensity: 0 })
    );
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    const ang = (i / 32) * Math.PI * 2 + (randEj() - 0.5) * 0.25;
    return { m, ang, speed: 1.15 + randEj() * 1.45, peak: 0.7 + randEj() * 1.25 };
  });

  let isXray = false;
  h.onSeeThrough((flag) => {
    isXray = !!flag;
    regMat.opacity = isXray ? 0.35 : 1;
    strataMat.opacity = isXray ? 0.45 : 1;
    regMat.depthWrite = !isXray;
    shockSubMat.opacity = isXray ? 0.52 : 0;
    shockSub.visible = isXray && shockSub.scale.x > 0.05;
  });

  return {
    ...h.api,
    update({ u, craterNorm, complex = false, densityKgM3 = 3000, diamM = 80 }) {
      const impactU = 0.24;
      const bowlR = 0.72 + craterNorm * 2.1;
      const bowlDepth = Math.min(1.18, 0.26 + craterNorm * 0.78);
      const excavate = u < impactU ? 0 : Math.min(1, (u - impactU) / 0.36);
      const slump = u < 0.55 ? 0 : Math.min(1, (u - 0.55) / 0.35);

      const pos = geo.attributes.position;
      const col = geo.attributes.color;
      for (let i = 0; i < pos.count; i++) {
        const x = basePos[i * 3];
        const z = basePos[i * 3 + 2];
        const r = Math.hypot(x, z);
        const theta = Math.atan2(z, x);
        let y = baseHeights[i];
        let bright = Math.max(0.7, Math.min(1.12, 0.93 + baseShades[i]));

        if (excavate > 0) {
          if (r < bowlR) {
            const t = r / bowlR;
            const effDepth = complex ? bowlDepth * (1 - 0.24 * slump) : bowlDepth;
            y = baseHeights[i] * Math.max(0, t - 0.35) - effDepth * (1 - t * t) * excavate;

            // Complex crater terraced slump benches + uplifted central peak
            if (complex && slump > 0.05) {
              if (t > 0.52) {
                const terrace = Math.sin(((t - 0.52) / 0.48) * Math.PI * 3.5) * 0.055 * slump;
                y += terrace;
              }
              if (r < bowlR * 0.32) {
                const pt = 1 - r / (bowlR * 0.32);
                y += effDepth * 0.62 * pt * pt * slump;
                bright = 0.92 + 0.25 * pt * slump;
              }
            }
          } else if (r < bowlR * 1.42) {
            const rimT = 1 - Math.abs(r - bowlR * 1.1) / (bowlR * 0.32);
            y += Math.max(0, rimT) * bowlDepth * 0.26 * excavate;
            bright += Math.max(0, rimT) * 0.28 * excavate;
          } else if (r < bowlR * 2.4) {
            // Radial bright lunar ejecta rays
            const ray = Math.pow(0.5 + 0.5 * Math.sin(theta * 9 + Math.cos(theta * 4)), 2);
            const fade = 1 - (r - bowlR * 1.42) / (bowlR * 0.98);
            bright += ray * fade * 0.32 * excavate;
          }
        }
        pos.setY(i, y);
        col.setXYZ(i, bright, bright, bright * 1.02);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      geo.computeVertexNormals();

      // Update cutaway vertical wall top edges to match terrain border seamlessly
      for (const { wg, isZ, sign } of wallGeos) {
        const wpos = wg.attributes.position;
        for (let k = 0; k <= gridN; k++) {
          const frac = k / gridN - 0.5;
          const x = isZ ? frac * size : sign * (size / 2);
          const z = isZ ? sign * (size / 2) : frac * size;
          const r = Math.hypot(x, z);
          let y = baseRelief(x, z);
          if (excavate > 0 && r < bowlR * 1.42 && r >= bowlR) {
            const rimT = 1 - Math.abs(r - bowlR * 1.1) / (bowlR * 0.32);
            y += Math.max(0, rimT) * bowlDepth * 0.26 * excavate;
          } else if (excavate > 0 && r < bowlR) {
            const t = r / bowlR;
            const effDepth = complex ? bowlDepth * (1 - 0.24 * slump) : bowlDepth;
            y = baseRelief(x, z) * Math.max(0, t - 0.35) - effDepth * (1 - t * t) * excavate;
          }
          wpos.setY(k, y + slabDepth / 2);
        }
        wpos.needsUpdate = true;
      }

      // Impactor appearance by density (Ice 1000 / Rock 3000 / Iron 7800)
      const impScale = 0.55 + Math.log10(Math.max(10, diamM) / 10) * 0.55;
      impGroup.scale.setScalar(impScale);
      if (densityKgM3 <= 1500) {
        astMat.color.setHex(0x7dd3fc);
        astMat.roughness = 0.28;
        astMat.metalness = 0.1;
        plasmaGlow.material.color.setHex(0x38bdf8);
        tailCone.material.color.setHex(0x38bdf8);
      } else if (densityKgM3 >= 6000) {
        astMat.color.setHex(0x475569);
        astMat.roughness = 0.26;
        astMat.metalness = 0.92;
        plasmaGlow.material.color.setHex(0xfbbf24);
        tailCone.material.color.setHex(0xfbbf24);
      } else {
        astMat.color.setHex(0xcbd5e1);
        astMat.roughness = 0.76;
        astMat.metalness = 0.18;
        plasmaGlow.material.color.setHex(0xf97316);
        tailCone.material.color.setHex(0xf97316);
      }

      const floorY = -bowlDepth * excavate * (complex ? 0.76 : 0.92) + 0.03;
      meltPool.position.y = floorY;
      meltPool.scale.setScalar(Math.max(0.05, bowlR * (complex ? 0.52 : 0.38) * excavate));
      meltMat.opacity = excavate > 0.1 ? Math.max(0, 0.85 * (1 - u * 0.5)) : 0;
      meltMat.emissiveIntensity = 1.6 * Math.max(0.2, 1 - u * 0.75);

      shockSub.scale.setScalar(Math.max(0.01, bowlR * 1.08 * excavate));
      shockSub.visible = isXray && excavate > 0.05;

      if (u < impactU) {
        const p = 1 - u / impactU;
        impGroup.visible = true;
        entryLine.visible = true;
        impGroup.position.set(p * 2.4, p * 3.4 + 0.15, 0);
        asteroid.rotation.x += 0.07;
        asteroid.rotation.y += 0.05;
        shockDome.material.opacity = 0;
        seismicRing.material.opacity = 0;
        ejectaCurtain.visible = false;
        flashLight.intensity = 0;
        ejecta.forEach((e) => { e.m.visible = false; });
      } else {
        impGroup.visible = false;
        entryLine.visible = false;
        const f = Math.max(0, 1 - (u - impactU) / 0.25);
        shockDome.material.opacity = f * 0.65;
        shockDome.scale.setScalar(0.35 + (1 - f) * bowlR * 1.65);
        flashLight.intensity = f * 9.0;

        const sp = Math.min(1, (u - impactU) / 0.45);
        seismicRing.material.opacity = Math.max(0, (1 - sp) * 0.75);
        seismicRing.scale.setScalar(0.4 + sp * bowlR * 2.4);

        const ep = Math.min(1, (u - impactU) / 0.58);
        ejectaCurtain.visible = ep > 0.02 && ep < 0.78;
        if (ejectaCurtain.visible) {
          const cFade = Math.sin((ep / 0.78) * Math.PI);
          const cScaleXZ = Math.max(0.45, bowlR * (0.45 + ep * 0.85));
          const cScaleY = Math.max(0.3, Math.sin(ep * Math.PI) * (0.75 + craterNorm * 0.95));
          ejectaCurtain.scale.set(cScaleXZ, cScaleY, cScaleXZ);
          ejectaCurtain.position.y = cScaleY * 0.45;
          ejectaCurtainMat.opacity = cFade * 0.26;
        }
        ejecta.forEach((e, idx) => {
          e.m.visible = ep > 0.01 && ep < 0.98;
          const dist = bowlR * 0.42 + ep * e.speed * (0.9 + craterNorm * 1.1);
          e.m.position.set(
            Math.cos(e.ang) * dist,
            Math.max(0.03, Math.sin(ep * Math.PI) * e.peak),
            Math.sin(e.ang) * dist
          );
          e.m.rotation.set(ep * 6 + idx, ep * 4, 0);
          e.m.material.emissiveIntensity = Math.max(0, 0.9 * (1 - ep * 2.2));
        });
      }
    },
  };
}

// =============================================================================
// LAB 11: Earth-Moon Tides & Tidal Locking 3D (Real NASA Textures + Dual Bulge)
// =============================================================================
export function createTides3D(container) {
  const h = makeScene3D(container, {
    theta: 0.22,
    phi: 0.86,
    dist: 9.6,
    target: [0, 0.25, 0],
    bg: 0x050812,
    fogDensity: 0.008,
  });
  const { scene, lights } = h;

  // Reposition key light to -X (Sunlight coming from the left)
  lights.key.position.set(-14, 3, 2);
  lights.key.intensity = 2.6;
  lights.hemi.intensity = 0.72;

  // Distant glowing Sun beacon on the left (-X) + parallel solar ray indicators
  const sunMarker = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  );
  sunMarker.position.set(-11, 0, 0);
  const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSunGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  sunHalo.scale.set(3.2, 3.2, 1);
  sunMarker.add(sunHalo);
  scene.add(sunMarker);

  const sunRayMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.32 });
  for (const rz of [-1.2, 0, 1.2]) {
    const g = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-9.5, 0, rz),
      new THREE.Vector3(-4.5, 0, rz),
    ]);
    scene.add(new THREE.Line(g, sunRayMat));
  }

  // Earth with NASA Blue Marble texture, swirling cloud layer, axial tilt & Fresnel halo
  const earthGroup = new THREE.Group();
  earthGroup.rotation.z = (23.4 * Math.PI) / 180;
  scene.add(earthGroup);

  const earthMat = new THREE.MeshStandardMaterial({
    map: getEarthTexture(),
    roughness: 0.58,
    metalness: 0.06,
  });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(0.95, 48, 48), earthMat);
  earth.castShadow = true;
  earth.receiveShadow = true;
  earthGroup.add(earth);

  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(0.975, 40, 32),
    new THREE.MeshStandardMaterial({
      map: getEarthCloudsTexture(),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      roughness: 0.9,
    })
  );
  earthGroup.add(clouds);

  const atmo = new THREE.Mesh(
    new THREE.SphereGeometry(1.03, 36, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  earthGroup.add(atmo);

  // Earth interior molten core revealed in X-ray mode
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 24, 24),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.1 })
  );
  earthGroup.add(core);

  // True vertex-deformed Dual-Harmonic Ocean Tidal Shell (Lunar Y2 + Solar 0.46*Y2)
  const bulgeGeo = new THREE.SphereGeometry(1.04, 48, 36);
  const bulgeBase = bulgeGeo.attributes.position.array.slice();
  const bulgeMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.36,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: 0.8,
    depthWrite: false,
  });
  const bulge = new THREE.Mesh(bulgeGeo, bulgeMat);
  scene.add(bulge);

  // Equatorial cyan contour line tracing the Spring/Neap ocean bulge profile
  const bulgeContourPts = Array.from({ length: 64 }, () => new THREE.Vector3());
  const bulgeContourGeo = new THREE.BufferGeometry().setFromPoints(bulgeContourPts);
  const bulgeContour = new THREE.LineLoop(
    bulgeContourGeo,
    new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
  );
  scene.add(bulgeContour);

  // Tidal pull force arrows on near & far sides of Earth
  const nearPull = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 0.72, 0x38bdf8, 0.16, 0.08);
  const farPull = new THREE.ArrowHelper(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(), 0.72, 0x38bdf8, 0.16, 0.08);
  scene.add(nearPull, farPull);

  // Orbit ring & Roche Limit ring
  const rocheRing = new THREE.Mesh(
    new THREE.RingGeometry(1.74, 1.81, 72),
    new THREE.MeshBasicMaterial({ color: 0xff453a, side: THREE.DoubleSide, transparent: true, opacity: 0.38 })
  );
  rocheRing.rotation.x = -Math.PI / 2;
  scene.add(rocheRing);

  const orbitRing = new THREE.Mesh(
    new THREE.RingGeometry(3.48, 3.53, 84),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8, side: THREE.DoubleSide, transparent: true, opacity: 0.32 })
  );
  orbitRing.rotation.x = -Math.PI / 2;
  scene.add(orbitRing);

  // NASA LROC Moon + Near-Side Lock Beacon + Tiny Surface Lander Flagpole + Earth-Lock Beam
  const moon = new THREE.Group();
  const moonMat = new THREE.MeshStandardMaterial({
    map: getMoonTexture(),
    emissive: 0x334155,
    emissiveIntensity: 0.28, // Earthshine keeps dark side readable
    roughness: 0.9,
    metalness: 0.02,
  });
  const moonSphere = new THREE.Mesh(new THREE.SphereGeometry(0.34, 32, 32), moonMat);
  moonSphere.castShadow = true;
  moonSphere.receiveShadow = true;

  // Red near-side marker at -X (faces Earth when moon.rotation.y === -phaseRad)
  const lockPin = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 })
  );
  lockPin.position.set(-0.34, 0, 0);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.22, 8), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
  spire.rotation.z = Math.PI / 2;
  spire.position.set(-0.44, 0, 0);

  const lockBeam = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.36, 0, 0), new THREE.Vector3(-1.35, 0, 0)]),
    new THREE.LineDashedMaterial({ color: 0xef4444, dashSize: 0.14, gapSize: 0.1, transparent: true, opacity: 0.72 })
  );
  lockBeam.computeLineDistances();

  moon.add(moonSphere, lockPin, spire, lockBeam);
  scene.add(moon);

  h.onSeeThrough((flag) => {
    earthMat.transparent = flag;
    earthMat.opacity = flag ? 0.35 : 1.0;
    earthMat.depthWrite = !flag;
    clouds.visible = !flag;
    bulgeMat.wireframe = flag;
    bulgeMat.opacity = flag ? 0.62 : 0.36;
  });

  h.onFrame((dt) => {
    earth.rotation.y += dt * 0.42;
    clouds.rotation.y += dt * 0.56;
  });

  return {
    ...h.api,
    update({ phaseRad, distKm, roche, locked = true }) {
      const rOrbit = 1.65 + ((distKm - 15000) / 400000) * 2.55;
      // phaseRad = 0 puts Moon on -X (aligned with Sun on the left) -> Spring Tide!
      const mx = -Math.cos(phaseRad) * rOrbit;
      const mz = -Math.sin(phaseRad) * rOrbit;
      moon.position.set(mx, 0, mz);

      // 1:1 tidal locking vs unlocked spin (local -X points at Earth when moon.rotation.y === -phaseRad)
      moon.rotation.y = locked ? -phaseRad : -phaseRad * 3.2;
      orbitRing.scale.setScalar(rOrbit / 3.505);

      // Deform ocean tidal envelope: sum of lunar Y2(theta_moon) and solar 0.46*Y2(theta_sun)
      const moonDirX = -Math.cos(phaseRad);
      const moonDirZ = -Math.sin(phaseRad);
      const moonStr = Math.min(0.42, 0.14 * Math.pow(384400 / Math.max(25000, distKm), 3));
      const sunStr = 0.46 * 0.14;

      const bPos = bulgeGeo.attributes.position;
      for (let i = 0; i < bPos.count; i++) {
        const bx = bulgeBase[i * 3];
        const by = bulgeBase[i * 3 + 1];
        const bz = bulgeBase[i * 3 + 2];
        const r0 = Math.hypot(bx, by, bz) || 1;
        const nx = bx / r0;
        const ny = by / r0;
        const nz = bz / r0;
        const cosM = nx * moonDirX + nz * moonDirZ;
        const cosS = nx * -1; // Sun along -X
        const disp = moonStr * (1.5 * cosM * cosM - 0.5) + sunStr * (1.5 * cosS * cosS - 0.5);
        const s = 1 + disp;
        bPos.setXYZ(i, bx * s, by * s, bz * s);
      }
      bPos.needsUpdate = true;
      bulgeGeo.computeVertexNormals();

      const cPos = bulgeContourGeo.attributes.position;
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        const cosM = nx * moonDirX + nz * moonDirZ;
        const cosS = nx * -1;
        const disp = moonStr * (1.5 * cosM * cosM - 0.5) + sunStr * (1.5 * cosS * cosS - 0.5);
        const r = 1.05 * (1 + disp);
        cPos.setXYZ(i, nx * r, 0, nz * r);
      }
      cPos.needsUpdate = true;

      // Position tidal pull vectors along the Moon-Earth line
      const mVec = new THREE.Vector3(moonDirX, 0, moonDirZ);
      const arrowScale = 0.5 + moonStr * 1.4;
      nearPull.position.copy(mVec).multiplyScalar(1.12);
      nearPull.setDirection(mVec);
      nearPull.setLength(arrowScale, 0.16, 0.08);
      farPull.position.copy(mVec).multiplyScalar(-1.12);
      farPull.setDirection(mVec.clone().negate());
      farPull.setLength(arrowScale, 0.16, 0.08);

      moonMat.color.setHex(roche ? 0xff8a80 : 0xffffff);
    },
  };
}
