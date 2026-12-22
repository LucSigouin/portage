/**
 * The five birds of the first eight (LORE.md, section 6): the loon, the great blue heron, the gull, the whisky jack
 * and the raven. Each is drawn at its true size in the animal's frame (metres, facing -z, feet or waterline at
 * y = 0), as parts that turn (`rig.ts`), with a pose made from what it is doing (`Act`).
 *
 * The wings that open are drawn spread (out along x) and swept back along the body to fold: the folded wing a
 * perched bird shows is its own part (`fold`), so a bird at rest is never a pair of planks laid on its back.
 */
import type { Builder } from '../b2/geo.js';
import { nextId } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { Parts, buildModel, oval } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { FUR } from './tones.ts';
import { LOON_BEAT } from './trout.ts';

const TAU = Math.PI * 2;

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
}

/** A pair of wings: `armR`, `handR`, `armL`, `handL`, hung from `body`. */
export function wings(parts: Parts, spec: WingSpec, feathers = false): void {
  for (const side of [1, -1] as const) {
    const suffix = side > 0 ? 'R' : 'L';
    const [sx, sy, sz] = spec.shoulder;
    const shoulder: Triple = [sx * side, sy, sz];
    const wrist: Triple = [shoulder[0] + side * spec.inner, sy, sz];
    const thick = spec.chord * 0.07;
    parts.add(`arm${suffix}`, 'body', shoulder, (builder) => {
      oval(builder, [shoulder[0] + side * spec.inner * 0.5, sy, sz + spec.chord * 0.08], [spec.inner * 0.56, thick, spec.chord * 0.5], spec.colour, { kind: KIND.CLOTH, axis: 0 }, 6);
      if (feathers) {
        const id = nextId();
        for (let i = 0; i < 9; i++) {
          const x = shoulder[0] + side * spec.inner * ((i + 0.4) / 9);
          const colour = i % 3 ? spec.hand : spec.colour;
          oval(builder, [x, sy, sz + spec.chord * 0.29], [spec.inner * .105, thick * .84, spec.chord * (.37 - i * .009)], colour, { id, rot: [0, side * .19, 0], kind: KIND.CLOTH }, 7);
        }
      }
    });
    parts.add(`hand${suffix}`, `arm${suffix}`, wrist, (builder) => {
      const id = nextId();
      oval(builder, [wrist[0] + side * spec.outer * 0.45, sy, sz + spec.chord * 0.16], [spec.outer * 0.56, thick * 0.8, spec.chord * 0.4], spec.hand, { id, kind: KIND.CLOTH, axis: 0 }, 6);
      if (spec.tipShare > 0) {
        const from = spec.outer * spec.tipShare;
        oval(builder, [wrist[0] + side * (from + (spec.outer - from) * 0.5), sy, sz + spec.chord * 0.22], [(spec.outer - from) * 0.6, thick * 0.9, spec.chord * 0.24], spec.tip, { id, kind: KIND.PLAIN, flat: true }, 4);
      }
      if (feathers) {
        // Long primaries continue the stripes on the folded wing, spreading
        // into a fan as the wrist opens. The tips are clear of the wrist.
        for (let i = 0; i < 8; i++) {
          const along = .47 - i * .031;
          const centre: Triple = [wrist[0] + side * spec.outer * along, sy - i * thick * .11, sz + spec.chord * (i * .091 - .068)];
          const ink = spec.tipShare && i < 6 ? spec.tip : i % 2 ? spec.hand : spec.colour;
          oval(builder, centre, [spec.outer * (along + .09), thick * .66, spec.chord * .11], ink, {id, rot:[0, side * (.057 - i * .056), 0], kind: KIND.CLOTH, axis: 0}, 7);
        }
      }
      for (let finger = 0; finger < (spec.fingers ?? 0); finger += 1) {
        const spread = (finger - ((spec.fingers ?? 1) - 1) / 2) * 0.05;
        const root: Triple = [wrist[0] + side * spec.outer * 0.7, sy, sz + spec.chord * 0.2 + spread];
        builder.beam(root, [root[0] + side * spec.outer * 0.42, sy, root[2] + spread * 1.8], spec.chord * 0.05, spec.tip, { id, kind: KIND.PLAIN, r2: spec.chord * 0.015 }, 4);
      }
    });
  }
}

/** Beat, glide or fold the wings. `period`: seconds a beat. `amplitude`: radians up and down. */
function poseWings(pose: Pose, act: Act, period: number, amplitude: number, dihedral = 0.1): void {
  const fold = 1 - act.fly;
  const phase = (act.t / period) * TAU;
  const beat = act.flap * amplitude * Math.sin(phase);
  const lag = act.flap * amplitude * 0.7 * Math.sin(phase - 0.9);
  // Out of the folded line on take-off: the wings open as the bird leaves, quicker than it climbs.
  const open = act.fly <= 0.01 ? 0 : 0.35 + 0.65 * Math.min(1, act.fly * 1.4);
  for (const side of [1, -1] as const) {
    const suffix = side > 0 ? 'R' : 'L';
    pose.set(`arm${suffix}`, 0, side * -1.5 * fold, side * (beat + dihedral * act.fly));
    pose.set(`hand${suffix}`, 0, side * -1.6 * fold, side * (lag - beat * 0.25 + dihedral * 0.5 * act.fly));
    pose.scale(`arm${suffix}`, open);
  }
  if (pose.model.partNames.includes('legs')) pose.set('legs', -1.22 * act.fly, 0, 0);
  pose.scale('fold', act.fly >= 0.99 ? 0 : 1 - act.fly * 0.7);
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
  const bob = Math.sin(act.t * 1.7) * 0.02 * (0.4 + act.gait);
  pose.set('neck', -.24 * act.feed - .12 * act.lift + bob, act.look * .4, 0);
  pose.set('head', -.07 * act.feed - .21 * act.lift + Math.sin(act.t * .6) * .06, act.look * .6, 0);
  if (pose.model.partNames.includes('armR')) {
    poseWings(pose, { ...act, fly: act.lift, flap: act.lift }, LOON_BEAT, .8, .43);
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

/**
 * Standing, wading, striking and flying. `feed` is the strike (neck out and down to the water and back), `lift` the
 * alarm (neck up straight), `gait` a slow wade, `fly` in the air: the neck folded back and the legs trailing.
 */
export function poseHeron(pose: Pose, act: Act): void {
  pose.reset();
  const air = act.fly;
  // On the ground: the S of the neck, drawn back in alarm, shot out in a strike.
  const strike = act.feed;
  pose.set('neckLow', -0.25 * strike + 0.15 * act.lift + 0.85 * air, 0, 0);
  pose.set('neckHigh', -1.2 * strike + 0.25 * act.lift - 1.6 * air, 0, 0);
  pose.set('head', 0.6 * strike - 0.1 * act.lift + 0.8 * air, act.look * (1 - air), 0);
  // A slow wade: one long leg at a time.
  const stride = Math.sin(act.t * 2.2) * 0.35 * act.gait;
  const trail = -1.45 * air;
  pose.set('legR', stride + trail, 0, 0).set('legL', -stride + trail, 0, 0);
  pose.set('footR', -Math.max(0, stride) * 1.3 * (1 - air), 0, 0).set('footL', -Math.max(0, -stride) * 1.3 * (1 - air), 0, 0);
  poseWings(pose, act, 0.95, 0.65, 0.05);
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
  pose.set('head', 0.5 * act.feed - 0.35 * act.lift + 0.15 * act.fly, act.look, 0);
  poseWings(pose, act, 0.42, 0.55, 0.12);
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
  pose.set('head', 0.7 * act.feed - 0.2 * act.lift, act.look, Math.sin(act.t * 1.3) * 0.15 * (1 - act.fly));
  pose.set('tail', -0.25 * act.gait * Math.abs(Math.sin(act.t * 9)) + 0.2 * act.fly, 0, 0);
  poseWings(pose, act, 0.11, 0.9, 0.05);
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

/** Perched, hopping, croaking (`extra` opens the bill and bows the head), soaring and beating. */
export function poseRaven(pose: Pose, act: Act): void {
  pose.reset();
  const croak = act.extra;
  pose.set('head', 0.4 * act.feed + 0.35 * croak - 0.15 * act.lift, act.look, 0);
  pose.set('jaw', 0.45 * croak * (0.6 + 0.4 * Math.sin(act.t * 18)), 0, 0);
  pose.set('tail', -0.1 * act.gait + 0.05 * act.fly, 0, 0);
  poseWings(pose, act, 0.6, 0.55, 0.08);
}

export type { Builder };
