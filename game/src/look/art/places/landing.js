import { K, nextId, tau, half, sides, ink, linen, red, straw, disc, ring, rod, twig, moved, loft, sheet, metal, stud } from '../drawing.js';
import { THIN } from '../../b2/geo.js';

export const WHARF_BOARDS = ['#bea078', '#b18861', '#cbab7e', '#b7906c', '#cfa674'];

// Square-cut nails at the joists. Old splits start at an end and run
// along the grain. Follow the slope of each board up the hill.
export function boardWear(b, z, length, start, finish, width, index) {
  const slope = (finish - start) / length;
  const top = start + .035 * Math.hypot(1, slope) + .006;
  const at = (x, v) => [x, top + v * slope, z + v];
  const wash = (x, v, run, w, fade, tone) => sheet(b, [
    [at(x, v + w), at(x - .006, v - w)],
    [at(x + run, v + fade), at(x + run + .004, v - fade)],
  ], tone, THIN, K.PLAIN);
  for (const side of sides) {
    const x = side * .817;
    const v = length * (.48 + .2 * Math.sin(index * 4.7 + side));
    wash(x - .018, v, .036, .017, .02, ink);
  }
  const sign = index % 2 ? -1 : 1;
  if (index % 3) {
    const size = .15 + .34 * b.rand();
    wash(sign * (width * .5 - .007), .067 + .045 * b.rand(), -size * sign, .016, .001, '#674639');
  }
  if (index % 4 !== 2) wash(-.4 * sign, length * .68, (.18 + .48 * b.rand()) * sign, .012, .002, '#e3bc84');
}

const joist = '#765037',
  wood = { kind: K.WOOD },
  iron = '#364449',
  tin = '#96a8a1';
const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const head = 1.8,
  cut = head - 5.5;

function post(b, x, z, h, big) {
  const id = nextId(),
    r = big ? 0.149 : 0.115;
  moved(b, [x, 0, z], [0, x * z, 0], () => {
    twig(b, [0, -0.91, 0], [0, h, 0], r * 1.08, r, '#93643d', { id, kind: K.BARK }, 10);
    for (const [y, k, tone] of [
      [0.12, 0.38, '#485148'],
      [0.319, 0.069, joist],
      [0.458, 0.086, iron],
      [h - 0.104, 0.053, iron],
    ]) {
      disc(b, [0, y, 0], r * 1.106, k, tone, id, [0, 0, 0], K.METAL, 10);
    }
    disc(b, [0, h, 0], r, 0.021, '#ebbc78', id, [0, 0, 0], K.WOOD, 10);
    for (const ratio of [0.37, 0.7]) ring(b, [0, h + 0.012, 0], ratio * r, 0.005, joist, id, [half, 0, 0]);
    if (big) {
      for (const [y, tone] of [
        [0.395, linen],
        [0.293, red],
        [0.191, linen],
      ])
        disc(b, [0, h - Number(y), 0], r * 1.035, 0.101, tone, id, [0, 0, 0], K.PAINT, 10);
      for (let j = 0; j < 4; j++)
        ring(b, [0, 0.823 + 0.051 * j, 0], 0.16, 0.031, j % 2 ? '#d29346' : straw, id, [half, 0, 0.022 * j], undefined, K.ROPE);
    }
  });
}
function wharf(b) {
  const deck = WHARF_BOARDS;
  for (const s of sides) {
    b.box(0.195, 0.209, 5.758, joist, { pos: [s * 0.81, 0.454, -0.83], ...wood });
    b.box(5.69, 0.213, 0.174, joist, { pos: [0, 0.455, 2.73 + s * 0.83], ...wood });
    for (const x of [-2.59, 2.59]) post(b, x, 2.73 + s * 0.79, x * s > 0 ? 1.782 : 1.562, true);
    for (let i = 0; i < 3; i++) post(b, 0.919 * s, -3.419 + 2.15 * i, i === 1 ? 1.12 : 1.33, false);
    b.box(0.12, 0.185, 1.813, joist, { pos: [2.556 * s, 0.459, 2.72], ...wood });
    for (let j = 0; j < 2; j++) {
      const z = -3.419 + 2.446 * j;
      b.plank([0.953 * s, 0.082, z], [0.953 * s, 0.49, z + 2.446], 0.113, 0.102, joist, { ...wood, twist: half });
    }
    for (const x of [-2.54, -0.89, 0.89, 2.54]) b.bolt(x, 0.454, 2.734 + 0.921 * s, iron, 0.039, 'z');
    b.plank([2.554 * s, 0.07, 3.555], [1.686 * s, 0.458, 3.555], 0.112, 0.093, '#986136', wood);
  }
  // Two extra planks across the head keep an open aisle between the
  // last pair of posts and the gear, even with four people on the pier.
  for (let i = 0; i < 20; i++) {
    const z = cut + 0.125 + i * 0.25;
    b.box(2.018 + 0.071 * b.rand(), 0.089, 0.243, deck[i % 5], { pos: [0, 0.6, z], kind: K.DRIFT });
    for (const s of sides) b.tack(0.714 * s, 0.648, z, 0.014, ink);
  }
  for (let i = 0; i < 10; i++) {
    const z = head - 0.5 + 0.118 + 0.235 * i;
    b.box(5.57 + 0.055 * b.rand(), 0.094, 0.224, deck[(3 * i + 1) % 5], { pos: [0, 0.6, z], kind: K.DRIFT });
    for (const x of [-2.43, -0.89, 0.89, 2.43]) b.tack(x, 0.653, z, 0.017, ink);
  }
  // The outer striped post carries the same red enamel as the porch
  // light. The glass is wide enough to catch the eye over the water.
  moved(b, [2.59, 1.795, 3.52], [0, 0.24, 0], () => {
    const cage = nextId();
    b.cyl(0.153, 0.187, 0.118, red, { id: cage, pos: [0, 0.06, 0], kind: K.PAINT }, 8);
    b.cyl(0.139, 0.159, 0.326, '#ffe08a', { id: cage, glow: 1, pos: [0, 0.273, 0], kind: K.PLAIN }, 8);
    for (const side of sides)
      for (const face of sides)
        twig(b, [0.123 * side, 0.093, 0.123 * face], [0.108 * side, 0.448, 0.108 * face], 0.016, 0.014, iron, { id: cage }, 4);
    b.cyl(0.088, 0.195, 0.128, red, { id: cage, pos: [0, 0.476, 0], kind: K.PAINT }, 8);
    ring(b, [0, 0.561, 0], 0.069, 0.014, iron, cage, [0, 0, 0], undefined, K.METAL, 8);
  });
  // Tarred rubbing strake and a red edge visible from water level.
  for (const s of sides) {
    const z = 2.722 + s * 0.952;
    b.box(5.64, 0.141, 0.073, '#31635f', { pos: [0, 0.552, z], kind: K.PAINT });
    b.box(5.615, 0.038, 0.077, '#df633b', { pos: [0, 0.601, z], kind: K.PAINT });
    for (let j = -4; j <= 4; j++) b.bolt(j * 0.623, 0.548, z + s * 0.041, iron, 0.016, 'z');
    rod(
      b,
      [
        [s * 2.547, 0.93, 1.867],
        [s * 2.796, 0.797, 2.242],
        [s * 2.862, 0.701, 2.764],
        [s * 2.815, 0.774, 3.231],
        [s * 2.644, 0.968, 3.662],
      ],
      0.038,
      straw,
      nextId(),
      K.ROPE,
      22,
      7,
    );
  }
}

// Turn the aluminium skiff keel-up across the jetty, giving the walk its full width.
function skiff(b) {
  moved(b, [-0.769, 0.651, 3.038], [0, -0.052, 0], () => {
    const id = nextId();
    const cross = (u, t) => {
      const x = 1.714 * u,
        w = 0.568 * Math.pow(Math.max(0.001, 1 - (u - 0.004) ** 2), 0.618);
      return [
        x,
        0.038 + 0.425 * Math.cos(t * half) ** 2 - 0.143 * Math.pow(u, 6) * Math.cos(t * half) ** 2,
        w * Math.sin(t * half) * 0.43 + 0.57 * w * t,
      ];
    };
    sheet(
      b,
      range(22, (a) => range(10, (t) => cross(a * 2 - 1, 2 * t - 1))),
      (_, j) => (j === 0 || j === 9 ? '#36676a' : j === 1 || j === 8 ? '#cc5637' : j === 4 || j === 5 ? tin : '#c5cdba'),
      id,
      K.METAL,
    );
    for (const q of [-1, -0.43, 0, 0.43, 1]) {
      rod(
        b,
        range(22, (t) => cross(2 * t - 1, q)),
        q === 0 ? 0.034 : 0.023,
        q === 0 ? iron : q * q === 1 ? '#663e28' : '#75908c',
        id,
        K.METAL,
        24,
        6,
      );
    }
    for (const u of [-0.63, 0.52]) {
      const line = range(20, (t) => {
        const [x, y, z] = cross(u, t * 2 - 1);
        return [x, y + 0.014, z * 1.019];
      });
      rod(b, line, 0.024, '#bc843f', id, K.ROPE, 21, 7);
      for (const s of sides) {
        const [x, y, z] = cross(u, s);
        twig(b, [x, y, z], [x, y - 0.041, z + 0.053 * s], 0.024, 0.024, '#bc843f', { id, kind: K.ROPE });
      }
    }
  });
}
function mooring(b) {
  const cord = nextId(),
    colour = '#eda649';
  // Cleat, figure eight and a loose run to the post with the tail coiled on deck.
  b.box(0.441, 0.043, 0.13, iron, { pos: [0.958, 0.671, 3.425], ...metal });
  twig(b, [0.727, 0.803, 3.42], [1.198, 0.803, 3.42], 0.035, 0.035, iron, metal);
  for (const s of sides) twig(b, [0.958 + s * 0.069, 0.669, 3.42], [0.958 + s * 0.128, 0.809, 3.42], 0.038, 0.046, iron, metal);
  rod(
    b,
    [
      [0.935, 0.72, 3.489],
      [0.829, 0.737, 3.456],
      [0.836, 0.746, 3.343],
      [1.07, 0.762, 3.49],
      [1.142, 0.752, 3.377],
      [0.986, 0.761, 3.386],
      [0.83, 0.779, 3.474],
      [0.966, 0.756, 3.557],
      [1.455, 0.575, 3.871],
      [1.988, 0.456, 3.948],
      [2.428, 0.823, 3.711],
      [2.619, 0.919, 3.655],
    ],
    0.033,
    colour,
    cord,
    K.ROPE,
    43,
    7,
  );
  rod(
    b,
    range(86, (t) => {
      const a = t * 9 * tau,
        r = 0.34 - t * 0.191;
      return [1.79 + r * Math.sin(a), 0.684 + 0.015 * Math.sin(t * 14) + t * 0.112, 3.048 + r * 0.881 * Math.cos(a)];
    }),
    0.034,
    colour,
    cord,
    K.ROPE,
    134,
    6,
  );
  rod(
    b,
    [
      [1.79, 0.683, 3.388],
      [1.52, 0.684, 3.441],
      [1.243, 0.694, 3.286],
      [0.935, 0.72, 3.489],
    ],
    0.035,
    colour,
    cord,
    K.ROPE,
  );
  // Two tyre fenders are lashed through the fascia.
  for (const s of sides) {
    const x = 1.798 * s,
      id = nextId();
    ring(b, [x, 0.32, 3.779], 0.237, 0.08, '#33393e', id, [0, -0.042, 0.018], undefined, K.PLAIN, 22);
    ring(b, [x, 0.32, 3.848], 0.237, 0.009, '#626464', id);
    for (const k of sides)
      rod(
        b,
        [
          [x + k * 0.066, 0.622, 3.577],
          [x + k * 0.066, 0.667, 3.687],
          [x + k * 0.068, 0.584, 3.856],
          [x + k * 0.06, 0.484, 3.778],
          [x + k * 0.06, 0.6, 3.677],
        ],
        0.021,
        straw,
        id,
        K.ROPE,
      );
  }
}
function fishing(b) {
  moved(b, [1.349, 0.646, 2.643], [0, 0.243, 0], () => {
    const id = loft(
      b,
      tin,
      [
        [0, 0.143, 0.143],
        [0.318, 0.175, 0.175],
      ],
      { kind: K.METAL },
    );
    disc(b, [0, 0.319, 0], 0.167, 0.006, '#354a4d', id, [0, 0, 0]);
    for (const [r, y] of [
      [0.149, 0.046],
      [0.171, 0.269],
      [0.174, 0.321],
    ])
      ring(b, [0, y, 0], r, 0.011, iron, id, [half, 0, 0]);
    rod(
      b,
      range(14, (t) => [0.181 * Math.cos(Math.PI * t), 0.274 + 0.211 * Math.sin(Math.PI * t), 0]),
      0.01,
      iron,
      id,
      K.METAL,
      15,
    );
    twig(b, [-0.063, 0.479, 0], [0.063, 0.479, 0], 0.02, 0.02, joist, { id });
  });
  moved(b, [1.984, 0.647, 2.593], [0, -0.103, 0], () => {
    const id = b.box(0.562, 0.221, 0.354, '#477368', { pos: [0, 0.112, 0], ...metal });
    b.box(0.589, 0.089, 0.379, red, { pos: [0, 0.248, 0], ...metal });
    for (const s of sides) {
      b.box(0.054, 0.103, 0.035, goldClip, { pos: [s * 0.179, 0.21, 0.189], id, ...metal });
      stud(b, [s * 0.179, 0.195, 0.21], 0.015, id, iron);
    }
    rod(
      b,
      [
        [-0.11, 0.271, 0],
        [-0.105, 0.363, 0],
        [0.105, 0.363, 0],
        [0.11, 0.271, 0],
      ],
      0.021,
      iron,
      id,
    );
  });
}
const goldClip = '#ffc65e';
// Carry one root transform through the boards, the gridded skiff and all
// the local pivots of its fittings.
export function landing(b, water, end) {
  moved(b, [0, water, end - head], [0, 0, 0], () => {
    wharf(b);
    skiff(b);
    mooring(b);
    fishing(b);
  });
}
