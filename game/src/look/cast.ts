/** Portage's four playable figures. The same meshes appear in the picker, on shore and aboard.
 * Dress in real metres above the hip, with +z forward. Torso scale sets the shoulders for the
 * existing pose solver. The inverse goes into the drawing so it doesn't scale a second time.
 * Limbs run from -0.5 to 0.5 along y, stretched from the near joint to the far one by setSpan. */
import * as THREE from 'three';
import { isCharacterId } from '../data/cast.ts';
import type { CharacterId } from '../data/cast.ts';
import { GOLD, HIDE, LINEN, SEAM, SIDES, SLATE, loft, oval } from './cast-shapes.ts';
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
  const width = trapper ? .083 : who === 'scout' ? .059 : .071;
  const length = who === 'scout' ? .097 : .104;
  const leather = tall ? RUBBER : who === 'voyageur' ? '#73422d' : HIDE;
  const toe = { id: boot, sides: 12, kind: KIND.PLAIN };
  loft(b, '#302d32', [[-.05, width, length], [-.042, width * 1.03, length * 1.02], [-.021, width * 1.03, length * 1.02]], toe);
  loft(b, leather, [
    [-.021, width, length], [.011, width, length], [.035, width * .94, length * .9, -.008],
    [.059, width * .88, .072, -.031], [.111, width * .88, .069, -.034],
  ], toe);
  if (!tall) {
    loft(b, trapper ? '#ceb087' : SEAM, [
      [.085, width * .93, .073, -.032], [.093, width, .071, -.032], [.124, width, .071, -.032],
      [.13, width * .94, .07, -.032],
    ], toe);
    for (const s of SIDES) b.beam([s * .028, .046, .062], [-s * .027, .072, .034], .005, '#e6b76f', { id: boot, flat: true, kind: KIND.PLAIN }, 5);
  } else loft(b, '#cc9946', [[.068, .065, .074, -.032], [.082, .065, .074, -.032]], toe);
}

/** Draw directly into one mesh per animated part. The cuff travels with the forearm and the
 * Angler's coat splits above the knees so that the tails follow the legs when kneeling. */
function limbs(who: CharacterId, outfit: CastOutfit, coat: number, side: number): CastLimbs {
  const { arm, leg } = CAST_BUILD[who];
  const trapper = who === 'trapper', angler = who === 'angler', scout = who === 'scout';
  const glove = trapper ? '#57392c' : scout ? '#77452d' : SLATE;
  const trim = trapper ? '#e2c295' : scout ? '#345657' : angler ? '#e8ba5b' : KNIT;
  const elbow = trapper ? 1 : arm;
  const sleeve = nextId(), trouser = nextId(), boot = nextId();
  const stitch = { id: sleeve, sides: 10 };
  const cloth = { id: trouser, sides: 10 };
  const gaiter = { id: boot, sides: 10, kind: KIND.PLAIN };
  let seed = side > 0 ? 600 : 620;
  const part = (draw: (b: Builder) => void) => {
    const b = new Builder(seed++);
    draw(b);
    return b.mesh();
  };
  return {
    upper: part(b => {
      loft(b, outfit.coat, [
        [-.68, arm * .43, arm * .46], [-.59, arm * 1.06, arm * 1.04], [-.45, arm * 1.31, arm * 1.28],
        [-.18, arm * 1.29, arm * 1.25], [.32, elbow * 1.04, elbow * 1.02], [.5, elbow, elbow],
      ], stitch);
    }),
    fore: part(b => {
      loft(b, outfit.coat, [
        [-.5, elbow * 1.1, elbow * 1.1], [-.28, arm * 1.27, arm * 1.24], [.12, arm * 1.32, arm * 1.32],
        [.235, arm * 1.32, arm * 1.32], [.32, arm * 1.14, arm * 1.14],
      ], stitch);
      const cuff = arm * 1.26;
      loft(b, trim, [[.245, cuff, cuff], [.27, cuff * 1.07, cuff * 1.07], [.421, cuff, cuff]], stitch);
      loft(b, scout ? GOLD : angler ? PAL.pineDark : LINEN, [[.302, cuff * 1.08, cuff * 1.08], [.342, cuff * 1.07, cuff * 1.07]], stitch);
    }),
    elbow: part(b => oval(b, outfit.coat, [0, 0, 0], [elbow, elbow, elbow], sleeve)),
    mitt: part(b => {
      const r = trapper ? 1.15 : scout ? .93 : 1.03;
      const id = oval(b, glove, [0, -.08, 0], [.91 * r, 1.12 * r, r], undefined, undefined, 10);
      oval(b, glove, [-.62 * side * r, .02, .56 * r], [.44 * r, .63 * r, .46 * r], id, [.32, 0, -.32 * side]);
    }),
    thigh: part(b => {
      loft(b, outfit.legs, [
        [-.55, leg, leg], [-.3, leg * 1.12, leg * 1.24], [.22, leg * 1.1, leg * 1.15],
        [.36, leg * 1.12, leg * 1.1], [.5, leg * .91, leg * .91],
      ], cloth);
      if (angler) {
        loft(b, outfit.coat, [[-.51, 1.16, 1.36], [-.32, 1.22, 1.31], [.263, 1.36, 1.34]], { ...cloth, id: coat });
        loft(b, PAL.pineDark, [[.226, 1.39, 1.355], [.274, 1.395, 1.355]], { ...cloth, id: coat });
      }
    }),
    shin: part(b => {
      if (!angler) {
        loft(b, outfit.legs, [[-.5, leg * 1.065, leg * 1.065], [-.31, leg * 1.09, leg * 1.09], [.17, leg * .89, leg * .9]], cloth);
      }
      const y = angler ? -.51 : scout ? -.2 : trapper ? -.12 : .016;
      const r = angler ? 1.12 : scout ? .96 : 1.13;
      loft(b, angler ? RUBBER : scout ? HIDE : SEAM, [[y, r, r], [y + .1, 1.02 * r, 1.03 * r], [.32, .65 * r, .66 * r]], gaiter);
      loft(b, trim, [[y, r * 1.07, r * 1.07], [y + .09, r * 1.07, r * 1.07]], gaiter);
      if (!trapper) loft(b, angler ? PAL.pine : LINEN, [[y + .085, r * 1.05, r * 1.05], [y + .13, r * 1.05, r * 1.05]], gaiter);
    }),
    knee: part(b => {
      const r = angler ? .95 : leg * .94;
      oval(b, angler ? RUBBER : outfit.legs, [0, 0, 0], [r, r, r], angler ? boot : trouser);
    }),
    boot: part(b => boots(b, who, boot)),
  };
}

/** Resting marks on shore. Hands and feet are offsets in metres from the walking pose.
 * Leave the paddle, a carried tool, jumps and sleep to their own poses. */
interface Stance { right: Triple; left: Triple; spread: number; step: number; tilt: number; lean: number; turn: number }
const STANCES: Record<CharacterId, Stance> = {
  voyageur: { right: [.06, .222, .034], left: [.013, 0, -.027], spread: .024, step: .09, tilt: .018, lean: .014, turn: .047 },
  trapper: { right: [-.06, .052, .074], left: [.06, .04, .076], spread: .08, step: -.086, tilt: .014, lean: .03, turn: -.08 },
  angler: { right: [.171, .448, .14], left: [-.02, -.014, -.048], spread: -.008, step: -.166, tilt: -.018, lean: .003, turn: -.12 },
  scout: { right: [.112, .26, .126], left: [.042, .043, .057], spread: .053, step: -.198, tilt: .096, lean: .057, turn: .095 },
};

/** Keep the head, features and hat rigid as one piece, still in the coat's
 * single draw. The Scout's hood softens into the fixed seam at the cape.
 * Detached bones work in the drawing's own space, avoiding world-coordinate
 * roundoff at the tiny ink marks of a face far out on the lake. */
function articulate(torso: THREE.Group, geometry: THREE.BufferGeometry, head: HeadRange, who: CharacterId): THREE.Bone {
  const points = geometry.getAttribute('position');
  const indices = new Uint8Array(points.count * 4);
  const weights = new Uint8Array(points.count * 4);
  for (let i = 0; i < points.count; i++) {
    const portrait = i >= head.from && i < (head.until ?? points.count);
    const hood = who === 'scout' ? THREE.MathUtils.smoothstep(points.getY(i), 0.405, 0.545) : 1;
    const weight = portrait ? Math.round(255 * hood) : 0;
    indices[i * 4 + 1] = 1;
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
  mesh.bind(new THREE.Skeleton([body, neck]), new THREE.Matrix4());
  // Allow the crown to move without walking the face vertices each frame.
  mesh.boundingSphere = geometry.boundingSphere!.clone();
  mesh.boundingSphere.radius += 0.14;
  geometry.addEventListener('dispose', () => mesh.skeleton.dispose());
  torso.add(mesh);
  return neck;
}

/** A missing character (including an old save) wears the Voyageur's outfit. */
export function dressAs(character: unknown, torso: THREE.Group, seat: CastOutfit): { L: CastLimbs; R: CastLimbs; stance: Stance; neck: THREE.Bone } {
  const who = isCharacterId(character) ? character : 'voyageur';
  const outfit = castOutfit(who, seat);
  const scale = CAST_BUILD[who].scale;
  torso.scale.set(...scale);
  const b = new Builder(60);
  b.root = new THREE.Matrix4().makeScale(1 / scale[0], 1 / scale[1], 1 / scale[2]);
  b.kind = KIND.CLOTH;
  const head = { from: 0 };
  const coat = drawCoat[who](b, outfit, head);
  const neck = articulate(torso, b.geometry(), head, who);
  return { L: limbs(who, outfit, coat, 1), R: limbs(who, outfit, coat, -1), stance: STANCES[who], neck };
}
