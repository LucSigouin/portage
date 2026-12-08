/**
 * The camp things (wave B, Luc 2026-12-08: "i want to be able to place things down on the ground and then interact
 * with them"): the firebox, the workbench, the smoker, the forge, the planter and the rain catcher. Until then they
 * were bolted onto the canoe. Now each is made by hand from the same cost with the same tools, carried as one thing
 * (a key item of the crew's: no pack slot, never lost), set down on the ground (`sim/placed.ts`), walked up to and
 * used with what the player carries.
 *
 * A placed thing has a place, a turn and a kind, and can be picked up whole: the packed camp (a later wave) folds
 * them up by those three.
 */
import type { Footprint } from './footprints.ts';
import { rectangleFootprint } from './footprints.ts';
import type { ItemAmount, ItemId, PlaceableId, StationId, ToolId } from './types.ts';

const amount = (itemId: ItemId, count: number): ItemAmount => ({ itemId, count });

export interface PlaceableDefinition {
  id: PlaceableId;
  name: string;
  /** The words on its card and in the crafting list. */
  description: string;
  cost: ItemAmount[];
  tools: ToolId[];
  /** The crafting station it is, or null (the planter and the rain catcher work by themselves). */
  station: Exclude<StationId, 'hands'> | null;
  /** Width (along its own x) and depth (along its own z) on the ground, metres: what blocks a walker. */
  size: { width: number; depth: number };
}

/** In the order the canoe listed them. */
const LIST: PlaceableDefinition[] = [
  {
    id: 'firebox', name: 'Firebox', station: 'fire',
    cost: [amount('stone', 6), amount('clay', 4), amount('scrap_metal', 2)], tools: ['hammer'],
    description: 'A clay-lined hearth on a stone slab. Set it down where you want a fire: to cook at and to sit by.',
    size: { width: 1, depth: 1 },
  },
  {
    id: 'workbench', name: 'Workbench', station: 'bench',
    cost: [amount('plank', 6), amount('nails', 4), amount('scrap_metal', 1)], tools: ['hammer', 'saw'],
    description: 'A bench and vice. Set it down and saw and sew at it.',
    size: { width: 1.5, depth: 1 },
  },
  {
    id: 'smoker', name: 'Smoker', station: 'smoker',
    cost: [amount('plank', 3), amount('clay', 3), amount('stone', 2), amount('scrap_metal', 2)], tools: ['hammer'],
    description: 'A clay smoke box. Turns fish and apples into food that keeps.',
    size: { width: 1, depth: 1 },
  },
  {
    id: 'forge', name: 'Forge', station: 'forge',
    cost: [amount('stone', 6), amount('clay', 4), amount('metal_sheet', 1), amount('bellows', 1)], tools: ['hammer'],
    description: 'A hearth with Tink’s bellows. Work metal without sailing back to her.',
    size: { width: 1.5, depth: 1 },
  },
  {
    id: 'planter', name: 'Planter', station: null,
    cost: [amount('plank', 3), amount('clay', 2), amount('seeds', 3)], tools: ['hammer'],
    description: 'A box of earth. Berries and roots each morning, where it stands.',
    size: { width: 1.5, depth: 1 },
  },
  {
    id: 'rain_catcher', name: 'Rain catcher', station: null,
    cost: [amount('cloth', 2), amount('plank', 2), amount('rope', 1), amount('tin_can', 1)], tools: ['hammer'],
    description: 'A cloth funnel on a frame. Rain becomes clean water in its pail.',
    size: { width: 1, depth: 1 },
  },
];

export const PLACEABLES: Record<PlaceableId, PlaceableDefinition> = Object.fromEntries(
  LIST.map((definition) => [definition.id, definition]),
) as Record<PlaceableId, PlaceableDefinition>;

export const PLACEABLE_IDS: PlaceableId[] = LIST.map((definition) => definition.id);

/** True for an item that is one of the camp things, carried. */
export function isPlaceable(itemId: string): itemId is PlaceableId {
  return Object.prototype.hasOwnProperty.call(PLACEABLES, itemId);
}

/** The camp thing that is a crafting station, by station. */
export function placeableFor(station: StationId): PlaceableId | null {
  return LIST.find((definition) => definition.station === station)?.id ?? null;
}

/** Its footprint, centred on where it stands, in its own frame: whole cells round its size. */
export function placeableFootprint(id: PlaceableId): Footprint {
  return rectangleFootprint(PLACEABLES[id].size.width, PLACEABLES[id].size.depth);
}

/** Half the longest way across its footprint: a circle round it. */
export function placeableReach(id: PlaceableId): number {
  const { width, depth } = PLACEABLES[id].size;
  return Math.hypot(width, depth) / 2;
}
