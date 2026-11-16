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
  /** The same for the plan's across radius alone, where the dry ground is longer one way than the other. Without it: `room`. */
  roomAcross?: number;
  rise?: SeatRise;
}

const degrees = (angle: number): number => (angle * Math.PI) / 180;

/**
 * The 15 places on layout C, each with the room it needs: a place on the mainland has land behind it, so its middle
 * stands `inland` of its slot, far enough for a plan of its old size (cut to `room`) to lie whole on dry ground with a
 * straight dry way up from its landing. The numbers come from a survey of the ground
 * (`scratch/portage/map/s3b/tools/survey.ts`); `tests/seats.test.ts` holds every one of them to the ground.
 *
 * The lore's seats (`scratch/portage/map/lore/LORE.md`, section 7) where they are on a
 * main lake. The rest take a free seat on the main chain, in water no rougher than their old region's, so today's
 * quests can still be finished by canoe alone and in their order.
 */
export const SEATS: Readonly<Record<IslandId, Seat>> = {
  // c-foot
  home_knoll: { slot: 'c-01', inland: 52, inlandTurn: degrees(20), room: 58 },
  cabin_roofs: { slot: 'c-02', inland: 40, room: 46 },
  // c-braid-south
  birch_islet: { slot: 'c-06', inland: 32, room: 42 },
  orchard_hill: { slot: 'c-04', inland: 64, inlandTurn: degrees(-20), room: 72 },
  the_boathouse: { slot: 'c-05', inland: 44, room: 52 },
  // The islet c-i8 has 0.5 ha of dry ground, 56 m across at its widest: the smallest place by its old plan and its
  // nodes takes it. The lore folds Silo Twins into another place (stage 8), so it is the one to stand small.
  silo_twins: { slot: 'c-24', finalSlot: 'none', inland: 2, inlandTurn: degrees(-90), room: 20, roomAcross: 22 },
  // The island c-i1 has 2.2 ha: room for the marsh and its 19 nodes.
  heron_marsh: { slot: 'c-03', finalSlot: 'c-19', inland: 60, room: 60 },
  // c-waist
  // The lore's slot c-09 stands 132 m past the Reach's door, and the chop ramps in over 80 m: a bare canoe ran aground
  // 43 m from its landing with the hull at the brim, not swamped (builder 3d's fault 6). Steeple Rock has a seat of our
  // own 90 m further along the same north shore (`s-02`, 214 m past the door), where the same canoe is swamped on the way.
  steeple_rock: { slot: 's-02', finalSlot: 'c-09', inland: 44, room: 46 },
  scrapyard_bar: { slot: 'c-07', inland: 64, room: 72 },
  // The islet c-i4 has 0.44 ha, about 36 m each way from its middle: the lore keeps the struck rock on it.
  pylon_line: { slot: 'c-08', finalSlot: 'none', inland: 6, room: 32 },
  // The bridge keeps its south end in the Reach, as in the old valley: the crystal for the radio is fetched from it in a
  // hull that cannot take the Narrows yet. No slot of the waist is free, so it has a seat of our own (`OWN_SLOTS`).
  truss_bridge: { slot: 's-01', finalSlot: 'none', inland: 54, inlandTurn: degrees(10), room: 60 },
  // c-braid-north
  quarry_face: { slot: 'c-12', inland: 70, inlandTurn: Math.PI / 12, room: 45, rise: { height: 30, radius: 100 } },
  // The land behind c-11 is a neck between two waters: the ridge stands to the south-east of the slot, where it is widest.
  fire_tower_ridge: { slot: 'c-11', inland: 70, inlandTurn: Math.PI / 3, room: 40, rise: { height: 26, radius: 90 } },
  dam_crest: { slot: 'c-10', finalSlot: 'none', inland: 64, inlandTurn: degrees(10), room: 72 },
  // c-head
  the_beacon: { slot: 'c-15', finalSlot: 'goal', inland: 80, room: 55, rise: { height: 30, radius: 100 } },
};

/**
 * Seats of our own, where the lake data has no slot to give: a spot on dry ground and its landing on the water, as the
 * lake data writes a slot. The ten slots on water a Reach hull can cross (`c-foot`, `c-braid-south`, `c-waist`) hold
 * ten places, and Truss Bridge is the eleventh that must be reached in such a hull.
 * - `s-01`: the south bank of the narrows `c-n3`, 160 m from its waist end, where its water is still the Reach's.
 * - `s-02`: the north shore of the waist, 90 m west of `c-09`: far enough past the Reach's door for the chop to gate it.
 */
export const OWN_SLOTS: readonly LakePlace[] = [
  { id: 's-01', waterId: 'c-waist', x: -242.5, z: 71.5, room: 16, landing: { x: -252.1, z: 41 } },
  { id: 's-02', waterId: 'c-waist', x: -333, z: 438.7, room: 14, landing: { x: -318, z: 412.7 } },
];

const SLOTS_BY_ID: Readonly<Record<string, LakePlace>> = Object.fromEntries([...COUNTRY.places, ...OWN_SLOTS].map((place) => [place.id, place]));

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

/** The same for the plan's across radius: the seat's own number where its ground is longer one way. */
export function seatRoomAcross(placeId: IslandId): number {
  return SEATS[placeId].roomAcross ?? seatRoom(placeId);
}

/** Every rise, with its middle: what `sim/country.ts` adds to the lake ground. */
export const RISES: readonly { x: number; z: number; height: number; radius: number }[] = (Object.keys(SEATS) as IslandId[])
  .filter((placeId) => SEATS[placeId].rise)
  .map((placeId) => ({ ...seatCenter(placeId), ...(SEATS[placeId].rise as SeatRise) }));

/**
 * Where the thick bush fills a hollow the shore's band left standing alone (`sim/country.ts`, `bushAt`): inside a
 * plug the ground is bush, `radius - distance` metres in. The band is measured from a wobbled shore, and where it
 * thins toward a divide a dip in that wobble can leave a patch of band a few metres off the real one: walkable ground
 * no walker reaches from a shore, and a trap for anyone put in the bush beside it (from walkable ground no step goes
 * into the bush). `tests/bush.test.ts` finds every such patch over the whole box and asks for none: when the layout
 * changes and it names one, plug it here.
 */
export const BUSH_PLUGS: readonly { x: number; z: number; radius: number }[] = [
  // 19 lattice nodes at -168 to -148, 268 to 288 (layout C), the band 26 m wide beside it and the patch 4 m off it.
  { x: -158, z: 278, radius: 16 },
];
