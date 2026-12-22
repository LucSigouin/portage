import { T, half, model, K, nextId, sides, rod, ring, shift, moved, twig, gold, straw, red, disc, plain } from './drawing.js';
import { wood, cedar, tea, cream, iron } from './kit.js';
import { satchelShell } from './equipment.js';

function lashings(b) {
  for (const s of sides) {
    const z = 0.421 + s * 0.213;
    const pts = [
      [-0.429, 0.277, z],
      [-0.327, 0.473, z + 0.014 * s],
      [-0.234, 0.729, z + 0.043 * s],
      [-0.191, 0.881, z - 0.028 * s],
      [-0.112, 0.946, z - 0.056 * s],
      [-0.014, 0.903, z - 0.065 * s],
      [0.123, 0.712, z - 0.021 * s],
      [0.405, 0.283, z],
    ];
    const id = nextId();
    for (const d of [-0.009, 0.009]) {
      rod(
        b,
        pts.map((p) => shift(p, 0, 0, d)),
        0.014,
        d < 0 ? '#813923' : '#af5630',
        id,
        K.CLOTH,
        28,
        6,
      );
    }
    moved(b, [-0.324, 0.516, z + s * 0.028], [0, 0, -0.379], () => {
      b.box(0.024, 0.085, 0.067, gold, { id, ...plain });
      b.box(0.028, 0.046, 0.049, iron, { id, ...plain });
      b.box(0.031, 0.012, 0.062, gold, { id, ...plain });
    });
  }
  // The loose ends cross against the back panel and cinch to the other bearer.
  for (const s of sides)
    rod(
      b,
      [
        [0.415, 0.294, 0.421 + 0.213 * s],
        [0.329, 0.503, 0.421 + s * 0.018],
        [0.198, 0.688, 0.421 - 0.183 * s],
        [0.088, 0.747, 0.421 - 0.197 * s],
      ],
      0.012,
      cream,
      nextId(),
      K.ROPE,
    );
  rod(
    b,
    [
      [0.326, 0.496, 0.421],
      [0.367, 0.341, 0.468],
      [0.259, 0.329, 0.559],
    ],
    0.014,
    red,
    nextId(),
    K.ROPE,
  );
  twig(b, [0.317, 0.488, 0.397], [0.328, 0.506, 0.449], 0.024, 0.024, red);
}

// The straps are rolled away on board. A passenger and every piece of
// their packed camp account for exactly one satchel, however many stations.
function bag(b, x, y, z, turn, size) {
  const frame = b.root;
  b.root = new T.Matrix4()
    .makeRotationY(turn)
    .scale(new T.Vector3(size, size, size))
    .setPosition(x, y, z);
  satchelShell(b, true);
  b.root = frame;
}

// Normally the shelf straddles the bailing tin behind the thwart. A crew
// occupying the centre needs that floor for their knees. Lash the bundles
// across the thwart itself, or on the lid of the sea chest fitted there.
export function stowedCamp(shape, count, { crowded, seaChest, table, fishing }) {
  return model(538, (b) => {
    const rail = (z) => shape.sheerAt(-z) - shape.HULL.draft;
    const short = shape.HL < 3;
    const close = short && (table || fishing);
    const centre = crowded ? (seaChest ? 0.012 : short ? -0.091 : -0.052) : seaChest || (!short && fishing) ? 0.573 : close ? 0.298 : 0.421;
    const y = rail(centre) + (crowded ? (seaChest ? 0.354 : 0.123) : 0.077);
    const length = crowded ? (short ? 0.212 : 0.266) : close ? 0.476 : 0.569;
    const width = crowded ? 0.719 : 0.793;
    if (crowded && !seaChest) {
      for (const x of [-0.25, 0.25]) b.box(0.048, 0.095, 0.072, tea, { pos: [x, y - 0.102, centre + 0.01], ...wood });
    }
    // Two bearers, secured to the rails, or a non-slip mat on the lid.
    if (crowded && seaChest) {
      // Two low cedar feet bridge the raised coil and straps. Their soles
      // rest on the flat panels of the lid, either side of the lettering.
      for (const sign of sides) b.box(0.05, 0.036, 0.192, tea, { pos: [sign * 0.18, y - 0.0784, centre], ...wood });
      b.box(0.624, 0.045, 0.238, '#87643f', { pos: [0, y - 0.038, centre], kind: K.CLOTH });
    } else {
      for (const sign of sides) {
        const z = centre + sign * length * (crowded ? 0.16 : 0.374);
        const span = crowded ? 0.315 : close ? 0.375 : shape.halfBeamAt(-z);
        b.box(span * 2 + 0.034, 0.047, 0.083, cedar, { pos: [0, y - 0.049, z], ...wood });
        for (const s of sides) {
          const x = s * span;
          for (const dz of crowded ? [-0.009, 0.009] : [-0.021, 0, 0.021])
            ring(b, [x, y - 0.071, z + dz], 0.049, 0.008, straw, nextId(), [0, 0, 0], [0.853, 1, 1], K.ROPE, 12);
          disc(b, [s * (span - 0.037), y - 0.014, z], 0.024, 0.021, gold, nextId(), [0, 0, 0]);
        }
      }
    }
    for (let i = 0; i < 5; i++)
      b.box(width / 5 - 0.008, 0.028, length, '#c48a47', { pos: [((i - 2) * width) / 5, y - 0.013, centre], ...wood });
    if (!crowded && count === 1) {
      const size = close ? 0.818 : 1;
      bag(b, 0.194 * size, y - 0.012 * size, centre, -half, size);
      b.root = new T.Matrix4().makeScale(close ? 0.91 : 1, size, size).setPosition(0, y - 0.318 * size, centre - 0.421 * size);
      lashings(b);
      b.root = null;
      return;
    }
    // On the shorter rack the rolls lie across the boat. Two columns
    // keep a crew of four inside the rails without crossing a seat.
    const columns = Math.min(count, 2);
    const size = crowded ? (columns === 1 ? (short ? 0.534 : 0.656) : 0.48) : 0.789;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / columns);
      const sign = i % 2 === 0 ? -1 : 1;
      const x = columns === 1 ? 0 : sign * width * 0.25;
      const rise = y + row * size * 0.62;
      if (crowded) {
        bag(b, x - 0.035 * size, rise - 0.01 * size, centre - 0.31 * size, 0, size);
      } else {
        bag(b, x - sign * 0.3 * size, rise - 0.01 * size, centre + 0.04 * sign, sign * half, size);
      }
      const h = rise + size * 0.616;
      for (const offset of [-0.124, 0.124]) {
        const x0 = x + offset * size;
        const end = length * 0.526;
        rod(
          b,
          [
            [x0, y - 0.016, centre - end],
            [x0, rise + 0.35 * size, centre - end * 0.81],
            [x0, h, centre - 0.042],
            [x0, h, centre + 0.044],
            [x0, rise + 0.35 * size, centre + end * 0.84],
            [x0, y - 0.016, centre + end],
          ],
          0.011,
          cream,
          nextId(),
          K.ROPE,
          16,
        );
      }
    }
  });
}
