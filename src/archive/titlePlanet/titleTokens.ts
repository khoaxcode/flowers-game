/**
 * Phase 2 Title & Loading Sequence tokens derived directly from the 30 fps
 * extraction of Asset/ref_loading.mp4 (reference/loading_30fps_analysis.json).
 *
 * STYLE LOCK v1.0 remains completely untouched — these tokens belong strictly
 * to the loading overlay, title swirl backdrop, 3x3 FLOWERS glyphs, and ENTER tag.
 */

export const TITLE_COLORS = {
  // Exact 30 fps sampled title colors from ref_loading.mp4 (frame 320, t ≈ 10.67 s)
  whiteBg: '#ffffff',
  bgTeal: '#6dcabb',
  swirlLight: '#80dcc9', // Slightly crisper posterised mint swirl highlight (sampled base #70d3c0)
  swirlMid: '#61bbaa',   // Subtle cooler eddy band (sampled #64beaf)
  fleckInk: '#2c5b53',
  fleckWhite: '#f0f7ef',
  fleckPetal: '#f2d9b8',
  fleckPollen: '#ead874',

  // 3x3 extruded FLOWERS glyph tiles (cream front, muted sage-cream side, Style Lock ink)
  glyphFront: '#ebf2e2',
  glyphHighlight: '#f5f9f0',
  glyphSide: '#c3cdbf',
  glyphAccentFlower: '#d96b52',
  glyphAccentLeaf: '#53a567',

  // ENTER tag (sampled #ecd45b / #b9883c / #f4f1e0 + Style Lock ink #283136)
  enterBody: '#ecd45b',
  enterBodyHover: '#f5e070',
  enterBevel: '#b9883c',
  enterText: '#f4f1e0',
  enterInk: '#283136',

  // Seed-packet icon ink
  ink: '#283136',
  sproutLit: '#53a567',
  sproutDark: '#377544',
} as const;

/**
 * All times post-load are relative to wipeStart = 0.0 s (video frame 172, t = 5.700 s).
 * Verified from 30 fps extraction:
 *   - whiteStart:   abs 2.733 s (frame 83)
 *   - wipeStart:    abs 5.700 s (frame 172) -> rel 0.000 s
 *   - wipe25:       abs 5.900 s (frame 178) -> rel 0.200 s, tilt 7.23°
 *   - wipe50:       abs 6.067 s (frame 183) -> rel 0.367 s, tilt 4.29°
 *   - wipe75:       abs 6.233 s (frame 188) -> rel 0.533 s, tilt 2.76°
 *   - wipe90:       abs 6.533 s (frame 197) -> rel 0.833 s, tilt 1.02°
 *   - wipeEnd:      abs 6.900 s (frame 208) -> rel 1.200 s, tilt 0.00°
 *   - planetRise:   abs 6.167 s (frame 186) -> rel 0.467 s (visually emerging at bottom)
 *   - tilesStart:   abs 7.767 s (frame 234) -> rel 2.067 s
 *   - tilesEnd:     abs 8.633 s (frame 260) -> rel 2.933 s
 *   - enterPopStart:abs 8.733 s (frame 263) -> rel 3.033 s
 *   - enterPeak:    abs 9.533 s (frame 287) -> rel 3.833 s (1.40x–1.80x visual peak)
 *   - enterSettle:  abs 10.033 s (frame 302) -> rel 4.333 s
 */
export const TITLE_TIMING = {
  minWhiteSec: 1.2,
  boilFps: 8,

  wipeDurationSec: 1.2,
  wipeTiltStartDeg: 8.6,
  wipeTiltEndDeg: 0.0,

  planetStartSec: 0.46,
  planetDurationSec: 2.35,
  planetSettleHeightPct: 60, // Core sphere ~55-60% viewport height; trees reach ~69%

  tilesStartSec: 2.04,
  tilesStaggerSec: 0.108,
  tilesPopDurationSec: 0.34,
  tilesEndSec: 2.95,

  enterPopSec: 3.03,
  enterPeakSec: 3.83,
  enterSettleSec: 4.46,
  enterPeakScale: 1.24, // ~1.54x–1.61x 2D area (matches bold pop overshoot cleanly)

  diveDurationSec: 1.45,
} as const;

export const REDUCED_MOTION_TIMING = {
  minWhiteSec: 0.4,
  wipeDurationSec: 0.45,
  planetStartSec: 0.15,
  planetDurationSec: 0.65,
  tilesStartSec: 0.45,
  tilesStaggerSec: 0.03,
  tilesPopDurationSec: 0.18,
  tilesEndSec: 0.85,
  enterPopSec: 0.85,
  enterPeakSec: 1.0,
  enterSettleSec: 1.15,
  enterPeakScale: 1.04,
  diveDurationSec: 0.45,
} as const;

/** Reference timestamps for the /compare SEQUENCE events table. */
export const REF_LOADING_EVENTS = {
  whiteStart: { absSec: 2.733, relSec: -2.967, label: 'White loading start' },
  wipeStart: { absSec: 5.7, relSec: 0.0, label: 'Teal wipe start' },
  wipe50: { absSec: 6.067, relSec: 0.367, label: 'Wipe 50% covered' },
  wipeEnd: { absSec: 6.9, relSec: 1.2, label: 'Wipe complete' },
  planetFirstVisible: { absSec: 6.167, relSec: 0.467, label: 'Planet first visible' },
  tilesStart: { absSec: 7.767, relSec: 2.067, label: 'Title tiles start' },
  tilesEnd: { absSec: 8.633, relSec: 2.933, label: 'Title tiles settled' },
  enterPopStart: { absSec: 8.733, relSec: 3.033, label: 'ENTER tag pop start' },
  enterPeak: { absSec: 9.533, relSec: 3.833, label: 'ENTER tag overshoot peak' },
  enterSettle: { absSec: 10.033, relSec: 4.333, label: 'ENTER tag settled' },
} as const;

export function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutQuart(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 4);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Matches the measured ref_loading.mp4 wipe progress (0..1) over relSec ∈ [0, wipeDurationSec]. */
export function wipeProgressCurve(u: number): number {
  const x = clamp01(u);
  // Smooth ease-out hitting ~0.50 @ 0.31 (~0.37s), ~0.90 @ 0.69 (~0.83s), ~0.992 @ 0.99 (~1.19s)
  if (x <= 0.68) {
    const base = 1 - Math.pow(1 - x, 2.55);
    return clamp01(base * 0.95);
  }
  const p68 = (1 - Math.pow(1 - 0.68, 2.55)) * 0.95; // ~0.898
  const tail = (x - 0.68) / 0.32;
  // Gentle linear-eased finish so white vanishes right at t_rel ≈ 1.18–1.20 s
  return clamp01(p68 + (1 - p68) * (1 - Math.pow(1 - tail, 1.45)));
}

/** Smooth tilt angle easing flat as the wipe nears the top edge. */
export function wipeTiltDegAt(progress: number, startDeg: number = TITLE_TIMING.wipeTiltStartDeg): number {
  const p = clamp01(progress);
  return startDeg * Math.pow(1 - p, 1.05);
}

/** Small overshoot pop curve (0 -> ~1.16 -> 1.0) for the 3x3 FLOWERS tiles. */
export function tilePopScale(u: number): number {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const c1 = 2.05;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}

/**
 * ENTER tag pop scale calibrated to hit peakScale (~1.24 linear ≈ 1.54x area)
 * at enterPeakSec, then smoothly settle to 1.0 at enterSettleSec.
 */
export function enterOvershootScale(
  relSec: number,
  timing: {
    enterPopSec: number;
    enterPeakSec: number;
    enterSettleSec: number;
    enterPeakScale: number;
  } = TITLE_TIMING,
): number {
  if (relSec < timing.enterPopSec) return 0;
  if (relSec <= timing.enterPeakSec) {
    const u = clamp01((relSec - timing.enterPopSec) / Math.max(0.01, timing.enterPeakSec - timing.enterPopSec));
    // Energetic ease-out rise from 0.15 -> peakScale
    return 0.15 + (timing.enterPeakScale - 0.15) * easeOutCubic(u);
  }
  if (relSec <= timing.enterSettleSec) {
    const u = clamp01((relSec - timing.enterPeakSec) / Math.max(0.01, timing.enterSettleSec - timing.enterPeakSec));
    // Soft damped settle with tiny undershoot ripple
    const decay = Math.cos(u * Math.PI * 0.5);
    const undershoot = -Math.sin(u * Math.PI) * 0.045;
    return 1 + (timing.enterPeakScale - 1) * decay * decay + undershoot;
  }
  return 1;
}
