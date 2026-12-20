import { clamp01, easeInOutSine, FLOW_TIMING, smootherstep } from './FlowStateMachine';

const ENTER_COLORS = {
  body: '#ecd45b',
  bevel: '#b9883c',
  text: '#f4f1e0',
  ink: '#283136',
  curlDark: '#9e7531',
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
  ctx.globalAlpha = clamp01(alpha);
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const hw = baseW * 0.5;
  const hh = baseH * 0.5;
  const bevelH = baseH * 0.26;

  ctx.fillStyle = 'rgba(40, 49, 54, 0.88)';
  ctx.beginPath();
  ctx.moveTo(-hw + 6, -hh + 5);
  ctx.lineTo(hw + 3, -hh + 6.5);
  ctx.lineTo(hw + 5, hh + 5);
  ctx.lineTo(-hw + 3, hh + 4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh);
  ctx.lineTo(hw - 1, -hh + 1.5);
  ctx.lineTo(hw + 1, hh);
  ctx.lineTo(-hw - 1, hh - 1);
  ctx.closePath();
  ctx.fillStyle = ENTER_COLORS.body;
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = ENTER_COLORS.bevel;
  ctx.fillRect(-hw - 4, -hh - 2, baseW + 8, bevelH + 2);
  ctx.restore();

  ctx.strokeStyle = ENTER_COLORS.ink;
  ctx.lineWidth = border;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-hw + 1, -hh + bevelH);
  ctx.lineTo(hw, -hh + bevelH + 1);
  ctx.strokeStyle = 'rgba(40, 49, 54, 0.55)';
  ctx.lineWidth = Math.max(1.2, border * 0.52);
  ctx.stroke();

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

type EnterTagPhase = 'hidden' | 'scrollIn' | 'idle' | 'exiting';

const APPEAR_DUR = FLOW_TIMING.enterScrollDurSec; // 1.15 s silky scale from small -> big
const INPUT_ENABLE_SEC = FLOW_TIMING.enterInputEnableSec; // 0.50 s
const EXIT_FADE_DUR = 0.42;
const REDUCED_FADE_DUR = 0.35;

/**
 * Smooth small-to-big scale entrance & exit controller for the Menu "enter" tag.
 */
export class MenuEnterTagController {
  public readonly button: HTMLButtonElement;
  private readonly scrollCanvas: HTMLCanvasElement | null;
  private hovered = false;
  private pressed = false;
  private phase: EnterTagPhase = 'hidden';
  private phaseTime = 0;
  private idleTime = 0;
  private hoverBlend = 0;
  private pressBlend = 0;
  private inputEnabled = false;

  constructor(
    button: HTMLButtonElement,
    onActivate: () => void,
    scrollCanvas?: HTMLCanvasElement | null,
  ) {
    this.button = button;
    this.scrollCanvas = scrollCanvas ?? null;
    if (this.scrollCanvas) this.scrollCanvas.style.display = 'none';

    this.button.addEventListener('pointerenter', () => {
      this.hovered = true;
    });
    this.button.addEventListener('pointerleave', () => {
      this.hovered = false;
      this.pressed = false;
    });
    this.button.addEventListener('pointerdown', () => {
      if (!this.inputEnabled) return;
      this.pressed = true;
    });
    this.button.addEventListener('pointerup', () => {
      this.pressed = false;
    });
    this.button.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.inputEnabled) return;
      onActivate();
    });

    this.hideImmediate();
  }

  public get isActive(): boolean {
    return this.phase !== 'hidden';
  }

  public get isInteractive(): boolean {
    return this.inputEnabled;
  }

  public rollIn(): void {
    if (this.phase === 'scrollIn' || this.phase === 'idle') return;
    this.phase = 'scrollIn';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.inputEnabled = false;
    this.button.disabled = true;
    this.button.style.pointerEvents = 'none';
    this.button.style.visibility = 'visible';
    this.button.style.opacity = '0';
    this.button.style.transform = 'translate(-50%, -50%) scale(0.18, 0.18)';
    this.button.setAttribute('aria-hidden', 'true');
    if (this.scrollCanvas) this.scrollCanvas.style.display = 'none';
  }

  public rollOut(): void {
    if (this.phase === 'hidden' || this.phase === 'exiting') return;
    this.phase = 'exiting';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.inputEnabled = false;
    this.button.disabled = true;
    this.button.style.pointerEvents = 'none';
    this.button.style.visibility = 'visible';
    this.button.setAttribute('aria-hidden', 'true');
    if (this.scrollCanvas) this.scrollCanvas.style.display = 'none';
  }

  public hideImmediate(): void {
    this.phase = 'hidden';
    this.phaseTime = 0;
    this.hovered = false;
    this.pressed = false;
    this.inputEnabled = false;
    this.hoverBlend = 0;
    this.pressBlend = 0;
    this.button.disabled = true;
    this.button.style.visibility = 'hidden';
    this.button.style.pointerEvents = 'none';
    this.button.style.opacity = '0';
    this.button.style.transform = 'translate(-50%, -50%) scale(0.18, 0.18)';
    this.button.setAttribute('aria-hidden', 'true');
    if (this.scrollCanvas) this.scrollCanvas.style.display = 'none';
  }

  public resize(_cssW: number, _cssH: number, _dpr: number): void {
    // HTML #enterTag scales via CSS transform cleanly without a scroll overlay canvas.
  }

  private enableInput(): void {
    if (this.inputEnabled) return;
    this.inputEnabled = true;
    this.button.disabled = false;
    this.button.style.pointerEvents = 'auto';
    this.button.setAttribute('aria-hidden', 'false');
  }

  public update(dt: number, reducedMotion = false, _cssW = window.innerWidth, _cssH = window.innerHeight, _dpr = 1): void {
    if (this.phase === 'hidden') return;
    this.phaseTime += dt > 0 ? dt : 0;
    this.idleTime += dt > 0 ? dt : 0;

    const kHover = dt > 0 ? Math.min(1, dt * 16) : 1;
    this.hoverBlend += ((this.hovered ? 1 : 0) - this.hoverBlend) * kHover;
    this.pressBlend += ((this.pressed ? 1 : 0) - this.pressBlend) * kHover;

    let ty = 0;
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;
    let opacity = 1;

    if (this.phase === 'scrollIn') {
      if (reducedMotion) {
        const u = clamp01(this.phaseTime / REDUCED_FADE_DUR);
        opacity = easeInOutSine(u);
        if (u >= 0.4) this.enableInput();
        if (u >= 1) {
          this.phase = 'idle';
          this.phaseTime = 0;
        }
      } else {
        const u = clamp01(this.phaseTime / APPEAR_DUR);
        // Zero-snap pillow-smooth S-curve growth from small (0.18) to full size (1.00)
        const ss = smootherstep(u);
        const sCurve = 1 - Math.pow(1 - ss, 1.35);
        const s = 0.18 + 0.82 * sCurve;
        opacity = smootherstep(clamp01(u / 0.40));
        sx = s;
        sy = s;
        const idleBlend = smootherstep(clamp01((u - 0.65) / 0.35));
        ty = Math.sin(this.idleTime * 1.55) * 2.2 * idleBlend;
        rotDeg = Math.sin(this.idleTime * 1.05) * 0.65 * idleBlend;
        if (this.phaseTime >= INPUT_ENABLE_SEC) this.enableInput();
        if (u >= 1) {
          this.phase = 'idle';
          this.phaseTime = 0;
          this.enableInput();
        }
      }
    } else if (this.phase === 'exiting') {
      const dur = reducedMotion ? REDUCED_FADE_DUR : EXIT_FADE_DUR;
      const u = clamp01(this.phaseTime / dur);
      const e = easeInOutSine(u);
      opacity = 1 - e;
      if (!reducedMotion) {
        const s = 1 - 0.18 * e;
        sx = s;
        sy = s;
      }
      if (u >= 1) {
        this.hideImmediate();
        return;
      }
    } else if (!reducedMotion) {
      ty = Math.sin(this.idleTime * 1.55) * 2.2;
      rotDeg = Math.sin(this.idleTime * 1.05) * 0.65;
    }

    if (this.phase !== 'exiting') {
      ty += this.pressBlend * 5.0;
      rotDeg += this.hoverBlend * -2.2 * (1 - this.pressBlend * 0.7);
      // Playful hover squash/flip-tilt + brighten
      sx *= 1 + this.hoverBlend * 0.08 - this.pressBlend * 0.11;
      sy *= 1 - this.hoverBlend * 0.10 - this.pressBlend * 0.03;
    }

    const bright = 1 + this.hoverBlend * 0.09 - this.pressBlend * 0.13;
    this.button.style.visibility = 'visible';
    this.button.style.opacity = opacity.toFixed(3);
    this.button.style.filter =
      this.hoverBlend > 0.01 || this.pressBlend > 0.01 ? `brightness(${bright.toFixed(3)})` : 'none';
    this.button.style.transform = `translate(-50%, -50%) translateY(${ty.toFixed(2)}px) rotate(${rotDeg.toFixed(2)}deg) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }
}
