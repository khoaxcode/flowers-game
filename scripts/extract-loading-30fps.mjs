import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { PNG } from 'pngjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const videoPath = path.join(rootDir, 'Asset', 'ref_loading.mp4');
const outDir = path.join(rootDir, 'reference', 'frames', 'loading30');
const analysisPath = path.join(rootDir, 'reference', 'loading_30fps_analysis.json');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function clearPngs(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.png')) fs.unlinkSync(path.join(dir, name));
  }
}

function loadPng(filePath) {
  const buf = fs.readFileSync(filePath);
  return PNG.sync.read(buf);
}

function toHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

function median(vals) {
  if (!vals.length) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function rgbDist(r1, g1, b1, r2, g2, b2) {
  return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
}

function isWhite(r, g, b) {
  return r > 242 && g > 242 && b > 242;
}

function isTealLike(r, g, b) {
  // Mint-teal backdrop family (~#6dcabb / #65c1bc / lighter swirl #8be4d2)
  return g > r + 28 && b > r + 22 && g > 140 && b > 130 && r < 180;
}

function isEnterYellow(r, g, b) {
  // Mustard-yellow ENTER button (#ead45f / #e6ba43)
  return r > 195 && g > 160 && b < 130 && r - b > 85 && g - b > 55;
}

function isEnterBevel(r, g, b) {
  // Darker golden bevel band (#c59d44 / #be8d3a)
  return r > 140 && r < 225 && g > 105 && g < 185 && b > 35 && b < 115 && r - b > 65;
}

function isCreamTile(r, g, b) {
  return r > 218 && g > 224 && b > 205 && Math.abs(r - g) < 24 && r - b < 32;
}

function sampleMedianColor(png, xs, ys) {
  const rs = [];
  const gs = [];
  const bs = [];
  const { width, height, data } = png;
  for (const y of ys) {
    if (y < 0 || y >= height) continue;
    for (const x of xs) {
      if (x < 0 || x >= width) continue;
      const i = (y * width + x) * 4;
      rs.push(data[i]);
      gs.push(data[i + 1]);
      bs.push(data[i + 2]);
    }
  }
  const r = Math.round(median(rs));
  const g = Math.round(median(gs));
  const b = Math.round(median(bs));
  return { r, g, b, hex: toHex(r, g, b) };
}

function main() {
  if (!ffmpegPath) throw new Error('ffmpeg-static missing');
  if (!fs.existsSync(videoPath)) throw new Error(`Missing video: ${videoPath}`);

  ensureDir(outDir);
  clearPngs(outDir);

  console.log('Extracting Asset/ref_loading.mp4 at 30 fps...');
  const res = spawnSync(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      videoPath,
      '-vf',
      'fps=30',
      '-start_number',
      '1',
      path.join(outDir, 'frame_%04d.png'),
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed: ${res.stderr}`);
  }

  const files = fs
    .readdirSync(outDir)
    .filter((f) => /^frame_\d+\.png$/.test(f))
    .sort();
  console.log(`Extracted ${files.length} frames -> reference/frames/loading30/`);

  // Sample exact colors from settled frame ~320 (t ≈ 10.67 s)
  const settledIdx = Math.min(files.length - 1, 319);
  const settledPng = loadPng(path.join(outDir, files[settledIdx]));
  const W = settledPng.width;
  const H = settledPng.height;
  const sData = settledPng.data;

  // Flat background median from outer left & right margins (excluding top/bottom border)
  const marginXs = [];
  for (let x = Math.round(W * 0.04); x < Math.round(W * 0.14); x += 4) marginXs.push(x);
  for (let x = Math.round(W * 0.86); x < Math.round(W * 0.96); x += 4) marginXs.push(x);
  const marginYs = [];
  for (let y = Math.round(H * 0.15); y < Math.round(H * 0.85); y += 6) marginYs.push(y);
  const bgSample = sampleMedianColor(settledPng, marginXs, marginYs);

  // Sample swirl tones in outer margins that differ from bgSample by > 7 RGB distance
  const swirlLightR = [];
  const swirlLightG = [];
  const swirlLightB = [];
  const swirlMidR = [];
  const swirlMidG = [];
  const swirlMidB = [];
  for (let y = Math.round(H * 0.08); y < Math.round(H * 0.92); y += 4) {
    for (let x = Math.round(W * 0.04); x < Math.round(W * 0.96); x += 4) {
      // Skip central planet + ENTER area
      const dx = (x - W * 0.5) / (W * 0.30);
      const dy = (y - H * 0.5) / (H * 0.42);
      if (dx * dx + dy * dy < 1.0) continue;
      if (y > H * 0.78 && Math.abs(x - W * 0.5) < W * 0.10) continue;
      const i = (y * W + x) * 4;
      const r = sData[i];
      const g = sData[i + 1];
      const b = sData[i + 2];
      if (!isTealLike(r, g, b)) continue;
      const d = rgbDist(r, g, b, bgSample.r, bgSample.g, bgSample.b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const bgLuma = 0.299 * bgSample.r + 0.587 * bgSample.g + 0.114 * bgSample.b;
      if (d >= 10 && d <= 48 && luma > bgLuma + 5) {
        swirlLightR.push(r);
        swirlLightG.push(g);
        swirlLightB.push(b);
      } else if (d >= 6 && d <= 35 && luma < bgLuma - 3) {
        swirlMidR.push(r);
        swirlMidG.push(g);
        swirlMidB.push(b);
      }
    }
  }
  const swirlLight = swirlLightR.length
    ? {
        r: Math.round(median(swirlLightR)),
        g: Math.round(median(swirlLightG)),
        b: Math.round(median(swirlLightB)),
      }
    : { r: bgSample.r + 22, g: bgSample.g + 16, b: bgSample.b + 10 };
  const swirlMid = swirlMidR.length
    ? {
        r: Math.round(median(swirlMidR)),
        g: Math.round(median(swirlMidG)),
        b: Math.round(median(swirlMidB)),
      }
    : { r: bgSample.r - 12, g: bgSample.g - 14, b: bgSample.b - 12 };

  // Sample glyph front/side colors from central 3x3 title band
  const gfR = [], gfG = [], gfB = [];
  const gsR = [], gsG = [], gsB = [];
  for (let y = Math.round(H * 0.22); y < Math.round(H * 0.68); y += 3) {
    for (let x = Math.round(W * 0.36); x < Math.round(W * 0.64); x += 3) {
      const i = (y * W + x) * 4;
      const r = sData[i], g = sData[i + 1], b = sData[i + 2];
      if (isCreamTile(r, g, b)) {
        gfR.push(r); gfG.push(g); gfB.push(b);
      } else if (r > 180 && r <= 220 && g > 190 && g <= 226 && b > 175 && b <= 212 && Math.abs(r - g) < 16) {
        gsR.push(r); gsG.push(g); gsB.push(b);
      }
    }
  }

  // Sample ENTER tag colors in bottom 25% center
  const ebR = [], ebG = [], ebB = [];
  const evR = [], evG = [], evB = [];
  const etR = [], etG = [], etB = [];
  const eiR = [], eiG = [], eiB = [];
  let eMinX = W, eMaxX = 0, eMinY = H, eMaxY = 0;
  for (let y = Math.round(H * 0.78); y < Math.round(H * 0.94); y++) {
    for (let x = Math.round(W * 0.40); x < Math.round(W * 0.60); x++) {
      const i = (y * W + x) * 4;
      const r = sData[i], g = sData[i + 1], b = sData[i + 2];
      if (isEnterYellow(r, g, b)) {
        ebR.push(r); ebG.push(g); ebB.push(b);
        if (x < eMinX) eMinX = x;
        if (x > eMaxX) eMaxX = x;
        if (y < eMinY) eMinY = y;
        if (y > eMaxY) eMaxY = y;
      } else if (isEnterBevel(r, g, b)) {
        evR.push(r); evG.push(g); evB.push(b);
        if (x < eMinX) eMinX = x;
        if (x > eMaxX) eMaxX = x;
        if (y < eMinY) eMinY = y;
        if (y > eMaxY) eMaxY = y;
      } else if (r > 225 && g > 218 && b > 185 && x > W * 0.44 && x < W * 0.56 && y > H * 0.82 && y < H * 0.90) {
        etR.push(r); etG.push(g); etB.push(b);
      } else if (r < 75 && g < 75 && b < 80 && r > 15) {
        eiR.push(r); eiG.push(g); eiB.push(b);
      }
    }
  }

  const colors = {
    titleBgHex: bgSample.hex,
    swirlLightHex: toHex(swirlLight.r, swirlLight.g, swirlLight.b),
    swirlMidHex: toHex(swirlMid.r, swirlMid.g, swirlMid.b),
    glyphFrontHex: gfR.length ? toHex(median(gfR), median(gfG), median(gfB)) : '#ebf2e3',
    glyphSideHex: gsR.length ? toHex(median(gsR), median(gsG), median(gsB)) : '#cdd6c8',
    enterBodyHex: ebR.length ? toHex(median(ebR), median(ebG), median(ebB)) : '#ead45f',
    enterBevelHex: evR.length ? toHex(median(evR), median(evG), median(evB)) : '#c59d44',
    enterTextHex: etR.length ? toHex(median(etR), median(etG), median(etB)) : '#f0ebd3',
    enterInkHex: eiR.length ? toHex(median(eiR), median(eiG), median(eiB)) : '#283136',
  };

  // Scan every 30 fps frame for exact metrics
  const frames = [];
  const stepX = 4;
  const stepY = 4;
  const totalSamples = Math.ceil((W - 40) / stepX) * Math.ceil((H - 40) / stepY);

  for (let idx = 0; idx < files.length; idx++) {
    const fNum = idx + 1;
    const tSec = idx / 30;
    const png = loadPng(path.join(outDir, files[idx]));
    const d = png.data;

    let whiteCnt = 0;
    let tealCnt = 0;
    let planetCenterNonTeal = 0;
    let creamCnt = 0;
    let enterCnt = 0;
    let enterMinX = W, enterMaxX = 0, enterMinY = H, enterMaxY = 0;
    let planetMinY = H, planetMaxY = 0;
    let planetMinX = W, planetMaxX = 0;
    let enterWhiteTextCnt = 0;

    for (let y = 20; y < H - 20; y += stepY) {
      for (let x = 20; x < W - 20; x += stepX) {
        const i = (y * W + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const w = isWhite(r, g, b);
        const tl = isTealLike(r, g, b);
        if (w) whiteCnt++;
        if (tl) tealCnt++;

        // Planet area (skip outer border and bottom enter area)
        if (!w && !tl && y > H * 0.06 && y < H * 0.80 && x > W * 0.14 && x < W * 0.86) {
          planetCenterNonTeal++;
          if (y < planetMinY) planetMinY = y;
          if (y > planetMaxY) planetMaxY = y;
          if (x < planetMinX) planetMinX = x;
          if (x > planetMaxX) planetMaxX = x;
        }
        // Cream glyph tiles inside central title box
        if (y > H * 0.17 && y < H * 0.72 && x > W * 0.35 && x < W * 0.65 && isCreamTile(r, g, b)) {
          creamCnt++;
        }
        // ENTER tag yellow+bevel in bottom 26%
        if (y > H * 0.76 && y < H * 0.96 && x > W * 0.34 && x < W * 0.66) {
          if (isEnterYellow(r, g, b) || isEnterBevel(r, g, b)) {
            enterCnt++;
            if (x < enterMinX) enterMinX = x;
            if (x > enterMaxX) enterMaxX = x;
            if (y < enterMinY) enterMinY = y;
            if (y > enterMaxY) enterMaxY = y;
          }
          if (r > 235 && g > 230 && b > 205 && y > H * 0.82 && y < H * 0.90 && x > W * 0.44 && x < W * 0.56) {
            enterWhiteTextCnt++;
          }
        }
      }
    }

    const whitePct = (whiteCnt / totalSamples) * 100;
    const tealPct = (tealCnt / totalSamples) * 100;
    const planetHeightPct = planetMaxY > planetMinY ? ((planetMaxY - planetMinY) / H) * 100 : 0;
    const planetWidthPct = planetMaxX > planetMinX ? ((planetMaxX - planetMinX) / W) * 100 : 0;

    // Measure wipe top-edge tilt angle when teal is actively wiping (between 8% and 95%)
    let wipeTiltDeg = null;
    let wipeTopYPct = null;
    if (tealPct >= 5 && tealPct <= 97 && whitePct >= 2) {
      const colLeft = Math.round(W * 0.15);
      const colRight = Math.round(W * 0.85);
      const findTopTeal = (cx) => {
        for (let y = 16; y < H - 16; y += 2) {
          const i = (y * W + cx) * 4;
          if (isTealLike(d[i], d[i + 1], d[i + 2])) return y;
        }
        return H;
      };
      const yL = findTopTeal(colLeft);
      const yR = findTopTeal(colRight);
      const yC = findTopTeal(Math.round(W * 0.5));
      if (yL < H && yR < H) {
        // Positive = higher on left (smaller yL), sloping down toward right (larger yR)
        wipeTiltDeg = Number(((Math.atan2(yR - yL, colRight - colLeft) * 180) / Math.PI).toFixed(2));
        wipeTopYPct = Number(((yC / H) * 100).toFixed(2));
      }
    }

    frames.push({
      frame: fNum,
      absSec: Number(tSec.toFixed(3)),
      whitePct: Number(whitePct.toFixed(2)),
      tealPct: Number(tealPct.toFixed(2)),
      wipeTiltDeg,
      wipeTopYPct,
      planetNonTeal: planetCenterNonTeal,
      planetHeightPct: Number(planetHeightPct.toFixed(1)),
      planetWidthPct: Number(planetWidthPct.toFixed(1)),
      creamCnt,
      enterCnt,
      enterTextCnt: enterWhiteTextCnt,
      enterBBox:
        enterCnt > 4
          ? {
              xPct: Number((((enterMinX + enterMaxX) * 0.5) / W * 100).toFixed(1)),
              yPct: Number((((enterMinY + enterMaxY) * 0.5) / H * 100).toFixed(1)),
              wPct: Number((((enterMaxX - enterMinX) / W) * 100).toFixed(1)),
              hPct: Number((((enterMaxY - enterMinY) / H) * 100).toFixed(1)),
            }
          : null,
    });
  }

  // Event detection
  const whiteStart = frames.find((f) => f.whitePct > 92) ?? frames[0];
  const wipeStart = frames.find((f) => f.frame > whiteStart.frame && f.tealPct > 0.35 && f.whitePct < 99.2);
  const wS = wipeStart ? wipeStart.absSec : 0;

  const afterWipe = (pred) => frames.find((f) => f.absSec >= wS && pred(f));
  const wipe25 = afterWipe((f) => f.tealPct >= 25);
  const wipe50 = afterWipe((f) => f.tealPct >= 50);
  const wipe75 = afterWipe((f) => f.tealPct >= 75);
  const wipe90 = afterWipe((f) => f.tealPct >= 90);
  const wipeEnd = afterWipe((f) => f.whitePct < 0.8 && f.frame > (wipe90?.frame ?? 0));

  // Ignore tiny mouse cursor (~10-20 samples) by requiring a real planet cluster
  const planetFirstVisible = afterWipe((f) => f.absSec >= (wipe50?.absSec ?? wS + 0.3) && f.planetNonTeal >= 65);
  const settledCream = median(frames.filter((f) => f.absSec >= 9.6 && f.absSec <= 10.6).map((f) => f.creamCnt));
  // Detect tiles ONLY after wipeEnd so pure white backdrop never triggers isCreamTile!
  const tilesStart = afterWipe(
    (f) => f.absSec >= (wipeEnd?.absSec ?? wS + 1.2) + 0.05 && f.creamCnt >= Math.max(40, settledCream * 0.08),
  );
  const tilesEnd = afterWipe(
    (f) => f.absSec > (tilesStart?.absSec ?? wS + 1.8) && f.creamCnt >= settledCream * 0.92,
  );

  // Measure planet settled height/center from settled frames
  const planetSettledFrames = frames.filter((f) => f.absSec >= 9.6 && f.absSec <= 10.8);
  const planetSettledH = Number(median(planetSettledFrames.map((f) => f.planetHeightPct)).toFixed(1));
  const planetSettledW = Number(median(planetSettledFrames.map((f) => f.planetWidthPct)).toFixed(1));

  // ENTER tag appears well after wipeEnd (~8.6-8.8s in video) with a solid mustard cluster
  const enterPopStart = afterWipe(
    (f) => f.absSec >= (wipeEnd?.absSec ?? wS + 1.2) + 0.4 && f.enterCnt >= 25,
  );
  const enterFrames = frames.filter((f) => f.absSec >= (enterPopStart?.absSec ?? 8.5) && f.absSec <= 10.7);
  const enterSettledArea = median(frames.filter((f) => f.absSec >= 10.2 && f.absSec <= 10.75).map((f) => f.enterCnt));
  let enterPeak = enterFrames[0];
  for (const f of enterFrames) {
    if (!enterPeak || f.enterCnt > enterPeak.enterCnt) enterPeak = f;
  }
  const enterPeakAreaRatio = enterSettledArea > 0 ? Number((enterPeak.enterCnt / enterSettledArea).toFixed(2)) : 1;
  const enterSettle = frames.find(
    (f) => f.absSec >= (enterPeak?.absSec ?? 9.2) + 0.15 && Math.abs(f.enterCnt - enterSettledArea) <= enterSettledArea * 0.05,
  );

  // Inspect 10.5..12.8s for pulse near ~11.2s (check if text disappears / tag flips / area pulses)
  const lateWindow = frames.filter((f) => f.absSec >= 10.5 && f.absSec <= 12.6);
  const textDropFrames = lateWindow.filter((f) => f.enterTextCnt < 10);
  const areaFluctPct = lateWindow.map((f) => ({
    absSec: f.absSec,
    frame: f.frame,
    enterCnt: f.enterCnt,
    textCnt: f.enterTextCnt,
    areaRatio: enterSettledArea > 0 ? Number((f.enterCnt / enterSettledArea).toFixed(2)) : 1,
  }));

  const rel = (f) => (f ? Number((f.absSec - wS).toFixed(3)) : null);
  const pack = (f) => (f ? { frame: f.frame, absSec: f.absSec, relSec: rel(f) } : null);

  // Sample wipe curve every 0.1s from wipeStart to wipeEnd + 0.1s
  const wipeCurve = [];
  for (const f of frames) {
    if (f.absSec >= wS - 0.05 && f.absSec <= (wipeEnd?.absSec ?? wS + 1.5) + 0.1 && (f.frame - (wipeStart?.frame ?? 1)) % 3 === 0) {
      wipeCurve.push({
        relSec: Number((f.absSec - wS).toFixed(3)),
        tealPct: f.tealPct,
        whitePct: f.whitePct,
        wipeTopYPct: f.wipeTopYPct,
        wipeTiltDeg: f.wipeTiltDeg,
      });
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    fps: 30,
    width: W,
    height: H,
    frameCount: files.length,
    colors,
    settledEnterBBox: settledIdx < frames.length ? frames[settledIdx].enterBBox : null,
    planetSettled: {
      heightPct: planetSettledH,
      widthPct: planetSettledW,
    },
    events: {
      whiteStart: pack(whiteStart),
      wipeStart: pack(wipeStart),
      wipe25: wipe25 ? { ...pack(wipe25), tiltDeg: wipe25.wipeTiltDeg } : null,
      wipe50: wipe50 ? { ...pack(wipe50), tiltDeg: wipe50.wipeTiltDeg } : null,
      wipe75: wipe75 ? { ...pack(wipe75), tiltDeg: wipe75.wipeTiltDeg } : null,
      wipe90: wipe90 ? { ...pack(wipe90), tiltDeg: wipe90.wipeTiltDeg } : null,
      wipeEnd: pack(wipeEnd),
      planetFirstVisible: pack(planetFirstVisible),
      tilesStart: pack(tilesStart),
      tilesEnd: pack(tilesEnd),
      enterPopStart: pack(enterPopStart),
      enterPeak: enterPeak ? { ...pack(enterPeak), areaRatio: enterPeakAreaRatio, areaPx: enterPeak.enterCnt } : null,
      enterSettle: enterSettle ? { ...pack(enterSettle), areaPx: Math.round(enterSettledArea) } : null,
    },
    wipeCurve,
    pulse112Investigation: {
      textDropFrameCount: textDropFrames.length,
      firstTextDrop: textDropFrames[0] ? { frame: textDropFrames[0].frame, absSec: textDropFrames[0].absSec } : null,
      lastTextDrop: textDropFrames.length ? { frame: textDropFrames[textDropFrames.length - 1].frame, absSec: textDropFrames[textDropFrames.length - 1].absSec } : null,
      verdict:
        textDropFrames.length > 0
          ? 'Hover/unhover 180-deg flip animation triggered by cursor (text disappears briefly on back face around ~11.2s), NOT a periodic idle breathing pulse.'
          : 'No flip detected; subtle periodic breathing or static.',
      samples: areaFluctPct.filter((_, i) => i % 3 === 0),
    },
  };

  fs.writeFileSync(analysisPath, JSON.stringify(report, null, 2));
  console.log(`Wrote ${analysisPath}`);
  console.log('=== SAMPLED COLORS ===');
  console.log(colors);
  console.log('=== EVENTS (absSec / relFromWipeSec) ===');
  for (const [k, v] of Object.entries(report.events)) {
    console.log(`  ${k}: ${JSON.stringify(v)}`);
  }
  console.log('=== PLANET SETTLED ===', report.planetSettled);
  console.log('=== ENTER BBOX ===', report.settledEnterBBox);
  console.log('=== PULSE 11.2s ===', report.pulse112Investigation.verdict, report.pulse112Investigation.firstTextDrop, '->', report.pulse112Investigation.lastTextDrop);
}

main();
