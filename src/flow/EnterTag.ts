import { clamp01, easeInBack, easeInOutSine, easeOutBack, easeOutCubic, FLOW_TIMING } from './FlowStateMachine';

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

interface GrassBit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  life: number;
  maxLife: number;
  col: string;
}

const ROLL_PHASE_END = 0.95; // 0.00 -> 0.95 s cylinder rolls 1.5 turns w/ ease-out + bounce
const TOTAL_SCROLL_DUR = FLOW_TIMING.enterScrollDurSec; // 1.80 s
const INPUT_ENABLE_SEC = FLOW_TIMING.enterInputEnableSec; // 1.00 s
const ROLL_OUT_DUR = 0.52;
const REDUCED_FADE_DUR = 0.35;

/**
 * Mustard paper scroll roll-in & horizontal unroll controller for the Menu "enter" button.
 */
export class MenuEnterTagController {
  public readonly button: HTMLButtonElement;
  private readonly scrollCanvas: HTMLCanvasElement | null;
  private readonly sCtx: CanvasRenderingContext2D | null;
  private hovered = false;
  private pressed = false;
  private phase: EnterTagPhase = 'hidden';
  private phaseTime = 0;
  private idleTime = 0;
  private hoverBlend = 0;
  private pressBlend = 0;
  private inputEnabled = false;
  private grassSpawnAccum = 0;
  private readonly grassBits: GrassBit[] = [];

  constructor(
    button: HTMLButtonElement,
    onActivate: () => void,
    scrollCanvas?: HTMLCanvasElement | null,
  ) {
    this.button = button;
    this.scrollCanvas = scrollCanvas ?? null;
    this.sCtx = this.scrollCanvas ? this.scrollCanvas.getContext('2d') : null;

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
    this.grassBits.length = 0;
    this.grassSpawnAccum = 0;
    this.button.disabled = true;
    this.button.style.pointerEvents = 'none';
    this.button.style.visibility = 'hidden';
    this.button.style.opacity = '0';
    this.button.setAttribute('aria-hidden', 'true');
    if (this.scrollCanvas) this.scrollCanvas.style.display = 'block';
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
    this.grassBits.length = 0;
    this.button.disabled = true;
    this.button.style.visibility = 'hidden';
    this.button.style.pointerEvents = 'none';
    this.button.style.opacity = '0';
    this.button.setAttribute('aria-hidden', 'true');
    if (this.scrollCanvas) {
      this.scrollCanvas.style.display = 'none';
      this.sCtx?.clearRect(0, 0, this.scrollCanvas.width, this.scrollCanvas.height);
    }
  }

  public resize(cssW: number, cssH: number, dpr: number): void {
    if (!this.scrollCanvas) return;
    this.scrollCanvas.width = Math.max(1, Math.round(cssW * dpr));
    this.scrollCanvas.height = Math.max(1, Math.round(cssH * dpr));
    this.scrollCanvas.style.width = `${cssW}px`;
    this.scrollCanvas.style.height = `${cssH}px`;
  }

  private enableInput(): void {
    if (this.inputEnabled) return;
    this.inputEnabled = true;
    this.button.disabled = false;
    this.button.style.pointerEvents = 'auto';
    this.button.setAttribute('aria-hidden', 'false');
  }

  private drawScrollFrame(cssW: number, cssH: number, dpr: number, dt: number): void {
    if (!this.scrollCanvas || !this.sCtx) return;
    const ctx = this.sCtx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const targetW = Math.max(118, Math.min(204, cssW * 0.118));
    const targetH = Math.max(44, Math.min(82, cssH * 0.072));
    const endX = cssW * 0.5;
    const groundY = cssH * 0.84;
    const t = this.phaseTime;
    const ink = ENTER_COLORS.ink;

    // 1) Roll-in cylinder phase (0.00 -> 0.95 s): 1.5 turns (540°), ease-out, landing bounce, grass bits
    if (t < ROLL_PHASE_END) {
      const u = clamp01(t / ROLL_PHASE_END);
      const e = easeOutCubic(u);
      const startX = -targetW * 0.65;
      const cx = startX + (endX - startX) * e;
      const bounce = u > 0.68 ? Math.abs(Math.sin(((u - 0.68) / 0.32) * Math.PI * 1.5)) * (1 - u) * 34 : 0;
      const radius = targetH * 0.44;
      const cy = groundY - bounce;
      const angle = e * Math.PI * 3.0; // 1.5 full turns!
      const cylLen = targetH * 0.94;

      // Spawn tiny cut-paper green grass bits kicking up behind the rolling scroll
      this.grassSpawnAccum += dt;
      if (this.grassSpawnAccum > 0.04 && u < 0.88 && this.grassBits.length < 18) {
        this.grassSpawnAccum = 0;
        this.grassBits.push({
          x: cx - 10,
          y: groundY + radius * 0.72,
          vx: -48 - (this.grassBits.length % 5) * 22,
          vy: -55 - (this.grassBits.length % 3) * 28,
          rot: angle,
          vr: -6 + (this.grassBits.length % 4) * 2,
          life: 0,
          maxLife: 0.42 + (this.grassBits.length % 3) * 0.08,
          col: this.grassBits.length % 2 === 0 ? '#53a567' : '#377544',
        });
      }

      // Perspective elliptical ground shadow
      ctx.fillStyle = 'rgba(40,49,54,0.34)';
      ctx.beginPath();
      ctx.ellipse(cx + 4, groundY + radius * 0.85, radius * 1.25 * (1 - bounce * 0.008), radius * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cylinder body (mustard roll)
      const bodyW = radius * 1.55;
      ctx.fillStyle = ENTER_COLORS.body;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cx - bodyW * 0.5, cy - cylLen * 0.5, bodyW, cylLen, radius * 0.55);
      ctx.fill();
      // Darker bevel shadow stripe sweeping around cylinder as it turns
      const stripeY = cy + Math.sin(angle) * (cylLen * 0.32);
      ctx.save();
      ctx.clip();
      ctx.fillStyle = ENTER_COLORS.bevel;
      ctx.fillRect(cx - bodyW, stripeY - cylLen * 0.14, bodyW * 2, cylLen * 0.28);
      ctx.restore();
      ctx.stroke();

      // Rotating spiral paper end-cap in perspective
      ctx.save();
      ctx.translate(cx + bodyW * 0.36, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#f4f1e0';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 0.38, cylLen * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 3.8; a += 0.35) {
        const rr = (a / (Math.PI * 4.2)) * radius * 0.30;
        const sx = Math.cos(a) * rr;
        const sy = Math.sin(a) * rr * 1.65;
        if (a === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    } else {
      // 2) Horizontal unroll phase (0.95 -> 1.80 s) into flat mustard "enter" tag!
      const u = clamp01((t - ROLL_PHASE_END) / Math.max(0.01, TOTAL_SCROLL_DUR - ROLL_PHASE_END));
      const openE = easeOutBack(u, 1.18);
      const curW = Math.max(24, targetW * Math.min(1.06, openE));
      const hw = curW * 0.5;
      const hh = targetH * 0.5;
      const bevelH = targetH * 0.26;
      const curlR = Math.max(0, (1 - clamp01(u / 0.92)) * 18);

      // Offset shadow
      ctx.fillStyle = 'rgba(40,49,54,0.85)';
      ctx.fillRect(endX - hw + 5, groundY - hh + 5, curW, targetH);

      // Unrolled flat tag interior
      ctx.save();
      ctx.beginPath();
      ctx.rect(endX - hw, groundY - hh, curW, targetH);
      ctx.clip();
      ctx.fillStyle = ENTER_COLORS.body;
      ctx.fillRect(endX - hw, groundY - hh, curW, targetH);
      ctx.fillStyle = ENTER_COLORS.bevel;
      ctx.fillRect(endX - hw, groundY - hh, curW, bevelH);
      ctx.fillStyle = 'rgba(40,49,54,0.55)';
      ctx.fillRect(endX - hw, groundY - hh + bevelH, curW, 2);

      const fontSize = Math.round(targetH * 0.5);
      ctx.font = `900 ${fontSize}px ui-monospace, "Cascadia Mono", "Consolas", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(40,49,54,0.85)';
      ctx.fillText('enter', endX + 2, groundY + bevelH * 0.42 + 2);
      ctx.fillStyle = ENTER_COLORS.text;
      ctx.fillText('enter', endX, groundY + bevelH * 0.42);
      ctx.restore();

      // Outer ink border
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.strokeRect(endX - hw, groundY - hh, curW, targetH);

      // Twin shrinking left/right curled paper cylinders
      if (curlR > 1.2) {
        for (const side of [-1, 1]) {
          const rx = endX + side * hw;
          ctx.fillStyle = ENTER_COLORS.curlDark;
          ctx.beginPath();
          ctx.roundRect(rx - curlR * 0.65, groundY - hh - 2, curlR * 1.3, targetH + 4, curlR * 0.55);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // Update & draw flying cut-paper grass bits
    for (let i = this.grassBits.length - 1; i >= 0; i--) {
      const g = this.grassBits[i];
      g.life += dt;
      if (g.life >= g.maxLife) {
        this.grassBits.splice(i, 1);
        continue;
      }
      g.vy += 240 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.rot += g.vr * dt;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.rot);
      ctx.fillStyle = g.col;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(3, 5);
      ctx.lineTo(-3, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  public update(dt: number, reducedMotion = false, cssW = window.innerWidth, cssH = window.innerHeight, dpr = 1): void {
    if (this.phase === 'hidden') return;
    this.phaseTime += dt > 0 ? dt : 0;
    this.idleTime += dt > 0 ? dt : 0;

    const kHover = dt > 0 ? Math.min(1, dt * 16) : 1;
    this.hoverBlend += ((this.hovered ? 1 : 0) - this.hoverBlend) * kHover;
    this.pressBlend += ((this.pressed ? 1 : 0) - this.pressBlend) * kHover;

    if (this.phase === 'scrollIn') {
      if (reducedMotion) {
        const u = clamp01(this.phaseTime / REDUCED_FADE_DUR);
        this.button.style.visibility = 'visible';
        this.button.style.opacity = easeInOutSine(u).toFixed(3);
        this.button.style.transform = 'translate(-50%, -50%)';
        if (this.scrollCanvas) this.scrollCanvas.style.display = 'none';
        if (u >= 0.4) this.enableInput();
        if (u >= 1) {
          this.phase = 'idle';
          this.phaseTime = 0;
        }
        return;
      }

      if (this.phaseTime >= INPUT_ENABLE_SEC) this.enableInput();
      this.drawScrollFrame(cssW, cssH, dpr, dt);

      if (this.phaseTime >= TOTAL_SCROLL_DUR) {
        this.phase = 'idle';
        this.phaseTime = 0;
        this.button.style.visibility = 'visible';
        this.button.style.opacity = '1';
        this.enableInput();
        if (this.scrollCanvas) {
          this.scrollCanvas.style.display = 'none';
          this.sCtx?.clearRect(0, 0, this.scrollCanvas.width, this.scrollCanvas.height);
        }
      }
      return;
    }

    let ty = 0;
    let tx = 0;
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;
    let opacity = 1;

    if (this.phase === 'exiting') {
      const dur = reducedMotion ? REDUCED_FADE_DUR : ROLL_OUT_DUR;
      const u = clamp01(this.phaseTime / dur);
      if (reducedMotion) {
        opacity = 1 - easeInOutSine(u);
      } else {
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
    this.button.style.opacity = opacity.toFixed(3);
    this.button.style.filter =
      this.hoverBlend > 0.01 || this.pressBlend > 0.01 ? `brightness(${bright.toFixed(3)})` : 'none';
    this.button.style.transform = `translate(-50%, -50%) translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rotDeg.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }
}
