// Museum-grade Three.js 3D apparatus stage for Lab 1 (Solar Power & Panel Geometry).
import * as THREE from 'three';
import {
  makeScene3D,
  makeMetalMat,
  buildLanderModel,
  buildSolarWingAssembly,
  buildLunarTerrainPatch,
} from './kit3d.js';
import { getSunGlowTexture } from './textures3d.js';

export function createSolar3D(container) {
  const h = makeScene3D(container, {
    theta: 0.42,
    phi: 1.15,
    dist: 6.2,
    target: [0, 1.05, 0],
    bg: 0x060a14,
    fogDensity: 0.018,
  });
  const { scene, lights } = h;

  // Replace default key light with Sun-tracked directional shadow light
  const sunLight = lights.key;
  sunLight.shadow.camera.left = -5.5;
  sunLight.shadow.camera.right = 5.5;
  sunLight.shadow.camera.top = 5.5;
  sunLight.shadow.camera.bottom = -5.5;

  // Sculpted lunar landing pad terrain + scattered boulders
  const terrain = buildLunarTerrainPatch({ radius: 9.2, segs: 68, seed: 707, rocks: 32, flatCenterR: 1.35 });
  scene.add(terrain.group);

  // Subtle landing-pad azimuth compass ticks around the lander (0° = +Z)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
  const padRing = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.22, 64), ringMat);
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.y = 0.012;
  scene.add(padRing);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(i === 0 ? 0.06 : 0.035, 0.01, 0.22),
      new THREE.MeshBasicMaterial({ color: i === 0 ? 0xfbbf24 : 0x64748b, transparent: true, opacity: 0.65 })
    );
    tick.position.set(Math.sin(a) * 1.34, 0.015, Math.cos(a) * 1.34);
    tick.rotation.y = a;
    scene.add(tick);
  }

  // High-detail Artemis-class Lunar Lander
  const lander = buildLanderModel({ withDish: true });
  scene.add(lander.group);

  // Articulated structural lattice mast + power cable harness
  const metalMat = makeMetalMat(0xcbd5e1, 0.26, 0.85);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, 0.78, 12), metalMat);
  mast.position.y = 1.42;
  mast.castShadow = true;
  lander.group.add(mast);

  // Power umbilical cable coiled along the mast
  const cablePts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const a = t * Math.PI * 5;
    cablePts.push(new THREE.Vector3(Math.cos(a) * 0.068, 1.05 + t * 0.72, Math.sin(a) * 0.068));
  }
  const cable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 24, 0.011, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.4 })
  );
  lander.group.add(cable);

  // Gimbal pivot + detailed triple-junction solar wing
  const panelPivot = new THREE.Group();
  panelPivot.position.y = 1.82;
  lander.group.add(panelPivot);

  const wing = buildSolarWingAssembly({ width: 1.46, height: 0.94, showArrow: true });
  wing.root.position.y = -0.17;
  panelPivot.add(wing.root);

  // Sun-direction pointer arrow & 3D incidence arc theta between panel normal and Sun ray
  const sunArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1.82, 0), 0.78, 0xfbbf24, 0.16, 0.08);
  lander.group.add(sunArrow);

  const arcMat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  let arcMesh = null;

  // Sun disk + luminous corona sprite
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfffbeb })
  );
  const corona = new THREE.Sprite(new THREE.SpriteMaterial({
    map: getSunGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  corona.scale.set(2.8, 2.8, 1);
  sunMesh.add(corona);
  scene.add(sunMesh);

  // Volumetric sun-ray beam bundle hitting the solar wing
  const rayMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.65 });
  const rayOffsets = [
    [-0.36, -0.18],
    [0, 0],
    [0.36, 0.18],
  ];
  const rays = rayOffsets.map(([ox, oz]) => {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(ox, 1.82, oz)]);
    const line = new THREE.Line(g, rayMat);
    scene.add(line);
    return { line, ox, oz };
  });

  h.onSeeThrough((flag) => {
    lander.setXRay(flag);
    terrain.mat.transparent = flag;
    terrain.mat.opacity = flag ? 0.38 : 1.0;
    terrain.mat.depthWrite = !flag;
  });

  const normVec = new THREE.Vector3();
  const sunVec = new THREE.Vector3();
  const qRot = new THREE.Quaternion();
  const upVec = new THREE.Vector3(0, 1, 0);

  return {
    ...h.api,
    update({ sunEl, sunAzDeg, mode, areaM2, lit }) {
      const elRad = (Math.max(-10, sunEl) * Math.PI) / 180;
      const azRad = (sunAzDeg * Math.PI) / 180;
      const sunR = 12;
      const sxPos = sunR * Math.cos(elRad) * Math.sin(azRad);
      const syPos = Math.max(-0.4, sunR * Math.sin(elRad) + 1.0);
      const szPos = sunR * Math.cos(elRad) * Math.cos(azRad);

      sunLight.position.set(sxPos, syPos, szPos);
      sunLight.intensity = lit ? 2.45 : 0.22;
      lights.hemi.intensity = lit ? 0.95 : 0.42;

      sunMesh.position.set(sxPos * 0.64, syPos * 0.64, szPos * 0.64);
      sunMesh.visible = sunEl > -6;

      // Scale PV wing smoothly with areaM2
      const sc = 0.72 + areaM2 * 0.20;
      wing.panelGroup.scale.set(sc, 1, sc * 0.86);

      panelPivot.rotation.set(0, 0, 0);
      if (mode === 'fixed_vertical') {
        panelPivot.rotation.x = Math.PI / 2;
      } else if (mode === 'vertical_tracking') {
        panelPivot.rotation.order = 'YXZ';
        panelPivot.rotation.y = azRad;
        panelPivot.rotation.x = Math.PI / 2;
      } else if (mode === 'two_axis') {
        panelPivot.rotation.order = 'YXZ';
        panelPivot.rotation.y = azRad;
        panelPivot.rotation.x = Math.PI / 2 - Math.max(0, elRad);
      }

      // Compute exact 3D panel normal & sun incidence angle for excitation glow + 3D theta sector
      panelPivot.updateMatrixWorld(true);
      normVec.set(0, 1, 0).applyQuaternion(panelPivot.getWorldQuaternion(qRot)).normalize();
      sunVec.set(sunMesh.position.x, sunMesh.position.y - 1.82, sunMesh.position.z).normalize();

      const cosInc = lit ? Math.max(0, normVec.dot(sunVec)) : 0;
      wing.cellMat.emissiveIntensity = 0.08 + cosInc * 0.38;
      rayMat.opacity = lit ? 0.25 + cosInc * 0.55 : 0.1;

      sunArrow.visible = lit;
      if (lit) {
        sunArrow.setDirection(sunVec);
        const col = cosInc >= 0.7 ? 0x4ade80 : cosInc >= 0.2 ? 0xfbbf24 : 0xff453a;
        arcMat.color.setHex(col);
        wing.normalArrow?.setColor(cosInc >= 0.7 ? 0x38bdf8 : cosInc >= 0.2 ? 0xfbbf24 : 0xff6961);

        // Rebuild 3D angle wedge sector between normVec and sunVec
        const thetaAng = Math.acos(Math.max(-1, Math.min(1, normVec.dot(sunVec))));
        if (arcMesh) {
          lander.group.remove(arcMesh);
          arcMesh.geometry.dispose();
          arcMesh = null;
        }
        if (thetaAng > 0.04 && thetaAng < Math.PI - 0.04) {
          const pts = [new THREE.Vector3(0, 0, 0)];
          const steps = 16;
          for (let i = 0; i <= steps; i++) {
            const v = normVec.clone().lerp(sunVec, i / steps).normalize().multiplyScalar(0.58);
            pts.push(v);
          }
          const shapeGeo = new THREE.BufferGeometry();
          const verts = [];
          for (let i = 1; i < pts.length - 1; i++) {
            verts.push(
              pts[0].x, pts[0].y, pts[0].z,
              pts[i].x, pts[i].y, pts[i].z,
              pts[i + 1].x, pts[i + 1].y, pts[i + 1].z,
            );
          }
          shapeGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          arcMesh = new THREE.Mesh(shapeGeo, arcMat);
          arcMesh.position.set(0, 1.82, 0);
          lander.group.add(arcMesh);
        }
      } else if (arcMesh) {
        arcMesh.visible = false;
      }

      // Gently slew lander dish toward Earth azimuth
      if (lander.dishAssembly) {
        lander.dishAssembly.azGroup.rotation.y = -0.5 + Math.sin(azRad * 0.5) * 0.15;
      }

      rays.forEach(({ line, ox, oz }) => {
        line.visible = lit;
        if (!lit) return;
        const pos = line.geometry.attributes.position;
        pos.setXYZ(0, sunMesh.position.x + ox * 0.4, sunMesh.position.y + oz * 0.4, sunMesh.position.z);
        pos.setXYZ(1, ox * 0.65, 1.82, oz * 0.65);
        pos.needsUpdate = true;
      });
    },
  };
}
