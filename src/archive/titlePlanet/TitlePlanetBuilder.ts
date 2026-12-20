import * as THREE from 'three';
import { NATURE_PALETTE } from '../../core/styleTokens';
import {
  createCutPaperMaterial,
  nextObjectId,
  type CutPaperOptions,
  type SharedShadowUniforms,
} from '../../render/CutPaperMaterial';
import {
  buildForestTree,
  buildOrchardTree,
  buildWillowTree,
  type DioramaMaterialFactory,
} from '../../render/dioramas/dioramaHelpers';
import { ALL_FLOWER_SPECIES, buildFlowerSpecies } from '../../render/foliage/FlowerBuilder';
import { buildPlanarBoulder } from '../../render/foliage/RockBuilder';

export interface TitlePlanetHandle {
  group: THREE.Group;
  readonly radius: number;
  update(timeSec: number): void;
  dispose(): void;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Places an object on the sphere of radius `R` at spherical direction `(latRad, lonRad)`
 * oriented radially outward along the surface normal.
 */
function placeOnSphere(
  parent: THREE.Object3D,
  obj: THREE.Object3D,
  R: number,
  latDeg: number,
  lonDeg: number,
  yOffset = 0,
  yawRad = 0,
): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const n = new THREE.Vector3(
    Math.cos(lat) * Math.cos(lon),
    Math.sin(lat),
    Math.cos(lat) * Math.sin(lon),
  ).normalize();
  obj.position.copy(n).multiplyScalar(R + yOffset);
  const tiltQ = new THREE.Quaternion().setFromUnitVectors(WORLD_UP, n);
  const yawQ = new THREE.Quaternion().setFromAxisAngle(WORLD_UP, yawRad);
  obj.quaternion.multiplyQuaternions(tiltQ, yawQ);
  parent.add(obj);
  return obj.position;
}

/** Builds a miniature whitewashed countryside cottage with terracotta roof & chimney. */
function buildMiniCottage(mat: DioramaMaterialFactory, scale = 1, roofLit = '#bd7155'): THREE.Group {
  const cg = new THREE.Group();
  const plaster = mat({
    lit: '#eae7d8',
    shadow: '#b8b6a6',
    importance: 0.84,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 1,
    detailScale: 1.8,
    objTerminatorWarp: 0.08,
  });
  const roof = mat({
    lit: roofLit,
    shadow: roofLit === '#c7644b' ? '#8c3f34' : '#85493a',
    highlight: '#d6896d',
    importance: 0.86,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 18,
    objTerminatorWarp: 0.1,
  });
  const wood = mat({
    lit: '#7a6c5a',
    shadow: '#4f463c',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'building',
  });
  const glass = mat({
    lit: '#1c2529',
    shadow: '#1c2529',
    importance: 0.65,
    objectId: nextObjectId(),
    semanticClass: 'building',
    receiveShadow: false,
  });
  const frame = mat({
    lit: '#eceae0',
    shadow: '#c4c2b5',
    importance: 0.68,
    objectId: nextObjectId(),
    semanticClass: 'building',
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.82, 0.92), plaster);
  body.position.y = 0.41;
  cg.add(body);

  const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(0.98, 0.68, 4), roof);
  roofMesh.position.y = 1.12;
  roofMesh.rotation.y = Math.PI * 0.25;
  roofMesh.scale.set(1.18, 0.96, 0.96);
  cg.add(roofMesh);

  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.18), plaster);
  chim.position.set(0.32, 1.24, -0.14);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), roof);
  chimCap.position.set(0.32, 1.46, -0.14);
  cg.add(chim, chimCap);

  // Door + front window
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.42, 0.06), wood);
  door.position.set(-0.22, 0.22, 0.47);
  const winF = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.05), frame);
  winF.position.set(0.24, 0.46, 0.46);
  const winG = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.06), glass);
  winG.position.set(0.24, 0.46, 0.47);
  cg.add(door, winF, winG);

  cg.scale.setScalar(scale);
  return cg;
}

/** Hero countryside windmill with tapered plaster tower, terracotta cap & spinning sails. */
function buildMiniWindmill(mat: DioramaMaterialFactory): { group: THREE.Group; sails: THREE.Group } {
  const wg = new THREE.Group();
  const towerMat = mat({
    lit: '#eae7d8',
    shadow: '#b8b6a6',
    importance: 0.88,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 1,
    detailScale: 1.6,
    objTerminatorWarp: 0.08,
  });
  const baseMat = mat({
    lit: '#969381',
    shadow: '#707168',
    importance: 0.72,
    objectId: nextObjectId(),
    semanticClass: 'masonry',
    detailStyle: 17,
  });
  const roofMat = mat({
    lit: '#c26148',
    shadow: '#853c2f',
    importance: 0.88,
    objectId: nextObjectId(),
    semanticClass: 'building',
    detailStyle: 18,
  });
  const sailFrameMat = mat({
    lit: '#7a6c5a',
    shadow: '#4d443a',
    importance: 0.78,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });
  const sailClothMat = mat({
    lit: '#f2efe2',
    shadow: '#cfd2c3',
    importance: 0.74,
    objectId: nextObjectId(),
    semanticClass: 'prop',
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 0.46, 10), baseMat);
  plinth.position.y = 0.23;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.56, 1.55, 10), towerMat);
  tower.position.y = 1.18;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.47, 0.52, 10), roofMat);
  cap.position.y = 2.18;
  wg.add(plinth, tower, cap);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), sailFrameMat);
  hub.rotation.x = Math.PI * 0.5;
  hub.position.set(0, 1.82, 0.46);
  wg.add(hub);

  const sails = new THREE.Group();
  sails.position.set(0, 1.82, 0.56);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.065, 1.48, 0.045), sailFrameMat);
    spar.position.y = 0.74;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.10, 0.025), sailClothMat);
    cloth.position.set(0.16, 0.86, 0.01);
    arm.add(spar, cloth);
    sails.add(arm);
  }
  wg.add(sails);

  return { group: wg, sails };
}

/** Builds a curved dry-stone wall segment hugging the sphere surface. */
function buildCurvedWallArc(
  mat: DioramaMaterialFactory,
  R: number,
  latDeg: number,
  lonStartDeg: number,
  lonSpanDeg: number,
  segs = 6,
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = mat({
    lit: '#969381',
    shadow: '#707168',
    highlight: '#d0cfb6',
    importance: 0.64,
    objectId: nextObjectId(),
    semanticClass: 'masonry',
    detailStyle: 17,
    accentColor: NATURE_PALETTE.mossLit,
    accentShadow: NATURE_PALETTE.mossDark,
  });
  for (let i = 0; i < segs; i++) {
    const lon = lonStartDeg + (i / segs) * lonSpanDeg;
    const blk = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.22), wallMat);
    placeOnSphere(g, blk, R, latDeg, lon, 0.11, -THREE.MathUtils.degToRad(lon) + Math.PI * 0.5);
  }
  return g;
}

/** Builds a tiny flat patch (patchwork field, pond, or dirt path ring section) clinging to sphere. */
function buildSphericalPatch(
  R: number,
  latDeg: number,
  lonDeg: number,
  arcLatDeg: number,
  arcLonDeg: number,
  mat: THREE.ShaderMaterial,
  lift = 0.03,
): THREE.Mesh {
  const phiStart = THREE.MathUtils.degToRad(lonDeg - arcLonDeg * 0.5);
  const phiLen = THREE.MathUtils.degToRad(arcLonDeg);
  const thetaCenter = THREE.MathUtils.degToRad(90 - latDeg);
  const thetaLen = THREE.MathUtils.degToRad(arcLatDeg);
  const thetaStart = Math.max(0.02, thetaCenter - thetaLen * 0.5);
  const geo = new THREE.SphereGeometry(R + lift, 12, 8, phiStart, phiLen, thetaStart, thetaLen);
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds the miniature Countryside Village Planet seen from above on the Phase 2 title screen.
 * Reuses ONLY Style Lock v1.0 materials, foliage card clouds, planar boulders, and 14-species flowers.
 */
export function buildTitlePlanet(shared: SharedShadowUniforms): TitlePlanetHandle {
  const R = 3.65;
  const group = new THREE.Group();

  const mat = ((opts: CutPaperOptions): THREE.ShaderMaterial =>
    createCutPaperMaterial(opts, shared)) as DioramaMaterialFactory;
  mat.shared = shared;

  // 1. Base meadow sphere (#53a567 calm flat grass + #377544 hue-preserving shadows)
  const sphereGeo = new THREE.SphereGeometry(R, 36, 26);
  const sphereMat = mat({
    lit: NATURE_PALETTE.grassLight,
    shadow: NATURE_PALETTE.grassShadow,
    importance: 0.34,
    objectId: nextObjectId(),
    semanticClass: 'ground',
    detailStyle: 6,
    objTerminatorWarp: 0.14,
  });
  group.add(new THREE.Mesh(sphereGeo, sphereMat));

  // 2. Patchwork countryside fields (wheat ochre, sage clover, pale meadow, dark tilled bed)
  const fieldDefs: Array<{ lat: number; lon: number; dLat: number; dLon: number; lit: string; shd: string }> = [
    { lat: 50, lon: -145, dLat: 24, dLon: 48, lit: '#d9c57a', shd: '#a69354' }, // sunlit wheat
    { lat: 46, lon: 145, dLat: 22, dLon: 44, lit: '#72b06f', shd: '#497d4d' },  // clover patch
    { lat: 24, lon: -55, dLat: 18, dLon: 42, lit: '#c8b674', shd: '#968650' },  // barley field
    { lat: 52, lon: 48, dLat: 22, dLon: 40, lit: '#83ba7b', shd: '#528252' },   // orchard lawn
  ];
  for (const f of fieldDefs) {
    const fm = mat({
      lit: f.lit,
      shadow: f.shd,
      importance: 0.24,
      objectId: nextObjectId(),
      semanticClass: 'ground',
      detailStyle: 12,
      objTerminatorWarp: 0.12,
    });
    group.add(buildSphericalPatch(R, f.lat, f.lon, f.dLat, f.dLon, fm, 0.032));
  }

  // 3. Winding dirt path ring around mid-latitude (warm cream-sand #d7d3b4)
  const pathMat = mat({
    lit: NATURE_PALETTE.sandPathLit,
    shadow: NATURE_PALETTE.sandPathShadow,
    importance: 0.26,
    objectId: nextObjectId(),
    semanticClass: 'ground',
    detailStyle: 12,
    objTerminatorWarp: 0.1,
  });
  const pathRing = new THREE.Mesh(
    new THREE.TorusGeometry(R * Math.cos(THREE.MathUtils.degToRad(34)), 0.24, 6, 42),
    pathMat,
  );
  pathRing.rotation.x = Math.PI * 0.5;
  pathRing.position.y = R * Math.sin(THREE.MathUtils.degToRad(34)) - 0.04;
  pathRing.scale.set(1, 1, 0.28);
  group.add(pathRing);

  // Spur path leading to village pond
  group.add(buildSphericalPatch(R, 30, 108, 22, 9, pathMat, 0.04));

  // 4. Village Pond (#61b0a6 / #448780) + lily pads + leaning willow
  const pondMat = mat({
    lit: '#61b0a6',
    shadow: '#448780',
    importance: 0.44,
    objectId: nextObjectId(),
    semanticClass: 'water',
    objTerminatorWarp: 0.14,
  });
  const pondDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 18), pondMat);
  pondDisc.scale.set(1.22, 1.0, 0.88);
  placeOnSphere(group, pondDisc, R, 28, 105, -0.01, 0.3);

  const padMat = mat({
    lit: '#4e9c62',
    shadow: '#2f6a40',
    importance: 0.30,
    objectId: nextObjectId(),
    semanticClass: 'foliage',
  });
  for (const [dLat, dLon, r] of [
    [29, 100, 0.14],
    [26, 111, 0.12],
    [33, 109, 0.11],
  ]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.04, 10, 1, false, 0, Math.PI * 1.8), padMat);
    placeOnSphere(group, pad, R, dLat, dLon, 0.045, dLon);
  }
  placeOnSphere(group, buildWillowTree(mat, { lean: 0.55, scale: 0.38, seed: 2210 }), R, 16, 94, -0.08, 0.4);

  // 5. 5 Whitewashed countryside cottages (red/terracotta roofs!) around the rim
  const cottageSpecs: Array<[number, number, number, number, string]> = [
    [18, -14, 0.88, 0.25, '#bd7155'],
    [14, 52, 0.82, -0.5, '#c7644b'],
    [12, 168, 0.86, 1.1, '#bd7155'],
    [18, -112, 0.80, -0.35, '#c7644b'],
    [36, -68, 0.72, 0.75, '#b8684e'],
  ];
  cottageSpecs.forEach(([lat, lon, sc, yaw, rf]) => {
    placeOnSphere(group, buildMiniCottage(mat, sc, rf), R, lat, lon, -0.06, yaw);
  });

  // 6. Hero Windmill positioned prominently at the upper-right rim!
  const { group: windmill, sails } = buildMiniWindmill(mat);
  windmill.scale.setScalar(0.84);
  placeOnSphere(group, windmill, R, 14, -62, -0.06, 0.45);

  // 7. 3 Curved Dry-Stone Wall arcs + sculpted planar olive-taupe boulders
  group.add(buildCurvedWallArc(mat, R, 26, -155, 38, 6));
  group.add(buildCurvedWallArc(mat, R, 22, 15, 30, 5));
  group.add(buildCurvedWallArc(mat, R, 34, 128, 30, 5));

  const boulderSpecs: Array<[number, number, number, number, number, number]> = [
    [8, 122, 0.48, 0.36, 0.42, 3101],
    [16, -34, 0.42, 0.30, 0.36, 3102],
    [22, -162, 0.44, 0.32, 0.38, 3103],
    [8, -90, 0.40, 0.28, 0.36, 3104],
    [40, 74, 0.38, 0.26, 0.34, 3105],
    [12, 22, 0.36, 0.26, 0.32, 3106],
  ];
  for (const [lat, lon, rx, ry, rz, seed] of boulderSpecs) {
    placeOnSphere(
      group,
      buildPlanarBoulder(mat, { rx, ry, rz, tone: 'olive', seed, variant: 'boulder' }),
      R,
      lat,
      lon,
      -0.05,
      seed,
    );
  }

  // 8. Orchard + Ring of 22 Trees framing the planet rim silhouette!
  // 16 perimeter rim trees (lat 0°..14°) breaking the sphere circle with lush hand-inked crowns hugging the rim
  for (let i = 0; i < 16; i++) {
    const lon = i * (360 / 16) + Math.sin(i * 2.1) * 7;
    // Leave small visual breathing gaps beside windmill & pond
    if (Math.abs(lon - 300) < 10) continue;
    const lat = 2 + (i % 3) * 4.5;
    const sc = 0.30 + (i % 4) * 0.04;
    const tree =
      i % 3 === 0
        ? buildOrchardTree(mat, { fruit: i % 2 === 0 ? 'apple' : 'pear', scale: sc * 1.10, seed: 3200 + i })
        : buildForestTree(mat, {
            depthTier: i % 4 === 1 ? 'near' : i % 4 === 2 ? 'mid' : 'far',
            height: 2.5 + (i % 3) * 0.55,
            crownWidth: 1.24,
            bareBranchCount: 0,
            scale: sc * 0.96,
            seed: 3300 + i,
          });
    placeOnSphere(group, tree, R, lat, lon, -0.24, i * 0.9);
  }

  // 6 Orchard trees clustered on upper-left & lower-right mid-latitudes
  const orchardSpots: Array<[number, number, number, 'apple' | 'pear']> = [
    [42, 138, 0.30, 'apple'],
    [38, 152, 0.27, 'pear'],
    [46, 166, 0.26, 'apple'],
    [36, -130, 0.28, 'pear'],
    [28, 72, 0.28, 'apple'],
    [32, -38, 0.26, 'apple'],
  ];
  orchardSpots.forEach(([lat, lon, sc, fruit], i) => {
    placeOnSphere(group, buildOrchardTree(mat, { fruit, scale: sc, seed: 3400 + i }), R, lat, lon, -0.08, i * 0.7);
  });

  // 9. Vivid wildflower meadow dots (all 14 species across upper & rim meadows)
  for (let i = 0; i < 64; i++) {
    const sp = ALL_FLOWER_SPECIES[i % ALL_FLOWER_SPECIES.length];
    const lat = 14 + ((i * 19) % 58);
    const lon = (i * 53 + Math.sin(i * 1.7) * 14) % 360;
    const fl = buildFlowerSpecies(mat, sp, 0.62 + (i % 3) * 0.14, 3500 + i * 5, false, 'far');
    placeOnSphere(group, fl, R, lat, lon, -0.02, i * 0.5);
  }

  // 10. Subtle lower hemisphere meadow/rock ring so tilt never shows bare bottom
  for (let i = 0; i < 8; i++) {
    const lon = i * 45 + 18;
    const tree = buildForestTree(mat, {
      depthTier: 'near',
      height: 2.6,
      crownWidth: 1.24,
      bareBranchCount: 0,
      scale: 0.30,
      seed: 3600 + i,
    });
    placeOnSphere(group, tree, R, -10, lon, -0.22, i);
  }

  return {
    group,
    radius: R,
    update(timeSec: number) {
      sails.rotation.z = timeSec * 0.52;
    },
    dispose() {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}
