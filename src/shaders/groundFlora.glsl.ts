import { GLSL_NOISE_HELPERS } from './noise.glsl';

/**
 * Alpha-tested instanced hand-inked ground flora shaders (GLSL ES 3.00).
 * Atlas packing (4x2, 2048x1024, NoColorSpace):
 *   R = color role (0.16 base shade, 0.48 mid green, 0.85 lighter minty inner stroke, 0.98 cream pebble)
 *   G = crisp tapered hand-inked nib outline mask
 *   B = subtle painterly value mottle
 *   A = alpha-test cutout mask
 *
 * Writes importance = 0.06 (< 0.12) so inkPost suppresses screen-space silhouette
 * thickening and preserves razor-sharp 512px hand-inked blade/sprout strokes!
 */
export const GROUND_FLORA_VERT = /* glsl */ `
uniform mat4 uShadowMatrix;

in vec3 aCardOffset;
in vec3 aGroundNormal;
in vec4 aCardParams; // x=width, y=height, z=signedTile (abs-1 = 0..7, sign=flipU), w=modeFlag (0=upright, 1=flat pebble)

out vec2 vTileUv;
out vec3 vWorldPos;
out vec3 vViewNormal;
out vec4 vShadowCoord;
out float vMode;

void main() {
  float width = aCardParams.x;
  float height = aCardParams.y;
  float signedTile = aCardParams.z;
  float flipU = signedTile < 0.0 ? 1.0 : 0.0;
  float tileIdx = max(0.0, floor(abs(signedTile) + 0.5) - 1.0);
  float mode = aCardParams.w;
  vMode = mode;

  vec3 anchorWorld = (modelMatrix * vec4(aCardOffset, 1.0)).xyz;
  vec3 upN = normalize(mat3(modelMatrix) * aGroundNormal);
  vec3 camPos = (inverse(viewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toCam = normalize(camPos - anchorWorld);

  vec3 worldPos;
  if (mode < 0.5) {
    // Upright Y-billboarded grass fan / curly m-w stroke / sprout facing camera horizontally
    vec3 rightAxis = cross(upN, toCam);
    float rLen = length(rightAxis);
    rightAxis = rLen > 0.001 ? rightAxis / rLen : vec3(1.0, 0.0, 0.0);
    // Tilt very slightly toward camera so elevated views see full lush silhouettes
    vec3 cardUp = normalize(upN + toCam * 0.22);
    float px = position.x * width * 0.5;         // -width/2 .. +width/2
    float py = (position.y * 0.5 + 0.5) * height - 0.025; // bottom anchored gently in soil
    worldPos = anchorWorld + rightAxis * px + cardUp * py;
  } else {
    // Flat ground-hugging cream pebbles / fallen leaf scraps with seeded yaw encoded in mode >= 1
    float yaw = (mode - 1.0) * 6.2831;
    vec3 ref = abs(upN.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 t1 = normalize(cross(upN, ref));
    vec3 t2 = normalize(cross(upN, t1));
    vec3 rt = t1 * cos(yaw) + t2 * sin(yaw);
    vec3 fw = -t1 * sin(yaw) + t2 * cos(yaw);
    worldPos = anchorWorld + upN * 0.024 + rt * (position.x * width * 0.5) + fw * (position.y * height * 0.5);
  }

  vWorldPos = worldPos;
  vViewNormal = normalize(mat3(viewMatrix) * upN);
  vShadowCoord = uShadowMatrix * vec4(anchorWorld + upN * 0.08, 1.0);

  // 4x2 atlas UV (Canvas row 0 maps to WebGL vMax = 1.0)
  float col = mod(tileIdx, 4.0);
  float row = floor(tileIdx / 4.0);
  float inset = 2.0 / 2048.0;
  vec2 localUv = uv;
  if (flipU > 0.5) localUv.x = 1.0 - localUv.x;
  vTileUv = vec2(
    (col / 4.0) + mix(inset, (1.0 / 4.0) - inset, localUv.x),
    (1.0 - (row + 1.0) / 2.0) + mix(inset * 2.0, (1.0 / 2.0) - inset * 2.0, localUv.y)
  );

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

export const GROUND_FLORA_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uGroundAtlas;
uniform vec3 uGrassMid;
uniform vec3 uGrassLight;
uniform vec3 uGrassShadow;
uniform vec3 uPebbleCream;
uniform vec3 uPebbleShadow;
uniform sampler2D uShadowMap;
uniform float uShadowTexelSize;
uniform float uObjectId;

in vec2 vTileUv;
in vec3 vWorldPos;
in vec3 vViewNormal;
in vec4 vShadowCoord;
in float vMode;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

float sampleFloraShadow() {
  vec3 sc = vShadowCoord.xyz / max(vShadowCoord.w, 0.0001);
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0 || sc.z < 0.0) {
    return 1.0;
  }
  float refZ = sc.z - 0.0022;
  return refZ <= texture(uShadowMap, sc.xy).r ? 1.0 : 0.0;
}

void main() {
  vec4 atlas = texture(uGroundAtlas, vTileUv);

  float uvDeriv = max(length(dFdx(vTileUv)), length(dFdy(vTileUv)));
  float alphaCut = clamp(0.42 - uvDeriv * 3.2, 0.24, 0.42);
  if (atlas.a < alphaCut) discard;

  float lit = sampleFloraShadow();
  float role = atlas.r;
  vec3 col;
  if (role > 0.92) {
    col = mix(uPebbleShadow, uPebbleCream, lit);
  } else if (role > 0.68) {
    // Lighter minty inner highlight stroke inside grass blades & sprouts
    col = mix(mix(uGrassShadow, uGrassMid, 0.55), uGrassLight, lit);
  } else if (role < 0.30) {
    // Shaded soil base / stem base
    col = mix(uGrassShadow * 0.88, mix(uGrassShadow, uGrassMid, 0.35), lit);
  } else {
    col = mix(uGrassShadow, uGrassMid, lit);
  }

  float mottle = (atlas.b - 0.5) * 0.07;
  col *= (1.0 + mottle);

  // Crisp dark-green (#2c5f3a) grass/sprout/reed strokes, thin green-grey outline on pebbles
  float detailInk = smoothstep(0.26, 0.54, atlas.g) * 0.88;

  float idLo = mod(uObjectId, 256.0) / 255.0;
  float idHi = floor(uObjectId / 256.0) / 255.0;

  gColor = vec4(col, 1.0);
  // importance 0.05 = dark green grass strokes; 0.10 = cream pebbles (thin dark green-grey)
  gNormalImp = vec4(normalize(vViewNormal) * 0.5 + 0.5, role > 0.92 ? 0.10 : 0.05);
  gMeta = vec4(idLo, idHi, 0.0, clamp(detailInk, 0.0, 1.0));
}
`;
