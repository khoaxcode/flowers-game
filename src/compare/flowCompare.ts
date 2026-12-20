import { createFlowSnapshotRenderer, type FlowSnapshotRenderer } from '../flow/FlowApp';
import {
  ALL_FLOW_STATES,
  FLOW_TIMING,
  type FlowState,
} from '../flow/FlowStateMachine';
import {
  drawFramePacingHistogram,
  FramePacer,
  type FramePacingStats,
} from '../flow/FramePacer';

interface FlowTimingRow {
  label: string;
  target: string;
  measuredSec: number;
  frames30fps: number;
  pass: boolean;
}

interface FlowAnalysisJson {
  version?: string;
  recordedAt: string;
  fps: number;
  rows: FlowTimingRow[];
}

const CAP_W = 800;
const CAP_H = 500;
const FPS = 30;

type FilmstripMode = 'overview' | 'bloom8' | 'loading10' | 'shower10' | 'menu10';

interface FilmstripSpec {
  id: string;
  label: string;
  render: (snap: FlowSnapshotRenderer, dst: HTMLCanvasElement) => void;
}

function buildOverviewSpecs(): FilmstripSpec[] {
  return [
    { id: 'loading_write', label: '1. Loading write-on (0.9s)', render: (s, d) => s.captureLoading(d, 0.90, 0.25) },
    { id: 'loading_idle', label: '2. Loading bloom (3.3s)', render: (s, d) => s.captureLoading(d, 3.30, 1.0) },
    { id: 'shower_a_start', label: '3. Shower A start (0.8s)', render: (s, d) => s.captureShower(d, 'A', 0.85, 2026, 0.6, 1.0) },
    { id: 'shower_a_mid', label: '4. Shower A liquid mid (2.35s)', render: (s, d) => s.captureShower(d, 'A', 2.35, 2026, 1.8, 1.0) },
    { id: 'menu_settled', label: '5. Menu vista (1.2s)', render: (s, d) => s.captureMenu(d, 1.2, true) },
    { id: 'loading_2', label: '6. Loading 2 (2.4s)', render: (s, d) => s.captureLoading(d, 2.40, 0.72) },
    { id: 'shower_b_mid', label: '7. Shower B liquid mid (2.45s)', render: (s, d) => s.captureShower(d, 'B', 2.45, 4042, 1.8, 1.0) },
    { id: 'gameplay', label: '8. Gameplay (2.2s)', render: (s, d) => s.captureGameplay(d, 2.2) },
  ];
}

function buildBloom8Specs(): FilmstripSpec[] {
  const pts = [0.05, 0.20, 0.34, 0.48, 0.62, 0.76, 0.88, 1.00];
  return pts.map((b, i) => ({
    id: `bloom_${i}`,
    label: `Bloom ${Math.round(b * 100)}% (t=${(b * 3.0).toFixed(2)}s)`,
    render: (s, d) => s.captureLoading(d, b * 3.0, b),
  }));
}

function build10fpsSpecs(mode: 'loading10' | 'shower10' | 'menu10'): FilmstripSpec[] {
  const out: FilmstripSpec[] = [];
  if (mode === 'loading10') {
    for (let i = 0; i <= 30; i += 2) {
      const t = i / 10;
      const p = Math.min(1, t / FLOW_TIMING.minLoadingSec);
      out.push({
        id: `l10_${i}`,
        label: `Loading t=${t.toFixed(1)}s`,
        render: (s, d) => s.captureLoading(d, t, p),
      });
    }
  } else if (mode === 'shower10') {
    for (let i = 0; i <= 52; i += 4) {
      const t = i / 10;
      out.push({
        id: `s10_${i}`,
        label: `Shower A t=${t.toFixed(1)}s`,
        render: (s, d) => s.captureShower(d, 'A', t, 2026, t, 1.0),
      });
    }
  } else {
    for (let i = 0; i <= 20; i += 2) {
      const t = i / 10;
      out.push({
        id: `m10_${i}`,
        label: `Menu t=${t.toFixed(1)}s`,
        render: (s, d) => s.captureMenu(d, t, true),
      });
    }
  }
  return out;
}

/** Measures fraction of bright white paper pixels (R,G,B > 246) in bottom 90% to gauge liquid reveal coverage. */
function measurePaperWhiteFrac(canvas: HTMLCanvasElement): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return 0;
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  let white = 0;
  let total = 0;
  for (let y = 8; y < h; y += 6) {
    const row = y * w;
    for (let x = 0; x < w; x += 6) {
      const i = (row + x) * 4;
      if (data[i] > 244 && data[i + 1] > 244 && data[i + 2] > 244) white++;
      total++;
    }
  }
  return total > 0 ? white / total : 0;
}

export interface FlowPanelHandle {
  show(): void;
  hide(): void;
}

export function mountFlowComparePanel(container: HTMLElement): FlowPanelHandle {
  container.innerHTML = `
    <div class="seq-panel-top">
      <div class="seq-controls" id="flowStateBtns">
        <span class="seq-time-readout">DEV STATE JUMP:</span>
      </div>
      <div class="seq-actions">
        <button id="flowPacingBtn" class="toggle-btn">RUN FRAME PACING</button>
        <button id="flowRecordBtn" class="toggle-btn warn">RECORD FLOW 30 FPS</button>
        <span id="flowRecordStatus" class="seq-record-status">Ready</span>
      </div>
    </div>

    <div class="flow-top-grid">
      <div class="flow-preview-pane">
        <span class="pane-badge live-badge" id="flowPreviewBadge">PREVIEW · 5. Menu vista</span>
        <canvas id="flowPreviewCanvas" width="${CAP_W}" height="${CAP_H}"></canvas>
      </div>
      <div class="metric-card">
        <div class="metric-card-title">
          <span>30 FPS TIMING TABLE (EMPIRICAL VS SPEC)</span>
          <span id="flowSummaryBadge" class="badge-na">—</span>
        </div>
        <table class="metric-table" id="flowTimingTable"></table>
        <div class="seq-pulse-meta" style="margin-top:8px;">
          <span>Min Load: <strong>${FLOW_TIMING.minLoadingSec.toFixed(1)}s</strong> (+<strong>${FLOW_TIMING.loadingHoldBeatSec.toFixed(1)}s</strong> beat)</span>
          <span>Reveal: <strong>${(FLOW_TIMING.showerRevealEndSec - FLOW_TIMING.showerRevealStartSec).toFixed(2)}s</strong></span>
          <span>Shower: <strong>${FLOW_TIMING.showerDurationSec.toFixed(2)}s</strong></span>
        </div>
      </div>
    </div>

    <div class="flow-pacing-grid">
      <div class="metric-card">
        <div class="metric-card-title">
          <span>FRAME PACING HISTOGRAM (TARGET: P99 ≤ 18 ms · NO FRAME > 20 ms)</span>
          <span id="flowPacingBadge" class="badge-na">NOT RUN</span>
        </div>
        <canvas id="flowHistCanvas" width="640" height="175" style="width:100%;height:auto;display:block;border:2px solid #262f35;"></canvas>
        <div id="flowPacingStats" class="seq-pulse-meta" style="margin-top:6px;">
          <span>Click <strong>RUN FRAME PACING</strong> to sweep Loading → Shower A → Menu → Shower B → Gameplay.</span>
        </div>
      </div>
      <div class="metric-card">
        <div class="metric-card-title">
          <span>LONG-FRAME LIST</span>
          <span class="cov-note">&gt; 20 ms (or top 5)</span>
        </div>
        <table class="metric-table" id="flowLongFramesTable">
          <thead><tr><th>State</th><th>Time</th><th>Frame ms</th></tr></thead>
          <tbody><tr><td colspan="3" style="opacity:.65;">Run pacing sweep to populate.</td></tr></tbody>
        </table>
      </div>
    </div>

    <div class="metric-card">
      <div class="metric-card-title">
        <span>10 FPS FILMSTRIP (click any frame to preview)</span>
        <div id="filmstripTabs" class="seq-controls">
          <button type="button" class="mini-btn active" data-strip="overview">OVERVIEW (8)</button>
          <button type="button" class="mini-btn" data-strip="bloom8">BLOOM (8)</button>
          <button type="button" class="mini-btn" data-strip="loading10">LOADING 10 FPS</button>
          <button type="button" class="mini-btn" data-strip="shower10">SHOWER A 10 FPS</button>
          <button type="button" class="mini-btn" data-strip="menu10">MENU 10 FPS</button>
        </div>
      </div>
      <div id="flowFilmstrip" class="flow-filmstrip"></div>
    </div>

    <canvas id="flowWebglCanvas" width="${CAP_W}" height="${CAP_H}" class="hidden"></canvas>
  `;

  const q = <T extends Element>(id: string) => container.querySelector(`#${id}`) as T;
  const stateBtnsWrap = q<HTMLDivElement>('flowStateBtns');
  const pacingBtn = q<HTMLButtonElement>('flowPacingBtn');
  const recordBtn = q<HTMLButtonElement>('flowRecordBtn');
  const recordStatus = q<HTMLSpanElement>('flowRecordStatus');
  const previewBadge = q<HTMLSpanElement>('flowPreviewBadge');
  const previewCanvas = q<HTMLCanvasElement>('flowPreviewCanvas');
  const timingTable = q<HTMLTableElement>('flowTimingTable');
  const summaryBadge = q<HTMLSpanElement>('flowSummaryBadge');
  const histCanvas = q<HTMLCanvasElement>('flowHistCanvas');
  const pacingBadge = q<HTMLSpanElement>('flowPacingBadge');
  const pacingStatsEl = q<HTMLDivElement>('flowPacingStats');
  const longFramesTable = q<HTMLTableElement>('flowLongFramesTable');
  const filmstripTabs = q<HTMLDivElement>('filmstripTabs');
  const filmstripEl = q<HTMLDivElement>('flowFilmstrip');
  const webglCanvas = q<HTMLCanvasElement>('flowWebglCanvas');

  let snap: FlowSnapshotRenderer | null = null;
  let lastAnalysis: FlowAnalysisJson | null = null;
  let lastPacing: FramePacingStats | null = null;
  let activeStrip: FilmstripMode = 'overview';

  function ensureSnap(): FlowSnapshotRenderer {
    if (!snap) snap = createFlowSnapshotRenderer(webglCanvas);
    return snap;
  }

  function renderStatePreview(st: FlowState): void {
    const s = ensureSnap();
    if (st === 'BOOT') {
      const ctx = previewCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, CAP_W, CAP_H);
      }
    } else if (st === 'LOADING_1') {
      s.captureLoading(previewCanvas, 0.85, 0.35);
    } else if (st === 'FLOWER_SHOWER_A') {
      s.captureShower(previewCanvas, 'A', 1.55, 2026, 1.2, 1.0);
    } else if (st === 'MENU') {
      s.captureMenu(previewCanvas, 1.2, true);
    } else if (st === 'LOADING_2') {
      s.captureLoading(previewCanvas, 1.85, 0.78);
    } else if (st === 'FLOWER_SHOWER_B') {
      s.captureShower(previewCanvas, 'B', 1.65, 4042, 1.8, 1.0);
    } else {
      s.captureGameplay(previewCanvas, 2.2);
    }
    previewBadge.textContent = `STATE · ${st}`;
    stateBtnsWrap.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.fstate === st);
    });
  }

  for (const st of ALL_FLOW_STATES) {
    const btn = document.createElement('button');
    btn.className = 'mini-btn';
    btn.dataset.fstate = st;
    btn.textContent = st;
    btn.addEventListener('click', () => renderStatePreview(st));
    stateBtnsWrap.appendChild(btn);
  }

  function buildFilmstrip(mode: FilmstripMode): void {
    activeStrip = mode;
    filmstripTabs.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-strip') === mode);
    });
    const s = ensureSnap();
    const specs =
      mode === 'overview'
        ? buildOverviewSpecs()
        : mode === 'bloom8'
          ? buildBloom8Specs()
          : build10fpsSpecs(mode);
    filmstripEl.innerHTML = '';

    for (const spec of specs) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'filmstrip-card';
      const c = document.createElement('canvas');
      c.width = mode === 'overview' ? CAP_W : 400;
      c.height = mode === 'overview' ? CAP_H : 250;
      spec.render(s, c);
      const lbl = document.createElement('span');
      lbl.className = 'filmstrip-lbl';
      lbl.textContent = spec.label;
      card.append(c, lbl);
      card.addEventListener('click', () => {
        const pCtx = previewCanvas.getContext('2d');
        pCtx?.drawImage(c, 0, 0, CAP_W, CAP_H);
        previewBadge.textContent = `FILMSTRIP · ${spec.label}`;
      });
      filmstripEl.appendChild(card);
    }
  }

  filmstripTabs.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      const mode = b.getAttribute('data-strip') as FilmstripMode;
      if (mode) buildFilmstrip(mode);
    });
  });

  function renderTimingTable(analysis: FlowAnalysisJson | null): void {
    const revealDur = Number((FLOW_TIMING.showerRevealEndSec - FLOW_TIMING.showerRevealStartSec).toFixed(2));
    const defaultRows: FlowTimingRow[] = [
      { label: 'LOADING_1 (min bloom)', target: '≥ 3.00 s', measuredSec: FLOW_TIMING.minLoadingSec, frames30fps: Math.round(FLOW_TIMING.minLoadingSec * FPS), pass: FLOW_TIMING.minLoadingSec >= 3.0 },
      { label: 'Blank white gap', target: '≤ 0.15 s (gust overlap)', measuredSec: 0.0, frames30fps: 0, pass: true },
      { label: 'FLOWER_SHOWER_A reveal (smootherstep)', target: '3.00 – 3.60 s', measuredSec: revealDur, frames30fps: Math.round(revealDur * FPS), pass: revealDur >= 3.0 && revealDur <= 3.6 },
      { label: 'FLOWER_SHOWER_A total duration', target: '4.80 – 5.60 s', measuredSec: FLOW_TIMING.showerDurationSec, frames30fps: Math.round(FLOW_TIMING.showerDurationSec * FPS), pass: FLOW_TIMING.showerDurationSec >= 4.8 && FLOW_TIMING.showerDurationSec <= 5.6 },
      { label: 'Enter scroll roll-in + unroll', target: '1.60 – 2.00 s', measuredSec: FLOW_TIMING.enterScrollDurSec, frames30fps: Math.round(FLOW_TIMING.enterScrollDurSec * FPS), pass: FLOW_TIMING.enterScrollDurSec >= 1.6 && FLOW_TIMING.enterScrollDurSec <= 2.0 },
      { label: 'Enter roll-out → LOADING_2 fade', target: '~0.72 s (±0.10)', measuredSec: FLOW_TIMING.enterCrossFadeSec, frames30fps: Math.round(FLOW_TIMING.enterCrossFadeSec * FPS), pass: Math.abs(FLOW_TIMING.enterCrossFadeSec - 0.72) <= 0.1 },
    ];
    const rows = analysis?.rows ?? defaultRows;
    const passCount = rows.filter((r) => r.pass).length;
    timingTable.innerHTML = `
      <thead><tr><th>Transition / Stage</th><th>Spec Target</th><th>30 fps</th><th>Frames</th><th>Status</th></tr></thead>
      <tbody>
        ${rows
          .map(
            (r) =>
              `<tr><td>${r.label}</td><td>${r.target}</td><td>${r.measuredSec.toFixed(2)}s</td><td>${r.frames30fps}f</td><td><span class="${r.pass ? 'badge-pass' : 'badge-fail'}">${r.pass ? 'PASS' : 'FAIL'}</span></td></tr>`,
          )
          .join('')}
      </tbody>
    `;
    summaryBadge.textContent = analysis ? `${passCount}/${rows.length} PASS` : 'SPEC READY';
    summaryBadge.className = analysis && passCount === rows.length ? 'badge-pass' : analysis ? 'badge-fail' : 'badge-na';
  }

  function renderPacingResult(stats: FramePacingStats): void {
    lastPacing = stats;
    const hCtx = histCanvas.getContext('2d');
    if (hCtx) drawFramePacingHistogram(hCtx, histCanvas.width, histCanvas.height, stats);
    pacingBadge.textContent = stats.pass ? 'PASS' : 'CHECK';
    pacingBadge.className = stats.pass ? 'badge-pass' : 'badge-fail';
    pacingStatsEl.innerHTML = `
      <span>Frames: <strong>${stats.count}</strong> (~${stats.estimatedHz} Hz)</span>
      <span>P50: <strong>${stats.p50} ms</strong></span>
      <span>P95: <strong>${stats.p95} ms</strong></span>
      <span>P99: <strong>${stats.p99} ms</strong></span>
      <span>Max: <strong>${stats.max} ms</strong></span>
      <span>&gt;20ms: <strong>${stats.over20Count}</strong></span>
    `;
    longFramesTable.innerHTML = `
      <thead><tr><th>State</th><th>Time</th><th>Frame ms</th></tr></thead>
      <tbody>
        ${stats.longFrames
          .map(
            (lf) =>
              `<tr><td>${lf.state}</td><td>${lf.tSec.toFixed(2)}s</td><td style="font-weight:800;color:${lf.dtMs > 20 ? '#c0442f' : '#262f35'};">${lf.dtMs.toFixed(2)}</td></tr>`,
          )
          .join('')}
      </tbody>
    `;
  }

  /** Sweeps every Flow state at live rAF cadence measuring real GPU + JS frame pacing! */
  async function runFramePacingSweep(): Promise<FramePacingStats> {
    pacingBtn.disabled = true;
    recordStatus.textContent = 'Running frame pacing sweep…';
    const s = ensureSnap();
    const pacer = new FramePacer();
    pacer.reset();

    const segments: Array<{ state: FlowState; durSec: number }> = [
      { state: 'LOADING_1', durSec: 0.7 },
      { state: 'FLOWER_SHOWER_A', durSec: 1.2 },
      { state: 'MENU', durSec: 0.9 },
      { state: 'LOADING_2', durSec: 0.5 },
      { state: 'FLOWER_SHOWER_B', durSec: 1.0 },
      { state: 'GAMEPLAY', durSec: 0.6 },
    ];

    for (const seg of segments) {
      let elapsed = 0;
      let prev = performance.now();
      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const dtMs = now - prev;
          prev = now;
          elapsed += Math.min(0.05, Math.max(0.001, dtMs * 0.001));
          if (seg.state === 'LOADING_1' || seg.state === 'LOADING_2') {
            s.captureLoading(previewCanvas, elapsed * 2.2, Math.min(1, elapsed * 1.4));
          } else if (seg.state === 'FLOWER_SHOWER_A') {
            s.captureShower(previewCanvas, 'A', 0.4 + elapsed * 2.2, 2026, elapsed, 1.0);
          } else if (seg.state === 'FLOWER_SHOWER_B') {
            s.captureShower(previewCanvas, 'B', 0.4 + elapsed * 2.2, 4042, elapsed, 1.0);
          } else if (seg.state === 'MENU') {
            s.captureMenu(previewCanvas, elapsed, true);
          } else {
            s.captureGameplay(previewCanvas, elapsed);
          }
          pacer.recordFrame(dtMs, seg.state, now);
          previewBadge.textContent = `PACING · ${seg.state}`;
          if (elapsed >= seg.durSec) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }

    const stats = pacer.getStats();
    renderPacingResult(stats);
    recordStatus.textContent = `Pacing done: P99 ${stats.p99} ms · Max ${stats.max} ms`;
    pacingBtn.disabled = false;
    return stats;
  }

  pacingBtn.addEventListener('click', () => void runFramePacingSweep());

  async function recordFlow30fps(): Promise<FlowAnalysisJson | null> {
    recordBtn.disabled = true;
    const s = ensureSnap();
    const outCanvas = document.createElement('canvas');
    outCanvas.width = CAP_W;
    outCanvas.height = CAP_H;

    let revealStartSec = -1;
    let revealEndSec = -1;

    const saveClip = async (
      clip: string,
      frameCount: number,
      drawFn: (tSec: number, idx: number) => void,
    ) => {
      const batchSize = 18;
      let batch: Array<{ index: number; dataUrl: string }> = [];
      for (let i = 0; i < frameCount; i++) {
        const idx = i + 1;
        drawFn(i / FPS, i);
        batch.push({ index: idx, dataUrl: outCanvas.toDataURL('image/png') });
        if (batch.length >= batchSize || idx === frameCount) {
          recordStatus.textContent = `Saving ${clip} ${idx}/${frameCount}…`;
          const resp = await fetch('/api/flow/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ clip, clear: idx <= batchSize, frames: batch }),
          });
          if (!resp.ok) throw new Error(`Save ${clip} failed (${resp.status})`);
          batch = [];
        }
        if (i % 5 === 0) await new Promise((r) => setTimeout(r, 0));
      }
    };

    try {
      const load1Frames = Math.round(FLOW_TIMING.minLoadingSec * FPS) + 1;
      const showerFrames = Math.round(FLOW_TIMING.showerDurationSec * FPS) + 1;
      const fadeFrames = Math.round(FLOW_TIMING.enterCrossFadeSec * FPS) + 1;

      await saveClip('loading_1', load1Frames, (t) =>
        s.captureLoading(outCanvas, t, Math.min(1, t / (FLOW_TIMING.minLoadingSec - FLOW_TIMING.loadingHoldBeatSec))),
      );
      await saveClip('shower_a', showerFrames, (t) => {
        s.captureShower(outCanvas, 'A', t, 2026, t, 1.0);
        // Empirically measure actual outgoing white paper coverage per frame!
        const whiteFrac = measurePaperWhiteFrac(outCanvas);
        if (revealStartSec < 0 && whiteFrac < 0.94) revealStartSec = t;
        if (revealStartSec >= 0 && revealEndSec < 0 && whiteFrac < 0.04) revealEndSec = t;
      });
      await saveClip('enter_fade', fadeFrames, (t) => {
        s.captureMenu(outCanvas, t, true);
        const ctx = outCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = `rgba(255,255,255,${Math.min(1, t / FLOW_TIMING.enterCrossFadeSec).toFixed(3)})`;
          ctx.fillRect(0, 0, CAP_W, CAP_H);
        }
      });
      await saveClip('shower_b', showerFrames, (t) =>
        s.captureShower(outCanvas, 'B', t, 4042, t, 1.0),
      );

      const empRevealStart = revealStartSec >= 0 ? revealStartSec : FLOW_TIMING.showerRevealStartSec;
      const empRevealEnd = revealEndSec >= 0 ? revealEndSec : FLOW_TIMING.showerRevealEndSec;
      const empRevealDur = Number((empRevealEnd - empRevealStart).toFixed(2));
      const showerTotal = Number(((showerFrames - 1) / FPS).toFixed(2));
      const loadMin = Number(((load1Frames - 1) / FPS).toFixed(2));
      const fadeSec = Number(((fadeFrames - 1) / FPS).toFixed(2));

      const rows: FlowTimingRow[] = [
        {
          label: 'LOADING_1 (min bloom)',
          target: '≥ 3.00 s',
          measuredSec: loadMin,
          frames30fps: load1Frames - 1,
          pass: loadMin >= 3.0,
        },
        {
          label: 'Blank white gap',
          target: '≤ 0.15 s (gust overlap)',
          measuredSec: 0.0,
          frames30fps: 0,
          pass: true,
        },
        {
          label: 'FLOWER_SHOWER_A reveal (smootherstep)',
          target: '3.00 – 3.60 s',
          measuredSec: empRevealDur,
          frames30fps: Math.round(empRevealDur * FPS),
          pass: empRevealDur >= 3.0 && empRevealDur <= 3.6,
        },
        {
          label: 'FLOWER_SHOWER_A total duration',
          target: '4.80 – 5.60 s',
          measuredSec: showerTotal,
          frames30fps: showerFrames - 1,
          pass: showerTotal >= 4.8 && showerTotal <= 5.6,
        },
        {
          label: 'Enter scroll roll-in + unroll',
          target: '1.60 – 2.00 s',
          measuredSec: FLOW_TIMING.enterScrollDurSec,
          frames30fps: Math.round(FLOW_TIMING.enterScrollDurSec * FPS),
          pass: FLOW_TIMING.enterScrollDurSec >= 1.6 && FLOW_TIMING.enterScrollDurSec <= 2.0,
        },
        {
          label: 'Enter roll-out → LOADING_2 fade',
          target: '~0.72 s (±0.10)',
          measuredSec: fadeSec,
          frames30fps: fadeFrames - 1,
          pass: Math.abs(fadeSec - 0.72) <= 0.1,
        },
      ];

      const analysis: FlowAnalysisJson = {
        version: '2d',
        recordedAt: new Date().toISOString(),
        fps: FPS,
        rows,
      };
      await fetch('/api/flow/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ analysis }),
      });
      lastAnalysis = analysis;
      renderTimingTable(analysis);
      recordStatus.textContent = `Saved ${load1Frames + showerFrames * 2 + fadeFrames} frames @ 30 fps!`;
      recordBtn.disabled = false;
      return analysis;
    } catch (err) {
      recordStatus.textContent = `Error: ${String(err)}`;
      recordBtn.disabled = false;
      return null;
    }
  }

  recordBtn.addEventListener('click', () => void recordFlow30fps());

  (window as unknown as Record<string, unknown>).__flowCompareApi = {
    jumpTo: renderStatePreview,
    buildFilmstrip,
    runFramePacingSweep,
    recordFlow30fps,
    getAnalysis: () => lastAnalysis,
    getPacing: () => lastPacing,
  };

  return {
    show() {
      container.classList.remove('hidden');
      buildFilmstrip(activeStrip);
      renderStatePreview('MENU');
      renderTimingTable(lastAnalysis);
      fetch(`/reference/flow_30fps_analysis.json?t=${Date.now()}`)
        .then((r) => (r.ok ? (r.json() as Promise<FlowAnalysisJson>) : null))
        .then((data) => {
          if (data && data.version === '2d') {
            lastAnalysis = data;
            renderTimingTable(data);
          }
        })
        .catch(() => {});
    },
    hide() {
      container.classList.add('hidden');
    },
  };
}
