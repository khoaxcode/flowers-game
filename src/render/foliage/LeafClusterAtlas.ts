import * as THREE from 'three';
import {
  buildScallopedLobePoints,
  createRng,
  drawCCurveMark,
  drawFigureEightLeafMark,
  drawHandStroke,
  drawLeafOutline,
  drawLeafPairMark,
  traceClosedPolygon,
  type Pt,
} from './HandInkCanvas';

export const LEAF_ATLAS_COLS = 3;
export const LEAF_ATLAS_ROWS = 3;
export const LEAF_TILE_PX = 512;
export const LEAF_ATLAS_W = LEAF_ATLAS_COLS * LEAF_TILE_PX; // 1536
export const LEAF_ATLAS_H = LEAF_ATLAS_ROWS * LEAF_TILE_PX; // 1536
export const LEAF_TILE_COUNT = 9; // 0..6 broadleaf cauliflower, 7..8 serrated conifer

let cachedLeafAtlas: THREE.CanvasTexture | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable for LeafClusterAtlas');
  return [c, ctx];
}

/**
 * Generates a tile-sized 512x512 hand-drawn leaf cluster and packs:
 *   R = flat 3-tone interlocking patch value (shadow ~52, mid ~128, sunlit ~218)
 *   G = crisp hand-inked micro leaf marks, hole rims, and partial scalloped perimeter arcs
 *   B = subtle painterly cluster mottle (104..156)
 *   A = alpha-test cauliflower scalloped silhouette with 1..4 see-through cutout holes
 *
 * RGB is drawn onto an opaque neutral canvas before alpha compositing so mipmaps
 * NEVER bleed black halos around alpha cutouts.
 */
function paintLeafTile(
  outR: CanvasRenderingContext2D,
  outG: CanvasRenderingContext2D,
  outB: CanvasRenderingContext2D,
  outA: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  variantIndex: number,
): void {
  const isConifer = variantIndex >= 7;
  const seed = 4100 + variantIndex * 317;
  const rng = createRng(seed);
  const S = LEAF_TILE_PX;
  const cx = ox + S * 0.5;
  const cy = oy + S * 0.5;
  const maxR = S * 0.5 - 30; // generous 24-30px safety border prevents mip bleed

  // Build composite scalloped silhouette from 12..18 overlapping notched sub-lobes
  const subCount = isConifer ? 14 : 13 + Math.floor(rng() * 6);
  const subLobes: Array<{
    x: number;
    y: number;
    rx: number;
    ry: number;
    pts: Pt[];
    tone: number; // -1 shadow, 0 mid, 1 lit
  }> = [];

  for (let i = 0; i < subCount; i++) {
    const u = i / subCount;
    const isOuter = i < Math.floor(subCount * 0.72);
    const a = u * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const dist = isOuter ? maxR * (0.28 + rng() * 0.28) : maxR * (rng() * 0.22);
    const sx = cx + Math.cos(a) * dist * (isConifer ? 0.84 : 1.0);
    const sy = cy + Math.sin(a) * dist * (isConifer ? 1.05 : 0.90);
    const baseRad = isOuter ? maxR * (0.28 + rng() * 0.16) : maxR * (0.34 + rng() * 0.14);
    const rx = baseRad * (0.86 + rng() * 0.30);
    const ry = baseRad * (isConifer ? 0.82 + rng() * 0.32 : 0.78 + rng() * 0.26);
    const lobes = (isConifer ? 7 : 6) + Math.floor(rng() * 5);
    const pts = buildScallopedLobePoints(
      sx,
      sy,
      Math.min(rx, Math.max(40, maxR - Math.hypot(sx - cx, sy - cy) + 18)),
      Math.min(ry, Math.max(40, maxR - Math.hypot(sx - cx, sy - cy) + 18)),
      lobes,
      seed + i * 29,
      isConifer ? 0.24 : 0.19,
      isConifer,
    );
    // Assign interlocking 3-tone patch value biased slightly toward top-left lit side
    const bias = -(sx - cx) / maxR * 0.35 - (sy - cy) / maxR * 0.55 + (rng() - 0.5) * 0.7;
    const tone = bias > 0.25 ? 1 : bias < -0.25 ? -1 : 0;
    subLobes.push({ x: sx, y: sy, rx, ry, pts, tone });
  }

  // Clamp every point safely inside tile margin
  const pad = 24;
  for (const sl of subLobes) {
    for (const p of sl.pts) {
      p[0] = Math.max(ox + pad, Math.min(ox + S - pad, p[0]));
      p[1] = Math.max(oy + pad, Math.min(oy + S - pad, p[1]));
    }
  }

  // 1) Alpha silhouette mask + 1..4 small organic see-through cutout holes
  outA.fillStyle = '#000';
  outA.fillRect(ox, oy, S, S);
  outA.fillStyle = '#fff';
  for (const sl of subLobes) {
    traceClosedPolygon(outA, sl.pts);
    outA.fill();
  }

  // Zero tiny pinhole confetti: 0 holes on 72% of tiles, 1 clean medium hole (24-34px) on 28%
  const holeCount = rng() < 0.28 ? 1 : 0;
  const holes: Pt[][] = [];
  outA.fillStyle = '#000';
  for (let h = 0; h < holeCount; h++) {
    const ha = rng() * Math.PI * 2;
    const hd = maxR * (0.20 + rng() * 0.28);
    const hx = cx + Math.cos(ha) * hd;
    const hy = cy + Math.sin(ha) * hd;
    const hr = 24 + rng() * 10;
    const hPts = buildScallopedLobePoints(
      hx,
      hy,
      hr * (0.85 + rng() * 0.35),
      hr * (0.68 + rng() * 0.35),
      5,
      seed + 900 + h * 41,
      0.16,
      false,
    );
    holes.push(hPts);
    traceClosedPolygon(outA, hPts);
    outA.fill();
  }

  // 2) R channel: RICH 4-level interlocking scalloped leaf islands (28 / 96 / 168 / 240)
  // 18-22 overlapping islands ensure rich light/mid/dark/mint tonal patches!
  outR.fillStyle = 'rgb(96,96,96)';
  outR.fillRect(ox, oy, S, S);
  // Deep shadow leaf pockets (28)
  outR.fillStyle = 'rgb(28,28,28)';
  for (const sl of subLobes) {
    if (sl.tone === -1) {
      traceClosedPolygon(outR, sl.pts);
      outR.fill();
    }
  }
  for (let i = 0; i < 6; i++) {
    const pa = Math.PI * 0.05 + rng() * Math.PI * 1.15;
    const pd = maxR * (0.10 + rng() * 0.44);
    const pPts = buildScallopedLobePoints(
      cx + Math.cos(pa) * pd,
      cy + Math.sin(pa) * pd,
      30 + rng() * 26,
      26 + rng() * 22,
      6,
      seed + 1300 + i * 19,
      0.24,
      isConifer,
    );
    traceClosedPolygon(outR, pPts);
    outR.fill();
  }
  // Shadow-mid scallops (96)
  outR.fillStyle = 'rgb(96,96,96)';
  for (const sl of subLobes) {
    if (sl.tone === 0) {
      traceClosedPolygon(outR, sl.pts);
      outR.fill();
    }
  }
  // Lit-mid interlocking scalloped leaf patches (168)
  outR.fillStyle = 'rgb(168,168,168)';
  for (const sl of subLobes) {
    if (sl.tone === 1) {
      traceClosedPolygon(outR, sl.pts);
      outR.fill();
    }
  }
  for (let i = 0; i < 7; i++) {
    const pa = -Math.PI * 0.98 + rng() * Math.PI * 1.45;
    const pd = maxR * (0.08 + rng() * 0.46);
    const pPts = buildScallopedLobePoints(
      cx + Math.cos(pa) * pd,
      cy + Math.sin(pa) * pd,
      28 + rng() * 24,
      24 + rng() * 20,
      5,
      seed + 1500 + i * 17,
      0.22,
      isConifer,
    );
    traceClosedPolygon(outR, pPts);
    outR.fill();
  }
  // Sunlit mint highlight scalloped tips (240)
  outR.fillStyle = 'rgb(240,240,240)';
  for (let i = 0; i < 7; i++) {
    const pa = -Math.PI * 0.96 + rng() * Math.PI * 1.15;
    const pd = maxR * (0.12 + rng() * 0.48);
    const pPts = buildScallopedLobePoints(
      cx + Math.cos(pa) * pd,
      cy + Math.sin(pa) * pd,
      24 + rng() * 22,
      20 + rng() * 18,
      5,
      seed + 1700 + i * 23,
      0.24,
      isConifer,
    );
    traceClosedPolygon(outR, pPts);
    outR.fill();
  }

  // 3) B channel: subtle painterly low-contrast mottle (104..156)
  outB.fillStyle = 'rgb(128,128,128)';
  outB.fillRect(ox, oy, S, S);
  for (let i = 0; i < 12; i++) {
    const sx = ox + 50 + rng() * (S - 100);
    const sy = oy + 50 + rng() * (S - 100);
    const sr = 55 + rng() * 90;
    const v = Math.round(102 + rng() * 54);
    const gr = outB.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
    gr.addColorStop(0, `rgba(${v},${v},${v},0.55)`);
    gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    outB.fillStyle = gr;
    outB.beginPath();
    outB.arc(sx, sy, sr, 0, Math.PI * 2);
    outB.fill();
  }

  // 4) G channel: ANTI-CONFETTI — crisp thin hole rim + ONLY 2-3 bold, larger leaf marks
  // in 2-3 distinct sizes (Large 42-62px, Medium 26-38px, optional Small 18-24px)!
  outG.fillStyle = '#000';
  outG.fillRect(ox, oy, S, S);

  // Thin crisp dark nib rim around the single medium cutout hole (2.3px steady!)
  for (const hPts of holes) {
    drawHandStroke(outG, hPts, {
      width: 2.3 + rng() * 0.3,
      rng,
      color: '#fff',
      closed: true,
      wobble: 0.45,
      taperStart: 0.38,
      taperEnd: 0.38,
    });
  }

  const placedMarks: Array<[number, number, number]> = [];
  const pickSpot = (size: number): [number, number] | null => {
    for (let t = 0; t < 24; t++) {
      const ma = rng() * Math.PI * 2;
      const md = maxR * (0.10 + Math.sqrt(rng()) * 0.56);
      const mx = cx + Math.cos(ma) * md;
      const my = cy + Math.sin(ma) * md;
      if (placedMarks.every(([px, py, ps]) => Math.hypot(mx - px, my - py) > Math.max(size, ps) * 1.65)) {
        placedMarks.push([mx, my, size]);
        return [mx, my];
      }
    }
    return null;
  };

  // 2-3 steady, crisp MID-SIZE & LARGE leaf marks (1.9-2.25px stroke, ZERO tiny dots!)
  // Large iconic mark (38..50px): paired "oo" OR 3-leaf cluster
  const largeSize = 38 + rng() * 12;
  const spotL = pickSpot(largeSize);
  if (spotL) {
    const sw = 1.95 + rng() * 0.30;
    const ang = rng() * Math.PI * 2;
    drawLeafPairMark(outG, spotL[0], spotL[1], largeSize * 0.72, ang, rng, sw, rng() < 0.35 ? 3 : 2, '#fff');
  }

  // 1-2 medium crisp leaf marks (28..36px): oval, "C"-curve, or "8" double-loop
  const medCount = rng() < 0.38 ? 2 : 1;
  for (let m = 0; m < medCount; m++) {
    const medSize = 28 + rng() * 8;
    const spotM = pickSpot(medSize);
    if (!spotM) continue;
    const sw = 1.9 + rng() * 0.30;
    const ang = rng() * Math.PI * 2;
    const roll = rng();
    if (roll < 0.36) {
      drawLeafOutline(outG, spotM[0], spotM[1], medSize * 0.68, medSize * 0.42, ang, rng, sw, '#fff', false);
    } else if (roll < 0.68) {
      drawCCurveMark(outG, spotM[0], spotM[1], medSize * 0.76, ang, rng, sw, '#fff');
    } else {
      drawFigureEightLeafMark(outG, spotM[0], spotM[1], medSize * 0.80, ang, rng, sw, '#fff');
    }
  }
}

export function getLeafClusterAtlas(): THREE.CanvasTexture {
  if (cachedLeafAtlas) return cachedLeafAtlas;

  const [, ctxR] = makeCanvas(LEAF_ATLAS_W, LEAF_ATLAS_H);
  const [, ctxG] = makeCanvas(LEAF_ATLAS_W, LEAF_ATLAS_H);
  const [, ctxB] = makeCanvas(LEAF_ATLAS_W, LEAF_ATLAS_H);
  const [, ctxA] = makeCanvas(LEAF_ATLAS_W, LEAF_ATLAS_H);
  const [cOut, ctxOut] = makeCanvas(LEAF_ATLAS_W, LEAF_ATLAS_H);

  // Neutral pre-fill so tile gutters never bleed black
  ctxR.fillStyle = 'rgb(128,128,128)';
  ctxR.fillRect(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H);
  ctxG.fillStyle = '#000';
  ctxG.fillRect(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H);
  ctxB.fillStyle = 'rgb(128,128,128)';
  ctxB.fillRect(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H);
  ctxA.fillStyle = '#000';
  ctxA.fillRect(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H);

  for (let i = 0; i < LEAF_TILE_COUNT; i++) {
    const col = i % LEAF_ATLAS_COLS;
    const row = Math.floor(i / LEAF_ATLAS_COLS);
    paintLeafTile(ctxR, ctxG, ctxB, ctxA, col * LEAF_TILE_PX, row * LEAF_TILE_PX, i);
  }

  const dR = ctxR.getImageData(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H).data;
  const dG = ctxG.getImageData(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H).data;
  const dB = ctxB.getImageData(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H).data;
  const dA = ctxA.getImageData(0, 0, LEAF_ATLAS_W, LEAF_ATLAS_H).data;
  const outImg = ctxOut.createImageData(LEAF_ATLAS_W, LEAF_ATLAS_H);
  const o = outImg.data;
  const len = LEAF_ATLAS_W * LEAF_ATLAS_H * 4;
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

  cachedLeafAtlas = tex;
  return tex;
}
