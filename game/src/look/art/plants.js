import {
  K,
  model,
  nextId,
  rng,
  sides,
  tau,
  half,
  straw,
  linen,
  red,
  apple,
  ring,
  shift,
  twig,
  disc,
  oval,
  loft,
  moved,
  pointBetween,
  sheet,
} from './drawing.js';
import { crown } from './nature.js';

const bark = '#61432f',
  moss = '#798740',
  rush = '#91a153',
  reed = '#718943',
  flax = '#b9b957';

// One folded leaf catches a light edge. Use large readable strokes only at the perimeter.
export function blade(b, id, p, tip, w, col, lean = 0.08) {
  const [x, , z] = tip.map((v, i) => v - p[i]);
  const r = Math.hypot(x, z) || 1;
  const row = (u, h) => {
    const c = pointBetween(p, tip, u);
    const q = shift(c, 0, lean * (1 - Math.abs(0.5 - u) * 2));
    return [
      shift(q, (w * h * z) / r, 0, (-w * h * x) / r),
      shift(q, 0, h * w * 0.39, 0.013 * h),
      shift(q, (-w * h * z) / r, 0, (w * h * x) / r),
    ];
  };
  sheet(b, [row(0, 0.053), row(0.47, 1), row(0.78, 0.706), row(1, 0.002)], col, id, K.LEAF);
}
function blueberry(b, p, r, turn) {
  moved(b, p, turn, () => {
    const id = oval(b, r > 0.074 ? '#424988' : '#535c98', [0, 0, 0], [r, 0.96 * r, r], undefined, undefined, 9);
    disc(b, [0, 0.018, r * 0.944], 0.35 * r, r * 0.043, '#2b3154', id, undefined, K.PLAIN, 6);
    oval(b, '#a1acda', [-0.414 * r, 0.456 * r, 0.784 * r], [0.24 * r, 0.12 * r, 0.079 * r], id, [-0.36, -0.51, -0.474], 6);
  });
}
function berries(picked) {
  return model(94, (b) => {
    const wood = nextId(),
      random = rng(457);
    const colors = ['#628053', '#7e9345', '#9da64e', '#587540', '#809944'];
    // Branching scrub, with ripe berries concentrated on the ends facing the light.
    const heads = [
      [-0.573, 0.306, -0.194, 0.34],
      [0.244, 0.391, -0.344, 0.384],
      [-0.239, 0.589, 0.003, 0.391],
      [0.544, 0.31, 0.127, 0.286],
      [-0.598, 0.246, 0.324, 0.212],
      [0.009, 0.327, 0.334, 0.309],
    ];
    for (const [i, [x, y, z, r]] of heads.entries()) {
      const p = [x, y, z],
        base = [x * 0.63, 0.119, z * 0.67],
        id = nextId();
      twig(b, [x * 0.41, -0.02, z * 0.63], base, 0.054, 0.042, bark, { id: wood, kind: K.BARK });
      twig(b, base, p, 0.045, 0.02, bark, { id: wood, kind: K.BARK });
      crown(b, id, p, r, r * 0.82, r * 0.76, 0.122, colors[i % colors.length], K.LEAF, 0.235, 14);
      for (let j = 0; j < 6; j++) {
        const a = (tau * (j + 0.12 * i)) / 6;
        const q = shift(p, r * 0.838 * Math.cos(a), r * (0.43 + random() * 0.45), r * 0.676 * Math.sin(a));
        twig(b, p, q, 0.021, 0.01, bark, { id }, 5);
        for (let n = 0; n < 4; n++) {
          const dir = a + n * half;
          const tip = shift(q, 0.206 * Math.cos(dir), n === 0 ? 0.145 : random() * 0.167 - 0.092, 0.207 * Math.sin(dir));
          blade(b, id, q, tip, 0.08, n === 0 && j % 3 === 0 ? '#da8943' : colors[(i + j + n) % 5], 0.037);
        }
      }
      if (!picked)
        for (const a of [0.4, 2.26, 4.36]) {
          const head = shift(p, r * 1.015 * Math.cos(a), r * 0.4, r * 0.807 * Math.sin(a));
          twig(b, p, head, 0.015, 0.009, bark, { id }, 5);
          for (const s of sides) blueberry(b, shift(head, s * 0.073, 0, 0.016), 0.076, [-0.295, a - half, 0.13]);
          blueberry(b, shift(head, 0.017, -0.087, 0.05), 0.07, [-0.149, 0.497 - a * 0.342, -0.247]);
        }
    }
    for (const q of [
      [-0.589, 0.42, -0.107],
      [0.224, 0.43, 0.047],
      [-0.224, 0.763, 0.119],
    ]) {
      const end = shift(q, q[0] < 0 ? -0.217 : 0.235, 0.357, 0.084);
      twig(b, q, end, 0.016, 0.009, bark, { id: wood }, 5);
      for (let i = 0; i < 4; i++) {
        const from = pointBetween(q, end, 0.424 + i * 0.17);
        blade(b, wood, from, shift(from, (i % 2 ? 1 : -1) * 0.127, 0.086, i % 2 ? 0.081 : -0.114), 0.057, i > 2 ? '#b94e25' : flax, 0.018);
      }
    }
  });
}

function cattails(cut) {
  return model(181, (b) => {
    const random = rng(15);
    const heads = [
      [-0.335, -0.062, 1.557, -0.201],
      [-0.177, -0.197, 1.829, -0.093],
      [0.067, -0.214, 2.064, 0.089],
      [0.311, -0.054, 1.73, 0.231],
      [0.197, 0.168, 1.418, 0.069],
      [-0.064, 0.229, 1.382, -0.031],
      [-0.276, 0.11, 1.143, -0.168],
    ];
    for (const [i, [x, z, h, dx]] of heads.entries()) {
      const id = nextId(),
        p = [x, -0.087, z],
        tip = [x + dx, h, z + 0.053 * Math.sin(i)];
      const q = pointBetween(p, tip, 0.169);
      const col = i % 3 ? reed : flax;
      twig(b, p, q, 0.032, 0.023, col, { id }, 6);
      if (!cut) {
        twig(b, q, tip, 0.023, 0.017, col, { id }, 6);
        moved(b, tip, [(0.053 * Math.sin(i)) / h, 0, -Math.atan2(dx, h)], () => {
          const r = i % 2 ? 0.073 : 0.065;
          const stem = loft(
            b,
            i % 3 ? '#813f22' : '#9c562a',
            [
              [-0.317, r * 0.428, r * 0.428],
              [-0.296, r, r],
              [-0.06, r * 1.11, r * 1.11],
              [-0.013, r, r],
              [0.006, r * 0.5, r * 0.5],
            ],
            { sides: 9, kind: K.CLOTH },
          );
          twig(b, [0, -0.006, 0], [0, 0.105, 0], 0.013, 0.006, bark, { id: stem }, 5);
          twig(b, [-r * 0.405, -0.269, r * 0.946], [-r * 0.405, -0.048, r], 0.005, 0.011, '#d58049', { id: stem }, 4);
          if (i === 2 || i === 0 || i === 5) {
            for (let j = 0; j < 4; j++) {
              /** @type {[number,number,number]} */
              const f = [-0.032 + 0.029 * j, -0.068 + 0.014 * j, 0.024];
              oval(b, j % 2 ? linen : '#dbae74', f, [0.049, 0.071, 0.042], stem, [0, 0, -0.4 * j]);
            }
          }
        });
      } else disc(b, q, 0.024, 0.012, '#d9bc76', id, [0, 0, 0]);
      for (let n = 0; n < 6; n++) {
        const a = tau * (n / 6 + 0.129 * i),
          span = 0.145 + random() * 0.289;
        const height = 0.709 + random() * 0.729;
        const s = shift(p, 0.073 * Math.cos(a), 0, 0.073 * Math.sin(a));
        const f = (lean, y, w) => {
          const c = shift(s, Math.cos(a) * span * lean, y, Math.sin(a) * span * lean);
          return [
            shift(c, 0.058 * w * Math.sin(a), 0, -0.058 * w * Math.cos(a)),
            shift(c, 0.019 * w * Math.cos(a), 0, 0.019 * w * Math.sin(a)),
            shift(c, -0.058 * w * Math.sin(a), 0, 0.058 * w * Math.cos(a)),
          ];
        };
        const blade = [f(0, 0, 0.901), f(0.135, 0.235 + random() * 0.104, 0.915)];
        if (!cut) blade.push(f(0.316, height * 0.648, 0.844), f(0.613, height * 0.904, 0.603), f(1, height, 0.014));
        sheet(b, blade, [rush, reed, flax, '#607546'][n % 4], id, K.LEAF);
      }
    }
  });
}

function mushroom(b, p, r, lean, picked) {
  moved(b, p, [0.19, 0, lean], () => {
    const stem = nextId();
    /** @returns {[number,number,number]} */
    const byRadius = (row) => [row[0] * r, row[1] * r, row[2] * r];
    const rows = [
      [0, 0.36, 0.36],
      [0.46, 0.258, 0.258],
      [1, 0.202, 0.205],
      [1.23, 0.245, 0.258],
    ];
    loft(b, linen, rows.slice(0, picked ? 2 : 4).map(byRadius), { id: stem, sides: 9 });
    if (picked) return;
    const top = nextId();
    loft(
      b,
      '#ebba73',
      [
        [0.894, 0.344, 0.344],
        [1.01, 1, 1],
        [1.088, 0.96, 0.96],
      ].map(byRadius),
      { id: top, sides: 14 },
    );
    const size = [
      [1, 0.99, 0.99],
      [1.124, 1, 1],
      [1.393, 0.822, 0.822],
      [1.554, 0.555, 0.555],
      [1.628, 0.13, 0.13],
    ];
    loft(b, r > 0.137 ? '#b65423' : '#d6742f', size.map(byRadius), { id: top, kind: K.PAINT, sides: 14 });
    for (let j = 0; j < 13; j++) {
      const a = (j * tau) / 13;
      twig(
        b,
        [r * 0.23 * Math.sin(a), 0.934 * r, r * 0.23 * Math.cos(a)],
        [r * 0.971 * Math.sin(a), r * 1.016, r * 0.971 * Math.cos(a)],
        0.004,
        0.008,
        '#d18a48',
        { id: top },
        4,
      );
    }
    oval(b, '#efab5b', [-0.434 * r, 1.477 * r, 0.464 * r], [r * 0.273, r * 0.05, r * 0.132], top, [0.403, -0.712, 0.173]);
  });
}
function log(picked) {
  return model(975, (b) => {
    const id = nextId();
    // Bed the underside in the soil at both ends, keeping the crown above the moss.
    twig(b, [-0.787, 0.195, 0], [0.796, 0.16, 0], 0.3, 0.27, bark, { id, kind: K.BARK }, 10);
    for (const s of sides) {
      const p = [s * 0.794, s < 0 ? 0.195 : 0.16, 0],
        r = s < 0 ? 0.252 : 0.221;
      disc(b, p, r, 0.022, '#c48a50', id, [0, 0, half], K.WOOD);
      for (const k of [0.23, 0.51, 0.82])
        ring(b, shift(p, s * 0.013), r * k, 0.007, '#885235', id, [0, half, 0], [1, 0.909, 1], K.WOOD, 12);
      twig(b, shift(p, s * 0.022, -0.04), shift(p, s * 0.023, -r * 0.791, r * 0.646), 0.003, 0.018, '#473026', { id }, 4);
    }
    for (let j = 0; j < 13; j++) {
      const a = (tau * j) / 13;
      const end = [0.694 + 0.119 * Math.sin(5 * a), 0.163 + 0.264 * Math.sin(a), 0.264 * Math.cos(a)];
      twig(
        b,
        [-0.76, 0.195 + 0.289 * Math.sin(a), 0.29 * Math.cos(a)],
        end,
        0.038,
        0.027,
        j % 3 ? '#70482c' : '#483732',
        { id, kind: K.BARK },
        5,
      );
    }
    twig(b, [0.44, 0.218, 0], [0.626, 0.681, -0.096], 0.121, 0.064, bark, { id, kind: K.BARK });
    const coat = nextId();
    for (let j = 0; j < 9; j++) {
      /** @type {[number,number,number]} */
      const p = [-0.573 + j * 0.14, 0.424 - 0.017 * j, 0.071 + 0.053 * Math.sin(j * 2)];
      oval(b, j % 3 ? moss : '#929943', p, [0.168, 0.098, 0.173], coat, [0.208, 0, 0.079], 7);
    }
    for (const [x, y, z, r, lean] of [
      [-0.503, 0.463, 0.083, 0.147, 0.268],
      [-0.204, 0.466, 0.035, 0.199, -0.158],
      [0.049, 0.437, 0.067, 0.106, 0.146],
      [0.355, 0.354, 0.148, 0.165, -0.321],
      [0.543, 0.297, 0.146, 0.106, -0.42],
      [-0.131, 0.289, 0.242, 0.114, 0.171],
      [-0.481, 0.323, 0.267, 0.103, -0.25],
      [0.178, 0.208, 0.255, 0.078, 0.075],
    ]) {
      mushroom(b, [x, y, z], r, lean, picked);
    }
    for (const [x, y, z, h] of [
      [-0.596, 0.102, 0.248, 0.267],
      [0.623, 0.094, 0.235, 0.331],
      [0.105, 0.431, -0.114, 0.207],
    ]) {
      for (let i = 0; i < 8; i++) {
        const a = (tau * i) / 8,
          p = [x, y, z];
        blade(
          b,
          coat,
          p,
          shift(p, h * Math.sin(a), h * (0.17 + 0.58 * b.rand()), h * 0.66 * Math.cos(a)),
          0.044,
          i % 2 ? reed : flax,
          0.068,
        );
      }
    }
  });
}
export const plants = { berries, cattails, log };

function ladder(b) {
  moved(b, [1.178, 0.023, 1.129], [-0.396, -0.234, 0.078], () => {
    const rail = nextId();
    for (const s of sides) {
      twig(b, [s * 0.347, -0.069, 0], [s * 0.247, 2.686, 0], 0.048, 0.041, '#a26836', { kind: K.WOOD, id: rail }, 5);
      twig(b, [s * 0.254, 2.482, 0], [s * 0.247, 2.692, 0], 0.048, 0.045, red, { kind: K.PAINT, id: rail }, 5);
    }
    for (let i = 0; i < 7; i++) {
      const y = 0.298 + 0.333 * i,
        w = 0.33 - 0.012 * i;
      twig(b, [-w, y, 0], [w, y, 0], 0.042, 0.041, '#c99253', { kind: K.WOOD, id: rail }, 6);
      for (const s of sides) disc(b, [s * w, y, 0.041], 0.014, 0.021, bark, rail);
    }
  });
}
function bushel(b, empty) {
  moved(b, [-0.911, 0.014, 0.638], [0, 0.201, -0.033], () => {
    const id = loft(
      b,
      '#cf8a49',
      [
        [0, 0.193, 0.193],
        [0.033, 0.203, 0.203],
        [0.335, 0.254, 0.254],
      ],
      { sides: 12, kind: K.CANE },
    );
    disc(b, [0, 0.334, 0], 0.237, 0.009, '#6e4828', id, [0, 0, 0]);
    for (const y of [0.053, 0.273, 0.349])
      ring(b, [0, y, 0], 0.201 + y * 0.154, 0.022, y > 0.3 ? '#b37139' : '#794425', id, [half, 0, 0], undefined, K.CANE, 12);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      twig(
        b,
        [0.2 * Math.cos(a), 0.037, 0.2 * Math.sin(a)],
        [0.25 * Math.cos(a), 0.34, 0.25 * Math.sin(a)],
        0.011,
        0.012,
        straw,
        { id },
        4,
      );
    }
    if (!empty)
      for (const [x, z] of [
        [0.116, 0],
        [-0.073, 0.126],
        [-0.096, -0.057],
        [0.015, -0.106],
      ]) {
        apple(b, [x, 0.38, z], 0.091, x > 0 ? '#d14322' : '#bb3224');
      }
  });
}
function tree(picked) {
  return model(149, (b) => {
    const wood = nextId(),
      lime = '#e5d7aa',
      bough = '#68412b';
    const bark = (p, q, r, k, c = bough) => twig(b, p, q, r, k, c, { id: wood, kind: c === lime ? K.PAINT : K.BARK }, 8);
    const brush = rng(721);
    for (let i = 0; i < 7; i++) {
      const a = (tau * i) / 7;
      bark([-0.053, 0.298, 0], [0.621 * Math.cos(a), -0.035, 0.616 * Math.sin(a)], 0.141, 0.042, lime);
    }
    loft(
      b,
      lime,
      [
        [-0.18, 0.294, 0.299],
        [0.097, 0.262, 0.264],
        [0.318, 0.213, 0.227, 0.013, -0.048],
        [0.782, 0.189, 0.19, 0.06, -0.092],
      ],
      {
        kind: K.PAINT,
        id: wood,
        sides: 11,
        bend(p, x, z, i) {
          if (i === 3) p.y += 0.058 * Math.sin(x * 11) * z;
        },
      },
    );
    // Retain the orchard's whitewash. Let the trunk fork low where a picker could climb it.
    bark([-0.081, 0.665, 0.058], [0.093, 1.149, -0.026], 0.153, 0.191);
    bark([0.063, 1.062, 0], [-0.166, 1.71, -0.083], 0.181, 0.139);
    bark([-0.178, 1.64, -0.077], [0.343, 2.574, -0.207], 0.156, 0.116);
    bark([0.334, 2.497, -0.235], [0.208, 3.575, -0.232], 0.112, 0.057);
    disc(b, [0.119, 1.061, 0.177], 0.079, 0.027, '#95623e', wood);
    ring(b, [0.119, 1.061, 0.199], 0.053, 0.012, '#593e28', wood);
    const forks = [
      [
        [0.031, 1.173, 0.016],
        [-0.562, 1.591, 0.104],
        [-1.26, 1.696, 0.069],
        [-1.542, 2.275, 0.118],
      ],
      [
        [-0.088, 1.368, -0.066],
        [0.517, 1.681, 0.01],
        [1.168, 1.751, 0.143],
        [1.591, 2.297, 0.037],
      ],
      [
        [-0.179, 1.675, -0.054],
        [-0.273, 2.128, 0.504],
        [-0.067, 2.161, 0.867],
        [-0.164, 2.502, 1.143],
      ],
      [
        [0.311, 2.327, -0.196],
        [0.497, 2.539, -0.713],
        [0.968, 2.487, -1.091],
        [1.092, 2.909, -1.347],
      ],
      [
        [0.146, 2.153, -0.204],
        [-0.574, 2.627, -0.568],
        [-0.964, 2.768, -0.71],
        [-1.261, 3.322, -0.887],
      ],
    ];
    for (const [a, q, c, d] of forks) {
      bark(a, q, 0.138, 0.113);
      bark(q, c, 0.109, 0.084);
      bark(c, d, 0.089, 0.042);
      bark(q, shift(q, -0.191, 0.694, 0.071), 0.092, 0.049);
      bark(c, shift(c, 0.252, 0.353, -0.251), 0.068, 0.036);
    }
    const levels = [
      [-0.102, 2.35, -0.564, 1.204, 0.655, 0],
      [-1.166, 2.79, -0.646, 0.793, 0.701, 1],
      [0.813, 2.914, -0.831, 0.978, 0.625, 3],
      [-1.441, 2.196, 0.097, 0.731, 0.548, 1],
      [1.334, 2.313, 0.131, 0.859, 0.528, 0],
      [-0.73, 2.402, 0.366, 0.72, 0.588, 2],
      [0.456, 2.372, 0.527, 0.891, 0.577, 1],
      [-0.154, 2.365, 1.136, 0.619, 0.477, 3],
      [0.887, 2.902, 0.144, 0.935, 0.656, 3],
      [-0.633, 3.036, -0.081, 1.098, 0.577, 1],
      [0.211, 3.529, -0.151, 0.925, 0.628, 4],
    ];
    const washes = ['#587547', '#718738', '#829540', '#91a346', '#a7ab49'];
    const fruit = ['#c22a1e', '#cd3523', '#e85822', '#b82823'];
    for (const [i, [x, y, z, r, h, j]] of levels.entries()) {
      const p = [x, y, z],
        id = nextId(),
        a = i % 2 ? -0.135 : 0.108;
      crown(b, id, p, r, h, r * 0.89, a, washes[j], K.LEAF, 0.145, 18);
      crown(b, id, shift(p, -r * 0.125, h * 0.346, 0.082), r * 0.827, h * 0.832, r * 0.801, a, washes[Math.min(j + 1, 4)], K.LEAF, 0.2, 16);
      for (let k = 0; k < 9; k++) {
        const dir = (k * tau) / 9 + i,
          dx = Math.cos(dir),
          dz = Math.sin(dir);
        const q = shift(p, 0.862 * r * dx, h * (0.419 * brush() - 0.226) + a * dx, 0.768 * r * dz);
        const tip = shift(q, r * 0.437 * dx, 0.276 * (brush() - 0.418), r * 0.456 * dz);
        blade(b, id, q, tip, 0.117, k % 4 ? washes[(k + j) % 5] : '#bdad43', 0.075);
        if (!picked && k % 3 === 0) {
          const fruitAt = shift(q, 0.14 * dx, -0.209, 0.141 * dz);
          twig(b, q, shift(fruitAt, 0.022, 0.108), 0.017, 0.008, bough, { id }, 4);
          apple(b, fruitAt, 0.135 - 0.012 * (i % 2), fruit[(i + k) % 4]);
        }
      }
    }
    if (!picked)
      for (const [x, z] of [
        [0.36, 1.427],
        [-1.366, 0.507],
        [0.472, -1.358],
        [-0.612, 1.121],
      ])
        apple(b, [x, 0.086, z], 0.099);
    for (const [x, z] of [
      [0.337, 0.161],
      [-0.45, -0.196],
      [-0.705, 0.478],
      [1.372, 0.874],
    ]) {
      for (let i = 0; i < 7; i++) {
        const a = (tau * i) / 7;
        blade(
          b,
          wood,
          [x, 0, z],
          [x + 0.182 * Math.sin(a), 0.068 + 0.156 * brush(), z + 0.226 * Math.cos(a)],
          0.064,
          i % 2 ? moss : flax,
          0.044,
        );
      }
    }
    ladder(b);
    bushel(b, picked);
  });
}
plants.tree = tree;
