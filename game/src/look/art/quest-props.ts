/** Pickups that belong to a particular place. They keep the same cache
 * actions and save IDs, with their own ready and searched drawings. */
import { Vector3 } from 'three';
import { NODE_IDS } from '../../data/nodes.ts';
import type { NodeDefinition } from '../../data/types.ts';
import { KIND } from '../b2/detail.js';
import { nextId, THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import type { NodeBuilder } from '../nodes.ts';

const metal = { kind: KIND.METAL };
const wood = { kind: KIND.WOOD };
const paint = { kind: KIND.PAINT };
const pen = { kind: KIND.PLAIN, flat: true, id: THIN };
const rim = '#f6dc96', iron = '#344853', rust = '#a13a26';
const fir = '#75412e', boards = '#bd753d', dark = '#342c2d';

// The scored stump is part of the cabin drawing, sunk 10 cm with the
// foundations. The notch remains when the iron is lifted out.
const hatchet: NodeBuilder = (b, stage) => {
  const head = nextId();
  stage.fresh(() => {
    // The blade flares below the eye. The bright bevel catches the sky
    // even from the trail, with only a short split stub left in the socket.
    const blade = [
      [.509, -.196, .199, .007], [.585, -.213, .181, .031],
      [.638, -.129, .128, .049], [.733, -.073, .103, .064], [.795, -.08, .094, .061],
    ].map(([y, l, r, w]) => [
      new Vector3(l, y, -w), new Vector3(r, y, -w), new Vector3(r, y, w),
      new Vector3(l, y, w), new Vector3(l, y, -w),
    ]);
    b.grid(blade, (i, j) => !i ? '#c3d7d5' : j === 1 ? '#788b94' : '#445363', () => head, metal);
    b.box(.173, .119, .154, iron, { id: head, pos: [.009, .807, 0], ...metal });
    b.cyl(.055, .063, .24, '#a86a34', { pos: [.004, .785, 0], rot: [1.21, .14, .03], ...wood }, 7);
    b.cyl(.086, .079, .071, '#d64628', { pos: [.008, .82, .09], rot: [1.27, .08, 0], ...paint }, 8);
    b.box(.078, .021, .265, '#ca3b23', { pos: [-.082, .781, .167], rot: [.41, -.86, .19], ...paint });
    b.box(.061, .018, .191, '#ef5b21', { pos: [-.071, .827, .127], rot: [.08, -1.26, .1], ...paint });
  });
  stage.spent(() => {
    b.box(.078, .024, .2, '#de963d', { pos: [.133, .562, -.027], rot: [.05, .94, .03], ...wood });
    b.box(.033, .02, .123, '#b9753c', { pos: [-.111, .557, .097], rot: [0, -.76, .09], ...wood });
  });
};

function aerial(b: Builder) {
  const pole = nextId();
  b.beam([-1.28, -.2, -.7], [-1.35, 4.76, -.75], .088, '#71432e', { id: pole, r2: .053, ...wood }, 7);
  for (const h of [3.2, 3.4, 4.12]) b.cyl(.069, .068, .095, '#edd3af', { id: pole, pos: [-1.34, h, -.74], ...paint }, 7);
  for (const [height, span] of [[4.68, .87], [4.36, .52]]) {
    b.beam([-1.35 - span, height, -.75], [-1.35 + span, height, -.75], .036, dark, pen, 5);
    for (const s of [-1, 1]) b.cyl(.06, .054, .16, '#94b9b2', { pos: [-1.35 + s * span, height + .04, -.75], ...metal }, 6);
  }
  b.tube([[-1.88, 4.4, -.75], [-1.82, 3.41, -.79], [-1.57, 2.97, -.91], [-1.31, 1.96, -.97]], .019, dark, { ...pen, steps: 9 }, 4);
}

function crystalRadio(b: Builder, x: number, y: number, z: number) {
  const radio = nextId();
  b.box(.747, .488, .367, fir, { pos: [x, y, z], ...wood });
  b.box(.685, .407, .043, '#203239', { id: radio, pos: [x, y, z + .19], ...paint });
  for (let j = 0; j < 5; j++) b.box(.29, .024, .025, '#b6804d', { id: radio, pos: [x - .147, y - .117 + j * .058, z + .218], ...wood });
  b.box(.215, .099, .023, rim, { pos: [x + .166, y + .077, z + .219], ...pen });
  for (const k of [.106, .231]) b.cyl(.046, .045, .043, '#cfab5e', { pos: [x + k, y - .086, z + .228], rot: [Math.PI / 2, 0, 0], ...metal }, 8);
}

// A shanty for one desk at the end of the tote road. The heavy shutter
// swings flush against the wall when the crew pries the door open.
const office: NodeBuilder = (b, stage) => {
  const wall = nextId(), trim = nextId(), roof = nextId();
  b.box(2.65, .4, 2.05, dark, { pos: [0, .023, 0], ...wood });
  b.box(2.47, 2.23, .138, '#644031', { pos: [0, 1.236, -.961], ...wood });
  // Rear shutters and their one remaining diagonal stay.
  for (const s of [-1, 1]) {
    b.box(.962, .972, .11, '#3d6356', { pos: [s * .483, 1.466, -1.058], ...wood });
    for (const y of [1.114, 1.823]) b.box(.907, .091, .132, boards, { pos: [s * .483, y, -1.12], ...wood });
  }
  b.box(1.097, .11, .111, boards, { pos: [-.485, 1.473, -1.116], rot: [0, 0, .712], ...wood });
  for (let i = 0; i < 10; i++) {
    const tone = ['#4c7a69', '#537a5e', '#5a806c', '#51755e'][i % 4];
    const y = .31 + i * .214;
    for (const s of [-1, 1]) {
      b.box(.128, .22, 2.07, tone, { id: wall, pos: [s * 1.22, y, 0], ...paint });
      b.box(.407, .22, 1.966, tone, { id: wall, pos: [s * .965, y, 0], ...paint });
    }
    b.box(.433, .22, .14, tone, { id: wall, pos: [.592, y, .96], ...paint });
  }
  for (const s of [-1, 1]) {
    for (const z of [-.98, .98]) b.box(.172, 2.45, .164, fir, { id: trim, pos: [s * 1.217, 1.126, z], ...wood });
    // Rain-dark roof with a turned lip and rusty standing seams.
    const pitch = s * -.474;
    b.box(1.732, .14, 2.62, '#763728', { id: roof, pos: [s * .774, 2.816, 0], rot: [0, 0, pitch], ...metal });
    for (let j = -3; j <= 3; j++) {
      b.box(1.758, .072, .045, '#a75130', { id: roof, pos: [s * .81, 2.891, .395 * j], rot: [0, 0, pitch], ...metal });
    }
    for (const face of [-1, 1]) b.box(1.785, .164, .089, '#bd7f41',
      { id: trim, pos: [s * .781, 2.819, 1.314 * face], rot: [0, 0, pitch], ...wood });
    for (let j = 0; j < 5; j++) b.box(2.6 - j * .49, .154, .118, boards, { id: wall, pos: [0, 2.408 + j * .143, s * .982], ...wood });
    // Glazed side windows pick up a warm sliver of sky.
    b.box(.116, .926, 1.21, rim, { id: trim, pos: [s * 1.282, 1.479, .013], ...wood });
    b.box(.058, .784, 1.079, '#254450', { id: wall, pos: [s * 1.345, 1.48, .014], ...paint });
    b.box(.048, .315, .94, '#5f9391', { id: wall, pos: [s * 1.357, 1.662, .012], ...paint });
    b.box(.067, .801, .052, rim, { pos: [s * 1.38, 1.479, .01], ...pen });
    b.box(.067, .051, 1.122, rim, { pos: [s * 1.38, 1.48, .01], ...pen });
  }
  b.box(.139, .126, 2.7, rust, { id: roof, pos: [0, 3.225, 0], ...metal });
  b.box(1.9, .44, .106, '#75322a', { pos: [0, 2.56, 1.107], ...paint });
  b.stencil('OFFICE', [-.69, 2.411, 1.165], [1, 0, 0], [0, 1, 0], .3, '#ffecbc');
  b.box(1.589, .179, .62, fir, { pos: [-.286, .088, 1.238], ...wood });
  for (const x of [-.87, .362]) b.box(.106, 2.225, .154, rim, { id: trim, pos: [x, 1.214, 1.009], ...wood });
  b.box(1.28, .126, .137, rim, { id: trim, pos: [-.246, 2.261, 1.017], ...wood });
  b.box(.554, 2.212, .116, '#527862', { id: wall, pos: [.733, 1.221, .976], ...paint });
  b.box(.41, .501, .067, '#f4c966', { pos: [.768, 1.73, 1.079], ...paint });
  b.stencil('9', [.675, 1.568, 1.115], [1, 0, 0], [0, 1, 0], .324, '#452e28');
  aerial(b);
  stage.fresh(() => {
    const door = nextId();
    for (let j = 0; j < 5; j++) b.box(.223, 1.982, .12, j % 2 ? '#c34723' : '#b13c25', { id: door, pos: [-.692 + .221 * j, 1.217, 1.007], ...paint });
    b.box(.769, .681, .05, fir, { pos: [-.249, 1.674, 1.073], ...wood });
    b.box(.63, .532, .039, '#325565', { pos: [-.249, 1.676, 1.103], ...paint });
    b.box(.058, .594, .062, boards, { pos: [-.247, 1.666, 1.123], ...pen });
    for (const y of [.481, 2.062]) b.box(.413, .108, .06, iron, { pos: [-.632, y, 1.106], ...metal });
    b.box(.402, .116, .071, '#522e22', { pos: [.283, 1.091, 1.11], ...metal });
    b.torus(.076, .022, '#d1ad71', { pos: [.23, 1.089, 1.193], ...metal }, 10, 4);
    b.box(.157, .154, .088, '#ecaf37', { pos: [.23, .994, 1.212], ...metal, glow: .16 });
  });
  stage.spent(() => {
    b.box(1.16, .13, .57, '#855036', { pos: [-.205, .897, .412], ...wood });
    b.box(1.034, .665, .44, fir, { pos: [-.197, .516, .396], ...wood });
    crystalRadio(b, -.201, 1.2, .439);
    b.box(.097, 1.938, 1.024, rust, { pos: [-.687, 1.204, .41], ...paint });
    b.box(.343, .096, .068, '#522e22', { pos: [.38, 1.018, 1.108], rot: [0, 0, 1.107], ...metal });
  });
};

export const QUEST_PROPS = { hatchet, office };
export type QuestProp = keyof typeof QUEST_PROPS;
export function questProp(node: NodeDefinition): QuestProp | undefined {
  if (node.id === NODE_IDS.atticChest) return 'hatchet';
  if (node.id === NODE_IDS.signalHut) return 'office';
  return undefined;
}
