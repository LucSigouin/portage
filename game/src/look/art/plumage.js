// The field guide plates use millimetres. Profiles run tail to nose in Z,
// or from breast to crown in Y. A station is [along, centre, half width,
// half height, lateral offset]. Keep a surface sampler so checks, streaks
// and feather edges follow the same camber as the skin while posing.
import { T, K, nextId, sides } from './drawing.js';
import { PAINTED, easeRings, mixRgb, rgb } from '../animals/sculpt.ts';

const tau = Math.PI * 2;
const mm = (point) => point.map((v) => v / 1000);

export function plumage(b, rows, wash, { vertical = false, id = nextId(), sides = 16, steps = 2, soft = true, contour = false, down = false, slates = null, long = false } = {}) {
  // A turning profile follows two independent pencil lines, from the
  // tail along the back and crown, and from the belly along the throat.
  // A station is [distance, half width, back Z, back Y, front Z, front Y].
  // `slates` is how plainly the small body feathers show at a point, 0 to 1. `long`: the long soft ones of a big bird lie over them.
  const rings = easeRings(rows.map(([u, v, rx, ry, x = 0, y = 0]) => contour
    ? { at: [(rx + x) / 2, (ry + y) / 2, u], rx: v, ry: Math.hypot(rx - x, ry - y) / 2 }
    : { at: [x, v, u], rx, ry }), steps);
  const turn = contour && easeRings(rows.map(([, , bz, by, fz, fy]) =>
    ({ at: [(bz - fz) / 2, (by - fy) / 2, 0], rx: 1, ry: 1 })), steps);
  function at(i, angle, relief = 0) {
    const { at: [x, v, u], rx, ry } = rings[i];
    if (turn) {
      const [dz, dy] = turn[i].at;
      const h = Math.sin(angle) * (1 + relief / Math.max(ry, 1));
      return [Math.cos(angle) * (rx + relief), v + h * dy, x + h * dz];
    }
    const a = x + Math.cos(angle) * (rx + relief), c = v + Math.sin(angle) * (ry + relief);
    return vertical ? [a, u, c] : [a, c, u];
  }
  const p = [], indices = [], colour = [], tex = [];
  const n = rings.length - 1;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j < sides; j++) {
      const angle = tau * j / sides;
      const point = at(i, angle);
      p.push(...mm(point));
      const pigment = typeof wash === 'string' ? wash : wash(Math.sin(angle), point, i / n);
      colour.push(typeof pigment === 'string' ? rgb(pigment) : pigment);
      // Fine down needs a shorter brush than large mammals. The frame
      // follows the crown and lies towards the tail along the flanks.
      const across = contour ? Math.asin(Math.sin(angle + .34)) * 84
        : vertical ? Math.cos(angle) * rings[i].rx : Math.asin(Math.sin(angle)) * rings[i].ry;
      // The chick's down has much shorter strokes. Put the two
      // reversals of the brush on actual vertices. A fold in the
      // middle of a triangle stretches one stroke over its full width.
      if (down) {
        const seam = Math.PI / 2 - Math.round(sides / 4) * tau / sides;
        const arc = Math.asin(Math.sin(angle + seam));
        tex.push(rings[i].at[2] * .0072, arc * .55, point[0] * .004);
      } else tex.push(rings[i].at[2] * .003, across * .0035, slates ? slates(point) : point[0] * .003);
      if (i === n) continue;
      const a = i * sides + j, c = i * sides + (j + 1) % sides;
      if (rings[i].rx) indices.push(a, c, a + sides);
      if (rings[i + 1].rx) indices.push(c, c + sides, a + sides);
    }
  }
  if (vertical) indices.reverse();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('tex', new T.Float32BufferAttribute(tex, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const offset = b.c.length;
  b.add(g, '#ffffff', { id, kind: down ? PAINTED.DOWN : long ? PAINTED.PLUMES : slates ? PAINTED.PLUMAGE : soft ? PAINTED.FUR : K.PLAIN, flat: true });
  for (let j = 0; j < indices.length; j++) {
    const c = colour[indices[j]];
    for (let k = 0; k < 3; k++) b.c[offset + 3 * j + k] = c[k];
  }
  // Interpolate along the actual triangles rather than letting the painted
  // pattern lift off a faceted surface. Angles mirror from the right flank.
  return (side, u, angle, relief = 1) => {
    let i = 0;
    while (i < n - 1 && u > rings[i + 1].at[2]) i++;
    const t = T.MathUtils.clamp((u - rings[i].at[2]) / (rings[i + 1].at[2] - rings[i].at[2]), 0, 1);
    const f = (side > 0 ? angle : Math.PI - angle) * sides / tau;
    const j = Math.floor(f), r = f - j;
    const p = (i, j) => at(i, tau * j / sides, relief);
    const a = p(i, j + 1), c = p(i + 1, j), d = t + r < 1 ? p(i, j) : p(i + 1, j + 1);
    return t + r < 1
      ? d.map((v, k) => v * (1 - t - r) + a[k] * r + c[k] * t)
      : d.map((v, k) => v * (t + r - 1) + a[k] * (1 - t) + c[k] * (1 - r));
  };
}

export function tint(a, c) {
  const lo = rgb(a), hi = rgb(c);
  return (t) => mixRgb(lo, hi, t);
}

// A tapered stroke on the surface. Each point is [station, angle,
// half-angle of the vane]. Angle zero looks straight out to the side.
export function vane(b, skin, side, rows, colour, id, relief = 1) {
  const columns = rows.some(([, , w]) => w > .08) ? [-1, 0, 1] : sides;
  const strip = rows.map(([u, a, w]) => columns.map((d) => new T.Vector3(...mm(skin(side, u, a + d * w, relief)))));
  b.grid(strip, () => colour, () => id, { kind: K.PLAIN });
}

// Concentric low domes. A warm lower iris, upper lid, a pinpoint
// of reflected sky. Tilt the whole stack into the forward cheek.
export function birdEye(b, [x, y, z], side, r, id, iris, turn = .28, around = 18) {
  const rim = tint(iris, '#241a26');
  function point(a, h, d) {
    return new T.Vector3(...mm([side * (x + r * (d * .65 - a * turn)), y + r * h, z + r * (a + d * .65 * turn)]));
  }
  const band = (rings, tone, dx = 0, dy = 0) => {
    const rows = rings.map(([w, h, depth]) => Array.from({ length: around + 1 }, (_, i) => {
      const theta = tau * i / around;
      return point(dx + w * Math.cos(theta), dy + h * Math.sin(theta), depth);
    }));
    b.grid(rows, (i, j) => typeof tone === 'function' ? tone(i, j) : tone, () => id, { kind: K.PLAIN });
  };
  band([[1.31, 1.29, -.86], [1.12, 1.06, .06], [.99, .98, .22], [.7, .7, .35], [.001, .001, .39]], (i, j) =>
    i === 2 ? new T.Color(...rim(Math.max(0, Math.sin((j + .5) * tau / around)) * .46)) : i === 3 ? '#101923' : '#29202a');
  band([[.167, .167, .398], [.001, .001, .404]], '#fffcdb', .23, .34);
}

// Split upper and lower mandibles around a dark, continuous gape. The
// culmen and cutting edges follow separate profiles even at the tip.
export function bill(b, rows, upper, lower, gape, id = nextId()) {
  const shape = (s, factor) => rows.map(([z, y, rx, top, bottom]) => {
    const h = (s > 0 ? top : bottom) * factor;
    return [z, y + s * h * .42, rx * factor, h * .58];
  });
  const opt = { id, sides: 10, steps: 1, soft: false };
  plumage(b, shape(1, 1), upper, opt);
  plumage(b, shape(-1, .96), lower, opt);
  plumage(b, rows.map(([z, y, rx]) => [z, y, rx * .97, rx * .066]), gape, { ...opt, sides: 6 });
}
