import { COUNTRY, seatCenter, seatRoom, seatRoomAcross, seatSlot } from './country.ts';
import type {
  CampDefinition, IslandDefinition, IslandId, IslandSpot, LandmarkDefinition, LandmarkKind,
  RegionDefinition, RegionId, StationId,
} from './types.ts';

/**
 * Regions are the kinds of water of the lake country (a region's name is the kicker over every arrival card in it: it
 * names the kind of water, never a lake, since one region holds two lakes), ordered south to north up the chain: each lake and narrows belongs to
 * one (`COUNTRY.waters` in `data/country.ts`, read by `countryRegion` in `sim/country.ts`), and ground belongs to the
 * region of its nearest water. Roughness is the gate: water floods the canoe in proportion to roughness minus
 * stability. `northEdgeZ` and `southEdgeZ` are the old valley's bands across z: nothing in the game reads them now.
 */
export const REGIONS: RegionDefinition[] = [
  {
    id: 'shallows', name: 'Calm water',
    description: 'Small lakes, sheltered by their own shores. Home water.',
    iconId: 'region_shallows', northEdgeZ: 450, southEdgeZ: 1500,
    roughness: 1, current: { x: 0, z: 0 }, fogWall: false,
  },
  {
    id: 'reach', name: 'Open water',
    description: 'Open water with a long fetch. Chop that fills an unsteady hull.',
    iconId: 'region_reach', northEdgeZ: -350, southEdgeZ: 450,
    roughness: 2, current: { x: 0, z: 0 }, fogWall: false,
  },
  {
    id: 'narrows', name: 'Fast water',
    description: 'The lake runs like a river. Standing waves and a steady current.',
    iconId: 'region_narrows', northEdgeZ: -950, southEdgeZ: -350,
    roughness: 3, current: { x: 0, z: 0.6 }, fogWall: false,
  },
  {
    id: 'fog', name: 'Fog',
    description: 'Cold water under warm air. The fog sits on it like a lid. Without a light and something to steer by, every heading leads back out.',
    iconId: 'region_fog', northEdgeZ: -1500, southEdgeZ: -950,
    roughness: 3, current: { x: 0, z: 0 }, fogWall: true,
  },
];

export const REGION_IDS: RegionId[] = REGIONS.map((region) => region.id);

export const REGIONS_BY_ID: Record<RegionId, RegionDefinition> = Object.fromEntries(
  REGIONS.map((region) => [region.id, region]),
) as Record<RegionId, RegionDefinition>;

/**
 * Half-width of the flooded valley floor at each z, as control points the
 * terrain interpolates between (smoothstep). Beyond it the valley wall rises.
 */
export const VALLEY_HALF_WIDTH: { z: number; halfWidth: number }[] = [
  { z: -1500, halfWidth: 800 },
  { z: -1020, halfWidth: 800 },
  { z: -900, halfWidth: 520 },
  { z: -420, halfWidth: 520 },
  { z: -300, halfWidth: 1100 },
  { z: 1500, halfWidth: 1100 },
];

/** The lake ends at these shores; the valley wall rises beyond them. */
export const VALLEY_SOUTH_SHORE_Z = 1400;
export const VALLEY_NORTH_SHORE_Z = -1450;

const spot = (along: number, across: number): IslandSpot => ({ along, across });

/** Remembering Dad and lighting the fire are one interaction at the signal wood. */
export const SIGNAL_FIRE_SPOT = spot(0, 0.15);

const landmark = (kind: LandmarkKind, along: number, across: number, bearing = 0): LandmarkDefinition => ({
  kind, spot: spot(along, across), bearing,
});

const camp = (along: number, across: number, stations: StationId[]): CampDefinition => ({
  spot: spot(along, across), stations, sleep: true,
});

function island(
  id: IslandId,
  name: string,
  regionId: RegionId,
  centerX: number,
  centerZ: number,
  radiusX: number,
  radiusZ: number,
  peakHeight: number,
  landing: IslandSpot,
  description: string,
  extras: { rotation?: number; camp?: CampDefinition; landmarks?: LandmarkDefinition[] } = {},
): IslandDefinition {
  const length = Math.hypot(landing.along, landing.across);
  return seated({
    id, name, description, iconId: `island_${id}`, regionId,
    center: { x: centerX, z: centerZ }, radiusX, radiusZ,
    rotation: extras.rotation ?? 0, peakHeight,
    landing: { along: landing.along / length, across: landing.across / length },
    approach: { x: centerX, z: centerZ },
    camp: extras.camp ?? null,
    landmarks: extras.landmarks ?? [],
  });
}

/**
 * A place of the old valley, moved to its seat in the lake country (`data/country.ts`). It keeps its furniture, all
 * of it placed as shares of its two radii. Its middle is the seat's, its radii are its own up to the dry room the seat has,
 * its region is its lake's, and it is turned so that the side its landing was on faces the seat's landing water.
 */
function seated(definition: IslandDefinition): IslandDefinition {
  const slot = seatSlot(definition.id);
  const center = seatCenter(definition.id);
  const room = seatRoom(definition.id);
  const radiusX = Math.min(definition.radiusX, room);
  const radiusZ = Math.min(definition.radiusZ, seatRoomAcross(definition.id));
  const local = Math.atan2(definition.landing.across * radiusZ, definition.landing.along * radiusX);
  const world = Math.atan2(slot.landing.z - center.z, slot.landing.x - center.x);
  const water = COUNTRY.waters.find((candidate) => candidate.id === slot.waterId);
  return {
    ...definition,
    regionId: water ? water.regionId : definition.regionId,
    center, radiusX, radiusZ,
    rotation: world - local,
    approach: { x: slot.landing.x, z: slot.landing.z },
  };
}

/**
 * The 25 places (`scratch/map/lore/BUILD.md`, section 1), south to north up the chain. The numbers
 * in each row (centre, radii) are the old valley's, or for a new place its plan: `seated` moves every row to its seat
 * in the lake country, so read a place's ground from the built record, never from this table. Ids are code names
 * nobody reads: a place the lore made of an old one keeps the old id (`LORE.md`, section 7).
 */
export const ISLANDS: IslandDefinition[] = [
  // Calm water
  island('home_knoll', 'First Fire', 'shallows', 0, 1150, 58, 46, 7, spot(0, -1),
    'Tom’s first camp. A lean-to, a fire ring and a stump to work on.',
    {
      camp: camp(0.05, -0.5, ['fire', 'bench']),
      landmarks: [landmark('lean_to', -0.12, -0.42), landmark('campfire', 0.05, -0.5), landmark('stump_bench', 0.2, -0.45)],
    }),
  island('cabin_roofs', 'Chopping Block', 'shallows', -330, 985, 46, 36, 3.2, spot(1, 0.15),
    'A hunt shack with its roof fallen in, and a hatchet head sunk in the block.',
    { landmarks: [landmark('cabin_roof', -0.3, -0.2, 0.3)] }),
  island('birch_islet', 'Birch Point', 'shallows', 300, 1010, 42, 40, 5, spot(-1, 0.1),
    'A lean-to and a fire ring among the white birches.',
    {
      camp: camp(-0.65, 0.08, ['fire']),
      landmarks: [landmark('birch_grove', 0, 0), landmark('campfire', -0.65, 0.08), landmark('lean_to', -0.62, -0.1)],
    }),
  island('orchard_hill', 'Odile’s Clearing', 'shallows', -250, 705, 72, 56, 10, spot(0.75, 0.66),
    'A trapline cabin, three apple trees and a garden.',
    {
      camp: camp(0.3, 0.3, ['fire']),
      landmarks: [landmark('farmhouse', 0.1, 0.05, 2.2), landmark('orchard_rows', -0.3, -0.1), landmark('campfire', 0.3, 0.3), landmark('bedroll', 0.36, 0.24)],
    }),
  island('the_boathouse', 'Pointer Landing', 'shallows', 330, 690, 52, 36, 3, spot(-1, 0),
    'The log drive’s old depot. A tool shed, and a pointer boat rotting on the skids.',
    { landmarks: [landmark('boathouse', 0.1, 0, 1.57), landmark('dock', -0.6, 0.3, 1.57)] }),
  // Supper Rock, on the big island where Trout Dam waited (wave 7): a fire ring under a white pine, a bed on the shelf.
  island('supper_rock', 'Supper Rock', 'shallows', 0, 0, 40, 30, 3, spot(0, 1),
    'A granite shelf on the big island, with a fire ring under a white pine.',
    {
      camp: camp(0.05, 0.4, ['fire']),
      landmarks: [landmark('campfire', 0.05, 0.4), landmark('bedroll', 0.2, 0.32)],
    }),
  // Trout Dam, on Hourglass Pond over the Hourglass Carry (wave 7). The dam lies on the low ground by the shore, the
  // lodge at its end by the water; the two fishing spots are below the dam.
  island('heron_marsh', 'Trout Dam', 'shallows', 260, -215, 76, 60, 2.2, spot(-1, 0),
    'A beaver dam across the pond, a lodge, and a wide marsh.',
    {
      landmarks: [landmark('reed_bed', -0.3, 0.3), landmark('reed_bed', 0.3, -0.2), landmark('beaver_dam', -0.3, -0.85), landmark('beaver_lodge', -0.62, -0.72)],
    }),
  island('silo_twins', 'Gull Rock', 'reach', -420, 170, 62, 36, 4, spot(1, 0),
    'A bare islet, white with gulls.'),
  // The Blue Burn, on Button Lake over the Button Carry (wave 7): black snags in the blueberries.
  island('blue_burn', 'The Blue Burn', 'shallows', 0, 0, 50, 40, 3, spot(0, 1),
    'An old burn gone to blueberries, between black snags.',
    { landmarks: [landmark('burn_snags', 0.15, -0.25)] }),
  // Open water
  island('steeple_rock', 'Bell Dock', 'reach', 40, 250, 46, 46, 9, spot(0, 1),
    'A fly-in fishing outpost, shut for the season. A bell on the dock post.',
    {
      camp: camp(0.1, 0.45, ['fire']),
      landmarks: [landmark('steeple', -0.38, 0.3), landmark('dock', -0.45, 0.5), landmark('campfire', 0.1, 0.45), landmark('bedroll', 0.2, 0.4)],
    }),
  // The struck pine stands 7 m from the blackened boulder (the cache `pylon_line.struck_rock`), its torn half lying
  // toward it, 22 m out from the middle so its pad leaves the islet's crown as it was.
  island('pylon_line', 'Windbound Rock', 'reach', 430, 60, 95, 26, 4, spot(-1, 0),
    'An islet with one pine, split by lightning.',
    { rotation: 0.5, landmarks: [landmark('struck_pine', 0.7, -0.05)] }),
  island('scrapyard_bar', 'Camp Nine', 'reach', -300, -170, 82, 40, 3, spot(1, 0),
    'A logging camp, forty years quiet. The smithy still draws.',
    {
      camp: camp(0.35, 0.1, ['fire', 'forge']),
      landmarks: [landmark('scrap_stack', -0.3, 0.1), landmark('crane_arm', -0.55, -0.2), landmark('forge_hearth', 0.35, 0.1), landmark('bedroll', 0.42, 0.2)],
    }),
  island('truss_bridge', 'Last Calm', 'narrows', 0, -440, 17, 160, 4.5, spot(0, 1),
    'A flat rock on the Draw. Past here the water pulls.',
    { landmarks: [landmark('blaze', 0.6, 0.85)] }),
  // Boom Bay, on Sliver Lake over the Sliver Carry (wave 7): where the drive held its logs. The boom timbers lie on the bar.
  island('boom_bay', 'Boom Bay', 'reach', 0, 0, 44, 26, 3, spot(0, 1),
    'A gravel bar where the drive held its logs. Cable and chain in the gravel.',
    // On the bank over the bar (a pad wants 1 m of dry ground: the bar itself is 0.25 m), turned to lie along the
    // water, the spool toward it.
    { landmarks: [landmark('boom_logs', 0.05, 0.75, 2.86)] }),
  // Fast water
  island('dam_crest', 'Drying Rocks', 'narrows', -40, -905, 150, 15, 5, spot(-1, 0),
    'Bare granite and a drying rack. No fire here.',
    { landmarks: [landmark('drying_rack', -0.7, -0.5)] }),
  island('otter_rock', 'Otter Rock', 'narrows', 0, 0, 20, 20, 3, spot(0, 1),
    'A tiny islet with an otter slide. Deep water all round.'),
  island('quarry_face', 'The Diggings', 'narrows', -300, -650, 100, 38, 30, spot(1, 0),
    'A prospector’s pit under a cliff, and a rusted hoist.',
    { landmarks: [landmark('quarry_cut', -0.2, 0.5, 3.14)] }),
  island('fire_tower_ridge', 'Tower Landing', 'narrows', 310, -735, 95, 48, 26, spot(-1, 0),
    'A fire tower on the ridge, and a ranger’s hut.',
    {
      camp: camp(-0.5, 0, ['fire']),
      landmarks: [landmark('fire_tower', 0.05, 0), landmark('campfire', -0.5, 0), landmark('bedroll', -0.45, 0.12), landmark('ranger_hut', 0.3, 0.4)],
    }),
  // Plane Bay, on Fishhook Lake over the Fishhook Carry (wave 7): the yellow plane, nose down at the reeds since 1961.
  island('plane_bay', 'Plane Bay', 'narrows', 0, 0, 44, 30, 3, spot(0, 1),
    'A yellow bush plane, nose down in the reeds since 1961.',
    // By the reedy shore, its nose turned to the nearest water, 13 m off: nearer, its pad met the shore's untouched
    // band and was not level.
    { landmarks: [landmark('bush_plane', 0.3, 0.7, 2.77)] }),
  // Fog
  island('fogbound', 'Fogbound', 'fog', 0, 0, 30, 24, 3, spot(0, 1),
    'A gravel landing at the end of the east arm.'),
  island('wolf_sand', 'Wolf Sand', 'fog', 0, 0, 40, 26, 3, spot(0, 1),
    'The only sand beach on the chain. Tracks the size of your hand.'),
  // Leaning Pine, on Rabbit Ears over the Rabbit Carry (wave 7): one pine leaning out over the tarn. Dad's tin is
  // under its roots.
  island('leaning_pine', 'Leaning Pine', 'fog', 0, 0, 34, 28, 3, spot(0, 1),
    'A tarn like glass, and one pine leaning out over it.',
    // On the bank 5.5 m from the tarn, leaning toward it: its crown is 9.6 m out (`look/world/wilds.ts`), over the
    // water (at 8.5 m the picture showed it over the beach). It stands on the bank as it is, roots and all (`PAD_NONE`
    // in `sim/country.ts`): a pad level enough to pass stood 15 m back, the crown over dry ground.
    { landmarks: [landmark('leaning_pine', 0.5, 0.9, -3.14)] }),
  // The last camp and the last bed, on the seat The Beacon had: its camp, its trail and its rise.
  island('dads_lean_to', 'Dad’s Lean-To', 'fog', 0, 0, 55, 55, 30, spot(0, 1),
    'Dad’s lean-to. Thirty summers of initials on the ridge pole.',
    {
      camp: camp(0, 0.55, ['fire']),
      landmarks: [landmark('lean_to', 0.08, 0.47), landmark('campfire', 0, 0.55)],
    }),
  // The cairn is the `radio_tower` kind, redrawn (the look's part); the signal wood is the `beacon_lamp` node.
  island('the_beacon', 'The Cairn', 'fog', 0, 0, 16, 16, 3, spot(0, 1),
    'A pile of stones as tall as a man, and Dad’s signal wood, laid ready.',
    { landmarks: [landmark('radio_tower', 0, -0.2)] }),
  // Under 2.6 m of peak its ground is marsh, the mix with the fewest trees (`floraPresetFor`): the lore has none on
  // this rock. Tom's red canoe is pulled up on the top of the rock, 9 m from the landing.
  island('whistle_rock', 'Whistle Rock', 'fog', 0, 0, 14, 14, 2, spot(0, 1),
    'A bare islet. A red canoe, pulled up.',
    { landmarks: [landmark('red_canoe', 0.15, 0.25)] }),
];

export const ISLAND_IDS: IslandId[] = ISLANDS.map((definition) => definition.id);

export const ISLANDS_BY_ID: Record<IslandId, IslandDefinition> = Object.fromEntries(
  ISLANDS.map((definition) => [definition.id, definition]),
) as Record<IslandId, IslandDefinition>;

/**
 * The quarry's cut benches, in the numbers the look draws them with (`look/world/narrows.ts`,
 * `quarry_cut`): rows of flat-topped blocks stepped up the slope, in the landmark's own frame
 * (x along the face, -z out toward the water). Row r runs from `front + r * depth` back by `depth`;
 * column c is `columnWidth` wide, centred on `firstColumnX + c * columnWidth`. A block's top is the
 * hill's height at the middle of its back edge, plus `lip`. The rules stand feet on these tops
 * (`groundHeight` in `sim/world.ts`). A test holds the two sets of numbers together.
 */
export const QUARRY_BENCHES = {
  landmark: 'quarry_cut' as LandmarkKind,
  rows: 3, columns: 6, front: -13, depth: 6.5, firstColumnX: -20, columnWidth: 8, lip: 0.25,
} as const;

/** Metres in the cut's own frame. The drum sits on the open apron between the rock and the bush. */
export const QUARRY_WINCH = { x: 0, z: -16.45 } as const;

/** World position of an island-local spot. */
export function spotPosition(definition: IslandDefinition, islandSpot: IslandSpot): { x: number; z: number } {
  const localX = islandSpot.along * definition.radiusX;
  const localZ = islandSpot.across * definition.radiusZ;
  const cosine = Math.cos(definition.rotation);
  const sine = Math.sin(definition.rotation);
  return {
    x: definition.center.x + localX * cosine - localZ * sine,
    z: definition.center.z + localX * sine + localZ * cosine,
  };
}

/**
 * What a camp is made of: its fire or hearth, its bench, its bed. A camp reaches a few steps past each one
 * (`TUNING.foot.campLandmarkRange`), so nobody stands at the bench and reads that the bench is out of reach.
 * A test walks every camp and holds this list to the layout: whatever stands by a camp's fire must be on it.
 */
export const CAMP_LANDMARK_KINDS: readonly LandmarkKind[] = ['campfire', 'forge_hearth', 'stump_bench', 'lean_to', 'bedroll'];

/** The camp landmarks a crew lies down at. */
export const BED_LANDMARK_KINDS: readonly LandmarkKind[] = ['lean_to', 'bedroll'];

export interface CampLayout {
  /** The camp's own spot: its fire. */
  fire: { x: number; z: number };
  /** Everything that stands in the camp, the fire among it. */
  landmarks: { kind: LandmarkKind; x: number; z: number }[];
  /** The ones to lie down at. */
  beds: { kind: LandmarkKind; x: number; z: number }[];
}

/** Where each camp's fire and furniture stand, in world metres. Worked out once: the layout is fixed. */
export const CAMP_LAYOUTS: Partial<Record<IslandId, CampLayout>> = Object.fromEntries(
  ISLANDS.filter((definition) => definition.camp).map((definition): [IslandId, CampLayout] => {
    const landmarks = definition.landmarks
      .filter((entry) => CAMP_LANDMARK_KINDS.includes(entry.kind))
      .map((entry) => ({ kind: entry.kind, ...spotPosition(definition, entry.spot) }));
    return [definition.id, {
      fire: spotPosition(definition, definition.camp!.spot),
      landmarks,
      beds: landmarks.filter((entry) => BED_LANDMARK_KINDS.includes(entry.kind)),
    }];
  }),
);

/**
 * How far off Home Knoll's landing a new game's canoe floats, metres past the lake data's own landing point (which lies
 * 10 m off the shore): the canoe starts 100 m from the first camp's beach.
 */
const START_OFFING = 90;

/**
 * Where a new game starts: afloat in the bottom lake, 100 m off Home Knoll's beach, bow to it. Home Knoll is the first
 * camp, and a new player who paddles straight in without bailing must land before the leak sinks them: the hull
 * starts 60% full and leaks to 75% in a minute (`tests/balance.test.ts`). On the islands the start faced the first
 * camp's beach. On the lake country it first stood off the lake data's launch (`COUNTRY.spawn`), 226 m from Home Knoll
 * with the bow on a bare shore: 94 s and 83.6% water aboard (found by the bot's builder, 3c). From here it is about
 * 39 s and 70%.
 */
export const START = (() => {
  const slot = seatSlot('home_knoll');
  const outX = slot.landing.x - slot.x;
  const outZ = slot.landing.z - slot.z;
  const length = Math.hypot(outX, outZ) || 1;
  return {
    islandId: 'home_knoll' as IslandId,
    canoe: {
      x: slot.landing.x + (outX / length) * START_OFFING,
      z: slot.landing.z + (outZ / length) * START_OFFING,
      heading: Math.atan2(-outX, outZ),
    },
  };
})();

/**
 * Wave components. The water surface is
 *
 *   height(x, z, t) = roughness * sum_i amplitude_i *
 *       sin(wavenumber_i * (directionX_i * x + directionZ_i * z) - angularFrequency_i * t + phase_i)
 *
 * A GLSL shader reproduces the surface exactly from these numbers.
 * `amplitude` is metres per point of roughness.
 */
export interface WaveComponent {
  directionX: number;
  directionZ: number;
  /** Radians per metre. */
  wavenumber: number;
  /** Radians per second. */
  angularFrequency: number;
  amplitude: number;
  phase: number;
}

function wave(bearingDegrees: number, wavelength: number, amplitude: number, phase: number): WaveComponent {
  const bearing = (bearingDegrees * Math.PI) / 180;
  const wavenumber = (2 * Math.PI) / wavelength;
  return {
    directionX: Math.sin(bearing),
    directionZ: -Math.cos(bearing),
    wavenumber,
    angularFrequency: Math.sqrt(9.81 * wavenumber),
    amplitude,
    phase,
  };
}

export const WAVE_TABLE: readonly WaveComponent[] = [
  wave(168, 41, 0.085, 0.0),
  wave(203, 23, 0.05, 1.7),
  wave(131, 13, 0.028, 3.9),
  wave(236, 7.5, 0.014, 5.2),
];
