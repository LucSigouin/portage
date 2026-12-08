/**
 * The bot's water access tables, pinned: which boat each island and each carry needs. Both are made by the one water
 * flood in `bot/navigation.ts`, so a change to that flood (a third way out of a cell, a wider canoe) shows here.
 * Before 2026-12-07 this was a one-off check outside the repo (`scratch/revamp/cut1/tools/access.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import { getCarryAccess, getIslandAccess } from '../src/bot/navigation.ts';

const BOAT = (stability: number, fogGear = false) => ({ stability, fogGear });

const ISLANDS = {
  home_knoll: BOAT(1), cabin_roofs: BOAT(1), birch_islet: BOAT(1), orchard_hill: BOAT(1), the_boathouse: BOAT(1),
  supper_rock: BOAT(1), silo_twins: BOAT(1),
  steeple_rock: BOAT(2), pylon_line: BOAT(2), scrapyard_bar: BOAT(2), truss_bridge: BOAT(2),
  dam_crest: BOAT(3), otter_rock: BOAT(3), quarry_face: BOAT(3), fire_tower_ridge: BOAT(3),
  fogbound: BOAT(3, true), wolf_sand: BOAT(3, true), dads_lean_to: BOAT(3, true), the_beacon: BOAT(3, true), whistle_rock: BOAT(3, true),
};

const CARRIES = {
  heron_marsh: BOAT(1), blue_burn: BOAT(1), boom_bay: BOAT(2), plane_bay: BOAT(3), leaning_pine: BOAT(3, true),
};

describe('the boat each place needs, by the water flood', () => {
  it('is the same for every island', () => {
    expect(getIslandAccess()).toEqual(ISLANDS);
  });
  it('is the same for every carry', () => {
    expect(getCarryAccess()).toEqual(CARRIES);
  });
});
