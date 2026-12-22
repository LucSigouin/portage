/** The four silhouettes. Dress the body, head and carried gear in a single draw. */
import type { CharacterId } from '../data/cast.ts';
import type { CastOutfit } from './cast.ts';
import type { Builder, Triple } from './b2/geo.js';
import { KIND } from './b2/detail.js';
import { PAL } from './b2/palette.js';
import { anglerFace, scoutFace, trapperFace, voyageurFace } from './cast-faces.ts';
import { GOLD, HIDE, LINEN, SEAM, SIDES, SLATE, line, loft, oval, ribbon } from './cast-shapes.ts';

const HALF = Math.PI / 2;
const SCARLET = '#bd3d2a';
const FUR = '#744532';
const FLEECE = '#e4be89';
const PINE = '#305051';

function button(b: Builder, id: number, pos: Triple, size = .013, colour = GOLD): void {
  oval(b, colour, pos, [size, size, size * .54], id);
}

/** Looped frog fastenings with a short horn toggle. */
function toggle(b: Builder, id: number, y: number, z: number): void {
  for (const s of SIDES) {
    oval(b, SEAM, [s * .044, y, z - .006], [.029, .015, .009], id, [0, s * .28, 0]);
  }
  line(b, SEAM, [[-.05, y, z], [0, y, z + .008], [.05, y, z]], .006, id);
  b.beam([-.023, y - .004, z + .012], [.022, y + .004, z + .012], .009, LINEN, { id, kind: KIND.PLAIN, flat: true }, 6);
}

/** First vertex of the portrait and headgear. The Scout also wears a
 * tapered hood, joined at the collar, followed by a fixed map case. */
export interface HeadRange { from: number; until?: number }

function voyageur(b: Builder, outfit: CastOutfit, head: HeadRange): number {
  // A full ochre duffel, with a high waist, flared hem, deep patch pockets and a box pleat behind.
  const coat = loft(b, outfit.coat, [
    [-.052, .198, .175], [-.034, .206, .18], [.092, .191, .167], [.23, .166, .147],
    [.386, .198, .158], [.438, .207, .151], [.477, .207, .135], [.522, .118, .1],
  ]);
  loft(b, '#aa632b', [[-.047, .207, .181], [-.021, .208, .182]], { id: coat });
  loft(b, '#f7c651', [[-.018, .208, .183], [-.004, .206, .181]], { id: coat });
  ribbon(b, '#a36a26', [[0, -.021, .188], [0, .086, .171], [0, .23, .151], [0, .385, .162], [0, .444, .154]], .014, coat);
  for (const s of SIDES) {
    const yaw = .57 * s;
    b.box(.095, .088, .018, '#cb882c', { pos: [s * .108, .074, .14], rot: [.13, yaw, 0], id: coat, flat: true });
    b.box(.107, .035, .024, '#f1b641', { pos: [s * .108, .119, .139], rot: [.14, yaw, .04 * s], id: coat, flat: true });
    button(b, coat, [s * .112, .113, .151], .009, SEAM);
    line(b, '#aa772d', [[s * .055, -.018, -.18], [s * .035, .208, -.153], [s * .012, .341, -.157]], .004, coat);
  }
  for (const [y, z] of [[.183, .16], [.266, .154], [.349, .16]]) toggle(b, coat, y, z);
  // Two bright tails fall diagonally across the back. Split tips echo the woven pattern on the hat.
  const scarf = loft(b, PAL.rustDark, [[.409, .108, .135], [.448, .177, .165], [.507, .168, .145]], {
    bend(p, x, z) { p.y += .033 * x + .01 * z; },
  });
  loft(b, SCARLET, [[.445, .161, .154], [.473, .194, .174], [.51, .191, .17], [.538, .145, .137]], {
    id: scarf, bend(p, x, z) { p.y -= .029 * x + .018 * z; },
  });
  const shortTail: Triple[] = [[.092, .487, -.151], [.02, .386, -.17], [-.067, .306, -.167], [-.096, .218, -.152]];
  ribbon(b, '#942f28', shortTail, .082, scarf);
  const tail: Triple[] = [[.074, .498, -.151], [.057, .415, -.178], [.08, .324, -.176],
    [.114, .25, -.172], [.118, .238, -.171], [.124, .22, -.169], [.128, .208, -.168], [.144, .16, -.162]];
  ribbon(b, row => row === 3 || row === 5 ? LINEN : SCARLET, tail, .104, scarf);
  oval(b, SCARLET, [.082, .48, -.14], [.07, .068, .045], scarf);
  head.from = b.p.length / 3;
  voyageurFace(b);
  // Slouching toque. The primary seat colour runs right up to the pom.
  const tilt = (p: { y: number }, x: number, z: number) => { p.y += .013 * x + .017 * z; };
  const hat = loft(b, outfit.toque, [
    [.712, .198, .18, -.007], [.777, .196, .182, -.008], [.813, .192, .179, -.014, .01],
    [.841, .164, .15, -.019, .026], [.875, .099, .082, -.009, .058], [.887, .052, .049, .004, .076],
  ], { sides: 24, bend: tilt });
  loft(b, LINEN, [
    [.691, .19, .181, -.007], [.7, .202, .198, -.007], [.758, .205, .196, -.006], [.772, .199, .19, -.006],
  ], { id: hat, bend: tilt, sides: 24 });
  loft(b, SCARLET, [[.704, .204, .2, -.007], [.715, .205, .2, -.007]], { id: hat, bend: tilt, sides: 24 });
  for (let i = 0; i < 16; i++) {
    const a = Math.PI * i / 8;
    const x = Math.sin(a), z = Math.cos(a);
    b.box(.022, .022, .009, PAL.rustDark, { pos: [x * .2035, .739 + .013 * x + .017 * z, z * .196 - .006], rot: [0, a, Math.PI / 4], id: hat, flat: true, kind: KIND.PLAIN });
  }
  oval(b, LINEN, [.103, .898, .025], [.064, .057, .065], undefined, undefined, 12);
  return coat;
}

/** A wool blanket or map tube, bound at both ends. All bands follow the same tilt. */
function roll(b: Builder, y: number, z: number, angle: number, r: number, length: number, colour: string, bands: readonly [number, number, string][]): void {
  const rot: Triple = [0, 0, HALF + angle];
  const id = b.cyl(r, r, length, colour, { pos: [0, y, z], rot, flat: true }, 14);
  for (const s of SIDES) {
    for (const [along, width, tint] of bands) {
      const x = s * along * Math.cos(angle), h = y + s * along * Math.sin(angle);
      b.cyl(r + .004, r + .004, width, tint, { pos: [x, h, z], rot, id, flat: true, kind: KIND.PLAIN }, 14);
    }
    b.torus(r * .6, .005, HIDE, { pos: [s * length * .5 * Math.cos(angle), y + s * length * .5 * Math.sin(angle), z], rot: [0, HALF, angle], order: 'ZYX', id, flat: true, kind: KIND.PLAIN }, 10);
  }
}

function trapper(b: Builder, outfit: CastOutfit, head: HeadRange): number {
  // Thick sheepskin jacket, almost square through the shoulders.
  const coat = loft(b, outfit.coat, [
    [.008, .197, .171], [.064, .214, .187, .006], [.153, .23, .208, .012],
    [.265, .249, .226, .018], [.398, .26, .21, .013], [.47, .315, .184],
    [.516, .285, .165], [.566, .177, .129],
  ]);
  loft(b, FLEECE, [[.002, .202, .176], [.02, .217, .184, .004], [.059, .22, .191, .006]], { id: coat });
  loft(b, '#3c5667', [[.058, .218, .19, .006], [.078, .219, .193, .008]], { id: coat });
  loft(b, SEAM, [[.129, .23, .209, .009], [.184, .242, .222, .013]], { id: coat });
  b.box(.102, .068, .016, GOLD, { pos: [0, .158, .232], rot: [-.18, 0, 0], id: coat, flat: true, kind: KIND.PLAIN });
  b.box(.073, .04, .018, SEAM, { pos: [0, .158, .236], rot: [-.18, 0, 0], id: coat, flat: true });
  ribbon(b, '#395364', [[0, .166, .23], [0, .262, .249], [0, .394, .229], [0, .46, .205]], .032, coat);
  for (const [y, z] of [[.216, .243], [.302, .244], [.383, .23]]) toggle(b, coat, y, z);
  for (const s of SIDES) {
    const strap: Triple[] = [[s * .142, .163, -.155], [s * .156, .341, -.177], [s * .177, .5, -.195]];
    ribbon(b, HIDE, strap, .048, coat);
    b.box(.096, .049, .048, '#3f5a70', { pos: [s * .158, .224, .181], rot: [0, .64 * s, .22 * s], flat: true, id: coat });
    button(b, coat, [s * .174, .226, .2], .013, GOLD);
  }
  const ruff = loft(b, FLEECE, [[.373, .212, .214], [.451, .306, .208], [.505, .312, .19], [.567, .228, .17]], {
    bend(p, x, z, row) { p.y += Math.abs(x) * .045 - Math.max(z, 0) * .06 * (1 - row / 3); },
  });
  for (const s of SIDES) {
    oval(b, '#d7aa75', [s * .153, .43, .151], [.085, .123, .067], ruff, [.15, .31 * s, -.74 * s], 10);
    oval(b, FLEECE, [s * .217, .485, .119], [.095, .066, .081], ruff, [0, .21 * s, .6 * s]);
  }
  roll(b, .5, -.236, .06, .048, .64, LINEN, [[.171, .041, SEAM], [.255, .024, PAL.rustDark], [.286, .012, PAL.rustDark]]);
  head.from = b.p.length / 3;
  trapperFace(b);
  const hat = loft(b, outfit.toque, [
    [.738, .221, .19, -.019], [.814, .239, .215, -.014], [.883, .226, .195, -.015],
    [.929, .187, .162, -.014, -.008], [.947, .114, .105, -.015, -.015], [.951, .038, .044, -.016, -.014],
  ], { sides: 24 });
  // Split ear flaps and brass snaps frame the beard. Fur folds away from the crown at the front.
  const brim = loft(b, FUR, [[.732, .229, .212], [.757, .249, .224], [.809, .244, .223], [.835, .219, .203]], {
    bend(p, x, z) { p.y += .027 * z - .017 * Math.abs(x); },
  });
  for (const s of SIDES) {
    oval(b, FUR, [s * .211, .659, -.01], [.065, .162, .121], brim, [.04, 0, .18 * s], 12);
    oval(b, outfit.toque, [s * .238, .659, -.014], [.049, .134, .094], hat, [.05, 0, .16 * s], 12);
    oval(b, GOLD, [s * .286, .606, .004], [.009, .02, .021], hat);
    oval(b, '#936043', [s * .146, .808, .15], [.089, .054, .055], brim, [0, s * .57, -.1 * s]);
  }
  oval(b, '#936043', [0, .811, .195], [.137, .055, .046], brim, undefined, 12);
  return coat;
}

function angler(b: Builder, outfit: CastOutfit, head: HeadRange): number {
  // High-collared oilskin, brass snaps in pairs and a short rain cape above the buckled creel strap.
  const coat = loft(b, outfit.coat, [
    [-.049, .193, .158], [.019, .179, .15], [.217, .146, .131], [.349, .154, .139],
    [.451, .198, .14], [.489, .205, .125], [.564, .111, .087],
  ]);
  ribbon(b, PAL.pineDark, [[.042, -.047, .159], [.042, .205, .134], [.042, .352, .14], [.042, .45, .141]], .01, coat);
  for (const [y, z] of [[.042, .142], [.13, .135], [.218, .128], [.306, .133]]) {
    for (const s of SIDES) button(b, coat, [s * .069, y, z], .014);
  }
  loft(b, PAL.pine, [[.335, .238, .164], [.43, .247, .16], [.498, .217, .145], [.556, .137, .103]], {
    id: coat, bend(p, x, z) { p.y -= .028 * x * x + .037 * Math.max(-z, 0); },
  });
  loft(b, PAL.pineDark, [[.328, .239, .167], [.353, .242, .167]], {
    id: coat, bend(p, x, z) { p.y -= .028 * x * x + .037 * Math.max(-z, 0); },
  });
  loft(b, '#e0a332', [[.451, .12, .133], [.495, .158, .153], [.565, .154, .141], [.597, .123, .113]], {
    bend(p, x, z) { p.y -= .016 * x + .047 * z; },
  });
  const strap: Triple[] = [[-.163, .501, .102], [-.086, .428, .164], [.03, .32, .175], [.091, .259, .131], [.124, .209, .089], [.153, .18, .042], [.157, .178, -.03]];
  ribbon(b, SEAM, strap, .054, coat);
  ribbon(b, HIDE, strap.map(([x, y, z]) => [x, y, z + .002]), .039, coat);
  b.box(.068, .055, .014, GOLD, { pos: [-.021, .366, .176], rot: [0, 0, .789], id: coat, flat: true, kind: KIND.PLAIN });
  b.box(.041, .031, .014, SEAM, { pos: [-.021, .366, .179], rot: [0, 0, .789], id: coat, flat: true });
  ribbon(b, HIDE, [[-.151, .494, -.114], [-.098, .44, -.16], [.049, .332, -.178]], .051, coat);
  // Woven creel with a raised lip, buckled lid and willow ribs.
  const wicker = loft(b, '#c88e4d', [[.194, .087, .044, -.137, .086], [.215, .104, .058, -.138, .09], [.315, .113, .061, -.133, .09]], { kind: KIND.CANE });
  for (const y of [.221, .256, .291]) loft(b, '#9f632f', [[y, .112, .061, -.139, .09], [y + .009, .113, .062, -.139, .09]], { id: wicker, kind: KIND.PLAIN });
  loft(b, '#eaba72', [[.303, .117, .069, -.134, .09], [.331, .12, .07, -.134, .09], [.344, .104, .058, -.133, .09]], { id: wicker });
  b.box(.04, .065, .014, SEAM, { pos: [.09, .297, -.204], id: wicker, flat: true });
  button(b, wicker, [.09, .281, -.213]);
  head.from = b.p.length / 3;
  anglerFace(b);
  // Broad, flexible sou'wester with a lifted lip in front and a rain gutter over the nape.
  const hat = loft(b, outfit.toque, [
    [.79, .174, .151], [.827, .185, .173], [.922, .156, .148, -.01],
    [.966, .135, .118, -.017], [.988, .09, .081, -.023], [.991, .053, .045, -.026],
  ], { sides: 24 });
  const sweep = (p: { y: number }, x: number, z: number) => { p.y += z * .042 - x * x * .017 - x * .014; };
  loft(b, outfit.toque, [
    [.801, .246, .203, -.021], [.805, .274, .217, -.021], [.829, .277, .217, -.021],
    [.832, .268, .209, -.021], [.824, .212, .192, -.013], [.853, .164, .158],
  ], { id: hat, sides: 28, bend: sweep });
  loft(b, SLATE, [[.809, .278, .219, -.021], [.821, .28, .22, -.021]], { id: hat, sides: 28, open: true, bend: sweep });
  loft(b, PAL.pineDark, [[.831, .192, .181], [.877, .183, .177]], {
    id: hat, sides: 24, open: true, bend(p, x, z) { p.y += z * .027 - x * .006; },
  });
  // Float and feather tucked into the hatband.
  oval(b, LINEN, [.166, .889, .066], [.016, .069, .028], hat, [-.65, .31, -.53]);
  oval(b, GOLD, [.142, .864, .108], [.024, .024, .025], hat);
  return coat;
}

function scout(b: Builder, outfit: CastOutfit, head: HeadRange): number {
  const coat = loft(b, outfit.coat, [
    [-.041, .18, .127], [.031, .152, .122], [.135, .13, .104], [.263, .123, .105],
    [.401, .159, .128], [.461, .163, .116], [.48, .076, .06],
  ]);
  loft(b, PINE, [[-.048, .179, .131], [-.014, .181, .132], [.045, .148, .127]], { id: coat });
  loft(b, GOLD, [[.006, .175, .134], [.018, .168, .133]], { id: coat });
  loft(b, SEAM, [[.095, .149, .129], [.151, .141, .121]], { id: coat });
  ribbon(b, SEAM, [[-.126, .384, .123], [-.053, .284, .151], [.008, .224, .117], [.059, .164, .109], [.113, .128, .07]], .041, coat);
  b.box(.11, .102, .055, HIDE, { pos: [-.095, .103, .098], rot: [0, -.57, -.14], flat: true, kind: KIND.PLAIN });
  b.box(.117, .053, .064, '#b96d39', { pos: [-.095, .134, .098], rot: [0, -.57, -.14], id: coat, flat: true });
  button(b, coat, [-.112, .119, .126]);
  // A scalloped rust cape with a deep point over the back and a double woven border.
  const hem = (x: number, z: number) => .288 + .014 * z - .115 * Math.max(-z, 0) ** 3 - .028 * Math.cos(6 * Math.atan2(x, z));
  const cape = loft(b, outfit.coat, [
    [0, .273, .18, -.018], [.067, .261, .177, -.015], [.39, .237, .149, -.009],
    [.442, .197, .125], [.445, .1, .089],
  ], { sides: 36, bend(p, x, z, row) { if (row < 2) p.y += hem(x, z); } });
  for (const [start, end, colour] of [[-.003, .033, PINE], [.033, .047, LINEN], [.047, .061, '#a14b30']] as const) {
    loft(b, colour, [[start, .278 - .18 * start, .184, -.018], [end, .278 - .18 * end, .184, -.018]], {
      id: cape, sides: 36, open: true, bend(p, x, z) { p.y += hem(x, z); },
    });
  }
  loft(b, PINE, [[.362, .158, .157], [.409, .189, .177], [.45, .18, .169], [.482, .15, .142]], {
    bend(p, x, z) { p.y -= .024 * x + .029 * Math.max(z, 0); },
  });
  // Compass clasp with a little two-colour needle.
  button(b, cape, [-.026, .382, .16], .048, GOLD);
  button(b, cape, [-.026, .382, .17], .034, PINE);
  b.box(.012, .057, .007, LINEN, { pos: [-.026, .382, .19], rot: [0, 0, -.43], id: cape, flat: true });
  button(b, cape, [-.026, .382, .193], .008);
  head.from = b.p.length / 3;
  // The hood is cut away over the brow and ends in a soft, swept-back point.
  const hood = loft(b, outfit.toque, [
    [.405, .124, .095, -.012], [.466, .176, .141, -.035], [.57, .199, .159, -.037],
    [.668, .191, .166, -.032], [.733, .156, .149, -.035], [.792, .089, .106, -.074, -.014],
    [.841, .047, .061, -.116, -.041], [.866, .013, .019, -.167, -.073],
  ], { sides: 24 });
  for (const s of SIDES) {
    const edge: Triple[] = [[s * .087, .454, .083], [s * .158, .509, .08], [s * .17, .618, .075], [s * .146, .69, .101], [s * .084, .749, .121], [0, .765, .124]];
    line(b, outfit.toque, edge, .031, hood);
    line(b, '#f3bc6a', edge.map(([x, y, z]) => [x * .99, y, z + .025]), .009, hood);
  }
  // A single seam follows the sweep at the back. Three stitches catch the light above the map tube.
  line(b, PAL.rustDark, [[0, .474, -.181], [0, .57, -.2], [0, .668, -.202], [0, .733, -.187], [-.014, .792, -.182], [-.041, .841, -.179], [-.069, .858, -.184]], .0045, hood);
  for (const y of [.536, .56, .584]) {
    const z = -.199 - (y - .56) * .13;
    b.beam([-.013, y - .005, z], [.014, y + .005, z], .0045, LINEN, { id: hood, kind: KIND.PLAIN, flat: true }, 5);
  }
  scoutFace(b);
  head.until = b.p.length / 3;
  roll(b, .34, -.19, .18, .035, .34, HIDE, [[.155, .039, SEAM], [.125, .016, GOLD], [.067, .021, SEAM]]);
  return coat;
}

export const drawCoat: Record<CharacterId, (builder: Builder, outfit: CastOutfit, head: HeadRange) => number> = { voyageur, trapper, angler, scout };
