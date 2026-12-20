/**
 * Phase 2C explicit Flow State Machine & timing spec:
 *   BOOT -> LOADING_1 -> FLOWER_SHOWER_A -> MENU -> (Enter) -> LOADING_2 -> FLOWER_SHOWER_B -> GAMEPLAY
 *
 * All motion is full-rate continuous delta-time driven (zero stepped wind or frame-counted boil).
 */

export type FlowState =
  | 'BOOT'
  | 'LOADING_1'
  | 'FLOWER_SHOWER_A'
  | 'MENU'
  | 'LOADING_2'
  | 'FLOWER_SHOWER_B'
  | 'GAMEPLAY';

export const ALL_FLOW_STATES: readonly FlowState[] = [
  'BOOT',
  'LOADING_1',
  'FLOWER_SHOWER_A',
  'MENU',
  'LOADING_2',
  'FLOWER_SHOWER_B',
  'GAMEPLAY',
] as const;

export const FLOW_TIMING = {
  /** Minimum display duration for LOADING_1 and LOADING_2 (min bloom 3.0 s). */
  minLoadingSec: 3.00,
  /** Stroke-by-stroke write-on duration for "Loading..." lettering. */
  loadingWriteOnSec: 1.30,
  /** Overlapping wind-gust exit duration running on top of shower start (0 s dead gap!). */
  loadingExitGustSec: 0.75,
  /** Calm dissolve beat compatibility constant. */
  loadingHoldBeatSec: 0.75,
  /** Continuous smooth cycle cadence for the 3 dots after write-on completes. */
  dotCycleSec: 0.52,

  /** Total flower shower duration (overlapping reveal + trailing petals). */
  showerDurationSec: 5.20,
  /** Crisp white liquid smootherstep S-curve reveal start/end (3.30 s duration). */
  showerRevealStartSec: 0.10,
  showerRevealEndSec: 3.40,

  /** Mustard paper scroll enter button roll-in delay after reveal hits 90%, duration, input enable. */
  enterScrollDelayAfter90Sec: 0.80,
  enterScrollDurSec: 1.80,
  enterInputEnableSec: 1.00,

  /** Paper cross-fade from MENU -> LOADING_2 giving the "enter" button time to roll off screen. */
  enterCrossFadeSec: 0.72,

  /** Gentle cross-fade replacing the flower shower when prefers-reduced-motion is set. */
  reducedCrossFadeSec: 0.70,
} as const;

export function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
}

/** Ken Perlin smootherstep S-curve: symmetric ease with zero 1st & 2nd derivatives at ends. */
export function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function easeInOutSine(t: number): number {
  const x = clamp01(t);
  return 0.5 - 0.5 * Math.cos(Math.PI * x);
}

export function easeOutBack(t: number, overshoot = 1.35): number {
  const x = clamp01(t) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function easeInBack(t: number, overshoot = 1.55): number {
  const x = clamp01(t);
  return (overshoot + 1) * x * x * x - overshoot * x * x;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeInOutQuint(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2;
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

export interface DampedState {
  value: number;
  vel: number;
}

/**
 * Critically damped spring step (Game Programming Gems 4 style), mutating `state` in place
 * for zero per-frame heap allocations.
 */
export function criticallyDampedStep(
  state: DampedState,
  target: number,
  smoothTime: number,
  dt: number,
): number {
  const st = Math.max(0.0001, smoothTime);
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = state.value - target;
  const temp = (state.vel + omega * change) * dt;
  state.vel = (state.vel - omega * temp) * exp;
  state.value = target + (change + temp) * exp;
  return state.value;
}

export type FlowStateListener = (next: FlowState, prev: FlowState) => void;

export class FlowStateMachine {
  private current: FlowState = 'BOOT';
  private elapsed = 0;
  private readonly listeners = new Set<FlowStateListener>();

  public get state(): FlowState {
    return this.current;
  }

  public get stateElapsedSec(): number {
    return this.elapsed;
  }

  public tick(dt: number): void {
    this.elapsed += dt > 0 ? dt : 0;
  }

  public transitionTo(next: FlowState): void {
    if (next === this.current) return;
    const prev = this.current;
    this.current = next;
    this.elapsed = 0;
    for (const fn of this.listeners) fn(next, prev);
  }

  /** Dev/testing jump that always resets stateElapsedSec even if re-entering the same state. */
  public jumpTo(next: FlowState): void {
    const prev = this.current;
    this.current = next;
    this.elapsed = 0;
    for (const fn of this.listeners) fn(next, prev);
  }

  public onChange(fn: FlowStateListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
