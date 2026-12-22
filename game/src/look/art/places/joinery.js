import { K, nextId, moved, sides, twig, disc, metal, oval } from '../drawing.js';
import { pine, iron, cedar, wood, paint, fir, pitch, cream, pick } from './woodland.js';

// Gable on the short (+Z) end. The pitch is set at the wall plate, so
// a deep overhang can run past the boards without exposing the attic.
export function roof(b, w, d, eave, rise, wall, tints, trim, over = 0.34) {
  const frame = nextId(),
    pitchAngle = Math.atan2(rise, w / 2);
  const run = (w / 2 + over) / Math.cos(pitchAngle),
    span = d + over * 2,
    n = Math.ceil(span / 0.545);
  for (const s of sides) {
    const id = nextId(),
      steps = Math.ceil(rise / 0.197);
    for (let j = 0; j < steps; j++) {
      b.box(w * (1 - (j + 0.75) / steps), rise / steps + 0.002, 0.15, wall, {
        id,
        pos: [0, eave + ((j + 0.5) * rise) / steps, (s * d) / 2],
        ...wood,
      });
    }
    moved(b, [0, eave + rise, 0], [0, 0, -s * pitchAngle], () => {
      const tin = nextId();
      for (let j = 0; j < n; j++) {
        const z = span * ((j + 0.5) / n - 0.5);
        b.box(run, 0.104, span / n + 0.002, pick(b, tints.slice(0, 3)), { id: tin, pos: [(s * run) / 2, 0.077, z], kind: K.METAL });
        b.box(run + 0.031, 0.075, 0.044, tints[3], { id: tin, pos: [(s * run) / 2, 0.148, z - (span / n) * 0.5], kind: K.METAL });
        b.box(0.743, 0.143, 0.087, cedar, { id: frame, pos: [s * (run / 2 + run * 0.338), -0.067, z], ...wood });
        if (b.rand() < 0.34) {
          b.box(0.33, 0.012, 0.055, '#9e5636', { id: tin, pos: [s * (run - 0.244), 0.132, z - 0.19], ...paint });
        }
      }
      for (const k of sides) b.box(run + 0.155, 0.218, 0.127, trim, { id: frame, pos: [(s * run) / 2, 0.025, (k * span) / 2], ...paint });
      b.box(0.097, 0.218, span + 0.144, trim, { id: frame, pos: [s * run, 0.018, 0], ...paint });
      b.box(0.105, 0.042, span + 0.146, tints[3], { id: frame, pos: [s * run, 0.119, 0], ...paint });
    });
  }
  twig(
    b,
    [0, eave + rise + 0.137, -span / 2 - 0.1],
    [0, eave + rise + 0.137, span / 2 + 0.1],
    0.126,
    0.126,
    trim,
    { id: frame, ...metal },
    8,
  );
}

export function planks(b, w, h, p, turn, colors, batten = false) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId(),
      n = Math.round(w / 0.282);
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * w;
      b.box(w / n - 0.003, h, 0.142, pick(b, colors), { id, pos: [x, h / 2, 0], ...wood, axis: 1 });
      if (batten && j) b.box(0.052, h, 0.055, colors[0], { id, pos: [x - (w / n) * 0.5, h / 2, 0.085], ...wood, axis: 1 });
    }
    for (const y of [0.159, h - 0.096]) b.box(w + 0.061, 0.168, 0.091, colors[0], { id, pos: [0, y, 0.082], ...wood });
  });
}
export function door(b, p, w, h, col, s = 1) {
  moved(b, p, [0, 0, 0], () => {
    const id = nextId();
    b.box(w, h, 0.098, pitch, { id, pos: [0, h / 2, 0], ...wood });
    for (let j = 0; j < 6; j++) {
      const x = w * ((j + 0.5) / 6 - 0.5);
      b.box(w / 6 - 0.009, h - 0.014, 0.124, col, { id, pos: [x, h / 2, 0], ...paint, axis: 1 });
    }
    for (const k of sides) {
      for (const y of [0.27, h - 0.27]) {
        b.box(w - 0.025, 0.13, 0.05, k === 1 ? col : cedar, { id, pos: [0, y, k * 0.082], ...wood });
        b.box(w * 0.388, 0.077, 0.034, iron, { id, pos: [s * w * 0.321, y, k * 0.12], ...metal });
        for (const t of [0.19, 0.407]) disc(b, [s * w * t, y, k * 0.141], 0.023, 0.019, cream, id);
      }
      b.plank([s * (w / 2 - 0.05), 0.32, k * 0.077], [-s * (w / 2 - 0.05), h - 0.32, k * 0.077], 0.114, 0.051, k > 0 ? col : fir, {
        id,
        ...wood,
      });
      oval(b, '#e6a636', [-s * (w / 2 - 0.127), 0.991, k * 0.115], [0.061, 0.058, 0.068], id);
    }
  });
}
export function bench(b, p, w) {
  moved(b, p, [0, 0, 0], () => {
    const id = nextId();
    for (const s of sides) {
      const x = s * (w / 2 - 0.163);
      for (const t of sides) b.plank([x, 0, t * 0.182], [x, 0.452, t * 0.105], 0.111, 0.092, pine, { id, ...paint });
      b.box(0.109, 0.116, 0.446, pitch, { id, pos: [x, 0.368, 0], ...wood });
      b.box(w, 0.083, 0.221, s > 0 ? fir : '#c0894d', { id, pos: [0, 0.46, s * 0.115], ...wood });
    }
    b.box(w - 0.26, 0.089, 0.085, cedar, { id, pos: [0, 0.296, 0], ...wood });
  });
}
