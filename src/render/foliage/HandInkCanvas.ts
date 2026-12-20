/**
 * Shared deterministic PRNG & hand-drawn nib-ink 2D Canvas primitives.
 * Produces variable-width, tapered, slightly wobbly strokes with subtle overshoot
 * at joints — never sterile uniform vector lines.
 */

export type Pt = [number, number];

export function createRng(seed: number): () => number {
  let s = (Math.floor(seed * 2654435761) ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash1(n: number, seed: number): number {
  const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function smoothNoise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash1(i, seed) * (1 - u) + hash1(i + 1, seed) * u;
}

export interface HandStrokeOptions {
  width: number;
  rng: () => number;
  color?: string;
  closed?: boolean;
  wobble?: number;
  overshoot?: number;
  taperStart?: number; // 0..1 fraction of min width at start
  taperEnd?: number;   // 0..1 fraction of min width at end
  stepPx?: number;
  pressureVar?: number;
}

/**
 * Draws a variable-width tapered hand-inked ribbon along `rawPoints`.
 * Open strokes taper gently at ends and slightly overshoot entry/exit tangents.
 */
export function drawHandStroke(
  ctx: CanvasRenderingContext2D,
  rawPoints: Pt[],
  opts: HandStrokeOptions,
): void {
  if (rawPoints.length < 2) return;
  const {
    width,
    rng,
    color = '#fff',
    closed = false,
    wobble = 1.4,
    overshoot = 0.06,
    taperStart = 0.24,
    taperEnd = 0.24,
    stepPx = 3.5,
    pressureVar = 0.36,
  } = opts;

  const seed = rng() * 1000;
  const pts: Pt[] = rawPoints.map((p) => [p[0], p[1]]);

  if (closed) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.5) {
      pts.push([first[0], first[1]]);
    }
  } else if (overshoot > 0 && pts.length >= 2) {
    // Subtle nib overshoot extending start & end tangents
    const p0 = pts[0];
    const p1 = pts[1];
    const d0 = Math.max(0.001, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
    const ext0 = Math.min(8, d0 * overshoot * (0.6 + rng() * 0.9));
    pts[0] = [p0[0] - ((p1[0] - p0[0]) / d0) * ext0, p0[1] - ((p1[1] - p0[1]) / d0) * ext0];

    const pn = pts[pts.length - 1];
    const pm = pts[pts.length - 2];
    const dn = Math.max(0.001, Math.hypot(pn[0] - pm[0], pn[1] - pm[1]));
    const extN = Math.min(8, dn * overshoot * (0.6 + rng() * 0.9));
    pts[pts.length - 1] = [
      pn[0] + ((pn[0] - pm[0]) / dn) * extN,
      pn[1] + ((pn[1] - pm[1]) / dn) * extN,
    ];
  }

  // Resample polyline into fine steps
  const resampled: Pt[] = [pts[0]];
  const arcLen: number[] = [0];
  let totalLen = 0;

  for (let i = 1; i < pts.length; i++) {
    const ax = pts[i - 1][0];
    const ay = pts[i - 1][1];
    const bx = pts[i][0];
    const by = pts[i][1];
    const segLen = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(segLen / stepPx));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      totalLen += segLen / steps;
      resampled.push([x, y]);
      arcLen.push(totalLen);
    }
  }
  if (resampled.length < 2 || totalLen < 0.5) return;

  // Apply perpendicular hand wobble & compute variable nib-pressure half-widths
  const leftEdge: Pt[] = [];
  const rightEdge: Pt[] = [];

  for (let i = 0; i < resampled.length; i++) {
    const prev = resampled[Math.max(0, i - 1)];
    const next = resampled[Math.min(resampled.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const tLen = Math.max(0.0001, Math.hypot(tx, ty));
    tx /= tLen;
    ty /= tLen;
    const nx = -ty;
    const ny = tx;

    const u = arcLen[i] / totalLen;
    const wobFade = closed ? 1.0 : Math.sin(u * Math.PI) * 0.65 + 0.35;
    const wobAmt =
      ((smoothNoise1(arcLen[i] * 0.045, seed) - 0.5) * 1.4 +
        (smoothNoise1(arcLen[i] * 0.14, seed + 17.3) - 0.5) * 0.7) *
      wobble *
      wobFade;

    const cx = resampled[i][0] + nx * wobAmt;
    const cy = resampled[i][1] + ny * wobAmt;

    // Nib pressure swell + end tapers
    const pNoise = smoothNoise1(arcLen[i] * 0.055, seed + 41.7);
    const pressure = 1.0 - pressureVar + pNoise * pressureVar * 2.0;
    let taper = 1.0;
    if (!closed) {
      const startEnv = Math.min(1, u / 0.18);
      const endEnv = Math.min(1, (1 - u) / 0.18);
      taper = Math.min(
        taperStart + (1 - taperStart) * Math.sin(startEnv * Math.PI * 0.5),
        taperEnd + (1 - taperEnd) * Math.sin(endEnv * Math.PI * 0.5),
      );
    } else {
      taper = 0.85 + 0.3 * Math.sin(u * Math.PI * 4.0 + seed);
    }

    const hw = Math.max(0.45, width * 0.5 * pressure * taper);
    leftEdge.push([cx + nx * hw, cy + ny * hw]);
    rightEdge.push([cx - nx * hw, cy - ny * hw]);
  }

  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(leftEdge[0][0], leftEdge[0][1]);
  for (let i = 1; i < leftEdge.length; i++) {
    ctx.lineTo(leftEdge[i][0], leftEdge[i][1]);
  }
  for (let i = rightEdge.length - 1; i >= 0; i--) {
    ctx.lineTo(rightEdge[i][0], rightEdge[i][1]);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Generates an asymmetric pointed oval/teardrop leaf polygon in local space.
 */
export function buildLeafPoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  rng: () => number,
  samples = 16,
  notch = 0.08,
): Pt[] {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const asym = 0.88 + rng() * 0.24;
  const skew = (rng() - 0.5) * 0.16;
  const pts: Pt[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    // Pointed tip at t=0, rounder stem base at t=PI
    const pinch = 0.58 + 0.42 * Math.sin(t * 0.5);
    let lx = Math.cos(t) * rx * (1.0 + (t < Math.PI ? 0.04 : -0.04));
    if (Math.cos(t) > 0.55) lx += (Math.cos(t) - 0.55) * rx * 0.45; // crisp tip
    let ly = Math.sin(t) * ry * pinch * (Math.sin(t) > 0 ? asym : 2.0 - asym);
    // Subtle slight notch near stem base or side
    ly += Math.sin(t * 2.0) * ry * skew;
    if (Math.abs(t - Math.PI) < 0.35) lx += notch * rx * 0.4;
    const wob = 1.0 + (rng() - 0.5) * 0.07;
    lx *= wob;
    ly *= wob;
    pts.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
  }
  return pts;
}

/** Draws a single hand-inked oval/teardrop leaf outline. */
export function drawLeafOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  rng: () => number,
  strokeW: number,
  color = '#fff',
  withVein = false,
): void {
  const pts = buildLeafPoints(cx, cy, rx, ry, angle, rng, 14);
  drawHandStroke(ctx, pts, {
    width: strokeW,
    rng,
    color,
    closed: false,
    wobble: 0.9,
    overshoot: 0.09,
    taperStart: 0.35,
    taperEnd: 0.32,
    pressureVar: 0.34,
  });
  if (withVein) {
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    drawHandStroke(
      ctx,
      [
        [cx - rx * 0.72 * ca, cy - rx * 0.72 * sa],
        [cx + rx * 0.35 * ca, cy + rx * 0.35 * sa],
      ],
      { width: strokeW * 0.65, rng, color, wobble: 0.6, overshoot: 0.05 },
    );
  }
}

/**
 * Signature ref_nature "oo" / bowtie 2-leaf pair or 3-leaf cluster mark.
 */
export function drawLeafPairMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  angle: number,
  rng: () => number,
  strokeW: number,
  count: 2 | 3 = 2,
  color = '#fff',
): void {
  const spread = count === 2 ? 0.56 : 0.72;
  const rx = size * (0.56 + rng() * 0.16);
  const ry = size * (0.34 + rng() * 0.12);
  for (let i = 0; i < count; i++) {
    const off = count === 2 ? (i === 0 ? -spread : spread) : (i - 1) * spread;
    const a = angle + off + (rng() - 0.5) * 0.18;
    const lx = cx + Math.cos(a) * rx * 0.92;
    const ly = cy + Math.sin(a) * rx * 0.92;
    drawLeafOutline(ctx, lx, ly, rx, ry, a, rng, strokeW, color, false);
  }
}

/**
 * Loose hand-inked "8"-like double-loop leaf scribble or C-curve arc.
 */
export function drawFigureEightLeafMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  angle: number,
  rng: () => number,
  strokeW: number,
  color = '#fff',
): void {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const a = size * (0.68 + rng() * 0.18);
  const b = size * (0.36 + rng() * 0.14);
  const pts: Pt[] = [];
  const segs = 22;
  const start = rng() * 0.4;
  const end = start + Math.PI * (1.88 + rng() * 0.24);
  for (let i = 0; i <= segs; i++) {
    const t = start + (i / segs) * (end - start);
    const lx = Math.sin(t) * a;
    const ly = Math.sin(t * 2) * b * (0.85 + 0.25 * rng());
    pts.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
  }
  drawHandStroke(ctx, pts, {
    width: strokeW,
    rng,
    color,
    closed: false,
    wobble: 1.0,
    overshoot: 0.08,
    taperStart: 0.3,
    taperEnd: 0.3,
  });
}

/** Loose "C" curve leaf-cup stroke echoing scalloped interior leaf folds. */
export function drawCCurveMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  angle: number,
  rng: () => number,
  strokeW: number,
  color = '#fff',
): void {
  const arc = 1.6 + rng() * 1.4;
  const pts: Pt[] = [];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const t = angle - arc * 0.5 + (i / segs) * arc;
    const r = radius * (0.86 + 0.22 * Math.sin(i * 1.3 + angle));
    pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
  }
  drawHandStroke(ctx, pts, {
    width: strokeW,
    rng,
    color,
    closed: false,
    wobble: 0.9,
    overshoot: 0.05,
    taperStart: 0.2,
    taperEnd: 0.2,
  });
}

/**
 * Generates an irregular cauliflower-like scalloped closed polygon with
 * organic rounded leaf bumps and crisp inward V-notches.
 */
export function buildScallopedLobePoints(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lobes: number,
  seed: number,
  notchDepth = 0.19,
  serrated = false,
): Pt[] {
  const rng = createRng(seed);
  const pts: Pt[] = [];
  const subPerLobe = serrated ? 5 : 7;
  const total = lobes * subPerLobe;

  // Per-lobe random swell & angle wobble so crowns never look radial/symmetric
  const lobeScale: number[] = [];
  const lobePhase: number[] = [];
  for (let l = 0; l < lobes; l++) {
    lobeScale.push(0.76 + rng() * 0.44);
    lobePhase.push((rng() - 0.5) * 0.35);
  }
  const tilt = (rng() - 0.5) * 0.5;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);

  for (let i = 0; i < total; i++) {
    const u = i / total;
    const lobeFloat = u * lobes;
    const li = Math.floor(lobeFloat) % lobes;
    const lf = lobeFloat - Math.floor(lobeFloat);
    const angle = u * Math.PI * 2 + (lobePhase[li] / lobes) * Math.PI * 2;

    // Rounded cauliflower bump with sharp V-notch at lf = 0 / 1
    const bump = serrated
      ? Math.pow(Math.sin(lf * Math.PI), 0.72) * (1.0 - Math.abs(lf - 0.5) * 0.35)
      : Math.pow(Math.sin(lf * Math.PI), 0.52);

    const macroR =
      0.86 +
      0.16 * Math.sin(angle * 2.0 + seed * 1.1) +
      0.12 * Math.cos(angle * 3.0 - seed * 0.7);
    const rFactor = macroR * (lobeScale[li] * (1.0 - notchDepth) + notchDepth * bump * 1.35);
    const wob = 1.0 + (rng() - 0.5) * 0.05;

    let lx = Math.cos(angle) * rx * rFactor * wob;
    let ly = Math.sin(angle) * ry * rFactor * wob;
    if (serrated) {
      // Gently taper upward silhouette for conifers/cypress
      const upT = Math.max(0, -Math.sin(angle));
      lx *= 1.0 - upT * 0.30;
      ly *= 1.0 + upT * 0.14;
    }
    pts.push([cx + lx * ct - ly * st, cy + lx * st + ly * ct]);
  }
  return pts;
}

export function traceClosedPolygon(ctx: CanvasRenderingContext2D, pts: Pt[]): void {
  if (pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

/**
 * Draws soft low-contrast painterly brush smudges inside the current region.
 */
export function drawPainterlySmudges(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  count: number,
  rng: () => number,
  minVal = 104,
  maxVal = 156,
  channelOnly: 'b' | 'gray' = 'b',
): void {
  for (let i = 0; i < count; i++) {
    const sx = x + rng() * w;
    const sy = y + rng() * h;
    const sr = (0.09 + rng() * 0.19) * Math.min(w, h);
    const v = Math.round(minVal + rng() * (maxVal - minVal));
    const grad = ctx.createRadialGradient(sx, sy, sr * 0.1, sx, sy, sr);
    if (channelOnly === 'b') {
      grad.addColorStop(0, `rgba(0,0,${v},0.48)`);
      grad.addColorStop(1, `rgba(0,0,${v},0)`);
    } else {
      grad.addColorStop(0, `rgba(${v},${v},${v},0.45)`);
      grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sr * (0.8 + rng() * 0.5), sr * (0.7 + rng() * 0.4), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
}
