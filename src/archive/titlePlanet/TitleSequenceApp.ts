import * as THREE from 'three';
import { buildHeroGardener } from '../../entities/HeroGardener';
import {
  createCutPaperMaterial,
  resetObjectIds,
  type CutPaperOptions,
} from '../../render/CutPaperMaterial';
import {
  buildCountrysideScenes,
  COUNTRYSIDE_PRESETS,
} from '../../render/dioramas/CountrysideScenes';
import { type DioramaMaterialFactory } from '../../render/dioramas/dioramaHelpers';
import { getGroundDetailAtlas } from '../../render/foliage/GroundDetailAtlas';
import { getLeafClusterAtlas } from '../../render/foliage/LeafClusterAtlas';
import { DEFAULT_STYLE_PARAMS, InkPipeline, type StyleLabParams } from '../../render/InkPipeline';
import { drawEnterTagToCanvas, EnterTagController } from './EnterTag';
import { LoadingOverlay } from './LoadingOverlay';
import { createTitleBackdropScene, createTitleFlecks } from './TitleBackdrop';
import { buildTitleGlyphs } from './TitleGlyphs';
import { buildTitlePlanet } from './TitlePlanetBuilder';
import {
  clamp01,
  easeInOutCubic,
  easeOutCubic,
  enterOvershootScale,
  REDUCED_MOTION_TIMING,
  TITLE_COLORS,
  TITLE_TIMING,
} from './titleTokens';

export type SequencePhase = 'loading' | 'entering' | 'title_idle' | 'diving' | 'world';

export interface TitleSnapshotRenderer {
  captureRelSec(dstCanvas: HTMLCanvasElement, relSec: number, opts?: { boilFrame?: number; progress?: number }): void;
  dispose(): void;
}

const TITLE_SUN_ELEV = 46;
const TITLE_SUN_AZ = 326;
const MEADOW_PLANET_R = 20;
const MEADOW_CENTER_Y = -MEADOW_PLANET_R;

/** Plays a soft warm Web Audio triad chime on first user gesture (safe no-op if blocked). */
function playEnterChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    void ctx.resume();
    const now = ctx.currentTime;
    const freqs = [392.0, 493.88, 587.33, 783.99]; // G major airy chord
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.045);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.042, now + idx * 0.045 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.72);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.76);
    });
  } catch {
    // Audio optional
  }
}

/**
 * Computes responsive overhead title camera distance so the planet core spans ~56–60%
 * of viewport height cleanly on both 16:10 desktop and narrow mobile portrait viewports.
 */
function computeTitleCameraPos(aspect: number, out: THREE.Vector3): void {
  const safeAspect = Math.max(0.45, aspect);
  const portraitBoost = safeAspect < 1.0 ? 1.0 / safeAspect * 0.78 : 1.0;
  const dist = 19.2 * Math.max(1.0, Math.min(2.1, portraitBoost));
  // Mostly top-down (+Y) with gentle +Z tilt so 3D tile extrusions & shadows read crisply
  out.set(0, dist * 0.96, dist * 0.24);
}

/** Applies the exact deterministic Title Planet pose at `relSec` (wipeStart = 0). */
function applyTitleScenePose(
  relSec: number,
  idleSec: number,
  aspect: number,
  camera: THREE.PerspectiveCamera,
  planetRoot: THREE.Group,
  planetSpinGroup: THREE.Group,
  glyphs: ReturnType<typeof buildTitleGlyphs>,
  backdrop: ReturnType<typeof createTitleBackdropScene>,
  flecks: ReturnType<typeof createTitleFlecks>,
  planet: ReturnType<typeof buildTitlePlanet>,
  parallaxX: number,
  parallaxY: number,
  timing: typeof TITLE_TIMING | typeof REDUCED_MOTION_TIMING,
  reducedMotion: boolean,
): void {
  const baseCam = new THREE.Vector3();
  computeTitleCameraPos(aspect, baseCam);

  // Subtle pointer parallax on the title camera once settled
  const camParallax = relSec >= timing.planetStartSec + timing.planetDurationSec && !reducedMotion ? 1 : 0;
  camera.position.set(
    baseCam.x + parallaxX * 0.55 * camParallax,
    baseCam.y,
    baseCam.z - parallaxY * 0.40 * camParallax,
  );
  camera.lookAt(0, 0.2, 0.15);

  // Stage C: planet rises from below, scales from speck -> 1.0, spins briskly then decelerates to calm idle
  const pU = clamp01((relSec - timing.planetStartSec) / Math.max(0.01, timing.planetDurationSec));
  const pEased = easeOutCubic(pU);
  const visible = relSec >= timing.planetStartSec;
  planetRoot.visible = visible;

  const scale = visible ? 0.18 + 0.82 * pEased : 0.001;
  const riseY = visible ? -7.6 * (1 - pEased) : -12;
  const riseZ = visible ? 5.2 * (1 - pEased) : 8;
  planetRoot.scale.setScalar(scale);
  planetRoot.position.set(0, riseY, riseZ);

  // Decelerating spin (~260° sweep into rest angle) + slow idle breathing rotation
  const spinSweep = (1 - easeOutCubic(pU)) * -4.6;
  const idleDrift = reducedMotion ? 0 : Math.sin(idleSec * 0.22) * 0.12 + idleSec * 0.032;
  planetSpinGroup.rotation.y = spinSweep + idleDrift;
  planetSpinGroup.rotation.x = reducedMotion ? 0 : Math.sin(idleSec * 0.35) * 0.025;
  planet.update(idleSec);

  // Stage D: 3x3 extruded FLOWERS tiles pop in with stagger & cast cut-paper shadows onto planet
  glyphs.updateEntry(relSec, idleSec, timing, reducedMotion);

  // Swirl backdrop + parallax flecks
  backdrop.update(idleSec, parallaxX, parallaxY, aspect);
  flecks.update(idleSec, parallaxX, parallaxY);
}

/**
 * Standalone deterministic renderer used by `/golden` ("Title Planet (settled)") and
 * `/compare` (`SEQUENCE` 30 fps live recorder). Uses frozen Style Lock v1.0 pipeline!
 */
export function createTitlePlanetSnapshotRenderer(canvas: HTMLCanvasElement): TitleSnapshotRenderer {
  const pipeline = new InkPipeline(canvas, { ...DEFAULT_STYLE_PARAMS });
  const backdrop = createTitleBackdropScene();
  const titleScene = new THREE.Scene();
  const flecks = createTitleFlecks();
  const planetRoot = new THREE.Group();
  const planetSpin = new THREE.Group();

  const planet = buildTitlePlanet(pipeline.shared);
  planetSpin.add(planet.group);
  planetRoot.add(planetSpin);

  const glyphs = buildTitleGlyphs(pipeline.shared);
  planetRoot.add(glyphs.group);
  titleScene.add(planetRoot, flecks.mesh);

  const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.2, 120);

  pipeline.setBackdropScene(backdrop.scene);
  pipeline.setShadowFocus(0, 1.5, 0);
  pipeline.applyParams({
    ...DEFAULT_STYLE_PARAMS,
    sunElevationDeg: TITLE_SUN_ELEV,
    sunAzimuthDeg: TITLE_SUN_AZ,
  });
  pipeline.warmUp(titleScene, camera);

  return {
    captureRelSec(dstCanvas, relSec, opts = {}) {
      const w = dstCanvas.width;
      const h = dstCanvas.height;
      const aspect = w / Math.max(1, h);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      const ctx = dstCanvas.getContext('2d');
      if (!ctx) return;

      // Pure Stage A white screen
      if (relSec < 0) {
        const boilFrame = opts.boilFrame ?? Math.floor((relSec + 3.0) * TITLE_TIMING.boilFps);
        LoadingOverlay.renderTo(dstCanvas, {
          boilFrame,
          progress: opts.progress ?? 1,
          wipeProgress: 0,
          tiltStartDeg: TITLE_TIMING.wipeTiltStartDeg,
        });
        return;
      }

      // Render 3D Title Planet behind wipe (visible once wipe progresses or completes)
      const idleSec = Math.max(0, relSec - 0.5);
      applyTitleScenePose(
        relSec,
        idleSec,
        aspect,
        camera,
        planetRoot,
        planetSpin,
        glyphs,
        backdrop,
        flecks,
        planet,
        0,
        0,
        TITLE_TIMING,
        false,
      );
      if (relSec >= TITLE_TIMING.tilesEndSec) {
        glyphs.setSettled();
        planetSpin.rotation.y = 0;
        planetSpin.rotation.x = 0;
      }

      pipeline.renderAtBackingSize(titleScene, camera, idleSec, w, h, dstCanvas);

      // Composite Stage B wipe on top when relSec < wipeDurationSec
      const wp = clamp01(relSec / TITLE_TIMING.wipeDurationSec);
      if (wp < 0.999) {
        const wipeCanvas = document.createElement('canvas');
        wipeCanvas.width = w;
        wipeCanvas.height = h;
        LoadingOverlay.renderTo(wipeCanvas, {
          boilFrame: Math.floor((relSec + 3.0) * TITLE_TIMING.boilFps),
          progress: 1,
          wipeProgress: wp,
          tiltStartDeg: TITLE_TIMING.wipeTiltStartDeg,
        });
        // Punch transparent planet silhouette? On wipe stage, draw teal wipe underneath planet
        // so planet rises smoothly IN FRONT of the mint-teal wipe just like ref_loading.mp4!
        if (relSec >= TITLE_TIMING.planetStartSec) {
          // Composite planet frame cleanly where white is NOT present
          const wCtx = wipeCanvas.getContext('2d')!;
          const wImg = wCtx.getImageData(0, 0, w, h);
          const pImg = ctx.getImageData(0, 0, w, h);
          const wd = wImg.data;
          const pd = pImg.data;
          for (let i = 0; i < wd.length; i += 4) {
            const isTeal = wd[i + 1] > wd[i] + 25 && wd[i] < 160;
            const isPlanetPx = pd[i + 1] < pd[i] + 30 || Math.hypot(pd[i] - 109, pd[i + 1] - 202, pd[i + 2] - 187) > 38;
            if (isTeal && isPlanetPx) {
              wd[i] = pd[i];
              wd[i + 1] = pd[i + 1];
              wd[i + 2] = pd[i + 2];
              wd[i + 3] = 255;
            }
          }
          wCtx.putImageData(wImg, 0, 0);
        }
        ctx.drawImage(wipeCanvas, 0, 0);
      }

      // Composite Stage E ENTER tag
      const enterScale = enterOvershootScale(relSec, TITLE_TIMING);
      if (enterScale > 0.01) {
        drawEnterTagToCanvas(ctx, w, h, enterScale, 1);
      }
    },
    dispose() {
      planet.dispose();
      glyphs.dispose();
      flecks.dispose();
      backdrop.dispose();
      pipeline.dispose();
    },
  };
}

export interface TitleSequenceAppOptions {
  webglCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  enterButton: HTMLButtonElement;
  fallbackEl: HTMLElement;
  worldHudEl: HTMLElement;
  replayBtn: HTMLButtonElement;
  breezeVeilEl: HTMLElement;
}

export interface TitleSequenceAppHandle {
  dispose(): void;
}

export function mountTitleSequenceApp(opts: TitleSequenceAppOptions): TitleSequenceAppHandle {
  // Feature-detect WebGL2 gracefully before initializing Three.js
  const probeCanvas = document.createElement('canvas');
  const gl2 = probeCanvas.getContext('webgl2');
  if (!gl2) {
    opts.fallbackEl.classList.remove('hidden');
    opts.enterButton.style.display = 'none';
    opts.overlayCanvas.style.display = 'none';
    return { dispose() {} };
  }

  let pipeline: InkPipeline;
  try {
    resetObjectIds(10);
    pipeline = new InkPipeline(opts.webglCanvas, { ...DEFAULT_STYLE_PARAMS });
  } catch {
    opts.fallbackEl.classList.remove('hidden');
    opts.enterButton.style.display = 'none';
    opts.overlayCanvas.style.display = 'none';
    return { dispose() {} };
  }

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const timing = reducedMotion ? REDUCED_MOTION_TIMING : TITLE_TIMING;
  const overlay = new LoadingOverlay(opts.overlayCanvas);
  const titleBackdrop = createTitleBackdropScene();

  const titleScene = new THREE.Scene();
  const flecks = createTitleFlecks();
  const planetRoot = new THREE.Group();
  const planetSpin = new THREE.Group();
  const planet = buildTitlePlanet(pipeline.shared);
  planetSpin.add(planet.group);
  planetRoot.add(planetSpin);
  const glyphs = buildTitleGlyphs(pipeline.shared);
  planetRoot.add(glyphs.group);
  titleScene.add(planetRoot, flecks.mesh);

  // Build placeholder Wildflower Meadow world (reusing frozen Phase 1F CountrysideScenes + HeroGardener!)
  const worldScene = new THREE.Scene();
  const mat = ((o: CutPaperOptions): THREE.ShaderMaterial =>
    createCutPaperMaterial(o, pipeline.shared)) as DioramaMaterialFactory;
  mat.shared = pipeline.shared;
  const planetCenter = new THREE.Vector3(0, MEADOW_CENTER_Y, 0);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const surfaceNormalAt = (x: number, z: number) => new THREE.Vector3(x, MEADOW_PLANET_R, z).normalize();
  const placeIn = (parent: THREE.Group, obj: THREE.Object3D, x: number, z: number, yOffset = 0, yawRad = 0) => {
    const n = surfaceNormalAt(x, z);
    const p = n.clone().multiplyScalar(MEADOW_PLANET_R + yOffset).add(planetCenter);
    obj.position.copy(p);
    obj.quaternion.multiplyQuaternions(
      new THREE.Quaternion().setFromUnitVectors(worldUp, n),
      new THREE.Quaternion().setFromAxisAngle(worldUp, yawRad),
    );
    parent.add(obj);
    return p;
  };
  const countrysideGroups = buildCountrysideScenes({
    mat,
    shared: pipeline.shared,
    planetRadius: MEADOW_PLANET_R,
    planetCenterY: MEADOW_CENTER_Y,
    surfaceNormalAt,
    placeIn,
  });
  const meadowGroup = countrysideGroups.meadow;
  placeIn(meadowGroup, buildHeroGardener(mat), 0.0, 0.25, 0, Math.PI * 0.96);
  worldScene.add(meadowGroup);

  const titleCamera = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(1, window.innerHeight), 0.2, 120);
  const meadowPreset = COUNTRYSIDE_PRESETS.meadow;
  const worldCamera = new THREE.PerspectiveCamera(
    meadowPreset.fov,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.2,
    140,
  );

  // Set title backdrop & sun for pre-warming
  const titleParams: StyleLabParams = {
    ...DEFAULT_STYLE_PARAMS,
    sunElevationDeg: TITLE_SUN_ELEV,
    sunAzimuthDeg: TITLE_SUN_AZ,
  };
  pipeline.setBackdropScene(titleBackdrop.scene);
  pipeline.setShadowFocus(0, 1.5, 0);
  pipeline.applyParams(titleParams);

  // Real LoadingManager tracking actual asset fetches & procedural warm-up
  const manager = new THREE.LoadingManager();
  let realProgress = 0;
  let loadComplete = false;
  let totalSteps = 4;
  let doneSteps = 0;
  const markStep = () => {
    doneSteps++;
    realProgress = Math.min(1, doneSteps / totalSteps);
    if (doneSteps >= totalSteps) loadComplete = true;
  };

  manager.onProgress = (_url, loaded, total) => {
    if (total > 0) realProgress = Math.max(realProgress, (loaded / total) * 0.5);
  };

  // Start real asset & shader warm-up pipeline
  fetch('/style-v1.json')
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .finally(() => {
      markStep();
      // Build/warm procedural foliage & ground atlases
      requestAnimationFrame(() => {
        getLeafClusterAtlas();
        getGroundDetailAtlas();
        markStep();
        requestAnimationFrame(() => {
          // Pre-compile title shaders + render 1 hidden warmup pass
          pipeline.warmUp(titleScene, titleCamera);
          markStep();
          requestAnimationFrame(() => {
            // Pre-compile meadow world shaders so Stage F dive has ZERO stutter
            pipeline.setBackdropScene(null);
            pipeline.setShadowFocus(...meadowPreset.shadowFocus);
            pipeline.warmUp(worldScene, worldCamera);
            pipeline.setBackdropScene(titleBackdrop.scene);
            pipeline.setShadowFocus(0, 1.5, 0);
            markStep();
          });
        });
      });
    });

  let phase: SequencePhase = 'loading';
  let whiteElapsed = 0;
  let relSec = -1;
  let diveSec = 0;
  let idleSec = 0;
  let parallaxX = 0;
  let parallaxY = 0;
  let targetParallaxX = 0;
  let targetParallaxY = 0;
  let disposed = false;
  let rafId = 0;
  let lastNow = performance.now();

  const onEnterActivate = () => {
    if (phase !== 'title_idle' && phase !== 'entering') return;
    if (relSec < timing.enterPopSec + 0.1) return;
    playEnterChime();
    phase = 'diving';
    diveSec = 0;
    enterTag.triggerSinkOut();
  };

  const enterTag = new EnterTagController(opts.enterButton, onEnterActivate);

  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && (phase === 'title_idle' || (phase === 'entering' && relSec >= timing.enterPopSec + 0.1))) {
      e.preventDefault();
      onEnterActivate();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const onPointerMove = (e: PointerEvent) => {
    targetParallaxX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    targetParallaxY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  };
  window.addEventListener('pointermove', onPointerMove);

  const handleResize = () => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    pipeline.setSize(w, h);
    overlay.resize(w, h);
    titleCamera.aspect = w / h;
    titleCamera.updateProjectionMatrix();
    worldCamera.aspect = w / h;
    worldCamera.updateProjectionMatrix();
  };
  handleResize();
  window.addEventListener('resize', handleResize);

  const replay = () => {
    phase = 'loading';
    whiteElapsed = 0;
    relSec = -1;
    diveSec = 0;
    idleSec = 0;
    opts.worldHudEl.classList.add('hidden');
    opts.breezeVeilEl.style.opacity = '0';
    opts.overlayCanvas.style.display = 'block';
    enterTag.resetVisual();
    planetRoot.visible = false;
    pipeline.setBackdropScene(titleBackdrop.scene);
    pipeline.setShadowFocus(0, 1.5, 0);
    pipeline.applyParams(titleParams);
  };
  opts.replayBtn.addEventListener('click', replay);

  const updateWorldCamera = (tSec: number) => {
    const sway = Math.sin(tSec * 0.42);
    const swayY = Math.cos(tSec * 0.29);
    worldCamera.position.set(meadowPreset.pos[0] + sway * 0.14, meadowPreset.pos[1] + swayY * 0.04, meadowPreset.pos[2]);
    worldCamera.lookAt(meadowPreset.target[0] + sway * 0.06, meadowPreset.target[1], meadowPreset.target[2]);
    worldCamera.rotateZ(THREE.MathUtils.degToRad(meadowPreset.dutchDeg + sway * 0.6));
  };

  // Expose deterministic inspection API
  (window as unknown as Record<string, unknown>).__titleSeq = {
    getState: () => ({ phase, relSec, whiteElapsed, realProgress, loadComplete, reducedMotion }),
    seekRelSec: (target: number) => {
      if (target < 0) {
        phase = 'loading';
        relSec = target;
        opts.overlayCanvas.style.display = 'block';
        enterTag.setEnabled(false);
        enterTag.setScale(0);
      } else {
        phase = target >= timing.enterSettleSec ? 'title_idle' : 'entering';
        relSec = target;
        idleSec = Math.max(0, target);
        opts.overlayCanvas.style.display = target >= timing.wipeDurationSec ? 'none' : 'block';
        const es = enterOvershootScale(target, timing);
        enterTag.setEnabled(target >= timing.enterSettleSec - 0.1);
        enterTag.setScale(es, 1);
      }
    },
    triggerEnter: onEnterActivate,
    replay,
  };

  const loop = (now: number) => {
    if (disposed) return;
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;

    parallaxX += (targetParallaxX - parallaxX) * Math.min(1, dt * 4.5);
    parallaxY += (targetParallaxY - parallaxY) * Math.min(1, dt * 4.5);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);

    if (phase === 'loading') {
      whiteElapsed += dt;
      const boilFrame = reducedMotion ? 0 : Math.floor(whiteElapsed * TITLE_TIMING.boilFps);
      overlay.render({
        boilFrame,
        progress: realProgress,
        wipeProgress: 0,
        tiltStartDeg: reducedMotion ? 0 : TITLE_TIMING.wipeTiltStartDeg,
      });

      if (loadComplete && whiteElapsed >= timing.minWhiteSec) {
        phase = 'entering';
        relSec = 0;
        idleSec = 0;
      }
      return;
    }

    if (phase === 'entering' || phase === 'title_idle') {
      relSec += dt;
      idleSec += dt;

      // Keep 3D planet rendering smoothly behind the wipe so zero pop occurs as wipe clears
      applyTitleScenePose(
        relSec,
        idleSec,
        aspect,
        titleCamera,
        planetRoot,
        planetSpin,
        glyphs,
        titleBackdrop,
        flecks,
        planet,
        parallaxX,
        parallaxY,
        timing,
        reducedMotion,
      );
      pipeline.render(titleScene, titleCamera, idleSec);

      // Stage B wipe canvas overlay (slides out of the way in ~1.2s; transparent once complete)
      const wp = clamp01(relSec / timing.wipeDurationSec);
      if (wp < 0.999) {
        opts.overlayCanvas.style.display = 'block';
        overlay.render({
          boilFrame: reducedMotion ? 0 : Math.floor((whiteElapsed + relSec) * TITLE_TIMING.boilFps),
          progress: 1,
          wipeProgress: wp,
          tiltStartDeg: reducedMotion ? 0 : TITLE_TIMING.wipeTiltStartDeg,
        });
      } else {
        opts.overlayCanvas.style.display = 'none';
      }

      // Stage E: ENTER tag pops in with overshoot after tiles enter, then gently breathes
      const es = enterOvershootScale(relSec, timing);
      const isSettled = relSec >= timing.enterSettleSec;
      const breath = isSettled && !reducedMotion ? 1 + Math.sin((relSec - timing.enterSettleSec) * 2.2) * 0.022 : 1;
      enterTag.setEnabled(relSec >= timing.enterPopSec + 0.12);
      enterTag.setScale(es, breath);

      if (isSettled && phase === 'entering') {
        phase = 'title_idle';
      }
      return;
    }

    if (phase === 'diving') {
      diveSec += dt;
      idleSec += dt;
      const dU = clamp01(diveSec / timing.diveDurationSec);

      if (dU < 0.56) {
        // First half: tiles tumble away while camera swoops down right onto the village planet surface
        const swoop = easeInOutCubic(dU / 0.56);
        glyphs.updateDive(diveSec);
        planet.update(idleSec);
        titleBackdrop.update(idleSec, parallaxX, parallaxY, aspect);
        flecks.update(idleSec, parallaxX, parallaxY);

        const baseCam = new THREE.Vector3();
        computeTitleCameraPos(aspect, baseCam);
        titleCamera.position.lerpVectors(baseCam, new THREE.Vector3(0.4, 4.9, 1.3), swoop);
        titleCamera.lookAt(0, 0.8 + swoop * 1.4, -swoop * 0.8);
        titleCamera.fov = 42 + swoop * 36;
        titleCamera.updateProjectionMatrix();
        pipeline.render(titleScene, titleCamera, idleSec);

        // Soft mint breeze bloom bridges into the meadow sky with zero hard cut
        const veil = clamp01((dU - 0.34) / 0.22);
        opts.breezeVeilEl.style.background = TITLE_COLORS.bgTeal;
        opts.breezeVeilEl.style.opacity = String(veil * 0.88);
      } else {
        // Second half: switch seamlessly to live Wildflower Meadow descending behind HeroGardener
        const landU = easeOutCubic((dU - 0.56) / 0.44);
        pipeline.setBackdropScene(null);
        pipeline.setSkyPalette(meadowPreset.skyBase, meadowPreset.skyCloud, meadowPreset.inkCloud);
        pipeline.setShadowFocus(...meadowPreset.shadowFocus);
        pipeline.applyParams({
          ...DEFAULT_STYLE_PARAMS,
          sunElevationDeg: meadowPreset.sunElevationDeg,
          sunAzimuthDeg: meadowPreset.sunAzimuthDeg,
          cloudThreshold: meadowPreset.cloudThreshold,
        });

        worldCamera.position.set(
          meadowPreset.pos[0],
          meadowPreset.pos[1] + (1 - landU) * 5.2,
          meadowPreset.pos[2] + (1 - landU) * 4.2,
        );
        worldCamera.lookAt(
          meadowPreset.target[0],
          meadowPreset.target[1] + (1 - landU) * 1.2,
          meadowPreset.target[2],
        );
        worldCamera.fov = meadowPreset.fov + (1 - landU) * 10;
        worldCamera.updateProjectionMatrix();
        pipeline.render(worldScene, worldCamera, idleSec);

        opts.breezeVeilEl.style.opacity = String(Math.max(0, (1 - landU * 1.25) * 0.88));
      }

      if (dU >= 1) {
        phase = 'world';
        titleCamera.fov = 42;
        titleCamera.updateProjectionMatrix();
        worldCamera.fov = meadowPreset.fov;
        worldCamera.updateProjectionMatrix();
        opts.breezeVeilEl.style.opacity = '0';
        opts.worldHudEl.classList.remove('hidden');
      }
      return;
    }

    // Placeholder Wildflower Meadow world (Phase 3 will replace with full playable planet!)
    idleSec += dt;
    updateWorldCamera(idleSec);
    pipeline.render(worldScene, worldCamera, idleSec);
  };

  rafId = requestAnimationFrame(loop);

  return {
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', onPointerMove);
      opts.replayBtn.removeEventListener('click', replay);
      planet.dispose();
      glyphs.dispose();
      flecks.dispose();
      titleBackdrop.dispose();
      pipeline.dispose();
      void manager;
    },
  };
}
