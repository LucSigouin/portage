/**
 * What the ground wears, and what stands on a place.
 *
 * The ground itself is drawn as tiles (ground.ts), every vertex at the rules engine's `terrainHeight`.
 * This file says what those tiles wear (`groundCover`): one cover for the whole lake country, with the
 * shares of sand, marsh and rock read from the map and blended by B2's terrain shader.
 *
 * A place also has its dressing (world/dressing.ts), and watches the eye for it: the small dressing and
 * the landmarks' strokes are only drawn from near by (world/distance.ts).
 *
 * `buildIslandTerrain` is one island's ground as a mesh of its own. The game no longer draws it: the
 * asset viewer does, to stand one island alone in a room.
 */
import * as THREE from 'three';
import { ISLANDS, TUNING, spotPosition } from '../data/index.ts';
import { COUNTRY } from '../data/country.ts';
import type { IslandDefinition, IslandId, LandmarkKind } from '../data/index.ts';
import { terrainHeight } from '../sim/index.ts';
import { placeAt, placeLanding, shoreGap } from '../sim/country.ts';
import { lakeNoise } from '../sim/lakes.ts';
import { terrainMaterialFor } from './b2/palette.js';
import { FITTED_KINDS, landmarkGeometryAt } from './landmarks.ts';
import { COUNTRY_TERRAIN, PRESETS, presetIdFor } from './presets.ts';
import { SHORE_FOREST_BAND } from './props.ts';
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

let countryMaterial: THREE.ShaderMaterial | null = null;

export function disposeTerrainMaterials(): void {
  for (const material of materials.values()) material.dispose();
  materials.clear();
  countryMaterial?.dispose();
  countryMaterial = null;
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

// --- What the tiles wear, on the lake country -----------------------------------

/** Sand lies from the waterline this far inland where a beach is (metres), fading out over the last half. */
const BEACH_METRES = 9;
/** The marsh's own reach from the shore in the lake data (`isMarsh`), and the noise line it is cut on. */
const MARSH_METRES = 42;
const MARSH_LINE = 0.34;
/** The step the ground's steepness is read at, metres, whatever a tile's cell is. */
const LEVEL_STEP = 6;

const LANDINGS = ISLANDS.map((island) => ({ shore: placeLanding(island.id).shore, radius: PRESETS[presetIdFor(island)].beachRadius }));

/** Local washes over the lake country's green. In order: dry leaves,
 * exposed gravel, damp peat, charcoal. They blend continuously into the
 * surrounding forest. The fine and coarse tiles share the same map. */
const SOIL: Record<IslandId, readonly [number, number, number, number]> = {
  home_knoll:       [.43, .07, .14, 0],
  cabin_roofs:      [.57, .27, .27, 0],
  birch_islet:      [1, .06, .10, 0],
  orchard_hill:     [.83, 0, .08, 0],
  the_boathouse:    [.22, .48, .48, 0],
  supper_rock:      [.40, .70, .13, 0],
  heron_marsh:      [.26, 0, 1, 0],
  silo_twins:       [.72, .21, .36, 0],
  blue_burn:        [.23, .28, .19, 1],
  steeple_rock:     [.57, .47, .05, 0],
  pylon_line:       [.26, .68, .13, .31],
  scrapyard_bar:    [.28, .89, .13, .46],
  truss_bridge:     [.18, .91, .40, .15],
  boom_bay:         [.60, .31, .55, .08],
  dam_crest:        [.18, 1, .11, 0],
  otter_rock:       [.18, .36, .73, 0],
  quarry_face:      [.18, 1, .12, .07],
  fire_tower_ridge: [.24, .63, .43, 0],
  plane_bay:        [.36, .30, .52, .23],
  fogbound:         [.12, .35, .86, 0],
  wolf_sand:        [.61, .36, .19, 0],
  leaning_pine:     [.29, .60, .57, 0],
  dads_lean_to:     [.32, .28, .55, 0],
  the_beacon:       [.11, 1, .15, .08],
  whistle_rock:     [.34, .91, .17, 0],
};

const soils = ISLANDS.map(({ id, center, radiusX, radiusZ }) => ({
  ...center, pigment: SOIL[id], radius: Math.max(radiusX, radiusZ) + 40,
}));

/** One normalised byte per pigment. Work only on islands touching this
 * tile. Away from shore the shader takes the material's zero default. */
export function soilWashes(positions: Float32Array): Uint8Array | null {
  const last = positions.length - 3;
  let weights: Uint8Array | null = null;
  for (const { x, z, radius, pigment } of soils) {
    if (x + radius < positions[0] || x - radius > positions[last]
      || z + radius < positions[2] || z - radius > positions[last + 2]) continue;
    weights ??= new Uint8Array(positions.length / 3 * 4);
    for (let i = 0, j = 0; i <= last; i += 3, j += 4) {
      const dx = positions[i] - x, dz = positions[i + 2] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      const strength = 255 * smoothstep(radius, radius - 34, Math.sqrt(d2));
      for (let k = 0; k < 4; k++) weights[j + k] = Math.max(weights[j + k], Math.round(strength * pigment[k]));
    }
  }
  return weights;
}

/** Metres from the shore where the ground is all canopy: it darkens from the shore forest's inland edge to here. */
export const CANOPY_FULL_METRES = 110;

/**
 * The lake country's cover: one material for every bit of ground, and three shares the shader blends
 * (sand at the water, marsh where the lake data says, rock where the ground is steep). Nothing is chosen
 * square by square, so no cover ends on a staircase, and each share is read from the place on the map,
 * so a patch does not move when a tile swaps its fine and coarse drawing.
 */
export const groundCover: GroundCover = {
  coverAt: () => 'country',
  sandAt(x, z) {
    const gap = shoreGap(x, z);
    // A beach on about half the shores (the rest is rock or green to the water), and always at a place's landing.
    const beach = smoothstep(0.42, 0.52, lakeNoise(x, z, 140, COUNTRY.seed + 57)) * smoothstep(BEACH_METRES, BEACH_METRES / 2, gap);
    let landing = 0;
    for (const { shore, radius } of LANDINGS) {
      const offsetX = x - shore.x;
      const offsetZ = z - shore.z;
      if (Math.abs(offsetX) > radius || Math.abs(offsetZ) > radius) continue;
      landing = Math.max(landing, smoothstep(radius, radius * 0.45, Math.hypot(offsetX, offsetZ)));
    }
    return Math.max(beach, landing);
  },
  marshAt(x, z) {
    const gap = shoreGap(x, z);
    if (gap > MARSH_METRES || gap < -8) return 0;
    // A half at the lake data's own line, so the drawn marsh ends where `isMarsh` does.
    return smoothstep(MARSH_LINE - 0.04, MARSH_LINE + 0.04, lakeNoise(x, z, 170, COUNTRY.seed + 31)) * smoothstep(MARSH_METRES, MARSH_METRES - 10, gap);
  },
  canopyAt(x, z) {
    const gap = shoreGap(x, z);
    if (gap <= SHORE_FOREST_BAND.to) return 0;
    // A place is a clearing: its own ground and skirt stay light.
    if (placeAt(x, z) !== null) return 0;
    return smoothstep(SHORE_FOREST_BAND.to, CANOPY_FULL_METRES, gap);
  },
  levelAt(x, z) {
    const slopeX = terrainHeight(x - LEVEL_STEP, z) - terrainHeight(x + LEVEL_STEP, z);
    const slopeZ = terrainHeight(x, z - LEVEL_STEP) - terrainHeight(x, z + LEVEL_STEP);
    return (2 * LEVEL_STEP) / Math.hypot(slopeX, 2 * LEVEL_STEP, slopeZ);
  },
  material: () => (countryMaterial ??= terrainMaterialFor(COUNTRY_TERRAIN)),
};
