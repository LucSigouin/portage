/** Branch tips in their own little ink atlas. These are the strokes on a
 * folded three-dimensional bough. The bough's pigment still comes from
 * the tree, so the same wash survives a change in light or season. */
import * as THREE from 'three';
import { KIND } from '../b2/detail.js';
import type { MaterialKind } from '../b2/detail.js';
import { canopyMaterial, inkMaterial, landmarkBoughMaterial, paintedCanopyMaterial } from '../b2/palette.js';
import { nodeMaterial } from '../world/spent.ts';
import type { Builder } from '../b2/geo.js';
import { seededRandom } from '../scatter.ts';

const tile = 384;
type Pen = CanvasRenderingContext2D;
type Roll = () => number;

function stroke(p: Pen, colour: string, w: number, x: number, y: number, u: number, v: number): void {
  p.beginPath();
  p.moveTo(x, y);
  p.lineTo(u, v);
  p.lineWidth = w;
  p.strokeStyle = colour;
  p.stroke();
}

/** A needle is a sliver, broad where it leaves the shoot and sharp at its tip. It bends as it goes, by `sweep`. */
function sliver(p: Pen, x: number, y: number, a: number, to: number, w: number, tone: string, from = 0, sweep = 0): void {
  const u = Math.sin(a), v = Math.cos(a), x0 = x + u * from, y0 = y + v * from, long = to - from;
  const tipX = x0 + long * Math.sin(a + sweep), tipY = y0 + long * Math.cos(a + sweep), midX = x0 + .55 * long * u, midY = y0 + .55 * long * v;
  p.beginPath();
  p.moveTo(x0 - v * w * .7, y0 + u * w * .7);
  p.quadraticCurveTo(midX - v * w * 1.5, midY + u * w * 1.5, tipX, tipY);
  p.quadraticCurveTo(midX + v * w * 1.5, midY - u * w * 1.5, x0 + v * w * .7, y0 - u * w * .7);
  p.closePath();
  p.fillStyle = tone;
  p.fill();
}

// Shade, body, light, sun and the pale edge of a new shoot.
const inks = ['#162a35', '#3b5355', '#749288', '#c3cb82', '#ffefaa'];

/** A shoot of a pine: where it leaves the wood, which way it runs, how long it is and how long its needles are, how sunny it is, and how far it bends on its way. */
type Shoot = readonly [x: number, y: number, heading: number, long: number, reach: number, light: number, bow: number];
/**
 * A pine holds its needles in brushes round the ends of its twigs, and a spray is a bent twig with many short brushes on it, each
 * turned its own way. The first cell is a whole forked spray. The second holds four small ones, one to a quarter (`tuft` in
 * art/nature.js reads the quarters as cells 8 to 11).
 */
const PINE_CELLS = [3, 4] as const;
/**
 * The brushes of a spray, those that lie behind first, and the bend of the twig that carries them. The tips have to stay inside the
 * card (`bunch`), or it cuts them off square.
 */
const PINE_SPRAYS: readonly (readonly { twig: readonly [x: number, y: number, long: number, bow: number]; shoots: readonly Shoot[] }[])[] = [
  [{ twig: [192, 0, 250, .16], shoots: [
    [190, 14, -1.2, 92, 72, 0, .74], [194, 40, 1.14, 88, 72, .2, -.6], [188, 122, -1.02, 96, 74, .1, .56], [200, 116, .86, 108, 74, .5, -.34],
    [196, 188, -.7, 88, 70, .3, .46], [208, 204, .5, 88, 70, .55, .2], [200, 200, -.08, 102, 74, .4, -.3],
  ] }],
  [
    { twig: [96, 0, 74, .24], shoots: [[95, 7, -1.02, 44, 62, 0, .74], [98, 26, .92, 42, 62, .3, -.62], [99, 34, -.06, 74, 66, .5, .34]] },
    { twig: [288, 0, 80, -.3], shoots: [[287, 8, 1.06, 48, 60, .1, -.6], [284, 40, -.8, 44, 62, .1, .3], [281, 46, .16, 66, 64, .55, -.5]] },
    { twig: [96, 192, 70, -.2], shoots: [[95, 199, .98, 38, 55, .1, .1], [94, 209, -.96, 42, 62, .1, .7], [93, 226, .34, 52, 62, .5, -.7], [92, 236, -.36, 50, 60, .4, .3]] },
    { twig: [288, 192, 78, .3], shoots: [[288, 200, -1.1, 46, 62, 0, .8], [291, 226, .8, 48, 62, .4, -.3], [294, 230, -.22, 64, 64, .45, .5]] },
  ],
];

/** Paint a pine cell. From some way off single needles are too fine to see, so the `bold` one has half as many bundles, each a broad stroke with one light in it. */
function brushes(p: Pen, r: Roll, cell: number, bold = false): void {
  const needle = (x: number, y: number, a: number, to: number, w: number, tone: string, from = 0, sweep = 0) => sliver(p, x, y, a, to, w, tone, from, sweep);
  const small = cell === 4, dusk = '#1b3039';
  const way = (x: number, y: number, heading: number, long: number, bow: number) => {
    // A bent line, near enough: each piece of it runs on a little further round.
    const steps = 10, xs = [x], ys = [y];
    for (let k = 0; k < steps; k++) { const h = heading + bow * (k + .5) / steps; xs.push(xs[k]! + long / steps * Math.sin(h)); ys.push(ys[k]! + long / steps * Math.cos(h)); }
    return (t: number) => { const k = Math.min(steps - 1, Math.floor(t * steps)), f = t * steps - k; return [xs[k]! + f * (xs[k + 1]! - xs[k]!), ys[k]! + f * (ys[k + 1]! - ys[k]!), heading + bow * t] as const; };
  };
  const wire = (on: ReturnType<typeof way>, colour: string, w: number, from: number, to: number, taper: number) => {
    for (let k = 0; k < 6; k++) { const [x, y] = on(from + (to - from) * k / 6), [u, v] = on(from + (to - from) * (k + 1) / 6); stroke(p, colour, w * (1 - taper * k / 6), x, y, u, v); }
  };
  const shoot = ([x, y, heading, long, reach, light, bow]: Shoot, wood: number) => {
    const on = way(x, y, heading, long, bow), step = (small ? 6 : 6.6) * (bold ? 1.8 : 1), count = Math.max(4, Math.round(.84 * long / step));
    // Where a bundle sits on the shoot, how far it turns off it, how long it is and how it bends: wide at the foot, closing in
    // towards the tip. The foot of the shoot is bare wood. Young needles stand among old ones, so no two neighbours are as long.
    const bundles = Array.from({ length: count }, (_, i) => {
      const t = .16 + .84 * (i + .2 + .6 * r()) / count, side = i % 2 ? 1 : -1, off = 1.08 - .6 * t + .24 * (r() - .5), [bx, by, h] = on(t);
      return { x: bx, y: by, a: h + side * off, long: reach * (i % 5 === 2 ? .56 + .2 * r() : i % 7 === 3 ? 1.06 + .16 * r() : .76 + .3 * r()) * (.84 + .3 * Math.sin(2.6 * t)), sweep: -side * off * (.16 + .26 * r()), side, t };
    });
    // The end is a tuft, not a fan: its bundles leave the last stretch one after the other, and they lean to one side.
    const lean = .3 * Math.sign(bow) * r();
    for (const [n, k] of (bold ? [1, -1, 0] : [2, -2, 1, -1, 0]).entries()) {
      const t = .82 + .045 * n, off = k * (bold ? .38 : .23) + lean + .16 * (r() - .5), [bx, by, h] = on(t);
      bundles.push({ x: bx, y: by, a: h + off, long: reach * (.68 + .36 * r() + .12 * (k ? 0 : 1)), sweep: -.35 * off + .3 * (r() - .5), side: Math.sign(k), t: 1 });
    }
    // One dark heart runs along the shoot and out under every bundle, so a brush stands clear of the one behind it.
    wire(on, dusk, reach * .3, .3, .84, .5);
    for (const one of bundles) needle(one.x, one.y, one.a, one.long * (bold ? 1.12 : 1.05), bold ? 5.8 : 3.6, dusk, 0, one.sweep);
    wire(on, '#2b2c2c', wood * 1.7, 0, .9, .4);
    wire(on, '#7a5a42', wood, 0, .86, .4);
    // The side that lies towards the sky is the one that looks up the page and to the right, whatever way the shoot runs.
    for (const one of bundles) {
      const sun = light + .3 * Math.sin(one.a) + .16 * one.t;
      if (bold) {
        needle(one.x, one.y, one.a, one.long * 1.04, 3.5, sun < .1 ? inks[1]! : inks[2]!, 4, one.sweep);
        if (r() < .3 + .7 * sun) needle(one.x + .3 * one.long * Math.sin(one.a), one.y + .3 * one.long * Math.cos(one.a), one.a + .5 * one.sweep, one.long * .7, 2.6, inks[3]!, 0, .5 * one.sweep);
        continue;
      }
      for (const k of [-1.2, 1.1, 0]) needle(one.x, one.y, one.a + k * .066 + .05 * (r() - .5), one.long * (.72 + .3 * r()), 1.5, r() < .6 - .5 * sun ? inks[1]! : inks[2]!, 4, one.sweep * (.8 + .4 * r()));
      const outer = (chance: number, from: number, w: number, tone: string, k: number) => {
        if (r() < chance) needle(one.x + from * one.long * Math.sin(one.a), one.y + from * one.long * Math.cos(one.a), one.a + .6 * from * one.sweep + k * one.side, one.long * (.9 - from) * (.8 + .2 * r()), w, tone, 0, .7 * one.sweep);
      };
      outer(.3 + .7 * sun, .26 + .16 * r(), 1.5, inks[3]!, -.03);
      outer(.6 * sun, .4 + .2 * r(), 1.15, '#e2dfa2', .03);
    }
  };
  for (const { twig: [x, y, long, bow], shoots } of PINE_SPRAYS[cell - 3]!) {
    const on = way(x, y, -.4 * bow, long, bow), wood = small ? 2 : 3.6;
    wire(on, '#2b2c2c', 1.7 * wood, 0, 1, .4);
    wire(on, '#7a5a42', wood, 0, 1, .4);
    // The leading shoot is the last, so it lies over the feet of all the others.
    for (const one of shoots) shoot(one, .8 * wood);
  }
}

/** The sprays of a spruce: how many side shoots a side, how long the longest is, where along the twig it stands, and how far the shoots spread at the foot and at the end. */
const SPRUCE_SPRAYS: readonly (readonly [shoots: number, longest: number, at: number, foot: number, end: number])[] = [
  [7, 158, .3, 1.1, .46], [6, 166, .24, 1, .4], [7, 150, .42, 1.16, .5],
];

function needles(p: Pen, r: Roll, cell: number): void {
  const [shoots, longest, at, foot, end] = SPRUCE_SPRAYS[cell]!;
  // A shoot bends as it runs (`bow`, in radians from its foot to its tip). Its needles stand all round it, lean forward and close
  // to a point. Those underneath lie in the dusk, those on the side of the sky take the light on their outer half.
  const shoot = (x: number, y: number, a: number, long: number, wide: number, tone: number, bow: number, forks = 0) => {
    const steps = 12, xs = [x], ys = [y];
    for (let k = 0; k < steps; k++) {
      const h = a + bow * (k + .5) / steps;
      xs.push(xs[k]! + long / steps * Math.sin(h)); ys.push(ys[k]! + long / steps * Math.cos(h));
    }
    const on = (t: number) => { const k = Math.min(steps - 1, Math.floor(t * steps)), f = t * steps - k; return [xs[k]! + f * (xs[k + 1]! - xs[k]!), ys[k]! + f * (ys[k + 1]! - ys[k]!), a + bow * t] as const; };
    const line = (colour: string, w: number, to: number, taper: number) => {
      for (let k = 0; k < Math.round(to * steps); k++) stroke(p, colour, w * (1 - taper * k / steps), xs[k]!, ys[k]!, xs[k + 1]!, ys[k + 1]!);
    };
    // The twiglets of a long shoot leave it first, so that it lies over their feet.
    for (let k = 0; k < forks; k++) {
      const t = .3 + .24 * k + .08 * r(), [fx, fy, h] = on(t), side = (k + forks + Math.round(long)) % 2 ? 1 : -1;
      shoot(fx, fy, h + side * (.62 + .2 * r()), long * (.4 - .07 * k) * (.85 + .3 * r()), wide * .86, tone - .25, -side * .4);
    }
    const up = Math.sin(a) > 0 ? 1 : -1;
    const comb = (count: number, w: number, reach: number, spread: number, colour: (t: number, side: number) => string | null, from = 0, inner = 0) => {
      for (let i = 0; i < count; i++) {
        const t = from + (1 - from) * (i + .8 * r()) / count, side = i % 2 ? 1 : -1, tint = colour(t, side), [nx, ny, h] = on(.93 * t);
        const off = side * (.98 - .62 * t) * spread * (.7 + .5 * r());
        const size = wide * reach * (.62 + 1.25 * t * (1 - t) * (1.6 - t)) * (i % 5 === 2 ? .6 + .2 * r() : .84 + .4 * r());
        if (tint) sliver(p, nx, ny, h + off, size, w * (1.1 - .3 * t), tint, inner * size, -off * (.2 + .3 * r()));
      }
    };
    const count = Math.round(long / 2.7), ink = (level: number) => inks[Math.max(1, Math.min(4, Math.round(level)))]!;
    line(inks[0]!, 11, .92, .62);
    comb(count, 2.5, 1.12, 1.06, () => inks[0]!);
    line('#5d4c3c', 3, .5, .4);
    comb(Math.round(count * 1.15), 1.55, 1.02, 1, (t, side) => ink(tone + (side === up ? .5 : -.45) + .8 * t + .7 * (r() - .5)));
    // Needles that point at you hide the wood towards the end of the shoot.
    comb(Math.round(count * .5), 1.4, .8, .42, t => ink(tone + .15 + 1.1 * t + .8 * (r() - .5)), .22);
    comb(Math.round(count * .7), 1.35, 1, .95, (t, side) => side === up || r() < .4 * t + .15 ? ink(tone + 1.4 + 1.2 * t + .6 * (r() - .5)) : null, .12, .3);
  };
  // The shade between the shoots, close to the twig. The pen would ring every gap there.
  for (let i = 0; i < 150; i++) {
    const t = r(), side = i % 2 ? 1 : -1, x = 192 + side * 34 * r() * Math.sin(Math.PI * t), y = 34 + 272 * t;
    const a = side * (.4 + .7 * r()), long = 18 + 18 * r();
    stroke(p, inks[r() < .6 ? 0 : 1]!, 5, x, y, x + long * Math.sin(a), y + long * Math.cos(a));
  }
  const total = 2 * shoots;
  const grown = (t: number) => t < at ? .62 + .38 * t / at : 1 - .62 * ((t - at) / (1 - at)) ** 1.15;
  // Behind the others hang a few shoots in full shade. They fill the gaps with depth.
  for (let i = 0; i < shoots; i++) {
    const t = (i + .3 + .5 * r()) / shoots, side = (i + cell) % 2 ? 1 : -1;
    shoot(192, 30 + 270 * t, side * (.72 * foot + (.5 * end - .72 * foot) * t), longest * grown(t) * (.42 + .24 * r()), 15, -.5 + .4 * t, -side * .3);
  }
  stroke(p, '#364348', 9, 192, 2, 192, 322);
  stroke(p, '#987c56', 4, 191, 2, 191, 322);
  for (let i = 0; i < total; i++) {
    const t = (i + .5 * r()) / total, side = i % 2 ? 1 : -1, y = 22 + 290 * t;
    const a = side * (foot + .1 + (end - foot) * t) * (.88 + .26 * r()), long = longest * grown(t) * (.68 + .54 * r());
    shoot(192, y, a, long, 15.5 - 1.5 * t, .4 + 1.1 * t + (side > 0 ? .3 : 0), -side * (.2 + .34 * r()) * (1 - .4 * t), long > 105 ? 2 : long > 72 ? 1 : 0);
  }
  shoot(192, 262, (r() - .5) * .16, 98, 17, 1.5, .24 * (r() - .5));
}

/** A hanging twig: where it leaves the wood, where it bends, where it ends, how many leaves it carries and how sunny it is. */
type Twig = readonly [x: number, y: number, bendX: number, bendY: number, endX: number, endY: number, count: number, light: number];
/**
 * A birch weeps. Its twigs hang and fork, and the leaves stand in turn down either side, so the edge is leaves and sky.
 * The first two cells are whole sprays. The last holds four small bunches, one to a quarter: most of what you see of a
 * birch is these, laid over one another (`bunch` reads the quarters as cells 8 to 11).
 */
const LEAF_TWIGS: readonly (readonly Twig[])[] = [
  [
    [192, 26, 130, 30, 84, 96, 6, .2], [194, 44, 262, 50, 306, 112, 7, .7], [190, 88, 128, 104, 62, 190, 8, -.1],
    [194, 112, 258, 122, 322, 206, 8, .5], [190, 150, 158, 200, 116, 290, 8, -.4], [196, 160, 246, 204, 262, 304, 8, .2],
    [192, 130, 200, 230, 188, 336, 9, -.2], [192, 60, 176, 110, 186, 168, 6, .4], [196, 90, 232, 140, 226, 212, 6, .5],
  ],
  [
    [192, 22, 250, 26, 296, 84, 6, .6], [190, 48, 126, 46, 70, 126, 7, .1], [194, 84, 260, 98, 330, 166, 7, .5],
    [190, 104, 120, 130, 84, 236, 8, -.2], [194, 146, 256, 176, 300, 270, 8, .2], [190, 150, 176, 230, 146, 326, 9, -.4],
    [194, 170, 226, 240, 228, 330, 8, 0], [190, 66, 160, 120, 150, 186, 6, .2], [194, 60, 226, 100, 224, 176, 6, .6],
  ],
  [
    [96, 14, 60, 22, 36, 78, 5, .1], [98, 18, 142, 26, 160, 84, 5, .7], [96, 40, 70, 84, 60, 150, 6, -.3], [97, 44, 116, 92, 124, 158, 6, .3], [96, 24, 98, 60, 92, 112, 5, .4],
    [288, 12, 254, 34, 236, 96, 5, 0], [289, 24, 316, 50, 328, 112, 5, .6], [288, 46, 280, 104, 268, 164, 6, -.3], [289, 40, 306, 100, 300, 168, 6, .2],
    [96, 206, 52, 214, 28, 262, 5, .2], [97, 212, 134, 220, 164, 258, 5, .6], [96, 222, 82, 262, 76, 326, 6, -.2], [97, 226, 122, 270, 132, 334, 6, .3], [96, 214, 104, 246, 102, 290, 4, .5],
    [288, 208, 320, 214, 352, 266, 5, .6], [288, 214, 258, 230, 236, 290, 6, 0], [289, 228, 306, 272, 308, 342, 7, .1], [288, 222, 280, 260, 272, 322, 5, -.3],
  ],
];

function leaves(p: Pen, r: Roll, cell: number): void {
  // Deep shade, shade, body, light and sun. The bough's own pigment lies under these, so they carry the light and little colour.
  const tones = ['#7c4520', '#b87431', '#e0a546', '#f8d064', '#fff4b0'];
  const rims = ['#5d3118', '#86501f', '#b27a2e', '#d3a146', '#e2be6a'];
  // Each small leaf grows on its own stalk, one half folded out of the sun, a pale stroke along the other.
  const leaf = (x: number, y: number, a: number, l: number, light: number) => {
    const w = l * (.36 + r() * .13);
    p.save();
    p.translate(x, y);
    p.rotate(a);
    stroke(p, '#4b2a1b', 2, 0, -.14*l, 0, .3*l);
    p.beginPath();
    p.moveTo(0, .13*l);
    // A little heart with a pointed tip. Highlight the sunward fold
    // and leave the opposite half in the shade of the next leaf.
    p.bezierCurveTo(-.75*w, .1*l, -1.07*w, .44*l, -.73*w, .58*l);
    p.quadraticCurveTo(-.36*w,.77*l,.06*w,l);
    p.bezierCurveTo(.4*w,.78*l,1.03*w,.58*l,.82*w,.34*l);
    p.quadraticCurveTo(.55*w,.105*l,0,.13*l);
    p.fillStyle = tones[light]!;
    p.fill();
    // Leaves of one light run together into one dab of paint. Only against its neighbour in another light does a leaf need a line.
    p.strokeStyle = rims[light]!;
    p.lineWidth = light > 2 ? 1.1 : 1.3;
    p.stroke();
    p.beginPath();
    p.moveTo(0,.13*l);
    p.lineTo(.07*w,l);
    p.quadraticCurveTo(-.68*w,.56*l,-.75*w,.31*l);
    p.quadraticCurveTo(-.43*w,.09*l,0,.13*l);
    p.fillStyle = ['#74401c4a', '#74401c44', '#8a50203c', '#a8702a38', '#b9822f38'][light]!;
    p.fill();
    stroke(p, tones[Math.max(0, light - 2)]!, 1.5, 0, .13*l, .06*w, .76*l);
    stroke(p, tones[Math.min(4, light + 1)]!, 2.4, .04*w, .27*l, .6*w, .41*l);
    p.restore();
  };
  const single = cell === 7, twigs = LEAF_TWIGS[cell - 5]!;
  const along = ([x, y, bendX, bendY, endX, endY]: Twig, t: number) => {
    const a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
    return [a * x + b * bendX + c * endX, a * y + b * bendY + c * endY] as const;
  };
  const trace = (twig: Twig, colour: string, w: number, from = 0, to = 1) => {
    p.beginPath();
    p.moveTo(...along(twig, from));
    for (let i = 1; i <= 6; i++) p.lineTo(...along(twig, from + (to - from) * i / 6));
    p.lineWidth = w;
    p.strokeStyle = colour;
    p.stroke();
  };
  // The shade of the leaves behind closes the heart of a bunch. The pen rings every hole, and a lit clump full of holes
  // would break up into black lace. It stops short of the tips, where the leaves stand clear against the sky, and stays
  // narrower than a leaf is long.
  for (const twig of twigs) trace(twig, '#7a4621', single ? 13 : 16, .24, .74);
  for (const [colour, weight] of [['#3d2519', 6], ['#8a5f42', 3]] as const) {
    if (single) for (const [x, y] of [[96, 4], [288, 4], [96, 196], [288, 196]] as const) stroke(p, colour, weight * 1.2, x, y, x, y + 42);
    else stroke(p, colour, weight * 1.7, 192, 2, 192, 176);
    for (const twig of twigs) trace(twig, colour, weight, 0, .95);
  }
  // Paint from the far side of the bunch to the near one: the shaded undersides first, the sunny tops over them.
  const drawn: [order: number, ...Parameters<typeof leaf>][] = [];
  for (const twig of twigs) {
    const [x, y, , , endX, , leaves, light] = twig, count = Math.round(1.9 * leaves);
    const lean = Math.sign(endX - x);
    for (let i = 0; i <= count; i++) {
      const t = i === count ? 1 : .14 + .8 * (i + .3 * r()) / count, side = i % 2 ? 1 : -1;
      const [px, py] = along(twig, t), [qx, qy] = along(twig, Math.max(0, t - .06));
      const heading = Math.atan2(px - qx, py - qy);
      // Every stalk lets its leaf hang a little further down than the twig points.
      const a = i === count ? heading : (heading + side * (1.02 - .3 * t)) * (.86 + .1 * r()) + .8 * (r() - .5);
      const sunny = light + .75 * Math.sin(a) + (side * lean > 0 ? .2 : -.25) - .8 * (py - y) / 190 + .26 * (r() - .5);
      const tone = Math.max(0, Math.min(4, Math.round(2.05 + 1.35 * sunny)));
      drawn.push([tone + .8 * r() + (i === count ? .4 : 0), px + 9 * (r() - .5), py + 7 * (r() - .5), -a, (single ? 22 : 24) * (.72 + .5 * r()), tone]);
    }
  }
  drawn.sort((one, other) => one[0] - other[0]);
  for (const [, ...which] of drawn) leaf(...which);
}

/** The shade behind a spray, and how large a hole it closes, in square pixels. A spruce lets the sky through between its forks. */
function backing(cell: number): { tone: readonly number[]; most: number } {
  return cell < 3 ? { tone: [37, 57, 63], most: 240 } : cell < 5 ? { tone: [30, 52, 60], most: 240 } : { tone: [116, 66, 31], most: 700 };
}

/**
 * Fill the small holes shut inside each spray with the shade of the needles or leaves beyond. The pen rings every hole,
 * so from twenty metres a lit clump would be covered in black spots. Notches open to the edge and wide windows of sky
 * stay as they are.
 */
function fillPinholes(p: Pen): void {
  const image = p.getImageData(0, 0, 4 * tile, 2 * tile);
  const { data, width } = image;
  const clear = (at: number) => data[4 * at + 3]! < 98;
  const seen = new Uint8Array(width * image.height);
  for (let cell = 0; cell < 8; cell++) {
    const left = cell % 4 * tile, top = Math.floor(cell / 4) * tile;
    const { tone, most } = backing(cell);
    for (let first = 0; first < tile * tile; first++) {
      const start = (top + Math.floor(first / tile)) * width + left + first % tile;
      if (seen[start] || !clear(start)) continue;
      const hole = [start], rim: number[] = [];
      seen[start] = 1;
      let open = false;
      for (let n = 0; n < hole.length; n++) {
        const at = hole[n]!, x = at % width - left, y = Math.floor(at / width) - top;
        for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          if (x + u < 0 || x + u >= tile || y + v < 0 || y + v >= tile) {
            open = true;
            continue;
          }
          const next = at + u + v * width;
          if (seen[next]) continue;
          if (clear(next)) {
            seen[next] = 1;
            hole.push(next);
          } else rim.push(next);
        }
      }
      if (open || hole.length > most) continue;
      // Lay the shade under the soft edge of the hole too.
      for (const at of [...hole, ...new Set(rim)]) {
        const cover = data[4 * at + 3]! / 255;
        for (let k = 0; k < 3; k++) data[4 * at + k] = data[4 * at + k]! * cover + tone[k]! * (1 - cover);
        data[4 * at + 3] = 255;
      }
    }
  }
  p.putImageData(image, 0, 0);
}

/**
 * The smaller copies of a painted sheet, for trees further off. Shrinking alone melts needles, twigs and the shade between
 * them into one flat green, and a whole spray would read as a single leaf. So every copy gets its light and shade back: a
 * pixel moves away from the mean of its surroundings, as a copy a quarter of its size holds it. `strength` says how far in
 * the copy of that level. The outline stays as it is.
 */
export function crispCopies(sheet: HTMLCanvasElement, strength: (level: number) => number): HTMLCanvasElement[] {
  const drawn = (image: HTMLCanvasElement, width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pen = canvas.getContext('2d', { willReadFrequently: true })!;
    pen.drawImage(image, 0, 0, width, height);
    return pen;
  };
  const copies = [sheet], pens: CanvasRenderingContext2D[] = [];
  for (let last = sheet; last.width > 1 || last.height > 1; copies.push(last)) {
    const pen = drawn(last, Math.max(1, last.width >> 1), Math.max(1, last.height >> 1));
    pens.push(pen);
    last = pen.canvas;
  }
  // The largest first: its surroundings come from a copy that has not had its turn yet.
  pens.forEach((pen, at) => {
    const { width, height } = pen.canvas, image = pen.getImageData(0, 0, width, height), { data } = image, far = strength(at + 1);
    const mean = drawn(copies[Math.min(at + 3, copies.length - 1)]!, width, height).getImageData(0, 0, width, height).data;
    for (let k = 0; k < data.length; k += 4) {
      if (!data[k + 3]) continue;
      data[k]! += far * (data[k]! - mean[k]!);
      data[k + 1]! += far * (data[k + 1]! - mean[k + 1]!);
      data[k + 2]! += far * (data[k + 2]! - mean[k + 2]!);
    }
    pen.putImageData(image, 0, 0);
  });
  return copies;
}

/**
 * Change the wording of a shader that is written elsewhere. Should that wording move on, say so: a patch that finds nothing
 * to replace would go unseen.
 */
export function patch(source: string, changes: readonly (readonly [string, string])[]): string {
  return changes.reduce((text, [from, to]) => {
    if (!text.includes(from)) console.warn(`trees: the shared shader has changed, and this patch no longer fits: ${from}`);
    return text.replaceAll(from, to);
  }, source);
}

/**
 * What the shared shader (`b2/palette.js`, the better home for all of this) lacks for painted cards.
 * - A card seen edge on is a blade that sticks out of the crown. It draws back into its twig, the tip first: gone a few
 *   degrees from edge on, whole again a little further round. Its tip lies at the end of its cell on the sheet, or of its
 *   quarter of one. Which way it faces is read from its place as seen from the eye. Its place in the world is too coarse a
 *   number far out on the map, and the edge came out speckled.
 * - The pale light that picks out the edges of rock and wood would lie over a card like a scrap of paper, and over the flank of a
 *   root like straw. Cards go without, and bark keeps a third of it.
 * - In deep shade the eye finds no single needles. There a card loses most of its drawing and runs together with its neighbours
 *   into one dusky mass, so the bright sprays in front have something to stand against.
 * - Right beside the lens the paint of a spruce spray is spread thin, and its heart would be a flat green blade. Fine needles lie over it
 *   there, forward and out from its twig, and are gone seven metres off.
 * - An airy card (see `bunch`) lets the sun through. Only the sun looks without perspective.
 */
const CARDS = [
  ['in vec3 vWorld;', 'in vec3 vWorld;\nin vec3 vReach;\nin vec3 vCrown;\nfloat drawn = .5, shown = 0., outer = .5;'],
  ['vec4 pigment = texture(tBoughs, vL.xy, -.48);', `vec3 across = cross(dFdx(vReach), dFdy(vReach));
    float along = fract(vL.y * (vL.y > .5 && abs(vL.x - .5) > .25 ? 4. : 2.));
    outer = along;
    // The needles of a spruce are laid closer than those of a pine: aslant they run together into one long blade, so its sprays go sooner.
    // Beside the lens the leaves of a birch would be drawn out into smears in the same way.
    if (abs(dot(vReach, across)) < (vL.y < .5 && vL.x < .75 ? .14 + .34 * along : .12 + .24 * along + (vL.y > .5 && vL.x > .5 ? .3 * (1. - smoothstep(3., 8., dist)) : 0.)) * dist * length(across)) discard;
    // A bough seen aslant is still a drawing of needles. Blurred along the whole of its slant it would lie there as one flat slab.
    vec2 sheet = vec2(textureSize(tBoughs, 0)), dx = dFdx(vL.xy), dy = dFdy(vL.xy);
    float wide = length(dx * sheet), tall = length(dy * sheet), slant = 1. - smoothstep(30., 70., dist);
    float keen = exp2(-.48 - .8 * (1. - smoothstep(1.6, 4.2, length(fwidth(vL.xy) * sheet))));
    dx *= keen * mix(1., clamp(1.6 * tall / wide, .5, 1.), slant);
    dy *= keen * mix(1., clamp(1.6 * wide / tall, .5, 1.), slant);
    vec4 pigment = textureGrad(tBoughs, vL.xy, dx, dy);`],
  ['float gold = dry * tint', `float gold = (vL.z > 99. ? 0. : vInfo.z == ${KIND.BARK}. ? .3 * dry : dry) * tint`],
  ['vec3 wash = pigment.rgb / pigment.a;', `vec3 wash = pigment.rgb / pigment.a;
    float fine = smoothstep(2.4, 6.5, length(fwidth(vL.xy) * vec2(textureSize(tBoughs, 0))));
    float deep = fine * step(vInfo.z, 3.5) * (1. - smoothstep(.24, .52, dot(vColor, vec3(.3, .59, .11))));
    wash = mix(wash, vec3(.52, .6, .58), deep * mix(vL.y < .5 && vL.x < .75 ? .72 : .3, .72, smoothstep(40., 90., dist)));
    float lens = 1. - smoothstep(3., 7., dist);
    if (lens > 0. && vL.y < .5 && vL.x < .75) {
      vec2 q = vec2(fract(vL.x * 4.) - .5, vL.y * 2.);
      vec2 needle = vec2(63. * (abs(q.x) - q.y), 6.3 * (abs(q.x) + q.y)) + 31. * step(0., q.x);
      wash *= 1. + 1.4 * lens * (vnoise(needle) - .5);
    }
    drawn = dot(wash, vec3(.3, .59, .11));
    shown = 1. - smoothstep(1.2, 3.4, length(fwidth(vL.xy) * vec2(textureSize(tBoughs, 0))));`],
  // From across a clearing needles in the shade run together into one quiet mass, and their drawing belongs to the light. The sky models
  // that mass, from above, and the darkest of it still holds a little light off the ground. Beside the lens it would be a sheet of dark
  // paper: there every needle shows. Further out each needle is too small to disturb it.
  ['c *= mix(.71,1.085,smoothstep(0.,7.,P.y));', `c *= mix(.71,1.085,smoothstep(0.,7.,P.y));
      #ifdef BOUGHS
      if (vL.z > 99.) {
        float quiet = smoothstep(.08, .8, max(occluded, .75 * (1. - bLo))) * day;
        float beside = max(shown, 1. - smoothstep(3., 26., dist));
        c *= pow(.97 / (.32 + 1.3 * drawn), quiet * mix(mix(-.32, .36, smoothstep(12., 36., dist)), -.6, shown));
        c *= 1. + quiet * beside * mix(-.18, .44, smoothstep(-.5, .9, n.y));
        c *= 1. + quiet * 1.5 * beside * mix(.34, 1., smoothstep(.2, .6, drawn)) * (1. - smoothstep(.05, .32, dot(c, vec3(.3, .59, .11))));
        // The sky and the lake light the shade from the side: the ends of the needles there catch it, cool and faint, and so does each tree the
        // more the further back it stands. So one bough stands out from the next, and one crown from the one behind it.
        c += quiet * step(vInfo.z, 3.5) * ((.45 + 2.3 * smoothstep(.34, .9, drawn)) * vec3(.022, .062, .055) + .5 * smoothstep(5., 34., dist) * (1. - smoothstep(70., 160., dist)) * vec3(.012, .034, .042));
        // Where bough lies over bough the shade is not one mass: each is dark at its heart, where the next one covers it, and its outer half
        // hangs free and takes the light that the lake and the pale sky throw back.
        float apart = quiet * step(vInfo.z, 3.5) * (vL.y < .5 && vL.x < .75 ? 1. : .5) * (1. - smoothstep(46., 90., dist));
        c *= 1. - .34 * apart * (1. - smoothstep(.1, .55, outer));
        c += 1.8 * apart * smoothstep(.4, .95, outer) * (.35 + .9 * drawn) * mix(vec3(.03, .07, .05), vec3(.034, .078, .086), smoothstep(.4, -.4, n.y));
        // The sun models a crown as one volume: warm where it faces the light, cool and deep round the far side.
        float broad = length(vCrown.xz);
        float round = .6 * dot(n, uLightDir) + .7 * (1. - smoothstep(6., 9., broad)) * dot(vCrown.xz / max(broad, 1.6), uLightDir.xz);
        c *= mix(vec3(1.), mix(vec3(.62, .76, .9), vec3(1.44, 1.34, 1.02), smoothstep(-.6, .78, round)), day * (1. - .5 * quiet));
        // And none of it is black: under the darkest bough the eye still tells one shoot from the next.
        float low = dot(c, vec3(.3, .59, .11));
        c += day * step(vInfo.z, 3.5) * (1. - .8 * smoothstep(24., 60., dist)) * (1. - smoothstep(0., .22, low)) * (.55 + 1.1 * smoothstep(.2, .7, drawn)) * vec3(.044, .124, .09);
        // Dusk is blue, but needles in it stay green.
        c.b = mix(c.b, min(c.b, .92 * c.g), max(quiet, .6));
        // Needles have a dull skin. In full sun they go pale and soft, never lime.
        float shine = dot(c, vec3(.3, .59, .11)), over = max(0., shine - .4), held = shine - over + over / (1. + over);
        c = mix(c, mix(c * held / max(shine, .01), held * vec3(1., 1.05, .74), (.45 - .2 * smoothstep(15., 50., dist)) * smoothstep(0., .25, over)), smoothstep(-.02, .05, c.g - c.r));
      }
      #endif`],
] as const;
const CORNERS = [
  ['out vec3 vWorld;', 'out vec3 vWorld;\nout vec3 vReach;\nout vec3 vCrown;'],
  ['vWorld = wp.xyz;', 'vWorld = wp.xyz;\n  vReach = wp.xyz - cameraPosition;\n  vCrown = wp.xyz - M[3].xyz;'],
  ['gl_Position = projectionMatrix * viewMatrix * wp;', `gl_Position = projectionMatrix * viewMatrix * wp;
  if (aTex.z > 100.5 && projectionMatrix[3][3] > .5) gl_Position = vec4(0., 0., -2., 1.);`],
] as const;
/**
 * The bark of a conifer. Long plates that narrow at either end lie against one another with a dark fissure between them. Each
 * has a wash of its own, and its flanks turn towards the light and away from it, so a trunk is modelled by the sun and not
 * by its outline alone. Dry strokes of the brush run along the grain, and broad ones carry the bark to where the plates are
 * too small to see. `L` runs along the grain in x and round the stem in y and z.
 */
const BARK = `
vec4 barkPlate(vec2 q, float s) {
  // How far from the edge of its plate a point lies, the dice of the plate, how far across it, and how much that edge runs
  // across the grain.
  vec2 here = vec2(9.), beyond = vec2(9.);
  float near = 9., next = 9., dice = 0.;
  for (int j = -1; j < 2; j++) {
    float column = floor(q.y) + float(j), shift = .5 * mod(column, 2.), row = floor(q.x - shift);
    for (int i = -1; i < 2; i++) {
      vec2 at = vec2(row + float(i), column);
      float r = hash12(at + s * 91.), t = hash12(at.yx - s * 57.);
      vec2 away = q - vec2(at.x + shift + .5 + .8 * (r - .5), column + .5 + .6 * (t - .5));
      float far = length(away);
      if (far < near) {
        next = near;
        beyond = here;
        near = far;
        here = away;
        dice = fract(r + 5.3 * t);
      } else if (far < next) {
        next = far;
        beyond = away;
      }
    }
  }
  return vec4(next - near, dice, here.y, abs(normalize(beyond - here + 1e-5).x));
}
// What lies about the foot of a tree. Three coats of dry needles, or of leaves under a birch, cross one another every way, the last of them
// pale, and cushions of moss swell between them. L holds the place on the ground, stretched as the bark is.
vec3 litterBed(vec3 c, inout vec3 n, vec3 L, vec3 Lx, vec3 Ly, float fine) {
  bool leafy = L.z > 31.;
  vec2 p = L.xy / vec2(7.4, 2.5);
  float g = length((abs(Lx.xy) + abs(Ly.xy)) / vec2(7.4, 2.5)), clear = fine * (1. - smoothstep(.03, .07, g));
  float broad = vnoise(p * 4.7 + 3.), creep = vnoise(p * 9.3), tuft = vnoise(p * 34. + 7.);
  float moss = smoothstep(.36, .64, smoothstep(.9, 1.2, c.g / max(c.r, .01)) + 1.1 * (creep - .5) + .5 * (tuft - .5));
  c *= 1. + fine * (.7 * (broad - .5) + .5 * (creep - .5));
  vec3 bed = c;
  float size = leafy ? .13 : .115;
  for (int k = 0; k < 3; k++) {
    float turn = 1.1 * float(k) + .4;
    vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p / (size * (1. - .12 * float(k))) + 5.7 * float(k);
    vec2 cell = floor(q);
    float a = hash12(cell + 11. * float(k)), b = hash12(cell.yx + 23. * float(k) + 4.), way = 6.2832 * b;
    vec2 o = fract(q) - .5 - .2 * (vec2(a, fract(7.3 * a)) - .5);
    vec2 w = vec2(cos(way) * o.x + sin(way) * o.y, cos(way) * o.y - sin(way) * o.x);
    float t = w.x / .42, soft = .7 * g / size + .012;
    float stout = (leafy ? .19 : .074) * sqrt(max(0., 1. - t * t)), body = smoothstep(-soft, soft, stout - abs(w.y + .05 * t * t)) * step(abs(t), 1.);
    // Each throws a little shade on what lies under it.
    bed *= 1. - .34 * clear * smoothstep(-soft, soft, stout - abs(w.y + .07 + .05 * t * t)) * step(abs(t), 1.);
    vec3 dry = leafy ? mix(vec3(.4, .2, .07), vec3(.74, .5, .14), fract(5.1 * a)) : mix(vec3(.34, .21, .11), vec3(.74, .53, .27), fract(5.1 * a));
    bed = mix(bed, dry * (.5 + .25 * float(k)) * (.7 + .6 * broad), body * clear * (leafy ? step(.35, a) : .9));
  }
  vec3 cushion = mix(vec3(.15, .195, .085), vec3(.38, .45, .17), .6 * tuft + .4 * creep) * (.75 + .5 * broad);
  return mix(c, mix(bed, cushion, .88 * moss), fine);
}
// Towards its rim it thins out: here it lies bare ground, with a ragged edge that no side of the shape shows in.
bool litterGone(vec3 L) {
  vec2 p = L.xy / vec2(7.4, 2.5);
  return fract(L.z) > .72 + .2 * vnoise(p * 5.3 + 1.) + .12 * vnoise(p * 31. + 9.);
}
vec3 treeBark(vec3 c, inout vec3 n, vec3 L, vec3 Lx, vec3 Ly, vec3 Px, vec3 Py, float s, float fine) {
  if (L.z > 25.) return litterBed(c, n, L, Lx, Ly, fine);
  s = fract(s * 7.31);
  vec2 q = vec2(L.x, L.y + .87 * L.z), dx = vec2(Lx.x, Lx.y + .87 * Lx.z), dy = vec2(Ly.x, Ly.y + .87 * Ly.z);
  const vec2 size = vec2(.4, .08);
  float across = (abs(dx.y) + abs(dy.y)) / size.y;
  // The way across the grain, in the world.
  vec3 turn = cross(Py, n) * dx.y + cross(n, Px) * dy.y;
  turn *= sign(dot(Px, cross(Py, n))) / max(length(turn), 1e-7);
  float sway = vnoise(q * vec2(1.7, 3.7) + s * 13.) - .5, broad = vnoise(q * vec2(.8, 4.6) + s * 7.) - .5;
  // Where the drawing takes on the green of the soil, moss and earth creep up the bark with a ragged edge.
  float creep = vnoise(q * vec2(8., 13.) + s * 17.), tuft = vnoise(q * vec2(41., 47.) + s * 23.);
  float moss = fine * smoothstep(.34, .62, smoothstep(.84, 1.12, c.g / max(c.r, .01)) + .9 * (creep - .5) + .3 * (tuft - .5));
  c *= 1. + .46 * broad * fine;
  float near = fine * (1. - smoothstep(.25, .62, across)) * (1. - .8 * moss);
  if (near > 0.) {
    float nick = vnoise(q * vec2(9., 17.) + s * 5.) - .5, worn = vnoise(q * vec2(2.1, 9.) + s * 31.);
    vec4 plate = barkPlate(q / size + vec2(.5 * sway + .16 * nick, 1.5 * sway + .55 * nick), s);
    // Along the grain a fissure opens and closes. Across it two plates only part here and there.
    float level = smoothstep(.72, .97, plate.w), open = (.5 + .5 * smoothstep(.16, .56, worn)) * (1. - .4 * level);
    float gap = mix(.08, .34, worn) * (1. - .6 * level);
    float fissure = open * (1. - smoothstep(.2 * gap, gap + 1.5 * across, plate.x));
    float flank = clamp(2. * plate.z, -1., 1.);
    // Weathered plates are grey, young ones ochre, and rust shows beside a fissure.
    vec3 grey = mix(c, vec3(dot(c, vec3(.35, .5, .15))) * vec3(1.1, 1.01, .98), .5);
    c = mix(c, mix(grey, c * vec3(1.14, 1.02, .88), smoothstep(.25, .8, plate.y)), .72 * near);
    c *= 1. + near * .3 * (plate.y - .5);
    c = mix(c, c * vec3(1.02, .8, .68), .5 * near * open * (1. - smoothstep(gap, gap + .3, plate.x)));
    float dry = vnoise(q * vec2(4.3, 66.) + s * 3. + plate.y * 9.);
    c *= 1. + .42 * (dry - .5) * near * (1. - smoothstep(.02, .1, across * size.y));
    n = normalize(n + turn * near * (.22 * flank + .46 * flank * flank * flank));
    c = mix(c, c * vec3(.37, .33, .4), .9 * fissure * near);
  }
  return mix(c, mix(vec3(.2, .225, .1), vec3(.33, .39, .16), .6 * tuft + .4 * creep), .86 * moss);
}
`;
/**
 * The bark of a birch: paper in broad pale washes, with lenticels across the stem, buff and rosy where a sheet of it has gone.
 * The corners of a drawing say where the bark is old and dark. The edge of that climbs the stem in ragged fingers. `L` runs up
 * the stem in x and round it in y, a whole turn from 0 to 1. Its z is the breadth of the stem and 10, or 20 on a bough.
 */
const PAPER = `
// Noise on a round stem, laid on from the front or from the side: whichever the bark faces here.
float roundNoise(float up, vec2 ring, vec2 often, float s) {
  float side = smoothstep(-.2, .2, (abs(ring.x) - abs(ring.y)) / (abs(ring.x) + abs(ring.y) + 1e-5));
  float one = side > 0. ? vnoise(vec2(up, ring.y + sign(ring.x) * 3.1) * often + s * 37.) : 0.;
  float two = side < 1. ? vnoise(vec2(up, ring.x + sign(ring.y) * 5.3) * often + s * 71.) : 0.;
  return mix(two, one, side);
}
// Dark lips across the stem, each in a cell of its own, n of them round it. They crowd in one place and leave another clean.
float lips(float up, float turn, float n, float per, float stout, float fill, float s, float g) {
  vec2 q = vec2(up / per + s * 7., turn * n);
  vec2 cell = vec2(floor(q.x), mod(floor(q.y), n));
  float a = hash12(cell * vec2(1.7, 3.1) + s * 17.), b = hash12(cell.yx * vec2(2.3, 1.3) + s * 41. + 3.);
  vec2 at = fract(q) - .5 - vec2(.55, .3) * (vec2(fract(5.3 * a), fract(9.7 * b)) - .5);
  float t = abs(at.y) / mix(.09, .46, b), soft = 1.2 * g / per;
  float lip = stout * mix(.22, 1., a * a * a) * sqrt(max(0., 1. - t * t)) - abs(at.x + .07 * t * t * (a - .4));
  float here = step(fract(a * 7.3 + b * 3.1), fill * (.35 + 1.3 * vnoise(cell * vec2(.29, .61) + s * 19.)));
  return smoothstep(-soft, soft, lip) * (1. - smoothstep(.8, 1.04, t)) * here * crowd(.5 * soft);
}
vec3 paperBark(vec3 c, vec3 L, vec3 Lx, vec3 Ly, float s, float px) {
  s = fract(s * 5.17);
  float r = fract(L.z), round = 6.2832 * r, up = L.x, g = max(px, abs(Lx.x) + abs(Ly.x));
  vec2 ring = r * vec2(cos(6.2832 * L.y), sin(6.2832 * L.y));
  float broad = roundNoise(up, ring, vec2(1.3, 3.1), s + .3), fold = roundNoise(up, ring, vec2(7., 4.3), s + .7), fibre = roundNoise(up, ring, vec2(61., 7.), s + .1);
  float light = dot(c, vec3(.3, .59, .11));
  vec3 paper = c * .8 / max(light, .16);
  paper *= mix(vec3(.9, .88, .9), vec3(1.06, 1.04, .99), broad);
  paper *= 1. + .14 * (fibre - .5) * (1. - smoothstep(.006, .025, g));
  // Where a sheet has gone the young bark lies bare. The edge of the paper over it throws a thin shadow.
  float gone = fold + .16 * (fibre - .5), over = roundNoise(up + .016, ring, vec2(7., 4.3), s + .7) - fold;
  float bare = smoothstep(.68, .69 + 3. * g, gone), edge = (1. - smoothstep(0., .04 + 2. * g, abs(gone - .69))) * crowd(5. * g);
  paper = mix(paper, paper * vec3(.97, .79, .65), .7 * bare);
  paper *= 1. - .5 * edge * smoothstep(-.02, .06, -over) + .1 * edge * smoothstep(-.02, .06, over);
  float dark = lips(up, L.y, max(3., floor(round / .19 + .5)), .092, .14, .86, s, g);
  dark = max(dark, .7 * lips(up, L.y, max(3., floor(round / .085 + .5)), .037, .16, .7, s + .37, g));
  paper *= mix(vec3(1.), vec3(.34, .28, .26), dark);
  if (L.z > 15.) return paper;
  // The old bark: ridges and dark furrows along the stem, and moss on it down where it goes into the ground.
  float ragged = roundNoise(up, ring, vec2(2.1, 19.), s + .5), ridge = roundNoise(up, ring, vec2(4., 41.), s + .9);
  float low = 1. - smoothstep(.14, .8, light), age = low + mix(.5, 1.3, smoothstep(0., .3, low)) * (ragged - .5) + .3 * (fold - .5);
  // The green of the soil in the drawing says where that is.
  float soil = smoothstep(.96, 1.2, c.g / max(c.r, .01));
  age += .7 * soil;
  paper *= mix(vec3(1.), vec3(.74, .64, .56), smoothstep(.05, .5, age));
  vec3 rough = mix(vec3(.4, .29, .215), vec3(.37, .325, .27), fold);
  rough = mix(rough, vec3(.29, .32, .15), .5 * smoothstep(.7, 1.05, age) * smoothstep(.3, .62, mix(broad, fold, .4)));
  float clear = 1. - smoothstep(.008, .03, g);
  rough *= mix(.5, 1.2, smoothstep(.27, .66, mix(.5, ridge, clear)));
  rough *= 1. - .5 * clear * (1. - smoothstep(.012, .036 + 14. * g, abs(ridge - .47)));
  // Where the drawing is darker than old bark there is soil on it, or no light comes there.
  rough = mix(c * 1.5, rough, smoothstep(.03, .11, light));
  float tuft = roundNoise(up, ring, vec2(23., 21.), s + .2);
  float moss = smoothstep(.34, .62, soil + 1.1 * (fold - .5) + .6 * (tuft - .5));
  rough = mix(rough, mix(vec3(.2, .225, .1), vec3(.33, .39, .16), .6 * tuft + .4 * fold), .86 * moss);
  return mix(paper, rough, smoothstep(.36, .5 + 2. * g, age));
}
`;
const STEMS = [
  ['const vec3 INK = ', `${BARK}${PAPER}const vec3 INK = `],
  ['if (fine > 0.) base = drawDetail(', `if (vInfo.z == ${KIND.BARK}. && vL.z > 25. && vL.z < 40. && litterGone(vL)) discard;
  if (fine > 0. && vInfo.z == ${KIND.BARK}.) base = treeBark(base, n, vL, Lx, Ly, dFdx(P), dFdy(P), vInfo.w, fine);
  else if (fine > 0. && vInfo.z == ${KIND.BIRCH}. && vL.z > 5.) base = paperBark(base, vL, Lx, Ly, vInfo.w, px);
  else if (fine > 0.) base = drawDetail(`],
  // The strokes of the shade follow the grain on the old pines too, and not the hatching of a shed. A white stem has none.
  ['float hatch = (1. - bLo) * (1. - glow) * uHatch * fine * (1. - smoothstep(25., 150., dist));', `float hatch = (1. - bLo) * (1. - glow) * uHatch * fine * (1. - smoothstep(25., 150., dist));
  if (vInfo.z == ${KIND.BARK}. || vInfo.z == ${KIND.BIRCH}.) hatch = 0.;`],
] as const;
/**
 * The same for the plain materials, which draw the trees that stand too far off for a painted one, and those of the falls. They draw much else,
 * and other files hang lines of their own on their words: so these add to a line and change none, and only what a tree marks is drawn another way.
 * A stem marks itself by a third grain coordinate that lies 60 too high.
 */
const PLAIN = [
  ...CARDS.filter(([from]) => !from.startsWith('float gold')),
  ['  float gold = dry * tint * day * .55 * (1. - occluded);', `  float gold = dry * tint * day * .55 * (1. - occluded);
  #ifdef BOUGHS
  if (vL.z > 99.) gold = 0.;
  else if (vL.z > 59. && vInfo.z == ${KIND.BARK}.) gold *= .3;
  #endif`],
  ['const vec3 INK = ', `${BARK}${PAPER}const vec3 INK = `],
  ['  if (fine > 0.) base = drawDetail(', `  #ifdef BOUGHS
  bool grown = vL.z > 59. && vL.z < 99. && (vInfo.z == ${KIND.BARK}. || vInfo.z == ${KIND.BIRCH}.);
  if (grown && vInfo.z == ${KIND.BARK}. && vL.z > 85. && litterGone(vL)) discard;
  if (vL.z > 99.) ;
  else if (grown && fine > 0. && vInfo.z == ${KIND.BARK}.) base = treeBark(base, n, vL - vec3(0., 0., 60.), Lx, Ly, dFdx(P), dFdy(P), vInfo.w, fine);
  else if (grown && fine > 0.) base = paperBark(base, vL - vec3(0., 0., 60.), Lx, Ly, vInfo.w, px);
  else
  #endif
  if (fine > 0.) base = drawDetail(`],
  ['  float hatch = (1. - bLo) * (1. - glow) * uHatch * fine * (1. - smoothstep(25., 150., dist));', `  float hatch = (1. - bLo) * (1. - glow) * uHatch * fine * (1. - smoothstep(25., 150., dist));
  #ifdef BOUGHS
  if (grown) hatch = 0.;
  #endif`],
] as const;
export function settleCards(material: THREE.ShaderMaterial, inside: readonly (readonly [string, string])[] = [...CARDS, ...STEMS]): void {
  for (const pass of [material, material.userData.mirror as THREE.ShaderMaterial]) {
    const fragment = patch(pass.fragmentShader, inside), vertex = patch(pass.vertexShader, CORNERS);
    // These lean on one another. A few of them without the rest would not compile, and the game would stand without trees.
    if (!inside.every(([from]) => pass.fragmentShader.includes(from)) || !CORNERS.every(([from]) => pass.vertexShader.includes(from))) continue;
    pass.fragmentShader = fragment;
    pass.vertexShader = vertex;
  }
}
settleCards(paintedCanopyMaterial);
settleCards(landmarkBoughMaterial);
// The ink that draws nearly everything never cuts anything out: a shader that can is shaded before the graphics card knows what hides it.
// It carries these lines and leaves them out (`BOUGHS`). The canopy of the islands cuts a window for the walker anyway, so it takes them in.
for (const material of [inkMaterial, canopyMaterial]) {
  settleCards(material, PLAIN);
  const uniforms = { ...material.uniforms, tBoughs: paintedCanopyMaterial.uniforms.tBoughs! };
  for (const pass of [material, material.userData.mirror as THREE.ShaderMaterial]) {
    pass.uniforms = uniforms;
    if (material === canopyMaterial) pass.fragmentShader = `#define BOUGHS\n${pass.fragmentShader}`;
  }
}

/**
 * An opaque tree of a library is drawn like a thing to be gathered (`instancedMesh` in props.ts goes by `aGone`), and the material of
 * those takes the lines in. It is made anew with each world, and so are the trees. All their corners stay, whatever has been gathered.
 */
export function cutOut(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.setAttribute('aGone', new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1));
  return geometry;
}
export function takeSprays(): void {
  const material = nodeMaterial();
  for (const pass of [material, material.userData.mirror as THREE.ShaderMaterial]) {
    if (pass.defines.BOUGHS) continue;
    pass.defines.BOUGHS = 1;
    pass.needsUpdate = true;
  }
}

export function paintBoughs(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const sheet = document.createElement('canvas');
  sheet.width = 4 * tile;
  sheet.height = 2 * tile;
  const p = sheet.getContext('2d')!;
  p.lineCap = 'round';
  const within = (i: number, draw: () => void) => {
    p.save();
    p.translate(i % 4 * tile, Math.floor(i / 4) * tile);
    p.beginPath();
    p.rect(12, 4, tile - 24, tile - 16);
    p.clip();
    draw();
    p.restore();
  };
  for (let i = 0; i < 8; i++) within(i, () => {
    const r = seededRandom(497 + 31 * i);
    if (i < 3) needles(p, r, i);
    else if (i < 5) brushes(p, r, i);
    else leaves(p, r, i);
  });
  fillPinholes(p);
  for (let i = 0; i < 8; i++) within(i, () => {
    // Feather the outside of a cell before mipmapping. Keep the stem
    // at the foot and avoid a hard crop at the corners of folded tips.
    // The brushes and the birch twigs stay inside their cells already.
    if (i > 2) return;
    const mask = p.createRadialGradient(192, 176, 108, 192, 176, 209);
    mask.addColorStop(0, '#fff');
    mask.addColorStop(.63, '#ffffffe0');
    mask.addColorStop(1, '#ffffff00');
    p.globalCompositeOperation = 'destination-in';
    p.fillStyle = mask;
    p.fillRect(0, 0, tile, tile);
  });
  const atlas = new THREE.CanvasTexture(sheet);
  atlas.premultiplyAlpha = true;
  atlas.flipY = false;
  atlas.anisotropy = 4;
  atlas.generateMipmaps = false;
  // The far trees keep a quieter light, or the woods across the lake would glitter as you paddle.
  const strength = (level: number) => 2.2 * .75 ** Math.max(0, level - 2), copies = crispCopies(sheet, strength);
  // From some way off the pines show a bolder drawing of the same shoots. It takes its place in all the smaller copies.
  const bold = document.createElement('canvas');
  bold.width = 2 * tile;
  bold.height = tile;
  const q = bold.getContext('2d')!;
  q.lineCap = 'round';
  for (const cell of PINE_CELLS) {
    q.save();
    q.translate((cell - 3) * tile, 0);
    q.beginPath();
    q.rect(12, 4, tile - 24, tile - 16);
    q.clip();
    brushes(q, seededRandom(497 + 31 * cell), cell, true);
    q.restore();
  }
  for (const [level, copy] of crispCopies(bold, strength).entries()) {
    const size = tile >> level, pen = copies[level]!.getContext('2d')!;
    if (!level || size < 6) continue;
    for (const cell of PINE_CELLS) {
      const x = cell % 4 * size, y = Math.floor(cell / 4) * size;
      pen.clearRect(x, y, size, size);
      pen.drawImage(copy, (cell - 3) * size, 0, size, size, x, y, size, size);
    }
  }
  atlas.mipmaps = copies;
  return atlas;
}

type Spot = [x: number, y: number, z: number];

/**
 * The pen lays prints of its own over needles and leaves, one to a shape. Across a painted card it would draw a single
 * giant leaf, half in the light. A seed this large rounds the print away.
 */
export const PLAIN_SEED = 2 ** 26;

/** A ball of needles or leaves: its heart, how far out its light has turned all the way round, and the light at a point of it. */
export interface Ball { heart: Spot; radius: number; shade: (point: Spot) => number }

/**
 * Lay the wash of a corner over the pigment `add` gave it. Needles keep their blue in the shade. Under leaves the shade is
 * lit through the leaves above and turns amber: grey shade over gold, with the blue the sky adds to it, comes out olive.
 * In full sun the green of a leaf climbs less, and so does the red of a needle, or both would turn to lemon (`holdBack`).
 */
export function washCorner(pigment: number[], at: number, light: number, leaf = false): void {
  const dusk = leaf ? Math.min(1, light / 1.3) : 1;
  pigment[at] *= light ** (leaf ? (light < 1 ? .25 : 1.12) : light > 1 ? .97 : 1.12);
  pigment[at + 1] *= light ** (leaf && light > 1 ? .97 : 1) * dusk ** .42;
  pigment[at + 2] *= leaf ? light * dusk ** .6 : .48 + .52 * light;
  if (leaf) holdBack(pigment, at);
}

/** In full sun the red of a gold leaf is the first to run out of room, and not a leaf is left to see on the crest. The whole wash gives way a little. */
export function holdBack(pigment: number[], at: number): void {
  const over = Math.max(1, pigment[at]! / .92) ** .3;
  for (let k = 0; k < 3; k++) pigment[at + k]! /= over;
}

/**
 * An ink id for the `k`th spray of a bough. The pen leaves a sliver between two other ids most of its colour (`narrow` in
 * post.js). With an id to each spray the needles that stand out of it keep theirs. With one to a bough every needle
 * over another turns black.
 */
export const ownInk = (id: number, k: number): number => (16 + (Math.round(id * 2048) - 16 + k) % 2003) / 2048;

/**
 * How far a card reaches to either side at its foot and at its end, in shares of its cell: as far as the paint does and
 * no further. The empty corners of a card cost the graphics card as much as the painted middle.
 */
type Cut = readonly [foot: number, end: number];
const NEEDLE_CUTS: Record<number, Cut> = { 0: [.19, .49], 1: [.49, .13], 2: [.2, .35] };
const LEAF_CUTS: Record<number, Cut> = { 5: [.29, .48], 6: [.48, .35], 8: [.47, .4], 9: [.46, .26], 11: [.49, .37] };
export const cardCut = (kind: MaterialKind, cell: number): Cut => (kind === KIND.LEAF ? LEAF_CUTS : NEEDLE_CUTS)[cell] ?? [.49, .49];

/** A small fork of needles is painted with air round it. Its card reaches a little way into that: so much longer and wider than the fork. */
export const FORK_RIM = [1.04, 1.07] as const;

/** Turn every triangle of a list until its highest corner comes last: the one the pen asks for its ink (`unlined` in art/nature.js). */
export function topLast(faces: readonly number[], height: (corner: number) => number): number[] {
  const turned: number[] = [];
  for (let i = 0; i < faces.length; i += 3) {
    const [a, b, c] = [faces[i]!, faces[i + 1]!, faces[i + 2]!], [u, v, w] = [height(a), height(b), height(c)];
    turned.push(...(u > v && u > w ? [b, c, a] : v > w ? [c, a, b] : [a, b, c]));
  }
  return turned;
}

/**
 * Which way a corner of a needle brush is lit: `face` is the side the brush looks to, `out` the way out of its pad, `turn`
 * how far the light turns with the pad. Seen from above, the light runs with the brush's own face. Turned away from it, the
 * brush would count as seen edge-on, and the pale light on edges would lie over it like a scrap of paper.
 */
export function needleLight(face: THREE.Vector3, out: THREE.Vector3, turn: number): THREE.Vector3 {
  const level = Math.hypot(face.x, face.z) || 1, u = face.x / level, v = face.z / level;
  const ahead = Math.abs(out.x * u + out.z * v), aside = out.z * u - out.x * v;
  const share = aside * (.2 + .8 * ahead / (Math.hypot(ahead, aside) || 1));
  return new THREE.Vector3(ahead * u - share * v, out.y, ahead * v + share * u).multiplyScalar(turn).addScaledVector(face, .8).normalize();
}

/**
 * A bunch of leaves or a fork of needle tufts, flat, on two triangles. `point` places its foot (t = 0) and its far end
 * (t = 1), one side at a time. Cells 8 to 11 are the quarters of the last cell of leaves or of needle tufts.
 *
 * The light turns with the ball the bunch belongs to, so neighbours run together and only their edge shows: leaves nearly
 * all the way, needles less, whose sprays catch the sun one by one. At the heart there is no way out to turn to, and there
 * the light follows the card.
 *
 * An `airy` one keeps no sun out. Were every card of a crown to throw its shadow, the tree would lay one black shape on the
 * ground without a fleck of light in it.
 */
export function bunch(b: Builder, id: number, colour: string, kind: MaterialKind, cell: number, point: (t: number, side: number) => Spot,
  tint: number, { heart, radius, shade }: Ball, airy = false): void {
  const cut = cardCut(kind, cell);
  const fork = kind === KIND.NEEDLE && cell > 7, long = fork ? .89 : .98, card = airy ? 101 : 100;
  const corners = ([[0, -1], [0, 1], [1, -1], [1, 1]] as const).map(([t, side]) => (fork ? point(t * FORK_RIM[0], side * FORK_RIM[1]) : point(t, side * cut[t] / .49)));
  const across = kind === KIND.LEAF ? 6 : 0;
  const uv = ([[0, -1], [0, 1], [1, -1], [1, 1]] as const).map(([t, side]) => cell > 7
    ? [(across + .5 + cell % 2 + (fork ? .45 : cut[t]) * side) / 8, (2.01 + (cell > 9 ? 1 : 0) + long * t) / 4, card]
    : [(cell % 4 + .5 + cut[t] * side) / 4, (Math.floor(cell / 4) + .01 + .98 * t) / 2, card]);
  const [a, c, d, e] = corners.map(corner => new THREE.Vector3(...corner));
  const centre = new THREE.Vector3(...heart);
  const flat = e!.sub(a!).cross(d!.sub(c!)).normalize();
  const middle = corners.reduce((sum, corner) => sum.add(new THREE.Vector3(...corner)), new THREE.Vector3()).multiplyScalar(.25).sub(centre);
  const outward = flat.dot(middle) >= 0;
  if (!outward) flat.negate();
  const normal = corners.map(corner => {
    const out = new THREE.Vector3(...corner).sub(centre), turn = .8 * Math.min(1, out.length() / radius);
    out.normalize();
    return kind === KIND.LEAF ? flat.clone().multiplyScalar(.2).addScaledVector(out, turn).normalize() : needleLight(flat, out, turn);
  });
  const order = topLast(outward ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1], k => corners[k]![1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap(k => corners[k]!), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(k => normal[k]!.toArray()), 3));
  g.setAttribute('tex', new THREE.Float32BufferAttribute(order.flatMap(k => uv[k]!), 3));
  const start = b.c.length;
  b.add(g, colour, { id, kind, flat: true, seed: PLAIN_SEED });
  // A tuft of needles is dark at its foot, among the others, and light where it comes out of them.
  order.forEach((k, corner) => washCorner(b.c, start + 3 * corner, tint * shade(corners[k]!) * (fork ? k < 2 ? .54 : 1.36 : 1), kind === KIND.LEAF));
}

/**
 * A spray of needles that bends: two cards of three triangles that cross along one twig, each with its end hanging. The larger lies in the
 * light, the smaller one below it in the shade of the first, and from wherever one of them is seen along its edge the other shows its face.
 * So no spray is a flat fan or a blade. The paint is dark at the foot, among the others, and light where it comes out of them.
 */
export function frond(b: Builder, id: number, colour: string, kind: MaterialKind, cell: number, point: (t: number, side: number) => Spot,
  tint: number, { heart, radius, shade }: Ball, airy = false): void {
  const card = airy ? 101 : 100, u = (cell + .5) / 4, v = (s: readonly number[]) => new THREE.Vector3(...s);
  const root = v(point(0, 0)), long = v(point(1, 0)).sub(root), broad = v(point(.5, 1)).sub(v(point(.5, -1))), span = long.length(), wide = broad.length() / 2;
  const up = broad.clone().cross(long).normalize();
  // Its back is the side of the sky, or on one that hangs straight down the side away from the trunk.
  const centre = v(heart), sky = up.y * .55 + up.dot(root.clone().sub(centre).normalize());
  if (sky < 0) up.negate();
  const half = broad.clone().multiplyScalar(.5), slope = broad.clone().normalize();
  // Foot left and right, the wings, the tip. How far along, to the side and down each lies, and its light.
  const spots: [t: number, side: number, drop: number, sag: number, light: number][] = [
    [.02, -.36, .03, 0, .8], [.02, .36, .03, 0, .8], [.47, -1, .1, .04, 1.08], [.47, 1, .1, .04, 1.08], [1, 0, .06, .17, 1.38]];
  // The larger one leans to one side of the twig and has the sky. The smaller starts a little further on, leans to the other and hangs in its shade.
  // What hangs steeply is the underside of its bough: it turns from the sky, and the cool shade gathers there.
  const hangs = Math.max(0, Math.min(1, -1.5 * long.y / span - .3));
  for (const [lean, size, from, tone, under] of [[.56, 1, 0, 1.06 - .16 * hangs, 2 * hangs], [-.56, .84, .07, .58, 2]] as const) {
    const wing = half.clone().multiplyScalar(Math.cos(lean)).addScaledVector(up, wide * Math.sin(lean)), face = up.clone().multiplyScalar(Math.cos(lean)).addScaledVector(slope, -Math.sin(lean));
    const corners = spots.map(([t, side, drop, sag]) => root.clone().addScaledVector(long, from + t * size).addScaledVector(wing, side * size).addScaledVector(up, -(drop + (lean < 0 ? .1 * t : 0)) * wide).add(new THREE.Vector3(0, -sag * span, 0)));
    const uv = spots.map(([t, side]) => [u + .49 * side / 4, (.01 + .98 * t) / 2, card]), faces = [0, 1, 3, 0, 3, 2, 2, 3, 4], order: number[] = [];
    const outward = corners[3]!.clone().sub(corners[0]!).cross(corners[2]!.clone().sub(corners[0]!)).dot(up) > 0;
    for (let k = 0; k < 9; k += 3) { const [a, c, e] = faces.slice(k, k + 3) as [number, number, number]; order.push(...topLast(outward ? [a, c, e] : [a, e, c], i => corners[i]!.y)); }
    const normal = corners.map((corner, i) => {
      const out = corner.clone().sub(centre), turn = .8 * Math.min(1, out.length() / radius);
      return needleLight(face.clone().addScaledVector(slope, .24 * spots[i]![1]).addScaledVector(long, i === 4 ? .5 / span : 0).normalize(), out.normalize(), turn).add(new THREE.Vector3(0, -under, 0)).normalize();
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap(k => corners[k]!.toArray()), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(k => normal[k]!.toArray()), 3));
    g.setAttribute('tex', new THREE.Float32BufferAttribute(order.flatMap(k => uv[k]!), 3));
    const start = b.c.length;
    b.add(g, colour, { id, kind, flat: true, seed: PLAIN_SEED });
    order.forEach((k, corner) => washCorner(b.c, start + 3 * corner, tint * tone * spots[k]![4] * shade(corners[k]!.toArray() as Spot)));
  }
}

/** A pad of needles on the end of its twig. */
export interface NeedlePad extends Ball { wide: number; tall: number; at: (x: number, y: number, z: number) => Spot }

/** How far a pad spreads and stands, and how its light falls: a sunny crest, a pale rim, shade beneath. The wind can draw it out to one side. */
export function needlePad(centre: Spot, wide: number, tall: number, sweep = 0, bearing = 0): NeedlePad {
  const at = (x: number, y: number, z: number): Spot => {
    const drawn = sweep * (x * x + z * z);
    return [centre[0] + wide * (x + drawn * Math.cos(bearing)), centre[1] + tall * y, centre[2] + wide * (z + drawn * Math.sin(bearing))];
  };
  return { wide, tall, at, heart: at(0, -.3, 0), radius: .7 * wide, shade: ([x, y, z]) => {
    const rise = Math.max(-1, Math.min(1, (y - centre[1] - .02 * tall) / (.62 * tall)));
    return .92 + .52 * rise + .34 * Math.min(1, Math.hypot(x - centre[0], z - centre[2]) / wide);
  } };
}

/**
 * One brush of a pad, in shares of the pad's size: the foot of its twig, its bearing and pitch, where the needles start,
 * its length and half its width, and how far it is rolled about its own twig. It winds round that twig on the way out:
 * a level one seen along its edge would be a straight sliver.
 */
export function brushOn(pad: NeedlePad, foot: Spot, bearing: number, pitch: number, from: number, span: number, width: number, roll: number): (t: number, side: number) => Spot {
  const c = Math.cos(bearing), s = Math.sin(bearing), out = Math.cos(pitch), up = Math.sin(pitch);
  return (t, side) => {
    const along = from + span * t, w = width * side, turned = roll - Math.sign(roll) * .06 * (t - .5), level = Math.cos(turned), steep = Math.sin(turned);
    return pad.at(foot[0] + c * out * along - s * w * level - c * up * w * steep, foot[1] + up * along + out * w * steep,
      foot[2] + s * out * along + c * w * level - s * up * w * steep);
  };
}

/**
 * Where a soft cap has its crest, the shoulders of its tufts, the points of its hem, the dent between the two points of a
 * tuft and the notch between two tufts: a height or a reach, and how far the dice may move it. Then how brightly each is
 * lit, and how far its light turns with the whole cap and not with the fold.
 */
const CAPS = {
  // A pad of needles is a cushion: crest and shoulders roll, and the hem frays into short points.
  needles: {
    crest: [.56, .2], shoulder: [.26, .44], out: [.52, .2], hem: [-.24, .3], reach: [.88, .22], dent: [.78, .1], inner: [.72, .1], notch: [-.04, .12],
    light: { crest: 1.6, shoulder: 1.35, hump: .9, points: [1.15, 1.15], dent: .75, notch: .34 }, round: .65,
  },
  // A bell of birch leaves is deeper, and its hem hangs in short tassels.
  leaves: {
    crest: [.56, .2], shoulder: [.2, .4], out: [.56, .18], hem: [-.62, .5], reach: [.86, .22], dent: [.72, .14], inner: [.72, .1], notch: [-.24, .2],
    light: { crest: 1.35, shoulder: 1.1, hump: .85, points: [1.25, 1.05], dent: .7, notch: .42 }, round: .65,
  },
} as const;

/**
 * A pad of needles or a bell of leaves without the painted atlas, for the drawings that stand far off or on the cliffs:
 * a soft cap open underneath. Its hem hangs in tufts with a dark notch between every two, and its crest rolls. The light
 * turns over the whole cap and not over each tuft. Gives back one lower edge of every tuft, for `fringe`.
 */
export function softCap(b: Builder, id: number, colour: string, kind: MaterialKind, { at, heart }: Pick<NeedlePad, 'at' | 'heart'>, turn: number, random: () => number, tufts = 5): [Spot, Spot][] {
  const cap = kind === KIND.LEAF ? CAPS.leaves : CAPS.needles, lit = cap.light;
  const roll = ([low, spread]: readonly [number, number]) => low + spread * random();
  // Every cap leans a little its own way, and so does the hem of every tuft. Level ones in a row read as umbrellas.
  const lean = .28 * (random() - .5), side = 6.28 * random();
  const points: Spot[] = [], light: number[] = [], faces: number[] = [];
  const put = (angle: number, reach: number, height: number, glow: number) => {
    points.push(at(reach * Math.cos(angle), height + lean * reach * Math.cos(angle - side), reach * Math.sin(angle)));
    light.push(glow);
  };
  put(turn, .14, roll(cap.crest), lit.crest);
  // A tuft is its shoulder, then the two points of its hem with a dent between them, then the notch behind it.
  const half = Math.PI / tufts, size = 5;
  for (let k = 0; k < tufts; k++) {
    const a = turn + (2 * k + .4 * (random() - .5)) * half, reach = roll(cap.reach), hem = roll(cap.hem), hump = random(), hang = .2 * (random() - .5);
    put(a, roll(cap.out), cap.shoulder[0] + cap.shoulder[1] * hump, lit.shoulder + lit.hump * hump);
    put(a - (.5 + hang) * half, reach, hem, lit.points[0]);
    put(a + hang * half, roll(cap.dent), hem + .05, lit.dent);
    put(a + (.5 - hang) * half, roll(cap.reach), roll(cap.hem), lit.points[1]);
    put(a + half, roll(cap.inner), roll(cap.notch), lit.notch);
    const from = 1 + size * k, next = 1 + size * ((k + 1) % tufts), notch = from + size - 1;
    faces.push(0, next, from);
    for (let j = notch; j > from + 1; j--) faces.push(from, j, j - 1);
    faces.push(from, next, notch, next, next + 1, notch);
  }
  const middle = new THREE.Vector3(...heart), corner = new THREE.Vector3(), up = new THREE.Vector3();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  const n = g.attributes.normal!;
  points.forEach((point, k) => {
    up.fromBufferAttribute(n, k).lerp(corner.set(...point).sub(middle).normalize(), cap.round).normalize();
    n.setXYZ(k, up.x, up.y, up.z);
  });
  // The pen lays its needles and its leaf ticks out from the heart of the cap, and rolls the dice for each cap anew.
  const [x, y, z] = heart;
  g.setAttribute('tex', new THREE.Float32BufferAttribute(points.flatMap((p) => [p[0] - x, p[1] - y, p[2] - z]), 3));
  const start = b.c.length;
  b.add(g, colour, { id, kind, flat: true, seed: Math.abs(Math.sin(x * 12.9 + z * 78.2 + y) * 437.5) % 1 });
  faces.forEach((k, corner) => washCorner(b.c, start + 3 * corner, light[k]!));
  return Array.from({ length: tufts }, (_, k) => [points[2 + size * k]!, points[3 + size * k]!]);
}

/**
 * What stands out of a soft cap when you are beside it: fans of needles on a pine, single leaves on a birch. Only trees
 * set straight into a scene, without the painted atlas, carry them. `each` of them grow on the lower edge of every tuft,
 * the other `count` lie over the crest. `size` is the length of a needle or a leaf in metres. With one to a tuft the tree
 * stands further in, and its leaves are plain kites.
 */
export function fringe(b: Builder, id: number, colour: string, kind: MaterialKind, { at, heart }: Pick<NeedlePad, 'at' | 'heart'>, turn: number, random: () => number, hem: readonly [Spot, Spot][], count: number, size: number, each = 2): void {
  const leafy = kind === KIND.LEAF, points: number[] = [], normals: number[] = [], light: number[] = [], faces: number[] = [];
  const middle = new THREE.Vector3(...heart), root = new THREE.Vector3(), out = new THREE.Vector3(), side = new THREE.Vector3();
  const up = new THREE.Vector3(), way = new THREE.Vector3(), corner = new THREE.Vector3(), low = each * hem.length;
  const put = (along: number, across: number, lift: number, glow: number) => {
    corner.copy(root).addScaledVector(way, along).addScaledVector(side, across).addScaledVector(up, lift);
    points.push(corner.x, corner.y, corner.z);
    normals.push(out.x, out.y, out.z);
    light.push(glow);
  };
  for (let k = 0; k < low + count; k++) {
    const edge = k < low && hem[Math.floor(k / each)];
    if (edge) root.set(...edge[0]).lerp(corner.set(...edge[1]), (k % each + .5) / each + .24 * (random() - .5));
    else {
      // Over the crest in the turn of a sunflower, so that no two lie in a row.
      const a = turn + k * 2.4 + .4 * random(), reach = .16 + .62 * Math.sqrt((k - low + .5) / count);
      root.set(...at(reach * Math.cos(a), leafy ? .6 - .98 * reach * reach : .64 - .74 * reach * reach, reach * Math.sin(a)));
    }
    out.copy(root).sub(middle).normalize();
    side.set(-out.z, 0, out.x).normalize();
    const sun = .5 + .5 * out.y, long = size * (.8 + .45 * random()), first = points.length / 3;
    way.copy(out).addScaledVector(side, .9 * (random() - .5));
    if (leafy) {
      // A leaf hangs off the bell on its stalk, broad at the shoulder and drawn out to a tip.
      way.y -= edge ? 1.05 : .75;
      way.normalize();
      side.crossVectors(out, way).normalize();
      up.crossVectors(way, side);
      const glow = .7 + 1.2 * sun * random() + .3 * sun, wide = long * (.3 + .08 * random());
      put(0, 0, 0, glow * .62);
      if (each < 2) {
        put(.42 * long, wide, .02 * long, glow);
        put(1.04 * long, 0, -.06 * long, glow * 1.25);
        put(.42 * long, -wide, .02 * long, glow * .85);
        faces.push(first, first + 1, first + 2, first, first + 2, first + 3);
        continue;
      }
      put(.3 * long, wide, .02 * long, glow * .95);
      put(.68 * long, .62 * wide, 0, glow * 1.1);
      put(1.04 * long, 0, -.06 * long, glow * 1.25);
      put(.68 * long, -.62 * wide, 0, glow * .9);
      put(.3 * long, -wide, .02 * long, glow * .8);
      for (let j = 1; j < 5; j++) faces.push(first, first + j, first + j + 1);
      continue;
    }
    // Needles run on from the end of their twig, longest in the middle of the fan. Along the hem some hang and some lift.
    way.y = 0;
    way.normalize();
    way.y = edge ? .5 * random() - .28 : .3 + .3 * random();
    way.normalize();
    side.crossVectors(up.set(0, 1, 0), way).normalize();
    up.crossVectors(way, side);
    for (let j = 0; j < 3; j++) {
      const lean = (j - 1) * .62 + .4 * (random() - .5), needle = long * (j === 1 ? 1 : .84), root = first + 3 * j;
      const u = Math.cos(lean), v = Math.sin(lean), thick = .13 * size;
      put(-.12 * needle - v * thick, u * thick, 0, .6 + .3 * sun);
      put(-.12 * needle + v * thick, -u * thick, 0, .6 + .3 * sun);
      put(u * needle, v * needle, .4 * needle * (random() - .5), .9 + 1.05 * sun);
      faces.push(root, root + 1, root + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(faces);
  const start = b.c.length;
  b.add(g, colour, { id, kind, flat: true, seed: PLAIN_SEED });
  faces.forEach((k, at) => washCorner(b.c, start + 3 * at, light[k]!));
}

/** Share up the trunk, bearing, reach, lift at the tip, how sunny it is and how full its needles are. */
type PineLimb = readonly [share: number, bearing: number, reach: number, lift: number, light: number, fill: number];

/**
 * The three old pines that stand alone: the leaning pine, the blazed pine and the struck pine. The drawing you walk
 * up to (beta/art/woods.ts) and the outline seen across the lake (world/wilds.ts) both grow from these trunks and
 * these limbs, so the crown never changes shape on the way in. `squeeze` is how far the near drawing is pressed down
 * to stand at the height the island table was laid out for (beta/landmarks.ts).
 */
export const OLD_PINES: Record<'leaning_pine' | 'blaze' | 'struck_pine', {
  height: number; radius: number; squeeze: number; stem: (share: number) => Spot; limbs: readonly PineLimb[];
}> = {
  // The lake wind has made this one. The longest limbs sweep out over the water in open layers, and shorter ones
  // hold on behind them. The same pine holds Tom's paddle: keep the first and the third limb clear of its cord.
  leaning_pine: {
    height: 11.2, radius: .58, squeeze: .9,
    stem: (t) => [t + .17 * Math.sin(t * 6), 11.2 * t, -4.4 * t - 5.3 * t * t + .23 * Math.sin(t * 5)],
    limbs: [
      [.345, -1.4, 2.82, .41, 0, .94], [.4, .94, 1.87, 1.12, 0, .9], [.5, -1.78, 3.18, .33, 0, 1],
      [.56, -.66, 2.61, .84, 0, .96], [.62, 1.33, 2.19, 1.37, 0, .92], [.66, 2.65, 2.42, 1.21, 0, .95],
      [.72, -1.74, 3.32, .43, 0, 1.04], [.77, -.4, 2.61, 1.02, 1, 1], [.85, 1.11, 2.2, 1.5, 1, .95],
      [.898, -1.98, 2.81, .83, 1, 1.04], [.94, -.35, 1.64, 1.04, 1, 1], [.975, -1.59, 1.73, .79, 1, 1.04],
    ],
  },
  // An old white pine. Whorls of unequal limbs, a stretch where a storm took the whole tier, and a top that has
  // grown away to one side since its leader broke.
  blaze: {
    height: 15.38, radius: .51, squeeze: 1,
    stem: (t) => [t * .77 + .143 * Math.sin(9 * t), t * 15.38, .231 * Math.sin(7 * t)],
    limbs: [
      [.355, 2.95, 2.75, .2, 0, .92], [.385, .35, 1.5, .42, 0, .8],
      [.455, .12, 3.45, .38, 0, 1.1], [.475, -2.2, 2.45, .5, 0, .95], [.5, 2, 2.2, .62, 0, .9],
      [.655, 3.4, 3.3, .55, 0, 1.14], [.675, -.95, 2.1, .7, 0, .92], [.7, 1.35, 2.8, .62, 0, 1.04], [.725, 2.35, 1.9, .8, 1, .92],
      [.785, .25, 2.95, .75, 1, 1.08], [.81, -2.55, 1.8, .8, 1, .95],
      [.885, 1.75, 1.75, .85, 1, 1], [.905, -.6, 2.15, .75, 1, 1.05], [.945, 3, 1.35, .85, 1, 1],
    ],
  },
  // The strike ran down the west side. Living bark holds on the east, and only it still feeds limbs.
  struck_pine: {
    height: 13.46, radius: .59, squeeze: .84,
    stem: (t) => [t * t * 1.2 + .08 * Math.sin(7 * t), 13.46 * t, .26 * t],
    limbs: [
      [.43, .55, 2.35, .25, 0, .95], [.505, -.46, 3.25, .42, 0, 1.1], [.56, .3, 3.7, .5, 0, 1.15], [.645, .95, 2.3, .72, 0, .95],
      [.69, -.35, 3.1, .75, 1, 1.1], [.785, .4, 2.5, .95, 1, 1.05], [.83, -.72, 1.7, 1.05, 1, .95], [.915, .1, 1.5, 2.35, 1, 1.12],
    ],
  },
};
