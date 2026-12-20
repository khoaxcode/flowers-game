import { ALL_FLOW_STATES, type FlowState } from './FlowStateMachine';

export interface FrameBucket {
  label: string;
  minMs: number;
  maxMs: number;
  count: number;
}

export interface LongFrameEntry {
  state: FlowState;
  tSec: number;
  dtMs: number;
}

export interface FramePacingStats {
  count: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  mean: number;
  over20Count: number;
  estimatedHz: number;
  buckets: FrameBucket[];
  longFrames: LongFrameEntry[];
  pass: boolean;
}

const MAX_SAMPLES = 1200;

const BUCKET_DEFS: ReadonlyArray<[string, number, number]> = [
  ['0–8', 0, 8],
  ['8–12', 8, 12],
  ['12–16', 12, 16],
  ['16–18', 16, 18],
  ['18–20', 18, 20],
  ['20–33', 20, 33],
  ['>33', 33, Infinity],
];

const STATE_TO_IDX = new Map<FlowState, number>(ALL_FLOW_STATES.map((s, i) => [s, i]));

/**
 * Zero-allocation ring buffer tracking frame deltas per FlowState.
 * Target: no frame > 20 ms at 60 Hz, P99 <= 18 ms.
 */
export class FramePacer {
  private readonly deltas = new Float32Array(MAX_SAMPLES);
  private readonly stateIds = new Uint8Array(MAX_SAMPLES);
  private readonly timesSec = new Float32Array(MAX_SAMPLES);
  private readonly sortScratch = new Float32Array(MAX_SAMPLES);
  private writeIdx = 0;
  private filled = 0;
  private startMs = 0;

  public reset(nowMs = performance.now()): void {
    this.writeIdx = 0;
    this.filled = 0;
    this.startMs = nowMs;
  }

  /** Hot-path record method: ZERO heap allocations! */
  public recordFrame(dtMs: number, state: FlowState, nowMs: number): void {
    if (this.startMs === 0) this.startMs = nowMs;
    if (!(dtMs > 0) || !Number.isFinite(dtMs)) return;
    const clamped = dtMs > 500 ? 500 : dtMs;
    const i = this.writeIdx;
    this.deltas[i] = clamped;
    this.stateIds[i] = STATE_TO_IDX.get(state) ?? 0;
    this.timesSec[i] = (nowMs - this.startMs) * 0.001;
    this.writeIdx = (i + 1) % MAX_SAMPLES;
    if (this.filled < MAX_SAMPLES) this.filled++;
  }

  public getStats(): FramePacingStats {
    const n = this.filled;
    const buckets: FrameBucket[] = BUCKET_DEFS.map(([label, minMs, maxMs]) => ({
      label,
      minMs,
      maxMs,
      count: 0,
    }));

    if (n === 0) {
      return {
        count: 0,
        p50: 0,
        p95: 0,
        p99: 0,
        max: 0,
        mean: 0,
        over20Count: 0,
        estimatedHz: 60,
        buckets,
        longFrames: [],
        pass: true,
      };
    }

    let sum = 0;
    let maxVal = 0;
    let over20 = 0;
    const over20List: LongFrameEntry[] = [];
    const topCandidate: LongFrameEntry[] = [];

    for (let i = 0; i < n; i++) {
      const idx = (this.writeIdx - n + i + MAX_SAMPLES) % MAX_SAMPLES;
      const d = this.deltas[idx];
      this.sortScratch[i] = d;
      sum += d;
      if (d > maxVal) maxVal = d;
      if (d > 20.0) {
        over20++;
        over20List.push({
          state: ALL_FLOW_STATES[this.stateIds[idx]] ?? 'BOOT',
          tSec: Number(this.timesSec[idx].toFixed(2)),
          dtMs: Number(d.toFixed(2)),
        });
      }
      for (let b = 0; b < buckets.length; b++) {
        const bk = buckets[b];
        if (d >= bk.minMs && d < bk.maxMs) {
          bk.count++;
          break;
        }
      }
      if (topCandidate.length < 6 || d > topCandidate[topCandidate.length - 1].dtMs) {
        topCandidate.push({
          state: ALL_FLOW_STATES[this.stateIds[idx]] ?? 'BOOT',
          tSec: Number(this.timesSec[idx].toFixed(2)),
          dtMs: Number(d.toFixed(2)),
        });
        topCandidate.sort((a, b) => b.dtMs - a.dtMs);
        if (topCandidate.length > 6) topCandidate.pop();
      }
    }

    const slice = this.sortScratch.subarray(0, n);
    slice.sort();

    const pct = (p: number) => slice[Math.min(n - 1, Math.floor((n - 1) * p))];
    const p50 = Number(pct(0.50).toFixed(2));
    const p95 = Number(pct(0.95).toFixed(2));
    const p99 = Number(pct(0.99).toFixed(2));
    const max = Number(maxVal.toFixed(2));
    const mean = Number((sum / n).toFixed(2));
    const estimatedHz = p50 > 0 ? Math.round(1000 / p50) : 60;

    over20List.sort((a, b) => b.dtMs - a.dtMs);
    const longFrames = over20List.length > 0 ? over20List.slice(0, 12) : topCandidate.slice(0, 5);

    return {
      count: n,
      p50,
      p95,
      p99,
      max,
      mean,
      over20Count: over20,
      estimatedHz,
      buckets,
      longFrames,
      pass: p99 <= 18.0 && over20 === 0,
    };
  }
}

/**
 * Draws a crisp cut-paper frame-time histogram showing 18 ms (P99) and 20 ms (max) targets.
 */
export function drawFramePacingHistogram(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  stats: FramePacingStats,
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#f8f8f3';
  ctx.fillRect(0, 0, w, h);

  const padL = 36;
  const padR = 14;
  const padT = 18;
  const padB = 30;
  const chartW = Math.max(40, w - padL - padR);
  const chartH = Math.max(40, h - padT - padB);
  const n = stats.buckets.length;
  const maxCount = Math.max(1, ...stats.buckets.map((b) => b.count));

  // Subtle horizontal gridlines
  ctx.strokeStyle = 'rgba(38,47,53,0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 3; i++) {
    const gy = padT + (chartH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(padL, gy);
    ctx.lineTo(w - padR, gy);
    ctx.stroke();
  }

  // Bars
  const slotW = chartW / n;
  const barW = Math.max(12, slotW * 0.68);
  ctx.font = 'bold 10px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';

  for (let i = 0; i < n; i++) {
    const bk = stats.buckets[i];
    const cx = padL + slotW * (i + 0.5);
    const barH = Math.max(bk.count > 0 ? 3 : 0, (bk.count / maxCount) * chartH);
    const x = cx - barW * 0.5;
    const y = padT + chartH - barH;

    // Color buckets: cool sage/teal <=16ms, amber 16–20ms, coral >20ms
    const fill =
      bk.minMs >= 20 ? '#d47052' : bk.minMs >= 16 ? '#ead45f' : '#58a970';
    if (barH > 0) {
      ctx.fillStyle = fill;
      ctx.fillRect(x, y, barW, barH);
      ctx.strokeStyle = '#262f35';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, barW, barH);

      ctx.fillStyle = '#262f35';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(bk.count), cx, y - 2);
    }

    ctx.fillStyle = '#262f35';
    ctx.textBaseline = 'top';
    ctx.fillText(bk.label, cx, padT + chartH + 6);
  }

  // Vertical dashed threshold lines for 18 ms (P99) and 20 ms (max target)
  const x18 = padL + slotW * 4;
  const x20 = padL + slotW * 5;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.6;

  ctx.strokeStyle = '#b9883c';
  ctx.beginPath();
  ctx.moveTo(x18, padT);
  ctx.lineTo(x18, padT + chartH);
  ctx.stroke();
  ctx.fillStyle = '#9e6b21';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('18ms', x18 + 2, padT - 2);

  ctx.strokeStyle = '#c0442f';
  ctx.beginPath();
  ctx.moveTo(x20, padT);
  ctx.lineTo(x20, padT + chartH);
  ctx.stroke();
  ctx.fillStyle = '#c0442f';
  ctx.fillText('20ms', x20 + 2, padT - 2);
  ctx.restore();

  // Axes
  ctx.strokeStyle = '#262f35';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, padT + chartH);
  ctx.lineTo(w - padR, padT + chartH);
  ctx.stroke();

  // Y max label
  ctx.fillStyle = '#262f35';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(String(maxCount), padL - 5, padT);
  ctx.textBaseline = 'bottom';
  ctx.fillText('0', padL - 5, padT + chartH);
  ctx.textAlign = 'right';
  ctx.fillText('ms', w - padR, h - 2);
}
