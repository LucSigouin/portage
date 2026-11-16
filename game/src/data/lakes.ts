/**
 * The lake chain: canoe country written down as data, in three layouts.
 *
 * Nothing in the game reads this yet. A layout is a mainland with lakes cut into it:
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
  id: 'a' | 'b' | 'c';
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

/** The hand-drawn part of a layout. Portages, places, spawn and goal are snapped onto its shores by `tools/lake-snap.mjs`. */
type LakeShape = Pick<LakeLayout, 'id' | 'name' | 'seed' | 'waters' | 'islands' | 'mainLine'> & { narrows: readonly LakeNarrows[] };

/**
 * A, the long arm. One great lake with long arms: a south arm from the launch, a bay,
 * a wide middle with an east arm, a north arm to the head. The waters open into each
 * other with no neck between them, so it reads as one lake.
 */
const SHAPE_A: LakeShape = {
  id: 'a',
  name: 'The long arm',
  seed: 4127,
  mainLine: ['launch-arm', 'lower-bay', 'broadwater', 'north-arm', 'headwater'],
  waters: [
    { id: 'launch-arm', kind: 'main', regionId: 'shallows', pieces: [
      [-380, 1310, 58, -60, 1130, 70], [-60, 1130, 70, 330, 980, 82], [-380, 1310, 58, -470, 1200, 38], [330, 980, 82, 405, 1045, 44], [-60, 1130, 70, 30, 1265, 48],
    ] },
    { id: 'lower-bay', kind: 'main', regionId: 'shallows', pieces: [
      [330, 980, 82, 60, 760, 110], [60, 760, 110, -300, 650, 105], [60, 760, 110, 150, 600, 100], [-300, 650, 105, -400, 500, 60], [60, 760, 110, -90, 905, 46],
    ] },
    { id: 'broadwater', kind: 'main', regionId: 'reach', pieces: [
      [150, 600, 100, 130, 330, 200], [130, 330, 200, 0, 40, 190], [130, 330, 200, -230, 250, 90],
      [200, 180, 150, 560, 60, 105], [560, 60, 105, 800, -120, 80], [800, -120, 80, 860, -330, 55],
      [0, 40, 190, 240, -130, 80], [-230, 250, 90, -430, 130, 55], [130, 330, 200, 410, 430, 58],
    ] },
    { id: 'north-arm', kind: 'main', regionId: 'narrows', pieces: [
      [0, 40, 190, -140, -230, 95], [-140, -230, 95, -480, -480, 80], [-480, -480, 80, -570, -760, 85],
      [-570, -760, 85, -330, -940, 75], [-480, -480, 80, -670, -430, 42], [-140, -230, 95, 30, -430, 48],
    ] },
    { id: 'headwater', kind: 'main', regionId: 'fog', pieces: [
      [-330, -940, 75, -90, -1110, 120], [-90, -1110, 120, 60, -1290, 95], [-90, -1110, 120, 220, -1060, 70],
      [60, -1290, 95, -120, -1340, 50], [-90, -1110, 120, -330, -1240, 48],
    ] },
    { id: 'west-pond', kind: 'side', regionId: 'shallows', pieces: [
      [-650, 880, 70, -700, 660, 85], [-700, 660, 85, -860, 560, 50], [-650, 880, 70, -800, 960, 42], [-860, 560, 50, -925, 480, 30], [-700, 660, 85, -640, 535, 34],
    ] },
    { id: 'east-lake', kind: 'side', regionId: 'shallows', pieces: [
      [600, 900, 70, 760, 720, 90], [760, 720, 90, 900, 760, 45], [760, 720, 90, 750, 540, 55],
    ] },
    { id: 'far-east', kind: 'side', regionId: 'narrows', pieces: [
      [840, -620, 75, 760, -820, 90], [760, -820, 90, 600, -900, 55], [840, -620, 75, 700, -560, 42],
    ] },
    { id: 'west-lake', kind: 'side', regionId: 'narrows', pieces: [
      [-880, -520, 60, -900, -640, 36], [-900, -640, 36, -888, -760, 72], [-888, -760, 72, -840, -900, 46], [-888, -760, 72, -785, -795, 36],
    ] },
    { id: 'high-tarn', kind: 'side', regionId: 'fog', pieces: [
      [560, -1180, 70, 760, -1290, 80], [560, -1180, 70, 520, -1320, 45], [760, -1290, 80, 880, -1180, 42],
    ] },
  ],
  narrows: [
    { id: 'a-n1', kind: 'narrows', from: 'launch-arm', to: 'lower-bay', pieces: [] },
    { id: 'a-n2', kind: 'narrows', from: 'lower-bay', to: 'broadwater', pieces: [] },
    { id: 'a-n3', kind: 'narrows', from: 'broadwater', to: 'north-arm', pieces: [] },
    { id: 'a-n4', kind: 'narrows', from: 'north-arm', to: 'headwater', pieces: [] },
  ],
  islands: [
    { id: 'a-i1', waterId: 'broadwater', pieces: [[90, 400, 34, 150, 300, 48]] },
    { id: 'a-i2', waterId: 'broadwater', pieces: [[-20, 130, 30, -20, 130, 30]] },
    { id: 'a-i3', waterId: 'broadwater', pieces: [[420, 110, 26, 500, 80, 34]] },
    { id: 'a-i4', waterId: 'lower-bay', pieces: [[-60, 730, 30, -150, 700, 24]] },
    { id: 'a-i5', waterId: 'north-arm', pieces: [[-530, -640, 24, -545, -700, 20]] },
    { id: 'a-i6', waterId: 'headwater', pieces: [[-60, -1130, 32, 0, -1180, 24]] },
    { id: 'a-i7', waterId: 'east-lake', pieces: [[760, 730, 24, 760, 730, 24]] },
  ],
};

/**
 * B, the string. Six separate lakes, each its own room and its own shape, joined by short
 * creeks: a pond, a long lake, a round lake, a crooked lake, a wide water, a last lake.
 */
const SHAPE_B: LakeShape = {
  id: 'b',
  name: 'The string',
  seed: 9311,
  mainLine: ['put-in', 'long-lake', 'round-lake', 'crooked-lake', 'wide-water', 'last-lake'],
  waters: [
    { id: 'put-in', kind: 'main', regionId: 'shallows', pieces: [
      [-420, 1290, 70, -300, 1200, 90], [-300, 1200, 90, -170, 1240, 52],
    ] },
    { id: 'long-lake', kind: 'main', regionId: 'shallows', pieces: [
      [-200, 930, 70, 150, 700, 95], [150, 700, 95, 420, 560, 80], [150, 700, 95, 40, 540, 48], [-200, 930, 70, -60, 1010, 42],
    ] },
    { id: 'round-lake', kind: 'main', regionId: 'reach', pieces: [
      [380, 250, 150, 300, 150, 150], [300, 150, 150, 80, 220, 60], [380, 250, 150, 570, 180, 58],
    ] },
    { id: 'crooked-lake', kind: 'main', regionId: 'reach', pieces: [
      [20, -130, 70, -250, -200, 85], [-250, -200, 85, -380, -420, 75], [-380, -420, 75, -200, -560, 65], [-250, -200, 85, -420, -110, 45],
    ] },
    { id: 'wide-water', kind: 'main', regionId: 'narrows', pieces: [
      [-80, -780, 95, 250, -820, 110], [250, -820, 110, 480, -740, 70], [-80, -780, 95, -260, -870, 52],
    ] },
    { id: 'last-lake', kind: 'main', regionId: 'fog', pieces: [
      [180, -1150, 85, -40, -1260, 100], [-40, -1260, 100, -230, -1190, 52],
    ] },
    { id: 'b-west', kind: 'side', regionId: 'shallows', pieces: [
      [-520, 900, 60, -580, 790, 34], [-580, 790, 34, -620, 690, 80], [-620, 690, 80, -770, 700, 45], [-620, 690, 80, -600, 575, 38],
    ] },
    { id: 'b-south-east', kind: 'side', regionId: 'shallows', pieces: [
      [640, 760, 70, 760, 900, 75], [760, 900, 75, 880, 860, 42], [760, 900, 75, 805, 1015, 32], [760, 900, 75, 690, 1005, 30],
    ] },
    { id: 'b-east', kind: 'side', regionId: 'reach', pieces: [
      [800, 330, 70, 860, 120, 85], [860, 120, 85, 760, -20, 50], [800, 330, 70, 750, 445, 30],
    ] },
    { id: 'b-far-west', kind: 'side', regionId: 'narrows', pieces: [
      [-670, -240, 70, -760, -430, 82], [-760, -430, 82, -690, -600, 46], [-690, -600, 46, -565, -645, 34], [-760, -430, 82, -872, -395, 36],
    ] },
    { id: 'b-north-east', kind: 'side', regionId: 'fog', pieces: [
      [700, -880, 75, 790, -1090, 80], [790, -1090, 80, 680, -1220, 50], [700, -880, 75, 805, -800, 36], [790, -1090, 80, 670, -1050, 40],
    ] },
  ],
  narrows: [
    { id: 'b-n1', kind: 'narrows', from: 'put-in', to: 'long-lake', pieces: [[-280, 1130, 34, -300, 1055, 38], [-300, 1055, 38, -215, 1015, 38], [-215, 1015, 38, -200, 960, 34]] },
    { id: 'b-n2', kind: 'narrows', from: 'long-lake', to: 'round-lake', pieces: [[450, 500, 34, 495, 440, 38], [495, 440, 38, 430, 380, 34]] },
    { id: 'b-n3', kind: 'narrows', from: 'round-lake', to: 'crooked-lake', pieces: [[230, 50, 34, 180, -45, 38], [180, -45, 38, 105, -15, 38], [105, -15, 38, 60, -80, 34]] },
    { id: 'b-n4', kind: 'narrows', from: 'crooked-lake', to: 'wide-water', pieces: [[-170, -590, 34, -85, -615, 38], [-85, -615, 38, -115, -680, 38], [-115, -680, 38, -60, -700, 34]] },
    { id: 'b-n5', kind: 'narrows', from: 'wide-water', to: 'last-lake', pieces: [[260, -930, 34, 295, -1000, 38], [295, -1000, 38, 215, -1030, 38], [215, -1030, 38, 200, -1070, 34]] },
  ],
  islands: [
    { id: 'b-i1', waterId: 'long-lake', pieces: [[100, 720, 22, 150, 690, 18]] },
    { id: 'b-i2', waterId: 'round-lake', pieces: [[350, 210, 36, 300, 160, 28]] },
    { id: 'b-i3', waterId: 'round-lake', pieces: [[440, 310, 18, 440, 310, 18]] },
    { id: 'b-i4', waterId: 'crooked-lake', pieces: [[-250, -210, 24, -250, -210, 24]] },
    { id: 'b-i5', waterId: 'wide-water', pieces: [[150, -800, 30, 220, -820, 24]] },
    { id: 'b-i6', waterId: 'last-lake', pieces: [[-40, -1250, 26, -40, -1250, 26]] },
    { id: 'b-i7', waterId: 'b-east', pieces: [[850, 150, 22, 850, 150, 22]] },
  ],
};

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
    ] },
    { id: 'c-waist', kind: 'main', regionId: 'reach', pieces: [
      [-270, 330, 80, -470, 170, 95], [-470, 170, 95, -520, 310, 45], [-470, 170, 95, -420, 40, 60],
    ] },
    // The other way round: the west channel is the wide one, the east channel the tight crooked one.
    { id: 'c-braid-north', kind: 'main', regionId: 'narrows', pieces: [
      [60, -110, 90, 300, -90, 110], [300, -90, 110, 430, 10, 45],
      [60, -110, 90, 20, -330, 110], [20, -330, 110, 120, -560, 100], [20, -330, 110, -120, -400, 45],
      [300, -90, 110, 480, -200, 55], [480, -200, 55, 430, -380, 50], [430, -380, 50, 520, -520, 55], [520, -520, 55, 380, -640, 70],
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
  a: [],
  b: [],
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

export const LAKE_LAYOUTS: readonly LakeLayout[] = [build(SHAPE_A), build(SHAPE_B), build(SHAPE_C)];

export const LAKE_LAYOUTS_BY_ID: Readonly<Record<string, LakeLayout>> = Object.fromEntries(LAKE_LAYOUTS.map((layout) => [layout.id, layout]));
