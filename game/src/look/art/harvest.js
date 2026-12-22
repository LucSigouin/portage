import { K, T, nextId, model, oval, moved, sheet, shift, twig, rod, half, disc } from './drawing.js';
import { nature, crown, treeScale } from './nature.js';
import { shale } from './finds.js';
import { grass, cream } from './kit.js';

// A torn edge makes one paper-thin turn around a horizontal axis.
export function curl(b, p, a, size) {
  moved(b, p, [0, a, 0.122], () => {
    const id = nextId();
    const path = [
      [0, 0],
      [0.028, -0.38],
      [0.079, -0.69],
      [0.214, -0.92],
      [0.42, -0.942],
      [0.543, -0.763],
      [0.457, -0.598],
      [0.318, -0.588],
      [0.234, -0.678],
      [0.304, -0.758],
    ];
    const rows = path.map(([z, y], i) =>
      [-0.5, -0.35, 0.04, 0.293, 0.5].map((x, j) => [
        size * (x + 0.023 * Math.sin(7 * i + j * 5)),
        size * (y + 0.072 * x + 0.064 * (i === 9 ? j % 2 : 0)),
        size * (z - 0.222 * x * x + 0.078 * Math.sin(i * 1.423)),
      ]),
    );
    sheet(
      b,
      rows,
      (i) => ['#f9edcf', '#fffae8', '#f8e6c7', '#f8edcc', '#f9eabc', '#e6ad76', '#c97948', '#b35731', '#d59360'][i],
      id,
      K.BIRCH,
    );
    for (const [j, k] of [
      [1, 1],
      [3, 2],
      [4, 0],
    ]) {
      const q = rows[j][k];
      rod(b, [q, shift(q, size * 0.231, 0.013, 0.003)], 0.008, '#855544', id, K.PLAIN, 3);
    }
  });
}

// Use the two bends in the approved birch’s main stem to seat each peel.
function paper(b, spent) {
  const spine = (y) => (y < 1.167 ? [0.062 * y, y, -0.017 * y] : [0.072 - 0.1355 * (y - 1.167), y, -0.02 + 0.033 * (y - 1.167)]);
  for (const [y, a, w] of [
    [1.612, 0.714, 0.54],
    [1.128, -1.019, 0.482],
    [1.431, 2.645, 0.482],
    [0.796, 1.552, 0.38],
  ]) {
    const id = nextId();
    const edge = (t) =>
      [-1.128, -0.65, 0, 0.69, 1.183].map((d, i) => {
        const h = y - t * w + 0.028 * Math.sin(i * 7 + t * 3);
        const r = 0.161 - 0.019 * h;
        return shift(spine(h), r * Math.sin(d + a), 0, r * Math.cos(d + a));
      });
    sheet(b, [0, 0.094, 0.435, 0.859, 1].map(edge), (i) => (i === 0 || i === 3 ? '#763c2a' : spent ? '#d28850' : '#9f4d2d'), id, K.BARK);
    if (!spent) curl(b, shift(spine(y), 0.127 * Math.sin(a), 0, 0.127 * Math.cos(a)), a, w * 0.814);
  }
  for (const [x, z, a] of [
    [0.301, 0.22, 0.75],
    [-0.329, -0.144, 3.761],
  ]) {
    moved(b, [x, 0.037, z], [half, a, 0], () => {
      disc(b, [0, 0, 0], 0.062, 0.342, cream, nextId(), [0, 0, 0], K.BIRCH);
      for (let i = 0; i < 3; i++) twig(b, [-0.051, -0.125 + 0.103 * i, 0.037], [0.011, -0.109 + i * 0.103, 0.058], 0.01, 0.005, '#925d39');
    });
  }
}

function resin(b, spent) {
  for (const [j, [h, a, w]] of [
    [1.316, 0.28, 0.444],
    [0.906, 1.789, 0.503],
    [1.214, 3.141, 0.418],
    [0.841, 4.817, 0.352],
    [1.68, 5.46, 0.403],
  ].entries()) {
    const p = [-0.37 * (h / 8) ** 2, h, 0.067 * Math.sin(h * 0.72)];
    moved(b, p, [0, a, 0], () => {
      const id = nextId(),
        z = 0.172 - h * 0.021;
      oval(b, '#dda362', [0, 0, z - 0.028], [0.116, w * 0.667, 0.051], id, [0, 0, 0.09]);
      for (const s of [-1, 1]) {
        twig(b, [s * 0.101, -w * 0.426, z - 0.039], [s * 0.071, 0.386 * w, z - 0.013], 0.017, 0.029, '#875136', { id, kind: K.BARK }, 5);
      }
      if (spent) return;
      for (let i = 0; i < 3; i++) {
        const x = i * 0.068 - 0.068,
          y = 0.143 - 0.069 * i,
          t = w * (0.41 + ((i + j) % 3) * 0.201),
          r = i === 1 ? 0.069 : 0.049;
        const gum = i === 1 ? '#ee7c13' : '#f4a51d';
        twig(b, [x, y, z], [x, y - t, z + 0.043], r * 0.508, r * 0.872, gum, { id }, 8);
        oval(b, gum, [x, y - t, z + 0.041], [r, r * 1.459, r], id);
        oval(b, '#ffe888', [x - 0.013, y - t + 0.016, z + 0.035 + r], [r * 0.348, r * 0.603, r * 0.2], id);
      }
    });
  }
}

function bank(b, spent) {
  // Undercut lip. Each band follows the same irregular contour, down to the wet edge.
  const ledge = nextId(),
    rand = b.rand;
  const row = (height, z, span, noise = 0.051) =>
    Array.from({ length: 14 }, (_, j) => {
      const x = (j / 13 - 0.5) * 2;
      return [x * span, height + noise * Math.sin(7 * x + 0.56) + rand() * 0.035, z - 0.236 * x * x + 0.033 * Math.sin(j * 11)];
    });
  const rows = [
    row(-0.084, 0.094, 1.303),
    row(0.075, 0.058, 1.285),
    row(0.128, -0.05, 1.212),
    row(0.489, -0.143, 1.143),
    row(0.56, 0.206, 1.222),
    row(0.659, 0.164, 1.247),
    row(0.739, 0.138, 1.162),
    row(0.803, -0.051, 1.123),
    row(0.711, -0.773, 1.021),
    row(0.332, -1.017, 1.251),
    row(-0.091, -1.139, 1.314),
  ];
  const bands = ['#8d6542', '#634537', '#43322b', '#593429', '#a35f38', '#bc7941', '#7d8c39', '#84943e', '#98603d', '#865433'];
  sheet(b, rows, (i) => bands[i], ledge, K.SOIL);
  for (const k of [0, 13]) {
    // Close each cut end against the SAME irregular contour as the bank.
    const c = [k === 0 ? -1.296 : 1.296, 0.336, -0.752];
    const sides = [];
    for (let j = 0; j < rows.length; j++) sides.push(...rows[j][k], ...c, ...rows[(j + 1) % rows.length][k]);
    const side = new T.BufferGeometry();
    side.setAttribute('position', new T.Float32BufferAttribute(sides, 3));
    side.computeVertexNormals();
    b.add(side, '#9d5b36', { id: ledge, kind: K.SOIL });
  }
  for (let j = 0; j < 11; j++) {
    const x = -1.028 + j * 0.203,
      z = -0.047 - 0.196 * x * x;
    const p = [x, 0.738 + 0.057 * Math.sin(x * 7), z];
    crown(b, ledge, p, 0.212, 0.122 + rand() * 0.06, 0.249, 0.04, ['#707e3c', '#8d9d46', '#acb340'][j % 3], K.LEAF, 0.165, 9);
    if (j % 3 !== 1) grass(b, p, 0.342 + rand() * 0.318, j);
    if (j % 3 === 2) {
      const q = shift(p, 0, -0.093, 0.167);
      rod(b, [p, q, shift(q, 0.061, -0.174, 0.091), shift(q, 0.133, -0.401 - 0.059 * Math.sin(j), -0.08)], 0.024, '#71452a', ledge, K.BARK);
      twig(b, shift(q, 0.061, -0.174, 0.091), shift(q, -0.062, -0.278, 0.026), 0.022, 0.004, '#c48343', { id: ledge });
    }
  }
  for (const x of [-1.11, 1.127]) shale(b, [x, 0.178, -0.219], [0.342, 0.447, 0.537], x, '#b3784c');
  for (const [x, z, r] of [
    [-0.876, 0.319, 0.181],
    [1.101, 0.16, 0.29],
    [0.822, 0.628, 0.129],
    [-0.37, 0.765, 0.078],
    [0.218, 0.384, 0.135],
  ]) {
    shale(b, [x, r * 0.251, z], [r, 0.562 * r, r * 0.728], z, '#959b97');
  }
  if (spent) return;
  // Moist clay in long undulating beds with a paler line at the cut.
  const clay = nextId();
  const seam = (y, z) =>
    Array.from({ length: 27 }, (_, j) => {
      const x = (j / 13 - 1) * 1.092;
      return [x, y + 0.038 * Math.sin(4 * x) + 0.024 * Math.sin(9 * x + y), z - 0.279 * x * x + 0.048 * Math.cos(5 * x + 3 * y)];
    });
  const cut = [
    seam(-0.028, 0.452),
    seam(0.133, 0.465),
    seam(0.202, 0.41),
    seam(0.278, 0.413),
    seam(0.301, 0.413),
    seam(0.438, 0.328),
    seam(0.479, 0.319),
    seam(0.549, 0.171),
    seam(0.552, -0.19),
  ];
  sheet(b, cut, (i) => ['#7a858e', '#819498', '#8fa1a9', '#b7c4c2', '#8a9ba5', '#708690', '#a6b3b5', '#88929b'][i], clay, K.SOIL);
  for (const k of [0, 26])
    sheet(
      b,
      cut.map((row) => [row[k], shift(row[k], k ? -0.219 : 0.219, 0, -0.389)]),
      '#64757d',
      clay,
      K.SOIL,
    );
  for (const j of [5, 12, 19]) {
    const start = cut[2][j],
      mid = cut[4][j - 1],
      end = cut[6][j];
    twig(b, start, mid, 0.002, 0.011, '#50616b', { id: clay }, 4);
    twig(b, mid, end, 0.013, 0.003, '#50616b', { id: clay }, 4);
  }
  for (const [x, z, r] of [
    [-0.538, 0.564, 0.287],
    [-0.151, 0.611, 0.217],
    [0.308, 0.582, 0.384],
    [0.631, 0.431, 0.217],
  ]) {
    oval(b, '#a7b6be', [x, r * 0.392, z], [r, r * 0.586, r * 0.818], undefined, [0.11, x * 2, 0.149], 9);
  }
}

export function harvest(id, spent) {
  if (id === 'clay_bank') return model(623, (b) => bank(b, spent));
  const tree = new T.Group(),
    birch = id === 'birch';
  const trunk = birch ? nature.birch() : nature.fir();
  // A clear stem on the harvestable spruce. Lift only the sprays, moving
  // their sockets along the same curved trunk as the tree in nature.js.
  if (!birch) {
    const { position, normal, aInfo } = trunk.geometry.attributes;
    const n = new T.Vector3();
    for (let i = 0; i < position.count; i++)
      if (aInfo.getZ(i) === K.NEEDLE) {
        const y = position.getY(i),
          h = 2.104 + 0.744 * y;
        position.setXYZ(
          i,
          position.getX(i) - (0.37 * (h * h - y * y)) / 64,
          h,
          position.getZ(i) + 0.067 * (Math.sin(h * 0.72) - Math.sin(y * 0.72)),
        );
        n.fromBufferAttribute(normal, i);
        n.y /= 0.744;
        n.normalize();
        normal.setXYZ(i, n.x, n.y, n.z);
      }
    trunk.geometry.computeBoundingSphere();
  }
  tree.add(
    trunk,
    model(97, (b) => (birch ? paper : resin)(b, spent)),
  );
  tree.scale.set(...treeScale(id, null));
  return tree;
}
