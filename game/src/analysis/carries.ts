/**
 * The side lakes' places (wave 7) for the solvability analysis: a place on a side lake is reached over its carry, not
 * by water from the start, so the water flood of `getIslandAccess` (`bot/navigation.ts`) never finds it. The bot does
 * not portage yet (wave 8), so the bot's own table is left as it is; the analysis adds the carries here.
 *
 * A carry starts on a main water and ends on its side lake. The canoe that reaches such a place is the least that
 * reaches the main water's own places (the carry's near end lies on that water: `tests/seats.test.ts` holds it there
 * by the same flood) and paddles the side lake's own water (its region: roughness and fog).
 */
import { COUNTRY, seatSlot } from '../data/country.ts';
import { ISLANDS, REGIONS_BY_ID } from '../data/world.ts';
import type { IslandId } from '../data/types.ts';
import type { IslandAccess } from '../bot/navigation.ts';

/** The side lakes' places and the canoe that reaches each over its carry, from the water flood's table. */
export function carryAccess(byWater: Readonly<Partial<Record<IslandId, IslandAccess>>>): Partial<Record<IslandId, IslandAccess>> {
  const result: Partial<Record<IslandId, IslandAccess>> = {};
  for (const island of ISLANDS) {
    const waterId = seatSlot(island.id).waterId;
    const water = COUNTRY.waters.find((each) => each.id === waterId);
    if (!water || water.kind !== 'side') continue;
    const carry = COUNTRY.links.find((link) => link.kind === 'portage' && link.to === waterId);
    if (!carry || carry.kind !== 'portage') continue;
    // The places on the carry's main water, and the least canoe that reaches one of them.
    const near = ISLANDS.filter((other) => seatSlot(other.id).waterId === carry.from)
      .map((other) => byWater[other.id])
      .filter((access): access is IslandAccess => access !== undefined)
      .sort((first, second) => Number(first.fogGear) - Number(second.fogGear) || first.stability - second.stability)[0];
    if (!near) continue;
    const region = REGIONS_BY_ID[water.regionId];
    result[island.id] = {
      stability: Math.max(near.stability, region.roughness),
      fogGear: near.fogGear || region.fogWall,
    };
  }
  return result;
}
