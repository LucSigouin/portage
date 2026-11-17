/**
 * Tom, your brother, on Whistle Rock (LORE.md ending A): a carpenter, thin and cold after four days on a bare rock,
 * sitting on a stone by his red canoe. Drawn in the survivors' storybook proportions (`characters.ts`) at the crew's
 * size, and told apart by silhouette first: the only one sitting, one leg straight out in front.
 *
 * - The left leg is splinted with a paddle shaft, lashed in three turns of cord, a wool sock where the boot was.
 * - The right knee is drawn up, and on it rests his hand radio, its light going orange (jar 26).
 * - A red buffalo-check shirt, a grey wool blanket over the shoulders, a toque, a week of beard,
 *   and a flat carpenter's pencil behind the right ear.
 *
 * Faces -z with the seat stone on the ground at the origin, like every survivor (`buildCharacter`).
 */
import { KIND } from './b2/detail.js';
import type { Builder, Triple } from './b2/geo.js';
import { THIN } from './b2/geo.js';
import { PAL } from './b2/palette.js';

/** His own colours: nobody else on the lakes wears them (`tests/look/characters.test.ts`). */
export const TOM_COLOURS = {
  plaid: '#a33d2c',
  check: '#35292a',
  blanket: '#8e8a7c',
  stripe: '#d9cfae',
  radio: '#33363b',
  radioLight: '#e0873a',
  cord: '#c4b48a',
  toque: '#4f5e4a',
  jeans: '#4b5a72',
  sock: '#d6cdb8',
  beard: '#6b5244',
} as const;

const C = TOM_COLOURS;
const BOOT = '#5a4538';

/** Head, two ink eyes looking down -z, a week of beard round the jaw. Returns the head's ink id. */
function head(b: Builder, y: number, z: number): number {
  const radius = 0.13;
  const id = b.sphere(radius, PAL.skin, { pos: [0, y, z - 0.008], flat: true, kind: KIND.PLAIN }, 12);
  for (const side of [-0.05, 0.05]) b.sphere(0.019, PAL.ink, { pos: [side, y - 0.012, z - radius + 0.007], id, flat: true, kind: KIND.PLAIN }, 6);
  // The beard: a dark jaw under the face, and a shadow on each cheek.
  b.sphere(0.112, C.beard, { pos: [0, y - 0.06, z - 0.03], scale: [1.05, 0.62, 0.95], id, flat: true, kind: KIND.PLAIN }, 10);
  return id;
}

/** Shoulder to elbow to a bare hand. */
function arm(b: Builder, shoulder: Triple, elbow: Triple, hand: Triple, sleeve: number): void {
  b.beam(shoulder, elbow, 0.055, C.plaid, { id: sleeve, flat: true, kind: KIND.CLOTH }, 7);
  b.beam(elbow, hand, 0.048, C.plaid, { id: sleeve, flat: true, kind: KIND.CLOTH }, 7);
  // A dark check at the cuff and the elbow.
  b.sphere(0.052, C.check, { pos: elbow, flat: true, kind: KIND.CLOTH }, 7);
  b.sphere(0.05, PAL.skin, { pos: hand, flat: true, kind: KIND.PLAIN }, 7);
}

export function tom(b: Builder): void {
  // The seat: a low rounded stone off the rock.
  b.sphere(0.3, PAL.granite, { pos: [0, 0.165, 0.12], scale: [1.3, 0.55, 1.1], kind: KIND.STONE }, 10);

  // The right leg (his right is -x): knee drawn up, boot on the rock.
  const rightHip: Triple = [-0.09, 0.36, 0.04];
  const rightKnee: Triple = [-0.14, 0.6, -0.28];
  const rightAnkle: Triple = [-0.15, 0.11, -0.44];
  b.beam(rightHip, rightKnee, 0.075, C.jeans, { r2: 0.066, flat: true, kind: KIND.CLOTH }, 7);
  b.beam(rightKnee, rightAnkle, 0.066, C.jeans, { r2: 0.058, flat: true, kind: KIND.CLOTH }, 7);
  b.box(0.11, 0.1, 0.22, BOOT, { pos: [-0.15, 0.05, -0.5], kind: KIND.PLAIN });
  b.torus(0.055, 0.012, '#3e3330', { pos: [-0.15, 0.13, -0.45], rot: [Math.PI / 2, 0, 0], kind: KIND.PLAIN }, 8);

  // The left leg straight out in front, splinted: thigh, shin, a wool sock.
  const leftHip: Triple = [0.09, 0.36, 0.04];
  const leftKnee: Triple = [0.11, 0.3, -0.38];
  const leftAnkle: Triple = [0.12, 0.13, -0.82];
  b.beam(leftHip, leftKnee, 0.075, C.jeans, { r2: 0.068, flat: true, kind: KIND.CLOTH }, 7);
  const shin = b.beam(leftKnee, leftAnkle, 0.068, C.jeans, { r2: 0.06, flat: true, kind: KIND.CLOTH }, 7);
  // The trouser leg slit to the knee to get the splint on: a paler edge of cloth.
  b.beam([0.07, 0.29, -0.4], [0.075, 0.15, -0.8], 0.012, '#7d8aa0', { id: shin, flat: true, kind: KIND.CLOTH }, 4);
  // The sock, heel down, toes up, a little swollen.
  b.sphere(0.07, C.sock, { pos: [0.12, 0.08, -0.86], scale: [1, 1.15, 1.25], flat: true, kind: KIND.CLOTH }, 8);
  b.sphere(0.055, C.sock, { pos: [0.12, 0.17, -0.9], scale: [1, 1.2, 0.8], flat: true, kind: KIND.CLOTH }, 8);
  // The splint: a length of paddle shaft each side of the shin, lashed in three turns of cord.
  for (const side of [-1, 1]) {
    b.beam([0.12 + side * 0.085, 0.3, -0.34], [0.12 + side * 0.085, 0.12, -0.88], 0.02, PAL.woodLight, { kind: KIND.WOOD }, 6);
  }
  for (const share of [0.22, 0.5, 0.8]) {
    const at: Triple = [leftKnee[0] + (leftAnkle[0] - leftKnee[0]) * share, leftKnee[1] + (leftAnkle[1] - leftKnee[1]) * share, leftKnee[2] + (leftAnkle[2] - leftKnee[2]) * share];
    b.torus(0.1, 0.014, C.cord, { pos: at, rot: [0.37, 0, 0], kind: KIND.ROPE }, 12);
  }
  // The paddle's grip, sawn off the shaft, lies by his foot.
  b.beam([0.38, 0.03, -0.7], [0.55, 0.03, -0.92], 0.02, PAL.woodLight, { kind: KIND.WOOD }, 5);
  b.box(0.14, 0.04, 0.05, PAL.woodLight, { pos: [0.56, 0.035, -0.93], rot: [0, 0.9, 0], kind: KIND.WOOD });

  // The body, sat back a little: the buffalo-check shirt, red with black bands.
  const lean = 0.06;
  const shirt = b.cyl(0.14, 0.17, 0.5, C.plaid, { pos: [0, 0.62, lean], rot: [0.1, 0, 0], flat: true, kind: KIND.CLOTH }, 10);
  b.sphere(0.155, C.plaid, { pos: [0, 0.87, lean + 0.02], scale: [1.32, 0.5, 0.95], id: shirt, flat: true, kind: KIND.CLOTH }, 10);
  for (const y of [0.48, 0.62, 0.76]) b.torus(0.158 - (y - 0.48) * 0.04, 0.016, C.check, { pos: [0, y, lean + (y - 0.62) * 0.1], rot: [Math.PI / 2 + 0.1, 0, 0], id: shirt, kind: KIND.CLOTH }, 12);
  for (const x of [-0.07, 0.07]) b.box(0.03, 0.42, 0.012, C.check, { pos: [x, 0.62, lean - 0.158], rot: [0.1, 0, 0], id: shirt, flat: true, kind: KIND.CLOTH });
  // Two chest pockets, one with the notebook in it.
  b.box(0.07, 0.07, 0.012, C.check, { pos: [-0.065, 0.78, lean - 0.13], rot: [0.1, 0, 0], kind: KIND.CLOTH });
  b.box(0.05, 0.07, 0.01, PAL.cream, { pos: [0.065, 0.8, lean - 0.13], rot: [0.1, 0, 0], kind: KIND.PLAIN });
  // The belt.
  b.torus(0.168, 0.018, '#4a3a30', { pos: [0, 0.39, lean - 0.02], rot: [Math.PI / 2 + 0.1, 0, 0], kind: KIND.PLAIN }, 12);

  // The grey wool blanket round his shoulders, wrapped about his back and sides and open at the front, a pale stripe
  // near the hem: a wide skirt of it, flattened front to back, sitting behind the shirt's front.
  const blanket = b.cyl(0.2, 0.29, 0.5, C.blanket, { pos: [0, 0.66, lean + 0.12], scale: [1, 1, 0.62], rot: [0.12, 0, 0], flat: true, kind: KIND.CLOTH }, 14);
  b.cyl(0.284, 0.292, 0.05, C.stripe, { pos: [0, 0.47, lean + 0.1], scale: [1.01, 1, 0.64], rot: [0.12, 0, 0], id: blanket, flat: true, kind: KIND.CLOTH }, 14);
  b.sphere(0.2, C.blanket, { pos: [0, 0.89, lean + 0.07], scale: [1.32, 0.42, 1.0], id: blanket, flat: true, kind: KIND.CLOTH }, 12);
  // Its two front corners hang down either side of the shirt.
  for (const side of [-1, 1]) b.box(0.08, 0.36, 0.03, C.blanket, { pos: [side * 0.18, 0.7, lean - 0.11], rot: [0.12, 0, side * 0.06], id: blanket, kind: KIND.CLOTH });

  // The head, a little bowed, under a toque with its brim rolled.
  const headY = 1.07;
  const headZ = -0.02;
  head(b, headY, headZ);
  b.sphere(0.137, C.toque, { pos: [0, headY + 0.07, headZ + 0.012], scale: [1, 0.76, 1], flat: true, kind: KIND.CLOTH }, 12);
  b.torus(0.13, 0.03, '#61705b', { pos: [0, headY + 0.055, headZ + 0.01], rot: [Math.PI / 2 - 0.14, 0, 0], kind: KIND.CLOTH }, 12);
  // The flat carpenter's pencil behind his right ear.
  b.box(0.012, 0.022, 0.12, PAL.ochre, { pos: [-0.135, headY + 0.015, headZ + 0.03], rot: [0.5, 0, 0], kind: KIND.PLAIN });
  b.box(0.013, 0.023, 0.02, '#3b3a3f', { pos: [-0.135, headY - 0.012, headZ - 0.023], rot: [0.5, 0, 0], id: THIN, kind: KIND.PLAIN });

  // The right arm down to the raised knee, the hand radio in the fist, its light going orange.
  const radioHand: Triple = [-0.16, 0.68, -0.32];
  arm(b, [-0.19, 0.85, lean], [-0.22, 0.62, -0.1], radioHand, shirt);
  const radio = b.box(0.065, 0.13, 0.04, C.radio, { pos: [radioHand[0], radioHand[1] + 0.08, radioHand[2] - 0.01], rot: [0.15, 0, 0], kind: KIND.PLAIN });
  b.beam([radioHand[0] + 0.02, radioHand[1] + 0.14, radioHand[2]], [radioHand[0] + 0.03, radioHand[1] + 0.33, radioHand[2] + 0.03], 0.006, C.radio, { id: THIN, kind: KIND.PLAIN }, 4);
  b.sphere(0.012, C.radioLight, { pos: [radioHand[0] - 0.015, radioHand[1] + 0.13, radioHand[2] - 0.033], id: radio, flat: true, glow: 0.6, kind: KIND.PLAIN }, 6);

  // The left hand on the splinted knee, holding it still.
  arm(b, [0.19, 0.85, lean], [0.25, 0.6, -0.08], [0.13, 0.38, -0.36], shirt);

  // By his good foot: a tin cup and his last perch line wound on a stick.
  b.cyl(0.04, 0.035, 0.08, PAL.tin, { pos: [-0.42, 0.04, -0.35], kind: KIND.METAL }, 8);
  b.beam([-0.5, 0.025, -0.1], [-0.36, 0.025, 0.08], 0.018, PAL.woodDark, { kind: KIND.WOOD }, 5);
  b.torus(0.03, 0.012, C.cord, { pos: [-0.43, 0.03, -0.01], rot: [Math.PI / 2, 0, 0.9], kind: KIND.ROPE }, 8);
}
