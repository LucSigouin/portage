/**
 * The side lake portages and the carry at The Gate, worn into the ground so a player sees where the carry goes.
 *
 * Each trail is one mesh, built once at load: no draw call per stretch of trail, ten at most, and only a trail within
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
import { dryRows, trailEnds, trailSeed, trailRows, TRAIL_STEP, type TrailRow } from '../sim/trail-rows.ts';
import { soilContact } from './soil-contact.ts';
import { restStops, restFrame, RAIL_OFFSET } from '../sim/rest-stops.ts';
export { dryRows, trailSeed, trailRows, TRAIL_HALF, TRAIL_STEP, TRAIL_WANDER, type TrailRow } from '../sim/trail-rows.ts';
import { COUNTRY } from '../data/country.ts';
import { HOURGLASS, FISH_BLAZE } from '../data/hourglass.ts';

import { KIND } from './b2/detail.js';
import { THIN, nextId, rng } from './b2/geo.js';
import { Brush } from './art/brush.ts';
import { cairn, wayside } from './art/places/trail.js';
import type { Triple } from './b2/geo.js';
import { PAL, trailMaterial } from './b2/palette.js';

/** Over the ground as drawn: the middle, and the trampled edges. */
export const TRAIL_LIFT = 0.05;
const EDGE_LIFT = 0.035;
/** The ribbon's columns across, as shares of the half width: trampled edge, earth, the worn middle, earth, trampled edge. */
const ACROSS = [-1.69, -1.379, -0.983, -0.642, -0.277, 0.339, 0.713, 1.015, 1.324, 1.604] as const;
const SOIL = '#9e8158';
/** A root worn smooth and grey-brown by boots. */
const ROOT = '#76604f';

type Height = (x: number, z: number) => number;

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
    const seed = trailSeed(link, linkIndex);
    const survey = trailRows(link, seed);
    const rows = dryRows(survey, height);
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
    // Keep the crumb grain in world metres. The other two channels
    // carry signed width and distance from the nearest end of the carry.
    builder.grid(points, () => SOIL, () => THIN, {
      kind: KIND.SOIL,
      tex: (i, j) => {
        const point = points[i][j];
        const end = Math.min(i, rows.length - 1 - i) * TRAIL_STEP;
        return [point.x, ACROSS[j], point.z, Math.min(6, end)];
      },
    });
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
      // Follow the slope. Both ends dive into the bank, with just
      // the worn knuckles catching light. Leave the trail RNG alone.
      const phase = index * 1.34 + seed;
      const point = (share: number, fork = 0): Triple => {
        const bend = .12 * Math.sin(share * 4.3 + phase) + .036 * Math.cos(share * 9.4) + fork;
        const x = row.x + acrossX * share * from * reach - row.acrossZ * bend;
        const z = row.z + acrossZ * share * from * reach + row.acrossX * bend;
        const dip = .108 * share ** 4 + .017 * Math.sin(share * 11 + phase);
        return [x, height(x, z) + TRAIL_LIFT - .007 - dip + .046 * Math.sin(Math.abs(fork) * 9.) - .68 * fork * fork, z];
      };
      const knots = [-1, -.89, -.71, -.53, -.3, -.13, .04, .19, .38, .56, .74, .91, 1];
      const radius = (t: number) => thick * (.79 - .34 * t);
      for (let i = 1; i < knots.length; i++) {
        const a = knots[i - 1], b = knots[i];
        builder.beam(point(a - .012), point(b + .012), radius(a), ROOT, { id, r2: radius(b), kind: KIND.BARK }, 7);
      }
      // A pair of smaller roots parts from the old one and buries
      // itself in a patch of earth beside the boot track.
      const side = Math.sin(phase) > 0 ? 1 : -1;
      for (const [socket, dir] of [[-.53, side], [-.13, -side]]) {
        const h = radius(socket);
        const a = point(socket), b = point(socket + .12, dir * .091);
        const c = point(socket + .29, dir * .136), d = point(socket + .39, dir * .34);
        builder.beam(a, b, h * .74, ROOT, { id, r2: h * .55, kind: KIND.BARK }, 6);
        builder.beam(b, c, h * .59, ROOT, { id, r2: h * .4, kind: KIND.BARK }, 5);
        builder.beam(c, d, h * .45, ROOT, { id, r2: h * .24, kind: KIND.BARK }, 5);
      }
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
    const shadowStarts: number[] = [], contacts: ReturnType<typeof soilContact>[] = [];
    for (const { x, z, side } of trailEnds(rows)) {
      shadowStarts.push(builder.p.length / 3);
      builder.root = new THREE.Matrix4().makeTranslation(x, height(x, z), z);
      const base = height(x,z);
      const contact = soilContact(x, z, 0, 1);
      contacts.push(contact);
      cairn(builder, (u,v) => height(x+u,z+v)-base, seed * 17 + side, contact.shade);
    }
    shadowStarts.push(builder.p.length / 3);
    // Set the rest along the local tangent, with its posts on the verge.
    // The path itself stays on the same ribbon as the rest of the trail.
    // Stations follow the same surveyed row as their collision shapes.
    const stop = restStops[link.id];
    const { x, z, acrossX, acrossZ } = restFrame(survey, stop);
    const ground = (u: number, v: number) => height(x + u * acrossZ + v * acrossX, z - u * acrossX + v * acrossZ);
    const foot = ground(0, RAIL_OFFSET);
    builder.root = new THREE.Matrix4().makeRotationY(Math.atan2(acrossX, acrossZ)).setPosition(x, foot, z);
    const soil = stop && soilContact(x, z, acrossX, acrossZ);
    if (stop && soil) wayside(builder, (u, v) => ground(u, v) - foot, stop, soil.shade);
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
    const mesh = builder.mesh(trailMaterial);
    mesh.name = `trail:${link.id}`;
    mesh.matrixAutoUpdate = false;
    mesh.userData.shadowStarts = shadowStarts;
    if (soil) contacts.push(soil);
    mesh.userData.contacts = contacts;
    mesh.geometry.addEventListener('dispose', () => {
      for (const contact of contacts) contact.map.dispose();
    });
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
