import { K, rng, nextId, twig, rod, loft, shift, moved, oval, tau, sides, sheet, pointBetween, leaf } from './drawing.js';
import { crown } from './nature.js';
import { blade } from './plants.js';
import { shale } from './finds.js';
import { grass, tea, cedar, honey } from './kit.js';

function moss(b, x, y, z, size, depth) {
  const id = nextId();
  for (let i = 0; i < 9; i++) {
    const a = (tau * i) / 9,
      r = 0.29 + Math.sin(i * 1.145) * 0.084;
    crown(
      b,
      id,
      [x + size * 0.576 * Math.cos(a), y, z + depth * 0.56 * Math.sin(a)],
      size * r * 1.482,
      r * 0.228,
      depth * r * 1.636,
      0.034,
      ['#788339', '#7e913d', '#999d43', '#657633'][i % 4],
      K.LEAF,
      0.29,
      9,
    );
  }
}
function fern(b) {
  moss(b, 0, 0.026, -0.04, 0.624, 0.512);
  for (let j = 0; j < 10; j++) {
    const angle = 0.146 + j * 2.4,
      tall = j === 4 || j === 9;
    const span = tall ? 0.386 : 0.613 + 0.15 * Math.sin(j * 3.584);
    const h = tall ? 0.739 : 0.482 + 0.143 * Math.cos(j * 6.984);
    moved(b, [0.059 * Math.sin(angle), 0, 0.062 * Math.cos(angle)], [0, angle, 0], () => {
      const id = nextId(),
        col = ['#588141', '#628f49', '#84a147', '#4b763d', '#9aa637'][j % 5];
      const at = (t) => [0.041 * Math.sin(3 * t), h * (1.273 * Math.sin(1.931 * t) - 0.322 * t * t * (tall ? 0.27 : 1)), span * t ** 1.57];
      const path = Array.from({ length: 14 }, (_, i) => at(i / 13));
      rod(b, path, 0.008, '#cfbd57', id, K.PLAIN, 13, 4);
      for (let k = 0; k < 11; k++) {
        const t = 0.192 + 0.068 * k,
          v = 0.148 * (0.163 + 0.837 * Math.sin((t - 0.104) * 3.497));
        for (const s of sides) {
          const from = at(t + s * 0.008),
            tip = shift(at(t + 0.071), s * v, 0.034, 0.056);
          const mid = pointBetween(from, tip, 0.5);
          // Narrow paired pinnae taper into the tip. A small fold breaks the green wash.
          sheet(
            b,
            [
              [from, shift(from, 0, 0.009, 0)],
              [shift(mid, 0, -0.036, -0.037), shift(mid, 0, 0.042, 0.032)],
              [tip, shift(tip, 0, 0.004, 0)],
            ],
            k > 7 ? '#afbd45' : col,
            id,
            K.LEAF,
          );
        }
      }
      blade(b, id, at(0.873), at(1.053), 0.035, '#b3bd4b', 0.015);
    });
  }
  // Fiddleheads unrolling beside last year's fronds.
  for (const s of sides) {
    const id = nextId();
    moved(b, [0.11 * s, 0.05, 0.219], [0, 0.351 * s, 0.532 * s], () => {
      const h = s > 0 ? 0.876 : 0.795;
      const pts = [
        [0, -0.05, 0],
        [0.027, h * 0.4, -0.05],
        [0.004, h * 0.79, 0],
        [0, h, 0],
      ];
      for (let j = 1; j <= 16; j++) {
        const a = j * 0.51,
          r = 0.077 - j * 0.0037;
        pts.push([s * (0.076 - Math.cos(a) * r), h + r * Math.sin(a), 0]);
      }
      rod(b, pts, 0.014, '#8d9f34', id, K.LEAF, 32, 6);
      for (let i = 4; i <= 8; i++) oval(b, '#babc42', shift(pts[i], 0, 0.002), [0.022, 0.026, 0.02], id);
    });
  }
}

// The three white petals are cupped over a whorl of three broad leaves.
function trillium(b, p, h, a) {
  const tip = shift(p, h * 0.16, h, 0),
    id = nextId();
  rod(b, [p, shift(p, -0.043, h * 0.39, -0.029), tip], 0.012, '#597a3b', id);
  for (let k = 0; k < 3; k++) {
    const angle = a + (k * tau) / 3;
    const base = shift(p, h * 0.067, h * 0.756, -0.01);
    blade(
      b,
      id,
      base,
      shift(base, h * 0.523 * Math.cos(angle), -0.093, h * 0.53 * Math.sin(angle)),
      h * 0.195,
      ['#477335', '#729742', '#577838'][k],
      0.052,
    );
  }
  moved(b, tip, [0.846, a, 0.291], () => {
    const bloom = nextId();
    for (let j = 0; j < 3; j++)
      moved(b, [0, 0, 0], [0, (j * tau) / 3, 0], () => {
        const rows = [
          [0, 0, 0.017],
          [0.114, 0.016, 0.115],
          [0.246, 0.073, 0.092],
          [0.339, 0.09, 0.005],
        ];
        sheet(
          b,
          rows.map(([z, y, w]) => [-1, 0, 1].map((t) => [w * h * t, h * (y + w * 0.267 * t * t), h * z])),
          (i) => (i ? '#fffbea' : '#f9ecc2'),
          bloom,
          K.PLAIN,
        );
      });
    oval(b, '#ef9525', [0, 0.028, 0], [0.052, 0.042, 0.055], bloom);
    for (let j = 0; j < 6; j++) {
      const t = (j * tau) / 6;
      oval(b, '#ffcb35', [0.04 * Math.cos(t), 0.051, 0.041 * Math.sin(t)], [0.015, 0.026, 0.014], bloom);
    }
  });
}

function flowers(b) {
  moss(b, 0.018, 0.016, -0.005, 0.413, 0.319);
  for (const [x, h, z, a] of [
    [-0.12, 0.542, -0.088, -0.533],
    [0.138, 0.469, 0.061, 0.499],
    [-0.252, 0.304, 0.095, 0.27],
  ]) {
    trillium(b, [x, 0.034, z], h, a);
  }
  for (let j = 0; j < 5; j++) {
    const x = 0.334 * Math.cos(j * 3.811),
      z = 0.182 * Math.sin(j * 3.811),
      id = nextId();
    grass(b, [x, 0.014, z], 0.281, j);
    const p = [x, 0.026, z],
      tip = shift(p, 0.117 * Math.cos(j), 0.247 + j * 0.055, 0.057);
    rod(b, [p, shift(tip, -0.047, 0), tip], 0.007, '#647833', id);
    moved(b, tip, [-0.53, 0.56 * j, 0.216], () => {
      loft(
        b,
        j % 2 ? '#8173b9' : '#6478bb',
        [
          [-0.117, 0.073, 0.077],
          [-0.085, 0.053, 0.05],
          [-0.014, 0.044, 0.042],
          [0, 0.017, 0.017],
        ],
        {
          id,
          kind: K.PLAIN,
          open: true,
          sides: 10,
          bend: (p, s, c, i) => {
            if (i === 0) p.y += 0.014 * Math.cos(5 * Math.atan2(s, c));
          },
        },
      );
    });
  }
}

function caps(b) {
  shale(b, [-0.151, 0.132, -0.193], [0.417, 0.281, 0.322], -0.273, '#777870');
  moss(b, -0.126, 0.279, -0.176, 0.361, 0.31);
  moss(b, 0.045, 0.014, 0.096, 0.627, 0.469);
  // Lay a fan of dropped needles on the duff and retain one green spray.
  const r = rng(366),
    duff = nextId();
  for (let i = 0; i < 66; i++) {
    const a = r() * tau,
      v = 0.52 * Math.sqrt(r());
    const p = [v * Math.sin(a), 0.053 + r() * 0.016, 0.124 + v * 0.655 * Math.cos(a)];
    const t = tau * r();
    for (const s of sides)
      twig(
        b,
        p,
        shift(p, 0.199 * Math.sin(t + s * 0.131), -0.014, 0.165 * Math.cos(t + s * 0.131)),
        0.007,
        0.002,
        [cedar, '#bd822a', '#c39947', '#986235'][i % 4],
        { id: duff },
        3,
      );
  }
  const p = [-0.459, 0.041, 0.203],
    q = [-0.692, 0.193, -0.125];
  twig(b, p, q, 0.018, 0.008, tea, { id: duff });
  for (let i = 0; i < 14; i++) {
    const v = pointBetween(p, q, i / 14);
    for (let j = 0; j < 5; j++)
      twig(
        b,
        v,
        shift(v, -0.033 + 0.121 * Math.cos(j * 1.256), 0.051 + 0.087 * Math.sin(j * 1.256), -0.127),
        0.013,
        0.002,
        j % 2 ? '#3e6243' : '#64804a',
        { id: duff },
        4,
      );
  }
  moved(b, [-0.382, 0.082, 0.296], [1.141, 0.687, 0], () => {
    const cone = nextId();
    for (let i = 0; i < 6; i++) {
      const w = 0.049 + 0.027 * Math.sin(i * 0.803);
      for (let j = 0; j < 5; j++) {
        const a = ((j + 0.5 * i) * tau) / 5;
        leaf(b, [0, 0.033 * i, 0], [w * Math.sin(a), 0.033 * i + 0.072, w * Math.cos(a)], 0.03, (j + i) % 3 ? tea : honey, cone, 0.024);
      }
    }
  });
  for (const [j, [x, z, h, tilt]] of [
    [0.226, -0.104, 0.517, -0.218],
    [0.406, 0.136, 0.313, -0.274],
    [-0.01, 0.196, 0.368, 0.193],
    [-0.231, 0.242, 0.228, 0.304],
  ].entries()) {
    moved(b, [x, 0.014, z], [0.11, 0, tilt], () => {
      const w = h * 0.493,
        id = nextId();
      loft(
        b,
        '#eac793',
        [
          [0, w * 0.346, w * 0.31],
          [0.31 * h, w * 0.264, w * 0.233],
          [h * 0.785, w * 0.18, w * 0.172, 0.014],
        ],
        { id, kind: K.PLAIN, sides: 10 },
      );
      loft(
        b,
        '#ffdfab',
        [
          [h * 0.43, w * 0.321, w * 0.316],
          [h * 0.575, w * 0.203, w * 0.201],
        ],
        { id, kind: K.PLAIN, sides: 9 },
      );
      oval(b, '#ffe1a1', [0, 0.729 * h, 0], [0.942 * w, 0.072 * h, 0.942 * w], id, undefined, 14);
      const cap = loft(
        b,
        j % 2 ? '#ec7722' : '#c83d1a',
        [
          [0.705 * h, w, w],
          [0.868 * h, 0.85 * w, 0.85 * w],
          [0.99 * h, 0.441 * w, 0.441 * w],
          [1.018 * h, 0.124 * w, 0.124 * w],
        ],
        { kind: K.PLAIN, sides: 14 },
      );
      for (let k = 0; k < 11; k++) {
        const a = k * 2.4,
          v = k % 2 ? 0.649 : 0.829;
        oval(
          b,
          '#fed68a',
          [Math.sin(a) * w * v, (k % 2 ? 0.926 : 0.867) * h, w * v * Math.cos(a)],
          [0.093 * w, 0.051 * w, 0.084 * w],
          cap,
          [-0.83, a, 0],
          6,
        );
      }
    });
  }
}

export const floor = { scrub: fern, sedge: flowers, boulder: caps };
