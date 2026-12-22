/** Painted sprigs, shared by the near ground and the lower storey of the
 * forest. Each square holds one side of a plant. The other sides are
 * shorter, irregular, and often a different species. */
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
} as const;
// The last row dresses the same roots with grain and three small sprays.
export const BARK = Math.ceil(Object.keys(SPRAY).length / 4) * 4;
const ROWS = BARK / 4 + 1;
export type Spray = keyof typeof SPRAY;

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

// Plants are drawn from the root up. A broad blade has a second, lit fold.
function blades(p: Pen, r: Roll, kind: Spray, height = 1): void {
  const wet = kind === 'rush' || kind === 'sedge';
  const hay = kind === 'oats';
  const greens = wet ? ['#385948', '#51794e', '#8d9e50', '#b5bd61']
    : hay ? ['#716635', '#a18c42', '#c5ab56', '#e3cd7d'] : ['#456844', '#718f49', '#8b9f4a', '#c1bd60'];
  for (let i = 0; i < 28; i++) {
    const s = r() < .5 ? -1 : 1;
    const x = (r() - .5) * 68, end = x + s * (8 + r() * (wet ? 52 : 77));
    const h = (90 + r() * 122) * (1 - Math.abs(end) * .005) * height * (i > 18 ? .63 : 1);
    const bend = .15 + r() * .43;
    const w = 3 + r() * (wet ? 10 : 6);
    const mid = x + (end - x) * bend;
    p.beginPath();
    p.moveTo(x - w, -5);
    p.quadraticCurveTo(mid - w, h * .93, end, h);
    p.quadraticCurveTo(mid + w, h * .87, x + w, -5);
    fill(p, greens[(i + (i > 17 ? 2 : 0)) % 4], i % 3 ? 1.25 : 2.8, '#334a34');
    if (w > 5) line(p, '#d6d76a91', 2.4, x, 4, x + (mid - x) * .76, h * .56, end, h);
  }
  if (wet || hay) {
    for (let i = 0; i < (wet ? 4 : 7); i++) {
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

function fronds(p: Pen, r: Roll, rust: boolean): void {
  const palette = rust ? ['#886131', '#b58036', '#cc9c37', '#e8bb54'] : ['#285b47', '#427449', '#7eaa55', '#abc65b'];
  for (let i = 0; i < 9; i++) {
    const a = (i % 2 ? 1 : -1) * (i * .125 + r() * .09), length = (200 + r() * 22) * (1 - i * .064);
    p.save();
    p.rotate(a);
    const bend = (r() - .5) * 54;
    const tone = palette[Math.floor(i * .48)];
    for (let n = 13; n >= 2; n--) {
      const t = n / 14;
      const w = Math.sin(t * Math.PI) * 28 * (1 - .38 * i / 9);
      const x = bend * t * t;
      for (const s of [-1, 1]) {
        leaf(p, x, t * length, w * s + bend * .16 * t, 13 + r() * 13, 10 - t * 4, tone, 1.3);
      }
    }
    line(p, '#e5cd7399', 2.1, 0, 1, bend * .22, length * .5, bend, length);
    p.restore();
  }
}

function cattails(p: Pen, r: Roll): void {
  blades(p, r, 'sedge', .92);
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * 31 + r() * 19 - 9, y = 191 + r() * 23 - Math.abs(x) * .49;
    const lean = x * .0019;
    line(p, '#2d3f3a', 5, x * .47, -4, x * .88, y * .65, x, y);
    line(p, '#a6a555', 2.5, x * .47 + 1, -4, x * .88 + 1, y * .65, x + 1, y);
    line(p, '#633e2c', 2, x, y, x + lean * 27, y + 26);
    line(p, '#2e2829', 11, x - lean * 19, y - 19, x + lean * 13, y + 13);
    line(p, '#915232', 7, x - lean * 19, y - 19, x + lean * 13, y + 13);
    line(p, '#d08b4c', 2.6, x + 2, y - 5, x + 2 + lean * 13, y + 13);
  }
}

// Young birches and the red osiers in the bog.
function shoots(p: Pen, r: Roll, kind: Spray): void {
  const birch = kind === 'coppice';
  const stem = birch ? '#f6e5bf' : '#a34634';
  const tones = birch ? ['#bd762a', '#e79a27', '#efb632', '#ffdc60']
    : ['#4a5538', '#7f7c37', '#9f9a3e', '#d2ba58'];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 27 + r() * 26 - 13;
    const h = 203 - .95 * Math.abs(x) + 20 * r(), bend = x * .68 + r() * 16 - 8;
    line(p, '#2d3032', birch ? 9 : 7, x * .25, -2, bend, h * .52, x, h);
    line(p, stem, birch ? 5.7 : 3.7, x * .25 + 1, -2, bend + 1, h * .52, x + 1, h);
    for (let j = 0; j < 9; j++) {
      const t = .22 + j * .084, s = j % 2 ? -1 : 1;
      const a = t < .52 ? x * .25 + (bend - x * .25) * t / .52 : bend + (x - bend) * (t - .52) / .48;
      const b = h * t, w = (23 + r() * 25) * (1 - .63 * t) * s;
      const tip = b + 15 + r() * 14;
      line(p, '#3b3330', j > 4 ? 3 : 4, a, b, a + w * .73, b + 6, a + w, tip);
      line(p, stem, 1.6, a, b + 1, a + w * .73, b + 7, a + w, tip);
      if (birch) line(p, '#393336', 2.6, a, b, a + s * 4, b - .4);
      for (let k = 0; k < 5; k++) {
        const tone = tones[Math.min(3, Math.floor(.23 * j + 1.6 * r()))];
        const u = a + w * (.5 + k * .15), v = tip - 14 + k * 4;
        leaf(p, u, v, s * ((k % 2 ? 9 : -11) + 5), 9 + r() * 8, 9 + r() * 5, tone, 1.25);
      }
      if (!birch && j % 3 === 1) {
        for (const d of [-1, 0, 1]) dab(p, a + w + 4 * d, tip + 10 - Math.abs(d) * 3, 3, 3, 0, '#f3dfad', 1.2);
      }
    }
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

function flowers(p: Pen, r: Roll, kind: Spray): void {
  blades(p, r, 'grass', .38);
  const spike = kind !== 'daisy';
  const colours = kind === 'fireweed' ? ['#c24866', '#e96c7b', '#ffa591']
    : kind === 'bell' ? ['#65528c', '#8b83d1', '#bebdf5']
      : ['#de7930', '#ffc042', '#ffe281'];
  for (let i = 0; i < (spike ? 5 : 8); i++) {
    const x = (i - (spike ? 2 : 3.5)) * (spike ? 36 : 24) + r() * 13 - 6;
    const y = 205 - Math.abs(x) * .61 - r() * 35;
    const k = spike ? 1 : .88;
    line(p, ink, 4, x * .3, 3, x * k, y * .62, x, y);
    line(p, '#8fa34e', 1.9, x * .3, 3, x * k, y * .62, x, y);
    for (let j = 1; j < 6; j++) {
      const t = j * .092;
      leaf(p, x * (.3 + t), y * t, (j % 2 ? 1 : -1) * (17 + r() * 19), 18 + r() * 10, 8 + r() * 5, j % 2 ? '#57824e' : '#849e52');
    }
    if (!spike) {
      for (let j = 0; j < 7; j++) {
        const a = j * .9;
        dab(p, x + 9 * Math.cos(a), y + 6 * Math.sin(a), 8.6, 4.8, a, j < 4 ? '#fff8df' : '#eff2d5', 1.25);
      }
      dab(p, x, y, 6, 5, .25, '#eea42b', 1.3);
    } else {
      for (let j = 0; j < 14; j++) {
        const s = j % 2 ? 1 : -1, radius = 4.6 + .38 * j, at = x + s * radius;
        const h = y - j * 4.3 + 9;
        dab(p, at, h, radius * 1.3, radius * .8, s * .7, colours[j % 3], 1.2);
        dab(p, at + s * 2, h + 2, radius * .64, radius * .48, s * .6, colours[2]);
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

function trillium(p: Pen, r: Roll): void {
  blades(p, r, 'grass', .42);
  for (const x of [-62, 54, -5]) {
    const y = 151 - Math.abs(x) * .62 + r() * 32;
    line(p, '#385432', 7, x * .48, 3, x, y);
    for (let i = 0; i < 3; i++) {
      const angle = -.4 + i * Math.PI * 2 / 3;
      const dx = Math.cos(angle) * 60, dy = Math.sin(angle) * 54;
      leaf(p, x, y - 47, dx, dy, 45, i === 1 ? '#6b9245' : '#326955', 2.4);
      line(p, '#a3b657', 2.4, x, y - 47, x + dx * .94, y - 47 + dy * .94);
    }
    for (let i = 0; i < 3; i++) {
      const angle = 1.63 + i * Math.PI * 2 / 3 + r() * .38;
      const dx = Math.cos(angle) * 37, dy = Math.sin(angle) * 34;
      leaf(p, x, y, dx, dy, 29, i === 2 ? '#e2dab9' : '#fff9dc', 2);
      line(p, '#d6c18d', 1.8, x, y, x + dx * .57, y + dy * .57);
    }
    dab(p, x, y, 7, 7, 0, '#f8c346', 2);
  }
}

// The same forked growth makes silver lichen on the slabs and dark,
// prostrate juniper above them. Both spread much wider than they grow.
function mats(p: Pen, r: Roll, kind: Spray): void {
  const pale = kind === 'lichen';
  const colours = pale ? ['#606851', '#898d6e', '#b6b686', '#e5dea0']
    : ['#224645', '#386057', '#56816c', '#a4b968'];
  for (let i = 0; i < 16; i++) {
    const x = (r() - .5) * 163, y = (112 + 78 * r()) * (1 - Math.abs(x) * .006);
    line(p, colours[0], 12, x * .54, 3, x * .88, y * .53, x, y);
    for (let j = 0; j < 10; j++) {
      const side = j % 2 ? 1 : -1, f = j * .09;
      const a = x * (.63 + f * .46), b = y * (.19 + f);
      const dx = side * (9 + r() * 24), dy = 17 + r() * 22;
      if (pale) {
        line(p, colours[1], 9, a, b, a + dx, b + dy);
        line(p, colours[2], 5, a, b, a + dx, b + dy);
        for (const s of [-1, 1]) line(p, colours[3], 5, a + dx, b + dy, a + dx + s * 7, b + dy + 10);
      } else {
        leaf(p, a, b, dx, dy, 16, colours[1 + +(j > 5)], 2.4);
        line(p, colours[3], 2, a, b, a + dx, b + dy);
      }
    }
  }
}

function thicket(p: Pen, r: Roll, kind: Spray): void {
  const bare = kind === 'thorn';
  const palette = kind === 'willow' ? ['#43674a', '#6d8c41', '#a1ac55', '#b9c971']
    : kind === 'sumac' ? ['#763f2b', '#bb582c', '#d87b34', '#f7ac48']
      : kind === 'rowan' ? ['#523d2d', '#92452f', '#be6935', '#df9743']
      : kind === 'hazel' ? ['#203c39', '#275047', '#476748', '#799249']
      : ['#213f3a', '#285049', '#446b51', '#5b885b'];
  for (let i = 0; i < 12; i++) {
    const x = (i - 5.5) * 14 + r() * 9;
    // A long, low arm on one side and a few upright shoots on the other.
    const crown = kind === 'hazel' ? [80, 109, 86, 65, 61, 99, 146, 123, 180, 138, 84, 48][i]
      : 187 - Math.abs(x) * .59;
    const y = crown - r() * (kind === 'hazel' ? 28 : 91);
    const k = x * .28;
    line(p, '#273435', 9, k * .63, -4, k, y * .33, x, y);
    line(p, '#937257', 4, k * .63, -2, k + 1, y * .33, x + 1, y);
    for (let j = 0; j < 6; j++) {
      const t = .4 + .112 * j, s = j % 2 ? 1 : -1;
      const a = x * t, b = y * t;
      line(p, '#293b37', 3.1, a, b, a + 19 * s, b + 16, a + 25 * s + r() * 7, b + r() * 19 + 21);
      if (bare) {
        line(p, '#4e4941', 2.1, a + 18 * s, b + 17, a + 16 * s, b + 39);
        continue;
      }
      const tone = palette[Math.min(3, Math.floor((t - .4) * 4 + r()))];
      // The taller shrubs at the edge need a much finer pen than the
      // ankle-high plants. Branchlets carry pairs of small leaves.
      if (kind === 'rowan' || kind === 'hazel' || kind === 'alder') {
        const w = kind === 'rowan' ? 6 : kind === 'alder' ? 12 : 10;
        for (let n = 0; n < 5; n++) {
          const u = a + n * 6 * s, v = b + 5 * n;
          leaf(p, u, v, s * (11 + r() * 8), r() * 10 - 7, w, tone, 1.45);
          leaf(p, u, v, s * (r() * 13 - 6), 14 + r() * 9, w, tone, 1.45);
        }
        line(p, '#e9d58983', 1.6, a + 20 * s, b + 18, a + 21 * s, b + 32);
        if (kind === 'rowan' && j === 4 && i % 3 === 1) {
          for (const d of [-1, 0, 1]) dab(p, a + s * 26 + d * 6, b + 18 + Math.abs(d) * 5, 4, 4, 0, '#ea5130', 1.6);
        }
        continue;
      }
      const w = kind === 'willow' ? 9 : 18;
      for (let n = 0; n < 3; n++) {
        const offset = n * 7;
        leaf(p, a + offset * s, b + offset, 15 * s + r() * 13 * s, n * 15 - 5 + 6 * r(), w + r() * 8, tone, 1.45);
      }
      line(p, '#cfca8080', 1.8, a + 16 * s, b + 17, a + 28 * s, b + 28);
    }
  }
}

// Old wood lies nearly horizontal in the understorey. New shoots rise
// out of its elbows, with open windows between the leaves. The dark
// green masses are in shade, with a thin wash of light on the top edge.
function brushwood(p: Pen, r: Roll, kind: Spray): void {
  const wet = kind === 'osier', gold = kind === 'witchhazel';
  const colours = wet ? ['#234943', '#426957', '#569279', '#97ae65']
    : gold ? ['#354d3b', '#636c3a', '#ab8037', '#d6a349']
      : ['#1e433d', '#2c5945', '#508059', '#829c57'];
  const bark = wet ? '#9c4637' : '#70533f';
  const twig = (thick: number, ...xy: number[]) => {
    line(p, '#213337', thick + 3, ...xy);
    line(p, bark, thick, ...xy);
  };
  // The size and angle of each blade follows its place along the shoot.
  // The central crease separates two planes of colour.
  function blade(x: number, y: number, dx: number, dy: number, t: number): void {
    const length = Math.hypot(dx, dy);
    const roll = (wet ? .29 : .39) * (.68 + .52 * r());
    const sx = dy * roll, sy = -dx * roll;
    const a = x + dx * .47, b = y + dy * .47;
    const shade = Math.min(2, Math.floor(t + r() * 1.6));
    p.beginPath();
    p.moveTo(x, y);
    p.bezierCurveTo(x + sx, y + sy, a + sx * 1.64, b + sy * 1.64, x + dx, y + dy);
    p.bezierCurveTo(a - sx, b - sy, x - sx * 1.5, y - sy * 1.5, x, y);
    fill(p, colours[shade], length > 23 ? 2.25 : 1.7, '#1c3334');
    p.beginPath();
    p.moveTo(x + dx * .16, y + dy * .16);
    const side = dx > 0 ? -1 : 1;
    p.quadraticCurveTo(a + sx * 1.38 * side, b + sy * 1.38 * side, x + dx * .94, y + dy * .94);
    p.lineTo(a, b);
    fill(p, colours[shade + 1]);
    if (length > 24) line(p, '#e6d07e82', 1.45, x, y, x + dx * .69, y + dy * .69);
  }
  const arms = wet ? [[-72, 133], [54, 173], [-21, 197], [90, 103], [26, 109], [-77, 68]]
    : gold ? [[-76, 128], [76, 72], [-27, 165], [8, 113], [68, 133], [-68, 67]]
      : [[72, 138], [-74, 73], [-32, 135], [11, 180], [-71, 116], [58, 62]];
  for (const [x, y] of arms) {
    const bend = r() * 38 - 19, elbow = .51 * x + bend;
    const h = y * (wet ? .43 : .31);
    twig(wet ? 4 : 5.5, x * .08, -5, elbow, h, x, y);
    line(p, wet ? '#ea895d' : '#c69267', 1.45, x * .08 - 1, 0, elbow - 1, h);
    const count = wet ? 6 : 5;
    for (let j = 0; j < count; j++) {
      if (j === 1 && r() < .45) continue;
      const t = j / (count - 1), sign = j % 2 ? -1 : 1;
      const a = elbow + (x - elbow) * t, b = h + (y - h) * t;
      const u = a + (j === count - 1 ? 2 : sign * (12 + 13 * r())), v = b + 3 + r() * 16;
      twig(1.9, a, b, u, v);
      const scale = Math.min(1, (111 - Math.abs(u)) / 28) * (.74 + .4 * r());
      const span = (wet ? 25 : 21) * Math.max(.42, scale);
      const side = u < 0 ? -1 : 1;
      const space = 115 - Math.abs(u);
      const spread = Math.min(space, span);
      blade(u, v, -span * side, span * (r() - .55), t);
      if (r() < .72 || j === count - 1) blade(u, v, spread * side, span * (r() - .66), t);
      blade(u, v, Math.min(space, 37 * r() - 19) * side, Math.min(224 - v, 13 + r() * 14), t);
      if (!wet && j % 2 === 0) {
        blade(a, b, -sign * span * .8, span * .48, t * .7);
        blade(a, b, sign * 4, span, t * .7);
      }
      if (gold && t > .5 && r() < .54) {
        for (let k = 0; k < 5; k++) {
          const i = u + r() * 8 - 4, l = v + r() * 9;
          line(p, '#ffd96a', 2.7, i, l, i + r() * 17 - 9, l + 8 + r() * 5);
        }
      }
    }
  }
}

// Narrow divided leaves hang from long arching stems on dry ground.
function sweetfern(p: Pen, r: Roll): void {
  for (let i = 0; i < 15; i++) {
    const dx = (r() - .5) * 183;
    const rise = (84 + r() * 104) * (1 - .005 * Math.abs(dx));
    const sag = 18 + 36 * r();
    let x = dx * .1, y = -3;
    for (let n = 1; n <= 12; n++) {
      const t = n / 12;
      const nx = dx * (.1 + .9 * t), ny = t * rise + Math.sin(t * Math.PI) * sag;
      line(p, '#253636', 4.7, x, y, nx, ny);
      line(p, '#ad7545', 1.85, x, y, nx, ny);
      if (n > 2) {
        const shade = n > 9 ? '#96a54d' : n > 6 ? '#657e40' : '#365b3c';
        const size = (.68 + r() * .39) * Math.sin(t * 2.76);
        for (const side of [1, -1]) {
          const u = nx - x + (ny - y) * side * 1.62, v = ny - y - (nx - x) * side * 1.62;
          leaf(p, x, y, u * size, v * size, size * 8, shade, 1.55);
          if ((n + i) % 3 === 0) leaf(p, x, y, u * size * .83, v * size * .73, 3, '#dbc05999', 0);
        }
      }
      x = nx;
      y = ny;
    }
    leaf(p, x, y, dx * .21, 11 + r() * 13, 6, '#b0b555');
  }
}

// On exposed points jack pines carry their weight on one side. Let the
// crooked bole and a few dead limbs show through the shelves of needles.
function jackpine(p: Pen, r: Roll): void {
  const bole = [0, -3, -8, 76, 11, 139, 8, 169, 28, 206];
  line(p, ink, 12, ...bole);
  line(p, '#6e4d39', 7, ...bole);
  line(p, '#b68b64', 2, -4, 3, -11, 76, 7, 137);
  line(p, ink, 4, -4, 51, -42, 66, -63, 64);
  line(p, ink, 3, -42, 65, -48, 74);
  line(p, ink, 4, 9, 129, 45, 131, 60, 140);
  function shelf(x: number, y: number, run: number, rise: number): void {
    const side = Math.sign(run);
    const a = x + run, b = y + rise;
    line(p, ink, 7, x, y, a - run * .37, b - 14, a, b);
    line(p, '#80563a', 3, x, y + 1, a - run * .37, b - 13, a, b + 1);
    const reach = Math.abs(run);
    for (let i = 0; i < (reach > 55 ? 3 : 2); i++) {
      const u = a - run * i * .32, v = b + r() * 10 - i * 4;
      const w = Math.min(118 - Math.abs(u), reach * (.27 + r() * .19));
      const lift = 6 + r() * 11, sag = r() * 8;
      const tip = u + w * side, foot = u - w * side;
      // Swept upper tips and torn, uneven tufts below the branch.
      p.beginPath();
      p.moveTo(foot, v - 8);
      p.quadraticCurveTo(foot + w * side * .53, v + lift, u, v + lift * .74);
      p.lineTo(u + w * side * .31, v + lift + 4);
      p.lineTo(u + w * side * .36, v + lift * .66);
      p.quadraticCurveTo(tip - 6 * side, v + lift, tip, v + 2);
      const teeth = 3 + Math.floor(w * .11);
      for (let j = 0; j < teeth; j++) {
        const t = j / teeth;
        const k = tip - 2 * side * w * t;
        const h = v - 1 - r() * 6 - sag * Math.sin(Math.PI * t);
        p.lineTo(k - side * (3 + r() * 5), h);
        p.lineTo(k - side * r() * 6, h - 4 - r() * 10);
      }
      p.closePath();
      fill(p, i === 1 ? '#254840' : '#31594c', 2.25, '#192e31');
      const colour = i === 1 ? '#42735d' : '#5f8560';
      leaf(p, foot + 4 * side, v - 2, w * side * 1.39, lift * .72, 8, colour, 0);
      for (let j = 0; j < 5; j++) {
        const x = u + (r() - .52) * w * 1.5;
        line(p, j % 3 ? colour : '#bdd17a9e', 1.75, x, v, x + side * (2 + r() * 8), v + lift * r());
      }
    }
  }
  shelf(-6, 65, 62, 7);
  shelf(-2, 92, -80, 17);
  shelf(2, 104, 83, 5);
  shelf(10, 142, -58, 10);
  shelf(9, 157, 65, 2);
  shelf(14, 180, -39, 11);
  shelf(23, 193, 30, 11);
}

// A lighter, airy fringe of needles. A single dab catches the light on
// each short shoot, leaving sky between the upper boughs.
function tamarack(p: Pen, r: Roll): void {
  const tuft = seededRandom(3125);
  // Both halves meet at the leader. Bend the tree in space, leaving
  // an unbroken strip of ink in the centre of the drawing.
  line(p, ink, 10, 0, -4, 0, 208);
  line(p, '#93633b', 5, 0, -4, 1, 96, -1, 204);
  for (let i = 0; i < 12; i++) for (const side of [-1, 1]) {
    if (i === 1 && side < 0 || i === 5 && side > 0) continue;
    const y = 44 + i * 14 + r() * 13;
    const w = (98 - i * 7.4) * (.61 + .43 * r()) * side;
    const sag = (10 + r() * 20) * (1 - i * .115);
    line(p, '#273737', 4.8, 0, y, w * .66, y - sag, w, y - sag + 2);
    const count = 2 + Math.floor(Math.abs(w) / 7);
    for (let j = count; j > 0; j--) {
      const t = j / count;
      const x = w * t, b = y - sag * Math.min(t * 1.5, 1);
      // Leave bare lengths between the sprays. On the older boughs
      // a few of the short shoots hang down under their own weight.
      if (j < count && j > 1 && tuft() < .19) continue;
      const droop = i < 6 && tuft() < .32;
      const lift = (5 + r() * 11) * (droop ? -.77 : 1);
      const bend = (4 + r() * 11) * side;
      const shadow = i < 4 ? '#294c3e' : '#435f40';
      leaf(p, x - 2 * side, b - 2, bend, lift, 8, shadow, 1.5);
      if (r() < .45) leaf(p, x, b, bend, -lift * .69, 5, shadow, 1.3);
      const needles = 2 + Math.floor(3 * tuft());
      const wash = droop ? '#527352' : tuft() < .46 ? '#6a8a53' : '#91a54e';
      for (let n = 0; n < needles; n++) {
        const spread = (n + tuft() * .5) / needles;
        line(p, !droop && n === 1 && tuft() < .43 ? '#c4b960' : wash, 1.6,
          x, b, x + bend * (.16 + spread), b + lift * (1.1 - spread * .66));
      }
    }
  }
}

// Cedar sprays bow outward with the weight of the tips. Leave a few
// windows through the crown, especially on the side with the fork.
function cedar(p: Pen, r: Roll): void {
  line(p, '#233734', 13, 0, -4, 3, 92, -3, 191);
  line(p, '#8b6040', 6, -1, -4, 1, 93, -5, 188);
  line(p, ink, 6, 0, 105, 28, 150, 31, 180);
  for (const [y, run, rise] of [[48, -84, -27], [44, 61, -13], [86, 82, -30], [98, -54, -31],
    [120, 48, -12], [121, -76, -7], [142, 57, 10], [164, -39, -9], [182, 24, 6], [194, -14, 8]]) {
    const side = Math.sign(run);
    line(p, ink, 6, 0, y, run * .54, y + rise * .8, run, y + rise);
    const end = run + 14 * side;
    const tip = y + rise;
    p.beginPath();
    p.moveTo(-4 * side, y + 19);
    p.quadraticCurveTo(run * .29, y + 16, run * .48, y + rise * .45 + 12);
    p.lineTo(run * .6, y + rise * .5 + 17);
    p.quadraticCurveTo(run * .93, tip + 11, end, tip);
    const folds = 2 + Math.ceil(Math.abs(run) / 14);
    for (let i = folds; i > 0; i--) {
      const t = i / folds, b = y + rise * t;
      const u = end * t, drop = (i > 1 ? 9 : 6) + r() * 13;
      p.quadraticCurveTo(u + 4 * side, b - 4, u + side * 3, b - drop);
      p.quadraticCurveTo(u - 3 * side, b - drop + 4, end * (t - 1 / folds), b - 2 - r() * 7);
    }
    p.lineTo(-6 * side, y - 5);
    p.closePath();
    fill(p, y > 110 ? '#315c51' : '#244840', 2.5, '#193535');
    p.save();
    p.clip();
    for (let i = 0; i < 8; i++) {
      const t = i / 9, x = run * t, b = y + rise * t;
      const h = (11 + r() * 13) * (1 - t * .6);
      leaf(p, x - 4 * side, b + 1, side * (9 + r() * 12), h, 12, side > 0 ? '#497965' : '#60906b', 0);
      leaf(p, x, b, side * (6 + r() * 9), -8 - r() * 8, 6, '#172e3299', 0);
    }
    p.restore();
  }
  // A side view can show only the inside edges of two sprays. Carry
  // the leader across both halves, tapering into short hanging tips.
  leaf(p, -2, 193, 4, 32, 13, '#315c51', 2);
  for (const [y, run, fall] of [[163, 19, 19], [184, -23, 17], [209, 17, 24], [215, -13, 19]]) {
    leaf(p, 0, y, run, -fall, 12, '#244840', 1.8);
    leaf(p, 0, y - 1, run * .87, -fall * .73, 7, run < 0 ? '#60906b' : '#497965', 0);
  }
}

function spruce(p: Pen, r: Roll): void {
  const trunk = (r() - .5) * 7;
  line(p, '#243137', 14, 0, -4, trunk, 199);
  line(p, '#82624c', 6, 1, -3, trunk, 203);
  const colours = ['#172e32', '#1f3e38', '#305846', '#49715b'];
  for (let i = 0; i < 9; i++) {
    const y = i * 21 + r() * 8 + 40;
    const a = trunk * y / 213;
    const w = (103 - i * 10) * (1 + .1 * r());
    for (const side of [-1, 1]) {
      const length = w * (.72 + r() * .31);
      const droop = 22 + r() * 21;
      const bend = r() * 24;
      p.beginPath();
      p.moveTo(a, y + 21);
      p.quadraticCurveTo(a + length * .48 * side, y + bend - droop, a + length * side, y - droop);
      for (let n = 9; n >= 1; n--) {
        const t = n / 10;
        const b = y - t * droop;
        p.lineTo(a + length * (t - .1) * side, b - 6);
        p.lineTo(a + length * t * side, b - 14 - r() * 11);
      }
      p.lineTo(a - side * 6, y - 20);
      p.closePath();
      fill(p, colours[1 + ((i + side + 1) % 2)], 2.5, colours[0]);
      p.beginPath();
      p.moveTo(a, y + 19);
      p.quadraticCurveTo(a + length * .5 * side, y + bend - droop, a + length * side, y - droop);
      p.lineTo(a + length * .38 * side, y - 8);
      p.lineTo(a + length * .52 * side, y - 15);
      p.lineTo(a, y - 3);
      fill(p, colours[side < 0 ? 3 : 2]);
    }
  }
}

// Short sprays hanging towards the viewer interrupt the big lateral
// tiers. Let the bark show between them, down to the splayed roots.
function nearBoughs(p: Pen, r: Roll, cedar: boolean): void {
  const shadow = cedar ? '#203f39' : '#183631';
  const tips = cedar ? '#639168' : '#48795c';
  for (const y of cedar ? [52, 96, 147, 191] : [67, 113, 159, 196]) {
    const sign = r() < .5 ? -1 : 1;
    const reach = 1.15 - y / 340;
    const x = (r() - .5) * 10;
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? -1 : 1;
      const run = side * (8 + 4 * i + r() * 7) * reach;
      const drop = (29 - i * 3 + r() * 12) * reach;
      const a = x + sign * (4 - i);
      leaf(p, a, y + i, run + 4 * sign, -drop, 11 * reach, shadow, 1.6);
      leaf(p, a, y + i, run * .83, 2 - drop * .66, 7 * reach, i % 3 ? '#365f4f' : tips, 0);
    }
  }
  for (const side of [-1, 1]) {
    const bend = (12 + r() * 10) * side, end = (43 + r() * 18) * side;
    line(p, '#1b3532', 10, 0, 36, bend, 22, end, 13);
    line(p, '#674e39', 6, 0, 35, bend, 22, end, 13);
    line(p, '#b69059', 2, side * 4, 33, bend, 24, end * .85, 17);
    for (let i = 0; i < 11; i++) {
      const x = (12 + r() * 33) * side;
      const h = 10 + r() * 20;
      leaf(p, x, 12, side * (9 + r() * 18), h, 9, i % 3 ? '#365944' : '#627945', 1.5);
    }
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

const painters: Record<Spray, (p: Pen, r: Roll, kind: Spray) => void> = {
  grass: blades, oats: blades, sedge: blades, rush: blades,
  fern: (p, r) => fronds(p, r, false), bracken: (p, r) => fronds(p, r, true),
  fireweed: flowers, bell: flowers, daisy: flowers, goldenrod: flowers,
  willow: thicket, sumac: thicket, alder: thicket, thorn: thicket,
  spruce, cedar, cattail: cattails, coppice: shoots, dogwood: shoots, snag,
  iris, trillium, lichen: mats, juniper: mats,
  jackpine, tamarack, hazel: thicket, rowan: thicket,
  buttress: roots, windfall: roots, briar: roots, rootwood: roots,
  hobblebush: brushwood, osier: brushwood, witchhazel: brushwood, sweetfern,
};

export function paintSprays(): THREE.CanvasTexture {
  const sheet = document.createElement('canvas');
  sheet.width = 1024;
  sheet.height = ROWS * 256;
  const p = sheet.getContext('2d')!;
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
  for (const kind of Object.keys(SPRAY) as Spray[]) {
    const i = SPRAY[kind];
    p.save();
    p.translate(128 + i % 4 * 256, sheet.height - Math.floor(i / 4) * 256 - 12);
    p.scale(1, -1);
    p.beginPath();
    p.rect(-124, -8, 248, 256 - 16);
    p.clip();
    painters[kind](p, seededRandom(2188 + i), kind);
    // Low shoots interrupt the straight cut where a narrow trunk meets
    // the ground. Keep them at the foot even on a sloping bank.
    if (kind === 'cedar' || kind === 'spruce') {
      nearBoughs(p, seededRandom(452 + i), kind === 'cedar');
    } else if (kind === 'tamarack') {
      // A crooked foot and low sprays bridge the bare lower trunk.
      const r = seededRandom(452 + i);
      for (const side of [-1, 1]) {
        const end = side < 0 ? -43 : 57;
        line(p, ink, 8, 0, 36, end * .38, 22, end, 12);
        line(p, '#91643c', 4, 0, 36, end * .38, 22, end, 12);
        for (let j = 0; j < 8; j++) {
          const x = end * (.18 + .1 * j);
          leaf(p, x, 14, side * (10 + 13 * r()), 5 + 21 * r(), 7, j % 3 ? '#375844' : '#738743', 1.4);
        }
      }
    } else if (kind === 'jackpine') {
      const r = seededRandom(452 + i);
      for (let j = 0; j < 22; j++) {
        const x = (r() - .5) * 66;
        leaf(p, x * .43, 1, x, (29 + 25 * r()) * (1 - Math.abs(x) / 84), 7,
          j % 3 ? '#25453e' : '#42664a', 1.4);
      }
    }
    p.restore();
  }
  const atlas = new THREE.CanvasTexture(sheet);
  atlas.premultiplyAlpha = true;
  return atlas;
}
