/**
 * The country the game is played in: the lake layout Luc picked, and where each of the 15 places sits on it.
 *
 * `COUNTRY` is layout C, the braid (`data/lakes.ts`). `SEATS` names the slot of the lake data each place stands on.
 * `data/world.ts` reads both to give every place its centre, its size, its turn and its landing; `sim/country.ts`
 * bakes the ground from `COUNTRY` and adds each seat's rise.
 */
import { LAKE_LAYOUTS_BY_ID } from './lakes.ts';
import type { LakeLayout, LakePlace } from './lakes.ts';
import type { IslandId } from './types.ts';

/** The layout the game is played on. */
export const COUNTRY: LakeLayout = LAKE_LAYOUTS_BY_ID.c;

/**
 * The name of this world in a save. A save carrying another name is refused, never loaded: its people would stand
 * in a hillside. Raise the number whenever a place moves or the ground changes.
 */
export const WORLD_ID = 'lakes-c-1';

/** A hill a tall place stands on: a smooth dome added to the lake country's ground, never moving a shore. */
export interface SeatRise {
  /** Metres added at the place's middle. */
  height: number;
  /** The dome is gone this far from the middle, metres. */
  radius: number;
}

export interface Seat {
  /** The slot of `COUNTRY.places` the place stands on. */
  slot: string;
  /**
   * Where the lore sends the place for good, when that is not `slot`: a slot on a side lake (out of reach until the
   * portage, stage 6), `goal`, or `none` for a place the lore lets go (stage 8). Recorded here, not used yet.
   */
  finalSlot?: string;
  /** The place's middle stands this many metres inland of the slot's spot, away from its landing. */
  inland?: number;
  /** The way inland is turned this far from "straight away from the landing", radians: toward where the land is. */
  inlandTurn?: number;
  /** The radius of dry ground the place's plan may fill around its middle, metres. Without it: the slot's own room. */
  room?: number;
  rise?: SeatRise;
}

/**
 * The 15 places on layout C. The lore's seats (`scratch/portage/map/lore/LORE.md`, section 7) where they are on a
 * main lake. The rest take a free seat on the main chain, in water no rougher than their old region's, so today's
 * quests can still be finished by canoe alone and in their order.
 */
export const SEATS: Readonly<Record<IslandId, Seat>> = {
  // c-foot
  home_knoll: { slot: 'c-01' },
  cabin_roofs: { slot: 'c-02' },
  // c-braid-south
  birch_islet: { slot: 'c-06' },
  orchard_hill: { slot: 'c-04' },
  the_boathouse: { slot: 'c-05' },
  silo_twins: { slot: 'c-03', finalSlot: 'none' },
  heron_marsh: { slot: 'c-24', finalSlot: 'c-19' },
  // c-waist
  steeple_rock: { slot: 'c-09' },
  scrapyard_bar: { slot: 'c-07' },
  pylon_line: { slot: 'c-08', finalSlot: 'none' },
  // c-braid-north
  truss_bridge: { slot: 'c-13', finalSlot: 'none' },
  quarry_face: { slot: 'c-12', inland: 70, inlandTurn: Math.PI / 12, room: 45, rise: { height: 30, radius: 100 } },
  // The land behind c-11 is a neck between two waters: the ridge stands to the south-east of the slot, where it is widest.
  fire_tower_ridge: { slot: 'c-11', inland: 70, inlandTurn: Math.PI / 3, room: 40, rise: { height: 26, radius: 90 } },
  dam_crest: { slot: 'c-10', finalSlot: 'none' },
  // c-head
  the_beacon: { slot: 'c-15', finalSlot: 'goal', inland: 80, room: 55, rise: { height: 30, radius: 100 } },
};

const SLOTS_BY_ID: Readonly<Record<string, LakePlace>> = Object.fromEntries(COUNTRY.places.map((place) => [place.id, place]));

/** The slot of the lake data a place stands on. */
export function seatSlot(placeId: IslandId): LakePlace {
  const slot = SLOTS_BY_ID[SEATS[placeId].slot];
  if (!slot) throw new Error(`No slot ${SEATS[placeId].slot} in layout ${COUNTRY.id}`);
  return slot;
}

/** The middle of a seated place, world metres: the slot's spot, moved inland where the seat says so. */
export function seatCenter(placeId: IslandId): { x: number; z: number } {
  const slot = seatSlot(placeId);
  const inland = SEATS[placeId].inland ?? 0;
  if (inland === 0) return { x: slot.x, z: slot.z };
  const away = Math.atan2(slot.z - slot.landing.z, slot.x - slot.landing.x) + (SEATS[placeId].inlandTurn ?? 0);
  return { x: slot.x + Math.cos(away) * inland, z: slot.z + Math.sin(away) * inland };
}

/** The radius of dry ground a place's plan may fill around its middle, metres. */
export function seatRoom(placeId: IslandId): number {
  return SEATS[placeId].room ?? seatSlot(placeId).room;
}

/** Every rise, with its middle: what `sim/country.ts` adds to the lake ground. */
export const RISES: readonly { x: number; z: number; height: number; radius: number }[] = (Object.keys(SEATS) as IslandId[])
  .filter((placeId) => SEATS[placeId].rise)
  .map((placeId) => ({ ...seatCenter(placeId), ...(SEATS[placeId].rise as SeatRise) }));
