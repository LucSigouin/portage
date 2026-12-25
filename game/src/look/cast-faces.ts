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

type Surface = (x: number, y: number, offset?: number) => Triple;
type Stroke = [x: number, y: number, halfWidth: number][];

/** A brushstroke with changing pressure. Trace both edges along the curved face.
 * The control points are millimetres from the centre, in either drawing direction. */
function stroke(b: Builder, id: number, colour: string, surface: Surface, points: Stroke): void {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const pos: number[] = [], indices: number[] = [];
  for (const [j, point] of curve.getPoints(12).entries()) {
    const { x, y } = curve.getTangent(j / 12);
    const scale = point.z / Math.hypot(x, y);
    for (const side of SIDES) {
      pos.push(...surface((point.x - y * scale * side) / 1000, (point.y + x * scale * side) / 1000, .001));
    }
    const i = 2 * j;
    if (i > 0) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  b.add(shape, colour, { id, flat: true, kind: KIND.PLAIN });
}

/** Lay finer marks along an oval's curved surface, even on a tilted lock of hair. */
function ovalSurface(pos: Triple, size: Triple, rot: Triple = [0, 0, 0]): Surface {
  const rotation = new THREE.Euler(...rot);
  return (x, y, offset = 0) => {
    const z = size[2] * Math.sqrt(Math.max(0, 1 - (x / size[0]) ** 2 - (y / size[1]) ** 2));
    const p = new THREE.Vector3(x, y, z + offset).applyEuler(rotation);
    return [pos[0] + p.x, pos[1] + p.y, pos[2] + p.z];
  };
}

/** Taper the lower end and sweep it sideways. A separate brush frame wraps
 * around the lock so the drawn fibres keep curling over its silhouette. */
function lock(b: Builder, colour: string, pos: Triple, scale: Triple, id?: number, rot?: Triple,
  { sides = 10, sweep = 0, taper = 0, horizontal = false, seed }: {
    sides?: number; sweep?: number; taper?: number; horizontal?: boolean; seed?: number;
  } = {}): number {
  const [width, length, depth] = horizontal ? [scale[1], scale[0], scale[2]] : scale;
  const shape = new THREE.SphereGeometry(1, sides, Math.max(6, Math.round(sides * .7)), -Math.PI / 2);
  const { position, normal, uv } = shape.attributes;
  const tex = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const t = (1 - y) / 2, radius = 1 - t * taper;
    position.setXYZ(i, x * radius + sweep * t * t, y, z * radius);
    // Transform the normal by the inverse transpose of the same bend.
    normal.setXYZ(i, x, y * radius + .5 * taper * (x * x + z * z) + sweep * t * x, z);
    tex.push((uv.getX(i) - .5) * Math.PI * (width + depth), y * length, 0);
  }
  shape.setAttribute('tex', new THREE.Float32BufferAttribute(tex, 3));
  shape.scale(width, length, depth);
  if (horizontal) shape.rotateZ(-Math.PI / 2);
  return b.add(shape, colour, { pos, rot, id, seed, flat: true, kind: KIND.LOCKS });
}

function whiskers(b: Builder, id: number, side: number, silver: boolean): void {
  const centre: Triple = silver ? [side * .058, .626, .157] : [side * .063, .602, .178];
  const size: Triple = silver ? [.070, .027, .034] : [.087, .038, .047];
  const tilt: Triple = [0, (silver ? .35 : .34) * side, (silver ? -.39 : -.245) * side];
  lock(b, silver ? SILVER : '#995735', centre, size, id, tilt, { sides: 12, horizontal: true });
  const curl = ovalSurface(centre, size, tilt);
  stroke(b, id, silver ? '#f9f0d8' : '#c17b49', curl, [
    [-48 * side, 7, .4], [-21 * side, 15, 2.5], [14 * side, 15, 2], [48 * side, 5, .5],
  ]);
  stroke(b, id, silver ? '#b4ab9d' : '#7c432b', curl, [
    [-42 * side, -3, .3], [-16 * side, -10, 1.6], [21 * side, -13, 2], [55 * side, -9, .5],
  ]);
}

interface Portrait {
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  skin: string;
  cheek: string;
  hair: string;
  eye: [spacing: number, lift: number, halfWidth: number, halfHeight: number];
  brow: (s: number) => Stroke;
}

const PORTRAITS: Record<CharacterId, Portrait> = {
  voyageur: { y: .636, z: .017, width: .177, height: .169, depth: .156, skin: PAL.skin, cheek: '#d98465', hair: UMBER, eye: [.063, .006, .017, .021],
    brow: s => s > 0
      ? [[34, 44, 1], [45, 50, 5], [68, 54, 5], [93, 43, .5]]
      : [[32, 35, .8], [43, 35, 5.5], [69, 40, 4.5], [93, 39, .4]],
  },
  trapper: { y: .653, z: .018, width: .191, height: .174, depth: .155, skin: '#dc9871', cheek: '#c9694c', hair: CHESTNUT, eye: [.075, .028, .018, .017],
    brow: s => [[40, 52, 1], [50, 54, 8], [77, 58 + s * 2, 6.5], [106, 51 + s * 4, .7]],
  },
  angler: { y: .688, z: .02, width: .148, height: .184, depth: .143, skin: '#bf8056', cheek: '#ad593e', hair: '#a19583', eye: [.058, .021, .014, .017],
    brow: s => [[30, 55, .5], [41, 53, 7], [56, 53, 8], [76, 49 + s * 3, 4], [92, 40 + s * 3, .4]],
  },
  scout: { y: .591, z: .036, width: .157, height: .147, depth: .138, skin: '#f1c49a', cheek: '#e78660', hair: COPPER, eye: [.06, .001, .021, .022],
    brow: s => [[34, 40, .7], [44, 43, 3.6], [68, 42 + 2 * s, 3.5], [89, 33 + 3 * s, .5]],
  },
};

/** Paint on a curved patch in eye-local coordinates. The outer corner, lid height
 * and reflected light vary with expression. No relief to cast a shadow on the face. */
function paintEye(b: Builder, head: number, who: CharacterId, side: number, surface: Surface): void {
  const [spacing, lift, rx, ry] = PORTRAITS[who].eye;
  const patch: Surface = (u, v) => surface(
    side * (spacing + rx * u * 100), lift + ry * v * 100, .002);
  const tall = who === 'scout' ? 1 : who === 'trapper' ? .69 : .88;
  const lower = who === 'scout' ? .34 : who === 'trapper' ? .45 : .15;
  const upper = who === 'angler' ? .4 : who === 'voyageur' && side < 0 ? .33 : .05;
  const iris = who === 'scout' ? '#95542c' : who === 'angler' ? '#547075' : '#57697b';
  // Subdivide outwards so the lids follow the round face even at its most convex point.
  // A pool of colour just above the lower rim softens into the ink of the pupil.
  const points: number[] = [], index: number[] = [], colour: number[] = [];
  const count = 20;
  const ink = new THREE.Color(EYE), tint = new THREE.Color(iris), mixed = new THREE.Color();
  points.push(...surface(side * spacing, lift, .001));
  colour.push(...ink.toArray());
  for (const [ring, r] of [.45, .78, 1].entries()) {
    for (let j = 0; j < count; j++) {
      const theta = j * 2 * Math.PI / count;
      const x = Math.cos(theta) * r, y = Math.sin(theta) * r;
      // The cheek rises into the eye on a wide grin. The heavier lids rest across its top.
      const lid = y * (1 - (y < 0 ? lower : upper) * (1 - x * x));
      points.push(...surface(side * spacing + rx * x, lift + ry * tall * lid, .001));
      const amount = ring === 1 ? Math.max(0, -y - .2) : 0;
      colour.push(...mixed.lerpColors(ink, tint, amount).toArray());
      const i = ring * count + j + 1, next = ring * count + (j + 1) % count + 1;
      if (!ring) index.push(0, i, next);
      else index.push(i - count, i, next, i - count, next, next - count);
    }
  }
  const eye = new THREE.BufferGeometry();
  eye.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  eye.setIndex(index);
  eye.computeVertexNormals();
  const start = b.c.length;
  b.add(eye, EYE, { id: head, flat: true, kind: KIND.PLAIN });
  for (const [i, v] of index.entries()) {
    for (let k = 0; k < 3; k++) b.c[start + i * 3 + k] = colour[v * 3 + k];
  }
  // Top lid and the hint of a crease above it. The Scout's lash turns up at the corner.
  const rim: Stroke = who === 'scout'
    ? [[-8, 5, .3], [-1, 9, 1.3], [5, 8, 1.8], [10, 7, 1.6], [14, 9, .3]]
    : who === 'angler' || (who === 'voyageur' && side < 0)
      ? [[-11, 1, .3], [-5, 5, 1], [4, 5, 1.5], [13, 2, .3]]
      : [[-10, 2, .3], [-2, 7, 1.4], [5, 6, 1.3], [13, 2, .3]];
  stroke(b, head, EYE, patch, rim);
  if (who === 'voyageur' || who === 'trapper') {
    stroke(b, head, who === 'voyageur' ? '#dd9575' : '#a26245', patch, [
      [-7, 8, .15], [-1, upper > .2 ? 9 : 10, .46], [5, 9, .4], [9, 7, .15],
    ]);
  }
  const light: Surface = (u, v) => surface(side * spacing + rx * u * 100, lift + ry * v * 100, .003);
  stroke(b, head, '#fff3d2', light, [[-5.5, 1.4, .35], [-3, 2.5, 1.45], [-.5, 3.4, .3]]);
}

function features(b: Builder, who: CharacterId): number {
  const { y, z, width, height, depth, skin, cheek, hair, eye: [spacing, lift] } = PORTRAITS[who];
  const first = b.p.length;
  const head = b.sphere(1, skin, { pos: [0, y, z], scale: [width, height, depth], kind: KIND.SKIN, flat: true }, 22);
  // Stain the head itself so colour bleeds into the paper without a hard rim or a floating decal.
  // The builder keeps unposed metres in its texture frame, even when the rig scales the head.
  const { c, t } = b;
  const base = new THREE.Color(skin), flush = new THREE.Color(cheek), paint = new THREE.Color();
  for (let i = first; i < b.p.length; i += 3) {
    const k = i / 3 * 4;
    if (t[k + 2] <= 0) continue;
    const dx = Math.abs(t[k]) - spacing * 1.43;
    const dy = t[k + 1] - lift + .043 - .18 * dx;
    const warmth = Math.exp(-((dx / .048) ** 2 + (dy / .030) ** 2));
    paint.lerpColors(base, flush, Math.round(warmth * 8) / 8).toArray(c, i);
  }
  // Follow the face instead of placing the eyes, blush and mouth in a single plane.
  const surface = (x: number, dy: number, offset = 0): Triple =>
    [x, y + dy, z + depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2 - (dy / height) ** 2)) + offset];
  for (const s of SIDES) {
    if (who === 'voyageur' || who === 'angler') {
      oval(b, skin, [s * width, y - .01, z + .005], [.032, .045, .027], head);
      oval(b, cheek, [s * (width + .007), y - .012, z + .024], [.016, .023, .009], head);
    }
    paintEye(b, head, who, s, surface);
    if (who === 'angler') {
      stroke(b, head, '#83452e', surface, [[77 * s, 15, .6], [88 * s, 11, 2], [101 * s, 16, .5]]);
      stroke(b, head, '#984f33', surface, [[77 * s, 10, .5], [84 * s, 5, 1.6], [94 * s, 3, .4]]);
    }
    const brow = PORTRAITS[who].brow(s);
    stroke(b, head, hair, surface, brow.map(([x, y, r]) => [x * s, y, r]));
    if (who === 'angler') {
      // Bushy, with two wisps breaking free at each temple.
      stroke(b, head, SILVER, (x, y) => surface(x, y, .002), [
        [34 * s, 57, .5], [43 * s, 55, 4.5], [62 * s, 55, 4], [87 * s, 48 + s * 3, .5],
      ]);
      stroke(b, head, '#d3c6ac', (x, y) => surface(x, y, .003), [
        [30 * s, 52, .4], [46 * s, 51, 2.1], [63 * s, 51, 1.5], [82 * s, 45 + s * 3, .5],
      ]);
    }
  }
  if (who === 'scout') {
    // Freckles are uneven flecks on the skin, small enough to vary even on the same cheek.
    const spots: Triple[] = [
      [-50, -35, 1.8], [-66, -43, 3.2], [-81, -34, 3.8], [-96, -41, 2.2], [-86, -50, 1.9],
      [49, -33, 2.3], [65, -40, 3.7], [78, -33, 2.5], [87, -44, 3], [98, -30, 1.6],
    ];
    const spot: Surface = (x, y) => surface(x, y, .00025);
    for (const [x, y, r] of spots) {
      stroke(b, head, r > 2.6 ? '#98472e' : '#b86745', spot, [
        [x - r, y, .5], [x - .65 * r, y, .75 * r], [x, y, r], [x + .65 * r, y, .75 * r], [x + r, y, .5],
      ]);
    }
  }
  if (who === 'angler') {
    stroke(b, head, SEAM, surface, [[-38, -79, .5], [-23, -89, 4.8], [-4, -93, 6], [16, -91, 5], [36, -81, .6]]);
    stroke(b, head, '#da8860', surface, [[-18, -103, .4], [-4, -106, 2.3], [12, -104, .4]]);
  }
  if (who === 'voyageur' || who === 'scout') {
    const scout = who === 'scout';
    const nose: Triple = scout ? [.017, .012, .014] : [.026, .02, .024];
    b.sphere(1, cheek, { pos: surface(0, -.019), scale: nose, flat: true, kind: KIND.SKIN, id: head }, 12);
    const bridge = ovalSurface(surface(0, -.019), nose);
    stroke(b, head, '#e8c7a6', bridge, scout
      ? [[-10, 4, .4], [-6, 6, 1.4], [-1, 6, .4]]
      : [[-15, 7, .4], [-9, 10, 2], [0, 11, .4]]);
    if (scout) {
      stroke(b, head, '#592634', surface, [[-41, -40, .6], [-25, -51, 6], [0, -55, 11], [25, -51, 6], [40, -42, .6]]);
      const lip: Surface = (x, y) => surface(x, y, .002);
      stroke(b, head, '#da765d', lip, [[-20, -59, .4], [0, -60, 3.7], [18, -59, .5]]);
    } else {
      stroke(b, head, MOUTH, surface, [[-34, -61, .6], [-17, -65, 3], [10, -65, 4.3], [34, -56, 4.1], [46, -44, .7]]);
      stroke(b, head, cheek, surface, [[36, -43, .4], [44, -42, 2.6], [50, -47, .5]]);
    }
  }
  return head;
}

export function voyageurFace(b: Builder): void {
  features(b, 'voyageur');
  const hair = lock(b, UMBER, [0, .657, -.044], [.186, .156, .136], undefined, undefined, { sides: 12 });
  // Uneven waves turn out under the toque, just grazing the scarf.
  for (const s of SIDES) {
    lock(b, UMBER, [s * .15, .693, .06], [.039, .069, .055], hair,
      [0, 0, .38 * s], { sides: 9, taper: .26, sweep: -.5 * s });
    lock(b, UMBER, [s * .153, .645, -.04], [.04, .072, .074], hair,
      [0, 0, -.26 * s], { sweep: .15 * s });
    lock(b, '#64402e', [s * .13, .604, -.074], [.056, .066, .076], hair,
      [.34, 0, -.31 * s], { sweep: .74 * s, taper: .34 });
    lock(b, UMBER, [s * .086, .612 + .007 * s, -.119], [.069, .085, .062], hair,
      [.19, 0, .42 * s], { sweep: -.96 * s, taper: .42 });
    lock(b, UMBER, [s * .035, .624 - .008 * s, -.144], [.058, .086, .051], hair,
      [.04, 0, -.34 * s], { sides: 9, sweep: .31 * s, taper: .4, seed: .63 + .21 * s });
  }
  lock(b, UMBER, [-.09, .709, .118], [.083, .029, .032], hair, [.16, -.37, .38], { horizontal: true });
  lock(b, '#65402f', [-.024, .723, .134], [.065, .023, .028], hair, [0, 0, .4], { horizontal: true });
}

export function trapperFace(b: Builder): void {
  const head = features(b, 'trapper');
  lock(b, CHESTNUT, [0, .662, -.089], [.189, .124, .093], undefined, undefined, { sides: 12 });
  // Curl one continuous mass of hair forward. The folds narrow towards the scarf.
  const start = b.c.length;
  const sections: Parameters<typeof loft>[2] = [
    [.375, .032, .022, .21, .01], [.394, .077, .04, .194], [.428, .12, .069, .171],
    [.47, .16, .102, .135], [.51, .178, .114, .108],
    [.56, .19, .115, .075], [.618, .183, .112, .057], [.653, .167, .089, .049],
  ];
  const beard = loft(b, CHESTNUT, sections, {
    kind: KIND.LOCKS, sides: 40,
    bend(point, across, ahead, row) {
      if (row >= 5 || ahead <= 0) return;
      const curl = Math.cos(16 * across + .6 * row);
      point.z += .007 * curl * ahead;
      point.y += (row < 2 ? .006 : .003) * curl * ahead;
    },
  });
  const shadow = new THREE.Color(CHESTNUT), auburn = new THREE.Color('#a45c36'), paint = new THREE.Color();
  for (let i = start; i < b.c.length; i += 3) {
    const k = i / 3 * 4;
    const x = b.t[k], y = b.t[k + 1], z = b.t[k + 2];
    const weight = THREE.MathUtils.smoothstep(z, .135, .235) * (1 - THREE.MathUtils.smoothstep(y, .49, .56));
    const curl = Math.cos((x - .01) * 15 / Math.max(.06, 1.05 * (y - .33)) + 16 * y);
    paint.lerpColors(shadow, auburn, weight * (.5 + .45 * curl)).toArray(b.c, i);
    // Trace the taper of the jaw, letting the brush turn in at the chin.
    const [, width, depth, cz = 0, cx = 0] = sections.reduce((closest, band) =>
      Math.abs(band[0] - y) < Math.abs(closest[0] - y) ? band : closest);
    b.t[k] = .13 * Math.atan2((x - cx) / width, (z - cz) / depth);
    b.t[k + 1] = y;
    b.t[k + 2] = 0;
  }
  // Follow the sloping beard. Leave an ivory sliver between the moustache and lower lip.
  const smile: Surface = (x, dy, offset = 0) => [x, .56 + dy, .194 - .6 * dy - 1.8 * x * x + offset];
  stroke(b, beard, '#301d27', smile, [[-43, 9, .6], [-26, 1, 8], [-2, -4, 11], [23, -2, 8], [41, 5, .6]]);
  stroke(b, beard, '#d2b492', (x, y) => smile(x, y, .003), [[-29, 5, .4], [-13, 2, 2.7], [4, 1, 2.9], [26, 3, .6]]);
  stroke(b, beard, '#bd674f', (x, y) => smile(x, y, .003), [[-16, -10, .4], [1, -10, 2.7], [16, -9, .4]]);
  for (const s of SIDES) {
    lock(b, CHESTNUT, [s * .154, .592, .069], [.047, .111, .074], beard, [0, 0, -.31 * s], { sweep: .19 * s, taper: .14 });
    // Outer locks peel away from the jaw, framing the chin above the toggle.
    lock(b, CHESTNUT, [s * .134, .519 + s * .006, .135], [.049, .112, .056], beard,
      [-.64, 0, -.38 * s], { sides: 8, taper: .37, sweep: .43 * s, seed: .41 + s * .24 });
    // Two curled wings meet under a round, wind-burned nose.
    whiskers(b, beard, s, false);
    lock(b, '#995735', [s * .122, .597, .154], [.024, .045, .031], beard,
      [.23, .36 * s, 1.95 * s], { sides: 8, taper: .22, sweep: .44 * s });
  }
  oval(b, '#c46145', [0, .647, .178], [.048, .037, .045], head, undefined, 14);
  const tip = ovalSurface([0, .647, .178], [.048, .037, .045]);
  stroke(b, head, '#f6ac73', tip, [[-29, 12, .5], [-18, 18, 3.5], [-1, 18, .6]]);
}

export function anglerFace(b: Builder): void {
  const head = features(b, 'angler');
  const hair = lock(b, '#a79f90', [0, .684, -.061], [.156, .142, .116], undefined, undefined, { sides: 12 });
  for (const s of SIDES) {
    lock(b, SILVER, [s * .133, .712, .016], [.035, .081, .062], hair,
      [.12, .1 * s, -.23 * s], { sweep: .18 * s, taper: .31 });
    lock(b, SILVER, [s * .124, .654, -.071], [.045, .079, .064], hair,
      [.29, 0, -.38 * s], { sides: 9, sweep: .61 * s, taper: .24 });
    lock(b, '#bdb5a2', [s * .08, .628, -.104], [.052, .071, .059], hair,
      [.12, 0, .29 * s], { sweep: -.73 * s, taper: .36 });
    // Long drooping ends frame the smile.
    whiskers(b, hair, s, true);
  }
  oval(b, '#d48d64', [0, .672, .161], [.027, .055, .036], head, [-.31, 0, 0], 12);
  oval(b, '#b76146', [0, .645, .189], [.033, .022, .026], head, undefined, 10);
  const tip = ovalSurface([0, .645, .189], [.033, .022, .026]);
  stroke(b, head, '#f6ac73', tip, [[-20, 8, .4], [-11, 12, 2.3], [-2, 11, .7]]);
  const tuft: Triple = [0, .544, .124], size: Triple = [.034, .037, .025];
  lock(b, SILVER, tuft, size, hair);
  const chin = ovalSurface(tuft, size);
  stroke(b, hair, '#f2e7d4', chin, [[-20, 16, .4], [-13, 1, 1.8], [-2, -17, 1.8], [6, -24, .4]]);
  stroke(b, hair, '#ada796', chin, [[2, 11, .4], [10, 0, 1.6], [17, -15, .3]]);
}

export function scoutFace(b: Builder): void {
  features(b, 'scout');
  const hair = lock(b, COPPER, [-.064, .695, .132], [.107, .039, .043], undefined,
    [.15, -.34, .43], { sides: 12, horizontal: true, taper: .12 });
  lock(b, '#d37036', [-.019, .71, .14], [.08, .027, .04], hair, [0, 0, .46], { horizontal: true });
  lock(b, COPPER, [.091, .701, .119], [.069, .036, .043], hair, [0, .39, -.43], { horizontal: true });
  for (const s of SIDES) {
    lock(b, COPPER, [s * .14, .618, .084], [.023, .085, .04], hair,
      [.4, .2 * s, .08 * s], { taper: .4, sweep: -.4 * s });
  }
  // A wisp falls below the sweep of the fringe before turning back toward the hood.
  lock(b, COPPER, [-.059, .683, .149], [.079, .019, .036], hair,
    [.15, -.34, .45], { horizontal: true, sides: 8, taper: .67, sweep: -1.16, seed: .24 });
  // Plait over one shoulder, bound with a blue ribbon.
  for (let i = 0; i < 7; i++) {
    const s = i % 2 ? -1 : 1;
    const width = .032 - .0013 * i;
    const centre: Triple = i === 0 ? [.136, .55, .095] :
      [.138 + .01 * s, .552 - .029 * i, .092 + Math.min(i, 4) * .016];
    lock(b, s > 0 ? COPPER : '#ca5c2a', centre, [width, i ? .046 : .039, .03], hair,
      [-.24, .18 * s, -.66 * s], { sides: 9, taper: .17, sweep: -.25 * s });
  }
  // Past the tie the strands separate, catching the light on the turned tips.
  lock(b, COPPER, [.14, .309, .164], [.026, .044, .022], hair, [0, 0, .25], { taper: .57, sweep: .32 });
  lock(b, '#ca5c2a', [.144, .306, .178], [.015, .04, .015], hair,
    [-.12, 0, .18], { taper: .76, sweep: -.64, sides: 8, seed: .42 });
  lock(b, COPPER, [.124, .307, .162], [.014, .03, .014], hair,
    [0, 0, -.36], { taper: .61, sweep: .36, sides: 8, seed: .29 });
  oval(b, '#305359', [.14, .341, .159], [.033, .022, .032], hair);
  oval(b, GOLD, [.14, .344, .187], [.01, .01, .006], hair);
  line(b, LINEN, [[.12, .338, .18], [.138, .331, .19], [.161, .339, .18]], .003, hair);
}
