/**
 * The great blue heron's wing, open and shut. Real quills lie in rows like slates: ten long ones fanned from the hand,
 * the secondaries along the forearm, greater coverts over their roots, median coverts over those, and the small
 * feathers that run smooth into the leading edge. Each blade here is cambered and stands clear of the one it lies
 * over, so the light, the row's shade and the pen find a real step between them (`material.ts`, kind `FEATHER`).
 *
 * The open wing is drawn in the rig's own span and chord (`point`, from `birds.ts`): the arch, the twist and the wrist
 * come from there. The shut one lies on the flank it covers, by the sampler of its skin (`plumage.js`).
 */
import { Vector3 } from 'three';
import { type Builder, nextId } from '../b2/geo.js';
import { smooth } from './rig.ts';
import { gridNormals, mixRgb, PAINTED, rgb } from './sculpt.ts';
import type { Rgb } from './sculpt.ts';

type WingPoint = (x: number, height: number, z: number) => Vector3;

/** How far along the shaft, half the blade's width there (1 its widest), and how high it stands (1 its highest). */
type Cut = readonly [along: number, half: number, rise: number];

/** The outer quills step in past the middle, so their ends stand apart like fingers. */
const FINGER: Cut[] = [[0, .52, -.5], [.3, .98, .5], [.57, 1, .95], [.72, .76, 1], [.92, .6, .7], [1, .12, .2]];
const QUILL: Cut[] = [[0, .55, -.5], [.42, .98, .6], [.8, 1, 1], [.95, .7, .8], [1, .2, .5]];
const COVERT: Cut[] = [[0, .55, -.6], [.5, 1, .8], [.88, .86, 1], [1, .28, .6]];
const SCALE: Cut[] = [[0, .7, -.5], [.68, 1, 1], [1, .3, .5]];
/** Broad over the shoulder, and drawn out to a loose end. */
const SCAPULAR: Cut[] = [[0, .3, -.5], [.22, .95, .5], [.5, 1, 1], [.78, .56, .8], [1, .08, .2]];
/** The same on the shut wing, longer in the shaft: full past the middle and then drawn out. */
const PLUMED: Cut[] = [[0, .4, -.5], [.25, .98, .5], [.55, 1, .95], [.8, .6, 1], [1, .08, .4]];
/** A small one with nothing over its root: it grows out of the skin from a point. */
const BUD: Cut[] = [[0, .14, -.5], [.32, .86, .5], [.7, 1, 1], [1, .3, .5]];

interface Blade {
  cuts: readonly Cut[];
  /** The colour at its root, over its middle and at its tip. */
  wash: readonly [Rgb, Rgb, Rgb];
  /** How far along it the row above reaches. */
  covered: number;
  seed: number;
  id: number;
  /** How light it is along the edge the next one lies over, down its shaft and along its free edge: what tells one from the next from far off. */
  shade?: readonly [number, number, number];
  /** Too narrow to need a shaft of its own. */
  thin?: boolean;
}

/** One blade through `at(along, across, rise)`: across runs from the edge the next blade in lies over (-1) to its free edge (1). */
function blade(builder: Builder, side: number, { cuts, wash, covered, seed, id, thin, shade }: Blade, at: (along: number, across: number, rise: number) => Vector3): void {
  const columns = (thin ? [-1, 1] : [-1, 0, 1]).map((k) => side > 0 ? k : -k);
  const sheet = cuts.map(([along, half, rise]) => columns.map((k) => at(along, k * half, rise)));
  const normals = gridNormals(sheet, false);
  const raw = builder as unknown as { p: number[]; n: number[]; c: number[]; i: number[]; t: number[] };
  const v = new Vector3();
  const push = (i: number, j: number): void => {
    const along = cuts[i][0];
    const colour = along < .5 ? mixRgb(wash[0], wash[1], along * 2) : mixRgb(wash[1], wash[2], along * 2 - 1);
    v.copy(sheet[i][j]);
    if (builder.root) v.applyMatrix4(builder.root);
    raw.p.push(v.x, v.y, v.z);
    v.copy(normals[i][j]);
    if (builder.root) v.transformDirection(builder.root);
    raw.n.push(v.x, v.y, v.z);
    const lit = shade ? shade[Math.round(columns[j]) + 1] : 1;
    raw.c.push(colour[0] * lit, colour[1] * lit, colour[2] * lit);
    raw.i.push(id, 0, PAINTED.FEATHER, 0);
    // The edges are where the blade's own are, however narrow it is there.
    raw.t.push(along, columns[j], covered, seed);
  };
  for (let i = 0; i < cuts.length - 1; i++) for (let j = 0; j < columns.length - 1; j++) {
    for (const [a, b] of [[i, j], [i + 1, j], [i, j + 1], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) push(a, b);
  }
}

const slate = (...hexes: [string, string, string]): [Rgb, Rgb, Rgb] => [rgb(hexes[0]), rgb(hexes[1]), rgb(hexes[2])];
const PRIMARY = slate('#46617b', '#263e58', '#13233a');
const SECONDARY = slate('#4f6b85', '#38536f', '#213750');
const GREATER = slate('#6b8ba3', '#8fadc0', '#bccfd9');
const MEDIAN = slate('#7f9db1', '#a4bdcb', '#c9d8de');
const LESSER = slate('#4f6b82', '#68859a', '#8aa4b3');
const LINING = slate('#7e98a9', '#a3b9c4', '#c3d1d4');
const THUMB = slate('#3d566e', '#2b435b', '#1f3247');
const TAIL = slate('#5f7d95', '#4a6882', '#35506a');
const PIT = slate('#5d7b92', '#7391a6', '#a2b9c6');

/** Tips of the hand's quills, from the outermost in, in spans and chords. */
const FAN = [[.93, -.2], [1.06, -.125], [1.115, 0], [1.095, .14], [1.02, .275], [.89, .39], [.73, .478], [.55, .54], [.365, .585], [.19, .61]];

/**
 * The quills and coverts of one half of an open wing. `span` and `chord` in metres; `top` is how high the wing's own
 * skin stands at a place on it, so a covert hugs it.
 */
export function heronQuills(
  builder: Builder, side: number, hand: boolean, ids: { quills: number; coverts: number; skin: number },
  span: number, chord: number, point: WingPoint, top: (x: number, z: number, under: boolean) => number,
): void {
  /** A blade from a root to a tip, both [span, chord, height in chords], so many metres to its edge. `tilt`: how far its free edge is lifted, `bow`: how far its tip is drawn back. */
  const lay = (id: number, cuts: readonly Cut[], paint: readonly [Rgb, Rgb, Rgb], root: readonly number[], tip: readonly number[],
    half: number, rise: number, covered: number, seed: number, bow = 0, tilt = .012, camber = .012): void => {
    // No two neighbours are quite of a tone.
    const tone = 1 + .13 * (Math.abs(Math.sin(seed * 41.7)) - .5);
    const wash = paint.map((rgb_) => rgb_.map((v) => v * tone) as unknown as Rgb) as unknown as readonly [Rgb, Rgb, Rgb];
    const dx = (tip[0] - root[0]) * span, dz = (tip[1] - root[1]) * chord;
    const length = Math.hypot(dx, dz);
    const [ox, oz] = [dz / length, -dx / length];
    blade(builder, side, { cuts, wash, covered, seed, id }, (t, k, up) => {
      const out = k * half * (k > 0 ? .82 : 1.12) - bow * t * t;
      return point(root[0] + (dx * t + ox * out) / span,
        root[2] + (tip[2] - root[2]) * t + rise * up + tilt * k - camber * Math.abs(k),
        root[1] + (dz * t + oz * out) / chord);
    });
  };
  if (hand) {
    for (const [i, [tx, tz]] of FAN.entries()) {
      const f = i / 9;
      const root = [.27 - .25 * f, -.1 + .232 * f, .03 - .055 * f];
      lay(ids.quills, i < 5 ? FINGER : QUILL, PRIMARY, root, [tx, tz, .052 - .075 * f], .0212 + .0058 * f, .02, .34 + .06 * Math.sin(i * 2.4), .13 + .37 * i, .02 - .012 * f);
    }
    // A row over their roots and one under them, turned in towards the forearm's.
    for (let i = 0; i < 7; i++) {
      const f = i / 6, [tx, tz] = FAN[Math.round(1 + f * 8)];
      const root = [.24 - .2 * f, -.16 + .16 * f];
      const reach = .38 + .17 * f + .03 * Math.sin(i * 2.1);
      const tip = [root[0] + (tx - root[0]) * reach, root[1] + (tz - root[1]) * reach];
      lay(ids.coverts, COVERT, GREATER, [...root, top(root[0], root[1], false) - .012], [...tip, .05 - .02 * f], .0175 + .006 * f, .016, .3, .21 + .29 * i, .008);
      const under = reach * (.68 + .1 * f);
      lay(ids.coverts, SCALE, LINING, [...root, top(root[0], root[1], true) + .012], [root[0] + (tx - root[0]) * under, root[1] + (tz - root[1]) * under, -.04 - .012 * f], .0165 + .005 * f, -.01, .15, .5 + .2 * i, .008, -.006, .004);
      // Under those, close up to the leading edge, a row of short ones.
      if (i % 2) continue;
      const short = [root[0] - .02 + .01 * f, root[1] - .1];
      lay(ids.skin, SCALE, LESSER, [...short, top(short[0], short[1], true) + .012], [short[0] + .1 - .04 * f, short[1] + .2 + .06 * f, top(short[0] + .06, short[1] + .17, true) - .022], .029, -.008, 0, .37 + .23 * i, .004, -.005, .004);
    }
    // The thumb: two stiff ones off the wrist, along the leading edge.
    for (const [x, z, length] of [[-.02, -.3, .42], [-.05, -.24, .33]]) {
      lay(ids.coverts, SCALE, THUMB, [x, z, top(x, z, false) - .006], [x + length, z + .02, top(x + length, z, false) + .045], .0135, .016, 0, .29 + x, .01);
    }
    return;
  }
  const count = 10;
  for (let i = 0; i < count; i++) {
    const x = .045 + .93 * (i / (count - 1));
    // The innermost are long and soft, and fall over the root of the tail.
    const inner = Math.max(0, 1 - x / .3);
    const end = .7 + .06 * inner - .07 * x + .016 * Math.sin(i * 2.7);
    lay(ids.quills, QUILL, SECONDARY, [x - .01, -.05, -.004], [x + .012 + .075 * x, end, -.028 + .02 * x], .0265, .017, .62, .17 + .31 * i, .006);
  }
  for (let i = 0; i < 9; i++) {
    const x = .08 + .92 * (i / 8);
    const inner = Math.max(0, 1 - x / .34);
    const lie = .02 + .06 * x;
    const end = .345 + .13 * inner - .03 * x + .014 * Math.sin(i * 1.9 + 1);
    lay(ids.coverts, COVERT, GREATER, [x - lie, -.07, top(x, -.07, false) - .02], [x + lie, end, .036 + .014 * inner], .0265, .018, .42, .33 + .27 * i, .005);
    // Close to the back the skin they grow from falls away to the shoulder.
    const sunk = .15 * (1 - smooth(.08, .48, x));
    lay(ids.skin, SCALE, MEDIAN, [x - .045 - lie * .6, -.21, top(x, -.21, false) - .016 - sunk], [x - .045 + lie * .6, .1 + .09 * inner - .02 * x + .012 * Math.sin(i * 2.3), top(x, .1, false) + .024 - .3 * sunk], .0275, .016, .28, .41 + .23 * i, .004, .005, .006);
    if (i > 0) lay(ids.coverts, SCALE, LINING, [x - lie, -.08, top(x, -.08, true) + .014], [x + lie, .3 - .03 * x + .014 * Math.sin(i * 1.4), -.05], .031, -.014, .2, .61 + .19 * i, .005, -.008);
    if (i > 1) lay(ids.skin, SCALE, LESSER, [x - .05 - lie, -.27, top(x - .05, -.27, true) + .012], [x - .05 + lie * .6, .02 - .02 * x + .012 * Math.sin(i * 2.1), top(x, .0, true) - .024], .036, -.01, 0, .47 + .29 * i, .004, -.006);
  }
}

/**
 * The long soft feathers of the pit of the wing, laid back over the skin between the flank and the arm and out past its
 * edge, the upper over the lower. `sheet`: that skin, rows out from the flank, each from the breast to the tail.
 */
export function heronPit(builder: Builder, side: number, id: number, sheet: readonly (readonly Vector3[])[]): void {
  const place = (row: number, column: number): Vector3 => {
    const i = Math.min(sheet.length - 2, Math.max(0, Math.floor(row))), j = Math.min(sheet[0].length - 2, Math.max(0, Math.floor(column)));
    const near = sheet[i][j].clone().lerp(sheet[i + 1][j], row - i);
    return near.lerp(sheet[i][j + 1].clone().lerp(sheet[i + 1][j + 1], row - i), column - j);
  };
  const out = new Vector3();
  for (let i = 0; i < 5; i++) {
    const row = .3 + .6 * i, root = .62 + .1 * i, tip = 4.05 + .22 * Math.sin(1.4 + 1.9 * i) - .1 * i;
    blade(builder, -side, { cuts: COVERT, wash: PIT, covered: .04, seed: .19 + .23 * i, id }, (t, k, up) => {
      const at = [row - .56 * k - .26 * t * t, root + (tip - root) * t] as const;
      const p = place(at[0], at[1]);
      out.copy(place(at[0] + .1, at[1])).sub(p).cross(place(at[0], at[1] + .1).sub(p)).normalize();
      // Away from the bird: the skin is wound the other way about on its other side.
      if (out.x * side < 0) out.negate();
      return p.addScaledVector(out, .003 + .002 * i + .005 * up + .003 * k * t);
    });
  }
}

/** A place on the shut wing's skin: which side, millimetres from the tail forward, the angle up its flank, millimetres clear of it. */
type Skin = (side: number, station: number, angle: number, relief: number) => number[];

/** Tip and root station, tip and root angle, half width as an angle, rows under it, and its three washes. */
type Lying = readonly [end: number, root: number, low: number, high: number, half: number, wash: readonly [Rgb, Rgb, Rgb], covered: number, cuts?: readonly Cut[]];

// Shut, each group is one plain tone from the next, so that they still tell apart from a canoe: pale plumes, blue coverts, dark quills, black ends.
const TIPS = slate('#1a2a3c', '#0d1724', '#080f1a');
const SHUT = slate('#0f1a28', '#1e3450', '#2f4c6a');
const TERTIAL = slate('#16253a', '#33506e', '#4d6d8c');
const OVER = slate('#1b2d42', '#42658a', '#86a9c2');
const UPPER = slate('#34526f', '#587d9e', '#93b3c7');
const PLUME = slate('#7391a8', '#c3d2d9', '#f8f5ea');
const BEND = slate('#1b2b3f', '#131f30', '#22364c');
const RUFOUS = slate('#6d4339', '#935c45', '#b67d5a');
/** Dark where the one above lies over it, light along the edge that is free. */
const LAID = [.72, .97, 1.2] as const;
const LOOSE = [.76, 1.04, 1.1] as const;

/**
 * The shut wing's groups, the lowest first, each lying over the one behind it and with a line of the pen round it. `tone`: the skin's own
 * colour so high up its flank (-1 to 1) and so far forward.
 */
export function heronMantle(builder: Builder, side: number, id: number, skin: Skin, tone: (height: number, station: number) => Rgb): void {
  const [quills, coverts, uppers] = [nextId(), nextId(), nextId()];
  const groups: { id: number; relief: number; row: Lying[] }[] = [
    // The ends of the long quills, black, out past the tail.
    { id, relief: 1, row: [[-486, -190, -.98, -.8, .19, TIPS, .5], [-468, -180, -.6, -.56, .2, TIPS, .5], [-438, -160, -.24, -.34, .22, TIPS, .5]] },
    // The secondaries, one long dark band under everything, and the tertials over the root of the tail.
    { id: quills, relief: 8, row: [[-232, 10, -1.16, -1, .2, SHUT, .3], [-300, -20, -.88, -.78, .22, SHUT, .36], [-346, -50, -.54, -.5, .24, SHUT, .4],
      [-356, -66, -.12, -.2, .27, TERTIAL, .4], [-330, -56, .5, .2, .32, TERTIAL, .4]] },
    // Greater coverts: one row of broad ones, their ends in an even slant that leaves the band dark below them.
    { id: coverts, relief: 17, row: [[-112, 44, -.78, -.72, .23, OVER, .42], [-150, 38, -.42, -.42, .24, OVER, .42], [-184, 34, -.04, -.1, .25, OVER, .42],
      [-210, 36, .38, .24, .26, OVER, .42]] },
    // Median coverts, three.
    { id: uppers, relief: 24, row: [[-12, 96, -.62, -.56, .25, UPPER, .3, SCALE], [-48, 96, -.22, -.24, .26, UPPER, .3, SCALE], [-76, 96, .18, .08, .26, UPPER, .3, SCALE]] },
    // The wrist: chestnut and then black where the wing meets the breast.
    { id, relief: 26, row: [[22, 104, -1.06, -.86, .17, RUFOUS, 0, BUD], [22, 134, -.7, -.46, .27, BEND, 0, BUD]] },
    // Scapulars: long pale plumes off the shoulder, falling over everything. Their ends hang loose and break the line of the back.
    { id: 0, relief: 35, row: [[-150, 110, -.3, .06, .15, PLUME, 0, SCAPULAR], [-214, 108, -.06, .27, .17, PLUME, 0, SCAPULAR], [-276, 100, .2, .48, .18, PLUME, 0, SCAPULAR],
      [-326, 90, .48, .7, .19, PLUME, 0, SCAPULAR], [-350, 70, .82, .98, .2, PLUME, 0, SCAPULAR]] },
  ];
  groups.forEach(({ id: line, relief, row }, layer) => row.forEach(([end, root, low, high, half, wash, covered, cuts], i) => {
    // The three foremost grow out of the skin itself. The others come out from under the row in front.
    const plume = layer === 5, grown = layer < 3 ? relief - 8 : -2;
    const shades = cuts === BUD ? [tone(Math.sin(high), root), wash[1], wash[2]] as const : wash;
    // Shut, it is the lower edge of each that is free: the one above lies over the upper. Each plume has a line of its own.
    blade(builder, -side, { cuts: cuts === SCAPULAR ? PLUMED : cuts ?? COVERT, wash: shades, covered, seed: .11 + .23 * i + .4 * layer, id: line || nextId(), shade: plume ? LOOSE : LAID }, (t, k, up) => {
      // It sags a little on its way back.
      const angle = high + (low - high) * t - .06 * Math.sin(Math.PI * t) - k * half;
      // On top of the back a plume has no row under it, and lies on the skin.
      const clear = (plume ? relief - 16 * Math.min(1, Math.max(0, (angle - .62) / .4)) : relief) + 2.5 * i;
      return new Vector3(...skin(side, root + (end - root) * t, angle, grown + (clear - grown) * Math.min(1, t / (plume ? .2 : .45)) + (plume ? 9 * smooth(.5, 1, t) : 0) + 3.4 * up + 2.6 * k - Math.abs(k)).map((v) => v / 1000) as [number, number, number]);
    });
  }));
}

/**
 * The tail, spread as it flies: a short fan from under the rump, each blade over the next one out. In the drawing's own metres, facing
 * ahead. A pose draws it together (`birds.ts`).
 */
export function heronTail(builder: Builder, id: number): void {
  for (const side of [1, -1]) for (let i = 3; i >= 0; i--) {
    const turn = .07 + .15 * i, length = .215 - .006 * i * i, [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    blade(builder, -side, { cuts: COVERT, wash: TAIL, covered: .3, seed: .17 + .31 * i + (side > 0 ? .1 : 0), id }, (t, k, up) => {
      const out = .006 + .006 * i + length * t * sin + k * .0215 * cos, back = length * t * cos - k * .0215 * sin;
      return new Vector3(side * out, .655 - .0035 * i - .03 * t - .012 * t * t + .004 * up - .002 * Math.abs(k), -.3 - back);
    });
  }
}
