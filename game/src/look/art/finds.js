import {
  T,
  K,
  nextId,
  model,
  half,
  tau,
  sides,
  ink,
  linen,
  leather,
  red,
  gold,
  straw,
  plain,
  twig,
  rod,
  ring,
  disc,
  moved,
  sheet,
  shift,
  leaf,
  oval,
  loft,
} from './drawing.js';

const sea = '#69ab9e',
  teal = '#30695f',
  foam = '#ceead1',
  lidRed = '#c43625',
  seal = '#8d2e25';
/** @returns {[number,number,number]} */
const radial = (angle, r, y) => [Math.sin(angle) * r, y, Math.cos(angle) * r];
const arc = (a, c, n, at) => Array.from({ length: n + 1 }, (_, i) => at(a + ((c - a) * i) / n));

// Fire stone. A low overhang makes a pocket for the jar and leaves the red lid visible from the lake.
export function shale(b, pos, size, turn, col) {
  return b.add(new T.DodecahedronGeometry(1), col, { pos, scale: size, rot: [0.06, turn, -0.07], kind: K.STONE });
}
function stone(b) {
  shale(b, [-0.115, 0.026, -0.095], [0.269, 0.066, 0.165], 0.3, '#706c64');
  shale(b, [-0.196, 0.107, -0.099], [0.157, 0.129, 0.153], -0.12, '#656966');
  shale(b, [-0.189, 0.204, -0.125], [0.16, 0.094, 0.154], 0.37, '#999684');
  moved(b, [-0.103, 0.319, -0.148], [0.028, 0.11, 0.37], () => {
    const slab = shale(b, [0, 0, 0], [0.262, 0.061, 0.148], 0.18, '#8c9186');
    for (let j = 0; j < 7; j++) {
      const a = (tau * j) / 10;
      /** @type {[number,number,number]} */
      const p = [-0.095 + 0.037 * Math.sin(a), 0.042, 0.038 * Math.cos(a)];
      oval(b, j % 3 ? '#bdb561' : '#808841', p, [0.024, 0.02, 0.019], slab, undefined, 5);
    }
  });
  for (const [x, z, r] of [
    [-0.171, 0.111, 0.068],
    [-0.283, 0.05, 0.076],
    [-0.231, 0.143, 0.04],
    [-0.12, 0.153, 0.022],
    [0.165, -0.096, 0.079],
    [0.227, -0.06, 0.037],
  ]) {
    shale(b, [x, r * 0.38, z], [r, 0.6 * r, r * 0.82], x * 11, '#8d8a79');
  }
  for (const [x, y, z, k] of [
    [-0.23, 0.061, 0.045, 1],
    [0.162, 0.02, -0.049, 0.87],
    [-0.085, 0.002, 0.15, 0.36],
  ]) {
    moved(b, [x, y, z], [0, k - 0.82, 0], () => {
      const id = nextId();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * tau;
        const end = [k * 0.114 * Math.sin(a), k * (0.128 + 0.028 * Math.cos(3 * a)), k * 0.089 * Math.cos(a)];
        leaf(b, [0, 0, 0], end, k * 0.021, ['#708235', '#607243', '#99a04d'][i % 3], id);
      }
      const chip = nextId();
      if (k > 0.5)
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * tau;
          /** @type {[number,number,number]} */
          const p = [Math.sin(a) * 0.021, 0.126 * k + i * 0.016, Math.cos(a) * 0.021];
          twig(b, [0, 0, 0], p, 0.003, 0.002, leather, { id }, 4);
          oval(b, i ? '#c73322' : '#ed6d29', p, [0.014, 0.017, 0.014], chip);
          oval(b, '#ffb35e', shift(p, -0.005, 0.007, 0.012), [0.003, 0.003, 0.002], chip, undefined, 5);
        }
    });
  }
}
// Paint the letter through the glass in the same opaque ink pass as the rest of Portage.
// The entire sheet, writing and twine follow the cylinder and share its pen group.
function note(b, id) {
  const p = (a, y, r = 0.111) => radial(a, r, y + 0.012 * a);
  const edge = (y, r = 0.111) => arc(-0.94, 0.89, 19, (a) => p(a, y, r));
  sheet(b, [edge(0.043), edge(0.08), edge(0.184), edge(0.213)], '#ffe6ab', id);
  sheet(b, [edge(0.039), edge(0.05)], '#d7ad67', id);
  rod(b, edge(0.044, 0.112), 0.002, '#ae7644', id, K.PLAIN, 18);
  rod(b, edge(0.212, 0.112), 0.0021, '#a6723e', id, K.PLAIN, 18);
  for (const s of sides) {
    const a = s === 1 ? 0.84 : -0.89;
    const at = (y) => p(a, y, 0.112);
    twig(b, at(0.044), at(0.212), 0.007, 0.006, '#d49f5a', { id }, 7);
    twig(b, p(a - 0.015, 0.045, 0.117), p(a - 0.015, 0.212, 0.117), 0.002, 0.002, linen, { id }, 6);
  }
  // Short irregular strokes and Tom’s initial.
  const pen = '#584638';
  for (const [y, start, stop] of [
    [0.182, -0.58, -0.125],
    [0.169, -0.574, 0.42],
    [0.157, -0.56, 0.215],
    [0.144, -0.563, 0.51],
    [0.101, -0.613, 0.41],
    [0.088, -0.562, 0.17],
  ]) {
    rod(
      b,
      arc(start, stop, 14, (a) => p(a, y + Math.sin(a * 47) * 0.0013 + b.rand() * 0.0042, 0.112)),
      0.00144,
      pen,
      id,
      K.PLAIN,
      18,
      4,
    );
  }
  for (const [a, c] of [
    [0.39, 0.665],
    [0.48, 0.55],
  ]) {
    twig(b, p(a, 0.087, 0.114), p(c, a > 0.4 ? 0.064 : 0.087, 0.114), 0.0024, 0.0018, pen, { id }, 5);
  }
  for (const [y, h] of [
    [0.136, 0.068],
    [0.079, 0.015],
  ]) {
    const shine = (t) => radial(-0.72 + t * 0.15, 0.115, y + h * t);
    twig(b, shine(0), shine(1), 0.0021, 0.0044, '#fff8d3', { id });
  }
  for (const y of [0.119, 0.125]) {
    rod(
      b,
      arc(0, tau, 40, (a) => p(a, y + 0.004 * Math.sin(a * 2) - 0.012 * a, 0.115)),
      0.0037,
      red,
      id,
      K.CLOTH,
      46,
    );
  }
  const knot = p(0.294, 0.123, 0.125);
  for (const s of sides)
    rod(
      b,
      [
        knot,
        shift(knot, s * 0.019, 0.009, -s * 0.006),
        shift(knot, s * 0.023, -0.002, -s * 0.008),
        knot,
        shift(knot, s * 0.015, -0.022, -s * 0.003),
      ],
      0.003,
      seal,
      id,
      K.CLOTH,
      17,
    );
  oval(b, lidRed, knot, [0.006, 0.006, 0.005], id);
}
function cap(b) {
  const id = nextId();
  const circle = (r, y, c, h) => disc(b, [0, y, 0], r, h, c, id, [0, 0, 0], K.PAINT, 28);
  circle(0.103, 0, lidRed, 0.032);
  circle(0.104, 0.006, '#f4a042', 0.0035);
  circle(0.105, -0.008, seal, 0.011);
  ring(b, [0, 0.016, 0], 0.099, 0.0055, red, id, [half, 0, 0], undefined, K.PAINT, 26);
  ring(b, [0, -0.013, 0], 0.103, 0.0037, seal, id, [half, 0, 0], undefined, K.PAINT, 26);
  for (let j = 0; j < 32; j++) {
    const a = (tau * j) / 32;
    twig(b, radial(a, 0.103, -0.006), radial(a, 0.103, 0.006), 0.0018, 0.0018, j % 2 ? '#ee7743' : '#eb6935', { id }, 4);
  }
  circle(0.071, 0.0168, linen, 0.002);
  ring(b, [0, 0.0185, 0], 0.063, 0.0019, red, id, [half, 0, 0]);
  for (const s of sides) {
    disc(b, [s * 0.018, 0.019, 0.008], 0.019, 0.002, lidRed, id, [0, 0, 0]);
    leaf(b, [0, 0.02, -0.007], [s * 0.033, 0.02, -0.031], 0.01, '#507644', id, 0.008);
  }
}
function jar(open) {
  return model(304, (b) => {
    stone(b);
    moved(b, [0.032, 0.004, 0.065], [0, 0.074, -0.01], () => {
      const id = loft(
        b,
        sea,
        [
          [0.002, 0.092, 0.092],
          [0.011, 0.105, 0.105],
          [0.03, 0.109, 0.109],
          [0.214, 0.109, 0.109],
          [0.232, 0.102, 0.102],
          [0.246, 0.086, 0.086],
          [0.273, 0.086, 0.086],
        ],
        { kind: K.PLAIN, sides: 26 },
      );
      const bead = (r, y, tone, w) => ring(b, [0, y, 0], r, w, tone, id, [half, 0, 0], undefined, K.PLAIN, 26);
      bead(0.099, 0.01, teal, 0.007);
      bead(0.106, 0.024, '#9ed5b5', 0.005);
      bead(0.089, 0.249, teal, 0.0041);
      bead(0.088, 0.259, '#9bc7a6', 0.005);
      bead(0.085, 0.275, foam, 0.008);
      if (!open) note(b, id);
      else {
        disc(b, [0, 0.273, 0], 0.08, 0.002, '#264c47', id, [0, 0, 0], K.PLAIN, 24);
        bead(0.08, 0.274, teal, 0.0026);
        for (const y of [0.07, 0.075]) bead(0.109, y, '#559487', 0.0013);
      }
      for (const a of [-1.14, 0.962, 2.674, -2.498]) {
        rod(b, [radial(a, 0.109, 0.082), radial(a, 0.11, 0.159), radial(a, 0.109, 0.199)], 0.0045, foam, id);
        twig(b, radial(a, 0.109, 0.054), radial(a, 0.109, 0.068), 0.003, 0.003, linen, { id });
        rod(b, [radial(a, 0.108, 0.214), radial(a, 0.104, 0.228), radial(a, 0.092, 0.242)], 0.0042, foam, id);
      }
      if (!open) {
        const hem = nextId();
        const skirt = (y, r, k) =>
          arc(0, tau, 40, (a) => radial(a, r + k * 0.004 * Math.cos(10 * a), y + k * 0.01 * Math.cos(a * 4 + 0.53)));
        sheet(
          b,
          [skirt(0.238, 0.115, 1), skirt(0.252, 0.099, 0.45), skirt(0.267, 0.093, 0)],
          (i, j) => (i ? (j % 2 ? '#d89639' : gold) : j % 2 ? linen : '#edb346'),
          hem,
        );
        moved(b, [0, 0.285, 0], [0, 0.09, 0], () => cap(b));
      }
    });
    if (open) moved(b, [0.233, 0.039, 0.151], [0.198, -0.37, -0.109], () => cap(b));
  });
}
export const finds = { jar };

const tar = '#473637',
  pine = '#c7844a',
  oak = '#8c5434',
  blue = '#3b737b',
  hull = '#e1c799',
  rope = '#dea94c';
function outboard(b) {
  moved(b, [1.801, 0.776, 0], [0, 0, 0.162], () => {
    const id = nextId(),
      iron = '#3c4850',
      alloy = '#758788';
    b.box(0.344, 0.136, 0.248, iron, { id, kind: K.METAL, pos: [-0.108, -0.101, 0] });
    for (const s of sides) {
      b.box(0.091, 0.211, 0.038, alloy, { id, kind: K.METAL, pos: [-0.245, -0.165, 0.129 * s] });
      disc(b, [-0.088, -0.111, 0.135 * s], 0.058, 0.038, '#b5b4a1', id);
      disc(b, [-0.088, -0.111, 0.156 * s], 0.026, 0.042, iron, id);
    }
    b.box(0.143, 0.697, 0.12, alloy, { id, pos: [0.201, -0.376, 0], kind: K.METAL });
    b.box(0.27, 0.034, 0.219, iron, { id, pos: [0.213, -0.637, 0], kind: K.METAL });
    twig(b, [0.095, -0.728, 0], [0.339, -0.728, 0], 0.066, 0.054, iron, { id, kind: K.METAL });
    for (let j = 0; j < 3; j++) {
      const a = (tau * j) / 3;
      leaf(b, [0.319, -0.728, 0], [0.363, -0.728 + 0.167 * Math.cos(a), 0.154 * Math.sin(a)], 0.061, alloy, id, 0.027);
    }
    /** @returns {[number,number,number,number,number]} */
    const base = (y, w, d) => [y, w, d, 0, 0.085];
    const shroud = loft(
      b,
      '#b33928',
      [
        base(-0.049, 0.223, 0.127),
        base(0.036, 0.303, 0.172),
        base(0.286, 0.301, 0.16),
        base(0.362, 0.261, 0.147),
        base(0.396, 0.161, 0.086),
      ],
      { kind: K.PAINT },
    );
    loft(b, linen, [base(0.063, 0.306, 0.177), base(0.146, 0.305, 0.174)], { kind: K.PAINT, id: shroud });
    loft(b, iron, [base(-0.083, 0.193, 0.123), base(-0.016, 0.26, 0.156), base(0.008, 0.271, 0.157)], { kind: K.METAL, id: shroud });
    for (const s of sides) {
      disc(b, [0.086, 0.113, s * 0.176], 0.073, 0.015, iron, shroud);
      disc(b, [0.086, 0.113, s * 0.186], 0.041, 0.016, gold, shroud);
      for (let j = 0; j < 3; j++)
        b.box(0.02, 0.078, 0.019, seal, {
          pos: [0.173 + j * 0.037, 0.22, s * (0.149 - j * 0.01)],
          id: shroud,
          rot: [0, 0, -0.355],
          ...plain,
        });
    }
    b.cyl(0.057, 0.076, 0.031, iron, { pos: [0.108, 0.403, 0], id: shroud, kind: K.METAL });
    twig(b, [-0.025, 0.013, 0.079], [-0.568, 0.133, 0.214], 0.024, 0.031, alloy, { id });
    twig(b, [-0.568, 0.133, 0.214], [-0.789, 0.182, 0.272], 0.039, 0.042, iron, { id });
  });
}

function wreck(stripped) {
  return model(945, (b) =>
    moved(b, [-0.052, 0.111, 0], [0.201, 0, -0.041], () => {
      // The missing planks reveal a row of knees. Both states share the same broken timbers.
      const path = [
        [-2.031, 0.031, 0.287],
        [-1.803, 0.247, 0.178],
        [-1.471, 0.497, 0.103],
        [-1.068, 0.711, 0.038],
        [-0.616, 0.835, 0.007],
        [-0.124, 0.881, 0],
        [0.359, 0.886, 0.007],
        [0.866, 0.829, 0.021],
        [1.32, 0.741, 0.044],
        [1.612, 0.673, 0.052],
      ];
      const skin = (s, i, row, offset = 0) => {
        const [x, w, up] = path[i];
        const [t, y] = [
          [0.047, 0],
          [0.516, 0.049],
          [0.757, 0.163],
          [0.886, 0.328],
          [0.957, 0.528],
          [1, 0.729],
        ][row];
        return [x + (i ? 0 : 0.286 * (1 - t)), up + y, s * (t * w + offset)];
      };
      const ribs = nextId();
      rod(
        b,
        path.map((_, i) => skin(0, i, 0)),
        0.081,
        tar,
        ribs,
        K.WOOD,
        15,
        6,
      );
      for (const s of sides) {
        for (let i = 1; i < path.length; i++) {
          const rib = Array.from({ length: 6 }, (_, j) => skin(s, i, j, -0.048));
          if (s === 1 && (i === 3 || i === 5)) rib.pop();
          rod(b, rib, 0.048, oak, ribs, K.WOOD, 10, 5);
        }
        for (let j = 0; j < 5; j++) {
          const paint = [tar, '#a65739', blue, hull, blue][j];
          const planks =
            s < 0 || j < 2
              ? [[0, 9]]
              : j === 2
                ? [
                    [0, 4],
                    [5, 9],
                  ]
                : j === 3
                  ? [
                      [0, 3],
                      [6, 9],
                    ]
                  : [
                      [0, 2],
                      [7, 9],
                    ];
          for (const [from, to] of planks) {
            const id = nextId();
            const edge = (row, off) => path.slice(from, to + 1).map((_, i) => skin(s, from + i, row, off));
            const low = edge(j, 0.018),
              high = edge(j + 1, 0.018),
              back = edge(j + 1, -0.005);
            sheet(b, [low, high], paint, id, K.PAINT);
            sheet(b, [high, back], pine, id, K.WOOD);
            sheet(b, [back, edge(j, -0.006)], j > 2 ? '#b18456' : '#77492d', id, K.WOOD);
            if (j === 4) {
              rod(b, high, 0.038, oak, ribs, K.WOOD, high.length * 2, 6);
              rod(b, back, 0.026, straw, ribs, K.WOOD, high.length * 2, 6);
            }
            if (j === 3) {
              const line = low.map((p, k) => p.map((v, r) => v * 0.77 + high[k][r] * 0.23 + (r === 2 ? s * 0.005 : 0)));
              rod(b, line, 0.013, red, id, K.PAINT, line.length * 2);
            }
            if (j > 1)
              for (let k = 1; k < low.length; k++) {
                const p = shift(low[k], 0, 0.104, s * 0.018);
                oval(b, tar, p, [0.014, 0.014, 0.014], id, undefined, 5);
                if ((k + j) % 2 === 0) {
                  const q = shift(low[k - 1], 0, 0.12, s * 0.021);
                  twig(b, p, q, 0.006, 0.004, '#bb8658', { id }, 4);
                }
              }
          }
        }
      }
      const rear = nextId();
      for (let j = 0; j < 4; j++)
        b.box(0.08, 0.169, 0.87 + 0.126 * j, j % 2 ? '#d4b57b' : hull, { id: rear, pos: [1.589, 0.18 + j * 0.164, 0], kind: K.PAINT });
      b.box(0.123, 0.069, 1.395, oak, { pos: [1.589, 0.782, 0], id: rear, kind: K.WOOD });
      twig(b, [-1.746, 0.241, 0], [-2.061, 1.104, 0], 0.073, 0.057, oak, { kind: K.WOOD });
      const bow = nextId();
      ring(b, [-2.074, 0.825, 0.003], 0.067, 0.017, ink, bow);
      for (const [x, y, z, roll, turn, length] of [
        [-0.378, 0.355, 0.644, 1.383, 0.655, 1.283],
        [-0.298, 0.173, 0.153, 1.106, -0.094, 1.697],
        [0.331, 0.281, 0.636, 0.875, -0.213, 1.346],
      ]) {
        b.box(length, 0.162, 0.061, '#af7549', { pos: [x, y, z], rot: [roll, turn, -0.212], kind: K.DRIFT });
      }
      b.box(0.274, 0.093, 1.166, pine, { pos: [-1.103, 0.518, 0], kind: K.WOOD });
      if (!stripped) {
        outboard(b);
        const seat = nextId();
        b.box(0.492, 0.088, 1.479, pine, { pos: [0.798, 0.581, 0], id: seat, kind: K.WOOD });
        for (const s of sides) for (const x of [0.623, 0.962]) disc(b, [x, 0.628, s * 0.656], 0.027, 0.021, ink, seat, [0, 0, 0]);
        const ropeId = nextId();
        for (let j = 0; j < 5; j++) {
          ring(
            b,
            [0.778 + 0.009 * j, 0.659 + 0.046 * j, 0.416],
            0.232,
            0.034,
            j % 2 ? straw : rope,
            ropeId,
            [half, 0.013 * j, 0.082 * j],
            [1, 1.19, 1],
            K.ROPE,
            16,
          );
        }
        rod(
          b,
          [
            [0.663, 0.838, 0.66],
            [0.689, 0.845, 0.89],
            [0.733, 0.547, 0.984],
            [0.647, 0.192, 1.091],
            [0.362, 0.173, 1.146],
            [0.25, 0.244, 1.401],
          ],
          0.032,
          rope,
          ropeId,
          K.ROPE,
          24,
        );
        moved(b, [-1.081, 0.559, 0.16], [0, 0.16, 0], () => {
          const id = b.box(0.303, 0.396, 0.417, '#d68531', { pos: [0, 0.206, 0], kind: K.PAINT });
          b.box(0.304, 0.087, 0.418, '#efb94c', { pos: [0, 0.361, 0], kind: K.PAINT, id });
          b.box(0.23, 0.112, 0.026, ink, { pos: [-0.012, 0.172, 0.209], id, kind: K.PAINT });
          for (const s of sides) twig(b, [-0.026, 0.377, s * 0.124], [-0.026, 0.478, s * 0.098], 0.02, 0.019, tar, { id });
          twig(b, [-0.026, 0.478, -0.103], [-0.026, 0.478, 0.103], 0.023, 0.023, tar, { id });
        });
      }
    }),
  );
}
finds.wreck = wreck;
