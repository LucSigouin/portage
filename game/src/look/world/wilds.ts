/**
 * The wild country's landmarks (the lore build, LORE.md section 3 and BUILD.md section 1): what a lake chain in the
 * bush really has, and nothing of the flooded valley. The new kinds (beaver dam and lodge, burn snags, the struck
 * pine, boom logs, a blazed pine, the drying rack, the bush plane, the ranger's hut, the leaning pine, the red canoe),
 * and the kept ids drawn again as their new things:
 *
 * | id | is now |
 * |---|---|
 * | `cabin_roof` | the hunt shack at Chopping Block, its roof fallen in, and the block with the hatchet head |
 * | `boathouse` | the depot's tool shed at Pointer Landing |
 * | `dock` | the skids with a rotting pointer boat where a shed stands by it; else Bell Dock's plain dock |
 * | `farmhouse` | Odile's trapline cabin |
 * | `orchard_rows` | two old apple trees and the ladder: the third is the `apple_tree` node at its spot |
 * | `steeple` | Bell Dock's outpost cabin and the bell post |
 * | `scrap_stack` | Camp Nine's cook shack and bunkhouse |
 * | `crane_arm` | Camp Nine's jammer winch |
 * | `quarry_cut` | the prospector's pit under the cliff, and the hoist |
 * | `radio_tower` | the Cairn: a man-high pile of stones, Dad's stone on top. The signal wood is the node at its spot |
 *
 * `landmarks.ts` spreads this table last, so each of these wins over the old drawing of its id.
 * Built like every landmark: ground at y = 0, metres, front toward -z; the outline first, then `if (!detail) return`.
 */
import * as THREE from 'three';
import type { LandmarkKind } from '../../data/index.ts';
import { BELL_END, BELL_SHORE } from '../../sim/dock.ts';
import { OLD_PINES, needlePad, softCap } from '../art/boughs.ts';
import { boardWear, landing, WHARF_BOARDS } from '../art/places/landing.js';
import { KIND } from '../b2/detail.js';
import { nextId } from '../b2/geo.js';
import type { Builder, PieceOptions, Triple } from '../b2/geo.js';
import { PAL } from '../b2/palette.js';
import { seededRandom } from '../scatter.ts';
import { boomLogs } from './boom.ts';
import { quarryFlake, splitStone } from './granite.ts';
import { COTTAGE_RIDGE } from './shallows.ts';
import { LANDMARK_SUNK, PEN, TONE, gable, gableEnd, ladder, moved, pane, siteOf, turnY } from './kit.ts';
import type { LandmarkBuilder } from './kit.ts';

/** Colours the wild country adds, in the same key as `TONE`. */
export const WILD = {
  log: '#6e5a4a', logPale: '#806a58', logGrey: '#8f8478', logEnd: '#c8ad86',
  char: '#2f2c2e', charGrey: '#4a4545', scorch: '#5a514c',
  mud: '#6f604f', stick: '#8a7458', stickPeeled: '#d8c7a2',
  boom: '#b9b2a6', boomDark: '#a39b8e',
  planeYellow: '#d9b347', planeYellowDark: '#b8923a', float: '#9aa3a3',
  redCanoe: '#b8432f', redCanoeDark: '#8e3426', cedar: '#c99a6a',
  tarp: '#5f7f8e', shutter: '#5c7a5f', brass: '#c9a54e',
  blaze: '#e8d3a8', cairn: '#a7a199', cairnDark: '#8f8a84', cairnPale: '#e3ddd0',
  wool: '#9b4a3a', sock: '#c8c0b0',
  tin: '#9a6b58', tinDark: '#7d5647',
} as const;

const RIDGE_Y = COTTAGE_RIDGE + 0.1;

/** One log of a wall, from `from` to `to`, with pale sawn ends. */
function log(builder: Builder, from: Triple, to: Triple, radius: number, tone: string, detail: boolean, id?: number): void {
  builder.beam(from, to, radius, tone, { kind: KIND.BARK, ...(id === undefined ? {} : { id }) }, detail ? 7 : 5);
  if (!detail) return;
  const direction = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  for (const [point, sign] of [[from, -1], [to, 1]] as const) {
    const disc = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
    disc.setPosition(point[0] + direction.x * 0.005 * sign, point[1] + direction.y * 0.005 * sign, point[2] + direction.z * 0.005 * sign);
    builder.cyl(radius * 0.92, radius * 0.92, 0.02, WILD.logEnd, { matrix: disc, flat: true, kind: KIND.PLAIN }, 7);
  }
}

/** The point `out` metres away from `from` along a bearing, and `lift` metres up. */
const reach3 = (from: Triple, out: number, bearing: number, lift: number): Triple => [from[0] + out * Math.cos(bearing), from[1] + lift, from[2] + out * Math.sin(bearing)];

/** How much of its girth an old pine loses on the way to its top, outside the beta, and the height it starts at. */
const TAPER = 0.74;
const FULL = 2.4;

/** One pad of needles seen from far off. It stands where the painted pad of the near drawing stands, and is as large. */
function needleCloud(builder: Builder, at: Triple, radius: number, tone: string, bearing: number, id: number): void {
  const random = seededRandom(Math.round(97 * (at[0] + 3 * at[1] + 7 * at[2])));
  softCap(builder, id, tone, KIND.NEEDLE, needlePad(at, radius * 1.16, radius * (0.74 + 0.2 * random()), 0.05, bearing), bearing + 6 * random(), random, radius > 1 ? 6 : radius > 0.72 ? 5 : 4);
}

/**
 * The crown of the leaning pine, read off the drawing you walk up to (`WINDBLOWN` in beta/art/woods.ts) in the metres of that one:
 * the line of each limb from the bark to its tip and how thick it starts, and its pads. A pad is its place, its size, the way it is
 * drawn out, how steeply it is tilted, how deep it is and how far its end hangs, and how light it is. Only the small tufts are left out.
 */
type FarPad = [x: number, y: number, z: number, size: number, way: number, tilt: number, thick: number, droop: number, light: number];
const LEANING_CROWN: { thick: number; line: Triple[]; pads: FarPad[] }[] = [
  { thick: 0.17, line: [[0.55, 3.55, -2.13], [0.65, 3.77, -2.9], [0.61, 4.01, -3.79], [0.64, 4.38, -4.87]], pads: [
    [0.64, 4.6, -4.82, 1.12, -1.54, 0.2, 0.54, 0.1, 1],
    [0.29, 4.59, -4.67, 0.66, -2.03, 0.24, 0.5, 0.06, 0],
    [1.56, 4.37, -4.3, 0.8, -0.93, 0.06, 0.5, 0, 1],
  ] },
  { thick: 0.12, line: [[0.75, 4.38, -1.99], [0.95, 4.79, -1.83], [1.37, 5.03, -1.59], [1.84, 5.53, -1.51]], pads: [
    [1.82, 5.65, -1.51, 0.98, -0.5, 0.26, 0.56, 0, 1],
    [1.83, 5.36, -2, 0.7, -0.61, 0.1, 0.54, 0, 1],
  ] },
  { thick: 0.19, line: [[0.4, 5.26, -3.42], [0.16, 5.68, -4.34], [-0.22, 5.89, -5.44], [-0.24, 6.43, -6.81]], pads: [
    [-0.35, 6.74, -6.54, 1.4, -1.96, 0.1, 0.74, 0.2, 0],
    [0.04, 6.26, -7.4, 0.9, -1.35, -0.26, 0.5, 0.3, 1],
    [-0.68, 6.62, -7.37, 0.9, -1.88, 0.04, 0.5, 0.22, 1],
    [-0.68, 6.38, -6.25, 1.12, -1.96, 0.1, 0.7, 0.1, 1],
    [0.65, 6.61, -6.3, 1.05, -1.15, 0.18, 0.68, 0.06, 1],
  ] },
  { thick: 0.17, line: [[0.82, 6.12, -4.05], [1.42, 6.38, -4.58], [2.18, 6.23, -5.15], [2.91, 6.02, -6.04]], pads: [
    [2.89, 6.19, -6, 1.06, -1.24, -0.16, 0.62, 0.3, 1],
    [3.18, 6.42, -5.48, 0.7, -0.35, 0.1, 0.58, 0, 1],
  ] },
  { thick: 0.12, line: [[0.6, 7.06, -4.59], [0.8, 7.33, -4.28], [1.21, 7.46, -3.98], [1.72, 7.83, -3.87]], pads: [
    [1.7, 7.95, -3.87, 0.96, -0.37, 0.14, 0.42, 0.06, 2],
    [1.65, 7.74, -3.96, 0.6, -0.26, 0.05, 0.44, 0.08, 2],
  ] },
  { thick: 0.16, line: [[0.25, 7.02, -4.73], [-0.47, 7.35, -4.74], [-1.32, 7.5, -5.14], [-2.36, 7.95, -5.48]], pads: [
    [-2.34, 8.12, -5.47, 1.2, -2.26, 0.06, 0.46, 0.12, 1],
    [-2.19, 7.93, -5.58, 0.92, -2.3, 0.14, 0.44, 0.06, 1],
    [-3.16, 8.09, -5.59, 0.76, -2.5, 0.1, 0.4, 0.16, 1],
    [-2.23, 7.82, -4.16, 0.86, 2.97, 0.02, 0.44, 0.12, 0],
  ] },
  { thick: 0.15, line: [[0.43, 7.43, -5.56], [0.06, 7.88, -6.57], [-0.1, 8.11, -7.89], [-0.47, 8.78, -9.36]], pads: [
    [-0.59, 9.13, -9.24, 1.4, -1.94, 0.1, 0.76, 0.2, 0],
    [-0.19, 8.76, -9.96, 0.84, -1.39, -0.18, 0.5, 0.34, 1],
    [-1, 8.92, -9.98, 1.02, -1.93, -0.08, 0.5, 0.3, 1],
    [-1.03, 8.79, -8.94, 1.12, -2.09, 0.12, 0.7, 0.08, 1],
    [0.51, 8.92, -9.08, 1.12, -1.21, 0.16, 0.74, 0.08, 1],
  ] },
  { thick: 0.14, line: [[0.8, 8.06, -6.11], [1.46, 8.52, -6.68], [2.16, 8.89, -7.47], [2.78, 9.54, -8.52]], pads: [
    [2.78, 9.81, -8.38, 1.32, -1.22, 0.16, 0.74, 0.08, 2],
    [3.21, 9.58, -9.02, 0.82, -1.18, -0.12, 0.5, 0.26, 2],
    [3.08, 9.47, -7.99, 0.86, -0.67, 0.12, 0.6, 0.06, 1],
    [2.06, 9.66, -8.71, 1.06, -1.57, 0.24, 0.7, 0, 2],
  ] },
  { thick: 0.11, line: [[0.78, 9.52, -7.6], [1.26, 9.85, -7.15], [2.07, 10.07, -7], [2.93, 10.58, -7.32]], pads: [
    [2.98, 10.72, -7.36, 1.16, -0.89, 0.1, 0.48, 0.1, 2],
    [2.79, 10.45, -7.61, 0.92, -0.9, 0.04, 0.46, 0.12, 1],
    [2.28, 10.41, -5.91, 0.9, 0.58, 0.16, 0.46, 0.06, 2],
  ] },
  { thick: 0.1, line: [[0.54, 9.4, -7.79], [0.06, 10.08, -8.81], [-0.47, 10.43, -10.2], [-0.93, 11.2, -11.82]], pads: [
    [-0.81, 11.41, -11.55, 1.4, -1.44, 0.1, 0.74, 0.14, 1],
    [-0.57, 11.28, -12.43, 0.9, -1.36, -0.08, 0.48, 0.26, 2],
    [-0.71, 11.18, -11.19, 1.16, -1.72, 0.18, 0.76, 0.04, 2],
    [-1.45, 11.43, -12.62, 1.02, -1.88, 0.06, 0.44, 0.16, 2],
    [-1.79, 11.1, -10.35, 1.05, -2.56, 0.16, 0.7, 0.04, 2],
  ] },
  { thick: 0.09, line: [[0.96, 10.33, -8.86], [1.42, 10.65, -9.21], [1.7, 10.96, -9.83], [1.72, 11.38, -10.64]], pads: [
    [1.73, 11.59, -10.61, 1.18, -1.75, 0.16, 0.74, 0.04, 2],
    [1.55, 11.53, -10.6, 0.92, -1.74, 0.2, 0.68, 0, 1],
    [2.5, 11.38, -9.94, 0.82, -0.69, 0.24, 0.6, 0, 2],
  ] },
  { thick: 0.08, line: [[0.81, 10.57, -9.26], [0.67, 10.99, -9.99], [0.72, 11.3, -10.92], [0.48, 11.92, -11.92]], pads: [
    [0.53, 12, -11.6, 1.36, -1.33, 0.14, 0.78, 0.06, 2],
    [0.38, 12.06, -12.73, 1.02, -1.69, -0.02, 0.46, 0.18, 2],
    [0.88, 11.81, -11.42, 0.95, -1.49, 0.2, 0.72, 0, 1],
    [-0.14, 11.8, -10.83, 1, -2.45, 0.2, 0.72, 0, 2],
  ] },
  { thick: 0.09, line: [[0.86, 10.9, -9.45], [0.85, 11.35, -9.85], [0.83, 11.75, -10.2], [0.81, 12.2, -10.5]], pads: [
    [0.81, 12.34, -10.55, 1.15, -1.8, 0.14, 0.72, 0.06, 2],
  ] },
];

/** Those limbs and pads, in few triangles. `place` puts a point of the close drawing where the trunk of this one stands. */
function windblownCrown(builder: Builder, trunk: number, tone: string, place: (at: Triple, limb: Triple) => Triple, axis: (height: number) => Triple, squeeze: number): void {
  const washes = [['#33483a', '#3f5634', '#526838'], ['#2f4640', '#3a5240', '#4d6540']];
  for (const { thick, line, pads } of LEANING_CROWN) {
    // Three-sided, and bent as the close one is. It starts inside the trunk.
    const [bark, ...rest] = line;
    const heart = axis(bark[1]);
    const points = [[(bark[0] + heart[0]) / 2, bark[1] - 0.06, (bark[2] + heart[2]) / 2] as Triple, ...rest].map((point) => new THREE.Vector3(...place(point, bark)));
    const wood = (spots: THREE.Vector3[], girths: number[]): void => builder.grid(spots.map((point, step) => {
      const along = spots[Math.min(spots.length - 1, step + 1)].clone().sub(spots[Math.max(0, step - 1)]).normalize();
      const aside = along.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
      const top = aside.clone().cross(along);
      const girth = girths[step] * thick;
      return Array.from({ length: 4 }, (_, side) => point.clone().addScaledVector(top, girth * Math.cos((side * Math.PI * 2) / 3)).addScaledVector(aside, -girth * Math.sin((side * Math.PI * 2) / 3)));
    }), () => tone, () => trunk, { kind: KIND.BARK, tex: (step, side) => [step * 0.5, side * thick * 1.6, 0, 0.3] });
    wood(points, [1.25, 0.86, 0.56, 0.2]);
    const id = nextId();
    pads.forEach(([x, y, z, size, way, tilt, deep, droop, light], index) => {
      const random = seededRandom(Math.round(97 * (x + 3 * y + 7 * z)));
      const centre = place([x, y, z], bark);
      const ahead = Math.cos(way);
      const across = Math.sin(way);
      // One that lies beside its limb hangs on a fork of it. It leaves the limb a little before the place nearest to the pad.
      const middle = new THREE.Vector3(...centre);
      const spots = Array.from({ length: 31 }, (_, spot) => points[Math.floor(spot / 10)].clone().lerp(points[Math.min(3, Math.floor(spot / 10) + 1)], (spot % 10) / 10));
      const nearest = spots.reduce((best, spot, k) => (spot.distanceTo(middle) < spots[best].distanceTo(middle) ? k : best), 0);
      if (spots[nearest].distanceTo(middle) > 0.68) wood([spots[Math.max(4, nearest - 5)], middle], [0.46, 0.16]);
      const round = needlePad(centre, size, size * deep * squeeze, 0.1, way);
      // Blunt to windward and drawn out to lee, tilted and hanging as the close pad is (`windPad`).
      const at = (px: number, py: number, pz: number): Triple => {
        const out = px * ahead + pz * across;
        const aside = pz * ahead - px * across;
        const u = out * (1 + 0.17 * out);
        const v = aside * (0.95 - 0.22 * out);
        return round.at(u * ahead - v * across, 0.04 + py + (tilt * out - droop * Math.max(0, out) ** 2) / deep - 0.24 * aside * aside, u * across + v * ahead) as Triple;
      };
      softCap(builder, id, washes[(index + (y > 8 ? 1 : 0)) % 2][light], KIND.NEEDLE, { at, heart: round.heart }, way + 6 * random(), random, size > 1.12 ? 5 : 4);
    });
  }
}

/**
 * One of the three old pines from across the lake: the trunk and every limb of the drawing you walk up to
 * (beta/art/woods.ts), with its three or four pads of needles on each, so nothing jumps where the two change places.
 *
 * Outside the beta this is also the drawing you walk up to (`near`). There the trunk keeps to the line and the girth
 * that the rules hold people off (`LANDMARK_FOOTPRINTS`), and only its limbs and needles come from the table. Up to
 * `full` metres it has all its girth, and above that it thins.
 */
function farPine(builder: Builder, kind: keyof typeof OLD_PINES, near?: { spine: Triple[]; radius: number; full?: number }): (share: number) => Triple {
  const { stem, radius, squeeze, limbs } = OLD_PINES[kind];
  const stand = ([x, y, z]: Triple): Triple => [x, (y + LANDMARK_SUNK) * squeeze, z];
  const line = near && new THREE.CatmullRomCurve3(near.spine.map((point) => new THREE.Vector3(...point)));
  // Limbs leave the near trunk at the heights they leave the far one.
  const bole = (share: number): Triple => {
    const far = stand(stem(share));
    if (!line) return far;
    let low = 0;
    let high = 1;
    for (let halving = 0; halving < 14; halving += 1) {
      const middle = (low + high) / 2;
      if (line.getPoint(middle).y < far[1]) low = middle;
      else high = middle;
    }
    return line.getPoint(low).toArray() as Triple;
  };
  const trunk = nextId();
  // Umber at the foot, russet up the bole, cinnamon at the top.
  const bark = ['#5c4030', '#6b4635', '#784d37', '#85553a', '#925e3d', '#9b643f'];
  if (near) {
    const start = builder.c.length;
    builder.tube(near.spine, near.radius, bark[1], { steps: near.spine.length * 5, kind: KIND.BARK, id: trunk }, 8);
    const top = near.spine[near.spine.length - 1][1];
    const full = near.full ?? FULL;
    const rings = line!.getSpacedPoints(near.spine.length * 5);
    for (let corner = start; corner < builder.c.length; corner += 3) {
      const height = Math.max(0, builder.p[corner + 1] / top);
      builder.c[corner] *= 0.92 + 0.42 * height;
      builder.c[corner + 1] *= 0.94 + 0.27 * height;
      // A tube keeps one girth. Draw each ring in toward the middle, from `full` to the top.
      const skin = new THREE.Vector3().fromArray(builder.p, corner);
      const middle = rings.reduce((nearest, ring) => (ring.distanceToSquared(skin) < nearest.distanceToSquared(skin) ? ring : nearest));
      const thin = THREE.MathUtils.clamp((middle.y - full) / (top - full), 0, 1);
      skin.lerp(middle, TAPER * thin).toArray(builder.p, corner);
    }
  } else {
    const steps = 6;
    const sides = 5;
    const skin = Array.from({ length: steps + 1 }, (_, ring) => {
      const share = ring / steps;
      const girth = radius * (1 - 0.77 * share + 0.39 * (1 - share) ** 15);
      return Array.from({ length: sides + 1 }, (_unused, side) => new THREE.Vector3(...stand(reach3(stem(share), girth, (side / sides) * Math.PI * 2, share === 0 ? -0.4 : 0))));
    });
    // The strike charred all but the east side of the struck pine.
    const charred = (side: number): boolean => kind === 'struck_pine' && Math.cos(((side + 0.5) / sides) * Math.PI * 2 + 0.12) < 0.34;
    builder.grid(skin, (ring, side) => (charred(side) ? (ring % 2 ? WILD.charGrey : WILD.char) : bark[Math.floor((ring / steps) * bark.length)]), () => trunk, {
      kind: KIND.BARK,
      // The grain of the leaning one runs up its stem. On the others it still lies across.
      ...(kind === 'leaning_pine' && { tex: (ring: number, side: number): [number, number, number, number] => [(ring / steps) * 6.4, side * radius * 0.83, 0, 0.3] }),
    });
  }
  if (kind === 'leaning_pine') {
    // Its limbs and pads are the close ones, moved over by as much as the near trunk stands beside the far one.
    const { height } = OLD_PINES.leaning_pine;
    const place = (point: Triple, limb: Triple): Triple => {
      const at = stand(point);
      if (!line) return at;
      const [here, there] = [bole(limb[1] / height), stand(stem(limb[1] / height))];
      return [at[0] + here[0] - there[0], at[1], at[2] + here[2] - there[2]];
    };
    windblownCrown(builder, trunk, bark[3], place, (at) => stem(at / height) as Triple, squeeze);
    return bole;
  }
  const washes = [['#374c33', '#425a32'], ['#33493a', '#3d543e']];
  limbs.forEach(([share, bearing, length, lift, light, fill]) => {
    const root = bole(share);
    const id = nextId();
    const wash = washes[Math.sin(bearing * 2.36 + stem(share)[1]) > 0.27 ? 1 : 0];
    const thick = Math.min(0.062 + 0.036 * length, 0.56 * (near?.radius ?? radius) * (1 - 0.7 * share));
    builder.beam(root, reach3(root, length * 0.92, bearing, lift * squeeze), thick, bark[3], { r2: 0.03, kind: KIND.BARK, id: trunk }, near ? 5 : 3);
    // The limb sags, forks to both sides and turns up at its tip, as it does close by (`spray` in beta/art/woods.ts).
    const skew = 0.39 * Math.sin(bearing * 1.73 + length * 0.67);
    const joint = reach3(root, length * 0.47, bearing + 0.12 + skew * 0.34, (lift * 0.44 - 0.16 + skew * 0.27) * squeeze);
    const elbow = reach3(root, length * 0.75, bearing - 0.06 + skew * 0.21, (lift * 0.56 - 0.11 + skew * 0.19) * squeeze);
    for (const side of [-1, 1]) {
      const along = (0.11 + side * (0.07 + 0.2 * skew)) / 0.28;
      const fork: Triple = [joint[0] + (elbow[0] - joint[0]) * along, joint[1] + (elbow[1] - joint[1]) * along, joint[2] + (elbow[2] - joint[2]) * along];
      const end = reach3(fork, (0.43 + 0.12 * side * skew) * length, bearing + side * (1.04 + skew), (lift * 0.36 + 0.19 + side * skew) * squeeze);
      needleCloud(builder, end, (0.3 * length + 0.19) * fill, wash[light], bearing + side * 0.76, id);
    }
    needleCloud(builder, reach3(root, length, bearing, lift * squeeze), (0.3 * length + 0.3) * fill, wash[light], bearing, id);
    if (skew > -0.19) needleCloud(builder, [joint[0], joint[1] + 0.06, joint[2]], (0.19 * length + 0.21) * fill, wash[light], bearing, id);
  });
  return bole;
}

/** The pines used to draw their limbs from the landmark's own dice. Roll the same number, so every chip, splinter
 * and stone that comes after them still lies where the rules know it. */
function skip(random: () => number, rolls: number): void {
  for (let roll = 0; roll < rolls; roll += 1) random();
}

/** A fallen pine: a tube of a trunk along `spine` and the bare limbs still on it. */
function deadPine(builder: Builder, spine: Triple[], radius: number, random: () => number, detail: boolean, from: number, limbs: number, tone: string = PAL.bark): void {
  builder.tube(spine, radius, tone, { steps: detail ? spine.length * 5 : spine.length * 2, kind: KIND.BARK }, detail ? 8 : 6);
  const curve = new THREE.CatmullRomCurve3(spine.map((point) => new THREE.Vector3(...point)));
  for (let limb = 0; limb < limbs; limb += 1) {
    const share = from + (limb / limbs) * (0.98 - from);
    const at = curve.getPoint(share);
    const angle = limb * 2.4 + random() * 0.6;
    const reach = (2.6 - share * 1.6) * (0.8 + random() * 0.4);
    const tip: Triple = [at.x + Math.cos(angle) * reach, at.y + 0.3 + random() * 0.3, at.z + Math.sin(angle) * reach];
    builder.beam([at.x, at.y, at.z], tip, radius * 0.22, tone, { r2: 0.03, kind: KIND.BARK }, 5);
  }
}

/**
 * A hull lofted as one skin: `length` along z, ends pointed, `beam` across, `depth` from gunwale to keel.
 * `colourAt(along, around)` picks each cell's wash (null leaves a hole); `around` runs 0 (port gunwale) to 1
 * (starboard gunwale) through the keel. `flat` widens the bottom (a pointer is flat-bottomed, a canoe round).
 */
function hullSkin(
  builder: Builder, length: number, beam: number, depth: number, colourAt: (along: number, around: number) => string | null,
  options: { flat?: number; sheer?: number; inset?: number; steps?: [number, number]; id?: number; kind?: PieceOptions['kind'] } = {},
): { gunwale: (along: number, side: number) => Triple } {
  const [alongSteps, aroundSteps] = options.steps ?? [16, 8];
  const flat = options.flat ?? 0;
  const sheer = options.sheer ?? 0.25;
  const inset = options.inset ?? 0;
  const halfBeam = (along: number): number => Math.max(0.015, (beam / 2 - inset) * Math.pow(Math.max(0, 1 - (2 * along - 1) ** 2), 0.62));
  const top = (along: number): number => depth + sheer * (2 * along - 1) ** 4;
  const keel = (along: number): number => (depth - inset) * (1 - 0.3 * (2 * along - 1) ** 6);
  const points: THREE.Vector3[][] = [];
  for (let i = 0; i <= alongSteps; i += 1) {
    const along = i / alongSteps;
    const row: THREE.Vector3[] = [];
    for (let j = 0; j <= aroundSteps; j += 1) {
      const angle = -Math.PI / 2 + (j / aroundSteps) * Math.PI;
      const across = Math.sin(angle) * (1 - flat) + Math.sign(Math.sin(angle)) * Math.min(1, Math.abs(Math.sin(angle)) * 3) * flat;
      row.push(placed(builder, new THREE.Vector3(halfBeam(along) * Math.max(-1, Math.min(1, across)), top(along) - keel(along) * Math.cos(angle) ** (1 - flat * 0.7), (along - 0.5) * length)));
    }
    points.push(row);
  }
  const id = options.id ?? nextId();
  builder.grid(points, (i, j) => colourAt(i / alongSteps, j / aroundSteps), () => id, { kind: options.kind ?? KIND.PAINT });
  return { gunwale: (along, side) => [side * halfBeam(along), top(along), (along - 0.5) * length] };
}

/**
 * A grid's point where `moved` puts it. `builder.grid` reads only the builder's root, not the move `moved` sets, so a
 * surface drawn inside `moved` would stay where it was while its boxes and beams moved.
 */
const placed = (builder: Builder, point: THREE.Vector3): THREE.Vector3 => (builder.base ? point.applyMatrix4(builder.base) : point);

/** One cross-section of a loft along z: middle at (`x`, `y`), half `w` across and half `h` high. */
export interface Section { z: number; x?: number; y: number; w: number; h: number }

/**
 * A closed body lofted along z through rounded-box sections (a superellipse of power `power`): a fuselage, a float.
 * `colourAt` gets the share along (0 at the first section) and the angle round (0 at +x, up through +y).
 */
export function loft(
  builder: Builder, sections: readonly Section[], around: number, colourAt: (along: number, angle: number) => string | null,
  options: { power?: number; id?: number; kind?: PieceOptions['kind']; keel?: number } = {},
): number {
  const power = options.power ?? 2.6;
  const bend = (value: number): number => Math.sign(value) * Math.abs(value) ** (2 / power);
  const points = sections.map((section) => Array.from({ length: around + 1 }, (_, j) => {
    const angle = (j / around) * Math.PI * 2;
    const below = Math.sin(angle) < 0 ? -Math.sin(angle) : 0;
    // A V under a float: the bottom drops toward its middle line.
    const keel = (options.keel ?? 0) * below * (1 - Math.abs(Math.cos(angle)));
    return placed(builder, new THREE.Vector3((section.x ?? 0) + bend(Math.cos(angle)) * section.w, section.y + bend(Math.sin(angle)) * section.h - keel, section.z));
  }));
  const id = options.id ?? nextId();
  builder.grid(points, (i, j) => colourAt((i + 0.5) / (sections.length - 1), ((j + 0.5) / around) * Math.PI * 2), () => id, { kind: options.kind ?? KIND.PAINT });
  return id;
}

/** One station of a flying surface: its leading edge, which way the chord runs, which way is up off it, how long and thick. */
export interface Station { lead: Triple; chord: number; thick: number }

/**
 * A wing, a tailplane or a fin: a thin cambered aerofoil lofted through `stations`. The chord runs along
 * `chordAxis` and the thickness along `upAxis` (unit vectors). The lower face is flatter than the upper.
 */
export function foil(
  builder: Builder, stations: readonly Station[], chordAxis: Triple, upAxis: Triple, around: number, colourAt: (along: number, upper: boolean) => string | null,
  options: { id?: number } = {},
): number {
  const points = stations.map((station) => Array.from({ length: around + 1 }, (_, j) => {
    const angle = (j / around) * Math.PI * 2;
    // 0 at the trailing edge, round over the top to the leading edge, and back under.
    const u = (1 + Math.cos(angle)) / 2;
    const side = -Math.sin(angle);
    const thickness = station.thick * Math.sqrt(Math.max(0, 1 - u)) * (1 - 0.2 * (1 - u)) * 1.6;
    const off = side > 0 ? side * thickness : side * thickness * 0.35;
    return placed(builder, new THREE.Vector3(
      station.lead[0] + chordAxis[0] * station.chord * u + upAxis[0] * off,
      station.lead[1] + chordAxis[1] * station.chord * u + upAxis[1] * off,
      station.lead[2] + chordAxis[2] * station.chord * u + upAxis[2] * off,
    ));
  }));
  const id = options.id ?? nextId();
  builder.grid(points, (i, j) => colourAt((i + 0.5) / (stations.length - 1), Math.sin(((j + 0.5) / around) * Math.PI * 2) < 0), () => id, { kind: KIND.PAINT });
  return id;
}

/** A point of the plane's own frame carried through a matrix, as a triple. */
const through = (matrix: THREE.Matrix4, point: Triple): Triple => {
  const moved = new THREE.Vector3(...point).applyMatrix4(matrix);
  return [moved.x, moved.y, moved.z];
};

/** A pile of rounded stones, course on course, narrowing to a top. */
function stonePile(builder: Builder, x: number, z: number, height: number, foot: number, random: () => number, detail: boolean): number {
  const tones = [WILD.cairn, WILD.cairnDark, PAL.granite, PAL.graniteDark, '#b9b1a5'];
  const courses = detail ? 9 : 5;
  let y = 0;
  for (let course = 0; course < courses; course += 1) {
    const share = course / courses;
    const ring = foot * (1 - share * 0.78);
    const size = (height / courses) * (detail ? 0.9 : 1.05);
    const count = Math.max(1, Math.round((ring * 6.3) / (size * 1.5)));
    for (let stone = 0; stone < count; stone += 1) {
      const angle = (stone / count) * Math.PI * 2 + course * 0.7 + random() * 0.3;
      const reach = count === 1 ? 0 : ring * (0.75 + random() * 0.2);
      builder.sphere(size * (0.62 + random() * 0.18), tones[Math.floor(random() * tones.length)], {
        pos: [x + Math.cos(angle) * reach, y + size * 0.45, z + Math.sin(angle) * reach], scale: [1.25, 0.72, 1.05], rot: [random(), angle, random() * 0.3], kind: KIND.STONE,
      }, detail ? 7 : 5);
    }
    if (count > 2) builder.sphere(ring * 0.8, tones[course % tones.length], { pos: [x, y + size * 0.4, z], scale: [1, 0.55, 1], kind: KIND.STONE }, 6);
    y += size * 0.82;
  }
  return y;
}

/** Board-and-batten walls round a rectangle: `width` across x, `depth` along z, `height` to the eaves. */
function battenWalls(builder: Builder, width: number, depth: number, height: number, tone: string, detail: boolean, centre: [number, number] = [0, 0]): void {
  const [cx, cz] = centre;
  builder.box(width, height + 0.5, depth, tone, { pos: [cx, height / 2 - 0.25, cz], kind: KIND.SIDING, seed: 0.3 });
  if (!detail) return;
  for (const side of [-1, 1]) {
    for (let x = -width / 2 + 0.3; x < width / 2; x += 0.55) builder.box(0.06, height, 0.04, TONE.boardDark, { pos: [cx + x, height / 2, cz + side * (depth / 2 + 0.02)], kind: KIND.WOOD });
    for (let z = -depth / 2 + 0.3; z < depth / 2; z += 0.55) builder.box(0.04, height, 0.06, TONE.boardDark, { pos: [cx + side * (width / 2 + 0.02), height / 2, cz + z], kind: KIND.WOOD });
  }
}

/** A stovepipe through a roof, a tin cap on it. */
function stovepipe(builder: Builder, x: number, y: number, z: number, height: number, lean = 0): void {
  builder.beam([x, y, z], [x + lean, y + height, z], 0.1, PAL.iron, { kind: KIND.METAL }, 8);
  builder.cone(0.2, 0.14, PAL.iron, { pos: [x + lean, y + height + 0.12, z], kind: KIND.METAL }, 8);
}

/** A stack of split firewood against a wall, along x. */
function woodpile(builder: Builder, x: number, z: number, length: number, rows: number): void {
  const tones = [PAL.woodLight, PAL.wood, '#c9a877', TONE.board];
  for (let row = 0; row < rows; row += 1) {
    for (let piece = 0; piece < Math.round(length / 0.2); piece += 1) {
      builder.beam([x - length / 2 + piece * 0.2 + (row % 2) * 0.1, 0.1 + row * 0.18, z - 0.25], [x - length / 2 + piece * 0.2 + (row % 2) * 0.1, 0.1 + row * 0.18, z + 0.25], 0.09, tones[(piece + row) % 4], { r2: 0.085, kind: KIND.WOOD }, 5);
    }
  }
}

/** A plain dock: a boardwalk down the bank on the rules' own ground, then a pier out over the water to a T-head. */
function plainDock(builder: Builder, detail: boolean): void {
  const site = siteOf('dock');
  const shore = BELL_SHORE, end = BELL_END;
  const deckAt = (z: number): number => Math.max(site.ground(0, z) + 0.3, site.water + 0.6);
  const tones = [...WHARF_BOARDS, '#ad9579', '#a47d58', '#bb936b'];
  const grain = seededRandom(2191);
  const board = detail ? .375 : 2.5;
  // The striped T-head includes the final 5.5 metres of the boardwalk.
  const join = detail ? end - 5.5 : end;
  for (let z = -1, index = 0; z < join; z += board, index += 1) {
    const next = Math.min(join, z + board);
    const width = 1.94 + (detail ? grain() * .095 : 0);
    const length = next - z - (detail ? .019 : 0);
    const start = deckAt(z), finish = deckAt(next);
    const colour = tones[Math.floor(grain() * tones.length)];
    builder.plank([0, start, z], [0, finish, z + length], width, .07, colour, { kind: KIND.WOOD, axis: 0 });
    if (detail) boardWear(builder, z, length, start, finish, width, index);
  }
  if (!detail) builder.box(5.6, 0.08, 1.9, tones[0], { pos: [0, deckAt(end), end + 0.9], kind: KIND.DRIFT, axis: 0 });
  for (let z = 0; z <= join; z += 2.5) {
    const afloat = z > shore - 1;
    const foot = afloat ? site.water - 2 : site.ground(0, z) - 0.6;
    for (const side of [-1, 1]) builder.beam([side * 0.9, foot, z], [side * 0.9, deckAt(z) + (afloat && z % 5 === 0 ? 0.75 : -0.02), z], 0.085, PAL.woodDark, { kind: KIND.BARK }, 6);
  }
  if (detail) {
    landing(builder, site.water, end);
    for (const side of [-1, 1]) builder.beam([side * .92, deckAt(shore) - .12, shore - 2], [side * .92, deckAt(join) - .12, join], .05, '#a39a8a', { kind: KIND.DRIFT }, 5);
  } else {
    for (const x of [-2.6, 2.6]) for (const z of [end + .1, end + 1.7]) builder.beam([x, site.water - 2, z], [x, deckAt(end) + .9, z], .1, PAL.woodDark, { kind: KIND.BARK }, 6);
  }
}

/** Where the rules' ground under a dock-like thing first goes under the water, metres along its +z. */
function shoreOf(site: ReturnType<typeof siteOf>): number {
  for (let z = 0; z < 60; z += 0.5) if (site.ground(0, z) < site.water) return z;
  return 30;
}

/**
 * A log-drive pointer: long, narrow, pointed at both ends, flat bottomed, her planks sprung and gapped. She was painted
 * the drive's red once: faded to a dull brick, flaked back to grey wood in patches, so she reads from the water against
 * the grey skids she lies on.
 */
function pointer(builder: Builder, length: number, detail: boolean, sunk = false): void {
  const beam = length * 0.22;
  const depth = length * 0.09;
  const red = ['#9a5a48', '#8c5243', '#a3654f', '#93573f'];
  const grey = [WILD.logGrey, '#9c9184', '#867b70', '#a69b8c'];
  const flaked = (along: number, around: number): boolean => (Math.floor(along * 13) * 5 + Math.floor(around * 9) * 3) % 7 === 0;
  const plankAt = (along: number, around: number): string => (flaked(along, around) ? grey : red)[Math.floor(around * 8) % 4];
  const sprung = (along: number, around: number): boolean => detail && !sunk && ((Math.floor(along * 16) * 7 + Math.floor(around * 8) * 3) % 11 === 0) && along > 0.15 && along < 0.85;
  const skin = hullSkin(builder, length, beam, depth, (along, around) => (sprung(along, around) ? null : sunk && around > 0.3 && around < 0.7 ? WILD.mud : plankAt(along, around)), { flat: 0.75, sheer: depth * 1.1, steps: detail ? [16, 8] : [8, 4], kind: KIND.WOOD });
  for (const side of [-1, 1]) {
    const rail: Triple[] = [];
    for (let i = 0; i <= 8; i += 1) rail.push(skin.gunwale(i / 8, side));
    builder.tube(rail, 0.045, PAL.woodDark, { kind: KIND.WOOD, steps: detail ? 24 : 8 }, 5);
  }
  if (!detail) return;
  // Ribs where the planks have sprung, and two thwarts.
  for (let rib = 2; rib <= 14; rib += 2) {
    const along = rib / 16;
    const [px, py, pz] = skin.gunwale(along, -1);
    const [sx] = skin.gunwale(along, 1);
    builder.tube([[px * 0.96, py - 0.02, pz], [px * 0.7, 0.04, pz], [sx * 0.7, 0.04, pz], [sx * 0.96, py - 0.02, pz]], 0.025, PAL.woodDark, { kind: KIND.WOOD, steps: 8 }, 4);
  }
  for (const along of [0.35, 0.65]) {
    const [px, py, pz] = skin.gunwale(along, -1);
    builder.box(Math.abs(px) * 2, 0.05, 0.18, WILD.logGrey, { pos: [0, py - 0.08, pz], kind: KIND.WOOD });
  }
}

export const WILDS: Partial<Record<LandmarkKind, LandmarkBuilder>> = {
  /**
   * The hunt shack at Chopping Block: four log walls, the north half of its pole-and-shake roof still on, the
   * south half fallen in. The long walls have lost their middle logs and the south gable has come down, so what
   * the rules keep under the roof shows from both sides and the south. The ridge pole holds, propped. Outside, the
   * chopping block with the hatchet head sunk in it, the handle rotted clean away.
   */
  cabin_roof: (builder, detail) => {
    const half = 2.6;
    const long = 2.75;
    const tones = [WILD.log, WILD.logPale, '#65544a', WILD.logPale];
    const course = 0.27;
    const id = nextId();
    for (let row = 0; row < 12; row += 1) {
      const y = -1.15 + row * course;
      if (!detail && row % 2) continue;
      const radius = detail ? 0.14 : 0.2;
      // Long walls (along z): their middle bay has fallen in above the sixth course.
      for (const side of [-1, 1]) {
        const x = side * half;
        if (row <= 5) log(builder, [x, y, -long - 0.25], [x, y, long + 0.25], radius, tones[row % 4], detail, id);
        else {
          log(builder, [x, y, -long - 0.25], [x, y, -1.15], radius, tones[row % 4], detail, id);
          if (row <= 9) log(builder, [x, y, 1.15], [x, y, long + 0.25], radius, tones[(row + 1) % 4], detail, id);
        }
      }
      // The north end, with its door; the south end down to four courses.
      const ny = y + course / 2;
      if (row < 5 || row > 10) log(builder, [-half - 0.25, ny, -long], [half + 0.25, ny, -long], radius, tones[(row + 2) % 4], detail, id);
      else for (const side of [-1, 1]) log(builder, [side * 0.5, ny, -long], [side * (half + 0.25), ny, -long], radius, tones[(row + 2) % 4], detail, id);
      if (row <= 4) log(builder, [-half - 0.25, ny, long], [half + 0.25, ny, long], radius, tones[(row + 3) % 4], detail, id);
    }
    const eaves = -1.15 + 11 * course + 0.14;
    const rise = RIDGE_Y - 0.05 - eaves;
    // The north gable's triangle, then the roof that is still on over it.
    gableEnd(builder, half * 2, eaves, rise, -long, WILD.log, { courses: detail ? 5 : 2, kind: KIND.BARK });
    moved(builder, new THREE.Matrix4().makeRotationX(-0.05).setPosition(0, 0.02, 0), () => gable(builder, half * 2 + 0.2, 2.2, eaves, rise, TONE.shingleDark, { centre: [0, -long + 1], overhang: 0.35, ridge: WILD.log }));
    log(builder, [0, RIDGE_Y - 0.05, -long - 0.4], [0, RIDGE_Y - 0.05, 2.45], 0.13, WILD.log, detail, id);
    builder.beam([2.2, -0.3, 2.45], [0.1, RIDGE_Y - 0.12, 2.42], 0.08, PAL.bark, { kind: KIND.BARK }, 6);
    // The south half's rafters, bare, and the fallen slope lying inside along the west wall.
    for (const z of [1.45, 2.35]) for (const side of [-1, 1]) builder.beam([0, RIDGE_Y - 0.1, z], [side * (half + 0.2), eaves - 0.1, z], 0.05, PAL.bark, { kind: KIND.BARK }, 5);
    builder.box(1.8, 0.1, 2, TONE.shingle, { pos: [-1.95, 0.95, 1.65], rot: [0, 0, 1.15], kind: KIND.SHINGLE });
    if (detail) for (const [x, z, turn] of [[1.2, 1.3, 0.4], [1.6, 0.6, -0.3], [0.9, 2.0, 1.1], [-0.6, -0.3, 0.7]]) builder.box(0.5, 0.04, 0.9, TONE.shingle, { pos: [x, 0.05, z], rot: [0.1, turn, 0.05], kind: KIND.SHINGLE });
    // The chopping block, out by the north-east corner.
    builder.cyl(0.42, 0.5, 0.62, PAL.bark, { pos: [3.9, 0.25, -3.8], kind: KIND.BARK }, 10);
    builder.cyl(0.41, 0.41, 0.03, WILD.logEnd, { pos: [3.9, 0.57, -3.8], kind: KIND.WOOD }, 10);
    if (!detail) return;
    builder.box(0.05, 0.16, 0.13, PAL.rustDark, { pos: [3.86, 0.6, -3.8], rot: [0, 0.4, 0.5], kind: KIND.METAL });
    builder.cyl(0.38, 0.38, 0.005, PAL.wood, { pos: [3.9, 0.59, -3.8], flat: true, kind: KIND.PLAIN }, 10);
    // Logs fallen out of the walls, the door off its pegs, a snowshoe on its nail, the stovepipe through the roof.
    log(builder, [half + 0.4, 0.14, -0.7], [half + 1.5, 0.14, 1.4], 0.14, WILD.logPale, detail);
    log(builder, [half + 0.2, 0.42, -0.4], [half + 0.9, 0.16, 1.6], 0.14, WILD.log, detail);
    log(builder, [-half - 0.5, 0.14, -0.9], [-half - 1.2, 0.14, 1.2], 0.14, WILD.log, detail);
    log(builder, [-1.8, 0.14, long + 0.6], [1.2, 0.14, long + 1.1], 0.14, WILD.logPale, detail);
    log(builder, [1.6, 0.4, long + 0.45], [3.2, 0.14, long + 1.45], 0.14, WILD.log, detail);
    builder.box(0.95, 1.8, 0.07, TONE.door, { pos: [1.15, 0.88, -long - 0.28], rot: [0.1, 0.06, 0.03], kind: KIND.WOOD });
    moved(builder, turnY(0, -1.6, 1.3, -long - 0.17), () => {
      builder.torus(0.22, 0.025, PAL.woodLight, { pos: [0, 0, 0], scale: [1, 2, 1], kind: KIND.WOOD }, 10);
      for (const y of [-0.15, 0.05, 0.25]) builder.beam([-0.2, y, 0], [0.2, y, 0], 0.008, PAL.cream, PEN, 3);
    });
    stovepipe(builder, 1.3, eaves + 0.7, -long + 1.2, 1.2, -0.12);
    builder.cyl(0.55, 0.6, 0.12, PAL.iron, { pos: [1.4, 0.06, -1.3], kind: KIND.METAL }, 10);
    builder.box(0.7, 0.55, 0.5, PAL.iron, { pos: [1.4, 0.4, -1.6], kind: KIND.METAL });
  },

  /** The depot's tool shed: grey board walls, a rusted tin roof, the doors propped open on the dark inside, pike poles and the pry bar on the wall. */
  boathouse: (builder, detail) => {
    const cx = -3.6;
    const cz = 0.2;
    const width = 3.8;
    const depth = 4.6;
    const front = cz - depth / 2;
    // Walls: the back and sides whole, the front only its corners and lintel, so the doorway stands open.
    builder.box(width, 2.7, 0.14, '#9a9184', { pos: [cx, 1.1, cz + depth / 2], kind: KIND.SIDING, seed: 0.2 });
    for (const side of [-1, 1]) builder.box(0.14, 2.7, depth, '#958c7f', { pos: [cx + side * width / 2, 1.1, cz], kind: KIND.SIDING, seed: 0.4 });
    for (const side of [-1, 1]) builder.box(0.7, 2.7, 0.14, '#9a9184', { pos: [cx + side * (width / 2 - 0.35), 1.1, front], kind: KIND.SIDING });
    builder.box(width, 0.5, 0.14, '#9a9184', { pos: [cx, 2.2, front], kind: KIND.SIDING });
    gableEnd(builder, width, 2.45, 1.2, front, '#9a9184', { x: cx, courses: detail ? 4 : 2, kind: KIND.SIDING });
    gableEnd(builder, width, 2.45, 1.2, cz + depth / 2, '#9a9184', { x: cx, courses: detail ? 4 : 2, kind: KIND.SIDING });
    gable(builder, width + 0.1, depth, 2.45, 1.2, WILD.tin, { centre: [cx, cz], overhang: 0.35, kind: KIND.METAL, ridge: WILD.tinDark });
    if (!detail) return;
    // The dark inside, a shelf across the back wall, the doors: one swung wide, one propped with a stick.
    builder.box(width - 0.3, 2.3, 0.04, '#3f3a36', { pos: [cx, 1.15, cz + depth / 2 - 0.1], flat: true, kind: KIND.PLAIN });
    builder.box(width - 0.4, 0.05, 0.4, TONE.board, { pos: [cx, 1.4, cz + depth / 2 - 0.3], kind: KIND.WOOD });
    for (const [x, tone] of [[-0.9, PAL.tin], [-0.4, PAL.rust], [0.5, '#6f7d6a']] as const) builder.cyl(0.12, 0.12, 0.25, tone, { pos: [cx + x, 1.55, cz + depth / 2 - 0.3], kind: KIND.METAL }, 8);
    builder.box(1.2, 1.95, 0.06, TONE.boardDark, { pos: [cx - width / 2 - 0.25, 0.97, front - 0.55], rot: [0, 1.15, 0], kind: KIND.WOOD });
    builder.box(1.2, 1.95, 0.06, TONE.boardDark, { pos: [cx + width / 2 - 0.2, 0.97, front - 0.6], rot: [0, -0.95, 0], kind: KIND.WOOD });
    builder.beam([cx + width / 2 - 0.55, 0, front - 1.1], [cx + width / 2 - 0.62, 0.9, front - 0.75], 0.025, PAL.woodDark, { kind: KIND.WOOD }, 4);
    // Pike poles and a peavey leaning on the east wall; the pry bar on its nail.
    for (const [z, tilt] of [[-0.8, 0.22], [-0.4, 0.18], [0.1, 0.25]] as const) {
      builder.beam([cx + width / 2 + 0.6, 0, cz + z], [cx + width / 2 + 0.1, 3.2, cz + z + tilt * 0.3], 0.03, PAL.woodLight, { kind: KIND.WOOD }, 5);
      builder.cone(0.035, 0.22, PAL.iron, { pos: [cx + width / 2 + 0.09, 3.3, cz + z + tilt * 0.3], kind: KIND.METAL }, 5);
    }
    builder.beam([cx + width / 2 + 0.55, 0, cz + 0.8], [cx + width / 2 + 0.12, 1.7, cz + 0.9], 0.04, PAL.wood, { kind: KIND.WOOD }, 5);
    builder.beam([cx + width / 2 + 0.12, 1.6, cz + 0.9], [cx + width / 2 + 0.3, 1.25, cz + 1.15], 0.018, PAL.iron, { kind: KIND.METAL }, 4);
    builder.beam([cx + width / 2 + 0.1, 1.2, cz + 1.5], [cx + width / 2 + 0.1, 2.0, cz + 1.55], 0.022, PAL.iron, { kind: KIND.METAL }, 5);
    builder.beam([cx + width / 2 + 0.1, 1.2, cz + 1.5], [cx + width / 2 + 0.12, 1.17, cz + 1.65], 0.02, PAL.iron, { kind: KIND.METAL }, 4);
    // A cracked window in the west wall, and a grindstone on its frame by the door.
    pane(builder, [cx - width / 2 - 0.08, 1.5, cz + 0.4], 0.7, 0.55, Math.PI / 2, { glass: TONE.glassDark, frame: '#bdb4a4' });
    builder.cyl(0.36, 0.36, 0.1, '#b0a99c', { pos: [cx - 1.2, 0.8, front - 1.3], rot: [0, 0, Math.PI / 2], kind: KIND.STONE }, 12);
    for (const side of [-1, 1]) builder.beam([cx - 1.2 + side * 0.25, 0, front - 1.3], [cx - 1.2 + side * 0.12, 0.8, front - 1.3], 0.03, PAL.woodDark, { kind: KIND.WOOD }, 4);
  },

  /**
   * Where a tool shed stands by it, the drive's skids: two grey timbers on sleepers down the bank, then out over the
   * water on stone-filled cribs, a pointer boat rotting on them, another sunk to her gunwales off the end. Anywhere
   * else a dock is the plain dock (Bell Dock's). Each dock is drawn on its own ground (`FITTED_KINDS`).
   */
  dock: (builder, detail) => {
    const site = siteOf('dock');
    if (!site.island?.landmarks.some((landmark) => landmark.kind === 'boathouse')) {
      plainDock(builder, detail);
      return;
    }
    const shore = shoreOf(site);
    const end = Math.ceil(shore) + 10;
    const topAt = (z: number): number => Math.max(site.ground(0, z) + 0.32, site.water + 0.6);
    const skidTone = ['#a59c90', '#b0a698', '#998f82'];
    const random = seededRandom(4127);
    // Each skid is hewn timbers laid end to end, each its own length and set by hand: a little off line, a little turned,
    // one end lower, a gap or a lap at each joint, one gone here and there. Their inner faces stay 0.93 to 1.0 m out
    // (where the rules' bank reads the deck). From the water a line of odd logs, not two rails (lore review 1, fix 8).
    for (const side of [-1, 1]) {
      let z = -1.5;
      let index = 0;
      while (z < end) {
        const length = 2.3 + random() * 1.5;
        const to = Math.min(end, z + length);
        // One end on its line, the other swung in or out: each timber turned its own way.
        const swung = 0.93 + (random() - 0.35) * 0.4;
        const inner = random() < 0.5 ? [0.93 + random() * 0.07, swung] : [swung, 0.93 + random() * 0.07];
        const width = 0.28 + random() * 0.09;
        const sag = [random() * 0.05, random() * 0.07];
        // Every seventh timber on one side has rotted away: the other side's carries the bank there.
        // Laid straight, a timber bridges the hollows and rests on the humps between its ends.
        let rise = 0;
        for (let share = 0.1; share < 1; share += 0.1) {
          const line = topAt(z) - sag[0] + (topAt(to) - sag[1] - topAt(z) + sag[0]) * share;
          rise = Math.max(rise, topAt(z + (to - z) * share) - line);
        }
        if (!(index % 7 === 3 && side === (index % 2 ? 1 : -1))) {
          builder.plank(
            [side * (inner[0] + width / 2), topAt(z) - 0.05 - sag[0] + rise, z],
            [side * (inner[1] + width / 2), topAt(to) - 0.05 - sag[1] + rise, to],
            width, 0.14 + random() * 0.05, skidTone[(index + (side > 0 ? 1 : 0)) % 3], { kind: KIND.DRIFT, axis: 2 },
          );
        }
        // A gap at most joints (the far drawing too: from the water, a broken line of logs, not a rail).
        z = to + (random() < 0.6 ? 0.25 + random() * 0.5 : -0.1);
        index += 1;
      }
    }
    // Round sleepers under them, few and rough: each its own girth, run out further on one side, skewed, one half sunk
    // in the bank. A skidway, not a track.
    for (let z = -0.6, index = 0; z < end; z += detail ? 3.1 + random() * 1.6 : 5.5, index += 1) {
      const skew = (random() - 0.5) * 0.7;
      const girth = 0.1 + random() * 0.08;
      const left = 1.2 + random() * 1.1;
      const right = 1.2 + random() * 1.1;
      const sunk = index % 4 === 2 ? 0.08 : 0;
      builder.beam([-left, topAt(z) - 0.33 - sunk, z - skew * left], [right, topAt(z) - 0.36 - sunk, z + skew * right], girth, index % 2 ? WILD.log : WILD.logPale, { r2: girth * (0.7 + random() * 0.2), kind: KIND.BARK }, 6);
    }
    // Log cribs filled with stone, under the skids where they leave the bank.
    for (let z = Math.max(1, shore - 2); z <= end; z += 4) {
      const top = topAt(z) - 0.27;
      const foot = site.water - 1.6;
      for (let course = foot; course < top; course += 0.3) {
        for (const side of [-1, 1]) builder.beam([side * 1.25, course, z - 0.9], [side * 1.25, course, z + 0.9], 0.13, course % 0.6 < 0.3 ? WILD.log : WILD.logPale, { kind: KIND.BARK }, 5);
        builder.beam([-1.4, course + 0.15, z + 0.75], [1.4, course + 0.15, z + 0.75], 0.13, WILD.log, { kind: KIND.BARK }, 5);
        builder.beam([-1.4, course + 0.15, z - 0.75], [1.4, course + 0.15, z - 0.75], 0.13, WILD.logPale, { kind: KIND.BARK }, 5);
      }
      if (detail) for (const [x, dz] of [[-0.4, -0.2], [0.35, 0.3], [0, -0.1]]) builder.sphere(0.32, PAL.granite, { pos: [x, top - 0.15, z + dz], scale: [1.2, 0.6, 1], kind: KIND.STONE }, 6);
    }
    // The pointer on the skids, bow downhill, high and dry; her sister sunk off the end.
    const rest = Math.max(1.5, shore - 5.5);
    const lift = topAt(rest);
    const fall = Math.atan2(topAt(rest - 3) - topAt(rest + 3), 6);
    moved(builder, new THREE.Matrix4().makeRotationX(fall).setPosition(0, lift + 0.05, rest), () => pointer(builder, 6.8, detail));
    moved(builder, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, 0.5, 0.12)).setPosition(3.6, site.water - 0.42, end - 2), () => pointer(builder, 6.4, detail, true));
    if (!detail) return;
    // A rusted winch at the head of the skids, its cable down to the pointer's stem.
    const head = topAt(-1.5);
    builder.box(0.9, 0.18, 0.9, WILD.log, { pos: [0, head - 0.1, -2.6], kind: KIND.BARK });
    for (const side of [-1, 1]) builder.box(0.08, 0.8, 0.5, PAL.iron, { pos: [side * 0.38, head + 0.3, -2.6], kind: KIND.METAL });
    builder.cyl(0.18, 0.18, 0.7, PAL.rust, { pos: [0, head + 0.45, -2.6], rot: [0, 0, Math.PI / 2], kind: KIND.METAL }, 10);
    builder.beam([0.45, head + 0.45, -2.6], [0.75, head + 0.7, -2.6], 0.02, PAL.iron, { kind: KIND.METAL }, 4);
    builder.beam([0, head + 0.5, -2.45], [0, lift + 0.6, rest - 3.4], 0.012, PAL.iron, PEN, 4);
  },

  /** Odile's trapline cabin: squared logs, a low roof of rolled tar paper and shakes, a porch, stretchers and snowshoes on the wall, her woodpile. */
  farmhouse: (builder, detail) => {
    const width = 6.4;
    const depth = 5;
    const tones = [WILD.log, WILD.logPale, '#65544a', WILD.logPale];
    builder.box(width + 0.4, 0.6, depth + 0.4, '#a59f9b', { pos: [0, -0.15, 0], kind: KIND.STONE });
    const id = nextId();
    const courses = detail ? 9 : 4;
    const course = 2.3 / courses;
    for (let row = 0; row < courses; row += 1) {
      const y = 0.25 + row * course;
      for (const side of [-1, 1]) {
        log(builder, [side * width / 2, y, -depth / 2 - 0.25], [side * width / 2, y, depth / 2 + 0.25], detail ? 0.14 : 0.26, tones[row % 4], detail, id);
        if (row < 2 || row > 6 || !detail) log(builder, [-width / 2 - 0.25, y + course / 2, side * depth / 2], [width / 2 + 0.25, y + course / 2, side * depth / 2], detail ? 0.14 : 0.26, tones[(row + 1) % 4], detail, id);
        else {
          log(builder, [-width / 2 - 0.25, y + course / 2, side * depth / 2], [-0.5, y + course / 2, side * depth / 2], 0.14, tones[(row + 1) % 4], detail, id);
          log(builder, [0.5, y + course / 2, side * depth / 2], [width / 2 + 0.25, y + course / 2, side * depth / 2], 0.14, tones[(row + 1) % 4], detail, id);
        }
      }
    }
    // The gable ends face the porch (-z) and the back; the roof's ridge runs along z.
    moved(builder, turnY(Math.PI / 2), () => {
      gableEnd(builder, depth, 2.55, 1.6, -width / 2, WILD.log, { courses: detail ? 5 : 2, kind: KIND.BARK });
      gableEnd(builder, depth, 2.55, 1.6, width / 2, WILD.log, { courses: detail ? 5 : 2, kind: KIND.BARK });
    });
    moved(builder, turnY(Math.PI / 2), () => gable(builder, depth + 0.2, width + 0.2, 2.55, 1.6, '#5f625f', { overhang: 0.45, ridge: '#4e4f4e', kind: KIND.SHINGLE }));
    // The porch roof off the front long wall, on two posts.
    builder.box(width + 0.6, 0.1, 2.2, TONE.shingleDark, { pos: [0, 2.35, -depth / 2 - 1.05], rot: [-0.22, 0, 0], kind: KIND.SHINGLE });
    for (const x of [-width / 2, width / 2]) builder.beam([x, 0.2, -depth / 2 - 2], [x, 2.15, -depth / 2 - 2], 0.09, PAL.bark, { kind: KIND.BARK }, 6);
    builder.box(width + 0.2, 0.12, 2.1, TONE.board, { pos: [0, 0.32, -depth / 2 - 1.05], kind: KIND.WOOD });
    if (!detail) return;
    // Door and window on the porch side, the stovepipe, her chair (Tom mended it), stretchers and snowshoes.
    builder.box(0.95, 1.9, 0.08, TONE.door, { pos: [0, 1.3, -depth / 2 - 0.16], kind: KIND.WOOD });
    pane(builder, [-1.9, 1.5, -depth / 2 - 0.18], 0.85, 0.7, 0, { frame: TONE.trim, glow: 0.2, glass: TONE.glass });
    pane(builder, [width / 2 + 0.18, 1.5, 0.8], 0.8, 0.65, Math.PI / 2, { frame: TONE.trim });
    stovepipe(builder, -1.4, 3.2, 1.0, 1.1);
    moved(builder, turnY(0.3, 1.7, 0.38, -depth / 2 - 1.2), () => {
      builder.box(0.5, 0.06, 0.5, PAL.wood, { pos: [0, 0.45, 0], kind: KIND.WOOD });
      builder.box(0.5, 0.6, 0.06, PAL.wood, { pos: [0, 0.78, 0.22], kind: KIND.WOOD });
      for (const [x, z] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) builder.beam([x, 0, z], [x, 0.45, z], 0.025, x > 0 && z < 0 ? PAL.woodLight : PAL.woodDark, { kind: KIND.WOOD }, 4);
    });
    for (const [x, tone] of [[-2.9, PAL.woodLight], [-2.45, '#c9a877']] as const) {
      builder.cone(0.26, 1.1, tone, { pos: [x, 1.6, depth / 2 + 0.18], rot: [Math.PI, 0, 0], scale: [1, 1, 0.12], kind: KIND.WOOD }, 4);
    }
    for (const x of [1.6, 2.3]) {
      moved(builder, turnY(Math.PI, x, 1.55, depth / 2 + 0.2), () => {
        builder.torus(0.24, 0.025, PAL.woodLight, { pos: [0, 0, 0], scale: [1, 2.2, 1], kind: KIND.WOOD }, 10);
        for (const y of [-0.2, 0, 0.2]) builder.beam([-0.22, y, 0], [0.22, y, 0], 0.008, PAL.cream, PEN, 3);
      });
    }
    woodpile(builder, -width / 2 - 0.6, 1.2, 2.2, 5);
    moved(builder, turnY(Math.PI / 2, -width / 2 - 0.6, 0, 1.2), () => woodpile(builder, 0, 0, 2.2, 5));
    builder.cyl(0.25, 0.22, 0.4, PAL.bark, { pos: [width / 2 + 1.4, 0.2, -1.2], kind: KIND.BARK }, 9);
  },

  /** Two old apple trees, gnarled and leaning, mossed, with a ladder in one and a basket under it. The third tree is the node at its spot. */
  orchard_rows: (builder, detail) => {
    const site = siteOf('orchard_rows');
    const random = seededRandom(37);
    for (const [x, z, size, lean] of [[-4.6, -1.8, 1.25, 0.5], [4.2, 2.6, 1.15, -0.45]] as const) {
      const y = site.ground(x, z);
      const fork: Triple = [x + lean * 0.7, y + 1.4 * size, z + 0.2];
      builder.beam([x, y - 0.4, z], fork, 0.26 * size, PAL.bark, { r2: 0.18 * size, kind: KIND.BARK }, 8);
      const tones = [PAL.sageDeep, TONE.leaf, '#6f8b66'];
      const limbs = detail ? 5 : 3;
      for (let limb = 0; limb < limbs; limb += 1) {
        const angle = (limb / limbs) * Math.PI * 2 + random();
        const tip: Triple = [fork[0] + Math.cos(angle) * 1.6 * size + lean * 0.6, fork[1] + (0.9 + random() * 0.6) * size, fork[2] + Math.sin(angle) * 1.5 * size];
        builder.beam(fork, tip, 0.11 * size, PAL.bark, { r2: 0.05, kind: KIND.BARK }, 5);
        builder.sphere(1.15 * size, tones[limb % 3], { pos: [tip[0], tip[1] + 0.35 * size, tip[2]], scale: [1.3, 0.75, 1.2], rot: [0, angle, 0], kind: KIND.LEAF }, detail ? 9 : 6);
      }
      builder.sphere(1.3 * size, tones[0], { pos: [fork[0] + lean * 0.5, fork[1] + 1.6 * size, fork[2]], scale: [1.3, 0.8, 1.2], kind: KIND.LEAF }, detail ? 9 : 6);
      if (!detail) continue;
      builder.cyl(0.27 * size, 0.3 * size, 0.5, PAL.mossDeep, { pos: [x + lean * 0.12, y + 0.4, z], kind: KIND.BARK }, 8);
      for (let apple = 0; apple < 12; apple += 1) {
        const angle = random() * 6.28;
        builder.sphere(0.1, TONE.apple, { pos: [fork[0] + Math.cos(angle) * 1.9 * size, fork[1] + (0.8 + random() * 1.4) * size, fork[2] + Math.sin(angle) * 1.8 * size], id: 0.93, flat: true, kind: KIND.PLAIN, glow: 0.4 }, 6);
      }
      for (let fallen = 0; fallen < 5; fallen += 1) builder.sphere(0.09, TONE.apple, { pos: [x + (random() - 0.5) * 3, site.ground(x, z) + 0.06, z + (random() - 0.5) * 3], id: 0.93, flat: true, kind: KIND.PLAIN, glow: 0.3 }, 5);
    }
    if (!detail) return;
    const foot = site.ground(-3.2, -0.4);
    ladder(builder, [-3.2, foot, -0.4], [-3.9, foot + 2.6, -1.3], [0.8, 0, -0.6], 0.42, PAL.woodLight, 0.36, 0.022);
    builder.cyl(0.26, 0.2, 0.3, PAL.wood, { pos: [-2.6, foot + 0.15, -0.1], kind: KIND.CANE }, 9);
    for (const [x, z] of [[-2.6, -0.1], [-2.5, -0.05], [-2.68, -0.16]]) builder.sphere(0.09, TONE.apple, { pos: [x, foot + 0.33, z], id: 0.93, flat: true, kind: KIND.PLAIN, glow: 0.4 }, 6);
  },

  /**
   * Bell Dock: the fly-in outpost's cabin, white board walls with green trim and its shutters closed for the season, a
   * tin roof, a fish table and a rain barrel; and in front, toward the water, the stout post with the brass bell.
   */
  steeple: (builder, detail) => {
    const cz = 4.5;
    battenWalls(builder, 6, 4.6, 2.5, TONE.whitewash, detail, [0, cz]);
    moved(builder, turnY(Math.PI / 2, 0, 0, cz), () => {
      gableEnd(builder, 4.6, 2.5, 1.5, -3, TONE.whitewash, { courses: detail ? 4 : 2, kind: KIND.SIDING });
      gableEnd(builder, 4.6, 2.5, 1.5, 3, TONE.whitewash, { courses: detail ? 4 : 2, kind: KIND.SIDING });
      gable(builder, 4.8, 6.2, 2.5, 1.5, TONE.steelPale, { overhang: 0.4, kind: KIND.METAL, ridge: TONE.steel });
    });
    // The bell post: a squared cedar post, a cross-arm and its brace, the bell, its rope.
    const post: Triple = [-5.37, 0, 10.45];
    builder.box(0.26, 3.4, 0.26, PAL.woodDark, { pos: [post[0], 1.4, post[2]], kind: KIND.WOOD });
    builder.box(1.3, 0.18, 0.2, PAL.woodDark, { pos: [post[0] + 0.45, 2.95, post[2]], kind: KIND.WOOD });
    builder.beam([post[0] + 0.05, 2.3, post[2]], [post[0] + 0.75, 2.88, post[2]], 0.05, PAL.woodDark, { kind: KIND.WOOD }, 5);
    builder.cone(0.26, 0.42, WILD.brass, { pos: [post[0] + 0.85, 2.58, post[2]], kind: KIND.METAL, glow: 0.12 }, 12);
    builder.cone(0.29, 0.3, WILD.brass, { pos: [post[0] + 0.85, 2.48, post[2]], rot: [Math.PI, 0, 0], kind: KIND.METAL, glow: 0.12 }, 12);
    if (!detail) return;
    builder.torus(0.27, 0.03, '#a58638', { pos: [post[0] + 0.85, 2.36, post[2]], rot: [Math.PI / 2, 0, 0], kind: KIND.METAL }, 12);
    builder.beam([post[0] + 0.85, 2.88, post[2]], [post[0] + 0.85, 2.74, post[2]], 0.025, PAL.iron, { kind: KIND.METAL }, 4);
    builder.sphere(0.06, PAL.iron, { pos: [post[0] + 0.85, 2.33, post[2]], kind: KIND.METAL }, 6);
    builder.beam([post[0] + 0.85, 2.33, post[2]], [post[0] + 0.3, 1.0, post[2] - 0.05], 0.012, '#d9c79b', { kind: KIND.ROPE }, 4);
    builder.beam([post[0] + 0.3, 1.0, post[2] - 0.05], [post[0] + 0.13, 0.95, post[2]], 0.012, '#d9c79b', { kind: KIND.ROPE }, 4);
    builder.cone(0.24, 0.3, PAL.cream, { pos: [post[0], 3.25, post[2]], kind: KIND.PAINT }, 4);
    // Front door, shuttered windows, a step, the porch's fish table and the barrel at the corner.
    builder.box(0.95, 2, 0.08, '#6e8a6e', { pos: [-1.2, 1.0, cz - 2.34], kind: KIND.PAINT });
    for (const x of [0.9, 2.2]) {
      builder.box(1.0, 0.85, 0.07, WILD.shutter, { pos: [x, 1.5, cz - 2.35], kind: KIND.PAINT });
      builder.beam([x - 0.45, 1.1, cz - 2.4], [x + 0.45, 1.9, cz - 2.4], 0.025, TONE.trim, PEN, 3);
      builder.box(1.16, 0.08, 0.14, TONE.trim, { pos: [x, 1.05, cz - 2.36], kind: KIND.PAINT });
    }
    for (const z of [cz - 1, cz + 1]) builder.box(0.07, 0.85, 1, WILD.shutter, { pos: [-3.04, 1.5, z], kind: KIND.PAINT });
    builder.box(1.3, 0.16, 0.6, TONE.board, { pos: [-1.2, 0.08, cz - 2.65], kind: KIND.WOOD });
    builder.box(1.6, 0.08, 0.6, TONE.board, { pos: [-2.2, 0.9, cz - 3.4], kind: KIND.WOOD });
    for (const x of [-2.9, -1.5]) for (const z of [cz - 3.6, cz - 3.2]) builder.beam([x, 0, z], [x, 0.88, z], 0.03, TONE.boardDark, { kind: KIND.WOOD }, 4);
    builder.box(0.4, 0.03, 0.1, PAL.tin, { pos: [-2.3, 0.95, cz - 3.4], rot: [0, 0.3, 0], kind: KIND.METAL });
    builder.cyl(0.32, 0.3, 0.85, PAL.barrelBlue, { pos: [3.3, 0.42, cz - 2.1], kind: KIND.METAL }, 10);
    stovepipe(builder, 1.6, 3.2, cz + 1, 0.9);
    builder.stencil('BELL DOCK', [-0.5, 2.25, cz - 2.36], [-1, 0, 0], [0, 1, 0], 0.18, PAL.rustDark);
  },

  /** Camp Nine's bunkhouse (long, low, tar paper over boards) and its cook shack (the stovepipe, the dinner triangle on the porch), round the yard. */
  scrap_stack: (builder, detail) => {
    // The bunkhouse behind the yard, along x.
    battenWalls(builder, 10, 4.4, 2.2, '#857a6c', detail, [0, 6.2]);
    moved(builder, turnY(Math.PI / 2, 0, 0, 6.2), () => {
      gableEnd(builder, 4.4, 2.2, 1.1, -5, '#857a6c', { courses: detail ? 3 : 2, kind: KIND.SIDING });
      gableEnd(builder, 4.4, 2.2, 1.1, 5, '#857a6c', { courses: detail ? 3 : 2, kind: KIND.SIDING });
      gable(builder, 4.6, 10.2, 2.2, 1.1, '#4b4a4c', { overhang: 0.35, kind: KIND.CLOTH, ridge: '#3d3c3e' });
    });
    // The cook shack to the west, gable to the yard, its porch.
    const cook: [number, number] = [-6.8, -0.5];
    battenWalls(builder, 4.4, 5.6, 2.4, '#9a8f80', detail, cook);
    gableEnd(builder, 4.4, 2.4, 1.6, cook[1] - 2.8, '#9a8f80', { x: cook[0], courses: detail ? 4 : 2, kind: KIND.SIDING });
    gableEnd(builder, 4.4, 2.4, 1.6, cook[1] + 2.8, '#9a8f80', { x: cook[0], courses: detail ? 4 : 2, kind: KIND.SIDING });
    gable(builder, 4.5, 5.6, 2.4, 1.6, WILD.tin, { centre: cook, overhang: 0.4, kind: KIND.METAL, ridge: WILD.tinDark });
    stovepipe(builder, cook[0] + 1, 3.5, cook[1] + 1.5, 1.4);
    if (!detail) return;
    // Bunkhouse: doors and a row of small windows, the bedroll's door, a bench along the wall.
    for (const x of [-3.9, -1.3, 1.3, 3.9]) pane(builder, [x, 1.4, 3.96], 0.6, 0.5, 0, { glass: TONE.glassDark, frame: '#a59a88' });
    builder.box(0.95, 1.9, 0.08, TONE.door, { pos: [0, 0.95, 3.96], kind: KIND.WOOD });
    builder.box(3, 0.08, 0.36, TONE.board, { pos: [-2.6, 0.45, 3.6], kind: KIND.WOOD });
    for (const x of [-3.9, -1.3]) builder.box(0.08, 0.45, 0.3, TONE.boardDark, { pos: [x, 0.22, 3.6], kind: KIND.WOOD });
    stovepipe(builder, 2.8, 3.0, 6.6, 0.9);
    // Cook shack: door to the yard, the porch roof, the dinner triangle and its striker, a washstand.
    builder.box(0.95, 1.95, 0.08, TONE.door, { pos: [cook[0] + 0.6, 0.98, cook[1] - 2.84], kind: KIND.WOOD });
    pane(builder, [cook[0] - 1.1, 1.5, cook[1] - 2.86], 0.7, 0.6, 0, { glass: TONE.glassDark, frame: '#a59a88' });
    builder.box(4.8, 0.08, 1.6, '#4b4a4c', { pos: [cook[0], 2.3, cook[1] - 3.6], rot: [-0.25, 0, 0], kind: KIND.CLOTH });
    for (const x of [cook[0] - 2.2, cook[0] + 2.2]) builder.beam([x, 0, cook[1] - 4.3], [x, 2.15, cook[1] - 4.3], 0.07, PAL.bark, { kind: KIND.BARK }, 5);
    const ring: Triple = [cook[0] + 1.7, 1.75, cook[1] - 4.3];
    builder.beam([ring[0], 2.12, ring[2]], [ring[0], ring[1] + 0.18, ring[2]], 0.006, PAL.iron, PEN, 3);
    for (const [from, to] of [[[-0.2, 0, 0], [0.2, 0, 0]], [[-0.2, 0, 0], [0, 0.34, 0]], [[0.2, 0, 0], [0.02, 0.3, 0]]] as const) {
      builder.beam([ring[0] + from[0], ring[1] - 0.2 + from[1], ring[2]], [ring[0] + to[0], ring[1] - 0.2 + to[1], ring[2]], 0.018, PAL.iron, { kind: KIND.METAL }, 4);
    }
    builder.beam([ring[0] + 0.3, 1.2, ring[2]], [ring[0] + 0.34, 1.6, ring[2]], 0.012, PAL.iron, { kind: KIND.METAL }, 4);
    builder.box(0.6, 0.06, 0.4, TONE.board, { pos: [cook[0] - 1.6, 0.9, cook[1] - 3.4], kind: KIND.WOOD });
    builder.cyl(0.2, 0.14, 0.12, PAL.tin, { pos: [cook[0] - 1.6, 0.99, cook[1] - 3.4], kind: KIND.METAL }, 10);
    for (const x of [-1.85, -1.35]) builder.beam([cook[0] + x, 0, cook[1] - 3.4], [cook[0] + x, 0.88, cook[1] - 3.4], 0.025, TONE.boardDark, { kind: KIND.WOOD }, 4);
    woodpile(builder, cook[0], cook[1] + 3.4, 3, 5);
  },

  /**
   * The jammer: the log loader the camp skidded about on its sled. Two hewn runners, a frame of squared timbers, the
   * winch drum with its rusted cable, and the boom, an A-frame of two spruce poles leaning out over the yard on its guys,
   * a sheave block and the tongs at its head.
   */
  crane_arm: (builder, detail) => {
    const base: Triple = [4.5, 0, -2];
    const [bx, , bz] = base;
    for (const side of [-1, 1]) {
      builder.box(0.4, 0.4, 5.4, WILD.logGrey, { pos: [bx + side * 1.1, 0.15, bz], kind: KIND.WOOD });
      builder.box(0.32, 0.3, 0.6, WILD.logGrey, { pos: [bx + side * 1.1, 0.35, bz - 2.8], rot: [0.5, 0, 0], kind: KIND.WOOD });
    }
    for (const z of [-2, -0.4, 1.2, 2.4]) builder.box(2.7, 0.24, 0.28, WILD.log, { pos: [bx, 0.47, bz + z], kind: KIND.WOOD });
    for (const side of [-1, 1]) for (const z of [0.6, 2]) builder.box(0.22, 1.5, 0.22, WILD.log, { pos: [bx + side * 0.9, 1.3, bz + z], kind: KIND.WOOD });
    builder.cyl(0.35, 0.35, 1.6, PAL.rust, { pos: [bx, 1.55, bz + 1.3], rot: [0, 0, Math.PI / 2], kind: KIND.METAL }, 12);
    // The boom's two legs, foot at the sled's front, head out over the yard; guys back to the sled's tail.
    const head: Triple = [bx - 1.2, 8.6, bz - 5.2];
    for (const side of [-1, 1]) builder.beam([bx + side * 1.0, 0.55, bz - 2.2], head, 0.16, PAL.woodDark, { r2: 0.11, kind: KIND.BARK }, 7);
    for (const side of [-1, 1]) builder.beam(head, [bx + side * 1.5, 0.5, bz + 2.7], 0.025, PAL.iron, PEN, 4);
    builder.beam(head, [bx, 1.6, bz + 1.0], 0.02, PAL.iron, PEN, 4);
    builder.beam(head, [head[0], 3.2, head[2]], 0.02, PAL.iron, PEN, 4);
    builder.box(0.4, 0.55, 0.25, PAL.iron, { pos: [head[0], head[1] - 0.35, head[2]], kind: KIND.METAL });
    if (!detail) return;
    builder.torus(0.17, 0.05, PAL.iron, { pos: [head[0], head[1] - 0.35, head[2] - 0.15], kind: KIND.METAL }, 10);
    // The tongs hanging from the hook, a log still lying where it was dropped.
    builder.box(0.25, 0.3, 0.2, PAL.iron, { pos: [head[0], 3.05, head[2]], kind: KIND.METAL });
    for (const side of [-1, 1]) builder.tube([[head[0], 2.9, head[2]], [head[0] + side * 0.35, 2.4, head[2]], [head[0] + side * 0.2, 2.0, head[2]]], 0.03, PAL.iron, { kind: KIND.METAL, steps: 8 }, 4);
    log(builder, [head[0] - 3.5, 0.22, head[2] + 0.6], [head[0] + 2.6, 0.22, head[2] - 0.4], 0.28, WILD.logGrey, detail);
    // Coils of cable on the drum, a brake lever, a rusted gear.
    for (let turn = 0; turn < 7; turn += 1) builder.torus(0.36, 0.025, PAL.iron, { pos: [bx - 0.6 + turn * 0.2, 1.55, bz + 1.3], rot: [0, Math.PI / 2, 0], kind: KIND.METAL }, 12);
    builder.beam([bx + 1.0, 1.0, bz + 2], [bx + 1.3, 2.2, bz + 2.4], 0.035, PAL.iron, { kind: KIND.METAL }, 5);
    builder.cyl(0.55, 0.55, 0.08, PAL.rustDark, { pos: [bx - 0.95, 1.55, bz + 1.3], rot: [0, 0, Math.PI / 2], kind: KIND.METAL }, 14);
  },

  /**
   * The Diggings: the prospector's pit cut back into the cliff in rough benches (the same eighteen blocks the rules
   * stand on, in one rock, their lips broken and spoil at their feet), a timber headframe over the shaft at its foot
   * with a cribbed collar round the mouth and the rusted hoist drum, a bucket on its cable, the spoil heap, a barrow
   * and a pick (lore review 1, fix 8: it read as sawn stone benches).
   */
  quarry_cut: (builder, detail) => {
    const site = siteOf('quarry_cut');
    // On the distant ridge the firs above the third cut still break the skyline.
    if (!detail) {
      for (const [x, z, tip] of [[22.8, 1.5, 4.6], [19.2, 1.8, 4.7], [11, 1.6, 4.4], [-.8, 1, 6.8], [-5.5, 1.4, 9.3], [-8.7, 1.5, 9.4], [-13.7, 1.2, 10]]) {
        const h = Math.max(1, tip - site.ground(x, z));
        builder.cone(h * .22, h, PAL.pine, { pos: [x, tip - h * .5, z], kind: KIND.NEEDLE }, 5);
      }
    }
    const tones = [PAL.granite, '#aea59b', PAL.graniteDark, '#b9b0a5'];
    const depth = 6.5;
    const faceTones = ['#97897e', '#80756b', '#a8968b'];
    const floor: number[][] = [];
    for (let bench = 0; bench < 3; bench += 1) {
      const front = -13 + bench * depth;
      floor.push([]);
      for (let column = 0; column < 6; column += 1) {
        const x = -20 + column * 8;
        const top = site.ground(x, front + depth) + 0.25;
        const foot = Math.min(site.ground(x - 4, front), site.ground(x + 4, front)) - 1.5;
        floor[bench].push(top);
        // One rock all along a bench, a shade apart bench to bench: blocks of different tones read as sawn stone.
        const id = builder.box(8.06, top - foot, depth + 0.06, faceTones[(bench + (column % 3 === 1 ? 1 : 0)) % 3], { pos: [x, (top + foot) / 2, front + depth / 2], kind: KIND.STONE });
        if (!detail) {
          // Broad, tapering splits read from across the water. The top and footprint stay square.
          const joint = column + 2 * bench;
          if (joint % 3 !== 1) builder.add(quarryFlake, ['#c8957b', '#b7a18d', '#837e73'][bench], {
            pos: [x, top, front], scale: [joint % 2 ? -1 : 1, 0.88 + 0.32 * Math.sin(joint * 1.9), 1],
            id, kind: KIND.STONE, seed: joint / 11, flat: true,
          });
          continue;
        }
        // The face is broken rock, not sawn: fallen slabs and seams at all angles.
        const random = seededRandom(bench * 7 + column);
        // Rubble fallen off the face along its foot, a cap of moss and a spruce seedling or two on its lip.
        // Broken rock, angular: spoil heaped along the foot of the face, and slabs split off its lip, some leaning out.
        for (let rock = 0; rock < 7; rock += 1) {
          const rx = x - 3.8 + random() * 7.6;
          const size = 0.35 + random() * 0.75;
          const rz = front - 0.3 - random() * 1.4 * (1 - size * 0.4);
          splitStone(builder, size * (1 + random() * 0.6), size * (0.5 + random() * 0.4), size, tones[(rock + column) % 4], { pos: [rx, site.ground(rx, rz) + size * 0.2, rz], rot: [(random() - 0.5) * 0.9, random() * 3, (random() - 0.5) * 0.9] });
        }
        // The lip is ragged: broken rock along the whole edge, some hanging over. Boulders stand out of the face.
        for (let along = -3.7; along < 3.8; along += 0.9 + random() * 0.6) {
          const size = 0.3 + random() * 0.6;
          splitStone(builder, size * (1 + random() * 0.7), size * (0.6 + random() * 0.5), size, tones[Math.floor(random() * 4)], { pos: [x + along, top - size * 0.3, front + size * (0.1 + random() * 0.4)], rot: [(random() - 0.5) * 0.8, random() * 3, (random() - 0.5) * 0.8] });
        }
        for (let boulder = 0; boulder < 3; boulder += 1) {
          const size = 0.9 + random() * 0.9;
          const by = foot + 1.5 + random() * Math.max(0.2, top - foot - 2.4);
          splitStone(builder, size * (1.1 + random() * 0.5), size * (0.7 + random() * 0.4), size, tones[(boulder + column + bench) % 4], { pos: [x - 3 + boulder * 3 + (random() - 0.5), Math.min(by, top - size * 0.4), front - size * (0.15 + random() * 0.2)], rot: [(random() - 0.5) * 0.7, (random() - 0.5) * 0.9, (random() - 0.5) * 0.7] });
        }
        for (let slab = 0; slab < 3; slab += 1) {
          const lx = x - 3.4 + slab * 2.6 + random() * 1.2;
          const size = 0.6 + random() * 0.6;
          splitStone(builder, size * 1.4, size * 0.45, size, tones[(slab + bench) % 4], { pos: [lx, top - size * 0.12, front + size * 0.25 - random() * 0.2], rot: [-0.25 - random() * 0.35, random() - 0.5, (random() - 0.5) * 0.4] });
        }
        builder.box(8, 0.12, 1.2, PAL.mossDeep, { pos: [x, top + 0.02, front + 0.7], kind: KIND.SOIL });
        for (let line = 0; line < 3; line += 1) {
          const lineX = x - 3 + line * 2.6 + random();
          builder.beam([lineX, top - 0.3, front - 0.04], [lineX + (random() - 0.5) * 2, Math.max(foot + 1.4, top - 3.5 - random() * 2), front - 0.04], 0.03, '#7d7874', PEN, 4);
        }
      }
    }
    // The headframe: four legs over the shaft at the pit's foot, a sheave wheel, the drum behind on its sill.
    const sx = 6;
    const sz = -17;
    const ground = site.ground(sx, sz);
    const top = ground + 5.2;
    for (const [dx, dz] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) builder.beam([sx + dx, ground - 0.3, sz + dz], [sx + dx * 0.45, top, sz + dz * 0.45], 0.12, PAL.woodDark, { kind: KIND.WOOD }, 6);
    builder.box(1.4, 0.22, 1.4, PAL.woodDark, { pos: [sx, top, sz], kind: KIND.WOOD });
    builder.torus(0.45, 0.06, PAL.rust, { pos: [sx, top + 0.5, sz], rot: [0, Math.PI / 2, 0], kind: KIND.METAL }, 14);
    // The shaft's mouth: a square collar of squared timbers, two courses laid log-cabin fashion with their ends run
    // past the corners, the hole black inside, a ladder's rails standing out of it and two planks across one side.
    builder.box(1.15, 0.1, 1.15, '#232224', { pos: [sx, ground + 0.12, sz], flat: true, kind: KIND.PLAIN });
    for (let course = 0; course < 2; course += 1) {
      const y = ground + 0.12 + course * 0.22;
      for (const side of [-1, 1]) {
        if (course % 2 === 0) builder.beam([sx - 1.05, y, sz + side * 0.7], [sx + 1.05, y + 0.02, sz + side * 0.7], 0.12, course ? WILD.log : WILD.logPale, { r2: 0.11, kind: KIND.BARK }, 6);
        else builder.beam([sx + side * 0.7, y, sz - 1.05], [sx + side * 0.7, y - 0.02, sz + 1.05], 0.12, WILD.log, { r2: 0.11, kind: KIND.BARK }, 6);
      }
    }
    for (const side of [-1, 1]) builder.beam([sx + side * 0.22, ground - 0.4, sz - 0.4], [sx + side * 0.22, ground + 1.05, sz - 0.48], 0.03, PAL.wood, { kind: KIND.WOOD }, 4);
    for (const across of [0.2, 0.46]) builder.box(1.5, 0.05, 0.22, '#8f8478', { pos: [sx, ground + 0.48, sz + across], rot: [0, (across - 0.33) * 0.3, 0.03], kind: KIND.WOOD });
    const drum: Triple = [sx + 4.5, ground + 0.9, sz + 0.5];
    builder.box(2.2, 0.3, 1.2, WILD.log, { pos: [drum[0], ground + 0.15, drum[2]], kind: KIND.WOOD });
    for (const side of [-1, 1]) builder.box(0.14, 1.2, 0.9, PAL.iron, { pos: [drum[0] + side * 0.8, ground + 0.75, drum[2]], kind: KIND.METAL });
    builder.cyl(0.38, 0.38, 1.5, PAL.rust, { pos: drum, rot: [0, 0, Math.PI / 2], kind: KIND.METAL }, 12);
    builder.beam([drum[0], drum[1] + 0.35, drum[2]], [sx, top + 0.9, sz], 0.02, PAL.iron, PEN, 4);
    builder.beam([sx - 0.45, top + 0.5, sz], [sx - 0.45, ground + 1.6, sz], 0.02, PAL.iron, PEN, 4);
    builder.cyl(0.32, 0.26, 0.6, PAL.rust, { pos: [sx - 0.45, ground + 1.3, sz], kind: KIND.METAL }, 9);
    // The spoil from the shaft: a heap of crushed pale rock tipped from the collar toward the water, broken rock
    // rolled to its foot.
    const random = seededRandom(91);
    const heapX = sx - 2.2;
    const heapZ = sz - 4;
    // Three latitude steps on the far heap free the 36 triangles for the exposed rock above.
    const heap: PieceOptions = { pos: [heapX, site.ground(heapX, heapZ) - 0.9, heapZ], scale: [1.25, 0.55, 1], rot: [0, 0.4, 0], kind: KIND.STONE };
    if (detail) builder.sphere(3.2, '#b5ada2', heap, 9);
    else {
      // With no equator row, widen both rings to retain the footprint under the loose stones.
      const reach = 1 / Math.sin(Math.PI / 3);
      builder.add(new THREE.SphereGeometry(3.2, 6, 3).scale(reach, 1, reach), '#b5ada2', heap);
    }
    for (let rock = 0; rock < (detail ? 30 : 8); rock += 1) {
      const turn = random() * Math.PI * 2;
      const out = 1.2 + random() * 3.4;
      const rx = heapX + Math.cos(turn) * out * 1.25;
      const rz = heapZ + Math.sin(turn) * out;
      const size = 0.25 + random() * 0.5;
      const onHeap = Math.max(0, 1 - (out / 4) ** 2) * 1.6;
      splitStone(builder, size * (1 + random() * 0.5), size * 0.6, size, tones[rock % 4], { pos: [rx, Math.max(site.ground(rx, rz), site.ground(heapX, heapZ) + onHeap - 0.9) + size * 0.15, rz], rot: [random() - 0.5, random() * 3, random() - 0.5] });
    }
    if (!detail) return;
    builder.beam([drum[0] + 0.85, drum[1], drum[2]], [drum[0] + 1.2, drum[1] + 0.5, drum[2] + 0.2], 0.03, PAL.iron, { kind: KIND.METAL }, 4);
    builder.beam([drum[0] + 1.2, drum[1] + 0.5, drum[2] + 0.2], [drum[0] + 1.2, drum[1] + 0.5, drum[2] + 0.6], 0.03, PAL.wood, { kind: KIND.WOOD }, 4);
    ladder(builder, [14, floor[0][4] - 0.2, -6.6], [14, floor[1][4] + 0.4, -6.4], [1, 0, 0], 0.5, PAL.woodDark, 0.4, 0.03);
    // A barrow on its side and a pick against the drum's sill.
    const bx = sx - 3;
    const bz = sz + 2.5;
    const by = site.ground(bx, bz);
    builder.box(0.7, 0.3, 0.9, PAL.rust, { pos: [bx, by + 0.35, bz], rot: [0, 0.6, 1.2], kind: KIND.METAL });
    builder.cyl(0.18, 0.18, 0.08, PAL.iron, { pos: [bx - 0.3, by + 0.18, bz - 0.5], rot: [0, 0.6, Math.PI / 2], kind: KIND.METAL }, 10);
    builder.beam([drum[0] - 1.2, ground, drum[2] - 0.7], [drum[0] - 1.1, ground + 0.85, drum[2] - 0.62], 0.025, PAL.wood, { kind: KIND.WOOD }, 4);
    builder.beam([drum[0] - 1.35, ground + 0.85, drum[2] - 0.62], [drum[0] - 0.85, ground + 0.9, drum[2] - 0.62], 0.025, PAL.iron, { kind: KIND.METAL }, 4);
  },

  /**
   * The Cairn: a pile of stones as tall as a man on the bare rock, thirty summers of one stone a year, and Dad's
   * stone on the very top, pale beach granite. It stands four metres behind its spot: the spot is the signal wood's (the node).
   */
  radio_tower: (builder, detail) => {
    const random = seededRandom(1961);
    const top = stonePile(builder, -2.4, 3.2, 2.1, 0.95, random, detail);
    builder.sphere(0.17, WILD.cairnPale, { pos: [-2.4, top + 0.12, 3.2], scale: [1.3, 0.75, 1.1], kind: KIND.STONE, glow: 0.08 }, detail ? 9 : 6);
    if (!detail) return;
    // A ring of loose stones round its foot, lichen on the old ones, a flat stone where the jars are laid.
    for (let stone = 0; stone < 12; stone += 1) {
      const angle = (stone / 12) * Math.PI * 2;
      builder.sphere(0.12 + random() * 0.1, stone % 3 ? WILD.cairnDark : PAL.lichen, { pos: [-2.4 + Math.cos(angle) * 1.25, 0.06, 3.2 + Math.sin(angle) * 1.25], scale: [1.3, 0.6, 1], kind: KIND.STONE }, 5);
    }
    builder.box(0.7, 0.1, 0.5, PAL.granite, { pos: [-1.6, 0.05, 2.2], rot: [0, 0.3, 0], kind: KIND.STONE });
  },

  /** A beaver dam: a long low bank of sticks and mud across the pond, bowed upstream, peeled sticks on its crest and water spilling over the low end. */
  beaver_dam: (builder, detail) => {
    const random = seededRandom(19);
    const site = siteOf('beaver_dam');
    const length = 18;
    const points = detail ? 18 : 7;
    const along = (share: number): Triple => [(share - 0.5) * length, 0, -Math.sin(share * Math.PI) * 2.6];
    for (let index = 0; index < points; index += 1) {
      const share = index / (points - 1);
      const [x, , z] = along(share);
      const height = 1.1 - Math.abs(share - 0.5) * 0.8 - (share > 0.82 && share < 0.9 ? 0.25 : 0);
      builder.sphere(1.4, index % 2 ? WILD.mud : '#76664f', { pos: [x, site.ground(x, z) + height - .67, z + (index % 3 - 1) * 0.15], scale: [length / points / 1.1 + 0.3, 0.45 + (index % 3) * 0.05, 1.3], rot: [0, (share - 0.5) * 0.6, 0], kind: KIND.SOIL }, detail ? 8 : 5);
    }
    if (!detail) {
      for (let stick = 0; stick < 10; stick += 1) {
        const [x, , z] = along(stick / 9);
        const ground = site.ground(x, z);
        builder.beam([x - 0.8, ground + 0.5, z - 0.6], [x + 0.6, ground + 1.3, z + 0.7], 0.09, WILD.stick, { kind: KIND.BARK }, 4);
      }
      const base = site.ground(8.15, .9);
      builder.beam([8.16, base - .12, .91], [8.13, base + 1.25, .9], .45, WILD.stickPeeled, { r2:.16, kind: KIND.WOOD }, 6);
      return;
    }
    for (let stick = 0; stick < 170; stick += 1) {
      const share = random();
      const [x, , z] = along(share);
      // Most lie along the dam, thrown every way on its crest and down its downstream face.
      const angle = random() < 0.6 ? (random() - 0.5) * 0.9 : random() * Math.PI;
      const reach = 0.9 + random() * 1.6;
      const lift = 0.35 + random() * 0.6 - Math.abs(share - 0.5) * 0.6;
      const tone = random() < 0.2 ? WILD.stickPeeled : random() < 0.5 ? WILD.stick : PAL.bark;
      builder.beam([x - Math.cos(angle) * reach, lift - 0.35 + (random() - 0.5) * 0.3, z - Math.sin(angle) * reach * 0.7], [x + Math.cos(angle) * reach, lift + 0.2 + (random() - 0.5) * 0.3, z + Math.sin(angle) * reach * 0.7], 0.035 + random() * 0.035, tone, { kind: KIND.BARK }, 5);
    }
    // The spill at the low end: a white thread of water down the face.
    const [sx, , sz] = along(0.86);
    builder.box(0.9, 0.05, 1.3, PAL.foam, { pos: [sx, 0.12, sz + 0.6], rot: [0.7, 0, 0], flat: true, kind: KIND.PLAIN, glow: 0.3 });
  },

  /** A beaver lodge: a dome of sticks and mud at the water's edge, a cut pole or two stuck out of it, a feed pile of green branches off its front. */
  beaver_lodge: (builder, detail) => {
    const random = seededRandom(23);
    builder.sphere(2.3, WILD.mud, { pos: [0, -0.4, 0], scale: [1, 0.72, 0.95], kind: KIND.SOIL }, detail ? 12 : 7);
    builder.sphere(1.5, '#76664f', { pos: [0.6, 0.4, 0.2], scale: [1, 0.6, 1], kind: KIND.SOIL }, detail ? 10 : 6);
    const sticks = detail ? 110 : 14;
    for (let stick = 0; stick < sticks; stick += 1) {
      const angle = random() * Math.PI * 2;
      const tilt = 0.15 + random() * 1.25;
      const at = new THREE.Vector3(Math.cos(angle) * Math.sin(tilt) * 2.3, Math.cos(tilt) * 1.65 - 0.4, Math.sin(angle) * Math.sin(tilt) * 2.18);
      const along = new THREE.Vector3(-Math.sin(angle), (random() - 0.3) * 0.8, Math.cos(angle)).normalize().multiplyScalar(0.6 + random() * 0.9);
      const tone = random() < 0.25 ? WILD.stickPeeled : random() < 0.6 ? WILD.stick : PAL.bark;
      builder.beam([at.x - along.x, at.y - along.y, at.z - along.z], [at.x + along.x, at.y + along.y, at.z + along.z], detail ? 0.03 + random() * 0.03 : 0.07, tone, { kind: KIND.BARK }, 4);
    }
    for (const [x, z, tip] of [[0.4, -0.6, [1.6, 2.4, -1.4]], [-1.2, 0.3, [-2.4, 1.9, 0.9]]] as const) {
      builder.beam([x, 0.8, z], tip as unknown as Triple, 0.05, WILD.stickPeeled, { kind: KIND.WOOD }, 5);
    }
    if (!detail) return;
    // The feed pile: leafy poplar and willow sunk off the front, tops showing.
    for (let branch = 0; branch < 7; branch += 1) {
      const x = -1.5 + branch * 0.5 + random() * 0.3;
      const z = -3 - random() * 0.8;
      builder.beam([x, -0.4, z + 0.5], [x + (random() - 0.5), 0.35, z], 0.03, PAL.bark, { kind: KIND.BARK }, 4);
      builder.sphere(0.35, branch % 2 ? TONE.leaf : PAL.sage, { pos: [x + (random() - 0.5), 0.4, z], scale: [1.2, 0.6, 1], kind: KIND.LEAF }, 6);
    }
    for (let chip = 0; chip < 6; chip += 1) builder.box(0.12, 0.02, 0.05, WILD.stickPeeled, { pos: [1.8 + random(), 0.05, 1.5 + random()], rot: [0, random() * 3, 0], flat: true, kind: KIND.PLAIN });
  },

  /** The Blue Burn: black snags standing out of the blueberries, broken tops, a few stub limbs, one fallen across. */
  burn_snags: (builder, detail) => {
    const random = seededRandom(20);
    const snags = [[-6, -2, 11], [-2.5, 3, 8], [1.5, -3.5, 12.5], [4.5, 1.5, 7], [7, -1, 9.5], [-4, 6, 6], [2, 6.5, 10]] as const;
    for (const [x, z, height] of snags) {
      const lean = (random() - 0.5) * 0.08 * height;
      const top: Triple = [x + lean, height, z + (random() - 0.5) * 0.4];
      builder.beam([x, -0.4, z], top, 0.22 + height * 0.012, random() < 0.5 ? WILD.char : WILD.charGrey, { r2: 0.07, kind: KIND.BARK }, detail ? 7 : 5);
      if (!detail) continue;
      builder.cone(0.1, 0.6, WILD.char, { pos: [top[0], top[1] + 0.2, top[2]], rot: [random() * 0.6, 0, random() * 0.6], kind: KIND.BARK }, 5);
      for (let stub = 0; stub < 4; stub += 1) {
        const y = height * (0.35 + stub * 0.15);
        const angle = random() * Math.PI * 2;
        const at: Triple = [x + lean * (y / height), y, z];
        builder.beam(at, [at[0] + Math.cos(angle) * (0.4 + random() * 0.7), y + 0.3 + random() * 0.4, at[2] + Math.sin(angle) * 0.8], 0.04, WILD.char, { r2: 0.01, kind: KIND.BARK }, 4);
      }
      builder.box(0.08, height * 0.3, 0.2, PAL.driftwood, { pos: [x + 0.2, height * 0.2, z - 0.12], rot: [0, random() * 3, 0], kind: KIND.DRIFT });
    }
    // One snag down across the others' feet.
    log(builder, [-7, 0.2, 3.5], [3, 0.35, 4.2], 0.25, WILD.char, detail);
    // Blueberry bushes waist high between the snags.
    for (let bush = 0; bush < (detail ? 26 : 9); bush += 1) {
      const x = -8 + random() * 16;
      const z = -5 + random() * 12;
      builder.sphere(0.5 + random() * 0.3, bush % 3 ? PAL.sageDeep : '#6a7d5c', { pos: [x, 0.42, z], scale: [1.3, 1.0, 1.15], rot: [0, random() * 3, 0], kind: KIND.LEAF }, detail ? 7 : 5);
      if (detail) for (let berry = 0; berry < 4; berry += 1) builder.sphere(0.05, '#4a5a86', { pos: [x + (random() - 0.5) * 0.9, 0.55 + random() * 0.15, z + (random() - 0.5) * 0.8], flat: true, kind: KIND.PLAIN, glow: 0.3 }, 5);
    }
  },

  /** Windbound Rock's pine: split by lightning from the crown to the roots, half of it torn away and lying on the rock, the living half still green, a scorched spiral down the bark and the rock black under it. */
  struck_pine: (builder, detail) => {
    const random = seededRandom(4);
    for (const [x, z, r] of [[0, 0, 1.6], [-1.4, 0.6, 1.1], [1.1, -0.9, 0.9], [-0.6, -1.3, 0.8]]) builder.sphere(r, WILD.scorch, { pos: [x, -0.02, z], scale: [1.3, 0.04, 1], rot: [0, x, 0], flat: true, kind: KIND.PLAIN }, detail ? 10 : 6);
    // The standing half: a trunk split down its middle, its open face pale, the crown on one side.
    const spine: Triple[] = [[0, -0.4, 0], [0.15, 3, 0], [0.4, 7, 0.1], [0.8, 11, 0.2], [1.1, 13.5, 0.3]];
    const pine = farPine(builder, 'struck_pine', detail ? { spine, radius: 0.42 } : undefined);
    skip(random, 5 * (detail ? 8 : 4));
    const girth = (y: number): number => 1 - TAPER * THREE.MathUtils.clamp((y - FULL) / (spine[4][1] - FULL), 0, 1);
    // The pale cut winds up the burnt side, close against the wood. Up to head height it is a plank of the same shape
    // as ever in the drawing the rules measure (`LANDMARK_FOOTPRINTS`).
    if (detail) builder.box(0.05, 2.75, 0.55, WILD.blaze, { pos: [-0.309, 1.225, 0], rot: [0, 0, 0.03], kind: KIND.WOOD });
    const cut = Array.from({ length: 8 }, (_, step) => {
      const share = detail ? 0.2 + 0.055 * step : 0.05 + 0.11 * step;
      const at = pine(share);
      const out = detail ? 0.45 * girth(at[1])
        : OLD_PINES.struck_pine.radius * (1.04 - 0.77 * share + 0.39 * (1 - share) ** 15);
      const middle = detail ? Math.PI - 0.06 * step : 2.64 + 0.33 * Math.sin(share * 15);
      return [-1, 0, 1].map((side) => new THREE.Vector3(...reach3(at, out, middle + side * (0.42 + 0.08 * Math.cos(step * 2)), 0)));
    });
    builder.grid(cut, () => WILD.blaze, nextId, { kind: KIND.WOOD });
    // The torn half, down on the rock, splintered end toward the trunk, its dead crown out over the water.
    const torn: Triple[] = [[-0.7, 0.5, 0.2], [-3, 0.6, 0.8], [-6.5, 0.7, 1.5], [-9, 0.9, 2.2]];
    deadPine(builder, torn, 0.32, random, detail, 0.5, detail ? 6 : 3, WILD.char);
    if (!detail) {
      // From across the lake: the torn top, and the dead limbs still out on the burnt side.
      for (let splinter = 0; splinter < 4; splinter += 1) {
        const foot = reach3(pine(0.93), 0.2, splinter * 1.7, 0);
        builder.beam(foot, [foot[0] - 0.2 - 0.13 * splinter, foot[1] + 1.7 - 0.24 * splinter, foot[2] + 0.3 * Math.cos(splinter * 1.7)], 0.11, splinter % 2 ? WILD.char : WILD.blaze, { r2: 0.01, kind: KIND.WOOD }, 3);
      }
      for (let limb = 0; limb < 4; limb += 1) {
        const foot = pine(0.26 + 0.13 * limb);
        const bearing = 2.89 + 0.29 * Math.sin(limb);
        const knee = reach3(foot, 0.7, bearing, 0.25);
        builder.beam(foot, knee, 0.11, WILD.char, { r2: 0.07, kind: KIND.BARK }, 3);
        builder.beam(knee, reach3(knee, 0.55, bearing + 0.3, 0.6), 0.07, WILD.char, { r2: 0.01, kind: KIND.BARK }, 3);
      }
      return;
    }
    for (let splinter = 0; splinter < 6; splinter += 1) {
      builder.cone(0.06, 0.9 + random() * 0.8, WILD.blaze, { pos: [-0.06 + random() * 0.3, 7.6 + random() * 0.6, -0.2 + random() * 0.4], rot: [(random() - 0.5) * 0.4, 0, (random() - 0.5) * 0.4], kind: KIND.WOOD }, 4);
    }
    // The scorch: a dark spiral down the bark, and the ring of sitting stones round the foot.
    for (let turn = 0; turn < 14; turn += 1) {
      const y = 7 - turn * 0.5;
      const angle = turn * 0.7;
      const at: Triple = y > 2.4 ? pine((y / OLD_PINES.struck_pine.squeeze - LANDMARK_SUNK) / OLD_PINES.struck_pine.height) : [0.1, y, 0];
      builder.box(0.12, 0.55, 0.05, WILD.char, { pos: reach3(at, 0.44 * girth(y), angle, 0), rot: [0, -angle, 0.4], flat: true, kind: KIND.PLAIN });
    }
    for (let stone = 0; stone < 7; stone += 1) {
      const angle = (stone / 7) * Math.PI * 2 + 0.4;
      builder.sphere(0.32, stone % 2 ? PAL.granite : PAL.graniteDark, { pos: [Math.cos(angle) * 2.4, 0.18, Math.sin(angle) * 2.4], scale: [1.2, 0.8, 1], kind: KIND.STONE }, 6);
    }
  },

  boom_logs: boomLogs,

  /** A white pine on a flat rock with a fresh axe blaze at chest height: the bark cut away to the pale wood, chips on the rock under it. */
  blaze: (builder, detail) => {
    const random = seededRandom(5);
    const spine: Triple[] = [[0, -0.4, 0], [0.1, 4, 0], [0.4, 9, 0.1], [0.7, 13, 0.1], [0.9, 15.5, 0.2]];
    const crown = farPine(builder, 'blaze', detail ? { spine, radius: 0.34 } : undefined)(1);
    skip(random, 5 * (detail ? 9 : 5));
    // Its leader broke once. The top has grown on to one side.
    const top = nextId();
    needleCloud(builder, reach3(crown, 0.64, 0.18, 0.16), 1.2, '#3a4f32', 0.18, top);
    needleCloud(builder, reach3(crown, 1.5, 0.23, -0.1), 0.82, '#3a4f32', 0.18, top);
    needleCloud(builder, reach3(crown, 0.42, 2.9, 0.02), 0.62, '#3a4f32', 2.9, top);
    builder.box(0.42, 0.8, 0.1, WILD.blaze, { pos: [0.02, 1.45, -0.3], rot: [0.02, 0, 0], kind: KIND.WOOD, glow: 0.25 });
    builder.box(0.3, 0.45, 0.08, WILD.blaze, { pos: [0.04, 0.7, -0.31], kind: KIND.WOOD, glow: 0.2 });
    if (!detail) return;
    builder.box(0.5, 0.9, 0.04, PAL.bark, { pos: [0.02, 1.45, -0.26], kind: KIND.BARK });
    for (let chip = 0; chip < 9; chip += 1) builder.box(0.1, 0.015, 0.05, chip % 3 ? WILD.blaze : PAL.bark, { pos: [(random() - 0.5) * 0.9, 0.02, -0.5 - random() * 0.6], rot: [0, random() * 3, 0], flat: true, kind: KIND.PLAIN });
    // An old blaze lower down, grown over, Dad's.
    builder.box(0.24, 0.32, 0.05, '#9a8268', { pos: [0.33, 0.95, -0.12], rot: [0, -1.2, 0], kind: KIND.WOOD });
  },

  /** Drying Rocks' rack: spruce poles in two tripods and a ridge pole, a line between, a wool shirt, socks and one boot hung to dry, a stone weighing the line. */
  drying_rack: (builder, detail) => {
    const half = 2.2;
    for (const side of [-1, 1]) {
      const top: Triple = [side * half, 2.05, 0];
      for (let leg = 0; leg < 3; leg += 1) {
        const angle = (leg / 3) * Math.PI * 2 + (side > 0 ? 0.3 : 1.2);
        builder.beam([side * half + Math.cos(angle) * 0.8, -0.1, Math.sin(angle) * 0.8], [top[0] - Math.cos(angle) * 0.12, top[1] + 0.25, -Math.sin(angle) * 0.12], 0.04, PAL.bark, { kind: KIND.BARK }, 5);
      }
    }
    builder.beam([-half - 0.4, 2.02, 0], [half + 0.4, 2.0, 0], 0.045, PAL.woodDark, { kind: KIND.BARK }, 6);
    builder.beam([-half, 1.4, 0.4], [half, 1.35, 0.4], 0.008, '#d9c79b', PEN, 3);
    // What hangs: the shirt over the pole, the socks on the line, the boot upside down on a stake.
    builder.box(0.9, 0.75, 0.05, WILD.wool, { pos: [-0.8, 1.62, 0.04], kind: KIND.CLOTH });
    builder.box(0.9, 0.06, 0.4, WILD.wool, { pos: [-0.8, 2.05, 0.02], kind: KIND.CLOTH });
    for (const x of [0.5, 0.85]) builder.box(0.13, 0.4, 0.04, WILD.sock, { pos: [x, 1.18, 0.4], kind: KIND.CLOTH });
    builder.beam([1.7, -0.1, -0.9], [1.72, 0.85, -0.9], 0.025, PAL.bark, { kind: KIND.BARK }, 4);
    builder.box(0.13, 0.3, 0.14, PAL.bark, { pos: [1.72, 0.98, -0.9], kind: KIND.CLOTH });
    builder.box(0.13, 0.12, 0.28, PAL.bark, { pos: [1.72, 1.08, -0.97], kind: KIND.CLOTH });
    if (!detail) return;
    builder.box(0.9, 0.7, 0.05, '#7f3c30', { pos: [-0.8, 1.64, -0.02], kind: KIND.CLOTH });
    for (const side of [-1, 1]) builder.box(0.22, 0.62, 0.05, WILD.wool, { pos: [-0.8 + side * 0.52, 1.75, 0.04], rot: [0, 0, side * 0.25], kind: KIND.CLOTH });
    builder.beam([-0.45, 1.98, 0.04], [-0.45, 1.3, 0.05], 0.006, '#e8dcc4', PEN, 3);
    builder.box(0.45, 0.25, 0.2, PAL.ochre, { pos: [0.2, 0.12, -1.2], rot: [0, 0.4, 0.1], kind: KIND.CLOTH });
    builder.sphere(0.25, PAL.granite, { pos: [-1.6, 0.12, 0.9], scale: [1.3, 0.6, 1], kind: KIND.STONE }, 6);
    for (const x of [-1.4, -0.8, 0.2]) builder.box(0.03, 0.04, 0.06, PAL.wood, { pos: [x, 1.4, 0.4], kind: KIND.WOOD });
  },

  /**
   * Plane Bay: a yellow 1950s bush plane on floats, nose down in the reeds since the winter of 1961. A lofted fuselage
   * with its cabin glass, a strut-braced high wing with rounded tips, a tapered tail, the engine cowl and a bent
   * two-blade prop, two floats on their struts. The right float has sunk to its deck and rolled out on a snapped
   * strut; the paint has gone chalky and rust runs from the exhaust.
   */
  bush_plane: (builder, detail) => {
    const yellow = WILD.planeYellow;
    const chalk = '#e2cd8a';
    const dark = WILD.planeYellowDark;
    const trim = '#7f3c30';
    // The whole aircraft, nose down 0.2 rad with the float bows in the mud, yawed, and rolled toward the sunk float.
    const pose = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.2, 0.15, -0.07, 'YXZ')).setPosition(0, 0.15, 0);
    moved(builder, pose, () => {
      // The fuselage: cowl, cabin, and a long taper to the tail post. Nose toward -z.
      const body: Section[] = [
        { z: -4.35, y: 2.05, w: 0.5, h: 0.5 }, { z: -4.1, y: 2.05, w: 0.58, h: 0.58 }, { z: -3.5, y: 2.08, w: 0.62, h: 0.64 },
        { z: -3.0, y: 2.15, w: 0.64, h: 0.72 }, { z: -2.2, y: 2.2, w: 0.64, h: 0.77 }, { z: -1.0, y: 2.2, w: 0.63, h: 0.77 },
        { z: 0.0, y: 2.22, w: 0.58, h: 0.7 }, { z: 1.0, y: 2.28, w: 0.48, h: 0.58 }, { z: 2.2, y: 2.38, w: 0.36, h: 0.45 },
        { z: 3.4, y: 2.48, w: 0.25, h: 0.33 }, { z: 4.5, y: 2.58, w: 0.15, h: 0.24 }, { z: 5.15, y: 2.62, w: 0.07, h: 0.16 }, { z: 5.2, y: 2.62, w: 0.01, h: 0.02 },
      ];
      const sections = detail ? body : [body[0], body[2], body[4], body[6], body[8], body[12]];
      loft(builder, sections, detail ? 18 : 8, (along, angle) => {
        const z = -4.35 + along * 9.5;
        const up = Math.sin(angle);
        const side = Math.abs(Math.cos(angle));
        // The cabin's side windows (two panes, a frame between) and the windscreen.
        if (detail && z > -2.85 && z < -0.75 && Math.abs(z + 1.8) > 0.12 && up > 0.12 && up < 0.82 && side > 0.4) return TONE.glassDark;
        if (detail && z > -3.05 && z < -2.75 && up > 0.6) return TONE.glassDark;
        if (up > -0.12 && up < 0.05 && z > -3.4) return trim;
        if (z < -3.5) return up > 0.7 ? dark : yellow;
        return up < -0.5 ? chalk : yellow;
      }, { power: 2.8 });
      // The cowl's lip and spinner, and the prop: one blade bent back where it hit the ice.
      builder.torus(0.5, 0.06, dark, { pos: [0, 2.05, -4.36], kind: KIND.METAL }, detail ? 14 : 8);
      builder.cyl(0.47, 0.47, 0.05, '#3b3936', { pos: [0, 2.05, -4.3], rot: [Math.PI / 2, 0, 0], kind: KIND.METAL }, detail ? 14 : 8);
      builder.cone(0.2, 0.32, PAL.tin, { pos: [0, 2.05, -4.5], rot: [-Math.PI / 2, 0, 0], kind: KIND.METAL }, 8);
      builder.plank([0, 2.05, -4.5], [0.25, 3.1, -4.5], 0.2, 0.05, PAL.iron, { kind: KIND.METAL, twist: 0.4 });
      builder.plank([0, 2.05, -4.5], [-0.2, 1.4, -4.45], 0.2, 0.05, PAL.iron, { kind: KIND.METAL, twist: -0.4 });
      builder.plank([-0.2, 1.4, -4.45], [-0.3, 1.05, -4.1], 0.17, 0.05, PAL.iron, { kind: KIND.METAL, twist: -0.6 });
      // The high wing: 14.6 m of it, rounded tips, a little dihedral, on top of the cabin.
      const half = 7.3;
      const spans = detail ? [-1, -0.97, -0.9, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.9, 0.97, 1] : [-1, -0.85, -0.4, 0, 0.4, 0.85, 1];
      const wing = spans.map((share): Station => {
        const tip = Math.max(0, (Math.abs(share) - 0.85) / 0.15);
        const round = 1 - Math.sqrt(Math.max(0, 1 - tip * tip));
        return { lead: [share * half, 2.98 + Math.abs(share) * half * 0.03 + 0.02, -2.6 + round * 0.55], chord: 2.05 - round * 1.2 - Math.abs(share) * 0.15, thick: 0.13 - Math.abs(share) * 0.04 };
      });
      foil(builder, wing, [0, 0, 1], [0, 1, 0], detail ? 12 : 6, (along, upper) => (upper ? (detail && Math.abs(along - 0.5) > 0.42 ? dark : yellow) : chalk));
      // Struts: one each side from the cabin's floor to the wing, a jury strut off its middle.
      for (const side of [-1, 1]) {
        const foot: Triple = [side * 0.55, 1.62, -1.55];
        const head: Triple = [side * 3.4, 2.98 + 3.4 * 0.03, -1.65];
        builder.plank(foot, head, 0.16, 0.05, dark, { kind: KIND.PAINT });
        if (detail) builder.beam([side * 2, 2.32, -1.6], [side * 2, 2.99, -1.6], 0.025, PAL.iron, { kind: KIND.METAL }, 4);
        // Navigation lights on the tips, and the hinge lines of flap and aileron.
        if (!detail) continue;
        builder.sphere(0.07, side < 0 ? '#a33a2e' : '#4f7f5a', { pos: [side * 7.32, 3.2, -1.7], flat: true, kind: KIND.PLAIN }, 6);
        builder.beam([side * 0.7, 3.04, -0.95], [side * 6.6, 3.04 + 6.6 * 0.03, -0.98], 0.012, PAL.iron, PEN, 3);
        builder.beam([side * 4, 3.0 + 4 * 0.03, -1.0], [side * 4, 3.0 + 4 * 0.03, -0.62], 0.012, PAL.iron, PEN, 3);
      }
      // The tail: a tapered tailplane, the fin and rudder, a fillet down the spine.
      const tail = [-1, -0.5, 0, 0.5, 1].map((share): Station => ({ lead: [share * 2.1, 2.6, 4.15 + Math.abs(share) * 0.45], chord: 1.05 - Math.abs(share) * 0.4, thick: 0.05 }));
      foil(builder, detail ? tail : [tail[0], tail[2], tail[4]], [0, 0, 1], [0, 1, 0], detail ? 8 : 4, (_along, upper) => (upper ? yellow : chalk));
      const fin = [0, 0.33, 0.66, 1].map((share): Station => ({ lead: [0, 2.68 + share * 1.55, 3.6 + share * 0.95], chord: 1.6 - share * 0.75, thick: 0.05 }));
      foil(builder, detail ? fin : [fin[0], fin[3]], [0, 0, 1], [1, 0, 0], detail ? 8 : 4, () => yellow);
      if (detail) {
        builder.beam([0.06, 2.75, 4.75], [0.06, 4.2, 5.15], 0.012, PAL.iron, PEN, 3);
        builder.beam([-0.06, 2.75, 4.75], [-0.06, 4.2, 5.15], 0.012, PAL.iron, PEN, 3);
        builder.beam([-1.9, 2.62, 4.95], [1.9, 2.62, 4.95], 0.012, PAL.iron, PEN, 3);
        builder.box(0.03, 0.28, 0.5, trim, { pos: [0.065, 3.7, 4.8], rot: [0.55, 0, 0], kind: KIND.PAINT });
        builder.box(0.03, 0.28, 0.5, trim, { pos: [-0.065, 3.7, 4.8], rot: [0.55, 0, 0], kind: KIND.PAINT });
        // The cabin door, its handle, the step; letters down both sides.
        for (const [a, b] of [[[-0.66, 1.65, -2.2], [-0.66, 2.75, -2.2]], [[-0.66, 1.65, -1.15], [-0.66, 2.75, -1.15]], [[-0.66, 1.65, -2.2], [-0.66, 1.65, -1.15]]] as const) builder.beam(a as unknown as Triple, b as unknown as Triple, 0.012, PAL.iron, PEN, 3);
        builder.box(0.05, 0.04, 0.2, PAL.tin, { pos: [-0.68, 2.15, -1.35], kind: KIND.METAL });
        builder.stencil('CF-BKJ', [0.6, 2.05, 1.95], [0, 0, -1], [0, 1, 0], 0.32, PAL.ink);
        builder.stencil('CF-BKJ', [-0.6, 2.05, 0.3], [0, 0, 1], [0, 1, 0], 0.32, PAL.ink);
        // Cowl louvres, the exhaust stub, and the rust it has run down the side.
        for (let louvre = 0; louvre < 4; louvre += 1) builder.beam([0.6, 1.85 + louvre * 0.12, -3.95], [0.62, 1.85 + louvre * 0.12, -3.6], 0.012, PAL.iron, PEN, 3);
        builder.beam([0.55, 1.62, -3.6], [0.75, 1.5, -3.3], 0.05, PAL.rustDark, { kind: KIND.METAL }, 6);
        builder.box(0.02, 0.12, 1.6, PAL.rust, { pos: [0.6, 1.62, -2.6], flat: true, kind: KIND.PLAIN });
      }
      // The floats: each a closed hull with a step under its middle, a V bottom and a flat deck.
      const floatSections = (x: number): Section[] => [
        { z: -3.95, x, y: 0.62, w: 0.01, h: 0.01 }, { z: -3.9, x, y: 0.6, w: 0.08, h: 0.05 }, { z: -3.4, x, y: 0.5, w: 0.26, h: 0.22 }, { z: -2.6, x, y: 0.42, w: 0.36, h: 0.34 },
        { z: -1.5, x, y: 0.4, w: 0.38, h: 0.37 }, { z: 0, x, y: 0.39, w: 0.38, h: 0.38 }, { z: 0.06, x, y: 0.45, w: 0.37, h: 0.32 },
        { z: 1.5, x, y: 0.53, w: 0.3, h: 0.22 }, { z: 2.6, x, y: 0.61, w: 0.2, h: 0.11 }, { z: 3.2, x, y: 0.65, w: 0.06, h: 0.03 }, { z: 3.24, x, y: 0.66, w: 0.01, h: 0.01 },
      ];
      // The right float sunk to its deck, rolled out and its bow under, on a snapped rear strut.
      const sunk = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.12, 0, -0.3)).setPosition(0.35, -0.55, 0.1);
      for (const side of [-1, 1]) {
        const own = side > 0 ? sunk : new THREE.Matrix4();
        const x = side * 1.35;
        moved(builder, own, () => {
          const shape = floatSections(x);
          loft(builder, detail ? shape : [shape[0], shape[3], shape[5], shape[7], shape[10]], detail ? 12 : 6, (along, angle) => (Math.sin(angle) > 0.7 ? '#828b8b' : along > 0.85 && Math.sin(angle) < 0 ? '#6f7676' : WILD.float), { power: 3.2, kind: KIND.METAL, keel: 0.1 });
          if (!detail) return;
          builder.plank([x, 0.64, 3.12], [x, 0.3, 3.32], 0.03, 0.22, PAL.iron, { kind: KIND.METAL });
          for (const z of [-2.8, 2.2]) builder.box(0.16, 0.05, 0.05, PAL.tin, { pos: [x, 0.8, z], kind: KIND.METAL });
        });
        // Struts from each float's deck up to the fuselage's belly, front and back.
        for (const [index, z] of [-1.8, 0.4].entries()) {
          const deck = through(own, [x, 0.77, z]);
          const belly: Triple = [side * 0.42, 1.52, z];
          if (side > 0 && index === 1) {
            // Snapped: a stub down from the belly, and the rest still on the float, pointing at nothing.
            builder.beam(belly, [side * 0.7, 1.15, z + 0.05], 0.045, PAL.iron, { kind: KIND.METAL }, 5);
            builder.beam(deck, [deck[0] - 0.2, deck[1] + 0.45, deck[2]], 0.045, PAL.iron, { kind: KIND.METAL }, 5);
          } else builder.beam(belly, deck, 0.045, PAL.iron, { kind: KIND.METAL }, 5);
        }
      }
      if (detail) {
        // A spreader bar between the floats where it held, and one cross wire.
        builder.beam(through(new THREE.Matrix4(), [-1.35, 0.95, -1.8]), through(sunk, [1.35, 0.95, -1.8]), 0.03, PAL.iron, { kind: KIND.METAL }, 4);
        builder.beam([-1.35, 0.85, -1.8], [0.42, 1.52, 0.4], 0.008, PAL.iron, PEN, 3);
      }
    });
    if (!detail) return;
    // Reeds round her and through the floats, thick enough to take a wash.
    const random = seededRandom(1961);
    for (let clump = 0; clump < 7; clump += 1) {
      const cx = (random() - 0.5) * 9;
      const cz = -4 + random() * 9;
      for (let reed = 0; reed < 5; reed += 1) {
        const x = cx + (random() - 0.5) * 1.1;
        const z = cz + (random() - 0.5) * 1.1;
        const height = 0.8 + random() * 0.7;
        builder.cone(0.13, height, random() < 0.5 ? TONE.reed : TONE.reedPale, { pos: [x, height / 2 - 0.1, z], rot: [(random() - 0.5) * 0.3, 0, (random() - 0.5) * 0.3], kind: KIND.LEAF }, 5);
        if (reed % 3 === 0) builder.cyl(0.05, 0.05, 0.22, TONE.cattail, { pos: [x, height - 0.15, z], kind: KIND.PLAIN }, 5);
      }
    }
  },

  /** The ranger's hut under the fire tower: a small board hut with a shed roof, its door shut, a stovepipe, a woodpile and a bench under the window. */
  ranger_hut: (builder, detail) => {
    battenWalls(builder, 3.6, 3.2, 2.3, '#7c8a73', detail);
    builder.box(4.2, 0.14, 3.9, TONE.shingleDark, { pos: [0, 2.75, 0], rot: [-0.2, 0, 0], kind: KIND.SHINGLE });
    builder.box(3.6, 0.6, 0.16, '#7c8a73', { pos: [0, 2.6, 1.6], kind: KIND.SIDING });
    builder.box(4, 0.5, 3.6, '#a59f9b', { pos: [0, -0.15, 0], kind: KIND.STONE });
    if (!detail) return;
    builder.box(0.9, 1.9, 0.08, TONE.door, { pos: [-0.8, 0.95, -1.64], kind: KIND.WOOD });
    builder.box(0.08, 0.08, 0.08, WILD.brass, { pos: [-0.45, 1.0, -1.7], kind: KIND.METAL });
    pane(builder, [0.8, 1.5, -1.66], 0.8, 0.65, 0, { frame: PAL.cream });
    builder.box(1.4, 0.07, 0.36, TONE.board, { pos: [0.8, 0.45, -1.95], kind: KIND.WOOD });
    for (const x of [0.25, 1.35]) builder.box(0.08, 0.45, 0.3, TONE.boardDark, { pos: [x, 0.22, -1.95], kind: KIND.WOOD });
    stovepipe(builder, 1.1, 2.9, 0.6, 0.8);
    moved(builder, turnY(Math.PI / 2, 2.25, 0, 0), () => woodpile(builder, 0, 0, 2.4, 5));
    builder.box(0.9, 0.3, 0.04, PAL.cream, { pos: [-0.8, 2.08, -1.64], kind: KIND.PAINT });
    builder.stencil('RANGER', [-0.43, 2.02, -1.67], [-1, 0, 0], [0, 1, 0], 0.15, PAL.rustDark);
  },

  /** The leaning pine at Rabbit Ears: one old white pine leaning far out over the tarn from a bank of bared roots, its crown nearly over the water. */
  leaning_pine: (builder, detail) => {
    const random = seededRandom(23);
    const spine: Triple[] = [[0, -0.3, 0], [0.2, 2.5, -1.2], [0.4, 5.5, -3.6], [0.7, 8.6, -6.8], [1.0, 11.2, -9.6]];
    // The bough with Tom's paddle on it goes into the trunk 6.2 m up (look/crossing-shore.ts), so it is thick that far.
    farPine(builder, 'leaning_pine', detail ? { spine, radius: 0.48, full: 6.4 } : undefined);
    skip(random, 5 * (detail ? 9 : 5));
    for (let root = 0; root < (detail ? 8 : 4); root += 1) {
      const angle = Math.PI * 0.2 + (root / 8) * Math.PI * 1.6;
      builder.tube([[0, 0.25, 0], [Math.cos(angle) * 0.9, 0.35, Math.sin(angle) * 0.9 + 0.3], [Math.cos(angle) * 2, -0.1, Math.sin(angle) * 1.8 + 0.6]], 0.11, PAL.bark, { kind: KIND.BARK, steps: 8 }, 5);
    }
    if (!detail) return;
    builder.sphere(1.2, '#7a6650', { pos: [0, -0.5, 0.6], scale: [1.6, 0.55, 1.2], kind: KIND.SOIL }, 8);
    for (let stone = 0; stone < 4; stone += 1) builder.sphere(0.25, PAL.granite, { pos: [(random() - 0.5) * 2.4, 0.05, -0.6 - random()], scale: [1.2, 0.6, 1], kind: KIND.STONE }, 5);
  },

  /** Whistle Rock: Tom's red canoe pulled up on the bare rock, a hole in her bow you could put a boot through, and a tarp pitched over a paddle beside her. */
  red_canoe: (builder, detail) => {
    const hole = (along: number, around: number): boolean => detail && along < 0.17 && along > 0.08 && around > 0.2 && around < 0.42;
    moved(builder, turnY(0.25, 0, 0.02, 0), () => {
      const skin = hullSkin(builder, 4.9, 0.92, 0.36, (along, around) => (hole(along, around) ? null : around > 0.38 && around < 0.62 ? WILD.redCanoeDark : WILD.redCanoe), { sheer: 0.22, steps: detail ? [20, 10] : [10, 5], kind: KIND.PAINT });
      hullSkin(builder, 4.86, 0.92, 0.36, () => WILD.cedar, { sheer: 0.22, inset: 0.03, steps: detail ? [16, 8] : [8, 4], kind: KIND.WOOD });
      for (const side of [-1, 1]) {
        const rail: Triple[] = [];
        for (let i = 0; i <= 10; i += 1) rail.push(skin.gunwale(i / 10, side));
        builder.tube(rail, 0.03, PAL.woodDark, { kind: KIND.WOOD, steps: detail ? 30 : 10 }, 5);
      }
      if (!detail) return;
      for (const along of [0.3, 0.5, 0.7]) {
        const [px, py, pz] = skin.gunwale(along, -1);
        builder.box(Math.abs(px) * 2, 0.04, along === 0.5 ? 0.09 : 0.3, PAL.wood, { pos: [0, py - (along === 0.5 ? 0.02 : 0.14), pz], kind: KIND.WOOD });
      }
      // The splintered edge of the hole.
      for (let splinter = 0; splinter < 5; splinter += 1) builder.cone(0.02, 0.18, WILD.cedar, { pos: [-0.25 - splinter * 0.02, 0.18 + splinter * 0.03, -2.0 + splinter * 0.09], rot: [0, 0, 1.4], kind: KIND.WOOD }, 4);
    });
    // The tarp, ridged over a paddle stood on its blade, staked to stones.
    const pole: Triple = [-1.9, 0, -0.4];
    builder.beam([pole[0], 0, pole[2]], [pole[0], 1.25, pole[2]], 0.02, PAL.woodLight, { kind: KIND.WOOD }, 5);
    builder.box(0.16, 0.5, 0.03, PAL.woodLight, { pos: [pole[0], 0.25, pole[2]], kind: KIND.WOOD });
    for (const side of [-1, 1]) builder.box(1.5, 0.03, 2.1, WILD.tarp, { pos: [pole[0] + side * 0.5, 0.78, pole[2] + 0.6], rot: [0, 0, side * -0.78], kind: KIND.CLOTH });
    if (!detail) return;
    for (const [x, z] of [[-2.9, -0.4], [-0.9, -0.4], [-2.9, 1.6], [-0.9, 1.6]]) builder.sphere(0.16, PAL.granite, { pos: [x, 0.08, z], scale: [1.2, 0.7, 1], kind: KIND.STONE }, 5);
    builder.beam([pole[0], 1.25, pole[2]], [pole[0], 0.05, pole[2] - 1.2], 0.006, '#d9c79b', PEN, 3);
    builder.beam([pole[0], 1.25, pole[2] + 1.65], [pole[0], 0.05, pole[2] + 2.6], 0.006, '#d9c79b', PEN, 3);
    builder.beam([pole[0], 1.24, pole[2]], [pole[0], 1.24, pole[2] + 1.65], 0.02, PAL.woodDark, { kind: KIND.WOOD }, 4);
    // His little fire's ashes, the small pack, a pot, three jars in a row on the rock.
    builder.cyl(0.22, 0.26, 0.04, '#6a625e', { pos: [-1.2, 0.02, -1.6], flat: true, kind: KIND.PLAIN }, 12);
    for (const angle of [0.3, 1.9, 3.6]) builder.beam([-1.2 + Math.cos(angle) * 0.35, 0.04, -1.6 + Math.sin(angle) * 0.35], [-1.2, 0.08, -1.6], 0.025, WILD.char, { kind: KIND.BARK }, 4);
    builder.box(0.4, 0.42, 0.25, PAL.ochre, { pos: [-1.6, 0.21, 0.6], rot: [0, 0.3, 0], kind: KIND.CLOTH });
    builder.cyl(0.12, 0.1, 0.16, PAL.iron, { pos: [-0.95, 0.08, -1.3], kind: KIND.METAL }, 8);
    for (const x of [0.9, 1.15, 1.4]) builder.cyl(0.06, 0.06, 0.16, '#b9c6bd', { pos: [x, 0.08, 1.4], kind: KIND.PLAIN, glow: 0.2 }, 8);
  },
};

/** The kinds this file adds (not in the island table until their places are seated; four wait for stage 6). */
export const NEW_KINDS = [
  'beaver_dam', 'beaver_lodge', 'burn_snags', 'struck_pine', 'boom_logs', 'blaze', 'drying_rack', 'bush_plane', 'ranger_hut', 'leaning_pine', 'red_canoe',
] as const satisfies readonly LandmarkKind[];

