// Common construction details, kept in metres so these can sit in the world.
import { K, nextId, shift, twig, disc, ring, oval, sheet, half, straw, rod } from './drawing.js';
import { blade } from './plants.js';

export const wood = { kind: K.WOOD },
  paint = { kind: K.PAINT },
  tin = { kind: K.METAL };
export const cedar = '#a06239',
  tea = '#68412d',
  honey = '#d79b55',
  iron = '#354047',
  cream = '#f8e4b5';
export const flat = [0, 0, 0],
  up = [half, 0, 0];

export function coil(b, x, y, z, r, turns = 4, w = 0.021) {
  const id = nextId();
  for (let i = 0; i < turns; i++) {
    ring(
      b,
      [x, y + w * (2 * i + 1), z],
      r * (1 - 0.03 * (i % 3)),
      w * 1.08,
      i % 2 ? straw : '#d99a4f',
      id,
      [half, 0.024 * i, 0.02 * i],
      [1, 0.906, 1],
      K.ROPE,
    );
  }
  return id;
}

export function grass(b, base, size, seed = 0) {
  const id = nextId();
  for (let j = 0; j < 7; j++) {
    const a = j * 2.39 + seed,
      v = (0.41 + 0.28 * Math.sin(7 * j + seed)) * size;
    blade(
      b,
      id,
      base,
      shift(base, Math.cos(a) * v, (0.42 + 0.23 * (j % 3)) * size, Math.sin(a) * v),
      size * 0.136,
      ['#596e38', '#8c9937', '#b6ad48', '#697f47'][(j + seed) % 4],
      0.088 * size,
    );
  }
}

// A folded pennant with a narrow binding, two grommets and a pulled thread.
export function flag(b, length, height, tone, trim) {
  const id = nextId();
  const outline = (t) => [
    [0, -height * t, 0],
    [0.19 * length, height * (0.13 - t * 0.93), 0.12 * length],
    [0.53 * length, -height * (0.13 + t * 0.67), 0.04 * length],
    [0.82 * length, -height * (0.22 + t * 0.38), -0.14 * length],
    [length * (1 - 0.11 * t), -height * (0.04 + t * 0.29), -0.068 * length],
  ];
  const rows = [0, 0.112, 0.18, 0.82, 0.888, 1].map(outline);
  // Geometry follows both edges of the cloth, including the worn fly.
  sheet(b, rows, (i) => (i % 2 ? trim : tone), id);
  for (const t of [0.108, 0.892]) {
    const p = [0, -height * t, 0];
    ring(b, p, 0.037 * length, 0.011 * length, iron, id);
    ring(b, p, 0.043 * length, 0.013 * length, cream, id, up, undefined, K.ROPE);
  }
  rod(b, [...outline(1).slice(3), [length * 1.05, -height * 0.22, -length * 0.04]], 0.005, tone, id);
  return id;
}

export function log(b, p, q, r, tone, cut = honey, id = nextId()) {
  twig(b, p, q, r, r * 0.91, tone, { id, kind: K.BARK }, 8);
  const d = q.map((v, i) => v - p[i]);
  for (const [a, s] of [
    [p, -1],
    [q, 1],
  ]) {
    const end = a.map((v, i) => v + 0.008 * d[i] * s);
    twig(b, a, end, r * 0.809, r * 0.809, cut, { id, kind: K.WOOD }, 8);
    twig(
      b,
      end,
      end.map((v, i) => v + 0.003 * d[i] * s),
      r * 0.41,
      r * 0.41,
      cedar,
      { id },
      6,
    );
  }
}

export function enamel(b, x, y, z, r) {
  const id = nextId();
  b.cyl(r, r * 0.857, r * 1.62, '#ebd9ab', { pos: [x, y + r * 0.81, z], id, ...tin }, 14);
  ring(b, [x, y + r * 1.62, z], r, 0.087 * r, iron, id, up);
  disc(b, [x, y + r * 1.63, z], r * 0.94, 0.009, '#463130', id, flat);
  ring(b, [x + r, y + r * 0.847, z], 0.5 * r, 0.101 * r, iron, id);
  oval(b, '#d0a079', [x - r * 0.44, y + r * 1.68, z], [0.24 * r, 0.018 * r, 0.113 * r], id);
}
