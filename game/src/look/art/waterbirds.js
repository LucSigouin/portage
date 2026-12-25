// Drawn facing +Z, in metres at the joint and millimetres in the feather profiles.
import { mixRgb, PAINTED } from '../animals/sculpt.ts';
import { bindSkin, smooth } from '../animals/rig.ts';
import { heronMantle, heronTail } from '../animals/heron-wings.ts';
import { plumage, vane, birdEye, bill as beak, tint } from './plumage.js';
import { sides, nextId, oval, sheet, K, T } from './drawing.js';

const blueBlack = '#1e3141', bone = '#efe4cb';

export function heron(part, back = nextId()) {
  const dusk = tint('#34465d', '#91abb8'), pearl = tint('#a8917c', '#f0e6d6'), rust = tint('#5b4038', '#c08d63');
  part('body', null, [0, .74, -.02], (b) => {
    bindSkin(b, (_, y, z) => {
      if (y < .947) return ['body', 'neckLow', smooth(.761, .939, y) * Math.max(smooth(.848, .936, y), smooth(-.059, -.16, z))];
      if (y < 1.104) return ['neckLow', 'neckHigh', smooth(.951, 1.098, y)];
      return ['neckHigh', 'head', smooth(-.107, -.213, z)];
    }, () => {
      const skin = plumage(b, [
        [302, 0, -408, 626, -408, 626], [356, 56, -351, 665, -350, 634],
        [453, 91, -244, 741, -247, 632], [538, 124, -144, 838, -140, 601],
        [622, 136, -29, 901, -25, 585], [695, 123, 56, 899, 97, 600],
        [745, 98, 99, 886, 197, 643], [795, 86, 116, 880, 251, 707],
        [870, 71, 116, 905, 262, 857],
        [942, 56, 79, 951, 221, 951], [990, 49, 58, 1001, 180, 995],
        [1058, 44, 52, 1091, 155, 1055],
        [1122, 46, 89, 1175, 165, 1111], [1169, 51, 134, 1222, 196, 1134],
        [1219, 66, 183, 1261, 229, 1139], [1269, 72, 247, 1279, 261, 1140],
        [1319, 59, 304, 1255, 295, 1153], [1359, 34, 346, 1226, 336, 1168],
        [1380, 0, 358, 1199, 358, 1199],
      ], (a, [, y, z]) => {
        const blue = dusk(.68 + .34 * a + z * .002);
        const straw = pearl(.55 - .41 * a + .53 * smooth(1110, 1220, y));
        // Round: the light comes down on its back, and its belly lies in its own shade.
        const under = 1 - .42 * smooth(.15, -.95, a) * smooth(760, 690, y);
        return mixRgb(blue, straw, Math.max(smooth(90, 197, z), smooth(883, 965, y))).map((v) => v * under);
      }, { id: back, contour: true, sides: 12,
        // Down the back and the flanks, and away to nothing on the breast and the neck.
        slates: ([, y, z]) => .42 * smooth(160, 40, z) * smooth(940, 860, y), long: true });
      for (const s of sides) {
        // Broken streaks in the throat plumage. A few softer, shorter
        // strokes sit outside the dark line as it fans into the breast.
        for (const [u, a, length, width, ink] of [
          [766, -.76, 61, .13, '#223850'], [814, -.84, 45, .09, '#1e3141'],
          [856, -.91, 44, .106, '#2d4257'], [895, -.94, 36, .062, '#213449'],
          [928, -.99, 38, .074, '#3a4855'], [969, -1.04, 24, .054, '#384553'],
          [1001, -1.12, 28, .037, '#615c56'], [747, -.48, 52, .069, '#526373'],
          [790, -.58, 42, .052, '#566075'], [842, -.66, 29, .037, '#7e7469'],
        ]) {
          vane(b, skin, s, [[u, a + .09, .004], [u + .32 * length, a, width],
            [u + .72 * length, a - .026, .64 * width], [u + length, a - .08, .003]], ink, back, 2.3);
        }
        vane(b, skin, s, [[1182, .59, .034], [1196, .54, .11], [1213, .49, .181], [1232, .47, .238], [1248, .48, .251], [1269, .52, .231],
          [1299, .53, .167], [1321, .48, .09], [1341, .4, .005]], blueBlack, back, 3.3);
      }
    });
  });
  for (const s of sides) {
    const leg = nextId(), x = s * .057, z = s === 1 ? .016 : -.126;
    const ankle = [x, .375, z], foot = [x, .018, s === 1 ? .174 : -.074];
    const limb = s > 0 ? 'L' : 'R';
    part('leg' + limb, 'body', [x, .712, 0], (b) => {
      // Only the lower feathers follow the thigh completely. The long
      // upper ridge stays continuous with the flank as the foot lifts.
      bindSkin(b, (_, y) => ['leg' + limb, 'body', smooth(.576, .676, y)], () => {
        // The thigh runs out down the shank to a point, as a drumstick does.
        const cuff = plumage(b, [
          [493, z * 650, 15.6, 15.6, x * 1000], [514, z * 588 - 2, 19, 23, x * 1000],
          [541, z * 507 - 5, 24, 35, x * 1000], [571, z * 440 - 8, 30, 51, x * 1000],
          [607, z * 368 - 9, 37, 72, x * 1000], [647, z * 302 - 2, 42, 90, x * 977],
          [699, z * 168, 44, 97, x * 926],
        ], (a, [, y, v]) => mixRgb(dusk(.14 + .33 * smooth(490, 640, y) + v * .0014), rust(.36 + .3 * a + v * .0016),
          // Chestnut above the shank, as on the living bird, and lost in the blue of the flank.
          .8 * smooth(648, 540, y)),
        { id: back, vertical: true, sides: 10, steps: 1, slates: () => .2, long: true });
        vane(b, cuff, s, [[506, -.08, .01], [533, -.38, .17], [571, -.52, .16], [622, -.69, .01]], '#4d4144', back, 2);
        vane(b, cuff, s, [[521, .31, .01], [553, .16, .14], [604, .36, .01]], '#a98163', back, 2);
      });
      // One taper from the toes through the hock. Weight the knuckle
      // itself to both bones so there is no cut at the knee in a stride.
      // Paler and greyer than any feather of its, so that the two legs show on the blue of its wings, on water and on woods. The edge
      // that is behind as it stands, and on top as it trails them, has the light.
      const ochre = tint('#5d4e45', '#f8dca8');
      bindSkin(b, (_, y) => ['foot' + limb, 'leg' + limb, smooth(.348, .402, y)], () => {
        const shin = [[17, 9], [32, 11], [330, 12.5], [357, 16],
          [373, 19.5], [383, 18.5], [402, 13.5], [544, 16], [574, 17]];
        plumage(b, shin.map(([y, r]) => {
          const v = y <= 375 ? z + (foot[2] - z) * (375 - y) / 357 : z * (712 - y) / 337;
          return [y, v * 1000, r, r * (y > 350 && y < 390 ? 1.13 : 1), x * 1000];
        }), (a, [, y]) => ochre(.86 - a * .15 - .26 * smooth(430, 574, y) - .4 * smooth(24, 3, Math.abs(y - 373)) - .3 * smooth(46, 20, y)),
        { id: leg, vertical: true, sides: 6, steps: 1, slates: () => 0 });
      });
    });
    part('foot' + limb, 'leg' + limb, ankle, () => {});
    part('toes' + limb, 'foot' + limb, foot, (b) => {
      // The wader rests on the pads between the knuckles. Each long
      // digit bends outward, then the darker nail curls back to the mud.
      for (const [dx, dz] of [[-.041, .091], [.009, .124], [.067, .078], [-.013, -.058]]) {
        const length = Math.hypot(dx, dz), curve = dx * (dz > 0 ? .19 : .4);
        const rows = [[0, .018, .0105], [.27, .0082, .0072], [.59, .0125, .0082],
          [.85, .0076, .0055], [1.11, .0013, .00045]];
        const sections = rows.map(([t, y, r]) => {
          const u = x + s * (dx * t + curve * Math.sin(t * Math.PI));
          const v = foot[2] + dz * t;
          const w = r * dz / length, d = s * r * dx / length;
          return [[u + w, y, v - d], [u, y + r, v], [u - w, y, v + d],
            [u, y - r, v], [u + w, y, v - d]].map((point) => new T.Vector3(...point));
        });
        b.grid(sections, (i, j) => i > 2 ? '#3f3230' : j > 1 ? '#77573f' : i === 1 ? '#bd9668' : '#a47e58', () => leg,
          { kind: PAINTED.PLUMAGE, tex: (i, j) => [i * .02, j * .008, 0, .31] });
      }
    });
  }

  part('neckLow', 'body', [0, .835, .187], () => {});
  part('neckHigh', 'neckLow', [0, 1.022, .105], () => {});
  part('bib', 'body', [0, .75, .16], (b) => {
    for (const s of sides) {
      for (const [x, end, curl, base, light] of [
        [7, 568, 6, '#dfc3a2', '#f2dfbe'], [22, 591, 12, '#cfb594', '#edd7b6'],
        [36, 608, 16, '#c6a98b', '#ddc09e'], [49, 623, 32, '#977b67', '#c2a386'],
      ]) {
        const rows = [[0, 236, 2], [.29, 257, 6], [.49, 258, 17], [.65, 252, 15], [.82, 234, 8], [1, 198, .1]];
        const start = b.c.length;
        sheet(b, rows.map(([t, z, r]) => [-1, 0, 1].map(k => [
          s * (x + k * r + t * (27 - 26 * t) - 6 * t * t * s) / 1000,
          (818 - t * (818 - end + s * 5) + k * r * .32) / 1000,
          (z - x * x * .008 - Math.abs(k) * r * .28 - curl * t * t) / 1000,
        ])), (_, k) => k ? base : light, back, K.PLAIN);
        // Wash out the ends nearest the throat on each vertex, so
        // the stroke never starts with a hard line across the chest.
        const throat = pearl(.74 - x * .004);
        for (let i = start; i < b.c.length; i += 3) {
          const fade = smooth(.592, .73, b.p[i + 1]);
          for (let k = 0; k < 3; k++) b.c[i + k] += (throat[k] - b.c[i + k]) * fade;
        }
      }
    }
  });
  part('fold', 'body', [0, .8, 0], (b) => {
    for (const s of sides) {
      const wing = nextId(), tone = (a, z) => dusk(.56 + .36 * a + z * .0018);
      const skin = plumage(b, [
        [-426, 644, 0, 0, s * 44], [-397, 656, 12.4, 14.6, s * 52], [-325, 690, 35, 44, s * 67],
        [-239, 733, 54, 72, s * 80], [-172, 765, 64, 95, s * 84], [-106, 793, 71, 113, s * 86],
        [-30, 809, 74.6, 111, s * 85], [49, 810, 68, 95, s * 84], [110, 802, 35, 48, s * 78], [141, 799, 0, 0, s * 70],
      ], (a, [, , z]) => tone(a, z), { id: wing, sides: 10, steps: 1, slates: () => .32, long: true });
      // Quills, coverts and plumes lie over each other in rows, down to the black ends of the primaries.
      heronMantle(b, s, wing, skin, tone);
    }
  });
  part('tail', 'body', [0, .655, -.3], (b) => heronTail(b, nextId()));
  part('head', 'neckHigh', [0, 1.182, .23], (b) => {
    const head = back;
    for (const s of sides) {
      oval(b, '#935526', [s * .0326, 1.193, .371], [.0026, .0032, .014], head, [.158, -.117 * s, 0], 6);
      birdEye(b, [64, 1214, 289], s, 14, head, '#ffbb32', .32, 12);
    }
    beak(b, [[304, 1194, 30, 21, 15], [336, 1192, 38, 32, 26], [383, 1183, 32, 27, 23],
      [474, 1168, 22, 18, 15], [556, 1153, 9, 8, 7], [611, 1144, 0, 0, 0]], '#efac47', '#d17c2d', '#71432d');
  });
  part('crest', 'head', [0, 1.24, .2], (b) => {
    // The two nape plumes flow out of the eye stripe. One trails low
    // and long, the other breaks away from it and curls up at the end.
    // They swing from the back of the crown and stay rooted in the stripe.
    const nape = [[244, 1246, 8], [209, 1241, 12], [177, 1239, 14], [139, 1236, 13],
      [101, 1230, 12], [66, 1221, 11], [31, 1208, 9], [-9, 1191, 7.5],
      [-45, 1174, 6], [-82, 1161, 4.5], [-116, 1154, 3], [-150, 1152, 1.8], [-186, 1156, .3]];
    bindSkin(b, (_, y, z) => ['head', 'crest', smooth(-.232, -.13, z)], () => {
      for (const s of sides) sheet(b, nape.map(([z, y, r], j) => {
        const tip = smooth(2, 12, j), split = s > 0 ? tip : 0;
        return [-1, 0, 1].map((k) => [
          s * (.044 + Math.sin(j * .38) * .006 - .019 * tip - k * k * r * .00031),
          (y + k * r + 44 * split) / 1000, (z + 69 * split) / 1000,
        ]);
      }), (_, k) => k ? '#2a4053' : '#15273a', back, K.PLAIN);
    });
  });
}

// A low brow shelters the top half of the scarlet iris. The lower
// eyelid follows the cheek, with small reflections from water and sky.
function diverEye(b, s, id) {
  const [x, y, z, r, turn] = [73, 274, 374, 12.5, .32];
  const point = (a, h, d) => new T.Vector3(
    s * (x + r * (d - a * turn)) * .001,
    (y + r * (h - a * .045)) * .001,
    (z + r * (a + d * turn)) * .001,
  );
  const orbit = (u, v, lift, w, h, n) => Array.from({length: n + 1}, (_, i) => {
    const angle = 2 * Math.PI * i / n;
    return point(u + w * Math.cos(angle), v + h * Math.sin(angle), lift);
  });
  const iris = tint('#de4829', '#4d1a24');
  const rim = '#171b2a';
  b.grid([
    orbit(0, 0, -.58, 1.52, 1.25, 16),
    orbit(0, 0, .031, 1.22, 1.09, 16),
    orbit(0, -.023, .15, 1.01, .95, 16),
    orbit(.04, .046, .21, .66, .65, 16),
    orbit(0, 0, .252, .001, .001, 16),
  ], (i, j) => {
    const high = Math.sin((j + .5) * Math.PI / 8);
    if (i === 0) return high < -.43 ? '#344151' : rim;
    if (i === 1) return '#151421';
    if (i === 2) return new T.Color(...iris(.48 + .48 * high));
    return high > .15 ? '#15202d' : '#090e19';
  }, () => id, {kind: K.PLAIN});
  for (const [a, h, w, tone] of [[.26, .38, .165, '#fff9e6'], [-.25, -.37, .079, '#759fae']]) {
    b.grid([orbit(a, h, .256, w, w * .84, 8), orbit(a, h, .261, .001, .001, 8)],
      () => tone, () => id, {kind: K.PLAIN});
  }
}

export function loon(part) {
  const ivory = ['#f4ecd9', '#ede6d4', '#faf5dc', '#e1dfd5'];
  let mantleSkin;
  const id = nextId(), deep = '#142534', water = '#1b4b50';
  part('body', null, [0, 0, 0], (b) => {
    const flank = tint(bone, deep), bib = tint('#f3e7cf', water), cap = tint('#22605e', '#111e32');
    // Keep the entire saddle on the body joint, including its folded
    // markings. Start the neck turn ahead of the shoulder.
    bindSkin(b, (_, y, z) => {
      if (y < .163) return ['body', 'neck', smooth(-.186, -.275, z) * smooth(.038, .145, y)];
      return ['neck', 'head', smooth(.167, .241, y - .11 * (z + .335))];
    }, () => {
      const skin = plumage(b, [
        [-430, 0, -430, 52, -430, 52], [-402, 42, -401, 64, -396, 34],
        [-328, 96, -311, 94, -312, -2], [-215, 138, -203, 124, -205, -52],
        [-53, 163, -65, 144, -46, -99], [12, 153, 45, 142, 114, -104],
        [55, 132, 108, 131, 250, -76], [89, 102, 142, 125, 328, -22],
        [119, 88, 177, 131, 360, 48], [146, 74, 209, 145, 364, 106],
        [190, 62, 229, 163, 364, 154], [226, 62, 245, 197, 390, 188],
        [258, 68, 242, 222, 431, 212], [287, 77, 237, 255, 448, 239],
        [315, 79, 243, 285, 437, 274], [350, 69, 256, 316, 414, 306],
        [374, 52, 279, 338, 391, 329], [387, 27, 308, 348, 360, 345],
        [391, 0, 333, 350, 333, 350],
      ], (a, [, y, z]) => {
        const edge = 3 + .044 * z + .00026 * z * z + 4 * Math.sin(z * .024);
        if (z < 143) return flank(smooth(edge - 16, edge + 12, y));
        if (z < 272 && y < 110) {
          const front = smooth(148, 255, z);
          return mixRgb(flank(smooth(edge - 16, edge + 12, y)), bib(smooth(56, 98, y)), front);
        }
        if (y < 110) return bib((y - 57 - .18 * (z - 200) + 7 * Math.sin(a * 11)) * .044);
        // Cool under the chin and indigo at the crown. Leave one
        // narrow, green-blue glint across the cheek below the red eye.
        const sheen = Math.exp(-(((y - 228 - 42 * a) / 28) ** 2));
        const brow = smooth(266, 308, y) * smooth(319, 404, z);
        const mantle = .72 + .1 * Math.sin(y * .041 + a) + .27 * smooth(261, 326, y) - .48 * sheen + .15 * brow;
        return mixRgb(cap(mantle), cap(.98), smooth(381, 424, z));
      }, { id, contour: true, sides: 18 });
      mantleSkin = skin;
      for (const s of sides) {
        // Long dark-tipped flank feathers turn into narrow, silver
        // edges at the belly. Keep the quills close to the skin.
        for (let k = 0; k < 20; k++) {
          const u = -306 + 19 * k;
          const a = -.37 + .42 * k / 20 + .045 * Math.sin(k * 5);
          const w = 13 + 6 * Math.cos(k * 1.8);
          vane(b, skin, s, [[u - w, a - .066, .003], [u - 7, a, .032],
            [u, a + .092, .002]], k % 3 ? '#475866' : '#9da7a9', id, 1.6);
        }
        for (let j = 0; j < 4; j++) {
          const a = -.16 + .27 * j;
          vane(b, skin, s, [[-344, a, .01], [-315, a + .04, .049], [-273, a, .002]], '#536679', id);
        }
        // Carry alternating pairs of checks over the saddle. The inside
        // rows run up to the spine, tapering to fine streaks at the nape.
        for (let j = 0; j < 2; j++) {
          for (let k = 0; k < 11; k++) {
            const u = -379 + 46 * k + (j % 2) * 17;
            const a = 1.47 - j * .225 + .056 * Math.sin(k * .35 + j);
            const w = 11 + 4 * Math.sin(.37 * k - .6);
            const h = .051 + .02 * Math.sin(k * .38 + .3);
            vane(b, skin, s, [[u - w, a - .022, h * .42], [u - .64 * w, a - .013, h],
              [u + w, a + .017, h * .72]], ivory[(j + k) % 4], id, 1.6);
          }
        }
        // Broken edges of the white bib curling around the shoulder.
        for (let k = 0; k < 13; k++) {
          const u = 48 + k * 1.4 + 5.4 * Math.cos(2.1 * k);
          const a = .01 + .06 * k + .043 * Math.sin(k * 2.7);
          const h = .018 + .011 * Math.sin(k * 2.3);
          vane(b, skin, s, [[u - 4, a - h, .004], [u, a, .023],
            [u + 3, a + h * .72, .011]], k % 3 ? '#376073' : '#c1c5b7', id, 1.6);
        }
        // The lower gorget hangs in an uneven crescent, with paired
        // tips on the longest plumes and a finer white bar at the chin.
        for (const [a, y, h, w] of [
          [-.87, 168, 22, .04], [-.74, 153, 40, .051], [-.57, 137, 61, .065],
          [-.37, 131, 65, .071], [-.19, 127, 73, .053], [-.04, 126, 67, .052],
          [.11, 128, 65, .06], [.27, 133, 66, .067], [.47, 137, 51, .058],
          [.62, 151, 39, .052], [.76, 161, 29, .044], [.87, 173, 14, .037],
        ]) {
          const lean = (.5 + a) * .11;
          const root = y + .093 * h + 2.7 * Math.sin(17 * a + s);
          const shape = [[root, a + .009, w * .29], [y + h * .24, a + .024, w * .84],
            [y + h * .58, a + lean * .6 + .037, w], [y + h - 4, a + lean, w * .7],
            [y + h, a + lean, w * .24]];
          // Let the lower edge of the collar disappear into dark
          // feathers. Leave the white bar broad through the middle.
          const hue = tint('#5b797a', bone);
          b.grid(shape.map(([u, v, radius]) => sides.map(d =>
            new T.Vector3(...skin(s, u, v + d * radius, 1.6)).multiplyScalar(.001))),
          i => new T.Color(...hue([.37, 1, .94, .67][i])), () => id, {kind: K.PLAIN});
          if (h > 58) vane(b, skin, s, [[root - 1.8, a - .026, .007],
            [root + 6, a - .02, .012], [root + 15, a + .028, .004]], '#8caaab', id, 1.73);
        }
        for (let k = 0; k < 5; k++) {
          const a = -.69 - .144 * k;
          const y = 215 + 1.9 * k;
          vane(b, skin, s, [[y, a, .005], [y + 13, a + .016, .055],
            [y + 24 + 3 * Math.sin(k), a + .009, .024]], '#e8dfce', id, 1.7);
        }
        vane(b, skin, s, [[323, -.7, .003], [330, -.44, .049], [332, -.24, .054],
          [330, -.052, .028], [321, .16, .009]], '#112532', id, 1.9);
        vane(b, skin, s, [[333, -.58, .004], [336, -.39, .018], [334, -.14, .004]], '#345366', id, 1.6);
        // Broken blue-green reflections along the cheek, with short
        // black feathers converging around the eye and the lores.
        for (let i = 0; i < 25; i++) {
          const a = -.6 + 1.66 * b.rand(), y = 241 + b.rand() * 79;
          const h = .09 + .19 * b.rand();
          if (a < -.14 && y > 292) continue;
          const ink = ['#375b63', '#193448', '#2f6966', '#135052'][i % 4];
          vane(b, skin, s, [[y, a, .002], [y - 4, a + .45 * h, .017],
            [y - 14, a + h, .002]], ink, id, 1.3);
        }
        // A few narrow blue edges swept from forehead to nape let
        // the crown break into overlapping tufts in raking light.
        for (let k = 0; k < 11; k++) {
          const u = 334 + 29 * b.rand(), a = -.62 + 1.28 * b.rand();
          const l = .13 + .18 * b.rand();
          const ink = ['#294056', '#14263d', '#253c50', '#1b2e47'][k % 4];
          vane(b, skin, s, [[u, a, .001], [u + 4, a + l * .42, .032],
            [u - 2, a + l, .002]], ink, id, 1.5);
        }
        vane(b, skin, s, [[310, -1.01, .012], [314, -.81, .062], [313, -.58, .071],
          [311, -.38, .003]], '#142332', id, 1.6);
      }
    });
  });
  part('fold', 'body', [0, .08, .03], (b) => {
    for (const s of sides) {
      // The shoulder lies flush with the breast. Drape the folded
      // coverts on the bird itself and lift them away in the stretch.
      const skin = mantleSkin;
      const wing = id;
      // Overlap the outer primaries on the rump. The inner feather
      // reaches farthest back. Both sides turn in towards the tail.
      for (let i = 0; i < 4; i++) {
        const rows = [[0, 3], [.22, 13], [.63, 15], [.89, 9], [1, .6]];
        const length = 124 - 7 * i - 3.5 * i * i + (s < 0 ? 2 : 0);
        const flight = rows.map(([t, w]) => [-1, 0, 1].map(k => {
          const x = 18 + i * 22 - t * (11 + 14 * i) + w * k;
          const y = 83 - 11 * i - t * (41 - 6.5 * i) + (27 - 4 * i) * t * t
            - 4.2 * k * k - i * k * 1.57;
          return [s * x, y, -337 - t * length].map(v => v * .001);
        }));
        sheet(b, flight, (_, k) => k ? '#142639' : i % 2 ? '#2f4555' : '#263848', wing, K.PLAIN);
      }
      // The checks are narrow enough for two edges. Lay both on the
      // curved surface, keeping the centre seam for broader feathers.
      const check = (rows, tone) => {
        const points = rows.map(([z, a, w]) => sides.map(d => skin(s, z, a + d * w, 2).map(v => v / 1000)));
        // A cool edge on each scallop catches the reflection of the lake.
        const tint = new T.Color(tone), edge = tint.clone().lerp(new T.Color('#426078'), .4);
        sheet(b, points, (i) => i === 0 ? edge : tint, wing, K.PLAIN);
      };
      // The creamy ends of the coverts overlap in sweeping arcs.
      // Small dots at the waterline give way to broad shoulder checks.
      for (let j = 0; j < 7; j++) {
        const count = [10, 13, 9, 11, 8, 10, 9][j];
        for (let k = 0; k < count; k++) {
          // Stagger each course, compressing the last few checks as
          // the surface turns towards the shoulder.
          const wobble = Math.sin(j * 1.57 + k * 2.47 + s * .63);
          const t = (k + .49 + .121 * wobble + .167 * Math.sin(j * 3.2 + s)) / count;
          const arc = Math.sin(Math.PI * t);
          const z = -356 + 402 * t + 20 * arc + 14 * Math.sin(j * .93 + 1.72 * t);
          const a = -.118 + .197 * j + .29 * (t - .5) + (.16 - .018 * j) * arc + .026 * Math.cos(k * 2.4 - j);
          // Short silvery dashes at the tail, longer warm chequers
          // turning under the shoulder, with occasional narrow gaps.
          const worn = Math.sin(k * 3.7 + j * .77 + s) > .88;
          const w = [4, 6, 9, 8, 11, 10, 9][j] * (.94 + .27 * arc - .24 * t + .16 * wobble);
          const h = [.028, .04, .054, .066, .069, .059, .059][j] * (1.02 + .17 * Math.cos(k * 4 + j)) * (worn ? .64 : 1);
          const skew = .012 + .031 * arc + .011 * Math.sin(k * 5 - j);
          const tone = j === 0 ? '#bbbeb3' : worn ? '#b3c1c9' : ivory[(k + 3 * j) % ivory.length];
          // A narrow ridge leads back to the feather below it.
          if (j > 2 && j < 6 && k > 1 && k % 3) {
            vane(b, skin, s, [[z - w, a - skew - h, .002], [z + .11 * w, a - 1.3 * h, .031],
              [z + 1.71 * w, a + skew - .64 * h, .003]], j === 3 ? '#243d50' : '#33505d', wing, 1.4);
          }
          check([[z - w, a - skew, .24 * h], [z - .46 * w, a - .29 * skew, .92 * h],
            [z + .68 * w, a + .68 * skew, h], [z + w, a + skew, (.55 + .13 * Math.sin(k - j)) * h]], tone);
        }
      }
    }
  });
  part('neck', 'body', [0, .087, .252], () => {});
  part('head', 'neck', [0, .240, .335], (b) => {
    for (const s of sides) {
      oval(b, '#111925', [s * .022, .261, .458], [.002, .003, .014], id, [-.04, -.19 * s, 0], 6);
      diverEye(b, s, id);
    }
    const keratin = tint('#152032', '#63798c');
    beak(b, [[390, 252, 20, 19, 14], [416, 251, 34, 37, 29], [448, 251, 26, 23, 20],
      [507, 254, 16, 16, 11], [548, 257, 8, 8, 6], [582, 259, 0, 0, 0]],
    (a, [, , z]) => keratin((.19 + a * .64) * smooth(589, 435, z)), '#253449', '#10151f');
  });
}

export function loonChick(part) {
  const id = nextId();
  const down = tint('#f3e0be', '#392f35');
  const umber = tint('#a47a52', '#402d2e');
  part('body', null, [0, 0, 0], () => {});
  // A continuous contour through the shoulder into the nape. Both the
  // little tufts and the ground colour follow this same yielding surface.
  part('neck', 'body', [0, .052, .075], (b) => {
    bindSkin(b, (_, y, z) => {
      const along = y - z * .26;
      return along < .114 ? ['body', 'neck', smooth(.033, .114, along)]
        : ['neck', 'head', smooth(.114, .164, along)];
    }, () => {
      const wash = (a, [, y, z]) => {
        // The cinnamon nape descends to the wing. On the other side
        // of the cheek a narrow charcoal band runs into the lores.
        const dapple = 3 * Math.cos(.17 * z + .21 * y) + 2 * Math.sin(.22 * z - .12 * y);
        const cape = smooth(52, 108, y + dapple - z * .39);
        const saddle = smooth(80, 17, z) * smooth(4, 37, y + .035 * z + dapple);
        const eye = Math.exp(-(((y - 153 + .19 * (z - 158)) / 16) ** 2 + ((z - 160) / 48) ** 2));
        const brow = Math.exp(-(((y - 171) / 9) ** 2 + ((z - 159) / 33) ** 2));
        const chin = smooth(121, 176, z) * smooth(141, 108, y + dapple);
        const breast = .38 + .29 * a + .16 * smooth(50, 10, y) - .23 * chin;
        const base = mixRgb(down(breast), umber(.76 - .19 * a), Math.max(saddle, cape));
        const ear = Math.exp(-(((y - 124 + .4 * (z - 137)) / 14) ** 2 + ((z - 132) / 27) ** 2));
        const face = mixRgb(base, down(1), .93 * eye + .74 * cape - .47 * brow);
        return mixRgb(face, umber(.34), .55 * ear);
      };
      const skin = plumage(b, [
        [-222, 0, -222, 46, -222, 46], [-211, 27, -211, 57, -210, 24], [-171, 63, -171, 78, -169, -6],
        [-105, 95, -103, 102, -105, -47], [-34, 108, -46, 110, -27, -59],
        [12, 109, -2, 108, 53, -57], [54, 106, 30, 108, 127, -34],
        [75, 95, 54, 115, 165, 2], [99, 80, 62, 128, 176, 47],
        [119, 69, 64, 139, 177, 92], [138, 66, 60, 153, 187, 122],
        [150, 68, 60, 166, 198, 136], [157, 69, 63, 177, 204, 145],
        [173, 67, 72, 191, 201, 158], [182, 64, 83, 201, 195, 170],
        [193, 59, 96, 208, 187, 182],
        [205, 49, 113, 212, 175, 194], [217, 34, 130, 213, 158, 204],
        [224, 18, 138, 212, 149, 209], [226, 0, 143, 211, 143, 211],
      ], wash, { contour: true, id, sides: 30, down: true });
      for (const s of sides) {
        // Take the colour of each lock from its root. The tips pick
        // up a little light as they sweep across the darker mantle.
        const pigment = (u, a, t) => {
          const base = wash(Math.sin(a), skin(s, u, a, 0));
          return new T.Color(...mixRgb(base, down(t > 0 ? 0 : 1), Math.abs(t)));
        };
        // Root the down inside the skin. Tufts on the shoulder spill
        // over the wing, while the nape and crown break the silhouette.
        for (let i = 0; i < 235; i++) {
          const crown = i < 79, throat = i >= 79 && i < 126, shoulder = i >= 181;
          const u = crown ? 126 + 97 * b.rand() : throat ? 42 + 102 * b.rand()
            : shoulder ? 7 + 85 * b.rand() : -194 + 228 * b.rand();
          const a = crown ? (u > 190 ? -1.45 + 2.98 * b.rand() : .01 + 1.57 * b.rand())
            : throat ? -1.57 + .98 * b.rand() : shoulder ? -.26 + 1.41 * b.rand() : .84 + .76 * b.rand();
          const length = crown ? 6 + 8 * b.rand() : 8 + 12 * b.rand();
          const lift = (throat ? 1.4 : 2.3) + (shoulder ? 4.6 : crown ? 3.7 : 3.2) * b.rand();
          const w = .024 + b.rand() * (throat ? .028 : .059);
          const tone = pigment(u, a, i % 3 ? .009 + .033 * b.rand() : -.12);
          const curl = (.084 + .067 * Math.sin(i)) * (crown ? 1 : throat ? .66 : -.74);
          const rows = [[0, -.15, .78], [.6, .79, 1], [1, .59, .028]];
          const locks = rows.map(([t, h, r]) => sides.map(d => {
            const v = u - length * t, angle = a + curl * t + d * r * w;
            const p = new T.Vector3(...skin(s, v, angle, lift * h)).multiplyScalar(.001);
            return { p, tex: [v * .0072, angle * .55, p.x * 4, .5] };
          }));
          // Orient the nap to the cheek, even where a curl turns back
          // on itself. A normal taken from the tuft's steep sides alone
          // would paint a hard band of sunlight across the breast.
          const point = (v, angle) => new T.Vector3(...skin(s, v, angle, 0));
          const along = point(u + 3, a).sub(point(u - 3, a));
          // Keep the reflected winding on the left. The two-sided pen
          // already turns its normal outward on the reverse pass.
          const normal = point(u, a + .07).sub(point(u, a - .07)).cross(along).normalize();
          if (b.root) normal.transformDirection(b.root);
          const start = b.n.length;
          b.grid(locks.map(row => row.map(l => l.p)), () => tone, () => id,
            { kind: PAINTED.DOWN, tex: (i, j) => locks[i][j].tex });
          for (let k = start; k < b.n.length; k += 3) normal.toArray(b.n, k);
        }
        // Flight feathers are still growing under the down. The short
        // coverts overlap towards the tail and end in a pale, rounded lip.
        for (const [root, end, arc, depth, width] of [
          [-63, -183, .37, .27, .18], [-45, -182, .46, .37, .21],
          [-25, -177, .69, .61, .17], [-5, -157, .82, .86, .21],
          [22, -137, .98, 1.08, .25], [19, -144, .34, .16, .16],
          [32, -118, .39, .29, .16], [28, -122, .61, .53, .19],
          [29, -96, .78, .76, .23], [39, -86, .89, 1.01, .25],
          [40, -73, .4, .1, .17], [48, -60, .44, .39, .22],
          [38, -65, .52, .67, .17], [40, -43, .68, .85, .19],
          [62, -37, .45, .13, .18], [52, -12, .38, .47, .16],
        ]) {
          const rows = [[0, .06, -.7], [.34, .68, 1.6], [.63, .96, 3.7],
            [.82, 1, 5.7], [.92, .77, 6.1], [1, .16, 4.2]];
          const coords = rows.map(([t, w]) => [-1, 0, 1].map(d =>
            [root + (end - root) * t, arc + (depth - arc) * t
              - .07 * Math.sin(Math.PI * t) + width * w * d]));
          const points = coords.map((r, i) => r.map(([u, a], j) =>
            new T.Vector3(...skin(s, u, a, rows[i][2] * (j === 1 ? 1 : .48))).multiplyScalar(.001)));
          // Fade the roots into the underlying wash per vertex. On
          // each vane only the trailing edge has grown a pale fringe.
          const tone = b.rand() * .22;
          const colours = coords.map((r, i) => r.map(([u, a], j) => {
            const base = wash(Math.sin(a), skin(s, u, a, 0));
            const light = i === 5 || (i === 4 && j === 0);
            const paint = light ? mixRgb(umber(tone), down(.03), .38) : down(.98);
            return mixRgb(base, paint, light ? .47 : smooth(1, 4, i) * (.44 + tone));
          }));
          let offset = b.c.length;
          const strokes = [];
          b.grid(points, () => '#ffffff', () => id, { kind: PAINTED.DOWN, tex: (i, j) => {
            const [u, a] = coords[i][j];
            strokes.push(colours[i][j]);
            return [u * .0072, a * .55, points[i][j].x * 4, .5];
          } });
          for (const stroke of strokes) for (const c of stroke) b.c[offset++] = c;
        }
        // Trace the eyelids directly on the curved cheek. Correct the
        // station and arc for each ring point to keep a round pupil even
        // where the rows turn sharply up and over the forehead.
        const orbit = (w, h, rise, dx = 0, dy = 0, n = 16) =>
          Array.from({ length: n + 1 }, (_, i) => {
            const a = i * Math.PI * 2 / n;
            const arc = Math.cos(a), lid = smooth(7, 13, w);
            const z = 157 + dx + arc * w;
            const y = 156 + dy + Math.sin(a) * h * (1 - .52 * arc * arc * lid) - lid * arc * .91;
            let u = 157, angle = -.39;
            for (let k = 0; k < 5; k++) {
              const [, py, pz] = skin(s, u, angle, 0);
              u += .88 * (y - py);
              angle += (pz - z) / 67;
            }
            const [x] = skin(s, u, angle, 0);
            return [(x + s * rise) / 1000, y / 1000, z / 1000];
          });
        const iris = tint('#91502c', '#261d26');
        sheet(b, [orbit(14.2, 10, .57), orbit(10, 8.4, .92), orbit(8.1, 7.5, 1.16),
          orbit(6.7, 6.5, 1.51, .4, .81), orbit(.01, .01, 1.82)], (i, j) => {
          const high = Math.sin((j + .5) * Math.PI / 8);
          if (i === 0) return high < -.72 ? '#5a403b' : '#382a30';
          if (i === 1) return '#18121e';
          if (i === 2) return new T.Color(...iris(.5 + .5 * high));
          return high > .15 ? '#172133' : '#0a0f18';
        }, id, K.PLAIN);
        sheet(b, [orbit(1.77, 1.39, 2.1, 2, 3, 8), orbit(.01, .01, 2.2, 2, 3, 8)],
          '#fff6da', id, K.PLAIN);
        sheet(b, [orbit(1.21, .53, 2.1, -2.6, -3.6, 7), orbit(.01, .01, 2.2, -2.6, -3.6, 7)],
          '#708696', id, K.PLAIN);
      }
    });
  });
  // Loon legs emerge near the stern. The hock trails the belly and
  // each web is stretched between three long, slightly curved toes.
  for (const s of sides) {
    const side = s > 0 ? 'L' : 'R';
    const hip = [s * .043, .006, -.111], heel = [s * .064, -.061, -.163];
    part('leg' + side, 'body', hip, b => {
      const leg = [[42, 16, -106, 21], [47, -23, -127, 16], [58, -41, -144, 10],
        [62, -53, -155, 8], [64, -61, -163, 9], [65, -66, -168, 4]];
      sheet(b, leg.map(([x, y, z, r]) => Array.from({ length: 7 }, (_, i) => {
        const a = i * Math.PI / 3, dy = r * Math.sin(a) * .78;
        return [s * (x + r * Math.cos(a)), y + dy, z - dy].map(v => v / 1000);
      })), (i, j) => i < 2 ? '#917563' : j < 3 ? '#715954' : '#463636', id, K.PLAIN);
    });
    part('foot' + side, 'leg' + side, heel, b => {
      const toes = [[-22, -35, -46], [10, -47, -66], [42, -41, -53]];
      const digit = (k, t) => {
        const [x, y, z] = toes[k], arch = Math.sin(t * Math.PI);
        return [s * (64 + x * t + (k - 1) * arch * 5), -61 + y * t + 4 * arch,
          -163 + z * t - 3 * arch];
      };
      for (let k = 0; k < 3; k++) {
        const rows = [[0, 5], [.28, 4], [.69, 3], [.94, 2.8], [1.04, .22]];
        sheet(b, rows.map(([t, r]) => {
          const [x, y, z] = digit(k, t);
          return [[x + r, y, z], [x, y + r, z - r], [x - r, y, z],
            [x, y - r, z + r], [x + r, y, z]].map(p => p.map(v => v / 1000));
        }), (i, j) => i === 3 ? '#231e26' : j < 2 ? '#94705b' : '#513e3b', id, K.PLAIN);
        if (k === 2) continue;
        sheet(b, [.04, .28, .69, .92].map(t => {
          const a = digit(k, t), c = digit(k + 1, t);
          const middle = digit(1, t * (1 - .24 * t));
          middle[0] = (a[0] + c[0]) / 2;
          return [a, middle, c].map(p => p.map(v => v / 1000));
        }), (i, j) => i === 2 ? '#4c3a39' : j === 0 ? '#75584a' : '#5b4540', id, K.PLAIN);
      }
    });
  }
  part('head', 'neck', [0, .126, .119], (b) => {
    for (const s of sides) {
      oval(b, '#291d22', [s * .0134, .148, .222], [.0018, .0016, .0067], id, [.03, -.215 * s, 0], 6);
    }
    // One continuous horn, with a brushed dark line down either side
    // of the gape. Separate upper and lower tubes left two sharp cuts
    // in the soft cheek when the chick turned towards the light.
    const profile = [[0, 1], [.44, .93], [.76, .72], [.94, .39], [1, .065],
      [.99, -.082], [.87, -.58], [.51, -.89], [0, -1]];
    const ring = [...profile, ...profile.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
    const horn = [[174, 141, 21, 15, 9], [187, 142, 23, 17, 11], [195, 143, 22, 18, 12],
      [205, 143, 18, 15, 12], [218, 143, 15, 11, 10], [236, 143, 11, 9, 8],
      [251, 143, 7, 7, 6], [263, 142, 4, 4, 3], [271, 141, .31, .31, .23]];
    const culmen = ['#847263', '#605253', '#493e43', '#322836', '#171723',
      '#a87055', '#785353', '#433840'];
    const tip = ['#5e5759', '#3c3641', '#302837', '#241e2b', '#171723',
      '#41333a', '#372935', '#2c2431'];
    sheet(b, horn.map(([z, y, w, top, lower]) => ring.map(([dx, dy]) =>
      [w * dx, y + dy * (dy > 0 ? top : lower), z].map(v => v * .001))),
    (i, j) => {
      const k = Math.min(j, 15 - j);
      return new T.Color(culmen[k]).lerp(new T.Color(tip[k]), smooth(2, 7, i));
    }, id, K.PLAIN);
  });
}
