import { GLSL_NOISE_HELPERS } from './noise.glsl';

/**
 * Cut-paper MRT shading shader (GLSL ES 3.00).
 * Phase 1 Overhaul:
 *   - 3-band flat cut-paper shading with per-material jagged noise-warped terminators
 *   - Cool colored shadows everywhere (objects, character, ground, foliage, rocks)
 *   - fwidth()-stabilized crisp surface ink marks (wall ticks, stone cracks, seams)
 *   - Detail styles:
 *       0 clean · 1 stucco wall ticks/chips/cracks · 2 plaza tiles & seams
 *       3 beige rock/cream stair moss caps + crack webs · 4 foliage blobs w/ dark patches & holes
 *       5 road lane dash · 6 meadow grass patches + tuft ticks · 7 character clothing folds
 */
export const CUT_PAPER_VERT = /* glsl */ `
uniform mat4 uShadowMatrix;

out vec3 vWorldPos;
out vec3 vLocalPos;
out vec3 vWorldNormal;
out vec3 vViewNormal;
out vec2 vUv;
out vec4 vShadowCoord;

void main() {
  vUv = uv;
  vLocalPos = position;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewNormal = normalize(normalMatrix * normal);
  vShadowCoord = uShadowMatrix * worldPos;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const CUT_PAPER_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uColorLit;
uniform vec3 uColorShadow;
uniform vec3 uColorHighlight;
uniform float uHasHighlight;
uniform vec3 uSunDir;
uniform sampler2D uShadowMap;
uniform float uShadowTexelSize;
uniform float uShadowWarp;
uniform float uTerminatorWarp;
uniform float uObjTerminatorWarp;
uniform float uBandLow;
uniform float uBandHigh;
uniform float uShadowThresh;
uniform float uImportance;
uniform float uObjectId;
uniform int uDetailStyle;
uniform float uDetailScale;
uniform vec3 uAccentColor;
uniform vec3 uAccentShadow;
uniform float uReceiveShadow;

in vec3 vWorldPos;
in vec3 vLocalPos;
in vec3 vWorldNormal;
in vec3 vViewNormal;
in vec2 vUv;
in vec4 vShadowCoord;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

// Soft low-contrast painterly brush smudges normalized to [-1, 1] for genuine ±3–6% value shifts
float gxPainterlyMottle(vec3 wp, float scale) {
  vec3 w = wp * scale;
  vec3 warp = vec3(
    gxFbm3(w * 0.72 + vec3(2.1, 5.4, 1.3)) - 0.46,
    gxFbm3(w * 0.72 + vec3(7.3, 1.2, 4.9)) - 0.46,
    gxFbm3(w * 0.72 + vec3(3.8, 8.1, 6.2)) - 0.46
  ) * 2.2;
  float blotchA = gxFbm3(w + warp) - 0.46;
  float blotchB = gxNoise3(w * 1.9 + warp * 1.1 + vec3(4.5, 2.7, 9.1)) - 0.50;
  return clamp(blotchA * 2.8 + blotchB * 0.65, -1.0, 1.0);
}

float sampleCutPaperShadow(float nDotL) {
  if (uReceiveShadow < 0.5) return 1.0;

  vec3 sc = vShadowCoord.xyz / max(vShadowCoord.w, 0.0001);
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 || sc.z < 0.0) {
    return 1.0;
  }

  float wX = gxFbm3(vWorldPos * 2.1 + vec3(1.7, 0.0, 4.3)) - 0.5;
  float wY = gxFbm3(vWorldPos * 2.1 + vec3(9.2, 3.1, 1.4)) - 0.5;
  vec2 warpOffset = vec2(wX, wY) * (0.0022 * uShadowWarp);
  vec2 uvBase = sc.xy + warpOffset;

  float bias = 0.0012 + 0.0022 * (1.0 - max(nDotL, 0.0));
  float refZ = sc.z - bias;
  float t = uShadowTexelSize * 1.65;
  vec2 d1 = vec2(0.8944, 0.4472) * t;
  vec2 d2 = vec2(-0.4472, 0.8944) * t;

  float acc = 0.0;
  acc += refZ <= texture(uShadowMap, uvBase).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, uvBase + d1).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, uvBase - d1).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, uvBase + d2).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, uvBase - d2).r ? 1.0 : 0.0;
  float raw = acc * 0.2;

  float jagged = (gxNoise3(vWorldPos * 4.5) - 0.5) * 0.24 * uShadowWarp;
  return step(0.46 + jagged, raw);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  float nDotL = dot(N, normalize(uSunDir));

  // Cut-paper foliage cutout holes: ONLY a few sparse clean see-through holes on crowns
  float detailInk = 0.0;
  float holeRingInk = 0.0;
  if (uDetailStyle == 4) {
    float holeField = gxFbm3(vLocalPos * 1.95 + vWorldPos * 0.32 + vec3(5.2, 1.9, 8.4));
    float holeEdge = holeField - 0.785;
    if (holeEdge > 0.0) {
      discard;
    }
    holeRingInk = smoothstep(-0.042, -0.008, holeEdge) * 0.82;
  }

  float castShadow = sampleCutPaperShadow(nDotL);
  float globalScale = max(uTerminatorWarp / 0.22, 0.0);
  float warp = (gxFbm3(vWorldPos * 2.6 + vec3(0.4, 1.7, 2.9)) - 0.5) * uObjTerminatorWarp * globalScale;
  float litThresh = mix(uShadowThresh, uBandLow, 0.5);
  float litBand = min(step(litThresh, nDotL + warp), castShadow);
  float hiBand = step(uBandHigh, nDotL + warp * 0.75) * castShadow * uHasHighlight;

  vec3 col = mix(uColorShadow, uColorLit, litBand);
  col = mix(col, uColorHighlight, hiBand);

  if (uDetailStyle == 1) {
    // Stucco walls: outlined rectangular brick/plaster chips + horizontal ticks + hairline cracks
    vec3 wp = vWorldPos * uDetailScale;
    vec2 faceUv = abs(N.x) > abs(N.z) ? wp.zy : wp.xy;

    vec2 cell = floor(faceUv * 0.72);
    vec2 f = fract(faceUv * 0.72);
    float pick = gxHash21(cell + vec2(3.7, 9.2));
    if (pick > 0.62) {
      vec2 rMin = vec2(0.12 + gxHash21(cell + 1.1) * 0.26, 0.20 + gxHash21(cell + 2.3) * 0.34);
      vec2 rMax = rMin + vec2(0.24 + gxHash21(cell + 4.4) * 0.22, 0.09 + gxHash21(cell + 5.5) * 0.08);
      if (f.x > rMin.x && f.x < rMax.x && f.y > rMin.y && f.y < rMax.y) {
        float distEdge = min(min(f.x - rMin.x, rMax.x - f.x), min(f.y - rMin.y, rMax.y - f.y));
        float fw = max(fwidth(f.x) + fwidth(f.y), 0.018);
        if (distEdge < fw * 1.15) detailInk = max(detailInk, 0.90);
        col = mix(col, uColorShadow, 0.14);
      }
    }

    // Crisp horizontal pencil tick marks across flat blank wall bays
    vec2 tickGrid = faceUv * vec2(1.05, 2.65);
    float tickPick = gxHash21(floor(tickGrid) + 12.1);
    vec2 tf = fract(tickGrid);
    if (tickPick > 0.76 && abs(tf.y - 0.5) < max(fwidth(tf.y) * 1.15, 0.032) && tf.x > 0.18 && tf.x < 0.72) {
      detailInk = max(detailInk, 0.78);
    }

    // Hairline plaster cracks
    float crackRaw = gxFbm2(faceUv * 1.25 + vec2(11.0, 2.0)) - 0.5;
    float crackW = max(fwidth(crackRaw) * 1.35, 0.012);
    float crackRegion = step(0.56, gxNoise2(faceUv * 0.44 + 4.1));
    if (abs(crackRaw) < crackW && crackRegion > 0.5) {
      detailInk = max(detailInk, 0.80);
    }
  } else if (uDetailStyle == 2) {
    // Plaza ground: muted cream checkerboard concrete tiles + sparse broken slab seams
    vec2 tileCoord = vWorldPos.xz * uDetailScale;
    vec2 id = floor(tileCoord);
    vec2 f = fract(tileCoord);
    if (mod(id.x + id.y, 2.0) > 0.5) {
      vec3 altLit = uColorLit * vec3(0.92, 0.96, 0.95);
      vec3 altShd = uColorShadow * vec3(0.93, 0.96, 0.97);
      col = mix(altShd, altLit, litBand);
    }
    float seamDist = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
    float seamW = max(fwidth(tileCoord.x) + fwidth(tileCoord.y), 0.015) * 0.72;
    if (seamDist < seamW && step(0.70, gxNoise2(tileCoord * 1.9 + vec2(2.3, 7.1))) > 0.5) {
      detailInk = max(detailInk, 0.58);
    }
  } else if (uDetailStyle == 3) {
    // Warm beige rocks & moss-capped cream stairs: soft painterly mottling, scalloped moss w/ ink edge,
    // and sparse clean hairline cracks (never noisy thick webs!)
    float mottle = gxPainterlyMottle(vWorldPos, 0.92);
    col *= (1.0 + mottle * 0.048);

    float mossMacro = gxFbm3(vWorldPos * 1.65 + vec3(3.1, 8.2, 2.5)) - 0.5;
    float mossScallop = (gxNoise3(vWorldPos * 6.2 + vec3(1.7, 4.4, 2.2)) - 0.5) * 0.16;
    float mossHole = gxNoise3(vWorldPos * 5.8 + vec3(5.2, 1.9, 8.1));
    float mossVal = N.y + mossMacro * 0.48 + mossScallop;
    float isMoss = step(0.55, mossVal) * step(0.16, mossHole);
    vec3 mossCol = mix(uAccentShadow, uAccentColor, litBand) * (1.0 + mottle * 0.07);
    col = mix(col, mossCol, isMoss);

    // Delicate broken hand-inked outline hugging scalloped moss lip
    if (abs(mossVal - 0.55) < max(fwidth(mossVal) * 1.2, 0.022) && mossHole > 0.16) {
      detailInk = max(detailInk, 0.60 * step(0.28, gxNoise3(vWorldPos * 5.4)));
    }

    // Sparse thin angular hairline cracks (much cleaner than noisy webs)
    float cField = gxFbm3(vWorldPos * 1.35 + vec3(1.1, 4.4, 7.7)) - 0.5;
    float cMask = step(0.74, gxNoise3(vWorldPos * 0.72 + vec3(6.0, 2.0, 9.0)));
    float cw = max(fwidth(cField) * 1.05, 0.010);
    if (isMoss < 0.5 && cMask > 0.5 && abs(cField) < cw) {
      detailInk = max(detailInk, 0.72 * step(0.22, gxNoise3(vWorldPos * 4.8)));
    }
  } else if (uDetailStyle == 4) {
    // RESTRAINED forest crown: huge flat 2-3 green masses, sparse small outlined teardrop
    // leaf-marks (3-6 per crown, NEVER dense leaf noise!), and tiny see-through holes.
    float patchN = gxFbm3(vWorldPos * 1.15 + vec3(8.1, 3.3, 1.7));
    float darkPatch = step(0.57, patchN);
    col = mix(col, uAccentShadow, darkPatch * 0.58);

    // Big clean sunlit flat highlight lobe on upper lit side
    float sunLobe = step(0.60, gxFbm3(vWorldPos * 1.35 + vec3(1.2, 5.4, 3.1))) * litBand * step(0.18, N.y);
    col = mix(col, uColorHighlight, sunLobe * 0.55);

    // Sparse tiny outlined leaf-shaped teardrop marks (main interior ink detail)
    vec2 mUv = vLocalPos.xy * 1.35 + vLocalPos.zy * 0.75;
    vec2 mCell = floor(mUv);
    vec2 mf = fract(mUv) - 0.5;
    float mPick = gxHash21(mCell + vec2(4.7, 9.1));
    if (mPick > 0.80) {
      float ang = gxHash21(mCell + vec2(1.3, 2.8)) * 6.2831;
      float ca = cos(ang), sa = sin(ang);
      vec2 lm = vec2(mf.x * ca - mf.y * sa, mf.x * sa + mf.y * ca);
      // Teardrop leaf silhouette SDF
      float d = length(vec2(lm.x * 1.45, lm.y * 0.92 + lm.x * lm.x * 1.3)) - 0.145;
      float lw = max(fwidth(d) * 1.35, 0.022);
      if (abs(d) < lw) {
        detailInk = max(detailInk, 0.78);
      }
    }
    detailInk = max(detailInk, holeRingInk);
  } else if (uDetailStyle == 5) {
    // Asphalt lane with dashed ochre stripe
    float laneDist = abs(vWorldPos.x - (-2.85));
    float dash = step(0.32, fract(vWorldPos.z * 0.42));
    if (laneDist < 0.09 && dash > 0.5) {
      col = mix(uAccentShadow, uAccentColor, litBand);
      detailInk = max(detailInk, 0.50 * step(0.86, laneDist / 0.09));
    }
  } else if (uDetailStyle == 6) {
    // Calm flat light-green meadow (#53a567) with crisp #377544 cast shadows and ONLY
    // faint soft painterly value transitions (±3.8% mottle + ±3% broad tone drift — zero harsh steps!)
    float mottleA = gxPainterlyMottle(vWorldPos, 0.42);
    float mottleB = gxPainterlyMottle(vWorldPos + vec3(11.3, 0.0, 6.7), 1.15);
    float broadDrift = (gxFbm3(vWorldPos * 0.34 + vec3(2.7, 0.3, 5.1)) - 0.46) * 2.0;
    col *= (1.0 + mottleA * 0.038 + mottleB * 0.018 + clamp(broadDrift, -1.0, 1.0) * 0.030);
  } else if (uDetailStyle == 7) {
    // Stylized character clothing folds: jagged cut-paper fold waves + crisp crease ticks
    float foldWave = gxFbm3(vLocalPos * vec3(4.5, 9.2, 4.5) + vec3(1.5, 0.4, 3.7)) - 0.5;
    float foldLit = step(0.06, nDotL + warp * 0.75 + foldWave * 0.78) * castShadow;
    col = mix(uColorShadow, uColorLit, foldLit);
    col = mix(col, uColorHighlight, step(uBandHigh, nDotL + foldWave * 0.55) * foldLit * uHasHighlight);
    if (abs(foldWave + 0.14) < max(fwidth(foldWave) * 1.35, 0.014) && step(0.45, gxNoise3(vLocalPos * 12.0)) > 0.5) {
      detailInk = max(detailInk, 0.72);
    }
  } else if (uDetailStyle == 8) {
    // Planar olive-taupe forest rocks (#9a9784): soft painterly brush mottling (±4.8%),
    // scalloped-edge dark-green moss with ink outline & holes, sparse crisp hairline cracks!
    float mottle = gxPainterlyMottle(vWorldPos, 0.95);
    float lightPatch = step(0.64, gxFbm3(vWorldPos * 0.85 + vec3(1.4, 3.7, 5.2)));
    col = mix(col, uColorHighlight, lightPatch * 0.52 * litBand);
    col *= (1.0 + mottle * 0.048);

    float mossScallop = (gxNoise3(vWorldPos * 5.6 + vec3(2.1, 8.3, 4.4)) - 0.5) * 0.14;
    float mossF = gxFbm3(vWorldPos * 1.45 + vec3(7.3, 2.1, 4.8)) + mossScallop;
    float mossHole = gxNoise3(vWorldPos * 5.4 + vec3(1.9, 6.2, 3.4));
    float mossVal = mossF * (0.68 + 0.52 * max(N.y, 0.15));
    float mossMask = step(0.58, mossVal) * step(0.18, mossHole);
    vec3 mossCol = mix(uAccentShadow, uAccentColor, litBand) * (1.0 + mottle * 0.075);
    col = mix(col, mossCol, mossMask);

    // Crisp broken hand-inked outline around scalloped moss border
    if (abs(mossVal - 0.58) < max(fwidth(mossVal) * 1.15, 0.020) && mossHole > 0.18) {
      detailInk = max(detailInk, 0.58 * step(0.30, gxNoise3(vWorldPos * 5.2)));
    }

    // Sparse thin angular cracks with occasional short cross-tick branches
    float cr = gxFbm3(vWorldPos * 1.2 + vec3(4.1, 2.4, 8.7)) - 0.5;
    float crGate = step(0.76, gxNoise3(vWorldPos * 0.7 + vec3(2.2, 5.5, 1.3)));
    if (mossMask < 0.5 && crGate > 0.5 && abs(cr) < max(fwidth(cr) * 1.1, 0.011)) {
      detailInk = max(detailInk, 0.72 * step(0.20, gxNoise3(vWorldPos * 4.4)));
    }
  } else if (uDetailStyle == 9) {
    // Giant cut stump heartwood top (#cfd0bc): calm warm mottling + 5-6 big loose slightly
    // polygonal broken hand-drawn concentric growth rings + 2-3 fine drying cracks!
    float mottle = gxPainterlyMottle(vWorldPos, 1.05);
    col *= (1.0 + mottle * 0.044);
    vec2 p = vLocalPos.xz;
    // Slight polygonal hand-drawn radius warp so rings look like ref61_stump_full.png
    float ang = atan(p.y, p.x);
    float polyWarp = 1.0 + 0.055 * cos(ang * 5.0 + 0.6) + 0.04 * sin(ang * 3.0 - 0.9);
    float wob = (gxFbm2(p * 1.9 + vec2(3.1, 1.7)) - 0.46) * 0.09;
    float r = length(p) * polyWarp + wob;
    float rNorm = r / 1.15;
    col *= mix(0.955, 1.03, step(0.5, fract(rNorm * 3.8)));
    if (rNorm > 0.06 && rNorm < 0.88) {
      float ringCoord = rNorm * 7.6 + ang * 0.06;
      float ringDist = abs(fract(ringCoord) - 0.5);
      float ringVar = 0.72 + 0.58 * gxNoise2(p * 3.6 + 4.1);
      float ringW = max(fwidth(ringCoord) * 1.25 * ringVar, 0.042);
      if (ringDist < ringW) {
        detailInk = max(detailInk, 0.92 * step(0.12, gxNoise2(p * 2.8 + 1.2)));
      }
    }
    // 2-3 fine radial drying cracks
    float ray = abs(sin(ang * 1.5 + 0.65 + wob * 1.6));
    if (rNorm > 0.22 && rNorm < 0.92 && ray < max(fwidth(ray) * 0.95, 0.022) && gxNoise2(p * 1.6) > 0.40) {
      detailInk = max(detailInk, 0.84);
    }
  } else if (uDetailStyle == 10) {
    // Charcoal grey bark trunks & stump sides (#575557 / #3f4041):
    // DISTINCT lighter sunlit vertical facet + cloudy painterly brush smudges (±6%) +
    // hand-drawn vertical crack lines, V/L bark notches & root-base crease lines!
    float mottle = gxPainterlyMottle(vWorldPos, 0.78);
    float facetHit = step(0.46, nDotL + (gxNoise3(vWorldPos * 1.4) - 0.5) * 0.18) * castShadow * uHasHighlight;
    col = mix(col, uColorHighlight, facetHit);
    col *= (1.0 + mottle * 0.062);

    vec2 bUv = vec2(atan(vLocalPos.x, vLocalPos.z) * 1.55, vWorldPos.y * 0.62);
    float vCrack = abs(gxFbm2(bUv * vec2(2.8, 0.58) + vec2(2.3, 5.1)) - 0.5);
    float vGate = step(0.75, gxNoise2(bUv * vec2(0.95, 0.52) + 3.4));
    if (vCrack < max(fwidth(vCrack) * 1.1, 0.011) && vGate > 0.5) {
      detailInk = max(detailInk, 0.70 * step(0.26, gxNoise2(bUv * 2.5)));
    }
    // Short hand-drawn angular V/tick bark notches
    vec2 nCell = floor(bUv * vec2(1.8, 1.4));
    vec2 nf = fract(bUv * vec2(1.8, 1.4));
    if (gxHash21(nCell + 7.3) > 0.84 && abs(nf.x - 0.5 - (nf.y - 0.5) * 0.45) < 0.028 && nf.y > 0.25 && nf.y < 0.68) {
      detailInk = max(detailInk, 0.66);
    }
    // Flared base root crease lines near ground
    if (vLocalPos.y < 0.85) {
      float rootCrease = abs(sin(atan(vLocalPos.x, vLocalPos.z) * 6.0 + gxNoise2(bUv * 1.5) * 0.8));
      if (rootCrease < max(fwidth(rootCrease) * 1.1, 0.06)) {
        detailInk = max(detailInk, 0.72 * (1.0 - smoothstep(0.45, 0.85, vLocalPos.y)));
      }
    }
  } else if (uDetailStyle == 11) {
    // 2-tone lobed flower petal: lighter saturated face + darker underside cut-paper patch + drawn vein/fold
    float underPatch = step(0.20, -N.y + (gxNoise3(vWorldPos * 6.5) - 0.5) * 0.14);
    if (!gl_FrontFacing) underPatch = 1.0;
    col = mix(col, uAccentShadow, underPatch * 0.88);
    // Crisp drawn central vein / fold line
    float vein = abs(vUv.x - 0.5);
    if (vein < max(fwidth(vUv.x) * 0.95, 0.026) && vUv.y > 0.12 && vUv.y < 0.72) {
      detailInk = max(detailInk, 0.78);
    }
  } else if (uDetailStyle == 12) {
    // Mottled warm sand path: soft painterly smudges (±4.2%) + faint grit dots
    float mottle = gxPainterlyMottle(vWorldPos, 0.85);
    col *= (1.0 + mottle * 0.042);
    vec2 gCell = floor(vWorldPos.xz * 4.2);
    if (gxHash21(gCell + 9.4) > 0.955) {
      vec2 gf = fract(vWorldPos.xz * 4.2) - 0.5;
      if (length(gf) < 0.09) detailInk = max(detailInk, 0.42);
    }
  } else if (uDetailStyle == 13) {
    // Giant Stump warm taupe-grey bark sides (#8a8280 / #6e6866):
    // broad calm face + 2-3 big soft dark cloudy brush smudges + VERY sparse angular cracks!
    float mottle = gxPainterlyMottle(vWorldPos, 0.62);
    col *= (1.0 + mottle * 0.068);

    // Big soft dark painterly brush smudges matching ref61_stump_full.png!
    vec3 lp = vLocalPos;
    float sm1 = exp(-dot(lp - vec3(-0.35, 0.12, 1.55), lp - vec3(-0.35, 0.12, 1.55)) * 1.15);
    float sm2 = exp(-dot(lp - vec3(1.18, 0.24, 1.12), lp - vec3(1.18, 0.24, 1.12)) * 1.05);
    float sm3 = exp(-dot(lp - vec3(-1.38, -0.05, 1.02), lp - vec3(-1.38, -0.05, 1.02)) * 1.35);
    float smudgeMask = clamp((sm1 * 0.95 + sm2 * 0.98 + sm3 * 0.75) * (0.76 + 0.48 * gxFbm3(vWorldPos * 1.25)), 0.0, 1.0);
    col = mix(col, col * vec3(0.58, 0.57, 0.58), smudgeMask * 0.72);

    // Sparse crisp angular bark cracks matching ref_nature frame_0061
    vec2 bUv = vec2(atan(lp.x, lp.z) * 1.65, lp.y * 0.88);
    float cr = abs(gxFbm2(bUv * vec2(2.3, 0.72) + vec2(3.1, 4.7)) - 0.48);
    float crGate = step(0.58, gxNoise2(bUv * vec2(0.95, 0.72) + 2.4));
    if (cr < max(fwidth(cr) * 1.28, 0.015) && crGate > 0.5) {
      detailInk = max(detailInk, 0.86 * step(0.18, gxNoise2(bUv * 3.1)));
    }
    // Root-base buttress crease ticks along flared skirt
    if (lp.y < -0.15) {
      float rootCrease = abs(sin(atan(lp.x, lp.z) * 5.0 + 0.65));
      if (rootCrease < max(fwidth(rootCrease) * 1.15, 0.055)) {
        detailInk = max(detailInk, 0.76 * (1.0 - smoothstep(-0.55, -0.12, lp.y)));
      }
    }
  } else if (uDetailStyle == 14) {
    // Phase 1F Planar Rock (Spec B.1–B.5):
    // B.2 & B.3: Olive-taupe #989582 primary (65-75%), 4-8% plane-to-plane tone shifts,
    //            cream #d7d8ba accent planes ONLY on narrow high-sunlit shoulder bevels (10-15%),
    //            muted olive-slate shadow (<=10%), sharp moss green (<=6-8%), ZERO per-facet outlines!
    vec3 oliveMid = uColorLit;
    vec3 oliveDeep = uColorLit * 0.92;   // ~8% darker olive-taupe plane
    vec3 oliveWarm = uColorLit * 1.06;   // ~6% lighter sunlit olive-taupe plane
    vec3 warmShadow = mix(oliveDeep, uColorShadow, 0.34);

    float qDot = nDotL;
    col = oliveMid;
    col = mix(col, oliveDeep, step(qDot, 0.10));
    col = mix(col, warmShadow, step(qDot, -0.26));
    if (castShadow < 0.5 && qDot < 0.08) {
      col = mix(warmShadow, uColorShadow, 0.55);
    }
    col = mix(col, oliveWarm, step(0.42, qDot) * castShadow);
    // Narrow sunlit shoulder bevels only — keep broad flat top planes in warm olive-taupe!
    float isBevelHighlight = step(0.76, qDot) * step(0.28, N.y) * (1.0 - step(0.84, N.y));
    col = mix(col, uColorHighlight, isBevelHighlight * castShadow * uHasHighlight);

    // Subtle soft vertical plane edge smudge (no hard gradient)
    if (abs(N.y) < 0.62) {
      float vEdge = smoothstep(0.20, 0.0, vUv.x) * (0.50 + 0.50 * gxFbm3(vWorldPos * 1.0));
      col *= (1.0 - vEdge * 0.07);
    }

    // Faint soft feathered painterly smudge patches (±4% value)
    float mottle = gxPainterlyMottle(vWorldPos, 0.62);
    col *= (1.0 + mottle * 0.042);

    // B.1: 1-2 CONTINUOUS smooth thin wobbly hairline cracks per large face + 1 tiny fork (ZERO speckles!)
    vec3 crWarp = vWorldPos * 0.72 + vec3(gxFbm3(vWorldPos * 1.15) * 0.55);
    float crField = gxFbm3(crWarp + vec3(4.1, 2.4, 8.7)) - 0.49;
    float crGate = smoothstep(0.72, 0.78, gxNoise3(vWorldPos * 0.34 + vec3(3.1, 1.7, 5.2)));
    float crW = max(fwidth(crField) * 0.72, 0.0052);
    if (crGate > 0.5 && abs(crField) < crW && N.y < 0.72) {
      detailInk = max(detailInk, 0.65);
    }
    float fkField = gxFbm3(vWorldPos * 1.45 + vec3(9.3, 4.1, 2.8)) - 0.49;
    float fkGate = crGate * step(0.80, gxNoise3(vWorldPos * 0.95 + 7.4)) * step(abs(crField), 0.050);
    if (fkGate > 0.5 && abs(fkField) < max(fwidth(fkField) * 0.68, 0.0046) && N.y < 0.72) {
      detailInk = max(detailInk, 0.58);
    }

    // Moss green (<=6-8%): sparse sharp jagged cut-paper tufts capping upper lip + tight narrow drips
    vec3 mossCol = mix(uAccentShadow, uAccentColor, castShadow);
    float jagN = gxFbm3(vWorldPos * 2.5 + vec3(1.5, 4.2, 7.1));
    float jagFine = (gxNoise3(vWorldPos * 6.2 + vec3(3.2, 1.1, 5.4)) - 0.5) * 0.18;
    float holeNoise = gxNoise3(vWorldPos * 5.0 + vec3(8.3, 2.6, 4.1));
    float isTopMoss = step(0.64, N.y) * step(0.64, jagN + jagFine) * step(0.30, holeNoise);
    float dripField = gxFbm3(vWorldPos * vec3(3.0, 0.65, 3.0) + vec3(2.1, 6.4, 1.9));
    float isDrip = step(0.70, vUv.y) * step(0.75, dripField + jagFine * 0.44) * step(0.28, holeNoise) * (1.0 - step(0.64, N.y));
    float mossMask = max(isTopMoss, isDrip);
    col = mix(col, mossCol, mossMask);
    if (mossMask > 0.5) detailInk = 0.0;

    // B.5: Subtle ragged grass biting into the very bottom rock seam (vUv.y = 0 at ground)
    float biteThresh = 0.03 + 0.06 * gxFbm3(vWorldPos * vec3(3.4, 1.0, 3.4) + vec3(5.2, 0.0, 3.7));
    if (vUv.y < biteThresh) {
      col = mossCol;
      detailInk = 0.0;
    }
  } else if (uDetailStyle == 15) {
    // Slender 2-tone pointed leaf (ref_walk ~8s): sharp lighter top / darker lower half + central vein
    float split = 0.46 + (vUv.y - 0.5) * 0.16;
    float topHalf = step(split, vUv.x);
    col = mix(uColorShadow, uColorLit, topHalf);
    if (abs(vUv.x - 0.5) < max(fwidth(vUv.x) * 0.95, 0.024) && vUv.y > 0.06 && vUv.y < 0.86) {
      detailInk = max(detailInk, 0.82);
    }
  } else if (uDetailStyle == 16) {
    // Flat flower center disc with 1-2 crisp highlight patches
    vec2 lp2 = vLocalPos.xz;
    float h1 = 1.0 - step(0.32, length(lp2 * vec2(1.0, 1.2) - vec2(-0.014, 0.012)) / 0.085);
    float h2 = 1.0 - step(0.18, length(lp2 - vec2(0.016, 0.018)) / 0.065);
    col = mix(uColorLit, uColorHighlight, clamp(h1 + h2, 0.0, 1.0));
  } else if (uDetailStyle == 17) {
    // Phase 1F Dry-Stone Wall Masonry (Spec C):
    // Large flat irregular stones, ±5% tone shifts, thin dark mortar gaps,
    // VERY sparse thin joint lines, sharp jagged moss caps on top, ragged grass base bite.
    vec2 wallUv = abs(N.x) > abs(N.z) ? vLocalPos.zy : vLocalPos.xy;
    vec2 wob = vec2(
      gxFbm2(wallUv * 2.6 + vec2(1.7, 5.2)) - 0.5,
      gxFbm2(wallUv * 2.8 + vec2(8.3, 2.4)) - 0.5
    ) * 0.055;
    vec2 p = wallUv + wob;

    // 3 irregular course heights along Y
    float rowScale = 2.85;
    float yScaled = p.y * rowScale;
    float rowId = floor(yScaled);
    float rowF = fract(yScaled);

    // Varied stone widths per course via staggered horizontal stretch
    float rowWidthScale = mix(0.95, 1.45, gxHash21(vec2(rowId, 7.1)));
    float rowOff = gxHash21(vec2(rowId, 3.7)) * 2.1;
    float xScaled = p.x * rowWidthScale + rowOff;
    float colId = floor(xScaled);
    float colF = fract(xScaled);
    float stoneHash = gxHash21(vec2(colId + rowId * 13.7, rowId * 5.3 + 2.1));

    // Per-stone flat tone shift (±5% around warm olive-taupe #969381, occasional cream/cool stone)
    vec3 baseStone = uColorLit;
    if (stoneHash > 0.78) {
      baseStone = mix(uColorLit, uColorHighlight, 0.65); // cream accent stone
    } else if (stoneHash < 0.16) {
      baseStone = mix(uColorLit, uColorShadow, 0.45); // cool shadow stone
    }
    float toneShift = (stoneHash - 0.5) * 0.10; // ±5% value shift
    vec3 stoneCol = baseStone * (1.0 + toneShift);
    stoneCol *= mix(0.84, 1.0, litBand);
    stoneCol *= (1.0 + gxPainterlyMottle(vWorldPos, 0.72) * 0.035);
    col = stoneCol;

    // Thin dark mortar gaps between stones
    float dHoriz = min(rowF, 1.0 - rowF) / rowScale;
    float dVert = min(colF, 1.0 - colF) / rowWidthScale;
    float dEdge = min(dHoriz, dVert);
    float mortarW = 0.022;
    if (dEdge < mortarW && N.y < 0.58) {
      col = vec3(0.036, 0.044, 0.042); // dark thin mortar gap (~#363c3a linear)
      // Sparse thin hand-drawn joint ink line (~40% of mortar joints only!)
      float jointGate = step(0.58, gxHash21(vec2(colId * 3.1, rowId * 7.7))) * step(0.32, gxNoise2(wallUv * 4.5));
      if (dEdge < mortarW * 0.55 && jointGate > 0.5) {
        detailInk = max(detailInk, 0.72);
      }
    }

    // Sharp jagged moss caps on top coping planes (N.y > 0.45) spilling slightly over lip
    vec3 mossCol = mix(uAccentShadow, uAccentColor, litBand);
    float jagN = gxFbm3(vWorldPos * 2.6 + vec3(2.2, 5.1, 3.8));
    float jagFine = (gxNoise3(vWorldPos * 6.5) - 0.5) * 0.22;
    float holeNoise = gxNoise3(vWorldPos * 5.2 + vec3(1.4, 7.1, 4.9));
    float isTopMoss = step(0.45, N.y) * step(0.38, jagN + jagFine) * step(0.22, holeNoise);
    float lipMoss = step(0.95, vLocalPos.y) * step(0.56, jagN + jagFine) * step(0.24, holeNoise);
    if (max(isTopMoss, lipMoss) > 0.5) {
      col = mossCol;
      detailInk = 0.0;
    }

    // Ragged meadow grass base bite
    float baseBite = 0.12 + 0.11 * gxFbm3(vWorldPos * vec3(3.2, 1.0, 3.2) + vec3(4.1, 0.0, 2.7));
    if (vLocalPos.y < baseBite) {
      col = mossCol;
      detailInk = 0.0;
    }
  } else if (uDetailStyle == 18) {
    // Phase 1F Cottage Terracotta Roof: flat 2-tone terracotta + faint mottle + sparse drawn tile marks
    float mottle = gxPainterlyMottle(vWorldPos, 0.88);
    col *= (1.0 + mottle * 0.035);
    vec2 rUv = vUv * vec2(10.0, 6.0);
    vec2 cell = floor(rUv);
    vec2 f = fract(rUv);
    float pick = gxHash21(cell + vec2(4.2, 8.1));
    // Sparse horizontal tile course dashes (~22%)
    if (pick > 0.78 && abs(f.y - 0.08) < max(fwidth(f.y) * 1.1, 0.045) && f.x > 0.12 && f.x < 0.82) {
      detailInk = max(detailInk, 0.68);
    }
    // Occasional short vertical tile edge tick (~14%)
    if (pick < 0.14 && abs(f.x - 0.5) < max(fwidth(f.x) * 1.1, 0.04) && f.y > 0.15 && f.y < 0.62) {
      detailInk = max(detailInk, 0.62);
    }
  }

  float idLo = mod(uObjectId, 256.0) / 255.0;
  float idHi = floor(uObjectId / 256.0) / 255.0;

  gColor = vec4(col, 1.0);
  gNormalImp = vec4(normalize(vViewNormal) * 0.5 + 0.5, clamp(uImportance, 0.0, 1.0));
  gMeta = vec4(idLo, idHi, 0.0, clamp(detailInk, 0.0, 1.0));
}
`;

export const SHADOW_DEPTH_VERT = /* glsl */ `
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SHADOW_DEPTH_FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 fragColor;
void main() {
  fragColor = vec4(1.0);
}
`;
