import * as THREE from 'three';
import { COUNTRYSIDE_PRESETS } from '../render/dioramas/CountrysideScenes';
import { resetObjectIds } from '../render/CutPaperMaterial';
import { getGroundDetailAtlas } from '../render/foliage/GroundDetailAtlas';
import { getLeafClusterAtlas } from '../render/foliage/LeafClusterAtlas';
import { DEFAULT_STYLE_PARAMS, InkPipeline } from '../render/InkPipeline';
import { yieldToMain } from './AsyncScheduler';
import { onEnterPressedAudioHook, onShowerStartAudioHook } from './AudioHooks';
import { drawMenuEnterTagToCanvas, MenuEnterTagController } from './EnterTag';
import { FlowerShowerRenderer } from './FlowerShower';
import {
  ALL_FLOW_STATES,
  clamp01,
  criticallyDampedStep,
  easeInOutSine,
  easeOutCubic,
  FLOW_TIMING,
  FlowStateMachine,
  type DampedState,
  type FlowState,
} from './FlowStateMachine';
import { FramePacer, type FramePacingStats } from './FramePacer';
import { buildGameplayMeadowScene } from './GameplayScene';
import { drawLoadingScreenFrame, drawLoadingWindExit } from './LoadingScreenCanvas';
import {
  buildMenuVistaScene,
  MENU_VISTA_CLOSEUPS,
  MENU_VISTA_PRESET,
  type MenuVistaHandle,
  type VistaCloseupKind,
} from './MenuVistaScene';
import { detectQualityConfig, type QualityConfig } from './QualityTier';

export interface FlowSnapshotRenderer {
  captureLoading(dstCanvas: HTMLCanvasElement, localTimeSec: number, progress: number): void;
  captureMenu(dstCanvas: HTMLCanvasElement, timeSec: number, includeEnterTag?: boolean): void;
  captureVistaCloseup(dstCanvas: HTMLCanvasElement, kind: VistaCloseupKind, timeSec?: number): void;
  captureGameplay(dstCanvas: HTMLCanvasElement, timeSec: number): void;
  captureShower(
    dstCanvas: HTMLCanvasElement,
    variant: 'A' | 'B',
    tSec: number,
    seed: number,
    sceneTimeSec?: number,
    outgoingProgress?: number,
  ): void;
  dispose(): void;
}

function applyMenuCamera(camera: THREE.PerspectiveCamera, timeSec: number, px = 0, py = 0, reduced = false): void {
  const [cx, cy, cz] = MENU_VISTA_PRESET.pos;
  const [tx, ty, tz] = MENU_VISTA_PRESET.target;
  const driftX = reduced ? 0 : Math.sin(timeSec * 0.22) * 0.14 + px * 0.26;
  const driftY = reduced ? 0 : Math.cos(timeSec * 0.17) * 0.045 - py * 0.09;
  camera.fov = MENU_VISTA_PRESET.fov;
  camera.position.set(cx + driftX, cy + driftY, cz);
  camera.lookAt(tx + driftX * 0.35, ty + driftY * 0.25, tz);
  camera.rotateZ(THREE.MathUtils.degToRad(MENU_VISTA_PRESET.dutchDeg + (reduced ? 0 : Math.sin(timeSec * 0.15) * 0.22)));
  camera.updateProjectionMatrix();
}

function applyGameplayCamera(
  camera: THREE.PerspectiveCamera,
  timeSec: number,
  settleU = 1,
  reduced = false,
): void {
  const preset = COUNTRYSIDE_PRESETS.meadow;
  const u = easeOutCubic(clamp01(settleU));
  const sway = reduced ? 0 : Math.sin(timeSec * 0.38) * 0.10 * u;
  camera.fov = preset.fov + (1 - u) * 5;
  camera.position.set(
    preset.pos[0] + sway,
    preset.pos[1] + (1 - u) * 1.4,
    preset.pos[2] + (1 - u) * 1.5,
  );
  camera.lookAt(
    preset.target[0] + sway * 0.5,
    preset.target[1] + (1 - u) * 0.35,
    preset.target[2],
  );
  camera.rotateZ(THREE.MathUtils.degToRad(preset.dutchDeg));
  camera.updateProjectionMatrix();
}

export function createFlowSnapshotRenderer(webglCanvas: HTMLCanvasElement): FlowSnapshotRenderer {
  const pipeline = new InkPipeline(webglCanvas, { ...DEFAULT_STYLE_PARAMS });
  const menuVista = buildMenuVistaScene(pipeline.shared, false);
  const gameplayScene = buildGameplayMeadowScene(pipeline.shared);
  const shower = new FlowerShowerRenderer();
  shower.prepareAtlasSync();

  const menuCam = new THREE.PerspectiveCamera(MENU_VISTA_PRESET.fov, 16 / 10, 0.2, 140);
  const closeupCam = new THREE.PerspectiveCamera(48, 16 / 10, 0.2, 140);
  const playCam = new THREE.PerspectiveCamera(COUNTRYSIDE_PRESETS.meadow.fov, 16 / 10, 0.2, 140);

  const setMenuLook = () => {
    pipeline.setBackdropScene(null);
    pipeline.setSkyPalette(MENU_VISTA_PRESET.skyBase, MENU_VISTA_PRESET.skyCloud, MENU_VISTA_PRESET.inkCloud);
    pipeline.setShadowFocus(...MENU_VISTA_PRESET.shadowFocus);
    pipeline.applyParams({
      ...DEFAULT_STYLE_PARAMS,
      sunElevationDeg: MENU_VISTA_PRESET.sunElevationDeg,
      sunAzimuthDeg: MENU_VISTA_PRESET.sunAzimuthDeg,
      cloudThreshold: MENU_VISTA_PRESET.cloudThreshold,
    });
  };
  const setPlayLook = () => {
    const p = COUNTRYSIDE_PRESETS.meadow;
    pipeline.setBackdropScene(null);
    pipeline.setSkyPalette(p.skyBase, p.skyCloud, p.inkCloud);
    pipeline.setShadowFocus(...p.shadowFocus);
    pipeline.applyParams({
      ...DEFAULT_STYLE_PARAMS,
      sunElevationDeg: p.sunElevationDeg,
      sunAzimuthDeg: p.sunAzimuthDeg,
      cloudThreshold: p.cloudThreshold,
    });
  };

  setMenuLook();
  pipeline.warmUp(menuVista.scene, menuCam);
  setPlayLook();
  pipeline.warmUp(gameplayScene, playCam);
  shower.renderWarmupFrame(pipeline.renderer);

  const outgoingBuf = document.createElement('canvas');

  return {
    captureLoading(dstCanvas, localTimeSec, progress) {
      const ctx = dstCanvas.getContext('2d');
      if (!ctx) return;
      drawLoadingScreenFrame(ctx, dstCanvas.width, dstCanvas.height, { localTimeSec, progress });
    },
    captureMenu(dstCanvas, timeSec, includeEnterTag = true) {
      const w = dstCanvas.width;
      const h = dstCanvas.height;
      menuVista.setShowcaseMode(null);
      menuCam.aspect = w / Math.max(1, h);
      setMenuLook();
      menuVista.update(timeSec, false);
      applyMenuCamera(menuCam, timeSec, 0, 0, timeSec === 0);
      pipeline.renderAtBackingSize(menuVista.scene, menuCam, timeSec, w, h, dstCanvas);
      if (includeEnterTag) {
        const ctx = dstCanvas.getContext('2d');
        if (ctx) drawMenuEnterTagToCanvas(ctx, w, h, 1, 1);
      }
    },
    captureVistaCloseup(dstCanvas, kind, timeSec) {
      const w = dstCanvas.width;
      const h = dstCanvas.height;
      const spec = MENU_VISTA_CLOSEUPS[kind];
      const t = timeSec ?? spec.timeSec;
      menuVista.setShowcaseMode(kind);
      menuVista.update(t, false);
      setMenuLook();
      closeupCam.fov = spec.fov;
      closeupCam.aspect = w / Math.max(1, h);
      closeupCam.position.set(...spec.pos);
      closeupCam.lookAt(...spec.target);
      closeupCam.updateProjectionMatrix();
      pipeline.renderAtBackingSize(menuVista.scene, closeupCam, t, w, h, dstCanvas);
      menuVista.setShowcaseMode(null);
    },
    captureGameplay(dstCanvas, timeSec) {
      const w = dstCanvas.width;
      const h = dstCanvas.height;
      playCam.aspect = w / Math.max(1, h);
      setPlayLook();
      applyGameplayCamera(playCam, timeSec, 1, timeSec === 0);
      pipeline.renderAtBackingSize(gameplayScene, playCam, timeSec, w, h, dstCanvas);
    },
    captureShower(dstCanvas, variant, tSec, seed, sceneTimeSec = 0) {
      const w = dstCanvas.width;
      const h = dstCanvas.height;
      if (outgoingBuf.width !== w || outgoingBuf.height !== h) {
        outgoingBuf.width = w;
        outgoingBuf.height = h;
      }
      const oCtx = outgoingBuf.getContext('2d');
      if (oCtx) {
        oCtx.fillStyle = '#ffffff';
        oCtx.fillRect(0, 0, w, h);
      }
      shower.setOutgoingCanvas(outgoingBuf);

      const overlayFn = (r: THREE.WebGLRenderer, rw: number, rh: number) => {
        shower.render(r, rw, rh, tSec, seed, false, false);
      };

      if (variant === 'A') {
        menuVista.setShowcaseMode(null);
        menuCam.aspect = w / Math.max(1, h);
        setMenuLook();
        menuVista.update(sceneTimeSec, false);
        applyMenuCamera(menuCam, sceneTimeSec, 0, 0, sceneTimeSec === 0);
        pipeline.renderAtBackingSizeWithOverlay(menuVista.scene, menuCam, sceneTimeSec, w, h, dstCanvas, overlayFn);
      } else {
        playCam.aspect = w / Math.max(1, h);
        setPlayLook();
        applyGameplayCamera(playCam, sceneTimeSec, tSec / FLOW_TIMING.showerDurationSec, false);
        pipeline.renderAtBackingSizeWithOverlay(gameplayScene, playCam, sceneTimeSec, w, h, dstCanvas, overlayFn);
      }
    },
    dispose() {
      shower.dispose();
      menuVista.dispose();
      gameplayScene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
      pipeline.dispose();
    },
  };
}

export interface FlowAppOptions {
  webglCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  enterButton: HTMLButtonElement;
  enterScrollCanvas?: HTMLCanvasElement | null;
  menuUiEl: HTMLElement;
  gameplayHudEl: HTMLElement;
  backToMenuBtn: HTMLButtonElement;
  devMenuEl: HTMLElement;
  srStatusEl: HTMLElement;
  fallbackEl: HTMLElement;
  perfOverlayEl?: HTMLElement | null;
  watchdogModalEl?: HTMLElement | null;
  watchdogLogEl?: HTMLElement | null;
  liteModeBtn?: HTMLButtonElement | null;
  initialElapsedSec?: number;
}

export function mountFlowApp(opts: FlowAppOptions): { dispose(): void } {
  const qs = new URLSearchParams(window.location.search);
  const debugPerf = qs.get('debug') === 'perf';
  const qCfg: QualityConfig = detectQualityConfig();

  const errorLog: string[] = [];
  const pushError = (msg: string) => {
    errorLog.push(`[${new Date().toISOString().slice(11, 19)}] ${msg}`);
    if (errorLog.length > 20) errorLog.shift();
    if (opts.watchdogLogEl) opts.watchdogLogEl.textContent = errorLog.join('\n') || 'No errors recorded.';
  };
  const onErr = (e: ErrorEvent) => pushError(`Error: ${e.message}`);
  const onRej = (e: PromiseRejectionEvent) => pushError(`Rejection: ${String(e.reason)}`);
  window.addEventListener('error', onErr);
  window.addEventListener('unhandledrejection', onRej);

  opts.liteModeBtn?.addEventListener('click', () => {
    const u = new URL(window.location.href);
    u.searchParams.set('q', 'low');
    window.location.href = u.toString();
  });

  const probe = document.createElement('canvas');
  if (!probe.getContext('webgl2')) {
    opts.fallbackEl.classList.remove('hidden');
    opts.overlayCanvas.style.display = 'none';
    opts.menuUiEl.style.display = 'none';
    return { dispose() {} };
  }

  let pipeline: InkPipeline;
  try {
    resetObjectIds(10);
    pipeline = new InkPipeline(opts.webglCanvas, { ...DEFAULT_STYLE_PARAMS });
    pipeline.setLowTierMode(qCfg.lowPassInk);
  } catch (err) {
    pushError(String(err));
    opts.fallbackEl.classList.remove('hidden');
    opts.overlayCanvas.style.display = 'none';
    opts.menuUiEl.style.display = 'none';
    return { dispose() {} };
  }

  // WebGL context-lost / restored recovery
  let contextLost = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    pushError('WebGL context lost — waiting for restore…');
  };
  const onContextRestored = () => {
    contextLost = false;
    pushError('WebGL context restored.');
    if (menuVista) void pipeline.warmUpAsync(menuVista.scene, menuCam, yieldToMain);
  };
  opts.webglCanvas.addEventListener('webglcontextlost', onContextLost);
  opts.webglCanvas.addEventListener('webglcontextrestored', onContextRestored);

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const fsm = new FlowStateMachine();
  const pacer = new FramePacer();
  const shower = new FlowerShowerRenderer();
  const enterTag = new MenuEnterTagController(opts.enterButton, () => onEnterMenu(), opts.enterScrollCanvas);
  const overlayCtx = opts.overlayCanvas.getContext('2d');
  const outgoingCanvas = document.createElement('canvas');

  let cssW = window.innerWidth;
  let cssH = Math.max(1, window.innerHeight);
  let dpr = Math.min(window.devicePixelRatio || 1, qCfg.dprCap);
  let resScale = 1.0;
  let backingW = Math.round(cssW * dpr * resScale);
  let backingH = Math.round(cssH * dpr * resScale);

  const resize = () => {
    cssW = window.innerWidth;
    cssH = Math.max(1, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, qCfg.dprCap);
    pipeline.setDprCap(qCfg.dprCap);
    pipeline.setResolutionScale(resScale);
    pipeline.setSize(cssW, cssH);
    const sz = pipeline.backingSize;
    backingW = sz.width;
    backingH = sz.height;
    opts.overlayCanvas.width = Math.max(1, Math.round(cssW * dpr));
    opts.overlayCanvas.height = Math.max(1, Math.round(cssH * dpr));
    opts.overlayCanvas.style.width = `${cssW}px`;
    opts.overlayCanvas.style.height = `${cssH}px`;
    enterTag.resize(cssW, cssH, dpr);
    menuCam.aspect = cssW / cssH;
    menuCam.updateProjectionMatrix();
    playCam.aspect = cssW / cssH;
    playCam.updateProjectionMatrix();
  };

  const menuCam = new THREE.PerspectiveCamera(MENU_VISTA_PRESET.fov, cssW / cssH, 0.2, 140);
  const playCam = new THREE.PerspectiveCamera(COUNTRYSIDE_PRESETS.meadow.fov, cssW / cssH, 0.2, 140);
  let menuVista: MenuVistaHandle | null = null;
  let gameplayScene: THREE.Scene | null = null;

  let load1Target = 0;
  let load1Done = false;
  let load2Target = 0;
  let load2Done = false;
  let loadingHandoffTimeSec = 3.0;
  const load1Bloom: DampedState = { value: Math.min(0.18, (opts.initialElapsedSec ?? 0) * 0.2), vel: 0 };
  const load2Bloom: DampedState = { value: 0.02, vel: 0 };
  let enterFadeElapsed = -1;
  let reveal90AtSec = -1;
  let scrollTriggeredInShower = false;

  let worldTimeSec = opts.initialElapsedSec ?? 0;
  let bootWallMs = performance.now();
  let menuReadyMs = -1;
  let px = 0;
  let py = 0;
  let targetPx = 0;
  let targetPy = 0;
  let disposed = false;
  let paused = document.hidden;
  let rafId = 0;
  let lastNow = performance.now();
  let fps = 60;
  let lastFrameMs = 16;
  let fpsFrames = 0;
  let fpsAccum = 0;
  let dynAccum = 0;

  // 25 s loading watchdog
  const watchdogTimer = window.setTimeout(() => {
    if (!disposed && !load1Done && opts.watchdogModalEl) {
      pushError('Watchdog triggered after 25 s (load1Done=false).');
      opts.watchdogModalEl.classList.remove('hidden');
    }
  }, 25000);

  if (debugPerf && opts.perfOverlayEl) {
    opts.perfOverlayEl.classList.remove('hidden');
  }

  const setMenuLook = () => {
    pipeline.setBackdropScene(null);
    pipeline.setSkyPalette(MENU_VISTA_PRESET.skyBase, MENU_VISTA_PRESET.skyCloud, MENU_VISTA_PRESET.inkCloud);
    pipeline.setShadowFocus(...MENU_VISTA_PRESET.shadowFocus);
    pipeline.applyParams({
      ...DEFAULT_STYLE_PARAMS,
      sunElevationDeg: MENU_VISTA_PRESET.sunElevationDeg,
      sunAzimuthDeg: MENU_VISTA_PRESET.sunAzimuthDeg,
      cloudThreshold: MENU_VISTA_PRESET.cloudThreshold,
    });
  };

  const setGameplayLook = () => {
    const p = COUNTRYSIDE_PRESETS.meadow;
    pipeline.setBackdropScene(null);
    pipeline.setSkyPalette(p.skyBase, p.skyCloud, p.inkCloud);
    pipeline.setShadowFocus(...p.shadowFocus);
    pipeline.applyParams({
      ...DEFAULT_STYLE_PARAMS,
      sunElevationDeg: p.sunElevationDeg,
      sunAzimuthDeg: p.sunAzimuthDeg,
      cloudThreshold: p.cloudThreshold,
    });
  };

  const setCleanWhiteOutgoing = () => {
    if (outgoingCanvas.width !== 64 || outgoingCanvas.height !== 64) {
      outgoingCanvas.width = 64;
      outgoingCanvas.height = 64;
    }
    const oCtx = outgoingCanvas.getContext('2d');
    if (oCtx) {
      oCtx.fillStyle = '#ffffff';
      oCtx.fillRect(0, 0, 64, 64);
      shower.setOutgoingCanvas(outgoingCanvas);
    }
  };

  const startPreload1 = async () => {
    try {
      await fetch('/style-v1.json').catch(() => null);
      if (disposed) return;
      load1Target = 0.14;

      const atlasPromise = shower.prepareAtlasAsync(yieldToMain);
      await yieldToMain();
      if (disposed) return;

      getLeafClusterAtlas();
      load1Target = 0.28;
      await yieldToMain();
      if (disposed) return;

      getGroundDetailAtlas();
      load1Target = 0.40;
      await yieldToMain();
      if (disposed) return;

      // Lazy import MenuVistaScene
      const vistaMod = await import('./MenuVistaScene');
      if (disposed) return;
      if (!menuVista) {
        menuVista = await vistaMod.buildMenuVistaSceneChunked(
          pipeline.shared,
          cssW < 768,
          (frac) => { load1Target = 0.40 + frac * 0.34; },
          qCfg,
        );
      }
      if (disposed) return;

      await atlasPromise;
      load1Target = 0.80;
      await yieldToMain();
      if (disposed) return;

      setCleanWhiteOutgoing();
      setMenuLook();
      await pipeline.warmUpAsync(menuVista.scene, menuCam, yieldToMain);
      if (disposed) return;
      load1Target = 0.92;

      await shower.warmUp(pipeline.renderer, yieldToMain);
      if (disposed) return;

      window.clearTimeout(watchdogTimer);
      load1Target = 1.0;
      load1Done = true;
    } catch (err) {
      pushError(`Preload1: ${String(err)}`);
      load1Target = 1.0;
      load1Done = true;
    }
  };

  let load2Started = false;
  const startPreload2 = async () => {
    if (load2Started) return;
    load2Started = true;
    load2Target = 0.14;
    try {
      await yieldToMain();
      if (disposed) return;
      const gpMod = await import('./GameplayScene');
      if (disposed) return;
      if (!gameplayScene) {
        gameplayScene = gpMod.buildGameplayMeadowScene(pipeline.shared);
      }
      load2Target = 0.65;
      await yieldToMain();
      if (disposed) return;

      setGameplayLook();
      await pipeline.warmUpAsync(gameplayScene, playCam, yieldToMain);
      if (disposed) return;

      load2Target = 1.0;
      load2Done = true;
      if (fsm.state === 'MENU') setMenuLook();
    } catch (err) {
      pushError(`Preload2: ${String(err)}`);
      load2Target = 1.0;
      load2Done = true;
    }
  };

  const updateHudVisibility = (state: FlowState) => {
    const isMenu = state === 'MENU' || (state === 'FLOWER_SHOWER_A' && scrollTriggeredInShower);
    opts.menuUiEl.style.display = isMenu ? 'block' : 'none';
    if (!isMenu) enterTag.hideImmediate();
    opts.gameplayHudEl.classList.toggle('hidden', state !== 'GAMEPLAY');
    const showOverlay =
      state === 'LOADING_1' ||
      state === 'LOADING_2' ||
      ((state === 'FLOWER_SHOWER_A' || state === 'FLOWER_SHOWER_B') && fsm.stateElapsedSec < FLOW_TIMING.loadingExitGustSec) ||
      (state === 'MENU' && enterFadeElapsed >= 0);
    opts.overlayCanvas.style.display = showOverlay ? 'block' : 'none';
    opts.srStatusEl.textContent =
      state === 'LOADING_1' || state === 'LOADING_2' ? 'Loading' : state === 'MENU' ? 'Menu ready' : '';
  };

  fsm.onChange((next) => {
    if (next === 'FLOWER_SHOWER_A') {
      reveal90AtSec = -1;
      scrollTriggeredInShower = false;
      setCleanWhiteOutgoing();
      setMenuLook();
      onShowerStartAudioHook('A');
    } else if (next === 'MENU') {
      if (menuReadyMs < 0) menuReadyMs = Math.round(performance.now() - bootWallMs);
      setMenuLook();
      if (!enterTag.isActive) enterTag.rollIn();
      void startPreload2();
    } else if (next === 'LOADING_2') {
      load2Bloom.value = 0.02;
      load2Bloom.vel = 0;
    } else if (next === 'FLOWER_SHOWER_B') {
      reveal90AtSec = -1;
      scrollTriggeredInShower = false;
      setCleanWhiteOutgoing();
      setGameplayLook();
      onShowerStartAudioHook('B');
    } else if (next === 'GAMEPLAY') {
      setGameplayLook();
    }
    updateHudVisibility(next);
    updateDevMenu();
  });

  const onEnterMenu = () => {
    if (fsm.state !== 'MENU' || enterFadeElapsed >= 0) return;
    onEnterPressedAudioHook();
    enterTag.rollOut();
    enterFadeElapsed = 0;
    opts.overlayCanvas.style.display = 'block';
    void startPreload2();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === '`') {
      opts.devMenuEl.classList.toggle('hidden');
      updateDevMenu();
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && fsm.state === 'MENU' && enterFadeElapsed < 0) {
      if (enterTag.isInteractive && document.activeElement !== opts.enterButton) {
        e.preventDefault();
        onEnterMenu();
      }
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onPointerMove = (e: PointerEvent) => {
    targetPx = (e.clientX / Math.max(1, cssW) - 0.5) * 2;
    targetPy = (e.clientY / Math.max(1, cssH) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointerMove);

  const onVisibility = () => {
    paused = document.hidden;
    if (!paused) lastNow = performance.now();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('resize', resize);
  opts.backToMenuBtn.addEventListener('click', () => {
    enterFadeElapsed = -1;
    fsm.jumpTo('MENU');
  });

  const devButtons = ALL_FLOW_STATES.map((st) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dev-state-btn';
    b.textContent = st;
    b.addEventListener('click', () => {
      enterFadeElapsed = -1;
      shower.prepareAtlasSync();
      if (st === 'MENU' || st === 'FLOWER_SHOWER_A') {
        if (!menuVista) menuVista = buildMenuVistaScene(pipeline.shared, cssW < 768, qCfg);
        setMenuLook();
      }
      if (st === 'GAMEPLAY' || st === 'FLOWER_SHOWER_B') {
        if (!gameplayScene) gameplayScene = buildGameplayMeadowScene(pipeline.shared);
        load2Done = true;
        load2Target = 1;
        setGameplayLook();
      }
      if (st === 'FLOWER_SHOWER_A' || st === 'FLOWER_SHOWER_B') setCleanWhiteOutgoing();
      fsm.jumpTo(st);
    });
    opts.devMenuEl.appendChild(b);
    return { state: st, el: b };
  });
  const devReadout = document.createElement('span');
  devReadout.className = 'dev-readout';
  opts.devMenuEl.appendChild(devReadout);
  if (qs.get('dev') === '1') opts.devMenuEl.classList.remove('hidden');

  const updateDevMenu = () => {
    for (let i = 0; i < devButtons.length; i++) {
      devButtons[i].el.classList.toggle('active', devButtons[i].state === fsm.state);
    }
    devReadout.textContent = `${fsm.state} · ${fps} FPS (${qCfg.tier})`;
  };

  (window as unknown as Record<string, unknown>).__flowApp = {
    getState: () => ({
      state: fsm.state,
      stateElapsedSec: fsm.stateElapsedSec,
      load1Progress: load1Bloom.value,
      load2Progress: load2Bloom.value,
      fps,
      tier: qCfg.tier,
      resScale,
      menuReadyMs,
      perf: pipeline.getPerfStats(),
      errors: [...errorLog],
    }),
    getFramePacing: (): FramePacingStats => pacer.getStats(),
    resetFramePacing: () => pacer.reset(),
    jumpTo: (st: FlowState) => {
      enterFadeElapsed = -1;
      shower.prepareAtlasSync();
      if (!menuVista) menuVista = buildMenuVistaScene(pipeline.shared, cssW < 768, qCfg);
      if (!gameplayScene && (st === 'GAMEPLAY' || st === 'FLOWER_SHOWER_B')) {
        gameplayScene = buildGameplayMeadowScene(pipeline.shared);
      }
      if (st === 'FLOWER_SHOWER_A' || st === 'FLOWER_SHOWER_B') setCleanWhiteOutgoing();
      fsm.jumpTo(st);
    },
    pressEnter: onEnterMenu,
  };

  resize();
  pacer.reset();
  fsm.jumpTo('LOADING_1');
  if (opts.initialElapsedSec) fsm.tick(opts.initialElapsedSec);
  void startPreload1();

  const loop = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    if (paused || contextLost) return;

    const rawDtMs = now - lastNow;
    lastNow = now;
    const dt = rawDtMs > 0 ? Math.min(0.05, rawDtMs * 0.001) : 0.016;
    lastFrameMs = rawDtMs > 0 ? rawDtMs : 16;
    if (rawDtMs > 0.5) pacer.recordFrame(rawDtMs, fsm.state, now);

    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 0.45) {
      fps = Math.round(fpsFrames / fpsAccum);
      fpsFrames = 0;
      fpsAccum = 0;
      if (!opts.devMenuEl.classList.contains('hidden')) updateDevMenu();
      if (debugPerf && opts.perfOverlayEl) {
        const ps = pipeline.getPerfStats();
        opts.perfOverlayEl.textContent =
          `TIER: ${qCfg.tier.toUpperCase()} (${qCfg.source})  DPR: ${dpr.toFixed(1)}  RES: ${Math.round(resScale * 100)}%\n` +
          `FPS: ${fps}  FRAME: ${lastFrameMs.toFixed(1)} ms\n` +
          `CALLS: ${ps.drawCalls}  TRIS: ${ps.triangles}\n` +
          `EST VRAM: ${ps.estVramMB} MB  ${ps.backingW}×${ps.backingH}`;
      }
    }

    // Dynamic resolution scaling to hold >= 55 FPS during active 3D states
    if (fsm.state === 'MENU' || fsm.state === 'GAMEPLAY' || fsm.state === 'FLOWER_SHOWER_A') {
      dynAccum += dt;
      if (dynAccum >= 1.5) {
        dynAccum = 0;
        if (fps < 50 && resScale > qCfg.minResScale) {
          resScale = Math.max(qCfg.minResScale, Number((resScale - 0.1).toFixed(2)));
          resize();
        } else if (fps >= 58 && resScale < 1.0) {
          resScale = Math.min(1.0, Number((resScale + 0.1).toFixed(2)));
          resize();
        }
      }
    }

    worldTimeSec += dt;
    px += (targetPx - px) * Math.min(1, dt * 3.8);
    py += (targetPy - py) * Math.min(1, dt * 3.8);
    fsm.tick(dt);
    enterTag.update(dt, reducedMotion, cssW, cssH, dpr);

    if (!overlayCtx) return;
    const st = fsm.state;

    if (st === 'BOOT') {
      fsm.transitionTo('LOADING_1');
      return;
    }

    if (st === 'LOADING_1') {
      const timeCap = clamp01(fsm.stateElapsedSec / FLOW_TIMING.minLoadingSec);
      const desired = Math.min(load1Target, timeCap);
      criticallyDampedStep(load1Bloom, desired, 0.24, dt);

      overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLoadingScreenFrame(overlayCtx, cssW, cssH, {
        localTimeSec: fsm.stateElapsedSec,
        progress: load1Bloom.value,
        reducedMotion,
      });

      if (load1Done && fsm.stateElapsedSec >= FLOW_TIMING.minLoadingSec && load1Bloom.value >= 0.96) {
        loadingHandoffTimeSec = fsm.stateElapsedSec;
        fsm.transitionTo('FLOWER_SHOWER_A');
      }
      return;
    }

    if (st === 'FLOWER_SHOWER_A') {
      if (menuVista) {
        menuVista.update(worldTimeSec, reducedMotion);
        applyMenuCamera(menuCam, worldTimeSec, px, py, reducedMotion);
        pipeline.render(menuVista.scene, menuCam, worldTimeSec);
      }
      pipeline.renderer.setRenderTarget(null);
      const revealU = shower.render(
        pipeline.renderer,
        backingW,
        backingH,
        fsm.stateElapsedSec,
        2026,
        cssW < 768,
        reducedMotion,
        qCfg.showerCount,
      );

      // Calm transparent fade-out overlapping shower start (0.00 s blank gap!)
      if (fsm.stateElapsedSec < FLOW_TIMING.loadingExitGustSec) {
        opts.overlayCanvas.style.display = 'block';
        overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawLoadingWindExit(overlayCtx, cssW, cssH, fsm.stateElapsedSec, loadingHandoffTimeSec + fsm.stateElapsedSec, reducedMotion);
      } else {
        opts.overlayCanvas.style.display = 'none';
      }

      // Trigger mustard paper scroll roll-in ~0.8 s after reveal hits 90%!
      if (reveal90AtSec < 0 && revealU >= 0.90) reveal90AtSec = fsm.stateElapsedSec;
      if (
        reveal90AtSec >= 0 &&
        !scrollTriggeredInShower &&
        fsm.stateElapsedSec - reveal90AtSec >= FLOW_TIMING.enterScrollDelayAfter90Sec
      ) {
        scrollTriggeredInShower = true;
        opts.menuUiEl.style.display = 'block';
        enterTag.rollIn();
      }

      const dur = reducedMotion ? FLOW_TIMING.reducedCrossFadeSec : FLOW_TIMING.showerDurationSec;
      if (fsm.stateElapsedSec >= dur) {
        fsm.transitionTo('MENU');
      }
      return;
    }

    if (st === 'MENU') {
      if (menuVista) {
        menuVista.update(worldTimeSec, reducedMotion);
        applyMenuCamera(menuCam, worldTimeSec, px, py, reducedMotion);
        pipeline.render(menuVista.scene, menuCam, worldTimeSec);
      }
      if (enterFadeElapsed >= 0) {
        enterFadeElapsed += dt;
        const washU = clamp01((enterFadeElapsed - 0.18) / Math.max(0.01, FLOW_TIMING.enterCrossFadeSec - 0.18));
        const a = easeInOutSine(washU);
        overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        overlayCtx.clearRect(0, 0, cssW, cssH);
        if (a > 0.002) {
          overlayCtx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
          overlayCtx.fillRect(0, 0, cssW, cssH);
        }
        if (enterFadeElapsed >= FLOW_TIMING.enterCrossFadeSec) {
          enterFadeElapsed = -1;
          fsm.transitionTo('LOADING_2');
        }
      }
      return;
    }

    if (st === 'LOADING_2') {
      const timeCap = clamp01(fsm.stateElapsedSec / FLOW_TIMING.minLoadingSec);
      const desired = Math.min(load2Target, timeCap);
      criticallyDampedStep(load2Bloom, desired, 0.24, dt);

      overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawLoadingScreenFrame(overlayCtx, cssW, cssH, {
        localTimeSec: fsm.stateElapsedSec,
        progress: load2Bloom.value,
        reducedMotion,
      });

      if (load2Done && fsm.stateElapsedSec >= FLOW_TIMING.minLoadingSec && load2Bloom.value >= 0.96) {
        loadingHandoffTimeSec = fsm.stateElapsedSec;
        fsm.transitionTo('FLOWER_SHOWER_B');
      }
      return;
    }

    if (st === 'FLOWER_SHOWER_B') {
      if (gameplayScene) {
        const settleU = fsm.stateElapsedSec / FLOW_TIMING.showerDurationSec;
        applyGameplayCamera(playCam, worldTimeSec, settleU, reducedMotion);
        pipeline.render(gameplayScene, playCam, worldTimeSec);
      }
      pipeline.renderer.setRenderTarget(null);
      shower.render(
        pipeline.renderer,
        backingW,
        backingH,
        fsm.stateElapsedSec,
        4042,
        cssW < 768,
        reducedMotion,
        qCfg.showerCount,
      );

      if (fsm.stateElapsedSec < FLOW_TIMING.loadingExitGustSec) {
        opts.overlayCanvas.style.display = 'block';
        overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawLoadingWindExit(overlayCtx, cssW, cssH, fsm.stateElapsedSec, loadingHandoffTimeSec + fsm.stateElapsedSec, reducedMotion);
      } else {
        opts.overlayCanvas.style.display = 'none';
      }

      const dur = reducedMotion ? FLOW_TIMING.reducedCrossFadeSec : FLOW_TIMING.showerDurationSec;
      if (fsm.stateElapsedSec >= dur) {
        fsm.transitionTo('GAMEPLAY');
      }
      return;
    }

    if (gameplayScene) {
      applyGameplayCamera(playCam, worldTimeSec, 1, reducedMotion);
      pipeline.render(gameplayScene, playCam, worldTimeSec);
    }
  };

  rafId = requestAnimationFrame(loop);

  return {
    dispose() {
      disposed = true;
      window.clearTimeout(watchdogTimer);
      cancelAnimationFrame(rafId);
      window.removeEventListener('error', onErr);
      window.removeEventListener('unhandledrejection', onRej);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      opts.webglCanvas.removeEventListener('webglcontextlost', onContextLost);
      opts.webglCanvas.removeEventListener('webglcontextrestored', onContextRestored);
      shower.dispose();
      menuVista?.dispose();
      gameplayScene?.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
      pipeline.dispose();
    },
  };
}
