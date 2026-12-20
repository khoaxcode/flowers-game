import {
  ART_DIRECTOR_RUBRIC,
  FLOWER_PALETTE,
  INK_METRICS,
  NATURE_PALETTE,
  PALETTE,
  SHADING,
  VEG_INK_SCALE,
} from '../core/styleTokens';
import {
  CAMERA_PRESETS,
  createStyleLabScene,
  type CameraPresetId,
} from '../render/StyleLabScene';
import { type StyleLabParams } from '../render/InkPipeline';
import {
  evaluateClassMetrics,
  evaluateMasonryMetrics,
  getNormSizeForRef,
  HIST_BIN_LABELS,
  segmentClasses,
  type ClassMetricsReport,
  type MetricClassId,
  type MetricTabId,
  type SceneMetricsReport,
} from './metricsEngine';
import { mountFlowComparePanel, type FlowPanelHandle } from './flowCompare';
import { REFERENCE_PRESETS, type ReferencePreset, videoFrameSrc } from './referenceManifest';

type ViewMode = 'split' | 'onion' | 'side' | 'flow';

interface MetaJson {
  videos?: Record<string, { frameCount: number; durationSec: number }>;
}

const el = <T extends Element>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as unknown as T;
};

const refSelect = el<HTMLSelectElement>('refSelect');
const prevBtn = el<HTMLButtonElement>('prevBtn');
const nextBtn = el<HTMLButtonElement>('nextBtn');
const camSelect = el<HTMLSelectElement>('camSelect');
const debugSelect = el<HTMLSelectElement>('debugSelect');
const aspectBtn = el<HTMLButtonElement>('aspectBtn');
const gridBtn = el<HTMLButtonElement>('gridBtn');
const tuneBtn = el<HTMLButtonElement>('tuneBtn');
const paletteBtn = el<HTMLButtonElement>('paletteBtn');
const metricsBtn = el<HTMLButtonElement>('metricsBtn');
const rubricBtn = el<HTMLButtonElement>('rubricBtn');
const swayBtn = el<HTMLButtonElement>('swayBtn');
const exportStyleBtn = el<HTMLButtonElement>('exportStyleBtn');
const importStyleBtn = el<HTMLButtonElement>('importStyleBtn');
const importStyleInput = el<HTMLInputElement>('importStyleInput');
const tuneDrawer = el<HTMLElement>('tuneDrawer');
const tuneList = el<HTMLDivElement>('tuneList');
const metricsDrawer = el<HTMLElement>('metricsDrawer');
const cropBoxesBtn = el<HTMLButtonElement>('cropBoxesBtn');
const recomputeBtn = el<HTMLButtonElement>('recomputeBtn');
const metricsStatus = el<HTMLDivElement>('metricsStatus');
const activeClassTitle = el<HTMLSpanElement>('activeClassTitle');
const classMetricTable = el<HTMLTableElement>('classMetricTable');
const zoomAllBtn = el<HTMLButtonElement>('zoomAllBtn');
const histBadge = el<HTMLSpanElement>('histBadge');
const histChart = el<HTMLDivElement>('histChart');
const palBadge = el<HTMLSpanElement>('palBadge');
const palRefBar = el<HTMLDivElement>('palRefBar');
const palLiveBar = el<HTMLDivElement>('palLiveBar');
const maskCovNote = el<HTMLSpanElement>('maskCovNote');
const cropPairsGrid = el<HTMLDivElement>('cropPairsGrid');
const dotFoliage = el<HTMLElement>('dotFoliage');
const dotGround = el<HTMLElement>('dotGround');
const dotRock = el<HTMLElement>('dotRock');
const dotMasonry = el<HTMLElement>('dotMasonry');
const cropModal = el<HTMLDivElement>('cropModal');
const cropModalTitle = el<HTMLSpanElement>('cropModalTitle');
const closeCropModalBtn = el<HTMLButtonElement>('closeCropModalBtn');
const cropModalPairs = el<HTMLDivElement>('cropModalPairs');
const cropModalStats = el<HTMLDivElement>('cropModalStats');
const scrubberBar = el<HTMLDivElement>('scrubberBar');
const seqLabel = el<HTMLSpanElement>('seqLabel');
const seqRange = el<HTMLInputElement>('seqRange');
const seqReadout = el<HTMLSpanElement>('seqReadout');
const stepBackBtn = el<HTMLButtonElement>('playPauseSeqBtn');
const stepFwdBtn = el<HTMLButtonElement>('stepFwdSeqBtn');
const stageShell = el<HTMLDivElement>('stageShell');
const stage = el<HTMLDivElement>('stage');
const sequencePanelEl = el<HTMLElement>('sequencePanel');
const refPane = el<HTMLDivElement>('refPane');
const livePane = el<HTMLDivElement>('livePane');
const refImg = el<HTMLImageElement>('refImg');
const refBadgeName = el<HTMLSpanElement>('refBadgeName');
const liveCanvas = el<HTMLCanvasElement>('liveCanvas');
const liveStats = el<HTMLSpanElement>('liveStats');
const guidesSvg = el<SVGSVGElement>('guidesSvg');
const tiltGuideLine = document.getElementById('tiltGuideLine') as SVGLineElement | null;
const tiltRange = el<HTMLInputElement>('tiltRange');
const tiltVal = el<HTMLElement>('tiltVal');
const splitHandle = el<HTMLDivElement>('splitHandle');
const eyedropper = el<HTMLDivElement>('eyedropper');
const eyeSwatch = el<HTMLSpanElement>('eyeSwatch');
const eyeText = el<HTMLSpanElement>('eyeText');
const rubricDrawer = el<HTMLElement>('rubricDrawer');
const rubricList = el<HTMLDivElement>('rubricList');
const onionWrap = el<HTMLSpanElement>('onionWrap');
const onionRange = el<HTMLInputElement>('onionRange');
const onionVal = el<HTMLElement>('onionVal');
const refNote = el<HTMLDivElement>('refNote');
const pixelReadout = el<HTMLDivElement>('pixelReadout');
const paletteBar = el<HTMLElement>('paletteBar');
const swatchRow = el<HTMLDivElement>('swatchRow');

const lab = createStyleLabScene(liveCanvas);

let mode: ViewMode = 'split';
let splitPct = 50;
let matchAspect = true;
let swayPaused = false;
let currentPresetIdx = 0;
let activeSeq: 'loading' | 'walk' | 'play' | 'nature' | null = null;
let activeFrameIdx = 1;
let refNaturalW = 1651;
let refNaturalH = 1068;
let videoCounts: Record<string, number> = { loading: 133, walk: 351, play: 361, nature: 220 };

const tuneBindings: Array<{ key: string; input: HTMLInputElement; valSpan: HTMLSpanElement; step: number; unit: string }> = [];

const sampleCanvas = document.createElement('canvas');
const sampleCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
let sampleReady = false;
let showCropBoxes = false;
let activeMetricClass: MetricTabId = 'foliage';
let lastMetricsReport: SceneMetricsReport | null = null;
let metricsTimer = 0;

const normRefCanvas = document.createElement('canvas');
const normRefCtx = normRefCanvas.getContext('2d', { willReadFrequently: true });
const normLiveCanvas = document.createElement('canvas');
const normLiveCtx = normLiveCanvas.getContext('2d', { willReadFrequently: true });

let cropBoxEls: HTMLDivElement[] = [];

function clearCropBoxes(): void {
  for (const b of cropBoxEls) b.remove();
  cropBoxEls = [];
}

function renderCropBoxes(normW: number, normH: number): void {
  clearCropBoxes();
  if (!showCropBoxes || !lastMetricsReport) return;
  if (activeMetricClass === 'masonry') {
    const mr = lastMetricsReport.masonry;
    if (!mr.applicable) return;
    mr.crops.forEach((r, idx) => {
      const div = document.createElement('div');
      div.className = 'crop-overlay-box masonry';
      div.style.left = `${(r.x / normW) * 100}%`;
      div.style.top = `${(r.y / normH) * 100}%`;
      div.style.width = `${(r.w / normW) * 100}%`;
      div.style.height = `${(r.h / normH) * 100}%`;
      const lbl = document.createElement('span');
      lbl.className = 'crop-overlay-label';
      lbl.textContent = `LIVE M${idx + 1}`;
      div.appendChild(lbl);
      (mode === 'side' ? livePane : stage).appendChild(div);
      cropBoxEls.push(div);
    });
    return;
  }
  const clsReport = lastMetricsReport[activeMetricClass];
  if (!clsReport.applicable) return;
  const prefix = activeMetricClass === 'foliage' ? 'F' : activeMetricClass === 'ground' ? 'G' : 'R';

  const drawSet = (pane: HTMLElement, rects: Array<{ x: number; y: number; w: number; h: number }>, tag: string) => {
    rects.forEach((r, idx) => {
      const div = document.createElement('div');
      div.className = `crop-overlay-box ${activeMetricClass}`;
      div.style.left = `${(r.x / normW) * 100}%`;
      div.style.top = `${(r.y / normH) * 100}%`;
      div.style.width = `${(r.w / normW) * 100}%`;
      div.style.height = `${(r.h / normH) * 100}%`;
      const lbl = document.createElement('span');
      lbl.className = 'crop-overlay-label';
      lbl.textContent = `${tag} ${prefix}${idx + 1}`;
      div.appendChild(lbl);
      pane.appendChild(div);
      cropBoxEls.push(div);
    });
  };

  if (mode === 'side') {
    drawSet(refPane, clsReport.ref.crops, 'REF');
    drawSet(livePane, clsReport.live.crops, 'LIVE');
  } else {
    drawSet(stage, clsReport.live.crops, 'LIVE');
  }
}

function renderMetricTable(table: HTMLTableElement, res: ClassMetricsReport): void {
  const row = (
    label: string,
    m: { ref: number; live: number; ratioPct: number; pass: boolean },
    unit = '',
  ): string =>
    `<tr>
      <td>${label}</td>
      <td>${m.ref}${unit}</td>
      <td>${m.live}${unit}</td>
      <td>${m.ratioPct}%</td>
      <td><span class="${m.pass ? 'badge-pass' : 'badge-fail'}">${m.pass ? 'PASS' : 'FAIL'}</span></td>
    </tr>`;
  table.innerHTML = `
    <thead>
      <tr><th>Metric</th><th>REF</th><th>LIVE</th><th>%</th><th>70–130%</th></tr>
    </thead>
    <tbody>
      ${row('Edge >60 /10k', res.edge)}
      ${row('Ink marks /10k', res.ink)}
      ${row('Tonal reg. /10k', res.tonal)}
      ${row('Line W mean', res.lineWidthMean, 'px')}
      ${row('Line W std', res.lineWidthStd, 'px')}
    </tbody>`;
}

function renderActiveClassPanel(): void {
  if (!lastMetricsReport) return;

  // Update tab status dots (neutral grey .na when not applicable)
  dotFoliage.className = `tab-dot ${!lastMetricsReport.foliage.applicable ? 'na' : lastMetricsReport.foliage.allPass ? 'pass' : 'fail'}`;
  dotGround.className = `tab-dot ${!lastMetricsReport.ground.applicable ? 'na' : lastMetricsReport.ground.allPass ? 'pass' : 'fail'}`;
  dotRock.className = `tab-dot ${!lastMetricsReport.rock.applicable ? 'na' : lastMetricsReport.rock.allPass ? 'pass' : 'fail'}`;
  dotMasonry.className = `tab-dot ${lastMetricsReport.masonry.applicable ? 'pass' : 'na'}`;

  const renderPal = (elBar: HTMLDivElement, pal: Array<{ hex: string; share: number }>) => {
    elBar.innerHTML = pal
      .map((c) => `<div class="pal-seg" style="width:${(c.share * 100).toFixed(1)}%;background:${c.hex}" title="${c.hex} (${Math.round(c.share * 100)}%)"></div>`)
      .join('');
  };

  if (activeMetricClass === 'masonry') {
    const m = lastMetricsReport.masonry;
    activeClassTitle.textContent = m.applicable
      ? `MASONRY — LIVE OBJECT-ID (${m.crops.length} crops)`
      : 'MASONRY — LIVE OBJECT-ID';
    maskCovNote.textContent = `mask ${m.maskPct}%`;
    if (!m.applicable) {
      classMetricTable.innerHTML = `<tbody><tr><td><div class="na-banner">${m.naReason ?? 'N/A'}</div></td></tr></tbody>`;
      histBadge.textContent = 'N/A';
      histBadge.className = 'badge-na';
      histChart.innerHTML = '<div class="masonry-note">No masonry objects (>= 3%) in this view. Try Dry-Stone Wall or Cottage Garden.</div>';
      palBadge.textContent = 'N/A';
      palBadge.className = 'badge-na';
      palRefBar.innerHTML = '';
      palLiveBar.innerHTML = '';
      cropPairsGrid.innerHTML = '';
      renderCropBoxes(m.normW, m.normH);
      return;
    }
    classMetricTable.innerHTML = `
      <thead><tr><th>Masonry (LIVE)</th><th>Value</th><th>Spec</th></tr></thead>
      <tbody>
        <tr><td>Mask Coverage</td><td>${m.maskPct}%</td><td>≥ 3%</td></tr>
        <tr><td>Line W mean</td><td>${m.lineWidthMean}px</td><td>eye check</td></tr>
        <tr><td>Line W std</td><td>${m.lineWidthStd}px</td><td>varied</td></tr>
        <tr><td>Edge &gt;60 /10k</td><td>${m.edgePer10k}</td><td>eye check</td></tr>
        <tr><td>Ink marks /10k</td><td>${m.inkPer10k}</td><td>sparse</td></tr>
        <tr><td>Tonal reg. /10k</td><td>${m.tonalPer10k}</td><td>±5% stones</td></tr>
      </tbody>`;
    histBadge.textContent = 'EYE CHECK';
    histBadge.className = 'badge-na';
    histChart.innerHTML = '<div class="masonry-note">Reference has no stone walls — judge masonry by eye + line width + palette (±5% tone shifts, sparse joint lines, moss caps, crevice plants).</div>';
    palBadge.textContent = 'LIVE PAL';
    palBadge.className = 'badge-pass';
    palRefBar.innerHTML = '<div class="pal-seg" style="width:100%;background:#8c9995" title="No masonry in REF"></div>';
    renderPal(palLiveBar, m.palette);

    cropPairsGrid.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'masonry-crops-grid';
    m.crops.forEach((lc) => {
      const cLive = document.createElement('canvas');
      cLive.width = lc.w;
      cLive.height = lc.h;
      cLive.getContext('2d')?.drawImage(normLiveCanvas, lc.x, lc.y, lc.w, lc.h, 0, 0, lc.w, lc.h);
      grid.appendChild(cLive);
    });
    cropPairsGrid.appendChild(grid);
    renderCropBoxes(m.normW, m.normH);
    return;
  }

  const r = lastMetricsReport[activeMetricClass];
  if (!r.applicable) {
    activeClassTitle.textContent = `${activeMetricClass.toUpperCase()} — N/A (< 8% MASK)`;
    maskCovNote.textContent = `mask ${r.ref.totalMaskPct}% / ${r.live.totalMaskPct}%`;
    classMetricTable.innerHTML = `<tbody><tr><td><div class="na-banner">${r.naReason ?? 'N/A'}</div></td></tr></tbody>`;
    histBadge.textContent = 'N/A';
    histBadge.className = 'badge-na';
    histChart.innerHTML = '';
    palBadge.textContent = 'N/A';
    palBadge.className = 'badge-na';
    palRefBar.innerHTML = '';
    palLiveBar.innerHTML = '';
    cropPairsGrid.innerHTML = '';
    renderCropBoxes(r.normW, r.normH);
    return;
  }

  const maskNote = activeMetricClass === 'rock' ? `ID mask ${r.ref.totalMaskPct}% / ${r.live.totalMaskPct}%` : `mask ${r.ref.totalMaskPct}% / ${r.live.totalMaskPct}%`;
  activeClassTitle.textContent = `${activeMetricClass.toUpperCase()} — PER 10K MASKED PX (${r.pairCount} pairs)`;
  maskCovNote.textContent = maskNote;
  renderMetricTable(classMetricTable, r);

  // Histogram
  histBadge.textContent = `${r.histOverlapPct}% ${r.histPass ? 'PASS' : 'FAIL'}`;
  histBadge.className = r.histPass ? 'badge-pass' : 'badge-fail';
  const maxBin = Math.max(0.05, ...r.ref.sizeHist, ...r.live.sizeHist);
  histChart.innerHTML = HIST_BIN_LABELS.map((lbl, i) => {
    const rh = Math.max(2, Math.round((r.ref.sizeHist[i] / maxBin) * 44));
    const lh = Math.max(2, Math.round((r.live.sizeHist[i] / maxBin) * 44));
    return `<div class="hist-col">
      <div class="hist-bars">
        <div class="hist-bar ref" style="height:${rh}px" title="REF ${Math.round(r.ref.sizeHist[i] * 100)}%"></div>
        <div class="hist-bar live" style="height:${lh}px" title="LIVE ${Math.round(r.live.sizeHist[i] * 100)}%"></div>
      </div>
      <span class="hist-lbl">${lbl}</span>
    </div>`;
  }).join('');

  // Palette coverage bars
  palBadge.textContent = `${r.paletteOverlapPct}% (≥${r.paletteThresholdPct}%) ${r.palettePass ? 'PASS' : 'FAIL'}`;
  palBadge.className = r.palettePass ? 'badge-pass' : 'badge-fail';
  renderPal(palRefBar, r.ref.palette);
  renderPal(palLiveBar, r.live.palette);

  // 4 Auto-matched crop pair thumbnails
  cropPairsGrid.innerHTML = '';
  for (let i = 0; i < r.pairCount; i++) {
    const rc = r.ref.crops[i];
    const lc = r.live.crops[i];
    const row = document.createElement('div');
    row.className = 'crop-pair-row';
    const idxSpan = document.createElement('span');
    idxSpan.className = 'crop-pair-idx';
    idxSpan.textContent = String(i + 1);
    const cRef = document.createElement('canvas');
    cRef.width = rc.w;
    cRef.height = rc.h;
    cRef.getContext('2d')?.drawImage(normRefCanvas, rc.x, rc.y, rc.w, rc.h, 0, 0, rc.w, rc.h);
    const cLive = document.createElement('canvas');
    cLive.width = lc.w;
    cLive.height = lc.h;
    cLive.getContext('2d')?.drawImage(normLiveCanvas, lc.x, lc.y, lc.w, lc.h, 0, 0, lc.w, lc.h);
    row.append(idxSpan, cRef, cLive);
    row.addEventListener('click', () => openCropModal(activeMetricClass as MetricClassId));
    cropPairsGrid.appendChild(row);
  }

  renderCropBoxes(r.normW, r.normH);
}

function runMetricsNow(): SceneMetricsReport | null {
  if (!sampleReady || !normRefCtx || !normLiveCtx) {
    metricsStatus.textContent = 'Waiting for reference frame to load…';
    return null;
  }
  const preset = REFERENCE_PRESETS[currentPresetIdx];
  const { w: normW, h: normH } = getNormSizeForRef(refNaturalW, refNaturalH);
  normRefCanvas.width = normW;
  normRefCanvas.height = normH;
  normLiveCanvas.width = normW;
  normLiveCanvas.height = normH;

  normRefCtx.drawImage(refImg, 0, 0, normW, normH);
  // Render LIVE color AND read back exact MRT object-ID masks (rock + masonry)
  const liveObjMasks = lab.captureLiveWithMasks(normLiveCanvas);

  const refImgData = normRefCtx.getImageData(0, 0, normW, normH);
  const liveImgData = normLiveCtx.getImageData(0, 0, normW, normH);
  const refMasks = segmentClasses(refImgData);
  const liveMasks = segmentClasses(liveImgData);

  const foliage = evaluateClassMetrics('foliage', refImgData, refMasks.foliage, liveImgData, liveMasks.foliage);
  const ground = evaluateClassMetrics('ground', refImgData, refMasks.ground, liveImgData, liveMasks.ground);
  // A.1: LIVE rock mask strictly from Object-ID buffer (natural rocks only, NEVER colour!)
  const rock = evaluateClassMetrics('rock', refImgData, refMasks.rock, liveImgData, liveObjMasks.rock);
  const masonry = evaluateMasonryMetrics(liveImgData, liveObjMasks.masonry);

  const report: SceneMetricsReport = {
    presetId: preset.id,
    normW,
    normH,
    foliage,
    ground,
    rock,
    masonry,
    allPass: foliage.allPass && ground.allPass && rock.allPass,
  };
  lastMetricsReport = report;

  const failSummary = (r: ClassMetricsReport) =>
    !r.applicable
      ? 'N/A'
      : [
          !r.edge.pass && 'edge',
          !r.ink.pass && 'ink',
          !r.tonal.pass && 'reg',
          !r.lineWidthMean.pass && 'lw',
          !r.lineWidthStd.pass && 'lwStd',
          !r.histPass && 'hist',
          !r.palettePass && 'pal',
        ]
          .filter(Boolean)
          .join(',') || 'PASS';

  metricsStatus.textContent =
    `${preset.id} · FOL: ${failSummary(foliage)} · GND: ${failSummary(ground)} · ` +
    `RCK: ${failSummary(rock)}${masonry.applicable ? ` · MSN: ${masonry.maskPct}%` : ''}`;

  renderActiveClassPanel();
  return report;
}

function scheduleMetrics(): void {
  if (metricsDrawer.classList.contains('hidden')) return;
  window.clearTimeout(metricsTimer);
  metricsTimer = window.setTimeout(() => runMetricsNow(), 320);
}

function openCropModal(kind: MetricClassId): void {
  const report = lastMetricsReport ?? runMetricsNow();
  if (!report) return;
  const r = report[kind];
  cropModalTitle.textContent = `${report.presetId} · ${kind.toUpperCase()} — 4 AUTO-MATCHED 100%-ZOOM PAIRS (240×180)`;
  cropModalPairs.innerHTML = '';
  for (let i = 0; i < r.pairCount; i++) {
    const rc = r.ref.crops[i];
    const lc = r.live.crops[i];
    const box = document.createElement('div');
    box.className = 'crop-modal-pair-box';
    const head = document.createElement('div');
    head.className = 'pair-head';
    head.textContent = `PAIR #${i + 1} · REF (${rc.x},${rc.y} ${Math.round(rc.coverage * 100)}%) vs LIVE (${lc.x},${lc.y} ${Math.round(lc.coverage * 100)}%)`;
    const grid = document.createElement('div');
    grid.className = 'pair-canvases';
    const cRef = document.createElement('canvas');
    cRef.width = rc.w;
    cRef.height = rc.h;
    cRef.getContext('2d')?.drawImage(normRefCanvas, rc.x, rc.y, rc.w, rc.h, 0, 0, rc.w, rc.h);
    const cLive = document.createElement('canvas');
    cLive.width = lc.w;
    cLive.height = lc.h;
    cLive.getContext('2d')?.drawImage(normLiveCanvas, lc.x, lc.y, lc.w, lc.h, 0, 0, lc.w, lc.h);
    grid.append(cRef, cLive);
    box.append(head, grid);
    cropModalPairs.appendChild(box);
  }
  cropModalStats.textContent =
    `Edge/10k: ${r.edge.ref} vs ${r.edge.live} (${r.edge.ratioPct}%) · ` +
    `Ink/10k: ${r.ink.ref} vs ${r.ink.live} (${r.ink.ratioPct}%) · ` +
    `Tonal/10k: ${r.tonal.ref} vs ${r.tonal.live} (${r.tonal.ratioPct}%) · ` +
    `LW: ${r.lineWidthMean.ref}±${r.lineWidthStd.ref} vs ${r.lineWidthMean.live}±${r.lineWidthStd.live}px · ` +
    `Hist: ${r.histOverlapPct}% · Pal: ${r.paletteOverlapPct}%`;
  cropModal.classList.remove('hidden');
}

function buildSelect(): void {
  const groups: Array<{ key: ReferencePreset['category']; label: string }> = [
    { key: 'village', label: 'Countryside Village (8 Original Scenes)' },
    { key: 'calibration', label: 'Style Calibration Frames' },
  ];
  refSelect.innerHTML = '';
  for (const g of groups) {
    const og = document.createElement('optgroup');
    og.label = g.label;
    for (const p of REFERENCE_PRESETS) {
      if (p.category !== g.key) continue;
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label;
      og.appendChild(opt);
    }
    refSelect.appendChild(og);
  }

  // Populate camSelect directly from CAMERA_PRESETS so it can never go out of sync!
  camSelect.innerHTML = '';
  for (const spec of Object.values(CAMERA_PRESETS)) {
    const opt = document.createElement('option');
    opt.value = spec.id;
    opt.textContent = `SCENE: ${spec.label}`;
    camSelect.appendChild(opt);
  }
}

function buildPaletteSwatches(): void {
  const entries: Array<[string, string]> = [
    ['ink', PALETTE.inkPrimary],
    ['sky', PALETTE.skyBase],
    ['cloud', PALETTE.skyCloud],
    ['wall', PALETTE.wallNeutral],
    ['ground', PALETTE.groundLit],
    ['mint', PALETTE.mintLit],
    ['grass', PALETTE.grassLit],
    ['foliage', PALETTE.foliageLit],
    ['shadow', PALETTE.shadowDeep],
    ['cone', PALETTE.accentOrange],
    ['mailbox', PALETTE.accentRed],
    ['apron', PALETTE.accentMustard],
    ['tulip', FLOWER_PALETTE.tulip.primary],
    ['sunflw', FLOWER_PALETTE.sunflower.primary],
    ['lavend', FLOWER_PALETTE.lavender.primary],
    ['hydran', FLOWER_PALETTE.hydrangea.primary],
    ['peony', FLOWER_PALETTE.peony.primary],
  ];
  swatchRow.innerHTML = '';
  for (const [label, hex] of entries) {
    const btn = document.createElement('button');
    btn.className = 'swatch-chip';
    btn.title = `Copy ${hex}`;
    btn.innerHTML = `<span class="swatch-dot" style="background:${hex}"></span><span>${label} ${hex}</span>`;
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(hex).catch(() => {});
      pixelReadout.textContent = `COPIED ${hex} (${label})`;
    });
    swatchRow.appendChild(btn);
  }
}

function buildRubric(): void {
  rubricList.innerHTML = '';
  for (const item of ART_DIRECTOR_RUBRIC) {
    const div = document.createElement('div');
    div.className = 'rubric-item';
    div.innerHTML = `<strong>${item.id}. ${item.name}</strong><span>${item.detail}</span>`;
    rubricList.appendChild(div);
  }
}

function buildTuningPanel(): void {
  const current = lab.getParams();
  type SliderSpec = {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
    value: number;
    unit?: string;
    onChange: (v: number) => void;
  };
  const setP = (k: keyof StyleLabParams, v: number): void => {
    lab.setParams({ [k]: v } as Partial<StyleLabParams>);
  };
  const specs: SliderSpec[] = [
    { key: 'lineWidthScale', label: 'Ink Width', min: 0.4, max: 2.0, step: 0.02, value: current.lineWidthScale, unit: '×', onChange: (v) => setP('lineWidthScale', v) },
    { key: 'wobbleAmpPx', label: 'Ink Wobble', min: 0, max: 3.2, step: 0.05, value: current.wobbleAmpPx, unit: 'px', onChange: (v) => setP('wobbleAmpPx', v) },
    { key: 'dashStrength', label: 'Dash / Break', min: 0, max: 1.0, step: 0.02, value: current.dashStrength, onChange: (v) => setP('dashStrength', v) },
    { key: 'cloudThreshold', label: 'Cloud Thresh', min: 0.44, max: 0.72, step: 0.005, value: current.cloudThreshold, onChange: (v) => setP('cloudThreshold', v) },
    { key: 'depthThresh', label: 'Depth Edge Thresh', min: 0.02, max: 0.35, step: 0.005, value: current.depthThresh, onChange: (v) => setP('depthThresh', v) },
    { key: 'normalThresh', label: 'Normal Crease Thresh', min: 0.06, max: 0.6, step: 0.01, value: current.normalThresh, onChange: (v) => setP('normalThresh', v) },
    { key: 'terminatorWarp', label: 'Terminator Warp', min: 0, max: 0.5, step: 0.01, value: current.terminatorWarp, onChange: (v) => setP('terminatorWarp', v) },
    { key: 'shadowWarp', label: 'Shadow Warp', min: 0, max: 2.5, step: 0.05, value: current.shadowWarp, onChange: (v) => setP('shadowWarp', v) },
    { key: 'sunElevationDeg', label: 'Sun Elevation', min: 10, max: 65, step: 1, value: current.sunElevationDeg, unit: '°', onChange: (v) => setP('sunElevationDeg', v) },
    { key: 'sunAzimuthDeg', label: 'Sun Azimuth', min: 0, max: 360, step: 2, value: current.sunAzimuthDeg, unit: '°', onChange: (v) => setP('sunAzimuthDeg', v) },
    { key: 'fov', label: 'Camera FOV', min: 65, max: 96, step: 1, value: CAMERA_PRESETS.meadow.fov, unit: '°', onChange: (v) => lab.setFov(v) },
    { key: 'dutchDeg', label: 'Dutch Roll', min: -10, max: 10, step: 0.2, value: CAMERA_PRESETS.meadow.dutchDeg, unit: '°', onChange: (v) => lab.setDutchDeg(v) },
  ];

  tuneList.innerHTML = '';
  tuneBindings.length = 0;
  for (const s of specs) {
    const row = document.createElement('div');
    row.className = 'tune-row';
    const valSpan = document.createElement('span');
    valSpan.textContent = `${s.value.toFixed(s.step < 0.1 ? 2 : 0)}${s.unit ?? ''}`;
    const label = document.createElement('label');
    const nameSpan = document.createElement('span');
    nameSpan.textContent = s.label;
    label.append(nameSpan, valSpan);

    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(s.min);
    input.max = String(s.max);
    input.step = String(s.step);
    input.value = String(s.value);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      valSpan.textContent = `${v.toFixed(s.step < 0.1 ? 2 : 0)}${s.unit ?? ''}`;
      s.onChange(v);
      scheduleMetrics();
    });
    tuneBindings.push({ key: s.key, input, valSpan, step: s.step, unit: s.unit ?? '' });
    row.append(label, input);
    tuneList.appendChild(row);
  }
}

function syncTuningSliders(camSpec: { fov: number; dutchDeg: number }): void {
  const p = lab.getParams();
  const lookup: Record<string, number> = {
    lineWidthScale: p.lineWidthScale,
    wobbleAmpPx: p.wobbleAmpPx,
    dashStrength: p.dashStrength,
    cloudThreshold: p.cloudThreshold,
    depthThresh: p.depthThresh,
    normalThresh: p.normalThresh,
    terminatorWarp: p.terminatorWarp,
    shadowWarp: p.shadowWarp,
    sunElevationDeg: p.sunElevationDeg,
    sunAzimuthDeg: p.sunAzimuthDeg,
    fov: camSpec.fov,
    dutchDeg: camSpec.dutchDeg,
  };
  for (const b of tuneBindings) {
    const val = lookup[b.key];
    if (val === undefined) continue;
    b.input.value = String(val);
    b.valSpan.textContent = `${val.toFixed(b.step < 0.1 ? 2 : 0)}${b.unit}`;
  }
}

function applyCameraPreset(id: CameraPresetId): void {
  const spec = lab.setCameraPreset(id);
  camSelect.value = spec.id;
  syncTuningSliders(spec);
}

function layoutStage(): void {
  const maxW = stageShell.clientWidth;
  const maxH = stageShell.clientHeight;
  if (maxW <= 0 || maxH <= 0) return;

  if (mode === 'side') {
    const refRatio = refNaturalW > 0 && refNaturalH > 0 ? refNaturalW / refNaturalH : 1.6;
    let paneW = Math.floor(maxW / 2);
    let paneH = Math.round(paneW / refRatio);
    if (paneH > maxH) {
      paneH = maxH;
      paneW = Math.round(paneH * refRatio);
    }
    stage.style.width = `${paneW * 2}px`;
    stage.style.height = `${paneH}px`;
    lab.setSize(paneW, paneH);
    applyModeVisuals();
    return;
  }

  if (matchAspect && refNaturalW > 0 && refNaturalH > 0) {
    const refRatio = refNaturalW / refNaturalH;
    const shellRatio = maxW / maxH;
    let w = maxW;
    let h = maxH;
    if (shellRatio > refRatio) {
      w = maxH * refRatio;
    } else {
      h = maxW / refRatio;
    }
    stage.style.width = `${Math.round(w)}px`;
    stage.style.height = `${Math.round(h)}px`;
    lab.setSize(w, h);
  } else {
    stage.style.width = `${maxW}px`;
    stage.style.height = `${maxH}px`;
    lab.setSize(maxW, maxH);
  }
  applyModeVisuals();
}

function applyModeVisuals(): void {
  stageShell.classList.remove('mode-split', 'mode-onion', 'mode-side');
  stageShell.classList.add(`mode-${mode}`);
  onionWrap.classList.toggle('hidden', mode !== 'onion');

  if (mode === 'split') {
    refPane.style.clipPath = `inset(0 ${100 - splitPct}% 0 0)`;
    livePane.style.clipPath = `inset(0 0 0 ${splitPct}%)`;
    livePane.style.opacity = '1';
    splitHandle.style.left = `${splitPct}%`;
    splitHandle.setAttribute('aria-valuenow', String(Math.round(splitPct)));
  } else if (mode === 'onion') {
    refPane.style.clipPath = 'none';
    livePane.style.clipPath = 'none';
    livePane.style.opacity = String(Number(onionRange.value) / 100);
  } else {
    refPane.style.clipPath = 'none';
    livePane.style.clipPath = 'none';
    livePane.style.opacity = '1';
  }
}

function setSplit(pct: number): void {
  splitPct = Math.max(0, Math.min(100, pct));
  applyModeVisuals();
}

function setMode(next: ViewMode): void {
  mode = next;
  document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === next);
  });
  if (next === 'flow') {
    stageShell.classList.add('hidden');
    if (!flowPanel) flowPanel = mountFlowComparePanel(sequencePanelEl);
    flowPanel.show();
    return;
  }
  stageShell.classList.remove('hidden');
  flowPanel?.hide();
  layoutStage();
  applyModeVisuals();
}

let flowPanel: FlowPanelHandle | null = null;

function loadImageSrc(src: string, badge: string): void {
  sampleReady = false;
  refBadgeName.textContent = badge;
  refImg.src = src;
}

refImg.addEventListener('load', () => {
  refNaturalW = refImg.naturalWidth || 1600;
  refNaturalH = refImg.naturalHeight || 1000;
  if (sampleCtx) {
    sampleCanvas.width = refNaturalW;
    sampleCanvas.height = refNaturalH;
    sampleCtx.drawImage(refImg, 0, 0);
    sampleReady = true;
  }
  layoutStage();
  scheduleMetrics();
});

function selectPresetByIndex(idx: number): void {
  currentPresetIdx = (idx + REFERENCE_PRESETS.length) % REFERENCE_PRESETS.length;
  const preset = REFERENCE_PRESETS[currentPresetIdx];
  refSelect.value = preset.id;
  refNote.textContent = preset.note;

  applyCameraPreset(preset.sceneId);
  scheduleMetrics();

  if (preset.videoSeq && preset.frameIndex) {
    activeSeq = preset.videoSeq;
    activeFrameIdx = preset.frameIndex;
    const total = videoCounts[activeSeq] ?? 100;
    scrubberBar.classList.remove('hidden');
    seqLabel.textContent = `ref_${activeSeq}.mp4`.toUpperCase();
    seqRange.max = String(total);
    seqRange.value = String(activeFrameIdx);
    const fpsDiv = activeSeq === 'nature' ? 12 : 10;
    seqReadout.textContent = `f${String(activeFrameIdx).padStart(4, '0')} · ${((activeFrameIdx - 1) / fpsDiv).toFixed(1)}s`;
    loadImageSrc(videoFrameSrc(activeSeq, activeFrameIdx), `${activeSeq} #${activeFrameIdx}`);
  } else {
    activeSeq = null;
    scrubberBar.classList.add('hidden');
    loadImageSrc(preset.src, preset.id);
  }
}

function setVideoFrame(idx: number): void {
  if (!activeSeq) return;
  const total = videoCounts[activeSeq] ?? 100;
  activeFrameIdx = Math.max(1, Math.min(total, idx));
  seqRange.value = String(activeFrameIdx);
  const fpsDiv = activeSeq === 'nature' ? 12 : 10;
  seqReadout.textContent = `f${String(activeFrameIdx).padStart(4, '0')} · ${((activeFrameIdx - 1) / fpsDiv).toFixed(1)}s`;
  loadImageSrc(videoFrameSrc(activeSeq, activeFrameIdx), `${activeSeq} #${activeFrameIdx}`);
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
function rgbToSv(r: number, g: number, b: number): { s: number; v: number } {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  return { s: max === 0 ? 0 : (max - min) / max, v: max };
}

stage.addEventListener('pointermove', (e) => {
  if (dragging) return;
  if (!sampleReady || !sampleCtx) return;
  const targetRect = mode === 'side' ? refPane.getBoundingClientRect() : stage.getBoundingClientRect();
  const relX = (e.clientX - targetRect.left) / targetRect.width;
  const relY = (e.clientY - targetRect.top) / targetRect.height;
  const overRef =
    relX >= 0 &&
    relX <= 1 &&
    relY >= 0 &&
    relY <= 1 &&
    (mode !== 'split' || relX * 100 <= splitPct);
  if (!overRef) {
    eyedropper.classList.add('hidden');
    return;
  }
  const px = Math.min(sampleCanvas.width - 1, Math.max(0, Math.floor(relX * sampleCanvas.width)));
  const py = Math.min(sampleCanvas.height - 1, Math.max(0, Math.floor(relY * sampleCanvas.height)));
  const d = sampleCtx.getImageData(px, py, 1, 1).data;
  const hex = rgbToHex(d[0], d[1], d[2]);
  const { s, v } = rgbToSv(d[0], d[1], d[2]);
  eyeSwatch.style.background = hex;
  eyeText.textContent = hex;
  pixelReadout.textContent = `HEX ${hex} · S ${s.toFixed(2)} · V ${v.toFixed(2)}`;
  eyedropper.style.left = `${e.clientX + 14}px`;
  eyedropper.style.top = `${e.clientY + 14}px`;
  eyedropper.classList.remove('hidden');
});

stage.addEventListener('pointerleave', () => {
  eyedropper.classList.add('hidden');
});

let dragging = false;
const updateSplitFromClientX = (clientX: number): void => {
  const rect = stage.getBoundingClientRect();
  const pct = ((clientX - rect.left) / rect.width) * 100;
  setSplit(pct);
};

splitHandle.addEventListener('pointerdown', (e) => {
  dragging = true;
  splitHandle.setPointerCapture(e.pointerId);
  updateSplitFromClientX(e.clientX);
  eyedropper.classList.add('hidden');
});

stage.addEventListener('pointerdown', (e) => {
  if (mode !== 'split') return;
  if (e.target === splitHandle || splitHandle.contains(e.target as Node)) return;
  dragging = true;
  updateSplitFromClientX(e.clientX);
});

window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  updateSplitFromClientX(e.clientX);
});

window.addEventListener('pointerup', () => {
  dragging = false;
});

refSelect.addEventListener('change', () => {
  const idx = REFERENCE_PRESETS.findIndex((p) => p.id === refSelect.value);
  if (idx >= 0) selectPresetByIndex(idx);
});
prevBtn.addEventListener('click', () => selectPresetByIndex(currentPresetIdx - 1));
nextBtn.addEventListener('click', () => selectPresetByIndex(currentPresetIdx + 1));

camSelect.addEventListener('change', () => {
  applyCameraPreset(camSelect.value as CameraPresetId);
  scheduleMetrics();
});

debugSelect.addEventListener('change', () => {
  lab.setParams({ debugView: Number(debugSelect.value) as 0 | 1 | 2 | 3 | 4 });
});

document.querySelectorAll<HTMLButtonElement>('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.mode as ViewMode;
    if (m) setMode(m);
  });
});

document.querySelectorAll<HTMLButtonElement>('.mini-btn[data-split]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (mode !== 'split') setMode('split');
    setSplit(Number(btn.dataset.split ?? 50));
  });
});

aspectBtn.addEventListener('click', () => {
  matchAspect = !matchAspect;
  aspectBtn.classList.toggle('active', matchAspect);
  layoutStage();
});

gridBtn.addEventListener('click', () => {
  const hidden = guidesSvg.classList.toggle('hidden');
  gridBtn.classList.toggle('active', !hidden);
});

tuneBtn.addEventListener('click', () => {
  const hidden = tuneDrawer.classList.toggle('hidden');
  tuneBtn.classList.toggle('active', !hidden);
  setTimeout(layoutStage, 20);
});

swayBtn.addEventListener('click', () => {
  swayPaused = !swayPaused;
  lab.setSwayPaused(swayPaused);
  swayBtn.textContent = swayPaused ? 'RESUME' : 'FREEZE';
});

exportStyleBtn.addEventListener('click', () => {
  const activeCam = CAMERA_PRESETS[lab.getCameraPreset()];
  const payload = {
    version: '1.0',
    tag: 'style-lock-v1',
    exportedAt: new Date().toISOString(),
    params: lab.getParams(),
    camera: { fov: activeCam.fov, dutchDeg: activeCam.dutchDeg },
    palette: PALETTE,
    naturePalette: NATURE_PALETTE,
    flowerPalette: FLOWER_PALETTE,
    inkMetrics: INK_METRICS,
    vegInkScale: VEG_INK_SCALE,
    shading: SHADING,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'style-v1.json';
  a.click();
  URL.revokeObjectURL(url);
  pixelReadout.textContent = 'EXPORTED style-v1.json';
});

importStyleBtn.addEventListener('click', () => {
  importStyleInput.click();
});

importStyleInput.addEventListener('change', () => {
  const file = importStyleInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result ?? '{}')) as {
        params?: Partial<StyleLabParams>;
        camera?: { fov?: number; dutchDeg?: number };
      } & Partial<StyleLabParams>;
      const incoming = parsed.params ?? parsed;
      const numericKeys: Array<keyof StyleLabParams> = [
        'lineWidthScale',
        'wobbleAmpPx',
        'dashStrength',
        'depthThresh',
        'normalThresh',
        'terminatorWarp',
        'shadowWarp',
        'cloudThreshold',
        'sunElevationDeg',
        'sunAzimuthDeg',
      ];
      const patch: Partial<StyleLabParams> = {};
      for (const k of numericKeys) {
        const val = incoming[k];
        if (typeof val === 'number' && Number.isFinite(val)) {
          (patch as Record<string, number>)[k] = val;
        }
      }
      lab.setParams(patch);
      const camSpec = CAMERA_PRESETS[lab.getCameraPreset()];
      const fov = typeof parsed.camera?.fov === 'number' ? parsed.camera.fov : camSpec.fov;
      const dutchDeg = typeof parsed.camera?.dutchDeg === 'number' ? parsed.camera.dutchDeg : camSpec.dutchDeg;
      lab.setFov(fov);
      lab.setDutchDeg(dutchDeg);
      syncTuningSliders({ fov, dutchDeg });
      scheduleMetrics();
      pixelReadout.textContent = `IMPORTED ${file.name}`;
    } catch {
      pixelReadout.textContent = 'IMPORT FAILED (invalid JSON)';
    }
    importStyleInput.value = '';
  };
  reader.readAsText(file);
});

paletteBtn.addEventListener('click', () => {
  const hidden = paletteBar.classList.toggle('hidden');
  paletteBtn.classList.toggle('active', !hidden);
  layoutStage();
});

metricsBtn.addEventListener('click', () => {
  const hidden = metricsDrawer.classList.toggle('hidden');
  metricsBtn.classList.toggle('active', !hidden);
  setTimeout(() => {
    layoutStage();
    if (!hidden) runMetricsNow();
    else clearCropBoxes();
  }, 40);
});

recomputeBtn.addEventListener('click', () => runMetricsNow());

cropBoxesBtn.addEventListener('click', () => {
  showCropBoxes = !showCropBoxes;
  cropBoxesBtn.classList.toggle('active', showCropBoxes);
  const { w, h } = getNormSizeForRef(refNaturalW, refNaturalH);
  renderCropBoxes(w, h);
});

document.querySelectorAll<HTMLButtonElement>('.class-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const cls = btn.dataset.mclass as MetricTabId;
    if (!cls) return;
    activeMetricClass = cls;
    document.querySelectorAll<HTMLButtonElement>('.class-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.mclass === cls);
    });
    renderActiveClassPanel();
  });
});

zoomAllBtn.addEventListener('click', () => {
  if (activeMetricClass === 'masonry') return;
  openCropModal(activeMetricClass);
});
closeCropModalBtn.addEventListener('click', () => cropModal.classList.add('hidden'));
cropModal.addEventListener('click', (e) => {
  if (e.target === cropModal) cropModal.classList.add('hidden');
});

rubricBtn.addEventListener('click', () => {
  const hidden = rubricDrawer.classList.toggle('hidden');
  rubricBtn.classList.toggle('active', !hidden);
  setTimeout(layoutStage, 20);
});

onionRange.addEventListener('input', () => {
  onionVal.textContent = `${onionRange.value}%`;
  applyModeVisuals();
});

tiltRange.addEventListener('input', () => {
  const deg = Number(tiltRange.value);
  tiltVal.textContent = `${deg}°`;
  if (tiltGuideLine) {
    const dy = Math.tan((deg * Math.PI) / 180) * 50;
    tiltGuideLine.setAttribute('y1', String(50 - dy));
    tiltGuideLine.setAttribute('y2', String(50 + dy));
  }
});

seqRange.addEventListener('input', () => setVideoFrame(Number(seqRange.value)));
stepBackBtn.addEventListener('click', () => setVideoFrame(activeFrameIdx - 1));
stepFwdBtn.addEventListener('click', () => setVideoFrame(activeFrameIdx + 1));

window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === 'ArrowLeft') {
    if (activeSeq && e.shiftKey) setVideoFrame(activeFrameIdx - 1);
    else setSplit(splitPct - 2.5);
  } else if (e.key === 'ArrowRight') {
    if (activeSeq && e.shiftKey) setVideoFrame(activeFrameIdx + 1);
    else setSplit(splitPct + 2.5);
  } else if (e.key === ' ') {
    e.preventDefault();
    setSplit(50);
  } else if (e.key === '[') {
    selectPresetByIndex(currentPresetIdx - 1);
  } else if (e.key === ']') {
    selectPresetByIndex(currentPresetIdx + 1);
  } else if (e.key === '`' || e.key === '~') {
    tuneBtn.click();
  }
});

window.addEventListener('resize', layoutStage);

setInterval(() => {
  const s = lab.stats;
  liveStats.textContent = `${s.rendererLabel} · ${s.fps} FPS · ${Math.round(s.width)}×${Math.round(s.height)}`;
}, 450);

buildSelect();
buildPaletteSwatches();
buildRubric();
buildTuningPanel();

fetch('/reference/frames/meta.json')
  .then((r) => (r.ok ? r.json() : null))
  .then((meta: MetaJson | null) => {
    if (meta?.videos) {
      for (const [k, v] of Object.entries(meta.videos)) {
        videoCounts[k] = v.frameCount;
      }
      if (activeSeq) seqRange.max = String(videoCounts[activeSeq] ?? 100);
    }
  })
  .catch(() => {});

// Support deep links: ?scene=<id>&ref=<id>&mode=<split|onion|side>&cam=<id>&view=<0..4>
const qs = new URLSearchParams(window.location.search);
const initialId = qs.get('ref') ?? qs.get('scene') ?? 'meadow';
const foundIdx = REFERENCE_PRESETS.findIndex((p) => p.id === initialId || p.sceneId === initialId);
selectPresetByIndex(foundIdx >= 0 ? foundIdx : 0);

const qsCam = qs.get('cam') as CameraPresetId | null;
if (qsCam && CAMERA_PRESETS[qsCam]) {
  applyCameraPreset(qsCam);
}
const qsView = qs.get('view');
if (qsView !== null && ['0', '1', '2', '3', '4'].includes(qsView)) {
  debugSelect.value = qsView;
  lab.setParams({ debugView: Number(qsView) as 0 | 1 | 2 | 3 | 4 });
}
const qsMode = qs.get('mode') as ViewMode | null;
if (qsMode && ['split', 'onion', 'side', 'flow'].includes(qsMode)) {
  setMode(qsMode);
} else {
  applyModeVisuals();
}

const qsClass = qs.get('class') as MetricTabId | null;
if (qsClass && ['foliage', 'ground', 'rock', 'masonry'].includes(qsClass)) {
  activeMetricClass = qsClass;
  document.querySelectorAll<HTMLButtonElement>('.class-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.mclass === qsClass);
  });
}
if (qs.get('metrics') === '1') {
  metricsDrawer.classList.remove('hidden');
  metricsBtn.classList.add('active');
  setTimeout(() => {
    layoutStage();
    if (sampleReady) runMetricsNow();
  }, 380);
}
if (qs.get('boxes') === '1') {
  showCropBoxes = true;
  cropBoxesBtn.classList.add('active');
}
const qsCrop = qs.get('crops') as MetricClassId | null;
if (qsCrop && ['foliage', 'ground', 'rock'].includes(qsCrop)) {
  setTimeout(() => {
    activeMetricClass = qsCrop;
    runMetricsNow();
    openCropModal(qsCrop);
  }, 600);
}

(window as unknown as Record<string, unknown>).__compareMetrics = {
  compute: () => runMetricsNow(),
  getLast: () => lastMetricsReport,
  openCrop: (kind: MetricClassId) => openCropModal(kind),
};
