import { THIN } from '../b2/geo.js';
import { K, sheet, rod, nextId, twig, tau, half, moved, oval, plain, disc, sides, red } from './drawing.js';
import { tin, cream, iron, up, flat } from './kit.js';

const rust = '#a74e2a',
  ochre = '#d99624',
  steel = '#76898b',
  oil = '#252e38',
  turquoise = '#44847d',
  copper = '#d16a2d';
// Only the left end of the crown is still welded. The other end has
// buckled away, dragging two spindles with it.
function bedstead(b, near) {
  const id = nextId();
  const bar = (path, r, colour, steps) => rod(b, path, r, colour, id, K.METAL, near ? steps : path.length - 1, near ? 4 : 3);
  const brass = '#d7933e';
  const left = [-0.584, 1.48, -0.529];
  const right = [0.82, 0.923, -0.505];
  for (const [x, y, z] of [left, right]) {
    const foot = [x - 0.144, -0.04, z + 0.064];
    bar([foot, [x - 0.058, y * 0.62, z], [x, y, z]], 0.042, iron, 4);
    if (near) {
      twig(b, [x - 0.013, y - 0.117, z], [x, y, z], 0.065, 0.055, rust, { id, ...tin }, 7);
      disc(b, [x, y - 0.02, z], 0.067, 0.021, brass, id, flat, K.METAL, 6);
    }
    if (x < 0) {
      if (near) oval(b, brass, [x, y + 0.069, z], [0.082, 0.098, 0.082], id, undefined, 8);
      else disc(b, [x, y + 0.069, z], 0.081, 0.157, brass, id, flat, K.METAL, 5);
    } else if (near) disc(b, [x, y + 0.002, z], 0.036, 0.011, oil, id, flat, K.PLAIN, 6);
  }
  bar(
    [
      [-0.697, 0.432, -0.491],
      [-0.21, 0.393, -0.491],
      [0.29, 0.278, -0.415],
      [0.737, 0.312, -0.471],
    ],
    0.036,
    rust,
    7,
  );
  bar(
    [
      [-0.595, 1.35, -0.532],
      [-0.342, 1.453, -0.579],
      [-0.104, 1.434, -0.609],
      [0.12, 1.261, -0.6],
      [0.292, 1.233, -0.555],
    ],
    0.045,
    iron,
    9,
  );
  bar(
    [
      [0.806, 0.826, -0.505],
      [0.595, 0.967, -0.521],
      [0.451, 1.153, -0.484],
      [0.375, 1.162, -0.415],
    ],
    0.041,
    rust,
    6,
  );
  for (const [x, y, z, u, h, v] of [
    [-0.474, 1.412, -0.57, -0.531, 0.41, -0.494],
    [-0.256, 1.454, -0.591, -0.307, 0.397, -0.497],
    [-0.055, 1.406, -0.609, -0.093, 0.356, -0.477],
    [0.116, 1.257, -0.6, 0.071, 0.324, -0.44],
    [0.44, 1.15, -0.48, 0.415, 0.282, -0.425],
    [0.607, 0.958, -0.522, 0.576, 0.291, -0.45],
  ]) {
    if (!near) {
      if (x < -0.11 || x > 0.2)
        bar(
          [
            [x, y, z],
            [u, h, v],
          ],
          0.024,
          iron,
          1,
        );
      continue;
    }
    const kink = x > -0.2 && x < 0.2;
    bar(
      [
        [x, y, z],
        [x - 0.008, y - 0.2, z + 0.016],
        [kink ? u - 0.139 : u, 0.714, kink ? v - 0.09 : v],
        [u, h, v],
      ],
      0.021,
      kink ? rust : iron,
      5,
    );
    if (x < -0.11 || x > 0.48) {
      const p = [x - 0.008, y - 0.2, z + 0.016];
      oval(b, brass, p, [0.043, 0.071, 0.043], id, undefined, 5);
      disc(b, p, 0.053, 0.016, rust, id, flat, K.METAL, 5);
    }
  }
  if (!near) return;
  // Verdigris in the shadow of the broken socket. A splinter of
  // bronze peels back from the other end.
  twig(b, [0.389, 1.161, -0.427], [0.363, 1.158, -0.396], 0.047, 0.051, '#54716a', { id, ...tin }, 6);
  sheet(
    b,
    [
      [
        [0.258, 1.249, -0.53],
        [0.28, 1.247, -0.526],
      ],
      [
        [0.246, 1.209, -0.504],
        [0.262, 1.201, -0.49],
      ],
      [
        [0.266, 1.159, -0.467],
        [0.277, 1.156, -0.467],
      ],
    ],
    brass,
    id,
    K.METAL,
  );
  twig(b, [0.224, 1.228, -0.576], [0.302, 1.235, -0.551], 0.056, 0.043, rust, { id, ...tin }, 6);
}

const enamel = '#d9ccab';
function washer(b, near) {
  moved(b, [-0.447, 0.385, 0.067], [-0.174, -0.106, 0.254], () => {
    const id = nextId();
    if (!near) {
      b.box(0.801, 0.841, 0.66, enamel, { id, ...tin });
      const rim = (r, z) =>
        Array.from({ length: 9 }, (_, i) => [r * Math.sin((i * tau) / 8), -0.053 + r * Math.cos((i * tau) / 8), z]);
      sheet(b, [rim(0.33, 0.331), rim(0.252, 0.365), rim(0.0001, 0.347)], (i) => (i ? oil : turquoise), id, K.METAL);
      b.box(0.74, 0.107, 0.035, turquoise, { pos: [0, 0.349, 0.334], id, ...tin });
      return;
    }
    // A lip drawn in section, rolled in on itself above the torn seal.
    // Carry the hollow drum back through the opening in the front skin.
    const hoop = (z, r, crush = 0) =>
      Array.from({ length: 25 }, (_, i) => {
        const a = (i * tau) / 24;
        const dent = crush * (i === 4 ? 0.046 : i === 3 || i === 5 ? 0.019 : 0);
        return [Math.sin(a) * (r - dent), -0.053 + Math.cos(a) * (r - dent), z - dent * 0.72];
      });
    const mouth = hoop(0.33, 0.324);
    const face = mouth.map(([x, y, z]) => {
      const h = y + 0.053;
      const scale = 1 / Math.max(Math.abs(x), Math.abs(h));
      return [x * scale * 0.401, h * scale * 0.367 - 0.053, z];
    });
    sheet(b, [mouth, face], enamel, id, K.PAINT);
    sheet(
      b,
      [
        mouth,
        hoop(0.364, 0.322),
        hoop(0.391, 0.289, 0.62),
        hoop(0.379, 0.265, 1),
        hoop(0.356, 0.253, 0.9),
        hoop(0.329, 0.247, 0.69),
        hoop(0.303, 0.251),
        hoop(0.23, 0.254),
        hoop(0.134, 0.252),
        hoop(0.109, 0.223),
      ],
      (i, j) => [iron, j === 4 || j === 15 ? rust : turquoise, '#73aa9c', steel, oil, iron, '#4b5c62', oil, '#423e37'][i],
      id,
      K.METAL,
    );
    // A dark scalloped back-plate, with a glimpse of the brass bearing.
    sheet(
      b,
      [hoop(0.109, 0.223), hoop(0.116, 0.202), hoop(0.115, 0.163), hoop(0.128, 0.062), hoop(0.138, 0.035)],
      (i, j) => (i === 2 && j % 8 === 3 ? '#596167' : ['#4b5050', j % 2 ? '#20242b' : '#393e42', '#282f38', '#414850'][i]),
      id,
      K.PLAIN,
    );
    disc(b, [0, -0.053, 0.132], 0.038, 0.035, '#a56537', id, up, K.METAL, 6);
    for (const a of [0.72, 2.88, 4.95])
      b.box(0.054, 0.04, 0.162, steel, {
        pos: [0.248 * Math.sin(a), -0.053 + 0.248 * Math.cos(a), 0.211],
        rot: [0, 0, -a],
        id,
        ...tin,
      });

    // Three creases meet under the lid where the right panel caved in.
    for (const s of sides) {
      sheet(
        b,
        [-0.42, -0.12, 0.238, 0.41].map((h, i) =>
          [-0.329, -0.085, 0.233, 0.33].map((z, j) => {
            const d = i === 2 && j === 1 ? 0.092 : i === 1 && j === 2 ? 0.036 : 0;
            return [s * (0.401 - d), h, z];
          }),
        ),
        (i, j) => (i === 0 && j === 0 ? '#a79674' : enamel),
        id,
        K.PAINT,
      );
    }
    b.box(0.8, 0.83, 0.033, '#998d79', { pos: [0, 0, -0.321], id, ...tin });
    b.box(0.797, 0.031, 0.663, '#cebd9b', { pos: [0, 0.405, 0], id, ...tin });
    b.box(0.803, 0.039, 0.674, '#4b3d39', { pos: [0, -0.404, 0], id, ...tin });
    b.box(0.799, 0.111, 0.047, turquoise, { pos: [0, 0.365, 0.315], id, ...tin });
    // Bare iron, then a wet edge of orange around the chips.
    function flake(strip) {
      sheet(
        b,
        strip.map(([x, y, w]) => [
          [x, y, 0.334],
          [x + w * 0.66, y - 0.0003, 0.335],
          [x + w, y, 0.333],
        ]),
        (i, j) => (j ? copper : '#833d27'),
        id,
        K.METAL,
      );
    }
    flake([
      [-0.4, 0.308, 0.081],
      [-0.4, 0.291, 0.094],
      [-0.389, 0.278, 0.019],
      [-0.4, 0.229, 0.042],
      [-0.397, 0.104, 0.006],
    ]);
    flake([
      [-0.322, 0.291, 0.019],
      [-0.327, 0.224, 0.005],
      [-0.323, 0.18, 0.001],
    ]);
    flake([
      [0.391, 0.083, -0.011],
      [0.4, 0.039, -0.06],
      [0.394, 0.028, -0.048],
      [0.392, -0.006, -0.019],
      [0.389, -0.059, -0.004],
    ]);
    flake([
      [0.394, -0.182, -0.003],
      [0.397, -0.265, -0.073],
      [0.399, -0.293, -0.058],
      [0.4, -0.346, -0.139],
      [0.395, -0.385, -0.214],
    ]);
    for (const s of sides) {
      b.box(0.016, 0.685, 0.021, '#895947', { pos: [s * 0.399, -0.035, 0.324], id, ...tin });
      b.box(0.017, 0.024, 0.66, steel, { pos: [s * 0.398, 0.386, 0], id, ...tin });
    }
    b.box(0.767, 0.018, 0.015, '#8c5d3c', { pos: [0, 0.31, 0.337], id, ...tin });
    for (const [x, r] of [
      [0.161, 0.029],
      [0.296, 0.057],
    ]) {
      disc(b, [x, 0.367, 0.341], r + 0.009, 0.013, oil, id, up, K.PLAIN, 9);
      disc(b, [x, 0.367, 0.36], r, 0.035, cream, id, up, K.PLAIN, 9);
      b.box(0.01, r * 0.78, 0.005, iron, { pos: [x - 0.01, 0.367 + r * 0.45, 0.378], rot: [0, 0, 0.43], id, ...tin });
    }
    for (let i = 0; i < 4; i++)
      b.box(0.048, 0.037, 0.032, i ? iron : red, { pos: [-0.321 + i * 0.071, 0.365, 0.347], id, ...tin });
    // Rust bleeds from the control screws and the dial skirt. Its
    // taper follows gravity across the tilt of the washer.
    flake([
      [0.117, 0.303, 0.077],
      [0.146, 0.295, 0.028],
      [0.137, 0.259, 0.014],
      [0.118, 0.193, 0.003],
    ]);
    flake([
      [0.228, 0.307, 0.122],
      [0.224, 0.283, 0.081],
      [0.241, 0.278, 0.034],
      [0.227, 0.215, 0.021],
      [0.202, 0.139, 0.003],
    ]);
    flake([
      [0.315, 0.298, 0.035],
      [0.314, 0.266, 0.016],
      [0.282, 0.168, 0.003],
    ]);
    for (const x of [-0.358, 0.366]) {
      disc(b, [x, 0.381, 0.34], 0.014, 0.007, '#633e2b', id, up, K.PLAIN, 5);
      sheet(
        b,
        [
          [0.374, 0.008, 0.0],
          [0.354, 0.006, -0.006],
          [0.324, 0.001, -0.015],
        ].map(([y, w, u]) => [
          [x + u - w, y, 0.341],
          [x + u + w, y, 0.341],
        ]),
        rust,
        id,
        K.METAL,
      );
    }
    // A fallen access cover on the back, with a torn feed cable.
    b.box(0.609, 0.527, 0.02, steel, { pos: [0.048, -0.045, -0.344], rot: [0, 0, -0.119], id, ...tin });
    for (let i = 0; i < 5; i++) {
      const y = 0.107 - 0.064 * i;
      sheet(
        b,
        [
          [
            [-0.133, y, -0.357],
            [0.266, y - 0.049, -0.357],
          ],
          [
            [-0.133, y - 0.026, -0.369],
            [0.266, y - 0.075, -0.369],
          ],
        ],
        iron,
        id,
        K.METAL,
      );
    }
    rod(
      b,
      [
        [-0.327, 0.265, -0.33],
        [-0.384, 0.111, -0.412],
        [-0.384, -0.236, -0.394],
        [-0.198, -0.36, -0.418],
        [-0.136, -0.274, -0.367],
      ],
      0.016,
      oil,
      id,
      K.PLAIN,
      10,
      4,
    );
    b.box(0.08, 0.067, 0.037, rust, { pos: [-0.327, 0.265, -0.342], id, ...tin });
    // A tide line on the lid where the lid folded over.
    sheet(
      b,
      [
        [-0.395, 0.089],
        [-0.291, 0.046],
        [-0.238, 0.019],
        [-0.11, 0.037],
        [-0.044, 0.016],
        [0.25, 0.018],
        [0.39, 0.004],
      ].map(([x, w]) => [
        [x, 0.423, -0.313],
        [x, 0.423, -0.309 + w * 0.75],
        [x, 0.422, -0.309 + w],
      ]),
      (i, j) => (j ? copper : '#873e25'),
      id,
      K.METAL,
    );
    for (let j = 0; j < 6; j++) {
      const z = -0.226 + 0.08 * j;
      sheet(
        b,
        [
          [-0.371, -0.405],
          [-0.175, -0.41],
          [-0.042, -0.397],
        ].map(([h, x]) => [
          [x, h, z],
          [x - 0.007, h, z + 0.029],
        ]),
        iron,
        id,
        K.METAL,
      );
    }
  });
}

function wheel(b, near) {
  moved(b, [0.68, 0.373, -0.101], [-0.29, 0.117, -0.044], () => {
    const id = nextId();
    if (!near) {
      disc(b, [0, 0, 0], 0.456, 0.26, oil, id, up, K.PLAIN, 10);
      disc(b, [0, 0, 0.131], 0.224, 0.019, rust, id, up, K.METAL, 8);
      return;
    }
    // Deflated casing, pushed up into the rim at the bottom.
    const course = (r, z, n = 20) =>
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (i * tau) / n;
        const h = r * Math.cos(a);
        const flatSpot = Math.max(0, -0.337 - h);
        return [r * Math.sin(a), h + flatSpot * 0.62, z + Math.sign(z) * flatSpot * 0.36];
      });
    sheet(
      b,
      [
        [0.208, 0.103],
        [0.261, 0.151],
        [0.278, 0.139],
        [0.367, 0.139],
        [0.419, 0.11],
        [0.439, 0.091],
        [0.44, -0.094],
        [0.386, -0.13],
        [0.26, -0.14],
        [0.208, -0.091],
      ].map(([r, z]) => course(r, z)),
      (i, j) => (i === 1 || i === 4 ? '#40484a' : j > 7 && j < 13 ? '#443d38' : oil),
      id,
      K.PLAIN,
    );
    for (let i = -7; i <= 7; i++) {
      const a = (i * tau) / 20;
      b.box(0.091, 0.041, 0.205, [2, -5, 7].includes(i) ? '#735039' : '#3e4146', {
        id,
        pos: [0.447 * Math.sin(a), 0.447 * Math.cos(a), 0],
        rot: [0, i % 2 ? 0.19 : -0.19, -a],
        ...plain,
      });
    }
    // Scalloped bolt plate. The missing hub leaves a hole through to the bed bars.
    const rim = [
      [0.225, 0.139],
      [0.183, 0.111],
      [0.164, 0.024],
      [0.071, 0.036],
      [0.06, 0.053],
      [0.059, -0.037],
      [0.17, -0.031],
      [0.198, -0.124],
      [0.219, -0.104],
      [0.225, 0.139],
    ];
    sheet(
      b,
      rim.map(([r, z]) => course(r, z, 12)),
      (i, j) => [copper, rust, ['#743626', rust, '#bc6036', '#783a28'][j % 4], steel, iron, rust, '#6d3323', copper, rust][i],
      id,
      K.METAL,
    );
    for (let i = 0; i < 5; i++) {
      const a = (i * tau) / 5;
      if (i !== 0 && i !== 2) {
        const x = 0.117 * Math.sin(a),
          y = 0.117 * Math.cos(a);
        const length = i === 1 ? 0.068 : i === 3 ? 0.036 : 0.093;
        sheet(
          b,
          [
            [0, 0.023],
            [-0.017, 0.016],
            [-length * 0.77, 0.007],
            [-length, 0.002],
          ].map(([dy, w]) => [
            [x - w + dy * 0.046, y + dy, 0.036],
            [x + w, y + dy, 0.036],
          ]),
          i === 4 ? '#d77d31' : '#642b22',
          id,
          K.METAL,
        );
      }
      disc(
        b,
        [0.117 * Math.sin(a), 0.117 * Math.cos(a), 0.038],
        0.021,
        0.024,
        i === 3 ? oil : i === 4 ? copper : steel,
        id,
        up,
        K.METAL,
        5,
      );
    }
  });
}

// Salvageable brass stove elbow. Each ring turns with the pressed seam
// so the mouth stays round even where the tube changes direction.
function flue(b, near) {
  const id = nextId();
  const rings = [
    [0.188, -0.026, 0.054, 0.083, 0.242],
    [0.044, 0.692, -0.046, 0.077, 0.18],
    [0.018, 0.914, -0.117, 0.094, 0.03],
    [0.057, 1.13, -0.156, 0.098, -0.24],
    [0.116, 1.228, -0.172, 0.105, -0.51],
    [0.205, 1.312, -0.18, 0.106, -1.014],
    [0.31, 1.361, -0.169, 0.108, -1.273],
    [0.46, 1.402, -0.128, 0.114, -1.273],
  ];
  const count = near ? 8 : 6;
  const turn = ([x, y, z, r, t]) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const a = (tau * i) / count;
      const dent = y === 0.914 && i === 1 ? 0.031 : 0;
      const dx = Math.sin(a) * (r - dent);
      return [x + dx * Math.cos(t), y + dx * Math.sin(t), z + Math.cos(a) * (r - dent)];
    });
  if (!near) {
    sheet(b, [rings[0], rings[3], rings[5], rings[7]].map(turn), ochre, id, K.METAL);
    return;
  }
  sheet(b, rings.map(turn), (i, j) => (j === 4 || (j === 1 && i === 2) ? rust : i % 2 ? ochre : '#ecab38'), id, K.METAL);
  // A rust stain below the crimp. Interpolate on the very same fold of
  // the brass, down from the collar and across the flat of the tube.
  const [base, tip] = [turn(rings[1]), turn(rings[2])];
  const stain = (t, u) => tip[0].map((v, j) => v + t * (base[0][j] - v) + u * (tip[1][j] - v) + (j === 2 ? 0.003 : 0));
  sheet(
    b,
    [
      [0.065, 0.04, 0.84],
      [0.151, 0.05, 0.65],
      [0.226, 0.015, 0.27],
      [0.39, 0.03, 0.105],
      [0.474, 0.02, 0.14],
      [0.732, 0.022, 0.061],
    ].map(([t, l, r]) => [stain(t, l), stain(t, l + (r - l) * 0.49), stain(t, r)]),
    (i, j) => (j ? '#b85726' : '#853f24'),
    id,
    K.METAL,
  );
  for (const [x, y, z, r, t] of [rings[2], rings[5], rings[7]]) {
    const lip = (h, w) => turn([x - Math.sin(t) * h, y + Math.cos(t) * h, z, r + w, t]);
    const seam = lip(0.009, -0.011);
    sheet(b, [lip(-0.029, -0.005), lip(-0.021, 0.011), lip(0.006, 0.01), seam], (i) => [rust, '#b55c29', cream][i], id, K.METAL);
    if (x === rings[7][0])
      sheet(
        b,
        [seam, turn([0.341, 1.369, -0.158, 0.075, -1.273]), turn([0.29, 1.363, -0.178, 0.0001, -1.273])],
        oil,
        id,
        K.PLAIN,
      );
  }
}

function petrol(b, near) {
  moved(b, [0.485, 0.305, 0.429], [-0.122, 0.234, -0.225], () => {
    const id = nextId();
    if (!near) {
      b.box(0.531, 0.565, 0.316, red, { id, ...tin });
      for (const s of sides)
        sheet(
          b,
          [-1, 1].map((i) => [
            [i * 0.153, s * i * 0.159, 0.159],
            [i * 0.153, s * i * 0.159 + 0.044, 0.159],
          ]),
          '#87311e',
          id,
          K.METAL,
        );
      rod(
        b,
        [
          [0.168, 0.256, 0],
          [0.122, 0.384, 0],
          [-0.091, 0.391, 0],
          [-0.11, 0.258, 0],
        ],
        0.048,
        red,
        id,
        K.METAL,
        4,
        3,
      );
      return;
    }
    // The lower left corner of the can was struck in from behind.
    const section = (y, w, d, dent = 0) => [
      [-w + 0.051, y, d],
      [w - 0.047, y, d],
      [w, y, d - 0.04],
      [w, y, -d + 0.041],
      [w - 0.047, y, -d],
      [-w + 0.043 + dent, y, -d],
      [-w + dent, y, -d + 0.054],
      [-w + dent * 0.5, y, d - 0.063],
      [-w + 0.051, y, d],
    ];
    sheet(
      b,
      [
        section(-0.301, 0.247, 0.136),
        section(-0.268, 0.275, 0.164),
        section(-0.246, 0.268, 0.157),
        section(-0.161, 0.263, 0.157, 0.08),
        section(0.177, 0.268, 0.157),
        section(0.226, 0.271, 0.16),
        section(0.302, 0.149, 0.118),
        section(0.305, 0.149, 0.0001),
      ],
      (i, j) => (i === 0 ? iron : i === 1 || (j === 5 && i === 2) ? '#883825' : i === 5 ? '#d14f2c' : '#bc3921'),
      id,
      K.PAINT,
    );
    // Fold the underside back under the pressed side seam.
    sheet(
      b,
      [
        [-0.247, 0.081],
        [-0.196, 0.136],
        [0.2, 0.136],
        [0.247, 0.096],
      ].map(([x, d]) => [
        [x, -0.301, d],
        [x, -0.301, -d],
      ]),
      iron,
      id,
      K.METAL,
    );
    for (const s of sides) {
      for (const d of sides) {
        const x = 0.159 * s;
        b.plank([x, 0.137 * d - 0.011, 0.158], [0.039 * s, 0.023 * d - 0.011, 0.16], 0.033, 0.025, '#872c23', { id, ...tin });
      }
    }
    b.box(0.105, 0.057, 0.024, '#913524', { pos: [0, -0.011, 0.16], id, ...tin });
    // Carrying handle with a band of last year's binding still on it.
    rod(
      b,
      [
        [0.183, 0.263, 0],
        [0.127, 0.394, 0],
        [-0.044, 0.397, 0],
        [-0.091, 0.289, 0],
      ],
      0.032,
      red,
      id,
      K.METAL,
      9,
      5,
    );
    twig(b, [0.027, 0.408, 0], [0.082, 0.407, 0], 0.038, 0.039, '#ac854b', { id, ...tin }, 7);
    disc(b, [-0.222, 0.283, 0], 0.06, 0.083, iron, id, [0, 0, 0.674], K.METAL, 9);
    disc(b, [-0.244, 0.311, 0], 0.069, 0.031, '#805139', id, [0, 0, 0.674], K.METAL, 9);
    sheet(
      b,
      [
        [0.032, 0.194, 0.178],
        [0.113, 0.204, 0.132],
        [0.126, 0.21, 0.17],
        [0.18, 0.211, 0.129],
        [0.221, 0.19, 0.17],
      ].map(([x, h, l]) => [
        [x, h, 0.161],
        [x, l, 0.161],
      ]),
      cream,
      id,
      K.PAINT,
    );
    sheet(
      b,
      [
        [-0.21, -0.031],
        [-0.185, -0.048],
        [-0.173, -0.153],
        [-0.153, -0.206],
        [-0.132, -0.193],
        [-0.065, -0.239],
      ].map(([x, y]) => [
        [x, y, 0.16],
        [x, -0.24, 0.16],
      ]),
      '#7e3722',
      id,
      K.METAL,
    );
  });
}

function tins(b, near) {
  // One tin has been opened with a pocket knife. The second is on its
  // side with a crushed seam and the last bit of its paper label.
  for (const upright of [true, false]) {
    const id = nextId();
    const pos = upright ? [-0.182, 0.117, 0.752] : [0.819, 0.089, 0.65];
    const rot = upright ? [0.066, -0.45, -0.121] : [half, -0.529, 0.056];
    const colour = upright ? ochre : turquoise;
    moved(b, pos, rot, () => {
      if (!near) {
        disc(b, [0, 0, 0], 0.098, 0.245, colour, id, flat, K.METAL, 5);
        return;
      }
      const section = (h, r) =>
        Array.from({ length: 9 }, (_, i) => {
          const a = (i * tau) / 8;
          const size = r - (!upright && h > 0 && i === 3 ? 0.041 : 0);
          return [Math.sin(a) * size, h, Math.cos(a) * size];
        });
      sheet(
        b,
        [
          section(-0.117, 0.099),
          section(-0.076, 0.094),
          section(-0.052, 0.095),
          section(0.061, 0.095),
          section(0.093, 0.094),
          section(0.118, 0.099),
          section(0.118, 0.088),
          section(0.04, 0.085),
          section(0.028, 0.0001),
        ],
        (i, j) => [steel, cream, j === 2 || j === 3 ? cream : colour, steel, '#bbc2ae', cream, iron, oil][i],
        id,
        K.METAL,
      );
      if (upright) {
        disc(b, [0, 0.189, -0.132], 0.085, 0.009, steel, id, [0.99, 0, 0.045], K.METAL, 8);
      } else disc(b, [0, -0.113, 0], 0.096, 0.012, iron, id, flat, K.METAL, 7);
    });
  }
}

function weeds(b) {
  const id = nextId();
  // Golden leaves caught at the low edge of the rubber and the old
  // access panel. One lifted side lets light through the folds.
  for (const [x, z, a, l] of [
    [0.463, 0.139, 0.43, 0.107],
    [0.514, 0.14, 1.46, 0.076],
    [0.571, 0.154, -0.68, 0.115],
    [0.811, 0.17, 2.63, 0.088],
    [-0.128, 0.483, 0.59, 0.101],
    [-0.049, 0.529, -1.29, 0.121],
    [-0.521, 0.518, 0.75, 0.098],
    [0.728, -0.409, -0.716, 0.105],
    [0.47, -0.284, 2.48, 0.087],
  ]) {
    const point = (s, w, y) => [x + l * (s * Math.cos(a) - w * Math.sin(a)), y, z + l * (s * Math.sin(a) + w * Math.cos(a))];
    sheet(
      b,
      [
        [point(-0.54, 0, -0.006), point(-0.5, 0.043, -0.003)],
        [point(0, -0.28, 0.04), point(0.017, 0.278, 0.061)],
        [point(0.54, -0.035, 0.046), point(0.526, 0, 0.041)],
      ],
      (i) => (i ? '#b8762c' : '#d99c38'),
      THIN,
      K.LEAF,
    );
  }
  // One tall clump against the rim, broken fans of grasses where the
  // frame meets the bank, and a few blades pushing up through the tread.
  for (const [x, y, z, h, count] of [
    [-0.934, 0.013, 0.16, 0.365, 8],
    [-0.829, 0.012, 0.312, 0.215, 4],
    [-0.646, 0.017, 0.493, 0.205, 4],
    [-0.535, 0.027, 0.458, 0.134, 4],
    [0.026, 0.015, 0.502, 0.259, 6],
    [0.929, 0.005, 0.154, 0.337, 7],
    [0.741, 0.013, 0.149, 0.166, 3],
    [-0.756, 0.008, -0.526, 0.399, 7],
    [0.661, 0.015, -0.486, 0.241, 5],
    [0.743, 0.003, -0.551, 0.173, 3],
    [0.371, 0.005, 0.129, 0.211, 4],
  ]) {
    for (let j = 0; j < count; j++) {
      const a = j * 2.39 + x * 14;
      const size = h * (0.74 + 0.286 * Math.sin(j * 3.76 + x * 17));
      const reach = size * (0.28 + 0.45 * Math.cos(a * 3));
      const w = size * (j % 2 ? 0.084 : 0.123);
      const blade = (f, l, d) => [
        x + reach * f * Math.cos(a) - d * Math.sin(a),
        y + size * l,
        z + reach * f * Math.sin(a) + d * Math.cos(a),
      ];
      sheet(
        b,
        [
          [blade(0.07, -0.16, -w * 0.22), blade(0.09, -0.09, w * 0.22)],
          [blade(0.45, 0.58, -w), blade(0.35, 0.634, w)],
          [blade(1, 1, -0.002), blade(1, 0.997, 0.002)],
        ],
        (i) => (i ? ['#aebb48', '#7e9439', '#c9be60', '#8e9c2a'][j % 4] : j % 2 ? '#4e602c' : '#6b7e32'),
        id,
        K.LEAF,
      );
    }
  }
}

function remains(b, near) {
  bedstead(b, near);
  // Compressed soil is local to each point of contact. The native bank
  // shows through the gaps between the washer, wheel and bedposts.
  const soil = (x, z, rim) => {
    if (!near) rim = rim.filter((_, i) => i % 2 === 0);
    const edge = rim.concat([rim[0]]);
    sheet(
      b,
      [1.27, 1, 0.025].map((k, i) => edge.map(([u, v, h]) => [x + k * u, i === 0 ? -0.066 : i === 1 ? h : h + 0.021, z + k * v])),
      (i, j) => (i ? '#211a22' : j % 3 ? '#403327' : '#59472e'),
      THIN,
      K.PLAIN,
    );
  };
  soil(-0.321, 0.065, [
    [-0.585, 0.241, -0.008],
    [-0.362, 0.31, 0.035],
    [-0.251, 0.451, 0.023],
    [-0.169, 0.321, 0.005],
    [0.071, 0.399, 0.069],
    [0.11, 0.373, 0.052],
    [0.271, 0.373, 0.092],
    [0.371, 0.267, 0.104],
    [0.381, -0.197, 0.084],
    [0.12, -0.291, 0.039],
    [-0.261, -0.398, 0.035],
    [-0.514, -0.192, 0.017],
  ]);
  soil(0.668, -0.04, [
    [-0.465, -0.092, 0.009],
    [-0.358, 0.143, 0.011],
    [-0.181, 0.169, 0.028],
    [0.018, 0.141, 0.057],
    [0.162, 0.136, 0.047],
    [0.355, 0.119, 0.049],
    [0.326, -0.147, 0.026],
    [0.115, -0.241, 0.023],
    [-0.187, -0.279, 0.033],
  ]);
  soil(-0.674, -0.476, [
    [-0.102, 0.055, 0.026],
    [-0.07, 0.114, 0.02],
    [0.109, 0.048, 0.041],
    [0.118, -0.121, 0.016],
    [-0.079, -0.148, 0.009],
  ]);
  washer(b, near);
  wheel(b, near);
  if (near) weeds(b);
}

// A strip of checked flannel snagged across the high shoulder of the
// rail. Cut the last fold on the bias so one corner hangs by a thread.
function rag(b, near) {
  const id = nextId();
  if (!near) {
    sheet(
      b,
      [
        [
          [-0.427, 1.49, -0.56],
          [-0.28, 1.51, -0.56],
        ],
        [
          [-0.441, 1.119, -0.466],
          [-0.305, 1.268, -0.484],
        ],
      ],
      red,
      id,
    );
    return;
  }
  const hem = [
    [1.234, -0.653, -0.305],
    [1.465, -0.652, -0.341],
    [1.499, -0.598, -0.337],
    [1.486, -0.521, -0.34],
    [1.337, -0.498, -0.341],
    [1.302, -0.494, -0.341],
    [1.253, -0.503, -0.353],
    [1.145, -0.469, -0.39],
  ];
  const rows = hem.map(([h, z, x], i) =>
    [-0.066, -0.03, -0.012, 0.042, 0.067].map((u, j) => [
      x + u,
      h + u * (i === 7 ? 1.44 : 0.279),
      z + [0, 0.017, -0.003, 0.011, -0.009][j],
    ]),
  );
  sheet(
    b,
    rows,
    (i, j) => (i === 4 && j === 1 ? cream : i === 4 ? '#db9757' : j === 1 || j === 3 ? '#84332b' : '#cb4828'),
    id,
    K.CLOTH,
  );
}

function loose(b, near) {
  petrol(b, near);
  tins(b, near);
  flue(b, near);
  rag(b, near);
}

export function heap(b, spent) {
  remains(b, true);
  if (!spent) loose(b, true);
}

export function distantHeap(b, stage) {
  remains(b, false);
  stage.fresh(() => loose(b, false));
}
