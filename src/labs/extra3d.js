// Museum-grade Three.js 3D apparatus scenes for Horizon, Comms, Battery, Thermal, Eclipse, and ISRU labs.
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
  buildTriangularTrussMastSegment,
  buildLanderModel,
  buildSolarWingAssembly,
  buildParabolicDishAssembly,
  buildLunarTerrainPatch,
  buildLolaHorizonRing,
  buildContouredRectSkirt,
  sampleLunarRelief,
  evalLunarCraters,
  createAngularBoulderGeo,
  buildParticleStream,
} from './kit3d.js';
import {
  getEarthTexture,
  getEarthCloudsTexture,
  getMoonTexture,
  getRegolithTexture,
  getRegolithNormalTexture,
  getStrataTexture,
  getSunGlowTexture,
} from './textures3d.js';

// =============================================================================
// LAB 2: Horizons, Shadows & Mast Height 3D (Real NASA LOLA Mountain Bowl + Telescoping Mast)
// =============================================================================
export function createHorizon3D(container) {
  const h = makeScene3D(container, {
    theta: 0.45,
    phi: 1.24,
    dist: 8.2,
    target: [0, 1.35, 0],
    bg: 0x050914,
    fogDensity: 0.01,
  });
  const { scene, lights } = h;

  const sunLight = lights.key;
  sunLight.shadow.camera.left = -7;
  sunLight.shadow.camera.right = 7;
  sunLight.shadow.camera.top = 7;
  sunLight.shadow.camera.bottom = -7;

  // Inner landing pad + Real 360-degree NASA LOLA Mountain Rim blending seamlessly
  const terrain = buildLunarTerrainPatch({ radius: 3.1, segs: 56, seed: 202, rocks: 16, flatCenterR: 1.05, withSkirt: false, seamlessOuter: true });
  scene.add(terrain.group);

  const lolaRing = buildLolaHorizonRing({ innerR: 2.85, outerR: 8.6, azSamples: 216, heightScale: 2.1 });
  scene.add(lolaRing.mesh);

  // Compact Lander Base
  const lander = buildLanderModel({ withDish: false });
  lander.group.scale.setScalar(0.76);
  scene.add(lander.group);

  // Telescoping Triangular Lattice Truss Mast (0.5 m to 50 m) with anodized gauge collars
  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.85);
  const darkMat = makeMetalMat(0x334155, 0.4, 0.78);
  const foilMat = makeGoldFoilMat();
  const segCount = 4;
  const mastSegs = [];
  for (let i = 0; i < segCount; i++) {
    const r = 0.112 - i * 0.016;
    const seg = buildTriangularTrussMastSegment({
      radius: r,
      height: 1.0,
      bays: 4,
      chordR: 0.012 - i * 0.0014,
      mat: i % 2 === 0 ? metalMat : darkMat,
      braceMat: i % 2 === 0 ? darkMat : metalMat,
    });
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.14, r * 1.14, 0.055, 12),
      i === segCount - 1 ? foilMat : metalMat
    );
    collar.position.y = -0.47;
    seg.add(collar);
    scene.add(seg);
    mastSegs.push(seg);
  }

  // Mast head: instrument collar, tracking solar wing + optical horizon sensor turret
  const mastHead = new THREE.Group();
  scene.add(mastHead);
  const headHub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.12, 12), foilMat);
  headHub.position.y = 0.02;
  mastHead.add(headHub);
  const camBody = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.1, 0.18, 2, 0.015), darkMat);
  camBody.position.set(0, 0.04, 0.14);
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.042, 0.05, 12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.15, metalness: 0.8 })
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0.04, 0.24);
  mastHead.add(camBody, lens);

  const wing = buildSolarWingAssembly({ width: 0.94, height: 0.58, showArrow: false });
  wing.root.scale.setScalar(0.76);
  wing.root.position.y = 0.08;
  wing.panelGroup.rotation.x = Math.PI / 2;
  mastHead.add(wing.root);

  // 2 m Baseline Ghost Mast Ring
  const ghostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.016, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 })
  );
  ghostRing.rotation.x = Math.PI / 2;
  scene.add(ghostRing);

  // Sun disk + corona + line-of-sight beam from mast head to Sun
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 20), new THREE.MeshBasicMaterial({ color: 0xfffbeb }));
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSunGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  corona.scale.set(2.6, 2.6, 1);
  sunMesh.add(corona);
  scene.add(sunMesh);

  const losMat = new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.9 });
  const losLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), losMat);
  scene.add(losLine);

  const occDot = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff453a }));
  occDot.visible = false;
  scene.add(occDot);

  let lastSiteKey = '';

  h.onSeeThrough((flag) => {
    lander.setXRay(flag);
    lolaRing.mat.wireframe = flag;
    lolaRing.mat.transparent = flag;
    lolaRing.mat.opacity = flag ? 0.45 : 1;
    terrain.mat.transparent = flag;
    terrain.mat.opacity = flag ? 0.35 : 1;
    terrain.mat.depthWrite = !flag;
  });

  return {
    ...h.api,
    update({ siteId, horizon, horizonAtFn, mastM, sunEl, sunAz, fraction, show2mGhost }) {
      const sKey = `${siteId}|${mastM}`;
      if (sKey !== lastSiteKey && horizon && horizonAtFn) {
        lastSiteKey = sKey;
        lolaRing.updateHorizon(horizonAtFn, horizon);
      }

      const baseTopY = 0.78;
      const mastReach = 0.48 + Math.log10(1 + mastM * 0.72) * 1.52;
      const headY = baseTopY + mastReach;

      for (let i = 0; i < segCount; i++) {
        const frac0 = i / segCount;
        const frac1 = (i + 1) / segCount;
        const segH = mastReach / segCount + 0.08;
        mastSegs[i].scale.y = segH;
        mastSegs[i].position.y = baseTopY + ((frac0 + frac1) * 0.5) * mastReach;
      }

      mastHead.position.y = headY;
      const azRad = (sunAz * Math.PI) / 180;
      mastHead.rotation.y = azRad;

      const base2mY = baseTopY + 0.48 + Math.log10(1 + 2 * 0.72) * 1.52;
      ghostRing.position.y = base2mY;
      ghostRing.visible = !!show2mGhost;

      const elRad = (Math.max(-8, sunEl) * Math.PI) / 180;
      const sunR = 11.2;
      const sx = sunR * Math.cos(elRad) * Math.sin(azRad);
      const sy = headY + sunR * Math.sin(elRad);
      const sz = sunR * Math.cos(elRad) * Math.cos(azRad);

      sunLight.position.set(sx, Math.max(0.3, sy), sz);
      sunLight.intensity = fraction > 0.02 ? 1.3 + fraction * 1.35 : 0.35;
      sunMesh.position.set(sx * 0.85, sy, sz * 0.85);
      sunMesh.visible = sunEl > -6;

      wing.cellMat.emissiveIntensity = 0.08 + fraction * 0.35;

      const losPos = losLine.geometry.attributes.position;
      losPos.setXYZ(0, 0, headY, 0);
      if (fraction > 0.02) {
        losPos.setXYZ(1, sunMesh.position.x, sunMesh.position.y, sunMesh.position.z);
        losMat.color.setHex(fraction >= 0.98 ? 0x4ade80 : 0xfbbf24);
        occDot.visible = false;
      } else {
        const bx = Math.sin(azRad) * 6.5;
        const bz = Math.cos(azRad) * 6.5;
        const by = headY + Math.tan(elRad) * 6.5;
        losPos.setXYZ(1, bx, Math.max(0.18, by), bz);
        losMat.color.setHex(0xff453a);
        occDot.position.set(bx, Math.max(0.18, by), bz);
        occDot.visible = true;
      }
      losPos.needsUpdate = true;
    },
  };
}

// =============================================================================
// LAB 3: Earth Libration & RF Link Budget 3D (Gimbaled Dish + LOLA Rim + Blue Marble Earth)
// =============================================================================
export function createComms3D(container) {
  const h = makeScene3D(container, {
    theta: 0.48,
    phi: 1.16,
    dist: 7.8,
    target: [0, 1.35, 0],
    bg: 0x050914,
    fogDensity: 0.008,
  });
  const { scene, camera, controls } = h;

  const terrain = buildLunarTerrainPatch({ radius: 3.1, segs: 56, seed: 303, rocks: 16, flatCenterR: 1.1, withSkirt: false, seamlessOuter: true });
  scene.add(terrain.group);

  const lolaRing = buildLolaHorizonRing({ innerR: 2.85, outerR: 8.6, azSamples: 216, heightScale: 1.85 });
  scene.add(lolaRing.mesh);

  // Communications Lander + Large Gimbaled Parabolic Dish
  const lander = buildLanderModel({ withDish: false });
  lander.group.scale.setScalar(0.8);
  scene.add(lander.group);

  const dishPivot = new THREE.Group();
  dishPivot.position.y = 0.86;
  scene.add(dishPivot);
  const dish = buildParabolicDishAssembly({ radius: 0.5, accentColor: 0x38bdf8 });
  dishPivot.add(dish.azGroup);

  // Real NASA Blue Marble Earth + Clouds + Atmosphere in the Lunar Sky
  const earthGroup = new THREE.Group();
  scene.add(earthGroup);
  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 36, 36),
    new THREE.MeshStandardMaterial({ map: getEarthTexture(), roughness: 0.52, metalness: 0.05 })
  );
  const clouds = new THREE.Mesh(
    new THREE.SphereGeometry(0.64, 32, 24),
    new THREE.MeshStandardMaterial({ map: getEarthCloudsTexture(), transparent: true, opacity: 0.62, depthWrite: false })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.7, 28, 20),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  earthGroup.add(earthMesh, clouds, halo);

  // 28-day Libration Path Loop in 3D Sky
  let libLine = null;
  const rfBeamMat = new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.28, gapSize: 0.14, transparent: true, opacity: 0.88 });
  const rfBeam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), rfBeamMat);
  scene.add(rfBeam);

  // 5 Animated RF Wavefront Rings pulsing along beam toward Earth
  const rfRings = Array.from({ length: 5 }, () => {
    const rm = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.02, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, depthWrite: false })
    );
    scene.add(rm);
    return rm;
  });

  const blockMarker = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff453a }));
  blockMarker.visible = false;
  scene.add(blockMarker);

  let lastSiteId = '';
  let dishOrigin = new THREE.Vector3(0, 1.32, 0);
  let targetEnd = new THREE.Vector3(0, 3, 7);
  let linkActive = true;

  h.onSeeThrough((flag) => {
    lander.setXRay(flag);
    lolaRing.mat.wireframe = flag;
    lolaRing.mat.transparent = flag;
    lolaRing.mat.opacity = flag ? 0.35 : 1;
    terrain.mat.transparent = flag;
    terrain.mat.opacity = flag ? 0.35 : 1;
    terrain.mat.depthWrite = !flag;
  });

  h.onFrame((dt, elapsed) => {
    earthMesh.rotation.y += dt * 0.35;
    clouds.rotation.y += dt * 0.48;
    const dir = targetEnd.clone().sub(dishOrigin);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize());
    rfRings.forEach((rm, i) => {
      rm.visible = linkActive;
      if (!linkActive) return;
      const t = (elapsed * 0.72 + i / rfRings.length) % 1;
      rm.position.copy(dishOrigin).addScaledVector(dir, t);
      rm.quaternion.copy(q);
      const s = 0.55 + t * 1.45;
      rm.scale.setScalar(s);
      rm.material.opacity = Math.sin(t * Math.PI) * 0.88;
    });
  });

  return {
    ...h.api,
    update({ siteId, horizon, horizonAtFn, earthAz, earthEl, los, margin, preset, librationPts }) {
      const skyR = 7.6;
      const azRad = (earthAz * Math.PI) / 180;
      const elRad = (earthEl * Math.PI) / 180;

      if (siteId !== lastSiteId && horizon && horizonAtFn) {
        lastSiteId = siteId;
        lolaRing.updateHorizon(horizonAtFn, horizon);

        // Auto-frame camera at a 3/4 oblique angle opposite Earth's azimuth (+0.42 rad swings Earth center-right away from top-left HUD)
        const camTh = azRad + Math.PI + 0.42;
        const camPh = 1.24;
        const camD = 8.4;
        camera.position.set(
          camD * Math.sin(camPh) * Math.sin(camTh),
          1.35 + camD * Math.cos(camPh),
          camD * Math.sin(camPh) * Math.cos(camTh)
        );
        controls.update();

        if (libLine) { scene.remove(libLine); libLine.geometry.dispose(); }
        if (librationPts?.length) {
          const pts3 = librationPts.map((p) => {
            const az = (p.az * Math.PI) / 180;
            const el = (p.el * Math.PI) / 180;
            return new THREE.Vector3(
              skyR * Math.cos(el) * Math.sin(az),
              1.35 + skyR * Math.sin(el),
              skyR * Math.cos(el) * Math.cos(az)
            );
          });
          libLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts3),
            new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.52 })
          );
          scene.add(libLine);
        }
      }

      const dScale = preset === 'x_hga' ? 1.25 : preset === 's_hga' ? 1.0 : 0.72;
      dishPivot.scale.setScalar(dScale);

      const ex = skyR * Math.cos(elRad) * Math.sin(azRad);
      const ey = 1.35 + skyR * Math.sin(elRad);
      const ez = skyR * Math.cos(elRad) * Math.cos(azRad);
      earthGroup.position.set(ex, ey, ez);

      dish.azGroup.rotation.y = azRad;
      dish.elGroup.rotation.x = -Math.max(-0.15, Math.min(1.4, elRad));

      dishOrigin.set(0, 1.32, 0);
      linkActive = !!los;
      const beamHex = !los ? 0xff453a : margin >= 3 ? 0x30d158 : margin >= 0 ? 0xfbbf24 : 0xff453a;
      rfBeamMat.color.setHex(beamHex);
      rfRings.forEach((rm) => { rm.material.color.setHex(beamHex); });
      dish.feedGlow.material.color.setHex(beamHex);
      dish.feedGlow.material.emissive.setHex(beamHex);

      const pos = rfBeam.geometry.attributes.position;
      pos.setXYZ(0, dishOrigin.x, dishOrigin.y, dishOrigin.z);
      if (los) {
        targetEnd.set(ex, ey, ez);
        pos.setXYZ(1, ex, ey, ez);
        blockMarker.visible = false;
      } else {
        const bx = Math.sin(azRad) * 5.2;
        const bz = Math.cos(azRad) * 5.2;
        const by = Math.max(0.25, 1.35 + Math.sin(elRad) * 5.2);
        targetEnd.set(bx, by, bz);
        pos.setXYZ(1, bx, by, bz);
        blockMarker.position.set(bx, by, bz);
        blockMarker.visible = true;
      }
      pos.needsUpdate = true;
      rfBeam.computeLineDistances();
    },
  };
}

// =============================================================================
// LAB 4: Energy Balance & Battery Sizing 3D (4-Legged Power Lander + Open Cutaway Battery Bay)
// =============================================================================
export function createBattery3D(container) {
  const h = makeScene3D(container, {
    theta: 0.44,
    phi: 1.1,
    dist: 6.5,
    target: [0, 0.88, 0],
    bg: 0x050914,
    fogDensity: 0.015,
  });
  const { scene, lights } = h;

  const terrain = buildLunarTerrainPatch({ radius: 8.5, segs: 60, seed: 404, rocks: 24, flatCenterR: 2.0 });
  scene.add(terrain.group);

  const foilMat = makeGoldFoilMat();
  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.85);
  const darkMat = makeMetalMat(0x334155, 0.42, 0.78);
  const carbonMat = makeCarbonMat();
  const radMat = makeRadiatorMat();
  const copperMat = makeMetalMat(0xd97706, 0.26, 0.9);

  // CLPS Articulated Lunar Power Skid Frame
  const rig = new THREE.Group();
  scene.add(rig);

  // Carbon deck plate + chamfered anodized perimeter chassis rails
  const deck = new THREE.Mesh(new RoundedBoxGeometry(3.46, 0.1, 1.66, 3, 0.024), carbonMat);
  deck.position.y = 0.43;
  deck.castShadow = true;
  deck.receiveShadow = true;
  rig.add(deck);
  for (const rz of [-0.82, 0.82]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(3.52, 0.14, 0.08, 2, 0.016), metalMat);
    rail.position.set(0, 0.42, rz);
    rail.castShadow = true;
    rig.add(rail);
  }
  for (const rx of [-1.72, 1.72]) {
    const endRail = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.14, 1.7, 2, 0.016), metalMat);
    endRail.position.set(rx, 0.42, 0);
    rig.add(endRail);
  }

  for (const lx of [-1.45, 1.45]) {
    for (const lz of [-0.72, 0.72]) {
      const footX = lx * 1.18;
      const footZ = lz * 1.25;
      const top = new THREE.Vector3(lx, 0.42, lz);
      const mid = top.clone().lerp(new THREE.Vector3(footX, 0.03, footZ), 0.54);
      const bot = new THREE.Vector3(footX, 0.03, footZ);
      const upperLen = top.distanceTo(mid);
      const legUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, upperLen, 10), foilMat);
      legUpper.position.copy(top).add(mid).multiplyScalar(0.5);
      legUpper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(top).normalize());
      legUpper.castShadow = true;
      const lowerLen = mid.distanceTo(bot);
      const legLower = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.024, lowerLen, 10), metalMat);
      legLower.position.copy(mid).add(bot).multiplyScalar(0.5);
      legLower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bot.clone().sub(mid).normalize());
      legLower.castShadow = true;
      // Diagonal inner A-frame brace to deck underside
      const braceAnchor = new THREE.Vector3(lx * 0.72, 0.37, lz * 0.55);
      const bLen = braceAnchor.distanceTo(mid);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, bLen, 6), darkMat);
      brace.position.copy(braceAnchor).add(mid).multiplyScalar(0.5);
      brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), mid.clone().sub(braceAnchor).normalize());
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.045, 16), metalMat);
      pad.position.set(footX, 0.022, footZ);
      pad.receiveShadow = true;
      rig.add(legUpper, legLower, brace, pad);
    }
  }

  // Left (-1.22): Truss Solar Wing Mast + Gimbal Pedestal
  const mastBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 12), darkMat);
  mastBase.position.set(-1.22, 0.52, 0);
  rig.add(mastBase);
  const mast = buildTriangularTrussMastSegment({ radius: 0.072, height: 1.16, bays: 5, chordR: 0.01, mat: metalMat, braceMat: darkMat });
  mast.position.set(-1.22, 1.1, 0);
  rig.add(mast);
  const wing = buildSolarWingAssembly({ width: 1.24, height: 0.86, showArrow: false });
  wing.root.position.set(-1.22, 1.7, 0);
  wing.panelGroup.rotation.x = Math.PI / 2 - 0.15;
  rig.add(wing.root);

  // Center (0): Open-Front Cutaway Modular Li-Ion Battery Bay (gold Kapton MLI + corner posts + white louvers)
  const shroudMat = makeGoldFoilMat({ opacity: 1 });
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.08, 1.04, 2, 0.015), shroudMat);
  roof.position.set(0, 1.28, 0);
  const backWall = new THREE.Mesh(new RoundedBoxGeometry(1.48, 0.82, 0.08, 2, 0.015), shroudMat);
  backWall.position.set(0, 0.88, -0.48);
  const leftWall = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.82, 1.0, 2, 0.015), shroudMat);
  leftWall.position.set(-0.7, 0.88, 0);
  const rightWall = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.82, 1.0, 2, 0.015), shroudMat);
  rightWall.position.set(0.7, 0.88, 0);
  rig.add(roof, backWall, leftWall, rightWall);

  // Structural corner posts + exterior white thermal louver fin panels
  for (const px of [-0.71, 0.71]) {
    for (const pz of [-0.49, 0.49]) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.86, 0.075, 2, 0.012), metalMat);
      post.position.set(px, 0.88, pz);
      rig.add(post);
    }
    const louverSide = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.56, 0.72, 2, 0.008), radMat);
    louverSide.position.set(px + Math.sign(px) * 0.052, 0.88, 0);
    rig.add(louverSide);
  }
  const topBusBar = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.036, 0.08, 2, 0.008), copperMat);
  topBusBar.position.set(0, 1.33, 0);
  rig.add(topBusBar);

  // Protective clear glass door on front + 10 glowing Li-ion cell cartridges with aluminum cap rails
  const glassDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.34, 0.74, 0.02),
    new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.16, roughness: 0.1, clearcoat: 1, depthWrite: false })
  );
  glassDoor.position.set(0, 0.88, 0.48);
  rig.add(glassDoor);

  const cellStacks = [];
  for (let i = 0; i < 10; i++) {
    const cx = -0.54 + i * 0.12;
    const shell = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.66, 0.68, 2, 0.014), darkMat);
    shell.position.set(cx, 0.86, -0.02);
    const termCap = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.04, 0.56, 2, 0.006), metalMat);
    termCap.position.set(cx, 1.2, -0.02);
    const barMat = new THREE.MeshStandardMaterial({
      color: 0x30d158,
      emissive: 0x30d158,
      emissiveIntensity: 1.05,
      roughness: 0.2,
    });
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.064, 0.58, 0.72, 2, 0.01), barMat);
    bar.position.set(cx, 0.86, 0);
    rig.add(shell, termCap, bar);
    cellStacks.push({ shell, bar, barMat });
  }

  // Right (+1.22): Finned Thermal Radiator & Ceramic IR Survival Heater Avionics Bay
  const loadChassis = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.64, 0.88, 3, 0.03), darkMat);
  loadChassis.position.set(1.22, 0.8, 0);
  loadChassis.castShadow = true;
  rig.add(loadChassis);
  const loadCap = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.06, 0.9, 2, 0.012), metalMat);
  loadCap.position.set(1.22, 1.14, 0);
  rig.add(loadCap);
  const ceramicMount = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.52, 0.05, 2, 0.01), radMat);
  ceramicMount.position.set(1.22, 0.8, 0.43);
  rig.add(ceramicMount);
  // Extruded aluminum heatsink fins along right exterior face
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.54, 0.045, 2, 0.008), metalMat);
    fin.position.set(1.62, 0.8, f * 0.16);
    fin.castShadow = true;
    rig.add(fin);
  }

  const heaterMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.9, roughness: 0.35 });
  for (let i = 0; i < 4; i++) {
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 8, 20), heaterMat);
    coil.position.set(1.22, 0.62 + i * 0.11, 0.47);
    rig.add(coil);
  }

  // Flanged copper-foil power bus conduits
  const busLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.6, 10), copperMat);
  busLeft.rotation.z = Math.PI / 2;
  busLeft.position.set(-0.96, 0.56, 0.22);
  const busRight = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.45, 10), copperMat);
  busRight.rotation.z = Math.PI / 2;
  busRight.position.set(0.88, 0.56, 0.22);
  for (const fx of [-1.18, -0.74, 0.72, 1.04]) {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.035, 10), metalMat);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(fx, 0.56, 0.22);
    rig.add(flange);
  }
  rig.add(busLeft, busRight);

  const flowStream = buildParticleStream({ count: 26, color: 0xfbbf24, size: 0.22, additive: true, opacity: 0.95 });
  rig.add(flowStream.points);

  const frostHalo = new THREE.Mesh(
    new THREE.TorusGeometry(0.84, 0.04, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0 })
  );
  frostHalo.rotation.x = Math.PI / 2;
  frostHalo.position.set(1.22, 0.52, 0);
  rig.add(frostHalo);

  // Distant Sun sphere
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 16), new THREE.MeshBasicMaterial({ color: 0xfffbeb }));
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: getSunGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.set(2.0, 2.0, 1);
  sunMesh.add(corona);
  scene.add(sunMesh);

  let isCharging = true;
  let flowSpeed = 1;
  let isEmpty = false;

  h.onSeeThrough((flag) => {
    shroudMat.opacity = flag ? 0.22 : 1.0;
    shroudMat.depthWrite = !flag;
    terrain.mat.transparent = flag;
    terrain.mat.opacity = flag ? 0.35 : 1;
    terrain.mat.depthWrite = !flag;
  });

  h.onFrame((dt, elapsed) => {
    for (let i = 0; i < flowStream.count; i++) {
      const m = flowStream.meta[i];
      const t = (elapsed * flowSpeed + m.phase) % 1;
      const x = isCharging ? -1.22 + t * 1.22 : 0.0 + t * 1.22;
      const y = 0.56 + Math.sin(t * Math.PI) * 0.08;
      flowStream.pos[i * 3] = x;
      flowStream.pos[i * 3 + 1] = y;
      flowStream.pos[i * 3 + 2] = 0.28 + Math.sin(i * 2.1) * 0.08;
    }
    flowStream.geo.attributes.position.needsUpdate = true;
    flowStream.points.visible = !isEmpty || isCharging;
    frostHalo.material.opacity = isEmpty ? 0.5 + 0.25 * Math.sin(elapsed * 4) : 0;
  });

  return {
    ...h.api,
    update({ solarW, loadW, socFrac, capKwh, emptyNow }) {
      const lit = solarW > 5;
      const sunNorm = Math.min(1, solarW / 500);
      lights.key.intensity = lit ? 1.4 + sunNorm * 1.4 : 0.28;
      lights.key.position.set(-7, 3 + sunNorm * 6, 4);
      sunMesh.position.set(-6.5, 2.4 + sunNorm * 3.8, 3);
      sunMesh.visible = lit;
      wing.cellMat.emissiveIntensity = lit ? 0.14 + sunNorm * 0.38 : 0.03;

      const activeCells = Math.max(1, Math.min(10, Math.round((capKwh / 50) * 10)));
      const socColor = socFrac <= 0.02 ? 0xff453a : socFrac < 0.22 ? 0xfbbf24 : 0x30d158;
      cellStacks.forEach((c, idx) => {
        const show = idx < activeCells;
        c.shell.visible = show;
        c.bar.visible = show;
        if (!show) return;
        const fill = Math.max(0.06, socFrac);
        c.bar.scale.y = fill;
        c.bar.position.y = 0.86 - (1 - fill) * 0.28;
        c.barMat.color.setHex(socColor);
        c.barMat.emissive.setHex(socColor);
      });

      const net = solarW - loadW;
      isCharging = net >= 0;
      isEmpty = !!emptyNow || socFrac <= 0.005;
      flowSpeed = 0.5 + Math.min(2.2, Math.abs(net) / 250);
      flowStream.mat.color.setHex(isCharging ? 0xfbbf24 : 0x38bdf8);

      const heatNorm = isEmpty ? 0 : Math.min(1, loadW / 280);
      heaterMat.emissiveIntensity = 0.2 + heatNorm * 1.3;
      heaterMat.color.setHex(isEmpty ? 0x64748b : 0xf97316);
    },
  };
}

// =============================================================================
// LAB 7: Surface Temperature & Radiative Equilibrium 3D (Thermal Regolith Slab + Diviner Station)
// =============================================================================
export function createThermal3D(container) {
  const h = makeScene3D(container, {
    theta: 0.48,
    phi: 1.08,
    dist: 6.2,
    target: [0, 0.42, 0],
    bg: 0x050812,
    fogDensity: 0.015,
  });
  const { scene, lights } = h;

  const regMat = new THREE.MeshStandardMaterial({
    map: getRegolithTexture('highland'),
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(1.05, 1.05),
    vertexColors: true,
    color: 0xb0bccf,
    emissive: 0x000000,
    emissiveIntensity: 0.3,
    roughness: 0.9,
    metalness: 0.04,
    transparent: true,
    opacity: 1,
  });

  const slabW = 5.2;
  const thermalSegs = 64;
  const thermalCraters = [
    [-1.2, 0.85, 1.05, 0.34],
    [1.25, -1.05, 0.95, 0.28],
    [-1.4, -1.3, 0.65, 0.16],
    [0.05, -1.85, 0.55, 0.14],
  ];
  const groundY = (x, z) => {
    const padDist = Math.hypot(x - 1.15, z - 0.85);
    const padFlat = Math.min(1, Math.max(0, (padDist - 0.52) / 0.55));
    const { y: cy } = evalLunarCraters(x, z, thermalCraters);
    const rel = sampleLunarRelief(x, z, 707);
    return rel * (0.2 + 1.05 * padFlat) + cy * padFlat;
  };
  const topGeo = new THREE.PlaneGeometry(slabW, slabW, thermalSegs, thermalSegs);
  topGeo.rotateX(-Math.PI / 2);
  const tPos = topGeo.attributes.position;
  const tCols = new Float32Array(tPos.count * 3);
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    tPos.setY(i, groundY(x, z));
    const { shade } = evalLunarCraters(x, z, thermalCraters);
    const coldTrap = Math.max(0, 1 - Math.hypot(x + 1.2, z - 0.85) / 0.88);
    const bright = Math.max(0.62, Math.min(1.16, 0.94 + shade));
    tCols[i * 3] = bright * (1 - coldTrap * 0.14);
    tCols[i * 3 + 1] = bright * (1 + coldTrap * 0.02);
    tCols[i * 3 + 2] = Math.min(1.22, bright * (1.02 + coldTrap * 0.16));
  }
  topGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));
  topGeo.computeVertexNormals();
  const topMesh = new THREE.Mesh(topGeo, regMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  scene.add(topMesh);

  const strataMat = new THREE.MeshStandardMaterial({
    map: getStrataTexture(),
    color: 0xcbd5e1,
    roughness: 0.92,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 1,
  });
  const slabBox = buildContouredRectSkirt({
    width: slabW,
    depth: slabW,
    segsX: thermalSegs,
    segsZ: thermalSegs,
    heightAt: groundY,
    bottomY: -0.88,
    strataMat,
  });
  scene.add(slabBox);

  // Flush-seated angular boulders scattered across terrain slice
  const thRand = mulberry32(7711);
  const thRockMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    normalMap: getRegolithNormalTexture(),
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.88,
  });
  for (let i = 0; i < 14; i++) {
    const rx = (thRand() - 0.5) * 4.4;
    const rz = (thRand() - 0.5) * 4.4;
    if (Math.hypot(rx - 1.15, rz - 0.85) < 0.72) continue;
    const rs = 0.05 + thRand() * 0.1;
    const rock = new THREE.Mesh(createAngularBoulderGeo(rs, 780 + i * 23), thRockMat);
    rock.position.set(rx, groundY(rx, rz) + rs * 0.12, rz);
    rock.rotation.set((thRand() - 0.5) * 0.4, thRand() * Math.PI * 2, (thRand() - 0.5) * 0.4);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }

  const coreInertiaMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.38,
  });
  const coreInertia = new THREE.Mesh(new THREE.BoxGeometry(slabW * 0.9, 0.36, slabW * 0.9), coreInertiaMat);
  coreInertia.position.y = -0.32;
  scene.add(coreInertia);

  // Detailed Apollo ALSEP / Diviner IR Radiometer Tripod Station + Heat-Flow Probe (center-right away from HUD)
  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.85);
  const foilMat = makeGoldFoilMat();
  const station = new THREE.Group();
  station.position.set(1.15, groundY(1.15, 0.85), 0.85);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.72, 8), metalMat);
    leg.position.set(Math.cos(a) * 0.22, 0.34, Math.sin(a) * 0.22);
    leg.rotation.z = Math.cos(a) * 0.42;
    leg.rotation.x = -Math.sin(a) * 0.42;
    leg.castShadow = true;
    station.add(leg);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.95, 10), metalMat);
  mast.position.y = 0.72;
  mast.castShadow = true;
  const instrBox = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.22, 0.28, 2, 0.025), foilMat);
  instrBox.position.y = 1.22;
  instrBox.castShadow = true;
  const shadeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.04, 16), makeRadiatorMat());
  shadeCap.position.y = 1.42;
  const lensCone = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.6 }));
  lensCone.rotation.x = Math.PI * 0.72;
  lensCone.position.set(-0.18, 1.15, -0.14);
  const probeRod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.88, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.65 }));
  probeRod.position.set(-0.48, 0.02, -0.22);
  station.add(mast, instrBox, shadeCap, lensCone, probeRod);
  scene.add(station);

  // Orbiting Sun
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 18, 18), new THREE.MeshBasicMaterial({ color: 0xfffbeb }));
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: getSunGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.set(2.4, 2.4, 1);
  sunMesh.add(corona);
  scene.add(sunMesh);

  const inPhotons = buildParticleStream({ count: 26, color: 0xfbbf24, size: 0.19, additive: true, opacity: 0.92 });
  const refPhotons = buildParticleStream({ count: 16, color: 0xfef9c3, size: 0.16, additive: true, opacity: 0.72 });
  const irPhotons = buildParticleStream({ count: 36, color: 0xf97316, size: 0.22, additive: true, opacity: 0.9 });
  scene.add(inPhotons.points, refPhotons.points, irPhotons.points);

  let sunVec = new THREE.Vector3(0, 1, 0);
  let qNorm = 0.5;
  let albVal = 0.12;
  let tempNorm = 0.5;

  h.onSeeThrough((flag) => {
    regMat.opacity = flag ? 0.35 : 1;
    strataMat.opacity = flag ? 0.32 : 1;
    regMat.depthWrite = !flag;
    strataMat.depthWrite = !flag;
    coreInertiaMat.opacity = flag ? 0.85 : 0.38;
  });

  h.onFrame((dt, elapsed) => {
    const showSun = qNorm > 0.01;
    inPhotons.points.visible = showSun;
    refPhotons.points.visible = showSun && albVal > 0.04;
    if (showSun) {
      for (let i = 0; i < inPhotons.count; i++) {
        const t = (elapsed * 0.9 + inPhotons.meta[i].phase) % 1;
        const bx = ((i % 5) - 2) * 0.72;
        const bz = (Math.floor(i / 5) - 2) * 0.72;
        const dist = (1 - t) * 3.8;
        inPhotons.pos[i * 3] = bx + sunVec.x * dist;
        inPhotons.pos[i * 3 + 1] = 0.05 + sunVec.y * dist;
        inPhotons.pos[i * 3 + 2] = bz + sunVec.z * dist;
      }
      inPhotons.geo.attributes.position.needsUpdate = true;

      const refCount = Math.max(2, Math.round(refPhotons.count * albVal));
      for (let i = 0; i < refPhotons.count; i++) {
        if (i >= refCount) {
          refPhotons.pos[i * 3 + 1] = -99;
          continue;
        }
        const t = (elapsed * 0.85 + refPhotons.meta[i].phase) % 1;
        const bx = ((i % 4) - 1.5) * 0.8;
        const bz = (Math.floor(i / 4) - 1.5) * 0.8;
        const dist = t * 2.8;
        refPhotons.pos[i * 3] = bx - sunVec.x * dist;
        refPhotons.pos[i * 3 + 1] = 0.08 + Math.max(0.25, sunVec.y) * dist;
        refPhotons.pos[i * 3 + 2] = bz - sunVec.z * dist;
      }
      refPhotons.geo.attributes.position.needsUpdate = true;
    }

    const irRate = 0.25 + tempNorm * 1.15;
    irPhotons.mat.opacity = 0.25 + tempNorm * 0.7;
    for (let i = 0; i < irPhotons.count; i++) {
      const t = (elapsed * irRate + irPhotons.meta[i].phase) % 1;
      const bx = Math.sin(i * 1.9) * 1.9;
      const bz = Math.cos(i * 2.7) * 1.9;
      irPhotons.pos[i * 3] = bx;
      irPhotons.pos[i * 3 + 1] = 0.08 + t * (1.2 + tempNorm * 2.3);
      irPhotons.pos[i * 3 + 2] = bz;
    }
    irPhotons.geo.attributes.position.needsUpdate = true;
  });

  return {
    ...h.api,
    update({ latDeg, dayOffset, albedo, tempK, qSun, thermalLag }) {
      const phase = (dayOffset / 29.53) * Math.PI * 2;
      const latRad = (latDeg * Math.PI) / 180;
      const cosZ = Math.cos(latRad) * Math.sin(phase);
      const sx = Math.cos(phase) * 7.5;
      const sy = Math.sin(phase) * Math.cos(latRad) * 8.5;
      const sz = -Math.sin(latRad) * 4.5 + Math.sin(phase) * 1.5;

      sunVec.set(sx, Math.max(0.15, sy), sz).normalize();
      lights.key.position.set(sx, Math.max(0.3, sy), sz);
      lights.key.intensity = cosZ > 0 ? 0.95 + cosZ * 2.1 : 0.22;
      sunMesh.position.set(sx * 0.85, sy * 0.85, sz * 0.85);
      sunMesh.visible = sy > -1.0;

      albVal = albedo;
      qNorm = Math.min(1, qSun / 1200);
      tempNorm = Math.max(0, Math.min(1, (tempK - 40) / 360));

      const albTone = 0.35 + albedo * 0.65;
      const baseCol = new THREE.Color(albTone, albTone * 1.01, albTone * 1.04);
      const thermCol = new THREE.Color();
      if (tempK < 140) {
        thermCol.setHex(0x1d4ed8);
      } else if (tempK < 273) {
        thermCol.setHex(0x38bdf8).lerp(new THREE.Color(0x1e293b), (tempK - 140) / 133);
      } else {
        thermCol.setHex(0x7c2d12).lerp(new THREE.Color(0xf97316), Math.min(1, (tempK - 273) / 130));
      }
      regMat.color.copy(baseCol);
      regMat.emissive.copy(thermCol);
      regMat.emissiveIntensity = tempK < 140 ? 0.35 : tempK > 273 ? 0.12 + ((tempK - 273) / 130) * 0.55 : 0.08;

      coreInertia.visible = !!thermalLag;
      coreInertiaMat.emissiveIntensity = thermalLag ? 0.3 + tempNorm * 0.95 : 0;
    },
  };
}

// =============================================================================
// LAB 8: Lunar Eclipses & Earth's Umbra 3D (Volumetric Shadow Cones + Tangent Rays)
// =============================================================================
export function createEclipse3D(container) {
  const h = makeScene3D(container, {
    theta: 0.38,
    phi: 0.98,
    dist: 9.4,
    target: [1.2, 0, 0],
    bg: 0x040710,
    fogDensity: 0.006,
  });
  const { scene, lights } = h;

  lights.key.position.set(-14, 1.8, 2.5);
  lights.key.intensity = 2.65;
  lights.hemi.intensity = 0.72;

  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.58, 24, 24), new THREE.MeshBasicMaterial({ color: 0xfffbeb }));
  sunMesh.position.set(-8.2, 0, 0);
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({ map: getSunGlowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  corona.scale.set(4.0, 4.0, 1);
  sunMesh.add(corona);
  scene.add(sunMesh);

  const earthGroup = new THREE.Group();
  earthGroup.position.set(-2.2, 0, 0);
  scene.add(earthGroup);

  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.94, 40, 40),
    new THREE.MeshStandardMaterial({ map: getEarthTexture(), roughness: 0.52, metalness: 0.05 })
  );
  const earthClouds = new THREE.Mesh(
    new THREE.SphereGeometry(0.96, 32, 24),
    new THREE.MeshStandardMaterial({ map: getEarthCloudsTexture(), transparent: true, opacity: 0.62, depthWrite: false })
  );
  const twilightRim = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, 32, 24),
    new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.32, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  earthGroup.add(earthMesh, earthClouds, twilightRim);

  const eclipticGrid = new THREE.GridHelper(12, 16, 0x38bdf8, 0x1e293b);
  eclipticGrid.material.transparent = true;
  eclipticGrid.material.opacity = 0.22;
  eclipticGrid.position.set(1.4, -1.65, 0);
  scene.add(eclipticGrid);

  const coneLen = 9.0;
  const penumbraMat = new THREE.MeshBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.13,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const penumbraCone = new THREE.Mesh(new THREE.CylinderGeometry(1.78, 0.94, coneLen, 36, 1, true), penumbraMat);
  penumbraCone.rotation.z = -Math.PI / 2;
  penumbraCone.position.set(-2.2 + coneLen / 2, 0, 0);
  scene.add(penumbraCone);

  const umbraMat = new THREE.MeshBasicMaterial({
    color: 0x7f1d1d,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const umbraCone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.94, coneLen, 36, 1, true), umbraMat);
  umbraCone.rotation.z = -Math.PI / 2;
  umbraCone.position.set(-2.2 + coneLen / 2, 0, 0);
  scene.add(umbraCone);

  // Tangent solar light rays grazing Earth's top & bottom limbs
  const rayMat = new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.42 });
  for (const sy of [-0.94, 0.94]) {
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-8.2, sy * 1.1, 0), new THREE.Vector3(6.8, sy * 0.46, 0)]),
      rayMat
    );
    l.computeLineDistances();
    scene.add(l);
  }

  const umbraCrossRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0xf87171, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
  );
  umbraCrossRing.rotation.y = Math.PI / 2;
  const penumCrossRing = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.0, 48),
    new THREE.MeshBasicMaterial({ color: 0x94a3b8, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
  );
  penumCrossRing.rotation.y = Math.PI / 2;
  scene.add(umbraCrossRing, penumCrossRing);

  const trackLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -2.8), new THREE.Vector3(0, 0, 2.8)]),
    new THREE.LineDashedMaterial({ color: 0x38bdf8, dashSize: 0.2, gapSize: 0.14, transparent: true, opacity: 0.65 })
  );
  trackLine.computeLineDistances();
  scene.add(trackLine);

  const moonMat = new THREE.MeshStandardMaterial({
    map: getMoonTexture(),
    color: 0xffffff,
    emissive: 0x1e293b,
    emissiveIntensity: 0.25,
    roughness: 0.88,
  });
  const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.33, 32, 32), moonMat);
  scene.add(moonMesh);

  h.onSeeThrough((flag) => {
    umbraMat.wireframe = flag;
    penumbraMat.wireframe = flag;
    umbraMat.opacity = flag ? 0.58 : 0.36;
    penumbraMat.opacity = flag ? 0.28 : 0.13;
  });

  h.onFrame((dt) => {
    earthMesh.rotation.y += dt * 0.35;
    earthClouds.rotation.y += dt * 0.45;
  });

  return {
    ...h.api,
    update({ distKm, offsetDeg, xDeg, umbraDeg, penumDeg, moonDeg, phase }) {
      const moonX = 2.4 + ((distKm - 356400) / (406700 - 356400)) * 1.8;
      const degScale = 1.18;
      const mz = xDeg * degScale;
      const my = offsetDeg * degScale;

      moonMesh.position.set(moonX, my, mz);
      moonMesh.scale.setScalar((moonDeg / 0.26) * 0.98);

      trackLine.position.set(moonX, my, 0);
      umbraCrossRing.position.set(moonX, 0, 0);
      umbraCrossRing.scale.setScalar(umbraDeg * degScale);
      penumCrossRing.position.set(moonX, 0, 0);
      penumCrossRing.scale.setScalar(penumDeg * degScale);

      const uAtEnd = Math.max(0.2, 0.94 - (0.94 - umbraDeg * degScale) * (coneLen / (moonX + 2.2)));
      umbraCone.geometry.dispose();
      umbraCone.geometry = new THREE.CylinderGeometry(uAtEnd, 0.94, coneLen, 36, 1, true);

      if (phase.startsWith('Total')) {
        moonMat.color.setHex(0x991b1b);
        moonMat.emissive.setHex(0x7f1d1d);
        moonMat.emissiveIntensity = 0.78;
      } else if (phase === 'Partial Umbral') {
        moonMat.color.setHex(0xfb923c);
        moonMat.emissive.setHex(0x9a3412);
        moonMat.emissiveIntensity = 0.42;
      } else if (phase === 'Penumbral') {
        moonMat.color.setHex(0xcbd5e1);
        moonMat.emissive.setHex(0x1e293b);
        moonMat.emissiveIntensity = 0.2;
      } else {
        moonMat.color.setHex(0xffffff);
        moonMat.emissive.setHex(0x334155);
        moonMat.emissiveIntensity = 0.28;
      }
    },
  };
}

// =============================================================================
// LAB 12: Lunar Ice Mining & Propellant (ISRU) 3D (Crater Mine -> Open Electrolysis -> Truss Tanks)
// =============================================================================
export function createIsru3D(container) {
  const h = makeScene3D(container, {
    theta: 0.44,
    phi: 1.08,
    dist: 9.2,
    target: [0.22, 0.92, 0],
    bg: 0x050914,
    fogDensity: 0.014,
  });
  const { scene } = h;

  const terrain = buildLunarTerrainPatch({ radius: 9.0, segs: 64, seed: 1212, rocks: 24, flatCenterR: 3.4 });
  scene.add(terrain.group);

  const metalMat = makeMetalMat(0xcbd5e1, 0.25, 0.85);
  const darkMat = makeMetalMat(0x334155, 0.42, 0.78);
  const foilMat = makeGoldFoilMat();
  const carbonMat = makeCarbonMat();
  const radMat = makeRadiatorMat();

  // --- LEFT (-2.6): Sculpted Tiered PSR Polar Crater Bank + Rotary Auger + Sublimation Dome ---
  const moundGeo = new THREE.PlaneGeometry(3.4, 3.2, 42, 42);
  moundGeo.rotateX(-Math.PI / 2);
  const mPos = moundGeo.attributes.position;
  const mCols = new Float32Array(mPos.count * 3);
  for (let i = 0; i < mPos.count; i++) {
    const lx = mPos.getX(i);
    const lz = mPos.getZ(i);
    const distC = Math.hypot(lx, lz);
    const distDome = Math.hypot(lx - 0.2, lz);
    const ang = Math.atan2(lz, lx);
    const env = Math.max(0, 1 - Math.pow(distC / 1.55, 1.7));
    const ridge = Math.sin(ang * 3 + 0.5) * 0.14 + Math.cos(ang * 5 - 0.8) * 0.08;
    const bench = 0.84 * env * (1 + ridge * 0.45);
    // Excavated frost bench + smooth crater rim skirt down to y=0
    const pitCut = distDome < 0.72 ? (1 - (distDome / 0.72) ** 2) * 0.22 : 0;
    const y = Math.max(-0.02, bench - pitCut + sampleLunarRelief(lx, lz, 1288) * 0.45 * env);
    mPos.setY(i, y);
    const frost = distDome < 0.82 ? Math.max(0, 1 - distDome / 0.82) * 0.32 : 0;
    const shade = 0.62 + env * 0.34;
    mCols[i * 3] = shade * (1 - frost * 0.2);
    mCols[i * 3 + 1] = shade * (1 + frost * 0.12);
    mCols[i * 3 + 2] = Math.min(1.2, shade * (1.05 + frost * 0.48));
  }
  moundGeo.setAttribute('color', new THREE.BufferAttribute(mCols, 3));
  moundGeo.computeVertexNormals();
  const iceWall = new THREE.Mesh(
    moundGeo,
    new THREE.MeshStandardMaterial({
      map: getRegolithTexture('rim'),
      normalMap: getRegolithNormalTexture(),
      normalScale: new THREE.Vector2(1.0, 1.0),
      vertexColors: true,
      color: 0x94a3b8,
      roughness: 0.88,
      transparent: true,
      opacity: 1,
    })
  );
  iceWall.position.set(-2.6, 0.01, 0);
  iceWall.receiveShadow = true;
  iceWall.castShadow = true;
  scene.add(iceWall);

  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.15,
    transparent: true,
    opacity: 0.9,
  });
  const randIce = mulberry32(1200);
  const iceCrystals = Array.from({ length: 14 }, () => {
    const cr = new THREE.Mesh(new THREE.OctahedronGeometry(0.11 + randIce() * 0.09, 0), iceMat);
    cr.position.set(-2.6 + (randIce() - 0.5) * 1.2, 0.74 + randIce() * 0.22, (randIce() - 0.5) * 1.2);
    cr.rotation.set(randIce() * 2, randIce() * 2, randIce() * 2);
    scene.add(cr);
    return cr;
  });

  const domeMat = new THREE.MeshPhysicalMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.3, roughness: 0.12, clearcoat: 1 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.6, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2), domeMat);
  dome.position.set(-2.4, 0.72, 0);
  scene.add(dome);

  const auger = new THREE.Group();
  auger.position.set(-2.4, 1.02, 0);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.96, 12), metalMat);
  const driveHead = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.18, 12), foilMat);
  driveHead.position.y = 0.46;
  const bit = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 8), foilMat);
  bit.rotation.x = Math.PI;
  bit.position.y = -0.44;
  auger.add(shaft, driveHead, bit);
  // Helical auger cutter flights along the shaft
  for (let f = 0; f < 6; f++) {
    const flight = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.025, 14), metalMat);
    flight.position.y = -0.26 + f * 0.11;
    flight.rotation.z = 0.26;
    flight.rotation.y = f * 0.9;
    auger.add(flight);
  }
  scene.add(auger);

  // Stationary tripod drill gantry straddling sublimation dome
  for (let t = 0; t < 3; t++) {
    const ang = (t * Math.PI * 2) / 3 + 0.4;
    const gTop = new THREE.Vector3(-2.4 + Math.cos(ang) * 0.1, 1.56, Math.sin(ang) * 0.1);
    const gBot = new THREE.Vector3(-2.4 + Math.cos(ang) * 0.76, 0.62, Math.sin(ang) * 0.76);
    const gLen = gTop.distanceTo(gBot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, gLen, 8), darkMat);
    leg.position.copy(gTop).add(gBot).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), gBot.clone().sub(gTop).normalize());
    scene.add(leg);
  }
  const gantryRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 18), metalMat);
  gantryRing.rotation.x = Math.PI / 2;
  gantryRing.position.set(-2.4, 1.54, 0);
  scene.add(gantryRing);

  const vaporStream = buildParticleStream({ count: 28, color: 0xbae6fd, size: 0.2, additive: true, opacity: 0.82 });
  scene.add(vaporStream.points);

  const pipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1.4, 12), foilMat);
  pipe1.rotation.z = Math.PI / 2;
  pipe1.position.set(-1.35, 0.62, 0);
  scene.add(pipe1);

  // --- CENTER (0): Open-Frame Truss Solar PEM Electrolysis Reactor + Cyclone Separators ---
  const reactorFrame = new THREE.Group();
  scene.add(reactorFrame);
  const basePlate = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.14, 1.24, 2, 0.025), carbonMat);
  basePlate.position.y = 0.08;
  reactorFrame.add(basePlate);

  const reactorShroudMat = makeGoldFoilMat({ opacity: 0.42 });
  const reactorCore = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.92, 1.02, 3, 0.03), reactorShroudMat);
  reactorCore.position.y = 0.6;
  reactorFrame.add(reactorCore);

  for (const cx of [-0.58, 0.58]) {
    for (const cz of [-0.46, 0.46]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.02, 8), metalMat);
      strut.position.set(cx, 0.58, cz);
      reactorFrame.add(strut);
    }
  }
  // Twin stainless vapor/gas cyclone separator drums + manifold gauges
  for (const sx of [-0.8, 0.8]) {
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.66, 14), metalMat);
    cyl.position.set(sx, 0.68, 0.36);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), radMat);
    gauge.rotation.x = Math.PI / 2;
    gauge.position.set(sx * 0.86, 0.92, 0.54);
    reactorFrame.add(cyl, gauge);
  }

  // Glowing vertical PEM H2O -> 2H2 + O2 catalytic tubes inside open frame
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95, roughness: 0.2 });
  for (let i = -2; i <= 2; i++) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.78, 14), stackMat);
    tube.position.set(i * 0.21, 0.58, 0);
    reactorFrame.add(tube);
  }

  const solarMast = buildTriangularTrussMastSegment({ radius: 0.08, height: 0.9, bays: 4, chordR: 0.01, mat: metalMat, braceMat: darkMat });
  solarMast.position.set(0, 1.48, 0);
  scene.add(solarMast);

  const wing = buildSolarWingAssembly({ width: 1.58, height: 0.78, showArrow: false });
  wing.root.position.set(0, 1.95, 0);
  wing.panelGroup.rotation.x = Math.PI / 2 - 0.18;
  scene.add(wing.root);

  const pipeO2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.5, roughness: 0.3 }));
  pipeO2.rotation.z = Math.PI / 2;
  pipeO2.position.set(1.35, 0.52, -0.38);
  const pipeH2 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.5, roughness: 0.3 }));
  pipeH2.rotation.z = Math.PI / 2;
  pipeH2.position.set(1.75, 0.42, 0.42);
  scene.add(pipeO2, pipeH2);

  // --- RIGHT: Sunshield-Cradled Cutaway Cryogenic LOX & LH2 Dewar Tanks ---
  const makeTank = (x, z, r, height, liquidHex) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      clearcoat: 1,
      depthWrite: false,
    });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 24, 1, true), glassMat);
    wall.position.y = height / 2 + 0.24;
    const capTop = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), radMat);
    capTop.position.y = height + 0.24;
    const reliefDome = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.18, 12), foilMat);
    reliefDome.position.y = height + r + 0.25;
    const capBot = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.15, 0.24, 20), darkMat);
    capBot.position.y = 0.12;
    // Conical gold Kapton V-groove cryogenic sunshield cradling the base
    const sunShield = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 1.46, r * 1.12, 0.26, 20, 1, true),
      makeGoldFoilMat({ side: THREE.DoubleSide })
    );
    sunShield.position.y = 0.34;
    g.add(reliefDome, sunShield);

    // External structural collars + 4 truss struts + diagonal cross-braces
    for (const cy of [0.28, 0.24 + height * 0.5, 0.24 + height]) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(r * 1.03, 0.022, 8, 24), metalMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = cy;
      g.add(collar);
    }
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, height + 0.22, 8), metalMat);
      leg.position.set(Math.cos(a) * r * 1.08, height / 2 + 0.2, Math.sin(a) * r * 1.08);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.04, 10), darkMat);
      pad.position.set(Math.cos(a) * r * 1.08, 0.02, Math.sin(a) * r * 1.08);
      g.add(leg, pad);
    }

    const liqMat = new THREE.MeshStandardMaterial({
      color: liquidHex,
      emissive: liquidHex,
      emissiveIntensity: 0.72,
      roughness: 0.2,
      transparent: true,
      opacity: 0.88,
    });
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, height * 0.94, 20), liqMat);
    liq.position.y = 0.26 + (height * 0.94) / 2;
    g.add(capBot, liq, wall, capTop);
    scene.add(g);
    return { g, liq, maxH: height * 0.94 };
  };

  const loxTank = makeTank(2.15, -0.42, 0.44, 1.55, 0x38bdf8);
  const lh2Tank = makeTank(3.05, 0.42, 0.38, 1.25, 0xf97316);

  const boilStream = buildParticleStream({ count: 30, color: 0xe0f2fe, size: 0.19, additive: true, opacity: 0.78 });
  scene.add(boilStream.points);

  let boilRate = 0.4;
  let plantRunning = true;

  h.onSeeThrough((flag) => {
    reactorShroudMat.opacity = flag ? 0.15 : 0.42;
    iceWall.material.opacity = flag ? 0.3 : 1;
    iceWall.material.depthWrite = !flag;
    terrain.mat.transparent = flag;
    terrain.mat.opacity = flag ? 0.35 : 1;
    terrain.mat.depthWrite = !flag;
  });

  h.onFrame((dt, elapsed) => {
    if (plantRunning) {
      auger.rotation.y += dt * 4.5;
    }
    for (let i = 0; i < vaporStream.count; i++) {
      const t = (elapsed * 0.85 + vaporStream.meta[i].phase) % 1;
      if (i % 2 === 0) {
        vaporStream.pos[i * 3] = -2.4 + t * 1.9;
        vaporStream.pos[i * 3 + 1] = 0.62 + Math.sin(t * Math.PI) * 0.22;
        vaporStream.pos[i * 3 + 2] = Math.sin(i * 3.1) * 0.12;
      } else {
        vaporStream.pos[i * 3] = 0.45 + t * 1.85;
        vaporStream.pos[i * 3 + 1] = 0.5;
        vaporStream.pos[i * 3 + 2] = (i % 4 === 1 ? -0.38 : 0.42) * t;
      }
    }
    vaporStream.geo.attributes.position.needsUpdate = true;

    boilStream.points.visible = boilRate > 0.02;
    for (let i = 0; i < boilStream.count; i++) {
      const t = (elapsed * (0.4 + boilRate) + boilStream.meta[i].phase) % 1;
      const isO2 = i % 3 === 0;
      const tx = isO2 ? 2.15 : 3.05;
      const tz = isO2 ? -0.42 : 0.42;
      const baseTop = isO2 ? 2.04 : 1.74;
      boilStream.pos[i * 3] = tx + Math.sin(elapsed * 3 + i) * 0.14 * t;
      boilStream.pos[i * 3 + 1] = baseTop + t * (0.5 + boilRate * 1.2);
      boilStream.pos[i * 3 + 2] = tz + Math.cos(elapsed * 2 + i) * 0.14 * t;
    }
    boilStream.geo.attributes.position.needsUpdate = true;
  });

  return {
    ...h.api,
    update({ powerKw, icePct, unknownIce, boiloffPct, fillFrac, excessO2, playing }) {
      plantRunning = !!playing || fillFrac > 0;
      const wingScale = 0.65 + (powerKw / 50) * 0.95;
      wing.panelGroup.scale.set(wingScale, 1, 0.85);
      wing.cellMat.emissiveIntensity = 0.14 + (powerKw / 50) * 0.34;

      const visIce = unknownIce ? 7 : Math.max(2, Math.min(14, Math.round((icePct / 10) * 14)));
      iceCrystals.forEach((cr, idx) => {
        cr.visible = idx < visIce;
      });
      iceMat.color.setHex(unknownIce ? 0xc084fc : 0x38bdf8);
      iceMat.emissive.setHex(unknownIce ? 0x7e22ce : 0x0284c7);

      const lf = Math.max(0.04, fillFrac);
      loxTank.liq.scale.y = lf;
      loxTank.liq.position.y = 0.26 + (loxTank.maxH * lf) / 2;

      const hf = Math.max(0.04, fillFrac * 0.88);
      lh2Tank.liq.scale.y = hf;
      lh2Tank.liq.position.y = 0.26 + (lh2Tank.maxH * hf) / 2;

      boilRate = Math.min(1, (boiloffPct / 20) + (excessO2 > 10 ? 0.25 : 0));
      boilStream.mat.opacity = Math.min(0.85, 0.18 + boilRate * 0.7);
    },
  };
}
