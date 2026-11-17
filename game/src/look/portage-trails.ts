/**
 * The five portage trails (`COUNTRY.links`, kind `portage`), worn into the ground so a player sees where the carry goes.
 *
 * Each trail is one mesh, built once at load: no draw call per stretch of trail, five at most, and only a trail within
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
import * as THREE from 'three';
import { COUNTRY } from '../data/country.ts';
import type { LakePortage } from '../data/lakes.ts';
import { KIND } from './b2/detail.js';
import { Builder, THIN, nextId, rng } from './b2/geo.js';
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
const ACROSS = [-1.5, -1, -0.38, 0.38, 1, 1.5] as const;
const WORN = '#94795c';
const EARTH = '#ad9370';
const TRAMPLED = '#a3a27a';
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
    const wander = ends * TRAIL_WANDER * (0.62 * Math.sin((along / 41) * Math.PI * 2 + phases[0]) + 0.38 * Math.sin((along / 14.5) * Math.PI * 2 + phases[1]));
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

/** A small cairn: a few flat stones, each smaller, on the ground at a point. */
function cairn(builder: Builder, x: number, z: number, ground: number, random: () => number): void {
  let y = ground - 0.04;
  const sizes = [0.32, 0.25, 0.19, 0.13];
  sizes.forEach((size, index) => {
    const thick = size * (0.42 + random() * 0.1);
    const colour = index % 2 ? PAL.granite : PAL.graniteDark;
    builder.sphere(size, colour, { pos: [x + (random() - 0.5) * 0.06, y + thick * 0.85, z + (random() - 0.5) * 0.06], scale: [1, thick / size, 0.85 + random() * 0.2], rot: [0, random() * Math.PI, (random() - 0.5) * 0.12], kind: KIND.STONE }, 9);
    y += thick * 1.55;
  });
}

/** A canoe rest beside the path: a pole on two forked posts, at shoulder height, along the way. */
function canoeRest(builder: Builder, row: TrailRow, height: Height, random: () => number): void {
  const side = random() < 0.5 ? -1 : 1;
  const out = row.half * 1.5 + 0.9;
  const forwardX = -row.acrossZ;
  const forwardZ = row.acrossX;
  const tops: Triple[] = [];
  for (const end of [-1.05, 1.05]) {
    const x = row.x + row.acrossX * side * out + forwardX * end;
    const z = row.z + row.acrossZ * side * out + forwardZ * end;
    const foot = height(x, z);
    const top: Triple = [x, foot + 1.5, z];
    builder.beam([x, foot - 0.15, z], top, 0.055, PAL.woodDark, { r2: 0.045, kind: KIND.BARK }, 7);
    // The fork the pole sits in: two short arms up and out along the way.
    for (const arm of [-1, 1]) builder.beam(top, [top[0] + forwardX * arm * 0.12, top[1] + 0.16, top[2] + forwardZ * arm * 0.12], 0.028, PAL.woodDark, { r2: 0.018, kind: KIND.BARK }, 5);
    tops.push(top);
  }
  // The pole, a peeled spruce worn pale by bows resting on it, a little past the posts each way.
  const [a, b] = tops;
  const past = (from: Triple, to: Triple): Triple => [to[0] + (to[0] - from[0]) * 0.18, to[1] + 0.07, to[2] + (to[2] - from[2]) * 0.18];
  builder.beam(past(b, a), past(a, b), 0.05, PAL.driftwood, { kind: KIND.DRIFT }, 8);
}

/** Every portage trail's mesh. `height` is the ground as the near tiles draw it. */
export function buildPortageTrails(height: Height): Trail[] {
  const trails: Trail[] = [];
  COUNTRY.links.forEach((link, linkIndex) => {
    if (link.kind !== 'portage') return;
    const seed = 7300 + linkIndex * 97;
    const rows = dryRows(trailRows(link, seed), height);
    if (rows.length < 3) return;
    const random = rng(seed + 1);
    const builder = new Builder(seed);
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
      if (cell === 0 || cell === ACROSS.length - 2) return TRAMPLED;
      // The worn middle runs the whole way, but for the last few rows at each end, where the path opens onto the beach.
      if (cell === 2) return Math.min(rowIndex, rows.length - 2 - rowIndex) < 4 ? EARTH : WORN;
      return EARTH;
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
      cairn(builder, x, z, height(x, z), random);
    }
    // Halfway, a canoe rest.
    canoeRest(builder, rows[Math.floor(rows.length / 2)], height, random);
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
