/**
 * Phase 1D Class-Masked, Multi-Crop Objective Metrics Engine.
 *
 * Instead of comparing mismatched fixed rectangles, we segment BOTH REF and LIVE
 * identically into semantic classes:
 *   - foliage: green-hue pixels in upper/mid screen (or dark bush green anywhere)
 *   - ground:  bright meadow green pixels in lower screen (incl. hue-preserving shadow)
 *   - rock:    warm taupe / olive-beige planar rock & stump pixels
 *
 * For each class, we auto-choose 4 non-overlapping 240x180 crops with highest mask
 * coverage on REF and LIVE independently (paired 1..4 by rank), and compute metrics
 * normalized PER 10,000 MASKED PIXELS (averaged across the 4 crops):
 *   (a) Sobel edge density (>60) per 10k masked px
 *   (b) Small ink marks (gray < mean - 0.55*std, CC area 6..600 px) per 10k masked px
 *   (c) Tonal regions (10-colour k-means, CC >= 8 px) per 10k masked px
 *   (d) Ink-mark size histogram (4 log bins: 6-25, 26-80, 81-220, 221-600) + overlap %
 *   (e) Line width mean & std (px) inside dark ink mask
 *   (f) Palette-coverage overlap % across full class-masked pixels
 *
 * Two-sided pass band: 70%..130% (overshoot is ALSO a FAIL).
 * Distribution overlap pass threshold: >= 70%.
 */

export type MetricClassId = 'foliage' | 'ground' | 'rock';
export type MetricTabId = MetricClassId | 'masonry';

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
  coverage: number;
}

export interface RatioCheck {
  ref: number;
  live: number;
  ratioPct: number;
  pass: boolean;
}

export interface PaletteCluster {
  hex: string;
  rgb: [number, number, number];
  share: number;
}

export interface CropMetricSample {
  rect: CropRect;
  maskedPx: number;
  edgePer10k: number;
  inkPer10k: number;
  tonalPer10k: number;
  areas: number[];
  lineWidths: number[];
}

export interface ClassSideStats {
  crops: CropRect[];
  edgePer10k: number;
  inkPer10k: number;
  tonalPer10k: number;
  lineWidthMean: number;
  lineWidthStd: number;
  sizeHist: [number, number, number, number]; // normalized shares across 4 bins
  palette: PaletteCluster[];
  totalMaskPct: number;
}

export interface ClassMetricsReport {
  classId: MetricClassId;
  applicable: boolean;
  naReason?: string;
  normW: number;
  normH: number;
  ref: ClassSideStats;
  live: ClassSideStats;
  edge: RatioCheck;
  ink: RatioCheck;
  tonal: RatioCheck;
  lineWidthMean: RatioCheck;
  lineWidthStd: RatioCheck;
  histOverlapPct: number;
  histPass: boolean;
  paletteOverlapPct: number;
  paletteThresholdPct: number;
  palettePass: boolean;
  pairCount: number;
  allPass: boolean;
}

export interface MasonryMetricsReport {
  applicable: boolean;
  naReason?: string;
  normW: number;
  normH: number;
  maskPct: number;
  crops: CropRect[];
  edgePer10k: number;
  inkPer10k: number;
  tonalPer10k: number;
  lineWidthMean: number;
  lineWidthStd: number;
  palette: PaletteCluster[];
}

export interface SceneMetricsReport {
  presetId: string;
  normW: number;
  normH: number;
  foliage: ClassMetricsReport;
  ground: ClassMetricsReport;
  rock: ClassMetricsReport;
  masonry: MasonryMetricsReport;
  allPass: boolean;
}

export const HIST_BIN_LABELS = ['6–25', '26–80', '81–220', '221–600'] as const;

export function getNormSizeForRef(refW: number, refH: number): { w: number; h: number } {
  const safeW = Math.max(400, refW || 1600);
  const safeH = Math.max(300, refH || 1000);
  const normW = 1600;
  const normH = Math.max(360, Math.round((normW * safeH) / safeW));
  return { w: normW, h: normH };
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const mx = Math.max(rn, gn, bn);
  const mn = Math.min(rn, gn, bn);
  const d = mx - mn;
  let h = 0;
  if (d > 1e-6) {
    if (mx === rn) h = ((gn - bn) / d) % 6;
    else if (mx === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, mx === 0 ? 0 : d / mx, mx];
}

/** O(N) separable 2-pass binary mask dilation clamped away from sky. */
function dilateMask(
  src: Uint8Array,
  notSky: Uint8Array,
  w: number,
  h: number,
  radius: number,
): Uint8Array {
  if (radius <= 0) return src;
  const horiz = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x < Math.min(radius, w); x++) sum += src[row + x];
    for (let x = 0; x < w; x++) {
      if (x + radius < w) sum += src[row + x + radius];
      if (x - radius - 1 >= 0) sum -= src[row + x - radius - 1];
      horiz[row + x] = sum > 0 ? 1 : 0;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < Math.min(radius, h); y++) sum += horiz[y * w + x];
    for (let y = 0; y < h; y++) {
      if (y + radius < h) sum += horiz[(y + radius) * w + x];
      if (y - radius - 1 >= 0) sum -= horiz[(y - radius - 1) * w + x];
      const idx = y * w + x;
      out[idx] = sum > 0 && notSky[idx] ? 1 : 0;
    }
  }
  return out;
}

export interface ClassMasks {
  foliage: Uint8Array;
  ground: Uint8Array;
  rock: Uint8Array;
}

/** Segments an RGBA frame identically on REF & LIVE into foliage, ground & rock masks. */
export function segmentClasses(img: ImageData): ClassMasks {
  const w = img.width;
  const h = img.height;
  const n = w * h;
  const data = img.data;

  const notSky = new Uint8Array(n);
  const folRaw = new Uint8Array(n);
  const gndRaw = new Uint8Array(n);
  const rckRaw = new Uint8Array(n);

  for (let y = 0; y < h; y++) {
    const yn = y / h;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const si = i * 4;
      const [hue, s, v] = rgbToHsv(data[si], data[si + 1], data[si + 2]);
      const isSky = hue >= 156 && hue <= 200 && v >= 0.58 && s >= 0.16;
      if (isSky) continue;
      notSky[i] = 1;

      const isGreen = hue >= 88 && hue <= 162 && s >= 0.18 && v >= 0.14 && v <= 0.84;
      if (isGreen) {
        const isLowerGround = (yn >= 0.66 && v >= 0.36) || (yn >= 0.54 && v >= 0.50);
        if (isLowerGround) gndRaw[i] = 1;
        else folRaw[i] = 1;
      } else if (hue >= 24 && hue <= 76 && s >= 0.05 && s <= 0.28 && v >= 0.36 && v <= 0.88) {
        rckRaw[i] = 1;
      }
    }
  }

  return {
    foliage: dilateMask(folRaw, notSky, w, h, 4),
    ground: dilateMask(gndRaw, notSky, w, h, 4),
    rock: dilateMask(rckRaw, notSky, w, h, 3),
  };
}

function rectIoU(a: CropRect, b: CropRect): number {
  const ix0 = Math.max(a.x, b.x);
  const iy0 = Math.max(a.y, b.y);
  const ix1 = Math.min(a.x + a.w, b.x + b.w);
  const iy1 = Math.min(a.y + a.h, b.y + b.h);
  if (ix1 <= ix0 || iy1 <= iy0) return 0;
  const inter = (ix1 - ix0) * (iy1 - iy0);
  const uni = a.w * a.h + b.w * b.h - inter;
  return uni > 0 ? inter / uni : 0;
}

/** Auto-picks up to `count` non-overlapping high-coverage windows using an integral image. */
export function selectClassCrops(
  mask: Uint8Array,
  w: number,
  h: number,
  cropW = 240,
  cropH = 180,
  count = 4,
): CropRect[] {
  const iw = w + 1;
  const integral = new Int32Array(iw * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    const mRow = (y - 1) * w;
    const iRow = y * iw;
    const pRow = (y - 1) * iw;
    for (let x = 1; x <= w; x++) {
      rowSum += mask[mRow + x - 1];
      integral[iRow + x] = integral[pRow + x] + rowSum;
    }
  }

  const cw = Math.min(cropW, w);
  const ch = Math.min(cropH, h);
  const area = cw * ch;
  const cands: CropRect[] = [];
  const stepX = 60;
  const stepY = 45;

  for (let y = 0; y <= h - ch; y += stepY) {
    for (let x = 0; x <= w - cw; x += stepX) {
      const sum =
        integral[(y + ch) * iw + (x + cw)] -
        integral[y * iw + (x + cw)] -
        integral[(y + ch) * iw + x] +
        integral[y * iw + x];
      const coverage = sum / area;
      if (coverage >= 0.08) {
        cands.push({ x, y, w: cw, h: ch, coverage });
      }
    }
  }
  cands.sort((a, b) => b.coverage - a.coverage);

  const pickWithMinCov = (minCov: number, maxIoU: number): CropRect[] => {
    const out: CropRect[] = [];
    for (const c of cands) {
      if (c.coverage < minCov) continue;
      if (out.some((o) => rectIoU(o, c) > maxIoU)) continue;
      out.push(c);
      if (out.length >= count) break;
    }
    return out;
  };

  let picked = pickWithMinCov(0.22, 0.18);
  if (picked.length < count) picked = pickWithMinCov(0.12, 0.25);
  if (picked.length < count) picked = pickWithMinCov(0.08, 0.35);
  return picked;
}

function runFarthestKMeans(
  rgb: Uint8Array,
  count: number,
  kTarget = 10,
  iters = 8,
): { labels: Uint8Array; centroids: Array<[number, number, number]>; counts: Int32Array } {
  const K = Math.min(kTarget, Math.max(1, count));
  const centroids: Array<[number, number, number]> = [[rgb[0], rgb[1], rgb[2]]];
  const minD = new Float64Array(count).fill(1e18);
  const stride = Math.max(1, Math.floor(count / 2400));

  for (let k = 1; k < K; k++) {
    const prev = centroids[k - 1];
    let bestI = 0;
    let bestV = -1;
    for (let i = 0; i < count; i += stride) {
      const dr = rgb[i * 3] - prev[0];
      const dg = rgb[i * 3 + 1] - prev[1];
      const db = rgb[i * 3 + 2] - prev[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < minD[i]) minD[i] = d;
      if (minD[i] > bestV) {
        bestV = minD[i];
        bestI = i;
      }
    }
    centroids.push([rgb[bestI * 3], rgb[bestI * 3 + 1], rgb[bestI * 3 + 2]]);
  }

  const labels = new Uint8Array(count);
  const counts = new Int32Array(K);
  for (let it = 0; it < iters; it++) {
    const sr = new Float64Array(K);
    const sg = new Float64Array(K);
    const sb = new Float64Array(K);
    counts.fill(0);
    for (let i = 0; i < count; i++) {
      const r = rgb[i * 3];
      const g = rgb[i * 3 + 1];
      const b = rgb[i * 3 + 2];
      let best = 0;
      let bd = 1e18;
      for (let k = 0; k < K; k++) {
        const dr = r - centroids[k][0];
        const dg = g - centroids[k][1];
        const db = b - centroids[k][2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bd) {
          bd = d;
          best = k;
        }
      }
      labels[i] = best;
      sr[best] += r;
      sg[best] += g;
      sb[best] += b;
      counts[best]++;
    }
    for (let k = 0; k < K; k++) {
      if (counts[k] > 0) {
        centroids[k][0] = sr[k] / counts[k];
        centroids[k][1] = sg[k] / counts[k];
        centroids[k][2] = sb[k] / counts[k];
      }
    }
  }
  return { labels, centroids, counts };
}

function measureMaskedCrop(img: ImageData, fullMask: Uint8Array, rect: CropRect): CropMetricSample {
  const fw = img.width;
  const cw = rect.w;
  const ch = rect.h;
  const n = cw * ch;
  const data = img.data;

  const gray = new Float32Array(n);
  const mask = new Uint8Array(n);
  const mRgbIndices: number[] = [];
  let sum = 0;
  let maskedPx = 0;

  for (let y = 0; y < ch; y++) {
    const srcRow = (rect.y + y) * fw + rect.x;
    const dstRow = y * cw;
    for (let x = 0; x < cw; x++) {
      const si = srcRow + x;
      const di = dstRow + x;
      const p4 = si * 4;
      const l = 0.299 * data[p4] + 0.587 * data[p4 + 1] + 0.114 * data[p4 + 2];
      gray[di] = l;
      if (fullMask[si]) {
        mask[di] = 1;
        maskedPx++;
        sum += l;
        mRgbIndices.push(di);
      }
    }
  }

  if (maskedPx < 200) {
    return {
      rect,
      maskedPx,
      edgePer10k: 0,
      inkPer10k: 0,
      tonalPer10k: 0,
      areas: [],
      lineWidths: [],
    };
  }

  const mean = sum / maskedPx;
  let varSum = 0;
  for (let i = 0; i < mRgbIndices.length; i++) {
    const d = gray[mRgbIndices[i]] - mean;
    varSum += d * d;
  }
  const std = Math.sqrt(varSum / maskedPx);

  // (a) Sobel magnitude > 60 over masked interior pixels
  let edgeCount = 0;
  for (let y = 1; y < ch - 1; y++) {
    const row = y * cw;
    for (let x = 1; x < cw - 1; x++) {
      const i = row + x;
      if (!mask[i]) continue;
      const gx =
        -gray[i - cw - 1] +
        gray[i - cw + 1] -
        2 * gray[i - 1] +
        2 * gray[i + 1] -
        gray[i + cw - 1] +
        gray[i + cw + 1];
      const gy =
        -gray[i - cw - 1] -
        2 * gray[i - cw] -
        gray[i - cw + 1] +
        gray[i + cw - 1] +
        2 * gray[i + cw] +
        gray[i + cw + 1];
      if (Math.hypot(gx, gy) > 60) edgeCount++;
    }
  }

  // (b) Dark ink mask & connected components (area 6..600 px) inside class mask
  const darkThresh = mean - 0.55 * std;
  const dark = new Uint8Array(n);
  for (let i = 0; i < mRgbIndices.length; i++) {
    const idx = mRgbIndices[i];
    if (gray[idx] < darkThresh) dark[idx] = 1;
  }

  const vis = new Uint8Array(n);
  const stack = new Int32Array(n);
  const areas: number[] = [];
  let inkMarks = 0;

  for (let i = 0; i < mRgbIndices.length; i++) {
    const start = mRgbIndices[i];
    if (!dark[start] || vis[start]) continue;
    let sp = 0;
    let area = 0;
    stack[sp++] = start;
    vis[start] = 1;
    while (sp > 0) {
      const cur = stack[--sp];
      area++;
      const x = cur % cw;
      const y = (cur - x) / cw;
      if (x > 0 && dark[cur - 1] && !vis[cur - 1]) {
        vis[cur - 1] = 1;
        stack[sp++] = cur - 1;
      }
      if (x < cw - 1 && dark[cur + 1] && !vis[cur + 1]) {
        vis[cur + 1] = 1;
        stack[sp++] = cur + 1;
      }
      if (y > 0 && dark[cur - cw] && !vis[cur - cw]) {
        vis[cur - cw] = 1;
        stack[sp++] = cur - cw;
      }
      if (y < ch - 1 && dark[cur + cw] && !vis[cur + cw]) {
        vis[cur + cw] = 1;
        stack[sp++] = cur + cw;
      }
    }
    if (area >= 6 && area <= 600) {
      inkMarks++;
      areas.push(area);
    }
  }

  // (e) Line-width sampling on dark ink mask: min(horizRun, vertRun) clamped 1..12 px
  const lineWidths: number[] = [];
  const stepLW = Math.max(1, Math.floor(mRgbIndices.length / 4500));
  for (let i = 0; i < mRgbIndices.length; i += stepLW) {
    const idx = mRgbIndices[i];
    if (!dark[idx]) continue;
    const x = idx % cw;
    const y = (idx - x) / cw;
    let hx = 1;
    for (let k = x - 1; k >= Math.max(0, x - 12) && dark[y * cw + k]; k--) hx++;
    for (let k = x + 1; k < Math.min(cw, x + 13) && dark[y * cw + k]; k++) hx++;
    let vy = 1;
    for (let k = y - 1; k >= Math.max(0, y - 12) && dark[k * cw + x]; k--) vy++;
    for (let k = y + 1; k < Math.min(ch, y + 13) && dark[k * cw + x]; k++) vy++;
    const lw = Math.min(hx, vy);
    if (lw >= 1 && lw <= 10) lineWidths.push(lw);
  }

  // (c) Deterministic 10-colour k-means on masked pixels only
  const mRgb = new Uint8Array(mRgbIndices.length * 3);
  for (let i = 0; i < mRgbIndices.length; i++) {
    const di = mRgbIndices[i];
    const x = di % cw;
    const y = (di - x) / cw;
    const si = ((rect.y + y) * fw + (rect.x + x)) * 4;
    mRgb[i * 3] = data[si];
    mRgb[i * 3 + 1] = data[si + 1];
    mRgb[i * 3 + 2] = data[si + 2];
  }
  const { labels } = runFarthestKMeans(mRgb, mRgbIndices.length, 10, 7);
  const labelGrid = new Int8Array(n).fill(-1);
  for (let i = 0; i < mRgbIndices.length; i++) labelGrid[mRgbIndices[i]] = labels[i];

  vis.fill(0);
  let tonalRegions = 0;
  for (let i = 0; i < mRgbIndices.length; i++) {
    const start = mRgbIndices[i];
    if (vis[start]) continue;
    const lbl = labelGrid[start];
    let sp = 0;
    let area = 0;
    stack[sp++] = start;
    vis[start] = 1;
    while (sp > 0) {
      const cur = stack[--sp];
      area++;
      const x = cur % cw;
      const y = (cur - x) / cw;
      if (x > 0 && !vis[cur - 1] && labelGrid[cur - 1] === lbl) {
        vis[cur - 1] = 1;
        stack[sp++] = cur - 1;
      }
      if (x < cw - 1 && !vis[cur + 1] && labelGrid[cur + 1] === lbl) {
        vis[cur + 1] = 1;
        stack[sp++] = cur + 1;
      }
      if (y > 0 && !vis[cur - cw] && labelGrid[cur - cw] === lbl) {
        vis[cur - cw] = 1;
        stack[sp++] = cur - cw;
      }
      if (y < ch - 1 && !vis[cur + cw] && labelGrid[cur + cw] === lbl) {
        vis[cur + cw] = 1;
        stack[sp++] = cur + cw;
      }
    }
    if (area >= 8) tonalRegions++;
  }

  const normFactor = 10000 / maskedPx;
  return {
    rect,
    maskedPx,
    edgePer10k: edgeCount * normFactor,
    inkPer10k: inkMarks * normFactor,
    tonalPer10k: tonalRegions * normFactor,
    areas,
    lineWidths,
  };
}

function buildClassPalette(img: ImageData, mask: Uint8Array): PaletteCluster[] {
  const data = img.data;
  const n = img.width * img.height;
  const sampled: number[] = [];
  const stride = 7;
  for (let i = 0; i < n; i += stride) {
    if (!mask[i]) continue;
    const p4 = i * 4;
    sampled.push(data[p4], data[p4 + 1], data[p4 + 2]);
  }
  const count = sampled.length / 3;
  if (count < 20) return [];
  const buf = new Uint8Array(sampled);
  const { centroids, counts } = runFarthestKMeans(buf, count, 10, 8);
  const clusters: PaletteCluster[] = [];
  for (let k = 0; k < centroids.length; k++) {
    if (counts[k] === 0) continue;
    const rgb: [number, number, number] = [
      Math.round(centroids[k][0]),
      Math.round(centroids[k][1]),
      Math.round(centroids[k][2]),
    ];
    clusters.push({
      hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
      rgb,
      share: counts[k] / count,
    });
  }
  return clusters.sort((a, b) => b.share - a.share);
}

function computePaletteOverlapPct(refPal: PaletteCluster[], livePal: PaletteCluster[]): number {
  if (!refPal.length || !livePal.length) return 0;
  const refRem = refPal.map((c) => c.share);
  const liveRem = livePal.map((c) => c.share);

  // Sort all cluster pairs by RGB distance ascending and greedily transfer shared coverage
  const pairs: Array<{ i: number; j: number; d: number }> = [];
  for (let i = 0; i < refPal.length; i++) {
    for (let j = 0; j < livePal.length; j++) {
      const a = refPal[i].rgb;
      const b = livePal[j].rgb;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d <= 62) pairs.push({ i, j, d });
    }
  }
  pairs.sort((p, q) => p.d - q.d);

  let overlap = 0;
  for (const p of pairs) {
    const avail = Math.min(refRem[p.i], liveRem[p.j]);
    if (avail <= 0) continue;
    const weight = Math.max(0, 1 - p.d / 95);
    overlap += avail * weight;
    refRem[p.i] -= avail;
    liveRem[p.j] -= avail;
  }
  return Math.round(Math.min(1, overlap) * 100);
}

function buildSizeHist(areas: number[]): [number, number, number, number] {
  const bins: [number, number, number, number] = [0, 0, 0, 0];
  for (const a of areas) {
    if (a <= 25) bins[0]++;
    else if (a <= 80) bins[1]++;
    else if (a <= 220) bins[2]++;
    else bins[3]++;
  }
  const tot = Math.max(1, areas.length);
  return [bins[0] / tot, bins[1] / tot, bins[2] / tot, bins[3] / tot];
}

function meanAndStd(vals: number[]): { mean: number; std: number } {
  if (!vals.length) return { mean: 0, std: 0 };
  let s = 0;
  for (const v of vals) s += v;
  const mean = s / vals.length;
  let vs = 0;
  for (const v of vals) {
    const d = v - mean;
    vs += d * d;
  }
  return { mean, std: Math.sqrt(vs / vals.length) };
}

function checkRatio(live: number, ref: number, digits = 1): RatioCheck {
  const rVal = Number(ref.toFixed(digits));
  const lVal = Number(live.toFixed(digits));
  const denom = Math.max(ref, 0.001);
  const ratioPct = Math.round((live / denom) * 100);
  return {
    ref: rVal,
    live: lVal,
    ratioPct,
    pass: ratioPct >= 70 && ratioPct <= 130,
  };
}

function summarizeSide(
  img: ImageData,
  mask: Uint8Array,
  crops: CropRect[],
): ClassSideStats {
  const samples = crops.map((c) => measureMaskedCrop(img, mask, c)).filter((s) => s.maskedPx >= 200);
  const mCount = Math.max(1, samples.length);
  const edgePer10k = samples.reduce((a, b) => a + b.edgePer10k, 0) / mCount;
  const inkPer10k = samples.reduce((a, b) => a + b.inkPer10k, 0) / mCount;
  const tonalPer10k = samples.reduce((a, b) => a + b.tonalPer10k, 0) / mCount;

  const allAreas: number[] = [];
  const allLW: number[] = [];
  for (const s of samples) {
    allAreas.push(...s.areas);
    allLW.push(...s.lineWidths);
  }
  const lw = meanAndStd(allLW);

  let maskSum = 0;
  for (let i = 0; i < mask.length; i++) maskSum += mask[i];

  return {
    crops: samples.map((s) => s.rect),
    edgePer10k,
    inkPer10k,
    tonalPer10k,
    lineWidthMean: lw.mean,
    lineWidthStd: lw.std,
    sizeHist: buildSizeHist(allAreas),
    palette: buildClassPalette(img, mask),
    totalMaskPct: Number(((maskSum / mask.length) * 100).toFixed(1)),
  };
}

export const MIN_CLASS_MASK_PCT = 8.0;

function computeMaskPct(mask: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < mask.length; i++) sum += mask[i];
  return Number(((sum / Math.max(1, mask.length)) * 100).toFixed(1));
}

export function evaluateClassMetrics(
  classId: MetricClassId,
  refImg: ImageData,
  refMask: Uint8Array,
  liveImg: ImageData,
  liveMask: Uint8Array,
): ClassMetricsReport {
  const w = refImg.width;
  const h = refImg.height;
  const refMaskPct = computeMaskPct(refMask);
  const liveMaskPct = computeMaskPct(liveMask);
  const paletteThresholdPct = classId === 'rock' ? 80 : 70;

  if (refMaskPct < MIN_CLASS_MASK_PCT || liveMaskPct < MIN_CLASS_MASK_PCT) {
    const emptySide = (pct: number): ClassSideStats => ({
      crops: [],
      edgePer10k: 0,
      inkPer10k: 0,
      tonalPer10k: 0,
      lineWidthMean: 0,
      lineWidthStd: 0,
      sizeHist: [0, 0, 0, 0],
      palette: [],
      totalMaskPct: pct,
    });
    const zeroCheck: RatioCheck = { ref: 0, live: 0, ratioPct: 0, pass: true };
    const naReason =
      classId === 'rock'
        ? `N/A (add or enlarge rocks in this scene) — REF ${refMaskPct.toFixed(1)}% / LIVE ${liveMaskPct.toFixed(1)}%`
        : `N/A (${classId} mask < 8%: REF ${refMaskPct.toFixed(1)}% / LIVE ${liveMaskPct.toFixed(1)}%)`;
    return {
      classId,
      applicable: false,
      naReason,
      normW: w,
      normH: h,
      ref: emptySide(refMaskPct),
      live: emptySide(liveMaskPct),
      edge: zeroCheck,
      ink: zeroCheck,
      tonal: zeroCheck,
      lineWidthMean: zeroCheck,
      lineWidthStd: zeroCheck,
      histOverlapPct: 0,
      histPass: true,
      paletteOverlapPct: 0,
      paletteThresholdPct,
      palettePass: true,
      pairCount: 0,
      allPass: true,
    };
  }

  const refCrops = selectClassCrops(refMask, w, h, 240, 180, 4);
  const liveCrops = selectClassCrops(liveMask, w, h, 240, 180, 4);
  const pairCount = Math.min(refCrops.length, liveCrops.length);

  const ref = summarizeSide(refImg, refMask, refCrops.slice(0, pairCount));
  const live = summarizeSide(liveImg, liveMask, liveCrops.slice(0, pairCount));

  const edge = checkRatio(live.edgePer10k, ref.edgePer10k, 0);
  const ink = checkRatio(live.inkPer10k, ref.inkPer10k, 1);
  const tonal = checkRatio(live.tonalPer10k, ref.tonalPer10k, 1);
  const lineWidthMean = checkRatio(live.lineWidthMean, ref.lineWidthMean, 2);
  const lineWidthStd = checkRatio(live.lineWidthStd, ref.lineWidthStd, 2);

  let histInter = 0;
  for (let i = 0; i < 4; i++) histInter += Math.min(ref.sizeHist[i], live.sizeHist[i]);
  const histOverlapPct = Math.round(histInter * 100);
  const histPass = histOverlapPct >= 70;

  const paletteOverlapPct = computePaletteOverlapPct(ref.palette, live.palette);
  const palettePass = paletteOverlapPct >= paletteThresholdPct;

  const hasEnough = pairCount >= 2;
  const allPass =
    hasEnough &&
    edge.pass &&
    ink.pass &&
    tonal.pass &&
    lineWidthMean.pass &&
    lineWidthStd.pass &&
    histPass &&
    palettePass;

  return {
    classId,
    applicable: true,
    normW: w,
    normH: h,
    ref,
    live,
    edge,
    ink,
    tonal,
    lineWidthMean,
    lineWidthStd,
    histOverlapPct,
    histPass,
    paletteOverlapPct,
    paletteThresholdPct,
    palettePass,
    pairCount,
    allPass,
  };
}

/** LIVE-only masonry audit (reference has no stone walls; judged by eye + LW + palette). */
export function evaluateMasonryMetrics(
  liveImg: ImageData,
  liveMasonryMask: Uint8Array,
): MasonryMetricsReport {
  const w = liveImg.width;
  const h = liveImg.height;
  const maskPct = computeMaskPct(liveMasonryMask);
  if (maskPct < 3.0) {
    return {
      applicable: false,
      naReason: `N/A (no stone wall or masonry in this scene — ${maskPct.toFixed(1)}%)`,
      normW: w,
      normH: h,
      maskPct,
      crops: [],
      edgePer10k: 0,
      inkPer10k: 0,
      tonalPer10k: 0,
      lineWidthMean: 0,
      lineWidthStd: 0,
      palette: [],
    };
  }
  const crops = selectClassCrops(liveMasonryMask, w, h, 240, 180, 4);
  const stats = summarizeSide(liveImg, liveMasonryMask, crops);
  return {
    applicable: true,
    normW: w,
    normH: h,
    maskPct,
    crops: stats.crops,
    edgePer10k: Number(stats.edgePer10k.toFixed(0)),
    inkPer10k: Number(stats.inkPer10k.toFixed(1)),
    tonalPer10k: Number(stats.tonalPer10k.toFixed(1)),
    lineWidthMean: Number(stats.lineWidthMean.toFixed(2)),
    lineWidthStd: Number(stats.lineWidthStd.toFixed(2)),
    palette: stats.palette,
  };
}
