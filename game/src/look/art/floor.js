import { K, rng, nextId, twig, rod, loft, shift, moved, oval, tau, sides, sheet, pointBetween } from './drawing.js';
import { blade } from './plants.js';
import { THIN } from '../b2/geo.js';
import { tea, cedar, honey } from './kit.js';

// Contour the moss as one bed with an irregular, buried edge. Keep the
// colour continuous across the seam so no radial strokes meet in the middle.
function moss(b, x, y, z, size, depth, variant, roots) {
  const id = nextId();
  const seed = 1.7 * variant + 0.67;
  const at = (a, r) => {
    const lobe = Math.sin(3 * a + seed) * 0.097 + Math.cos(5 * a) * 0.062 + Math.sin(8 * a - seed) * 0.044;
    const span = r * (1 + lobe);
    const u = Math.sin(a) * span,
      v = Math.cos(a) * span;
    const tuft = Math.sin(8 * u + 3 * v + seed) * Math.cos(9 * v) * 0.014;
    return [x + size * u, y + 0.049 - 0.032 * r * r + tuft - 0.109 * Math.max(0, (r - 0.82) / 0.18) ** 2, z + depth * v];
  };
  const tones = ['#383f2d', '#536135', '#6e803a', '#889447', '#a4a948'];
  const spans = [1, 0.93, 0.84, 0.69, 0.49, 0.26, 0.001];
  const rows = spans.map((r) => Array.from({ length: 25 }, (_, i) => at((i * tau) / 24, r)));
  const offset = b.p.length;
  sheet(b, rows, tones[1], id, K.LEAF);
  // Stipple the exposed ridges, leave a cool shadow under the tufts.
  for (let i = offset; i < b.p.length; i += 3) {
    const u = b.p[i] - x,
      h = b.p[i + 1] - y,
      v = b.p[i + 2] - z;
    const tip = Math.min(1, Math.max(0, (h + 0.02) * 11));
    const stain = 0.07 * Math.cos(28 * u + 9 * v) + 0.07 * Math.sin(17 * v + 28 * u);
    let light = 1;
    for (const [rx, rz, radius] of roots) {
      const d = ((b.p[i] - rx) ** 2 + (b.p[i + 2] - rz) ** 2) / (radius * radius);
      light *= 1 - 0.58 * Math.exp(-d);
    }
    b.c[i] = (0.137 + 0.376 * tip + stain) * light;
    b.c[i + 1] = (0.202 + 0.391 * tip + 0.7 * stain) * light;
    b.c[i + 2] = (0.145 + 0.083 * tip + 0.32 * stain) * (0.46 + 0.54 * light);
  }
  const r = rng(541 + variant);
  for (let j = 0; j < 22; j++) {
    const a = j * 2.399 + seed;
    const t = 0.24 + r() * 0.6;
    const p = shift(at(a, t), 0, -0.012, 0);
    for (const s of sides) {
      const w = 0.01 + r() * 0.014;
      const q = shift(p, Math.sin(a + 0.48 * s) * 0.049, 0.025 + 0.046 * r(), Math.cos(a + 0.48 * s) * 0.047);
      const mid = shift(pointBetween(p, q, 0.47), 0, 0.012, 0);
      sheet(
        b,
        [
          [p, shift(p, 0.002)],
          [shift(mid, -w * Math.cos(a), 0, w * Math.sin(a)), shift(mid, w * Math.cos(a), 0, -w * Math.sin(a))],
          [q, shift(q, 0.001)],
        ],
        j % 4 ? tones[2 + (j % 3)] : '#b6b25b',
        id,
        K.LEAF,
      );
    }
  }
}
// A rosette of arching fronds. Each leaflet rolls toward the light
// at its base and turns back down along the outer half of the frond.
function fern(b, variant = 0, mid = false) {
  // Small pockets of moss cling to the rhizome. The outer leaves
  // overhang exposed stone and cast their own shadows onto it.
  if (!mid) moss(b, 0, -0.015, -0.026, 0.275, 0.249, variant, [[0, 0, 0.18]]);
  const r = rng(177 + variant * 239);
  const shades = variant
    ? ['#543f29', '#875129', '#ac6833', '#c48c36', '#d9b348', '#e1cc6a']
    : ['#365841', '#44703e', '#5b8639', '#7a9e40', '#9cae4d', '#bfc867'];
  for (let j = 0; j < 8; j++) {
    const angle = j * 2.4 + variant * 0.95 + r() * 0.52;
    const tall = j === 3 || j === 6;
    const span = tall ? 0.29 + 0.12 * r() : 0.5 + 0.266 * r();
    const h = tall ? 0.825 + 0.06 * r() : 0.393 + 0.184 * r();
    const bend = 0.48 + r() * 0.62;
    const stalk = variant ? '#ad893d' : '#93a549';
    moved(b, [0.046 * Math.sin(angle), 0, 0.055 * Math.cos(angle)], [0, angle, 0], () => {
      const at = (t) => [
        0.065 * Math.sin(bend * t * 4),
        h * (1.08 * Math.sin(t * 2.31) - (tall ? 0.15 : 0.49) * t * t * t),
        span * t ** 1.62,
      ];
      const id = nextId();
      if (mid) {
        const cut = [0, 0.19, 0.3, 0.35, 0.48, 0.53, 0.65, 0.71, 0.88, 1];
        sheet(
          b,
          cut.map((t, i) => {
            const p = shift(at(t), 0, t ? 0 : -0.088);
            const w = [0.009, 0.032, 0.115, 0.053, 0.145, 0.065, 0.144, 0.056, 0.085, 0.003][i];
            return [shift(p, -w, 0.016 * Math.sin(t * 5)), shift(p, w, -0.012, 0.018)];
          }),
          (i) => shades[1 + Math.floor(i * 0.44)],
          id,
          K.LEAF,
        );
        return;
      }
      rod(
        b,
        Array.from({ length: 14 }, (_, i) => at(i / 13)),
        0.0075,
        stalk,
        id,
        K.PLAIN,
        13,
        4,
      );
      for (let k = 0; k < 10; k++) {
        const t = 0.135 + k * 0.081;
        const length = 0.033 + 0.134 * Math.sin((t - 0.05) * 3.42);
        const width = (0.012 + 0.022 * Math.sin(Math.PI * t)) * (tall ? 0.8 : 1);
        const shade = Math.min(4, Math.floor(t * 3.12 + (j % 3) * 0.72));
        for (const s of sides) {
          const offsetAngle = Math.sin(2.3 * angle + k * 1.4 + s * 1.75);
          const start = t + (0.013 + 0.006 * offsetAngle) * s;
          const tip = (0.032 * k) / 10 + 0.017 * offsetAngle;
          // The pinnae twist around the stem, exposing the undersides
          // near the turn of the frond. A few old tips curl inward.
          const twist = Math.sin(angle + k * 0.32);
          const roll = 0.82 + 0.26 * twist;
          const baseX = at(start)[0];
          const point = (u, w) => {
            const c = at(start + u * (0.068 + tip) + w * 0.014);
            return shift(c, s * u * length * (0.89 + 0.11 * offsetAngle),
              (0.019 + 0.012 * twist) * Math.sin(u * 3.2) - (0.026 + 0.019 * offsetAngle) * u * u + w * width * (0.23 - 0.59 * twist),
              u * (0.024 + 0.017 * offsetAngle) + w * width * roll + 0.026 * Math.sin(3.14 * u) * twist);
          };
          const offset = b.p.length;
          sheet(
            b,
            [
              [point(0, -0.034), point(0, 0.034)],
              [point(0.24, -0.79), point(0.17, 0.69)],
              [point(0.49, -0.93), point(0.54, 0.88)],
              [point(0.82, -0.39), point(0.86, 0.42)],
              [point(1, -0.028), point(1, 0.028)],
            ],
            shades[Math.min(5, shade + 1)],
            id,
            K.LEAF,
          );
          // The overlap at the rachis stays cool, with pale dry tips.
          for (let n = offset; n < b.p.length; n += 3) {
            const u = Math.min(1, Math.abs(b.t[(n / 3) * 4] - baseX) / length);
            const frost = Math.max(0, (u - 0.74) * 3.7) * (0.76 + 0.24 * twist);
            const rim = Math.sin(k * 2.43 + angle) * 0.055;
            b.c[n] *= 0.47 + 0.59 * u + rim;
            b.c[n + 1] *= 0.63 + 0.38 * u + rim;
            b.c[n + 2] *= 1.28 - 0.32 * u;
            b.c[n] += 0.14 * frost;
            b.c[n + 1] += 0.095 * frost;
            b.c[n + 2] += 0.053 * frost;
          }
        }
      }
      blade(b, id, at(0.927), at(1.034), 0.024, '#c0c360', 0.016);
    });
  }
  if (mid) return;
  // Fiddleheads unrolling beside last year's fronds.
  for (const s of sides) {
    const id = nextId();
    moved(b, [0.086 * s, 0.02, 0.115], [0, 0.351 * s + variant, 0.44 * s], () => {
      const h = s > 0 ? 0.742 : 0.526;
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
      // Even arc-length sampling spends most of the rings on a nearly
      // straight stem. Save them for the tight inner turn of the spiral.
      const green = variant ? '#bc9037' : '#8d9f34';
      rod(b, pts.slice(0, 4), 0.014, green, id, K.LEAF, 8, 5);
      rod(b, pts.slice(3), 0.013, green, id, K.LEAF, 30, 5);
      for (let i = 4; i <= 8; i++) twig(b, pts[i], shift(pts[i], s * 0.018, 0.013, 0.024), 0.013, 0.002, '#acc047', { id }, 3);
    });
  }
}

// Three petals rise above a whorl of veined forest leaves. A folded
// section lets both banks of each petal catch a slightly different light.
function trillium(b, p, h, a, mid, red) {
  const id = nextId();
  const at = (t) => shift(p, h * (0.33 * t * t - 0.18 * t), h * t, -0.054 * Math.sin(t * 3.14));
  const tip = at(1);
  const foot = shift(p, 0, -0.17);
  const joint = mid ? pointBetween(foot, tip, (h * 0.72 + 0.17) / (h + 0.17)) : at(0.72);
  // The outline may be the only drawing on steep banks. Extend the stems
  // below the local slope, keeping the flower centres exactly in place.
  // The canopy shader gives THIN pieces a different wind response. Keep
  // the stem, leaf and vein on the same ink id throughout the transition.
  if (mid) {
    // A slight twist leaves the stalk visible from either side.
    const edge = (q, angle, w) => sides.map(s => shift(q, s * w * Math.cos(angle), 0, s * w * Math.sin(angle)));
    sheet(b, [edge(foot, a - 0.55, 0.013), edge(tip, a + 0.55, 0.009)], '#56703c', id, K.PLAIN);
  } else rod(b, [p, at(0.5), joint, tip], 0.008, '#56703c', id, K.PLAIN, 7, 3);
  const bloom = nextId();
  const pigment = red ? '#ca4844' : '#fff7e9';
  const tilt = h < 0.36 ? 0.81 : 0.71 + 0.08 * Math.sin(a * 4);
  const face = [tilt, a + 0.17, 0.33 * Math.cos(2 * a)];
  for (let j = 0; j < 3; j++) {
    moved(b, joint, [0, a + (j * tau) / 3 + 0.44, 0], () => {
      // Leave the inward-facing leaf to the close drawing.
      if (mid && j === (p[0] > 0 ? 2 : 1)) return;
      const phase = Math.cos(j * 3.9 + 3 * a);
      const length = h * (0.613 + phase * 0.06);
      const cols = red ? ['#496540', '#7f8e3b'] : ['#306348', '#63863f'];
      const point = (u, w) => {
        const arc = (0.116 + phase * 0.031) * Math.sin(u * 3.64);
        const fold = 0.039 * Math.abs(w) + 0.038 * w * Math.cos(4 * u + a);
        return [
          0.056 * phase * u * u + w * h * 0.15,
          h * (arc - (0.179 - 0.109 * phase) * u * u - fold),
          u * length,
        ];
      };
      const offset = b.p.length;
      if (mid) {
        sheet(
          b,
          [
            [point(0, 0), point(0.49, -1)],
            [point(0.56, 1), point(1, 0)],
          ],
          cols[1],
          id,
          K.LEAF,
        );
      } else {
        const spans = [0, 0.13, 0.29, 0.48, 0.66, 0.84, 1];
        const sides = [-1, 0, 1];
        sheet(
          b,
          spans.map((u) => sides.map((s) => point(u, s * (0.009 + Math.sin(u * Math.PI) ** 0.87 * (1.26 - 0.57 * u))))),
          (_, k) => cols[k],
          id,
          K.LEAF,
        );
        sheet(
          b,
          spans.map((t) => [-1, 1].map((s) => shift(point(t, s * 0.031 * (1 - 0.96 * t)), 0, 0.0015))),
          '#b6ca73',
          id,
          K.PLAIN,
        );
      }
      // Wash the blade from its shaded throat to the lit outer rim.
      for (let n = offset; n < b.p.length; n += 3) {
        const t = b.t[(n / 3) * 4 + 2] / length;
        const sun = t * (1.16 + phase * 0.39);
        b.c[n] *= 0.38 + 1.08 * sun;
        b.c[n + 1] *= 0.57 + 0.64 * sun;
        b.c[n + 2] *= 0.99 - 0.39 * t;
      }
    });
    moved(b, tip, face, () =>
      moved(b, [0, 0, 0], [0, (j * tau) / 3, 0], () => {
        const curl = Math.sin(j * 4 + a);
        const length = h * (0.302 + 0.023 * curl);
        const point = (t, s) => {
          const breadth = Math.sin(Math.PI * t) ** 0.72 + 0.015;
          const fold = 0.042 * s * s + curl * s * 0.025;
          const rip = 0.012 * Math.sin(10 * t + s * 3 + a) * Math.abs(s);
          return [
            h * (s * breadth * 0.151 + t * t * curl * 0.036),
            h * (0.077 * Math.sin(t * 2.49) + breadth * (fold + rip) + curl * t * t * 0.028),
            length * t,
          ];
        };
        const start = b.p.length;
        const rows = mid
          ? [[point(0, 0), point(0.51, -1.07)], [point(0.41, 1.03), point(1, 0)]]
          : [0, 0.14, 0.32, 0.52, 0.73, 0.91, 1].map((t) => [-1, -0.34, 0, 0.4, 1].map((s) => point(t, s)));
        sheet(b, rows, pigment, bloom, K.PLAIN);
        // From the honey-coloured throat out to the translucent lip.
        for (let n = start; n < b.p.length; n += 3) {
          const k = (n / 3) * 4;
          const t = b.t[k + 2] / length;
          const edge = Math.abs(b.t[k]) / (0.16 * h);
          const heart = Math.max(0, 1 - 2.1 * t);
          const shade = 0.66 + 0.34 * t + 0.22 * edge;
          b.c[n] = Math.min(1, b.c[n] * (shade + 0.16 * heart));
          b.c[n + 1] *= shade * (1 - 0.46 * heart);
          b.c[n + 2] *= shade * (1 - 0.71 * heart);
        }
      }),
    );
  }
  if (mid) return id;
  moved(b, tip, face, () => {
    // Each anther grows on a pale filament at a slightly different angle.
    for (let j = 0; j < 6; j++) {
      const turn = (j * tau) / 6;
      const height = h * (0.112 + 0.013 * Math.sin(4 * j + a));
      const ring = (t, r) => Array.from({ length: 4 }, (_, k) => {
        const angle = turn + tau * k / 3;
        const span = h * (0.012 + 0.053 * t);
        return [span * Math.sin(turn) + r * Math.cos(angle), height * t, span * Math.cos(turn) + r * Math.sin(angle)];
      });
      sheet(b, [ring(0, 0.002), ring(0.52, 0.003), ring(0.63, 0.007), ring(1, 0.002)],
        (i, k) => i === 0 ? '#f9df87' : k === 0 ? '#a75021' : '#ffb31b', bloom, K.PLAIN);
    }
    oval(b, red ? '#703127' : '#b09d33', [0, h * 0.032, 0], [h * 0.03, h * 0.05, h * 0.03], bloom, undefined, 5);
  });
  return id;
}

// Five fans of ribbons. Young blades stand up in the middle. The older,
// straw-tipped edges roll outward and over, exposing the lighter side.
function sedgeGrass(b, variant) {
  const r = rng(317 + variant);
  const colours = ['#42775b', '#729a44', '#91a84a', '#a8b754', '#d7ad56'];
  for (let j = 0; j < 5; j++) {
    const a = (j * tau) / 5 + 0.44 + variant * 0.53;
    const p = [0.249 * Math.cos(a), 0, 0.188 * Math.sin(a)];
    for (let k = 0; k < 9; k++) {
      const age = (k + r()) / 9;
      const length = 0.133 + 0.126 * age;
      const h = (0.392 - 0.204 * age) * (0.63 + 0.51 * r());
      const w = 0.008 + 0.009 * r();
      const turn = a + k * 2.4 + 0.47 * r();
      const twist = 1.6 * r() - 0.8;
      const stroke = (t, side) => {
        const spread = length * t * (0.19 + 0.81 * t);
        const width = side * w * (1.01 - t * t);
        return shift(p,
          spread * Math.cos(turn) - width * Math.sin(turn + t * twist),
          h * Math.sin((1.32 + 1.38 * age) * t) + width * twist,
          spread * Math.sin(turn) + width * Math.cos(turn + t * twist));
      };
      const offset = b.p.length;
      const colour = colours[Math.floor(2 * age + 2.17 * r() + 0.45 * variant)];
      sheet(b, [0, 0.26, 0.51, 0.76, 1].map(t => sides.map(s => stroke(t, s))), colour, THIN, K.LEAF);
      for (let n = offset; n < b.p.length; n += 3) {
        const rise = b.p[n + 1] / h;
        b.c[n] *= 0.23 + 0.98 * rise;
        b.c[n + 1] *= 0.35 + 0.72 * rise;
      }
    }
    // Tawny spikes at the ends of the longer culms. Each grain shares
    // the stem's wind response even at the tip of the arch.
    if (j % 2) continue;
    const lean = variant ? -0.043 : 0.052;
    const at = t => shift(p,
      0.127 * t * Math.cos(a) + lean * t * t,
      t * (0.442 + 0.078 * Math.cos(3 * a) - 0.072 * t),
      0.108 * t * Math.sin(a));
    sheet(b, [0, 0.46, 0.81, 1].map(t => [at(t), shift(at(t), 0.005, 0, 0.004)]), '#817331', THIN, K.PLAIN);
    for (let k = 0; k < 8; k++) {
      const t = k / 8;
      const root = pointBetween(at(0.81), at(1), t);
      const width = (k % 2 ? -1 : 1) * (0.016 - 0.008 * t);
      const crown = shift(at(0.81 + 0.19 * t + 0.048), width, 0.011, 0.002);
      const middle = pointBetween(root, crown, 0.5);
      sheet(b, [[root, shift(middle, -0.005, 0, -0.004)], [shift(middle, 0.005, 0, 0.004), crown]],
        k % 2 ? '#dfaa3b' : '#b26c2d', THIN, K.LEAF);
    }
  }
}

function flowers(b, variant = 0, mid = false) {
  const stems = variant
    ? [
        [-0.18, 0.44, -0.017, 1.23],
        [0.121, 0.536, -0.1, -0.94],
        [0.016, 0.3, 0.18, 1.98],
      ]
    : [
        [-0.147, 0.542, -0.09, -0.53],
        [0.148, 0.458, 0.086, 0.47],
        [-0.045, 0.32, 0.204, -0.84],
      ];
  if (!mid)
    moss(
      b,
      0.01,
      0.008,
      -0.005,
      0.397,
      0.302,
      variant,
      stems.map(([x, , z]) => [x, z, 0.117]),
    );
  const stalks = stems.map(([x, h, z, a]) => trillium(b, [x, 0, z], h, a, mid, variant === 1 && h > 0.32));
  if (mid) {
    // Four faces per ribbon, with the same buried feet as the stalks.
    for (const [j, [x, , z]] of stems.entries()) {
      const side = Math.sign(x);
      const end = j === 2 ? [0.147 * side, 0.113, 0.398]
        : [0.469 * side, 0.135, j === 1 ? -0.382 : 0.12];
      const foot = [x, -0.17, z];
      const knee = shift(pointBetween(foot, end, 0.28), 0, 0.298 + 0.031 * Math.sin(j * 2.2));
      const start = b.p.length;
      sheet(b, [
        [foot, shift(foot, 0.012 * side, 0, 0.008)],
        [shift(knee, -0.023 * side, -0.031, -0.009), shift(knee, 0.018 * side, 0.022, 0.013)],
        [shift(pointBetween(knee, end, 0.68), 0, 0.025), end],
      ], '#93a849', stalks[j], K.LEAF);
      for (let n = start; n < b.p.length; n += 3) {
        const rise = b.t[(n / 3) * 4 + 1];
        b.c[n] *= 0.64 + rise * 2.8;
        b.c[n + 1] *= 0.72 + rise * 1.6;
      }
    }
    return;
  }
  sedgeGrass(b, variant);
  // Give the bells room beside the faces of the trilliums. The hook
  // at the end of each fine stalk carries the weight of the flower.
  const bells = variant
    ? [[-0.349, 0.294, 0.082], [0.354, 0.32, -0.134], [0.217, 0.256, 0.247], [-0.132, 0.394, -0.268]]
    : [[-0.323, 0.358, 0.119], [0.341, 0.336, -0.113], [0.119, 0.269, 0.238], [0.079, 0.423, -0.271]];
  for (const [j, tip] of bells.entries()) {
    const [x, h, z] = tip;
    const id = nextId();
    const arch = [[0.53, 0], [0.57, 0.55], [0.72, 0.92], [0.89, 1.055], [1, 1]];
    rod(b, arch.map(([r, t]) => [r * x, t * h, r * z]), 0.004, '#61813e', id, K.PLAIN, 12, 3);
    const size = [0.81, 0.92, 0.73, 0.62][j];
    moved(b, tip, [-z * 1.72, 0, x * 1.59], () => {
      const rows = [
        [0, 0.006],
        [0.014, 0.027],
        [0.049, 0.044],
        [0.085, 0.046],
        [0.106, 0.053],
        [0.118, 0.065],
      ];
      // Five ridges brighten from the dark cap to the flared scallops.
      const start = b.p.length;
      sheet(b, rows.map(([y, r], i) => Array.from({ length: 11 }, (_, k) => {
        const a = (tau * k) / 10 + 0.034 * i;
        const lobe = (k % 2 ? -1 : 1) * (i === 5 ? 1 : i === 4 ? 0.39 : 0.13);
        const radius = size * (r + 0.013 * lobe);
        return [Math.cos(a) * radius, -size * (y + lobe * 0.018), Math.sin(a) * radius];
      })), (i, k) => k % 2 ? '#7066ac' : '#716fba', id, K.PLAIN);
      for (let n = start; n < b.p.length; n += 3) {
        const t = -b.t[(n / 3) * 4 + 1] / (0.136 * size);
        b.c[n] *= 0.42 + 2.65 * t ** 3;
        b.c[n + 1] *= 0.55 + 1.95 * t ** 3;
        b.c[n + 2] *= 0.56 + 0.94 * t;
      }
      twig(b, [0, -0.007, 0], [0, -0.145 * size, 0], 0.004, 0.003, '#ffc057', { id }, 3);
    });
  }
}

// The stone has an eroded shoulder and a band of lichen following its grain.
function caps(b) {
  const rock = nextId();
  const row = (h, r) =>
    Array.from({ length: 27 }, (_, i) => {
      const a = (tau * i) / 26,
        reach = r * (1 + 0.073 * Math.sin(3 * a) + 0.042 * Math.cos(7 * a));
      return [-0.213 + 0.33 * reach * Math.sin(a), h + 0.03 * reach * Math.sin(a + 0.56), -0.196 + 0.264 * reach * Math.cos(a)];
    });
  const ledges = [
    [-0.095, 0.88],
    [0.018, 1],
    [0.109, 1.025],
    [0.172, 0.99],
    [0.181, 0.965],
    [0.217, 0.952],
    [0.274, 0.816],
    [0.301, 0.636],
    [0.324, 0.292],
    [0.324, 0.001],
  ];
  sheet(
    b,
    ledges.map(([h, r]) => row(h, r)),
    (i, j) => {
      if (i > 5 && Math.sin(j * 1.335 + 1.2 * i) > 0.51) return i === 6 ? '#758249' : '#99a358';
      return ['#554c47', '#615c5a', '#7c756e', '#b1a18a', '#767674', '#85817a', '#898d80', '#989984', '#a4a593'][i];
    },
    rock,
    K.STONE,
  );
  const stems = [
    [0.226, -0.104, 0.517, -0.218],
    [0.406, 0.136, 0.313, -0.274],
    [-0.01, 0.196, 0.368, 0.193],
    [-0.231, 0.242, 0.228, 0.304],
  ];
  const roots = stems.map(([x, z, h]) => [x, z, h * 0.389]);
  moss(b, 0.045, 0.014, 0.096, 0.579, 0.441, 0, [...roots, [-0.213, -0.196, 0.357], [-0.344, 0.29, 0.095]]);
  // The groundward ends of the needles return into the cushion.
  const r = rng(366);
  for (let i = 0; i < 22; i++) {
    const a = r() * tau,
      d = 0.414 * Math.sqrt(r());
    const root = [0.045 + d * Math.sin(a), 0.031, 0.096 + d * 0.68 * Math.cos(a)];
    for (const s of sides) {
      const t = tau * r() + s * 0.3;
      const end = shift(root, 0.145 * Math.sin(t), 0.002, 0.161 * Math.cos(t));
      sheet(
        b,
        [
          [root, shift(root, 0.003)],
          [shift(pointBetween(root, end, 0.5), -0.003, 0.044), shift(pointBetween(root, end, 0.5), 0.004, 0.044)],
          [end, shift(end, 0.001)],
        ],
        i % 3 ? cedar : honey,
        THIN,
        K.PLAIN,
      );
    }
  }
  const p = [-0.359, 0.031, 0.203],
    q = [-0.54, 0.154, -0.135];
  twig(b, p, q, 0.016, 0.005, tea, { id: THIN });
  for (let i = 0; i < 12; i++) {
    const v = pointBetween(p, q, i / 12);
    for (let j = 0; j < 4; j++) {
      const tip = shift(v, -0.035 + 0.106 * Math.cos(j * 1.57 + i * 0.24), 0.051 + 0.06 * Math.sin(j * 1.57 + i * 0.24), -0.129);
      twig(b, v, tip, 0.008, 0.001, j % 2 ? '#537c4e' : '#345d47', { id: THIN }, 3);
    }
  }
  moved(b, [-0.357, 0.084, 0.294], [1.35, 0.696, 0], () => {
    const cone = nextId();
    twig(b, [0, 0, 0], [0, 0.22, 0], 0.034, 0.024, tea, { id: cone });
    for (let i = 0; i < 6; i++) {
      const width = 0.042 + 0.034 * Math.sin(i * 0.674);
      for (let j = 0; j < 6; j++) {
        const a = ((j + 0.54 * i) * tau) / 6;
        const saddle = (t, s) => [
          (width * t - 0.006 * t * t) * Math.sin(a) + s * 0.034 * Math.cos(a),
          0.032 * i + t * 0.061 - 0.015 * s * s,
          (width * t - 0.006 * t * t) * Math.cos(a) - s * 0.034 * Math.sin(a),
        ];
        sheet(
          b,
          [
            [0, 0.17],
            [0.73, 1],
            [1, 0.54],
          ].map(([t, w]) => [-w, 0, w].map((s) => saddle(t, s))),
          (i) => (i ? '#a36e40' : tea),
          cone,
          K.PLAIN,
        );
      }
    }
  });
  for (const [j, [x, z, h, tilt]] of stems.entries()) {
    moved(b, [x, 0.014, z], [0.11, 0, tilt], () => {
      const offset = b.p.length;
      const w = h * 0.432,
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
      for (let n = offset; n < b.p.length; n += 3) {
        const t = b.t[(n / 3) * 4 + 1] / h;
        const colour = 0.63 + 0.46 * Math.sin(t * 4.3);
        b.c[n] *= colour;
        b.c[n + 1] *= colour;
        b.c[n + 2] *= 0.4 + 0.6 * colour;
      }
      // The folded gills meet the curled lip at the same radial points
      // as the red cap. The flecks sit in its surface, never above it.
      const cap = nextId();
      const dome = (t, a) => {
        const v = Math.sin((t * Math.PI) / 2);
        const q = w * v * (1 + 0.023 * Math.cos(5 * a + j) + 0.016 * Math.sin(3 * a));
        return [q * Math.sin(a), h * (0.712 + 0.316 * Math.cos((t * Math.PI) / 2) + 0.018 * v * Math.sin(a * 3 + j)), q * Math.cos(a)];
      };
      const rim = (t) => Array.from({ length: 29 }, (_, k) => dome(t, (k * tau) / 28));
      const skirt = (v, hh) => rim(1).map(([x, y, z], i) => [x * v, y - h * (hh + 0.019 * (i % 2)), z * v]);
      sheet(
        b,
        [skirt(0.15, 0.011), skirt(0.54, 0.053), skirt(0.87, 0.044), rim(1)],
        (i, k) => (k % 2 ? '#e5c496' : '#fff0c4'),
        id,
        K.PLAIN,
      );
      const start = b.p.length;
      sheet(b, [0.001, 0.21, 0.4, 0.57, 0.72, 0.86, 0.94, 1].map(rim), j % 2 ? '#fa902d' : '#e84c1c', cap, K.PLAIN);
      for (let n = start; n < b.p.length; n += 3) {
        const t = (b.t[(n / 3) * 4 + 1] / h - 0.712) / 0.316;
        const light = 0.51 + 0.66 * t;
        b.c[n] *= light;
        b.c[n + 1] *= light + 0.16 * t;
        b.c[n + 2] *= 0.95 + 0.21 * t;
      }
      for (let k = 0; k < 16; k++) {
        const angle = k * 2.399 + j,
          t = 0.132 + 0.626 * Math.sqrt(r());
        const radius = 0.038 + r() * 0.066;
        const da = radius / Math.sin((t * Math.PI) / 2);
        const dot = (u, v) => shift(dome(t + u * radius * 0.6, angle + v * da), 0, h * 0.006, 0);
        const strip = [
          [1, 0.07],
          [0.39, 0.93],
          [-0.57, 0.73],
          [-1, 0.05],
        ];
        sheet(
          b,
          strip.map(([u, w]) => [dot(u, w), dot(u, -w)]),
          k % 2 ? '#ffebae' : '#ffcb83',
          cap,
          K.PLAIN,
        );
      }
    });
  }
}

// Use the same strokes in the portage shallows and the wide marshes.
// The stem, dark seed head and golden tip meet along *shared* rings.
// Eight triangles per pair of leaves, twenty extra on flowering stems.
export function drawReed(b, x, z, h, rx, rz, seed, head, marsh = false) {
  const roll = rng(1423 + seed);
  const turn = tau * roll();
  const stroke = (t) => [x - h * rz * (t - 0.45), h * t, z + h * rx * (t - 0.45)];
  const foot = marsh ? -0.6 / h : -0.16;
  const tip = marsh ? 1 - 0.2 / h : 0.95;
  const width = marsh ? 0.055 : 0.036;
  if (head) {
    const ring = (t, r, n = 4) =>
      Array.from({ length: n }, (_, j) => {
        const a = turn + (tau * j) / 3;
        return shift(stroke(t), r * width * Math.sin(a), 0, r * width * Math.cos(a));
      });
    const low = tip - 0.18 - 0.064 * roll();
    const base = ring(low, 0.34);
    sheet(b, [ring(foot, 0.54, 3), base.slice(0, 3)], '#a1a453', THIN, K.PLAIN);
    sheet(
      b,
      [base, ring(low + 0.019, 1.1), ring(tip - 0.018, 1), ring(tip, 0.18)],
      (k, j) => (k === 0 ? '#5f3222' : k === 2 ? '#c58849' : j === 1 ? '#995c34' : '#723a22'),
      THIN,
      K.PLAIN,
    );
  }
  // Opposing blades: a tall one and a curling outer one. Turn the
  // blades in different planes so they read all the way around the canoe.
  for (let j = 0; j < 2; j++) {
    const a = turn + 2.4 * j;
    const rise = (j ? 0.32 + roll() * 0.38 : head ? 0.61 + 0.19 * roll() : 1) * tip;
    const d = (0.17 + 0.29 * roll()) * (j ? 1.23 : 0.83);
    const dry = roll() < 0.17;
    const point = (t, s) => {
      const p = stroke(foot + (rise - foot) * t);
      const w = s * width * (1.23 - 0.29 * t) * (1 - 0.96 * t ** 6);
      const r = a + 0.56 * t;
      return shift(p, d * t * t * Math.sin(a) + w * Math.cos(r), -(j ? 0.128 : 0.032) * t ** 6, d * t * t * Math.cos(a) - w * Math.sin(r));
    };
    const offset = b.p.length;
    const rows =
      j && head
        ? [
            [point(0, 0), point(0.57, -1)],
            [point(0.53, 1), point(1, 0)],
          ]
        : [0, 0.645, 1].map((t) => sides.map((s) => point(t, s)));
    sheet(b, rows, dry ? '#d3ac4d' : '#9faa54', THIN, K.LEAF);
    // Run a cool dark glaze from the waterline up to the sunlit edges.
    for (let k = offset; k < b.p.length; k += 3) {
      const u = Math.max(0, Math.min(1, (b.p[k + 1] / h - foot) / (rise - foot)));
      b.c[k] *= 0.18 + 0.92 * u * u;
      b.c[k + 1] *= 0.37 + 0.64 * u;
      b.c[k + 2] *= 0.89 + 0.28 * u;
    }
  }
}

function reeds(b, variant = 0) {
  // Preserve all five placement rolls from the original reed library.
  const random = rng(9000 + 5 * 31 + variant);
  for (let i = 0; i < 10 + variant * 4; i++) {
    const x = (random() - 0.5) * 2.4,
      z = (random() - 0.5) * 1.5,
      h = 1 + random() * 0.75;
    const rx = 0.28 * (random() - 0.5),
      rz = 0.28 * (random() - 0.5) - 0.08;
    drawReed(b, x, z, h, rx, rz, 389 * variant + i, i % 4 === 0);
  }
}

export const floor = { scrub: fern, sedge: flowers, boulder: caps, reed: reeds };
