import * as THREE from 'three';
import {
  buildCountrysideScenes,
  COUNTRYSIDE_PRESETS,
  type CameraPresetId,
  type CameraPresetSpec,
} from './dioramas/CountrysideScenes';
import { type DioramaMaterialFactory } from './dioramas/dioramaHelpers';
import {
  createCutPaperMaterial,
  resetObjectIds,
  type CutPaperOptions,
} from './CutPaperMaterial';
import {
  DEFAULT_STYLE_PARAMS,
  InkPipeline,
  type LiveObjectMasks,
  type StyleLabParams,
} from './InkPipeline';

export type { CameraPresetId, CameraPresetSpec, LiveObjectMasks };
export const CAMERA_PRESETS: Record<CameraPresetId, CameraPresetSpec> = COUNTRYSIDE_PRESETS;

export interface StyleLabViewport {
  setSize(width: number, height: number): void;
  setFov(fovDeg: number): void;
  setDutchDeg(deg: number): void;
  setCameraPreset(preset: CameraPresetId): CameraPresetSpec;
  getCameraPreset(): CameraPresetId;
  setParams(partial: Partial<StyleLabParams>): void;
  getParams(): StyleLabParams;
  setSwayPaused(paused: boolean): void;
  captureLiveToCanvas(dstCanvas: HTMLCanvasElement): void;
  captureLiveWithMasks(dstCanvas: HTMLCanvasElement): LiveObjectMasks;
  captureLiveAtTime(dstCanvas: HTMLCanvasElement, timeSec: number): void;
  captureLiveAtTimeWithMasks(dstCanvas: HTMLCanvasElement, timeSec: number): LiveObjectMasks;
  dispose(): void;
  readonly stats: {
    fps: number;
    width: number;
    height: number;
    rendererLabel: string;
  };
}

/** Tight sphere radius gives unmistakable curved horizon drop & organic countryside arc. */
const LAB_PLANET_R = 20;
const LAB_CENTER_Y = -LAB_PLANET_R;

export function createStyleLabScene(canvas: HTMLCanvasElement): StyleLabViewport {
  resetObjectIds(10);
  const params: StyleLabParams = { ...DEFAULT_STYLE_PARAMS };
  const pipeline = new InkPipeline(canvas, params);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(CAMERA_PRESETS.meadow.fov, 16 / 10, 0.2, 140);

  const mat = ((opts: CutPaperOptions): THREE.ShaderMaterial =>
    createCutPaperMaterial(opts, pipeline.shared)) as DioramaMaterialFactory;
  mat.shared = pipeline.shared;

  const planetCenter = new THREE.Vector3(0, LAB_CENTER_Y, 0);
  const worldUp = new THREE.Vector3(0, 1, 0);

  const surfaceNormalAt = (x: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, LAB_PLANET_R, z).normalize();

  const placeIn = (
    parent: THREE.Group,
    obj: THREE.Object3D,
    x: number,
    z: number,
    yOffset = 0,
    yawRad = 0,
  ): THREE.Vector3 => {
    const n = surfaceNormalAt(x, z);
    const p = n.clone().multiplyScalar(LAB_PLANET_R + yOffset).add(planetCenter);
    obj.position.copy(p);
    const tiltQ = new THREE.Quaternion().setFromUnitVectors(worldUp, n);
    const yawQ = new THREE.Quaternion().setFromAxisAngle(worldUp, yawRad);
    obj.quaternion.multiplyQuaternions(tiltQ, yawQ);
    parent.add(obj);
    return p;
  };

  const groups = buildCountrysideScenes({
    mat,
    shared: pipeline.shared,
    planetRadius: LAB_PLANET_R,
    planetCenterY: LAB_CENTER_Y,
    surfaceNormalAt,
    placeIn,
  });

  Object.values(groups).forEach((gr) => scene.add(gr));

  let activeId: CameraPresetId = 'meadow';
  let activePreset: CameraPresetSpec = CAMERA_PRESETS.meadow;
  let customFov = activePreset.fov;
  let customDutchDeg = activePreset.dutchDeg;
  let swayPaused = false;
  let elapsed = 0;
  let lastTime = performance.now();
  let frameCount = 0;
  let fpsAccum = 0;
  let fps = 60;
  let rafId = 0;

  const setCameraPreset = (id: CameraPresetId): CameraPresetSpec => {
    const safeId: CameraPresetId = CAMERA_PRESETS[id] ? id : 'meadow';
    activeId = safeId;
    activePreset = CAMERA_PRESETS[safeId];

    for (const [k, gr] of Object.entries(groups)) {
      gr.visible = k === safeId;
    }

    customFov = activePreset.fov;
    customDutchDeg = activePreset.dutchDeg;
    camera.fov = customFov;
    camera.updateProjectionMatrix();

    params.sunElevationDeg = activePreset.sunElevationDeg;
    params.sunAzimuthDeg = activePreset.sunAzimuthDeg;
    params.cloudThreshold = activePreset.cloudThreshold;
    pipeline.setSkyPalette(
      activePreset.skyBase,
      activePreset.skyCloud,
      activePreset.inkCloud,
    );
    pipeline.setShadowFocus(
      activePreset.shadowFocus[0],
      activePreset.shadowFocus[1],
      activePreset.shadowFocus[2],
    );
    pipeline.applyParams(params);
    return { ...activePreset };
  };

  setCameraPreset('meadow');

  const applyCameraAtTime = (timeSec: number): void => {
    const sway = Math.sin(timeSec * 0.42);
    const swayY = Math.cos(timeSec * 0.29);
    const [px, py, pz] = activePreset.pos;
    const [tx, ty, tz] = activePreset.target;

    camera.position.set(px + sway * 0.14, py + swayY * 0.04, pz);
    camera.lookAt(tx + sway * 0.06, ty, tz);
    camera.rotateZ(THREE.MathUtils.degToRad(customDutchDeg + sway * 0.7));
  };

  const loop = (now: number): void => {
    rafId = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    frameCount++;
    fpsAccum += dt;
    if (fpsAccum >= 0.45) {
      fps = Math.round(frameCount / fpsAccum);
      frameCount = 0;
      fpsAccum = 0;
    }

    if (!swayPaused) elapsed += dt;

    applyCameraAtTime(elapsed);
    pipeline.render(scene, camera, elapsed);
  };

  const rect = canvas.getBoundingClientRect();
  pipeline.setSize(rect.width || 800, rect.height || 500);
  camera.aspect = (rect.width || 800) / Math.max(1, rect.height || 500);
  camera.updateProjectionMatrix();
  rafId = requestAnimationFrame(loop);

  return {
    setSize(w: number, h: number) {
      pipeline.setSize(w, h);
      camera.aspect = Math.max(1, w) / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    setFov(fovDeg: number) {
      customFov = fovDeg;
      camera.fov = fovDeg;
      camera.updateProjectionMatrix();
    },
    setDutchDeg(deg: number) {
      customDutchDeg = deg;
    },
    setCameraPreset,
    getCameraPreset() {
      return activeId;
    },
    setParams(partial: Partial<StyleLabParams>) {
      Object.assign(params, partial);
      pipeline.applyParams(params);
    },
    getParams() {
      return { ...params };
    },
    setSwayPaused(paused: boolean) {
      swayPaused = paused;
    },
    captureLiveToCanvas(dstCanvas: HTMLCanvasElement) {
      pipeline.renderAtBackingSize(scene, camera, elapsed, dstCanvas.width, dstCanvas.height, dstCanvas);
    },
    captureLiveWithMasks(dstCanvas: HTMLCanvasElement): LiveObjectMasks {
      return pipeline.renderAtBackingSizeWithMasks(scene, camera, elapsed, dstCanvas.width, dstCanvas.height, dstCanvas);
    },
    captureLiveAtTime(dstCanvas: HTMLCanvasElement, timeSec: number) {
      const prevFov = camera.fov;
      applyCameraAtTime(timeSec);
      pipeline.renderAtBackingSize(scene, camera, timeSec, dstCanvas.width, dstCanvas.height, dstCanvas);
      camera.fov = prevFov;
      applyCameraAtTime(elapsed);
    },
    captureLiveAtTimeWithMasks(dstCanvas: HTMLCanvasElement, timeSec: number): LiveObjectMasks {
      const prevFov = camera.fov;
      applyCameraAtTime(timeSec);
      const masks = pipeline.renderAtBackingSizeWithMasks(scene, camera, timeSec, dstCanvas.width, dstCanvas.height, dstCanvas);
      camera.fov = prevFov;
      applyCameraAtTime(elapsed);
      return masks;
    },
    dispose() {
      cancelAnimationFrame(rafId);
      Object.values(groups).forEach((gr) => scene.remove(gr));
      pipeline.dispose();
    },
    get stats() {
      const sz = pipeline.backingSize;
      return { fps, width: sz.width, height: sz.height, rendererLabel: pipeline.rendererLabel };
    },
  };
}
