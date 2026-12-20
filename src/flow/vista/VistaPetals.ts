import * as THREE from 'three';

const ATLAS_COLS = 5;
const ATLAS_ROWS = 2;

function buildPetalAtlas(): THREE.CanvasTexture {
  const cw = 128;
  const ch = 128;
  const c = document.createElement('canvas');
  c.width = cw * ATLAS_COLS;
  c.height = ch * ATLAS_ROWS;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  const petals: Array<[string, string]> = [
    ['#f5e4e8', '#d998ad'], // cherry blossom pale pink
    ['#e46b50', '#aa3f32'], // poppy coral
    ['#f2c94c', '#cf9f2f'], // sunflower gold
    ['#f6f5eb', '#d8dccf'], // daisy cream
    ['#6da9d4', '#467ba3'], // bluebell blue
    ['#e894c0', '#b86292'], // cosmos pink
  ];

  const drawTeardrop = (cellIdx: number, lit: string, shade: string) => {
    const ox = (cellIdx % ATLAS_COLS) * cw;
    const oy = Math.floor(cellIdx / ATLAS_COLS) * ch;
    ctx.save();
    ctx.translate(ox + cw * 0.5, oy + ch * 0.5);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.bezierCurveTo(32, 16, 26, -34, 4, -46);
    ctx.bezierCurveTo(-18, -38, -28, 10, 0, 44);
    ctx.closePath();
    ctx.fillStyle = lit;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = shade;
    ctx.fillRect(-36, 8, 72, 42);
    ctx.restore();
    ctx.strokeStyle = '#263831';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // Delicate central curved vein
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.quadraticCurveTo(-4, -2, 2, -30);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < petals.length; i++) {
    drawTeardrop(i, petals[i][0], petals[i][1]);
  }

  // 2 tiny 2-tone green leaves (cells 6, 7)
  for (let li = 0; li < 2; li++) {
    const cellIdx = 6 + li;
    const ox = (cellIdx % ATLAS_COLS) * cw;
    const oy = Math.floor(cellIdx / ATLAS_COLS) * ch;
    ctx.save();
    ctx.translate(ox + cw * 0.5, oy + ch * 0.5);
    ctx.rotate(li === 0 ? 0.25 : -0.35);
    ctx.beginPath();
    ctx.moveTo(0, 46);
    ctx.quadraticCurveTo(26, 0, 0, -46);
    ctx.quadraticCurveTo(-26, 0, 0, 46);
    ctx.closePath();
    ctx.fillStyle = '#377544';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#53a567';
    ctx.fillRect(0, -50, 30, 100);
    ctx.restore();
    ctx.strokeStyle = '#263831';
    ctx.lineWidth = 3.0;
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 36);
    ctx.lineTo(0, -34);
    ctx.stroke();
    ctx.restore();
  }

  // 2 soft golden/cream pollen dots (cells 8, 9)
  const pollenCols = ['#f6df7a', '#f6f5ea'];
  for (let pi = 0; pi < 2; pi++) {
    const cellIdx = 8 + pi;
    const ox = (cellIdx % ATLAS_COLS) * cw;
    const oy = Math.floor(cellIdx / ATLAS_COLS) * ch;
    ctx.save();
    ctx.translate(ox + cw * 0.5, oy + ch * 0.5);
    ctx.fillStyle = pollenCols[pi];
    ctx.strokeStyle = '#263831';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const PETAL_VERT = /* glsl */ `
in vec4 aUvRect;
out vec2 vUv;
void main() {
  vUv = mix(aUvRect.xy, aUvRect.zw, uv);
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

const PETAL_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uAtlas;
in vec2 vUv;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;
void main() {
  vec4 tex = texture(uAtlas, vUv);
  if (tex.a < 0.42) discard;
  gColor = vec4(tex.rgb, 1.0);
  gNormalImp = vec4(0.5, 0.9, 0.5, 0.32);
  gMeta = vec4(0.0, 0.0, 0.0, 0.0);
}
`;

export interface VistaPetalsHandle {
  mesh: THREE.InstancedMesh;
  update(timeSec: number, reducedMotion?: boolean): void;
  setShowcasePose(active: boolean): void;
  dispose(): void;
}

/**
 * Gently arched 3D teardrop petals, tiny leaves & pollen dots tumbling smoothly around 2 axes
 * (zero flat rectangles, zero per-frame allocations).
 */
export function buildVistaPetals(isMobile = false, countOverride?: number): VistaPetalsHandle {
  const count = countOverride ?? (isMobile ? 22 : 36);
  const atlas = buildPetalAtlas();

  // Gently arched 2x2 petal surface (NOT a flat rectangle!)
  const geo = new THREE.PlaneGeometry(0.16, 0.16, 2, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, -(x * x + y * y * 0.45) * 4.2);
  }
  geo.computeVertexNormals();

  const uvRects = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const cell = i % 10;
    const col = cell % ATLAS_COLS;
    const row = Math.floor(cell / ATLAS_COLS);
    const u0 = col / ATLAS_COLS;
    const u1 = (col + 1) / ATLAS_COLS;
    const vTop = 1 - row / ATLAS_ROWS;
    const vBot = 1 - (row + 1) / ATLAS_ROWS;
    uvRects[i * 4] = u0;
    uvRects[i * 4 + 1] = vBot;
    uvRects[i * 4 + 2] = u1;
    uvRects[i * 4 + 3] = vTop;
  }
  geo.setAttribute('aUvRect', new THREE.InstancedBufferAttribute(uvRects, 4));

  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: PETAL_VERT,
    fragmentShader: PETAL_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uAtlas: { value: atlas },
    },
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.userData.noShadowCast = true;
  mesh.frustumCulled = false;

  const basePos = new Float32Array(count * 3);
  const phaseArr = new Float32Array(count);
  const speedArr = new Float32Array(count);
  const scaleArr = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    basePos[i * 3] = -4.2 + ((i * 1.91) % 8.4);
    basePos[i * 3 + 1] = 0.6 + ((i * 0.87) % 3.6);
    basePos[i * 3 + 2] = -4.8 + ((i * 1.43) % 7.2);
    phaseArr[i] = i * 1.37;
    speedArr[i] = 0.24 + (i % 5) * 0.055;
    // Pollen dots slightly smaller, petals crisp & readable
    const cell = i % 10;
    scaleArr[i] = cell >= 8 ? 0.55 + (i % 2) * 0.2 : 0.88 + (i % 3) * 0.22;
  }

  let showcaseMode = false;
  const tmpPos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  return {
    mesh,
    setShowcasePose(active: boolean) {
      showcaseMode = active;
    },
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;

      if (showcaseMode) {
        // Place hero teardrop petals, leaf, and pollen dots nicely across the close-up frame!
        const hero: Array<[number, number, number, number, number, number, number]> = [
          [-0.45, 2.02, 2.85, 0.35, 0.45, 0.20, 1.55],
          [0.05, 1.88, 2.72, -0.25, 0.82, -0.45, 1.65],
          [0.42, 2.12, 2.65, 0.65, -0.35, 0.60, 1.48],
          [-0.22, 1.68, 2.55, 0.15, 0.25, -0.30, 1.50],
          [0.24, 1.72, 2.88, -0.40, -0.60, 0.15, 1.45],
          [-0.62, 1.78, 2.58, 0.42, 0.12, 0.82, 1.38],
          [0.64, 1.82, 2.60, -0.32, 0.38, -0.64, 1.42],
          [-0.12, 2.24, 2.68, 0.12, -0.42, 0.55, 1.32],
          [0.18, 2.06, 2.52, 0, 0, 0, 0.85],
          [-0.36, 1.92, 2.48, 0, 0, 0, 0.90],
        ];
        for (let i = 0; i < count; i++) {
          if (i < hero.length) {
            const [x, y, z, rx, ry, rz, sc] = hero[i];
            tmpPos.set(x, y, z);
            tmpEuler.set(rx, ry, rz);
            tmpQuat.setFromEuler(tmpEuler);
            tmpScale.setScalar(sc);
          } else {
            tmpPos.set(0, -10, 0);
            tmpScale.setScalar(0.001);
          }
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          mesh.setMatrixAt(i, tmpMat);
        }
        mesh.instanceMatrix.needsUpdate = true;
        return;
      }

      for (let i = 0; i < count; i++) {
        const ph = phaseArr[i];
        const sp = speedArr[i];
        const x = basePos[i * 3] + (((t * sp + ph) % 9.2) - 4.6) * 0.48 + Math.sin(t * 0.9 + ph) * 0.28;
        const y = basePos[i * 3 + 1] + Math.sin(t * 0.82 + ph * 1.1) * 0.32 - ((t * 0.14 + ph * 0.1) % 1.0) * 0.55;
        const z = basePos[i * 3 + 2] + Math.cos(t * 0.65 + ph) * 0.22;

        tmpPos.set(x, y, z);
        // Smooth 2-axis flutter tumble
        tmpEuler.set(
          Math.sin(t * 1.45 + ph) * 0.72 + t * 0.55 * (i % 2 === 0 ? 1 : -1),
          t * 0.68 + ph,
          Math.cos(t * 1.15 + ph) * 0.58,
        );
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.setScalar(scaleArr[i]);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        mesh.setMatrixAt(i, tmpMat);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      atlas.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
