import * as THREE from 'three';
import {
  buildLeafPoints,
  createRng,
  drawHandStroke,
  traceClosedPolygon,
  type Pt,
} from './HandInkCanvas';

export const GROUND_ATLAS_COLS = 4;
export const GROUND_ATLAS_ROWS = 2;
export const GROUND_TILE_PX = 512;
export const GROUND_ATLAS_W = GROUND_ATLAS_COLS * GROUND_TILE_PX; // 2048
export const GROUND_ATLAS_H = GROUND_ATLAS_ROWS * GROUND_TILE_PX; // 1024
export const GROUND_TILE_COUNT = 8;

// Tile indices:
//   0, 1: Grass blade fans (5–9 blades w/ outline + lighter inner stroke)
//   2, 3: Curly "m/w" grass strokes
//   4, 5: Small sprouts with 2–4 real leaves
//   6:    Tall leafy herb stem (4–6 alternating leaves)
//   7:    Cream pebbles & fallen leaf scraps

let cachedGroundAtlas: THREE.CanvasTexture | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable for GroundDetailAtlas');
  return [c, ctx];
}

function buildBladePolygon(
  bx: number,
  by: number,
  len: number,
  baseW: number,
  lean: number,
  bend: number,
): { poly: Pt[]; centerLine: Pt[]; tip: Pt } {
  const segs = 10;
  const left: Pt[] = [];
  const right: Pt[] = [];
  const centerLine: Pt[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const cx = bx + lean * len * t + bend * len * t * t;
    const cy = by - len * Math.sin(t * Math.PI * 0.52);
    centerLine.push([cx, cy]);
    const w = baseW * Math.pow(Math.max(0, 1 - t), 0.72);
    left.push([cx - w * 0.5, cy]);
    right.push([cx + w * 0.5, cy]);
  }
  const tip = centerLine[centerLine.length - 1];
  const poly: Pt[] = [...left, ...right.reverse()];
  return { poly, centerLine, tip };
}

function drawGrassBladeFan(
  ctxR: CanvasRenderingContext2D,
  ctxG: CanvasRenderingContext2D,
  ctxA: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  seed: number,
  bladeCount: number,
): void {
  const rng = createRng(seed);
  const S = GROUND_TILE_PX;
  const baseY = oy + S - 36;
  const centerX = ox + S * 0.5;

  const blades: Array<{ bx: number; len: number; baseW: number; lean: number; bend: number }> = [];
  for (let i = 0; i < bladeCount; i++) {
    const u = bladeCount > 1 ? i / (bladeCount - 1) : 0.5;
    const spread = (u - 0.5) * 2.0; // -1..1
    const bx = centerX + spread * (64 + rng() * 24) + (rng() - 0.5) * 18;
    const centerBias = 1.0 - Math.abs(spread) * 0.38;
    const len = S * (0.28 + 0.30 * centerBias) * (0.78 + rng() * 0.36); // Softer shorter curving blades!
    const baseW = 20 + rng() * 14;
    const lean = spread * (0.48 + rng() * 0.32) + (rng() - 0.5) * 0.16;
    const bend = spread * (0.26 + rng() * 0.30);
    blades.push({ bx, len, baseW, lean, bend });
  }
  blades.sort((a, b) => b.len - a.len);

  for (const bl of blades) {
    const { poly, centerLine } = buildBladePolygon(bl.bx, baseY, bl.len, bl.baseW, bl.lean, bl.bend);

    // Alpha cutout
    ctxA.fillStyle = '#fff';
    traceClosedPolygon(ctxA, poly);
    ctxA.fill();

    // Base shade band (R=56), main mid grass fill (R=132)
    ctxR.fillStyle = 'rgb(132,132,132)';
    traceClosedPolygon(ctxR, poly);
    ctxR.fill();

    ctxR.fillStyle = 'rgb(56,56,56)';
    ctxR.save();
    traceClosedPolygon(ctxR, poly);
    ctxR.clip();
    ctxR.fillRect(ox, baseY - bl.len * 0.20, S, bl.len * 0.30);
    ctxR.restore();

    // Lighter minty inner highlight stroke (R=220) — painterly curved brush feel
    const innerPts = centerLine.slice(1, -1).map(([x, y]) => [x - 1.5, y] as Pt);
    if (innerPts.length >= 2) {
      drawHandStroke(ctxR, innerPts, {
        width: bl.baseW * 0.38,
        rng,
        color: 'rgb(220,220,220)',
        wobble: 0.7,
        overshoot: 0.0,
        taperStart: 0.22,
        taperEnd: 0.12,
      });
    }

    // Soft one-sided / upper-tip tapered nib stroke (fewer hard closed spiky outlines!)
    const midIdx = Math.floor(poly.length * 0.5);
    const leftEdge = poly.slice(2, midIdx + 1);
    const upperRight = poly.slice(midIdx, Math.max(midIdx + 2, poly.length - 4)).reverse();
    drawHandStroke(ctxG, leftEdge, {
      width: 3.8 + rng() * 0.6,
      rng,
      color: '#fff',
      wobble: 0.9,
      overshoot: 0.03,
      taperStart: 0.12,
      taperEnd: 0.18,
      pressureVar: 0.28,
    });
    if (rng() < 0.45) {
      drawHandStroke(ctxG, upperRight, {
        width: 3.5 + rng() * 0.6,
        rng,
        color: '#fff',
        wobble: 0.9,
        overshoot: 0.02,
        taperStart: 0.12,
        taperEnd: 0.14,
        pressureVar: 0.28,
      });
    }
  }
}

function drawCurlyMWStrokes(
  ctxR: CanvasRenderingContext2D,
  ctxG: CanvasRenderingContext2D,
  ctxA: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  seed: number,
  variant: 0 | 1,
): void {
  const rng = createRng(seed);
  const S = GROUND_TILE_PX;
  const baseY = oy + S - 58;

  const groups = variant === 0 ? 3 : 2;
  for (let g = 0; g < groups; g++) {
    const gx = ox + (variant === 0 ? 96 + g * 150 : 120 + g * 210) + (rng() - 0.5) * 26;
    const gy = baseY - (g % 2) * 18 - rng() * 22;
    const peaks = variant === 0 ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2);
    const spanW = 115 + rng() * 55;
    const h = 74 + rng() * 88;
    const isW = rng() > 0.48;

    const pts: Pt[] = [];
    const steps = peaks * 6;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const x = gx + (u - 0.5) * spanW + (rng() - 0.5) * 8;
      const wave = Math.sin(u * Math.PI * peaks * 2 + (isW ? Math.PI : 0));
      const loopH = h * (0.62 + 0.55 * rng() * Math.sin(u * Math.PI));
      const y = gy - (isW ? 1.0 - (wave * 0.5 + 0.5) : wave * 0.5 + 0.5) * loopH;
      pts.push([x, y]);
    }

    // Soft narrow backing ribbon so curly strokes hug real grass green (never black box!)
    drawHandStroke(ctxA, pts, {
      width: 24,
      rng,
      color: '#fff',
      wobble: 1.2,
      overshoot: 0.04,
      taperStart: 0.45,
      taperEnd: 0.45,
    });
    // Also fill subtle interior tuft dab at base of loops
    ctxA.fillStyle = '#fff';
    ctxR.fillStyle = rng() > 0.45 ? 'rgb(212,212,212)' : 'rgb(122,122,122)';
    for (let i = 0; i < peaks; i++) {
      const px = gx + ((i + 0.5) / peaks - 0.5) * spanW * 0.85;
      const py = gy - h * 0.25;
      ctxA.beginPath();
      ctxA.ellipse(px, py, 24 + rng() * 14, h * 0.34, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctxA.fill();
      ctxR.beginPath();
      ctxR.ellipse(px, py, 22 + rng() * 12, h * 0.32, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
      ctxR.fill();
    }

    // Soft breezy short curved grass strokes (clusters of 3-7, dark green #2c5f3a in shader!)
    drawHandStroke(ctxG, pts, {
      width: 3.9 + rng() * 0.8,
      rng,
      color: '#fff',
      wobble: 1.3,
      overshoot: 0.04,
      taperStart: 0.14,
      taperEnd: 0.14,
      pressureVar: 0.26,
    });

    // Little companion flick strokes (cluster feel)
    const flickCount = 1 + Math.floor(rng() * 2);
    for (let f = 0; f < flickCount; f++) {
      const fx = gx + (rng() - 0.5) * spanW * 0.78;
      const flick: Pt[] = [
        [fx, gy + 4],
        [fx + (rng() - 0.5) * 26, gy - 38 - rng() * 32],
        [fx + (rng() - 0.5) * 44, gy - 62 - rng() * 34],
      ];
      drawHandStroke(ctxA, flick, { width: 18, rng, color: '#fff', wobble: 0.7 });
      drawHandStroke(ctxG, flick, { width: 3.8, rng, color: '#fff', wobble: 1.0, taperStart: 0.14, taperEnd: 0.12, pressureVar: 0.24 });
    }
  }
}

function drawSproutWithLeaves(
  ctxR: CanvasRenderingContext2D,
  ctxG: CanvasRenderingContext2D,
  ctxA: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  seed: number,
  leafCount: number,
  tallHerb = false,
): void {
  const rng = createRng(seed);
  const S = GROUND_TILE_PX;
  const baseX = ox + S * (0.48 + (rng() - 0.5) * 0.08);
  const baseY = oy + S - 36;
  const stemH = tallHerb ? S * 0.76 : S * (0.42 + rng() * 0.14);
  const leanX = (rng() - 0.5) * 68;

  const stemPts: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const x = baseX + leanX * t + Math.sin(t * Math.PI * 1.4 + seed) * 14;
    const y = baseY - stemH * t;
    stemPts.push([x, y]);
  }

  // Stem alpha, fill & delicate tapered ink
  drawHandStroke(ctxA, stemPts, { width: 24, rng, color: '#fff', wobble: 0.8 });
  drawHandStroke(ctxR, stemPts, { width: 14, rng, color: 'rgb(58,58,58)', wobble: 0.8 });
  drawHandStroke(ctxG, stemPts, {
    width: 3.9,
    rng,
    color: '#fff',
    wobble: 0.9,
    overshoot: 0.04,
    taperStart: 0.16,
    taperEnd: 0.16,
    pressureVar: 0.24,
  });

  // Real asymmetric pointed oval leaves branching left & right
  for (let l = 0; l < leafCount; l++) {
    const u = tallHerb
      ? 0.22 + (l / Math.max(1, leafCount - 1)) * 0.72
      : l === leafCount - 1
        ? 0.94
        : 0.42 + (l / Math.max(1, leafCount - 1)) * 0.44;
    const si = Math.min(stemPts.length - 1, Math.round(u * (stemPts.length - 1)));
    const [sx, sy] = stemPts[si];
    const side = l % 2 === 0 ? -1 : 1;
    const isTop = l === leafCount - 1 && (leafCount % 2 === 1 || tallHerb);
    const angle = isTop
      ? -Math.PI * 0.5 + (rng() - 0.5) * 0.35
      : side > 0
        ? -0.25 - rng() * 0.65
        : Math.PI + 0.25 + rng() * 0.65;
    const sizeScale = tallHerb ? 1.12 - u * 0.34 : 0.92 + rng() * 0.28;
    const rx = (54 + rng() * 20) * sizeScale;
    const ry = (28 + rng() * 14) * sizeScale;
    const cx = sx + Math.cos(angle) * rx * 0.88;
    const cy = sy + Math.sin(angle) * rx * 0.88;
    const leafPts = buildLeafPoints(cx, cy, rx, ry, angle, rng, 16, 0.1);

    // Alpha
    ctxA.fillStyle = '#fff';
    traceClosedPolygon(ctxA, leafPts);
    ctxA.fill();

    // Base shade + sunlit lighter fill stripe
    ctxR.fillStyle = rng() > 0.35 ? 'rgb(138,138,138)' : 'rgb(208,208,208)';
    traceClosedPolygon(ctxR, leafPts);
    ctxR.fill();

    // Subtle sunlit upper highlight edge inside each leaf
    ctxR.fillStyle = 'rgb(220,220,220)';
    ctxR.beginPath();
    ctxR.ellipse(
      cx + Math.cos(angle - 0.25) * rx * 0.12,
      cy - ry * 0.22,
      rx * 0.52,
      ry * 0.32,
      angle,
      0,
      Math.PI * 2,
    );
    ctxR.fill();

    // Slender 2-tone leaf outline + crisp central vein
    drawHandStroke(ctxG, leafPts, {
      width: 3.8 + rng() * 0.6,
      rng,
      color: '#fff',
      closed: false,
      wobble: 0.8,
      overshoot: 0.05,
      taperStart: 0.18,
      taperEnd: 0.18,
      pressureVar: 0.24,
    });
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    drawHandStroke(
      ctxG,
      [
        [sx, sy],
        [cx + ca * rx * 0.24, cy + sa * rx * 0.24],
      ],
      { width: 3.2, rng, color: '#fff', wobble: 0.5, overshoot: 0.03 },
    );
  }
}

function drawPebblesAndScraps(
  ctxR: CanvasRenderingContext2D,
  ctxG: CanvasRenderingContext2D,
  ctxA: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  seed: number,
): void {
  const rng = createRng(seed);
  const S = GROUND_TILE_PX;
  const cx = ox + S * 0.5;
  const cy = oy + S * 0.5;

  const items: Array<[number, number, number, number, number]> = [
    [-110, -45, 58, 36, 0.25],
    [72, 22, 46, 28, -0.42],
    [-18, 92, 34, 21, 0.15],
    [130, -82, 26, 17, 0.65],
    [-135, 95, 22, 14, -0.2],
  ];

  for (const [dx, dy, rx, ry, rot] of items) {
    const px = cx + dx + (rng() - 0.5) * 14;
    const py = cy + dy + (rng() - 0.5) * 14;
    const pts = buildLeafPoints(px, py, rx, ry, rot + (rng() - 0.5) * 0.3, rng, 12, 0.05);

    ctxA.fillStyle = '#fff';
    traceClosedPolygon(ctxA, pts);
    ctxA.fill();

    // R=250 flags cream pebble / fallen leaf scrap role
    ctxR.fillStyle = 'rgb(250,250,250)';
    traceClosedPolygon(ctxR, pts);
    ctxR.fill();

    drawHandStroke(ctxG, pts, {
      width: 3.6,
      rng,
      color: '#fff',
      closed: true,
      wobble: 0.7,
      taperStart: 0.24,
      taperEnd: 0.24,
      pressureVar: 0.22,
    });
  }
}

export function getGroundDetailAtlas(): THREE.CanvasTexture {
  if (cachedGroundAtlas) return cachedGroundAtlas;

  const [, ctxR] = makeCanvas(GROUND_ATLAS_W, GROUND_ATLAS_H);
  const [, ctxG] = makeCanvas(GROUND_ATLAS_W, GROUND_ATLAS_H);
  const [, ctxB] = makeCanvas(GROUND_ATLAS_W, GROUND_ATLAS_H);
  const [, ctxA] = makeCanvas(GROUND_ATLAS_W, GROUND_ATLAS_H);
  const [cOut, ctxOut] = makeCanvas(GROUND_ATLAS_W, GROUND_ATLAS_H);

  // Neutral pre-fills so mipmaps never bleed black fringes
  ctxR.fillStyle = 'rgb(122,122,122)';
  ctxR.fillRect(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H);
  ctxG.fillStyle = '#000';
  ctxG.fillRect(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H);
  ctxA.fillStyle = '#000';
  ctxA.fillRect(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H);

  // Subtle low-contrast B mottle across entire atlas
  const rngB = createRng(9001);
  for (let i = 0; i < 60; i++) {
    const sx = rngB() * GROUND_ATLAS_W;
    const sy = rngB() * GROUND_ATLAS_H;
    const sr = 60 + rngB() * 110;
    const v = Math.round(106 + rngB() * 46);
    const gr = ctxB.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
    gr.addColorStop(0, `rgba(${v},${v},${v},0.48)`);
    gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    ctxB.fillStyle = gr;
    ctxB.beginPath();
    ctxB.arc(sx, sy, sr, 0, Math.PI * 2);
    ctxB.fill();
  }

  for (let i = 0; i < GROUND_TILE_COUNT; i++) {
    const col = i % GROUND_ATLAS_COLS;
    const row = Math.floor(i / GROUND_ATLAS_COLS);
    const ox = col * GROUND_TILE_PX;
    const oy = row * GROUND_TILE_PX;

    if (i === 0) drawGrassBladeFan(ctxR, ctxG, ctxA, ox, oy, 7101, 5);
    else if (i === 1) drawGrassBladeFan(ctxR, ctxG, ctxA, ox, oy, 7202, 7);
    else if (i === 2) drawCurlyMWStrokes(ctxR, ctxG, ctxA, ox, oy, 7303, 0);
    else if (i === 3) drawCurlyMWStrokes(ctxR, ctxG, ctxA, ox, oy, 7404, 1);
    else if (i === 4) drawSproutWithLeaves(ctxR, ctxG, ctxA, ox, oy, 7505, 2, false);
    else if (i === 5) drawSproutWithLeaves(ctxR, ctxG, ctxA, ox, oy, 7606, 4, false);
    else if (i === 6) drawSproutWithLeaves(ctxR, ctxG, ctxA, ox, oy, 7707, 6, true);
    else drawPebblesAndScraps(ctxR, ctxG, ctxA, ox, oy, 7808);
  }

  const dR = ctxR.getImageData(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H).data;
  const dG = ctxG.getImageData(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H).data;
  const dB = ctxB.getImageData(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H).data;
  const dA = ctxA.getImageData(0, 0, GROUND_ATLAS_W, GROUND_ATLAS_H).data;
  const outImg = ctxOut.createImageData(GROUND_ATLAS_W, GROUND_ATLAS_H);
  const o = outImg.data;
  const len = GROUND_ATLAS_W * GROUND_ATLAS_H * 4;
  for (let i = 0; i < len; i += 4) {
    o[i] = dR[i];
    o[i + 1] = dG[i];
    o[i + 2] = dB[i];
    o[i + 3] = dA[i];
  }
  ctxOut.putImageData(outImg, 0, 0);

  const tex = new THREE.CanvasTexture(cOut);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;

  cachedGroundAtlas = tex;
  return tex;
}
