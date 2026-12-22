import {
  K,
  nextId,
  rod,
  moved,
  twig,
  oval,
  shift,
  pointBetween,
  tau,
  sides,
  disc,
  ring,
  sheet,
  loft,
  gold,
  red,
  plain,
  straw,
} from './drawing.js';
import { shale } from './finds.js';
import { cream, tea, honey, log, flat, up, grass } from './kit.js';
import { curl } from './harvest.js';

export function jar(b, p, a) {
  // Red seal, gathered paper, a folded letter and the green lip of the glass.
  moved(b, p, [0, a, 0], () => {
    const id = loft(
      b,
      '#5b9a8e',
      [
        [0, 0.092, 0.092],
        [0.018, 0.111, 0.111],
        [0.204, 0.111, 0.111],
        [0.231, 0.093, 0.093],
        [0.259, 0.088, 0.088],
      ],
      { kind: K.PLAIN, sides: 13 },
    );
    const row = (y) => Array.from({ length: 11 }, (_, i) => [0.113 * Math.sin(i * 0.208 - 1.04), y, 0.113 * Math.cos(i * 0.208 - 1.04)]);
    sheet(b, [row(0.041), row(0.19)], cream, id);
    for (const y of [0.086, 0.103, 0.149, 0.166]) rod(b, row(y).slice(2, 9), 0.004, tea, id);
    ring(b, [0, 0.127, 0], 0.115, 0.006, red, id, up);
    twig(b, [-0.081, 0.061, 0.081], [-0.081, 0.201, 0.081], 0.006, 0.008, '#d9eed0', { id });
    disc(b, [0, 0.223, 0], 0.113, 0.036, gold, id, flat);
    disc(b, [0, 0.266, 0], 0.105, 0.048, '#c73822', id, flat, K.PAINT, 16);
    ring(b, [0, 0.271, 0], 0.106, 0.005, '#f47934', id, up);
    disc(b, [0, 0.292, 0], 0.061, 0.005, cream, id, flat);
  });
}

const granite = ['#a49786', '#928982', '#817b72', '#b69885', '#a6a89f', '#848585', '#897971', '#a99c85', '#968f90'];

// Six close courses of broad, water-worn stones. A broken bevel around
// each flat face carries its flecks of quartz and shelves of yellow lichen.
function graniteBlock(b, p, angle, w, h, d, col, old, vein) {
  moved(b, p, [0, angle, 0], () => {
    const id = nextId(),
      r = b.rand;
    const loop = [
      [-0.95, 0.41],
      [-0.616, 0.857],
      [0.261, 0.991],
      [0.818, 0.78],
      [1, 0.106],
      [0.822, -0.64],
      [0.362, -0.96],
      [-0.357, -1],
      [-0.921, -0.681],
    ];
    const xLean = (r() - 0.5) * 0.136,
      zLean = (r() - 0.5) * 0.18;
    const rows = [
      [-0.07, 0.633],
      [0.183, 0.944],
      [0.546, 1],
      [0.842, 0.846],
      [1, 0.607],
    ].map(([y, radius], i) => {
      const pts = loop.map(([u, v]) => {
        const x = u * w * radius * (0.94 + r() * 0.096),
          z = v * d * radius * (0.936 + r() * 0.129);
        return [x, h * y + x * xLean + z * zLean + (i > 0 && i < 4 ? 0.091 * h * (r() - 0.533) : 0), z];
      });
      return [...pts, pts[0]];
    });
    sheet(b, rows, col, id, K.STONE);
    for (const k of [0, 4]) {
      const row = rows[k];
      const ctr = [0, k === 0 ? -0.091 * h : 1.037 * h, 0];
      for (let j = 0; j < 9; j++) {
        const p = row[j],
          q = row[j + 1],
          m = pointBetween(p, q, 0.5);
        sheet(
          b,
          [
            [p, m],
            [ctr, q],
          ],
          col,
          id,
          K.STONE,
        );
      }
    }
    if (vein) {
      const pts = rows.map((row, i) => pointBetween(row[1], row[2], 0.221 + 0.081 * i));
      for (let i = 1; i < pts.length; i++) twig(b, pts[i - 1], pts[i], 0.016, 0.009, '#eedabb', { id }, 5);
    }
    for (let i = 0; i < 7; i++) {
      const j = i % 4,
        t = r(),
        a = pointBetween(rows[2][j], rows[2][j + 1], t);
      const q = pointBetween(rows[3][j], rows[3][j + 1], t);
      const c = pointBetween(a, q, r());
      const size = 0.013 + r() * 0.016;
      oval(b, i % 2 ? '#595653' : '#e9d3ae', c, [size, 0.317 * size, size * 0.327], id, [0.036, 0.596 * j - 0.789, 0.114], 5);
    }
    if (old)
      for (let i = 0; i < 6; i++) {
        const a = pointBetween(rows[3][1], rows[3][2], 0.083 + 0.138 * i);
        a[1] += 0.032 * Math.sin(i * 2.21 + h * 10);
        a[2] -= 0.027 * Math.sin(i * 1.816);
        oval(b, i % 2 ? '#89904c' : '#b6ad54', a, [0.024 + 0.055 * r(), 0.016 + r() * 0.025, 0.077], id, undefined, 6);
      }
  });
}

export function cairn(b) {
  const rand = b.rand;
  let y = 0.001;
  // One stone a summer, thirty in all, before the pale cap.
  for (const [k, [n, reach, w, d, h]] of [
    [8, 0.645, 0.326, 0.369, 0.347],
    [7, 0.543, 0.331, 0.374, 0.349],
    [6, 0.463, 0.307, 0.331, 0.314],
    [4, 0.32, 0.33, 0.319, 0.312],
    [3, 0.211, 0.3, 0.318, 0.274],
    [2, 0.144, 0.293, 0.216, 0.224],
  ].entries()) {
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n + k * 1.194 + 0.054 * rand(),
        q = reach * (0.932 + 0.083 * rand());
      const p = [Math.sin(a) * q + 0.034 * Math.cos(k), y, Math.cos(a) * q];
      graniteBlock(
        b,
        p,
        a + rand() * 0.143,
        w * (0.946 + 0.132 * rand()),
        h * (1.025 + rand() * 0.078),
        d,
        granite[(k * 3 + j * 5) % granite.length],
        k < 3 && (k + j) % 2 === 0,
        (k + j) % 3 === 0,
      );
    }
    y += h;
  }
  graniteBlock(b, [0.012, y, 0.014], -0.363, 0.328, 0.244, 0.23, '#eee3cc', false, true);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const x = 1.091 * Math.sin(a),
      z = 1.02 * Math.cos(a);
    const r = 0.114 + 0.109 * rand();
    shale(b, [x, 0.032, z], [r * 1.166, 0.68 * r, r], a, granite[i % 7]);
    if (i % 3 === 1) grass(b, [x, 0.069, z], 0.285, i);
  }
  graniteBlock(b, [0.442, 0.011, 1.041], -0.156, 0.472, 0.158, 0.347, '#777578', false, true);
  jar(b, [0.423, 0.166, 1.047], 0.11);
  jar(b, [0.686, 0.169, 1.147], -0.62);
}

function firTip(b, a, q, w, col, id) {
  const d = q.map((v, i) => v - a[i]),
    length = Math.hypot(d[0], d[2]);
  const edge = (s, t, k) => {
    const p = pointBetween(a, q, t);
    return shift(p, (s * k * w * d[2]) / length, -k * 0.087, (-s * k * w * d[0]) / length);
  };
  twig(b, a, q, 0.018, 0.005, tea, { id }, 5);
  for (const s of sides) {
    const row = [
      [0, 0.23],
      [0.21, 0.84],
      [0.172, 0.423],
      [0.423, 1],
      [0.384, 0.508],
      [0.616, 0.861],
      [0.553, 0.404],
      [0.816, 0.68],
      [0.781, 0.273],
      [1, 0.018],
    ];
    sheet(
      b,
      row.map(([t, k]) => [edge(s, t * 0.94, 0.01), edge(s, t, k)]),
      col,
      id,
      K.NEEDLE,
    );
  }
}

export function signal(b, spent) {
  const char = '#352c2b',
    r = b.rand;
  for (let i = 0; i < 14; i++) {
    const a = (tau * i) / 14,
      radius = 0.94 + 0.068 * r();
    graniteBlock(
      b,
      [Math.sin(a) * radius, -0.016, Math.cos(a) * radius],
      a,
      0.164 + 0.093 * r(),
      0.141 + 0.131 * r(),
      0.183,
      granite[i % 9],
      false,
      false,
    );
  }
  const id = nextId();
  disc(b, [0, 0.014, 0], 0.851, 0.027, spent ? '#86766a' : '#6b4c38', id, flat, K.SOIL, 17);
  for (let i = 0; i < 4; i++) {
    const y = 0.107 + i * 0.143;
    for (const s of sides) {
      const v = (0.439 - i * 0.032) * s;
      const p = i % 2 ? [v, y, -0.546] : [-0.567, y, v],
        q = i % 2 ? [v, y, 0.587] : [0.567, y, v];
      if (spent) {
        twig(b, p, q, 0.079, 0.069, i % 2 ? char : '#524340', { id, kind: K.BARK });
        for (let j = 0; j < 4; j++) {
          const a = pointBetween(p, q, 0.12 + j * 0.23);
          oval(b, '#e84f1d', shift(a, 0, -0.038), [0.061, 0.036, 0.061], id);
        }
      } else log(b, p, q, 0.084, i % 2 ? '#926338' : '#794226', honey);
    }
  }
  if (spent) {
    for (let j = 0; j < 48; j++) {
      const a = j * 2.4,
        d = r() * 0.745;
      b.sphere(
        0.057 + r() * 0.042,
        ['#d7401f', '#ff851e', char, '#6d3529'][j % 4],
        {
          pos: [d * Math.sin(a), 0.07 + r() * 0.066, d * Math.cos(a)],
          scale: [1, 0.7, 1],
          id,
          ...plain,
          glow: 0.24,
        },
        6,
      );
    }
    for (let k = 0; k < 7; k++) {
      const a = k * 2.44,
        x = Math.sin(a) * 0.141,
        z = Math.cos(a) * 0.123;
      const h = 0.39 + 0.337 * r();
      for (const s of [1, 0.52]) {
        const w = 0.118 * s;
        loft(
          b,
          s === 1 ? '#ef5621' : '#ffb92f',
          [
            [0.124, w, w, z, x],
            [0.344, w * 0.817, w * 0.98, z * s, x],
            [0.389 + (h - 0.38) * s, 0.008, 0.007, z + 0.033, x + 0.081],
          ],
          { id, kind: K.PLAIN, sides: 7 },
        );
      }
    }
    return;
  }
  for (let k = 0; k < 11; k++) {
    const a = (tau * (k + 0.49)) / 11;
    const p = [0.703 * Math.sin(a), 0.027, 0.703 * Math.cos(a)];
    const q = [-0.067 * Math.sin(a), 1.791 + r() * 0.191, -0.067 * Math.cos(a)];
    log(b, p, q, 0.041, k % 2 ? '#ae7846' : '#936438');
    if (k % 3 === 1) twig(b, pointBetween(p, q, 0.38), shift(pointBetween(p, q, 0.418), 0.101, 0.022), 0.023, 0.012, honey);
  }
  for (let i = 0; i < 4; i++) ring(b, [0, 1.517 + 0.037 * i, 0], 0.128 - 0.013 * i, 0.021, straw, id, up, undefined, K.ROPE);
  for (let j = 0; j < 8; j++) {
    const x = 0.321 * Math.cos(j * 1.184);
    twig(b, [x, 0.056, 0.832 - 0.123 * r()], [x - 0.135 * r(), 0.337, 0.417], 0.021, 0.012, honey, { id, kind: K.WOOD }, 5);
  }
  for (let j = 0; j < 3; j++) curl(b, [-0.262 + j * 0.25, 0.296, 0.581], 0.409 - j * 0.331, 0.25);
  for (let i = 0; i < 14; i++) {
    const a = (tau * i) / 14,
      dir = [Math.sin(a), 0, Math.cos(a)];
    const y = 1.083 + 0.136 * (i % 3);
    const p = [dir[0] * 0.14, y - 0.169, dir[2] * 0.14],
      q = [dir[0] * 0.679, y + 0.259 + r() * 0.153, dir[2] * 0.679];
    const group = nextId();
    firTip(b, p, q, 0.221, i % 2 ? '#557543' : '#355840', group);
    for (const s of sides) {
      const tip = shift(pointBetween(p, q, 0.73), s * 0.209 * dir[2], -0.043, -s * 0.209 * dir[0]);
      firTip(b, pointBetween(p, q, 0.312), tip, 0.117, i % 3 ? '#41664a' : '#709047', group);
    }
  }
  for (const s of sides) ring(b, [0.021 * s, 1.502, 0.148], 0.055, 0.015, straw, id, [0, 0, s * 0.132]);
}
