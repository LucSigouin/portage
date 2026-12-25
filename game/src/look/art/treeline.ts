import * as THREE from 'three';
import { rng } from '../b2/geo.js';
import { crispCopies } from './boughs.ts';

type Spot = [height: number, across: number];
// Twelve spruce, no two with the same outline. `stem` is the line of the trunk, `reach` the length of a bough at that share of
// the crown, `lee` how far one side outgrows the other, `step` how far apart the boughs grow, `hang` how long the branchlets
// under them are, `droop` how far a bough sinks before its tip lifts. In `gaps` a side has lost its limbs between two shares of
// the crown. `twin` sets a second leader beside the first, `spar` leaves a dead top.
interface Habit { foot: number; stem: Spot[]; reach: (t: number) => number; lee?: number; step: number; hang: number; clump: number; droop: number; gaps?: [side: number, from: number, to: number][]; twin?: number; spar?: number }
const club = (t: number, at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));
const HABITS: Habit[][] = [
  [
    // A full one with a hole in its right side and a bent top.
    { foot: 54, stem: [[0, 0], [150, -5], [270, -2], [354, -13]], reach: t => 84 * (1 - t) ** .8, step: 21, hang: 27, clump: 15, droop: .34, lee: .06, gaps: [[1, .34, .47]] },
    // A black spruce: a narrow ragged pole with a club of cones at the top and a skirt that lies on the moss.
    { foot: 54, stem: [[0, 0], [120, 6], [260, 1], [350, 9]], reach: t => 16 + 62 * (1 - t) ** 2.6 + 15 * club(t, .82, .1), step: 17, hang: 22, clump: 11, droop: .62, lee: -.12, gaps: [[-1, .5, .6]] },
    // It stands in the wind: nearly all of its limbs are on the one side.
    { foot: 58, stem: [[0, 0], [130, 3], [250, -9], [359, 1]], reach: t => 8 + 78 * (1 - t) ** .74, step: 24, hang: 24, clump: 19, droop: .22, lee: .46, gaps: [[-1, .22, .36], [-1, .62, .7]] },
    // Two leaders since the first one broke, over a waist without limbs.
    { foot: 84, stem: [[0, 0], [150, 5], [260, 9], [344, 12]], reach: t => 14 + 78 * (1 - t) ** .95 - 26 * club(t, .4, .08), step: 21, hang: 25, clump: 14, droop: .4, lee: -.1, twin: -40, gaps: [[1, .3, .42]] },
  ],
  [
    { foot: 38, stem: [[0, 0], [140, 3], [250, 9], [348, 3]], reach: t => 7 + 56 * (1 - t) ** 1.05, step: 19, hang: 21, clump: 12, droop: .3, lee: -.16, gaps: [[1, .16, .27]] },
    { foot: 58, stem: [[0, 0], [110, -4], [240, 4], [358, -3]], reach: t => 82 * (1 - t) ** .92, step: 22, hang: 24, clump: 16, droop: .42, lee: .14, gaps: [[-1, .38, .52]] },
    // As thin as a bottle brush, and crooked.
    { foot: 48, stem: [[0, 0], [90, 7], [190, -6], [280, 5], [352, 1]], reach: t => 20 + 26 * (1 - t) ** 1.5 + 11 * club(t, .74, .1), step: 15, hang: 19, clump: 10, droop: .55, gaps: [[-1, .28, .37], [1, .56, .64]] },
    { foot: 56, stem: [[0, 0], [120, 5], [230, -3], [352, -13]], reach: t => 6 + 70 * (1 - t) ** .8, step: 22, hang: 24, clump: 15, droop: .3, lee: -.42, gaps: [[1, .1, .24], [1, .5, .6]] },
  ],
  [
    // An old one, dead at the top.
    { foot: 78, stem: [[0, 0], [140, -6], [240, 4], [326, 7]], reach: t => 22 + 72 * (1 - t) ** .7, step: 23, hang: 28, clump: 16, droop: .42, lee: .14, spar: .8, gaps: [[-1, .3, .42]] },
    { foot: 64, stem: [[0, 0], [130, 8], [240, 3], [330, -8]], reach: t => 10 + 78 * (1 - t) ** .66, step: 22, hang: 27, clump: 13, droop: .34, lee: -.36, gaps: [[1, .26, .4], [1, .66, .74]] },
    // Broad and open, sky between its limbs.
    { foot: 70, stem: [[0, 0], [150, 4], [250, -4], [333, 5]], reach: t => 9 + 86 * (1 - t) ** .6, step: 30, hang: 25, clump: 20, droop: .2, lee: .1, gaps: [[-1, .12, .24]] },
    { foot: 92, stem: [[0, 0], [140, -5], [240, -10], [331, -4]], reach: t => 16 + 74 * (1 - t) ** .8, step: 22, hang: 26, clump: 14, droop: .46, lee: .12, twin: 38, spar: .88, gaps: [[-1, .34, .48]] },
  ],
];

// Six white pines, set down limb by limb as a painter would, since limbs dealt out by a rule always end as a ladder. `mast` is
// the line of the trunk, `fork` that of a second one that leaves it, `wind` the side the crown is blown to. A limb is [height,
// reach, rise of its tip, how high its needles stand, the share of it that is bare, 1 if it grows on the fork]. Across is
// measured as the game shows it. They are painted in this order.
type Limb = [height: number, reach: number, rise: number, load: number, bare: number, fork?: number];
interface Pine { mast: Spot[]; fork?: Spot[]; wind: number; limbs: Limb[]; stubs: [height: number, reach: number][] }
const PINES: Pine[][] = [
  [
    { wind: 1, mast: [[0, 0], [110, -9], [200, -5], [290, 20], [340, 40]], stubs: [[82, 22], [98, -30], [118, 24]], limbs: [
      [134, -78, 2, 17, .42], [150, 128, 12, 26, .36], [198, -112, 24, 23, .32], [210, 142, 26, 31, .26],
      [236, 50, 12, 22, -.5], [264, 116, 18, 24, .24], [276, -84, 24, 24, .2], [312, 100, 8, 26, -.06], [324, -58, 16, 21, .05], [336, 30, 6, 17, -.7]] },
    { wind: -1, mast: [[0, 0], [120, 13], [210, 18], [290, 0], [342, -22]], stubs: [[70, -24], [92, 26], [206, 34], [230, 24]], limbs: [
      [112, 80, -10, 16, .46], [140, -138, 8, 27, .36], [162, -56, 14, 21, .1], [212, -144, 26, 32, .28],
      [252, 100, 30, 24, .28], [270, -116, 16, 30, .1], [312, 66, 18, 22, .06], [322, -84, 12, 26, -.1], [334, 18, 4, 18, -.9]] },
  ],
  [
    { wind: 1, mast: [[0, 0], [110, 6], [220, -5], [340, 7]], stubs: [[58, -18], [74, 20], [180, 20]], limbs: [
      [90, -64, 2, 16, .34], [110, 90, 14, 22, .28], [150, -94, 24, 24, .24], [160, 32, 12, 18, -.6], [204, 96, 28, 26, .2],
      [216, -58, 20, 21, .16], [258, 66, 22, 24, .06], [266, -76, 28, 20, .14], [300, 48, 20, 21, -.15], [308, -38, 20, 18, -.2], [328, 14, 12, 17, -.8]] },
    { wind: 1, mast: [[0, 0], [130, -14], [240, -9], [344, 14]], stubs: [[78, 20], [96, -22], [188, -20], [200, 26]], limbs: [
      [88, 60, -8, 14, .45], [132, 100, 14, 24, .28], [152, -72, 14, 20, .28], [226, 86, 22, 25, .14], [240, -98, 26, 23, .16], [254, 30, 14, 18, -.9],
      [282, 96, 16, 26, .08], [294, -56, 20, 20, .06], [322, 58, 10, 21, -.3], [332, -30, 12, 18, -.4]] },
  ],
  [
    // A veteran, blown flat on top, with one long arm out over the water.
    { wind: 1, mast: [[0, 0], [130, 9], [230, 32], [310, 48], [340, 44]], stubs: [[92, -30], [116, 34], [142, -26], [236, 40]], limbs: [
      [152, 118, -4, 16, .46], [180, -158, 20, 25, .3], [214, 178, 18, 36, .22],
      [238, 58, 14, 24, -.6], [262, -96, 24, 17, .4], [282, 160, 18, 22, .26], [310, -124, 20, 27, -.06], [324, 118, 10, 22, -.1], [336, 34, 4, 17, -.9]] },
    { wind: -1, mast: [[0, 0], [120, -10], [210, -28], [290, -60], [342, -75]], fork: [[150, -14], [200, 12], [262, 46], [306, 56]], stubs: [[88, 30], [110, -34], [134, 40]], limbs: [
      [136, -116, -6, 16, .46], [180, 146, 2, 26, .34, 1], [196, -160, 22, 35, .18], [222, -56, 12, 23, -.5], [248, 100, 22, 17, .36, 1],
      [274, -112, 20, 20, .28], [272, -56, 8, 23, -.4, 1], [300, 100, 10, 26, -.02, 1], [325, -90, 12, 26, -.1], [328, 48, 9, 19, -.5]] },
  ],
];
// How wide the game draws each row of pines: a broad tree takes the oldest crown and a slender one the young (`forest.ts`).
// They are painted narrower by as much, so their brushes come out as round as on the trees close by.
const PINE_STRETCH = [1.36, 1.08, 1.84];

// Six birches: the line of the stem, then its limbs as [height, reach, rise, how far the sprays at its end hang, 1 if on the fork].
// They leave the stem steeply, arch over and weep, and the sky shows between one and the next.
interface Birch { stem: Spot[]; fork?: Spot[]; limbs: [height: number, reach: number, rise: number, hang: number, fork?: number][] }
const BIRCHES: Birch[][] = [
  [
    { stem: [[0, 0], [110, -8], [220, -4], [318, 14]], limbs: [
      [112, -60, 36, 42], [136, 80, 48, 54], [180, -86, 54, 48], [212, 54, 42, 40], [240, -48, 44, 46], [262, 66, 34, 48], [284, -32, 26, 34], [300, 26, 18, 32]] },
    { stem: [[0, 0], [100, 9], [210, 12], [312, -14]], limbs: [
      [92, 58, 28, 38], [126, -82, 46, 52], [176, 76, 56, 48], [202, -44, 40, 40], [226, -80, 48, 52], [258, 46, 36, 38], [276, -46, 30, 42], [298, 16, 18, 30]] },
  ],
  [
    { stem: [[0, 0], [110, 6], [230, 2], [314, -12]], limbs: [
      [78, -42, 34, 34], [116, 60, 48, 44], [160, -62, 50, 48], [206, 46, 44, 40], [236, -44, 42, 42], [268, 38, 28, 38], [288, -24, 26, 30], [300, 10, 22, 26]] },
    { stem: [[0, 0], [110, -9], [220, -12], [314, 10]], limbs: [
      [94, 56, 34, 38], [116, -52, 42, 42], [178, 68, 50, 50], [196, -40, 40, 36], [226, -60, 48, 46], [262, 40, 34, 40], [290, -22, 24, 32]] },
  ],
  [
    // It parts into two low down.
    { stem: [[0, 0], [120, -7], [220, -32], [304, -44]], fork: [[104, -7], [170, 20], [250, 38], [302, 34]], limbs: [
      [146, -68, 34, 48], [170, 66, 40, 54, 1], [206, -58, 42, 48], [216, 34, 48, 40], [236, 46, 40, 48, 1], [264, -42, 34, 44], [276, 34, 28, 42, 1], [288, 26, 26, 34], [290, -16, 20, 32, 1]] },
    // It leans over the shore with all its weight on one side.
    { stem: [[0, 0], [110, 10], [210, 30], [308, 36]], limbs: [
      [112, 74, 24, 46], [140, -70, 48, 44], [176, 72, 40, 54], [206, -96, 56, 50], [232, 58, 38, 50], [250, -58, 42, 42], [274, 48, 28, 44], [290, -30, 28, 36], [302, 14, 22, 28]] },
  ],
];

// Between the individual twigs on the shore and the spires of the blue
// ridges, paint a curved crown with three growth habits. Leave a gap between
// neighbouring cells so the first mip levels never borrow a foreign twig.
export function paintTreeline(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const sheet = document.createElement('canvas');
  sheet.width = 2048;
  sheet.height = 1536;
  const p = sheet.getContext('2d');
  if (!p) return null;
  p.lineJoin = p.lineCap = 'round';
  const stroke = (colour: string, w: number, x: number, y: number, a: number, b: number, u: number, v: number) => {
    p.beginPath();
    p.strokeStyle = colour;
    p.lineWidth = w;
    p.moveTo(x,y);
    p.quadraticCurveTo(a,b,u,v);
    p.stroke();
  };
  // Marks of one wash are filled together, dark before light, so a bough is a mass with a broken edge and not a row of strokes.
  const marks: number[][] = [[], [], [], [], []];
  const list = (tone: number) => marks[Math.max(0, Math.min(4, Math.round(tone)))]!;
  // A blade is a tuft of needles: broad where it leaves the limb, bent through (a, b), with a soft narrow end at (u, v).
  const blade = (tone: number, wide: number, x: number, y: number, a: number, b: number, u: number, v: number) => {
    list(tone).push(0, wide, x, y, a, b, u, v);
  };
  const leaf = (tone: number, x: number, y: number, wide: number, long: number, turn: number) => {
    list(tone).push(1, wide, x, y, long, turn, 0, 0);
  };
  const lay = (wash: string[]) => marks.forEach((row, tone) => {
    if (!row.length) return;
    p.beginPath();
    for (let k = 0; k < row.length; k += 8) {
      const wide = row[k + 1]!, x = row[k + 2]!, y = row[k + 3]!, a = row[k + 4]!, b = row[k + 5]!;
      if (row[k]) {
        p.moveTo(x + wide * Math.cos(b), y + wide * Math.sin(b));
        // Drawn the same way round as a blade: two marks that turn against each other would cut a hole where they meet.
        p.ellipse(x, y, wide, a, b, 0, 2 * Math.PI, true);
        continue;
      }
      const u = row[k + 6]!, v = row[k + 7]!, d = .5 * wide / Math.max(.01, Math.hypot(u - x, v - y)), c = (v - y) * d, e = (x - u) * d;
      p.moveTo(x - .7 * c, y - .7 * e);
      p.lineTo(a - c, b - e);
      p.lineTo(u - .3 * c, v - .3 * e);
      p.lineTo(u + .3 * c, v + .3 * e);
      p.lineTo(a + c, b + e);
      p.lineTo(x + .7 * c, y + .7 * e);
      p.closePath();
    }
    p.fillStyle = wash[tone]!;
    p.fill();
    row.length = 0;
  });
  // The shade one bough throws on those beneath it. It falls only where there is a tree already, so it joins the masses and
  // never thickens the outline.
  const shade = (colour: string, strength: number, x: number, y: number, wide: number, tall: number, turn: number) => {
    p.globalCompositeOperation = 'source-atop';
    p.globalAlpha = strength;
    p.fillStyle = colour;
    p.beginPath();
    p.ellipse(x, y, wide, tall, turn, 0, 2 * Math.PI);
    p.fill();
    p.globalAlpha = 1;
    p.globalCompositeOperation = 'source-over';
  };
  // Where the light reaches a crown: it comes softly from above on the left and lies in a few clearings of no fixed place. The
  // patches lie over the limbs, not along them, so the light ends halfway down one bough and goes on over the next.
  const sunlight = (roll: () => number, x: number, y: number, wide: number, tall: number) => {
    const spots = [[x - (.1 + .4*roll())*wide, y + (.16 + .5*roll())*tall, (.44 + .16*roll())*wide, (.24 + .12*roll())*tall, .85]];
    for (let k = 0; k < 4; k++) spots.push([x + (1.4*roll() - .8)*wide, y + (.62 - .46*k + .3*roll())*tall, (.24 + .2*roll())*wide, (.14 + .12*roll())*tall, .4 + .4*roll()]);
    return (u: number, v: number) => {
      let sum = -.3*(u - x)/wide + .3*(v - y)/tall - .16;
      for (const spot of spots) {
        const a = (u - spot[0]!)/spot[2]!, b = (v - spot[1]!)/spot[3]!, d = a*a + b*b;
        if (d < 5) sum += spot[4]!*Math.exp(-d);
      }
      return Math.min(1, sum);
    };
  };
  type Glow = ReturnType<typeof sunlight>;
  // A smooth line through a few points: how far across it is at a height.
  const bent = (line: Spot[]) => (h: number) => {
    let k = 0;
    while (k < line.length - 2 && h > line[k + 1]![0]) k++;
    const [a, x] = line[k]!, [b, y] = line[k + 1]!, before = line[k - 1], after = line[k + 2], t = Math.max(0, Math.min(1.1, (h - a)/(b - a)));
    const slope = (y - x)/(b - a), from = before ? .5*(slope + (x - before[1])/(a - before[0])) : slope, to = after ? .5*(slope + (after[1] - y)/(after[0] - b)) : slope;
    return x + (b - a)*t*(from + t*(3*slope - 2*from - to + t*(from + to - 2*slope)));
  };
  // Wood along such a line, tapering: a dark edge first, then the bark, then the light down its left side.
  const trunk = (line: Spot[], girth: number, tip: number, tones: string[]) => {
    const at = bent(line), low = line[0]![0], high = line[line.length - 1]![0], n = 14;
    for (const [tone, colour] of tones.entries()) {
      const left = [1, .74, .66][tone]!, right = [1, .74, -.12][tone]!;
      p.beginPath();
      for (let k = 0; k <= 2*n + 1; k++) {
        const up = k <= n ? k/n : (2*n + 1 - k)/n, h = low + (high - low)*up, half = .5*(girth + (tip - girth)*up**.8);
        p.lineTo(at(h) + (k <= n ? -left : right)*half, h);
      }
      p.fillStyle = colour;
      p.fill();
    }
  };
  // A spray of birch: a few twigs that hang from the limb, each a string of small leaves, longest in the middle and blown a little
  // aside. The leaves behind are dusk, those in front catch the light on their left.
  const tress = (roll: () => number, wash: string[], x: number, y: number, wide: number, long: number, light: number, drift: number) => {
    shade(wash[0]!, .22, x + 3, y - .8*long, 1.1*wide, .5*long, 0);
    for (const lit of [0, 1]) {
      const strings = Math.max(4, Math.round(wide/2.5));
      for (let j = 0; j < strings; j++) {
        const q = (2*j + 1)/strings - 1 + .3*(roll() - .5), fall = long*(1 - .55*q*q)*(.4 + .8*roll()), sway = drift*(.4 + roll()) + 5*(roll() - .5);
        const beads = Math.max(3, Math.round(fall/(lit ? 3.9 : 6)));
        for (let k = 0; k < beads; k++) {
          const f = (k + .8*roll())/beads, u = x + wide*q*(.62 + .4*f) + sway*f*f + 3.4*(roll() - .5), v = y + 4*(1 - q*q) - fall*f, size = (1.06 - .4*f)*(.75 + .5*roll());
          if (lit) { if (roll() < .86) leaf(light + 1.05 - 1.3*f - .42*q + .9*(roll() - .5), u, v, 2.3*size, 3.5*size, .9*(roll() - .5) + .3*q); }
          else if (roll() < .8) leaf(light - 1.05 - .6*f - .2*q, u + 1.5, v - 1, 3.7*size, 5.4*size, .4*q);
        }
      }
      lay(wash);
    }
  };
  // One cloud of needles on a pine limb, from one share of the limb to another: thin where it starts, heavy in the middle, drawn out to a
  // point at its end. It is flat beneath, and above it ends in brushes that are swept up and out. A brush lies flatter the nearer it is to
  // the tip, and one on the side the wind comes from is blown back over its limb.
  const plume = (roll: () => number, wash: string[], at: (f: number) => [number, number], from: number, to: number, reach: number, lift: number, load: number, steep: number, light: number, size: number, glow: Glow) => {
    const s = Math.sign(reach), run = Math.abs(reach*(to - from)), beat = 6.28*roll(), lumps = .8 + run/(40*size), full = .3 + .3*roll();
    // The broader the game draws a tree, the flatter its needles lie: so they are neither upright here nor lashes there.
    const flat = size**.7;
    // The light lies on the shoulders of its lumps, and between two of them is a dark notch.
    const lump = (g: number) => Math.sin(6.28*lumps*g + beat);
    const thick = (g: number) => load*Math.min(1, .12 + g/full)*(1 - .9*Math.max(0, (g - full)/(1 - full))**1.15)*(.78 + .36*lump(g));
    const [mx, my] = at(from + .5*(to - from));
    shade(wash[0]!, .46, mx + 5, my + lift - .8*load, .48*run, .8*load, s*.08);
    for (const row of [0, 1, 2]) {
      const brushes = Math.round(run/(size*[8, 7, 9.5][row]!)) + 2;
      for (let j = 0; j < brushes; j++) {
        const g = Math.min(1, (j + roll())/brushes), high = thick(g), [x, y] = at(from + g*(to - from));
        const up = [.4, .3, -.06][row]! + [.36, .42, .32][row]!*roll(), u = x + 6*(roll() - .5), v = y + lift + high*up - 2;
        const turn = steep*(1 - .62*g) + .7*(roll() - .5) + .3*up, long = size*(12.5 + .16*load)*(.7 + .6*roll())*(1.06 - .3*g);
        const lit = Math.min(3.7, light + [.7, 1.35, .3][row]! + 1.1*(up - .3) + .55*lump(g + .12/lumps) + glow(u, v)*[.7, 1.1, .4][row]! + .9*(roll() - .5));
        for (let k = 0; k < 6; k++) {
          const q = (k + roll())/3 - 1, a = turn + (1 - .45*g)*q, far = long*(1 - .38*q*q)*(.75 + .5*roll()), c = s*Math.cos(a)*flat, e = Math.sin(a)/flat, sweep = .14*far;
          // The needles bend up to the light. A brush is one stroke of colour, a little darker on its lower side.
          blade((row ? lit : lit - .85) + .3*q, size*(row ? 4.8 : 6.4), u - 2*c, v - 2*e, u + .55*far*c + .35*sweep*s, v + .55*far*e - .5*sweep, u + far*c, v + far*e + .4*sweep);
        }
      }
      lay(wash);
    }
  };
  // A spruce bough from the side. The limb sinks and lifts again at its growing tip. Branchlets hang under it in tufts, longer
  // and shorter, darkest where they hang deepest, and overlapping sprigs along its back catch the light.
  const spray = (roll: () => number, wash: string[], x: number, y: number, u: number, v: number, sag: number, deep: number, light: number, sun = 1, clump = 15, lift = 3, glow?: Glow) => {
    const s = u < x ? -1 : 1, run = Math.abs(u - x), beat = 6.28*roll();
    const along = (f: number) => y + (v - y)*f*(2 - f) - sag*f*(1 - f) + lift*f**4;
    const tuft = (f: number) => .5 + .5*Math.sin(6.28*f*run/clump + beat);
    if (deep > 12 && run > 14) shade(wash[0]!, .4, x + .5*(u - x), along(.5) - 1.04*deep, .46*run, .36*deep, Math.atan2(v - y, u - x) + (s < 0 ? Math.PI : 0));
    for (const coat of [0, 1]) {
      const tufts = Math.max(1, Math.round(run / clump * (coat ? 1.5 : 1.3))), half = 1.05 / tufts;
      for (let j = 0; j < tufts; j++) {
        const f = (j + .5 + .5*(roll() - .5)) / tufts, long = deep * (1 - .48*f) * (.5 + .8*roll()) * (coat ? .5 : 1);
        const out = s*long*(.12 + .36*f + .2*roll()), a = x + (u - x)*f + out, b = along(f) - long, lit = light + .5 + .35*f + .6*(roll() - .5) + (glow ? .7*glow(x + (u - x)*f, along(f)) : 0);
        for (let k = 0; k < 7; k++) {
          // The shoots of a tuft start along the limb and draw together below it. Its near side is a wash lighter.
          const q = (k + roll())/3.5 - 1, g = Math.max(0, Math.min(1, f + q*half)), c = x + (u - x)*g, d = along(g);
          const w = a + .34*(c - a) + 2*(roll() - .5), h = b + long*(.42*q*q + .16*roll());
          blade(coat ? lit - .5*q*s : light - (glow ? 1.25 : 1.5) + .4*f, coat ? 5.6 : 7.4, c, d + 2, c + .4*(w - c) + .16*out, d - .45*(d - h), w, h);
        }
      }
    }
    // Single shoots hang loose between the tufts and break the hem.
    for (let j = 0; j < run/6; j++) {
      const f = roll(), a = x + (u - x)*f, b = along(f), long = deep * (1 - .4*f) * (.4 + .75*roll()), out = s*long*(.2 + .4*roll());
      blade(light - 1.1 + .9*roll() + .4*f, 4.6, a, b, a + .35*out, b - .5*long, a + out, b - long);
    }
    const sprigs = Math.max(2, Math.round(run / 3.8));
    for (let j = 0; j < sprigs; j++) {
      const f = (j + roll()) / sprigs, a = x + (u - x)*f, b = along(f), long = (8 + 7*roll()) * (.6 + .5*Math.min(1, run/40));
      const drop = (3 + 9*roll()) * (1 - .8*f);
      // The light breaks up along the back of a limb. An even one would draw a bright bar across the tree.
      blade(light + .45 + (glow ? .1*f + sun*glow(a, b) : (.95 + .75*f)*sun) + (glow ? 1.5 : 1.1)*(tuft(f) - .5) + .6*(roll() - .5), 5.2, a - s*2, b + 1.5, a + s*.5*long, b + 2.6 - .2*drop, a + s*long, b + 1 - drop + .3*lift*f);
    }
    lay(wash);
  };
  for (let form = 0; form < 3; form++) for (let cell = 0; cell < 8; cell++) {
    const roll = rng(305 + 13*cell + form * 541);
    const pine = cell === 4 || cell === 5, birch = cell >= 6;
    const wash = birch
      ? (cell === 6 ? ['#75471f','#af6a25','#da8f2c','#f2b741','#ffda78'] : ['#6b5629','#a87d2a','#d3a030','#f0bf44','#ffe07f'])
      : pine ? [['#1a3029','#1f402f','#325a3d','#4a7049','#6f8f56'], ['#1e3128','#28452f','#40603a','#5a7646','#7f9554']][cell - 4]!
      : [['#142724','#1f3c30','#29503c','#3d6b48','#648a52'], ['#1a2f33','#213c3b','#2c514b','#3e6b5f','#5f8c78'],
        ['#1a2a1f','#27412c','#365838','#4f7442','#76904f'], ['#172a2e','#1e393a','#294e48','#3b695b','#5d8a6b']][cell]!;
    p.save();
    p.translate(cell*256+128, sheet.height - form*384 - 8);
    p.scale(1,-1);
    p.beginPath();
    p.rect(-123,0,246,368);
    p.clip();
    if (pine) {
      const { mast, fork, wind, limbs, stubs } = PINES[form]![cell - 4]!, stretch = PINE_STRETCH[form]!, bark = ['#2b2522', '#6b4836', '#a06a48'];
      const glow = sunlight(roll, 0, 250, 86*stretch, 110), stem = bent(mast), other = fork && bent(fork);
      p.scale(1/stretch, 1);
      // The lower limbs died in the shade long ago and broke off.
      for (const [h, reach] of stubs) {
        const x = stem(h), lift = 5 + 7*roll();
        stroke(bark[0]!, 3.4, x, h, x + .6*reach, h - 2, x + reach, h + lift);
        if (roll() < .6) stroke(bark[0]!, 1.8, x + .55*reach, h + .2*lift, x + .7*reach, h + .5*lift, x + .72*reach, h + lift + 7);
      }
      if (fork) trunk(fork, 8, 3, bark);
      trunk(mast, form === 1 ? 9 : 12, 3, bark);
      for (const [h, reach, rise, load, bare, second] of limbs) {
        const s = Math.sign(reach), x = (second && other ? other : stem)(h), sink = (.05 + .09*roll())*Math.abs(reach), tip = 7 + 6*roll();
        // It leaves the trunk level, sinks under its load and lifts at its tip.
        const at = (f: number): [number, number] => [x + reach*f, h + (rise - tip)*f - sink*Math.sin(Math.PI*f) + tip*f**3];
        p.beginPath();
        p.strokeStyle = bark[0]!;
        p.moveTo(x, h - 2);
        for (let k = 1; k < 8; k++) p.lineTo(...at(k/8));
        p.lineWidth = 2.2 + .022*Math.abs(reach);
        p.stroke();
        if (bare > .2) {
          // A fork or two goes up from it into the needles.
          for (const f of [bare*.75, bare + .2]) {
            const [u, v] = at(f), [a, b] = at(f + .24);
            stroke(bark[0]!, 1.9, u, v, u + .3*(a - u), v + 2, a, b + .4*load);
          }
        }
const steep = wind === s ? .72 : 1.1, light = 1.1 + .3*(h - 220)/130 - .12*s, long = Math.abs(reach), size = Math.sqrt(stretch)*(form === 1 ? 1 : .94);
        // Two or three clouds share a limb. One lies behind the others, higher and nearer the trunk, and no two are as heavy.
        if (long > 60) plume(roll, wash, at, bare*.7 - .06, .5 + .2*roll(), reach, load*(.3 + .34*roll()), load*(.5 + .3*roll()), steep, light - .6, size, glow);
        plume(roll, wash, at, bare, 1, reach, 0, load, steep, light, size, glow);
        if (long > 84) plume(roll, wash, at, bare + .02 + .3*roll(), .76 + .14*roll(), reach, -load*(.2 + .25*roll()), load*(.34 + .2*roll()), .6*steep, light + .1, size, glow);
      }
      p.restore();
      continue;
    }
    if (birch) {
      const { stem: line, fork, limbs } = BIRCHES[form]![cell - 6]!, bark = ['#68503d', '#c9a27a', '#f3dcb4'];
      const stem = bent(line), other = fork && bent(fork), drift = 7*(roll() - .5);
      if (fork) trunk(fork, 5.5, 2, bark);
      trunk(line, 8, 2, bark);
      for (const [h, reach, rise, hang, second] of limbs) {
        const x = (second && other ? other : stem)(h), s = Math.sign(reach), light = 1.3 + .5*(h - 200)/120 - .3*(x + reach)/70 + .5*(roll() - .5);
        const at = (f: number): [number, number] => [x + reach*(f + .16*Math.sin(Math.PI*f)*-1), h + 1.15*rise*(1 - (1 - f)**1.7)];
        const [a, b] = at(.55), [u, v] = at(1);
        stroke('#7a5b42', 2.9, x, h, x + .2*reach, h + .55*rise, a, b);
        stroke('#7a5b42', 1.8, a, b, .5*(a + u), v + 1, u, v - 3);
        // The sprays hang from the outer half of the limb, the longest near its end, and one trails beyond it.
        // Twigs rise from it, and the sprays hang from them at every height, so that no limb ends as a shelf. Those nearer the stem are in the shade.
        const count = 3 + Math.round(Math.abs(reach)/19);
        for (let k = 0; k < count; k++) {
          const f = .16 + .88*k/(count - 1), [c, d] = at(Math.min(1, f)), end = k === count - 1, up = end ? 2 : 26*roll()**1.4, aside = 9*(roll() - .5) + (end ? 4*s : 0);
          if (up > 9) stroke('#7a5b42', 1.3, c - 3*s, d - 3, c, d + .6*up, c + aside, d + up);
          tress(roll, wash, c + aside, d + 3 + up, 8 + 8*roll(), hang*(end ? 1.05 : .36 + .62*roll()), light - (f < .4 ? .55 : 0) + .012*up, drift + 3*s);
        }
      }
      p.restore();
      continue;
    }
    const habit = HABITS[form]![cell]!, { foot, step, gaps = [], twin = 0, spar = 1 } = habit, bark = ['#2b2623', '#5d4231', '#8d6041'];
    const stem = bent(habit.stem), top = habit.stem[habit.stem.length - 1]![0], glow = sunlight(roll, stem(200), foot + .5*(top - foot), 80, .5*(top - foot));
    // The second leader swings out of an old break and has outgrown a dead first one.
    const broken = foot + .42*(top - foot), high = top - (spar < 1 ? 20 : 10), second = twin ? bent([[broken, stem(broken)], [broken + 40, stem(broken) + .8*twin], [high, stem(high) + twin]]) : stem;
    if (twin) trunk([[broken, stem(broken)], [broken + 40, second(broken + 40)], [high, second(high)]], 5, 2, bark);
    trunk(habit.stem, 8, 2, bark);
    // A dead top keeps a few broken silver stubs over the last green whorl, no two alike.
    if (spar < 1) for (const [up, reach] of [[.08, 17], [.34, -13], [.5, 8]] as const) {
      const h = foot + (top - foot)*(spar + (1 - spar)*up), x = stem(h);
      stroke('#4b443d', 2.6, x, h, x + .7*reach, h - 2, x + reach, h + (reach > 0 ? 9 : -6)*(.6 + .6*roll()));
    }
    // Each side grows by itself: here two boughs crowd together, there one is missing, and none stands level with one across the stem.
    const boughs: { h: number; t: number; s: number; long: number }[] = [], crown = (top - foot)*(twin ? 1 : spar);
    for (const s of [-1, 1]) for (let h = foot + step*(.9*roll() - .2); h < foot + crown - 7;) {
      const t = (h - foot)/(top - foot), kept = !(t > spar && s*twin < 0) && !gaps.some(([side, from, to]) => side === s && t > from && t < to);
      const long = habit.reach(t)*Math.min(1, .1 + ((twin ? 1 : spar) - t)/.17)*(1 + s*(habit.lee ?? 0))*(.5 + .74*roll())*(t < .1 ? .6 + .4*roll() : 1);
      if (kept) boughs.push({ h, t, s, long });
      else if (long > 26) stroke(bark[0]!, 2.2, stem(h), h, stem(h) + s*8, h - 3, stem(h) + s*(12 + 9*roll()), h - 5 + 6*roll());
      h += step*(1 - .5*t)*(.45 + 1.1*roll());
    }
    boughs.sort((one, two) => one.h - two.h);
    for (const [k, { h, t, s, long }] of boughs.entries()) {
      const on = twin && t > .46 && (k % 4 > 1 || t > spar), x = on ? second(h) : stem(h), span = Math.max(5, Math.min(114 - x*s, on ? .66*long : long));
      // Old boughs sink, those in the middle lie level, and the young ones by the top still climb. One in six goes its own way.
      const own = roll() < .17 ? .3*roll() : 0, fall = habit.droop*(1.25 - 1.7*t)*(.55 + .9*roll()) - own;
      const tip = Math.max(20, h - span*fall), lift = 3 + (4 + 10*roll())*Math.min(1, span/50);
      const light = 1.22 + .4*t - .16*s + .7*(roll() - .5), deep = habit.hang*(1 - .52*t)*(.72 + .56*roll())*Math.min(1, .45 + span/60);
      const sag = 5 + .16*span*roll();
      stroke(bark[0]!, 3.4 - 2*t, x, h, x + .3*s*span, h + .5*(tip - h) - .3*sag, x + .6*s*span, h + .84*(tip - h) - .24*sag);
      // A long limb is not one fringe from end to end. It forks: one arm drops away early, behind and in the shade, the other goes on.
      const fork = span > 34 && roll() < .8 ? .3 + .26*roll() : 0;
      if (fork) {
        const u = x + s*span*fork, v = h + (tip - h)*fork*(2 - fork) - sag*fork*(1 - fork), over = roll() < .3, far = span*(.3 + .34*roll());
        const w = v + (over ? .16 + .2*roll() : -.3 - .42*roll())*far;
        stroke(bark[0]!, 1.8, u, v, u + .5*s*far, v + .3*(w - v), u + .8*s*far, v + .8*(w - v));
        spray(roll, wash, u, v, u + s*far, Math.max(16, w), 4, deep*(over ? .6 : .86), light - (over ? -.1 : .5), .8, .8*habit.clump, lift, glow);
        spray(roll, wash, x - 4*s, h, x + s*span, tip, sag, deep*(.66 + .2*roll()), light, .95, habit.clump, lift, glow);
      } else spray(roll, wash, x - 4*s, h, x + s*span, tip, sag, deep, light, .95, habit.clump, lift, glow);
      // Boughs also come toward the eye. They are short from here and hang over the stem and the dark behind it, which makes the crown round.
      if (span > 16 && roll() < .72) {
        const near = span*(.26 + .34*roll()), side = roll() < .5 ? -1 : 1, from = x - side*near*(.3 + .4*roll());
        spray(roll, wash, from, h - 4, from + 1.5*side*near, h - 8 - 20*roll()**2, -5, deep*(.7 + .5*roll()), 1.3 + .4*t - .16*side + .5*(roll() - .5), .8, habit.clump, 2, glow);
      }
    }
    // The growing leader: a thin candle with a few short shoots, bent as the stem is.
    for (const line of spar < 1 ? twin ? [second] : [] : twin ? [stem, second] : [stem]) {
      const end = line === stem ? top : high;
      for (let k = 0; k < 9; k++) {
        const h = end - 26 + 3.4*k, s = k % 2 ? 1 : -1, long = (11 - k)*(.7 + .5*roll());
        blade(1.6 - .5*s + .6*(roll() - .5), 4, line(h), h, line(h) + .5*s*long, h + 1, line(h) + s*long, h + 1 + 4*roll());
      }
      blade(1.8, 3.4, line(end - 18), end - 18, line(end - 8), end - 8, line(end), end + 5);
      lay(wash);
    }
    p.restore();
  }
  // The low growth at the foot of a stand. No two of the eight have the same outline: some are a bank of willow, some an alder
  // thicket with a gap in it, some a few young trees over low dogwood. A card is drawn almost three times as wide as it is
  // tall, so paint it in those proportions.
  const washes: Record<string, string[]> = {
    alder: ['#26352a','#314133','#414f30','#526135','#6f7f3a'], willow: ['#28382f','#35483a','#495c3d','#607246','#7f8f52'],
    moss: ['#1f3029','#2b4133','#3c5638','#54703f','#7b8f4c'], dogwood: ['#33291f','#4f3a2a','#6b492e','#866036','#a57d46'],
    gold: ['#433923','#63512d','#866c2e','#a57831','#c9994a'], blue: ['#1a2f33','#213d3b','#2d544c','#40705f','#78a386'],
    pine: ['#1f3329','#2a4631','#3c5c38','#547641','#7f9650'],
  };
  // The heights of the clumps behind and in the middle, from left to right, and what grows there: a(lder), w(illow), m(oss
  // green alder), d(ogwood), g(old), and S or P for a young blue or green spruce, B for a birch sapling.
  const banks: [back: number[], what: string, middle: number[], what: string, low: string][] = [
    [[78, 116, 88, 64, 50], 'aSamw', [70, 52, 74, 58, 40], 'mawaw', 'awamw'],
    [[56, 68, 94, 118, 80], 'wwaBa', [44, 70, 60, 82, 62], 'wmaaw', 'dawma'],
    [[98, 82, 60, 66, 90], 'mawaP', [66, 50, 34, 52, 70], 'aamwa', 'mawda'],
    [[54, 66, 84, 124, 92], 'waaSP', [48, 40, 66, 74, 60], 'dwaam', 'wamaw'],
    [[84, 106, 76, 62, 70], 'BBawm', [58, 76, 52, 60, 36], 'wamaw', 'mwadw'],
    [[50, 96, 120, 108, 70], 'gPBgS', [62, 48, 80, 56, 66], 'agmga', 'gamga'],
    [[76, 122, 98, 60, 64], 'aSmgd', [76, 60, 44, 66, 48], 'mgadg', 'agmdg'],
    [[58, 74, 112, 116, 80], 'gdBgm', [46, 72, 64, 50, 74], 'mgPga', 'gdamg'],
  ];
  const named: Record<string, string> = { a: 'alder', w: 'willow', m: 'moss', d: 'dogwood', g: 'gold', S: 'blue', P: 'pine', B: 'gold' };
  for (const [tile, [back, first, middle, second, low]] of banks.entries()) {
    const roll = rng(2043 + 71*tile);
    p.save();
    p.translate(tile*256+128,376);
    p.scale(1,-2.6);
    p.beginPath();
    p.rect(-123,0,246,141);
    p.clip();
    for (const row of [0, 1, 2]) for (let i = 0; i < 5; i++) {
      const what = [first, second, low][row]![i]!, wash = washes[named[what]!]!, x = -74 + 37*i + (row === 1 ? 9 : 0) + 15*(roll() - .5);
      const tall = [back[i]!, middle[i]!, 30 + 16*roll()][row]!*(.92 + .16*roll());
      if (what === 'S' || what === 'P') {
        // A sapling is a spruce of the sheet above, at a third of its size.
        const size = tall/262, hand = roll() < .5 ? -1 : 1;
        p.save();
        p.translate(x, 0);
        p.scale(size, size);
        stroke('#332e29', 7, 0, 0, 6*hand, 120, 0, 262);
        for (let k = 0; k < 26; k++) {
          const t = k/25, s = k%2 ? -hand : hand, span = 8 + 96*(1 - t)**.9*(.5 + .8*roll());
          spray(roll, wash, 0, 34 + 226*t, s*span, 34 + 226*t - span*(.16 + .3*roll()), 12, 30 - 15*t, .8 + .9*t + .3*s);
        }
        p.restore();
        continue;
      }
      if (what === 'B') {
        // A young birch leans out of the thicket: a pale stem, a few thin arms and loose leaves with the sky between them.
        const lean = 22*(roll() - .5), stem = (f: number): [number, number] => [x + lean*f*f, tall*1.04*f];
        stroke('#8d7358', 2.6, x, 0, x, .5*tall, ...stem(1));
        stroke('#d9c09a', 1.3, x - .4, 0, x - .4, .5*tall, ...stem(.96));
        for (let k = 0; k < 11; k++) {
          const f = .34 + .66*k/10, [c, d] = stem(f), s = k%2 ? 1 : -1, reach = s*(26*(1.12 - f) + 5)*(.6 + .7*roll()), rise = (5 + 7*roll())/2.6;
          stroke('#6a5138', 1.1, c, d, c + .5*reach, d + rise, c + reach, d + .6*rise);
          for (let n = 0; n < 34; n++) {
            const g = roll()**.7, hang = roll()**1.5;
            leaf(1.5 + 1.1*f + .9*(roll() - .5) - .5*s - 1.2*hang, c + reach*g*1.1 + 5*(roll() - .5), d + rise*g + 1 - 8*hang, 2 + roll(), 1.1 + .5*roll(), 3*roll());
          }
          lay(wash);
        }
        continue;
      }
      const wide = (what === 'w' ? 26 : 21) + 13*roll(), willow = what === 'w', red = what === 'd', twig = red ? '#663b2c' : wash[0]!;
      // Each clump throws its shade on the row behind it.
      shade('#26352a', .3, x - 3, .5*tall, 1.25*wide, .62*tall, 0);
      for (let j = 0; j < 14; j++) leaf(j%3 ? 0 : 1, x + 1.5*wide*(roll() - .5), tall*.62*roll(), 8, 9, 0);
      lay(wash);
      const shoots = willow ? 13 : 9;
      for (let j = 0; j < shoots; j++) {
        const q = (2*j + 1)/shoots - 1 + .26*(roll() - .5), u = x + q*wide*(willow ? 1.25 : 1), v = tall*(1 - (willow ? .62 : .46)*q*q)*(.62 + .38*roll());
        stroke(twig, red ? 1.8 : 1.5, x + 5*q, 0, x + .4*q*wide, .7*v, u, v + 2);
        if (willow) {
          // Willow is all long wands: they arch out and over, and narrow leaves clothe them from the middle to the drooping tip.
          for (let k = 0; k < 26; k++) {
            const f = .26 + .8*(k + roll())/26, arch = 1 - (1 - f)**1.8, a = x + 5*q + (u - x - 5*q)*f**1.3 + 7*q*f**4, d = v*arch - 5*Math.max(0, f - .8)*Math.abs(q)/.2;
            leaf(.7 + .3*row + 1.5*f + .5*(roll() - .5) - .5*q, a + 3*(roll() - .5), d + 2*(roll() - .5), 1.1 + .5*roll(), 3.3 + 1.6*roll(), -q*(.5 + 1.1*f) + .5*(roll() - .5));
          }
        } else for (let k = 0; k < 24; k++) {
          // A shoot leans out of the clump and ends in a tuft of leaves with the light on its crest. The first leaves clothe the shoot.
          const along = k < 9 ? .34*(1 - k/9) : 0, turn = 6.28*roll(), r = Math.sqrt(roll()), c = r*Math.cos(turn), up = r*Math.sin(turn), big = red ? .8 : 1;
          leaf(1 + .3*row + 1.5*up - .5*c - 3*along + .5*(roll() - .5), u - .5*along*q*wide + 10*c, v*(1 - along) - 5 + 8*up*(red ? .7 : 1), (1.7 + .9*roll())*big, (2.4 + 1.2*roll())*big, turn);
        }
        lay(wash);
      }
    }
    p.restore();
  }
  const atlas = new THREE.CanvasTexture(sheet);
  atlas.premultiplyAlpha = true;
  atlas.generateMipmaps = false;
  atlas.mipmaps = crispCopies(sheet, () => 1);
  return atlas;
}
