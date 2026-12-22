import { T, K, model, nextId, sides, half, twig, metal, moved, ring, rod, disc, plain, straw, red, loft, ribbon } from '../drawing.js';
import { planks, roof, door } from './joinery.js';
import { fir, pitch, heart, pine, iron, zinc, cedar, rust, cream, wood, paint, sash, plaque, clump } from './woodland.js';

function grindstone(b) {
  moved(b, [1.822, 0, 3.139], [0, -0.638, 0], () => {
    const id = nextId();
    for (const s of sides) {
      for (const t of sides) b.plank([t * 0.426, 0, s * 0.272], [t * 0.183, 0.741, s * 0.163], 0.104, 0.101, cedar, { id, ...wood });
      b.box(0.871, 0.137, 0.121, fir, { id, pos: [0, 0.738, s * 0.173], ...wood });
      b.box(0.11, 0.095, 0.51, pitch, { id, pos: [s * 0.347, 0.254, 0], ...wood });
    }
    const wheel = disc(b, [0, 0.85, 0], 0.44, 0.204, '#9f9582', nextId(), undefined, K.STONE, 22);
    ring(b, [0, 0.85, 0.096], 0.377, 0.022, '#d1bf9f', wheel);
    disc(b, [0, 0.85, 0], 0.132, 0.242, iron, wheel);
    disc(b, [0, 0.85, 0.063], 0.058, 0.735, rust, wheel);
    twig(b, [0, 0.85, 0.383], [0.191, 0.694, 0.378], 0.043, 0.041, iron, { id, ...metal });
    twig(b, [0.19, 0.694, 0.356], [0.19, 0.694, 0.621], 0.043, 0.048, heart, { id, ...wood });
  });
}

function driversRack(b) {
  moved(b, [-1.953, 0, -0.392], [0, -half, 0], () => {
    const id = nextId();
    for (const y of [0.42, 1.505]) b.box(3.643, 0.118, 0.147, pitch, { id, pos: [0, y, 0.099], ...wood });
    // The hooked dogs pivot just below the iron ferrules.
    for (let j = 0; j < 3; j++) {
      moved(b, [-0.14 + j * 0.451, 0.108, 0.591], [-0.166, 0, 0.153 - j * 0.042], () => {
        const pole = nextId(),
          h = j === 1 ? 2.224 : 1.896;
        twig(b, [0, -0.125, 0], [0, h, 0], 0.059, 0.048, heart, { id: pole, ...wood });
        for (const y of [0.096, 0.519, h - 0.325]) disc(b, [0, y, 0], 0.069, 0.125, y < 0.5 ? iron : rust, pole, [0, 0, 0], K.METAL, 8);
        twig(b, [0, h - 0.264, 0], [0, h + 0.084, 0], 0.066, 0.012, iron, { id: pole, ...metal });
        rod(
          b,
          [
            [0, h - 0.37, 0],
            [0.172, h - 0.309, 0.034],
            [0.248, h - 0.108, 0.05],
            [0.174, h + 0.016, 0.05],
          ],
          0.028,
          iron,
          pole,
          K.METAL,
        );
        disc(b, [0.037, h - 0.37, 0.048], 0.034, 0.044, cream, pole);
      });
    }
    const rope = nextId();
    twig(b, [-1.16, 1.522, 0], [-1.16, 1.522, 0.46], 0.051, 0.063, iron, { id });
    for (let j = 0; j < 5; j++)
      ring(
        b,
        [-1.16 + 0.018 * j, 1.069, 0.203 + j * 0.051],
        0.332,
        0.041,
        j % 2 ? straw : '#d38f38',
        rope,
        [0, 0, j * 0.052],
        [1, 1.433, 1],
        K.ROPE,
        15,
      );
    rod(
      b,
      [
        [-1.163, 1.55, 0.417],
        [-1.515, 0.817, 0.375],
        [-1.347, 0.216, 0.372],
        [-1.497, 0.073, 0.601],
        [-1.835, 0.05, 0.616],
      ],
      0.033,
      straw,
      rope,
      K.ROPE,
      21,
    );
    // Keep the grain and paint seeds of the pieces that followed the old bar and nail.
    b.seedRand();
    b.seedRand();
  });
}

// The bend sits over the spike. The weight of the long shank tips the claw to one side.
function pryBar(b) {
  const id = nextId(), steel = '#455e68', edge = '#b6ceca';
  const forged = { id, ...metal, flat: true, glow: 0.14 };
  moved(b, [0, 1.212, 0.175], [0.089, 0, 0.15], () => {
    b.beam([-0.122, -0.933, 0], [-0.122, 0, 0], 0.04, steel, forged, 6);
    b.tube([
      [-0.122, -0.012, 0], [-0.12, 0.04, 0], [-0.082, 0.1, 0], [0, 0.122, 0],
      [0.089, 0.094, 0], [0.133, 0.017, 0], [0.134, -0.035, 0],
    ], 0.04, steel, { ...forged, steps: 11 }, 6);
    ribbon(b, edge, [
      [-0.136, -0.91, 0.037], [-0.136, 0.036, 0.037], [-0.117, 0.082, 0.037],
      [-0.081, 0.118, 0.037], [-0.033, 0.134, 0.037], [0.017, 0.135, 0.037],
    ], 0.012, id);
    // A fork for pulling spikes and a flared, freshly ground chisel at the other end.
    for (const s of sides)
      b.plank([0.134, -0.023, s * 0.019], [0.104, -0.127, s * 0.039], 0.035, 0.034, zinc, forged);
    loft(b, zinc, [
      [-1.044, 0.064, 0.009, 0.034, -0.122], [-1.007, 0.057, 0.017, 0.02, -0.122],
      [-0.963, 0.046, 0.03, 0, -0.122], [-0.917, 0.04, 0.04, 0, -0.122],
    ], { ...forged, sides: 6 });
    b.box(0.121, 0.018, 0.019, edge, { ...forged, pos: [-0.122, -1.039, 0.032], rot: [-0.32, 0, 0] });

    // Vermilion on the grip, picked out with two narrow bands of ochre.
    const grip = { id, ...paint, glow: 0.17 };
    loft(b, '#e34a27', [
      [-0.854, 0.045, 0.045, 0, -0.122], [-0.822, 0.063, 0.063, 0, -0.122],
      [-0.494, 0.063, 0.063, 0, -0.122], [-0.462, 0.045, 0.045, 0, -0.122],
    ], { ...grip, sides: 8 });
    for (const y of [-0.798, -0.518])
      loft(b, straw, [[y - 0.012, 0.065, 0.065, 0, -0.122], [y + 0.012, 0.065, 0.065, 0, -0.122]], { ...grip, sides: 8, open: true });
  });
}

/** In the shed's own frame. The boards and nail stay against the inside wall after the bar is taken. */
const deck = .119; // the landmark sits .1 m into the terrain
function drawRack(b) {
  let fresh;
  moved(b, [-1.74, deck, 0.35], [0, half, 0], () => {
    const board = nextId();
    for (const s of sides)
      b.box(0.168, 1.465, 0.068, s < 0 ? fir : '#c48a4e', { id: board, pos: [s * 0.208, 0.7325, 0], ...wood });
    b.box(0.234, 1.465, 0.068, '#dba65f', { id: board, pos: [0, 0.7325, 0.003], ...wood });
    b.box(0.638, 0.11, 0.135, pine, { id: board, pos: [0, 1.471, 0.034], ...paint });
    b.box(0.614, 0.112, 0.13, cedar, { id: board, pos: [0, 0.056, 0.033], ...wood });
    for (const s of sides) {
      b.box(0.034, 0.034, 0.015, straw, { id: board, pos: [s * 0.253, 1.468, 0.103], rot: [0, 0, 0.69], ...metal });
      b.box(0.032, 0.032, 0.016, iron, { id: board, pos: [s * 0.253, 0.056, 0.1], rot: [0, 0, s * 0.14], ...metal });
    }
    const nail = nextId();
    twig(b, [0, 1.271, 0.02], [0, 1.271, 0.247], 0.031, 0.029, iron, { id: nail, ...metal }, 5);
    disc(b, [0, 1.271, 0.248], 0.045, 0.032, iron, nail, undefined, K.METAL, 6);
    fresh = b.p.length / 3;
    pryBar(b);
  });
  return fresh;
}

// The depot faces +Z in the drawing, -Z in the island table. The camera
// and the peg-board marker use the same frame as the actual planks.
export const DEPOT_FRAME = new T.Matrix4().makeRotationY(Math.PI).setPosition(-3.6, 0, -.39);

export function depot() {
  const sections = [];
  const shed = model(1946, (b) => {
    const mark = (part) => sections.push([b.p.length / 3, part]);
    const wallAt = (s) => s < 0 ? 1 : 2;
    const frame = nextId(),
      wall = ['#956549', '#b47c54', '#ad7a52', '#ae845e', '#ba8960'];
    b.box(3.89, 0.184, 4.636, pitch, { id: frame, pos: [0, deck - .124, -0.59], ...wood });
    for (let j = 0; j < 13; j++)
      b.box(0.273, 0.046, 4.522, j % 2 ? '#624338' : '#6c4837', { id: frame, pos: [(j - 6) * 0.284, deck - .023, -0.566], ...wood, axis: 2 });
    mark(3);
    planks(b, 3.8, 2.613, [0, 0, -2.891], Math.PI, wall, true);
    for (const s of sides) {
      mark(wallAt(s));
      planks(b, 4.588, 2.61, [s * 1.9, 0, -0.59], s * half, wall, true);
      mark(4);
      planks(b, 0.691, 2.608, [s * 1.548, 0, 1.707], 0, wall);
      for (const z of [1.71, -2.89]) {
        mark(z > 0 ? 4 : 3);
        b.box(0.186, 2.627, 0.182, pine, { id: frame, pos: [s * 1.904, 1.308, z], ...paint });
      }
      mark(4);
      b.box(0.182, 2.421, 0.262, pine, { id: frame, pos: [s * 1.254, 1.233, 1.788], ...paint });
      moved(b, [s * 1.218, 0.163, 1.928], [0, s * (s === 1 ? 2.824 : 2.674), 0], () => door(b, [-s * 0.598, 0, 0], 1.198, 2.15, red, s));
    }
    b.box(3.983, 0.376, 0.211, cedar, { id: frame, pos: [0, 2.483, 1.719], ...wood });
    mark(5);
    moved(b, [0, 0, -0.59], [0, 0, 0], () =>
      roof(b, 3.8, 4.6, 2.601, 1.269, '#ab794c', ['#487482', '#3f7079', '#477c81', '#719491'], pine, 0.361),
    );
    plaque(b, 'POINTER', [0, 2.705, 1.915], 2.441, 0.564);
    const vent = disc(b, [0, 3.262, 1.823], 0.224, 0.087, pine, nextId());
    for (let i = -1; i <= 1; i++) b.box(i ? 0.34 : 0.41, 0.038, 0.038, cream, { id: vent, pos: [0, 3.258 + i * 0.089, 1.879], ...paint });
    const shelf = nextId();
    mark(3);
    b.box(3.66, 2.422, 0.079, '#352d2e', { id: shelf, pos: [0, 1.31, -2.74], ...plain });
    // Inside, narrow rough-sawn planks and the same little four-pane
    // window seen on the yard side. Keep the wall behind the tool in shade.
    for (const s of sides) {
      mark(wallAt(s));
      for (let i = 0; i < 13; i++) {
        const tint = ['#563c33', '#634535', '#513933', '#664637', '#604034'][i % 5];
        b.box(.047, 2.485, .331, tint, { id: shelf, pos: [s * 1.8, 1.357, -2.55 + i * .334], ...wood });
      }
      for (const y of [.194, 2.46]) b.box(.095, .146, 4.35, cedar, { id: frame, pos: [s * 1.77, y, -.55], ...wood, axis: 2 });
      if (s > 0) sash(b, [1.845, 1.432, -1.234], -half, 1.059, .716, fir);
    }
    mark(3);
    for (const y of [0.766, 1.49]) {
      b.box(3.565, 0.104, 0.529, cedar, { id: shelf, pos: [0, y, -2.449], ...wood });
      for (let j = 0; j < 6; j++) {
        const h = 0.246 + b.rand() * 0.24;
        const x = -1.383 + j * 0.532,
          z = -2.423;
        const can = disc(b, [x, y + 0.046 + h * 0.5, z], 0.158, h, [zinc, rust, heart, pine][j % 4], nextId(), [0, 0, 0], K.METAL);
        for (const t of [0.063, h + 0.047]) disc(b, [x, y + t, z], 0.17, 0.041, iron, can, [0, 0, 0]);
      }
    }
    mark(0);
    b.box(2.455, 0.098, 0.387, fir, { pos: [0, 0.05, 1.926], ...wood });
    mark(2);
    sash(b, [1.996, 1.432, -1.234], half, 1.059, 0.716);
    mark(3);
    sash(b, [-0.51, 1.336, -2.99], Math.PI, 1.131, 0.833);
    mark(1);
    driversRack(b);
    mark(8);
    grindstone(b);
    mark(0);
    for (const [x, z] of [
      [-2.313, -2.584],
      [-2.086, 1.082],
      [2.112, -2.885],
      [2.027, 1.991],
    ])
      clump(b, [x, 0, z], 0.389);
    mark(6);
    sections.push([drawRack(b), 7]);
  });
  // Flat per triangle. Keep everything on the landmark's one draw call.
  const part = new Uint8Array(shed.geometry.getAttribute('position').count);
  sections.forEach(([start, slot], i) => part.fill(slot, start, sections[i + 1]?.[0]));
  shed.geometry.setAttribute('aSection', new T.BufferAttribute(part, 1));
  return shed;
}
