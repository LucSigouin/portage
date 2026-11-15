/**
 * What the ground wears, and what stands on a place.
 *
 * The ground itself is drawn as tiles (ground.ts), every vertex at the rules engine's `terrainHeight`.
 * This file says what those tiles wear in today's world (`groundCover`): B2's terrain shader draws the
 * rock, moss and sand from the preset of the island a point belongs to, and the valley's green on the walls.
 * It is the one place the ground's drawing still knows of islands and a valley. The lake country replaces
 * `groundCover` and nothing else here (stages 3 and 4 of the map plan).
 *
 * A place also has its dressing (world/dressing.ts), and watches the eye for it: the small dressing and
 * the landmarks' strokes are only drawn from near by (world/distance.ts).
 *
 * `buildIslandTerrain` is one island's ground as a mesh of its own. The game no longer draws it: the
 * asset viewer does, to stand one island alone in a room.
 */
import * as THREE from 'three';
import { ISLANDS, TUNING, VALLEY_NORTH_SHORE_Z, VALLEY_SOUTH_SHORE_Z, spotPosition } from '../data/index.ts';
import type { IslandDefinition, LandmarkKind } from '../data/index.ts';
import { terrainHeight, valleyHalfWidth } from '../sim/index.ts';
import { terrainMaterialFor } from './b2/palette.js';
import { FITTED_KINDS, landmarkGeometryAt } from './landmarks.ts';
import { PRESETS, presetIdFor } from './presets.ts';
import type { PresetId } from './presets.ts';
import type { GroundCover } from './ground.ts';
import { CLOSE_DRESSING, FINE_GROUND, FINE_LANDMARKS, clearDistance, eyeHook, watchDistance, within } from './world/distance.ts';
import type { Watcher } from './world/distance.ts';
import { disposeDressing, dressIsland } from './world/dressing.ts';

/** Metres between terrain vertices on an island. The sim's ground is smooth: the detail is drawn by the shader. */
const ISLAND_CELL = 3;
/** The same from far off, where a 3 m cell is a pixel or two. */
const FAR_ISLAND_CELL = 7;
/** Ground deeper than this is under opaque water and is not built. */
const DEEPEST_DRAWN = -1.6;
/** Islands are meshed this far past their shoreline, in radii: where the shelf passes `DEEPEST_DRAWN`. */
const SHELF_DRAWN = 0.24;

const materials = new Map<PresetId, THREE.ShaderMaterial>();

export function terrainMaterial(presetId: PresetId): THREE.ShaderMaterial {
  let material = materials.get(presetId);
  if (!material) {
    material = terrainMaterialFor(PRESETS[presetId].terrain);
    materials.set(presetId, material);
  }
  return material;
}

export function disposeTerrainMaterials(): void {
  for (const material of materials.values()) material.dispose();
  materials.clear();
  clearDistance();
  disposeDressing();
}

/**
 * What an island does as the eye moves: shows its small dressing only from near by, and gives each
 * landmark standing on it (the ground mesh's siblings) every stroke from near by, its outline from far off.
 */
export function islandWatcher(island: IslandDefinition, ground: THREE.Object3D, close: THREE.Object3D): Watcher {
  const reach = Math.max(island.radiusX, island.radiusZ);
  let fine = true;
  let fineGround = true;
  let fitted = false;
  return (eye) => {
    // Once: a landmark of a kind drawn to fit its own ground gets its own drawing, by the spot it stands on.
    if (!fitted) {
      fitted = true;
      for (const sibling of ground.parent?.children ?? []) {
        const kind = sibling instanceof THREE.Mesh ? (sibling.geometry.userData.landmark as LandmarkKind | undefined) : undefined;
        if (!(sibling instanceof THREE.Mesh) || !kind || !FITTED_KINDS.has(kind)) continue;
        const own = island.landmarks.find((landmark) => {
          const spot = spotPosition(island, landmark.spot);
          return landmark.kind === kind && Math.hypot(spot.x - sibling.position.x, spot.z - sibling.position.z) < 0.5;
        });
        if (own) sibling.geometry = landmarkGeometryAt(island, own);
      }
    }
    const distance = Math.max(0, Math.hypot(island.center.x - eye.x, island.center.z - eye.z) - reach);
    close.visible = within(close.visible, distance, CLOSE_DRESSING);
    fineGround = within(fineGround, distance, FINE_GROUND);
    const detail = ground.userData.detail as { fine: THREE.BufferGeometry; coarse: THREE.BufferGeometry } | undefined;
    if (detail && ground instanceof THREE.Mesh) ground.geometry = fineGround ? detail.fine : detail.coarse;
    fine = within(fine, distance, FINE_LANDMARKS);
    for (const sibling of ground.parent?.children ?? []) {
      if (!(sibling instanceof THREE.Mesh)) continue;
      const { far, full } = sibling.geometry.userData as { far?: THREE.BufferGeometry; full?: THREE.BufferGeometry };
      if (fine && full) sibling.geometry = full;
      else if (!fine && far) sibling.geometry = far;
    }
  };
}

const smoothstep = (edge0: number, edge1: number, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return share * share * (3 - 2 * share);
};

/**
 * A height field over a grid of (x, z) points. `beachAt` gives the share of
 * sand (0 to 1) the terrain shader reads from the vertex colour.
 */
function heightField(
  countU: number,
  countV: number,
  pointAt: (indexU: number, indexV: number) => { x: number; z: number },
  beachAt: (x: number, z: number) => number,
  material: THREE.Material,
): THREE.Mesh {
  const row = countU + 1;
  const total = row * (countV + 1);
  const positions = new Float32Array(total * 3);
  const colours = new Float32Array(total * 3);
  for (let indexV = 0, vertex = 0; indexV <= countV; indexV += 1) {
    for (let indexU = 0; indexU <= countU; indexU += 1, vertex += 1) {
      const { x, z } = pointAt(indexU, indexV);
      positions[vertex * 3] = x;
      positions[vertex * 3 + 1] = terrainHeight(x, z);
      positions[vertex * 3 + 2] = z;
      colours[vertex * 3] = beachAt(x, z);
    }
  }
  const indices: number[] = [];
  for (let indexV = 0; indexV < countV; indexV += 1) {
    for (let indexU = 0; indexU < countU; indexU += 1) {
      const corner = indexV * row + indexU;
      const right = corner + 1;
      const below = corner + row;
      const across = below + 1;
      const deep = (vertex: number): boolean => positions[vertex * 3 + 1] < DEEPEST_DRAWN;
      if (deep(corner) && deep(right) && deep(below) && deep(across)) continue;
      indices.push(corner, below, right, right, below, across);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colours, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.matrixAutoUpdate = false;
  // After the trees and props that stand on it, so the costly ground is not painted under them.
  mesh.renderOrder = 3;
  return mesh;
}

/** One island's ground at a cell size, with sand round its landing. */
function islandGround(island: IslandDefinition, cell: number): THREE.Mesh {
  const presetId = presetIdFor(island);
  const reach = 1 + Math.min(SHELF_DRAWN, TUNING.world.shelfWidth);
  const extentU = island.radiusX * reach;
  const extentV = island.radiusZ * reach;
  const countU = Math.min(220, Math.ceil((extentU * 2) / cell));
  const countV = Math.min(220, Math.ceil((extentV * 2) / cell));
  const cosine = Math.cos(island.rotation);
  const sine = Math.sin(island.rotation);
  const landing = spotPosition(island, island.landing);
  const beachRadius = PRESETS[presetId].beachRadius;
  return heightField(
    countU,
    countV,
    (indexU, indexV) => {
      const along = -extentU + (indexU / countU) * extentU * 2;
      const across = -extentV + (indexV / countV) * extentV * 2;
      return { x: island.center.x + along * cosine - across * sine, z: island.center.z + along * sine + across * cosine };
    },
    (x, z) => smoothstep(beachRadius, beachRadius * 0.45, Math.hypot(x - landing.x, z - landing.z)),
    terrainMaterial(presetId),
  );
}

/**
 * One island's ground. It carries a coarse copy of itself for far off (`userData.detail`), its dressing
 * as children, and it watches the eye for all three.
 */
export function buildIslandTerrain(island: IslandDefinition): THREE.Mesh {
  const ground = islandGround(island, ISLAND_CELL);
  ground.userData.detail = { fine: ground.geometry, coarse: islandGround(island, FAR_ISLAND_CELL).geometry };
  const dressing = dressIsland(island);
  ground.add(dressing.always, dressing.close);
  ground.userData.dressing = dressing.counts;
  eyeHook(ground);
  watchDistance(islandWatcher(island, ground, dressing.close));
  return ground;
}

/**
 * One place's dressing and its watcher, with no ground of its own: the tiles are the ground.
 * The holder stands where the island's ground mesh stood, among the place's landmarks, so the watcher finds them.
 */
export function buildIslandDressing(island: IslandDefinition): THREE.Group {
  const holder = new THREE.Group();
  holder.matrixAutoUpdate = false;
  const dressing = dressIsland(island);
  holder.add(dressing.always, dressing.close);
  holder.userData.dressing = dressing.counts;
  watchDistance(islandWatcher(island, holder, dressing.close));
  return holder;
}

// --- What the tiles wear, in the world of islands in a valley -----------------

/** The valley walls are drawn this far past their shoreline, metres: to the height of their forest. Above that, B2's painted ridges carry on into the mist. */
const WALL_DRAWN = 62;

const COVERED = ISLANDS.map((island) => {
  const presetId = presetIdFor(island);
  return {
    island,
    presetId,
    cosine: Math.cos(island.rotation),
    sine: Math.sin(island.rotation),
    landing: spotPosition(island, island.landing),
    beachRadius: PRESETS[presetId].beachRadius,
    /** No point of the island or its shelf is farther from its centre than this. */
    reach: Math.max(island.radiusX, island.radiusZ) * (1 + TUNING.world.shelfWidth),
  };
});

/** The island whose dome or shelf a point lies on: the nearest, in its own radii. */
function coveredBy(x: number, z: number): (typeof COVERED)[number] | null {
  let best: (typeof COVERED)[number] | null = null;
  let bestDistance = (1 + TUNING.world.shelfWidth) ** 2;
  for (const covered of COVERED) {
    const offsetX = x - covered.island.center.x;
    const offsetZ = z - covered.island.center.z;
    if (Math.abs(offsetX) > covered.reach || Math.abs(offsetZ) > covered.reach) continue;
    const along = (offsetX * covered.cosine + offsetZ * covered.sine) / covered.island.radiusX;
    const across = (-offsetX * covered.sine + offsetZ * covered.cosine) / covered.island.radiusZ;
    const distance = along * along + across * across;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = covered;
    }
  }
  return best;
}

/**
 * Today's cover: an island's own preset on its dome and shelf with sand round its landing, the valley's
 * green on the walls as high as their forest, nothing above that.
 */
export const groundCover: GroundCover = {
  coverAt(x, z) {
    const covered = coveredBy(x, z);
    if (covered) return covered.presetId;
    const pastShore = Math.max(Math.abs(x) - valleyHalfWidth(z), z - VALLEY_SOUTH_SHORE_Z, VALLEY_NORTH_SHORE_Z - z);
    return pastShore > WALL_DRAWN ? null : 'valley';
  },
  sandAt(x, z) {
    const covered = coveredBy(x, z);
    return covered ? smoothstep(covered.beachRadius, covered.beachRadius * 0.45, Math.hypot(x - covered.landing.x, z - covered.landing.z)) : 0;
  },
  material: (cover) => terrainMaterial(cover as PresetId),
};
