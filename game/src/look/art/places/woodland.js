// Wood, hardware and shore plants used across the nine landmarks.
import { K, nextId, tau, half, sides, ring, disc, moved, twig, shift, pointBetween, metal, plain, sheet } from '../drawing.js';
import { blade } from '../plants.js';

// Seen from overhead. The ranger has traced the stencil from the case.
export function floatplaneStamp(b, pos, yaw, size, colour, trim) {
  const id = nextId();
  moved(b, pos, [0, yaw, 0], () => {
    const wash = (y, tone, points) =>
      sheet(
        b,
        points.map(([x, span]) => [
          [x * size, y, span * size],
          [x * size, y, -span * size],
        ]),
        tone,
        id,
        K.PAINT,
      );
    wash(0, colour, [
      [-0.47, 0.036],
      [-0.414, 0.084],
      [-0.248, 0.104],
      [-0.202, 0.501],
      [-0.158, 0.553],
      [-0.042, 0.539],
      [-0.007, 0.095],
      [0.325, 0.041],
      [0.39, 0.195],
      [0.461, 0.201],
      [0.464, 0.031],
      [0.497, 0.014],
    ]);
    wash(0.003, trim, [
      [-0.339, 0.055],
      [-0.276, 0.082],
      [-0.232, 0.07],
    ]);
    wash(0.003, trim, [
      [-0.52, 0.165],
      [-0.483, 0.165],
    ]);
  });
}

export const pitch = '#563930',
  cedar = '#894e30',
  fir = '#b27743',
  heart = '#e6b260',
  rust = '#a54327',
  cream = '#f3deb1',
  iron = '#354549',
  zinc = '#749193',
  pine = '#234e43';
export const wood = { kind: K.WOOD },
  paint = { kind: K.PAINT };
export const pick = (b, choices) => choices[Math.floor(b.rand() * choices.length)];

/** @param {import('../../b2/detail.js').MaterialKind} [kind] */
export function timber(b, a, c, r, col, ends = 2, kind = K.BARK) {
  const id = twig(b, a, c, r, r * 0.96, col, { kind }, 9);
  if (!ends) return id;
  const length = Math.hypot(...a.map((v, i) => v - c[i]));
  for (const s of sides) {
    if (ends === 1 && s === -1) continue;
    const from = s === 1 ? a : c,
      to = s === 1 ? c : a;
    const at = (d) => pointBetween(from, to, 1 + d / length);
    twig(b, at(-0.005), at(0.009), r * 0.84, r * 0.84, heart, { id, ...wood }, 9);
    twig(b, at(0.008), at(0.012), r * 0.52, r * 0.52, '#ba7640', { id }, 8);
    twig(b, at(0.011), at(0.014), r * 0.36, r * 0.36, '#efc373', { id }, 8);
  }
  return id;
}
// Grass baked into landmark footprints must keep the surveyed blade
// positions. Shade the two sides independently without changing their reach.
export function clump(b, p, h, marsh = false) {
  const id = nextId();
  for (let j = 0; j < 10; j++) {
    const a = (tau * j) / 10,
      reach = h * (0.24 + b.rand() * 0.54),
      y = h * (0.46 + b.rand() * 0.58);
    const tip = shift(p, reach * Math.sin(a), y, reach * Math.cos(a));
    const tone = pick(b, ['#486032', '#6f813a', '#8c913b', '#4d683a', '#899542']);
    blade(
      b,
      id,
      shift(p, 0.13 * h * Math.sin(a), -0.022, 0.13 * h * Math.cos(a)),
      tip,
      h * (marsh ? 0.06 : 0.12),
      (i, k) => (i === 0 ? '#41502f' : k ? tone : j % 3 === 1 ? '#9fa34a' : '#76883c'),
      h * 0.15,
    );
  }
  if (marsh) cattails(b, id, p, h);
}
export function wildClump(b, p, h, marsh = false) {
  const id = nextId();
  // A loose fan of bent blades. Keep the same six quads and
  // seeded draws per blade so a plant never moves a landmark.
  const spin = p[0] * 7.21 + p[2] * 4.83;
  const width = h * (marsh ? 0.038 : 0.055);
  for (let j = 0; j < 10; j++) {
    const angle = spin + j * 2.399;
    const reach = h * (0.235 + b.rand() * 0.572);
    const height = h * (0.452 + b.rand() * 0.556);
    const tone = pick(b, ['#486032', '#6f813a', '#8c913b', '#4d683a', '#899542']);
    const dx = Math.sin(angle),
      dz = Math.cos(angle);
    const bend = 0.16 * Math.sin(j * 4.1 + spin);
    const rows = [0, 0.31, 0.68, 1].map((t, i) => {
      const r = reach * (0.112 + 0.917 * t * t);
      const lift = height * (1.48 * t - 0.571 * t * t) - 0.023;
      return [-1, 0, 1].map((side) => {
        const w = [0.19, 1, 0.78, 0.016][i] * width;
        const k = side * w + t * t * h * bend;
        return shift(p, dx * r + dz * k, lift + Math.abs(side) * w * 0.34, dz * r - dx * k);
      });
    });
    sheet(b, rows, (i, k) => (i === 0 ? '#41502f' : k ? tone : j % 3 === 1 ? '#9fa34a' : '#76883c'), id, K.LEAF);
  }
  if (marsh) cattails(b, id, p, h);
}
function cattails(b, id, p, h) {
  for (const s of sides) {
    const tip = shift(p, s * h * 0.26, h * (s > 0 ? 1.42 : 1.15), s * h * 0.1);
    twig(b, p, tip, 0.019, 0.013, '#80802f', { id }, 5);
    twig(b, pointBetween(p, tip, 0.76), pointBetween(p, tip, 0.96), h * 0.047, h * 0.044, '#904827', { id: nextId() }, 7);
  }
}
export function firewood(b, pos, turn, n, rows) {
  moved(b, pos, [0, turn, 0], () => {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n - j; i++) {
        const x = (i - (n - j - 1) / 2) * 0.296,
          y = 0.132 + j * 0.232;
        timber(b, [x, y, -0.23], [x, y, 0.32 + b.rand() * 0.14], 0.155, pick(b, [cedar, pitch, '#6d4728']), 1);
      }
    for (const s of sides) twig(b, [s * n * 0.15, 0, 0], [s * (n * 0.15 + 0.045), 0.21 * rows, 0], 0.06, 0.054, cedar, wood);
  });
}
export function stovePipe(b, x, z, base, top, lean = 0) {
  moved(b, [x, base, z], [0, 0, lean], () => {
    const h = top - base,
      id = nextId();
    twig(b, [0, 0, 0], [0, h, 0], 0.142, 0.131, iron, { id, ...metal }, 10);
    for (const y of [h - 0.83, h - 0.4, h - 0.082])
      disc(b, [0, y, 0], 0.158, 0.073, y < h - 0.5 ? '#8b4633' : zinc, id, [0, 0, 0], K.METAL);
    for (const s of sides) twig(b, [s * 0.082, h - 0.05, 0], [s * 0.141, h + 0.13, 0], 0.025, 0.018, iron, { id }, 5);
    b.cone(0.295, 0.205, iron, { id, pos: [0, h + 0.19, 0], ...metal }, 10);
    ring(b, [0, h + 0.094, 0], 0.279, 0.019, '#835039', id, [half, 0, 0]);
  });
}
export function plaque(b, text, pos, w, h, bg = cream, ink = pine) {
  moved(b, pos, [0, 0, 0], () => {
    const id = nextId();
    b.box(w, h, 0.122, pitch, { id, pos: [0, 0, 0], ...wood });
    b.box(w - 0.068, h - 0.06, 0.04, bg, { id, pos: [0, 0, 0.078], ...paint });
    const columns = text.replaceAll(' ', '').length * 2 + text.length * 2 - 1;
    const size = Math.min(((w - 0.39) * 5) / columns, h - 0.168);
    b.stencil(text, [-columns * size * 0.1, -size / 2, 0.127], [1, 0, 0], [0, 1, 0], size, ink);
    for (const s of sides) disc(b, [s * (w / 2 - 0.115), 0, 0.1], 0.034, 0.02, rust, id);
  });
}
export function sash(b, p, turn, w, h, col = cream, lit = false) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId();
    b.box(w + 0.19, h + 0.2, 0.105, pitch, { pos: [0, 0, 0.034], id, ...wood });
    b.box(w, h, 0.09, lit ? '#ca772e' : '#284446', { id, pos: [0, 0, 0.079], ...plain });
    for (const s of sides) {
      b.box(w * 0.456, h * 0.425, 0.035, lit ? '#f1ae43' : '#528085', { id, pos: [s * 0.249 * w, 0.242 * h, 0.121], ...plain });
      b.box(w * 0.454, h * 0.406, 0.032, lit ? '#ffce67' : '#355766', { id, pos: [s * 0.249 * w, -0.24 * h, 0.121], ...plain });
      b.box(0.058, h * 0.35, 0.014, lit ? '#ffdc78' : '#93b2a6', {
        id,
        pos: [s * 0.25 * w - 0.07, 0.23 * h, 0.142],
        rot: [0, 0, -0.51],
        ...plain,
      });
      b.box(w + 0.196, 0.085, s > 0 ? 0.17 : 0.261, col, { id, pos: [0, s * (h / 2 + 0.039), 0.132], ...paint });
      b.box(0.076, h, 0.131, col, { id, pos: [s * (w / 2 + 0.04), 0, 0.116], ...paint });
    }
    b.box(0.044, h, 0.041, col, { id, pos: [0, 0, 0.161], ...paint });
    b.box(w, 0.047, 0.045, col, { id, pos: [0, 0, 0.164], ...paint });
  });
}
