/** Standing great blues on the flooded bank. Local forward is -Z. */
import { Color, BufferAttribute, type InstancedMesh, Matrix4, Euler, Vector3, Sphere, type Frustum, type Vector4 } from 'three';
import { ISLANDS } from '../../data/index.ts';
import { dressingAnchors, terrainHeight, waveHeight, waterRoughnessAt } from '../../sim/index.ts';
import { within } from './distance.ts';
import { KIND } from '../b2/detail.js';
import { nextId, Builder, type Triple } from '../b2/geo.js';

type Section = [z: number, y: number, width: number, height: number, x?: number];
const ink = '#242437';
const storm = '#3d4963';
const mantle = '#778ca4';
const paper = '#f4edd6';

// Leg positions are shared with the refracted strokes in the water.
// Alternate the leading leg so both feet read in three-quarter views.
function stance(index: number) {
  const lead = index === 1 ? 1 : -1;
  const step = [.061, .115, .089, .136][index % 4];
  return [
    { x: -.056 * lead, hock: .086 + step * .34, foot: .011 + step, height: .303, thigh: -.02 },
    { x: .056 * lead, hock: index === 1 ? -.036 : -.009,
      foot: index === 1 ? -.168 : -.036 - step * .67, height: .267, thigh: -.048 },
  ];
}

function shallows() {
  const birds = ISLANDS.filter(island => island.landmarks.some(l => l.kind === 'reed_bed'))
    .flatMap(dressingAnchors).filter(anchor => anchor.kind === 'heron');
  return birds.map((bird, index) => {
    const { x, z, yaw } = bird;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    return {
      bounds: new Sphere(new Vector3(x, 0, z), .8),
      shins: stance(index).map(leg => {
        const u = x + cos * leg.x + sin * leg.foot;
        const v = z - sin * leg.x + cos * leg.foot;
        const slope = (leg.hock - leg.foot) / leg.height;
        const dx = sin * slope, dz = cos * slope;
        // On the sloping bank the bed below the surface crossing can be
        // several centimetres away from the mud under the actual foot.
        let bed = terrainHeight(u, v);
        for (let i = 0; i < 4; i++) bed = terrainHeight(u + bed * dx, v + bed * dz);
        return { u, v, dx, dz, height: leg.height, bed };
      }),
    };
  });
}
let shoal: ReturnType<typeof shallows> | undefined;

/** Spend only unused water slots, a pair at a time. Intersect the sloping
 * shin with the wave, then trace its submerged continuation to the bed. */
export function waderContacts(rings: Vector4[], wet: Vector4[], start: number, eye: Vector3,
  frustum: Frustum, time: number, storm: number): number {
  shoal ??= shallows();
  for (const { bounds, shins } of shoal) {
    if (start + 2 > Math.min(rings.length, wet.length)) break;
    if (bounds.center.distanceToSquared(eye) > 36 * 36 || !frustum.intersectsSphere(bounds)) continue;
    for (const { u, v, dx, dz, bed, height } of shins) {
      const rough = waterRoughnessAt(u, v, storm);
      let y = waveHeight(u, v, time, rough);
      y = waveHeight(u + y * dx, v + y * dz, time, rough);
      if (y <= bed || y > height) continue;
      rings[start].set(u + y * dx, v + y * dz, 0, .035);
      wet[start++].set(u + bed * dx, v + bed * dz, y - bed, .013);
    }
  }
  return start;
}

// The third bird watches the channel at full height. One peers down
// into the water and two look away with the neck held at half stretch.
const poses = [
  { height: .91, reach: -.045, turn: .34, pitch: -.265 },
  { height: .64, reach: -.245, turn: -.11, pitch: -.47 },
  { height: 1, reach: 0, turn: -.04, pitch: 0 },
  { height: .79, reach: .047, turn: .56, pitch: .085 },
];

export function heron(b: Builder, index: number, close = false): void {
  const pose = poses[index % poses.length];
  const mount = b.root;
  b.kind = KIND.PLAIN;
  const body = nextId();
  // Vertical sections from breast to tail. The paint wraps over the ridge
  // and down either side in bands, light above and cool beneath.
  const loft = (rows: Section[], bands: string[], id = body) => {
    const n = bands.length * 2;
    b.grid(rows.map(([z, y, w, h, x = 0]) => Array.from({ length: n + 1 }, (_, i) => {
      const a = Math.PI * 2 * i / n;
      return new Vector3(x + w * Math.sin(a), y + h * Math.cos(a), z);
    })), (_, j) => bands[Math.min(j, n - 1 - j)], () => id);
  };
  // The gullet is deep at the breast, thin above the double bend and
  // flared again where the jaw meets it. Bands follow the length of the neck.
  const neck: Section[] = [
    [-.157, .612, .056, .076], [-.205, .694, .1, .128],
    [-.224, .787, .102, .129], [-.248, .860, .085, .111],
    [-.281, .927, .071, .088], [-.31, .99, .056, .069],
    [-.303, 1.034, .047, .064], [-.272, 1.081, .042, .061],
    [-.225, 1.136, .04, .060], [-.197, 1.182, .039, .055],
    [-.196, 1.222, .039, .05], [-.215, 1.262, .036, .048],
    [-.239, 1.287, .028, .05], [-.273, 1.322, .021, .044],
  ];
  for (const row of neck) {
    const f = Math.max(0, (row[1] - .90) / .422);
    row[1] += (pose.height - 1) * .422 * f;
    row[0] += pose.reach * f;
    if (index === 1) row[0] += .041 * Math.sin(Math.PI * f * 2);
    row[2] *= 1 + (.14 * (1 - pose.height));
  }
  const pivot = neck[neck.length - 1];
  const skull = new Matrix4().makeRotationFromEuler(new Euler(pose.pitch, pose.turn, 0, 'YXZ'))
    .setPosition(0, pivot[1], pivot[0]).multiply(new Matrix4().makeTranslation(0, -1.322, .273));
  const turnHead = () => { b.root = mount ? mount.clone().multiply(skull) : skull; };

  // Turn the cross-sections from the upright neck through the cheek
  // into the bill. The nape and chin now share a single, unbroken skin.
  const cheek = [
    // chin Z and Y, crown Z and Y, half width
    [-.277, 1.273, -.186, 1.29, .039],
    [-.302, 1.275, -.201, 1.321, .044],
    [-.326, 1.28, -.214, 1.354, .05],
    [-.347, 1.286, -.235, 1.378, .052],
    [-.37, 1.295, -.291, 1.38, .047],
    [-.387, 1.302, -.332, 1.367, .035],
    [-.396, 1.306, -.374, 1.336, .022],
    [-.398, 1.309, -.397, 1.318, .008],
  ];
  const faceRing = (index: number, sides: number) => {
    const [z, y, back, top, radius] = cheek[index];
    return Array.from({ length: sides + 1 }, (_, j) => {
      const a = Math.PI * 2 * j / sides;
      const f = .5 + .5 * Math.cos(a);
      return new Vector3(radius * Math.sin(a), top + (y - top) * f, back + (z - back) * f).applyMatrix4(skull);
    });
  };

  const paintThroat = (washStart: number, curve: Section[]) => {
    // Warm umber along the nape diffuses into the pearl of the throat.
    // Local texture coordinates stay with the pose when the bird turns.
    const umber = new Color('#967c69'), pearl = new Color('#eee5ce');
    const cool = new Color('#b9c2c8'), ivory = new Color('#f2ead6');
    const wash = new Color(), base = new Color();
    const rings = new Map(curve.map(row => [row[1], row]));
    for (let i = washStart; i < b.c.length; i += 3) {
      const t = i / 3 * 4;
      const y = b.t[t + 1];
      const section = rings.get(y);
      if (!section) continue;
      const front = (section[0] - b.t[t + 2]) / section[3];
      const drift = .09 * Math.sin(29 * y + 4 * front) + .04 * Math.sin(55 * y);
      wash.lerpColors(umber, pearl, .52 + .41 * front + drift);
      wash.lerp(cool, .32 * Math.exp(-48 * (y - 1.13) ** 2));
      const cheekLight = Math.max(0, 1 - (neck[11][1] - y) / .099);
      wash.lerp(base.fromArray(b.c, i), .22);
      wash.lerp(ivory, cheekLight * cheekLight * (.88 + .12 * front));
      wash.toArray(b.c, i);
    }
  };
  if (!close) {
    // Same contour and hunting posture from across the channel. Collapse
    // the wing stacks and neck streaks, keeping the eye and shoulder.
    b.kind = KIND.SKIN;
    loft([
      [-.285, .766, .039, .061], [-.153, .763, .163, .139],
      [.026, .734, .194, .167], [.211, .695, .158, .124],
      [.357, .661, .089, .066], [.483, .595, .018, .021],
    ], ['#a2b6c8', '#66809f', storm]);
    for (const { x, hock, foot, height, thigh } of stance(index)) {
      // A single bent shin leaves room for the eye and bill marks
      // within the distant flock allowance.
      const ring = (y: number, z: number, r: number) => [
        new Vector3(x, y, z - r), new Vector3(x + r, y, z + .75 * r),
        new Vector3(x - r, y, z + .75 * r), new Vector3(x, y, z - r),
      ];
      b.grid([ring(-.46, foot - .46 * (hock - foot) / height, .014),
        ring(height, hock, .016), ring(.63, thigh, .023)],
      i => i ? '#87573a' : '#63543f', () => body, { kind: KIND.SNAG, axis: 1 });
    }
    for (const s of [-1, 1]) {
      b.grid([
        [new Vector3(s * .141, .692, .185), new Vector3(s * .139, .681, .185)],
        [new Vector3(s * .137, .686, .291), new Vector3(s * .114, .587, .28)],
        [new Vector3(s * .024, .564, .53), new Vector3(s * .024, .558, .53)],
      ], () => '#243551', () => body);
      b.grid([
        [new Vector3(s * .119, .852, -.097), new Vector3(s * .118, .846, -.101)],
        [new Vector3(s * .145, .861, .021), new Vector3(s * .189, .805, .046)],
        [new Vector3(s * .147, .732, .268), new Vector3(s * .148, .728, .268)],
      ], () => '#adc0cc', () => body);
      b.grid([
        [new Vector3(s * .118, .785, -.207), new Vector3(s * .114, .78, -.207)],
        [new Vector3(s * .153, .832, -.137), new Vector3(s * .163, .786, -.137)],
        [new Vector3(s * .184, .773, -.058), new Vector3(s * .184, .77, -.058)],
      ], () => '#bf7956', () => body);
      // Keep the dark wrist and the long flash of blue readable
      // when there are too few triangles for individual feathers.
      b.grid([
        [new Vector3(s * .125, .791, -.198), new Vector3(s * .124, .785, -.2)],
        [new Vector3(s * .15, .796, -.148), new Vector3(s * .17, .682, -.069)],
        [new Vector3(s * .174, .787, -.064), new Vector3(s * .179, .708, .084)],
        [new Vector3(s * .172, .758, .125), new Vector3(s * .138, .694, .238)],
        [new Vector3(s * .089, .664, .385), new Vector3(s * .088, .661, .386)],
      ], i => i === 0 ? '#313952' : i === 1 ? '#7392ab' : '#7893ac', () => body);
    }
    // Keep the full S at distance. Four sides through each station
    // cost less than dropping alternate bends from a rounder section.
    const simplified = neck.slice(0, 12);
    const outline = simplified.map(([z, y, w, h]) => [
      new Vector3(0, y, z - h), new Vector3(w, y, z), new Vector3(0, y, z + h),
      new Vector3(-w, y, z), new Vector3(0, y, z - h),
    ]);
    // At four sides, distribute the turn through the last two rows
    // so no single cross-section takes the full twist at the cheek.
    const jaw = faceRing(0, 4);
    for (let j = 0; j < jaw.length; j++) {
      const next = outline[10][j].clone().lerp(jaw[j], .62);
      outline[11][j].x += (next.x - outline[11][j].x) * .8;
      outline[11][j].z += (next.z - outline[11][j].z) * .8;
    }
    outline.push(jaw);
    for (const k of [2, 3, 5, 7]) outline.push(faceRing(k, 4));
    const neckStart = b.c.length;
    b.grid(outline, (i, j) => i >= 11 ? paper : j === 0 || j === 3 ? '#dfd1ba' : '#af9c8c', () => body);
    paintThroat(neckStart, simplified);
    turnHead();
    loft([[-.632, 1.286, .001, .001], [-.367, 1.31, .032, .027]], ['#e38b26', '#ffd164']);
    loft([[-.347, 1.346, .044, .006], [-.226, 1.348, .064, .033], [.021, 1.24, .001, .001]], [ink, ink]);
    for (const s of [-1, 1]) {
      const spot = (z: number, y: number, depth = 0) => new Vector3(s * (.05 + .26 * z + depth), 1.332 + y, -.324 + z);
      b.grid([-.016, -.008, .008, .016].map(z => {
        const h = Math.abs(z) > .01 ? .006 : .015;
        return [spot(z, h), spot(z, -h)];
      }), () => '#f8b93b', () => body);
      b.grid([-.008, 0, .008].map(z => {
        const h = z ? .004 : .009;
        return [spot(z, h, .0015), spot(z, -h, .0015)];
      }), () => ink, () => body);
      b.grid([
        [new Vector3(s * .001, 1.286, -.63), new Vector3(s * .001, 1.285, -.63)],
        [new Vector3(s * .033, 1.308, -.367), new Vector3(s * .033, 1.303, -.367)],
      ], () => ink, () => body);
    }
    b.root = mount;
    return;
  }

  loft([
    [-.294, .777, .006, .012], [-.272, .768, .07, .087],
    [-.193, .754, .113, .145], [-.09, .74, .139, .171],
    [.018, .725, .139, .168], [.15, .707, .118, .139],
    [.266, .685, .085, .094], [.353, .662, .048, .044], [.39, .648, .012, .004],
  ], [mantle, '#a4afb5', '#c6c5c2', '#928e90']);

  shoal ??= shallows();
  for (const [i, { x, hock, foot, height, thigh }] of stance(index).entries()) {
    const mud = shoal[index].shins[i].bed - .005;
    // The bird bears weight over one foot. The free leg reaches forward
    // from its hock, which like the heel of a person points backwards.
    const leg = nextId();
    const point = (y: number, z: number, radius: number) => Array.from({ length: 7 }, (_, j) => {
      const a = Math.PI * j / 3;
      return new Vector3(x + radius * Math.sin(a), y, z - radius * Math.cos(a));
    });
    // Borrow the submerged trunk's wet edge for the shins. The moving
    // surface leaves a stain here and no bright hull-foam outline.
    b.grid([
      point(mud, foot + mud * (hock - foot) / height, .012), point(0, foot, .011),
      point(height, hock, .014), point(height + .017, hock + .004, .018),
      point(height + .031, hock + .002, .018), point(height + .041, hock, .015),
      point(.543, thigh, .019), point(.61, -.081, .025),
    ], (i, j) => i === 2 ? '#64432f' : i === 3 ? '#886343' :
      j === 0 || j === 5 ? '#a68b61' : j === 1 || j === 4 ? '#6e6449' : '#403c39', () => leg, { kind: KIND.SNAG, axis: 1 });
    // The warm feathering breaks at different heights above the hock.
    // Feather tips follow the shin and gradually widen into the flank.
    const down = (y: number, r: number) => {
      const f = Math.max(0, (.543 - y) / (.502 - height));
      return point(y, thigh + (hock - thigh) * f, r).map((p, i) => {
        p.y += (.59 - y) * (.12 * Math.sin(2.9 * (i % 6) + x * 30) + .13 * Math.cos(i * Math.PI / 3));
        return p;
      });
    };
    b.grid([
      down(.483, .016), down(.503, .024), down(.529, .031),
      down(.564, .039), down(.62, .05),
    ], (i, j) => i === 0 ? '#684635' : i === 1 ? '#914933' : i === 2 ?
      (j < 2 || j === 5 ? '#baa177' : '#945540') : '#aa9681', () => body);
  }

  // A folded feather, painted in two strokes on either side of its
  // shaft. Each arrow tapers right down to the paper at both ends.
  const plume = (s: number, from: Triple, mid: Triple, tip: Triple, width: number,
    light: string, shade: string, id: number, tilt = 0) => {
    const row = ([x, y, z]: Triple, r: number) => [s, 0, -s].map(j =>
      new Vector3((x + j * tilt * r - Math.abs(j) * r * .21) * s, y + j * r, z));
    const bend: Triple = [
      mid[0] * .5 + tip[0] * .5 + .004, mid[1] * .5 + tip[1] * .5 + .007, mid[2] * .5 + tip[2] * .5,
    ];
    b.grid([row(from, .001), row(mid, width), row(bend, width * .71), row(tip, .0005)],
      (_, j) => j === (s > 0 ? 0 : 1) ? light : shade, () => id);
  };

  // The dark flight feathers meet over the tail. A second, shorter
  // sweep forms the arch from each shoulder down to the folded wrist.
  const wing = nextId();
  b.kind = KIND.SKIN;
  const wingStart = b.c.length;
  for (const s of [-1, 1]) {
    loft([
      [-.10, .726, .04, .055, .08 * s], [.004, .70, .054, .096, .091 * s],
      [.16, .681, .056, .085, .079 * s], [.296, .655, .052, .071, .054 * s],
      [.398, .618, .034, .047, .042 * s], [.49, .591, .012, .023, .029 * s],
      [.531, .571, .002, .002, .011 * s],
    ], [storm, ink], wing);
    loft([
      [-.21, .784, .014, .029, .095 * s], [-.166, .769, .04, .084, .105 * s],
      [-.078, .76, .06, .129, .105 * s], [.039, .752, .064, .135, .107 * s],
      [.158, .735, .061, .119, .093 * s], [.275, .707, .05, .081, .078 * s],
      [.368, .683, .024, .039, .068 * s], [.417, .654, .005, .006, .052 * s],
    ], ['#acbdc8', mantle, '#607897', storm], wing);

    // Primaries break up the dark trailing edge in a shallow fan.
    for (let k = 0; k < 3; k++) {
      plume(s, [.105, .674, .124], [.084 + .013 * k, .594 + .023 * k, .26],
        [.034 + .021 * k, .541 + .022 * k, .55 - .028 * k], .019, storm, ink, wing, .25);
    }

    // The outer secondaries pass over the dark primaries. Bring them
    // round the flank in staggered arcs, then into a few pale tertials.
    plume(s, [.129, .708, -.034], [.141, .644, .103], [.081, .591, .345], .023, '#526984', '#344461', wing, .69);
    plume(s, [.124, .733, -.103], [.165, .69, .079], [.109, .609, .378], .031, '#6984a1', '#425675', wing, .41);
    plume(s, [.135, .76, -.128], [.174, .728, .069], [.098, .629, .414], .03, '#7795ac', '#4a6486', wing, .19);
    plume(s, [.124, .781, -.124], [.177, .767, .037], [.092, .653, .45], .033, '#8fa5bb', '#627e9c', wing);
    plume(s, [.142, .814, -.098], [.167, .811, .083], [.103, .696, .388], .029, '#a5bac6', '#6a87a1', wing, -.36);
    plume(s, [.132, .836, -.112], [.16, .84, .067], [.12, .744, .31], .021, '#b4bfcb', '#768eab', wing, -.49);

    // A few silver scapulars overhang the blue wing, picking up light
    // where they curve away from its shaded side.
    plume(s, [.07, .875, -.136], [.094, .886, .02],
      [.085, .72, .381], .012, '#c3c9cc', '#7e94a8', wing, -.92);
    plume(s, [.084, .874, -.126], [.139, .875, .031],
      [.129, .772, .297], .009, '#d3d0c5', '#a1b0b8', wing, -.61);
    plume(s, [.123, .866, -.087], [.148, .859, .106],
      [.1, .68, .394], .008, '#b4c1ca', '#8095af', wing, -.47);

    // Shorter scallops laid over the feather roots. Two skewed ranks
    // follow the shoulder, with a streak of rusty chestnut at the bend.
    for (const [y, x, width, length, drop, tilt, light, dark] of [
      [.675, .163, .018, .108, .044, .53, '#687f99', '#485d7b'],
      [.714, .18, .023, .179, .039, .28, '#7d97ae', '#526c88'],
      [.753, .185, .031, .146, .043, .07, '#88a5b9', '#607f99'],
      [.786, .181, .023, .088, .018, -.25, '#9bb1bf', '#768ea8'],
      [.825, .167, .018, .21, .032, -.45, '#b6c8cd', '#7895ab'],
    ] as const) {
      plume(s, [.139, y + .028, -.12], [x, y + .014, -.014],
        [x - .018, y - drop, length], width, light, dark, wing, tilt);
    }
    plume(s, [.139, .741, -.148], [.17, .711, -.071],
      [.165, .666, .061], .014, '#879da9', '#576987', wing, .46);
    plume(s, [.143, .764, -.159], [.179, .751, -.087],
      [.184, .711, .023], .022, '#839baa', '#647895', wing, .25);
    plume(s, [.139, .806, -.147], [.174, .799, -.054],
      [.187, .747, .057], .013, '#acbdc6', '#879aae', wing, -.18);
    plume(s, [.122, .845, -.127], [.164, .841, -.074],
      [.177, .799, .021], .017, '#afc3c9', '#8b9eb0', wing, -.42);
    loft([
      [-.241, .79, .007, .011, .093 * s], [-.201, .768, .032, .062, .096 * s],
      [-.161, .749, .037, .084, .117 * s], [-.131, .735, .025, .066, .137 * s],
      [-.086, .672, .013, .032, .146 * s], [-.015, .622, .005, .006, .12 * s],
    ], [storm, ink, '#313952'], wing);
    // The chestnut patch wraps into the dark wrist. Short pale tips
    // overlap it from above, leaving an uneven edge on the coverts.
    plume(s, [.083, .803, -.235], [.155, .796, -.158],
      [.168, .742, -.101], .018, '#a1553c', '#723c36', wing, -.34);
    plume(s, [.092, .807, -.238], [.149, .812, -.161],
      [.178, .763, -.052], .021, '#c78359', '#a2573b', wing, -.21);
    plume(s, [.098, .819, -.211], [.153, .833, -.134],
      [.176, .799, -.038], .017, '#dbad85', '#b56b47', wing, -.45);
    plume(s, [.096, .837, -.19], [.141, .847, -.122],
      [.171, .835, -.062], .009, '#d2c1ad', '#c38c6a', wing, -.47);
  }

  // A single wash over the folded wing ties together the overlapping
  // vanes. A pale sky edge gives way to violet in the hollow of the wrist.
  const skyEdge = new Color('#d7dad1'), hollow = new Color('#353752');
  const feather = new Color();
  for (let k = wingStart; k < b.c.length; k += 3) {
    const t = k / 3 * 4, y = b.t[t + 1], z = b.t[t + 2];
    const rim = Math.max(0, y + .26 * z - .795);
    const shade = Math.exp(-85 * (z + .105) ** 2 - 108 * (y - .675) ** 2);
    feather.fromArray(b.c, k).lerp(hollow, shade * .35)
      .lerp(skyEdge, Math.min(.48, 3.54 * rim)).toArray(b.c, k);
  }

  // Soft interrupted half-tones on the face and throat. Let the
  // same paper tooth show through as on the wings.
  const throat = [paper, '#d6c7af', '#c5b499', '#b8aba0', '#a8a2a0', '#968c81'];
  // Subdivide the bent part of the neck at the midpoints of its cubic
  // spans. Use those same rings for the coloured streaks on the throat.
  const curve: Section[] = [];
  const joins = neck.slice(0, 12).map((row, i) => {
    const join = curve.length;
    curve.push(row);
    if (i >= 3 && i < 11) {
      const mid = (k: 0 | 1 | 2 | 3) => (9 * (row[k] + neck[i + 1][k]) - neck[i - 1][k]
        - neck[Math.min(neck.length - 1, i + 2)][k]) / 16;
      curve.push([mid(0), mid(1), mid(2), mid(3)]);
    }
    return join;
  });
  const washStart = b.c.length;
  const skin = curve.map(([z, y, w, h]) => Array.from({ length: 13 }, (_, j) => {
    const a = Math.PI * j / 6;
    return new Vector3(w * Math.sin(a), y, z - h * Math.cos(a));
  }));
  for (let i = 0; i < cheek.length; i++) skin.push(faceRing(i, 12));
  const faceWash = ['#decdb7', '#ecddc6', '#f3e9d3', '#f7efdd', '#f4ebd6', paper];
  b.grid(skin, (i, j) => (i < curve.length - 1 ? throat : faceWash)[Math.min(j, 11 - j)],
    () => body, { axis: 1 });

  paintThroat(washStart, curve);

  // Split necklace of charcoal dashes on cream. Lay each stroke along
  // the same cross-sections so the chevrons follow the bird's posture.
  for (const s of [-1, 1]) {
    const mark = (i: number, n: number, angle: number, width: number, tone: string) => {
      const span = curve.slice(joins[i], joins[i + n - 1] + 1);
      b.grid(span.map(([z, y, w, h], k) => [-1, 1].map(edge => {
        const f = k / (span.length - 1);
        const sweep = .06 * Math.sin(angle * 7 + f * 4 + .4 * s);
        const a = s * (angle + sweep + .21 * (.5 - f)) + edge * width * (.04 + Math.sin(Math.PI * f) ** 2);
        return new Vector3((w + .0028) * Math.sin(a), y, z - (h + .0036) * Math.cos(a));
      })), () => tone, () => body);
    };
    mark(3, 4, .51, .136, ink);
    mark(2, 3, .29, .066, '#54494a');
    mark(5, 4, .45, .107, storm);
    mark(8, 3, .49, .128, '#524849');
    mark(10, 2, .62, .1, '#746554');
    mark(3, 3, .87, .075, '#67544a');
    mark(2, 3, .76, .064, '#927462');
    mark(5, 3, .95, .08, '#67544a');
    mark(6, 4, 1.06, .1, '#ede1cc');
    mark(9, 3, 1.33, .084, '#e4d5b9');
    mark(8, 4, 2.15, .10, '#998c7f');
    mark(3, 3, 1.75, .126, '#d6b890');
    mark(4, 3, 1.32, .066, '#a5886a');
    mark(6, 3, 1.47, .071, '#d3b792');
    mark(7, 3, 1.74, .075, '#aa8e70');
    mark(9, 3, 1.69, .084, '#deccb4');
    mark(8, 4, 2.45, .082, '#afa295');
    mark(1, 4, 1.30, .085, '#eee1c2');
  }

  // The long breeding plumes fall over the breast and curl back
  // towards the legs. Alternate chalk, warm pearl and blue ink.
  const lace = [paper, '#e6e2d4', '#494457', '#e3dbcf', '#a59d96', '#d3c7b6', '#bda896'];
  for (const s of [-1, 1]) {
    for (let k = 0; k < lace.length; k++) {
      const a = k * .225 + .1 + .04 * Math.sin(2 * k + s);
      const lift = .02 * Math.sin(7.9 * k + 2.4 * s);
      const row = (y: number, z: number, r: number, w: number, curl: number) => [s, 0, -s].map(j => {
        const sin = Math.sin(a + curl), cos = Math.cos(a + curl);
        const d = r - .21 * w * Math.abs(j);
        return new Vector3((d * sin + w * j * cos) * s, y, z - d * cos + w * j * sin);
      });
      b.grid([
        row(.951, -.288, .051, .002, -.14),
        row(.862 + .011 * k, -.25 - .007 * k, .113 - .008 * k, k === 2 ? .003 : .013, -.12),
        row(.779 + lift, -.225, .133 - .004 * k, k === 2 ? .011 : .022, .026),
        row(.693 + lift + .008 * k, -.205, .125 - .004 * k, k === 2 ? .006 : .02, .16),
        row(.647 + lift + .01 * k, -.185, .108 - .002 * k, k === 2 ? .006 : .013, .26),
        row(.605 + lift + .011 * k, -.148, .09, .0007, .37),
      ], (i, j) => {
        if (k === 2 && (i === 0 || i >= 3)) return '#736567';
        if (k === 2 && i === 1) return '#67626c';
        return j === (s > 0 ? 0 : 1) || k === 2 ? lace[k] : '#c5bdae';
      }, () => body);
    }
  }

  turnHead();
  // Keep the throat and cheek on the same pen ID.
  const face = body;
  // Both mandibles meet on the same narrow band. Carry the dark
  // cutting edge all the way into the corner beneath the eye.
  const bill = [
    // z, gape, half width, crown, chin, half thickness of the seam
    [-.632, 1.286, .0006, .0009, .0007, .0002],
    [-.585, 1.291, .006, .008, .006, .0008],
    [-.491, 1.298, .013, .019, .013, .0014],
    [-.41, 1.303, .021, .029, .019, .0019],
    [-.375, 1.305, .034, .033, .021, .0021],
    [-.345, 1.307, .045, .018, .011, .0016],
    [-.321, 1.312, .046, .002, .002, .0004],
  ];
  const ochre = ['#a25d27', '#ef9d22', ink, '#ffcf5e', '#ac5824'];
  const horn = ['#6b462f', '#bc742e', '#291c24', '#f6bb5a', '#8e4a22'];
  b.grid(bill.map(([z, y, w, top, bottom, edge]) => {
    const ridge = [[0, top], [.61, top * .65], [1, edge], [.97, -edge],
      [.73, -.69 * bottom], [0, -bottom]];
    return [...ridge, ...ridge.slice(0, -1).reverse().map(([x, h]) => [-x, h])]
      .map(([x, h]) => new Vector3(x * w, y + h, z));
  }), (i, j) => (i === 0 ? horn : ochre)[Math.min(j, 9 - j)], () => face);
  for (const s of [-1, 1]) {
    loft([
      [-.471, 1.31, .0006, .0006, .012 * s], [-.436, 1.318, .003, .0031, .016 * s],
      [-.415, 1.324, .001, .0018, .017 * s],
    ], ['#572f26', '#8f501b'], face);
  }

  // Broad ink stripe above the eye, narrowing to two long streamers;
  // leave a sliver of the pale crown between them when seen head on.
  for (const s of [-1, 1]) {
    loft([
      [-.362, 1.343, .005, .002, .025 * s], [-.329, 1.353, .012, .006, .032 * s],
      [-.293, 1.358, .016, .013, .034 * s], [-.247, 1.356, .021, .019, .032 * s],
      [-.20, 1.349, .021, .023, .025 * s], [-.16, 1.34, .014, .018, .015 * s],
      [-.102, 1.311, .009, .011, .008 * s], [-.04, 1.27, .005, .006, .012 * s],
      [.021 + .02 * s, 1.23 - .012 * s, .001, .001, .023 * s],
    ], ['#394359', ink, '#171827'], face);
    loft([
      [-.288, 1.335, .003, .003, .046 * s], [-.231, 1.337, .012, .013, .041 * s],
      [-.174, 1.329, .009, .01, .022 * s], [-.115, 1.302, .004, .006, .015 * s],
      [-.052 + s * .019, 1.251 - s * .007, .0004, .0004, .019 * s],
    ], ['#333345', '#131629'], face);

    // Bare green-gold lores between eye and bill. The eye is a shallow
    // dome turned a little forwards so the far iris survives a front view.
    loft([
      [-.427, 1.311, .001, .001, .012 * s], [-.377, 1.319, .006, .014, .028 * s],
      [-.36, 1.324, .009, .015, .036 * s],
      [-.328, 1.331, .009, .013, .043 * s], [-.305, 1.334, .006, .009, .045 * s],
    ], ['#a19d4e', '#d99c39'], face);
    // Tuck a fine dark accent behind the eye and a warm white stroke
    // along the cheek. These share the face's ink so there is no seam.
    loft([
      [-.326, 1.342, .003, .002, .048 * s], [-.291, 1.346, .005, .005, .049 * s],
      [-.236, 1.339, .002, .002, .046 * s],
    ], [ink, '#413948'], face);
    loft([
      [-.316, 1.318, .001, .0004, .043 * s], [-.29, 1.325, .003, .002, .052 * s],
      [-.246, 1.324, .0006, .0003, .043 * s],
    ], ['#fffae6', '#d1bfaa'], face);
    // Seat the amber iris under a narrow brow. A small crescent of
    // reflected water sits below the glint at the front of the pupil.
    const orbit = (x: number, r: number, h: number, lift = 0) =>
      Array.from({ length: 15 }, (_, j) => {
        const a = s * j * Math.PI / 7;
        const z = r * Math.cos(a);
        return new Vector3((x + .21 * z) * s, 1.332 + lift + h * Math.sin(a) + .045 * z, -.324 + z);
      });
    b.grid([
      orbit(.043, .019, .0165), orbit(.053, .016, .013, -.0006),
      orbit(.054, .013, .0115, -.0014), orbit(.056, .0077, .0075, -.0008),
      orbit(.057, .0001, .0001),
    ], (i, j) => {
      const sky = s * Math.sin((j + .5) * Math.PI / 7);
      if (i === 0) return sky < -.4 ? '#67504a' : '#332335';
      if (i === 1) return sky < -.5 ? '#493432' : '#151523';
      if (i === 2) return sky > .45 ? '#c07821' : sky < -.4 ? '#ffe589' : '#ffc12c';
      return sky > .15 ? '#1a2033' : '#080c1b';
    }, () => face);
    const sparkle = (z: number, y: number, w: number, h: number, colour: string) => {
      const point = (u: number, v: number) =>
        new Vector3(s * (.0575 + .21 * (z + u * w)), 1.332 + y + v * h, -.324 + z + u * w);
      b.grid([
        [point(-.7, -.7), point(.7, -.7)],
        [point(-1, 0), point(1, 0)],
        [point(-.5, 1), point(.55, 1)],
      ], () => colour, () => face);
    };
    sparkle(-.0034, .0037, .0024, .002, '#fffff7');
    sparkle(.0021, -.0046, .0018, .0009, '#7e94ad');
  }
  b.root = mount;
}

// Like the other island detail, registered by the dressing and released
// with it. The camera and spare triangle count come from the same frame.
const flocks = new Set<(eye: Vector3, spare: number, zoom: number, frustum?: Frustum) => number>();
const playScale = 1 / Math.tan(46.7 * Math.PI / 360);

export function updateHerons(eye: Vector3, spare: number, projectionY = playScale, frustum?: Frustum): void {
  // A bird seen through the long lens can fill the frame at 70 metres.
  // Match the projected height at the ordinary 11 / 13 metre transition.
  const zoom = Math.max(1, projectionY / playScale);
  for (const draw of flocks) spare = draw(eye, spare, zoom, frustum);
}

export function disposeHerons(): void {
  flocks.clear();
}

/** One draw at any distance. At the marsh, bake the four different
 * poses at the instanced anchors. Toggle only the index ranges as the
 * eye moves. Beyond the channel the little shared drawing suffices. */
export function watchHerons(batch: InstancedMesh): void {
  const b = new Builder(2440);
  const first = new Matrix4();
  batch.getMatrixAt(0, first);
  const centre = new Vector3().setFromMatrixPosition(first);
  const birds = Array.from({ length: batch.count }, (_, i) => {
    const m = new Matrix4();
    batch.getMatrixAt(i, m);
    const position = new Vector3().setFromMatrixPosition(m);
    b.root = m.setPosition(position.clone().sub(centre));
    const start = b.p.length / 3;
    heron(b, i);
    const split = b.p.length / 3;
    heron(b, i, true);
    const bounds = new Sphere(position.clone().setY(.68), .95);
    return { position, bounds, start, split, end: b.p.length / 3, close: false };
  });
  const local = b.mesh();
  local.position.copy(centre);
  local.name = 'Marsh herons';
  local.visible = false;
  local.material = batch.material;
  const Index = b.p.length / 3 > 65535 ? Uint32Array : Uint16Array;
  const indices = new BufferAttribute(new Index(b.p.length / 3), 1);
  local.geometry.setIndex(indices);
  batch.parent!.add(local);
  flocks.add((eye, spare, zoom, frustum) => {
    const visible = birds.some(bird => within(local.visible, bird.position.distanceTo(eye), [105, 120]));
    batch.visible = !visible;
    if (!visible) {
      local.visible = false;
      return spare;
    }
    let changed = !local.visible;
    local.visible = true;
    // Keep the nearest bird when the available detail budget shrinks.
    birds.sort((a, b) => a.position.distanceToSquared(eye) - b.position.distanceToSquared(eye));
    for (const bird of birds) {
      const extra = ((bird.end - bird.split) - (bird.split - bird.start)) / 3;
      const close = extra <= spare && within(bird.close, bird.position.distanceTo(eye) / zoom, [11, 13])
        && (!frustum || frustum.intersectsSphere(bird.bounds));
      if (close) spare -= extra;
      if (bird.close !== close) changed = true;
      bird.close = close;
    }
    if (!changed) return spare;
    let count = 0;
    for (const { start, split, end, close } of birds) {
      for (let i = close ? split : start; i < (close ? end : split); i++) indices.setX(count++, i);
    }
    indices.needsUpdate = true;
    local.geometry.setDrawRange(0, count);
    return spare;
  });
}
