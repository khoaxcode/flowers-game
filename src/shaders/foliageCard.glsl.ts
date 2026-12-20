import { GLSL_NOISE_HELPERS } from './noise.glsl';

/**
 * Alpha-tested instanced leaf-cluster card shaders (GLSL ES 3.00).
 * - Billboards face camera with seeded roll, keeping smooth crown-spherical normals
 *   so 3-4 flat cut-paper light bands read coherently across 40-150 overlapping clusters.
 * - Atlas packing (3x3, 1536x1536, NoColorSpace):
 *     R = 3-tone interlocking patch value, G = hand-inked micro leaf marks & notch rims,
 *     B = painterly cluster mottle, A = alpha-test scalloped silhouette with cutout holes.
 * - Shadow pass expands the exact same billboards facing the sun camera and alpha-tests
 *   for real scalloped, dappled leafy shadows.
 */
export const FOLIAGE_CARD_VERT = /* glsl */ `
uniform mat4 uShadowMatrix;
uniform vec3 uSunDir;

in vec3 aCardOffset;
in vec3 aSphereNormal;
in vec4 aCardParams; // x=radius, y=rollRad, z=signedTile (abs-1 = 0..8, sign=flipU), w=shadeJitter
in float aSubId;

out vec2 vTileUv;
out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec3 vViewNormal;
out vec4 vShadowCoord;
out float vCardJitter;
out float vSubId;

void main() {
  float radius = aCardParams.x;
  float roll = aCardParams.y;
  float signedTile = aCardParams.z;
  float flipU = signedTile < 0.0 ? 1.0 : 0.0;
  float tileIdx = max(0.0, floor(abs(signedTile) + 0.5) - 1.0);
  vCardJitter = aCardParams.w;
  vSubId = aSubId;

  float modelScale = length(vec3(modelMatrix[0].xyz));
  vec3 centerWorld = (modelMatrix * vec4(aCardOffset, 1.0)).xyz;

  vec3 camRight = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 camUp = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));

  float cr = cos(roll);
  float sr = sin(roll);
  vec2 q = position.xy; // -1..1
  vec2 qr = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr);
  float worldR = radius * modelScale;
  vec3 worldPos = centerWorld + (camRight * qr.x + camUp * qr.y) * worldR;

  // Spherical faked normal rotated into world space, softly domed toward card rim
  vec3 sphereN = normalize(mat3(modelMatrix) * aSphereNormal);
  vec3 cardDomedN = normalize(sphereN + (camRight * qr.x + camUp * qr.y) * 0.22);

  vWorldPos = worldPos;
  vWorldNormal = cardDomedN;
  // Pure smooth crown-spherical view normal avoids noisy crease lines across inner cards
  vViewNormal = normalize(mat3(viewMatrix) * sphereN);
  // Nudge shadow lookup gently toward sun so clusters receive neighbor-tree shadows without acne
  vShadowCoord = uShadowMatrix * vec4(centerWorld + normalize(uSunDir) * (worldR * 0.35), 1.0);

  // 3x3 atlas UV (Canvas row 0 maps to WebGL vMax = 1.0 with flipY = true)
  float col = mod(tileIdx, 3.0);
  float row = floor(tileIdx / 3.0);
  float inset = 2.0 / 1536.0;
  vec2 localUv = uv;
  if (flipU > 0.5) localUv.x = 1.0 - localUv.x;
  vTileUv = vec2(
    (col / 3.0) + mix(inset, (1.0 / 3.0) - inset, localUv.x),
    (1.0 - (row + 1.0) / 3.0) + mix(inset, (1.0 / 3.0) - inset, localUv.y)
  );

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const FOLIAGE_CARD_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uLeafAtlas;
uniform vec3 uColorDeep;
uniform vec3 uColorShadow;
uniform vec3 uColorLit;
uniform vec3 uColorHighlight;
uniform vec3 uSunDir;
uniform sampler2D uShadowMap;
uniform float uShadowTexelSize;
uniform float uShadowWarp;
uniform float uTerminatorWarp;
uniform float uImportance;
uniform float uObjectId;
uniform float uReceiveShadow;

in vec2 vTileUv;
in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec3 vViewNormal;
in vec4 vShadowCoord;
in float vCardJitter;
in float vSubId;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

float sampleFoliageShadow(float nDotL) {
  if (uReceiveShadow < 0.5) return 1.0;
  vec3 sc = vShadowCoord.xyz / max(vShadowCoord.w, 0.0001);
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 || sc.z < 0.0) {
    return 1.0;
  }
  float bias = 0.0022 + 0.003 * (1.0 - max(nDotL, 0.0));
  float refZ = sc.z - bias;
  float t = uShadowTexelSize * 1.5;
  float acc = 0.0;
  acc += refZ <= texture(uShadowMap, sc.xy).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, sc.xy + vec2(t, 0.0)).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, sc.xy - vec2(t, 0.0)).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, sc.xy + vec2(0.0, t)).r ? 1.0 : 0.0;
  acc += refZ <= texture(uShadowMap, sc.xy - vec2(0.0, t)).r ? 1.0 : 0.0;
  float jagged = (gxNoise3(vWorldPos * 3.8) - 0.5) * 0.18 * uShadowWarp;
  return step(0.45 + jagged, acc * 0.2);
}

void main() {
  vec4 atlas = texture(uLeafAtlas, vTileUv);

  // Mip-compensated alpha test (strictly no blending)
  float uvDeriv = max(length(dFdx(vTileUv)), length(dFdy(vTileUv)));
  float alphaCut = clamp(0.46 - uvDeriv * 3.8, 0.28, 0.46);
  if (atlas.a < alphaCut) discard;

  vec3 N = normalize(vWorldNormal);
  float nDotL = dot(N, normalize(uSunDir));
  float castShadow = sampleFoliageShadow(nDotL);

  // Calm unified cut-paper crown massing (matching ref_nature #157/#211 without high-contrast card confetti)
  float globalScale = max(uTerminatorWarp / 0.22, 0.0);
  float worldWarp = (gxFbm3(vWorldPos * 1.15 + vec3(2.3, 0.8, 5.1)) - 0.46) * 0.24 * globalScale;
  float localPatch = (atlas.r - 0.5) * 0.22;
  float shadeVal = nDotL + worldWarp + localPatch + vCardJitter * 0.28;

  // 4-band flat cut-paper greens: calm unified massing without self-shadow card speckle
  vec3 col = mix(uColorDeep, uColorShadow, 0.45);
  col = mix(col, uColorShadow, step(-0.38, shadeVal));
  col = mix(col, uColorLit, step(-0.04, shadeVal) * mix(0.84, 1.0, castShadow));
  col = mix(col, uColorHighlight, step(0.42, shadeVal) * castShadow);

  // Soft low-contrast painterly value mottle (±3%)
  float wMottle = clamp((gxFbm3(vWorldPos * 0.90 + vec3(4.1, 7.2, 1.3)) - 0.46) * 2.2, -1.0, 1.0);
  float mottle = (atlas.b - 0.5) * 0.055 + wMottle * 0.025;
  col *= (1.0 + mottle);

  // Crisp steady thin dark green-grey leaf marks & hole rims from atlas.g
  float detailInk = smoothstep(0.34, 0.56, atlas.g) * 0.68;

  float oid = uObjectId + vSubId;
  float idLo = mod(oid, 256.0) / 255.0;
  float idHi = floor(oid / 256.0) / 255.0;

  gColor = vec4(col, 1.0);
  gNormalImp = vec4(normalize(vViewNormal) * 0.5 + 0.5, clamp(uImportance, 0.0, 1.0));
  gMeta = vec4(idLo, idHi, 0.0, clamp(detailInk, 0.0, 1.0));
}
`;

export const FOLIAGE_SHADOW_VERT = /* glsl */ `
in vec3 aCardOffset;
in vec4 aCardParams;

out vec2 vTileUv;

void main() {
  float radius = aCardParams.x;
  float roll = aCardParams.y;
  float signedTile = aCardParams.z;
  float flipU = signedTile < 0.0 ? 1.0 : 0.0;
  float tileIdx = max(0.0, floor(abs(signedTile) + 0.5) - 1.0);

  float modelScale = length(vec3(modelMatrix[0].xyz));
  vec3 centerWorld = (modelMatrix * vec4(aCardOffset, 1.0)).xyz;
  vec3 camRight = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
  vec3 camUp = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));

  float cr = cos(roll);
  float sr = sin(roll);
  vec2 q = position.xy;
  vec2 qr = vec2(q.x * cr - q.y * sr, q.x * sr + q.y * cr);
  vec3 worldPos = centerWorld + (camRight * qr.x + camUp * qr.y) * (radius * modelScale * 0.96);

  float col = mod(tileIdx, 3.0);
  float row = floor(tileIdx / 3.0);
  float inset = 2.0 / 1536.0;
  vec2 localUv = uv;
  if (flipU > 0.5) localUv.x = 1.0 - localUv.x;
  vTileUv = vec2(
    (col / 3.0) + mix(inset, (1.0 / 3.0) - inset, localUv.x),
    (1.0 - (row + 1.0) / 3.0) + mix(inset, (1.0 / 3.0) - inset, localUv.y)
  );

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const FOLIAGE_SHADOW_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uLeafAtlas;
in vec2 vTileUv;
layout(location = 0) out vec4 fragColor;

void main() {
  if (texture(uLeafAtlas, vTileUv).a < 0.44) discard;
  fragColor = vec4(1.0);
}
`;
