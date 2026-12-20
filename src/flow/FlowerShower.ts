import * as THREE from 'three';
import { createRng } from '../render/foliage/HandInkCanvas';
import { runChunked } from './AsyncScheduler';
import {
  ATLAS_FLOWER_COUNT,
  ATLAS_H,
  ATLAS_TOTAL_SPRITES,
  ATLAS_W,
  drawAtlasCellByIndex,
  drawFullFlowerAtlas,
  getAtlasCellUvRect,
} from './FlowerAtlasDraw';
import { clamp01, easeInOutCubic, FLOW_TIMING, smootherstep } from './FlowStateMachine';

const DESKTOP_PARTICLES = 180; // Lush screen-filling curtain (144 flowers + 36 petals/leaves)
const MOBILE_PARTICLES = 110;  // Lush mobile curtain (88 flowers + 22 petals/leaves)

interface ShowerParticleData {
  spriteIdx: number;
  xNorm: number;
  startDelay: number;
  fallDur: number;
  sizePx1080: number;
  spinStart: number;
  spinSpeed: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  flutterFreq: number;
  flutterPhase: number;
  depth: number;
  uvRect: [number, number, number, number];
}

const REVEAL_VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Crisp, zero-blur pure white liquid reveal driven by Ken Perlin smootherstep S-curve.
 * Completely decoupled from the falling flowers (no black line, no blur halo).
 */
const REVEAL_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uOutgoingTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uRevealU;
uniform float uReducedFade;

in vec2 vUv;
out vec4 fragColor;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  vec4 outCol = texture(uOutgoingTex, vUv);

  if (uReducedFade >= 0.0) {
    float a = clamp(uReducedFade, 0.0, 1.0);
    if (a <= 0.003) discard;
    fragColor = vec4(outCol.rgb, a);
    return;
  }

  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pa = vec2(p.x * aspect, p.y);

  float frontBase = mix(-0.08, 1.18, uRevealU);
  float env = 0.42 + 0.58 * sin(uRevealU * 3.14159);
  float wave =
    sin(p.x * 4.2 + uTime * 1.05) * 0.036 +
    sin(p.x * 8.6 - uTime * 0.78 + 1.3) * 0.018 +
    cos(p.x * 13.5 + uTime * 0.52) * 0.008;
  float frontY = frontBase + wave * env;
  float d = p.y - frontY;

  float lobeActive = smoothstep(0.02, 0.14, uRevealU) * (1.0 - smoothstep(0.86, 0.98, uRevealU));
  if (lobeActive > 0.001) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float lx = 0.07 + fi * 0.143 + sin(uTime * 0.52 + fi * 2.1) * 0.028;
      float ly = frontBase - (0.018 + 0.048 * (0.5 + 0.5 * sin(uTime * 0.88 + fi * 1.73))) * lobeActive;
      float lr = (0.056 + 0.024 * (0.5 + 0.5 * cos(fi * 2.4 + uTime * 0.45))) * lobeActive;
      vec2 diff = pa - vec2(lx * aspect, ly);
      diff.y *= 0.82;
      float dropD = length(diff) - lr;
      d = -smin(-d, dropD, 0.088);
    }
  }

  float aa = max(0.0009, fwidth(d) * 1.15);
  if (d < -aa) discard;

  vec3 col = outCol.rgb;
  float sheen = (1.0 - smoothstep(0.0, 0.0055, d)) * smoothstep(-aa, 0.0012, d);
  col = mix(col, vec3(0.965, 0.976, 0.960), sheen * 0.55);

  float alpha = smoothstep(-aa, aa, d);
  fragColor = vec4(col, alpha);
}
`;

const SHOWER_VERT = /* glsl */ `
in vec4 aPosScale;
in vec4 aRotFlutter;
in vec4 aUvRect;

out vec2 vUv;
out float vAlpha;

void main() {
  vec2 local = position.xy;
  local.y *= aRotFlutter.y;
  local *= aPosScale.w * 2.0;

  float c = cos(aRotFlutter.x);
  float s = sin(aRotFlutter.x);
  vec2 rotSq = vec2(local.x * c - local.y * s, local.x * s + local.y * c);

  float aspect = max(0.25, aRotFlutter.w);
  vec2 ndcOffset = vec2(rotSq.x / aspect, rotSq.y);

  gl_Position = vec4(aPosScale.xy + ndcOffset, 0.0, 1.0);
  vUv = mix(aUvRect.xy, aUvRect.zw, uv);
  vAlpha = aRotFlutter.z;
}
`;

const SHOWER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uAtlasTex;
in vec2 vUv;
out vec4 fragColor;
in float vAlpha;

void main() {
  vec4 tex = texture(uAtlasTex, vUv);
  float a = tex.a * vAlpha;
  if (a < 0.02) discard;
  fragColor = vec4(tex.rgb, a);
}
`;

const particleCache = new Map<string, ShowerParticleData[]>();

function getParticlePool(seed: number, count: number): ShowerParticleData[] {
  const key = `${seed}_${count}`;
  const cached = particleCache.get(key);
  if (cached) return cached;

  const rng = createRng(seed);
  const flowerCount = ATLAS_FLOWER_COUNT;
  const list: ShowerParticleData[] = [];

  for (let i = 0; i < count; i++) {
    const isPetalOrLeaf = i >= Math.floor(count * 0.80);
    const spriteIdx = isPetalOrLeaf
      ? flowerCount + Math.floor(rng() * (ATLAS_TOTAL_SPRITES - flowerCount))
      : i % flowerCount;

    const depthRoll = rng();
    const depth =
      depthRoll < 0.28
        ? 0.24 + rng() * 0.22
        : depthRoll < 0.72
          ? 0.50 + rng() * 0.26
          : 0.80 + rng() * 0.20;

    const sizePx1080 = isPetalOrLeaf
      ? 58 + depth * 72
      : depth < 0.46
        ? 82 + rng() * 54
        : depth < 0.76
          ? 148 + rng() * 96
          : 255 + rng() * 165;

    const bandX = (i % 15) / 15 + rng() * (1 / 15);
    const isLeadWave = i < Math.floor(count * 0.45);
    list.push({
      spriteIdx,
      xNorm: Math.max(-0.04, Math.min(1.04, bandX + (rng() - 0.5) * 0.06)),
      // First petals enter immediately at t ≈ 0.04 s (zero dead gap!)
      startDelay: isLeadWave
        ? 0.04 + rng() * 0.65
        : 0.38 + rng() * 1.35 + (1 - depth) * 0.14,
      fallDur: 3.10 + (1 - depth) * 0.65 + rng() * 0.50,
      sizePx1080,
      spinStart: rng() * Math.PI * 2,
      spinSpeed: (rng() > 0.5 ? 1 : -1) * (0.18 + rng() * 0.28),
      swayAmp: 0.016 + rng() * 0.024,
      swayFreq: 0.45 + rng() * 0.40,
      swayPhase: rng() * Math.PI * 2,
      flutterFreq: 0.85 + rng() * 0.60,
      flutterPhase: rng() * Math.PI * 2,
      depth,
      uvRect: getAtlasCellUvRect(spriteIdx),
    });
  }

  list.sort((a, b) => a.depth - b.depth);
  particleCache.set(key, list);
  return list;
}

export class FlowerShowerRenderer {
  private readonly maxInstances = DESKTOP_PARTICLES;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  private readonly revealScene = new THREE.Scene();
  private readonly revealMat: THREE.ShaderMaterial;

  private readonly showerScene = new THREE.Scene();
  private readonly showerGeo: THREE.InstancedBufferGeometry;
  private readonly showerMat: THREE.ShaderMaterial;
  private readonly posScaleBuf = new Float32Array(this.maxInstances * 4);
  private readonly rotFlutterBuf = new Float32Array(this.maxInstances * 4);
  private readonly uvRectBuf = new Float32Array(this.maxInstances * 4);
  private readonly posScaleAttr: THREE.InstancedBufferAttribute;
  private readonly rotFlutterAttr: THREE.InstancedBufferAttribute;
  private readonly uvRectAttr: THREE.InstancedBufferAttribute;

  private outgoingTex: THREE.CanvasTexture;
  private readonly placeholderOutCanvas: HTMLCanvasElement;
  private atlasTex: THREE.Texture;
  private readonly atlasCanvas: HTMLCanvasElement;
  private atlasReady = false;
  private warmupRT: THREE.WebGLRenderTarget | null = null;

  constructor() {
    this.placeholderOutCanvas = document.createElement('canvas');
    this.placeholderOutCanvas.width = 4;
    this.placeholderOutCanvas.height = 4;
    const pCtx = this.placeholderOutCanvas.getContext('2d');
    if (pCtx) {
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(0, 0, 4, 4);
    }

    this.atlasCanvas = document.createElement('canvas');
    this.atlasCanvas.width = ATLAS_W;
    this.atlasCanvas.height = ATLAS_H;

    this.outgoingTex = new THREE.CanvasTexture(this.placeholderOutCanvas);
    this.outgoingTex.colorSpace = THREE.NoColorSpace;
    this.outgoingTex.minFilter = THREE.LinearFilter;
    this.outgoingTex.magFilter = THREE.LinearFilter;
    this.outgoingTex.generateMipmaps = false;

    const emptyAtlas = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
    emptyAtlas.needsUpdate = true;
    this.atlasTex = emptyAtlas;

    this.revealMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: REVEAL_VERT,
      fragmentShader: REVEAL_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uOutgoingTex: { value: this.outgoingTex },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uTime: { value: 0 },
        uRevealU: { value: 0 },
        uReducedFade: { value: -1 },
      },
    });
    const revealQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.revealMat);
    revealQuad.frustumCulled = false;
    this.revealScene.add(revealQuad);

    const basePlane = new THREE.PlaneGeometry(1, 1);
    this.showerGeo = new THREE.InstancedBufferGeometry();
    this.showerGeo.index = basePlane.index;
    this.showerGeo.attributes.position = basePlane.attributes.position;
    this.showerGeo.attributes.uv = basePlane.attributes.uv;
    this.showerGeo.instanceCount = 0;

    this.posScaleAttr = new THREE.InstancedBufferAttribute(this.posScaleBuf, 4);
    this.posScaleAttr.setUsage(THREE.DynamicDrawUsage);
    this.rotFlutterAttr = new THREE.InstancedBufferAttribute(this.rotFlutterBuf, 4);
    this.rotFlutterAttr.setUsage(THREE.DynamicDrawUsage);
    this.uvRectAttr = new THREE.InstancedBufferAttribute(this.uvRectBuf, 4);
    this.uvRectAttr.setUsage(THREE.DynamicDrawUsage);

    this.showerGeo.setAttribute('aPosScale', this.posScaleAttr);
    this.showerGeo.setAttribute('aRotFlutter', this.rotFlutterAttr);
    this.showerGeo.setAttribute('aUvRect', this.uvRectAttr);

    this.showerMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SHOWER_VERT,
      fragmentShader: SHOWER_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uAtlasTex: { value: this.atlasTex },
      },
    });
    const showerMesh = new THREE.Mesh(this.showerGeo, this.showerMat);
    showerMesh.frustumCulled = false;
    this.showerScene.add(showerMesh);
  }

  public get isAtlasReady(): boolean {
    return this.atlasReady;
  }

  private installAtlasTexture(source: HTMLCanvasElement | ImageBitmap): void {
    let uploadCanvas: HTMLCanvasElement;
    if (source instanceof HTMLCanvasElement) {
      uploadCanvas = source;
    } else {
      const ctx = this.atlasCanvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
        ctx.drawImage(source, 0, 0, ATLAS_W, ATLAS_H);
      }
      source.close();
      uploadCanvas = this.atlasCanvas;
    }

    const tex = new THREE.CanvasTexture(uploadCanvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.flipY = true;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;

    this.atlasTex.dispose();
    this.atlasTex = tex;
    this.showerMat.uniforms.uAtlasTex.value = tex;
    this.atlasReady = true;
  }

  public prepareAtlasSync(): void {
    if (this.atlasReady) return;
    const c = document.createElement('canvas');
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawFullFlowerAtlas(ctx);
    this.installAtlasTexture(c);
  }

  public async prepareAtlasAsync(yieldFn: () => Promise<void>): Promise<void> {
    if (this.atlasReady) return;

    const tryWorker = async (): Promise<ImageBitmap | null> => {
      if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
      return new Promise((resolve) => {
        let worker: Worker | null = null;
        let settled = false;
        const timer = window.setTimeout(() => finish(null), 2500);
        const finish = (bmp: ImageBitmap | null) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          worker?.terminate();
          worker = null;
          resolve(bmp);
        };
        try {
          worker = new Worker(new URL('./AtlasDecodeWorker.ts', import.meta.url), {
            type: 'module',
          });
          worker.onmessage = (ev: MessageEvent<{ ok: boolean; bitmap?: ImageBitmap }>) => {
            finish(ev.data?.ok && ev.data.bitmap ? ev.data.bitmap : null);
          };
          worker.onerror = () => finish(null);
          worker.postMessage('bake');
        } catch {
          finish(null);
        }
      });
    };

    const bmp = await tryWorker();
    if (bmp) {
      this.installAtlasTexture(bmp);
      await yieldFn();
      return;
    }

    const c = document.createElement('canvas');
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const tasks = Array.from({ length: ATLAS_TOTAL_SPRITES }, (_, i) => () => {
      drawAtlasCellByIndex(ctx, i);
    });
    await runChunked(tasks, 3.2);
    this.installAtlasTexture(c);
  }

  public setOutgoingCanvas(src: HTMLCanvasElement): void {
    const tex = new THREE.CanvasTexture(src);
    tex.colorSpace = THREE.NoColorSpace;
    tex.flipY = true;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;

    this.outgoingTex.dispose();
    this.outgoingTex = tex;
    this.revealMat.uniforms.uOutgoingTex.value = tex;
  }

  public async warmUp(
    renderer: THREE.WebGLRenderer,
    yieldFn?: () => Promise<void>,
  ): Promise<void> {
    if (!this.atlasReady) {
      if (yieldFn) await this.prepareAtlasAsync(yieldFn);
      else this.prepareAtlasSync();
    }

    const rAny = renderer as unknown as {
      compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void>;
    };
    const hasParallel = Boolean(renderer.getContext().getExtension('KHR_parallel_shader_compile'));

    if (typeof rAny.compileAsync === 'function' && hasParallel && yieldFn) {
      await Promise.all([
        rAny.compileAsync(this.revealScene, this.cam),
        rAny.compileAsync(this.showerScene, this.cam),
      ]);
      await yieldFn();
    } else {
      renderer.compile(this.revealScene, this.cam);
      if (yieldFn) await yieldFn();
      renderer.compile(this.showerScene, this.cam);
      if (yieldFn) await yieldFn();
    }

    this.renderWarmupFrame(renderer);
    if (yieldFn) await yieldFn();
  }

  public renderWarmupFrame(renderer: THREE.WebGLRenderer): void {
    if (!this.warmupRT) {
      this.warmupRT = new THREE.WebGLRenderTarget(64, 64, {
        depthBuffer: false,
        stencilBuffer: false,
      });
    }
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(this.warmupRT);
    this.render(renderer, 64, 64, 1.5, 2026, false, false);
    renderer.setRenderTarget(prevTarget);
  }

  /**
   * Draws crisp white smootherstep liquid reveal + lush instanced flowers.
   * Returns current revealU (0..1) so FlowApp triggers the enter scroll ~0.8 s after reveal >= 0.90!
   */
  public render(
    renderer: THREE.WebGLRenderer,
    w: number,
    h: number,
    tSec: number,
    seed: number,
    isMobile: boolean,
    reducedMotion: boolean,
    countOverride?: number,
  ): number {
    const t = tSec > 0 ? tSec : 0;
    const aspect = w / Math.max(1, h);

    if (reducedMotion) {
      const a = 1 - clamp01(t / FLOW_TIMING.reducedCrossFadeSec);
      this.revealMat.uniforms.uReducedFade.value = a;
      this.revealMat.uniforms.uResolution.value.set(w, h);
      if (a > 0.003) renderer.render(this.revealScene, this.cam);
      return 1 - a;
    }

    const rawU = clamp01(
      (t - FLOW_TIMING.showerRevealStartSec) /
        Math.max(0.01, FLOW_TIMING.showerRevealEndSec - FLOW_TIMING.showerRevealStartSec),
    );
    // Symmetric Ken Perlin smootherstep S-curve
    const revealU = smootherstep(rawU);

    const count = Math.min(this.maxInstances, countOverride ?? (isMobile ? MOBILE_PARTICLES : DESKTOP_PARTICLES));
    const particles = getParticlePool(seed, count);
    let visibleCount = 0;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const localT = t - p.startDelay;
      if (localT <= 0 || localT >= p.fallDur) continue;

      const u = localT / p.fallDur;
      const sm = u * u * (3 - 2 * u);
      const yEased = 0.55 * easeInOutCubic(u) + 0.45 * sm;

      const sizeNormH = p.sizePx1080 / 1080;
      const yStart = -sizeNormH * 0.72;
      const yEnd = 1.0 + sizeNormH * 0.85;
      const yTopDown = yStart + (yEnd - yStart) * yEased;

      const sway =
        (Math.sin(localT * p.swayFreq + p.swayPhase) +
          Math.sin(localT * p.swayFreq * 1.82 + p.swayPhase * 0.7) * 0.35) *
        p.swayAmp;
      const xNorm = p.xNorm + sway;

      const ndcX = xNorm * 2 - 1;
      const ndcY = 1 - yTopDown * 2;
      const halfNdcH = sizeNormH;

      const rot = p.spinStart + localT * p.spinSpeed;
      const flutterY = 0.74 + Math.cos(localT * p.flutterFreq + p.flutterPhase) * 0.26;
      const alpha = u > 0.88 ? 1 - (u - 0.88) / 0.12 : u < 0.04 ? u / 0.04 : 1;

      const o = visibleCount * 4;
      this.posScaleBuf[o] = ndcX;
      this.posScaleBuf[o + 1] = ndcY;
      this.posScaleBuf[o + 2] = halfNdcH * aspect;
      this.posScaleBuf[o + 3] = halfNdcH;

      this.rotFlutterBuf[o] = rot;
      this.rotFlutterBuf[o + 1] = flutterY;
      this.rotFlutterBuf[o + 2] = alpha;
      this.rotFlutterBuf[o + 3] = aspect;

      const uv = p.uvRect;
      this.uvRectBuf[o] = uv[0];
      this.uvRectBuf[o + 1] = uv[1];
      this.uvRectBuf[o + 2] = uv[2];
      this.uvRectBuf[o + 3] = uv[3];

      visibleCount++;
    }

    this.revealMat.uniforms.uReducedFade.value = -1;
    this.revealMat.uniforms.uResolution.value.set(w, h);
    this.revealMat.uniforms.uTime.value = t;
    this.revealMat.uniforms.uRevealU.value = revealU;
    if (revealU < 0.998) {
      renderer.render(this.revealScene, this.cam);
    }

    if (visibleCount > 0) {
      this.showerMat.uniforms.uAtlasTex.value = this.atlasTex;
      this.showerGeo.instanceCount = visibleCount;
      this.posScaleAttr.needsUpdate = true;
      this.rotFlutterAttr.needsUpdate = true;
      this.uvRectAttr.needsUpdate = true;
      renderer.render(this.showerScene, this.cam);
    }
    return revealU;
  }

  public dispose(): void {
    this.warmupRT?.dispose();
    this.outgoingTex.dispose();
    this.atlasTex.dispose();
    this.revealMat.dispose();
    this.showerGeo.dispose();
    this.showerMat.dispose();
  }
}
