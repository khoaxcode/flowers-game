import * as THREE from 'three';
import { NATURE_PALETTE } from '../../core/styleTokens';
import { buildHeroGardener } from '../../entities/HeroGardener';
import { nextObjectId } from '../CutPaperMaterial';
import { buildGroundFloraField } from '../foliage/FoliageBuilder';
import {
  ALL_FLOWER_SPECIES,
  buildFlowerBouquet,
  buildFlowerSpecies,
  buildGardenBed,
  buildPottedPlant,
} from '../foliage/FlowerBuilder';
import {
  buildCreamPebbleCluster,
  buildDryStoneWall,
  buildPlanarBoulder,
  buildRockCluster,
} from '../foliage/RockBuilder';
import { type SharedShadowUniforms } from '../CutPaperMaterial';
import {
  buildForestTree,
  buildHedgerow,
  buildOrchardTree,
  buildReedClump,
  buildWillowTree,
  type DioramaMaterialFactory,
} from './dioramaHelpers';

export type CameraPresetId =
  | 'meadow'
  | 'stone_wall'
  | 'orchard'
  | 'stream_bank'
  | 'dirt_path'
  | 'cottage_garden'
  | 'pond_edge'
  | 'flower_lab'
  | 'forest'
  | 'sky';

export interface CameraPresetSpec {
  id: CameraPresetId;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  dutchDeg: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  cloudThreshold: number;
  skyBase: string;
  skyCloud: string;
  inkCloud: string;
  shadowFocus: [number, number, number];
}

export const COUNTRYSIDE_PRESETS: Record<CameraPresetId, CameraPresetSpec> = {
  meadow: {
    id: 'meadow',
    label: 'WILDFLOWER MEADOW',
    pos: [-0.25, 1.48, 3.65],
    target: [0.15, 0.95, -4.5],
    fov: 74,
    dutchDeg: 0.8,
    sunElevationDeg: 28,
    sunAzimuthDeg: 298,
    cloudThreshold: 0.585,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 0.6, -2.0],
  },
  stone_wall: {
    id: 'stone_wall',
    label: 'DRY-STONE WALL',
    pos: [-0.55, 1.45, 3.55],
    target: [0.25, 1.12, -3.2],
    fov: 72,
    dutchDeg: 1.0,
    sunElevationDeg: 32,
    sunAzimuthDeg: 312,
    cloudThreshold: 0.59,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.2, 0.8, -1.8],
  },
  orchard: {
    id: 'orchard',
    label: 'HEDGEROW & ORCHARD',
    pos: [0.20, 1.52, 3.85],
    target: [-0.15, 1.55, -4.5],
    fov: 76,
    dutchDeg: 0.8,
    sunElevationDeg: 26,
    sunAzimuthDeg: 286,
    cloudThreshold: 0.58,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 1.1, -2.6],
  },
  stream_bank: {
    id: 'stream_bank',
    label: 'STREAM BANK & REEDS',
    pos: [-0.40, 1.62, 3.55],
    target: [0.35, 0.72, -3.2],
    fov: 74,
    dutchDeg: 1.2,
    sunElevationDeg: 34,
    sunAzimuthDeg: 320,
    cloudThreshold: 0.59,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.2, 0.6, -1.8],
  },
  dirt_path: {
    id: 'dirt_path',
    label: 'DIRT PATH & FIELD',
    pos: [-0.32, 1.44, 3.45],
    target: [0.18, 1.12, -5.0],
    fov: 76,
    dutchDeg: 1.0,
    sunElevationDeg: 24,
    sunAzimuthDeg: 294,
    cloudThreshold: 0.585,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 0.7, -2.4],
  },
  cottage_garden: {
    id: 'cottage_garden',
    label: 'COTTAGE GARDEN',
    pos: [-0.48, 1.48, 3.55],
    target: [0.22, 1.22, -3.2],
    fov: 74,
    dutchDeg: 0.8,
    sunElevationDeg: 30,
    sunAzimuthDeg: 308,
    cloudThreshold: 0.58,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.1, 1.0, -2.0],
  },
  pond_edge: {
    id: 'pond_edge',
    label: 'VILLAGE POND EDGE',
    pos: [0.18, 1.68, 3.65],
    target: [-0.25, 0.82, -3.6],
    fov: 74,
    dutchDeg: 0.6,
    sunElevationDeg: 30,
    sunAzimuthDeg: 302,
    cloudThreshold: 0.59,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 0.7, -2.2],
  },
  flower_lab: {
    id: 'flower_lab',
    label: 'FLOWER LAB (14 spp.)',
    pos: [0.0, 1.50, 3.95],
    target: [0.0, 0.90, -3.8],
    fov: 72,
    dutchDeg: 0.6,
    sunElevationDeg: 32,
    sunAzimuthDeg: 312,
    cloudThreshold: 0.59,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 0.8, -1.8],
  },
  forest: {
    id: 'forest',
    label: 'WOODLAND LANE',
    pos: [-0.28, 1.48, 3.65],
    target: [0.12, 1.45, -5.2],
    fov: 76,
    dutchDeg: 1.0,
    sunElevationDeg: 28,
    sunAzimuthDeg: 298,
    cloudThreshold: 0.585,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 1.2, -2.5],
  },
  sky: {
    id: 'sky',
    label: 'SKY & HORIZON',
    pos: [0.0, 1.35, 3.2],
    target: [0.0, 2.55, -6.5],
    fov: 76,
    dutchDeg: 1.4,
    sunElevationDeg: 26,
    sunAzimuthDeg: 304,
    cloudThreshold: 0.545,
    skyBase: NATURE_PALETTE.skyBase,
    skyCloud: NATURE_PALETTE.skyCloud,
    inkCloud: NATURE_PALETTE.inkCloud,
    shadowFocus: [0.0, 0.6, -2.5],
  },
};

export interface CountrysideContext {
  mat: DioramaMaterialFactory;
  shared: SharedShadowUniforms;
  planetRadius: number;
  planetCenterY: number;
  surfaceNormalAt: (x: number, z: number) => THREE.Vector3;
  placeIn: (
    parent: THREE.Group,
    obj: THREE.Object3D,
    x: number,
    z: number,
    yOffset?: number,
    yawRad?: number,
  ) => THREE.Vector3;
}

/**
 * Builds all 8 ORIGINAL Countryside Village scenes (zero copied reference layouts,
 * zero stump/stairs/lighthouse/city/fox). Reference frames are used strictly for
 * class-masked style metrics.
 */
export function buildCountrysideScenes(
  ctx: CountrysideContext,
): Record<CameraPresetId, THREE.Group> {
  const { mat, shared, planetRadius, planetCenterY, surfaceNormalAt, placeIn } = ctx;
  const planetCenter = new THREE.Vector3(0, planetCenterY, 0);

  // Calm flat light-green meadow (#53a567) with crisp #377544 cast shadows
  const makeMeadowGround = (): THREE.Mesh => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(planetRadius, 56, 40, 0, Math.PI * 2, 0, Math.PI * 0.45),
      mat({
        lit: NATURE_PALETTE.grassLight,
        shadow: NATURE_PALETTE.grassShadow,
        importance: 0.24,
        objectId: nextObjectId(),
        semanticClass: 'ground',
        detailStyle: 6,
        accentColor: NATURE_PALETTE.grassLight,
        accentShadow: NATURE_PALETTE.grassShadow,
        objTerminatorWarp: 0.14,
      }),
    );
    mesh.position.set(0, planetCenterY, 0);
    return mesh;
  };

  // Winding flat dirt track ribbon hugging the curved planet
  const buildDirtRibbon = (points: Array<[number, number]>, width: number): THREE.Mesh => {
    const vecs = points.map(([x, z]) => {
      const n = surfaceNormalAt(x, z);
      return n.multiplyScalar(planetRadius + 0.025).add(planetCenter);
    });
    const curve = new THREE.CatmullRomCurve3(vecs);
    const segs = 36;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const up = p.clone().sub(planetCenter).normalize();
      const side = new THREE.Vector3().crossVectors(tang, up).normalize();
      const halfW = width * 0.5 * (1.0 + Math.sin(t * 8.0) * 0.08);
      const pL = p.clone().addScaledVector(side, -halfW);
      const pR = p.clone().addScaledVector(side, halfW);
      positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
      normals.push(up.x, up.y, up.z, up.x, up.y, up.z);
      uvs.push(0, t, 1, t);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return new THREE.Mesh(
      geo,
      mat({
        lit: NATURE_PALETTE.sandPathLit,
        shadow: NATURE_PALETTE.sandPathShadow,
        importance: 0.28,
        objectId: nextObjectId(),
        semanticClass: 'ground',
        detailStyle: 12,
        objTerminatorWarp: 0.14,
      }),
    );
  };

  // Flat 2-tone countryside water ribbon / pond disc with crisp mint ripple accents
  const buildWaterRibbon = (points: Array<[number, number]>, width: number): THREE.Mesh => {
    const vecs = points.map(([x, z]) => {
      const n = surfaceNormalAt(x, z);
      return n.multiplyScalar(planetRadius + 0.02).add(planetCenter);
    });
    const curve = new THREE.CatmullRomCurve3(vecs);
    const segs = 32;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = curve.getPointAt(t);
      const tang = curve.getTangentAt(t).normalize();
      const up = p.clone().sub(planetCenter).normalize();
      const side = new THREE.Vector3().crossVectors(tang, up).normalize();
      const halfW = width * 0.5 * (1.0 + Math.cos(t * 7.0) * 0.12);
      const pL = p.clone().addScaledVector(side, -halfW);
      const pR = p.clone().addScaledVector(side, halfW);
      positions.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
      normals.push(up.x, up.y, up.z, up.x, up.y, up.z);
      uvs.push(0, t, 1, t);
      if (i < segs) {
        const b = i * 2;
        indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return new THREE.Mesh(
      geo,
      mat({
        lit: '#66b5a9',
        shadow: '#4a8f88',
        importance: 0.42,
        objectId: nextObjectId(),
        semanticClass: 'water',
        objTerminatorWarp: 0.20,
      }),
    );
  };

  // Rustic weathered timber fence section (thicker architectural ink!)
  const buildTimberFence = (length: number, posts = 4): THREE.Group => {
    const fg = new THREE.Group();
    const wMat = mat({
      lit: '#9c8f7b',
      shadow: '#686054',
      importance: 0.72,
      objectId: nextObjectId(),
      semanticClass: 'prop',
      detailStyle: 1,
      detailScale: 2.2,
      objTerminatorWarp: 0.12,
    });
    for (let i = 0; i < posts; i++) {
      const x = -length * 0.5 + (i / Math.max(1, posts - 1)) * length;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.92, 0.11), wMat);
      p.position.set(x, 0.46, 0);
      fg.add(p);
    }
    for (const ry of [0.34, 0.70]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(length + 0.12, 0.08, 0.06), wMat);
      rail.position.set(0, ry, 0.04);
      fg.add(rail);
    }
    return fg;
  };

  // =========================================================================
  // 1. WILDFLOWER MEADOW
  // =========================================================================
  const meadowGroup = new THREE.Group();
  meadowGroup.add(makeMeadowGround());

  // Sculpted planar olive & cream boulders framing pasture
  placeIn(meadowGroup, buildRockCluster(mat, { scale: 1.05, tone: 'cream', seed: 101 }), -2.65, -2.45, -0.05, 0.35);
  placeIn(meadowGroup, buildRockCluster(mat, { scale: 0.92, tone: 'olive', seed: 102 }), 2.85, -3.15, -0.05, -0.65);

  // Foreground CLOSE LOD wildflowers
  const meadowClose: Array<[typeof ALL_FLOWER_SPECIES[number], number, number, number]> = [
    ['poppy', -1.45, 1.35, 1.05],
    ['daisy', -0.95, 1.55, 0.98],
    ['buttercup', -0.45, 1.18, 1.05],
    ['bluebell', 0.35, 1.42, 1.02],
    ['cosmos', 1.05, 1.25, 0.98],
    ['marigold', 1.62, 1.15, 0.96],
    ['tulip', -1.85, 0.72, 0.96],
    ['lavender', 0.65, 0.65, 1.0],
  ];
  meadowClose.forEach(([sp, x, z, sc], i) => {
    placeIn(meadowGroup, buildFlowerSpecies(mat, sp, sc, 1000 + i * 7, true, 'close'), x, z, 0, i * 0.6);
  });

  // Midground MID LOD wildflower drifts
  for (let i = 0; i < 16; i++) {
    const sp = ALL_FLOWER_SPECIES[i % ALL_FLOWER_SPECIES.length];
    const x = -3.4 + (i % 8) * 0.98 + Math.sin(i * 1.9) * 0.25;
    const z = -1.2 - Math.floor(i / 8) * 1.35 + Math.cos(i * 2.1) * 0.28;
    placeIn(meadowGroup, buildFlowerSpecies(mat, sp, 0.96, 1100 + i * 5, true, 'mid'), x, z, 0, i * 0.8);
  }

  // Far hillside FAR LOD saturated accent dots with dark center spots!
  for (let i = 0; i < 28; i++) {
    const sp = ALL_FLOWER_SPECIES[(i * 3) % ALL_FLOWER_SPECIES.length];
    const x = -4.6 + (i % 14) * 0.72 + Math.sin(i * 2.7) * 0.22;
    const z = -4.8 - Math.floor(i / 14) * 1.55 + Math.cos(i * 1.4) * 0.35;
    placeIn(meadowGroup, buildFlowerSpecies(mat, sp, 1.05, 1200 + i * 3, false, 'far'), x, z, 0, i * 0.4);
  }

  // Woodland / orchard backdrop treeline (color-based depth, mintier far crowns!)
  placeIn(meadowGroup, buildForestTree(mat, { depthTier: 'mid', height: 5.6, crownWidth: 1.12, seed: 201 }), -4.2, -7.2, -0.1, 0.4);
  placeIn(meadowGroup, buildForestTree(mat, { depthTier: 'far', height: 6.2, crownWidth: 1.24, bareBranchCount: 1, seed: 202 }), -0.9, -8.8, -0.15, 1.1);
  placeIn(meadowGroup, buildForestTree(mat, { depthTier: 'far', height: 6.0, crownWidth: 1.18, bareBranchCount: 1, seed: 203 }), 2.8, -8.4, -0.15, -0.6);
  placeIn(meadowGroup, buildOrchardTree(mat, { fruit: 'apple', scale: 0.92, seed: 204 }), 4.6, -6.2, -0.1, 0.3);

  meadowGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1001,
        seamAnchors: [
          { x: -2.4, z: -2.0, radius: 0.85, count: 6, tallChance: 0.25, pebbleChance: 0.25 },
          { x: 2.5, z: -2.6, radius: 0.85, count: 6, tallChance: 0.25, pebbleChance: 0.25 },
          { x: -1.1, z: 1.5, radius: 0.9, count: 6, tallChance: 0.15, pebbleChance: 0.2 },
          { x: 1.2, z: 1.3, radius: 0.9, count: 6, tallChance: 0.15, pebbleChance: 0.2 },
        ],
        calmZones: [[0.0, -0.3, 1.15]],
        fieldArea: { xMin: -3.8, xMax: 3.8, zMin: -2.4, zMax: 2.6, attempts: 110 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 2. DRY-STONE WALL WITH MOSS
  // =========================================================================
  const stoneWallGroup = new THREE.Group();
  stoneWallGroup.add(makeMeadowGround());

  // Main curved countryside dry-stone wall
  placeIn(stoneWallGroup, buildDryStoneWall(mat, { length: 6.2, height: 1.26, depth: 0.62, curveRad: 0.42, seed: 301 }), -0.45, -1.65, -0.02, 0.22);

  // Large sculpted flanking planar boulders (hero rock showcase!)
  placeIn(stoneWallGroup, buildPlanarBoulder(mat, { rx: 1.35, ry: 1.05, rz: 1.02, tone: 'olive', seed: 302, variant: 'cliff' }), -2.55, 0.25, -0.06, 0.45);
  placeIn(stoneWallGroup, buildPlanarBoulder(mat, { rx: 1.18, ry: 0.86, rz: 0.92, tone: 'cream', seed: 303, variant: 'boulder' }), 2.45, -0.25, -0.06, -0.55);
  placeIn(stoneWallGroup, buildCreamPebbleCluster(mat, 5, 304), -1.15, 0.72, 0, 0.2);
  placeIn(stoneWallGroup, buildCreamPebbleCluster(mat, 4, 305), 1.45, 0.65, 0, 0.9);

  // Weathered timber farm gate gap beside wall
  placeIn(stoneWallGroup, buildTimberFence(1.75, 3), 3.15, -2.05, 0, -0.18);

  // Overhanging hedgerow & countryside tree behind wall
  placeIn(stoneWallGroup, buildHedgerow(mat, { length: 5.5, height: 1.55, depth: 1.1, seed: 310 }), -1.8, -4.6, -0.08, 0.14);
  placeIn(stoneWallGroup, buildForestTree(mat, { depthTier: 'mid', height: 5.8, crownWidth: 1.18, seed: 311 }), 1.95, -4.9, -0.1, -0.4);
  placeIn(stoneWallGroup, buildOrchardTree(mat, { fruit: 'pear', scale: 0.98, seed: 312 }), -3.15, -5.2, -0.1, 0.6);

  // Hero gardener inspecting wall wildflowers
  placeIn(stoneWallGroup, buildHeroGardener(mat), 0.75, 0.45, 0, Math.PI * 0.84);

  // Wildflower pockets along wall base
  (['poppy', 'daisy', 'bluebell', 'marigold', 'buttercup', 'lavender'] as const).forEach((sp, i) => {
    placeIn(stoneWallGroup, buildFlowerSpecies(mat, sp, 0.98, 1300 + i * 7, true, 'close'), -1.6 + i * 0.62, -0.45 + (i % 2) * 0.42, 0, i * 0.5);
  });

  stoneWallGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1002,
        seamAnchors: [
          { x: -2.0, z: 0.4, radius: 0.75, count: 6, tallChance: 0.25, pebbleChance: 0.30 },
          { x: 1.9, z: 0.1, radius: 0.75, count: 6, tallChance: 0.25, pebbleChance: 0.30 },
          { x: -0.4, z: -0.9, radius: 1.4, count: 9, tallChance: 0.22, pebbleChance: 0.26 },
        ],
        calmZones: [[0.25, 1.35, 0.95]],
        fieldArea: { xMin: -3.2, xMax: 3.2, zMin: -1.8, zMax: 2.5, attempts: 90 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 3. HEDGEROW & ORCHARD
  // =========================================================================
  const orchardGroup = new THREE.Group();
  orchardGroup.add(makeMeadowGround());

  // Dense scalloped hedgerow framing left & rear border
  placeIn(orchardGroup, buildHedgerow(mat, { length: 6.4, height: 1.65, depth: 1.25, seed: 401 }), -3.25, -2.55, -0.08, 0.68);
  placeIn(orchardGroup, buildHedgerow(mat, { length: 7.2, height: 1.55, depth: 1.15, seed: 402 }), 1.35, -6.25, -0.08, -0.10);

  // 5 asymmetric apple & pear orchard trees with rich 4-green interlocking crowns!
  placeIn(orchardGroup, buildOrchardTree(mat, { fruit: 'apple', scale: 1.05, seed: 410 }), -1.65, -2.35, -0.08, 0.2);
  placeIn(orchardGroup, buildOrchardTree(mat, { fruit: 'pear', scale: 0.98, seed: 411 }), 1.75, -2.05, -0.08, -0.6);
  placeIn(orchardGroup, buildOrchardTree(mat, { fruit: 'apple', scale: 1.12, seed: 412 }), 0.15, -4.45, -0.1, 1.0);
  placeIn(orchardGroup, buildOrchardTree(mat, { fruit: 'none', scale: 0.96, seed: 413 }), 3.65, -4.15, -0.1, 0.4);
  placeIn(orchardGroup, buildForestTree(mat, { depthTier: 'far', height: 5.8, crownWidth: 1.18, bareBranchCount: 1, seed: 414 }), -2.85, -7.1, -0.15, 0.8);

  // Wooden harvest crate + wildflowers + calm rock accent
  const crateMat = mat({
    lit: '#b59a72',
    shadow: '#78654b',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 2.4,
  });
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.52), crateMat);
  crate.position.y = 0.22;
  placeIn(orchardGroup, crate, 0.85, -0.35, 0, -0.34);
  placeIn(orchardGroup, buildPlanarBoulder(mat, { rx: 0.78, ry: 0.52, rz: 0.65, tone: 'olive', seed: 418, variant: 'boulder' }), -1.95, 0.35, -0.04, 0.5);

  (['buttercup', 'daisy', 'poppy', 'cherryBlossom', 'cosmos'] as const).forEach((sp, i) => {
    placeIn(orchardGroup, buildFlowerSpecies(mat, sp, 0.95, 1400 + i * 7, true, 'close'), -1.2 + i * 0.68, 0.95 - (i % 2) * 0.35, 0, i * 0.5);
  });

  orchardGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1003,
        seamAnchors: [
          { x: -1.65, z: -2.0, radius: 0.75, count: 6, tallChance: 0.22, pebbleChance: 0.2 },
          { x: 1.75, z: -1.7, radius: 0.75, count: 6, tallChance: 0.22, pebbleChance: 0.2 },
          { x: -1.85, z: 0.65, radius: 0.65, count: 5, tallChance: 0.18, pebbleChance: 0.28 },
        ],
        calmZones: [[0.1, 0.5, 0.95]],
        fieldArea: { xMin: -3.4, xMax: 3.4, zMin: -2.2, zMax: 2.6, attempts: 95 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 4. STREAM BANK WITH ROCKS & REEDS
  // =========================================================================
  const streamGroup = new THREE.Group();
  streamGroup.add(makeMeadowGround());

  const streamPts: Array<[number, number]> = [
    [-2.4, 3.6],
    [-1.1, 1.4],
    [0.2, -0.5],
    [0.9, -2.8],
    [0.2, -5.8],
  ];
  streamGroup.add(buildWaterRibbon(streamPts, 1.55));

  // Large sculpted planar olive-taupe boulders framing both banks (clearly >= 12% ID mask!)
  placeIn(streamGroup, buildPlanarBoulder(mat, { rx: 1.52, ry: 1.15, rz: 1.15, tone: 'olive', seed: 501, variant: 'cliff' }), -1.82, -0.55, -0.06, 0.35);
  placeIn(streamGroup, buildPlanarBoulder(mat, { rx: 1.32, ry: 0.92, rz: 1.02, tone: 'olive', seed: 502, variant: 'boulder' }), 1.48, 0.22, -0.06, -0.45);
  placeIn(streamGroup, buildPlanarBoulder(mat, { rx: 1.05, ry: 0.68, rz: 0.85, tone: 'olive', seed: 503, variant: 'slab' }), 1.88, -2.18, -0.04, 0.72);
  placeIn(streamGroup, buildPlanarBoulder(mat, { rx: 1.12, ry: 0.82, rz: 0.92, tone: 'olive', seed: 504, variant: 'boulder' }), -1.35, -3.05, -0.05, 0.18);
  placeIn(streamGroup, buildCreamPebbleCluster(mat, 5, 505), 0.75, 0.95, 0, 0.2);

  // Wooden plank footbridge crossing stream (thicker architectural ink!)
  const bridge = new THREE.Group();
  const plankMat = mat({
    lit: '#a6967a',
    shadow: '#6b604e',
    importance: 0.74,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 2.2,
  });
  for (let i = 0; i < 6; i++) {
    const pl = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 0.24), plankMat);
    pl.position.set(0, 0.14 + Math.sin((i / 5) * Math.PI) * 0.08, -0.68 + i * 0.27);
    bridge.add(pl);
  }
  placeIn(streamGroup, bridge, 0.45, -1.65, 0, -0.28);

  // Tall 2-tone veined Reed & Cattail clumps!
  placeIn(streamGroup, buildReedClump(mat, { count: 8, height: 1.18, seed: 510 }), -0.65, 0.55, 0, 0.2);
  placeIn(streamGroup, buildReedClump(mat, { count: 7, height: 1.05, seed: 511 }), 0.98, -0.32, 0, 1.1);
  placeIn(streamGroup, buildReedClump(mat, { count: 7, height: 1.12, seed: 512 }), -0.25, -2.55, 0, -0.4);
  placeIn(streamGroup, buildReedClump(mat, { count: 6, height: 0.98, seed: 513 }), 1.55, -1.45, 0, 0.8);

  // Leaning waterside willow canopy
  placeIn(streamGroup, buildWillowTree(mat, { lean: 1.05, scale: 1.0, seed: 520 }), -3.15, -2.65, -0.1, 0.25);
  placeIn(streamGroup, buildForestTree(mat, { depthTier: 'far', height: 5.8, crownWidth: 1.22, bareBranchCount: 1, seed: 521 }), 2.85, -6.5, -0.15, -0.5);

  (['lily', 'bluebell', 'buttercup', 'poppy'] as const).forEach((sp, i) => {
    placeIn(streamGroup, buildFlowerSpecies(mat, sp, 0.96, 1500 + i * 7, true, 'close'), i < 2 ? -1.45 + i * 0.42 : 1.15 + (i - 2) * 0.42, 1.52 - (i % 2) * 0.25, 0, i * 0.5);
  });

  streamGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1004,
        pathKeepClear: streamPts,
        pathHalfWidth: 0.82,
        seamAnchors: [
          { x: -1.4, z: 0.0, radius: 0.65, count: 6, tallChance: 0.25, pebbleChance: 0.35 },
          { x: 1.2, z: 0.5, radius: 0.65, count: 6, tallChance: 0.25, pebbleChance: 0.35 },
        ],
        fieldArea: { xMin: -3.2, xMax: 3.2, zMin: -2.2, zMax: 2.6, attempts: 85 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 5. DIRT PATH THROUGH A FIELD
  // =========================================================================
  const dirtPathGroup = new THREE.Group();
  dirtPathGroup.add(makeMeadowGround());

  const trackPts: Array<[number, number]> = [
    [-1.4, 3.8],
    [-0.65, 1.4],
    [0.05, -0.8],
    [0.45, -3.5],
    [-0.35, -7.2],
  ];
  dirtPathGroup.add(buildDirtRibbon(trackPts, 1.48));

  // Rustic wooden fence running alongside right pasture
  placeIn(dirtPathGroup, buildTimberFence(3.2, 4), 2.35, -1.85, 0, 1.32);
  placeIn(dirtPathGroup, buildTimberFence(3.2, 4), 1.65, -4.65, 0, 1.28);

  // Field boulders + scattered cream pebbles
  placeIn(dirtPathGroup, buildRockCluster(mat, { scale: 0.90, tone: 'cream', seed: 601 }), -2.65, -2.15, -0.05, 0.3);
  placeIn(dirtPathGroup, buildCreamPebbleCluster(mat, 4, 602), -0.95, 0.85, 0, 0.4);

  // Distant hedgerow & sunlit minty treeline framing open fields
  placeIn(dirtPathGroup, buildHedgerow(mat, { length: 5.4, height: 1.45, depth: 1.05, seed: 605 }), -2.95, -5.65, -0.08, 0.24);
  placeIn(dirtPathGroup, buildOrchardTree(mat, { fruit: 'apple', scale: 0.96, seed: 606 }), 3.25, -5.45, -0.1, -0.4);
  placeIn(dirtPathGroup, buildForestTree(mat, { depthTier: 'far', height: 6.2, crownWidth: 1.28, bareBranchCount: 1, seed: 607 }), -1.85, -8.5, -0.15, 0.9);
  placeIn(dirtPathGroup, buildForestTree(mat, { depthTier: 'far', height: 5.8, crownWidth: 1.18, bareBranchCount: 1, seed: 608 }), 1.95, -8.8, -0.15, -0.6);

  // Hero walking down the countryside dirt track
  placeIn(dirtPathGroup, buildHeroGardener(mat), -0.08, -0.25, 0, Math.PI + 0.14);

  // Verge wildflowers
  (['poppy', 'daisy', 'buttercup', 'cosmos', 'lavender', 'marigold'] as const).forEach((sp, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    placeIn(dirtPathGroup, buildFlowerSpecies(mat, sp, 0.96, 1600 + i * 7, true, i < 4 ? 'close' : 'mid'), side * (1.15 + (i % 3) * 0.22), 1.35 - i * 0.58, 0, i * 0.7);
  });

  dirtPathGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1005,
        pathKeepClear: trackPts,
        pathHalfWidth: 0.72,
        seamAnchors: [
          { x: -1.45, z: 1.15, radius: 0.65, count: 6, tallChance: 0.20, pebbleChance: 0.22 },
          { x: 0.65, z: 0.85, radius: 0.65, count: 6, tallChance: 0.20, pebbleChance: 0.22 },
          { x: -0.95, z: -0.65, radius: 0.65, count: 5, tallChance: 0.18, pebbleChance: 0.20 },
        ],
        calmZones: [[1.95, 1.45, 0.95]],
        fieldArea: { xMin: -3.4, xMax: 3.4, zMin: -2.2, zMax: 2.6, attempts: 105 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 6. COTTAGE GARDEN (thicker cottage ink + 3 potted 2-tone veined plants!)
  // =========================================================================
  const cottageGroup = new THREE.Group();
  cottageGroup.add(makeMeadowGround());

  // Original whitewashed plaster-and-stone countryside cottage corner (Spec D: #1c2529 windows + light frame, roof ticks, eaves shadow!)
  const cottage = new THREE.Group();
  const plasterMat = mat({
    lit: '#eae7d8',
    shadow: '#b8b6a6',
    importance: 0.84,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 1,
    detailScale: 0.95,
    objTerminatorWarp: 0.08,
  });
  const plinthMat = mat({
    lit: '#969381',
    shadow: '#707168',
    highlight: '#d0cfb6',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'masonry',
    detailStyle: 17,
    accentColor: NATURE_PALETTE.mossLit,
    accentShadow: NATURE_PALETTE.mossDark,
    objTerminatorWarp: 0.06,
  });
  const roofMat = mat({
    lit: '#bd7155',
    shadow: '#85493a',
    highlight: '#d4886c',
    importance: 0.84,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 18,
    objTerminatorWarp: 0.12,
  });
  const woodMat = mat({
    lit: '#7a6c5a',
    shadow: '#4f463c',
    importance: 0.78,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 1,
    detailScale: 2.0,
  });
  const frameMat = mat({
    lit: '#eceae0',
    shadow: '#c4c2b5',
    importance: 0.70,
    objectId: nextObjectId(),
    semanticClass: 'building',
    objTerminatorWarp: 0.06,
  });
  const shutterMat = mat({
    lit: '#5b8a78',
    shadow: '#3b5c50',
    importance: 0.76,
    objectId: nextObjectId(),
    semanticClass: 'building',
  });
  // Spec D: dark slate window glass (#1c2529) inside crisp light frame
  const glassMat = mat({
    lit: '#1c2529',
    shadow: '#1c2529',
    importance: 0.62,
    objectId: nextObjectId(),
    semanticClass: 'building',
    receiveShadow: false,
  });

  const cBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.75, 2.8), plasterMat);
  cBody.position.y = 1.62;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.56, 2.92), plinthMat);
  plinth.position.y = 0.28;
  // Slightly wider overhanging eaves pyramid roof casting crisp cut-paper shadow onto plaster wall
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.26, 1.92, 4), roofMat);
  roof.position.y = 3.92;
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.22, 0.94, 0.98);
  const eavesTrim = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.14, 3.24), woodMat);
  eavesTrim.position.y = 2.98;
  // Plaster chimney stack with terracotta cap
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.35, 0.58), plasterMat);
  chimney.position.set(1.18, 4.35, -0.45);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.12, 0.70), roofMat);
  chimCap.position.set(1.18, 5.04, -0.45);
  const chimPot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.28, 8), roofMat);
  chimPot.position.set(1.18, 5.20, -0.45);

  // Door + crisp cream frame
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.76, 0.10), frameMat);
  doorFrame.position.set(-0.75, 0.98, 1.39);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.65, 0.12), woodMat);
  door.position.set(-0.75, 0.95, 1.43);

  // Window with #1c2529 dark pane, light cream outer frame, cross muntins, protruding sill & shutters
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.94, 0.09), frameMat);
  winFrame.position.set(0.85, 1.65, 1.39);
  const winPane = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.76, 0.10), glassMat);
  winPane.position.set(0.85, 1.65, 1.42);
  const muntinV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.78, 0.12), frameMat);
  muntinV.position.set(0.85, 1.65, 1.43);
  const muntinH = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.055, 0.12), frameMat);
  muntinH.position.set(0.85, 1.65, 1.43);
  const winSill = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.09, 0.18), frameMat);
  winSill.position.set(0.85, 1.15, 1.45);
  for (const sx of [0.22, 1.48]) {
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.08), shutterMat);
    sh.position.set(sx, 1.65, 1.44);
    cottage.add(sh);
  }
  cottage.add(
    cBody, plinth, roof, eavesTrim, chimney, chimCap, chimPot,
    doorFrame, door, winFrame, winPane, muntinV, muntinH, winSill,
  );
  placeIn(cottageGroup, cottage, 0.65, -3.95, -0.05, -0.22);

  // Foreground flagstone stoop + 3 Potted Plants showcasing graceful curved overlapping 2-tone veined leaves!
  const stepStone = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.10, 1.05),
    mat({
      lit: NATURE_PALETTE.rockCream,
      shadow: NATURE_PALETTE.rockCreamShade,
      importance: 0.68,
      objectId: nextObjectId(),
      semanticClass: 'masonry',
    }),
  );
  placeIn(cottageGroup, stepStone, -0.35, -1.75, 0.02, -0.22);
  placeIn(cottageGroup, buildPottedPlant(mat, 701, 1.15), -1.35, 0.85, 0, 0.35);
  placeIn(cottageGroup, buildPottedPlant(mat, 702, 1.0), -0.68, 1.18, 0, -0.45);
  placeIn(cottageGroup, buildPottedPlant(mat, 703, 1.08), 0.12, 0.92, 0, 0.85);

  // Cottage raised flower bed + Hero Gardener + backing orchard trees & hedgerow
  placeIn(cottageGroup, buildGardenBed(mat, 710), 1.45, -1.15, 0, -0.32);
  placeIn(cottageGroup, buildHeroGardener(mat), -0.95, -0.55, 0, Math.PI * 0.72);
  placeIn(cottageGroup, buildOrchardTree(mat, { fruit: 'apple', scale: 1.02, seed: 711 }), -3.15, -4.65, -0.1, 0.4);
  placeIn(cottageGroup, buildHedgerow(mat, { length: 4.4, height: 1.35, depth: 0.95, seed: 712 }), -2.65, -2.55, -0.06, 0.42);
  placeIn(cottageGroup, buildPlanarBoulder(mat, { rx: 0.82, ry: 0.56, rz: 0.68, tone: 'cream', seed: 713, variant: 'boulder' }), 2.85, 0.25, -0.04, -0.5);

  cottageGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1006,
        seamAnchors: [
          { x: -1.1, z: 1.0, radius: 0.75, count: 6, tallChance: 0.14, pebbleChance: 0.25 },
          { x: 1.6, z: -0.6, radius: 0.75, count: 5, tallChance: 0.18, pebbleChance: 0.22 },
        ],
        calmZones: [[0.8, 1.35, 0.9]],
        fieldArea: { xMin: -3.0, xMax: 3.0, zMin: -1.8, zMax: 2.5, attempts: 75 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 7. VILLAGE POND EDGE
  // =========================================================================
  const pondGroup = new THREE.Group();
  pondGroup.add(makeMeadowGround());

  // Calm flat 2-tone village pond disc
  const pondGeo = new THREE.CylinderGeometry(2.65, 2.65, 0.04, 28);
  const pond = new THREE.Mesh(
    pondGeo,
    mat({
      lit: '#61b0a6',
      shadow: '#448780',
      importance: 0.44,
      objectId: nextObjectId(),
      semanticClass: 'water',
      objTerminatorWarp: 0.18,
    }),
  );
  pond.scale.set(1.22, 1.0, 0.94);
  placeIn(pondGroup, pond, -0.15, -1.35, 0.015, 0.18);

  // Floating outlined lily pads + pink/white water blooms!
  const padMat = mat({
    lit: '#4e9c62',
    shadow: '#2f6a40',
    importance: 0.34,
    objectId: nextObjectId(),
    semanticClass: 'foliage',
  });
  for (const [lx, lz, lr, hasBloom] of [
    [-0.95, -0.65, 0.26, true],
    [-0.45, -1.15, 0.22, false],
    [0.55, -0.78, 0.28, true],
    [0.95, -1.45, 0.20, false],
    [-0.15, -2.05, 0.24, true],
  ] as Array<[number, number, number, boolean]>) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr, 0.02, 12, 1, false, 0, Math.PI * 1.82), padMat);
    placeIn(pondGroup, pad, lx, lz, 0.042, lx * 2.1);
    if (hasBloom) {
      const bloom = buildFlowerSpecies(mat, lx < 0 ? 'lily' : 'peony', 0.56, Math.round((lx + 4) * 100), false, 'close');
      placeIn(pondGroup, bloom, lx, lz, -0.18, lx);
    }
  }

  // Timber jetty posts on right shore
  const postMat = mat({
    lit: '#8f826f',
    shadow: '#5c5448',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 2.2,
  });
  for (const [px, pz] of [[1.45, -0.15], [2.15, -0.55], [1.75, -0.95]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.85, 8), postMat);
    post.position.y = 0.42;
    placeIn(pondGroup, post, px, pz, 0, 0);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.09, 0.88), postMat);
  placeIn(pondGroup, deck, 1.85, -0.45, 0.28, -0.46);

  // Mossy planar bank boulders + reeds + drooping willow
  placeIn(pondGroup, buildPlanarBoulder(mat, { rx: 1.25, ry: 0.82, rz: 0.96, tone: 'olive', seed: 801, variant: 'cliff' }), -2.55, -0.45, -0.05, 0.4);
  placeIn(pondGroup, buildPlanarBoulder(mat, { rx: 0.98, ry: 0.65, rz: 0.82, tone: 'cream', seed: 802, variant: 'boulder' }), -1.85, -2.95, -0.05, -0.35);
  placeIn(pondGroup, buildReedClump(mat, { count: 8, height: 1.15, seed: 805 }), -1.75, 0.45, 0, 0.3);
  placeIn(pondGroup, buildReedClump(mat, { count: 7, height: 1.08, seed: 806 }), 0.45, 0.78, 0, 1.2);
  placeIn(pondGroup, buildReedClump(mat, { count: 7, height: 1.12, seed: 807 }), 1.25, -2.95, 0, -0.5);
  placeIn(pondGroup, buildWillowTree(mat, { lean: 1.15, scale: 1.06, seed: 810 }), -3.05, -3.25, -0.1, 0.15);
  placeIn(pondGroup, buildOrchardTree(mat, { fruit: 'none', scale: 0.96, seed: 811 }), 3.25, -4.65, -0.1, -0.5);

  pondGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1007,
        seamAnchors: [
          { x: -1.8, z: 0.8, radius: 0.7, count: 6, tallChance: 0.25, pebbleChance: 0.32 },
          { x: 0.9, z: 1.0, radius: 0.7, count: 6, tallChance: 0.25, pebbleChance: 0.32 },
        ],
        calmZones: [[-0.15, -1.35, 2.75]], // Keep pond water clear!
        fieldArea: { xMin: -3.2, xMax: 3.2, zMin: -1.0, zMax: 2.6, attempts: 80 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 8. FLOWER LAB (14 Species × 3 LODs + Bed + Potted Plant + Bouquet)
  // =========================================================================
  const flowerLabGroup = new THREE.Group();
  flowerLabGroup.add(makeMeadowGround());

  // Calm backdrop woodland trees + sculpted planar boulders
  placeIn(flowerLabGroup, buildForestTree(mat, { depthTier: 'far', height: 6.2, crownWidth: 1.18, bareBranchCount: 1, seed: 901 }), -3.9, -8.8, -0.15, 0.3);
  placeIn(flowerLabGroup, buildForestTree(mat, { depthTier: 'far', height: 5.8, crownWidth: 1.12, bareBranchCount: 1, seed: 902 }), 0.2, -9.5, -0.15, 1.1);
  placeIn(flowerLabGroup, buildForestTree(mat, { depthTier: 'far', height: 6.4, crownWidth: 1.16, bareBranchCount: 1, seed: 903 }), 4.1, -8.5, -0.15, -0.5);
  placeIn(flowerLabGroup, buildPlanarBoulder(mat, { rx: 1.15, ry: 0.68, rz: 0.88, tone: 'cream', seed: 905, variant: 'boulder' }), -3.35, -4.65, -0.04, 0.4);
  placeIn(flowerLabGroup, buildPlanarBoulder(mat, { rx: 0.98, ry: 0.58, rz: 0.78, tone: 'olive', seed: 906, variant: 'slab' }), 3.35, -4.25, -0.04, -0.3);

  // CLOSE LOD SHOWCASE: All 14 data-driven species in a crisp stepped foreground arc
  ALL_FLOWER_SPECIES.forEach((sp, idx) => {
    const row = idx < 7 ? 0 : 1;
    const col = idx % 7;
    const fx = -1.78 + col * 0.59 + (row === 1 ? 0.14 : -0.08);
    const fz = row === 0 ? 1.48 - Math.abs(col - 3) * 0.08 : 0.76 - Math.abs(col - 3) * 0.07;
    placeIn(flowerLabGroup, buildFlowerSpecies(mat, sp, row === 0 ? 1.05 : 0.98, 1900 + idx * 7, true, 'close'), fx, fz, 0, (col - 3) * -0.10);
  });

  // MID LOD SHOWCASE: All 14 species arrayed behind foreground arc
  ALL_FLOWER_SPECIES.forEach((sp, idx) => {
    const fx = -2.85 + idx * 0.44;
    const fz = -0.68 - (idx % 2) * 0.34;
    placeIn(flowerLabGroup, buildFlowerSpecies(mat, sp, 0.96, 2000 + idx * 5, true, 'mid'), fx, fz, 0, idx * 0.4);
  });

  // Left-foreground: Potted 2-Tone Veined Plant (ref_walk ~8s rule!)
  placeIn(flowerLabGroup, buildPottedPlant(mat, 910, 1.15), -2.55, 0.95, 0, 0.32);

  // Right-foreground: Wrapped Bouquet Preview resting on timber display stool!
  const stoolGroup = new THREE.Group();
  const stoolMat = mat({
    lit: '#9e9280',
    shadow: '#686158',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 2.4,
  });
  const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.40, 0.10, 12), stoolMat);
  topDisc.position.y = 0.42;
  const legPost = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 10), stoolMat);
  legPost.position.y = 0.21;
  stoolGroup.add(topDisc, legPost);
  const bouquet = buildFlowerBouquet(mat, 920);
  bouquet.position.y = 0.45;
  bouquet.rotation.z = 0.14;
  bouquet.rotation.x = 0.16;
  stoolGroup.add(bouquet);
  placeIn(flowerLabGroup, stoolGroup, 2.55, 0.92, 0, -0.35);

  // Midground: Cottage timber garden bed (all 14 species) + Hero Gardener
  placeIn(flowerLabGroup, buildGardenBed(mat, 930), -0.35, -2.25, 0, 0.06);
  placeIn(flowerLabGroup, buildHeroGardener(mat), 1.98, -1.95, 0, -Math.PI * 0.62);

  // FAR LOD WILDFLOWER DRIFTS (vivid color dots with dark center spots!)
  for (let i = 0; i < 28; i++) {
    const sp = ALL_FLOWER_SPECIES[i % ALL_FLOWER_SPECIES.length];
    const fx = -4.2 + (i % 14) * 0.66 + Math.sin(i * 2.1) * 0.18;
    const fz = -4.8 - Math.floor(i / 14) * 1.45 + Math.cos(i * 1.7) * 0.25;
    placeIn(flowerLabGroup, buildFlowerSpecies(mat, sp, 1.08, 2100 + i * 3, false, 'far'), fx, fz, 0, i * 0.5);
  }

  flowerLabGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1008,
        seamAnchors: [
          { x: -2.55, z: 0.95, radius: 0.58, count: 5, tallChance: 0.18, pebbleChance: 0.28 },
          { x: 2.55, z: 0.92, radius: 0.58, count: 5, tallChance: 0.18, pebbleChance: 0.28 },
        ],
        calmZones: [[0.0, 1.15, 1.9]],
        fieldArea: { xMin: -3.2, xMax: 3.2, zMin: -2.0, zMax: 2.5, attempts: 60 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 9. WOODLAND LANE (Original Forest Golden Shot)
  // =========================================================================
  const forestGroup = new THREE.Group();
  forestGroup.add(makeMeadowGround());

  const lanePts: Array<[number, number]> = [
    [-0.75, 3.6],
    [-0.25, 1.2],
    [0.18, -1.6],
    [-0.22, -4.8],
    [0.35, -7.8],
  ];
  forestGroup.add(buildDirtRibbon(lanePts, 1.38));

  // Layered asymmetric countryside trees (near/mid/far depth tiers, minty far crowns!)
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'near', height: 5.8, crownWidth: 1.18, bareBranchCount: 2, seed: 1101 }), -3.05, -1.85, -0.1, 0.25);
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'near', height: 5.6, crownWidth: 1.14, bareBranchCount: 2, seed: 1102 }), 3.15, -2.15, -0.1, -0.45);
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'mid', height: 5.9, crownWidth: 1.22, bareBranchCount: 1, seed: 1103 }), -1.85, -4.95, -0.12, 0.9);
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'mid', height: 6.1, crownWidth: 1.18, bareBranchCount: 1, seed: 1104 }), 1.95, -5.25, -0.12, -0.7);
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'far', height: 6.4, crownWidth: 1.30, bareBranchCount: 1, seed: 1105 }), -0.45, -8.35, -0.15, 0.4);
  placeIn(forestGroup, buildForestTree(mat, { depthTier: 'far', height: 6.2, crownWidth: 1.25, bareBranchCount: 1, seed: 1106 }), 3.45, -7.95, -0.15, -0.2);

  // Roadside mossy planar boulders + woodland wildflowers
  placeIn(forestGroup, buildPlanarBoulder(mat, { rx: 0.96, ry: 0.68, rz: 0.78, tone: 'olive', seed: 1110, variant: 'boulder' }), -1.75, -0.35, -0.05, 0.3);
  placeIn(forestGroup, buildCreamPebbleCluster(mat, 4, 1111), 1.05, 0.85, 0, 0.6);
  (['bluebell', 'daisy', 'poppy', 'buttercup'] as const).forEach((sp, i) => {
    placeIn(forestGroup, buildFlowerSpecies(mat, sp, 0.94, 2200 + i * 7, true, 'close'), i % 2 === 0 ? -1.15 - i * 0.12 : 1.05 + i * 0.12, 1.35 - i * 0.45, 0, i * 0.5);
  });

  forestGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1009,
        pathKeepClear: lanePts,
        pathHalfWidth: 0.70,
        seamAnchors: [
          { x: -1.55, z: 0.1, radius: 0.75, count: 6, tallChance: 0.25, pebbleChance: 0.25 },
          { x: 1.35, z: 0.2, radius: 0.75, count: 6, tallChance: 0.22, pebbleChance: 0.24 },
        ],
        calmZones: [[0.0, -0.8, 0.95]],
        fieldArea: { xMin: -3.6, xMax: 3.6, zMin: -2.4, zMax: 2.6, attempts: 105 },
      },
      shared,
    ),
  );

  // =========================================================================
  // 10. SKY & HORIZON (Golden Shot)
  // =========================================================================
  const skyGroup = new THREE.Group();
  skyGroup.add(makeMeadowGround());

  // Distant sunlit minty treeline hugging the curved planet ridge
  placeIn(skyGroup, buildForestTree(mat, { depthTier: 'far', height: 4.8, crownWidth: 1.12, bareBranchCount: 0, seed: 1201 }), -5.2, -8.5, -0.15, 0.4);
  placeIn(skyGroup, buildForestTree(mat, { depthTier: 'far', height: 4.4, crownWidth: 1.05, bareBranchCount: 0, seed: 1202 }), 5.0, -8.8, -0.15, -0.6);
  placeIn(skyGroup, buildOrchardTree(mat, { fruit: 'none', scale: 0.78, seed: 1203 }), -2.6, -9.8, -0.18, 0.2);

  // Calm foreground crest flowers & grass strokes framing open teal cloud sky
  (['daisy', 'buttercup', 'poppy', 'bluebell', 'cosmos'] as const).forEach((sp, i) => {
    placeIn(skyGroup, buildFlowerSpecies(mat, sp, 0.92, 2300 + i * 7, true, 'close'), -1.6 + i * 0.78, 0.85 - (i % 2) * 0.35, 0, i * 0.4);
  });
  skyGroup.add(
    buildGroundFloraField(
      {
        planetRadius,
        planetCenterY,
        objectId: nextObjectId(),
        seed: 1010,
        seamAnchors: [
          { x: -1.1, z: 1.0, radius: 0.85, count: 6, tallChance: 0.20, pebbleChance: 0.20 },
          { x: 1.2, z: 0.9, radius: 0.85, count: 6, tallChance: 0.20, pebbleChance: 0.20 },
        ],
        fieldArea: { xMin: -3.2, xMax: 3.2, zMin: -1.2, zMax: 2.2, attempts: 60 },
      },
      shared,
    ),
  );

  return {
    meadow: meadowGroup,
    stone_wall: stoneWallGroup,
    orchard: orchardGroup,
    stream_bank: streamGroup,
    dirt_path: dirtPathGroup,
    cottage_garden: cottageGroup,
    pond_edge: pondGroup,
    flower_lab: flowerLabGroup,
    forest: forestGroup,
    sky: skyGroup,
  };
}
