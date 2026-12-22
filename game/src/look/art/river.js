import { K, nextId, half, linen, ink, straw, plain, sides, twig, rod, moved, loft, leaf, oval, line, shift } from './drawing.js';

const umber = '#61382a',
  chestnut = '#914829',
  cinnamon = '#b96a36',
  bisque = '#edc689';
const mink = '#694537',
  coffee = '#443537',
  cream = '#ebd4ab',
  nose = '#2b2226';

// Cut lengthwise, from the tip of the tail to the neck.
function coat(b, id, tone, rows) {
  moved(b, [0, 0, 0], [half, 0, 0], () =>
    loft(
      b,
      tone,
      rows.map(([z, w, h, y, x = 0]) => [z, w, h, -y, x]),
      { id, sides: 14, kind: K.PAINT },
    ),
  );
}
function face(b, p, tilt, beaver = false) {
  moved(b, p, tilt, () => {
    const id = nextId();
    const fur = beaver ? chestnut : mink,
      light = beaver ? bisque : cream,
      shade = beaver ? umber : coffee;
    const width = beaver ? 0.156 : 0.119,
      f = beaver ? 0.119 : 0.094;
    oval(b, fur, [0, 0, 0], [width, beaver ? 0.147 : 0.104, beaver ? 0.163 : 0.116], id, undefined, 15);
    oval(b, light, [0, -0.057, 0.052], [width * 0.849, beaver ? 0.088 : 0.056, 0.106], id, undefined, 12);
    for (const s of sides) {
      /** @type {[number,number,number]} */
      const ear = [s * width * 0.753, beaver ? 0.113 : 0.061, -0.036];
      oval(b, shade, ear, [beaver ? 0.041 : 0.029, beaver ? 0.045 : 0.03, 0.023], id, [0, s * 0.64, -s * 0.24], 10);
      oval(
        b,
        beaver ? '#e18a55' : '#a96949',
        shift(ear, s * 0.007, 0.002, 0.015),
        [beaver ? 0.026 : 0.019, beaver ? 0.029 : 0.021, 0.013],
        id,
        [0, s * 0.64, -s * 0.24],
        9,
      );
      // The pale stripe over each eye remains legible when only the head clears the water.
      /** @type {[number,number,number]} */
      const eye = [s * width * 0.568, beaver ? 0.036 : 0.023, f];
      oval(b, beaver ? '#c97a41' : '#935f42', shift(eye, 0, 0.01, -0.009), [0.038, 0.043, 0.022], id, [0, s * 0.62, 0], 10);
      oval(b, nose, eye, [0.021, 0.025, 0.02], id, undefined, 10);
      oval(b, '#fffada', shift(eye, s * 0.004, 0.009, 0.017), [0.0064, 0.007, 0.0058], id, undefined, 7);
      const brow = shift(eye, 0, 0.042, -0.007);
      line(b, beaver ? umber : cream, [shift(brow, s * 0.026, -0.008, -0.024), brow, shift(brow, -s * 0.017, -0.003, 0.008)], 0.0051, id);
      /** @type {[number,number,number]} */
      const jowl = [s * width * 0.29, -0.027, f + 0.031];
      oval(b, light, jowl, [width * 0.433, beaver ? 0.063 : 0.045, beaver ? 0.057 : 0.049], id, [0, s * 0.289, s * 0.22], 11);
      for (let j = 0; j < 3; j++) {
        const w = shift(jowl, s * (0.017 + j * 0.006), 0.011 - j * 0.014, beaver ? 0.048 : 0.038);
        oval(b, shade, w, [0.004, 0.004, 0.005], id, undefined, 6);
        const a = shift(w, s * 0.016, 0, 0.002),
          c = shift(w, s * (0.115 - j * 0.012), 0.021 - j * 0.023, -0.006);
        twig(b, a, c, 0.0024, 0.00065, beaver ? '#48312d' : '#fff5c9', { id }, 4);
      }
      const smile = beaver ? 0.2 : 0.165;
      line(
        b,
        shade,
        [
          [0, -0.051, smile],
          [s * 0.026, -0.062, smile],
          [s * 0.061, -0.051, smile - 0.019],
        ],
        0.0034,
        id,
      );
      if (beaver) b.box(0.027, 0.04, 0.022, straw, { id, pos: [s * 0.015, -0.076, 0.193], rot: [-0.196, 0, s * 0.055], ...plain });
    }
    const bridge = f + 0.067;
    oval(b, nose, [0, 0.007, bridge], [0.041, 0.026, 0.027], id, undefined, 10);
    oval(b, '#ab8a75', [-0.009, 0.021, bridge + 0.021], [0.014, 0.006, 0.006], id, undefined, 7);
    twig(b, [0, 0.004, bridge + 0.024], [0, -0.051, bridge + 0.013], 0.004, 0.002, ink, { id }, 5);
    if (beaver) {
      for (let j = 0; j < 3; j++) {
        const x = (j - 1) * 0.024;
        twig(b, [x, 0.132, 0.04], [x + 0.018, 0.161 - Math.abs(x) * 0.61, 0.068], 0.016, 0.001, j ? chestnut : cinnamon, { id }, 6);
      }
    }
  });
}
function paws(b, id, s, x, y, z, swim = false) {
  moved(b, [s * x, y, z], [swim ? 0.474 : 0, swim ? -s * 0.22 : s * 0.118, 0], () => {
    oval(b, swim ? umber : coffee, [0, 0, 0], [0.044, 0.026, 0.068], id);
    for (let j = -1; j <= 1; j++) {
      oval(b, swim ? '#73402b' : '#584038', [j * 0.022, -0.006, 0.05], [0.018, 0.017, 0.034], id, [0, j * 0.145, 0]);
    }
  });
}
function poplar(b) {
  const id = nextId();
  const stem = [
    [0.069, 0.049, 0.534],
    [0, 0.046, 0.519],
    [-0.172, 0.008, 0.354],
    [-0.26, 0.018, 0.073],
    [-0.314, 0.024, -0.255],
  ];
  rod(b, stem, 0.018, '#6e5136', id, K.BARK, 12, 7);
  twig(b, stem[0], [0.088, 0.051, 0.54], 0.018, 0.012, linen, { id }, 7);
  for (const [x, y, z, n] of [
    [-0.186, 0.016, 0.298, 0.67],
    [-0.246, 0.006, 0.091, 0.77],
    [-0.275, 0.021, -0.109, 1],
    [-0.305, 0.025, -0.242, 0.98],
  ]) {
    const p = [x, y, z],
      end = shift(p, -0.081 * n, 0.039 * n, -0.094 * n);
    twig(b, p, end, 0.008, 0.003, umber, { id }, 4);
    for (let j = 0; j < 4; j++) {
      const to = shift(end, 0.104 * n * Math.cos(j * 1.6), 0.102 * n * (1 - j * 0.21), -0.115 * n * (j % 2 ? 0.41 : 1.12));
      leaf(b, end, to, 0.048 * n, ['#838e3b', '#b4ad4c', '#538049', '#6c923d'][j], id, 0.01);
      twig(b, end, to, 0.003, 0.001, straw, { id }, 4);
    }
  }
}
export function beaver(part) {
  part('body', null, [0, 0, 0], (b) => {
    const body = nextId();
    coat(b, body, chestnut, [
      [-0.401, 0.072, 0.073, 0.012],
      [-0.341, 0.133, 0.128, 0.021],
      [-0.195, 0.189, 0.176, 0.026],
      [-0.004, 0.198, 0.181, 0.014],
      [0.133, 0.164, 0.156, 0.011],
      [0.253, 0.119, 0.109, 0.04],
      [0.324, 0.087, 0.074, 0.06],
    ]);
    oval(b, '#874226', [0, 0.101, -0.149], [0.144, 0.114, 0.219], body, [0.138, 0, 0], 11);
    for (const s of sides) {
      for (let j = 0; j < 3; j++) {
        const p = [s * 0.184, 0.066 - j * 0.021, -0.147 + j * 0.054];
        twig(b, p, shift(p, -s * 0.001, 0.027, 0.047), 0.006, 0.001, cinnamon, { id: body }, 4);
      }
    }
  });
  part('tail', 'body', [0, 0.012, -0.345], (b) => {
    const tail = nextId();
    // A flattened, crosshatched paddle. Lift it a little above the swimming line.
    moved(b, [0, 0.012, -0.345], [0.238, 0, 0], () => {
      coat(b, tail, '#46383a', [
        [-0.414, 0.01, 0.006, 0.001],
        [-0.387, 0.063, 0.017, 0.002],
        [-0.325, 0.102, 0.024, 0],
        [-0.219, 0.111, 0.03, 0],
        [-0.128, 0.084, 0.032, 0],
        [-0.051, 0.074, 0.046, 0],
        [0.034, 0.087, 0.056, 0],
      ]);
      for (const s of sides)
        for (let j = 0; j < 5; j++) {
          const z = -0.116 - j * 0.052,
            w = j === 0 || j === 4 ? 0.047 : 0.077;
          rod(
            b,
            [
              [-w, 0.019, z - s * 0.049],
              [0, 0.03 - j * 0.001, z],
              [w, 0.021, z + s * 0.049],
            ],
            0.0033,
            '#81634d',
            tail,
            K.PLAIN,
            6,
          );
        }
    });
  });
  part('head', 'body', [0, 0.079, 0.275], (b) => {
    face(b, [0, 0.113, 0.316], [-0.045, -0.175, 0.04], true);
  });
  part('branch', 'head', [0, 0.046, 0.52], poplar);
  for (const s of sides) {
    part('fore' + s, 'body', [s * .124, .012, .127], (b) => {
      const id = nextId();
      oval(b, umber, [s * .126, -.052, .128], [.062, .107, .077], id, [-.21, s * .15, 0], 9);
      paws(b, id, s, .13, -.133, .162, true);
    });
    part('hind' + s, 'body', [s * .12, .019, -.188], (b) => {
      const id = nextId();
      oval(b, umber, [s * .123, -.061, -.202], [.081, .104, .114], id, [.21, s * .13, 0], 10);
      paws(b, id, s, .142, -.136, -.246, true);
    });
  }
}
export function otter(part) {
  // Overlap the sections by one ring, so the fur closes over the flexing joints.
  const rings = [
    [-0.766, 0.009, 0.012, 0.131, 0.192],
    [-0.74, 0.025, 0.028, 0.092, 0.19],
    [-0.639, 0.043, 0.041, 0.046, 0.138],
    [-0.511, 0.062, 0.052, 0.061, 0.066],
    [-0.393, 0.067, 0.074, 0.125, 0.019],
    [-0.312, 0.089, 0.092, 0.191],
    [-0.226, 0.111, 0.112, 0.204],
    [-0.141, 0.119, 0.121, 0.205],
    [-0.042, 0.108, 0.118, 0.186],
    [0.081, 0.097, 0.104, 0.18],
    [0.191, 0.108, 0.113, 0.207],
    [0.262, 0.099, 0.117, 0.251],
    [0.324, 0.081, 0.1, 0.327],
    [0.35, 0.06, 0.053, 0.35],
  ];
  const id = nextId();
  part('front', null, [0, 0.17, 0], (b) => {
    coat(b, id, mink, rings.slice(8));
    oval(b, cream, [0, 0.241, 0.291], [0.082, 0.157, 0.07], id, [0.629, 0, 0], 13);
  });
  part('rear', 'front', [0, 0.186, -0.042], (b) => {
    coat(b, id, mink, rings.slice(5, 9));
    oval(b, mink, [0, 0.186, -0.042], [0.109, 0.119, 0.072], id);
  });
  part('tail', 'rear', [0, 0.191, -0.312], (b) => {
    coat(b, id, mink, rings.slice(0, 6));
    oval(b, mink, [0, 0.191, -0.312], [0.09, 0.092, 0.062], id);
  });
  for (const s of sides) {
    const step = s * 0.061;
    const side = s > 0 ? 'L' : 'R';
    part('legR' + side, 'rear', [s * 0.079, 0.165, -0.206], (b) => {
      oval(b, '#624032', [s * 0.077, 0.169, -0.205], [0.067, 0.12, 0.089], id, [-0.34, 0, 0], 11);
      twig(b, [s * 0.092, 0.14, -0.207], [s * 0.099, 0.032, -0.251 - step], 0.046, 0.032, coffee, { id });
      paws(b, id, s, 0.104, 0.026, -0.221 - step);
    });
    part('legF' + side, 'front', [s * 0.08, 0.161, 0.166], (b) => {
      oval(b, mink, [s * 0.071, 0.174, 0.167], [0.049, 0.081, 0.058], id, undefined, 10);
      twig(b, [s * 0.08, 0.161, 0.166], [s * 0.088, 0.033, 0.158 + step], 0.042, 0.031, coffee, { id });
      paws(b, id, s, 0.089, 0.026, 0.177 + step);
    });
  }
  part('head', 'front', [0, 0.34, 0.326], (b) => {
    face(b, [0, 0.37, 0.365], [-0.053, 0.32, -0.136]);
  });
}
