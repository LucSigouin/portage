import { K, model, moved, sides, twig, rod, disc, ring, pointBetween, nextId, half, metal } from '../drawing.js';
import { lantern } from '../equipment.js';
import { planks, roof, door, bench } from './joinery.js';
import { winch, sheave } from './machinery.js';
import {
  plaque,
  sash,
  stovePipe,
  firewood,
  timber,
  clump,
  pine,
  rust,
  cedar,
  pitch,
  fir,
  iron,
  cream,
  zinc,
  wood,
  paint,
} from './woodland.js';

function bunkhouse(b) {
  const boards = ['#865335', '#955f41', '#a26f45', '#aa7545'];
  const id = nextId();
  for (const s of sides) {
    planks(b, 10, 2.573, [0, 0, s * 2.2], s > 0 ? 0 : Math.PI, boards, true);
    planks(b, 4.4, 2.573, [s * 5, 0, 0], s * half, boards);
    for (const k of sides) {
      b.box(0.214, 2.543, 0.221, pine, { pos: [s * 5, 1.271, k * 2.206], id, ...paint });
      for (const x of [1.584, 3.78]) sash(b, [x * s, 1.447, k * 2.304], k > 0 ? 0 : Math.PI, 1.074, 0.86, cream);
      sash(b, [s * 5.087, 1.403, k * 1.074], s * half, 0.956, 0.789);
    }
    disc(b, [s * 5.092, 3.034, 0], 0.257, 0.066, iron, id, [0, 0, half]);
  }
  moved(b, [0, 0, 0], [0, half, 0], () =>
    roof(b, 4.4, 10, 2.572, 1.275, '#ac7848', ['#3f504e', '#485251', '#475354', '#64726c'], pine, 0.332),
  );
  stovePipe(b, -2.919, -0.541, 3.195, 4.922);
  b.box(1.389, 2.234, 0.126, cream, { id, pos: [0, 1.115, 2.376], ...paint });
  door(b, [0, 0.128, 2.491], 1.15, 2.046, rust);
  b.box(1.774, 0.144, 0.574, fir, { id, pos: [0, 0.071, 2.713], ...wood });
  for (const x of [-0.95, 0.95]) b.box(0.14, 0.446, 0.425, pitch, { id, pos: [x, 2.39, 2.505], ...wood });
  plaque(b, 'CAMP 9', [0, 2.518, 2.703], 2.921, 0.618, cream, pine);
  bench(b, [2.609, 0, 2.649], 3.192);
  firewood(b, [-2.594, 0, 2.597], 0, 9, 3);
  lantern(b, 1.496, 0.496, 2.664);
  for (const s of sides) clump(b, [s * 4.59, 0, 2.514], 0.503);
}
function cookhouse(b) {
  const id = nextId(),
    boards = ['#ac7d4d', '#cd9c64', '#c6965f', '#dbaf72'];
  for (const s of sides) {
    planks(b, 4.4, 2.681, [0, 0, s * 2.8], s > 0 ? 0 : Math.PI, boards);
    planks(b, 5.6, 2.681, [s * 2.2, 0, 0], s * half, boards, true);
    for (const k of sides) {
      b.box(0.167, 2.68, 0.164, maroon, { pos: [s * 2.2, 1.34, k * 2.8], id, ...paint });
      sash(b, [s * 2.291, 1.478, k * 1.275], s * half, 0.927, 0.788, cream, true);
    }
  }
  roof(b, 4.4, 5.6, 2.674, 1.564, '#bf8c54', ['#9c3826', '#a7452b', '#ac4228', '#d46839'], maroon);
  stovePipe(b, -0.884, -1.5, 3.165, 5.29);
  sash(b, [0.984, 1.509, 2.885], 0, 1.199, 0.867, cream, true);
  sash(b, [0, 1.51, -2.884], Math.PI, 1.243, 0.9);
  b.box(1.297, 2.259, 0.102, cream, { id, pos: [-0.702, 1.13, 2.924], ...paint });
  door(b, [-0.699, 0.149, 3.021], 1.076, 2.016, pine);
  firewood(b, [0.196, 0, -3.207], Math.PI, 10, 4);
  b.box(4.75, 0.19, 1.692, fir, { id, pos: [0, 0.092, 3.684], ...wood });
  for (const s of sides) {
    timber(b, [s * 2.096, 0.158, 4.276], [s * 2.096, 2.37, 4.276], 0.115, cedar, 0);
    b.plank([s * 2.096, 1.802, 4.276], [s * 1.662, 2.329, 4.276], 0.117, 0.129, cedar, { id, ...wood });
  }
  b.box(4.87, 0.136, 1.934, iron, { id, pos: [0, 2.534, 3.809], rot: [0.193, 0, 0], ...metal });
  b.box(4.92, 0.212, 0.112, maroon, { id, pos: [0, 2.307, 4.749], ...paint });
  plaque(b, 'COOK', [0, 3.224, 2.922], 1.921, 0.513, cream, maroon);
  for (const s of sides) b.box(0.105, 0.831, 0.384, cedar, { id, pos: [1.275 + s * 0.451, 0.572, 3.441], ...wood });
  b.box(1.231, 0.076, 0.71, fir, { id, pos: [1.275, 1.002, 3.441], ...wood });
  b.cyl(0.31, 0.227, 0.197, zinc, { id, pos: [1.238, 1.139, 3.486], ...metal }, 10);
  disc(b, [1.238, 1.238, 3.486], 0.254, 0.012, iron, id, [0, 0, 0]);
  // Dinner triangle with an open corner, striker hung separately.
  moved(b, [-1.436, 1.849, 4.586], [0, -0.289, 0], () => {
    const loop = nextId();
    twig(b, [0, 0.19, 0], [0, 0.578, 0], 0.024, 0.021, pitch, { id: loop });
    for (const [a, c] of [
      [
        [0, 0.222, 0],
        [-0.329, -0.32, 0],
      ],
      [
        [-0.347, -0.32, 0],
        [0.357, -0.32, 0],
      ],
      [
        [0.351, -0.32, 0],
        [0.076, 0.13, 0],
      ],
      [
        [0.471, -0.259, 0],
        [0.507, 0.294, 0],
      ],
    ])
      twig(b, a, c, 0.034, 0.034, iron, { id: loop, ...metal });
    twig(b, [0.504, 0.286, 0], [0.504, 0.662, 0], 0.021, 0.022, pitch, { id: loop });
  });
  clump(b, [2.434, 0, 2.62], 0.564);
}
const maroon = '#782f25';
function jammer(b) {
  const id = nextId();
  for (const s of sides) {
    b.box(0.395, 0.394, 5.438, pitch, { id, pos: [s * 1.119, 0.189, 0], ...wood, axis: 2 });
    b.box(0.368, 0.326, 0.879, cedar, { id, pos: [s * 1.119, 0.367, 2.903], rot: [-0.498, 0, 0], ...wood });
    b.box(0.411, 0.079, 0.925, iron, { id, pos: [s * 1.119, 0.193, 2.969], rot: [-0.498, 0, 0], ...metal });
  }
  for (const z of [-2.454, -1.664, -0.842, -0.024, 0.798, 1.647, 2.236]) {
    b.box(2.956, 0.217, 0.426, fir, { id, pos: [0, 0.476, z], ...wood });
    for (const s of sides) disc(b, [s * 1.115, 0.598, z], 0.068, 0.059, iron, id, [0, 0, 0]);
  }
  winch(b, [0, 0.585, -1.273], 0);
  const head = [1.197, 8.594, 5.198],
    cable = nextId();
  for (const s of sides) {
    const foot = [s * 1.114, 0.489, 2.191],
      top = [1.197 + s * 0.152, 8.649, 5.183];
    const pole = timber(b, foot, top, 0.193, s > 0 ? fir : cedar, 1, K.WOOD);
    for (const t of [0.023, 0.114, 0.858, 0.947])
      twig(b, pointBetween(foot, top, t), pointBetween(foot, top, t + 0.03), 0.217, 0.218, iron, { id: pole, ...metal });
    twig(b, head, [s * 1.29, 0.577, -2.431], 0.041, 0.041, iron, { id: cable, ...metal }, 5);
    b.box(0.471, 0.507, 0.351, rust, { id, pos: [s * 1.102, 0.71, 2.298], ...metal });
    disc(b, [s * 1.102, 0.709, 2.497], 0.102, 0.106, iron, id);
  }
  twig(b, [0, 1.99, -1.178], head, 0.052, 0.052, pitch, { id: cable }, 5);
  twig(b, [0.658, 8.562, 5.188], [1.754, 8.562, 5.188], 0.113, 0.118, iron, { id: cable });
  moved(b, head, [0, 0, 0], () => {
    b.box(0.502, 0.619, 0.353, iron, { id: cable, pos: [0, -0.231, 0.119], ...metal });
    sheave(b, [0, -0.264, 0.384], 0.358);
    twig(b, [0.293, -0.347, 0.432], [0.293, -5.366, 0.432], 0.049, 0.049, iron, { id: cable, ...metal });
    moved(b, [0.293, -5.352, 0.432], [0, 0.189, 0], () => {
      const tongs = nextId();
      ring(b, [0, -0.113, 0], 0.149, 0.064, rust, tongs);
      for (const s of sides)
        rod(
          b,
          [
            [0, -0.236, 0],
            [s * 0.344, -0.432, 0],
            [0, -0.721, s * 0.05],
            [-s * 0.477, -1.217, s * 0.05],
            [-s * 0.409, -1.574, 0],
            [-s * 0.204, -1.701, 0],
          ],
          0.064,
          iron,
          tongs,
          K.METAL,
          16,
        );
      disc(b, [0, -0.746, 0], 0.119, 0.312, rust, tongs);
    });
  });
  timber(b, [-1.95, 0.347, 5.223], [4.639, 0.342, 6.051], 0.368, cedar);
  timber(b, [-1.778, 0.232, 4.352], [2.675, 0.232, 4.758], 0.242, pitch);
}
export function bunkhouses() {
  return model(904, (b) => {
    moved(b, [-1.4, 0, -6], [0, 0, 0], () => bunkhouse(b));
    moved(b, [5.4, 0, 0.7], [0, 0, 0], () => cookhouse(b));
    for (const [x, z] of [
      [-6.9, 0.581],
      [-4.21, 3.744],
      [6.381, -2.673],
      [3.097, 2.763],
      [-1.127, 8.31],
    ])
      clump(b, [x, 0, z], 0.441);
  });
}

export function crane() {
  return model(905, (b) => moved(b, [-5.9, 0, 2.2], [0, 0, 0], () => jammer(b)));
}
