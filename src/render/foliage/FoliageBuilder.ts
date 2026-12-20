import * as THREE from 'three';
import { NATURE_PALETTE } from '../../core/styleTokens';
import {
  FOLIAGE_CARD_FRAG,
  FOLIAGE_CARD_VERT,
  FOLIAGE_SHADOW_FRAG,
  FOLIAGE_SHADOW_VERT,
} from '../../shaders/foliageCard.glsl';
import { GROUND_FLORA_FRAG, GROUND_FLORA_VERT } from '../../shaders/groundFlora.glsl';
import { registerObjectClass, type SharedShadowUniforms } from '../CutPaperMaterial';
import { getGroundDetailAtlas } from './GroundDetailAtlas';
import { createRng } from './HandInkCanvas';
import { getLeafClusterAtlas } from './LeafClusterAtlas';

export interface CrownCardPalette {
  deep: string;
  shadow: string;
  lit: string;
  highlight: string;
}

export interface FoliageCardSpec {
  offset: [number, number, number];
  sphereNormal: [number, number, number];
  radius: number;
  roll: number;
  tileIndex: number; // 0..8
  flip: boolean;
  jitter: number;
  subId: number; // 0..3 macro sub-lobe id offset
}

export interface MacroLobeSpec {
  center: [number, number, number];
  rx: number;
  ry: number;
  rz: number;
  cards: number;
  cardScale?: number;
  subId: number;
}

/**
 * Generates an instanced alpha-tested leaf-cluster card cloud (single draw call)
 * with smooth crown-spherical normals, 4-band flat cut-paper greens, and matching
 * alpha-tested scalloped shadow material.
 */
export function createFoliageCardCloud(
  cards: FoliageCardSpec[],
  palette: CrownCardPalette,
  objectIdBase: number,
  shared: SharedShadowUniforms,
  importance = 0.31,
): THREE.Mesh {
  const count = cards.length;
  const baseQuad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = count;

  const offsets = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const params = new Float32Array(count * 4);
  const subIds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const c = cards[i];
    offsets[i * 3] = c.offset[0];
    offsets[i * 3 + 1] = c.offset[1];
    offsets[i * 3 + 2] = c.offset[2];

    const nx = c.sphereNormal[0];
    const ny = c.sphereNormal[1];
    const nz = c.sphereNormal[2];
    const nl = Math.max(0.0001, Math.hypot(nx, ny, nz));
    normals[i * 3] = nx / nl;
    normals[i * 3 + 1] = ny / nl;
    normals[i * 3 + 2] = nz / nl;

    const signedTile = (c.tileIndex + 1) * (c.flip ? -1 : 1);
    params[i * 4] = c.radius;
    params[i * 4 + 1] = c.roll;
    params[i * 4 + 2] = signedTile;
    params[i * 4 + 3] = c.jitter;

    subIds[i] = c.subId;
  }

  geo.setAttribute('aCardOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aSphereNormal', new THREE.InstancedBufferAttribute(normals, 3));
  geo.setAttribute('aCardParams', new THREE.InstancedBufferAttribute(params, 4));
  geo.setAttribute('aSubId', new THREE.InstancedBufferAttribute(subIds, 1));

  const atlas = getLeafClusterAtlas();

  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FOLIAGE_CARD_VERT,
    fragmentShader: FOLIAGE_CARD_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uLeafAtlas: { value: atlas },
      uColorDeep: { value: new THREE.Color(palette.deep) },
      uColorShadow: { value: new THREE.Color(palette.shadow) },
      uColorLit: { value: new THREE.Color(palette.lit) },
      uColorHighlight: { value: new THREE.Color(palette.highlight) },
      uSunDir: shared.uSunDir,
      uShadowMatrix: shared.uShadowMatrix,
      uShadowMap: shared.uShadowMap,
      uShadowTexelSize: shared.uShadowTexelSize,
      uShadowWarp: shared.uShadowWarp,
      uTerminatorWarp: shared.uTerminatorWarp,
      uImportance: { value: importance },
      uObjectId: { value: objectIdBase },
      uReceiveShadow: { value: 1.0 },
    },
  });

  const shadowMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FOLIAGE_SHADOW_VERT,
    fragmentShader: FOLIAGE_SHADOW_FRAG,
    side: THREE.DoubleSide,
    colorWrite: false,
    uniforms: {
      uLeafAtlas: { value: atlas },
    },
  });

  for (let sub = 0; sub < 4; sub++) {
    registerObjectClass(objectIdBase + sub, 'foliage');
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; // Instanced offsets span meters beyond base quad bounds
  mesh.userData.shadowMaterial = shadowMat;
  return mesh;
}

/**
 * Distributes 40-150 asymmetric cauliflower leaf-cluster cards across macro branch lobes.
 * ~76% sit on the outer scalloped shell; ~24% pack the deeper shadow core.
 */
export function generateCrownCardsFromLobes(
  lobes: MacroLobeSpec[],
  seed: number,
  tilePool: number[] = [0, 1, 2, 3, 4, 5, 6],
): FoliageCardSpec[] {
  const rng = createRng(seed);
  const out: FoliageCardSpec[] = [];

  for (const lobe of lobes) {
    const [cx, cy, cz] = lobe.center;
    const scaleBase = lobe.cardScale ?? 1.0;
    const avgR = (lobe.rx + lobe.ry + lobe.rz) / 3;

    for (let i = 0; i < lobe.cards; i++) {
      const isOuter = i < Math.floor(lobe.cards * 0.78);
      // Fibonacci-like spherical sampling perturbed by RNG for organic non-grid cauliflower lumps
      const phi = Math.acos(1 - 2 * ((i + 0.5 + (rng() - 0.5) * 0.55) / lobe.cards));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + (rng() - 0.5) * 0.75;
      const sx = Math.sin(phi) * Math.cos(theta);
      const sy = Math.cos(phi);
      const sz = Math.sin(phi) * Math.sin(theta);

      // Slight cauliflower bumpiness around each macro lobe shell
      const ruffle = 0.86 + 0.24 * Math.sin(theta * 3.0 + seed) * Math.cos(phi * 2.5 - seed * 0.7);
      const radial = isOuter ? (0.72 + rng() * 0.30) * ruffle : 0.18 + rng() * 0.44;
      const ox = cx + sx * lobe.rx * radial;
      // Gently flatten underside of canopy lobes for crisp scalloped bottom shelves
      const ySquash = sy < -0.15 ? 0.72 : 1.0;
      const oy = cy + sy * lobe.ry * radial * ySquash;
      const oz = cz + sz * lobe.rz * radial;

      // Spherical faked normal blended slightly upward so sunlit top bands read coherently
      const nx = sx * 0.86;
      const ny = sy * 0.78 + 0.28;
      const nz = sz * 0.86;

      const cardR = Math.max(0.32, avgR * (isOuter ? 0.48 + rng() * 0.16 : 0.56 + rng() * 0.12) * scaleBase);
      const tileIndex = tilePool[Math.floor(rng() * tilePool.length)];
      const flip = rng() > 0.5;
      const roll = (rng() - 0.5) * 1.4;
      const jitter = (isOuter ? 0.04 : -0.14) + (rng() - 0.5) * 0.14;

      out.push({
        offset: [ox, oy, oz],
        sphereNormal: [nx, ny, nz],
        radius: cardR,
        roll,
        tileIndex,
        flip,
        jitter,
        subId: lobe.subId,
      });
    }
  }
  return out;
}

export interface GroundFloraPlacement {
  x: number;
  z: number;
  tileIndex: number; // 0-1 fan, 2-3 m/w stroke, 4-5 sprout(2-4), 6 tall herb, 7 pebbles
  width: number;
  height: number;
  flip: boolean;
  flatYaw?: number; // If defined, renders flat ground-hugging pebble/scrap decal
  yOffset?: number;
}

export interface GroundFloraConfig {
  planetRadius: number;
  planetCenterY: number;
  objectId: number;
  grassMid?: string;
  grassLight?: string;
  grassShadow?: string;
  pebbleCream?: string;
  pebbleShadow?: string;
  seed: number;
  /** Explicit seam/border/root anchors that always receive lush tufts, sprouts & pebbles. */
  seamAnchors: Array<{ x: number; z: number; radius: number; count: number; tallChance?: number; pebbleChance?: number }>;
  /** Explicit path-centerline points to keep path interior mostly clear while framing edges! */
  pathKeepClear?: Array<[number, number]>;
  pathHalfWidth?: number;
  /** Calm flat green pockets (x, z, r) kept quiet so meadows breathe naturally. */
  calmZones?: Array<[number, number, number]>;
  /** Broad field scatter bounds (denser near camera z > -2, thinning with distance). */
  fieldArea?: { xMin: number; xMax: number; zMin: number; zMax: number; attempts: number };
}

/**
 * Builds a single instanced alpha-tested hand-inked ground flora mesh containing:
 *   - 5-9 blade grass fans (outline + lighter inner stroke)
 *   - curly "m/w" grass strokes
 *   - small sprouts with 2-4 real leaves & tall ridge herb stems
 *   - flat cream pebbles & leaf scraps
 *
 * Uses importance = 0.06 (< 0.12) and noShadowCast = true so strokes stay razor-sharp.
 */
export function buildGroundFloraField(
  cfg: GroundFloraConfig,
  shared: SharedShadowUniforms,
): THREE.Mesh {
  const rng = createRng(cfg.seed);
  const items: GroundFloraPlacement[] = [];

  const isOnPath = (x: number, z: number, pad = 0): boolean => {
    if (!cfg.pathKeepClear || cfg.pathKeepClear.length < 2) return false;
    const hw = (cfg.pathHalfWidth ?? 0.68) + pad;
    for (let i = 0; i < cfg.pathKeepClear.length - 1; i++) {
      const [ax, az] = cfg.pathKeepClear[i];
      const [bx, bz] = cfg.pathKeepClear[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len2 = Math.max(0.0001, dx * dx + dz * dz);
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < hw) return true;
    }
    return false;
  };

  const inCalmZone = (x: number, z: number): boolean => {
    if (!cfg.calmZones) return false;
    return cfg.calmZones.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr);
  };

  // 1) Guaranteed seam/border/rock/stump anchors
  for (const a of cfg.seamAnchors) {
    const tallChance = a.tallChance ?? 0.18;
    const pebbleChance = a.pebbleChance ?? 0.22;
    for (let i = 0; i < a.count; i++) {
      const ang = rng() * Math.PI * 2;
      const r = a.radius * (0.28 + rng() * 0.78);
      const x = a.x + Math.cos(ang) * r;
      const z = a.z + Math.sin(ang) * r;
      if (isOnPath(x, z, -0.06)) continue;

      const roll = rng();
      if (roll < pebbleChance) {
        const s = 0.36 + rng() * 0.22;
        items.push({ x, z, tileIndex: 7, width: s, height: s, flip: rng() > 0.5, flatYaw: rng() });
      } else if (roll < pebbleChance + tallChance) {
        const h = 0.52 + rng() * 0.26;
        items.push({ x, z, tileIndex: 6, width: h * 0.94, height: h, flip: rng() > 0.5 });
      } else if (roll < pebbleChance + tallChance + 0.28) {
        const h = 0.38 + rng() * 0.20;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 4 : 5, width: h * 1.08, height: h, flip: rng() > 0.5 });
      } else if (roll < pebbleChance + tallChance + 0.56) {
        const h = 0.36 + rng() * 0.22;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 0 : 1, width: h * 1.22, height: h, flip: rng() > 0.5 });
      } else {
        const h = 0.30 + rng() * 0.16;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 2 : 3, width: h * 1.52, height: h, flip: rng() > 0.5 });
      }
    }
  }

  // 2) Distance-weighted clumped meadow scatter (dense near camera, thinning far away, calm flat zones!)
  if (cfg.fieldArea) {
    const f = cfg.fieldArea;
    for (let i = 0; i < f.attempts; i++) {
      const x = f.xMin + rng() * (f.xMax - f.xMin);
      const z = f.zMin + rng() * (f.zMax - f.zMin);
      if (isOnPath(x, z, 0.02)) continue;
      if (inCalmZone(x, z)) continue;

      // Clumped natural drift mask so grass forms expressive clusters with breathing room
      const clump =
        Math.sin(x * 1.45 + cfg.seed * 0.13) * Math.cos(z * 1.35 - cfg.seed * 0.09) +
        0.55 * Math.sin((x + z) * 2.15 + 1.4);
      if (clump < -0.18) continue;

      // Strict distance gradient: foreground (z > 0.2) dense, mid (-2.4..0.2) sparse, far clean!
      if (z <= -2.4) continue;
      const distKeep = z > 0.2 ? 0.95 : Math.max(0.08, ((z + 2.4) / 2.6) * 0.42);
      if (rng() > distKeep) continue;

      const roll = rng();
      if (roll < 0.16) {
        const s = 0.34 + rng() * 0.20;
        items.push({ x, z, tileIndex: 7, width: s, height: s, flip: rng() > 0.5, flatYaw: rng() });
      } else if (roll < 0.44) {
        const h = 0.28 + rng() * 0.16;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 2 : 3, width: h * 1.56, height: h, flip: rng() > 0.5 });
      } else if (roll < 0.76) {
        const h = 0.34 + rng() * 0.22;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 0 : 1, width: h * 1.24, height: h, flip: rng() > 0.5 });
      } else if (roll < 0.94) {
        const h = 0.34 + rng() * 0.18;
        items.push({ x, z, tileIndex: rng() > 0.5 ? 4 : 5, width: h * 1.08, height: h, flip: rng() > 0.5 });
      } else {
        const h = 0.48 + rng() * 0.24;
        items.push({ x, z, tileIndex: 6, width: h * 0.90, height: h, flip: rng() > 0.5 });
      }
    }
  }

  const count = items.length;
  const baseQuad = new THREE.PlaneGeometry(2, 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = Math.max(1, count);

  const offsets = new Float32Array(Math.max(1, count) * 3);
  const normals = new Float32Array(Math.max(1, count) * 3);
  const params = new Float32Array(Math.max(1, count) * 4);

  const R = cfg.planetRadius;
  const cy = cfg.planetCenterY;

  for (let i = 0; i < count; i++) {
    const it = items[i];
    const len = Math.hypot(it.x, R, it.z);
    const nx = it.x / len;
    const ny = R / len;
    const nz = it.z / len;
    const rPos = R + (it.yOffset ?? 0);

    offsets[i * 3] = nx * rPos;
    offsets[i * 3 + 1] = ny * rPos + cy;
    offsets[i * 3 + 2] = nz * rPos;

    normals[i * 3] = nx;
    normals[i * 3 + 1] = ny;
    normals[i * 3 + 2] = nz;

    const signedTile = (it.tileIndex + 1) * (it.flip ? -1 : 1);
    params[i * 4] = it.width;
    params[i * 4 + 1] = it.height;
    params[i * 4 + 2] = signedTile;
    params[i * 4 + 3] = it.flatYaw !== undefined ? 1.0 + it.flatYaw : 0.0;
  }

  geo.setAttribute('aCardOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aGroundNormal', new THREE.InstancedBufferAttribute(normals, 3));
  geo.setAttribute('aCardParams', new THREE.InstancedBufferAttribute(params, 4));

  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: GROUND_FLORA_VERT,
    fragmentShader: GROUND_FLORA_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uGroundAtlas: { value: getGroundDetailAtlas() },
      uGrassMid: { value: new THREE.Color(cfg.grassMid ?? NATURE_PALETTE.grassLight) },
      uGrassLight: { value: new THREE.Color(cfg.grassLight ?? '#76c789') },
      uGrassShadow: { value: new THREE.Color(cfg.grassShadow ?? NATURE_PALETTE.grassShadow) },
      uPebbleCream: { value: new THREE.Color(cfg.pebbleCream ?? NATURE_PALETTE.pebbleCream) },
      uPebbleShadow: { value: new THREE.Color(cfg.pebbleShadow ?? NATURE_PALETTE.sandPathShadow) },
      uShadowMap: shared.uShadowMap,
      uShadowTexelSize: shared.uShadowTexelSize,
      uShadowMatrix: shared.uShadowMatrix,
      uObjectId: { value: cfg.objectId },
    },
  });

  registerObjectClass(cfg.objectId, 'ground');
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.noShadowCast = true; // Ground tufts/sprouts don't cast speckly shadows!
  return mesh;
}
