import { createTitlePlanetSnapshotRenderer, type TitleSnapshotRenderer } from './TitleSequenceApp';
import { REF_LOADING_EVENTS, TITLE_TIMING } from './titleTokens';

interface RefAnalysisJson {
  events: Record<string, { frame: number; absSec: number; relSec: number; areaRatio?: number } | null>;
  pulse112Investigation?: {
    verdict: string;
    firstTextDrop?: { frame: number; absSec: number } | null;
    lastTextDrop?: { frame: number; absSec: number } | null;
  };
}

interface LiveEventEntry {
  relSec: number | null;
  frame: number | null;
  areaRatio?: number;
}

interface LiveAnalysisJson {
  recordedAt: string;
  fps: number;
  startRelSec: number;
  endRelSec: number;
  frameCount: number;
  events: Record<string, LiveEventEntry>;
}

const FPS = 30;
const START_REL_SEC = -1.2;
const END_REL_SEC = 5.4;
const TOTAL_LIVE_FRAMES = Math.round((END_REL_SEC - START_REL_SEC) * FPS) + 1;
const REF_WIPE_START_ABS = REF_LOADING_EVENTS.wipeStart.absSec; // 5.700 s

const CAPTURE_W = 800;
const CAPTURE_H = 500;
const EVENT_TOLERANCE_SEC = 0.15;

function isWhite(r: number, g: number, b: number): boolean {
  return r > 242 && g > 242 && b > 242;
}
function isTealLike(r: number, g: number, b: number): boolean {
  return g > r + 28 && b > r + 22 && g > 140 && b > 130 && r < 180;
}
function isCreamTile(r: number, g: number, b: number): boolean {
  return r > 218 && g > 224 && b > 205 && Math.abs(r - g) < 24 && r - b < 32;
}
function isEnterYellow(r: number, g: number, b: number): boolean {
  return r > 195 && g > 160 && b < 130 && r - b > 85 && g - b > 55;
}
function isEnterBevel(r: number, g: number, b: number): boolean {
  return r > 140 && r < 225 && g > 105 && g < 185 && b > 35 && b < 115 && r - b > 65;
}

interface FrameSample {
  idx: number;
  relSec: number;
  whitePct: number;
  tealPct: number;
  planetNonTeal: number;
  creamCnt: number;
  enterCnt: number;
}

function measureCanvas(canvas: HTMLCanvasElement, idx: number, relSec: number): FrameSample {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { idx, relSec, whitePct: 0, tealPct: 0, planetNonTeal: 0, creamCnt: 0, enterCnt: 0 };
  const W = canvas.width;
  const H = canvas.height;
  const d = ctx.getImageData(0, 0, W, H).data;
  let whiteCnt = 0;
  let tealCnt = 0;
  let planetNonTeal = 0;
  let creamCnt = 0;
  let enterCnt = 0;
  let total = 0;

  for (let y = 10; y < H - 10; y += 3) {
    for (let x = 10; x < W - 10; x += 3) {
      total++;
      const i = (y * W + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const w = isWhite(r, g, b);
      const tl = isTealLike(r, g, b);
      if (w) whiteCnt++;
      if (tl) tealCnt++;
      if (!w && !tl && y > H * 0.08 && y < H * 0.96 && x > W * 0.14 && x < W * 0.86) {
        planetNonTeal++;
      }
      if (y > H * 0.16 && y < H * 0.74 && x > W * 0.32 && x < W * 0.68 && isCreamTile(r, g, b)) {
        creamCnt++;
      }
      if (y > H * 0.76 && y < H * 0.96 && x > W * 0.34 && x < W * 0.66 && (isEnterYellow(r, g, b) || isEnterBevel(r, g, b))) {
        enterCnt++;
      }
    }
  }
  return {
    idx,
    relSec: Number(relSec.toFixed(3)),
    whitePct: (whiteCnt / Math.max(1, total)) * 100,
    tealPct: (tealCnt / Math.max(1, total)) * 100,
    planetNonTeal,
    creamCnt,
    enterCnt,
  };
}

function detectLiveEvents(samples: FrameSample[]): Record<string, LiveEventEntry> {
  const pick = (s: FrameSample | undefined): LiveEventEntry =>
    s ? { relSec: s.relSec, frame: s.idx } : { relSec: null, frame: null };

  const whiteStart = samples.find((s) => s.whitePct > 92);
  const wipeStart = samples.find((s) => s.relSec >= -0.05 && s.tealPct > 0.35 && s.whitePct < 99.2);
  const wipe50 = samples.find((s) => s.relSec >= 0 && s.tealPct >= 50);
  const wipeEnd = samples.find((s) => s.relSec >= 0.4 && s.whitePct < 0.8);
  const planetFirstVisible = samples.find((s) => s.relSec >= 0.42 && s.planetNonTeal >= 45);

  // Subtract baseline planet cream pixels (cottage walls, dirt path) right before tiles appear!
  const baseCreamSamples = samples.filter((s) => s.relSec >= 1.6 && s.relSec <= 1.98).map((s) => s.creamCnt);
  const baseCream = baseCreamSamples.length
    ? baseCreamSamples.sort((a, b) => a - b)[Math.floor(baseCreamSamples.length / 2)]
    : 0;
  const settledCreamSamples = samples.filter((s) => s.relSec >= 3.6 && s.relSec <= 4.8).map((s) => s.creamCnt);
  const settledCream = settledCreamSamples.length
    ? settledCreamSamples.sort((a, b) => a - b)[Math.floor(settledCreamSamples.length / 2)]
    : 1000;
  const deltaCream = Math.max(1, settledCream - baseCream);
  const tilesStart = samples.find(
    (s) => s.relSec >= (wipeEnd?.relSec ?? 1.2) + 0.2 && s.creamCnt >= baseCream + Math.max(35, deltaCream * 0.08),
  );
  const tilesEnd = samples.find(
    (s) => s.relSec > (tilesStart?.relSec ?? 2.0) && s.creamCnt >= baseCream + deltaCream * 0.94,
  );

  const enterPopStart = samples.find((s) => s.relSec >= 2.2 && s.enterCnt >= 20);
  const enterSettledArr = samples.filter((s) => s.relSec >= 4.4 && s.relSec <= 5.2).map((s) => s.enterCnt);
  const enterSettledArea = enterSettledArr.length
    ? enterSettledArr.sort((a, b) => a - b)[Math.floor(enterSettledArr.length / 2)]
    : 1;
  const enterWindow = samples.filter((s) => s.relSec >= (enterPopStart?.relSec ?? 2.8) && s.relSec <= 4.4);
  let enterPeak = enterWindow[0];
  for (const s of enterWindow) {
    if (!enterPeak || s.enterCnt > enterPeak.enterCnt) enterPeak = s;
  }
  const peakRatio = enterSettledArea > 0 && enterPeak ? Number((enterPeak.enterCnt / enterSettledArea).toFixed(2)) : 1;
  const enterSettle = samples.find(
    (s) => s.relSec >= (enterPeak?.relSec ?? 3.8) + 0.12 && Math.abs(s.enterCnt - enterSettledArea) <= enterSettledArea * 0.05,
  );

  return {
    whiteStart: pick(whiteStart),
    wipeStart: pick(wipeStart),
    wipe50: pick(wipe50),
    wipeEnd: pick(wipeEnd),
    planetFirstVisible: pick(planetFirstVisible),
    tilesStart: pick(tilesStart),
    tilesEnd: pick(tilesEnd),
    enterPopStart: pick(enterPopStart),
    enterPeak: enterPeak ? { relSec: enterPeak.relSec, frame: enterPeak.idx, areaRatio: peakRatio } : { relSec: null, frame: null },
    enterSettle: pick(enterSettle),
  };
}

export interface SequencePanelHandle {
  show(): void;
  hide(): void;
  recordLive30fps(): Promise<LiveAnalysisJson | null>;
}

export function mountSequenceComparePanel(container: HTMLElement): SequencePanelHandle {
  container.innerHTML = `
    <div class="seq-panel-top">
      <div class="seq-controls">
        <button id="seqPlayBtn" class="mini-btn seq-play">▶ PLAY</button>
        <button id="seqPrevFrame" class="mini-btn">−1</button>
        <button id="seqNextFrame" class="mini-btn">+1</button>
        <select id="seqSpeedSel" class="select-input compact">
          <option value="0.25">0.25×</option>
          <option value="0.5">0.5×</option>
          <option value="1" selected>1×</option>
        </select>
        <input id="seqSyncRange" class="seq-sync-range" type="range" min="${START_REL_SEC}" max="${END_REL_SEC}" step="${(1 / FPS).toFixed(4)}" value="3.833" />
        <span id="seqTimeReadout" class="seq-time-readout">t_rel +3.83s · REF 9.53s</span>
      </div>
      <div class="seq-actions">
        <button id="seqRecordBtn" class="toggle-btn warn">RECORD LIVE 30 FPS</button>
        <span id="seqRecordStatus" class="seq-record-status">Ready</span>
      </div>
    </div>

    <div class="seq-milestones">
      <button data-jump="-1.0" class="mini-btn">White</button>
      <button data-jump="0.367" class="mini-btn">Wipe 50%</button>
      <button data-jump="0.73" class="mini-btn">Planet Rise</button>
      <button data-jump="2.55" class="mini-btn">Tiles In</button>
      <button data-jump="3.833" class="mini-btn">ENTER Peak</button>
      <button data-jump="4.6" class="mini-btn">Settled</button>
      <button data-jump="5.5" class="mini-btn">Pulse ~11.2s</button>
    </div>

    <div class="seq-stage-grid">
      <div class="seq-pane">
        <span class="pane-badge ref-badge" id="seqRefBadge">REF · ref_loading.mp4 (30 fps)</span>
        <img id="seqRefImg" alt="Reference 30 fps frame" draggable="false" />
      </div>
      <div class="seq-pane">
        <span class="pane-badge live-badge" id="seqLiveBadge">LIVE · Phase 2 (30 fps)</span>
        <canvas id="seqLiveCanvas" width="${CAPTURE_W}" height="${CAPTURE_H}"></canvas>
        <img id="seqLiveImg" alt="Recorded live 30 fps frame" class="hidden" draggable="false" />
      </div>
    </div>

    <div class="seq-bottom-grid">
      <div class="metric-card">
        <div class="metric-card-title">
          <span>30 FPS SEQUENCE EVENTS TABLE (target ≤ ±0.15 s rel)</span>
          <span id="seqSummaryBadge" class="badge-na">—</span>
        </div>
        <table class="metric-table" id="seqEventsTable"></table>
      </div>
      <div class="metric-card">
        <div class="metric-card-title"><span>30 FPS PULSE INVESTIGATION (~11.2 s)</span></div>
        <p id="seqPulseNote" class="seq-pulse-note">Loading reference analysis…</p>
        <div class="seq-pulse-meta">
          <span>Title BG: <strong>#6dcabb</strong></span>
          <span>Wipe dur: <strong>${TITLE_TIMING.wipeDurationSec.toFixed(2)}s</strong></span>
          <span>Min white: <strong>${TITLE_TIMING.minWhiteSec.toFixed(1)}s</strong></span>
        </div>
      </div>
    </div>
    <canvas id="seqWorkCanvas" width="${CAPTURE_W}" height="${CAPTURE_H}" class="hidden"></canvas>
  `;

  const q = <T extends Element>(id: string) => container.querySelector(`#${id}`) as T;
  const playBtn = q<HTMLButtonElement>('seqPlayBtn');
  const prevBtn = q<HTMLButtonElement>('seqPrevFrame');
  const nextBtn = q<HTMLButtonElement>('seqNextFrame');
  const speedSel = q<HTMLSelectElement>('seqSpeedSel');
  const syncRange = q<HTMLInputElement>('seqSyncRange');
  const timeReadout = q<HTMLSpanElement>('seqTimeReadout');
  const recordBtn = q<HTMLButtonElement>('seqRecordBtn');
  const recordStatus = q<HTMLSpanElement>('seqRecordStatus');
  const refBadge = q<HTMLSpanElement>('seqRefBadge');
  const liveBadge = q<HTMLSpanElement>('seqLiveBadge');
  const refImg = q<HTMLImageElement>('seqRefImg');
  const liveCanvas = q<HTMLCanvasElement>('seqLiveCanvas');
  const liveImg = q<HTMLImageElement>('seqLiveImg');
  const workCanvas = q<HTMLCanvasElement>('seqWorkCanvas');
  const eventsTable = q<HTMLTableElement>('seqEventsTable');
  const summaryBadge = q<HTMLSpanElement>('seqSummaryBadge');
  const pulseNote = q<HTMLParagraphElement>('seqPulseNote');

  let refAnalysis: RefAnalysisJson | null = null;
  let liveAnalysis: LiveAnalysisJson | null = null;
  let hasRecordedLive = false;
  let snap: TitleSnapshotRenderer | null = null;
  let currentRelSec = 3.833;
  let playing = false;
  let playRaf = 0;
  let lastPlayNow = 0;

  function ensureSnap(): TitleSnapshotRenderer {
    if (!snap) snap = createTitlePlanetSnapshotRenderer(workCanvas);
    return snap;
  }

  function renderFrameAt(relSec: number): void {
    currentRelSec = Math.max(START_REL_SEC, Math.min(5.8, relSec));
    syncRange.value = String(Math.min(END_REL_SEC, currentRelSec));

    const refAbs = REF_WIPE_START_ABS + currentRelSec;
    const refFrame = Math.max(1, Math.min(398, Math.round(refAbs * FPS) + 1));
    refImg.src = `/reference/frames/loading30/frame_${String(refFrame).padStart(4, '0')}.png`;
    refBadge.textContent = `REF · loading30 f${String(refFrame).padStart(4, '0')} (${refAbs.toFixed(2)}s)`;

    const liveIdx = Math.max(1, Math.min(TOTAL_LIVE_FRAMES, Math.round((currentRelSec - START_REL_SEC) * FPS) + 1));
    if (hasRecordedLive) {
      liveCanvas.classList.add('hidden');
      liveImg.classList.remove('hidden');
      liveImg.src = `/reference/frames/live_loading30/frame_${String(liveIdx).padStart(4, '0')}.png`;
      liveBadge.textContent = `LIVE · recorded f${String(liveIdx).padStart(4, '0')} (t_rel ${currentRelSec >= 0 ? '+' : ''}${currentRelSec.toFixed(2)}s)`;
    } else {
      liveImg.classList.add('hidden');
      liveCanvas.classList.remove('hidden');
      ensureSnap().captureRelSec(liveCanvas, Math.min(END_REL_SEC, currentRelSec), { progress: 1 });
      liveBadge.textContent = `LIVE · realtime (t_rel ${currentRelSec >= 0 ? '+' : ''}${currentRelSec.toFixed(2)}s)`;
    }

    timeReadout.textContent = `t_rel ${currentRelSec >= 0 ? '+' : ''}${currentRelSec.toFixed(2)}s · REF ${refAbs.toFixed(2)}s`;
  }

  function renderEventsTable(): void {
    const keys: Array<keyof typeof REF_LOADING_EVENTS> = [
      'whiteStart',
      'wipeStart',
      'wipe50',
      'wipeEnd',
      'planetFirstVisible',
      'tilesStart',
      'tilesEnd',
      'enterPopStart',
      'enterPeak',
      'enterSettle',
    ];
    let passCnt = 0;
    let totalChecked = 0;

    const rows = keys
      .map((k) => {
        const refDef = REF_LOADING_EVENTS[k];
        const liveEv = liveAnalysis?.events?.[k];
        const isWhite = k === 'whiteStart';
        const refStr = `${refDef.absSec.toFixed(2)}s (${refDef.relSec >= 0 ? '+' : ''}${refDef.relSec.toFixed(2)}s)`;
        const liveStr =
          liveEv && liveEv.relSec !== null
            ? `${liveEv.relSec >= 0 ? '+' : ''}${liveEv.relSec.toFixed(2)}s${liveEv.areaRatio ? ` (${liveEv.areaRatio}×)` : ''}`
            : '—';
        let deltaStr = '—';
        let badge = '<span class="badge-na">PENDING</span>';

        if (isWhite) {
          badge = '<span class="badge-pass">MIN 1.2s</span>';
          deltaStr = 'load-driven';
        } else if (liveEv && liveEv.relSec !== null) {
          totalChecked++;
          const d = liveEv.relSec - refDef.relSec;
          deltaStr = `${d >= 0 ? '+' : ''}${d.toFixed(3)}s`;
          const ok = Math.abs(d) <= EVENT_TOLERANCE_SEC;
          if (ok) passCnt++;
          badge = `<span class="${ok ? 'badge-pass' : 'badge-fail'}">${ok ? 'PASS' : 'FAIL'}</span>`;
        }
        return `<tr><td>${refDef.label}</td><td>${refStr}</td><td>${liveStr}</td><td>${deltaStr}</td><td>${badge}</td></tr>`;
      })
      .join('');

    eventsTable.innerHTML = `
      <thead><tr><th>Event</th><th>REF (abs / rel)</th><th>LIVE (rel)</th><th>Δ</th><th>±0.15s</th></tr></thead>
      <tbody>${rows}</tbody>
    `;
    if (totalChecked > 0) {
      summaryBadge.textContent = `${passCnt}/${totalChecked} PASS`;
      summaryBadge.className = passCnt === totalChecked ? 'badge-pass' : 'badge-fail';
    } else {
      summaryBadge.textContent = 'RECORD TO CHECK';
      summaryBadge.className = 'badge-na';
    }
  }

  async function loadSaved(): Promise<void> {
    try {
      const r = await fetch(`/reference/loading_30fps_analysis.json?t=${Date.now()}`);
      if (r.ok) {
        refAnalysis = (await r.json()) as RefAnalysisJson;
        if (refAnalysis.pulse112Investigation) {
          const p = refAnalysis.pulse112Investigation;
          pulseNote.textContent = `${p.verdict} (first drop f${p.firstTextDrop?.frame ?? '?'} @ ${p.firstTextDrop?.absSec?.toFixed(2) ?? '?'}s → f${p.lastTextDrop?.frame ?? '?'} @ ${p.lastTextDrop?.absSec?.toFixed(2) ?? '?'}s). Our Phase 2 ENTER tag implements hover squash/flip feedback PLUS a gentle optional breathing pulse when settled.`;
        }
      }
    } catch {
      pulseNote.textContent = 'Run npm run extract-loading-30fps to load reference pulse notes.';
    }
    try {
      const lr = await fetch(`/reference/live_loading_30fps_analysis.json?t=${Date.now()}`);
      if (lr.ok) {
        liveAnalysis = (await lr.json()) as LiveAnalysisJson;
        hasRecordedLive = liveAnalysis.frameCount >= TOTAL_LIVE_FRAMES;
      }
    } catch {
      hasRecordedLive = false;
    }
    renderEventsTable();
  }

  async function recordLive30fps(): Promise<LiveAnalysisJson | null> {
    playing = false;
    playBtn.textContent = '▶ PLAY';
    recordBtn.disabled = true;
    recordStatus.textContent = `Recording 0/${TOTAL_LIVE_FRAMES}…`;
    const renderer = ensureSnap();
    // Separate 2D destination canvas — NEVER pass the WebGL2 workCanvas to getContext('2d')!
    const outCanvas = document.createElement('canvas');
    outCanvas.width = CAPTURE_W;
    outCanvas.height = CAPTURE_H;
    const samples: FrameSample[] = [];
    const batchSize = 20;
    let batch: Array<{ index: number; dataUrl: string }> = [];

    for (let i = 0; i < TOTAL_LIVE_FRAMES; i++) {
      const idx = i + 1;
      const tRel = START_REL_SEC + i / FPS;
      renderer.captureRelSec(outCanvas, tRel, { progress: Math.min(1, Math.max(0.15, (i + 1) / 36)) });
      samples.push(measureCanvas(outCanvas, idx, tRel));
      batch.push({ index: idx, dataUrl: outCanvas.toDataURL('image/png') });

      if (batch.length >= batchSize || idx === TOTAL_LIVE_FRAMES) {
        recordStatus.textContent = `Saving ${idx}/${TOTAL_LIVE_FRAMES}…`;
        const resp = await fetch('/api/sequence/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ clear: idx <= batchSize, frames: batch }),
        });
        if (!resp.ok) {
          recordStatus.textContent = `Save failed (${resp.status})`;
          recordBtn.disabled = false;
          return null;
        }
        batch = [];
      }
      if (i % 6 === 0) await new Promise((r) => setTimeout(r, 0));
    }

    const events = detectLiveEvents(samples);
    const analysis: LiveAnalysisJson = {
      recordedAt: new Date().toISOString(),
      fps: FPS,
      startRelSec: START_REL_SEC,
      endRelSec: END_REL_SEC,
      frameCount: TOTAL_LIVE_FRAMES,
      events,
    };
    await fetch('/api/sequence/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysis }),
    });

    liveAnalysis = analysis;
    hasRecordedLive = true;
    recordStatus.textContent = `Saved ${TOTAL_LIVE_FRAMES} frames @ 30 fps!`;
    recordBtn.disabled = false;
    renderEventsTable();
    renderFrameAt(currentRelSec);
    return analysis;
  }

  function stepPlayback(now: number): void {
    if (!playing) return;
    playRaf = requestAnimationFrame(stepPlayback);
    const dt = Math.min(0.08, (now - lastPlayNow) / 1000);
    lastPlayNow = now;
    const speed = Number(speedSel.value) || 1;
    let next = currentRelSec + dt * speed;
    if (next > END_REL_SEC) next = START_REL_SEC;
    renderFrameAt(next);
  }

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? '⏸ PAUSE' : '▶ PLAY';
    if (playing) {
      lastPlayNow = performance.now();
      playRaf = requestAnimationFrame(stepPlayback);
    } else {
      cancelAnimationFrame(playRaf);
    }
  });
  prevBtn.addEventListener('click', () => {
    playing = false;
    playBtn.textContent = '▶ PLAY';
    renderFrameAt(currentRelSec - 1 / FPS);
  });
  nextBtn.addEventListener('click', () => {
    playing = false;
    playBtn.textContent = '▶ PLAY';
    renderFrameAt(currentRelSec + 1 / FPS);
  });
  syncRange.addEventListener('input', () => {
    playing = false;
    playBtn.textContent = '▶ PLAY';
    renderFrameAt(Number(syncRange.value));
  });
  recordBtn.addEventListener('click', () => void recordLive30fps());
  container.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playing = false;
      playBtn.textContent = '▶ PLAY';
      renderFrameAt(Number(btn.dataset.jump ?? 0));
    });
  });

  (window as unknown as Record<string, unknown>).__seqApi = {
    recordLive30fps,
    jumpTo: (relSec: number) => renderFrameAt(relSec),
    getEvents: () => liveAnalysis?.events ?? null,
  };

  return {
    show() {
      container.classList.remove('hidden');
      void loadSaved().then(() => renderFrameAt(currentRelSec));
    },
    hide() {
      playing = false;
      playBtn.textContent = '▶ PLAY';
      cancelAnimationFrame(playRaf);
      container.classList.add('hidden');
    },
    recordLive30fps,
  };
}
