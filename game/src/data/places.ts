/**
 * Places: what the crew can arrive at. Every island, and the few landmarks that are somebody's home or a tower
 * to climb. The first time the crew reaches one, every screen shows its arrival card once (Luc's bugfix list,
 * Round 3: "nice animations in the middle of the screen when getting to a new POI").
 *
 * An island's words are the world table's own: its name, and its description as the line under it. A landmark has
 * no name in the world table, so its words are written here.
 *
 * The rules decide when a place is reached (`sim/places.ts`). The card is the client's (`client/viewmodels/arrival.ts`).
 */
import type { IslandDefinition, IslandId, LandmarkKind } from './types.ts';
import { NODES_BY_ID, NODE_IDS } from './nodes.ts';
import { ISLANDS, ISLANDS_BY_ID, REGIONS_BY_ID, spotPosition } from './world.ts';

/** `island:<island id>`, or `landmark:<island id>:<landmark kind>`. */
export type PlaceId = string;

export interface PlaceDefinition {
  id: PlaceId;
  kind: 'island' | 'landmark';
  islandId: IslandId;
  /** The small words over the name: an island's region, a landmark's island. */
  kicker: string;
  name: string;
  /** One short line under the name. */
  line: string;
  /** A landmark: where it stands, in world metres (a kind that stands in several spots counts as reached at any). Empty for an island. */
  points: { x: number; z: number }[];
}

/** An island is reached when a crewmate comes this near its shore, afloat or on foot. Metres. */
export const ISLAND_ARRIVAL_METRES = 40;
/** A landmark is reached when a crewmate walks this near it. Metres. On foot only: paddling past is not arriving. */
export const LANDMARK_ARRIVAL_METRES = 14;

/**
 * The landmarks with a card of their own: three bush folk's homes, the fire tower the bearing is taken from, and Dad's
 * fire by the cairn (`scratch/map/lore/BUILD.md`, section 9). The cairn is the `radio_tower` kind, redrawn.
 */
const LANDMARK_WORDS: readonly { islandId: IslandId; kind: LandmarkKind; name: string; line: string }[] = [
  { islandId: 'orchard_hill', kind: 'farmhouse', name: 'Odile’s Cabin', line: 'Fifty years on this trapline. She knew your father.' },
  { islandId: 'steeple_rock', kind: 'steeple', name: 'The Bell', line: 'Wren rings it morning and night, so anyone out in the murk can find the dock.' },
  { islandId: 'scrapyard_bar', kind: 'forge_hearth', name: 'Tink’s Smithy', line: 'A logging camp’s forge that still draws, and a use for every bolt.' },
  { islandId: 'fire_tower_ridge', kind: 'fire_tower', name: 'The Fire Tower', line: 'Climb it for a bearing on the cairn.' },
  { islandId: 'the_beacon', kind: 'radio_tower', name: 'Dad’s Fire', line: 'Dry spruce, laid ready and never lit.' },
];

export const islandPlaceId = (islandId: IslandId): PlaceId => `island:${islandId}`;
export const landmarkPlaceId = (islandId: IslandId, kind: LandmarkKind): PlaceId => `landmark:${islandId}:${kind}`;

/** Every place, islands first in the world table's order, then the landmarks. */
export const PLACES: readonly PlaceDefinition[] = [
  ...ISLANDS.map((definition): PlaceDefinition => ({
    id: islandPlaceId(definition.id), kind: 'island', islandId: definition.id,
    kicker: REGIONS_BY_ID[definition.regionId].name, name: definition.name, line: definition.description, points: [],
  })),
  ...LANDMARK_WORDS.map((words): PlaceDefinition => {
    const island = ISLANDS_BY_ID[words.islandId];
    return {
      id: landmarkPlaceId(words.islandId, words.kind), kind: 'landmark', islandId: words.islandId,
      kicker: island.name, name: words.name, line: words.line,
      points: island.landmarks.filter((entry) => entry.kind === words.kind).map((entry) => spotPosition(island, entry.spot)),
    };
  }),
];

export const PLACES_BY_ID: Readonly<Record<PlaceId, PlaceDefinition>> = Object.fromEntries(PLACES.map((place) => [place.id, place]));

/**
 * How far a point is from an island's shore, in metres, measured along the line to the island's middle.
 * 0 on the island. (The shore is the island's ellipse, the one `terrainHeight` rises from.)
 */
export function placeShoreDistance(definition: IslandDefinition, x: number, z: number): number {
  const offsetX = x - definition.center.x;
  const offsetZ = z - definition.center.z;
  const cosine = Math.cos(definition.rotation);
  const sine = Math.sin(definition.rotation);
  const along = (offsetX * cosine + offsetZ * sine) / definition.radiusX;
  const across = (-offsetX * sine + offsetZ * cosine) / definition.radiusZ;
  // 1 is the shoreline: the point is this many times as far out as the shore is, on its own line.
  const share = Math.hypot(along, across);
  return share <= 1 ? 0 : Math.hypot(offsetX, offsetZ) * (1 - 1 / share);
}

/**
 * The old name of `placeShoreDistance`. The lake rules have a `shoreDistance` of their own (`sim/lakes.ts`),
 * so this one goes when its last caller has moved to `sim/country.ts`.
 */
export const shoreDistance = placeShoreDistance;

// Metres inland and to the side on the shore-to-hearth bearing. Keep the
// first coordinate increasing so both sides of a switchback have a stable
// sign on the ground lattice. The others have a clear line straight in.
const BENDS: Partial<Record<IslandId, [number, number][]>> = {
  cabin_roofs: [[28, 2], [36, 2.8], [47, 1.8]],
  boom_bay: [[14, 5.8], [34.5, 17], [37.5, 17.7], [39.5, 16.6], [57, 2]],
  // Keep the lower switchbacks, then round the east end of the pit. The direct
  // line from the ridge to the drum drops over three one-way ledges.
  quarry_face: [[44.378, 4.321], [48.296, 2.801], [64.262, -28.327], [84.728, 6.469]],
  fire_tower_ridge: [[25, 20], [27.6, 20.6], [29, 19], [31, 12.5], [36.75, 0],
    [39.4, -4.5], [39.9, -6.5], [41.45, -9.6], [42.45, -10], [43.5, -9.1], [47.25, -2.25]],
  // Round both shoulders of the slope to keep the marked climb walkable.
  dads_lean_to: [[9, 4.09], [13, 4.8], [17, 2], [24, -10], [28, -19], [30, -22],
    [32, -23], [34, -22], [36.75, -16], [40, 1], [43, 15], [45.5, 22],
    [48.8, 26.25], [51.6, 26.3], [53.6, 25.2], [54.1, 21.4], [60.75, 18], [70.5, 3]],
};

export function walkingLine(place: IslandDefinition, from: { x: number; z: number }) {
  const end = place.id === 'quarry_face' ? NODES_BY_ID[NODE_IDS.quarryHoist].position
    : place.camp ? spotPosition(place, place.camp.spot) : place.center;
  const length = Math.hypot(end.x - from.x, end.z - from.z) || 1;
  const dx = (end.x - from.x) / length;
  const dz = (end.z - from.z) / length;
  const points = (BENDS[place.id] ?? []).map(([along, side]) => ({
    x: from.x + dx * along + dz * side, z: from.z + dz * along - dx * side, along,
  }));
  return { end, length, dx, dz, points };
}
