import { WHARF_BOARDS } from './places/landing.js';
import {
  T,
  K,
  model,
  nextId,
  tau,
  half,
  sides,
  ink,
  red,
  straw,
  rod,
  ring,
  disc,
  twig,
  oval,
  loft,
  moved,
  sheet,
  shift,
  plain,
} from './drawing.js';
import { lantern, canoePaddle } from './equipment.js';
import { shale } from './finds.js';
import { blade } from './plants.js';

const white = '#ede2c6',
  board = '#bd8955',
  cedar = '#835334',
  brass = '#ecad35',
  iron = '#3d4a4e';
const green = '#275143',
  paint = '#527664',
  light = '#92a471',
  slate = '#437279',
  barn = '#ae3721';
const wo = { kind: K.WOOD },
  tin = { kind: K.METAL },
  trim = { kind: K.PAINT };
// Record a pivot in the finished model's coordinates. One mesh, with
// the same moving fittings in the ink, colour and reflection passes.
function pivot(b, x, y, z) {
  return new T.Vector3(x, y, z).applyMatrix4(b.root);
}

function bellPost(b, tag) {
  moved(b, [-5.37, 0, 10.45], [0, 0.122, 0], () => {
    const id = nextId();
    b.box(0.311, 3.719, 0.322, cedar, { id, ...wo, pos: [0, 1.659, 0] });
    b.box(1.959, 0.229, 0.251, board, { id, ...wo, pos: [0.641, 3.306, 0] });
    twig(b, [0.03, 2.251, 0], [0.755, 3.316, 0], 0.087, 0.081, cedar, { id, kind: K.WOOD }, 5);
    for (const y of [0.315, 2.226, 3.072, 3.516]) b.box(0.357, 0.081, 0.377, iron, { id, ...tin, pos: [0, y, 0] });
    b.cone(0.309, 0.336, white, { id, ...trim, pos: [0, 3.729, 0], rot: [0, 0.786, 0] }, 4);
    for (const [x, y] of [
      [0, 2.221],
      [0, 3.311],
      [0.704, 3.3],
      [1.451, 3.298],
    ])
      b.bolt(x, y, 0.175, ink, 0.041, 'z');
    twig(b, [0, 3.661, 0], [0, 4.87, 0], 0.044, 0.032, iron, { id });
    oval(b, brass, [0, 4.888, 0], [0.087, 0.092, 0.087], id);
    // Wren's red pennant, streamed back over the post.
    const flag = nextId();
    const edge = (k) => [
      [0, 4.712 - 0.603 * k, 0],
      [0.434, 4.796 - 0.441 * k, 0.14],
      [0.932, 4.631 - 0.239 * k, 0.021],
      [1.455, 4.661 - 0.088 * k, -0.17],
      [1.767, 4.764 - 0.014 * k, 0.016],
    ];
    const seam = b.p.length;
    sheet(b, [0, 0.117, 0.171, 0.843, 0.899, 1].map(edge), (i) => (i % 2 ? '#ffbd63' : barn), flag);
    tag(seam, ...pivot(b, 0, 4.411, 0).toArray(), 3);
    const hook = nextId();
    b.box(0.164, 0.366, 0.202, iron, { id: hook, pos: [1.207, 3.211, 0], ...tin });
    ring(b, [1.21, 2.982, 0], 0.113, 0.041, iron, hook);
    const bell = b.p.length;
    const swivel = pivot(b, 1.209, 2.928, 0);
    moved(b, [1.209, 2.928, 0], [0, 0, -0.063], () => {
      const body = loft(
        b,
        brass,
        [
          [-0.869, 0.498, 0.498],
          [-0.807, 0.532, 0.532],
          [-0.723, 0.417, 0.417],
          [-0.484, 0.323, 0.323],
          [-0.213, 0.287, 0.287],
          [-0.104, 0.214, 0.214],
          [-0.071, 0.089, 0.089],
          [0, 0.079, 0.079],
        ],
        { sides: 20, kind: K.METAL },
      );
      for (const [r, y] of [
        [0.491, -0.854],
        [0.399, -0.672],
        [0.306, -0.246],
        [0.242, -0.119],
      ]) {
        ring(b, [0, y, 0], r, 0.028, '#9d5d1a', body, [half, 0, 0], undefined, K.METAL);
      }
      disc(b, [0, -0.871, 0], 0.46, 0.012, '#67351c', body, [0, 0, 0], K.METAL, 18);
      oval(b, iron, [0, -0.937, 0], [0.106, 0.138, 0.106], body);
      rod(
        b,
        [
          [-0.164, -0.193, 0.23],
          [-0.177, -0.343, 0.237],
          [-0.21, -0.528, 0.278],
        ],
        0.026,
        '#ffe694',
        body,
      );
    });
    // Let the rope follow the bell at its upper end.
    rod(
      b,
      [
        [1.136, 1.899, 0],
        [0.812, 1.213, 0.105],
        [0.316, 0.957, 0.053],
        [0.179, 1.036, 0.054],
      ],
      0.027,
      straw,
      hook,
      K.ROPE,
      15,
      6,
    );
    tag(bell, ...swivel.toArray(), 2);
    twig(b, [0.12, 1.004, 0], [0.296, 1.011, 0], 0.05, 0.052, iron, { id: hook });
    for (let j = 0; j < 6; j++)
      ring(b, [0, 0.726 + j * 0.067, 0], 0.216, 0.044, j % 2 ? straw : '#c28f4d', hook, [half, 0.032, j * 0.012], undefined, K.ROPE, 11);
    for (let j = 0; j < 6; j++) {
      const a = (tau * j) / 6;
      const p = [0.283 * Math.cos(a), 0.053, 0.316 * Math.sin(a)];
      shale(b, p, [0.116, 0.126, 0.177], a, j % 2 ? '#6c786c' : '#aa9c7a');
      blade(b, id, p, shift(p, 0.182 * Math.cos(a), 0.279, 0.216 * Math.sin(a)), 0.071, light);
    }
  });
}

function shutters(b, tag, p, turn, first) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId();
    b.box(1.199, 1.136, 0.135, green, { pos: [0, 0, 0.033], id, ...trim });
    for (const s of sides) {
      const x = s * 0.268;
      for (const row of sides) {
        const glass = b.p.length;
        b.box(0.476, 0.414, 0.018, row > 0 ? '#ffe990' : '#ffb743', { id, pos: [x, row * 0.238, 0.106], ...plain });
        const delay = first + (s < 0 ? 0.5 : 0) + (row > 0 ? 0.25 : 0);
        tag(glass, delay, 0, 0, 4);
      }
      const wing = b.p.length;
      b.box(0.525, 0.916, 0.057, paint, { id, pos: [x, 0, 0.122], ...trim });
      b.box(0.028, 0.917, 0.038, '#396451', { id, pos: [x, 0, 0.146], ...trim });
      twig(b, [s * 0.061, -0.412, 0.172], [s * 0.471, 0.412, 0.172], 0.046, 0.046, light, { id, ...trim }, 4);
      for (const y of [-0.31, 0.31]) {
        b.box(0.174, 0.047, 0.032, iron, { id, pos: [s * 0.493, y, 0.192], ...tin });
        disc(b, [s * 0.462, y, 0.209], 0.017, 0.019, straw, id);
      }
      const hinge = pivot(b, s * 0.539, 0, 0.143);
      tag(wing, hinge.x, hinge.z, s, 1);
    }
    b.box(1.337, 0.11, 0.256, board, { id, pos: [0, -0.583, 0.104], ...wo });
    b.box(1.335, 0.098, 0.201, light, { id, pos: [0, 0.566, 0.089], ...trim });
  });
}
function cabinShell(b, tag) {
  const id = nextId(),
    walls = nextId();
  b.box(6.069, 0.255, 4.729, cedar, { id, pos: [0, 0.107, 0], ...wo });
  b.box(6, 2.623, 4.6, white, { id: walls, pos: [0, 1.554, 0], kind: K.SIDING, seed: 0.253 });
  for (const s of sides) {
    for (const k of sides) {
      b.box(0.147, 2.798, 0.173, green, { id, pos: [s * 2.968, 1.482, k * 2.277], ...trim });
    }
    for (let j = 0; j < 7; j++) {
      const w = 4.331 - 0.633 * j;
      b.box(0.106, 0.221, w, j % 2 ? white : '#ded4b7', { id: walls, pos: [3 * s, 2.943 + 0.201 * j, 0], ...trim });
    }
    for (const off of [-1.075, 1.075]) shutters(b, tag, [s * 3.012, 1.609, off], s * half, off > 0 ? 2 : 3);
    const vent = nextId();
    disc(b, [3.061 * s, 3.311, 0], 0.361, 0.056, green, vent, [0, 0, half]);
    disc(b, [3.104 * s, 3.311, 0], 0.261, 0.065, iron, vent, [0, 0, half]);
    for (let i = -2; i <= 2; i++)
      b.box(0.05, 0.037, i % 2 ? 0.48 : 0.393, paint, { id: vent, pos: [s * 3.139, 3.319 + i * 0.091, 0], ...trim });
    // Wrapped tin, turned down at the eaves. Keep one strong roof colour against the white walls.
    moved(b, [0, 4.368, 0], [s * 0.574, 0, 0], () => {
      const tinId = nextId();
      for (let i = 0; i < 14; i++) {
        const x = (i - 6.5) * 0.479;
        b.box(0.488, 0.109, 3.376, i % 3 ? '#a53d29' : '#b94c30', { pos: [x, 0.007, s * 1.681], id: tinId, ...tin, axis: 2 });
        b.box(0.032, 0.127, 3.38, '#d4623a', { pos: [x - 0.217, 0.05, s * 1.681], id: tinId, ...tin, axis: 2 });
        b.box(0.084, 0.172, 0.821, cedar, { pos: [x, -0.124, s * 2.883], id, ...wo });
      }
      for (const x of [-3.359, 3.359]) b.box(0.126, 0.216, 3.566, green, { id, pos: [x, -0.042, s * 1.724], ...trim });
      b.box(6.934, 0.191, 0.116, green, { id, pos: [0, -0.049, s * 3.367], ...trim });
      b.box(6.887, 0.057, 0.137, '#ddceb0', { id, pos: [0, 0.048, s * 3.38], ...tin });
    });
  }
  twig(b, [-3.457, 4.411, 0], [3.457, 4.411, 0], 0.099, 0.099, '#772e26', { id, ...tin });
  shutters(b, tag, [-0.677, 1.603, 2.303], 0, 0);
  shutters(b, tag, [-2.074, 1.603, 2.303], 0, 1);
  [-1.827, 0.037, 1.846].forEach((x, i) => shutters(b, tag, [x, 1.603, -2.303], Math.PI, 4 + i));
  const stove = nextId();
  twig(b, [-1.838, 3.539, -0.399], [-1.838, 4.727, -0.399], 0.151, 0.131, iron, { id: stove, ...tin }, 10);
  for (const y of [4.284, 4.522, 4.711]) disc(b, [-1.838, y, -0.399], 0.162, 0.085, slate, stove, [0, 0, 0], K.METAL);
  b.cone(0.323, 0.236, iron, { id: stove, pos: [-1.838, 4.863, -0.399], ...tin }, 10);

  const door = nextId();
  b.box(1.315, 2.227, 0.158, green, { id: door, pos: [1.296, 1.27, 2.358], ...trim });
  for (let j = 0; j < 6; j++)
    b.box(0.167, 1.92, 0.053, j % 3 ? paint : '#46745d', { id: door, pos: [0.843 + 0.18 * j, 1.256, 2.443], ...trim });
  for (const y of [0.371, 1.308, 2.175]) b.box(1.076, 0.087, 0.053, green, { id: door, pos: [1.296, y, 2.494], ...trim });
  b.box(0.779, 0.644, 0.04, '#30423d', { id: door, pos: [1.296, 1.743, 2.509], ...wo });
  const transom = b.p.length;
  for (const s of sides)
    for (const k of sides) {
      b.box(0.313, 0.249, 0.043, k === 1 ? '#edb152' : '#d9923f', {
        id: door,
        pos: [1.296 + s * 0.181, 1.735 + k * 0.15, 2.523],
        ...plain,
      });
    }
  tag(transom, 0, 0, 0, 5);
  oval(b, brass, [1.709, 1.134, 2.514], [0.067, 0.071, 0.086], door);
  const porch = nextId();
  for (let i = 0; i < 5; i++) {
    const depth = 2.39 + 0.253 * i;
    b.box(6.343, 0.149, 0.243, i % 2 ? board : '#97633b', { id: porch, pos: [0, 0.173, depth], ...wo });
  }
  b.box(1.73, 0.141, 0.449, board, { id: porch, pos: [1.274, 0.124, 3.762], ...wo });
  // The same boards turn and run along the porch to the door.
  for (let i = 0; i < 11; i++) {
    const x = -2.035 + 0.39 * i;
    const y = 0.257 - 0.009 * i;
    b.plank([x, y, 4.043], [x, y, 5.66 + 0.025 * (i % 3)], 0.37, 0.071, WHARF_BOARDS[i % 5], { kind: K.WOOD });
  }
  for (const x of [-2.935, 0.189, 2.906]) {
    b.box(0.146, 2.395, 0.144, green, { id: porch, pos: [x, 1.419, 3.34], ...trim });
    for (const y of [0.37, 2.192]) b.box(0.193, 0.166, 0.186, light, { id: porch, pos: [x, y, 3.34], ...trim });
    twig(b, [x, 1.958, 3.374], [x, 2.813, 2.577], 0.065, 0.078, green, { id: porch, ...wo }, 5);
  }
  b.box(6.413, 0.154, 1.478, slate, { id: porch, pos: [0, 2.64, 3.081], rot: [0.262, 0, 0], ...tin });
  b.box(6.475, 0.172, 0.087, green, { id: porch, pos: [0, 2.412, 3.803], ...trim });
  const sign = nextId();
  b.box(2.859, 0.573, 0.107, cedar, { id: sign, pos: [0.089, 2.549, 3.896], ...wo });
  b.box(2.716, 0.454, 0.044, white, { id: sign, pos: [0.089, 2.549, 3.965], ...trim });
  b.stencil('BELL DOCK', [-1.003, 2.383, 3.992], [1, 0, 0], [0, 1, 0], 0.335, green);
  for (const x of [-1.147, 1.312]) disc(b, [x, 2.548, 3.989], 0.047, 0.021, red, sign);
  lantern(b, 0.62, 1.763, 3.553, true, 1);
  twig(b, [0.624, 2.339, 3.571], [0.624, 2.578, 3.561], 0.027, 0.027, iron, { id: porch });
  moved(b, [0.794, 0.246, 1.736], [-0.115, 0.02, 0], () => canoePaddle(b));
}

function outpost(b) {
  const barrel = nextId();
  moved(b, [-3.581, 0, 2.377], [0, 0, 0], () => {
    loft(
      b,
      '#50717f',
      [
        [0, 0.367, 0.367],
        [0.137, 0.369, 0.369],
        [0.959, 0.366, 0.366],
      ],
      { id: barrel, kind: K.METAL },
    );
    for (const y of [0.053, 0.304, 0.672, 0.948]) ring(b, [0, y, 0], 0.367, 0.029, iron, barrel, [half, 0, 0]);
    disc(b, [0, 0.959, 0], 0.347, 0.017, '#304850', barrel, [0, 0, 0]);
    disc(b, [0, 0.971, 0.018], 0.303, 0.011, '#7caba4', barrel, [0, 0, 0]);
    rod(
      b,
      [
        [0, 0.958, 0],
        [0, 1.324, 0],
        [0.415, 1.443, 0.202],
        [0.419, 2.463, 0.279],
      ],
      0.05,
      iron,
      barrel,
      K.METAL,
    );
  });
  const table = nextId();
  for (const x of [-2.488, -0.805])
    for (const z of [2.721, 3.256]) b.box(0.101, 0.843, 0.102, cedar, { id: table, pos: [x, 0.632, z], ...wo });
  b.box(1.965, 0.121, 0.769, board, { id: table, pos: [-1.64, 1.093, 2.988], ...wo });
  for (const [x, h] of [
    [-2.217, 1.311],
    [-1.856, 1.356],
    [-1.492, 1.306],
  ]) {
    moved(b, [x, h, 3.239], [0, 0, x + 0.178], () => {
      const f = loft(
        b,
        red,
        [
          [-0.209, 0.05, 0.05],
          [-0.131, 0.119, 0.119],
          [0.105, 0.113, 0.113],
          [0.188, 0.056, 0.056],
        ],
        { kind: K.PAINT },
      );
      disc(b, [0, 0.031, 0], 0.12, 0.105, white, f, [0, 0, 0]);
      twig(b, [0, 0.126, 0], [0, 0.301, 0], 0.041, 0.034, cedar, { id: f });
    });
  }
  for (let j = 0; j < 4; j++) ring(b, [-0.963, 1.184 + j * 0.045, 3.017], 0.198, 0.032, straw, table, [half, 0, 0]);
  // Split wood stacked under the right eave.
  for (let j = 0; j < 5; j++)
    for (let k = 0; k < 8 - j; k++) {
      const log = nextId(),
        z = -1.272 + k * 0.369 + 0.176 * j,
        y = 0.142 + j * 0.269;
      const x = 3.603 + 0.095 * Math.sin(k + j * 5);
      twig(b, [2.979, y, z], [x, y, z], 0.161, 0.179, j % 2 ? '#653e2b' : '#795336', { id: log, kind: K.BARK }, 7);
      disc(b, [x + 0.004, y, z], 0.145, 0.023, j % 2 ? straw : board, log, [0, 0, half], K.WOOD, 7);
    }
}
function cabin() {
  const fittings = [];
  const mesh = model(774, (b) => {
    const tag = (start, ...joint) => fittings.push({ start: start / 3, end: b.p.length / 3, joint });
    moved(b, [0, 0, 4.5], [0, 0, 0], () => {
      cabinShell(b, tag);
      outpost(b);
    });
    bellPost(b, tag);
  });
  const joints = new T.BufferAttribute(new Float32Array(4 * mesh.geometry.attributes.position.count), 4);
  for (const { start, end, joint } of fittings) {
    for (let i = start; i < end; i++) joints.setXYZW(i, ...joint);
  }
  mesh.geometry.setAttribute('aBell', joints);
  return mesh;
}
export { cabin };
