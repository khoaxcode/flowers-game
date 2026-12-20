import * as THREE from 'three';
import { GLSL_NOISE_HELPERS } from '../../shaders/noise.glsl';
import { TITLE_COLORS } from './titleTokens';

const TITLE_BACKDROP_VERT = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}
`;

/**
 * Flat mint-teal title backdrop rendered into the MRT G-buffer:
 * - Exact sampled mint-teal base (#6dcabb)
 * - Soft posterised lighter swirl/current eddies & curved stream ribbons
 * - Writes gMeta.b = 0.50 (sky band) so the frozen inkPost pass preserves crisp colors without outline noise.
 */
const TITLE_BACKDROP_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uBgTeal;
uniform vec3 uSwirlLight;
uniform vec3 uSwirlMid;
uniform float uTime;
uniform vec2 uParallax;
uniform float uAspect;

in vec2 vUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

float organicMistBlob(vec2 p, vec2 center, float radius, float seed, float time) {
  vec2 d = p - center;
  float r = length(d);
  vec2 warp = vec2(
    gxFbm2(d * 5.2 + vec2(seed, time * 0.08)) - 0.5,
    gxFbm2(d * 5.6 + vec2(seed + 7.1, -time * 0.07)) - 0.5
  ) * (radius * 0.52);
  float rw = length(d + warp);
  return smoothstep(radius, radius * 0.62, rw);
}

float organicCurrentArc(vec2 p, vec2 center, float radius, float phase, float seed) {
  vec2 d = p - center;
  vec2 warp = vec2(
    gxFbm2(d * 4.5 + vec2(seed + 3.2, phase * 0.25)) - 0.5,
    gxFbm2(d * 4.8 + vec2(seed + 9.4, -phase * 0.22)) - 0.5
  ) * 0.065;
  vec2 dw = d + warp;
  float r = length(dw);
  float ang = atan(dw.y, dw.x) + phase + r * 7.5;
  float ring = smoothstep(radius * 0.42, radius * 0.20, abs(r - radius * 0.58));
  float crescent = smoothstep(0.18, 0.55, sin(ang + gxFbm2(dw * 6.0 + seed) * 1.8));
  return ring * crescent;
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5) + uParallax * 0.035;

  // Flowing asymmetric halo ring loosely framing the floating planet
  float pr = length(p);
  float haloWarp = (gxFbm2(p * 3.8 + vec2(uTime * 0.035, -uTime * 0.025)) - 0.5) * 0.08;
  float halo = smoothstep(0.45, 0.34, pr + haloWarp) * smoothstep(0.22, 0.32, pr + haloWarp);

  // Asymmetric organic curved current arcs (NO symmetrical bowties!)
  float c1 = organicCurrentArc(p, vec2(-0.56, -0.14) + vec2(sin(uTime * 0.14) * 0.025, cos(uTime * 0.11) * 0.02), 0.25, uTime * 0.22, 1.3);
  float c2 = organicCurrentArc(p, vec2(0.58, 0.20) + vec2(cos(uTime * 0.12) * 0.025, sin(uTime * 0.15) * 0.02), 0.22, -uTime * 0.19 + 2.4, 4.7);
  float c3 = organicCurrentArc(p, vec2(0.46, -0.32), 0.19, uTime * 0.16 + 4.1, 8.2);
  float c4 = organicCurrentArc(p, vec2(-0.46, 0.30), 0.20, -uTime * 0.14 + 0.9, 12.6);

  // Soft rounded posterised mist blobs drifting across margins
  float b1 = organicMistBlob(p, vec2(-0.62, 0.24), 0.12, 3.1, uTime);
  float b2 = organicMistBlob(p, vec2(0.64, -0.18), 0.10, 6.7, uTime);
  float b3 = organicMistBlob(p, vec2(-0.34, -0.36), 0.085, 11.2, uTime);
  float b4 = organicMistBlob(p, vec2(0.36, 0.34), 0.09, 15.8, uTime);

  // Gentle ambient margin flow
  vec2 flowWarp = vec2(
    gxFbm2(p * 1.9 + vec2(uTime * 0.03, 1.3)) - 0.5,
    gxFbm2(p * 2.1 + vec2(4.7, -uTime * 0.025)) - 0.5
  ) * 0.28;
  float ambient = gxFbm2((p + flowWarp) * 2.4 + vec2(uTime * 0.025, 0.0));

  float lightBand = max(
    step(0.52, max(max(b1, b2), max(b3, b4))),
    step(0.75, ambient + max(c1, c3) * 0.16)
  );
  float midBand = max(
    step(0.50, halo * 0.85),
    step(0.46, max(max(c1, c2), max(c3, c4)))
  );

  vec3 col = uBgTeal;
  col = mix(col, uSwirlMid, midBand * 0.52);
  col = mix(col, uSwirlLight, lightBand * 0.65);

  gColor = vec4(col, 1.0);
  gNormalImp = vec4(0.5, 0.5, 1.0, 0.16);
  // Keep uniform skyBand = 0.50 so frozen inkPost doesn't outline swirls heavily
  gMeta = vec4(0.0, 0.0, 0.50, 0.0);
}
`;

export interface TitleBackdropController {
  scene: THREE.Scene;
  update(timeSec: number, parallaxX?: number, parallaxY?: number, aspect?: number): void;
  dispose(): void;
}

export function createTitleBackdropScene(): TitleBackdropController {
  const scene = new THREE.Scene();
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: TITLE_BACKDROP_VERT,
    fragmentShader: TITLE_BACKDROP_FRAG,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uBgTeal: { value: new THREE.Color(TITLE_COLORS.bgTeal) },
      uSwirlLight: { value: new THREE.Color('#86e2d0') },
      uSwirlMid: { value: new THREE.Color('#5bb4a3') },
      uTime: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
      uAspect: { value: 16 / 10 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    scene,
    update(timeSec: number, parallaxX = 0, parallaxY = 0, aspect = 16 / 10) {
      mat.uniforms.uTime.value = timeSec;
      mat.uniforms.uParallax.value.set(parallaxX, parallaxY);
      mat.uniforms.uAspect.value = aspect;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

/** Creates a tiny crisp 4x1 atlas of pre-inked petals, bubbles, pollen dots & leaf flecks. */
function buildFleckAtlas(): THREE.CanvasTexture {
  const tile = 64;
  const c = document.createElement('canvas');
  c.width = tile * 4;
  c.height = tile;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable for flecks');
  ctx.clearRect(0, 0, c.width, c.height);

  const ink = TITLE_COLORS.fleckInk;

  // Tile 0: outlined hollow bubble / ring
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(tile * 0.5, tile * 0.5, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(240, 247, 239, 0.45)';
  ctx.beginPath();
  ctx.arc(tile * 0.5 - 5, tile * 0.5 - 5, 5, 0, Math.PI * 2);
  ctx.fill();

  // Tile 1: floating cream flower petal
  ctx.save();
  ctx.translate(tile * 1.5, tile * 0.5);
  ctx.rotate(-0.35);
  ctx.fillStyle = TITLE_COLORS.fleckWhite;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.quadraticCurveTo(18, -4, 4, 18);
  ctx.quadraticCurveTo(-16, 4, 0, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Tile 2: solid bright pollen speck
  ctx.fillStyle = '#edf6ec';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(tile * 2.5, tile * 0.5, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tile 3: curved tiny wind-scroll scrap (like ref_loading floating ink bits)
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(218, 244, 235, 0.72)';
  ctx.beginPath();
  ctx.moveTo(tile * 3 + 18, 22);
  ctx.quadraticCurveTo(tile * 3 + 44, 16, tile * 3 + 42, 42);
  ctx.quadraticCurveTo(tile * 3 + 22, 46, tile * 3 + 18, 22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const FLECK_VERT = /* glsl */ `
in vec3 aBasePos;
in vec4 aFleckData; // x=size, y=tileIdx, z=speed, w=phase

uniform float uTime;
uniform vec2 uParallax;

out vec2 vTileUv;

void main() {
  float size = aFleckData.x;
  float tileIdx = aFleckData.y;
  float speed = aFleckData.z;
  float phase = aFleckData.w;

  // Gentle circular + vertical drift + parallax by depth
  float depthFactor = clamp((aBasePos.z + 4.0) / 8.0, 0.2, 1.0);
  vec3 center = aBasePos;
  center.x += sin(uTime * speed + phase) * 0.35 + uParallax.x * 0.55 * depthFactor;
  center.y += cos(uTime * speed * 0.8 + phase * 1.3) * 0.32 + uParallax.y * 0.42 * depthFactor;

  vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float spin = uTime * (0.25 + speed * 0.3) + phase;
  float c = cos(spin), s = sin(spin);
  vec2 q = position.xy * size;
  vec2 qr = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  vec3 worldPos = center + camRight * qr.x + camUp * qr.y;

  vTileUv = vec2((tileIdx + uv.x) * 0.25, uv.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
`;

const FLECK_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uFleckTex;
in vec2 vTileUv;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

void main() {
  vec4 t = texture(uFleckTex, vTileUv);
  if (t.a < 0.45) discard;
  gColor = vec4(t.rgb, 1.0);
  // Pre-inked (importance 0.09 < 0.12) so inkPost keeps delicate bubbles crisp without thickening
  gNormalImp = vec4(0.5, 0.5, 1.0, 0.09);
  gMeta = vec4(0.0, 0.0, 0.0, 0.0);
}
`;

export interface TitleFlecksController {
  mesh: THREE.Mesh;
  update(timeSec: number, parallaxX: number, parallaxY: number): void;
  dispose(): void;
}

export function createTitleFlecks(): TitleFlecksController {
  const count = 68;
  const baseQuad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = baseQuad.index;
  geo.setAttribute('position', baseQuad.getAttribute('position'));
  geo.setAttribute('uv', baseQuad.getAttribute('uv'));
  geo.instanceCount = count;

  const basePos = new Float32Array(count * 3);
  const fleckData = new Float32Array(count * 4);

  const hash = (i: number, k: number) => {
    const s = Math.sin((i + 1) * 91.7 + k * 47.3) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let i = 0; i < count; i++) {
    // Keep flecks scattered in the mint-teal margins & depth around the planet
    const angle = hash(i, 1) * Math.PI * 2;
    const rad = 4.6 + hash(i, 2) * 7.8;
    const x = Math.cos(angle) * rad * 1.18;
    const z = Math.sin(angle) * rad * 0.78;
    const y = -3.8 + hash(i, 3) * 8.2;
    basePos[i * 3] = x;
    basePos[i * 3 + 1] = y;
    basePos[i * 3 + 2] = z;

    const tile = Math.floor(hash(i, 4) * 4) % 4;
    const size = tile === 2 ? 0.17 + hash(i, 5) * 0.11 : 0.26 + hash(i, 5) * 0.20;
    fleckData[i * 4] = size;
    fleckData[i * 4 + 1] = tile;
    fleckData[i * 4 + 2] = 0.24 + hash(i, 6) * 0.34;
    fleckData[i * 4 + 3] = hash(i, 7) * Math.PI * 2;
  }

  geo.setAttribute('aBasePos', new THREE.InstancedBufferAttribute(basePos, 3));
  geo.setAttribute('aFleckData', new THREE.InstancedBufferAttribute(fleckData, 4));

  const tex = buildFleckAtlas();
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: FLECK_VERT,
    fragmentShader: FLECK_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uFleckTex: { value: tex },
      uTime: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.userData.noShadowCast = true;

  return {
    mesh,
    update(timeSec: number, parallaxX: number, parallaxY: number) {
      mat.uniforms.uTime.value = timeSec;
      mat.uniforms.uParallax.value.set(parallaxX, parallaxY);
    },
    dispose() {
      baseQuad.dispose();
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}
