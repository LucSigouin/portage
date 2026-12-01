/**
 * Region presets: what the ground looks like and what grows on it. An island
 * gets its preset from its data (landmarks, peak height, region), never by
 * name, so a new island in `data/world.ts` is dressed with no work here.
 *
 * To add a preset: add an id, an entry in `PRESETS`, and a rule in `presetIdFor`.
 */
import type { IslandDefinition, LandmarkKind } from '../data/index.ts';
import type { TerrainPreset } from './b2/palette.js';

export type PresetId = 'knoll' | 'gravel' | 'marsh' | 'granite' | 'ridge' | 'works' | 'valley';

/** What grows. Densities are per hectare of dry land; shore counts are per 100 m of shoreline. */
export interface FloraMix {
  treesPerHectare: number;
  /** Shares of the trees. They need not add to 1. */
  spruce: number;
  pine: number;
  birch: number;
  scrubPerHectare: number;
  bouldersPerShore: number;
  reedsPerShore: number;
  sedgePerShore: number;
}

export interface RegionPreset {
  terrain: Partial<TerrainPreset>;
  flora: FloraMix;
  /** Metres of sand round the landing. */
  beachRadius: number;
}

export const PRESETS: Record<PresetId, RegionPreset> = {
  /** B2's island: granite, moss on the flats, mixed wood. The Shallows. */
  knoll: {
    // The rules engine's islands are smooth domes, flatter than B2's ledged knoll: left alone the moss rule would cover them.
    terrain: { mossBias: -0.16 },
    flora: { treesPerHectare: 70, spruce: 0.55, pine: 0.12, birch: 0.33, scrubPerHectare: 40, bouldersPerShore: 4, reedsPerShore: 5, sedgePerShore: 9 },
    beachRadius: 12,
  },
  /** Low gravel bars and pads in the Reach: pale stone, thin green, few trees. */
  gravel: {
    terrain: { rockA: '#bab3a5', rockB: '#c5b6a1', sand: '#d9ccac', mossBias: -0.22, tufts: 0.6, bedSpacing: 2 },
    flora: { treesPerHectare: 14, spruce: 0.5, pine: 0, birch: 0.5, scrubPerHectare: 30, bouldersPerShore: 8, reedsPerShore: 2, sedgePerShore: 6 },
    beachRadius: 16,
  },
  /** Wet low ground: green to the waterline, reeds all round. */
  marsh: {
    terrain: { mossA: '#9aa873', mossB: '#7f9163', mossBias: 0.2, mossFloor: 0.35, sand: '#cfc6a3' },
    flora: { treesPerHectare: 7, spruce: 0.4, pine: 0, birch: 0.6, scrubPerHectare: 50, bouldersPerShore: 1, reedsPerShore: 22, sedgePerShore: 16 },
    beachRadius: 10,
  },
  /** High bare rock in the Narrows: wide ledges, moss only on the tops, spruce and pine. */
  granite: {
    terrain: { rockA: '#b3aba3', rockB: '#c3a79c', mossSlope: 0.9, mossBias: -0.16, bedSpacing: 1.6, jointSpacing: 1.4 },
    flora: { treesPerHectare: 55, spruce: 0.7, pine: 0.3, birch: 0, scrubPerHectare: 15, bouldersPerShore: 12, reedsPerShore: 0, sedgePerShore: 3 },
    beachRadius: 12,
  },
  /** The high ground in the Fog: cold stone, dark green, close spruce. */
  ridge: {
    terrain: { rockA: '#a7a6a6', rockB: '#b4a9a6', rockDark: '#7d7c80', mossA: '#8f9c78', mossB: '#6f8266', mossBias: -0.08 },
    flora: { treesPerHectare: 78, spruce: 0.92, pine: 0.08, birch: 0, scrubPerHectare: 10, bouldersPerShore: 7, reedsPerShore: 0.5, sedgePerShore: 4 },
    beachRadius: 14,
  },
  /** Built things standing in the flood (the dam, the bridge): poured stone, no green. */
  works: {
    terrain: { rockA: '#bdbab1', rockB: '#c7c2b6', rockDark: '#9a9892', lichen: '#b9b08a', mossBias: -1, tufts: 0, bedSpacing: 2.4, jointSpacing: 3, sand: '#cfc8b4' },
    flora: { treesPerHectare: 0, spruce: 1, pine: 0, birch: 0, scrubPerHectare: 4, bouldersPerShore: 2, reedsPerShore: 0, sedgePerShore: 2 },
    beachRadius: 10,
  },
  /** The valley walls: forest as one green wash, rock only where it is steep. */
  valley: {
    terrain: { mossA: '#7f977c', mossB: '#5f7a68', mossSlope: 0.55, mossFloor: 1.5, mossBias: 0.12, tufts: 0 },
    flora: { treesPerHectare: 0, spruce: 1, pine: 0, birch: 0, scrubPerHectare: 0, bouldersPerShore: 0, reedsPerShore: 0, sedgePerShore: 0 },
    beachRadius: 0,
  },
};

/**
 * The lake country's ground, one cover for all of it: forest floor green on the flats, granite where the map says
 * it is steep and along the water, sand and marsh by their shares from the map (terrain.ts `groundCover`).
 * Not one of `PRESETS`: those pair a ground with a flora, and the rules keep a copy of each (`data/flora.ts`).
 * (`valley` stays in `PRESETS` only because the rules' copy still lists it: no ground wears it any more.)
 */
export const COUNTRY_TERRAIN: Partial<TerrainPreset> = { mossA: '#86a07a', mossB: '#6b8a6a', mossSlope: 0.9, mossFloor: 0.55, mossBias: 0.1, tufts: 0.8, fromMap: 1 };

const has = (island: IslandDefinition, ...kinds: LandmarkKind[]): boolean =>
  island.landmarks.some((landmark) => kinds.includes(landmark.kind));

/**
 * Bare granite round a place, by what stands on it: Drying Rocks is "Bare granite and a drying rack" (BUILD.md,
 * section 1), drawn like the Cairn's bare rock (lore review 1b, fix 6: its ground read as meadow). The ground there is
 * drawn as if steep (`BARE_ROCK_LEVEL`, a normal's y: the shader puts moss only above about 0.9, broken by its noise),
 * out to `bareRockReach` metres from the place's middle, fading over its last third. 0: none.
 */
export const BARE_ROCK_LEVEL = 0.62;

export function bareRockReach(island: IslandDefinition): number {
  return has(island, 'drying_rack') ? Math.max(island.radiusX, island.radiusZ) + 8 : 0;
}

/** The preset for an island, from its data alone. */
export function presetIdFor(island: IslandDefinition): PresetId {
  if (has(island, 'reed_bed') || island.peakHeight < 2.6) return 'marsh';
  if (island.peakHeight >= 20) return island.regionId === 'fog' ? 'ridge' : 'granite';
  if (island.regionId === 'reach' && island.peakHeight <= 4.5) return 'gravel';
  return 'knoll';
}

/** The flora for an island: its preset's mix, bent by what the data says stands there. No island is named. */
export function floraFor(island: IslandDefinition): FloraMix {
  const mix = { ...PRESETS[presetIdFor(island)].flora };
  // A grove of birch crowds everything else out.
  if (has(island, 'birch_grove')) Object.assign(mix, { birch: 1, spruce: 0.04, pine: 0, treesPerHectare: mix.treesPerHectare * 1.5 });
  // An orchard, a logging camp's yard and an outpost's clearing are cleared ground.
  if (has(island, 'orchard_rows', 'scrap_stack')) mix.treesPerHectare *= 0.5;
  if (has(island, 'steeple')) mix.treesPerHectare *= 0.65;
  // A hunt shack's clearing: a few birch and the odd pine, so the shack shows.
  if (has(island, 'cabin_roof')) Object.assign(mix, { treesPerHectare: mix.treesPerHectare * 0.4, spruce: 0.25, pine: 0.15, birch: 0.6 });
  // The drive's old depot keeps its tall pines and little else.
  if (has(island, 'boathouse')) Object.assign(mix, { treesPerHectare: mix.treesPerHectare * 0.45, spruce: 0.25, pine: 0.6, birch: 0.15 });
  // A prospector's pit is bare rock; a lookout stands among pine.
  if (has(island, 'quarry_cut')) mix.treesPerHectare *= 0.55;
  if (has(island, 'fire_tower')) Object.assign(mix, { spruce: 0.45, pine: 0.55 });
  // The Cairn stands on bare rock at the top of the lake, Whistle Rock is a bare islet with no trees (LORE.md), and
  // Drying Rocks is "Bare granite and a drying rack" (BUILD.md, section 1).
  if (has(island, 'radio_tower', 'red_canoe', 'drying_rack')) mix.treesPerHectare = 0;
  return mix;
}
