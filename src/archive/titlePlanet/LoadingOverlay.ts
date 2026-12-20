import {
  TITLE_COLORS,
  TITLE_TIMING,
  clamp01,
  wipeProgressCurve,
  wipeTiltDegAt,
} from './titleTokens';

export interface LoadingFrameOptions {
  /** Deterministic line-boil frame index (0 = golden snapshot; floor(timeSec * 8) when live). */
  boilFrame: number;
  /** Real asset loading progress 0..1 (subtle leaf tint/unfurl cue inside the icon only). */
  progress: number;
  /** Wipe progress 0..1 (0 = pure white loading screen, 1 = teal wipe complete). */
  wipeProgress: number;
  /** Optional override for reduced-motion wipe tilt (0 = flat). */
  tiltStartDeg?: number;
  /** Optional flag to suppress caption (used during wipe once covered). */
  showIcon?: boolean;
}

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Draws a slightly wobbly hand-inked polyline with deterministic line-boil jitter. */
function strokeWobblyPath(
  ctx: CanvasRenderingContext2D,
  pts: Array<[number, number]>,
  boilFrame: number,
  seed: number,
  amp: number,
  closed = false,
): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const jx = (hash2(seed + i * 3.1, boilFrame * 1.73 + 1.1) - 0.5) * 2 * amp;
    const jy = (hash2(seed + i * 5.7, boilFrame * 2.11 + 4.3) - 0.5) * 2 * amp;
    if (i === 0) ctx.moveTo(x + jx, y + jy);
    else {
      const [px, py] = pts[i - 1];
      const mx = (px + x) * 0.5;
      const my = (py + y) * 0.5;
      const mjx = (hash2(seed + i * 2.3 + 9, boilFrame * 1.9 + 2.7) - 0.5) * 1.2 * amp;
      const mjy = (hash2(seed + i * 4.1 + 7, boilFrame * 1.5 + 8.1) - 0.5) * 1.2 * amp;
      ctx.quadraticCurveTo(mx + mjx, my + mjy, x + jx, y + jy);
    }
  }
  if (closed) {
    const [x0, y0] = pts[0];
    const jx0 = (hash2(seed, boilFrame * 1.73 + 1.1) - 0.5) * 2 * amp;
    const jy0 = (hash2(seed, boilFrame * 2.11 + 4.3) - 0.5) * 2 * amp;
    ctx.lineTo(x0 + jx0, y0 + jy0);
  }
  ctx.stroke();
}

/**
 * Draws the original hand-drawn "seed packet with sprouting seedling" icon +
 * crisp stationary handwritten all-caps "LOADING" caption centered on pure white.
 * Sized to match ref_loading.mp4's airy white-space scale (~4.2%–5.0% H icon).
 */
function drawSeedPacketAndCaption(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  boilFrame: number,
  progress: number,
): void {
  const s = Math.max(0.72, h / 860);
  const cx = w * 0.5;
  const cy = h * 0.482;

  const amp = 1.05 * s;
  const lw = Math.max(1.8, 2.35 * s);
  const p = clamp01(progress);

  // Dimensions of the compact upright seed packet
  const pw = 36 * s;
  const ph = 42 * s;
  const topY = cy - ph * 0.45;
  const botY = cy + ph * 0.55;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Sprout emerging cleanly from the top flap (gently unfurls & tints green with real load progress)
  const sproutBaseX = cx;
  const sproutBaseY = topY + 2 * s;
  const sproutH = (15 + p * 6) * s;

  // Fill tiny leaves softly once progress advances (ultra-subtle minimal cue)
  if (p > 0.04) {
    ctx.fillStyle = `rgba(83, 165, 103, ${(0.12 + p * 0.65).toFixed(2)})`;
    // Left leaf fill
    ctx.beginPath();
    ctx.moveTo(sproutBaseX - 1 * s, sproutBaseY - sproutH * 0.55);
    ctx.quadraticCurveTo(
      sproutBaseX - (11 + p * 4) * s,
      sproutBaseY - sproutH * (0.95 + p * 0.15),
      sproutBaseX - (14 + p * 4) * s,
      sproutBaseY - sproutH * (0.45 + p * 0.1),
    );
    ctx.quadraticCurveTo(
      sproutBaseX - 6 * s,
      sproutBaseY - sproutH * 0.30,
      sproutBaseX - 1 * s,
      sproutBaseY - sproutH * 0.55,
    );
    ctx.fill();
    // Right leaf fill
    ctx.beginPath();
    ctx.moveTo(sproutBaseX + 1 * s, sproutBaseY - sproutH * 0.70);
    ctx.quadraticCurveTo(
      sproutBaseX + (12 + p * 5) * s,
      sproutBaseY - sproutH * (1.22 + p * 0.12),
      sproutBaseX + (15 + p * 5) * s,
      sproutBaseY - sproutH * (0.68 + p * 0.12),
    );
    ctx.quadraticCurveTo(
      sproutBaseX + 6 * s,
      sproutBaseY - sproutH * 0.45,
      sproutBaseX + 1 * s,
      sproutBaseY - sproutH * 0.70,
    );
    ctx.fill();
  }

  // White packet body fill (keeps sprout stem cleanly tucked behind top rim)
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - pw * 0.5, topY);
  ctx.lineTo(cx + pw * 0.5, topY);
  ctx.lineTo(cx + pw * 0.52, botY);
  ctx.lineTo(cx - pw * 0.52, botY);
  ctx.closePath();
  ctx.fill();

  // Boiling ink outlines for sprout stem + 2 leaves
  ctx.strokeStyle = TITLE_COLORS.ink;
  ctx.lineWidth = lw;
  strokeWobblyPath(
    ctx,
    [
      [sproutBaseX, sproutBaseY + 1 * s],
      [sproutBaseX - 1.2 * s, sproutBaseY - sproutH * 0.42],
      [sproutBaseX + 0.5 * s, sproutBaseY - sproutH * 0.72],
    ],
    boilFrame,
    11.3,
    amp * 0.65,
  );
  // Left leaf outline
  strokeWobblyPath(
    ctx,
    [
      [sproutBaseX - 0.8 * s, sproutBaseY - sproutH * 0.52],
      [sproutBaseX - (11 + p * 3.5) * s, sproutBaseY - sproutH * (0.98 + p * 0.12)],
      [sproutBaseX - (13.5 + p * 4) * s, sproutBaseY - sproutH * (0.48 + p * 0.08)],
      [sproutBaseX - 5 * s, sproutBaseY - sproutH * 0.34],
    ],
    boilFrame,
    27.9,
    amp * 0.7,
    true,
  );
  // Right leaf outline
  strokeWobblyPath(
    ctx,
    [
      [sproutBaseX + 0.8 * s, sproutBaseY - sproutH * 0.68],
      [sproutBaseX + (12 + p * 4) * s, sproutBaseY - sproutH * (1.20 + p * 0.10)],
      [sproutBaseX + (14.5 + p * 4.5) * s, sproutBaseY - sproutH * (0.70 + p * 0.10)],
      [sproutBaseX + 5.5 * s, sproutBaseY - sproutH * 0.48],
    ],
    boilFrame,
    41.7,
    amp * 0.7,
    true,
  );

  // Subtle crimped seed-packet outer contour (slight hand-drawn trapezoid tilt)
  const packetPts: Array<[number, number]> = [
    [cx - pw * 0.49, topY + 0.5 * s],
    [cx, topY - 1.2 * s],
    [cx + pw * 0.50, topY + 1.0 * s],
    [cx + pw * 0.53, cy + 4 * s],
    [cx + pw * 0.49, botY - 0.5 * s],
    [cx, botY + 1.0 * s],
    [cx - pw * 0.50, botY - 0.8 * s],
    [cx - pw * 0.52, cy + 2 * s],
  ];
  strokeWobblyPath(ctx, packetPts, boilFrame, 63.1, amp, true);

  // Top torn fold line across the seed packet
  strokeWobblyPath(
    ctx,
    [
      [cx - pw * 0.49, topY + 8 * s],
      [cx - pw * 0.12, topY + 10.5 * s],
      [cx + pw * 0.18, topY + 8.5 * s],
      [cx + pw * 0.50, topY + 10 * s],
    ],
    boilFrame,
    81.4,
    amp * 0.75,
  );

  // Tiny botanical seed-dot mark inside the packet face
  const markY = cy + 9 * s;
  ctx.strokeStyle = TITLE_COLORS.ink;
  ctx.lineWidth = Math.max(1.5, lw * 0.82);
  strokeWobblyPath(
    ctx,
    [
      [cx - 7 * s, markY + 2 * s],
      [cx, markY - 6 * s],
      [cx + 7 * s, markY + 2 * s],
      [cx, markY + 7 * s],
    ],
    boilFrame,
    99.2,
    amp * 0.65,
    true,
  );
  // Subtle interior dot representing a seed
  ctx.fillStyle = p > 0.08 ? TITLE_COLORS.sproutDark : TITLE_COLORS.ink;
  ctx.beginPath();
  ctx.arc(cx, markY + 1 * s, 1.9 * s, 0, Math.PI * 2);
  ctx.fill();

  // Stationary crisp handwritten all-caps "LOADING" caption (zero line boil on text!)
  ctx.fillStyle = TITLE_COLORS.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.font = `700 ${Math.round(16 * s)}px "Segoe Print", "Ink Free", "Bradley Hand", "Comic Sans MS", ui-monospace, sans-serif`;
  ctx.fillText('L O A D I N G', cx, botY + 14 * s);

  ctx.restore();
}

/**
 * Pure deterministic render function for both live overlay and `/golden` ("Loading White").
 * Draws Stage A (white + boiling seed-packet icon) and Stage B (tilted flat mint-teal wipe).
 */
export function drawLoadingOverlayFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: LoadingFrameOptions,
): void {
  const wp = clamp01(opts.wipeProgress);
  ctx.clearRect(0, 0, w, h);

  if (wp >= 0.999) {
    // Wipe complete — overlay becomes transparent to reveal the live 3D Title Planet scene!
    return;
  }

  // Stage A white ground
  ctx.fillStyle = TITLE_COLORS.whiteBg;
  ctx.fillRect(0, 0, w, h);

  if (opts.showIcon !== false && wp < 0.56) {
    drawSeedPacketAndCaption(ctx, w, h, opts.boilFrame, opts.progress);
  }

  // Stage B: tilted flat mint-teal wipe rising from bottom
  if (wp > 0.001) {
    const eased = wipeProgressCurve(wp);
    const tiltDeg = wipeTiltDegAt(eased, opts.tiltStartDeg ?? TITLE_TIMING.wipeTiltStartDeg);
    const centerY = h * (1 - eased);
    // Positive tiltDeg = higher on left (smaller yLeft), lower on right (larger yRight)
    const dy = Math.tan((tiltDeg * Math.PI) / 180) * (w * 0.5);
    const yLeft = centerY - dy;
    const yRight = centerY + dy;

    ctx.fillStyle = TITLE_COLORS.bgTeal;
    ctx.beginPath();
    ctx.moveTo(-4, yLeft);
    ctx.lineTo(w + 4, yRight);
    ctx.lineTo(w + 4, h + 4);
    ctx.lineTo(-4, h + 4);
    ctx.closePath();
    ctx.fill();
  }
}

export class LoadingOverlay {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas unavailable for LoadingOverlay');
    this.ctx = ctx;
    this.resize(window.innerWidth, window.innerHeight);
  }

  public resize(cssW: number, cssH: number): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, Math.round(cssW));
    this.height = Math.max(1, Math.round(cssH));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  public render(opts: LoadingFrameOptions): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    drawLoadingOverlayFrame(this.ctx, this.width, this.height, opts);
  }

  /** Renders directly to an arbitrary unscaled capture canvas (for /golden & 30 fps recording). */
  public static renderTo(
    dstCanvas: HTMLCanvasElement,
    opts: LoadingFrameOptions,
  ): void {
    const ctx = dstCanvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawLoadingOverlayFrame(ctx, dstCanvas.width, dstCanvas.height, opts);
    ctx.restore();
  }
}
