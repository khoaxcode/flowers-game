import * as THREE from 'three';
import {
  nextObjectId,
  type SharedShadowUniforms,
} from '../../render/CutPaperMaterial';
import { GLSL_NOISE_HELPERS } from '../../shaders/noise.glsl';

const MAX_OBSTACLES = 8;

const VISTA_WATER_VERT = /* glsl */ `
uniform mat4 uShadowMatrix;

out vec2 vUv;
out vec3 vWorldPos;
out vec3 vViewNormal;
out vec4 vShadowCoord;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vViewNormal = normalize(normalMatrix * normal);
  vShadowCoord = uShadowMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

/**
 * Layered flat cut-paper countryside stream shader (MRT GLSL3):
 *   - 4 flat posterised tones: shallow bank (#9be6d6 family), mid teal, deep center, sunlit streaks
 *   - Flow-aligned sky-style streak ribbons from seamless scrolling noise (faster center, slower banks/distance)
 *   - Submerged olive-teal river stones visible under shallow water
 *   - Thin dark-teal ripple strokes that appear & fade smoothly, thin ink shoreline, jagged cream foam
 *   - Concentric ripple rings expanding around reeds & stones (uObstacles)
 *   - Wavy 2-tone cut-paper reflections of windmill, trees & bridge distorted by the flow
 *   - Small bright twinkling glints on sunlit crests
 *   - Soft jagged cast shadows from bridge & reeds using shared shadow map
 */
const VISTA_WATER_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uShadowMap;
uniform float uShadowTexelSize;
uniform float uShadowWarp;
uniform float uTime;
uniform float uObjectId;
uniform vec3 uShallow;
uniform vec3 uMid;
uniform vec3 uDeep;
uniform vec3 uStreak;
uniform vec3 uFoam;
uniform vec3 uInkEdge;
uniform vec3 uShadowTint;
uniform vec4 uObstacles[${MAX_OBSTACLES}]; // xy = (uX, uY), z = radius (in channel width units), w = active

in vec2 vUv;
in vec3 vWorldPos;
in vec3 vViewNormal;
in vec4 vShadowCoord;

layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

${GLSL_NOISE_HELPERS}

float sampleShadow(vec4 sc, vec2 wpXZ) {
  vec3 proj = sc.xyz / max(0.0001, sc.w);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 1.0;

  float t = uShadowTexelSize * 1.65;
  float bias = 0.0018;
  float raw = 0.0;
  raw += step(proj.z - bias, texture(uShadowMap, proj.xy).r);
  raw += step(proj.z - bias, texture(uShadowMap, proj.xy + vec2(t, 0.35 * t)).r);
  raw += step(proj.z - bias, texture(uShadowMap, proj.xy + vec2(-t, -0.35 * t)).r);
  raw += step(proj.z - bias, texture(uShadowMap, proj.xy + vec2(-0.35 * t, t)).r);
  raw += step(proj.z - bias, texture(uShadowMap, proj.xy + vec2(0.35 * t, -t)).r);
  raw *= 0.2;

  float jagged = (gxNoise2(wpXZ * 2.8) - 0.5) * 0.22 * uShadowWarp;
  return step(0.46 + jagged, raw);
}

void main() {
  float x = vUv.x;        // 0 left bank .. 1 right bank
  float y = vUv.y;        // 0 near camera .. 1 far upstream
  float edgeDist = min(x, 1.0 - x);
  float distFade = mix(1.0, 0.42, clamp(y, 0.0, 1.0)); // stronger contrast near camera!

  // Velocity gradient: faster in center than banks, calmer in distance
  float velProfile = mix(0.42, 1.0, smoothstep(0.0, 0.42, edgeDist)) * mix(1.0, 0.58, y);
  // Seamless scrolling along v (t = world time)
  float flow = y * 6.5 + uTime * 0.92 * velProfile;
  float flowSlow = y * 4.2 + uTime * 0.48 * velProfile;

  // 1) Wavy shallow banks (15–25% of channel each) & deep center channel
  float bankWarp = (gxNoise2(vec2(y * 7.5 + uTime * 0.14, x * 2.3)) - 0.5) * 0.065;
  float shallowEdge = 0.22 + bankWarp;

  // 2) Flow-aligned sky-style streak bands from scrolling domain-warped noise (3–4 flat tones)
  vec2 sUv = vec2(x * 5.2, flow * 0.92);
  float wX = (gxFbm2(vec2(x * 3.1, flowSlow * 1.1) + vec2(2.7, 9.1)) - 0.5) * 0.55;
  float wY = (gxFbm2(vec2(x * 6.0, flow * 0.55) + vec2(11.3, 4.2)) - 0.5) * 0.72;
  float streakField = gxFbm2(sUv * vec2(1.45, 0.52) + vec2(wX, wY));
  float streakCut = gxNoise2(sUv * vec2(2.8, 0.85) + vec2(wX * 0.6, 5.2));
  float band = streakField * 0.76 + streakCut * 0.24;

  vec3 col = uMid;
  if (edgeDist > 0.28 + bankWarp * 0.6 && band < 0.47) {
    col = uDeep;
  }
  if (edgeDist < shallowEdge) {
    col = uShallow;
  }
  if (band > 0.625 && edgeDist > 0.06) {
    col = uStreak;
  }

  // 3) Submerged olive-teal river stones visible under the shallow water near both banks!
  vec2 stCell = floor(vec2(x * 6.5, y * 15.0));
  vec2 stF = fract(vec2(x * 6.5, y * 15.0)) - 0.5;
  float stPick = gxHash21(stCell + vec2(7.3, 2.9));
  if (stPick > 0.56 && edgeDist < 0.30 && edgeDist > 0.03) {
    vec2 sOff = vec2(gxHash21(stCell + 1.1) - 0.5, gxHash21(stCell + 4.7) - 0.5) * 0.28;
    float sRad = 0.20 + gxHash21(stCell + 9.2) * 0.14;
    vec2 dSt = (stF - sOff) * vec2(1.0, 1.35);
    float stoneMask = 1.0 - step(sRad, length(dSt));
    if (stoneMask > 0.5) {
      // Soft flat underwater olive-mint tint (clearly submerged!)
      vec3 subStone = mix(vec3(0.41, 0.54, 0.46), uShallow, 0.48);
      col = mix(col, subStone, 0.72 * distFade);
    }
  }

  // 4) Flat 2-tone wavy cut-paper reflections of windmill, trees & bridge!
  float reflWarp = sin(y * 34.0 + uTime * 2.2) * 0.032 + cos(y * 19.0 - uTime * 1.45) * 0.018;
  // Windmill reflection near upper-mid right (y 0.42..0.68, x 0.48..0.82)
  float wmMask = step(0.42, y) * (1.0 - step(0.68, y)) *
                 step(0.50, x + reflWarp) * (1.0 - step(0.76, x + reflWarp));
  if (wmMask > 0.5 && band < 0.68) {
    vec3 wmCol = (y > 0.58) ? vec3(0.46, 0.34, 0.28) : vec3(0.64, 0.68, 0.62);
    col = mix(col, wmCol, 0.34 * distFade);
  }
  // Bank tree crown reflection along left & far channel
  float treeWave = gxNoise2(vec2((x + reflWarp) * 4.8, y * 5.0));
  float treeRefl = step(0.24, y) * (1.0 - step(0.78, y)) * step(0.55, treeWave) * (1.0 - step(0.42, x + reflWarp));
  if (treeRefl > 0.5) {
    col = mix(col, vec3(0.21, 0.39, 0.31), 0.28 * distFade);
  }
  // Bridge underside wavy reflection just downstream of y = 0.55
  float brRefl = step(0.46, y) * (1.0 - step(0.56, y)) * step(0.05, edgeDist);
  if (brRefl > 0.5 && sin(y * 55.0 + uTime * 2.8) > -0.25) {
    col = mix(col, vec3(0.32, 0.30, 0.24), 0.30 * distFade);
  }

  // 5) Bridge & reed cast shadows (soft jagged cut-paper shadow tinted teal-slate)
  float lit = sampleShadow(vShadowCoord, vWorldPos.xz);
  if (lit < 0.5) {
    col = mix(col, uShadowTint, 0.42 * mix(0.65, 1.0, distFade));
  }

  // 6) Jagged cream foam + concentric ripple rings around stones & reed bases!
  float obsFoam = 0.0;
  float obsRings = 0.0;
  for (int i = 0; i < ${MAX_OBSTACLES}; i++) {
    vec4 ob = uObstacles[i];
    if (ob.w > 0.5) {
      vec2 d = vec2(x - ob.x, (y - ob.y) * 5.2);
      float dist = length(d);
      float jag = (gxNoise2(vec2(atan(d.y, d.x) * 3.5, uTime * 0.65 + float(i))) - 0.5) * 0.032;
      if (dist < ob.z + 0.048 + jag && dist > ob.z * 0.55) {
        obsFoam = 1.0;
      }
      // 2 gently expanding concentric ripple rings radiating downstream/outward
      float phase = fract(uTime * 0.48 + float(i) * 0.37);
      float r1 = ob.z + 0.06 + phase * 0.22;
      float ringFade = 1.0 - phase;
      if (abs(dist - r1) < 0.011 && ringFade > 0.16) {
        obsRings = max(obsRings, ringFade * 0.85);
      }
      float phase2 = fract(uTime * 0.48 + float(i) * 0.37 + 0.5);
      float r2 = ob.z + 0.06 + phase2 * 0.22;
      float ringFade2 = 1.0 - phase2;
      if (abs(dist - r2) < 0.010 && ringFade2 > 0.16) {
        obsRings = max(obsRings, ringFade2 * 0.72);
      }
    }
  }

  // 7) Jagged cream foam along both shorelines
  float shoreJag = (gxNoise2(vec2(y * 22.0 + uTime * 0.42, x * 8.0)) - 0.5) * 0.036;
  float shoreFoam = (1.0 - smoothstep(0.030, 0.056, edgeDist + shoreJag)) *
                    step(0.32, gxNoise2(vec2(y * 14.0 + uTime * 0.35, sign(x - 0.5) * 3.0)));
  if (shoreFoam > 0.45 || obsFoam > 0.5) {
    col = mix(col, uFoam, 0.90);
  }
  if (obsRings > 0.05) {
    col = mix(col, uFoam, obsRings * 0.65 * distFade);
  }

  // 8) Shorter, curved, broken dark-teal ripple strokes of varying length & width
  vec2 rc = floor(vec2(x * 7.2, flow * 1.45));
  vec2 rf = fract(vec2(x * 7.2, flow * 1.45));
  float rPick = gxHash21(rc + vec2(3.1, 8.7));
  float rLife = sin(uTime * (1.1 + rPick * 1.5) + rPick * 19.0) * 0.5 + 0.5;
  float rLine = 0.0;
  if (rPick > 0.56 && edgeDist > 0.07 && rLife > 0.34) {
    float xBase = 0.22 + gxHash21(rc + 2.3) * 0.56;
    float curveAmp = (gxHash21(rc + 4.9) - 0.5) * 0.32;
    float xCurve = xBase + sin(rf.y * 3.14159) * curveAmp;
    float halfLen = 0.11 + gxHash21(rc + 6.1) * 0.14;
    float halfW = 0.024 + gxHash21(rc + 1.7) * 0.028;
    float breakCut = step(0.28, gxHash21(rc + vec2(floor(rf.y * 3.0), 5.2)));
    if (abs(rf.x - xCurve) < halfW && abs(rf.y - 0.5) < halfLen && breakCut > 0.5) {
      rLine = smoothstep(0.34, 0.72, rLife) * (0.50 + 0.50 * distFade);
    }
  }
  // Thin crisp dark-teal shoreline ink edge
  float bankInk = (1.0 - step(0.018, edgeDist)) * 0.82;
  float inkMeta = max(rLine * 0.58, bankInk);
  if (rLine > 0.05) {
    col = mix(col, uInkEdge, rLine * 0.55 * distFade);
  }
  if (bankInk > 0.1) {
    col = mix(col, uInkEdge, 0.78);
  }

  // 9) Small bright cream glints twinkling smoothly on sunlit crests
  vec2 gc = floor(vec2(x * 9.0, flowSlow * 1.8));
  vec2 gf = fract(vec2(x * 9.0, flowSlow * 1.8)) - 0.5;
  float gPick = gxHash21(gc + vec2(15.2, 4.4));
  if (gPick > 0.86 && edgeDist > 0.12 && lit > 0.5) {
    float twinkle = sin(uTime * 3.8 + gPick * 40.0) * 0.5 + 0.5;
    if (twinkle > 0.74 && abs(gf.x) < 0.16 && abs(gf.y) < 0.09) {
      col = mix(col, vec3(0.99, 0.99, 0.95), (twinkle - 0.74) / 0.26);
    }
  }

  float idLo = mod(uObjectId, 256.0) / 255.0;
  float idHi = floor(uObjectId / 256.0) / 255.0;
  gColor = vec4(col, 1.0);
  gNormalImp = vec4(normalize(vViewNormal) * 0.5 + 0.5, 0.42);
  gMeta = vec4(idLo, idHi, 0.0, inkMeta);
}
`;

export interface VistaWaterHandle {
  group: THREE.Group;
  update(timeSec: number, reducedMotion?: boolean): void;
}

/**
 * Builds the layered flowing stream, submerged edge stones, and floating cut-paper petals/leaves
 * drifting downstream along the curve (zero per-frame allocations).
 */
export function buildVistaWater(
  shared: SharedShadowUniforms,
  streamPts: Array<[number, number]>,
  planetRadius: number,
  planetCenter: THREE.Vector3,
  obstacleUvList: Array<[number, number, number]>,
): VistaWaterHandle {
  const group = new THREE.Group();
  const surfaceNormalAt = (x: number, z: number) =>
    new THREE.Vector3(x, planetRadius, z).normalize();

  const vecs = streamPts.map(([x, z]) =>
    surfaceNormalAt(x, z).multiplyScalar(planetRadius + 0.032).add(planetCenter),
  );
  const curve = new THREE.CatmullRomCurve3(vecs);
  const segs = 48;
  const sPos: number[] = [];
  const sNrm: number[] = [];
  const sUv: number[] = [];
  const sIdx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t).normalize();
    const up = p.clone().sub(planetCenter).normalize();
    const side = new THREE.Vector3().crossVectors(tang, up).normalize();
    const halfW = 0.94 * (1 + Math.sin(t * 6.2) * 0.12);
    const pL = p.clone().addScaledVector(side, -halfW);
    const pR = p.clone().addScaledVector(side, halfW);
    sPos.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
    sNrm.push(up.x, up.y, up.z, up.x, up.y, up.z);
    sUv.push(0, t, 1, t);
    if (i < segs) {
      const b = i * 2;
      sIdx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const streamGeo = new THREE.BufferGeometry();
  streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  streamGeo.setAttribute('normal', new THREE.Float32BufferAttribute(sNrm, 3));
  streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUv, 2));
  streamGeo.setIndex(sIdx);

  const obstacles: THREE.Vector4[] = Array.from(
    { length: MAX_OBSTACLES },
    (_, i) => {
      const entry = obstacleUvList[i];
      return entry
        ? new THREE.Vector4(entry[0], entry[1], entry[2], 1)
        : new THREE.Vector4(0, 0, 0.05, 0);
    },
  );

  const streamMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VISTA_WATER_VERT,
    fragmentShader: VISTA_WATER_FRAG,
    uniforms: {
      uShadowMap: shared.uShadowMap,
      uShadowMatrix: shared.uShadowMatrix,
      uShadowTexelSize: shared.uShadowTexelSize,
      uShadowWarp: shared.uShadowWarp,
      uTime: { value: 0 },
      uObjectId: { value: nextObjectId() },
      // Using THREE.Color ensures sRGB hex -> linear conversion before inkPost linearToSRGB!
      uShallow: { value: new THREE.Color('#9be6d6') },
      uMid: { value: new THREE.Color('#66bab0') },
      uDeep: { value: new THREE.Color('#478f89') },
      uStreak: { value: new THREE.Color('#b6efe2') },
      uFoam: { value: new THREE.Color('#f1f5eb') },
      uInkEdge: { value: new THREE.Color('#275050') },
      uShadowTint: { value: new THREE.Color('#326364') },
      uObstacles: { value: obstacles },
    },
  });
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.userData.noShadowCast = true;
  group.add(streamMesh);

  // Floating cut-paper petals & tiny leaves drifting downstream along the curve
  const floaterGeo = new THREE.PlaneGeometry(0.11, 0.065);
  floaterGeo.rotateX(-Math.PI * 0.5);
  const fCount = 12;
  const floaterMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `
      out vec2 vUv;
      out vec3 vColor;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(0.9, 0.5, 0.6);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      in vec2 vUv;
      in vec3 vColor;
      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalImp;
      layout(location = 2) out vec4 gMeta;
      void main() {
        vec2 q = vUv - 0.5;
        float d = length(vec2(q.x * 1.15, q.y * 1.85));
        if (d > 0.48) discard;
        vec3 col = vColor;
        if (d > 0.39) col = vec3(0.025, 0.036, 0.042); // thin dark outline
        gColor = vec4(col, 1.0);
        gNormalImp = vec4(0.5, 1.0, 0.5, 0.55);
        gMeta = vec4(0.0, 0.0, 0.0, 0.0);
      }
    `,
    side: THREE.DoubleSide,
  });
  const floaters = new THREE.InstancedMesh(floaterGeo, floaterMat, fCount);
  floaters.userData.noShadowCast = true;
  const fColors = [
    new THREE.Color('#f4f2e6'),
    new THREE.Color('#e8a3b2'),
    new THREE.Color('#f2c94c'),
    new THREE.Color('#53a567'),
    new THREE.Color('#e06c50'),
  ];
  for (let i = 0; i < fCount; i++) {
    floaters.setColorAt(i, fColors[i % fColors.length]);
  }
  if (floaters.instanceColor) floaters.instanceColor.needsUpdate = true;
  group.add(floaters);

  // Pre-allocated scratch math objects (zero allocations per frame!)
  const tmpP = new THREE.Vector3();
  const tmpT = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpYaw = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpMat = new THREE.Matrix4();
  const worldUp = new THREE.Vector3(0, 1, 0);

  return {
    group,
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;
      streamMat.uniforms.uTime.value = t;

      // Update floating petals/leaves moving downstream (t: 1 -> 0 along curve)
      for (let i = 0; i < fCount; i++) {
        const lane = -0.52 + ((i * 0.37) % 1.04);
        const speed = 0.055 + (1 - Math.abs(lane)) * 0.045;
        const u = 1.0 - ((t * speed + i / fCount) % 1.0);
        curve.getPointAt(u, tmpP);
        curve.getTangentAt(u, tmpT).normalize();
        tmpUp.copy(tmpP).sub(planetCenter).normalize();
        tmpSide.crossVectors(tmpT, tmpUp).normalize();
        tmpP.addScaledVector(tmpSide, lane + Math.sin(t * 0.9 + i * 1.7) * 0.06);
        tmpP.addScaledVector(tmpUp, 0.025);

        tmpQuat.setFromUnitVectors(worldUp, tmpUp);
        tmpYaw.setFromAxisAngle(tmpUp, t * (0.45 + (i % 3) * 0.2) + i * 1.3);
        tmpQuat.multiply(tmpYaw);
        const s = 0.85 + (i % 3) * 0.22;
        tmpScale.set(s, s, s);
        tmpMat.compose(tmpP, tmpQuat, tmpScale);
        floaters.setMatrixAt(i, tmpMat);
      }
      floaters.instanceMatrix.needsUpdate = true;
    },
  };
}
