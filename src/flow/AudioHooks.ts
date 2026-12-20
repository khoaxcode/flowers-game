/**
 * Phase 2B Audio Hooks (unlock-only stub; full Web Audio synthesis arrives in Phase 7).
 */

let audioCtx: AudioContext | null = null;
let unlocked = false;

export function unlockAudio(): void {
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    unlocked = true;
  } catch {
    // Graceful no-op when audio is disallowed
  }
}

export function isAudioUnlocked(): boolean {
  return unlocked;
}

/** Hook fired when the user presses Enter on the Menu (no sound synthesized yet). */
export function onEnterPressedAudioHook(): void {
  unlockAudio();
}

/** Hook fired when Flower Shower A or B begins (no sound synthesized yet). */
export function onShowerStartAudioHook(_variant: 'A' | 'B'): void {
  // Phase 7 will trigger gentle petal breeze & chime here
}
