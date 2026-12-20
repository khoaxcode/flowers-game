import * as THREE from 'three';
import { FLOWER_PALETTE } from '../../core/styleTokens';
import { type MaterialFactory } from '../../entities/HeroGardener';
import { nextObjectId } from '../CutPaperMaterial';
import { createRng } from './HandInkCanvas';

export type FlowerSpecies = keyof typeof FLOWER_PALETTE;
export type FlowerLod = 'close' | 'mid' | 'far';
export type PetalShapeKind = 'oval' | 'pointed' | 'cupped' | 'bell' | 'ruffled' | 'spike' | 'cluster';
export type LeafTypeKind = 'slender' | 'paired' | 'rosette' | 'twig';

export interface FlowerSpeciesDef {
  id: FlowerSpecies;
  label: string;
  petalCount: number;
  petalShape: PetalShapeKind;
  petalColor: string;
  petalUnderside: string;
  centerColor: string;
  centerHighlight: string;
  height: number;
  bloomScale: number;
  leafType: LeafTypeKind;
  rarity: 'common' | 'uncommon' | 'rare';
}

/**
 * Extensible data-driven registry of 14 original countryside flower species.
 * Adding a new species requires only one entry here + palette entry.
 */
export const FLOWER_SPECIES_DEFS: Record<FlowerSpecies, FlowerSpeciesDef> = {
  daisy: {
    id: 'daisy',
    label: 'Meadow Daisy',
    petalCount: 10,
    petalShape: 'oval',
    petalColor: FLOWER_PALETTE.daisy.primary,
    petalUnderside: FLOWER_PALETTE.daisy.shade,
    centerColor: FLOWER_PALETTE.daisy.center,
    centerHighlight: '#fff6b8',
    height: 0.42,
    bloomScale: 1.0,
    leafType: 'rosette',
    rarity: 'common',
  },
  tulip: {
    id: 'tulip',
    label: 'Cottage Tulip',
    petalCount: 6,
    petalShape: 'cupped',
    petalColor: FLOWER_PALETTE.tulip.primary,
    petalUnderside: FLOWER_PALETTE.tulip.shade,
    centerColor: '#3a2b28',
    centerHighlight: '#e8c456',
    height: 0.48,
    bloomScale: 1.0,
    leafType: 'slender',
    rarity: 'common',
  },
  sunflower: {
    id: 'sunflower',
    label: 'Village Sunflower',
    petalCount: 14,
    petalShape: 'pointed',
    petalColor: FLOWER_PALETTE.sunflower.primary,
    petalUnderside: FLOWER_PALETTE.sunflower.shade,
    centerColor: FLOWER_PALETTE.sunflower.center,
    centerHighlight: '#96704b',
    height: 0.80,
    bloomScale: 1.28,
    leafType: 'paired',
    rarity: 'common',
  },
  rose: {
    id: 'rose',
    label: 'Briar Rose',
    petalCount: 11,
    petalShape: 'ruffled',
    petalColor: FLOWER_PALETTE.rose.primary,
    petalUnderside: FLOWER_PALETTE.rose.shade,
    centerColor: '#8f3038',
    centerHighlight: '#d97a82',
    height: 0.50,
    bloomScale: 1.02,
    leafType: 'paired',
    rarity: 'uncommon',
  },
  lavender: {
    id: 'lavender',
    label: 'Field Lavender',
    petalCount: 12,
    petalShape: 'spike',
    petalColor: FLOWER_PALETTE.lavender.primary,
    petalUnderside: FLOWER_PALETTE.lavender.shade,
    centerColor: '#6f5d96',
    centerHighlight: '#b8a8de',
    height: 0.54,
    bloomScale: 0.96,
    leafType: 'slender',
    rarity: 'common',
  },
  lily: {
    id: 'lily',
    label: 'Stream Lily',
    petalCount: 6,
    petalShape: 'pointed',
    petalColor: FLOWER_PALETTE.lily.primary,
    petalUnderside: FLOWER_PALETTE.lily.shade,
    centerColor: FLOWER_PALETTE.lily.center,
    centerHighlight: '#faf2be',
    height: 0.56,
    bloomScale: 1.12,
    leafType: 'slender',
    rarity: 'uncommon',
  },
  cherryBlossom: {
    id: 'cherryBlossom',
    label: 'Orchard Blossom',
    petalCount: 5,
    petalShape: 'oval',
    petalColor: FLOWER_PALETTE.cherryBlossom.primary,
    petalUnderside: FLOWER_PALETTE.cherryBlossom.shade,
    centerColor: FLOWER_PALETTE.cherryBlossom.center,
    centerHighlight: '#fce6ec',
    height: 0.58,
    bloomScale: 0.95,
    leafType: 'twig',
    rarity: 'rare',
  },
  poppy: {
    id: 'poppy',
    label: 'Field Poppy',
    petalCount: 4,
    petalShape: 'cupped',
    petalColor: FLOWER_PALETTE.poppy.primary,
    petalUnderside: FLOWER_PALETTE.poppy.shade,
    centerColor: FLOWER_PALETTE.poppy.center,
    centerHighlight: '#6b7578',
    height: 0.46,
    bloomScale: 1.08,
    leafType: 'paired',
    rarity: 'uncommon',
  },
  hydrangea: {
    id: 'hydrangea',
    label: 'Blue Hydrangea',
    petalCount: 11,
    petalShape: 'cluster',
    petalColor: FLOWER_PALETTE.hydrangea.primary,
    petalUnderside: FLOWER_PALETTE.hydrangea.shade,
    centerColor: '#8dc4d9',
    centerHighlight: '#e8f4f7',
    height: 0.52,
    bloomScale: 1.12,
    leafType: 'paired',
    rarity: 'rare',
  },
  cosmos: {
    id: 'cosmos',
    label: 'Pink Cosmos',
    petalCount: 8,
    petalShape: 'oval',
    petalColor: FLOWER_PALETTE.cosmos.primary,
    petalUnderside: FLOWER_PALETTE.cosmos.shade,
    centerColor: FLOWER_PALETTE.cosmos.center,
    centerHighlight: '#fff6b8',
    height: 0.58,
    bloomScale: 1.04,
    leafType: 'slender',
    rarity: 'uncommon',
  },
  marigold: {
    id: 'marigold',
    label: 'Cottage Marigold',
    petalCount: 12,
    petalShape: 'ruffled',
    petalColor: FLOWER_PALETTE.marigold.primary,
    petalUnderside: FLOWER_PALETTE.marigold.shade,
    centerColor: FLOWER_PALETTE.marigold.center,
    centerHighlight: '#f2b85c',
    height: 0.40,
    bloomScale: 0.98,
    leafType: 'paired',
    rarity: 'common',
  },
  peony: {
    id: 'peony',
    label: 'Garden Peony',
    petalCount: 12,
    petalShape: 'ruffled',
    petalColor: FLOWER_PALETTE.peony.primary,
    petalUnderside: FLOWER_PALETTE.peony.shade,
    centerColor: FLOWER_PALETTE.peony.center,
    centerHighlight: '#fff7c7',
    height: 0.48,
    bloomScale: 1.10,
    leafType: 'paired',
    rarity: 'rare',
  },
  bluebell: {
    id: 'bluebell',
    label: 'Woodland Bluebell',
    petalCount: 6,
    petalShape: 'bell',
    petalColor: FLOWER_PALETTE.bluebell.primary,
    petalUnderside: FLOWER_PALETTE.bluebell.shade,
    centerColor: FLOWER_PALETTE.bluebell.center,
    centerHighlight: '#f7f7ee',
    height: 0.48,
    bloomScale: 0.94,
    leafType: 'slender',
    rarity: 'uncommon',
  },
  buttercup: {
    id: 'buttercup',
    label: 'Meadow Buttercup',
    petalCount: 5,
    petalShape: 'cupped',
    petalColor: FLOWER_PALETTE.buttercup.primary,
    petalUnderside: FLOWER_PALETTE.buttercup.shade,
    centerColor: FLOWER_PALETTE.buttercup.center,
    centerHighlight: '#fff4a3',
    height: 0.36,
    bloomScale: 0.92,
    leafType: 'rosette',
    rarity: 'common',
  },
};

export const ALL_FLOWER_SPECIES: FlowerSpecies[] = Object.keys(FLOWER_SPECIES_DEFS) as FlowerSpecies[];

/**
 * Slender pointed arching leaf geometry following ref_walk ~8s rules:
 *   - Slender pointed lance profile, graceful outward S-curve arch & gentle drooping tip
 *   - Subtle central fold along x=0 so drawn central vein sits right in the leaf valley
 *   - UV.x across leaf width (0..1) for crisp 2-tone split & drawn central vein (detailStyle=15)
 */
function createSlenderLeafGeometry(
  width: number,
  length: number,
  seed: number,
  arch = 0.42,
): THREE.BufferGeometry {
  const rng = createRng(seed * 73 + 5);
  const geo = new THREE.PlaneGeometry(width, length, 4, 8);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const twist = (rng() - 0.5) * 0.12;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const v = Math.max(0, Math.min(1, uv.getY(i)));
    // Organic pointed lance profile tapering smoothly into a crisp tip
    const profile = Math.sin(Math.pow(v, 0.62) * Math.PI) * 1.14;
    x *= Math.max(0.03, profile);
    // Graceful outward S-curve arc + gentle tip droop (never stiff upright agave spike!)
    const archZ =
      Math.pow(v, 1.55) * length * arch +
      Math.sin(v * Math.PI) * length * 0.08 -
      Math.abs(x) * 0.18;
    const droopY = y - Math.pow(v, 2.35) * length * arch * 0.36;
    const tx = x + Math.sin(v * Math.PI) * twist * length * 0.25;
    pos.setXYZ(i, tx, droopY, archZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Reusable 2-tone pointed leaf mesh (ref_walk ~8s):
 *   - Flat TWO-tone fill (lighter top, darker lower half) + drawn central vein (detailStyle=15)
 *   - Distinct objectId + importance=0.36 so overlapping leaves ALWAYS get a thin dark green-grey outline between!
 */
export function buildTwoToneLeafMesh(
  mat: MaterialFactory,
  width: number,
  length: number,
  seed: number,
  arch = 0.42,
): THREE.Mesh {
  const leafMat = mat({
    lit: '#58a86b',
    shadow: '#387549',
    importance: 0.36, // isLeafOrFlower -> thin steady dark green-grey outline + overlap lines!
    objectId: nextObjectId(),
    semanticClass: 'foliage',
    detailStyle: 15,
    doubleSide: true,
    objTerminatorWarp: 0.04,
  });
  return new THREE.Mesh(createSlenderLeafGeometry(width, length, seed, arch), leafMat);
}

/**
 * Chunky terracotta/stone Potted Plant showcasing 9 overlapping slender gracefully arching
 * 2-tone veined leaves in 2 staggered radial tiers (direct style match for ref_walk.mp4 ~8s!).
 */
export function buildPottedPlant(mat: MaterialFactory, seed = 1, scale = 1): THREE.Group {
  const rng = createRng(seed * 97 + 13);
  const g = new THREE.Group();

  const potMat = mat({
    lit: '#bf7c60',
    shadow: '#824c3a',
    highlight: '#d49679',
    importance: 0.70, // architectural/prop thicker ink!
    objectId: nextObjectId(),
    semanticClass: 'prop',
    objTerminatorWarp: 0.14,
  });
  const soilMat = mat({
    lit: '#5f5046',
    shadow: '#40342d',
    importance: 0.42,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.32, 10), potMat);
  body.position.y = 0.16;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.08, 10), potMat);
  rim.position.y = 0.32;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.03, 10), soilMat);
  soil.position.y = 0.34;
  g.add(body, rim, soil);

  // Inner tier: 3 taller gracefully arching leaves (21-30° outward tilt)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.35 + (rng() - 0.5) * 0.40;
    const r = 0.035 + rng() * 0.025;
    const h = 0.44 + rng() * 0.10;
    const w = 0.14 + rng() * 0.03;
    const lf = buildTwoToneLeafMesh(mat, w, h, seed * 29 + i, 0.38 + rng() * 0.10);
    lf.position.set(Math.sin(a) * r, 0.33, Math.cos(a) * r);
    lf.rotation.order = 'YXZ';
    lf.rotation.y = a;
    lf.rotation.x = 0.36 + rng() * 0.16;
    lf.rotation.z = (rng() - 0.5) * 0.12;
    g.add(lf);
  }

  // Outer tier: 6 wider gently fanning leaves (35-54° outward tilt)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    const r = 0.075 + rng() * 0.045;
    const h = 0.36 + rng() * 0.12;
    const w = 0.15 + rng() * 0.04;
    const lf = buildTwoToneLeafMesh(mat, w, h, seed * 43 + i, 0.48 + rng() * 0.16);
    lf.position.set(Math.sin(a) * r, 0.33, Math.cos(a) * r);
    lf.rotation.order = 'YXZ';
    lf.rotation.y = a;
    lf.rotation.x = 0.62 + rng() * 0.33;
    lf.rotation.z = (rng() - 0.5) * 0.14;
    g.add(lf);
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Simple lobed slightly jagged petal geometry (derived from leaf rules) with asymmetry.
 */
function createHandPetalGeometry(
  width: number,
  length: number,
  seed: number,
  serrate = 0.020,
  cupAmt = 0.028,
  pointed = false,
): THREE.BufferGeometry {
  const rng = createRng(seed);
  const geo = new THREE.PlaneGeometry(width, length, 4, 5);
  geo.translate(0, length * 0.5, 0);
  const pos = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const asym = 0.90 + rng() * 0.20;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    const u = uv.getX(i);
    const v = Math.max(0, Math.min(1, uv.getY(i)));
    const profile = pointed
      ? Math.sin(Math.pow(v, 0.72) * Math.PI) * 1.10
      : Math.sin(Math.pow(v, 0.66) * Math.PI * 0.90) * 1.12 + 0.12;
    x *= Math.max(0.05, profile) * (x > 0 ? asym : 2.0 - asym);
    let notch = 0;
    if (v > 0.80) {
      notch = (Math.sin(u * Math.PI * 5.0 + seed) * 0.5 + (rng() - 0.5)) * serrate;
    }
    const cupZ = -Math.sin(v * Math.PI * 0.80) * cupAmt + Math.abs(x) * 0.10;
    pos.setXYZ(i, x, y + notch, cupZ);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one original flower specimen from FLOWER_SPECIES_DEFS at explicit LOD ('close' | 'mid' | 'far').
 */
export function buildFlowerSpecies(
  mat: MaterialFactory,
  species: FlowerSpecies,
  scale = 1,
  seed = 1,
  includeLeaves = true,
  lod: FlowerLod = 'close',
): THREE.Group {
  const def = FLOWER_SPECIES_DEFS[species];
  const rng = createRng(seed * 149 + species.length * 31);
  const g = new THREE.Group();
  const stemH = def.height * (0.90 + rng() * 0.20);
  const leanX = (rng() - 0.5) * 0.08;
  const leanZ = (rng() - 0.5) * 0.06;

  // FAR LOD: crisp saturated accent dot/rosette + tiny dark center spot (keeps bright accent pop at distance!)
  if (lod === 'far') {
    const dotMat = mat({
      lit: def.petalColor,
      shadow: def.petalUnderside,
      importance: 0.10, // thin dark green-grey rim, zero heavy gray ink mud!
      objectId: nextObjectId(),
      semanticClass: 'flower',
      receiveShadow: false,
    });
    const spotMat = mat({
      lit: '#263831',
      shadow: '#263831',
      importance: 0.10,
      objectId: nextObjectId(),
      semanticClass: 'flower',
      receiveShadow: false,
    });
    const r = 0.145 * def.bloomScale;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), dotMat);
    dot.scale.set(1.15, def.petalShape === 'spike' ? 1.65 : 0.72, 1.15);
    dot.position.set(leanX, stemH * 0.88, leanZ);
    const darkSpot = new THREE.Mesh(new THREE.SphereGeometry(r * 0.36, 6, 4), spotMat);
    darkSpot.position.set(leanX, stemH * 0.88 + r * 0.35, leanZ + r * 0.35);
    g.add(dot, darkSpot);
    g.scale.setScalar(scale);
    return g;
  }

  const stemMat = mat({
    lit: '#4e9963',
    shadow: '#2e633e',
    importance: 0.35,
    objectId: nextObjectId(),
    semanticClass: 'flower',
  });
  const bloomMat = mat({
    lit: def.petalColor,
    shadow: def.petalUnderside,
    highlight: '#fbfaf2',
    accentShadow: def.petalUnderside,
    importance: 0.36,
    objectId: nextObjectId(),
    semanticClass: 'flower',
    detailStyle: 11,
    doubleSide: true,
    objTerminatorWarp: 0.12,
  });
  const centerMat = mat({
    lit: def.centerColor,
    shadow: '#4a321d',
    highlight: def.centerHighlight,
    importance: 0.36,
    objectId: nextObjectId(),
    semanticClass: 'flower',
    detailStyle: 16,
  });

  if (def.leafType === 'twig') {
    const twigMat = mat({
      lit: '#5e5858',
      shadow: '#3f3d3e',
      importance: 0.36,
      objectId: nextObjectId(),
    });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(-0.04, stemH * 0.5, 0.02),
      new THREE.Vector3(0.08, stemH, -0.02),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 5, 0.020, 5, false), twigMat));
  } else {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(leanX * 0.45, stemH * 0.52, leanZ * 0.5),
      new THREE.Vector3(leanX, stemH, leanZ),
    ]);
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(curve, lod === 'close' ? 6 : 4, species === 'sunflower' ? 0.024 : 0.016, 5, false),
        stemMat,
      ),
    );
  }

  // Paired slender 2-tone veined leaves (ref_walk ~8s rule!)
  if (includeLeaves && def.leafType !== 'twig') {
    const leafPairs = lod === 'close' && def.leafType === 'rosette' ? 3 : 2;
    for (let i = 0; i < leafPairs; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lfW = def.leafType === 'slender' ? 0.085 : 0.115;
      const lfL = def.leafType === 'slender' ? 0.30 : 0.22;
      const lf = buildTwoToneLeafMesh(mat, lfW, lfL * (0.86 + rng() * 0.24), seed + i * 11, 0.20);
      lf.position.set(leanX * 0.22, def.leafType === 'slender' ? 0.05 : 0.11 + i * 0.04, leanZ * 0.22);
      lf.rotation.set(
        def.leafType === 'slender' ? -0.32 : -0.82 + (rng() - 0.5) * 0.20,
        side * (1.05 + i * 0.65),
        side * 0.32,
      );
      g.add(lf);
    }
  }

  const head = new THREE.Group();
  head.position.set(leanX, stemH, leanZ);
  head.rotation.set(
    (species === 'sunflower' ? 0.16 : 0.0) + (rng() - 0.5) * 0.22,
    (rng() - 0.5) * 0.5,
    (rng() - 0.5) * 0.22,
  );
  head.scale.setScalar(def.bloomScale);
  g.add(head);

  const count = lod === 'mid' ? Math.max(4, Math.round(def.petalCount * 0.6)) : def.petalCount;

  if (def.petalShape === 'spike') {
    const tiers = lod === 'close' ? 5 : 3;
    for (let t = 0; t < tiers; t++) {
      const y = -0.14 + t * 0.068;
      const florets = t === tiers - 1 ? 3 : 4;
      for (let f = 0; f < florets; f++) {
        const a = (f / florets) * Math.PI * 2 + t * 0.7;
        const bud = new THREE.Mesh(new THREE.SphereGeometry(0.036 - t * 0.002, 6, 5), bloomMat);
        bud.scale.set(0.85, 1.35, 0.85);
        bud.position.set(Math.cos(a) * 0.040, y, Math.sin(a) * 0.040);
        head.add(bud);
      }
    }
  } else if (def.petalShape === 'cluster') {
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const r = 0.088 + rng() * 0.024;
      const f = new THREE.Mesh(
        createHandPetalGeometry(0.085, 0.088, seed + i * 7, 0.014, 0.012, false),
        bloomMat,
      );
      f.position.set(Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r * 0.82, Math.sin(phi) * Math.sin(theta) * r);
      f.lookAt(f.position.clone().multiplyScalar(2));
      head.add(f);
    }
  } else if (def.petalShape === 'bell') {
    const bells = lod === 'close' ? 4 : 2;
    for (let b = 0; b < bells; b++) {
      const bg = new THREE.Group();
      bg.position.set(0.04 + b * 0.04, -0.08 + b * 0.06, (b % 2 === 0 ? 1 : -1) * 0.03);
      bg.rotation.z = -0.65 - b * 0.14;
      const cup = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.115, 6, 1, true), bloomMat);
      cup.position.y = -0.05;
      bg.add(cup);
      head.add(bg);
    }
  } else if (def.petalShape === 'cupped') {
    const isTulip = species === 'tulip';
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.034, 8), centerMat);
    disc.position.y = 0.02;
    head.add(disc);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.16;
      const p = new THREE.Mesh(
        createHandPetalGeometry(isTulip ? 0.115 : 0.148, isTulip ? 0.185 : 0.155, seed + i * 9, 0.018, 0.038, false),
        bloomMat,
      );
      p.position.set(Math.cos(a) * (isTulip ? 0.042 : 0.028), -0.01, Math.sin(a) * (isTulip ? 0.042 : 0.028));
      p.rotation.order = 'YXZ';
      p.rotation.y = -a + Math.PI * 0.5;
      p.rotation.x = isTulip ? 0.24 : 1.05 + (rng() - 0.5) * 0.12;
      head.add(p);
    }
  } else if (def.petalShape === 'ruffled') {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.042, 8), centerMat);
    core.position.y = 0.04;
    head.add(core);
    const rings = lod === 'close' ? 2 : 1;
    for (let ring = 0; ring < rings; ring++) {
      const cnt = Math.max(4, Math.round(count / (ring === 0 ? 2.2 : 1.6)));
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2 + ring * 0.45 + (rng() - 0.5) * 0.14;
        const p = new THREE.Mesh(
          createHandPetalGeometry(ring === 0 ? 0.105 : 0.128, ring === 0 ? 0.132 : 0.158, seed + ring * 19 + i, 0.026, 0.042, false),
          bloomMat,
        );
        p.position.set(Math.cos(a) * (ring === 0 ? 0.036 : 0.064), -0.01, Math.sin(a) * (ring === 0 ? 0.036 : 0.064));
        p.rotation.order = 'YXZ';
        p.rotation.y = -a + Math.PI * 0.5;
        p.rotation.x = ring === 0 ? 0.48 : 0.96;
        head.add(p);
      }
    }
  } else {
    const isPointed = def.petalShape === 'pointed';
    const discR = species === 'sunflower' ? 0.125 : 0.056;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(discR, discR * 0.88, 0.038, 10), centerMat);
    disc.rotation.x = species === 'sunflower' ? Math.PI * 0.42 : 0.0;
    head.add(disc);
    const petalRing = new THREE.Group();
    if (species === 'sunflower') petalRing.rotation.x = Math.PI * 0.42;
    head.add(petalRing);

    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const pw = species === 'sunflower' ? 0.068 : species === 'lily' ? 0.088 : 0.072;
      const pl = species === 'sunflower' ? 0.175 : species === 'lily' ? 0.21 : 0.152;
      const p = new THREE.Mesh(
        createHandPetalGeometry(pw, pl, seed + i * 7, 0.018, 0.022, isPointed),
        bloomMat,
      );
      p.position.set(Math.cos(a) * (discR * 0.72), 0, Math.sin(a) * (discR * 0.72));
      p.rotation.order = 'YXZ';
      p.rotation.y = -a + Math.PI * 0.5;
      p.rotation.x = species === 'lily' ? 0.85 : 1.48 + (rng() - 0.5) * 0.08;
      petalRing.add(p);
    }
  }

  g.scale.setScalar(scale);
  return g;
}

/**
 * Automatic 3-distance LOD flower wrapper (close < 4.5m, mid 4.5..9.5m, far >= 9.5m).
 */
export function buildFlowerWithLOD(
  mat: MaterialFactory,
  species: FlowerSpecies,
  scale = 1,
  seed = 1,
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(buildFlowerSpecies(mat, species, scale, seed, true, 'close'), 0);
  lod.addLevel(buildFlowerSpecies(mat, species, scale, seed, true, 'mid'), 4.5);
  lod.addLevel(buildFlowerSpecies(mat, species, scale, seed, false, 'far'), 9.5);
  return lod;
}

/** Chunky hand-crafted terracotta pot housing a hero flower specimen. */
export function buildTerracottaPot(
  mat: MaterialFactory,
  species: FlowerSpecies = 'peony',
  seed = 1,
): THREE.Group {
  const g = new THREE.Group();
  const clayMat = mat({
    lit: '#c47f62',
    shadow: '#854e3c',
    highlight: '#d6977a',
    importance: 0.70,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    objTerminatorWarp: 0.16,
  });
  const soilMat = mat({
    lit: '#635348',
    shadow: '#42362f',
    importance: 0.42,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.19, 0.36, 12), clayMat);
  body.position.y = 0.18;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.30, 0.09, 12), clayMat);
  rim.position.y = 0.36;
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.04, 12), soilMat);
  soil.position.y = 0.38;
  g.add(body, rim, soil);

  const f1 = buildFlowerSpecies(mat, species, 1.05, seed, true, 'close');
  f1.position.set(0, 0.36, 0);
  const f2 = buildFlowerSpecies(mat, 'daisy', 0.74, seed + 5, true, 'close');
  f2.position.set(0.11, 0.36, 0.07);
  f2.rotation.z = -0.24;
  const f3 = buildFlowerSpecies(mat, 'lavender', 0.76, seed + 9, true, 'close');
  f3.position.set(-0.10, 0.36, -0.05);
  f3.rotation.z = 0.22;
  g.add(f1, f2, f3);
  return g;
}

/** Cottage timber-framed raised garden bed bursting with all 14 species! */
export function buildGardenBed(mat: MaterialFactory, seed = 1): THREE.Group {
  const rng = createRng(seed * 41 + 9);
  const g = new THREE.Group();
  const woodMat = mat({
    lit: '#968c7c',
    shadow: '#635d55',
    highlight: '#a89f8f',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    detailStyle: 1,
    detailScale: 1.8,
    objTerminatorWarp: 0.14,
  });
  const soilMat = mat({
    lit: '#635348',
    shadow: '#42362f',
    importance: 0.38,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.32, 1.24), woodMat);
  frame.position.y = 0.16;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.08, 1.04), soilMat);
  soil.position.y = 0.30;
  g.add(frame, soil);

  for (const [px, pz] of [[-1.54, -0.58], [1.54, -0.58], [-1.54, 0.58], [1.54, 0.58]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.14), woodMat);
    post.position.set(px, 0.21, pz);
    g.add(post);
  }

  ALL_FLOWER_SPECIES.forEach((sp, idx) => {
    const col = idx % 7;
    const row = Math.floor(idx / 7);
    const fx = -1.22 + col * 0.40 + (rng() - 0.5) * 0.06;
    const fz = (row === 0 ? -0.24 : 0.24) + (rng() - 0.5) * 0.06;
    const fl = buildFlowerSpecies(mat, sp, 0.88 + rng() * 0.18, seed + idx * 7, true, 'mid');
    fl.position.set(fx, 0.30, fz);
    g.add(fl);
  });

  return g;
}

/**
 * Hand-wrapped kraft/cream paper Bouquet Preview tied with a mustard ribbon
 * (zero cone poke-through; collar 2-tone leaves tucked cleanly at top cuff rim!).
 */
export function buildFlowerBouquet(mat: MaterialFactory, seed = 1): THREE.Group {
  const g = new THREE.Group();
  const wrapMat = mat({
    lit: '#eae3ce',
    shadow: '#b3ae98',
    highlight: '#f5f1e3',
    importance: 0.70,
    objectId: nextObjectId(),
    semanticClass: 'prop',
    doubleSide: true,
    objTerminatorWarp: 0.14,
  });
  const ribbonMat = mat({
    lit: '#ead45f',
    shadow: '#b59437',
    importance: 0.64,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.11, 0.56, 9, 1, true), wrapMat);
  cone.position.y = 0.28;
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.33, 0.18, 9, 1, true), wrapMat);
  cuff.position.y = 0.56;
  const tie = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.08, 10), ribbonMat);
  tie.position.y = 0.22;
  g.add(cone, cuff, tie);

  const picks: Array<[FlowerSpecies, number, number, number, number]> = [
    ['sunflower', 0.0, 0.22, -0.04, 0.84],
    ['rose', -0.11, 0.28, 0.05, 0.90],
    ['tulip', 0.12, 0.26, 0.04, 0.88],
    ['hydrangea', -0.06, 0.24, -0.08, 0.86],
    ['peony', 0.07, 0.28, 0.08, 0.88],
    ['lavender', -0.14, 0.30, -0.04, 0.88],
    ['poppy', 0.14, 0.28, -0.05, 0.82],
    ['bluebell', 0.0, 0.32, 0.09, 0.84],
  ];
  picks.forEach(([sp, ox, oy, oz, sc], idx) => {
    const fl = buildFlowerSpecies(mat, sp, sc, seed + idx * 11, false, 'close');
    fl.position.set(ox, oy, oz);
    fl.rotation.set(oz * 1.1, idx * 0.6, -ox * 1.25);
    g.add(fl);
  });

  // Slender 2-tone veined collar leaves tucked cleanly out the top cuff rim
  for (let i = 0; i < 4; i++) {
    const a = -0.3 + i * 1.65;
    const cl = buildTwoToneLeafMesh(mat, 0.11, 0.24, seed + 60 + i, 0.24);
    cl.position.set(Math.cos(a) * 0.26, 0.60, Math.sin(a) * 0.24);
    cl.rotation.set(0.92, -a + Math.PI * 0.5, 0.0);
    g.add(cl);
  }

  return g;
}
