import * as THREE from 'three';
import { NATURE_PALETTE } from '../core/styleTokens';
import {
  createCutPaperMaterial,
  nextObjectId,
  type CutPaperOptions,
  type SharedShadowUniforms,
} from '../render/CutPaperMaterial';
import {
  buildHedgerow,
  buildOrchardTree,
  buildReedClump,
  buildWillowTree,
  type DioramaMaterialFactory,
} from '../render/dioramas/dioramaHelpers';
import { buildGroundFloraField } from '../render/foliage/FoliageBuilder';
import { ALL_FLOWER_SPECIES, buildFlowerSpecies } from '../render/foliage/FlowerBuilder';
import { buildDryStoneWall, buildPlanarBoulder } from '../render/foliage/RockBuilder';
import { runChunked } from './AsyncScheduler';
import type { QualityConfig } from './QualityTier';
import { buildVistaBirds, type VistaBirdsHandle } from './vista/VistaBirds';
import { buildVistaButterflies, type VistaButterfliesHandle } from './vista/VistaButterflies';
import { buildVistaPetals, type VistaPetalsHandle } from './vista/VistaPetals';
import { buildVistaSmoke, type VistaSmokeHandle } from './vista/VistaSmoke';
import { buildVistaWater, type VistaWaterHandle } from './vista/VistaWater';

export type VistaCloseupKind = 'water' | 'butterflies' | 'smoke' | 'petals';

/**
 * Reusable MenuVista camera & lighting preset.
 * Swapping in the full Phase 4 countryside village later requires changing only this preset!
 */
export const MENU_VISTA_PRESET = {
  id: 'menu_vista',
  pos: [-0.35, 2.05, 5.25] as [number, number, number],
  target: [0.15, 1.55, -5.8] as [number, number, number],
  fov: 68,
  dutchDeg: 0.6,
  sunElevationDeg: 29,
  sunAzimuthDeg: 304,
  cloudThreshold: 0.565,
  skyBase: NATURE_PALETTE.skyBase,
  skyCloud: NATURE_PALETTE.skyCloud,
  inkCloud: NATURE_PALETTE.inkCloud,
  shadowFocus: [0.0, 1.1, -3.4] as [number, number, number],
} as const;

export const MENU_VISTA_CLOSEUPS: Record<
  VistaCloseupKind,
  { pos: [number, number, number]; target: [number, number, number]; fov: number; timeSec: number }
> = {
  water: {
    pos: [1.05, 1.38, 3.05],
    target: [0.92, -0.05, -0.85],
    fov: 52,
    timeSec: 1.4,
  },
  butterflies: {
    pos: [-1.15, 1.05, 2.55],
    target: [-1.38, 0.72, 1.10],
    fov: 48,
    timeSec: 1.2,
  },
  smoke: {
    pos: [-1.35, 4.95, 1.25],
    target: [-1.85, 5.45, -5.15],
    fov: 44,
    timeSec: 2.1,
  },
  petals: {
    pos: [0.0, 1.96, 4.15],
    target: [0.0, 1.92, 2.55],
    fov: 46,
    timeSec: 1.2,
  },
};

export interface MenuVistaHandle {
  scene: THREE.Scene;
  update(timeSec: number, reducedMotion?: boolean): void;
  setShowcaseMode(kind: VistaCloseupKind | null): void;
  dispose(): void;
}

/**
 * Builds a sculptural forked bare-branch tree (replaces the stray vertical pole between orchard trees!).
 */
function buildSculpturalBareTree(mat: DioramaMaterialFactory): THREE.Group {
  const g = new THREE.Group();
  const bark = mat({
    lit: '#6e726d',
    shadow: '#4e5450',
    highlight: '#828680',
    importance: 0.40,
    objectId: nextObjectId(),
    detailStyle: 10,
    objTerminatorWarp: 0.14,
  });

  const makeLimb = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    rBot: number,
    rTop: number,
  ): THREE.Mesh => {
    const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
    const tube = new THREE.TubeGeometry(curve, 10, rBot, 7, false);
    // Taper vertices cleanly from rBot -> rTop
    const pos = tube.attributes.position as THREE.BufferAttribute;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / 8);
      const t = Math.min(1, ring / 10);
      const center = curve.getPointAt(t);
      tmp.fromBufferAttribute(pos, i).sub(center);
      const sc = (rBot + (rTop - rBot) * t) / rBot;
      tmp.multiplyScalar(sc).add(center);
      pos.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    tube.computeVertexNormals();
    return new THREE.Mesh(tube, bark);
  };

  // Gentle sweeping trunk
  g.add(
    makeLimb(
      new THREE.Vector3(0, -0.05, 0),
      new THREE.Vector3(0.28, 1.5, 0.08),
      new THREE.Vector3(0.10, 3.05, 0.0),
      0.16,
      0.085,
    ),
  );
  // Left primary & secondary fork
  g.add(
    makeLimb(
      new THREE.Vector3(0.12, 2.75, 0.02),
      new THREE.Vector3(-0.55, 3.55, 0.18),
      new THREE.Vector3(-1.28, 4.35, 0.05),
      0.09,
      0.024,
    ),
  );
  g.add(
    makeLimb(
      new THREE.Vector3(-0.52, 3.50, 0.16),
      new THREE.Vector3(-0.42, 4.15, -0.22),
      new THREE.Vector3(-0.72, 4.78, -0.35),
      0.048,
      0.015,
    ),
  );
  // Right primary & secondary fork
  g.add(
    makeLimb(
      new THREE.Vector3(0.12, 2.85, 0.0),
      new THREE.Vector3(0.82, 3.55, -0.15),
      new THREE.Vector3(1.42, 4.22, -0.08),
      0.082,
      0.022,
    ),
  );
  g.add(
    makeLimb(
      new THREE.Vector3(0.75, 3.48, -0.12),
      new THREE.Vector3(0.95, 4.05, 0.28),
      new THREE.Vector3(1.22, 4.55, 0.36),
      0.042,
      0.014,
    ),
  );
  // Lower expressive side twig
  g.add(
    makeLimb(
      new THREE.Vector3(0.22, 1.78, 0.06),
      new THREE.Vector3(0.68, 2.15, 0.18),
      new THREE.Vector3(1.05, 2.52, 0.04),
      0.046,
      0.015,
    ),
  );
  return g;
}

/**
 * Adds a rustic curved timber footbridge with twin stringer beams, 8 weathered planks,
 * 4 corner posts, side rails & mossy bank abutments.
 */
function buildUpgradedFootbridge(mat: DioramaMaterialFactory): THREE.Group {
  const bridge = new THREE.Group();
  const plankMat = mat({
    lit: '#a9977a',
    shadow: '#6e604b',
    importance: 0.76,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 2.2,
  });
  const railMat = mat({
    lit: '#83735e',
    shadow: '#54493b',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 10,
  });

  // 8 varied weathered planks forming a gentle arch across the channel
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const archY = 0.14 + Math.sin(u * Math.PI) * 0.18;
    const wVar = 2.38 + (i % 2 === 0 ? 0.06 : -0.05);
    const pl = new THREE.Mesh(new THREE.BoxGeometry(wVar, 0.075, 0.21), plankMat);
    pl.position.set(0, archY, -0.84 + u * 1.68);
    pl.rotation.y = (i % 3 - 1) * 0.018;
    pl.rotation.x = Math.cos(u * Math.PI) * -0.18;
    bridge.add(pl);
  }

  // Twin curved timber stringer beams supporting the planks underneath
  for (const sx of [-0.88, 0.88]) {
    const sCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.05, -0.92),
      new THREE.Vector3(sx, 0.24, 0),
      new THREE.Vector3(sx, 0.05, 0.92),
    ]);
    const stringer = new THREE.Mesh(new THREE.TubeGeometry(sCurve, 12, 0.065, 6, false), railMat);
    bridge.add(stringer);
  }

  // 4 rustic corner posts + gentle side rope/timber rails
  for (const sx of [-1.06, 1.06]) {
    for (const sz of [-0.82, 0.82]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.060, 0.86, 6), railMat);
      post.position.set(sx, 0.42, sz);
      post.rotation.z = sx > 0 ? -0.03 : 0.03;
      bridge.add(post);
    }
    const rCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.78, -0.82),
      new THREE.Vector3(sx, 0.92, 0),
      new THREE.Vector3(sx, 0.78, 0.82),
    ]);
    const topRail = new THREE.Mesh(new THREE.TubeGeometry(rCurve, 10, 0.030, 6, false), railMat);
    bridge.add(topRail);
  }

  return bridge;
}

/**
 * Adds brown cylindrical cattails rising from a reed clump so stream banks look lush & varied.
 */
function buildCattailClump(mat: DioramaMaterialFactory, seed: number): THREE.Group {
  const g = buildReedClump(mat, { count: 7, height: 1.12, seed });
  const stemMat = mat({
    lit: '#478254',
    shadow: '#2e5838',
    importance: 0.45,
    objectId: nextObjectId(),
    semanticClass: 'foliage',
  });
  const headMat = mat({
    lit: '#6e4e37',
    shadow: '#4a3323',
    importance: 0.56,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  for (let i = 0; i < 3; i++) {
    const a = (i * 2.1 + seed) % (Math.PI * 2);
    const ox = Math.cos(a) * 0.14;
    const oz = Math.sin(a) * 0.12;
    const h = 1.05 + (i % 2) * 0.24;
    const stalk = new THREE.Group();
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, h, 5), stemMat);
    s.position.y = h * 0.5;
    const head = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.22, 4, 6), headMat);
    head.position.y = h - 0.16;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.14, 4), stemMat);
    tip.position.y = h + 0.06;
    stalk.add(s, head, tip);
    stalk.position.set(ox, 0, oz);
    stalk.rotation.z = (i - 1) * 0.10;
    stalk.rotation.x = Math.sin(seed + i) * 0.07;
    g.add(stalk);
  }
  return g;
}

function createMenuVistaBuilder(
  shared: SharedShadowUniforms,
  isMobile: boolean,
  qCfg?: QualityConfig,
) {
  const grassMul = qCfg?.grassMul ?? 1.0;
  const farFlowerCount = qCfg?.farFlowerCount ?? 20;
  const butterflyCount = qCfg?.butterflyCount ?? (isMobile ? 3 : 5);
  const petalCount = qCfg?.petalCount ?? (isMobile ? 22 : 36);
  const scene = new THREE.Scene();
  const R = 20;
  const centerY = -R;
  const planetCenter = new THREE.Vector3(0, centerY, 0);
  const worldUp = new THREE.Vector3(0, 1, 0);

  const mat = ((opts: CutPaperOptions): THREE.ShaderMaterial =>
    createCutPaperMaterial(opts, shared)) as DioramaMaterialFactory;
  mat.shared = shared;

  const surfaceNormalAt = (x: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, R, z).normalize();

  const placeIn = (
    parent: THREE.Object3D,
    obj: THREE.Object3D,
    x: number,
    z: number,
    yOffset = 0,
    yawRad = 0,
  ): THREE.Vector3 => {
    const n = surfaceNormalAt(x, z);
    const p = n.clone().multiplyScalar(R + yOffset).add(planetCenter);
    obj.position.copy(p);
    obj.quaternion.multiplyQuaternions(
      new THREE.Quaternion().setFromUnitVectors(worldUp, n),
      new THREE.Quaternion().setFromAxisAngle(worldUp, yawRad),
    );
    parent.add(obj);
    return p;
  };

  const streamPts: Array<[number, number]> = [
    [2.65, 3.8],
    [1.45, 1.2],
    [0.55, -1.4],
    [0.95, -4.4],
    [0.25, -7.8],
  ];

  // Obstacle coords (uX, uY along stream ribbon, radius) for foam & concentric ripple rings!
  const streamObstacles: Array<[number, number, number]> = [
    [0.22, 0.24, 0.09],
    [0.78, 0.30, 0.085],
    [0.18, 0.42, 0.095],
    [0.82, 0.56, 0.09],
    [0.34, 0.16, 0.07],
    [0.68, 0.42, 0.075],
  ];

  const swayTrees: Array<{ obj: THREE.Object3D; baseQuat: THREE.Quaternion; phase: number; amp: number; freq: number }> = [];
  const swayFlowers: Array<{ obj: THREE.Object3D; baseQuat: THREE.Quaternion; phase: number }> = [];
  const flowerAnchors: THREE.Vector3[] = [];
  let windmillSails: THREE.Group | null = null;
  let waterHandle: VistaWaterHandle | null = null;
  let smokeHandle: VistaSmokeHandle | null = null;
  let butterfliesHandle: VistaButterfliesHandle | null = null;
  let petalsHandle: VistaPetalsHandle | null = null;
  let birdsHandle: VistaBirdsHandle | null = null;
  let cottageChimneyTop = new THREE.Vector3(-2.5, 4.4, -5.4);

  const addSwayTree = (obj: THREE.Object3D, x: number, z: number, yOff: number, yaw: number, phase: number, amp = 0.016, freq = 0.95) => {
    placeIn(scene, obj, x, z, yOff, yaw);
    swayTrees.push({ obj, baseQuat: obj.quaternion.clone(), phase, amp, freq });
  };

  // Pre-build reusable building materials once
  const plasterMat = mat({ lit: '#eae7d8', shadow: '#b8b6a6', importance: 0.84, objectId: nextObjectId(), semanticClass: 'building', detailStyle: 1, detailScale: 1.0, objTerminatorWarp: 0.08 });
  const plinthMat = mat({ lit: '#969381', shadow: '#707168', highlight: '#d0cfb6', importance: 0.72, objectId: nextObjectId(), semanticClass: 'masonry', detailStyle: 17, accentColor: NATURE_PALETTE.mossLit, accentShadow: NATURE_PALETTE.mossDark });
  const roofMat = mat({ lit: '#bd7155', shadow: '#85493a', highlight: '#d4886c', importance: 0.84, objectId: nextObjectId(), semanticClass: 'building', detailStyle: 18 });
  const woodMat = mat({ lit: '#7a6c5a', shadow: '#4f463c', importance: 0.76, objectId: nextObjectId(), semanticClass: 'building' });
  const glassMat = mat({ lit: '#1c2529', shadow: '#1c2529', importance: 0.62, objectId: nextObjectId(), semanticClass: 'building', receiveShadow: false });
  const frameMat = mat({ lit: '#eceae0', shadow: '#c4c2b5', importance: 0.68, objectId: nextObjectId(), semanticClass: 'building' });
  const shutterMat = mat({ lit: '#5b8a78', shadow: '#3b5c50', importance: 0.74, objectId: nextObjectId(), semanticClass: 'building' });

  const tasks: Array<() => void> = [
    // 1. Curved meadow hill ground
    () => {
      const ground = new THREE.Mesh(
        new THREE.SphereGeometry(R, 42, 30),
        mat({
          lit: NATURE_PALETTE.grassLight,
          shadow: NATURE_PALETTE.grassShadow,
          importance: 0.24,
          objectId: nextObjectId(),
          semanticClass: 'ground',
          detailStyle: 6,
          objTerminatorWarp: 0.14,
        }),
      );
      ground.position.set(0, centerY, 0);
      scene.add(ground);
    },
    // 2. Layered flowing cut-paper water + submerged stones + floating petals
    () => {
      waterHandle = buildVistaWater(shared, streamPts, R, planetCenter, streamObstacles);
      scene.add(waterHandle.group);
    },
    // 3. Upgraded rustic arched wooden footbridge
    () => {
      placeIn(scene, buildUpgradedFootbridge(mat), 0.72, -1.85, 0, -0.22);
    },
    // 4. Whitewashed Countryside Cottage (symmetric hipped roof!)
    () => {
      const cottage = new THREE.Group();
      const cBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.35, 2.5), plasterMat);
      cBody.position.y = 1.42;
      const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.50, 2.62), plinthMat);
      cPlinth.position.y = 0.25;
      const cRoofWrap = new THREE.Group();
      cRoofWrap.position.y = 3.34;
      cRoofWrap.scale.set(1.16, 0.96, 0.90);
      const cRoof = new THREE.Mesh(new THREE.ConeGeometry(2.58, 1.58, 4), roofMat);
      cRoof.rotation.y = Math.PI * 0.25;
      cRoofWrap.add(cRoof);
      const cDoor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.45, 0.12), woodMat);
      cDoor.position.set(-0.68, 0.85, 1.26);
      const winF = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.09), frameMat);
      winF.position.set(0.74, 1.48, 1.24);
      const winG = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.11), glassMat);
      winG.position.set(0.74, 1.48, 1.26);
      const shL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.07), shutterMat);
      shL.position.set(0.18, 1.48, 1.27);
      const shR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.78, 0.07), shutterMat);
      shR.position.set(1.30, 1.48, 1.27);
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 1.15, 0.50), plasterMat);
      chim.position.set(0.98, 3.85, -0.32);
      const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), roofMat);
      chimCap.position.set(0.98, 4.46, -0.32);
      cottage.add(cBody, cPlinth, cRoofWrap, cDoor, winF, winG, shL, shR, chim, chimCap);
      const cottagePos = placeIn(scene, cottage, -3.55, -5.35, -0.06, 0.28);
      cottageChimneyTop = new THREE.Vector3(cottagePos.x + 0.86, cottagePos.y + 4.62, cottagePos.z - 0.14);
    },
    // 5. Scalloped flat cut-paper Chimney Smoke plume (noise-eroding, no alpha blending!)
    () => {
      smokeHandle = buildVistaSmoke(cottageChimneyTop);
      scene.add(smokeHandle.group);
    },
    // 6. Countryside Windmill with smooth steadily rotating sails
    () => {
      const windmill = new THREE.Group();
      const wmPlinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, 0.85, 10), plinthMat);
      wmPlinth.position.y = 0.42;
      const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.96, 3.05, 10), plasterMat);
      wmTower.position.y = 2.35;
      const wmCap = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.92, 10), roofMat);
      wmCap.position.y = 4.26;
      const wmHub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.38, 8), woodMat);
      wmHub.rotation.x = Math.PI * 0.5;
      wmHub.position.set(0, 3.55, 0.78);
      const sailClothMat = mat({
        lit: '#f2efe2',
        shadow: '#cfd2c3',
        importance: 0.74,
        objectId: nextObjectId(),
        semanticClass: 'prop',
      });
      windmillSails = new THREE.Group();
      windmillSails.position.set(0, 3.55, 0.94);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2 + 0.25;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.10, 2.55, 0.06), woodMat);
        spar.position.y = 1.25;
        const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.85, 0.03), sailClothMat);
        cloth.position.set(0.26, 1.48, 0.02);
        arm.add(spar, cloth);
        windmillSails.add(arm);
      }
      windmill.add(wmPlinth, wmTower, wmCap, wmHub, windmillSails);
      placeIn(scene, windmill, 3.45, -6.15, -0.1, -0.32);
    },
    // 7. Dry-Stone Wall, Flanking Olive Boulders & Sculptural Bare Tree (fixes D.7 stray pole!)
    () => {
      placeIn(scene, buildDryStoneWall(mat, { length: 4.1, height: 0.90, depth: 0.48, curveRad: 0.24, seed: 5001 }), -3.45, -2.05, -0.05, 0.36);
      placeIn(scene, buildPlanarBoulder(mat, { rx: 0.64, ry: 0.40, rz: 0.54, tone: 'olive', seed: 5011, variant: 'cliff' }), 2.75, -0.65, -0.05, -0.42);
      placeIn(scene, buildPlanarBoulder(mat, { rx: 0.46, ry: 0.30, rz: 0.40, tone: 'olive', seed: 5012, variant: 'boulder' }), -1.38, 0.15, -0.04, 0.62);
      // Small mossy river-edge stones sitting right beside the water foam
      placeIn(scene, buildPlanarBoulder(mat, { rx: 0.30, ry: 0.15, rz: 0.24, tone: 'olive', seed: 5021, variant: 'boulder' }), 0.72, 1.35, -0.05, 0.22);
      placeIn(scene, buildPlanarBoulder(mat, { rx: 0.26, ry: 0.13, rz: 0.22, tone: 'olive', seed: 5022, variant: 'boulder' }), 1.88, -0.55, -0.05, 1.15);
    },
    // 8. Orchard trees, leaning willow & sculptural forked bare tree
    () => {
      addSwayTree(buildOrchardTree(mat, { fruit: 'apple', scale: 0.96, seed: 5101 }), -5.85, -4.4, -0.12, 0.3, 0.2, 0.017, 0.85);
      addSwayTree(buildOrchardTree(mat, { fruit: 'pear', scale: 0.92, seed: 5102 }), -0.95, -7.15, -0.12, 1.1, 1.7, 0.015, 0.92);
      addSwayTree(buildWillowTree(mat, { lean: 0.95, scale: 0.94, seed: 5103 }), 6.10, -4.25, -0.10, -0.35, 2.4, 0.020, 0.78);
      // Replaces the stray dark vertical stick with a sculptural forked bare-branch tree!
      addSwayTree(buildSculpturalBareTree(mat), 0.72, -8.55, -0.14, 0.38, 1.1, 0.008, 0.7);
      placeIn(scene, buildHedgerow(mat, { length: 5.6, height: 1.45, depth: 1.05, seed: 5108 }), -5.4, -1.8, -0.08, 0.62);
    },
    // 9. Swaying stream-bank reeds & cattails
    () => {
      addSwayTree(buildCattailClump(mat, 5201), 1.48, 0.45, 0, 0.3, 0.4, 0.036, 1.25);
      addSwayTree(buildCattailClump(mat, 5202), -0.15, -0.45, 0, 1.4, 1.8, 0.034, 1.15);
      addSwayTree(buildCattailClump(mat, 5203), 1.65, -2.55, 0, 2.2, 2.9, 0.038, 1.32);
    },
    // 10. Foreground placeholder wildflowers (UNTOUCHED FlowerBuilder models!) + far dots
    () => {
      const flSpots: Array<[number, number, number]> = [
        [-2.25, 1.65, 1.04], [-1.62, 1.92, 0.96], [-1.15, 1.32, 0.98], [-2.55, 0.55, 1.0],
        [-1.75, 0.15, 0.96], [2.45, 1.25, 1.02], [2.95, 0.78, 0.96], [3.35, 1.38, 0.94],
        [-0.92, -0.85, 0.94], [1.95, -0.25, 0.98], [2.85, -1.65, 0.98],
        [-3.15, -0.65, 0.96], [-0.55, -1.85, 0.92], [2.15, 0.55, 0.92],
      ];
      flSpots.forEach(([x, z, sc], i) => {
        const sp = ALL_FLOWER_SPECIES[i % ALL_FLOWER_SPECIES.length];
        const fl = buildFlowerSpecies(mat, sp, sc, 5300 + i * 7, true, 'close');
        const p = placeIn(scene, fl, x, z, 0, i * 0.65);
        swayFlowers.push({ obj: fl, baseQuat: fl.quaternion.clone(), phase: i * 0.9 });
        flowerAnchors.push(new THREE.Vector3(p.x, p.y + 0.42 * sc, p.z));
      });
      for (let i = 0; i < farFlowerCount; i++) {
        const sp = ALL_FLOWER_SPECIES[(i * 3) % ALL_FLOWER_SPECIES.length];
        const x = -4.2 + (i % 10) * 0.92 + Math.sin(i * 1.9) * 0.2;
        const z = -4.4 - Math.floor(i / 10) * 1.5;
        placeIn(scene, buildFlowerSpecies(mat, sp, 1.02, 5400 + i * 3, false, 'far'), x, z, 0, i * 0.4);
      }
    },
    // 11. Calm ground flora field w/ richer wall & bank moss/grass seam clusters
    () => {
      scene.add(
        buildGroundFloraField(
          {
            planetRadius: R,
            planetCenterY: centerY,
            objectId: nextObjectId(),
            seed: 5501,
            pathKeepClear: streamPts,
            pathHalfWidth: 0.98,
            seamAnchors: [
              { x: -3.2, z: -1.8, radius: 1.5, count: 9, tallChance: 0.24, pebbleChance: 0.25 },
              { x: -1.4, z: 0.1, radius: 0.9, count: 7, tallChance: 0.22, pebbleChance: 0.22 },
              { x: 2.5, z: -0.6, radius: 1.0, count: 8, tallChance: 0.22, pebbleChance: 0.24 },
              { x: -1.2, z: 1.6, radius: 1.2, count: 7, tallChance: 0.16, pebbleChance: 0.18 },
              { x: 0.1, z: -0.5, radius: 0.7, count: 6, tallChance: 0.28, pebbleChance: 0.16 },
              { x: 1.5, z: 0.45, radius: 0.7, count: 6, tallChance: 0.28, pebbleChance: 0.16 },
            ],
            calmZones: [[0.5, 0.2, 0.85]],
            fieldArea: {
              xMin: -4.2,
              xMax: 4.2,
              zMin: -3.2,
              zMax: 3.0,
              attempts: Math.max(18, Math.round((isMobile ? 65 : 105) * grassMul)),
            },
          },
          shared,
        ),
      );
    },
    // 12. Articulated 4-species Butterflies, Swept Sky Birds & Curved Falling Petals
    () => {
      butterfliesHandle = buildVistaButterflies(flowerAnchors, R, planetCenter, isMobile, butterflyCount);
      scene.add(butterfliesHandle.group);
      birdsHandle = buildVistaBirds();
      scene.add(birdsHandle.group);
      petalsHandle = buildVistaPetals(isMobile, petalCount);
      scene.add(petalsHandle.mesh);
    },
  ];

  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();

  const handle: MenuVistaHandle = {
    scene,
    setShowcaseMode(kind: VistaCloseupKind | null) {
      butterfliesHandle?.setShowcasePose(kind === 'butterflies');
      petalsHandle?.setShowcasePose(kind === 'petals');
    },
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;

      // Full-rate smooth continuous motion (NO stepped 10 fps wind anywhere!)
      if (windmillSails) windmillSails.rotation.z = -t * 0.36;
      waterHandle?.update(t, reducedMotion);
      smokeHandle?.update(t, reducedMotion);
      butterfliesHandle?.update(t, reducedMotion);
      birdsHandle?.update(t, reducedMotion);
      petalsHandle?.update(t, reducedMotion);

      // Continuous layered sum-of-sines breeze sway on trees, reeds & cattails
      for (let i = 0; i < swayTrees.length; i++) {
        const st = swayTrees[i];
        const w =
          Math.sin(t * st.freq + st.phase) * 0.72 +
          Math.sin(t * st.freq * 1.93 + st.phase * 0.7) * 0.28;
        tmpEuler.set(w * st.amp * 0.25, 0, w * st.amp);
        tmpQuat.setFromEuler(tmpEuler);
        st.obj.quaternion.multiplyQuaternions(st.baseQuat, tmpQuat);
      }

      // Continuous smooth nodding motion on foreground wildflowers
      for (let i = 0; i < swayFlowers.length; i++) {
        const sf = swayFlowers[i];
        const wx = Math.cos(t * 1.65 + sf.phase) * 0.028 + Math.sin(t * 2.9 + sf.phase) * 0.010;
        const wz = Math.sin(t * 1.38 + sf.phase) * 0.044 + Math.cos(t * 2.4 + sf.phase) * 0.014;
        tmpEuler.set(wx, 0, wz);
        tmpQuat.setFromEuler(tmpEuler);
        sf.obj.quaternion.multiplyQuaternions(sf.baseQuat, tmpQuat);
      }
    },
    dispose() {
      smokeHandle?.dispose();
      butterfliesHandle?.dispose();
      petalsHandle?.dispose();
      birdsHandle?.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };

  return { tasks, handle };
}

/** Synchronous builder used by deterministic `/golden` & `/compare` snapshots. */
export function buildMenuVistaScene(
  shared: SharedShadowUniforms,
  isMobile = false,
  qCfg?: QualityConfig,
): MenuVistaHandle {
  const { tasks, handle } = createMenuVistaBuilder(shared, isMobile, qCfg);
  for (let i = 0; i < tasks.length; i++) tasks[i]();
  return handle;
}

/**
 * Chunked async builder yielding every `<= 3.5 ms` so the loading animation never stutters.
 */
export async function buildMenuVistaSceneChunked(
  shared: SharedShadowUniforms,
  isMobile: boolean,
  onProgress?: (fraction: number) => void,
  qCfg?: QualityConfig,
): Promise<MenuVistaHandle> {
  const { tasks, handle } = createMenuVistaBuilder(shared, isMobile, qCfg);
  await runChunked(tasks, 3.5, onProgress);
  return handle;
}
