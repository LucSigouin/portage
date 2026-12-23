// Only the nearest trees get individual boughs. The distant blue ridges already work.
import { T, P, K, nextId, model, tau, twig, oval, shift, pointBetween, rng } from './drawing.js';

// The same spine, branches, palette and seed at every distance. A null
// variant is a harvestable tree, with a clear stretch of bark around eye level.
export function treeScale(kind, variant) {
  if (variant === null) return [1, kind === 'birch' ? 0.92 : 0.918, 1];
  const size = kind === 'pine' ? (11 + 2 * variant) / 8.41 : kind === 'birch' ? (5.6 + 0.8 * variant) / 6.3 : (5.5 + 1.5 * variant) / 8.2;
  return [size, size, size];
}
const trees = { spruce: [501, fir], pine: [69, pine], birch: [861, birch] };

export function distantTree(b, kind, variant, coarse = false) {
  const [seed, draw] = trees[kind];
  const { root, rand } = b;
  const scale = new T.Matrix4().makeScale(...treeScale(kind, variant));
  b.root = root ? root.clone().multiply(scale) : scale;
  b.rand = rng(seed);
  try {
    draw(b, { coarse, harvest: variant === null }, variant);
  } finally {
    b.root = root;
    b.rand = rand;
  }
}

function branch(b, id, a, end, r, r2, col = P.bark, sides = 6) {
  twig(b, a, end, r, r2, col, { id, kind: col === '#f1e7d6' ? K.BIRCH : K.BARK }, sides);
}
function shape(b, positions, indices, col, id, kind) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.add(g, col, { id, kind, flat: true });
}
// Each mass is a broken silhouette of short brush marks over a dark underside.
export function crown(b, id, p, x, y, z, lean, col, kind, irregular = 0.18, n = 18, lod) {
  if (lod) {
    // Keep the next spray at exactly the same point as the full drawing.
    // Each full crown rolls twice per vertex in three rings.
    for (let i = 0; i < 6 * n; i++) b.rand();
    const tip = n <= 12;
    if (tip && lod.coarse) return;
    if (lod.coarse) {
      p = shift(p, 0, 0.34 * y, 0);
      x *= 1.32;
      y *= 1.72;
      z *= 1.4;
    }
    const points = [0, y, 0, 0, -0.77 * y, 0],
      faces = [];
    const count = tip ? 5 : 7;
    for (let i = 0; i < count; i++) {
      const a = (tau * i) / count + 0.41,
        dx = x * 1.13 * Math.sin(a),
        dz = z * 1.09 * Math.cos(a);
      points.push(dx, dx * lean - (i % 2 ? 0.36 : 0.2) * y, dz);
      const j = i + 2,
        k = ((i + 1) % count) + 2;
      faces.push(1, k, j);
      if (lod.coarse) faces.push(0, j, k);
      else faces.push(0, j + count, k + count, j + count, j, k + count, k + count, j, k);
    }
    // Keep the rounded shoulders of a wash until individual clumps are
    // too small to read. One ring alone leaves a row of sharp peaks.
    if (!lod.coarse)
      for (let i = 0; i < count; i++) {
        const a = (tau * i) / count + 0.53,
          dx = x * 0.79 * Math.sin(a);
        points.push(dx, dx * lean + (i % 2 ? 0.57 : 0.65) * y, z * 0.79 * Math.cos(a));
      }
    shape(
      b,
      points.map((v, i) => v + p[i % 3]),
      faces,
      col,
      id,
      kind,
    );
    return;
  }
  const pts = [0, y, 0],
    tris = [];
  const r = b.rand;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n;
      const length = 1 + irregular * (r() - 0.48 + (i % 2 ? 0.55 : -0.47));
      const width = length * [0.59, 1, 0.78][row];
      const dx = x * width * Math.sin(a),
        dz = z * width * Math.cos(a);
      const height = dx * lean + y * ([0.69, -0.085, -0.57][row] + (r() - 0.48) * irregular * 1.76 - (row === 1 && i % 2 === 1 ? 0.28 : 0));
      const j = 1 + row * n + i,
        k = 1 + row * n + ((i + 1) % n);
      pts.push(dx, height, dz);
      if (!row) tris.push(0, j, k);
      else tris.push(j - n, j, k - n, k - n, j, k);
    }
  const cap = pts.length / 3;
  pts.push(0, -0.72 * y, 0);
  for (let i = 0; i < n; i++) tris.push(cap, 1 + 2 * n + ((i + 1) % n), 1 + 2 * n + i);
  for (let j = 0; j < pts.length; j++) pts[j] += p[j % 3];
  shape(b, pts, tris, col, id, kind);
}
function roots(b, id, origin, width, col, lod, spruce = false) {
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5,
      spread = width * (2.6 + b.rand() * 2.2);
    if (lod) continue;
    branch(
      b,
      id,
      shift(origin, 0, width * (spruce ? 1.38 : 1.7)),
      shift(origin, Math.cos(a) * spread, spruce ? -.081 : .014, Math.sin(a) * spread),
      width * (spruce ? .76 : .7),
      spruce ? .053 : .009,
      col,
      5,
    );
  }
}
export function pine(b, lod) {
  const rand = b.rand,
    wood = nextId();
  const spine = [
    [0, 0, 0],
    [0.03, 1.34, -0.06],
    [-0.12, 2.27, 0.07],
    [-0.04, 3.28, 0.04],
    [-0.287, 4.01, -0.084],
    [-0.452, 5.12, 0.02],
    [-0.754, 5.72, 0.036],
    [-0.696, 6.283, -0.091],
    [-1.13, 7.005, 0.023],
    [-1.456, 7.516, 0.012],
  ];
  roots(b, wood, spine[0], 0.184, P.bark, lod);
  for (let j = 1; j < spine.length; j++) {
    const r = 0.191 - 0.0175 * j;
    branch(b, wood, spine[j - 1], spine[j], r + 0.0175, r, '#704939', lod ? 4 : 6);
  }
  if (!lod)
    for (const [i, d, dy, dz] of [
      [1, -0.61, 0.24, -0.3],
      [2, 0.68, 0.29, 0.23],
      [4, 0.44, 0.51, -0.14],
      [6, -0.72, 0.72, 0.2],
    ]) {
      const p = spine[i],
        q = shift(p, d, dy, dz);
      branch(b, wood, p, q, 0.056, 0.016);
      branch(b, wood, pointBetween(p, q, 0.74), shift(q, -d * 0.12, 0.33, 0.15), 0.024, 0.008);
    }
  const colors = ['#2f5249', '#466852', '#52785d', '#608160', '#789465', '#33594b'];
  const limbs = [
    [3, -1.41, 0.27, -0.08, 1.22],
    [4, 1.41, 0.09, 0.58, 1.07],
    [4, -0.53, 0.21, 1.46, 0.85],
    [5, -1.49, -0.07, 0.22, 1.22],
    [5, 1.28, 0.33, -0.82, 1.026],
    [5, 0.48, 0.5, 0.93, 0.96],
    [6, -0.83, 0.45, -1.03, 0.94],
    [7, 1.03, 0.47, 0.41, 0.87],
    [8, -0.76, 0.05, 0.31, 0.94],
    [9, 0.038, 0.11, -0.046, 0.96],
  ];
  for (const [index, dx, dy, dz, s] of limbs) {
    const start = spine[index],
      elbow = shift(start, dx * 0.46, dy * 0.16 - 0.16, dz * 0.61);
    const end = shift(start, dx, dy, dz);
    if (lod) branch(b, wood, start, end, 0.077 * s, 0.023 * s, P.bark, 3);
    else {
      branch(b, wood, start, elbow, 0.077 * s, 0.049 * s);
      branch(b, wood, elbow, end, 0.053 * s, 0.023 * s);
    }
    const id = nextId();
    crown(b, id, end, s * 1.04, 0.294 * s, s * 0.77, -0.1, colors[lod?.coarse ? 2 : 0], K.NEEDLE, 0.285, 22, lod);
    for (let k = 0; k < 5; k++) {
      const a = k * 2.45 + index;
      const tip = shift(end, (Math.cos(a) * 0.704 - 0.148) * s, (0.05 + rand() * 0.485) * s, Math.sin(a) * 0.58 * s);
      if (k < 2 && !lod) branch(b, wood, elbow, tip, 0.029, 0.014);
      const scale = (0.4 + rand() * 0.358) * s;
      crown(b, id, tip, 1.08 * scale, 0.533 * scale, scale * 0.94, -0.16, colors[((index + k) % 4) + 1], K.NEEDLE, 0.396, 12, lod);
    }
  }
}

// One joint at the trunk and another at the tip. Between them five
// folded fans give a bough both a sunlit ridge and a dark underside.
// Four triangles at either end + four spans of eight = 40 per bough.
function spruceSpray(b, origin, a, length, width, drop, col, id, lod, seed) {
  const pts = [], idx = [], pigment = [];
  const point = (t, across, down) => [
    origin[0] + Math.sin(a) * length * t + Math.cos(a) * width * across,
    origin[1] - drop * (.93 * t + .17 * Math.sin(t * 3.56)) + down,
    origin[2] + Math.cos(a) * length * t - Math.sin(a) * width * across,
  ];
  const put = (t, side, h, light) => {
    pts.push(...point(t, side, h * length));
    pigment.push(light);
  };
  put(0, 0, 0, .48);
  if (lod) {
    put(.52, -1.08, -.247, .92);
    put(1.12, .04, -.114, 1.35);
    put(.51, 1.08, -.222, .9);
    if (lod.coarse) idx.push(0, 1, 2, 0, 2, 3);
    else {
      put(.4, 0, .069, 1.27);
      idx.push(0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4);
    }
    if (lod.harvest)
      for (let i = 0; i < pts.length; i += 3) {
        const y = pts[i + 1], h = 2.104 + .744 * y;
        pts[i] -= (.37 * (h * h - y * y)) / 64;
        pts[i + 1] = h;
        pts[i + 2] += .067 * (Math.sin(h * .72) - Math.sin(y * .72));
      }
  } else {
    const r = rng(seed);
    for (let i = 1; i <= 5; i++) {
      const t = i / 6.48, spray = i % 2 === 1;
      const width = (spray ? 1.42 : .54) * (1 - t) ** .61 * (.73 + .65 * Math.sin(t * 2.83));
      const tip = t + (spray ? .135 : .015);
      const depth = (.65 + .35 * Math.sin(t * 3)) * (1 - .43 * t);
      const glow = (spray ? 1.05 : .71) * (.91 + r() * .25);
      put(tip, -width * (.77 + r() * .34), -.24 * width, glow);
      put(t, .08 * Math.sin(6 * t + a), .061 * depth, 1.05 + t * .43);
      put(tip - .03, width * (.81 + r() * .29), -.196 * width, glow * .84);
      put(t, 0, -.21 * depth, .65);
      const base = 1 + (i - 1) * 4;
      for (let j = 0; j < 4; j++) {
        const here = base + j, next = base + (j + 1) % 4;
        if (i === 1) idx.push(0, here, next);
        else idx.push(here - 4, here, next - 4, next - 4, here, next);
      }
    }
    const end = pigment.length;
    put(1.12, .04, -.114, 1.56);
    for (let j = 0; j < 4; j++) idx.push(end - 4 + j, end, end - 4 + (j + 1) % 4);
  }
  // The brush expands the index when it adds a piece. Wash the ridge
  // with yellow and let blue pool along the keel, within the same ink id.
  const start = b.c.length;
  shape(b, pts, idx, col, id, K.NEEDLE);
  for (let i = 0; i < idx.length; i++) {
    const k = start + 3 * i, light = pigment[idx[i]];
    b.c[k] *= light ** 1.12;
    b.c[k + 1] *= light;
    b.c[k + 2] *= .48 + .52 * light;
  }
}

// Four silhouettes of black spruce. New growth is gold-green. A windswept
// older tree lifts its skirt, with gaps between its low whorls.
const spruces = [
  { seed: 501, lean: -.37, knee: 0, foot: 2.035, width: .96, droop: 1, gaps: 0, tones: ['#294d48','#406c56','#517955','#4a6c4e','#608360','#365d52'] },
  { seed: 703, lean: .29, knee: -.12, foot: 2.09, width: .86, droop: 1.01, gaps: .13, tones: ['#234741','#325555','#4d746b','#507465','#588171','#385d55'] },
  { seed: 926, lean: -.61, knee: .14, foot: 1.94, width: 1.015, droop: .89, gaps: .21, tones: ['#2d5146','#445e4b','#567852','#487157','#68814c','#345d4a'] },
  { seed: 309, lean: .72, knee: -.29, foot: 2.63, width: .90, droop: .97, gaps: .25, tones: ['#244743','#3c6654','#537760','#3d6758','#608265','#365650'] },
];

function fir(b, lod, variant = 0) {
  const tree = spruces[variant ?? 0];
  const random = rng(tree.seed);
  const wood = nextId();
  roots(b, wood, [0, 0, 0], .177, P.bark, lod, true);
  const at = (y) => [tree.lean * (y / 8) ** 2 + tree.knee * Math.sin(y * Math.PI / 8), y, .067 * Math.sin(y * .72)];
  const step = lod ? 2 : 1;
  for (let i = 0; i < 8; i += step)
    branch(b, wood, at(i), at(i + step), .178 - .02 * i, .155 - .019 * (i + step - 1), '#614633', lod ? 4 : 6);
  if (!lod || lod.harvest)
    for (let i = 0; i < 6; i++) {
      const y = .75 + (tree.foot - .83) * i / 6, t = i * 2.27 + variant;
      branch(b, wood, at(y), shift(at(y), Math.sin(t) * .51, .121, Math.cos(t) * .51), .044, .009);
    }
  // A branch has its own brush seed. Dropping its folds at a distance
  // never changes the next branch's length, colour or attachment.
  for (let i = 0; i < 13; i++) {
    const f = i / 12;
    const base = tree.foot + f * (7.955 - tree.foot);
    const radius = tree.width * (1.43 * (1 - f) ** .78 + .14);
    const count = i < 7 ? 8 : 7;
    const id = nextId();
    for (let j = 0; j < count; j++) {
      const angle = i * .758 + (j * tau) / count + random() * .25;
      const short = random() < tree.gaps * (1 - f);
      const sweep = tree.lean * Math.sin(angle) * .2;
      const length = radius * (.76 + .4 * random() + sweep) * (short ? .42 : 1);
      const drop = (.32 + radius * (.28 + .31 * random())) * tree.droop * (short ? .74 : 1);
      const colour = tree.tones[(2 * i + j + Math.floor(random() * 3)) % tree.tones.length];
      spruceSpray(b, at(base + random() * .315), angle, length, length * .42 + .048, drop, colour, id, lod, tree.seed + i * 11 + j);
    }
  }
}
const pale = '#f1e7d6';
export function birch(b, lod) {
  const r = b.rand,
    bark = nextId();
  const trunks = [
    [
      [0, 0, 0],
      [0.072, 1.167, -0.02],
      [-0.097, 2.414, 0.021],
      [0.137, 3.38, 0.09],
      [0.16, 4.16, 0],
      [0.41, 5.43, -0.093],
    ],
    [
      [0.038, 0.624, 0.01],
      [-0.206, 1.49, -0.019],
      [-0.39, 2.015, 0.04],
      [-0.655, 2.694, 0.151],
      [-1.077, 3.421, 0.111],
      [-1.194, 4.491, 0.149],
    ],
    [
      [-0.004, 1.96, 0],
      [0.369, 2.722, -0.19],
      [0.68, 2.94, -0.131],
      [1.08, 3.47, 0.001],
      [1.319, 4.27, -0.225],
    ],
  ];
  roots(b, bark, [0, 0, 0], 0.137, '#937961', lod);
  for (const [j, stem] of trunks.entries())
    for (let i = 1; i < stem.length; i++) {
      const a = stem[i - 1],
        z = stem[i],
        w = j === 0 ? 0.151 : j === 1 ? 0.099 : 0.077;
      const before = w * (1 - (i - 1) / stem.length),
        after = w * (1 - i / stem.length);
      branch(b, bark, a, z, before, after, pale, lod ? 4 : 7);
      if (lod) {
        for (let k = 0; k < 8; k++) r();
        continue;
      }
      for (let k = 0; k < 4; k++) {
        const t = 0.11 + k * 0.218 + r() * 0.093,
          pt = pointBetween(a, z, t);
        const rx = before + (after - before) * t;
        const tilt = k * 2.415 + 1;
        oval(
          b,
          k % 3 ? '#654d45' : '#4f413b',
          shift(pt, 0.7 * rx * Math.sin(tilt), 0, 0.7 * rx * Math.cos(tilt)),
          [rx * 0.84, 0.012 + r() * 0.028, 0.39 * rx],
          bark,
          [0.076, tilt, 0.078],
          6,
        );
      }
    }
  const ochres = ['#d68329', '#e6a332', '#d4a336', '#c68325', '#f1ba39', '#c39b2e', '#e0b944'];
  for (const [branchIndex, stemIndex, dx, dy, dz, size] of [
    [1, 3, -0.89, 0.38, -0.01, 0.58],
    [2, 2, 0.78, 0.192, -0.626, 0.477],
    [0, 3, -0.37, 0.32, 0.928, 0.711],
    [1, 4, -0.527, 0.47, 0.21, 0.82],
    [2, 3, 0.31, 0.381, 0.688, 0.556],
    [0, 4, -0.15, 0.61, -0.967, 0.749],
    [0, 4, 0.64, 0.47, 0.53, 0.771],
    [2, 4, 0.036, 0.067, -0.096, 0.638],
    [1, 5, -0.054, 0.25, 0.16, 0.674],
    [0, 5, -0.764, -0.064, 0.12, 0.847],
    [0, 5, 0.219, 0.091, -0.028, 0.754],
  ]) {
    const from = trunks[branchIndex][stemIndex],
      to = shift(from, dx, dy, dz);
    const mid = pointBetween(from, shift(to, 0, -0.18), 0.53);
    if (lod) branch(b, bark, from, to, 0.041, 0.016, '#9e815f', 3);
    else {
      branch(b, bark, from, mid, 0.041, 0.026, '#9e815f');
      branch(b, bark, mid, to, 0.029, 0.016, '#836249');
    }
    const id = nextId(),
      start = Math.floor(r() * 4);
    crown(b, id, to, 0.96 * size, 0.71 * size, 0.78 * size, 0.17, ochres[start], K.LEAF, 0.208, 16, lod);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI * i * 0.4 + 0.42;
      const tip = shift(to, size * Math.cos(a) * 0.626, size * (r() * 0.932 - 0.165), size * Math.sin(a) * 0.653);
      const q = (0.391 + 0.255 * r()) * size;
      crown(b, id, tip, q * 1.134, q * 0.881, q, 0.18, ochres[2 + ((i + start) % 5)], K.LEAF, 0.253, 10, lod);
      if (lod) {
        r();
        r();
        r();
        continue;
      }
      const stem = shift(tip, Math.cos(a) * q, -0.11, Math.sin(a) * q);
      for (let k = 0; k < 3; k++) {
        const leafTip = shift(stem, Math.cos(a + k * 1.1) * 0.156, -0.12 - 0.14 * r(), Math.sin(a + k) * 0.142);
        const verts = [
          ...stem,
          ...shift(pointBetween(stem, leafTip, 0.42), 0.068, 0.008, 0.033),
          ...leafTip,
          ...shift(pointBetween(stem, leafTip, 0.42), -0.067, 0.015, -0.047),
        ];
        shape(b, verts, [0, 1, 2, 0, 2, 3], ochres[k + 2], id, K.LEAF);
      }
    }
  }
}

export const nature = {
  pine: () => model(...trees.pine),
  birch: () => model(...trees.birch),
  fir: (variant = 0) => model(trees.spruce[0], (b) => fir(b, null, variant)),
};
