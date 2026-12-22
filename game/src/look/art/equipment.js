import {
  P,
  K,
  model,
  nextId,
  sides,
  half,
  ink,
  leather,
  linen,
  straw,
  gold,
  red,
  dark,
  twig,
  rod,
  shift,
  disc,
  ring,
  stud,
  moved,
  loft,
  oval,
  line,
  leaf,
  ribbon,
  pointBetween,
  plain,
  cloth,
  metal,
  sheet,
} from './drawing.js';
const jade = '#43746b',
  sage = '#758c60',
  tan = '#c08446',
  cord = '#c19961';
const stripe = '#c13624',
  blue = '#366372';

function blanket(b, x, y, z, r, length, rot = [0, 0, 0], col = '#edd6a5', bands = stripe) {
  moved(b, [x, y, z], rot, () => {
    const id = nextId();
    b.cyl(r, r, length, col, { id, pos: [0, 0, 0], rot: [0, 0, half], ...cloth }, 16);
    for (const s of sides) {
      const end = length * s * 0.5;
      /** @type {[number,number,string][]} */
      const straps = [
        [0.4, 0.222, bands],
        [0.778, 0.104, bands],
        [1.58, 0.384, leather],
      ];
      for (const [dist, width, c] of straps) {
        b.cyl(r * 1.016, r * 1.016, r * width, c, { id, pos: [end - s * r * dist, 0, 0], rot: [0, 0, half], ...cloth }, 16);
      }
      disc(b, [end, 0, 0], r * 0.993, r * 0.04, linen, id, [0, 0, half]);
      const path = Array.from({ length: 23 }, (_, i) => {
        const a = (3.6 * Math.PI * i) / 22;
        return [end + 0.025 * r * s, r * (0.055 + (0.82 * i) / 22) * Math.sin(a), r * (0.055 + (0.82 * i) / 22) * Math.cos(a)];
      });
      rod(b, path, 0.045 * r, '#ae7340', id, K.CLOTH, 27);
    }
  });
}
function mug(b, origin, size, rot, tone = red) {
  moved(b, origin, rot, () => {
    const r = size;
    const body = loft(
      b,
      tone,
      [
        [0, r * 0.87, r * 0.87],
        [r * 0.15, r, r],
        [r * 1.86, r, r],
      ],
      { kind: K.PAINT },
    );
    ring(b, [1.04 * r, 1.01 * r, 0], r * 0.64, r * 0.117, tone, body, [0, 0, 0]);
    ring(b, [0, 1.855 * r, 0], r, r * 0.085, linen, body, [half, 0, 0]);
    disc(b, [0, 1.86 * r, 0], r * 0.91, 0.01 * r, '#64362a', body, [0, 0, 0]);
    for (const s of sides)
      twig(b, [s * 0.5 * r, 0.61 * r, 0.89 * r], [0, 1.41 * r, 1.01 * r], 0.079 * r, 0.036 * r, linen, { id: body }, 5);
  });
}
function badge(b, p, r) {
  moved(b, p, [0, 0, 0], () => {
    const id = nextId();
    disc(b, [0, 0, 0], r, 0.008, '#e8b669', id);
    disc(b, [0, 0, 0.004], r * 0.86, 0.006, '#31483d', id);
    for (let t = 0; t < 3; t++)
      b.cone(r * (0.55 - t * 0.101), r * 0.619, linen, { id, pos: [0, (t * 0.283 - 0.17) * r, 0.012], scale: [1, 1, 0.13], ...plain }, 5);
    twig(b, [0, -r * 0.62, 0.012], [0, -r * 0.28, 0.012], 0.003, 0.004, linen, { id });
  });
}
export function satchelShell(b, stowed = false) {
  // Face +z to work on the outside of the pack, then turn it onto the back of the coat.
  const id = loft(
    b,
    jade,
    [
      [0.018, 0.144, 0.112, 0.282],
      [0.043, 0.214, 0.143, 0.279],
      [0.154, 0.24, 0.142, 0.273],
      [0.344, 0.227, 0.128, 0.275],
      [0.438, 0.201, 0.128, 0.267],
      [0.492, 0.145, 0.091, 0.244],
    ],
    { sides: 16 },
  );
  loft(
    b,
    '#70412b',
    [
      [0.012, 0.158, 0.119, 0.282],
      [0.038, 0.216, 0.149, 0.279],
      [0.092, 0.231, 0.152, 0.278],
    ],
    { id, sides: 16 },
  );
  for (const s of sides) {
    const x = s * 0.13;
    b.box(0.033, 0.414, 0.041, leather, { pos: [x, 0.247, 0.16], rot: [-0.04, 0, 0.034 * s], ...cloth });
    if (!stowed)
      rod(
        b,
        [
          [x, 0.44, 0.198],
          [s * 0.144, 0.528, 0.074],
          [s * 0.139, 0.506, -0.112],
          [s * 0.142, 0.414, -0.151],
          [s * 0.155, 0.249, -0.142],
          [s * 0.211, 0.172, 0.024],
          [s * 0.2, 0.148, 0.217],
        ],
        0.022,
        '#704329',
        undefined,
        K.CLOTH,
        17,
        7,
      );
    // A looser green pocket on one side holds the top of a folded field map.
    oval(b, sage, [s * 0.19, 0.184, 0.288], [0.083, 0.132, 0.104], undefined, [0, 0, 0.075 * s], 10);
    ring(b, [s * 0.211, 0.241, 0.288], 0.082, 0.008, leather, undefined, [half, 0, 0], [0.71, 1.22, 1]);
  }
  for (const s of sides) {
    moved(b, [s * 0.108, 0.174, 0.39], [0.061, s * 0.24, 0], () => {
      const pocket = loft(
        b,
        sage,
        [
          [-0.089, 0.062, 0.058],
          [-0.068, 0.096, 0.067],
          [0.063, 0.101, 0.069],
          [0.083, 0.09, 0.054],
        ],
        { sides: 12 },
      );
      loft(
        b,
        '#947042',
        [
          [0.018, 0.102, 0.074],
          [0.087, 0.106, 0.069],
          [0.102, 0.08, 0.048],
        ],
        { id: pocket, sides: 12 },
      );
      b.box(0.036, 0.094, 0.019, leather, { pos: [0, 0.009, 0.076], id: pocket, ...cloth });
      stud(b, [0, -0.015, 0.087], 0.011, pocket);
    });
  }
  const flap = loft(
    b,
    '#c68334',
    [
      [0.286, 0.149, 0.123, 0.316],
      [0.312, 0.227, 0.155, 0.299],
      [0.41, 0.23, 0.15, 0.286],
      [0.474, 0.204, 0.127, 0.267],
      [0.489, 0.157, 0.121, 0.27],
    ],
    { sides: 16 },
  );
  // A stitched edge and two brass tongue buckles hold the bedroll.
  line(
    b,
    '#754324',
    [
      [-0.195, 0.317, 0.378],
      [-0.11, 0.305, 0.431],
      [0, 0.301, 0.456],
      [0.11, 0.305, 0.431],
      [0.195, 0.317, 0.378],
    ],
    0.005,
    flap,
  );
  for (const s of sides) {
    const x = s * 0.122;
    ribbon(
      b,
      '#6b3d2b',
      [
        [x, 0.212, 0.448],
        [x, 0.287, 0.447],
        [x, 0.367, 0.445],
        [x, 0.431, 0.425],
        [x, 0.487, 0.366],
      ],
      0.041,
      flap,
    );
    moved(b, [x, 0.309, 0.455], [0.09, s * 0.102, 0], () => {
      const id = nextId();
      for (const q of sides) {
        b.box(0.065, 0.009, 0.01, gold, { pos: [0, q * 0.026, 0], id, ...metal });
        b.box(0.008, 0.056, 0.01, gold, { pos: [0.029 * q, 0, 0], id, ...metal });
      }
      twig(b, [0, -0.027, 0.005], [0, 0.014, 0.007], 0.004, 0.004, gold, { id });
    });
  }
  badge(b, [0, 0.382, 0.447], 0.053);
  blanket(b, 0, 0.519, 0.296, 0.099, 0.566, [0.015, 0.017, 0.035]);
  for (const [x, z, lean] of [
    [-0.24, 0.253, 0.12],
    [-0.217, 0.318, 0.06],
  ]) {
    const tube = b.cyl(0.035, 0.032, 0.213, linen, { pos: [x, 0.321, z], rot: [-0.14, 0.02, lean], ...cloth }, 10);
    disc(b, [x - 0.01, 0.424, z - 0.014], 0.019, 0.012, tan, tube, [0, 0, 0]);
  }
  // Enamel mug on a brass loop. This hangs clear of the elbows when standing.
  ring(b, [0.234, 0.304, 0.333], 0.028, 0.006, gold, undefined);
  mug(b, [0.262, 0.165, 0.372], 0.062, [0.22, 0.38, -0.182], stripe);
}
function pack(b) {
  moved(b, [0, 0, 0], [0, Math.PI, 0], () => satchelShell(b));
}

export const gear = { bag: () => model(709, pack) };

// A stripped cedar stake. Keep its knots and lashings with the same pen as the pole.
function stake(b, x, z, height, r, slant, side = 1) {
  const head = [x + slant, height, z],
    id = nextId();
  const base = [x, -0.16, z],
    fork = [head[0], height - r * 3, z];
  twig(b, base, head, r * 1.1, r * 0.94, '#885333', { id, kind: K.BARK });
  twig(b, fork, [head[0] + r * side * 2.33, height + r * 0.8, z - 0.02], r * 0.6, r * 0.41, '#835337', { id, kind: K.BARK }, 7);
  twig(b, head, shift(head, 0, 0.013), r * 0.91, r * 0.91, '#ecbf78', { id });
  for (let n = 0; n < 4; n++) {
    ring(
      b,
      [head[0], height - r * (1.7 + 0.416 * n), z],
      r * 1.16,
      r * 0.233,
      n === 1 ? '#be8744' : straw,
      id,
      [half + 0.04 * n, 0.07, 0],
      [1.19, 1, 1],
      K.ROPE,
      10,
    );
  }
  return head;
}

// A brook trout hangs mouth up. The fins and belly wrap around both sides of the model.
function trout(b, origin, twist, length, tone) {
  moved(b, origin, [0, twist, 0.073 * Math.sin(twist * 8)], () => {
    const l = length,
      s = l * 0.192;
    const id = loft(
      b,
      '#a7c2ac',
      [
        [-0.83 * l, 0.34 * s, 0.23 * s, 0, -0.15 * s],
        [-0.68 * l, 0.68 * s, 0.35 * s, 0, -0.075 * s],
        [-0.456 * l, s, 0.514 * s],
        [-0.251 * l, s * 0.896, s * 0.48],
        [-0.12 * l, s * 0.66, s * 0.335],
        [0, s * 0.15, s * 0.156],
      ],
      { kind: K.PLAIN, sides: 12 },
    );
    for (const d of sides) {
      oval(b, tone, [0.46 * s, -l * 0.415, d * s * 0.286], [s * 0.46, l * 0.31, s * 0.199], id, [0, 0, -0.072], 9);
      oval(b, '#f6dfb5', [-0.52 * s, -l * 0.432, d * s * 0.246], [s * 0.4, l * 0.304, s * 0.22], id, [0, 0, 0.06], 8);
      line(
        b,
        '#d96a40',
        [
          [0, -l * 0.18, d * s * 0.433],
          [-0.085 * s, -l * 0.4, d * s * 0.526],
          [-0.124 * s, -l * 0.66, d * s * 0.376],
        ],
        s * 0.071,
        id,
      );
      for (let k = 0; k < 5; k++) {
        const a = k % 2 ? 0.28 : 0.566;
        oval(
          b,
          k % 2 ? red : dark,
          [s * a, -(0.252 + k * 0.071) * l, s * d * (k % 2 ? 0.51 : 0.471)],
          [0.073 * s, 0.091 * s, 0.03 * s],
          id,
          undefined,
          5,
        );
      }
      /** @type {[number,number,number]} */
      const eye = [-0.08 * s, -l * 0.12, d * s * 0.338];
      oval(b, '#ffcf60', eye, [0.182 * s, 0.18 * s, 0.058 * s], id);
      oval(b, ink, shift(eye, 0, 0, d * 0.053 * s), [0.12 * s, 0.126 * s, 0.041 * s], id);
      line(
        b,
        '#43645b',
        [
          [-0.64 * s, -0.217 * l, d * 0.28 * s],
          [0, -0.253 * l, d * 0.49 * s],
          [0.63 * s, -0.204 * l, d * 0.3 * s],
        ],
        0.037 * s,
        id,
      );
      const a = [-0.14 * s, -0.746 * l, 0];
      leaf(b, a, [(-0.19 + 0.7 * d) * s, -1.014 * l, 0], s * 0.29, tone, id, s * 0.121);
      leaf(b, [-0.01 * s, -0.301 * l, d * s * 0.387], [-0.37 * s, -0.481 * l, d * s * 0.738], s * 0.22, '#ce7442', id);
    }
    leaf(b, [s * 0.815, -0.376 * l, 0], [1.32 * s, -0.619 * l, 0], 0.29 * s, tone, id);
    leaf(b, [-0.65 * s, -0.55 * l, 0], [-s, -0.72 * l, 0], 0.183 * s, '#c85b2d', id);
  });
}
function creel(b) {
  moved(b, [0.55, 0, 0.55], [0, -0.424, 0], () => {
    const id = loft(
      b,
      '#bc7c37',
      [
        [0.008, 0.228, 0.162],
        [0.079, 0.266, 0.18],
        [0.302, 0.278, 0.181],
        [0.387, 0.228, 0.166],
      ],
      { kind: K.CANE },
    );
    for (let j = 0; j < 6; j++)
      ring(
        b,
        [0, 0.058 + j * 0.046, 0],
        0.277,
        0.011,
        j % 2 ? '#a35728' : '#edb568',
        id,
        [half, 0, 0],
        [j ? 0.993 : 0.932, 0.643, 1],
        K.CANE,
        16,
      );
    const lid = loft(
      b,
      '#d29d53',
      [
        [0.357, 0.269, 0.19],
        [0.407, 0.276, 0.188],
        [0.432, 0.22, 0.152],
      ],
      { kind: K.CANE },
    );
    ring(b, [0, 0.366, 0], 0.264, 0.026, leather, lid, [half, 0, 0], [1, 0.71, 1], K.CANE);
    oval(b, '#482b24', [0, 0.43, 0], [0.108, 0.011, 0.074], lid);
    for (const d of sides) {
      b.box(0.043, 0.405, 0.026, leather, { pos: [d * 0.136, 0.211, 0.153], rot: [0.023, d * 0.39, 0], id, ...cloth });
      stud(b, [d * 0.131, 0.324, 0.18], 0.015, id, straw);
    }
    rod(
      b,
      [
        [-0.262, 0.316, 0],
        [-0.291, 0.583, -0.033],
        [0.066, 0.653, -0.02],
        [0.273, 0.485, 0.022],
        [0.257, 0.284, 0],
      ],
      0.024,
      leather,
      lid,
      K.CLOTH,
      16,
    );
  });
}
function fishing(b, spent) {
  const lineId = nextId(),
    reel = nextId();
  for (const d of sides) stake(b, d * 0.71, 0.31, 1.379 + d * 0.039, 0.05, 0.066 * d, d);
  /** @returns {[number,number,number]} */
  const strung = (u) => [u, 1.111 + 0.139 * (u / 0.77) ** 2 + 0.05 * u, 0.349 - 0.038 * u];
  const cordPoints = Array.from({ length: 9 }, (_, i) => strung(-0.792 + i * 0.198));
  rod(b, cordPoints, 0.016, '#ad7b42', lineId, K.ROPE);
  // Cork floats and a knot trail over the outside of the rack.
  for (const x of [-0.665, -0.557, 0.511, 0.64]) {
    const knot = strung(x);
    oval(b, Math.abs(x) > 0.58 ? stripe : linen, knot, [0.045, 0.062, 0.061], lineId, [0, 0, x * 0.52], 9);
  }
  rod(
    b,
    [
      [0.735, 1.265, 0.344],
      [0.871, 1.28, 0.345],
      [0.95, 1.127, 0.307],
      [0.824, 0.82, 0.343],
    ],
    0.014,
    cord,
    lineId,
    K.ROPE,
  );
  /** @type {[number,number,number,string][]} */
  const catchList = [
    [-0.383, 0.512, -0.412, blue],
    [-0.001, 0.615, -0.126, '#3f7c70'],
    [0.349, 0.46, 0.202, '#527485'],
  ];
  for (const [x, len, twist, tone] of catchList) {
    const s = strung(x);
    ring(b, shift(s, 0, -0.031, 0), 0.035, 0.01, cord, lineId, [0.12, half, 0]);
    if (!spent) trout(b, shift(s, 0.003, -0.056, 0.012), twist, len, tone);
  }
  creel(b);
  moved(b, [0.352, 0, 0.122], [0, 0, 0], () => {
    stake(b, -0.542, -0.647, 0.682, 0.039, 0.058, -1);
    const foot = [-0.582, 0.344, -0.425],
      top = [0.334, 1.696, -2.594];
    const pole = [foot, [-0.464, 0.574, -0.678], [-0.159, 1.041, -1.285], [0.124, 1.478, -1.952], top];
    for (let i = 0; i < pole.length - 1; i++) {
      const r = 0.027 - i * 0.004;
      twig(b, pole[i], pole[i + 1], r, r - 0.004, '#cd8b35', { kind: K.WOOD, id: reel });
      const a = pointBetween(pole[i], pole[i + 1], 0.803),
        c = pointBetween(pole[i], pole[i + 1], 0.914);
      twig(b, a, c, r * 1.21, r * 1.12, stripe, { id: reel });
    }
    twig(b, foot, pole[1], 0.044, 0.039, leather, { kind: K.WOOD, id: reel });
    const ringAt = [-0.55, 0.428, -0.626];
    disc(b, ringAt, 0.097, 0.083, '#3f554c', reel, [0, 0, half], K.METAL);
    disc(b, shift(ringAt, -0.045), 0.077, 0.016, gold, reel, [0, 0, half]);
    disc(b, shift(ringAt, -0.062), 0.035, 0.036, ink, reel, [0, 0, half]);
    rod(b, [top, [0.292, 1.404, -2.695], [0.243, 0.711, -2.745], [0.224, 0.283, -2.752]], 0.0069, '#645542', lineId, K.ROPE);
    const float = nextId();
    moved(b, [0.218, 0.22, -2.75], [0.13, 0.32, -0.088], () => {
      oval(b, stripe, [0, 0, 0], [0.071, 0.103, 0.071], float, undefined, 12);
      disc(b, [0, 0, 0], 0.073, 0.051, linen, float, [0, 0, 0]);
      twig(b, [0, -0.132, 0], [0, 0.154, 0], 0.011, 0.013, dark, { id: float });
    });
  });
}
gear.fishing = (spent) => model(810, (b) => fishing(b, spent));

// First Fire. One weathered sheet rides the cedar frame. Sew the canvas around the
// ridge so the repair, binding and stripe stay on the cloth at any viewing angle.
function canvasRoof(b) {
  const id = nextId();
  function roof(u, v) {
    const t = Math.min(v, 1),
      lip = Math.max(0, v - 1);
    const smile = Math.max(0, 1 - u * u),
      crease = 0.021 * Math.sin(29 * u + t * 3) + 0.016 * Math.cos(11 * u - t * 3);
    const slack = Math.sin(Math.PI * t);
    const x = 1.87 * u - 0.079 * slack * u;
    const y = 0.066 + t * 2.062 - 0.081 * smile - 0.132 * slack + crease - 1.76 * lip - 36 * lip * lip * 0.17;
    const z = -1.63 + 2.78 * t + 0.079 * Math.sin((t - 0.85) * Math.PI) * slack + 2.085 * lip;
    return [x, y, z];
  }
  // Bend the rafters with the cloth. The roof can be approached from behind.
  const frame = nextId();
  for (const x of [-1.61, -0.969, -0.545, 0.001, 0.56, 1.052, 1.61]) {
    const edge = Math.abs(x) > 1.5;
    const path = Array.from({ length: 11 }, (_, i) => shift(roof(x / 1.87, 0.035 + i * 0.0938), 0, edge ? -0.091 : -0.076, 0.043));
    rod(b, path, edge ? 0.067 : 0.042, edge ? P.bark : '#745433', frame, K.BARK, 16, 7);
  }
  rod(
    b,
    Array.from({ length: 13 }, (_, i) => [(2.034 * (i - 6)) / 6, 1.976 - 0.103 * (1 - ((i - 6) / 6) ** 2), 1.126]),
    0.074,
    P.bark,
    frame,
    K.BARK,
    16,
    8,
  );
  const vs = [0, 0.025, 0.041, 0.14, 0.31, 0.49, 0.67, 0.81, 0.94, 0.977, 1, 1.027, 1.064, 1.078, 1.096];
  const us = Array.from({ length: 33 }, (_, i) => -1 + i / 16);
  sheet(
    b,
    vs.map((v) => us.map((u) => roof(u, v))),
    (i, j) => {
      if (i === 0 || j === 31 || !j || i === 13) return '#295344';
      if (i === 1 || i === 12) return '#e4c185';
      if (i > 9) return '#527355';
      return ['#709168', '#7c976b', '#799065', '#778f6a'][Math.floor(j / 8)];
    },
    id,
  );
  for (const u of [-1, -0.5, 0, 0.5, 1]) {
    const path = vs.map((v) => shift(roof(u, v), 0, 0.005, -0.004));
    rod(b, path, 0.012, u === 1 || u === -1 ? '#295344' : '#556c47', id, K.CLOTH, 32, 6);
  }
  /** @type {[number,number,number,number,string][]} */
  const patches = [
    [-0.584, 0.666, 0.331, 0.184, '#bb9952'],
    [0.525, 0.419, 0.212, 0.101, '#536b49'],
  ];
  for (const [x, z, w, h, color] of patches) {
    const patch = (u, v) => shift(roof(x + u * w + v * 0.043, z + v * h - 0.034 * u), 0, 0.021, -0.021);
    const seq = [0, 0.2, 0.4, 0.6, 0.8, 1];
    sheet(
      b,
      seq.map((row) => seq.map((i) => patch(i, row))),
      color,
      id,
    );
    for (const i of [0.04, 0.96])
      for (const j of [0.11, 0.36, 0.61, 0.86]) {
        twig(b, shift(patch(i, j), 0, 0.005, -0.004), shift(patch(i, j + 0.106), 0, 0.005, -0.004), 0.008, 0.008, linen, { id }, 4);
        twig(b, shift(patch(j, i), 0, 0.005, -0.004), shift(patch(j + 0.106, i), 0, 0.005, -0.004), 0.008, 0.008, linen, { id }, 4);
      }
  }
  // Fold back the west corner and knot it above the stored firewood.
  const rows = [
    [0.39, -1.604, 1.255, 0.262],
    [0.58, -1.531, 1.285, 0.259],
    [0.945, -1.524, 1.23, 0.081],
    [1.29, -1.495, 1.32, 0.22],
    [1.64, -1.394, 1.339, 0.419],
    [1.985, -1.328, 1.217, 0.525],
  ];
  const curtain = nextId();
  sheet(
    b,
    rows.map(([y, x, z, amp]) =>
      Array.from({ length: 13 }, (_, j) => {
        const u = (j - 6) / 6;
        return [
          x + amp * u,
          y - 0.09 * Math.abs(u) * Math.max(0, 1 - y * 1.8),
          z + Math.sin(11 * u + y * 0.25) * (0.031 + 0.097 * amp) - u * u * 0.03,
        ];
      }),
    ),
    (_, j) => (j === 11 ? '#dbb267' : j % 4 === 2 ? '#607847' : '#839763'),
    curtain,
  );
  for (let k = 0; k < 3; k++)
    ring(b, [-1.559, 0.918 + k * 0.032, 1.147], 0.126, 0.021, '#cf9753', curtain, [half, 0, -0.075], [1.34, 1.303, 1], K.ROPE);
  rod(
    b,
    [
      [-1.56, 0.982, 1.211],
      [-1.423, 0.919, 1.187],
      [-1.297, 0.612, 1.165],
      [-1.366, 0.41, 1.125],
    ],
    0.024,
    straw,
    curtain,
    K.ROPE,
  );
}
export function lantern(b, x, y, z, lit = true, glow = 0) {
  moved(b, [x, y, z], [0, 0.112, -0.009], () => {
    const oil = nextId(),
      iron = '#39484a';
    const lens = !lit ? '#718384' : glow ? P.glow : '#ffc139';
    loft(
      b,
      lens,
      [
        [0.06, 0.091, 0.091],
        [0.118, 0.129, 0.129],
        [0.198, 0.122, 0.122],
        [0.309, 0.078, 0.078],
      ],
      { id: oil, sides: 12, kind: K.PLAIN, glow },
    );
    if (lit) oval(b, '#fff4ab', [0, 0.167, 0.056], [0.077, 0.096, 0.078], oil);
    if (lit) oval(b, '#fffad9', [-0.019, 0.193, 0.099], [0.035, 0.067, 0.046], oil);
    loft(
      b,
      '#a83927',
      [
        [0, 0.13, 0.13],
        [0.035, 0.144, 0.144],
        [0.111, 0.118, 0.118],
      ],
      { kind: K.PAINT, sides: 12 },
    );
    loft(
      b,
      '#883324',
      [
        [0.288, 0.153, 0.153],
        [0.318, 0.146, 0.146],
        [0.363, 0.089, 0.089],
        [0.397, 0.068, 0.068],
      ],
      { kind: K.PAINT, sides: 12 },
    );
    for (const s of sides) {
      rod(
        b,
        [
          [0.079 * s, 0.019, 0],
          [0.167 * s, 0.129, 0],
          [0.164 * s, 0.306, 0],
          [s * 0.082, 0.365, 0],
        ],
        0.017,
        iron,
        oil,
        K.METAL,
      );
      rod(
        b,
        [
          [0.083 * s, 0.089, 0.076],
          [0, 0.188, 0.136],
          [-0.069 * s, 0.301, 0.072],
        ],
        0.006,
        iron,
        oil,
        K.METAL,
      );
    }
    rod(
      b,
      [
        [-0.159, 0.264, 0],
        [-0.169, 0.464, 0],
        [0, 0.578, 0],
        [0.169, 0.464, 0],
        [0.159, 0.264, 0],
      ],
      0.013,
      iron,
      oil,
      K.METAL,
      14,
    );
  });
}
export function canoePaddle(b) {
  moved(b, [1.862, 0, 1.365], [-0.047, -0.402, 0.167], () => {
    const id = loft(
      b,
      '#ce843b',
      [
        [0, 0.083, 0.016],
        [0.05, 0.124, 0.026],
        [0.264, 0.149, 0.027],
        [0.489, 0.13, 0.029],
        [0.634, 0.069, 0.028],
        [0.77, 0.033, 0.029],
      ],
      { kind: K.WOOD },
    );
    /** @type {[number,number,number,string][]} */
    const stripes = [
      [0.064, 0.107, 0.126, '#ae3f27'],
      [0.152, 0.041, 0.144, linen],
      [0.213, 0.023, 0.146, red],
    ];
    for (const [y, thickness, r, c] of stripes) {
      loft(
        b,
        c,
        [
          [y - thickness * 0.5, r - 0.003, 0.029],
          [y + thickness * 0.5, r + 0.004, 0.031],
        ],
        { id, kind: K.PAINT },
      );
    }
    twig(b, [0, 0.516, 0], [0, 1.763, 0], 0.038, 0.033, '#e5ad5e', { id, kind: K.WOOD });
    for (const s of sides) twig(b, [0, 0.273, s * 0.026], [0, 0.63, s * 0.031], 0.01, 0.023, '#a25a2d', { id });
    oval(b, '#b66429', [0, 1.776, 0], [0.106, 0.063, 0.043], id);
  });
}
function bed(b) {
  moved(b, [0.085, 0.008, -0.119], [0, -0.054, 0], () => {
    const pillow = nextId();
    b.box(2.367, 0.121, 1.075, '#4b5a3b', { ...cloth, pos: [0.013, 0.06, 0] });
    for (let j = 0; j < 8; j++) {
      const x = (j - 3.5) * 0.299;
      leaf(
        b,
        [x, 0.091, 0.271],
        [x - 0.188 + 0.092 * (j % 3), 0.05, 0.642 - (j % 2) * 0.044],
        0.157,
        j % 2 ? P.pine : P.pineDark,
        pillow,
        0.067,
      );
    }
    b.box(2.234, 0.094, 0.961, '#b38b58', { ...cloth, pos: [0.013, 0.15, 0] });
    // Wool wrapped over the foot and front edge of the bed.
    const quilt = nextId(),
      xx = [-1.11, -1.086, -1.018, -0.972, -0.885, -0.82, -0.719, -0.54, -0.29, 0.08, 0.33, 0.49, 0.541, 0.602, 0.662, 0.721, 0.805];
    const bands = ['#862e21', red, linen, red, linen, red, '#ac3226', '#b93927', red, '#b73a24', red, linen, red, linen, red, '#982c1f'];
    sheet(
      b,
      [
        [-0.51, 0.08],
        [-0.48, 0.216],
        [-0.33, 0.265],
        [0, 0.286],
        [0.298, 0.26],
        [0.438, 0.242],
        [0.563, 0.17],
        [0.539, 0.067],
      ].map(([z, h]) => xx.map((x) => [x, h + Math.cos(17 * x + z) * 0.014, z + 0.031 * Math.cos(11 * x + z * 2.7)])),
      (_, j) => bands[j],
      quilt,
    );
    for (let j = 0; j < 17; j++) {
      const x = -1.039 + 0.101 * j,
        z = 0.546 + 0.031 * Math.cos(11 * x + 1.445);
      twig(b, [x, 0.078, z], [x + 0.03, 0.034, z + 0.036], 0.01, 0.008, j % 2 ? red : linen, { id: quilt }, 5);
    }
    blanket(b, 0.913, 0.318, 0, 0.147, 0.869, [0, half, 0], linen, '#32604e');
  });
}
function shelter(b) {
  const pole = nextId();
  for (const d of sides) {
    stake(b, 1.572 * d, 1.09, 2.286, 0.091, 0.043 * d, d);
    twig(b, [d * 1.629, -0.105, -1.561], [d * 1.615, 0.51, -1.55], 0.053, 0.049, '#995f35', { kind: K.BARK, id: pole });
    rod(
      b,
      [
        [d * 1.847, 0.094, -1.61],
        [d * 1.967, 0.187, -1.722],
        [d * 1.911, 0.023, -1.843],
      ],
      0.019,
      straw,
      pole,
      K.ROPE,
    );
    for (let i = 0; i < 3; i++) {
      const z = 0.332 - i * 0.509,
        y = 1.363 - i * 0.382;
      twig(b, [d * 1.656, -0.089, z], [d * 1.63, y, z], 0.04, 0.039, '#8c552f', { kind: K.BARK, id: pole }, 6);
    }
  }
  for (const s of sides) disc(b, [s * 2.032, 1.976, 1.126], 0.072, 0.017, straw, pole, [0, 0, half]);
  canvasRoof(b);
  bed(b);
  rod(
    b,
    [
      [0.726, 2.013, 1.076],
      [0.726, 1.862, 1.161],
      [0.726, 1.757, 1.158],
    ],
    0.014,
    dark,
    pole,
    K.METAL,
  );
  lantern(b, 0.727, 1.182, 1.158);
  canoePaddle(b);
  // A stump for the mug, and a stack of dry wood under the eave.
  for (let i = 0; i < 6; i++) {
    const x = [-1.862, -1.62, -1.361, -1.743, -1.491, -1.582][i];
    const y = i < 3 ? 0.122 : i < 5 ? 0.327 : 0.509,
      end = 1.61 - 0.142 * (i % 2);
    const id = nextId();
    twig(b, [x, y, 0.865], [x, y, end], 0.139, 0.122, i % 3 ? '#754226' : '#97623a', { id, kind: K.BARK }, 9);
    disc(b, [x, y, end + 0.002], 0.104, 0.013, '#e4b276', id, [half, 0, 0], K.WOOD, 9);
    ring(b, [x, y, end + 0.01], 0.068, 0.005, '#b47746', id, [0, 0, 0], [1, 1, 1], K.WOOD, 10);
  }
  const stump = b.cyl(0.228, 0.278, 0.356, P.bark, { pos: [-0.866, 0.175, 1.041], kind: K.BARK }, 10);
  disc(b, [-0.866, 0.349, 1.041], 0.209, 0.021, '#cf9250', stump, [0, 0, 0], K.WOOD, 10);
  mug(b, [-0.846, 0.361, 1.051], 0.089, [0, -0.107, 0], red);
}
gear.shelter = () => model(911, shelter);
