import * as THREE from 'three';
import { PALETTE } from '../core/styleTokens';
import {
  nextObjectId,
  type CutPaperOptions,
} from '../render/CutPaperMaterial';

export type MaterialFactory = (opts: CutPaperOptions) => THREE.ShaderMaterial;

/**
 * Original stylized Hero Gardener (~1.68 m tall, ~1:5.3 head-to-body ratio).
 * Built from smooth-normal capsules, lathed forms, sculpted hair locks, and a
 * smaller fitted bucket hat so outlines read hand-drawn rather than boxy.
 * Uses detailStyle 7 for jagged cut-paper shirt/apron fold shading.
 */
export function buildHeroGardener(mat: MaterialFactory): THREE.Group {
  const hero = new THREE.Group();

  const skinId = nextObjectId();
  const pantId = nextObjectId();
  const bootId = nextObjectId();
  const teeId = nextObjectId();
  const apronId = nextObjectId();
  const bagId = nextObjectId();
  const hairId = nextObjectId();
  const hatId = nextObjectId();
  const bandId = nextObjectId();
  const faceId = nextObjectId();

  const skinMat = mat({
    lit: '#edd4c7',
    shadow: '#b99ca2', // Cool muted mauve-grey skin shadow
    highlight: '#f7e6dc',
    importance: 0.90,
    objectId: skinId,
    objTerminatorWarp: 0.28,
    bandHigh: 0.62,
  });

  const bootMat = mat({
    lit: '#2f3a40',
    shadow: PALETTE.inkDeep,
    importance: 0.92,
    objectId: bootId,
    objTerminatorWarp: 0.18,
  });

  const sockMat = mat({
    lit: '#eff1e6',
    shadow: '#aebcb5',
    importance: 0.80,
    objectId: bootId,
    objTerminatorWarp: 0.20,
  });

  const pantMat = mat({
    lit: '#2f3b42',
    shadow: '#1e272c',
    highlight: '#45545c',
    importance: 0.94,
    objectId: pantId,
    detailStyle: 7,
    objTerminatorWarp: 0.28,
    bandHigh: 0.68,
  });

  const teeMat = mat({
    lit: '#f2f0e4',
    shadow: '#b0c0b8',
    highlight: '#faf9f0',
    importance: 0.92,
    objectId: teeId,
    detailStyle: 7,
    objTerminatorWarp: 0.30,
    bandHigh: 0.62,
  });

  const apronMat = mat({
    lit: PALETTE.accentMustard,
    shadow: '#c98e38',
    highlight: '#fae084',
    importance: 0.98,
    objectId: apronId,
    detailStyle: 7,
    objTerminatorWarp: 0.32,
    bandHigh: 0.60,
  });

  const bagMat = mat({
    lit: '#7f776c',
    shadow: '#4e504a',
    highlight: '#9c9488',
    importance: 0.92,
    objectId: bagId,
    objTerminatorWarp: 0.22,
    bandHigh: 0.66,
  });

  const hairMat = mat({
    lit: '#585263',
    shadow: '#383644',
    highlight: '#6d6678',
    importance: 0.96,
    objectId: hairId,
    objTerminatorWarp: 0.26,
    bandHigh: 0.65,
  });

  const hatMat = mat({
    lit: '#e4e7d8',
    shadow: '#a4b4aa',
    highlight: '#f4f5ea',
    importance: 0.96,
    objectId: hatId,
    objTerminatorWarp: 0.24,
    bandHigh: 0.62,
  });

  const bandMat = mat({
    lit: PALETTE.mintLit,
    shadow: PALETTE.mintShade,
    importance: 0.80,
    objectId: bandId,
    objTerminatorWarp: 0.20,
  });

  const faceMarkMat = mat({
    lit: PALETTE.inkDeep,
    shadow: PALETTE.inkDeep,
    importance: 0.40,
    objectId: faceId,
    receiveShadow: false,
  });

  // --- Rounded chunky boots, tapered socks & wide cuffed trousers ---
  for (const side of [-1, 1]) {
    const lx = side * 0.105;

    // Rounded shoe sole/body
    const bootMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.11, 8, 14), bootMat);
    bootMain.rotation.x = Math.PI * 0.5;
    bootMain.scale.set(0.95, 1.0, 0.82);
    bootMain.position.set(lx, 0.062, 0.045);
    hero.add(bootMain);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), bootMat);
    toeCap.scale.set(0.96, 0.72, 1.0);
    toeCap.position.set(lx, 0.052, 0.105);
    hero.add(toeCap);

    // Cream ankle & sock
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.054, 0.17, 14), sockMat);
    sock.position.set(lx, 0.175, 0);
    hero.add(sock);

    // Smoothly tapered wide cuffed garden trouser leg (Lathe for organic silhouette)
    const legPts = [
      new THREE.Vector2(0.095, 0.0),
      new THREE.Vector2(0.118, 0.06),
      new THREE.Vector2(0.112, 0.24),
      new THREE.Vector2(0.098, 0.42),
      new THREE.Vector2(0.094, 0.56),
    ];
    const legGeo = new THREE.LatheGeometry(legPts, 16);
    const leg = new THREE.Mesh(legGeo, pantMat);
    leg.position.set(lx, 0.24, 0);
    leg.rotation.z = side * -0.025;
    hero.add(leg);
  }

  // Smooth pelvis hip block uniting trouser legs seamlessly
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 12), pantMat);
  pelvis.scale.set(1.12, 0.72, 0.82);
  pelvis.position.set(0, 0.80, 0);
  hero.add(pelvis);

  // --- Narrow stylized torso (cream collar undershirt tucked cleanly inside mustard shirt/apron) ---
  const teePts = [
    new THREE.Vector2(0.115, 0.0),
    new THREE.Vector2(0.140, 0.22),
    new THREE.Vector2(0.146, 0.39),
    new THREE.Vector2(0.125, 0.49),
    new THREE.Vector2(0.062, 0.525),
  ];
  const teeBody = new THREE.Mesh(new THREE.LatheGeometry(teePts, 18), teeMat);
  teeBody.scale.set(1.02, 1.0, 0.72);
  teeBody.position.set(0, 0.83, 0);
  hero.add(teeBody);

  // Mustard gardener tunic/apron drape (encloses torso cleanly so NO white shelf sticks out!)
  const apronPts = [
    new THREE.Vector2(0.198, 0.0),
    new THREE.Vector2(0.190, 0.14),
    new THREE.Vector2(0.175, 0.32),
    new THREE.Vector2(0.162, 0.46),
    new THREE.Vector2(0.105, 0.52),
  ];
  const apronMesh = new THREE.Mesh(new THREE.LatheGeometry(apronPts, 18), apronMat);
  apronMesh.scale.set(1.08, 1.0, 0.79);
  apronMesh.position.set(0, 0.81, 0.004);
  hero.add(apronMesh);

  // Subtle rounded crew neckline collar trim
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.064, 0.012, 8, 16), teeMat);
  collar.rotation.x = Math.PI * 0.5;
  collar.position.set(0, 1.325, 0.01);
  hero.add(collar);

  // --- Long slender rounded arms & slightly oversized expressive hands ---
  for (const side of [-1, 1]) {
    // Rounded short sleeve
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.12, 8, 14), apronMat);
    sleeve.position.set(side * 0.195, 1.24, 0);
    sleeve.rotation.z = side * 0.36;
    hero.add(sleeve);

    // Upper arm
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.22, 8, 14), skinMat);
    upperArm.position.set(side * 0.235, 1.07, 0.015);
    upperArm.rotation.z = side * 0.14;
    upperArm.rotation.x = -0.06;
    hero.add(upperArm);

    // Forearm (longer reach down to mid-thigh)
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.21, 8, 14), skinMat);
    forearm.position.set(side * 0.258, 0.84, 0.042);
    forearm.rotation.z = side * 0.05;
    forearm.rotation.x = -0.14;
    hero.add(forearm);

    // Slightly oversized rounded hand + thumb silhouette
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), skinMat);
    palm.scale.set(0.75, 1.22, 0.88);
    palm.position.set(side * 0.264, 0.70, 0.062);
    hero.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.036, 6, 8), skinMat);
    thumb.position.set(side * 0.236, 0.71, 0.095);
    thumb.rotation.x = -0.5;
    hero.add(thumb);
  }

  // --- Slim flat tilted canvas seed satchel resting low on back-hip (no giant bubble!) ---
  const bagPts = [
    new THREE.Vector2(0.065, 0.0),
    new THREE.Vector2(0.105, 0.04),
    new THREE.Vector2(0.115, 0.12),
    new THREE.Vector2(0.105, 0.19),
    new THREE.Vector2(0.065, 0.22),
  ];
  const satchel = new THREE.Mesh(new THREE.LatheGeometry(bagPts, 14), bagMat);
  satchel.scale.set(0.95, 1.0, 0.44);
  satchel.position.set(0.055, 0.88, -0.155);
  satchel.rotation.z = -0.32;
  satchel.rotation.y = 0.15;
  hero.add(satchel);

  // Slim flat cross-body strap hugging torso naturally
  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.095, 1.32, 0.005),
    new THREE.Vector3(-0.035, 1.18, 0.142),
    new THREE.Vector3(0.085, 0.99, 0.115),
    new THREE.Vector3(0.152, 0.93, -0.015),
    new THREE.Vector3(0.06, 0.96, -0.148),
    new THREE.Vector3(-0.095, 1.32, 0.005),
  ]);
  const strapGeo = new THREE.TubeGeometry(strapCurve, 24, 0.016, 6, false);
  hero.add(new THREE.Mesh(strapGeo, bagMat));

  // --- Neck, sculpted ovoid head & expressive original face ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.056, 0.12, 12), skinMat);
  neck.position.set(0, 1.365, 0);
  hero.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.142, 20, 16), skinMat);
  head.scale.set(0.94, 1.06, 0.98);
  head.position.set(0, 1.505, 0.01);
  hero.add(head);

  // Clean expressive half-lidded eyes, slim brows & subtle smile/mouth (facing +Z)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), faceMarkMat);
    eye.scale.set(1.35, 0.65, 0.45);
    eye.position.set(side * 0.046, 1.495, 0.142);
    hero.add(eye);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0045, 0.030, 4, 6), faceMarkMat);
    brow.rotation.z = Math.PI * 0.5 + side * -0.10;
    brow.position.set(side * 0.046, 1.522, 0.142);
    hero.add(brow);
  }
  const mouth = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.022, 4, 6), faceMarkMat);
  mouth.rotation.z = Math.PI * 0.5;
  mouth.position.set(0, 1.448, 0.136);
  hero.add(mouth);

  // --- Jagged layered hair crown & pointed fringe locks ---
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.156, 18, 14), hairMat);
  hairCrown.scale.set(1.0, 0.94, 1.05);
  hairCrown.position.set(0, 1.535, -0.025);
  hero.add(hairCrown);

  // Sculpted tapered pointed locks framing brow, temples, and nape
  const lockSpecs: Array<[number, number, number, number, number, number, number]> = [
    [-0.08, 1.555, 0.105, 0.042, 0.11, 0.25, -0.35],
    [-0.02, 1.568, 0.118, 0.046, 0.105, 0.10, -0.18],
    [0.05, 1.562, 0.112, 0.044, 0.10, 0.18, 0.22],
    [-0.135, 1.485, 0.03, 0.052, 0.15, 0.0, 0.28],
    [0.135, 1.485, 0.03, 0.052, 0.15, 0.0, -0.28],
    [-0.115, 1.445, -0.08, 0.058, 0.16, -0.24, 0.22],
    [0.0, 1.435, -0.135, 0.072, 0.17, -0.34, 0.0],
    [0.115, 1.445, -0.08, 0.058, 0.16, -0.24, -0.22],
  ];
  for (const [lx, ly, lz, rad, len, rx, rz] of lockSpecs) {
    const lock = new THREE.Mesh(new THREE.ConeGeometry(rad, len, 7), hairMat);
    lock.position.set(lx, ly, lz);
    lock.rotation.set(rx + Math.PI, 0, rz);
    hero.add(lock);
  }

  // --- Smaller, neatly fitted canvas bucket hat ---
  const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.152, 0.115, 18), hatMat);
  hatCrown.position.set(0, 1.66, -0.015);
  hatCrown.rotation.x = -0.08;
  hero.add(hatCrown);

  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.151, 0.158, 0.032, 18), bandMat);
  hatBand.position.set(0, 1.622, -0.012);
  hatBand.rotation.x = -0.08;
  hero.add(hatBand);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.218, 0.048, 20), hatMat);
  hatBrim.position.set(0, 1.592, -0.010);
  hatBrim.rotation.x = -0.08;
  hero.add(hatBrim);

  return hero;
}
