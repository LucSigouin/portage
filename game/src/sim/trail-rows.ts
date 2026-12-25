import type { LakePortage } from '../data/lakes.ts';
import { GATE_CARRY } from '../data/gate.ts';
import { bypasses } from '../data/river.ts';
import { seededRandom } from './scatter.ts';

/** Metres between the ribbon's rows. A quarter of the near ground's cell, so the ribbon bends with every fold of it. */
export const TRAIL_STEP = 0.9;
/** Half the path's width, metres, before it swells and narrows. */
export const TRAIL_HALF = 0.62;
/** How far the path wanders from the rules' line, metres at the most. */
export const TRAIL_WANDER = 1.25;
/** One row of the ribbon: its middle, the way across, how wide. */
export interface TrailRow {
  x: number;
  z: number;
  /** Unit vector across the path, to its left looking along it. */
  acrossX: number;
  acrossZ: number;
  half: number;
  /** Metres along the trail. */
  along: number;
}

/** At a corner of the rules' path the trail turns on a curve starting this far back along each leg (at most), metres. */
const CORNER_REACH = 9;

/**
 * Through the rules' corners: straight legs, each corner turned on a curve (a quadratic one with the corner as its
 * pull), so the trail never strays from the walkable band the rules keep round the path as a curve through every
 * corner would (Catmull-Rom bowed 7 m out on c-p1's sharp turn).
 */
function curveThrough(path: readonly { x: number; z: number }[], step: number): { x: number; z: number }[] {
  const dense: { x: number; z: number }[] = [path[0]];
  const fine = step / 3;
  const line = (from: { x: number; z: number }, to: { x: number; z: number }): void => {
    const count = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / fine));
    for (let k = 1; k <= count; k += 1)
      dense.push({ x: from.x + ((to.x - from.x) * k) / count, z: from.z + ((to.z - from.z) * k) / count });
  };
  let from = path[0];
  for (let index = 1; index < path.length - 1; index += 1) {
    const [before, corner, after] = [path[index - 1], path[index], path[index + 1]];
    const inLength = Math.hypot(corner.x - before.x, corner.z - before.z);
    const outLength = Math.hypot(after.x - corner.x, after.z - corner.z);
    const reach = Math.min(CORNER_REACH, inLength * 0.45, outLength * 0.45);
    const start = {
      x: corner.x + ((before.x - corner.x) * reach) / inLength,
      z: corner.z + ((before.z - corner.z) * reach) / inLength,
    };
    const end = { x: corner.x + ((after.x - corner.x) * reach) / outLength, z: corner.z + ((after.z - corner.z) * reach) / outLength };
    line(from, start);
    const count = Math.max(2, Math.ceil((reach * 2) / fine));
    for (let k = 1; k <= count; k += 1) {
      const t = k / count;
      const [a, b, c] = [(1 - t) * (1 - t), 2 * t * (1 - t), t * t];
      dense.push({ x: a * start.x + b * corner.x + c * end.x, z: a * start.z + b * corner.z + c * end.z });
    }
    from = end;
  }
  line(from, path[path.length - 1]);
  // Even steps along the curve.
  const even: { x: number; z: number }[] = [dense[0]];
  let carried = 0;
  for (let index = 1; index < dense.length; index += 1) {
    const [from, to] = [dense[index - 1], dense[index]];
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    let at = step - carried;
    while (at <= length) {
      even.push({ x: from.x + ((to.x - from.x) * at) / length, z: from.z + ((to.z - from.z) * at) / length });
      at += step;
    }
    carried = length - (at - step);
  }
  return even;
}

const smooth = (edge0: number, edge1: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/** Keep The Gate on its original ground when another carry is added. */
export function trailSeed(link: LakePortage, linkIndex: number): number {
  return 7300 + (link === GATE_CARRY ? 9 : linkIndex) * 97;
}

/** The rows of one trail's ribbon, the whole length of it, wet or dry. Seeded by the trail: the same every load. */
export function trailRows(link: LakePortage, seed: number): TrailRow[] {
  const random = seededRandom(seed);
  const phases = [random(), random(), random(), random()].map((value) => value * Math.PI * 2);
  const centre = curveThrough(link.path, TRAIL_STEP);
  const total = (centre.length - 1) * TRAIL_STEP;
  return centre.map((point, index) => {
    const [before, after] = [centre[Math.max(0, index - 1)], centre[Math.min(centre.length - 1, index + 1)]];
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    // Left of the way along (the bearing's left hand): x = forward z, z = -forward x, with forward = (dx, dz).
    const acrossX = (after.z - before.z) / length;
    const acrossZ = -(after.x - before.x) / length;
    const along = index * TRAIL_STEP;
    const ends = smooth(0, 12, along) * smooth(0, 12, total - along);
    const wander =
      ends *
      (bypasses.includes(link) ? 0.36 : TRAIL_WANDER) *
      (0.62 * Math.sin((along / 41) * Math.PI * 2 + phases[0]) + 0.38 * Math.sin((along / 14.5) * Math.PI * 2 + phases[1]));
    const half =
      TRAIL_HALF *
      (1 + 0.16 * Math.sin((along / 19) * Math.PI * 2 + phases[2]) + 0.08 * Math.sin((along / 6.3) * Math.PI * 2 + phases[3]));
    return { x: point.x + acrossX * wander, z: point.z + acrossZ * wander, acrossX, acrossZ, half, along };
  });
}

/** The dry stretch of a trail's rows: from the first row on land to the last. */
export function dryRows(rows: readonly TrailRow[], height: (x: number, z: number) => number): TrailRow[] {
  const DRY = 0.04;
  const dry = rows.map((row) => height(row.x, row.z) > DRY);
  const first = dry.indexOf(true);
  const last = dry.lastIndexOf(true);
  return first < 0 ? [] : rows.slice(first, last + 1);
}

/** The first and last stone markers share the same offset from the worn ribbon. */
export function trailEnds(rows: readonly TrailRow[]) {
  return [Math.min(rows.length - 1, 7), Math.max(0, rows.length - 8)].map((end) => {
    const row = rows[end];
    const side = end < rows.length / 2 ? 1 : -1;
    const out = side * (row.half * 1.5 + 0.7);
    return { x: row.x + row.acrossX * out, z: row.z + row.acrossZ * out, side };
  });
}
