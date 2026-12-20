import * as THREE from 'three';
import { GLSL_NOISE_HELPERS } from '../../shaders/noise.glsl';

const SMOKE_VERT = /* glsl */ `
uniform float uSize;
out vec2 vUv;

void main() {
  vUv = uv;
  // Camera-facing billboard anchored to instance center
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz + (right * position.x + up * position.y) * uSize;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

/**
 * Flat cut-paper scalloped chimney smoke puff shader (MRT GLSL3):
 *   - 5 smooth-unioned scalloped cloud lobes (zero faceted spheres!)
 *   - Flat off-white fill (#f0efe4) + cool-grey underside band (#c2cdc7)
 *   - Thin crisp ink outline (#262f35)
 *   - Jagged noise erosion dissolve (discard, NO alpha blending!) over final 35% of life
 */
const SMOKE_FRAG = /* glsl */ `
precision highp float;

uniform float uLife;     // 0 spawn .. 1 dissolved
uniform float uSeed;
uniform float uObjectId;
uniform vec3 uLitCol;
uniform vec3 uShadeCol;
uniform vec3 uInkCol;

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  vec2 p = vUv * 2.0 - 1.0;

  // 5 organic scalloped puff lobes gently shifting as puff rises
  float drift = uLife * 0.16;
  float d = length(p - vec2(0.0, -0.02)) - 0.50;
  d = smin(d, length(p - vec2(-0.38, 0.04 + drift * 0.4)) - 0.36, 0.18);
  d = smin(d, length(p - vec2(0.36, 0.08 - drift * 0.2)) - 0.38, 0.18);
  d = smin(d, length(p - vec2(-0.14, 0.32 + drift * 0.3)) - 0.34, 0.18);
  d = smin(d, length(p - vec2(0.18, -0.28)) - 0.32, 0.18);

  // Jagged multi-frequency cut-paper erosion along outer puff edges + dissolve in final 38%
  float nEdge = gxFbm2(p * 3.6 + vec2(uSeed * 4.3, uSeed * 1.9 + uLife * 0.8));
  float nJag = gxNoise2(p * 9.5 + vec2(uSeed * 2.7, uLife * 1.4)) - 0.5;
  float erode = smoothstep(0.56, 0.98, uLife);
  float sdf = d + (nEdge - 0.5) * 0.20 + nJag * (0.09 + erode * 0.16) + erode * 0.76;

  // Irregular dissolving holes during final stage (NO alpha blending!)
  if (erode > 0.02) {
    float hole = gxNoise2(p * 5.2 + vec2(uSeed * 9.1, uLife * 0.9));
    if (hole < erode * 0.68) discard;
  }

  if (sdf > 0.0) discard;

  // Cool-grey underside cut-paper shadow band
  float shadeLine = -0.14 + (nEdge - 0.5) * 0.18;
  vec3 col = p.y < shadeLine ? uShadeCol : uLitCol;

  // Thin crisp dark outline tracing outer edge AND eroding interior rim
  float outlineW = 0.038;
  if (sdf > -outlineW) {
    col = uInkCol;
  }

  float idLo = mod(uObjectId, 256.0) / 255.0;
  float idHi = floor(uObjectId / 256.0) / 255.0;
  gColor = vec4(col, 1.0);
  gNormalImp = vec4(0.5, 0.72, 0.8, 0.28);
  gMeta = vec4(idLo, idHi, 0.0, 0.0);
}
`;

export interface VistaSmokeHandle {
  group: THREE.Group;
  update(timeSec: number, reducedMotion?: boolean): void;
  dispose(): void;
}

/**
 * Pool of 10 scalloped flat cut-paper smoke puffs spawning every ~0.8 s above the cottage chimney,
 * drifting gently with wind, growing 1.0x -> 1.8x, dissolving by jagged noise erosion.
 */
export function buildVistaSmoke(chimneyWorldTop: THREE.Vector3): VistaSmokeHandle {
  const group = new THREE.Group();
  const puffCount = 10;
  const spawnEvery = 0.80;
  const lifeDur = puffCount * spawnEvery; // 8.0 s total plume height
  const quadGeo = new THREE.PlaneGeometry(1, 1);

  const puffs: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial; idx: number }> = [];
  const lit = new THREE.Color('#f0efe4');
  const shade = new THREE.Color('#c3cec8');
  const ink = new THREE.Color('#262f35');

  for (let i = 0; i < puffCount; i++) {
    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SMOKE_VERT,
      fragmentShader: SMOKE_FRAG,
      depthWrite: true,
      uniforms: {
        uSize: { value: 0.56 },
        uLife: { value: 0 },
        uSeed: { value: 1.7 + i * 3.13 },
        uObjectId: { value: 0 },
        uLitCol: { value: lit },
        uShadeCol: { value: shade },
        uInkCol: { value: ink },
      },
    });
    const m = new THREE.Mesh(quadGeo, mat);
    m.userData.noShadowCast = true;
    group.add(m);
    puffs.push({ mesh: m, mat, idx: i });
  }

  return {
    group,
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;
      for (let i = 0; i < puffCount; i++) {
        const p = puffs[i];
        const age = (t + i * spawnEvery) % lifeDur;
        const life = age / lifeDur;
        p.mat.uniforms.uLife.value = life;
        // Grows smoothly 1.0x -> 1.8x with gentle billowing curve & organic overlap
        p.mat.uniforms.uSize.value = 0.62 * (1.0 + life * 0.82);
        const windX = Math.pow(life, 1.35) * 2.15 + Math.sin(life * 5.2 + i * 1.4) * 0.22;
        const riseY = life * 2.65 + Math.cos(life * 3.8 + i) * 0.08;
        const driftZ = -life * 0.40;
        p.mesh.position.set(
          chimneyWorldTop.x + windX,
          chimneyWorldTop.y + 0.05 + riseY,
          chimneyWorldTop.z + driftZ,
        );
        p.mesh.visible = life < 0.98;
      }
    },
    dispose() {
      quadGeo.dispose();
      puffs.forEach((p) => p.mat.dispose());
    },
  };
}
