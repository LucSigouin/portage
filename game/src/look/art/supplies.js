import {
  K,
  model,
  half,
  nextId,
  sides,
  sheet,
  twig,
  rod,
  disc,
  ring,
  stud,
  moved,
  loft,
  ink,
  linen,
  straw,
  gold,
  leather,
} from './drawing.js';

const brass = '#c48939',
  iron = '#485056',
  rust = '#93432f',
  pine = '#d39855',
  deep = '#624230',
  paint = '#317471';
const wood = { kind: K.WOOD },
  tin = { kind: K.METAL };
function scuff(b, id, width, y, z, tone, count) {
  for (let i = 0; i < count; i++) {
    const x = (b.rand() - 0.5) * width * 0.82,
      k = 0.012 + b.rand() * 0.057,
      d = 0.002 + b.rand() * 0.005;
    const u = y + (b.rand() - 0.5) * 0.083;
    sheet(
      b,
      [
        [
          [x - k, u, z],
          [x, u + d, z],
          [x + k, u + d * 1.8, z],
        ],
        [
          [x - k, u, z],
          [x, u - d, z],
          [x + 0.82 * k, u + d * 0.91, z],
        ],
      ],
      tone,
      id,
      K.PLAIN,
    );
  }
}

// The irregular lip of the crate leaves room to see the things packed inside.
function boxBody(b, crate) {
  const w = 0.438,
    d = crate ? 0.313 : 0.269,
    h = crate ? 0.579 : 0.405;
  const bottom = nextId();
  for (let i = -2; i <= 2; i++) b.box(w * 2, 0.049, d * 0.398, deep, { pos: [0, 0.026, i * d * 0.4], id: bottom, ...wood });
  for (const s of sides) {
    for (const f of [false, true]) {
      const u = f ? w : d,
        v = f ? d : w;
      moved(b, [f ? 0 : v * s, 0, f ? v * s : 0], [0, f ? (s < 0 ? Math.PI : 0) : s * half, 0], () => {
        for (let i = 0; i < 3; i++) {
          const y = 0.04 + ((h - 0.04) * (i + 0.5)) / 3;
          const tone = crate ? ['#c8833c', '#e8ac55', '#dda354'][i] : ['#345a55', paint, '#448880'][i];
          const id = b.box(2 * u - 0.01, (h - 0.04) / 3 - 0.003, 0.034, tone, { pos: [0, y, 0], kind: crate ? K.WOOD : K.PAINT });
          scuff(b, id, u * 2, y, 0.018, crate ? '#f9ce8c' : '#ca9151', 6);
          scuff(b, id, u * 2, y - 0.007, 0.019, crate ? '#945023' : '#28433d', 4);
          for (const sign of sides) disc(b, [sign * (u - 0.059), y, 0.018], 0.009, 0.009, ink, id);
        }
        const trim = nextId();
        for (const y of [0.049, h - 0.027])
          b.box(u * 2 + 0.039, 0.052, 0.046, crate ? '#ab6233' : '#234849', { id: trim, pos: [0, y, 0.008], ...wood });
        if (!f) {
          const id = nextId(),
            cy = h * 0.67;
          for (const sign of sides) {
            const x = 0.124 * sign;
            disc(b, [x, cy, 0.028], 0.032, 0.027, iron, id);
            disc(b, [x, cy, 0.042], 0.017, 0.016, ink, id);
          }
          rod(
            b,
            [
              [-0.124, cy, 0.041],
              [-0.106, cy - 0.062, 0.093],
              [0.003, cy - 0.096, 0.098],
              [0.112, cy - 0.062, 0.093],
              [0.124, cy, 0.041],
            ],
            0.016,
            crate ? straw : brass,
            id,
            crate ? K.ROPE : K.METAL,
            18,
            7,
          );
          if (!crate) twig(b, [-0.082, cy - 0.084, 0.099], [0.082, cy - 0.084, 0.099], 0.023, 0.023, leather, { id });
        } else {
          for (const sign of sides) {
            const x = (crate ? 0.28 : 0.292) * sign;
            const id = b.box(0.062, h - 0.009, 0.024, crate ? rust : iron, { pos: [x, h / 2, 0.038], ...tin });
            b.box(0.009, h - 0.026, 0.006, crate ? '#d6794a' : '#788583', { pos: [x - 0.022, h / 2, 0.051], id, ...tin });
            for (const y of [0.055, h * 0.45, h - 0.042]) stud(b, [x, y, 0.052], 0.012, id, crate ? iron : gold);
            if (!crate && s < 0) {
              b.box(0.081, 0.117, 0.034, brass, { pos: [x, h - 0.004, 0.044], id, ...tin });
              twig(b, [x - 0.052, h, 0.049], [x + 0.052, h, 0.049], 0.021, 0.021, gold, { id, ...tin });
            }
          }
          if (crate) {
            b.box(0.353, 0.14, 0.009, '#efcc83', { id: trim, pos: [0, 0.31, 0.018], kind: K.PAINT });
            b.stencil('N.7', [-0.112, 0.26, 0.025], [1, 0, 0], [0, 1, 0], 0.104, ink);
            for (const dx of [-0.051, 0.051]) {
              twig(b, [dx, 0.427, 0.021], [dx, 0.482, 0.021], 0.006, 0.006, deep, { id: trim }, 5);
              for (const k of sides) twig(b, [dx, 0.484, 0.021], [dx + 0.024 * k, 0.459, 0.021], 0.007, 0.005, deep, { id: trim }, 5);
            }
          } else if (s > 0) {
            b.box(0.135, 0.122, 0.027, iron, { pos: [0, h - 0.075, 0.035], id: trim, ...tin });
            b.box(0.093, 0.079, 0.032, gold, { pos: [0, h - 0.079, 0.056], id: trim, ...tin });
            disc(b, [0, h - 0.066, 0.075], 0.014, 0.011, ink, trim);
            b.box(0.015, 0.032, 0.007, ink, { pos: [0, h - 0.085, 0.077], id: trim });
          }
        }
      });
    }
    for (const v of sides) {
      const x = s * w,
        z = v * d;
      const post = b.box(0.068, h, 0.068, crate ? pine : deep, { pos: [x, h / 2, z], ...wood });
      for (const y of [h - 0.053, 0.061]) {
        const colour = crate ? iron : brass;
        b.box(0.108, 0.088, 0.078, colour, { pos: [x - s * 0.015, y, z], id: post, ...tin });
        b.box(0.078, 0.088, 0.108, colour, { pos: [x, y, z - v * 0.015], id: post, ...tin });
        disc(b, [x - s * 0.048, y, z + v * 0.041], 0.011, 0.007, ink, post);
        disc(b, [x + s * 0.041, y, z - v * 0.048], 0.011, 0.007, ink, post, [0, 0, half]);
      }
    }
  }
}

function goods(b) {
  // Packing, folded blanket, preserving jar, a rolled rope and a can of nails.
  b.box(0.79, 0.384, 0.522, deep, { pos: [0, 0.225, 0], ...wood });
  for (let i = 0; i < 4; i++)
    b.box(0.356, 0.061, 0.233, i % 2 ? '#a33d31' : '#c14d33', {
      pos: [-0.178, 0.433 + 0.061 * i, -0.139],
      rot: [0, 0.07 * i, 0],
      kind: K.CLOTH,
    });
  for (const x of [-0.288, -0.099]) {
    const id = nextId();
    for (let j = 0; j < 6; j++)
      ring(b, [x, 0.434 + 0.03 * j, 0.129], 0.082, 0.016, j % 2 ? '#da9948' : straw, id, [half, 0, 0], undefined, K.ROPE, 14);
  }
  moved(b, [0.266, 0.409, -0.115], [0, 0, 0], () => {
    const id = loft(
      b,
      '#529783',
      [
        [0, 0.09, 0.09],
        [0.023, 0.107, 0.107],
        [0.204, 0.107, 0.107],
        [0.238, 0.083, 0.083],
        [0.267, 0.082, 0.082],
      ],
      { kind: K.PLAIN },
    );
    for (const y of [0.076, 0.176]) ring(b, [0, y, 0], 0.106, 0.005, '#9ccbb0', id, [half, 0, 0]);
    disc(b, [0, 0.267, 0], 0.096, 0.034, '#be4728', undefined, [0, 0, 0], K.METAL, 16);
    ring(b, [0, 0.285, 0], 0.081, 0.005, gold, id, [half, 0, 0]);
  });
  const can = nextId();
  for (const [r, h, y, tone] of [
    [0.096, 0.213, 0.517, '#909f96'],
    [0.097, 0.102, 0.521, '#f8d991'],
    [0.099, 0.014, 0.613, '#cfccb5'],
    [0.086, 0.011, 0.622, ink],
  ]) {
    disc(b, [0.137, y, 0.145], r, h, tone, can, [0, 0, 0], K.METAL, 16);
  }
  for (let i = 0; i < 9; i++) {
    const x = 0.137 + Math.sin(i * 2.4) * 0.063,
      z = 0.145 + Math.cos(i * 2.4) * 0.063;
    const p = [x, 0.661 + 0.064 * b.rand(), z];
    twig(b, [0.137, 0.571, 0.145], p, 0.006, 0.007, iron, { id: can, ...tin }, 6);
    disc(b, p, 0.016, 0.009, '#9cacaf', can, [0, 0, 0], K.METAL, 8);
  }
}
function crateLid(b, front) {
  const id = nextId();
  for (const s of sides) {
    b.box(0.94, 0.037, 0.152, front ? '#dfa051' : pine, { pos: [0, 0, s * 0.077], id, ...wood });
    b.box(0.062, 0.019, 0.305, rust, { id, pos: [0.28 * s, 0.022, 0], ...tin });
    for (const f of sides) b.bolt(s * 0.28, 0.037, 0.089 * f, iron, 0.009);
  }
}
export function crate(spent) {
  return model(174, (b) => {
    boxBody(b, true);
    if (spent) {
      moved(b, [0.091, 0.021, 0.593], [0, 0.19, 0], () => crateLid(b, true));
      moved(b, [-0.515, 0.463, -0.161], [0, 0, 1.348], () => crateLid(b, false));
    } else {
      goods(b);
      // The back row of nails holds the pried lid. Both braces bridge the join.
      moved(b, [0, 0.573, -0.313], [-1.125, 0, 0], () => {
        for (const i of [0, 1]) moved(b, [0, 0, 0.154 + 0.307 * i], [0, 0, 0], () => crateLid(b, !!i));
        for (const s of sides) {
          b.box(0.041, 0.025, 0.61, '#a06130', { pos: [0.379 * s, -0.029, 0.304], ...wood });
          twig(b, [0.282 * s, -0.047, 0.555], [0.282 * s, -0.108, 0.569], 0.006, 0.005, iron, tin);
        }
      });
    }
  });
}

// Half-barrel lid. Inside lining, end cheeks, two leather straps and the
// oilcloth all hinge together around the brass pin at the back.
const range = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
function lid(b) {
  const cover = nextId(),
    slats = nextId();
  const arch = (x, r, t) => [x, Math.sin(t * Math.PI) * r * 0.825, Math.cos(t * Math.PI) * r + 0.278];
  sheet(
    b,
    [-0.455, 0.455].map((x) => range(14, (t) => arch(x, 0.279, t))),
    (_, j) => (j % 2 ? '#476963' : '#36645c'),
    slats,
    K.WOOD,
  );
  sheet(
    b,
    [-0.429, 0.429].map((x) => range(14, (t) => arch(x, 0.257, t))),
    (_, j) => (j % 2 ? '#96663f' : '#895739'),
    slats,
    K.WOOD,
  );
  for (const s of sides) {
    const x = s * 0.447;
    for (const a of [x - 0.013, x + 0.013])
      sheet(
        b,
        [0, 0.88, 0.94, 1].map((k) => range(14, (t) => arch(a, k * 0.28, t))),
        (i) => (i === 1 ? brass : paint),
        slats,
        K.PAINT,
      );
    rod(
      b,
      range(14, (t) => arch(x, 0.279, t)),
      0.019,
      brass,
      slats,
      K.METAL,
      18,
      6,
    );
    b.box(0.053, 0.039, 0.594, deep, { pos: [x, 0, 0.278], id: slats, ...wood });
    b.box(0.94, 0.034, 0.038, deep, { pos: [0, 0, 0.278 + s * 0.279], id: slats, ...wood });
    for (const t of [0.12, 0.28, 0.5, 0.72, 0.88]) disc(b, arch(x + 0.014 * s, 0.245, t), 0.011, 0.012, gold, slats, [0, 0, half]);
  }
  const rows = [-0.428, -0.412, -0.394, -0.321, -0.288, -0.222, -0.17, -0.128, -0.075, 0, 0.13, 0.21, 0.31, 0.38, 0.397, 0.415, 0.427];
  const fabric = (x, t) => {
    const fade = Math.sin(4 * t) * 0.007 + 0.01 * Math.cos(x * 19);
    return arch(x, 0.303 + fade, t * (0.86 + 0.02 * Math.sin(x * 24)) + 0.07 + 0.039 * Math.cos(x * 12));
  };
  sheet(
    b,
    rows.map((x) => range(18, (t) => fabric(x, t))),
    (i, j) => (i === 1 || i === 14 || j === 1 || j === 16 ? '#b85630' : j === 0 || j === 17 ? '#d89037' : '#efc377'),
    cover,
  );
  for (const s of sides) {
    const x = s * 0.292;
    const belt = nextId();
    const edge = (x) => range(28, (t) => arch(x, 0.325 - 0.02 * Math.pow(2 * t - 1, 4), t));
    sheet(b, [x - 0.031, x - 0.024, x + 0.023, x + 0.031].map(edge), (i) => (i === 1 ? '#76392c' : '#995437'), belt, K.CLOTH);
    for (const t of [0.073, 0.921]) disc(b, arch(x, 0.32, t), 0.013, 0.012, gold, belt, [t < 0.5 ? 1.38 : -1.38, 0, 0]);
    b.box(0.062, 0.041, 0.052, iron, { pos: [x, 0.006, 0.558], id: belt, ...tin });
  }
  b.box(0.079, 0.099, 0.03, brass, { pos: [0, 0.009, 0.577], ...tin });
  ring(b, [0, 0.009, 0.598], 0.027, 0.009, iron, undefined);
}
export function cache(spent) {
  return model(82, (b) => {
    boxBody(b, false);
    if (!spent) {
      b.box(0.796, 0.321, 0.467, '#69443a', { pos: [0, 0.213, 0], ...wood });
      // A timber cruiser's brass lens and his folded charts.
      for (let j = 0; j < 4; j++) {
        const id = b.box(0.465, 0.026, 0.354, j % 2 ? linen : '#d6ad72', {
          pos: [-0.133, 0.382 + j * 0.026, 0.018],
          rot: [0, j * 0.038, 0],
          kind: K.CLOTH,
        });
        if (j === 3) {
          rod(
            b,
            [
              [-0.348, 0.473, -0.026],
              [-0.278, 0.473, 0.01],
              [-0.239, 0.473, 0.113],
              [-0.167, 0.473, 0.107],
              [-0.072, 0.473, 0.157],
              [0.031, 0.473, 0.132],
            ],
            0.005,
            '#539188',
            id,
          );
          twig(b, [-0.269, 0.473, 0.101], [-0.214, 0.473, 0.138], 0.004, 0.004, rust, { id });
          twig(b, [-0.218, 0.473, 0.09], [-0.266, 0.473, 0.134], 0.004, 0.004, rust, { id });
        }
      }
      twig(b, [0.094, 0.433, 0.09], [0.279, 0.418, 0.092], 0.037, 0.037, leather, {});
      disc(b, [0.262, 0.416, 0.094], 0.119, 0.072, brass, undefined, [0, 0, 0], K.METAL, 18);
      disc(b, [0.262, 0.452, 0.094], 0.102, 0.013, '#508283', undefined, [0, 0, 0]);
      ring(b, [0.262, 0.459, 0.094], 0.112, 0.014, gold, undefined, [half, 0, 0]);
      rod(
        b,
        [
          [0.21, 0.463, 0.087],
          [0.243, 0.463, 0.043],
          [0.276, 0.463, 0.04],
        ],
        0.008,
        linen,
        nextId(),
      );
    }
    moved(b, [0, 0.421, -0.278], [spent ? -1.76 : -0.276, 0, 0], () => lid(b));
    // A pair of leather stays folds in as the lid comes down.
    for (const s of sides) {
      const id = nextId(),
        x = s * 0.411;
      const path = spent
        ? [
            [x, 0.392, 0.016],
            [x, 0.571, -0.079],
            [s * 0.431, 0.774, -0.345],
          ]
        : [
            [x, 0.392, 0.016],
            [x, 0.465, 0.154],
            [s * 0.431, 0.519, 0.068],
          ];
      rod(b, path, 0.013, leather, id, K.CLOTH);
      stud(b, path[1], 0.011, id, gold);
    }
  });
}
