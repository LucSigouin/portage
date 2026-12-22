import {
  T,
  K,
  nextId,
  model,
  half,
  tau,
  sides,
  ink,
  gold,
  linen,
  leather,
  straw,
  plain,
  metal,
  cloth,
  moved,
  loft,
  oval,
  shift,
  rod,
  twig,
  stud,
  disc,
  ring,
  sheet,
  pointBetween,
} from './drawing.js';
import { TOM_COLOURS as C } from '../tom.ts';
import { crag } from './shore.js';

const skin = '#e6a372',
  cheek = '#c46049',
  hair = '#573327',
  wool = '#778274',
  sock = '#ebdaba';
const seq = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n, i));

function face(b) {
  const w = 0.179,
    h = 0.183,
    d = 0.17;
  const id = oval(b, skin, [0, 0, 0], [w, h, d], undefined, undefined, 28);
  /** @returns {[number,number,number]} */
  const on = (x, y, k = 0.002) => [x, y, d * Math.sqrt(Math.max(0, 1 - (x / w) ** 2 - (y / h) ** 2)) + k];
  oval(b, hair, [0, 0.029, -0.067], [0.185, 0.163, 0.145], id, undefined, 20);
  // Follow his jaw from ear to ear. Dip under the mouth so the smile reads.
  const jaw = (a, t) => {
    const v = -(0.56 - 0.37 * Math.abs(a) ** 1.4 + 0.068 * Math.cos(5 * a)) * (1 - t) - 1.55 * t;
    return [(w + 0.006) * Math.cos(v) * Math.sin(a), (h + 0.009) * Math.sin(v), (d + 0.007) * Math.cos(v) * Math.cos(a)];
  };
  sheet(
    b,
    seq(8, (t) => seq(32, (u) => jaw((u - 0.5) * 3.38, t))),
    C.beard,
    id,
    K.PLAIN,
  );
  for (let i = 0; i < 49; i++) {
    const a = (b.rand() - 0.5) * 2.95,
      t = 0.05 + b.rand() * 0.59;
    twig(b, jaw(a, t), jaw(a + 0.022, t + 0.094), 0.0026, 0.001, i % 3 ? '#422c29' : '#9c7156', { id }, 4);
  }
  for (const s of sides) {
    const x = 0.067 * s;
    oval(b, skin, [0.18 * s, -0.013, 0], [0.034, 0.046, 0.026], id);
    oval(b, cheek, [0.191 * s, -0.016, 0.017], [0.014, 0.022, 0.009], id);
    oval(b, hair, [0.148 * s, 0.048, 0.062], [0.036, 0.066, 0.043], id, [0, 0, 0.32 * s]);
    oval(b, hair, [0.152 * s, -0.012, -0.089], [0.033, 0.059, 0.043], id, [0.29, 0.18, s * 0.37]);
    oval(b, cheek, on(s * 0.105, -0.037), [0.035, 0.016, 0.006], id, [0.26, 0.64 * s, 0], 13);
    const y = s > 0 ? 0.003 : -0.001;
    oval(b, '#2a2b33', on(x, y), [0.019, 0.021, 0.011], id, [0.01, s * 0.35, 0], 14);
    oval(b, '#fff8db', on(x - 0.005, y + 0.007, 0.012), [0.005, 0.005, 0.002], id);
    rod(b, [on(x * 0.72, -0.021), on(x, -0.027), on(x * 1.22, -0.023)], 0.0026, '#a45b47', id);
    rod(b, [on(x * 0.52, 0.052), on(x, 0.049 + (s > 0 ? 0.006 : 0)), on(x * 1.45, 0.036)], 0.009, hair, id);
    for (const dx of [0, 0.014, 0.027])
      oval(b, '#944431', on(x + s * (0.031 + dx), -0.041 + dx * 0.26, 0.008), [0.003, 0.003, 0.003], id, undefined, 6);
  }
  oval(b, '#c06a4b', on(0, -0.024), [0.027, 0.019, 0.023], id, undefined, 13);
  rod(b, [on(-0.043, -0.058), on(-0.018, -0.069), on(0.009, -0.069), on(0.041, -0.062)], 0.0057, '#652e29', id);
  // Slouched spruce toque and the carpenter's flat yellow pencil.
  const cap = loft(
    b,
    C.toque,
    [
      [0.078, 0.174, 0.178, -0.008],
      [0.146, 0.18, 0.17, -0.021],
      [0.225, 0.134, 0.113, -0.052, -0.022],
      [0.256, 0.089, 0.091, -0.092, -0.037],
      [0.248, 0.027, 0.032, -0.154, -0.053],
    ],
    { sides: 20 },
  );
  for (const s of sides)
    rod(
      b,
      [
        [s * 0.116, 0.117, 0.114],
        [s * 0.072 - 0.018, 0.206, 0.055],
        [-0.045, 0.256, -0.076],
      ],
      0.004,
      '#394b40',
      cap,
    );
  moved(b, [0, 0.091, -0.009], [-0.076, 0, -0.031], () => {
    const roll = loft(
      b,
      '#697e55',
      [
        [-0.037, 0.19, 0.187],
        [-0.027, 0.202, 0.196],
        [0.03, 0.199, 0.194],
        [0.044, 0.179, 0.176],
      ],
      { sides: 26 },
    );
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36;
      twig(
        b,
        [0.202 * Math.sin(a), -0.024, 0.196 * Math.cos(a)],
        [0.198 * Math.sin(a + 0.027), 0.027, 0.194 * Math.cos(a + 0.027)],
        0.004,
        0.0029,
        '#44563c',
        { id: roll },
        4,
      );
    }
    b.box(0.047, 0.046, 0.011, '#c39658', { pos: [-0.116, 0.003, 0.161], id: roll, rot: [0, -0.63, 0], ...cloth });
    twig(b, [-0.125, -0.006, 0.16], [-0.116, 0.014, 0.17], 0.005, 0.002, ink, { id: roll }, 4);
  });
  moved(b, [0.186, 0.032, -0.023], [0.41, 0.073, 0.11], () => {
    const pencil = b.box(0.016, 0.023, 0.191, '#ffb52c', { ...plain });
    b.box(0.017, 0.024, 0.028, '#b72e29', { id: pencil, pos: [0, 0, -0.086] });
    twig(b, [0, 0, 0.095], [0, 0, 0.126], 0.012, 0.003, straw, { id: pencil });
    twig(b, [0, 0, 0.118], [0, 0, 0.134], 0.005, 0.002, ink, { id: pencil });
  });
}

// Each row is cut to the chest or the sleeve, keeping the buffalo check
// continuous as the shape leans forward and tapers at the wrist.
function plaid(b, rows, n, id) {
  const colour = (i, j) => (i % 2 ? (j % 2 ? C.check : '#85362d') : j % 2 ? '#83382f' : '#d34228');
  sheet(
    b,
    rows.map(([y, rx, rz, z = 0]) => seq(n, (t) => [rx * Math.sin(t * tau), y, rz * Math.cos(t * tau) + z])),
    colour,
    id,
  );
}
function sleeve(b, a, c, r, lower) {
  const delta = new T.Vector3(...c).sub(new T.Vector3(...a));
  const len = delta.length(),
    rot = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()));
  moved(b, a, [rot.x, rot.y, rot.z], () => {
    const id = nextId();
    plaid(
      b,
      seq(5, (t) => [len * t, r * (1 - 0.21 * t), r * (1 - 0.21 * t)]),
      10,
      id,
    );
    if (lower) {
      loft(
        b,
        C.plaid,
        [
          [len - 0.081, r * 0.93, r * 0.93],
          [len - 0.021, r * 0.88, r * 0.88],
        ],
        { sides: 12 },
      );
      ring(b, [0, len - 0.043, 0], r * 0.91, 0.006, C.check, id, [half, 0, 0]);
      ring(b, [0, len - 0.024, 0], r * 0.88, 0.006, '#df7755', id, [half, 0, 0]);
    }
  });
}

function coat(b) {
  const id = nextId();
  plaid(
    b,
    [
      [0.328, 0.191, 0.162, -0.038],
      [0.403, 0.217, 0.166, -0.034],
      [0.475, 0.206, 0.153, -0.028],
      [0.546, 0.199, 0.147, -0.03],
      [0.618, 0.19, 0.143, -0.023],
      [0.69, 0.192, 0.146, -0.01],
      [0.762, 0.206, 0.153, -0.006],
      [0.834, 0.211, 0.161],
      [0.896, 0.193, 0.146],
      [0.953, 0.118, 0.104],
    ],
    20,
    id,
  );
  loft(b, leather, [
    [0.424, 0.218, 0.169, -0.032],
    [0.462, 0.218, 0.169, -0.032],
  ]);
  b.box(0.073, 0.047, 0.011, gold, { pos: [0, 0.442, 0.141], ...metal });
  b.box(0.054, 0.028, 0.013, ink, { pos: [0, 0.442, 0.145], ...metal });
  rod(
    b,
    [
      [0, 0.448, 0.137],
      [0, 0.578, 0.12],
      [0, 0.765, 0.146],
      [0, 0.889, 0.15],
    ],
    0.012,
    C.plaid,
    id,
  );
  for (const [y, z] of [
    [0.505, 0.132],
    [0.594, 0.131],
    [0.681, 0.146],
    [0.775, 0.158],
    [0.853, 0.164],
  ])
    stud(b, [0, y, z], 0.009, id, straw);
  for (const s of sides) {
    moved(b, [s * 0.093, 0.748, 0.131], [0.012, 0.36 * s, 0.022 * s], () => {
      if (s < 0) {
        b.box(0.089, 0.114, 0.024, '#663630', { pos: [0, 0.036, 0.006], ...plain });
        b.box(0.079, 0.104, 0.027, linen, { pos: [0, 0.037, 0.009], ...plain });
        for (let j = 0; j < 3; j++)
          b.box(0.047 - j * 0.006, 0.004, 0.003, '#8e6957', { pos: [-0.005, 0.06 + j * 0.009, 0.024], id, ...plain });
      }
      sheet(
        b,
        [
          [
            [-0.056, 0.042, 0.027],
            [0.056, 0.042, 0.027],
          ],
          [
            [-0.053, -0.035, 0.025],
            [0.05, -0.035, 0.026],
          ],
          [
            [0, -0.057, 0.02],
            [0.003, -0.057, 0.02],
          ],
        ],
        C.plaid,
        nextId(),
      );
      twig(b, [-0.056, 0.036, 0.031], [0.056, 0.036, 0.031], 0.004, 0.004, C.check, { id });
      stud(b, [0, 0.016, 0.031], 0.008, id, straw);
    });
    sheet(
      b,
      [
        [
          [0.02 * s, 0.902, 0.149],
          [0.086 * s, 0.953, 0.084],
        ],
        [
          [0.089 * s, 0.845, 0.167],
          [0.145 * s, 0.9, 0.106],
        ],
      ],
      '#c44532',
      nextId(),
    );
  }
  disc(b, [0, 0.957, 0.009], 0.096, 0.144, skin, id, [0, 0, 0]);
  // Back hem falls past the seat and the corners are drawn up over his shoulders.
  const wrap = nextId();
  const row = (y, w, d, z, arc, drop) =>
    seq(40, (t) => {
      const a = (t - 0.5) * arc,
        fold = 0.013 * Math.cos(a * 11) * Math.min(1, w * 4);
      return [Math.sin(a) * (w + fold), y + drop * Math.cos(a) + 0.007 * Math.cos(a * 5), z - Math.cos(a) * (d + fold)];
    });
  const panels = [
    row(0.406, 0.349, 0.306, -0.057, 4.12, -0.113),
    row(0.45, 0.347, 0.307, -0.053, 4.14, -0.113),
    row(0.461, 0.345, 0.304, -0.05, 4.14, -0.11),
    row(0.487, 0.343, 0.302, -0.05, 4.17, -0.104),
    row(0.536, 0.34, 0.295, -0.048, 4.2, -0.094),
    row(0.67, 0.345, 0.281, -0.047, 4.38, -0.048),
    row(0.824, 0.324, 0.245, -0.033, 4.94, -0.03),
    row(0.908, 0.263, 0.214, -0.017, 5.23, -0.01),
    row(0.966, 0.164, 0.158, -0.012, 5.56, 0.008),
    row(0.984, 0.11, 0.109, 0, 5.97, 0.021),
  ];
  sheet(b, panels, (i) => [C.stripe, '#63665e', C.stripe, wool, C.blanket, C.blanket, C.blanket, '#a8a390', '#b7af9c'][i], wrap);
  for (let j = 0; j <= 40; j++) {
    const p = panels[0][j];
    twig(b, p, shift(p, 0.008 * Math.sin(j), -0.043 + 0.01 * Math.cos(j * 2), -0.002), 0.007, 0.004, C.stripe, { id: wrap }, 5);
  }
  for (const j of [0, 40])
    rod(
      b,
      panels.map((row) => row[j]),
      0.013,
      C.stripe,
      wrap,
      K.CLOTH,
      23,
    );
}

function legs(b) {
  const jeans = '#435d74',
    light = '#8192a3';
  const start = [-0.188, 0.309, 0.331],
    end = [-0.337, 0.117, 0.818];
  for (const [knee, hip, ankle] of [
    [start, [-0.097, 0.398, -0.04], end],
    [
      [0.168, 0.59, 0.291],
      [0.103, 0.384, -0.042],
      [0.202, 0.123, 0.428],
    ],
  ]) {
    const id = nextId();
    twig(b, hip, knee, 0.123, 0.093, jeans, { id, ...cloth }, 12);
    oval(b, jeans, shift(knee), [0.097, 0.095, 0.093], id, undefined, 12);
    twig(b, knee, ankle, 0.092, 0.074, jeans, { id, ...cloth }, 12);
  }
  moved(b, [0.206, 0, 0.437], [0, 0.245, 0], () => {
    const boot = loft(b, ink, [
      [0, 0.098, 0.166, 0.051],
      [0.036, 0.102, 0.173, 0.051],
    ]);
    loft(
      b,
      '#623e32',
      [
        [0.033, 0.1, 0.169, 0.051],
        [0.08, 0.098, 0.16, 0.054],
        [0.109, 0.093, 0.133, 0.036],
        [0.147, 0.089, 0.104],
        [0.247, 0.104, 0.101, -0.029],
      ],
      { id: boot },
    );
    loft(
      b,
      leather,
      [
        [0.207, 0.11, 0.112, -0.02],
        [0.251, 0.115, 0.115, -0.03],
      ],
      { id: boot },
    );
    for (let i = 0; i < 3; i++) {
      for (const s of sides)
        twig(b, [s * 0.048, 0.112 + 0.022 * i, 0.153 - 0.03 * i], [-s * 0.049, 0.134 + 0.022 * i, 0.124 - 0.029 * i], 0.005, 0.004, straw, {
          id: boot,
        });
    }
  });
  const toe = oval(b, sock, [-0.357, 0.085, 0.881], [0.081, 0.086, 0.104], undefined, [0.18, -0.3, 0], 14);
  oval(b, sock, [-0.372, 0.164, 0.914], [0.074, 0.123, 0.077], toe, [0.358, -0.26, 0], 14);
  oval(b, '#637575', [-0.388, 0.24, 0.943], [0.073, 0.059, 0.072], toe, [0.44, 0, 0], 14);
  ring(b, [-0.38, 0.204, 0.929], 0.072, 0.008, C.plaid, toe, [half + 0.34, 0, 0]);
  ring(b, [-0.375, 0.18, 0.92], 0.073, 0.005, C.plaid, toe, [half + 0.34, 0, 0]);
  for (const s of sides) {
    const p = shift(start, s * 0.093, 0.017, -0.018),
      q = shift(end, s * 0.089, -0.014, 0.042);
    twig(b, p, q, 0.024, 0.022, p[0] < -0.19 ? straw : '#b87740', { kind: K.WOOD });
    twig(b, shift(p, 0, 0.024), shift(q, 0, 0.024), 0.004, 0.003, linen, {});
  }
  twig(b, shift(start, 0, 0.092), shift(end, 0, 0.078), 0.009, 0.01, light, {});
  for (const k of [0.175, 0.493, 0.829]) {
    const id = nextId(),
      p = pointBetween(start, end, k);
    for (const off of [-0.019, 0, 0.019]) {
      const q = pointBetween(start, end, k + off * 1.7);
      ring(b, q, 0.116, 0.011, C.cord, id, [0.367, -0.29, 0.014], [1, 0.78, 1], K.ROPE);
    }
    oval(b, C.cord, shift(p, -0.102, 0.032, -0.025), [0.022, 0.024, 0.021], id);
    rod(b, [shift(p, -0.103, 0.03, -0.027), shift(p, -0.135, 0.007, -0.015), shift(p, -0.138, -0.044, 0.03)], 0.007, straw, id, K.ROPE);
  }
}

function radio(b) {
  moved(b, [0.16, 0.771, 0.337], [-0.11, -0.172, -0.083], () => {
    const id = b.box(0.112, 0.182, 0.069, C.radio, { ...metal });
    b.box(0.096, 0.153, 0.015, '#536366', { id, pos: [0, 0.004, 0.033], ...metal });
    for (let i = 0; i < 5; i++) b.box(0.066, 0.007, 0.01, ink, { id, pos: [0, -0.045 + i * 0.014, 0.041], ...plain });
    disc(b, [-0.023, 0.052, 0.046], 0.023, 0.013, ink, id);
    b.sphere(0.015, C.radioLight, { id, flat: true, glow: 0.93, pos: [-0.023, 0.052, 0.056], scale: [1, 1, 0.63] }, 12);
    stud(b, [0.024, 0.052, 0.044], 0.012, id, '#b6b9a8');
    disc(b, [-0.03, 0.106, 0], 0.015, 0.037, '#242b2d', id, [0, 0, 0]);
    twig(b, [0.028, 0.087, 0], [0.028, 0.143, 0], 0.014, 0.012, ink, { id });
    twig(b, [0.028, 0.143, 0], [0.089, 0.295, -0.006], 0.008, 0.005, ink, { id });
    oval(b, ink, [0.089, 0.295, -0.006], [0.008, 0.011, 0.008], id);
  });
}
function arms(b) {
  for (const [a, e, c] of [
    [
      [-0.202, 0.836, 0.015],
      [-0.326, 0.621, 0.121],
      [-0.213, 0.432, 0.34],
    ],
    [
      [0.206, 0.836, 0.017],
      [0.32, 0.616, 0.122],
      [0.232, 0.724, 0.315],
    ],
  ]) {
    sleeve(b, a, e, 0.089, false);
    oval(b, C.plaid, shift(e), [0.074, 0.075, 0.075]);
    sleeve(b, e, c, 0.077, true);
    const palm = oval(b, skin, shift(c), [0.068, 0.066, 0.067], undefined, undefined, 14);
    if (c[0] < 0) {
      oval(b, skin, shift(c, 0.048, 0.007, 0.03), [0.036, 0.038, 0.033], palm);
      for (let i = 0; i < 3; i++) oval(b, skin, shift(c, -0.027 + i * 0.031, -0.022, 0.039), [0.023, 0.033, 0.027], palm);
    } else {
      oval(b, skin, shift(c, -0.02, 0.021, 0.049), [0.031, 0.044, 0.019], palm, [0, 0, -0.56]);
      for (let i = 0; i < 3; i++) oval(b, skin, shift(c, -0.012, -0.034 + i * 0.023, 0.044), [0.031, 0.015, 0.023], palm);
    }
  }
  radio(b);
}

function belongings(b) {
  // Tin cup, last perch line on a stick, and the grip cut from the paddle.
  moved(b, [0.44, 0, 0.398], [0, 0.31, 0], () => {
    const id = loft(
      b,
      '#889b97',
      [
        [0, 0.057, 0.057],
        [0.126, 0.065, 0.065],
      ],
      { kind: K.METAL },
    );
    disc(b, [0, 0.126, 0], 0.061, 0.006, '#405057', id, [0, 0, 0]);
    ring(b, [0, 0.13, 0], 0.065, 0.006, '#d1dacc', id, [half, 0, 0]);
    ring(b, [0.061, 0.07, 0], 0.038, 0.008, '#73827e', id);
  });
  moved(b, [0.492, 0.042, 0.136], [0, 0.714, 0], () => {
    twig(b, [-0.158, 0, 0], [0.152, 0, 0], 0.019, 0.017, leather, { kind: K.WOOD });
    const id = nextId();
    for (let i = -4; i <= 4; i++)
      ring(b, [0.015 * i, 0, 0], 0.034, 0.008, i % 2 ? straw : C.cord, id, [0, half, 0.031 * i], undefined, K.ROPE, 12);
    rod(
      b,
      [
        [0, -0.025, 0.015],
        [0.068, -0.038, 0.079],
        [0.201, -0.038, 0.089],
        [0.203, -0.038, 0.036],
      ],
      0.004,
      leather,
      id,
    );
  });
  moved(b, [-0.573, 0.023, 0.684], [0, -0.525, 0], () => {
    twig(b, [0, 0, -0.154], [0, 0, 0.12], 0.02, 0.022, pinewood, { kind: K.WOOD });
    twig(b, [-0.078, 0, 0.134], [0.078, 0, 0.134], 0.025, 0.026, leather, { kind: K.WOOD });
    twig(b, [0, 0, 0.059], [0, 0, 0.134], 0.021, 0.043, pinewood, { kind: K.WOOD });
  });
}
const pinewood = '#de9e4f';
export const tom = () =>
  model(831, (b) => {
    crag(b, [0, 0, -0.12], 0.426, 0.337, 0.347, -0.205, '#706e68', 0.042, 4, true);
    crag(b, [-0.342, 0, -0.024], 0.165, 0.172, 0.234, 0.537, '#827d74', 0.1);
    legs(b);
    coat(b);
    arms(b);
    moved(b, [0, 1.112, 0.048], [0.068, 0.061, -0.061], () => face(b));
    belongings(b);
  });
