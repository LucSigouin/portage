/**
 * Two of the three beasts of the first eight (LORE.md, section 6): the beaver and the river otter (the moose, painted,
 * is `moose.ts`). True size, in the animal's frame (metres, facing -z): the beaver's origin is the waterline it swims
 * at, the otter's the ground under its feet.
 */
import { nextId } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { WILD } from '../world/wilds.ts';
import { Parts, buildModel, oval } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { FUR } from './tones.ts';

/** A V of white water spreading behind a swimmer's nose, on the waterline: two strokes, never outlined. */
export function wake(parts: Parts, parent: string, nose: Triple, length: number, spread: number): void {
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
  for (const s of [-1, 1]) {
    for (const name of ['fore', 'hind']) {
      const p: Triple = [-s * .114, -.09, name === 'fore' ? -.154 : .213];
      parts.add(name + s, 'body', [p[0], 0, p[2]], (builder) => {
        oval(builder, p, [.054, .084, .092], FUR.beaverDark, { kind: KIND.PLAIN }, 4);
      });
    }
  }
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
  const land = act.lift;
  pose.scale('wake', act.gait * (1 - land));
  if (land > 0) {
    const step = Math.sin(act.t * 14);
    pose.set('tail', .36 * land, .19 * land * step);
    for (const s of [-1, 1]) {
      const reach = .59 * land * s * step;
      const lift = Math.cos(act.t * 14) * s;
      pose.set('fore' + s, -reach).move('fore' + s, 0, land * (-.025 + .043 * Math.max(0, lift)), 0);
      pose.set('hind' + s, reach).move('hind' + s, 0, land * (-.022 + .043 * Math.max(0, -lift)), 0);
    }
  }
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
  const sweep = act.extra * Math.sin(act.t * 1.86) * .48;
  pose.set('tail', -0.25 * roll + 0.3 * act.feed, Math.sin(act.t * 2.8) * 0.25 * act.gait + sweep, 0);
  pose.set('head', -0.15 * roll - 0.5 * act.feed + 0.55 * act.lift, act.look, 0);
  const legs = act.extra > 0.5 ? 1.3 : 0;
  pose.set('legFR', -0.7 * roll - legs, 0, 0).set('legFL', -0.7 * roll - legs, 0, 0);
  pose.set('legRR', 0.7 * roll + legs, 0, 0).set('legRL', 0.7 * roll + legs, 0, 0);
  pose.scale('wake', act.extra > 0.5 ? 0.001 : Math.max(0.001, act.gait * (1 - act.lift)));
}
