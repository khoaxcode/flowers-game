import * as THREE from 'three';
import { PALETTE, SHADING } from '../core/styleTokens';
import { CUT_PAPER_FRAG, CUT_PAPER_VERT } from '../shaders/cutPaper.glsl';

export interface SharedShadowUniforms {
  uSunDir: { value: THREE.Vector3 };
  uShadowMatrix: { value: THREE.Matrix4 };
  uShadowMap: { value: THREE.Texture | null };
  uShadowTexelSize: { value: number };
  uShadowWarp: { value: number };
  uTerminatorWarp: { value: number };
  uShadowThresh: { value: number };
}

export type SemanticClass =
  | 'rock'
  | 'masonry'
  | 'foliage'
  | 'ground'
  | 'building'
  | 'prop'
  | 'flower'
  | 'water'
  | 'sky';

export type DetailStyle =
  | 0
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18;
// 0 = clean, 1 = stucco wall chips/ticks/cracks, 2 = plaza checkerboard + seams,
// 3 = beige rock/cream stair scalloped moss cap + sparse cracks + mottling, 4 = fallback foliage blob,
// 5 = road lane dash, 6 = calm flat meadow ground #53a567 + crisp shadows + faint ±3.8% painterly mottling,
// 7 = character clothing folds, 8 = legacy planar olive-taupe rock,
// 9 = stump loose polygonal spiral growth rings + mottling, 10 = charcoal bark w/ lighter vertical facet & cracks,
// 11 = 2-tone flower petals w/ darker underside patch & drawn central vein/fold,
// 12 = mottled warm dirt/sand path w/ faint edge grit,
// 13 = warm taupe-grey bark w/ soft dark brush smudges & sparse angular cracks,
// 14 = rebuilt planar rock (flat tone planes, olive-taupe budget, ±4% mottle, 1-2 continuous hairline cracks w/ tiny fork, sharp jagged moss & drips, ragged grass base bite),
// 15 = slender 2-tone pointed leaf (ref_walk ~8s: flat lighter top / darker lower half + drawn central vein),
// 16 = flat flower center disc with 1-2 crisp highlight patches,
// 17 = dry-stone wall masonry (irregular large flat stones, ±5% tone shifts, thin dark mortar gaps, sparse joint lines, jagged moss cap, ragged grass base),
// 18 = cottage terracotta roof (flat 2-tone terracotta, faint mottle, sparse hand-drawn shingle dashes & tick marks)

export interface CutPaperOptions {
  lit: string;
  shadow: string;
  highlight?: string;
  importance?: number; // 0..1 controls outer ink width
  objectId?: number;
  semanticClass?: SemanticClass;
  detailStyle?: DetailStyle;
  detailScale?: number;
  accentColor?: string;
  accentShadow?: string;
  receiveShadow?: boolean;
  doubleSide?: boolean;
  objTerminatorWarp?: number;
  bandLow?: number;
  bandHigh?: number;
}

let idCounter = 10;
const objectClassMap = new Map<number, SemanticClass>();

export function registerObjectClass(objectId: number, cls: SemanticClass): void {
  objectClassMap.set(objectId, cls);
}

export function getObjectClass(objectId: number): SemanticClass | undefined {
  return objectClassMap.get(objectId);
}

export function getObjectClassMap(): ReadonlyMap<number, SemanticClass> {
  return objectClassMap;
}

export function resetObjectIds(start = 10): void {
  idCounter = start;
  objectClassMap.clear();
}

export function nextObjectId(): number {
  return idCounter++;
}

export function createCutPaperMaterial(
  opts: CutPaperOptions,
  shared: SharedShadowUniforms,
): THREE.ShaderMaterial {
  const objectId = opts.objectId ?? nextObjectId();
  if (opts.semanticClass) {
    registerObjectClass(objectId, opts.semanticClass);
  }
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: CUT_PAPER_VERT,
    fragmentShader: CUT_PAPER_FRAG,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uColorLit: { value: new THREE.Color(opts.lit) },
      uColorShadow: { value: new THREE.Color(opts.shadow) },
      uColorHighlight: { value: new THREE.Color(opts.highlight ?? opts.lit) },
      uHasHighlight: { value: opts.highlight ? 1.0 : 0.0 },
      uSunDir: shared.uSunDir,
      uShadowMatrix: shared.uShadowMatrix,
      uShadowMap: shared.uShadowMap,
      uShadowTexelSize: shared.uShadowTexelSize,
      uShadowWarp: shared.uShadowWarp,
      uTerminatorWarp: shared.uTerminatorWarp,
      uObjTerminatorWarp: { value: opts.objTerminatorWarp ?? (opts.detailStyle === 1 ? 0.08 : 0.28) },
      uBandLow: { value: opts.bandLow ?? 0.14 },
      uBandHigh: { value: opts.bandHigh ?? 0.64 },
      uShadowThresh: shared.uShadowThresh,
      uImportance: { value: opts.importance ?? 0.78 },
      uObjectId: { value: objectId },
      uDetailStyle: { value: opts.detailStyle ?? 0 },
      uDetailScale: { value: opts.detailScale ?? 1.0 },
      uAccentColor: { value: new THREE.Color(opts.accentColor ?? PALETTE.grassLit) },
      uAccentShadow: { value: new THREE.Color(opts.accentShadow ?? PALETTE.grassShade) },
      uReceiveShadow: { value: opts.receiveShadow === false ? 0.0 : 1.0 },
    },
  });
  return mat;
}

/**
 * Deterministic vertex jitter keeping coincident positions welded so low-poly
 * buildings, boulders, and pots feel chunky and subtly hand-sculpted.
 */
export function jitterGeometry(
  geo: THREE.BufferGeometry,
  amount = 0.03,
  seed = 1,
): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  if (!pos) return geo;

  const offsets = new Map<string, [number, number, number]>();
  const hash = (x: number, y: number, z: number, k: number): number => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + (seed + k) * 19.3) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`;
    let off = offsets.get(key);
    if (!off) {
      off = [
        hash(x, y, z, 1) * amount,
        hash(x, y, z, 2) * amount * 0.7,
        hash(x, y, z, 3) * amount,
      ];
      offsets.set(key, off);
    }
    pos.setXYZ(i, x + off[0], y + off[1], z + off[2]);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function createSharedShadowUniforms(shadowTexelSize = 1 / 2048): SharedShadowUniforms {
  const sunDir = computeSunDirection(SHADING.sunElevationDeg, SHADING.sunAzimuthDeg);
  return {
    uSunDir: { value: sunDir },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowMap: { value: null },
    uShadowTexelSize: { value: shadowTexelSize },
    uShadowWarp: { value: 1.15 },
    uTerminatorWarp: { value: SHADING.terminatorWarpAmp },
    uShadowThresh: { value: 0.14 },
  };
}

export function computeSunDirection(elevationDeg: number, azimuthDeg: number): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  return new THREE.Vector3(
    Math.cos(el) * Math.sin(az),
    Math.sin(el),
    Math.cos(el) * Math.cos(az),
  ).normalize();
}
