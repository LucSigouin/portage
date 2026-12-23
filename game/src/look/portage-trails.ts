/**
 * The side lake portages and the carry at The Gate, worn into the ground so a player sees where the carry goes.
 *
 * Each trail is one mesh, built once at load: no draw call per stretch of trail, eight at most, and only a trail within
 * the near ground's range is drawn (`ground.ts` shows and hides them with the tiles). What a trail is:
 *
 * - **The path**: a ribbon of bare packed earth, about a metre and a quarter wide, darker down its middle where the
 *   feet go, its edges trampled grass. It runs the rules' line through its corners as a smooth curve and wanders a
 *   little either side of it (never more than 1.2 m: the walkable band is 5 m), as a path worn by feet does. It
 *   carries the pen's soil marks and no outline of its own, so it lies in the ground, not on it.
 * - **What a trail has on it**: roots across the path, flat stones half sunk at its edges, a little cairn of stones
 *   at each end above the beach (the trail's head, as you see it from the water), and halfway along a canoe rest: a
 *   pole on two forked posts at shoulder height, where a carrier props the bow and gets their breath.
 *
 * The ribbon lies on the near ground as drawn (`nearGroundAt`), a few centimetres over it, so the ground never
 * shows through it. Plain wilderness: nothing here is built but what people carrying canoes leave.
 */
import { MAIN_CARRIES } from '../data/falls.ts';
import { bypasses } from '../data/river.ts';
import * as THREE from 'three';
import { GATE_CARRY } from '../data/gate.ts';
import { COUNTRY } from '../data/country.ts';
import { HOURGLASS, FISH_BLAZE } from '../data/hourglass.ts';
import type { LakePortage } from '../data/lakes.ts';
import { KIND } from './b2/detail.js';
import { THIN, nextId, rng } from './b2/geo.js';
import { Brush } from './art/brush.ts';
import { cairn, wayside } from './art/places/trail.js';
import type { Triple } from './b2/geo.js';
import { PAL } from './b2/palette.js';

/** Metres between the ribbon's rows. A quarter of the near ground's cell, so the ribbon bends with every fold of it. */
export const TRAIL_STEP = 0.9;
/** Half the path's width, metres, before it swells and narrows. */
export const TRAIL_HALF = 0.62;
/** How far the path wanders from the rules' line, metres at the most. */
export const TRAIL_WANDER = 1.25;
/** Over the ground as drawn: the middle, and the trampled edges. */
export const TRAIL_LIFT = 0.05;
const EDGE_LIFT = 0.035;
/** The ribbon stops where the ground goes under the water. */
const DRY = 0.04;
/** The ribbon's columns across, as shares of the half width: trampled edge, earth, the worn middle, earth, trampled edge. */
const ACROSS = [-1.69, -1.379, -0.983, -0.642, -0.277, 0.339, 0.713, 1.015, 1.324, 1.604] as const;
const SOIL = ['#798340', '#909039', '#b2904f', '#c59654', '#ac763f', '#c99551', '#ae8845', '#96903a', '#69783f'];
/** A root worn smooth and grey-brown by boots. */
const ROOT = '#76604f';

type Height = (x: number, z: number) => number;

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
    for (let k = 1; k <= count; k += 1) dense.push({ x: from.x + ((to.x - from.x) * k) / count, z: from.z + ((to.z - from.z) * k) / count });
  };
  let from = path[0];
  for (let index = 1; index < path.length - 1; index += 1) {
    const [before, corner, after] = [path[index - 1], path[index], path[index + 1]];
    const inLength = Math.hypot(corner.x - before.x, corner.z - before.z);
    const outLength = Math.hypot(after.x - corner.x, after.z - corner.z);
    const reach = Math.min(CORNER_REACH, inLength * 0.45, outLength * 0.45);
    const start = { x: corner.x + ((before.x - corner.x) * reach) / inLength, z: corner.z + ((before.z - corner.z) * reach) / inLength };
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

/** The rows of one trail's ribbon, the whole length of it, wet or dry. Seeded by the trail: the same every load. */
export function trailRows(link: LakePortage, seed: number): TrailRow[] {
  const random = rng(seed);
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
    const wander = ends * (bypasses.includes(link) ? .36 : TRAIL_WANDER) * (0.62 * Math.sin((along / 41) * Math.PI * 2 + phases[0]) + 0.38 * Math.sin((along / 14.5) * Math.PI * 2 + phases[1]));
    const half = TRAIL_HALF * (1 + 0.16 * Math.sin((along / 19) * Math.PI * 2 + phases[2]) + 0.08 * Math.sin((along / 6.3) * Math.PI * 2 + phases[3]));
    return { x: point.x + acrossX * wander, z: point.z + acrossZ * wander, acrossX, acrossZ, half, along };
  });
}

/** The dry stretch of a trail's rows: from the first row on land to the last. */
export function dryRows(rows: readonly TrailRow[], height: Height): TrailRow[] {
  const dry = rows.map((row) => height(row.x, row.z) > DRY);
  const first = dry.indexOf(true);
  const last = dry.lastIndexOf(true);
  return first < 0 ? [] : rows.slice(first, last + 1);
}

export interface Trail {
  id: string;
  mesh: THREE.Mesh;
  /** The box it covers on the flat, metres, for the ground's near range. */
  box: { westX: number; eastX: number; northZ: number; southZ: number };
  rows: TrailRow[];
}

/** Every portage trail's mesh. `height` is the ground as the near tiles draw it. */
export function buildPortageTrails(height: Height): Trail[] {
  const trails: Trail[] = [];
  [...COUNTRY.links, ...MAIN_CARRIES, ...bypasses].forEach((link, linkIndex) => {
    if (link.kind !== 'portage') return;
    // Keep The Gate's trail on its original ground when another carry is added.
    const seed = 7300 + (link === GATE_CARRY ? 9 : linkIndex) * 97;
    const rows = dryRows(trailRows(link, seed), height);
    if (rows.length < 3) return;
    const random = rng(seed + 1);
    const builder = new Brush(seed);
    // The ribbon: one row of points a row of the trail, a column a share across.
    const points = rows.map((row, rowIndex) => ACROSS.map((share, column) => {
      const ragged = column === 0 || column === ACROSS.length - 1 ? 1 + (random() - 0.5) * 0.3 : 1 + (random() - 0.5) * 0.12;
      const x = row.x + row.acrossX * share * row.half * ragged;
      const z = row.z + row.acrossZ * share * row.half * ragged;
      const lift = Math.abs(share) > 1.2 ? EDGE_LIFT : TRAIL_LIFT;
      // The two ends ease down into the ground over the last few rows, so the path starts on the beach, not over it.
      const ease = Math.min(1, Math.min(rowIndex, rows.length - 1 - rowIndex) / 3);
      return new THREE.Vector3(x, height(x, z) + lift * (0.4 + 0.6 * ease), z);
    }));
    const colourOf = (rowIndex: number, cell: number): string => {
      if (cell === 4 && Math.min(rowIndex, rows.length - 2 - rowIndex) < 4) return SOIL[3];
      return SOIL[cell];
    };
    builder.grid(points, colourOf, () => THIN, { kind: KIND.SOIL, seed });
    // Roots across the path, now and then, the way the ground's trees send them.
    for (let index = 6; index < rows.length - 6; index += 1) {
      if (random() > 0.035) continue;
      const row = rows[index];
      const turn = (random() - 0.5) * 0.8;
      const acrossX = row.acrossX * Math.cos(turn) - row.acrossZ * Math.sin(turn);
      const acrossZ = row.acrossZ * Math.cos(turn) + row.acrossX * Math.sin(turn);
      // From the tree's side, thick and humped where it breaks the surface, thinning as it dives back in on the far side.
      const reach = row.half * (1.35 + random() * 0.45);
      const from = random() < 0.5 ? -1 : 1;
      const id = nextId();
      const thick = 0.042 + random() * 0.02;
      const point = (share: number): Triple => {
        const x = row.x + acrossX * share * from * reach + row.acrossZ * -0.04 * Math.sin(share * 5);
        const z = row.z + acrossZ * share * from * reach + row.acrossX * 0.04 * Math.sin(share * 5);
        const hump = Math.max(0, 1 - ((share + 0.15) / 0.95) ** 2);
        return [x, height(x, z) + TRAIL_LIFT - 0.012 + 0.045 * hump, z];
      };
      builder.tube([-1, -0.65, -0.3, 0].map(point), thick, ROOT, { steps: 8, id, kind: KIND.BARK }, 7);
      builder.tube([0, 0.35, 0.7, 1].map(point), thick * 0.75, ROOT, { steps: 8, id, kind: KIND.BARK }, 6);
    }
    // Flat stones half sunk at its edges.
    for (let index = 3; index < rows.length - 3; index += 1) {
      if (random() > 0.12) continue;
      const row = rows[index];
      const side = random() < 0.5 ? -1 : 1;
      const out = row.half * (0.55 + random() * 0.9) * side;
      const x = row.x + row.acrossX * out;
      const z = row.z + row.acrossZ * out;
      const size = 0.1 + random() * 0.14;
      builder.sphere(size, random() < 0.5 ? PAL.granite : PAL.graniteDark, { pos: [x, height(x, z) + TRAIL_LIFT - size * 0.08, z], scale: [1, 0.32, 0.7 + random() * 0.3], rot: [0, random() * Math.PI, 0], kind: KIND.STONE }, 8);
    }
    // A cairn at each end, above the beach beside the path: the trail's head, seen from the water.
    for (const end of [Math.min(rows.length - 1, 7), Math.max(0, rows.length - 8)]) {
      const row = rows[end];
      const side = end < rows.length / 2 ? 1 : -1;
      const x = row.x + row.acrossX * side * (row.half * 1.5 + 0.7);
      const z = row.z + row.acrossZ * side * (row.half * 1.5 + 0.7);
      builder.root = new THREE.Matrix4().makeTranslation(x, height(x, z), z);
      cairn(builder);
    }
    // Set the rest along the local tangent, with its posts on the verge.
    // The path itself stays on the same ribbon as the rest of the trail.
    const mid = rows[Math.floor(rows.length / 2)];
    const { x, z, acrossX, acrossZ } = mid;
    const ground = (u: number, v: number) => height(x + u * acrossZ + v * acrossX, z - u * acrossX + v * acrossZ);
    const foot = ground(0, -2.025);
    builder.root = new THREE.Matrix4().makeRotationY(Math.atan2(acrossX, acrossZ)).setPosition(x, foot, z);
    if (!bypasses.includes(link)) wayside(builder, (u, v) => ground(u, v) - foot);
    // A red cedar blaze with two white fish, facing the approaching carrier.
    // Part of the trail mesh, so it uses the existing materials and draw call.
    if (link === HOURGLASS) {
      const row = rows.reduce((best, r) => Math.hypot(r.x - FISH_BLAZE.x, r.z - FISH_BLAZE.z)
        < Math.hypot(best.x - FISH_BLAZE.x, best.z - FISH_BLAZE.z) ? r : best);
      const px = row.x + row.acrossX * 1.9, pz = row.z + row.acrossZ * 1.9;
      builder.root = new THREE.Matrix4().makeRotationY(Math.atan2(-row.acrossZ, row.acrossX)).setPosition(px, height(px, pz), pz);
      builder.beam([0, -.2, 0], [0, 1.29, 0], .092, '#72472e', { kind: KIND.BARK }, 8);
      builder.box(.72, .84, .09, '#dfb77a', { pos: [0, 1.68, 0] });
      for (const face of [-1, 1]) {
        builder.box(.64, .76, .02, '#b43319', { pos: [0, 1.68, face * .055] });
        for (const y of [1.55, 1.81]) {
          builder.sphere(.095, '#fff2bd', { pos: [.04, y, face * .066], scale: [1.96, .82, .15] }, 10);
          builder.box(.11, .11, .018, '#fff2bd', { pos: [-.18, y, face * .066], rot: [0, 0, .78] });
          builder.sphere(.018, '#582d20', { pos: [.145, y + .012, face * .08] }, 6);
        }
      }
    }
    builder.root = null;
    const mesh = builder.mesh();
    mesh.name = `trail:${link.id}`;
    mesh.matrixAutoUpdate = false;
    const xs = rows.map((row) => row.x);
    const zs = rows.map((row) => row.z);
    trails.push({ id: link.id, mesh, rows, box: { westX: Math.min(...xs), eastX: Math.max(...xs), northZ: Math.min(...zs), southZ: Math.max(...zs) } });
  });
  return trails;
}

/** Metres on the flat from a point to a trail's box. */
export function trailBoxDistance(trail: Trail, x: number, z: number): number {
  const { westX, eastX, northZ, southZ } = trail.box;
  return Math.hypot(Math.max(westX - x, 0, x - eastX), Math.max(northZ - z, 0, z - southZ));
}
