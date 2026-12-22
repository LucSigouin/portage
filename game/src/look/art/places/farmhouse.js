import {
  K,
  nextId,
  model,
  sides,
  half,
  tau,
  ink,
  linen,
  straw,
  red,
  gold,
  leather,
  metal,
  twig,
  rod,
  ring,
  disc,
  stud,
  loft,
  oval,
  sheet,
  leaf,
  apple,
  moved,
  shift,
} from '../drawing.js';
import { lantern } from '../equipment.js';
import { tuft } from '../shore.js';
import { shale } from '../finds.js';

const forest = '#274d44',
  green = '#49765b',
  moss = '#83944b',
  cedar = '#8b5232',
  split = '#ca8c52',
  board = '#ab6940',
  dark = '#563631';
const wood = { kind: K.WOOD },
  trim = { kind: K.PAINT };
const slate = ['#455755', '#50635e', '#566765', '#4a5f5b', '#4b5656', '#59716a'];
function shell(b) {
  b.box(6.69, 0.288, 5.32, '#767168', { pos: [0, 0.111, 0], kind: K.STONE });
  b.box(6.361, 2.544, 4.899, '#835336', { pos: [0, 1.5, 0], ...wood });
  const id = nextId();
  for (const s of sides) {
    // Alternate the notches by half a course. Saw cuts show at all four corners.
    for (let i = 0; i < 10; i++) {
      const y = 0.348 + i * 0.254,
        k = 3.48 + b.rand() * 0.121,
        u = i === 9 ? 2.262 : 2.719 + b.rand() * 0.071;
      twig(b, [-k, y, 2.5 * s], [k, y, 2.5 * s], 0.15, 0.151, [cedar, board, '#945330', '#9f5936'][i % 4], { id, ...wood }, 10);
      twig(b, [3.2 * s, y + 0.121, -u], [3.2 * s, y + 0.121, u], 0.15, 0.15, [board, '#915333', '#a85e35'][i % 3], { id, ...wood }, 10);
      for (const v of sides) {
        disc(b, [v * k, y, s * 2.5], 0.136, 0.015, split, id, [0, 0, half], K.WOOD, 10);
        disc(b, [s * 3.2, y + 0.121, u * v], 0.134, 0.016, '#c88147', id, undefined, K.WOOD, 10);
        if (i % 2 === 0) {
          disc(b, [v * (k + 0.009), y, s * 2.5], 0.078, 0.012, board, id, [0, 0, half], K.WOOD, 9);
          disc(b, [s * 3.2, y + 0.121, (u + 0.011) * v], 0.074, 0.011, board, id, undefined, K.WOOD, 9);
        }
      }
    }
    for (let j = 0; j < 9; j++) {
      b.box(0.144, 0.199, 4.653 - j * 0.572, j % 2 ? board : cedar, { pos: [s * 3.229, 2.805 + j * 0.177, 0], id, ...wood });
    }
    disc(b, [3.326 * s, 3.369, 0], 0.363, 0.091, forest, id, [0, 0, half], K.PAINT, 14);
    disc(b, [3.373 * s, 3.369, 0], 0.276, 0.031, '#2f3433', id, [0, 0, half], K.PLAIN, 14);
    for (let i = -2; i <= 2; i++)
      b.box(0.079, 0.044, 0.492 - 0.037 * Math.abs(i), green, { pos: [3.4 * s, 3.369 + i * 0.09, 0], id, ...trim });
  }
  // Cut shingles in staggered courses over a dark underlay.
  for (const s of sides)
    moved(b, [0, 4.363, 0], [s * 0.556, 0, 0], () => {
      const roof = nextId();
      b.box(7.414, 0.117, 3.55, forest, { id: roof, pos: [0, -0.026, s * 1.75], ...wood });
      for (let i = 0; i < 8; i++) {
        const z = s * (0.233 + i * 0.442);
        for (let j = 0; j < 19 + (i % 2); j++) {
          const edge = i % 2 && (j === 0 || j === 19);
          const x = (j - 9 - (i % 2) * 0.5) * 0.389 + (edge ? (j === 0 ? 0.099 : -0.099) : 0);
          b.box(edge ? 0.195 : 0.39, 0.082, 0.49 + b.rand() * 0.039, slate[Math.floor(b.rand() * 6)], {
            pos: [x, 0.069, z],
            rot: [s * -0.066, 0, 0],
            id: roof,
            kind: K.SHINGLE,
            axis: 0,
          });
        }
      }
      b.box(7.553, 0.211, 0.178, forest, { pos: [0, 0.012, s * 3.56], ...trim });
      b.box(7.579, 0.042, 0.183, moss, { pos: [0, 0.052, s * 3.56], ...trim });
      for (const v of sides) b.box(0.148, 0.221, 3.726, green, { pos: [v * 3.687, 0.009, s * 1.761], ...trim });
    });
  b.box(7.636, 0.173, 0.254, forest, { pos: [0, 4.423, 0], ...trim });
  const stack = nextId();
  b.box(0.589, 0.091, 0.501, '#333e43', { pos: [1.954, 3.873, 0.934], rot: [0.556, 0, 0], id: stack, ...metal });
  disc(b, [1.954, 4.341, 0.934], 0.152, 1.524, '#425152', stack, [0, 0, 0], K.METAL);
  for (const y of [4.016, 4.623, 5.031]) disc(b, [1.954, y, 0.934], 0.171, 0.07, '#222a2c', stack, [0, 0, 0], K.METAL);
  b.cone(0.264, 0.177, '#374146', { pos: [1.954, 5.165, 0.934], id: stack, ...metal }, 10);
}
function windowFrame(b, pos, turn, withJars = false) {
  moved(b, pos, [0, turn, 0], () => {
    const id = nextId();
    b.box(1.228, 1.121, 0.137, forest, { pos: [0, 0, 0], ...trim });
    b.box(1.069, 0.976, 0.107, linen, { pos: [0, 0, 0.083], id, ...trim });
    for (const s of sides) {
      for (const v of sides) {
        b.box(0.463, 0.403, 0.049, v > 0 ? '#f2b95c' : '#f89840', { pos: [s * 0.253, v * 0.221, 0.143], id, kind: K.PLAIN, glow: 0.32 });
      }
      const x = 0.757 * s;
      b.box(0.321, 1.046, 0.113, green, { pos: [x, 0, 0.007], id, ...trim });
      for (const y of [-0.356, 0.356]) b.box(0.333, 0.087, 0.058, forest, { pos: [x, y, 0.081], id, ...trim });
      b.plank([x - 0.118 * s, -0.332, 0.085], [x + 0.118 * s, 0.332, 0.085], 0.074, 0.058, forest, { id, ...trim });
      sheet(
        b,
        [
          [
            [s * 0.221, 0.424, 0.175],
            [s * 0.477, 0.424, 0.175],
          ],
          [
            [s * 0.397, -0.047, 0.191],
            [s * 0.492, -0.063, 0.164],
          ],
          [
            [s * 0.337, -0.452, 0.185],
            [s * 0.49, -0.461, 0.176],
          ],
        ],
        linen,
        id,
      );
      twig(b, [s * 0.393, -0.033, 0.192], [s * 0.494, -0.037, 0.192], 0.024, 0.024, red, { id });
    }
    b.box(1.423, 0.112, 0.307, forest, { pos: [0, -0.555, 0.114], ...trim });
    b.box(1.256, 0.078, 0.142, green, { pos: [0, 0.537, 0.089], id, ...trim });
    if (withJars)
      for (const x of [-0.273, -0.04]) {
        moved(b, [x, -0.498, 0.197], [0, 0, 0], () => {
          const jar = loft(
            b,
            '#6faba0',
            [
              [0, 0.086, 0.086],
              [0.162, 0.086, 0.086],
              [0.205, 0.063, 0.063],
              [0.235, 0.065, 0.065],
            ],
            { kind: K.PLAIN, sides: 10 },
          );
          ring(b, [0, 0.233, 0], 0.068, 0.012, '#bad4b1', jar, [half, 0, 0]);
          disc(b, [0, 0.235, 0], 0.052, 0.012, forest, jar, [0, 0, 0]);
          twig(b, [-0.033, 0.049, 0.079], [-0.037, 0.169, 0.078], 0.008, 0.012, linen, { id: jar });
        });
      }
  });
}
function door(b) {
  moved(b, [0, 0.391, 2.688], [0, 0, 0], () => {
    const id = b.box(1.281, 2.071, 0.139, forest, { pos: [0, 1.034, 0], ...trim });
    for (let i = 0; i < 6; i++)
      b.box(0.167, 1.962, 0.042, i % 2 ? '#a53a27' : '#b3492e', { pos: [(i - 2.5) * 0.168, 0.993, 0.092], ...trim });
    for (const s of sides) b.box(0.087, 2.029, 0.104, linen, { pos: [s * 0.549, 1.024, 0.073], id, ...trim });
    for (const y of [0.159, 0.965, 1.854]) b.box(0.977, 0.092, 0.052, '#81372a', { id, pos: [0, y, 0.129], ...trim });
    b.box(0.568, 0.639, 0.044, linen, { pos: [0, 1.424, 0.129], ...trim });
    b.box(0.452, 0.524, 0.052, '#e9ae56', { pos: [0, 1.424, 0.136], id, glow: 0.24 });
    b.box(0.036, 0.528, 0.025, linen, { id, pos: [0, 1.424, 0.164] });
    b.box(0.45, 0.036, 0.025, linen, { id, pos: [0, 1.424, 0.164] });
    b.box(0.083, 0.19, 0.04, ink, { id, pos: [0.403, 0.904, 0.161], ...metal });
    stud(b, [0.404, 0.933, 0.206], 0.064, id, gold);
    for (const y of [0.219, 1.758]) b.box(0.218, 0.068, 0.049, ink, { pos: [-0.467, y, 0.129], id, ...metal });
    for (const s of sides) oval(b, straw, [0.054 * s, 0.555, 0.132], [0.123, 0.157, 0.026], id, [0, 0, -0.18 * s], 11);
    leaf(b, [0, 0.706, 0.134], [0.174, 0.842, 0.134], 0.051, moss, id);
    twig(b, [0, 0.655, 0.143], [-0.049, 0.812, 0.143], 0.018, 0.013, dark, { id });
  });
}
function porch(b) {
  for (let j = 0; j < 9; j++) b.box(6.922, 0.094, 0.223, j % 2 ? split : '#bc7943', { pos: [0, 0.341, 2.674 + j * 0.224], ...wood });
  b.box(6.93, 0.227, 0.171, cedar, { pos: [0, 0.208, 4.48], ...wood });
  for (const s of sides) {
    for (const z of [2.821, 4.363]) b.box(0.391, 0.331, 0.396, '#6d6960', { pos: [3.121 * s, 0.131, z], kind: K.STONE });
    b.box(0.241, 0.219, 2.051, cedar, { pos: [s * 3.226, 0.211, 3.581], ...wood });
    for (const v of [1, 2]) b.box(0.193, 0.2, 2.067, cedar, { pos: [s * v, 0.213, 3.582], ...wood });
    const id = nextId();
    const x = 3.154 * s;
    b.box(0.183, 1.953, 0.191, green, { id, pos: [x, 1.313, 4.298], ...trim });
    for (const y of [0.48, 1.021, 2.037]) b.box(0.221, 0.112, 0.224, forest, { id, pos: [x, y, 4.298], ...trim });
    b.plank([x, 1.593, 4.292], [x - 0.602 * s, 2.209, 4.292], 0.132, 0.126, green, { id, ...trim });
    for (let i = 0; i < 6; i++) b.box(0.069, 0.681, 0.066, green, { id, pos: [x, 0.708, 2.9 + 0.216 * i], ...trim });
    b.box(0.143, 0.108, 1.46, forest, { id, pos: [x, 1.043, 3.51], ...trim });
  }
  b.box(6.921, 0.166, 0.205, forest, { pos: [0, 2.212, 4.311], ...trim });
  moved(b, [0, 2.547, 3.598], [0.225, 0, 0], () => {
    for (let j = 0; j < 22; j++) b.box(0.334, 0.102, 2.218, slate[(j * 5) % 6], { pos: [(j - 10.5) * 0.335, 0, 0], kind: K.SHINGLE });
    b.box(7.511, 0.148, 0.116, green, { pos: [0, -0.021, 1.112], ...trim });
    for (const s of sides) b.box(0.119, 0.144, 2.253, green, { pos: [3.649 * s, -0.017, 0], ...trim });
  });
  for (let i = 0; i < 2; i++) {
    const h = 0.134 + 0.123 * i;
    b.box(1.733, h, 0.348, cedar, { pos: [0, h * 0.49, 5.084 - 0.331 * i], ...wood });
    b.box(1.796, 0.06, 0.361, split, { pos: [0, h - 0.018, 5.088 - 0.331 * i], ...wood });
  }
  for (let j = 0; j < 11; j++)
    b.box(1.344, 0.016, 0.069, j === 1 || j === 9 ? linen : j % 3 ? '#934531' : '#63382b', {
      pos: [0, 0.398, 3.24 + 0.069 * j],
      kind: K.CLOTH,
    });
  lantern(b, 2.515, 1.55, 4.298);
  rod(
    b,
    [
      [2.513, 2.098, 4.298],
      [2.531, 2.161, 4.298],
      [2.619, 2.199, 4.304],
    ],
    0.018,
    ink,
    nextId(),
  );
}

function chair(b) {
  moved(b, [-1.683, 0.391, 3.681], [0, 0.331, 0], () => {
    const id = nextId();
    for (const s of sides) {
      const x = s * 0.314;
      b.plank([x, 0, -0.255], [x, 1.279, -0.427], 0.07, 0.077, cedar, { id, ...wood });
      b.plank([x, 0, 0.294], [x, 0.741, 0.236], 0.079, 0.088, s === 1 ? '#f5bd6c' : cedar, { id, ...wood });
      b.box(0.121, 0.068, 0.828, split, { pos: [x, 0.726, -0.018], id, ...wood });
      twig(b, [x, 0.226, -0.275], [x, 0.226, 0.28], 0.033, 0.033, board, { id, ...wood });
      stud(b, [x, 0.479, 0.301], 0.022, id, ink);
    }
    for (let j = 0; j < 5; j++) {
      b.box(0.137, 0.075, 0.691, board, { pos: [(j - 2) * 0.138, 0.455, 0], ...wood });
      b.box(0.092, 0.778, 0.062, split, { pos: [(j - 2) * 0.115, 0.881, -0.374], rot: [-0.148, 0, 0], id, ...wood });
    }
    b.box(0.777, 0.146, 0.077, cedar, { pos: [0, 1.241, -0.405], ...wood });
    // A folded wool throw with one tasseled end over the arm.
    const path = [
      [-0.046, 0.536, 0],
      [-0.163, 0.546, 0.012],
      [-0.264, 0.754, 0],
      [-0.376, 0.759, 0],
      [-0.413, 0.513, 0.013],
      [-0.399, 0.271, 0],
    ];
    const cloth = nextId();
    const edge = (x, y, z) =>
      [-0.181, -0.137, -0.114, -0.091, 0.12, 0.142, 0.173, 0.204].map((v, i) => [x, y + 0.015 * Math.sin(i), z + v]);
    sheet(
      b,
      path.map((p) => edge(...p)),
      (_, j) => (j === 1 || j === 5 ? linen : '#963b2b'),
      cloth,
    );
    for (let j = 0; j < 7; j++)
      twig(b, [-0.399, 0.292, -0.154 + 0.054 * j], [-0.397, 0.219, -0.149 + 0.054 * j], 0.013, 0.009, straw, { id: cloth });
  });
}
function apples(b) {
  moved(b, [1.892, 0.392, 3.788], [0, -0.339, 0], () => {
    const id = loft(
      b,
      '#b67838',
      [
        [0, 0.265, 0.265],
        [0.069, 0.298, 0.298],
        [0.357, 0.362, 0.362],
      ],
      { kind: K.CANE },
    );
    for (let j = 0; j < 4; j++)
      ring(b, [0, 0.061 + 0.094 * j, 0], 0.298 + j * 0.021, 0.018, j % 2 ? straw : leather, id, [half, 0, 0], undefined, K.CANE);
    rod(
      b,
      [
        [-0.339, 0.32, 0],
        [-0.317, 0.669, 0],
        [0, 0.81, 0],
        [0.317, 0.669, 0],
        [0.339, 0.32, 0],
      ],
      0.023,
      cedar,
      id,
      K.CANE,
      16,
    );
    for (let j = 0; j < 8; j++)
      apple(
        b,
        [0.239 * Math.sin((tau * j) / 8), 0.391 + 0.023 * Math.sin(j * 4), 0.241 * Math.cos((tau * j) / 8)],
        0.108,
        j % 3 ? red : '#d66e28',
      );
    for (let j = 0; j < 3; j++) apple(b, [0.108 * Math.sin((tau * j) / 3), 0.493, 0.118 * Math.cos((tau * j) / 3)], 0.112);
  });
  apple(b, [1.282, 0.489, 4.121], 0.102);
  apple(b, [1.459, 0.485, 3.959], 0.1, '#d3721e');
}
function snowshoes(b, p, yaw) {
  moved(b, p, [0, yaw, 0], () => {
    for (const s of sides)
      moved(b, [s * 0.312, 0, 0], [0, 0, -s * 0.104], () => {
        const frame = nextId();
        rod(
          b,
          [
            [0.023, -0.866, 0],
            [0.069, -0.521, 0],
            [0.203, -0.247, 0],
            [0.233, 0.206, 0],
            [0.163, 0.516, 0.023],
            [0, 0.589, 0.049],
            [-0.163, 0.516, 0.023],
            [-0.233, 0.206, 0],
            [-0.203, -0.247, 0],
            [-0.069, -0.521, 0],
            [-0.023, -0.866, 0],
          ],
          0.028,
          straw,
          frame,
          K.WOOD,
          28,
          6,
        );
        for (const y of [-0.247, 0.248]) twig(b, [-0.218, y, 0], [0.218, y, 0], 0.022, 0.022, split, { id: frame });
        for (let j = -2; j <= 2; j++) {
          const y = j * 0.073;
          twig(b, [-0.221, y - 0.071, 0], [0.223, y + 0.07, 0], 0.009, 0.009, linen, { id: frame }, 4);
          for (const v of sides) twig(b, [0.079 * j, 0.24 * v, 0], [0.027 * j, 0.539 * v, 0], 0.008, 0.008, linen, { id: frame }, 4);
          twig(b, [j * 0.083, -0.253, 0], [j * 0.081, 0.251, 0], 0.008, 0.008, straw, { id: frame }, 4);
        }
        rod(
          b,
          [
            [-0.128, 0, 0],
            [-0.11, 0.09, 0.097],
            [0.114, 0.09, 0.097],
            [0.124, 0, 0],
          ],
          0.028,
          leather,
          frame,
        );
        twig(b, [-0.204, 0.504, -0.141], [-0.188, 0.493, 0.062], 0.022, 0.023, ink, { id: frame });
      });
  });
}
function rack(b) {
  moved(b, [3.696, 0, -1.13], [0, half, 0], () => {
    for (const s of sides) b.box(0.125, 1.189, 0.125, dark, { pos: [s * 1.071, 0.572, 0.071], ...wood });
    b.box(2.189, 0.123, 0.609, cedar, { pos: [0, 0.089, 0], ...wood });
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 9 - (i % 2); j++) {
        const x = (j - 4 + (i % 2) * 0.5) * 0.216,
          y = 0.249 + i * 0.191,
          z = 0.309 + b.rand() * 0.086;
        const id = twig(b, [x, y, -0.28], [x, y, z], 0.114, 0.111, i % 2 ? dark : cedar, { kind: K.BARK }, 7);
        disc(b, [x, y, z + 0.002], 0.091, 0.015, ['#eeae5a', '#c88448', '#da9957'][j % 3], id, undefined, K.WOOD, 7);
      }
    b.box(2.44, 0.109, 0.881, forest, { pos: [0, 1.239, 0], rot: [0.159, 0, 0], ...wood });
  });
  disc(b, [-4.096, 0.233, 1.644], 0.332, 0.484, dark, undefined, [0, 0, 0], K.BARK, 11);
  disc(b, [-4.096, 0.481, 1.644], 0.294, 0.031, split, undefined, [0, 0, 0], K.WOOD, 11);
}
function garden(b) {
  for (const s of sides) {
    for (const [x, z, k] of [
      [3.193, 4.531, 1.21],
      [2.679, 4.734, 1.98],
      [1.28, 4.633, 1.365],
      [3.654, 1.412, 1.951],
      [3.656, -2.491, 1.526],
      [2.99, -2.736, 2.41],
    ]) {
      const p = [s * x, 0, z];
      tuft(b, p, k, z);
      shale(b, shift(p, s * 0.159, 0.059, 0.038), [0.187, 0.147, 0.136], x, '#908777');
      if (k < 1.8) continue;
      for (let i = 0; i < 4; i++) {
        const base = shift(p, s * 0.021, 0, 0.092),
          tip = shift(base, (i - 1.5) * 0.116, 0.429 + 0.182 * b.rand(), 0.166 * Math.cos(i));
        const stem = twig(b, base, tip, 0.015, 0.009, forest, { kind: K.LEAF });
        for (let j = 0; j < 5; j++)
          oval(
            b,
            i % 3 ? '#f0ae3b' : '#eddec0',
            shift(tip, 0.045 * Math.cos((tau * j) / 5), 0.046 * Math.sin((tau * j) / 5)),
            [0.037, 0.043, 0.034],
            stem,
            undefined,
            6,
          );
        oval(b, leather, shift(tip, 0, 0, 0.024), [0.029, 0.031, 0.031], stem);
      }
    }
  }
}
export const odile = () =>
  model(394, (b) => {
    shell(b);
    porch(b);
    door(b);
    windowFrame(b, [1.763, 1.518, 2.716], 0, true);
    windowFrame(b, [-3.401, 1.482, 0.419], -half);
    windowFrame(b, [3.401, 1.433, 1.259], half);
    windowFrame(b, [0.852, 1.593, -2.714], Math.PI);
    snowshoes(b, [-1.731, 1.523, -2.733], Math.PI);
    snowshoes(b, [-2.039, 1.622, 2.729], 0);
    chair(b);
    apples(b);
    rack(b);
    garden(b);
  });
