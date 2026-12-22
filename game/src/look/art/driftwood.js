import { T, K, model, nextId, pointBetween, rod, sheet, twig, tau } from './drawing.js';
import { shale } from './finds.js';
import { tuft } from './shore.js';

// Cross sections along a centreline. Transport the frame to keep a strip of bark
// on the same side as the root doubles back. The breaks keep their uneven lips.
function limb(b, path, r, end, tone, bark = false, id = nextId()) {
  const root = end < 0.018;
  const n = r > 0.09 ? 12 : 7,
    m = (path.length - 1) * (root ? 4 : 2);
  const curve = new T.CatmullRomCurve3(path.map((v) => new T.Vector3(...v)));
  const frame = curve.computeFrenetFrames(m, false),
    length = curve.getLength();
  const list = (count, f) => Array.from({ length: count }, (_, i) => f(i));
  const seed = b.rand(),
    phase = seed * tau;
  const rings = list(m + 1, (i) => {
    const u = i / m,
      c = curve.getPointAt(u);
    const radius = (r + (end - r) * (root ? Math.pow(u, 1.28) : u)) * (1 + 0.073 * Math.sin(u * 13));
    return list(n + 1, (j) => {
      const a = (tau * j) / n,
        angle = a + 0.36 * Math.sin(u * 4 + phase) + (root ? 2.34 * u : 0);
      const size = radius * (1 + (root ? 0.166 : 0.09) * Math.sin(3 * a + phase) + 0.043 * Math.cos(7 * a));
      const notch = i === 0 || i === m ? (0.24 * Math.sin(4 * a + phase) + 0.15 * Math.cos(3 * a)) * radius : 0;
      return c
        .clone()
        .addScaledVector(frame.normals[i], size * Math.cos(angle))
        .addScaledVector(frame.binormals[i], size * Math.sin(angle))
        .addScaledVector(frame.tangents[i], notch);
    });
  });
  const peeled = (i, j) =>
    bark && ((j > 3 && j < 7 && i < m * 0.71) || (j > 8 && i > m * 0.45 && i < m - 0.5) || (j === 3 && i > 1 && i < m / 2));
  b.grid(
    rings,
    (i, j) => (peeled(i, j) ? (j % 2 ? '#8b6043' : '#9f7251') : j % 4 === 0 ? '#dcc9a8' : tone),
    () => id,
    { kind: (i, j) => (peeled(i, j) ? K.BARK : K.DRIFT), tex: (i, j) => [(i / m) * length, ((tau * j) / n) * r, 0, seed] },
  );
  for (const i of [0, m]) {
    const lip = rings[i],
      c = curve.getPointAt(i / m),
      radius = i ? end : r;
    const ring = (t) => lip.map((v) => c.clone().lerp(v, t).toArray());
    if (root) {
      sheet(b, [ring(0), ring(1)], tone, id, K.PLAIN);
      continue;
    }
    const core = nextId();
    sheet(
      b,
      [0, 0.21, 0.29, 0.56, 0.62, 0.83, 0.91, 1].map(ring),
      (j) => (j % 2 ? '#ad7f58' : j === 6 ? '#e1c99f' : '#eecba0'),
      core,
      K.PLAIN,
    );
    if (radius > 0.065)
      for (const j of n === 7 ? [1, 5] : [1, 5, 9]) {
        twig(b, lip[j].toArray(), ring(j === 1 ? 0.19 : 0.68)[j], 0.009, 0.0006, '#75513d', { id: core }, 4);
      }
  }
  if (root) {
    // Long pale flutes spiral out of each crotch with a narrow recessed seam.
    for (const j of [0, Math.floor(n * 0.42), Math.floor(n * 0.74)]) {
      const groove = rings.map((row, i) => {
        const u = i / m,
          c = curve.getPointAt(u);
        const p = row[j].clone().lerp(c, -0.026);
        const q = row[j + 1].clone().lerp(c, -0.021);
        const width = 0.026 + 0.139 * Math.sin(u * Math.PI);
        return [p.toArray(), p.clone().lerp(q, width).toArray()];
      });
      sheet(b, groove, j === 0 ? '#986242' : '#fff1cc', id, K.PLAIN);
    }
    return;
  }
  if (r < 0.07) return;
  // Scars taper out into the pale wood. A few shreds curl away from the grain.
  for (let j = 0; j < n; j++) {
    const a = Math.min(m - 2, Math.floor(b.rand() * m * 0.55)),
      len = Math.max(2, Math.floor((m - a) * (0.45 + b.rand() * 0.55)));
    const strand = list(len + 1, (i) => rings[a + i][j].toArray());
    rod(b, strand, r * 0.032, j % 3 ? '#90735d' : '#fff0cb', id, K.PLAIN, len * 2, 4);
    if (bark && j % 3 === 1) {
      const rows = list(len + 1, (i) => {
        const p = strand[i],
          q = rings[a + i][j + 1].toArray();
        const fall = curve.getPointAt((a + i) / m).toArray();
        const t = -0.012 + 0.23 * Math.pow(i / len, 4);
        return [pointBetween(fall, p, 1 + t), pointBetween(fall, pointBetween(p, q, 0.76 - (0.51 * i) / len), 1 + t)];
      });
      sheet(b, rows, '#936343', nextId(), K.BARK);
    }
  }
}

const steps = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));
const bell = (x) => Math.exp(-x * x);

// The drift lodged across the pile and the trunk underneath have a weathered
// branch socket. Bend the grain around its lip, then cut the heart down into
// the wood. The bark and the cracks use the same surface as the pale ridges.
function snag(b, path, trunk = false) {
  const curve = new T.CatmullRomCurve3(path.map((p) => new T.Vector3(...p)));
  const length = curve.getLength(),
    id = nextId(),
    seed = b.rand();
  const station = trunk ? 0.382 : 0.276;
  const span = (trunk ? 0.178 : 0.138) / length;
  const across = trunk ? 0.45 : 0.586;
  const depth = trunk ? 0.115 : 0.094;
  const axis = new T.Vector3(-0.21, 0.256, 0.946).normalize();
  function surface(u, a, offset = 0) {
    const t = curve.getTangentAt(u),
      side = t.clone().cross(axis).normalize();
    const face = side.clone().cross(t);
    const c = curve.getPointAt(u),
      x = (u - station) / span;
    const y = Math.atan2(Math.sin(a), Math.cos(a)) / across;
    // A knot leans along the grain towards the broken tip.
    const v = y - 0.18 * Math.sin(2 * x) + 0.11 * x;
    const d = Math.hypot(x, v * (1 - 0.18 * Math.tanh(x)));
    const base = trunk ? 0.188 - 0.027 * u : 0.091 - 0.052 * u;
    const turn = 1.3 * u + 0.29 * Math.sin(8 * u);
    const flute = 0.068 * Math.sin(a * 3 + turn * 4) + 0.049 * Math.sin(a * 5 - turn * 2);
    const swelling = (trunk ? 0.039 : 0.065) * bell(x * 0.77);
    const r = base * (1 + flute + 0.069 * Math.cos(21 * u)) + swelling + 0.023 * bell((d - 0.77) * 4) - depth * bell(d * 2.14) + offset;
    const bevel = (0.17 * Math.sin(a * 3) + 0.091 * Math.sin(a * 7)) * base * (bell(u * 44) - bell((1 - u) * 44));
    return c
      .addScaledVector(t, bevel)
      .addScaledVector(face, r * Math.cos(a))
      .addScaledVector(side, r * Math.sin(a));
  }
  const n = 24;
  const stations = steps(26, (t) => t)
    .concat(steps(16, (t) => station + span * (t * 2 - 1) * 1.2))
    .sort((a, c) => a - c);
  const rings = stations.map((u) => steps(n, (t) => surface(u, t * tau)));
  b.grid(
    rings,
    (i, j) => {
      const u = stations[i],
        a = ((j + 0.5) * tau) / n;
      if (Math.abs(u - station) < 0.49 * span && Math.cos(a) > 0.922) return '#492f24';
      if (Math.cos(a + u * 5) < -0.49) return trunk ? '#cba579' : '#e4c596';
      return trunk ? '#decaab' : '#f4e3c4';
    },
    () => id,
    { kind: K.DRIFT, tex: (i, j) => [stations[i] * length, ((j * tau) / n) * 0.121, 0, seed] },
  );
  for (const u of [0, 1]) {
    const c = curve.getPointAt(u),
      rim = u ? rings[rings.length - 1] : rings[0];
    const ring = (k) => rim.map((v) => c.clone().lerp(v, k).toArray());
    sheet(
      b,
      [0, 0.19, 0.25, 0.53, 0.59, 0.78, 0.85, 1].map(ring),
      (j) => (j % 2 ? '#9d6745' : j === 6 ? '#cf975d' : '#ecc38a'),
      nextId(),
      K.PLAIN,
    );
    for (const j of [2, 11, 17]) twig(b, ring(1)[j], ring(j === 2 ? 0.22 : 0.64)[j], trunk ? 0.012 : 0.008, 0.001, '#704433', { id }, 5);
  }
  const at = (u, a, r = 0.005) => surface(u, a, r).toArray();
  const eye = (t, q) => {
    const a = t * tau,
      x = q * Math.cos(a) * (1 + 0.083 * Math.sin(3 * a)) + 0.078 * q * Math.sin(a);
    const y = q * Math.sin(a) * (1 + 0.237 * x + 0.041 * Math.sin(3 * a)) + 0.18 * Math.sin(x * 2) - 0.11 * x;
    return at(station + span * x, across * y, 0.014);
  };
  // The dead centre is dark and recessed. A broken ochre line winds out
  // into streaks on the sapwood, leaving a pale shoulder on the high side.
  const socket = nextId();
  sheet(
    b,
    [0, 0.24, 0.39, 0.508, 0.61, 0.69, 0.78, 0.9].map((q) => steps(26, (t) => eye(t, q))),
    (i) => ['#392b29', '#4a3027', '#784a33', '#c27c46', '#814528', '#d89859', '#f4cf90'][i],
    socket,
    K.PLAIN,
  );
  /** @type {[number,number,number,string][]} */
  const contours = [
    [0.087, 0.511, 1.04, '#8c563b'],
    [0.44, 0.934, 0.976, '#a77447'],
    [0.121, 0.39, 1.189, '#fff0cb'],
  ];
  for (const [start, end, k, colour] of contours) {
    rod(
      b,
      steps(15, (t) => eye(start + t * (end - start), k + 0.068 * Math.sin(t * 4))),
      0.005,
      colour,
      id,
      K.PLAIN,
      17,
      4,
    );
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const a0 = s * (0.054 + j * 0.235);
      const pts = steps(28, (t) => {
        const u = 0.014 + t * (0.789 - j * 0.059),
          x = (u - station) / span;
        const a = a0 + s * across * 0.996 * bell(x * 0.799) + 0.096 * Math.sin(u * 19 + j) - 0.53 * (u - station);
        return at(u, a, 0.004);
      });
      rod(b, pts, j === 1 ? 0.006 : 0.004, j === 1 ? '#fff4d7' : j === 0 ? '#946642' : '#b58659', id, K.PLAIN, 31, 4);
    }
  }
  // A swept crescent of bark is still fast to the underside. The ragged
  // leading edge lifts away, showing the warm inner layer of the peel.
  function peel(u, side, amount) {
    const bend = (u - station) / span;
    const a = (trunk ? -1 : 1) * (0.919 + 0.144 * Math.sin(15 * u) + 0.586 * bell(bend * 0.786) + 0.726 * side - 1.029 * (u - station));
    const curl = amount * (0.043 + 0.017 * Math.cos(17 * u)) + 0.004 * Math.sin(side * Math.PI);
    return at(u, a, 0.004 + curl);
  }
  // A dark remnant of the outer rind follows the opposite flank.
  const rind = nextId();
  sheet(
    b,
    steps(29, (t) => {
      const center = 3.131 - 1.14 * t + 0.26 * Math.sin(t * 9);
      const halfWidth = 0.24 + 0.661 * Math.sin(t * 3.08);
      return steps(6, (v, j) =>
        at(0.071 + t * 0.895 + 0.017 * Math.cos(j * 13), center + (2 * v - 1) * halfWidth + 0.036 * Math.cos(79 * t + j), 0.006),
      );
    }),
    (_, j) => ['#bf8153', '#845234', '#935f39', '#794731', '#955a3f', '#a5683e'][j],
    rind,
    K.BARK,
  );
  // One long split follows the raised lip, thinning towards the break.
  sheet(
    b,
    steps(17, (t) => {
      const u = station + span * (0.69 + 1.9 * t);
      const a = 0.129 + 0.05 * Math.sin(13 * t) + 0.096 * Math.cos(t * 4);
      return [at(u, a, 0.016), at(u, a - 0.179 * (1 - t), 0.016)];
    }),
    '#744633',
    socket,
    K.PLAIN,
  );
  const bark = nextId();
  const flap = steps(32, (t) => {
    const u = 0.019 + t * 0.719,
      flare = bell((t - 0.712) * 8) + 0.29 * bell((t - 0.171) * 9);
    return [0, 0.063, 0.21, 0.39, 0.628, 0.87, 1].map((v, j) => {
      const shift = 0.011 * Math.sin(t * 56 + j * 2.4) + Math.pow(t, 6) * 0.075 * Math.cos(j * 11);
      const side = (v - 0.5) * (0.56 + 1.337 * Math.sin(t * Math.PI)) + 0.05 * Math.sin(36 * t);
      return peel(u + shift, side, (1 - v) ** 2 * flare);
    });
  });
  sheet(b, flap, (_, j) => ['#eeb46a', '#844127', '#663922', '#8b4c2e', '#643b2c', '#98613c'][j], bark, K.BARK);
  rod(
    b,
    flap.slice(9, 27).map((row) => row[0]),
    0.006,
    '#f3be74',
    bark,
    K.PLAIN,
    23,
    4,
  );
}

export function driftwood(spent) {
  return model(151, (b) => {
    const ash = '#e0d1ba',
      pearl = '#f3e4ca',
      bone = '#d4bda1';
    const root = (path, r, e = 0.005) => limb(b, path, r, e, pearl);
    snag(
      b,
      [
        [-1.24, 0.19, 0.15],
        [-0.92, 0.175, 0.1],
        [-0.416, 0.186, 0.078],
        [0.13, 0.157, -0.012],
        [0.72, 0.183, -0.16],
        [1.021, 0.266, -0.164],
      ],
      true,
    );
    root(
      [
        [0.54, 0.135, -0.158],
        [0.924, 0.31, -0.148],
        [1.118, 0.542, -0.213],
        [1.119, 0.704, -0.261],
        [1.173, 0.856, -0.176],
        [1.28, 0.914, -0.142],
        [1.33, 0.97, -0.162],
      ],
      0.146,
      0.012,
    );
    root(
      [
        [1.09, 0.58, -0.229],
        [1.218, 0.65, -0.188],
        [1.384, 0.666, -0.244],
        [1.466, 0.756, -0.228],
        [1.53, 0.812, -0.125],
      ],
      0.068,
    );
    root(
      [
        [0.75, 0.201, -0.15],
        [1.05, 0.203, 0.113],
        [1.26, 0.091, 0.334],
        [1.398, 0.027, 0.293],
        [1.49, 0.014, 0.297],
      ],
      0.118,
      0.015,
    );
    root(
      [
        [1.05, 0.18, 0.103],
        [1.188, 0.369, 0.247],
        [1.314, 0.384, 0.346],
        [1.356, 0.443, 0.394],
        [1.342, 0.574, 0.39],
      ],
      0.081,
    );
    root(
      [
        [1.16, 0.839, -0.185],
        [1.087, 0.949, -0.284],
        [1.125, 1.081, -0.366],
        [1.114, 1.158, -0.338],
      ],
      0.049,
    );
    root(
      [
        [0.975, 0.243, -0.19],
        [1.179, 0.263, -0.48],
        [1.086, 0.112, -0.691],
        [1.122, 0.014, -0.816],
      ],
      0.103,
      0.012,
    );
    root(
      [
        [1.13, 0.239, -0.45],
        [1.34, 0.374, -0.531],
        [1.458, 0.274, -0.65],
      ],
      0.062,
    );
    root(
      [
        [0.951, 0.266, -0.187],
        [0.751, 0.451, -0.345],
        [0.756, 0.591, -0.57],
        [0.712, 0.724, -0.591],
        [0.572, 0.77, -0.613],
      ],
      0.086,
      0.009,
    );
    root(
      [
        [0.834, 0.241, -0.092],
        [0.975, 0.424, -0.033],
        [1.126, 0.516, -0.009],
        [1.206, 0.672, -0.102],
        [1.163, 0.769, -0.194],
      ],
      0.069,
      0.012,
    );
    root(
      [
        [1.117, 0.516, -0.011],
        [1.281, 0.567, 0.047],
        [1.353, 0.512, 0.169],
        [1.299, 0.388, 0.331],
      ],
      0.032,
    );
    root(
      [
        [-0.883, 0.226, 0.132],
        [-1.021, 0.343, 0.07],
        [-1.217, 0.381, -0.152],
      ],
      0.088,
      0.045,
    );
    for (const [x, z, k] of [
      [-0.903, 0.515, 0.92],
      [0.918, 0.47, 1.2],
      [-0.78, -0.451, 1.23],
      [0.686, -0.6, 0.89],
      [-1.203, 0.363, 0.7],
    ])
      tuft(b, [x, 0, z], k, x);
    for (const [x, z, r] of [
      [-0.786, 0.613, 0.106],
      [-0.518, 0.59, 0.067],
      [0.87, 0.46, 0.14],
      [0.75, 0.492, 0.069],
      [-0.291, -0.49, 0.17],
      [0.54, -0.541, 0.131],
      [-1.175, -0.162, 0.096],
      [1.17, 0.416, 0.073],
    ]) {
      shale(b, [x, 0.31 * r, z], [r, 0.66 * r, 0.78 * r], z * 8, z > 0.2 ? '#827764' : '#8d8b7e');
    }
    limb(
      b,
      [
        [-0.655, 0.026, 0.701],
        [-0.313, 0.051, 0.598],
        [0.103, 0.024, 0.657],
      ],
      0.036,
      0.019,
      bone,
    );
    if (spent) return;
    limb(
      b,
      [
        [-0.979, 0.132, 0.34],
        [-0.485, 0.117, 0.339],
        [0.232, 0.121, 0.43],
        [0.848, 0.079, 0.318],
      ],
      0.136,
      0.085,
      ash,
      true,
    );
    limb(
      b,
      [
        [-0.713, 0.113, -0.47],
        [-0.273, 0.106, -0.34],
        [0.518, 0.069, -0.473],
      ],
      0.133,
      0.078,
      bone,
    );
    limb(
      b,
      [
        [-1.098, 0.267, -0.553],
        [-0.644, 0.32, -0.354],
        [0.006, 0.393, -0.222],
        [0.448, 0.458, 0.153],
        [0.847, 0.249, 0.482],
      ],
      0.117,
      0.089,
      pearl,
    );
    // The fork and the supporting log share ink across their swollen collar.
    const fork = nextId(),
      crown = nextId();
    limb(
      b,
      [
        [-0.871, 0.244, 0.479],
        [-0.622, 0.312, 0.328],
        [-0.436, 0.419, 0.197],
        [-0.244, 0.457, 0.124],
        [0.093, 0.581, 0.033],
        [0.567, 0.642, -0.106],
        [0.888, 0.758, -0.19],
      ],
      0.129,
      0.074,
      pearl,
      true,
      fork,
    );
    limb(
      b,
      [
        [-0.524, 0.358, 0.244],
        [-0.455, 0.475, 0.215],
        [-0.433, 0.571, 0.231],
        [-0.536, 0.733, 0.2],
        [-0.489, 0.863, 0.118],
        [-0.511, 0.931, 0.126],
      ],
      0.104,
      0.009,
      pearl,
      false,
      fork,
    );
    limb(
      b,
      [
        [-0.44, 0.616, 0.213],
        [-0.324, 0.665, 0.28],
        [-0.27, 0.741, 0.29],
        [-0.26, 0.824, 0.257],
      ],
      0.044,
      0.006,
      ash,
      false,
      fork,
    );
    limb(
      b,
      [
        [0.143, 0.59, 0.057],
        [0.257, 0.767, -0.018],
        [0.281, 0.883, 0.006],
        [0.254, 1.013, -0.063],
        [0.333, 1.157, -0.168],
        [0.432, 1.244, -0.141],
        [0.416, 1.372, -0.173],
      ],
      0.097,
      0.009,
      pearl,
      false,
      crown,
    );
    limb(
      b,
      [
        [0.26, 0.961, -0.059],
        [0.399, 1.029, 0.06],
        [0.531, 1.058, 0.073],
        [0.624, 1.161, 0.146],
      ],
      0.05,
      0.006,
      pearl,
      false,
      crown,
    );
    limb(
      b,
      [
        [0.115, 0.554, 0.068],
        [0.222, 0.712, 0.081],
        [0.329, 0.816, 0.061],
        [0.305, 0.903, -0.012],
        [0.268, 0.966, -0.058],
      ],
      0.061,
      0.008,
      ash,
      false,
      crown,
    );
    snag(b, [
      [0.428, 0.079, 0.643],
      [0.282, 0.263, 0.478],
      [0.216, 0.427, 0.344],
      [0.066, 0.537, 0.203],
      [-0.033, 0.631, 0.059],
      [-0.357, 0.74, -0.316],
      [-0.793, 0.749, -0.352],
    ]);
    limb(
      b,
      [
        [-0.54, 0.267, 0.58],
        [-0.109, 0.307, 0.405],
        [0.35, 0.52, 0.153],
        [0.678, 0.666, 0.015],
      ],
      0.073,
      0.046,
      bone,
    );
  });
}
