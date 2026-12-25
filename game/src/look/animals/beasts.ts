/**
 * Two of the three beasts of the first eight (LORE.md, section 6): the beaver and the river otter (the moose, painted,
 * is `moose.ts`). True size, in the animal's frame (metres, facing -z): the beaver's origin is the waterline it swims
 * at, the otter's the ground under its feet.
 */
import { Vector3 } from 'three';
import { nextId, THIN } from '../b2/geo.js';
import { KIND } from '../b2/detail.js';
import { PAL } from '../b2/palette.js';
import { WILD } from '../world/wilds.ts';
import { lope } from './otter-run.ts';
import { dry } from './ripples.ts';
import { Parts, buildModel, oval, smooth } from './rig.ts';
import type { Act, Model, Pose, Triple } from './rig.ts';
import { emitGrid, gridNormals, PAINTED, rgb, scaleRgb } from './sculpt.ts';
import { FUR } from './tones.ts';

/** A V of white water spreading behind a swimmer's nose, on the waterline: two strokes, never outlined. */
export function wake(parts: Parts, parent: string, nose: Triple, length: number, spread: number): void {
  parts.add('wake', parent, [nose[0], 0, nose[2]], (builder) => {
    // The otter rides lower than its land-based origin. Trace a crest
    // just behind the tail and taper the foam into shorter ripples.
    const water = .203;
    const crests = [[.757, .866, .012], [.884, .947, .009], [.961, 1, .005]];
    for (const side of [-1, 1]) {
      for (const [from, to, width] of crests) {
        const crest = Array.from({ length: 5 }, (_, i) => {
          const t = from + (to - from) * i / 4;
          const bow = .128;
          const x = bow + (spread - bow) * Math.sqrt(t) + .012 * Math.sin(19*t + side);
          const half = .0004 + width * Math.sin(Math.PI*i/4);
          return [-half,half].map(dx => new Vector3(nose[0] + side*x + dx, water, nose[2] + t*length));
        });
        builder.grid(crest, () => FUR.water, () => THIN, { kind: KIND.PLAIN });
      }
    }
  });
}

// --- The beaver ------------------------------------------------------------------------------------------------------

/** The bow wave begins behind the cheek. Break the two curved arms
 * into progressively shorter brush strokes as they pass the haunch. */
export function beaverWake(parts: Parts): void {
  parts.add('wake', 'body', [0, 0, -.5], builder => {
    const foam = rgb('#e6f2f0');
    const crests = [[.15, .49, .011], [.52, .95, .02], [.994, 1.28, .018], [1.33, 1.51, .011]];
    for (const side of [-1, 1]) {
      for (const [from, to, width] of crests) {
        const crest = Array.from({ length: 5 }, (_, i) => {
          const s = i / 4;
          const along = from + (to - from) * s;
          const x = .087 + .268 * along + .018 * Math.sin(10 * along + .71 * side);
          const half = .0004 + width * Math.sin(Math.PI * s);
          return [-half, half].map(dx => new Vector3(side * x + dx, .012, along - .5));
        });
        const colour = crest.map((row, i) => row.map((_, edge) =>
          scaleRgb(foam, .64 + .25 * Math.sin(Math.PI * i / 4) + .11 * edge)));
        const uv = crest.map(row => row.map(({ x, z }): [number, number] => [x, z]));
        emitGrid(builder, crest, gridNormals(crest, false), colour, uv, THIN, PAINTED.BEAVER_WAKE, .36);
      }
    }
  });
}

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
  beaverWake(parts);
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
  dry(pose);
  // Hold the blade near vertical for a beat before the fast downstroke.
  const slap = smooth(.025, .36, act.feed) - smooth(.425, .61, act.feed);
  pose.scale('branch', act.extra > 0.5 ? 1 : 0);
  if (pose.model.partNames.includes('jaw')) pose.set('jaw', act.extra > .5 ? -.224 : 0);
  const land = act.lift;
  const jointed = pose.model.partNames.includes('pawhind1');
  // At rest the toes and paddle settle on the same plane. In the
  // shallows the paddle flattens out, then sculls just below the water.
  const swim = (1 - land) * (act.feed > 0 || act.extra > .5 ? 1 : act.gait);
  const stand = 1 - swim;
  const stroke = Math.sin(act.t * 3.1);
  // Sink the haunch while keeping the nose high. The crest stays level
  // and the poplar can float independently about the bite point.
  const trim = jointed ? swim * (.177 + .009 * stroke) : 0;
  const depth = jointed ? swim * .102 : 0;
  const still = stand * (1 - act.gait);
  // Keep the nostrils clear until the blade begins its downstroke.
  // The head tucks under just as the wake fans out.
  const tuck = smooth(.47, .72, act.feed);
  const listen = smooth(.08, .31, act.feed) * (1 - tuck);
  const nod = .012 * stroke * act.gait - .30 * tuck + .16 * trim - .128 * still + .12 * listen;
  // Look across the water on a slow beat between strokes. The jaw
  // brings the cut end around while the leafy tip lags in the water.
  const sweep = swim * act.gait * (.154 * act.extra + .267 * Math.sin(.85 * act.t));
  const glance = -.226 * still - .15 * land * Math.sin(act.t * 1.4) + sweep;
  const neck = Math.sin(act.t * 2.2) * .008 * stand;
  pose.set('body', trim).move('body', 0, -depth, 0);
  pose.set('head', nod + neck, act.look * .5 + glance + .22 * listen, -.04 * still);
  // The 85 cm switch pivots at the incisors. Compensate for the
  // moving bite and the lift of the outboard tip during a turn.
  const tipPitch = jointed ? .033 + .012 * stroke + .095 * sweep + .06 * listen : 0;
  pose.set('branch', (tipPitch - trim - nod) * swim, -.119 * listen - .34 * sweep + .077 * act.gait);
  pose.set('wake', -trim).move('wake', 0, depth - .5 * Math.sin(trim), 0)
    .scale('wake', act.gait * (1 - land));
  const step = Math.sin(act.t * 14) * act.gait;
  const rock = .064 * step;
  const pitch = .038 * Math.cos(act.t * 28) * act.gait;
  const ground = -.164 - .019 * step * step;
  const drag = jointed ? .38 - pitch * 1.82 + .044 * step * step + .005 * still : .36;
  const blade = jointed ? -.244 + .046 * stroke + .048 * Math.sin(act.t * 1.55) : .095 + .035 * stroke;
  pose.set('tail', drag * stand + blade * swim - 1.45 * slap,
    .115 * Math.sin(act.t * 1.55) * swim + .14 * land * step + .22 * still, -.94 * slap);
  for (const side of [-1, 1]) {
    const beat = Math.sin(act.t * 6.2 + side * 1.25);
    for (const hind of [false, true]) {
      const joint = (hind ? 'hind' : 'fore') + side;
      const phase = (hind ? 1 : -1) * side;
      // On the lodge trail, each planted paw travels back relative
      // to the chest. Ease the turnover at the end of each half-cycle.
      const reach = phase * Math.asin(.986 * step);
      // At rest the hip comes forward a little, and the wrists
      // settle under the chest with one hand ahead of the other.
      const settle = jointed ? still * (hind ? .215 : .128 + .097 * side) : 0;
      const swing = -.41 * reach * land + settle;
      // Trail the little hands under the chest. On the return stroke
      // the hind foot folds edge-on, spreading its web for the kick.
      const kick = hind ? -1.03 + .17 * beat : -.97 + .035 * beat;
      pose.set(joint, swing + kick * swim, hind ? .325 * side * swim : 0, hind ? 0 : side * .21 * swim);
      if (!jointed) continue;
      // Cancel the shoulder swing at the wrist so the sole lands flat.
      // The lodge run rocks the body on the opposite pair of planted paws.
      // In shallow water blend the walking stroke into a trailing web.
      const paddle = hind ? -1.61 - .18 * beat : -1.48;
      pose.set('paw' + joint, (-swing + .29 - pitch) * stand + paddle * swim, 0,
        -rock * land + (hind ? side * .31 * (1 + beat) * swim : 0));
      const hip = 3 * pose.index(joint);
      const paw = 3 * pose.index('paw' + joint);
      const pivots = pose.model.pivots;
      const dy = pivots[paw + 1] - pivots[hip + 1];
      const dz = pivots[paw + 2] - pivots[hip + 2];
      const travel = reach * (1.174 / 14);
      const z = pivots[paw + 2] + travel;
      const stride = travel - dy * Math.sin(swing) - dz * (Math.cos(swing) - 1);
      const y = pivots[hip + 1] + dy * Math.cos(swing) - dz * Math.sin(swing);
      const lift = .041 * act.gait * Math.max(0, -phase * Math.cos(act.t * 14));
      const sole = ground + .024 - pivots[paw] * rock + z * pitch + lift;
      pose.move(joint, 0, stand * (sole - y) + (hind ? .009 : 0) * swim, stride * land);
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
 * reared up, head turned to whoever comes), dozing (`extra`: cheek lowered over its paws), running ashore (`lope`).
 * Getting up, and going in, it passes from one of these to the next by degrees.
 */
export function poseOtter(pose: Pose, act: Act): void {
  const { extra: dozing, lope: ashore } = act;
  pose.reset();
  dry(pose);
  swim(pose, act);
  if (ashore) {
    pose.over((1 - act.gait) * (1 - act.feed), () => {
      const nose = lope(pose, ashore);
      // It runs with its eyes level, and looks where it is going as it wheels round.
      pose.set('head', 0.05 - 0.8 * nose + 0.2 * act.lift, act.look, -0.187 * act.look).scale('wake', 0.001);
    });
  }
  if (dozing > 0) pose.over(dozing, () => doze(pose, act));
  if (ashore && pose.model.partNames.includes('pawlegRR')) {
    // Getting up, it turns its hind paws over before it draws the legs in under it.
    const half = 4 * dozing * (1 - dozing);
    for (const side of ['R', 'L']) pose.bend('legR' + side, -0.62 * half, 0.014 * half).bend('pawlegR' + side, 1.4 * half);
  }
  // A brief blink between strokes, a longer droop on the warm rock.
  if (pose.model.partNames.includes('upperLid')) {
    const blink = smooth(0.994, 0.999, Math.cos(1.73 * act.t + 2 + 0.51 * Math.sin(0.63 * act.t)));
    const drowsy = dozing * smooth(0.35, 0.86, Math.cos(1.07 * act.t)) * (1 - act.lift);
    const shut = Math.max(blink, drowsy);
    pose.move('lowerLid', 0, 0.0215 * shut, 0.019 * shut);
    pose.move('upperLid', 0, -0.0265 * shut, -0.0095 * shut);
  }
}

function doze(pose: Pose, act: Act): void {
  // On rock the hind pair stretch out behind the hips while the
  // forearms fold forwards. Leave space for the cheek over one paw.
  const breath = Math.sin(act.t * 2.7);
  const perk = act.lift;
  const lift = smooth(0.04, 0.64, perk);
  pose.set(
    'head',
    -0.17 + 0.21 * lift + 0.013 * breath,
    act.look * (0.34 + 0.66 * lift),
    -0.206 * (1 - lift) - 0.23 * act.look,
  );
  pose.move('head', 0.028 * (1 - lift), -0.147 + 0.146 * lift + 0.002 * breath, -0.008 - 0.005 * lift);
  pose.set('rear', -0.039 * perk, -0.13 * act.look);
  pose.set('tail', -0.26, 0.18 * Math.sin(act.t * 0.79));
  if (pose.model.partNames.includes('tailTip')) {
    pose.set('tailTip', 0.23, 0.18 * Math.sin(act.t * 1.17 - 0.82));
  }
  for (const side of ['R', 'L']) {
    const sign = side === 'R' ? 1 : -1;
    // Preserve the stagger of the ankles in the drawing as each
    // paw rotates flat, instead of lifting the leading pair.
    const fore = 0.935 + sign * 0.16;
    pose.set('legF' + side, fore, 0.039 * sign);
    pose.set('legR' + side, -1.118, 0.214 * sign);
    if (pose.model.partNames.includes('pawlegR' + side)) {
      pose.move('legF' + side, (-0.031 + 0.042 * lift) * sign, 0.013, -0.024 * (1 - lift));
      pose.move('legR' + side, 0, -0.026 + 0.021 * sign, 0);
      pose.set('pawlegF' + side, -fore, -0.071 * sign);
      pose.set('pawlegR' + side, -1.89, 0.12 * sign);
    }
  }
  pose.scale('wake', 0.001);
}

function swim(pose: Pose, act: Act): void {
  const roll = Math.sin(act.t * 5.5) * act.gait;
  pose.set('rear', 0.18 * roll + 0.35 * act.feed - 0.2 * act.lift, 0, 0);
  pose.set('tail', -0.25 * roll + 0.3 * act.feed, Math.sin(act.t * 2.8) * 0.25 * act.gait, 0);
  if (pose.model.partNames.includes('tailTip')) {
    pose.set('tailTip', -0.12 * roll, 0.17 * Math.sin(act.t * 2.8 - 1.1) * act.gait);
  }
  // Their chins clear the water, with individual glances between strokes.
  const glance = act.gait * (1 - act.feed) * (0.114 * Math.sin(0.91 * act.t) - 0.075);
  pose.set(
    'head',
    -0.15 * roll - 0.5 * act.feed + 0.25 * act.lift + glance,
    act.look,
    0.37 * glance - 0.187 * act.look,
  );
  // The hind feet stream aft. Open one web at a time on the power
  // stroke, then turn it edge-on against the water for the recovery.
  const glide = act.gait;
  for (const side of ['R', 'L']) {
    const sign = side === 'R' ? 1 : -1;
    const kick = sign * Math.sin(act.t * 8.3) * act.gait;
    pose.set('legF' + side, -0.12 * roll - 0.91 * glide, 0.21 * sign * glide);
    pose.set('legR' + side, -0.14 * roll - 0.99 * glide + 0.14 * kick, 0.17 * sign * glide);
    if (pose.model.partNames.includes('pawlegR' + side)) {
      pose.move('legR' + side, 0, -0.047 * glide, 0);
      pose.move('legF' + side, 0, -0.011 * glide, 0);
      pose.set('pawlegR' + side, -1.88 * glide - 0.17 * kick, 0.05 * sign, 0.46 * kick);
      pose.set('pawlegF' + side, -1.17 * glide, 0.25 * sign * glide);
    }
  }
  // The wake lies on the lake: it is gone before the back tips over into a dive.
  pose.scale('wake', Math.max(0.001, act.gait * (1 - act.lift) * (1 - smooth(0, 0.2, act.feed))));
}
