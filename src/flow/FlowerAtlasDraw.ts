import {
  ALL_FLOWER_SPECIES,
  FLOWER_SPECIES_DEFS,
  type FlowerSpecies,
} from '../render/foliage/FlowerBuilder';
import { createRng } from '../render/foliage/HandInkCanvas';

export const ATLAS_COLS = 4;
export const ATLAS_ROWS = 6;
export const ATLAS_CELL = 256;
export const ATLAS_W = ATLAS_COLS * ATLAS_CELL; // 1024
export const ATLAS_H = ATLAS_ROWS * ATLAS_CELL; // 1536
export const ATLAS_FLOWER_COUNT = ALL_FLOWER_SPECIES.length; // 14
export const ATLAS_PETAL_SPECIES: readonly FlowerSpecies[] = [
  'poppy',
  'cherryBlossom',
  'sunflower',
  'cosmos',
  'bluebell',
  'marigold',
];
export const ATLAS_TOTAL_SPRITES = ATLAS_FLOWER_COUNT + ATLAS_PETAL_SPECIES.length + 2; // 22

type DrawCtx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Returns normalized UV rect `[u0, v0, u1, v1]` in bottom-up WebGL space (`flipY = true`). */
export function getAtlasCellUvRect(idx: number): [number, number, number, number] {
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  const u0 = col / ATLAS_COLS;
  const u1 = (col + 1) / ATLAS_COLS;
  // Because Three.js CanvasTexture / ImageBitmap default flipY = true maps row 0 to top (v = 1)
  const vTop = 1 - row / ATLAS_ROWS;
  const vBot = 1 - (row + 1) / ATLAS_ROWS;
  return [u0, vBot, u1, vTop];
}

function drawFlowerCell(ctx: DrawCtx, ox: number, oy: number, species: FlowerSpecies): void {
  const def = FLOWER_SPECIES_DEFS[species];
  const S = ATLAS_CELL;
  const ink = '#263831';
  const rng = createRng(species.charCodeAt(0) * 131 + species.length * 41);

  ctx.save();
  ctx.translate(ox + S * 0.5, oy + S * 0.5);
  ctx.scale(S / 128, S / 128);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const count =
    def.petalShape === 'spike'
      ? 7
      : def.petalShape === 'cluster'
        ? 9
        : Math.min(14, def.petalCount);

  if (def.petalShape === 'cluster') {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const dist = 12 + rng() * 20;
      ctx.save();
      ctx.translate(Math.cos(a) * dist, Math.sin(a) * dist);
      ctx.rotate(rng() * Math.PI);
      for (let p = 0; p < 4; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI) / 2);
        ctx.beginPath();
        ctx.ellipse(0, -10, 8.5, 11, 0, 0, Math.PI * 2);
        ctx.fillStyle = p % 2 === 0 ? def.petalColor : def.petalUnderside;
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = def.centerColor;
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (def.petalShape === 'spike') {
    ctx.strokeStyle = '#377544';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, 48);
    ctx.quadraticCurveTo(-6, 10, 2, -46);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const y = 18 - i * 9.5;
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * (5 + (i % 2) * 2), y);
        ctx.rotate(s * 0.55);
        ctx.fillStyle = i % 2 === 0 ? def.petalColor : def.petalUnderside;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(0, -6, 6.2, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
    return;
  }

  const pLen = def.petalShape === 'pointed' ? 46 : def.petalShape === 'oval' ? 44 : 40;
  const pWid =
    def.petalShape === 'ruffled'
      ? 22
      : def.petalShape === 'cupped' || def.petalShape === 'bell'
        ? 19
        : def.petalShape === 'pointed'
          ? 12
          : 15;

  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const pl = pLen * (0.9 + rng() * 0.16);
    const pw = pWid * (0.9 + rng() * 0.16);

    ctx.save();
    ctx.rotate(a);

    ctx.beginPath();
    if (def.petalShape === 'pointed') {
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(pw * 1.1, -pl * 0.48, 0, -pl);
      ctx.quadraticCurveTo(-pw * 1.1, -pl * 0.48, 0, 0);
    } else if (def.petalShape === 'ruffled') {
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(pw * 1.25, -pl * 0.38, pw * 0.65, -pl * 0.88);
      ctx.quadraticCurveTo(pw * 0.18, -pl * 1.06, -pw * 0.05, -pl * 0.90);
      ctx.quadraticCurveTo(-pw * 0.45, -pl * 1.05, -pw * 0.72, -pl * 0.82);
      ctx.quadraticCurveTo(-pw * 1.2, -pl * 0.40, 0, 0);
    } else {
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(pw * 1.1, -pl * 0.52, pw * 0.25, -pl * 0.96);
      ctx.quadraticCurveTo(0, -pl * 1.06, -pw * 0.25, -pl * 0.96);
      ctx.quadraticCurveTo(-pw * 1.1, -pl * 0.52, 0, 0);
    }
    ctx.closePath();

    ctx.fillStyle = def.petalColor;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = def.petalUnderside;
    ctx.fillRect(-pw * 1.4, -pl * 0.34, pw * 2.8, pl * 0.42);
    ctx.restore();

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0, -pl * 0.16);
    ctx.lineTo(0, -pl * 0.56);
    ctx.stroke();
    ctx.restore();
  }

  const cRad = def.petalShape === 'pointed' ? 16 : 13;
  ctx.fillStyle = def.centerColor;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, cRad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = def.centerHighlight;
  ctx.beginPath();
  ctx.arc(-cRad * 0.3, -cRad * 0.28, cRad * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cRad * 0.24, -cRad * 0.34, cRad * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawLoosePetalCell(ctx: DrawCtx, ox: number, oy: number, color: string, shade: string): void {
  const S = ATLAS_CELL;
  ctx.save();
  ctx.translate(ox + S * 0.5, oy + S * 0.5);
  ctx.scale(S / 96, S / 96);
  ctx.rotate(0.28);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 32);
  ctx.quadraticCurveTo(26, 2, 10, -34);
  ctx.quadraticCurveTo(-2, -38, -10, -28);
  ctx.quadraticCurveTo(-24, 0, 0, 32);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(-30, 6, 60, 34);
  ctx.restore();
  ctx.strokeStyle = '#263831';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Tiny curved central vein
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.quadraticCurveTo(-3, -4, 2, -22);
  ctx.stroke();
  ctx.restore();
}

function drawLeafCell(ctx: DrawCtx, ox: number, oy: number, tilt: number): void {
  const S = ATLAS_CELL;
  ctx.save();
  ctx.translate(ox + S * 0.5, oy + S * 0.5);
  ctx.scale(S / 96, S / 96);
  ctx.rotate(tilt);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 38);
  ctx.quadraticCurveTo(24, 0, 0, -38);
  ctx.quadraticCurveTo(-24, 0, 0, 38);
  ctx.closePath();
  ctx.fillStyle = '#377544';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#53a567';
  ctx.fillRect(0, -44, 30, 88);
  ctx.restore();
  ctx.strokeStyle = '#263831';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, 30);
  ctx.lineTo(0, -30);
  ctx.stroke();
  ctx.restore();
}

/** Draws a single sprite cell (0..21) into the shared atlas canvas (chunk-friendly!). */
export function drawAtlasCellByIndex(ctx: DrawCtx, idx: number): void {
  const col = idx % ATLAS_COLS;
  const row = Math.floor(idx / ATLAS_COLS);
  const ox = col * ATLAS_CELL;
  const oy = row * ATLAS_CELL;

  if (idx < ATLAS_FLOWER_COUNT) {
    drawFlowerCell(ctx, ox, oy, ALL_FLOWER_SPECIES[idx]);
  } else if (idx < ATLAS_FLOWER_COUNT + ATLAS_PETAL_SPECIES.length) {
    const sp = ATLAS_PETAL_SPECIES[idx - ATLAS_FLOWER_COUNT];
    const def = FLOWER_SPECIES_DEFS[sp];
    drawLoosePetalCell(ctx, ox, oy, def.petalColor, def.petalUnderside);
  } else {
    drawLeafCell(ctx, ox, oy, idx % 2 === 0 ? 0.35 : -0.45);
  }
}

/** Synchronously renders the entire 1024×1536 atlas onto a canvas/OffscreenCanvas context. */
export function drawFullFlowerAtlas(ctx: DrawCtx): void {
  ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
  for (let i = 0; i < ATLAS_TOTAL_SPRITES; i++) {
    drawAtlasCellByIndex(ctx, i);
  }
}
