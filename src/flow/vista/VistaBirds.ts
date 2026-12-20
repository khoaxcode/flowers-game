import * as THREE from 'three';

interface BirdRig {
  group: THREE.Group;
  innerL: THREE.Group;
  outerL: THREE.Group;
  innerR: THREE.Group;
  outerR: THREE.Group;
  speed: number;
  baseY: number;
  z: number;
  phase: number;
}

export interface VistaBirdsHandle {
  group: THREE.Group;
  update(timeSec: number, reducedMotion?: boolean): void;
  dispose(): void;
}

function makeBirdWingShape(dir: -1 | 1): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(dir * 0.18, 0.055, dir * 0.34, 0.025);
  s.quadraticCurveTo(dir * 0.20, -0.025, 0, -0.032);
  s.closePath();
  return s;
}

/**
 * 3 distant sky birds with proper swept tapered silhouettes and 2-segment articulated wings,
 * alternating smooth full-rate wingbeats with calm glides (zero per-frame allocations).
 */
export function buildVistaBirds(): VistaBirdsHandle {
  const group = new THREE.Group();
  const birdMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      layout(location = 0) out vec4 gColor;
      layout(location = 1) out vec4 gNormalImp;
      layout(location = 2) out vec4 gMeta;
      void main() {
        gColor = vec4(0.024, 0.033, 0.040, 1.0); // #262f35 ink bird silhouette
        gNormalImp = vec4(0.5, 0.5, 1.0, 0.40);
        gMeta = vec4(0.0, 0.0, 0.0, 0.0);
      }
    `,
  });

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, 0.03);
  bodyShape.quadraticCurveTo(0.05, 0.015, 0.14, 0);
  bodyShape.lineTo(-0.08, 0.012);
  bodyShape.lineTo(-0.14, 0.042);
  bodyShape.lineTo(-0.10, 0);
  bodyShape.lineTo(-0.14, -0.042);
  bodyShape.lineTo(-0.08, -0.012);
  bodyShape.closePath();

  const bodyGeo = new THREE.ShapeGeometry(bodyShape);
  bodyGeo.rotateX(-Math.PI * 0.5);

  const innerGeoR = new THREE.ShapeGeometry(makeBirdWingShape(1));
  innerGeoR.rotateX(-Math.PI * 0.5);
  const innerGeoL = new THREE.ShapeGeometry(makeBirdWingShape(-1));
  innerGeoL.rotateX(-Math.PI * 0.5);

  const outerShapeR = new THREE.Shape();
  outerShapeR.moveTo(0, 0.025);
  outerShapeR.quadraticCurveTo(0.16, 0.012, 0.30, -0.065);
  outerShapeR.quadraticCurveTo(0.14, -0.038, 0, -0.022);
  outerShapeR.closePath();
  const outerGeoR = new THREE.ShapeGeometry(outerShapeR);
  outerGeoR.rotateX(-Math.PI * 0.5);

  const outerShapeL = new THREE.Shape();
  outerShapeL.moveTo(0, 0.025);
  outerShapeL.quadraticCurveTo(-0.16, 0.012, -0.30, -0.065);
  outerShapeL.quadraticCurveTo(-0.14, -0.038, 0, -0.022);
  outerShapeL.closePath();
  const outerGeoL = new THREE.ShapeGeometry(outerShapeL);
  outerGeoL.rotateX(-Math.PI * 0.5);

  const rigs: BirdRig[] = [];
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    body.userData.noShadowCast = true;
    g.add(body);

    const innerR = new THREE.Group();
    const innerRM = new THREE.Mesh(innerGeoR, birdMat);
    innerRM.userData.noShadowCast = true;
    innerR.add(innerRM);
    const outerR = new THREE.Group();
    outerR.position.x = 0.32;
    const outerRM = new THREE.Mesh(outerGeoR, birdMat);
    outerRM.userData.noShadowCast = true;
    outerR.add(outerRM);
    innerR.add(outerR);

    const innerL = new THREE.Group();
    const innerLM = new THREE.Mesh(innerGeoL, birdMat);
    innerLM.userData.noShadowCast = true;
    innerL.add(innerLM);
    const outerL = new THREE.Group();
    outerL.position.x = -0.32;
    const outerLM = new THREE.Mesh(outerGeoL, birdMat);
    outerLM.userData.noShadowCast = true;
    outerL.add(outerLM);
    innerL.add(outerL);

    g.add(innerR, innerL);
    g.scale.setScalar(0.82 - i * 0.10);
    g.rotation.y = Math.PI * 0.5;
    group.add(g);

    rigs.push({
      group: g,
      innerL,
      outerL,
      innerR,
      outerR,
      speed: 0.72 + i * 0.16,
      baseY: 5.05 + i * 0.72,
      z: -13.2 - i * 1.6,
      phase: i * 2.15,
    });
  }

  return {
    group,
    update(timeSec: number, reducedMotion = false) {
      const t = reducedMotion ? 0 : timeSec;
      for (let i = 0; i < rigs.length; i++) {
        const b = rigs[i];
        const x = ((t * b.speed + b.phase * 3.8) % 24) - 12;
        const bob = Math.sin(t * 0.9 + b.phase) * 0.16;
        b.group.position.set(x, b.baseY + bob, b.z);

        // Smooth flapping bursts alternating with calm 1.6 s glides!
        const gCycle = (t + b.phase) % 4.0;
        let innerAng: number;
        let outerAng: number;
        if (gCycle > 2.3) {
          // Graceful shallow V glide
          innerAng = 0.16 + Math.sin(t * 1.2 + b.phase) * 0.04;
          outerAng = -0.22;
        } else {
          const fl = Math.sin(t * 4.8 + b.phase);
          innerAng = fl * 0.44;
          outerAng = -0.18 + Math.sin(t * 4.8 + b.phase - 0.65) * 0.36;
        }
        b.innerR.rotation.z = innerAng;
        b.outerR.rotation.z = outerAng;
        b.innerL.rotation.z = -innerAng;
        b.outerL.rotation.z = -outerAng;
      }
    },
    dispose() {
      bodyGeo.dispose();
      innerGeoL.dispose();
      innerGeoR.dispose();
      outerGeoL.dispose();
      outerGeoR.dispose();
      birdMat.dispose();
    },
  };
}
