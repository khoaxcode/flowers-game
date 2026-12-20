import * as THREE from 'three';
import {
  createCutPaperMaterial,
  nextObjectId,
  type SharedShadowUniforms,
} from '../../render/CutPaperMaterial';
import { TITLE_COLORS, tilePopScale } from './titleTokens';

export interface TitleGlyphsHandle {
  group: THREE.Group;
  tiles: THREE.Group[];
  /** Updates staggered pop-in animation (relSec relative to wipeStart = 0). */
  updateEntry(
    relSec: number,
    idleTimeSec: number,
    timing: { tilesStartSec: number; tilesStaggerSec: number; tilesPopDurationSec: number },
    reducedMotion?: boolean,
  ): void;
  /** Updates Stage F gravity tumble-away when ENTER is clicked (diveSec from 0..1.45). */
  updateDive(diveSec: number): void;
  /** Forces fully settled display (for /golden). */
  setSettled(): void;
  dispose(): void;
}

/**
 * Helper to create a rounded-corner botanical block rectangle in 2D shape coordinates.
 * Unit tile space is [-0.5, 0.5] x [-0.5, 0.5].
 */
function addRoundedRect(
  target: THREE.Shape | THREE.Path,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w * 0.45, h * 0.45);
  target.moveTo(x + rad, y);
  target.lineTo(x + w - rad, y);
  target.quadraticCurveTo(x + w, y, x + w, y + rad);
  target.lineTo(x + w, y + h - rad);
  target.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  target.lineTo(x + rad, y + h);
  target.quadraticCurveTo(x, y + h, x, y + h - rad);
  target.lineTo(x, y + rad);
  target.quadraticCurveTo(x, y, x + rad, y);
}

/** Helper to add a closed polygon with optional simple rounded look (extruded flat cut-paper). */
function makePolyShape(pts: Array<[number, number]>): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

/**
 * Original chunky botanical block-letter alphabet for "FLOWERS" + 2 ornament tiles.
 * Designed for INSTANT readability (bold 0.24-wide stems, clear open counters, softly
 * curved petal-inspired corners — completely distinct from the original reference glyphs!).
 *
 * Grid (3x3):
 *   Row 0 (top):    F  L  O
 *   Row 1 (middle): W  E  R
 *   Row 2 (bottom): S  [5-petal blossom]  [angled leaf]
 */
function buildLetterShapes(glyph: string): { main: THREE.Shape[]; accent?: { shapes: THREE.Shape[]; color: string; shade: string } } {
  switch (glyph) {
    case 'F': {
      // Bold F with softly rounded outer corners
      const s = makePolyShape([
        [-0.44, -0.46],
        [-0.16, -0.46],
        [-0.16, -0.10],
        [0.32, -0.10],
        [0.36, 0.14],
        [-0.16, 0.14],
        [-0.16, 0.22],
        [0.44, 0.22],
        [0.44, 0.46],
        [-0.44, 0.46],
      ]);
      return { main: [s] };
    }
    case 'L': {
      const s = makePolyShape([
        [-0.44, -0.46],
        [0.44, -0.46],
        [0.44, -0.20],
        [-0.16, -0.20],
        [-0.16, 0.46],
        [-0.44, 0.46],
      ]);
      return { main: [s] };
    }
    case 'O': {
      const s = new THREE.Shape();
      addRoundedRect(s, -0.45, -0.46, 0.90, 0.92, 0.28);
      const hole = new THREE.Path();
      addRoundedRect(hole, -0.17, -0.19, 0.34, 0.38, 0.13);
      s.holes.push(hole);
      return { main: [s] };
    }
    case 'W': {
      // Unmistakable chunky W with crisp open V-notches
      const s = makePolyShape([
        [-0.48, 0.46],
        [-0.24, 0.46],
        [-0.15, -0.06],
        [-0.08, 0.22],
        [0.08, 0.22],
        [0.15, -0.06],
        [0.24, 0.46],
        [0.48, 0.46],
        [0.32, -0.46],
        [0.09, -0.46],
        [0.0, -0.10],
        [-0.09, -0.46],
        [-0.32, -0.46],
      ]);
      return { main: [s] };
    }
    case 'E': {
      const s = makePolyShape([
        [-0.44, -0.46],
        [0.44, -0.46],
        [0.44, -0.22],
        [-0.16, -0.22],
        [-0.16, -0.12],
        [0.34, -0.12],
        [0.34, 0.12],
        [-0.16, 0.12],
        [-0.16, 0.22],
        [0.44, 0.22],
        [0.44, 0.46],
        [-0.44, 0.46],
      ]);
      return { main: [s] };
    }
    case 'R': {
      const s = new THREE.Shape();
      // Outer R silhouette with angled stout leg
      s.moveTo(-0.44, -0.46);
      s.lineTo(-0.16, -0.46);
      s.lineTo(-0.16, -0.10);
      s.lineTo(0.0, -0.10);
      s.lineTo(0.18, -0.46);
      s.lineTo(0.46, -0.46);
      s.lineTo(0.24, -0.06);
      s.quadraticCurveTo(0.44, 0.02, 0.44, 0.20);
      s.quadraticCurveTo(0.44, 0.46, 0.12, 0.46);
      s.lineTo(-0.44, 0.46);
      s.closePath();

      const hole = new THREE.Path();
      addRoundedRect(hole, -0.16, 0.12, 0.30, 0.14, 0.06);
      s.holes.push(hole);
      return { main: [s] };
    }
    case 'S': {
      // Chunky bold geometric S with unmistakable alternating openings
      const s = makePolyShape([
        [-0.44, -0.46],
        [0.44, -0.46],
        [0.44, 0.12],
        [-0.16, 0.12],
        [-0.16, 0.22],
        [0.44, 0.22],
        [0.44, 0.46],
        [-0.44, 0.46],
        [-0.44, -0.12],
        [0.16, -0.12],
        [0.16, -0.22],
        [-0.44, -0.22],
      ]);
      return { main: [s] };
    }
    case 'FLOWER': {
      // Cream rounded tile housing a chunky 5-petal botanical blossom!
      const s = new THREE.Shape();
      const petals = 5;
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const r = 0.31 + 0.16 * Math.pow(Math.abs(Math.cos(a * petals * 0.5)), 0.72);
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) s.moveTo(x, y);
        else s.lineTo(x, y);
      }
      s.closePath();
      const center = new THREE.Shape();
      center.absarc(0, 0, 0.16, 0, Math.PI * 2, false);
      return {
        main: [s],
        accent: { shapes: [center], color: TITLE_COLORS.enterBody, shade: TITLE_COLORS.enterBevel },
      };
    }
    case 'LEAF':
    default: {
      // Curved botanical sprout leaf with a crisp stem notch & bright green vein dot
      const s = new THREE.Shape();
      s.moveTo(-0.36, -0.42);
      s.quadraticCurveTo(-0.38, 0.18, 0.34, 0.44);
      s.quadraticCurveTo(0.38, -0.18, -0.16, -0.34);
      s.lineTo(-0.28, -0.46);
      s.closePath();

      const vein = new THREE.Shape();
      vein.moveTo(-0.18, -0.18);
      vein.quadraticCurveTo(0.02, 0.06, 0.18, 0.22);
      vein.lineTo(0.14, 0.26);
      vein.quadraticCurveTo(-0.04, 0.10, -0.22, -0.14);
      vein.closePath();
      return {
        main: [s],
        accent: { shapes: [vein], color: TITLE_COLORS.glyphAccentLeaf, shade: '#377544' },
      };
    }
  }
}

const GRID_LAYOUT: Array<{ glyph: string; col: number; row: number; tiltZ: number }> = [
  { glyph: 'F', col: 0, row: 0, tiltZ: 0.025 },
  { glyph: 'L', col: 1, row: 0, tiltZ: -0.02 },
  { glyph: 'O', col: 2, row: 0, tiltZ: 0.03 },
  { glyph: 'W', col: 0, row: 1, tiltZ: -0.022 },
  { glyph: 'E', col: 1, row: 1, tiltZ: 0.018 },
  { glyph: 'R', col: 2, row: 1, tiltZ: -0.026 },
  { glyph: 'S', col: 0, row: 2, tiltZ: 0.028 },
  { glyph: 'FLOWER', col: 1, row: 2, tiltZ: -0.018 },
  { glyph: 'LEAF', col: 2, row: 2, tiltZ: 0.03 },
];

export function buildTitleGlyphs(shared: SharedShadowUniforms): TitleGlyphsHandle {
  const group = new THREE.Group();
  const tiles: THREE.Group[] = [];
  const restPos: THREE.Vector3[] = [];
  const restRot: THREE.Euler[] = [];

  const cellW = 1.44;
  const cellH = 1.54;
  const extrudeDepth = 0.62;

  GRID_LAYOUT.forEach((def, idx) => {
    const tileGroup = new THREE.Group();
    const { main, accent } = buildLetterShapes(def.glyph);

    const tileMat = createCutPaperMaterial(
      {
        lit: TITLE_COLORS.glyphFront,
        shadow: '#b8c3b4',
        highlight: TITLE_COLORS.glyphHighlight,
        importance: 0.90, // Bold expressive outline matching UI/hero title weight
        objectId: nextObjectId(),
        semanticClass: 'prop',
        objTerminatorWarp: 0.03,
        bandLow: 0.25,
        bandHigh: 0.85,
      },
      shared,
    );

    const geo = new THREE.ExtrudeGeometry(main, {
      depth: extrudeDepth,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 10,
    });
    // Orient front face toward +Y (camera above planet) with extrusion dropping downward into -Y
    geo.translate(0, 0, -extrudeDepth * 0.5);
    geo.rotateX(-Math.PI * 0.5);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, tileMat);
    mesh.scale.set(1.14, 1.0, 1.18);
    tileGroup.add(mesh);

    if (accent) {
      const aMat = createCutPaperMaterial(
        {
          lit: accent.color,
          shadow: accent.shade,
          importance: 0.72,
          objectId: nextObjectId(),
          semanticClass: 'flower',
          receiveShadow: false,
          objTerminatorWarp: 0.04,
        },
        shared,
      );
      let aMesh: THREE.Mesh;
      if (def.glyph === 'FLOWER') {
        // Solid capped disc sits cleanly above the main tile bevel (prevents ExtrudeGeometry empty caps!)
        const cGeo = new THREE.CylinderGeometry(0.19, 0.20, 0.075, 16);
        aMesh = new THREE.Mesh(cGeo, aMat);
        aMesh.position.y = extrudeDepth * 0.5 + 0.045;
      } else {
        // Solid angled leaf midrib bar
        const lGeo = new THREE.BoxGeometry(0.075, 0.06, 0.58);
        aMesh = new THREE.Mesh(lGeo, aMat);
        aMesh.position.set(-0.02, extrudeDepth * 0.5 + 0.045, 0.0);
        aMesh.rotation.y = Math.PI * 0.24;
      }
      aMesh.scale.set(1.14, 1.0, 1.18);
      tileGroup.add(aMesh);
    }

    const tx = (def.col - 1) * cellW;
    const tz = (def.row - 1) * cellH;
    const ty = 4.65 + (idx % 2 === 0 ? 0.08 : -0.04);
    tileGroup.position.set(tx, ty, tz);
    tileGroup.rotation.set(0.06, def.tiltZ, (def.col - 1) * -0.025);

    restPos.push(tileGroup.position.clone());
    restRot.push(tileGroup.rotation.clone());
    tiles.push(tileGroup);
    group.add(tileGroup);
  });

  const setSettled = () => {
    for (let i = 0; i < tiles.length; i++) {
      tiles[i].visible = true;
      tiles[i].scale.setScalar(1);
      tiles[i].position.copy(restPos[i]);
      tiles[i].rotation.copy(restRot[i]);
    }
  };

  return {
    group,
    tiles,
    updateEntry(relSec, idleTimeSec, timing, reducedMotion = false) {
      for (let i = 0; i < tiles.length; i++) {
        const start = timing.tilesStartSec + i * timing.tilesStaggerSec;
        const u = (relSec - start) / Math.max(0.01, timing.tilesPopDurationSec);
        if (u <= 0) {
          tiles[i].visible = false;
          tiles[i].scale.setScalar(0.001);
          continue;
        }
        tiles[i].visible = true;
        const sc = reducedMotion ? Math.min(1, u) : tilePopScale(Math.min(1, u));
        tiles[i].scale.setScalar(Math.max(0.001, sc));

        // Gentle idle bob/sway once settled (disabled for reduced motion)
        const swayAmp = reducedMotion ? 0 : Math.min(1, Math.max(0, u - 0.8));
        const phase = i * 0.85;
        tiles[i].position.set(
          restPos[i].x,
          restPos[i].y + Math.sin(idleTimeSec * 1.45 + phase) * 0.055 * swayAmp + (1 - Math.min(1, u)) * -0.45,
          restPos[i].z,
        );
        tiles[i].rotation.set(
          restRot[i].x + Math.cos(idleTimeSec * 1.15 + phase) * 0.02 * swayAmp,
          restRot[i].y + Math.sin(idleTimeSec * 0.95 + phase) * 0.022 * swayAmp,
          restRot[i].z,
        );
      }
    },
    updateDive(diveSec: number) {
      for (let i = 0; i < tiles.length; i++) {
        const delay = i * 0.042;
        const t = Math.max(0, diveSec - delay);
        if (t <= 0) continue;
        // Staggered outward/upward tumble away with gravity
        const dirX = (GRID_LAYOUT[i].col - 1) * 1.9 + (i % 2 === 0 ? -0.5 : 0.5);
        const dirZ = (GRID_LAYOUT[i].row - 1) * 1.5 - 0.8;
        tiles[i].position.set(
          restPos[i].x + dirX * t * 1.6,
          restPos[i].y + t * 2.2 - 10.5 * t * t,
          restPos[i].z + dirZ * t * 1.5,
        );
        tiles[i].rotation.set(
          restRot[i].x + t * (1.8 + (i % 3) * 0.5),
          restRot[i].y + t * (i % 2 === 0 ? 1.4 : -1.5),
          restRot[i].z + t * (i % 2 === 0 ? -1.6 : 1.2),
        );
        const fade = Math.max(0.001, 1 - t / 0.85);
        tiles[i].scale.setScalar(fade);
        if (fade <= 0.01) tiles[i].visible = false;
      }
    },
    setSettled,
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
