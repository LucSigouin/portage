import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { KIND } from '../b2/detail.js';
import { nextId, type Builder, type Triple } from '../b2/geo.js';
import type { NodeStage } from '../nodes.ts';

const { sin, cos, PI } = Math;
const tau = PI * 2, sides = [-1, 1];
const ink = '#222b33', iron = '#435056', steel = '#7a8983', soot = '#362d2b';
const enamel = '#ce8227', red = '#ad4326', brass = '#dfa449', copper = '#d67435';
const axis: Triple = [0, 0, PI / 2];
const metal = { kind: KIND.METAL };
const wood = { kind: KIND.WOOD };

// A single-sided brush mark or an embossed face, in the same ink group.
function patch(b: Builder, id: number, tone: string, points: Vector3[]): void {
  const vertices = [];
  for (let i = 2; i < points.length; i++) vertices.push(...points[0], ...points[i - 1], ...points[i]);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  b.add(g, tone, { id, kind: KIND.PLAIN, flat: true });
}

// Revolve a profile about a shaft. Adjacent bands share the casting's ink
// so light can pick out the turned edges without outlining every bevel.
function turned(b: Builder, id: number, y: number, z: number, n: number, profile: [number, number, string][]): void {
  const rows = profile.map(([x, r]) => Array.from({ length: n + 1 }, (_, j) =>
    new Vector3(x, y + r * sin(tau * j / n), z + r * cos(tau * j / n))));
  b.grid(rows, i => profile[i][2], () => id, metal);
}

// The two straight runs meet each pulley on its tangent. The hide wraps
// their outside arcs, with a raw edge and a dark return visible edge-on.
function drive(b: Builder, close: boolean): void {
  const pulley = nextId(), belt = nextId();
  const boss = (x: number, r: number, d: number, colour: string, n: number) =>
    b.cyl(r, r, d, colour, { id: pulley, pos: [x, 1.211, -.217], rot: axis, ...metal }, n);
  boss(-.705, .151, .216, iron, close ? 12 : 8);
  if (close) {
    boss(-.814, .131, .024, '#9b5527', 10);
    boss(-.829, .105, .013, ink, 8);
    boss(-.852, .066, .058, steel, 8);
    boss(-.887, .035, .037, brass, 6);
  }

  const a = Math.atan2(.511, -.4);
  const span = Math.acos((.372 - .151) / Math.hypot(.511, .4));
  const arc = (upper: boolean) => {
    const start = upper ? a - span : a + span;
    const end = upper ? a + span : a - span + tau;
    const steps = close ? (upper ? 6 : 12) : 1;
    const y = upper ? 1.211 : .7, z = upper ? -.217 : .183, r = upper ? .151 : .372;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const t = start + i * (end - start) / steps;
      return (x: number, h: number) => new Vector3(x, y + (r + h) * sin(t), z + (r + h) * cos(t));
    });
  };
  const upper = arc(true), lower = arc(false);
  const loop = [...upper, ...lower];
  loop.push(loop[0]);
  if (close) {
    b.grid(loop.map(p => [p(-.779, -.005), p(-.667, -.005), p(-.667, .023), p(-.779, .023), p(-.779, -.005)]),
      (_, j) => [ink, soot, '#56362b', '#986138'][j], () => belt, { kind: KIND.PLAIN });
    // Copper staples bridge a repaired joint on the descending run.
    const joint = (x: number, u: number, h: number) =>
      upper[0](x, h).lerp(lower[lower.length - 1](x, h), u);
    const seam = (x: number) => [joint(x, .43, .026), joint(x, .527, .026)];
    b.grid([seam(-.779), seam(-.667)], () => '#302423', () => belt, metal);
    for (const x of [-.76, -.724, -.688]) {
      const staple = (u: number, h: number) => [joint(x - .008, u, h), joint(x + .008, u, h)];
      b.grid([staple(.413, .02), staple(.431, .032), staple(.525, .032), staple(.542, .02)],
        () => brass, () => belt, metal);
    }
  } else {
    for (const i of [1, 3]) b.plank(loop[i](-.723, .009).toArray(), loop[i + 1](-.723, .009).toArray(),
      .12, .042, soot, { id: belt, kind: KIND.PLAIN });
  }
}

// One winding. The outside shoulder of each turn catches the sky, the
// groove falls into oxide. Run the last turn directly into a crimped hook.
function winding(b: Builder, id: number): void {
  const steps = 12, turns = 7, pitch = .099;
  const coil = Array.from({ length: steps * turns + 1 }, (_, i) => {
    const u = i / steps - turns;
    // One full traverse plus a slight lay across the visible face. Vary
    // the lateral pull over the drum but keep neighbouring turns in order.
    const a = -tau * u + .16 * sin(tau * u) - .635;
    const pull = sin(PI * u / turns);
    const x = pitch * (u + turns / 2) + pull * (.047 * sin(a) + .014 * sin(u * 1.86));
    // Tuck the first end into the core below the near cheek.
    const r = i === 0 ? .212 : .265 + .011 * sin(2.47 * u) + .004 * sin(4 * a + u);
    const p = (dx: number, h: number) => new Vector3(x + pitch * dx, .7 + h * sin(a), .183 + h * cos(a));
    return [p(-.47, .218), p(-.341, r - .017), p(0, r), p(.337, r - .013), p(.47, .218)];
  });
  // Feather the reflected band across each turn. Its height wanders where
  // the cable has been pulled tighter or rubbed bright under the loose end.
  const shades = ['#a44222', '#db7139', '#c45b2f', '#853624'];
  const start = b.p.length;
  b.grid(coil, (_, j) => shades[j], () => id, { kind: KIND.PAINT });
  for (let i = start; i < b.p.length; i += 3) {
    const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2];
    const offset = y - .862 - .046 * sin(17 * x) - .013 * cos(28 * z);
    const light = Math.max(0, 1 - Math.abs(offset) * 6.7) ** 2;
    b.c[i] += light * .31;
    b.c[i + 1] += light * .182;
    b.c[i + 2] += light * .064;
  }

  // The loose last turn doubles back over earlier work and pulls clear
  // of the drum before the cable enters the crimp.
  const lead = nextId();
  b.tube([[.343, .593, .407], [.314, .487, .372], [.256, .405, .202],
    [.23, .478, -.014], [.219, .721, -.106], [.179, .939, -.005],
    [.11, 1.003, .182], [.11, .943, .369], [.188, .805, .474],
    [.235, .686, .527], [.201, .554, .563]],
    .035, copper, { id: lead, steps: 20, ...metal }, 5);
  b.beam([.225, .643, .536], [.201, .549, .563], .05, iron, { id: lead, ...metal }, 7);
  // Forged, heavier at the bend and hammered thin at the point.
  const bend = [
    [.207, .565, .023], [.19, .505, .028], [.151, .455, .032], [.101, .442, .033],
    [.055, .453, .03], [.031, .485, .025], [.03, .518, .02], [.041, .546, .013], [.066, .566, .002],
  ];
  const sections = bend.map(([x, y, r], i) => {
    const a = bend[Math.max(0, i - 1)], c = bend[Math.min(bend.length - 1, i + 1)];
    const normal = Math.atan2(c[1] - a[1], c[0] - a[0]) + PI / 2;
    return Array.from({ length: 6 }, (_, j) => {
      const t = j * tau / 5 + .23, side = r * cos(t);
      return new Vector3(x + side * cos(normal), y + side * sin(normal), .565 + r * sin(t));
    });
  });
  b.grid(sections, (_, j) => ['#c27b31', '#ffd477', '#ecaf45', '#9e5726', brass][j], () => lead, metal);
  patch(b, lead, brass, sections[sections.length - 1].slice(1));
}

function pressureGauge(b: Builder, close: boolean): void {
  const id = nextId();
  const n = close ? 18 : 7;
  const turn: Triple = [PI / 2, -.29, 0];
  const point = (x: number, y: number, z: number) =>
    new Vector3(-.253 + x * cos(.29) - z * sin(.29), 1.68 + y, -.12 + z * cos(.29) + x * sin(.29));
  const ring = (r: number, z: number) => Array.from({ length: n + 1 }, (_, j) => point(r * cos(tau * j / n), r * sin(tau * j / n), z));
  b.cyl(.037, .039, .254, brass, { pos: [-.253, 1.533, -.12], ...metal }, 4);
  // Rotate the case around world Y so its face reads from the belt side.
  b.cyl(.165, .151, .119, iron, { pos: [-.253, 1.68, -.12], rot: turn, order: 'YXZ', id, ...metal }, n);
  if (close) b.grid([ring(.17, .052), ring(.16, .083), ring(.14, .091), ring(.132, .066)],
    i => ['#a56a2a', '#ffd36d', '#784526'][i], () => id, metal);
  patch(b, id, '#f8e7b7', ring(.133, close ? .069 : .078).slice(1));
  if (!close) {
    patch(b, id, red, [point(-.103, -.028, .102), point(.033, -.027, .102), point(.023, .029, .102)]);
    return;
  }
  b.cyl(.068, .069, .061, iron, { id, pos: [-.253, 1.456, -.12], ...metal }, 6);
  for (let i = -6; i <= 6; i++) {
    const a = i * .383, r = i % 2 ? .1 : .087;
    const tick = (s: number, t: number) => point(s * sin(a) + t * cos(a), s * cos(a) - t * sin(a), .072);
    patch(b, id, i > 3 ? red : ink, [tick(r, -.005), tick(r, .005), tick(.121, .008), tick(.121, -.008)]);
  }
  patch(b, id, '#ba2818', [point(-.096, -.025, .076), point(.033, -.01, .076), point(.031, .021, .076)]);
  patch(b, id, '#fff6d8', [point(-.073, .051, .074), point(-.032, .079, .074),
    point(-.008, .083, .074), point(-.05, .036, .074)]);
  patch(b, id, ink, ring(.018, .079).slice(1).filter((_, i) => i % 3 === 0));
}

// Stepped flue and a rain hat held clear of its mouth by two straps.
function stack(b: Builder, close: boolean): void {
  const id = nextId();
  const ring = (h: number, r: number) => Array.from({ length: 11 }, (_, j) =>
    new Vector3(.344 + r * sin(tau * j / 10), h, -.215 + r * cos(tau * j / 10)));
  if (close) {
    const section = [
      ring(1.415, .123), ring(1.501, .125), ring(1.514, .084), ring(1.797, .079),
      ring(1.814, .103), ring(1.846, .105), ring(1.86, .078), ring(1.966, .081),
      ring(1.979, .103), ring(2.013, .106), ring(2.013, .073), ring(1.946, .059),
    ];
    const bands = [iron, steel, '#2d373d', '#b36533', '#884127', '#623625', '#3e484d', '#77402c', iron, steel, ink];
    b.grid(section, i => bands[i], () => id, metal);
    patch(b, id, '#17171d', ring(1.946, .059).slice(1));
    for (const s of sides) b.box(.021, .128, .035, iron, { id, pos: [.344 + .087 * s, 2.046, -.215], ...metal });
  } else {
    b.cyl(.081, .115, .685, ink, { id, pos: [.344, 1.755, -.215], ...metal }, 7);
  }
  b.cone(.17, .11, iron, { id, pos: [.344, 2.134, -.215], ...metal }, close ? 12 : 8);
}

function coolingBlock(b: Builder, close: boolean): void {
  const id = nextId();
  const green = '#30605b';
  b.box(1.135, .777, .34, green, { id, pos: [0, .661, -.335], ...metal });
  b.box(1.191, .134, .421, iron, { id, pos: [0, 1.034, -.335], ...metal });
  b.box(1.176, .088, .396, '#4a3932', { id, pos: [0, .31, -.338], ...metal });
  if (!close) return;
  // The oblique cooling slats show deep shadow under a worn leading edge.
  b.box(.868, .519, .046, ink, { id, pos: [0, .656, -.52], ...metal });
  for (let i = 0; i < 6; i++) {
    const y = .431 + i * .085;
    const row = (h: number, z: number) => sides.map(s => new Vector3(.429 * s, y + h, z));
    b.grid([row(.044, -.537), row(-.009, -.588), row(-.021, -.587), row(-.002, -.534)],
      k => ['#527975', '#9b9b79', '#243435'][k], () => id, metal);
  }
  for (const s of sides) {
    b.box(.065, .611, .074, '#426966', { id, pos: [s * .462, .66, -.532], ...metal });
    for (const y of [.419, .897]) {
      const rim = Array.from({ length: 6 }, (_, j) =>
        new Vector3(s * .462 + .026 * sin(j * tau / 6), y + .026 * cos(j * tau / 6), -.571));
      patch(b, id, brass, rim);
    }
    b.box(.03, .569, .264, iron, { id, pos: [.569 * s, .659, -.339], ...metal });
    for (let j = 0; j < 4; j++) {
      const y = .425 + j * .091;
      const fin = (h: number, x: number) => sides.map(t => new Vector3(s * x, y + h, -.34 + t * .107));
      b.grid([fin(.03, .581), fin(0, .619), fin(-.021, .581)], i => i ? ink : steel, () => id, metal);
    }
  }
}

// Timber outriggers sit on two buried piers. The footboard bolts to the
// exposed heads, a little below the deck and clear of the loose hook.
function footings(b: Builder, close: boolean): void {
  const bed = nextId(), oak = nextId();
  for (const s of sides) {
    const x = s * .55;
    b.box(.245, .865, 1.3, '#51493d', { id: bed, pos: [x, -.427, 0], kind: KIND.STONE });
    b.box(.243, .158, 1.407, '#855131', { id: oak, pos: [x, .079, .035], ...wood });
  }
  b.box(1.343, .081, .193, '#bb7944', { id: oak, pos: [0, .198, .67], ...wood });
  b.box(1.542, .12, 1.134, '#41494a', { id: bed, pos: [0, .214, 0], ...metal });
  if (!close) return;
  // Uneven pools of oil where the two pedestal castings meet the plate.
  for (const s of sides) {
    const stain = Array.from({ length: 11 }, (_, j) => {
      const a = j * tau / 11;
      const r = .862 + .097 * sin(5 * a + s);
      return new Vector3(s * .49 + .265 * r * cos(a), .276, .17 + .399 * r * sin(a));
    });
    patch(b, bed, '#252428', stain);
  }
  // A rolled lip on the sill, and compressed timber in shadow beneath it.
  b.box(1.563, .043, 1.149, '#655349', { id: bed, pos: [0, .177, 0], ...metal });
  for (const s of sides) {
    const x = s * .532;
    b.box(.21, .052, .235, '#6a3325', { id: bed, pos: [x, .296, .423], ...metal });
    b.cyl(.031, .039, .025, steel, { id: oak, pos: [x, .248, .686], ...metal }, 6);
    b.cyl(.029, .044, .031, steel, { id: bed, pos: [x + s * .075, .334, .497], ...metal }, 6);
  }
  const grain = (x: number, z: number, l: number, tone: string) =>
    patch(b, oak, tone, [new Vector3(x, .24, z), new Vector3(x + .4 * l, .24, z + .014),
      new Vector3(x + l, .24, z + .004), new Vector3(x + l * .37, .24, z - .005)]);
  grain(-.665, .623, .351, '#593121');
  grain(-.501, .723, .659, '#e9ac59');
  grain(.204, .669, .241, '#623426');
  grain(.296, .749, .375, '#72452e');
}

// Rust travels out from the straps and underside seam. Fit a broken wash
// to the faceted iron so each flake stays on its surface from either side.
function enamelWear(b: Builder, id: number, n: number): void {
  const facet = tau / n;
  // Width and colour change along each rivulet. Trace the runoff downhill
  // from the band, including the tiny amber highlight at the paint break.
  const p = (x: number, t: number) => {
    const r = .255 * cos(facet / 2) / cos(t - facet * (Math.floor(t / facet) + .5)) + .003;
    return new Vector3(x, 1.211 + r * sin(t), -.217 + r * cos(t));
  };
  const bleed = (side: number, t: number, tail: [number, number][]) => {
    const sign = cos(t) > 0 ? 1 : -1;
    const line = tail.map(([d, width]) => {
      const a = t - sign * d, edge = side * (.477 - width);
      return [p(side * .477, a), p(edge, a), p(edge - side * .007, a)];
    });
    b.grid(line, (i, j) => j ? '#c56c2a' : i % 4 === 1 ? '#823d22' : '#a34d26', () => id, { kind: KIND.PLAIN });
  };
  bleed(-1, .13, [[0, .017], [.09, .029], [.162, .018], [.238, .066], [.28, .079],
    [.335, .034], [.49, .048], [.56, .014], [.82, .008]]);
  bleed(1, .64, [[0, .008], [.185, .015], [.252, .054], [.327, .025], [.47, .039], [.54, .005]]);
  bleed(1, -.392, [[0, .006], [.064, .027], [.149, .095], [.19, .051], [.256, .003]]);
  bleed(-1, 2.92, [[0, .007], [.123, .064], [.154, .035], [.23, .041], [.41, .009]]);
  bleed(1, 3.15, [[0, .021], [.087, .06], [.14, .048], [.257, .09], [.35, .009]]);
  // A wrench scraped the underside of the jacket. A few smaller chips
  // catch light away from the main stain.
  const nick = (x: number, a: number, w: number, h: number) => {
    patch(b, id, '#8a4123', [p(x, a), p(x + w * .23, a - h), p(x + w, a + h * .18), p(x + w * .47, a + h * .55)]);
    patch(b, id, '#ffcb68', [p(x, a), p(x + w * .23, a - h - .028), p(x + w * .48, a - .64 * h)]);
  };
  nick(-.413, -.209, .062, .047);
  nick(-.36, -.185, .017, .029);
  nick(-.316, -.65, .145, .035);
  nick(-.226, -.68, .123, .019);
  nick(.357, .35, .055, .06);
  nick(.385, .229, .04, .043);
  nick(.323, -.53, .053, .014);
  nick(-.416, 3.072, .107, .049);
}

// Modulate// Modulate the existing washes at assembly time. Recesses gather soot,
// copper turns light at the crown and the iron darkens at each bearing.
function patina(b: Builder, start: number): void {
  for (let i = start; i < b.p.length; i += 3) {
    const x = b.p[i], y = b.p[i + 1], z = b.p[i + 2];
    const grain = sin(25 * y + 14 * z) * sin(19 * x - 7 * y);
    let shade = 1 + grain * .112;
    if (y < .34) shade *= .51 + .48 * Math.min(1, Math.max(0, z * 1.6));
    if (y > .31 && y < .98) {
      shade *= .64 + .45 * Math.min(1, Math.abs(x) + z + .24);
      if (Math.abs(x) < .39 && z > -.1 && z < .54) shade *= .87 + .47 * sin(5.1 * (y - .66));
    }
    if (y > .97 && y < 1.476) shade *= .62 + .77 * (y - .97) * 2;
    b.c[i] *= shade;
    b.c[i + 1] *= shade;
    b.c[i + 2] *= .18 + .82 * shade;
  }
}

// Two parallel shafts. The upper crank drives the front drum on a flat belt.
export function engine(b: Builder, state: NodeStage | boolean): void {
  const start = b.p.length;
  const close = typeof state === 'boolean';
  const n = close ? 16 : 8;
  const drum = (x: number, r: number, length: number, colour: string, id = nextId()) =>
    b.cyl(r, r, length, colour, { id, pos: [x, .7, .183], rot: axis, ...metal }, r < .16 ? (close ? 8 : 6) : n);
  footings(b, close);

  // The open supports leave the cable and its empty seat visible.
  for (const s of sides) {
    const x = .52 * s;
    for (const j of sides)
      b.plank([x, .275, .158 + .29 * j], [x, .706, .183], .132, .154, red, metal);
    drum(x, .152, .177, iron);
  }
  coolingBlock(b, close);
  // A barrel-shaped water jacket, banded to the cooling block.
  const jacket = nextId();
  b.cyl(.255, .255, 1.21, enamel, { id: jacket, pos: [0, 1.211, -.217], rot: axis, kind: KIND.PAINT }, n);
  for (const s of sides) {
    const x = s * .512;
    turned(b, jacket, 1.211, -.217, n, close ? [
      [x - .049, .241, '#6f4025'], [x - .037, .271, '#3a4647'],
      [x + .035, .271, '#ac915d'], [x + .048, .241, iron],
    ] : [[x - .044, .265, iron], [x + .044, .265, iron]]);
  }
  if (close) {
    enamelWear(b, jacket, n);
    // The front plaque follows the curve of the casting.
    const plate = (w: number, h: number, r: number, tone: string) => {
      const rim = Array.from({ length: 13 }, (_, i) => {
        const a = tau * i / 12, t = h * sin(a);
        return new Vector3(w * cos(a), 1.211 + r * sin(t), -.217 + r * cos(t));
      });
      patch(b, jacket, tone, [new Vector3(0, 1.211, r - .205), ...rim]);
    };
    plate(.237, .384, .264, '#ffd47b');
    plate(.211, .319, .27, '#284949');
    // A brass sunrise over three pines.
    patch(b, jacket, brass, Array.from({ length: 10 }, (_, j) =>
      new Vector3(.06 + .04 * cos(j * tau / 10), 1.225 + .04 * sin(j * tau / 10), .081)));
    for (const s of [-1, 0, 1]) b.cone(.039, s ? .066 : .108, '#f7e2a5', {
      pos: [s * .059 - .041, s ? 1.197 : 1.215, .085], scale: [1, 1, .21], id: jacket, ...metal,
    }, 4);
    b.cyl(.203, .218, .038, '#a4522b', { id: jacket, pos: [.62, 1.211, -.217], rot: axis, ...metal }, 14);
    b.cyl(.165, .165, .03, iron, { id: jacket, pos: [.647, 1.211, -.217], rot: axis, ...metal }, 12);
  } else {
    patch(b, jacket, '#254448', Array.from({ length: 8 }, (_, j) =>
      new Vector3(.205 * cos(tau * j / 8), 1.211 + .087 * sin(tau * j / 8), .064)));
    for (const x of [-.08, .014]) patch(b, jacket, '#ffe4ab', [
      new Vector3(x - .058, 1.169, .09), new Vector3(x + .048, 1.169, .09), new Vector3(x, 1.258, .09)]);
  }
  stack(b, close);
  if (close) {
    const feed = nextId();
    b.tube([[.653, 1.211, -.217], [.766, 1.208, -.217], [.781, 1.123, -.227],
      [.766, .91, -.33], [.719, .789, -.35], [.551, .773, -.354]],
      .036, copper, { id: feed, steps: 14, ...metal }, 7);
    for (const [x, y, z] of [[.686, 1.211, -.217], [.616, .79, -.354]]) {
      b.cyl(.075, .075, .083, brass, { id: feed, pos: [x, y, z], rot: axis, ...metal }, 6);
    }
    b.cyl(.064, .061, .091, steel, { id: feed, pos: [.641, .7, .183], rot: axis, ...metal }, 6);
    b.plank([.67, .665, .223], [.67, .956, -.035], .049, .071, ink, { id: feed, ...metal });
    b.cyl(.044, .057, .186, red, { id: feed, pos: [.764, .949, -.032], rot: axis, ...wood }, 7);
  }
  pressureGauge(b, close);

  // Open flywheel, with polished steel on the track and oxblood paint in the web.
  const wheel = nextId();
  turned(b, wheel, .7, .183, close ? 22 : 10, close ? [
    [-.799, .313, red], [-.799, .354, '#e98245'], [-.786, .372, steel],
    [-.649, .372, red], [-.649, .313, '#6d2c1e'], [-.799, .313, red],
  ] : [
    [-.799, .3, red], [-.799, .372, iron], [-.649, .372, red], [-.649, .3, ink], [-.799, .3, red],
  ]);
  for (let j = 0; j < 6; j++) {
    const a = j * PI / 3 + .23;
    const spoke = (r: number): Triple => [-.73, .7 + r * sin(a), .183 + r * cos(a)];
    b.plank(spoke(.067), spoke(.323), .074, .048, red, { id: wheel, ...metal });
  }
  drum(-.704, .104, .209, red, wheel);
  if (close) {
    drum(-.812, .091, .034, ink, wheel);
    drum(-.833, .077, .026, steel, wheel);
    b.cyl(.051, .051, .057, brass, { pos: [-.859, .7, .183], rot: axis, id: wheel, ...metal }, 6);
    drum(-.887, .024, .008, soot, wheel);
  }
  drive(b, close);
  // The axle passes through both bearing caps, even after the drum is removed.
  const axle = drum(0, .076, .906, '#61605a');
  const cartridge = () => {
    const id = nextId();
    if (close) {
      drum(0, .221, .808, '#733421', id);
      winding(b, id);
    } else {
      // Broad colour bands hold the winding together from across the water.
      const ribs: [number, number, string][] = Array.from({ length: 8 }, (_, i) =>
        [(i - 3.5) * .114, i % 2 ? .241 : .261, i % 2 ? '#ac4724' : '#e98139']);
      turned(b, id, .7, .183, n, ribs);
      b.beam([.245, .702, .399], [.185, .461, .564], .037, copper, { id, ...metal }, 4);
      b.beam([.185, .461, .564], [.056, .441, .562], .033, brass, { id, ...metal }, 3);
    }
    for (const s of sides) {
      if (close) {
        const x = s * .403;
        turned(b, id, .7, .183, 14, [
          [x - .023, .069, iron], [x - .023, .295, steel],
          [x - .034, .315, '#aaa383'], [x + .034, .315, steel],
          [x + .023, .295, iron], [x + .023, .069, steel],
        ]);
      } else drum(.408 * s, .308, .039, steel, id);
    }
  };
  if (!close) state.fresh(cartridge);
  else if (!state) cartridge();
  else {
    // Pulling the cartridge leaves the scored shaft and access cover.
    for (const s of sides) {
      drum(.428 * s, .094, .061, ink, axle);
      drum(.371 * s, .084, .071, '#8b5f37', axle);
      for (const y of [.504, .827]) {
        b.cyl(.025, .03, .035, steel, { id: axle, pos: [.298 * s, y, -.12], rot: [PI / 2, 0, 0], ...metal }, 6);
      }
    }
    b.box(.37, .028, .034, ink, { id: axle, pos: [-.016, .728, .253], ...metal });
    b.box(.683, .416, .044, '#253238', { id: axle, pos: [0, .664, -.148], ...metal });
    for (let i = 0; i < 4; i++)
      b.box(.453, .035, .062, iron, { id: axle, pos: [0, .518 + .098 * i, -.116], rot: [.35, 0, 0], ...metal });
  }
  patina(b, start);
}
