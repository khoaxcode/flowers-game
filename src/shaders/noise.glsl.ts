/**
 * Procedural 2D / 3D hash, value noise, and multi-octave fBM helpers for GLSL ES 3.00.
 * Used across sky dome streaks, cut-paper terminator warping, surface details, and ink wobble.
 */
export const GLSL_NOISE_HELPERS = /* glsl */ `
float gxHash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float gxHash31(vec3 p) {
  p = fract(p * vec3(0.1031, 0.11369, 0.13787));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float gxNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = gxHash21(i);
  float b = gxHash21(i + vec2(1.0, 0.0));
  float c = gxHash21(i + vec2(0.0, 1.0));
  float d = gxHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float gxNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = gxHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = gxHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = gxHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = gxHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = gxHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = gxHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = gxHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = gxHash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float gxFbm2(vec2 p) {
  float sum = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    sum += amp * gxNoise2(p);
    p = rot * p * 2.07 + vec2(17.1, 31.7);
    amp *= 0.48;
  }
  return sum;
}

float gxFbm3(vec3 p) {
  float sum = 0.0;
  float amp = 0.54;
  for (int i = 0; i < 3; i++) {
    sum += amp * gxNoise3(p);
    p = p * 2.13 + vec3(11.3, 27.9, 5.7);
    amp *= 0.48;
  }
  return sum;
}
`;
