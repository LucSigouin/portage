import { COUNTRY } from '../data/country.ts';
import { blazeFrame, GATE_CARRY } from '../data/gate.ts';
import { FALLS, MAIN_CARRIES } from '../data/falls.ts';
import { bypasses } from '../data/river.ts';
import { terrainHeight } from './world.ts';
import { dryRows, trailEnds, trailRows, trailSeed, type TrailRow } from './trail-rows.ts';

/** The rail and its blazes, in metres along and across the trail. */
export interface RestStop {
  reverse: boolean;
  halfSpan: number;
  joint: 'fork' | 'shear' | 'peg';
  first: [number, number, number];
  last?: [number, number, number];
}

export const restStops: Record<string, RestStop | undefined> = {
  'c-p1': { reverse: false, halfSpan: 1.8, joint: 'fork', first: [-2.91, -1.83, 2.52], last: [3.34, -2.2, 1.93] },
  'c-p2': { reverse: true, halfSpan: 1.52, joint: 'shear', first: [-3.18, -2.25, 2.22] },
  'c-p3': { reverse: false, halfSpan: 1.42, joint: 'fork', first: [-2.59, -2.3, 2.14], last: [3.5, 2.13, 2.37] },
  'c-p4': { reverse: false, halfSpan: 1.87, joint: 'shear', first: [-3.35, -1.88, 2.75] },
  'c-p5': { reverse: true, halfSpan: 1.57, joint: 'peg', first: [-2.72, -1.91, 2.35], last: [3.47, -1.91, 2.09] },
  'c-p6': { reverse: true, halfSpan: 1.75, joint: 'fork', first: [-3.39, 2.3, 2.71], last: [2.76, -1.97, 1.96] },
  'the-gate': { reverse: false, halfSpan: 1.52, joint: 'peg', first: [-2.66, -2.09, 2.01], last: [2.63, -2.13, 2.04] },
  'draw-falls': { reverse: false, halfSpan: 1.77, joint: 'shear', first: [-3.5, -2.31, 2.44], last: [2.77, 2.2, 1.94] },
};

export const RAIL_OFFSET = -2.025;

export function restFrame(survey: readonly TrailRow[], stop?: RestStop) {
  const mid = survey[Math.floor(survey.length / 2)];
  const facing = stop?.reverse ? -1 : 1;
  return { x: mid.x, z: mid.z, acrossX: facing * mid.acrossX, acrossZ: facing * mid.acrossZ };
}

/** Use the full survey, independent of seasonal water and beach trimming. */
export function restCircles() {
  const circles: { x: number; z: number; radius: number; kind: string }[] = [];
  [...COUNTRY.links, ...MAIN_CARRIES, ...bypasses].forEach((link, i) => {
    if (link.kind !== 'portage') return;
    const survey = trailRows(link, trailSeed(link, i));
    const rows = dryRows(survey, terrainHeight);
    if (rows.length < 3) return;
    for (const { x, z } of trailEnds(rows)) circles.push({ x, z, radius: 0.57, kind: 'trailCairn' });
    const stop = restStops[link.id];
    if (!stop) return;
    const { x, z, acrossX, acrossZ } = restFrame(survey, stop);
    const add = (u: number, v: number, radius: number, kind: string) =>
      circles.push({ x: x + u * acrossZ + v * acrossX, z: z - u * acrossX + v * acrossZ, radius, kind });
    add(stop.first[0], stop.first[1], 0.34, 'trailBlaze');
    if (stop.last) add(stop.last[0], stop.last[1], 0.25, 'trailBlaze');
    // Overlapping discs through the crossbar, with room for the
    // head of the fork and a separate foot for each splayed leg.
    const n = Math.ceil((2 * stop.halfSpan) / 0.28);
    for (let j = 0; j <= n; j++) add(stop.halfSpan * ((2 * j) / n - 1), RAIL_OFFSET, 0.17, 'trailRail');
    for (const side of [-1, 1]) {
      const u = side * (stop.halfSpan - 0.51);
      add(u, RAIL_OFFSET, 0.31, 'trailPost');
      if (stop.joint === 'shear') {
        for (const k of [-1, 1]) add(u + 0.091 * side + 0.078 * k, RAIL_OFFSET + k * 0.49, 0.21, 'trailPost');
      }
    }
  });
  // The board spans head height and the carried hull. Cover the
  // full face, including the two corners that stick out past the post.
  for (const link of [GATE_CARRY, ...FALLS.map((f) => f.carry)]) {
    for (const reverse of [false, true]) {
      const { x, z, dx, dz } = blazeFrame(link, reverse);
      for (let i = -2; i <= 2; i++) {
        circles.push({ x: x + i * 0.29 * dx, z: z + i * 0.29 * dz, radius: 0.189, kind: 'portageSign' });
      }
    }
  }
  return circles;
}
