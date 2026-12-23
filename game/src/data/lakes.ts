/**
 * The lake chain: canoe country written down as data. One layout, C, the braid: the game's
 * world (`COUNTRY`, `data/country.ts`). Layouts A and B, drawn beside it to choose from, went
 * on 2026-12-07.
 *
 * A layout is a mainland with lakes cut into it:
 * each lake is a union of simple pieces, the pure functions of `sim/lakes.ts` turn the
 * pieces into ragged shores, ground heights and water you can or cannot reach.
 *
 * Axes are the game's: x east, z south. North is -z. Metres.
 */
import type { RegionId } from './types.ts';
import { LAKE_SPOTS } from './lakespots.ts';

/** The world box, the same as today's valley. */
export const LAKE_BOX = { westX: -1100, eastX: 1100, northZ: -1500, southZ: 1500 } as const;

/** Land that must lie between any water and the edge of the box, metres. */
export const LAKE_EDGE_MARGIN = 60;

/**
 * One piece of a shape: a segment from (ax, az) to (bx, bz) with a radius at each end,
 * written `[ax, az, ar, bx, bz, br]`. A segment of no length is a disc.
 */
export type LakePiece = readonly [ax: number, az: number, ar: number, bx: number, bz: number, br: number];

export interface LakePoint { x: number; z: number }

export interface LakeWater {
  id: string;
  /** `main` waters carry the main quest north. `side` waters are reached on foot only. */
  kind: 'main' | 'side';
  /** Sets how rough the water is, as today's bands do: shallows, reach, narrows, fog, south to north. */
  regionId: RegionId;
  pieces: readonly LakePiece[];
}

export interface LakeNarrows {
  id: string;
  kind: 'narrows';
  from: string;
  to: string;
  /** Water of its own joining the two lakes. Empty when the lakes open straight into each other. */
  pieces: readonly LakePiece[];
}

export interface LakePortage {
  id: string;
  kind: 'portage';
  from: string;
  to: string;
  /** The walked trail, first point on the shore of `from`, last on the shore of `to`. */
  path: readonly LakePoint[];
}

export type LakeLink = LakeNarrows | LakePortage;

/**
 * A walked trail on one shore, no portage: from a place's beach up to its camp, where the band of the shore alone
 * does not take a walker there (a hill). The thick bush is walkable within `TRAIL_HALF_WIDTH` of it, and its line
 * is cut into the ground at a walkable grade (`sim/country.ts`). The map draws it dashed, as a portage.
 */
export interface LakeTrail {
  id: string;
  kind: 'trail';
  /** The game's place it serves (`data/country.ts`, `SEATS`): its first point is on that place's beach, its last at its camp. */
  placeId: string;
  path: readonly LakePoint[];
}

export interface LakeIsland {
  id: string;
  waterId: string;
  pieces: readonly LakePiece[];
}

/** A slot for a camp, a landmark or a quest. */
export interface LakePlace {
  id: string;
  waterId: string;
  /** Set when the place is on an island. */
  islandId?: string;
  x: number;
  z: number;
  /** Dry ground around the spot, metres. */
  room: number;
  /** Where a canoe comes ashore for it: a point on the water. */
  landing: LakePoint;
}

export interface LakeEnd {
  waterId: string;
  /** The mark on the shore. */
  x: number;
  z: number;
  /** The water in front of it. */
  landing: LakePoint;
}

export interface LakeLayout {
  id: 'c';
  name: string;
  /** Seeds the shore wobble. Change it and every bay moves. */
  seed: number;
  waters: readonly LakeWater[];
  links: readonly LakeLink[];
  /** Trails from a beach up to a camp (`LakeTrail`). The portages' trails are in `links`. */
  trails: readonly LakeTrail[];
  islands: readonly LakeIsland[];
  places: readonly LakePlace[];
  /** Ids of the main waters, south to north, as the main quest crosses them. */
  mainLine: readonly string[];
  spawn: LakeEnd;
  goal: LakeEnd;
}

/** The hand-drawn part of a layout. Its portages, places, spawn and goal, snapped onto its shores, are in `lakespots.ts`. */
type LakeShape = Pick<LakeLayout, 'id' | 'name' | 'seed' | 'waters' | 'islands' | 'mainLine'> & { narrows: readonly LakeNarrows[] };

/**
 * C, the braid. The main line splits round a big island, joins at a waist, and splits round
 * a second big island: two ways north, twice. Both ways round an island are the same water.
 */
const SHAPE_C: LakeShape = {
  id: 'c',
  name: 'The braid',
  seed: 2753,
  mainLine: ['c-foot', 'c-braid-south', 'c-waist', 'c-braid-north', 'c-head'],
  waters: [
    { id: 'c-foot', kind: 'main', regionId: 'shallows', pieces: [
      [-480, 1290, 70, -300, 1180, 90], [-300, 1180, 90, -150, 1235, 50], [-300, 1180, 90, -400, 1090, 38],
    ] },
    // No oval: a tight crooked west channel, a wide east channel, a basin at each end. The land between them is the big island.
    { id: 'c-braid-south', kind: 'main', regionId: 'shallows', pieces: [
      [150, 1000, 130, 330, 960, 110], [150, 1000, 130, 200, 1130, 45],
      [40, 950, 70, -40, 780, 55], [-40, 780, 55, 60, 620, 50], [60, 620, 50, 30, 480, 70],
      [330, 960, 110, 480, 760, 120], [480, 760, 120, 420, 540, 110], [480, 760, 120, 610, 840, 45],
      [30, 480, 70, 250, 440, 120], [250, 440, 120, 420, 540, 110], [250, 440, 120, 330, 300, 42],
      // A small landing cove on the south approach to Odile’s clearing.
      [215, 345, 32, 212, 314, 26],
    ] },
    { id: 'c-waist', kind: 'main', regionId: 'reach', pieces: [
      [-270, 330, 80, -470, 170, 95], [-470, 170, 95, -520, 310, 45], [-470, 170, 95, -420, 40, 60],
    ] },
    // The current runs up the tight east channel and back down the wide west channel.
    { id: 'c-braid-north', kind: 'main', regionId: 'narrows', pieces: [
      [60, -110, 90, 300, -90, 110], [300, -90, 110, 430, 10, 45],
      [60, -110, 90, 20, -330, 110], [20, -330, 110, 120, -560, 100], [20, -330, 110, -120, -400, 45],
      [300, -90, 110, 480, -200, 55], [480, -200, 55, 430, -380, 50], [430, -380, 50, 520, -520, 55], [520, -520, 55, 380, -640, 70],
      // The plunge pool below Fishhook Falls.
      [421, -66, 14, 436, -71, 13],
      [120, -560, 100, 380, -640, 70],
    ] },
    { id: 'c-head', kind: 'main', regionId: 'fog', pieces: [
      [-300, -900, 90, -400, -1100, 100], [-400, -1100, 100, -300, -1260, 80], [-400, -1100, 100, -580, -1040, 48], [-300, -900, 90, -130, -1000, 50],
    ] },
    // A narrow waist between two rooms.
    { id: 'c-s1', kind: 'side', regionId: 'shallows', pieces: [
      [-330, 800, 65, -420, 660, 34], [-420, 660, 34, -520, 540, 80], [-520, 540, 80, -680, 560, 40],
    ] },
    // A fat lake with an islet and a ragged north end.
    { id: 'c-s2', kind: 'side', regionId: 'shallows', pieces: [
      [790, 730, 65, 840, 540, 85], [840, 540, 85, 760, 420, 42],
    ] },
    // A point between a bay and a tail.
    { id: 'c-s3', kind: 'side', regionId: 'narrows', pieces: [
      [760, -150, 60, 800, -330, 80], [800, -330, 80, 720, -470, 48], [800, -330, 80, 900, -250, 40],
      // Fishhook’s winding outlet ends at the granite lip above the plunge pool.
      [477, -73, 15, 538, -59, 22], [538, -59, 22, 587, -84, 21], [587, -84, 21, 685, -142, 19], [685, -142, 19, 732, -153, 19],
    ] },
    // Long, thin and crooked, with a notch on the west.
    { id: 'c-s4', kind: 'side', regionId: 'reach', pieces: [
      [-760, 280, 55, -800, 100, 70], [-800, 100, 70, -720, -60, 45], [-800, 100, 70, -900, 60, 38],
    ] },
    // A tarn with two ears.
    { id: 'c-s5', kind: 'side', regionId: 'fog', pieces: [
      [150, -1040, 75, 220, -1200, 60], [220, -1200, 60, 350, -1230, 38], [150, -1040, 75, 250, -960, 36],
    ] },
  ],
  narrows: [
    { id: 'c-n1', kind: 'narrows', from: 'c-foot', to: 'c-braid-south', pieces: [[-300, 1180, 50, -20, 1000, 50]] },
    { id: 'c-n2', kind: 'narrows', from: 'c-braid-south', to: 'c-waist', pieces: [[30, 480, 55, -270, 330, 55]] },
    { id: 'c-n3', kind: 'narrows', from: 'c-waist', to: 'c-braid-north', pieces: [[-420, 40, 50, 60, -110, 50]] },
    { id: 'c-n4', kind: 'narrows', from: 'c-braid-north', to: 'c-head', pieces: [[180, -620, 50, -280, -880, 50]] },
  ],
  islands: [
    { id: 'c-i1', waterId: 'c-braid-south', pieces: [[200, 790, 60, 220, 640, 70]] },
    { id: 'c-i2', waterId: 'c-braid-north', pieces: [[240, -250, 60, 270, -430, 70]] },
    { id: 'c-i3', waterId: 'c-foot', pieces: [[-310, 1190, 28, -310, 1190, 28]] },
    { id: 'c-i4', waterId: 'c-waist', pieces: [[-460, 180, 28, -460, 180, 28]] },
    { id: 'c-i5', waterId: 'c-head', pieces: [[-380, -1090, 28, -380, -1090, 28]] },
    { id: 'c-i6', waterId: 'c-s2', pieces: [[835, 560, 26, 835, 560, 26]] },
    { id: 'c-i7', waterId: 'c-braid-north', pieces: [[20, -340, 28, 20, -340, 28]] },
    // A tongue of the mainland reaches into the mouth of the Long Narrows.
    { id: 'c-point', waterId: 'c-braid-north', pieces: [[8, -606, 16, 98, -612, 17]] },
    { id: 'c-i8', waterId: 'c-braid-south', pieces: [[470, 720, 30, 500, 650, 26]] },
  ],
};

/**
 * The camp trails of each layout, by hand: they hang on the seats of `data/country.ts` (a hill place stands inland of
 * its slot), so they move when a seat moves (`tests/bush.test.ts` checks each starts on its place's beach and ends at
 * its camp). Each is a switchback, three legs, long enough for its rise at a mean grade of 0.32 plus two level landings
 * of 20 m at its turns (`sim/country.ts`, `TRAIL_LANDING`): made by `s4rules/design-trails.test.ts.txt` in the notes.
 */
const CAMP_TRAILS: Record<LakeLayout['id'], readonly LakeTrail[]> = {
  c: [
    { id: 'c-t-fire-tower', kind: 'trail', placeId: 'fire_tower_ridge', path: [{ x: 548.2, z: -497.1 }, { x: 585.3, z: -496.7 }, { x: 544.2, z: -449.8 }, { x: 572.7, z: -461.8 }] },
    { id: 'c-t-beacon', kind: 'trail', placeId: 'dads_lean_to', path: [{ x: -512.5, z: -1192.5 }, { x: -495.8, z: -1227.6 }, { x: -556.8, z: -1185 }, { x: -549.4, z: -1229.4 }] },
    { id: 'c-t-quarry', kind: 'trail', placeId: 'quarry_face', path: [{ x: -76.2, z: -311.3 }, { x: -96.4, z: -272.3 }, { x: -154.4, z: -304.9 }, { x: -154.9, z: -275 }] },
  ],
};

function build(shape: LakeShape): LakeLayout {
  const spots = LAKE_SPOTS[shape.id];
  return {
    id: shape.id,
    name: shape.name,
    seed: shape.seed,
    waters: shape.waters,
    links: [...shape.narrows, ...spots.portages],
    trails: CAMP_TRAILS[shape.id],
    islands: shape.islands,
    places: spots.places,
    mainLine: shape.mainLine,
    spawn: spots.spawn,
    goal: spots.goal,
  };
}

export const LAKE_LAYOUTS: readonly LakeLayout[] = [build(SHAPE_C)];

export const LAKE_LAYOUTS_BY_ID: Readonly<Record<string, LakeLayout>> = Object.fromEntries(LAKE_LAYOUTS.map((layout) => [layout.id, layout]));
