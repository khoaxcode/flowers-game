import { clamp01, easeInOutSine, easeOutCubic, FLOW_TIMING } from './FlowStateMachine';

export interface LoadingScreenOptions {
  /** Continuous elapsed seconds inside LOADING_1 or LOADING_2. */
  localTimeSec: number;
  /** Smooth asset loading progress (0..1) — drives bud -> full bloom growth. */
  progress: number;
  /** Natural silk-wave dissolve progress (0 = fully visible, 1 = gently faded to white). */
  fadeOutProgress?: number;
  /** Optional flat fade-out alpha fallback (1 = visible, 0 = hidden). */
  contentAlpha?: number;
  /** Deprecated optional param kept for caller compatibility (motion is now continuous). */
  boilFrame?: number;
  /** Disable ink breathing wobble, bobbing wave, sway, and petal flutter. */
  reducedMotion?: boolean;
}

interface StrokeSpec {
  pts: Float32Array; // packed [x0, y0, x1, y1, ...]
  count: number;
  closed: boolean;
  letterIdx: number;
  seed: number;
}

function sampleCubicFlat(
  out: number[],
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
  steps: number,
  skipFirst = false,
): void {
  const start = skipFirst ? 1 : 0;
  for (let i = start; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    const x = u2 * u * p0x + 3 * u2 * t * p1x + 3 * u * t2 * p2x + t2 * t * p3x;
    const y = u2 * u * p0y + 3 * u2 * t * p1y + 3 * u * t2 * p2y + t2 * t * p3y;
    out.push(x, y);
  }
}

function makeStroke(raw: number[], letterIdx: number, seed: number, closed = false): StrokeSpec {
  return {
    pts: new Float32Array(raw),
    count: raw.length >> 1,
    closed,
    letterIdx,
    seed,
  };
}

/**
 * Hand-built procedural Bezier stroke lettering for "Loading" (unit height ~100, baseline y = 0).
 * All point buffers are pre-allocated at module init -> ZERO allocations per frame!
 */
function buildLoadingLetterStrokes(): { strokes: StrokeSpec[]; totalW: number } {
  const strokes: StrokeSpec[] = [];
  let s = 17.3;
  const nextSeed = () => {
    s += 19.7;
    return s;
  };

  // L
  const L: number[] = [];
  sampleCubicFlat(L, 8, -82, 4, -56, 4, -22, 3, -2, 12);
  sampleCubicFlat(L, 3, -2, 18, 2, 30, 0, 42, -3, 8, true);
  strokes.push(makeStroke(L, 0, nextSeed()));

  // o
  const o: number[] = [];
  sampleCubicFlat(o, 74, -46, 56, -46, 51, -24, 55, -8, 9);
  sampleCubicFlat(o, 55, -8, 60, 4, 84, 3, 90, -14, 9, true);
  sampleCubicFlat(o, 90, -14, 94, -32, 86, -46, 72, -46, 8, true);
  strokes.push(makeStroke(o, 1, nextSeed()));

  // a
  const a1: number[] = [];
  sampleCubicFlat(a1, 136, -34, 126, -50, 103, -44, 103, -18, 10);
  sampleCubicFlat(a1, 103, -18, 102, 2, 126, 4, 137, -18, 9, true);
  strokes.push(makeStroke(a1, 2, nextSeed()));
  const a2: number[] = [];
  sampleCubicFlat(a2, 138, -42, 136, -24, 136, -4, 148, -1, 10);
  strokes.push(makeStroke(a2, 2, nextSeed()));

  // d
  const d1: number[] = [];
  sampleCubicFlat(d1, 194, -32, 180, -50, 158, -42, 158, -16, 10);
  sampleCubicFlat(d1, 158, -16, 158, 3, 182, 4, 195, -14, 9, true);
  strokes.push(makeStroke(d1, 3, nextSeed()));
  const d2: number[] = [];
  sampleCubicFlat(d2, 197, -86, 195, -56, 194, -22, 204, -1, 12);
  strokes.push(makeStroke(d2, 3, nextSeed()));

  // i
  const i1: number[] = [];
  sampleCubicFlat(i1, 224, -44, 222, -26, 222, -8, 228, -1, 8);
  strokes.push(makeStroke(i1, 4, nextSeed()));
  strokes.push(makeStroke([223, -64, 226, -67, 228, -64, 225, -61], 4, nextSeed(), true));

  // n
  const n1: number[] = [];
  sampleCubicFlat(n1, 246, -44, 245, -24, 244, -8, 244, 0, 8);
  strokes.push(makeStroke(n1, 5, nextSeed()));
  const n2: number[] = [];
  sampleCubicFlat(n2, 245, -24, 254, -48, 282, -48, 284, -22, 10);
  sampleCubicFlat(n2, 284, -22, 285, -10, 286, -2, 294, -1, 7, true);
  strokes.push(makeStroke(n2, 5, nextSeed()));

  // g
  const g1: number[] = [];
  sampleCubicFlat(g1, 340, -34, 328, -50, 306, -42, 306, -16, 10);
  sampleCubicFlat(g1, 306, -16, 306, 2, 328, 3, 341, -16, 9, true);
  strokes.push(makeStroke(g1, 6, nextSeed()));
  const g2: number[] = [];
  sampleCubicFlat(g2, 342, -43, 342, -16, 342, 16, 332, 32, 11);
  sampleCubicFlat(g2, 332, 32, 318, 44, 304, 34, 310, 20, 9, true);
  strokes.push(makeStroke(g2, 6, nextSeed()));

  return { strokes, totalW: 356 };
}

const LETTER_DATA = buildLoadingLetterStrokes();

// Pre-allocated stem polyline scratch (11 points = 22 floats, zero allocs!)
const STEM_PTS = new Float32Array(22);

// Pre-computed per-petal slight organic shape variation
const PETAL_JAG_LEN = new Float32Array([0.97, 1.04, 0.96, 1.03, 0.98, 1.02]);
const PETAL_JAG_WID = new Float32Array([1.02, 0.96, 1.04, 0.97, 1.01, 0.98]);

/**
 * Draws a smooth continuous polyline with ultra-subtle sub-pixel ink breathing
 * (NEVER stepped or frame-counted jitter!). Zero heap allocations.
 */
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
  p0x: number,
  p0y: number,
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  p3x: number,
  p3y: number,
): void {
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    STEM_PTS[i * 2] = u2 * u * p0x + 3 * u2 * t * p1x + 3 * u * t2 * p2x + t2 * t * p3x;
    STEM_PTS[i * 2 + 1] = u2 * u * p0y + 3 * u2 * t * p1y + 3 * u * t2 * p2y + t2 * t * p3y;
  }
}

/**
 * Draws the hand-drawn blooming flower in the locked Style Lock ink style:
 *   - continuous layered sum-of-sines breeze sway (full-rate smooth, never stepped!)
 *   - continuous smooth petal flutter
 *   - grows smoothly from closed green calyx bud (progress = 0) -> full swaying bloom (progress = 1)
 */
function drawBloomingFlower(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  scale: number,
  progress: number,
  t: number,
  reducedMotion: boolean,
): void {
  const bloom = easeOutCubic(clamp01(progress));
  const sway = reducedMotion
    ? 0
    : Math.sin(t * 1.55) * 0.082 +
      Math.sin(t * 2.75 + 0.85) * 0.026 +
      Math.cos(t * 0.88 - 0.3) * 0.018;
  const leafLag = reducedMotion
    ? 0
    : Math.sin(t * 1.55 - 0.62) * 0.055 + Math.sin(t * 2.6 - 0.4) * 0.018;
  // Sub-pixel ink wobble only (<= 0.34 px)
  const wobble = reducedMotion ? 0 : Math.min(0.34, 0.28 * scale);
  const ink = '#263831';
  const strokeW = Math.max(1.6, 2.55 * scale);

  const stemH = (58 + bloom * 56) * scale;
  const headX = cx + Math.sin(sway) * stemH;
  const headY = baseY - Math.cos(sway) * stemH;
  const ctrlX = cx + Math.sin(sway * 0.45) * stemH * 0.38 - 10 * scale;
  const ctrlY = baseY - stemH * 0.52;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Curved ink stem (pre-allocated scratch)
  fillStemScratch(cx, baseY, ctrlX, ctrlY, headX - 4 * scale, headY + 26 * scale, headX, headY);
  ctx.strokeStyle = '#377544';
  ctx.lineWidth = Math.max(3.0, 5.2 * scale);
  drawSmoothInkPolyline(ctx, STEM_PTS, 11, 1, t, 21.3, wobble * 0.5, false);
  ctx.strokeStyle = ink;
  ctx.lineWidth = strokeW;
  drawSmoothInkPolyline(ctx, STEM_PTS, 11, 1, t, 21.3, wobble * 0.5, false);

  // Two slender 2-tone pointed leaves with drawn central vein
  for (let li = 0; li < 2; li++) {
    const tStem = li === 0 ? 0.32 : 0.50;
    const side = li === 0 ? -1 : 1;
    const lenMul = li === 0 ? 1.0 : 0.86;
    const idx = Math.round(tStem * 10);
    const lx = STEM_PTS[idx * 2];
    const ly = STEM_PTS[idx * 2 + 1];
    const leafLen = (32 + bloom * 24) * scale * lenMul;
    const leafW = leafLen * 0.34;
    const ang = side * (0.92 - bloom * 0.14) + sway * 0.55 + leafLag * side;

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
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(leafW * 1.4, 2);
    ctx.lineTo(leafW * 1.4, -leafLen - 2);
    ctx.lineTo(0, -leafLen - 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, strokeW * 0.88);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(leafW * 1.1, -leafLen * 0.46, 0, -leafLen);
    ctx.quadraticCurveTo(-leafW * 1.1, -leafLen * 0.46, 0, 0);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.0, strokeW * 0.56);
    ctx.beginPath();
    ctx.moveTo(0, -leafLen * 0.08);
    ctx.lineTo(0, -leafLen * 0.82);
    ctx.stroke();
    ctx.restore();
  }

  // Flower head (smooth continuous transition bud -> full bloom)
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(sway * 0.82);

  const petalCount = 6;
  const openAmt = clamp01((bloom - 0.12) / 0.88);
  const petalLen = (18 + bloom * 26) * scale;
  const petalW = (9 + bloom * 13) * scale;

  for (let i = 0; i < petalCount; i++) {
    const baseAngle = (i / petalCount) * Math.PI * 2 - Math.PI * 0.5;
    const budAngle = -Math.PI * 0.5 + (i - 2.5) * 0.14;
    const flutter = reducedMotion
      ? 0
      : (Math.sin(t * 2.95 + i * 1.18) * 0.048 + Math.cos(t * 1.82 - i * 0.72) * 0.022) * openAmt;
    const angle = budAngle + (baseAngle - budAngle) * openAmt + flutter;

    ctx.save();
    ctx.rotate(angle + Math.PI * 0.5);

    const pl = petalLen * PETAL_JAG_LEN[i];
    const pw = petalW * PETAL_JAG_WID[i];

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
    ctx.lineWidth = Math.max(1.5, strokeW * 0.9);
    ctx.stroke();

    ctx.lineWidth = Math.max(1.0, strokeW * 0.5);
    ctx.beginPath();
    ctx.moveTo(0, -pl * 0.14);
    ctx.lineTo(0, -pl * 0.56);
    ctx.stroke();

    ctx.restore();
  }

  // Green calyx cup hugging base while budding
  if (openAmt < 0.72) {
    const cAlpha = 1 - openAmt / 0.72;
    ctx.save();
    ctx.globalAlpha = cAlpha;
    ctx.fillStyle = '#53a567';
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.4, strokeW * 0.85);
    ctx.beginPath();
    ctx.moveTo(0, 6 * scale);
    ctx.quadraticCurveTo(16 * scale, -4 * scale, 10 * scale, -22 * scale);
    ctx.lineTo(0, -14 * scale);
    ctx.lineTo(-10 * scale, -22 * scale);
    ctx.quadraticCurveTo(-16 * scale, -4 * scale, 0, 6 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Flat golden flower center disc with 2 crisp highlight spots
  if (openAmt > 0.22) {
    const cRad = (8.5 + openAmt * 7.5) * scale;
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
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Pure continuous full-rate renderer for the Phase 2C white loading screen.
 * ZERO heap allocations per frame, ZERO stepped boil or frame-counted motion.
 */
export function drawLoadingScreenFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: LoadingScreenOptions,
): void {
  const reduced = opts.reducedMotion === true;
  const progress = clamp01(opts.progress);
  const fadeOut =
    opts.fadeOutProgress !== undefined
      ? clamp01(opts.fadeOutProgress)
      : opts.contentAlpha !== undefined
        ? 1 - clamp01(opts.contentAlpha)
        : 0;
  const t = opts.localTimeSec > 0 ? opts.localTimeSec : 0;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  if (fadeOut >= 0.998) return;

  // Per-element natural silk-wave dissolve (left -> right across L..g..dots..flower)
  const elemFade = (slotNorm: number): number => {
    if (fadeOut <= 0) return 0;
    if (reduced) return easeInOutSine(fadeOut);
    const delay = slotNorm * 0.24;
    const span = 1 - 0.24;
    return easeInOutSine(clamp01((fadeOut - delay) / span));
  };

  ctx.save();

  const scale = Math.max(0.55, Math.min(1.25, Math.min(w / 1180, h / 720)));
  const ink = '#262f35';
  // Ultra-subtle continuous sub-pixel ink breathing (<= 0.36 px, never position jitter!)
  const wobblePx = reduced ? 0 : Math.min(0.36, 0.30 * scale);
  const strokeW = Math.max(2.6, 5.1 * scale);

  const textW = LETTER_DATA.totalW * scale;
  const dotsW = 58 * scale;
  const flowerGap = 50 * scale;
  const flowerSpan = 96 * scale;
  const groupW = textW + dotsW + flowerGap + flowerSpan;
  const startX = (w - groupW) * 0.5;
  const baselineY = h * 0.54;

  // 1) Continuous stroke-by-stroke write-on ("Loading", 1.20 s) -> smooth sine wave bob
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

    const bob = waveBlend > 0
      ? (Math.sin(t * 2.85 - st.letterIdx * 0.55) * 3.8 +
         Math.sin(t * 1.45 - st.letterIdx * 0.9) * 1.2) *
        scale *
        waveBlend
      : 0;
    const tilt = waveBlend > 0
      ? Math.cos(t * 2.4 - st.letterIdx * 0.55) * 0.018 * waveBlend
      : 0;

    const f = elemFade((st.letterIdx / 6) * 0.72);
    const alpha = 1 - f;
    if (alpha <= 0.006) continue;
    const liftY = reduced ? 0 : -15 * scale * f;
    const breathScale = reduced ? 1 : 1 - 0.035 * f;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(startX, baselineY + bob + liftY);
    ctx.scale(scale * breathScale, scale * breathScale);
    ctx.rotate(tilt * 0.14);
    drawSmoothInkPolyline(
      ctx,
      st.pts,
      st.count,
      frac,
      t,
      st.seed,
      wobblePx / scale,
      st.closed,
    );
    ctx.restore();
  }

  // 2) Smooth continuously pulsing/popping 3 dots after "Loading" (dissolve in exact lockstep with "g"!)
  const dotPhaseBase = Math.max(0, t - writeDur * 0.88) / FLOW_TIMING.dotCycleSec;
  for (let d = 0; d < 3; d++) {
    let dotScale = reduced ? 1 : 0;
    if (!reduced && t >= writeDur * 0.88) {
      // Smooth continuous traveling wave across 3 dots (cycles 1..3 smoothly, never harsh pop)
      const cycle = (dotPhaseBase - d * 0.65) % 3.2;
      const wrapped = cycle < 0 ? cycle + 3.2 : cycle;
      const rise = clamp01(wrapped / 0.35);
      const fall = wrapped > 2.35 ? 1 - clamp01((wrapped - 2.35) / 0.45) : 1;
      dotScale = easeOutCubic(Math.min(rise, fall));
    }
    const fDot = elemFade(0.74 + d * 0.045);
    const fadeAlpha = 1 - fDot;
    if (dotScale <= 0.05 || fadeAlpha <= 0.006) continue;

    const liftY = reduced ? 0 : -15 * scale * fDot;
    const dx = startX + textW + (16 + d * 19) * scale;
    const dy =
      baselineY -
      4 * scale +
      liftY +
      (reduced ? 0 : Math.sin(t * 3.1 - d * 0.65) * 2.8 * scale * waveBlend);
    const r = Math.max(1.0, 3.9 * scale * (0.45 + 0.55 * dotScale) * (1 - 0.14 * fDot));
    ctx.save();
    ctx.globalAlpha = fadeAlpha * (0.25 + 0.75 * dotScale);
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(dx, dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // 3) Hand-drawn blooming flower swaying smoothly beside "Loading..."
  const fFlower = elemFade(1.0);
  const flowerAlpha = 1 - fFlower;
  if (flowerAlpha > 0.006) {
    const flowerX = startX + textW + dotsW + flowerGap + flowerSpan * 0.45;
    const flowerBaseY = baselineY + 12 * scale + (reduced ? 0 : -18 * scale * fFlower);
    const flowerBreath = reduced ? 1 : 1 - 0.045 * fFlower;
    ctx.save();
    ctx.globalAlpha = flowerAlpha;
    drawBloomingFlower(ctx, flowerX, flowerBaseY, scale * 0.96 * flowerBreath, progress, t, reduced);
    ctx.restore();
  }
  ctx.restore();
}
