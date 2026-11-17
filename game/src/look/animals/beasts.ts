/**
 * The three beasts of the first eight (LORE.md, section 6): the beaver, the river otter and the moose. True size, in
 * the animal's frame (metres, facing -z): the beaver's origin is the waterline it swims at, the otter's and the
 * moose's the ground under their feet.
 */
import { nextId } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { WILD } from '../world/wilds.ts';
import { Parts, buildModel, oval } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { FUR } from './tones.ts';

/** A V of white water spreading behind a swimmer's nose, on the waterline: two strokes, never outlined. */
function wake(parts: Parts, parent: string, nose: Triple, length: number, spread: number): void {
  parts.add('wake', parent, [nose[0], 0, nose[2]], (builder) => {
    const id = nextId();
    for (const side of [1, -1]) {
      for (const [from, to, width] of [[0.05, 0.55, 0.035], [0.5, 1, 0.022]] as const) {
        builder.box(width, 0.004, length * (to - from), FUR.water, {
          pos: [nose[0] + side * spread * (from + to) * 0.5, 0.012, nose[2] + length * (from + to) * 0.5],
          rot: [0, -side * Math.atan2(spread, 1), 0],
          id, glow: 0.35, flat: true, kind: KIND.PLAIN,
        });
      }
    }
  });
}

// --- The beaver ------------------------------------------------------------------------------------------------------

/**
 * The beaver, swimming: a brown back and a blunt head out of the water, the flat black tail, a poplar branch in its
 * teeth when it tows one home. One metre with the tail.
 */
export function beaverModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 0, 0], (builder) => {
    oval(builder, [0, -0.03, 0.05], [0.17, 0.12, 0.34], FUR.beaver, { id: body, kind: KIND.PAINT, axis: 2 }, 7);
    oval(builder, [0, 0.04, 0.0], [0.12, 0.06, 0.24], FUR.beaverDark, { id: body, kind: KIND.PAINT, axis: 2 }, 6);
  });
  parts.add('head', 'body', [0, 0.02, -0.26], (builder) => {
    const id = nextId();
    oval(builder, [0, 0.03, -0.36], [0.095, 0.08, 0.13], FUR.beaver, { id, kind: KIND.PAINT, axis: 2 }, 7);
    oval(builder, [0, 0.03, -0.47], [0.06, 0.055, 0.05], FUR.beaverDark, { id, kind: KIND.PLAIN }, 6);
    for (const side of [1, -1]) {
      oval(builder, [side * 0.065, 0.1, -0.31], [0.02, 0.022, 0.012], FUR.beaverDark, { id, kind: KIND.PLAIN }, 5);
      builder.box(0.008, 0.012, 0.012, PAL.ink, { pos: [side * 0.067, 0.07, -0.4], id, flat: true, kind: KIND.PLAIN });
    }
    builder.box(0.022, 0.03, 0.01, PAL.ochre, { pos: [0, -0.01, -0.515], flat: true, kind: KIND.PLAIN });
  });
  parts.add('branch', 'head', [0, 0.0, -0.5], (builder) => {
    // A poplar sapling, cut at the butt, leaves still on: held in the teeth and trailed along the beaver's side.
    builder.beam([0.04, 0.0, -0.5], [0.3, 0.02, 0.4], 0.018, PAL.bark, { r2: 0.01, kind: KIND.BARK }, 4);
    builder.box(0.03, 0.03, 0.03, WILD.stickPeeled, { pos: [0.035, 0.0, -0.52], flat: true, kind: KIND.PLAIN });
    for (const [x, z, size] of [[0.18, 0.05, 0.13], [0.25, 0.3, 0.16], [0.32, 0.55, 0.12], [0.12, -0.15, 0.09]] as const) {
      oval(builder, [x, 0.04, z], [size, size * 0.4, size * 1.2], z > 0.2 ? PAL.sage : PAL.mossDeep, { kind: KIND.LEAF }, 4);
    }
  });
  parts.add('tail', 'body', [0, -0.02, 0.36], (builder) => {
    const id = nextId();
    builder.beam([0, -0.02, 0.33], [0, -0.02, 0.43], 0.045, FUR.beaverDark, { id, kind: KIND.PLAIN }, 4);
    oval(builder, [0, -0.02, 0.56], [0.085, 0.022, 0.15], FUR.beaverTail, { id, kind: KIND.STONE }, 7);
  });
  wake(parts, 'body', [0, 0, -0.5], 2.2, 0.45);
  return buildModel('beaver', 61, parts.specs);
}

/** Swimming (`gait`), towing (`extra` over 0.5 shows the branch), the slap (`feed`: the tail up, then down hard). */
export function poseBeaver(pose: Pose, act: Act): void {
  pose.reset();
  pose.set('head', Math.sin(act.t * 3.1) * 0.03 * act.gait - 0.3 * act.feed, act.look * 0.5, 0);
  // The tail sculls; in the slap it goes up past the back and comes down flat.
  const slap = act.feed;
  pose.set('tail', -Math.sin(Math.min(1, slap * 1.6) * Math.PI) * 1.1 + Math.sin(act.t * 3.1) * 0.12 * act.gait, Math.sin(act.t * 1.55) * 0.1 * act.gait, 0);
  pose.scale('branch', act.extra > 0.5 ? 1 : 0);
  pose.scale('wake', Math.max(0.001, act.gait));
}

// --- The river otter -------------------------------------------------------------------------------------------------

/** The river otter: 1.1 m nose to tail, dark and sleek, a pale throat, a thick tapering tail. Drawn standing on land. */
export function otterModel(): Model {
  const parts = new Parts();
  parts.add('front', null, [0, 0.17, 0], (builder) => {
    const id = nextId();
    oval(builder, [0, 0.17, -0.1], [0.085, 0.085, 0.2], FUR.otter, { id, kind: KIND.PAINT, axis: 2 }, 7);
    oval(builder, [0, 0.14, -0.2], [0.06, 0.05, 0.1], FUR.otterThroat, { id, kind: KIND.PLAIN }, 6);
  });
  parts.add('rear', 'front', [0, 0.17, 0.05], (builder) => {
    oval(builder, [0, 0.18, 0.16], [0.095, 0.092, 0.2], FUR.otterBack, { kind: KIND.PAINT, axis: 2 }, 7);
  });
  parts.add('tail', 'rear', [0, 0.17, 0.33], (builder) => {
    builder.beam([0, 0.17, 0.32], [0, 0.11, 0.74], 0.05, FUR.otterBack, { r2: 0.012, kind: KIND.PAINT, axis: 1 }, 5);
  });
  parts.add('head', 'front', [0, 0.2, -0.27], (builder) => {
    const id = nextId();
    builder.beam([0, 0.18, -0.25], [0, 0.23, -0.35], 0.06, FUR.otter, { id, kind: KIND.PAINT }, 5);
    oval(builder, [0, 0.245, -0.39], [0.058, 0.05, 0.075], FUR.otter, { id, kind: KIND.PAINT, axis: 2 }, 6);
    oval(builder, [0, 0.225, -0.44], [0.04, 0.03, 0.04], FUR.otterThroat, { id, kind: KIND.PLAIN }, 6);
    builder.box(0.03, 0.018, 0.012, PAL.ink, { pos: [0, 0.245, -0.47], id, flat: true, kind: KIND.PLAIN });
    for (const side of [1, -1]) {
      builder.box(0.008, 0.01, 0.01, PAL.ink, { pos: [side * 0.042, 0.265, -0.42], id, flat: true, kind: KIND.PLAIN });
      oval(builder, [side * 0.045, 0.285, -0.36], [0.012, 0.012, 0.008], FUR.otterBack, { id, kind: KIND.PLAIN }, 4);
    }
  });
  for (const [name, parent, x, z] of [['legFR', 'front', 0.055, -0.17], ['legFL', 'front', -0.055, -0.17], ['legRR', 'rear', 0.06, 0.22], ['legRL', 'rear', -0.06, 0.22]] as const) {
    parts.add(name, parent, [x, 0.13, z], (builder) => {
      builder.beam([x, 0.13, z], [x, 0.02, z - 0.01], 0.03, FUR.otterBack, { r2: 0.024, kind: KIND.PLAIN }, 4);
      builder.box(0.045, 0.02, 0.06, FUR.otterBack, { pos: [x, 0.01, z - 0.03], kind: KIND.PLAIN });
    });
  }
  wake(parts, 'front', [0, 0, -0.45], 1.6, 0.4);
  return buildModel('otter', 71, parts.specs);
}

/**
 * Swimming and bounding (`gait`: the back rolls), the dive (`feed`: nose down, back arched), the stare (`lift`:
 * reared up, head turned to whoever comes), sliding (`extra`: flat on its belly, legs back).
 */
export function poseOtter(pose: Pose, act: Act): void {
  pose.reset();
  const roll = Math.sin(act.t * 5.5) * act.gait;
  pose.set('rear', 0.18 * roll + 0.35 * act.feed - 0.2 * act.lift, 0, 0);
  pose.set('tail', -0.25 * roll + 0.3 * act.feed, Math.sin(act.t * 2.8) * 0.25 * act.gait, 0);
  pose.set('head', -0.15 * roll - 0.5 * act.feed + 0.55 * act.lift, act.look, 0);
  const legs = act.extra > 0.5 ? 1.3 : 0;
  pose.set('legFR', -0.7 * roll - legs, 0, 0).set('legFL', -0.7 * roll - legs, 0, 0);
  pose.set('legRR', 0.7 * roll + legs, 0, 0).set('legRL', 0.7 * roll + legs, 0, 0);
  pose.scale('wake', act.extra > 0.5 ? 0.001 : Math.max(0.001, act.gait * (1 - act.lift)));
}

// --- The moose -------------------------------------------------------------------------------------------------------

/**
 * A bull moose at the end of August: 1.9 m at the shoulder, near black, a hump over the shoulders, pale legs, the
 * bell under the throat, the long overhung muzzle, and broad palmed antlers newly out of velvet.
 */
export function mooseModel(): Model {
  const parts = new Parts();
  const body = nextId();
  parts.add('body', null, [0, 1.35, 0], (builder) => {
    oval(builder, [0, 1.35, 0.1], [0.42, 0.47, 1.0], FUR.moose, { id: body, kind: KIND.PAINT, axis: 2 }, 10);
    oval(builder, [0, 1.66, -0.42], [0.3, 0.34, 0.5], FUR.mooseHump, { id: body, rot: [0.25, 0, 0], kind: KIND.PAINT, axis: 2 }, 7);
    oval(builder, [0, 1.34, 0.78], [0.37, 0.42, 0.36], FUR.moose, { id: body, kind: KIND.PAINT, axis: 2 }, 7);
    builder.cone(0.06, 0.14, FUR.mooseHump, { pos: [0, 1.5, 1.13], rot: [Math.PI / 2 + 0.9, 0, 0], id: body, kind: KIND.PLAIN }, 5);
  });
  parts.add('neck', 'body', [0, 1.6, -0.78], (builder) => {
    builder.beam([0, 1.55, -0.72], [0, 1.68, -1.12], 0.27, FUR.mooseHump, { r2: 0.2, kind: KIND.PAINT, axis: 1 }, 8);
  });
  parts.add('head', 'neck', [0, 1.7, -1.12], (builder) => {
    const id = nextId();
    oval(builder, [0, 1.66, -1.3], [0.16, 0.2, 0.3], FUR.moose, { id, rot: [0.5, 0, 0], kind: KIND.PAINT, axis: 2 }, 7);
    oval(builder, [0, 1.52, -1.5], [0.135, 0.16, 0.3], FUR.mooseMuzzle, { id, rot: [0.58, 0, 0], kind: KIND.PAINT, axis: 2 }, 8);
    for (const side of [1, -1]) {
      builder.box(0.03, 0.05, 0.04, PAL.ink, { pos: [side * 0.07, 1.38, -1.68], rot: [0.6, 0, 0], id, flat: true, kind: KIND.PLAIN });
      builder.box(0.012, 0.025, 0.025, PAL.ink, { pos: [side * 0.13, 1.74, -1.3], id, flat: true, kind: KIND.PLAIN });
      oval(builder, [side * 0.2, 1.88, -1.12], [0.05, 0.13, 0.04], FUR.moose, { rot: [0, 0, side * -0.9], kind: KIND.PAINT }, 6);
    }
    // the bell, a flap of hide under the throat
    builder.beam([0, 1.46, -1.2], [0, 1.08, -1.18], 0.06, FUR.mooseHump, { r2: 0.03, scale: [0.5, 1, 1], kind: KIND.PAINT, axis: 1 }, 4);
    // the antlers: a beam out each side to a broad palm, its tines along the far edge
    for (const side of [1, -1] as const) {
      const antler = nextId();
      builder.beam([side * 0.1, 1.86, -1.18], [side * 0.42, 1.93, -1.2], 0.045, FUR.antlerDark, { id: antler, r2: 0.035, kind: KIND.DRIFT }, 5);
      oval(builder, [side * 0.66, 2.04, -1.12], [0.3, 0.035, 0.2], FUR.antler, { id: antler, rot: [0.15, side * 0.2, side * 0.45], kind: KIND.DRIFT, axis: 0 }, 7);
      // the brow palm, forward and low
      oval(builder, [side * 0.42, 1.94, -1.4], [0.09, 0.025, 0.16], FUR.antler, { id: antler, rot: [0.2, side * -0.4, side * 0.2], kind: KIND.DRIFT }, 6);
      for (let tine = 0; tine < 5; tine += 1) {
        const share = tine / 4;
        const root: Triple = [side * (0.5 + share * 0.38), 2.1 + share * 0.18 - share * share * 0.12, -1.28 + share * 0.34];
        builder.cone(0.025, 0.16, FUR.antler, { pos: [root[0] + side * 0.05, root[1] + 0.06, root[2] - 0.02], rot: [-0.25, 0, side * -(0.5 + share * 0.5)], id: antler, kind: KIND.DRIFT }, 4);
      }
    }
  });
  parts.add('drips', 'head', [0, 1.38, -1.62], (builder) => {
    const id = nextId();
    for (let drop = 0; drop < 6; drop += 1) {
      builder.box(0.018, 0.05, 0.018, FUR.water, { pos: [(drop % 3 - 1) * 0.06, 1.3 - (drop % 2) * 0.22 - drop * 0.05, -1.6 + (drop % 2) * 0.05], id, glow: 0.5, flat: true, kind: KIND.PLAIN });
    }
  });
  const legs: [string, Triple, number, number][] = [
    ['FR', [0.24, 1.18, -0.62], 0.62, -0.64], ['FL', [-0.24, 1.18, -0.62], 0.62, -0.64],
    ['RR', [0.25, 1.18, 0.78], 0.58, 0.9], ['RL', [-0.25, 1.18, 0.78], 0.58, 0.9],
  ];
  for (const [suffix, hip, kneeY, kneeZ] of legs) {
    const knee: Triple = [hip[0], kneeY, kneeZ];
    parts.add(`thigh${suffix}`, 'body', hip, (builder) => {
      builder.beam(hip, knee, 0.12, FUR.moose, { r2: 0.07, kind: KIND.PAINT, axis: 1 }, 5);
    });
    parts.add(`shin${suffix}`, `thigh${suffix}`, knee, (builder) => {
      const id = nextId();
      builder.beam(knee, [hip[0], 0.06, hip[2] + (suffix.startsWith('F') ? 0.02 : -0.03)], 0.055, FUR.mooseLegs, { id, r2: 0.042, kind: KIND.PAINT, axis: 1 }, 5);
      builder.cone(0.06, 0.1, PAL.ink, { pos: [hip[0], 0.05, hip[2] + (suffix.startsWith('F') ? 0.0 : -0.05)], rot: [0.3, 0, 0], id, kind: KIND.PLAIN }, 5);
    });
  }
  return buildModel('moose', 81, parts.specs);
}

/**
 * Standing, feeding with the head under (`feed`), lifting it streaming (`extra`: the drips run while it is over
 * 0), walking (`gait`), looking (`look`, `lift`).
 */
export function poseMoose(pose: Pose, act: Act): void {
  pose.reset();
  const down = act.feed;
  pose.set('neck', -1.05 * down + 0.2 * act.lift + Math.sin(act.t * 0.7) * 0.03, act.look * 0.35, 0);
  pose.set('head', -0.55 * down - 0.15 * act.lift, act.look * 0.45, Math.sin(act.t * 0.45) * 0.04);
  // The gait: a walk, diagonal pairs a half beat apart.
  const phase = act.t * 3.4;
  for (const [suffix, offset] of [['FR', 0], ['RL', 0.5], ['FL', 1], ['RR', 1.5]] as const) {
    const swing = Math.sin(phase + offset * Math.PI) * 0.32 * act.gait;
    const lift = Math.max(0, Math.cos(phase + offset * Math.PI)) * 0.55 * act.gait;
    const front = suffix.startsWith('F');
    pose.set(`thigh${suffix}`, swing, 0, 0);
    pose.set(`shin${suffix}`, front ? -lift : lift, 0, 0);
  }
  // Drops run off the muzzle for a few seconds after the head comes up: they fall and start again.
  const drip = act.extra;
  pose.scale('drips', drip > 0.01 ? 1 : 0);
  pose.move('drips', 0, -((act.t * 1.9) % 1) * 0.5 * drip, 0);
}
