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
      [-650, 880, 70, -700, 660, 85], [-700, 660, 85, -860, 560, 50], [-650, 880, 70, -800, 960, 42],
    ] },
    { id: 'east-lake', kind: 'side', regionId: 'shallows', pieces: [
      [600, 900, 70, 760, 720, 90], [760, 720, 90, 900, 760, 45], [760, 720, 90, 750, 540, 55],
    ] },
    { id: 'far-east', kind: 'side', regionId: 'narrows', pieces: [
      [840, -620, 75, 760, -820, 90], [760, -820, 90, 600, -900, 55], [840, -620, 75, 700, -560, 42],
    ] },
    { id: 'west-lake', kind: 'side', regionId: 'narrows', pieces: [
      [-880, -520, 65, -890, -720, 70], [-890, -720, 70, -850, -900, 50],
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

function build(shape: LakeShape): LakeLayout {
  const spots = LAKE_SPOTS[shape.id];
  return {
    id: shape.id,
    name: shape.name,
    seed: shape.seed,
    waters: shape.waters,
    links: [...shape.narrows, ...spots.portages],
    islands: shape.islands,
    places: spots.places,
    mainLine: shape.mainLine,
    spawn: spots.spawn,
    goal: spots.goal,
  };
}

export const LAKE_LAYOUTS: readonly LakeLayout[] = [build(SHAPE_A)];

export const LAKE_LAYOUTS_BY_ID: Readonly<Record<string, LakeLayout>> = Object.fromEntries(LAKE_LAYOUTS.map((layout) => [layout.id, layout]));
