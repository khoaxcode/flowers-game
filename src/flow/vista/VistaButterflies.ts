import * as THREE from 'three';
import { nextObjectId } from '../../render/CutPaperMaterial';

interface ButterflySpeciesSpec {
  base: string;
  shade: string;
  border: string;
  spot: string;
  spotMode: 'orangeDot' | 'whiteDots' | 'blueFringe' | 'darkTips';
}

const SPECIES_SPECS: readonly ButterflySpeciesSpec[] = [
  // 0: pale yellow with orange dot
  { base: '#f6e58d', shade: '#e2c458', border: '#c7a43a', spot: '#e57c3c', spotMode: 'orangeDot' },
  // 1: orange with dark borders and white dots
  { base: '#ea813b', shade: '#c75c21', border: '#262f35', spot: '#f7f5eb', spotMode: 'whiteDots' },
  // 2: blue with dark borders
  { base: '#6ab0d8', shade: '#4381ab', border: '#28363e', spot: '#e3f4fa', spotMode: 'blueFringe' },
  // 3: white with dark tips
  { base: '#f6f5eb', shade: '#dbe0d2', border: '#2f383d', spot: '#262f35', spotMode: 'darkTips' },
];

/**
 * Draws one articulated right-side butterfly wing pair (larger pointed/scalloped forewing +
 * smaller rounded hindwing, 2-tone fill, border band, spots, thin veins & thin ink outline).
 */
function drawWingPairCell(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  cell: number,
  spec: ButterflySpeciesSpec,
): void {
  const ink = '#262f35';
  ctx.save();
  ctx.translate(ox + 18, oy + cell * 0.50);
  ctx.scale((cell - 32) / 190, (cell - 32) / 190);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // --- Smaller scalloped Hindwing (drawn behind forewing) ---
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.bezierCurveTo(46, 0, 112, 16, 126, 48);
  ctx.quadraticCurveTo(130, 68, 112, 76);
  ctx.quadraticCurveTo(106, 92, 86, 94);
  ctx.quadraticCurveTo(68, 108, 44, 96);
  ctx.bezierCurveTo(18, 84, 4, 46, 0, 6);
  ctx.closePath();
  ctx.fillStyle = spec.shade;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = spec.base;
  ctx.beginPath();
  ctx.ellipse(52, 42, 54, 44, 0.25, 0, Math.PI * 2);
  ctx.fill();
  if (spec.spotMode === 'whiteDots' || spec.spotMode === 'blueFringe') {
    ctx.strokeStyle = spec.border;
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.fillStyle = spec.spot;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(104 - i * 16, 54 + i * 11, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Thin hindwing veins
  ctx.strokeStyle = 'rgba(38,47,53,0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(6, 18); ctx.quadraticCurveTo(62, 34, 112, 52);
  ctx.moveTo(6, 22); ctx.quadraticCurveTo(50, 56, 86, 86);
  ctx.moveTo(6, 26); ctx.quadraticCurveTo(30, 64, 48, 90);
  ctx.stroke();

  // --- Larger pointed/scalloped Forewing ---
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(42, -56, 128, -94, 178, -68);
  ctx.quadraticCurveTo(192, -56, 182, -32);
  ctx.quadraticCurveTo(176, -8, 162, 6);
  ctx.quadraticCurveTo(148, 22, 126, 22);
  ctx.bezierCurveTo(82, 24, 30, 18, 0, 0);
  ctx.closePath();
  ctx.fillStyle = spec.base;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Soft 2-tone underside band
  ctx.fillStyle = spec.shade;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(80, 2, 162, 14);
  ctx.lineTo(180, 40);
  ctx.lineTo(-10, 40);
  ctx.closePath();
  ctx.fill();

  if (spec.spotMode === 'orangeDot') {
    ctx.fillStyle = spec.spot;
    ctx.beginPath();
    ctx.arc(108, -28, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff5cf';
    ctx.beginPath();
    ctx.arc(102, -34, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.spotMode === 'whiteDots') {
    ctx.strokeStyle = spec.border;
    ctx.lineWidth = 22;
    ctx.stroke();
    ctx.fillStyle = spec.spot;
    const pts: Array<[number, number, number]> = [
      [164, -52, 6.2], [154, -30, 5.5], [140, -10, 5.0], [166, -18, 4.4], [134, -56, 4.5],
    ];
    for (const [px, py, pr] of pts) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spec.spotMode === 'blueFringe') {
    ctx.strokeStyle = spec.border;
    ctx.lineWidth = 18;
    ctx.stroke();
    ctx.fillStyle = spec.spot;
    ctx.beginPath();
    ctx.ellipse(98, -32, 26, 12, -0.35, 0, Math.PI * 2);
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    // Cabbage white: crisp charcoal wingtip cap + 2 tiny spots
    ctx.fillStyle = spec.spot;
    ctx.beginPath();
    ctx.ellipse(174, -64, 42, 34, 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(118, -14, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Thin forewing veins
  ctx.strokeStyle = 'rgba(38,47,53,0.48)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(4, -4); ctx.quadraticCurveTo(86, -42, 166, -58);
  ctx.moveTo(6, -1); ctx.quadraticCurveTo(88, -22, 164, -22);
  ctx.moveTo(6, 3);  ctx.quadraticCurveTo(78, 0, 146, 6);
  ctx.stroke();

  ctx.restore();
}

function buildWingAtlasTexture(): THREE.CanvasTexture {
  const S = 512;
  const half = S / 2;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);
  for (let i = 0; i < 4; i++) {
    drawWingPairCell(ctx, (i % 2) * half, Math.floor(i / 2) * half, half, SPECIES_SPECS[i]);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function createBentWingGeometry(cellIdx: number): THREE.BufferGeometry {
  const col = cellIdx % 2;
  const row = Math.floor(cellIdx / 2);
  const u0 = col * 0.5;
  const u1 = u0 + 0.5;
  const vTop = 1 - row * 0.5;
  const vBot = vTop - 0.5;

  // 2-segment wing plane hinged at x = 0 so shader can flex outer wing tip during downstroke!
  const geo = new THREE.PlaneGeometry(0.24, 0.24, 2, 1);
  geo.translate(0.12, 0, 0);
  geo.rotateX(-Math.PI * 0.5);

  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const ux = uv.getX(i);
    const vy = uv.getY(i);
    uv.setXY(i, u0 + ux * (u1 - u0), vBot + vy * (vTop - vBot));
  }
  uv.needsUpdate = true;
  return geo;
}

const WING_VERT = /* glsl */ `
uniform float uWingFlex;
out vec2 vUv;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Subtle organic wing bend farther from body hinge (x > 0)
  pos.y += (pos.x * pos.x) * uWingFlex;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const WING_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uAtlas;
uniform float uObjectId;
in vec2 vUv;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;

void main() {
  vec4 tex = texture(uAtlas, vUv);
  if (tex.a < 0.42) discard;
  float idLo = mod(uObjectId, 256.0) / 255.0;
  float idHi = floor(uObjectId / 256.0) / 255.0;
  gColor = vec4(tex.rgb, 1.0);
  gNormalImp = vec4(0.5, 0.92, 0.5, 0.42);
  gMeta = vec4(idLo, idHi, 0.0, 0.0);
}
`;

const SHADOW_OVAL_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 gColor;
layout(location = 1) out vec4 gNormalImp;
layout(location = 2) out vec4 gMeta;
void main() {
  vec2 p = vUv - 0.5;
  if (length(vec2(p.x * 1.1, p.y * 1.55)) > 0.48) discard;
  // Darkened meadow green cut-paper ground shadow (#377544 linear approx via THREE color uniform)
  gColor = vec4(0.038, 0.175, 0.056, 1.0);
  gNormalImp = vec4(0.5, 1.0, 0.5, 0.08);
  gMeta = vec4(0.0, 0.0, 0.0, 0.0);
}
`;

interface ButterflyRig {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  wingMat: THREE.ShaderMaterial;
  shadowMesh: THREE.Mesh;
  species: number;
  phase: number;
  flapHz: number;
  mode: 'fly' | 'glide' | 'land' | 'perch';
  modeTimer: number;
  perchIdx: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  center: THREE.Vector3;
  heading: number;
  bank: number;
}

export interface VistaButterfliesHandle {
  group: THREE.Group;
  update(timeSec: number, reducedMotion?: boolean): void;
  /** Places butterflies deterministically for the `/golden` close-up shot. */
  setShowcasePose(active: boolean): void;
  dispose(): void;
}

export function buildVistaButterflies(
  flowerAnchors: THREE.Vector3[],
  planetRadius: number,
  planetCenter: THREE.Vector3,
  isMobile = false,
  countOverride?: number,
): VistaButterfliesHandle {
  const group = new THREE.Group();
  const atlas = buildWingAtlasTexture();
  const bodyMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalImp;
      layout(location = 2) out vec4 gMeta;
      void main() {
        gColor = vec4(0.024, 0.032, 0.038, 1.0); // #262f35 linear approx
        gNormalImp = vec4(0.5, 0.9, 0.5, 0.35);
        gMeta = vec4(0.0, 0.0, 0.0, 0.0);
      }
    `,
  });
  const shadowMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `out vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: SHADOW_OVAL_FRAG,
  });

  const bodyHeadGeo = new THREE.SphereGeometry(0.015, 6, 5);
  const bodyThoraxGeo = new THREE.CapsuleGeometry(0.014, 0.034, 4, 6);
  bodyThoraxGeo.rotateX(Math.PI * 0.5);
  const bodyAbdGeo = new THREE.CapsuleGeometry(0.011, 0.068, 4, 6);
  bodyAbdGeo.rotateX(Math.PI * 0.5);
  const antStemGeo = new THREE.CylinderGeometry(0.0022, 0.0026, 0.068, 4);
  const antClubGeo = new THREE.SphereGeometry(0.0055, 5, 4);
  const shadowGeo = new THREE.PlaneGeometry(0.18, 0.14);
  shadowGeo.rotateX(-Math.PI * 0.5);

  const count = countOverride ?? (isMobile ? 3 : 5);
  const wingGeos = [0, 1, 2, 3].map((idx) => createBentWingGeometry(idx));
  const rigs: ButterflyRig[] = [];

  for (let i = 0; i < count; i++) {
    const sp = i % 4;
    const bg = new THREE.Group();

    // Slim 3-part body + 2 clubbed antennae
    const head = new THREE.Mesh(bodyHeadGeo, bodyMat);
    head.position.set(0, 0, 0.044);
    head.userData.noShadowCast = true;
    const thorax = new THREE.Mesh(bodyThoraxGeo, bodyMat);
    thorax.position.set(0, 0, 0.010);
    thorax.userData.noShadowCast = true;
    const abdomen = new THREE.Mesh(bodyAbdGeo, bodyMat);
    abdomen.position.set(0, -0.004, -0.056);
    abdomen.userData.noShadowCast = true;

    for (const s of [-1, 1]) {
      const ant = new THREE.Mesh(antStemGeo, bodyMat);
      ant.position.set(s * 0.014, 0.022, 0.068);
      ant.rotation.set(0.75, 0, -s * 0.35);
      ant.userData.noShadowCast = true;
      const club = new THREE.Mesh(antClubGeo, bodyMat);
      club.position.set(s * 0.025, 0.046, 0.090);
      club.userData.noShadowCast = true;
      bg.add(ant, club);
    }

    const wingMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: WING_VERT,
      fragmentShader: WING_FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        uAtlas: { value: atlas },
        uObjectId: { value: nextObjectId() },
        uWingFlex: { value: 0 },
      },
    });
    const wingR = new THREE.Mesh(wingGeos[sp], wingMat);
    wingR.position.set(0.010, 0.006, 0.008);
    wingR.userData.noShadowCast = true;

    const wingL = new THREE.Mesh(wingGeos[sp], wingMat);
    wingL.scale.x = -1;
    wingL.position.set(-0.010, 0.006, 0.008);
    wingL.userData.noShadowCast = true;

    bg.add(head, thorax, abdomen, wingL, wingR);
    group.add(bg);

    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.userData.noShadowCast = true;
    group.add(shadowMesh);

    // Place first 3 butterflies in foreground-mid meadow so >= 3 read >= 40 px wide at MENU camera!
    const fgCenters: Array<[number, number, number]> = [
      [-1.35, 1.05, 1.55], // pale yellow w/ orange dot
      [0.65, 1.22, 1.85],  // monarch orange w/ white dots
      [-0.25, 1.38, 1.35], // meadow blue
    ];
    const anchor = flowerAnchors[i % Math.max(1, flowerAnchors.length)] ?? new THREE.Vector3(0, 0.7, -1);
    const startCenter =
      i < fgCenters.length
        ? new THREE.Vector3(fgCenters[i][0], fgCenters[i][1], fgCenters[i][2])
        : anchor.clone().add(new THREE.Vector3((i - 2) * 0.5, 0.55 + (i % 2) * 0.25, 0.25));
    rigs.push({
      group: bg,
      wingL,
      wingR,
      wingMat,
      shadowMesh,
      species: sp,
      phase: i * 1.65,
      flapHz: 4.5 + (i % 3) * 0.55,
      mode: i === 2 ? 'perch' : 'fly',
      modeTimer: 2.2 + i * 0.7,
      perchIdx: i % Math.max(1, flowerAnchors.length),
      pos: startCenter.clone(),
      vel: new THREE.Vector3(0.4, 0, 0.2),
      center: startCenter,
      heading: i * 1.2,
      bank: 0,
    });
  }

  let showcaseMode = false;
  const tmpTarget = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();

  /** Asymmetric flap curve (fast downstroke 38%, slower upstroke 62%). */
  const asymFlap = (phase01: number): number => {
    const u = phase01 - Math.floor(phase01);
    if (u < 0.38) {
      const k = u / 0.38;
      return 1.0 - 2.0 * (k * k);
    }
    const k = (u - 0.38) / 0.62;
    return -1.0 + 2.0 * (1 - Math.pow(1 - k, 2));
  };

  return {
    group,
    setShowcasePose(active: boolean) {
      showcaseMode = active;
    },
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;

      if (showcaseMode) {
        // Arrange 3 crisp butterfly species gracefully in the close-up frame!
        const spots: Array<[number, number, number, number, number]> = [
          [-1.42, 0.78, 1.32, 0.42, 0.32],  // pale yellow w/ orange dot
          [-1.08, 0.86, 1.18, -0.58, 0.14], // monarch orange w/ white dots
          [-1.68, 0.64, 1.02, 0.92, 0.56],  // meadow blue
        ];
        for (let i = 0; i < rigs.length; i++) {
          const r = rigs[i];
          if (i < spots.length) {
            const [sx, sy, sz, yaw, flap] = spots[i];
            r.group.visible = true;
            r.group.position.set(sx, sy, sz);
            r.group.rotation.set(0.32, yaw, -0.22);
            r.group.scale.setScalar(1.38);
            r.wingR.rotation.z = flap;
            r.wingL.rotation.z = -flap;
            r.wingMat.uniforms.uWingFlex.value = 0.8;
            r.shadowMesh.visible = false;
          } else {
            r.group.visible = false;
            r.shadowMesh.visible = false;
          }
        }
        return;
      }

      for (let i = 0; i < rigs.length; i++) {
        const r = rigs[i];
        r.group.visible = true;
        r.group.scale.setScalar(i < 3 ? 1.28 : 1.05);

        // Deterministic smooth state timeline (no random jitter, works for golden & 10 fps filmstrip!)
        const cycleDur = 11.5 + i * 1.4;
        const ct = (t + i * 2.9) % cycleDur;
        const perchAnchor = flowerAnchors[r.perchIdx % Math.max(1, flowerAnchors.length)];

        let flapAngle = 0.42;
        let flex = 0.0;
        let bobY = 0;

        if (ct < 5.6 || !perchAnchor) {
          // Smooth curl-like flight loop around meadow wildflowers (0.4–0.9 m/s)
          const p = t * (0.62 + (i % 3) * 0.10) + r.phase;
          const nx = r.center.x + Math.sin(p) * 0.92 + Math.sin(p * 1.7 + 1.1) * 0.24;
          const nz = r.center.z + Math.cos(p * 0.78) * 0.68 + Math.cos(p * 1.5) * 0.18;
          const ny = r.center.y + Math.sin(p * 1.35 + 0.5) * 0.22;

          // Approximate velocity tangent smoothly
          const vx = Math.cos(p) * 0.92 * 0.65;
          const vz = -Math.sin(p * 0.78) * 0.68 * 0.52;
          r.heading = Math.atan2(vx, vz);
          r.bank = Math.max(-0.42, Math.min(0.42, Math.sin(p * 1.5) * 0.34));
          r.pos.set(nx, ny, nz);

          // Intermittent 0.75 s gliding pause (wings held in a calm V!)
          const gPhase = (t + r.phase) % 3.6;
          if (gPhase > 2.75 && gPhase < 3.50) {
            flapAngle = 0.46 + Math.sin((gPhase - 2.75) * 4.2) * 0.05;
            flex = 0.25;
            bobY = -0.02;
          } else {
            const raw = asymFlap((t * r.flapHz) + r.phase);
            flapAngle = 0.15 + raw * 0.82;
            flex = raw * -1.8; // bends back slightly on fast downstroke!
            bobY = -raw * 0.032;
          }
        } else if (ct < 6.8 && perchAnchor) {
          // Smooth deceleration & hover onto real flower head
          const u = (ct - 5.6) / 1.2;
          const ease = u * u * (3 - 2 * u);
          const p = t * 0.62 + r.phase;
          const fx = r.center.x + Math.sin(p) * 0.92;
          const fz = r.center.z + Math.cos(p * 0.78) * 0.68;
          tmpTarget.copy(perchAnchor);
          r.pos.set(
            fx + (tmpTarget.x - fx) * ease,
            r.center.y + (tmpTarget.y + 0.03 - r.center.y) * ease,
            fz + (tmpTarget.z - fz) * ease,
          );
          const raw = asymFlap(t * (r.flapHz + 0.8) + r.phase);
          flapAngle = 0.22 + raw * 0.72 * (1 - ease * 0.4);
          flex = raw * -1.2;
          r.bank *= 0.8;
        } else if (ct < 10.6 && perchAnchor) {
          // Perch calmly on flower for 3.8 s, slowly opening & closing wings!
          r.pos.set(perchAnchor.x, perchAnchor.y + 0.025, perchAnchor.z);
          r.bank = 0.05;
          const open = Math.sin(t * 1.45 + r.phase) * 0.5 + 0.5;
          flapAngle = 0.16 + open * 1.05;
          flex = 0.15;
          bobY = 0;
        } else {
          // Smooth takeoff back into flight loop
          const u = (ct - 10.6) / Math.max(0.1, cycleDur - 10.6);
          const ease = u * u * (3 - 2 * u);
          tmpDir.copy(perchAnchor).lerp(r.center, ease);
          r.pos.copy(tmpDir);
          r.pos.y += Math.sin(u * Math.PI) * 0.12;
          const raw = asymFlap(t * (r.flapHz + 1.0) + r.phase);
          flapAngle = 0.18 + raw * 0.85;
          flex = raw * -1.6;
        }

        r.group.position.set(r.pos.x, r.pos.y + bobY, r.pos.z);
        r.group.rotation.set(0.14, r.heading, r.bank);
        r.wingR.rotation.z = flapAngle;
        r.wingL.rotation.z = -flapAngle;
        r.wingMat.uniforms.uWingFlex.value = flex;

        // Tiny cut-paper ground shadow oval when close to ground
        const groundY = Math.sqrt(Math.max(1, planetRadius * planetRadius - r.pos.x * r.pos.x - r.pos.z * r.pos.z)) + planetCenter.y;
        const alt = r.pos.y - groundY;
        if (alt > 0.05 && alt < 1.25) {
          r.shadowMesh.visible = true;
          r.shadowMesh.position.set(r.pos.x, groundY + 0.035, r.pos.z);
          const ss = Math.max(0.35, 1.0 - alt * 0.45);
          r.shadowMesh.scale.setScalar(ss);
        } else {
          r.shadowMesh.visible = false;
        }
      }
    },
    dispose() {
      atlas.dispose();
      bodyMat.dispose();
      shadowMat.dispose();
      wingGeos.forEach((g) => g.dispose());
      bodyHeadGeo.dispose();
      bodyThoraxGeo.dispose();
      bodyAbdGeo.dispose();
      antStemGeo.dispose();
      antClubGeo.dispose();
      shadowGeo.dispose();
      rigs.forEach((r) => r.wingMat.dispose());
    },
  };
}
