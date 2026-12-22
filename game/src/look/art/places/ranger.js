import { K, sheet, model, sides, twig, half, nextId, moved, disc, plain, metal, ring, red } from '../drawing.js';
import { lantern } from '../equipment.js';
import { shale } from '../finds.js';
import { door, bench } from './joinery.js';
import { plaque, sash, firewood, stovePipe, clump, cream, fir, pitch, pine, cedar, iron, zinc, paint, wood, floatplaneStamp } from './woodland.js';

function roof(b) {
  // A single fall drains to the back. The last metre shelters the veranda.
  moved(b, [0, 2.926, 0.207], [-0.144, 0, 0], () => {
    const id = nextId();
    for (let i = 0; i < 13; i++) {
      const x = -2.613 + i * 0.394;
      b.box(0.392, 0.112, 5.059, i % 3 ? '#733c31' : '#854232', { id, pos: [x, 0, 0], kind: K.METAL, axis: 2 });
      b.box(0.031, 0.083, 5.092, '#c8663b', { id, pos: [x - 0.185, 0.066, 0], ...metal, axis: 2 });
      b.box(0.093, 0.152, 5.071, cedar, { id, pos: [x, -0.112, 0], ...wood, axis: 2 });
    }
    for (const s of sides) {
      b.box(0.128, 0.23, 5.222, pine, { id, pos: [-0.242 + s * 2.587, -0.054, 0], ...paint });
      b.box(5.324, 0.22, 0.118, pine, { id, pos: [-0.242, -0.054, s * 2.557], ...paint });
      b.box(5.365, 0.069, 0.128, cream, { id, pos: [-0.242, 0.048, s * 2.568], ...paint });
    }
  });
}
function walls(b) {
  const id = nextId(),
    trim = nextId();
  b.box(3.77, 0.219, 3.328, '#706b62', { id, pos: [0, 0.107, 0], kind: K.STONE });
  b.box(3.6, 2.305, 3.197, pine, { id, pos: [0, 1.356, 0], kind: K.SIDING });
  for (const s of sides) {
    for (let j = 0; j < 11; j++) {
      const color = ['#3d7056', '#477959', '#507e5f', '#43765d'][j % 4];
      const y = 0.321 + j * 0.214;
      b.box(3.601, 0.21, 0.106, color, { id, pos: [0, y, s * 1.59], ...paint });
      b.box(0.105, 0.21, 3.174, color, { id, pos: [s * 1.792, y, 0], ...paint, axis: 2 });
    }
    const top = (z) => 2.882 + 0.145 * z;
    sheet(
      b,
      [2.53, null].map((y) => [-1.6, 1.6].map((z) => [s * 1.829, y ?? top(z), z])),
      '#467457',
      id,
      K.PAINT,
    );
    if (s === 1) b.box(3.615, 0.53, 0.138, '#467457', { id, pos: [0, 2.831, 1.581], ...paint });
    if (s === -1) b.box(3.604, 0.094, 0.138, '#467457', { id, pos: [0, 2.606, -1.581], ...paint });
    for (const t of sides) {
      const h = t < 0 ? 2.327 : 2.806;
      b.box(0.134, h, 0.158, cream, { id: trim, pos: [s * 1.819, h / 2 + 0.213, t * 1.615], ...paint });
    }
    b.box(3.76, 0.156, 0.126, pine, { id: trim, pos: [0, 0.233, s * 1.664], ...paint });
  }
  sash(b, [-0.895, 1.638, 1.642], 0, 1.206, 0.953, cream, true);
  sash(b, [1.837, 1.572, -0.34], half, 1.105, 0.873);
  sash(b, [-0.536, 1.529, -1.647], Math.PI, 1.003, 0.829);
  sash(b, [-1.852, 1.873, 0.112], -half, 1.151, 0.598);
  b.box(1.29, 2.265, 0.115, cream, { id: trim, pos: [0.826, 1.345, 1.683], ...paint });
  door(b, [0.826, 0.252, 1.771], 1.076, 2.124, '#aa4429');
  plaque(b, 'RANGER', [0.837, 2.792, 2.612], 1.767, 0.471);
  stovePipe(b, -1.138, -0.835, 2.221, 3.981);
}
// A leather-bound register, propped open beside the enamel mug.
function register(b) {
  moved(b, [-.65, .755, 2.126], [.041, -.124, 0], () => {
    const id = nextId();
    const ink = '#403537', page = '#ffeab1';
    b.box(.827, .045, .506, '#782f21', { id, pos: [0, .015, 0], ...paint });
    for (const side of sides) {
      moved(b, [side * .193, .063, 0], [0, 0, side * .081], () => {
        b.box(.38, .07, .468, page, { id, ...paint });
        const stroke = (x, z, w, d, colour, yaw = 0) =>
          b.box(w, .009, d, colour, { id, pos: [x, .04, z], rot: [0, yaw, 0], ...paint });
        if (side < 0) {
          stroke(-.028, -.17, .22, .025, red);
          for (const [j, w] of [.29, .24, .27, .19, .283, .128].entries()) {
            stroke(w * .5 - .146, -.098 + j * .047, w, .014, ink, j % 2 ? -.024 : .032);
          }
          stroke(.108, .176, .082, .024, ink, .17);
        } else {
          floatplaneStamp(b, [.001, .039, -.048], .19, .292, '#e4930d', ink);
          stroke(-.093, .177, .149, .021, ink, .082);
          stroke(-.091, .142, .058, .036, red);
          stroke(.078, .164, .104, .015, ink, -.11);
        }
      });
    }
    b.box(.045, .018, .29, red, { id, pos: [-.013, .092, .199], ...paint });
    b.box(.045, .228, .019, red, { id, pos: [-.013, -.014, .337], ...paint });
  });
}
function porch(b) {
  const id = nextId();
  for (let j = 0; j < 5; j++) b.box(3.993, 0.121, 0.239, j % 2 ? fir : '#a9683a', { id, pos: [0, 0.185, 1.732 + j * 0.25], ...wood });
  b.box(1.796, 0.133, 0.464, fir, { id, pos: [0.817, 0.064, 3.013], ...wood });
  b.box(3.968, 0.148, 0.158, pitch, { id, pos: [0, 0.074, 2.624], ...wood });
  b.box(4.236, 0.14, 0.163, cream, { id, pos: [0, 2.967, 2.486], ...wood });
  for (const s of sides) {
    const x = s * 1.816;
    b.box(0.158, 2.775, 0.156, pine, { id, pos: [x, 1.593, 2.486], ...paint });
    for (const y of [0.354, 2.409, 2.848]) b.box(0.214, 0.118, 0.207, cream, { id, pos: [x, y, 2.48], ...paint });
    b.plank([x, 2.429, 2.486], [s * 1.257, 2.956, 2.486], 0.089, 0.098, pine, { id, ...wood });
    b.plank([x, 2.429, 2.486], [x, 2.924, 1.791], 0.103, 0.099, pine, { id, ...wood });
  }
  bench(b, [-0.853, 0.246, 2.123], 1.459);
  lantern(b, -0.194, 1.957, 2.519);
  twig(b, [-0.194, 2.512, 2.519], [-0.194, 2.972, 2.519], 0.022, 0.021, iron, { id });
  // An enamel mug, left on the bench.
  disc(b, [-1.295, 0.833, 2.124], 0.087, 0.176, cream, id, [0, 0, 0], K.PAINT);
  disc(b, [-1.295, 0.925, 2.124], 0.089, 0.019, iron, id, [0, 0, 0]);
  ring(b, [-1.212, 0.855, 2.124], 0.054, 0.017, red, id);
}
function barrel(b) {
  const id = nextId();
  b.cyl(0.342, 0.308, 0.914, zinc, { id, pos: [0, 0.451, 0], ...metal }, 13);
  for (const y of [0.077, 0.287, 0.722, 0.92]) ring(b, [0, y, 0], 0.309 + 0.039 * y, 0.027, iron, id, [half, 0, 0]);
  disc(b, [0, 0.917, 0], 0.334, 0.026, '#284544', id, [0, 0, 0]);
  disc(b, [0, 0.933, 0], 0.283, 0.017, '#6d9b91', id, [0, 0, 0], K.PLAIN);
  b.box(0.11, 0.009, 0.426, '#afc7b1', { id, pos: [0.084, 0.946, 0], rot: [0, 0.36, 0], ...plain });
}
export function ranger() {
  return model(389, (b) =>
    moved(b, [0, 0, -0.507], [0, 0, 0], () => {
      walls(b);
      roof(b);
      porch(b);
      firewood(b, [-2.14, 0, 0], -half, 10, 5);
      moved(b, [1.636, 0, -2.137], [0, 0, 0], () => barrel(b));
      for (const [x, z, h] of [
        [-2.357, 1.49, 0.42],
        [-2.14, -1.73, 0.626],
        [1.992, 1.217, 0.676],
        [1.896, -1.653, 0.38],
        [-1.51, -1.798, 0.298],
      ]) {
        shale(b, [x, 0.082, z], [0.23, 0.143, 0.31], x, '#788065');
        clump(b, [x, 0, z + 0.133], h);
      }
      register(b);
    }),
  );
}
