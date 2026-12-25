import { bindSkin } from '../animals/rig.ts';
import { emitGrid, gridNormals, loft, ease, rgb, mixRgb, scaleRgb, noise3, PAINTED } from '../animals/sculpt.ts';
import { THIN } from '../b2/geo.js';
import { T, K, nextId, linen, sides, twig, moved, oval, shift } from './drawing.js';

const umber = '#61382a',
  bisque = '#e4b880';
const nose = '#2b2226';

// The swimming line runs along +Z in the drawing. Transform both the spine
// and the section axis into the joint frame before painting the rings.
function pelt(b, id, rows, paint, around, steps, { slant = 0, bend, level = false, hairs = 0, kind = PAINTED.FUR, frame, caps = true } = {}) {
  // On a steep nape, sections normal to the spine can fold through
  // each other. Raise parallel rings after laying them out instead.
  const centreY = 0.058;
  const keys = rows.map(([z, rx, ry, y, x = 0, power = 2]) => {
    const p = new T.Vector3(x, level ? centreY : y, z);
    if (b.root) p.applyMatrix4(b.root);
    return { at: p.toArray(), rx, ry, power };
  });
  const side = new T.Vector3(1, 0, 0);
  if (b.root) side.transformDirection(b.root);
  const start = b.t.length;
  loft(b, keys, paint, {
    id,
    kind,
    caps,
    around,
    steps,
    side: side.toArray(),
    seed: 0.46,
    slant,
    bend,
    relief: level ? (t) => {
      const index = t * (rows.length - 1);
      const i = Math.min(Math.floor(index), rows.length - 2);
      return rows[i][3] - centreY + (rows[i + 1][3] - rows[i][3]) * (index - i);
    } : undefined,
    frame: frame ?? (kind === PAINTED.SCALES ? ([x, , z]) => [x, z] : (_p, _t, [u, v]) => [u * 1.86, v * 2.35]),
  });
  if (hairs) for (let j = start + 2; j < b.t.length; j += 4) b.t[j] = hairs;
}

// Reuse the same light and hair direction on both sides of the shoulder
// seam. The grain sweeps from the crown down along each flank.
function coatColour() {
  const muzzle = 0.28;
  const d = 0.204;
  const brown = rgb('#572e24');
  const crown = rgb('#311f21');
  const highlight = rgb('#9c643d');
  const cheek = rgb('#bb7946');
  const chin = rgb(bisque);
  return ([x, y, z], t) => {
    const face = (-z - muzzle) / d;
    const n = noise3(x * 33, y * 40, z * 28, 12);
    // Wet guard hairs gather in a dark mantle. Grade the russet
    // sides into the foreleg and break the pale chin along the grain.
    const fleck = noise3(21 * x, 36 * y, 14 * z + 7 * y, 4);
    const stripe = t + 0.31 * (fleck - 0.5) + 0.094 * Math.sin(18 * z);
    const mantle = mixRgb(brown, crown, ease(0.45, 0.91, stripe));
    const flank = mixRgb(mantle, highlight, 0.73 * ease(-0.5, 0.42, stripe) * ease(1, 0.64, stripe));
    const socket = Math.exp(-(((face - 0.48) * 6.6) ** 2 + ((t - 0.41) * 4.5) ** 2));
    const warm = 0.85 - 0.4 * ease(0.55, 0.92, t);
    const mask = mixRgb(flank, cheek, warm * ease(-0.45, 0.72, face));
    const throat = ease(0.048, 0.29, -z);
    const edge = -0.95 + 0.27 * throat + 0.89 * ease(0.15, 0.93, face);
    const fur = mixRgb(mixRgb(mask, crown, 1.24 * socket), chin, throat * ease(edge + 0.19, edge - 0.28, stripe));
    // The soft ring of guard hairs at the root meets the darker
    // leather of the paddle. Hide the open end inside the tail stock.
    const root = ease(0.319, 0.396, z);
    return scaleRgb(mixRgb(fur, crown, root * 0.8), 0.67 + 0.32 * n + 0.43 * fleck);
  };
}

function coatFrame(limb = false) {
  return ([x, y, z], _along, [, v]) => {
    const curl = 0.003 * Math.sin(36 * z + 13 * y) + 0.008 * Math.sin(9 * y - 17 * z);
    // The undercoat parts at the crown. Use the signed distance around
    // the body so the grain crosses the forehead with no central seam.
    if (limb) {
      // Sweep the guard hairs across the shoulder before turning down the leg.
      const sweep = 0.074 * ease(-0.112, 0.021, y);
      return [3.96 * y + z, 2.6 * (z + sweep) - 0.9 * x + curl];
    }
    const along = 3.72 * z - 0.48 * y;
    const around = Math.sign(x) * v;
    const flow = 2.26 * around + 0.3 * y + 0.66 * curl;
    return [along + 0.18 * x, flow + 0.014 * Math.sin(41 * z + 32 * x)];
  };
}

// One surface over the shoulder, neck and cheek. A rounded section under
// the jaw turns to a squarer one at the lip.
function swimmer(b, id, spine) {
  const w = 0.151,
    h = 0.137,
    d = 0.204;
  const muzzle = 0.28;
  const height = 0.113;
  const sections = [
    [-0.285, 1.045, 1.03, -0.301],
    [-0.038, 1.026, 0.997, -0.184],
    [0.19, 1.008, 0.937, -0.124],
    [0.376, 0.909, 0.842, -0.101],
    [0.526, 0.803, 0.718, -0.095],
    [0.67, 0.758, 0.641, -0.117],
    [0.8, 0.669, 0.542, -0.147],
    [0.902, 0.549, 0.416, -0.207],
    [0.956, 0.368, 0.301, -0.24],
    [0.986, 0.156, 0.198, -0.246],
  ];
  const rows = sections.map(([z, r, v, y]) => [muzzle + z * d, r * w, v * h, height + y * h, 0, z > 0.51 ? 2.52 : 2.12]);
  const colour = coatColour();
  const paint = ({ around, point }) => colour(point, Math.sin(around * 2 * Math.PI));
  bindSkin(
    b,
    (_x, _y, z) => {
      return ['body', 'head', ease(0.068, 0.245, -z)];
    },
    () => pelt(b, id, [...spine, ...rows], paint, 24, 2, { frame: coatFrame(), kind: PAINTED.BEAVER_COAT, level: true, hairs: 0.72, caps: false }),
  );
}

// A whisker leaves the pad nearly straight, falls with distance and
// tapers to a hairline. Keep the highest arc below the eye when alert.
function whiskers(b, side, w, h, d) {
  const rootDir = new T.Vector3(0, 1, 0).transformDirection(b.root);
  const follicle = rgb(umber);
  const angles = [
    [0.027, 0.019, 0.16],
    [0.022, 0.034, 0.224],
    [0.007, 0.036, 0.144],
    [-0.004, 0.055, 0.19],
    [-0.012, 0.059, 0.097],
    [-0.019, 0.033, -0.045],
  ];
  for (let j = 0; j < angles.length; j++) {
    const [arch, drop, spread] = angles[j];
    const natural = 0.0024 * side * (j % 2 ? 1 : -1);
    const sx = [0.322, 0.267, 0.376, 0.291, 0.355, 0.232][j];
    const root = [side * w * sx, -h * (0.119 + 0.036 * j), d + 0.009];
    const rings = [];
    const colour = rgb(j === 1 || j === 3 ? '#fae4b2' : '#765347');
    const steps = 4;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const point = new T.Vector3(
        root[0] + (w * (0.49 + spread) + natural) * side * t,
        root[1] + (arch + natural) * t - (drop + natural) * t * t,
        root[2] + ((0.031 - 0.005 * j) * t - (0.082 + 0.011 * j) * t * t),
      ).applyMatrix4(b.root);
      const radius = k === 0 ? 0.00224 : 0.00144 * (1 - 0.87 * t);
      rings.push({ at: point.toArray(), rx: radius, ry: radius });
    }
    loft(b, rings, ({ along }) => (along < 0.1 ? follicle : colour), {
      id: THIN,
      kind: K.PLAIN,
      side: rootDir.toArray(),
      seed: 0.9,
      around: 3,
      steps: 1,
      caps: false,
    });
  }
}

function fineLine(b, colour, points, radius, id) {
  b.tube(points, radius, colour, { id, steps: points.length, kind: K.PLAIN, flat: true }, 3);
}

// A low, folded ear embedded just behind the cheek. Turn the lip out
// towards the listener, with an amber rim and a dark recessed concha.
function roundEar(b, id, s) {
  const shade = rgb('#382229'), leather = rgb('#845136'), edge = rgb('#d49353');
  moved(b, [s * 0.111, 0.092, -0.04], [-0.296, s * 1.13, -s * 0.58], () => {
    pelt(b, id, [
      [-0.033, 0.022, 0.024, -0.01],
      [-0.018, 0.033, 0.036, 0.001, -s * 0.005],
      [-0.003, 0.034, 0.04, 0.003, -s * 0.005],
      [0.009, 0.031, 0.035, 0.005, -s * 0.005],
      [0.014, 0.026, 0.029, 0.005, -s * 0.004],
      [0.016, 0.021, 0.024, 0.005, -s * 0.004],
      [0.018, 0.015, 0.019, 0.005, -s * 0.004],
    ], ({ along, around }) => {
      const warm = 0.43 + 0.53 * Math.sin(6.283 * around - 0.54 * s);
      const shell = mixRgb(shade, leather, 0.46 + warm * 0.4);
      return mixRgb(mixRgb(shell, edge, warm * ease(0.29, 0.63, along)), shade, ease(0.59, 0.89, along));
    }, 14, 1, {
      hairs: 0.55,
      frame: coatFrame(),
      bend: ([x, y], normal) => {
        // Lay the lower rim into the crown and soften the rear fold.
        const root = ease(0.224, 0.193, y);
        normal.lerp(new T.Vector3(x, y - 0.084, 0).normalize(), 0.88 * root).normalize();
      },
    });
    fineLine(b, '#95523a', [[0.022 * s, -0.008, 0.012], [0.014 * s, -0.004, 0.019],
      [0.006 * s, 0.003, 0.02], [0.004 * s, 0.012, 0.017]], 0.0037, id);
  });
}

function face(b, p, id) {
  moved(b, p, [0, 0, 0], () => {
    const w = 0.151,
      h = 0.137,
      d = 0.204;
    for (const s of sides) {
      roundEar(b, id, s);
      // A continuous lens and lid. The small catchlight sits just inside
      // the silhouette even when the head swings away from the camera.
      const eye = [s * w * 0.692, h * 0.278, d * 0.492];
      const er = 0.018;
      const gaze = [-0.455, s * 0.78, s * 0.25];
      const iris = rgb('#b8692a');
      const lid = rgb('#4e2821');
      const pupil = rgb('#14121b');
      moved(b, eye, gaze, () => {
        pelt(
          b,
          id,
          [
            [-0.013, er * 1.45, er * 1.21, 0],
            [0.005, er * 1.31, er * 1.1, 0],
            [0.01, er * 1.06, er * 0.91, 0],
            [0.013, er * 0.92, er * 0.79, 0],
            [0.016, er * 0.67, er * 0.63, 0],
            [0.0175, er * 0.28, er * 0.25, 0],
          ],
          ({ along, around }) => {
            if (along < 0.21) return lid;
            if (along < 0.5) return pupil;
            const t = Math.sin(around * 2 * Math.PI);
            return mixRgb(pupil, iris, ease(0.86, 0.6, along) * (0.59 - 0.45 * t));
          },
          14,
          1,
          { kind: K.PLAIN },
        );
        // The short warm fold above the eye disappears under the fur.
        fineLine(b, '#b47744', [[-s * 0.022, 0.007, 0.002], [-s * 0.011, 0.015, 0.007],
          [0, 0.017, 0.007], [s * 0.016, 0.012, 0.001]], 0.0022, id);
        oval(b, '#efb079', [-0.005, -0.007, 0.0158], [0.0024, 0.0013, 0.001], id, [0.25, -0.15, 0], 4);
        oval(b, '#ffedc8', [0.002, 0.005, 0.0169], [0.0042, 0.0042, 0.0018], id, [-0.29, 0.15, 0], 7);
      });
      const biscuit = rgb('#d9a76f');
      const fawn = rgb('#955936');
      const pad = 0.235 * w * s;
      // The two whisker pads round away from a narrow cleft under the nose.
      const lip = [0, -h * 0.34, d + 0.006];
      const cheek = ([x, y, z], normal) => {
        const a = ease(d + 0.002, d - 0.016, -z - p[2]);
        normal.lerp(new T.Vector3(x * 0.79, y - p[1] + h * 0.18, -d * 0.58).normalize(), 0.94 * a).normalize();
      };
      pelt(
        b,
        id,
        [
          [d - 0.067, w * 0.301, h * 0.266, -h * 0.165, pad],
          [d - 0.031, w * 0.355, h * 0.256, -h * 0.182, pad],
          [d - 0.009, w * 0.346, h * 0.222, -h * 0.192, pad],
          [d + 0.004, w * 0.265, h * 0.202, -h * 0.211, pad],
          [d + 0.009, w * 0.157, h * 0.124, -h * 0.211, pad],
          [d + 0.011, w * 0.039, h * 0.037, -h * 0.211, pad],
        ],
        ({ around, along }) => mixRgb(biscuit, fawn, (0.85 - 0.71 * along) * ease(-0.3, 0.82, Math.sin(around * 6.28))),
        14,
        1,
        { bend: cheek, hairs: 0.49, frame: ([x, y, z]) => [x * 2.12 - z * s * 0.85, y * 3.4 - x * s * 0.85] },
      );
      fineLine(
        b,
        '#654031',
        [
          lip,
          shift(lip, s * w * 0.128, -h * 0.041, -0.001),
          shift(lip, s * w * 0.274, -h * 0.061, -0.004),
          shift(lip, s * w * 0.422, -h * 0.056, -0.011),
          shift(lip, s * w * 0.525, -h * 0.044, -0.029),
        ],
        0.00185,
        id,
      );
      whiskers(b, s, w, h, d);
      // Incisors just show below the split lip. Keep the roots behind it.
      const amber = rgb('#ac5625'),
        tip = rgb('#f8bc63');
      pelt(
        b,
        id,
        [
          [0.205, 0.009, 0.008, -0.047, s * 0.011, 3.6],
          [0.213, 0.0105, 0.015, -0.057, s * 0.011, 4],
          [0.217, 0.009, 0.011, -0.059, s * 0.0101, 3.8],
        ],
        ({ around }) => mixRgb(amber, tip, ease(0.7, -1, Math.sin(around * 6.28))),
        8,
        1,
        { kind: K.PLAIN },
      );
    }
    const bridge = d * 0.996;
    const rim = rgb('#61463d'),
      shade = rgb(nose);
    pelt(
      b,
      id,
      [
        [bridge - 0.018, w * 0.22, h * 0.128, 0.006],
        [bridge, w * 0.281, h * 0.159, 0.006, 0, 2.27],
        [bridge + 0.011, w * 0.239, h * 0.143, 0.005],
        [bridge + 0.016, w * 0.121, h * 0.085, 0.004],
      ],
      ({ around }) => mixRgb(shade, rim, 0.77 * ease(0.32, 1, Math.sin(around * 2 * Math.PI))),
      18,
      1,
      { kind: K.PLAIN },
    );
    for (const s of sides) {
      // A wet crescent catches light above the soft nostril.
      fineLine(b, '#926b55', [[s * 0.013, 0.007, bridge + 0.015],
        [s * 0.021, 0.011, bridge + 0.014], [s * 0.028, 0.012, bridge + 0.011],
        [s * 0.033, 0.008, bridge + 0.008]], 0.0024, id);
      oval(b, '#150f19', [s * w * 0.145, 0.003, bridge + 0.014], [0.011, 0.0064, 0.0034], id, [0, s * 0.33, s * 0.19], 6);
      oval(b, '#ab8270', [s * w * 0.135, 0.011, bridge + 0.015], [0.006, 0.0019, 0.002], id, [0, s * 0.31, s * 0.23], 4);
    }
    twig(b, [0, 0.002, bridge + 0.012], [0, -h * 0.34, d + 0.006], 0.00165, 0.00124, '#603729', { id }, 5);
  });
}
// The small forehands curl around loose bark. Four fingers reach
// forward from the palm, with a much shorter inner thumb.
function forehand(b, id, s) {
  const heel = rgb('#362328'), palm = rgb('#52352b'), nail = rgb('#856046');
  pelt(b, id, [
    [-0.022, 0.009, 0.009, 0.001],
    [-0.007, 0.024, 0.021, 0.001],
    [0.016, 0.031, 0.021, -0.002],
    [0.035, 0.032, 0.014, -0.007],
    [0.046, 0.022, 0.007, -0.011],
  ], ({ along }) => mixRgb(heel, palm, along), 7, 1);
  for (let i = 0; i < 5; i++) {
    const length = [0.047, 0.063, 0.072, 0.07, 0.056][i];
    const x = s * (i - 2) * 0.014;
    const r = [0.0075, 0.0095, 0.011, 0.01, 0.008][i];
    pelt(b, id, [
      [0.014, r, 0.011, -0.005, x * 0.56],
      [length * 0.64, r * 1.05, 0.0115, -0.009, x * 0.84],
      [length * 0.85, r * 0.8, 0.008, -0.013, x * 0.98],
      [length, r * 0.47, 0.005, -0.016, x],
      [length + 0.006, 0.0005, 0.0005, -0.022, x * 0.96],
    ], ({ along }) => along > 0.86 ? nail : mixRgb(palm, heel, along), 4, 1, { caps: false });
  }
}

// A single web from heel to nail. The low valleys between knuckles
// deepen towards the tips, where the short middle claw turns down.
function webbedFoot(b, id, s) {
  const heel = rgb('#302127'), web = rgb('#442a24'), nail = rgb('#876046');
  const span = 0.053;
  const length = 0.119;
  const reach = [0.51, 0.83, 1, 0.94, 0.71];
  const crown = 0.013;
  const sections = [
    // width, length, sole, rise of centre, relief at the knuckles
    [0.055, -0.228, -0.006, 0, 0],
    [0.51, -0.107, -0.019, 0.042, 0],
    [0.67, 0.15, -0.0235, 0.041, 0.13],
    [0.83, 0.49, -0.022, 0.029, 0.28],
    [1, 0.77, -0.0225, 0.018, 0.66],
    [1.072, 0.94, -0.023, 0.012, 0.48],
    [1.11, 1, -0.0215, 0, 0],
  ];
  const top = [], sole = [], colours = [], uv = [];
  for (const [width, along, y, rise, relief] of sections) {
    const upper = [], lower = [], colour = [], frame = [];
    for (let k = 0; k <= 10; k++) {
      const digit = s > 0 ? k : 10 - k;
      const ridge = k % 2;
      const side = k / 5 - 1;
      const arch = Math.sqrt(1 - side * side);
      const n = Math.floor(digit / 2);
      const tip = ridge ? reach[n] : 0.975 * Math.min(reach[n - 1] ?? 0.39, reach[n] ?? 0.39);
      const x = span * width * (0.85 * side + 0.15 * Math.sin(Math.PI * side / 2));
      const z = along * length * (1 + (tip - 1) * ease(0.26, 1.05, along));
      const base = y + (1 - arch) * 0.012;
      const high = base + rise * arch + (ridge - 0.43) * crown * relief * arch;
      upper.push(new T.Vector3(x, high, z).applyMatrix4(b.root));
      lower.push(new T.Vector3(x, base, z).applyMatrix4(b.root));
      const tone = mixRgb(heel, web, ease(0.08, 0.61, along));
      const cut = mixRgb(tone, heel, (1 - ridge) * relief * 0.66);
      colour.push(mixRgb(cut, nail, ease(0.86, 1, along) * ridge));
      frame.push([2.6 * z, 3.1 * x]);
    }
    top.push(upper);
    sole.push(lower);
    colours.push(colour);
    uv.push(frame);
  }
  emitGrid(b, top, gridNormals(top, false), colours, uv, id, PAINTED.FUR, 0.4);
  const underside = sole.map(row => row.slice().reverse());
  emitGrid(b, underside, gridNormals(underside, false), colours.map(row => row.slice().reverse()), uv, id, PAINTED.FUR, 0.4);
}

// The upper leg sinks into the haunch and narrows into a crooked wrist.
// Rows are laid from shoulder to ankle, so the darker guard hairs run down.
function leg(b, id, s, back, rows) {
  const coat = coatColour();
  const socket = 'body';
  const joint = (back ? 'hind' : 'fore') + s;
  const low = -0.122;
  const high = 0.039;
  const blend = (_x, y) => y < low
    ? [joint, 'paw' + joint, ease(low, -0.153, y)]
    : [socket, joint, ease(high, low, y)];
  const shoulder = ([x, y], normal) => {
    const side = new T.Vector3(x, y - (back ? 0.045 : 0.038), back ? 0.023 : -0.041).normalize();
    normal.lerp(side, 0.97 * ease(-0.12, -0.057, y)).normalize();
  };
  const cuff = rgb('#382422');
  bindSkin(b, blend, () =>
    pelt(
      b,
      id,
      rows.map(([x, y, z, rx, ry]) => [z, rx, ry, y, x * s]),
      ({ along, point }) => {
        const t = (point[1] - (back ? 0.046 : 0.038)) / 0.176;
        return mixRgb(coat(point, t), cuff, ease(0.52, 1, along));
      },
      10,
      1,
      { bend: shoulder, frame: coatFrame(true), kind: PAINTED.BEAVER_COAT, hairs: 0.46 },
    ),
  );
  const [x, y, z] = rows.at(-1);
  bindSkin(
    b,
    () => [joint, 'paw' + joint, 1],
    () =>
      moved(b, [s * x, y, z], [0.29, s * (back ? 0.19 : 0.32), 0], () => {
        if (back) webbedFoot(b, id, s);
        else forehand(b, id, s);
      }),
  );
}
function poplar(b) {
  const id = nextId();
  const stem = [
    [0.106, 0.062, 0.53],
    [0, 0.047, 0.511],
    [-0.171, 0.05, 0.477],
    [-0.241, 0.041, 0.308],
    [-0.278, 0.037, 0.094],
    [-0.313, 0.048, -0.153],
    [-0.349, 0.04, -0.336],
  ];
  // Exposed heartwood at the bite, then a long flexible switch.
  // Sample the bite explicitly so the branch turns about the centre
  // of its cross section, then ease round the bend past the cheek.
  const bends = [stem[0], [0.028, 0.049, 0.516], stem[1], [-0.028, 0.048, 0.506],
    [-0.105, 0.05, 0.494], stem[2], [-0.211, 0.047, 0.42], stem[3], stem[4], stem[5],
    [-0.332, 0.052, -0.246], stem[6]];
  const wood = rgb('#d59a59'), bark = rgb('#704533');
  const rings = bends.map((point, i) => {
    const r = 0.011 - 0.002 * ease(5, bends.length - 1, i);
    return { at: new T.Vector3(...point).applyMatrix4(b.root).toArray(), rx: r, ry: r };
  });
  loft(
    b,
    rings,
    ({ along, around }) => mixRgb(bark, wood, (0.6 + 0.34 * Math.cos(6.283 * around))
      * (0.21 + 0.71 * ease(0.23, 0.03, Math.abs(along - 0.2)))),
    { id, kind: K.BARK, side: [0, 1, 0], around: 4, steps: 1, seed: 0.31 },
  );
  twig(b, stem[0], [0.132, 0.064, 0.535], 0.011, 0.006, linen, { id }, 6);
  const tones = [
    ['#658044', '#adb850'],
    ['#889a41', '#cebd53'],
    ['#48663f', '#759044'],
    ['#708c36', '#abc056'],
  ];
  // Alternating sprays. Each leaf opens from a short petiole into
  // broad shoulders and curls over at the point.
  for (const [i, n, reach] of [[2, 0.56, -0.102], [4, 0.94, -0.116],
    [5, 0.82, 0.018], [6, 0.73, -0.081]]) {
    const end = shift(stem[i], reach, n * 0.047, -0.074 * n);
    twig(b, stem[i], end, 0.0067, 0.0028, umber, { id }, 4);
    const count = i === 4 ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const angle = j * 2.31 + i * 1.61;
      const offset = Math.sin(3.1 * angle + i);
      const twist = Math.cos(1.76 * angle);
      const wide = n * (0.73 + 0.074 * offset);
      const axis = new T.Vector3(
        0.115 * Math.cos(angle),
        0.093 + 0.045 * Math.sin(angle),
        -0.062 + 0.087 * Math.sin(angle),
      ).multiplyScalar(n * (1 + 0.13 * twist));
      const side = axis.clone().cross(new T.Vector3(0.27, 1, -0.23))
        .normalize().applyAxisAngle(axis.clone().normalize(), Math.cos(angle) * 1.31);
      const normal = side.clone().cross(axis).normalize();
      // Around a curved midrib the blade broadens abruptly, rolls
      // one margin toward the sky, then narrows into a drooping tip.
      const shape = [[0, .001], [.16, .002], [.27, .027], [.39, .042],
        [.55, .046], [.71, .041], [.86, .028], [1, .0003]];
      const leaf = shape.map(([t, width]) =>
        [-1, 0, 1].map((k) => {
          const bend = t * (1 - t);
          const span = wide * width * k * (1 + .17 * offset * k);
          const edge = .46 * Math.abs(span) + span * (t - .28) * twist;
          return new T.Vector3(...end)
            .addScaledVector(axis, t + .37 * offset * width * k)
            .addScaledVector(side, span + .026 * twist * bend)
            .addScaledVector(normal, edge + .044 * bend * offset)
            .addScaledVector(new T.Vector3(0, 1, 0), .051 * bend - (.021 + .017 * twist) * t ** 3)
            .applyMatrix4(b.root);
        }),
      );
      const [shade, light] = tones[(i + j) % 4].map(rgb);
      const colours = shape.map(([t]) => [-1, 0, 1].map(k => t < .17 ? rgb('#a78a4c') :
        mixRgb(shade, light, k ? .21 + .21 * twist * k + .26 * t : .95)));
      const uv = shape.map(([t, width]) => [-1, 0, 1].map(k => [t, width * k * 10]));
      emitGrid(b, leaf, gridNormals(leaf, false), colours, uv, id, PAINTED.POPLAR_LEAF, .59);
    }
  }
}
export function beaver(part) {
  const body = nextId();
  part('body', null, [0, 0, 0], (b) => {
    swimmer(
      b,
      body,
      [
        [-0.395, 0.013, 0.012, 0.006],
        [-0.376, 0.117, 0.115, 0.016],
        [-0.302, 0.177, 0.168, 0.044],
        [-0.193, 0.208, 0.194, 0.057],
        [-0.064, 0.21, 0.195, 0.048],
        [0.034, 0.195, 0.171, 0.047],
        [0.111, 0.18, 0.157, 0.049],
        [0.166, 0.166, 0.152, 0.052],
      ],
    );
  });
  part('tail', 'body', [0, 0.012, -0.345], (b) => {
    const tail = nextId();
    // Rotate from a flat bind pose so the tail can settle on land or trail in the water.
    moved(b, [0, 0.012, -0.345], [0, 0, 0], () => {
      const brown = rgb('#373038'),
        seam = rgb('#60493e'),
        root = rgb(umber);
      pelt(
        b,
        tail,
        [
          [-0.416, 0.016, 0.005, -0.009],
          [-0.403, 0.054, 0.012, -0.013],
          [-0.373, 0.084, 0.017, -0.021],
          [-0.328, 0.102, 0.021, -0.033],
          [-0.267, 0.114, 0.024, -0.043],
          [-0.204, 0.11, 0.028, -0.046],
          [-0.146, 0.092, 0.032, -0.041],
          [-0.084, 0.067, 0.04, -0.029],
          [-0.031, 0.066, 0.052, -0.014],
          [0.033, 0.081, 0.061, 0],
        ],
        ({ point: [x, y, z], around }) => {
          const band = Math.abs(Math.cos(around * 2 * Math.PI));
          const base = mixRgb(brown, root, ease(0.471, 0.382, z));
          const fleck = noise3(x * 29, y * 38, z * 24, 7);
          const worn = ease(0.86, 1.1, band + 0.125 * fleck);
          return scaleRgb(mixRgb(base, seam, worn * 0.53), 0.6 + 0.7 * fleck + 0.23 * worn);
        },
        14,
        1,
        {
          // Narrow the scales along the margins. Offset their rows towards
          // the tip to follow the blade's taper instead of a straight grid.
          kind: PAINTED.SCALES,
          frame: ([x, y, z]) => [
            x * (1.06 + 0.37 * ease(0.04, 0.125, Math.abs(x))) + 0.003 * Math.sin(41 * z),
            1.11 * z + x * x * 0.54 + 0.005 * Math.sin(68 * x + 25 * z) + 0.26 * y,
          ],
        },
      );
    });
  });
  part('head', 'body', [0, 0.079, 0.235], (b) => {
    face(b, [0, 0.113, 0.28], body);
    // Preserve the ink values of eyes and whisker pads in the night wash.
    for (let j = 2; j < b.i.length; j += 4) {
      if (b.i[j] === K.PLAIN) b.t[j] = 0;
      b.i[j] = PAINTED.BEAVER_FACE;
    }
  });
  // The jaw belongs to the skull. It swings down by one stem thickness
  // when carrying the switch, independent of the branch's yaw on the water.
  part('jaw', 'head', [0, 0.068, 0.384], (b) => {
    const lip = rgb('#462521'), chin = rgb('#dba66a');
    pelt(b, body, [
      [0.375, 0.042, 0.025, 0.058],
      [0.417, 0.063, 0.027, 0.049],
      [0.443, 0.064, 0.023, 0.044],
      [0.468, 0.05, 0.019, 0.043],
      [0.481, 0.036, 0.014, 0.045],
      [0.484, 0.012, 0.008, 0.046],
    ], ({ around, along }) => mixRgb(chin, lip, ease(0.02, 0.84, Math.sin(6.283 * around)) * ease(0.15, 0.76, along)),
      12, 1, { kind: PAINTED.BEAVER_FACE, frame: coatFrame(), hairs: 0.48 });
  });
  part('branch', 'head', [0, 0.047, 0.475], (b) => {
    moved(b, [0, 0, -0.036], [0, 0, 0], () => poplar(b));
  });
  for (const s of sides) {
    part('fore' + s, 'body', [s * 0.124, 0.012, 0.127], (b) => {
      leg(b, body, s, false, [
        [0.092, 0.082, 0.148, 0.045, 0.046],
        [0.091, 0.014, 0.137, 0.051, 0.068],
        [0.088, -0.026, 0.119, 0.049, 0.057],
        [0.094, -0.062, 0.114, 0.042, 0.046],
        [0.103, -0.09, 0.118, 0.042, 0.039],
        [0.112, -0.117, 0.13, 0.034, 0.03],
        [0.12, -0.143, 0.15, 0.02, 0.017],
      ]);
    });
    part('hind' + s, 'body', [s * 0.12, 0.019, -0.188], (b) => {
      leg(b, body, s, true, [
        [0.134, 0.123, -0.2, 0.046, 0.061],
        [0.146, 0.056, -0.186, 0.067, 0.086],
        [0.151, -0.005, -0.183, 0.073, 0.095],
        [0.151, -0.058, -0.19, 0.063, 0.074],
        [0.157, -0.084, -0.208, 0.048, 0.045],
        [0.162, -0.109, -0.229, 0.034, 0.029],
        [0.166, -0.138, -0.246, 0.022, 0.017],
      ]);
    });
    part('pawfore' + s, 'fore' + s, [s * 0.12, -0.143, 0.15], () => {});
    part('pawhind' + s, 'hind' + s, [s * 0.166, -0.138, -0.246], () => {});
  }
}
export { otter } from './otter.js';
