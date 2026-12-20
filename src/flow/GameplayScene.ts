import * as THREE from 'three';
import { buildHeroGardener } from '../entities/HeroGardener';
import {
  createCutPaperMaterial,
  type CutPaperOptions,
  type SharedShadowUniforms,
} from '../render/CutPaperMaterial';
import { buildCountrysideScenes } from '../render/dioramas/CountrysideScenes';
import { type DioramaMaterialFactory } from '../render/dioramas/dioramaHelpers';

const MEADOW_PLANET_R = 20;
const MEADOW_CENTER_Y = -MEADOW_PLANET_R;

/**
 * Code-split Gameplay Meadow scene builder (loaded lazily only when MENU opens).
 */
export function buildGameplayMeadowScene(shared: SharedShadowUniforms): THREE.Scene {
  const scene = new THREE.Scene();
  const mat = ((o: CutPaperOptions): THREE.ShaderMaterial =>
    createCutPaperMaterial(o, shared)) as DioramaMaterialFactory;
  mat.shared = shared;
  const planetCenter = new THREE.Vector3(0, MEADOW_CENTER_Y, 0);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const surfaceNormalAt = (x: number, z: number) =>
    new THREE.Vector3(x, MEADOW_PLANET_R, z).normalize();
  const placeIn = (
    parent: THREE.Group,
    obj: THREE.Object3D,
    x: number,
    z: number,
    yOffset = 0,
    yawRad = 0,
  ) => {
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
  const groups = buildCountrysideScenes({
    mat,
    shared,
    planetRadius: MEADOW_PLANET_R,
    planetCenterY: MEADOW_CENTER_Y,
    surfaceNormalAt,
    placeIn,
  });
  const meadow = groups.meadow;
  placeIn(meadow, buildHeroGardener(mat), 0.0, 0.25, 0, Math.PI * 0.96);
  scene.add(meadow);
  return scene;
}
