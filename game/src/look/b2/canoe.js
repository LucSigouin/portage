// Ink & Wash — the canoe: lofted hull, starter kit, paddler and paddle.
// Moved from art-r1/b2. The hull is now lofted from the rules engine's dimensions for each tier, in
// B2's own hull space: bow toward +z, y = 0 at the keel amidships. canoe.ts turns it to face -z and
// sinks it by the draft. Attachments live in attachments.js and attachments.ts.
import * as THREE from 'three';
import { Builder, nextId, THIN } from './geo.js';
import { FINISHES } from '../../data/finishes.ts';
import { PAL } from './palette.js';
import { KIND } from './detail.js';
import { CREW_LAYER } from './post.js';
import { bendSleeve, dressAs } from '../cast.ts';
import { kneelAtHull } from '../canoe/shore-bail.ts';
import { bendKnee, fitBoot, stepFoot, strideMetres } from '../gait.ts';

const B2_LENGTH = 5.6;

// ?floor=N draws the floor you see N metres above the keel. Without it the floor is 5 cm above the waterline.
// It exists for the check that what is aboard below the waterline is drawn (PREFILL in post.js), and to try a
// lower floor: everything that stands on the floor moves with it, and the flat of the floor gets narrower.
const FLOOR_SWITCH = typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('floor')) || 0;

// dims: { length, beam, depth, draft } in metres (HULL_TIERS[tier].dimensions)
export function makeHullShape(dims) {
  const k = dims.length / B2_LENGTH;
  const HULL = { L: dims.length, B: dims.beam, D: dims.depth, draft: dims.draft, seatZ: -1.74 * k, bowSeatZ: 1.45 * k, seatY: 0.3 * (dims.depth / 0.4), k, floor: FLOOR_SWITCH > 0 ? FLOOR_SWITCH : dims.draft + 0.05 };
  const HL = HULL.L / 2;
  const hullHW = (t) => (HULL.B / 2) * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.3)), 0.6);
  const hullSheer = (t) => HULL.D + 0.3 * k * Math.pow(Math.abs(t), 2.8);
  const hullKeel = (t) => {
    const a = Math.abs(t);
    const e = Math.max(0, (a - 0.84) / 0.16);
    return 0.05 * a * a + 0.3 * k * e * e;
  };
  function hullPoint(t, s, inset = 0, out = new THREE.Vector3()) {
    const a = Math.abs(t);
    const u = Math.abs(s);
    const ex = 0.65 + 0.75 * a * a;
    const w = Math.max(0.004, hullHW(t) - inset);
    const kl = hullKeel(t) + inset;
    const sh = hullSheer(t);
    const x = Math.sign(s) * w * Math.pow(Math.sin((u * Math.PI) / 2), ex);
    const y = kl + (sh - kl) * (1 - Math.pow(Math.cos((u * Math.PI) / 2), 0.9));
    return out.set(x, y, t * HL);
  }
  // half-beam and gunwale height at hull-local z
  const halfBeamAt = (z) => hullHW(z / HL);
  const sheerAt = (z) => hullSheer(z / HL);
  return { HULL, HL, hullHW, hullSheer, hullKeel, hullPoint, halfBeamAt, sheerAt };
}

// The four hulls. The paddling camera looks down into the boat from astern, so what tells the tiers
// apart is drawn where it shows from there: the planking inside, the rails, the decks, the fittings.
//   0 leaky   faded paint flaking to bare wood, two split seams stuffed with rag, a snapped rail, grey planking
//   1 patched the same boat: birch bark over both seams, pitched down black, the rail splinted and whipped
//   2 ribbed  rebuilt: fresh cedar, a dark rib every third station, stout rails, rub strakes, mount blocks, a mast step
//   3 long    a metre and a half longer: a cream band under the sheer, tin riveted round the bow, closer ribs, floorboards
const PITCH = '#2e2b2d';
const BARK = '#ece5d2';
const CRACK = '#232327';
const flake = (i, j) => (((i * 73 + j * 151 + 7) * 2654435761) >>> 0) / 4294967296;

export function buildHull(shape, tier = 0, finish = 'pines', fishBlaze = false) {
  const { HULL, HL, hullHW, hullSheer, hullKeel, hullPoint } = shape;
  const b = new Builder(11);
  const old = tier < 2;
  const NS = 36;
  const US = [1, 0.93, 0.82, 0.68, 0.52, 0.36, 0.18, 0]; // rows from sheer to keel
  const S = [...US.map((u) => -u), ...US.slice(0, -1).reverse()];
  const NR = S.length - 1; // 14
  const T = Array.from({ length: NS + 1 }, (_, i) => -0.992 + (1.984 * i) / NS);
  const outer = T.map((t) => S.map((s) => hullPoint(t, s, 0)));
  // The planking you see inside stops at a floor just above the waterline. The game draws the water after the
  // world and the heroes apart, so anything aboard that lies under the waterline is painted over by the water.
  const skin = (t, s, inset) => {
    const p = hullPoint(t, s, inset);
    if (inset > 0.01 && p.y < HULL.floor) p.y = HULL.floor + (inset - 0.024);
    return p;
  };
  const inner = T.map((t) => S.map((s) => skin(t, s, 0.024)));
  const rowOf = (j) => (j < NR / 2 ? j : NR - 1 - j); // 0 = sheer strake … 6 = keel
  const sideOf = (j) => (j < NR / 2 ? 0 : 1);
  const strake = {};
  const sid = (key) => (strake[key] ??= nextId());
  // a pen-weight line lying on the hull's skin, from station i0 to i1 along the vertex row j
  const along = (i0, i1, j, inset, r, color) => {
    const pts = [];
    for (let i = i0; i <= i1; i++) pts.push(skin(T[i], S[j], inset).toArray());
    b.tube(pts, r, color, { steps: (i1 - i0) * 3, id: THIN, flat: true, kind: KIND.PLAIN }, 5);
  };
  const up = (i, j0, j1, inset, r, color) => {
    const pts = [];
    for (let j = j0; j <= j1; j++) pts.push(skin(T[i], S[j], inset).toArray());
    b.tube(pts, r, color, { steps: (j1 - j0) * 3, id: THIN, flat: true, kind: KIND.PLAIN }, 5);
  };
  // the two seams that split: the edge between the third and fourth strakes, one a side
  const seams = [{ side: 0, j: 4, i0: 9, i1: 24 }, { side: 1, j: NR - 4, i0: 10, i1: 25 }];

  // patches: the hull's history, each its own inked shape
  const patches = [
    { i0: 22, i1: 23, rows: [1, 2], side: 1, color: '#e3d7b9' }, // canvas
    { i0: 12, i1: 14, rows: [2], side: 1, color: PAL.sage },
    { i0: 27, i1: 28, rows: [3], side: 1, color: '#3f3d40' }, // tar
    { i0: 13, i1: 14, rows: [1, 2], side: 0, color: '#e3d7b9' },
    { i0: 24, i1: 26, rows: [2], side: 0, color: PAL.tin },
    { i0: 7, i1: 8, rows: [1], side: 0, color: PAL.sage },
    { i0: 6, i1: 7, rows: [2, 3], side: 1, color: PAL.tin },
  ];
  if (tier === 1) {
    // birch bark laid over the two split seams, and over two more weeps
    for (const seam of seams) patches.push({ i0: seam.i0, i1: seam.i1 - 1, rows: [3, 4], side: seam.side, color: BARK, bark: true });
    patches.push({ i0: 2, i1: 5, rows: [1, 2], side: 1, color: BARK, bark: true }, { i0: 2, i1: 4, rows: [1, 2], side: 0, color: BARK, bark: true },
      { i0: 29, i1: 31, rows: [2], side: 0, color: BARK, bark: true });
  }
  if (tier >= 2) patches.length = 2; // rebuilt: only the oldest mends are left
  if (tier >= 3) {
    // tin sheathing round the bow
    patches.push({ i0: 30, i1: 35, rows: [2, 3, 4], side: 0, color: PAL.tin, tin: true }, { i0: 30, i1: 35, rows: [2, 3, 4], side: 1, color: PAL.tin, tin: true },
      { i0: 32, i1: 35, rows: [1], side: 0, color: '#9aa3a4', tin: true }, { i0: 32, i1: 35, rows: [1], side: 1, color: '#9aa3a4', tin: true });
  }
  patches.forEach((p) => (p.id = nextId()));
  const patchAt = (i, j) => {
    const r = rowOf(j);
    const side = sideOf(j);
    return patches.find((p) => p.side === side && i >= p.i0 && i <= p.i1 && p.rows.includes(r));
  };
  const paint = FINISHES[finish].paint ?? (tier === 3 ? [PAL.woodLight, '#efe6cf', PAL.rust, '#a04c37', '#874233', '#874233', '#874233']
    : tier === 2 ? [PAL.woodLight, PAL.rust, '#bd5c40', '#a04c37', '#874233', '#874233', '#874233']
      : ['#cfc5ad', '#b9917f', '#ad8776', '#a17f70', '#93786b', '#93786b', '#93786b']); // sun-faded
  // on the old hull the paint has flaked off in places, down to grey wood
  const bare = (i, j) => old && rowOf(j) > 0 && flake(i, j) < 0.42;
  // each patch carries its own frame (metres along the hull, metres up the strakes) for its row of stitches
  const CELL = (1.984 * HL) / NS;
  for (const p of patches) {
    const js = p.rows.map((r) => (p.side === 0 ? r : NR - 1 - r));
    p.j0 = Math.min(...js);
    p.j1 = Math.max(...js) + 1;
    const mid = outer[Math.round((p.i0 + p.i1 + 1) / 2)];
    p.girth = [0];
    for (let q = p.j0; q < p.j1; q++) p.girth.push(p.girth[p.girth.length - 1] + mid[q].distanceTo(mid[q + 1]));
  }
  b.grid(
    outer,
    (i, j) => patchAt(i, j)?.color ?? (bare(i, j) ? '#a89d8a' : paint[rowOf(j)]),
    (i, j) => {
      const p = patchAt(i, j);
      if (p) return p.id;
      const r = rowOf(j);
      return r >= 4 ? sid('keel') : sid(`${j < NR / 2 ? 'a' : 'b'}${r}`);
    },
    {
      kind: (i, j) => (patchAt(i, j) ? KIND.PATCH : bare(i, j) ? KIND.DRIFT : KIND.PAINT),
      tex: (vi, vj, i, j) => {
        const p = patchAt(i, j);
        return p ? [(vi - p.i0) * CELL, p.girth[vj - p.j0], (p.i1 + 1 - p.i0) * CELL, p.girth[p.girth.length - 1]] : null;
      },
    }
  );
  for (const p of patches) {
    if (p.bark) {
      // pitch run round the edge of every piece of bark
      along(p.i0, p.i1 + 1, p.j0, -0.004, 0.013, PITCH);
      along(p.i0, p.i1 + 1, p.j1, -0.004, 0.013, PITCH);
      up(p.i0, p.j0, p.j1, -0.004, 0.013, PITCH);
      up(p.i1 + 1, p.j0, p.j1, -0.004, 0.013, PITCH);
    }
    if (p.tin) {
      // a row of rivets along the top of each sheet
      const j = p.side === 0 ? p.j0 : p.j1;
      for (let i = p.i0; i <= p.i1; i++) {
        const at = hullPoint((T[i] + T[i + 1]) / 2, S[j] * (p.side === 0 ? 0.985 : 0.985), -0.004);
        b.sphere(0.011, '#6f7678', { pos: at.toArray(), flat: true, kind: KIND.PLAIN }, 6);
      }
    }
  }
  // her name, stencilled on both bows
  for (const sd of [1, -1]) {
    const t0 = sd > 0 ? 0.665 : 0.565;
    const o = hullPoint(t0, sd * 0.775);
    const right = hullPoint(t0 - sd * 0.03, sd * 0.775).sub(o).normalize();
    const upward = hullPoint(t0, sd * 0.86).sub(o).normalize();
    const out = new THREE.Vector3().crossVectors(right, upward).normalize();
    o.addScaledVector(out, 0.004);
    b.stencil('OTTER', o.toArray(), right.toArray(), upward.toArray(), 0.062, old ? '#d8ccae' : '#efe6cf');
  }

  // inside: on the old hull grey planking; rebuilt, fresh cedar with a dark rib at every third station (every second on the long one)
  const ribId = nextId();
  const plankId = nextId();
  const barkIn = seams.map(() => nextId());
  const seamAt = (i, j) => (tier === 1 ? seams.findIndex((seam) => seam.side === sideOf(j) && i >= seam.i0 && i < seam.i1 && rowOf(j) >= 3 && rowOf(j) <= 5) : -1);
  const rib = (i) => (tier >= 3 ? i % 2 === 0 : tier === 2 ? i % 3 === 0 : Math.floor(i / 3) % 2 === 1);
  b.grid(
    inner,
    (i, j) => {
      if (seamAt(i, j) >= 0) return BARK;
      if (tier >= 3) return rib(i) ? '#8f6d47' : '#e6cf9f';
      if (tier === 2) return rib(i) ? '#8f6d47' : '#e2c896';
      return flake(i, j + 40) < 0.16 ? '#8f8370' : rib(i) ? '#a89b86' : '#b8ab95';
    },
    (i, j) => (seamAt(i, j) >= 0 ? barkIn[seamAt(i, j)] : rib(i) ? ribId : plankId),
    { kind: (i, j) => (seamAt(i, j) >= 0 ? KIND.BIRCH : KIND.WOOD) }
  );
  for (const seam of seams) {
    if (tier === 0) {
      // the split: a dark slit through the planking, inside and out, with rag pushed into it
      along(seam.i0, seam.i1, seam.j, -0.003, 0.011, CRACK);
      along(seam.i0, seam.i1, seam.j, 0.028, 0.014, CRACK);
      for (const i of [seam.i0 + 2, seam.i1 - 1]) {
        const at = skin(T[i], S[seam.j], 0.036);
        b.sphere(0.034, '#e3d7b9', { pos: at.toArray(), scale: [1, 0.7, 1.7], kind: KIND.CLOTH }, 7);
      }
    } else if (tier === 1) {
      // the same bark seen from inside, bedded in pitch
      const [j0, j1] = seam.side === 0 ? [seam.j - 1, seam.j + 2] : [seam.j - 2, seam.j + 1];
      along(seam.i0, seam.i1, j0, 0.03, 0.014, PITCH);
      along(seam.i0, seam.i1, j1, 0.03, 0.014, PITCH);
      up(seam.i0, j0, j1, 0.03, 0.014, PITCH);
      up(seam.i1, j0, j1, 0.03, 0.014, PITCH);
    }
  }

  // gunwales, tacked down every hand-span
  const railR = old ? 0.027 : 0.036;
  const railColor = FINISHES[finish].paint?.[0] ?? (old ? PAL.woodDark : tier >= 3 ? '#efe6cf' : PAL.wood);
  for (const j of [0, NR]) {
    const pts = outer.map((row) => [row[j].x, row[j].y + 0.004, row[j].z]);
    if (old && j === 0) {
      // this rail snapped between two stations
      b.tube(pts.slice(0, 21), railR, railColor, { steps: 40 }, 10);
      b.tube(pts.slice(23), railR, railColor, { steps: 28 }, 10);
      if (tier === 0) {
        // splintered ends
        b.beam(pts[20], [pts[20][0] + 0.03, pts[20][1] + 0.05, pts[20][2] + 0.1], 0.013, '#d8c8a2', { r2: 0.004, kind: KIND.WOOD }, 5);
        b.beam(pts[23], [pts[23][0] + 0.01, pts[23][1] + 0.03, pts[23][2] - 0.09], 0.013, '#d8c8a2', { r2: 0.004, kind: KIND.WOOD }, 5);
      } else {
        // splinted with a batten and whipped with cord
        b.tube(pts.slice(19, 25).map((p) => [p[0], p[1] + 0.012, p[2]]), 0.023, PAL.woodLight, { steps: 12 }, 6);
        for (const i of [19, 20, 23, 24]) {
          for (const d of [0.25, 0.5, 0.75]) {
            const at = [0, 1, 2].map((axis) => pts[i][axis] + (pts[i + 1][axis] - pts[i][axis]) * d);
            b.torus(0.036, 0.009, '#d9c79b', { pos: [at[0], at[1] + 0.008, at[2]], id: 0.71, kind: KIND.ROPE }, 8);
          }
        }
      }
    } else {
      b.tube(pts, railR, railColor, { steps: 72, kind: tier >= 3 ? KIND.PAINT : KIND.WOOD }, 10);
    }
    if (!old) {
      // rebuilt: a rub strake along each side, and blocks on the rail where things bolt on
      const rj = j === 0 ? 2 : NR - 2;
      b.tube(outer.filter((_, i) => i > 2 && i < NS - 2).map((row) => [row[rj].x * 1.02, row[rj].y, row[rj].z]), 0.016, PAL.woodLight, { steps: 60 }, 5);
      for (const i of tier >= 3 ? [5, 9, 14, 18, 22, 27, 31] : [7, 13, 23, 29]) {
        b.box(0.06, 0.05, 0.16, PAL.woodDark, { pos: [outer[i][j].x, outer[i][j].y + 0.03, outer[i][j].z] });
        b.bolt(outer[i][j].x, outer[i][j].y + 0.06, outer[i][j].z, '#2f3038', 0.014);
      }
    }
    for (let i = 2; i < NS - 1; i += 2) {
      if (old && j === 0 && i >= 20 && i <= 23) continue;
      b.tack(outer[i][j].x, outer[i][j].y + 0.033, outer[i][j].z, 0.01, '#c9b78e');
    }
  }
  // stem bands and deck plates. sg = +1 is the bow.
  for (const sg of [-1, 1]) {
    const tinned = tier >= 3 && sg > 0;
    const pts = [];
    for (let t = 0.8; t <= 0.992; t += 0.032) pts.push([0, hullKeel(t) - 0.004, sg * t * HL]);
    pts.push([0, hullKeel(0.992) + 0.02, sg * (0.992 * HL + 0.012)]);
    pts.push([0, hullSheer(0.992) + 0.03, sg * (0.992 * HL + 0.014)]);
    b.tube(pts, 0.022, tinned ? PAL.tin : PAL.woodDark, { steps: 24, kind: tinned ? KIND.METAL : KIND.WOOD }, 6);
    const deck = [];
    for (let q = 0; q <= 15; q++) {
      const t = sg * (0.76 + (0.232 * q) / 15);
      const y = hullSheer(t) + 0.012;
      const w = hullHW(t);
      deck.push([new THREE.Vector3(-w, y, t * HL), new THREE.Vector3(0, y + 0.02, t * HL), new THREE.Vector3(w, y, t * HL)]);
    }
    const did = nextId();
    const mendId = nextId();
    // on the old hull half the stern deck has gone: a hole on the leaky one, a sheet of bark pitched over it once patched
    const gone = (i, j) => old && sg < 0 && i < 9 && j === 1;
    b.grid(deck, (i, j) => (gone(i, j) ? (tier === 0 ? null : BARK) : tinned ? PAL.tin : old ? '#8f8371' : '#c9a877'), (i, j) => (gone(i, j) ? mendId : did),
      { kind: (i, j) => (gone(i, j) ? KIND.BIRCH : tinned ? KIND.METAL : KIND.WOOD) });
    // A spruce sprig inlaid up the ridge of each unbroken deck. Both
    // halves follow the camber, leaving the iron plate and repairs clear.
    if (sg > 0 || !old) {
      const wood = tinned ? '#5c625f' : old ? '#574437' : '#713c27';
      const inset = tinned ? '#f6cf85' : old ? '#dbc19a' : '#fae1a4';
      const onDeck = (q, u) => {
        const [left, mid, right] = deck[q];
        const point = mid.clone().lerp(u < 0 ? left : right, Math.abs(u));
        point.y += .002;
        return point;
      };
      const first = old ? 1 : 6;
      for (const side of [-1, 1]) {
        const mark = (cells, colour) => {
          const rows = cells.map(([q, a, c]) => [onDeck(q, side * a), onDeck(q, side * c)]);
          if (sg !== side) for (const row of rows) row.reverse();
          b.grid(rows, () => colour, () => did, { kind: KIND.PLAIN });
        };
        for (let i = first; i < 12; i += 2) {
          mark([[i, .42, .62], [i + 1, .2, .41], [i + 2, .055, .16]], (i - first) % 4 ? inset : wood);
        }
        const rows = Array.from({ length: 15 - first }, (_, i) => first + i);
        mark(rows.map(q => [q, 0, .009 / hullHW(q * .232 / 15 + .76)]), wood);
      }
    }
    if (tier === 1 && sg < 0) {
      const lift = (v) => [v.x, v.y + 0.006, v.z];
      b.tube([deck[0][1], deck[3][1], deck[6][1], deck[9][1]].map(lift), 0.013, PITCH, { id: THIN, flat: true, kind: KIND.PLAIN }, 5);
      b.tube([deck[9][1], deck[9][2]].map(lift), 0.013, PITCH, { id: THIN, flat: true, kind: KIND.PLAIN }, 5);
      b.tube([deck[0][1], deck[0][2]].map(lift), 0.013, PITCH, { id: THIN, flat: true, kind: KIND.PLAIN }, 5);
    }
    if (!old) {
      // a coaming across the deck's open edge, and the plate things bolt down to
      const tc = 0.76;
      b.box(hullHW(tc) * 2 - 0.02, 0.05, 0.035, PAL.woodDark, { pos: [0, hullSheer(tc) + 0.03, sg * tc * HL] });
      const tp = 0.8;
      b.box(0.2, 0.012, 0.2, PAL.iron, { pos: [0, hullSheer(tp) + 0.036, sg * tp * HL], kind: KIND.METAL });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.bolt(sx * 0.075, hullSheer(tp) + 0.046, sg * tp * HL + sz * 0.075, '#2f3038', 0.012);
    }
    if (tinned) {
      for (let q = 0; q < 5; q++) {
        const t = 0.78 + q * 0.045;
        for (const sx of [-1, 1]) b.tack(sx * (hullHW(t) - 0.03), hullSheer(t) + 0.016, t * HL, 0.009, '#6f7678');
      }
    }
  }
  // thwart + seats
  const frame = old ? PAL.woodDark : PAL.wood;
  const across = (z, depth, y, color, th = 0.03) => {
    const t = z / HL;
    b.box(hullHW(t) * 2 - 0.02, th, depth, color, { pos: [0, y, z] });
  };
  across(0.1, 0.075, HULL.D - 0.02, frame);
  for (const z of [HULL.seatZ, HULL.bowSeatZ]) {
    const t = z / HL;
    const w = hullHW(t) * 2 - 0.03;
    b.box(w, 0.03, 0.05, frame, { pos: [0, HULL.seatY, z - 0.14] });
    b.box(w, 0.03, 0.05, frame, { pos: [0, HULL.seatY, z + 0.14] });
    const seat = b.box(w * 0.86, 0.016, 0.25, old ? '#d6c9a8' : '#e4d8ba', { pos: [0, HULL.seatY + 0.004, z], kind: KIND.CANE });
    // Leather selvedges turn over the ends of the cane. Bind each one
    // in three places, with a pale return stitch on the middle whipping.
    for (const side of [-1, 1]) {
      const x = side * w * .415;
      const y = HULL.seatY + .01;
      b.box(.034, .014, .246, old ? '#7d5840' : '#965333', { id: seat, pos: [x, y, z], kind: KIND.LEATHER });
      for (const dz of [-.089, 0, .089]) {
        for (let i = -1; i <= 1; i++) {
          b.beam([x - .017, y + .008, z + dz + i * .008], [x + .017, y + .008, z + dz + i * .008 + .006],
            .004, i === 0 ? '#f5d794' : '#bb8e50', { id: seat, kind: KIND.ROPE }, 5);
        }
      }
    }
    for (const sx of [-1, 1]) for (const dz of [-0.14, 0.14]) b.bolt((sx * w) / 2 - sx * 0.035, HULL.seatY + 0.018, z + dz, '#3a3b44', 0.012);
  }
  // thwart lashed to the gunwales
  for (const sx of [-1, 1]) {
    for (const dz of [-0.02, 0.02]) b.torus(0.04, 0.009, '#d9c79b', { pos: [sx * (hullHW(0.1 / HL) - 0.03), HULL.D - 0.005, 0.1 + dz], rot: [0, 0, 0], id: 0.71, kind: KIND.ROPE }, 8);
  }
  if (!old) {
    // the mast step: a block on the keelson with an iron collar, waiting for a mast
    const z = 0.4;
    const y = HULL.floor + 0.03;
    b.box(0.2, 0.05, 0.2, PAL.woodDark, { pos: [0, y, z] });
    b.torus(0.062, 0.014, PAL.iron, { pos: [0, y + 0.03, z], rot: [Math.PI / 2, 0, 0], kind: KIND.METAL }, 10);
  }
  if (tier >= 3) {
    // floorboards: slats over the ribs, the middle ones longest
    [-0.21, -0.105, 0, 0.105, 0.21].forEach((x, n) => {
      const reach = (Math.abs(x) > 0.15 ? 0.42 : 0.56) * HL;
      b.box(0.088, 0.016, reach * 2, n % 2 ? '#d6c193' : '#c8b184', { pos: [x, HULL.floor + 0.012, 0], kind: KIND.WOOD, axis: 2 });
    });
    for (const z of [-0.36 * HL, 0, 0.36 * HL]) b.box(0.52, 0.012, 0.05, PAL.woodDark, { pos: [0, HULL.floor + 0.024, z] });
  }
  // Hourglass Portage's two ivory fish, swimming bow-ward on a red
  // cedar blaze. Leave repairs, sheathing and the original paint intact.
  // A single strip of coloured cells follows each flank near the stern.
  if (fishBlaze) {
    const profile = [[-.99, .03], [-.83, .03], [-.82, .25], [-.55, .07],
      [-.32, .21], [.06, .28], [.38, .25], [.48, .23], [.67, .15], [.78, .03], [.99, .03]];
    for (const side of [-1, 1]) {
      const id = nextId();
      const strip = profile.map(([x, r]) => {
        const edge = Math.abs(x) > .92 ? .77 : 1;
        return [-edge, -.41 - r, -.41, -.41 + r * .5, -.41 + r, 0, .41 - r, .41, .41 + r * .5, .41 + r, edge].map(y =>
          hullPoint(-.411 + x * .056, side * (old ? .834 + y * .105 : .695 + y * .089), -.004));
      });
      if (side < 0) strip.reverse();
      b.grid(strip, (i, j) => {
        const col = side > 0 ? i : profile.length - 2 - i;
        if (col === 6 && j % 5 === 2) return '#582d20';
        return col >= 2 && col <= 8 && j % 5 >= 1 && j % 5 <= 3 ? '#fff2bd' : '#b43319';
      }, () => id, { kind: KIND.PLAIN });
    }
  }
  const mesh = b.mesh();
  // The hero pass (post.js) takes the world's water out from inside this shape: see PREFILL there.
  mesh.userData.hull = { halfLength: HL, halfBeam: HULL.B / 2, depth: HULL.D, scale: HULL.k };
  return mesh;
}


// The leak: water lying in the bilge. world-view lifts it with canoe.waterLevel.
export function buildBilge(shape) {
  const { HL, hullHW } = shape;
  const b = new Builder(29);
  const pud = [];
  for (let q = 0; q <= 10; q++) {
    const t = -0.42 + (0.8 * q) / 10;
    const w = hullHW(t) * 0.6 * Math.sin(Math.PI * (0.12 + (0.76 * q) / 10)) ** 0.5;
    pud.push([new THREE.Vector3(-w, 0, t * HL), new THREE.Vector3(0, 0, t * HL), new THREE.Vector3(w, 0, t * HL)]);
  }
  const pid = nextId();
  b.grid(pud, () => '#86a5b3', () => pid, { kind: KIND.PLAIN });
  return b.mesh();
}

// Everything a broke paddler owns. crewed: someone kneels amidships (seats 2 and 3 of the rules engine), so the
// loose kit is shoved up against the thwart, out of their way. Left out, it is B2's layout exactly.
export function buildStarterKit(shape, crewed = false, packed = false) {
  const b = new Builder(23);
  // B2 laid it out in a 5.6 m hull, on a floor 6 cm up
  b.root = new THREE.Matrix4().makeTranslation(0, shape.HULL.floor - 0.06, 0).multiply(new THREE.Matrix4().makeScale(1, shape.HULL.D / 0.4, shape.HULL.k));
  const tinZ = crewed ? -0.2 : -0.72;
  const packZ = crewed ? 0.34 : 0.72;
  const gumZ = crewed ? -0.06 : -0.35;
  const patchZ = crewed ? 0.02 : 0.2;
  const cordZ = crewed ? 0.1 : 0.3;
  // bailing tin
  b.cyl(0.07, 0.065, 0.13, PAL.tin, { pos: [0.16, 0.16, tinZ], rot: [0.5, 0.3, 0.9] }, 9);
  // Keep the loose tin at the start of the kit's vertex stream. Lifting it never needs another draw.
  const afterTin = b.p.length / 3;
  // rope coil in the bow
  b.torus(0.13, 0.03, '#d9c79b', { pos: [0, 0.16, 1.95], rot: [Math.PI / 2, 0, 0], kind: KIND.ROPE }, 14);
  b.torus(0.1, 0.028, '#cdb98a', { pos: [0.01, 0.2, 1.95], rot: [Math.PI / 2, 0, 0.6], kind: KIND.ROPE }, 14);
  b.torus(0.075, 0.026, '#d9c79b', { pos: [0.005, 0.24, 1.955], rot: [Math.PI / 2, 0, 1.4], kind: KIND.ROPE }, 12);
  // A real camp bag on the shelf replaces this generic bedroll.
  if (!packed) {
    b.box(0.42, 0.3, 0.3, PAL.canvasSage, { pos: [0, 0.27, packZ], rot: [0, 0.15, 0], kind: KIND.CLOTH });
    for (const sx of [-0.1, 0.1]) b.box(0.035, 0.31, 0.31, PAL.woodDark, { pos: [sx, 0.27, packZ + sx * -0.15], rot: [0, 0.15, 0], kind: KIND.PLAIN }); // pack straps
    b.box(0.44, 0.05, 0.1, PAL.woodDark, { pos: [0, 0.34, packZ], rot: [0, 0.15, 0] });
    b.cyl(0.1, 0.1, 0.5, PAL.cream, { pos: [0, 0.48, packZ], rot: [0, 0.15, Math.PI / 2] }, 9);
    for (const sx of [-0.14, 0.14]) b.cyl(0.104, 0.104, 0.04, PAL.rust, { pos: [sx, 0.48, packZ + sx * -0.15], rot: [0, 0.15, Math.PI / 2] }, 9);
  }
  // spruce-gum tin and a stick, lying about
  b.cyl(0.045, 0.045, 0.06, PAL.ochre, { pos: [-0.15, 0.13, gumZ] }, 8);
  // The painter is tied to the deck, independent of the raised cargo floor.
  // Work in hull space, using the same centre ridge as the deck in buildHull.
  const kitFrame = b.root;
  b.root = null;
  const bow = shape.HL;
  const tie = 0.965 * bow;
  b.tube(
    [
      [0, shape.sheerAt(tie) + 0.032, tie],
      [0.01, shape.sheerAt(bow) + 0.055, bow],
      [0.035, shape.sheerAt(bow) + 0.01, bow + 0.045],
      [0.065, shape.HULL.D, bow + 0.052],
      [0.09, shape.HULL.draft - 0.04, bow - 0.02],
    ],
    0.014,
    '#d9c79b',
    { steps: 12, id: THIN, kind: KIND.ROPE },
    5
  );
  b.root = kitFrame;
  // a tin patch kit and a twist of spare cord
  b.box(0.13, 0.05, 0.09, PAL.tin, { pos: [0.14, 0.125, patchZ], rot: [0, 0.5, 0] });
  b.torus(0.05, 0.013, '#cdb98a', { pos: [-0.17, 0.115, cordZ], rot: [Math.PI / 2, 0, 0.3], kind: KIND.ROPE }, 10);
  const kit = b.mesh();
  kit.name = 'Starter kit';
  kit.userData.afterTin = afterTin;
  return kit;
}

export function showStarterTin(kit, aboard) {
  const start = aboard ? 0 : kit.userData.afterTin;
  if (kit.geometry.drawRange.start !== start) kit.geometry.setDrawRange(start, Infinity);
}

function buildPaddle(accent) {
  const b = new Builder(3);
  const id = nextId();
  const timber = { id, kind: KIND.WOOD, axis: 1 };
  b.cyl(.018, .016, .945, PAL.woodLight, { ...timber, pos: [0, -.4725, 0] }, 12);
  // A carved palm grip with a shoulder blended into the shaft.
  b.sphere(1, PAL.wood, { ...timber, pos: [0, -.01, 0], scale: [.055, .022, .018], axis: 0 }, 16);
  b.sphere(1, PAL.woodLight, { ...timber, pos: [0, -.034, 0], scale: [.031, .041, .017] }, 12);
  for (const y of [-.081, -.853]) {
    b.cyl(.0195, .0195, .041, accent, { id, pos: [0, y, 0], kind: KIND.PAINT }, 12);
    for (const sign of [-1, 1]) {
      b.torus(.018, .0032, '#f5d48c', { id, pos: [0, y + .02 * sign, 0], rot: [Math.PI / 2, 0, 0], kind: KIND.ROPE }, 12, 4);
    }
  }

  // An otter-tail blade, with a raised cedar spine and feathered outer
  // edges. Bend the painted bands to a point on the spine. Keep the
  // original tip and throat stations used by the stroke solver.
  const sections = [
    [.9, .014, .015], [.939, .02, .016], [.978, .037, .014],
    [1.034, .058, .013], [1.102, .076, .012], [1.19, .088, .012],
    [1.26, .087, .011], [1.304, .083, .011], [1.318, .082, .011],
    [1.338, .079, .011], [1.355, .077, .01], [1.406, .068, .01],
    [1.446, .056, .009], [1.472, .037, .006], [1.482, .02, .004], [1.485, .001, 0],
  ];
  const strips = [-1, -.89, -.29, -.15, 0, .15, .29, .89, 1];
  const ribs = sections.map(([along, width, depth], i) => strips.map(u => {
    const point = (i >= 7 && i <= 10 ? .032 : 0) * (1 - Math.abs(u));
    return new THREE.Vector3(width * u, -along - point, depth * (1 - Math.abs(u) ** 1.4));
  }));
  for (const sign of [-1, 1]) {
    const face = ribs.map(row => row.map(v => new THREE.Vector3(v.x, v.y, sign * v.z)));
    if (sign < 0) for (const row of face) row.reverse();
    b.grid(face, (i, j) => {
      if (i === 7 || i === 9) return '#ffedc1';
      if (i >= 10 || i === 8) return accent;
      return [PAL.woodDark, PAL.woodLight, PAL.wood, '#f9d393'][Math.min(j, 7 - j)];
    }, () => id, { axis: 1, kind: i => i >= 7 ? KIND.PAINT : KIND.WOOD });
  }
  return b.mesh();
}

const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _h = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const FLIP = new THREE.Quaternion(1, 0, 0, 0);
const along = new THREE.Vector3();

// A sleeve and a trouser leg hang DOWN. Swinging from +y directly made
// them spin around the vertical as a knee or elbow passed under its joint.
function limb(mesh, from, to, radius) {
  along.subVectors(to, from);
  mesh.position.addVectors(from, to).multiplyScalar(0.5);
  mesh.scale.set(radius, along.length(), radius);
  mesh.quaternion.setFromUnitVectors(DOWN, along.normalize()).multiply(FLIP);
}
// An arm: shoulder to elbow, elbow to hand, and how far short of dead straight it stops.
const ARM_UPPER = 0.28;
const ARM_FORE = 0.27;
const ARM_SLACK = 0.002;
const ARM_REACH = ARM_UPPER + ARM_FORE - ARM_SLACK;
function ik(a, c, l1, l2, hint, elbow, hand) {
  _n.subVectors(c, a);
  const dist = _n.length();
  const d = Math.min(Math.max(dist, 0.05), l1 + l2 - ARM_SLACK);
  _n.divideScalar(dist || 1);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _h.copy(hint).addScaledVector(_n, -hint.dot(_n));
  if (_h.lengthSq() < 1e-6) _h.set(0, -1, 0);
  _h.normalize();
  elbow.copy(a).addScaledVector(_n, x).addScaledVector(_h, h);
  hand.copy(a).addScaledVector(_n, d);
}

// outfit: { coat, toque, legs } colours, so each of a crew of four reads as their own person
// character: one of the four drawings on this rig (data/cast.ts).
export function createPaddler({ coat: coatColor = PAL.ochre, toque = '#a9483a', legs = '#57697b' } = {}, character = 'voyageur') {
  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);
  const dressed = dressAs(character, torso, { coat: coatColor, toque, legs });
  const side = (meshes) => {
    root.add(...Object.values(meshes));
    return { ...meshes, S: new THREE.Vector3(), E: new THREE.Vector3(), H: new THREE.Vector3(), hip: new THREE.Vector3() };
  };
  const L = side(dressed.L);
  const R = side(dressed.R);

  const paddle = buildPaddle(toque);
  root.add(paddle);
  const pm = new THREE.Matrix4();
  const px = new THREE.Vector3();
  const py = new THREE.Vector3();
  const pz = new THREE.Vector3();
  const hint = new THREE.Vector3();

  // pose: { hipY, lean, twist, tilt, handL, handR, kneeL, kneeR, footL, footR, footYaw, elbowL, elbowR, shaft, slideL, slideR }
  // elbowL, elbowR: the way that elbow bends, a direction in the figure's space (left out: out, down and back).
  // shaft: the hands hold a paddle whose shaft runs this way from grip to blade (a unit vector). A hand its arm
  // cannot reach rides up the shaft toward the grip until the arm can, by slideL or slideR at the most: the hand
  // stays on the shaft, and no arm is drawn short of it. Left out: the hands go where they are told, as far as they reach.
  function pose(p) {
    torso.position.set(p.shift ?? 0, p.hipY, 0);
    torso.rotation.set(p.lean, p.twist, p.tilt || 0, 'YXZ');
    torso.updateMatrix();
    // Give the Trapper room to reach across his beard. Draw the chin up
    // and back as the paddle rises, then settle it back into the ruff.
    const load = character === 'trapper' ? p.load ?? 0 : 0;
    if (character === 'trapper') dressed.neck.position.set(0, .53 + .064 * load, -.08 * load);
    dressed.neck.rotation.set(p.nod ?? 0, p.look ?? 0, p.level ?? 0, 'YXZ');
    dressed.neck.updateMatrixWorld();
    if (dressed.hem) {
      // Keep the hanging back of the raincoat closer to vertical than
      // the torso. Gather it above the seat or a folded knee.
      const loose = THREE.MathUtils.smoothstep(p.hipY, .18, .61);
      const flight = p.tailLift ?? 0;
      dressed.hem.scale.set(1 + .18 * loose, 1 + (4 - 3.65 * flight) * loose, 1 + .42 * loose);
      dressed.hem.rotation.set(-.76 * loose * p.lean, -.58 * loose * p.twist, -.52 * loose * (p.tilt || 0));
      dressed.hem.updateMatrixWorld();
    }
    for (const [s, sg, hand, knee, foot, bend, slide] of [
      [L, 1, p.handL, p.kneeL, p.footL, p.elbowL, p.slideL],
      [R, -1, p.handR, p.kneeR, p.footR, p.elbowR, p.slideR],
    ]) {
      s.S.set(sg * 0.2, 0.43, 0).applyMatrix4(torso.matrix);
      if (slide > 0) {
        // Out of reach: up the shaft to the nearest place the arm reaches (or the nearest there is).
        _n.subVectors(hand, s.S);
        const over = _n.lengthSq() - ARM_REACH * ARM_REACH;
        const down = _n.dot(p.shaft);
        if (over > 0 && down > 0) hand.addScaledVector(p.shaft, -Math.min(slide, down - Math.sqrt(Math.max(0, down * down - over))));
      }
      if (bend) hint.copy(bend);
      else hint.set(sg * 0.5, -1, -0.45);
      ik(s.S, hand, ARM_UPPER, ARM_FORE, hint, s.E, s.H);
      if (load) {
        // Under the sheepskin the top shoulder rolls forward and the
        // sleeve bows out around the collar. In the well it also has to
        // reach the higher grip without leaving the mitten behind.
        const bow = load * (sg > 0 ? p.gripL : p.gripR);
        if (p.well && bow > 0) s.H.copy(hand);
        s.S.x += sg * .119 * bow;
        s.S.y -= .03 * bow;
        s.S.z += .066 * bow;
        s.E.x += sg * .087 * bow;
        s.E.y -= (p.well ? .024 : .05) * bow;
        s.E.z += (.108 * p.extension + (p.well ? .042 : 0)) * bow;
      }
      limb(s.upper, s.S, s.E, 0.058);
      limb(s.fore, s.E, s.H, 0.05);
      s.elbow.position.copy(s.E);
      s.mitt.position.copy(s.H);
      s.mitt.scale.setScalar(0.062);
      s.mitt.rotation.set(sg > 0 ? p.wristL ?? 0 : p.wristR ?? 0, 0, 0);
      bendSleeve(s);
      const bootZ = foot.z + 0.045 * Math.cos(p.footYaw || 0);
      if (!p.trailHeight && p.sole) {
        // The sole is 5 cm below the boot's origin. Put its whole plane against
        // the slope, sharing the difference between thigh and shin.
        const n = p.sole;
        const rise = (0.05 - n.x * foot.x - n.z * bootZ) / n.y - 0.05;
        foot.y += rise;
        knee.y += rise * 0.5;
      }
      s.hip.set(sg * 0.09 + (p.shift ?? 0), p.hipY + 0.03, sg * (p.hipSwing ?? 0));
      if (p.bend || p.trailHeight) bendKnee(s.hip, knee, foot, p.bend, p.trailHeight);
      limb(s.thigh, s.hip, knee, 0.075);
      limb(s.shin, knee, foot, 0.062);
      s.knee.position.copy(knee);
      // A kneeling paddler rests the cloth flat against the floor.
      if (p.hipY < .1) {
        s.knee.quaternion.identity();
        s.knee.scale.set(.075, .063, .075);
      } else {
        s.knee.quaternion.copy(s.thigh.quaternion).slerp(s.shin.quaternion, .5);
        s.knee.scale.setScalar(.075);
      }
      if (p.trailHeight) continue;
      s.boot.position.set(foot.x, foot.y - 0.01, bootZ);
      if (p.sole) s.boot.quaternion.setFromUnitVectors(UP, p.sole);
      else s.boot.rotation.set(0, p.footYaw || 0, 0);
      const pitch = sg > 0 ? p.pitchL : p.pitchR;
      if (pitch) s.boot.rotateX(pitch);
    }
  }

  // paddle: grip point G, blade aimed at A, blade face turned by `feather` (0 = square to travel)
  function setPaddle(G, A, feather = 0) {
    py.subVectors(G, A).normalize(); // local +Y points from blade to grip
    pz.set(Math.sin(feather) * 0.0, Math.sin(feather), Math.cos(feather));
    pz.addScaledVector(py, -pz.dot(py)).normalize();
    px.crossVectors(py, pz).normalize();
    pm.makeBasis(px, py, pz);
    paddle.quaternion.setFromRotationMatrix(pm);
    paddle.position.copy(G);
  }

  // every piece of a figure is the crew's: the pen draws its edge against anything else as a contour
  root.traverse((object) => object.layers.enable(CREW_LAYER));
  return { root, pose, setPaddle, paddle, L, R, stance: dressed.stance };
}

// The stroke, as keys round one cycle, paddling on the figure's left (+x; the right mirrors it). Each key:
// [phase, grip x, y, z, aim x, y, z, feather, reach]. The blade lies 1.19 m down the shaft from the grip toward
// the aim. The blade goes in ahead of the knees with the paddler leaning in, is drawn back square along the hull
// to the hip, comes out, turns flat and swings forward low over the water, a little quicker than it was pulled.
// The top hand works out ahead of the chin, never back beside the head: through the pull it pushes forward and
// down while the lower hand draws back to the hip, so the shaft swings about a point between the two hands, as a
// paddle does. The hands stay on the shaft and the lower one rides above the gunwale; the shaft crosses the
// gunwale outboard. `reach` is 1 at the catch and 0 at the exit: the torso leans and turns with it.
export const STROKE_PULL = 0.6;
const STROKE_KEYS = [
  [0, 0.15, 0.62, 0.39, 0.6, -0.38, 0.7, 0, 1], // the catch: blade buried ahead of the knees
  [0.17, 0.16, 0.63, 0.41, 0.63, -0.4, 0.45, 0, 0.8],
  [0.32, 0.17, 0.62, 0.42, 0.65, -0.4, 0.12, 0, 0.5],
  [0.49, 0.18, 0.59, 0.42, 0.67, -0.39, -0.15, 0, 0.2],
  [STROKE_PULL, 0.19, 0.56, 0.41, 0.78, -0.28, -0.27, 0.5, 0], // the exit, at the hip
  [0.69, 0.16, 0.5, 0.37, 1.02, 0.03, -0.15, 1.5, 0.1], // lifted out behind, turned flat
  [0.8, 0.13, 0.5, 0.36, 1.05, 0.06, 0.3, 1.5, 0.5], // carried forward low and wide
  [0.9, 0.14, 0.56, 0.38, 0.95, -0.12, 0.78, 0.8, 0.9], // over the catch, at its furthest forward
  [0.96, 0.15, 0.6, 0.39, 0.74, -0.26, 0.76, 0.2, 0.97], // dropping in
];
// The elbow of the arm whose hand is on the grip bends forward, out ahead of the chest, a little down and to its
// own side: that arm reaches across the body and has to pass in front of it. [x for the left arm, y, z].
const TOP_ELBOW = [0.25, -0.3, 1];
// The lower arm's elbow bends out, back and this much down.
const LOW_ELBOW_DOWN = -1;
// Late in the pull and at the exit it bends this much less far down: on the ribbed hull the elbow crossed the
// gunwale 2 mm low as the blade came out.
const LOW_ELBOW_LIFT = 0.12;
// The hull's half beam the keys are drawn for, and the lower hand's place down the shaft from the grip.
const STROKE_BEAM = 0.38;
const STROKE_LOW_HAND = 0.5;
/** The gunwale's height above the figure's seat the keys are drawn for. */
const STROKE_GUNWALE = 0.1;
const strokeKey = new Array(8).fill(0);
// How far behind and ahead of the figure the blade reaches along the stroke, metres.
const STROKE_SPAN = [-0.28, 0.78];
// Beside an outrigger's deck: the grip further out and higher, held between these two distances ahead of the figure
// (the shaft stands nearly upright there, close along the hull's side), the lean out over the gunwale, and the
// paddle's tip from its grip.
const STROKE_WELL_GRIP = 0.16;
const STROKE_WELL_LIFT = 0.12;
const STROKE_WELL_GRIP_AHEAD = [0.08, 0.22];
const STROKE_WELL_LEAN = 0.24;
const PADDLE_TIP = 1.485;
// Below this effort, on its way to rest across the gunwales, the paddle is left to the canoe view to slide in.
const STROKE_WELL_HOLD = 0.3;
// Laid across the gunwales, the hands hold the shaft this far down it from the grip: the one nearer the grip, the other.
const REST_HOLD = [0.22, 0.78];
// Grip spacing and elbow room while the blade is resting across the rails.
const LAP_SPACING = [0, .012, .035, -.013];
const LAP_ELBOW = [-.24, .23, .24, -.20];
// A paddle laid across the gunwales lies this high above the figure's seat, and at least this far over the rail
// where it crosses it (a bow seat's rail stands higher than a stern seat's).
const REST_HEIGHT = 0.14;
const REST_OVER_RAIL = 0.035;
/** The resting paddle's grip and blade ends, for a figure whose rail is `rail` above its origin (left out: low). */
const restHeight = (rail) => Math.max(REST_HEIGHT, (rail ?? 0) + REST_OVER_RAIL);
// Half way between resting and working, the paddle is lifted this much: over the gunwale, not through it.
const REST_LIFT = 0.1;
// A change of sides carries the paddle across the bow, low: halfway it lies level and points straight ahead, the
// grip at the lap this far above the figure's origin and this far ahead of it, the blade a touch higher than the grip.
const CARRY_HEIGHT = 0.44;
const CARRY_AHEAD = 0.26;
const CARRY_ELEVATION = 0.03;
// For each metre the paddle is carried higher than the lap, the grip is held this much further ahead.
const CARRY_AHEAD_HIGHER = 0.6;
// Carried across while it is being laid down or taken up, the paddle lies lower: the further hand holds this much nearer the grip.
const CARRY_HOLD_IN = 0.06;
// The hands change places on the shaft as it lies ahead: each passes on its own side of it, this far apart.
const CARRY_PASS = 0.11;
// The blade's middle, down the shaft from the grip.
const BLADE_ALONG = 1.19;
// A hand whose arm cannot reach its place on the shaft rides up it toward the grip, this far at the most. The
// stroke is drawn for the voyageur's shoulders: a kneeler with narrower or higher ones (the scout, the angler) is
// up to 1 cm short of the lower hand's place as the blade swings forward, and holds the shaft that much higher.
const SHAFT_SLIDE = 0.03;

/** The stroke at `phase` 0..1: the keys joined by a smooth curve round the cycle (Catmull-Rom, by phase). */
function strokeAt(phase) {
  const count = STROKE_KEYS.length;
  const u = ((phase % 1) + 1) % 1;
  let index = 0;
  while (index < count - 1 && STROKE_KEYS[index + 1][0] <= u) index += 1;
  const at = (offset) => {
    const whole = index + offset;
    const wrapped = ((whole % count) + count) % count;
    return [STROKE_KEYS[wrapped], STROKE_KEYS[wrapped][0] + Math.floor(whole / count)];
  };
  const [k0, t0] = at(-1);
  const [k1, t1] = at(0);
  const [k2, t2] = at(1);
  const [k3, t3] = at(2);
  const span = t2 - t1;
  const t = (u - t1) / span;
  const t2t = t * t;
  const t3t = t2t * t;
  const h00 = 2 * t3t - 3 * t2t + 1;
  const h10 = t3t - 2 * t2t + t;
  const h01 = -2 * t3t + 3 * t2t;
  const h11 = t3t - t2t;
  for (let value = 1; value < 9; value += 1) {
    const m1 = ((k2[value] - k0[value]) / (t2 - t0)) * span;
    const m2 = ((k3[value] - k1[value]) / (t3 - t1)) * span;
    strokeKey[value - 1] = h00 * k1[value] + h10 * m1 + h01 * k2[value] + h11 * m2;
  }
  return strokeKey;
}

// The paddler and the paddle, posed for the canoe or for the shore. The model faces +z.
export function createCrew(outfit, character) {
  const paddler = createPaddler(outfit, character);

  // working vectors for the stroke
  const G = new THREE.Vector3();
  const A = new THREE.Vector3();
  const Gi = new THREE.Vector3();
  const Ai = new THREE.Vector3();
  const handL = new THREE.Vector3();
  const handR = new THREE.Vector3();
  const kneeL = new THREE.Vector3(0.15, 0.06, 0.37);
  const kneeR = new THREE.Vector3(-0.15, 0.06, 0.37);
  const footL = new THREE.Vector3(0.13, -0.2, 0.62);
  const footR = new THREE.Vector3(-0.13, -0.2, 0.62);
  const sKneeL = new THREE.Vector3();
  const sKneeR = new THREE.Vector3();
  const sFootL = new THREE.Vector3();
  const sFootR = new THREE.Vector3();
  const bladeWorld = new THREE.Vector3();
  const elbowL = new THREE.Vector3();
  const elbowR = new THREE.Vector3();
  // kneeling, bailing and sleeping
  const kKneeL = new THREE.Vector3();
  const kKneeR = new THREE.Vector3();
  const kFootL = new THREE.Vector3();
  const kFootR = new THREE.Vector3();
  const scoop = new THREE.Vector3();
  const toss = new THREE.Vector3();
  const tinAt = new THREE.Vector3();
  const brace = new THREE.Vector3();
  let tin = null; // the bailing tin in hand: built the first time this one bails
  const bailingTin = () => {
    if (!tin) {
      const b = new Builder(31);
      b.cyl(0.07, 0.065, 0.13, PAL.tin, { pos: [0, 0, 0] }, 9);
      b.cyl(0.072, 0.072, 0.012, PAL.cream, { pos: [0, 0.064, 0] }, 9);
      b.cyl(0.061, 0.061, 0.004, PAL.inkBlue, { pos: [0, 0.071, 0] }, 9);
      tin = b.mesh();
      tin.layers.enable(CREW_LAYER);
      paddler.root.add(tin);
    }
    return tin;
  };

  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  return {
    root: paddler.root,
    paddler,
    // seated: phase 0..1 of one stroke, effort 0..1 (0 = paddle resting across the gunwales), side ±1
    // dt: kept for callers, unused (a change of sides is `more.cross`, the caller's to time).
    // more: { kneel: 0|1 (knees on the floor, heels tucked under: the two places between the seats),
    //         cross: 0..1 through a change of sides, coming over from the other side to `side` (left out: settled),
    //         carry: how high the paddle is carried across, above the figure's origin (left out: at the lap),
    //         floor: metres from the figure's origin down to the hull floor,
    //         bail: 0..1 with bailPhase 0..1 (scooping the bilge over the side with a tin, paddle laid down),
    //         sleep: 0..1 (slumped forward, hands in the lap),
    //         rail: the gunwale above the figure's origin where a paddle laid across it lies (left out: low) }
    // At rest (effort 0) the paddle lies across the gunwales with its blade out on `side`.
    // returns { inWater, blade: world position of the blade, pull } for splashes
    paddle(dt, phase, effort, side, more = null) {
      // Back aboard, the paddle is in the hands again, wherever it was left.
      if (paddler.paddle.parent !== paddler.root) paddler.root.add(paddler.paddle);
      paddler.paddle.visible = true;
      const kneel = more?.kneel ?? 0;
      const bail = more?.bail ?? 0;
      const doze = more?.sleep ?? 0;
      const s = side >= 0 ? 1 : -1;
      const pour = more?.bailSide ?? s;
      const cross = Math.min(1, Math.max(0, more?.cross ?? 1));
      const pull = phase < STROKE_PULL;
      // stroke pose (paddler-local), from the keys round the cycle: grip, aim, feather, reach
      const key = strokeAt(phase);
      // A wider hull puts the blade further out, so the shaft still crosses the gunwale above it.
      const wider = (more?.beam ?? STROKE_BEAM) - STROKE_BEAM;
      // A higher gunwale takes the lower hand up the shaft, so it and its forearm stay above it.
      const higher = Math.max(0, (more?.gunwale ?? STROKE_GUNWALE) - STROKE_GUNWALE);
      // Drawn first for the figure's left (+x), and turned to the side the paddle works on further down.
      G.set(key[0] + wider * 0.3, key[1], key[2]);
      A.set(key[3] + wider * 1.8, key[4], key[5]);
      // Short of an outrigger's deck ahead or behind, the stroke is drawn in to keep the blade off its end.
      const [nearest, furthest] = more?.span ?? STROKE_SPAN;
      const fore = Math.min(1, furthest / STROKE_SPAN[1]);
      const aft = Math.min(1, nearest / STROKE_SPAN[0]);
      G.z *= G.z > 0 ? fore : aft;
      A.z *= A.z > 0 ? fore : aft;
      // Beside an outrigger's deck the blade works in the well: the grip goes out over the gunwale and the shaft
      // stands nearly upright, its tip short of the deck's inner edge (`well`, out from the figure's centre).
      const well = more?.well ?? 0;
      if (well > 0) {
        G.x += STROKE_WELL_GRIP;
        G.y += STROKE_WELL_LIFT;
        // The hands stay ahead of the shoulders, so the elbows keep off whatever stands behind the kneeler.
        G.z = Math.min(Math.max(G.z, STROKE_WELL_GRIP_AHEAD[0]), STROKE_WELL_GRIP_AHEAD[1]);
      }
      // A shortened outrigger stroke pulls the grip into the Trapper’s
      // face. Keep its blade aim between the spars and tip the shaft
      // forward at the grip, a little farther in the raised well pose.
      if (character === 'trapper' && more?.span) {
        // Let the paddle clear the rack before reaching forward.
        G.z += (key[2] + (well ? .025 : 0) - G.z) * smooth(.1, .5, effort);
      }
      // rest pose: paddle across the gunwales, its blade out on the side it works on, so laying it down and taking it
      // up never swings it across the canoe. At rest it is the rest pose exactly, whatever the crew's stroke clock
      // is doing. On the way down and up it starts and lands gently, and is lifted a little: over the gunwale it
      // rests on, not through it.
      const working = effort > 0 ? smooth(0, 1, effort) : 0;
      const laid = restHeight(more?.rail);
      const stow = more?.bailSide ? 0.28 * bail : 0;
      Gi.set(-0.5, laid, 0.4 + stow);
      Ai.set(0.95, laid - 0.02, 0.44 + stow);
      if (working > 0) {
        const over = REST_LIFT * 4 * working * (1 - working);
        G.lerp(Gi, 1 - working);
        A.lerp(Ai, 1 - working);
        G.y += over;
        A.y += over;
      } else {
        G.copy(Gi);
        A.copy(Ai);
      }
      // In an outrigger's well the paddle's tip stays short of the deck's inner edge, paddling and while it is laid
      // down or taken up: the shaft is turned nearer upright. Laid across the gunwales, the canoe view slides it in.
      if (well > 0 && working > 0) {
        _v.subVectors(A, G).normalize();
        const room = (well - Math.sign(_v.x) * G.x) / PADDLE_TIP;
        if (room > 0 && Math.abs(_v.x) > room) {
          // Turned toward upright, never further fore or aft: the stroke stays between the spars.
          _v.set(Math.sign(_v.x) * room, (_v.y < 0 ? -1 : 1) * Math.sqrt(Math.max(0, 1 - room * room - _v.z * _v.z)), _v.z);
          _h.copy(G).addScaledVector(_v, 1.19);
          A.lerp(_h, smooth(0, STROKE_WELL_HOLD, effort));
        }
      }
      // A change of sides: the same pose on the far side (cross 0) is swung round the bow to this side (cross 1),
      // whether the paddle is working, resting or between the two. The shaft turns about the grip, level and
      // pointing straight ahead halfway, while the grip comes to the lap and across: hands low, close to the body,
      // the blade never over the head and never through the hull.
      // `lead` is the side the body leans and turns to: it follows the paddle across.
      let lead = s;
      let carried = 0;
      const eased = cross < 1 ? smooth(0, 1, cross) : 1;
      if (cross < 1) {
        carried = Math.sin(Math.PI * eased);
        _v.subVectors(A, G).normalize();
        const azimuth = Math.atan2(_v.z, _v.x);
        const elevation = Math.asin(_v.y);
        const turned = Math.PI - azimuth - (Math.PI - 2 * azimuth) * eased;
        const raised = elevation + (CARRY_ELEVATION - elevation) * carried;
        lead = -s * Math.cos(Math.PI * eased);
        // Carried higher (over a chest, or a bow seat's high stem), it is held further ahead: clear of the chin.
        const height = more?.carry ?? CARRY_HEIGHT;
        const ahead = CARRY_AHEAD + Math.max(0, height - CARRY_HEIGHT) * CARRY_AHEAD_HIGHER;
        G.set(-G.x * Math.cos(Math.PI * eased), G.y + (height - G.y) * carried, G.z + (ahead - G.z) * carried);
        A.set(Math.cos(raised) * Math.cos(turned), Math.sin(raised), Math.cos(raised) * Math.sin(turned)).multiplyScalar(BLADE_ALONG).add(G);
      }
      // Drawn for the figure's left so far: now turned to the side the paddle works on.
      G.x *= s;
      A.x *= s;
      // Carried across, the blade lies flat.
      const feather = (key[6] + (1.5 - key[6]) * carried) * effort + (1 - effort) * 1.5;
      paddler.setPaddle(G, A, feather);
      // hands: top hand on the grip, lower hand down the shaft, above the gunwale
      _v.subVectors(A, G).normalize();
      // Laid across the gunwales, both hands simply hold the shaft, each on its own side of the lap. Taking the
      // paddle up, they slide to their working hold: no hand lets go, and none jumps.
      // Carried across the bow the paddle points ahead: no hand is further down it than an arm reaches.
      // In an outrigger's well the shaft stands nearly upright until the paddle is almost down: the hands slide to
      // their resting hold only then (sliding sooner, the lower hand went down the shaft into the cargo rack).
      const held = well > 0 ? smooth(0, STROKE_WELL_HOLD, effort) : working;
      // The lower kneeling seats leave room to rest a hand a little
      // nearer the centre of the shaft. Rejoin the stroke at the catch.
      const station = more?.seat ?? 0;
      const lap = (1 - held) * (1 - bail) * (1 - doze);
      const inset = LAP_SPACING[station] * lap;
      const upper = REST_HOLD[0] * (1 - held) + inset;
      // In the narrow well, slide the lower mitten up the shaft just
      // above the fishing rig as the Trapper takes the weight.
      const rise = well > 0 && character === 'trapper' ? .06 * smooth(.3, .75, effort) : 0;
      const settled = REST_HOLD[1] + (STROKE_LOW_HAND - higher - rise - REST_HOLD[1]) * held;
      // The hold is drawn in early in the carry: at half effort a hand was 9 cm off the shaft, at arm's length.
      const lower = settled - inset + (Math.min(settled, STROKE_LOW_HAND - higher - CARRY_HOLD_IN * (1 - working)) - settled) * smooth(0, 0.4, carried);
      const top = s >= 0 ? handR : handL;
      const low = s >= 0 ? handL : handR;
      // How far down the shaft from the grip each hand holds: it can ride up that far and no further (`pose`).
      let topAlong = upper;
      let lowAlong = lower;
      if (cross < 1) {
        // Changing sides the hands change places. The one that held the shaft slides up to the grip: it is the top
        // hand now. The one that held the grip slides down to where the other was. They pass half way, the left
        // hand on the left of the shaft and the right on its right, so a change called back runs back the same way.
        const slid = smooth(0.2, 0.8, eased);
        _h.set(1, 0, 0).addScaledVector(_v, -_v.x).multiplyScalar((CARRY_PASS / 2) * carried * carried * working);
        topAlong = upper + (lower - upper) * (1 - slid);
        lowAlong = upper + (lower - upper) * slid;
        top.copy(G).addScaledVector(_v, topAlong).addScaledVector(_h, s >= 0 ? -1 : 1);
        low.copy(G).addScaledVector(_v, lowAlong).addScaledVector(_h, s >= 0 ? 1 : -1);
      } else {
        top.copy(G).addScaledVector(_v, upper);
        low.copy(G).addScaledVector(_v, lower);
      }
      // Each elbow bends by what its hand is doing: the hand on the grip reaches across in front of the chest, its
      // elbow forward; the other pulls, its elbow out, down and back. Changing sides, the two trade places.
      const gripR = effort * (s >= 0 ? eased : 1 - eased);
      const gripL = effort * (s >= 0 ? 1 - eased : eased);
      // As the blade leaves the water the lower arm's elbow passes out over the gunwale: it is lifted a touch just then.
      const lowDown = LOW_ELBOW_DOWN + LOW_ELBOW_LIFT * smooth(0.4, 0.5, phase) * (1 - smooth(0.62, 0.68, phase));
      elbowL.set(0.5 + (TOP_ELBOW[0] - 0.5) * gripL, lowDown + (TOP_ELBOW[1] - lowDown) * gripL, -0.45 + (TOP_ELBOW[2] + 0.45) * gripL);
      elbowR.set(-0.5 - (TOP_ELBOW[0] - 0.5) * gripR, lowDown + (TOP_ELBOW[1] - lowDown) * gripR, -0.45 + (TOP_ELBOW[2] + 0.45) * gripR);
      // One elbow rests out and the other tucks beside the ribs.
      // Alternate the relaxed arm with the side of the paddle.
      elbowL.x += lap * (.12 * s + LAP_ELBOW[station]);
      elbowR.x += lap * (.12 * s - LAP_ELBOW[station]);
      const reach = key[7];
      // Load the blade on entry, unwind through the pull, then sit up
      // for the exit. Ease the shoulders ahead into the next catch. Keep
      // the shortened stroke between an outrigger's spars as drawn.
      const drive = well > 0 ? 0 : working * (1 - carried);
      const press = smooth(0.06, 0.23, phase) * (1 - smooth(0.23, 0.385, phase));
      const release = smooth(0.585, 0.715, phase) * (1 - smooth(0.715, 0.96, phase));
      let lean = 0.1 + effort * (0.06 + 0.12 * reach) - 0.055 * release * drive;
      let twist = -lead * (effort * (0.34 * (reach - 0.5)) + drive * (0.035 * press - 0.05 * release));
      // Working in an outrigger's well, the kneeler leans out over the gunwale.
      let tilt = -lead * (effort * (well > 0 ? 0.05 + STROKE_WELL_LEAN : 0.05) + drive * (0.009 * press - 0.025 * release));
      if (bail > 0) {
        // dip the tin between the knees, lift it, tip it over the side; the other hand braces on the far gunwale
        const u = more.bailPhase ?? 0;
        const up = u < 0.45 ? 1 - smooth(0, 0.35, u) : smooth(0.45, 0.8, u); // 0 in the bilge, 1 over the side
        scoop.set(-pour * 0.02, -0.1, 0.42);
        toss.set(pour * 0.5, more?.bailSide ? 0.32 : 0.2, 0.26);
        tinAt.lerpVectors(scoop, toss, up);
        tinAt.y += 0.1 * Math.sin(up * Math.PI);
        brace.set(-pour * 0.4, 0.1, 0.3);
        (pour >= 0 ? handL : handR).lerp(tinAt, bail);
        (pour >= 0 ? handR : handL).lerp(brace, bail);
        lean += (0.5 - 0.34 * up - lean) * bail;
        twist += (pour * 0.3 * up - twist) * bail;
        tilt *= 1 - bail;
      }
      if (doze > 0) {
        handL.lerp(_h.set(0.13, 0.1, 0.3), doze);
        handR.lerp(_h.set(-0.13, 0.1, 0.3), doze);
        lean += (0.46 - lean) * doze;
        twist *= 1 - doze;
        tilt += (0.1 - tilt) * doze;
      }
      // Beside an outrigger's deck the shaft stands nearly upright, and riding up it would not bring it nearer: left as it was.
      const onShaft = well > 0 ? 0 : (1 - bail) * (1 - doze);
      if (kneel > 0) {
        // knees down on the floor ahead, heels tucked under: thigh and shin keep their standing lengths
        const down = Math.max(-0.3, 0.085 - (more.floor ?? 0.3));
        kKneeL.set(0.15, down, 0.27);
        kKneeR.set(-0.15, down, 0.27);
        kFootL.set(0.13, down + 0.02, -0.06);
        kFootR.set(-0.13, down + 0.02, -0.06);
      }
      // Keep the eyes up through the drive. Sight down the coming turn
      // and glance down to follow the tin as the bilge is scooped dry.
      const awake = (1 - bail) * (1 - doze);
      const steering = (more?.steering ?? 0) * awake;
      const roll = working * awake * (0.12 + 0.23 * feather);
      paddler.pose({
        hipY: 0.02,
        lean,
        twist,
        tilt,
        look: -0.76 * twist * awake - 0.38 * steering + 0.09 * lead * working * awake,
        nod: -0.72 * (lean - 0.1) * awake + 0.135 * bail + 0.1 * doze,
        level: -0.65 * tilt * awake + 0.055 * steering,
        load: working * awake,
        well, gripL, gripR, extension: smooth(.28, .98, reach),
        wristL: -roll - 0.27 * gripL * awake,
        wristR: -roll - 0.27 * gripR * awake,
        handL,
        handR,
        elbowL,
        elbowR,
        kneeL: kneel > 0 ? kKneeL : kneeL,
        kneeR: kneel > 0 ? kKneeR : kneeR,
        footL: kneel > 0 ? kFootL : footL,
        footR: kneel > 0 ? kFootR : footR,
        // On the paddle a hand rides up the shaft sooner than hang short of it. Bailing or asleep the hands are off it.
        // `_v` is the shaft's way, grip to blade, and is not touched before the pose reads it.
        shaft: _v,
        slideL: Math.min(SHAFT_SLIDE, s >= 0 ? lowAlong : topAlong) * onShaft,
        slideR: Math.min(SHAFT_SLIDE, s >= 0 ? topAlong : lowAlong) * onShaft,
      });
      if (bail > 0.02) {
        // the tin rides in the hand that holds it, and tips outward at the top of the lift
        const held = (pour >= 0 ? paddler.L : paddler.R).H;
        const tipped = smooth(0.74, 0.9, more.bailPhase ?? 0) * (1 - smooth(0.94, 1, more.bailPhase ?? 0));
        const mesh = bailingTin();
        mesh.visible = true;
        mesh.position.set(held.x, held.y - 0.04, held.z);
        mesh.rotation.set(0, 0, -pour * 1.9 * tipped * bail);
      } else if (tin) {
        tin.visible = false;
      }
      // blade tip in world space
      bladeWorld.copy(G).addScaledVector(_v, 1.3);
      paddler.root.localToWorld(bladeWorld);
      return { inWater: pull && effort > 0.5, blade: bladeWorld, pull: effort * (pull ? Math.sin((phase / STROKE_PULL) * Math.PI) : 0) };
    },
    // Left in the canoe while its paddler is ashore: laid across the gunwales as it rests aboard, in `holder`, a
    // group placed where the paddler sits. restSide -1 lays the blade out to the seat's right. rail: the gunwale's
    // height there above the seated figure's origin.
    leave(holder, restSide = 1, rail = 0) {
      if (paddler.paddle.parent !== holder) holder.add(paddler.paddle);
      paddler.paddle.visible = true;
      const laid = restHeight(rail);
      Gi.set(-0.5 * restSide, laid, 0.4);
      Ai.set(0.95 * restSide, laid - 0.02, 0.44);
      paddler.setPaddle(Gi, Ai, 1.5);
    },
    // ashore, empty-handed or with a tool in the right hand: the paddle stays in the canoe. Standing still is
    // still: no breath, no turn of the shoulders. t: kept for callers, unused. stride: radians of the walk cycle,
    // moving 0..1. lying 0..1: stretched out flat, for a sleeper (the caller lays the figure down). holding: a tool
    // is in the right hand, carried a little forward and up. jump: { trail, tuck, arms, crouch }, each 0..1 (see
    // look/jump-pose.ts): the legs trailing from the push, the knees drawn up, the arms thrown up, and the knees
    // giving over planted feet on landing. Left out, or all 0: the figure stands and walks exactly as it did.
    stand(t, stride = 0, moving = 0, lying = 0, holding = false, jump = null, sole = null, shore = null, run = 0, bank = 0, sitting = 0, height) {
      if (tin) tin.visible = false;
      if (paddler.paddle.parent === paddler.root) paddler.paddle.visible = false;
      const up = 1 - lying;
      const trail = jump ? jump.trail * up : 0;
      const tuck = jump ? jump.tuck * up : 0;
      const arms = jump ? jump.arms * up : 0;
      const crouch = jump ? jump.crouch * up : 0;
      // Keep each figure's resting stance. At speed the shoulders and
      // pelvis counter-rotate, and weight settles over the supporting boot.
      // Suppress the stride through the tuck and the compression on landing.
      const stance = paddler.stance;
      const rest = up * (1 - moving) * (1 - Math.max(trail, tuck, arms, crouch));
      const planted = up * (1 - moving) * (1 - Math.max(trail, tuck));
      const step = stance.step * planted;
      const gait = moving * up * (1 - 0.7 * trail - 0.76 * tuck) * (1 - 0.8 * crouch);
      const ground = gait * (1 - (shore?.kneel ?? 0));
      const turn = bank * ground;
      const spread = stance.spread * planted - (0.014 + 0.021 * run) * gait;
      const support = Math.cos(stride);
      const swing = Math.sin(stride);
      const weight = support * ground;
      const push = Math.cos(2 * stride);
      const dip = ((0.023 - 0.008 * run) * push - 0.032 - run * (0.018 + 0.053 * push)) * ground;
      const shift = weight * (0.023 - 0.011 * run);
      const lean = (0.03 + (0.044 + 0.115 * run) * gait) * up + 0.16 * trail - 0.04 * tuck + 0.26 * crouch + stance.lean * rest;
      const wind = -(0.1 + run * 0.067) * Math.sin(stride + 0.13) * ground;
      const tilt = -0.028 * weight + 0.107 * turn;

      // Each hand follows its opposite foot with a little delay. A runner
      // pumps bent elbows and drives the free hand towards the chest. The
      // other hand shortens its arc under the weight of a carried tool.
      const pump = Math.sin(stride - 0.12);
      const arc = (0.184 + 0.092 * run) * gait * pump;
      const high = 0.061 + 0.068 * run;
      const handsY = 0.74 + dip + (0.044 + 0.113 * run) * gait - 0.17 * crouch;
      const ahead = 0.06 * up - 0.08 * lying + (0.017 + 0.069 * run) * gait + 0.16 * crouch;
      const width = 0.27 + (0.032 + stance.spread * 0.62) * gait;
      const carry = Number(holding) * up;
      const armR = arms * (1 - 0.6 * carry);
      const short = 1 - 0.72 * carry;
      handL.set(shift + width + 0.03 * arms, handsY + high * gait * pump + 0.4 * arms, ahead + arc + 0.3 * arms);
      handR.set(shift - width + 0.01 * carry - 0.03 * armR, handsY + 0.08 * carry - high * gait * pump * short + 0.4 * armR,
        ahead + 0.12 * carry - arc * short + 0.3 * armR);
      handL.addScaledVector(_h.fromArray(stance.left), rest);
      handR.addScaledVector(_h.fromArray(stance.right), rest * (1 - carry));
      const elbowOut = 0.5 - 0.3 * gait;
      // The angler carries the creel behind the left elbow.
      const creel = character === 'angler' ? (.06 + .36 * run) * ground : 0;
      elbowL.set(elbowOut + creel, -1, -0.45 - 0.65 * gait);
      elbowR.set(-elbowOut, -1, -0.45 - 0.65 * gait);

      // The legs trail behind from the push, draw up under the body and
      // reach out for the ground. Keep a lead leg through a running leap.
      const kneeY = 0.03 * trail + 0.16 * tuck - 0.06 * crouch;
      const kneeZ = -0.07 * trail + 0.22 * tuck + 0.2 * crouch;
      const footY = 0.06 + 0.12 * trail + 0.22 * tuck;
      const footZ = -0.1 * lying - 0.24 * trail + 0.05 * tuck;
      sFootL.set(0.11 + spread, footY, footZ);
      sFootR.set(-0.12 - spread, footY, footZ + 0.06 * (1 - moving) * up + step);
      const fit = height && sole && !sitting && !lying && !trail && !tuck && !shore?.kneel;
      const length = strideMetres(run, fit ? sole : undefined);
      // Place the feet a little uphill of the hips to keep a downhill
      // landing within reach, especially on a traverse.
      if (fit) {
        const uphill = .12 * THREE.MathUtils.smoothstep(1 - sole.y, .06, .26);
        for (const foot of [sFootL, sFootR]) {
          const across = Math.max(0, -Math.sign(foot.x) * sole.x);
          const correction = uphill * (1 - THREE.MathUtils.smoothstep(across * sole.z, 0, .25));
          foot.x -= uphill * sole.x;
          foot.z -= correction * Math.max(0, sole.z);
        }
      }
      const pitchL = stepFoot(sFootL, stride, run, gait, length);
      const pitchR = stepFoot(sFootR, stride + Math.PI, run, gait, length);
      const pose = {
        hipY: 0.8 + dip - 0.17 * crouch,
        shift,
        hipSwing: -(0.018 + run * 0.011) * swing * ground,
        lean,
        twist: 0.06 * (1 - moving) * up + stance.turn * rest + wind - 0.105 * turn,
        tilt: stance.tilt * rest + tilt,
        // Look down the trail while the shoulders twist underneath. Lead
        // a change in direction, chin up at takeoff and down on landing.
        look: -0.81 * wind - 0.22 * turn,
        nod: -(0.032 + 0.092 * run) * ground - 0.18 * trail + 0.095 * tuck - 0.14 * crouch,
        level: -0.68 * tilt,
        handL, handR, elbowL, elbowR,
        wristL: -0.5 * arc - 0.32 * gait * run,
        wristR: (0.5 * arc - 0.32 * gait * run) * short,
        kneeL: sKneeL.set(0.1 + spread * 0.59, 0.43 + kneeY, 0.03 * up - 0.07 * lying + kneeZ),
        kneeR: sKneeR.set(-0.1 - spread * 0.59, 0.43 + kneeY, 0.05 * up - 0.07 * lying + kneeZ + step * 0.52),
        footL: sFootL, footR: sFootR,
        pitchL: pitchL + 0.52 * trail + 0.28 * tuck,
        pitchR: pitchR + 0.52 * trail + 0.28 * tuck,
        bend: ground,
        sole,
      };
      if (fit) {
        // Brace uphill through the hips and shoulders. Keep the gaze nearer
        // level and let the hands follow the shoulders, including held tools.
        const brace = THREE.MathUtils.smoothstep(1 - sole.y, .012, .18);
        const climb = -sole.z * brace;
        const cross = sole.x * brace;
        // On a steep traverse the raised knee comes up under the hand,
        // with the opposite arm loose for balance. Flex the supporting leg.
        const pause = brace * rest;
        pose.lean += (.36 + .21 * pause) * climb;
        pose.twist -= .20 * pause * cross;
        pose.nod -= .13 * pause * climb;
        sFootR.z -= (.06 * up + stance.step) * .4 * pause;
        sKneeL.x += .045 * pause;
        sKneeR.x -= .045 * pause;
        for (const [hand, side, free] of [[handL, 1, 1], [handR, -1, 1 - carry]]) {
          const balance = THREE.MathUtils.clamp(.45 - side * cross, 0, 1);
          hand.lerp(_h.set(side * (.39 - .12 * balance), .69 + .19 * balance, -.035 + .37 * balance), pause * free);
        }
        pose.tilt += .25 * cross;
        pose.nod -= .18 * climb;
        pose.level -= .18 * cross;
        pose.bend = Math.max(pose.bend, brace);
        elbowL.x += .15 * brace * ground;
        elbowR.x -= .15 * brace * ground;
        for (const hand of [handL, handR]) {
          hand.x -= .1 * cross;
          hand.z += .14 * climb;
        }

        // Draw the heel back before bringing the knee through. The
        // clearance fades out before the sole takes any load.
        for (const foot of [sFootL, sFootR]) {
          foot.z -= .074 * brace * THREE.MathUtils.smoothstep(foot.y, .14, .34);
        }
        // Turn the downhill toe across the grade, rotating in the sole's
        // plane to keep the full tread planted on the rock.
        const splay = .36 * pause;
        const left = fitBoot(paddler.L.boot, sFootL, pitchL, height, splay * (1 + cross));
        const right = fitBoot(paddler.R.boot, sFootR, pitchR, height, -splay * (1 - cross));
        // Let the hips settle over the lower boot, carrying the hands
        // with the shoulders, and gather the hem above a high heel.
        const heel = Math.max(paddler.L.boot.position.y, paddler.R.boot.position.y);
        const drop = THREE.MathUtils.clamp(pose.hipY - Math.min(left, right) + .04 * pause, .06 * pause, .125);
        pose.hipY -= drop;
        pose.tailLift = 1 - THREE.MathUtils.smoothstep(pose.hipY - heel, .25, .48);
        handL.y -= drop;
        handR.y -= drop;
        pose.trailHeight = height;
      }
      if (sitting) {
        // Settle on the ground with one knee higher and warm both palms.
        // The walking leg solver keeps both boots planted as the hips sink.
        pose.hipY += (.115 - pose.hipY) * sitting;
        pose.lean += (.18 - pose.lean) * sitting;
        pose.nod += .12 * sitting;
        handL.lerp(_h.set(.145, .465, .48), sitting);
        handR.lerp(_h.set(-.145, .47, .47), sitting);
        sFootL.lerp(_h.set(.18, .06, .49), sitting);
        sFootR.lerp(_h.set(-.2, .06, .61), sitting);
        sKneeL.x += (.18 - sKneeL.x) * sitting;
        sKneeR.x += (-.2 - sKneeR.x) * sitting;
        pose.bend = Math.max(ground, Math.min(1, 5 * sitting));
      }
      if (shore?.kneel) kneelAtHull(pose, shore);
      paddler.pose(pose);
      // The right heel rises behind the planted knee. pose() sets its sole afresh every frame.
      if (shore?.kneel) paddler.R.boot.rotateX(1.22 * shore.kneel);
    },
  };
}
