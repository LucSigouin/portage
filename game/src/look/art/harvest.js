import { K, T, nextId, model, oval, moved, sheet, shift, twig, rod, half, disc } from './drawing.js';
import { nature, treeScale } from './nature.js';
import { clayBank } from './clay-bank.ts';
import { cream } from './kit.js';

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

export function harvest(id, spent, painted = false) {
  if (id === 'clay_bank') return model(623, (b) => clayBank(b, spent));
  const tree = new T.Group(),
    birch = id === 'birch';
  const trunk = birch ? nature.birch(0, painted) : nature.fir(0, painted);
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
