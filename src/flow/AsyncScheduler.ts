/**
 * Lightweight main-thread yielding helpers so scene building, atlas prep, and shader warm-up
 * stay sliced into <= 4 ms chunks without starving 60/120 Hz animations.
 */

type SchedulerYieldFn = () => Promise<void>;

let persistentChannel: MessageChannel | null = null;
const pendingResolvers: Array<() => void> = [];

function getChannelYield(): Promise<void> {
  if (typeof MessageChannel === 'undefined') {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
  if (!persistentChannel) {
    persistentChannel = new MessageChannel();
    persistentChannel.port1.onmessage = () => {
      const fn = pendingResolvers.shift();
      if (fn) fn();
    };
  }
  return new Promise((resolve) => {
    pendingResolvers.push(resolve);
    persistentChannel!.port2.postMessage(null);
  });
}

/**
 * Yields back to the browser event loop / compositor using `scheduler.yield()` when available,
 * otherwise a persistent zero-allocation MessageChannel hop.
 */
export function yieldToMain(): Promise<void> {
  const sched = (globalThis as { scheduler?: { yield?: SchedulerYieldFn } }).scheduler;
  if (sched && typeof sched.yield === 'function') {
    return sched.yield();
  }
  return getChannelYield();
}

/**
 * Runs a list of tasks sequentially, yielding back to the compositor whenever elapsed time
 * in the current slice reaches `budgetMs` (default 3.5 ms <= 4 ms budget).
 */
export async function runChunked(
  tasks: Array<() => void | Promise<void>>,
  budgetMs = 3.5,
  onProgress?: (fraction: number) => void,
): Promise<void> {
  const total = tasks.length;
  if (total === 0) {
    onProgress?.(1);
    return;
  }
  let sliceStart = performance.now();
  for (let i = 0; i < total; i++) {
    const res = tasks[i]();
    if (res && typeof (res as Promise<void>).then === 'function') {
      await res;
      sliceStart = performance.now();
    }
    onProgress?.((i + 1) / total);
    if (i + 1 < total && performance.now() - sliceStart >= budgetMs) {
      await yieldToMain();
      sliceStart = performance.now();
    }
  }
}

/** Yields across one animation frame (useful when scheduling GPU uploads on idle ticks). */
export function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}
