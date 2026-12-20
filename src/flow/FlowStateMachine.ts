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
  /** Minimum display duration for LOADING_1 and LOADING_2 (calm, unhurried pace). */
  minLoadingSec: 4.40,
  /** Stroke-by-stroke write-on duration for "Loading..." lettering. */
  loadingWriteOnSec: 1.90,
  /** Unhurried natural dissolve beat at 100% bloom so "Loading..." & flower fade like silk. */
  loadingHoldBeatSec: 0.95,
  /** Continuous smooth cycle cadence for the 3 dots after write-on completes. */
  dotCycleSec: 0.60,

  /** Total flower shower duration (slow, dreamy drift). */
  showerDurationSec: 6.80,
  /** Soft white liquid metaball reveal start/end (duration 4.40 s). */
  showerRevealStartSec: 0.20,
  showerRevealEndSec: 4.60,

  /** Paper cross-fade from MENU -> LOADING_2 giving the "enter" button time to roll off screen. */
  enterCrossFadeSec: 0.72,

  /** Gentle cross-fade replacing the flower shower when prefers-reduced-motion is set. */
  reducedCrossFadeSec: 0.70,
} as const;

export function clamp01(x: number): number {
  return x <= 0 ? 0 : x >= 1 ? 1 : x;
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
