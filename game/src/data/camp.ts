import type { ItemAmount, ItemId, StationId } from './types.ts';

/** The stations a player may build ashore and carry between islands. */
export type CampStation = Exclude<StationId, 'hands'> | 'bed';
export const CAMP_STATIONS: readonly CampStation[] = ['fire', 'bench', 'smoker', 'forge', 'bed'];
export const CAMP_NAMES: Record<CampStation, string> = { fire: 'Campfire', bench: 'Workbench', smoker: 'Smoker', forge: 'Forge', bed: 'Portable bed' };
export const CAMP_PACK_RANGE = 12;
export const CAMP_USE_RANGE = 6;
export const CAMP_RADIUS = 0.85;

export function isCampStation(value: unknown): value is CampStation {
  return CAMP_STATIONS.some((station) => station === value);
}

const amount = (itemId: ItemId, count: number): ItemAmount => ({ itemId, count });

/** Start with loose stones and wood. The first bench must work before the crew has a saw or a hammer. */
export const CAMP_COSTS: Record<CampStation, ItemAmount[]> = {
  fire: [amount('stone', 2), amount('driftwood', 2)],
  bench: [amount('driftwood', 3), amount('fiber', 2)],
  smoker: [amount('clay', 2), amount('driftwood', 2), amount('rope', 1)],
  forge: [amount('stone', 4), amount('clay', 2), amount('scrap_metal', 2)],
  bed: [amount('driftwood', 2), amount('cloth', 2), amount('rope', 1)],
};
