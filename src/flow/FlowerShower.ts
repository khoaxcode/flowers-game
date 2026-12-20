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
import { clamp01, easeInOutCubic, FLOW_TIMING } from './FlowStateMachine';

const DESKTOP_PARTICLES = 180; // Lush screen-filling curtain (144 flowers + 36 petals/leaves)
const MOBILE_PARTICLES = 110;  // Lush mobile curtain (88 flowers + 22 petals/leaves)

interface ShowerParticleData {
  spriteIdx: number;
  xNorm: number;
  startDelay: number;
  fallDur: number;
  sizePx1080: number; // height in px at 1080p ref screen
  spinStart: number;
  spinSpeed: number;
  swayAmp: number;    // normalized fraction of screen width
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
 * Crisp, zero-blur pure white liquid reveal — completely decoupled from the falling flowers!
 * Uses 7 independent procedural viscous billowing lobes blended with polynomial smooth-union
 * (smin) and razor-clean ~1 px sub-pixel anti-aliasing (no fuzzy blur band, no black outline).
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

  // Reduced-motion mode: soft alpha cross-fade
  if (uReducedFade >= 0.0) {
    float a = clamp(uReducedFade, 0.0, 1.0);
    if (a <= 0.003) discard;
    fragColor = vec4(outCol.rgb, a);
    return;
  }

  float aspect = uResolution.x / max(1.0, uResolution.y);
  // Top-down normalized coords (y = 0 top, y = 1 bottom)
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 pa = vec2(p.x * aspect, p.y);

  // Clean traveling liquid sheet wave (100% independent of falling flowers!)
  float frontBase = mix(-0.08, 1.18, uRevealU);
  float env = 0.42 + 0.58 * sin(uRevealU * 3.14159);
  float wave =
    sin(p.x * 4.2 + uTime * 1.05) * 0.036 +
    sin(p.x * 8.6 - uTime * 0.78 + 1.3) * 0.018 +
    cos(p.x * 13.5 + uTime * 0.52) * 0.008;
  float frontY = frontBase + wave * env;

  // Positive = white liquid sheet (below edge), negative = live 3D scene (above edge)
  float d = p.y - frontY;

  // 7 independent procedural billowing liquid lobes (cream-like pour, zero flower coupling!)
  float lobeActive = smoothstep(0.02, 0.14, uRevealU) * (1.0 - smoothstep(0.86, 0.98, uRevealU));
  if (lobeActive > 0.001) {
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float lx = 0.07 + fi * 0.143 + sin(uTime * 0.52 + fi * 2.1) * 0.028;
      float ly = frontBase - (0.018 + 0.048 * (0.5 + 0.5 * sin(uTime * 0.88 + fi * 1.73))) * lobeActive;
      float lr = (0.056 + 0.024 * (0.5 + 0.5 * cos(fi * 2.4 + uTime * 0.45))) * lobeActive;
      vec2 diff = pa - vec2(lx * aspect, ly);
      diff.y *= 0.82; // slightly elongated liquid pour profile
      float dropD = length(diff) - lr;
      // Union white sheet (d > 0) with white liquid lobe (dropD < 0)
      d = -smin(-d, dropD, 0.088);
    }
  }

  // Razor-crisp ~1 px anti-aliased edge — ZERO fuzzy blur band, ZERO black line!
  float aa = max(0.0009, fwidth(d) * 1.15);
  if (d < -aa) discard;

  // Pure crisp white liquid with an ultra-subtle 0.004 meniscus sheen right inside the edge
  vec3 col = outCol.rgb;
  float sheen = (1.0 - smoothstep(0.0, 0.0055, d)) * smoothstep(-aa, 0.0012, d);
  col = mix(col, vec3(0.965, 0.976, 0.960), sheen * 0.55);

  float alpha = smoothstep(-aa, aa, d);
  fragColor = vec4(col, alpha);
}
`;

const SHOWER_VERT = /* glsl */ `
in vec4 aPosScale;   // xy = NDC center, zw = NDC half-size (w, h)
in vec4 aRotFlutter; // x = rotRad, y = flutterScaleY, z = alpha, w = unused
in vec4 aUvRect;     // u0, v0, u1, v1

out vec2 vUv;
out float vAlpha;

void main() {
  // Rotate in isotropic height-normalized square space so flowers stay 100% round at any angle!
  vec2 local = position.xy; // -0.5..0.5
  local.y *= aRotFlutter.y;
  local *= aPosScale.w * 2.0; // aPosScale.w = halfNdcH (isotropic!)

  float c = cos(aRotFlutter.x);
  float s = sin(aRotFlutter.x);
  vec2 rotSq = vec2(local.x * c - local.y * s, local.x * s + local.y * c);

  // Convert back to NDC (aRotFlutter.w holds screen aspect = width / height)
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
  const flowerCount = ATLAS_FLOWER_COUNT; // 14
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

    // Big lush flowers that genuinely fill the whole screen across 3 size tiers
    const sizePx1080 = isPetalOrLeaf
      ? 58 + depth * 72
      : depth < 0.46
        ? 82 + rng() * 54
        : depth < 0.76
          ? 148 + rng() * 96
          : 255 + rng() * 165;

    // 15 even jittered columns so there are zero bare empty gaps horizontally
    const bandX = (i % 15) / 15 + rng() * (1 / 15);
    const isLeadWave = i < Math.floor(count * 0.42);
    list.push({
      spriteIdx,
      xNorm: Math.max(-0.04, Math.min(1.04, bandX + (rng() - 0.5) * 0.06)),
      // Dense rolling curtain spanning the entire screen height cleanly over ~6.8 s!
      startDelay: isLeadWave
        ? rng() * 0.85
        : 0.45 + rng() * 1.85 + (1 - depth) * 0.16,
      fallDur: 4.15 + (1 - depth) * 0.90 + rng() * 0.65,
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

  // Sort back-to-front so large close blossoms gracefully overlap far blooms
  list.sort((a, b) => a.depth - b.depth);

  particleCache.set(key, list);
  return list;
}

/**
 * Shared singleton GPU Flower Shower & Liquid Metaball Reveal renderer.
 * Draws the outgoing loading mask + ALL 72/52 falling flowers in 2 ultra-fast GPU draw calls
 * with zero per-frame JS heap allocations.
 */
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

  /**
   * Always uploads an HTMLCanvasElement (blitting any Worker ImageBitmap onto atlasCanvas first!)
   * with LinearFilter + generateMipmaps = false so flipY = true and WebGL2 completeness are
   * 100% reliable across every browser/GPU driver.
   */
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
    tex.colorSpace = THREE.NoColorSpace; // Direct sRGB PNG/canvas colors onto post-sRGB screen!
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

  /** Synchronous atlas bake (used by deterministic `/golden` & `/compare` snapshots). */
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

  /**
   * Off-main-thread Worker `OffscreenCanvas` -> `ImageBitmap` atlas decode!
   * Falls back to `<= 3.5 ms` chunked main-thread baking when Worker/OffscreenCanvas unavailable.
   */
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

    // Fallback: chunked cell-by-cell main-thread bake (<= 3.5 ms per slice)
    const c = document.createElement('canvas');
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const tasks = Array.from({ length: ATLAS_TOTAL_SPRITES }, (_, i) => () => {
      drawAtlasCellByIndex(ctx, i);
    });
    await runChunked(tasks, 3.2);
    if (typeof createImageBitmap === 'function') {
      try {
        const bm = await createImageBitmap(c);
        this.installAtlasTexture(bm);
        return;
      } catch {
        // Fall through to HTMLCanvasElement texture
      }
    }
    this.installAtlasTexture(c);
  }

  /** Uploads the pre-captured loading canvas into a fresh GPU outgoing reveal texture. */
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

  /**
   * Compiles both GPU shower/reveal shaders (parallel when supported) and renders 1 hidden
   * warm-up frame into a tiny 64×64 offscreen target so the first real shower frame is hitch-free.
   */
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

  /** Renders 1 hidden 64×64 frame with both outgoing texture & atlas texture bound (0 hitch!). */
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
   * Draws the liquid metaball reveal mask + single instanced flower cascade straight onto
   * the current WebGL2 render target (ZERO heap allocations per frame!).
   */
  public render(
    renderer: THREE.WebGLRenderer,
    w: number,
    h: number,
    tSec: number,
    seed: number,
    isMobile: boolean,
    reducedMotion: boolean,
  ): void {
    const t = tSec > 0 ? tSec : 0;
    const aspect = w / Math.max(1, h);

    if (reducedMotion) {
      const a = 1 - clamp01(t / FLOW_TIMING.reducedCrossFadeSec);
      this.revealMat.uniforms.uReducedFade.value = a;
      this.revealMat.uniforms.uResolution.value.set(w, h);
      if (a > 0.003) renderer.render(this.revealScene, this.cam);
      return;
    }

    const rawU = clamp01(
      (t - FLOW_TIMING.showerRevealStartSec) /
        Math.max(0.01, FLOW_TIMING.showerRevealEndSec - FLOW_TIMING.showerRevealStartSec),
    );
    // Gentle immediate S-curve so the liquid edge starts gliding visibly right away (no dead white stall!)
    const revealU = 0.52 * rawU + 0.48 * easeInOutCubic(rawU);

    const count = isMobile ? MOBILE_PARTICLES : DESKTOP_PARTICLES;
    const particles = getParticlePool(seed, count);

    let visibleCount = 0;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const localT = t - p.startDelay;
      if (localT <= 0 || localT >= p.fallDur) continue;

      const u = localT / p.fallDur;
      // Smooth ease-in at start + gentle ease-out at end (zero abrupt velocity!)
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
      const halfNdcH = sizeNormH; // full height = 2 * halfNdcH in NDC (range -1..1)
      const halfNdcW = sizeNormH * aspect;

      const rot = p.spinStart + localT * p.spinSpeed;
      const flutterY = 0.74 + Math.cos(localT * p.flutterFreq + p.flutterPhase) * 0.26;

      // Gentle fade out only at very bottom edge
      const alpha = u > 0.88 ? 1 - (u - 0.88) / 0.12 : u < 0.05 ? u / 0.05 : 1;

      const o = visibleCount * 4;
      this.posScaleBuf[o] = ndcX;
      this.posScaleBuf[o + 1] = ndcY;
      this.posScaleBuf[o + 2] = halfNdcH * aspect;
      this.posScaleBuf[o + 3] = halfNdcH;
      void halfNdcW;

      this.rotFlutterBuf[o] = rot;
      this.rotFlutterBuf[o + 1] = flutterY;
      this.rotFlutterBuf[o + 2] = alpha;
      this.rotFlutterBuf[o + 3] = aspect;

      // Keep each flower locked to ITS OWN exact sprite UV rect (prevents species morphing/glitching!)
      const uv = p.uvRect;
      this.uvRectBuf[o] = uv[0];
      this.uvRectBuf[o + 1] = uv[1];
      this.uvRectBuf[o + 2] = uv[2];
      this.uvRectBuf[o + 3] = uv[3];

      visibleCount++;
    }

    // 1) Draw liquid metaball reveal mask while still covering part of the screen
    this.revealMat.uniforms.uReducedFade.value = -1;
    this.revealMat.uniforms.uResolution.value.set(w, h);
    this.revealMat.uniforms.uTime.value = t;
    this.revealMat.uniforms.uRevealU.value = revealU;
    if (revealU < 0.996) {
      renderer.render(this.revealScene, this.cam);
    }

    // 2) Draw ALL falling flowers & petals in ONE GPU instanced draw call!
    if (visibleCount > 0) {
      this.showerMat.uniforms.uAtlasTex.value = this.atlasTex;
      this.showerGeo.instanceCount = visibleCount;
      this.posScaleAttr.needsUpdate = true;
      this.rotFlutterAttr.needsUpdate = true;
      this.uvRectAttr.needsUpdate = true;
      renderer.render(this.showerScene, this.cam);
    }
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
