import {
  K,
  nextId,
  moved,
  shift,
  sides,
  half,
  tau,
  twig,
  disc,
  oval,
  ring,
  rod,
  stud,
  loft,
  red,
  gold,
  straw,
  plain,
  sheet,
} from './drawing.js';
import { blade } from './plants.js';
import { wood, tin, paint, iron, cream, cedar, tea, honey, up, flat, grass, log, coil, enamel } from './kit.js';

const lake = '#357177',
  blue = '#214c55',
  tinRoof = '#a94228';

function door(b, opened) {
  // Hang the whole door, including both plates of its latch, off the left jamb.
  moved(b, [-0.461, 0.102, 1.13], [0, opened ? -3.105 : 0, 0], () => {
    const id = nextId();
    for (let i = 0; i < 5; i++)
      b.box(0.182, 1.762, 0.077, i % 2 ? '#cb802f' : '#da943b', { pos: [0.092 + 0.184 * i, 0.883, 0], id, ...wood });
    for (const s of sides) {
      const z = s * 0.053;
      for (const y of [0.21, 1.55]) b.box(0.915, 0.136, 0.036, honey, { pos: [0.46, y, z], ...wood });
      b.plank([0.074, 0.252, z], [0.838, 1.49, z], 0.12, 0.037, honey, wood);
      if (s === 1)
        for (const y of [0.21, 1.55]) {
          const hinge = b.box(0.333, 0.076, 0.021, iron, { pos: [0.121, y, 0.088], ...tin });
          for (const x of [0.063, 0.231]) stud(b, [x, y, 0.102], 0.018, hinge, cream);
          disc(b, [0, y, 0.074], 0.035, 0.168, iron, hinge, flat, K.METAL, 8);
        }
      const catchId = b.box(0.126, 0.213, 0.032, iron, { pos: [0.817, 0.853, z], ...tin });
      ring(b, [0.817, 0.82, s * 0.088], 0.069, 0.016, gold, catchId);
      stud(b, [0.817, 0.891, s * 0.097], 0.033, catchId);
    }
  });
}

function shed(b, opened) {
  const wall = nextId();
  // A dry stone sill under the joists and winter wood. Stagger the joints
  // on the exposed end of each course. Level ground hides all but the lip.
  const stone = { kind: K.STONE };
  for (const [top, depth, joint, width, front, back] of [
    [0.014, 0.291, -0.414, 2.374, '#756d60', '#625d58'],
    [-0.272, 0.378, 0.287, 2.408, '#605d58', '#716858'],
    [-0.646, 0.825, -0.139, 2.389, '#545359', '#5c5855'],
  ]) {
    const y = top - depth / 2;
    b.box(width, depth, 1.114 - joint, front, { pos: [0, y, (1.114 + joint) / 2], ...stone });
    b.box(width - 0.026, depth, joint + 1.43, back, { pos: [0, y, (joint - 1.43) / 2], ...stone });
  }
  b.box(1.721, 1.014, 0.478, '#7a7163', { pos: [0.255, -0.495, 1.303], ...stone });
  b.box(1.085, 0.834, 0.277, '#5f5a51', { pos: [0, -0.624, 1.507], ...stone });
  b.box(2.33, 0.13, 2.2, tea, { pos: [0, 0.065, 0], ...wood });
  b.box(1.234, 0.088, 0.394, cedar, { pos: [0, 0.049, 1.286], ...wood });
  b.box(1.185, 1.875, 0.081, '#283437', { pos: [0, 0.987, 0.813], ...plain });
  for (const y of [0.43, 1.29]) b.box(0.98, 0.049, 0.21, '#835837', { pos: [0, y, 0.924], ...wood });
  for (const s of sides) {
    for (let j = 0; j < 11; j++) {
      const y = 0.192 + j * 0.173,
        col = [lake, '#397c7b', '#427b7b', '#387178'][j % 4];
      b.box(0.637, 0.18, 0.109, col, { id: wall, pos: [s * 0.785, y, 1.014], rot: [-0.076, 0, 0], ...paint });
      b.box(0.11, 0.18, 2.07, col, { id: wall, pos: [s * 1.079, y, 0], rot: [0, 0, s * 0.076], ...paint });
      if (s === 1) b.box(2.25, 0.18, 0.11, col, { id: wall, pos: [0, y, -1.015], rot: [0.076, 0, 0], ...paint });
    }
    b.box(0.104, 1.92, 0.117, cream, { pos: [s * 0.516, 1.013, 1.097], ...paint });
    for (const z of [-1, 1]) b.box(0.126, 1.984, 0.147, blue, { pos: [s * 1.105, 1, z * 1.043], ...paint });
    moved(b, [s * 1.142, 1.205, -0.03], [0, s * half, 0], () => {
      const trim = b.box(1.023, 0.829, 0.055, cream, { ...paint });
      b.box(0.911, 0.723, 0.051, blue, { id: trim, pos: [0, 0, 0.04], ...paint });
      for (const x of [-0.298, 0, 0.298])
        for (const y of [-0.178, 0.178]) {
          b.box(0.246, 0.306, 0.03, y < 0 ? '#e99b48' : '#ffce72', { id: trim, pos: [x, y, 0.062], ...plain, glow: 0.09 });
          if (y > 0) b.box(0.032, 0.221, 0.011, cream, { id: trim, pos: [x - 0.036, y, 0.081], rot: [0, 0, -0.512], ...plain });
        }
      b.box(1.163, 0.079, 0.175, cream, { pos: [0, -0.435, 0.038], ...paint });
    });
    // Gable, cedar vent and verge boards on both ends.
    moved(b, [0, 1.973, s * 1.027], [0, s > 0 ? 0 : Math.PI, 0], () => {
      b.box(2.35, 0.151, 0.163, cream, { pos: [0, -0.031, 0.029], ...wood });
      for (let i = -6; i <= 6; i++) {
        const h = 0.752 - Math.abs(i) * 0.098;
        b.box(0.173, h, 0.094, i % 2 ? lake : '#408483', { pos: [i * 0.173, h / 2, 0], id: wall, ...paint });
      }
      const port = disc(b, [0, 0.296, 0.062], 0.171, 0.043, blue, nextId(), up, K.PLAIN, 10);
      ring(b, [0, 0.296, 0.084], 0.173, 0.032, cream, port, flat, [1, 1, 1], K.PLAIN, 13);
      for (const y of [-1, 0, 1])
        b.box(0.28 - 0.059 * Math.abs(y), 0.035, 0.026, honey, { id: port, pos: [0, 0.297 + y * 0.074, 0.096], ...wood });
      for (const k of sides) b.plank([0, 0.748, 0.277], [k * 1.357, -0.04, 0.277], 0.127, 0.105, cream, wood);
    });
    const roof = nextId();
    moved(b, [0, 2.771, 0], [0, 0, -s * 0.527], () => {
      for (let j = 0; j < 9; j++) {
        const z = (j - 4) * 0.303;
        b.box(1.579, 0.076, 0.304, [tinRoof, '#bf4b28', '#ac3822', '#bc542e'][j % 4], { id: roof, pos: [s * 0.776, 0, z], ...tin });
        b.box(1.574, 0.051, 0.027, '#db6534', { id: roof, pos: [s * 0.776, 0.047, z - 0.142], ...tin });
      }
      b.box(0.097, 0.158, 2.723, blue, { pos: [s * 1.522, -0.081, 0], ...paint });
    });
  }
  b.box(0.162, 0.126, 2.771, '#843525', { pos: [0, 2.775, 0], ...tin });
  door(b, opened);
  // Cut ends of the winter wood behind the shed.
  for (let row = 0; row < 4; row++)
    for (let j = 0; j < 7 - row; j++) {
      const x = -0.816 + j * 0.264 + row * 0.13,
        y = 0.14 + row * 0.221;
      log(b, [x, y, -1.091], [x, y, -1.45 + b.rand() * 0.104], 0.133, row % 2 ? '#854c31' : tea);
    }
  for (const [i, x] of [-1.126, -0.82, 1.01, 1.122].entries()) grass(b, [x, 0, 1.072 - (i % 2) * 0.408], 0.31 + 0.16 * (i % 2), i);
  if (!opened)
    moved(b, [0.761, 0.009, 1.293], [0, 0.127, 0], () => {
      b.box(0.641, 0.418, 0.489, cedar, { pos: [0, 0.21, 0], ...wood });
      for (const s of sides) {
        b.box(0.065, 0.47, 0.522, honey, { pos: [s * 0.266, 0.235, 0], ...wood });
        for (const y of [0.089, 0.331]) stud(b, [s * 0.266, y, 0.268], 0.024, nextId(), iron);
      }
      coil(b, 0.011, 0.455, 0, 0.203, 4, 0.024);
      rod(
        b,
        [
          [0.15, 0.602, 0.116],
          [0.083, 0.473, 0.279],
          [0.17, 0.101, 0.308],
          [0.33, 0.025, 0.38],
          [0.437, 0.022, 0.333],
        ],
        0.021,
        straw,
        nextId(),
        K.ROPE,
      );
    });
}

function garden(b, spent) {
  b.box(2.142, 0.255, 1.221, '#584133', { pos: [0, 0.128, 0], kind: K.SOIL });
  for (const s of sides) {
    for (const y of [0.076, 0.232]) {
      b.box(2.361, 0.148, 0.067, y < 0.2 ? cedar : '#b6773f', { pos: [0, y, s * 0.647], ...wood });
      b.box(0.074, 0.148, 1.242, honey, { pos: [s * 1.107, y, 0], ...wood });
    }
    for (const j of [-1, 0, 1]) {
      b.box(0.113, 0.389, 0.104, tea, { pos: [j * 1.063, 0.195, 0.701 * s], ...wood });
      for (const y of [0.083, 0.242]) disc(b, [1.063 * j, y, s * 0.756], 0.021, 0.015, iron, nextId());
    }
    grass(b, [s * 1.001, 0, 0.784], 0.215, s + 1);
  }
  // Rough trellis. A painted tomato on a seed board marks the row in winter.
  for (const x of [-0.947, 0.947]) twig(b, [x, 0.239, -0.526], [x + 0.018, 1.221, -0.49], 0.037, 0.026, cedar, wood, 6);
  for (const y of [0.71, 1.115])
    rod(
      b,
      [
        [-0.946, y, -0.49],
        [0.045, y - 0.051, -0.49],
        [0.97, y, -0.49],
      ],
      0.012,
      straw,
      nextId(),
      K.ROPE,
    );
  moved(b, [-0.924, 1.07, -0.419], [0, 0.049, 0.134], () => {
    const id = b.box(0.415, 0.294, 0.048, cream, { ...wood });
    oval(b, red, [0, -0.011, 0.029], [0.097, 0.088, 0.011], id);
    for (const s of sides) b.plank([0, 0.062, 0.036], [s * 0.091, 0.098, 0.036], 0.034, 0.012, '#467443', { id, ...plain });
  });
  for (let i = 0; i < 10; i++) {
    const x = -0.82 + (i % 5) * 0.414 + 0.022 * Math.cos(9 * i),
      z = (i < 5 ? -0.304 : 0.306) + 0.04 * Math.sin(i * 2),
      id = nextId();
    oval(b, '#3e2d29', [x, 0.256, z], [0.149, 0.032, 0.135], id);
    if (spent) {
      if (i % 3 === 0) grass(b, [x, 0.259, z], 0.127, i);
      continue;
    }
    if (i < 5) {
      const h = 0.958 + 0.128 * Math.sin(i * 3.75) + 0.086 * Math.cos(i * 2.251);
      rod(
        b,
        [
          [x, 0.237, z],
          [x - 0.014, 0.56, z - 0.118],
          [x + 0.097, h, -0.488],
        ],
        0.019,
        '#426034',
        id,
      );
      for (let j = 0; j < 6; j++) {
        const q = shift([x, 0.419 + (j * (h - 0.42)) / 6, z - 0.07 - j * 0.022]),
          a = i + j * 2.417;
        blade(b, id, q, shift(q, 0.238 * Math.cos(a), 0.119, 0.229 * Math.sin(a)), 0.09, j % 3 ? '#557c38' : '#83a239', 0.062);
        if (j % 2 === 1) {
          const p = shift(q, 0.108 * Math.sin(a), -0.051, 0.146);
          twig(b, q, shift(p, 0, 0.066), 0.013, 0.007, '#6d8230', { id });
          const fruit = oval(b, j === 5 ? '#ed7c24' : '#db3a1a', p, [0.09, 0.086, 0.092]);
          for (let k = 0; k < 4; k++)
            blade(
              b,
              fruit,
              shift(p, 0, 0.083),
              shift(p, 0.07 * Math.sin(half * k), 0.061, 0.07 * Math.cos(half * k)),
              0.023,
              '#467239',
              0.011,
            );
          oval(b, '#ffb169', shift(p, -0.025, 0.031, 0.08), [0.021, 0.015, 0.012], fruit);
        }
      }
    } else {
      oval(b, '#a1b647', [x, 0.405, z], [0.151, 0.165, 0.154], id);
      for (let j = 0; j < 12; j++) {
        const a = j * 2.399,
          v = j < 6 ? 0.26 : 0.177;
        blade(
          b,
          id,
          [x, 0.28, z],
          [x + Math.cos(a) * v, 0.427 + (0.186 * j) / 12 + 0.065 * Math.sin(i + j), z + Math.sin(a) * v],
          0.112,
          ['#548148', '#879a38', '#a9bb46', '#729e49'][j % 4],
          j < 6 ? 0.07 : 0.012,
        );
      }
    }
  }
}

function barrel(b, dry) {
  const id = nextId();
  // Hollow staves, iron hoops and a siphon tap on a pair of low sleepers.
  for (const x of [-0.246, 0.246]) b.box(0.152, 0.13, 0.792, tea, { pos: [x, 0.065, 0], ...wood });
  disc(b, [0, 0.148, 0], 0.387, 0.045, '#352f27', id, flat, K.WOOD, 18);
  loft(
    b,
    '#304549',
    [
      [0.151, 0.367, 0.367],
      [1.101, 0.376, 0.376],
    ],
    { id, kind: K.WOOD, open: true, sides: 18 },
  );
  for (let j = 0; j < 18; j++) {
    const a = (tau * j) / 18;
    const rows = [
      [0.127, 0.382],
      [0.32, 0.424],
      [0.63, 0.447],
      [0.95, 0.434],
      [1.123, 0.4],
      [1.123, 0.371],
      [1.084, 0.369],
    ];
    sheet(
      b,
      rows.map(([y, r]) => [a, a + 0.3491].map((t) => [Math.sin(t) * r, y, Math.cos(t) * r])),
      (i) => (i > 3 ? honey : ['#357884', '#417987', '#468c99'][j % 3]),
      id,
      K.PAINT,
    );
  }
  for (const [y, r] of [
    [0.199, 0.405],
    [0.458, 0.449],
    [0.873, 0.451],
    [1.065, 0.426],
  ]) {
    ring(b, [0, y, 0], r, 0.019, iron, id, up, [1, 1, 1.75], K.METAL, 24);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      oval(b, '#a2ab95', [Math.sin(a) * r * 1.039, y, Math.cos(a) * r * 1.039], [0.017, 0.016, 0.017], id);
    }
  }
  if (!dry) {
    const water = disc(b, [0, 1.059, 0], 0.39, 0.02, '#5ab4b0', undefined, flat, K.PLAIN, 22);
    for (const r of [0.061, 0.136]) ring(b, [-0.138, 1.072, 0], r, 0.009, '#d4f9e7', water, up);
    oval(b, '#c5f0da', [0.198, 1.072, -0.035], [0.039, 0.005, 0.216], water, [0, -0.278, 0]);
  }
  disc(b, [0, 0.357, 0.432], 0.107, 0.046, iron, nextId());
  rod(
    b,
    [
      [0, 0.357, 0.447],
      [0, 0.357, 0.552],
      [0, 0.329, 0.606],
      [0, 0.267, 0.612],
    ],
    0.042,
    gold,
    nextId(),
    K.METAL,
  );
  disc(b, [0, 0.423, 0.522], 0.017, 0.137, iron, id, flat);
  ring(b, [0, 0.493, 0.522], 0.064, 0.018, red, id, up);
  twig(b, [-0.066, 0.493, 0.522], [0.066, 0.493, 0.522], 0.014, 0.014, red);
  enamel(b, 0.009, 0, 0.61, 0.098);
  // A gutter made from a split plank with tin straps.
  for (const x of [-1.069, -0.619]) {
    const h = 1.746 - (x + 1.069) * 0.499;
    b.box(0.103, h, 0.105, cedar, { pos: [x, h / 2, 0], ...wood });
    b.box(0.131, 0.084, 0.368, tea, { pos: [x, h - 0.046, 0], ...wood });
    grass(b, [x, 0, 0.063], 0.278, x < -0.8 ? 1 : 2);
  }
  b.plank([-1.074, 0.897, 0], [-0.621, 1.361, 0], 0.077, 0.095, honey, wood);
  moved(b, [-0.676, 1.573, 0], [0, 0, -0.462], () => {
    b.box(1.217, 0.066, 0.276, honey, wood);
    for (const s of sides) {
      b.box(1.217, 0.124, 0.043, cedar, { pos: [0, 0.077, s * 0.142], ...wood });
      for (const x of [-0.429, 0.053]) b.box(0.062, 0.188, 0.021, iron, { pos: [x, 0.053, s * 0.168], ...tin });
    }
  });
}

export const homestead = { shed, rain_barrel: barrel, garden_bed: garden };
