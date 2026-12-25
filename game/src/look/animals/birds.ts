/**
 * The five birds of the first eight (LORE.md, section 6): the loon, the great blue heron, the gull, the whisky jack
 * and the raven. Each is drawn at its true size in the animal's frame (metres, facing -z, feet or waterline at
 * y = 0), as parts that turn (`rig.ts`), with a pose made from what it is doing (`Act`).
 *
 * The wings that open are drawn spread (out along x) and swept back along the body to fold: the folded wing a
 * perched bird shows is its own part (`fold`), so a bird at rest is never a pair of planks laid on its back.
 */
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Builder } from '../b2/geo.js';
import { nextId } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { Parts, buildModel, oval, smooth, bindSkin } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { carry, footfall, pathOf } from './moose-walk.ts';
import { dry } from './ripples.ts';
import { FUR } from './tones.ts';
import { gullWing } from './gull-wings.ts';
import { heronPit, heronQuills } from './heron-wings.ts';
import { ravenFlight, ravenShoulder } from '../art/raven-wing.ts';
import { emitGrid, gridNormals, mixRgb, PAINTED, rgb } from './sculpt.ts';
import { LOON_BEAT } from './trout.ts';

const TAU = Math.PI * 2;
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

interface WingSpec {
  shoulder: Triple;
  /** Metres from the shoulder to the wrist, and from the wrist to the tip. */
  inner: number;
  outer: number;
  /** Front to back, at the shoulder. */
  chord: number;
  colour: string;
  /** The hand's colour, and how far out the dark tip starts (0 none). */
  hand: string;
  tip: string;
  tipShare: number;
  /** Primaries drawn apart at the tip, like a raven's fingers. */
  fingers?: number;
  posture?: 'wader' | 'diver' | 'gull';
}

/**
 * A cambered wing, in fractions of the local span and chord. The upper
 * arm and hand share a rounded wrist section. Secondaries overlap from
 * shoulder to wrist and primaries fan out from the hand in flight.
 */
function spread(builder: Builder, spec: WingSpec, side: number, hand: boolean, id: number, rows: readonly [number, number]): void {
  const suffix = side > 0 ? 'R' : 'L';
  const wrist = spec.shoulder[0] + spec.inner;
  const half = spec.inner * .27;
  // Keep the proximal edge buried in the shoulder, even at the top
  // of the stroke. Beyond that, retain the independent wrist bend.
  const root = spec.shoulder[0];
  bindSkin(builder, x => {
    const along = side * x;
    if (spec.posture === 'wader' && along < .225) return ['body', 'arm' + suffix, smooth(.042, .225, along)];
    if (spec.posture === 'gull' && along < .165) return ['body', 'arm' + suffix, smooth(.035, .165, along)];
    // The ends of a wader's long hand bend further than its wrist does.
    if (spec.posture === 'wader' && along > wrist + half) return ['hand' + suffix, 'tip' + suffix, smooth(wrist + .11, wrist + .43, along)];
    if (!spec.posture && along < root + .27 * spec.inner) {
      return ['body', 'arm' + suffix, smooth(root - .14 * spec.inner, root + .27 * spec.inner, along)];
    }
    return ['arm' + suffix, 'hand' + suffix, smooth(wrist - half, wrist + half, along)];
  }, () => flightFeathers(builder, spec, side, hand, id, rows));
}

function flightFeathers(builder: Builder, spec: WingSpec, side: number, hand: boolean, id: number, layers: readonly [number, number]): void {
  if (spec.posture === 'gull') return gullWing(builder, side, hand, id, spec.tipShare === 0);
  const [sx, sy, sz] = spec.shoulder;
  const span = hand ? spec.outer : spec.inner;
  const origin = sx + (hand ? spec.inner : 0);
  const wader = spec.posture === 'wader', diver = spec.posture === 'diver';
  // The two unwebbed camp birds have a raised wrist and short arm.
  const corvid = !spec.posture;
  const raven = corvid && !!spec.fingers;
  const jay = corvid && !raven;
  // Twist the leading edge up on the loon's stretch. The heron's
  // secondaries bend back beneath the long separated hand feathers.
  const point = (x: number, height: number, z: number) => {
    // A wader's is deeply cambered: it curls down behind.
    const y = wader ? height - .27 * Math.max(0, z) ** 2 : height;
    const u = (hand ? spec.inner + span * x : span * x) / (spec.inner + spec.outer);
    const twist = diver ? .92 - .17 * u : wader ? .27 - .33 * u : .18 - .23 * u;
    const arch = diver ? .19 * Math.sin(Math.PI * u) : wader ? .29 * Math.sin(Math.PI * u) : (raven ? .13 : .088) * Math.sin(Math.PI * u);
    const sweep = hand ? .088 + x * .31 : x * .088;
    const chord = spec.chord * (diver ? 1.23 : wader ? 1.07 : 1);
    return new Vector3(
      side * (origin + span * x),
      sy + chord * (arch + y * Math.cos(twist) - z * Math.sin(twist)),
      sz + chord * (z * Math.cos(twist) + y * Math.sin(twist) + sweep + (wader ? .24 * u * u : 0)),
    );
  };
  // The leading edge is a continuous closed section. Slope it down
  // gently at the elbow and return to a thinner wrist.
  const rows = wader
    ? hand
      ? [[-.034, -.015, -.144, .218, .055], [.09, 0, -.153, .196, .049], [.22, .01, -.168, .162, .041],
        [.34, .015, -.172, .114, .031], [.44, .016, -.176, .064, .02], [.51, .012, -.178, .022, .008], [.53, .01, -.178, .003, .001]]
      : [[-.065, 0, -.05, .27, .062], [.1, .015, -.015, .326, .091], [.205, -.027, .014, .368, .131],
        [.36, .02, -.03, .317, .094], [.61, .007, -.085, .277, .078], [.85, -.008, -.13, .234, .061], [1.044, -.015, -.144, .218, .055]]
    : hand
    ? [[-.034, -.015, -.075, .287, .063], [.1, 0, -.087, .269, .059], [.28, .012, -.067, .209, .045],
      [.44, .017, -.024, .165, .032], [.56, .018, .023, .089, .013], [.61, .013, .044, .006, .002]]
    : [[-.065, 0, -.05, .27, .062], [.1, .015, -.015, .326, .091], [.36, .02, -.003, .344, .098],
      [.61, .007, -.02, .342, .089], [.85, -.008, -.056, .308, .072], [1.044, -.015, -.075, .287, .063]];
  // (The junction of a wader's long upper arm and the body is curved on
  // both sides. Its low edge rounds under the shoulder in flight.)
  const around = corvid ? 8 : 10;
  const surface = rows.map(([x, rise, z, width, height]) => Array.from({ length: around + 1 }, (_, i) => {
    const angle = side * i * TAU / around;
    if (wader && !hand && x < .36) {
      // A broad shoulder that runs into the back. Keep the longer
      // trailing edge even while the wrist is still swept behind it.
      const root = 1 - smooth(-.065, .36, x);
      return point(x - .052 * root, rise - .15 * root + Math.sin(angle) * (height + .122 * root),
        z + .196 * root + Math.cos(angle) * (width + .181 * root));
    }
    // Root the swimming bird's wing inside the flank. The spread
    // feathers collapse into this shoulder in the water. Blending in
    // body vertices leaves the trailing edge behind above the skin.
    if (diver && !hand && x < .15) {
      const tuck = 1 - smooth(-.065, .15, x);
      return point(x - .061 * tuck, rise - .095 * tuck + Math.sin(angle) * height,
        z + .073 * tuck + Math.cos(angle) * width * (1 - .48 * tuck));
    }
    if (corvid && !hand && x < .15) {
      // Tuck into the shoulder. A rounded root clears the throat
      // when the wing sweeps above the back.
      return point(x - .053, rise + Math.sin(angle) * height * 1.25, z + .051 + Math.cos(angle) * width * .79);
    }
    return point(x, rise + Math.sin(angle) * height, z + Math.cos(angle) * width);
  }));
  if (raven) ravenShoulder(builder, id, side, surface);
  else if (wader) {
    // The small coverts: one soft wash from the shoulder to the wrist, a shade darker along the leading edge and paler beneath.
    const back = rgb('#668499'), blue = rgb('#7b9bb0'), under = rgb('#8ea6b6'), bend = rgb('#4a647c'), quill = rgb('#3d5872'), rufous = rgb('#8d5c49');
    const tones = surface.map((row, i) => row.map((_, j) => {
      const angle = side * j * TAU / around;
      const above = Math.sin(angle), fore = Math.max(0, -Math.cos(angle));
      const tone = mixRgb(under, mixRgb(blue, back, hand ? 0 : 1 - smooth(0, 3, i)), .5 + .9 * above);
      const edged = mixRgb(mixRgb(tone, bend, .62 * fore ** 3 * (hand ? 1 : smooth(1, 4, i)) + .05 * Math.sin(i * 2.6 + j)), quill, hand ? .9 * smooth(1.5, 5.5, i) : 0);
      // Chestnut at the bend of the wing.
      return mixRgb(edged, rufous, .85 * fore ** 1.6 * (hand ? 1 - smooth(.4, 2.6, i) : smooth(3.4, 5.6, i)));
    }));
    // Feathers two fingers wide, laid back from the leading edge. They run out into the shoulder and round the edge itself.
    const grain = surface.map((row, i) => row.map((p, j): [number, number, number] =>
      [p.z * 3.4 + .23, p.x * 3.1, (hand ? 1 : smooth(.5, 2.5, i)) * (.35 + .65 * Math.abs(Math.sin(side * j * TAU / around)))]));
    emitGrid(builder, surface, gridNormals(surface, true), tones, grain, id, PAINTED.PLUMES, .32);
  } else if (jay) {
    const slate = rgb('#495674'), pearl = rgb('#a6b1b9');
    const tones = surface.map((row, i) => row.map((_, j) => {
      const top = Math.sin(side * j * Math.PI / 4);
      return mixRgb(slate, pearl, .39 - .22 * top + .15 * Math.sin(i * 2.6 + top));
    }));
    const grain = surface.map(row => row.map((p): [number, number] => [p.z * 7, p.x * 7]));
    emitGrid(builder, surface, gridNormals(surface, true), tones, grain, id, PAINTED.FUR, .32);
  } else builder.grid(surface, (_i, j) => {
    const underside = side === 1 ? j >= 5 : j < 5;
    if (diver && !underside) return j === (side === 1 ? 4 : 0) ? '#2b404c' : '#152d3c';
    return underside ? (diver ? '#c7c7b5' : '#859db3') : spec.colour;
  }, () => id, { kind: corvid ? KIND.PLAIN : KIND.CLOTH, axis: 0 });

  // The feather bends at the tip. The two vanes meet along a raised
  // shaft and taper at different rates, exposing the lighter edge.
  function feather(x: number, z: number, dx: number, dz: number, height: number, width: number,
    colour: string, tip: string, cover: boolean): void {
    const len = Math.hypot(dx, dz);
    const profile = cover ? [.36, 1, .77, corvid ? .13 : .17]
      : !corvid ? [.26, .85, 1, .94, .81, .5, .14]
      : hand ? [.41, .89, .96, .74, .43, .093]
      : [.43, .94, 1, .98, .69, .13];
    const sheet = profile.map((w, j) => {
      const t = corvid && cover ? [0,.31,.69,1][j] : Math.sin(j / (profile.length - 1) * Math.PI / 2);
      const arc = Math.sin(t * Math.PI);
      const lift = height + .028 * arc - t * t * (cover ? .033 : .043);
      return [-1, 0, 1].map((k) => {
        const d = side * k * w * width * (k * side < 0 ? .8 : 1.1) / len;
        const curl = corvid && !cover ? (hand ? .063 : .018) * arc * (1 - z) : .022 * arc;
        return point(x + dx * t - dz * d, lift - .019 * w * Math.abs(k), z + dz * t + dx * d - curl);
      });
    });
    if (jay) {
      // From a dark feather bed through a cool midrib to the pale
      // worn tip. Carry the same two washes as the folded hand.
      const ink = rgb(cover ? '#384760' : '#212739');
      const edge = rgb(cover ? '#a2b1be' : hand ? '#78899c' : '#8b9bad');
      const wash = cover ? [.21, .77, .94, .33] : [.06, .37, .63, .36, .48, .81];
      const tones = sheet.map((row, i) => row.map((_, j) =>
        mixRgb(ink, edge, wash[i] * (j === 1 ? 1 : j === 1 + side ? .24 : .52))));
      const grain = sheet.map((row, i) => row.map((p, j): [number, number] =>
        [p.distanceTo(sheet[0][1]) * 6, (j - 1) * profile[i] * width]));
      emitGrid(builder, sheet, gridNormals(sheet, false), tones, grain, id, PAINTED.FUR, x);
      return;
    }
    builder.grid(sheet, (j) => j === profile.length - 2 ? tip : colour, () => id, { kind: corvid ? KIND.PLAIN : KIND.CLOTH, axis: hand ? 0 : 2 });
  }
  if (wader && !hand) {
    // The inner coverts continue round the front of the shoulder and
    // lie against the flank. Trace the low edge to the breast in mm.
    const shoulder = [
      [[84, 805, -73], [103, 719, -39], [96, 673, 57], [80, 651, 148], [60, 662, 223]],
      [[118, 815, -64], [143, 747, -28], [145, 709, 65], [125, 697, 151], [86, 693, 224]],
      [[154, 838, -58], [162, 789, -17], [173, 763, 71], [164, 743, 159], [124, 722, 230]],
      [[223, 855, -37], [231, 837, 14], [242, 828, 84], [214, 818, 152], [174, 799, 193]],
    ].map(row => (side < 0 ? row.reverse() : row).map(([x, y, z]) => new Vector3(side * x / 1000, y / 1000, z / 1000)));
    const tones = shoulder.map((row, i) => row.map((p) => mixRgb(rgb('#6a879c'), rgb('#8aa3b4'), .2 * i + .4 * smooth(.02, .2, p.z))));
    emitGrid(builder, shoulder, gridNormals(shoulder, false), tones,
      shoulder.map((row, i) => row.map((p): [number, number, number] => [p.z * 3.1, i * .12, .3 * i])), id, PAINTED.PLUMAGE, .18);
    heronPit(builder, side, id, shoulder.map((row) => side < 0 ? [...row].reverse() : row));
  }
  if (wader) {
    /** How high the wing's own skin stands over a place on it, in chords. */
    const stands = (x: number, z: number, beneath: boolean): number => {
      const k = Math.max(0, rows.findIndex((_row, i) => i === rows.length - 2 || rows[i + 1][0] > x));
      const t = Math.min(1, Math.max(0, (x - rows[k][0]) / (rows[k + 1][0] - rows[k][0])));
      const [, rise, middle, width, height] = rows[k].map((v, i) => v + (rows[k + 1][i] - v) * t);
      return rise + (beneath ? -1 : 1) * height * Math.sqrt(Math.max(0, 1 - ((z - middle) / width) ** 2));
    };
    return heronQuills(builder, side, hand, { quills: layers[0], coverts: layers[1], skin: id }, span, spec.chord * 1.07, point, stands);
  }
  if (!hand && diver) {
    // Paired ivory checks follow the leading edge through the stroke.
    // Sample the same facet on either side of the bird, right up to
    // the elbow, so the white bars cannot detach as the wings unfold.
    for (const [i, a, column] of [[1, .3, 2], [1, .71, 3], [2, .15, 2], [2, .54, 3], [2, .87, 2],
      [3, .26, 3], [3, .56, 2], [3, .84, 3], [4, .24, 2], [4, .65, 3]]) {
      const j = side > 0 ? column : around - column;
      const strip = [[-.134, .12], [-.035, .31], [.112, .17]].map(([dx, w]) =>
        [-1, 1].map(k => {
          const across = (row: number) => surface[row][j].clone().lerp(surface[row][j + side], .42 + k * w);
          const u = (rows[i][0] + a * (rows[i + 1][0] - rows[i][0])) * spec.inner / (spec.inner + spec.outer);
          const twist = .92 - .17 * u;
          return across(i).lerp(across(i + 1), a + dx)
            .add(new Vector3(0, .0025 * Math.cos(twist), .0025 * Math.sin(twist)));
        }));
      builder.grid(strip, () => column === 3 ? '#c0c8c6' : '#f1eade', () => id, { kind: KIND.PLAIN });
    }
    // Pale underwing coverts sweep back with the trailing edge.
    for (let i = 0; i < 9; i++) {
      const f = (i + .5) / 9;
      const y = -.094 + .029 * f - .019 * Math.sin(f * Math.PI);
      const tail = .466 - f * .097 + .039 * Math.sin(f * 6.35);
      const panel = [[-.07, .012, .031], [.12, .062, -.004], [.84 * tail, .056, .002], [tail, .014, .014]].map(([z, w, h]) =>
        [-1, 1].map(k => point(f + .099 * z + w * k, y + h, z)));
      builder.grid(panel, () => i % 2 ? '#dcd9c7' : '#e8e3d1', () => id, { kind: KIND.PLAIN });
    }
  }
  if (corvid && !hand) {
    // Underwing coverts run back from the leading edge, overlapping
    // at the elbow where the primaries sweep away from the wrist.
    for (let i = 0; i < 8; i++) {
      const x = (i + .56) / 8;
      const y = -.094 + .032 * x - .014 * Math.sin(Math.PI * x);
      const tip = .455 - .141 * x + .051 * Math.sin(7.9 * x);
      const edge = [[-.18, .015, .064], [.032, .092, -.008], [.78 * tip, .081, .016], [tip, .014, .042]].map(([z, w, h]) =>
        [-1, 1].map(k => point(x + .16 * z + side * w * k, y + h, z)));
      builder.grid(edge, j => j === 2 ? (raven ? '#233550' : '#73839a') : raven ? '#1b2b40' : '#8091a4', () => id, { kind: KIND.PLAIN });
    }
  }
  if (raven) return ravenFlight(builder, id, side, hand, point);
  if (corvid && hand) {
    // Drawn from the little outer primary back towards the wrist.
    // Each pair of tips is staggered in span, chord and elevation.
    const tips = [[.877,-.187],[.984,-.119],[1.046,.009],[1.011,.141],[.958,.264],
      [.847,.385],[.721,.486],[.57,.565],[.378,.594],[.188,.602]];
    for (const [i, [tx, tz]] of tips.entries()) {
      const f = i / 9;
      const x = .24 - .23 * f, z = -.131 + .269 * f;
      const tone = i % 3 === 1 ? spec.colour : spec.hand;
      const edge = i % 3 === 2 ? spec.hand : spec.tip;
      const width = .109 + f * .052;
      feather(x, z, tx - x, tz - z, .023 - .073 * f, width, tone, edge, false);
      feather(x - .082, z, .57 * (tx - x), .66 * (tz - z), .052 - .034 * f, .09, spec.colour, spec.hand, true);
    }
    return;
  }
  if (hand) {
    const fingers = spec.fingers ?? 0;
    for (let i = 0; i < 9; i++) {
      const f = i / 8;
      const x = .21 - .18 * f, z = -.137 + .266 * f;
      const tipX = 1.01 - .84 * f ** 1.54 + (i < fingers ? .093 : 0);
      const tipZ = -.014 + .59 * Math.sin(f * 1.83) - (i < fingers ? .09 - i * .024 : 0);
      const tone = diver ? (i % 2 ? spec.hand : spec.tip) : spec.tipShare && i < 6 ? spec.tip : i % 2 ? spec.hand : spec.colour;
      feather(x, z, tipX - x, tipZ - z, .01 - .05 * f, i < fingers ? .079 : .103, tone, i % 3 === 2 ? spec.hand : tone, false);
      feather(x - .06, z, .53 * (tipX - x), .61 * (tipZ - z), .051 - .021 * f, .079, spec.colour, spec.hand, true);
    }
  } else {
    const count = corvid ? 8 : 9;
    for (let i = 0; i < count; i++) {
      const x = (i + .4) / count;
      const tone = diver ? (i % 2 ? spec.hand : spec.colour) : i % 3 === 1 ? spec.colour : spec.hand;
      // The inner secondaries on a jay tuck into its short back.
      const tuck = jay ? .17 * (1 - smooth(0, .37, x)) : 0;
      feather(x, -.069, corvid ? .138 * x - .067 : .094 + x * .041, (corvid ? .666 + .109 * Math.sin(3.1*x) : .759) - .12 * x + .028 * Math.sin(x * 5) - tuck, .005 - .02 * x - .52 * tuck, corvid ? .119 : .102, tone, diver ? '#a3b1ac' : spec.hand, false);
      if (corvid) {
        const bend = .077 * Math.sin(3.14 * x);
        const cuff = .604 + bend - .117 * x - .63 * tuck + .039 * Math.sin(i * 2.38);
        feather(x, -.183, .05 + bend, cuff, .09 - .032 * x - .48 * tuck, .099, spec.colour, spec.hand, true);
      } else {
        feather(x, -.058, .052, .483 - .084 * x, .077 - .035 * x, .091, spec.colour, diver ? '#648495' : tone, true);
      }
    }
  }
}

/** A pair of wings: `armR`, `handR`, `armL`, `handL`, hung from `body`. */
export function wings(parts: Parts, spec: WingSpec, feathers = false, mantleId?: number): void {
  if (feathers && spec.posture === 'gull') {
    // Two independently turning sides let the tail open and close
    // without pinching a gap down the middle of the fan.
    for (const name of ['fanL', 'fanR']) {
      parts.add(name, 'body', [0, .224, .148], () => {});
    }
  }
  for (const side of [1, -1] as const) {
    const suffix = side > 0 ? 'R' : 'L';
    const [sx, sy, sz] = spec.shoulder;
    const shoulder: Triple = [sx * side, sy, sz];
    const wrist: Triple = [shoulder[0] + side * spec.inner, sy, sz];
    const thick = spec.chord * 0.07;
    const wing = feathers ? (mantleId ?? nextId()) : 0;
    // The heron's quills and the coverts over them each keep a line of their own.
    const rows: [number, number] = feathers && spec.posture === 'wader' ? [nextId(), nextId()] : [wing, wing];
    parts.add(`arm${suffix}`, 'body', shoulder, (builder) => {
      if (feathers) return spread(builder, spec, side, false, wing, rows);
      oval(builder, [shoulder[0] + side * spec.inner * 0.5, sy, sz + spec.chord * 0.08], [spec.inner * 0.56, thick, spec.chord * 0.5], spec.colour, { kind: KIND.CLOTH, axis: 0 }, 6);
    });
    parts.add(`hand${suffix}`, `arm${suffix}`, wrist, (builder) => {
      if (feathers) return spread(builder, spec, side, true, wing, rows);
      const id = nextId();
      oval(builder, [wrist[0] + side * spec.outer * 0.45, sy, sz + spec.chord * 0.16], [spec.outer * 0.56, thick * 0.8, spec.chord * 0.4], spec.hand, { id, kind: KIND.CLOTH, axis: 0 }, 6);
      if (spec.tipShare > 0) {
        const from = spec.outer * spec.tipShare;
        oval(builder, [wrist[0] + side * (from + (spec.outer - from) * 0.5), sy, sz + spec.chord * 0.22], [(spec.outer - from) * 0.6, thick * 0.9, spec.chord * 0.24], spec.tip, { id, kind: KIND.PLAIN, flat: true }, 4);
      }
      for (let finger = 0; finger < (spec.fingers ?? 0); finger += 1) {
        const spread = (finger - ((spec.fingers ?? 1) - 1) / 2) * 0.05;
        const root: Triple = [wrist[0] + side * spec.outer * 0.7, sy, sz + spec.chord * 0.2 + spread];
        builder.beam(root, [root[0] + side * spec.outer * 0.42, sy, root[2] + spread * 1.8], spec.chord * 0.05, spec.tip, { id, kind: KIND.PLAIN, r2: spec.chord * 0.015 }, 4);
      }
    });
    if (feathers && spec.posture === 'wader') parts.add(`tip${suffix}`, `hand${suffix}`, [wrist[0] + side * TIPS[0], sy, sz + TIPS[1]], () => {});
  }
}
/** Metres out along a wader's hand from the wrist, and back from its line, that the ends of its long quills bend about. */
const TIPS = [.17, .07] as const;

/**
 * What a heron does beyond what every animal does (`Act`), all of it left out at rest. Its weight is carried here: the body moves over feet
 * that stay where they stand.
 */
export interface HeronAct extends Act {
  /** Metres its hips are down over its feet (less than 0: up on its toes), and behind where they rest. */
  sink?: number;
  back?: number;
  /** Metres the bird is clear of the bottom it sprang from, or comes down on, for toes that hang. */
  clear?: number;
  /** Radians its breast is up, about the hips. Less than 0: bowed. */
  rear?: number;
  /** How far open each wing is as it folds, 0 to 1 at an even pace. Both as `fly` has them if not given. */
  right?: number;
  left?: number;
  /** Radians one wing is held over the other to keep its balance, the right one up more than 0, besides what a bank asks (`lean`). */
  poise?: number;
  /** 1 with its neck stretched out ahead of it, the bill to where it is going. */
  crane?: number;
  /** 1 as its feet come forward for the bottom, the toes up and spread. */
  reach?: number;
  /** Radians each foot points off the way the body does, to its right more than 0, and stands round from under it. Both 0 if not given. */
  twistR?: number;
  twistL?: number;
  /** 1 as that foot is lifted highest for a step. */
  stepR?: number;
  stepL?: number;
  /** Off the bottom as it springs, each leg on its own time: 0 while its foot stands, 1 once it is free, and then its two bones, radians ahead of straight down. */
  swungR?: number;
  swungL?: number;
  shankR?: number;
  shankL?: number;
  tarsusR?: number;
  tarsusL?: number;
  /** Where its toes trail to: its tarsus of a moment ago. */
  toeR?: number;
  toeL?: number;
  /** 1 as it fishes: leant out low over the water, the neck reaching ahead of the breast in a long S, the bill on what swims there. */
  hunt?: number;
  /** 1 as it beats its wings at their broadest: to get off the bottom, and to brake. */
  broad?: number;
  /** Radians its shut wings are over to one side as it shakes them into place. */
  shake?: number;
}

/**
 * A wing part way shut, the right one, in the body's frame: where a metre of its forearm goes and a metre of the quills that hang
 * from it, then a metre of the hand along its middle quill and a metre across its fan, and how thick it still is.
 */
interface Shutting { arm: Triple; chord: Triple; hand: Triple; across: Triple; thick: number }
/** Up over the back as the legs give, the wrist beginning to bend: still nearly all of its fan. */
const RAISED: Shutting = { arm: [.6, .6, -.2], chord: [.1, -.14, .97], hand: [.5, .4, .74], across: [-.47, -.84, .46], thick: .95 };
/** The elbow in, the wrist up and forward beside the neck. The hand lies back over the back, off it, its fan half shut. */
const HALF: Shutting = { arm: [.31, .5, -.42], chord: [-.04, -.44, .87], hand: [.16, .16, .95], across: [-.34, -.7, .16], thick: .65 };
/** The wrist sinks towards the breast, still a little off it, the hand is laid down along the back, and its quills slide together over one another. */
const GATHER: Shutting = { arm: [.16, .34, -.3], chord: [-.09, -.36, .9], hand: [-.03, -.08, .94], across: [-.18, -.44, .06], thick: .42 };
/** Along the flank: the wrist at the breast, the forearm's quills in a stack, the hand's shut under them and pointing out past the tail. */
const SHUT: Shutting = { arm: [.08, -.18, -.39], chord: [-.15, -.42, .88], hand: [-.17, -.2, .86], across: [-.05, -.2, .03], thick: .2 };
/** How far the middle quill of a spread hand is swept back from the line of the arm, radians. */
const SWEPT = .5;
const forearm = .36;

const armTurn = new Quaternion();
const handTurn = new Quaternion();
/** The ends of the quills, hung from the hand, and how wide the fan of them is spread (1 as drawn). */
const tipTurn = new Quaternion();
let fanned = 1;
const straight = new Quaternion();
const wingAngles = new Euler();
const wingFrames = Array.from({ length: 6 }, () => new Matrix4());
const foldFrame = new Matrix4();
const foldSize = new Vector3();
const [spanAxis, thickAxis, chordAxis, quillAxis, acrossAxis, folding] = Array.from({ length: 6 }, () => new Vector3());

/** Towards a wing part way shut from where it is, by a share of the way. */
function shutTowards(into: Vector3, to: Triple, share: number): Vector3 {
  return into.lerp(folding.set(...to), share);
}

/** The frame of the right wing's part, or of the left's as the mirror shows it. */
function wingFrame(into: Matrix4, side: number, span: Vector3, chord: Vector3, thick: number): Matrix4 {
  thickAxis.crossVectors(chord, span).setLength(thick);
  into.makeBasis(span, thickAxis, chord);
  const e = into.elements;
  if (side < 0) for (const k of [1, 2, 4, 8]) e[k] = -e[k];
  return into;
}

/** Beats since the wings came up open, by the clock if nothing says (`Act.stroke`). */
const HERON_PERIOD = .95;
/** How much longer and deeper from front to back its wing is held at its broadest, and how much wider the fan of the hand is. */
const BROAD = { long: .1, deep: .3, fan: .2 };
const strokeOf = (act: Act): number => (act.stroke ?? act.t / HERON_PERIOD - .25) * TAU;

/**
 * Where the right wing's forearm and hand point as it beats, into `armTurn`, `handTurn` (hung from the arm) and `tipTurn` (from the hand).
 * Down, the arm leads, reaching ahead: the hand comes after it and the ends of the quills bend up and part like fingers. At the bottom the
 * hand follows through under the arm. Up, the elbow leads: the wrist folds, the hand hangs back and trails, its quills drawn together, and is
 * flicked out again over the top. So it is never one flat blade. `lean`: how far the bird is banked with this side up. The upper wing works
 * ahead of the lower, higher and swept back clear of the head, so that the two never lie in one plane. At its broadest (`broad`) the hand
 * stays out on the way up too, the whole wing cupped over the air and the quills spread.
 */
function beatWader(act: HeronAct, lean: number): void {
  const at = strokeOf(act) + .5 * lean;
  const cos = Math.cos(at), sin = Math.sin(at), { flap } = act;
  const rise = Math.max(0, -sin) ** 2, fall = Math.max(0, sin) ** 2, over = Math.max(0, cos) ** 2, under = Math.max(0, -cos) ** 2;
  const steep = Math.max(-1, Math.min(1, lean / .6)), rear = Math.max(0, act.rear ?? 0), broad = act.broad ?? 0, back = 1 - .72 * broad;
  const deep = (.54 - .07 * broad) * flap * (1 - .22 * Math.abs(steep) + .1 * steep);
  armTurn.setFromEuler(wingAngles.set(
    flap * (.26 * rise - .1 * fall) + .15 * rear + broad * (.27 + .3 * cos),
    -.09 + flap * (-.26 * cos - .14 * rise * back) - .13 * steep - .13 * Math.abs(steep) + .1 * rear + .1 * broad,
    .13 + .06 * flap + deep * Math.cos(at - .16 * sin) + .26 * lean + .35 * (act.sink ?? 0) + .08 * broad,
    'YZX'));
  handTurn.setFromEuler(wingAngles.set(
    flap * (.1 * rise - .08 * fall),
    -.08 - flap * (.74 * rise + .2 * over) * back,
    flap * (.24 * fall - .5 * rise * back - .1 * over - .2 * under) - .07 - .16 * broad * (1 - fall),
    'YZX'));
  tipTurn.setFromEuler(wingAngles.set(
    -.16 * flap * fall,
    -.1 * flap * rise * back,
    flap * (.4 * fall + .12 * over - .34 * rise * back - .12 * under) + .05 - .08 * broad,
    'YZX'));
  fanned = 1.04 + flap * (.14 * fall + .06 * over - .24 * rise * back) + BROAD.fan * broad;
  wingAngles.order = 'XYZ';
}

/**
 * A heron's great wing folds at the wrist. The hand swings back over the tail and its fan shuts, the wrist sinks to the breast, and
 * the forearm's quills slide into a stack along the flank over the hand's. There the feathers of the shoulder settle over them, and the
 * shut wing takes over. Each side keeps its own time (`HeronAct.right`, `left`).
 */
function shutWader(pose: Pose, act: HeronAct): void {
  // How far along it is, 1 open and 0 shut, at an even pace: `fly` starts and stops gently.
  const even = act.fly >= .5 ? 1 : .5 - Math.sin(Math.asin(1 - 4 * Math.max(0, act.fly)) / 3);
  const right = act.right ?? even, left = act.left ?? even;
  // The shut wings are one part for both flanks. Drawn in and over to one side, it shows only on the flank whose wing is home.
  const covers = (open: number): number => smooth(.38, .08, open);
  const [near, far] = [covers(right), covers(left)], most = Math.max(near, far);
  const shake = act.shake ?? 0;
  if (Math.min(right, left) >= .38) pose.scale('fold', 0);
  else {
    const [outer, inner] = [mix(.58, 1, near), mix(.58, 1, far)], tall = mix(.64, 1, most);
    foldFrame.makeRotationFromEuler(wingAngles.set(.5 * Math.abs(shake), .35 * shake, shake)).scale(foldSize.set((outer + inner) / 2, tall, tall));
    pose.fan('fold', foldFrame).move('fold', .15 * (outer - inner) / 2 + .04 * shake, .1 * Math.abs(shake), 0);
  }
  for (const side of [1, -1] as const) foldWader(pose, act, side, side > 0 ? right : left);
}

/** One wing, the right (1) or the left (-1), so far `open`. */
function foldWader(pose: Pose, act: HeronAct, side: 1 | -1, open: number): void {
  const suffix = side > 0 ? 'R' : 'L', arm = `arm${suffix}`, hand = `hand${suffix}`, tip = `tip${suffix}`;
  // At the end it draws in under the feathers that lie over it.
  if (open <= .02) {
    pose.scale(arm, 0);
    return;
  }
  beatWader(act, side * ((act.lean ?? 0) + (act.poise ?? 0)));
  handTurn.premultiply(armTurn);
  // It goes up half open, the hand still wide. Then the wrist comes down and forward, and the hand slides in after it.
  const raised = smooth(1, .76, open), half = smooth(.84, .52, open), gathered = smooth(.54, .26, open), shut = smooth(.3, .07, open), away = smooth(.12, 0, open);
  const cos = Math.cos(SWEPT), sin = Math.sin(SWEPT);
  const [armFrame, handFrame, tipFrame] = [0, 1, 2].map((i) => wingFrames[side > 0 ? i : i + 3]);
  const spread = (act.broad ?? 0) * (1 - raised), reach = 1 + BROAD.long * spread;
  const staged = (axis: Vector3, bone: 'arm' | 'chord' | 'hand' | 'across'): Vector3 =>
    shutTowards(shutTowards(shutTowards(shutTowards(axis, RAISED[bone], raised), HALF[bone], half), GATHER[bone], gathered), SHUT[bone], shut);
  const thick = mix(mix(mix(mix(1, RAISED.thick, raised), HALF.thick, half), GATHER.thick, gathered), SHUT.thick, shut) * (1 - .9 * away);
  spanAxis.set(reach, 0, 0).applyQuaternion(handTurn);
  chordAxis.set(0, 0, 1).applyQuaternion(handTurn);
  quillAxis.copy(spanAxis).multiplyScalar(cos).addScaledVector(chordAxis, sin);
  acrossAxis.copy(chordAxis).multiplyScalar(cos).addScaledVector(spanAxis, -sin);
  staged(quillAxis, 'hand').multiplyScalar(1 - .3 * away);
  staged(acrossAxis.multiplyScalar(mix(1, fanned, 1 - raised * .5)), 'across');
  // Back to the hand's own axes from its middle quill and the way across.
  spanAxis.copy(quillAxis).multiplyScalar(cos).addScaledVector(acrossAxis, -sin);
  chordAxis.copy(acrossAxis).multiplyScalar(cos).addScaledVector(quillAxis, sin);
  wingFrame(handFrame, side, spanAxis, chordAxis, thick);
  staged(spanAxis.set(reach, 0, 0).applyQuaternion(armTurn), 'arm');
  staged(chordAxis.set(0, 0, 1 + BROAD.deep * spread).applyQuaternion(armTurn), 'chord').multiplyScalar(1 - .3 * away);
  wingFrame(armFrame, side, spanAxis, chordAxis, thick);
  pose.fan(arm, armFrame).move(arm, side * -.05 * away, 0, 0);
  pose.fan(hand, handFrame).move(hand, side * forearm * (spanAxis.x - 1), forearm * spanAxis.y, forearm * spanAxis.z);
  // The ends of the quills bend on from the hand, and lie straight along it once it is shut.
  tipTurn.slerp(straight, Math.max(raised * .6, half));
  if (side < 0) tipTurn.set(tipTurn.x, -tipTurn.y, -tipTurn.z, tipTurn.w);
  tipFrame.makeRotationFromQuaternion(tipTurn).premultiply(handFrame);
  folding.set(side * TIPS[0], 0, TIPS[1]).applyMatrix4(handFrame);
  pose.fan(tip, tipFrame).move(tip, folding.x - side * TIPS[0], folding.y, folding.z - TIPS[1]);
}

/** Beat, glide or fold the wings. `period`: seconds a beat. `amplitude`: radians up and down. */
function poseWings(pose: Pose, act: Act, period: number, amplitude: number, dihedral = 0.1): void {
  // A gull clears its mantle before the first downstroke. A slow
  // crossfade leaves a second pair of wings floating above its back.
  const gull = pose.model.name === 'gullYoung' || pose.model.name === 'gull';
  const diver = pose.model.name === 'loon';
  const corvid = pose.model.name === 'jay' || pose.model.name === 'raven';
  const wader = pose.model.name === 'heron' && pose.model.partNames.includes('bib');
  if (wader) return shutWader(pose, act);
  const fold = 1 - (gull ? smooth(.02, .62, act.fly) : corvid ? smooth(.01, .44, act.fly)
    : diver ? smooth(.045, .68, act.fly) : act.fly);
  const phase = (act.t / period) * TAU;
  const beat = act.flap * amplitude * Math.sin(phase);
  const lag = act.flap * amplitude * 0.7 * Math.sin(phase - 0.9);
  // Out of the folded line on take-off: the wings open as the bird leaves, quicker than it climbs.
  const open = gull ? smooth(.01, .44, act.fly) : corvid ? smooth(.01, .365, act.fly)
    : diver ? smooth(.012, .52, act.fly) : act.fly <= 0.01 ? 0 : 0.35 + 0.65 * Math.min(1, act.fly * 1.4);
  const lift = (gull ? .49 : corvid ? .56 : diver ? .66 : 0) * Math.sin(Math.PI * fold);
  for (const side of [1, -1] as const) {
    const suffix = side > 0 ? 'R' : 'L';
    // A banking gull cants the forearm up and lets the long hand
    // fall away from the wrist. The outer quills twist in the wind.
    const glide = gull ? act.fly * (1 - .68 * act.flap) : 0;
    const arch = glide * (.161 + .024 * Math.sin(act.t * 1.16 + side));
    pose.set(`arm${suffix}`, 0, side * (-1.5 * fold + .071 * glide), side * (beat + dihedral * act.fly + lift + arch));
    pose.set(`hand${suffix}`, -.089 * glide, side * (-1.6 * fold - .212 * glide),
      side * (lag - beat * .25 + dihedral * .5 * act.fly - 2.31 * arch));
    // When the spread wing collapses its root still follows the
    // back. Draw the hidden elbow inside the flank until lift-off.
    if (gull) pose.move(`arm${suffix}`, -.028 * side * (1 - open), -.058 * (1 - open), 0);
    pose.scale(`arm${suffix}`, open);
  }
  if (pose.model.partNames.includes('legs')) {
    // A gull lifts the tarsi clear first, then lets its webbed feet
    // fold back under the tail. Keeping the toes level points them
    // towards the bill for the entire flight.
    const webbed = gull;
    const sweep = webbed ? 1.479 * smooth(0, .48, act.fly) : 1.22 * act.fly;
    const trail = webbed ? (Math.PI - .064) * smooth(.34, .69, act.fly) : 0;
    pose.set('legs', -sweep);
    // The front foot drops a little as the legs sweep past vertical.
    if (webbed) pose.move('legs', 0, .0055 * Math.sin(sweep * Math.PI / 1.479), 0);
    for (const toes of ['toesR', 'toesL']) if (pose.model.partNames.includes(toes)) pose.set(toes, sweep - trail);
  }
  pose.scale('fold', gull ? 1 - smooth(.045, .26, act.fly) : corvid ? 1 - smooth(.02, .21, act.fly)
    : diver ? 1 - smooth(.25, .54, act.fly) : act.fly >= 0.99 ? 0 : 1 - act.fly * 0.7);
}

// --- The loon --------------------------------------------------------------------------------------------------------

/** The common loon: 80 cm, riding low, black with a white chequer on the back and a white collar, red eye, dagger bill. */
export function loonModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0, 0], (builder) => {
    oval(builder, [0, 0.0, 0.02], [0.13, 0.105, 0.38], FUR.loonBlack, { id: body, kind: KIND.CLOTH, axis: 2 }, 8);
    // The chequer: rows of white spots across the back, under the same ink id so no line rings them.
    for (let row = 0; row < 2; row += 1) {
      for (const x of [-0.06, 0.0, 0.06]) {
        const z = -0.1 + row * 0.11 + (x === 0 ? 0.04 : 0);
        builder.box(0.03, 0.01, 0.022, FUR.loonWhite, { pos: [x * (1 - row * 0.15), 0.098 - row * 0.004 - Math.abs(x) * 0.25, z], rot: [0, 0, x * 2.2], id: body, flat: true, kind: KIND.PLAIN });
      }
    }
    // The tail, a short dark point at the water.
    builder.cone(0.04, 0.12, FUR.loonBlack, { pos: [0, 0.01, 0.44], rot: [Math.PI / 2 + 0.25, 0, 0], id: body, kind: KIND.PLAIN }, 5);
  });
  parts.add('fold', 'body', [0, 0.05, 0], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) oval(builder, [side * 0.095, 0.045, 0.1], [0.045, 0.04, 0.22], FUR.loonBlack, { id, rot: [0.08, side * 0.12, 0], kind: KIND.CLOTH, axis: 2 }, 6);
  });
  parts.add('neck', 'body', [0, 0.04, -0.25], (builder) => {
    const id = nextId();
    builder.beam([0, 0.03, -0.24], [0, 0.2, -0.35], 0.05, FUR.loonBlack, { id, r2: 0.04, kind: KIND.CLOTH, axis: 1 }, 7);
    // The collar: a ring of white stripes half way up.
    builder.cyl(0.049, 0.05, 0.016, FUR.loonWhite, { pos: [0, 0.115, -0.293], rot: [-0.6, 0, 0], id, flat: true, kind: KIND.PLAIN }, 8);
  });
  parts.add('head', 'neck', [0, 0.2, -0.35], (builder) => {
    const id = nextId();
    oval(builder, [0, 0.228, -0.385], [0.05, 0.05, 0.068], FUR.loonHead, { id, kind: KIND.CLOTH, axis: 2 }, 7);
    for (const side of [1, -1]) builder.box(0.006, 0.011, 0.011, PAL.rust, { pos: [side * 0.043, 0.236, -0.405], id, flat: true, kind: KIND.PLAIN });
    builder.cone(0.014, 0.1, FUR.loonBlack, { pos: [0, 0.222, -0.485], rot: [-Math.PI / 2, 0, 0], id: nextId(), kind: KIND.PLAIN }, 6);
  });
  wings(parts, { shoulder: [0.09, 0.07, -0.1], inner: 0.26, outer: 0.3, chord: 0.17, colour: FUR.loonBlack, hand: FUR.loonBlack, tip: FUR.loonBlack, tipShare: 0 });
  return buildModel('loon', 11, parts.specs);
}

/** A loon chick of late August: half grown, all soft grey-brown, a short bill. */
export function loonChickModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0, 0], (builder) => {
    oval(builder, [0, 0.0, 0.02], [0.08, 0.07, 0.2], FUR.loonChick, { id: body, kind: KIND.CLOTH, axis: 2 }, 7);
    oval(builder, [0, -0.01, -0.04], [0.07, 0.04, 0.12], FUR.loonChickPale, { id: body, kind: KIND.PLAIN }, 6);
  });
  parts.add('neck', 'body', [0, 0.03, -0.13], (builder) => {
    builder.beam([0, 0.02, -0.13], [0, 0.1, -0.18], 0.032, FUR.loonChick, { r2: 0.028, kind: KIND.CLOTH, axis: 1 }, 5);
  });
  parts.add('head', 'neck', [0, 0.1, -0.18], (builder) => {
    const id = nextId();
    oval(builder, [0, 0.12, -0.2], [0.034, 0.034, 0.042], FUR.loonChick, { id, kind: KIND.CLOTH }, 6);
    builder.cone(0.01, 0.05, FUR.loonBlack, { pos: [0, 0.115, -0.255], rot: [-Math.PI / 2, 0, 0], kind: KIND.PLAIN }, 5);
  });
  return buildModel('loonChick', 12, parts.specs);
}

/**
 * Afloat or rearing: `gait` bobs it, `look` turns the head, `feed` reaches it forward to dive, `lift` rears it up and
 * opens its wings (the loon's stretch), `extra` the chick's tuck under a parent's wing (none).
 */
export function poseLoon(pose: Pose, act: Act): void {
  pose.reset();
  if (pose.model.name === 'loonChick') {
    // The ankle sweeps aft while the web turns broadside. Feather the
    // returning foot edge-on. Only the near model has underwater joints.
    const phase = act.t * 6.2;
    const stroke = Math.sin(phase), drive = .35 + .65 * act.gait;
    if (pose.model.partNames.includes('legR')) {
      for (const side of [-1, 1]) {
        const limb = side > 0 ? 'R' : 'L';
        const reach = side * (stroke * drive - .53 * (1 - act.gait));
        const catchWeb = Math.cos(phase) * side * drive;
        pose.set('leg' + limb, .17 + .43 * reach, side * (.11 - .13 * reach));
        pose.set('foot' + limb, .36 + .29 * catchWeb - .24 * reach, side * (.28 - .25 * reach),
          side * (.48 + .43 * catchWeb));
      }
    }
    // A small roll with each stroke. The neck compensates so the bill
    // stays level while the bird follows the adult.
    const roll = stroke * .041 * act.gait;
    const tilt = Math.sin(act.t * .77) * .063 + act.look * .12;
    pose.set('body', .015 * Math.sin(phase * 2) * act.gait, 0, roll);
    pose.set('neck', -.32 * act.feed + .038 * act.lift, act.look * .34, tilt * .38 - roll);
    pose.set('head', -.17 * act.feed + .042 * Math.sin(act.t * .91) + .058 * act.gait + .13 * act.lift,
      act.look * .58 + .069 * Math.sin(act.t * 3.7), tilt + .041 * act.gait);
    return;
  }
  const bob = Math.sin(act.t * 1.7) * 0.02 * (0.4 + act.gait);
  pose.set('neck', -.24 * act.feed - .052 * act.lift + bob, act.look * .4, 0);
  pose.set('head', -.07 * act.feed - .092 * act.lift + Math.sin(act.t * .6) * .06, act.look * .6, 0);
  if (pose.model.partNames.includes('armR')) {
    poseWings(pose, { ...act, fly: act.lift, flap: act.lift }, LOON_BEAT, .75, .2);
  }
}

// --- The great blue heron --------------------------------------------------------------------------------------------

/** The great blue heron: 1.15 m standing, blue-grey, a white face and a black crest, a yellow dagger bill, long legs. */
export function heronModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0.74, 0.02], (builder) => {
    oval(builder, [0, 0.79, 0.05], [0.085, 0.1, 0.27], FUR.heronBlue, { id: body, rot: [-0.42, 0, 0], kind: KIND.CLOTH, axis: 2 }, 7);
    // The breast's long pale plumes hang below the neck.
    oval(builder, [0, 0.77, -0.13], [0.05, 0.1, 0.05], FUR.heronPale, { id: body, rot: [0.25, 0, 0], kind: KIND.PAINT, axis: 1 }, 6);
    builder.cone(0.06, 0.18, FUR.heronDark, { pos: [0, 0.72, 0.3], rot: [Math.PI / 2 + 0.5, 0, 0], id: body, kind: KIND.PLAIN }, 5);
  });
  parts.add('fold', 'body', [0, 0.8, 0], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) oval(builder, [side * 0.058, 0.83, 0.1], [0.032, 0.065, 0.25], FUR.heronBlue, { id, rot: [-0.4, side * 0.04, 0], kind: KIND.CLOTH, axis: 2 }, 6);
    oval(builder, [0, 0.76, 0.33], [0.05, 0.022, 0.08], FUR.heronDark, { id, rot: [-0.45, 0, 0], kind: KIND.PLAIN }, 5);
  });
  for (const side of [1, -1] as const) {
    const suffix = side > 0 ? 'R' : 'L';
    const x = side * 0.05;
    parts.add(`leg${suffix}`, 'body', [x, 0.72, 0.05], (builder) => {
      builder.beam([x, 0.72, 0.05], [x, 0.43, 0.06], 0.018, FUR.heronLegs, { r2: 0.012, kind: KIND.PLAIN }, 4);
    });
    parts.add(`foot${suffix}`, `leg${suffix}`, [x, 0.43, 0.06], (builder) => {
      const id = nextId();
      builder.beam([x, 0.43, 0.06], [x, 0.01, 0.05], 0.011, FUR.heronLegs, { id, kind: KIND.PLAIN }, 4);
      for (const spread of [-0.45, 0, 0.45]) builder.beam([x, 0.01, 0.05], [x + Math.sin(spread) * 0.11, 0.005, 0.05 - Math.cos(spread) * 0.11], 0.006, FUR.heronLegs, { id, kind: KIND.PLAIN }, 3);
    });
  }
  parts.add('neckLow', 'body', [0, 0.86, -0.17], (builder) => {
    builder.beam([0, 0.85, -0.16], [0, 1.0, -0.21], 0.037, FUR.heronNeck, { r2: 0.03, kind: KIND.PAINT, axis: 1 }, 5);
  });
  parts.add('neckHigh', 'neckLow', [0, 1.0, -0.21], (builder) => {
    const id = nextId();
    builder.beam([0, 1.0, -0.21], [0, 1.1, -0.26], 0.03, FUR.heronNeck, { id, r2: 0.027, kind: KIND.PAINT, axis: 1 }, 5);
    // the dark streak down the front of the neck
    builder.beam([0, 0.99, -0.235], [0, 1.09, -0.285], 0.008, FUR.heronDark, { id, kind: KIND.PLAIN }, 3);
  });
  parts.add('head', 'neckHigh', [0, 1.1, -0.26], (builder) => {
    const id = nextId();
    oval(builder, [0, 1.12, -0.29], [0.034, 0.038, 0.06], PAL.paper, { id, kind: KIND.PLAIN }, 6);
    // the black crest over the eye, running back into two long plumes
    oval(builder, [0, 1.145, -0.28], [0.036, 0.016, 0.05], FUR.heronDark, { id, kind: KIND.PLAIN }, 6);
    builder.beam([0, 1.145, -0.25], [0, 1.13, -0.1], 0.006, FUR.heronDark, { id, r2: 0.002, kind: KIND.PLAIN }, 3);
    builder.box(0.004, 0.01, 0.01, PAL.ochre, { pos: [0.032, 1.128, -0.31], id, flat: true, kind: KIND.PLAIN });
    builder.box(0.004, 0.01, 0.01, PAL.ochre, { pos: [-0.032, 1.128, -0.31], id, flat: true, kind: KIND.PLAIN });
    builder.cone(0.016, 0.15, FUR.heronBill, { pos: [0, 1.115, -0.415], rot: [-Math.PI / 2, 0, 0], id: nextId(), kind: KIND.PLAIN }, 6);
  });
  wings(parts, { shoulder: [0.08, 0.84, -0.06], inner: 0.36, outer: 0.44, chord: 0.32, colour: FUR.heronBlue, hand: FUR.heronBlue, tip: FUR.heronDark, tipShare: 0.35 });
  return buildModel('heron', 21, parts.specs);
}

const tailTurn = new Matrix4();
const tailSpread = new Vector3();

/** Metres its front foot stands ahead of a wader's hips, and its back one behind them. */
const AHEAD = .18;
const BEHIND = .12;

const toesFrames = { R: new Matrix4(), L: new Matrix4() };
const toesTurn = new Matrix4();
const padsTurn = new Matrix4();
const legTurn = new Matrix4();
/** Metres from a wader's ankle to the ends of its toes. */
const TOES = .141;

/**
 * One leg. Its three bones are worked out by their own directions, each in radians ahead of straight down whatever the body does over them,
 * and then turned from where they were drawn. On the bottom the toes stay where they stand, and the hock folds or straightens as the hips
 * come and go (`sink`, `back`): out of reach, the heel comes up and then the foot. Off a spring each leg is posed by the habit (`swungR`, `swungL`).
 * In the air it trails out behind with a sag and a swing against the beat, the long toes together, until it hangs and comes forward for the bottom.
 */
function wade(pose: Pose, act: HeronAct, side: 'R' | 'L', turned: number, sink: number): void {
  const leg = 'leg' + side, foot = 'foot' + side, toes = 'toes' + side;
  const hip = pose.index(leg) * 3, knee = pose.index(foot) * 3, pad = pose.index(toes) * 3;
  const p = pose.model.pivots;
  const dy = p[hip + 1] - p[knee + 1], dz = p[hip + 2] - p[knee + 2];
  const ey = p[knee + 1] - p[pad + 1], ez = p[knee + 2] - p[pad + 2];
  const upper = Math.hypot(dy, dz), lower = Math.hypot(ey, ez);
  const phase = act.t * 2.2 + (side === 'R' ? 0 : Math.PI);
  // Standing, one foot is set before the other. To change them over it steps out with the back one and then draws the other in.
  const over = side === 'R' ? smooth(0, .5, act.stance ?? 0) : 1 - smooth(.5, 1, act.stance ?? 0);
  const step = Math.sin(Math.PI * over), strides = act[`step${side}`] ?? 0, twist = act[`twist${side}`] ?? 0;
  const lift = Math.max(0, Math.cos(phase)) ** 2 * act.gait + .8 * step * (1 - act.gait);
  // The one it rests is folded up under its belly, the claws closed.
  const trail = act.trail ?? act.fly;
  const drawn = Math.max(0, (act.leg ?? 0) * (side === 'R' ? 1 : -1)) * (1 - trail);
  let forward = mix(mix(-BEHIND, AHEAD, over), .07, .8 * smooth(.15, 1, drawn)) * (1 - act.gait) + .176 * act.gait * Math.sin(phase);
  // The foot stands where it did as the body comes round over it: out to one side of the hip, and so far ahead.
  const ahead = forward - p[hip + 2], aside = p[hip] * (Math.cos(twist) - 1) + ahead * Math.sin(twist);
  forward = ahead * Math.cos(twist) - p[hip] * Math.sin(twist) + p[hip + 2] + (act.back ?? 0);
  // Off a spring it comes straight up before it swings.
  const swung = act[`swung${side}`] ?? 0;
  let down = dy + ey - .092 * lift - .27 * drawn - .15 * strides - .4 * swung * (1 - swung) - sink;
  const splay = Math.atan2(aside, down);
  down = Math.hypot(aside, down);
  // Farther off than the leg is long, the heel comes up over toes that stay where they press.
  const long = .996 * (upper + lower), tips = forward + TOES, far = Math.hypot(tips, down);
  const heel = Math.hypot(down, forward) <= long ? 0
    : Math.max(0, Math.min(1.22, Math.atan2(down, tips) - Math.acos(Math.max(-1, Math.min(1, (far * far + TOES * TOES - long * long) / (2 * TOES * far))))));
  forward += TOES * (1 - Math.cos(heel));
  down -= TOES * Math.sin(heel);
  const span = Math.min(Math.hypot(down, forward), long);
  const angle = Math.atan2(forward, down);
  let shank = angle - Math.acos((upper * upper + span * span - lower * lower) / (2 * upper * span));
  let tarsus = angle + Math.acos((lower * lower + span * span - upper * upper) / (2 * lower * span));
  // Flat, unless the heel is off the bottom, or it is drawn up, or put out for the bottom.
  let pads = -.19 * lift - .6 * strides - 1.05 * smooth(.1, .8, drawn) - heel + .5 * (act.reach ?? 0);
  // Its own share of the way back: the foot that stands behind goes first, and comes down last.
  const gone = Math.max(0, Math.min(1, 1.28 * trail - .28 * over));
  let close = 0;
  const free = swung * swung, off = swung ? free : gone;
  const own = side === 'R' ? 1 : 0, streams = smooth(.5, 1, swung ? trail : gone), swing = streams * (.35 + .65 * act.flap), beat = strokeOf(act) - .35 * (swung ? own : over);
  if (swung > 0) {
    // Off a spring the toes droop from the bent hock and shut, and lie out in line with the shank as it streams back.
    // While its breast is up they lie as much lower, so that they stay under the tail and never cross it.
    const bent = act[`tarsus${side}`] ?? 0, toe = act[`toe${side}`] ?? bent, under = .75 * streams * Math.max(0, act.rear ?? 0);
    shank = mix(shank, (act[`shank${side}`] ?? 0) + under + streams * (.045 * swing * Math.sin(beat - .9) - .062 * own), free);
    tarsus = mix(tarsus, bent + under + streams * (.075 * swing * Math.sin(beat - 1.6) + .032 * own), free);
    pads = mix(pads, toe + under + streams * .032 * own - Math.PI / 2 + .1 - .55 * Math.max(0, toe) + .16 * swing * Math.sin(beat - 2.3), free);
    // Side by side, the hock of one a little over the other's, with air between the two from wherever they are seen, and the toes together again.
    close = .022 * trail;
  } else if (gone > 0) {
    const free = smooth(0, .34, gone);
    shank = mix(shank, -.4 - .905 * smooth(0, .82, gone) + .045 * swing * Math.sin(beat - .9) - .062 * streams * own, free);
    tarsus = mix(tarsus, .36 - 1.72 * smooth(.12, 1, gone) + .075 * swing * Math.sin(beat - 1.6) + .032 * streams * own, free);
    pads = mix(pads, -Math.PI / 2 + .12 - 1.35 * smooth(.2, 1, gone) + .16 * swing * Math.sin(beat - 2.3) + .032 * streams * own, free);
    close = .022 * gone;
  }
  // However it hangs, the ends of the toes stay over the bottom.
  const above = p[hip + 1] - sink - upper * Math.cos(shank) - lower * Math.cos(tarsus) - p[pad + 1] + (act.clear ?? 0);
  pads = Math.max(pads, above < TOES ? -Math.asin(Math.max(0, above) / TOES) : -Math.PI / 2 - 14 * (above - TOES));
  const thigh = shank - Math.atan2(dz, dy), ankle = tarsus - Math.atan2(ez, ey);
  pose.set(leg, thigh - turned, 0, side === 'R' ? -close : close).set(foot, ankle - thigh).set(toes, pads - ankle);
  const frame = toesFrames[side].makeRotationX(pads - ankle);
  if (twist !== 0) {
    // Hung from a body that is bowed by so much, the whole leg leans out to its foot, or swings round after the body in the air. The toes point where they did.
    legTurn.makeRotationY(-twist * off).multiply(toesTurn.makeRotationZ(splay * (1 - off)));
    toesTurn.copy(legTurn).multiply(frame.makeRotationX(ankle)).invert();
    frame.makeRotationY(-twist).multiply(padsTurn.makeRotationX(pads)).premultiply(toesTurn);
    legTurn.premultiply(toesTurn.makeRotationX(-turned)).multiply(toesTurn.makeRotationX(thigh)).multiply(toesTurn.makeRotationZ(side === 'R' ? -close : close));
    wingAngles.setFromRotationMatrix(legTurn, 'XYZ');
    pose.set(leg, wingAngles.x, wingAngles.y, wingAngles.z);
    wingAngles.setFromRotationMatrix(frame, 'XYZ');
    pose.set(toes, wingAngles.x, wingAngles.y, wingAngles.z);
  }
  // The toes shut as it trails them, and open wide for the bottom.
  const wide = mix(1 + .16 * (act.reach ?? 0), .42, swung ? smooth(.2, 1, swung) : smooth(.25, .85, gone));
  if (wide !== 1) pose.fan(toes, frame.multiply(toesTurn.makeScale(wide, wide < 1 ? 1.2 - .2 * wide : 1, 1)));
}

/**
 * Standing, wading, striking and flying. `feed` is the strike (to .4 it leans out over the water and waits, from there
 * the bill goes in), `lift` the alarm (neck up straight), `gait` a slow wade, `fly` in the air: the neck folded back
 * and the legs trailing.
 */
export function poseHeron(pose: Pose, act: HeronAct): void {
  pose.reset();
  const air = act.fly, tuck = act.tuck ?? air;
  const drawn = pose.model.partNames.includes('bib');
  const lean = smooth(0, .4, act.feed), stab = smooth(.4, 1, act.feed);
  const rear = act.rear ?? 0;
  // On the ground: the S of the neck, drawn back in alarm, gathered as it leans out and shot down in a strike. In the
  // air it is folded down between the shoulders, the chin on the bend of it, and the crown runs on into the nape.
  // Whatever the body does under it, the neck makes up for it and the bill stays level.
  const level = rear + .15 * Math.max(0, tuck);
  const crane = act.crane ?? 0;
  // Fishing, it leans out low over the water. The neck reaches forward out of the shoulders, comes up in a long open S and carries the head well
  // ahead of the breast, the bill aimed down. The strike lets that neck go straight.
  // Alert, it is drawn up as tall and thin as it goes: the S pulled straight, the bill a little up, the crest flat.
  const hunt = (act.hunt ?? 0) * (1 - smooth(.4, .92, act.feed)), wary = smooth(.45, 1, act.lift) * (1 - air);
  pose.set('neckLow', -.24 * lean * (1 - hunt) - .9 * stab + 0.15 * act.lift + 0.7 * tuck - .4 * level - .62 * crane - .78 * hunt - .42 * wary, 0, 0).move('neckLow', 0, -.08 * stab - 0.04 * tuck - .045 * hunt, .02 * stab + .02 * hunt);
  // The top of the neck takes part of every turn of the head.
  const look = act.look * (1 - .3 * tuck);
  // Laid over in a turn it holds its eyes level, and the bill to where it is going.
  const bank = (act.lean ?? 0) * (drawn ? 1 : 0), dip = .7 * Math.sin(act.look) * Math.sin(bank), upright = -.45 * bank * Math.cos(act.look);
  pose.set('neckHigh', .2 * lean - .1 * stab + 0.25 * act.lift - 1.75 * tuck - .22 * level - .2 * crane + .95 * hunt + .42 * wary, .35 * look * (1 - tuck), 0);
  pose.set('head', -.04 * lean + (drawn ? .7 : -.4) * stab - 0.1 * act.lift + 1.16 * tuck - .3 * level + dip + .72 * crane - .55 * hunt - .2 * wary, look * (.65 + .35 * tuck), upright).move('head', 0, 0, 0.03 * tuck);
  poseWings(pose, act, HERON_PERIOD, 0.85, 0.16);
  if (drawn) {
    // The two nape plumes stand off the neck in alarm, stream along it in the air and stir a little in between.
    const stir = .05 * Math.sin(act.t * 1.1) + .035 * Math.sin(act.t * 2.7 + 1);
    pose.set('crest', (-.62 * act.lift * (1 - wary) + .5 * wary + .5 * hunt - .1 * act.feed) * (1 - air) - .16 * air * (1 - tuck) + 0.3 * tuck + stir, .05 * Math.sin(act.t * 1.7), 0);
    pose.scale('crest', 1 - .45 * tuck);
    // Its tail is shut under the ends of its wings. It opens as they do, wider still and down while they brake, or turn it, and twists against a bank.
    // It is still half spread while they are folded, and shuts under them as they come home.
    const held = Math.max(act.right ?? 0, act.left ?? 0), open = Math.max(smooth(.05, .5, air), smooth(.04, .72, held)), lean_ = act.lean ?? 0, brake = smooth(.15, .6, rear) * open;
    tailTurn.makeRotationFromEuler(wingAngles.set(-.16 * open + .34 * brake + .05 * open * act.flap * Math.sin(strokeOf(act)), 1.6 * (act.shake ?? 0), -.35 * lean_))
      .scale(tailSpread.set(mix(.36, 1 + .25 * Math.min(1, Math.abs(lean_) / .5) + .4 * brake, open), 1, mix(.7, 1, open)));
    pose.fan('tail', tailTurn);
    // The body bows after the neck, about the hips, over legs that give a little and keep their place. They give more
    // before it springs, and as they take its weight again under wings that are still open.
    const bow = .35 * lean * (1 - .7 * hunt) + .5 * stab - rear + .46 * hunt - .2 * wary;
    const sink = .05 * stab + .05 * hunt - .03 * wary + (act.sink ?? .085 * Math.sin(Math.PI * Math.min(1, 2 * air)) * (1 - smooth(0, .3, act.trail ?? air)));
    const p = pose.model.pivots, hip = 3 * pose.index('legR'), middle = 3 * pose.index('body');
    const up = p[hip + 1] - p[middle + 1], back = p[hip + 2] - p[middle + 2];
    pose.set('body', -bow).move('body', 0,
      up - up * Math.cos(bow) - back * Math.sin(bow) - sink,
      back - back * Math.cos(bow) + up * Math.sin(bow) + (act.back ?? 0));
    // The breast's plumes hang down as it bows. As it flies or rears they are laid back along it, their roots under its feathers.
    pose.set('bib', .8 * Math.max(0, bow) - .95 * air).move('bib', 0, .004 * air, .017 * air);
    wade(pose, act, 'R', -bow, sink);
    wade(pose, act, 'L', -bow, sink);
  } else {
    // A slow wade: one long leg at a time.
    const stride = Math.sin(act.t * 2.2) * 0.35 * act.gait;
    pose.set('legR', stride - 1.45 * air).set('legL', -stride - 1.45 * air);
    pose.set('footR', -Math.max(0, stride) * 1.3 * (1 - air)).set('footL', -Math.max(0, -stride) * 1.3 * (1 - air));
  }
  dry(pose);
}

// --- The gulls -------------------------------------------------------------------------------------------------------

function gullParts(young: boolean): Parts {
  const parts = new Parts();
  const white = young ? FUR.gullYoung : FUR.gullWhite;
  const mantle = young ? FUR.gullYoungDark : FUR.gullMantle;
  const body = nextId();
  parts.add('body', null, [0, 0.2, 0], (builder) => {
    oval(builder, [0, 0.21, 0.03], [0.085, 0.08, 0.2], white, { id: body, rot: [-0.12, 0, 0], kind: KIND.CLOTH, axis: 2 }, 7);
    builder.cone(0.05, 0.13, white, { pos: [0, 0.22, 0.26], rot: [Math.PI / 2 + 0.1, 0, 0], id: body, kind: KIND.PLAIN }, 5);
    for (const side of [1, -1] as const) {
      const x = side * 0.03;
      builder.beam([x, 0.17, 0.05], [x, 0.0, 0.05], 0.007, FUR.gullLegs, { kind: KIND.PLAIN }, 3);
      builder.box(0.05, 0.006, 0.05, FUR.gullLegs, { pos: [x, 0.004, 0.025], flat: true, kind: KIND.PLAIN });
    }
  });
  parts.add('fold', 'body', [0, 0.24, 0], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) {
      oval(builder, [side * 0.065, 0.245, 0.06], [0.04, 0.045, 0.2], mantle, { id, rot: [-0.1, side * 0.05, 0], kind: KIND.CLOTH, axis: 2 }, 6);
      oval(builder, [side * 0.03, 0.24, 0.3], [0.025, 0.02, 0.1], young ? FUR.gullYoungDark : FUR.gullTip, { id, rot: [-0.15, side * 0.1, 0], kind: KIND.PLAIN, flat: true }, 5);
    }
  });
  parts.add('head', 'body', [0, 0.27, -0.13], (builder) => {
    const id = nextId();
    builder.beam([0, 0.23, -0.12], [0, 0.29, -0.16], 0.04, white, { id, kind: KIND.CLOTH }, 5);
    oval(builder, [0, 0.31, -0.18], [0.04, 0.042, 0.052], white, { id, kind: KIND.CLOTH }, 6);
    builder.box(0.004, 0.008, 0.008, young ? FUR.eye : PAL.ochreLight, { pos: [0.037, 0.318, -0.19], id, flat: true, kind: KIND.PLAIN });
    builder.box(0.004, 0.008, 0.008, young ? FUR.eye : PAL.ochreLight, { pos: [-0.037, 0.318, -0.19], id, flat: true, kind: KIND.PLAIN });
    const bill = nextId();
    builder.box(0.016, 0.017, 0.065, young ? FUR.gullTip : FUR.gullBill, { pos: [0, 0.303, -0.245], id: bill, kind: KIND.PLAIN });
    if (!young) builder.box(0.017, 0.008, 0.012, FUR.gullSpot, { pos: [0, 0.294, -0.262], id: bill, flat: true, kind: KIND.PLAIN });
  });
  wings(parts, { shoulder: [0.06, 0.25, -0.04], inner: 0.27, outer: 0.34, chord: 0.17, colour: mantle, hand: mantle, tip: young ? FUR.gullYoungDark : FUR.gullTip, tipShare: young ? 0 : 0.55 });
  return parts;
}

/** The herring gull: 60 cm, white with a grey back, black wing tips, a yellow bill with its red spot, pink legs. */
export function gullModel(): Model {
  return buildModel('gull', 31, gullParts(false).specs);
}

/** This summer's young gull: as big as its parents, brown all over, a dark bill: the one that begs. */
export function gullYoungModel(): Model {
  return buildModel('gullYoung', 32, gullParts(true).specs);
}

/** Standing, begging (`feed`: head low, bill up), calling (`lift`), wheeling and beating (`fly`, `flap`). */
export function poseGull(pose: Pose, act: Act): void {
  pose.reset();
  dry(pose);
  // Local forward is -z. Lift the begging chick's bill while the adult
  // reaches down, then level out in flight.
  const feeding = pose.model.name === 'gullYoung' ? 0.5 : -0.43;
  // Draw the head out of the shoulder and down into the slipstream.
  // A small counter movement keeps the bill level through the stroke.
  const air = smooth(.08, .84, act.fly);
  const stroke = Math.sin(act.t * TAU / .42) * act.flap;
  const listen = Math.sin(1.7 * act.t + act.extra) * (1 - air);
  const bearing = act.extra * (1 - air);
  const breath = .0027 * Math.sin(act.t * 2.41) * (1 - air);
  pose.set('head', (feeding * act.feed + .24 * act.lift) * (1 - air) + air * (-.035 + .021 * stroke),
    act.look + .113 * air * Math.sin(act.t * .67 + .46),
    .079 * listen + .042 * bearing + .84 * air * act.look);
  if (pose.model.skin) {
    pose.scale('head', 1 + act.extra * .052 - .033 * air);
    // The neck follows the bill as an adult leans to inspect the ledge.
    const reach = pose.model.name === 'gull' ? act.feed * (1 - air) : 0;
    pose.move('head', 0, (-.054 + .004 * stroke) * air - .014 * bearing + breath - .024 * reach,
      -.073 * air - .008 * bearing - .033 * reach);
  }
  if (pose.model.partNames.includes('jaw')) {
    const call = pose.model.name === 'gullYoung' ? smooth(.28, .94, act.feed) : smooth(.29, .98, act.lift);
    pose.set('jaw', -.32 * call * (1 - act.fly));
  }
  if (pose.model.partNames.includes('fanL')) {
    const flare = Math.sin(Math.PI * act.fly);
    const spread = -.169 + .278 * act.fly + .157 * flare + .043 * stroke;
    const pitch = .137 * air + .263 * flare + .039 * stroke;
    const turn = .057 * air * Math.sin(1.16 * act.t);
    pose.set('fanL', pitch, turn - spread, -.05 * stroke);
    pose.set('fanR', pitch, turn + spread, -.05 * stroke);
  }
  poseWings(pose, act, .42, .61, .091);
}

const trunk = new Matrix4();
const joint = new Matrix4();
const angles = new Euler();
const moved = new Vector3();

/** Hang the legs from where they were built, whatever the body does over them, drawn back `swept` radians and up `up` metres in flight. */
function brace(pose: Pose, swept: number, up: number): void {
  const legs = pose.index('legs'), { pivots } = pose.model;
  pose.set('legs', -swept).move('legs', 0, up, 0);
  carry(pose, pose.index('body'), trunk).invert().multiply(carry(pose, legs, joint));
  angles.setFromRotationMatrix(trunk, 'XYZ');
  moved.fromArray(pivots, legs * 3).applyMatrix4(trunk);
  pose.set('legs', angles.x, angles.y, angles.z);
  pose.move('legs', moved.x - pivots[legs * 3], moved.y - pivots[legs * 3 + 1], moved.z - pivots[legs * 3 + 2]);
}

// --- The whisky jack -------------------------------------------------------------------------------------------------

/** The Canada jay, the whisky jack: 29 cm, fluffed grey, a white face and a dark cap on the nape, a short black bill. */
export function jayModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0.09, 0], (builder) => {
    oval(builder, [0, 0.1, 0.0], [0.052, 0.056, 0.085], FUR.jay, { id: body, rot: [-0.35, 0, 0], kind: KIND.CLOTH, axis: 2 }, 7);
    oval(builder, [0, 0.085, -0.03], [0.044, 0.04, 0.05], FUR.jayPale, { id: body, kind: KIND.PLAIN }, 6);
    for (const side of [1, -1] as const) builder.beam([side * 0.018, 0.06, 0.01], [side * 0.02, 0.0, 0.0], 0.004, FUR.jayDark, { kind: KIND.PLAIN }, 3);
  });
  parts.add('fold', 'body', [0, 0.12, 0], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) oval(builder, [side * 0.04, 0.115, 0.03], [0.022, 0.03, 0.075], FUR.jayDark, { id, rot: [-0.3, side * 0.1, 0], kind: KIND.CLOTH }, 6);
  });
  parts.add('tail', 'body', [0, 0.09, 0.07], (builder) => {
    oval(builder, [0, 0.075, 0.14], [0.03, 0.008, 0.08], FUR.jayDark, { rot: [-0.25, 0, 0], kind: KIND.CLOTH, axis: 2 }, 6);
  });
  parts.add('head', 'body', [0, 0.14, -0.05], (builder) => {
    const id = nextId();
    oval(builder, [0, 0.152, -0.068], [0.029, 0.029, 0.031], FUR.jayPale, { id, kind: KIND.PLAIN }, 6);
    // the dark cap at the back of the head
    oval(builder, [0, 0.16, -0.05], [0.03, 0.03, 0.028], FUR.jayDark, { id, kind: KIND.PLAIN }, 6);
    builder.cone(0.007, 0.02, FUR.jayDark, { pos: [0, 0.148, -0.105], rot: [-Math.PI / 2, 0, 0], kind: KIND.PLAIN }, 5);
  });
  wings(parts, { shoulder: [0.04, 0.12, -0.02], inner: 0.09, outer: 0.11, chord: 0.08, colour: FUR.jay, hand: FUR.jayDark, tip: FUR.jayDark, tipShare: 0 });
  return buildModel('jay', 41, parts.specs);
}

/** Perched, hopping (`gait`), pecking (`feed`), flitting (`fly`). */
export function poseJay(pose: Pose, act: Act): void {
  pose.reset();
  const close = pose.model.partNames.includes('legs');
  const feed = act.feed * (1 - act.fly);
  const watch = (1 - feed) * (1 - act.fly);
  const hop = act.gait * watch;
  const tilt = Math.sin(3.7 * act.t + .9) * watch;
  // A quick look and a hold, with the crown cocked a moment later.
  // Keep the eye level while the breast tips forward during a hop.
  const glance = Math.tanh(3.7 * act.look);
  const listen = smooth(.54, .93, Math.sin(2.73 * act.t + .34));
  pose.set('head', (close ? -.54 : -.7) * feed + .075 * act.lift + .022 * tilt
      + .097 * hop + .104 * act.fly + .061 * listen * watch,
    (.39 * act.look + .42 * glance) * (1 - .94 * feed) + .31 * act.lift,
    (.086 * Math.sin(act.t * 1.3) - .159 * listen - .117 * act.lift) * watch);
  const flick = smooth(.74, 1, Math.sin(3.32 * act.t - .8)) * (1 - hop) * watch;
  pose.set('tail', -.054 * hop + .225 * act.fly + .13 * feed - .041 * tilt - .132 * flick,
    (.059 * glance + .081 * flick) * watch, 0);
  // On the return stroke the leading edge rises ahead of the primaries.
  // Tuck the hand back at mid-stroke and extend it again at the crest.
  const period = .11;
  poseWings(pose, act, period, .94, .089);
  // Keep the wrist extended through the downstroke. Fold only at
  // the elbow's return, then let the hand catch up before the crest.
  const phase = TAU * act.t / period;
  const recovery = act.flap * act.fly * smooth(0, 1, Math.cos(phase));
  for (const side of [1, -1]) {
    const joint = pose.index(side > 0 ? 'handR' : 'handL') * 3;
    pose.turn[joint] = .33 * recovery;
    pose.turn[joint + 1] -= side * .38 * recovery;
    pose.turn[joint + 2] += side * .17 * act.flap * act.fly * Math.cos(phase);
  }
  if (close) {
    // The legs give before a hop and again as it lands, with the feet where they are.
    const since = act.walk ? act.walk.seconds : -1, landed = act.walk ? since - act.walk.total : -1;
    const give = watch * (.007 * smooth(-.1, -.03, since) * smooth(.02, -.01, since) + .009 * smooth(-.01, .03, landed) * smooth(.17, .05, landed));
    // Pivot the breast over the hips to reach the crumb.
    const pitch = .055 * watch + .018 * tilt - .862 * feed - .18 * act.fly - .12 * hop - 9 * give;
    const hip = pose.model.pivots[pose.index('body') * 3 + 1] - pose.model.pivots[pose.index('legs') * 3 + 1];
    pose.set('body', pitch);
    pose.move('body', 0, hip * (Math.cos(pitch) - 1) - give, hip * Math.sin(pitch));
    // Draw the ankles back as the hop rises. Unwind at the toe
    // joint so the pads are level before the feet settle again.
    const swept = 1.22 * act.fly + .69 * hop;
    brace(pose, swept, 0);
    pose.set('toesR', swept + .061 * hop);
    pose.set('toesL', swept + .061 * hop);
  }
}

// --- The raven -------------------------------------------------------------------------------------------------------

/** The raven: 60 cm, glossy black, a heavy bill, a shaggy throat, a wedge of a tail, fingered wing tips. */
export function ravenModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0.2, 0], (builder) => {
    oval(builder, [0, 0.21, 0.02], [0.075, 0.085, 0.19], FUR.raven, { id: body, rot: [-0.2, 0, 0], kind: KIND.CLOTH, axis: 2 }, 7);
    oval(builder, [0, 0.21, -0.13], [0.05, 0.06, 0.05], FUR.ravenSheen, { id: body, kind: KIND.PAINT, axis: 1 }, 6);
    for (const side of [1, -1] as const) {
      const x = side * 0.03;
      builder.beam([x, 0.15, 0.04], [x, 0.0, 0.03], 0.008, FUR.raven, { kind: KIND.PLAIN }, 3);
      builder.box(0.045, 0.006, 0.06, FUR.raven, { pos: [x, 0.004, 0.0], flat: true, kind: KIND.PLAIN });
    }
  });
  parts.add('fold', 'body', [0, 0.24, 0], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) oval(builder, [side * 0.06, 0.245, 0.06], [0.04, 0.05, 0.2], FUR.ravenSheen, { id, rot: [-0.18, side * 0.06, 0], kind: KIND.CLOTH, axis: 2 }, 6);
  });
  parts.add('tail', 'body', [0, 0.2, 0.18], (builder) => {
    // the wedge
    builder.box(0.1, 0.012, 0.17, FUR.raven, { pos: [0, 0.19, 0.27], rot: [-0.15, 0, 0], kind: KIND.CLOTH, axis: 2 });
    builder.cone(0.06, 0.06, FUR.raven, { pos: [0, 0.18, 0.38], rot: [Math.PI / 2 - 0.15, 0, 0], scale: [1, 1, 0.2], kind: KIND.PLAIN }, 4);
  });
  parts.add('head', 'body', [0, 0.26, -0.14], (builder) => {
    const id = nextId();
    builder.beam([0, 0.23, -0.12], [0, 0.28, -0.17], 0.052, FUR.raven, { id, kind: KIND.CLOTH }, 5);
    oval(builder, [0, 0.3, -0.19], [0.048, 0.05, 0.06], FUR.raven, { id, kind: KIND.CLOTH }, 6);
    builder.box(0.034, 0.03, 0.09, FUR.raven, { pos: [0, 0.305, -0.26], rot: [0.12, 0, 0], id: nextId(), kind: KIND.PLAIN });
    builder.box(0.004, 0.008, 0.008, PAL.inkSoft, { pos: [0.045, 0.312, -0.205], id, flat: true, kind: KIND.PLAIN });
    builder.box(0.004, 0.008, 0.008, PAL.inkSoft, { pos: [-0.045, 0.312, -0.205], id, flat: true, kind: KIND.PLAIN });
  });
  parts.add('jaw', 'head', [0, 0.29, -0.22], (builder) => {
    builder.box(0.03, 0.012, 0.075, FUR.raven, { pos: [0, 0.285, -0.255], kind: KIND.PLAIN });
  });
  wings(parts, { shoulder: [0.06, 0.25, -0.05], inner: 0.24, outer: 0.31, chord: 0.2, colour: FUR.raven, hand: FUR.raven, tip: FUR.raven, tipShare: 0, fingers: 4 });
  return buildModel('raven', 51, parts.specs);
}

/** Metres in a raven's stride, foot to the same foot, and seconds in one when only a clock drives it. */
export const RAVEN_STRIDE = .27;
const RAVEN_BEAT = .62;
/** From the hip down to the ankle, and from the ankle to the tip of the middle claw, in metres. */
const RAVEN_LEG = .153;
const RAVEN_TOE = .068;

/** Perched, strutting, croaking (`extra` opens the bill and bows the head), soaring and beating. */
export function poseRaven(pose: Pose, act: Act): void {
  pose.reset();
  const { t, fly, extra: croak, look } = act;
  const peck = (1 - fly) * act.feed;
  const walk = act.gait * (1 - fly);
  const path = pathOf(act, RAVEN_BEAT, RAVEN_STRIDE);
  const round = TAU * (path.at - .32);
  const beat = t * TAU / .57;
  const pulse = Math.sin(t * 18);
  const detailed = pose.model.partNames.includes('shankL');
  // It rolls its weight over the foot that stands, highest as it passes over it, and the breast swings after the other one.
  const roll = walk * .075 * Math.cos(round), yaw = walk * .06 * Math.sin(round);
  const bow = detailed ? -.51 * peck - .059 * croak * (1 - fly) + .035 * walk : 0;
  if (detailed) pose.move('body', -.011 * walk * Math.cos(round), walk * (.005 * Math.cos(2 * round) - .004), 0);
  pose.set('body', bow, detailed ? yaw : 0, detailed ? roll : 0);
  // The bill stays level and on its line while the body rocks under it, and slides forward as each foot comes down.
  const nod = -.66 * peck + .17 * act.lift + (.238 + .069 * pulse) * croak + .047 * fly - .035 * walk;
  const reach = .041 * peck + .032 * fly + .013 * walk * (1 - peck) * Math.sin(2 * round - .5);
  // Tip at the hips for a peck. Extend the neck ahead of the shoulders
  // in a glide and let the tail correct just behind each wingbeat.
  pose.set('head', nod, look - (detailed ? yaw : 0), -.117 * look - (detailed ? .8 * roll : 0));
  pose.move('head', 0, -.027 * peck - .051 * fly + .012 * croak, -reach);
  pose.set('jaw', -.42 * croak * (.73 + .27 * pulse));
  const trim = fly * (-.194 + .027 * act.flap * Math.sin(beat - 1.4));
  pose.set('tail', trim + walk * (.045 * Math.cos(2 * round - .6) - .035) + .22 * peck, -.094 * look - 1.7 * yaw, -.4 * roll);
  // The throat swells just behind each opening of the bill. In flight
  // the air presses the long hackles close under the chin.
  if (detailed) {
    const swell = croak * (.21 + .104 * Math.sin(t * 18 - .61));
    pose.set('ruff', swell + .026 * Math.sin(t * 3.9) - .128 * fly);
  }
  poseWings(pose, act, .57, .61, .054);
  if (!detailed) return;
  // The legs stay under it, however far it tips to reach the ground with its bill.
  brace(pose, 1.22 * fly, .023 * fly);
  if (!walk && !act.walk && !act.turn) return;
  // Each foot is set down where the bird will be half a step later and keeps to that spot while the bird passes over it.
  const open = path.reach * (1 - fly);
  for (const side of [1, -1]) {
    const suffix = side > 0 ? 'R' : 'L';
    const { ahead, swing, length } = footfall(path, side > 0 ? .5 : 0);
    const toes = pose.index('toes' + suffix) * 3;
    const x = pose.model.pivots[toes], z = pose.model.pivots[toes + 2];
    const swivel = path.turning ? ahead * open : 0;
    const step = open * Math.min(1, Math.abs(length) * (path.turning ? 2.4 : 5.5));
    // The heel comes away first and the claws close under it. They open again to land flat.
    const droop = .42 * step * Math.sin(Math.PI * Math.min(1, swing / .82)) ** 1.4;
    const air = step * Math.sin(Math.PI * swing);
    const aside = x * Math.cos(swivel) - z * Math.sin(swivel) - x;
    const back = x * Math.sin(swivel) + z * Math.cos(swivel) - z - (path.turning ? 0 : ahead * open);
    const rise = .013 * air + RAVEN_TOE * Math.sin(droop);
    pose.set('toes' + suffix, -droop, -swivel).move('toes' + suffix, aside, rise, back);
    // The shank leans from the ankle to the hip, and the hock folds back as the foot comes up.
    const lean = Math.asin(Math.max(-.8, Math.min(.8, -back / RAVEN_LEG))) + .62 * air;
    pose.set('shank' + suffix, lean, 0, Math.asin(aside / RAVEN_LEG)).move('shank' + suffix, aside, rise, back);
  }
}

export type { Builder };
