/**
 * Phase 2B minimal MENU "enter" button (exact Style Lock mustard tag grammar):
 *   - flat mustard body (#ecd45b) + darker golden top bevel band (#b9883c)
 *   - thick ink outline (#283136) + pixel-ish lowercase "enter" in #f4f1e0
 *   - hover: squash + playful tilt-flip feel + brighten
 *   - press: sink
 *   - keyboard Enter/Space + crisp :focus-visible ring
 */

const ENTER_COLORS = {
  body: '#ecd45b',
  bevel: '#b9883c',
  text: '#f4f1e0',
  ink: '#283136',
} as const;

export function drawMenuEnterTagToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale = 1,
  alpha = 1,
): void {
  if (scale <= 0.01 || alpha <= 0.01) return;

  const baseW = Math.max(114, Math.min(204, w * 0.118));
  const baseH = Math.max(42, Math.min(82, h * 0.072));
  const cx = w * 0.5;
  const cy = h * 0.84;
  const border = Math.max(2.2, h * 0.003);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const hw = baseW * 0.5;
  const hh = baseH * 0.5;
  const bevelH = baseH * 0.26;

  // Hard cut-paper offset shadow
  ctx.fillStyle = 'rgba(40, 49, 54, 0.88)';
  ctx.beginPath();
  ctx.moveTo(-hw + 6, -hh + 5);
  ctx.lineTo(hw + 3, -hh + 6.5);
  ctx.lineTo(hw + 5, hh + 5);
  ctx.lineTo(-hw + 3, hh + 4);
  ctx.closePath();
  ctx.fill();

  // Hand-cut trapezoid mustard tag
  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh);
  ctx.lineTo(hw - 1, -hh + 1.5);
  ctx.lineTo(hw + 1, hh);
  ctx.lineTo(-hw - 1, hh - 1);
  ctx.closePath();
  ctx.fillStyle = ENTER_COLORS.body;
  ctx.fill();

  // Darker top bevel band
  ctx.save();
  ctx.clip();
  ctx.fillStyle = ENTER_COLORS.bevel;
  ctx.fillRect(-hw - 4, -hh - 2, baseW + 8, bevelH + 2);
  ctx.restore();

  // Ink border
  ctx.strokeStyle = ENTER_COLORS.ink;
  ctx.lineWidth = border;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Bevel crease line
  ctx.beginPath();
  ctx.moveTo(-hw + 1, -hh + bevelH);
  ctx.lineTo(hw, -hh + bevelH + 1);
  ctx.strokeStyle = 'rgba(40, 49, 54, 0.55)';
  ctx.lineWidth = Math.max(1.2, border * 0.52);
  ctx.stroke();

  // Handwritten pixel-ish lowercase "enter"
  const fontSize = Math.round(baseH * 0.50);
  ctx.font = `900 ${fontSize}px ui-monospace, "Cascadia Mono", "Consolas", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textY = bevelH * 0.42;

  ctx.fillStyle = 'rgba(40, 49, 54, 0.85)';
  ctx.fillText('enter', 2, textY + 2);
  ctx.fillStyle = ENTER_COLORS.text;
  ctx.fillText('enter', 0, textY);

  ctx.restore();
}

import { clamp01, easeInBack, easeInOutSine, easeOutBack } from './FlowStateMachine';

type EnterTagPhase = 'hidden' | 'entering' | 'idle' | 'exiting';

const ROLL_IN_DUR = 0.72;
const ROLL_OUT_DUR = 0.52;
const REDUCED_FADE_DUR = 0.25;

export class MenuEnterTagController {
  public readonly button: HTMLButtonElement;
  private hovered = false;
  private pressed = false;
  private phase: EnterTagPhase = 'hidden';
  private phaseTime = 0;
  private idleTime = 0;
  // Smooth damped hover / press blend factors (zero per-frame heap allocations!)
  private hoverBlend = 0;
  private pressBlend = 0;

  constructor(button: HTMLButtonElement, onActivate: () => void) {
    this.button = button;

    this.button.addEventListener('pointerenter', () => {
      this.hovered = true;
    });
    this.button.addEventListener('pointerleave', () => {
      this.hovered = false;
      this.pressed = false;
    });
    this.button.addEventListener('pointerdown', () => {
      if (this.phase !== 'idle' && this.phase !== 'entering') return;
      this.pressed = true;
    });
    this.button.addEventListener('pointerup', () => {
      this.pressed = false;
    });
    this.button.addEventListener('click', (e) => {
      e.preventDefault();
      if (this.phase !== 'idle' && this.phase !== 'entering') return;
      onActivate();
    });

    this.hideImmediate();
  }

  /** Smoothly rolls the mustard "enter" tag up and into frame with a gentle settle. */
  public rollIn(): void {
    this.phase = 'entering';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.button.disabled = false;
    this.button.style.visibility = 'visible';
    this.button.style.pointerEvents = 'auto';
    this.button.setAttribute('aria-hidden', 'false');
    this.update(0, false);
  }

  /** Anticipation dip followed by a playful tumbling roll off the bottom-right edge. */
  public rollOut(): void {
    if (this.phase === 'hidden' || this.phase === 'exiting') return;
    this.phase = 'exiting';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.button.disabled = true;
    this.button.style.pointerEvents = 'none';
    this.button.setAttribute('aria-hidden', 'true');
  }

  /** Immediately hides the button (used for dev state jumps away from MENU). */
  public hideImmediate(): void {
    this.phase = 'hidden';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.hoverBlend = 0;
    this.pressBlend = 0;
    this.button.disabled = true;
    this.button.style.visibility = 'hidden';
    this.button.style.pointerEvents = 'none';
    this.button.style.opacity = '0';
    this.button.setAttribute('aria-hidden', 'true');
    this.button.style.transform = 'translate(-50%, -50%) translate(-42px, 220px) rotate(-24deg) scale(0.90, 1.10)';
  }

  public get isInteractive(): boolean {
    return this.phase === 'idle' || this.phase === 'entering';
  }

  /** Ticked every animation frame at full 60/120/240 Hz (zero CSS transition fighting!). */
  public update(dt: number, reducedMotion = false): void {
    if (this.phase === 'hidden') return;
    this.phaseTime += dt > 0 ? dt : 0;
    this.idleTime += dt > 0 ? dt : 0;

    // Smooth hover/press exponential damp
    const kHover = dt > 0 ? Math.min(1, dt * 16) : 1;
    this.hoverBlend += ((this.hovered ? 1 : 0) - this.hoverBlend) * kHover;
    this.pressBlend += ((this.pressed ? 1 : 0) - this.pressBlend) * kHover;

    let tx = 0;
    let ty = 0;
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;
    let opacity = 1;

    if (this.phase === 'entering') {
      const dur = reducedMotion ? REDUCED_FADE_DUR : ROLL_IN_DUR;
      const u = clamp01(this.phaseTime / dur);
      if (reducedMotion) {
        opacity = easeInOutSine(u);
      } else {
        const e = easeOutBack(u, 1.25);
        tx = -42 * (1 - e);
        ty = 220 * (1 - e);
        rotDeg = -24 * (1 - e);
        // Subtle squash-stretch settling as it rolls in
        sx = 0.90 + 0.10 * e;
        sy = 1.10 - 0.10 * e;
        opacity = clamp01(u / 0.28);
      }
      if (u >= 1) {
        this.phase = 'idle';
        this.phaseTime = 0;
      }
    } else if (this.phase === 'exiting') {
      const dur = reducedMotion ? REDUCED_FADE_DUR : ROLL_OUT_DUR;
      const u = clamp01(this.phaseTime / dur);
      if (reducedMotion) {
        opacity = 1 - easeInOutSine(u);
      } else {
        // Quick anticipation dip, then accelerating playful roll off bottom-right edge!
        const e = easeInBack(u, 1.65);
        tx = 68 * Math.max(-0.15, e);
        ty = 270 * e;
        rotDeg = 32 * e;
        sx = 1 + 0.04 * Math.sin(u * Math.PI);
        sy = 1 - 0.10 * Math.max(0, e);
        opacity = u > 0.62 ? 1 - clamp01((u - 0.62) / 0.38) : 1;
      }
      if (u >= 1) {
        this.hideImmediate();
        return;
      }
    } else {
      // Gentle living idle float when settled on MENU
      if (!reducedMotion) {
        ty = Math.sin(this.idleTime * 1.55) * 2.2;
        rotDeg = Math.sin(this.idleTime * 1.05) * 0.65;
      }
    }

    // Blend smooth hover squash/tilt & press sink seamlessly
    if (this.phase !== 'exiting') {
      tx += 0;
      ty += this.pressBlend * 5.0;
      rotDeg += this.hoverBlend * -1.8 * (1 - this.pressBlend * 0.7);
      sx *= 1 + this.hoverBlend * 0.07 - this.pressBlend * 0.11;
      sy *= 1 - this.hoverBlend * 0.09 - this.pressBlend * 0.03;
    }

    const bright = 1 + this.hoverBlend * 0.08 - this.pressBlend * 0.13;
    this.button.style.opacity = opacity.toFixed(3);
    this.button.style.filter =
      this.hoverBlend > 0.01 || this.pressBlend > 0.01 ? `brightness(${bright.toFixed(3)})` : 'none';
    this.button.style.transform = `translate(-50%, -50%) translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rotDeg.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }
}
