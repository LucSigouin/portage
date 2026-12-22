/** Portraits on the paddler rig. The cheeks, features and hair turn with the head in every view.
 * Keep the marks on a face in its own ink group, even the glints in the eyes. */
import * as THREE from 'three';
import type { CharacterId } from '../data/cast.ts';
import { KIND } from './b2/detail.js';
import type { Builder, Triple } from './b2/geo.js';
import { PAL } from './b2/palette.js';
import { GOLD, LINEN, SEAM, SIDES, line, loft, oval } from './cast-shapes.ts';

const UMBER = '#4c322b';
const COPPER = '#b64e28';
const SILVER = '#dfd4b9';
const CHESTNUT = '#6c3d2c';
const EYE = '#272332';
const MOUTH = '#712f2b';

interface Portrait {
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  skin: string;
  cheek: string;
  hair: string;
  eye: [spacing: number, lift: number, radius: number];
}

const PORTRAITS: Record<CharacterId, Portrait> = {
  voyageur: { y: .636, z: .017, width: .177, height: .169, depth: .156, skin: PAL.skin, cheek: '#d98465', hair: UMBER, eye: [.063, .006, .022] },
  trapper: { y: .653, z: .018, width: .191, height: .174, depth: .155, skin: '#dc9871', cheek: '#c9694c', hair: CHESTNUT, eye: [.075, .028, .017] },
  angler: { y: .688, z: .02, width: .148, height: .184, depth: .143, skin: '#bf8056', cheek: '#ad593e', hair: SILVER, eye: [.058, .021, .015] },
  scout: { y: .591, z: .036, width: .157, height: .147, depth: .138, skin: '#f1c49a', cheek: '#e78660', hair: COPPER, eye: [.06, .001, .023] },
};

function features(b: Builder, who: CharacterId): number {
  const { y, z, width, height, depth, skin, cheek, hair, eye: [spacing, lift, radius] } = PORTRAITS[who];
  const head = oval(b, skin, [0, y, z], [width, height, depth], undefined, undefined, 22);
  // Follow the face instead of placing the eyes, blush and mouth in a single plane.
  const surface = (x: number, dy: number, offset = 0): Triple =>
    [x, y + dy, z + depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2 - (dy / height) ** 2)) + offset];
  for (const s of SIDES) {
    const x = s * spacing;
    const yaw = s * .36;
    const eye = surface(x, lift);
    const brow = lift + radius + .022 + (s > 0 && who === 'voyageur' ? .011 : 0);
    const inner = who === 'angler' ? -.009 : .001;
    const outer = who === 'trapper' ? -.013 : -.004;
    const thick = who === 'trapper' || who === 'angler';
    if (who === 'voyageur' || who === 'angler') {
      oval(b, skin, [s * width, y - .01, z + .005], [.032, .045, .027], head);
      oval(b, cheek, [s * (width + .007), y - .012, z + .024], [.016, .023, .009], head);
    }
    // Flush brush marks. Use the face's tangent normals so blush never reads as a raised disc.
    const wash = new THREE.BufferGeometry();
    const points: number[] = [], normals: number[] = [];
    const mark = (a: number, size: number) => {
      const px = x * 1.47 + .032 * size * Math.cos(a);
      const dy = lift - .04 + .016 * size * Math.sin(a);
      const spot = surface(px, dy, .0015);
      points.push(...spot);
      const n = new THREE.Vector3(px / (width * width), dy / (height * height), (spot[2] - z) / (depth * depth)).normalize();
      normals.push(n.x, n.y, n.z);
    };
    for (let j = 0; j < 12; j++) {
      mark(0, 0);
      mark(j * Math.PI / 6, 1);
      mark((j + 1) * Math.PI / 6, 1);
    }
    wash.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    wash.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    b.add(wash, cheek, { id: head, flat: true, kind: KIND.PLAIN });
    oval(b, EYE, eye, [radius * .78, radius, .011], head, [0, yaw, 0], 12);
    oval(b, '#fff3d2', [eye[0] - .004, eye[1] + .006, eye[2] + .01], [.0048, .005, .0025], head);
    line(b, hair, [surface(x - s * .025, brow + inner), surface(x, brow + .004), surface(x + s * .024, brow + outer)], thick ? .009 : .0055, head);
    if (who === 'scout') {
      for (const [dx, dy] of [[.01, -.041], [.026, -.034], [.036, -.047]]) {
        oval(b, '#96452b', surface(x + s * dx, dy, .006), [.004, .004, .003], head);
      }
    }
  }
  if (who === 'voyageur' || who === 'scout') {
    const scout = who === 'scout';
    oval(b, cheek, surface(0, -.019), scout ? [.017, .012, .014] : [.026, .02, .024], head, undefined, 10);
    const drop = scout ? -.055 : -.067;
    line(b, MOUTH, [surface(-.033, drop + .009, .002), surface(-.008, drop, .002), surface(.018, drop + .003, .002), surface(.04, drop + .02, .002)], .005, head);
  }
  return head;
}

export function voyageurFace(b: Builder): void {
  features(b, 'voyageur');
  const hair = oval(b, UMBER, [0, .657, -.044], [.186, .156, .136], undefined, undefined, 14);
  // Tousled waves curl out from under the toque on both sides and low on the nape.
  for (const s of SIDES) {
    oval(b, UMBER, [s * .15, .693, .06], [.039, .069, .055], hair, [0, 0, .38 * s]);
    oval(b, UMBER, [s * .157, .654, -.04], [.043, .076, .074], hair, [0, 0, -.26 * s]);
    oval(b, '#64402e', [s * .135, .592, -.073], [.056, .054, .075], hair);
    oval(b, UMBER, [s * .086, .594, -.116], [.07, .07, .058], hair);
  }
  oval(b, UMBER, [-.09, .709, .118], [.083, .029, .032], hair, [.16, -.37, .38], 12);
  oval(b, '#65402f', [-.024, .723, .134], [.065, .023, .028], hair, [0, 0, .4], 10);
}

export function trapperFace(b: Builder): void {
  const head = features(b, 'trapper');
  oval(b, CHESTNUT, [0, .662, -.089], [.189, .124, .093], undefined, undefined, 14);
  const beard = loft(b, CHESTNUT, [
    [.375, .037, .022, .21, .01], [.428, .105, .055, .175], [.502, .165, .111, .115],
    [.56, .19, .115, .075], [.618, .183, .112, .057], [.653, .167, .089, .049],
  ], { kind: KIND.PLAIN });
  oval(b, '#492b29', [0, .562, .193], [.04, .018, .011], beard);
  for (const s of SIDES) {
    oval(b, CHESTNUT, [s * .154, .592, .069], [.047, .111, .074], beard, [0, 0, -.31 * s]);
    oval(b, '#80472d', [s * .1, .489, .178], [.055, .091, .042], beard, [0, 0, -.41 * s], 10);
    oval(b, '#925438', [s * .044, .449, .217], [.034, .069, .023], beard, [0, 0, -.3 * s], 9);
    // Two curled wings meet under a round, wind-burned nose.
    oval(b, '#995735', [s * .063, .604, .178], [.087, .038, .047], beard, [0, .34 * s, -.245 * s], 12);
    oval(b, '#995735', [s * .123, .602, .149], [.045, .023, .03], beard, [0, .5 * s, .54 * s]);
    line(b, '#b7764b', [[s * .026, .615, .224], [s * .064, .62, .215], [s * .103, .61, .193]], .004, beard);
  }
  oval(b, '#c46145', [0, .647, .178], [.048, .037, .045], head, undefined, 14);
  oval(b, '#f6ac73', [-.011, .659, .219], [.012, .005, .003], head);
}

export function anglerFace(b: Builder): void {
  const head = features(b, 'angler');
  const hair = oval(b, '#a79f90', [0, .684, -.061], [.156, .142, .116], undefined, undefined, 14);
  for (const s of SIDES) {
    oval(b, SILVER, [s * .133, .707, .014], [.035, .091, .062], hair, [.12, .1 * s, -.23 * s], 10);
    oval(b, SILVER, [s * .124, .654, -.071], [.045, .079, .064], hair, [.29, 0, -.38 * s], 9);
    oval(b, '#bdb5a2', [s * .08, .618, -.091], [.052, .06, .059], hair);
    // Drooping moustache and a pair of laugh lines.
    oval(b, SILVER, [s * .055, .618, .159], [.073, .031, .037], hair, [0, .35 * s, -.54 * s], 12);
    line(b, '#8e543b', [[s * .083, .7, .136], [s * .092, .696, .131], [s * .099, .697, .124]], .0035, head);
  }
  oval(b, '#d48d64', [0, .672, .161], [.027, .055, .036], head, [-.31, 0, 0], 12);
  oval(b, '#b76146', [0, .645, .189], [.033, .022, .026], head, undefined, 10);
  oval(b, SILVER, [0, .553, .124], [.038, .04, .027], hair);
  line(b, SEAM, [[-.024, .589, .145], [0, .592, .148], [.026, .597, .145]], .0045, head);
}

export function scoutFace(b: Builder): void {
  features(b, 'scout');
  const hair = oval(b, COPPER, [-.064, .695, .132], [.107, .039, .043], undefined, [.15, -.34, .43], 14);
  oval(b, '#d37036', [-.019, .71, .14], [.08, .027, .04], hair, [0, 0, .46], 10);
  oval(b, COPPER, [.091, .701, .119], [.069, .036, .043], hair, [0, .39, -.43], 10);
  for (const s of SIDES) oval(b, COPPER, [s * .14, .618, .084], [.023, .085, .04], hair, [.4, .2 * s, .08 * s]);
  // Plait over one shoulder, bound with a blue ribbon.
  for (let i = 0; i < 7; i++) {
    const s = i % 2 ? -1 : 1;
    oval(b, s > 0 ? COPPER : '#ca5c2a', [.138 + .01 * s, .552 - .029 * i, .092 + Math.min(i, 4) * .016], [.029 - .001 * i, .042, .028], hair, [-.24, 0, -.55 * s]);
  }
  oval(b, COPPER, [.141, .309, .164], [.026, .044, .022], hair, [0, 0, .26]);
  oval(b, '#305359', [.14, .341, .159], [.033, .022, .032], hair);
  oval(b, GOLD, [.14, .344, .187], [.01, .01, .006], hair);
  line(b, LINEN, [[.12, .338, .18], [.138, .331, .19], [.161, .339, .18]], .003, hair);
}
