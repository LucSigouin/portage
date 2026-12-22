/** Measurements shared by the film's last shot, the playable landing and its collision tests.
 * The set is on c-i3, an unnamed island. All offsets are measured from the opening mark.
 */
import { onRoad } from './road.ts';
export const PUT_IN = {
  hour: 6 + 37 / 60,
  edge: { x: -365.25, z: 1206 },
  canoe: { x: -360.48, z: 1208.75, heading: 2.02, pitch: 0.065 },
  // The port side of the cedar hull, on dry rock.
  knee: { x: -360.6672, z: 1207.8349 },
} as const;

type Kind =
  | 'pine'
  | 'birch'
  | 'spruce'
  | 'stone'
  | 'stone_outcrop'
  | 'mushroom_log'
  | 'berry_bush'
  | 'driftwood_pile'
  | 'cattail_stand'
  | 'scrub'
  | 'sedge';
export type ShorePlant = [kind: Kind, dx: number, dz: number, size: number, yaw: number, lift?: number];

const plants: ShorePlant[] = [
  ['pine', -6.6, -7.1, 1.42, 0.3],
  ['birch', 0.11, -12.9, 1.07, 0.39],
  ['spruce', -8.6, -10.7, 1.31, 2.73],
  ['pine', -7.35, -5.38, 0.97, 1.21],
  ['spruce', -9.4, -5.1, 0.75, 1.41],
  ['birch', -8.1, -6.1, 0.97, -1.42],
  ['pine', 10.16, -11.34, 1.55, 3.24],
  ['spruce', -4.86, -10.66, 0.97, 2.34],
  ['spruce', 9.82, -8.91, 0.91, 2.67],
  ['spruce', 10.85, -6.6, 0.83, 1.4],
  ['pine', 14.23, -9.3, 1.49, 0.17],
  ['birch', 12.36, -8.21, 0.97, 0.67],
  ['spruce', -5.45, -8.59, 1.23, 2.05],
  ['spruce', -14.1, -12.36, 1.33, 3.43],
  ['pine', -12.29, -6.9, 1.13, 2.75],
  ['stone_outcrop', -7.5, -3.7, 1.42, 0.26],
  ['stone_outcrop', 9.61, -4.34, 1.23, 0.24],
  ['stone', 9.85, -5.71, 1.32, 3.78],
  ['stone', -2.31, -7.86, 0.98, 0.31],
  ['stone', -5.62, -3.12, 1.17, 2.41],
  ['mushroom_log', -1.06, -7.46, 0.81, 1.98],
  ['berry_bush', -1.65, -5.24, 0.81, 0.53],
  ['berry_bush', 9.28, -3.62, 1.13, 3.21],
  ['berry_bush', -6.17, -4.35, 1.21, 0.18],
  ['driftwood_pile', 9.55, -1.57, 0.88, 1.03, -0.05],
  ['stone', 8.68, -2.79, 0.78, 1.22, -0.09],
  ['stone', -2.21, -0.59, 0.54, 0.92, -0.07],
  ['stone', -2.84, -0.68, 0.71, 0.36, -0.08],
  ['cattail_stand', -3.05, 1.28, 0.46, 0.81, -0.07],
  ['cattail_stand', -3.48, 1.12, 0.38, 2.89, -0.09],
  ['cattail_stand', 6.52, 0.21, 0.87, 1.47, -0.1],
  ['cattail_stand', 7.05, -0.1, 0.76, 2.76, -0.14],
  ['cattail_stand', 7.64, -0.7, 1.1, 0.85, -0.11],
  ['cattail_stand', 8.42, -0.9, 0.72, 3.32, -0.07],
  ['scrub', 8.79, -2.83, 0.93, 1.01, -0.02],
  ['sedge', 8.92, -4.12, 0.79, 0.98, -0.01],
  ['scrub', -1.91, -5.48, 0.68, 1.57, -0.03],
  ['scrub', -2.17, -1.23, 0.81, 2.65, -0.02],
  ['sedge', -1.68, -1.19, 0.84, 1.55, -0.03],
  ['scrub', -3.23, -1.02, 0.96, 0.12, -0.02],
];

export const SHORE_PLANTS = plants.filter(([, x, z, size]) =>
  !onRoad(PUT_IN.edge.x + x, PUT_IN.edge.z + z, size + .35));

/** The canopies don't impede walking. Only the solid bases of the trunks and rocks do. */
export const SHORE_SOLIDS = SHORE_PLANTS.flatMap(([kind, dx, dz, scale]) => {
  const rock = kind === 'stone' || kind === 'stone_outcrop';
  if (!rock && kind !== 'pine' && kind !== 'birch' && kind !== 'spruce') return [];
  return [{ x: PUT_IN.edge.x + dx, z: PUT_IN.edge.z + dz, radius: scale * (rock ? 0.6 : 0.14) }];
});
