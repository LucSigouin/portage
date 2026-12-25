/**
 * The bull's rack, one side at a time, in the moose's own frame (metres, facing -z): a stout beam straight out from
 * the burr that opens into a broad palm, a long shovel that sweeps out, back and up and turns as it goes: its hollow
 * looks forward by the burr and out to the side at the far end, so there is breadth to see from the front and from the
 * side. A smaller brow palm stands up before it, clear of the face. Beam, palm and points are one skin: the edge of the palm rises
 * into each point and falls away again in a round bay, as the web of a hand runs up its fingers, so nothing is stuck
 * through anything else and the light turns over the whole of it without a break. The beam runs on along the lower edge as a
 * roll thicker than a thumb, the web is rolled too, the hollow side lies dished between them, and under each point a rib
 * runs back into the palm. No two points are alike: they stand in pairs and gaps, long beside short, blunt at the end.
 *
 * Each palm is drawn flat first (metres out along its spine, metres across it) and then bent round the cup. All of it
 * is laid out as the right antler; the left is the mirror of a different one, as a bull grows them.
 */
import * as THREE from 'three';
import type { Builder } from '../b2/geo.js';
import type { Triple } from './rig.ts';
import { PAINTED, ease, mixRgb, rgb, scaleRgb, wander } from './sculpt.ts';
import type { Rgb } from './sculpt.ts';

/** Weathered bone: dark at the burr, a warm brown in the hollow of the palm that lightens all the way out to the rim, ivory where the points are rubbed. */
const BONE = {
  root: rgb('#503829'),
  hollow: rgb('#83552f'),
  palm: rgb('#bd9361'),
  rim: rgb('#ead3a8'),
  tip: rgb('#fcecce'),
  /** The rear of a palm, turned from the sky: cooler and darker, so that the far palm drops back behind the near one. */
  rear: rgb('#86705e'),
  /** Down the side of a point and round the outside of a rim, where the bone turns away from the light. */
  side: rgb('#8a6440'),
};

/** One point of a palm. */
interface Tine {
  /** Where it leaves the edge, as a share of that edge from the neck round to the far end. */
  at: number;
  /** Which way it leaves: degrees from straight across the palm, toward the far end. */
  lean: number;
  length: number;
  /** Half its width once it is clear of the web. */
  half: number;
  /** How far its end has curled toward the hollow side, up, and along the edge toward the far end, as shares of its length. */
  curl: number;
  rise: number;
  swing: number;
  /** How much farther than the edge is drawn the bay before it runs into the palm, metres. Less than 0 where it and the one before it fork from one root. */
  bay: number;
  /** 0 drawn out to a point, 1 rubbed down to a stub. */
  worn: number;
}

/** A place on the palm drawn flat: metres along the spine, metres across it. */
type Flat = readonly [number, number];

/** A cupped plate along a curved spine. */
interface Palm {
  spine: readonly Triple[];
  /** Which way its hollow side looks: evenly on from the neck to the far end. */
  hollow: readonly Triple[];
  /** Metres across the cup from the spine to its centre, under the points and along the smooth lower edge: less is a deeper cup. */
  cup: readonly [number, number];
  /** The edge the points grow from: over the top and round the far end. The last place is where the lower edge meets it. */
  web: readonly Flat[];
  /** The smooth lower edge, from the neck. */
  back: readonly Flat[];
  /** Half its thickness: at the neck, of the roll along the lower edge at the neck and at the far end, of the web's, and of the blade between them. */
  neck: number;
  roll: readonly [number, number];
  lip: number;
  blade: number;
  /** Metres over which it falls away from its rims into the hollow. */
  dish: number;
  tines: readonly Tine[];
}

const point = (at: number, lean: number, length: number, half: number, curl: number, rise: number, swing: number, bay: number, worn = 0.4): Tine =>
  ({ at, lean, length, half, curl, rise, swing, bay, worn });

const MAIN: Palm = {
  spine: [
    [0.27, 2.02, -1.124],
    [0.44, 2.128, -1.05],
    [0.63, 2.238, -0.93],
    [0.805, 2.352, -0.775],
    [0.92, 2.476, -0.615],
  ],
  hollow: [
    [0.2, 0.52, -0.83],
    [0.45, 0.36, -0.82],
    [0.88, 0.2, -0.48],
  ],
  cup: [0.3, 0.46],
  web: [[0, 0.048], [0.09, 0.104], [0.18, 0.196], [0.31, 0.27], [0.49, 0.294], [0.66, 0.286], [0.83, 0.242], [0.96, 0.145], [1.01, 0.008], [0.99, -0.122], [0.89, -0.2]],
  back: [[0, -0.044], [0.1, -0.05], [0.21, -0.069], [0.35, -0.1], [0.52, -0.154], [0.7, -0.204], [0.89, -0.2]],
  neck: 0.041,
  roll: [0.043, 0.035],
  lip: 0.031,
  blade: 0.018,
  dish: 0.15,
  // A stub, a long one, a short one that leans on it out of the same root, a wide bay, the longest, and the lower edge run out into the last.
  tines: [
    point(0.33, -16, 0.15, 0.044, 0.2, 0.02, -0.1, 0, 0.8),
    point(0.49, 3, 0.24, 0.05, 0.12, -0.18, 0.14, 0.036, 0.35),
    point(0.605, 34, 0.165, 0.041, 0.34, -0.1, 0.16, 0.005, 0.7),
    point(0.79, 56, 0.3, 0.053, -0.02, -0.1, 0.16, 0.05, 0.3),
    point(0.95, 98, 0.165, 0.046, 0.14, 0.16, -0.14, 0.045, 0.7),
  ],
};

/** It reaches out over the face, clear of the palm that rises behind it, and forks once: seen from any side the two stand apart. */
const BROW: Palm = {
  spine: [
    [0.272, 2.01, -1.115],
    [0.362, 2.042, -1.182],
    [0.41, 2.112, -1.262],
    [0.4, 2.205, -1.342],
  ],
  hollow: [
    [-0.52, 0.8, -0.1],
    [-0.82, 0.42, 0.35],
  ],
  cup: [0.17, 0.17],
  web: [[0, 0.028], [0.05, 0.031], [0.11, 0.046], [0.18, 0.07], [0.24, 0.074], [0.288, 0.042], [0.294, -0.014], [0.258, -0.054]],
  back: [[0, -0.028], [0.05, -0.031], [0.11, -0.044], [0.18, -0.06], [0.258, -0.054]],
  neck: 0.027,
  roll: [0.03, 0.027],
  lip: 0.025,
  blade: 0.018,
  dish: 0.075,
  tines: [
    point(0.52, 10, 0.205, 0.036, -0.36, 0.1, 0.12, 0, 0.5),
    point(0.89, 82, 0.145, 0.035, 0.3, 0.12, -0.1, 0.016, 0.7),
  ],
};

const RIGHT: readonly Palm[] = [MAIN, BROW];

/** The left side grew a little wider, its points set differently: the long one stands first, close by a stub, and the brow palm is one long tine with a spur. */
const LEFT: readonly Palm[] = [
  {
    ...MAIN,
    spine: MAIN.spine.map(([x, y, z], i) => [x + 0.011 * i, y - 0.005 * i, z + 0.002 * i]),
    web: MAIN.web.map(([x, v]) => [x, v * (v > 0 && x < 0.6 ? 1.06 : 1)]),
    back: MAIN.back.map(([x, v]) => [x, x > 0.1 && x < 0.8 ? v * (x < 0.6 ? 0.84 : 0.94) : v]),
    tines: [
      point(0.36, -18, 0.24, 0.048, 0.14, -0.14, 0.12, 0, 0.35),
      point(0.482, 2, 0.13, 0.037, 0.3, -0.05, -0.1, 0.008, 0.8),
      point(0.665, 41, 0.271, 0.053, 0.08, -0.32, 0.12, 0.055, 0.3),
      point(0.815, 68, 0.185, 0.042, 0.34, -0.04, -0.1, 0.026, 0.6),
      point(0.95, 94, 0.215, 0.046, 0.04, 0.08, 0.08, 0.025, 0.5),
    ],
  },
  {
    ...BROW,
    tines: [
      point(0.52, 6, 0.135, 0.035, -0.42, 0.1, -0.1, 0, 0.75),
      point(0.87, 74, 0.215, 0.039, 0.3, 0.14, -0.14, 0.014, 0.5),
    ],
  },
];

/** Dark where it leaves the skull, tan by the time the beam opens into the palm. */
const grown = (x: number): Rgb => mixRgb(BONE.root, BONE.palm, ease(0.12, 0.42, Math.abs(x)));

/** The beam from inside the skull to the neck of the palm: middle, half across, half through. The second and third are the burr. */
const BEAM: readonly (readonly [Triple, number, number])[] = [
  [[0.096, 1.903, -1.175], 0.03, 0.03],
  [[0.13, 1.932, -1.174], 0.066, 0.064],
  [[0.156, 1.948, -1.172], 0.07, 0.068],
  [[0.182, 1.966, -1.164], 0.052, 0.05],
];

const ZERO = new THREE.Vector3();
/**
 * What the brush is told of a place (material.ts): half the share of the way up to the web, twice the flutes left there, and how far in from the rim
 * it lies. Halved and doubled their product is the same, but the brush no longer darkens the skin under the web in a band, nor does it so far in.
 */
const INNER = 0.13;

/** A skin of shared corners: its light is worked out from its own faces once all of them are in. */
class Shell {
  private readonly at: THREE.Vector3[] = [];
  private readonly out: THREE.Vector3[] = [];
  /** Which way the hollow side looks at a corner of the rim, which belongs to both sides. */
  private readonly hollow = new Map<number, THREE.Vector3>();
  private readonly colour: Rgb[] = [];
  private readonly tex: Triple[] = [];
  private readonly faces: [number, number, number][] = [];
  /** Corners by a fork: the way out of the other branch there, and how much of its light they share. */
  private readonly shared = new Map<number, { out: THREE.Vector3; much: number }>();

  /** A corner, and roughly which way is out there. */
  add(at: THREE.Vector3, out: THREE.Vector3, colour: Rgb, tex: Triple): number {
    this.at.push(at);
    this.out.push(out);
    this.colour.push(wander(colour, at.toArray(), 9, 0.08, 53));
    this.tex.push(tex);
    return this.at.length - 1;
  }

  /** The same on the rim, where the hollow side and the rear one meet. */
  rim(at: THREE.Vector3, out: THREE.Vector3, hollow: THREE.Vector3, colour: Rgb, tex: Triple): number {
    this.hollow.set(this.at.length, hollow.clone().normalize());
    return this.add(at, out, colour, tex);
  }

  share(corner: number, out: THREE.Vector3, much: number): void {
    if (much > 0) this.shared.set(corner, { out, much });
  }

  /**
   * Two runs of corners side by side, however many are on each: whichever lags behind takes the next step. `side`: +1 on the hollow side.
   * `along`: how far along each run its corners lie, if they are not evenly set.
   */
  strip(near: readonly number[], far: readonly number[], side: number, along?: readonly [readonly number[], readonly number[]]): void {
    const [m, n] = [near.length - 1, far.length - 1];
    const next = (run: number, k: number, count: number): number => (along ? along[run][k] + along[run][k + 1] : (2 * k + 1) / count);
    let [i, j] = [0, 0];
    while (i < m || j < n) {
      if (j === n || (i < m && next(0, i, m) <= next(1, j, n))) this.face(near[i], near[++i], far[j], side);
      else this.face(near[i], far[j], far[++j], side);
    }
  }

  face(a: number, b: number, c: number, side: number): void {
    if (a === b || b === c || c === a) return;
    const n = new THREE.Vector3().subVectors(this.at[b], this.at[a]).cross(new THREE.Vector3().subVectors(this.at[c], this.at[a]));
    if (n.lengthSq() < 1e-14) return;
    let looks = 0;
    for (const k of [a, b, c]) looks += n.dot(this.out[k]) + side * n.dot(this.hollow.get(k) ?? ZERO);
    this.faces.push(looks > 0 ? [a, b, c] : [a, c, b]);
  }

  /** Into the builder, for one side of the head. */
  draw(builder: Builder, side: number, id: number): void {
    const raw = builder as unknown as { p: number[]; n: number[]; c: number[]; i: number[]; t: number[] };
    const normals = this.at.map(() => new THREE.Vector3());
    const [u, v] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const face of this.faces) {
      const [a, b, c] = face.map((k) => this.at[k]);
      const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
      face.forEach((k, i) => {
        u.subVectors(this.at[face[(i + 1) % 3]], this.at[k]).normalize();
        v.subVectors(this.at[face[(i + 2) % 3]], this.at[k]).normalize();
        normals[k].addScaledVector(n, Math.acos(Math.min(1, Math.max(-1, u.dot(v)))));
      });
    }
    for (const n of normals) n.normalize();
    // The light runs from one branch of a fork on to the other without a seam.
    for (const [k, { out, much }] of this.shared) normals[k].lerp(out, much * ease(0, 0.5, normals[k].dot(out))).normalize();
    for (const [a, b, c] of this.faces) {
      // A small face tucked into a corner looks its own way, whatever the skin round it does.
      const own = new THREE.Vector3().subVectors(this.at[b], this.at[a]).cross(u.subVectors(this.at[c], this.at[a])).normalize();
      const tucked = normals[a].clone().add(normals[b]).add(normals[c]).normalize().dot(own) < 0.2;
      for (const k of side > 0 ? [a, b, c] : [a, c, b]) {
        const [at, n] = [this.at[k], tucked ? own : normals[k]];
        raw.p.push(side * at.x, at.y, at.z);
        raw.n.push(side * n.x, n.y, n.z);
        raw.c.push(...this.colour[k]);
        raw.i.push(id, 0, PAINTED.ANTLER, 0);
        raw.t.push(...this.tex[k], 0.53);
      }
    }
  }
}

/** The way out of the main beam at a place beside it, near the fork. */
function offBeam(at: THREE.Vector3): THREE.Vector3 {
  const [a, b] = [MAIN.spine[0], MAIN.spine[1]].map((p) => new THREE.Vector3(...p));
  return at.clone().sub(new THREE.Line3(a, b).closestPointToPoint(at, false, new THREE.Vector3())).normalize();
}

/** A palmed antler on one side, `side` +1 the moose's right. */
export function antler(builder: Builder, side: number, id: number): void {
  const shell = new Shell();
  (side > 0 ? RIGHT : LEFT).forEach((plate, i) => palm(shell, plate, i === 0));
  shell.draw(builder, side, id);
}

/** Steps round half of the beam. */
const ROUND = 4;
/** Where the rolled rim of a bay crosses the root of a point: a share of the way from its middle to its side. */
const ROOT = 0.74;

function palm(shell: Shell, plate: Palm, beam: boolean): void {
  const spine = new THREE.CatmullRomCurve3(plate.spine.map((p) => new THREE.Vector3(...p)));
  const length = spine.getLength();
  const looks = new THREE.CatmullRomCurve3(plate.hollow.map((p) => new THREE.Vector3(...p).normalize()));
  const flat = (places: readonly Flat[]) => new THREE.CatmullRomCurve3(places.map(([x, v]) => new THREE.Vector3(x, v, 0)));
  const drawn = flat(plate.web);
  const back = flat(plate.back);

  /** The place on the cup: the point, and the directions there: out along the spine, up across it, and toward the hollow side. */
  const place = (x: number, v: number) => {
    const s = Math.min(1, x / length);
    const out = spine.getTangentAt(s);
    const hollow = looks.getPoint(s);
    hollow.addScaledVector(out, -hollow.dot(out)).normalize();
    const up = new THREE.Vector3().crossVectors(out, hollow);
    const cup = plate.cup[Number(v < 0)];
    const turn = v / cup;
    const across = up.clone().multiplyScalar(Math.cos(turn)).addScaledVector(hollow, Math.sin(turn));
    const face = hollow.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, -Math.sin(turn));
    const at = spine
      .getPointAt(s)
      .addScaledVector(out, x - s * length)
      .addScaledVector(up, cup * Math.sin(turn))
      .addScaledVector(hollow, cup * (1 - Math.cos(turn)));
    return { at, out, across, face };
  };

  // Where each point's root begins and ends on the web, and four steps across it.
  const { tines, lip } = plate;
  const last = tines.length - 1;
  const gaps = tines.slice(1).map((tine, i) => (tine.at + tines[i].at) / 2);
  gaps.unshift(2 * tines[0].at - gaps[0]);
  // The last point runs out into the corner where the lower edge comes up to meet the web.
  gaps.push(1);

  /** The web: the edge as it is drawn, let into the palm at each bay between two points. */
  const web = (t: number): THREE.Vector3 => {
    const p = drawn.getPointAt(t);
    const i = tines.findIndex(({ at }, k) => k > 0 && t > tines[k - 1].at && t < at);
    if (i < 0) return p;
    const half = (tines[i].at - tines[i - 1].at) / 2;
    const { x, y } = drawn.getTangentAt(t);
    const deep = tines[i].bay * (1 - ease(0, half, Math.abs(t - gaps[i])));
    return p.add(new THREE.Vector3(y, -x, 0).multiplyScalar(deep));
  };

  const columns: { t: number; bare: boolean }[] = [{ t: 0, bare: true }, { t: gaps[0] * 0.55, bare: true }, { t: gaps[0], bare: true }];
  tines.forEach(({ at }, i) => {
    const side = (gap: number): number => THREE.MathUtils.lerp(at, gap, ROOT);
    columns.push({ t: side(gaps[i]), bare: false }, { t: at, bare: false }, { t: side(gaps[i + 1]), bare: false }, { t: gaps[i + 1], bare: true });
  });
  /** Away from the web the palm needs only every other one of them. */
  const few = columns.filter((_, k) => k < 3 || k % 2 === 0);

  /**
   * How many flutes are left from a place on the web round to the far end: whole at the foot of a bay, a half along the
   * back of a point. Times the share of the way up to the web it numbers the flute a place on the palm lies on (material.ts):
   * they leave the burr side by side, run out along the blade and turn up one after another, each into its own point.
   */
  const flutes = (t: number): number => {
    const i = Math.min(last, Math.max(0, gaps.findIndex((_, k) => t <= gaps[k + 1])));
    return tines.length - i - Math.max(0, t - gaps[i]) / (gaps[i + 1] - gaps[i]);
  };

  // The bare rims: the lower edge, and the upper one before the first point with the foot of each bay. And the whole of the web, over the roots of the points.
  const under = Array.from({ length: 33 }, (_, i) => back.getPointAt(i / 32));
  const whole = Array.from({ length: 65 }, (_, i) => web(i / 64));
  const over = [...Array.from({ length: 9 }, (_, i) => web((gaps[0] * i) / 8)), ...gaps.map(web)];
  const off = (rim: readonly THREE.Vector3[], p: THREE.Vector3): number => Math.min(...rim.map((q) => q.distanceTo(p)));
  const roots = tines.map(({ at, lean, half }) => ({ at: web(at), turn: THREE.MathUtils.degToRad(lean), half }));
  /** Half as thick as the roll along the lower edge is, so far out. */
  const roll = (x: number): number => THREE.MathUtils.lerp(plate.roll[0], plate.roll[1], ease(0.1, 0.7, x / length));
  /** How an edge is rounded off. */
  const round = (deep: number, thick: number): number => (deep < thick ? Math.sqrt(1 - (1 - deep / thick) ** 2) : 1);
  /** How deep in the hollow a place lies, 0 at the rims to 1 in the middle, and how far the skin there stands off the middle of the plate. */
  const swell = (p: THREE.Vector3, sign: number): { deep: number; high: number } => {
    const [low, top, thick] = [off(under, p), off(whole, p), roll(p.x)];
    const deep = ease(0.1 * plate.dish, plate.dish, low) * ease(0, 0.85 * plate.dish, top);
    const rim = THREE.MathUtils.lerp(thick, 1.05 * lip, low / Math.max(1e-6, low + top));
    const floor = sign > 0 ? -0.35 * plate.blade : 1.15 * plate.blade;
    const open = ease(0.03, 0.26, p.x);
    const high = THREE.MathUtils.lerp(THREE.MathUtils.lerp(plate.neck, rim, open), floor, deep * open) * round(low, thick) * round(off(over, p), lip);
    return { deep, high };
  };
  /** One broad wash on the hollow side: warm brown in the depth of it, paler all the way out, cream where it turns over the rim. */
  const tone = (p: THREE.Vector3, x: number, sign: number): Rgb => {
    const { deep } = swell(p, sign);
    const open = ease(0.05, 0.3, p.x);
    if (sign < 0) return mixRgb(grown(x), mixRgb(BONE.rim, BONE.rear, 0.45 + 0.55 * ease(0, 0.5, deep)), 0.9 * open);
    // The blade thins out toward the far end, and the wash with it.
    const wash = mixRgb(mixRgb(BONE.rim, BONE.palm, ease(0, 0.45, deep)), BONE.hollow, ease(0.12, 1, deep) * (1 - 0.45 * ease(0.55, 0.95, p.x)));
    return mixRgb(grown(x), wash, open);
  };

  // The rows across the palm, from its lower edge up to the web, each with the columns it is drawn at.
  type Run = { front: number[]; rear?: number[]; at: number[] };
  const rows: { share: (low: number, top: number) => number; from: readonly { t: number; bare: boolean }[] }[] = beam
    ? [
        { share: () => 0, from: few },
        { share: (low) => low, from: few },
        { share: (low) => Math.min(0.3, 3.1 * low), from: few },
        { share: () => 0.52, from: few },
        { share: (_, top) => Math.max(0.7, 1 - 3.3 * top), from: columns },
        { share: (_, top) => 1 - top, from: columns },
        { share: () => 1, from: columns },
      ]
    : [
        { share: () => 0, from: few },
        { share: (low) => low, from: few },
        { share: () => 0.5, from: few },
        { share: (_, top) => 1 - top, from: columns },
        { share: () => 1, from: columns },
      ];
  // The two edges meet at the far end, in one place with one light.
  let meet = -1;
  const corner = (t: number, bare: boolean, share: (low: number, top: number) => number, sign: number): number => {
    const [low, high] = [back.getPointAt(t), web(t)];
    const span = Math.max(1e-6, low.distanceTo(high));
    const r = share(Math.min(0.16, (0.8 * roll(low.x)) / span), Math.min(0.14, (0.8 * lip) / span));
    const p = low.clone().lerp(high, r);
    const { at, across, face } = place(p.x, p.y);
    const edge = r === 0 || (r === 1 && bare);
    const { high: stands } = swell(p, sign);
    const lean = edge ? across.multiplyScalar(r ? 1 : -1) : face.clone().multiplyScalar(sign);
    const [bone, tex] = [tone(p, at.x, sign), [r / 2, 2 * flutes(t), sign * INNER] as Triple];
    const k = edge ? shell.rim(at, lean, face, bone, tex) : shell.add(at.addScaledVector(face, sign * stands), lean, bone, tex);
    if (!beam) shell.share(k, offBeam(at), 0.9 * ease(0.11, 0.035, p.x));
    return k;
  };
  const runs: Run[] = rows.map(({ share, from }, i) => {
    // The rear side is flatter, and does with two rows fewer.
    const run: Run = { front: [], rear: beam && (i === 2 || i === 4) ? undefined : [], at: from.map(({ t }) => t) };
    for (const { t, bare } of from) {
      if (t === 1) {
        if (meet < 0) meet = corner(1, true, () => 0, 1);
        run.front.push(meet);
        run.rear?.push(meet);
        continue;
      }
      const front = corner(t, bare, share, 1);
      run.front.push(front);
      run.rear?.push(i === 0 || (i === rows.length - 1 && bare) ? front : corner(t, bare, share, -1));
    }
    return run;
  });
  for (let i = 0; i < runs.length - 1; i++) shell.strip(runs[i].front, runs[i + 1].front, 1, [runs[i].at, runs[i + 1].at]);
  const behind = runs.filter(({ rear }) => rear);
  for (let i = 0; i < behind.length - 1; i++) shell.strip(behind[i].rear!, behind[i + 1].rear!, -1, [behind[i].at, behind[i + 1].at]);

  // Front and rear corners across a limb, sharing the ones on its rim.
  type Column = { front: number[]; rear: number[] };
  if (beam) {
    const { across, face } = place(0, 0);
    let below: Column | undefined;
    for (const [centre, wide, deep] of BEAM) {
      const middle = new THREE.Vector3(...centre);
      const ring = (sign: number, j: number): number => {
        const turn = Math.PI * (j / ROUND - 0.5);
        const lean = across.clone().multiplyScalar(Math.sin(turn)).addScaledVector(face, sign * Math.cos(turn));
        const at = middle.clone().addScaledVector(across, wide * Math.sin(turn)).addScaledVector(face, sign * deep * Math.cos(turn));
        const bone = scaleRgb(grown(at.x), 0.94 + 0.16 * Math.cos(2.7 * j + sign));
        const tex: Triple = [j / ROUND / 2, 2 * tines.length, sign * INNER];
        return j % ROUND ? shell.add(at, lean, bone, tex) : shell.rim(at, lean, face, bone, tex);
      };
      const front = Array.from({ length: ROUND + 1 }, (_, j) => ring(1, j));
      const next: Column = { front, rear: front.map((k, j) => (j === 0 || j === ROUND ? k : ring(-1, j))) };
      if (below) {
        shell.strip(below.front, next.front, 1);
        shell.strip(below.rear, next.rear, -1);
      }
      below = next;
    }
    shell.strip(below!.front, runs.map(({ front }) => front[0]), 1);
    shell.strip(below!.rear, behind.map(({ rear }) => rear![0]), -1);
  }

  // The points, each growing out of the last row of the five columns round it.
  const edge = runs[runs.length - 1];
  const sky = new THREE.Vector3(0, 1, 0);
  tines.forEach((tine, i) => {
    const root = roots[i].at;
    const { at: foot, out, across: straight, face } = place(root.x, root.y);
    const { turn } = roots[i];
    const way = straight.clone().multiplyScalar(Math.cos(turn)).addScaledVector(out, Math.sin(turn));
    const aside = out.clone().multiplyScalar(Math.cos(turn)).addScaledVector(straight, -Math.sin(turn));
    // It leaves in the skin of the palm and only then bends up, in and aside.
    const centre = (q: number): THREE.Vector3 =>
      foot
        .clone()
        .addScaledVector(way, tine.length * q * (1 - 0.13 * q))
        .addScaledVector(face, tine.length * tine.curl * q * q)
        .addScaledVector(aside, tine.length * tine.swing * q * q)
        .addScaledVector(sky, tine.length * (tine.rise + 0.05) * q * q);
    const [low, high] = [gaps[i], gaps[i + 1]].map((t) => {
      const p = web(t);
      return place(p.x, p.y).at.sub(foot);
    });
    const spread = high.clone().sub(low).multiplyScalar(0.5);
    // The web itself, from the foot of one bay through the root to the foot of the next: the point leaves the palm along it.
    const along = (c: number, sign: number) => {
      const p = web(THREE.MathUtils.lerp(tine.at, gaps[c < 0 ? i : i + 1], Math.abs(c)));
      const { at, face: looks } = place(p.x, p.y);
      return { off: at.sub(foot), looks, high: Math.abs(c) === 1 ? 0 : swell(p, sign).high };
    };
    const stands = { front: swell(root, 1).high, rear: swell(root, -1).high };
    // How far the edge has to turn on each side to run up it: half the way round a bay it shares with the next point, and from the
    // lie of the upper edge before the first.
    const bends = [i - 1, i + 1].map((k) => {
      if (k < 0) return drawn.getTangentAt(gaps[0]).angleTo(new THREE.Vector3(Math.sin(turn), Math.cos(turn), 0));
      return (Math.PI - Math.abs((roots[k]?.turn ?? turn) - turn)) / 2;
    });
    // A bay is as deep as it is wide, a round U: this far up the edge has swung clear of it.
    const wide = spread.length() - tine.half;
    const rise = THREE.MathUtils.clamp(1.35 * wide, 0.03, 0.4 * tine.length);
    const section = (q: number, steps: number): Column => {
      const middle = centre(q);
      const ahead = centre(q + 0.03).sub(centre(q - 0.03)).normalize();
      const side = spread.clone().addScaledVector(ahead, -spread.dot(ahead)).normalize();
      const front = new THREE.Vector3().crossVectors(ahead, side);
      if (front.dot(face) < 0) front.negate();
      const metres = q * tine.length;
      // The lower edge has no bay: it runs straight on into the last point.
      const flares = bends.map((bend, k) =>
        k === 1 && i === last
          ? 1 - ease(0, 2.2 * rise, metres)
          : (1 - Math.sqrt(1 - (Math.max(0, 1 - metres / rise) * Math.sin(bend)) ** 2)) / (1 - Math.cos(bend)),
      );
      // It narrows like a finger, and is rubbed round at the end.
      const taper = (1 - (0.72 - 0.36 * tine.worn) * q ** 1.3) * Math.sqrt(1 - q ** 7);
      const point = (sign: number, k: number): number => {
        const end = 2 * k > steps ? 1 : -1;
        const flare = 2 * k === steps ? 0 : flares[Number(end > 0)];
        const wide = tine.half * taper + (spread.length() - tine.half) * flare;
        // Where it is wide its sides are rolled over like the rim; as it narrows they meet, as round as a finger.
        const rolled = Math.min(0.29, (0.9 * lip) / wide);
        const clear = ease(0, 0.04, metres);
        const c = 2 * k === steps ? 0 : k % steps === 0 ? end : end * THREE.MathUtils.lerp(ROOT, 1 - rolled, clear);
        const bulge = Math.abs(c) === 1 ? 0 : c === 0 ? 1 : 0.94 - 0.23 * ease(0.16, 0.29, rolled);
        // As round as a finger once it is clear of the palm.
        const thin = sign > 0 ? stands.front : stands.rear;
        const deep = thin + (tine.half * 1.04 * taper - thin) * ease(0, 0.4, q);
        // It starts as thick as the palm is there, and facing the same way.
        const own = along(c, sign);
        const looks = own.looks.lerp(front, clear).normalize();
        const at = middle
          .clone()
          .addScaledVector(side, (1 - flare) * tine.half * taper * c)
          .addScaledVector(own.off, flare)
          .addScaledVector(looks, sign * THREE.MathUtils.lerp(own.high, deep * bulge, clear));
        const lean = side.clone().multiplyScalar(c).addScaledVector(front, sign * bulge);
        const below = c * Math.sign(side.y || 1) < 0;
        const shade = (Math.abs(c) === 1 ? (below ? 0.8 : 0.4) : below ? 0.25 : 0) * clear * (1 - 0.8 * ease(0.3, 0.75, q));
        const lit = mixRgb(tone(root, at.x, sign), BONE.tip, ease(0, 0.5, q));
        const bone = mixRgb(sign > 0 ? lit : mixRgb(lit, BONE.rear, 0.3 * (1 - ease(0.3, 1, q))), BONE.side, 0.62 * shade);
        // The veins of the palm run up into it and out over its sides.
        const tex: Triple = [0.5, 2 * (tines.length - i - 0.5 - 0.5 * c * (1 - ease(0, 0.9, q))), sign * INNER];
        return Math.abs(c) === 1 ? shell.rim(at, lean, looks, bone, tex) : shell.add(at, lean, bone, tex);
      };
      const ring = Array.from({ length: steps + 1 }, (_, k) => point(1, k));
      return { front: ring, rear: ring.map((corner, k) => (k === 0 || k === steps ? corner : point(-1, k))) };
    };
    const first = 2 + 4 * i;
    let below: Column = { front: edge.front.slice(first, first + 5), rear: edge.rear!.slice(first, first + 5) };
    // A stub does without the last but one.
    const rows = [[0.22 * rise, 4], [0.68 * rise, 3], [0.45 * (rise + tine.length), 3], [0.74 * tine.length + 0.1 * rise, 3], [0.945 * tine.length, 3]] as const;
    for (const [metres, steps] of rows.filter((_, k) => k !== 3 || tine.length > 0.16)) {
      const next = section(metres / tine.length, steps);
      shell.strip(below.front, next.front, 1);
      shell.strip(below.rear, next.rear, -1);
      below = next;
    }
    const tip = shell.add(centre(1), way, BONE.tip, [0.5, 2 * (tines.length - i - 0.5), INNER]);
    for (const [ring, on] of [[below.front, 1], [below.rear, -1]] as const) for (let k = 0; k < ring.length - 1; k++) shell.face(ring[k], ring[k + 1], tip, on);
  });
}
