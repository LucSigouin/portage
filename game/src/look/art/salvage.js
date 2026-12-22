import { K, ring, rod, nextId, twig, tau, half, moved, oval, plain, disc, sides, gold, red, stud, straw, loft } from './drawing.js';
import { tin, wood, cedar, honey, cream, iron, flag, coil, grass, up, flat } from './kit.js';

const rust = '#a74e2a',
  orange = '#e15c23',
  ochre = '#d99624',
  steel = '#76898b',
  oil = '#252e38',
  turquoise = '#44847d',
  copper = '#d16a2d';
function heap(b, spent) {
  // An iron headboard still has its brass finials and one bent spindle.
  moved(b, [0.121, 0, -0.517], [0, -0.078, -0.135], () => {
    const id = nextId();
    for (const x of [-0.777, 0.777]) {
      twig(b, [x, -0.161, 0], [x, 1.374, 0], 0.046, 0.037, iron, { id, ...tin });
      oval(b, gold, [x, 1.408, 0], [0.071, 0.079, 0.071], id);
      for (const y of [0.52, 1.256, 1.337]) disc(b, [x, y, 0], 0.057, 0.062, rust, id, flat);
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.192;
      rod(
        b,
        [
          [x, 0.503, 0],
          [x + (i === -2 ? 0.137 : 0), 0.963, i === -2 ? 0.147 : 0],
          [x, 1.47 - 0.064 * Math.abs(i), 0],
        ],
        0.021,
        iron,
        id,
      );
      if (i % 2 === 0) oval(b, '#cd8a36', [x, 1.176, 0], [0.047, 0.079, 0.047], id);
    }
    twig(b, [-0.773, 0.518, 0], [0.773, 0.518, 0], 0.036, 0.036, rust, { id });
    rod(
      b,
      [
        [-0.798, 1.25, 0],
        [-0.463, 1.367, 0],
        [0.09, 1.466, 0],
        [0.804, 1.213, 0],
      ],
      0.04,
      iron,
      id,
      K.METAL,
    );
  });
  b.box(1.767, 0.138, 1.109, rust, { pos: [0.027, 0.071, -0.023], rot: [0.013, -0.172, 0.033], ...tin });
  // Enamel washer on its side. The dark drum sits behind the enamel lip.
  moved(b, [-0.423, 0.601, 0.177], [0.06, -0.33, -0.112], () => {
    const id = nextId();
    b.box(0.926, 0.935, 0.783, '#d6cfb0', { id, ...tin });
    for (const s of sides) b.box(0.048, 0.901, 0.807, rust, { pos: [s * 0.415, 0, 0.003], id, ...tin });
    disc(b, [0, -0.051, 0.401], 0.351, 0.039, oil, id);
    ring(b, [0, -0.051, 0.431], 0.334, 0.04, turquoise, id, undefined, undefined, K.METAL);
    ring(b, [0, -0.051, 0.442], 0.265, 0.026, steel, id);
    for (let i = 0; i < 14; i++) {
      const a = (tau * i) / 14;
      disc(b, [0.224 * Math.sin(a), -0.051 + 0.224 * Math.cos(a), 0.424], 0.014, 0.01, steel, id);
    }
    b.box(0.745, 0.115, 0.042, turquoise, { pos: [0, 0.391, 0.39], id, ...tin });
    for (const x of [0.186, 0.324]) disc(b, [x, 0.396, 0.427], 0.042, 0.044, cream, id);
    for (let i = 0; i < 4; i++) b.box(0.049, 0.035, 0.02, i ? iron : red, { pos: [-0.312 + 0.077 * i, 0.386, 0.418], id, ...tin });
    for (let j = 0; j < 6; j++) b.box(0.042, 0.286, 0.068, iron, { id, pos: [-0.456, -0.142, -0.302 + j * 0.103], ...tin });
    b.box(0.746, 0.733, 0.037, steel, { pos: [0, 0, -0.396], ...tin });
    for (let i = 0; i < 6; i++) b.box(0.479, 0.021, 0.017, oil, { pos: [0, 0.254 - i * 0.069, -0.422], id, ...tin });
  });
  // The tyre leans on the backboard. Mud in the treads, red hub just visible.
  moved(b, [0.555, 0.58, -0.183], [-0.505, 0.179, -0.174], () => {
    const id = ring(b, [0, 0, 0], 0.364, 0.125, oil, nextId(), flat, [1, 1, 1.374], K.PLAIN, 22);
    for (const z of [-0.052, 0.052]) ring(b, [0, 0, z], 0.236, 0.037, rust, id);
    for (let i = 0; i < 18; i++) {
      const a = (tau * i) / 18;
      b.box(0.096, 0.044, 0.182, i % 7 ? '#394048' : '#6d5140', {
        id,
        pos: [0.468 * Math.sin(a), 0.468 * Math.cos(a), 0],
        rot: [0, 0.221, -a],
        ...plain,
      });
    }
  });
  for (const [i, x] of [-0.971, -0.851, 0.99].entries()) grass(b, [x, 0, i % 2 ? -0.646 : 0.203], 0.363, i);
  if (spent) return;
  // A petrol can and a pair of enamel tins in reach.
  moved(b, [0.549, 0.444, 0.391], [0, 0.303, 0.151], () => {
    const id = nextId();
    loft(
      b,
      red,
      [
        [-0.326, 0.273, 0.169],
        [-0.262, 0.313, 0.191],
        [0.21, 0.309, 0.19],
        [0.327, 0.185, 0.151],
      ],
      {
        id,
        kind: K.METAL,
        sides: 8,
        bend: (p, s, c) => {
          p.x = Math.sign(s) * Math.sqrt(Math.abs(s)) * (Math.abs(s) > 0.01 ? Math.abs(p.x / s) : 0);
          p.z = Math.sign(c) * Math.sqrt(Math.abs(c)) * (Math.abs(c) > 0.01 ? Math.abs(p.z / c) : 0);
        },
      },
    );
    for (const s of sides) {
      b.plank([s * 0.174, -0.208, 0.18], [-s * 0.174, 0.152, 0.18], 0.034, 0.041, '#a52e22', { id, ...tin });
      b.box(0.42, 0.037, 0.026, '#fbad47', { pos: [0, -0.261, 0.162 * s], id, ...tin });
    }
    rod(
      b,
      [
        [0.181, 0.281, 0],
        [0.136, 0.419, 0],
        [-0.063, 0.411, 0],
        [-0.101, 0.296, 0],
      ],
      0.034,
      red,
      id,
      K.METAL,
    );
    disc(b, [-0.253, 0.313, 0], 0.082, 0.092, iron, id, [0, 0, 0.535]);
  });
  for (const [x, z] of [
    [1.002, 0.716],
    [0.826, 0.818],
    [-0.188, 0.93],
  ]) {
    const can = disc(b, [x, 0.113, z], 0.093, 0.226, steel, nextId(), flat, K.METAL);
    disc(b, [x, 0.115, z], 0.097, 0.141, ochre, can, flat);
    disc(b, [x, 0.228, z], 0.074, 0.009, oil, can, flat);
  }
  // Loose sheet brass wedged against the bedhead.
  moved(b, [0.084, 0.718, -0.201], [-0.339, 0.253, -0.083], () => {
    b.box(0.379, 1.307, 0.074, ochre, { ...tin });
    for (const x of [-0.131, 0.133]) b.box(0.033, 1.289, 0.096, honey, { pos: [x, 0, 0], ...tin });
  });
}

function panel(b) {
  const door = b.box(0.497, 0.774, 0.061, ochre, { ...tin });
  for (let i = 0; i < 6; i++) b.box(0.337, 0.036, 0.039, iron, { pos: [0, 0.26 - i * 0.076, 0.031], id: door, ...tin });
  b.box(0.401, 0.136, 0.041, turquoise, { id: door, pos: [0, -0.258, 0.032], ...tin });
  for (const x of [-0.147, 0.147]) stud(b, [x, -0.26, 0.059], 0.022, door, cream);
}

function engine(b, spent) {
  for (const x of [-0.577, 0.577]) {
    b.box(0.227, 0.872, 1.343, '#625d58', { pos: [x, -0.421, 0], kind: K.STONE });
    b.box(0.203, 0.16, 1.314, cedar, { pos: [x, 0.081, 0], ...wood });
  }
  b.box(1.714, 0.126, 1.11, iron, { pos: [0, 0.202, 0], ...tin });
  b.box(1.322, 0.812, 0.156, oil, { pos: [0, 0.676, -0.365], ...tin });
  for (const s of sides) {
    b.box(0.131, 0.843, 0.922, ochre, { pos: [0.611 * s, 0.677, 0], ...tin });
    for (let i = 0; i < 4; i++) b.box(0.06, 0.477, 0.054, rust, { pos: [0.665 * s, 0.719, 0.076 + 0.095 * i], ...tin });
    disc(b, [s * 0.567, 0.679, 0.447], 0.043, 0.042, iron, nextId());
  }
  // The cast top has a raised lip and an inspection plate on its back.
  for (const [y, c] of [
    [1.066, ochre],
    [1.151, '#f0b342'],
  ])
    b.box(1.443, 0.097, 1.027, c, { pos: [0, y, 0], ...tin });
  b.box(1.206, 0.744, 0.083, turquoise, { pos: [0, 0.67, -0.431], ...tin });
  for (const x of [-0.46, 0.46]) for (const y of [0.423, 0.888]) disc(b, [x, y, -0.476], 0.04, 0.044, gold, nextId());
  for (const y of [0.54, 0.67, 0.8]) b.box(0.782, 0.037, 0.074, iron, { pos: [0, y, -0.474], ...tin });
  // A spoked wheel overhangs the left runner.
  moved(b, [-0.83, 0.687, 0.017], [0, -half, 0], () => {
    const id = nextId();
    ring(b, [0, 0, 0], 0.394, 0.052, oil, id, flat, [1, 1, 1.715], K.METAL, 24);
    ring(b, [0, 0, 0.082], 0.394, 0.019, rust, id);
    for (let i = 0; i < 7; i++) {
      const a = (i * tau) / 7;
      twig(b, [0, 0, 0], [0.38 * Math.sin(a), 0.38 * Math.cos(a), 0], 0.056, 0.032, iron, { id, ...tin }, 5);
    }
    disc(b, [0, 0, -0.025], 0.109, 0.342, steel, id);
    disc(b, [0, 0, 0.161], 0.068, 0.049, ochre, id, up, K.METAL, 6);
  });
  disc(b, [0.371, 1.623, -0.161], 0.093, 0.868, iron, nextId(), flat, K.METAL);
  for (const y of [1.228, 1.521, 1.913]) disc(b, [0.371, y, -0.161], 0.118, 0.053, steel, nextId(), flat, K.METAL);
  b.cone(0.196, 0.134, iron, { pos: [0.371, 2.093, -0.161], ...tin }, 9);
  // A pressure dial, with a brass lip and a needle just off its stop.
  twig(b, [-0.362, 1.18, 0.136], [-0.362, 1.452, 0.136], 0.04, 0.036, rust, tin);
  moved(b, [-0.362, 1.451, 0.138], [0, 0.288, 0], () => {
    const id = disc(b, [0, 0, 0], 0.167, 0.133, iron, nextId());
    ring(b, [0, 0, 0.072], 0.144, 0.019, gold, id);
    disc(b, [0, 0, 0.069], 0.137, 0.012, cream, id);
    for (let i = -3; i <= 3; i++) disc(b, [0.097 * Math.sin(i * 0.618), 0.097 * Math.cos(i * 0.618), 0.077], 0.013, 0.009, oil, id, up, K.PLAIN, 8);
    twig(b, [0, -0.019, 0.086], [-0.096, 0.025, 0.086], 0.017, 0.005, red, { id });
  });
  if (spent) {
    // Prop the loose cover on the left skid, clear of the empty winding.
    moved(b, [-0.491, 0.602, 0.547], [-0.17, 0, 0.4], () => panel(b));
  } else {
    const id = nextId();
    disc(b, [0, 0.677, 0.167], 0.282, 0.897, rust, id, [0, 0, half], K.METAL);
    for (let i = 0; i < 12; i++)
      ring(b, [-0.38 + 0.071 * i, 0.677, 0.167], 0.281, 0.036, i % 2 ? copper : '#ec8643', id, [0, half, 0], undefined, K.METAL);
    for (const x of [-0.446, 0.446]) disc(b, [x, 0.677, 0.167], 0.339, 0.062, steel, id, [0, 0, half], K.METAL);
    rod(
      b,
      [
        [0.269, 0.598, 0.438],
        [0.302, 0.359, 0.603],
        [0.491, 0.179, 0.612],
        [0.647, 0.181, 0.597],
      ],
      0.029,
      copper,
      id,
      K.METAL,
    );
    moved(b, [-0.393, 0.665, 0.514], [0, 0.096, 0], () => panel(b));
  }
}

function buoy(b, spent) {
  const id = nextId();
  loft(
    b,
    orange,
    [
      [-0.21, 0.203, 0.203],
      [0.021, 0.441, 0.441],
      [0.212, 0.49, 0.49],
      [0.432, 0.405, 0.405],
      [0.576, 0.239, 0.239],
      [0.601, 0.178, 0.178],
    ],
    { id, kind: K.PAINT, sides: 20 },
  );
  disc(b, [0, 0.231, 0], 0.491, 0.149, cream, id, flat, K.PAINT, 20);
  for (const y of [0.135, 0.324]) ring(b, [0, y, 0], y < 0.2 ? 0.478 : 0.452, 0.021, rust, id, up);
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    oval(b, iron, [0.477 * Math.sin(a), 0.136, 0.477 * Math.cos(a)], [0.024, 0.026, 0.024], id);
  }
  disc(b, [0, 0.611, 0], 0.116, 0.107, iron, id, flat);
  moved(b, [0, 0.586, 0], [0, 0, -0.101], () => {
    twig(b, [0, 0, 0], [0, 1.198, 0], 0.043, 0.034, iron, { id, ...tin });
    for (const y of [0.302, 0.566, 0.832]) disc(b, [0, y, 0], 0.046, 0.102, cream, id, flat);
    if (spent) {
      rod(
        b,
        [
          [0, 0.938, 0],
          [0.102, 0.967, 0],
          [0.146, 0.798, 0.059],
        ],
        0.016,
        red,
        id,
      );
      return;
    }
    moved(b, [0, 1.062, 0], flat, () => flag(b, 0.662, 0.37, '#c2341d', cream));
    oval(b, gold, [0, 1.187, 0], [0.083, 0.088, 0.083], id);
    coil(b, 0, -0.056, 0, 0.171, 3, 0.026);
    rod(
      b,
      [
        [0.14, 0.072, 0.053],
        [0.314, -0.091, 0.216],
        [0.409, -0.283, 0.339],
        [0.521, -0.506, 0.483],
        [0.725, -0.477, 0.401],
      ],
      0.026,
      straw,
      id,
      K.ROPE,
    );
  });
}

export const salvage = { junk_heap: heap, machinery: engine, wreck_buoy: buoy };
