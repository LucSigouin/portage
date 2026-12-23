import {
  model,
  K,
  nextId,
  twig,
  moved,
  disc,
  ring,
  oval,
  tau,
  half,
  sides,
  sheet,
  shift,
  rod,
  loft,
  straw,
  pointBetween,
  red,
} from './drawing.js';
import { shale } from './finds.js';
import { grass, cedar, cream, tea, honey, iron, coil, flat, up, wood, tin } from './kit.js';
import { jar } from './cairn.js';

const lacquer = '#c42e1e',
  blood = '#7d2319',
  canvas = '#43777d',
  stripe = '#78a6a0';
const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));

// A 16-foot cedar canoe. The hole carries through the lining as well as
// the skin. The broken planks on its two edges still follow the hull.
export function redBoat(b) {
  const id = nextId();
  const w = (t) => 0.009 + 0.458 * Math.max(0, 1 - t * t) ** 0.647;
  const sheer = (t) => 0.434 + 0.297 * t ** 4;
  const point = (t, u, s, inset = 0) => {
    const a = half * u,
      y = 0.004 + 0.183 * t ** 6 + inset;
    return [s * (w(t) - inset * (1 - Math.abs(t) ** 9)) * Math.sin(a) ** 0.787, y + (sheer(t) - y) * (1 - Math.cos(a) ** 0.932), 2.45 * t];
  };
  const hole = (i, j) => i >= 4 && i <= 8 && j >= [6, 5, 4, 5, 6][i - 4] && j <= [7, 8, 8, 9, 7][i - 4];
  for (const s of sides) {
    for (const [inside, inset] of [0, 0.024].entries()) {
      const rows = steps(48, (f) => steps(12, (u) => point(f * 2 - 1, u, s, inset)));
      sheet(
        b,
        rows,
        (i, j) => {
          if (s > 0 && hole(i, j)) return null;
          if (inside) return ['#be7943', '#d19353', '#df9f60'][j % 3];
          if (j === 10) return '#ffd38c';
          return j < 3 ? blood : j < 7 ? '#ad2d1b' : lacquer;
        },
        id,
        inside ? K.WOOD : K.PAINT,
      );
    }
    for (let i = 2; i < 48; i += 3) {
      if (s > 0 && i >= 4 && i <= 9) continue;
      const t = i / 24 - 1;
      rod(
        b,
        steps(12, (u) => point(t, u, s, 0.036)),
        0.018,
        '#86452b',
        id,
        K.WOOD,
        13,
        5,
      );
    }
    rod(
      b,
      steps(30, (t) => point(2 * t - 1, 1, s)),
      0.037,
      tea,
      id,
      K.WOOD,
      39,
      7,
    );
    rod(
      b,
      steps(30, (t) => shift(point(2 * t - 1, 1, s), 0, 0.024)),
      0.018,
      honey,
      id,
      K.WOOD,
      39,
      5,
    );
    for (let i = 2; i < 48; i += 3) {
      const q = point(i / 24 - 1, 1, s);
      oval(b, '#e49939', shift(q, s * 0.032), [0.012, 0.014, 0.014], id);
    }
    // Cedar decks and a painter hole at each end.
    const deck = steps(6, (f) => [-1, 1].map((k) => shift(point(s * (0.829 + 0.171 * f), 1, k), 0, -0.019)));
    sheet(b, deck, cedar, id, K.WOOD);
    disc(b, [0, sheer(0.913) - 0.008, 2.237 * s], 0.039, 0.018, iron, id, [s * -0.328, 0, 0]);
    rod(
      b,
      steps(12, (u) => point(s, u, s)),
      0.039,
      blood,
      id,
      K.PAINT,
    );
  }
  for (let j = 4; j < 10; j++) {
    const q = j === 4 ? 6 : j === 5 ? 5 : j === 9 ? 7 : 4,
      end = j === 4 ? 7 : j === 5 ? 8 : j === 9 ? 8 : 9;
    for (const [i, k] of [
      [q, 1],
      [end, -1],
    ]) {
      const t = i / 24 - 1,
        p = point(t, (j + 0.5) / 12, 1);
      const tip = shift(p, 0.033 + 0.052 * Math.cos(j * 11), 0.024 * Math.sin(j * 3), k * (0.029 + 0.039 * (j % 3)));
      twig(b, p, tip, 0.022, 0.001, honey, { id, kind: K.WOOD }, 4);
    }
  }
  for (const z of [-1.053, 0, 1.148]) {
    const wide = w(z / 2.45),
      y = z ? 0.324 : 0.415;
    if (z) b.box(1.86 * wide, 0.024, 0.25, straw, { pos: [0, y, z], kind: K.CANE });
    for (const dz of z ? [-0.131, 0.131] : [0]) b.box(2 * wide, 0.046, 0.07, cedar, { pos: [0, y, z + dz], ...wood });
  }
  coil(b, 0.013, 0.051, 1.649, 0.123, 3, 0.017);
  rod(
    b,
    [
      [0, 0.625, 2.242],
      [0.123, 0.529, 2.224],
      [0.168, 0.256, 1.944],
      [0.049, 0.164, 1.71],
    ],
    0.017,
    straw,
    id,
    K.ROPE,
  );
  // Worn paint at the waterline. Each mark is a piece of exposed cedar.
  for (let i = 0; i < 23; i++) {
    const t = 0.594 * Math.sin(4.132 * i),
      u = 0.311 + 0.211 * Math.sin(2.3 * i);
    const s = i % 2 ? 1 : -1;
    twig(b, point(t - 0.026, u, s), point(t + 0.036, u + 0.018, s), 0.009, 0.002, '#de7f48', { id }, 4);
  }
}

function tarp(b) {
  const id = nextId();
  const span = 1.962;
  const peak = (t) => [0, 1.424 - 0.078 * Math.sin(Math.PI * t) + 0.033 * t, t * span];
  const guy = (p, q) => {
    const inStone = shift(q, 0, 0.085);
    rod(b, [p, shift(pointBetween(p, inStone, 0.48), 0, -0.049), inStone], 0.012, straw, id, K.ROPE);
    shale(b, q, [0.204, 0.176, 0.213], p[0] + 0.313, '#7c7d72');
  };
  // A paddle under the ridge at the open end and a second pole at the back.
  loft(
    b,
    honey,
    [
      [0, 0.053, 0.016],
      [0.052, 0.109, 0.024],
      [0.37, 0.119, 0.029],
      [0.609, 0.032, 0.025],
      [1.488, 0.027, 0.027],
    ],
    { id, kind: K.WOOD, sides: 12 },
  );
  oval(b, tea, [0, 1.486, 0], [0.073, 0.039, 0.029], id);
  twig(b, [0, 0, span], peak(1), 0.034, 0.027, cedar, { id, ...wood });
  rod(b, steps(12, peak), 0.023, tea, id, K.WOOD, 14);
  for (const s of sides) {
    const corner = (t, u) => {
      const wave = Math.sin(Math.PI * t),
        fold = 0.045 * Math.sin(14.723 * t + 0.918 * u) * Math.sin(Math.PI * u);
      return [
        s * (u * (1.035 + 0.106 * t) - 0.149 * Math.sin(Math.PI * u) + fold),
        peak(t)[1] * (1 - u) + (0.191 + 0.057 * wave) * u - 0.068 * Math.sin(u * Math.PI) + fold,
        t * span - 0.034 + u * 0.042,
      ];
    };
    const rows = [0, 0.036, 0.085, 0.139, 0.215, 0.398, 0.609, 0.766, 0.819, 0.86, 0.915, 0.964, 1].map((t) =>
      steps(12, (u) => corner(t, u)),
    );
    const cloth = nextId();
    sheet(b, rows, (i) => [tea, cream, stripe, canvas, '#3f7077', canvas, canvas, stripe, cream, canvas, canvas, tea][i], cloth);
    for (const j of [0, 6, 12])
      for (let i = 1; i < rows.length; i++) {
        const edge = (row) => shift(row[j], s * 0.008, 0.007);
        twig(b, edge(rows[i - 1]), edge(rows[i]), 0.012, 0.012, j === 0 ? cream : '#28565e', { id: cloth }, 5);
      }
    for (const t of [0, 1]) {
      const p = corner(t, 1);
      ring(b, p, 0.039, 0.01, tea, cloth);
      guy(p, shift(p, 0.185 * s, -0.169, t ? 0.094 : -0.083));
    }
  }
  guy(peak(0), [0, 0.019, -1.032]);
  guy(peak(1), [0, 0.021, 2.606]);
  // Blanket and roll in the lee of the paddle.
  b.box(0.772, 0.093, 1.604, '#8a542e', { pos: [0.036, 0.083, 1.062], kind: K.CLOTH });
  disc(b, [0.042, 0.242, 1.591], 0.157, 0.839, cream, id, [0, 0, half], K.CLOTH);
  for (const s of sides) disc(b, [0.041 + s * 0.321, 0.243, 1.591], 0.159, 0.045, red, id, [0, 0, half], K.CLOTH);
  moved(b, [0.253, 0.033, 0.36], [0, 0.348, -0.091], () => {
    const bag = loft(
      b,
      '#d9a137',
      [
        [0, 0.164, 0.139],
        [0.108, 0.206, 0.153],
        [0.403, 0.197, 0.143],
        [0.499, 0.157, 0.116],
      ],
      { kind: K.CLOTH, sides: 10 },
    );
    for (const s of sides) b.box(0.039, 0.472, 0.284, tea, { pos: [s * 0.11, 0.239, 0], id: bag, kind: K.CLOTH });
    disc(b, [0, 0.493, 0], 0.093, 0.461, '#72844b', bag, [0, 0, half], K.CLOTH);
  });
}

function ashes(b) {
  const id = disc(b, [0, 0.02, 0], 0.344, 0.037, '#696459', nextId(), flat, K.SOIL);
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9;
    shale(b, [0.347 * Math.cos(a), 0.046, 0.344 * Math.sin(a)], [0.12, 0.08, 0.13], a, '#928772');
    if (i % 2) twig(b, [0.264 * Math.sin(a), 0.033, 0.296 * Math.cos(a)], [0, 0.12, 0], 0.036, 0.021, '#382e2e', { id });
  }
  disc(b, [0.306, 0.128, -0.423], 0.148, 0.249, iron, id, flat, K.METAL);
  ring(b, [0.306, 0.25, -0.423], 0.15, 0.016, cream, id, up);
  disc(b, [0.306, 0.253, -0.423], 0.116, 0.01, '#252835', id, flat);
  rod(
    b,
    [
      [0.145, 0.207, -0.423],
      [0.204, 0.392, -0.424],
      [0.426, 0.395, -0.421],
      [0.462, 0.201, -0.423],
    ],
    0.013,
    iron,
    id,
    K.METAL,
  );
  b.box(0.11, 0.031, 0.119, '#7a6753', { pos: [0.584, 0.019, -0.263], ...tin });
}

export function whistle() {
  return model(622, (b) => {
    moved(b, [0, 0, 0], [0, 0.25, 0], () => redBoat(b));
    moved(b, [-1.76, 0, -0.768], [0, -0.188, 0], () => tarp(b));
    moved(b, [-1.327, 0, -1.715], [0, 0.135, 0], () => ashes(b));
    for (let i = 0; i < 3; i++) jar(b, [0.806 + 0.283 * i, 0, 1.264 - 0.028 * i], 2.191 + 0.278 * Math.cos(i * 3));
    for (const [j, [x, z]] of [
      [0.513, 0.976],
      [0.578, 1.12],
      [1.424, 1.432],
      [-0.919, -0.593],
      [-0.809, -0.713],
      [-2.927, -0.931],
    ].entries()) {
      grass(b, [x, 0, z], 0.21 + 0.08 * (j % 3), j);
      shale(b, [x + 0.039, 0.019, z - 0.036], [0.128, 0.098, 0.156], z, j % 2 ? '#807c70' : '#a39076');
    }
  });
}
