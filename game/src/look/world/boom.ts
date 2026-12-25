import * as THREE from 'three';
import { KIND } from '../b2/detail.js';
import { nextId } from '../b2/geo.js';
import type { Builder, Triple } from '../b2/geo.js';
import { seededRandom } from '../scatter.ts';
import { moved, PEN, turnY } from './kit.ts';

const UP = new THREE.Vector3(0, 1, 0);
const IRON = '#453738';
const OXIDE = '#985035';
const WOOD = ['#ad714a', '#c49764', '#85604d', '#b77e50', '#d4ac7a', '#916450', '#b9966c'];

// A split crown between a thicker butt and a narrower cut end. Some logs face upriver.
const CROWNS = [[1, .84], [.93, 1.18], [1.01, .93], [1.32, .87], [.82, 1.24], [1.03, .76], [1.27, 1.02]];

function taper(index: number, t: number): number {
  const ends = CROWNS[index];
  return ends ? ends[0] + (ends[1] - ends[0]) * t : 1;
}

/** Squared by hand, silvered along the crown and still dark where the bark stayed wet. */
function timber(builder: Builder, detail: boolean, a: Triple, b: Triple, index: number, radius = 0.4): void {
  const start = new THREE.Vector3(...a);
  const run = new THREE.Vector3(...b).sub(start);
  const length = run.length();
  const side = UP.clone().cross(run).normalize();
  const crown = run.clone().cross(side).normalize();
  const random = seededRandom(index + 423);
  const colour = WOOD[index % WOOD.length];
  const id = nextId();
  const bound = index < 7;
  // Vary the hewing across each trunk, keeping the existing collision outline.
  const breadth = [1, .95, .95, .945, .96, .99, .91, .99, .975, .844][index];
  if (!detail) {
    builder.beam(a, b, radius * taper(index, 0), colour, { kind: KIND.WOOD, r2: bound ? .36 * taper(index, 1) : radius }, 6);
    return;
  }
  const point = (t: number, height = 0, width = 0) => start.clone()
    .addScaledVector(run, t).addScaledVector(crown, height > 0 ? height * taper(index, t) : height).addScaledVector(side, width);

  // Ring positions include a bevel, two iron straps and a sliver of daylight at each joint.
  const cuts = bound ? [0, .023, .065, .074, .116, .126, .34, .62, .874, .884, .926, .935, .977, 1]
    : [0, .023, .23, .36, .66, .83, .977, 1];
  const count = 12;
  const rings = cuts.map((t, i) => Array.from({ length: count + 1 }, (_, j) => {
    const angle = (j % count) * Math.PI * 2 / count;
    const end = i === 0 || i === cuts.length - 1;
    const strap = bound && [3, 4, 9, 10].includes(i);
    const width = radius * (bound ? 1 - t * .1 : 1);
    const r = width * (end ? .955 : strap ? 1.045 : .97 + random() * .035);
    let x = t;
    if (bound && !t && index !== 0) x = .018;
    if (bound && t === 1) x = index === 6 ? 1.019 : .982;
    return point(x, Math.cos(angle) * r, Math.sin(angle) * r * breadth);
  }));
  for (const ring of rings) ring[count] = ring[0];
  const band = (i: number) => bound && (i === 3 || i === 9);
  builder.grid(rings, (i, j) => {
    if (band(i)) return j % 4 === 1 ? OXIDE : IRON;
    if (bound && [2, 4, 8, 10].includes(i)) return '#6e3f30';
    const arc = Math.min(j, count - j - 1);
    if (arc >= count * .31) return '#553e37';
    if (arc >= count * .21) return (j + i + index) % 4 === 0 ? '#966346' : '#71483a';
    if (arc === 0 && (i + index) % 4 !== 0) return '#d9b889';
    return colour;
  }, () => id, {
    kind: (i, j) => band(i) ? KIND.METAL : j >= count * .2 && j < count * .8 ? KIND.BARK : KIND.WOOD,
    tex: (i, j) => [cuts[i] * length, j / count * 2 * Math.PI * radius, 0, index + .17],
  });
  // Sawn ends have an off-centre heart, broken growth rings and a radial check.
  for (const outer of [rings[0], rings[rings.length - 1]]) {
    const end = outer === rings[0] ? 0 : 1;
    const centre = point(outer[0].clone().sub(start).dot(run) / run.lengthSq(), random() * .08 - .04, -.042);
    const pigment = ['#d9b47d', '#905836', '#c38058', '#8e4c30'];
    const grain = [0, .29, .4, .81, 1].map(t => outer.map(p => p.clone().lerp(centre, t)));
    builder.grid(end ? grain : grain.reverse(), i => pigment[end ? i : 3 - i], () => id, { kind: KIND.WOOD });
    const split = outer[(index + 2 + end * 7) % count].clone().lerp(centre, .037);
    const root = centre.clone().lerp(split, .14);
    builder.beam(root.toArray(), split.toArray(), .007, IRON, { id, r2: .018, kind: KIND.PLAIN }, 3);
  }
  // Long, tapered chips follow the splits in the bark. Use the timber's ink id for the raised wood.
  for (let chip = 0; chip < 11; chip++) {
    const t = .14 + random() * .53;
    const angle = (chip % 2 ? 1 : -1) * (.23 + random() * 1.34);
    const stroke = (x: number, w: number) => {
      const r = radius * (bound ? 1 - x * .1 : 1) * .99;
      return [angle - w, angle + w].map(theta => point(x, Math.cos(theta) * r, Math.sin(theta) * r * breadth));
    };
    const reach = .06 + random() * .2;
    builder.grid([stroke(t, .006), stroke(t + reach * .22, .028 + random() * .044), stroke(t + reach, .003)],
      () => chip % 3 ? '#65402e' : '#ecc28d', () => id, { kind: KIND.PLAIN });
  }
}

/** Alternate upright and flat links between the two forged eyes. */
function chain(builder: Builder, path: Triple[], twist = 0): void {
  for (let link = 0; link < path.length; link++) {
    const a = path[Math.max(0, link - 1)];
    const b = path[Math.min(path.length - 1, link + 1)];
    const yaw = Math.atan2(a[2] - b[2], b[0] - a[0]);
    const tip = Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2]));
    const roll = (link % 2 ? 1.44 : -.1) + twist * Math.sin(link * Math.PI / (path.length - 1));
    const orientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, tip, 'YZX'));
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...path[link]), orientation, new THREE.Vector3(1.36, 1, 1));
    builder.torus(.119, .036, link % 2 ? IRON : OXIDE, { matrix, kind: KIND.METAL }, 8, 4);
  }
}

/** The ground chain goes over the cut end before trailing across the gravel to the stake. */
function tether(builder: Builder, first: Triple): void {
  const path: Triple[] = [first, [-13.82, .882, 1.105], [-14.044, .802, 1.136], [-14.21, .628, 1.18],
    [-14.271, .398, 1.24], [-14.297, .268, 1.435]];
  for (let i = 1; i <= 9; i++) path.push([-14.297 - i * .028, .267 + i * .003, 1.435 + i * .219]);
  chain(builder, path);
}

function boomTimbers(builder: Builder, detail: boolean): void {
  const random = seededRandom(13);
  let at: Triple = [-14, .32, 1];
  let previous: Triple | undefined;
  // Distance out from the centre line, drop, and roll of each length of slack chain.
  const joins = [[0, 0, 0], [.17, .092, .47], [-.084, .045, -.26], [-.153, .115, -.68],
    [.086, .055, .78], [.014, .014, .08], [.203, .108, -.49], [0, 0, 0]];
  // Both distances keep the complete arc. The player can walk up to any one of the seven logs.
  for (let i = 0; i < 7; i++) {
    const angle = -.25 + i * .12 + (random() - .5) * .15;
    const next: Triple = [at[0] + Math.cos(angle) * 4.2, .3 + (i % 2) * .06, at[2] - Math.sin(angle) * 4.2];
    timber(builder, detail, at, next, i);
    const pin = (end: Triple, side: number): Triple => {
      const x = end[0] + Math.cos(angle) * .41 * side;
      const z = end[2] - Math.sin(angle) * .41 * side;
      const slack = joins[side === 1 ? i : i + 1][1];
      const rise = .16 + slack * .83;
      const top = end[1] + (side === 1 ? .4 : .37) * taper(i, side === 1 ? .096 : .904);
      const y = top + rise;
      if (detail) {
        builder.cyl(.074, .097, rise + .044, IRON, { pos: [x, top + rise * .5 - .034, z], kind: KIND.METAL }, 8);
      } else {
        // The simplified chain still has to meet the smaller, faceted far trunk.
        builder.box(.152, y - end[1], .186, OXIDE, { pos: [x, (y + end[1]) * .5, z], kind: KIND.METAL });
      }
      return [x, y, z];
    };
    const first = pin(at, 1);
    if (previous) {
      if (detail) {
        const [bow, slack, twist] = joins[i];
        const path: Triple[] = [];
        for (const t of [0, .25, .5, .75, 1]) {
          const link = new THREE.Vector3(...previous).lerp(new THREE.Vector3(...first), t);
          const weight = 4 * t * (1 - t);
          link.x += Math.sin(angle) * bow * weight;
          link.z += Math.cos(angle) * bow * weight;
          link.y -= slack * weight;
          path.push(link.toArray());
        }
        chain(builder, path, twist);
      } else {
        builder.beam(previous, first, .113, IRON, { kind: KIND.METAL }, 4);
      }
    } else if (detail) {
      tether(builder, first);
    } else {
      builder.tube([first, [-14.15, .74, 1.09], [-14.3, .27, 1.46], [-14.56, .29, 3.63]], .073, IRON, { steps: 6, kind: KIND.METAL }, 4);
    }
    previous = pin(next, -1);
    at = next;
  }
  if (previous && detail) builder.torus(.13, .043, OXIDE, { pos: previous, rot: [0, .41, 0], kind: KIND.METAL }, 8, 4);
  // Three strays on the gravel, one resting across the other and the main boom.
  timber(builder, detail, [-6, .36, 4.5], [-1.5, .4, 6.2], 7, .38);
  timber(builder, detail, [-3, 1.11, 7], [-4.5, .98, 2.8], 8, .36);
  timber(builder, detail, [-9.5, .41, 5.5], [-7, .41, 8.84], 9, .36);
}

const AXLE = 1.27;
const STEEL = '#435258';
const BRASS = '#d0964c';

/** Cast bearings stand proud of the drum. The wooden sleepers sit in the old wheel ruts. */
function bearing(builder: Builder, detail: boolean, sign: number): void {
  const z = 4.6 + .695 * sign;
  const metal = { kind: KIND.METAL };
  const wood = { kind: KIND.WOOD };
  for (const side of [-1, 1]) {
    // The short leg on the lakeside clears the winch housing.
    const x = 4 + (sign < 0 && side > 0 ? .316 : .66) * side;
    const foot: Triple = [x, .27, z];
    builder.beam(foot, [4 + .102 * side, AXLE, z], .108, STEEL, { ...metal, r2: .088 }, 6);
    if (!detail) continue;
    builder.box(.36, .125, .29, IRON, { pos: foot, ...metal });
    builder.beam([x, .326, z], [x, .36, z], .096, STEEL, metal, 6);
  }
  builder.box(1.62, .213, .34, '#8e5a36', { ...wood, pos: [4, .176, z] });
  builder.beam([4, AXLE, z - .086], [4, AXLE, z + .086], .248, STEEL, metal, detail ? 18 : 8);
  if (!detail) return;
  builder.box(.552, .099, .218, '#5b6563', { pos: [4, AXLE - .126, z], ...metal });
  builder.beam([4, AXLE, z], [4, AXLE, z + sign * .118], .169, BRASS, metal, 16);
  builder.beam([4, AXLE, z + sign * .115], [4, AXLE, z + sign * .158], .109, IRON, metal, 12);
  builder.beam([3.982, AXLE + .231, z], [3.982, AXLE + .284, z], .048, BRASS, metal, 6);
  for (const side of [-1, 1]) builder.cyl(.032, .035, .139, OXIDE, { pos: [4 + side * .229, AXLE - .126, z], ...metal }, 6);
}

/** Continuous rolled rim on the two outer cheeks, with a narrow line of bright, worn metal. */
function cheek(builder: Builder, detail: boolean, sign: number): void {
  const z = 4.6 + .47 * sign;
  builder.cyl(.878, .878, .122, '#ba8552', {
    pos: [4, AXLE, z], rot: [Math.PI / 2, sign * .23, 0], kind: KIND.WOOD,
  }, detail ? 32 : 12);
  if (!detail) return;
  const id = nextId();
  const profile = [[.85, -.062], [.9, -.062], [.92, -.042], [.92, .042], [.898, .069], [.864, .077], [.812, .077], [.806, .06]];
  const rings = profile.map(([r, depth]) => Array.from({ length: 33 }, (_, i) => {
    const angle = sign * i * Math.PI / 16;
    return new THREE.Vector3(4 + Math.cos(angle) * r, AXLE + Math.sin(angle) * r, z + depth * sign);
  }));
  builder.grid(rings.reverse(), (i, j) => {
    if (i === 1) return j % 11 < 3 ? '#86422d' : OXIDE;
    if (i === 2) return '#d1a16c';
    return i === 3 ? '#69544a' : IRON;
  }, () => id, { kind: KIND.METAL });
  // The boom crew's pine brand. Burn the strokes into the plank above the bearing.
  const stamp = (u: number, v: number): Triple =>
    [4 + sign * (u - .357 - .22 * v), AXLE + .316 + v + .22 * u, z + sign * .063];
  builder.beam(stamp(0, -.105), stamp(0, .113), .014, '#55311e', PEN, 4);
  for (const direction of [-1, 1]) {
    for (const y of [.106, .043, -.016]) {
      builder.beam(stamp(0, y), stamp(direction * (.082 - y * .22), y - .063), .014, '#653920', { ...PEN, r2: .008 }, 4);
    }
  }
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4 + .15;
    const x = 4 + Math.cos(angle) * .646;
    const y = AXLE + Math.sin(angle) * .646;
    builder.cyl(.064, .064, .032, IRON, { pos: [x, y, z + sign * .069], rot: [Math.PI / 2, angle, 0], kind: KIND.METAL }, 8);
    builder.cyl(.038, .038, .028, '#bf854c', { pos: [x, y, z + sign * .092], rot: [Math.PI / 2, angle, 0], kind: KIND.METAL }, 6);
  }
}

/** Steel winding between wooden cheeks. The winch and cache flank this drum in the rules. */
function reel(builder: Builder, detail: boolean): void {
  const metal = { kind: KIND.METAL };
  for (const sign of [-1, 1]) {
    cheek(builder, detail, sign);
    bearing(builder, detail, sign);
  }
  builder.beam([4, AXLE, 3.86], [4, AXLE, 5.36], .122, IRON, metal, detail ? 12 : 6);
  if (!detail) {
    builder.cyl(.671, .671, .83, OXIDE, { ...metal, pos: [4, AXLE, 4.6], rot: [Math.PI / 2, 0, 0] }, 12);
    return;
  }
  // Model just the exposed outer windings. The cheeks cover both ends.
  const grooves = Array.from({ length: 17 }, (_, i) => Array.from({ length: 21 }, (_, j) => {
    const angle = j * Math.PI / 10;
    const r = i % 2 === 0 ? .639 : .687;
    return new THREE.Vector3(4 + r * Math.cos(angle), AXLE + r * Math.sin(angle), 5.011 - i * .0514);
  }));
  const winding = nextId();
  builder.grid(grooves, i => i % 2 ? '#8a4432' : '#ba7853', () => winding, metal);
  // Cranked up clear of the ground cover, with a bevelled brass end and a turned ash grip.
  const arm: Triple = [4.725, AXLE + .419, 5.395];
  builder.beam([4, AXLE, arm[2]], arm, .081, '#83442f', { ...metal, r2: .06 }, 8);
  for (const [x, y] of [[4, AXLE], arm]) {
    builder.beam([x, y, 5.37], [x, y, 5.434], .112, IRON, metal, 12);
    builder.beam([x, y, 5.433], [x, y, 5.448], .067, BRASS, metal, 8);
  }
  builder.beam(arm, [arm[0], arm[1], 5.836], .056, BRASS, metal, 10);
  builder.beam([arm[0], arm[1], 5.553], [arm[0], arm[1], 5.79], .074, '#b45634', { kind: KIND.WOOD, r2: .093 }, 12);
  builder.beam([arm[0], arm[1], 5.789], [arm[0], arm[1], 5.814], .097, BRASS, metal, 10);
}

/** The lifting frame stands between the reel cheeks, clear of both the crank and the wound cable. */
function headframe(builder: Builder, detail: boolean): void {
  const wood = { kind: KIND.WOOD };
  const metal = { kind: KIND.METAL };
  for (const side of [-1, 1]) {
    const x = 4 + side * .85;
    builder.box(.245, .224, 1.203, '#815337', { ...wood, pos: [x, .179, 4.6] });
    builder.box(.207, 3.894, .263, side === 1 ? '#ae7644' : '#97603d', { ...wood, pos: [x, 2.206, 4.6] });
    builder.box(.235, .335, .296, STEEL, { ...metal, pos: [x, .448, 4.6] });
    for (const face of [-1, 1]) {
      builder.plank([x, 3.302, 4.6 + face * .168], [4 + side * .28, 3.98, 4.6 + face * .168], .124, .083,
        '#754932', wood);
      if (!detail) continue;
      for (const y of [.467, 3.376, 3.976]) {
        const z = 4.6 + face * (y < 1 ? .147 : .206);
        builder.beam([x, y, z - .01 * face], [x, y, z + .027 * face], .042, BRASS, metal, 6);
      }
    }
    if (!detail) continue;
    for (const y of [2.464, 2.571, 3.248]) {
      builder.box(.218, .068, .278, y === 2.571 ? '#c77948' : IRON, { ...metal, pos: [x, y, 4.6] });
    }
    builder.box(.228, .17, .29, '#a2402f', { ...wood, pos: [x, 4.084, 4.6] });
  }
  builder.box(2.52, .231, .212, '#805037', { ...wood, pos: [4, 3.954, 4.6] });
  builder.box(2.684, .086, .403, '#ab422d', { kind: KIND.PAINT, pos: [3.976, 4.096, 4.6] });
  if (detail) {
    // Small, unequal chips in the red cap expose silvered pine along the lower edge.
    const random = seededRandom(621);
    for (const face of [-1, 1]) {
      for (let chip = 0; chip < 9; chip++) {
        const x = 2.702 + random() * 2.385;
        const y = 4.069 + random() * .041;
        builder.beam([x, y, 4.6 + face * .201], [x + .052 + random() * .18, y - .004, 4.6 + face * .201],
          .007 + random() * .009, chip % 2 ? '#722f24' : '#d39772', { ...PEN, r2: .001 }, 3);
      }
    }
  }
  // A sheave hung under the timber cap, with the returning fall hanging free.
  const hub = 3.52;
  builder.cyl(.259, .259, .137, IRON, { ...metal, pos: [4, hub, 4.6], rot: [Math.PI / 2, 0, 0] }, detail ? 20 : 8);
  for (const face of [-1, 1]) {
    const z = 4.6 + face * .124;
    builder.box(.146, .541, .082, STEEL, { ...metal, pos: [4, 3.733, z] });
    if (!detail) continue;
    builder.cyl(.285, .285, .033, OXIDE, { ...metal, pos: [4, hub, 4.6 + .079 * face], rot: [Math.PI / 2, 0, 0] }, 20);
    builder.beam([4, hub, z], [4, hub, z + face * .078], .096, BRASS, metal, 10);
  }
  const line: Triple[] = [[4.659, 1.418, 4.652], [4.28, 3.552, 4.6], [4.176, 3.74, 4.6], [4, 3.81, 4.6],
    [3.81, 3.733, 4.6], [3.717, 3.52, 4.6], [3.717, 2.934, 4.6]];
  builder.tube(line, .031, IRON, { ...metal, steps: detail ? 20 : 10 }, 5);
  builder.cyl(.071, .117, .219, '#ab442e', { ...metal, pos: [3.717, 2.956, 4.6] }, 8);
  builder.tube([[3.717, 2.907, 4.6], [3.72, 2.773, 4.6], [3.616, 2.65, 4.585], [3.654, 2.519, 4.578],
    [3.816, 2.515, 4.619], [3.885, 2.65, 4.636]], .046, STEEL, { ...metal, steps: detail ? 14 : 8 }, 6);
  if (!detail) return;
  builder.beam([3.885, 2.65, 4.636], [3.864, 2.708, 4.628], .046, STEEL, { ...metal, r2: .006 }, 6);
  // The tin sits on a sleeper so the axle can turn.
  const tin = (r: number, h: number, y: number, tone: string) =>
    builder.cyl(r, r, h, tone, { ...metal, pos: [3.784, y, 3.899] }, 10);
  tin(.109, .26, .412, '#b43724');
  tin(.114, .084, .42, '#edd0a2');
  tin(.117, .026, .293, IRON);
  tin(.117, .026, .55, '#c79c72');
  tin(.106, .01, .562, '#483432');
}

/** Red and cream paint on the old marker stakes catches the eye from the canoe. */
function marker(builder: Builder, detail: boolean, x: number, z: number, height: number): void {
  const pole = (y: number): Triple => [x + .1 * (y + .3) / height, y, z + .045];
  builder.beam(pole(-.3), pole(height), .12, '#704631', { r2: .106, kind: KIND.BARK }, 7);
  builder.beam(pole(height - .61), pole(height + .01), .119, '#a9402c', { kind: KIND.PAINT }, 7);
  builder.beam(pole(height - .44), pole(height - .25), .122, '#f6dba5', { kind: KIND.PAINT }, 7);
  if (!detail) return;
  builder.beam(pole(height), pole(height + .024), .096, '#d6a167', { kind: KIND.WOOD }, 7);
  for (const y of [.33, .394, .454]) {
    builder.torus(.119, .025, y === .394 ? OXIDE : IRON, { pos: pole(y), rot: [Math.PI / 2, 0, .06], kind: KIND.METAL }, 8, 4);
  }
}

export function boomLogs(builder: Builder, detail: boolean): void {
  boomTimbers(builder, detail);
  // The axle leans into the bank so the handle clears the machine.
  const tilt = turnY(-.064, 4, 0, 4.6).multiply(new THREE.Matrix4().makeTranslation(-4, 0, -4.6));
  moved(builder, tilt, () => {
    reel(builder, detail);
    headframe(builder, detail);
  });
  marker(builder, detail, -14.6, 3.6, 1.65);
  marker(builder, detail, 9, -1.2, 2.21);
}
