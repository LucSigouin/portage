import { K, metal, nextId, sides, half, moved, tau, twig, disc, ring, plain } from '../drawing.js';
import { pitch, rust, iron, zinc, heart, wood, cedar } from './woodland.js';

// Plate gear on the outboard end of a cable drum. Shaft runs along X.
export function winch(b, p, turn) {
  moved(b, p, [0, turn, 0], () => {
    const id = nextId();
    b.box(2.346, 0.265, 1.531, cedar, { id, pos: [0, 0.103, 0], ...wood });
    for (const s of sides) {
      const x = s * 0.822;
      for (const t of sides) b.plank([x, 0.225, t * 0.526], [x, 0.987, t * 0.12], 0.163, 0.202, pitch, { id, ...wood });
      b.box(0.204, 0.266, 0.562, iron, { id, pos: [x, 1, 0], ...metal });
      disc(b, [s * 0.643, 0.992, 0], 0.544, 0.098, rust, id, [0, 0, half], K.METAL);
    }
    disc(b, [0, 0.992, 0], 0.39, 1.38, '#783b2b', id, [0, 0, half], K.METAL);
    for (let j = -5; j < 6; j++)
      ring(b, [j * 0.108, 0.992, 0], 0.401, 0.059, j % 2 ? iron : '#535554', id, [0, half, 0], undefined, K.METAL, 14);
    disc(b, [0, 0.992, 0], 0.111, 2.69, zinc, id, [0, 0, half], K.METAL);
    const wheel = nextId();
    moved(b, [1.092, 0.992, 0], [0, half, 0], () => {
      disc(b, [0, 0, 0], 0.544, 0.12, rust, wheel, undefined, K.METAL, 20);
      disc(b, [0, 0, 0.072], 0.396, 0.033, pitch, wheel);
      disc(b, [0, 0, 0.104], 0.179, 0.103, rust, wheel);
      for (let j = 0; j < 16; j++) {
        const t = (tau * j) / 16,
          c = Math.cos(t),
          s = Math.sin(t);
        b.box(0.119, 0.128, 0.147, rust, { id: wheel, pos: [0.555 * c, 0.555 * s, 0], rot: [0, 0, t], ...metal });
        if (j % 2) twig(b, [0.124 * c, 0.124 * s, 0.091], [0.456 * c, 0.456 * s, 0.091], 0.052, 0.046, rust, { id: wheel }, 5);
      }
    });
    twig(b, [1.331, 0.992, 0], [1.353, 1.669, -0.31], 0.063, 0.058, iron, { id });
    twig(b, [1.298, 1.669, -0.31], [1.683, 1.669, -0.31], 0.071, 0.081, heart, { id });
  });
}
// Spoked iron wheel in the plane of the cable. Local axle points out.
export function sheave(b, p, r) {
  moved(b, p, [0, 0, 0], () => {
    const id = nextId();
    ring(b, [0, 0, 0], r, r * 0.144, iron, id, undefined, undefined, K.METAL);
    for (const s of sides) ring(b, [0, 0, s * 0.119], r, r * 0.116, rust, id, undefined, undefined, K.METAL);
    for (let j = 0; j < 8; j++) {
      const a = (tau * j) / 8;
      twig(b, [0, 0, 0], [r * Math.cos(a), r * Math.sin(a), 0], r * 0.087, r * 0.069, rust, { id, ...metal });
    }
    disc(b, [0, 0, 0], 0.196, 0.497, iron, id);
    disc(b, [0, 0, 0.271], 0.09, 0.078, heart, id, undefined, K.PLAIN, 6);
    b.box(0.149, 0.117, 0.034, pitch, { id, pos: [0, 0, 0.318], ...plain });
  });
}
