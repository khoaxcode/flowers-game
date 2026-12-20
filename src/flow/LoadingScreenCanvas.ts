import { clamp01, easeInOutSine, easeOutBack, easeOutCubic, FLOW_TIMING, smootherstep } from './FlowStateMachine';

export interface LoadingScreenOptions {
  /** Continuous elapsed seconds inside LOADING_1 or LOADING_2. */
  localTimeSec: number;
  /** Smooth asset loading progress (0..1) — drives continuous parametric bloom(b). */
  progress: number;
  /** Optional silk dissolve compatibility parameter (0..1). */
  fadeOutProgress?: number;
  contentAlpha?: number;
  boilFrame?: number;
  reducedMotion?: boolean;
}

interface StrokeSpec {
  pts: Float32Array;
  count: number;
  closed: boolean;
  letterIdx: number;
  seed: number;
}

function sampleCubicFlat(
  out: number[],
  p0x: number, p0y: number, p1x: number, p1y: number,
  p2x: number, p2y: number, p3x: number, p3y: number,
  steps: number, skipFirst = false,
): void {
  const start = skipFirst ? 1 : 0;
  for (let i = start; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    out.push(
      u2 * u * p0x + 3 * u2 * t * p1x + 3 * u * t2 * p2x + t2 * t * p3x,
      u2 * u * p0y + 3 * u2 * t * p1y + 3 * u * t2 * p2y + t2 * t * p3y,
    );
  }
}

function makeStroke(raw: number[], letterIdx: number, seed: number, closed = false): StrokeSpec {
  return { pts: new Float32Array(raw), count: raw.length >> 1, closed, letterIdx, seed };
}

function buildLoadingLetterStrokes(): { strokes: StrokeSpec[]; totalW: number } {
  const strokes: StrokeSpec[] = [];
  let s = 17.3;
  const ns = () => (s += 19.7);

  const L: number[] = [];
  sampleCubicFlat(L, 8, -82, 4, -56, 4, -22, 3, -2, 12);
  sampleCubicFlat(L, 3, -2, 18, 2, 30, 0, 42, -3, 8, true);
  strokes.push(makeStroke(L, 0, ns()));

  const o: number[] = [];
  sampleCubicFlat(o, 74, -46, 56, -46, 51, -24, 55, -8, 9);
  sampleCubicFlat(o, 55, -8, 60, 4, 84, 3, 90, -14, 9, true);
  sampleCubicFlat(o, 90, -14, 94, -32, 86, -46, 72, -46, 8, true);
  strokes.push(makeStroke(o, 1, ns()));

  const a1: number[] = [];
  sampleCubicFlat(a1, 136, -34, 126, -50, 103, -44, 103, -18, 10);
  sampleCubicFlat(a1, 103, -18, 102, 2, 126, 4, 137, -18, 9, true);
  strokes.push(makeStroke(a1, 2, ns()));
  const a2: number[] = [];
  sampleCubicFlat(a2, 138, -42, 136, -24, 136, -4, 148, -1, 10);
  strokes.push(makeStroke(a2, 2, ns()));

  const d1: number[] = [];
  sampleCubicFlat(d1, 194, -32, 180, -50, 158, -42, 158, -16, 10);
  sampleCubicFlat(d1, 158, -16, 158, 3, 182, 4, 195, -14, 9, true);
  strokes.push(makeStroke(d1, 3, ns()));
  const d2: number[] = [];
  sampleCubicFlat(d2, 197, -86, 195, -56, 194, -22, 204, -1, 12);
  strokes.push(makeStroke(d2, 3, ns()));

  const i1: number[] = [];
  sampleCubicFlat(i1, 224, -44, 222, -26, 222, -8, 228, -1, 8);
  strokes.push(makeStroke(i1, 4, ns()));
  strokes.push(makeStroke([223, -64, 226, -67, 228, -64, 225, -61], 4, ns(), true));

  const n1: number[] = [];
  sampleCubicFlat(n1, 246, -44, 245, -24, 244, -8, 244, 0, 8);
  strokes.push(makeStroke(n1, 5, ns()));
  const n2: number[] = [];
  sampleCubicFlat(n2, 245, -24, 254, -48, 282, -48, 284, -22, 10);
  sampleCubicFlat(n2, 284, -22, 285, -10, 286, -2, 294, -1, 7, true);
  strokes.push(makeStroke(n2, 5, ns()));

  const g1: number[] = [];
  sampleCubicFlat(g1, 340, -34, 328, -50, 306, -42, 306, -16, 10);
  sampleCubicFlat(g1, 306, -16, 306, 2, 328, 3, 341, -16, 9, true);
  strokes.push(makeStroke(g1, 6, ns()));
  const g2: number[] = [];
  sampleCubicFlat(g2, 342, -43, 342, -16, 342, 16, 332, 32, 11);
  sampleCubicFlat(g2, 332, 32, 318, 44, 304, 34, 310, 20, 9, true);
  strokes.push(makeStroke(g2, 6, ns()));

  return { strokes, totalW: 356 };
}

const LETTER_DATA = buildLoadingLetterStrokes();
const STEM_PTS = new Float32Array(22);
const PETAL_JAG_LEN = new Float32Array([0.97, 1.04, 0.96, 1.03, 0.98, 1.02]);
const PETAL_JAG_WID = new Float32Array([1.02, 0.96, 1.04, 0.97, 1.01, 0.98]);
const LETTER_CX = new Float32Array([22, 72, 125, 182, 225, 268, 325]);

function subRange(val: number, a: number, b: number): number {
  return clamp01((val - a) / Math.max(0.001, b - a));
}

function drawSmoothInkPolyline(
  ctx: CanvasRenderingContext2D,
  pts: Float32Array,
  count: number,
  drawFrac: number,
  t: number,
  seed: number,
  wobbleAmp: number,
  closed: boolean,
): void {
  if (count < 2 || drawFrac <= 0.004) return;
  const maxFloat = (count - 1) * clamp01(drawFrac);
  const fullIdx = Math.floor(maxFloat);
  const frac = maxFloat - fullIdx;
  const last = fullIdx < count - 1 ? fullIdx : count - 1;

  ctx.beginPath();
  for (let i = 0; i <= last; i++) {
    const px = pts[i * 2];
    const py = pts[i * 2 + 1];
    const jx = wobbleAmp > 0 ? Math.sin(t * 2.1 + i * 1.43 + seed) * wobbleAmp : 0;
    const jy = wobbleAmp > 0 ? Math.cos(t * 1.7 + i * 1.89 + seed * 0.7) * wobbleAmp : 0;
    if (i === 0) ctx.moveTo(px + jx, py + jy);
    else ctx.lineTo(px + jx, py + jy);
  }
  if (fullIdx < count - 1 && frac > 0.005) {
    const ax = pts[fullIdx * 2];
    const ay = pts[fullIdx * 2 + 1];
    const bx = pts[(fullIdx + 1) * 2];
    const by = pts[(fullIdx + 1) * 2 + 1];
    const px = ax + (bx - ax) * frac;
    const py = ay + (by - ay) * frac;
    const jx = wobbleAmp > 0 ? Math.sin(t * 2.1 + (fullIdx + frac) * 1.43 + seed) * wobbleAmp : 0;
    const jy = wobbleAmp > 0 ? Math.cos(t * 1.7 + (fullIdx + frac) * 1.89 + seed * 0.7) * wobbleAmp : 0;
    ctx.lineTo(px + jx, py + jy);
  }
  if (closed && drawFrac >= 0.99) ctx.closePath();
  ctx.stroke();
}

function fillStemScratch(
  p0x: number, p0y: number, p1x: number, p1y: number,
  p2x: number, p2y: number, p3x: number, p3y: number,
): void {
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    STEM_PTS[i * 2] = u2 * u * p0x + 3 * u2 * t * p1x + 3 * u * t2 * p2x + t2 * t * p3x;
    STEM_PTS[i * 2 + 1] = u2 * u * p0y + 3 * u2 * t * p1y + 3 * u * t2 * p2y + t2 * t * p3y;
  }
}

function drawSingleCoralPetal(
  ctx: CanvasRenderingContext2D,
  pl: number,
  pw: number,
  strokeW: number,
  ink: string,
): void {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(pw * 1.05, -pl * 0.52, pw * 0.24, -pl * 0.96);
  ctx.quadraticCurveTo(0, -pl * 1.08, -pw * 0.24, -pl * 0.96);
  ctx.quadraticCurveTo(-pw * 1.05, -pl * 0.52, 0, 0);
  ctx.closePath();
  ctx.fillStyle = '#db5d42';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#9c3b30';
  ctx.fillRect(-pw * 1.2, -pl * 0.34, pw * 2.4, pl * 0.44);
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.4, strokeW * 0.88);
  ctx.stroke();
  ctx.lineWidth = Math.max(0.9, strokeW * 0.48);
  ctx.beginPath();
  ctx.moveTo(0, -pl * 0.14);
  ctx.lineTo(0, -pl * 0.56);
  ctx.stroke();
}

/**
 * Continuous single-function parametric bloom(b), b ∈ [0, 1] (zero stage swaps, zero pop-in!):
 *   - 0.00–0.28: ink soil line + stem grows smoothly upward
 *   - 0.16–0.44: 2 pointed 2-tone leaves unfurl from stem nodes
 *   - 0.26–0.52: bud swells smoothly at stem tip
 *   - 0.42–0.62: 3 green sepals split & peel outward
 *   - 0.48–0.92: 6 coral petals unfold one by one (stagger + overshoot + flutter)
 *   - 0.80–1.00: golden centre disc scales in last with highlight dots
 */
function drawBloomingFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  b: number,
  t: number,
  reducedMotion: boolean,
  exitGustT = -1,
): void {
  const stemGrow = easeOutCubic(subRange(b, 0.0, 0.30));
  const budSwell = easeOutCubic(subRange(b, 0.24, 0.52));
  const sepalSplit = easeInOutSine(subRange(b, 0.40, 0.64));
  const discScale = easeOutBack(subRange(b, 0.78, 1.0), 1.45);
  const soilAppear = easeOutCubic(subRange(b, 0.0, 0.14));

  const exitU = exitGustT >= 0 ? clamp01(exitGustT / 1.25) : 0;
  const exitShrink = exitGustT >= 0 ? 1 - easeInOutSine(exitU) * 0.42 : 1;
  const exitFade = exitGustT >= 0 ? 1 - smootherstep(clamp01((exitGustT - 0.10) / 1.15)) : 1;
  const gustLean = exitGustT >= 0 ? easeInOutSine(clamp01(exitGustT / 1.35)) * 0.20 : 0;
  const sway = (reducedMotion
    ? 0
    : Math.sin(t * 1.55) * 0.08 + Math.sin(t * 2.75 + 0.85) * 0.025 + Math.cos(t * 0.88 - 0.3) * 0.016) + gustLean;
  const leafLag = reducedMotion ? 0 : Math.sin(t * 1.55 - 0.62) * 0.05;
  const wobble = reducedMotion ? 0 : Math.min(0.32, 0.26 * scale);
  const ink = '#263831';
  const strokeW = Math.max(1.6, 2.55 * scale);

  // Subtle curved ink soil line
  if (soilAppear > 0.01 && exitFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = soilAppear * exitFade;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, 2.2 * scale);
    ctx.lineCap = 'round';
    const hw = 16 * scale * soilAppear;
    ctx.beginPath();
    ctx.moveTo(cx - hw, baseY + 1 * scale);
    ctx.quadraticCurveTo(cx, baseY - 2.5 * scale, cx + hw, baseY + 1 * scale);
    ctx.stroke();
    ctx.restore();
  }

  const fullStemH = 114 * scale;
  const stemH = fullStemH * stemGrow * (0.2 + 0.8 * exitShrink);
  if (stemH < 1.5) return;

  const headX = cx + Math.sin(sway) * stemH;
  const headY = baseY - Math.cos(sway) * stemH;
  const ctrlX = cx + Math.sin(sway * 0.45) * stemH * 0.38 - 9 * scale * stemGrow;
  const ctrlY = baseY - stemH * 0.52;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Continuous growing stem
  if (exitFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = exitFade;
    fillStemScratch(cx, baseY, ctrlX, ctrlY, headX - 3 * scale, headY + 22 * scale * stemGrow, headX, headY);
    ctx.strokeStyle = '#377544';
    ctx.lineWidth = Math.max(2.6, 5.1 * scale * (0.4 + 0.6 * stemGrow));
    drawSmoothInkPolyline(ctx, STEM_PTS, 11, 1, t, 21.3, wobble * 0.4, false);
    ctx.strokeStyle = ink;
    ctx.lineWidth = strokeW;
    drawSmoothInkPolyline(ctx, STEM_PTS, 11, 1, t, 21.3, wobble * 0.4, false);

    // 2 leaves unfurling smoothly from stem nodes
    for (let li = 0; li < 2; li++) {
      const startB = li === 0 ? 0.16 : 0.24;
      const unfurl = easeOutBack(subRange(b, startB, startB + 0.22), 1.15);
      if (unfurl <= 0.01) continue;
      const idx = li === 0 ? 3 : 5;
      const lx = STEM_PTS[idx * 2];
      const ly = STEM_PTS[idx * 2 + 1];
      const side = li === 0 ? -1 : 1;
      const lenMul = li === 0 ? 1.0 : 0.86;
      const leafLen = 54 * scale * lenMul * unfurl;
      const leafW = leafLen * 0.34;
      const ang = side * (0.38 + 0.52 * unfurl) + sway * 0.55 + leafLag * side;

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(leafW * 1.1, -leafLen * 0.46, 0, -leafLen);
      ctx.quadraticCurveTo(-leafW * 1.1, -leafLen * 0.46, 0, 0);
      ctx.closePath();
      ctx.fillStyle = '#377544';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#53a567';
      ctx.fillRect(0, -leafLen - 2, leafW * 1.4, leafLen + 4);
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.3, strokeW * 0.85);
      ctx.stroke();
      ctx.lineWidth = Math.max(0.9, strokeW * 0.52);
      ctx.beginPath();
      ctx.moveTo(0, -leafLen * 0.08);
      ctx.lineTo(0, -leafLen * 0.82 * clamp01(unfurl));
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // Flower head
  const fullHeadX = cx + Math.sin(sway) * fullStemH;
  const fullHeadY = baseY - Math.cos(sway) * fullStemH;
  ctx.save();
  ctx.translate(exitGustT >= 0 ? fullHeadX : headX, exitGustT >= 0 ? fullHeadY : headY);
  ctx.rotate(sway * 0.82);

  // 3 green sepals that swell into a bud then split & peel outward
  if (budSwell > 0.01 && exitFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = exitFade * (1 - sepalSplit * 0.72);
    for (let si = -1; si <= 1; si++) {
      const sLen = (14 + budSwell * 16) * scale * (1 - sepalSplit * 0.25);
      const sWid = (5.5 + budSwell * 4.5) * scale;
      const sAng = si * (0.18 + sepalSplit * 1.15);
      ctx.save();
      ctx.rotate(sAng);
      ctx.fillStyle = si === 0 ? '#53a567' : '#3d834f';
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(1.2, strokeW * 0.78);
      ctx.beginPath();
      ctx.moveTo(0, 4 * scale);
      ctx.quadraticCurveTo(sWid, -sLen * 0.45, 0, -sLen);
      ctx.quadraticCurveTo(-sWid, -sLen * 0.45, 0, 4 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 6 coral petals unfolding one-by-one (stagger + easeOutBack overshoot + continuous flutter)
  const petalCount = 6;
  for (let i = 0; i < petalCount; i++) {
    const pStart = 0.46 + i * 0.055;
    const pU = subRange(b, pStart, pStart + 0.20);
    const unfold = easeOutBack(pU, 1.35);
    const budVis = budSwell * 0.42;
    const pScale = exitGustT >= 0 ? 1 : Math.max(budVis, unfold);
    if (pScale <= 0.02) continue;

    const baseAngle = (i / petalCount) * Math.PI * 2 - Math.PI * 0.5;
    const budAngle = -Math.PI * 0.5 + (i - 2.5) * 0.11;
    const flutter = reducedMotion
      ? 0
      : (Math.sin(t * 2.95 + i * 1.18) * 0.048 + Math.cos(t * 1.82 - i * 0.72) * 0.022) * clamp01(unfold);
    const angle = budAngle + (baseAngle - budAngle) * clamp01(unfold) + flutter;
    const pl = 44 * scale * PETAL_JAG_LEN[i] * pScale;
    const pw = 22 * scale * PETAL_JAG_WID[i] * (0.48 + 0.52 * clamp01(pScale));

    ctx.save();
    if (exitGustT >= 0) {
      // Gracefully detach petals one-by-one and float away on a smooth curved breeze
      const gDelay = i * 0.085;
      const gSpan = Math.max(0.65, FLOW_TIMING.loadingExitGustSec - gDelay);
      const gu = clamp01((exitGustT - gDelay) / gSpan);
      const gEase = 0.35 * (gu * gu) + 0.65 * easeOutCubic(gu);
      const gx = gEase * (215 + i * 24) * scale + Math.sin(gu * 4.6 + i * 1.1) * 20 * scale;
      const gy = -gEase * (118 + (i % 3) * 32) * scale + Math.cos(gu * 3.8 + i * 0.9) * 16 * scale;
      const gAlpha = 1 - smootherstep(clamp01((gu - 0.36) / 0.64));
      if (gAlpha <= 0.01) {
        ctx.restore();
        continue;
      }
      const gScale = 1 - 0.16 * smootherstep(clamp01((gu - 0.45) / 0.55));
      ctx.globalAlpha = gAlpha;
      ctx.translate(gx, gy);
      ctx.rotate(angle + Math.PI * 0.5 + gEase * (i % 2 === 0 ? 1.85 : -1.55));
      ctx.scale(gScale, gScale);
    } else {
      ctx.rotate(angle + Math.PI * 0.5);
    }
    drawSingleCoralPetal(ctx, pl, pw, strokeW, ink);
    ctx.restore();
  }

  // Golden centre disc scales in last with 2 crisp highlight spots
  if (discScale > 0.02 && exitFade > 0.01) {
    ctx.save();
    ctx.globalAlpha = exitFade;
    const cRad = 16 * scale * discScale;
    ctx.fillStyle = '#f2c94c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, strokeW * 0.88);
    ctx.beginPath();
    ctx.arc(0, 0, cRad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6b8';
    ctx.beginPath();
    ctx.arc(-cRad * 0.30, -cRad * 0.28, cRad * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cRad * 0.22, -cRad * 0.36, cRad * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

function getLayout(w: number, h: number) {
  const scale = Math.max(0.55, Math.min(1.25, Math.min(w / 1180, h / 720)));
  const textW = LETTER_DATA.totalW * scale;
  const dotsW = 58 * scale;
  const flowerGap = 50 * scale;
  const flowerSpan = 96 * scale;
  const groupW = textW + dotsW + flowerGap + flowerSpan;
  const startX = (w - groupW) * 0.5;
  const baselineY = h * 0.54;
  return { scale, textW, dotsW, flowerGap, flowerSpan, startX, baselineY };
}

/** Pure continuous loading screen renderer (paper-white background + parametric bloom). */
export function drawLoadingScreenFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: LoadingScreenOptions,
): void {
  const reduced = opts.reducedMotion === true;
  const progress = clamp01(opts.progress);
  const t = opts.localTimeSec > 0 ? opts.localTimeSec : 0;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);

  const { scale, textW, dotsW, flowerGap, flowerSpan, startX, baselineY } = getLayout(w, h);
  const ink = '#262f35';
  const wobblePx = reduced ? 0 : Math.min(0.34, 0.28 * scale);
  const strokeW = Math.max(2.6, 5.1 * scale);
  const writeDur = reduced ? 0.25 : FLOW_TIMING.loadingWriteOnSec;
  const perLetter = writeDur / 7;
  const waveBlend = reduced ? 0 : easeOutCubic(clamp01((t - writeDur * 0.85) / 0.45));

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < LETTER_DATA.strokes.length; i++) {
    const st = LETTER_DATA.strokes[i];
    const lStart = st.letterIdx * perLetter * 0.84;
    const lDur = perLetter * 1.40;
    const rawFrac = reduced ? 1 : clamp01((t - lStart) / Math.max(0.01, lDur));
    if (rawFrac <= 0.004) continue;
    const frac = reduced ? 1 : easeOutCubic(rawFrac);
    const bob =
      waveBlend > 0
        ? (Math.sin(t * 2.85 - st.letterIdx * 0.55) * 3.8 + Math.sin(t * 1.45 - st.letterIdx * 0.9) * 1.2) *
          scale * waveBlend
        : 0;
    const tilt = waveBlend > 0 ? Math.cos(t * 2.4 - st.letterIdx * 0.55) * 0.018 * waveBlend : 0;

    ctx.save();
    ctx.translate(startX, baselineY + bob);
    ctx.scale(scale, scale);
    ctx.rotate(tilt * 0.14);
    drawSmoothInkPolyline(ctx, st.pts, st.count, frac, t, st.seed, wobblePx / scale, st.closed);
    ctx.restore();
  }

  // Smoothly cycling 3 dots
  const dotPhaseBase = Math.max(0, t - writeDur * 0.88) / FLOW_TIMING.dotCycleSec;
  for (let d = 0; d < 3; d++) {
    let dotScale = reduced ? 1 : 0;
    if (!reduced && t >= writeDur * 0.88) {
      const cycle = (dotPhaseBase - d * 0.65) % 3.2;
      const wrapped = cycle < 0 ? cycle + 3.2 : cycle;
      const rise = clamp01(wrapped / 0.35);
      const fall = wrapped > 2.35 ? 1 - clamp01((wrapped - 2.35) / 0.45) : 1;
      dotScale = easeOutCubic(Math.min(rise, fall));
    }
    if (dotScale <= 0.05) continue;
    const dx = startX + textW + (16 + d * 19) * scale;
    const dy = baselineY - 4 * scale + (reduced ? 0 : Math.sin(t * 3.1 - d * 0.65) * 2.8 * scale * waveBlend);
    const r = Math.max(1.0, 3.9 * scale * (0.45 + 0.55 * dotScale));
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * dotScale;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Continuous parametric blooming flower
  const flowerX = startX + textW + dotsW + flowerGap + flowerSpan * 0.45;
  drawBloomingFlower(ctx, flowerX, baselineY + 12 * scale, scale * 0.96, progress, t, reduced, -1);
}

/**
 * Transparent wind-gust exit overlay played directly over the start of FLOWER_SHOWER_A/B:
 *   - Letters lift off with ~40 ms stagger, gentle rotation, fading ONLY in the last 20%
 *   - Flower petals detach and fly with the gust while stem/leaves shrink away
 *   - Zero blank white gap between loading and falling shower petals!
 */
export function drawLoadingWindExit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  gustTimeSec: number,
  worldTimeSec: number,
  reducedMotion = false,
): void {
  ctx.clearRect(0, 0, w, h);
  const dur = FLOW_TIMING.loadingExitGustSec;
  if (gustTimeSec >= dur) return;

  if (reducedMotion) {
    const a = 1 - easeInOutSine(clamp01(gustTimeSec / 0.35));
    if (a <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = a;
    drawLoadingScreenFrame(ctx, w, h, { localTimeSec: worldTimeSec, progress: 1, reducedMotion: true });
    ctx.restore();
    return;
  }

  const { scale, textW, dotsW, flowerGap, flowerSpan, startX, baselineY } = getLayout(w, h);
  const ink = '#262f35';
  const strokeW = Math.max(2.6, 5.1 * scale);

  ctx.save();
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < LETTER_DATA.strokes.length; i++) {
    const st = LETTER_DATA.strokes[i];
    const delay = st.letterIdx * 0.065;
    const u = clamp01((gustTimeSec - delay) / Math.max(0.65, dur - delay));
    const alpha = 1 - smootherstep(clamp01((u - 0.34) / 0.66));
    if (alpha <= 0.01) continue;

    const e = 0.35 * (u * u) + 0.65 * easeOutCubic(u);
    const lx = LETTER_CX[st.letterIdx];
    const gx = e * (165 + st.letterIdx * 18) * scale + Math.sin(u * 4.2 + st.letterIdx) * 10 * scale;
    const gy = -e * (92 + (st.letterIdx % 3) * 20) * scale;
    const rot = e * ((st.letterIdx % 2 === 0 ? 1 : -1) * 0.28);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(startX + lx * scale + gx, baselineY - 22 * scale + gy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.translate(-lx, 22);
    drawSmoothInkPolyline(ctx, st.pts, st.count, 1, worldTimeSec, st.seed, 0.22, st.closed);
    ctx.restore();
  }

  // 3 dots drift gracefully right after "g" with smooth dissolve
  for (let d = 0; d < 3; d++) {
    const delay = (7 + d) * 0.065;
    const u = clamp01((gustTimeSec - delay) / Math.max(0.65, dur - delay));
    const alpha = 1 - smootherstep(clamp01((u - 0.34) / 0.66));
    if (alpha <= 0.01) continue;
    const e = 0.35 * (u * u) + 0.65 * easeOutCubic(u);
    const dx = startX + textW + (16 + d * 19) * scale + e * (195 + d * 24) * scale;
    const dy = baselineY - 4 * scale - e * (112 + d * 18) * scale + Math.sin(u * 4.5 + d) * 8 * scale;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(dx, dy, 3.9 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Flower petals detach & fly with the wind gust while stem/leaves shrink cleanly
  const flowerX = startX + textW + dotsW + flowerGap + flowerSpan * 0.45;
  drawBloomingFlower(ctx, flowerX, baselineY + 12 * scale, scale * 0.96, 1, worldTimeSec, false, gustTimeSec);
}
