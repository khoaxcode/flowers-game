import * as THREE from 'three';
import { PALETTE, SHADING } from '../core/styleTokens';
import { SHADOW_DEPTH_FRAG, SHADOW_DEPTH_VERT } from '../shaders/cutPaper.glsl';
import { INK_POST_FRAG, INK_POST_VERT } from '../shaders/inkPost.glsl';
import { SKY_DOME_FRAG, SKY_DOME_VERT } from '../shaders/skyDome.glsl';
import {
  computeSunDirection,
  createSharedShadowUniforms,
  getObjectClass,
  type SharedShadowUniforms,
} from './CutPaperMaterial';

export interface PipelinePerfStats {
  drawCalls: number;
  triangles: number;
  estVramMB: number;
  backingW: number;
  backingH: number;
}

const LOW_INK_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uColorTex;
uniform sampler2D uDepthTex;
uniform vec2 uResolution;
uniform float uNear;
uniform float uFar;
uniform vec3 uInkPrimary;
in vec2 vUv;
out vec4 fragColor;

float linDepth(float d) {
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(0.001, (uFar + uNear - z * (uFar - uNear)));
}

vec3 linToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

void main() {
  vec3 col = texture(uColorTex, vUv).rgb;
  vec2 px = 1.0 / max(vec2(1.0), uResolution);
  float d0 = linDepth(texture(uDepthTex, vUv).r);
  float dx = abs(linDepth(texture(uDepthTex, vUv + vec2(px.x, 0.0)).r) - d0);
  float dy = abs(linDepth(texture(uDepthTex, vUv + vec2(0.0, px.y)).r) - d0);
  float edge = smoothstep(0.32, 0.58, (dx + dy) / max(0.6, d0 * 0.14));
  vec3 srgb = linToSrgb(col);
  fragColor = vec4(mix(srgb, uInkPrimary, edge * 0.85), 1.0);
}
`;

export interface LiveObjectMasks {
  rock: Uint8Array;
  masonry: Uint8Array;
}

function dilateBinaryMask(
  src: Uint8Array,
  notSky: Uint8Array,
  w: number,
  h: number,
  radius: number,
): Uint8Array {
  if (radius <= 0) return src;
  const horiz = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = 0; x < Math.min(radius, w); x++) sum += src[row + x];
    for (let x = 0; x < w; x++) {
      if (x + radius < w) sum += src[row + x + radius];
      if (x - radius - 1 >= 0) sum -= src[row + x - radius - 1];
      horiz[row + x] = sum > 0 ? 1 : 0;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = 0; y < Math.min(radius, h); y++) sum += horiz[y * w + x];
    for (let y = 0; y < h; y++) {
      if (y + radius < h) sum += horiz[(y + radius) * w + x];
      if (y - radius - 1 >= 0) sum -= horiz[(y - radius - 1) * w + x];
      const idx = y * w + x;
      out[idx] = sum > 0 && notSky[idx] ? 1 : 0;
    }
  }
  return out;
}

export interface StyleLabParams {
  lineWidthScale: number;
  wobbleAmpPx: number;
  dashStrength: number;
  depthThresh: number;
  normalThresh: number;
  terminatorWarp: number;
  shadowWarp: number;
  cloudThreshold: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  debugView: 0 | 1 | 2 | 3 | 4;
}

export const DEFAULT_STYLE_PARAMS: StyleLabParams = {
  lineWidthScale: 1.05,
  wobbleAmpPx: 1.50,
  dashStrength: 0.95,
  depthThresh: 0.085,
  normalThresh: 0.22,
  terminatorWarp: SHADING.terminatorWarpAmp,
  shadowWarp: 1.45,
  cloudThreshold: 0.555,
  sunElevationDeg: 24,
  sunAzimuthDeg: 294,
  debugView: 0,
};

/**
 * 3-pass WebGL2 MRT hand-inked pipeline:
 *   Pass 1: 2048x2048 orthographic shadow depth texture
 *   Pass 2: RGBA8 MRT G-buffer (RT0 color, RT1 viewNormal+importance, RT2 objectID+skyBand+detailInk) + DepthTexture
 *   Pass 3: Fullscreen hand-inked edge/dash/wobble + palette lock composite
 */
export class InkPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly shared: SharedShadowUniforms;
  public readonly skyScene: THREE.Scene;
  public readonly skyMat: THREE.ShaderMaterial;

  private readonly shadowSize = 2048;
  private readonly shadowTarget: THREE.WebGLRenderTarget;
  private readonly shadowCam: THREE.OrthographicCamera;
  private readonly shadowDepthMat: THREE.ShaderMaterial;
  private readonly shadowViewProj = new THREE.Matrix4();
  private readonly shadowFocus = new THREE.Vector3(0.5, 0.8, -2.8);

  private mrtTarget: THREE.WebGLRenderTarget;
  private customBackdropScene: THREE.Scene | null = null;
  private readonly postScene: THREE.Scene;
  private readonly postCam: THREE.OrthographicCamera;
  private readonly postMat: THREE.ShaderMaterial;
  private readonly postQuad: THREE.Mesh;
  private readonly lowInkMat: THREE.ShaderMaterial;
  private lowTierMode = false;
  private resScale = 1.0;
  private lastDrawCalls = 0;
  private lastTriangles = 0;

  private pixelWidth = 800;
  private pixelHeight = 500;
  private cssWidth = 800;
  private cssHeight = 500;
  private dpr = 1;
  // Reusable scratch arrays for shadow-pass material swaps (zero per-frame allocations!)
  private readonly swappedMeshes: Array<{ mesh: THREE.Mesh; prev: THREE.Material | THREE.Material[] }> = [];
  private readonly hiddenMeshes: THREE.Mesh[] = [];

  constructor(canvas: HTMLCanvasElement, initialParams: StyleLabParams = DEFAULT_STYLE_PARAMS) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // Screen-space MRT + ink pass owns edge look cleanly
      alpha: false,
      preserveDrawingBuffer: true, // Needed for live /compare crop metrics & captures
      powerPreference: 'high-performance',
    });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;

    this.shared = createSharedShadowUniforms(1 / this.shadowSize);

    // Shadow depth target (RGBA8 color unused + 24-bit DepthTexture)
    const shadowDepthTex = new THREE.DepthTexture(this.shadowSize, this.shadowSize);
    shadowDepthTex.format = THREE.DepthFormat;
    shadowDepthTex.type = THREE.UnsignedIntType;
    shadowDepthTex.minFilter = THREE.NearestFilter;
    shadowDepthTex.magFilter = THREE.NearestFilter;

    this.shadowTarget = new THREE.WebGLRenderTarget(this.shadowSize, this.shadowSize, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: shadowDepthTex,
    });
    this.shared.uShadowMap.value = shadowDepthTex;

    this.shadowCam = new THREE.OrthographicCamera(-14, 14, 14, -14, 2, 52);
    this.shadowDepthMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SHADOW_DEPTH_VERT,
      fragmentShader: SHADOW_DEPTH_FRAG,
      side: THREE.FrontSide,
      colorWrite: false,
    });

    // Dedicated sky dome scene rendered into MRT first
    this.skyScene = new THREE.Scene();
    this.skyMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uSkyBase: { value: new THREE.Color(PALETTE.skyBase) },
        uSkyCloud: { value: new THREE.Color(PALETTE.skyCloud) },
        uCloudThreshold: { value: initialParams.cloudThreshold },
        uTime: { value: 0 },
      },
    });
    const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 24), this.skyMat);
    skyMesh.frustumCulled = false;
    this.skyScene.add(skyMesh);

    // MRT G-buffer target (3 RGBA8 attachments + DepthTexture for maximum WebGL2 compatibility)
    this.mrtTarget = this.createMrtTarget(this.pixelWidth, this.pixelHeight);

    // Fullscreen ink composite pass
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: INK_POST_VERT,
      fragmentShader: INK_POST_FRAG,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uColorTex: { value: this.mrtTarget.textures[0] },
        uNormalImpTex: { value: this.mrtTarget.textures[1] },
        uMetaTex: { value: this.mrtTarget.textures[2] },
        uDepthTex: { value: this.mrtTarget.depthTexture },
        uResolution: { value: new THREE.Vector2(this.pixelWidth, this.pixelHeight) },
        uNear: { value: 0.2 },
        uFar: { value: 140 },
        uInkPrimary: { value: new THREE.Color(PALETTE.inkPrimary) },
        uInkSoft: { value: new THREE.Color(PALETTE.inkSoft) },
        uInkCloud: { value: new THREE.Color('#356e6d') },
        uLineWidthScale: { value: initialParams.lineWidthScale },
        uWobbleAmpPx: { value: initialParams.wobbleAmpPx },
        uDashStrength: { value: initialParams.dashStrength },
        uDepthThresh: { value: initialParams.depthThresh },
        uNormalThresh: { value: initialParams.normalThresh },
        uDebugView: { value: initialParams.debugView },
      },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    quad.frustumCulled = false;
    this.postQuad = quad;
    this.postScene.add(quad);

    this.lowInkMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: INK_POST_VERT,
      fragmentShader: LOW_INK_FRAG,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        uColorTex: { value: this.mrtTarget.textures[0] },
        uDepthTex: { value: this.mrtTarget.depthTexture },
        uResolution: { value: new THREE.Vector2(this.pixelWidth, this.pixelHeight) },
        uNear: { value: 0.2 },
        uFar: { value: 140 },
        uInkPrimary: { value: new THREE.Color(PALETTE.inkPrimary) },
      },
    });

    this.applyParams(initialParams);
  }

  private createMrtTarget(width: number, height: number): THREE.WebGLRenderTarget {
    const depthTex = new THREE.DepthTexture(width, height);
    depthTex.format = THREE.DepthFormat;
    depthTex.type = THREE.UnsignedIntType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    const target = new THREE.WebGLRenderTarget(width, height, {
      count: 3,
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: depthTex,
    });
    return target;
  }

  public setSize(cssWidth: number, cssHeight: number): void {
    const w = Math.max(1, Math.round(cssWidth));
    const h = Math.max(1, Math.round(cssHeight));
    this.cssWidth = w;
    this.cssHeight = h;
    this.renderer.setSize(w, h, false);

    const backingW = Math.max(1, Math.round(w * this.dpr * this.resScale));
    const backingH = Math.max(1, Math.round(h * this.dpr * this.resScale));
    if (backingW === this.pixelWidth && backingH === this.pixelHeight) return;

    this.pixelWidth = backingW;
    this.pixelHeight = backingH;

    this.mrtTarget.depthTexture?.dispose();
    this.mrtTarget.dispose();
    this.mrtTarget = this.createMrtTarget(backingW, backingH);

    this.postMat.uniforms.uColorTex.value = this.mrtTarget.textures[0];
    this.postMat.uniforms.uNormalImpTex.value = this.mrtTarget.textures[1];
    this.postMat.uniforms.uMetaTex.value = this.mrtTarget.textures[2];
    this.postMat.uniforms.uDepthTex.value = this.mrtTarget.depthTexture;
    this.postMat.uniforms.uResolution.value.set(backingW, backingH);
    this.lowInkMat.uniforms.uColorTex.value = this.mrtTarget.textures[0];
    this.lowInkMat.uniforms.uDepthTex.value = this.mrtTarget.depthTexture;
    this.lowInkMat.uniforms.uResolution.value.set(backingW, backingH);
  }

  public setDprCap(cap: number): void {
    const next = Math.min(window.devicePixelRatio || 1, Math.max(0.5, cap));
    this.dpr = next;
    this.renderer.setPixelRatio(next);
  }

  public setLowTierMode(enabled: boolean): void {
    this.lowTierMode = enabled;
    this.postQuad.material = enabled ? this.lowInkMat : this.postMat;
  }

  public setResolutionScale(scale: number): void {
    const next = Math.max(0.55, Math.min(1.0, scale));
    if (Math.abs(next - this.resScale) < 0.01) return;
    this.resScale = next;
    this.setSize(this.cssWidth, this.cssHeight);
  }

  public getPerfStats(): PipelinePerfStats {
    const info = this.renderer.info;
    // Rough VRAM estimate: shadow map (2048²×4B ≈ 16MB) + 3×MRT + depth + renderer textures/geos
    const mrtMB = (this.pixelWidth * this.pixelHeight * 16) / (1024 * 1024);
    const shadowMB = this.lowTierMode ? 0 : (this.shadowSize * this.shadowSize * 4) / (1024 * 1024);
    const texEstMB = info.memory.textures * 1.4;
    const geoEstMB = info.memory.geometries * 0.12;
    return {
      drawCalls: this.lastDrawCalls || info.render.calls,
      triangles: this.lastTriangles || info.render.triangles,
      estVramMB: Number((mrtMB + shadowMB + texEstMB + geoEstMB).toFixed(1)),
      backingW: this.pixelWidth,
      backingH: this.pixelHeight,
    };
  }

  public setShadowFocus(x: number, y: number, z: number): void {
    this.shadowFocus.set(x, y, z);
  }

  public setSkyPalette(baseHex: string, cloudHex: string, inkCloudHex: string): void {
    this.skyMat.uniforms.uSkyBase.value.set(baseHex);
    this.skyMat.uniforms.uSkyCloud.value.set(cloudHex);
    this.postMat.uniforms.uInkCloud.value.set(inkCloudHex);
  }

  /** Opt-in custom backdrop scene (used by Phase 2 title sequence; null uses locked skyScene). */
  public setBackdropScene(scene: THREE.Scene | null): void {
    this.customBackdropScene = scene;
  }

  /** Pre-compiles shaders and renders one hidden shadow + MRT pass to prevent first-frame hitches. */
  public warmUp(worldScene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const backdrop = this.customBackdropScene ?? this.skyScene;
    this.renderer.compile(backdrop, camera);
    this.renderer.compile(worldScene, camera);

    const sunDir = this.shared.uSunDir.value;
    this.shadowCam.position.copy(this.shadowFocus).addScaledVector(sunDir, 24);
    this.shadowCam.lookAt(this.shadowFocus);
    this.shadowCam.updateMatrixWorld(true);
    this.shadowCam.updateProjectionMatrix();
    this.shadowViewProj.multiplyMatrices(
      this.shadowCam.projectionMatrix,
      this.shadowCam.matrixWorldInverse,
    );
    this.shared.uShadowMatrix.value.copy(this.shadowViewProj);

    this.renderer.setRenderTarget(this.shadowTarget);
    this.renderer.clear(true, true, false);
    this.renderer.render(worldScene, this.shadowCam);

    this.renderer.setRenderTarget(this.mrtTarget);
    this.renderer.setClearColor(PALETTE.skyBase, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(backdrop, camera);
    this.renderer.render(worldScene, camera);
    this.renderer.setRenderTarget(null);
  }

  /**
   * Async non-blocking shader pre-compilation & hidden warm-up using KHR_parallel_shader_compile
   * (when supported by the driver) so main-thread loading animations stay buttery smooth.
   */
  public async warmUpAsync(
    worldScene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    yieldFn: () => Promise<void>,
  ): Promise<void> {
    const backdrop = this.customBackdropScene ?? this.skyScene;
    const gl = this.renderer.getContext();
    const hasParallel = Boolean(gl.getExtension('KHR_parallel_shader_compile'));
    const rAny = this.renderer as unknown as {
      compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void>;
    };

    if (typeof rAny.compileAsync === 'function' && hasParallel) {
      await Promise.all([
        rAny.compileAsync(backdrop, camera),
        rAny.compileAsync(this.postScene, this.postCam),
      ]);
      await yieldFn();
      await rAny.compileAsync(worldScene, camera);
      await yieldFn();
    } else {
      this.renderer.compile(backdrop, camera);
      await yieldFn();
      this.renderer.compile(this.postScene, this.postCam);
      await yieldFn();
      this.renderer.compile(worldScene, camera);
      await yieldFn();
    }

    const sunDir = this.shared.uSunDir.value;
    this.shadowCam.position.copy(this.shadowFocus).addScaledVector(sunDir, 24);
    this.shadowCam.lookAt(this.shadowFocus);
    this.shadowCam.updateMatrixWorld(true);
    this.shadowCam.updateProjectionMatrix();
    this.shadowViewProj.multiplyMatrices(
      this.shadowCam.projectionMatrix,
      this.shadowCam.matrixWorldInverse,
    );
    this.shared.uShadowMatrix.value.copy(this.shadowViewProj);

    // Split shadow & MRT warm-up renders across separate yielded slices
    this.renderer.setRenderTarget(this.shadowTarget);
    this.renderer.clear(true, true, false);
    this.renderer.render(worldScene, this.shadowCam);
    this.renderer.setRenderTarget(null);
    await yieldFn();

    this.renderer.setRenderTarget(this.mrtTarget);
    this.renderer.setClearColor(PALETTE.skyBase, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(backdrop, camera);
    this.renderer.render(worldScene, camera);
    this.renderer.setRenderTarget(null);
    await yieldFn();
  }

  public applyParams(p: StyleLabParams): void {
    const sunDir = computeSunDirection(p.sunElevationDeg, p.sunAzimuthDeg);
    this.shared.uSunDir.value.copy(sunDir);
    this.shared.uTerminatorWarp.value = p.terminatorWarp;
    this.shared.uShadowWarp.value = p.shadowWarp;

    this.skyMat.uniforms.uCloudThreshold.value = p.cloudThreshold;

    this.postMat.uniforms.uLineWidthScale.value = p.lineWidthScale;
    this.postMat.uniforms.uWobbleAmpPx.value = p.wobbleAmpPx;
    this.postMat.uniforms.uDashStrength.value = p.dashStrength;
    this.postMat.uniforms.uDepthThresh.value = p.depthThresh;
    this.postMat.uniforms.uNormalThresh.value = p.normalThresh;
    this.postMat.uniforms.uDebugView.value = p.debugView;
  }

  public render(worldScene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number): void {
    this.skyMat.uniforms.uTime.value = time;
    this.postMat.uniforms.uNear.value = camera.near;
    this.postMat.uniforms.uFar.value = camera.far;
    this.lowInkMat.uniforms.uNear.value = camera.near;
    this.lowInkMat.uniforms.uFar.value = camera.far;

    let totalCalls = 0;
    let totalTris = 0;

    if (!this.lowTierMode) {
      // Snap directional shadow camera onto focus to keep hard cut-paper shadow edges stable
      const sunDir = this.shared.uSunDir.value;
      this.shadowCam.position.copy(this.shadowFocus).addScaledVector(sunDir, 24);
      this.shadowCam.lookAt(this.shadowFocus);
      this.shadowCam.updateMatrixWorld(true);
      this.shadowCam.updateProjectionMatrix();

      this.shadowViewProj.multiplyMatrices(
        this.shadowCam.projectionMatrix,
        this.shadowCam.matrixWorldInverse,
      );
      this.shared.uShadowMatrix.value.copy(this.shadowViewProj);

      // Pass 1: Per-mesh shadow depth map (supports alpha-tested scalloped foliage shadows!)
      const swappedMeshes = this.swappedMeshes;
      const hiddenMeshes = this.hiddenMeshes;
      swappedMeshes.length = 0;
      hiddenMeshes.length = 0;
      const visitForShadow = (obj: THREE.Object3D): void => {
        if (!obj.visible) return;
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.userData.noShadowCast === true) {
            mesh.visible = false;
            hiddenMeshes.push(mesh);
            return;
          }
          swappedMeshes.push({ mesh, prev: mesh.material });
          const customShadow = mesh.userData.shadowMaterial as THREE.Material | undefined;
          mesh.material = customShadow ?? this.shadowDepthMat;
        }
        for (let i = 0; i < obj.children.length; i++) visitForShadow(obj.children[i]);
      };
      visitForShadow(worldScene);

      this.renderer.setRenderTarget(this.shadowTarget);
      this.renderer.clear(true, true, false);
      this.renderer.render(worldScene, this.shadowCam);
      totalCalls += this.renderer.info.render.calls;
      totalTris += this.renderer.info.render.triangles;

      for (let i = 0; i < swappedMeshes.length; i++) swappedMeshes[i].mesh.material = swappedMeshes[i].prev;
      for (let i = 0; i < hiddenMeshes.length; i++) hiddenMeshes[i].visible = true;
      swappedMeshes.length = 0;
      hiddenMeshes.length = 0;
    }

    // Pass 2: MRT G-buffer (sky/backdrop first with no depth write, then world)
    this.renderer.setRenderTarget(this.mrtTarget);
    this.renderer.setClearColor(PALETTE.skyBase, 1);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.customBackdropScene ?? this.skyScene, camera);
    totalCalls += this.renderer.info.render.calls;
    totalTris += this.renderer.info.render.triangles;
    this.renderer.render(worldScene, camera);
    totalCalls += this.renderer.info.render.calls;
    totalTris += this.renderer.info.render.triangles;

    // Pass 3: Hand-inked screen-space post composite
    this.renderer.setRenderTarget(null);
    this.renderer.clear(true, false, false);
    this.renderer.render(this.postScene, this.postCam);
    totalCalls += this.renderer.info.render.calls;
    totalTris += this.renderer.info.render.triangles;

    this.lastDrawCalls = totalCalls;
    this.lastTriangles = totalTris;
  }

  public renderAtBackingSize(
    worldScene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    time: number,
    width: number,
    height: number,
    dstCanvas: HTMLCanvasElement,
  ): void {
    const prevDpr = this.dpr;
    const prevCssW = this.cssWidth;
    const prevCssH = this.cssHeight;
    const prevAspect = camera.aspect;

    this.dpr = 1;
    this.renderer.setPixelRatio(1);
    this.setSize(width, height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();

    this.render(worldScene, camera, time);
    const ctx = dstCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dstCanvas.width, dstCanvas.height);
      ctx.drawImage(this.renderer.domElement, 0, 0, dstCanvas.width, dstCanvas.height);
    }

    this.dpr = prevDpr;
    this.renderer.setPixelRatio(prevDpr);
    this.setSize(prevCssW, prevCssH);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    this.render(worldScene, camera, time);
  }

  /**
   * Captures a world frame PLUS an optional GPU WebGL2 overlay pass (e.g. liquid metaball
   * reveal + instanced flower shower) into a separate 2D destination canvas.
   */
  public renderAtBackingSizeWithOverlay(
    worldScene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    time: number,
    width: number,
    height: number,
    dstCanvas: HTMLCanvasElement,
    overlayDrawFn?: (renderer: THREE.WebGLRenderer, w: number, h: number) => void,
  ): void {
    const prevDpr = this.dpr;
    const prevCssW = this.cssWidth;
    const prevCssH = this.cssHeight;
    const prevAspect = camera.aspect;

    this.dpr = 1;
    this.renderer.setPixelRatio(1);
    this.setSize(width, height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();

    this.render(worldScene, camera, time);
    if (overlayDrawFn) {
      this.renderer.setRenderTarget(null);
      overlayDrawFn(this.renderer, width, height);
    }

    const ctx = dstCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dstCanvas.width, dstCanvas.height);
      ctx.drawImage(this.renderer.domElement, 0, 0, dstCanvas.width, dstCanvas.height);
    }

    this.dpr = prevDpr;
    this.renderer.setPixelRatio(prevDpr);
    this.setSize(prevCssW, prevCssH);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
  }

  public renderAtBackingSizeWithMasks(
    worldScene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    time: number,
    width: number,
    height: number,
    dstCanvas: HTMLCanvasElement,
  ): LiveObjectMasks {
    const prevDpr = this.dpr;
    const prevCssW = this.cssWidth;
    const prevCssH = this.cssHeight;
    const prevAspect = camera.aspect;

    this.dpr = 1;
    this.renderer.setPixelRatio(1);
    this.setSize(width, height);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();

    this.render(worldScene, camera, time);
    const ctx = dstCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, dstCanvas.width, dstCanvas.height);
      ctx.drawImage(this.renderer.domElement, 0, 0, dstCanvas.width, dstCanvas.height);
    }

    // Read back exact MRT gMeta attachment (COLOR_ATTACHMENT2) for pixel-perfect object-ID masks
    const n = width * height;
    const notSky = new Uint8Array(n);
    const rockRaw = new Uint8Array(n);
    const masonryRaw = new Uint8Array(n);

    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (this.renderer.capabilities.isWebGL2 && typeof gl.readBuffer === 'function') {
      const prevTarget = this.renderer.getRenderTarget();
      this.renderer.setRenderTarget(this.mrtTarget);
      gl.readBuffer(gl.COLOR_ATTACHMENT2);
      const raw = new Uint8Array(n * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      this.renderer.setRenderTarget(prevTarget);

      // Flip Y rows from WebGL bottom-up origin to ImageData top-down origin
      for (let y = 0; y < height; y++) {
        const srcRow = (height - 1 - y) * width;
        const dstRow = y * width;
        for (let x = 0; x < width; x++) {
          const si = (srcRow + x) * 4;
          const di = dstRow + x;
          if (raw[si + 2] > 64) continue; // Sky pixel
          notSky[di] = 1;
          const objectId = raw[si] + raw[si + 1] * 256;
          const cls = getObjectClass(objectId);
          if (cls === 'rock') rockRaw[di] = 1;
          else if (cls === 'masonry') masonryRaw[di] = 1;
        }
      }
    }

    const rock = dilateBinaryMask(rockRaw, notSky, width, height, 2);
    const masonry = dilateBinaryMask(masonryRaw, notSky, width, height, 2);

    this.dpr = prevDpr;
    this.renderer.setPixelRatio(prevDpr);
    this.setSize(prevCssW, prevCssH);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    this.render(worldScene, camera, time);

    return { rock, masonry };
  }

  public get backingSize(): { width: number; height: number } {
    return { width: this.pixelWidth, height: this.pixelHeight };
  }

  public get rendererLabel(): string {
    return this.renderer.capabilities.isWebGL2 ? 'WebGL2 MRT' : 'WebGL1';
  }

  public dispose(): void {
    this.mrtTarget.depthTexture?.dispose();
    this.mrtTarget.dispose();
    this.shadowTarget.depthTexture?.dispose();
    this.shadowTarget.dispose();
    this.shadowDepthMat.dispose();
    this.skyMat.dispose();
    this.postMat.dispose();
    this.lowInkMat.dispose();
    this.renderer.dispose();
  }
}
