/** Portage's four playable figures. The same meshes appear in the picker, on shore and aboard.
 * Dress in real metres above the hip, with +z forward. Torso scale sets the shoulders for the
 * existing pose solver. The inverse goes into the drawing so it doesn't scale a second time.
 * Limbs run from -0.5 to 0.5 along y, stretched from the near joint to the far one by setSpan. */
import * as THREE from 'three';
import { isCharacterId } from '../data/cast.ts';
import type { CharacterId } from '../data/cast.ts';
import { GOLD, HIDE, LINEN, SEAM, SIDES, SLATE, loft } from './cast-shapes.ts';
import { drawCoat } from './cast-outfits.ts';
import type { HeadRange } from './cast-outfits.ts';
import { KIND } from './b2/detail.js';
import { Builder, nextId } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import { PAL, inkMaterial } from './b2/palette.js';

/** What a seat wears (`CREW_MARKS`): the colours a figure is dressed in. */
export interface CastOutfit { coat: string; toque: string; legs: string }

/** A character's own clothes, the same in every seat. */
export interface CastCoat { coat: string; legs: string }

/** Palette shared with the crew marks. The coat stays with the character. The hat follows the seat. */
export const CAST_COATS: Readonly<Record<CharacterId, CastCoat>> = {
  voyageur: { coat: PAL.ochre, legs: '#57697b' },
  trapper: { coat: PAL.barrelBlue, legs: PAL.bark },
  angler: { coat: PAL.sageDeep, legs: PAL.iron },
  scout: { coat: PAL.rustLight, legs: '#57697b' },
};

/** What a character wears in a seat: their own coat and trousers, the seat's headgear. */
export function castOutfit(character: CharacterId, seat: CastOutfit): CastOutfit {
  return { ...CAST_COATS[character], toque: seat.toque };
}

/** The meshes of one arm and one leg, as `createPaddler` makes them. */
export interface CastLimbs {
  upper: THREE.Mesh; fore: THREE.Mesh; elbow: THREE.Mesh; mitt: THREE.Mesh;
  thigh: THREE.Mesh; shin: THREE.Mesh; knee: THREE.Mesh; boot: THREE.Mesh;
}

/** A stiff thing a figure carries or wears, as a capsule in the figure's real metres from its hips (the torso's space). */
export interface CastSolid { name: string; from: Triple; to: Triple; radius: number }

export interface CastBuild {
  /** The torso against the paddler's, each way: it carries the shoulders with it. */
  scale: Triple;
  /** The top of the headgear above the hips, metres. The hips stand 0.8 m off the ground. */
  top: number;
  /** Arms and legs against the paddler's thickness. */
  arm: number;
  leg: number;
  /** What sticks out of this one: the things most likely to pass through a hull, a paddle or a crewmate. */
  solids: readonly CastSolid[];
}

/** How each of the four is built. The voyageur's numbers are the paddler's own. */
export const CAST_BUILD: Readonly<Record<CharacterId, CastBuild>> = {
  voyageur: { scale: [1, 1, 1], top: 0.955, arm: 1, leg: 1, solids: [] },
  trapper: {
    scale: [1.07, 1.05, 1.1], top: 0.951, arm: 1.18, leg: 1.12,
    solids: [
      { name: 'bedroll', from: [-0.319, 0.481, -0.236], to: [0.319, 0.519, -0.236], radius: 0.048 },
      { name: 'beard', from: [0, 0.612, 0.085], to: [0, 0.637, 0.085], radius: 0.095 },
      { name: 'fur hat', from: [0, 0.822, 0], to: [0, 0.875, 0], radius: 0.2 },
    ],
  },
  angler: {
    scale: [0.94, 1.1, 0.94], top: 0.991, arm: 0.88, leg: 0.85,
    solids: [
      { name: 'back brim', from: [0, 0.835, -0.05], to: [0, 0.787, -0.225], radius: 0.014 },
      { name: 'back brim, left', from: [0.165, 0.835, -0.05], to: [0.1, 0.795, -0.2], radius: 0.014 },
      { name: 'back brim, right', from: [-0.165, 0.835, -0.05], to: [-0.1, 0.795, -0.2], radius: 0.014 },
      { name: 'creel', from: [0.05, 0.27, -0.142], to: [0.15, 0.27, -0.142], radius: 0.055 },
    ],
  },
  scout: {
    scale: [0.86, 1, 0.88], top: 0.866, arm: 0.86, leg: 0.85,
    solids: [
      { name: 'map case', from: [-0.167, 0.31, -0.19], to: [0.167, 0.37, -0.19], radius: 0.04 },
      { name: 'hood point', from: [0, 0.725, -0.075], to: [0, 0.835, -0.15], radius: 0.035 },
      { name: 'cape, back hem', from: [-0.1, 0.185, -0.19], to: [0.1, 0.185, -0.19], radius: 0.015 },
    ],
  },
};

const KNIT = '#b73727';
const RUBBER = '#34423e';

/** Shaped toes and soles always point forward, even when a calf swings back. */
function boots(b: Builder, who: CharacterId, boot: number): void {
  const trapper = who === 'trapper', tall = who === 'angler';
  const width = trapper ? .078 : who === 'scout' ? .057 : tall ? .061 : .066;
  const length = who === 'scout' ? .097 : .104;
  const leather = tall ? RUBBER : who === 'voyageur' ? '#73422d' : HIDE;
  // Draw in the heel, keep the ball of the foot wide and turn up the toe.
  const toe = { id: boot, sides: 16, kind: KIND.PLAIN, bend(p: THREE.Vector3, _x: number, z: number) {
    p.x *= .93 + .18 * z;
    if (z < 0) p.z *= .88;
    if (p.y > -.042) p.y += .007 * Math.max(0, z) ** 4;
  } };
  loft(b, '#302d32', [[-.05, width, length], [-.042, width * 1.03, length * 1.02], [-.024, width * 1.03, length * 1.02]], toe);
  loft(b, leather, [
    [-.024, width, length], [.009, width, length], [.025, width * .94, length * .94, -.005],
    [.047, width * .87, .073, -.027], [.076, width * .82, .061, -.032],
    [.093, width * .71, .047, -.032], [.105, width * .46, .026, -.032],
  ], { ...toe, kind: tall ? KIND.PLAIN : KIND.LEATHER });
  // The welt shows from the back when the heel lifts.
  loft(b, tall ? '#636c52' : '#e6b76f', [[-.026, width * 1.045, length * 1.032], [-.016, width * 1.03, length * 1.025]], { ...toe, open: true });
  if (!tall) {
    // Reinforced counter below the ankle and two crossed rawhide laces.
    loft(b, '#4c322b', [[-.017, width * .78, .048, -.055], [.025, width * .75, .045, -.055], [.043, width * .65, .038, -.054]], toe);
    for (const s of SIDES) {
      b.beam([s * .032, .034, .069], [-s * .03, .052, .039], .0045, '#e6b76f', { id: boot, flat: true, kind: KIND.PLAIN }, 5);
      b.beam([s * .029, .052, .04], [-s * .027, .067, .021], .004, '#e6b76f', { id: boot, flat: true, kind: KIND.PLAIN }, 5);
    }
  }
}

// Sew the sleeve to the same ring on either side of the bend. Keep the
// pattern in metres all the way from the shoulder to the rolled wrist.
const SIDES_AROUND = 14, BEND_ROWS = 9;
const columns = Array.from({ length: SIDES_AROUND }, (_, i) => {
  const a = 2 * Math.PI * i / SIDES_AROUND;
  return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
});
const sleevePoints = Array.from({ length: SIDES_AROUND * BEND_ROWS }, () => new THREE.Vector3());
const sleeveNormals = sleevePoints.map(() => new THREE.Vector3());
// Two soft rolls above and below the pressure crease.
const ripples = [0, .017, .054, -.028, 0, .058, -.018, .025, 0];
const downArm = new THREE.Vector3(), alongFore = new THREE.Vector3(), turn = new THREE.Quaternion();
const rimA = new THREE.Vector3(), rimB = new THREE.Vector3(), across = new THREE.Vector3(), tangent = new THREE.Vector3();

// loft expands the rings into a triangle list for the ink pass.
const sleeveCorners: number[] = [];
for (let j = 0; j < BEND_ROWS - 1; j++) for (let i = 0; i < SIDES_AROUND; i++) {
  const l = j * SIDES_AROUND + i, r = j * SIDES_AROUND + (i + 1) % SIDES_AROUND;
  sleeveCorners.push(l, r, l + SIDES_AROUND, l + SIDES_AROUND, r, r + SIDES_AROUND);
}

/** Each column follows a cubic curve tangent to both ends of the cut.
 * Shorten its handles inside the elbow so the wool gathers there. */
export function bendSleeve({ upper, fore, elbow }: CastLimbs): void {
  downArm.set(0, 1, 0).applyQuaternion(upper.quaternion);
  alongFore.set(0, 1, 0).applyQuaternion(fore.quaternion);
  // Transport the same seam down the arm without winding it around
  // the forearm when the wrist swings past vertical.
  turn.setFromUnitVectors(downArm, alongFore);
  fore.quaternion.multiplyQuaternions(turn, upper.quaternion);
  const cos = Math.sqrt(Math.max(.001, (1 + downArm.dot(alongFore)) * .5));
  const a = upper.scale.y * .5, b = fore.scale.y * .5;
  const radius = elbow.geometry.getAttribute('aTex').getZ(0);
  for (let i = 0; i < SIDES_AROUND; i++) {
    rimA.copy(columns[i]).applyQuaternion(upper.quaternion);
    rimB.copy(columns[i]).applyQuaternion(fore.quaternion);
    const pull = radius * rimA.dot(alongFore) / (2 * cos);
    // The inside seam cannot run past the intersection of the two
    // offset lines. On the outside the cloth cups the point of the elbow.
    const inset = Math.max(1.2 * pull / cos, 1.33 * pull / (1 + cos));
    const ha = Math.max(.002, 1.2 * a - inset), hb = Math.max(.002, 1.2 * b - inset);
    for (let j = 0; j < BEND_ROWS; j++) {
      const t = j / (BEND_ROWS - 1), u = 1 - t, f = t * t * (3 - 2 * t);
      const roll = ripples[j] * (.74 + .26 * rimA.x) * THREE.MathUtils.clamp(ha / .08, 0, 1);
      sleevePoints[j * SIDES_AROUND + i].lerpVectors(rimA, rimB, f).multiplyScalar(radius * (1 + roll))
        .addScaledVector(downArm, -(1 - f) * a + 3 * t * u * u * ha)
        .addScaledVector(alongFore, f * b - 3 * t * t * u * hb);
    }
    sleeveNormals[i].copy(rimA);
    sleeveNormals[(BEND_ROWS - 1) * SIDES_AROUND + i].copy(rimB);
  }
  for (let j = 1; j < BEND_ROWS - 1; j++) for (let i = 0; i < SIDES_AROUND; i++) {
    const first = j * SIDES_AROUND, v = first + i;
    across.subVectors(sleevePoints[first + (i + 1) % SIDES_AROUND], sleevePoints[first + (i + SIDES_AROUND - 1) % SIDES_AROUND]);
    tangent.subVectors(sleevePoints[v + SIDES_AROUND], sleevePoints[v - SIDES_AROUND]);
    sleeveNormals[v].crossVectors(across, tangent).normalize();
  }
  const p = elbow.geometry.getAttribute('position'), n = elbow.geometry.getAttribute('normal');
  for (let i = 0; i < sleeveCorners.length; i++) {
    const v = sleeveCorners[i], point = sleevePoints[v], normal = sleeveNormals[v];
    p.setXYZ(i, point.x, point.y, point.z);
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  p.needsUpdate = n.needsUpdate = true;
  if (elbow.geometry.boundingBox) elbow.geometry.computeBoundingBox();
}

/** Draw directly into one mesh per animated part. The cuff travels with the forearm and the
 * Angler's coat splits above the knees so that the tails follow the legs when kneeling. */
function limbs(who: CharacterId, outfit: CastOutfit, coat: number, side: number): CastLimbs {
  const { arm, leg } = CAST_BUILD[who];
  const trapper = who === 'trapper', angler = who === 'angler', scout = who === 'scout';
  const glove = trapper ? '#57392c' : scout ? '#77452d' : angler ? '#b6793e' : SLATE;
  const trim = trapper ? '#e2c295' : scout ? '#345657' : angler ? '#e8ba5b' : KNIT;
  const radius = trapper ? .063 : arm * .061;
  const sleeve = nextId(), trouser = nextId(), boot = nextId();
  const stitch = { id: sleeve, sides: SIDES_AROUND, kind: KIND.RIB };
  const gathered = { ...stitch, kind: KIND.MELTON, seed: side > 0 ? 4.72 : 4.23 };
  // Remap the rigid sections from rig units into the elbow's fabric.
  const measure = (b: Builder, scale: number, length: number, centre: number) => {
    for (let i = 0; i < b.t.length; i += 4) {
      b.t[i] *= scale;
      b.t[i + 1] = centre + b.t[i + 1] * length;
      b.t[i + 2] *= scale;
    }
  };
  const cloth = { id: trouser, sides: 14 };
  const gaiter = { id: boot, sides: 14, kind: angler ? KIND.PLAIN : KIND.LEATHER };
  let seed = side > 0 ? 600 : 620;
  const part = (draw: (b: Builder) => void) => {
    const b = new Builder(seed++);
    draw(b);
    return b.mesh();
  };
  const pieces = {
    upper: part(b => {
      const edge = radius / .058;
      loft(b, outfit.coat, [
        [-.68, arm * .43, arm * .46], [-.59, arm * 1.06, arm * 1.04], [-.45, arm * 1.31, arm * 1.28],
        [-.22, arm * 1.29, arm * 1.25], [-.07, edge, edge], [0, edge, edge],
      ], { ...gathered, open: 'end' });
      measure(b, .058, .28, -.14);
    }),
    fore: part(b => {
      const edge = radius / .05;
      loft(b, outfit.coat, [
        [0, edge, edge], [.06, edge, edge], [.16, arm * 1.28, arm * 1.27],
        [.235, arm * 1.32, arm * 1.32], [.32, arm * 1.14, arm * 1.14],
      ], { ...gathered, open: true });
      measure(b, .05, .27, .135);
      // The sleeve rolls out over the join then turns into the palm.
      // Work the contrasting stripe into the ribbing on the same bias.
      const cuff = arm * 1.26;
      const roll = { ...stitch, seed: 1.46, bend(p: THREE.Vector3, x: number, z: number) {
        p.y += .02 * x * side - .012 * z;
      } };
      loft(b, trim, [
        [.218, cuff * .93, cuff * .93], [.248, cuff * 1.076, cuff * 1.076],
        [.293, cuff * 1.09, cuff * 1.09], [.376, cuff * 1.066, cuff * 1.066],
        [.406, cuff * .899, cuff * .899],
      ], roll);
      loft(b, scout ? GOLD : angler ? PAL.pineDark : LINEN, [
        [.289, cuff * 1.099, cuff * 1.099], [.328, cuff * 1.09, cuff * 1.09],
      ], { ...roll, open: true });
    }),
    elbow: part(b => {
      loft(b, outfit.coat, Array.from({ length: BEND_ROWS }, (_, j) =>
        [j / (BEND_ROWS - 1) * .275 - .14, radius, radius]), { ...gathered, open: true });
    }),
    mitt: part(b => {
      const r = trapper ? 1.15 : scout ? .93 : 1.03;
      // A broad finger pocket gathered above the thumb. Round the heel
      // of the palm into the wrist so it seats inside the rolled cuff.
      const id = loft(b, glove, [
        [-1.16 * r, .32 * r, .36 * r], [-1.02 * r, .65 * r, .73 * r],
        [-.76 * r, .81 * r, .92 * r], [-.37 * r, .905 * r, r],
        [.09 * r, .921 * r, .98 * r], [.49 * r, .82 * r, .85 * r],
        [.79 * r, .59 * r, .63 * r], [.97 * r, .28 * r, .31 * r],
      ], { kind: KIND.RIB, seed: .32, sides: 10, bend(p, x, z) {
        p.y -= .08 * side * x + .044 * z;
      } });
      b.sphere(r, angler ? '#905532' : glove, { kind: KIND.RIB, seed: .79, flat: true, id, pos: [-.69 * side * r, .01, .59 * r],
        scale: [.45, .645, .46], rot: [.48, 0, -.39 * side] }, 8);
    }),
    thigh: part(b => {
      // +z is the back of a hanging limb. Gather the trouser above the
      // knee and roll the last crease away from the kneecap.
      loft(b, outfit.legs, [
        [-.58, leg * .91, leg], [-.42, leg * 1.12, leg * 1.21], [-.16, leg * 1.12, leg * 1.22],
        [.16, leg, leg * 1.05], [.22, leg * 1.07, leg * 1.13],
        [.275, leg, leg * 1.02], [.337, leg * 1.045, leg * 1.04],
        [.431, leg * .92, leg * .93], [.5, leg * .72, leg * .76],
      ], { ...cloth, bend(p, x, z, row) {
        if (angler && row < 2) {
          const tuck = row === 0 ? .42 : .72;
          p.x *= tuck;
          p.z *= tuck;
        }
        if (row >= 3 && row <= 6) p.y += .048 * x * side + (row === 4 ? .03 : -.023) * z;
      } });
      if (angler) {
        // Separate oilskin tails lie over the thigh. Longer at the back,
        // lifted inside the knee, with a fluted edge and a sewn binding.
        const panel = { id: coat, sides: 18, bend(p: THREE.Vector3, x: number, z: number) {
          const fall = THREE.MathUtils.smoothstep(p.y, -.46, .10);
          const pleat = Math.cos(6 * Math.atan2(x, z) + side * .48);
          p.y += fall * (.061 * z + .031 * x * side + .014 * pleat);
          p.x *= 1 + fall * pleat * .055;
          p.z *= 1 + fall * pleat * .043;
          p.x += side * .048 * fall;
        } };
        loft(b, outfit.coat, [
          [-.51, .51, .58], [-.39, .88, .92], [-.27, 1.14, 1.16], [-.19, 1.21, 1.25],
          [-.018, 1.25, 1.22], [.124, 1.20, 1.19], [.167, 1.16, 1.16],
        ], panel);
        loft(b, PAL.pineDark, [[.136, 1.222, 1.206], [.17, 1.181, 1.182]], { ...panel, open: true });
      }
    }),
    shin: part(b => {
      if (!angler) {
        loft(b, outfit.legs, [
          [-.5, leg * .86, leg * .87], [-.4, leg * 1.09, leg * 1.12],
          [-.324, leg * 1.04, leg * 1.06], [-.28, leg * 1.1, leg * 1.12, .05],
          [-.13, leg * 1.05, leg * 1.09, .094], [.039, leg * .95, leg * .96, .04], [.17, leg * .89, leg * .9],
        ], { ...cloth, bend(p, x, z, row) {
          if (row === 2 || row === 3) p.y -= .035 * x * side + .033 * z;
        } });
      }
      const y = angler ? -.33 : scout ? -.2 : trapper ? -.12 : .016;
      const r = angler ? 1.045 : scout ? .96 : 1.13;
      if (angler) {
        loft(b, RUBBER, [
          [-.5, .92, .95], [-.418, 1.06, 1.05], [-.327, 1.04, 1.04], [-.207, 1.15, 1.23, .1],
          [-.102, 1.11, 1.2, .12], [.043, .98, 1.03, .06], [.117, .86, .89],
          [.157, .95, .988], [.231, .85, .9], [.32, .71, .76],
        ], gaiter);
      } else {
        loft(b, scout ? HIDE : SEAM, [[y, r, r], [y + .1, 1.02 * r, 1.03 * r], [.32, .65 * r, .66 * r]], gaiter);
      }
      loft(b, trim, [[y, r * 1.1, r * 1.12], [y + .078, r * 1.11, r * 1.16, .08]], gaiter);
      if (!trapper) loft(b, angler ? PAL.pine : LINEN, [[y + .078, r * 1.11, r * 1.16, .08], [y + .116, r * 1.07, r * 1.17, .1]], gaiter);
      // The boot top bends with the calf. Its turned rim covers the hinge
      // where the lower boot stays flush against steep ground.
      const rim = scout ? .79 : trapper ? 1.0 : angler ? .82 : .91;
      loft(b, angler ? RUBBER : trapper ? '#70442f' : SEAM, [
        [.175, rim * .83, .94], [.207, rim * 1.04, 1.09], [.27, rim, 1.06],
        [.31, rim * .93, .98], [.35, rim * .67, .76], [.373, rim * .34, .4],
      ], gaiter);
      loft(b, angler ? '#cc9946' : '#aa632b', [[.196, rim * 1.052, 1.096], [.216, rim * 1.056, 1.11]], { ...gaiter, open: true });
    }),
    knee: part(b => {
      const r = angler ? .95 : leg * .94;
      loft(b, angler ? RUBBER : outfit.legs, [
        [-1.07, .42 * r, .52 * r], [-.81, .86 * r, .85 * r], [-.37, 1.02 * r, r, -.02],
        [.09, 1.01 * r, 1.045 * r, -.052], [.59, .92 * r, .93 * r], [.989, .59 * r, .65 * r],
      ], angler ? gaiter : cloth);
    }),
    boot: part(b => boots(b, who, boot)),
  };
  const bend = pieces.elbow.geometry;
  for (const key of ['position', 'normal']) {
    (bend.getAttribute(key) as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
  }
  // Conservatively enclose the two rotating end rings in every pose.
  bend.boundingSphere = new THREE.Sphere(new THREE.Vector3(), .16);
  return pieces;
}

/** Resting marks on shore. Hands and feet are offsets in metres from the walking pose.
 * Leave the paddle, a carried tool, jumps and sleep to their own poses. */
interface Stance { right: Triple; left: Triple; spread: number; step: number; tilt: number; lean: number; turn: number }
const STANCES: Record<CharacterId, Stance> = {
  voyageur: { right: [.06, .222, .034], left: [.013, 0, -.027], spread: .024, step: .09, tilt: .018, lean: .014, turn: .047 },
  trapper: { right: [-.06, .052, .074], left: [.06, .04, .076], spread: .08, step: -.086, tilt: .014, lean: .03, turn: -.08 },
  angler: { right: [.157, .445, .179], left: [-.02, -.014, -.048], spread: -.008, step: -.166, tilt: -.018, lean: .003, turn: -.12 },
  scout: { right: [.112, .26, .126], left: [.042, .043, .057], spread: .053, step: -.198, tilt: .096, lean: .057, turn: .095 },
};

/** Keep the head, features and hat rigid as one piece, still in the coat's
 * single draw. The Scout's hood softens into the fixed seam at the cape.
 * Detached bones work in the drawing's own space, avoiding world-coordinate
 * roundoff at the tiny ink marks of a face far out on the lake. */
function articulate(torso: THREE.Group, geometry: THREE.BufferGeometry, head: HeadRange, who: CharacterId) {
  const points = geometry.getAttribute('position');
  const indices = new Uint8Array(points.count * 4);
  const weights = new Uint8Array(points.count * 4);
  for (let i = 0; i < points.count; i++) {
    const portrait = i >= head.from && i < (head.until ?? points.count);
    const hood = who === 'scout' ? THREE.MathUtils.smoothstep(points.getY(i), 0.405, 0.545) : 1;
    // The oilskin uses a third bone, still with two influences per vertex.
    const tail = who === 'angler' && points.getY(i) < 0;
    const weight = tail ? Math.round(255 * THREE.MathUtils.smoothstep(-points.getY(i), .025, .18))
      : portrait ? Math.round(255 * hood) : 0;
    // Bind the oilskin gathered into the seated silhouette. Extend it
    // with the hem bone ashore, clear of the rack and firebox aboard.
    if (tail) {
      const fold = weight / 255;
      points.setXYZ(i, points.getX(i) / (1 + .18 * fold), points.getY(i) / (1 + 4 * fold), points.getZ(i) / (1 + .42 * fold));
    }
    indices[i * 4 + 1] = tail ? 2 : 1;
    weights[i * 4] = 255 - weight;
    weights[i * 4 + 1] = weight;
  }
  geometry.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(weights, 4, true));
  const body = new THREE.Bone();
  const neck = new THREE.Bone();
  neck.position.y = who === 'scout' ? 0.49 : 0.53;
  neck.updateMatrixWorld();
  const mesh = new THREE.SkinnedMesh(geometry, inkMaterial);
  mesh.bindMode = THREE.DetachedBindMode;
  const hem = who === 'angler' ? new THREE.Bone() : undefined;
  mesh.bind(new THREE.Skeleton(hem ? [body, neck, hem] : [body, neck]), new THREE.Matrix4());
  // Allow the crown to move without walking the face vertices each frame.
  mesh.boundingSphere = geometry.boundingSphere!.clone();
  mesh.boundingSphere.radius += 0.14;
  geometry.addEventListener('dispose', () => mesh.skeleton.dispose());
  torso.add(mesh);
  return { neck, hem };
}

/** A missing character (including an old save) wears the Voyageur's outfit. */
export function dressAs(character: unknown, torso: THREE.Group, seat: CastOutfit): { L: CastLimbs; R: CastLimbs; stance: Stance; neck: THREE.Bone; hem?: THREE.Bone } {
  const who = isCharacterId(character) ? character : 'voyageur';
  const outfit = castOutfit(who, seat);
  const scale = CAST_BUILD[who].scale;
  torso.scale.set(...scale);
  const b = new Builder(60);
  b.root = new THREE.Matrix4().makeScale(1 / scale[0], 1 / scale[1], 1 / scale[2]);
  b.kind = KIND.CLOTH;
  const head = { from: 0 };
  const coat = drawCoat[who](b, outfit, head);
  const joints = articulate(torso, b.geometry(), head, who);
  return { L: limbs(who, outfit, coat, 1), R: limbs(who, outfit, coat, -1), stance: STANCES[who], ...joints };
}
