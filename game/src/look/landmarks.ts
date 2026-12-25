import { inkMaterial } from './b2/palette.js';
import { betaLandmark, betaLandmarkInk } from '../beta/landmarks.ts';
/**
 * Landmarks: the big things that name an island. Each kind is one mesh in
 * B2's hand, built round the origin (ground at y = 0, front toward -z) and
 * placed by the island table. The drawings live in `world/`: the wild
 * country's in `wilds.ts`, the camp things and older kinds by region in
 * `shallows.ts`, `reach.ts`, `narrows.ts`.
 *
 * Every kind is built twice: with every stroke, and as its outline alone for
 * far off. `world/distance.ts` swaps a landmark between the two.
 * To replace one, call `registerLandmark(kind, build)` before the world view mounts.
 */
import * as THREE from 'three';
import type { IslandDefinition, LandmarkDefinition, LandmarkKind } from '../data/index.ts';
import { places } from './art/places/index.js';
import { Builder } from './b2/geo.js';
import { onSite, siteAt } from './world/kit.ts';
import type { LandmarkBuilder } from './world/kit.ts';
import { NARROWS } from './world/narrows.ts';
import { REACH } from './world/reach.ts';
import { SHALLOWS, fireRing } from './world/shallows.ts';
import { NEW_KINDS, WILDS } from './world/wilds.ts';

export type { LandmarkBuilder } from './world/kit.ts';

/** Each kind is drawn in one file; the kept ids redrawn for the lore (the cabin roof as the hunt shack, the radio tower as the Cairn...) are in `wilds.ts` alone. */
const BUILDERS = { ...SHALLOWS, ...REACH, ...NARROWS, ...WILDS } as Record<LandmarkKind, LandmarkBuilder>;

// Original low-poly silhouettes still form the distant shoreline.
const drawings = { ...places };
export { NEW_KINDS };

/**
 * How tall each landmark stands, metres. The Beacon's light hangs 1.2 m above the radio tower's: the radio tower is the
 * Cairn now (1.9 m), so the light is the signal fire's, over the wood stacked on the landmark's own spot.
 */
export const LANDMARK_HEIGHT: Partial<Record<LandmarkKind, number>> = { radio_tower: 1.9, steeple: 3.4, fire_tower: 26.5, crane_arm: 8.6 };

/** Replace how a landmark is drawn. `build` is called twice: with `detail` true for the near mesh, false for the far one. */
export function registerLandmark(kind: LandmarkKind, build: LandmarkBuilder): void {
  BUILDERS[kind] = build;
  delete drawings[kind];
  const built = geometries.get(kind);
  if (built) {
    (built.userData.far as THREE.BufferGeometry).dispose();
    built.dispose();
  }
  geometries.delete(kind);
}

export function landmarkInk(kind?: LandmarkKind) {
  return kind && import.meta.env?.MODE === 'beta' ? betaLandmarkInk(kind) : inkMaterial;
}

const geometries = new Map<LandmarkKind, THREE.BufferGeometry>();

function build(kind: LandmarkKind, detail: boolean): THREE.BufferGeometry {
  if (detail && import.meta.env?.MODE === 'beta') {
    const near = betaLandmark(kind);
    if (near) return near;
  }
  const drawing = drawings[kind];
  if (detail && drawing) return drawing();
  const builder = new Builder(1200 + Object.keys(BUILDERS).indexOf(kind));
  BUILDERS[kind](builder, detail);
  return builder.geometry();
}

/**
 * The shared geometry of a landmark kind, with every stroke. Its far version
 * (the outline only) rides on it as `userData.far`, and points back with
 * `userData.full`.
 */
export function landmarkGeometry(kind: LandmarkKind): THREE.BufferGeometry {
  let geometry = geometries.get(kind);
  if (!geometry) {
    geometry = build(kind, true);
    const far = build(kind, false);
    geometry.userData = { landmark: kind, far };
    far.userData = { landmark: kind, full: geometry };
    geometries.set(kind, geometry);
  }
  return geometry;
}

/**
 * Kinds the island table has more than once that are drawn to fit each one's own ground. A dock is the depot's
 * skids where a tool shed stands by it and a plain dock elsewhere, each run down its own bank.
 */
export const FITTED_KINDS: ReadonlySet<LandmarkKind> = new Set<LandmarkKind>(['dock']);

const fitted = new Map<LandmarkDefinition, THREE.BufferGeometry>();

/**
 * The drawing of one landmark of the island table. For most kinds it is the kind's shared geometry. For a fitted
 * kind it is that landmark's own, built on its own site, with its own far outline. The world view hands every
 * landmark the shared one: the island's watcher (terrain.ts) swaps these in the first time it runs.
 */
export function landmarkGeometryAt(island: IslandDefinition, landmark: LandmarkDefinition): THREE.BufferGeometry {
  if (!FITTED_KINDS.has(landmark.kind)) return landmarkGeometry(landmark.kind);
  let geometry = fitted.get(landmark);
  if (!geometry) {
    const [full, far] = onSite(landmark.kind, siteAt(island, landmark), () => [build(landmark.kind, true), build(landmark.kind, false)]);
    full.userData = { landmark: landmark.kind, far };
    far.userData = { landmark: landmark.kind, full };
    fitted.set(landmark, full);
    geometry = full;
  }
  return geometry;
}

/** The far version of a landmark kind: its outline, a fraction of the triangles. */
export function landmarkFarGeometry(kind: LandmarkKind): THREE.BufferGeometry {
  return landmarkGeometry(kind).userData.far as THREE.BufferGeometry;
}

export function disposeLandmarks(): void {
  for (const geometry of geometries.values()) {
    (geometry.userData.far as THREE.BufferGeometry).dispose();
    geometry.dispose();
  }
  geometries.clear();
  for (const geometry of fitted.values()) {
    (geometry.userData.far as THREE.BufferGeometry).dispose();
    geometry.dispose();
  }
  fitted.clear();
}

export const LANDMARK_KINDS = Object.keys(BUILDERS) as LandmarkKind[];
export { fireRing };
