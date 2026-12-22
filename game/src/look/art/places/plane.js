import { T, K, model, nextId, metal, sides, twig, rod, disc, oval, ring, sheet, moved, tau, shift, pointBetween } from '../drawing.js';
import { THIN } from '../../b2/geo.js';
import { iron, cream, clump, paint, floatplaneStamp } from './woodland.js';

const school = '#f4b324',
  saffron = '#e88d16',
  butter = '#ffe09a',
  signal = '#bc3722',
  maroon = '#782d24';
const glass = '#254752',
  sky = '#78a4a8',
  alloy = '#a5b3ab',
  rubber = '#2b3037';
const series = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
const transform = (p, m) => new T.Vector3(...p).applyMatrix4(m).toArray();
/** @param {T.EulerOrder} [order] */
const rotate = (x, y, z, order = 'XYZ') => new T.Matrix4().makeRotationFromEuler(new T.Euler(x, y, z, order));
function mounted(b, m, draw) {
  const old = b.root;
  b.root = old ? old.clone().multiply(m) : m;
  try {
    draw();
  } finally {
    b.root = old;
  }
}
// Profile the registration on the taper of the cabin. Include J, which
// is absent from the valley stencil. The same die prints the upper wing.
function registration(b, at) {
  const type = ['011100100100011', '111100110100100', '000000111000000', '110101110101110', '101101110101101', '111001001101010'];
  type.forEach((glyph, i) => {
    for (let j = 0; j < 15; j++)
      if (glyph[j] === '1') {
        const x = i * 4 + (j % 3),
          y = 4 - Math.floor(j / 3);
        sheet(
          b,
          [
            [at(x, y), at(x + 1.046, y)],
            [at(x, y + 1.046), at(x + 1.046, y + 1.046)],
          ],
          rubber,
          THIN,
          K.PAINT,
        );
      }
  });
}
function fuselage(b) {
  const id = nextId();
  // Stations run from firewall to tail post. Preserve a broad, nearly
  // vertical cabin side under the wing and round it into the rear cone.
  const body = [
    [-3.65, 2.095, 0.579, 0.607],
    [-3.251, 2.112, 0.644, 0.654],
    [-3.044, 2.18, 0.689, 0.714],
    [-2.571, 2.233, 0.725, 0.812],
    [-1.501, 2.228, 0.72, 0.836],
    [-0.677, 2.225, 0.676, 0.771],
    [0, 2.225, 0.625, 0.702],
    [1.14, 2.32, 0.508, 0.569],
    [2.41, 2.417, 0.368, 0.456],
    [3.49, 2.508, 0.268, 0.338],
    [4.512, 2.568, 0.168, 0.247],
    [5.18, 2.631, 0.083, 0.161],
    [5.29, 2.625, 0.009, 0.025],
  ];
  const frame = (z) => {
    const i = body.findIndex((q) => q[0] >= z);
    if (i <= 0) return body[i === 0 ? 0 : body.length - 1];
    const a = body[i - 1],
      c = body[i];
    return pointBetween(a, c, (z - a[0]) / (c[0] - a[0]));
  };
  const out = (v) => Math.pow(Math.max(0, 1 - Math.abs(v) ** 3), 1 / 3);
  const skin = (s, z, f, extra = 0) => {
    const [, y, w, h] = frame(z);
    const deck = z < -2.6 && z > -3.6 && f > 0 ? Math.max(0.43, 0.439 + 1.06 * (z + 3.057)) : h;
    return [s * (w * out(f) + extra), y + Math.min(deck, h * f), z];
  };
  for (const s of sides) {
    const bands = [-1, -0.964, -0.876, -0.69, -0.45, -0.248, -0.192, -0.031, 0.026, 0.25, 0.55, 0.733, 0.879, 0.96, 1];
    sheet(
      b,
      body.map(([z]) => bands.map((f) => skin(s, z, f))),
      (_, j) => (j < 3 ? butter : j === 5 || j === 7 ? cream : j === 6 ? signal : school),
      id,
      K.PAINT,
    );
    // Pilot and passenger panes, a separate rear quarter light.
    for (const [z0, z1] of [
      [-2.579, -1.685],
      [-1.55, -0.657],
      [-0.491, 0.093],
    ]) {
      const pane = nextId(),
        point = (t, f, d = 0.014) => skin(s, z0 + (z1 - z0) * t, f, d);
      const rows = [0.066, 0.117, 0.376, 0.42, 0.525, 0.747, 0.805];
      sheet(
        b,
        series(6, (t) => rows.map((f) => point(t, f))),
        (_, j) => [rubber, glass, '#43666c', sky, '#486e77', rubber][j],
        pane,
        K.PLAIN,
      );
      for (const t of [0, 1])
        rod(
          b,
          rows.map((f) => point(t, f, 0.028)),
          0.026,
          rubber,
          pane,
        );
      for (const t of [0.17, 0.33])
        rod(b, [point(t, 0.176, 0.03), point(t + 0.093, 0.437, 0.033), point(t + 0.198, 0.683, 0.03)], 0.018, '#b0cdc0', pane);
    }
    for (const z of [-2.642, -1.629, -0.599])
      rod(
        b,
        [-0.761, -0.55, -0.21, 0.032, 0.465, 0.787].map((f) => skin(s, z, f, 0.011)),
        0.014,
        maroon,
        id,
      );
    for (const z of [-2.11, -1.112]) {
      const a = skin(s, z - 0.118, -0.71, 0.019),
        c = skin(s, z + 0.453, -0.71, 0.019);
      twig(b, a, c, 0.017, 0.017, maroon, { id }, 5);
      const p = skin(s, z + 0.31, -0.327, 0.032);
      twig(b, shift(p, 0, 0, -0.109), shift(p, 0, 0, 0.072), 0.029, 0.024, iron, { id, ...metal });
    }
    registration(b, (u, v) => skin(s, s > 0 ? 2.254 - u * 0.087 : 0.251 + u * 0.087, 0.106 + v * 0.139, 0.015));
    twig(b, [s * 0.478, 1.594, -2.232], [s * 0.868, 1.269, -2.232], 0.038, 0.041, iron, { id });
    twig(b, [s * 0.48, 1.591, -1.262], [s * 0.868, 1.269, -1.262], 0.038, 0.041, iron, { id });
    b.box(0.234, 0.057, 1.109, alloy, { id, pos: [s * 0.852, 1.265, -1.736], ...metal });
  }
  // Split windscreen. Fit the lower corners around the engine deck.
  const wind = nextId();
  const screen = (x, t) => [x * (0.613 + 0.05 * t), 2.592 + 0.468 * t - 0.057 * x * x, -3.387 + 0.623 * t + (0.244 - 0.19 * t) * x * x];
  sheet(
    b,
    series(8, (i) => [0, 0.081, 0.475, 0.667, 0.932, 1].map((t) => screen(i * 2 - 1, t))),
    (_, j) => [rubber, glass, '#59848b', sky, rubber][j],
    wind,
    K.PLAIN,
  );
  for (const x of [-1, 0, 1]) twig(b, screen(x, 0), screen(x, 1), 0.036, 0.036, school, { id: wind });
  for (const s of sides)
    sheet(
      b,
      series(6, (t) => [screen(s, t), skin(s, -3.165 + 0.562 * t, 0.41 + 0.391 * t, 0.011)]),
      school,
      id,
      K.PAINT,
    );
  sheet(
    b,
    series(10, (t) => [screen(t * 2 - 1, 0), [(t * 2 - 1) * 0.587, 2.424, -3.559 + 0.064 * (2 * t - 1) ** 2]]),
    school,
    id,
    K.PAINT,
  );
  for (const t of [0, 1])
    rod(
      b,
      series(9, (i) => screen(i * 2 - 1, t)),
      0.036,
      school,
      wind,
    );
}
function cowling(b) {
  const id = nextId();
  const nose = (z, r, tone, h) => disc(b, [0, 2.05, z], r, h, tone, id, undefined, K.PAINT, 24);
  nose(-3.883, 0.687, school, 0.703);
  nose(-3.571, 0.702, maroon, 0.087);
  nose(-3.698, 0.702, cream, 0.082);
  nose(-4.205, 0.684, signal, 0.227);
  ring(b, [0, 2.05, -4.318], 0.607, 0.079, signal, id, undefined, undefined, K.METAL, 24);
  nose(-4.32, 0.564, rubber, 0.041);
  for (let j = 0; j < 9; j++) {
    const a = (tau * j) / 9;
    twig(
      b,
      [0.173 * Math.cos(a), 2.05 + 0.173 * Math.sin(a), -4.359],
      [0.49 * Math.cos(a), 2.05 + 0.49 * Math.sin(a), -4.359],
      0.068,
      0.103,
      '#647074',
      { id, ...metal },
      6,
    );
  }
  for (const s of sides) {
    for (let j = 0; j < 4; j++)
      b.box(0.037, 0.263, 0.044, maroon, { id, pos: [s * 0.679, 2.047, -4.048 + j * 0.079], rot: [0.21, 0, 0], ...metal });
    const a = [s * 0.462, 1.569, -3.74],
      tip = [s * 0.681, 1.399, -3.361];
    twig(b, a, tip, 0.096, 0.079, '#773b27', { id, ...metal });
    twig(b, pointBetween(a, tip, 0.97), pointBetween(a, tip, 1.038), 0.056, 0.054, rubber, { id });
    for (let i = 0; i < 4; i++)
      twig(
        b,
        [s * 0.557, 1.764 + i * 0.059, -3.58],
        [s * (0.655 + i * 0.017), 1.68 + i * 0.069, -2.837 + i * 0.116],
        0.039,
        0.009,
        '#b86025',
        { id },
        5,
      );
  }
  const prop = nextId();
  for (const s of sides) {
    // The lower blade folds back underneath the engine at the ice strike.
    const stations = [
      [0.05, 0.055, 0],
      [0.321, 0.103, 0],
      [0.589, 0.124, 0.008],
      [0.675, 0.119, 0.022],
      [0.943, 0.089, 0.296],
      [1.048, 0.061, 0.387],
      [1.092, 0.009, 0.417],
    ];
    sheet(
      b,
      stations.map(([d, w, bend]) =>
        series(8, (t) => {
          const u = Math.sin(t * tau);
          return [
            s * d * 0.244 + w * u,
            2.05 + d * s - 0.22 * w * u,
            -4.536 + (s > 0 ? 0 : bend) + 0.043 * Math.cos(t * tau) + w * u * s * 0.31,
          ];
        }),
      ),
      (i) => (i > 3 ? school : i === 3 ? signal : rubber),
      prop,
      K.METAL,
    );
  }
  disc(b, [0, 2.05, -4.466], 0.189, 0.302, alloy, prop);
  oval(b, '#a4a8a1', [0, 2.05, -4.612], [0.164, 0.164, 0.197], prop);
  disc(b, [0, 2.05, -4.792], 0.078, 0.032, iron, prop);
}
// Closed wing section with a deep leading edge and a thin trailing seam.
function wing(b) {
  const fractions = [0, 0.034, 0.087, 0.181, 0.32, 0.548, 0.763, 0.981, 1];
  const depth = (t) => Math.sqrt(t) * (1 - t) * 2.71;
  /** @returns {[number,number,number]} */
  const at = (x, t, s = 1) => {
    const r = Math.abs(x) / 7.3,
      u = Math.max(0, (r - 0.867) / 0.133);
    const end = 1 - Math.sqrt(Math.max(0, 1 - u * u));
    return [
      x,
      3.012 + 0.03 * Math.abs(x) + (0.149 - 0.034 * r) * depth(t) * (s > 0 ? 1 : -0.563),
      -2.618 + end * 0.569 + t * (2.107 - 0.157 * r - end * 1.209),
    ];
  };
  const id = nextId();
  for (const s of sides) {
    const spans = [0, 0.62, 1.843, 3.634, 5.16, 5.582, 5.916, 6.193, 6.55, 6.838, 7.129, 7.257, 7.3];
    for (const k of sides)
      sheet(
        b,
        spans.map((x) => fractions.map((t) => at(s * x, t, k))),
        (i, j) => (i >= 8 || i === 5 ? signal : i === 6 ? cream : j === 6 ? '#b67429' : k < 0 ? butter : j < 2 ? '#eca02a' : school),
        id,
        K.PAINT,
      );
    sheet(
      b,
      [-1, 1].map((k) => fractions.map((t) => at(s * 7.3, t, k))),
      signal,
      id,
      K.PAINT,
    );
    rod(
      b,
      spans.slice(1).map((x) => at(s * x, 0.763)),
      0.017,
      maroon,
      id,
      K.PLAIN,
      19,
    );
    for (const x of [0.749, 3.624, 6.35]) twig(b, at(s * x, 0.75), at(s * x, 1), 0.015, 0.016, maroon, { id }, 4);
    oval(b, s > 0 ? '#61894c' : '#a92720', at(7.296 * s, 0.215), [0.093, 0.073, 0.12], id);
    // A little exposed aluminium on the windward edge.
    for (const [x, w, t] of [
      [1.61, 0.35, 0.05],
      [2.98, 0.16, 0.036],
      [4.372, 0.326, 0.085],
      [4.638, 0.073, 0.081],
      [6.29, 0.241, 0.051],
    ]) {
      const spot = (dx, dt) => shift(at(s * (x + dx), t + dt), 0, 0.011);
      sheet(
        b,
        [
          [spot(0, 0), spot(w * 0.39, -0.024), spot(w, 0.009)],
          [spot(0, 0.004), spot(0.27 * w, 0.042), spot(w, 0.011)],
        ],
        alloy,
        id,
        K.METAL,
      );
    }
    const foot = [s * 0.537, 1.611, -1.58],
      head = at(s * 3.434, 0.492, -1);
    b.plank(foot, head, 0.145, 0.117, saffron, { ...paint });
    for (const t of [0, 0.93])
      twig(b, pointBetween(foot, head, t), pointBetween(foot, head, t + 0.07), 0.104, 0.104, iron, { id, ...metal }, 7);
    twig(b, pointBetween(foot, head, 0.52), at(s * 2.047, 0.468, -1), 0.029, 0.027, iron, { id, ...metal });
  }
  registration(b, (u, v) => shift(at(-4.794 + 0.158 * u, 0.625 - 0.075 * v), 0, 0.022));
}
function tail(b) {
  const id = nextId();
  const spans = [0, 0.675, 1.32, 1.64, 1.817, 1.988, 2.097, 2.122];
  for (const s of sides) {
    const station = (x) => [4.018 + 0.229 * x, 5.274 - 0.066 * x - 0.52 * Math.max(0, x - 1.764)];
    const foil = (x, t, k) => {
      const [a, c] = station(x);
      return [s * x, 2.643 + k * (0.061 - 0.01 * x), a + (c - a) * t];
    };
    sheet(
      b,
      spans.map((x) =>
        [
          [0, 0],
          [0.099, 1],
          [0.637, 1],
          [1, 0],
          [0.637, -1],
          [0.099, -1],
          [0, 0],
        ].map(([t, k]) => foil(x, t, k)),
      ),
      (i) => (i >= 4 ? signal : i === 3 ? cream : school),
      id,
      K.PAINT,
    );
    twig(b, foil(0.21, 0.637, 1), foil(1.94, 0.637, 1), 0.014, 0.014, maroon, { id }, 4);
    twig(b, [s * 0.144, 2.404, 3.673], foil(1.61, 0.472, -1), 0.034, 0.029, iron, { id });
  }
  const fin = nextId(),
    rows = [
      [2.633, 3.192, 5.205],
      [2.897, 3.696, 5.294],
      [3.532, 4.049, 5.374],
      [3.631, 4.092, 5.385],
      [3.847, 4.206, 5.41],
      [4.019, 4.316, 5.425],
      [4.221, 4.438, 5.342],
      [4.296, 4.647, 5.136],
    ];
  for (const s of sides) {
    sheet(
      b,
      rows.map(([y, a, c]) =>
        [
          [0, 0],
          [0.083, 1],
          [0.64, 1],
          [0.966, 0.6],
          [1, 0],
        ].map(([t, w]) => [s * w * 0.078, y, a + t * (c - a)]),
      ),
      (i) => (i > 4 || i === 3 ? signal : i === 2 ? cream : school),
      fin,
      K.PAINT,
    );
    rod(
      b,
      rows.map(([y, a, c]) => [s * 0.083, y, a + 0.64 * (c - a)]),
      0.014,
      maroon,
      fin,
    );
  }
  sheet(
    b,
    sides.map((s) => [
      [0, 4.296, 4.647],
      [s * 0.077, 4.296, 4.697],
      [s * 0.077, 4.296, 4.96],
      [0, 4.296, 5.136],
    ]),
    signal,
    fin,
    K.PAINT,
  );
  twig(b, [0, 2.845, 0.051], [0, 3.453, 0.311], 0.042, 0.023, iron, { id });
  twig(b, [0, 3.433, 0.305], [0, 4.241, 4.613], 0.012, 0.012, rubber, { id: THIN }, 4);
}
// The map case is lashed to the unbroken float. Two webbing straps,
// a brass catch and the same little plane that turns up in the log.
function mapCase(b, x) {
  const id = nextId();
  const slab = (dx, y, dz, w, h, d, col) =>
    b.box(w, h, d, col, { id, pos: [x + dx, y, 1.09 + dz], ...metal });
  slab(0, .906, 0, .482, .269, .746, '#90a9a2');
  slab(0, .809, 0, .49, .058, .762, iron);
  slab(0, 1.063, 0, .501, .082, .786, signal);
  slab(0, 1.108, 0, .453, .024, .725, '#d55524');
  for (const k of sides) {
    slab(0, .935, .262 * k, .513, .401, .05, iron);
    slab(-.261, .935, .262 * k, .027, .103, .074, school);
    slab(-.257, .933, .212 * k, .023, .031, .134, cream);
  }
  floatplaneStamp(b, [x, 1.125, 1.09], 0, .373, butter, iron);
  slab(-.263, .98, 0, .035, .122, .094, school);
  slab(-.285, .955, 0, .008, .054, .027, rubber);
}
function floats(b) {
  const sink = rotate(-0.12, 0, -0.3).setPosition(0.35, -0.55, 0.1);
  const decks = [];
  for (const s of sides) {
    const x = 1.35 * s,
      m = s > 0 ? sink : new T.Matrix4(),
      id = nextId();
    mounted(b, m, () => {
      const rows = [
        [-3.95, 0.642, 0.022, 0.017],
        [-3.669, 0.584, 0.21, 0.157],
        [-3.1, 0.449, 0.321, 0.317],
        [-2.36, 0.404, 0.378, 0.364],
        [-1.514, 0.4, 0.393, 0.372],
        [0, 0.39, 0.38, 0.38],
        [0.059, 0.454, 0.376, 0.312],
        [1.672, 0.533, 0.281, 0.216],
        [2.605, 0.607, 0.191, 0.113],
        [3.211, 0.65, 0.069, 0.042],
        [3.245, 0.65, 0.002, 0.004],
      ];
      sheet(
        b,
        rows.map(([z, y, w, h]) =>
          [
            [0, 1],
            [-0.88, 1],
            [-1, 0.78],
            [-1, 0.53],
            [-0.881, -0.597],
            [0, -1.257],
            [0.881, -0.597],
            [1, 0.53],
            [1, 0.78],
            [0.88, 1],
            [0, 1],
          ].map(([u, v]) => [x + w * u, y + h * v, z]),
        ),
        (_, j) => ([0, 9].includes(j) ? '#627878' : [2, 7].includes(j) ? signal : [4, 5].includes(j) ? iron : alloy),
        id,
        K.METAL,
      );
      for (const t of sides)
        rod(
          b,
          rows.map(([z, y, w, h]) => [x + t * w * 0.858, y + h, z]),
          0.027,
          cream,
          id,
          K.METAL,
          22,
        );
      for (const z of [-2.71, -0.671, 1.912]) b.box(0.327, 0.059, 0.317, iron, { id, pos: [x, 0.77, z], ...metal });
      b.box(0.066, 0.411, 0.283, iron, { id, pos: [x, 0.495, 3.194], rot: [-0.24, 0, 0], ...metal });
    });
    for (const z of [-1.8, 0.4]) {
      const deck = transform([x, 0.748, z], m),
        belly = [s * 0.389, 1.638, z];
      if (z < 0) decks.push(deck);
      if (s === 1 && z > 0) {
        twig(b, belly, [0.746, 1.084, z + 0.06], 0.068, 0.052, iron, { id });
        twig(b, deck, shift(deck, -0.237, 0.527, 0.108), 0.068, 0.05, iron, { id });
      } else {
        twig(b, deck, belly, 0.081, 0.067, iron, { id, ...metal });
        twig(b, deck, pointBetween(deck, belly, 0.153), 0.093, 0.091, signal, { id, ...metal });
        if (z < 0) twig(b, deck, [s * 0.367, 1.601, -2.784], 0.044, 0.042, zincTone, { id });
      }
    }
  }
  twig(b, decks[0], decks[1], 0.057, 0.057, iron, { kind: K.METAL });
  twig(b, decks[0], [0.397, 1.572, 0.4], 0.015, 0.015, rubber, { id: THIN });
}
const zincTone = '#7c817a';
export function plane() {
  return model(1961, (b) => {
    // Same local datum, rotation order, angle of impact and snapped
    // starboard leg as WILDS.bush_plane, before the common display turn.
    moved(b, [0, 0, 0], [0, Math.PI - 0.15, 0], () => {
      const impact = rotate(-0.2, 0.15, -0.07, 'YXZ').setPosition(0, 0.15, 0);
      mounted(b, impact, () => {
        fuselage(b);
        cowling(b);
        wing(b);
        tail(b);
        floats(b);
      });
      for (const [x, z, h] of [
        [2.532, -3.983, 0.788],
        [1.932, -2.839, 0.975],
        [2.855, -2.308, 1.181],
        [1.627, 0.229, 1.013],
        [2.31, 2.147, 0.812],
        [-1.845, -2.679, 0.538],
        [-2.531, -3.349, 0.701],
        [-1.736, 2.706, 0.657],
      ]) {
        clump(b, [x, 0, z], h, true);
      }
      // Draw last to preserve the original pattern of reeds around the wing.
      mounted(b, impact, () => mapCase(b, -1.35));
    });
  });
}
