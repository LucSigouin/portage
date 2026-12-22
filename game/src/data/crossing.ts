/**
 * The first authored crossing (feedback 63: "there needs to be more to do when your paddling... also the world feels
 * empty"): Pointer Landing to Bell Dock, round the headland and west along its shore. Four beats, on the water:
 *
 * 1. Hear: at the mouth of the channel the loons, loud all the way up it, go quiet.
 * 2. Choose: a wind comes up behind. Open water is fast and wet, the headland's lee is slow and dry.
 * 3. Find: Tom's old paddle, hung in a pine that leans out over the lee.
 * 4. Arrive: smoke over Bell Dock.
 *
 * Nothing here can fail a crew: the wind alone never fills a canoe past `swampCap`, and there is no clock to beat.
 * It happens once a trip. The paddle waits for whoever comes by, whenever that is.
 */
export const CROSSING = {
  /** The mouth of the channel, metres, and how near its middle the canoe has to pass. */
  mouth: { x: 45, z: 500, radius: 60 },
  /** The canoe has to be heading out: this bearing, give or take. */
  outBearing: -0.7,
  outSpread: 1.2,
  /** How far down the channel the loons are heard close by. */
  loonsHeardMetres: 260,
  /** Seconds of quiet before the wind, then how long it takes to rise, blows and drops. */
  quietSeconds: 14,
  riseSeconds: 12,
  blowSeconds: 100,
  dropSeconds: 20,
  /** The wind blows toward this bearing: along the headland, at Bell Dock. Metres per second. */
  windBearing: -1.75,
  windSpeed: 9,
  /** Roughness it adds on open water. Under one outrigger that is a metre of water aboard a second, about. */
  roughness: 0.2,
  /** Metres per second it carries a canoe on open water. */
  push: 1.5,
  /** Nearer the shore than `lee` metres it is calm, and past `open` the wind has all its strength. */
  lee: 22,
  open: 45,
  /** The wind alone never brings the water aboard over this, of 100. */
  swampCap: 60,
  /** The water the wind is felt on: round the middle of the crossing. */
  water: { x: -130, z: 400, radius: 330 },
} as const;

/** Tom's old paddle, in the crook of the pine, and how near a hull has to come. */
export const TOMS_PADDLE = {
  x: -140, z: 441.5,
  reach: 9,
  /** Its red ? on the compass comes up this near. */
  seenMetres: 160,
  /** Power strokes cost this much less energy, for the whole crew. */
  effortSaved: 0.25,
} as const;

/** What stands along the headland's shore. Every kind is one the country has already, or a drawing of its own. */
export type ShoreKind = 'boom_logs' | 'boulders' | 'burn_snags' | 'paddle_pine' | 'beaver_lodge' | 'sweeper';
export interface ShoreSight {
  kind: ShoreKind;
  x: number;
  z: number;
  /** Bearing its front faces: the water, more or less. */
  bearing: number;
  scale: number;
  /** Solid to a walker, as circles round its middle: [east, south, radius]. None where nobody can walk. */
  solids: readonly (readonly [number, number, number])[];
}

/** From the channel's mouth to Bell Dock: something new every 30 to 40 metres. */
export const SHORE_SIGHTS: readonly ShoreSight[] = [
  { kind: 'boom_logs', x: -30, z: 468.5, bearing: 0.12, scale: 0.8, solids: [] },
  { kind: 'boulders', x: -64, z: 453.5, bearing: 0.3, scale: 1.15, solids: [[0, 0, 2]] },
  { kind: 'burn_snags', x: -102, z: 456, bearing: -0.2, scale: 0.9, solids: [] },
  { kind: 'paddle_pine', x: -140, z: 446.5, bearing: 0.05, scale: 1, solids: [] },
  { kind: 'beaver_lodge', x: -171, z: 437.5, bearing: 0, scale: 1.05, solids: [] },
  { kind: 'sweeper', x: -203, z: 435.5, bearing: -0.35, scale: 1, solids: [[0, 0, 0.5]] },
  { kind: 'boulders', x: -238, z: 443.5, bearing: 2.2, scale: 0.9, solids: [[0, 0, 1.6]] },
  { kind: 'sweeper', x: -272, z: 455, bearing: 0.4, scale: 0.8, solids: [[0, 0, 0.45]] },
];
