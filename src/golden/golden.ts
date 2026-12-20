import { createFlowSnapshotRenderer, type FlowSnapshotRenderer } from '../flow/FlowApp';
import { createStyleLabScene, type CameraPresetId } from '../render/StyleLabScene';

type GoldenViewMode = 'split' | 'golden' | 'live' | 'diff';
type GoldenShotKind =
  | 'lab'
  | 'loading'
  | 'shower_mid'
  | 'menu_vista'
  | 'closeup_water'
  | 'closeup_butterflies'
  | 'closeup_smoke'
  | 'closeup_petals';

interface GoldenShotDef {
  id: string;
  sceneId:
    | CameraPresetId
    | 'loading_screen'
    | 'shower_mid'
    | 'menu_vista'
    | 'closeup_water'
    | 'closeup_butterflies'
    | 'closeup_smoke'
    | 'closeup_petals';
  kind: GoldenShotKind;
  title: string;
}

interface ShotStats {
  rockMaskPct: number;
  masonryMaskPct: number;
  meanLuma: number;
  edgePct: number;
}

interface ShotBaselineEntry {
  id: string;
  sceneId: string;
  title: string;
  stats: ShotStats;
}

interface GoldenManifest {
  version: string;
  tag: string;
  recordedAt: string;
  width: number;
  height: number;
  shots: Record<string, ShotBaselineEntry>;
}

interface ShotResult {
  def: GoldenShotDef;
  liveCanvas: HTMLCanvasElement;
  goldenCanvas: HTMLCanvasElement | null;
  diffCanvas: HTMLCanvasElement;
  hasBaseline: boolean;
  diffPct: number;
  meanDelta: number;
  pass: boolean;
  liveStats: ShotStats;
  baseStats?: ShotStats;
}

const SHOT_W = 800;
const SHOT_H = 500;
const DIFF_CHAN_THRESH = 8;
const DIFF_PASS_PCT = 0.5;

const GOLDEN_SHOTS: GoldenShotDef[] = [
  { id: 'forest', sceneId: 'forest', kind: 'lab', title: '1. Forest Woodland' },
  { id: 'meadow', sceneId: 'meadow', kind: 'lab', title: '2. Wildflower Meadow' },
  { id: 'rocks', sceneId: 'stream_bank', kind: 'lab', title: '3. Planar Rocks & Stream' },
  { id: 'wall', sceneId: 'stone_wall', kind: 'lab', title: '4. Dry-Stone Wall (Masonry)' },
  { id: 'cottage', sceneId: 'cottage_garden', kind: 'lab', title: '5. Cottage & Potted Plants' },
  { id: 'orchard', sceneId: 'orchard', kind: 'lab', title: '6. Hedgerow & Orchard' },
  { id: 'flower_lab', sceneId: 'flower_lab', kind: 'lab', title: '7. Flower Lab (14 Species)' },
  { id: 'sky', sceneId: 'sky', kind: 'lab', title: '8. Sky & Horizon' },
  { id: 'loading_screen', sceneId: 'loading_screen', kind: 'loading', title: '9. Loading' },
  { id: 'shower_mid', sceneId: 'shower_mid', kind: 'shower_mid', title: '10. Shower mid (seeded)' },
  { id: 'menu_vista', sceneId: 'menu_vista', kind: 'menu_vista', title: '11. Menu vista' },
  { id: 'closeup_water', sceneId: 'closeup_water', kind: 'closeup_water', title: '12. Closeup: Water & Ripples' },
  { id: 'closeup_butterflies', sceneId: 'closeup_butterflies', kind: 'closeup_butterflies', title: '13. Closeup: Butterflies' },
  { id: 'closeup_smoke', sceneId: 'closeup_smoke', kind: 'closeup_smoke', title: '14. Closeup: Chimney Smoke' },
  { id: 'closeup_petals', sceneId: 'closeup_petals', kind: 'closeup_petals', title: '15. Closeup: Petals & Pollen' },
];

const el = <T extends Element>(id: string): T => {
  const n = document.getElementById(id);
  if (!n) throw new Error(`Missing #${id}`);
  return n as unknown as T;
};

const shotsGrid = el<HTMLDivElement>('shotsGrid');
const summaryPill = el<HTMLSpanElement>('summaryPill');
const statusLine = el<HTMLSpanElement>('statusLine');
const manifestMeta = el<HTMLSpanElement>('manifestMeta');
const captureCanvas = el<HTMLCanvasElement>('captureCanvas');
const titleCaptureCanvas = el<HTMLCanvasElement>('titleCaptureCanvas');
const runAllBtn = el<HTMLButtonElement>('runAllBtn');
const recordBtn = el<HTMLButtonElement>('recordBtn');
const exportReportBtn = el<HTMLButtonElement>('exportReportBtn');
const inspectModal = el<HTMLDivElement>('inspectModal');
const inspectTitle = el<HTMLSpanElement>('inspectTitle');
const closeInspectBtn = el<HTMLButtonElement>('closeInspectBtn');
const modalGolden = el<HTMLCanvasElement>('modalGolden');
const modalLive = el<HTMLCanvasElement>('modalLive');
const modalDiff = el<HTMLCanvasElement>('modalDiff');
const inspectStats = el<HTMLDivElement>('inspectStats');

const lab = createStyleLabScene(captureCanvas);
lab.setSwayPaused(true);
lab.setSize(SHOT_W, SHOT_H);

let flowSnap: FlowSnapshotRenderer | null = null;
function ensureFlowSnap(): FlowSnapshotRenderer {
  if (!flowSnap) flowSnap = createFlowSnapshotRenderer(titleCaptureCanvas);
  return flowSnap;
}

function captureShot(def: GoldenShotDef, dstCanvas: HTMLCanvasElement): { rock: Uint8Array; masonry: Uint8Array } {
  if (def.kind === 'lab') {
    lab.setCameraPreset(def.sceneId as CameraPresetId);
    return lab.captureLiveAtTimeWithMasks(dstCanvas, 0);
  }
  const z = new Uint8Array(SHOT_W * SHOT_H);
  if (def.kind === 'loading') {
    ensureFlowSnap().captureLoading(dstCanvas, 1.65, 0.85);
    return { rock: z, masonry: z };
  }
  if (def.kind === 'shower_mid') {
    ensureFlowSnap().captureShower(dstCanvas, 'A', 2.35, 2026, 1.8, 1.0);
    return { rock: z, masonry: z };
  }
  if (def.kind === 'closeup_water') {
    ensureFlowSnap().captureVistaCloseup(dstCanvas, 'water', 1.4);
    return { rock: z, masonry: z };
  }
  if (def.kind === 'closeup_butterflies') {
    ensureFlowSnap().captureVistaCloseup(dstCanvas, 'butterflies', 1.2);
    return { rock: z, masonry: z };
  }
  if (def.kind === 'closeup_smoke') {
    ensureFlowSnap().captureVistaCloseup(dstCanvas, 'smoke', 2.1);
    return { rock: z, masonry: z };
  }
  if (def.kind === 'closeup_petals') {
    ensureFlowSnap().captureVistaCloseup(dstCanvas, 'petals', 1.2);
    return { rock: z, masonry: z };
  }
  // menu_vista
  ensureFlowSnap().captureMenu(dstCanvas, 1.2, true);
  return { rock: z, masonry: z };
}

let viewMode: GoldenViewMode = 'split';
let lastResults: ShotResult[] = [];
const cardDrawFns: Array<() => void> = [];

function computeShotStats(
  img: ImageData,
  rockMask: Uint8Array,
  masonryMask: Uint8Array,
): ShotStats {
  const w = img.width;
  const h = img.height;
  const d = img.data;
  const n = w * h;

  let rockSum = 0;
  let msnSum = 0;
  let lumaSum = 0;
  const gray = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    rockSum += rockMask[i];
    msnSum += masonryMask[i];
    const p4 = i * 4;
    const g = 0.299 * d[p4] + 0.587 * d[p4 + 1] + 0.114 * d[p4 + 2];
    gray[i] = g;
    lumaSum += g;
  }

  let edges = 0;
  for (let y = 1; y < h - 1; y += 2) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 2) {
      const i = row + x;
      const gx = gray[i + 1] - gray[i - 1];
      const gy = gray[i + w] - gray[i - w];
      if (Math.hypot(gx, gy) > 28) edges++;
    }
  }
  const sampled = Math.floor((h - 2) / 2) * Math.floor((w - 2) / 2);

  return {
    rockMaskPct: Number(((rockSum / n) * 100).toFixed(1)),
    masonryMaskPct: Number(((msnSum / n) * 100).toFixed(1)),
    meanLuma: Number((lumaSum / n).toFixed(1)),
    edgePct: Number(((edges / Math.max(1, sampled)) * 100).toFixed(1)),
  };
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `${url}?t=${Date.now()}`;
  });
}

function computeDiff(
  goldenCanvas: HTMLCanvasElement,
  liveCanvas: HTMLCanvasElement,
  diffCanvas: HTMLCanvasElement,
): { diffPct: number; meanDelta: number } {
  const gCtx = goldenCanvas.getContext('2d', { willReadFrequently: true });
  const lCtx = liveCanvas.getContext('2d', { willReadFrequently: true });
  const dCtx = diffCanvas.getContext('2d');
  if (!gCtx || !lCtx || !dCtx) return { diffPct: 0, meanDelta: 0 };

  const gData = gCtx.getImageData(0, 0, SHOT_W, SHOT_H).data;
  const lData = lCtx.getImageData(0, 0, SHOT_W, SHOT_H).data;
  const out = dCtx.createImageData(SHOT_W, SHOT_H);
  const oData = out.data;

  const n = SHOT_W * SHOT_H;
  let changed = 0;
  let deltaSum = 0;

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    const dr = Math.abs(gData[p] - lData[p]);
    const dg = Math.abs(gData[p + 1] - lData[p + 1]);
    const db = Math.abs(gData[p + 2] - lData[p + 2]);
    const mx = Math.max(dr, dg, db);
    deltaSum += (dr + dg + db) / 3;
    if (mx > DIFF_CHAN_THRESH) {
      changed++;
      const t = Math.min(1, mx / 64);
      oData[p] = 235;
      oData[p + 1] = Math.round(60 + t * 145);
      oData[p + 2] = Math.round(180 * (1 - t));
      oData[p + 3] = 255;
    } else {
      oData[p] = Math.round(lData[p] * 0.25);
      oData[p + 1] = Math.round(lData[p + 1] * 0.25);
      oData[p + 2] = Math.round(lData[p + 2] * 0.25);
      oData[p + 3] = 255;
    }
  }

  dCtx.putImageData(out, 0, 0);
  return {
    diffPct: Number(((changed / n) * 100).toFixed(2)),
    meanDelta: Number((deltaSum / n).toFixed(2)),
  };
}

function renderCardDisplay(res: ShotResult, dispCanvas: HTMLCanvasElement, tagEl: HTMLSpanElement): void {
  const ctx = dispCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, SHOT_W, SHOT_H);

  if (viewMode === 'diff' && res.hasBaseline) {
    ctx.drawImage(res.diffCanvas, 0, 0);
    tagEl.textContent = `DIFF ${res.diffPct.toFixed(2)}%`;
  } else if (viewMode === 'golden' && res.goldenCanvas) {
    ctx.drawImage(res.goldenCanvas, 0, 0);
    tagEl.textContent = 'GOLDEN';
  } else if (viewMode === 'split' && res.goldenCanvas) {
    ctx.drawImage(res.goldenCanvas, 0, 0, SHOT_W / 2, SHOT_H, 0, 0, SHOT_W / 2, SHOT_H);
    ctx.drawImage(res.liveCanvas, SHOT_W / 2, 0, SHOT_W / 2, SHOT_H, SHOT_W / 2, 0, SHOT_W / 2, SHOT_H);
    ctx.fillStyle = '#ead45f';
    ctx.fillRect(SHOT_W / 2 - 2, 0, 4, SHOT_H);
    tagEl.textContent = 'SPLIT (GOLDEN | LIVE)';
  } else {
    ctx.drawImage(res.liveCanvas, 0, 0);
    tagEl.textContent = res.hasBaseline ? 'LIVE (t=0)' : 'LIVE (NO BASELINE)';
  }
}

function openInspect(res: ShotResult): void {
  inspectTitle.textContent = `${res.def.title} — ${res.hasBaseline ? (res.pass ? 'PASS' : 'CHANGED') : 'NO BASELINE'} (${res.diffPct.toFixed(2)}% diff)`;
  const gCtx = modalGolden.getContext('2d');
  const lCtx = modalLive.getContext('2d');
  const dCtx = modalDiff.getContext('2d');
  gCtx?.clearRect(0, 0, SHOT_W, SHOT_H);
  lCtx?.clearRect(0, 0, SHOT_W, SHOT_H);
  dCtx?.clearRect(0, 0, SHOT_W, SHOT_H);
  if (res.goldenCanvas) gCtx?.drawImage(res.goldenCanvas, 0, 0);
  lCtx?.drawImage(res.liveCanvas, 0, 0);
  dCtx?.drawImage(res.diffCanvas, 0, 0);

  const bs = res.baseStats;
  const ls = res.liveStats;
  inspectStats.textContent =
    `Pixel Diff: ${res.diffPct.toFixed(2)}% (mean Δ ${res.meanDelta.toFixed(2)}) · ` +
    `Luma: ${ls.meanLuma}${bs ? ` (Δ ${(ls.meanLuma - bs.meanLuma).toFixed(1)})` : ''} · ` +
    `Edge: ${ls.edgePct}%${bs ? ` (Δ ${(ls.edgePct - bs.edgePct).toFixed(1)}%)` : ''} · ` +
    `Rock ID: ${ls.rockMaskPct}% · Masonry ID: ${ls.masonryMaskPct}%`;
  inspectModal.classList.remove('hidden');
}

function renderResults(results: ShotResult[]): void {
  shotsGrid.innerHTML = '';
  cardDrawFns.length = 0;

  let passCount = 0;
  let baselineCount = 0;

  for (const res of results) {
    if (res.hasBaseline) {
      baselineCount++;
      if (res.pass) passCount++;
    }

    const card = document.createElement('article');
    card.className = 'shot-card';

    const head = document.createElement('div');
    head.className = 'shot-head';
    const title = document.createElement('span');
    title.textContent = res.def.title;
    const badge = document.createElement('span');
    if (!res.hasBaseline) {
      badge.className = 'badge-none';
      badge.textContent = 'NO BASELINE';
    } else if (res.pass) {
      badge.className = 'badge-pass';
      badge.textContent = `${res.diffPct.toFixed(1)}% diff PASS`;
    } else {
      badge.className = 'badge-changed';
      badge.textContent = `${res.diffPct.toFixed(1)}% CHANGED`;
    }
    head.append(title, badge);

    const stage = document.createElement('div');
    stage.className = 'shot-stage';
    const dispCanvas = document.createElement('canvas');
    dispCanvas.width = SHOT_W;
    dispCanvas.height = SHOT_H;
    const tag = document.createElement('span');
    tag.className = 'shot-tag';
    stage.append(dispCanvas, tag);
    stage.addEventListener('click', () => openInspect(res));

    const draw = () => renderCardDisplay(res, dispCanvas, tag);
    draw();
    cardDrawFns.push(draw);

    const bs = res.baseStats;
    const ls = res.liveStats;
    const delta = (a: number, b?: number, unit = '') =>
      b === undefined ? '' : ` (Δ ${(a - b >= 0 ? '+' : '')}${(a - b).toFixed(1)}${unit})`;

    const metrics = document.createElement('div');
    metrics.className = 'shot-metrics';
    metrics.innerHTML = `
      <div class="sm-cell"><strong>LUMA</strong>${ls.meanLuma}${delta(ls.meanLuma, bs?.meanLuma)}</div>
      <div class="sm-cell"><strong>EDGE %</strong>${ls.edgePct}%${delta(ls.edgePct, bs?.edgePct, '%')}</div>
      <div class="sm-cell"><strong>ROCK ID</strong>${ls.rockMaskPct}%</div>
      <div class="sm-cell"><strong>MSN ID</strong>${ls.masonryMaskPct}%</div>
    `;

    card.append(head, stage, metrics);
    shotsGrid.appendChild(card);
  }

  if (baselineCount === 0) {
    summaryPill.textContent = `0 / ${results.length} BASELINES`;
    summaryPill.className = 'summary-pill';
  } else if (passCount === results.length) {
    summaryPill.textContent = `${results.length} / ${results.length} PASS (0.0%–${Math.max(...results.map((r) => r.diffPct)).toFixed(1)}%)`;
    summaryPill.className = 'summary-pill pass';
  } else {
    summaryPill.textContent = `${passCount} / ${results.length} PASS`;
    summaryPill.className = 'summary-pill fail';
  }
}

async function runAll(): Promise<ShotResult[]> {
  statusLine.textContent = `Rendering ${GOLDEN_SHOTS.length} deterministic shots (t=0, 800×500)…`;
  let manifest: GoldenManifest | null = null;
  try {
    const r = await fetch(`/golden/golden-manifest.json?t=${Date.now()}`);
    if (r.ok) manifest = (await r.json()) as GoldenManifest;
  } catch {
    manifest = null;
  }
  manifestMeta.textContent = manifest
    ? `Baseline: ${manifest.tag} · ${manifest.recordedAt.slice(0, 19).replace('T', ' ')}`
    : 'Baseline: none saved yet (click RECORD BASELINES)';

  const results: ShotResult[] = [];
  for (const def of GOLDEN_SHOTS) {
    const liveCanvas = document.createElement('canvas');
    liveCanvas.width = SHOT_W;
    liveCanvas.height = SHOT_H;
    const masks = captureShot(def, liveCanvas);
    const lCtx = liveCanvas.getContext('2d', { willReadFrequently: true });
    const imgData = lCtx!.getImageData(0, 0, SHOT_W, SHOT_H);
    const liveStats = computeShotStats(imgData, masks.rock, masks.masonry);

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = SHOT_W;
    diffCanvas.height = SHOT_H;

    let goldenCanvas: HTMLCanvasElement | null = null;
    let diffPct = 0;
    let meanDelta = 0;
    let hasBaseline = false;

    const gImg = await loadImage(`/golden/shots/${def.id}.png`);
    if (gImg) {
      hasBaseline = true;
      goldenCanvas = document.createElement('canvas');
      goldenCanvas.width = SHOT_W;
      goldenCanvas.height = SHOT_H;
      goldenCanvas.getContext('2d')?.drawImage(gImg, 0, 0, SHOT_W, SHOT_H);
      const d = computeDiff(goldenCanvas, liveCanvas, diffCanvas);
      diffPct = d.diffPct;
      meanDelta = d.meanDelta;
    }

    results.push({
      def,
      liveCanvas,
      goldenCanvas,
      diffCanvas,
      hasBaseline,
      diffPct,
      meanDelta,
      pass: hasBaseline && diffPct <= DIFF_PASS_PCT,
      liveStats,
      baseStats: manifest?.shots?.[def.id]?.stats,
    });
  }

  lastResults = results;
  renderResults(results);
  statusLine.textContent = `Done · ${results.filter((r) => r.pass).length}/${results.length} PASS · deterministic t=0 · 800×500`;
  return results;
}

async function recordBaselines(): Promise<{ ok: boolean; saved: string[] }> {
  statusLine.textContent = `Recording ${GOLDEN_SHOTS.length} golden baselines to public/golden/…`;
  const shots: Array<{ id: string; dataUrl: string }> = [];
  const manifestShots: Record<string, ShotBaselineEntry> = {};

  for (const def of GOLDEN_SHOTS) {
    const c = document.createElement('canvas');
    c.width = SHOT_W;
    c.height = SHOT_H;
    const masks = captureShot(def, c);
    const imgData = c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, SHOT_W, SHOT_H);
    const stats = computeShotStats(imgData, masks.rock, masks.masonry);
    shots.push({ id: def.id, dataUrl: c.toDataURL('image/png') });
    manifestShots[def.id] = { id: def.id, sceneId: def.sceneId, title: def.title, stats };
  }

  const manifest: GoldenManifest = {
    version: '1.0',
    tag: 'style-lock-v1',
    recordedAt: new Date().toISOString(),
    width: SHOT_W,
    height: SHOT_H,
    shots: manifestShots,
  };

  const resp = await fetch('/api/golden/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ shots, manifest }),
  });
  const json = (await resp.json()) as { ok: boolean; saved?: string[]; error?: string };
  if (!resp.ok || !json.ok) {
    statusLine.textContent = `Save failed: ${json.error ?? resp.statusText}`;
    return { ok: false, saved: [] };
  }
  await runAll();
  return { ok: true, saved: json.saved ?? [] };
}

document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.gmode as GoldenViewMode;
    if (!m) return;
    viewMode = m;
    document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.gmode === m);
    });
    cardDrawFns.forEach((fn) => fn());
  });
});

runAllBtn.addEventListener('click', () => void runAll());
recordBtn.addEventListener('click', () => void recordBaselines());
exportReportBtn.addEventListener('click', () => {
  const payload = lastResults.map((r) => ({
    id: r.def.id,
    sceneId: r.def.sceneId,
    hasBaseline: r.hasBaseline,
    diffPct: r.diffPct,
    meanDelta: r.meanDelta,
    pass: r.pass,
    liveStats: r.liveStats,
    baseStats: r.baseStats,
  }));
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'golden-report.json';
  a.click();
  URL.revokeObjectURL(url);
});
closeInspectBtn.addEventListener('click', () => inspectModal.classList.add('hidden'));
inspectModal.addEventListener('click', (e) => {
  if (e.target === inspectModal) inspectModal.classList.add('hidden');
});

(window as unknown as Record<string, unknown>).__goldenApi = {
  runAll,
  recordBaselines,
  getResults: () =>
    lastResults.map((r) => ({
      id: r.def.id,
      hasBaseline: r.hasBaseline,
      diffPct: r.diffPct,
      meanDelta: r.meanDelta,
      pass: r.pass,
      liveStats: r.liveStats,
    })),
};

void runAll();
