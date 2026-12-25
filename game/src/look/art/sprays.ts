/** Painted sprigs, shared by the near ground and the lower storey of the
 * forest. Each square holds one side of a plant. The other sides are
 * shorter, irregular, and often a different species. */
import { paintConiferTip } from './conifer-tips.ts';
import * as THREE from 'three';
import { seededRandom } from '../scatter.ts';

export const SPRAY = {
  grass: 0, oats: 1, fern: 2, sedge: 3, daisy: 4, fireweed: 5, bell: 6, goldenrod: 7,
  willow: 8, sumac: 9, spruce: 10, cedar: 11, alder: 12, thorn: 13, bracken: 14, rush: 15,
  cattail: 16, coppice: 17, dogwood: 18, snag: 19,
  iris: 20, trillium: 21, lichen: 22, juniper: 23,
  jackpine: 24, tamarack: 25, hazel: 26, rowan: 27,
  buttress: 28, windfall: 29, briar: 30, rootwood: 31,
  hobblebush: 32, osier: 33, sweetfern: 34, witchhazel: 35,
  silverSpur: 36, bentSpur: 37, blackSpur: 38, forkedSpur: 39,
  blueberry: 64, bearberry: 65,
} as const;
// Alternate drawings keep the same species, pollinators and range.
export const SPRAY_INK = {
  ...SPRAY,
  fireweedBud: 40, fireweedSeed: 41, fernCurl: 42, brackenCurl: 43,
  spruceGap: 44, spruceShelf: 45, cedarFork: 46, tamarackGold: 47,
  scaleOld: 48, scaleNew: 49, needleOld: 50, needleNew: 51,
  pineOld: 52, pineNew: 53, larchGreen: 54, larchGold: 55,
  juniperTip: 56, juniperBud: 57, juniperCone: 58, juniperRipe: 59,
  birchSpur: 60, birchFork: 61, birchLean: 62, birchYoung: 63,
  blueberryTurn: 66, shallows: 67,
  sumacHigh: 68, sumacLow: 69, rowanBare: 70, dogwoodTurn: 71,
  inlet: 72, margin: 73,
  blueberryWine: 74, blueberryRust: 75,
  trilliumPair: 76, trilliumLone: 77, crowberry: 78, cinquefoil: 79,
  // Whole beds of low growth, as they look from across a meadow.
  swaleSedge: 80, swaleStraw: 81, swaleHeath: 82, swaleBloom: 83,
} as const;
// The last row dresses the same roots with grain and three small sprays.
export const BARK = Math.ceil(Object.keys(SPRAY_INK).length / 4) * 4;
export const ROWS = BARK / 4 + 1;
export type Spray = keyof typeof SPRAY;
type Drawing = keyof typeof SPRAY_INK;

type Pen = CanvasRenderingContext2D;
type Roll = () => number;
const ink = '#243d39';

function line(p: Pen, colour: string, width: number, ...points: number[]): void {
  p.beginPath();
  p.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) p.lineTo(points[i], points[i + 1]);
  p.strokeStyle = colour;
  p.lineWidth = width;
  p.stroke();
}

function fill(p: Pen, colour: string, edge = 0, pen = ink): void {
  p.fillStyle = colour;
  p.fill();
  if (edge) {
    p.lineWidth = edge;
    p.strokeStyle = pen;
    p.stroke();
  }
}

function dab(p: Pen, x: number, y: number, w: number, h: number, a: number, colour: string, width = 0): void {
  p.beginPath();
  p.ellipse(x, y, w, h, a, 0, Math.PI * 2);
  fill(p, colour, width);
}

function leaf(p: Pen, x: number, y: number, dx: number, dy: number, size: number, colour: string, edge = 1.6): void {
  const k = size / Math.hypot(dx, dy);
  p.beginPath();
  p.moveTo(x, y);
  p.quadraticCurveTo(x + dx * .33 + dy * k, y + dy * .33 - dx * k, x + dx, y + dy);
  p.quadraticCurveTo(x + dx * .58 - dy * k, y + dy * .58 + dx * k, x, y);
  fill(p, colour, edge);
}

// Wild oats. The culms bow under the grain, and the husks hang from
// alternating branchlets. Keep the dark thatch low against the soil.
function oats(p: Pen, r: Roll): void {
  const straw = ['#666031', '#949044', '#ad8743', '#c1a755', '#8a763a'];
  for (let i = 0; i < 25; i++) {
    const x = (r() - .5) * 76;
    const dx = (r() - .5) * 120 + x * .45;
    const h = 41 + r() * (137 - Math.abs(dx));
    const w = 1.7 + 4.8 * r();
    p.beginPath();
    p.moveTo(x - w, -4);
    p.quadraticCurveTo(x + dx * .2 - w, h * 1.45, x + dx, h * .82);
    p.quadraticCurveTo(x + dx * .28 + w, h * 1.32, x + w, -4);
    fill(p, straw[i % 5], i % 3 ? 1.2 : 1.9, '#433d26');
    if (!(i % 3)) line(p, '#e3c977', 1.4, x, 0, x + dx * .17, h * .57, x + dx * .39, h * .84);
  }
  for (const [x, dx, height] of [[-18,-58,165], [-10,-18,213], [2,14,147], [21,35,196], [25,72,129]]) {
    const at = (t: number) => [x + dx * t * t, height * t * (1.73 - .73 * t)];
    const points = Array.from({length: 12}, (_,i)=>at(i / 11)).flat();
    line(p, '#564521', 4, ...points);
    line(p, '#d9b86c', 2.1, ...points);
    for (let i = 0; i < 6; i++) {
      const [a,b] = at(.64 + i * .072);
      const reach = (i % 2 ? -1 : 1) * (8 + r() * 9);
      const y = b + 5 + r() * 7;
      line(p, '#80602c', 1.8, a,b,a + reach * .76,y,a + reach,y - 2);
      leaf(p, a + reach, y, reach * .26, -13 - r() * 10, 5, i % 3 ? '#d5a352' : '#f5d998', 1.4);
      line(p, '#f2d590', 1.1, a + reach,y - 1, a + reach * 1.28,y - 13);
    }
  }
}

// Bunchgrass keeps its stalks together at the ground and opens into
// a loose curve. A few overwintered blades lie beneath the new growth.
function bunchgrass(p: Pen, r: Roll): void {
  const tones = ['#354d34','#567039','#71883e','#789344','#a9b455','#c3a55c'];
  for (let i=0;i<44;i++) {
    const x = (r()-.5)*72;
    const side = r() < .43 ? -1 : 1;
    const dx = side*(9+r()*78);
    const tip = Math.min(113,Math.max(-113,x+dx));
    const high = (82+r()*139)*(1-.0049*Math.abs(dx))*(i<26 ? 1 : .51);
    const drop = high*(.26+.6*r()) + .22*(88-Math.abs(dx));
    const shoulder = x+dx*(.21+.3*r());
    const width = 2+4*r();
    const tint = i<26 ? 1+Math.floor(4*r()) : i%4 ? i%3 : 5;
    p.beginPath();
    p.moveTo(x-width,-5);
    p.bezierCurveTo(x-width,high*.49,shoulder-width,high*1.26,tip,drop);
    p.bezierCurveTo(shoulder+width,high*1.25,x+width,high*.45,x+width,-5);
    fill(p,tones[tint],1.1,'#30432b');
    if (i%3===1) {
      p.beginPath();
      p.moveTo(x,0);
      p.bezierCurveTo(x,high*.49,shoulder,high*1.26,tip,drop);
      p.lineWidth=1.55;
      p.strokeStyle='#e0d478b3';
      p.stroke();
    }
  }
}

// Plants are drawn from the root up. A broad blade has a second, lit fold.
function blades(p: Pen, r: Roll, kind: Spray, height = 1): void {
  const wet = kind === 'rush' || kind === 'sedge';
  const greens = wet ? ['#385948', '#51794e', '#8d9e50', '#b5bd61']
    : ['#456844', '#718f49', '#8b9f4a', '#c1bd60'];
  for (let i = 0; i < 28; i++) {
    const s = r() < .5 ? -1 : 1;
    const x = (r() - .5) * 68, end = x + s * (8 + r() * (wet ? 52 : 77 * (.25 + .75 * height)));
    const h = (90 + r() * 122) * (1 - Math.abs(end) * .005) * height * (i > 18 ? .63 : 1);
    const bend = .15 + r() * .43;
    const w = 3 + r() * 6;
    const mid = x + (end - x) * bend;
    // Ribbon-like sedge leaves curl at different heights. Older leaves
    // hang outside the new spears and show their faded undersides.
    const old = wet && i >= 18;
    const reach = wet ? end + s * (old ? 25 : 8) : end;
    const tip = old ? h * (.22 + .28 * bend) : h;
    const high = wet ? h * (old ? 1.56 : 1.1) : h * .9;
    const width = wet ? w * .67 : w;
    const fold = (d: number) => {
      p.bezierCurveTo(x + d, h * .49, mid + d, high, reach, tip);
    };
    p.beginPath();
    p.moveTo(x - width, -5);
    fold(-width);
    p.bezierCurveTo(mid + width, high, x + width, h * .49, x + width, -5);
    fill(p, old && i % 3 === 0 ? '#998240' : greens[(i + (i > 17 ? 2 : 0)) % 4], 1.2, '#334a34');
    if (width > 3) {
      p.beginPath();
      p.moveTo(x, 0);
      fold(0);
      p.lineWidth = 1.5;
      p.strokeStyle = '#e3d687ab';
      p.stroke();
    }
  }
  if (wet) {
    for (let i = 0; i < 4; i++) {
      const x = (r() - .5) * 144, y = (122 + r() * 80) * height;
      line(p, '#485234', 3.3, x * .12, 4, x * .66, y * .67, x, y);
      if (kind === 'sedge') continue;
      for (let j = 0; j < 8; j++) {
        const s = j % 2 ? 1 : -1;
        const t = j / 8;
        leaf(p, x * (1 - .13 * t), y - 43 * t, x * .1 + s * (5 + t * 6), 12, 6,
          j % 2 ? '#cc9b43' : '#f1d780', 1);
      }
    }
  }
}

function fronds(p: Pen, r: Roll, rust: boolean, curled = false): void {
  // Stroke the rachis along an arch. Stagger each leaflet and let
  // its lower half fall into a cooler wash. Leave gaps in old growth.
  // Bracken turns one frond at a time, so gold, russet and the last of
  // the green can share a crown.
  const gold = ['#62402f', '#92572e', '#ba813a', '#d69f50', '#f4c869'];
  const russet = ['#4c3029', '#75432c', '#99603a', '#b98150', '#dcae76'];
  const olive = ['#33482f', '#566238', '#858045', '#b19a50', '#d9bd68'];
  let tones = rust ? gold : ['#234c3b', '#356342', '#598945', '#90aa50', '#c4c768'];
  const fan = curled ? [-.29, .08, .63, -.71] : [.12, -.38, .46, -.64, .72, -.93, 1.04, -1.28];
  for (const [i, angle] of fan.entries()) {
    p.save();
    p.rotate(angle + (r() - .5) * .16);
    const length = (curled ? 145 + r() * 65 : 198 + r() * 27) * (1 - .077 * i);
    if (rust) tones = i % 3 === 1 ? olive : i % 3 === 2 ? russet : gold;
    const arc = curled ? (i % 2 ? 1 : -1) * (37 + r() * 25) : (r() - .47) * 74;
    const tip = (t: number) => [arc * t * t, t * length * (1.18 - .18 * t)];
    const stem = Array.from({length: 15}, (_, n) => tip(n / 14)).flat();
    line(p, tones[0], 3.6, ...stem);
    line(p, tones[3], 1.8, ...stem);
    const pairs = (curled ? 12 : 16) - i;
    for (let j = 1; j < pairs; j++) {
      for (const side of [-1, 1]) {
        const t = .12 + .86 * (j + side * .19) / pairs;
        if (i > 3 && r() < .08) continue;
        const [x, y] = tip(t);
        const span = Math.sin(Math.PI * t) * (30 - i * 1.47) * (.82 + .35 * r());
        const dx = span * side + arc * t * .17;
        const dy = 8 + 11 * t + 5 * r() - arc * t * side * .24;
        const width = (8 + r() * 3) * (1.17 - .59 * t);
        const tone = Math.min(curled ? 2 : 3, Math.floor(t * 2.3 + r() + .17 * i));
        leaf(p, x, y, dx, dy, width, tones[tone], 1.13);
        p.beginPath();
        p.moveTo(x, y);
        p.quadraticCurveTo(x + dx * .36, y + dy * .38 + width, x + dx, y + dy);
        p.quadraticCurveTo(x + dx * .42, y + dy * .45, x, y);
        fill(p, tones[tone + 1]);
        if (j % 3) line(p, tones[4], .9, x, y, x + dx * .73, y + dy * .7);
      }
    }
    const [x, y] = tip(.96);
    leaf(p, x, y, arc * .09, 13, 6, tones[3], 1.1);
    p.restore();
  }
  // The first fronds of the season are still unfurling by the crown.
  for (const [x, reach, h] of [[-3, -28, 49], [4, 18, 28], [6, 39, 53]]) {
    const shade = rust ? '#b58042' : '#70a140';
    const side = Math.sign(reach);
    const path = [x, -3, reach * .48, h * .77, reach, h];
    line(p, '#30422b', 4.8, ...path);
    line(p, shade, 2.7, ...path);
    dab(p, reach, h, 6.2, 6.9, side * .37, shade, 1.7);
    dab(p, reach - side, h - 2, 3.8, 3.8, .2, tones[1]);
    line(p, tones[4], 1.2, reach - 4, h + 2, reach, h + 5, reach + 3, h + 3);
  }
}

// A few spent heads have started to unravel. Cut the light into short
// flecks, leaving the lower, shaded side of each head almost black.
function cattails(p: Pen, r: Roll): void {
  blades(p, r, 'sedge', .81);
  for (const [x, y, length, lean] of [[-63, 117, 29, .34], [-12, 173, 40, .075], [54, 149, 31, -.23]]) {
    const base = x * .49;
    line(p, '#2d4031', 4.8, base, -3, base * 1.17, y * .56, x, y);
    line(p, '#ab9c51', 2, base + 1, -3, base * 1.17 + 1, y * .56, x + 1, y);
    p.save();
    p.translate(x, y);
    p.rotate(lean);
    line(p, '#725334', 1.8, 0, -6, 0, length + 10);
    line(p, '#352c27', 9, 0, 1, 0, length);
    line(p, '#633e2f', 6.8, .45, 3, .45, length);
    for (let i = 0; i < 64; i++) {
      const side = 8.7 * r() - 4;
      const tone = side < -1 ? '#402b26' : r() < .74 ? '#825136' : '#bc8252';
      dab(p, side, r() * length, 1.18, 1.73, -.28, tone);
    }
    if (x < -30) {
      for (let i = 0; i < 27; i++) {
        const h = r() * 13;
        dab(p, (r() - .46) * (h + 8), length - 6 + h, 1.8, 3.2, -.55, i % 3 ? '#b6986f' : '#efe1bd');
      }
    }
    p.restore();
  }
}

// Leaves are painted in masses, from the shade out to the light. The pen goes
// once round a whole bough, heavier underneath, and never round each leaf in
// it: that way a shrub holds together from across the clearing, and sits with
// the tall crowns behind it.
type Blade = 'round' | 'oval' | 'lance' | 'heart';
interface Foliage {
  blade: Blade; size: number; slim: number;
  // How far a leaf hangs from its stalk. 0 points straight out of the bough.
  hang: number;
  // Deep shade, half shade, the leaf's own colour, sunlit, full sun.
  tones: readonly [string, string, string, string, string];
  pen: string;
}
// Middle, half width, half height, and how deep in the shade it lies.
type Bough = readonly [x: number, y: number, wide: number, high: number, shade?: number];

function blend(a: string, b: string, t: number): string {
  const u = parseInt(a.slice(1), 16), v = parseInt(b.slice(1), 16);
  const part = (k: number) => Math.round((u >> k & 255) * (1 - t) + (v >> k & 255) * t);
  return '#' + (1 << 24 | part(16) << 16 | part(8) << 8 | part(0)).toString(16).slice(1);
}

// Half of each outline, from the stalk to the tip: curves of three points, or
// the teeth of a birch leaf. The other half mirrors it.
const OUTLINES: Record<Blade, readonly (readonly number[])[]> = {
  round: [[-.04, 1.15, .6, 1.5, .88, .34], [1.03, 0]],
  oval: [[.16, 1.12, .7, .98, 1, 0]],
  lance: [[.28, .92, .62, .7, 1, 0]],
  heart: [[-.2, .95, .26, 1.6, .68, .7], [.84, .3, .92, .14, 1.05, 0]],
};
function blade(p: Pen, kind: Blade, x: number, y: number, turn: number, length: number, wide: number): void {
  const c = Math.cos(turn), s = Math.sin(turn);
  const at = (u: number, v: number): [number, number] => [x + u * length * c - v * wide * s, y + u * length * s + v * wide * c];
  const half = OUTLINES[kind];
  p.moveTo(x, y);
  for (const q of half) {
    if (q.length === 2) p.lineTo(...at(q[0], -q[1]));
    else p.bezierCurveTo(...at(q[0], -q[1]), ...at(q[2], -q[3]), ...at(q[4], -q[5]));
  }
  // Back down the other side, the same points in reverse.
  for (let i = half.length - 1; i >= 0; i--) {
    const q = half[i], before = i ? half[i - 1] : [0, 0];
    const u = before[before.length - 2], v = before[before.length - 1];
    if (q.length === 2) p.lineTo(...at(u, v));
    else p.bezierCurveTo(...at(q[2], q[3]), ...at(q[0], q[1]), ...at(u, v));
  }
  p.closePath();
}

function bough(p: Pen, r: Roll, b: Bough, f: Foliage): void {
  growBough(p, r, b, f).forEach(stroke => stroke());
}

// The line round a bough first, then what fills it. Boughs that have run
// together into one mass get all their lines first, so none shows between them.
function growBough(p: Pen, r: Roll, [x, y, wide, high, shade = 0]: Bough, f: Foliage): [line: () => void, paint: () => void] {
  type Leaf = [x: number, y: number, turn: number, length: number, wide: number];
  const tones = f.tones.map((tone, i) => blend(tone, f.tones[Math.max(0, i - 1)], shade)).map(tone => blend(tone, f.pen, .22 * shade));
  const room = Math.PI * wide * high / (1.7 * f.size * f.size * f.slim);
  // Leaves stand out from the heart of the bough and their weight pulls them down.
  const grow = (u: number, v: number, scale: number, loose: number): Leaf => {
    const long = Math.hypot(u * wide, v * high) + .01, length = f.size * scale * (.76 + .48 * r());
    return [x + u * wide, y + v * high, Math.atan2(v * high / long - f.hang, u * wide / long) + (r() - .5) * loose,
      length, length * f.slim * (.8 + .4 * r())];
  };
  const trace = (set: Leaf[]) => { p.beginPath(); for (const leaf of set) blade(p, f.blade, ...leaf); };
  // No bough is a neat oval: it bulges and thins on its way round.
  const swing = r() * 6.3, lobe = r() * 6.3;
  const reach = (a: number) => .86 + .15 * Math.sin(2 * a + swing) + .13 * Math.sin(3 * a + lobe);
  const rim: Leaf[] = [], count = Math.round(Math.PI * (wide + high) / (f.size * (.5 + .5 * f.slim)));
  for (let i = 0; i < count; i++) {
    const a = (i + .8 * r()) / count * Math.PI * 2, d = reach(a) * (.72 + .28 * r());
    rim.push(grow(Math.cos(a) * d, Math.sin(a) * d, 1, .8));
  }
  // One silhouette, its line heavier on the side away from the sky.
  const whole = () => {
    trace(rim);
    for (let i = 0; i <= 24; i++) {
      const a = i / 24 * Math.PI * 2, d = .84 * reach(a), u = x + wide * d * Math.cos(a), v = y + high * d * Math.sin(a);
      if (i) p.lineTo(u, v); else p.moveTo(u, v);
    }
    p.closePath();
  };
  const draw = () => {
    p.save();
    p.translate(0, -1.2);
    whole();
    fill(p, f.pen, 2, f.pen);
    p.restore();
    whole();
    p.lineWidth = 1.9;
    p.strokeStyle = f.pen;
    p.stroke();
  };
  const colour = () => {
    whole();
    const wash = p.createLinearGradient(0, y - high, 0, y + high);
    wash.addColorStop(0, tones[0]);
    wash.addColorStop(.42, tones[1]);
    wash.addColorStop(1, tones[2]);
    p.fillStyle = wash;
    p.fill();
    // Then leaves in the wash, darkest and lowest first. They gather in a few
    // loose clumps, so the light lands in patches with shade between them.
    const patches = 2 + Math.round(wide / 17);
    const clumps = Array.from({ length: patches }, (_, i) => [(i + .25 + .5 * r()) / patches * 1.5 - .75, .12 + .34 * r()]);
    const lay = (tone: string, cover: number, low: number, spread: number, lift: number, scale: number) => {
      const set: Leaf[] = [];
      for (let i = 0; i < cover * room; i++) {
        const [u, v] = clumps[Math.floor(r() * clumps.length)], a = r() * Math.PI * 2, d = spread * Math.sqrt(r());
        const s = u + Math.cos(a) * d, t = v + lift + Math.sin(a) * d * .8;
        if (t < low || Math.hypot(s, t) > .98 * reach(Math.atan2(t, s))) continue;
        set.push(grow(s, t, scale, 1.5));
      }
      trace(set);
      p.fillStyle = tone;
      p.fill();
      return set;
    };
    lay(tones[0], .5, -.95, .7, -.75, .95);
    lay(blend(tones[1], tones[2], .55), .75, -.7, .6, -.25, .95);
    lay(tones[2], .7, -.45, .52, -.02, .92);
    lay(tones[0], .1, -.3, .5, -.1, .72);
    lay(tones[3], .5, -.1, .4, .13, .86);
    const lit = lay(tones[4], .15 * (1 - .8 * shade), .16, .3, .3, .7);
    // A vein on a few of the nearest leaves is all the drawing they need.
    for (const [a, b, turn, length] of lit) {
      if (r() < .5) line(p, tones[2], .9, a, b, a + .8 * length * Math.cos(turn), b + .8 * length * Math.sin(turn));
    }
  };
  return [draw, colour];
}

// A shoot that got away: a bare twig with a few leaves, out past the boughs.
function sprig(p: Pen, r: Roll, x: number, y: number, dx: number, dy: number, f: Foliage, bark: readonly [string, string]): void {
  const u = x + dx, v = y + dy;
  limb(p, bark[0], bark[1], 1.7, .8, x, y, x + .5 * dx - .12 * dy, y + .5 * dy + .12 * Math.abs(dx), u, v);
  const turn = Math.atan2(dy, dx);
  for (const [t, swing] of [[.5, 1.1], [.62, -1.2], [.85, .8], [.9, -.7], [1, .1]]) {
    if (r() < .18) continue;
    const length = f.size * (.62 + .3 * r());
    p.beginPath();
    blade(p, f.blade, x + dx * t, y + dy * t + .1 * Math.abs(dx) * (1 - t), turn + swing - .5 * f.hang * Math.sign(Math.cos(turn) || 1), length, length * f.slim * .92);
    fill(p, f.tones[t > .8 ? 3 : 2], 1.1, f.pen);
  }
}

// A stem that bends and tapers, the pen heavier down its shaded side.
function limb(p: Pen, bark: string, light: string, foot: number, tip: number, ...xy: number[]): void {
  const n = xy.length / 2, path: [number, number, number][] = [];
  const at = (i: number, k: number) => xy[2 * Math.max(0, Math.min(n - 1, i)) + k];
  for (let i = 0; i < n - 1; i++) for (let j = i ? 1 : 0; j <= 7; j++) {
    const t = j / 7, k = (axis: number) => {
      const a = at(i - 1, axis), b = at(i, axis), c = at(i + 1, axis), d = at(i + 2, axis);
      return b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    };
    path.push([k(0), k(1), (foot + (tip - foot) * (i + t) / (n - 1)) / 2]);
  }
  const side = (grow: number, shift: number) => {
    const edge = (i: number, sign: number): [number, number] => {
      const [x, y, w] = path[i], [a, b] = path[Math.max(0, i - 1)], [c, d] = path[Math.min(path.length - 1, i + 1)];
      const long = Math.hypot(c - a, d - b) || 1;
      return [x - sign * (w + grow) * (d - b) / long + shift, y + sign * (w + grow) * (c - a) / long];
    };
    p.beginPath();
    p.moveTo(...edge(0, 1));
    for (let i = 1; i < path.length; i++) p.lineTo(...edge(i, 1));
    for (let i = path.length - 1; i >= 0; i--) p.lineTo(...edge(i, -1));
    p.closePath();
  };
  side(1.1, .45);
  p.fillStyle = '#2a2a2c';
  p.fill();
  side(0, 0);
  p.fillStyle = bark;
  p.fill();
  if (foot < 2) return;
  p.beginPath();
  path.forEach(([x, y, w], i) => i ? p.lineTo(x - .45 * w, y) : p.moveTo(x - .45 * w, y));
  p.lineWidth = Math.max(.7, .3 * foot);
  p.strokeStyle = light;
  p.stroke();
}

// Stems from one stool, the boughs at the back in shade, and the near ones
// over them. Each stem starts with its width at the foot.
interface Shrub {
  leaves: Foliage; bark: readonly [string, string];
  stems: readonly (readonly number[])[];
  back: readonly Bough[]; front: readonly Bough[];
  // Fruit or flowers on a bough.
  trim?: (p: Pen, r: Roll, bough: Bough, leaves: Foliage) => void;
}
// The first to turn: single leaves go wine and rust while the rest are green, more
// of them on one bough than on the next.
const TURNED = ['#7c3a3a', '#a4543a', '#c58a45', '#b9a14c', '#5d7f4b'];
function turning(p: Pen, r: Roll, [x, y, wide, high, shade = 0]: Bough, f: Foliage): void {
  const count = 2 + Math.floor(7 * r() * (1 - shade)), warm = r();
  for (let i = 0; i < count; i++) {
    const a = 6.3 * r(), d = .3 + .65 * r(), u = x + wide * d * Math.cos(a), v = y + high * d * Math.sin(a), long = f.size * (.7 + .4 * r()), turn = a - .5 + r();
    p.beginPath();
    blade(p, f.blade, u, v, turn, long, long * (.28 + .14 * r()));
    fill(p, TURNED[Math.floor(4.99 * Math.min(1, .55 * warm + .55 * r()))], 1.1, f.pen);
    line(p, '#e0b878', .7, u, v, u + .75 * long * Math.cos(turn), v + .75 * long * Math.sin(turn));
  }
}
const SHRUBS: Partial<Record<Drawing, Shrub>> = {
  // Straight stems from one stool, arching over at the top, with a gap of light
  // between the leader and its lower neighbour.
  hazel: {
    leaves: { blade: 'round', size: 10.5, slim: .42, hang: .4, tones: ['#1d352a', '#2f4d38', '#506f44', '#8a9a4e', '#c9bf69'], pen: '#14272a' },
    bark: ['#75543f', '#b48d66'],
    stems: [[6.5, -6, -6, -14, 60, -26, 126, -20, 196], [6, 2, -6, 20, 64, 50, 120, 84, 150], [5, 7, -6, 40, 40, 84, 62, 108, 58], [4.5, -10, -6, -44, 44, -78, 92], [4, -2, -6, 4, 70, 14, 110, 8, 156]],
    back: [[-22, 128, 30, 22, .8], [44, 104, 30, 20, .8], [4, 70, 36, 22, 1]],
    front: [[-18, 194, 24, 17], [-46, 166, 26, 17], [2, 160, 22, 14, .15], [-20, 134, 28, 17, .15], [84, 152, 25, 16], [56, 134, 24, 15, .1], [100, 122, 16, 12], [-78, 104, 25, 17], [-98, 78, 17, 12], [-52, 88, 27, 16, .2], [12, 94, 28, 16, .2], [62, 86, 26, 14, .2], [102, 62, 14, 10], [82, 50, 24, 12, .25], [-28, 54, 28, 14, .35], [30, 44, 32, 14, .45], [-66, 40, 18, 9, .4]],
    trim: turning,
  },
  // Leaning out over its wet foot, and heavy on that side.
  alder: {
    leaves: { blade: 'round', size: 8.6, slim: .4, hang: .15, tones: ['#1b3834', '#2b4f41', '#456b4a', '#6b8c53', '#96a65f'], pen: '#172b2b' },
    bark: ['#765247', '#b48970'],
    stems: [[6, -4, -6, 8, 70, 36, 140, 52, 204], [5, 4, -6, 36, 46, 74, 90, 100, 112], [5, -8, -6, -24, 58, -38, 112, -34, 150], [4, -11, -6, -46, 28, -88, 50], [3.6, 2, -6, 20, 84, 26, 150]],
    back: [[36, 124, 30, 20, .85], [-20, 92, 30, 19, .85], [24, 60, 36, 18, 1]],
    front: [[52, 202, 20, 14], [28, 182, 22, 14, .1], [74, 176, 20, 13], [46, 152, 27, 16, .1], [90, 140, 18, 12], [12, 142, 19, 12, .25], [-36, 154, 22, 15], [-58, 130, 19, 12], [-22, 128, 22, 13, .2], [100, 110, 17, 12], [72, 108, 25, 14, .15], [24, 104, 27, 15, .25], [-50, 92, 24, 13, .2], [-92, 62, 20, 12], [-64, 48, 22, 11, .3], [58, 64, 27, 14, .3], [96, 70, 15, 9, .2], [-14, 58, 28, 14, .35], [20, 34, 32, 13, .5]],
    trim(p, r, [x, y, wide, high]) {
      if (r() < .55) return;
      const u = x + wide * (r() - .5), v = y - .7 * high;
      for (const i of [0, 1]) { line(p, '#4a372c', 1.1, u, v + 3, u + 4 * i, v - 3); dab(p, u + 4 * i, v - 7 - 2 * i, 1.8, 4.6, .1, '#a47544', .8); }
    },
  },
  // Wands, each with a plume of its own.
  willow: {
    leaves: { blade: 'lance', size: 13.5, slim: .23, hang: .7, tones: ['#28453a', '#456845', '#75934d', '#a9b85e', '#dcdc8e'], pen: '#1c302c' },
    bark: ['#8a6a48', '#c9a673'],
    stems: [[5.5, -6, -6, -18, 74, -34, 140, -40, 204], [5.5, 2, -6, 14, 90, 20, 176], [5, 7, -6, 38, 64, 72, 116, 90, 160], [4.4, -10, -6, -46, 46, -88, 96, -104, 126], [4, 10, -6, 52, 34, 98, 64], [3.6, 0, -6, -4, 96, -8, 158]],
    back: [[-26, 110, 28, 24, .85], [34, 92, 28, 22, .85], [4, 58, 34, 20, .95]],
    front: [[-42, 202, 16, 18], [-32, 178, 20, 18, .1], [-56, 158, 19, 16], [-26, 144, 24, 17, .2], [20, 178, 17, 17], [12, 152, 20, 16, .15], [32, 132, 20, 14, .2], [92, 162, 17, 17], [78, 138, 20, 16, .1], [101, 116, 13, 12], [60, 110, 23, 15, .2], [-103, 126, 13, 13], [-90, 104, 18, 14, .1], [-62, 104, 22, 15, .15], [4, 108, 26, 16, .25], [-38, 74, 26, 15, .3], [98, 66, 16, 12], [72, 62, 22, 13, .25], [24, 70, 26, 15, .35], [-76, 56, 18, 10, .3], [-6, 38, 30, 13, .5], [42, 36, 24, 11, .5]],
  },
  // It sprawls. The lowest arms lie along the ground and strike root there.
  hobblebush: {
    leaves: { blade: 'heart', size: 14, slim: .4, hang: .5, tones: ['#1a352c', '#2a4d3b', '#477049', '#7f9452', '#c0bd70'], pen: '#132628' },
    bark: ['#73543f', '#b28a62'],
    stems: [[6.5, 3, -6, 14, 70, 20, 132, 6, 188], [5.5, -6, -6, -32, 46, -72, 80, -102, 84], [5.5, 8, -6, 40, 60, 80, 108, 100, 142], [4.6, -3, -6, -18, 74, -42, 132], [4.4, 11, -6, 50, 28, 92, 42], [4, -10, -6, -46, 14, -90, 22]],
    back: [[18, 110, 32, 20, .9], [-30, 88, 30, 18, .9], [34, 64, 30, 16, .95]],
    front: [[6, 192, 24, 15], [34, 172, 21, 13, .1], [-16, 164, 22, 13, .15], [98, 144, 18, 13], [76, 128, 24, 14, .1], [24, 136, 28, 15, .2], [-44, 138, 24, 15], [-70, 116, 19, 12], [-26, 112, 27, 14, .2], [52, 98, 26, 14, .25], [-100, 86, 15, 11], [-78, 76, 24, 13, .1], [4, 84, 30, 15, .3], [92, 84, 16, 10, .2], [-36, 54, 28, 13, .35], [88, 44, 20, 11, .15], [52, 50, 26, 13, .35], [-88, 26, 20, 9, .25], [14, 34, 32, 13, .5]],
    trim: turning,
  },
  // Two sheaves of red wands, and light between them.
  osier: {
    leaves: { blade: 'oval', size: 14.5, slim: .33, hang: .35, tones: ['#233a31', '#3e5a3e', '#66804a', '#9a9c58', '#d3b984'], pen: '#1a2a28' },
    bark: ['#a8402f', '#ec8a5c'],
    stems: [[5, -6, -6, -26, 62, -44, 126, -40, 196], [5, -9, -6, -48, 42, -88, 92], [5, 3, -6, 22, 84, 48, 156, 66, 186], [4.5, 8, -6, 48, 50, 92, 88], [3.6, 0, -6, 4, 84, 10, 150], [3.6, -2, -6, -10, 76, -20, 146], [3.4, 12, -6, 54, 22, 98, 38]],
    back: [[-38, 104, 28, 18, .8], [46, 108, 28, 18, .8], [0, 50, 36, 17, .95]],
    front: [[-42, 196, 21, 14], [-66, 176, 20, 13], [-24, 170, 22, 13, .15], [-50, 146, 26, 15, .1], [66, 188, 20, 14], [46, 164, 24, 14, .1], [86, 158, 18, 12], [66, 134, 25, 14, .15], [12, 154, 15, 10], [-94, 104, 19, 13], [-68, 108, 24, 13, .15], [36, 108, 22, 12, .25], [96, 92, 18, 12], [74, 92, 24, 13, .2], [-38, 76, 27, 14, .25], [36, 66, 27, 14, .3], [-78, 60, 21, 11, .25], [98, 42, 15, 9, .2], [66, 42, 24, 11, .35], [-10, 42, 30, 13, .45], [-48, 34, 22, 10, .45]],
  },
  // Crooked limbs open like a vase and leave the foot bare.
  witchhazel: {
    leaves: { blade: 'round', size: 15, slim: .42, hang: .35, tones: ['#3b3a26', '#66572c', '#a37c32', '#d7a345', '#f7d480'], pen: '#2a2822' },
    bark: ['#7c5a40', '#c0966a'],
    stems: [[6.5, -4, -6, -26, 44, -20, 92, -48, 150], [6, 4, -6, 24, 58, 16, 112, 40, 178], [5, 9, -6, 50, 40, 66, 86, 100, 112], [4.5, -9, -6, -52, 38, -96, 64], [3.6, 14, 108, -6, 150, -10, 190]],
    back: [[-30, 116, 30, 19, .85], [40, 120, 30, 19, .85], [6, 78, 34, 17, .95]],
    front: [[38, 184, 25, 16], [-10, 192, 19, 13], [66, 164, 22, 14, .1], [12, 160, 26, 16, .15], [-52, 154, 26, 17], [-80, 134, 20, 13], [-26, 132, 26, 15, .2], [100, 118, 17, 12], [78, 112, 24, 15, .1], [40, 128, 26, 15, .2], [-58, 106, 26, 14, .2], [-98, 70, 16, 11], [-74, 66, 22, 12, .15], [2, 100, 30, 16, .25], [48, 84, 27, 14, .3], [88, 72, 17, 10, .25], [-22, 70, 27, 13, .35], [20, 54, 26, 11, .45]],
    trim(p, r, [x, y, wide, high]) {
      // Its yellow ribbons open as the leaves turn.
      if (r() < .45) return;
      const u = x + wide * 1.2 * (r() - .5), v = y + .5 * high * r();
      for (let i = -2; i < 3; i++) line(p, i % 2 ? '#ffe67c' : '#f3bd3c', 1.4, u, v, u + 2.6 * i + 2 * r(), v + 5 + 3 * r());
    },
  },
  // Sweet fern sends up many thin shoots from a narrow foot, each its own plume.
  sweetfern: {
    leaves: { blade: 'lance', size: 10.5, slim: .2, hang: .1, tones: ['#274031', '#40603a', '#6a8545', '#9fad58', '#d3cf80'], pen: '#1b2c29' },
    bark: ['#91633f', '#c99a68'],
    stems: [[3.8, -3, -6, -10, 70, -22, 138, -26, 186], [3.8, 3, -6, 14, 78, 22, 156], [3.6, 7, -6, 34, 56, 60, 110, 74, 140], [3.6, -8, -6, -38, 44, -70, 90, -82, 118], [3.4, 10, -6, 48, 28, 92, 58], [3.4, -10, -6, -50, 20, -96, 44], [3.4, 1, -6, 2, 60, -2, 120]],
    back: [[-22, 100, 24, 18, .85], [26, 92, 24, 18, .85], [0, 52, 28, 15, 1]],
    front: [[-27, 190, 15, 15], [-17, 168, 18, 14, .05], [-40, 158, 17, 12], [-26, 138, 22, 14, .1], [24, 162, 15, 14], [16, 140, 19, 13, .1], [38, 128, 17, 11, .1], [-6, 118, 20, 12, .2], [76, 144, 14, 14], [66, 120, 18, 13, .1], [84, 104, 14, 10, .1], [52, 98, 20, 12, .2], [-84, 120, 14, 13], [-72, 100, 18, 12, .1], [-92, 84, 13, 9, .15], [-44, 92, 20, 12, .2], [18, 92, 22, 13, .25], [-16, 84, 23, 13, .3], [94, 60, 15, 10, .1], [74, 54, 18, 10, .25], [46, 60, 21, 11, .3], [-98, 44, 14, 9, .15], [-72, 50, 18, 9, .3], [-44, 56, 21, 11, .35], [4, 54, 24, 11, .4], [-20, 32, 20, 9, .5], [28, 32, 20, 9, .5]],
  },
  // Flat plates of leaves at every height, the widest out to one side.
  rowan: {
    leaves: { blade: 'lance', size: 15, slim: .24, hang: .55, tones: ['#432a24', '#823f2a', '#ba6a33', '#e39c48', '#f9d285'], pen: '#2a2120' },
    bark: ['#6f5a4c', '#ad9480'],
    stems: [[6.5, 0, -6, 10, 60, -4, 128, 8, 198], [5, 4, -6, 36, 60, 70, 112, 84, 158], [4.6, -6, -6, -34, 52, -74, 88, -98, 116], [4.2, 9, -6, 48, 34, 98, 58], [3.6, -2, 96, -34, 140, -48, 170]],
    back: [[8, 126, 30, 19, .85], [48, 98, 30, 18, .85], [-26, 86, 30, 18, .85]],
    front: [[8, 198, 26, 16], [-50, 172, 24, 15], [-22, 152, 25, 15, .15], [36, 166, 22, 13, .1], [84, 160, 23, 15], [62, 138, 25, 15, .1], [18, 130, 29, 16, .2], [-96, 118, 18, 13], [-72, 106, 25, 14, .1], [-34, 108, 25, 14, .2], [100, 110, 14, 10, .1], [46, 94, 28, 15, .25], [-4, 82, 30, 15, .3], [98, 62, 16, 11], [76, 58, 24, 13, .2], [-60, 62, 26, 13, .25], [26, 50, 30, 13, .4], [-24, 42, 28, 12, .45]],
    trim(p, r, [x, y, wide, high, shade = 0]) {
      // Berries hang in heavy heads under every other bough.
      if (shade > .2 || r() < .4) return;
      const u = x + wide * (r() - .5), v = y - .5 * high;
      for (let i = 0; i < 11; i++) dab(p, u + 14 * (r() - .5), v - 9 * r(), 2.7, 2.6, 0, i % 3 ? '#cf3a2a' : '#f77547', i % 3 ? 1 : .5);
    },
  },
  // In tiers, with a long low arm.
  dogwood: {
    leaves: { blade: 'oval', size: 13, slim: .34, hang: .05, tones: ['#33452e', '#58683a', '#8d8d40', '#c0ab4c', '#ecd57e'], pen: '#26302a' },
    bark: ['#a24a33', '#e08a5b'],
    stems: [[4.8, -2, -6, -18, 70, -30, 130, -22, 190], [4.6, 4, -6, 24, 70, 56, 124, 64, 160], [4.6, -8, -6, -42, 38, -84, 74, -104, 84], [4.4, 9, -6, 46, 36, 92, 62], [3.6, 1, -6, 4, 80, 14, 138]],
    back: [[-26, 106, 28, 17, .8], [40, 96, 28, 17, .8], [4, 54, 34, 15, .9]],
    front: [[-22, 192, 23, 13], [-50, 174, 22, 12], [0, 168, 20, 11, .15], [-30, 148, 28, 13, .1], [66, 164, 23, 13], [88, 142, 19, 11], [48, 138, 25, 12, .1], [-76, 132, 21, 12], [12, 126, 22, 11, .2], [-50, 114, 28, 13, .15], [74, 108, 25, 12, .1], [-102, 88, 14, 9], [-82, 84, 24, 12, .1], [28, 94, 27, 12, .25], [-22, 82, 28, 12, .25], [98, 66, 17, 10], [68, 66, 25, 11, .2], [-60, 52, 25, 11, .25], [2, 52, 30, 12, .35], [42, 34, 26, 10, .45], [-28, 28, 26, 9, .45]],
    trim(p, r, [x, y, wide, high]) {
      if (r() < .4) return;
      const u = x + wide * (r() - .5), v = y + .45 * high;
      for (let i = 0; i < 6; i++) dab(p, u + 9 * (r() - .5), v + 5 * (r() - .5), 1.9, 1.8, 0, '#fff4d2', .7);
    },
  },
  // A dogwood gone wine red, in tiers with the light between them. Its red
  // wands are already bare on the side the wind comes from.
  dogwoodTurn: {
    leaves: { blade: 'oval', size: 12.5, slim: .36, hang: .55, tones: ['#472331', '#7b3340', '#b04c47', '#d9785a', '#f3b083'], pen: '#2a1a22' },
    bark: ['#a8402f', '#ec8a5c'],
    stems: [[4.5, 3, -6, 26, 58, 40, 132], [5, 0, -6, 6, 74, 4, 168], [4, 7, -6, 50, 36, 94, 78], [3.4, -5, -6, -28, 66, -62, 150], [3, -9, -6, -44, 48, -96, 104], [2.8, -3, -6, -16, 88, -34, 190], [2.4, -44, 98, -58, 128, -84, 152]],
    back: [[30, 100, 34, 15, .85], [4, 62, 38, 14, .95]],
    front: [[8, 172, 26, 13], [46, 146, 32, 14], [-12, 136, 24, 11, .2], [82, 104, 30, 13], [30, 108, 30, 13, .15], [-40, 92, 26, 11, .1], [-6, 78, 32, 13, .2], [64, 66, 34, 13, .15], [-66, 54, 25, 10, .15], [24, 42, 36, 13, .35], [-28, 34, 30, 11, .4], [98, 44, 18, 8, .2]],
    trim(p, r, [x, y, wide, high]) {
      if (r() < .55) return;
      const u = x + wide * (r() - .5), v = y + .6 * high;
      for (let i = 0; i < 6; i++) dab(p, u + 10 * (r() - .5), v + 4 * (r() - .5), 2, 1.9, 0, '#f4ecdc', .75);
    },
  },
  // Most of the leaves are down. The berries hang on in heavy heads.
  rowanBare: {
    leaves: { blade: 'lance', size: 13, slim: .25, hang: .8, tones: ['#54301f', '#98522a', '#d08636', '#f0b451', '#ffe193'], pen: '#2c2320' },
    bark: ['#76655a', '#b9a694'],
    stems: [[6.5, -2, -6, -12, 58, 4, 122, -6, 204], [4.6, -10, 62, -46, 100, -78, 134], [4.4, -4, 90, 34, 128, 62, 176], [4, 2, 112, -26, 150, -44, 186], [3.4, 20, 116, 62, 122, 96, 116], [3.4, -36, 90, -70, 86, -100, 74], [4, 6, -6, 34, 34, 70, 58]],
    back: [[-14, 156, 24, 13, .7], [28, 116, 24, 12, .8]],
    front: [[-6, 206, 21, 12], [64, 178, 22, 13], [-48, 186, 17, 10], [-80, 136, 23, 13], [22, 154, 20, 11, .15], [98, 116, 17, 11], [54, 128, 19, 10, .2], [-36, 112, 21, 11, .2], [-100, 74, 14, 9], [72, 60, 25, 12, .1], [36, 38, 19, 9, .3]],
    trim(p, r, [x, y, wide, high]) {
      if (r() < .3) return;
      const u = x + .8 * wide * (r() - .5), v = y - .7 * high;
      for (let i = -1; i < 2; i++) line(p, '#5a4038', 1.2, u, v + 4, u + 5 * i, v - 5);
      for (let i = 0; i < 15; i++) dab(p, u + 17 * (r() - .5), v - 5 - 10 * r(), 2.9, 2.8, 0, i % 3 ? '#c9342a' : '#fb7d4e', i % 3 ? 1 : .55);
    },
  },
};
function shrub(p: Pen, r: Roll, kind: Drawing): void {
  const { leaves, bark, stems, trim } = SHRUBS[kind]!;
  // Keep the outermost leaves on the paper, or its edge cuts them off straight.
  const held = ([x, y, wide, high, shade]: Bough): Bough => [Math.sign(x) * Math.min(Math.abs(x), 122 - wide - leaves.size), y, wide, high, shade];
  const back = SHRUBS[kind]!.back.map(held), front = SHRUBS[kind]!.front.map(held);
  for (const b of back) bough(p, r, b, leaves);
  for (const [foot, ...way] of stems) limb(p, bark[0], bark[1], foot, .28 * foot + .4, ...way);
  // Shoots stand out behind the near boughs, where they break the outline.
  for (const [x, y, wide, high] of front) {
    const out = Math.sign(x) || 1, lift = .3 + 1.2 * r(), long = 14 + 12 * r();
    const u = x + .7 * wide * out * Math.cos(lift), v = y + .7 * high * Math.sin(lift);
    if (r() < .7) sprig(p, r, u, v, Math.max(-117 - u, Math.min(117 - u, out * long * Math.cos(lift))), long * Math.sin(lift), leaves, bark);
  }
  // From the top down, so a lower bough lies in front of the stem above it.
  for (const b of [...front].sort((a, c) => c[1] - a[1])) {
    bough(p, r, b, leaves);
    trim?.(p, r, b, leaves);
  }
}

// A young birch holds its leaves in a few loose masses of very different size,
// run together here and torn open there, with white stems and sky between.
interface Birch { tones: Foliage['tones']; pen: string; trunks: readonly (readonly number[])[]; back: readonly Bough[]; front: readonly Bough[] }
// One sapling carries three of these at once, so keep them to one autumn.
const BIRCHES: Partial<Record<Drawing, Birch>> = {
  // Two stems from one foot, the taller well to the right.
  coppice: {
    tones: ['#6d4321', '#a8651f', '#d88c25', '#f5b43c', '#ffd672'], pen: '#3a2a20',
    trunks: [[34, 214, -4, 10, 26], [-62, 128, -10, -34, -50]],
    back: [[10, 124, 30, 17, .8], [-34, 78, 24, 14, .9], [40, 84, 28, 15, .8]],
    front: [[34, 208, 14, 10], [8, 188, 19, 12], [50, 174, 25, 15], [84, 162, 17, 11], [-14, 156, 21, 13, .1], [36, 144, 31, 18, .1], [84, 122, 24, 14], [48, 106, 27, 14, .2], [-62, 128, 17, 11], [-88, 104, 19, 12], [-52, 100, 25, 15, .1], [-94, 76, 13, 8], [-18, 62, 22, 11, .25], [26, 66, 21, 11, .25], [66, 54, 18, 9, .3], [-66, 46, 14, 8, .3]],
  },
  // One leader blown to the left, with all its weight on that side.
  birchSpur: {
    tones: ['#653a20', '#a35a20', '#d88224', '#f4aa38', '#ffce6b'], pen: '#37271f',
    trunks: [[-34, 220, 8, 16, -4], [48, 96, 10, 26, 40]],
    back: [[-30, 134, 34, 18, .8], [22, 116, 24, 14, .8], [0, 74, 28, 14, .9]],
    front: [[-38, 214, 13, 9], [-60, 194, 22, 13], [-20, 186, 17, 11, .1], [-92, 170, 16, 9], [-56, 162, 32, 18, .1], [2, 158, 15, 9, .1], [-94, 136, 17, 10, .1], [-32, 126, 28, 15, .2], [30, 134, 17, 10], [-74, 104, 21, 11, .15], [12, 98, 24, 13, .2], [56, 102, 19, 12], [92, 70, 20, 11], [52, 66, 25, 12, .2], [-40, 64, 24, 12, .3], [4, 44, 19, 9, .4]],
  },
  // It forked young. One side went up, the other lies almost along the ground.
  birchFork: {
    tones: ['#5f2f19', '#9d4c1f', '#d07228', '#ef9a3a', '#ffc46c'], pen: '#37231b',
    trunks: [[12, 184, -6, -8, 0], [94, 112, 2, 24, 62]],
    back: [[-28, 118, 30, 17, .8], [26, 122, 22, 13, .8], [36, 62, 26, 12, .9]],
    front: [[14, 184, 15, 10], [-14, 170, 21, 13], [38, 158, 23, 14], [2, 144, 27, 16, .1], [-56, 142, 23, 13], [-86, 118, 15, 9], [-46, 112, 28, 15, .15], [10, 108, 19, 10, .2], [-76, 82, 21, 11, .15], [-26, 72, 24, 12, .25], [96, 116, 16, 10], [68, 104, 21, 12, .1], [102, 82, 15, 9, .1], [66, 72, 27, 13, .2], [24, 48, 18, 8, .4]],
  },
  // Three whips with little on them yet but at the tips.
  birchLean: {
    tones: ['#66481f', '#9f7023', '#d29428', '#f3b93e', '#ffdb78'], pen: '#372b1f',
    trunks: [[-74, 192, -8, -24, -54], [20, 208, 0, 6, 12], [84, 146, 8, 30, 60]],
    back: [[-46, 112, 24, 13, .8], [18, 122, 24, 13, .8], [-14, 72, 24, 12, .9]],
    front: [[-76, 194, 17, 11], [-52, 172, 21, 13, .1], [-98, 162, 15, 9], [-76, 140, 22, 12, .15], [20, 208, 14, 10], [-4, 186, 18, 11], [40, 176, 21, 13], [14, 156, 23, 13, .15], [86, 148, 18, 11], [60, 126, 24, 14, .1], [104, 116, 13, 8], [-70, 84, 25, 13, .15], [-30, 60, 21, 10, .3], [34, 82, 24, 12, .2], [76, 62, 20, 9, .25], [12, 42, 17, 8, .4]],
  },
  // Barely a shrub: low, wide and thin, half of it still green.
  birchYoung: {
    tones: ['#4b4629', '#7f7234', '#b3933a', '#deb950', '#f8dc86'], pen: '#2f2c22',
    trunks: [[-52, 104, -9, -24, -40], [22, 142, 2, 8, 16], [82, 70, 8, 34, 60]],
    back: [[-14, 74, 26, 13, .8], [40, 72, 24, 12, .8]],
    front: [[26, 142, 15, 10], [2, 120, 20, 12], [48, 112, 22, 13], [20, 92, 24, 13, .15], [-54, 106, 18, 11], [-30, 86, 19, 10, .1], [-84, 78, 20, 11], [-52, 60, 24, 12, .2], [82, 74, 19, 10], [104, 50, 12, 7], [58, 50, 23, 11, .25], [-4, 48, 21, 9, .35], [-78, 36, 15, 7, .3]],
  },
};
function sapling(p: Pen, r: Roll, kind: Drawing): void {
  const { tones, pen, trunks } = BIRCHES[kind]!, wood = ['#7a4f31', '#c08a55'] as const;
  // Most of its sheets are seen at a slant, and round masses would turn into
  // flames there. Draw them broader than they are.
  const broad = ([x, y, wide, high, shade]: Bough): Bough => [Math.sign(x) * Math.min(Math.abs(x), 115 - 1.2 * wide), y, 1.2 * wide, .92 * high, shade];
  const back = BIRCHES[kind]!.back.map(broad), front = BIRCHES[kind]!.front.map(broad);
  const leaves: Foliage = { blade: 'oval', size: 6.2, slim: .4, hang: .5, tones, pen };
  // A fine twig leaves the nearest stem lower down and arches over to the bough.
  const twig = ([x, y, , high]: Bough) => {
    const from = Math.max(8, y - 16 - .24 * Math.abs(x));
    let best = 1e9, u = 0;
    for (const [tip, h, a, b, c] of trunks) {
      const t = from / h;
      if (t > .97) continue;
      const at = t < .43 ? a + (b - a) * t / .43 : t < .73 ? b + (c - b) * (t - .43) / .3 : c + (tip - c) * (t - .73) / .27;
      if (Math.abs(at - x) < best) { best = Math.abs(at - x); u = at; }
    }
    if (best < 1e9) limb(p, wood[0], wood[1], 2.3, 1, u, from, .5 * (u + x), .45 * from + .55 * y + 5, x, y + .3 * high);
  };
  const mass = (set: readonly Bough[]) => {
    const grown = set.map(b => growBough(p, r, b, leaves));
    for (const [line] of grown) line();
    for (const [, paint] of grown) paint();
  };
  const bark = seededRandom(449 + SPRAY_INK[kind]);
  back.forEach(twig);
  mass(back);
  for (const [x, h, a, b, c] of trunks) birchStem(p, bark, x, h, a, b, c);
  // Shoots stand out past the masses with a few leaves of their own.
  for (const [x, y, wide, high] of front) {
    const out = Math.sign(x) || 1, u = x + .75 * wide * out;
    if (r() < .75) sprig(p, r, u, y + .3 * high, out * Math.min(118 - Math.abs(u), 8 + 12 * r()), -4 + 20 * r(), leaves, wood);
  }
  front.forEach(twig);
  mass([...front].sort((a, c) => c[1] - a[1]));
}

// Sumac forks like an antler. The stems stay bare, and from every tip a whorl
// of long feathered leaves arches over, red at the heart and gold at the ends.
// Each whorl: its middle, how far the leaves reach, how many, and how deep in
// the shade it lies.
type Whorl = readonly [x: number, y: number, reach: number, leaves: number, shade?: number];
interface Antler { stems: readonly (readonly number[])[]; back: readonly Whorl[]; front: readonly Whorl[] }
// Whorls on one bush turn in their own time: most are orange, some already
// crimson, and those low down in the shade still half green.
const SUMAC = {
  turned: [
    ['#592622', '#943c2b', '#c4602f', '#e4903f', '#f6c573'],
    ['#4a1d24', '#7f2b2c', '#ab4030', '#d0633a', '#eca25a'],
    ['#37452c', '#566d35', '#7f9340', '#aeb652', '#dcdd8a'],
  ],
  pen: '#2f1d1e', bark: ['#7a5140', '#bd8a68'],
} as const;
const ANTLERS: Partial<Record<Drawing, Antler>> = {
  // Broad and heavy to one side, with a bare fork showing under it.
  sumac: {
    stems: [[7, 0, -6, -10, 46, -34, 84, -46, 132], [6, -8, 40, 14, 78, 44, 104], [5, 5, -6, 28, 30, 74, 52], [4.5, -32, 82, -66, 92]],
    back: [[-38, 118, 46, 6, .8], [36, 92, 44, 6, .8], [-4, 66, 40, 5, .95]],
    front: [[-46, 146, 58, 9], [-74, 98, 42, 7, .1], [44, 116, 54, 9, .05], [4, 100, 42, 6, .2], [82, 60, 38, 7, .15], [-26, 62, 38, 6, .35], [30, 46, 38, 6, .4]],
  },
  // Leggy. It has grown up out of the shade on two long stems.
  sumacHigh: {
    stems: [[7, -6, -6, -14, 52, 6, 108, 18, 172], [5.5, -4, 74, -36, 108, -62, 136], [5, 6, -6, 30, 44, 66, 84]],
    back: [[2, 156, 44, 6, .7], [-44, 122, 38, 5, .8], [48, 74, 36, 5, .8]],
    front: [[20, 182, 56, 10], [-66, 146, 46, 8, .05], [-16, 128, 40, 6, .25], [70, 96, 44, 8, .1], [34, 126, 34, 5, .2], [-26, 34, 26, 5, .45]],
  },
  // A thicket of suckers, hardly knee high on one side.
  sumacLow: {
    stems: [[5, -10, -6, -34, 24, -78, 46], [5.5, -3, -6, -12, 40, -26, 86], [5.5, 4, -6, 24, 40, 32, 106], [4.5, 10, -6, 50, 22, 88, 42]],
    back: [[-30, 66, 42, 6, .8], [44, 72, 44, 6, .8], [4, 44, 40, 5, .95]],
    front: [[34, 118, 50, 9], [-28, 94, 48, 8], [-82, 54, 36, 7, .05], [90, 48, 34, 7, .05], [2, 72, 40, 6, .2], [62, 76, 36, 6, .2], [-48, 38, 36, 6, .3], [26, 34, 38, 6, .4]],
  },
};
function sumac(p: Pen, r: Roll, kind: Drawing): void {
  const { stems, back, front } = ANTLERS[kind]!, { pen, bark } = SUMAC;
  const whorl = ([x, y, reach, leaves, shade = 0]: Whorl) => {
    const pick = r(), turned = SUMAC.turned[pick < .5 - .2 * shade ? 0 : pick < .84 - .5 * shade && y > 60 ? 1 : pick > .93 - .4 * shade || y < 60 ? 2 : 0];
    const tones = turned.map((tone, i) => blend(tone, turned[Math.max(0, i - 1)], shade)).map(tone => blend(tone, pen, .2 * shade));
    // Leaves go out to both sides, the highest first, so the lower ones hang in
    // front. Between them the tip stays open.
    for (let i = 0; i < leaves; i++) {
      const a = r(), b = r(), lift = 1.24 - 1.7 * (Math.floor(i / 2) + .6 * r()) / Math.ceil(leaves / 2), turn = i % 2 ? lift : Math.PI - lift;
      const c = Math.cos(turn), s = Math.sin(turn), long = Math.min(reach * (.8 + .4 * a), (107 - Math.sign(c) * x) / Math.max(.2, Math.abs(c)));
      // The rib leaves the tip straight and gives way under its own weight.
      const fall = long * (.24 + .26 * Math.max(0, s)), at = (t: number): [number, number] => [x + long * c * t, y + long * s * t - fall * t * t];
      const pairs = Math.round(4 + long / 10), set: [number, number, number, number, number][] = [];
      for (let j = 1; j <= pairs; j++) for (const side of [-1, 1]) {
        const t = .1 + .9 * j / pairs, [u, v] = at(t), [m, n] = at(t - .06), way = Math.atan2(v - n, u - m);
        const size = (9 + .15 * long) * Math.sin(Math.PI * (.14 + .76 * t)) ** .7 * (.85 + .3 * r());
        // Its leaflets sweep forward along the rib, more so toward the end.
        set.push([u, v, way + side * (1.12 - .5 * t), size, t]);
      }
      const tip = at(1), before = at(.92);
      set.push([...tip, Math.atan2(tip[1] - before[1], tip[0] - before[0]), 9 + .1 * long, 1]);
      const trace = (some: typeof set, wide: number) => { p.beginPath(); for (const [u, v, turn_, size] of some) blade(p, 'lance', u, v, turn_, size, size * wide); };
      trace(set, .23);
      p.lineWidth = 2.1;
      p.strokeStyle = pen;
      p.stroke();
      // One leaf holds one colour, deeper toward the stem.
      const hot = Math.min(3, Math.floor(1 + 2.1 * b + .7 * Math.max(0, s))), light = s > -.3 && a > .25;
      p.fillStyle = tones[hot];
      p.fill();
      trace(set.filter(l => l[4] < .5), .23);
      p.fillStyle = tones[hot - 1];
      p.fill();
      if (light) {
        trace(set.filter((l, i) => l[4] > .45 && i % 2 === (c > 0 ? 1 : 0)), .15);
        p.fillStyle = tones[Math.min(4, hot + 1)];
        p.fill();
      }
      line(p, tones[0], 1.5, ...[0, .2, .4, .6, .8, 1].flatMap(at));
    }
    // Velvet spikes of fruit stand up out of the highest.
    if (shade < .1 && y > 80) {
      p.beginPath();
      blade(p, 'oval', x, y + 2, 1.57 + .5 * (r() - .5), 25, 5.6);
      fill(p, '#84262a', 1.8, pen);
      for (let i = 0; i < 9; i++) dab(p, x + 4.4 * (r() - .5), y + 6 + 2 * i, 1.7, 1.5, 0, i % 3 ? '#bd3b2f' : '#ef7a4d');
    }
  };
  for (const w of back) whorl(w);
  for (const [foot, ...way] of stems) limb(p, bark[0], bark[1], foot, .34 * foot + .4, ...way);
  for (const w of [...front].sort((a, b) => b[1] - a[1])) whorl(w);
}

// Old thorn: grey wood that forks and forks again, with last year's lichen in it.
function brambles(p: Pen, r: Roll): void {
  const shoot = (x: number, y: number, turn: number, long: number, wide: number, depth: number) => {
    const bend = turn + .5 * (r() - .5), u = x + long * Math.cos(turn), v = y + long * Math.sin(turn);
    const a = x + .55 * long * Math.cos(bend + .24), b = y + .55 * long * Math.sin(bend + .24);
    if (Math.abs(u) > 116 || v > 224) return;
    if (depth) for (const side of [1, -1]) {
      if (r() < .1) continue;
      shoot(u, v, turn + side * (.3 + .42 * r()) + .13 * (1.57 - turn), long * (.6 + .24 * r()), .62 * wide, depth - 1);
      if (depth > 1 && r() < .7) shoot(a, b, turn + side * (.62 + .4 * r()), long * (.4 + .2 * r()), .42 * wide, depth - 2);
    }
    limb(p, depth > 1 ? '#6b574c' : '#7a6558', '#b3a18e', wide, .62 * wide, x, y, a, b, u, v);
    if (depth === 1 && r() < .2) for (let i = 0; i < 4; i++) line(p, i % 2 ? '#8f9c78' : '#6c7a62', 1.1, a - 3 + 2 * i, b, a - 4 + 2.2 * i, b - 3 - 5 * r(), a - 3 + 2 * i, b - 6 - 6 * r());
    if (!depth && r() < .34) { p.beginPath(); blade(p, 'oval', u, v, turn - .8 * r(), 9, 3.2); fill(p, r() < .5 ? '#a4603a' : '#c28a4a', 1.2, '#2b2624'); }
  };
  for (const [x, turn, long, wide] of [[-9, 2.25, 58, 5.4], [-3, 1.82, 74, 6], [4, 1.35, 70, 5.8], [10, .86, 56, 5], [0, 1.57, 52, 4.4]]) shoot(x, -6, turn, long, wide, 4);
}

function birchStem(p: Pen, bark: Roll, x: number, h: number, a: number, b: number, c: number): void {
  const radius = h * .013 + 1.3;
  // Chalky bark wraps a cooler shadow. The leaders are still bronze.
  const k = h * .43, z = h * .73;
  p.beginPath();
  p.moveTo(a - radius, -2);
  p.lineTo(b - radius * .84, k);
  p.lineTo(c - radius * .53, z);
  p.lineTo(x, h);
  p.lineTo(c + radius * .53, z);
  p.lineTo(b + radius * .84, k);
  p.lineTo(a + radius, -2);
  fill(p, '#f2e6cc', 2, '#332b2a');
  line(p, '#706463', radius * .75, a + radius * .55, -2, b + radius * .44, k, c + radius * .26, z);
  const shoulder = c + (x - c) * .47;
  line(p, '#a16941', 1.35, shoulder, h * .857, x, h);
  line(p, '#fff1d3', 1.9, c, z, shoulder, h * .857);
  line(p, '#fff9df', radius * .53, b - radius * .33, k, c - radius * .19, z);
  for (let n = 0; n < 9; n++) {
    const t = .08 + .071*n + .057*bark();
    const u = t < .43 ? a + (b - a) * t / .43 : b + (c - b) * (t - .43) / .3;
    const side = n % 3 ? -1 : 1;
    const d = radius * (1 - .47*t) * side;
    line(p, '#423836', .93 + 1.42*bark(), u + d, t*h, u - d * bark(), t*h + .82);
  }
}

// Blackened leader with a splinter of heartwood. Leave an open side
// above the fork so the next tree shows between the broken branches.
function snag(p: Pen, r: Roll): void {
  const char = '#292d30';
  line(p, char, 15, 0, -5, 0, 38, -6, 102);
  line(p, char, 10, -6, 98, 1, 166, 0, 208);
  line(p, '#775344', 5, -3, 5, -6, 43, -9, 101, -2, 166, -3, 205);
  line(p, '#cb9763', 2.5, -9, 61, -11, 100, -7, 124);
  line(p, char, 4, -3, 206, -6, 222);
  line(p, '#d2ac75', 3, -3, 214, 1, 201, 4, 210);
  for (const [x, y, dx, dy] of [[0, 34, -50, 46], [-3, 71, 26, 8], [-5, 103, 58, 60],
    [-1, 138, -39, 17], [1, 167, 18, 12], [1, 184, -18, 16]]) {
    const u = x + dx * .7, v = y + dy * .34;
    line(p, char, 6, x, y, u, v, x + dx, y + dy);
    line(p, '#936849', 2, x, y + 2, u, v + 2, x + dx, y + dy);
    if (dy > 15) line(p, char, 3, u, v, u + dx * .49, v + r() * 8, u + dx * .58, v + 15);
  }
  for (const side of [-1, 1]) {
    line(p, char, 9, 0, 22, side * 16, 13, side * 28, -3);
    for (let i = 0; i < 11; i++) {
      const a = side * r() * 27, h = 13 + r() * 32;
      leaf(p, a, 2, side * (8 + r() * 23), h, 6, i % 3 ? '#47634a' : '#a17c3c');
    }
  }
}

// The burn ranges from newly exposed wood to bleached grey spars. Each
// fork starts at the same place on both faces of a standing trunk.
function brokenSpar(p: Pen, r: Roll, kind: Spray): void {
  const silver = kind === 'silverSpur', bent = kind === 'bentSpur';
  const fork = kind === 'forkedSpur', short = kind === 'blackSpur';
  const wood = silver ? '#918979' : short ? '#423234' : '#60463c';
  const skin = silver ? '#e3c797' : short ? '#866051' : '#c28b54';
  const ink = silver ? '#414240' : '#29272b';
  const lean = bent ? 42 : short ? -24 : fork ? -16 : 6;
  const height = short ? 143 : bent ? 184 : fork ? 164 : 208;
  const x = (t: number) => lean*t*t + 6*Math.sin(t*6);
  function limb(a:number,b:number,c:number,d:number,w:number) {
    line(p, ink, w, a,b,c,d);
    line(p, wood, w*.68, a-.9,b,c-.9,d);
    line(p, skin, w*.14, a-w*.27,b,c-w*.27,d);
  }
  for (let j=0; j<9; j++) {
    const t=j/9, u=(j+1)/9;
    const w=17-10*t;
    limb(x(t),t*height,x(u),u*height,w);
    const side = j%2 ? 1 : -1;
    const y0 = u*height;
    const dx = side * (17+r()*40);
    const rise = short ? 5+15*r() : 9+29*r();
    if (j===0 || (j>1 && r()>.27)) {
      const ax = x(u)+dx*.68, ay=y0+rise*.4;
      limb(x(u),y0,ax,ay,w*.42);
      limb(ax,ay,x(u)+dx,y0+rise,w*.23);
      if (j%3) line(p,ink,1.65,ax,ay,ax+side*(7+18*r()),ay+18*r());
    }
    for (let k=0;k<3;k++) {
      const off = (r()-.5)*w*.7;
      line(p, k===0 ? '#ba8052' : ink, 1.05, x(t)+off, t*height,x(u)+off*.83,y0-r()*13);
    }
  }
  if (fork) {
    limb(x(.62),height*.62,26,147,9);
    limb(26,147,35,194,6);
    limb(35,194,28,218,3.6);
    limb(28,172,62,182,3);
  }
  for(let j=0;j<4;j++) {
    const a=x(1)-3+j*2;
    line(p,j%2 ? skin : ink,2.4,a,height-4,a+(r()-.5)*9,height+5+r()*16);
  }
  for(const side of [-1,1]){
    limb(0,24,side*22,3,9);
    limb(side*19,5,side*43,-1,4);
    for(let j=0;j<12;j++) {
      const a = side*(14+28*r());
      leaf(p,a,1,side*(4+14*r()),13+r()*33,5+r()*3,j%3?'#647342':'#ad612f',1.4);
    }
  }
}

// Fireweed flowers open from the bottom of the spire. The tallest
// stems carry curled pods below a crown of violet buds in late summer.
function fireweed(p: Pen, r: Roll, kind: Drawing): void {
  const late = kind === 'fireweedSeed', early = kind === 'fireweedBud';
  blades(p, r, 'grass', .31);
  const stems = early ? [[-37, 139], [9, 202], [61, 167]] :
    late ? [[-53, 190], [18, 143], [47, 212]] : [[-71, 134], [-29, 219], [17, 165], [68, 195]];
  for (const [i, [dx, h]] of stems.entries()) {
    const bend = (r() - .6) * 41;
    const at = (t: number) => [dx * (.18 + .82 * t) + bend * Math.sin(t * 3.1), h * t];
    const stroke = Array.from({ length: 10 }, (_, k) => at(k / 9)).flat();
    line(p, '#412d33', 4.1, ...stroke);
    line(p, late ? '#cd9060' : '#b75c54', 2.1, ...stroke);
    for (let j = 0; j < 11; j++) {
      const t = .08 + j * .049;
      const side = j % 2 ? 1 : -1;
      const [x, y] = at(t);
      const run = side * (17 + r() * 20), rise = 7 + r() * 18;
      leaf(p, x, y, run, rise, 6 + r() * 7, late && j < 4 ? '#ad6232' : j % 2 ? '#477148' : '#82944a', 1.3);
      line(p, '#cebe75ad', 1.2, x, y, x + run * .8, y + rise * .8);
    }
    const count = Math.floor(h / 13);
    for (let j = count; j >= 0; j--) {
      const u = j / count, s = j % 2 === i % 2 ? 1 : -1;
      const [x, y] = at(.55 + .45 * u);
      const a = x + s * (4 + 11 * (1 - u) * r()), b = y + 6;
      line(p, '#ab5052', 2, x, y, a, b);
      if (late && u < .78) {
        // A split pod curls back from its tuft of silk. Fine threads would come out
        // as a tangle of single pixels, so the silk is a few soft dabs.
        line(p, '#96584a', 2, a, b, a + s * 4, b + 10, a + s * 11, b + 9);
        if (j % 3) for (const [across, up, size, tone] of [[1, 0, 6, '#9a8b92'], [5, 4, 5.4, '#c4b7b8'], [2, 7, 4.6, '#e9e0da']] as const) {
          dab(p, a + s * across + 2 * r(), b + up + 2 * r(), size, .72 * size, s * .6, tone);
        }
      } else if (u > (early ? .23 : .66) || i === 0 && j > count / 2) {
        leaf(p, a, b, s * 2, 7, 4.7, j % 3 ? '#b44c76' : '#e88493', .9);
      } else {
        const size = 3 + r() * 2;
        for (const side of [-1, 1]) for (const face of [-1, 1]) {
          dab(p, a + side * .82 * size, b + face * .72 * size, 1.16 * size, .84 * size,
            face * side * .9, face > 0 ? '#f791ad' : '#c83869', .74);
        }
        dab(p, a, b, 1.6, 1.6, 0, '#ffedb8');
      }
    }
  }
}

function flowers(p: Pen, r: Roll, kind: Spray): void {
  blades(p, r, 'grass', .38);
  // Each tuft is crossed with itself in the world. Stagger the blooms
  // vertically, leaving a few stems still in bud and one well clear.
  const daisy = kind === 'daisy';
  const heights = daisy ? [115, 186, 129, 158, 199, 99] : [122, 207, 174, 101, 156];
  for (let i = 0; i < heights.length; i++) {
    const x = (i - (heights.length - 1) / 2) * (daisy ? 33 : 37) + r() * 14 - 7;
    const y = heights[i] + r() * 15, s = i % 2 ? -1 : 1;
    const bend = x * .67 + s * (6 + r() * 12);
    line(p, '#313e38', 4, x * .25, 0, bend, y * .57, x, y);
    line(p, '#b3b359', 1.8, x * .25, 0, bend, y * .57, x, y);
    for (let j = 0; j < 6; j++) {
      const t = .24 + j * .139;
      const a = x * .25 * (1 - t) + t * bend, b = t * .57 * y;
      const run = (j % 2 ? 1 : -1) * (14 + r() * 20), rise = 13 + r() * 19;
      leaf(p, a, b, run, rise, 7 + r() * 6, j % 2 ? '#56804e' : '#899f51');
      line(p, '#c1c96eaa', 1.65, a, b, a + .68 * run, b + .68 * rise);
    }
    if (daisy) {
      const spread = .7 + .45 * r(), tilt = .35 + r() * .46;
      for (let j = 0; j < 9; j++) {
        const a = j * .698 + s * .4;
        const dx = 18 * Math.cos(a) * spread, dy = 18 * Math.sin(a) * spread * tilt - .24 * dx;
        dab(p, x + dx * .54, y + dy * .54, 10 * spread, 4.1, Math.atan2(dy, dx),
          dy > 0 ? '#fff9e5' : '#e4e2c3', 1.05);
      }
      dab(p, x, y, 5.8, 4.7, -.25, '#dc7f25', 1.4);
      dab(p, x - 1, y + 1, 3.8, 2, -.25, '#ffda4d');
    } else if (kind === 'goldenrod') {
      // A plumed, arching head made of many tiny florets.
      for (let j = 0; j < 8; j++) {
        const t = j / 8, b = y - t * y * .31, a = x + (bend - x) * t * .72;
        const run = (j % 2 ? 1 : -1) * (8 + t * 18);
        line(p, '#976224', 2.5, a, b, a + run * .5, b + 9, a + run, b + 7);
        for (let k = 0; k < 6; k++) {
          const u = a + run * k * .2, v = b + 12 - (k - 4) ** 2 * .45 + r() * 4;
          dab(p, u, v, 4, 5, -.2, '#e49428', 1);
          dab(p, u, v + 2, 3.8, 3, -.3, k % 2 ? '#ffdb51' : '#ffe58b');
        }
      }
    } else {
      for (let j = 0; j < 8; j++) {
        const side = j % 2 ? 1 : -1;
        const t = j / 8, b = y - t * y * .33, a = x + (bend - x) * t * .77;
        const u = a + side * (5 + 8 * t);
        line(p, '#5c7941', 2.7, a, b, u, b + 6);
        if (j < 2) {
          leaf(p, u, b + 5, side * 4, 8, 6, '#928adc', 1.2);
        } else {
          for (let k = -1; k <= 1; k++) {
            leaf(p, u, b + 6, k * 7 + side * 5, -16 + k * k * 4, 10, k ? '#6865ac' : '#b2adf3', 1.1);
          }
        }
      }
    }
  }
}

/** A blue flag's long swords, two upright petals and the three drooping
 * falls. A thin yellow blaze shows even against the water. */
function iris(p: Pen, r: Roll): void {
  blades(p, r, 'sedge', .88);
  for (const x of [-64, 30, -9, 72]) {
    const y = 208 - Math.abs(x) * .62 - r() * 44;
    line(p, '#2a4939', 6, x * .21, 6, x * .92, y * .8, x, y);
    line(p, '#9ca752', 3, x * .21, 6, x * .92, y * .8, x, y);
    for (const side of [-1, 1]) {
      leaf(p, x * .71, y * .42, 21 * side, y * .51, 10, '#789444');
      leaf(p, x, y, 12 * side, 27, 19, '#a6a4e0', 2);
      dab(p, x + side * 14, y - 6, 19, 10, -.44 * side, '#776dcc', 2);
      line(p, '#f3d060', 4, x, y, x + side * 14, y - 5);
    }
    dab(p, x, y - 13, 11, 16, .2, '#6561a5', 1.7);
    dab(p, x, y - 4, 4, 7, .2, '#ffd663');
  }
}

// Each: where it stands, how high, how big, and how far it has come: 2 in flower, 1
// still folded or gone over, 0 leaves alone. No two clumps carry the same flowers.
const TRILLIUMS: Partial<Record<Drawing, readonly (readonly [number, number, number, number])[]>> = {
  trillium: [[-62, 128, 1, 2], [54, 134, 1, 2], [-5, 164, 1, 2]],
  trilliumPair: [[72, 64, .62, 0], [-70, 96, .74, 1], [34, 158, 1.02, 2], [-26, 122, .82, 2]],
  trilliumLone: [[-78, 58, .66, 0], [66, 84, .78, 0], [30, 52, .56, 0], [-22, 134, .94, 2]],
};
function trillium(p: Pen, r: Roll, kind: Drawing): void {
  blades(p, r, 'grass', kind === 'trillium' ? .42 : .3);
  for (const [x, high, big, stage] of TRILLIUMS[kind]!) {
    const y = high + r() * 18, neck = y - 47 * big, twist = kind === 'trillium' ? 0 : .9 * (r() - .5);
    line(p, '#385432', 7 * big, x * .48, 3, x, stage ? y : neck);
    for (let i = 0; i < 3; i++) {
      const angle = -.4 + twist + i * Math.PI * 2 / 3;
      const dx = Math.cos(angle) * 60 * big, dy = Math.sin(angle) * 54 * big;
      leaf(p, x, neck, dx, dy, 45 * big, i === 1 ? '#6b9245' : stage ? '#326955' : '#46744c', 2.4);
      line(p, '#a3b657', 2.4 * big, x, neck, x + dx * .94, neck + dy * .94);
    }
    if (stage === 1) {
      // One petal folded over the next, going pink as it fades.
      leaf(p, x, y - 6, -9, 30, 17, '#e9cdbb', 2);
      leaf(p, x + 1, y - 6, 10, 27, 15, '#f7e6d2', 2);
      leaf(p, x, y - 8, 0, 17, 13, '#5d8747', 1.8);
    }
    if (stage < 2) continue;
    for (let i = 0; i < 3; i++) {
      const angle = 1.63 + i * Math.PI * 2 / 3 + r() * .38 + twist;
      const dx = Math.cos(angle) * 37 * big, dy = Math.sin(angle) * 34 * big;
      leaf(p, x, y, dx, dy, 29 * big, i === 2 ? '#e2dab9' : '#fff9dc', 2);
      line(p, '#d6c18d', 1.8, x, y, x + dx * .57, y + dy * .57);
    }
    dab(p, x, y, 7 * big, 7 * big, 0, '#f8c346', 2);
  }
}

// Three-toothed cinquefoil, in the thinnest soil of all: a loose rosette of small
// leaves in threes, crimson at the rim of it, and a few dry stalks of seed.
function cinquefoil(p: Pen, r: Roll): void {
  const tones = ['#33513a', '#4e7343', '#7f8f4a', '#8e3f33', '#b7543a', '#6d2f33'];
  for (const [x, y] of [[-34, 128], [18, 150], [52, 112]]) {
    line(p, '#6d4b35', 2.2, .3 * x, 6, .6 * x, .6 * y, x, y);
    for (let i = 0; i < 4; i++) { const a = x + 15 * (r() - .5), b = y + 12 * (r() - .3); line(p, '#6d4b35', 1.5, x, y - 12, a, b); dab(p, a, b, 3.6, 4.4, 0, i % 2 ? '#c9a878' : '#a9764c', 1.1); }
  }
  const leaves = Array.from({ length: 27 }, (_, i) => {
    const way = Math.PI * (.04 + .92 * r()), far = 24 + 88 * Math.sqrt((i + .5) / 27) * (.75 + .4 * r());
    return [far * Math.cos(way) * .88, 8 + .62 * far * Math.sin(way), far / 112] as const;
  }).sort((a, b) => b[1] - a[1]);
  for (const [x, y, rim] of leaves) {
    line(p, '#7a4338', 1.9, .16 * x, 2, .6 * x, .72 * y, x, y);
    const tone = tones[rim > .62 && r() < .62 ? 3 + Math.floor(2.99 * r()) : Math.floor(2.99 * r())], size = 17 + 8 * r(), lean = 1.57 - .5 * Math.sign(x) * r();
    for (const k of [-1, 1, 0]) { const a = lean + .92 * k, dx = size * Math.cos(a), dy = .84 * size * Math.sin(a); leaf(p, x, y, dx, dy, .62 * size, tone, 1.5); line(p, '#d9b873', .9, x, y, x + .7 * dx, y + .7 * dy); }
  }
}

// White-tipped reindeer lichen. Dark stems join the cushions low
// down while individual forks stand out along the outer edge.
function lichen(p: Pen, r: Roll): void {
  // Islands of pale antler-like growth share a few dark threads at
  // the base. Let the colour of the underlying rock show between them.
  const silver = ['#7a8e72', '#899772', '#a8b290', '#c2c9ab'];
  for (const [x, y, spread] of [[-72, 53, 26], [56, 72, 33], [-25, 104, 29],
    [26, 32, 24], [-8, 46, 36], [67, 132, 14], [-85, 101, 12]]) {
    for (let i = 0; i < spread; i++) {
      const t = i * 2.4, d = Math.sqrt(i / spread) * spread;
      const a = x + Math.cos(t) * d, b = y + Math.sin(t) * d;
      const w = 3 + r() * 7;
      const dx = (r() - .5) * 20;
      const tip = b + w * (1 + 1.67 * r());
      const mid = .53 * tip + .47 * b;
      const tone = silver[Math.floor(r() * 4)];
      dab(p, a, b, w, w * .72, t, '#495e49');
      line(p, '#445343', 6.6, a, b, a + dx, mid, a + dx + 4, tip);
      line(p, tone, 4.8, a, b, a + dx, mid, a + dx + 4, tip);
      line(p, tone, 3.5, a + dx, mid, a + dx - 6, tip - 2, a + dx - 5, tip + 5);
      if (i % 3) {
        line(p, '#ccd0ab', 2.7, a + dx + 4, tip - 3, a + dx + 6, tip + 3);
        dab(p, a + dx - 6, tip, 2.3, 3, t, '#bbc7a5');
      }
    }
  }
}

// One woody runner with its socket at the left. The painted midrib
// sits in the fold of the two wings (y = 128 - 12 in the atlas).
function creepingTip(p: Pen, r: Roll, kind: string): void {
  const old = kind === 'juniperCone' || kind === 'juniperRipe';
  const tones = old ? ['#1f3936', '#28534a', '#447460', '#78a18b', '#b7cbb1']
    : ['#213e36', '#305d48', '#507b56', '#84a45e', '#bec884'];
  // Leave the first crook bare on fruiting wood. A shorter, denser
  // flush of new growth crowns the long windward shoot.
  const forks = kind === 'juniperTip'
    ? [[-71, 39, -40], [-52, 41, 63], [-22, 48, -59], [5, 51, 39], [29, 50, -28], [52, 37, 17]]
    : kind === 'juniperBud'
    ? [[-84, 38, 36], [-55, 53, -76], [-38, 50, 47], [0, 42, 68], [8, 51, -39], [43, 37, 36], [48, 44, -17]]
    : kind === 'juniperCone'
    ? [[-59, 57, 74], [-43, 47, -37], [-3, 44, -79], [11, 47, 44], [42, 37, -35], [53, 32, 19]]
    : [[-80, 38, -32], [-50, 58, 42], [-34, 64, -71], [-7, 42, 68], [33, 43, 37], [40, 47, -22]];
  line(p, '#1b3331', 11, -122, 116, -67, 117, -38, 114, 39, 116);
  line(p, '#89563b', 7, -122, 116, -67, 117, -38, 114, 39, 116);
  line(p, '#d3975d', 2, -116, 118, -71, 119, -45, 117);
  line(p, '#604030', 2.6, -89, 115, -52, 113, -21, 112);

  function shoot(x: number, y: number, dx: number, dy: number) {
    const length = Math.hypot(dx, dy);
    p.save();
    p.translate(x, y);
    p.rotate(Math.atan2(dy, dx));
    line(p, '#1c3b35', 7, 0, 0, length, 0);
    line(p, old ? '#996744' : '#92714b', 3.4, 0, 1, length, 1);
    // A whorl turns as the stem grows. Two needles catch the light
    // on the far side, a shorter one crosses the twig in front.
    const rings = Math.ceil(length / (8 + 3 * r()));
    const twist = r() * 4;
    for (let i = 0; i < rings; i++) {
      const t = i / rings, at = length * t;
      const pitch = .74 + .49 * r() - .28 * t;
      const roll = Math.sin(twist + i * 1.79);
      for (const side of [-1, 1, 0]) {
        const angle = side * pitch + (side ? .24 : .56) * roll;
        const len = (side ? 21 : 15) + 9 * r();
        const a = Math.cos(angle) * len, b = Math.sin(angle) * len;
        const light = Math.min(4, Math.floor(.34 + t * 2 + r() * 1.29 + (side ? 0 : .46)));
        const u = at + r() * 3, v = side * 1.4;
        leaf(p, u, v, a, b, 4.2 + r() * 2.1, tones[light], 1.25);
        if (!side || r() < .44) {
          const band = light === 4 ? '#ebe1b3' : tones[light + 1];
          line(p, band, 2.15, u + a * .22, v + b * .22, u + a * .8, v + b * .8);
        }
      }
    }
    p.restore();
  }
  // Short scales cling to the bare wood below the first green tuft.
  for (let j = 0; j < 5; j++) {
    const x = -116 + j * 10;
    const side = j % 2 ? 1 : -1;
    leaf(p, x, 116, 8 + r() * 9, side * (5 + 12 * r()), 4.3, old ? '#a67242' : tones[1], 1.3);
  }
  for (const [x, dx, dy] of forks) shoot(x, 116, dx, dy);
  // Secondary shoots break the outline of the long side branches.
  if (kind === 'juniperRipe') {
    shoot(-4, 86, 11, -42);
    shoot(15, 149, 44, 6);
  } else if (kind === 'juniperBud') {
    shoot(-27, 73, 39, -9);
    shoot(26, 155, 41, 2);
  } else if (kind === 'juniperCone') {
    shoot(-30, 154, 45, 11);
    shoot(16, 79, 46, -11);
  }
  shoot(-11, 116, 108, kind === 'juniperBud' ? -8 : 8);
}

// Common juniper. Short needles grow in whorls on crooked, woody
// sprays. Leave a window under the tallest stem and blue fruit low down.
// Creeping juniper: blue-green needles in long pads, silvery where they catch the sky.
function juniper(p: Pen, r: Roll): void {
  const leaves: Foliage = { blade: 'lance', size: 13, slim: .15, hang: -.55, pen: '#1a2e30', tones: ['#1c3a3a', '#2f554e', '#4e7a69', '#82a084', '#c0cba0'] };
  const ways = [[-10, -4, -40, 34, -88, 50], [6, -4, 24, 84, 40, 166], [-6, -4, -28, 70, -56, 142], [8, -4, 46, 50, 80, 104], [0, -4, -4, 96, -10, 192], [9, -4, 46, 18, 96, 38]];
  bough(p, r, [-22, 92, 32, 25, .9], leaves);
  bough(p, r, [30, 88, 32, 25, .9], leaves);
  for (const way of ways) limb(p, '#7d5638', '#b98c60', 5, 1.4, ...way);
  const pads: Bough[] = [[-8, 200, 17, 17], [40, 176, 18, 17], [-50, 156, 19, 17], [14, 150, 22, 18, .25], [80, 114, 19, 15], [-24, 122, 26, 18, .2], [48, 122, 24, 17, .15], [-82, 88, 19, 14], [-54, 96, 24, 16, .15], [8, 98, 28, 18, .25], [94, 46, 17, 10, .1], [58, 72, 27, 16, .2], [-94, 48, 16, 10, .1], [-40, 54, 30, 16, .3], [14, 44, 33, 16, .4]];
  for (const pad of pads.sort((a, b) => b[1] - a[1])) bough(p, r, pad, leaves);
  for (const [x, y] of [[-48, 96], [60, 76], [2, 126], [-20, 58]]) for (let i = 0; i < 4; i++) {
    const u = x + 11 * (r() - .5), v = y + 9 * (r() - .5);
    dab(p, u, v, 3.6, 3.7, 0, '#3f5468', 1);
    dab(p, u + .9, v + 1.2, 1.7, 1.3, .3, '#a5b6c0');
  }
}

// The low heath of open rock. Blueberry after the first frost, wine-dark low
// down and scarlet where the sun gets in, or a week behind and half green. And
// bearberry, a leathery mat with red fruit tucked under the leaves. Each is a
// few swelling cushions on a narrow foot, and rounds off below as well: seen
// from above, a straight lower edge is the edge of a plank.
const HEATHS: Partial<Record<Drawing, { back: readonly Bough[]; pads: readonly Bough[] }>> = {
  blueberry: {
    back: [[-26, 112, 42, 28, .85], [36, 92, 40, 24, .85], [2, 58, 34, 18, 1]],
    pads: [[-26, 168, 32, 20], [16, 178, 20, 13, .1], [48, 138, 32, 19], [-68, 126, 28, 18], [90, 104, 21, 13], [4, 136, 32, 19, .15], [-100, 90, 15, 10, .1], [-32, 100, 34, 19, .2], [40, 96, 34, 19, .25], [-70, 72, 23, 12, .35], [2, 70, 34, 17, .35], [76, 66, 21, 11, .4], [-24, 42, 28, 12, .5], [28, 38, 26, 11, .55]],
  },
  blueberryTurn: {
    back: [[30, 112, 42, 26, .85], [-34, 98, 40, 24, .85], [0, 60, 34, 18, 1]],
    pads: [[38, 176, 28, 18], [0, 162, 26, 17], [-42, 144, 28, 18], [78, 136, 25, 16], [22, 130, 34, 19, .15], [-86, 112, 22, 14], [99, 98, 14, 10, .1], [-30, 102, 33, 18, .2], [58, 96, 32, 18, .2], [-66, 76, 22, 12, .3], [12, 74, 34, 17, .3], [-22, 46, 28, 12, .5], [38, 48, 28, 13, .5]],
  },
  // Pressed flat by the wind on one side, with a long low arm on the other.
  blueberryWine: {
    back: [[-40, 92, 40, 24, .85], [18, 72, 42, 20, .9], [64, 48, 34, 13, 1]],
    pads: [[-58, 142, 28, 18], [-26, 154, 21, 13, .1], [-88, 112, 22, 14], [-36, 118, 32, 17, .15], [4, 124, 25, 14, .1], [-62, 84, 27, 13, .3], [34, 98, 27, 14, .1], [-8, 86, 33, 16, .3], [66, 76, 25, 11, .15], [28, 62, 30, 12, .4], [100, 54, 19, 9, .1], [82, 44, 25, 9, .4], [-28, 48, 30, 12, .5], [40, 36, 30, 10, .55]],
  },
  // Half its leaves are down, and the rest hang on wiry stems with light between.
  blueberryRust: {
    back: [[-18, 74, 32, 17, .85], [26, 60, 30, 14, .9]],
    pads: [[-34, 196, 15, 10], [-46, 172, 20, 12, .1], [22, 178, 17, 11], [64, 158, 18, 11], [-84, 140, 17, 10], [8, 142, 22, 12, .15], [48, 128, 21, 12, .15], [-40, 122, 23, 12, .2], [92, 104, 16, 9], [-78, 92, 19, 10, .2], [16, 96, 26, 12, .3], [66, 84, 20, 10, .3], [-26, 70, 26, 12, .45], [30, 50, 27, 11, .5]],
  },
  // Crowberry trails: one long arm feeling its way over the stone, a short one the
  // other way, and a heap where they start.
  crowberry: {
    back: [[14, 50, 34, 17, .85], [-40, 34, 36, 12, .9]],
    pads: [[24, 88, 23, 12], [50, 70, 24, 12], [2, 72, 27, 13, .1], [-24, 60, 25, 10, .1], [30, 54, 30, 12, .3], [76, 46, 20, 10, .1], [-54, 48, 24, 10, .1], [-6, 46, 30, 11, .35], [-82, 38, 21, 9], [56, 34, 26, 10, .4], [-104, 26, 16, 7], [-36, 32, 28, 9, .4], [98, 26, 15, 7, .1], [-72, 22, 25, 8, .45], [14, 30, 34, 11, .5], [-14, 16, 34, 9, .55], [44, 16, 34, 9, .55], [80, 18, 20, 7, .5]],
  },
  bearberry: {
    back: [[-34, 72, 40, 16, .85], [34, 66, 40, 16, .85]],
    pads: [[-22, 112, 29, 14], [22, 102, 26, 13, .1], [-60, 102, 26, 13], [62, 94, 27, 13], [-92, 88, 17, 10, .1], [96, 78, 15, 9, .1], [0, 82, 35, 15, .2], [-44, 74, 30, 12, .25], [46, 68, 31, 13, .25], [-74, 62, 18, 8, .35], [78, 54, 15, 7, .35], [2, 50, 34, 13, .35], [-34, 42, 22, 9, .45], [36, 38, 21, 8, .45], [0, 24, 24, 9, .5]],
  },
};
function heath(p: Pen, r: Roll, kind: Drawing): void {
  const needled = kind === 'crowberry';
  const evergreen = kind === 'bearberry', { back, pads } = HEATHS[kind]!;
  const red: Foliage = { blade: 'oval', size: 10, slim: .35, hang: -.1, pen: '#2c1f25', tones: ['#431d25', '#74302e', '#a34834', '#c96d3f', '#ecab6c'] };
  const green: Foliage = { ...red, pen: '#1f2f2b', tones: ['#26402f', '#456038', '#728440', '#a5a64e', '#d8c878'] };
  const wine: Foliage = { ...red, pen: '#241a26', tones: ['#321d2b', '#532a37', '#7a3b45', '#a05a55', '#cf977a'] };
  const rust: Foliage = { ...red, slim: .32, pen: '#2c241f', tones: ['#46301f', '#734a27', '#a4702f', '#cf9c48', '#efd08a'] };
  // What a cushion may turn to, from the sunny top down to the foot.
  const turns: Partial<Record<Drawing, readonly Foliage[]>> = {
    blueberry: [red, red, rust, red, wine, red, green, wine], blueberryTurn: [rust, green, red, green, green, rust, green, green],
    blueberryWine: [red, wine, wine, rust, wine, wine, green, wine], blueberryRust: [rust, rust, red, rust, rust, green, rust, wine],
  };
  const turned = turns[kind] ?? [];
  const needles: Foliage = { blade: 'lance', size: 8, slim: .2, hang: -.45, pen: '#1a2928', tones: ['#1e322d', '#33503a', '#566d3e', '#8b8a48', '#c2a765'] };
  const mat: Foliage = { blade: 'round', size: 11, slim: .38, hang: .15, pen: '#182a28', tones: ['#18352e', '#28503b', '#467046', '#7c944f', '#b8bd70'] };
  // A mat lies low. Much taller than this it is an egg that somebody set down.
  p.save();
  if (evergreen) p.scale(1, 1.12);
  for (const b of back) bough(p, r, b, needled ? needles : evergreen ? mat : kind === 'blueberryTurn' ? green : kind === 'blueberryRust' ? rust : wine);
  // Every cushion has a wiry stem of its own from the one foot.
  for (const [x, y] of pads) limb(p, '#8a5540', '#c08a66', 2.6, 1, .09 * x, -4, .4 * x, .36 * y, x, .9 * y);
  // It turns from the top down, a whole cushion at a time.
  for (const [x, y, wide, high, shade = 0] of [...pads].sort((a, b) => b[1] - a[1])) {
    const age = Math.min(turned.length - 1, Math.floor(turned.length * Math.max(0, Math.min(.999, 1 - y / 200 + .5 * (r() - .5)))));
    bough(p, r, [x, y, wide, high, shade], needled ? needles : evergreen ? mat : turned[age]);
    if (r() < .5) continue;
    const u = x + wide * (r() - .5), v = y - .55 * high;
    for (let i = 0; i < 4; i++) {
      const a = u + 13 * (r() - .5), b = v + 9 * (r() - .5);
      dab(p, a, b, 3.9, 3.9, 0, evergreen ? '#b8382a' : needled ? '#1c1d27' : '#31425f', 1);
      dab(p, a + 1, b + 1.3, 1.6, 1.3, .3, evergreen ? '#f3ac7c' : '#93a7be');
    }
  }
  p.restore();
}

// On exposed points jack pines carry their weight on one side. Flat pads of
// needles sit along crooked limbs, with sky between them.
const PINE: Foliage = { blade: 'lance', size: 12, slim: .13, hang: -.35, tones: ['#14302f', '#204840', '#376853', '#62895a', '#a0b56e'], pen: '#142629' };
function jackpine(p: Pen, r: Roll): void {
  const bark = ['#6e4d39', '#b68b64'] as const;
  const limbs = [[-3, 58, -26, 70, -64, 72], [2, 98, 30, 100, 78, 112], [0, 84, -34, 92, -84, 110], [9, 136, -14, 140, -46, 154], [9, 150, 32, 148, 66, 162], [14, 174, 2, 182, -20, 194], [4, 120, 24, 128, 50, 134]];
  const pads: Bough[] = [[-66, 76, 27, 11], [-34, 76, 24, 9, .3], [80, 116, 30, 12], [46, 106, 25, 10, .3], [-86, 115, 25, 11], [-48, 101, 26, 10, .3], [-46, 159, 27, 12], [-18, 146, 20, 9, .3], [68, 166, 28, 12], [38, 154, 22, 9, .3], [-22, 198, 24, 11], [28, 210, 24, 13], [8, 184, 22, 10, .2], [44, 134, 17, 8, .2]];
  bough(p, r, [12, 118, 30, 13, .9], PINE);
  bough(p, r, [6, 168, 26, 12, .8], PINE);
  limb(p, bark[0], bark[1], 9, 3, 0, -3, -8, 76, 11, 139, 8, 169, 28, 206);
  for (const way of limbs) limb(p, bark[0], bark[1], 3.6, 1.6, ...way);
  // A dead spur, bare since the last hard winter.
  limb(p, '#8a7462', '#bba58c', 2.6, .8, -4, 44, -24, 50, -44, 46);
  limb(p, '#8a7462', '#bba58c', 1.6, .7, -24, 50, -32, 58, -40, 60);
  for (const pad of pads.sort((a, b) => b[1] - a[1])) bough(p, r, pad, PINE);
}

// A light, airy tree. Feathery pads hang off thin branches on both sides of a
// straight bole, narrower towards the top, with sky between them.
function tamarack(p: Pen, r: Roll, kind: Drawing): void {
  const gold = kind === 'tamarackGold';
  const leaves: Foliage = { blade: 'lance', size: 9, slim: .17, hang: .5, pen: gold ? '#3a2f22' : '#1f3330',
    tones: gold ? ['#5e4724', '#94702b', '#cb9831', '#ecba49', '#ffdf85'] : ['#23443a', '#3d6547', '#678a4c', '#98ab56', '#cdcc78'] };
  const pads: Bough[] = [];
  for (let i = 0; i < 11; i++) for (const side of [-1, 1]) {
    if (gold ? i === 1 && side < 0 || i === 4 && side > 0 : i === 0 && side > 0 || i === 5 && side < 0) continue;
    const y = 40 + i * 16 + 9 * r(), run = side * (98 * (1 - y / 236) ** .8 + 8) * (.72 + .34 * r()), sag = 6 + 7 * r();
    limb(p, '#7d5636', '#b98a58', 2.8 - .14 * i, 1, 0, y + 7, .5 * run, y + 2, run, y - sag);
    const wide = Math.max(9, Math.abs(run) * .33);
    pads.push([.4 * run, y - 1, wide, 8 - .22 * i, .45], [.82 * run, y - .75 * sag, .95 * wide, 8 - .2 * i, .1 * r()]);
  }
  limb(p, '#8a5f3b', '#c79a66', 7, 1.6, 0, -6, 0, 70, 0, 150, 0, 224);
  for (const pad of pads.sort((a, b) => b[1] - a[1])) bough(p, r, pad, leaves);
  bough(p, r, [0, 216, 11, 12], leaves);
  bough(p, r, [2, 196, 15, 9, .1], leaves);
}

// Cedar sprays bow outward with the weight of the tips. Leave a few
// windows through the crown, especially on the side with the fork.
// Branches turn up at the tip, with fans of scales hanging below each
// bend. Keep a gap at the crotch so the stem catches light in profile.
function cedar(p: Pen, r: Roll, kind: Drawing): void {
  const forked = kind === 'cedarFork';
  const bark = '#5e4233', shadow = '#1d3834';
  line(p, shadow, 11, 0, -4, 1, 68, -2, 123, 2, 181);
  line(p, bark, 7, 0, -4, 1, 68, -2, 123, 2, 181);
  line(p, '#c28754', 2, -2, 12, -1, 68, -4, 123, 1, 181);
  line(p, shadow, 5, 2, 171, -2, 218);
  line(p, bark, 2.5, -1, 121, 22, 153, 24, 180);
  const sprig = (x: number, y: number, dx: number, dy: number, lit: number) => {
    const tone = lit > .75 ? '#799e66' : lit > .53 ? '#4a8768' : lit > .25 ? '#2c5e50' : '#1e463e';
    const size = Math.hypot(dx, dy);
    // A column of scales about a dark spine, broken by short side shoots.
    leaf(p, x, y, dx, dy, size * .34, shadow, .8);
    for (let i = 0; i < 6; i++) {
      const t = .07 + i * .118;
      const s = (i % 2 ? 1 : -1) * (.22 + r() * .23) * (1 - t);
      const a = x + t * dx, b = y + t * dy;
      const u = dx * .43 + s * dy, v = dy * .43 - s * dx;
      leaf(p, a, b, u, v, size * .16, tone, .68);
      if (i % 2 && lit > .39) line(p, '#bad274ca', 1.1, a, b, a + u * .78, b + v * .78);
    }
  };
  const arms = forked
    ? [[69,-58,-11],[73,98,3],[104,-96,-7],[130,87,-15],[157,-63,9],[179,64,-8],[200,-30,12]]
    : [[52,-89,-9],[46,73,-6],[90,96,-12],[101,-58,-14],[116,54,-7],[131,-89,3],[145,68,11],
      [173,-54,-8],[172,32,6],[201,-22,4]];
  if (forked) {
    line(p, shadow, 7, 0,82, -23,108, -45,175);
    line(p, '#835b36', 3, 0,82, -23,108, -45,175);
    for (let i = 0; i < 12; i++) sprig(-31-i, 129+4*i, -(13+r()*31), 22+9*r(), .3+.56*r());
  }
  for (const [y, run, rise] of arms) {
    const side = Math.sign(run);
    const pos = (t: number) => [run * t, y + rise * t - Math.sin(Math.PI * t) * 8];
    const [u, v] = pos(.5);
    line(p, shadow, 4.5, 0, y, u, v, run, y + rise);
    line(p, '#916446', 1.8, 0, y + .5, u, v + .5, run, y + rise);
    const count = Math.ceil(Math.abs(run) / 9);
    for (let j = count; j > 0; j--) {
      const t = j / count;
      const [x, h] = pos(t);
      const len = (1.28 - .46 * t) * (1.23 - y * .0019);
      const a = side * len;
      const drop = len * (9 + r() * 16);
      sprig(x, h, 11 * a, -drop, .13);
      sprig(x, h, a * (16 + 10 * r()), 6 - drop * .63, .28 + r() * .24);
      sprig(x - 3 * side, h, 15 * a, (6 + r() * 12) * len, .45 + r() * .51);
      sprig(x - 4 * side, h + 1, 17 * a, len * (4 + r() * 11), .33 + r() * .46);
      if (r() > .85) {
        dab(p, x, h - 6, 1.8, 3, -.45 * side, '#a97a45', .8);
        dab(p, x, h - 4, 1.2, 1.5, 0, '#d5b16e');
      }
    }
  }
  // Break the leader into two uneven growths. The lower one turns
  // sideways to the light, leaving a wedge of sky between the forks.
  const crown = forked ? -1 : 1;
  line(p, shadow, 3, 0, 182, 3 * crown, 214, 9 * crown, 224);
  line(p, '#b48e52', 1.4, 2 * crown, 198, 3 * crown, 214, 9 * crown, 224);
  for (const [x, y, dx, dy] of [[0,194,-23,4],[1,202,16,10],[3,213,-11,7],[5,216,6,11],
    [24,169,16,8],[22,161,-9,13],[1,176,-32,8],[0,186,13,4]]) {
    sprig(x * crown, y, dx * crown, dy, .44 + r() * .51);
  }
}

// Each bough bends under its load, then turns into the sun. Draw the
// shadowed, hanging shoots first. A few irregular combs along the top
// of the limb catch light between them, even on a very narrow sapling.
function spruce(p: Pen, r: Roll, kind: Drawing): void {
  const shade = '#152e30';
  const cool = ['#1a3437', '#22423d', '#2e5348', '#396551'];
  const light = kind === 'spruceGap' ? ['#395450', '#4d7567', '#629881', '#a7c084']
    : ['#3d6951', '#508163', '#718e55', '#a8b966'];
  line(p, shade, 9, 0,-5, 0,88, -1,166, 1,215);
  line(p, '#7e5943', 5, 0,-5, 0,88, -1,166);
  line(p, '#c78a52', 1.5, 1,9, 1,88, 0,166);
  for (let j = 0; j < 11; j++) {
    const y = 17 + j * 9 + 4 * r(), s = j % 2 ? 1 : -1;
    line(p, shade, 2, 0,y, 9*s,y-4, 18*s,y-2);
  }
  const arms = kind === 'spruceGap'
    ? [[52,0,82],[79,47,12],[101,96,102],[128,89,0],[145,68,83],[164,27,56],[188,59,24],[210,21,15]]
    : kind === 'spruceShelf'
      ? [[62,105,83],[79,74,0],[91,0,90],[123,90,106],[133,0,54],[156,42,23],[179,80,48],[206,16,43]]
      : [[61,97,69],[83,76,110],[97,102,0],[114,0,86],[130,74,58],[147,85,72],[164,48,38],[185,57,49],[201,21,29]];
  for (const [y, left, right] of arms) for (const s of [-1, 1]) {
    const span = s < 0 ? left : right;
    if (!span) continue;
    const h = y + 10 * (r() - .5);
    const sag = span * (kind === 'spruceShelf' ? .31*r() : .065 + .14*r()), bend = 5 + .053 * span;
    const at = (t: number) => h - t * sag - 4*t*(1-t)*bend;
    const wood = [0,h, s*span*.33,at(.33), s*span*.71,at(.71), s*span,at(1)];
    line(p, shade, 4.5, ...wood);
    line(p, '#946342', 1.9, ...wood);
    const count = Math.ceil(span/6);
    for (const sunny of [false,true]) for (let j = count; j >= 1; j--) {
      const t = j/count, x = span*s*t, b = at(t);
      const size = (.69 + r() * .62) * (.84 + .28 * Math.sin(t*3)) * (1 - y*.00125);
      const run = s * Math.min(121 - Math.abs(x), (12 + 13*r()) * size);
      const lift = sunny ? (4 + r()*6) * size : (-7 - r()*15) * size;
      const tone = Math.min(3, Math.floor(.46 * t + r() * 2.7));
      const paint = sunny ? light : cool;
      // Cooler, drooping secondary twigs behind the short sunlit
      // shoots. Space the needles so the background can show through.
      const taper = 1.16 - t * .31;
      const trunk = x - 4*s;
      const tint = paint[Math.max(0,tone-1)];
      leaf(p, trunk,b, run,lift, size * (sunny ? 3.7 : 5.6) * taper, tint, .8);
      line(p, sunny ? '#678251' : '#304637', 1.3, trunk,b, trunk+.63*run,b+.55*lift, trunk+run,b+lift);
      for (let k = 0; k < 5; k++) {
        const u = (k + 1) / 6;
        const a = x - 4*s + u*run, c = b + u*lift;
        const dx = run*(.26 + .29*r()), dy = lift*.32 + (k%2 ? -5 : 6)*size;
        line(p, paint[tone], 1.65*size, a,c, a+dx,c+dy);
        if (sunny && k%2 === 0) line(p, light[Math.min(3,tone+1)], 1.1, a,c+1, a+dx*.81,c+dy*.82+1);
      }
    }
  }
  // One spring leader with a bent tip and two smaller side shoots.
  // Keep its base on the stem shared by all three painted faces.
  const cant = kind === 'spruceGap' ? 5 : kind === 'spruceShelf' ? -7 : 2;
  line(p, '#243e39', 3, 0, 194, 0, 216, cant, 226);
  for (const [x, y, sign, span] of [[0, 195, -1, 19], [0, 202, 1, 13], [0, 214, -1, 8], [0, 217, 1, 6]]) {
    const height = 4 + 9 * r();
    line(p, cool[1], 3, x, y, sign * span, y + height);
    for (let i = 0; i < 7; i++) {
      const u = i / 7;
      const a = sign * span * u;
      const b = y + (height - 2) * u;
      const tip = Math.min(228, b + (i % 2 ? 5 : -2) + 3 * r());
      line(p, i % 2 ? light[2] : light[0], 1.8, a, b, a + sign * (3 + r() * 6), tip);
    }
  }
  line(p, '#d7b76f', 2, cant * .78, 224, cant, 227);
}

// Short sprays hanging towards the viewer interrupt the big lateral
// tiers. Let the bark show between them, down to the splayed roots.
function nearBoughs(p: Pen, r: Roll, cedar: boolean): void {
  const shadow = cedar ? '#203f39' : '#183631';
  const tips = cedar ? '#639168' : '#48795c';
  // A foreshortened shoot runs across the stem and divides towards
  // its tip. Leave space under it instead of a solid horizontal shelf.
  const twig = seededRandom(Math.floor(r() * 0x100000));
  const heights = cedar ? [55, 108, 137, 187] : [68, 95, 141, 173, 204];
  for (const level of heights) {
    const y = level + (twig() - .5) * 15;
    const side = twig() < .5 ? 1 : -1;
    const reach = 1.19 - y / 300;
    const run = (8 + 18 * twig()) * side * reach;
    const drop = (19 + 17 * twig()) * reach;
    line(p, shadow, 4, 0, y, run * .54, y - drop * .36, run, y - drop);
    for (let i = 0; i < 9; i++) {
      const t = (i + .5) / 10;
      const sign = i % 2 ? 1 : -1;
      const x = t * run;
      const base = y - drop * t * (.59 + .41 * t);
      const dx = (10 + twig() * 14) * sign * reach * (1.21 - t);
      const dy = (5 + 7 * twig()) * reach;
      line(p, shadow, 4 * reach, x, base, x + dx, base - dy);
      for (let j = 0; j < 5; j++) {
        const k = j / 5;
        const a = x + dx * k, b = base - dy * k;
        const length = (6 + twig() * 9) * reach;
        const rise = j % 2 ? 3 : -6;
        line(p, j % 2 ? tips : '#284f41', 2.7 * reach, a, b, a + sign * length, b + rise * reach);
        if (j === 3) line(p, cedar ? '#8aaa60' : '#7fa57a', 1.35, a, b + 1, a + sign * length, b + 3);
      }
    }
  }
  // The lowest boughs trail on the ground and hide where the trunk goes in.
  for (const side of [-1, 1]) {
    const end = (38 + r() * 16) * side;
    limb(p, '#674e39', '#b69059', 4, 1.4, 0, 38, .5 * end, 30, end, 17);
    bough(p, r, [.55 * end, 25, 25, 11, .35], { ...PINE, size: 14, hang: .35 });
    bough(p, r, [end, 17, 24, 10, .15], { ...PINE, size: 14, hang: .3 });
  }
}

// A gnarled foot with the ground crossing the drawing at about y=17.
// A root rises over the moss, forks and disappears back into the bank.
// Leave little windows under the elbows instead of a solid lower edge.
function roots(p: Pen, r: Roll, kind: Spray): void {
  const fallen = kind === 'windfall', thorn = kind === 'briar';
  const bark = fallen ? '#88654a' : '#73513e';
  function limb(x: number, y: number, knee: number, high: number, tip: number, width: number): void {
    const side = Math.sign(tip - x);
    const elbow = knee - 9 * side, toe = tip - 25 * side;
    p.beginPath();
    p.moveTo(x, y);
    p.quadraticCurveTo(elbow, high - width * .35, knee, high);
    p.quadraticCurveTo(knee + 11 * side, high + 2, toe, 28);
    p.quadraticCurveTo(tip, 33, tip, 7);
    p.lineTo(toe - 8 * side, 14);
    p.quadraticCurveTo(knee + 3 * side, high - width, elbow, high - width);
    p.lineTo(x, y - width * 1.55);
    p.closePath();
    fill(p, bark, 4, '#292e2b');
    line(p, '#453a31', 4, x, y - width, elbow, high - width * .75, knee, high - width * .68);
    line(p, '#c69761', 3.4, x, y - 4, elbow, high - 5, knee, high - 3, knee + 6 * side, high - 6);
    line(p, '#e0ba77', 1.6, elbow, high - 4, knee - 2 * side, high - 2);
    line(p, '#af8053', 2.8, toe, 24, tip - 9 * side, 23, tip - 3 * side, 13);
    line(p, '#322f29', 8, toe, 24, toe - 8 * side, 11, toe - 24 * side, 6);
    line(p, bark, 4, toe, 24, toe - 8 * side, 11, toe - 24 * side, 6);
  }
  // Low, irregular pieces of moss and broken shale in the hollows.
  for (let i = 0; i < 23; i++) {
    const x = r() * 176 - 88;
    dab(p, x, 14 + 15 * r(), 8 + 12 * r(), 7 + 11 * r(), r() - .5, i % 3 ? '#344d3a' : '#505b39', 2);
  }
  if (fallen) {
    line(p, '#2b302d', 18, -7, 45, 25, 94, 21, 130);
    line(p, bark, 11, -7, 45, 25, 94, 21, 130);
    line(p, '#e3bd85', 5, 21, 132, 24, 126);
    line(p, ink, 7, 23, 102, 45, 116, 54, 134);
    limb(-4, 74, -54, 56, -117, 29);
    limb(-9, 78, 45, 65, 103, 33);
    dab(p, -32, 50, 11, 13, .4, '#ba885b', 3);
    dab(p, -32, 50, 6, 7, .4, '#4b3b30', 2);
  } else if (kind === 'buttress') {
    limb(8, 9, 48, 102, 105, 26);
    limb(12, 119, -36, 75, -99, 33);
    limb(-6, 91, 8, 57, 64, 23);
  } else if (thorn) {
    limb(-45, 5, 19, 64, 112, 18);
    limb(62, 9, -15, 81, -110, 21);
    limb(19, 68, -28, 53, -75, 15);
  } else {
    // Also seen from above, running down the sloping third fan.
    // Sprawl out in uneven forks with pale grain on the upper side.
    const paths = [
      [-5, 0, 26, 63, -21, 99, 8, 128, 55, 120, 72, 157],
      [8, 33, -42, 37, -45, 94, -92, 83, -110, 131],
      [9, 59, 38, 105, 86, 57, 109, 75],
      [-47, 87, -36, 125, -56, 137, -50, 175],
      [5, 115, 24, 159, 2, 203, 41, 217],
    ];
    for (const [i, path] of paths.entries()) {
      for (const [pen, size, edge, offset] of [
        ['#29312a', 1, 5, 0], ['#694b36', 1, 0, 0], ['#b18454', .21, 0, -.25],
      ] as const) {
        let a = path[0], b = path[1];
        for (let j = 2; j < path.length - 2; j += 2) {
          const x = path[j], y = path[j + 1];
          const w = (i ? 13 : 23) * (1 - (j - 2) / (path.length - 4));
          const shift = offset * w;
          p.beginPath();
          p.moveTo(a, b);
          a = (x + path[j + 2]) / 2 + shift;
          b = (y + path[j + 3]) / 2;
          p.quadraticCurveTo(x + shift, y, a, b);
          p.lineWidth = w * size + edge;
          p.strokeStyle = pen;
          p.stroke();
        }
      }
      const x = path.at(-4)!, y = path.at(-3)!;
      for (let j = 0; j < 8; j++) {
        const u = x + (r() - .5) * 27, v = y + (r() - .5) * 25;
        leaf(p, u, v, (j % 2 ? 1 : -1) * (9 + r() * 14), 8 + r() * 21, 13,
          j < 4 ? '#315340' : j < 7 ? '#57793e' : '#9dae57', 1.8);
      }
    }
    limb(-7, 53, -51, 50, -108, 22);
    limb(13, 77, 61, 56, 103, 21);
  }
  // Thin hooked shoots across the wood. Change the balance of old
  // ochre leaves and fresh green ones from clump to clump.
  const shoots = thorn ? 12 : fallen ? 3 : kind === 'buttress' ? 6 : 2;
  for (let i = 0; i < shoots; i++) {
    const x = (r() - .5) * 135, s = x < 0 ? -1 : 1;
    const tip = x + s * (5 + r() * 26), bend = tip - s * (12 + 31 * r());
    const h = (thorn ? 205 : 160) * (.51 + r() * .49) - Math.abs(x) * .42;
    line(p, ink, 5.5, x * .68, 3, bend, h * .69, tip, h);
    line(p, thorn ? '#bb7748' : '#989b51', 2.4, x * .68, 3, bend, h * .69, tip, h);
    for (let j = 0; j < 5; j++) {
      const t = j / 5, a = bend + (tip - bend) * t, b = h * (.69 + .31 * t);
      const side = j % 2 ? s : -s;
      if (thorn && j === 1) line(p, '#473831', 3, a, b, a - 12 * s, b + 22, a - 19 * s, b + 24);
      else leaf(p, a, b, side * (11 + 12 * r()), r() * 23 + 4, 9 + r() * 5,
        i % 4 === 0 && j > 2 ? '#c79343' : j < 2 ? '#355539' : j < 4 ? '#658141' : '#a9ae55', 2);
    }
  }
  for (let i = 0; i < 17; i++) {
    const x = r() * 192 - 96, y = 16 + r() * 13;
    leaf(p, x, y, x * .23 + r() * 9 - 5, 12 + 24 * r(), 7, i % 3 ? '#46643d' : '#809344', 1.7);
  }
}

function grain(p: Pen, r: Roll): void {
  p.fillStyle = '#513f31';
  p.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 44; i++) {
    const x = r() * 274 - 103, y = 15 + r() * 221;
    const tip = x + 54 + r() * 132;
    line(p, i % 3 ? '#342f27' : '#795437', 3 + r() * 11, x, y, x + 41, y - 7, tip, y + 3);
    if (i % 5 === 0) line(p, '#b68b52', 3, x, y + 6, x + 42, y - 3, tip, y + 7);
  }
  for (const y of [13, 243]) line(p, '#212824', 32, 0, y, 124, y + 3, 256, y);
  for (let i = 0; i < 36; i++) {
    const x = 35 + 180 * r(), y = 93 + Math.sin(x * .04) * 36 + 56 * r();
    dab(p, x, y, 6 + r() * 18, 11 + r() * 28, -.45, i % 3 ? '#445235' : '#8d924c', 3);
  }
}

// These shorter sprays look out between the stems from a different
// angle than the green or straw-coloured fronds at their feet.
function twiglets(p: Pen, r: Roll, kind: number): void {
  const colours = kind === 0 ? ['#214134', '#436548', '#849e55']
    : kind === 1 ? ['#374d39', '#798141', '#bd9b48'] : ['#254440', '#38634e', '#699055'];
  const arms = kind === 0 ? [[-87, 110], [48, 129], [85, 67], [-36, 198]]
    : kind === 1 ? [[67, 178], [-76, 102], [91, 89]] : [[-91, 72], [79, 91], [-58, 144], [12, 129]];
  for (const [x, y] of arms) {
    const elbow = x * .54 + r() * 45 - 23, h = y * .62;
    line(p, ink, 7, x * .13, -5, elbow, h, x, y);
    line(p, kind === 1 ? '#a9663e' : '#806045', 3, x * .13, -5, elbow, h, x, y);
    for (let j = 0; j < 7; j++) {
      const t = j / 6, sign = j % 2 ? 1 : -1;
      const a = elbow + (x - elbow) * t, b = h + (y - h) * t;
      const u = a + sign * (8 + r() * 12), v = b + r() * 13;
      line(p, ink, 2.7, a, b, u, v);
      const shade = t > .59 && r() > .42 ? 2 : j % 2;
      leaf(p, u, v, sign * 12, 18 * r() - 6, 8, colours[shade], 1.4);
      leaf(p, u, v, sign * (r() * 17 - 9), 10 + r() * 12, 7, colours[1], 1.5);
      if (kind === 2 && j === 4) {
        for (let i = 0; i < 3; i++) dab(p, u + i * 5, v - 3 - i % 2 * 6, 4, 4, 0, '#748192', 1.6);
      }
    }
  }
}

// Three drawings of the edge of a pond, seen from above. They lie flat on the
// water and take the light as it does, and what is painted blue moves with it.
// One stroke of the brush, frayed at both ends.
function sweep(p: Pen, r: Roll, x: number, y: number, long: number, thick: number, colour: string, bow = 12, way = 0): void {
  const bent = (r() - .5) * bow, lean = way + (r() - .5) * .07, c = Math.cos(lean), s = Math.sin(lean), over: number[][] = [], under: number[][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, body = Math.sin(Math.PI * t) ** .55, u = (t - .5) * long, v = bent * Math.sin(Math.PI * t);
    over.push([u, v + thick * body * (.6 + .45 * r())]);
    under.push([u, v - thick * body * (.45 + .5 * r())]);
  }
  p.beginPath();
  for (const [u, v] of [...over, ...under.reverse()]) p.lineTo(x + u * c - v * s, y + u * s + v * c);
  p.closePath();
  fill(p, colour);
}
// Manna grass: long blades that lie on the water, all drawn one way.
function floating(p: Pen, r: Roll, x: number, y: number, way: number, count: number, long: number): void {
  for (let i = 0; i < count; i++) {
    const a = way + (r() - .5) * .7, n = long * (.55 + .5 * r()), bend = (r() - .5) * .8, u = x + (r() - .5) * 20, v = y + (r() - .5) * 8;
    const at = (t: number) => [u + n * t * Math.cos(a + bend * t), v + n * t * Math.sin(a + bend * t)];
    for (const [w, colour] of [[4.4, '#2b4d46'], [2.7, ['#7f9a4a', '#a3ad56', '#5f8447', '#c0ba6a'][Math.floor(4 * r())]]] as const) line(p, colour, w, u, v, ...at(.35), ...at(.7), ...at(1));
  }
}
function duckweed(p: Pen, r: Roll, x: number, y: number, wide: number, tall: number): void {
  for (let j = 0; j < 17; j++) dab(p, x + (r() + r() - 1) * wide, y + (r() + r() - 1) * tall, 1.6 + 1.7 * r(), 2.3 + 2.1 * r(), 0, ['#6d8c3e', '#8ba548', '#abbd5c'][j % 3]);
}
const PEAT = ['#262c20', '#333a25', '#424b2a', '#526032', '#62713a'];

// The bank is at the foot of this one: sodden moss, black peat, then clear
// shallows that let go of the bank in strokes.
function shallows(p: Pen, r: Roll): void {
  const swing = r() * 6.3, shelf = (x: number) => 52 + (104 + 24 * Math.sin(x * .031 + swing)) * Math.sqrt(Math.max(0, 1 - (x / 122) ** 2));
  const room = (x: number) => 2 * (121 - Math.abs(x)), water = ['#3f6b62', '#467a72', '#50887f', '#5b978a', '#63a091', '#66a292'];
  for (let i = 0; i < 64; i++) {
    const t = 1 - i / 63, x = (r() - .5) * 196 * (1 - .3 * t), y = 26 + (shelf(x) - 22) * (t + .13 * (r() - .5));
    // Whole over the lip, in pieces further out.
    if (r() < .55 * t * t * t) continue;
    sweep(p, r, x, y, Math.min(room(x), 58 + 84 * r()), (5 + 8 * (1 - t)) * (.8 + .6 * r()), water[Math.min(5, Math.floor(6 * t * (.7 + .5 * r())))]);
  }
  // Silt shows through in a few bars.
  for (let i = 0; i < 6; i++) {
    const x = (r() - .5) * 170;
    sweep(p, r, x, 48 + 52 * r(), Math.min(room(x), 34 + 60 * r()), 2.6 + 2.6 * r(), ['#707c56', '#7f865a', '#66805f'][i % 3]);
  }
  // The bank stands on its head in the water, stem by stem.
  for (let i = 0; i < 30; i++) {
    const x = (r() - .5) * 200, y = 34 + 8 * r(), n = (18 + 44 * r() * r()) * Math.sqrt(Math.max(0, 1 - (x / 126) ** 2)), lean = (r() - .5) * 7;
    line(p, i % 3 ? '#2f544d' : '#3a5f4a', 2 + 2.6 * r(), x, y, x + .4 * lean, y + .55 * n, x + lean, y + n);
  }
  for (let i = 0; i < 74; i++) {
    const x = (r() - .5) * 218, t = r(), y = -4 + 50 * t * Math.sqrt(Math.max(0, 1 - (x / 125) ** 2));
    sweep(p, r, x, y, Math.min(room(x), 13 + 32 * r()), 4 + 4.6 * r(), PEAT[Math.floor((t > .6 ? 2.4 : 5) * r())]);
  }
  for (let i = 0; i < 4; i++) duckweed(p, r, (r() - .5) * 170, 50 + 48 * r(), 26, 12);
  for (let i = 0; i < 3; i++) floating(p, r, (r() - .5) * 170, 30 + 16 * r(), 1.57 + (r() - .5) * 1.5, 5 + Math.floor(4 * r()), 104);
}

// Where the pond has come up over its bank: water from end to end.
function inlet(p: Pen, r: Roll): void {
  // Half as wide at the ends as in the middle.
  const half = (y: number) => 118 * Math.sqrt(Math.max(0, 1 - ((y - 112) / 128) ** 2)) * (.86 + .1 * Math.sin(.09 * y + 1.3) + .06 * Math.sin(.23 * y));
  // Dark and clear at the foot, where it stands in the moss. Out on the pond it
  // pales into the shallows there. Both ends come apart in strokes.
  const tone = (y: number) => ['#2d6564', '#34706f', '#3d7d7a', '#478b86', '#51948b', '#5b9b8d'][Math.max(0, Math.min(5, Math.floor(y / 36 + 1.5 * (r() - .5))))];
  for (let i = 0; i < 66; i++) {
    const y = 2 + 224 * i / 65, end = Math.min(1, y / 46, (232 - y) / 50), x = (r() - .5) * half(y) * (1.1 - .7 * end);
    if (r() > .3 + .8 * end) continue;
    sweep(p, r, x, y, 2 * (half(y) - Math.abs(x)) * (.62 + .36 * r()), (3 + 5 * end) * (.7 + .5 * r()), tone(y));
  }
  // Pondweed: strings of small oval leaves, bronze and olive.
  for (let i = 0; i < 8; i++) {
    const y = 14 + 200 * r(), x = (r() - .5) * 1.6 * half(y), way = (r() - .5) * 1.4;
    for (let j = 0; j < 8; j++) {
      const u = x + (j - 3.5) * 7 * Math.cos(way) + 5 * (r() - .5), v = y + (j - 3.5) * 7 * Math.sin(way) + 6 * (r() - .5);
      dab(p, u, v, 5 + 2.4 * r(), 3 + 1.2 * r(), way + .9 * (r() - .5), ['#74883f', '#8c9a48', '#85763a', '#5f8042'][Math.floor(4 * r())], .7);
    }
  }
  for (const side of [-1, 1]) floating(p, r, side * 88, 74 + 60 * r(), side < 0 ? .5 + .6 * r() : 2.1 + .5 * r(), 6, 92);
}

// The bank runs up the left side of this one. For the stretches by the dam,
// where nothing may be rooted.
function margin(p: Pen, r: Roll): void {
  const wave = (y: number) => 9 * Math.sin(.041 * y + 1) + 5 * Math.sin(.097 * y), water = ['#3f6b62', '#467a72', '#50887f', '#5b978a', '#63a091', '#66a292'];
  const ends = (y: number) => Math.sqrt(Math.max(0, 1 - ((y - 112) / 126) ** 2));
  for (let i = 0; i < 96; i++) {
    const t = 1 - i / 95, y = 6 + 214 * r(), x = -44 + 142 * t * ends(y) + wave(y) + 10 * (r() - .5);
    if (r() < .5 * t * t * t) continue;
    sweep(p, r, x, y, Math.min(2 * Math.min(y + 6, 232 - y), 50 + 74 * r()), (5 + 7 * (1 - t)) * (.8 + .6 * r()), water[Math.min(5, Math.floor(6 * t * (.7 + .5 * r())))], 10, 1.57);
  }
  for (let i = 0; i < 26; i++) {
    const y = 14 + 200 * r(), x = -36 + wave(y), n = (16 + 40 * r() * r()) * ends(y);
    line(p, i % 3 ? '#2f544d' : '#3a5f4a', 2 + 2.2 * r(), x, y, x + .55 * n, y + 3 * (r() - .5), x + n, y + 8 * (r() - .5));
  }
  for (let i = 0; i < 96; i++) {
    const y = 226 * r(), t = r(), x = -72 + 46 * t * ends(y) + wave(y);
    sweep(p, r, x, y, Math.min(2 * Math.min(y + 7, 233 - y), 13 + 30 * r()), 4 + 5 * r(), PEAT[Math.floor((t > .6 ? 2.4 : 5) * r())], 10, 1.57);
  }
  for (let i = 0; i < 4; i++) duckweed(p, r, -8 + 40 * r(), 30 + 170 * r(), 12, 24);
  for (let i = 0; i < 4; i++) floating(p, r, -40, 24 + 52 * i, .1 + (r() - .5) * 1.1, 4 + Math.floor(3 * r()), 96);
}

// A bed of low growth some four metres long, for the far side of a meadow, where a
// single tuft is a speck. It is drawn on wide, low sheets, so all of it is painted narrow.
const SWALES: Partial<Record<Drawing, { deep: string; blades: readonly string[]; tips: string; leaf: readonly string[]; bush: number; heads: readonly string[] }>> = {
  swaleSedge: { deep: '#28453a', blades: ['#3d6246', '#50764a', '#7b9a4f', '#a5b25c', '#5b8a58'], tips: '#d0c973', leaf: ['#3a5f48', '#567d4e', '#83994f'], bush: 3, heads: ['#8a6a3a'] },
  swaleStraw: { deep: '#3b4430', blades: ['#76793f', '#a3964a', '#c9ad58', '#e0c46c', '#868c48'], tips: '#f2dd93', leaf: ['#566a3d', '#7f8644', '#a99c50'], bush: 2, heads: ['#a8763c', '#caa257'] },
  swaleHeath: { deep: '#253c36', blades: ['#4c6b45', '#6f8349', '#a5a453'], tips: '#c0b562', leaf: ['#2f4f43', '#4b7048', '#80914a', '#b09c4d', '#a8623c'], bush: 15, heads: ['#8c4a38'] },
  swaleBloom: { deep: '#34503c', blades: ['#486d48', '#64854c', '#879a52', '#a5a75a'], tips: '#bdb668', leaf: ['#3f6646', '#638449', '#94984a'], bush: 6, heads: ['#e0b445', '#d9a03a', '#e7dfc4', '#b77aa0'] },
};
function swale(p: Pen, r: Roll, kind: Drawing): void {
  const { deep, blades: tones, tips, leaf: leaves, bush, heads } = SWALES[kind]!, a = 6.3 * r(), b = 6.3 * r();
  // High in two or three places, down to a few blades between them, and thin at both ends.
  const high = (x: number) => {
    const swell = .52 + .34 * Math.sin(.041 * x + a) + .24 * Math.sin(.103 * x + b);
    return Math.sqrt(Math.max(0, 1 - (x / 123) ** 2)) * Math.max(.1, swell);
  };
  for (let i = 0; i < 90; i++) {
    const x = (r() - .5) * 236, h = 62 * high(x);
    if (h > 7) dab(p, x, .3 * h, 4 + 5 * r(), .42 * h, 0, i % 4 ? deep : tones[0]);
  }
  for (let i = 0; i < bush; i++) {
    const x = (r() + r() - 1) * 106, h = (52 + 34 * r()) * (.35 + .65 * high(x)), wide = 9 + 9 * r();
    for (let j = 0; j < 44; j++) {
      const t = j / 43, u = (r() + r() - 1) * wide * (1.1 - .6 * t), v = h * (.12 + .88 * t) * (1 - .3 * (u / wide) ** 2);
      dab(p, x + u, v, 1.7 + 1.5 * r(), 3.4 + 3.4 * r(), .8 * (r() - .5), leaves[Math.min(leaves.length - 1, Math.max(0, Math.floor(leaves.length * (.75 * t + .35 * r() - .1 + .012 * u))))]);
    }
  }
  for (let i = 0; i < 230; i++) {
    // The ones behind first and tallest.
    const back = 1 - i / 229, x = (r() - .5) * 240, h = (24 + 74 * high(x)) * (.4 + .42 * back + .3 * r()) * Math.min(1, 3 * high(x) + .25), lean = (r() - .5) * 15 + 2, w = .8 + .9 * r(), foot = -7 + 5 * r();
    p.beginPath();
    p.moveTo(x - w, foot);
    p.quadraticCurveTo(x - w + .15 * lean, .62 * h, x + lean, h);
    p.quadraticCurveTo(x + w + .3 * lean, .6 * h, x + w, foot);
    p.closePath();
    fill(p, r() < .1 + .1 * back ? tips : tones[Math.min(tones.length - 1, Math.floor(tones.length * (.65 * r() + .35 * (1 - back))))]);
  }
  for (let i = 0; i < 22; i++) {
    const x = (r() - .5) * 214, h = (34 + 62 * high(x)) * (.75 + .4 * r()), colour = heads[Math.floor(heads.length * r())];
    if (high(x) < .3) continue;
    line(p, tones[1], 1, x - 2, 2, x + (r() - .5) * 5, h);
    for (let j = 0; j < 4; j++) dab(p, x + (r() - .5) * 5, h - 7 * j * r(), 1.3 + 1.1 * r(), 3.6 + 2.6 * r(), .3 * (r() - .5), colour);
  }
}

const painters: { [K in Drawing]: (p: Pen, r: Roll, kind: K) => void } = {
  silverSpur: brokenSpar, bentSpur: brokenSpar, blackSpur: brokenSpar, forkedSpur: brokenSpar,
  grass: bunchgrass, oats, sedge: blades, rush: blades,
  fern: (p, r) => fronds(p, r, false), bracken: (p, r) => fronds(p, r, true),
  fernCurl: (p, r) => fronds(p, r, false, true), brackenCurl: (p, r) => fronds(p, r, true, true),
  fireweed, fireweedBud: fireweed, fireweedSeed: fireweed, bell: flowers, daisy: flowers, goldenrod: flowers,
  willow: shrub, sumac, sumacHigh: sumac, sumacLow: sumac, alder: shrub, thorn: brambles,
  spruce, cedar, cattail: cattails, coppice: sapling, dogwood: shrub, snag,
  pineOld: paintConiferTip, pineNew: paintConiferTip, larchGreen: paintConiferTip, larchGold: paintConiferTip,
  scaleOld: paintConiferTip, scaleNew: paintConiferTip, needleOld: paintConiferTip, needleNew: paintConiferTip,
  spruceGap: spruce, spruceShelf: spruce, cedarFork: cedar, tamarackGold: tamarack,
  iris, trillium, lichen, juniper, blueberry: heath, blueberryTurn: heath, blueberryWine: heath, blueberryRust: heath, bearberry: heath, crowberry: heath,
  trilliumPair: trillium, trilliumLone: trillium, cinquefoil,
  birchSpur: sapling, birchFork: sapling, birchLean: sapling, birchYoung: sapling,
  juniperTip: creepingTip, juniperBud: creepingTip, juniperCone: creepingTip, juniperRipe: creepingTip,
  jackpine, tamarack, hazel: shrub, rowan: shrub,
  buttress: roots, windfall: roots, briar: roots, rootwood: roots,
  rowanBare: shrub, dogwoodTurn: shrub,
  hobblebush: shrub, osier: shrub, witchhazel: shrub, sweetfern: shrub, shallows, inlet, margin,
  swaleSedge: swale, swaleStraw: swale, swaleHeath: swale, swaleBloom: swale,
};

// Each drawing is laid out in a square of 256. The bush stands taller than the
// walker, close enough to count the leaves, so it is painted larger than that.
export function paintSprays(scale = 1): THREE.CanvasTexture {
  const sheet = document.createElement('canvas'), tall = ROWS * 256;
  sheet.width = 1024 * scale;
  sheet.height = tall * scale;
  const p = sheet.getContext('2d')!;
  p.scale(scale, scale);
  p.lineCap = 'round';
  p.lineJoin = 'round';
  p.save();
  p.beginPath();
  p.rect(0, 0, 256, 256);
  p.clip();
  grain(p, seededRandom(732));
  p.restore();
  for (let i = 0; i < 3; i++) {
    p.save();
    p.translate(384 + 256 * i, 244);
    p.scale(1, -1);
    p.beginPath();
    p.rect(-124, -8, 248, 240);
    p.clip();
    twiglets(p, seededRandom(733 + i), i);
    p.restore();
  }
  function draw<K extends Drawing>(kind: K) {
    const i = SPRAY_INK[kind];
    p.save();
    p.translate(128 + i % 4 * 256, tall - Math.floor(i / 4) * 256 - 12);
    p.scale(1, -1);
    p.beginPath();
    p.rect(-124, -8, 248, 256 - 16);
    p.clip();
    painters[kind](p, seededRandom(2188 + i), kind);
    // Low shoots interrupt the straight cut where a narrow trunk meets
    // the ground. Keep them at the foot even on a sloping bank.
    if (kind === 'cedar' || kind === 'cedarFork' || kind === 'spruce' || kind === 'spruceGap' || kind === 'spruceShelf') {
      nearBoughs(p, seededRandom(452 + i), kind === 'cedar' || kind === 'cedarFork');
    } else if (kind === 'tamarack' || kind === 'tamarackGold') {
      // A crooked foot and low sprays bridge the bare lower trunk.
      const r = seededRandom(452 + i);
      for (const side of [-1, 1]) {
        const end = side < 0 ? -43 : 57;
        limb(p, '#91643c', '#c49765', 4, 1.4, 0, 38, .45 * end, 28, end, 16);
        bough(p, r, [.6 * end, 24, 22, 10, .3], { ...PINE, size: 11, tones: ['#1d3a33', '#33573f', '#5a7a46', '#8a9c4c', '#c3c069'] });
        bough(p, r, [end, 17, 21, 9, .1], { ...PINE, size: 11, tones: ['#1d3a33', '#33573f', '#5a7a46', '#8a9c4c', '#c3c069'] });
      }
    } else if (kind === 'jackpine') {
      const r = seededRandom(452 + i);
      // Seedlings and low scrub round its foot.
      for (const [x, y, w, h] of [[-26, 24, 22, 13], [24, 22, 24, 12], [2, 26, 20, 15]]) bough(p, r, [x, y, w, h, .3], { ...PINE, size: 13, hang: -.5 });
    }
    p.restore();
  }
  for (const kind of Object.keys(SPRAY_INK) as Drawing[]) draw(kind);
  const atlas = new THREE.CanvasTexture(sheet);
  atlas.premultiplyAlpha = true;
  atlas.anisotropy = 4;
  // Half of a sheet seen along its edge squeezes a whole bush into a pixel or
  // two, and what it samples there would draw a solid needle. Only the smallest
  // copies of the sheet are ever read that thin, so empty them. The bark in the
  // top row stays whole.
  const copies = [sheet];
  for (let last = sheet; last.width > 1 || last.height > 1; copies.push(last)) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, last.width >> 1);
    half.height = Math.max(1, last.height >> 1);
    half.getContext('2d')!.drawImage(last, 0, 0, half.width, half.height);
    last = half;
  }
  copies.forEach((copy, i) => {
    if (i < 4) return;
    const q = copy.getContext('2d')!;
    q.globalCompositeOperation = 'destination-out';
    q.globalAlpha = i < 5 ? .12 : i < 6 ? .75 : 1;
    q.fillRect(0, copy.height / ROWS, copy.width, copy.height);
  });
  atlas.mipmaps = copies;
  atlas.generateMipmaps = false;
  return atlas;
}
