import {
  K,
  T,
  nextId,
  model,
  half,
  tau,
  sides,
  ink,
  straw,
  gold,
  leather,
  metal,
  twig,
  rod,
  ring,
  disc,
  stud,
  loft,
  oval,
  sheet,
  moved,
} from '../drawing.js';
import { shale } from '../finds.js';

const coal = '#332c32',
  iron = '#38444b',
  steel = '#6b8185',
  edge = '#a4b6b0',
  oak = '#93512e',
  dry = '#d59349',
  deep = '#573527';
const wood = { kind: K.WOOD },
  range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
function frame(b) {
  const y = (z) => 2.478 + z * 0.149;
  for (const s of sides) {
    const z = s * 1.523;
    b.box(3.89, 0.169, 0.151, deep, { pos: [0, y(z) - 0.161, z], ...wood });
    for (const side of sides) {
      const x = side * 1.754;
      const h = y(z) - 0.165,
        post = b.box(0.174, h + 0.16, 0.186, oak, { pos: [x, (h - 0.16) / 2, z], ...wood });
      for (const k of [0.159, h - 0.379, h - 0.107]) {
        b.box(0.206, k < 0.2 ? 0.318 : 0.092, 0.214, iron, { pos: [x, k, z], id: post, ...metal });
        b.bolt(x, k, z + s * 0.116, ink, 0.019, 'z');
      }
      b.plank([x, h - 0.534, z], [x - side * 0.517, h, z], 0.124, 0.112, oak, { id: post, ...wood });
      twig(b, [x, h - 0.534, z], [x, h - 0.03 - s * 0.089, z - s * 0.598], 0.089, 0.087, oak, { id: post, ...wood }, 5);
    }
  }
  moved(b, [0, y(0), 0], [-0.148, 0, 0], () => {
    for (const x of [-1.754, -0.739, 0.834, 1.754]) b.box(0.139, 0.158, 3.873, deep, { pos: [x, -0.073, 0], ...wood });
    for (const s of sides) b.box(4.316, 0.155, 0.113, '#713328', { pos: [0, -0.029, s * 1.965], ...wood });
    for (let j = 0; j < 11; j++) {
      const x = 0.38 * (j - 5),
        id = nextId();
      b.box(0.379, 0.057, 4.029, ['#7d8f89', '#70847f', '#7d8e8b', '#738486'][j % 4], { pos: [x, 0.031, 0], id, axis: 2, ...metal });
      b.box(0.036, 0.086, 4.04, '#475956', { pos: [x + 0.174, 0.067, 0], id, ...metal });
      for (const s of sides) {
        b.bolt(x + 0.174, 0.112, s * 1.527, ink, 0.014);
        if ((j + s) % 3 === 0) {
          const z = s * 1.864;
          sheet(
            b,
            [
              [
                [x - 0.116, 0.061, z],
                [x + 0.083, 0.061, z - 0.18 * s],
              ],
              [
                [x - 0.148, 0.062, s * 2.006],
                [x + 0.091, 0.062, s * 2.01],
              ],
            ],
            '#974632',
            id,
            K.METAL,
          );
        }
      }
    }
  });
}

// A clipped-corner section keeps highlights on the folds of the smoke hood
// and carries the same profile down the waist and foot of the anvil.
function forged(b, sections, tone, id = nextId()) {
  const rows = sections.map(([y, w, d, k, x = 0]) =>
    [
      [-w, d - k],
      [-w + k, d],
      [w - k, d],
      [w, d - k],
      [w, k - d],
      [w - k, -d],
      [k - w, -d],
      [-w, k - d],
      [-w, d - k],
    ].map(([u, v]) => [x + u, y, v]),
  );
  for (let j = 0; j < 8; j++)
    sheet(
      b,
      rows.map((row) => [row[j], row[j + 1]]),
      tone,
      id,
      K.METAL,
    );
  for (const row of [rows[0], rows[rows.length - 1]]) sheet(b, [row, row.map(() => row[0])], tone, id, K.METAL);
  return id;
}

function chimney(b) {
  moved(b, [-0.015, 0, -1.096], [0, 0, 0], () => {
    b.box(0.725, 2.205, 0.698, '#5b5150', { pos: [0, 2.94, 0], kind: K.STONE });
    for (let j = 0; j < 10; j++) {
      const y = 1.991 + j * 0.221;
      for (const s of sides) {
        const x = s * 0.193 + (j % 2 ? 0.051 : -0.051);
        const width = 0.378 - s * (j % 2 ? 0.103 : -0.103);
        b.box(width, 0.215, 0.756, ['#854238', '#9a5038', '#995e44', '#733d33'][j > 7 ? 3 : (j + (s === 1 ? 1 : 0)) % 3], {
          pos: [x, y, 0],
          kind: K.STONE,
        });
      }
    }
    for (const [y, k] of [
      [2.435, 1.134],
      [3.86, 0.881],
      [4.103, 0.991],
    ]) {
      b.box(k, 0.112, k, y < 3 ? iron : '#564c46', { pos: [0, y, 0], rot: [y < 3 ? -0.148 : 0, 0, 0], kind: y < 3 ? K.METAL : K.STONE });
    }
    b.box(0.682, 0.018, 0.668, ink, { pos: [0, 4.166, 0] });
    // A blackened lip around the flue, rust and soot running down the courses.
    for (const s of sides) {
      b.box(0.085, 0.133, 0.816, coal, { pos: [s * 0.359, 4.18, 0], ...metal });
      b.box(0.776, 0.131, 0.078, coal, { pos: [0, 4.18, s * 0.359], ...metal });
      for (let i = 0; i < 7; i++) {
        const x = b.rand() * 0.667 - 0.319,
          h = 0.136 + b.rand() * 0.362;
        twig(b, [x, 4.089, s * 0.38], [x + 0.035, 4.092 - h, s * 0.379], 0.046, 0.003, '#483934', { id: nextId() }, 4);
      }
    }
  });
}
function fire(b) {
  const glow = { flat: true, glow: 0.87, kind: K.PLAIN };
  const cinder = new T.DodecahedronGeometry(1);
  b.box(1.414, 0.073, 0.694, '#fa5823', { pos: [0, 0.844, 0.091], ...glow });
  for (let i = 0; i < 45; i++) {
    const x = 0.157 * ((i % 9) - 4),
      z = 0.142 * (Math.floor(i / 9) - 2) + 0.093;
    const y = 0.891 + 0.043 * b.rand() + 0.123 * (1 - Math.abs(x * 1.4));
    b.add(cinder, [coal, '#6b2820', '#e6401d', '#ff971f', '#413132'][i % 5], {
      pos: [x, y, z],
      scale: [0.135, 0.101, 0.115],
      rot: [0, b.rand() * tau, 0.089],
      flat: true,
      kind: K.PLAIN,
      glow: i % 5 === 2 || i % 5 === 3 ? 0.73 : 0.16,
    });
  }
  for (let j = -3; j <= 3; j++) {
    const x = 0.164 * j,
      h = 0.209 + 0.326 * b.rand(),
      z = 0.151 - 0.039 * (j % 3),
      id = nextId();
    const lean = 0.124 * Math.sin(j * 2.1);
    const flame = (r, k, dye, offset) => {
      const rows = [
        [0, 0.071, 0.032],
        [0.16, 0.125, 0],
        [0.417, 0.086, 0.044],
        [0.704, 0.041, 0.007],
        [1, 0.003, -0.056],
      ];
      const pts = rows.map(([t, w, dx]) =>
        range(
          9,
          (a) =>
            new T.Vector3(x + dx + lean * t * t + w * r * Math.cos(a * tau), 0.958 + t * h * k, z + w * r * Math.sin(a * tau) + offset),
        ),
      );
      const start = b.i.length;
      b.grid(
        pts,
        () => dye,
        () => id,
        { kind: K.PLAIN },
      );
      for (let i = start + 1; i < b.i.length; i += 4) b.i[i] = 0.95;
    };
    flame(1, 1, '#fb5c1f', 0);
    flame(0.76, 0.801, '#ffb422', 0.062);
    flame(0.47, 0.521, '#ffed87', 0.107);
  }
}
function hearth(b) {
  moved(b, [0, 0, -0.857], [0, 0, 0], () => {
    b.box(1.73, 0.805, 1.221, '#524846', { pos: [0, 0.398, 0], kind: K.STONE });
    const greys = ['#8d8479', '#786962', '#9c8e7d', '#766d69'];
    for (let j = 0; j < 3; j++) {
      const n = j % 2 ? 4 : 3;
      for (let k = 0; k < n; k++) {
        const x = 1.82 * ((k + 0.5) / n - 0.5);
        b.box(1.82 / n - 0.011, 0.257, 1.24 + 0.051 * b.rand(), greys[(k + 2 * j) % 4], {
          pos: [x, 0.136 + j * 0.264, 0],
          rot: [0, 0.011 * (k - 1), -0.012 + 0.024 * b.rand()],
          kind: K.STONE,
        });
      }
    }
    b.box(1.723, 0.091, 1.164, iron, { pos: [0, 0.794, 0], ...metal });
    b.box(1.733, 0.893, 0.231, '#393335', { pos: [0, 1.274, -0.503], kind: K.STONE });
    for (let j = 0; j < 4; j++) {
      for (const s of sides) {
        b.box(0.263, 0.212, 1.003, j % 2 ? '#764b3e' : '#563b36', { pos: [s * 0.765, 0.94 + j * 0.218, -0.087], kind: K.STONE });
        b.box(0.273, 0.213, 0.242, j % 2 ? '#ab6144' : '#a04d35', { pos: [s * 0.765, 0.94 + j * 0.218, 0.383], kind: K.STONE });
        b.box(0.439, 0.209, 0.129, '#54443e', { pos: [s * 0.562, 0.94 + j * 0.218, -0.629], kind: K.STONE });
      }
    }
    for (const s of sides)
      for (let j = 0; j < 5; j++) {
        const x = s * (0.653 + 0.034 * j);
        twig(b, [x, 1.682, 0.501], [x + 0.008, 1.352 + 0.224 * b.rand(), 0.503], 0.045, 0.001, '#623528', { id: nextId() }, 5);
      }
    fire(b);
    const hood = forged(
      b,
      [
        [1.663, 1.011, 0.725, 0.094],
        [1.791, 0.981, 0.691, 0.081],
        [2.178, 0.492, 0.445, 0.077],
        [2.287, 0.458, 0.439, 0.047],
      ],
      '#454b49',
    );
    b.box(2.044, 0.121, 1.522, iron, { pos: [0, 1.69, 0], id: hood, ...metal });
    b.box(2.059, 0.03, 1.536, '#a45d34', { pos: [0, 1.735, 0], id: hood, ...metal });
    for (let j = -4; j <= 4; j++) stud(b, [j * 0.214, 1.689, 0.763], 0.022, hood, '#c59056');
    for (const s of sides) twig(b, [s * 0.831, 1.772, 0.693], [s * 0.35, 2.205, 0.445], 0.029, 0.027, iron, { id: hood, ...metal });
    // Ash door with louvres below the coals.
    const id = b.box(0.846, 0.452, 0.071, iron, { pos: [0, 0.369, 0.662], ...metal });
    for (let j = 0; j < 4; j++) b.box(0.581, 0.044, 0.029, ink, { pos: [0, 0.252 + j * 0.077, 0.703], id });
    for (const s of sides) for (const y of [0.241, 0.518]) stud(b, [s * 0.355, y, 0.706], 0.023, id, steel);
  });
  chimney(b);
}

function anvil(b) {
  moved(b, [-0.179, 0, 1.039], [0, 0.167, 0], () => {
    const id = loft(
      b,
      '#784127',
      [
        [0, 0.391, 0.382],
        [0.158, 0.351, 0.336],
        [0.541, 0.326, 0.307],
      ],
      { sides: 11, kind: K.BARK },
    );
    disc(b, [0, 0.55, 0], 0.309, 0.026, dry, id, [0, 0, 0], K.WOOD);
    for (const y of [0.139, 0.449]) ring(b, [0, y, 0], y < 0.2 ? 0.346 : 0.321, 0.022, iron, id, [half, 0, 0], undefined, K.METAL, 12);
    forged(
      b,
      [
        [0.563, 0.255, 0.166, 0.03],
        [0.633, 0.247, 0.172, 0.038],
        [0.714, 0.138, 0.093, 0.029],
        [0.779, 0.121, 0.076, 0.021],
        [0.851, 0.182, 0.104, 0.034],
        [0.899, 0.304, 0.12, 0.022, 0.046],
        [0.969, 0.321, 0.127, 0.012, 0.059],
      ],
      iron,
    );
    forged(
      b,
      [
        [0.948, 0.326, 0.129, 0.019, 0.061],
        [1.014, 0.326, 0.129, 0.017, 0.061],
      ],
      steel,
    );
    b.box(0.657, 0.022, 0.258, edge, { pos: [0.06, 1.019, 0], ...metal });
    b.box(0.065, 0.006, 0.069, ink, { pos: [0.311, 1.033, 0] });
    twig(b, [-0.245, 0.939, 0], [-0.429, 0.95, 0], 0.104, 0.078, steel, metal, 10);
    twig(b, [-0.421, 0.949, 0], [-0.692, 0.991, 0], 0.079, 0.017, steel, metal, 10);
    twig(b, [-0.258, 1.018, 0], [-0.651, 1.011, 0], 0.018, 0.01, edge, metal);
    for (const s of sides) b.bolt(s * 0.212, 0.649, 0.116, ink, 0.025);
    // A short chain round the block.
    for (let j = 0; j < 18; j++) {
      const a = (tau * j) / 18;
      ring(
        b,
        [0.341 * Math.sin(a), 0.298 - 0.047 * Math.cos(a * 2), 0.341 * Math.cos(a)],
        0.052,
        0.012,
        j % 2 ? coal : steel,
        id,
        [0, a, 0.21],
        [1.335, j % 2 ? 0.76 : 0.402, 1],
        K.METAL,
        9,
      );
    }
  });
}
function bellows(b) {
  moved(b, [0.629, 0.964, -0.528], [0, -0.268, 0], () => {
    // Hinged cheek boards in plan, with leather gussets pinned at each fold.
    const id = nextId();
    const shape = [
      [0.231, 0],
      [0.293, 0.108],
      [0.733, 0.346],
      [0.986, 0.381],
      [1.184, 0.282],
      [1.261, 0.122],
      [1.261, -0.127],
      [1.184, -0.282],
      [0.986, -0.381],
      [0.733, -0.346],
      [0.293, -0.108],
      [0.231, 0],
    ];
    const row = (t, k) => shape.map(([x, z]) => [x, t * (0.018 + 0.214 * x), z * k]);
    for (const s of sides) {
      const edgeRow = row(s, 1);
      sheet(b, [edgeRow, row(s * 1.27, 1)], dry, id, K.WOOD);
      sheet(b, [row(s * 1.27, 1), shape.map(() => [0.82, s * 0.246, 0])], oak, id, K.WOOD);
      for (const p of row(s * 1.13, 1.011).slice(1, -1)) stud(b, p, 0.021, id, gold);
      twig(b, [1.214, s * 0.293, 0], [1.641, s * 0.373, 0], 0.047, 0.039, dry, { ...wood }, 9);
      twig(b, [1.463, s * 0.342, 0], [1.638, s * 0.374, 0], 0.051, 0.047, deep, { ...wood }, 9);
    }
    const folds = range(8, (t, i) => row(t * 2 - 1, i % 2 ? 1.077 : 0.918));
    sheet(b, folds, (i) => (i % 2 ? '#9e4130' : '#5e312c'), nextId());
    for (const i of [1, 3, 5, 7]) rod(b, folds[i], 0.012, leather, id, K.CLOTH, 23);
    twig(b, [-0.114, 0, 0], [0.381, 0, 0], 0.043, 0.112, steel, metal);
    for (const x of [0.741, 1.128]) {
      const y = -0.94;
      b.box(0.097, 0.742, 0.107, oak, { pos: [x, y + 0.334, 0], ...wood });
      b.box(0.124, 0.095, 0.674, deep, { pos: [x, -0.066 - x * 0.248, 0], ...wood });
      b.box(0.274, 0.087, 0.596, deep, { pos: [x, -0.93, 0], ...wood });
    }
    twig(b, [0.729, -0.814, 0], [1.123, -0.373, 0], 0.042, 0.04, oak, wood);
  });
}
function barrel(b) {
  moved(b, [-1.33, 0, 0.191], [0, 0.241, 0], () => {
    const id = nextId();
    for (let i = 0; i < 14; i++) {
      const row = (r, y) => [i + 0.024, i + 0.976].map((j) => [r * Math.sin((tau * j) / 14), y, r * Math.cos((tau * j) / 14)]);
      sheet(
        b,
        [row(0.31, 0), row(0.363, 0.33), row(0.332, 0.802), row(0.301, 0.802), row(0.304, 0.692)],
        i % 2 ? '#835133' : '#a66132',
        id,
        K.WOOD,
      );
    }
    for (const y of [0.109, 0.393, 0.696])
      ring(b, [0, y, 0], y === 0.393 ? 0.358 : 0.339, 0.031, iron, id, [half, 0, 0], undefined, K.METAL, 14);
    disc(b, [0, 0.744, 0], 0.325, 0.065, '#438289', id, [0, 0, 0]);
    twig(b, [-0.217, 0.777, 0.063], [0.036, 0.778, 0.051], 0.009, 0.017, '#a3d7bd', { id });
    twig(b, [-0.122, 0.777, 0.108], [0.148, 0.778, 0.107], 0.009, 0.012, '#95cbaa', { id });
    ring(b, [0, 0.615, 0.369], 0.088, 0.015, iron, id);
    b.bolt(0, 0.694, 0.366, iron, 0.024, 'z');
  });
}
function tools(b) {
  // Far side of the shed. Rail bolted between the posts, bar offcuts
  // at the foot of the rack, a pair of tongs still hanging by the joint.
  b.box(0.127, 0.134, 3.19, oak, { pos: [-1.76, 1.474, 0], ...wood });
  for (const s of sides) b.bolt(-1.835, 1.475, s * 1.512, ink, 0.027, 'x');
  for (let j = 0; j < 3; j++) {
    moved(b, [-1.828, 1.471, j * 0.483 - 0.513], [0, -half, 0], () => {
      const id = nextId();
      twig(b, [0, 0, -0.05], [0, 0.031, 0.214], 0.024, 0.023, steel, { id, ...metal });
      ring(b, [0, -0.031, 0.127], 0.061, 0.016, iron, id);
      if (j === 0) {
        for (const s of sides)
          rod(
            b,
            [
              [0.064 * s, -0.61, 0.128],
              [0.058 * s, -0.32, 0.129],
              [0, -0.196, 0.129],
              [-0.063 * s, -0.111, 0.128],
              [-0.021 * s, -0.039, 0.131],
            ],
            0.022,
            iron,
            id,
            K.METAL,
          );
        stud(b, [0, -0.201, 0.154], 0.035, id, gold);
      } else if (j === 1) {
        twig(b, [0, -0.054, 0.114], [0, -0.681, 0.104], 0.034, 0.041, dry, wood);
        b.box(0.341, 0.148, 0.128, iron, { pos: [0, -0.649, 0.109], ...metal });
        b.box(0.064, 0.158, 0.146, steel, { pos: [0.141, -0.65, 0.11], ...metal });
      } else {
        twig(b, [0, -0.062, 0.124], [0, -0.507, 0.129], 0.041, 0.06, steel, metal);
        ring(b, [0, -0.532, 0.128], 0.098, 0.032, steel, id);
      }
    });
  }
  for (let j = 0; j < 5; j++)
    twig(
      b,
      [-1.919 + 0.105 * j, 0, -1.262],
      [-1.798 + 0.05 * j, 1.388 + 0.188 * (j % 3), -1.521],
      0.035,
      0.034,
      j % 2 ? steel : iron,
      metal,
      6,
    );
  // A second hammer laid across a low bench by the near post.
  moved(b, [1.359, 0, 1.216], [0, -0.266, 0], () => {
    for (const s of sides) for (const v of sides) b.box(0.084, 0.572, 0.09, oak, { pos: [s * 0.295, 0.277, v * 0.151], ...wood });
    b.box(0.86, 0.083, 0.49, dry, { pos: [0, 0.576, 0], ...wood });
    twig(b, [-0.292, 0.684, 0.091], [0.317, 0.636, -0.056], 0.037, 0.032, oak, wood);
    b.box(0.164, 0.157, 0.327, iron, { pos: [-0.25, 0.696, 0.074], ...metal });
    b.box(0.18, 0.169, 0.061, edge, { pos: [-0.25, 0.702, 0.216], ...metal });
    for (const s of sides) ring(b, [0.155, 0.641, s * 0.043], 0.098, 0.024, steel, nextId(), [half, 0, 0.34]);
    b.box(0.711, 0.093, 0.299, deep, { pos: [0, 0.171, 0], ...wood });
  });
  for (let j = 0; j < 16; j++) {
    const r = 0.041 + 0.059 * b.rand(),
      x = 0.268 + 0.543 * b.rand(),
      z = -0.166 + 0.344 * b.rand();
    shale(b, [x, r * 0.281, z], [r, r * 0.712, r * 0.768], j, j % 4 ? coal : '#6a4337');
  }
  oval(b, straw, [-0.02, 0.459, -0.131], [0.038, 0.039, 0.019]);
}
export const smithy = () =>
  model(663, (b) => {
    frame(b);
    hearth(b);
    anvil(b);
    bellows(b);
    barrel(b);
    tools(b);
  });
