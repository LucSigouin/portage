/**
 * The bull moose, painted: sculpted in code (`sculpt.ts`) instead of piled from boxes, its colour changing over the
 * body and a fur stroke drawn in its surface by the animals' shader (`material.ts`, kind `FUR`). True size, in the
 * moose's frame (metres, facing -z, the ground under its feet at y = 0): 2.1 m at the hump, 2.9 m nose to tail.
 *
 * What makes it a moose, from any side and far off: the high hump over the shoulders and the back falling to a
 * smaller rump; the long head hung low, with the big overhanging muzzle; the bell under the throat; the broad palmed
 * antlers, tines along their far edge; the deep chest and short body on long legs, dark above and pale below the
 * knee and the hock.
 *
 * Blended weights carry the coat over the joints. Each foot stays planted through the weight-bearing half
 * of its stride. The ears, bell and drops off the muzzle follow the head when the bull feeds.
 */
import * as THREE from 'three';
import { nextId, THIN } from '../b2/geo.js';
import type { Builder } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { Parts, bindSkin, buildModel, hash01, oval } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { FUR } from './tones.ts';
import { antler } from './moose-antlers.ts';
import { BOW, heave, pathOf, rise, walk } from './moose-walk.ts';
import { dry, markWater, mirrored, ripples } from './ripples.ts';
import { PAINTED, ease, easeRings, emitFace, emitGrid, gridNormals, loft, mixRgb, noise3, rgb, scaleRgb, wander } from './sculpt.ts';
import type { Corner, Rgb, Spot } from './sculpt.ts';

/** The moose's washes: a warm brown body darkening into the hump, the mane and the belly; pale legs; tan antlers. */
const COAT = {
  hump: rgb('#302124'),
  back: rgb('#46302a'),
  body: rgb('#67412b'),
  warm: rgb('#946442'),
  belly: rgb('#372323'),
  neck: rgb('#322121'),
  face: rgb('#724830'),
  brow: rgb('#493128'),
  muzzle: rgb('#332c2d'),
  velvet: rgb('#50413b'),
  nose: rgb('#2a2322'),
  lip: rgb('#bf976a'),
  copper: rgb('#aa6938'),
  russet: rgb('#793d25'),
  bell: rgb('#24191a'),
  legDark: rgb('#342023'),
  legPale: rgb('#c3a67c'),
  legPaleCool: rgb('#9b8170'),
  hoof: rgb('#2a2522'),
};

/** The muzzle as the light turns over it. */
const MUZZLE = { velvet: rgb('#7b573f'), sky: rgb('#b98c60'), shade: rgb('#3f2a20'), lip: rgb('#a67d58'), hem: rgb('#c9a175'), bare: rgb('#2b2020'), mouth: rgb('#1f1414') };

// --- The body --------------------------------------------------------------------------------------------------------

/** A continuous coat from upper lip to dock. Vertical sections let the
 * brisket hang well below the throat without folding into the withers.
 * Width, spine, underside and height of the widest point are independent. */
const BARREL: [number, number, number, number, number][] = [
  // z     width   top   foot   cheek
  [-1.836, 0, 1.462, 1.462, 1.462],
  [-1.83, 0.062, 1.532, 1.398, 1.458],
  [-1.812, 0.104, 1.596, 1.349, 1.472],
  [-1.768, 0.127, 1.658, 1.322, 1.5],
  [-1.707, 0.127, 1.703, 1.318, 1.528],
  [-1.645, 0.118, 1.735, 1.34, 1.569],
  [-1.56, 0.107, 1.766, 1.392, 1.617],
  [-1.48, 0.109, 1.799, 1.444, 1.657],
  [-1.373, 0.118, 1.874, 1.502, 1.726],
  [-1.27, 0.154, 1.964, 1.568, 1.819],
  [-1.176, 0.174, 1.987, 1.515, 1.787],
  [-1.063, 0.172, 1.947, 1.343, 1.692],
  [-0.98, 0.209, 1.916, 1.265, 1.552],
  [-0.881, 0.266, 1.958, 1.16, 1.458],
  [-0.713, 0.322, 2.044, 1.115, 1.434],
  [-0.517, 0.368, 2.08, 1.11, 1.45],
  [-0.227, 0.384, 1.976, 1.14, 1.46],
  [0.12, 0.404, 1.842, 1.185, 1.43],
  [0.413, 0.352, 1.782, 1.252, 1.424],
  [0.677, 0.361, 1.752, 1.148, 1.434],
  [0.872, 0.319, 1.688, 1.096, 1.401],
  [1.012, 0.226, 1.598, 1.118, 1.342],
  [1.06, 0.158, 1.529, 1.184, 1.354],
  [1.089, 0.085, 1.452, 1.27, 1.357],
  [1.101, 0, 1.358, 1.358, 1.358],
];

function paintBody(spot: Spot): Rgb {
  const [x, y, z] = spot.point;
  const sideways = Math.abs(spot.normal[0]);
  // dark belly, warm flank, darkening up into the back; the hump and the front of the shoulder darkest
  let colour = mixRgb(COAT.belly, COAT.body, ease(1.02, 1.32, y));
  colour = mixRgb(colour, COAT.warm, ease(1.25, 1.55, y) * (1 - ease(1.6, 1.8, y)) * sideways * 0.7 * ease(-0.6, 0.0, z));
  colour = mixRgb(colour, COAT.back, ease(1.62, 1.78, y));
  const hump = ease(-0.05, -0.45, z) * ease(1.62, 1.92, y);
  colour = mixRgb(colour, COAT.hump, hump);
  // the chest and the front of the shoulder go dark like the neck
  colour = mixRgb(colour, COAT.neck, ease(-0.6, -0.95, z) * 0.75);
  // the rump a little warmer, as in the light
  colour = mixRgb(colour, COAT.warm, ease(0.5, 0.9, z) * ease(1.3, 1.6, y) * 0.35 * sideways);
  // Copper guard hairs skim the shoulder and thigh. Follow the turn
  // of the scapula with a dark fold, then a lighter fringe behind it.
  const fold = z + 1.024 - 0.48 * y + 0.028 * Math.sin(y * 11);
  const flank = Math.abs(z - 0.45 + 0.35 * (y - 1.42) ** 2);
  const muscle = ease(0.95, 1.37, y) * ease(1.9, 1.6, y) * sideways;
  const crest = Math.abs(z - 0.72 + 0.21 * (y - 1.4));
  colour = mixRgb(colour, COAT.bell, ease(0.24, 0, Math.abs(fold)) * muscle * 0.83);
  colour = mixRgb(colour, COAT.copper, ease(0.236, 0, Math.abs(fold + 0.203)) * muscle * 0.79);
  colour = mixRgb(colour, COAT.russet, ease(0.25, 0, crest) * sideways * 0.46);
  colour = mixRgb(colour, COAT.belly, ease(0.22, 0, flank) * muscle * 0.46);
  colour = mixRgb(colour, COAT.copper, ease(0.23, 0, crest) * muscle * 0.54);
  const tips = ease(0.14, 0.42, Math.abs(x)) * ease(1.67, 1.29, y) * ease(0.87, 1.26, y);
  colour = mixRgb(colour, COAT.copper, tips * 0.37 * noise3(x * 4, y * 16, z * 8));
  // Long guard hairs on the hump darken towards the shoulder blade.
  const collar = ease(-0.08, -0.84, z) * ease(1.32, 1.79, y);
  const sunrise = noise3(x * 23, y * 6, z * 16, 17);
  // A dark scruff lies over the warm planes of the shoulder. A narrow
  // rufous band breaks into the lighter guard hairs high on the ribs.
  const arc = y - (1.588 - 0.39 * z + 0.06 * Math.sin(6.9 * z));
  const glint = ease(0.154, 0, Math.abs(arc)) * ease(-0.6, -0.16, z) * ease(0.65, 0.18, z);
  colour = mixRgb(colour, COAT.russet, 0.54 * glint);
  colour = mixRgb(colour, COAT.warm, 0.51 * glint * sunrise);
  colour = mixRgb(colour, COAT.bell, 0.74 * collar);
  colour = mixRgb(colour, COAT.copper, collar * ease(0.45, 1, sunrise) * 0.41);
  // The barrel turns under: shade along its lower third, deepest behind the elbow and in front of the thigh.
  const under = ease(1.43, 1.19, y) * ease(-0.7, -0.46, z) * ease(0.72, 0.5, z);
  colour = mixRgb(colour, COAT.belly, 0.8 * under);
  // The big planes, as a brush would block them in: the blade and the haunch stand forward of the ribs into the light, each with
  // a dark hollow close behind or before it.
  const blade = ease(0.23, 0.05, Math.abs(fold + 0.25)) * ease(1.0, 1.24, y) * ease(1.86, 1.62, y);
  const haunchLight = ease(0.27, 0.06, Math.hypot(z - 0.86, 0.8 * (y - 1.47)));
  const behind = ease(0.13, 0.02, Math.abs(fold - 0.02)) * ease(1.05, 1.2, y) * ease(1.8, 1.55, y);
  const before = ease(0.12, 0.02, Math.abs(z - 0.5 + 0.4 * (y - 1.42) ** 2)) * ease(1.12, 1.25, y) * ease(1.72, 1.5, y);
  colour = mixRgb(colour, COAT.copper, sideways * (0.42 * blade + 0.32 * haunchLight));
  colour = mixRgb(colour, COAT.bell, sideways * (0.62 * behind + 0.55 * before));
  // The haunch is two great muscles with a furrow between them, running from the pin of the hip down to the gaskin.
  const furrow = z - 0.885 - 0.3 * (y - 1);
  const ham = sideways * ease(0.86, 1.02, y) * ease(1.5, 1.32, y) * ease(0.6, 0.75, z);
  colour = mixRgb(colour, COAT.bell, 0.5 * ham * ease(0.07, 0.01, Math.abs(furrow)));
  colour = mixRgb(colour, COAT.copper, 0.42 * ham * ease(0.09, 0.02, Math.abs(furrow + 0.13)));
  const dock = ease(0.858, 1.063, z);
  const cleft = ease(0.13, 0.02, Math.abs(x)) * dock * ease(1.5, 1.24, y);
  colour = mixRgb(colour, COAT.bell, cleft * 0.8);
  colour = mixRgb(colour, COAT.russet, ease(0.116, 0, Math.abs(Math.abs(x) - 0.182)) * dock * 0.61);
  // The jaw and the bell throw their shade on the breast behind them.
  const shaded = ease(0.17, 0.05, Math.abs(x)) * ease(-0.8, -0.93, z) * ease(1.1, 1.2, y) * ease(1.62, 1.5, y);
  colour = scaleRgb(colour, 1 - 0.5 * shaded);
  return wander(colour, [x, y, z], 3.7, 0.38, 11);
}

// --- The legs --------------------------------------------------------------------------------------------------------

/**
 * The brown of the trunk runs down over the elbow and the haunch and out in long tongues over a dusty stocking, lower on the outside and the front
 * of a leg than on its back and inside: russet, umber, warm tan, straw. No band goes round it anywhere. The joints are modelled softly, as a painter
 * turns a form: light on the cap of the knee and the point of the hock, shade running off below them, and the great tendons standing clear of the bone.
 */
function paintLeg(pale: number, front: boolean) {
  const umber = mixRgb(COAT.legDark, COAT.russet, 0.34);
  return (spot: Spot): Rgb => {
    const [x, y, z] = spot.point;
    const turn = spot.around * 2 * Math.PI;
    const [out, behind] = [Math.cos(turn), Math.sin(turn)];
    const inner = Math.max(0, -Math.sign(x) * spot.normal[0]);
    // How near this is to some height, and to some way round the leg.
    const at = (height: number, half: number): number => ease(half, 0, Math.abs(y - height));
    const lane = noise3(2.6 * out + 5, 2.1 * y, 2.6 * behind + 5, front ? 3 : 4) - 0.5;
    const tongue = noise3(5.2 * out + 9, 1.3 * y, 5.2 * behind + 9, front ? 13 : 14) - 0.5;
    // How far above the hem of the brown a place is.
    const over = y - (pale + 0.1 * Math.max(0, behind) + (front ? 0.1 : 0.15) * inner + 0.2 * lane + 0.2 * tongue);
    const stocking = scaleRgb(mixRgb(COAT.legPaleCool, COAT.legPale, 0.62 + 0.3 * out - 0.24 * Math.max(0, behind)), 0.95);
    const dusty = mixRgb(COAT.warm, stocking, 0.45);
    let colour = mixRgb(umber, COAT.warm, 0.8 * ease(0.2, 0.03, over));
    colour = mixRgb(colour, dusty, ease(0.12, -0.04, over));
    colour = mixRgb(colour, stocking, ease(0.02, -0.2, over));
    // A dusky line runs down the front of the forearm, and fades out on the cannon bone.
    const face = ease(0.3, 0.95, -behind);
    colour = mixRgb(colour, COAT.back, face * (front ? 0.42 * ease(0.34, 0.6, y) : 0.26 * ease(0.4, 0.66, y)) * ease(0.95, 0.8, y));
    // The scapula and the haunch run down into the leg without a line.
    colour = mixRgb(colour, paintBody(spot), ease(front ? 0.76 : 0.78, front ? 1.05 : 1.02, y - 0.06 * inner));
    // A brown cuff over the hoof, longest behind, where the hair hangs over the dewclaws.
    colour = mixRgb(colour, COAT.back, 0.9 * ease(0.21, 0.1, y - 0.03 * Math.max(0, behind)));
    const [groove, string] = [ease(behind < 0.5 ? 0.95 : 0.42, 0, Math.abs(behind - 0.5)), ease(0.6, 0.95, behind)];
    const cannon = ease(0.64, 0.5, y) * ease(0.17, 0.25, y);
    let light = 1 + cannon * (0.16 * ease(0.2, 0.9, out) + 0.16 * string - 0.56 * groove);
    if (front) {
      const cap = ease(-0.1, -0.7, behind);
      light += cap * (0.2 * at(0.668, 0.085) - 0.13 * at(0.585, 0.06) - 0.08 * at(0.75, 0.05));
      light += string * (0.13 * at(0.69, 0.06) - 0.14 * at(0.61, 0.06)) - groove * (0.22 * at(0.65, 0.09) + 0.14 * at(0.85, 0.14));
    } else {
      light += string * (0.16 * at(0.715, 0.11) + 0.12 * at(0.86, 0.14) - 0.08 * at(0.6, 0.09)) - groove * 0.34 * ease(0.69, 0.78, y) * ease(1.02, 0.86, y);
      light += ease(-0.1, -0.7, behind) * (0.12 * at(0.655, 0.07) - 0.12 * at(0.745, 0.06)) + 0.14 * ease(0.3, 0.9, out) * at(0.67, 0.08);
    }
    // The fetlock is a knuckle too, and the shade lies under it.
    light += 0.12 * at(0.2, 0.035) * ease(0.2, -0.6, behind) - 0.16 * at(0.145, 0.03);
    colour = scaleRgb(colour, light);
    // The inside and the back of the leg turn from the sky.
    const bone = ease(1.23, 0.8, y);
    colour = scaleRgb(colour, 1 - bone * 0.13 * ease(0.2, 0.9, spot.normal[2]));
    colour = mixRgb(colour, mixRgb(scaleRgb(colour, 0.5), COAT.bell, 0.25), ease(1.3, 0.95, y) * 0.82 * ease(0.1, 0.8, inner));
    return wander(colour, [x, y, z], 3.2, 0.2 * bone, front ? 21 : 23);
  };
}

/** What a leg's skin looks like from the side and from the front at one height: its front and rear edges, its outside and its inside, all metres. */
type Outline = readonly [y: number, front: number, rear: number, outside: number, inside: number];

/** The point of the shoulder and the elbow, a forearm that tapers to a broad flat knee, a cannon bone with its tendon behind, the fetlock and the sloping pastern. */
const FORE: readonly Outline[] = [
  [1.36, -0.85, -0.395, 0.362, 0.08],
  [1.22, -0.84, -0.392, 0.36, 0.085],
  [1.1, -0.797, -0.398, 0.34, 0.099],
  [1.02, -0.768, -0.43, 0.323, 0.113],
  [0.94, -0.751, -0.468, 0.323, 0.111],
  [0.86, -0.737, -0.5, 0.312, 0.115],
  [0.78, -0.727, -0.53, 0.295, 0.13],
  [0.72, -0.729, -0.543, 0.292, 0.132],
  [0.68, -0.738, -0.547, 0.298, 0.127],
  [0.645, -0.741, -0.549, 0.298, 0.126],
  [0.605, -0.733, -0.561, 0.293, 0.132],
  [0.56, -0.714, -0.572, 0.279, 0.145],
  [0.48, -0.7, -0.577, 0.27, 0.156],
  [0.36, -0.689, -0.571, 0.267, 0.16],
  [0.26, -0.681, -0.555, 0.271, 0.156],
  [0.205, -0.677, -0.529, 0.285, 0.146],
  [0.165, -0.675, -0.538, 0.278, 0.153],
  [0.125, -0.69, -0.565, 0.268, 0.163],
  [0.09, -0.706, -0.584, 0.271, 0.159],
  [0.064, -0.713, -0.59, 0.273, 0.157],
];

/**
 * The deep haunch down to the stifle, the gaskin, the point of the hock standing out behind with the great tendon running up from it, and the
 * same foot. The thighs lie close together under the dock and part in a narrow gap that opens slowly down to the hocks.
 */
const HIND: readonly Outline[] = [
  [1.4, 0.42, 1.098, 0.38, 0.03],
  [1.25, 0.43, 1.088, 0.386, 0.03],
  [1.15, 0.446, 1.074, 0.38, 0.032],
  [1.08, 0.477, 1.06, 0.367, 0.038],
  [1, 0.538, 1.036, 0.346, 0.056],
  [0.92, 0.605, 1.013, 0.328, 0.085],
  [0.85, 0.67, 0.999, 0.318, 0.109],
  [0.79, 0.722, 1.001, 0.312, 0.127],
  [0.74, 0.76, 1.018, 0.309, 0.138],
  [0.7, 0.788, 1.034, 0.307, 0.143],
  [0.665, 0.809, 1.03, 0.304, 0.147],
  [0.62, 0.823, 1.006, 0.299, 0.153],
  [0.56, 0.825, 0.983, 0.292, 0.162],
  [0.46, 0.82, 0.962, 0.286, 0.17],
  [0.34, 0.815, 0.946, 0.284, 0.174],
  [0.26, 0.812, 0.942, 0.287, 0.171],
  [0.205, 0.809, 0.952, 0.297, 0.167],
  [0.165, 0.802, 0.946, 0.293, 0.172],
  [0.125, 0.784, 0.914, 0.284, 0.183],
  [0.09, 0.769, 0.901, 0.289, 0.177],
  [0.064, 0.761, 0.896, 0.291, 0.175],
];

/** The heights a leg is drawn at below the fold of the hide: close together where it bends. */
const FORE_ROWS = [1, 0.915, 0.835, 0.765, 0.715, 0.68, 0.645, 0.605, 0.555, 0.46, 0.33, 0.245, 0.205, 0.165, 0.125, 0.09, 0.064];
const HIND_ROWS = [1, 0.925, 0.855, 0.795, 0.745, 0.705, 0.665, 0.62, 0.56, 0.45, 0.33, 0.25, 0.205, 0.165, 0.125, 0.09, 0.064];

/** One column of an outline as a curve down the leg, smooth through every height given. */
function edge(rows: readonly Outline[], column: number): (y: number) => number {
  const slope = (i: number): number => {
    const [a, b] = [rows[Math.max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]];
    return (b[column] - a[column]) / (b[0] - a[0]);
  };
  return (y) => {
    const below = rows.findIndex((row) => row[0] <= y);
    const i = below < 0 ? rows.length - 2 : Math.max(0, below - 1);
    const [a, b] = [rows[i], rows[i + 1]];
    const span = b[0] - a[0];
    const t = Math.min(1, Math.max(0, (y - a[0]) / span));
    const [u, v] = [t * t * (3 - 2 * t), t * (1 - t)];
    return a[column] + (b[column] - a[column]) * u + span * v * ((1 - t) * slope(i) - t * slope(i + 1));
  };
}

const LIMBS = [FORE, HIND].map((rows) => {
  const [front, rear, outside, inside] = [1, 2, 3, 4].map((column) => edge(rows, column));
  return { front, rear, outside, inside };
});

/** A leg's own skin at one height, for the twelve places round it: 0 the outside, 3 behind, 6 the inside, 9 in front. */
function limbSkin(front: boolean, side: number, height: number, k: number): THREE.Vector3 {
  const limb = LIMBS[front ? 0 : 1];
  const a = ((k % 12) * Math.PI) / 6;
  const [c, rear] = [Math.cos(a), Math.sin(a)];
  const deep = (limb.rear(height) - limb.front(height)) / 2;
  // The rings lie square across the limb, so they fan out round the back of the hock.
  const tilt = (front ? -0.15 : 0.42 * ease(0.66, 0.8, height)) * (1 - 0.7 * ease(0.95, 1.2, height));
  const y = height + tilt * deep * rear;
  const [zf, zr, xo, xi] = [limb.front(y), limb.rear(y), limb.outside(y), limb.inside(y)];
  // A rounded bone in front, a separate narrow tendon down its back with a groove on either side of it, and a knee broad across its face.
  const bone = ease(0.6, 0.53, y) * ease(0.17, 0.25, y);
  const strung = front ? 0 : ease(0.9, 0.8, y) * ease(0.64, 0.7, y);
  const flat = front ? ease(0.1, 0.03, Math.abs(y - 0.655)) : 0;
  const groove = ease(0.34, 0, Math.abs(rear - 0.5));
  const narrow = 1 - Math.max(bone, 0.9 * strung) * (0.42 * Math.max(0, rear) ** 2 + 0.27 * groove) + 0.16 * flat * ease(-0.2, -0.6, rear) * ease(-1, -0.8, rear);
  return new THREE.Vector3(side * ((xo + xi) / 2 + ((xo - xi) / 2) * c * narrow), y, (zf + zr) / 2 + ((zr - zf) / 2) * rear);
}

/** Half as broad as a leg is so high in the bind pose, across the animal and along it; and how far its middle lies out from the bone there, and behind it. */
export function legAt(front: boolean, height: number): [across: number, along: number, out: number, behind: number] {
  const limb = LIMBS[front ? 0 : 1];
  const { joint, hoof: foot } = joints(1, front);
  const [zf, zr, xo, xi] = [limb.front(height), limb.rear(height), limb.outside(height), limb.inside(height)];
  // The bone runs straight from the sole to the knee or hock, and from there to where the thigh turns.
  const top = front ? [0.245, 1.18, -0.62] : [0.25, 1.18, 0.78];
  const [low, high] = height < joint[1] ? [foot, joint] : [joint, top];
  const up = (height - low[1]) / (high[1] - low[1]);
  return [(xo - xi) / 2, (zr - zf) / 2, (xo + xi) / 2 - THREE.MathUtils.lerp(low[0], high[0], up), (zf + zr) / 2 - THREE.MathUtils.lerp(low[2], high[2], up)];
}

/** Where a leg's joints are: the knee or the hock, and the middle of the sole. */
const joints = (side: number, front: boolean): { joint: Triple; hoof: Triple } =>
  front
    ? { joint: [side * 0.215, 0.63, -0.642], hoof: [side * 0.215, 0, -0.66] }
    : { joint: [side * 0.235, 0.668, 0.93], hoof: [side * 0.235, 0, 0.83] };

/** One toe's sole, the right one of a pair: metres out from the cleft and back from the middle, from the point round by the outside. */
const SOLE: readonly (readonly [number, number])[] = [
  [0.015, -0.098], [0.041, -0.071], [0.058, -0.02], [0.057, 0.036], [0.038, 0.078], [0.013, 0.07], [0.005, 0.012], [0.006, -0.064],
];

/** Two long pointed toes, together at the coronet and a finger apart at the tips. The wall slopes back from the point, and the sole bears flat. */
function hoof(builder: Builder, at: Triple, id: number): void {
  const raw = builder as unknown as { p: number[]; n: number[]; c: number[]; i: number[]; t: number[] };
  // Height, how far the wall has come in, and how far the point has gone back by then.
  const rings = [[0, 0.95, 0], [0.012, 1, 0.006], [0.052, 0.93, 0.031], [0.092, 0.79, 0.06], [0.113, 0.62, 0.076]];
  for (const side of [-1, 1]) {
    const points = rings.map(([y, wide, back]) =>
      SOLE.map(([u, v]) => {
        const middle = 0.031;
        const splay = 0.05 * Math.max(0, -v) * (1 - y / 0.113);
        const reach = v < 0 ? back * (-v / 0.098) : -0.12 * y * (v / 0.078);
        return new THREE.Vector3(at[0] + side * (middle + (u - middle) * wide + splay - 0.05 * y), y, at[2] + v * (1 - 0.1 * (1 - wide)) + reach);
      }),
    );
    for (const row of points) row.push(row[0]);
    const normals = gridNormals(points, true, points.map((row) => row.slice(1).reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(8)));
    const paint = (p: THREE.Vector3, n: THREE.Vector3): Rgb => {
      const worn = ease(0.02, 0, p.y) * 0.34;
      const wall = ease(0.1, 0.75, -n.z) * 0.24 + ease(0.3, 1, side * n.x) * 0.13;
      const growth = 0.12 * Math.sin(p.y * 210) * ease(0.012, 0.03, p.y);
      return scaleRgb(mixRgb(COAT.hoof, COAT.legPaleCool, worn + wall + 0.3 * ease(0.09, 0.113, p.y)), 1 + growth);
    };
    const colours = points.map((row, i) => row.map((p, j) => paint(p, normals[i][j])));
    const frame = points.map((row) => row.map((p): [number, number] => [p.y, p.z]));
    emitGrid(builder, points, normals, colours, frame, id, PAINTED.PLUMAGE, 0.31, side < 0);
    // The sole: seen as the hoof folds back on its way forward.
    const sole = points[0];
    for (let k = 1; k < 7; k++) {
      for (const p of side > 0 ? [sole[0], sole[k], sole[k + 1]] : [sole[0], sole[k + 1], sole[k]]) {
        raw.p.push(p.x, p.y, p.z);
        raw.n.push(0, -1, 0);
        raw.c.push(...COAT.hoof);
        raw.i.push(id, 0, KIND.PLAIN, 0);
        raw.t.push(p.x, p.z, 0, 0.31);
      }
    }
  }
}

// --- The coat --------------------------------------------------------------------------------------------------------

// Lay the hair in one continuous sweep over the flanks and onto the
// shoulder. Shared coordinates keep the strokes aligned at the seam.
function coatFrame([x, y, z]: Triple): [number, number] {
  const width = Math.abs(x);
  const fall = y - 1.43;
  // Keep both coordinates moving across the shoulder. Changing the
  // slope of just one here would stretch the colour into a stripe.
  const u = 1.23 * z - 1.39 * fall - 1.57;
  const v = 1.14 * y + 1.31 * z - 0.28 * width + 0.062 * Math.sin(6.83 * z + 1.68 * fall);
  // Short, fine hair runs nose to brow, following the changing angle
  // of the bridge. Let it turn around the muzzle towards the lip.
  const face = ease(-1.044, -1.372, z);
  const run = z + 1.319;
  const rise = y - 1.794;
  // Carry the short strokes across the middle of the bridge.
  // Absolute width alone would mirror every mark on the centreline.
  const cheek = Math.sqrt(width * width + 0.0049) - 0.02;
  const along = -3.967 + 2.87 * run + 2.2 * rise + 0.58 * cheek + 0.41 * x;
  const across = 0.066 + 3.02 * (rise - 0.58 * run + 0.57 * run ** 2) + 1.14 * cheek + 0.47 * x;
  // As the flank turns away, carry the locks down over each haunch.
  const rump = ease(0.69, 1.074, z);
  const sweep = -0.43 + 1.71 * (1.37 - y) + 0.38 * width;
  const fan = 3.53 + 0.71 * (z - 1) - 1.58 * width + 0.49 * (y - 1.54);
  // Down the breast it falls straight, parted along the keel.
  const breast = ease(-0.68, -0.9, z) * ease(1.78, 1.46, y) * (1 - face);
  const hang = -2.31 + 1.62 * (1.3 - y) + 0.3 * (0.25 - width);
  const part = 0.48 + 1.75 * (width - 0.25) + 0.4 * (z + 0.75);
  const lie = (a: number, onFace: number, onRump: number, onBreast: number): number => a + face * (onFace - a) + rump * (onRump - a) + breast * (onBreast - a);
  return [lie(u, along, sweep, hang), lie(v, across, fan, part)];
}

// Both sides of the leg opening ease towards the same curved profile
// below the dock. Keep their order along the back of the thigh.
function haunch(p: THREE.Vector3): THREE.Vector3 {
  const hip = ease(0.78, 0.957, p.z) * ease(1.439, 1.205, p.y) * ease(0.811, 1.108, p.y);
  const cheek = ease(0.156, 0, Math.abs(Math.abs(p.x) - 0.169));
  const contour = 1.014 + 0.066 * ease(0.94, 1.391, p.y) - 0.042 * ease(0.159, 0, Math.abs(p.x)) + 0.024 * cheek;
  p.z += 0.89 * hip * (contour - p.z);
  return p;
}

// A squared, pendulous upper lip hangs below the narrower bridge.
// The nostril follows this same profile.
function lipWidth(z: number, height: number): number {
  const near = (at: number, half: number): number => ease(half, 0, Math.abs(height - at));
  // The bridge is a flat ridge with a plane falling away down each side of it, and the wing of the nostril stands out again below that.
  const nose = ease(-1.5, -1.67, z);
  const planes = nose * (0.16 * near(0.95, 0.24) - 0.11 * near(0.66, 0.42) + 0.09 * near(0.24, 0.34) + 0.16 * near(-0.94, 0.2));
  // Behind the corner of the lip the cheek falls in under the cheekbone that runs up to the eye.
  const face = ease(-1.68, -1.56, z) * ease(-1.33, -1.43, z);
  const cheek = face * (0.09 * near(0.42, 0.34) - 0.12 * near(-0.12, 0.42));
  return 1 + 0.26 * ease(-1.47, -1.72, z) * ease(0.3, -0.78, height) + planes + cheek;
}

/** Rows of hide between the fold in the flank and the first height the leg is drawn at. */
const FOLD_ROWS = [0.2, 0.42, 0.64, 0.84];

/** One of them, so much of the way down from the opening. */
function foldRow(rim: readonly THREE.Vector3[], front: boolean, side: number, t: number): THREE.Vector3[] {
  const [top] = front ? FORE_ROWS : HIND_ROWS;
  return rim.map((p, k) => {
    const start = limbSkin(front, side, p.y, k);
    return limbSkin(front, side, p.y + (top - p.y) * t, k).addScaledVector(start.sub(p), -(1 - ease(0, 1, t)));
  });
}

type LegSocket = { points: THREE.Vector3[]; normals: THREE.Vector3[]; colours: Rgb[] };

/** The corners of the opening a leg grows from, round from the outside: rows on from its first, and the place in the row on the right side. */
const RIM = [[2, 15], [3, 15], [4, 15], [4, 14], [4, 13], [3, 13], [2, 13], [1, 13], [0, 13], [0, 14], [0, 15], [1, 15]] as const;

// A four by two opening in each flank has twelve edges, the same as
// a leg ring. Carry the very same points, brushwork and normals across
// the opening. All four joins stay welded when neck or legs rotate.
function coatSurface(builder: Builder, id: number) {
  const count = 16;
  const sections = easeRings(
    BARREL.map(([z, rx, top, bottom, centre]) => ({
      at: [0, centre, z],
      rx,
      ry: top - centre,
      lift: centre - bottom,
    })),
    2,
  );
  const points = sections.map(({ at: [, y, z], rx, ry, lift }) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const angle = (i * Math.PI * 2) / count;
      const chin = mouth(z);
      const crease = i === 10 || i === 14;
      const lower = i === 11 || i === 13;
      const upper = i === 9 || i === 15;
      const curve = 0.057 * Math.cos(25 * (z + 1.601));
      const line = crease ? 0.003 : lower ? -0.078 : upper ? 0.206 : 0;
      // Keep a round turn from the blade up to the withers. Bring
      // the first row above the broadest point closer to the blade.
      const blade = ease(-0.988, -0.67, z) * ease(0.05, -0.42, z);
      const height = Math.sin(angle) - (line + (line ? curve : 0)) * chin - (i === 1 || i === 7 ? 0.066 * blade : 0);
      const ridge = ease(0, 1, height) * ease(-1.27, -0.54, z) * ease(0.49, -0.46, z);
      const keel = ease(0, -1, height) * ease(-1.55, -1.1, z) * ease(0.21, -0.99, z);
      if (!rx) return new THREE.Vector3(0, y, z);
      // The blade slopes from the withers to the point of the shoulder.
      // Keep its rounded front separate from the hollow over the ribs.
      const shoulder = ease(0.368, 0, Math.abs(z + 0.551 - 0.19 * height)) * ease(1, 0.46, height);
      const hollow = ease(0.24, 0, Math.abs(z + 0.296 - 0.22 * height)) * ease(0.9, 0.24, Math.abs(height));
      const hip = ease(0.43, 0, Math.abs(z - 0.729 + 0.11 * height)) * ease(0.94, -0.21, height);
      const profile = 1 + 0.121 * shoulder - 0.042 * hollow + 0.101 * hip - 0.235 * ridge - 0.163 * keel;
      const jaw = 1 + (lower ? 0.39 : crease ? -0.19 : upper ? -0.124 : 0) * chin;
      const round = 1 + (i === 1 || i === 7 ? 0.066 : i === 2 || i === 6 ? 0.135 : i % 8 === 0 ? -0.03 : 0) * blade;
      // The croup is a roof, not a barrel: it falls straight from the spine to the thigh on either side, with the point of the hip standing out of it.
      const roof = ease(0.22, 0.6, z) * ease(1.09, 1, z);
      const slope = 1 - (i === 1 || i === 7 ? 0.05 : i === 2 || i === 6 ? 0.11 - 0.09 * ease(0.16, 0.02, Math.abs(z - 0.56)) : i === 3 || i === 5 ? 0.13 : i % 8 === 0 ? 0.04 : 0) * roof;
      const x = Math.cos(angle) * lipWidth(z, height) * rx * profile * jaw * round * slope;
      // The long hair on the crest of the hump stands and falls in clumps.
      const clump = i === 4 ? 0.02 * (noise3(3, z * 9, 1, 5) - 0.35) * ease(-1.06, -0.8, z) * ease(0.1, -0.3, z) : 0;
      return new THREE.Vector3(x, y + height * (height > 0 ? ry : lift!) + clump, z);
    }),
  );
  const frontStart = sections.findIndex(({ at }) => at[2] > -0.88);
  const rearStart = sections.findIndex(({ at }) => at[2] > 0.42);
  // Soften the rectangular cutouts. Raise the arch of each thigh at
  // the outside and let the corners turn down towards the elbow.
  for (const start of [frontStart, rearStart]) {
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        const t = (i - 2) / 2;
        const row = points[start + i];
        const outside = row[12 + 3 * side];
        outside.y += 0.083 - 0.121 * t * t;
        outside.z -= (start === frontStart ? 0.049 : 0.035) * t ** 3;
        outside.x += side * ((start === frontStart ? 0.035 : 0.017) - 0.024 * t * t);
        if (Math.abs(t) === 1) {
          const edge = row[12 + 2 * side];
          edge.x += side * 0.023;
          edge.y += 0.021;
          row[12 + side].z -= t * 0.044;
        }
      }
    }
  }
  for (const row of points) {
    for (const p of row) {
      haunch(p);
      // Loose hide hangs from the belly down to the stifle, so the thigh grows out of the flank instead of being set into it.
      const fold = ease(0.08, 0.42, p.z) * ease(0.74, 0.54, p.z) * ease(1.43, 1.3, p.y);
      p.y -= 0.075 * fold * (0.45 + 0.55 * ease(0.04, 0.24, Math.abs(p.x)));
      // Between the buttocks the skin draws up into a cleft.
      p.y += 0.055 * ease(0.72, 0.9, p.z) * ease(1.02, 0.98, p.z) * ease(0.05, 0.01, Math.abs(p.x)) * ease(1.3, 1.2, p.y);
      // The chest is deepest just behind the elbow. The loose skin of the armpit rounds off the corner between the leg and the belly.
      p.y -= 0.045 * ease(-0.66, -0.4, p.z) * ease(0.1, -0.32, p.z) * ease(1.34, 1.15, p.y);
    }
  }
  // The edge of each opening leans half way to the shape of the leg it carries.
  for (const [start, front] of [[frontStart, true], [rearStart, false]] as const) {
    for (const side of [-1, 1]) {
      RIM.forEach(([u, v], k) => {
        const p = points[start + u][side > 0 ? v : 24 - v];
        p.lerp(limbSkin(front, side, p.y, k), (front ? 0.3 : 0.45) * ease(0.2, 0.9, Math.abs(Math.sin((k * Math.PI) / 6))));
        if (front) return;
        // Behind, the hide runs down off the rump on to the thigh without a fold.
        if (k === 3) p.y -= 0.028;
        // Between them the thighs all but meet: the skin inside each starts close to the middle, and a little lower than the fold between them.
        if (k > 3 && k < 9) p.lerp(limbSkin(false, side, 1.09, k).setY(1.08 + 0.014 * (k - 6) ** 2), 0.88);
      });
    }
  }
  // In front of the lips' corners the muzzle is a shape of its own, drawn twice as finely as the coat it grows out of.
  const lips = sections.findIndex(({ at }) => at[2] > -1.65);
  const snout = muzzleSkin(points[lips]);
  for (let i = 0; i < lips; i++) points[i] = snout[i].filter((_, k) => k % 2 === 0).map((p) => p.clone());
  // The contour below the dock is concave. Follow the winding of
  // the coat rather than pointing away from a ring's centre.
  const normals = gridNormals(points, true);
  for (const row of normals) for (const n of row) n.negate();
  // The nose and dock close to a point. Keep a single normal at each
  // pole so a grazing highlight doesn't split into a star.
  for (const n of normals[0]) n.set(0, 0, -1);
  for (const n of normals[normals.length - 1]) n.set(0, 0, 1);
  // Round each opening the light runs off the trunk on to the leg: a corner there looks half the way of the hide above it and half the way of
  // the leg's own first row, and nothing of the barrel that was cut out.
  for (const [start, front] of [[frontStart, true], [rearStart, false]] as const) {
    for (const side of [-1, 1]) {
      const hole = RIM.map(([u, v]): [number, number] => [start + u, side > 0 ? v : 24 - v]);
      const rim = hole.map(([i, j]) => points[i][j]);
      const next = foldRow(rim, front, side, FOLD_ROWS[0]);
      const across = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): THREE.Vector3 => b.clone().sub(a).cross(d.clone().sub(c));
      const first = Math.min(...hole.map(([, j]) => j));
      hole.forEach(([i, j], k) => {
        const [trunk, leg] = [new THREE.Vector3(), new THREE.Vector3()];
        for (const u of [i - 1, i]) {
          for (const v of [j - 1, j]) {
            const cut = u >= start && u < start + 4 && v >= first && v < first + 2;
            if (!cut) trunk.sub(across(points[u][v], points[u + 1][v + 1], points[u + 1][v], points[u][v + 1]));
          }
        }
        for (const a of [(k + 11) % 12, k]) {
          const b = (a + 1) % 12;
          leg.addScaledVector(across(rim[a], next[b], next[a], rim[b]), -side);
        }
        normals[i][j] = trunk.normalize().add(leg.normalize()).normalize();
      });
    }
  }
  const colours = points.map((row, i) =>
    row.map((v, j) => {
      const spot: Spot = { point: v.toArray(), normal: normals[i][j].toArray(), along: i / (points.length - 1), around: j / count };
      const brown = paintBody(spot);
      const side = Math.abs(normals[i][j].x);
      const throat = mixRgb(COAT.neck, COAT.body, side * 0.39 * ease(1.36, 1.69, v.y));
      const mane = mixRgb(throat, COAT.hump, ease(1.68, 1.88, v.y));
      const neck = mixRgb(brown, mane, ease(-0.74, -1.04, v.z));
      return mixRgb(neck, paintHead(spot), ease(-1.08, -1.31, v.z));
    }),
  );
  const frame = points.map((row) => row.map((p) => coatFrame(p.toArray())));
  const draw = (a: number, b: number, first = 0, last = count) => {
    const strip = <T>(data: T[][]) => data.slice(a, b + 1).map((row) => row.slice(first, last + 1));
    emitGrid(builder, strip(points), strip(normals), strip(colours), strip(frame), id, PAINTED.FUR, 0.11, true);
  };
  const drawMuzzle = () => {
    const out = gridNormals(snout, true);
    for (const row of out) for (const n of row) n.negate();
    for (const n of out[0]) n.set(0, 0.05, -1).normalize();
    // At the join it takes the light and the colour of the coat behind it.
    out[lips].forEach((n, k) => n.copy(normals[lips][k >> 1]).add(normals[lips][(k + 1) >> 1]).normalize());
    const paint = snout.map((row, i) => row.map((p, k) => {
      const spot: Spot = { point: p.toArray(), normal: out[i][k].toArray(), along: i / (points.length - 1), around: k / (2 * count) };
      if (i === lips) return mixRgb(colours[i][k >> 1], colours[i][(k + 1) >> 1], 0.5);
      const colour = mixRgb(paintMuzzle(spot, i, k), paintHead(spot), ease(i >= TUCK && k > 20 && k < 28 ? lips - 3 : 2, lips, i));
      return i >= TUCK && (k === 20 || k === 28) ? mixRgb(colour, MUZZLE.mouth, 0.6) : colour;
    }));
    // The hair lies straight back from the end of the nose, over every turn of it, and runs on into the hair of the cheek.
    const lie = snout[lips].map((p) => coatFrame(p.toArray()));
    const frame = snout.map((row) => row.map((_, k) => lie[k]));
    for (let i = lips - 1; i >= 0; i--) {
      // It parts at the end of the nose, too fine and short there to be told hair by hair.
      const fine = ease(-1, TUCK, i);
      frame[i] = frame[i + 1].map(([u], k) => [u - 2.6 * fine * snout[i][k].distanceTo(snout[i + 1][k]), lie[4][1] + (lie[k][1] - lie[4][1]) * (0.12 + 0.88 * fine)]);
    }
    emitGrid(builder, snout, out, paint, frame, id, PAINTED.FUR, 0.11, true);
    for (const side of [1, -1]) nostril(builder, side, id, snout);
  };
  /** A place on the hide, as far back as `z` and that many columns round, and the way out there. */
  const hide = (z: number, column: number) => {
    const i = sections.findIndex(({ at }) => at[2] > z);
    const t = (z - sections[i - 1].at[2]) / (sections[i].at[2] - sections[i - 1].at[2]);
    const j = Math.floor(column);
    const pick = (grid: THREE.Vector3[][]) =>
      grid[i - 1][j].clone().lerp(grid[i][j], t).lerp(grid[i - 1][j + 1].clone().lerp(grid[i][j + 1], t), column - j);
    return { root: pick(points), out: pick(normals).normalize() };
  };
  // Long guard hairs in tapering tufts, each lying along the hide over the root of the next: `stray` metres off it at the point.
  const tuft = (z: number, column: number, length: number, half: number, stray: number, tint: Rgb, seed: number) => {
    const [foot, crown, end] = [hide(z, column), hide(z + 0.45 * length, column), hide(z + length, column + 0.22 * Math.sin(seed * 2.3))];
    const fall = end.root.clone().sub(foot.root).normalize();
    const across = new THREE.Vector3().crossVectors(fall, crown.out).normalize();
    const corner = ({ root, out }: typeof foot, over: number, lift: number, colour: Rgb): Corner => {
      const at = root.clone().addScaledVector(across, over * half).addScaledVector(out, lift);
      return { at, normal: out.clone().addScaledVector(across, 0.5 * over).normalize(), colour, tex: coatFrame(at.toArray()) };
    };
    const { root, out } = crown;
    const brown = paintBody({ point: root.toArray(), normal: out.toArray(), along: 0, around: 0 });
    const [a, b] = [-1, 1].map((over) => corner(foot, over, -0.35 * half, mixRgb(brown, COAT.bell, 0.6)));
    const back = corner(crown, 0, 0.26 * half + 0.45 * stray, mixRgb(brown, COAT.bell, 0.35));
    const tip = corner(end, 0, stray, mixRgb(brown, tint, 0.8));
    for (const face of [[a, back, tip], [back, b, tip], [a, b, back]] as const) emitFace(builder, face, id, PAINTED.FUR, 0.11);
  };
  // Heavy locks break the smooth edge of the hide: a shaggy keel from the throat down the brisket. Each is a folded
  // blade rooted in the coat, hanging its own way.
  const lock = (z: number, column: number, length: number, half: number, way: Triple, seed: number) => {
    const { root, out } = hide(z, column);
    const fall = new THREE.Vector3(...way);
    fall.x += 0.1 * Math.sin(seed * 2.3);
    fall.normalize();
    out.addScaledVector(fall, -out.dot(fall)).normalize();
    const across = new THREE.Vector3().crossVectors(fall, out);
    const brown = paintBody({ point: root.toArray(), normal: out.toArray(), along: 0, around: 0 });
    const corner = (down: number, over: number, lift: number): Corner => {
      const at = root
        .clone()
        .addScaledVector(fall, down * length)
        .addScaledVector(across, over * half)
        .addScaledVector(out, lift * half);
      const colour = mixRgb(brown, seed % 2 ? COAT.bell : COAT.russet, 0.4 * down);
      return { at, normal: out.clone().addScaledVector(across, 0.7 * over).normalize(), colour: scaleRgb(colour, 1 - 0.16 * Math.abs(over)), tex: coatFrame(at.toArray()) };
    };
    const [a, b, c] = [corner(-0.3, -1, -0.5), corner(-0.3, 0, -0.1), corner(-0.3, 1, -0.5)];
    const [d, e, f] = [corner(0.45, -0.85, -0.05), corner(0.45, 0, 0.4), corner(0.45, 0.85, -0.05)];
    const tip = corner(1, 0.2 * Math.sin(seed * 1.7), 0.1);
    for (const face of [[a, b, d], [b, e, d], [b, c, e], [c, f, e], [d, e, tip], [e, f, tip]] as const) emitFace(builder, face, id, PAINTED.FUR, 0.11);
  };
  bindSkin(builder, coatWeights, () => {
    // The mane lies back over the neck and the hump in ragged tufts, longest where it goes over the withers and lost in the coat behind them, and hangs thinner along the belly.
    for (let k = 0; k < 31; k++) {
      const [wild, stray] = [hash01(k, 71), hash01(k, 72)];
      const z = -1.05 + 0.0315 * k + 0.02 * wild;
      const crest = ease(-1.05, -0.8, z) * ease(0.05, -0.25, z);
      tuft(z, 4 + (k % 2 ? 1 : -1) * (0.06 + 0.55 * wild * wild), 0.13 + 0.09 * crest + 0.07 * stray, 0.026 + 0.018 * wild, 0.006 - 0.02 * ease(-0.3, -0.12, z) + 0.036 * crest * stray * stray, k % 4 ? COAT.bell : COAT.face, k + 2);
    }
    for (let k = 0; k < 14; k++) {
      const [wild, stray] = [hash01(k, 73), hash01(k, 74)];
      tuft(-0.38 + 0.066 * k + 0.03 * wild, 12 + (k % 2 ? 0.62 : -0.62) * wild, 0.13 + 0.07 * stray, 0.028 + 0.016 * wild, 0.006 + 0.026 * stray * stray, k % 3 ? COAT.belly : COAT.body, k + 3);
    }
    // The keel's locks shorten and lie back towards the forelegs, so none hangs between them from the front.
    for (let k = 2; k < 4; k++) lock(-1.03 + 0.07 * k, 12 + 0.25 * Math.sin(3 * k), [0.17, 0.155, 0.125, 0.095][k], 0.05 - 0.002 * k, [0, -1, 1.25 + 0.35 * k], k + 1);
    drawMuzzle();
    draw(lips, frontStart);
    draw(frontStart, rearStart + 4, 0, 9);
    for (const i of [frontStart, rearStart]) {
      draw(i, i + 4, 11, 13);
      draw(i, i + 4, 15, 16);
    }
    draw(frontStart + 4, rearStart, 9, 16);
    draw(rearStart + 4, points.length - 1);
  });
  return (side: number, front: boolean): LegSocket => {
    const i = front ? frontStart : rearStart;
    const rim = <T>(data: T[][]) => [...RIM, RIM[0]].map(([u, v]) => data[i + u][side > 0 ? v : 24 - v]);
    return { points: rim(points), normals: rim(normals), colours: rim(colours) };
  };
}

/** Which joint of the back carries the hide so far behind its middle. */
const loin = (z: number): string => (z < -0.12 ? 'body' : z < 0.06 ? 'loin' : z < 0.24 ? 'croup' : 'hips');
function coatWeights(x: number, y: number, z: number): [string, string, number] {
  // The underside of the neck compresses against the brisket in
  // a deep drink. Ease into the neck joint from below as well as
  // from behind, so the throat does not fold back inside the chest.
  // The blade slides under the hide over the ribs, and takes the coat of the shoulder with it: less and less up towards the withers.
  const blade = ease(1.66, 1, y) * ease(-0.88, -0.7, z) * ease(-0.24, -0.46, z) * ease(0.1, 0.24, Math.abs(x));
  if (y >= 1.36 && blade > 0.75 * ease(-0.49, -1, z)) return ['body', 'thighF' + (x < 0 ? 'L' : 'R'), blade];
  if (y >= 1.36 || z < -0.88 || Math.abs(z) < 0.31) {
    // The brisket in front of the foreleg stays with the chest.
    const throat = Math.max(ease(1.09, 1.58, y), ease(-1.01, -1.165, z)) * (1 - ease(1.4, 1.16, y) * ease(-0.985, -0.87, z) * ease(0.04, 0.2, Math.abs(x)));
    if (z <= -1 && throat === 1) return ['neck', 'head', ease(-1, -1.22, z)];
    if (z > -0.3) return [loin(z), 'neck', 0];
    return ['body', 'neck', ease(-0.49, -1, z) * throat];
  }
  const suffix = (z < 0 ? 'F' : 'R') + (x < 0 ? 'L' : 'R');
  // At full reach the shin and the level hoof rotate apart. Carry
  // the hair at the coronet on the hoof and blend through the pastern.
  if (y < 0.302) return ['shin' + suffix, 'foot' + suffix, ease(0.302, 0.087, y)];
  if (y > 0.88) {
    // The hide slides over the shoulder and the hip, and is left behind on the belly and the flank. Below the elbow and the stifle it is all leg.
    const near = ease(0.38, 0.2, Math.abs(z - (z < 0 ? -0.62 : 0.78)));
    return [z < 0 ? 'body' : loin(z), 'thigh' + suffix, Math.max(ease(1.02, 0.94, y), z < 0 ? blade : 0, ease(1.36, 1, y) * near) * ease(0.04, 0.14, Math.abs(x))];
  }
  // A knee bends round its flat front and folds in a crease behind. The point of the hock goes with the bone below it.
  const { front, rear } = LIMBS[z < 0 ? 0 : 1];
  const back = Math.min(1, Math.max(0, (z - front(y)) / (rear(y) - front(y))));
  const [middle, half] = z < 0 ? [0.638, 0.118 - 0.035 * back] : [0.642 + 0.115 * back, 0.135 - 0.015 * back];
  // The joint itself turns half as far as the bone below it, and the hide over it goes with the joint: it stays round however it is bent.
  return y > middle ? ['knee' + suffix, 'thigh' + suffix, ease(middle, middle + half, y)] : ['knee' + suffix, 'shin' + suffix, ease(middle, middle - half, y)];
}

function legSurface(builder: Builder, id: number, socket: LegSocket, side: number, front: boolean): void {
  const rows = front ? FORE_ROWS : HIND_ROWS;
  const points = FOLD_ROWS.map((t) => foldRow(socket.points, front, side, t));
  points.push(...rows.map((height) => socket.points.map((_, k) => limbSkin(front, side, height, k))));
  points.unshift(socket.points);
  const normals = gridNormals(points, true);
  for (const row of normals) for (const n of row) if (side > 0) n.negate();
  normals[0] = socket.normals;
  const paint = paintLeg(front ? 0.7 : 0.76, front);
  const colours = points.map((row, i) =>
    i === 0
      ? socket.colours
      : row.map((p, j) => paint({ point: p.toArray(), normal: normals[i][j].toArray(), along: i / (points.length - 1), around: j / 12 })),
  );
  // The hair runs on out of the coat straight down each column of the leg. Across it the strokes keep the places they have in the coat, and even out
  // further down: counted round from the outside, a third of the way on past the face and the back, and inside the leg back again, twice as fine.
  const lie = socket.points.map((p) => coatFrame(p.toArray()));
  const round = (k: number): number => (Math.PI / 6) * (k > 8 ? k - 12 : k > 4 ? 12 - 2 * k : k);
  const frame = points.map((row, i) =>
    row.map((p, k): [number, number] => {
      const fine = (front ? 0.17 : 0.29) * (0.6 + 0.4 * ease(0.45, 0.9, p.y));
      const across = lie[0][1] + fine * round(k);
      return [lie[k][0] + 1.74 * (socket.points[k].y - p.y), lie[k][1] + (across - lie[k][1]) * ease(0, 1, [0, ...FOLD_ROWS][i] ?? 1)];
    }),
  );
  bindSkin(builder, coatWeights, () => emitGrid(builder, points, normals, colours, frame, id, PAINTED.FUR, 0.11, side > 0));
}

// --- The head --------------------------------------------------------------------------------------------------------

// The lower jaw is part of the skin. A soft groove rolls back
// from the hanging lip and fades into the cheek.
function mouth(z: number): number {
  return ease(-1.751, -1.647, z) * ease(-1.361, -1.484, z);
}

function paintHead(spot: Spot): Rgb {
  const [x, y, z] = spot.point;
  const up = spot.normal[1];
  // warm face round the eye, the brow darker
  let colour = mixRgb(COAT.brow, COAT.face, ease(-1.1, -1.3, z) * Math.abs(spot.normal[0]));
  colour = mixRgb(colour, COAT.brow, ease(0.3, 0.8, up) * ease(-1.35, -1.5, z) * 0.7);
  // A pale eye socket, a warmer streak across the cheek, then a
  // brown velvet muzzle. The last dark crescent is the mouth.
  const socket = Math.hypot((y - 1.845) * 12, (z + 1.27) * 8);
  colour = mixRgb(colour, COAT.legPale, 0.35 * ease(1.5, 0.3, socket));
  colour = mixRgb(colour, COAT.copper, 0.52 * ease(1.1, 0.33, socket));
  colour = mixRgb(colour, COAT.hump, ease(0.71, 0, socket));
  const cheekbone = y - 1.754 - 0.66 * (z + 1.314);
  const mask = ease(-1.59, -1.401, z) * ease(-1.09, -1.233, z) * Math.abs(spot.normal[0]);
  colour = mixRgb(colour, COAT.bell, 0.91 * mask * ease(0.103, 0, Math.abs(cheekbone + 0.041)));
  colour = mixRgb(colour, COAT.lip, 0.63 * mask * ease(0.091, 0, Math.abs(cheekbone - 0.036)));
  const nose = ease(-1.45, -1.7, z);
  const wide = Math.abs(x);
  colour = mixRgb(colour, MUZZLE.velvet, 0.9 * nose);
  const cheek = ease(0.147, 0, Math.abs(y - 1.64 - 0.66 * (z + 1.49)));
  colour = mixRgb(colour, COAT.copper, 0.36 * cheek * ease(-1.71, -1.52, z) * Math.abs(spot.normal[0]));
  colour = mixRgb(colour, COAT.neck, ease(-1.2, -1.05, z) * 0.6);
  colour = mixRgb(colour, COAT.bell, ease(-1.58, -1.27, z) * ease(-0.23, -0.87, up) * 0.67);
  const lower = ease(-1.737, -1.603, z) * ease(-1.324, -1.476, z);
  const chin = ease(1.51, 1.369, y - 0.52 * (z + 1.584));
  colour = mixRgb(colour, COAT.lip, 0.91 * lower * chin);
  const groove = ease(0.12, 0, Math.abs(Math.sin(spot.around * 2 * Math.PI) + Math.SQRT1_2));
  colour = mixRgb(colour, COAT.bell, 0.8 * groove * mouth(z) * ease(-1.45, -1.6, z));
  // The muzzle is told in a few large planes: the sky on the flat of the bridge, half tone down each side of it, the broad lip pale again and
  // paler along its hem, and the shade it hangs over. From the corners of the mouth forward `paintMuzzle` takes over.
  const side = Math.abs(spot.normal[0]);
  const ridge = ease(-1.3, -1.62, z) * ease(0.05, 0.85, up) * ease(0.125, 0.01, wide);
  colour = mixRgb(colour, MUZZLE.sky, 0.62 * ridge);
  colour = mixRgb(colour, MUZZLE.shade, 0.4 * ease(-1.36, -1.68, z) * ease(0.1, 0.95, side) * ease(1.45, 1.62, y) * ease(0.85, 0.05, up));
  // Behind the corner of the lip the cheek is hollow.
  colour = mixRgb(colour, MUZZLE.shade, 0.6 * side * ease(1, 0.15, Math.hypot((y - 1.585 - 0.5 * (z + 1.5)) / 0.075, (z + 1.5) / 0.15)));
  const lip = ease(-1.6, -1.72, z) * ease(1.505, 1.455, y) * ease(-0.62, -0.3, up);
  colour = mixRgb(colour, MUZZLE.lip, 0.55 * lip);
  colour = mixRgb(colour, MUZZLE.hem, 0.7 * lip * ease(1.42, 1.375, y));
  colour = mixRgb(colour, MUZZLE.shade, 0.85 * ease(-1.6, -1.7, z) * ease(-0.45, -0.85, up));
  // The nostril lies in half tone.
  colour = mixRgb(colour, MUZZLE.shade, 0.32 * side * ease(1, 0.2, Math.hypot((y - 1.54) / 0.1, (z + 1.77) / 0.1)));
  return wander(colour, [x, y, z], 4.2, 0.18, 41);
}

/** The rows of the face as the hide is drawn through them. */
const FACE = easeRings(BARREL.slice(0, 13).map(([z, rx, top, bottom, centre]) => ({ at: [0, centre, z], rx, ry: top - centre, lift: centre - bottom })), 2);

/** Follow the face in profile as the muzzle rolls away under the nostril. */
function cheekWidth(y: number, z: number): number {
  const i = Math.max(1, FACE.findIndex(({ at }) => at[2] >= z));
  const [a, b] = [FACE[i - 1], FACE[i]];
  const share = Math.min(1, Math.max(0, (z - a.at[2]) / (b.at[2] - a.at[2])));
  const field = (get: (ring: (typeof FACE)[number]) => number) => get(a) + (get(b) - get(a)) * share;
  const centre = field(({ at }) => at[1]);
  const height = (y - centre) / Math.max(1e-6, field(({ ry, lift }) => (y > centre ? ry : lift!)));
  return z < a.at[2] ? 0 : field(({ rx }) => rx) * lipWidth(z, height) * Math.sqrt(Math.max(0, 1 - height * height));
}

/**
 * The muzzle in rings from the end of the nose back to the corners of the mouth, each leaning back at its sides: over the top of it, at its
 * widest and under it. In front of the mouth the rings run down over the hanging lip; behind it they are the lower lip and the chin.
 */
const SNOUT: readonly (readonly [top: number, topZ: number, half: number, height: number, sideZ: number, foot: number, footZ: number])[] = [
  [1.476, -1.842, 0, 1.476, -1.842, 1.476, -1.842],
  [1.514, -1.838, 0.038, 1.468, -1.837, 1.436, -1.842],
  [1.555, -1.827, 0.075, 1.457, -1.82, 1.397, -1.834],
  [1.596, -1.809, 0.107, 1.444, -1.793, 1.363, -1.815],
  [1.632, -1.786, 0.13, 1.434, -1.758, 1.337, -1.785],
  [1.661, -1.76, 0.142, 1.431, -1.72, 1.322, -1.746],
  [1.684, -1.734, 0.143, 1.441, -1.69, 1.323, -1.726],
  [1.702, -1.71, 0.138, 1.464, -1.676, 1.32, -1.71],
  [1.715, -1.688, 0.132, 1.497, -1.664, 1.321, -1.69],
  [1.726, -1.667, 0.126, 1.533, -1.655, 1.329, -1.666],
];
/** The rings that make the inside of the mouth and the edge of the lower lip: behind them is chin. */
const TUCK = 6;
/** The line of the mouth, from under the hanging lip back to its corner: half the way across, how high and how far back. */
const MOUTH: readonly Triple[] = [[0.114, 1.376, -1.716], [0.117, 1.383, -1.7], [0.107, 1.39, -1.682], [0.095, 1.398, -1.663]];

/** The muzzle's skin, twice as many columns round as the coat, from the end of the nose to the coat's own row at the corners of the mouth. */
function muzzleSkin(join: readonly THREE.Vector3[]): THREE.Vector3[][] {
  const last = join.length - 1;
  const rim = Array.from({ length: 2 * last + 1 }, (_, k) => join[k >> 1].clone().add(join[(k + 1) >> 1]).multiplyScalar(0.5));
  const [top, foot] = [join[last / 4].y, join[(3 * last) / 4].y];
  const [wide, middle] = [join[0].x, join[0].y];
  const rows = SNOUT.map(([over, overZ, half, height, sideZ, under, underZ], i) =>
    rim.map((corner, k) => {
      const a = (Math.PI * k) / last;
      // The shape of the ring, easing into that of the coat.
      const own = ease(TUCK - 1, SNOUT.length, i);
      // The lip is as broad below as a loaf is, fuller than round.
      const full = (v: number): number => (i < TUCK && Math.sin(a) < 0 ? Math.sign(v) * Math.abs(v) ** 0.88 : v);
      const across = THREE.MathUtils.lerp(full(Math.cos(a)), corner.x / wide, own);
      const up = THREE.MathUtils.lerp(full(Math.sin(a)), (corner.y - middle) / (corner.y > middle ? top - middle : middle - foot), own);
      const share = Math.sin(a) ** 2;
      // How far round from the corner of the mouth to the middle of the lip.
      const inner = 1 - Math.abs(k - 1.5 * last) / (last / 4);
      const [x, y, z] = MOUTH[Math.max(0, i - TUCK)];
      if (i < TUCK || inner < 0) {
        // Behind the hanging lip its lower edge runs back along the line of the mouth, a finger's breadth over it.
        const [low, lowZ] = i < TUCK ? [under, underZ] : [height + (height - y) / Math.sin(1.25 * Math.PI), 2 * z - sideZ];
        const hang = i < TUCK ? 0 : 0.012 * ease(0.5, 0.05, -inner) * (1 - own);
        return new THREE.Vector3(half * across, height + up * (up > 0 ? over - height : height - low) - hang, sideZ + share * ((up > 0 ? overZ : lowZ) - sideZ));
      }
      const turn = (Math.PI / 2) * inner;
      return new THREE.Vector3(Math.sign(Math.cos(a)) * x * Math.max(0, Math.cos(turn)) ** 0.75 || 0, y + (under - y) * Math.sin(turn), z + (underZ - z) * Math.sin(turn));
    }),
  );
  for (const [i, row] of rows.entries()) {
    for (const p of row) {
      if (!i || i >= TUCK) continue;
      const wideOf = Math.abs(p.x);
      // The two lobes of the lip hang a little below the dimple between them. It is gone half way up to the nostrils.
      const dimple = ease(0.03, 0, wideOf) * ease(1.435, 1.375, p.y);
      const lobe = ease(0.045, 0, Math.abs(wideOf - 0.048)) * ease(1.42, 1.36, p.y);
      p.y += 0.01 * dimple - 0.006 * lobe;
      p.z += 0.007 * dimple - 0.003 * lobe;
      // Each nostril opens on a swelling of its own.
      const mound = ease(0.062, 0, Math.hypot(wideOf - 0.082, 0.85 * (p.y - 1.55)));
      p.x += 0.008 * mound * Math.sign(p.x);
      p.z -= 0.002 * mound;
    }
  }
  return [...rows, rim];
}

/** The muzzle is told in a few large planes: lit on top, half tone down its sides, warm again where the lip rolls under, over a plain dark mouth. */
function paintMuzzle(spot: Spot, ring: number, column: number): Rgb {
  const [x, y, z] = spot.point;
  const [side, up] = [Math.abs(spot.normal[0]), spot.normal[1]];
  const wide = Math.abs(x);
  let colour = MUZZLE.velvet;
  colour = mixRgb(colour, MUZZLE.sky, 0.72 * ease(0.1, 0.8, up) * ease(0.11, 0.03, wide));
  colour = mixRgb(colour, MUZZLE.shade, 0.34 * ease(0.45, 0.95, side) * ease(1.41, 1.5, y));
  // The broad lip comes forward into the light, warm along its hem.
  const lip = ease(1.5, 1.42, y) * ease(-1.62, -1.78, z);
  colour = mixRgb(colour, MUZZLE.lip, 0.6 * lip);
  colour = mixRgb(colour, MUZZLE.hem, 0.5 * lip * ease(1.41, 1.37, y) * ease(-1, -0.6, up));
  colour = mixRgb(colour, MUZZLE.shade, 0.24 * ease(0.035, 0, wide) * ease(1.43, 1.37, y));
  // A small bare patch between the nostrils, soft at its edge.
  colour = mixRgb(colour, MUZZLE.bare, 0.48 * ease(1.3, 0.2, Math.hypot(x / 0.036, (y - 1.505) / 0.034)));
  // Round the nostril the hide falls into half tone, more below it than above.
  colour = mixRgb(colour, MUZZLE.shade, 0.42 * ease(1, 0.25, Math.hypot((wide - 0.088) / 0.05, (y - 1.522) / 0.045)));
  if (ring >= TUCK) {
    const inner = 1 - Math.abs(column - 24) / 4;
    if (inner >= 0) {
      const chin = mixRgb(MUZZLE.lip, MUZZLE.shade, 0.25 + 0.5 * ease(-0.5, -0.95, up));
      colour = ring === TUCK ? mixRgb(mixRgb(MUZZLE.mouth, MUZZLE.shade, 0.7), chin, ease(-0.05, 0.4, inner)) : mixRgb(mixRgb(MUZZLE.mouth, MUZZLE.shade, 0.7), chin, ease(-0.1, ring === TUCK + 1 ? 0.3 : 0.15, inner));
    }
  }
  return wander(colour, [x, y, z], 4.2, 0.12, 41);
}

/** A nostril, from the hide round it over its raised wing into the hollow: how large the ring, how far it stands off the hide. */
const NOSTRIL: readonly (readonly [number, number])[] = [[1.55, 0.001], [1.22, 0.003], [1, 0.0048], [0.8, 0.0035], [0, 0.0065]];

/** A great teardrop on the swelling of the muzzle, open forward and out: round and low before, its tail curling up and back under a lit wing. */
function nostril(builder: Builder, side: number, id: number, skin: readonly THREE.Vector3[][]): void {
  // The hide on this side, in the triangles it is drawn in.
  const faces: THREE.Triangle[] = [];
  for (let i = 0; i < TUCK + 2; i++) {
    for (let k = 0; k < skin[i].length - 1; k++) {
      const [a, b, c, d] = [skin[i][k], skin[i][k + 1], skin[i + 1][k], skin[i + 1][k + 1]];
      if (side * (a.x + d.x) > -0.01 && a.y > 1.4 && c.y > 1.4) faces.push(new THREE.Triangle(a, b, d), new THREE.Triangle(a, d, c), new THREE.Triangle(a, b, c), new THREE.Triangle(b, d, c));
    }
  }
  const ray = new THREE.Ray();
  /** The outermost of the hide along a line through a place, looking out. */
  const onto = (p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
    ray.set(p.clone().addScaledVector(out, 0.2), out.clone().negate());
    let best: THREE.Vector3 | undefined;
    for (const { a, b, c } of faces) {
      const hit = ray.intersectTriangle(a, b, c, false, new THREE.Vector3());
      if (hit && (!best || hit.distanceToSquared(ray.origin) < best.distanceToSquared(ray.origin))) best = hit;
    }
    return best ?? p.clone();
  };
  const out = new THREE.Vector3(side * 0.58, 0.16, -0.8).normalize();
  const at = onto(new THREE.Vector3(side * 0.087, 1.546, -1.79), out);
  const back = new THREE.Vector3(side * 0.62, 0.62, 0.48).projectOnPlane(out).normalize();
  const over = new THREE.Vector3().crossVectors(back, out).normalize();
  if (over.y < 0) over.negate();
  /** How far a corner lies along the wing: the upper, outer part of the rim. */
  const wing = (i: number): number => {
    const a = ((i % 14) * Math.PI) / 7;
    return ease(0.05, 0.8, Math.sin(a)) * ease(-0.8, 0.1, Math.cos(a));
  };
  const points = NOSTRIL.map(([r, lift], j) =>
    Array.from({ length: 15 }, (_, i) => {
      const a = ((i % 14) * Math.PI) / 7;
      const [u, v] = [r * Math.cos(a), r * Math.sin(a)];
      const p = at.clone().addScaledVector(back, 0.052 * u + 0.01).addScaledVector(over, 0.033 * v * (1 - 0.72 * ease(-0.3, 1, u)) + 0.017 * Math.max(0, u) ** 2);
      return onto(p, out).addScaledVector(out, lift * (j === 2 ? 0.5 + wing(i) : 1));
    }),
  );
  const normals = gridNormals(points, true);
  for (const row of normals) for (const n of row) if (n.dot(out) < 0) n.negate();
  // Its foot runs out into the light of the hide round it; inside, the hollow looks down and out of the light.
  const recess = out.clone().add(new THREE.Vector3(0, -0.6, 0)).normalize();
  for (const n of normals[4]) n.copy(recess);
  const deep = rgb('#17100f');
  const colours = points.map((row, j) =>
    row.map((p, i) => {
      const above = wing(i);
      const a = ((i % 14) * Math.PI) / 7;
      const hide = paintMuzzle({ point: p.toArray(), normal: normals[j][i].toArray(), along: 0, around: 0.1 }, 3, 0);
      if (j === 0) return hide;
      // The wing catches the light along its crest. Under the hole the hide turns away from it.
      if (j === 1) return mixRgb(mixRgb(hide, MUZZLE.sky, 0.5 * above), MUZZLE.shade, 0.35 * ease(0.2, -0.8, Math.sin(a)));
      if (j === 2) return mixRgb(mixRgb(MUZZLE.shade, MUZZLE.velvet, 0.45), MUZZLE.hem, 0.6 * above);
      // The hollow is deepest close under the wing and fades out over its floor.
      const floor = ease(0.5, -0.9, Math.sin(a) + 0.5 * Math.cos(a));
      return mixRgb(deep, MUZZLE.shade, j === 3 ? 0.2 + 0.7 * floor : 0.12);
    }),
  );
  const frame = points.map((row) => row.map((p) => coatFrame(p.toArray())));
  emitGrid(builder, points, normals, colours, frame, id, PAINTED.FUR, 0.11, side < 0);
}

/** The orbital fold, eyelids and cornea all follow the cheek. The upper
 * lid shades the eye, leaving a slim amber crescent below the pupil. */
function eye(builder: Builder, side: number, id: number): void {
  const rings = [
    [1, -0.009],
    [0.79, 0.004],
    [0.62, 0.01],
    [0.51, 0.007],
    [0.412, 0.012],
    [0.302, 0.014],
    [0, 0.015],
  ];
  const points = rings.map(([r, offset], j) =>
    Array.from({ length: 13 }, (_, i) => {
      const a = ((i % 12) * Math.PI) / 6;
      const u = r * Math.cos(a);
      const v = r * Math.sin(a);
      const z = -1.285 + 0.083 * u;
      const brow = j < 3 ? Math.max(0, v) : 0;
      // The long inner corner dips towards the nose, while
      // the upper lid lies just over the horizontal pupil.
      const corner = ease(0.064, -0.57, u);
      const opening = v * (j > 4 ? 0.032 : 0.052) * (1 - 0.58 * Math.abs(u));
      const y = 1.836 + opening + 0.011 * u - 0.006 * corner + 0.019 * brow;
      return new THREE.Vector3(side * (cheekWidth(y, z) + offset + 0.009 * brow), y, z);
    }),
  );
  const normals = gridNormals(points, true);
  for (const [j, row] of normals.entries()) {
    for (const [i, n] of row.entries()) {
      if (side < 0) n.negate();
      if (j < 2) {
        // Roll the outer socket into the cheek, keeping the hard
        // crease between the lid and wet eye.
        const { y, z } = points[j][i];
        const slope = (a: number, b: number) =>
          (cheekWidth(y - a, z - b) - cheekWidth(y + a, z + b)) / 0.01;
        const cheek = new THREE.Vector3(side, slope(0.005, 0), slope(0, 0.005)).normalize();
        n.lerp(cheek, j === 0 ? 0.9 : 0.51).normalize();
      }
    }
  }
  const dark = rgb('#151116');
  const iris = rgb('#8e532b');
  const sky = rgb('#555567');
  const colours = points.map((row, j) =>
    row.map((p) => {
      const above = ease(1.819, 1.851, p.y);
      if (j === 0) return mixRgb(COAT.face, COAT.brow, 0.4 * above);
      if (j === 1) return mixRgb(COAT.face, COAT.lip, 0.32 - 0.21 * above);
      if (j === 2) return mixRgb(COAT.muzzle, COAT.bell, above);
      if (j === 4) return mixRgb(iris, dark, 0.99 * above);
      if (j === 5) return mixRgb(dark, sky, 0.7 * above);
      return dark;
    }),
  );
  const frame = points.map((row) => row.map((p) => coatFrame(p.toArray())));
  emitGrid(builder, points, normals, colours, frame, id, PAINTED.FUR, 0.11, side < 0);
  // A tiny reflected patch of sky on the wet eye.
  oval(
    builder,
    [side * 0.154, 1.843, -1.295],
    [0.0039, 0.0036, 0.0063],
    '#fff4d5',
    { id: THIN, kind: KIND.PLAIN, flat: true, glow: 0.72 },
    3,
  );
}

/** An ear from its foot in the crest to its tip: how far along, half its width, how deep the leaf is rolled. */
const EAR: readonly (readonly [number, number, number])[] = [
  [0, 0.03, 0.029],
  [0.14, 0.05, 0.042],
  [0.28, 0.069, 0.046],
  [0.43, 0.078, 0.043],
  [0.58, 0.072, 0.035],
  [0.73, 0.055, 0.025],
  [0.88, 0.029, 0.013],
  [1, 0, 0],
];

/** An ear: a leaf rolled into a tube at its foot that opens into a cup looking forward, dark outside, long pale hair lying across the hollow. */
function ear(builder: Builder, side: number, id: number): void {
  const count = 10;
  // Out to the side and back, under the beam of the antler: nothing stands before it from any side.
  const foot = new THREE.Vector3(side * 0.1, 1.87, -1.075);
  const spine = new THREE.Vector3(side * 0.46, 1.868, -0.925).sub(foot);
  const length = spine.length();
  // The way the cup looks, square to the ear, and the way across it.
  const looks = new THREE.Vector3(side * 0.36, 0, -1).projectOnPlane(spine).normalize();
  const across = new THREE.Vector3().crossVectors(spine, looks).normalize();
  const inside = (j: number): boolean => j > count / 2 && j < count;
  const points = EAR.map(([t, wide, deep]) => {
    // It bows back a little, and the tip comes forward again. Shut at the foot, the front of the roll falls in to line the cup.
    const middle = foot.clone().addScaledVector(spine, t).addScaledVector(looks, 0.02 * Math.cos(Math.PI * t) - 0.012);
    const open = ease(0.03, 0.3, t);
    return Array.from({ length: count + 1 }, (_, j) => {
      const angle = ((j % count) * 2 * Math.PI) / count;
      const back = Math.sin(angle);
      const roll = back >= 0 ? back : back * (0.7 - 1.42 * open);
      return middle.clone().addScaledVector(across, wide * Math.cos(angle)).addScaledVector(looks, -deep * roll);
    });
  });
  const rims = points.map((row) => row[0].clone().lerp(row[count / 2], 0.5));
  const colours = points.map((row, i) =>
    row.map((p, j) => {
      const [t] = EAR[i];
      const angle = ((j % count) * 2 * Math.PI) / count;
      if (inside(j)) {
        const deep = -Math.sin(angle);
        const pale = mixRgb(COAT.lip, COAT.velvet, 0.62 * ease(0.62, 1, deep) + 0.2 * ease(0.6, 0.95, t));
        return wander(mixRgb(COAT.bell, pale, ease(0.16, 0.46, t) * (1 - 0.3 * ease(0.8, 1, t))), p.toArray(), 9, 0.15, 61);
      }
      const back = mixRgb(COAT.back, mixRgb(COAT.face, COAT.legPaleCool, 0.24), 0.9 * ease(0.06, 0.4, t) * ease(1.02, 0.8, t));
      const rim = j % (count / 2) === 0;
      return wander(rim ? mixRgb(COAT.bell, COAT.lip, 0.5 * ease(0.15, 0.5, t)) : back, p.toArray(), 9, 0.17, 61);
    }),
  );
  // The hair runs up the ear and closes in with its edges towards the foot and the tip.
  const frame = points.map((row, i) =>
    row.map((p, j): [number, number] => {
      const wide = Math.max(0.02, EAR[i][1]);
      const off = p.clone().sub(rims[i]).dot(across) / wide;
      return [length * EAR[i][0] + (inside(j) ? 0.05 * Math.abs(off) : 0), 0.066 * off + (inside(j) ? 0.31 : 0)];
    }),
  );
  // The back of the leaf and its hollow, each with a light of its own up to the rim.
  for (const from of [0, count / 2]) {
    const cut = <T>(rows: T[][]): T[][] => rows.map((row) => row.slice(from, from + count / 2 + 1));
    const half = cut(points);
    const normals = gridNormals(half, false);
    if (normals[3][2].dot(looks) > 0 !== from > 0) for (const row of normals) for (const n of row) n.negate();
    for (const n of normals[normals.length - 1]) n.copy(looks).multiplyScalar(from ? 1 : -1);
    emitGrid(builder, half, normals, cut(colours), cut(frame), id, PAINTED.FUR, 0.61, true);
  }
}

function bellFrame([x, y, z]: Triple): [number, number] {
  // Turn the strokes outwards with the sweep of the fringe.
  const fall = 1.42 - y;
  return [2.34 * fall, 2.59 * (z - 0.88 * fall * fall) + 1.06 * Math.abs(x)];
}

/** The short tail's middle on its way down from the dock, half its width, and how far it stands off the rump. */
const TAIL: readonly (readonly [x: number, y: number, z: number, half: number, off: number])[] = [
  [0, 1.63, 0.966, 0.02, 0.014], [0.001, 1.578, 1.026, 0.036, 0.024], [0.004, 1.522, 1.066, 0.042, 0.026],
  [0.008, 1.47, 1.089, 0.038, 0.023], [0.013, 1.424, 1.1, 0.024, 0.015], [0.017, 1.386, 1.102, 0, 0],
];

/**
 * It lies against the rump in the same coat and the same light, so no line goes round it: only its free end is told, a dark tuft with the
 * shade it throws. Its outside is all there is of it.
 */
function tail(builder: Builder, id: number): void {
  const down = TAIL.map(([, y, z], i) => {
    const [a, b] = [TAIL[Math.max(0, i - 1)], TAIL[Math.min(TAIL.length - 1, i + 1)]];
    const way = Math.hypot(b[1] - a[1], b[2] - a[2]);
    return { y, z, up: (b[2] - a[2]) / way, out: (a[1] - b[1]) / way, long: Math.hypot(y - TAIL[0][1], z - TAIL[0][2]) };
  });
  const points = TAIL.map(([x, , , half, off], i) => [0, 1, 2, 3].map((k) => {
    const turn = (Math.PI * k) / 3;
    // Its edges are sunk in the coat on either side, all but the tuft's.
    const sunk = 0.014 * (1 - Math.sin(turn)) * ease(1, 0.55, i / (TAIL.length - 1));
    const [clear, { y, z, up, out }] = [off * Math.sin(turn) - sunk, down[i]];
    return new THREE.Vector3(x + half * Math.cos(turn), y + clear * up, z + clear * out);
  }));
  const normals = points.map((row) => row.map(({ x, y }) => new THREE.Vector3(3.4 * x, ease(1.4, 1.62, y) * 0.75, 1).normalize()));
  const colours = points.map((row, i) => row.map(({ x, y, z }): Rgb => {
    const along = i / (TAIL.length - 1);
    const own = paintBody({ point: [x, Math.max(y, 1.5), z], normal: [0, 0, 1], along: 0, around: 0 });
    const edge = ease(0.4, 1, Math.abs(x - TAIL[i][0]) / Math.max(0.01, TAIL[i][3]));
    const hung = mixRgb(scaleRgb(own, 1 + 0.16 * ease(0.1, 0.4, along) * (1 - edge)), COAT.bell, ease(0.35, 0.75, along) * 0.42 * edge + 0.55 * ease(0.6, 1, along));
    return wander(hung, [x, y, z], 14, 0.34, 13);
  }));
  const lie = points.map((row, i) => row.map(({ x }): [number, number] => [down[i].long, 1.4 * Math.abs(x - TAIL[i][0])]));
  emitGrid(builder, points, normals, colours, lie, id, PAINTED.FUR, 0.13, true);
}

// --- The moose -------------------------------------------------------------------------------------------------------

export function mooseModel(antlers = true): Model {
  const parts = new Parts();
  // One ink id for the whole coat, so the pen draws its outline and its real creases, not every join of the parts.
  const coat = nextId();
  // Parts are built in order, so the trunk supplies the four leg sockets.
  let socket: ReturnType<typeof coatSurface>;
  parts.add('body', null, [0, 1.35, 0], (builder) => {
    socket = coatSurface(builder, coat);
  });
  // The hips swing and dip on the end of the back: the loin between them and the ribs gives.
  // It gives a joint at a time, as a back does.
  parts.add('loin', 'body', [0, 1.5, 0.0], () => {});
  parts.add('croup', 'loin', [0, 1.5, 0.12], () => {});
  parts.add('hips', 'croup', [0, 1.5, 0.24], (builder) => tail(builder, coat));
  parts.add('neck', 'body', [0, 1.6, -0.78], () => {});
  parts.add('head', 'neck', [0, 1.78, -1.15], (builder) => {
    for (const side of [1, -1]) {
      eye(builder, side, coat);
    }
    if (antlers) for (const side of [1, -1]) antler(builder, side, nextId());
  });
  parts.add('bell', 'head', [0, 1.63, -1.24], (builder) => {
    // The broad throat attachment follows the head. Long locks at
    // the lower end hang freely and take the full swing of the bell.
    bindSkin(builder, (_, y) => ['head', 'bell', ease(1.612, 1.363, y)], () => {
      loft(
        builder,
        [
          { at: [0, 1.63, -1.24], rx: 0.077, ry: 0.129 },
          { at: [0, 1.518, -1.247], rx: 0.07, ry: 0.117 },
          { at: [0, 1.444, -1.251], rx: 0.053, ry: 0.084 },
          { at: [0.004, 1.397, -1.252], rx: 0.045, ry: 0.07 },
          { at: [0.006, 1.35, -1.25], rx: 0.043, ry: 0.064 },
          { at: [0.009, 1.304, -1.242], rx: 0.045, ry: 0.066 },
          { at: [0.007, 1.25, -1.225], rx: 0.041, ry: 0.061 },
          { at: [0.004, 1.202, -1.206], rx: 0.025, ry: 0.036 },
          { at: [0.005, 1.157, -1.192], rx: 0, ry: 0 },
        ],
        (spot) => {
          const a = spot.around * Math.PI * 2;
          const lock = Math.cos(5 * a + 1.5 * spot.along);
          const throat = ease(1.234, 1.527, spot.point[1]);
          const lit = ease(0.2, 0.9, Math.abs(spot.normal[0])) + 0.7 * ease(0.3, 0.9, -spot.normal[2]);
          const brown = mixRgb(mixRgb(COAT.back, COAT.face, 0.3 + 0.12 * throat + 0.1 * (1 + lock)), COAT.copper, 0.3 * lit * ease(1.6, 1.45, spot.point[1]));
          return wander(scaleRgb(mixRgb(brown, COAT.bell, 0.26), 1 + 0.2 * lock), spot.point, 8, 0.31, 45);
        },
        {
          id: coat,
          kind: PAINTED.FUR,
          seed: 0.45,
          steps: 1,
          around: 8,
          caps: false,
          frame: bellFrame,
        },
      );
      // The shaggy outer hair outgrows the thin flap beneath it.
      for (let i = 0; i < 6; i++) {
        const angle = (2 * Math.PI * i) / 6;
        const x = Math.cos(angle);
        const z = Math.sin(angle);
        const length = 0.104 + 0.012 * Math.sin(3.91 * i) + 0.001 * z;
        loft(
          builder,
          [
            { at: [0.006 + x * 0.021, 1.346, -1.245 + z * 0.039], rx: 0.019, ry: 0.023 },
            { at: [0.009 + x * 0.033, 1.273, -1.234 + z * 0.047], rx: 0.019, ry: 0.028 },
            { at: [0.006 + x * 0.029, 1.218, -1.217 + z * 0.042], rx: 0.015, ry: 0.021 },
            { at: [x * 0.024, 1.268 - length, -1.189 + z * 0.029], rx: 0, ry: 0 },
          ],
          ({ along }) => mixRgb(mixRgb(COAT.back, COAT.face, 0.3 + 0.3 * Math.sin(3.81 * i) ** 2), COAT.warm, 0.6 * along),
          { id: coat, kind: PAINTED.FUR, seed: 0.45, steps: 1, around: 3, caps: false, frame: bellFrame },
        );
      }
    });
  });
  // The ears attend to the shore independently.
  for (const side of [-1, 1]) {
    parts.add('ear' + side, 'head', [side * 0.1, 1.93, -1.1], (b) => ear(b, side, coat));
  }
  parts.add('drips', 'head', [0, 1.36, -1.68], (builder) => {
    // Too fine for the pen: inked round, they read as marks on the paper instead of water. Each is two slivers set crosswise.
    for (let drop = 0; drop < 6; drop += 1) {
      const top = new THREE.Vector3(((drop % 3) - 1) * 0.047, 1.33 - (drop % 2) * 0.218 - drop * 0.056, -1.677 + (drop % 2) * 0.039);
      for (const wide of [new THREE.Vector3(0.008, 0, 0), new THREE.Vector3(0, 0, 0.008)]) {
        const corner = (across: number, down: number): Corner => ({
          at: top.clone().addScaledVector(wide, across).setY(top.y - down), normal: new THREE.Vector3(0, 1, 0), colour: rgb(FUR.water), tex: [0, 0],
        });
        emitFace(builder, [corner(0, 0), corner(-1, 0.05), corner(1, 0.05)], THIN, KIND.PLAIN, 0.2, 0.52);
        emitFace(builder, [corner(0, 0.066), corner(-1, 0.05), corner(1, 0.05)], THIN, KIND.PLAIN, 0.2, 0.52);
      }
    }
  });
  // Pondweed trailing from the lips when the head comes up out of the lake: a limp stem with a leaf off each side in turn.
  parts.add('weed', 'head', [0, 1.46, -1.67], (builder) => {
    const strands: [number, number, number, number][] = [[0.112, -1.66, 0.36, 0.05], [-0.108, -1.7, 0.31, -0.04], [0.03, -1.75, 0.2, 0.03]];
    const [wet, pale] = [rgb('#3a5526'), rgb('#86883e')];
    for (const [x, z, length, bow] of strands) {
      const looks = new THREE.Vector3(Math.sign(x), 0.4, -0.3).normalize();
      const stem = (t: number): THREE.Vector3 => new THREE.Vector3(x + 0.3 * bow * Math.sin(5 * t), 1.46 - length * t, z + bow * Math.sin(3.6 * t));
      const blade = (from: number, to: THREE.Vector3, half: number, tint: Rgb): void => {
        const corner = (at: THREE.Vector3, light: number): Corner => ({ at, normal: looks, colour: scaleRgb(tint, light), tex: [0, 0] });
        const wide = new THREE.Vector3(0.6 * Math.sign(x), 0, 0.8).multiplyScalar(half);
        const middle = stem(from).lerp(to, 0.55);
        const [one, two] = [corner(middle.clone().sub(wide), 0.85), corner(middle.clone().add(wide), 1.4)];
        emitFace(builder, [corner(stem(from), 1), one, two], THIN, KIND.PLAIN, 0.2);
        emitFace(builder, [corner(to, 1.1), one, two], THIN, KIND.PLAIN, 0.2);
      };
      for (const [from, to] of [[0, 0.5], [0.4, 1]]) blade(from, stem(to), 0.014, wet);
      const leaves = length > 0.25 ? [0.3, 0.46, 0.62, 0.78, 0.9] : [0.45, 0.75];
      for (const [k, at] of leaves.entries()) {
        const tip = stem(at).add(new THREE.Vector3(0.02 * Math.sign(x), -0.06, k % 2 ? 0.048 : -0.048));
        blade(at, tip, 0.017, mixRgb(wet, pale, 0.2 + 0.7 * at * at));
      }
    }
  });
  const legs: [string, number, boolean][] = [
    ['FR', 1, true],
    ['FL', -1, true],
    ['RR', 1, false],
    ['RL', -1, false],
  ];
  for (const [suffix, side, front] of legs) {
    const { joint, hoof: foot } = joints(side, front);
    parts.add(`thigh${suffix}`, front ? 'body' : 'hips', [side * (front ? 0.245 : 0.25), 1.18, front ? -0.62 : 0.78], (builder) => {
      legSurface(builder, coat, socket(side, front), side, front);
    });
    parts.add(`knee${suffix}`, `thigh${suffix}`, joint, () => {});
    parts.add(`shin${suffix}`, `thigh${suffix}`, joint, (builder) => {
      // A pair of small dewclaws tucked in behind the fetlock.
      bindSkin(builder, (x, _y, z) => coatWeights(x, 0.172, z), () => {
        for (const toe of [-1, 1]) {
          const x = foot[0] + 0.022 * toe;
          const z = limbSkin(front, side, 0.17, 3).z;
          loft(
            builder,
            [
              { at: [x, 0.19, z - 0.018], rx: 0.012, ry: 0.015 },
              { at: [x + toe * 0.004, 0.157, z + 0.001], rx: 0.0165, ry: 0.0155 },
              { at: [x + toe * 0.004, 0.131, z + 0.004], rx: 0.004, ry: 0.004 },
            ],
            ({ along }) => mixRgb(COAT.back, COAT.hoof, along),
            { id: coat, kind: PAINTED.PLUMAGE, seed: 0.31, steps: 1, around: 4, caps: false },
          );
        }
      });
    });
    parts.add(`foot${suffix}`, `shin${suffix}`, foot, (builder) => {
      hoof(builder, foot, nextId());
    });
  }
  ripples(parts, ['FL', 'FR', 'RL', 'RR', 'Head'], [0.06, 0.078], [
    [0, 0.055, '#5a4236'],
    [0.1, 0.058, '#5c4031'],
    [0.22, 0.078, '#5b3826'],
    [0.36, 0.105, '#643a22'],
    [0.56, 0.14, '#6e3f22'],
  ]);
  mirrored(parts, 14, 4, 5);
  const model = markWater(buildModel('moose', 81, parts.specs));
  const ears = new Set([-1, 1].map((side) => parts.specs.findIndex(({ name }) => name === 'ear' + side)));
  // Lofted fur uses just two texture coordinates. Use the third to
  // paint the strength of the long guard hairs, down to velvet on
  // the muzzle and a shorter, finer coat below the knees.
  for (let i = 0; i < model.vertices; i++) {
    if (model.info[4 * i + 2] !== PAINTED.FUR) continue;
    if (ears.has(model.part[i])) {
      model.tex[4 * i + 2] = 0.45;
      continue;
    }
    const y = model.position[3 * i + 1];
    const z = model.position[3 * i + 2];
    // It lies short and close over the haunches, where the hair turns.
    // On the brisket and the front of each thigh the frame is seen end on, and long strokes would lie across the hide.
    const turned = ease(0.45, 0.9, Math.abs(model.normal[3 * i + 2])) * ease(1.8, 1.35, y);
    const length = ease(-1.68, -0.96, z) * ease(0.64, 1.18, y) * (1 - 0.55 * ease(0.5, 0.95, z)) * (1 - 0.8 * turned);
    const strength = 0.24 + 0.4 * ease(-1.1, -0.9, z) * ease(1, 0.7, y) + 0.27 * ease(0.68, 1.082, y) + 0.49 * length;
    // The hair parts along the spine: laid as strongly there it would meet from both sides in a row of arrowheads.
    const parting = ease(0.05, 0.01, Math.abs(model.position[3 * i])) * ease(1.55, 1.7, y) * ease(-1.2, -1, z);
    model.tex[4 * i + 2] = strength * (1 - 0.72 * parting);
  }
  return model;
}

/** 0 to 1 and back over `length` of each beat of `every` seconds, in the beats a seeded coin picks. */
function twitch(time: number, every: number, length: number, seed: number, often: number): number {
  const beat = time / every + 0.37 * seed;
  const into = (beat - Math.floor(beat)) * every;
  return into < length && hash01(Math.floor(beat), seed) < often ? Math.sin((Math.PI * into) / length) ** 2 : 0;
}

/**
 * Standing, feeding with the head under (`feed`), lifting it streaming (`extra`: the drips run while it is over
 * 0, and it shakes its head and chews), walking (`gait`, its hooves on the ground `walk` covers), stepping round (`turn`), looking (`look`, `lift`).
 */
export function poseMoose(pose: Pose, act: Act): void {
  pose.reset();
  const path = pathOf(act);
  walk(pose, act, path);
  const down = act.feed;
  const wet = act.extra;
  // Up from the water it shakes the wet off its head, rack and all, then stands and chews. Startled, it does neither.
  const calm = 1 - act.lift;
  const shake = calm * ease(0.32, 0.06, down) * ease(0.5, 0.86, wet);
  const chew = calm * ease(0.3, 0, down) * ease(0, 0.12, wet) * (1 - shake);
  const swing = (late: number): number => shake * Math.sin(2 * Math.PI * 2.7 * act.t - late);
  const jaw = 2 * Math.PI * 1.2 * act.t;
  // Under the water it tears the weed loose with a pull of the neck, a little to one side.
  const tug = down * twitch(act.t, 2.3, 0.75, 11, 0.8);
  const aside = hash01(Math.floor(act.t / 2.3 + 0.37 * 11), 12) - 0.5;
  // Unless something holds its eye, the bull carries its head level with its back. The rack is heavy: head and neck go down with the shoulders as
  // a foreleg takes the weight, a moment late, and swing up again as they rise over it. The face tips the other way, to keep the eyes steady.
  const bob = act.gait * (1 - 0.7 * path.trot) * rise(path, 0.02);
  const low = (1 - act.lift) * (1 - down);
  // On its way up a bank it stretches its neck out low before it and lets the weight of the rack pull it on.
  const press = heave(act) * (1 - 0.55 * act.lift);
  pose
    .set(
      'neck',
      (BOW.pitch - 1) * down + 0.54 * act.lift + 0.16 * low - 0.42 * press + (0.14 - 0.045 * act.lift + 0.06 * press) * bob + 0.024 * Math.sin(act.t * 0.7) + 0.075 * tug - (act.bank ?? 0),
      act.look * 0.5,
      0.07 * swing(0),
    )
    .move('neck', 0, (0.78 * BOW.pitch + BOW.sink - 0.068) * down, (0.25 * BOW.pitch - 0.095) * down);
  // It feeds with its nose pushed out along the water, not with its face hung plumb: the rack stays up off the brow.
  pose.set(
    'head',
    0.11 * down - 0.39 * act.lift - 0.13 * low + 0.25 * press - 0.085 * act.gait * rise(path, 0.05) + 0.05 * tug + 0.014 * chew * Math.sin(jaw),
    act.look * 0.3,
    Math.sin(act.t * 0.45) * 0.04 + 0.21 * swing(0.7) + 0.3 * aside * tug + 0.017 * chew * Math.cos(jaw),
  );
  // The bell keeps to the jaw as the muzzle points down, short of touching it.
  pose.set(
    'bell',
    (0.9 - 0.4 * down) * down + 0.24 * act.lift + act.gait * (0.089 * rise(path, 0.19) + 0.05 * rise(path, 0.02)),
    0,
    0.045 * act.gait * Math.cos(2 * Math.PI * (path.at - 0.13)) - 0.26 * swing(1.9),
  );
  // Wet and drawn up against the throat while it feeds, clear of the forelegs behind it.
  pose.scale('bell', 1 - 0.24 * down);
  // Its ears say what it minds: out to the sides and drooping at its ease, never the two alike, each on its own errand; both up and round to the front at an alarm; one always
  // left behind to listen while it feeds; back along the neck when it is pressed.
  for (const side of [-1, 1]) {
    const turn = Math.sin(act.t * (1.1 + 0.16 * side) + side * 0.8);
    // A fly, or a sound behind it: one ear flicks out and back.
    const flick = (1 - shake) * (twitch(act.t, 2.9, 0.26, 4 + side, 0.5) + 0.7 * twitch(act.t - 0.27, 2.9, 0.24, 4 + side, 0.5));
    const pressed = path.trot * (1 - 0.6 * act.lift);
    // Walking it carries them half back, and they swing with its step. Alarmed they stand up, and the one on the side it looks to turns toward the sound.
    const step = act.gait * (1 - act.lift) * (1 - pressed);
    const heard = side * (act.look || 1) > 0 ? 1 : 0;
    const forward = (-0.12 + 0.09 * Math.sin(act.t * 0.31 - 1.35 * side) + 0.12 * turn * (1 - shake)) * (1 - act.lift) * (1 - pressed) - 0.12 * shake + (0.04 + 0.2 * heard) * act.lift * (1 - pressed) - 0.42 * pressed - (0.1 - 0.08 * rise(path, 0.1 + 0.06 * side)) * step + (side > 0 ? -0.3 : 0.12 * (1 - act.lift)) * down - 0.42 * flick;
    const up = (-0.21 + 0.17 * Math.sin(act.t * 0.23 - 0.9 * side) + 0.05 * turn) * (1 - act.lift) + (0.25 - 0.07 * heard) * act.lift - 0.04 * down * (1 - act.lift) - 0.05 * act.gait * rise(path, 0.16) - 0.14 * flick;
    // However far back it goes it lies on the hair of the neck, not in it.
    const back = Math.max(forward, -0.24 + 0.1 * down - 0.2 * pressed);
    pose.set('ear' + side, 0.12 * turn * (1 - act.lift) + 0.1 * flick, side * back + 0.07 * act.look, side * up + 0.24 * swing(1.6));
  }
  // Drops run off the muzzle for a few seconds after the head comes up: they fall and start again.
  // The weed hangs plumb whatever the neck does, swings a little, and goes in as the bull chews.
  const pitch = pose.turn[3 * pose.index('neck')] + pose.turn[3 * pose.index('head')];
  pose
    .set('weed', -pitch + 0.09 * Math.sin(act.t * 2.3) + 0.1 * chew * Math.sin(jaw - 0.8), 0, 0.07 * Math.sin(act.t * 1.7) - 0.34 * swing(2))
    .scale('weed', Math.min(1, 2.5 * wet));
  dry(pose);
  pose.scale('drips', wet > 0.01 ? 1 : 0);
  pose.move('drips', 0, -((act.t * 1.9) % 1) * 0.5 * wet, 0);
}
