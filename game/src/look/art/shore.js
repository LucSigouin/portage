import { T, K, sides, nextId, model, rng, twig, leaf, rod, oval, moved, shift, pointBetween, sheet } from './drawing.js';
import { shale } from './finds.js';
const at = (p, q, t) => pointBetween(p, q, t);
const sequence = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const olive = ['#526532', '#798536', '#9da037', '#5e7e48', '#c7ac49'];

// Low folds of fern and sedge growing out of a seam.
export function tuft(b, p, k, turn = 0) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId();
    for (let i = 0; i < 8; i++) {
      const a = i * 2.41,
        x = k * Math.cos(a) * (0.17 + 0.046 * Math.sin(i)),
        z = k * Math.sin(a) * 0.16;
      const h = k * (0.18 + 0.12 * Math.cos(4 * a));
      const base = [0, 0, 0],
        mid = [0.41 * x, 0.77 * h, 0.41 * z],
        tip = [x, h, z];
      const t = 0.037 * k;
      sheet(
        b,
        [
          [base, base, base],
          [shift(mid, t * Math.sin(a), 0, -t * Math.cos(a)), shift(mid, 0, 0.02 * k), shift(mid, -t * Math.sin(a), 0, t * Math.cos(a))],
          [tip, tip, tip],
        ],
        (_, j) => olive[(i + j) % 5],
        id,
        K.LEAF,
      );
    }
  });
}

function fern(b, p, k, turn) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId();
    for (const s of sides) {
      const stand = s === 1 ? 0.84 : 1.19;
      const f = (t) => [s * k * 0.37 * t, k * stand * (0.72 * t - 0.36 * t * t), k * 0.076 * t * t];
      rod(
        b,
        sequence(6, (i) => f(i * 0.2)),
        0.011 * k,
        olive[0],
        id,
      );
      for (let j = 0; j < 6; j++) {
        const t = 0.28 + 0.136 * j;
        for (const m of sides) {
          const start = f(t),
            a = (1.46 - t) * k;
          leaf(b, start, shift(start, s * a * 0.063, m * a * 0.084 + a * 0.033, -m * a * 0.087), 0.033 * a, olive[(j + s + 2) % 4], id);
        }
      }
    }
  });
}

// Facets share an ink group. A new block gets a separate one to keep the break dark.
// The sloping top is a plane so a vein or lichen can follow it over the bevel.
export function crag(b, p, w, h, d, turn, tone, slope = 0.06, moss = 0, vein = false) {
  const seed = b.rand() * 31415,
    rand = rng(seed);
  moved(b, p, [0, turn, 0], () => {
    const id = nextId(),
      scale = Math.min(w, h, d);
    const loop = [
      [-0.96, 0.46],
      [-0.62, 0.96],
      [0.4, 0.96],
      [0.94, 0.62],
      [1, -0.31],
      [0.62, -0.92],
      [-0.23, -1],
      [-0.89, -0.62],
    ];
    /** @type {number[][][]} */
    const slices = [[], [], [], []],
      rise = (x, z) => h + x * slope + z * 0.047;
    for (const [x, z] of loop) {
      const a = (0.78 + rand() * 0.18) * w * x,
        c = (0.74 + rand() * 0.21) * d * z;
      const xx = x * w,
        zz = z * d;
      slices[3].push([a, rise(a, c), c]);
      slices[2].push([xx, rise(xx, zz) - (0.09 + 0.27 * rand()) * h, zz]);
      slices[1].push([xx * (0.91 + 0.15 * rand()) - slope * h, (0.15 + rand() * 0.17) * h, zz * (0.97 + rand() * 0.15)]);
      slices[0].push([xx * 0.78 - slope * h, -0.025, zz * 0.83]);
    }
    // A broken feldspar band just under the worn lip. Taper it out around
    // the back of each stone. Leave the faces carrying the quartz untouched.
    const seam = slices[2].map((p, j) => at(p, slices[3][j], 0.32 + 0.24 * Math.sin(seed + j * Math.PI / 4)));
    const tri = [], washes = [];
    const shadow = new T.Color('#384354'), mica = new T.Color('#604f51'), feldspar = new T.Color('#e7bf94');
    const face = (lo, hi, j, n, pigment, strength) => {
      tri.push(...lo[j], ...lo[n], ...hi[j], ...hi[j], ...lo[n], ...hi[n]);
      washes.push([pigment, strength], [pigment, strength * 0.82]);
    };
    for (let j = 0; j < 8; j++) {
      const n = (j + 1) % 8;
      const streak = 0.5 + 0.5 * Math.sin(seed + (j + 0.5) * Math.PI / 4);
      face(slices[0], slices[1], j, n, shadow, 0.48);
      face(slices[1], slices[2], j, n, mica, 0.06 + 0.2 * streak);
      if (vein && j === 1) {
        // Retain the diagonal that the chalk stroke bends over.
        const lo = slices[2], hi = slices[3];
        tri.push(...lo[j], ...lo[n], ...seam[j], ...seam[j], ...lo[n], ...hi[j]);
        tri.push(...hi[j], ...lo[n], ...seam[n], ...hi[j], ...seam[n], ...hi[n]);
        washes.push([feldspar, 0.3], [feldspar, 0.16], [feldspar, 0.24], [feldspar, 0.16]);
      } else {
        face(slices[2], seam, j, n, feldspar, 0.09 + 0.46 * streak);
        face(seam, slices[3], j, n, feldspar, 0.12 + 0.12 * (1 - streak));
      }
      tri.push(...slices[0][j], 0, -0.025, 0, ...slices[0][n]);
      tri.push(...slices[3][j], ...slices[3][n], 0, h, 0);
      washes.push([shadow, 0.48], [feldspar, 0.14]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(tri, 3));
    g.computeVertexNormals();
    const start = b.c.length;
    b.add(g, tone, { id, kind: K.STONE });
    // Tint the builder's single colour roll so the lichen and cracks keep their seeds.
    const wash = new T.Color();
    washes.forEach(([pigment, strength], i) => {
      const k = start + 9 * i;
      wash.fromArray(b.c, k).lerp(pigment, strength);
      for (let v = 0; v < 9; v += 3) wash.toArray(b.c, k + v);
    });
    const chalk = '#f5dbae';
    for (let i = 0; i < 7; i++) {
      const j = Math.floor(rand() * 8),
        n = (j + 1) % 8;
      const u = rand() * 0.56 + 0.21,
        v = 0.21 + rand() * 0.5;
      const q = at(slices[1][j], slices[2][j], u),
        r = at(slices[1][n], slices[2][j], u);
      const a = at(q, r, v),
        end = at(slices[2][j], slices[1][n], (1 - u) * 0.78);
      twig(b, a, at(a, end, 0.52), scale * 0.024, 0.001, i % 3 ? '#564e47' : chalk, { id }, 3);
    }
    if (vein) {
      const v1 = at(slices[3][1], slices[3][2], 0.58);
      const v2 = at(slices[3][5], slices[3][6], 0.48);
      const pts = [
        at(slices[1][1], slices[1][2], 0.49),
        at(slices[1][2], slices[2][1], 0.48),
        at(slices[2][1], slices[2][2], 0.43),
        at(slices[2][2], slices[3][1], 0.38),
        v1,
        at(v1, v2, 0.15),
        at(v1, v2, 0.55),
        v2,
      ];
      pts[5] = shift(pts[5], w * 0.136, slope * w * 0.136, 0);
      pts[6] = shift(pts[6], -w * 0.13, -slope * w * 0.13, 0);
      for (let j = 1; j < pts.length; j++) twig(b, pts[j - 1], pts[j], (0.04 + 0.02 * rand()) * scale, 0.032 * scale, chalk, { id }, 5);
    }
    if (!moss) return;
    const sod = nextId();
    // A thick mat follows the leading edge, thinning to yellow lichen dots.
    const count = 3;
    for (let j = 0; j < 3 * count; j++) {
      const t = j / count,
        m = (moss + Math.floor(t)) % 8,
        n = (m + 1) % 8;
      const edge = at(slices[3][m], slices[3][n], t % 1);
      const size = scale * (0.24 + 0.18 * rand());
      let q = at(edge, [0, h, 0], rand() * 0.14);
      shaleInGroup(b, q, [size, 0.35 * size, size * 0.92], olive[j % 3 === 0 ? 1 : 0], sod, rand() * 3);
      q = at(q, [0, h, 0], rand() * 0.22);
      shaleInGroup(b, shift(q, 0, 0.27 * size), [size * 0.9, 0.26 * size, size * 0.91], j % 2 ? '#89972e' : '#a3aa3c', sod, rand() * 3);
      for (let k = 0; k < 3; k++) {
        const c = at(q, [0, h, 0], rand() * 0.8),
          r = scale * (0.038 + 0.11 * rand());
        oval(b, k % 2 ? '#b4a63b' : '#d5b550', c, [r, r * 0.39, r], id, undefined, 6);
      }
    }
  });
}
const chip = new T.DodecahedronGeometry(1);
function shaleInGroup(b, pos, scale, col, id, turn) {
  b.add(chip, col, { pos, scale, id, rot: [0.045, turn, 0.04], kind: K.LEAF });
}
function rubble(b, x, z, r, turn) {
  for (const [u, v, s] of [
    [0, 0, 1],
    [-1.2, 0.31, 0.43],
    [0.74, 0.44, 0.72],
    [-0.7, 1.26, 0.29],
  ]) {
    const a = r * s;
    shale(b, [x + u * r, a * 0.33, z + v * r], [a, a * 0.61, a * 0.98], turn + v * 3, s < 0.48 ? '#b0a496' : '#8a8079');
  }
}
// Rounding on the uphill side, an exposed fracture below the lip.
// The skirt continues underground so the downhill face stays seated.
function erratic(b, pos, w, h, d, turn, seed, tone) {
  const rings = [
    [-0.92, 0.57],
    [-0.21, 0.86],
    [0.04, 0.99],
    [0.35, 1],
    [0.56, 0.94],
    [0.72, 0.83],
    [0.81, 0.74],
    [0.9, 0.55],
    [0.96, 0.32],
    [0.99, 0.14],
  ];
  const n = 28,
    points = [],
    triangles = [];
  for (let j = 0; j < rings.length; j++) {
    const [height, radius] = rings[j];
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const swell = Math.sin(3 * a + seed);
      const cut = T.MathUtils.smoothstep(Math.cos(a + seed * 0.4 + 0.62 * height), 0.62, 0.96);
      const chip = 0.045 * Math.sin(6 * a + seed + j * 0.57);
      const r = radius * (0.953 + 0.068 * swell + chip - cut * (0.07 + 0.08 * Math.cos(j * 0.87)));
      const u = r * Math.sin(a),
        v = r * Math.cos(a);
      const t = Math.max(0, height);
      points.push(
        new T.Vector3(
          w * (u - 0.18 * t),
          h * (height + t * (0.29 * u - 0.19 * v + 0.042 * swell - 0.068 * cut)),
          d * (v + 0.09 * t),
        ),
      );
      if (!j) continue;
      const a0 = (j - 1) * n + i,
        b0 = (j - 1) * n + ((i + 1) % n);
      triangles.push(a0, b0, a0 + n, a0 + n, b0, b0 + n);
      if (j === rings.length - 1) triangles.push(a0 + n, b0 + n, n * rings.length);
    }
  }
  points.push(new T.Vector3(-0.18 * w, h, 0.09 * d));
  // At the steepest scatter site the downhill foot is more than
  // one stone-height above the slope. Tuck a skirt behind the lip.
  const first = points.length;
  for (let i = 0; i < n; i++) {
    const q = points[i],
      j = (i + 1) % n;
    points.push(new T.Vector3(0.76 * q.x, -1.52, 0.76 * q.z));
    triangles.push(first + i, first + j, i, i, first + j, j);
  }
  const stone = new T.BufferGeometry().setFromPoints(points);
  stone.setIndex(triangles);
  stone.computeVertexNormals();
  const start = b.c.length;
  const id = b.add(stone, tone, { pos, rot: [0, turn, 0], kind: K.STONE, seed });
  const damp = new T.Color('#364337'),
    warmth = new T.Color('#cdab87'),
    color = new T.Color();
  triangles.forEach((k, i) => {
    const p = points[k],
      y = p.y / h;
    const at = start + 3 * i;
    color.fromArray(b.c, at).lerp(warmth, 0.33 * T.MathUtils.smoothstep(y, 0.24, 0.91));
    const soil = 1 - T.MathUtils.smoothstep(y + 0.094 * Math.sin(p.z * 19), -0.02, 0.45);
    color.lerp(damp, soil * 0.87).multiplyScalar(0.96 - 0.4 * soil);
    const phase = (Math.PI * 2 * (k % n)) / n;
    const shelter = Math.cos(phase - seed + 2.45) + 0.41 * Math.sin(phase * 4 + seed);
    const sod = T.MathUtils.smoothstep(shelter, 0.52, 1.02) * T.MathUtils.smoothstep(y, 0.48, 0.79);
    color.lerp(damp, 0.8 * sod);
    color.toArray(b.c, at);
  });
  // Grow squat, overlapping tufts in the lee. Root each clump on a
  // real vertex under the top of the stone and tilt it to its surface.
  const moss = new T.IcosahedronGeometry(1);
  const align = new T.Quaternion();
  const normal = new T.Vector3();
  const patch = rng(Math.abs(Math.round(seed * 4921)));
  const colours = ['#556334', '#78853a', '#959747', '#8b9441'];
  moved(b, pos, [0, turn, 0], () => {
    for (let i = 0; i < n; i++) {
      const phase = (i * Math.PI * 2) / n;
      const side = Math.cos(phase - seed + 2.45);
      const height = 0.37 + side * 0.37 + 0.14 * Math.sin(phase * 4 + seed);
      for (let j = 6; j < 10; j++) {
        if (height + 0.45 * patch() < 0.74) continue;
        const k = j * n + i;
        normal.fromBufferAttribute(stone.attributes.normal, k);
        if (normal.y < 0.29) continue;
        align.setFromUnitVectors(new T.Vector3(0, 1, 0), normal);
        const r = w * (0.067 + 0.093 * patch());
        const q = points[k].clone().addScaledVector(normal, -0.125 * r);
        const v = new T.Matrix4().compose(q, align, new T.Vector3(r, 0.34 * r, r * 0.81));
        b.add(moss, colours[Math.floor(patch() * 4)], { id, matrix: v, kind: K.PLAIN });
      }
    }
  });
}

export const boulder = () =>
  model(684, (b) => {
    erratic(b, [-0.116, 0, -0.03], 0.627, 0.685, 0.559, -0.261, -11.52, '#a29b94');
    erratic(b, [0.501, 0, 0.125], 0.349, 0.326, 0.406, 0.42, -14.3, '#938f83');
    fern(b, [0.319, 0.001, 0.483], 0.81, -0.132);
    rubble(b, 0.803, 0.443, 0.102, 0.14);
    rubble(b, -0.492, -0.512, 0.133, 0.37);
    tuft(b, [-0.703, 0.029, -0.274], 0.712, 0.312);
  });
export const outcrop = (spent) =>
  model(113, (b) => {
    crag(b, [-0.281, 0, -0.017], 0.812, 0.424, 0.743, 0.167, '#626b6e', 0.168, 5);
    crag(b, [0.492, 0, 0.096], 0.586, 0.364, 0.598, 0.335, '#777a7a', 0.2);
    crag(b, [-0.525, 0.274, -0.129], 0.445, 0.457, 0.556, -0.134, '#777a73', 0.221, 6, true);
    crag(b, [0.167, 0.371, -0.184], 0.386, 0.493, 0.475, 0.164, '#878b85', 0.16, 3, true);
    crag(b, [0.784, 0.309, -0.176], 0.292, 0.414, 0.474, 0.384, '#817b77', -0.177, 2);
    crag(b, [-0.151, 0.042, 0.507], 0.362, 0.431, 0.255, -0.119, '#777976', 0.2, 7);
    for (const [x, z, k] of [
      [-0.962, 0.427, 1],
      [-0.184, -0.739, 1.12],
      [0.795, 0.604, 0.76],
      [1.075, 0.191, 0.89],
    ])
      tuft(b, [x, 0.011, z], k, x);
    fern(b, [-0.774, 0.004, 0.543], 1.15, 0.36);
    tuft(b, [0.749, 0, -0.692], 0.81, -0.15);
    fern(b, [0.748, 0.001, -0.699], 1.2, 0.19);
    rubble(b, 0.293, 0.813, 0.148, 0.8);
    rubble(b, -1.077, -0.442, 0.144, 0.1);
    rubble(b, 1.025, 0.361, 0.171, 0.22);
    rubble(b, -0.649, 0.768, 0.132, 0.51);
    if (!spent) {
      crag(b, [0.171, 0.792, -0.11], 0.342, 0.253, 0.319, 0.136, '#c7b7a4', 0.119, 0, true);
      crag(b, [-0.319, 0.725, -0.243], 0.206, 0.247, 0.21, -0.221, '#beb8a8', 0.179);
      crag(b, [0.509, 0.302, 0.444], 0.248, 0.308, 0.216, 0.241, '#c6b5a4', 0.157);
      crag(b, [0.733, 0, -0.765], 0.198, 0.239, 0.174, 0.218, '#cdbba9', -0.25);
      crag(b, [-1.08, 0.023, 0.176], 0.193, 0.204, 0.182, 0.124, '#b3aea6', 0.21);
      crag(b, [-0.077, 0.017, 0.855], 0.191, 0.222, 0.153, -0.435, '#c7b9a6', 0.267);
    }
  });
