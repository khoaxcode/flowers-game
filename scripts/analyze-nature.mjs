import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import ffmpegPath from 'ffmpeg-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const natDir = path.join(rootDir, 'reference', 'frames', 'nature');
const sheetsDir = path.join(rootDir, 'reference', 'frames', 'sheets');
const outJson = path.join(rootDir, 'reference', 'analysis_nature.json');

function loadPng(n) {
  return PNG.sync.read(fs.readFileSync(path.join(natDir, `frame_${String(n).padStart(4, '0')}.png`)));
}

function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function rgbToHsv(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 1e-6) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

function luma(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function kMeans(samples, k, iters = 16) {
  if (!samples.length) return [];
  const centers = [];
  for (let i = 0; i < k; i++) {
    centers.push([...samples[Math.floor((i * samples.length) / k)]]);
  }
  const counts = new Int32Array(k);
  const sums = Array.from({ length: k }, () => [0, 0, 0]);
  for (let it = 0; it < iters; it++) {
    counts.fill(0);
    for (let j = 0; j < k; j++) sums[j][0] = sums[j][1] = sums[j][2] = 0;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      let best = 0, bd = Infinity;
      for (let j = 0; j < k; j++) {
        const c = centers[j];
        const d2 = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d2 < bd) { bd = d2; best = j; }
      }
      counts[best]++;
      sums[best][0] += p[0]; sums[best][1] += p[1]; sums[best][2] += p[2];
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
    .map((c, j) => ({
      hex: rgbToHex(c[0], c[1], c[2]),
      rgb: c.map(Math.round),
      hsv: (() => {
        const h = rgbToHsv(c[0], c[1], c[2]);
        return { h: Math.round(h.h), s: Number(h.s.toFixed(3)), v: Number(h.v.toFixed(3)) };
      })(),
      share: Number((counts[j] / samples.length).toFixed(4)),
      count: counts[j],
    }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.share - a.share);
}

function measureVegInkRuns(png) {
  const runs = [];
  for (let y = 0; y < png.height; y += 8) {
    let len = 0;
    for (let x = 0; x < png.width; x++) {
      const i = (y * png.width + x) * 4;
      const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
      const dark = luma(r, g, b) < 62 && Math.max(r, g, b) - Math.min(r, g, b) < 38;
      if (dark) len++;
      else { if (len >= 1 && len <= 10) runs.push(len); len = 0; }
    }
    if (len >= 1 && len <= 10) runs.push(len);
  }
  runs.sort((a, b) => a - b);
  const p = (q) => runs[Math.min(runs.length - 1, Math.floor(runs.length * q))] ?? 0;
  return {
    samples: runs.length,
    px: { p25: p(0.25), median: p(0.5), p75: p(0.75), p90: p(0.9) },
    pctHeight: {
      p25: Number(((p(0.25) / png.height) * 100).toFixed(3)),
      median: Number(((p(0.5) / png.height) * 100).toFixed(3)),
      p75: Number(((p(0.75) / png.height) * 100).toFixed(3)),
      p90: Number(((p(0.9) / png.height) * 100).toFixed(3)),
    },
  };
}

function diffBox(a, b, x0, y0, x1, y1) {
  let sum = 0, n = 0;
  for (let y = Math.floor(y0 * a.height); y < Math.floor(y1 * a.height); y += 3) {
    for (let x = Math.floor(x0 * a.width); x < Math.floor(x1 * a.width); x += 3) {
      const i = (y * a.width + x) * 4;
      sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
      n += 3;
    }
  }
  return n ? Number((sum / n).toFixed(3)) : 0;
}

function main() {
  const frames = fs.readdirSync(natDir).filter((f) => /^frame_\d+\.png$/.test(f)).sort();
  const count = frames.length;
  console.log(`Analyzing ${count} nature frames at 12 fps...`);

  // Contact sheet (6x6 = 36 evenly spaced tiles across video)
  fs.mkdirSync(sheetsDir, { recursive: true });
  const step = Math.max(1, Math.floor(count / 36));
  const sheetPath = path.join(sheetsDir, 'nature_sheet.png');
  const sr = spawnSync(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-start_number', '1',
      '-i', path.join(natDir, 'frame_%04d.png'),
      '-vf', `select='not(mod(n\\,${step}))',scale=300:-1,tile=6x6:margin=4:padding=4:color=0x283136`,
      '-vsync', 'vfr', '-frames:v', '1', sheetPath,
    ],
    { encoding: 'utf8' },
  );
  if (sr.status === 0) console.log(`Generated ${sheetPath}`);
  else console.warn('Sheet error:', sr.stderr);

  // Sample greens, sky, trunks, rocks, sand path across spread frames
  const skySamples = [], greenSamples = [], greySamples = [], warmSamples = [];
  const inkRunsList = [];
  for (const idx of [18, 48, 80, 115, 145, 175, 200]) {
    const safeIdx = Math.min(count, Math.max(1, idx));
    const png = loadPng(safeIdx);
    inkRunsList.push({ frame: safeIdx, t: Number(((safeIdx - 1) / 12).toFixed(2)), ...measureVegInkRuns(png) });
    for (let y = 0; y < png.height; y += 8) {
      for (let x = 0; x < png.width; x += 8) {
        const i = (y * png.width + x) * 4;
        const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
        const { h, s, v } = rgbToHsv(r, g, b);
        if (y < png.height * 0.45 && h >= 148 && h <= 185 && v >= 0.68 && s >= 0.24) {
          skySamples.push([r, g, b]);
        } else if (h >= 100 && h <= 160 && s >= 0.22 && v >= 0.24) {
          greenSamples.push([r, g, b]);
        } else if (s < 0.22 && v >= 0.22 && v <= 0.72) {
          greySamples.push([r, g, b]);
        } else if (h >= 20 && h <= 72 && s >= 0.12 && v >= 0.45) {
          warmSamples.push([r, g, b]);
        }
      }
    }
  }

  // Motion/sway scan across consecutive 12-fps frames to find stillest camera windows
  // and compare canopy motion vs ground motion!
  const swayScan = [];
  let prev = loadPng(1);
  for (let i = 2; i <= count; i++) {
    const cur = loadPng(i);
    const full = diffBox(prev, cur, 0.05, 0.05, 0.95, 0.95);
    const canopy = diffBox(prev, cur, 0.10, 0.04, 0.90, 0.36);
    const ground = diffBox(prev, cur, 0.10, 0.68, 0.90, 0.96);
    swayScan.push({ frame: i, t: Number(((i - 1) / 12).toFixed(2)), full, canopy, ground });
    prev = cur;
  }

  const stillest = [...swayScan].sort((a, b) => a.full - b.full).slice(0, 15);
  const report = {
    frameCount: count,
    extractFps: 12,
    palettes: {
      sky: kMeans(skySamples.slice(0, 12000), 4),
      greens: kMeans(greenSamples.slice(0, 18000), 8),
      trunksAndRocks: kMeans(greySamples.slice(0, 12000), 6),
      sandAndAccents: kMeans(warmSamples.slice(0, 10000), 6),
    },
    inkRuns: inkRunsList,
    stillestWindowsForSwayCheck: stillest,
  };

  fs.writeFileSync(outJson, JSON.stringify(report, null, 2));
  console.log('Wrote', outJson);
  console.log('SKY:', report.palettes.sky.map((c) => `${c.hex}(${c.share})`).join(' '));
  console.log('GREENS:', report.palettes.greens.map((c) => `${c.hex}(${c.share})`).join(' '));
  console.log('TRUNKS/ROCKS:', report.palettes.trunksAndRocks.map((c) => `${c.hex}(${c.share})`).join(' '));
  console.log('SAND/WARM:', report.palettes.sandAndAccents.map((c) => `${c.hex}(${c.share})`).join(' '));
  console.log('STILLEST 8 FRAMES (canopy vs ground diff):');
  for (const s of stillest.slice(0, 8)) {
    console.log(`  f${String(s.frame).padStart(4, '0')} t=${s.t}s full=${s.full} canopy=${s.canopy} ground=${s.ground}`);
  }
}

main();
