/**
 * The country the game is played in: the lake layout Luc picked, and where each of the 25 places sits on it.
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
 * The name of this world in a save. Older maps need an explicit migration before loading. Raise the number whenever a place moves or the ground changes.
 */
export const WORLD_ID = 'lakes-c-7';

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
  /** The place's middle stands this many metres inland of the slot's spot, away from its landing. */
  inland?: number;
  /** The way inland is turned this far from "straight away from the landing", radians: toward where the land is. */
  inlandTurn?: number;
  /** The radius of dry ground the place's plan may fill around its middle, metres. Without it: the slot's own room. */
  room?: number;
  /** The same for the plan's across radius alone, where the dry ground is longer one way than the other. Without it: `room`. */
  roomAcross?: number;
  rise?: SeatRise;
  /**
   * The place stands alone on an islet whose dry ground and shallows reach this many metres past its plan's rim at the
   * most (the islet, and `BUSH_REACH_OUT` over the water past it).
   * Off the islet its rim makes no place divide in the shore band (`sim/country.ts`, `bushAt`): water lies between it
   * and every other place, so the band on a mainland shore facing it is not thinned for it. The lore's two islet
   * places have it; the four older ones (Gull Rock, Windbound Rock, Drying Rocks, Trout Dam) keep the divides the
   * thick bush was measured with.
   */
  alone?: number;
}

const degrees = (angle: number): number => (angle * Math.PI) / 180;

/**
 * The 25 places on layout C, each with the room it needs: a place on the mainland has land behind it, so its middle
 * stands `inland` of its slot, far enough for a plan of its old size (cut to `room`) to lie whole on dry ground with a
 * straight dry way up from its landing. The numbers come from a survey of the ground
 * (`scratch/map/s3b/tools/survey.ts`); `tests/seats.test.ts` holds every one of them to the ground.
 *
 * The lore's seats (`scratch/map/lore/LORE.md`, section 7; `BUILD.md`, section 1): 25 places. Five stand on
 * side lakes, reached over a carry (wave 7): Trout Dam, The Blue Burn, Plane Bay, Boom Bay and Leaning Pine.
 */
export const SEATS: Readonly<Record<IslandId, Seat>> = {
  // c-foot
  home_knoll: { slot: 'c-01', inland: 52, inlandTurn: degrees(20), room: 58 },
  // c-braid-south
  cabin_roofs: { slot: 's-03', inland: 40, room: 46 },
  birch_islet: { slot: 'c-06', inland: 32, room: 42 },
  // Odile's full clearing above the head of Wishbone's eastern bay.
  orchard_hill: { slot: 'c-04', inland: 64, room: 72 },
  the_boathouse: { slot: 'c-05', inland: 44, room: 52 },
  // Gull Rock. The islet c-i8 has 0.5 ha of dry ground, 56 m across at its widest: a bare islet, its machines gone to
  // Camp Nine.
  silo_twins: { slot: 'c-24', inland: 2, inlandTurn: degrees(-90), room: 20, roomAcross: 22 },
  // Supper Rock, on the seat Trout Dam left (wave 7): a granite shelf on the big island c-i1 (2.2 ha), 22 m in from its
  // slot, a plan of 36 by 30 (survey: dry from 0.4 to 4.2 m). The survey's 40 stood 77 m of ground from Pointer
  // Landing's plan, under the 80 the places keep (`tests/world.test.ts`).
  supper_rock: { slot: 'c-03', inland: 22, room: 36 },
  // c-waist
  // Bell Dock. The slot c-09 stands 132 m past the Reach's door, and the chop ramps in over 80 m: a bare canoe ran
  // aground 43 m from its landing with the hull at the brim, not swamped (builder 3d's fault 6). So Bell Dock has a
  // seat of our own 90 m further along the same north shore (`s-02`, 214 m past the door), where the same canoe is
  // swamped on the way, and the lore keeps it there for good. `c-09` is bare shore.
  steeple_rock: { slot: 's-02', inland: 44, room: 46 },
  // Camp Nine: 72 m of room holds the smithy, the cook shack, the bunkhouse and the office.
  scrapyard_bar: { slot: 'c-07', inland: 64, room: 72 },
  // Windbound Rock. The islet c-i4 has 0.44 ha, about 36 m each way from its middle: the struck pine and its rock.
  pylon_line: { slot: 'c-08', inland: 6, room: 32 },
  // Last Calm, a flat rock on the Draw's south bank, where the water is still Whitecap Lake's chop: the last water one
  // float holds. No slot of the waist is free, so it has a seat of our own (`OWN_SLOTS`). Its plan keeps the bridge's
  // old 17 by 60 (the lore says it may shrink to 16: nothing gains by it, and the seat, its survey and its bush stay).
  truss_bridge: { slot: 's-01', inland: 54, inlandTurn: degrees(10), room: 60 },
  // c-braid-north
  quarry_face: { slot: 'c-12', inland: 70, inlandTurn: Math.PI / 12, room: 45, rise: { height: 30, radius: 100 } },
  // The land behind c-11 is a neck between two waters: the ridge stands to the south-east of the slot, where it is widest.
  fire_tower_ridge: { slot: 'c-11', inland: 70, inlandTurn: Math.PI / 3, room: 40, rise: { height: 26, radius: 90 } },
  // Drying Rocks: bare granite on the big island's west side.
  dam_crest: { slot: 'c-10', inland: 64, inlandTurn: degrees(10), room: 72 },
  // Otter Rock. The islet c-i7 is 16 to 45 m from its slot's spot to the waterline, longest toward its landing (the
  // north face, where the otters' slide is): the plan stands 20 m toward the landing, so its beach is 8 m.
  // Without `alone`, the divide between its rim and The Diggings' thinned the band at the quarry's beach to nothing.
  otter_rock: { slot: 'c-14', inland: -20, inlandTurn: degrees(-30), room: 20, alone: 30 },
  // c-head
  // Fogbound: a gravel landing at the end of the east arm.
  fogbound: { slot: 'c-18', inland: 14, room: 30, roomAcross: 24 },
  // Wolf Sand: the sand beach at the tip of the west arm. 22 m in (the survey's first fit was 18) stands its middle
  // 1.6 m up, over the 1.5 m every low place has (`tests/world.test.ts`).
  wolf_sand: { slot: 'c-17', inland: 22, room: 36, roomAcross: 26 },
  // Dad's Lean-To, on the ridge below the cairn: the seat The Beacon held, its rise and its camp trail (`c-t-beacon`
  // in `data/lakes.ts`, the switchback up to the fire) and all.
  dads_lean_to: { slot: 'c-15', inland: 80, room: 55, rise: { height: 30, radius: 100 } },
  // The Cairn, on bare rock at the top of the lake (`COUNTRY.goal`). The goal's own spot is a flat 0.25 m over the
  // water: the first ground that holds a plan lies west along the shore.
  the_beacon: { slot: 'goal', inland: 72, inlandTurn: degrees(-90), room: 16 },
  // Whistle Rock. The islet c-i5 is 14.5 to 21.5 m from its middle to the waterline: a plan of 14, the smallest place.
  whistle_rock: { slot: 'c-16', inland: 2, inlandTurn: degrees(-75), room: 14, alone: 24 },
  // The side lakes (wave 7), each reached over its carry (`c-p1` to `c-p5` in `data/lakespots.ts`), each surveyed
  // (`scratch/map/wave7/side-lakes/tools/survey.ts`; the numbers in `NOTES.md` there).
  // Trout Dam, on Hourglass Pond (`c-s1`) for good: 54 m in, a round 60 (dry from 0.7 to 13.8 m).
  heron_marsh: { slot: 'c-19', inland: 54, room: 60 },
  // The Blue Burn, on Button Lake (`c-s2`): the burn climbs to the south-east of the slot, 50 by 40.
  blue_burn: { slot: 'c-20', inland: 34, inlandTurn: degrees(-45), room: 52 },
  // Plane Bay, on Fishhook Lake (`c-s3`): 44 by 30, 22 m in.
  plane_bay: { slot: 'c-21', inland: 22, inlandTurn: degrees(-30), room: 46 },
  // Boom Bay, on Sliver Lake (`c-s4`): the slot's own spot is a wet bar (0.25 m), so the gravel stands 44 m in, 44 by 26.
  boom_bay: { slot: 'c-22', inland: 44, inlandTurn: degrees(10), room: 46 },
  // Leaning Pine, on Rabbit Ears (`c-s5`): 34 by 28, 20 m in.
  leaning_pine: { slot: 'c-23', inland: 20, inlandTurn: degrees(-45), room: 36 },
};

/**
 * Seats of our own, where the lake data has no slot to give: a spot on dry ground and its landing on the water, as the
 * lake data writes a slot.
 * - `s-01`: the south bank of the narrows `c-n3`, 160 m from its waist end, where its water is still the Reach's.
 * - `s-02`: the north shore of the waist, 90 m west of `c-09`: far enough past the Reach's door for the chop to gate it.
 * - `s-03`: Chopping Block on the west shore between Birch Point and Pointer Landing. The old c-02 is bare.
 */
export const OWN_SLOTS: readonly LakePlace[] = [
  { id: 's-03', waterId: 'c-braid-south', x: -68, z: 805, room: 14, landing: { x: -42, z: 805 } },
  { id: 's-01', waterId: 'c-waist', x: -242.5, z: 71.5, room: 16, landing: { x: -252.1, z: 41 } },
  { id: 's-02', waterId: 'c-waist', x: -333, z: 438.7, room: 14, landing: { x: -318, z: 412.7 } },
];

/**
 * The top of the lake (`COUNTRY.goal`) as a slot, for the place that stands there: The Cairn. Its room is the least a
 * slot of the lake data gives a mainland place.
 */
export const GOAL_SLOT: LakePlace = { id: 'goal', waterId: COUNTRY.goal.waterId, x: COUNTRY.goal.x, z: COUNTRY.goal.z, room: 16, landing: COUNTRY.goal.landing };

const SLOTS_BY_ID: Readonly<Record<string, LakePlace>> = Object.fromEntries([...COUNTRY.places, ...OWN_SLOTS, GOAL_SLOT].map((place) => [place.id, place]));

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
  // 6 lattice nodes at -456 to -452, -972 to -964 on Hush Lake's west shore, a cell in from the band: left when Wolf
  // Sand, Dad's Lean-To and Whistle Rock were seated and the place divides moved (the lore's places).
  { x: -454, z: -968, radius: 8 },
  // 7 nodes at -460 to -452, -1012 to -1004, 16 m in from the band, from the same move.
  { x: -456, z: -1008, radius: 10 },
  // 6 nodes from -748, 356, south of Sliver Lake's foot: left when the side lakes' places were seated (wave 7) and the
  // place divides moved again.
  { x: -744, z: 360, radius: 10 },
];
