import * as THREE from 'three';
import { NATURE_PALETTE, PALETTE } from '../../core/styleTokens';
import { type MaterialFactory } from '../../entities/HeroGardener';
import { nextObjectId, type SharedShadowUniforms } from '../CutPaperMaterial';
import {
  createFoliageCardCloud,
  generateCrownCardsFromLobes,
  type CrownCardPalette,
  type MacroLobeSpec,
} from '../foliage/FoliageBuilder';
import {
  buildFlowerSpecies,
  buildTwoToneLeafMesh,
  type FlowerSpecies,
} from '../foliage/FlowerBuilder';
import { buildPlanarBoulder } from '../foliage/RockBuilder';
import { createRng } from '../foliage/HandInkCanvas';

export type DioramaMaterialFactory = MaterialFactory & {
  shared?: SharedShadowUniforms;
};

/**
 * Fallback bumpy leaf-clump cushion geometry (only used if shared uniforms missing).
 */
export function createLeafClumpGeometry(radius: number, seed = 1, flatBottom = 0.72): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 18, 12);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.max(0.0001, Math.hypot(x, y, z));
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const scallop =
      Math.sin(nx * 4.4 + seed * 1.7) * Math.cos(ny * 3.8 + seed * 0.9) * 0.14 +
      Math.sin(nz * 5.2 - seed * 2.1) * Math.sin(nx * 3.2 + ny * 4.4) * 0.10;
    const s = 1.0 + scallop;
    const yScale = ny < 0 ? flatBottom : 0.92;
    pos.setXYZ(i, x * s, y * s * yScale, z * s);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flat-faceted planar boulder geometry (olive-taupe ref_nature style).
 * Chiseled planes with clean sharp face breaks instead of bubbly round spheres.
 */
export function createPlanarRockGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed = 1,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const nonIdx = geo.toNonIndexed();
  const pos = nonIdx.getAttribute('position');
  const offsets = new Map<string, [number, number, number]>();

  const hash = (x: number, y: number, z: number, k: number): number => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + (seed + k) * 19.3) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 500)},${Math.round(y * 500)},${Math.round(z * 500)}`;
    let off = offsets.get(key);
    if (!off) {
      off = [hash(x, y, z, 1) * 0.18, hash(x, y, z, 2) * 0.14, hash(x, y, z, 3) * 0.18];
      offsets.set(key, off);
    }
    let py = (y + off[1]) * ry;
    if (y > 0.45) py = ry * (0.64 + off[1] * 0.16);
    if (y < -0.4) py = -ry * 0.56;
    pos.setXYZ(i, (x + off[0]) * rx, py, (z + off[2]) * rz);
  }
  pos.needsUpdate = true;
  nonIdx.computeVertexNormals();
  return nonIdx;
}

/**
 * Angular stratified planar rock geometry (for ref_02 hill cliffs & boulders).
 */
export function createSmoothBoulderGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed = 1,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2);
  const nonIdx = geo.toNonIndexed();
  const pos = nonIdx.getAttribute('position');
  const offsets = new Map<string, [number, number, number]>();

  const hash = (x: number, y: number, z: number, k: number): number => {
    const s = Math.sin(x * 113.3 + y * 271.9 + z * 89.1 + (seed + k) * 23.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 320)},${Math.round(y * 320)},${Math.round(z * 320)}`;
    let off = offsets.get(key);
    if (!off) {
      // Subtle strata terraces + crisp plane facets
      const strata = Math.sin(y * 4.8 + seed) * 0.08;
      off = [
        hash(x, y, z, 1) * 0.11 + strata,
        hash(x, y, z, 2) * 0.09,
        hash(x, y, z, 3) * 0.11 + strata * 0.5,
      ];
      offsets.set(key, off);
    }
    const baseFlat = y < -0.35 ? 0.62 : 1.0;
    pos.setXYZ(i, (x + off[0]) * rx, (y + off[1]) * ry * baseFlat, (z + off[2]) * rz);
  }
  pos.needsUpdate = true;
  nonIdx.computeVertexNormals();
  return nonIdx;
}

export type DepthTier = 'near' | 'mid' | 'far';

export interface ForestTreeSpec {
  depthTier: DepthTier;
  height?: number;
  crownWidth?: number;
  bareBranchCount?: number;
  canopyOnlyOverhang?: boolean;
  scale?: number;
  seed?: number;
}

function crownPaletteForTier(tier: DepthTier): CrownCardPalette {
  if (tier === 'far') {
    return {
      deep: '#45855e',
      shadow: '#569c70',
      lit: '#68b081',
      highlight: '#82c496',
    };
  }
  if (tier === 'near') {
    return {
      deep: '#2b5b3e',
      shadow: '#376f4c',
      lit: '#468259',
      highlight: '#5c9c6f',
    };
  }
  return {
    deep: '#326647',
    shadow: '#3f7a55',
    lit: '#508e64',
    highlight: '#69ab7d',
  };
}

/**
 * Custom tapered organic trunk tube along a spline with flared 6-ridge buttress roots.
 */
function createTaperedTrunkGeometry(
  curve: THREE.CatmullRomCurve3,
  rBase: number,
  rTop: number,
  radialSegs = 10,
  heightSegs = 14,
  seed = 1,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(heightSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= heightSegs; i++) {
    const t = i / heightSegs;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    // Smooth taper + pronounced flared root skirt near bottom
    const flare = Math.pow(Math.max(0, 1 - t / 0.24), 2.1) * 0.82;
    const baseR = rBase + (rTop - rBase) * Math.pow(Math.max(0, t), 0.82);

    for (let j = 0; j <= radialSegs; j++) {
      const v = j / radialSegs;
      const ang = v * Math.PI * 2;
      const buttress =
        Math.pow(Math.max(0, 1 - t / 0.28), 1.6) *
        (0.26 * Math.sin(ang * 5.0 + seed * 1.3) + 0.14 * Math.cos(ang * 3.0 - seed));
      const r = baseR * (1 + flare + buttress);
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const vx = p.x + (N.x * ca + B.x * sa) * r;
      const vy = p.y + (N.y * ca + B.y * sa) * r;
      const vz = p.z + (N.z * ca + B.z * sa) * r;
      positions.push(vx, vy, vz);
      uvs.push(v, t);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < heightSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = a + 1;
      const c = (i + 1) * row + j;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Helper adding a forked charcoal "Y" branch (structural limb or angular dead twig).
 */
function makeForkedBranch(
  barkMat: THREE.ShaderMaterial,
  len: number,
  thick: number,
  seed = 1,
): THREE.Group {
  const rng = createRng(seed);
  const bg = new THREE.Group();
  const main = new THREE.Mesh(
    new THREE.CylinderGeometry(thick * 0.56, thick, len, 7),
    barkMat,
  );
  main.position.y = len * 0.5;
  bg.add(main);

  const lLen = len * (0.50 + rng() * 0.22);
  const forkL = new THREE.Mesh(
    new THREE.CylinderGeometry(thick * 0.22, thick * 0.52, lLen, 6),
    barkMat,
  );
  forkL.position.set(-len * 0.14, len * 0.94, 0);
  forkL.rotation.z = 0.48 + rng() * 0.28;
  bg.add(forkL);

  const rLen = len * (0.42 + rng() * 0.22);
  const forkR = new THREE.Mesh(
    new THREE.CylinderGeometry(thick * 0.20, thick * 0.48, rLen, 6),
    barkMat,
  );
  forkR.position.set(len * 0.12, len * 0.90, 0.04);
  forkR.rotation.z = -(0.46 + rng() * 0.26);
  forkR.rotation.x = (rng() - 0.5) * 0.35;
  bg.add(forkR);

  return bg;
}

/**
 * Volumetric 3-scale hand-drawn forest tree:
 *   - Tapered charcoal grey trunk w/ lighter vertical facet (#716e70), smudges,
 *     cracks, splayed flared buttress root base, structural & bare forked "Y" branches.
 *   - Asymmetric cauliflower-lobed crown built from 75-145 alpha-tested hand-drawn
 *     leaf-cluster cards with spherical normals & 4 flat green bands.
 */
export function buildForestTree(mat: DioramaMaterialFactory, spec: ForestTreeSpec): THREE.Group {
  const g = new THREE.Group();
  const seed = spec.seed ?? 1;
  const rng = createRng(seed * 73 + 11);
  const h = spec.height ?? 6.8;
  const cw = spec.crownWidth ?? 1.0;

  const trunkMat = mat({
    lit: spec.depthTier === 'far' ? '#6d736e' : NATURE_PALETTE.trunkLit,
    shadow: spec.depthTier === 'far' ? '#505854' : NATURE_PALETTE.trunkShadow,
    highlight: spec.depthTier === 'far' ? '#818782' : '#736f72',
    importance: 0.38,
    objectId: nextObjectId(),
    detailStyle: 10,
    objTerminatorWarp: 0.16,
  });

  // Asymmetric gentle S-bend curve so no two trunks match
  const bendX = (rng() - 0.5) * 0.42;
  const bendZ = (rng() - 0.5) * 0.28;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3(bendX * 0.45, h * 0.30, bendZ * 0.4),
    new THREE.Vector3(-bendX * 0.35, h * 0.62, bendZ * 0.8),
    new THREE.Vector3(bendX * 0.65, h * (spec.canopyOnlyOverhang ? 0.80 : 0.90), -bendZ * 0.3),
  ]);
  const rBase = spec.canopyOnlyOverhang ? 0.36 : 0.18 + rng() * 0.05;
  const rTop = spec.canopyOnlyOverhang ? 0.18 : 0.085;
  g.add(new THREE.Mesh(createTaperedTrunkGeometry(curve, rBase, rTop, 10, 14, seed), trunkMat));

  // Primary structural Y-fork limbs rising from upper trunk into canopy
  if (spec.canopyOnlyOverhang) {
    const forkMain = makeForkedBranch(trunkMat, 2.35, 0.21, seed + 5);
    forkMain.position.set(0.0, h * 0.48, 0.05);
    forkMain.rotation.z = 0.56;
    forkMain.rotation.y = 0.25;
    g.add(forkMain);

    const forkBack = makeForkedBranch(trunkMat, 2.0, 0.17, seed + 9);
    forkBack.position.set(0.06, h * 0.52, -0.08);
    forkBack.rotation.z = -0.36;
    forkBack.rotation.y = -0.4;
    g.add(forkBack);
  } else {
    const upperFork = makeForkedBranch(trunkMat, 1.35 + rng() * 0.45, rBase * 0.52, seed + 17);
    upperFork.position.set(bendX * 0.18, h * 0.64, 0);
    upperFork.rotation.z = (rng() > 0.5 ? 1 : -1) * (0.40 + rng() * 0.28);
    upperFork.rotation.y = rng() * Math.PI * 2;
    g.add(upperFork);
  }

  // Bare angular dead forked "Y" branches along lower/mid trunk
  const bCount = spec.bareBranchCount ?? 2;
  for (let i = 0; i < bCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const br = makeForkedBranch(trunkMat, 0.68 + rng() * 0.42, 0.062, seed * 3 + i);
    const bt = 0.26 + i * 0.17 + rng() * 0.04;
    const bp = curve.getPointAt(Math.min(0.85, bt));
    br.position.copy(bp);
    br.rotation.z = side * (0.78 + rng() * 0.34);
    br.rotation.y = seed * 1.3 + i * 2.05;
    g.add(br);
  }

  // Build asymmetric cauliflower-lobed crown from 52-118 cohesive leaf-cluster cards!
  const leanX = (rng() - 0.5) * 0.85 * cw;
  const lobes: MacroLobeSpec[] = spec.canopyOnlyOverhang
    ? [
        { center: [-1.85, h * 0.84, 0.45], rx: 1.55, ry: 1.05, rz: 1.35, cards: 22, cardScale: 1.04, subId: 0 },
        { center: [-0.25, h * 0.94, 0.25], rx: 1.85, ry: 1.25, rz: 1.45, cards: 26, cardScale: 1.06, subId: 0 },
        { center: [1.35, h * 0.86, -0.08], rx: 1.65, ry: 1.15, rz: 1.35, cards: 22, cardScale: 1.04, subId: 0 },
        { center: [0.35, h * 0.72, 1.12], rx: 1.35, ry: 0.88, rz: 1.15, cards: 16, cardScale: 1.02, subId: 0 },
        { center: [-1.12, h * 0.76, -0.82], rx: 1.35, ry: 0.92, rz: 1.15, cards: 16, cardScale: 1.02, subId: 0 },
        { center: [2.05, h * 0.96, 0.55], rx: 1.18, ry: 0.88, rz: 1.08, cards: 12, cardScale: 1.0, subId: 0 },
      ]
    : [
        {
          center: [leanX * 0.3, h * (0.94 + rng() * 0.06), 0],
          rx: (1.18 + rng() * 0.26) * cw,
          ry: (0.96 + rng() * 0.24) * cw,
          rz: (1.05 + rng() * 0.20) * cw,
          cards: 18,
          cardScale: 1.12,
          subId: 0,
        },
        {
          center: [(-0.88 - rng() * 0.34) * cw + leanX * 0.5, h * (0.86 + rng() * 0.08), (rng() - 0.5) * 0.5],
          rx: (0.82 + rng() * 0.26) * cw,
          ry: (0.72 + rng() * 0.22) * cw,
          rz: (0.78 + rng() * 0.22) * cw,
          cards: 12,
          cardScale: 1.08,
          subId: 0,
        },
        {
          center: [(0.86 + rng() * 0.34) * cw + leanX * 0.4, h * (0.88 + rng() * 0.09), (rng() - 0.5) * 0.5],
          rx: (0.84 + rng() * 0.26) * cw,
          ry: (0.74 + rng() * 0.20) * cw,
          rz: (0.76 + rng() * 0.22) * cw,
          cards: 12,
          cardScale: 1.08,
          subId: 0,
        },
        {
          center: [(rng() - 0.5) * 0.55 * cw + leanX * 0.4, h * (1.09 + rng() * 0.08), (rng() - 0.5) * 0.4],
          rx: (0.76 + rng() * 0.24) * cw,
          ry: (0.68 + rng() * 0.20) * cw,
          rz: (0.72 + rng() * 0.20) * cw,
          cards: 10,
          cardScale: 1.06,
          subId: 0,
        },
        {
          // Asymmetric lower side puff so silhouette feels genuinely hand-drawn & non-identical
          center: [(rng() > 0.5 ? 1 : -1) * (1.05 + rng() * 0.35) * cw, h * (0.72 + rng() * 0.08), (rng() - 0.5) * 0.6],
          rx: (0.58 + rng() * 0.22) * cw,
          ry: (0.52 + rng() * 0.16) * cw,
          rz: (0.56 + rng() * 0.20) * cw,
          cards: 8,
          cardScale: 1.04,
          subId: 0,
        },
        {
          center: [leanX * 0.2, h * 0.84, (0.64 + rng() * 0.22) * cw],
          rx: (0.68 + rng() * 0.2) * cw,
          ry: (0.58 + rng() * 0.16) * cw,
          rz: (0.62 + rng() * 0.18) * cw,
          cards: 8,
          cardScale: 1.06,
          subId: 0,
        },
      ];

  const cPal = crownPaletteForTier(spec.depthTier);
  const oidBase = nextObjectId();
  nextObjectId();
  nextObjectId();
  nextObjectId();

  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 97 + 13, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, cPal, oidBase, mat.shared, 0.31));
  } else {
    const fallback = mat({
      lit: cPal.lit,
      shadow: cPal.shadow,
      highlight: cPal.highlight,
      importance: 0.30,
      objectId: oidBase,
      detailStyle: 4,
      doubleSide: true,
    });
    for (let i = 0; i < lobes.length; i++) {
      const l = lobes[i];
      const m = new THREE.Mesh(createLeafClumpGeometry(l.rx, seed + i), fallback);
      m.position.set(...l.center);
      g.add(m);
    }
  }

  if (spec.scale) g.scale.setScalar(spec.scale);
  return g;
}

/**
 * Tall dark serrated cypress / conifer silhouette (#296541 / #204f32)
 * packed with 95-115 alpha-tested conifer cluster cards & subtle trunk/sky peeks.
 */
export function buildConiferTree(mat: DioramaMaterialFactory, scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = mat({
    lit: NATURE_PALETTE.trunkLit,
    shadow: NATURE_PALETTE.trunkShadow,
    highlight: '#736f72',
    importance: 0.36,
    objectId: nextObjectId(),
    detailStyle: 10,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.19, 2.2, 8), trunkMat);
  trunk.position.y = 1.05;
  g.add(trunk);

  const pal: CrownCardPalette = {
    deep: '#1e422c',
    shadow: '#285439',
    lit: '#336646',
    highlight: '#447c58',
  };
  const lobes: MacroLobeSpec[] = [
    { center: [0, 1.55, 0], rx: 1.32, ry: 0.88, rz: 1.28, cards: 24, cardScale: 1.02, subId: 0 },
    { center: [0.06, 2.45, -0.04], rx: 1.08, ry: 0.84, rz: 1.04, cards: 22, cardScale: 1.0, subId: 0 },
    { center: [-0.08, 3.32, 0.06], rx: 0.86, ry: 0.78, rz: 0.82, cards: 18, cardScale: 0.98, subId: 0 },
    { center: [0.04, 4.18, -0.02], rx: 0.56, ry: 0.72, rz: 0.54, cards: 14, cardScale: 0.96, subId: 0 },
  ];

  const oidBase = nextObjectId();
  nextObjectId();
  nextObjectId();
  nextObjectId();

  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 101 + 7, [7, 8, 7, 8, 0, 2, 5]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.30));
  } else {
    const fallback = mat({ lit: pal.lit, shadow: pal.shadow, importance: 0.30, objectId: oidBase, detailStyle: 4 });
    lobes.forEach((l, i) => {
      const m = new THREE.Mesh(createLeafClumpGeometry(l.rx, seed + i), fallback);
      m.position.set(...l.center);
      g.add(m);
    });
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Lush asymmetric foreground scalloped bush (50-72 alpha-tested leaf-cluster cards).
 */
export function buildForegroundBush(mat: DioramaMaterialFactory, scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const rng = createRng(seed * 59 + 3);
  const pal: CrownCardPalette = {
    deep: '#234a33',
    shadow: '#2e5d40',
    lit: '#3a704c',
    highlight: '#4a845c',
  };

  const lobes: MacroLobeSpec[] = [
    { center: [0, 0.62, 0], rx: 0.86 + rng() * 0.16, ry: 0.68, rz: 0.78, cards: 16, cardScale: 1.04, subId: 0 },
    { center: [-0.62, 0.46, 0.16], rx: 0.58 + rng() * 0.14, ry: 0.52, rz: 0.56, cards: 12, cardScale: 1.02, subId: 0 },
    { center: [0.58, 0.44, -0.12], rx: 0.56 + rng() * 0.14, ry: 0.48, rz: 0.52, cards: 12, cardScale: 1.02, subId: 0 },
    { center: [(rng() - 0.5) * 0.25, 1.02, -0.06], rx: 0.52, ry: 0.46, rz: 0.48, cards: 10, cardScale: 1.0, subId: 0 },
  ];

  const oidBase = nextObjectId();
  nextObjectId();
  nextObjectId();
  nextObjectId();

  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 83 + 5, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.31));
  } else {
    const fallback = mat({ lit: pal.lit, shadow: pal.shadow, importance: 0.31, objectId: oidBase, detailStyle: 4 });
    lobes.forEach((l, i) => {
      const m = new THREE.Mesh(createLeafClumpGeometry(l.rx, seed + i), fallback);
      m.position.set(...l.center);
      g.add(m);
    });
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Olive-taupe flat planar rock — redirects to Phase 1E half-space clipped RockBuilder!
 */
export function buildPlanarOliveRock(
  mat: DioramaMaterialFactory,
  rx: number,
  ry: number,
  rz: number,
  seed = 1,
): THREE.Mesh {
  return buildPlanarBoulder(mat, { rx, ry, rz, tone: 'olive', seed, variant: 'boulder' });
}

/**
 * Giant monumental cut tree stump matching ref_nature frame_0061:
 *   - Wide sweeping flared root-buttress base (NOT a dark faceted cone!)
 *   - Warm taupe-grey bark (#8a8280 / #6e6866) with soft dark cloudy brush smudges (detailStyle 13)
 *   - Continuous irregular stepped back bark lip wall rising where the small grey owl perches
 *   - Forward-tilted #cfd0bc heartwood top with 5-6 loose polygonal concentric rings (detailStyle 9)
 */
export function buildGiantStump(mat: DioramaMaterialFactory): THREE.Group {
  const g = new THREE.Group();
  const barkMat = mat({
    lit: '#8a8280',
    shadow: '#6e6866',
    highlight: '#968e8b',
    importance: 0.44,
    objectId: nextObjectId(),
    detailStyle: 13, // Warm taupe-grey + soft dark painterly brush smudges + sparse angular cracks!
    objTerminatorWarp: 0.16,
  });
  const topMat = mat({
    lit: '#cfd0bc',
    shadow: '#b6b8a4',
    importance: 0.42,
    objectId: nextObjectId(),
    detailStyle: 9, // 5-6 big loose slightly polygonal concentric growth rings!
    objTerminatorWarp: 0.14,
  });

  // Sweeping wide flared truncated 6-buttress trunk base (shorter & wider matching frame_0061!)
  const h = 1.48;
  const baseGeo = new THREE.CylinderGeometry(1.38, 2.28, h, 28, 8);
  const pos = baseGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = Math.max(0, Math.min(1, (y + h * 0.5) / h));
    const ang = Math.atan2(z, x);

    // Wide organic root flares spreading near ground + gentle curved waist above
    const flare = Math.pow(Math.max(0, 1 - u), 2.0) * (0.30 + 0.16 * Math.sin(ang * 5.0 + 0.7));
    const waist = 1.0 + 0.05 * Math.sin(ang * 3.0 - 0.5) - Math.sin(u * Math.PI) * 0.05;
    const nx = x * (waist + flare);
    const nz = z * (waist + flare);

    // Strongly forward-tilted cut rim so the pale spiral-ring ellipse faces the viewer clearly!
    let py = y;
    if (u > 0.50) {
      const topMix = (u - 0.50) / 0.50;
      const tiltSlope = -(z / 1.42) * 0.58;
      const backPeak = Math.exp(-Math.pow(ang + Math.PI * 0.5, 2) * 3.2) * 0.24;
      const sideTab = Math.exp(-Math.pow(ang - Math.PI * 0.92, 2) * 6.0) * 0.18;
      py += (tiltSlope + backPeak + sideTab) * topMix;
    }
    pos.setXYZ(i, nx, py, nz);
  }
  pos.needsUpdate = true;
  baseGeo.computeVertexNormals();
  const barkBody = new THREE.Mesh(baseGeo, barkMat);
  barkBody.position.y = h * 0.5 - 0.08;
  g.add(barkBody);

  // Continuous low curved bark lip crest wrapping back-left/back-center behind heartwood
  const lipGeo = new THREE.TorusGeometry(1.36, 0.13, 7, 18, Math.PI * 1.15);
  const lp = lipGeo.getAttribute('position');
  for (let i = 0; i < lp.count; i++) {
    const lx = lp.getX(i);
    const ly = lp.getY(i);
    const lz = lp.getZ(i);
    const a = Math.atan2(ly, lx);
    const peak = Math.sin(Math.max(0, Math.min(Math.PI, a))) * 0.24;
    lp.setXYZ(i, lx, ly + peak * 0.4, lz * 1.35);
  }
  lp.needsUpdate = true;
  lipGeo.computeVertexNormals();
  const lip = new THREE.Mesh(lipGeo, barkMat);
  lip.position.set(0, 1.50, -0.22);
  lip.rotation.x = Math.PI * 0.5 + 0.42;
  lip.rotation.z = -0.06;
  g.add(lip);

  // Strongly forward-tilted irregular pale heartwood cap (#cfd0bc) with 5-6 big loose rings!
  const capGeo = new THREE.CylinderGeometry(1.36, 1.38, 0.12, 28);
  const cp = capGeo.getAttribute('position');
  for (let i = 0; i < cp.count; i++) {
    const cx = cp.getX(i);
    const cy = cp.getY(i);
    const cz = cp.getZ(i);
    const ang = Math.atan2(cz, cx);
    const wobble = 1.0 + Math.sin(ang * 5.0 - 0.6) * 0.055 + Math.cos(ang * 3.0 + 0.4) * 0.04;
    cp.setXYZ(i, cx * wobble, cy, cz * wobble);
  }
  cp.needsUpdate = true;
  capGeo.computeVertexNormals();
  const topCap = new THREE.Mesh(capGeo, topMat);
  topCap.position.set(0.02, 1.36, 0.06);
  topCap.rotation.x = 0.44;
  topCap.rotation.z = 0.04;
  g.add(topCap);

  return g;
}

/** Fallen forked charcoal "Y" dead branch resting on grass/path edges. */
export function buildFallenBranch(mat: DioramaMaterialFactory, scale = 1): THREE.Group {
  const barkMat = mat({
    lit: NATURE_PALETTE.trunkLit,
    shadow: NATURE_PALETTE.trunkShadow,
    highlight: '#736f72',
    importance: 0.34,
    objectId: nextObjectId(),
    detailStyle: 10,
  });
  const br = makeForkedBranch(barkMat, 0.98, 0.058, 37);
  br.rotation.x = Math.PI * 0.48;
  br.rotation.z = 0.35;
  br.position.y = 0.05;
  br.scale.setScalar(scale);
  return br;
}

/** Dramatic foreground bare dead forked charcoal trunk (ref_nature frame_0211 left anchor). */
export function buildBareForkedTrunk(mat: DioramaMaterialFactory, height = 5.2, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const barkMat = mat({
    lit: NATURE_PALETTE.trunkLit,
    shadow: NATURE_PALETTE.trunkShadow,
    highlight: '#736f72',
    importance: 0.38,
    objectId: nextObjectId(),
    detailStyle: 10,
  });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(-0.08, height * 0.35, 0.06),
    new THREE.Vector3(0.06, height * 0.72, -0.04),
    new THREE.Vector3(-0.04, height, 0.02),
  ]);
  g.add(new THREE.Mesh(createTaperedTrunkGeometry(curve, 0.16, 0.09, 8, 12, seed), barkMat));

  // Upper dramatic downward-angled broken forks
  const f1 = makeForkedBranch(barkMat, 1.35, 0.08, seed + 2);
  f1.position.set(0.02, height * 0.76, 0);
  f1.rotation.z = -1.65;
  f1.rotation.y = 0.35;
  g.add(f1);

  const f2 = makeForkedBranch(barkMat, 1.05, 0.065, seed + 5);
  f2.position.set(-0.06, height * 0.34, 0.04);
  f2.rotation.z = 1.95;
  f2.rotation.y = -0.25;
  g.add(f2);
  return g;
}

/** Small 3D accent cluster (kept minimal because instanced GroundDetailAtlas handles lush flora!). */
export function buildEdgeDetailCluster(mat: DioramaMaterialFactory, scale = 1, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const pebbleMat = mat({
    lit: NATURE_PALETTE.pebbleCream,
    shadow: NATURE_PALETTE.sandPathShadow,
    importance: 0.32,
    objectId: nextObjectId(),
  });
  const p1 = new THREE.Mesh(createPlanarRockGeometry(0.09, 0.032, 0.068, seed), pebbleMat);
  p1.position.set(0.14, 0.02, 0.08);
  g.add(p1);
  g.scale.setScalar(scale);
  return g;
}

export type AccentSpecies = 'marigold' | 'poppy' | 'sunflower' | 'lavender' | 'tulip' | 'hydrangea';

/** Delegates to FlowerBuilder so forest scenes share the exact 12-species style! */
export function buildAccentFlower(
  mat: DioramaMaterialFactory,
  species: AccentSpecies,
  scale = 1,
  seed = 1,
): THREE.Group {
  return buildFlowerSpecies(mat, species as FlowerSpecies, scale, seed);
}

/**
 * Graceful curved bonsai pine (ref_02 right edge!) & rounded leafy garden tree,
 * both built with volumetric alpha-tested hand-drawn leaf-cluster card pads!
 */
export function buildLeafClumpTree(
  mat: DioramaMaterialFactory,
  spec: { style: 'round' | 'bonsai'; scale?: number; seed?: number },
): THREE.Group {
  const seed = spec.seed ?? 1;
  if (spec.style === 'round') {
    return buildForestTree(mat, {
      depthTier: 'mid',
      height: 4.3,
      crownWidth: 1.02,
      bareBranchCount: 1,
      scale: spec.scale,
      seed,
    });
  }

  // Graceful S-curved bonsai pine (ref_02 signature!)
  const g = new THREE.Group();
  const trunkMat = mat({
    lit: NATURE_PALETTE.trunkLit,
    shadow: NATURE_PALETTE.trunkShadow,
    highlight: '#736f72',
    importance: 0.40,
    objectId: nextObjectId(),
    detailStyle: 10,
  });

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.05, 0),
    new THREE.Vector3(-0.35, 1.35, 0.08),
    new THREE.Vector3(0.45, 2.75, -0.06),
    new THREE.Vector3(0.18, 4.15, 0.05),
    new THREE.Vector3(0.55, 5.25, -0.02),
  ]);
  g.add(new THREE.Mesh(createTaperedTrunkGeometry(curve, 0.22, 0.085, 9, 14, seed), trunkMat));

  // Expressive forked side limbs carrying flat-bottomed cauliflower pads
  const limbL = makeForkedBranch(trunkMat, 1.25, 0.085, seed + 3);
  limbL.position.set(0.32, 3.35, 0.0);
  limbL.rotation.z = 1.08;
  g.add(limbL);

  const limbLow = makeForkedBranch(trunkMat, 0.72, 0.06, seed + 7);
  limbLow.position.set(0.22, 2.15, 0.02);
  limbLow.rotation.z = 1.15;
  g.add(limbLow);

  const pal: CrownCardPalette = {
    deep: '#244d35',
    shadow: '#2f6142',
    lit: '#3b734e',
    highlight: '#4d8a60',
  };
  const lobes: MacroLobeSpec[] = [
    { center: [-0.88, 3.85, 0.08], rx: 0.96, ry: 0.62, rz: 0.84, cards: 20, cardScale: 1.0, subId: 0 },
    { center: [0.55, 5.28, -0.04], rx: 1.28, ry: 0.76, rz: 1.02, cards: 24, cardScale: 1.02, subId: 0 },
    { center: [1.35, 4.35, 0.14], rx: 0.78, ry: 0.54, rz: 0.72, cards: 14, cardScale: 0.98, subId: 0 },
    { center: [-0.15, 4.65, -0.35], rx: 0.66, ry: 0.48, rz: 0.62, cards: 12, cardScale: 0.98, subId: 0 },
  ];

  const oidBase = nextObjectId();
  nextObjectId();
  nextObjectId();
  nextObjectId();

  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 89 + 19, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.31));
  }
  if (spec.scale) g.scale.setScalar(spec.scale);
  return g;
}

/** Backward-compatible grass tuft helper. */
export function buildGrassTuftCluster(mat: DioramaMaterialFactory, scale = 1): THREE.Group {
  return buildEdgeDetailCluster(mat, scale, 1);
}

/** Original chunky ceramic Garden Owl Statue (hill & stump cameo). */
export function buildGardenOwlStatue(mat: DioramaMaterialFactory, stumpGrey = false): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = mat({
    lit: stumpGrey ? '#90938e' : '#f2f0e4',
    shadow: stumpGrey ? '#686b66' : '#aeb8b0',
    highlight: stumpGrey ? '#a6a9a3' : '#fbfaf2',
    importance: 0.78,
    objectId: nextObjectId(),
    objTerminatorWarp: 0.18,
  });
  const slateWingMat = mat({
    lit: stumpGrey ? '#6f736e' : '#7a8078',
    shadow: '#4d524c',
    importance: 0.65,
    objectId: nextObjectId(),
  });
  const faceMat = mat({
    lit: '#f4f2e8',
    shadow: '#c8cac0',
    importance: 0.45,
    objectId: nextObjectId(),
  });
  const mustardMat = mat({
    lit: PALETTE.accentMustard,
    shadow: '#c08c3b',
    importance: 0.70,
    objectId: nextObjectId(),
  });
  const eyeMat = mat({
    lit: PALETTE.inkDeep,
    shadow: PALETTE.inkDeep,
    importance: 0.40,
    objectId: nextObjectId(),
    receiveShadow: false,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.30, 14, 10), bodyMat);
  body.scale.set(0.96, 1.18, 0.88);
  body.position.y = 0.34;
  g.add(body);

  if (stumpGrey) {
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 9), faceMat);
    face.scale.set(1.12, 0.92, 0.42);
    face.position.set(0, 0.45, 0.21);
    g.add(face);
  }

  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), slateWingMat);
    wing.scale.set(0.48, 1.22, 0.78);
    wing.position.set(s * 0.25, 0.28, 0.02);
    wing.rotation.z = s * 0.22;
    g.add(wing);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), eyeMat);
    eye.position.set(s * 0.10, 0.46, 0.24);
    g.add(eye);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.14), mustardMat);
    foot.position.set(s * 0.11, 0.03, 0.08);
    g.add(foot);
  }
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 5), mustardMat);
  beak.rotation.x = Math.PI * 0.55;
  beak.position.set(0, 0.39, 0.28);
  g.add(beak);
  return g;
}

/**
 * Broad rounded countryside Orchard Tree (apple / pear) with rich 4-green interlocking
 * crown & occasional tiny saturated fruit dots.
 */
export function buildOrchardTree(
  mat: DioramaMaterialFactory,
  spec: { fruit?: 'apple' | 'pear' | 'none'; scale?: number; seed?: number } = {},
): THREE.Group {
  const seed = spec.seed ?? 1;
  const rng = createRng(seed * 83 + 17);
  const g = new THREE.Group();
  const h = 3.6 + rng() * 0.9;

  const trunkMat = mat({
    lit: NATURE_PALETTE.trunkLit,
    shadow: NATURE_PALETTE.trunkShadow,
    highlight: '#736f72',
    importance: 0.38,
    objectId: nextObjectId(),
    detailStyle: 10,
    objTerminatorWarp: 0.14,
  });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.06, 0),
    new THREE.Vector3((rng() - 0.5) * 0.26, h * 0.35, (rng() - 0.5) * 0.18),
    new THREE.Vector3((rng() - 0.5) * 0.22, h * 0.65, (rng() - 0.5) * 0.16),
  ]);
  g.add(new THREE.Mesh(createTaperedTrunkGeometry(curve, 0.22, 0.11, 9, 10, seed), trunkMat));

  const fork = makeForkedBranch(trunkMat, 1.05, 0.095, seed + 7);
  fork.position.set(0, h * 0.52, 0);
  fork.rotation.z = (rng() > 0.5 ? 1 : -1) * 0.52;
  g.add(fork);

  const pal: CrownCardPalette = {
    deep: '#2d6243',
    shadow: '#397550',
    lit: '#4b8a60',
    highlight: '#65a879',
  };
  const lobes: MacroLobeSpec[] = [
    { center: [0, h * 0.86, 0], rx: 1.55, ry: 1.05, rz: 1.42, cards: 22, cardScale: 1.08, subId: 0 },
    { center: [-1.05, h * 0.78, 0.18], rx: 0.98, ry: 0.78, rz: 0.92, cards: 14, cardScale: 1.04, subId: 0 },
    { center: [1.02, h * 0.80, -0.14], rx: 1.02, ry: 0.82, rz: 0.88, cards: 14, cardScale: 1.04, subId: 0 },
    { center: [0.12, h * 1.06, -0.18], rx: 0.92, ry: 0.72, rz: 0.86, cards: 12, cardScale: 1.02, subId: 0 },
  ];
  const oidBase = nextObjectId();
  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 103 + 5, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.28));
  }

  // Subtle sparse fruit accents (4 small dots peeking near lower outer rim)
  if (spec.fruit && spec.fruit !== 'none') {
    const fMat = mat({
      lit: spec.fruit === 'apple' ? '#c9564e' : '#dbc452',
      shadow: spec.fruit === 'apple' ? '#8c3534' : '#9e892e',
      importance: 0.36,
      objectId: nextObjectId(),
      semanticClass: 'flower',
      receiveShadow: false,
    });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + rng() * 0.55;
      const r = 1.24 + rng() * 0.34;
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.078, 7, 6), fMat);
      dot.position.set(Math.cos(a) * r, h * (0.64 + rng() * 0.16), Math.sin(a) * r * 0.82 + 0.32);
      g.add(dot);
    }
  }

  if (spec.scale) g.scale.setScalar(spec.scale);
  return g;
}

/**
 * Dense scalloped countryside Hedgerow segment with deeper shadow base & minty lit top.
 */
export function buildHedgerow(
  mat: DioramaMaterialFactory,
  spec: { length?: number; height?: number; depth?: number; seed?: number } = {},
): THREE.Group {
  const len = spec.length ?? 6.2;
  const h = spec.height ?? 1.55;
  const d = spec.depth ?? 1.15;
  const seed = spec.seed ?? 1;
  const rng = createRng(seed * 71 + 19);
  const g = new THREE.Group();

  const count = Math.max(4, Math.round(len / 1.05));
  const lobes: MacroLobeSpec[] = [];
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) - 0.5 : 0;
    lobes.push({
      center: [u * len, h * (0.46 + rng() * 0.20), (rng() - 0.5) * 0.24],
      rx: 0.82 + rng() * 0.26,
      ry: h * (0.48 + rng() * 0.14),
      rz: d * (0.56 + rng() * 0.18),
      cards: 14,
      cardScale: 1.06,
      subId: 0,
    });
  }

  const pal: CrownCardPalette = {
    deep: '#2a5c3e',
    shadow: '#366f4b',
    lit: '#468259',
    highlight: '#5fa072',
  };
  const oidBase = nextObjectId();
  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 61 + 3, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.28));
  }
  return g;
}

/**
 * Graceful leaning waterside Alder / Willow tree with drooping light-sage foliage clusters.
 */
export function buildWillowTree(
  mat: DioramaMaterialFactory,
  spec: { lean?: number; scale?: number; seed?: number } = {},
): THREE.Group {
  const seed = spec.seed ?? 1;
  const lean = spec.lean ?? 0.95;
  const g = new THREE.Group();
  const h = 4.6;

  const trunkMat = mat({
    lit: '#63605d',
    shadow: '#454442',
    highlight: '#787470',
    importance: 0.38,
    objectId: nextObjectId(),
    detailStyle: 10,
  });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(lean * 0.28, h * 0.35, 0.08),
    new THREE.Vector3(lean * 0.72, h * 0.70, 0.16),
    new THREE.Vector3(lean * 1.15, h * 0.94, 0.10),
  ]);
  g.add(new THREE.Mesh(createTaperedTrunkGeometry(curve, 0.24, 0.10, 9, 12, seed), trunkMat));

  const pal: CrownCardPalette = {
    deep: '#29573c',
    shadow: '#346b48',
    lit: '#448058',
    highlight: '#5a996d',
  };
  const lobes: MacroLobeSpec[] = [
    { center: [lean * 1.05, h * 0.92, 0.10], rx: 1.55, ry: 0.95, rz: 1.25, cards: 22, cardScale: 1.06, subId: 0 },
    { center: [lean * 0.42, h * 0.76, -0.18], rx: 1.12, ry: 0.92, rz: 0.98, cards: 16, cardScale: 1.04, subId: 0 },
    { center: [lean * 1.72, h * 0.72, 0.32], rx: 0.95, ry: 1.12, rz: 0.92, cards: 16, cardScale: 1.04, subId: 0 },
    { center: [lean * 1.52, h * 0.46, 0.36], rx: 0.68, ry: 0.88, rz: 0.68, cards: 12, cardScale: 1.02, subId: 0 },
  ];
  const oidBase = nextObjectId();
  if (mat.shared) {
    const cards = generateCrownCardsFromLobes(lobes, seed * 89 + 29, [0, 1, 2, 3, 4, 5, 6]);
    g.add(createFoliageCardCloud(cards, pal, oidBase, mat.shared, 0.28));
  }
  if (spec.scale) g.scale.setScalar(spec.scale);
  return g;
}

/**
 * Upright 3D Reed / Cattail clump using slender 2-tone veined leaves (detailStyle=15)
 * with warm brown seed tips for stream banks & pond edges.
 */
export function buildReedClump(
  mat: DioramaMaterialFactory,
  spec: { count?: number; height?: number; seed?: number } = {},
): THREE.Group {
  const seed = spec.seed ?? 1;
  const count = spec.count ?? 7;
  const baseH = spec.height ?? 1.12;
  const rng = createRng(seed * 47 + 11);
  const g = new THREE.Group();

  const stalkMat = mat({
    lit: '#4e8f5f',
    shadow: '#2f613d',
    importance: 0.36,
    objectId: nextObjectId(),
  });
  const tipMat = mat({
    lit: '#7d563c',
    shadow: '#523828',
    importance: 0.38,
    objectId: nextObjectId(),
  });

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rng() * 0.45;
    const r = rng() * 0.24;
    const h = baseH * (0.72 + rng() * 0.45);
    const blade = buildTwoToneLeafMesh(mat, 0.085, h, seed * 13 + i);
    blade.position.set(Math.cos(a) * r, -0.02, Math.sin(a) * r);
    blade.rotation.set((rng() - 0.5) * 0.26, a, (rng() - 0.5) * 0.26);
    g.add(blade);

    if (i % 3 === 0) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, h * 1.15, 5), stalkMat);
      stalk.position.set(Math.cos(a) * r * 0.85, h * 0.56, Math.sin(a) * r * 0.85);
      stalk.rotation.z = (rng() - 0.5) * 0.16;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 6), tipMat);
      head.position.set(stalk.position.x - Math.sin(stalk.rotation.z) * (h * 0.52), h * 1.04, stalk.position.z);
      head.rotation.z = stalk.rotation.z;
      g.add(stalk, head);
    }
  }
  return g;
}
