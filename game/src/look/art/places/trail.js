import { RAIL_OFFSET } from '../../../sim/rest-stops.ts';
import { K, rng, moved, nextId, twig, ring, rod, oval, sides, tau, half, sheet, shift, pointBetween } from '../drawing.js';
import { shale } from '../finds.js';
import { wildClump, pick, timber, wood, heart, cream, cedar } from './woodland.js';
const bark = '#6c442f',
  worn = '#e9b967',
  blaze = '#d44421',
  flax = '#e1a244';
const green = ['#627936', '#82903e', '#506c36', '#919d3b'];
const rock = ['#8c8471', '#706558', '#786b5b', '#99917c'];

function rest(b, ground, { halfSpan, joint }, shade) {
  moved(b, [0, 0, RAIL_OFFSET], [0, 0, 0], () => {
    const rail = timber(
      b,
      [-halfSpan, 1.618, 0],
      [halfSpan, 1.618, 0],
      0.116,
      joint === 'peg' ? cedar : joint === 'fork' ? worn : '#bd803d',
      2,
      K.WOOD,
    );
    for (const s of sides) {
      const x = s * (halfSpan - 0.51);
      const y = ground(x + s * 0.114, RAIL_OFFSET);
      if (joint === 'peg') {
        // The gate crew had tools to seat the pole in a notch and
        // pin a pair of timber knees to the uprights.
        const id = timber(b, [x, ground(x, RAIL_OFFSET) - 0.13, 0], [x, 1.548, 0], 0.171, bark, 1);
        const top = [x - s * 0.51, 1.531, 0],
          foot = [x, 0.86, 0];
        timber(b, foot, top, 0.084, cedar, 0, K.WOOD);
        for (const k of sides) {
          timber(b, [x, 1.393, k * 0.106], [x, 1.718, k * 0.154], 0.066, worn, 1, K.WOOD);
          const pin = (u, v, z) => {
            twig(b, [u, v, k * (z - 0.083)], [u, v, k * z], 0.052, 0.045, '#452c23', { id, kind: K.WOOD }, 10);
            twig(b, [u, v, k * (z - 0.008)], [u, v, k * (z + 0.002)], 0.037, 0.035, heart, { id, kind: K.WOOD }, 10);
          };
          pin(x, 1.463, 0.213);
          pin(x, 0.983, 0.175);
          pin(top[0], 1.602, 0.123);
        }
      } else if (joint === 'shear') {
        // Two splayed poles, bound below the crossing. Keep the
        // shoulder of each pole under the rail, with a foot on each bank.
        const pole = nextId();
        for (const k of sides) {
          const v = k * 0.56;
          timber(
            b,
            [x + 0.091 * s + 0.078 * k, ground(x + 0.091 * s + 0.078 * k, v + RAIL_OFFSET) - 0.09, v],
            [x + 0.078 * k - 0.06 * s, 1.945 + 0.058 * k, -0.29 * k],
            0.092,
            bark,
            1,
          );
        }
        // Follow both poles all the way around. The foot spread
        // changes with their slope, so the binding is not circular.
        for (let j = 0; j < 5; j++) {
          const h = 1.155 + j * 0.046;
          const loop = Array.from({ length: 25 }, (_, i) => {
            const a = (i * tau) / 24;
            const sin = Math.sin(a),
              cos = Math.cos(a);
            return [
              x - 0.005 * s + 0.111 * cos + 0.076 * Math.tanh(4 * cos),
              h + 0.006 * sin + 0.006 * cos,
              0.121 * sin + (1.222 - h) * 0.384 * Math.tanh(4 * cos),
            ];
          });
          rod(b, loop, 0.024, j === 2 ? heart : flax, pole, K.ROPE, 32, 7);
        }
        for (const k of sides) {
          const top = x - 0.194 * k;
          const over = [];
          // The rope centre rides a rope radius above the timber.
          for (let i = -4; i <= 4; i++) {
            const a = i * 0.38;
            over.push([top, 1.618 + 0.138 * Math.cos(a), 0.138 * Math.sin(a)]);
          }
          rod(
            b,
            [
              ...over,
              [x - 0.181 * k, 1.514, 0.151],
              [x - 0.142 * k, 1.381, 0.159],
              [x - 0.106 * k, 1.289, 0.177],
              [x + 0.029 * k, 1.148, 0.163],
              [x + 0.123 * k, 1.105, 0.121],
              [x + 0.179 * k, 1.099, 0.028],
              [x + 0.159 * k, 1.123, -0.123],
              [x - 0.093 * k, 1.313, -0.166],
              [x - 0.168 * k, 1.451, -0.147],
              over[0],
            ],
            0.023,
            flax,
            pole,
            K.ROPE,
            42,
            7,
          );
        }
        rod(
          b,
          [
            [x - 0.071, 1.27, 0.129],
            [x - 0.05, 1.166, 0.19],
            [x - 0.096, 1.125, 0.173],
            [x - 0.12, 1.182, 0.154],
            [x - 0.066, 1.208, 0.189],
            [x - 0.035, 1.166, 0.208],
            [x - 0.065, 1.05, 0.24],
            [x - 0.05, 0.974, 0.243],
          ],
          0.02,
          worn,
          pole,
          K.ROPE,
          18,
        );
      } else {
        const post = timber(b, [x + s * 0.114, y - 0.12, 0.019], [x, 1.518, 0], 0.133, bark, 1);
        for (const k of sides) {
          timber(b, [x, 1.375, 0], [x - s * 0.064, 1.883, k * 0.227], 0.081, cedar, 1);
          // Lashing crosses on the outside of each fork.
          rod(
            b,
            [
              [x - 0.202 * k, 1.756, 0],
              [x - 0.202 * k, 1.718, 0.096],
              [x - 0.196 * k, 1.632, 0.143],
              [x - s * 0.026, 1.46, 0.179 + 0.014 * k],
              [x + 0.132 * k, 1.312, 0.05],
              [x + 0.122 * k, 1.307, -0.081],
              [x - s * 0.026, 1.456, -0.179 - 0.014 * k],
              [x - 0.196 * k, 1.622, -0.143],
              [x - 0.202 * k, 1.716, -0.096],
              [x - 0.202 * k, 1.756, 0],
            ],
            0.025,
            flax,
            post,
            K.ROPE,
            34,
            7,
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
        rod(
          b,
          [
            [x, 1.237, 0.104],
            [x - 0.031, 1.152, 0.161],
            [x + 0.009, 1.145, 0.17],
            [x + 0.063, 1.191, 0.154],
            [x + 0.015, 1.238, 0.177],
            [x - 0.007, 1.138, 0.186],
            [x + 0.012, 0.996, 0.162],
          ],
          0.023,
          flax,
          post,
          K.ROPE,
          16,
        );
      }
      // Streaks of vermilion wrap over the nine facets of the pole.
      // Leave tiny flecks of golden wood at the dry edge of the brush.
      for (let j = 0; j < (joint === 'fork' ? 2 : 1); j++) {
        const centre = s * (halfSpan - 0.194 + j * 0.086);
        const rows = Array.from({ length: 46 }, (_, i) => {
          const t = (tau * i) / 45;
          const edge = (Math.floor(i / 5) * tau) / 9;
          const blend = (i % 5) / 5;
          const y = -(1 - blend) * Math.sin(edge) - blend * Math.sin(edge + tau / 9);
          const z = (1 - blend) * Math.cos(edge) + blend * Math.cos(edge + tau / 9);
          const offset = 0.005 * Math.sin(5 * t + centre + j) + 0.008 * Math.cos(2 * t + j);
          const width = 0.029 + 0.004 * Math.sin(11 * t + 0.43 * s);
          return [-1, -0.73, 0.45, 1].map((k) => {
            const x = centre + offset + k * width;
            const radius = 0.116 * (0.98 - (0.02 * x) / halfSpan) + 0.001;
            return [x, 1.618 + radius * y, radius * z];
          });
        });
        sheet(
          b,
          rows,
          (i, k) => (k === 0 && (i * 17 + j) % 13 < 3 ? '#e7934b' : k === 2 ? '#b63c1b' : i % 7 === j ? '#cc421d' : blaze),
          rail,
          K.PAINT,
        );
      }
      // Loose chips collect downhill from the wedged stone.
      const scatter = (u, v, angle, r) => {
        shade(u, v + RAIL_OFFSET, 0.052 + r * 1.83, 0.89);
        shale(b, [u, ground(u, v + RAIL_OFFSET) - 0.061 * r, v], [1.31 * r, 0.71 * r, r], angle, pick(b, rock));
      };
      for (let j = 0; j < 4; j++) {
        const a = j * 1.69 + s * 0.88 + b.rand() * 0.56;
        const u = x + s * 0.103 + Math.cos(a) * 0.285,
          v = 0.27 * Math.sin(a);
        const r = (0.139 + 0.054 * b.rand()) / (1 + 0.33 * j);
        scatter(u, v, a, r);
        if (j === 0) {
          for (let k = 0; k < 7; k++) {
            const t = a + 0.72 * Math.sin(k * 2.4);
            const d = 0.14 + k * 0.037;
            scatter(u + d * Math.cos(t), v + d * 0.76 * Math.sin(t), t, r * (0.23 + 0.09 * Math.sin(k)));
          }
        }
      }
      if (joint === 'shear') {
        for (const k of sides) shade(x + 0.091 * s + 0.078 * k, RAIL_OFFSET + k * 0.56, 0.42, 1);
      } else shade(x + (joint === 'peg' ? 0 : s * 0.114), RAIL_OFFSET, 0.59, 0.96);
      const stem = x - 0.437 * s;
      shade(stem, RAIL_OFFSET - 0.169, 0.37, 0.8);
      fern(b, [stem, ground(stem, RAIL_OFFSET - 0.169), -0.169], 0.236 + 0.12 * b.rand());
    }
    // Weathered cut ends. Run a fine check from the exposed heart
    // out to the rim, with a second short fracture along the grain.
    for (const side of sides) {
      const x = side * halfSpan;
      const angle = side * 0.67 + halfSpan * 7;
      // Uneven growth rings, receding towards the sapwood.
      for (const r of [0.029, 0.049, 0.069, 0.081]) {
        const rows = Array.from({ length: 21 }, (_, j) => {
          const a = (tau * j) / 20;
          const f = r + 0.002 * Math.sin(3 * a + side) + 0.002 * Math.cos(6 * a + halfSpan);
          return [-1, 1].map((k) => {
            const d = f + k * (0.0012 + 0.00072 * Math.sin(a * 2));
            const depth = r < 0.04 ? 0.0143 : r < 0.06 ? 0.0123 : 0.0093;
            return [x + side * depth, 1.618 + Math.cos(a) * d, Math.sin(a) * d];
          });
        });
        sheet(b, rows, () => '#98512a', rail, K.WOOD);
      }
      const point = (u, v) => [
        x + side * (Math.abs(u) < 0.042 ? 0.0147 : Math.abs(u) < 0.06 ? 0.0126 : 0.0097),
        1.618 + u * Math.cos(angle) - v * Math.sin(angle),
        u * Math.sin(angle) + v * Math.cos(angle),
      ];
      const checks = [
        [-0.021, 0.003, 0.003],
        [0.014, 0.006, 0.004],
        [0.038, -0.002, 0.003],
        [0.044, -0.001, 0.004],
        [0.057, 0.005, 0.004],
        [0.063, 0.007, 0.005],
        [0.071, 0.009, 0.006],
        [0.104, 0.002, 0.002],
      ];
      sheet(
        b,
        checks.map(([u, v, d]) => [point(u, v - d), point(u, v + d)]),
        () => '#5e3524',
        rail,
        K.WOOD,
      );
      twig(b, point(0.045, 0.002), point(0.075, -0.023), 0.003, 0.001, '#774126', { id: rail, kind: K.WOOD }, 4);
    }
    // Shallow drawknife scars disappear into the dark underside.
    // Keep both the paint and the gouges against the tapered rail.
    for (const k of sides) {
      for (let i = 0; i < 13; i++) {
        const u = (b.rand() - 0.5) * 1.52;
        const len = 0.065 + b.rand() * 0.42;
        const angle = -0.74 + 1.48 * b.rand();
        const rows = [0, 0.25, 0.6, 1].map((t) =>
          [-1, 0, 1].map((side) => {
            const x = u + len * (t - 0.5);
            const r = 0.116 * (0.98 - (0.02 * x) / halfSpan) + 0.002;
            const a = angle + 0.109 * Math.sin(t * 4.1 + i) + side * (0.007 + 0.072 * Math.sin(Math.PI * t));
            return [x, 1.618 + r * Math.sin(a), k * r * Math.cos(a)];
          }),
        );
        sheet(b, rows, (i, j) => (j ? '#985628' : '#f2c675'), rail, K.WOOD);
      }
    }
    // Canoes burnish a broken path over the crown of the rail.
    for (const side of sides) {
      for (let j = 0; j < 4; j++) {
        const span = 0.52 - 0.067 * j;
        const rows = Array.from({ length: 16 }, (_, i) => {
          const t = i / 15;
          const x = side * (0.075 + 0.073 * j + span * t);
          const r = 0.116 * (0.98 - (0.02 * x) / halfSpan) + 0.0016;
          const middle = 0.57 - 0.247 * j + 0.172 * Math.sin(5 * t + side * 0.7);
          const width = (0.003 + 0.134 * Math.sin(Math.PI * t)) * (0.69 + 0.24 * Math.sin(t * 27 + j * 1.7));
          return [-1, 0, 1].map((k) => [x, 1.618 + r * Math.cos(middle + width * k), r * Math.sin(middle + width * k)]);
        });
        sheet(b, rows, (i, k) => (k ? '#f2cd84' : i % 7 ? '#deb666' : '#c98a4c'), rail, K.WOOD);
      }
    }
  });
}
// Broken edges seen in plan. The same slab can end in a blunt heel
// and a sharp, undercut nose. Walk each perimeter in the same order.
const slabs = [
  [
    [-1, -0.33],
    [-0.63, -0.71],
    [-0.04, -0.94],
    [0.9, -0.58],
    [1, 0.19],
    [0.51, 0.96],
    [-0.15, 0.89],
    [-0.92, 0.48],
  ],
  [
    [-0.99, -0.78],
    [-0.46, -0.92],
    [0.58, -0.73],
    [0.71, -0.26],
    [1, 0.1],
    [0.78, 0.67],
    [-0.43, 1],
    [-0.91, 0.27],
  ],
  [
    [-0.92, -0.34],
    [-0.27, -0.95],
    [0.47, -0.89],
    [0.92, -0.31],
    [0.81, 0.75],
    [0.56, 0.88],
    [-0.11, 0.71],
    [-1, 0.55],
  ],
  [
    [-0.88, -0.73],
    [-0.31, -0.87],
    [0.19, -0.61],
    [0.68, -0.59],
    [1, 0.22],
    [0.04, 0.97],
    [-0.6, 0.75],
    [-1, 0.24],
  ],
  [
    [-1, -0.21],
    [-0.43, -0.95],
    [0.13, -0.88],
    [0.71, -0.75],
    [0.96, 0.53],
    [0.39, 0.83],
    [-0.21, 0.94],
    [-0.92, 0.44],
  ],
];

export function cairn(b, ground, seed, shade) {
  shade(0, 0, 1.09, 1);
  // Each end has its own quarry and balance. Limit the drift at
  // each course to keep the flatter seat on the stone below it.
  const roll = rng(seed);
  const n = 4 + Math.floor(roll() * 4);
  let bottom = -0.124;
  const height = 1.04 + 0.42 * roll();
  const thickness = Array.from({ length: n }, (_, j) => (1.54 - j / n) * (0.67 + 0.65 * roll()));
  const total = thickness.reduce((a, b) => a + b, 0);
  const layers = [];
  let x = 0,
    z = 0;
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1);
    const w = (0.61 - 0.438 * u) * (0.81 + 0.34 * roll());
    const d = w * (0.56 + 0.38 * roll());
    const rise = (height * thickness[j]) / total;
    if (j) {
      x += (roll() - 0.5) * w * 0.54;
      z += (roll() - 0.5) * d * 0.41;
    }
    layers.push([x, bottom + rise * 0.5, z, w, rise / 1.72, d]);
    bottom += rise - 0.004;
  }
  // Both stones share the plane of each tilted seat. Limit the
  // tilt by the thinner of the two so even a thin flake has a lip.
  const seats = layers.map(([x, , z, w, h], j) => {
    const a = tau * roll();
    const lower = layers[j - 1];
    const slope = lower ? ((0.15 + 0.21 * roll()) * Math.min(h, lower[4])) / Math.max(w, lower[3]) : 0;
    return (u, v) => slope * ((u - x) * Math.cos(a) + (v - z) * Math.sin(a));
  });
  seats.push((u, v) => (u - layers[n - 1][0]) * 0.19);
  const seam = Math.floor(seed / 17) % 4;
  const tones = [
    ['#625750', '#967565', '#987967', '#ba8264', '#bfa08b', '#eed1a0'],
    ['#524d44', '#736955', '#908765', '#928371', '#ab9178', '#ebcd8f'],
    ['#534e4b', '#68696b', '#776a69', '#918b85', '#a4a394', '#dccfba'],
    ['#5d5647', '#7e7963', '#937961', '#998872', '#b69379', '#edcfa2'],
  ][seam];
  // Keep the original 32 quads per seam and 8 per lichen patch on
  // the trail stream. Extra brushwork shares its buffers but uses
  // local jitter so it cannot move a plant at the next canoe rest.
  const detail = Object.create(b);
  detail.rand = rng(seed + 37);
  detail.seedRand = rng(seed + 41);
  for (const [j, [x, y, z, w, h, d]] of layers.entries()) {
    const id = nextId();
    const angle = seed * 0.62 + j * 1.34;
    const outline = slabs[(j * 3 + Math.floor(seed / 3)) % slabs.length];
    // Break each long edge once, leaving occasional sharp flakes.
    // Vary the shoulder and the batter independently along each side.
    const corners = Array.from({ length: 16 }, (_, k) => {
      const i = Math.floor(k / 2);
      const p = outline[i],
        q = outline[(i + 1) % 8];
      const t = k % 2 ? 0.13 + 0.74 * roll() : 0;
      const r = k % 2 ? 0.89 + 0.19 * roll() : 0.98 + 0.08 * roll();
      const u = w * r * (p[0] + t * (q[0] - p[0])),
        v = d * r * (p[1] + t * (q[1] - p[1]));
      return [
        u * Math.cos(angle) + v * Math.sin(angle),
        v * Math.cos(angle) - u * Math.sin(angle),
        0.5 + 0.5 * Math.cos((tau * k) / 16 + angle),
        roll(),
      ];
    });
    corners.push(corners[0]);
    const rows = Array.from({ length: 9 }, () => []);
    for (const [dx, dz, lean, chip] of corners) {
      const profile = [
        [0, 0],
        [0.46, 0],
        [0.76 + 0.19 * lean, 0.036 + 0.09 * chip],
        [0.88 + 0.12 * lean, 0.16 + 0.21 * chip],
        [1, 0.42 + 0.26 * chip],
        [0.81 + 0.16 * (1 - lean), 0.74 + 0.14 * chip],
        [0.56 + 0.29 * (1 - lean), 0.94 + 0.055 * chip],
        [j === n - 1 ? 0.19 : 0.41, 1],
        [0, 1],
      ];
      profile.forEach(([r, t], i) => {
        const u = x + r * dx,
          v = z + r * dz;
        const lift = (1 - t) * seats[j](u, v) + t * seats[j + 1](u, v);
        rows[i].push([u, y + 1.72 * h * (t - 0.5) + lift, v]);
      });
      if (j === 0) shade(dx * 0.79, dz * 0.79, 0.29, 1);
    }
    const course = Math.round((5 * j) / (n - 1));
    const tone = tones[course];
    // Map the brush to the same two triangles as grid(), including
    // the diagonal across a twisted face. A slight lift keeps the ink
    // out of the stone. Wrap at the back of the slab.
    const skin = (u, v) => {
      const i = Math.floor(v),
        k = Math.floor(u) & 15;
      const a = u - Math.floor(u),
        c = v - i;
      const p = rows[i][k],
        q = rows[i][k + 1],
        r = rows[i + 1][k],
        s = rows[i + 1][k + 1];
      return [x, y, z].map((centre, l) => {
        const pos = a + c <= 1 ? (1 - a - c) * p[l] + a * q[l] + c * r[l] : (a + c - 1) * s[l] + (1 - c) * q[l] + (1 - a) * r[l];
        return pos + (pos - centre) * (0.004 / w);
      });
    };
    const fleck = rng(seed + j * 73);
    // Folded quartz tapers away in broken lenses. A thread of
    // ochre along the lower edge turns to mica at the thickest point.
    if ((j + seed) % 3 === 0 || j === 1) {
      const start = Math.floor(fleck() * 16);
      for (let l = 0; l < 3; l++) {
        const k = start + 5 * l;
        const len = 3 + Math.floor(2 * fleck());
        const drift = 2.2 * fleck() - 1.1,
          phase = fleck() * tau;
        const fold = (t) => 3.8 + drift * (t - 0.5) + 0.5 * Math.sin(3.9 * t + phase) + 0.14 * Math.sin(16 * t + angle);
        const steps = l ? len * 3 : 16;
        const quartz = Array.from({ length: steps + 1 }, (_, i) => {
          const t = i / steps,
            u = k + len * t;
          const v = fold(t) + 0.12 * (fleck() - 0.5);
          const width = 0.01 + (0.055 + 0.21 * fleck()) * Math.sin(t * Math.PI);
          return [skin(u, v + width), skin(u, v), skin(u, v - width * 0.67)];
        });
        sheet(l ? detail : b, quartz, (i, c) => (c ? '#987660' : i % 6 === 2 ? '#ead0a1' : '#d1b592'), id, K.STONE);
        if (l === 1) continue;
        const spur = [0, 0.21, 0.48, 0.67, 1].map((t) => {
          const u = k + len * (0.46 + 0.32 * t);
          const v = fold(0.46) + t * 0.83 + 0.091 * Math.sin(t * 7.1);
          return [skin(u, v + 0.023), skin(u, v - 0.074 * (1 - t))];
        });
        sheet(detail, spur, '#b9997d', id, K.STONE);
      }
    }
    // Hairline breaks descend from a chipped shoulder. One edge
    // takes the light, the other disappears into the undercut.
    for (let c = 0; c < (j === n - 1 ? 1 : 2); c++) {
      const start = angle + 8.1 * c;
      const lean = fleck() * 1.72 - 0.86,
        length = 2.3 + 1.4 * fleck();
      const check = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8,
          v = 6.2 - length * t;
        const u = start + lean * t + 0.091 * Math.cos(t * 13 + j) + 0.17 * (fleck() - 0.5);
        const w = 0.004 + (0.018 + 0.03 * fleck()) * Math.sin(t * Math.PI);
        return [skin(u + w, v), skin(u, v), skin(u - w * 1.7, v)];
      });
      sheet(detail, check, (i, k) => (k ? '#514341' : i < 5 ? tones[Math.min(course + 1, 5)] : tone), id, K.STONE);
    }
    // Islands of shield lichen. The largest rosettes run down over
    // the rim, with smaller colonies scattered around their edges.
    if (j < 3) {
      for (let k = 0; k < 16; k++) {
        if (Math.sin(k * 1.94 + angle) < 0.02) continue;
        const u = k + 0.25 + 0.5 * fleck(),
          v = 4.1 + 1.53 * fleck();
        // Size the daubs in metres. One facet might be several
        // times wider than its neighbour on the broken end.
        const size = 0.021 + 0.036 * fleck();
        const span = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const du = size / Math.max(0.13, span(skin(k, v), skin(k + 1, v)));
        const dv = size / Math.max(0.067, span(skin(u, v - 0.5), skin(u, v + 0.5)));
        const grey = fleck() > 0.56;
        const lip = grey ? '#c4c68f' : '#d3bd64';
        const body = grey ? '#88966d' : '#939c47';
        const patch = [-1, -0.53, 0.06, 0.59, 1].map((t) => {
          const width = 0.16 + (0.57 + 0.51 * fleck()) * (1 - t * t);
          return [-1, 0.48, 1].map((side) =>
            skin(u + du * (side * width + 0.36 * (fleck() - 0.5)), v + dv * (t + 0.31 * (fleck() - 0.5))),
          );
        });
        sheet(b, patch, (i, c) => (i === 0 ? '#656a3c' : c || i === 3 ? lip : body), id, K.STONE);
        for (let q = 0; q < 3; q++) {
          const a = q * 2.4 + angle + k;
          const cx = u + 1.13 * du * Math.cos(a),
            cy = v + 1.21 * dv * Math.sin(a);
          const r = 0.16 + 0.31 * fleck();
          const dab = [-1, 0, 1].map((t) =>
            [-1, 1].map((s) => skin(cx + du * r * (s * (1 - 0.7 * t * t) + 0.27 * t), cy + dv * r * (t + 0.23 * s))),
          );
          sheet(detail, dab, (i) => (i && q !== 1 ? lip : body), id, K.STONE);
        }
      }
    }
    // A dry stroke of exposed stone across a broken lip. Stop shy
    // of the shadow under the flat seat of the next stone.
    for (let k = j % 4; k < 16; k += 4) {
      const edge = 5.28 + 0.5 * fleck();
      const stroke = [0.04, 0.25, 0.62, 0.84, 0.98].map((t) => {
        const v = edge + 0.21 * t + 0.11 * fleck();
        return [skin(k + t, v + 0.13 * Math.sin(t * Math.PI)), skin(k + t, v - 0.025)];
      });
      sheet(detail, stroke, (i) => (i === 1 ? tones[5] : tones[4]), id, K.STONE);
    }
    // The underside of a ledge reflects a little of the soil.
    sheet(
      b,
      rows,
      (i, k) =>
        i < 2
          ? '#554b47'
          : i === 2
            ? tones[Math.max(0, course - 1)]
            : i === 6 && Math.sin(k * 1.32 + seed + j) > 0.3
              ? tones[Math.min(5, course + 1)]
              : tone,
      id,
      K.STONE,
    );
  }
  // Scatter the offcuts over one side. The first stays wedged
  // against the foundation, the last is half buried beside it.
  for (let j = 0; j < 7; j++) {
    const a = seed * 1.34 + j * 0.81 + 0.21 * Math.sin(5 * j);
    const u = (0.54 + 0.063 * Math.cos(3 * a)) * Math.sin(a),
      v = 0.43 * Math.cos(a);
    const r = (0.164 + 0.034 * Math.cos(a * 2)) / (1 + 0.22 * j);
    shade(u, v, r * 2.1, 0.95);
    const chip = shale(b, [u, ground(u, v) + 0.021, v], [r * 1.48, 0.59 * r, r], a, pick(b, rock));
    if (j % 2) continue;
    for (let k = 0; k < 3; k++) {
      const x = u * (1.23 + 0.09 * k) + 0.087 * Math.cos(4 * k + a),
        z = v * (1.23 + 0.09 * k) - 0.084 * Math.sin(4 * k + a);
      const size = 0.037 + 0.032 * roll();
      const y = ground(x, z);
      shade(x, z, size * 2.1, 0.95);
      // Flat splinters lie on the slope. One side has broken away
      // to leave a narrow tip and a lighter face along the split.
      const turn = a + k * 2.4;
      const outline = [
        [-1, -0.28],
        [-0.17, -0.72],
        [1.34, 0.07],
        [0.45, 0.6],
        [-0.61, 0.46],
      ];
      outline.push(outline[0]);
      const flake = [1, 0.72, 0].map((r, i) =>
        outline.map(([u, v]) => {
          const dx = r * (u * Math.cos(turn) + v * Math.sin(turn));
          const dz = r * (v * Math.cos(turn) - u * Math.sin(turn));
          return [x + size * dx, y + size * [-0.42, 0.21 + v * 0.25, 0.42][i], z + size * dz];
        }),
      );
      sheet(detail, flake, (i, q) => (i && q === 1 ? tones[3] : tones[i]), chip, K.STONE);
    }
  }
  wildClump(b, [0.395, ground(0.395, 0.328), 0.328], 0.394);
}
function mark(b, p, angle, h, large, ground) {
  moved(b, p, [0, angle, 0], () => {
    const r = large ? (h > 2.5 ? 0.252 : 0.222) : 0.168;
    const weathered = h >= 2.25;
    const shade = weathered ? '#655344' : h > 2.1 ? bark : '#77402b';
    const id = twig(b, [0, -0.13, 0], [0, h, 0], r * 1.214, r, shade, { kind: K.BARK }, 18);
    // A felling cut has a hinge on the far side. A dead top
    // splits along the grain. At the gate the posts were crosscut.
    const sawn = h < 2.1;
    const broken = h > 2.48;
    const n = 18;
    const rim = Array.from({ length: n }, (_, j) => {
      const t = (j * tau) / n;
      const lift = broken
        ? 0.11 + 0.08 * Math.sin(t * 3) + (j === 3 ? 0.31 : j === 12 ? 0.22 : 0.034 * b.rand())
        : sawn
          ? 0.018 + 0.012 * Math.sin(t)
          : 0.076 + 0.065 * Math.cos(t) - 0.042 * Math.abs(Math.sin(t));
      return [Math.cos(t) * r, h + lift, Math.sin(t) * r];
    });
    rim.push(rim[0]);
    const cut = (scale, dip) => rim.map(([x, y, z]) => [x * scale, h + (y - h) * scale + dip, z * scale]);
    sheet(b, [rim.map(([x, , z]) => [x, h - 0.09, z]), rim], () => bark, id, K.BARK);
    sheet(
      b,
      [rim, cut(0.89, 0.003), cut(0.62, 0.004), cut(0.52, 0.006), cut(0.26, 0.008), cut(0, 0.009)],
      (i) => [cedar, heart, '#b77340', heart, '#dd9b57'][i],
      id,
      K.WOOD,
    );
    for (const s of sides) {
      moved(b, [0, 0, 0], [0, s === 1 ? 0 : Math.PI, 0], () => {
        const height = Math.min(1.61, h - 0.45);
        for (const y of weathered ? [0.863, height] : [height]) {
          const c = y > 0.99 ? (large ? 0.32 : 0.27) : 0.137;
          const widths = [0.38, 0.66, 0.74, 0.716, 0.627, 0.329];
          const rows = [-1, -0.766, -0.218, 0.246, 0.78, 1].map((u, i) =>
            [-1, -0.51, 0, 0.51, 1].map((t) => {
              const x = t * widths[i] * r;
              const q = y + u * c + (i === 2 || i === 3 ? 0.054 * t : 0.027 * Math.sin(3.93 * t + i + h));
              const radius = r * (1 + (0.214 * (h - q)) / (h + 0.13));
              return [x, q, Math.sqrt(radius * radius - x * x) + 0.009];
            }),
          );
          sheet(b, rows, (i) => (y < 0.99 ? '#986c45' : i === 2 ? blaze : cream), id, K.PAINT);
          if (y > 0.99) {
            for (const [i, j] of [
              [0, 1],
              [0, 3],
              [1, 2],
              [2, 3],
              [2, 0],
              [3, 1],
              [4, 2],
            ]) {
              const a = rows[i][j],
                tip = rows[i + 1][j];
              const at = (t, dx) => shift(pointBetween(a, tip, t), dx, 0, 0.003);
              sheet(
                b,
                [
                  [at(0.02, 0), at(0.02, 0.004)],
                  [at(0.48, -0.004), at(0.48, 0.009)],
                  [at(0.82, 0.005), at(0.82, 0.006)],
                ],
                () => (i === 2 ? '#ff8045' : '#ce9960'),
                id,
                K.PAINT,
              );
            }
          }
        }
      });
    }
    // Root flares descend along the ground instead of ending in the air.
    for (let i = 0; i < (large ? 6 : 4); i++) {
      const a = i * 2.4 + h * 8;
      const len = 0.55 + 0.31 * b.rand();
      const point = (d, k, lift) => {
        const x = d * Math.sin(a + k),
          z = d * Math.cos(a + k);
        return [x, ground(p[0] + d * Math.sin(a + k + angle), p[2] + d * Math.cos(a + k + angle)) - p[1] + lift, z];
      };
      const top = point(r * 0.65, 0, 0.38 + 0.19 * b.rand());
      const shoulder = point(r * 1.24, 0, 0.14);
      const knee = point(len * 0.68, 0.07, 0.046);
      const idBark = { id, kind: K.BARK };
      twig(b, top, shoulder, r * 0.54, r * 0.44, shade, idBark, 8);
      twig(b, shoulder, knee, r * 0.464, 0.068, shade, idBark, 8);
      twig(b, knee, point(len, 0.13, -0.067), 0.073, 0.031, shade, idBark, 7);
      if (i % 2) twig(b, knee, point(0.93 * len, -0.26, -0.044), 0.05, 0.015, cedar, idBark, 6);
    }
    if (large && !sawn) {
      const side = h > 2.4 ? 1 : -1;
      const end = [0.43 * side, h - 0.16, -0.127];
      timber(b, [0.126 * side, h - 0.413, -0.047], end, 0.076, shade, 1);
      if (broken)
        timber(b, pointBetween([0.126 * side, h - 0.413, -0.047], end, 0.58), [0.47 * side, h - 0.301, -0.24], 0.044, shade, 1);
    }
    // Scales of shield lichen, small and cool in the shade of the roots.
    // The pale lip lies on the same cone as the bark beneath it.
    for (let j = 0; j < (weathered ? 19 : 8); j++) {
      const theta = 0.55 + h * 8 + 2.41 * (j % 3) + 0.39 * Math.sin(j * 7.23);
      const height = 0.287 + (j % 3) * 0.095 + (j % 5) * 0.031;
      const w = 0.017 + 0.034 * (0.5 + 0.5 * Math.cos(j * 7.8));
      const dot = (t, k) => {
        const y = height + k * w * Math.sin(t);
        const rr = r * (1 + (0.214 * (h - y)) / (h + 0.13)) + 0.005 + 0.012 * k;
        const a = theta + (k * w * Math.cos(t)) / rr;
        return [rr * Math.sin(a), y, rr * Math.cos(a)];
      };
      const rows = [0.045, 0.7, 1].map((k) =>
        Array.from({ length: 8 }, (_, i) => dot((i * tau) / 7, k * (1 + 0.15 * Math.cos(i * 17 + j)))),
      );
      sheet(b, rows, (i) => (i ? (j % 3 ? '#a6ad6e' : '#899867') : '#647247'), id, K.LEAF);
    }
    // Strips of bark still curl away below the pale axe cut.
    for (const side of sides) {
      const rows = [0, 0.36, 0.75, 1].map((t) =>
        [-1, 0, 1].map((k) => {
          const a = side * (0.41 + 0.22 * t) + k * (0.12 - 0.053 * t);
          const y = (weathered ? 0.762 : h - 0.76) - t * (side < 0 ? 0.29 : 0.19);
          const radius = r * (1 + (0.214 * (h - y)) / (h + 0.13)) + 0.041 * t * t;
          return [radius * Math.sin(a), y + k * 0.012, radius * Math.cos(a)];
        }),
      );
      sheet(b, rows, (i, j) => (j ? bark : heart), id, K.WOOD);
    }
  });
}
// Thin pinnae open in pairs along a leaning stalk. Share an ink
// line along each frond so the gaps stay legible at walking scale.
function fern(b, p, h) {
  const spin = 2.3 * p[0] - p[2];
  for (let i = 0; i < 6; i++) {
    const id = nextId();
    const a = spin + 2.4 * i;
    const reach = h * (0.53 + b.rand() * 0.41),
      y = h * (0.43 + b.rand() * 0.65);
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const at = (t, k = 0, lift = 0) => {
      const u = k + h * 0.104 * Math.sin(t * 4.9 + i) * t;
      return shift(p, reach * t * ca + u * sa, y * (2.1 * t - (1.21 + 0.17 * Math.sin(a)) * t * t) + lift, reach * t * sa - u * ca);
    };
    rod(b, [at(0, 0, -0.037), at(0.25), at(0.6), at(1)], h * 0.014, green[0], id, K.LEAF, 6, 4);
    for (let j = 0; j < 9; j++) {
      const t = 0.19 + j * 0.088;
      for (const side of sides) {
        const u = t + (side > 0 ? 0.021 : 0);
        const length = side * h * 0.196 * Math.sin(2.86 * u + 0.46);
        const onBlade = (l, w) => at(u + 0.125 * l + w, length * l, h * (0.056 * Math.sin(l * 2.5) - w * w * 7));
        const rows = [0, 0.26, 0.7, 1].map((l) => [-1, 0, 1].map((k) => onBlade(l, k * (0.003 + 0.035 * Math.sin(Math.PI * l)))));
        sheet(b, rows, (_, k) => green[(i + (j > 5 ? 1 : 0) + k) % 4], id, K.LEAF);
      }
    }
  }
}
function bunchberry(b, p, h) {
  const spin = b.rand() * tau;
  const id = nextId();
  const top = shift(p, h * 0.17, h * 0.38, 0);
  twig(b, shift(p, 0, -0.036, 0), top, 0.007, 0.005, '#805638', { id, kind: K.BARK }, 5);
  for (let j = 0; j < 6; j++) {
    const a = spin + (j * tau) / 6 + 0.19 * b.rand();
    const reach = h * (0.41 + b.rand() * 0.45);
    const at = (t, k) => {
      const w = k * reach * 0.253 * Math.sin(Math.PI * t);
      const y = h * (0.138 * Math.sin(Math.PI * t) + 0.063 * Math.abs(k) * Math.sin(Math.PI * t) + 0.19 * t);
      return shift(top, Math.cos(a) * t * reach - w * Math.sin(a), y, Math.sin(a) * t * reach + w * Math.cos(a));
    };
    const rows = [0, 0.2, 0.43, 0.64, 0.82, 1].map((t) => [-1, -0.06, 0.06, 1].map((k) => at(t, k)));
    sheet(b, rows, (i, k) => (k === 1 ? '#b4ad56' : green[(j + k) % 4]), id, K.LEAF);
  }
  if (h < 0.227) return;
  const fruit = shift(top, 0, 0.3 * h, 0);
  twig(b, top, fruit, 0.006, 0.004, '#9b6134', { id, kind: K.BARK }, 5);
  for (let j = 0; j < 8; j++) {
    const a = spin + j * 2.4;
    const d = h * 0.171 * Math.sqrt(j / 8);
    const berry = shift(fruit, d * Math.cos(a), h * 0.119 - j * 0.0043, d * Math.sin(a));
    twig(b, shift(top, 0, h * 0.195, 0), berry, 0.003, 0.002, '#7b5329', { id, kind: K.BARK }, 4);
    oval(b, j % 3 ? '#a62b1c' : '#e1531c', berry, [0.017, 0.021, 0.017], id, [0, a, 0.18], 7);
    oval(b, '#ffb756', shift(berry, -0.006, 0.015, 0.006), [0.005, 0.005, 0.006], id, undefined, 5);
  }
}

function path(b, ground, shade) {
  const id = nextId();
  // Low forks on the uphill side. Taper each exposed root back
  // through the dirt before it reaches the centre of the carry.
  for (const side of sides) {
    const x = side * (1.5 + 0.84 * b.rand());
    const turn = b.rand() * 0.42 + 0.34;
    const point = (u, v, y) => [u, ground(u, v) + y, v];
    const fork = point(x + turn, side * 0.83, 0.041);
    const elbow = point(x + 1.19 * turn, side * 0.62, 0.058);
    const dark = '#654532';
    twig(b, point(x, side * 1.49, -0.105), fork, 0.122, 0.063, dark, { id, kind: K.BARK }, 8);
    twig(b, fork, elbow, 0.064, 0.049, dark, { id, kind: K.BARK }, 8);
    twig(b, elbow, point(x + 1.65 * turn, side * 0.37, 0.003), 0.05, 0.022, cedar, { id, kind: K.BARK }, 6);
    twig(b, fork, point(x + turn * 0.45, side * 0.44, 0.01), 0.042, 0.012, cedar, { id, kind: K.BARK }, 6);
  }
  // Curl up one lip of a shaving while the other catches in the soil.
  // Most chips fall together beside the support being cut.
  for (let j = 0; j < 29; j++) {
    const x = (j % 2 ? -1 : 1) * (1.21 + (b.rand() - 0.5) * 1.5);
    const z = j % 5 ? -0.58 - 0.94 * b.rand() : 0.23 + 0.53 * b.rand();
    const theta = b.rand() * tau;
    const length = 0.09 + 0.16 * b.rand(),
      width = 0.018 + 0.025 * b.rand();
    const curl = 0.019 + 0.028 * b.rand();
    const rows = [0, 0.36, 0.72, 1].map((t) =>
      [-1, 0, 1].map((k) => {
        const along = (t - 0.5) * length;
        const side = (k * (0.21 + 0.79 * Math.sin(t * 3.3)) + t * t * 0.42) * width;
        const u = x + along * Math.cos(theta) - side * Math.sin(theta);
        const v = z + along * Math.sin(theta) + side * Math.cos(theta);
        const soil = 0.052 * (1 - Math.min(1, Math.max(0, (Math.abs(v) - 0.43) * 2.45)));
        return [u, ground(u, v) + soil + curl * t * t + 0.009 * (1 - k * k) - 0.004, v];
      }),
    );
    const shade = j % 3 ? '#835131' : '#bd7937';
    sheet(b, rows, (i, k) => (k && i ? worn : shade), id, K.WOOD);
  }
  // Short pockets of broken moraine, occasional ledges and long
  // gaps of moss. Bury the foot of each stone on its own slope.
  for (const s of sides) {
    for (const centre of [-2.8 + 1.3 * b.rand(), -0.8 + 1.6 * b.rand(), 2.3 + b.rand()]) {
      const z = s * (0.84 + 0.57 * b.rand());
      const count = 3 + Math.floor(b.rand() * 6);
      for (let j = 0; j < count; j++) {
        const a = j * 2.4 + centre,
          l = 0.21 * Math.sqrt(j);
        const u = centre + l * Math.cos(a),
          v = z + 0.66 * l * Math.sin(a);
        const r = (0.244 + 0.15 * b.rand()) / (1 + 0.6 * j);
        shade(u, v, 0.042 + r * 1.77, 0.87);
        const base = ground(u, v) + (Math.abs(v) < 0.76 ? 0.037 : 0.004);
        shale(b, [u, base, v], [r * 1.26, r * 0.39, r * 0.83], a, pick(b, rock));
      }
      if (b.rand() < 0.8) {
        const u = centre + 0.26,
          v = z + s * 0.172;
        shade(u, v, 0.35, 0.76);
        fern(b, [u, ground(u, v), v], 0.21 + b.rand() * 0.27);
      }
    }
  }
}
// Each prop has its own foot on the sloping ground. The pole stays level.
export function wayside(b, ground, stop, shade) {
  const at = (x, z) => [x, ground(x, z), z];
  path(b, ground, shade);
  rest(b, ground, stop, shade);
  for (const marker of [stop.first, stop.last]) {
    if (!marker) continue;
    const [x, z, h] = marker;
    const large = marker === stop.first;
    shade(x, z, large ? 0.83 : 0.68, 0.9);
    shade(x - Math.sign(x) * 0.41, z - Math.sign(z) * 0.26, 0.41, 0.76);
    mark(b, at(x, z), Math.sign(x * -z) * 0.99, h, large, ground);
    fern(b, at(x - Math.sign(x) * 0.41, z - Math.sign(z) * 0.26), large ? 0.532 : 0.468);
  }
  shade(1.594, 1.596, 0.46, 0.76);
  fern(b, at(1.594, 1.596), 0.399);
  for (const [x, z] of [
    [-1.862, -1.611],
    [-3.159, -1.432],
    [2.959, -1.024],
    [0.628, -1.745],
    [-1.262, 0.816],
  ]) {
    const plants = 4 + Math.floor(b.rand() * 6);
    const phase = b.rand() * tau;
    for (let j = 0; j < plants; j++) {
      const a = phase + j * 2.4;
      const u = x + 0.153 * Math.sqrt(j) * Math.cos(a),
        v = z + 0.109 * Math.sqrt(j) * Math.sin(a);
      if (Math.abs(v) < 0.79) continue;
      if (Math.abs(v - RAIL_OFFSET) < 0.65 && Math.abs(Math.abs(u) - stop.halfSpan + 0.51) < 0.49) continue;
      if ([stop.first, stop.last].some((m) => m && Math.hypot(m[0] - u, m[1] - v) < 0.61)) continue;
      const height = j === 0 ? 0.288 : 0.116 + 0.17 * b.rand() - 0.008 * j;
      shade(u, v, 0.115 + height * 0.83, 0.79);
      bunchberry(b, at(u, v), height);
    }
  }
}
