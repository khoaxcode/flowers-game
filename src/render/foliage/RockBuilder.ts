import * as THREE from 'three';
import { NATURE_PALETTE } from '../../core/styleTokens';
import { type MaterialFactory } from '../../entities/HeroGardener';
import { nextObjectId } from '../CutPaperMaterial';
import { buildFlowerSpecies, buildTwoToneLeafMesh } from './FlowerBuilder';
import { createRng } from './HandInkCanvas';

export type RockVariant = 'boulder' | 'cliff' | 'slab' | 'wallStone';
export type RockTone = 'olive' | 'cream';

interface ClipPlane {
  normal: THREE.Vector3; // outward unit normal
  d: number; // keep points where normal.dot(p) <= d
}

interface PolyFace {
  verts: THREE.Vector3[];
  normal: THREE.Vector3;
}

const EPS = 1e-5;

/**
 * Clips a convex polygon against half-space `n . p <= d` (Sutherland-Hodgman).
 * Returns empty array if fully clipped out.
 */
function clipPolygonByPlane(verts: THREE.Vector3[], plane: ClipPlane): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  const count = verts.length;
  if (count < 3) return out;

  for (let i = 0; i < count; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % count];
    const da = plane.normal.dot(a) - plane.d;
    const db = plane.normal.dot(b) - plane.d;
    const aIn = da <= EPS;
    const bIn = db <= EPS;

    if (aIn && bIn) {
      out.push(b.clone());
    } else if (aIn && !bIn) {
      const denom = da - db;
      if (Math.abs(denom) > EPS) {
        const t = Math.max(0, Math.min(1, da / denom));
        out.push(a.clone().lerp(b, t));
      }
    } else if (!aIn && bIn) {
      const denom = da - db;
      if (Math.abs(denom) > EPS) {
        const t = Math.max(0, Math.min(1, da / denom));
        out.push(a.clone().lerp(b, t));
      }
      out.push(b.clone());
    }
  }

  // Deduplicate near-identical consecutive vertices
  const clean: THREE.Vector3[] = [];
  for (let i = 0; i < out.length; i++) {
    const p = out[i];
    const prev = clean.length > 0 ? clean[clean.length - 1] : out[out.length - 1];
    if (p.distanceTo(prev) > 1e-4) clean.push(p);
  }
  return clean.length >= 3 ? clean : [];
}

/**
 * Slices a convex polyhedron (array of outward-oriented faces) by a half-space plane,
 * adding a new cap face on the cutting plane if an intersection occurred.
 */
function slicePolyhedronByPlane(faces: PolyFace[], plane: ClipPlane): PolyFace[] {
  const nextFaces: PolyFace[] = [];
  const capPoints: THREE.Vector3[] = [];

  for (const face of faces) {
    const clipped = clipPolygonByPlane(face.verts, plane);
    if (clipped.length >= 3) {
      nextFaces.push({ verts: clipped, normal: face.normal.clone() });
      for (const v of clipped) {
        if (Math.abs(plane.normal.dot(v) - plane.d) < 2.5e-3) {
          if (!capPoints.some((cp) => cp.distanceTo(v) < 2e-3)) {
            capPoints.push(v.clone());
          }
        }
      }
    }
  }

  if (capPoints.length >= 3) {
    // Sort cap vertices CCW around plane.normal so winding is strictly outward
    const center = new THREE.Vector3();
    for (const p of capPoints) center.add(p);
    center.divideScalar(capPoints.length);

    const ref = Math.abs(plane.normal.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3().crossVectors(ref, plane.normal).normalize();
    const bitangent = new THREE.Vector3().crossVectors(plane.normal, tangent).normalize();

    capPoints.sort((a, b) => {
      const va = a.clone().sub(center);
      const vb = b.clone().sub(center);
      const aa = Math.atan2(va.dot(bitangent), va.dot(tangent));
      const ab = Math.atan2(vb.dot(bitangent), vb.dot(tangent));
      return aa - ab;
    });

    nextFaces.push({ verts: capPoints, normal: plane.normal.clone() });
  }

  return nextFaces;
}

function makeStartingBox(hx: number, h: number, hz: number): PolyFace[] {
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  return [
    { verts: [p(-hx, 0, -hz), p(hx, 0, -hz), p(hx, 0, hz), p(-hx, 0, hz)], normal: new THREE.Vector3(0, -1, 0) },
    { verts: [p(-hx, h, hz), p(hx, h, hz), p(hx, h, -hz), p(-hx, h, -hz)], normal: new THREE.Vector3(0, 1, 0) },
    { verts: [p(-hx, 0, hz), p(hx, 0, hz), p(hx, h, hz), p(-hx, h, hz)], normal: new THREE.Vector3(0, 0, 1) },
    { verts: [p(hx, 0, -hz), p(-hx, 0, -hz), p(-hx, h, -hz), p(hx, h, -hz)], normal: new THREE.Vector3(0, 0, -1) },
    { verts: [p(hx, 0, hz), p(hx, 0, -hz), p(hx, h, -hz), p(hx, h, hz)], normal: new THREE.Vector3(1, 0, 0) },
    { verts: [p(-hx, 0, -hz), p(-hx, 0, hz), p(-hx, h, hz), p(-hx, h, -hz)], normal: new THREE.Vector3(-1, 0, 0) },
  ];
}

/**
 * Rebuilt Phase 1E Planar Rock Generator:
 *   Produces few, LARGE, clean flat-shaded convex planes via 3D half-space clipping.
 *   Encodes:
 *     - exact flat outward face normal per plane (zero smooth blobby gem shading!)
 *     - uv.x = edge proximity (1.0 at face centroid -> 0.0 at plane rim for Rule #7 smudgy vertical edges)
 *     - uv.y = normalized height (0.0 at base -> 1.0 at top for moss caps & ragged grass bite)
 */
export function createSculptedPlanarRockGeometry(
  rx: number,
  ry: number,
  rz: number,
  seed = 1,
  variant: RockVariant = 'boulder',
): THREE.BufferGeometry {
  const rng = createRng(seed * 197 + 31);
  const hx = Math.max(0.12, rx) * 1.45;
  const h = Math.max(0.12, ry) * 1.45;
  const hz = Math.max(0.12, rz) * 1.45;

  let faces = makeStartingBox(hx, h, hz);

  // 1) Tilted flat top shelf (6-15° depending on variant)
  const topTiltDeg = variant === 'slab' ? 5 + rng() * 5 : variant === 'wallStone' ? 3 + rng() * 5 : 7 + rng() * 9;
  const topTilt = THREE.MathUtils.degToRad(topTiltDeg);
  const topAz = rng() * Math.PI * 2;
  const topNormal = new THREE.Vector3(
    Math.sin(topTilt) * Math.cos(topAz),
    Math.cos(topTilt),
    Math.sin(topTilt) * Math.sin(topAz),
  ).normalize();
  const topHeight = variant === 'slab' ? ry * (0.72 + rng() * 0.14) : variant === 'wallStone' ? ry * (0.94 + rng() * 0.08) : ry * (0.96 + rng() * 0.16);
  faces = slicePolyhedronByPlane(faces, {
    normal: topNormal,
    d: topHeight * topNormal.y,
  });

  // 2) 5-7 broad steep cliff side planes forming crisp large planar faces
  const sideCount = variant === 'wallStone' ? 5 : variant === 'cliff' ? 6 : 5 + Math.floor(rng() * 3);
  for (let i = 0; i < sideCount; i++) {
    const baseAng = (i / sideCount) * Math.PI * 2 + (rng() - 0.5) * 0.42;
    const batter = variant === 'wallStone'
      ? 0.04 + rng() * 0.12
      : variant === 'cliff'
        ? 0.10 + rng() * 0.24
        : 0.16 + rng() * 0.28;
    const nx = Math.cos(baseAng);
    const nz = Math.sin(baseAng);
    const normal = new THREE.Vector3(nx, batter, nz).normalize();
    const reach = (Math.abs(nx) * rx + Math.abs(nz) * rz) * (variant === 'wallStone' ? 0.92 + rng() * 0.12 : 0.78 + rng() * 0.26);
    const d = Math.max(0.08, reach) + batter * (ry * 0.25);
    faces = slicePolyhedronByPlane(faces, { normal, d });
  }

  // 3) 1-2 broad shoulder bevel planes (gives large stepped stone silhouettes)
  const bevelCount = variant === 'wallStone' ? 1 : 2;
  for (let i = 0; i < bevelCount; i++) {
    const ang = rng() * Math.PI * 2;
    const elev = 0.52 + rng() * 0.30;
    const normal = new THREE.Vector3(Math.cos(ang), elev, Math.sin(ang)).normalize();
    const dist = Math.hypot(rx * Math.cos(ang), rz * Math.sin(ang)) * (0.72 + rng() * 0.18) + ry * elev * (0.72 + rng() * 0.16);
    faces = slicePolyhedronByPlane(faces, { normal, d: Math.max(0.14, dist) });
  }

  // Fallback guard if over-clipped (never return empty geometry)
  if (faces.length < 4) {
    faces = makeStartingBox(rx, ry, rz);
  }

  // Compute actual height bounds for normalized uv.y
  let minY = Infinity;
  let maxY = -Infinity;
  for (const f of faces) {
    for (const v of f.verts) {
      if (Number.isFinite(v.y)) {
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
    }
  }
  const spanY = Math.max(0.05, maxY - minY);

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const cross = new THREE.Vector3();

  for (const face of faces) {
    const vs = face.verts;
    if (vs.length < 3) continue;

    const centroid = new THREE.Vector3();
    for (const v of vs) centroid.add(v);
    centroid.divideScalar(vs.length);
    const cUvY = Math.max(0, Math.min(1, (centroid.y - minY) / spanY));

    const fn = face.normal.clone().normalize();

    for (let i = 0; i < vs.length; i++) {
      const a = vs[i];
      const b = vs[(i + 1) % vs.length];
      e1.subVectors(a, centroid);
      e2.subVectors(b, centroid);
      cross.crossVectors(e1, e2);
      if (cross.lengthSq() < 1e-8) continue;

      // Guarantee strictly outward CCW winding
      const v1 = cross.dot(fn) >= 0 ? a : b;
      const v2 = cross.dot(fn) >= 0 ? b : a;
      const y1 = Math.max(0, Math.min(1, (v1.y - minY) / spanY));
      const y2 = Math.max(0, Math.min(1, (v2.y - minY) / spanY));

      positions.push(
        centroid.x, centroid.y - minY, centroid.z,
        v1.x, v1.y - minY, v1.z,
        v2.x, v2.y - minY, v2.z,
      );
      normals.push(
        fn.x, fn.y, fn.z,
        fn.x, fn.y, fn.z,
        fn.x, fn.y, fn.z,
      );
      // uv.x = 1 at face centroid, 0 at polygon rim (for smudgy vertical edges!)
      uvs.push(
        1.0, cUvY,
        0.0, y1,
        0.0, y2,
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

export interface PlanarBoulderSpec {
  rx: number;
  ry: number;
  rz: number;
  tone?: RockTone;
  seed?: number;
  variant?: RockVariant;
}

/** Builds a sculpted flat-plane rock (detailStyle=14, importance=0.50 -> ZERO facet lines!). */
export function buildPlanarBoulder(
  mat: MaterialFactory,
  spec: PlanarBoulderSpec,
): THREE.Mesh {
  const tone = spec.tone ?? 'olive';
  const isCream = tone === 'cream';
  // B.2 Palette budget: 60-70% olive-taupe #989582 family, 10-20% cream #d7d8ba accent planes ONLY,
  // <= 8% sharp moss green, <= 10% cool shadow slate. No whole-boulder bleached cream blocks!
  const rockMat = mat({
    lit: isCream ? '#9f9c88' : '#989582',
    shadow: isCream ? '#7a796d' : '#72746b',
    highlight: '#d7d8ba',
    importance: 0.50, // isRock: outer silhouette only, ZERO per-facet lines!
    objectId: nextObjectId(),
    semanticClass: 'rock',
    detailStyle: 14,
    accentColor: NATURE_PALETTE.mossLit,
    accentShadow: NATURE_PALETTE.mossDark,
    objTerminatorWarp: 0.02, // Crisp flat plane tones
  });
  return new THREE.Mesh(
    createSculptedPlanarRockGeometry(spec.rx, spec.ry, spec.rz, spec.seed ?? 1, spec.variant ?? 'boulder'),
    rockMat,
  );
}

/** Scattered small flat cream pebbles (#e5e4ce) with thin dark green-grey outline. */
export function buildCreamPebbleCluster(
  mat: MaterialFactory,
  count = 4,
  seed = 1,
): THREE.Group {
  const rng = createRng(seed * 67 + 9);
  const g = new THREE.Group();
  const pebMat = mat({
    lit: NATURE_PALETTE.pebbleCream,
    shadow: '#c8c6b0',
    importance: 0.52, // thin rock outline
    objectId: nextObjectId(),
    semanticClass: 'rock',
    detailStyle: 0,
    objTerminatorWarp: 0.06,
  });
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = 0.14 + rng() * 0.42;
    const rx = 0.065 + rng() * 0.065;
    const ry = 0.032 + rng() * 0.028;
    const rz = 0.055 + rng() * 0.055;
    const m = new THREE.Mesh(createSculptedPlanarRockGeometry(rx, ry, rz, seed * 13 + i, 'slab'), pebMat);
    m.position.set(Math.cos(a) * d, -0.008, Math.sin(a) * d);
    m.rotation.y = rng() * Math.PI * 2;
    g.add(m);
  }
  return g;
}

/** Hero planar rock + flanking slab + small cream pebbles at base. */
export function buildRockCluster(
  mat: MaterialFactory,
  spec: { scale?: number; tone?: RockTone; seed?: number } = {},
): THREE.Group {
  const g = new THREE.Group();
  const s = spec.scale ?? 1;
  const seed = spec.seed ?? 1;
  const tone = spec.tone ?? 'olive';

  const hero = buildPlanarBoulder(mat, { rx: 1.05, ry: 0.88, rz: 0.85, tone, seed, variant: 'cliff' });
  g.add(hero);

  const flank = buildPlanarBoulder(mat, {
    rx: 0.62,
    ry: 0.36,
    rz: 0.54,
    tone: tone === 'olive' ? 'cream' : 'olive',
    seed: seed + 17,
    variant: 'slab',
  });
  flank.position.set(0.88, -0.02, 0.28);
  flank.rotation.y = 0.65;
  g.add(flank);

  const pebbles = buildCreamPebbleCluster(mat, 4, seed + 41);
  pebbles.position.set(-0.22, 0, 0.78);
  g.add(pebbles);

  g.scale.setScalar(s);
  return g;
}

/**
 * Phase 1F Dry-Stone Wall (Spec C — Masonry):
 *   Unified gently curved, slightly battered continuous wall hull + irregular overhanging
 *   coping slabs sharing ONE objectId (semanticClass: 'masonry', detailStyle: 17) so it
 *   reads as large flat hand-laid stones (±5% tone shifts, thin dark mortar, sparse joint
 *   lines, moss caps) instead of stacked low-poly boxes — plus crevice sprouts & flowers!
 */
export function buildDryStoneWall(
  mat: MaterialFactory,
  spec: { length?: number; height?: number; depth?: number; curveRad?: number; seed?: number } = {},
): THREE.Group {
  const g = new THREE.Group();
  const len = spec.length ?? 6.4;
  const h = spec.height ?? 1.24;
  const depth = spec.depth ?? 0.62;
  const curveAmp = spec.curveRad ?? 0.36;
  const seed = spec.seed ?? 1;
  const rng = createRng(seed * 131 + 7);

  const wallOid = nextObjectId();
  const wallMat = mat({
    lit: '#969381',
    shadow: '#707168',
    highlight: '#d0cfb6',
    importance: 0.62, // Architectural outer wall silhouette line
    objectId: wallOid,
    semanticClass: 'masonry',
    detailStyle: 17, // Procedural irregular dry-stone masonry + moss caps + base grass bite
    accentColor: NATURE_PALETTE.mossLit,
    accentShadow: NATURE_PALETTE.mossDark,
    objTerminatorWarp: 0.06,
  });

  // Sculpted gently curved, battered continuous stone wall hull
  const segX = 24;
  const segY = 5;
  const bodyGeo = new THREE.BoxGeometry(len, h, depth, segX, segY, 2);
  bodyGeo.translate(0, h * 0.5, 0);
  const pos = bodyGeo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const u = x / len; // -0.5..0.5
    const v = Math.max(0, Math.min(1, y / h)); // 0..1
    // Slight inward batter toward top so wall looks grounded & historic
    const batter = 1.0 - v * 0.22;
    z *= batter;
    // Gentle organic curve along wall length
    z += curveAmp * Math.sin(u * Math.PI);
    // Subtle hand-laid organic wobble on top coping & faces (never rigid box!)
    if (v > 0.85) {
      y += Math.sin(x * 2.1 + seed) * 0.045 + Math.cos(x * 4.7 + seed * 0.6) * 0.025;
    }
    const endRound = Math.max(0, (Math.abs(u) - 0.44) / 0.06);
    if (endRound > 0) {
      z *= 1.0 - endRound * 0.14;
    }
    z += Math.sin(x * 3.1 + y * 2.7 + seed) * 0.018;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  bodyGeo.computeVertexNormals();
  const bodyMesh = new THREE.Mesh(bodyGeo, wallMat);
  g.add(bodyMesh);

  // 7 Irregular overhanging flat coping capstones sharing wallOid (enrich top silhouette without box borders!)
  const capCount = 7;
  for (let i = 0; i < capCount; i++) {
    const u = (i + 0.5) / capCount - 0.5;
    const x = u * len * 0.94 + (rng() - 0.5) * 0.08;
    const zCurve = curveAmp * Math.sin(u * Math.PI);
    const w = (len / capCount) * (0.86 + rng() * 0.20);
    const capH = 0.11 + rng() * 0.06;
    const capD = depth * (0.82 + rng() * 0.10);
    const cap = new THREE.Mesh(
      createSculptedPlanarRockGeometry(w * 0.52, capH, capD * 0.54, seed * 41 + i, 'wallStone'),
      wallMat,
    );
    cap.position.set(x, h - 0.05 + (rng() - 0.5) * 0.03, zCurve + (rng() - 0.5) * 0.03);
    cap.rotation.y = (rng() - 0.5) * 0.08;
    g.add(cap);
  }

  // Crevice plants (slender 2-tone veined sprouts) growing right out of mortar gaps & top moss!
  const sproutSpots: Array<[number, number, number, number]> = [
    [-len * 0.32, h * 0.62, 0.22, 0.72],
    [-len * 0.10, h * 0.98, 0.06, 0.28],
    [len * 0.14, h * 0.44, 0.25, 0.85],
    [len * 0.29, h * 0.96, -0.04, 0.22],
    [len * 0.02, h * 0.28, 0.27, 0.90],
  ];
  sproutSpots.forEach(([sx, sy, dz, tilt], idx) => {
    const u = sx / len;
    const zBase = curveAmp * Math.sin(u * Math.PI) + dz;
    for (let k = 0; k < 2; k++) {
      const leaf = buildTwoToneLeafMesh(mat, 0.075 + rng() * 0.02, 0.18 + rng() * 0.08, seed * 71 + idx * 5 + k, 0.36);
      leaf.position.set(sx + (k - 0.5) * 0.05, sy, zBase);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = (k === 0 ? -0.45 : 0.45) + (rng() - 0.5) * 0.3;
      leaf.rotation.x = tilt;
      g.add(leaf);
    }
  });

  // Petite wildflowers growing from wall crevices & top coping seams
  const wallFlowers: Array<['poppy' | 'bluebell' | 'daisy' | 'buttercup', number, number, number, number]> = [
    ['daisy', -len * 0.24, h * 0.96, 0.05, 0.62],
    ['bluebell', len * 0.06, h * 0.98, 0.02, 0.64],
    ['buttercup', -len * 0.05, h * 0.52, 0.26, 0.56],
    ['poppy', len * 0.26, h * 0.95, -0.02, 0.60],
  ];
  wallFlowers.forEach(([sp, fx, fy, dz, sc], idx) => {
    const u = fx / len;
    const zBase = curveAmp * Math.sin(u * Math.PI) + dz;
    const fl = buildFlowerSpecies(mat, sp, sc, seed * 19 + idx * 11, false, 'close');
    fl.position.set(fx, fy - 0.08, zBase);
    fl.rotation.x = fy < h * 0.7 ? 0.55 : 0.12;
    g.add(fl);
  });

  // Scattered cream pebbles hugging base edge
  for (let i = 0; i < 3; i++) {
    const p = buildCreamPebbleCluster(mat, 3, seed + 80 + i * 9);
    p.position.set(-len * 0.32 + i * len * 0.32, 0, depth * 0.62 + (i === 1 ? curveAmp * 0.65 : 0));
    g.add(p);
  }

  return g;
}
