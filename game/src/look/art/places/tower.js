import { K, model, moved, metal, twig, half, nextId, sides, tau, sheet, disc, ring, oval, plain, red } from '../drawing.js';
import { wood, paint, heart, iron, pine, zinc, cream, plaque, clump } from './woodland.js';
const girder = '#38525a',
  rail = '#445a57',
  enamel = '#a93824';
const reach = (y) => 3.11 - y * 0.062;
const turns = [0, half, Math.PI, -half];

function trestle(b) {
  const steel = nextId(),
    foot = nextId();
  for (const turn of turns)
    moved(b, [0, 0, 0], [0, turn, 0], () => {
      const pos = (s, y) => [s * reach(y), y, reach(y)];
      const r = reach(0.5);
      b.cyl(0.612, 0.8, 0.806, '#ab9984', { id: foot, pos: [r, 0.341, r], rot: [0, Math.PI / 4, 0], kind: K.STONE }, 4);
      b.box(0.845, 0.147, 0.845, iron, { id: steel, pos: [r, 0.786, r], ...metal });
      for (const s of sides)
        for (const k of sides) disc(b, [r + s * 0.293, 0.88, r + k * 0.293], 0.067, 0.129, zinc, steel, [0, 0, 0], K.METAL, 6);
      clump(b, [r + 0.51, 0, r + 0.31], 0.57);
      b.plank(pos(1, 0.782), pos(1, 22), 0.289, 0.299, girder, { id: steel, ...metal });
      b.plank([r - 0.084, 0.892, r + 0.159], [reach(22) - 0.084, 22, reach(22) + 0.159], 0.063, 0.032, zinc, { id: steel, ...metal });
      for (let i = 0; i < 6; i++) {
        const y = 0.826 + i * 4.235;
        b.box(2 * reach(y), 0.152, 0.141, rail, { id: steel, pos: [0, y, reach(y)], ...metal });
        b.box(0.446, 0.41, 0.436, iron, { id: steel, pos: pos(1, y), ...metal });
        if (i === 5) continue;
        for (const s of sides) twig(b, pos(s, y), pos(-s, y + 4.235), 0.073, 0.073, s > 0 ? '#647c7b' : rail, { id: steel, ...metal }, 5);
        disc(b, [0, y + 2.117, reach(y + 2.117)], 0.167, 0.144, iron, steel);
      }
      for (const s of sides) b.plank(pos(s, 20.317), [s * 2.656, 22, 2.656], 0.16, 0.17, girder, { id: steel, ...metal });
    });
  // Alternate front and back flights. Each landing spans both stringers.
  for (let j = 0; j < 8; j++) {
    const y = 2.75 * j,
      k = j % 2 ? 1 : -1;
    const run = (h) => reach(h) - 0.943;
    const x = k * run(y),
      x2 = -k * run(y + 2.75),
      z = k * 0.51;
    const stairs = nextId();
    for (const s of sides) {
      const side = z + s * 0.405;
      b.plank([x, y - 0.076, side], [x2, y + 2.67, side], 0.13, 0.097, '#835530', { id: stairs, ...wood });
      if (s === k) {
        twig(b, [x, y + 0.739, side], [x2, y + 3.489, side], 0.042, 0.042, rail, { id: stairs }, 5);
        for (const t of [0, 0.5, 1]) {
          const p = x + (x2 - x) * t,
            h = y + 2.75 * t;
          twig(b, [p, h - 0.06, side], [p, h + 0.759, side], 0.039, 0.039, rail, { id: stairs }, 5);
        }
      }
    }
    for (let n = 1; n < 13; n++) {
      const t = n / 13;
      b.box(Math.abs(x2 - x) / 13 + 0.034, 0.095, 0.871, heart, { id: stairs, pos: [x + (x2 - x) * t, y + t * 2.75, z], ...wood });
    }
    b.box(1.026, 0.147, 2.13, '#b8743e', { id: stairs, pos: [x2 - 0.42 * k, y + 2.681, 0], ...wood });
    b.box(1.141, 0.119, 2 * reach(y + 2.75), girder, { id: stairs, pos: [x2 - 0.42 * k, y + 2.56, 0], ...metal });
  }
  b.box(5.92, 0.156, 0.115, rail, { id: steel, pos: [0, 2.949, 2.973], ...metal });
  plaque(b, 'TOWER 9', [0, 2.949, 3.084], 2.541, 0.76);
}
function lookout(b) {
  const deck = nextId(),
    walls = nextId(),
    roof = nextId();
  b.box(5.86, 0.243, 5.86, girder, { id: deck, pos: [0, 22.026, 0], ...metal });
  b.box(5.92, 0.133, 5.92, heart, { id: deck, pos: [0, 22.208, 0], ...wood });
  b.box(4.19, 1.145, 4.19, cream, { id: walls, pos: [0, 22.81, 0], kind: K.SIDING });
  b.box(4.077, 1.717, 4.077, '#203645', { id: walls, pos: [0, 24.073, 0], ...plain });
  for (const a of turns)
    moved(b, [0, 0, 0], [0, a, 0], () => {
      const glass = nextId();
      for (const y of [22.82, 23.342]) twig(b, [-2.84, y, 2.84], [2.84, y, 2.84], 0.059, 0.059, iron, { id: deck }, 6);
      for (let i = -2; i < 2; i++) {
        b.box(0.083, 1.166, 0.083, iron, { id: deck, pos: [i * 1.42, 22.793, 2.84], ...metal });
        const x = i * 1.026 + 0.513;
        b.box(0.979, 1.524, 0.096, '#36626e', { id: glass, pos: [x, 24.119, 2.079], ...plain });
        b.box(0.972, 0.679, 0.074, i % 2 ? '#7aafb6' : '#87b4ae', { id: glass, pos: [x, 24.502, 2.114], ...plain });
        b.box(0.976, 0.163, 0.042, '#d5d6ad', { id: glass, pos: [x, 24.122, 2.138], ...plain });
        for (const d of [-0.21, 0.057])
          b.box(d < 0 ? 0.136 : 0.06, 1.411, 0.045, '#abcfc6', {
            id: glass,
            pos: [x + d, 24.16, 2.162],
            rot: [0, 0, -0.357],
            ...plain,
          });
        b.box(0.101, 1.579, 0.176, pine, { id: glass, pos: [i * 1.026, 24.091, 2.142], ...paint });
      }
      b.box(0.16, 2.723, 0.166, pine, { id: glass, pos: [2.083, 23.577, 2.084], ...paint });
      for (const y of [22.366, 23.317, 24.914]) b.box(4.41, 0.16, 0.207, pine, { id: glass, pos: [0, y, 2.111], ...paint });
      // Wide hipped cap. Raise the ribs a hair above its four planes.
      b.box(5.071, 0.226, 0.148, enamel, { pos: [0, 24.956, 2.481], id: roof, ...paint });
      sheet(
        b,
        [
          [
            [-2.546, 25.04, 2.543],
            [2.546, 25.04, 2.543],
          ],
          [
            [-0.02, 26.634, 0.021],
            [0.02, 26.634, 0.021],
          ],
        ],
        red,
        roof,
        K.METAL,
      );
      for (let j = -3; j < 3; j++)
        twig(
          b,
          [j * 0.843, 25.049, 2.551],
          [0, 26.653, 0],
          j === -3 ? 0.063 : 0.031,
          0.023,
          j === -3 ? '#872c24' : '#e76a37',
          { id: roof, ...metal },
          5,
        );
    });
}
function windsock(b) {
  const id = nextId();
  twig(b, [0, 26.35, 0], [0, 29.214, 0], 0.083, 0.061, iron, { id, ...metal });
  oval(b, heart, [0, 29.259, 0], [0.135, 0.135, 0.135], id);
  for (const k of sides) twig(b, [0, 28.832, 0], [0.881, 28.605 + k * 0.486, 0], 0.034, 0.034, iron, { id });
  ring(b, [0.886, 28.605, 0], 0.495, 0.04, iron, id, [0, half, 0]);
  const rows = [
    [0.88, 28.605, 0.485, 0],
    [1.61, 28.62, 0.434, 0.083],
    [2.28, 28.551, 0.394, 0.242],
    [2.945, 28.362, 0.345, 0.334],
    [3.627, 28.238, 0.287, 0.307],
    [4.364, 28.173, 0.206, 0.133],
    [4.49, 28.173, 0.197, 0.099],
  ];
  sheet(
    b,
    rows.map(([x, y, r, z]) =>
      Array.from({ length: 13 }, (_, j) => {
        const a = (tau * j) / 12;
        return [x, y + r * Math.sin(a), z + r * Math.cos(a)];
      }),
    ),
    (i) => (i % 2 && i !== 5 ? cream : '#e54622'),
    nextId(),
  );
}
export function tower() {
  return model(1931, (b) => {
    trestle(b);
    lookout(b);
    windsock(b);
  });
}
