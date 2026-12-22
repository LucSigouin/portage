import { K, moved, nextId, twig, ring, disc, rod, oval, sides, tau, half, sheet, leaf, shift, pointBetween, plain } from '../drawing.js';
import { shale } from '../finds.js';
import { clump, pick, timber, wood, heart, cream, pitch, cedar } from './woodland.js';
const bark = '#6c442f',
  worn = '#e9b967',
  blaze = '#d44421',
  flax = '#e1a244';
const green = ['#627936', '#82903e', '#506c36', '#919d3b'];
const rock = ['#8c8471', '#706558', '#786b5b', '#99917c'];

function rest(b, ground) {
  moved(b, [0, 0, -2.025], [0, 0, 0], () => {
    const rail = timber(b, [-1.648, 1.618, 0], [1.653, 1.618, 0], 0.116, worn, 2, K.WOOD);
    for (const s of sides) {
      const x = s * 1.079;
      const y = ground(x + s * 0.114, -2.025);
      const post = timber(b, [x + s * 0.114, y - 0.12, 0.019], [x, 1.518, 0], 0.133, bark, 1);
      for (const k of sides) {
        timber(b, [x, 1.375, 0], [x - s * 0.064, 1.883, k * 0.227], 0.081, cedar, 1);
        // Lashing crosses on the outside of each fork.
        rod(
          b,
          [
            [x - 0.172 * k, 1.728, 0],
            [x - 0.167 * k, 1.632, 0.134],
            [x, 1.473, 0.153],
            [x + 0.132 * k, 1.312, 0.05],
            [x + 0.122 * k, 1.307, -0.081],
            [x, 1.456, -0.143],
            [x - 0.176 * k, 1.622, -0.145],
            [x - 0.172 * k, 1.728, 0],
          ],
          0.025,
          flax,
          post,
          K.ROPE,
          18,
        );
      }
      for (let j = 0; j < 3; j++)
        ring(
          b,
          [x + s * 0.012, 1.231 + j * 0.053, 0],
          0.143,
          0.028,
          j % 2 ? '#a36426' : worn,
          post,
          [half, 0, 0.03 * j],
          undefined,
          K.ROPE,
          11,
        );
      for (let j = 0; j < 2; j++) disc(b, [s * (1.438 + j * 0.086), 1.617, 0], 0.119, 0.056, blaze, rail, [0, 0, half], K.PAINT);
      for (let j = 0; j < 5; j++) {
        const a = (tau * j) / 5;
        shale(b, [x + s * 0.103 + Math.cos(a) * 0.211, y + 0.082, 0.209 * Math.sin(a)], [0.18, 0.147, 0.157], a, pick(b, rock));
      }
      clump(b, [x + 0.271, y, -0.069], 0.417);
    }
    // A polished patch right where the gunwale sits.
    rod(
      b,
      [
        [-0.783, 1.704, 0.067],
        [-0.45, 1.719, 0.051],
        [0.154, 1.726, 0.046],
        [0.766, 1.708, 0.057],
      ],
      0.021,
      cream,
      rail,
    );
    twig(b, [-0.479, 1.61, 0.119], [0.342, 1.603, 0.117], 0.016, 0.002, '#a65b28', { id: rail }, 4);
  });
}
export function cairn(b) {
  const layers = [
    [0, 0.106, 0, 0.644, 0.202, 0.478],
    [0.091, 0.344, -0.014, 0.535, 0.147, 0.399],
    [-0.021, 0.555, 0.014, 0.397, 0.147, 0.326],
    [-0.061, 0.747, 0.012, 0.319, 0.116, 0.232],
    [0.009, 0.921, 0.006, 0.233, 0.096, 0.176],
    [0.053, 1.055, 0.011, 0.153, 0.085, 0.112],
  ];
  for (const [j, [x, y, z, w, h, d]] of layers.entries()) {
    const id = shale(b, [x, y, z], [w, h, d], j * 0.73, ['#655d51', '#918877', '#736e69', '#af9979', '#847463', '#e8ce9c'][j]);
    if (j === 1 || j === 3)
      for (let k = 0; k < 5; k++)
        oval(
          b,
          k % 2 ? '#a9aa47' : '#85813a',
          [x - 0.54 * w + k * 0.093, y + h * 0.467, z + d * 0.563],
          [0.065, 0.035, 0.061],
          id,
          undefined,
          5,
        );
  }
  for (let j = 0; j < 7; j++) {
    const a = (j * tau) / 7;
    shale(b, [Math.sin(a) * 0.537, 0.074, Math.cos(a) * 0.437], [0.174, 0.125, 0.117], a, pick(b, rock));
  }
  clump(b, [0.395, 0, 0.328], 0.394);
}
function mark(b, p, angle, h, large) {
  moved(b, p, [0, angle, 0], () => {
    const r = large ? 0.239 : 0.168;
    const id = twig(b, [0, -0.13, 0], [0, h, 0], r * 1.214, r, bark, { kind: K.BARK }, 9);
    // Ragged split above a pair of pale cuts. The lower one has aged.
    for (let j = 0; j < 6; j++) {
      const t = (j * tau) / 6,
        x = Math.cos(t),
        z = Math.sin(t);
      twig(
        b,
        [x * r * 0.65, h - 0.11, z * r * 0.65],
        [x * r * 0.814, h + 0.067 + b.rand() * 0.172, z * r * 0.84],
        r * 0.346,
        r * 0.048,
        j % 3 ? cedar : heart,
        { id, ...wood },
        4,
      );
    }
    disc(b, [0, h, 0], r * 0.883, 0.018, heart, id, [0, 0, 0], K.WOOD, 9);
    for (const s of sides) {
      moved(b, [0, 0, 0], [0, s === 1 ? 0 : Math.PI, 0], () => {
        for (const y of [0.863, 1.439]) {
          const c = y > 0.99 ? 0.332 : 0.161;
          const widths = [0.38, 0.66, 0.74, 0.716, 0.627, 0.329];
          const rows = [-1, -0.766, -0.218, 0.246, 0.78, 1].map((u, i) =>
            [-1, -0.51, 0, 0.51, 1].map((t) => {
              const x = t * widths[i] * r;
              const q = y + u * c + 0.028 * Math.sin(3.93 * t + i);
              const radius = r * (1 + (0.214 * (h - q)) / (h + 0.13));
              return [x, q, Math.sqrt(radius * radius - x * x) + 0.009];
            }),
          );
          sheet(b, rows, (i) => (y < 0.99 ? '#b48251' : i === 2 ? blaze : cream), id, K.PAINT);
        }
      });
    }
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      twig(b, [0, 0.473, 0], [Math.cos(a) * 0.644, 0.042, Math.sin(a) * 0.581], r * 0.662, 0.056, bark, { id, kind: K.BARK }, 6);
    }
    if (large) {
      timber(b, [0.123, h - 0.344, -0.047], [0.481, h - 0.118, -0.167], 0.067, cedar, 1);
      timber(b, [-0.19, 1.004, -0.038], [-0.422, 1.171, -0.007], 0.059, bark, 1);
    }
    for (let j = 0; j < 9; j++) {
      b.box(0.133, 0.018, 0.053, j % 3 ? heart : pitch, {
        id,
        pos: [b.rand() - 0.51, 0.044, 0.296 + b.rand() * 0.262],
        rot: [0.071, j * 0.7, -0.01],
        ...plain,
      });
    }
  });
}
function fern(b, p, h) {
  const id = nextId();
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6,
      reach = h * (0.653 + b.rand() * 0.357),
      y = h * (0.472 + b.rand() * 0.47);
    const at = (t) => shift(p, reach * t * Math.cos(a), y * (2 * t - 1.28 * t * t), reach * t * Math.sin(a));
    rod(b, [at(0), at(0.5), at(1)], h * 0.024, green[0], id, K.LEAF, 6, 4);
    for (let j = 0; j < 5; j++) {
      const t = 0.247 + j * 0.144,
        f = h * (0.23 - t * 0.115);
      for (const s of sides)
        leaf(b, at(t), shift(at(t + 0.164), s * f * Math.sin(a), f * 0.425, -s * f * Math.cos(a)), 0.044 * h, green[(i + j) % 4], id);
    }
  }
}
function path(b, ground) {
  const id = nextId();
  // A root appears twice through the dust, thinning across the path.
  for (const [x, s] of [
    [-2.681, 1],
    [1.38, -1],
    [3.042, -1],
  ]) {
    const a = [x, ground(x, s * 1.383) + 0.069, s * 1.383],
      c = [x + 0.542, ground(x + 0.542, -s * 0.38) + 0.098, -s * 0.38];
    rod(
      b,
      [a, shift(pointBetween(a, c, 0.36), 0.094, 0.035), shift(pointBetween(a, c, 0.7), -0.027, -0.016), c],
      0.053,
      bark,
      id,
      K.BARK,
      9,
    );
    twig(b, pointBetween(a, c, 0.438), [x - 0.394, ground(x - 0.394, -0.188 * s) + 0.039, -0.188 * s], 0.051, 0.013, cedar, { id }, 5);
  }
  for (let j = 0; j < 62; j++) {
    const x = b.rand() * 7.134 - 3.567,
      z = (b.rand() - 0.5) * 1.638;
    b.box(0.064 + b.rand() * 0.147, 0.018, 0.031, j % 3 ? '#855531' : '#d9ad66', {
      id,
      pos: [x, ground(x, z) + 0.066, z],
      rot: [0, b.rand() * 0.811 - 0.56, 0],
      ...plain,
    });
  }
  for (const s of sides) {
    for (let j = 0; j < 21; j++) {
      const x = -3.49 + j * 0.34,
        z = s * (1.074 + b.rand() * 0.212),
        r = 0.075 + b.rand() * 0.19;
      shale(b, [x, ground(x, z) + 0.054, z], [r * 1.348, r * 0.638, r], x, pick(b, rock));
      if (j % 3 === 1) clump(b, [x, ground(x, z), z + s * 0.132], 0.217 + b.rand() * 0.227);
    }
  }
  for (const x of [-2.113, -1.853, 0.582, 0.92, 2.722]) {
    const z = 0.423 * Math.sin(x * 3);
    shale(b, [x, ground(x, z) + 0.067, z], [0.362, 0.074, 0.21], x, pick(b, rock));
  }
}
// Each prop has its own foot on the sloping ground. The pole stays level.
export function wayside(b, ground) {
  const at = (x, z) => [x, ground(x, z), z];
  path(b, ground);
  rest(b, ground);
  mark(b, at(-2.907, -1.816), -0.81, 2.322, true);
  mark(b, at(2.744, -1.639), 0.91, 1.994, false);
  fern(b, at(-2.473, -1.449), 0.532);
  fern(b, at(2.621, -1.304), 0.468);
  fern(b, at(1.594, 1.596), 0.399);
  for (const [x, z] of [
    [-1.862, -1.611],
    [-3.159, -1.432],
    [2.959, -1.024],
    [0.628, -1.745],
    [-1.262, 0.816],
  ])
    clump(b, at(x, z), 0.346);
}
