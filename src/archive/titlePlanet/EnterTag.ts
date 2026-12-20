import { TITLE_COLORS } from './titleTokens';

/**
 * Pure Canvas2D renderer matching the interactive `<button>` ENTER tag identically,
 * used by `/golden` ("Title Planet (settled)") and the 30 fps `/compare` SEQUENCE recorder.
 */
export function drawEnterTagToCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale = 1,
  alpha = 1,
): void {
  if (scale <= 0.01 || alpha <= 0.01) return;

  // Measured from ref_loading.mp4 (frame 320): 11.0% W × 6.8% H, centered at X=50%, Y=85.8%
  const baseW = Math.max(108, Math.min(200, w * 0.11));
  const baseH = Math.max(40, Math.min(82, h * 0.068));
  const cx = w * 0.5;
  const cy = h * 0.858;
  const border = Math.max(2, h * 0.0028);

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const hw = baseW * 0.5;
  const hh = baseH * 0.5;
  const bevelH = baseH * 0.25;

  // Slightly hand-cut trapezoid contour matching ref_loading.mp4
  ctx.beginPath();
  ctx.moveTo(-hw + 2, -hh);
  ctx.lineTo(hw - 1, -hh + 1.5);
  ctx.lineTo(hw + 1, hh);
  ctx.lineTo(-hw - 1, hh - 1);
  ctx.closePath();
  ctx.fillStyle = TITLE_COLORS.enterBody;
  ctx.fill();

  // Top darker golden bevel band
  ctx.save();
  ctx.clip();
  ctx.fillStyle = TITLE_COLORS.enterBevel;
  ctx.fillRect(-hw - 4, -hh - 2, baseW + 8, bevelH + 2);
  ctx.restore();

  // Crisp ink border
  ctx.strokeStyle = TITLE_COLORS.enterInk;
  ctx.lineWidth = border;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle horizontal ink seam between bevel and face
  ctx.beginPath();
  ctx.moveTo(-hw + 1, -hh + bevelH);
  ctx.lineTo(hw, -hh + bevelH + 1);
  ctx.strokeStyle = 'rgba(40, 49, 54, 0.55)';
  ctx.lineWidth = Math.max(1, border * 0.55);
  ctx.stroke();

  // Chunky pixel-ish lowercase "enter" text in #f4f1e0 with hard dark offset shadow
  const fontSize = Math.round(baseH * 0.50);
  ctx.font = `900 ${fontSize}px ui-monospace, "Cascadia Mono", "Consolas", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textY = bevelH * 0.42;

  ctx.fillStyle = 'rgba(40, 49, 54, 0.85)';
  ctx.fillText('enter', 2, textY + 2);
  ctx.fillStyle = TITLE_COLORS.enterText;
  ctx.fillText('enter', 0, textY);

  ctx.restore();
}

export class EnterTagController {
  public readonly button: HTMLButtonElement;
  private onActivate: () => void;
  private enabled = false;
  private hovered = false;
  private pressed = false;
  private currentScale = 0;

  constructor(button: HTMLButtonElement, onActivate: () => void) {
    this.button = button;
    this.onActivate = onActivate;

    this.button.addEventListener('pointerenter', () => {
      this.hovered = true;
      this.applyVisualTransform();
    });
    this.button.addEventListener('pointerleave', () => {
      this.hovered = false;
      this.pressed = false;
      this.applyVisualTransform();
    });
    this.button.addEventListener('pointerdown', () => {
      if (!this.enabled) return;
      this.pressed = true;
      this.applyVisualTransform();
    });
    this.button.addEventListener('pointerup', () => {
      this.pressed = false;
      this.applyVisualTransform();
    });
    this.button.addEventListener('click', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      this.onActivate();
    });

    this.setScale(0);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.button.disabled = !enabled;
    this.button.tabIndex = enabled ? 0 : -1;
    this.button.setAttribute('aria-hidden', enabled ? 'false' : 'true');
  }

  public setScale(scale: number, breathPulse = 1): void {
    this.currentScale = Math.max(0, scale) * breathPulse;
    const vis = this.currentScale > 0.01;
    this.button.style.visibility = vis ? 'visible' : 'hidden';
    this.button.style.pointerEvents = this.enabled && vis ? 'auto' : 'none';
    this.applyVisualTransform();
  }

  public triggerSinkOut(): void {
    this.setEnabled(false);
    this.button.style.transition = 'transform 0.24s ease-in, opacity 0.22s ease-in';
    this.button.style.transform = 'translate(-50%, -50%) translateY(28px) scale(0.92, 0.72)';
    this.button.style.opacity = '0';
  }

  public resetVisual(): void {
    this.hovered = false;
    this.pressed = false;
    this.button.style.transition = 'filter 0.12s ease';
    this.button.style.opacity = '1';
    this.setScale(0);
  }

  private applyVisualTransform(): void {
    const s = this.currentScale;
    if (s <= 0.01) {
      this.button.style.transform = 'translate(-50%, -50%) scale(0)';
      return;
    }
    let sx = s;
    let sy = s;
    let ty = 0;
    let bright = 1;
    if (this.pressed) {
      sx = s * 0.96;
      sy = s * 0.88;
      ty = 5;
      bright = 0.96;
    } else if (this.hovered && this.enabled) {
      sx = s * 1.07;
      sy = s * 0.92;
      bright = 1.08;
    }
    this.button.style.filter = bright === 1 ? 'none' : `brightness(${bright})`;
    this.button.style.transform = `translate(-50%, -50%) translateY(${ty}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }
}
