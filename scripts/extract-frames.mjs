import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpegPath from 'ffmpeg-static';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const assetDir = path.join(rootDir, 'Asset');
const outRoot = path.join(rootDir, 'reference', 'frames');

const UPLOAD_DIR =
  'C:/Users/DANG ANH KHOA/.gemini/antigravity/brain/c90d59b6-e5d6-4245-bedd-757f511b8782/.user_uploaded';

const STILLS = [
  { id: 'ref_01', file: 'media_1797687316718_2fe23658.jpg' },
  { id: 'ref_02', file: 'media_1797687316770_343e1501.jpg' },
  { id: 'ref_03', file: 'media_1797687316802_98fc953f.jpg' },
  { id: 'ref_04', file: 'media_1797687316835_dded7196.jpg' },
  { id: 'ref_05', file: 'media_1797687316924_fd3b351c.jpg' },
  { id: 'ref_06', file: 'media_1797687316969_18964614.jpg' },
];

const VIDEOS = [
  { id: 'loading', file: 'ref_loading.mp4', fps: 10 },
  { id: 'walk', file: 'ref_walk.mp4', fps: 10 },
  { id: 'play', file: 'ref_play.mp4', fps: 10 },
];

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function clearPngs(dir) {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    if (name.endsWith('.png') || name.endsWith('.jpg')) {
      fs.unlinkSync(path.join(dir, name));
    }
  }
}

function parseVideoMeta(filePath) {
  const probe = spawnSync(ffmpegPath, ['-hide_banner', '-i', filePath], {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  const text = `${probe.stdout ?? ''}\n${probe.stderr ?? ''}`;
  const durMatch = text.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  let durationSec = 0;
  if (durMatch) {
    durationSec =
      Number(durMatch[1]) * 3600 +
      Number(durMatch[2]) * 60 +
      Number(durMatch[3]);
  }
  const streamMatch = text.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  const width = streamMatch ? Number(streamMatch[1]) : 0;
  const height = streamMatch ? Number(streamMatch[2]) : 0;
  const fpsMatch = text.match(/([\d.]+)\s*fps/);
  const sourceFps = fpsMatch ? Number(fpsMatch[1]) : 0;
  const sizeBytes = fs.statSync(filePath).size;
  return { durationSec: Number(durationSec.toFixed(3)), width, height, sourceFps, sizeBytes };
}

function parseImageSize(filePath) {
  const probe = spawnSync(ffmpegPath, ['-hide_banner', '-i', filePath], {
    encoding: 'utf8',
  });
  const text = `${probe.stdout ?? ''}\n${probe.stderr ?? ''}`;
  const m = text.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  return {
    width: m ? Number(m[1]) : 0,
    height: m ? Number(m[2]) : 0,
  };
}

function main() {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary path is missing');
  }
  console.log(`Using ffmpeg: ${ffmpegPath}`);

  const stillsDir = path.join(outRoot, 'stills');
  ensureDir(stillsDir);
  clearPngs(stillsDir);

  const meta = {
    extractedAt: new Date().toISOString(),
    fps: 10,
    stills: [],
    videos: {},
  };

  for (const s of STILLS) {
    const src = path.join(UPLOAD_DIR, s.file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing uploaded still: ${src}`);
    }
    const dstJpg = path.join(stillsDir, `${s.id}.jpg`);
    const dstPng = path.join(stillsDir, `${s.id}.png`);
    fs.copyFileSync(src, dstJpg);
    const res = spawnSync(
      ffmpegPath,
      ['-hide_banner', '-loglevel', 'error', '-y', '-i', dstJpg, dstPng],
      { encoding: 'utf8' },
    );
    if (res.status !== 0) {
      throw new Error(`Failed converting ${s.id}: ${res.stderr}`);
    }
    const dims = parseImageSize(dstPng);
    meta.stills.push({
      id: s.id,
      jpgPath: `/reference/frames/stills/${s.id}.jpg`,
      pngPath: `/reference/frames/stills/${s.id}.png`,
      width: dims.width,
      height: dims.height,
      sizeBytes: fs.statSync(dstJpg).size,
    });
    console.log(`Still ${s.id}: ${dims.width}x${dims.height}`);
  }

  for (const v of VIDEOS) {
    const src = path.join(assetDir, v.file);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing video: ${src}`);
    }
    const dir = path.join(outRoot, v.id);
    ensureDir(dir);
    clearPngs(dir);

    const vMeta = parseVideoMeta(src);
    console.log(
      `Extracting ${v.file} (${vMeta.width}x${vMeta.height}, ${vMeta.durationSec}s @ ${vMeta.sourceFps}fps) at ${v.fps}fps...`,
    );
    const res = spawnSync(
      ffmpegPath,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        src,
        '-vf',
        `fps=${v.fps}`,
        '-start_number',
        '1',
        path.join(dir, 'frame_%04d.png'),
      ],
      { encoding: 'utf8' },
    );
    if (res.status !== 0) {
      throw new Error(`Failed extracting ${v.file}: ${res.stderr}`);
    }
    const frames = fs.readdirSync(dir).filter((f) => /^frame_\d+\.png$/.test(f)).sort();
    meta.videos[v.id] = {
      file: v.file,
      ...vMeta,
      extractFps: v.fps,
      frameCount: frames.length,
      dirPath: `/reference/frames/${v.id}`,
      pattern: `/reference/frames/${v.id}/frame_{index}.png`,
    };
    console.log(`Extracted ${frames.length} frames -> reference/frames/${v.id}/`);
  }

  const metaPath = path.join(outRoot, 'meta.json');
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
  console.log(`Wrote ${metaPath}`);
}

main();
