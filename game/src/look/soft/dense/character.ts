/**
 * Each island its own: its character read from the game's own data, never its name. What stands there (its
 * landmarks), its kind of ground (`floraPresetFor`: marsh, granite, ridge, gravel, knoll), how stony it is (the rules'
 * boulders a hectare, `ISLAND_BOULDERS`), its region (the Fog is damp), its height, and its scavenge spots. The rule,
 * first match wins:
 *
 * | character | read from | what grows |
 * |---|---|---|
 * | burn | a burn's snags or a struck pine | fireweed, charred deadfall and stumps, grass, young birch; few ferns, no flowers |
 * | marsh | reed bed, a low island (marsh ground), or two cattail stands on ground under 3 m | sedge and grass, reeds thick on the shore, lily pads, low sweetgale, stumps the beavers chewed |
 * | birch | a birch grove | ferns in drifts, white and yellow flowers, young birch, moss under the trees: light and soft |
 * | meadow | apple rows or a farmhouse | grass and flowers, bushes along its edges, few rocks |
 * | clearing | a hunt shack or a bell post | fireweed, cut stumps, raspberry-like shrub, grass: ground once cleared |
 * | works | a cook shack, a jammer winch, a tool shed or boom timbers | pebbles and gravel, sedge and weeds, old timbers, a little fireweed |
 * | rock | granite or ridge ground, a cairn, or 40+ boulders a hectare on high ground | lichen and moss, pebbles and stones, juniper-low shrub, young spruce; few flowers |
 * | gravel | 25+ boulders a hectare, or a fish rack | pebbles, sedge, driftwood on a long shore, low bush |
 * | mossy | the Fog | moss, ferns, sedge, damp and dark |
 * | woods | anything else | mixed: ferns, grass, bushes, flowers, moss under the trees |
 *
 * On top: the Fog makes any island damper (more moss and fern), and each island's own seed bends its mix (which
 * flowers, how big the clumps, which ground cover leads), so two islands of one character still differ.
 */
import type { IslandDefinition, LandmarkKind } from '../../../data/index.ts';
import { NODES_BY_ISLAND } from '../../../data/index.ts';
import { floraPresetFor } from '../../../data/flora.ts';
import { hashText, islandHectares, seededRandom } from '../../../sim/index.ts';
import { ISLAND_BOULDERS } from '../../../sim/scatter.ts';
import type { DenseKind } from './kinds.ts';

export type CharacterId = 'burn' | 'marsh' | 'birch' | 'meadow' | 'clearing' | 'works' | 'rock' | 'gravel' | 'mossy' | 'woods';
export type SceneId = 'fallen' | 'ring' | 'firepit' | 'rockpile' | 'stumps' | 'mossy' | 'nest' | 'tangle' | 'cutover';

type Weights = Partial<Record<DenseKind, number>>;

export interface Character {
  id: CharacterId;
  /** Ground cover: what fills every gap, low. */
  low: Weights;
  /** The middle layer's clumps. */
  middle: Weights;
  /** The edge's belt in the thick bush, and round solids. */
  edge: Weights;
  /** The beach and the wet edge. */
  beach: Weights;
  /** Clumps a square metre of open ground, at full thickness. */
  clumps: number;
  /** Reeds and lily pads off the shore, 0 to 1. */
  reeds: number;
  lilies: number;
  /** Flower heads: colours as [r, g, b] multipliers of white. */
  blooms: [number, number, number][];
  /** The grass's tint and the logs' (charred, grey, fresh). */
  grassTint: [number, number, number];
  logTint: [number, number, number];
  /** Scenes it may have, by weight. */
  scenes: Partial<Record<SceneId, number>>;
  /** How many scenes, at most. */
  sceneCount: number;
  /** How big its clumps grow (1 = as made). */
  clumpSize: number;
}

const has = (island: IslandDefinition, ...kinds: LandmarkKind[]): boolean => island.landmarks.some((landmark) => kinds.includes(landmark.kind));

/** The character's name, from the island's data: the table above. */
export function characterOf(island: IslandDefinition): CharacterId {
  const preset = floraPresetFor(island);
  const stony = (ISLAND_BOULDERS[island.id] ?? 0) / Math.max(0.05, islandHectares(island));
  const cattails = (NODES_BY_ISLAND[island.id] ?? []).filter((node) => node.typeId === 'cattail_stand').length;
  if (has(island, 'burn_snags', 'struck_pine')) return 'burn';
  if (has(island, 'scrap_stack', 'crane_arm', 'boathouse', 'boom_logs')) return 'works';
  if (preset === 'marsh' || (cattails >= 2 && island.peakHeight <= 3)) return 'marsh';
  if (has(island, 'birch_grove')) return 'birch';
  if (has(island, 'orchard_rows', 'farmhouse')) return 'meadow';
  if (has(island, 'cabin_roof', 'steeple')) return 'clearing';
  if (preset === 'granite' || preset === 'ridge' || has(island, 'radio_tower') || (stony >= 40 && island.peakHeight >= 4)) return 'rock';
  if (stony >= 25 || has(island, 'drying_rack')) return 'gravel';
  if (island.regionId === 'fog') return 'mossy';
  return 'woods';
}

const WHITE: [number, number, number] = [1, 1, 1];
const YELLOW: [number, number, number] = [1, 0.86, 0.3];
const MAUVE: [number, number, number] = [0.78, 0.6, 0.95];
const PINK: [number, number, number] = [1, 0.62, 0.78];
const BLUE: [number, number, number] = [0.62, 0.72, 1];
const ORANGE: [number, number, number] = [1, 0.66, 0.32];

const BASE: Record<CharacterId, Omit<Character, 'id'>> = {
  woods: {
    low: { grass: 4, moss: 2, flowers: 1.2, sedge: 1, pebble: 0.5, fern: 0.6 },
    middle: { fern: 4, bush: 2, shrub: 1.2, grass: 1.5, flowers: 0.8 },
    edge: { fern: 4, shrub: 2, spruceling: 1.5, birchling: 1, log: 1, rock: 0.6, bush: 1.5 },
    beach: { sedge: 3, grass: 1.5, pebble: 2, stone: 0.5, log: 0.4 },
    clumps: 0.06, reeds: 0.5, lilies: 0.15, blooms: [WHITE, YELLOW, MAUVE], grassTint: [1, 1, 1], logTint: [1, 1, 1],
    scenes: { fallen: 3, ring: 1, firepit: 1, mossy: 2, stumps: 1, tangle: 1 }, sceneCount: 4, clumpSize: 1,
  },
  birch: {
    low: { grass: 3, flowers: 2.2, moss: 1.2, fern: 1.4 },
    middle: { fern: 6, flowers: 1.5, shrub: 0.8, grass: 1 },
    edge: { fern: 5, birchling: 3, shrub: 1.5, log: 0.8 },
    beach: { sedge: 3, grass: 2, pebble: 1, log: 0.3 },
    clumps: 0.075, reeds: 0.4, lilies: 0.2, blooms: [WHITE, WHITE, YELLOW], grassTint: [1.06, 1.06, 0.92], logTint: [1.1, 1.05, 1],
    scenes: { fallen: 3, mossy: 1, ring: 1 }, sceneCount: 4, clumpSize: 1.2,
  },
  burn: {
    low: { grass: 4, fireweed: 1.5, pebble: 0.6, moss: 0.4 },
    middle: { fireweed: 5, grass: 2, shrub: 0.8, fern: 0.6 },
    edge: { log: 3, fireweed: 2, birchling: 2, stump: 1.5, shrub: 1.5 },
    beach: { sedge: 2, grass: 2, pebble: 2, log: 1 },
    clumps: 0.07, reeds: 0.3, lilies: 0.05, blooms: [PINK], grassTint: [1.12, 1.02, 0.78], logTint: [0.32, 0.3, 0.3],
    scenes: { fallen: 3, tangle: 2, cutover: 2, rockpile: 1 }, sceneCount: 4, clumpSize: 1.1,
  },
  marsh: {
    low: { sedge: 4, grass: 3, moss: 1, flowers: 0.5 },
    middle: { sedge: 4, grass: 2, bush: 2, shrub: 1, reeds: 0.6 },
    edge: { shrub: 3, bush: 2, birchling: 1.5, log: 1, fern: 1 },
    beach: { sedge: 4, grass: 1.5, reeds: 1.5, pebble: 0.4 },
    clumps: 0.07, reeds: 1, lilies: 0.8, blooms: [WHITE, BLUE], grassTint: [0.95, 1.04, 0.88], logTint: [0.8, 0.78, 0.72],
    scenes: { stumps: 3, nest: 2, fallen: 1 }, sceneCount: 4, clumpSize: 1.2,
  },
  meadow: {
    low: { grass: 4, flowers: 3, sedge: 0.6 },
    middle: { flowers: 3, grass: 2.5, bush: 1.2, fireweed: 0.6 },
    edge: { shrub: 3, bush: 2, birchling: 1, fern: 1.5, stone: 0.6 },
    beach: { sedge: 2, grass: 2, pebble: 1.2, log: 0.3 },
    clumps: 0.07, reeds: 0.4, lilies: 0.2, blooms: [WHITE, YELLOW, MAUVE, ORANGE], grassTint: [1.04, 1.06, 0.9], logTint: [1, 1, 1],
    scenes: { ring: 2, cutover: 1, firepit: 1, fallen: 1 }, sceneCount: 4, clumpSize: 1,
  },
  clearing: {
    low: { grass: 4, fireweed: 0.8, flowers: 1, moss: 0.6, stump: 0.12 },
    middle: { shrub: 2.5, grass: 2.2, fireweed: 1.6, fern: 1.2 },
    edge: { shrub: 3, birchling: 2, log: 1.5, stump: 1, fern: 1 },
    beach: { sedge: 2, grass: 2, pebble: 1, log: 0.6 },
    clumps: 0.065, reeds: 0.5, lilies: 0.2, blooms: [WHITE, PINK, YELLOW], grassTint: [1.04, 1, 0.86], logTint: [0.85, 0.82, 0.78],
    scenes: { cutover: 3, fallen: 1, firepit: 1, ring: 1 }, sceneCount: 4, clumpSize: 1,
  },
  works: {
    low: { grass: 3, pebble: 3, sedge: 1.5, fireweed: 0.4, moss: 0.4 },
    middle: { grass: 2.5, sedge: 2.5, bush: 1.2, shrub: 0.8, fireweed: 0.6 },
    edge: { shrub: 2, log: 2, stone: 1.5, birchling: 1, bush: 1 },
    beach: { pebble: 3, sedge: 2, log: 1.2, stone: 1 },
    clumps: 0.065, reeds: 0.3, lilies: 0.05, blooms: [YELLOW, WHITE], grassTint: [1.08, 1.02, 0.82], logTint: [0.75, 0.68, 0.6],
    scenes: { rockpile: 2, fallen: 1, firepit: 1, cutover: 1 }, sceneCount: 3, clumpSize: 0.9,
  },
  rock: {
    low: { moss: 3, pebble: 2, grass: 2.5, sedge: 1, stone: 0.8 },
    middle: { bush: 3, stone: 2, moss: 2, grass: 1.8, fern: 1.2, sedge: 1 },
    edge: { rock: 3, spruceling: 2.5, bush: 2, log: 1, fern: 1 },
    beach: { pebble: 3, stone: 1.5, sedge: 1, log: 0.4 },
    clumps: 0.08, reeds: 0.1, lilies: 0, blooms: [YELLOW, WHITE], grassTint: [1.05, 1, 0.82], logTint: [0.85, 0.85, 0.85],
    scenes: { rockpile: 3, mossy: 2, ring: 1, tangle: 1 }, sceneCount: 4, clumpSize: 0.85,
  },
  gravel: {
    low: { pebble: 3, sedge: 2.5, grass: 2.5, moss: 0.6 },
    middle: { sedge: 3, grass: 2, bush: 2, fireweed: 0.4 },
    edge: { shrub: 2, bush: 2, log: 1.5, stone: 1.5, birchling: 1 },
    beach: { pebble: 4, log: 1.5, sedge: 1.5, stone: 1 },
    clumps: 0.065, reeds: 0.2, lilies: 0.05, blooms: [YELLOW, WHITE], grassTint: [1.06, 1.02, 0.86], logTint: [1.15, 1.12, 1.08],
    scenes: { rockpile: 2, fallen: 1, firepit: 2 }, sceneCount: 3, clumpSize: 0.9,
  },
  mossy: {
    low: { moss: 4, fern: 1.5, grass: 2, sedge: 1, pebble: 0.4 },
    middle: { fern: 5, sedge: 1.5, bush: 1, shrub: 1 },
    edge: { fern: 4, spruceling: 2, log: 2, rock: 0.8, shrub: 1 },
    beach: { sedge: 3, grass: 1, pebble: 1.5, log: 1 },
    clumps: 0.07, reeds: 0.4, lilies: 0.1, blooms: [WHITE], grassTint: [0.92, 1.02, 0.95], logTint: [0.7, 0.75, 0.68],
    scenes: { fallen: 3, mossy: 2, tangle: 1 }, sceneCount: 4, clumpSize: 1.15,
  },
};

const VARIANT_BLOOMS: [number, number, number][][] = [[WHITE, YELLOW], [MAUVE, WHITE], [YELLOW, ORANGE], [PINK, WHITE], [BLUE, WHITE, YELLOW]];

/** An island's character: its kind's mix, bent by the Fog and by its own seed. Pure. */
export function characterFor(island: IslandDefinition): Character {
  const id = characterOf(island);
  const base = BASE[id];
  const random = seededRandom(hashText(`${island.id}.character`));
  const bend = (weights: Weights, spread: number): Weights => Object.fromEntries(Object.entries(weights).map(([kind, weight]) => [kind, (weight as number) * (1 - spread + random() * spread * 2)]));
  const character: Character = {
    ...base, id,
    low: bend(base.low, 0.4), middle: bend(base.middle, 0.45), edge: bend(base.edge, 0.3), beach: bend(base.beach, 0.4),
    clumps: base.clumps * (0.9 + random() * 0.25),
    clumpSize: base.clumpSize * (0.85 + random() * 0.35),
    blooms: random() < 0.5 ? base.blooms : [...base.blooms.slice(0, 1), ...VARIANT_BLOOMS[Math.floor(random() * VARIANT_BLOOMS.length)]],
    grassTint: base.grassTint.map((value) => value * (0.95 + random() * 0.1)) as [number, number, number],
  };
  if (island.regionId === 'fog' && id !== 'mossy') {
    character.low = { ...character.low, moss: (character.low.moss ?? 0) + 2 };
    character.middle = { ...character.middle, fern: (character.middle.fern ?? 0) + 2 };
  }
  return character;
}

/** Pick from weights with a roll 0 to 1. */
export function pick<T extends string>(weights: Partial<Record<T, number>>, roll: number): T | null {
  const entries = Object.entries(weights) as [T, number][];
  const total = entries.reduce((sum, [, weight]) => sum + Math.max(0, weight), 0);
  if (total <= 0) return null;
  let value = roll * total;
  for (const [kind, weight] of entries) {
    value -= Math.max(0, weight);
    if (value < 0) return kind;
  }
  return entries[entries.length - 1][0];
}
