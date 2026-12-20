import { GLSL_NOISE_HELPERS } from './noise.glsl';

/**
 * 2-tone flat streaky sky dome rendered directly into the MRT G-buffer.
 * Dominant teal base (#64c0bc) with thin, long diagonal torn mint ribbons (#95e2d3).
 * Coverage controlled via uCloudThreshold (~0.635 for ref_02 15-20%, ~0.555 for ref_05 35-40%).
 */
export const SKY_DOME_VERT = /* glsl */ `
out vec3 vDir;

void main() {
  vDir = normalize(position);
  vec4 clipPos = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = clipPos.xyww;
}
`;

export const SKY_DOME_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSkyBase;
uniform vec3 uSkyCloud;
uniform float uCloudThreshold;
uniform float uTime;

in vec3 vDir;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

void main() {
  vec3 d = normalize(vDir);

  // Cylindrical sky projection keeps streaks sweeping naturally across wide FOV
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y, -0.99, 0.99));

  // Tilt ribbons ~17 degrees off vertical (diagonal brush strokes)
  float tilt = 0.30;
  float ca = cos(tilt);
  float sa = sin(tilt);
  vec2 uv = vec2(az * ca - el * sa, az * sa + el * ca);

  // Strongly stretched thin diagonal ribbons (~5.2:1 aspect, richer streaks!)
  vec2 streakUv = vec2(uv.x * 5.8, uv.y * 1.15) + vec2(uTime * 0.008, -uTime * 0.0025);

  // Domain warp yields jagged torn brush silhouettes without turning blobs wide
  float warpX = (gxFbm2(streakUv * vec2(0.95, 2.5) + vec2(3.1, 8.7)) - 0.5) * 0.90;
  float warpY = (gxFbm2(streakUv * vec2(2.1, 0.75) + vec2(14.2, 2.4)) - 0.5) * 0.62;
  vec2 warped = streakUv + vec2(warpX, warpY);

  float ribbons = gxFbm2(warped * vec2(1.32, 0.90));
  float tornCut = gxNoise2(warped * vec2(3.2, 1.8) + vec2(5.4, 1.3));
  float field = ribbons * 0.82 + tornCut * 0.24;

  // Sparse tiny detached cloud wisps flanking main diagonal streaks
  float wispNoise = gxNoise2(vec2(uv.x * 16.0, uv.y * 3.5) + vec2(uTime * 0.012, 9.1));
  float wispMask = step(0.92, wispNoise);

  // Base teal #64c0bc always dominates cleanly; threshold sets ~18% (hill) vs ~35% (plaza)
  float aboveHorizon = smoothstep(-0.20, 0.12, d.y);
  float shaped = field * mix(0.72, 1.08, aboveHorizon);
  float cloudMask = max(step(uCloudThreshold, shaped), wispMask * aboveHorizon);

  vec3 color = mix(uSkyBase, uSkyCloud, cloudMask);

  gColor = vec4(color, 1.0);
  gNormalImp = vec4(0.5, 0.5, 1.0, 0.16);
  // gMeta.b encodes sky band (0.50 = base teal, 1.00 = mint cloud streak) for thin teal outline
  gMeta = vec4(0.0, 0.0, mix(0.50, 1.00, cloudMask), 0.0);
}
`;
