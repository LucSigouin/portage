import { bindSkin } from '../animals/rig.ts';
import { easeRings, loft, ease, rgb, mixRgb, scaleRgb, noise3, PAINTED } from '../animals/sculpt.ts';
import { THIN } from '../b2/geo.js';
import { T, K, nextId, sides, twig, moved, oval, shift } from './drawing.js';

// Dimensions of the head relative to the neck and nose sections.
const w = 0.12,
  h = 0.094,
  d = 0.148;
const muzzle = 0.365,
  height = 0.37;
const umber = '#61382a';
const mink = '#563833',
  coffee = '#443537',
  cream = '#ead3a5',
  nose = '#2b2226';

// The swimming line runs along +Z in the drawing. Transform both the spine
// and the section axis into the joint frame before painting the rings.
function pelt(
  b,
  id,
  rows,
  paint,
  around,
  steps,
  { slant = 0, bend, hairs = 0, kind = PAINTED.FUR, frame, caps = true } = {},
) {
  const keys = rows.map(([z, rx, ry, y, x = 0, power = 2]) => {
    const p = new T.Vector3(x, y, z);
    if (b.root) p.applyMatrix4(b.root);
    return { at: p.toArray(), rx, ry, power };
  });
  const side = new T.Vector3(1, 0, 0);
  if (b.root) side.transformDirection(b.root);
  const start = b.t.length;
  loft(b, keys, paint, {
    id,
    kind,
    caps,
    around,
    steps,
    side: side.toArray(),
    seed: 0.46,
    slant,
    bend,
    frame: frame ?? ((_p, _t, [u, v]) => [u * 1.86, v * 2.35]),
  });
  // The otter shader samples the full rest position, including depth.
  if (kind === PAINTED.OTTER_COAT) {
    for (let i = start; i < b.t.length; i += 4) b.t[i + 2] = b.p[(i / 4) * 3 + 2];
  }
  if (hairs) for (let j = start + 2; j < b.t.length; j += 4) b.t[j] = hairs;
}

// Reuse the same light and hair direction on both sides of the shoulder
// seam. The grain sweeps from the crown down along each flank.
function coatColour() {
  const brown = rgb(mink);
  const crown = rgb('#261e27');
  const highlight = rgb('#94644a');
  const cheek = rgb('#b97b4e');
  const shade = rgb(coffee);
  const chin = rgb(cream);
  return ([x, y, z], t) => {
    const face = (-z - muzzle) / d;
    const n = noise3(x * 33, y * 40, z * 28, 12);
    const dapples = noise3(28 * x, 43 * y, z * 13 + 8 * y, 83);
    const stripe = t + 0.23 * (n - 0.5) + 0.29 * (dapples - 0.5) + 0.083 * Math.cos(21 * z);
    const ridge = ease(0.38, 0.963, stripe);
    const glint = ease(-0.33, 0.62, stripe) * ease(1, 0.677, stripe);
    const base = mixRgb(mixRgb(brown, crown, ridge), highlight, 0.56 * glint);
    const eye = Math.exp(-(((face - 0.602) * 5.5) ** 2 + ((t - 0.54) * 4.7) ** 2));
    const mask = mixRgb(mixRgb(base, cheek, 0.7 * ease(-0.47, 0.89, face)), shade, 0.92 * eye);
    const bib = ease(0.107, 0.309, -z);
    const edge = -0.954 + 0.64 * bib + 0.663 * ease(0.03, 0.88, face);
    const patch = mixRgb(mask, chin, ease(edge + 0.154, edge - 0.241, stripe) * bib);
    return scaleRgb(patch, 0.59 + 0.48 * n + 0.362 * dapples);
  };
}

// One surface over the shoulder, neck and cheek. A rounded section under
// the jaw turns to a squarer one at the lip. The otter's spine is weighted
// right along the tail so a sculling stroke bends the coat without a join.
function swimmer(b, id, spine) {
  const sections = [
    [-0.285, 0.913, 1.066, -0.36],
    [-0.058, 0.993, 1.04, -0.109],
    [0.215, 0.973, 1, 0.004],
    [0.442, 0.829, 0.849, -0.046],
    [0.601, 0.759, 0.695, -0.094],
    [0.742, 0.708, 0.608, -0.137],
    [0.86, 0.618, 0.527, -0.168],
    [0.935, 0.481, 0.433, -0.189],
    [0.982, 0.27, 0.312, -0.207],
  ];
  const rows = sections.map(([z, r, v, y]) => [
    muzzle + z * d,
    r * w,
    v * h,
    height + y * h,
    0,
    z > 0.74 ? 2.23 : 2.06,
  ]);
  // Stitch the legs directly into the belly. Shared vertices have one
  // normal and one pair of bone weights, even where the shoulder rolls.
  const colour = coatColour();

  const vertices = [],
    triangles = [];
  const vertex = (p, c, weights) => {
    const v = { p, c, weights, n: new T.Vector3(), near: new Set() };
    vertices.push(v);
    return v;
  };
  const tri = (a, b, c) => {
    a.near.add(b).add(c);
    b.near.add(a).add(c);
    c.near.add(a).add(b);
    triangles.push(a, b, c);
  };
  const quad = (a, b, c, d) => {
    tri(a, b, c);
    tri(a, c, d);
  };
  const rings = easeRings(
    [...spine, ...rows].map(([z, rx, ry, y, x = 0, power = 2]) => ({ at: [-x, y, -z], rx, ry, power })),
    2,
  );
  const centres = rings.map((row) => new T.Vector3(...row.at));
  const side = new T.Vector3(-1, 0, 0);

  const coat = rings.map(({ rx, ry, power }, i) => {
    const p = centres[i],
      prev = centres[Math.max(0, i - 1)],
      next = centres[Math.min(i + 1, centres.length - 1)];

    const axis = next.clone().sub(prev).normalize();
    const up = axis.clone().cross(side).normalize();
    const across = up.clone().cross(axis);
    const shape = (x) => Math.sign(x) * Math.abs(x) ** (2 / power);
    return Array.from({ length: 20 }, (_, j) => {
      const angle = (j * Math.PI) / 10;
      const rise = Math.sin(angle);
      const point = p
        .clone()
        .addScaledVector(up, ry * shape(rise))
        .addScaledVector(across, rx * shape(Math.cos(angle)));
      const z = point.z;
      const reach = -z + 0.61 * (point.y - 0.259);
      const weights =
        z > 0.455
          ? ['tail', 'tailTip', ease(0.455, 0.704, z)]
          : z > 0.18
            ? ['rear', 'tail', ease(0.18, 0.455, z)]
            : z > -0.09
              ? ['front', 'rear', ease(-0.09, 0.153, z)]
              : ['front', 'head', ease(0.088, 0.406, reach)];

      return vertex(point, colour(point.toArray(), rise), weights);
    });
  });
  // Open four-by-four windows on the underside of the coat.
  const openings = [];
  for (const s of sides)
    for (const back of [true, false]) {
      openings.push({ s, back, i: back ? 10 : 18, j: s > 0 ? 16 : 10 });
    }
  for (let i = 0; i < coat.length - 1; i++)
    for (let j = 0; j < 20; j++) {
      if (openings.some((o) => i >= o.i && i < o.i + 4 && j >= o.j && j < o.j + 4)) continue;
      const k = (j + 1) % 20;
      quad(coat[i][j], coat[i][k], coat[i + 1][k], coat[i + 1][j]);
    }
  for (const end of [0, coat.length - 1]) {
    const ring = coat[end];
    for (let j = 1; j < 19; j++) {
      if (end === 0) tri(ring[0], ring[j + 1], ring[j]);
      else tri(ring[0], ring[j], ring[j + 1]);
    }
  }
  const cuff = rgb('#3e2d2c');
  for (const { s, back, i, j } of openings) {
    const socket = back ? 'rear' : 'front';
    const bone = (back ? 'legR' : 'legF') + (s > 0 ? 'L' : 'R');
    const step = s * 0.023;
    const z = back ? -0.225 - step : 0.177 + step;
    const x = back ? 0.103 : 0.089;
    const rim = [];
    // The first point on each loop lies on the outside of the limb.
    for (let k = 0; k < 16; k++) {
      const a = Math.min(2, Math.max(-2, 4 - Math.abs(((k + 4) % 16) - 8)));
      const b = Math.min(2, Math.max(-2, Math.abs(k - 8) - 4));
      rim.push(coat[i + 2 + a][(j + 2 + s * b) % 20]);
    }
    const layers = back
      ? [
          [0.083, 0.144, -0.19, 0.057, 0.077, 0.2],
          [0.095, 0.104, -0.204 - 0.39 * step, 0.046, 0.052, 0.54],
          [0.099, 0.071, -0.227 - 0.88 * step, 0.034, 0.039, 0.89],
          [x, 0.049, z - 0.009, 0.03, 0.034, 1],
        ]
      : [
          [0.074, 0.138, 0.158, 0.046, 0.054, 0.21],
          [0.081, 0.103, 0.147 + 0.38 * step, 0.038, 0.04, 0.56],
          [0.086, 0.073, 0.153 + 0.77 * step, 0.03, 0.033, 0.89],
          [x, 0.048, z - 0.012, 0.029, 0.032, 1],
        ];
    const wide = back ? 1.103 : 0.956;
    const length = back ? 0.081 : 0.068;
    // Carry the same skin over the wrist. Turn the loop forward to form
    // the heel and arch, then fan it flat into the web beneath the toes.
    layers.push(
      [x, 0.036, z - 0.008, 0.031, 0.031, 1, 0.332, 0.3],
      [x, 0.024, z - 0.002, 0.034 * wide, 0.028, 1, 0.881, 0.754],
      [x, 0.022, z + 0.015, 0.042 * wide, 0.021, 1, 1.41, 1],
      [x, 0.017, z + length * 0.46, 0.046 * wide, 0.016, 1, 1.57, 1],
      [x, 0.013, z + length * 0.689, 0.045 * wide, 0.0118, 1, 1.57, 1],
      [x, 0.013, z + length * 0.81, 0.035 * wide, 0.008, 1, 1.57, 1],
    );
    let prev = rim;
    for (const [cx, y, cz, rx, rz, t, angle = 0, weight = 0] of layers) {
      const ring = rim.map((_, k) => {
        const a = (k * Math.PI) / 8;
        const f = rz * Math.sin(a);
        const spread = Math.max(0, cz - z) * (back ? 0.19 : 0.09);
        const point = new T.Vector3(
          -s * (cx + spread + rx * Math.cos(a)),
          y + f * Math.sin(angle),
          -cz - f * Math.cos(angle),
        );
        const c = mixRgb(colour(point.toArray(), (y - 0.196) / 0.119), cuff, ease(0.141, 0.026, y));
        return vertex(point, c, weight ? [bone, 'paw' + bone, weight] : [socket, bone, t]);
      });
      for (let k = 0; k < 16; k++) {
        const l = (k + 1) % 16;
        if (s > 0) quad(prev[k], prev[l], ring[l], ring[k]);
        else quad(prev[l], prev[k], ring[k], ring[l]);
      }
      prev = ring;
    }
    for (let k = 1; k < 15; k++) {
      if (s > 0) tri(prev[0], prev[k], prev[k + 1]);
      else tri(prev[0], prev[k + 1], prev[k]);
    }
  }
  // Fair the shoulder transitions before deriving normals. Work in
  // simultaneous passes, preserving the toes and the high ridge.
  const fair = vertices.filter((v) => Math.abs(v.p.z) < 0.33 && v.p.y < 0.218 && v.p.y > 0.031);
  for (let pass = 0; pass < 4; pass++) {
    for (const v of fair) {
      v.n.set(0, 0, 0);
      for (const o of v.near) v.n.add(o.p);
      v.n.divideScalar(v.near.size);
    }
    for (const v of fair) v.p.lerp(v.n, 0.57 * ease(0.218, 0.169, v.p.y) * ease(0.031, 0.072, v.p.y));
  }
  for (const v of vertices) v.n.set(0, 0, 0);
  for (let k = 0; k < triangles.length; k += 3) {
    const a = triangles[k],
      b = triangles[k + 1],
      c = triangles[k + 2];
    const n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).normalize();
    a.n.add(n);
    b.n.add(n);
    c.n.add(n);
  }
  for (const v of vertices) v.n.normalize();
  // The builder expands faces in order. Bind in the same order so that
  // duplicated corners on either side of a triangle share the same weights.
  let corner = 0;
  bindSkin(
    b,
    () => triangles[corner++].weights,
    () => {
      for (const { p, n, c } of triangles) {
        b.p.push(p.x, p.y, p.z);
        b.n.push(n.x, n.y, n.z);
        b.i.push(id, 0, PAINTED.OTTER_COAT, 0);
        b.t.push(p.x, p.y, p.z, 0.46);
        b.c.push(...c);
      }
    },
  );
}

// A whisker leaves the pad nearly straight, falls with distance and
// tapers to a hairline. Keep the highest arc below the eye when alert.
function whiskers(b, side) {
  const rootDir = new T.Vector3(0, 1, 0).transformDirection(b.root);
  const follicle = rgb(umber);
  // Root spread, elevation, fall, reach and sweep toward the cheek.
  const fan = [
    [0.333, 0.028, 0.023, 0.102, 0.059],
    [0.384, 0.028, 0.038, 0.106, 0.103],
    [0.303, 0.015, 0.027, 0.094, 0.047],
    [0.376, -0.002, 0.053, 0.115, 0.094],
    [0.328, -0.001, 0.069, 0.093, 0.072],
    [0.259, -0.012, 0.059, 0.082, 0.048],
  ];
  for (let j = 0; j < fan.length; j++) {
    const [sx, arch, drop, length, swept] = fan[j];
    const natural = 0.004 * side * Math.sin(5.17 * j + 2);
    const root = [side * w * sx, -h * (0.118 + 0.043 * j), d - 0.005];
    const rings = [];
    const colour = rgb(j === 1 || j === 4 ? '#ffe3aa' : j === 3 ? '#422329' : '#915f45');
    const steps = j % 2 === 0 ? 6 : 5;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const point = new T.Vector3(
        root[0] + (length + natural) * side * t,
        root[1] + (arch + natural) * t - drop * t * t,
        root[2] + (0.069 - 0.002 * j) * t - swept * t * t,
      ).applyMatrix4(b.root);
      const radius = k === 0 ? 0.00047 : 0.00108 * (1 - 0.9 * t);
      rings.push({ at: point.toArray(), rx: radius, ry: radius });
    }
    loft(b, rings, ({ along }) => (along < 0.1 ? follicle : colour), {
      id: THIN,
      kind: K.PLAIN,
      side: rootDir.toArray(),
      seed: 0.9,
      around: 3,
      steps: 1,
      caps: false,
    });
  }
}

function fineLine(b, colour, points, radius, id) {
  b.tube(points, radius, colour, { id, steps: points.length, kind: K.PLAIN, flat: true }, 3);
}

function face(b, p, id) {
  moved(b, p, [0, 0, 0], () => {
    for (const s of sides) {
      earFold(b, id, s);
      // A continuous lens and lid. The small catchlight sits just inside
      // the silhouette even when the head swings away from the camera.
      const eye = [s * w * 0.531, h * 0.342, d * 0.637];
      const er = 0.0194;
      const gaze = [-0.634, s * 0.675, s * 0.213];
      const iris = rgb('#bd6b2d');
      const brow = rgb('#bc8452');
      const lid = rgb('#57332a');
      const pupil = rgb('#14121b');
      // Both lids close along a plane tilted with the brow. The
      // drawing faces +Z, but binding measures the rig's -Z vertices.
      const lids = (_x, y, z) => [
        'lowerLid',
        'upperLid',
        0.5 + (0.86 * (y - p[1] - eye[1]) + 0.51 * (z + p[2] + eye[2])) / 0.06,
      ];
      bindSkin(b, lids, () =>
        moved(b, eye, gaze, () => {
          pelt(
            b,
            id,
            [
              [-0.019, er * 1.38, er * 1.15, 0],
              [0.003, er * 1.27, er * 1.062, 0],
              [0.0084, er * 1.07, er * 0.931, 0],
              [0.011, er * 0.93, er * 0.81, 0],
              [0.0125, er * 0.67, er * 0.63, 0],
              [0.0137, er * 0.28, er * 0.25, 0],
            ],
            ({ along, around }) => {
              if (along < 0.21) return mixRgb(lid, brow, 0.68 * ease(-0.21, 0.92, Math.sin(6.283 * around)));
              if (along < 0.5) return pupil;
              const t = Math.sin(around * 2 * Math.PI);
              return mixRgb(pupil, iris, ease(0.86, 0.6, along) * (0.45 - 0.41 * t));
            },
            14,
            1,
            { kind: K.PLAIN },
          );
          oval(b, '#fff6dc', [0.0034, 0.005, 0.0135], [0.0041, 0.0036, 0.0017], id, [-0.29, 0.15, 0], 7);
          oval(b, '#c68e65', [-0.005, -0.007, 0.0129], [0.0029, 0.0014, 0.0013], id, [0.22, -0.18, -0.4 * s], 5);
          fineLine(
            b,
            '#865039',
            [
              [-s * 0.023, 0.004, 0.004],
              [-s * 0.012, 0.016, 0.006],
              [s * 0.002, 0.019, 0.006],
              [s * 0.019, 0.013, 0.003],
            ],
            0.00165,
            id,
          );
        }),
      );
      const biscuit = rgb('#f6dfb7');
      const fawn = rgb('#b98058');
      const pad = 0.237 * w * s;
      // The two whisker pads round away from a narrow cleft under the nose.
      const lip = [0, -h * 0.39, d + 0.003];
      const cheek = ([x, y, z], normal) => {
        const a = ease(d + 0.002, d - 0.016, -z - p[2]);
        normal.lerp(new T.Vector3(x * 0.79, y - p[1] + h * 0.18, -d * 0.58).normalize(), 0.94 * a).normalize();
      };
      pelt(
        b,
        id,
        [
          [d - 0.063, w * 0.301, h * 0.266, -h * 0.218, pad],
          [d - 0.03, w * 0.341, h * 0.283, -h * 0.228, pad],
          [d - 0.009, w * 0.328, h * 0.248, -h * 0.223, pad],
          [d + 0.003, w * 0.264, h * 0.221, -h * 0.224, pad],
          [d + 0.008, w * 0.158, h * 0.117, -h * 0.223, pad],
          [d + 0.01, w * 0.043, h * 0.048, -h * 0.223, pad],
        ],
        ({ around, along }) => mixRgb(biscuit, fawn, (0.85 - 0.71 * along) * ease(-0.3, 0.82, Math.sin(around * 6.28))),
        14,
        1,
        { bend: cheek, hairs: 0.61, frame: ([x, y, z]) => [x * 3.55 - z * s * 1.83, y * 4.17 - x * s * 0.43] },
      );
      fineLine(
        b,
        '#4f2928',
        [
          lip,
          shift(lip, s * w * 0.135, -h * 0.037, 0.0008),
          shift(lip, s * w * 0.274, -h * 0.043, 0.0008),
          shift(lip, s * w * 0.405, -h * 0.014, -0.003),
          shift(lip, s * w * 0.501, h * 0.069, -0.014),
        ],
        0.00216,
        id,
      );
      // Set the follicle marks into the slope of each cream pad.
      for (const [x, y, z] of [
        [0.023, -0.017, 0.009],
        [0.031, -0.024, 0.0095],
        [0.022, -0.03, 0.007],
      ]) {
        oval(b, '#905638', [s * x, y, d + z], [0.00234, 0.0017, 0.0016], id, [0, s * 0.19, 0], 4);
      }
      whiskers(b, s);
    }
    const bridge = d * 0.994;
    const rim = rgb('#866557'),
      shade = rgb(nose);
    pelt(
      b,
      id,
      [
        [bridge - 0.023, w * 0.217, h * 0.154, 0.008],
        [bridge, w * 0.33, h * 0.192, 0.005, 0, 2.57],
        [bridge + 0.009, w * 0.289, h * 0.163, 0.004, 0, 2.53],
        [bridge + 0.014, w * 0.22, h * 0.122, 0.003],
        [bridge + 0.016, w * 0.112, h * 0.079, 0.003],
      ],
      ({ around }) => mixRgb(shade, rim, 0.77 * ease(0.32, 1, Math.sin(around * 2 * Math.PI))),
      18,
      1,
      { kind: K.PLAIN },
    );
    for (const s of sides) {
      fineLine(
        b,
        '#866452',
        [
          [s * 0.011, 0.006, bridge + 0.015],
          [s * 0.021, 0.011, bridge + 0.014],
          [s * 0.027, 0.01, bridge + 0.012],
          [s * 0.034, 0.005, bridge + 0.009],
        ],
        0.0025,
        id,
      );
      oval(b, '#110f18', [s * 0.021, 0.003, bridge + 0.014], [0.011, 0.0056, 0.0037], id, [0, s * 0.32, s * 0.26], 7);
      oval(b, '#d4aa8a', [s * 0.022, 0.011, bridge + 0.015], [0.006, 0.0019, 0.0019], id, [0, s * 0.31, s * 0.23], 5);
    }
    twig(b, [0, 0.002, bridge + 0.012], [0, -h * 0.39, d + 0.003], 0.00215, 0.00195, '#603729', { id }, 5);
  });
}
function toes(b, id, s, back, x, z) {
  const joint = (back ? 'legR' : 'legF') + (s > 0 ? 'L' : 'R');
  const y = 0.026;

  bindSkin(
    b,
    () => [joint, 'paw' + joint, 1],
    () =>
      moved(b, [s * x, y, z], [0, s * (back ? 0.19 : 0.09), 0], () => {
        const toe = rgb('#482e2b');
        // Spread the back pair into short steering webs. The broad pad
        // and the three longest digits meet the ground at the same height.
        const width = back ? 1.09 : 0.94;
        const length = back ? 0.081 : 0.068;
        const claw = rgb('#79584a');
        const end = rgb('#2d2329');
        for (let j = -2; j <= 2; j++) {
          const u = Math.abs(j + s * 0.23) / 2;
          const tip = length * [0.823, 1.006, 1.091, 1.039, 0.884][2 + j * s];
          const centre = j * width * 0.0189;
          const r = width * (0.0136 - 0.0027 * u);
          // The first ring is inside the web. Fade each tip to a tapered nail.
          pelt(
            b,
            id,
            [
              [length * 0.354, r, 0.012, -0.008, centre * 0.64],
              [tip * 0.739, r * 1.11, 0.013, -0.011, centre * 0.835],
              [tip * 0.926, r * 0.89, 0.0108, -0.014, centre * 0.993],
              [tip, r * 0.54, 0.0055, -0.0165, centre * 1.051],
              [tip + 0.002, 0.0011, 0.0011, -0.02, centre * 1.061],
            ],
            ({ along, around }) => (along > 0.9 ? claw : mixRgb(toe, end, 0.48 - 0.36 * Math.sin(around * 6.28))),
            6,
            1,
            { kind: PAINTED.OTTER_COAT, caps: false, frame: ([x, y]) => [x, y] },
          );
        }
      }),
  );
}
export function otter(part) {
  const rings = [
    [-0.772, 0.006, 0.007, 0.041, 0.125],
    [-0.743, 0.022, 0.019, 0.03, 0.119],
    [-0.64, 0.039, 0.036, 0.037, 0.079],
    [-0.511, 0.061, 0.052, 0.069, 0.031],
    [-0.393, 0.074, 0.071, 0.133, 0.007],
    [-0.312, 0.089, 0.092, 0.191],
    [-0.226, 0.111, 0.112, 0.204],
    [-0.141, 0.119, 0.121, 0.205],
    [-0.042, 0.108, 0.118, 0.186],
    [0.081, 0.097, 0.104, 0.18],
    [0.172, 0.105, 0.121, 0.202],
    [0.237, 0.098, 0.112, 0.243],
    [0.287, 0.091, 0.105, 0.299],
  ];
  const id = nextId();
  part('front', null, [0, 0.17, 0], (b) => swimmer(b, id, rings));
  part('rear', 'front', [0, 0.186, -0.042], () => {});
  part('tail', 'rear', [0, 0.191, -0.312], () => {});
  part('tailTip', 'tail', [0.028, 0.068, -0.512], () => {});
  for (const s of sides) {
    const step = s * 0.023;
    const side = s > 0 ? 'L' : 'R';
    part('legR' + side, 'rear', [s * 0.079, 0.165, -0.206], (b) => toes(b, id, s, true, 0.103, -0.225 - step));
    part('legF' + side, 'front', [s * 0.08, 0.161, 0.166], (b) => toes(b, id, s, false, 0.089, 0.177 + step));
    part('pawlegR' + side, 'legR' + side, [s * 0.103, 0.026, -0.225 - step], () => {});
    part('pawlegF' + side, 'legF' + side, [s * 0.089, 0.026, 0.177 + step], () => {});
  }
  part('head', 'front', [0, 0.34, 0.326], (b) => {
    face(b, [0, height, muzzle], id);
  });
  part('lowerLid', 'head', [0, 0.402, 0.459], () => {});
  part('upperLid', 'head', [0, 0.402, 0.459], () => {});
}

function earFold(b, id, s) {
  // The cupped ear leans back into its own shadow. A dark inner fold
  // leaves a slim reddish rim running round the higher edge.
  const ear = [s * w * 0.839, h * 0.513, -d * 0.286];
  const rot = [-0.24, s * 1.065, -s * 0.37];
  const r = 0.026;
  const shell = rgb('#654134');
  const rim = rgb('#bc8057');
  const hollow = rgb('#392029');
  moved(b, ear, rot, () => {
    pelt(
      b,
      id,
      [
        [-r * 1.06, r * 0.77, r * 0.96, -r * 0.29],
        [-r * 0.21, r * 0.91, r * 1.04, r * 0.02],
        [r * 0.145, r, r * 1.12, 0],
        [r * 0.41, r * 0.816, r * 0.93, 0],
        [r * 0.57, r * 0.61, r * 0.695, -r * 0.02],
        [r * 0.593, r * 0.42, r * 0.43, -r * 0.14],
      ],
      ({ along, around }) => {
        const sun = Math.sin(around * 6.28);
        if (along > 0.93) return hollow;
        if (along < 0.51) return shell;
        return mixRgb(shell, rim, (0.7 + 0.3 * sun) * (along > 0.71 ? 1 : 0.38));
      },
      14,
      1,
      { kind: K.PLAIN },
    );
    fineLine(
      b,
      '#91523b',
      [
        [-0.014 * s, -0.009, 0.016],
        [-0.006 * s, -0.005, 0.017],
        [0.006 * s, -0.003, 0.017],
        [0.012 * s, 0.008, 0.016],
      ],
      0.0028,
      id,
    );
  });
}
