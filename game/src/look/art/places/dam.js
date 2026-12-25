import { TROUT_POND } from '../../../sim/marsh.ts';
import { T, K, model, nextId, tau, sides, twig, sheet, shift, pointBetween, loft, leaf, oval } from '../drawing.js';
import { siteOf } from '../../world/kit.ts';
import { nearGroundAt } from '../../ground.ts';
import { THIN } from '../../b2/geo.js';
import { shale } from '../finds.js';
import { wildClump, pick, heart, pitch, cedar } from './woodland.js';

const pale = '#f1cb7e',
  mud = '#654433',
  willow = '#9e6332',
  foam = '#e4f5d9';
const pool = '#509a99';
const polar = (a, y, r) => [Math.cos(a) * r, y, Math.sin(a) * r];
const arc = (x) => 3.45 - 2.6 * Math.cos((Math.min(9, Math.abs(x)) * Math.PI) / 18);
const crest = (x) => 1.274 - 0.057 * Math.abs(x) + 0.117 * Math.sin(x * 2.145) - 0.613 * Math.exp(-(((x - 6.22) / 0.944) ** 2));

// Leave the angled pale facets where the bark has been stripped away.
function pole(b, a, c, r, fork = false, peeled = false) {
  const tone = peeled ? heart : pick(b, [pitch, cedar, '#6a452e', willow, '#634134', '#935534']);
  const id = nextId(),
    cut = pointBetween(a, c, 0.897);
  const bend = shift(pointBetween(a, c, 0.482), 0.084, b.rand() * 0.121 - 0.045, -0.067);
  twig(b, a, bend, r * 1.128, r, tone, { id, kind: K.BARK }, 6);
  twig(b, bend, cut, r * 1.039, r * 0.858, tone, { id, kind: K.BARK }, 6);
  twig(b, cut, c, r * 0.881, r * 0.234, peeled || fork ? pale : heart, { id, kind: K.WOOD }, 6);
  if (fork) {
    const tip = shift(pointBetween(bend, c, 0.649), -0.137, 0.343, 0.319);
    twig(b, bend, tip, r * 0.61, r * 0.273, tone, { id, kind: K.BARK }, 5);
    twig(b, tip, shift(tip, 0.005, 0.074, 0.047), r * 0.281, 0.01, pale, { id }, 5);
  }
}

function damWall(b) {
  const id = nextId();
  const bank = [];
  for (let j = 0; j <= 54; j++) {
    const x = (j - 27) * 0.36;
    const z = arc(x) + b.rand() * 0.144;
    const h = crest(x),
      d = Math.min(1.18, 0.53 + 9.72 - Math.abs(x));
    bank.push(
      [
        [-1.39, -0.47],
        [-1.133, 0.198],
        [-0.592, 0.776],
        [-0.178, 0.987],
        [0.237, 1],
        [0.853, 0.658],
        [1.285, 0.26],
        [1.497, -0.39],
      ].map(([dz, f]) => [x, h * f, z + dz * d]),
    );
  }
  sheet(b, bank, (_, j) => [mud, '#795036', '#625230', '#7a5c35', '#664733', '#754936', mud][Math.min(6, j)], id, K.SOIL);
  for (const x of [-9.45, 9.45]) {
    b.sphere(1, mud, { id, pos: [x, -0.107, arc(x)], scale: [0.733, 0.826, 0.898], kind: K.SOIL }, 8);
  }
  // A few long sticks laid lengthwise bind shorter crosswise stakes into
  // the bank. Keep the notch over the spill clear of the woven courses.
  for (let j = 0; j < 35; j++) {
    const x = -9.295 + j * 0.544 + 0.51 * (b.rand() - 0.5),
      z = arc(x);
    if (Math.abs(x - 6.22) < 0.76) continue;
    for (const s of sides) {
      const start = shift([x, 0, z], b.rand() * 0.368 - 0.187, -0.069, s * (1.336 + b.rand() * 0.547));
      const t = x + b.rand() * 2.11 - 1.033;
      pole(b, start, [t, crest(t) + 0.113 + b.rand() * 0.513, arc(t) + s * 0.15], 0.095 + b.rand() * 0.079, j % 5 === 0, j % 9 === 0);
      const u = x + 0.74 * s,
        v = x - 1.226 * s;
      if (Math.abs(x - 6.22) > 1.471)
        pole(
          b,
          [u, crest(u) * 0.317, arc(u) + s * 1.299],
          [v, crest(v) * 0.674, arc(v) + s * 0.966],
          0.102 + b.rand() * 0.052,
          j % 8 === 1,
        );
    }
    if (Math.abs(x - 6.22) > 1.77 && j % 2) {
      const a = x - 1.283,
        bow = x + 1.569;
      pole(b, [a, crest(a) * 0.273, arc(a) + 1.396], [bow, crest(bow) + 0.199, arc(bow) + 0.922], 0.121, true, j % 7 === 1);
      pole(b, [a, crest(a) * 0.754, arc(a) + 0.711], [x + 0.594, 0.07, z + 1.587], 0.082, j % 5 === 1);
    }
    if (Math.abs(x - 6.22) > 1.438) {
      const t = Math.min(9.913, x + b.rand() * 0.963 + 1.381);
      pole(
        b,
        [x - 0.784, crest(x - 0.784) - 0.11, arc(x - 0.784) - 0.339],
        [t, crest(t) + 0.19, arc(t) + 0.336],
        0.133,
        j % 3 === 0,
        j % 7 === 3,
      );
    }
  }
}
function spill(b) {
  const id = nextId();
  const row = (x, y, z, w) =>
    [-1, -0.732, -0.543, -0.164, 0.33, 0.557, 0.713, 1].map((t) => [x + w * t, y + 0.057 * Math.sin(7.62 * t + z), z + 0.157 * t]);
  sheet(
    b,
    [
      row(6.274, 0.105, 0.681, 0.508),
      row(6.295, 0.526, 1.55, 0.583),
      row(6.349, 0.597, 2.364, 0.628),
      row(6.248, 0.442, 3.2, 0.736),
      row(6.104, 0.116, 4.014, 0.899),
      row(6.024, 0.044, 4.713, 0.996),
    ],
    (i, j) => (i === 4 ? pool : [foam, pool, '#91c6bb', '#559fa7', foam, pool, '#86c2bc'][j]),
    id,
    K.POND,
  );
  for (const [x, z, w] of [
    [5.717, 4.387, 0.977],
    [6.481, 4.494, 0.732],
    [6.326, 4.8, 0.912],
    [5.574, 4.957, 0.588],
  ]) {
    oval(b, pool, [x, 0.034, z], [w, 0.049, 0.319], THIN, [0, 0.13, 0], 9);
    oval(b, '#abdfd0', [x - 0.184, 0.087, z + 0.106], [w * 0.554, 0.014, 0.064], THIN, [0, 0.13, 0], 7);
  }
  for (let j = 0; j < 19; j++) {
    const x = 5.167 + b.rand() * 1.791,
      z = 3.747 + b.rand() * 0.662;
    oval(b, j % 3 ? foam : '#8cc3b9', [x, 0.083 + b.rand() * 0.113, z], [0.235, 0.117, 0.176], id, undefined, 6);
  }
  for (let j = 0; j < 6; j++) ripple(b, 4.82 + j * 0.43, 4.598 + b.rand() * 0.988, 0.435 + b.rand() * 0.673);
}
function ripple(b, x, z, r) {
  for (const s of sides) {
    const p = [x, 0.083, z + s * r * 0.307];
    sheet(
      b,
      [
        [shift(p, -r, 0, 0), shift(p, 0, 0, r * 0.146 * s), shift(p, r, 0, -s * 0.079)],
        [shift(p, -r, 0.003, 0), shift(p, 0, 0.008, s * r * 0.269), shift(p, r, 0.003, -s * 0.079)],
      ],
      s > 0 ? '#75acae' : '#b6dfce',
      THIN,
      K.PLAIN,
    );
  }
}
export function lodge(b) {
  const id = nextId();
  loft(
    b,
    mud,
    [
      [-0.41, 2.831, 2.501],
      [0.189, 2.714, 2.341],
      [0.947, 2.142, 1.834, 0.051, 0.102],
      [1.531, 1.556, 1.263, -0.042, 0.193],
      [1.841, 0.793, 0.733, 0.052, 0.247],
      [1.886, 0.39, 0.39, 0.071, 0.128],
    ],
    { id, kind: K.SOIL, sides: 16 },
  );
  for (let j = 0; j < 39; j++) {
    const a = (tau * j) / 39;
    const end = shift(polar(a + 0.139, 1.479 + 0.663 * b.rand(), 0.873), 0.071, 0, 0);
    pole(b, polar(a + 0.362 * b.rand(), 0.024, 2.433 + b.rand() * 0.793), end, 0.094 + 0.073 * b.rand(), j % 4 === 0, j % 11 === 0);
    pole(b, polar(a - 0.517, 0.434, 2.457), polar(a + 0.369, 1.254 + b.rand() * 0.328, 2.042), 0.089 + b.rand() * 0.036, j % 6 === 1);
    if (j % 2) pole(b, polar(a, 0.976, 2.13), polar(a + 1.281, 1.914 + b.rand() * 0.295, 0.986), 0.139, j % 5 === 1);
  }
  const rock = new T.DodecahedronGeometry(1);
  for (let j = 0; j < 17; j++) {
    const t = j * 0.623;
    pole(b, polar(t, 0.298, 2.358), polar(t + 1.1, 1.749 + b.rand() * 0.765, 1.662), 0.113, j % 3 === 1);
  }
  for (let j = 0; j < 9; j++) {
    const p = polar(j * 0.724, 1.859, 0.456);
    b.add(rock, j % 2 ? '#694a35' : '#7c6a34', { id, pos: p, scale: [0.683, 0.166, 0.581], kind: K.SOIL });
  }
  for (const s of sides) pole(b, [s * 0.518, 1.364, 0.263], [s * 1.578, 2.612, -0.667], 0.124, true, true);
  // Winter browse. Only the leafy ends rise clear of the pond.
  for (let j = 0; j < 9; j++) {
    const base = [j * 0.388 - 1.604, -0.075, -2.4 - b.rand() * 0.769];
    const tip = shift(base, b.rand() - 0.593, 0.392 + 0.44 * b.rand(), -0.649);
    twig(b, base, tip, 0.053, 0.014, willow, { id }, 5);
    for (let n = 0; n < 7; n++) {
      const p = pointBetween(base, tip, 0.433 + n * 0.091),
        q = polar(n * 2.513, 0.263, 0.372);
      leaf(b, p, shift(p, ...q), 0.113, pick(b, ['#9dad48', '#5e8039', '#bbc257', '#728d39']), id);
    }
  }
  ripple(b, -0.437, -3.973, 1.29);
  ripple(b, 1.442, 2.491, 1.172);
}
// Small split lily pads. A dark lower rim and a warm vein leave a little
// space for the blue wash between the leaves.
export function lily(b, x, z, r, angle, flower) {
  const p = [x, .091, z];
  const rays = Array.from({ length: 10 }, (_, i) => {
    const a = angle + i * .625;
    const d = r * (1 - .08 * Math.sin(i * 2.3));
    return [shift(p, .057 * d * Math.cos(a), .006, .057 * d * Math.sin(a)),
      shift(p, .89 * d * Math.cos(a), .01, .89 * d * Math.sin(a)),
      shift(p, d * Math.cos(a), -.012, d * Math.sin(a))];
  });
  const colour = pick(b, ['#779c44', '#4a8656', '#98ab4c', '#619354']);
  sheet(b, rays, (i, j) => j ? '#39664c' : i === 3 ? '#a8b964' : colour, THIN, K.PLAIN);
  if (!flower) return;
  for (let j = 0; j < 6; j++) {
    const a = j * tau / 6 + angle;
    const tip = shift(p, .137 * Math.cos(a), .087 + b.rand() * .047, .137 * Math.sin(a));
    leaf(b, p, tip, .074, '#fff0c6', THIN);
  }
  oval(b, '#e69e2d', shift(p, 0, .097), [.064, .059, .064], THIN, undefined, 6);
}

// One continuous run through the narrow neck down to the lodge. Its
// scalloped high-water line follows the same banks as boots and camp sites.
function pond(b) {
  const rows = TROUT_POND.map(({ x, back, front }, i) => {
    const edge = .37 + .18 * Math.sin(x * 2.5) + .09 * Math.cos(i * 1.3);
    const pt = (z, h) => [x, h, z + 3.45];
    const span = front - back;
    const water = [0, .045, .107, .22, .34, .5, .62, .78, .91, .96, 1]
      .map(t => pt(front - t * span, .061));
    return [pt(front + edge + .24, -.045), pt(front + edge, .025), pt(front + .09, .049),
      ...water, pt(back - .11, .049), pt(back - edge, .025), pt(back - edge - .22, -.045)];
  });
  const colours = ['#869550', '#7f693b', '#bbb16c', '#66a292', '#488f8d', '#36848a',
    '#317886', '#2e7080', '#377d87', '#42868a', '#4a9695', '#539786', '#70a68e',
    '#b8b571', '#826e44', '#8f9851'];
  sheet(b, rows, (_, j) => colours[j], THIN, K.POND);
  for (const [at, bank, count] of [[6, 1, 4], [14, 0, 2], [19, 1, 3], [38, 1, 3],
    [44, 0, 4], [51, 1, 2], [58, 0, 2], [62, 1, 6], [66, 0, 3]]) {
    for (let k = 0; k < count; k++) {
      const { x, back, front } = TROUT_POND[at + k];
      const z = (bank ? front : back) + 3.45;
      const h = .4 + b.rand() * (k === 0 ? .921 : .55);
      wildClump(b, [x, .043, z + (b.rand() - .5) * .56], h, k % 3 === 0);
      if (k % 2) shale(b, [x - .316, .058, z], [.36, .18, .28], at, '#807b65');
    }
  }
  for (const [at, side, n] of [[5, 1, 4], [13, -1, 3], [17, 1, 3], [40, 1, 6],
    [48, -1, 6], [54, 1, 4], [58, -1, 4], [63, 1, 5]]) {
    for (let i = 0; i < n; i++) {
      const { x, back, front } = TROUT_POND[at + i];
      const z = (side < 0 ? back : front) + 3.45 - side * (.57 + .96 * b.rand());
      lily(b, x, z, .16 + .156 * b.rand(), x * 5.9, i === 1 && (at + n) % 2 === 0);
    }
  }
}

// Match the outer fringes to the drawn ground at the edge of the terrace.
function onBank(mesh, kind, offset = 0) {
  const site = siteOf(kind);
  const g = mesh.geometry.translate(0, 0, offset);
  const grid = new Map();
  const h = (x, z) => {
    const key = x * 64 + z;
    if (!grid.has(key)) grid.set(key, site.ground(x, z, nearGroundAt));
    return grid.get(key);
  };
  const mix = (a, c, t) => a + (c - a) * t;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      u = Math.floor(x),
      v = Math.floor(z);
    const floor = mix(mix(h(u, v), h(u + 1, v), x - u), mix(h(u, v + 1), h(u + 1, v + 1), x - u), z - v);
    p.setY(i, p.getY(i) + floor);
  }
  return mesh;
}

export function dam() {
  return onBank(
    model(815, (b) => {
      damWall(b);
      spill(b);
      for (const [x, z, h] of [
        [-3.765, 2.298, 0.618],
        [-1.938, 0.652, 0.68],
        [4.53, 2.715, 0.536],
        [-8.199, 3.792, 0.473],
      ]) {
        wildClump(b, [x, 0.046, z], h);
        for (let i = 0; i < 5; i++) {
          const p = [x + b.rand() - 0.413, 0.181 + b.rand() * 0.214, z - 0.152 + b.rand() * 0.298];
          b.sphere(0.357, pick(b, ['#7f8438', '#64672e', '#99913e']), { pos: p, scale: [1, 0.614, 0.93], kind: K.SOIL }, 6);
        }
      }
      for (const [x, z, h] of [
        [-9.089, 2.037, 1.45],
        [-9.36, 4.449, 1.076],
        [-7.043, 4.154, 0.875],
        [-5.927, -3.508, 1.014],
        [-0.917, -5.457, 1.183],
        [0.274, 2.54, 0.716],
        [8.907, 1.676, 1.376],
        [9.578, 4.115, 0.867],
      ]) {
        wildClump(b, [x, 0, z], h, true);
        ripple(b, x, z, 0.944);
        for (let n = 0; n < 3; n++) shale(b, [x + b.rand() - 0.51, 0.046, z + b.rand() * 0.382], [0.307, 0.257, 0.43], z + n, '#75725b');
      }
      for (const [x, z, r] of [
        [-4.75, 3.981, 1.465],
        [3.917, -0.671, 1.69],
        [-8.634, 5.346, 0.797],
        [8.507, 4.732, 0.937],
        [-0.409, -3.59, 0.857],
      ])
        ripple(b, x, z, r);
      // Freshly felled poplar on the shoulder next to the spill.
      const stump = nextId();
      twig(b, [8.17, -0.152, 4.303], [8.134, 0.837, 4.326], 0.459, 0.349, pitch, { id: stump, kind: K.BARK });
      twig(b, [8.134, 0.811, 4.326], [8.16, 1.273, 4.366], 0.351, 0.098, pale, { id: stump, kind: K.WOOD }, 7);
      for (let j = 0; j < 11; j++)
        b.box(0.234, 0.052, 0.121, heart, {
          id: stump,
          pos: [7.511 + 1.527 * b.rand(), 0.036, 4.488 + b.rand() * 0.678],
          rot: [0.048, j * 4, 0.061],
          kind: K.WOOD,
        });
      pond(b);
    }),
    'beaver_dam',
    -3.45,
  );
}

export const beaverHouse = () => onBank(model(816, lodge), 'beaver_lodge');
