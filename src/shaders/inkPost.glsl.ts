import { GLSL_NOISE_HELPERS } from './noise.glsl';

/**
 * Fullscreen screen-space hand-inked post pass (GLSL ES 3.00).
 * Phase 1 Overhaul:
 *   - 1.2-2.0 px low-frequency UV wobble (0 Hz locked on world)
 *   - ±35% pen-pressure variable width + clear bold-silhouette vs thin-interior split
 *   - True tangent-aligned dash/break gaps (~14-20% silhouettes, ~30-38% creases) using min()
 *   - Thin dark-teal outline (#356e6d) on EVERY sky cloud streak
 *   - Exact linear -> sRGB encoding + #1e272c dark-floor clamp (zero pure #000000)
 */
export const INK_POST_VERT = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const INK_POST_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uColorTex;
uniform sampler2D uNormalImpTex;
uniform sampler2D uMetaTex;
uniform sampler2D uDepthTex;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;

uniform vec3 uInkPrimary;
uniform vec3 uInkSoft;
uniform vec3 uInkCloud;
uniform float uLineWidthScale;
uniform float uWobbleAmpPx;
uniform float uDashStrength;
uniform float uDepthThresh;
uniform float uNormalThresh;
uniform int uDebugView;

in vec2 vUv;
out vec4 fragColor;

${GLSL_NOISE_HELPERS}

float linearizeDepth(float d) {
  float ndc = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(uFar + uNear - ndc * (uFar - uNear), 0.0001);
}

int decodeId(vec2 rg) {
  return int(floor(rg.x * 255.0 + 0.5)) + int(floor(rg.y * 255.0 + 0.5)) * 256;
}

vec3 idToDebugColor(int id) {
  float fid = float(id);
  return vec3(
    fract(sin(fid * 12.9898) * 43758.5453),
    fract(sin(fid * 78.2330) * 19283.3451),
    fract(sin(fid * 39.4250) * 51829.8123)
  );
}

vec3 linearToSRGB(vec3 lin) {
  vec3 c = clamp(lin, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}

void main() {
  vec2 texel = 1.0 / uResolution;
  vec2 px = gl_FragCoord.xy;

  // 1. Expressive 1-2 px low-frequency UV wobble (world static at 0 Hz)
  float wx = (gxNoise2(px * 0.014 + vec2(4.7, 13.3)) - 0.5) * 2.4
           + (gxNoise2(px * 0.041 + vec2(8.2, 1.9)) - 0.5) * 0.8;
  float wy = (gxNoise2(px * 0.014 + vec2(19.1, 2.8)) - 0.5) * 2.4
           + (gxNoise2(px * 0.041 + vec2(2.7, 14.6)) - 0.5) * 0.8;
  vec2 wobblePx = vec2(wx, wy) * uWobbleAmpPx;

  vec2 edgeUv = clamp(vUv + wobblePx * texel, vec2(0.001), vec2(0.999));
  vec2 colUv = clamp(vUv + wobblePx * 0.16 * texel, vec2(0.001), vec2(0.999));

  vec3 baseCol = texture(uColorTex, colUv).rgb;
  vec4 cNI = texture(uNormalImpTex, edgeUv);
  vec4 cMeta = texture(uMetaTex, edgeUv);
  float cDepthRaw = texture(uDepthTex, edgeUv).r;
  float cDepth = linearizeDepth(cDepthRaw);
  vec3 cNorm = normalize(cNI.xyz * 2.0 - 1.0);
  float cImp = cNI.a;
  int cId = decodeId(cMeta.rg);
  float cSkyBand = cMeta.b;
  bool cIsSky = cSkyBand > 0.25;
  bool isPreInked = !cIsSky && cImp < 0.12;
  bool isGrassStroke = isPreInked && cImp < 0.08;
  bool isPebbleOrFarDot = isPreInked && cImp >= 0.08;
  bool isVeg = !cIsSky && cImp >= 0.12 && cImp <= 0.42;
  bool isCrown = isVeg && cImp < 0.34;
  bool isLeafOrFlower = isVeg && cImp >= 0.34;
  bool isRock = !cIsSky && cImp > 0.42 && cImp <= 0.56;
  bool isArch = !cIsSky && cImp > 0.56;
  // Pre-inked ground flora uses colUv so razor-sharp 512px nib strokes never drift off cards!
  vec2 detailUv = isPreInked ? colUv : (isVeg ? mix(colUv, edgeUv, 0.25) : edgeUv);
  float cDetailInk = texture(uMetaTex, detailUv).a;

  if (uDebugView == 1) {
    fragColor = vec4(max(linearToSRGB(baseCol), vec3(0.118, 0.153, 0.173)), 1.0);
    return;
  } else if (uDebugView == 2) {
    fragColor = vec4(cNI.xyz, 1.0);
    return;
  } else if (uDebugView == 3) {
    vec3 dbg = cIsSky
      ? mix(vec3(0.39, 0.75, 0.74), vec3(0.58, 0.89, 0.83), step(0.75, cSkyBand))
      : idToDebugColor(cId);
    fragColor = vec4(dbg, 1.0);
    return;
  }

  // 2. 4-class ink hierarchy:
  //    - Pre-inked grass strokes (cImp < 0.08): dark green (#2c5f3a), no screen-space sil/crease
  //    - Vegetation (0.12..0.42): THIN & STEADY line (±12% pressure, dark green-grey #263831)
  //    - Rocks (0.42..0.56): outer silhouette ONLY (ZERO per-facet creases!), thin steady line
  //    - Architecture/hero/pots (> 0.56): thicker, more varied expressive ink line
  float baseR = clamp(uResolution.y * 0.00120 * uLineWidthScale, 0.86, 2.35);
  float p1 = gxNoise2(px * 0.016 + vec2(11.3, 5.7));
  float p2 = gxNoise2(px * 0.048 + vec2(2.9, 17.4));
  float vegPressure = 0.88 + 0.24 * p1;
  float archPressure = 0.66 + 0.66 * mix(p1, p2, 0.35);
  float distScale = mix(1.04, 0.80, smoothstep(5.0, 44.0, cDepth));

  float impScale = mix(0.86, 1.32, cImp);
  float rSil = isVeg
    ? clamp(baseR * 0.36 * vegPressure * distScale, 0.42, 0.80)
    : isRock
      ? clamp(baseR * 0.48 * vegPressure * distScale, 0.48, 1.00)
      : clamp(baseR * impScale * archPressure * distScale, 0.84, 2.65);
  float rCrease = clamp(baseR * 0.42 * archPressure * mix(1.04, 0.78, smoothstep(6.0, 38.0, cDepth)), 0.52, 1.04);

  float grazing = 1.0 - abs(cNorm.z);
  float depthMult = isCrown ? 3.4 : (isLeafOrFlower ? 1.0 : 1.0);
  float depthLimit = uDepthThresh * (1.0 + 4.8 * grazing * grazing) * (0.58 + 0.06 * cDepth) * depthMult;

  vec2 dirs[8];
  dirs[0] = vec2(1.0, 0.0);
  dirs[1] = vec2(-1.0, 0.0);
  dirs[2] = vec2(0.0, 1.0);
  dirs[3] = vec2(0.0, -1.0);
  dirs[4] = vec2(0.7071, 0.7071);
  dirs[5] = vec2(-0.7071, 0.7071);
  dirs[6] = vec2(0.7071, -0.7071);
  dirs[7] = vec2(-0.7071, -0.7071);

  float silEdge = 0.0;
  float gradX = 0.0;
  float gradY = 0.0;

  // One-sided silhouette ownership: foreground object owns outer ink stroke cleanly
  if (!isPreInked) {
    for (int i = 0; i < 8; i++) {
      vec2 nUv = clamp(edgeUv + dirs[i] * rSil * texel, vec2(0.001), vec2(0.999));
      vec4 nMeta = texture(uMetaTex, nUv);
      float nDepth = linearizeDepth(texture(uDepthTex, nUv).r);
      int nId = decodeId(nMeta.rg);
      bool nIsSky = nMeta.b > 0.25;

      float dDiff = 0.0;
      float idHit = 0.0;

      if (cIsSky && nIsSky) {
        continue;
      } else if (!cIsSky && nIsSky) {
        silEdge = 1.0;
        idHit = 1.0;
      } else if (cIsSky && !nIsSky) {
        continue;
      } else {
        dDiff = (nDepth - cDepth) / max(depthLimit, 0.001);
        float idDepthBias = isCrown ? 0.55 : 0.04;
        if (nId != cId && cDepth <= nDepth + 0.04 && (!isCrown || (nDepth - cDepth) > idDepthBias)) {
          idHit = 1.0;
        }
        float dHit = smoothstep(0.92, 1.50, dDiff);
        silEdge = max(silEdge, max(dHit, idHit));
      }

      float gSignal = max(dDiff * 0.65, idHit);
      gradX += dirs[i].x * gSignal;
      gradY += dirs[i].y * gSignal;
    }
  }

  // Interior normal creases ONLY for architecture/hero/pots (NEVER on foliage or planar rocks!)
  float creaseEdge = 0.0;
  if (isArch) {
    for (int i = 0; i < 4; i++) {
      vec2 nUv = clamp(edgeUv + dirs[i * 2] * rCrease * texel, vec2(0.001), vec2(0.999));
      vec4 nMeta = texture(uMetaTex, nUv);
      if (nMeta.b > 0.25) continue;
      if (decodeId(nMeta.rg) != cId) continue;
      vec3 nNorm = normalize(texture(uNormalImpTex, nUv).xyz * 2.0 - 1.0);
      float dotDiff = 1.0 - dot(cNorm, nNorm);
      float cHit = smoothstep(uNormalThresh, uNormalThresh + 0.13, dotDiff);
      creaseEdge = max(creaseEdge, cHit);
      gradX += dirs[i * 2].x * cHit * 0.55;
      gradY += dirs[i * 2].y * cHit * 0.55;
    }
  }

  // Thin crisp dark-teal outline on EVERY cloud streak & wisp
  float cloudEdge = 0.0;
  if (cIsSky) {
    float rCloud = clamp(uResolution.y * 0.0010, 0.78, 1.32);
    for (int i = 0; i < 8; i++) {
      vec2 nUv = clamp(edgeUv + dirs[i] * rCloud * texel, vec2(0.001), vec2(0.999));
      vec4 nMeta = texture(uMetaTex, nUv);
      if (nMeta.b > 0.25 && abs(cSkyBand - nMeta.b) > 0.35) {
        if (cSkyBand > 0.75) {
          cloudEdge = 1.0;
          gradX += dirs[i].x;
          gradY += dirs[i].y;
        }
      }
    }
  }

  // 3. Tangent-aligned dash breaks using min() so true 12-20% random gaps occur!
  vec2 gDir = vec2(gradX, gradY);
  float gLen = length(gDir);
  vec2 normDir = gLen > 0.001 ? gDir / gLen : vec2(0.0, 1.0);
  vec2 tang = vec2(-normDir.y, normDir.x);

  float along = dot(px, tang);
  float across = dot(px, normDir);

  float dashA = gxNoise2(vec2(along * 0.017, floor(across * 0.045) * 4.3 + 2.1));
  float dashB = gxNoise2(vec2(along * 0.052 + 9.4, floor(across * 0.08) * 3.1));
  float dashVal = min(dashA, dashB * 1.18);

  // Slight tapered nib overshoot at sharp joints / corners (±2.2px along tangent)
  float endTaper = smoothstep(0.05, 0.36, dashVal);
  float jointOver = 0.0;
  if (isArch && silEdge < 0.5 && creaseEdge < 0.5) {
    vec2 tUvA = clamp(edgeUv + tang * (1.8 * texel), vec2(0.001), vec2(0.999));
    vec2 tUvB = clamp(edgeUv - tang * (1.8 * texel), vec2(0.001), vec2(0.999));
    float dA = linearizeDepth(texture(uDepthTex, tUvA).r);
    float dB = linearizeDepth(texture(uDepthTex, tUvB).r);
    if (abs(dA - dB) > depthLimit * 1.55 && gxHash21(floor(px * 0.08)) > 0.48) {
      jointOver = 0.42;
    }
  }

  float vegSilMask = mix(1.0, smoothstep(0.03, 0.09, dashVal), uDashStrength * 0.35);
  float silMask = isVeg
    ? vegSilMask
    : mix(1.0, smoothstep(0.12, 0.25, dashVal) * mix(0.55, 1.0, endTaper), uDashStrength);
  float creaseMask = mix(1.0, smoothstep(0.26, 0.42, dashVal) * mix(0.45, 1.0, endTaper), uDashStrength);

  float cloudDash = min(
    gxNoise2(vec2(along * 0.018 + 3.1, across * 0.03 + 7.2)),
    gxNoise2(vec2(along * 0.045 + 1.9, across * 0.06 + 4.4)) * 1.25
  );
  float cloudMask = mix(1.0, smoothstep(0.12, 0.22, cloudDash), max(0.55, uDashStrength * 0.75));

  float distFade = cIsSky ? 1.0 : mix(1.0, 0.78, smoothstep(22.0, 56.0, cDepth));

  float wSil = max(silEdge * silMask, jointOver) * distFade * (isVeg ? 0.86 : isRock ? 0.88 : 1.0);
  float wCrease = creaseEdge * creaseMask * distFade * 0.82;
  float wDetail = (isPreInked || isVeg || isRock)
    ? cDetailInk * distFade * (isGrassStroke ? 0.88 : isPebbleOrFarDot ? 0.90 : isVeg ? 0.86 : 0.84)
    : cDetailInk * mix(1.0, smoothstep(0.16, 0.28, dashVal), uDashStrength * 0.65) * distFade * 0.86;
  float wCloud = cIsSky ? cloudEdge * cloudMask * 0.76 : 0.0;

  // Linear-space ink colors per class (zero pure black!)
  vec3 grassInkCol = vec3(0.025, 0.115, 0.042);     // dark grass green ~#2c5f3a
  vec3 pebbleInkCol = vec3(0.027, 0.048, 0.039);    // thin dark green-grey ~#2e3e37
  vec3 vegInkCol = vec3(0.020, 0.040, 0.031);       // dark green-grey ~#263831

  vec3 silInkCol = isVeg ? vegInkCol : isRock ? pebbleInkCol : uInkPrimary;
  vec3 detailInkCol = isGrassStroke
    ? grassInkCol
    : isPebbleOrFarDot
      ? pebbleInkCol
      : isVeg
        ? vegInkCol
        : isRock
          ? pebbleInkCol
          : mix(uInkPrimary, uInkSoft, 0.45);

  if (uDebugView == 4) {
    vec3 paper = vec3(0.955, 0.948, 0.905);
    vec3 outCol = mix(paper, uInkCloud, wCloud);
    outCol = mix(outCol, mix(uInkPrimary, uInkSoft, 0.28), wCrease);
    outCol = mix(outCol, detailInkCol, wDetail);
    outCol = mix(outCol, silInkCol, wSil);
    fragColor = vec4(linearToSRGB(outCol), 1.0);
    return;
  }

  vec3 finalLin = baseCol;
  finalLin = mix(finalLin, uInkCloud, wCloud);
  finalLin = mix(finalLin, mix(uInkPrimary, uInkSoft, 0.35), wCrease);
  finalLin = mix(finalLin, detailInkCol, wDetail);
  finalLin = mix(finalLin, silInkCol, wSil);

  vec3 finalSrgb = linearToSRGB(finalLin);
  finalSrgb = max(finalSrgb, vec3(0.118, 0.153, 0.173));

  fragColor = vec4(finalSrgb, 1.0);
}
`;
