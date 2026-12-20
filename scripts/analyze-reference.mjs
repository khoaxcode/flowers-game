import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import ffmpegPath from 'ffmpeg-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const framesRoot = path.join(rootDir, 'reference', 'frames');
const sheetsDir = path.join(framesRoot, 'sheets');
const outJsonPath = path.join(rootDir, 'reference', 'analysis.json');

function loadPng(filePath) {
  const buf = fs.readFileSync(filePath);
  return PNG.sync.read(buf);
}

function rgbToHex(r, g, b) {
  const to = (v) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h, s, v };
}

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function kMeans(samples, k, iterations = 18, seed = 42) {
  if (samples.length === 0) return [];
  const rand = seededRand(seed);
  const centers = [];
  // k-means++ deterministic seeding
  centers.push([...samples[Math.floor(rand() * samples.length)]]);
  while (centers.length < k) {
    let total = 0;
    const dists = new Float64Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      let best = Infinity;
      const p = samples[i];
      for (const c of centers) {
        const dr = p[0] - c[0];
        const dg = p[1] - c[1];
        const db = p[2] - c[2];
        const d2 = dr * dr + dg * dg + db * db;
        if (d2 < best) best = d2;
      }
      dists[i] = best;
      total += best;
    }
    if (total === 0) {
      centers.push([...samples[Math.floor(rand() * samples.length)]]);
      continue;
    }
    let pick = rand() * total;
    let idx = 0;
    for (; idx < samples.length - 1; idx++) {
      pick -= dists[idx];
      if (pick <= 0) break;
    }
    centers.push([...samples[idx]]);
  }

  const counts = new Int32Array(k);
  const sums = Array.from({ length: k }, () => [0, 0, 0]);
  for (let it = 0; it < iterations; it++) {
    counts.fill(0);
    for (let j = 0; j < k; j++) {
      sums[j][0] = 0;
      sums[j][1] = 0;
      sums[j][2] = 0;
    }
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let bestIdx = 0;
      let bestD = Infinity;
      for (let j = 0; j < k; j++) {
        const c = centers[j];
        const dr = p[0] - c[0];
        const dg = p[1] - c[1];
        const db = p[2] - c[2];
        const d2 = dr * dr + dg * dg + db * db;
        if (d2 < bestD) {
          bestD = d2;
          bestIdx = j;
        }
      }
      counts[bestIdx]++;
      sums[bestIdx][0] += p[0];
      sums[bestIdx][1] += p[1];
      sums[bestIdx][2] += p[2];
    }
    for (let j = 0; j < k; j++) {
      if (counts[j] > 0) {
        centers[j][0] = sums[j][0] / counts[j];
        centers[j][1] = sums[j][1] / counts[j];
        centers[j][2] = sums[j][2] / counts[j];
      }
    }
  }

  return centers
    .map((c, j) => {
      const hsv = rgbToHsv(c[0], c[1], c[2]);
      return {
        hex: rgbToHex(c[0], c[1], c[2]),
        rgb: [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])],
        hsv: { h: Math.round(hsv.h), s: Number(hsv.s.toFixed(3)), v: Number(hsv.v.toFixed(3)) },
        luma: Math.round(luma(c[0], c[1], c[2])),
        share: Number((counts[j] / samples.length).toFixed(4)),
        count: counts[j],
      };
    })
    .filter((c) => c.count > 0)
    .sort((a, b) => b.share - a.share);
}

function samplePixels(png, opts = {}) {
  const {
    x0 = 0,
    y0 = 0,
    x1 = png.width,
    y1 = png.height,
    step = 4,
    predicate = null,
  } = opts;
  const out = [];
  for (let y = Math.floor(y0); y < Math.min(png.height, Math.floor(y1)); y += step) {
    for (let x = Math.floor(x0); x < Math.min(png.width, Math.floor(x1)); x += step) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      if (!predicate || predicate(r, g, b, x, y)) {
        out.push([r, g, b]);
      }
    }
  }
  return out;
}

function isSkyTeal(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  return h >= 148 && h <= 190 && s >= 0.25 && s <= 0.65 && v >= 0.62;
}

function isLoadingTeal(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  return h >= 152 && h <= 198 && s >= 0.20 && v >= 0.50;
}

function isWhitePixel(r, g, b) {
  return r >= 235 && g >= 235 && b >= 235 && Math.abs(r - g) < 16 && Math.abs(g - b) < 16;
}

function isInkPixel(r, g, b) {
  const l = luma(r, g, b);
  return l < 72 && Math.max(r, g, b) - Math.min(r, g, b) < 42;
}

function isMustardEnter(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  return h >= 32 && h <= 58 && s >= 0.45 && v >= 0.65;
}

function isCoralRedTag(r, g, b) {
  const { h, s, v } = rgbToHsv(r, g, b);
  return (h <= 22 || h >= 342) && s >= 0.48 && v >= 0.60;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.max(0, Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

function analyzeDarkestAndInk(png) {
  const lumas = [];
  let nearBlackCount = 0;
  let total = 0;
  const inkRgb = [];
  for (let y = 0; y < png.height; y += 2) {
    for (let x = 0; x < png.width; x += 2) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      const l = luma(r, g, b);
      lumas.push(l);
      if (Math.max(r, g, b) < 15) nearBlackCount++;
      if (isInkPixel(r, g, b)) inkRgb.push([r, g, b]);
      total++;
    }
  }
  lumas.sort((a, b) => a - b);
  const inkClusters = kMeans(inkRgb.slice(0, 12000), 3, 14, 7);
  return {
    totalSampled: total,
    nearBlackPct: Number(((nearBlackCount / total) * 100).toFixed(4)),
    lumaP005: Number(percentile(lumas, 0.005).toFixed(1)),
    lumaP01: Number(percentile(lumas, 0.01).toFixed(1)),
    lumaP02: Number(percentile(lumas, 0.02).toFixed(1)),
    lumaP05: Number(percentile(lumas, 0.05).toFixed(1)),
    inkSharePct: Number(((inkRgb.length / total) * 100).toFixed(2)),
    inkClusters,
  };
}

function analyzeSaturationBudget(png, excludeSky = false) {
  let muted = 0;
  let mid = 0;
  let accent = 0;
  let total = 0;
  for (let y = 0; y < png.height; y += 3) {
    for (let x = 0; x < png.width; x += 3) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      if (excludeSky && isSkyTeal(r, g, b)) continue;
      const { s } = rgbToHsv(r, g, b);
      if (s < 0.35) muted++;
      else if (s < 0.50) mid++;
      else accent++;
      total++;
    }
  }
  if (total === 0) return { mutedPct: 0, midPct: 0, accentPct: 0, total: 0 };
  return {
    mutedPct: Number(((muted / total) * 100).toFixed(2)),
    midPct: Number(((mid / total) * 100).toFixed(2)),
    accentPct: Number(((accent / total) * 100).toFixed(2)),
    total,
  };
}

function measureInkRuns(png) {
  const runs = [];
  const rowStep = Math.max(2, Math.floor(png.height / 180));
  for (let y = 0; y < png.height; y += rowStep) {
    let len = 0;
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      if (isInkPixel(r, g, b)) {
        len++;
      } else {
        if (len >= 1 && len <= 16) runs.push(len);
        len = 0;
      }
    }
    if (len >= 1 && len <= 16) runs.push(len);
  }

  const colStep = Math.max(2, Math.floor(png.width / 240));
  for (let x = 0; x < png.width; x += colStep) {
    let len = 0;
    for (let y = 0; y < png.height; y++) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i];
      const g = png.data[i + 1];
      const b = png.data[i + 2];
      if (isInkPixel(r, g, b)) {
        len++;
      } else {
        if (len >= 1 && len <= 16) runs.push(len);
        len = 0;
      }
    }
    if (len >= 1 && len <= 16) runs.push(len);
  }

  runs.sort((a, b) => a - b);
  // Filter likely interior/outline strokes (1..10px)
  const strokes = runs.filter((v) => v <= 10);
  const p25 = percentile(strokes, 0.25);
  const p50 = percentile(strokes, 0.50);
  const p75 = percentile(strokes, 0.75);
  const p90 = percentile(strokes, 0.90);
  return {
    sampleCount: strokes.length,
    px: { p25, median: p50, p75, p90 },
    pctHeight: {
      p25: Number(((p25 / png.height) * 100).toFixed(3)),
      median: Number(((p50 / png.height) * 100).toFixed(3)),
      p75: Number(((p75 / png.height) * 100).toFixed(3)),
      p90: Number(((p90 / png.height) * 100).toFixed(3)),
    },
    frameHeight: png.height,
  };
}

function measureVerticalTiltAngles(png) {
  // Gradient-based edge orientation histogram on left, center, right thirds
  const zones = [
    { name: 'left', x0: Math.floor(png.width * 0.03), x1: Math.floor(png.width * 0.30) },
    { name: 'center', x0: Math.floor(png.width * 0.35), x1: Math.floor(png.width * 0.65) },
    { name: 'right', x0: Math.floor(png.width * 0.70), x1: Math.floor(png.width * 0.97) },
  ];
  const y0 = Math.floor(png.height * 0.15);
  const y1 = Math.floor(png.height * 0.80);

  const result = {};
  for (const z of zones) {
    // Bins from -25 deg to +25 deg (relative to pure vertical)
    const bins = new Float64Array(51);
    for (let y = y0; y < y1; y += 2) {
      for (let x = Math.max(1, z.x0); x < Math.min(png.width - 1, z.x1); x += 2) {
        const iL = (y * png.width + (x - 1)) * 4;
        const iR = (y * png.width + (x + 1)) * 4;
        const iU = ((y - 1) * png.width + x) * 4;
        const iD = ((y + 1) * png.width + x) * 4;
        const gX =
          luma(png.data[iR], png.data[iR + 1], png.data[iR + 2]) -
          luma(png.data[iL], png.data[iL + 1], png.data[iL + 2]);
        const gY =
          luma(png.data[iD], png.data[iD + 1], png.data[iD + 2]) -
          luma(png.data[iU], png.data[iU + 1], png.data[iU + 2]);
        const mag = Math.hypot(gX, gY);
        if (mag < 55) continue;
        // Edge tangent angle relative to vertical: tan(theta) = -gY/gX
        const deg = (Math.atan2(-gY, gX) * 180) / Math.PI;
        let wrapped = deg;
        if (wrapped > 90) wrapped -= 180;
        if (wrapped < -90) wrapped += 180;
        if (Math.abs(wrapped) <= 25) {
          const bin = Math.round(wrapped) + 25;
          bins[bin] += mag;
        }
      }
    }
    let bestBin = 25;
    let bestVal = -1;
    let sumWeight = 0;
    let sumAngle = 0;
    for (let b = 0; b < 51; b++) {
      const a = b - 25;
      sumWeight += bins[b];
      sumAngle += bins[b] * a;
      if (bins[b] > bestVal) {
        bestVal = bins[b];
        bestBin = b;
      }
    }
    result[z.name] = {
      peakDeg: bestBin - 25,
      weightedMeanDeg: sumWeight > 0 ? Number((sumAngle / sumWeight).toFixed(2)) : 0,
    };
  }
  return result;
}

function frameDiffMean(a, b, box = null) {
  const x0 = box ? Math.floor(box.x0 * a.width) : 0;
  const x1 = box ? Math.floor(box.x1 * a.width) : a.width;
  const y0 = box ? Math.floor(box.y0 * a.height) : 0;
  const y1 = box ? Math.floor(box.y1 * a.height) : a.height;
  let sum = 0;
  let count = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const i = (y * a.width + x) * 4;
      sum +=
        Math.abs(a.data[i] - b.data[i]) +
        Math.abs(a.data[i + 1] - b.data[i + 1]) +
        Math.abs(a.data[i + 2] - b.data[i + 2]);
      count += 3;
    }
  }
  return count > 0 ? Number((sum / count).toFixed(3)) : 0;
}

function findTopTealY(png, xFrac) {
  const x = Math.max(0, Math.min(png.width - 1, Math.floor(png.width * xFrac)));
  for (let y = 0; y < png.height; y++) {
    const i = (y * png.width + x) * 4;
    if (isLoadingTeal(png.data[i], png.data[i + 1], png.data[i + 2])) {
      return y;
    }
  }
  return png.height;
}

function analyzeLoadingSequence(meta) {
  const dir = path.join(framesRoot, 'loading');
  const count = meta.videos.loading.frameCount;
  const timeline = [];
  let prev = null;
  const boilDiffs = [];
  const wipeAngles = [];

  for (let idx = 1; idx <= count; idx++) {
    const file = path.join(dir, `frame_${String(idx).padStart(4, '0')}.png`);
    const png = loadPng(file);

    let whiteCount = 0;
    let tealCount = 0;
    let mustardCount = 0;
    let mustardMinX = png.width;
    let mustardMaxX = 0;
    let mustardMinY = png.height;
    let mustardMaxY = 0;
    let creamCount = 0;
    let creamMinX = png.width;
    let creamMaxX = 0;
    let creamMinY = png.height;
    let creamMaxY = 0;
    let total = 0;

    for (let y = 0; y < png.height; y += 4) {
      for (let x = 0; x < png.width; x += 4) {
        const i = (y * png.width + x) * 4;
        const r = png.data[i];
        const g = png.data[i + 1];
        const b = png.data[i + 2];
        if (isWhitePixel(r, g, b)) whiteCount++;
        if (isLoadingTeal(r, g, b)) tealCount++;
        if (isMustardEnter(r, g, b) && y > png.height * 0.55) {
          mustardCount++;
          if (x < mustardMinX) mustardMinX = x;
          if (x > mustardMaxX) mustardMaxX = x;
          if (y < mustardMinY) mustardMinY = y;
          if (y > mustardMaxY) mustardMaxY = y;
        }
        // Cream glyph pixels in central band
        if (
          x > png.width * 0.25 &&
          x < png.width * 0.75 &&
          y > png.height * 0.12 &&
          y < png.height * 0.72 &&
          r >= 220 &&
          g >= 218 &&
          b >= 200 &&
          Math.abs(r - g) < 18
        ) {
          creamCount++;
          if (x < creamMinX) creamMinX = x;
          if (x > creamMaxX) creamMaxX = x;
          if (y < creamMinY) creamMinY = y;
          if (y > creamMaxY) creamMaxY = y;
        }
        total++;
      }
    }

    const whitePct = Number(((whiteCount / total) * 100).toFixed(2));
    const tealPct = Number(((tealCount / total) * 100).toFixed(2));
    const yL = findTopTealY(png, 0.25);
    const yC = findTopTealY(png, 0.50);
    const yR = findTopTealY(png, 0.75);
    const isMidWipe = tealPct > 8 && tealPct < 88 && yL > 15 && yR > 15 && yL < png.height - 15 && yR < png.height - 15;
    let tiltDeg = null;
    if (isMidWipe) {
      const dx = png.width * 0.5;
      const dy = yR - yL;
      tiltDeg = Number(((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2));
      wipeAngles.push(tiltDeg);
    }

    const diffCenter = prev
      ? frameDiffMean(prev, png, { x0: 0.30, x1: 0.70, y0: 0.25, y1: 0.75 })
      : 0;
    const diffFull = prev ? frameDiffMean(prev, png) : 0;
    if (idx >= 2 && idx <= 24) {
      boilDiffs.push({ frame: idx, t: Number(((idx - 1) / 10).toFixed(1)), diffCenter });
    }

    timeline.push({
      frame: idx,
      t: Number(((idx - 1) / 10).toFixed(1)),
      whitePct,
      tealPct,
      tealTopFrac: {
        left: Number((yL / png.height).toFixed(3)),
        center: Number((yC / png.height).toFixed(3)),
        right: Number((yR / png.height).toFixed(3)),
      },
      tiltDeg,
      mustardPct: Number(((mustardCount / total) * 100).toFixed(3)),
      mustardBox:
        mustardCount > 15
          ? {
              x0: Number((mustardMinX / png.width).toFixed(3)),
              y0: Number((mustardMinY / png.height).toFixed(3)),
              x1: Number((mustardMaxX / png.width).toFixed(3)),
              y1: Number((mustardMaxY / png.height).toFixed(3)),
            }
          : null,
      creamPct: Number(((creamCount / total) * 100).toFixed(3)),
      creamBox:
        creamCount > 25
          ? {
              x0: Number((creamMinX / png.width).toFixed(3)),
              y0: Number((creamMinY / png.height).toFixed(3)),
              x1: Number((creamMaxX / png.width).toFixed(3)),
              y1: Number((creamMaxY / png.height).toFixed(3)),
            }
          : null,
      diffFull,
      diffCenter,
    });
    prev = png;
  }

  // Sample key loading/title palettes
  const safeFrame = (n) => path.join(dir, `frame_${String(Math.min(count, Math.max(1, n))).padStart(4, '0')}.png`);
  const fWhite = loadPng(safeFrame(5));
  const fWipe = loadPng(safeFrame(timeline.find((r) => r.tealPct >= 30 && r.tealPct <= 70)?.frame ?? 25));
  const fTitle = loadPng(safeFrame(timeline.find((r) => r.mustardPct > 0.8)?.frame ?? 80));

  const whiteBgSamples = samplePixels(fWhite, {
    x0: fWhite.width * 0.05,
    y0: fWhite.height * 0.05,
    x1: fWhite.width * 0.30,
    y1: fWhite.height * 0.30,
    step: 4,
  });
  const whiteIconInk = samplePixels(fWhite, {
    x0: fWhite.width * 0.35,
    y0: fWhite.height * 0.25,
    x1: fWhite.width * 0.65,
    y1: fWhite.height * 0.75,
    step: 2,
    predicate: (r, g, b) => luma(r, g, b) < 120,
  });
  const titleBgSamples = samplePixels(fTitle, {
    x0: 0,
    y0: 0,
    x1: fTitle.width * 0.28,
    y1: fTitle.height * 0.60,
    step: 4,
    predicate: (r, g, b) => isLoadingTeal(r, g, b),
  });
  const enterRow = timeline.find((r) => r.mustardPct > 0.8);
  let enterSamples = [];
  if (enterRow && enterRow.mustardBox) {
    const b = enterRow.mustardBox;
    enterSamples = samplePixels(fTitle, {
      x0: fTitle.width * b.x0,
      y0: fTitle.height * b.y0,
      x1: fTitle.width * b.x1,
      y1: fTitle.height * b.y1,
      step: 2,
    });
  }
  const glyphSamples = samplePixels(fTitle, {
    x0: fTitle.width * 0.32,
    y0: fTitle.height * 0.16,
    x1: fTitle.width * 0.68,
    y1: fTitle.height * 0.65,
    step: 3,
    predicate: (r, g, b) => r > 205 && g > 205 && b > 190 && Math.abs(r - g) < 22,
  });

  // Boil cadence: count frames where center diff jumps significantly (> 0.25)
  const boilActive = boilDiffs.filter((d) => d.diffCenter > 0.22);

  // Measure planet bounding box on settled title frame (non-background teal pixels)
  const bgCluster = kMeans(titleBgSamples.slice(0, 6000), 2, 12, 11)[0];
  let planetMinY = fTitle.height;
  let planetMaxY = 0;
  let planetMinX = fTitle.width;
  let planetMaxX = 0;
  if (bgCluster) {
    for (let y = Math.floor(fTitle.height * 0.08); y < Math.floor(fTitle.height * 0.92); y += 3) {
      for (let x = Math.floor(fTitle.width * 0.18); x < Math.floor(fTitle.width * 0.82); x += 3) {
        const i = (y * fTitle.width + x) * 4;
        const r = fTitle.data[i];
        const g = fTitle.data[i + 1];
        const b = fTitle.data[i + 2];
        const dist = Math.hypot(r - bgCluster.rgb[0], g - bgCluster.rgb[1], b - bgCluster.rgb[2]);
        // Skip yellow button zone at very bottom
        if (y > fTitle.height * 0.72 && isMustardEnter(r, g, b)) continue;
        if (dist > 45 && !isLoadingTeal(r, g, b)) {
          if (y < planetMinY) planetMinY = y;
          if (y > planetMaxY) planetMaxY = y;
          if (x < planetMinX) planetMinX = x;
          if (x > planetMaxX) planetMaxX = x;
        }
      }
    }
  }

  return {
    frameCount: count,
    durationSec: meta.videos.loading.durationSec,
    width: meta.videos.loading.width,
    height: meta.videos.loading.height,
    wipeTiltDegMedian:
      wipeAngles.length > 0
        ? percentile([...wipeAngles].sort((a, b) => a - b), 0.5)
        : null,
    wipeTiltDegSamples: wipeAngles,
    boilDiffs,
    boilActiveCount: boilActive.length,
    palettes: {
      whiteBg: kMeans(whiteBgSamples.slice(0, 4000), 1, 8, 3)[0] ?? null,
      loadingIconInk: kMeans(whiteIconInk.slice(0, 4000), 2, 10, 4),
      titleTealBg: kMeans(titleBgSamples.slice(0, 8000), 3, 14, 5),
      glyphCream: kMeans(glyphSamples.slice(0, 6000), 3, 12, 6),
      enterButton: kMeans(enterSamples.slice(0, 6000), 4, 14, 8),
    },
    wipeSampleFrame: fWipe.width > 0 ? (timeline.find((r) => r.tealPct >= 30 && r.tealPct <= 70)?.frame ?? null) : null,
    settledPlanetBox:
      planetMaxY > planetMinY
        ? {
            x0: Number((planetMinX / fTitle.width).toFixed(3)),
            y0: Number((planetMinY / fTitle.height).toFixed(3)),
            x1: Number((planetMaxX / fTitle.width).toFixed(3)),
            y1: Number((planetMaxY / fTitle.height).toFixed(3)),
            heightPct: Number((((planetMaxY - planetMinY) / fTitle.height) * 100).toFixed(1)),
            widthPct: Number((((planetMaxX - planetMinX) / fTitle.width) * 100).toFixed(1)),
            centerYFrac: Number((((planetMinY + planetMaxY) / 2 / fTitle.height)).toFixed(3)),
          }
        : null,
    timeline,
  };
}

function analyzePlayUiMetrics(meta) {
  const dir = path.join(framesRoot, 'play');
  const count = meta.videos.play.frameCount;
  const events = [];

  for (let idx = 1; idx <= count; idx++) {
    const png = loadPng(path.join(dir, `frame_${String(idx).padStart(4, '0')}.png`));
    let whiteBottom = 0;
    let totalBottom = 0;
    let coralTag = 0;
    let totalTagZone = 0;
    let coralToast = 0;
    let totalToastZone = 0;
    let whiteEmote = 0;
    let totalEmote = 0;

    for (let y = Math.floor(png.height * 0.65); y < Math.floor(png.height * 0.96); y += 6) {
      for (let x = Math.floor(png.width * 0.25); x < Math.floor(png.width * 0.75); x += 6) {
        const i = (y * png.width + x) * 4;
        if (isWhitePixel(png.data[i], png.data[i + 1], png.data[i + 2])) whiteBottom++;
        totalBottom++;
      }
    }
    for (let y = Math.floor(png.height * 0.60); y < Math.floor(png.height * 0.78); y += 4) {
      for (let x = Math.floor(png.width * 0.24); x < Math.floor(png.width * 0.45); x += 4) {
        const i = (y * png.width + x) * 4;
        if (isCoralRedTag(png.data[i], png.data[i + 1], png.data[i + 2])) coralTag++;
        totalTagZone++;
      }
    }
    for (let y = Math.floor(png.height * 0.66); y < Math.floor(png.height * 0.80); y += 4) {
      for (let x = Math.floor(png.width * 0.30); x < Math.floor(png.width * 0.56); x += 4) {
        const i = (y * png.width + x) * 4;
        if (isCoralRedTag(png.data[i], png.data[i + 1], png.data[i + 2])) coralToast++;
        totalToastZone++;
      }
    }
    for (let y = Math.floor(png.height * 0.74); y < Math.floor(png.height * 0.96); y += 4) {
      for (let x = Math.floor(png.width * 0.62); x < Math.floor(png.width * 0.92); x += 4) {
        const i = (y * png.width + x) * 4;
        if (isWhitePixel(png.data[i], png.data[i + 1], png.data[i + 2])) whiteEmote++;
        totalEmote++;
      }
    }

    events.push({
      frame: idx,
      t: Number(((idx - 1) / 10).toFixed(1)),
      whiteBottomPct: Number(((whiteBottom / totalBottom) * 100).toFixed(1)),
      coralTagPct: Number(((coralTag / totalTagZone) * 100).toFixed(1)),
      coralToastPct: Number(((coralToast / totalToastZone) * 100).toFixed(1)),
      whiteEmotePct: Number(((whiteEmote / totalEmote) * 100).toFixed(1)),
    });
  }

  // Sample UI colors from play frame 0075 (dialogue) & 0150 (toast)
  const fDialogue = loadPng(path.join(dir, `frame_${String(Math.min(count, 75)).padStart(4, '0')}.png`));
  const fToast = loadPng(path.join(dir, `frame_${String(Math.min(count, 150)).padStart(4, '0')}.png`));

  const tagSamples = samplePixels(fDialogue, {
    x0: fDialogue.width * 0.24,
    y0: fDialogue.height * 0.60,
    x1: fDialogue.width * 0.45,
    y1: fDialogue.height * 0.76,
    step: 2,
    predicate: (r, g, b) => isCoralRedTag(r, g, b),
  });
  const toastTagSamples = samplePixels(fToast, {
    x0: fToast.width * 0.30,
    y0: fToast.height * 0.64,
    x1: fToast.width * 0.56,
    y1: fToast.height * 0.80,
    step: 2,
    predicate: (r, g, b) => isCoralRedTag(r, g, b),
  });
  const boxWhiteSamples = samplePixels(fDialogue, {
    x0: fDialogue.width * 0.35,
    y0: fDialogue.height * 0.75,
    x1: fDialogue.width * 0.60,
    y1: fDialogue.height * 0.90,
    step: 3,
    predicate: (r, g, b) => isWhitePixel(r, g, b),
  });

  // Measure UI outline stroke thickness around dialogue box bottom/side edges
  const dialogueInk = measureInkRuns(fDialogue);

  return {
    uiPalettes: {
      dialogueBoxWhite: kMeans(boxWhiteSamples.slice(0, 4000), 1, 8, 2)[0] ?? null,
      dialogueSpeakerTag: kMeans(tagSamples.slice(0, 4000), 2, 10, 3),
      toastLabelTag: kMeans(toastTagSamples.slice(0, 4000), 2, 10, 4),
    },
    dialogueInk,
    events,
  };
}

function makeContactSheet(inputPattern, outPath, selectExpr, tileLayout, scaleW = 320) {
  const res = spawnSync(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-start_number',
      '1',
      '-i',
      inputPattern,
      '-vf',
      `select='${selectExpr}',scale=${scaleW}:-1,tile=${tileLayout}:margin=4:padding=4:color=0x283136`,
      '-vsync',
      'vfr',
      '-frames:v',
      '1',
      outPath,
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0) {
    console.warn(`Contact sheet warning (${path.basename(outPath)}): ${res.stderr}`);
  } else {
    console.log(`Generated contact sheet: ${outPath}`);
  }
}

function generateContactSheets(meta) {
  fs.mkdirSync(sheetsDir, { recursive: true });
  const loadCount = meta.videos.loading.frameCount;
  const loadStep = Math.max(1, Math.floor(loadCount / 36));
  makeContactSheet(
    path.join(framesRoot, 'loading', 'frame_%04d.png'),
    path.join(sheetsDir, 'loading_sheet.png'),
    `not(mod(n\\,${loadStep}))`,
    '6x6',
    300,
  );

  // Walk highlights: evenly spaced across walk + dense around likely title card/landmarks
  const walkCount = meta.videos.walk.frameCount;
  const walkStep = Math.max(1, Math.floor(walkCount / 24));
  makeContactSheet(
    path.join(framesRoot, 'walk', 'frame_%04d.png'),
    path.join(sheetsDir, 'walk_sheet.png'),
    `not(mod(n\\,${walkStep}))`,
    '6x4',
    320,
  );

  // Play UI sheet: frames every ~1.5s across play video (360 frames / 15 = 24 tiles)
  const playCount = meta.videos.play.frameCount;
  const playStep = Math.max(1, Math.floor(playCount / 24));
  makeContactSheet(
    path.join(framesRoot, 'play', 'frame_%04d.png'),
    path.join(sheetsDir, 'play_ui_sheet.png'),
    `not(mod(n\\,${playStep}))`,
    '6x4',
    320,
  );
}

function main() {
  const meta = JSON.parse(fs.readFileSync(path.join(framesRoot, 'meta.json'), 'utf8'));

  console.log('Analyzing stills ref_01..ref_06...');
  const stillsAnalysis = {};
  const allNonSkyWorldSamples = [];
  const allSkySamples = [];

  for (const s of meta.stills) {
    const png = loadPng(path.join(framesRoot, 'stills', `${s.id}.png`));
    const dark = analyzeDarkestAndInk(png);
    const satAll = analyzeSaturationBudget(png, false);
    const satNoSky = analyzeSaturationBudget(png, true);
    const inkRuns = measureInkRuns(png);
    const tilt = measureVerticalTiltAngles(png);

    const skyPts = samplePixels(png, {
      x0: 0,
      y0: 0,
      x1: png.width,
      y1: png.height * 0.32,
      step: 5,
      predicate: (r, g, b) => isSkyTeal(r, g, b),
    });
    allSkySamples.push(...skyPts);

    const worldPts = samplePixels(png, {
      x0: 0,
      y0: png.height * 0.10,
      x1: png.width,
      y1: png.height * 0.95,
      step: 10,
      predicate: (r, g, b) => !isSkyTeal(r, g, b) && !isWhitePixel(r, g, b),
    });
    allNonSkyWorldSamples.push(...worldPts);

    stillsAnalysis[s.id] = {
      width: png.width,
      height: png.height,
      dark,
      saturationAll: satAll,
      saturationNoSky: satNoSky,
      inkRuns,
      verticalTilt: tilt,
    };
  }

  console.log('Clustering sky & world palettes...');
  const skyClusters = kMeans(allSkySamples.slice(0, 18000), 4, 18, 13);
  const worldClusters = kMeans(allNonSkyWorldSamples.slice(0, 28000), 16, 20, 19);

  // Sample saturated accent pixels specifically from stills
  const accentSamples = allNonSkyWorldSamples.filter(([r, g, b]) => {
    const { s, v } = rgbToHsv(r, g, b);
    return s >= 0.45 && v >= 0.38;
  });
  const accentClusters = kMeans(accentSamples.slice(0, 14000), 10, 18, 29);

  // Sample shadow/slate pixels
  const shadowSamples = allNonSkyWorldSamples.filter(([r, g, b]) => {
    const l = luma(r, g, b);
    return l >= 45 && l <= 125;
  });
  const shadowClusters = kMeans(shadowSamples.slice(0, 12000), 6, 16, 31);

  console.log('Analyzing loading sequence timeline...');
  const loadingAnalysis = analyzeLoadingSequence(meta);

  console.log('Analyzing play UI events & palette...');
  const playAnalysis = analyzePlayUiMetrics(meta);

  console.log('Generating contact sheets...');
  generateContactSheets(meta);

  const report = {
    generatedAt: new Date().toISOString(),
    videos: meta.videos,
    stills: stillsAnalysis,
    palettes: {
      sky: skyClusters,
      world: worldClusters,
      accents: accentClusters,
      shadows: shadowClusters,
    },
    loading: loadingAnalysis,
    playUi: playAnalysis,
  };

  fs.writeFileSync(outJsonPath, JSON.stringify(report, null, 2));
  console.log(`Wrote analysis report -> ${outJsonPath}`);
}

main();
