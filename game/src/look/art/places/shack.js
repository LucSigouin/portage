import { K, model, nextId, twig, shift, sides, straw, rod, disc, ring, moved, metal, plain } from '../drawing.js';
import { shale } from '../finds.js';
import { timber, cedar, heart, pitch, rust, iron, wood, clump, stovePipe, pick } from './woodland.js';

function snowshoe(b) {
  moved(b, [-1.52, 1.28, -2.97], [0, Math.PI, 0.18], () => {
    const id = nextId();
    for (const s of sides) {
      rod(
        b,
        [
          [0, 0.54, 0],
          [s * 0.193, 0.453, 0],
          [s * 0.208, 0.211, 0],
          [s * 0.142, -0.136, 0],
          [s * 0.046, -0.397, 0],
          [0, -0.694, 0],
        ],
        0.031,
        heart,
        id,
        K.WOOD,
      );
      for (let j = 0; j < 4; j++) {
        const y = 0.065 * j;
        twig(b, [s * (0.16 + 0.01 * j), y, 0], [-s * 0.16, y + 0.219, 0], 0.01, 0.01, straw, { id }, 4);
        twig(b, [s * 0.122, -0.15, 0], [-s * 0.054, -0.148 - 0.066 * j, 0], 0.01, 0.01, straw, { id }, 4);
      }
    }
    for (const y of [-0.122, 0.229, 0.404]) twig(b, [-0.18, y, 0.008], [0.18, y, 0.008], 0.018, 0.02, cedar, { id });
    ring(b, [0, 0.015, 0.045], 0.103, 0.031, rust, id, [0.62, 0, 0], [1, 1.32, 1]);
    twig(b, [0, 0.51, -0.264], [0, 0.51, 0.07], 0.035, 0.04, iron, { id });
  });
}
function stove(b) {
  moved(b, [1.27, 0, -1.54], [0, 0, 0], () => {
    const id = nextId();
    disc(b, [0, 0.035, 0], 0.635, 0.07, '#695447', id, [0, 0, 0], K.METAL);
    for (const x of sides)
      for (const z of sides) twig(b, [x * 0.355, 0.056, z * 0.282], [x * 0.28, 0.247, z * 0.211], 0.071, 0.049, iron, { id });
    b.box(0.78, 0.58, 0.622, '#654039', { id, pos: [0, 0.462, 0], ...metal });
    for (const y of [0.18, 0.739]) b.box(0.84, 0.073, 0.697, iron, { id, pos: [0, y, 0], ...metal });
    b.box(0.508, 0.376, 0.082, iron, { id, pos: [0, 0.46, 0.32], ...metal });
    disc(b, [0, 0.465, 0.375], 0.126, 0.044, '#914830', id);
    for (let i = -1; i < 2; i++) b.box(0.02, 0.11, 0.021, pitch, { id, pos: [i * 0.055, 0.47, 0.399] });
    twig(b, [0.19, 0.564, 0.364], [0.375, 0.581, 0.418], 0.025, 0.025, straw, { id });
    stovePipe(b, 0, -0.105, 0.717, 4.24, -0.066);
  });
}
// Roof slats still fastened to their purlins. Break each course at a
// different point down the slope and expose the lighter torn edges.
function shakes(b, rows, z0, length, broken) {
  const id = nextId();
  for (let i = 0; i < rows; i++) {
    const n = length - (broken ? [0, 1, 0, 3, 4, 1, 2, 3, 2][i] : 0);
    for (let j = 0; j < n; j++) {
      const z = z0 + 0.35 * j + (i % 2 ? 0.063 : 0),
        x = 0.218 + i * 0.404;
      const y = 0.107 + 0.019 * b.rand();
      const tint = pick(b, ['#52655b', '#738171', '#627568', '#656e64', '#828876', '#887762']);
      b.box(0.46, 0.066, 0.353, tint, { id, pos: [x, y, z], rot: [0, 0, 0.071], kind: K.SHINGLE });
      if (b.rand() < 0.27)
        b.box(0.27, 0.012, 0.052, '#a0a250', { id, pos: [x + 0.068, y + 0.043, z - 0.093], rot: [0, 0, 0.075], ...plain });
    }
  }
}
export function shack() {
  return model(719, (b) => {
    const tone = () => pick(b, ['#77462d', '#88583c', '#714732', '#996949', '#8a5434']);
    // The sill follows the slope all the way down. Keep the centre bay
    // open on three sides so the cache can be seen from the trail.
    for (const s of sides) b.box(0.24, 1.36, 5.89, pitch, { pos: [s * 2.58, -0.68, -0.04], ...wood });
    for (let i = 0; i < 8; i++) {
      const y = 0.108 + 0.276 * i;
      for (const s of sides) {
        const x = s * 2.58;
        if (i < 7) timber(b, [x, y, -3.04 - b.rand() * 0.09], [x, y, i < 2 ? 2.99 : -0.84 - b.rand() * 0.69], 0.154, tone());
        if (i >= 2 && i < (s === 1 ? 4 : 6)) timber(b, [x, y, 1.14 + b.rand() * 0.44], [x, y, 3.05 + b.rand() * 0.17], 0.155, tone());
        if (i < 7) timber(b, [s * 2.705, y + 0.134, -2.75], [s * 0.542, y + 0.134, -2.75], 0.155, tone());
      }
    }
    for (let i = 0; i < 6; i++) {
      const x = 2.48 - i * 0.458;
      timber(b, [-x, 2.165 + 0.259 * i, -2.75], [x, 2.165 + 0.259 * i, -2.75], 0.15, tone());
    }
    for (const s of sides) {
      b.box(0.127, 2.108, 0.317, cedar, { pos: [s * 0.555, 1.05, -2.76], ...wood });
      timber(b, [s * 2.84, 1.86, -3.19], [s * 2.84, 1.86, -0.743], 0.118, pitch);
      moved(b, [0, 3.72, 0], [0, 0, -s * 0.552], () => {
        for (const z of [-3.085, -2.132, -1.13]) {
          b.box(3.57, 0.217, 0.158, cedar, { pos: [s * 1.763, -0.075, z], ...wood });
        }
        if (s < 0) moved(b, [0, 0, -3.29], [0, Math.PI, 0], () => shakes(b, 9, -2.981, 9, true));
        else shakes(b, 9, -3.161, 9, true);
      });
    }
    timber(b, [0, 3.718, -3.421], [0, 3.718, -0.472], 0.16, pitch);
    timber(b, [0, 3.68, -0.854], [0.45, 2.24, 2.74], 0.135, cedar);
    timber(b, [0.425, 2.32, 2.56], [1.96, 0.11, 2.64], 0.12, cedar);
    // The broken roof still hangs from the ridge on the far side.
    for (const [x, y, z] of [
      [0.126, 3.253, 0.702],
      [0.256, 2.825, 1.29],
      [0.404, 2.37, 2.422],
    ]) {
      timber(b, [x, y, z], [-2.58, 2.195 - z * 0.153, z + 0.17], 0.111, heart);
      timber(b, [x, y, z], [2.56, 2.34 - z * 0.24, z - 0.164], 0.104, cedar);
    }
    timber(b, [-2.62, 2.431, -1.34], [-2.563, 1.774, 2.82], 0.114, pitch);
    timber(b, [2.58, 2.609, -1.29], [2.56, 1.647, 2.762], 0.113, pitch);
    // Forked props hold up the two eaves beyond the broken walls.
    for (const s of sides) {
      timber(b, [s * 2.59, 0.95, 2.745], [s * 2.56, s < 0 ? 1.81 : 1.67, 2.74], 0.118, pitch);
      timber(b, [s * 2.57, 1.03, 1.752], [s * 2.58, 1.937, 1.552], 0.11, pitch);
      timber(b, [s * 2.58, 1.72, -1.48], [s * 2.598, s < 0 ? 2.4 : 2.6, -1.31], 0.117, pitch);
    }
    moved(b, [-2.478, 1.541, 1.31], [0, -0.12, -1.036], () => {
      for (const z of [-0.918, 0.85]) b.box(1.8, 0.148, 0.16, pitch, { pos: [0.89, 0, z], ...wood });
      shakes(b, 4, -1.02, 7, false);
    });
    for (let i = 0; i < 13; i++) {
      b.box(0.34 + b.rand() * 0.23, 0.068, 0.84, pick(b, ['#75806c', cedar, '#aea07a']), {
        pos: [b.rand() * 2.5 - 1.5, 0.05, 2.98 - b.rand() * 3.152],
        rot: [0.06, b.rand() * 3, 0.05],
        kind: K.SHINGLE,
      });
    }
    for (const [a, c] of [
      [
        [3.08, 0.14, -0.9],
        [4.17, 0.14, 1.493],
      ],
      [
        [2.869, 0.39, -0.88],
        [3.44, 0.138, 1.805],
      ],
      [
        [-2.964, 0.152, -0.916],
        [-3.852, 0.15, 1.323],
      ],
      [
        [-1.908, 0.14, 3.07],
        [1.448, 0.14, 3.57],
      ],
      [
        [1.247, 0.269, 3.023],
        [3.34, 0.143, 3.921],
      ],
    ])
      timber(b, a, c, 0.149, tone());
    moved(b, [1.267, 0.944, -3.135], [0.189, -0.12, -0.11], () => {
      const id = nextId();
      for (let i = 0; i < 5; i++)
        b.box(0.207, 1.937 - b.rand() * 0.124, 0.093, i % 2 ? rust : '#933626', { id, pos: [-0.421 + 0.211 * i, 0, 0], kind: K.PAINT });
      for (const y of [-0.61, 0.61]) b.box(1.075, 0.141, 0.132, cedar, { id, pos: [0, y, -0.072], ...wood });
      b.plank([-0.44, -0.602, -0.083], [0.394, 0.594, -0.083], 0.119, 0.085, '#bc7749', { id, ...wood });
      ring(b, [0.399, 0.06, -0.087], 0.08, 0.027, iron, id);
    });
    snowshoe(b);
    stove(b);
    // The iron in the scored stump belongs to the pickup, so it comes away.
    const stump = nextId();
    b.cyl(0.451, 0.526, 0.63, pitch, { id: stump, pos: [3.9, 0.298, -3.8], kind: K.BARK }, 11);
    for (const [i, r] of [0.421, 0.328, 0.301, 0.189, 0.161].entries())
      disc(b, [3.9, 0.616 + i * 0.005, -3.8], r, 0.011, i % 2 ? cedar : heart, stump, [0, 0, 0], K.WOOD, 11);
    b.box(.395, .008, .036, pitch, { pos: [3.9, .646, -3.8], rot: [0, .38, 0], kind: K.WOOD });
    for (const [x, z, h] of [
      [3.56, -3.38, 0.41],
      [2.96, 2.478, 0.52],
      [-2.86, 2.47, 0.418],
      [-1.3, 3.05, 0.31],
      [-3.124, -2.509, 0.7],
      [1.85, 2.462, 0.48],
      [2.83, -1.06, 0.577],
      [-0.525, -3.019, 0.405],
    ]) {
      const p = [x, 0, z];
      shale(b, shift(p, -0.11, 0.055, 0.081), [0.25, 0.141, 0.18], x, '#807958');
      clump(b, p, h);
    }
  });
}
