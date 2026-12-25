import {
  T,
  K,
  nextId,
  model,
  half,
  tau,
  sides,
  ink,
  linen,
  leather,
  red,
  gold,
  straw,
  plain,
  twig,
  rod,
  ring,
  disc,
  moved,
  sheet,
  shift,
  leaf,
  oval,
  loft,
} from './drawing.js';

const sea = '#69ab9e',
  teal = '#30695f',
  foam = '#ceead1',
  lidRed = '#c43625',
  seal = '#8d2e25';
/** @returns {[number,number,number]} */
const radial = (angle, r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
const arc = (a, c, n, at) => Array.from({ length: n + 1 }, (_, i) => at(a + ((c - a) * i) / n));

// Fire stone. Keep the shale below the shoulder so the red lid reads from every trail.
export function shale(b, pos, size, turn, col) {
  return b.add(new T.DodecahedronGeometry(1), col, { pos, scale: size, rot: [0.06, turn, -0.07], kind: K.STONE });
}
function stone(b) {
  shale(b, [-0.115, 0.026, -0.095], [0.269, 0.066, 0.165], 0.3, '#706c64');
  shale(b, [-0.199, 0.074, -0.106], [0.133, 0.058, 0.132], -0.12, '#656966');
  moved(b, [-0.19, 0.13, -0.132], [0.055, 0.11, 0.215], () => {
    const slab = shale(b, [0, 0, 0], [0.149, 0.038, 0.112], 0.18, '#8c9186');
    // A spreading patch of lichen, broken where the slab falls away.
    for (const [x, z, r, tone] of [
      [-0.059, 0.014, 0.029, '#808841'], [-0.031, 0.009, 0.017, '#a4a74f'],
      [-0.048, 0.03, 0.016, '#c5bc65'], [-0.069, -0.012, 0.014, '#b4ae56'],
      [-0.041, -0.029, 0.008, '#c5bc65'], [0.044, 0.004, 0.013, '#91953e'],
    ]) {
      oval(b, tone, [x, 0.03, z], [r, 0.009, r * 0.8], slab, undefined, 5);
    }
  });
  for (const [x, z, r] of [
    [-0.171, 0.111, 0.068],
    [-0.283, 0.05, 0.076],
    [-0.231, 0.143, 0.04],
    [-0.12, 0.153, 0.022],
    [0.165, -0.096, 0.079],
    [0.227, -0.06, 0.037],
  ]) {
    const rock = shale(b, [x, r * 0.38, z], [r, 0.6 * r, r * 0.82], x * 11, r > 0.07 ? '#586262' : '#8d8a79');
    if (r > 0.04) {
      oval(b, '#849043', [x, r * 0.78, z], [r * 0.66, 0.011, r * 0.5], rock, undefined, 7);
      oval(b, '#bdaf58', [x + r * 0.2, r * 0.84, z + r * 0.28], [r * 0.27, 0.009, r * 0.21], rock, undefined, 6);
    }
  }
  for (const [x, y, z, k] of [
    [-0.23, 0.061, 0.045, 0.81],
    [0.162, 0.02, -0.049, 0.78],
    [-0.085, 0.002, 0.15, 0.36],
  ]) {
    moved(b, [x, y, z], [0, k - 0.82, 0], () => {
      const id = nextId();
      // Low wintergreen leaves, bent over the pebbles in alternating pairs.
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4, span = i % 2 ? 0.098 : 0.121;
        const height = 0.093 + 0.036 * Math.cos(3 * a);
        const rows = [
          [0, 0, 0.002], [0.42, 0.68, 0.014], [0.71, 1, 0.022], [0.95, 1.04, 0.015], [1, 0.97, 0.002],
        ].map(([t, rise, w]) => [-1, 0, 1].map(s => {
          const x = t * span * Math.sin(a) + w * s * Math.cos(a);
          const z = t * span * Math.cos(a) - w * s * Math.sin(a);
          return [x * k, k * (height * rise + (s === 0 ? w * 0.24 : 0)), z * k];
        }));
        sheet(b, rows, (j, l) => j === 0 ? '#415438' : l ? '#657831' : i % 2 ? '#9caa44' : '#8e973d', id, K.LEAF);
      }
      const chip = nextId();
      if (k > 0.5)
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * tau;
          /** @type {[number,number,number]} */
          const p = [Math.sin(a) * 0.036, k * (0.129 + (i % 3) * 0.009), Math.cos(a) * 0.036];
          twig(b, [0, 0, 0], p, 0.003, 0.002, leather, { id }, 3);
          oval(b, i ? '#c73322' : '#ed6d29', p, [0.014, 0.017, 0.014], chip);
          oval(b, '#ffb35e', shift(p, -0.004, 0.007, 0.0105), [0.003, 0.003, 0.002], chip, undefined, 5);
          // Catch the light on the reverse of the fruit too.
          const fleck = shift(p, -0.005, 0.005, -0.012);
          sheet(b, [[shift(fleck, -0.003), shift(fleck, 0.003)],
            [shift(fleck, -0.002, 0.005, 0.002), shift(fleck, 0.002, 0.005, 0.002)]], '#ffba5c', chip, K.PLAIN);
        }
    });
  }
}
// The back of the roll shows through the opposite wall of green glass.
function reverseNote(b, id) {
  const back = y => arc(2.12, 4.64, 18, a => radial(a, 0.111, y - (a - 3.4) * 0.011));
  sheet(b, [back(0.199), back(0.195), back(0.13), back(0.048), back(0.044)],
    i => ['#a87b4b', '#f0dfaa', '#d3c597', '#957849'][i], id, K.PLAIN);
  // A fresh inner fold at the fore edge, in the shade of the glass.
  sheet(b, [0.198, 0.045].map(y => [4.52, 4.55, 4.62, 4.64].map(a =>
    radial(a, 0.1116, y - (a - 3.4) * 0.011))), (_, j) => ['#c99e65', linen, '#a87b4b'][j], id, K.PLAIN);
  // A little pen-and-wash sketch of the canoe, on the back of the note.
  // The drawing is in millimetres along the paper, tilted with its edge.
  const sketch = (x, y, r = 0.112) => radial(3.62 + x / 111, r, (y - 0.09 * x) / 1000);
  const boat = [
    [-66, 186, 184], [-62, 186, 173], [-51, 179, 158], [-42, 176, 155],
    [-20, 173, 154], [5, 172, 153], [24, 173, 154], [38, 176, 156],
    [46, 177, 160], [55, 181, 173], [58, 185, 183],
  ];
  sheet(b, [0, 0.15, 0.8, 1].map(t => boat.map(([x, rim, keel]) =>
    sketch(x, rim + (keel - rim) * t))), i => ['#492e2d', '#c34529', '#8d3023'][i], id, K.PLAIN);
  for (const [x, y, length] of [[-66, 150, 51], [-11, 149, 57], [-41, 144, 46], [17, 143, 11]]) {
    sheet(b, sides.map(side => [0, 0.35, 0.62, 1].map(t =>
      sketch(x + t * length, y + side * (t === 0 || t === 1 ? 0.2 : 1.3)))), '#446964', id, K.PLAIN);
  }
  // The paddle crosses the near gunwale and dips into its reflection.
  sheet(b, sides.map(side => [
    [23, 189, 2.7], [22, 187, 2.7], [20, 185, 1.4], [6, 170, 1.4],
    [1, 165, 4], [-12, 151, 4.7], [-16, 147, 3], [-17, 146, 0.5],
  ].map(([x, y, w]) => sketch(x - w * side, y + w * side, 0.113))), '#553930', id, K.PLAIN);
}

// Paint the letter through the glass in the same opaque ink pass as the rest of Portage.
// The entire sheet, writing and twine follow the cylinder and share its pen group.
function note(b, id) {
  reverseNote(b, id);
  const p = (a, y, r = 0.111) => radial(a, r, y + 0.012 * a);
  // A second leaf shows below the folded edge. The little turned corner
  // casts an amber triangular shadow over the writing face.
  const edge = (y, r, start = -0.91, end = 0.84) => arc(start, end, 16, (a) => p(a, y, r));
  sheet(b, [edge(0.208, 0.11, -0.94, 0.9), edge(0.037, 0.11, -0.94, 0.9)], '#b57740', id, K.PLAIN);
  sheet(b, [edge(0.195, 0.111, -0.91, 0.87), edge(0.04, 0.111, -0.91, 0.87)], '#efc581', id, K.PLAIN);
  const rows = [
    edge(0.213, 0.112, -0.91, 0.5),
    edge(0.177, 0.112),
    edge(0.131, 0.112),
    edge(0.119, 0.112),
    edge(0.045, 0.112),
  ];
  sheet(b, rows, i => ['#ffe7ae', '#fce7b9', '#e1bd81', '#f6d99b'][i], id, K.PLAIN);
  const fold = (lift, fall) => [
    [p(0.48, 0.213 - fall, lift), p(0.5, 0.213 - fall, lift)],
    [p(0.43, 0.174 - fall, lift + 0.002), p(0.84, 0.177 - fall, lift)],
  ];
  sheet(b, fold(0.114, 0.005), '#ad7845', id, K.PLAIN);
  sheet(b, fold(0.115, 0), '#fff7d7', id, K.PLAIN);
  rod(b, edge(0.045, 0.113), 0.0017, '#ae7644', id, K.PLAIN, 16);
  rod(b, edge(0.213, 0.113, -0.91, 0.5), 0.0017, '#a6723e', id, K.PLAIN, 16);
  twig(b, p(-0.91, 0.045, 0.113), p(-0.91, 0.213, 0.113), 0.002, 0.002, '#94633a', { id });
  // Tom's pen follows the rolled paper. A pressure stroke is wider
  // down the page, with the nib lifted between letters and crossbars.
  const pen = '#443436';
  function write(x, y, scale, strokes) {
    for (const path of strokes) {
      const knots = [];
      for (let i = 0; i < path.length; i += 2) {
        knots.push(new T.Vector3(x + path[i] * scale, y + path[i + 1] * 1.22, 0));
      }
      const line = new T.CatmullRomCurve3(knots).getPoints(knots.length * 2);
      const edges = sides.map(s => line.map((q, i) => {
        const d = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(i - 1, 0)]).normalize();
        const w = s * (0.84 - 0.28 * d.y);
        return p((q.x + w * d.y) / 111, (q.y - w * d.x) / 1000, 0.113);
      }));
      sheet(b, edges, pen, id, K.PLAIN);
    }
  }
  // “Here it is!” from the first note.
  write(-67, 187, 1.77, [
    [3, 11, 1, 0], [0, 5, 8, 6], [10, 12, 8, 5, 7, 0, 12, 2, 14, 5, 11, 5, 10, 1, 13, 0, 17, 4],
    [18, 6, 16, 0, 20, 5, 22, 4, 25, 6, 24, 3, 21, 2, 22, 0, 28, 2],
    [34, 6, 33, 1, 34, 0, 38, 3, 41, 10, 38, 1, 42, 2], [34, 9, 35, 10], [37, 6, 43, 7],
    [48, 6, 47, 1, 48, 0, 54, 6, 55, 4, 54, 0, 51, 0, 56, 2], [48, 9, 49, 10],
    [62, 11, 60, 3], [59, 1, 59, -1],
  ]);
  // “Follow the jars.”
  write(-62, 165, 2.1, [
    [1, 9, 4, 11, 13, 12], [7, 11, 3, 0, 1, 2], [2, 5, 10, 6],
    [15, 5, 12, 5, 10, 1, 13, 0, 15, 4, 14, 6, 18, 4, 22, 12, 20, 11, 17, 1, 19, 0, 26, 11, 25, 12, 22, 1, 24, 0, 29, 5],
    [31, 4, 30, 6, 27, 4, 27, 1, 30, 1, 31, 5, 34, 4, 36, 6, 35, 0, 39, 5, 39, 0, 43, 6, 46, 5],
  ]);
  write(-63, 144, 2.2, [
    [4, 10, 2, 2, 3, 1, 10, 12, 7, 1, 12, 6, 12, 1, 15, 2, 19, 5, 17, 6, 15, 2, 16, 0, 21, 2],
    [0, 6, 6, 7], [27, 6, 24, -4, 21, -5, 22, -3, 29, 3], [27, 9, 28, 10],
    [35, 5, 32, 6, 29, 1, 31, 0, 35, 5, 34, 0, 39, 5, 38, 1, 42, 6, 44, 5, 48, 7, 48, 3, 46, 0, 44, 1, 50, 2],
    [52, 1, 53, 0],
  ]);
  // Tom's initial and flourish.
  for (const stroke of [
    [[0.29, 0.086], [0.35, 0.092], [0.62, 0.09], [0.69, 0.094]],
    [[0.49, 0.09], [0.43, 0.066], [0.46, 0.063], [0.55, 0.068]],
    [[0.27, 0.059], [0.46, 0.06], [0.7, 0.058]],
  ]) {
    rod(b, stroke.map(([a, y]) => p(a, y, 0.113)), 0.0017, pen, id, K.PLAIN, 9, 4);
  }
  for (const y of [0.119, 0.125]) {
    rod(
      b,
      arc(0, tau, 40, (a) => p(a, y + 0.004 * Math.sin(a * 2) - 0.012 * a, 0.115)),
      0.0037,
      red,
      id,
      K.CLOTH,
      46,
    );
  }
  const knot = p(0.105, 0.123, 0.12);
  for (const s of sides)
    rod(
      b,
      [
        knot,
        shift(knot, s * 0.019, 0.009, -s * 0.002),
        shift(knot, s * 0.023, -0.002, -s * 0.003),
        knot,
        shift(knot, s * 0.015, -0.022, -s * 0.003),
      ],
      0.003,
      seal,
      id,
      K.CLOTH,
      17,
    );
  oval(b, lidRed, knot, [0.006, 0.006, 0.005], id);
}
function cap(b) {
  const id = nextId();
  const circle = (r, y, c, h) => disc(b, [0, y, 0], r, h, c, id, [0, 0, 0], K.PAINT, 20);
  // Cork plug, flush inside the rolled lip. The stamped tin button
  // pulls the stopper out in one piece and keeps its berry maker's mark.
  loft(b, '#bf8146', [
    [-0.025, 0.069, 0.069], [0, 0.077, 0.077],
    [0.006, 0.082, 0.082], [0.026, 0.084, 0.084],
  ], { id, kind: K.PLAIN, sides: 20 });
  for (let j = 0; j < 34; j++) {
    const a = j * 2.4, y = 0.008 + (j % 4) * 0.004;
    const pore = (angle, h) => radial(angle, 0.0824 + (h - 0.006) / 10, h);
    const end = a + 0.034 + 0.026 * (j % 3);
    sheet(b, [[pore(a, y - 0.0016), pore(end, y - 0.001)],
      [pore(a, y + 0.0016), pore(end, y + 0.001)]], j % 3 ? '#83512e' : straw, id, K.PLAIN);
  }
  circle(0.094, 0.034, seal, 0.022);
  circle(0.096, 0.036, lidRed, 0.012);
  circle(0.097, 0.033, '#f4a042', 0.003);
  ring(b, [0, 0.045, 0], 0.09, 0.005, red, id, [half, 0, 0], undefined, K.PAINT, 22);
  for (const a of [-2.6, -1.12, 0.63, 2.01]) {
    sheet(b, sides.map(s => [[-0.16, 0.0003], [-0.079, 0.002], [0.07, 0.0014], [0.2, 0.0003]]
      .map(([offset, w]) => radial(a + offset, 0.0966, 0.039 + w * s))), '#ffad5a', id, K.PAINT);
  }
  circle(0.071, 0.0458, linen, 0.002);
  ring(b, [0, 0.0475, 0], 0.063, 0.0019, red, id, [half, 0, 0]);
  for (const s of sides) {
    disc(b, [s * 0.018, 0.048, 0.008], 0.019, 0.002, lidRed, id, [0, 0, 0]);
    // A curved glint on each printed berry follows the lid after opening.
    sheet(b, [0.006, 0.012].map(r => arc(-1.42, -0.22, 4, a =>
      [s * 0.018 + r * Math.sin(a), 0.0495, 0.008 + r * Math.cos(a)])), '#ffa051', id, K.PAINT);
    leaf(b, [0, 0.049, -0.007], [s * 0.033, 0.049, -0.031], 0.01, '#507644', id, 0.008);
  }
}
function jar(open) {
  return model(304, (b) => {
    stone(b);
    moved(b, [0.032, 0.004, 0.065], [0, 0.074, -0.01], () => {
      const id = nextId();
      // Run the same profile over the heel, shoulder and rolled lip, then
      // back down into the neck. The innermost wash sits below the rim.
      const glass = [
        [0.228, 0.072, '#224849'],
        [0.261, 0.074, '#356661'],
        [0.275, 0.077, '#84c7af'],
        [0.281, 0.082, foam],
        [0.282, 0.089, '#a6dfc8'],
        [0.277, 0.094, '#76aba0'],
        [0.269, 0.093, teal],
        [0.265, 0.086, '#91c9ae'],
        [0.254, 0.086, teal],
        [0.249, 0.092, '#b6ddbf'],
        [0.245, 0.09, '#6cb6a8'],
        [0.231, 0.104, '#9acdb1'],
        [0.214, 0.109, sea],
        [0.164, 0.109, '#579a91', true],
        [0.067, 0.109, '#3b7773', true],
        [0.042, 0.109, '#579a91'],
        [0.029, 0.109, '#a5d7b7'],
        [0.024, 0.11, teal],
        [0.011, 0.105, '#366965'],
        [0.002, 0.092],
      ];
      const wall = glass.map(([y, r, , wavy]) => arc(0, tau, 24, a => {
        const ripple = wavy ? Math.sin(a * 3) * 0.012 + Math.cos(a * 5) * 0.006 : 0;
        return radial(a, r, y + ripple);
      }));
      // Reflections from sky, forest and ground break across the curved sides.
      const flank = ['#62a499', '#69b1a3', '#83bfaa', '#90ceb1', '#79c2af', '#5caba4',
        '#48958d', '#4e9b97', '#71b7ac', '#85c6ab', '#75b8aa', '#60a59c'];
      sheet(b, wall, (i, j) => glass[i][2] === sea ? flank[j % flank.length] : glass[i][2], id, K.PLAIN);
      disc(b, [0, 0.228, 0], 0.073, 0.001, '#163737', id, [0, 0, 0], K.PLAIN, 16);
      if (!open) note(b, id);
      // A few broken slivers of reflected sky, carried over the shoulder.
      // Seat the side glints on the actual facets. A circular strip outside
      // the flat glass leaves a hairline of daylight at grazing angles.
      const step = tau / 24;
      const streak = (a, tone, path) => sheet(b, path.map(([y, r, w, shift = 0]) =>
        sides.map(s => {
          const angle = a + shift + s * w;
          if (Math.abs(angle) < 0.94 || Math.abs(angle) > 1.55) return radial(angle, r, y);
          const i = glass.findIndex(([h], i) => i >= 10 && h <= y);
          const [h, radius] = glass[i], [top, above] = glass[i - 1];
          const shell = radius + (above - radius) * (y - h) / (top - h);
          const offset = angle - (Math.floor(angle / step) + 0.5) * step;
          const lift = tone === '#fffde5' ? 0.00058 : 0.00026;
          return radial(angle, shell * Math.cos(step / 2) / Math.cos(offset) + lift, y);
        })), tone, id, K.PLAIN);
      for (const a of [-1.056, 1.156, 2.29, -1.94]) {
        streak(a, '#b5e1cd', [
          [0.242, 0.095, 0.035, -0.06], [0.231, 0.106, 0.087],
          [0.215, 0.1125, 0.105], [0.161, 0.1125, 0.063, 0.032], [0.146, 0.1125, 0.01, 0.026],
        ]);
        streak(a, '#fffde5', [
          [0.223, 0.11, 0.035, -0.02], [0.214, 0.1135, 0.054],
          [0.192, 0.1135, 0.043, 0.019], [0.179, 0.1135, 0.009, 0.026],
        ]);
        streak(a, foam, [[0.097, 0.112, 0.012], [0.077, 0.112, 0.044], [0.058, 0.112, 0.021]]);
        streak(a + 0.19, '#467f78', [[0.165, 0.11, 0.015], [0.093, 0.11, 0.057], [0.044, 0.11, 0.04]]);
      }
      if (open) {
        // With the paper gone the sky is visible across the full width of the glass.
        for (const a of [-0.59, 0.88, 2.95, 4.73]) {
          streak(a, '#a2daca', [
            [0.228, 0.107, 0.024], [0.216, 0.112, 0.101], [0.197, 0.112, 0.126],
            [0.142, 0.112, 0.066, 0.052], [0.086, 0.112, 0.021, 0.068],
          ]);
          streak(a, '#ffffed', [[0.209, 0.113, 0.011], [0.191, 0.113, 0.044], [0.136, 0.113, 0.012, 0.044]]);
          streak(a + 0.1, foam, [[0.08, 0.112, 0.019], [0.069, 0.112, 0.053], [0.058, 0.112, 0.021]]);
        }
      } else {
        streak(-0.78, '#fffde2', [
          [0.201, 0.115, 0.061, 0.059], [0.181, 0.115, 0.045, 0.034], [0.141, 0.115, 0.009],
        ]);
        streak(-0.78, linen, [[0.099, 0.115, 0.019], [0.09, 0.115, 0.041], [0.082, 0.115, 0.018]]);
        moved(b, [0, 0.279, 0], [0, 0.09, 0], () => cap(b));
      }
    });
    if (open) moved(b, [0.244, 0.044, 0.113], [0.28, -0.37, -0.124], () => cap(b));
  });
}
export const finds = { jar };

const tar = '#473637',
  pine = '#c7844a',
  oak = '#8c5434',
  blue = '#3b737b',
  hull = '#e1c799',
  rope = '#dea94c';
function outboard(b) {
  moved(b, [1.801, 0.776, 0], [0, 0, 0.162], () => {
    const id = nextId(),
      iron = '#3c4850',
      alloy = '#758788';
    b.box(0.344, 0.136, 0.248, iron, { id, kind: K.METAL, pos: [-0.108, -0.101, 0] });
    for (const s of sides) {
      b.box(0.091, 0.211, 0.038, alloy, { id, kind: K.METAL, pos: [-0.245, -0.165, 0.129 * s] });
      disc(b, [-0.088, -0.111, 0.135 * s], 0.058, 0.038, '#b5b4a1', id);
      disc(b, [-0.088, -0.111, 0.156 * s], 0.026, 0.042, iron, id);
    }
    b.box(0.143, 0.697, 0.12, alloy, { id, pos: [0.201, -0.376, 0], kind: K.METAL });
    b.box(0.27, 0.034, 0.219, iron, { id, pos: [0.213, -0.637, 0], kind: K.METAL });
    twig(b, [0.095, -0.728, 0], [0.339, -0.728, 0], 0.066, 0.054, iron, { id, kind: K.METAL });
    for (let j = 0; j < 3; j++) {
      const a = (tau * j) / 3;
      leaf(b, [0.319, -0.728, 0], [0.363, -0.728 + 0.167 * Math.cos(a), 0.154 * Math.sin(a)], 0.061, alloy, id, 0.027);
    }
    /** @returns {[number,number,number,number,number]} */
    const base = (y, w, d) => [y, w, d, 0, 0.085];
    const shroud = loft(
      b,
      '#b33928',
      [
        base(-0.049, 0.223, 0.127),
        base(0.036, 0.303, 0.172),
        base(0.286, 0.301, 0.16),
        base(0.362, 0.261, 0.147),
        base(0.396, 0.161, 0.086),
      ],
      { kind: K.PAINT },
    );
    loft(b, linen, [base(0.063, 0.306, 0.177), base(0.146, 0.305, 0.174)], { kind: K.PAINT, id: shroud });
    loft(b, iron, [base(-0.083, 0.193, 0.123), base(-0.016, 0.26, 0.156), base(0.008, 0.271, 0.157)], { kind: K.METAL, id: shroud });
    for (const s of sides) {
      disc(b, [0.086, 0.113, s * 0.176], 0.073, 0.015, iron, shroud);
      disc(b, [0.086, 0.113, s * 0.186], 0.041, 0.016, gold, shroud);
      for (let j = 0; j < 3; j++)
        b.box(0.02, 0.078, 0.019, seal, {
          pos: [0.173 + j * 0.037, 0.22, s * (0.149 - j * 0.01)],
          id: shroud,
          rot: [0, 0, -0.355],
          ...plain,
        });
    }
    b.cyl(0.057, 0.076, 0.031, iron, { pos: [0.108, 0.403, 0], id: shroud, kind: K.METAL });
    twig(b, [-0.025, 0.013, 0.079], [-0.568, 0.133, 0.214], 0.024, 0.031, alloy, { id });
    twig(b, [-0.568, 0.133, 0.214], [-0.789, 0.182, 0.272], 0.039, 0.042, iron, { id });
  });
}

function wreck(stripped) {
  return model(945, (b) =>
    moved(b, [-0.052, 0.111, 0], [0.201, 0, -0.041], () => {
      // The missing planks reveal a row of knees. Both states share the same broken timbers.
      const path = [
        [-2.031, 0.031, 0.287],
        [-1.803, 0.247, 0.178],
        [-1.471, 0.497, 0.103],
        [-1.068, 0.711, 0.038],
        [-0.616, 0.835, 0.007],
        [-0.124, 0.881, 0],
        [0.359, 0.886, 0.007],
        [0.866, 0.829, 0.021],
        [1.32, 0.741, 0.044],
        [1.612, 0.673, 0.052],
      ];
      const skin = (s, i, row, offset = 0) => {
        const [x, w, up] = path[i];
        const [t, y] = [
          [0.047, 0],
          [0.516, 0.049],
          [0.757, 0.163],
          [0.886, 0.328],
          [0.957, 0.528],
          [1, 0.729],
        ][row];
        return [x + (i ? 0 : 0.286 * (1 - t)), up + y, s * (t * w + offset)];
      };
      const ribs = nextId();
      rod(
        b,
        path.map((_, i) => skin(0, i, 0)),
        0.081,
        tar,
        ribs,
        K.WOOD,
        15,
        6,
      );
      for (const s of sides) {
        for (let i = 1; i < path.length; i++) {
          const rib = Array.from({ length: 6 }, (_, j) => skin(s, i, j, -0.048));
          if (s === 1 && (i === 3 || i === 5)) rib.pop();
          rod(b, rib, 0.048, oak, ribs, K.WOOD, 10, 5);
        }
        for (let j = 0; j < 5; j++) {
          const paint = [tar, '#a65739', blue, hull, blue][j];
          const planks =
            s < 0 || j < 2
              ? [[0, 9]]
              : j === 2
                ? [
                    [0, 4],
                    [5, 9],
                  ]
                : j === 3
                  ? [
                      [0, 3],
                      [6, 9],
                    ]
                  : [
                      [0, 2],
                      [7, 9],
                    ];
          for (const [from, to] of planks) {
            const id = nextId();
            const edge = (row, off) => path.slice(from, to + 1).map((_, i) => skin(s, from + i, row, off));
            const low = edge(j, 0.018),
              high = edge(j + 1, 0.018),
              back = edge(j + 1, -0.005);
            sheet(b, [low, high], paint, id, K.PAINT);
            sheet(b, [high, back], pine, id, K.WOOD);
            sheet(b, [back, edge(j, -0.006)], j > 2 ? '#b18456' : '#77492d', id, K.WOOD);
            if (j === 4) {
              rod(b, high, 0.038, oak, ribs, K.WOOD, high.length * 2, 6);
              rod(b, back, 0.026, straw, ribs, K.WOOD, high.length * 2, 6);
            }
            if (j === 3) {
              const line = low.map((p, k) => p.map((v, r) => v * 0.77 + high[k][r] * 0.23 + (r === 2 ? s * 0.005 : 0)));
              rod(b, line, 0.013, red, id, K.PAINT, line.length * 2);
            }
            if (j > 1)
              for (let k = 1; k < low.length; k++) {
                const p = shift(low[k], 0, 0.104, s * 0.018);
                oval(b, tar, p, [0.014, 0.014, 0.014], id, undefined, 5);
                if ((k + j) % 2 === 0) {
                  const q = shift(low[k - 1], 0, 0.12, s * 0.021);
                  twig(b, p, q, 0.006, 0.004, '#bb8658', { id }, 4);
                }
              }
          }
        }
      }
      const rear = nextId();
      for (let j = 0; j < 4; j++)
        b.box(0.08, 0.169, 0.87 + 0.126 * j, j % 2 ? '#d4b57b' : hull, { id: rear, pos: [1.589, 0.18 + j * 0.164, 0], kind: K.PAINT });
      b.box(0.123, 0.069, 1.395, oak, { pos: [1.589, 0.782, 0], id: rear, kind: K.WOOD });
      twig(b, [-1.746, 0.241, 0], [-2.061, 1.104, 0], 0.073, 0.057, oak, { kind: K.WOOD });
      const bow = nextId();
      ring(b, [-2.074, 0.825, 0.003], 0.067, 0.017, ink, bow);
      for (const [x, y, z, roll, turn, length] of [
        [-0.378, 0.355, 0.644, 1.383, 0.655, 1.283],
        [-0.298, 0.173, 0.153, 1.106, -0.094, 1.697],
        [0.331, 0.281, 0.636, 0.875, -0.213, 1.346],
      ]) {
        b.box(length, 0.162, 0.061, '#af7549', { pos: [x, y, z], rot: [roll, turn, -0.212], kind: K.DRIFT });
      }
      b.box(0.274, 0.093, 1.166, pine, { pos: [-1.103, 0.518, 0], kind: K.WOOD });
      if (!stripped) {
        outboard(b);
        const seat = nextId();
        b.box(0.492, 0.088, 1.479, pine, { pos: [0.798, 0.581, 0], id: seat, kind: K.WOOD });
        for (const s of sides) for (const x of [0.623, 0.962]) disc(b, [x, 0.628, s * 0.656], 0.027, 0.021, ink, seat, [0, 0, 0]);
        const ropeId = nextId();
        for (let j = 0; j < 5; j++) {
          ring(
            b,
            [0.778 + 0.009 * j, 0.659 + 0.046 * j, 0.416],
            0.232,
            0.034,
            j % 2 ? straw : rope,
            ropeId,
            [half, 0.013 * j, 0.082 * j],
            [1, 1.19, 1],
            K.ROPE,
            16,
          );
        }
        rod(
          b,
          [
            [0.663, 0.838, 0.66],
            [0.689, 0.845, 0.89],
            [0.733, 0.547, 0.984],
            [0.647, 0.192, 1.091],
            [0.362, 0.173, 1.146],
            [0.25, 0.244, 1.401],
          ],
          0.032,
          rope,
          ropeId,
          K.ROPE,
          24,
        );
        moved(b, [-1.081, 0.559, 0.16], [0, 0.16, 0], () => {
          const id = b.box(0.303, 0.396, 0.417, '#d68531', { pos: [0, 0.206, 0], kind: K.PAINT });
          b.box(0.304, 0.087, 0.418, '#efb94c', { pos: [0, 0.361, 0], kind: K.PAINT, id });
          b.box(0.23, 0.112, 0.026, ink, { pos: [-0.012, 0.172, 0.209], id, kind: K.PAINT });
          for (const s of sides) twig(b, [-0.026, 0.377, s * 0.124], [-0.026, 0.478, s * 0.098], 0.02, 0.019, tar, { id });
          twig(b, [-0.026, 0.478, -0.103], [-0.026, 0.478, 0.103], 0.023, 0.023, tar, { id });
        });
      }
    }),
  );
}
finds.wreck = wreck;
