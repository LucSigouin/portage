// Only the nearest trees get individual boughs. The distant blue ridges already work.
import { T, P, K, nextId, model, tau, twig, oval, shift, pointBetween, rng } from './drawing.js';
import { THIN } from '../b2/geo.js';
import { FORK_RIM, PLAIN_SEED, brushOn, bunch, cardCut, cutOut, fringe, frond, needleLight, needlePad, ownInk, softCap, takeSprays, topLast, washCorner } from './boughs.ts';

// The same spine, branches, palette and seed at every distance. A null
// variant is a harvestable tree, with a clear stretch of bark around eye level.
export function treeScale(kind, variant) {
  if (variant === null) return [1, kind === 'birch' ? 0.92 : 0.918, 1];
  const size = kind === 'pine' ? (11 + 2 * variant) / 8.41 : kind === 'birch' ? (5.6 + 0.8 * variant) / 6.3 : (5.5 + 1.5 * variant) / 8.2;
  return [size, size, size];
}
const trees = { spruce: [501, fir], pine: [69, pine], birch: [861, birch] };

// Take the pen off the leaves and the brown twigs of a birch: with a line round every bunch, hundreds of small leaves
// become a net of black. No line runs round a THIN piece (post.js), but the wind takes a THIN corner under two metres for
// a loose rope (palette.js). The pen asks only the last corner of a triangle for its ink, and the wind asks each corner
// for its own. So the last corner alone carries the mark, and only above `floor`, where it clears two metres on the
// smallest tree of the islands. The opaque trees stand still and need none: only the ink of the canopy moves.
const clearOfWind = variant => 2.1 / .85 / treeScale('birch', variant ?? 0)[1];
function unlined(b, first, floor, kinds = [K.LEAF, K.BARK]) {
  const size = b.root ? b.root.elements[5] : 1;
  for (let v = first / 3 + 2; v < b.p.length / 3; v += 3) {
    if (kinds.includes(b.i[4 * v + 2]) && b.p[3 * v + 1] > floor * size) b.i[4 * v] = THIN;
  }
}

export function distantTree(b, kind, variant, coarse = false, forest = false) {
  const [seed, draw] = trees[kind];
  const { root, rand } = b;
  const first = b.c.length;
  // Only the libraries draw with the painted needles. A tree set straight into a scene, like the spruces on the cliff by
  // the falls, has none to fill out two bare leaves, and the canoe passes close below: it takes the solid boughs.
  if (root) coarse = false;
  const scale = new T.Matrix4().makeScale(...treeScale(kind, variant));
  b.root = root ? root.clone().multiply(scale) : scale;
  b.rand = rng(seed);
  // One that stands in a library of its own, and not in a scene, has every spray the middle one has and half as many again.
  const full = !coarse && !forest && !root;
  try {
    draw(b, { coarse, forest, harvest: variant === null, near: !!root, full }, variant);
  } finally {
    b.root = root;
    b.rand = rand;
  }
  // A line round every fold of a pad without painted needles makes a paper cut-out of it.
  if (!coarse && !forest && kind === 'pine' && variant !== null && root) unlined(b, first, -1, [K.NEEDLE]);
  // One ink for all their needles: the pen goes round the tree and lets its boughs be.
  if (root && kind === 'spruce') { const own = nextId(); for (let v = first / 3; v < b.p.length / 3; v++) if (b.i[4 * v + 2] === K.NEEDLE) b.i[4 * v] = own; }
  if (forest === true) packBark(b, first / 3 * 4);
  // Its stems wear the grown bark too, and say so by a third grain coordinate that lies 60 too high (`boughs.ts`).
  if (full) {
    takeSprays();
    if (variant !== null) { const geometry = b.geometry; b.geometry = () => cutOut(geometry.call(b)); }
  }
  if (full) for (let v = first / 3; v < b.p.length / 3; v++) if ((b.i[4 * v + 2] === K.BARK || b.i[4 * v + 2] === K.BIRCH) && b.t[4 * v + 2] < 39) b.t[4 * v + 2] += 60;
  const set = forest ? forest === true && tint.wild : root ? tint.near : variant === null && tint.cut;
  if (!coarse && set) glaze(b, first, set[kind === 'spruce' ? variant % 2 ? 'cold' : 'warm' : kind]);
  if (import.meta.env?.MODE === 'beta' && variant && !(root && kind === 'birch')) season(b, first, kind, variant, coarse);
}
// The painted needles and leaves carry a warm tint of their own. One that stands beside the falls or in the birch stand has none: it is
// drawn in plain ink, seen from close by and against the sky, half of it in the shade. Mix the tint into its washes.
const tint = {
  near: { warm: [1.32, 1.2, .82], cold: [1.42, 1.26, .8], pine: [1.05, .88, .7], birch: [.93, .84, .66] },
  // The one to be cut stands on the shore in full sun, and the light of its ink is paler still.
  cut: { warm: [.54, .5, .61], cold: [.54, .5, .61], pine: [1, 1, 1], birch: [.84, .82, .82] },
  // The crowns of the wild forest share a single ink id. The pen draws every spray of them, so they take a brighter and
  // warmer wash: gold for the birches, and a green that leans to moss for the spruces.
  wild: { warm: [1.22, .97, .86], cold: [1.16, .97, .92], pine: [1, 1, 1], birch: [1.2, 1.25, 1.05] },
};
function glaze(b, first, wash) {
  for (let n = first; n < b.c.length; n += 3) {
    const material = b.i[n / 3 * 4 + 2];
    if (material === K.LEAF || material === K.NEEDLE) for (let k = 0; k < 3; k++) b.c[n + k] *= wash[k];
  }
}
// The close drawings carry an autumn wash of their own (close-art.ts). Lay the
// same one on the distant copies, so a red birch is red from across the lake.
function season(b, first, kind, variant, coarse) {
  if (kind === 'pine' || (kind === 'spruce' && variant % 2 === 0)) return;
  for (let n = first; n < b.c.length; n += 3) {
    const material = b.i[n / 3 * 4 + 2];
    if (material !== K.LEAF && material !== K.NEEDLE) continue;
    const [r, g, blue] = b.c.slice(n, n + 3);
    const wash = kind === 'spruce' ? (coarse ? [r * .84, g * 1.04, blue * 1.4] : [r * .83, g * 1.06, blue * 1.46])
      : variant === 1 ? [g * 1.26, g * .92, blue * .5] : [g * 1.62, g * .61, blue * .5];
    for (let k = 0; k < 3; k++) b.c[n + k] = wash[k];
  }
}

function branch(b, id, a, end, r, r2, col = P.bark, sides = 6) {
  twig(b, a, end, r, r2, col, { id, kind: col === '#f1e7d6' ? K.BIRCH : K.BARK }, sides);
}
// Rows of a limb that crowd towards its bends.
const crowd = row => row - .85 * Math.sin(tau * row) / tau;

// Pull continuous bark around the rooted spine. Catmull-Rom keeps
// every original socket while easing the abrupt bends between them.
// With `fork` the limb grows out of another one: a point on the axis of that one, the way it runs, and how stout it is.
// With `spread` the lowest ring of a stem stands out, furthest where its five roots leave it.
// `grain` lays the painted bark over the limb. For the paper bark of a birch it is 10 more than the breadth of the stem, or 20
// more on a bough, where no old bark climbs. `twist` turns each ring so many of its sides further than the one under it.
function limb(b, id, path, radii, colour, sides, steps, kind = K.BARK, gathering = false, grain = 0, closed = true, fork = null, spread = 0, twist = 0) {
  const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p)));
  const socket = fork && forked(fork, path, radii[0]);
  const count = (path.length - 1) * steps;
  const pts = [], faces = [], tone = [];
  const tex = grain ? [] : null, long = curve.getLength();
  const side = new T.Vector3(1, 0, 0);
  if (Math.abs(curve.getTangent(0).x) > .8) side.set(0, 1, 0);
  for (let i = 0; i <= count; i++) {
    // The rings of a stem crowd towards its bends, so that no bend is a corner. Those under the peel stay where they are.
    const row = socket ? socket.along(i / steps) : gathering && i > steps * (gathering === 'peel' ? 2 : 1) ? crowd(i / steps) : i / steps;
    const t = row === i / steps ? i / count : row / (path.length - 1);
    const centre = curve.getPoint(t);
    // The harvest overlay hangs on the foot of the first paper birch, up to
    // 1.7 m. Keep the old linear centre there, easing only the normals.
    const peel = gathering === 'peel' && i <= steps + 1;
    if (peel) {
      const j = Math.floor(i/steps);
      centre.fromArray(pointBetween(path[j],path[j+1],i/steps-j));
    }
    const axis = curve.getTangent(t);
    side.addScaledVector(axis, -side.dot(axis)).normalize();
    const up = new T.Vector3().crossVectors(axis, side);
    const at = Math.min(path.length - 2, Math.floor(i / steps));
    const radius = T.MathUtils.lerp(radii[at], radii[at + 1], row - at);
    for (let j = 0; j < sides; j++) {
      const a = tau * (j + twist * i) / sides;
      const roll = Math.cos(a * 3 + t * 4);
      const foot = i ? 1 : gathering ? 1.27 + .08*roll : 1 + spread * (1 + .3 * Math.cos(5*a));
      const width = radius * foot * (peel ? .984 + .008*roll : 1 + .08 * roll);
      const point = centre.clone().addScaledVector(side, width * Math.cos(a)).addScaledVector(up, width * Math.sin(a));
      if (i) socket?.swell(point, centre);
      pts.push(...point.toArray());
      // Unroll the bark onto two half cylinders. Measured around the rings, the grain follows the bend without stretching at
      // the sides. One half slides up the stem and the other down, or the bark would mirror itself where they meet.
      if (kind === K.BIRCH) tex?.push(long * t, j / sides, grain);
      // The plates keep their size as the stem grows thinner. There are only fewer of them round it.
      else tex?.push(centre.y + 3 * grain * Math.sin(a), Math.abs(a - Math.PI) * grain * radius / radii[0], .055 * Math.sin(a + 4*t));
      const base = kind === K.BARK && grain ? .46 + .61 * Math.min(1, 8*t)
        : .87 + .18 * Math.min(1, 3*t);
      tone.push((.92 + .11 * roll) * base);
      if (i) {
        const k = i * sides + j, next = i * sides + (j + 1) % sides;
        faces.push(k - sides, next - sides, k, next - sides, next, k);
      }
    }
  }
  for (let j = 1; closed && j < sides - 1; j++) {
    const base = count * sides;
    faces.push(0, j + 1, j, base, base + j, base + j + 1);
  }
  const start = b.c.length, mark = b.t.length;
  shape(b, pts, faces, colour, id, kind, tex);
  wash(b, start, faces, tone);
  socket?.blend(b, start);
  if (gathering) oldFoot(b, start);
  // The last face of a ring of paper bark runs on over the whole turn, and not back through all of it.
  if (kind === K.BIRCH && tex) for (let n = mark; n < b.t.length; n += 12) {
    const turns = [1, 5, 9].map(k => b.t[n + k]);
    if (Math.max(...turns) - Math.min(...turns) > .5) for (const k of [1, 5, 9]) if (b.t[n + k] < .5) b.t[n + k] += 1;
  }
  return pts;
}

// The foot of a birch is paper no longer. Its old bark is rough, and dark as the soil it stands in. How ragged the edge of it
// is, only the painted bark shows.
const OLD_BARK = '#6b5a4e', MOSS = '#35491f';
function oldFoot(b, start, high = .5, share = 1) {
  const upright = b.root ? b.root.clone().invert() : new T.Matrix4(), p = new T.Vector3(), old = new T.Color(OLD_BARK), colour = new T.Color();
  for (let n = start; n < b.c.length; n += 3) {
    const h = p.fromArray(b.p, n).applyMatrix4(upright).y;
    colour.fromArray(b.c, n).lerp(old, share * (1 - T.MathUtils.smoothstep(h, .02, high))).toArray(b.c, n);
  }
}

// The same join on a tree seen from further off, whose boughs have no rings to swell. The foot of a bough lies inside the
// stem: it takes the light and the bark of the stem, and the pen finds no edge where the one comes out of the other.
function rooted(b, start, foot, next, way, reach, skin) {
  const axis = new T.Vector3(...way).normalize(), out = new T.Vector3(...next).sub(new T.Vector3(...foot)), origin = new T.Vector3(...foot);
  out.addScaledVector(axis, -out.dot(axis)).normalize();
  if (b.root) { origin.applyMatrix4(b.root); out.transformDirection(b.root); }
  const p = new T.Vector3(), bark = new T.Color(skin);
  for (let n = start; n < b.p.length; n += 3) if (p.fromArray(b.p, n).distanceTo(origin) < reach) {
    out.toArray(b.n, n);
    bark.toArray(b.c, n);
  }
}

// A shoot of three triangles that arches over into its leaves. The strip turns a quarter on its way, so that it is never
// seen edge-on from end to end.
function archedStem(b, id, root, bend, tip, width, colour) {
  const [from, mid, end] = [root, bend, tip].map(p => new T.Vector3(...p)), run = end.clone().sub(from).normalize();
  const side = new T.Vector3(0, 1, 0).cross(run).normalize(), up = run.clone().cross(side), at = (p, way, wide) => p.clone().addScaledVector(way, wide).toArray();
  shape(b, [at(from, side, -width), at(from, side, width), at(mid, up, -.62 * width), at(mid, up, .62 * width), tip].flat(), [0,1,2, 1,3,2, 2,3,4], colour, id, K.BARK, null, g => {
    for (let k = 0; k < 5; k++) g.attributes.normal.setXYZ(k, up.x + (k % 2 ? .5 : -.5) * side.x, up.y, up.z + (k % 2 ? .5 : -.5) * side.z);
  });
}

// How a stem grows out of another one. It swells towards the bark it leaves, most of all underneath, goes dusky in the
// crotch, and lies in the same light as the other where they meet: no ring is drawn round the joint, as round a pipe.
function forked({ at, way, stout, skin }, path, radius) {
  const root = new T.Vector3(...at), axis = new T.Vector3(...way).normalize(), out = new T.Vector3(), off = new T.Vector3();
  const first = new T.Vector3(...path[1]).sub(root), long = first.length(), steep = Math.max(.2, Math.sin(first.angleTo(axis)));
  // How near a point is to the bark of the other: 1 on it and under it, 0 two and a half radii out.
  const near = p => {
    out.copy(p).sub(root).addScaledVector(axis, -out.dot(axis));
    return Math.max(0, 1 - Math.max(0, out.length() - stout) / (1.6 * stout));
  };
  // One that runs on almost in line with the other has no collar.
  const flare = T.MathUtils.smoothstep(steep, .2, .55);
  // The first rings stand where the bark of the other lets the stem go.
  const one = T.MathUtils.clamp((stout + .3 * radius) / steep / long, .12, .4), two = T.MathUtils.clamp((stout + 2.1 * radius) / steep / long, one + .16, .76);
  return {
    along(row) {
      const at = Math.floor(row), u = row - at;
      // A bough of two spans has its rings on either side of the bend, not on it.
      if (skin) return [0, one, .8, 1.32, 2][Math.round(2 * row)];
      if (!at && u) return u <= .5 ? one : two;
      return crowd(row);
    },
    swell(p, centre) {
      const close = near(p) ** 2, lift = off.subVectors(p, centre).dot(axis), up = lift / Math.max(1e-6, off.length());
      p.addScaledVector(axis, lift * (up > 0 ? .7 : 1.25) * flare * close).addScaledVector(off.addScaledVector(axis, -lift), .3 * flare * close);
    },
    blend(b, start) {
      const upright = b.root ? b.root.clone().invert() : new T.Matrix4(), turn = upright.clone().extractRotation(upright);
      const p = new T.Vector3(), face = new T.Vector3(), tint = new T.Color(), brown = new T.Color('#6b4636'), bark = skin && new T.Color(skin);
      for (let n = start; n < b.p.length; n += 3) {
        const close = near(p.fromArray(b.p, n).applyMatrix4(upright)), union = T.MathUtils.smoothstep(close, .05, .95);
        if (!union) continue;
        const up = face.fromArray(b.n, n).applyMatrix4(turn).dot(axis);
        tint.fromArray(b.c, n);
        if (bark) tint.lerp(bark, union);
        else tint.lerp(brown, .3 * T.MathUtils.smoothstep(close, .3, .9) * T.MathUtils.smoothstep(up, .2, .8)).toArray(b.c, n);
        out.normalize();
        if (b.root) out.transformDirection(b.root);
        face.fromArray(b.n, n).lerp(out, .88 * union).normalize().toArray(b.n, n);
      }
    },
  };
}

// The path of a limb drawn without steps, its sharpest corners rounded: three small bends in the place of each. A stem of
// four sides with a corner in it reads as a bent pipe. The middle bend stays so near the corner that what grows there
// still leaves the wood.
function eased(path, radii) {
  const points = [path[0]], widths = [radii[0]];
  const put = (p, width) => { points.push(p); widths.push(width); };
  for (let i = 1; i < path.length - 1; i++) {
    const [a, p, z] = [path[i - 1], path[i], path[i + 1]].map(q => new T.Vector3(...q));
    const into = a.distanceTo(p), on = p.distanceTo(z), turn = p.clone().sub(a).angleTo(z.clone().sub(p));
    if (turn < .6) { put(path[i], radii[i]); continue; }
    const cut = Math.min(.34 * into, .34 * on, 3.2 * radii[i]);
    const from = pointBetween(path[i], path[i - 1], cut / into), to = pointBetween(path[i], path[i + 1], cut / on);
    put(from, T.MathUtils.lerp(radii[i], radii[i - 1], cut / into));
    put(pointBetween(path[i], pointBetween(from, to, .5), Math.min(.58, .7 / (3.2 * Math.sin(turn / 2)))), radii[i]);
    put(to, T.MathUtils.lerp(radii[i], radii[i + 1], cut / on));
  }
  put(path.at(-1), radii.at(-1));
  return [points, widths];
}

// The point of such a path nearest to another one.
function nearestOn(path, p) {
  const segment = new T.Line3(), at = new T.Vector3(...p), best = new T.Vector3(), close = new T.Vector3();
  let least = Infinity;
  for (let i = 1; i < path.length; i++) {
    segment.set(new T.Vector3(...path[i - 1]), new T.Vector3(...path[i])).closestPointToPoint(at, true, close);
    if (close.distanceTo(at) < least) { least = close.distanceTo(at); best.copy(close); }
  }
  return best.toArray();
}

function shape(b, positions, indices, col, id, kind, tex, turnNormals, seed) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  if (tex) g.setAttribute('tex', new T.Float32BufferAttribute(tex, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  turnNormals?.(g);
  b.add(g, col, { id, kind, flat: true, seed });
}
function wash(b, start, faces, tone, leaf) {
  for (let i = 0; i < faces.length; i++) washCorner(b.c, start + 3 * i, tone[faces[i]], leaf);
}

// Each mass is a broken silhouette of short brush marks over a dark underside. The bushes in plants.js are built of these.
export function crown(b, id, p, x, y, z, lean, col, kind, irregular = 0.18, n = 18) {
  const pts = [0, y, 0],
    tris = [];
  const r = b.rand;
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n;
      const length = 1 + irregular * (r() - 0.48 + (i % 2 ? 0.55 : -0.47));
      const width = length * [0.59, 1, 0.78][row];
      const dx = x * width * Math.sin(a),
        dz = z * width * Math.cos(a);
      const height = dx * lean + y * ([0.69, -0.085, -0.57][row] + (r() - 0.48) * irregular * 1.76 - (row === 1 && i % 2 === 1 ? 0.28 : 0));
      const j = 1 + row * n + i,
        k = 1 + row * n + ((i + 1) % n);
      pts.push(dx, height, dz);
      if (!row) tris.push(0, j, k);
      else tris.push(j - n, j, k - n, k - n, j, k);
    }
  const cap = pts.length / 3;
  pts.push(0, -0.72 * y, 0);
  for (let i = 0; i < n; i++) tris.push(cap, 1 + 2 * n + ((i + 1) % n), 1 + 2 * n + i);
  for (let j = 0; j < pts.length; j++) pts[j] += p[j % 3];
  shape(b, pts, tris, col, id, kind);
}
// Where a root goes into the ground the pen lets go of it: a black line there would lay it on the moss like a claw. The pen asks
// the last corner of a face for its ink (`unlined`). Here that is the lowest one, under the soil, where no wind moves it.
function sunken(points, faces, under) {
  const last = [];
  for (let i = 0; i < faces.length; i += 3) {
    if (!under(faces.slice(i, i + 3))) continue;
    const [a, c, d] = faces.slice(i, i + 3), [u, v, w] = [a, c, d].map(k => points[3 * k + 1]);
    faces.splice(i, 3, ...(u <= v && u <= w ? [c, d, a] : v <= w ? [d, a, c] : [a, c, d]));
    last.push(i + 2);
  }
  return (b, first) => { for (const k of last) b.i[4 * (first + k)] = THIN; };
}
// The foot of a conifer you stand beside. The stem widens into five roots, and one skin of bark runs down the one and out along
// the others: round and steep at the wood, low and broad on the soil, each of its own strength, wandering a little on its way.
// Rows of five run across a root: hem, shoulder, crest, shoulder, hem, and further out rows of three. At the wood two roots share a hem.
// `girth` is the stem at a height, `bark` the grain of the stem there, `metre` how much of the drawing one metre is. `cap` is
// as far as the wood may stand out above the reach of a boot.
// What the painted bark of a stem already drawn reads at a height and a bearing. Whatever is laid over the stem carries on from there,
// and no seam shows across the plates. With `paper`, the last number of the grain of a birch, the skin is paper bark that breaks up
// into old bark on its way down.
function barkAt(b, from) {
  if (b.root) return null;
  const to = b.p.length / 3, p = b.p.slice(3 * from, 3 * to), t = b.t.slice(4 * from, 4 * to), cross = (q, r) => q[0] * r[1] - q[1] * r[0];
  return (y, a) => {
    const c = Math.cos(a), s = Math.sin(a);
    for (let n = 0; n < to - from; n += 3) {
      // Across the bearing, up from the height, and out along the bearing.
      const [q, r, u] = [0, 1, 2].map(k => { const [x, h, z] = p.slice(3 * (n + k), 3 * (n + k) + 3); return [x * s - z * c, h - y, x * c + z * s]; });
      const share = [cross(r, u), cross(u, q), cross(q, r)], whole = share[0] + share[1] + share[2];
      if (!whole || share.some(k => k / whole < -1e-6) || share.reduce((sum, k, i) => sum + k * [q, r, u][i][2], 0) / whole <= 0) continue;
      return [0, 1, 2].map(m => share.reduce((sum, k, i) => sum + k * t[4 * (n + i) + m], 0) / whole);
    }
    return null;
  };
}
// How far the paper of a birch has turned to old bark at a point of its foot. The dark climbs in tongues, higher over one root than
// over the next, and thins out up the stem: no ring runs round it where the roots leave.
function agedPaper(x, y, z, high) {
  const a = Math.atan2(z, x), top = high * (1.72 + .4 * Math.sin(2 * a + .8) + .42 * Math.sin(5 * a + 2.1));
  return 1 - T.MathUtils.smoothstep(y, .5 * high, top);
}
// How each tree holds on to the ground. An old one on thin soil stands on one or two long arms and some short, thick feet that dive
// at once, and no two feet are alike. For each root: its bearing, how far it runs (1 is the longest), how heavy it is, how it bends away
// and how it swings back, and on which side it forks (one fork a foot at most). The same roots at every distance.
const FEET = {
  pine: [
    [[.66,.4,.7,.2,-.05], [2.05,.4,.5,-.2,.05], [3.42,.72,.95,.22,.06], [4.6,.4,.45,-.16,.04], [5.5,.58,1,-.24,-.08]],
    [[.1,.5,.95,-.16,-.05], [1.75,.42,.5,-.2,.05], [3.86,.8,1,.24,.08,-1], [5.34,.42,.7,-.2,.05]],
  ],
  spruce: [
    [[.1,.5,.6,.2,.05], [1.5,.46,.6,-.2,.05], [2.95,.92,1,.2,-.07,1], [4.06,.4,.45,-.2,.05], [5.2,.62,.9,.24,.06]],
    [[.8,.42,.55,-.2,.05], [2.2,.5,.6,.2,.05], [3.4,.5,.95,-.22,-.05], [4.72,.36,.5,.2,.04], [5.8,.84,1,.2,.08,-1]],
    [[.36,.46,.7,.2,-.05], [1.5,.5,.6,-.2,.05], [2.95,.5,.95,.2,.05], [4.06,.76,1,.42,-.05], [5.3,.78,.62,-.46,-.05]],
    [[.02,.5,1,-.2,.05], [1.9,.46,.55,.2,-.05], [3.1,.4,.5,-.2,.05], [4.1,.8,.95,.26,-.07,1], [5.4,.36,.72,-.2,.05]],
  ],
  birch: [
    [[.1,.8,.9,-.2,.07,1], [1.5,.46,.5,.2,.05], [3.1,.46,.8,.2,-.05], [4.25,.8,1,-.24,.08], [5.35,.36,.5,.2,.05]],
    [[.6,.46,.66,.2,-.05], [1.9,.44,.5,-.2,.05], [3.1,.62,.9,-.2,.07], [4.3,.4,.7,.24,.05], [5.5,.9,1,-.24,-.07,1]],
    [[.3,.5,1,.2,-.05], [1.72,.5,.55,-.2,.05], [3.3,.84,.95,.26,.07,-1], [4.4,.38,.5,.2,.05], [5.3,.62,.72,.26,-.06]],
  ],
};
function footing(kind, variant, rolled) {
  if (!rolled.length) return rolled;
  const far = Math.max(...rolled.map(root => root.toe));
  return FEET[kind][variant ?? 0].map(([a, reach, heft, bend, curl, fork = 0]) => ({ a, toe: 1.24 * reach * far, heft, bend, curl, fork }));
}
// The fork of a root: where it leaves, to which side, how far it runs for the rest of the root, and how it slants away.
const FORK = [.36, .62, .7];
const forkLine = (line, hand, span, [from, reach, slant] = FORK) => {
  const [x0, z0] = line(from), [x1, z1] = line(from + .1), way = Math.atan2(z1 - z0, x1 - x0) + slant * hand, long = reach * span, swing = .4 * hand;
  return t => [x0 + long * t * Math.cos(way - swing * t), z0 + long * t * Math.sin(way - swing * t)];
};
// The ground a tree has made for itself: needles or leaves have banked up along its roots, moss has closed over them, and every root
// goes under there. It reaches as far out as the roots do and draws in to the stem between them, so it is a different patch under every
// tree and never a disc. `edge` is how far out it lies at a bearing, `rise` how high at a point, `at` the bearings its outline needs.
function bedding(toes, g0, metre) {
  const ends = toes.flatMap((root, k) => {
    const line = rootLine(root, 1.5 * g0), all = root.fork ? [line, forkLine(line, root.fork, root.toe - 1.5 * g0)] : [line];
    return all.map((on, i) => { const [x, z] = on(1); return { a: Math.atan2(z, x), far: Math.hypot(x, z) + (.12 + .05 * Math.sin(2.7 * k + i)) * metre, i }; });
  });
  const apart = (a, c) => Math.abs(T.MathUtils.euclideanModulo(a - c + Math.PI, tau) - Math.PI);
  const least = a => Math.max(1.8 * g0, 1.2 * g0 + .27 * metre + .09 * metre * Math.sin(2 * a + toes[0].a * 9) + .05 * metre * Math.sin(5 * a));
  // It bulges out along each root.
  const edge = a => Math.max(least(a), ...ends.map(({ a: at, far }) => { const u = apart(a, at) * far / (.5 * metre); return least(a) + (far - least(a)) * Math.exp(-u * u); }));
  const rim = r => -.03 * metre - .08 * r;
  const rise = (x, z) => {
    const a = Math.atan2(z, x), far = edge(a), u = Math.min(1, Math.hypot(x, z) / far), back = Math.min(u, .7);
    const high = metre * ((.058 + .022 * Math.sin(3 * a + 7 * toes[1].a)) * (1 - back * back) ** .6 + .012 * Math.sin(6 * a + 9 * back * far) - .02);
    // From its back it slopes straight down to its rim, which goes into the soil: where the ground falls away, it still reaches it.
    return T.MathUtils.lerp(high, rim(far), (u - back) / .3);
  };
  const at = [...ends.flatMap(({ a, far, i }) => (i ? [.3] : far > 1.1 * metre ? [-1, 0, 1] : [-.8, .8]).map(k => a + k * .24 * metre / far)), ...toes.map(({ a }, k) => a + T.MathUtils.euclideanModulo(toes[(k + 1) % toes.length].a - a, tau) / 2)];
  return { edge, rise, rim, at: at.map(a => T.MathUtils.euclideanModulo(a, tau)).sort((one, two) => one - two) };
}
// `colours`: moss, the litter between it, and the soil at its rim. Its third grain coordinate has it drawn as litter (`litterBed` in boughs.ts):
// 30 for needles and 31 for leaves, and how far out to its rim a corner lies.
const DUFF = { pine: ['#56662a', '#5d4128', '#33271a'], spruce: ['#48632d', '#553f28', '#30261a'], birch: ['#586a2c', '#7d5427', '#372b1d'] };
// `tufts` is how many corners its rim has between two bearings. A `plain` one goes straight from the wood to its rim.
const FALLEN_LEAVES = ['#c98a2e', '#dba63a', '#b5662a', '#8f5a2c'];
function litter(b, id, bed, colours, { g0, metre, seed, tufts = 1, plain = false, strewn = 0, leaves = null, centre = () => [0, 0, 0] }) {
  const pts = [], tex = [], faces = [], tint = [], { at, edge, rise, rim: low } = bed, n = at.length, m = Math.ceil(n / 2), dice = rng(Math.round(997 * at[0]) + n), [cx, , cz] = centre(0);
  const put = (r, a, y, light, moss, soil) => { const x = cx + r * Math.cos(a), z = cz + r * Math.sin(a); pts.push(x, y, z); tex.push(7.4 * (x + .4 * z) / metre, 2.5 * (z - .4 * x) / metre, (leaves ? 31 : 30) + .98 * Math.min(1, r / edge(a))); tint.push([light, moss, soil]); };
  // Moss and litter lie in patches, and neither quite covers the other.
  const patch = (a, r) => .24 + .2 * Math.sin(2 * a + 4 * r / metre + 11 * at[0]) + .4 * dice();
  // Three rows: one hidden in the wood, one on its back, and the ragged rim.
  for (let k = 0; k < m; k++) { const a = at[2 * k], r = 1.1 * g0; put(.9 * r, a, rise(r * Math.cos(a), r * Math.sin(a)) + .02 * metre, .5, .3, .6); }
  if (!plain) for (const [k, a] of at.entries()) { const r = Math.max(1.4 * g0, (.7 + .06 * Math.sin(k * 2.4)) * edge(a)); put(r, a, rise(r * Math.cos(a), r * Math.sin(a)), .86 + .34 * dice(), patch(a, r), .25 * dice()); }
  const rim = pts.length / 3, all = n * tufts;
  for (let k = 0; k < all; k++) {
    const i = Math.floor(k / tufts), from = at[i], a = from + T.MathUtils.euclideanModulo(at[(i + 1) % n] - from, tau) * (k % tufts) / tufts;
    const r = edge(a) + (tufts < 2 ? .1 * (dice() - .5) : k % 2 ? .09 * dice() ** 1.4 : -.05 * dice()) * metre;
    put(r, a, low(r), .74 + .16 * dice(), patch(a, r), .62);
  }
  for (let k = 0; k < m; k++) {
    const next = (k + 1) % m, [p, q, r] = [m + 2 * k, m + (2 * k + 1) % n, m + (2 * k + 2) % n];
    if (2 * k + 1 < n) faces.push(k, q, p, k, next, q, next, r, q); else faces.push(k, next, p, next, q, p);
  }
  if (!plain) for (let k = 0; k < n; k++) {
    const p = m + k, q = m + (k + 1) % n, turn = tufts >> 1, u = i => rim + (k * tufts + i) % all;
    for (let i = 0; i < tufts; i++) faces.push(i < turn || tufts < 2 ? p : q, u(i + 1), u(i));
    faces.push(p, q, u(tufts < 2 ? 1 : turn));
  }
  // What fell last lies loose on it and past its rim, so that it has no hard edge: leaves under a birch, bits of twig and bark under the others.
  const out = pts.length / 3;
  for (let k = 0; k < strewn; k++) {
    const a = tau * (k * .618 + .1 * dice()), past = k % 2 > 0 || !leaves, r = edge(a) * (past ? 1 : .5 + .42 * dice()) + (past ? .05 + .11 * dice() : 0) * metre, way = tau * dice(), long = (leaves ? .066 : .075) * (.7 + .6 * dice()) * metre, wide = (leaves ? .44 : .26) * long;
    const x = r * Math.cos(a), z = r * Math.sin(a), y = past ? low(r) : rise(x, z) + .016 * metre, first = pts.length / 3, [u, v] = [Math.cos(way), Math.sin(way)];
    for (const [q, w, up] of [[-long, 0, 0], [0, -wide, .012], [long, 0, 0], ...(leaves ? [[.1 * long, wide, .004]] : [])]) {
      pts.push(cx + x + q * u - w * v, y + (past ? 0 : up * metre), cz + z + q * v + w * u);
      tex.push(q, w, .1 * k);
      tint.push([.85 + .3 * dice(), leaves ? -1 - k % leaves.length : .3 * dice(), 0]);
    }
    faces.push(first, first + 2, first + 1);
    if (leaves) faces.push(first, first + 3, first + 2);
  }
  // Every face looks up.
  for (let i = 0; i < faces.length; i += 3) {
    const [p, q, r] = faces.slice(i, i + 3).map(v => 3 * v);
    if (p >= 3 * out && (pts[q + 2] - pts[p + 2]) * (pts[r] - pts[p]) - (pts[q] - pts[p]) * (pts[r + 2] - pts[p + 2]) < 0) [faces[i + 1], faces[i + 2]] = [faces[i + 2], faces[i + 1]];
  }
  const loosen = sunken(pts, faces, face => face.some(v => v >= rim)), first = b.i.length / 4, start = b.c.length, fallen = leaves?.map(c => new T.Color(c));
  shape(b, pts, faces, '#ffffff', id, K.BARK, tex, null, seed);
  const [moss, duff, soil] = colours.map(c => new T.Color(c)), pigment = new T.Color();
  // What lies loose is no wood of the tree.
  faces.forEach((v, corner) => { if (v >= out) b.i[4 * (first + corner) + 2] = K.PLAIN; });
  faces.forEach((v, corner) => { const [light, green, dug] = tint[v]; (green <= -1 ? pigment.copy(fallen[-1 - green]) : pigment.copy(duff).lerp(moss, green)).lerp(soil, dug).multiplyScalar(light).toArray(b.c, start + 3 * corner); });
  loosen(b, first);
}
// The line of a root over the ground, from the wood at 0 to its end at 1: it bends to one side and swings back a little on its way.
const rootLine = ({ a, toe, bend, curl }, from) => t => {
  const r = from + t * (toe - from), aside = toe * (bend * t ** 1.7 + curl * Math.sin(4.6 * t) + .05 * t * Math.sin(8 * t + 5 * a));
  return [r * Math.cos(a) - aside * Math.sin(a), r * Math.sin(a) + aside * Math.cos(a)];
};
function rootFlare(b, id, colour, { toes, girth, bark, plates, sweep, lit, seed, metre, cap = Infinity, rate = 1.9, stem, paper = 0, squat = 1, duff, tufts = 4, strewn = 18, centre = () => [0, 0, 0] }) {
  const bed = bedding(toes, girth(0), metre);
  const g0 = girth(0), pts = [], tex = [], rind = [], tone = [], soil = [], faces = [], union = [], rowOf = [], faint = new Set(), green = [];
  let wave = 0, row = 0;
  // `run` and `aside` are metres along a root and across it: the grain of the old bark that the roots of a birch wear.
  const put = (x, y, z, u, v, light, earth, join, grown = 0, run = 0, aside = 0) => {
    pts.push(x, y, z); tex.push(u, v, wave); rind.push(-.7 * run, 1.5 * aside, .3); tone.push(light); union.push(join); rowOf.push(row); green.push(grown);
    soil.push(Math.max(earth, .7 * (1 - T.MathUtils.smoothstep(y - bed.rise(x, z), -.02 * metre, .1 * metre))));
    return tone.length - 1;
  };
  const high = 2.1 * g0, low = 1.3 * g0, wood = y => paper ? 1 : .92 * (.46 + .61 * Math.min(1, lit * y)), n = toes.length;
  // On a slope the ground falls away under the lower roots. So their flanks run on down into it, the deeper the further out.
  const deep = r => -.05 * metre - .08 * r;
  // Where the ground rises, a hand's breadth of a small tree's root still shows for most of its way.
  const proud = (t, stout) => (.16 - .17 * t) * stout * metre;
  const shared = [], hems = [];
  for (const [k, root] of toes.entries()) {
    const { a, toe, heft, fork } = root, stout = .5 + .5 * heft;
    // The stem lays its bark on by the turn, from one side of it to the other. A root takes on what it finds where it leaves the
    // stem, and further out a step aside counts for as much of a turn as it would there.
    const turn = 3 * tau - a, lane = (away, y) => paper ? (turn - away) / tau : Math.abs((turn - away) % tau - Math.PI) * girth(y) * plates;
    const next = toes[(k + 1) % n].a, before = toes[(k + n - 1) % n].a, gap = [((a - before + tau) % tau) / 2, ((next - a + tau) % tau) / 2];
    // The heavier the root, the higher up the stem its shoulder begins.
    const top = paper ? high : high * (.9 + .75 * heft), [aside, , back] = centre(low), most = cap - Math.hypot(aside, back), neck = Math.min(most, (1.1 + .3 * heft) * girth(low));
    const first = tone.length, line = rootLine(root, 1.5 * g0);
    // The plates of the bark grow long and narrow on their way out. `along` counts them, `run` counts metres.
    let along = -1e-9, run = 0, last = null;
    // On the stem: a ring, fuller where a root leaves it.
    for (row = 0; row < 2; row++) for (const j of [-2, -1, 0, 1, 2]) {
      const sign = Math.sign(j), edge = Math.abs(j) > 1, off = sign * (edge ? gap[sign < 0 ? 0 : 1] : .2 + .2 * stout), y = row ? low * (paper ? [1.3, .95, .74, 1.12, 1.3][j + 2] : 1) : top, at = a + off;
      const reach = row ? edge ? 1.05 * girth(low) : j ? .94 * neck : neck : .87 * girth(top);
      const h = row ? y - (edge ? .1 * g0 : 0) : (edge ? high : y) - (Math.abs(j) - .8 - .3 * Math.sin(k * 2.7 + j)) * .42 * g0, [cx, , cz] = centre(h), x = cx + reach * Math.cos(at), z = cz + reach * Math.sin(at), laid = stem?.(h, Math.atan2(z, x));
      wave = laid ? laid[2] : paper || .055 * Math.sin(turn - off + sweep * Math.max(y, low));
      put(x, h, z, laid ? laid[0] : bark(y, turn - off), laid ? laid[1] + (paper && Math.round(lane(off, y) - laid[1])) : lane(off, y), wood(y) * (edge && row ? .72 : 1), 0, row ? .55 : 1, 0, (low - y - .8 * g0) / metre, off * g0 / metre);
    }
    // Then out along the ground: how far, height of the crest, half its breadth, its light, and how many corners lie across it. It narrows
    // fast where it leaves the wood and slowly from there on. Further out `over` counts: how far its back stands out of the litter, or
    // lies under it. A long arm goes under, comes up again as a low knuckle and is gone. A short foot dives at once. None ends in the air.
    const arm = toe > .95 * metre, over = arm ? [,,, .11, .015, .125, .075, -.05] : [,, -.14];
    const rows = arm ? [[0, .96, .78, .94, 5], [.14, .68, .56, 1.04, 5], [.29, .42, .38, 1.06, 5], [.44, 0, .34, 1.02, 3], [.55, 0, .32, .9, 3], [.66, 0, .34, 1.1, 3], [.79, 0, .3, 1, 3], [.94, 0, .24, .8, 3]]
      : [[0, .9, .74, .92, 5], [.42, .46, .5, 1.06, 5], [.96, 0, .36, .8, 3]];
    if (arm && (paper || tufts < 3)) rows.splice(1, 1), over.splice(1, 1);
    // Moss lies in one patch on the back of a root, further out on the one and further in on the next, and to one side of its crest.
    const spot = .24 + .42 * (k * .618 % 1), mossSide = k % 2 ? 1 : -1, lush = (paper ? .85 : 1) * [1, .3, .9, .75, .2][k];
    const across = (t, i, y, half, light, columns, on, base, out = t) => {
      const [x, z] = on(t), [u, v] = on(t + .02), long = Math.hypot(u - x, v - z), way = [(u - x) / long, (v - z) / long], r = Math.hypot(x, z);
      const step = last ? Math.hypot(x - last[0], y - last[1], z - last[2]) : 0, settled = T.MathUtils.smoothstep(i, 1, 4);
      along += step * T.MathUtils.lerp(1, .75 / metre / rate, settled);
      run += step / metre;
      last = [x, y, z];
      // Near the wood its flanks go down into the soil. A cord is as round underneath as above.
      const foot = Math.max(deep(r), y - 2.1 * half);
      for (const j of columns) {
        const sign = Math.sign(j), edge = Math.abs(j) > 1, side = edge ? gap[sign < 0 ? 0 : 1] : 0, off = sign * (edge ? side : .3), grain = base ?? T.MathUtils.lerp(bark(low, turn - off), bark(low, turn), settled);
        wave = paper || .055 * Math.sin(turn - off + sweep * low);
        if (edge && i < 3 && on === line) {
          // At the wood two roots share the hollow between them. There the stem itself goes into the ground, in the dusk.
          const at = a + off, out = 1.16 * g0;
          faint.add(tone.length);
          put(out * Math.cos(at), deep(out), out * Math.sin(at), grain - rate * along, lane(off * out / girth(low), low), .3, .9, .3, 0, run, off * out / metre);
          continue;
        }
        // Its back is round and leans to one side.
        const lean = .14 * Math.sin(3.1 * k + 1.7 * i), d = (edge ? sign : (j ? .64 * sign : 0) + lean) * half, rise = edge ? foot : j ? y - .3 * (y - foot) : y;
        const grown = edge ? 0 : lush * Math.exp(-(((out - spot) / .14) ** 2)) * (j ? sign === mossSide ? 1 : .1 : .6);
        put(x - d * way[1], rise, z + d * way[0], grain - rate * along, lane((1 + .5 * (i - 2)) * d / girth(low), low), light * (j ? edge ? .46 : .84 + .08 * sign : 1.1), edge ? .3 : 0, 0, grown, run, d / metre);
      }
    };
    // Two rows are sewn together, five corners to three where a root turns into a cord.
    const sew = (before, columns) => {
      const c = tone.length - columns, o = c - before;
      if (before === columns) for (let j = 1; j < columns; j++) faces.push(o + j - 1, c + j - 1, o + j, o + j, c + j - 1, c + j);
      else faces.push(...[[0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 3], [3, 6, 7], [3, 7, 4]].flat().map(v => o + v));
    };
    // The end is as thin as a finger and slips under the ground at a slant. There the pen lets go of it.
    const close = (on, y) => {
      const c = tone.length, [x, z] = on(1);
      faint.add(c);
      put(x, y, z, tex[3 * c - 6] - .05 * toe, tex[3 * c - 5], .6, .5, 0, 0, run + .06 * toe / metre);
      faces.push(c - 3, c, c - 2, c - 2, c, c - 1);
    };
    faces.push(...[1, 2, 3, 4].flatMap(j => [first + j - 1, first + 4 + j, first + j, first + j, first + 4 + j, first + 5 + j]));
    let had = 5;
    for (const [i, [t, y, half, light, columns]] of rows.entries()) {
      row = i + 2;
      across(t, row, over[i] === undefined ? Math.min(.285 * metre, Math.max(squat * y * stout * g0, proud(t, stout))) : bed.rise(...line(t)) + over[i] * metre * (over[i] > 0 ? stout : 1), half * (paper ? .86 : 1) * stout * g0, light, columns > 3 ? [-2, -1, 0, 1, 2] : [-2, 0, 2], line);
      hems.push([tone.length - columns, tone.length - 1]);
      sew(had, columns);
      had = columns;
    }
    shared.push([[first, first + 4], [first + 5, first + 9], ...hems.splice(0).slice(0, 1)]);
    // One stout side root parts from it on its way out. It starts in the heart of the root, leaves it at a slant and goes under as well.
    if (fork) {
      const [from, reach] = FORK, spur = forkLine(line, fork, toe - 1.5 * g0), base = bark(low, turn);
      for (const [i, [t, up, half, light]] of [[0, .02, .3, .9], [.42, .05, .27, 1.04], [.95, -.08, .2, .8]].entries()) {
        row = i + 4;
        across(t, row, bed.rise(...spur(t)) + up * metre, half * stout * g0, light, [-2, 0, 2], spur, base, from + reach * t);
        if (i) sew(3, 3);
      }
    }
  }
  // Every face looks out of the wood.
  const q = v => new T.Vector3().fromArray(pts, 3 * v), out = new T.Vector3();
  for (let i = 0; i < faces.length; i += 3) {
    const [p, r, t] = faces.slice(i, i + 3).map(q);
    out.crossVectors(r.clone().sub(p), t.clone().sub(p));
    if (Math.min(rowOf[faces[i]], rowOf[faces[i + 1]], rowOf[faces[i + 2]]) > 2 ? out.y < 0 : out.x * p.x + out.z * p.z + 1.2 * out.y * Math.hypot(p.x, p.z) < 0) [faces[i + 1], faces[i + 2]] = [faces[i + 2], faces[i + 1]];
  }
  // A birch has shed its paper by the time its roots leave the wood: they wear old bark with a grain along them.
  const third = i => faces.slice(3 * i, 3 * i + 3), worn = i => paper && Math.min(...third(i).map(v => rowOf[v])) > 0, all = [...Array(faces.length / 3).keys()];
  const sorted = [...all.filter(i => !worn(i)), ...all.filter(worn)], young = 3 * all.filter(i => !worn(i)).length;
  faces.splice(0, faces.length, ...sorted.flatMap(third));
  // The pen goes round the wood of the foot and along every root to where it goes under.
  const loosen = sunken(pts, faces, face => face.some(v => faint.has(v)));
  const g = new T.BufferGeometry(), first = b.i.length / 4, start = b.c.length;
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('tex', new T.Float32BufferAttribute(tex, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  // Two roots share their hem at the wood, and the skin runs on round it. Above, it lies in the light of the stem.
  const { normal } = g.attributes, one = new T.Vector3(), two = new T.Vector3();
  for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) {
    const mine = shared[k][i][1], other = shared[(k + 1) % n][i][0];
    one.fromBufferAttribute(normal, mine).add(two.fromBufferAttribute(normal, other)).normalize();
    for (const v of [mine, other]) normal.setXYZ(v, one.x, one.y, one.z);
  }
  for (let v = 0; v < normal.count; v++) if (union[v]) {
    one.fromBufferAttribute(normal, v).lerp(two.set(pts[3 * v], 0, pts[3 * v + 2]).normalize(), union[v]).normalize();
    normal.setXYZ(v, one.x, one.y, one.z);
  }
  if (paper) {
    const roots = g.clone();
    g.setIndex(faces.slice(0, young));
    roots.setIndex(faces.slice(young));
    roots.setAttribute('tex', new T.Float32BufferAttribute(rind, 3));
    b.add(g, colour, { id, kind: K.BIRCH, flat: true, seed });
    b.add(roots, '#6a5443', { id, kind: K.BARK, flat: true, seed });
  } else b.add(g, colour, { id, kind: K.BARK, flat: true, seed });
  wash(b, start, faces, tone);
  // Down there it takes on the colour of the ground.
  const moss = new T.Color('#3f5f1e'), dug = new T.Color('#30271c'), old = new T.Color(OLD_BARK), rough = new T.Color(), pigment = new T.Color();
  faces.forEach((v, corner) => {
    pigment.fromArray(b.c, start + 3 * corner);
    if (paper) {
      const aged = agedPaper(pts[3 * v], pts[3 * v + 1], pts[3 * v + 2], high);
      if (corner < young) pigment.lerp(rough.copy(old).multiplyScalar(tone[v]), aged);
      else pigment.lerp(rough.set('#c4ab94').multiplyScalar(tone[v]), .8 * (1 - aged));
    }
    pigment.lerp(dug, .8 * Math.min(1, soil[v])).lerp(moss, .95 * green[v]).toArray(b.c, start + 3 * corner);
  });
  loosen(b, first);
  litter(b, id, bed, DUFF[duff], { g0, metre, seed, tufts, strewn, leaves: paper ? FALLEN_LEAVES : null });
}
// The bark of an opaque trunk, without a sheet of paint: long plates, dark in the furrow on the one side and light along the free
// edge on the other, no two quite alike. On a `slant` stem, whose rings each turn half a side further, two triangles make a plate
// that narrows at either end, and it lies between its neighbours as the bark of an old pine does. On a straight one they are staves.
function barkPlates(b, start, sides, slant = false) {
  const own = (row, side) => .76 + .5 * Math.abs(Math.sin(side * 5.3 + row * 2.9 + .6));
  for (let q = 0; start + 18 * q < b.c.length; q++) {
    const side = q % sides, row = Math.floor(q / sides), slip = Math.sin(side * 2.1 + row * 4.7), low = own(row, side), high = own(row + 1, side);
    const light = slant ? [.36 * low, 1.32 * low, .88 * low, .8 * high, 1.32 * high, .36 * high] : [0, 1, 0, 1, 1, 0].map(free => low * (free ? 1.2 + .1 * slip : .44 + .16 * slip));
    for (const [corner, glow] of light.entries()) washCorner(b.c, start + 18 * q + 3 * corner, glow);
  }
}
// The foot of an opaque conifer: one skin of bark from the stem out into the same roots, twelve faces to a slight one and fourteen to a
// heavy one. Each is a round ridge that bends on its way and goes under the same litter as the roots of the painted tree (`bedding`).
// Its flanks lie in the dusk and the hollows between the roots are dark.
function rootSkin(b, id, colour, toes, girth, metre, centre = () => [0, 0, 0], paper = null, kind = 'spruce', tufts = 2, strewn = 0) {
  const bed = bedding(toes, girth(0), metre);
  const g0 = girth(0), pts = [], tex = [], tone = [], soil = [], faces = [], under = new Set(), n = toes.length;
  // `run` is how far down the stem and out along the root a corner lies, `off` how far beside its crest: the grain of the bark.
  const put = (x, y, z, light, earth, run, off, key) => {
    pts.push(x, y, z);
    tex.push((paper ? .7 : .9) * run / metre, 1.2 * off / metre, .31 * key);
    tone.push(light); soil.push(earth);
    return tone.length - 1;
  };
  for (const [k, root] of toes.entries()) {
    const { a, toe, heft, fork } = root, stout = .5 + .5 * heft, high = 2.9 * g0 * (.8 + .5 * heft), knee = 1.5 * g0, line = rootLine(root, knee), span = toe - knee, arm = toe > .95 * metre;
    const over = (path, t, up) => bed.rise(...path(t)) + up * metre;
    const gap = [toes[(k + n - 1) % n].a, toes[(k + 1) % n].a].map(other => a + (T.MathUtils.euclideanModulo(other - a + Math.PI, tau) - Math.PI) / 2);
    const stem = (at, y, reach, light, run, off) => { const [x, , z] = centre(y); return put(x + reach * Math.cos(at), y, z + reach * Math.sin(at), light, 0, run, off, k); };
    // A corner of a root: how far out, how far aside, how high.
    const on = (path, t, aside, y, light, earth, from = 0) => {
      const [x, z] = path(t), [u, v] = path(t + .02), long = Math.hypot(u - x, v - z);
      return put(x - aside * (v - z) / long, y, z + aside * (u - x) / long, light, earth, high + from + t * span, (1.5 + 1.5 * t) * aside, k);
    };
    const wide = stout * g0;
    const deep = r => -.04 * metre - .06 * r, low = (y, half) => Math.max(deep(.6 * toe), y - 2.1 * half);
    const top = stem(a, high, .89 * girth(high), .92, 0, 0), crest = on(line, 0, 0, Math.min(.285 * metre, .98 * wide), 1.14, 0);
    // Two rows across it on its way out: how far, how high its back, how broad to either side. An arm shows its back once more further out.
    const [[t1, y1, w1], [t2, y2, w2]] = arm ? [[.25, .5 * wide, .42], [.7, over(line, .7, .1), .3]] : [[.36, .5 * wide, .5], [.7, over(line, .7, .03), .36]];
    const bow = on(line, t1, 0, y1, 1.24, 0), nose = arm && on(line, t2, 0, y2, 1.12, 0), ends = [-1, 1].map(sign => on(line, 1, sign * .24 * wide, over(line, 1, -.06), .7, 0));
    for (const [side, at] of gap.entries()) {
      const sign = side ? 1 : -1, out = 1.2 * g0;
      const up = stem(at, 2.3 * g0, .88 * girth(2.3 * g0), .5, .2 * high, sign * .7 * g0), hem = put(out * Math.cos(at), deep(out), out * Math.sin(at), .16, 0, high, sign * .9 * g0, k);
      const flank = on(line, t1, sign * w1 * wide, low(y1, w1 * wide), .4, 0), hip = on(line, t2, sign * w2 * wide, low(y2, w2 * wide), .56, 0), end = ends[side];
      const skin = [[top, up, hem], [top, hem, crest], [crest, hem, flank], [crest, flank, bow], [bow, flank, hip], ...(nose ? [[bow, hip, nose], [nose, hip, end]] : [[bow, hip, end]])];
      for (const face of skin) faces.push(...(side ? face : [face[0], face[2], face[1]]));
    }
    faces.push(nose || bow, ends[1], ends[0]);
    for (const end of ends) under.add(end);
    if (!fork) continue;
    // A fork: it starts in the heart of the root and parts from it at a slant.
    const spur = forkLine(line, fork, span), heel = on(spur, 0, 0, .42 * wide, 1.1, 0, .2 * span), ridge = on(spur, .5, 0, over(spur, .5, .06), 1.1, 0, .2 * span), tips = [-1, 1].map(sign => on(spur, 1, sign * .2 * wide, over(spur, 1, -.06), .7, 0, .2 * span));
    for (const [side, tip] of tips.entries()) {
      const sign = side ? 1 : -1, hip = on(spur, .5, sign * .26 * wide, low(over(spur, .5, .06), .26 * wide), .54, 0, .2 * span);
      for (const face of [[heel, hip, ridge], [ridge, hip, tip]]) faces.push(...(side ? face : [face[0], face[2], face[1]]));
    }
    faces.push(ridge, tips[1], tips[0]);
    for (const tip of tips) under.add(tip);
  }
  // The pen follows every root to where it goes under.
  const loosen = sunken(pts, faces, face => face.filter(v => under.has(v)).length > 1), first = b.i.length / 4, start = b.c.length;
  shape(b, pts, faces, paper ? '#8a715d' : colour, id, K.BARK, tex, null, paper?.seed);
  const moss = new T.Color('#3f5f1e'), sheet = new T.Color('#d8baa0'), pigment = new T.Color();
  if (!paper) wash(b, start, faces, tone);
  // The old bark of a birch pales on its way up into the paper.
  faces.forEach((v, corner) => pigment.fromArray(b.c, start + 3 * corner).lerp(paper ? sheet : moss, paper ? .8 * T.MathUtils.smoothstep(pts[3 * v + 1], 1.1 * g0, 3.2 * g0) : .9 * soil[v]).toArray(b.c, start + 3 * corner));
  loosen(b, first);
  const lay = () => litter(b, id, bed, DUFF[paper ? 'birch' : kind], { g0, metre, seed: paper?.seed ?? .4, plain: !!paper?.plain, tufts, strewn, leaves: paper ? FALLEN_LEAVES : null });
  if (!paper) lay();
  // The litter of a birch comes last, once the foot of its stem has been washed dark.
  return [start / 3, faces.map(v => .7 * soil[v]), faces.map(v => Math.min(1.15, tone[v])), lay];
}
// One root of a tree you stand beside: a ridge of the stem's own bark, high and narrow where it leaves the wood, low and broad
// where it lies on the soil, its crest wandering a little, its toe under the ground. Its flanks go down into the soil.
// Where it comes out of the stem it lies in the stem's light, so no edge is drawn there. `bank` is how much further its flanks
// reach at the stem: between two roots they close the foot of it.
function rootRidge(b, id, colour, path, widths, key, steps, bank = 0, seed = undefined) {
  const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), long = curve.getLength(), up = new T.Vector3(0, 1, 0);
  const pts = [], tex = [], tone = [], faces = [], union = [], p = new T.Vector3(), way = new T.Vector3(), aside = new T.Vector3(), top = new T.Vector3();
  const profile = [[-1.15, null, .42], [-.8, .4, .84], [.12, 1.05, 1.18], [.82, .36, .78], [1.15, null, .4]];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, k = Math.min(path.length - 2, Math.floor(t * (path.length - 1)));
    const w = T.MathUtils.lerp(widths[k], widths[k + 1], t * (path.length - 1) - k) * (1 + .12 * Math.sin(i * 1.9 + key * 2.3));
    curve.getPoint(t, p);
    curve.getTangent(t, way);
    aside.crossVectors(way, up).normalize();
    top.crossVectors(aside, way);
    p.addScaledVector(aside, .3 * w * Math.sin(i * 1.3 + key) * Math.min(1, 3 * t));
    // The toe runs out to a point, and it does so under the ground: on a slope the soil falls away from the stem.
    if (i === steps) { top.multiplyScalar(.2); p.y -= .09; }
    for (const [j, [across, high, light]] of profile.entries()) {
      const crest = w * (i === steps ? .3 : 1) * (across + (j === 2 ? .3 * Math.sin(i * .9 + key * 1.7) : 0));
      if (high === null) {
        const foot = crest + Math.sign(across) * (.3 * Math.max(0, bank ? Math.min(.3, p.y) : p.y) + bank * T.MathUtils.smoothstep(t, 0, .2) * (1 - T.MathUtils.smoothstep(t, .3, .75)));
        pts.push(p.x + aside.x * foot, Math.min(-.03 - .07 * t, p.y - w), p.z + aside.z * foot);
      } else pts.push(p.x + aside.x * crest + top.x * w * high, p.y + aside.y * crest + top.y * w * high, p.z + aside.z * crest + top.z * w * high);
      union.push(1 - T.MathUtils.smoothstep(t, .03, .3));
      // The foot of a pine lies in its own dusk.
      tone.push(light * (.98 - .2 * t + .1 * Math.sin(i * 2.1 + j + key)) * (bank ? 1 - .36 * union.at(-1) : 1));
      if (i && j) {
        const c = 5 * i + j;
        faces.push(c - 6, c - 1, c - 5, c - 5, c - 1, c);
      }
    }
  }
  // The bark is measured out from the crest, over the flanks, so its plates keep their size down to the soil.
  const gap = (k, l) => p.fromArray(pts, 3 * k).distanceTo(top.fromArray(pts, 3 * l));
  for (let i = 0; i <= steps; i++) {
    const at = 5 * i, [a, c, d, e] = [0, 1, 2, 3].map(j => gap(at + j, at + j + 1));
    for (const y of [-a - c, -c, 0, d, d + e]) tex.push(long * i / steps, y, .31 * key);
  }
  const loosen = sunken(pts, faces, face => face.some(v => v % 5 === 0 || v % 5 === 4) || Math.min(...face) >= 5 * (steps - 1));
  const start = b.c.length;
  shape(b, pts, faces, colour, id, K.BARK, tex, g => {
    const { normal } = g.attributes, n = new T.Vector3(), out = new T.Vector3();
    for (let v = 0; v < normal.count; v++) if (union[v]) {
      out.set(pts[3 * v], 0, pts[3 * v + 2]).normalize();
      n.fromBufferAttribute(normal, v).lerp(out, .9 * union[v]).normalize();
      normal.setXYZ(v, n.x, n.y, n.z);
    }
  }, seed);
  wash(b, start, faces, tone);
  loosen(b, start / 3);
}
// The same patch from the middle distance: a low cone of few corners round the foot, blunt over the long roots. It is drawn as litter too.
function duffCone(b, id, toes, colours, { g0, metre, seed, high }) {
  const { edge } = bedding(toes, g0, metre), at = [], pts = [0, high * metre, 0], faces = [], litter = colours === DUFF.birch ? 31 : 30, tex = [0, 0, litter + .1];
  const ends = toes.map(root => { const [x, z] = rootLine(root, 1.5 * g0)(1); return [Math.atan2(z, x), Math.hypot(x, z) / metre]; });
  for (const [k, [a, far]] of ends.entries()) {
    const j = (k + 1) % toes.length;
    at.push(...(far > .95 ? [a - .2 / far, a + .2 / far] : [a]));
    // Beside a long root it draws in to the stem. Between two short ones it runs straight on.
    if (Math.max(far, ends[j][1]) > .95) at.push(toes[k].a + T.MathUtils.euclideanModulo(toes[j].a - toes[k].a, tau) / 2);
  }
  const round = at.map(a => T.MathUtils.euclideanModulo(a, tau)).sort((one, two) => one - two), n = round.length;
  for (const a of round) { const r = edge(a); pts.push(r * Math.cos(a), -.04, r * Math.sin(a)); tex.push(7.4 * r * Math.cos(a) / metre, 2.5 * r * Math.sin(a) / metre, litter + .98); }
  for (let k = 0; k < n; k++) faces.push(0, 1 + (k + 1) % n, 1 + k);
  const loosen = sunken(pts, faces, () => true), first = b.i.length / 4, start = b.c.length, [moss, duff, soil] = colours.map(c => new T.Color(c)), pigment = new T.Color();
  shape(b, pts, faces, '#ffffff', id, K.BARK, tex, null, seed);
  faces.forEach((v, corner) => pigment.copy(duff).lerp(moss, .35 + .25 * Math.sin(2.1 * v)).lerp(soil, v ? .3 : .5).multiplyScalar(v ? .85 : .7).toArray(b.c, start + 3 * corner));
  loosen(b, first);
}
// The same roots from the middle distance: five faces to each, a ridge that runs out as thin as a wrist.
function wedgeRoots(b, id, toes) {
  const pts = [], tex = [], tone = [], faces = [], shares = [];
  for (const [k, root] of toes.entries()) {
    const { a, toe, heft } = root, wide = .5 + .5 * heft, first = pts.length / 3, line = rootLine({ ...root, curl: 0 }, .3);
    const put = (x, y, z, run, off, light, moss) => { pts.push(x, y, z); tex.push(run, off, .31 * k); tone.push(light); shares.push(moss); };
    const corner = (t, aside, y, light) => {
      const [x, z] = line(t), [u, v] = line(t + .05), long = Math.hypot(u - x, v - z);
      put(x - aside * (v - z) / long, y, z + aside * (u - x) / long, .3 + t * toe, 1.4 * aside, light, 0);
    };
    put(.15 * Math.cos(a), .24 + .3 * heft, .15 * Math.sin(a), 0, 0, 1, 0);
    corner(.21, 0, .14 * wide, 1.25);
    for (const sign of [-1, 1]) put(.25 * Math.cos(a + .56 * sign), -.045, .25 * Math.sin(a + .56 * sign), .3, .2 * sign, .42, sign > 0 && k % 2 ? .6 : 0);
    for (const sign of [-1, 1]) corner(.97, .05 * sign * wide, -.045, .85);
    faces.push(...[0,1,2, 0,3,1, 1,4,2, 1,3,5, 1,5,4].map(p => first + p));
  }
  const loosen = sunken(pts, faces, face => face.some(v => v % 6 > 3)), first = b.i.length / 4, dice = b.seedRand;
  // The dice of these roots fell in `roots`.
  b.seedRand = () => .3;
  shape(b, pts, faces, '#79503c', id, K.BARK, tex);
  b.seedRand = dice;
  mossy(b, [first, faces.map(v => shares[v]), faces.map(v => tone[v])], MOSS);
  loosen(b, first);
}
// `pineFoot` is how broad the foot of a pine is drawn, 0 for any other tree.
function roots(b, id, origin, width, col, lod, spruce = false, pineFoot = 0, painted = false) {
  const toes = [];
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5, vigour = b.rand(),
      spread = width * (2.6 + vigour * 2.2);
    if (painted) {
      // The stem comes first, and its foot is made to measure (`rootFlare`). One seed for each of the three pieces a root was
      // once made of: what grows on the tree rolls after them.
      for (let k = 0; k < 3; k++) b.seedRand();
      toes.push({ toe: spruce ? .06 + spread : (.08 + 1.05 * spread) * pineFoot });
      continue;
    }
    if (pineFoot) {
      // Follow a low ridge out into the duff, one bank of bark curling
      // over the other. Stay inside the same spread as the simpler roots.
      const bend = .31 * Math.sin(i * 4.7 + .85);
      const height = .43 + .21 * Math.cos(i * 2);
      const at = (r, y, turn) => shift(origin, r * pineFoot * Math.cos(a + turn), y, r * pineFoot * Math.sin(a + turn));
      const path = [at(.149, height, 0), at(.164, height*.48, bend*.31),
        at(.253, .069, bend), at(spread*.81, .008, bend*.57), at(spread, -.047, bend*.44)];
      if (lod) {
        // A folded wedge carries the same ridge down to the ground. The wild trees are set .3 m deep: theirs start higher.
        if (!lod.forest) {
          // The stem comes first here too (`rootSkin`).
          b.seedRand();
          toes.push({ toe: (.08 + 1.05 * spread) * pineFoot });
          continue;
        }
        const wild = lod.forest === true;
        if (!wild) {
          // The same roots as on the other two (`footing`), in five faces: they are drawn in `pine`.
          b.seedRand();
          toes.push({ toe: (.08 + 1.05 * spread) * pineFoot });
          continue;
        }
        const ridge = [at(.16, .5 + height * .8, 0), at(.27, .36 + height * .3, bend*.31), at(.2 + spread*.46, .19, bend),
          at(.1 + spread, -.17, bend*.44), at(.25, .06, bend-.55), at(.25, .06, bend+.55)], faces = [0,1,4, 1,2,4, 2,3,4, 1,0,5, 2,1,5, 3,2,5], start = b.c.length / 3;
        shape(b, ridge.flat(), faces, '#503729', id, K.BARK);
        // It ends in moss, and there the pen lets go of it.
        mossy(b, [start, faces.map(v => [0, .3, .9, 1, .85, .85][v])], MOSS);
        continue;
      }
    }
    if (spruce && lod && !lod.forest && !lod.coarse) toes.push({ toe: .06 + .92 * spread });
    if (lod) continue;
    if (spruce) {
      // Narrow ridges and split toes sit partly in the duff. Carry
      // the angle of each spur up the bole as a fluted shoulder.
      const bend = .30 * Math.cos(i * 4.3 + .53);
      const angle = a + .23 * Math.cos(i * 2.32);
      const at = (d, h, turn) => shift(origin, Math.cos(angle + turn) * d, h, Math.sin(angle + turn) * d);
      const knuckle = at(.32, .14 + .03 * Math.sin(i * 2.7), .7 * bend), arch = at(.06 + .7 * spread, .022, 1.3 * bend), side = i % 2 ? -1 : 1;
      rootRidge(b, id, i % 2 ? '#694635' : '#5a3b2b', [at(.08, .5 + .14 * Math.sin(i * 2.7), -.1 * bend), at(.165, .3 + .08 * Math.sin(i * 2.7), .1 * bend), knuckle, arch, at(.06 + spread, -.03, .3 * bend)],
        [.05, .088, .082, .054, .03], i, 7);
      rootRidge(b, id, '#573a2c', [shift(pointBetween(knuckle, arch, .4), 0, -.02), at(.06 + .64 * spread, .012, bend + side * .3), at(.06 + .8 * spread, -.03, bend + side * .56)], [.022, .044, .022], i + 7, 2);
      continue;
    }
    const start = shift(origin, 0, width * 1.7);
    const end = shift(origin, Math.cos(a) * spread, -.012, Math.sin(a) * spread);
    branch(b, id, start, end, width * .7, .009, col, 5);
    // Fold two low root fingers into the loam on either side of the
    // buttress. Stay under its existing reach and behind its toe.
    for (const side of [-1, 1]) {
      const at = side > 0 ? .55 : .37;
      const yaw = a + side * (.27 + .08 * Math.sin(2.8 * i));
      const toe = shift(origin, Math.cos(yaw) * spread * .93, -.032, Math.sin(yaw) * spread * .93);
      branch(b, id, pointBetween(start, end, at), toe, width * .32, .013, col, 4);
    }
  }
  return toes;
}
// Bark ages from the ground up. Deep umber plates at the foot, russet up the
// bole, then the thin cinnamon bark of the last few summers. The same three
// tones colour a trunk at every distance, so it never changes on approach.
const barkAge = (h, plates, young) => {
  const old = 1 - T.MathUtils.smoothstep(h, plates * .3, plates * 1.5);
  const fresh = T.MathUtils.smoothstep(h, young * .5, young * 1.15);
  return [1.05 + .03 * old + .21 * fresh, 1 - .02 * old + .05 * fresh, .93 - .13 * old - .13 * fresh];
};
function ageBark(b, start, plates, young, foot = 0) {
  const upright = b.root ? b.root.clone().invert() : new T.Matrix4();
  const p = new T.Vector3();
  for (let n = start; n < b.c.length; n += 3) {
    const h = p.fromArray(b.p, n).applyMatrix4(upright).y, tone = barkAge(h, plates, young);
    const light = 1 + foot * (1 - T.MathUtils.smoothstep(h, .1, 1.1));
    for (let k = 0; k < 3; k++) b.c[n + k] *= tone[k] * light;
  }
}
// The knots of a pine, laid on the actual rings of the trunk so that each follows the grain even across a crook. The plates of
// the bark between them are painted (`BARK` in boughs.ts).
function pineKnots(b, id, rings, sides, variant) {
  const points = [], faces = [], tone = [];
  // Interpolate on the same triangle as the trunk, including where
  // a plate crosses the diagonal between two slightly twisted rings.
  const skin = (row, column, relief) => {
    const y = Math.floor(row), x = Math.floor(column);
    const u = column - x, v = row - y;
    const get = (i, j) => {
      const k = 3 * (i*sides + (j + sides) % sides);
      return rings.slice(k, k+3);
    };
    const a = get(y, x), c = get(y+1, x+1);
    const base = u + v <= 1 ? a : c;
    const right = get(y, x+1), top = get(y+1, x);
    const p = base.map((n, i) => n + (right[i]-n)*(base === a ? u : 1-v) + (top[i]-n)*(base === a ? v : 1-u));
    const axis = pointBetween(a, get(y, x + sides/2), .5);
    const centre = pointBetween(axis, pointBetween(c, get(y+1, x+1 + sides/2), .5), v);
    return pointBetween(centre, p, 1 + relief);
  };
  // Healed knots. An oval rim rises above the bark, then falls back
  // towards the dark heart where the spur broke away.
  for (const [row, angle, size] of [[2.6, .63, .92], [5.33, 4.2, .72], [2.04, 8.24, .77]]) {
    const k = tone.length;
    const column = angle + .45*variant;
    points.push(...skin(row, column, .028));
    tone.push(.16);
    for (let j = 0; j < 8; j++) {
      const a = j*tau/8;
      const u = Math.cos(a) * size, v = Math.sin(a) * size;
      points.push(...skin(row + v*.106, column + u*.29 + .07*v, .058 + .018*Math.sin(3*a)));
      points.push(...skin(row + v*(v > 0 ? .37 : .27), column + u*.62 + .089*v, -.016));
      tone.push(1.34 - .39*v, .71);
      const p = k + 1 + j*2, q = k + 1 + (j+1)%8*2;
      faces.push(k,p,q, p,p+1,q, q,p+1,q+1);
    }
    // A crooked, dark split tapers away from either end of the scar.
    for (const sign of [-1, 1]) {
      const edge = k + (sign === 1 ? 5 : 13);
      const j = tone.length;
      const y = row + sign*.3*size;
      const x = column + sign*.12*size;
      points.push(...skin(y, x-.06, .017), ...skin(y, x+.05, .022),
        ...skin(y + sign*.17, x+.16, .019), ...skin(y + sign*.39, x+.057, -.009));
      tone.push(.56, .7, .64, .84);
      if (sign === 1) faces.push(edge,j+1,j, j,j+1,j+2, j,j+2,j+3);
      else faces.push(edge,j,j+1, j+1,j,j+2, j+2,j,j+3);
    }
  }
  const start = b.c.length;
  shape(b, points, faces, '#795442', id, K.BARK);
  wash(b, start, faces, tone);
}

// The wood of a pine grows along a curve. Its rings stand close where the curve turns and far apart where it runs on, and lose
// their sides as it thins, so no triangle lies where nobody sees it. `sides` counts them ring by ring. A 1 at the end is a point.
// `girth` is the radius at a share of the length. With `parent` it grows out of other wood (`forked`): its first ring lies inside that,
// and the next where it has left the bark. `grain` paints the bark on, `anchor` is where its strokes start.
function grow(b, id, curve, girth, sides, colour, { parent = null, grain = 0, anchor = 0, seed = .37, tan = null } = {}) {
  const long = curve.getLength(), many = 40, spots = Array.from({ length: many + 1 }, (_, i) => curve.getPointAt(i / many));
  const socket = parent && forked(parent, [spots[0].toArray(), spots[8].toArray()], girth(0));
  // How far each spot is along the limb, counting its bends as well as its length.
  const run = [0];
  for (let i = 1; i <= many; i++) {
    const turn = i < many ? spots[i].clone().sub(spots[i - 1]).angleTo(spots[i + 1].clone().sub(spots[i])) : 0;
    run.push(run[i - 1] + 1 / many + .22 * turn);
  }
  const reach = u => { const k = Math.min(many - 1, Math.floor(u * many)); return T.MathUtils.lerp(run[k], run[k + 1], u * many - k); };
  const back = r => { let k = 1; while (k < many && run[k] < r) k++; return (k - 1 + (r - run[k - 1]) / (run[k] - run[k - 1])) / many; };
  const last = sides.length - 1, rows = [];
  // How far out the bark of the parent lets it go.
  const out = socket ? Math.min(.3, (parent.stout + .75 * girth(0)) / long / Math.max(.45, Math.sin(spots[8].clone().sub(spots[0]).angleTo(new T.Vector3(...parent.way))))) : 0;
  const first = 1, from = reach(out), whole = run[many];
  // A limb of three or four rings has them where its line strays furthest from the straight.
  if (!parent) {
    rows.push(0, 1);
    const [span, close] = [new T.Line3(), new T.Vector3()];
    while (rows.length <= last) {
      let most = -1, best = .5;
      for (let k = 1, at = 1; k < many; k++) {
        while (rows[at] < k / many) at++;
        const stray = span.set(curve.getPointAt(rows[at - 1]), curve.getPointAt(rows[at])).closestPointToPoint(spots[k], true, close).distanceTo(spots[k]);
        if (stray > most) { most = stray; best = k / many; }
      }
      rows.push(best);
      rows.sort((one, two) => one - two);
    }
  } else for (let i = 0; i <= last; i++) rows.push(i < first ? 0 : i === last ? 1 : back(from + (whole - from) * ((i - first) / (last - first)) ** 1.12));
  const pts = [], faces = [], tone = [], tex = grain ? [] : null, starts = [];
  const side = new T.Vector3(0, 1, 0), up = new T.Vector3(), off = new T.Vector3(), way = parent && new T.Vector3(...parent.way).normalize();
  // The painted bark mirrors itself where it closes. On most limbs that is along the top and underneath, never on the side one sees.
  if (Math.abs(curve.getTangentAt(0).y) > .85) side.set(1, 0, 0);
  for (const [i, u] of rows.entries()) {
    const n = sides[i], centre = curve.getPointAt(u), axis = curve.getTangentAt(u), radius = girth(u) * (socket && !i ? .8 : 1);
    side.addScaledVector(axis, -side.dot(axis)).normalize();
    up.crossVectors(axis, side);
    starts.push(pts.length / 3);
    for (let j = 0; j < n; j++) {
      const a = tau * j / n, roll = Math.cos(3 * a + 5 * u), width = n > 1 ? radius * (1 + .06 * roll) : 0;
      const point = centre.clone().addScaledVector(side, width * Math.cos(a)).addScaledVector(up, width * Math.sin(a));
      if (n > 1) socket?.swell(point, centre);
      pts.push(...point.toArray());
      // At the shoulder the strokes still climb with the wood it grows from. Then they run out along the limb.
      const s = u * long, lift = way ? off.subVectors(point, spots[0]).dot(way) : 0, free = way ? T.MathUtils.smoothstep(s, .8 * parent.stout, 2.2 * parent.stout + .12) : 1;
      tex?.push(anchor + (1 - free) * lift + .84 * s, Math.abs(a - Math.PI) * grain * radius / girth(0) + .035 * Math.sin(5.4 * s + 40 * seed) + .12 * free, .055 * Math.sin(a + 4 * u));
      tone.push((.93 + .1 * roll) * (.92 + .14 * Math.min(1, 3 * u)));
    }
    if (!i) continue;
    // Two rings that differ in their sides are sewn together by whichever corner comes next.
    const low = starts[i - 1], m = sides[i - 1], top = starts[i];
    for (let j = 0, k = 0; j < m || (n > 1 && k < n);) {
      if (n < 2 || k >= n || (j < m && (j + 1) / m <= (k + 1) / n)) { faces.push(low + j, low + (j + 1) % m, top + k % n); j++; }
      else { faces.push(low + j % m, top + (k + 1) % n, top + k); k++; }
    }
  }
  const start = b.c.length;
  shape(b, pts, faces, colour, id, K.BARK, tex, undefined, seed);
  wash(b, start, faces, tone);
  tan?.(start);
  // On three sides the light of the trunk would make a pale board of it: a `plain` one keeps its own.
  if (!parent?.plain) socket?.blend(b, start);
  // The line it was really drawn along. A limb of few rings cuts its corners, and a twig must start in the wood that is there.
  return rows.map(u => curve.getPointAt(u).toArray());
}
// The line of a pine limb. It leaves the trunk at an angle of its own, sinks or climbs, swings to one side and back, and lifts at its
// end. No two of them share a bend, and none has a corner. The low ones hang, the high ones reach up.
function limbLine(start, end, tip, index, roll) {
  const from = new T.Vector3(...start), to = new T.Vector3(...end), span = from.distanceTo(to);
  const bearing = Math.atan2(to.z - from.z, to.x - from.x), climb = Math.atan2(to.y - from.y, Math.hypot(to.x - from.x, to.z - from.z));
  const high = T.MathUtils.smoothstep(index, 3, 7.5), lot = roll();
  // One that comes out in front of the trunk turns to its side first. Seen end-on it would be a knob on the bark.
  const hand = to.z < from.z - .35 ? Math.sign(to.x - from.x) : lot < .5 ? -1 : 1;
  const dir = (swing, pitch) => new T.Vector3(Math.cos(bearing + swing) * Math.cos(pitch), Math.sin(pitch), Math.sin(bearing + swing) * Math.cos(pitch));
  // A low limb either comes out level and sinks, or starts up steeply and bows over.
  const arch = roll() < .4 + .35 * high, leave = climb + (arch ? .4 + .4 * roll() : -.2 - .24 * roll()), arrive = climb + (arch ? -.1 - .25 * roll() : .34 + .36 * roll());
  const one = from.clone().addScaledVector(dir(hand * (.1 + .28 * roll()), Math.min(1.25, leave)), .4 * span);
  const two = to.clone().addScaledVector(dir(hand * (.2 + .4 * roll()), Math.min(1.2, arrive)), -.36 * span);
  const bow = new T.CubicBezierCurve3(from, one, two, to), kink = (.03 + .025 * roll()) * span, turn = 6.28 * roll();
  const points = [0, .18, .38, .58, .79].map(u => {
    const p = bow.getPoint(u), sway = kink * Math.sin(Math.PI * u) * Math.sin(9.5 * u + turn);
    return p.add(new T.Vector3(-Math.sin(bearing) * sway, .8 * kink * Math.sin(Math.PI * u) * Math.cos(8 * u + turn), Math.cos(bearing) * sway));
  });
  // It runs on into the pad that lies furthest out, and thins away among the needles.
  return new T.CatmullRomCurve3([...points, to.clone().lerp(new T.Vector3(...tip), .15), new T.Vector3(...tip)], false, 'centripetal');
}
// Where the twig to a pad leaves the limb, and how it runs: off at a slant, not square, and bent up into the light on its way.
// The twigs of a limb share it out between them, so that no two leave it at one place.
function twigLines(limb, tips, roll) {
  const many = 40, spots = Array.from({ length: many + 1 }, (_, i) => limb.getPointAt(i / many)), long = limb.getLength();
  const forks = tips.map((tip, k) => {
    const p = new T.Vector3(...tip), far = spots.map(q => q.distanceTo(p)), near = Math.min(...far);
    return { k, p, near, u: far.indexOf(near) / many - near / Math.tan(.55 + .5 * roll()) / long };
  }).sort((one, two) => two.u - one.u);
  let before = 1;
  for (const fork of forks) before = fork.u = Math.max(.24, Math.min(fork.u, before - .1, .88));
  return forks.map(({ k, p, u }) => {
    const root = limb.getPointAt(u), way = limb.getTangentAt(u), span = root.distanceTo(p), run = p.clone().sub(root).normalize();
    const cross = new T.Vector3(-run.z, 0, run.x).multiplyScalar((roll() - .5) * .34 * span), lift = (.03 + .08 * roll()) * span;
    const one = root.clone().addScaledVector(way.clone().multiplyScalar(.75).add(run).normalize(), .4 * span).add(cross);
    one.y -= .5 * lift;
    const two = root.clone().lerp(p, .7).addScaledVector(cross, -.6);
    two.y -= lift;
    return { k, u, way, line: new T.CubicBezierCurve3(root, one, two, p) };
  });
}

export function pine(b, lod, variant = 0, painted = false) {
  const rand = b.rand,
    wood = nextId();
  // One long sweep into the wind, the taller pine curving back toward
  // the light. Keep the foot and the original heights of the branch sockets.
  const spine = variant ? [
    [0, 0, 0],
    [-.053, 1.34, -.017],
    [-.19, 2.27, .036],
    [-.29, 3.28, .32],
    [-.24, 4.01, .55],
    [.03, 5.12, .64],
    [.17, 5.72, .51],
    [.24, 6.283, .31],
    [.14, 7.005, -.21],
    [-.04, 7.516, -.48],
  ] : [
    [0, 0, 0],
    [.01, 1.34, -.06],
    [-.02, 2.27, .02],
    [-.12, 3.28, .14],
    [-.23, 4.01, .16],
    [-.55, 5.12, .04],
    [-.86, 5.72, -.08],
    [-1.18, 6.283, -.11],
    [-1.44, 7.005, .023],
    [-1.51, 7.516, .081],
  ];
  const boleAt = j => j ? .191 - .0175 * j : .219;
  // How far a point lies off the bark of the trunk.
  const offBark = ([x, y, z]) => {
    let least = Infinity;
    for (let j = 1; j < spine.length; j++) {
      const [u, v, w] = spine[j - 1], [dx, dy, dz] = [spine[j][0] - u, spine[j][1] - v, spine[j][2] - w];
      const t = Math.max(0, Math.min(1, ((x - u) * dx + (y - v) * dy + (z - w) * dz) / (dx * dx + dy * dy + dz * dz)));
      least = Math.min(least, Math.hypot(x - u - t * dx, y - v - t * dy, z - w - t * dz) - boleAt(j - 1) - t * (boleAt(j) - boleAt(j - 1)));
    }
    return least;
  };
  const foot = b.c.length;
  // The rules give both pines one circle to stand in, so their close roots leave the stem at the same breadth in metres.
  const metre = 1 / treeScale('pine', variant)[0], toes = footing('pine', variant % 2, roots(b, wood, spine[0], 0.184, P.bark, lod, false, painted ? 1.54 * metre : lod && !lod.coarse ? 1 : 0, painted));
  ageBark(b, foot, 2.6, 5.3);
  const axis = y => pointBetween(spine[0], spine[1], y / spine[1][1]);
  if (lod?.forest && toes.length) {
    wedgeRoots(b, wood, toes);
    duffCone(b, wood, toes, DUFF.pine, { g0: .2, metre, seed: .3, high: .17 });
  }
  if (painted || lod?.forest) {
    const radii = spine.map((_, j) => boleAt(j));
    // A wild one can stand a few steps off. Its fifth side takes the last room in its strips.
    const sides = painted ? 12 : lod.forest === true ? 5 : 4;
    const grain = b.t.length, bark = b.c.length;
    const rings = limb(b, wood, spine, radii, '#79503c', sides, painted ? 3 : 1, K.BARK, false, painted ? .34 : .23, lod?.forest !== true);
    // Cool grey outer bark gives way to cinnamon above the dead limbs.
    ageBark(b, bark, 2.6, 5.3);
    if (painted) {
      // Denser, shorter flakes at the foot, long strokes up the mast.
      for (let k = grain; k < b.t.length; k += 4) b.t[k] += 2.8 * (1 - Math.exp(-b.p[.75 * k + 1]));
      const seed = b.t[grain + 3], stem = barkAt(b, grain / 4);
      pineKnots(b, wood, rings, sides, variant);
      const flare = b.c.length;
      rootFlare(b, wood, '#79503c', { toes, duff: 'pine', tufts: toes.length > 4 ? 2 : 4, strewn: toes.length > 4 ? 4 : 23, centre: axis, metre, seed, stem, plates: .34 / radii[0], sweep: .33, lit: .663, cap: .392 * metre, girth: y => radii[0] - .034 * y,
        bark: (y, a) => y + 1.02 * Math.sin(a) + 2.8 * (1 - Math.exp(-y)) });
      ageBark(b, flare, 2.6, 5.3);
    }
  }
  else if (lod?.coarse) {
    // The bends one can see from across the lake. Neither end of the stem shows, and what they save is its foot.
    const bark = b.c.length, girth = spine.map((_, j) => 1.06 * boleAt(j)), rows = [0, 2, 3, 4, 5, 6, 7, 8, 9];
    limb(b, wood, rows.map(j => j ? spine[j] : [0, .025, 0]), rows.map(j => girth[j]), '#7a4c39', 4, 1, K.BARK, false, .3, false);
    farToes(b, wood, footing('pine', variant % 2, [{ toe: .74 }]), girth[0], .52, '#7a4c39', y => y);
    ageBark(b, bark, 2.6, 5.3);
  } else {
    const bark = b.c.length;
    const sides = lod ? 8 : 10;
    const girth = spine.map((_, j) => boleAt(j));
    // Thin as it is up among its needles, the top of an opaque stem needs no more than four sides. The foot has what that saves.
    const crown = toes.length ? 6 : spine.length;
    const skin = lod?.full ? '#79503c' : '#7a4c39', plates = lod?.full ? .3 : 0;
    limb(b, wood, spine.slice(0, crown + 1), girth.slice(0, crown + 1), skin, sides, 1, K.BARK, false, plates, !lod, null, 0, toes.length ? .5 : 0);
    if (toes.length) {
      if (!lod.full) barkPlates(b, bark, sides, true);
      const upper = b.c.length, dice = b.seedRand;
      b.seedRand = () => .4;
      limb(b, wood, spine.slice(crown), girth.slice(crown), skin, 4, 1, K.BARK, false, plates, false, null, 0, .5);
      b.seedRand = dice;
      if (!lod.full) barkPlates(b, upper, 4, true);
      rootSkin(b, wood, '#7a4c39', toes, y => boleAt(0) - .034 * y, metre, axis, null, 'pine');
    }
    ageBark(b, bark, 2.6, 5.3);
  }
  if (!lod?.coarse && !lod?.near)
    for (const [i, d, dy, dz] of [
      [1, -0.61, 0.24, -0.3],
      [2, 0.68, 0.29, 0.23],
      [4, 0.44, 0.51, -0.14],
      [6, -0.72, 0.72, 0.2],
    ]) {
      const p = spine[i],
        q = shift(p, d, dy, dz);
      if (lod) {
        tipStem(b, wood, p, q, .067);
        if (i < 4) tipStem(b, wood, pointBetween(p, q, .61), shift(q, -d * .32, .25, .16), .036);
      } else if (painted) {
        // A dead limb: heavy in its collar, crooked, and broken off to a splinter. What is left of its forks stands up in the light.
        const girth = .191 - .0175*i, crook = shift(pointBetween(p, q, .6), .044, i === 1 ? -.02 : -.082, .057);
        const roll = rng(311*i + variant), way = new T.Vector3(...spine[i + 1]).sub(new T.Vector3(...spine[i - 1])).normalize().toArray();
        const line = new T.CatmullRomCurve3([p, pointBetween(p, crook, .5), crook, shift(q, .12*d, .02 - .09*roll(), -.04)].map(v => new T.Vector3(...v)));
        const thick = .034 + .3*girth, wide = u => .006 + (thick - .006) * (1 - u) ** .8, anchor = p[1] + 2.8 * (1 - Math.exp(-p[1]));
        grow(b, wood, line, wide, [6, 6, 6, 5, 4, 3, 1], '#71543f', { parent: { at: p, way, stout: girth }, grain: .13, anchor, seed: roll() });
        // One fork is still whole and turns up. Lower down the other has snapped close to the wood.
        for (const [u, long, up, sides] of [[.58, .27 + .1*roll(), 1, [4, 3, 3, 1]], [.36, .1 + .05*roll(), .3, [3, 3, 1]]]) {
          const at = line.getPointAt(u), on = line.getTangentAt(u), hand = up === 1 ? 1 : -1, bend = .5*roll();
          const twig = new T.CatmullRomCurve3([[0, 0, 0], [.38, .2, .2], [.42 + .2*bend, .58, .42], [.24 + bend, 1, .5]].map(([x, y, z]) => new T.Vector3(x, up * y, hand * z).multiplyScalar(long)
            .applyAxisAngle(new T.Vector3(0, 1, 0), -Math.atan2(on.z, on.x)).add(at)));
          grow(b, wood, twig, v => .003 + .6 * wide(u) * (1 - v) ** .8, sides, '#71543f', { parent: { at: at.toArray(), way: on.toArray(), stout: wide(u) }, grain: .1, anchor, seed: roll() });
        }
        // Three old pieces rolled these dice.
        for (let old = 0; old < 3; old++) b.seedRand();
      } else {
        branch(b, wood, p, q, 0.056, 0.016);
        branch(b, wood, pointBetween(p, q, 0.74), shift(q, -d * 0.12, 0.33, 0.15), 0.024, 0.008);
      }
    }
  // The older lee crown is silver over blue, the low windward
  // silhouette has a warmer cast. Keep the underside deep in both.
  const colors = variant === 1
    ? ['#263f43', '#305459', '#507264', '#70917b', '#9ba972']
    : ['#223c34', '#315746', '#536e4c', '#758d57', '#9baa5c'];
  // Trunk socket, reach, rise, depth, vigour, offset along the stem.
  // A high broken fork and its long lower counterweight on the tall pine.
  const limbs = variant === 1 ? [
    [3, -1.26, -.08, -.84, .74, -.12],
    [4, 1.79, .02, .67, 1.17, -.26],
    [4, .82, .18, 1.75, .83, .16],
    [5, -1.16, .86, .68, .89, -.34],
    [5, .93, .08, -1.27, 1.14, -.19],
    [5, -.79, 1.78, .61, .86, .11],
    [6, -1.44, .25, -.89, .94, -.06],
    [7, 1.27, .16, .59, .82, -.31],
    [8, .54, .43, -.85, .88, -.27],
    [9, .05, .19, .18, .83],
  ] : [
    [3, -1.51, .12, -.39, 1.12],
    [4, 1.41, .49, .58, 1.04, -.34],
    [4, -.41, .07, 1.48, .84, .21],
    [5, -1.41, .49, .26, 1.21, -.33],
    [5, 1.23, .22, -.87, .98, -.07],
    [5, .43, .74, .94, .97, .13],
    [6, -.85, .65, -.81, .83, -.16],
    [7, 1.17, .41, .46, .79, -.27],
    [8, -.9, .17, .29, .91, -.41],
    [9, .03, .11, -.05, .98],
  ];
  if (variant === 2) {
    // The lone signal pine lost its western leader in a gale. A fork
    // below the scar now holds a second, shorter crown over the camp.
    limbs.push([6, -1.44, 1.01, -.31, 1.02], [7, -.74, .56, .34, .83],
      [5, -1.83, .43, .34, .78], [8, .58, .18, -.57, .65]);
  }
  // Years of wind off the open water. A limb on the lee side runs out long and
  // lifts at its tip, one that faces the weather stays short and holds less. The
  // signal pine keeps the crown its own gale left it.
  const lee = variant === 1 ? .42 : 2.83;
  for (const [index, reach, rise, depth, vigour, offset = 0] of limbs) {
    const gust = variant === 2 || index > 8 ? 0 : Math.cos(Math.atan2(depth, reach) - lee);
    const comb = 1 + (gust > 0 ? .24 : .34) * gust;
    const dx = variant === 2 ? reach * (reach > 0 ? 1.22 : .72) : reach * comb;
    const dz = depth * comb, dy = rise + .2 * Math.max(0, gust), s = vigour * (1 + .09 * gust);
    const start = offset ? pointBetween(spine[index], spine[index + Math.sign(offset)], Math.abs(offset)) : spine[index];
    const crook = .098 * Math.sin(index + reach);
    const elbow = shift(start, dx * (.49 + crook) + dz*.09, dy * .43 - .105 + .56 * crook, dz * .59 - dx*.08);
    const end = shift(start, dx, dy, dz);
    // The limb of a painted tree is drawn once its pads are placed (`limbWood`). The old one rolled these dice.
    const limbWood = painted || !!lod?.forest || !!lod?.full, tips = [], far = [];
    if (limbWood) b.seedRand();
    else if (lod?.coarse) b.seedRand();
    else if (lod?.near) limb(b, wood, [start, elbow, end], [.077 * s, .05 * s, .023 * s], P.bark, 5, 1, K.BARK, false, 0, false);
    else if (!lod) {
      branch(b, wood, start, elbow, 0.077 * s, 0.049 * s);
      branch(b, wood, elbow, end, 0.053 * s, 0.023 * s);
    }
    const id = nextId();
    if (limbWood) {
      // Skip all three rings of the solid fallback without moving the sockets.
      for (let j = 0; j < 6 * 22; j++) rand();
    } else {
      if (lod?.near) softCap(b, id, colors[index > 8 ? 1 : 2], K.NEEDLE, needlePad(end, .5 * s, .4 * s), index, rng(index), 3);
      for (let j = 0; j < 6 * 22; j++) rand();
    }
    // The five pads of a limb do not ring its end like plates on a table. Two or three run together into one heavy mass out where the limb
    // points, one hangs lower, and a small one stands apart from them, so the sky shows between the masses. A limb that comes straight
    // at the eye or goes straight away from it holds less, or the middle of the crown would close.
    const lot = rng(4807 + 97 * variant + 13 * index + Math.round(40 * (reach + 3))), first = Math.floor(5 * lot()), many = lot() < .55 ? 3 : 2;
    const run = Math.hypot(dx, dz) || 1, onward = .16 + .16 * lot(), hang = .1 + .18 * lot(), apart = .05 + .15 * lot(), full = (1 + .1 * gust) * (index < 9 && Math.abs(dz) > 1.2 * Math.abs(dx) ? .8 : 1);
    const role = k => { const n = (k + first) % 5; return n < many ? 0 : Math.min(3, n - many + 1); };
    for (let k = 0; k < 5; k++) {
      const a = k * 2.45 + index + variant * .91 + dz * .67;
      // Older outer whorls dip and open, young growth turns up at the tip.
      const extension = .66 + .23 * Math.cos(k * 1.57 + index);
      const pitch = (.26 + .08*Math.sin(index * .77)) * Math.cos(a + dz + index)
        + .12 * Math.sin(1.91 * k + index) + .021 * (index - 5);
      const part = index > 8 ? 3 : role(k), close = [.62, 1, 1.02, 1][part], on = [onward, 0, -.04, 0][part] * s;
      const tip = shift(end, (Math.cos(a) * extension - .148) * s * close + on * dx / run, ((pitch + rand() * .43) * [.66, .8, 1, .9][part] + [.04, -hang, apart, 0][part]) * s, Math.sin(a) * .64 * s * close + on * dz / run);
      tips.push(tip);
      if (!lod && !painted) {
        if (k < 2) branch(b, wood, elbow, tip, 0.029, 0.014);
        else tipStem(b, wood, end, tip, .038 * s);
      }
      const scale = Math.min(.9, (.462 + rand() * .467) * full * [1.2, .98, .84, 1][part]) * s;
      const colour = k === 2 && index >= 6 ? 4 : index < 5 && pitch < 0 ? 1 : 1 + (index + k) % 3;
      if (lod?.coarse) {
        far.push([colors[colour], tip, scale, index * 647 + k + Math.round(71 * (dz+2))]);
        for (let j = 0; j < 6 * 12; j++) rand();
        continue;
      }
      if (limbWood) {
        // Each of the old stems rolled a die for its bark. The needles roll after them.
        for (let old = painted && k < 2 ? 2 : 1; old > 0; old--) b.seedRand();
        tuft(b, id, colors[colour], K.NEEDLE, tip, scale, a, index * 647 + k + Math.round(71 * (dz+2)), lod?.full ? 'full' : !!lod, start, index > 8, offBark, index < 7, wood);
        for (let j = 0; j < 6 * 12; j++) rand();
        continue;
      }
      const random = rng(index * 647 + k + Math.round(71 * (dz+2)));
      const wide = scale * (1.2 + .2 * random()), tall = scale * (.66 + .18 * random());
      // A pad reaches on from its trunk, as the bough does that carries it. Round ones would sit there like umbrellas.
      const bearing = Math.atan2(tip[2] - spine[index][2], tip[0] - spine[index][0]);
      // Beside the tree each pad is four smaller ones. Up close the needles stand out of every hem.
      for (let j = 0; j < (lod ? 1 : 4); j++) {
        const turn = lod ? a : a + j * 2.4 + .5 * random(), size = lod ? 1 : .42 + .2 * random(), off = lod ? 0 : [.16, .6, .48, .62][j] * wide;
        const pad = needlePad(shift(tip, off * Math.cos(turn), lod ? 0 : .13 * tall * (1 - j), off * Math.sin(turn)), wide * size, tall * size, lod ? .14 : 0, bearing);
        const hem = softCap(b, id, colors[colour], K.NEEDLE, pad, turn, random, !lod ? 4 : scale > .8 * s ? 6 : scale > .62 * s ? 5 : 4);
        fringe(b, id, colors[Math.min(4, colour + 1)], K.NEEDLE, pad, turn, random, hem, 2, .24, lod ? 1 : 2);
      }
      for (let j = 0; j < 6 * 12; j++) rand();
    }
    const roll = rng(7919 * variant + 131 * index + Math.round(50 * (dx + 3)));
    // The pad furthest out along the limb is the one it ends in, at every distance.
    const ahead = p => (p[0] - start[0]) * dx + (p[2] - start[2]) * dz + .5 * (p[1] - start[1]) * dy;
    const lead = tips.reduce((best, p) => ahead(p) > ahead(best) ? p : best);
    if (lod?.coarse) {
      // The limb of the close tree with one bend in it, or none on a short one. The needles start on that wood, each spray where the
      // close tree has its twig, and run out to where they always ended.
      const line = limbLine(start, end, lead, index, roll), twigs = twigLines(line, tips.filter(p => p !== lead), roll), long = index < 8 && Math.hypot(dx, dz) > .95;
      const drawn = grow(b, wood, line, u => (.1 * (1 - u) + .024) * s, long ? [3, 3, 1] : [3, 1], '#614637', { grain: .13 });
      for (const [col, tip, scale, seed] of far) {
        const twig = twigs.find(({ k }) => tips.filter(p => p !== lead)[k] === tip);
        farPad(b, id, col, tip, scale, seed, start, nearestOn(drawn, twig ? twig.line.getPoint(0).toArray() : line.getPointAt(.6).toArray()));
      }
    }
    if (limbWood) {
      const line = limbLine(start, end, lead, index, roll), twigs = twigLines(line, tips.filter(p => p !== lead), roll);
      const stem = .191 - .0175 * (index + offset), thick = Math.min(.04 + .071 * s, .78 * stem), thin = .016 * s;
      // Each fork takes its share of the wood with it.
      const girth = u => thin + (thick - thin) * (1 - u) ** .85 * (1 - .24 * T.MathUtils.smoothstep(u, .25, .7));
      const along = new T.Vector3(...spine[Math.min(9, index + 1)]).sub(new T.Vector3(...spine[index - 1])).normalize().toArray();
      const anchor = start[1] + 2.8 * (1 - Math.exp(-start[1]));
      // Young bark is as warm as the trunk beside it, and browner further out.
      const tan = from => {
        for (let n = from; n < b.c.length; n += 3) {
          const tone = barkAge(start[1] + .4, 2.6, 5.3);
          for (let k = 0; k < 3; k++) b.c[n + k] *= 1 + .6 * (tone[k] - 1);
        }
      };
      if (lod) {
        const drawn = grow(b, wood, line, u => girth(u) * 1.1, index < 4 || (index === 4 && Math.abs(reach) > 1) ? [3, 3, 3, 3, 1] : [3, 3, 3, 1], '#614637');
        for (const { u, line: twig } of twigs) archedStem(b, wood, nearestOn(drawn, twig.getPoint(0).toArray()), twig.getPoint(.5).toArray(), twig.getPoint(1).toArray(), Math.min(.62 * girth(u), .046 * s), '#684a37');
      } else {
        // The long ones have more rings, for more of them shows.
        grow(b, wood, line, girth, index > 8 ? [5, 5, 4, 4, 3, 1] : Math.hypot(dx, dz) < .9 ? [7, 6, 6, 5, 5, 4, 3, 1] : index === 4 && Math.abs(reach) > 1 ? [7, 7, 7, 7, 7, 6, 6, 5, 4, 3, 1] : index < 4 ? [7, 7, 7, 7, 6, 6, 5, 4, 4, 3, 1] : [7, 7, 7, 7, 6, 6, 5, 4, 3, 1], '#79503c', { parent: { at: start, way: along, stout: stem }, grain: .17, anchor, seed: roll(), tan });
        const longest = twigs.map(({ line: twig }) => twig.getLength()).sort((one, two) => two - one)[1];
        for (const { u, way, line: twig } of twigs) {
          const stout = girth(u), base = Math.min(.7 * stout, .056 * s), fine = .011 * s;
          grow(b, wood, twig, v => fine + (base - fine) * (1 - v) ** .9, twig.getLength() < longest ? [3, 3, 3, 1] : [4, 4, 4, 3, 3, 1], '#754d36',
            { parent: { at: twig.getPoint(0).toArray(), way: way.toArray(), stout }, grain: .11, anchor: anchor + 3 * u, seed: roll(), tan });
        }
      }
    }
  }
}

// Turn each face away from the heart of its crown. The sunny shoulder of a whole tree lightens together, and a bough
// seen from beneath shows its blue underside instead of a random facet.
function facing(positions, indices, heart) {
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), out = new T.Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, 3 * indices[i]);
    b.fromArray(positions, 3 * indices[i + 1]);
    c.fromArray(positions, 3 * indices[i + 2]);
    out.copy(a).add(b).add(c).divideScalar(3);
    out.set(out.x - heart[0], out.y - heart[1], out.z - heart[2]);
    if (b.sub(a).cross(c.sub(a)).dot(out) < 0) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  }
}
// A whole painted spray, folded down along its twig: four triangles where a `bunch` takes two, and from the side it still
// shows a face. Its light turns with the ball of needles or leaves it fills, and hardly with the card.
function sprig(b, id, colour, kind, cell, point, tint, { heart, radius, shade }) {
  const cut = cardCut(kind, cell), leaf = kind === K.LEAF;
  const pts = [], uv = [], pigment = [], faces = [0,3,1, 3,4,1, 1,4,2, 4,5,2];
  for (const t of [0, 1]) for (const side of [-1, 0, 1]) {
    const at = point(t, 2 * cut[t] * side);
    pts.push(...at);
    uv.push((cell % 4 + .5 + cut[t] * side) / 4, (Math.floor(cell / 4) + t) / 2, 100);
    pigment.push(tint * shade(at));
  }
  facing(pts, faces, heart);
  const idx = topLast(faces, k => pts[3 * k + 1]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setAttribute('tex', new T.Float32BufferAttribute(uv, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const { normal } = g.attributes, n = new T.Vector3(), out = new T.Vector3(), middle = new T.Vector3(...heart);
  for (let v = 0; v < normal.count; v++) {
    out.fromArray(pts, 3 * v).sub(middle);
    // At the heart there is no way out to turn to. A root lit from there would take the pale rim light.
    const turn = .8 * Math.min(1, out.length() / radius);
    n.fromBufferAttribute(normal, v);
    out.normalize();
    if (leaf) n.multiplyScalar(.2).addScaledVector(out, turn).normalize();
    else n.copy(needleLight(n, out, turn));
    normal.setXYZ(v, n.x, n.y, n.z);
  }
  const start = b.c.length;
  b.add(g, colour, { id, kind, flat: true, seed: PLAIN_SEED });
  wash(b, start, idx, pigment, leaf);
}

// Three triangular faces tapering to a socket inside the final cluster.
function tipStem(b, id, root, tip, width, colour = '#684a37') {
  const tangent = new T.Vector3(...tip).sub(new T.Vector3(...root)).normalize();
  const side = new T.Vector3(0, 1, 0).cross(tangent).normalize().multiplyScalar(width);
  const up = tangent.cross(side);
  const points = [...tip];
  for (let i = 0; i < 3; i++) {
    const a = tau * i / 3;
    points.push(...new T.Vector3(...root).addScaledVector(side, Math.sin(a)).addScaledVector(up, Math.cos(a)).toArray());
  }
  shape(b, points, [0,1,2, 0,2,3, 0,3,1], colour, id, K.BARK);
}

// A twig of a birch: a flat strip that ends in a point, one triangle, or three with a bend in them. One that runs level stands on
// its edge, so whoever looks at it from the side sees all of it. The more it climbs, the further it is turned, one half of it to the
// left and the other to the right: no side sees all of it from its edge. The outer half of a `crossed` one has a second face
// across the first: against the sky a long shoot would vanish where one looks along it, and its leaves would float.
function birchTwig(b, id, path, width, colour, crossed = false) {
  const line = path.map(p => new T.Vector3(...p)), run = line.at(-1).clone().sub(line[0]).normalize(), climb = Math.abs(run.y);
  const tall = new T.Vector3(0, 1, 0).addScaledVector(run, -run.y);
  if (climb > .98) tall.set(1, 0, 0);
  tall.normalize();
  const aside = run.clone().cross(tall).multiplyScalar(.9 * Math.sqrt(climb)), points = [];
  for (const [k, p] of line.slice(0, -1).entries()) for (const side of [-1, 1]) points.push(...p.clone().addScaledVector(tall.clone().addScaledVector(aside, k ? -1 : 1).normalize(), side * width * (k ? .8 : 1)).toArray());
  points.push(...path.at(-1));
  const n = 2 * line.length - 2;
  if (crossed) for (const side of [-1, 1]) points.push(...line.at(-2).clone().addScaledVector(tall.clone().addScaledVector(aside, n > 2 ? -1 : 1).cross(run).normalize(), side * width * .7).toArray());
  shape(b, points, [...(n > 2 ? [0,1,2, 1,3,2] : []), n - 2, n - 1, n, ...(crossed ? [n + 1, n + 2, n] : [])], colour, id, K.BARK, null, ({ attributes: { normal } }) => {
    // Lit from above, whichever side of the strip looks at us.
    for (let k = 0; k < normal.count; k++) normal.setXYZ(k, .45 * normal.getX(k), .5 * Math.abs(normal.getY(k)) + .75, .45 * normal.getZ(k));
  });
}

// No two bells of a birch are alike: half of them are long tassels, the others are broad. How wide and how deep a bell
// hangs, in shares of its size, is the same at every distance.
const bellShape = (seed, random) => {
  // Some are flat and wide, some short, and some trail like a rope.
  const [broad, deep] = [[1.28, .74], [.8, 1.36], [1.08, .92], [.88, 1.2], [1.2, .86]][seed % 5];
  return { broad: broad + .24 * random(), deep: deep + .28 * random(), lean: .42 * random() - .1 };
};

// A pine carries its needles in plumes with sky between them. Each runs out `way` from the wood: broad at the shoulder, narrow at the tip.
// Rounder pads would close up into the crown of an oak. No two weigh the same, and its first die says which kind one is, at every distance:
// a third are heavy and lie domed over their limb, a third are thin and lifted to the light, and of the others some hang off its end.
const flatPad = (centre, size, random, way) => {
  const kind = random(), depth = random(), heavy = kind > .66, thin = kind < .34, hangs = !heavy && !thin && kind > .5;
  const tall = size * (heavy ? .8 + .2 * depth : thin ? .4 + .14 * depth : .58 + .18 * depth);
  const pad = needlePad(centre, size * (heavy ? 1.18 + .14 * depth : thin ? 1.24 + .1 * depth : 1.22 + .16 * depth), tall), { at } = pad, c = Math.cos(way), s = Math.sin(way);
  // How far its tip stands above its shoulder, in shares of its size, and how far its edges sink.
  const curl = (thin ? .2 + .14 * depth : hangs ? -.36 - .16 * depth : heavy ? .1 - .24 * depth : .3 * Math.sin(41 * size + 3.1 * way)) * size / tall, dome = heavy ? .34 : thin ? .1 : .2;
  // Sun on its crest and dusk in its belly, more of either than on the rounder pads of the old pines.
  return { ...pad, shade: p => 1.04 + 1.7 * (pad.shade(p) - .92), at: (x, y, z) => {
    const out = x*c + z*s, aside = z*c - x*s, u = out * (.99 + .11*out), v = aside * (.97 - .2*out);
    return at(u*c - v*s, y + curl*out*Math.abs(out) - dome*aside*aside, u*s + v*c);
  } };
};

// The twigs of a pad, in shares of its size: where one leaves the wood (ahead, up, aside), its turn off the bough, its length, and how
// much higher its tip stands than its foot.
function frame(seed) {
  // Dice of its own, so that the far pad finds the same twigs.
  const random = rng(3 * seed + 1), dice = () => random() - .5, hand = seed % 2 ? 1 : -1, kind = seed % 5 % 3, twigs = [];
  const from = (one, t, side, off, long, lift) => twigs.push({ root: [one.root[0] + t * one.long * Math.cos(one.turn), one.root[1] + one.lift * t, one.root[2] + t * one.long * Math.sin(one.turn)],
    turn: one.turn + side * (off + .3 * dice()), long: long * (.84 + .32 * random()), lift });
  const lead = (turn, long, lift) => { const one = { root: [-.18, 0, 0], turn: turn + .24 * dice(), long: long * (.9 + .24 * random()), lift: lift + .2 * dice() }; twigs.push(one); return one; };
  if (kind === 0) {
    // A long feather: its shoots leave it left and right, each shorter than the one before.
    const one = lead(0, 1.26, .12);
    from(one, .1, hand, 1.06, .86, .22 * dice() - .06);
    from(one, .32, -hand, .9, .72, .3 * dice() + .1);
    from(one, .52, hand, .76, .52, .3 * dice() + .06);
    from(one, .7, -hand, .62, .38, .2 * dice());
  } else if (kind === 1) {
    // A fork, one arm longer than the other, the short one hanging a little.
    const one = lead(hand * .36, 1.2, .2), two = lead(-hand * .52, .98, -.08);
    from(one, .42, hand, .74, .54, .16);
    from(two, .34, -hand, .8, .56, -.12 + .2 * dice());
    from(one, .02, hand, 1.4, .56, .24 * dice());
  } else {
    // An open hand.
    for (const [k, long] of [[0, 1.16], [1, .92], [-1, .84], [2, .6], [-2, .66]]) lead(k * .7 * hand, long, .16 - .1 * Math.abs(k) + .16 * dice());
  }
  return twigs;
}

// The tip joins the wood. Let a handful of individual shoots
// break its outline, catching light across the fork at different angles.
function tuft(b, id, col, kind, centre, size, angle, seed, mid, socket = centre, crest = false, offBark = null, low = false, stem = id) {
  const random = rng(seed);
  // Light the pad as part of the whole crown, from a point back along its limb.
  const heart = shift(pointBetween(centre, socket, .4), 0, -.42 - .75 * size, 0);
  if (kind === K.LEAF) {
    // The shoot ends in a loose bell of hanging bunches, the way a birch weeps. Many small bunches lie over one another
    // like shingles, so the outline is leaves from every side and no card is wide enough to read as a leaf itself.
    // Most trail a last twig on the side away from the wood.
    const u = Math.cos(angle), v = Math.sin(angle);
    const { broad, deep, lean } = bellShape(seed, random), wide = size * broad, tall = size * deep;
    // It hangs a little out from the wood, more the lower down.
    const at = (x0, y, z) => { const x = x0 - lean * Math.min(0, y); return shift(centre, wide * (x*u - z*v), tall * y, wide * (x*v + z*u)); };
    // Sun on the crest, shade where the bunch hangs over itself.
    const shade = p => 1.2 + .42 * Math.max(-1, Math.min(1, (p[1] - centre[1] - .05*tall) / (.75*tall)));
    const ball = { heart: at(0, -.12, 0), radius: .7*wide, shade };
    // Root, bearing and drop of a bunch, its length and half its width, and how far it is turned about its own twig.
    const turn = () => 1.1 * (random() - .5);
    const hang = (root, a, pitch, span, width, cell, tint, roll, airy) => {
      const c = Math.cos(a), s = Math.sin(a), out = Math.cos(pitch), down = Math.sin(pitch);
      const point = (t, side) => {
        const along = span * t, w = width * side;
        return at(root[0] + c*out*along - s*w + roll*c*w*.4, root[1] + down*along + roll*w, root[2] + s*out*along + c*w + roll*s*w*.4);
      };
      if (cell < 8) sprig(b, id, col, kind, cell, (t, side) => shift(point(t, side), 0, -.3 * size * width * Math.abs(side), 0), tint, ball);
      else bunch(b, id, col, kind, cell, point, tint, ball, airy);
    };
    const twist = random() * 6.28;
    // One whole spray fills the bell from within. From a few canoe lengths off one bell in four keeps it.
    const whole = turn();
    if (!mid || seed % 8 < 2 && mid !== 'far') hang([0, 0, 0], twist, -1.02, .92, .58, 5 + seed%2, .86, whole);
    // The wood of it forks: one bunch runs out along a twig that arches over and hangs at its end, one is an open hand whose twigs
    // reach up and out, and only the third is a bell.
    const build = (seed >> 1) % 3, hand = seed % 2 ? 1 : -1, dice = () => .16 * (random() - .5);
    const twigs = build === 0 ? [[-.2, .3 + dice(), .06 * hand], [.24, .46 + dice(), .26 * hand], [.6, .2 + dice(), -.16 * hand], [.88, -.2 + dice(), .12 * hand]]
      : build === 1 ? [[.02, .34 + dice(), 0], [.62, .5 + dice(), .28 * hand], [-.3, .5 + dice(), .56 * hand], [.22, .06 + dice(), -.66 * hand]]
        : [[.1, .5 + .12*random(), .04], [.5, .2 + .12*random(), .1], [-.12, .22, .5], [-.06, .14 + .1*random(), -.52]];
    // How steeply its leaves hang, and how much longer the ones at the end of a twig are.
    const steep = [1, .5, 1.12][build], trail = [1.2, .9, 1][build];
    // Each twig rises a little on its way out before it sinks to its end. Every bunch hangs on that line.
    const spot = ([x, y, z], t) => [x * t, y * t + .9 * Math.hypot(x, z) * t * (1 - t), z * t], hung = [], share = [];
    if (!mid) for (const root of twigs) birchTwig(b, id, [centre, at(...spot(root, .5)), at(...spot(root, 1))], .012 * size + .0045, '#74503c');
    // A small cluster is a few leaves on a twig, a large one is heavy with them.
    const bunches = [], more = size < .3 ? -1 : size > .46 ? 1 : 0;
    for (const [k, root] of twigs.entries()) {
      const away = k ? Math.atan2(root[2], root[0]) : twist, count = (k ? 5 : 6) + more;
      for (let j = 0; j < count; j++) {
        const a = k ? away + (j - 2) * .72 + .4*(random() - .5) : away + j*1.05 + .4*(random() - .5);
        const pitch = j === 1 ? .1 - .5*random() : (k ? -.55 - .95*random() : -.3 - .7*random()) * steep + (build === 1 && k === j % 4 ? .5 : 0);
        // The first hangs from the very end: no bare point stands out of the leaves like a thorn.
        const lot = random(), lie = j ? .55 + .42*lot : .97;
        hung.push(k); share.push(lie);
        bunches.push([spot(root, lie), a, pitch, (k ? .43 + .38*random() : .6 * (.85 + .4*random())) * (k === 3 ? trail : 1), .31 * (.88 + .34*random()), 8 + (seed + 3*k + j)%4, .93 + .2*random(), turn()]);
      }
      // The outer twig trails, its two last bunches at right angles: from any side one of them shows its face.
      if (k === 1) for (let j = 0; j < 2; j++) hung.push(build ? 1 : 2), share.push(.97 - .2*j), bunches.push([spot(twigs[build ? 1 : 2], .97 - .2*j), 1.57*j + .8*(random() - .5), -1.2 - .3*random(), .5, .28, 8 + (seed + j)%4, .9, turn()]);
    }
    if (!mid) for (const [n, one] of bunches.entries()) hang(...one, n%3 > 0);
    // From there ten of the same bunches make the bell, a little larger. They hang where the close ones hang, so it keeps
    // its outline when the drawings change places.
    else {
      const picks = { far: [0, 6, 11, 18], full: [0, 2, 4, 6, 8, 9, 11, 13, 14, 15, 18, 21] }[mid] ?? [0, 2, 4, 6, 9, 11, 15, 18, 21];
      const chosen = picks.map(n => Math.round(n * (bunches.length - 1) / 22)), far = mid === 'far';
      // The longest twigs are drawn, and what hangs on the others moves in to the end of the shoot. No bunch floats beside its wood.
      const long = [0, 1, 2, 3].filter(k => chosen.some(n => hung[n] === k)).sort((k, l) => Math.hypot(...twigs[l]) - Math.hypot(...twigs[k])).slice(0, far ? 0 : mid === 'full' ? 3 : 2);
      // A twig ends where its last bunch hangs, not as a bare stick beyond it.
      for (const k of long) birchTwig(b, stem, [centre, at(...twigs[k].map(x => x * (.08 + Math.max(...chosen.filter(n => hung[n] === k).map(n => share[n])))))], .017 * size + .007, '#7d5641');
      // None hangs lower than the shallow half of the close bell does: walkers pass beneath.
      const hem = Math.min(...bunches.map(([root, , pitch, span]) => root[1] + span * Math.sin(pitch)));
      for (const n of chosen) {
        const [, a, pitch, span, width, cell, tone, roll] = bunches[n], twig = twigs[hung[n]], out = share[n] * (long.includes(hung[n]) ? 1 : far ? .14 : .4);
        // One that lies flat would be a sliver from the side: each is turned over far enough to show its leaves.
        const over = (roll < 0 ? -1 : 1) * Math.max(.62, Math.abs(roll)), wide = (far ? 1.8 : mid === 'full' ? 1.3 : 1.36) * width, reach = (far ? 1.6 : 1.17) * span, foot = twig.map(x => x * out);
        const low = foot[1] + reach * Math.sin(pitch) - .5 * Math.abs(over) * wide;
        hang(foot, a, pitch, low < hem ? reach * Math.max(.6, (foot[1] - hem) / (foot[1] - low)) : reach, wide, cell, tone, over);
      }
    }
    return;
  }
  // A pad of needles on the end of its twig: brushes pointing out every way from the wood, more to the sides than up, and
  // the lowest hanging. From the lake it is a flat cloud with a ragged edge, from beneath a dark heart with the light
  // around it.
  const way = Math.atan2(centre[2] - socket[2], centre[0] - socket[0]), pad = flatPad(centre, size, random, way);
  // A fork that would grow through the trunk swings aside, no further than it must.
  const beside = offBark && offBark(centre) < 1.4 * pad.wide;
  let forks = 0;
  const through = point => beside && [.15, .5, .85].some(t => [-.8, 0, .8].some(side => offBark(point(t, side)) < 0));
  const brush = (a, pitch, from, span, width, roll, cell, tint, out = 0) => {
    const lay = turned => brushOn(pad, [out * Math.cos(way + turned), 0, out * Math.sin(way + turned)], way + turned, pitch, from, span, width, roll);
    let point = lay(a);
    if (through(point)) point = [.4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6].map(swing => lay(a + swing)).find(one => !through(one)) ?? point;
    const own = ownInk(id, b.p.length / 9);
    if (cell < 8) sprig(b, own, col, kind, cell, (t, side) => shift(point(t, side), 0, -.16 * size * Math.abs(side), 0), tint, pad);
    else bunch(b, own, col, kind, cell, point, tint, pad, !mid && forks++%3 > 0);
  };
  const twist = random() * 6.28;
  // One whole forked spray lies in the heart of the pad. Drawn as wide as the pad, its long straight twigs would show.
  // Beside the tree a fork crosses it and closes the last gaps.
  brush(.2 * (random() - .5), mid ? .02 : .06, 0, mid ? .86 : .7, mid ? .52 : .4, (seed%2 ? 1.2 : -1.2) + .3 * (random() - .5), 3, mid ? .7 : .72);
  if (!mid) brush(1.57, .06, -.36, .76, .36, 1.2, 8 + seed%4, .86);
  // No two pads are built alike. One is a long feather, one forks in two, one is an open hand. Each twig of it carries a plume of its
  // own that narrows to a point, and between two of them there is sky.
  const twigs = frame(seed);
  const place = ({ root, turn, long, lift }, t) => [root[0] + t * long * Math.cos(turn), root[1] + lift * t, root[2] + t * long * Math.sin(turn)];
  const world = p => pad.at(p[0] * Math.cos(way) - p[2] * Math.sin(way), p[1], p[0] * Math.sin(way) + p[2] * Math.cos(way));
  // One spray of a twig: how far out it starts and how long it is in shares of the pad, how far it turns off the twig, its pitch, half its width and its roll.
  const on = (twig, t, span, off, pitch, width, roll, cell, tint) => {
    const [ahead, up, aside] = place(twig, t), foot = [ahead * Math.cos(way) - aside * Math.sin(way), up, ahead * Math.sin(way) + aside * Math.cos(way)];
    const lay = swing => brushOn(pad, foot, way + twig.turn + off + swing, pitch, 0, span, width, roll);
    let point = lay(0);
    if (through(point)) point = [.4, -.4, .8, -.8, 1.2, -1.2, 1.6, -1.6].map(lay).find(one => !through(one)) ?? point;
    bunch(b, ownInk(id, b.p.length / 9), col, kind, 8 + cell%4, point, tint, pad, !mid && forks++%3 > 0);
  };
  for (const [n, twig] of twigs.entries()) {
    const { long, lift } = twig, side = (n + seed) % 2 ? 1 : -1, r = Array.from({ length: 12 }, random), rise = Math.atan2(lift, long), look = seed + n;
    if (mid) {
      on(twig, 0, long * 1.02, 0, rise, .32 + .2 * long, side * (.75 + .3 * r[0]), look, 1.02 + .12 * r[1]);
      if (n < 3) on(twig, .4, .62, .4 * (r[2] - .5), .8 + .35 * r[3], .36, .4 * (r[4] - .5), look + 1, 1.14 + .16 * r[5]);
      continue;
    }
    const half = .17 + .155 * long;
    // The long ones show their wood. It starts at the end of the bough, whatever way they go from there.
    if (long > .8 && (!offBark || offBark(world(place(twig, .5))) > 0)) tipStem(b, stem, centre, world(place(twig, .82)), .03 * size, '#6b4a36');
    if (long > .85) {
      // Two sprays cross along the first half of a long one, two more run on to the tip.
      on(twig, .02, .6 * long, .1 * (r[0] - .5), rise, half, .75 + .3 * r[1], look, .92 + .12 * r[2]);
      on(twig, .1, .6 * long, .12 * (r[3] - .5), rise, half, -.7 - .3 * r[4], look + 1, .98 + .12 * r[5]);
      on(twig, .46, .56 * long, .06 * (r[6] - .5), rise + .04, .86 * half, side * (.7 + .3 * r[7]), look + 2, 1.08 + .12 * r[8]);
      on(twig, .54, .5 * long, .1 * (r[9] - .5), rise + .02, .74 * half, -side * (.8 + .3 * r[10]), look + 3, 1.02 + .12 * r[11]);
      on(twig, .26, .52 + .14 * r[1], side * .4, .8 + .35 * r[2], .26, side * .3, look + 1, 1.14 + .14 * r[4]);
      on(twig, .6, .42 + .12 * r[5], -side * .3, .7 + .35 * r[7], .22, -side * .3, look, 1.22 + .14 * r[8]);
    } else {
      on(twig, .04, .98 * long, .08 * (r[0] - .5), rise, half, side * (.7 + .3 * r[1]), look, .96 + .14 * r[2]);
      if (long > .45) on(twig, .1, .92 * long, .12 * (r[3] - .5), rise + .03, .9 * half, -side * (.7 + .3 * r[4]), look + 1, 1.02 + .14 * r[5]);
      on(twig, .42, .34 + .26 * long * r[6], side * .4, .75 + .45 * r[7], .19 + .06 * long, -side * .3, look + 2, 1.14 + .16 * r[9]);
    }
  }
  if (mid === 'full') {
    // A second spray crosses the first along every twig, and two stand up out of the back in the sun.
    const more = rng(seed + 17);
    for (const [n, twig] of twigs.entries()) if (n < 3)
      on(twig, .12, twig.long * .95, .16 * (more() - .5), Math.atan2(twig.lift, twig.long) + .03, .26 + .17 * twig.long, ((n + seed) % 2 ? -1 : 1) * (.7 + .3 * more()), seed + n + 2, 1 + .14 * more());
    on(twigs[0], .34, .54, seed%2 ? .3 : -.3, 1, .3, seed%2 ? -.35 : .35, seed + 1, 1.3);
    on(twigs[1], .3, .48, seed%2 ? -.4 : .4, .9, .28, seed%2 ? .4 : -.4, seed + 2, 1.22);
  }
  if (mid) return;
  // One more stands up out of the back of the longest twig and carries the sun.
  on(twigs[0], .34, .5, seed%2 ? .3 : -.3, 1.02, .27, seed%2 ? -.35 : .35, seed + 1, 1.32);
  // The lowest hang in the shade, and one stands on the end of the bough itself.
  for (let j = 0; j < 2; j++) brush((j - .5)*1.7 + .5*(random() - .5), -.4 - .3*random(), -.1, .74, .4, (j%2 ? .5 : -.5) + .4*(random() - .5), 8 + (seed + j + 2)%4, .6, .2);
  brush(.5*(random() - .5), 1.05 + .3*random(), .02, .68 + (crest ? .14 : 0), .36, .5*(random() - .5), 8 + seed%4, 1.18 + .16*random());
}

// From across the lake a pad of needles is two sprays: a whole one along its longest twig, narrowing to the tip as the pad does, and
// a small fork upright across it. They stand as wide and as tall as the pad itself and take their light and shade from the same place.
// The twig painted down the middle of the long one starts at `root`, a point of the limb: no pad hangs loose in the air.
function farPad(b, id, col, centre, size, seed, socket, root) {
  const random = rng(seed), way = Math.atan2(centre[2] - socket[2], centre[0] - socket[0]), pad = flatPad(centre, size, random, way);
  const [{ root: from, turn, long, lift }] = frame(seed), u = Math.cos(way + turn), v = Math.sin(way + turn), slant = .16 * Math.sin(seed * 1.7);
  const spray = (t, side) => {
    const along = from[0] - .28 + (long + .37) * t;
    return pad.at(along * u - slant * side * v, .06 + lift * t + (side > 0 ? .42 : .86) * side, along * v + slant * side * u);
  };
  const foot = spray(0, 0), drawn = (t, p) => p.map((x, k) => x + (1 - t) * (root[k] - foot[k]));
  bunch(b, ownInk(id, 0), col, K.NEEDLE, 3, (t, side) => drawn(t, spray(t, (.85 + .15 * t) * side)), 1.04, pad);
  bunch(b, ownInk(id, 1), col, K.NEEDLE, 8 + seed%4, (t, side) => {
    // Its foot stands on the twig of the first, and is narrow there: seen from its edge, needles at its corners would float below the limb.
    const h = t / FORK_RIM[0], w = 1.05 * (.6 + .8 * h) * side / FORK_RIM[1], along = .1 + .3 * (h - .4);
    return drawn(Math.min(1, (along - from[0] + .28) / (long + .37) + .5 * h), pad.at(along * u - w * v, -.18 + 1.02 * h, along * v + w * u));
  }, .96, pad);
}
// Three short toes, two faces to each: from across the lake a tree stands on them, and not on the cut end of a pipe. They lie where the
// heaviest roots of the close tree lie. `high` is how far up the stem they start, `skin` the painted bark they wear at a height.
function farToes(b, id, toes, stout, high, colour, skin, green = .4) {
  const pts = [], tex = [], tone = [], faces = [], heavy = [...toes].sort((one, two) => two.heft - one.heft).slice(0, 3);
  for (const root of heavy) {
    const [x, z] = rootLine(root, stout)(1), first = pts.length / 3, tall = high * (.7 + .4 * root.heft);
    for (const [at, r, y, light] of [[root.a, .7 * stout, tall, .74], [root.a - .8, .7 * stout, 0, .34], [root.a + .8, .7 * stout, 0, .46], [Math.atan2(z, x), Math.hypot(x, z), 0, .62]]) {
      pts.push(r * Math.cos(at), y, r * Math.sin(at));
      tex.push(skin(y) + r, .3 * (at - root.a), .05);
      tone.push(light);
    }
    faces.push(...[0,3,1, 0,2,3].map(k => first + k));
  }
  const start = b.c.length;
  shape(b, pts, faces, colour, id, K.BARK, tex);
  wash(b, start, faces, tone);
  mossy(b, [start / 3, faces.map(k => [0, 0, .25, 1][k % 4] * green)], MOSS);
}

// Which of its seventeen sprays a bough of a painted spruce keeps from a few canoe lengths off. They hang where the close
// ones hang and are drawn a little larger, so the bough keeps its depth and its outline when the drawings change places. A
// crown of the wild forest has room for six: three off the sides, one over the top and two that run on past the end. A tree
// of the islands has room for four to eight, a triangle to each (`flake`), and one across the lake for two (`far`). The second number starts a
// spray nearer the trunk than the close one and leaves its end where it is: without a limb of wood behind them the last two
// would hang loose in the air beyond the crown.
const FEW_SPRAYS = {
  wild: [[0], [1], [2], [3], [4], [5], [6], [9], [11], [13, .36], [14, .42], [15, .5]],
  long: [[1], [2], [3], [4], [7], [10], [14, .28], [15, .34]], middling: [[1], [2], [3], [10], [14, .08], [15, .16]], short: [[2], [3], [14, .06], [15, .06]],
  full: [[0], [1], [2], [3], [4], [5], [6], [7], [8], [9], [10], [11], [12], [13], [14], [15], [16]], fuller: [[0], [1], [2], [3], [4], [5], [6], [7], [9], [10], [11], [13], [14], [15]], stub: [[0], [1], [2], [3], [10], [13], [14], [15]],
  far: [[[14, 0], [3, 0]], [[15, 0], [2, 0]], [[14, 0], [15, 0]]],
};
// A spray on a single triangle, for a tree further off: its root in one corner and its whole broad end between the other two. The
// needles end where the paint ends and never at the edge of the triangle, and a bough has twice as many sprays for its share.
function flake(b, id, col, kind, cell, point, tint, { heart, radius, shade }) {
  const u = (cell + .5) / 4, corners = [point(0, 0), point(.95, -1.1), point(.95, 1.1)], tex = [[u, .006, 100], [u - .135, .474, 100], [u + .135, .474, 100]];
  const [p, q, w] = corners.map(corner => new T.Vector3(...corner)), centre = new T.Vector3(...heart);
  const flat = q.clone().sub(p).cross(w.clone().sub(p)).normalize(), outward = flat.dot(p.clone().add(q).add(w).divideScalar(3).sub(centre)) >= 0;
  if (!outward) flat.negate();
  // Its root comes first: that of the first spray is the socket of the bough.
  const order = outward ? [0, 1, 2] : [0, 2, 1], start = b.c.length;
  shape(b, order.flatMap(k => corners[k]), [0, 1, 2], col, id, kind, order.flatMap(k => tex[k]), ({ attributes: { normal } }) => order.forEach((k, v) => {
    const out = new T.Vector3(...corners[k]).sub(centre), turn = .8 * Math.min(1, out.length() / radius);
    normal.setXYZ(v, ...needleLight(flat, out.normalize(), turn).toArray());
  }), PLAIN_SEED);
  wash(b, start, [0, 1, 2], order.map(k => tint * shade(corners[k])));
}
// A bough of a painted spruce: a limb of six triangles and seventeen flat sprays round it, or a few of the same sprays
// (`FEW_SPRAYS`). The limb starts at the socket, and the socket comes first in the drawing.
function blackSpruce(b, origin, a, length, width, drop, col, id, lod, seed, girth = .1, turn = 0, glow = 1, skirt = 0) {
  const r = rng(seed);
  // One throw goes unused. It keeps every spray where its clearance over the trails and its sight lines were checked.
  r();
  const spot = (t, side, rise) => [
    origin[0] + Math.sin(a) * length * t + Math.cos(a) * width * side,
    origin[1] - drop * (.93 * t + .17 * Math.sin(t * 3.56)) + (rise + turn * t * t * t) * length,
    origin[2] + Math.cos(a) * length * t - Math.sin(a) * width * side,
  ];
  const neck = Math.min(.34, (girth + .03) / length);
  const elbow = spot(neck, 0, 0), tip = spot(.62, 0, -.008);
  const socket = t => t < neck ? pointBetween(origin, elbow, t/neck) : t < .62 ? pointBetween(elbow, tip, (t-neck)/(.62-neck)) : spot(t, 0, 0);
  // A young bough near the top is short, and its needles are as long as any.
  const plump = Math.min(1.14, width / (.42 * length));
  // The one to be cut has grown: its boughs stand higher up the stem than on the others.
  const lifted = lod?.full && lod.harvest && (([x, y, z]) => {
    const h = 2.104 + .744 * y;
    return [x - .37 * (h * h - y * y) / 64, h, z + .067 * (Math.sin(h * .72) - Math.sin(y * .72))];
  });
  // Along the bough, across it and up, in shares of its length.
  const spray = (cell, t0, way, span, half, roll, tint, airy, draw = bunch) => {
    const [x, y, z] = way.map(k => k / Math.hypot(...way)), level = Math.hypot(x, y);
    const c = half * Math.cos(roll), k = half * Math.sin(roll);
    const w = [(-y * c - x * z * k) / level, (x * c - y * z * k) / level, k * level];
    const root = socket(t0), base = spot(Math.max(-.1, t0 - .3), 0, -.34), lift = root[1] - spot(t0, 0, 0)[1];
    const at = (t, side) => shift(spot(t0 + x * span * t + w[0] * side, (y * span * t + w[1] * side) * length / width, z * span * t + w[2] * side), 0, lift, 0);
    draw(b, lod?.coarse ? id : ownInk(id, b.p.length / 9), col, K.NEEDLE, (seed + cell) % 3, lifted ? (t, side) => lifted(at(t, side)) : at,
      tint * glow, { heart: base, radius: .4 * length, shade: p => (.36 + 1.66 * T.MathUtils.smoothstep(Math.hypot(p[0] - root[0], p[1] - root[1], p[2] - root[2]) / length, .16, .86)) * tier(p) }, airy);
  };
  // What hangs under a bough lies in its shadow, and what lies on it has the sky: so one whorl stands out from the next.
  const tier = p => {
    const t = Math.min(1.2, Math.hypot(p[0] - origin[0], p[2] - origin[2]) / length);
    return .8 + .42 * T.MathUtils.smoothstep((p[1] - spot(t, 0, 0)[1]) / length, -.3, .1);
  };
  // Seventeen small sprays grow on it: nine hang off either side, longest near the wood, four lie over the top and four run
  // on past its end. Each is turned about its own twig, so from any side some show their faces and some their edges. A few
  // broad folded sprays would show the pen their straight ridges, and seen along the bough they would be sheets of paper.
  const sprays = [];
  for (let k = 0; k < 9; k++) {
    const sign = k % 2 ? 1 : -1, t0 = .1 + .066 * k + .03 * r(), span = plump * (.64 - .36 * t0) * (.84 + .32 * r());
    sprays.push([k, t0, [.15 + .4 * r(), .9 * sign, -.3 - .95 * r()], span, .44 * span, 1.7 * (r() - .5), .82 + .52 * r()]);
  }
  for (let k = 0; k < 8; k++) {
    const end = k > 3, sign = k % 2 ? 1 : -1, span = end ? .54 - .02 * k + .08 * r() : .46 * plump;
    sprays.push([k + 4, end ? .42 + .04 * k : .04 + .15 * k, [1, sign * (.12 + .42 * r()), end ? .24 * r() - .16 : .05 + .1 * r()], span, (end ? .42 : .52) * span, -sign * (.2 + .7 * r()), 1.68 + .52 * r()]);
  }
  if (lod?.full) {
    // Its limb is two crossed blades of wood, and starts in the socket. The sprays hang on it a triangle to each, a little broader for that.
    const heel = .014 + .016 * length, p = lifted || (q => q), across = [Math.cos(a) * heel, 0, -Math.sin(a) * heel], start = b.c.length, faces = [0, 1, 2, 1, 5, 2, 0, 3, 4, 3, 5, 4];
    shape(b, [origin, shift(elbow, 0, heel, 0), shift(elbow, 0, -heel, 0), shift(elbow, ...across), shift(elbow, ...across.map(x => -x)), tip].flatMap(q => p(q)), faces, '#9a5a3f', id, K.NEEDLE);
    wash(b, start, faces, [.5, 1.1, .74, .84, .84, .8]);
    for (const [n] of FEW_SPRAYS[length > 1.1 ? 'full' : length > .6 ? 'fuller' : 'stub']) {
      const [cell, t0, way, span, half, roll, tint] = sprays[n];
      // Those on its back lift and sink by turns and those down its sides hang, so no whorl is a shelf with a straight edge.
      const [on, aside, up] = way, flank = n < 9, sag = lod.harvest ? 2.1 : 1,
        tilt = flank ? -.26 * sag : n < 13 ? .3 * Math.sin(seed * 2.4 + n * 1.9) + .04 : -.2 * sag - .2 * Math.sin(seed * 1.7 + n);
      spray(cell, t0, [on, aside, up + tilt], span, (n > 12 ? 1.24 : 1.08) * half, roll, (flank ? lod.harvest ? .41 : .66 : lod.harvest ? .77 : .97) * (.9 + .2 * Math.sin(seed * 3.1)) * tint, false, flake);
    }
    return;
  }
  if (lod) {
    const wild = lod.forest === true, sweep = ([x, y, z], more) => [x, y, z - more * skirt];
    for (const [n, from = sprays[n][1]] of lod.coarse ? FEW_SPRAYS.far[length > .8 ? 2 : seed % 2] : FEW_SPRAYS[wild ? 'wild' : length > 1.1 ? 'long' : length > .6 ? 'middling' : 'short']) {
      const [cell, t0, way, span, half, roll, tint] = sprays[n], end = n > 12;
      if (wild) spray(cell, from, [way[0], way[1], way[2] - (n < 9 ? .2 : end ? .12 + .14 * Math.sin(seed * 1.7 + n) : 0)], (end ? 1.05 : 1.16) * span + t0 - from, (end ? 1.3 : 1.16) * half, roll,
        (n < 9 ? .7 : 1) * (.96 + .2 * Math.sin(seed * 3.1)) * tint, false, flake);
      else if (lod.coarse) spray(cell, from, sweep(way, end ? .3 : .9), (end ? 1.02 : 1.26 + .3 * skirt) * span + t0 - from, (end ? 2.7 : 3) * half, roll, (n === 14 ? .72 : .6) * tint, false, flake);
      else spray(cell, from, sweep(way, n < 9 ? .55 : end ? .16 : 0), (end ? .94 : n < 9 ? 1 + .2 * skirt : 1) * span + t0 - from, (end ? 1.6 : 1.45) * half, roll, (n < 9 ? .65 : .85) * tint, false, flake);
    }
    return;
  }
  // The limb thickens where it leaves the bark and runs out before the tip. Beyond that the painted twig carries the line.
  const heel = .012 + .015 * length;
  const core = [...origin];
  for (const [across, up] of [[-1, -.5], [0, 1], [1, -.5]]) {
    core.push(elbow[0] + Math.cos(a) * heel * across, elbow[1] + heel * up, elbow[2] - Math.sin(a) * heel * across);
  }
  core.push(...tip);
  const idx = [];
  for (let j = 1; j <= 3; j++) idx.push(0,j,j%3+1, j,4,j%3+1);
  // Keep the wood in the needle layer: a harvest spruce lifts both together.
  // The needle wash is green, so mix the bark warmer to come out brown.
  const wood = b.c.length;
  shape(b, core, idx, '#9a5a3f', id, K.NEEDLE);
  wash(b, wood, idx, [.5, .8, 1.16, .8, .8]);
  // The limb throws the shadow of the bough with two of the sprays on top and the four at its end.
  // Those that show bend. The ones between them lie flat and close the bough, and the outline keeps its needles.
  for (const [n, one] of sprays.entries()) spray(...one, n < 9 || n === 10 || n === 11, length > .5 && (n < 9 ? n % 2 === seed % 2 : n > 12) ? frond : bunch);
}

// The bough of a spruce without the painted sheet, for one that stands in a scene of its own like those on the cliff by the falls: one joint
// at the trunk, a body along the limb and `teeth` triangles of needles on it.
function spruceSpray(b, origin, a, length, width, drop, col, id, seed, girth = .1, turn = 0, glow = 1, teeth = 0) {
  const pts = [], idx = [], pigment = [];
  const point = (t, across, down) => [
    origin[0] + Math.sin(a) * length * t + Math.cos(a) * width * across,
    origin[1] - drop * (.93 * t + .17 * Math.sin(t * 3.56)) + down + turn * t * t * t * length,
    origin[2] + Math.cos(a) * length * t - Math.sin(a) * width * across,
  ];
  const put = (t, side, h, light) => {
    pts.push(...point(t, side, h * length));
    pigment.push(light * glow);
  };
  put(0, 0, 0, .48);
  // Beside the tree the bough is built the way the painted ones are: a small body in the shade of its own needles, and flat fronds
  // of three fingers on it, each turned its own way. Those on its back lie in the sun, those down its sides are half in the shade,
  // and a few hang dark beneath. They are of all sizes and leave gaps, so that no bough is a smooth cape.
  const r = rng(seed), dice = () => r() - .5, full = .9 + .24 * r(), sway = .24 * dice(), lift = .1 * dice();
  const plump = full * (1 + .5 * Math.max(0, .7 - length)), small = Math.min(1, .5 + .42 * length);
  // One bough in three stays in the shade of the one above it.
  const sunny = r() < .35 ? .72 : .95 + .25 * r();
  const rim = t => plump * (.42 + 1.9 * Math.min(.3, t) - .9 * Math.max(0, t - .34) ** 1.15);
  const tex = [8, 0, 0];
  const lay = (corners, way = [1, 0]) => {
    const first = pigment.length, from = r();
    for (const [t, side, h, light] of corners) {
      const x = t * length, z = side * width;
      put(t, side + sway * t * t, h + lift * side, light);
      tex.push(8 + from + 1.5 * (x * way[0] + z * way[1]), 0, 9 * (z * way[0] - x * way[1]));
    }
    const [[t0, s0], [t1, s1], [t2, s2]] = corners;
    idx.push(first, ...((t1 - t0) * (s2 - s0) - (s1 - s0) * (t2 - t0) > 0 ? [first + 2, first + 1] : [first + 1, first + 2]));
  };
  const broadest = .52, last = .9, wing = .74 * rim(broadest), ridge = [broadest, 0, .06, .62], end = [last, 0, -.05, .8];
  for (const hand of [-1, 1]) {
    const flank = [broadest, hand * wing, -.17, .5];
    lay([[0, 0, 0, .4], flank, ridge]);
    lay([ridge, flank, end]);
  }
  // How the back of the body lies, and how it falls away to its sides.
  const skin = (t, side) => { const on = t < broadest ? t / broadest : Math.max(0, (last - t) / (last - broadest)); return (t < broadest ? .06 * on : .06 * on - .05 * (1 - on)) - .23 * on * Math.abs(side); };
  const reach = t => wing * Math.max(.12, t < broadest ? t / broadest : (last - t) / (last - broadest));
  // A frond leaves the limb at `t`, `aside` of the way to the rim. It is `turn`ed off the limb, falls by `fall`, and leans over by `roll`.
  const frond = (t, aside, up, turn, fall, roll, long, light) => {
    const x0 = t * length, z0 = aside * reach(t) * width, y0 = (skin(t, aside) + up) * length;
    const d = [Math.cos(turn) * Math.cos(fall), Math.sin(fall), Math.sin(turn) * Math.cos(fall)];
    const w = [-Math.sin(turn) * Math.cos(roll) - Math.cos(turn) * d[1] * Math.sin(roll), Math.cos(fall) * Math.sin(roll), Math.cos(turn) * Math.cos(roll) - Math.sin(turn) * d[1] * Math.sin(roll)];
    const spot = (along, across, glow) => [(x0 + d[0] * along + w[0] * across) / length, (z0 + d[2] * along + w[2] * across) / width, (y0 + d[1] * along + w[1] * across) / length, glow * light];
    const bend = .3 * dice(), first = r() < .5 ? -1 : 1;
    for (const [hand, from, size] of [[0, .06, 1], [first, -.14, .72 + .2 * r()], [-first, .1, .56 + .2 * r()]]) {
      const a = hand * (.62 + .2 * r()) + bend, c = Math.cos(a), s = Math.sin(a), l = long * size, broad = l * (hand ? .25 : .22);
      lay([spot(from * long - s * -broad, c * -broad, .8), spot(from * long - s * broad, c * broad, .92), spot(from * long + c * l, s * l, 1.16)], [Math.cos(turn + a), Math.sin(turn + a)]);
    }
  };
  const count = Math.max(4, Math.round((teeth - 4) / 3)), tips = count > 9 ? 3 : 2, top = Math.round(.34 * count), under = count > 7 ? 2 : 1, flanks = count - tips - top - under;
  for (let k = 0; k < tips; k++) { const off = k - (tips - 1) / 2; frond(.76 + .08 * r(), .5 * off, .01, .62 * off + .3 * dice(), -.12 - .3 * r(), .5 * dice(), (.4 + .16 * r()) * small, sunny * (1.5 + .45 * r())); }
  for (let k = 0; k < flanks; k++) {
    const hand = k % 2 ? 1 : -1, t = .16 + .66 * (k + .5 + .7 * dice()) / flanks;
    frond(t, hand * (.62 + .3 * r()), 0, hand * (.55 + .6 * r()), -.35 - .5 * r(), -hand * (.2 + .5 * r()), (.36 + .22 * r()) * small, k % 3 === 1 ? sunny * (1.75 + .4 * r()) : .95 + .3 * r());
  }
  for (let k = 0; k < under; k++) frond(.3 + .3 * k + .1 * dice(), .5 * dice(), -.1, 1.6 * dice(), -.9 - .3 * r(), dice(), (.36 + .1 * r()) * small, .5);
  for (let k = 0; k < top; k++) {
    const hand = (k + seed) % 2 ? 1 : -1;
    frond(.1 + .56 * (k + .5 + .6 * dice()) / top, hand * (.1 + .3 * r()), .035, hand * (.2 + .5 * r()), .08 - .3 * r(), .7 * dice(), (.38 + .2 * r()) * small, sunny * (1.95 + .65 * r()));
  }
  pigment[0] = .22 * glow;
  // The brush expands the index when it adds a piece. Wash the ridge
  // with yellow and let blue pool along the keel, within the same ink id.
  const start = b.c.length;
  // The paint has shade between its needles, which greys its green a little. A plain needle is mixed to match.
  const plain = '#' + new T.Color(col).lerp(new T.Color('#857c4e'), .38).getHexString();
  shape(b, pts, idx, plain, id, K.NEEDLE, tex, ({ attributes: { normal } }) => {
    // One light for the whole bough, out from the trunk and up. The pen draws a line wherever the light turns, and with one of its own
    // every tuft would lie there cut out of paper.
    for (let v = 0; v < normal.count; v++) normal.setXYZ(v, .5 * Math.sin(a), Math.sqrt(.75), .5 * Math.cos(a));
  });
  wash(b, start, idx, pigment);
  // The pen goes round the body of a bough and the tufts at its end, and lets the others be: with a line to every tuft the boughs would
  // drown in black.
  for (let q = 3 * 7 + 2; q < idx.length; q += 3) b.i[4 * (start / 3 + q)] = THIN;
}

// Four habits, told apart by outline alone. A full shore tree, a bog spire with
// a club top, a flag combed over by the west wind, and a veteran that lost its
// leader and grew two. `habit` is the reach of a bough at that share of the crown,
// `wind` how far the lee side outgrows the other, `turn` the lift at a bough's tip.
const bump = (f, at, width) => Math.exp(-(((f - at) / width) ** 2));
const spruces = [
  // The harvest scars and gum are fitted to this first trunk, so its lean stays.
  { seed: 501, lean: -.37, knee: 0, foot: 1.93, width: 1.02, droop: .93, gaps: .05, wind: .17, lee: 4.2, rise: .7, turn: .05,
    habit: f => (1.46 * (1 - f) ** .8) * (.92 + .12 * Math.sin(f * 21 + .6)) + .13,
    tones: ['#294d48','#406c56','#517955','#4a6c4e','#608360','#365d52'] },
  { seed: 703, lean: .24, knee: -.13, foot: 2.16, width: .93, droop: 1.22, gaps: .12, wind: .13, lee: .7, rise: .4, turn: .1,
    habit: f => (.35 + 1.02 * (1 - f) ** 1.9 + .30 * bump(f, .86, .075) - .13 * bump(f, .66, .09)) * (1 - .62 * T.MathUtils.smoothstep(f, .91, 1)),
    tones: ['#234741','#325555','#4d746b','#507465','#588171','#385d55'] },
  { seed: 926, lean: -.86, knee: .22, foot: 2.02, width: .97, droop: .8, gaps: .16, wind: .52, lee: 4.63, rise: .6, turn: .03,
    habit: f => 1.38 * (1 - f) ** .66 * (.93 + .1 * Math.sin(f * 15)) + .15,
    tones: ['#2d5146','#445e4b','#567852','#487157','#68814c','#345d4a'] },
  { seed: 309, lean: .57, knee: -.31, foot: 2.63, width: .98, droop: 1.03, gaps: .3, wind: .24, lee: 1.1, rise: .7, turn: .08, fork: true,
    habit: f => (1.2 * (1 - f) ** .5 + .2) * (.8 + .27 * Math.sin(f * 14.5 + 1.3)),
    tones: ['#244743','#3c6654','#537760','#3d6758','#608265','#365650'] },
];

// In the thick of the forest nobody walks up to them, and there each has gone further its own way: a dense young one with boughs down to
// the ground, a spire of the bog that lost whole whorls, an old one whose top broke off long ago, and a ragged one with a second leader.
const wildSpruces = [
  { foot: 1.5, gaps: .06, wind: .1, droop: .86, habit: f => 1.62 * (1 - f) ** .92 * (.92 + .13 * Math.sin(f * 21 + .6)) + .1 },
  { gaps: .2, wind: .2, bare: [[.2, .16], [.52, .3], [.7, .2]], habit: f => (.34 + 1.02 * (1 - f) ** 1.5 + .36 * bump(f, .85, .07) - .16 * bump(f, .64, .08)) * (1 - .7 * T.MathUtils.smoothstep(f, .92, 1)) },
  { foot: 2.5, gaps: .22, wind: .6, droop: 1.02, bare: [[.37, .3], [.87, .14], [.94, .1], [1, .08]], habit: f => (1.5 - .62 * f) * (.84 + .2 * Math.sin(f * 15)) + .1 },
  { gaps: .34, wind: .36, bare: [[.28, .3], [.62, .24]], habit: f => (1.32 * (1 - f) ** .55 + .16) * (.76 + .34 * Math.sin(f * 14.5 + 1.3)) },
].map((change, k) => ({ ...spruces[k], ...change }));

// The trunk of a spruce stands in the shade of its own boughs. In full light it
// would cut the crown in two with a bright stripe wherever a whorl parts.
// The stem of a spruce seen from some way off. It spreads where it takes hold of the ground: cut straight, a stem on open
// ground stands there like a post. `ridges` of root run down its foot and out into the ground on those that can stand a few
// steps off. The trees of the wild forest are set .3 m `deep`, so theirs start higher.
function toedStem(b, id, at, colour, ridges, deep, skinned = false) {
  const pts = [], tex = [], tone = [], faces = [];
  // Under a skin of roots (`rootSkin`) nobody sees the lowest ring: there the stem starts higher.
  const rings = [deep ? [-.12, 1.2] : [0, 1.16], [deep ? .38 : .26, deep ? 1.32 : 1.14], [.95, 1.06], [2.6, 1], [5.2, 1], [8, 1]].slice(skinned ? 1 : 0);
  for (const [row, [y, swell]] of rings.entries()) {
    const [x, , z] = at(Math.max(0, y)), girth = (.178 - .0195 * Math.max(0, y)) * swell;
    for (let j = 0; j < 6; j++) {
      const a = tau * j / 6 + .3, toe = skinned || row > 1 || j % 2 ? 0 : row ? deep ? .16 : .34 : (deep ? 1.3 : 1.75) + (deep ? .3 : .7) * Math.sin(2.4 * j + 9 * at(8)[0]), r = girth * (1 + toe);
      pts.push(x + r * Math.cos(a), row || deep || skinned || !(j % 2) ? y : .05, z + r * Math.sin(a));
      tex.push(y, Math.abs(a - Math.PI) * .23, .055 * Math.sin(a + y));
      tone.push((.95 + .07 * Math.cos(3 * a + y)) * (row ? 1 : .8));
      if (row) {
        const k = row * 6 + j, next = row * 6 + (j + 1) % 6;
        faces.push(k - 6, next - 6, k, next - 6, next, k);
      }
    }
  }
  for (let k = 0; k < ridges; k++) {
    const a = 1.35 + tau * (k + .22 * Math.sin(k * 2.7)) / ridges, first = pts.length / 3, wide = .3 + .07 * Math.sin(k * 3.1), long = .76 + .14 * Math.cos(k * 1.9);
    for (const [r, y, turn, light] of [[.14, .86 + .12 * Math.sin(k * 1.7), 0, .95], [.285, .43 + .06 * Math.sin(k * 2.3), .1, 1.14], [.26, .1, -wide, .56], [.26, .1, wide, .64], [long, -.17, .16, .8]]) {
      const h = deep ? y : Math.max(-.03, .84 * y - .16);
      pts.push(r * Math.cos(a + turn), h, r * Math.sin(a + turn));
      tex.push(h + r, .4 * turn, .05 * k);
      tone.push(light);
    }
    faces.push(...[0,1,2, 0,3,1, 1,4,2, 1,3,4].map(p => first + p));
  }
  const start = b.c.length;
  shape(b, pts, faces, colour, id, K.BARK, tex);
  wash(b, start, faces, tone);
  // Moss where it goes into the ground.
  if (!skinned) mossy(b, [start / 3, faces.map(v => v < 36 ? (deep ? [.85, .3] : [.2, .1])[Math.floor(v / 6)] ?? 0 : [0, .2, .75, .75, 1][(v - 36) % 5])], MOSS);
  // One piece where there were four: whatever grows on it keeps its own grain.
  for (let k = 1; k < 4; k++) b.seedRand();
}

function shadeBole(b, start, foot) {
  const upright = b.root ? b.root.clone().invert() : new T.Matrix4();
  const p = new T.Vector3();
  for (let n = start; n < b.c.length; n += 3) {
    const h = p.fromArray(b.p, n).applyMatrix4(upright).y;
    const light = 1 - .42 * T.MathUtils.smoothstep(h, foot - .2, foot + 1.3);
    for (let k = 0; k < 3; k++) b.c[n + k] *= light;
  }
}

// The scaly bark of a spruce is greyer than the plates of a pine.
const SCALES = '#6e5444';
function fir(b, lod, variant = 0, painted = false) {
  const tree = (lod?.forest === true ? wildSpruces : spruces)[variant ?? 0];
  const random = rng(tree.seed);
  const wood = nextId();
  const foot = b.c.length;
  const toes = footing('spruce', variant, roots(b, wood, [0, 0, 0], .177, P.bark, lod, true, 0, painted));
  ageBark(b, foot, 1.9, 5.6);
  const at = (y) => [tree.lean * (y / 8) ** 2 + tree.knee * Math.sin(y * Math.PI / 8), y, .067 * Math.sin(y * .72)];
  const step = lod ? 2 : 1;
  const bole = b.c.length;
  if (painted) {
    const trunk = Array.from({length: 9}, (_, i) => at(i));
    // Thin scales run with the grain, tightest where the old trunk thickens.
    const grain = b.t.length, bark = b.c.length;
    limb(b, wood, trunk, trunk.map((_, i) => .178 - .02*i), SCALES, 11, 2, K.BARK, false, .3);
    ageBark(b, bark, 1.9, 5.6, .5);
    for (let k = grain; k < b.t.length; k += 4) b.t[k] = 2.1 * (b.t[k] + 1.9 * (1 - Math.exp(-b.t[k])));
    const flare = b.c.length;
    rootFlare(b, wood, SCALES, { toes, duff: 'spruce', centre: at, stem: barkAt(b, grain / 4), rate: 4, metre: 1 / treeScale('spruce', variant)[1], seed: b.t[grain + 3], plates: .3 / .178, sweep: .5, lit: 1, girth: y => .178 - .02 * y,
      bark: (y, a) => { const x = y + .9 * Math.sin(a); return 2.1 * (x + 1.9 * (1 - Math.exp(-x))); } });
    ageBark(b, flare, 1.9, 5.6, .5);
  } else {
    const bark = b.c.length;
    // The far copy of the harvest spruce keeps a slim stem, or its beads of gum would drown in it.
    const deep = lod?.forest === true, opaque = lod && !lod.forest && !lod.coarse;
    if (lod && !lod.harvest) toedStem(b, wood, at, '#614838', deep ? tree.fork ? 4 : 5 : 0, deep, !!opaque && toes.length > 0);
    else if (lod?.full) limb(b, wood, [0, 2, 4, 6, 8].map(at), [0, 2, 4, 6, 8].map(y => .88 * (.178 - .02 * y)), '#614838', 8, 1, K.BARK, false, .3, false);
    else for (let i = 0; i < 8; i += step)
      branch(b, wood, at(i), at(i + step), (lod ? .88 : 1) * (.178 - .02 * i), (lod ? .88 : 1) * (lod ? .178 - .02 * (i + step) : .155 - .019 * (i + step - 1)), '#614838', lod ? 8 : 10);
    // An island spruce from the middle distance: the heavy ones of its roots, and its litter. They take no dice. The smallest one hides
    // its foot under its boughs, and stands in the litter alone.
    if (lod?.forest && !deep) {
      const start = b.c.length / 3, own = footing('spruce', variant, [{ toe: .8 }]), laid = lakeToes(b, wood, variant ? own : own.map(root => ({ ...root, heft: .5 })), .4, 1 / treeScale('spruce', variant)[1], '#614838', 'spruce');
      mossy(b, [start, laid[1].map(() => 0), laid[2]], MOSS);
      laid[3]();
    }
    if (opaque && toes.length) {
      if (!lod.harvest && !lod.full) barkPlates(b, bark, 6);
      rootSkin(b, wood, '#614838', toes, y => y && lod.harvest ? .16 - .018 * y : .186 - .0195 * y, 1 / treeScale('spruce', variant)[1], at, null, 'spruce', 4, 16);
    }
    ageBark(b, bark, 1.9, 5.6);
  }
  if (!lod || lod.harvest)
    for (let i = 0; i < 6; i++) {
      const y = .75 + (tree.foot - .83) * i / 6, t = i * 2.27 + variant;
      if (painted) {
        const span = .36 + .13 * Math.sin(t * 1.74);
        const lateral = (r, h, twist) => shift(at(y), r * Math.sin(t + twist), h, r * Math.cos(t + twist));
        const bend = lateral(span * .67, -.038, .1);
        limb(b, wood, [at(y), bend, lateral(span, .097, -.13)], [.043, .022, .011], '#714029', 5, 2);
        tipStem(b, wood, bend, lateral(span*.83, .063, .51), .018);
      } else if (lod?.full) {
        // Each droops a little, turns up again at the end and has lost its twigs but one.
        const span = .4 + .14 * Math.sin(t * 1.74), lateral = (r, h, twist) => shift(at(y), r * Math.sin(t + twist), h, r * Math.cos(t + twist)), bend = lateral(span * .62, -.05, .12);
        archedStem(b, wood, at(y), bend, lateral(span, .06 + .05 * Math.sin(3 * t), -.12), .04, '#5d3b2c');
        if (i % 2) tipStem(b, wood, bend, lateral(span * .8, .1, .48), .017, '#5d3b2c');
      } else branch(b, wood, at(y), shift(at(y), Math.sin(t) * .51, .121, Math.cos(t) * .51), .044, .009);
    }
  // The second leader leaves the old break on a wide shoulder, then
  // climbs beside the first. Both carry a full spire of their own.
  const second = y => {
    const out = T.MathUtils.smoothstep(y, 4.35, 6.1);
    return shift(at(4.5 + (y - 4.5) * .86), .73 * out, 0, .37 * out);
  };
  if (tree.fork) {
    if (painted) limb(b, wood, [at(4.36), second(5.04), second(5.9), second(6.9), second(7.94)], [.052, .076, .055, .034, .01], SCALES, 7, 2);
    else {
      tipStem(b, wood, at(4.5), second(5.9), .075);
      tipStem(b, wood, second(5.6), second(7.94), .05);
    }
  }
  shadeBole(b, bole, tree.foot);
  // Young shoots stand close round each leader, so it does not end in a bare stick.
  if (painted) for (const lead of tree.fork ? [at, second] : [at]) for (let k = 0; k < 6; k++) {
    const a = 2.4 * k + tree.seed, y = 7.36 + .085 * k, [x, h, z] = lead(y), u = Math.cos(a), v = Math.sin(a), out = .52 - .05 * k, span = .44 - .025 * k, roll = k % 2 ? .5 : -.5;
    bunch(b, ownInk(wood, b.p.length / 9), tree.tones[2 + k % 3], K.NEEDLE, (tree.seed + k) % 3, (t, side) => [
      x + u * out * span * t - v * .15 * side, h + span * t * (1 - .3 * out) + roll * .15 * side, z + v * out * span * t + u * .15 * side,
    ], 1.2, { heart: [x, h - .3, z], radius: .4, shade: p => .62 + .8 * Math.min(1, Math.hypot(p[0] - x, p[1] - h, p[2] - z) / .4) }, true);
  }
  // On an opaque one five of the same sprays stand up round the leader, a triangle to each.
  if (lod?.full) for (const lead of tree.fork ? [at, second] : [at]) for (let k = 0; k < 5; k++) {
    const a = 2.4 * k + tree.seed, [x, h, z] = lead(7.34 + .112 * k), u = Math.cos(a), v = Math.sin(a), out = .52 - .11 * k, span = .46 - .03 * k, roll = k % 2 ? .5 : -.5;
    flake(b, ownInk(wood, b.p.length / 9), tree.tones[2 + k % 3], K.NEEDLE, (tree.seed + k) % 3, (t, side) => [
      x + u * out * span * t - v * .15 * side, h + span * t * (1 - .3 * out) + roll * .15 * side, z + v * out * span * t + u * .15 * side,
    ], 1.2, { heart: [x, h - .3, z], radius: .4, shade: p => .62 + .8 * Math.min(1, Math.hypot(p[0] - x, p[1] - h, p[2] - z) / .4) });
  }
  // Keep all the bough sockets in a single run after the fine twigs.
  const boughs = [];
  // A branch has its own brush seed. Dropping its folds at a distance
  // never changes the next branch's length, colour or attachment.
  for (let i = 0; i < 13; i++) {
    // Good years and lean years: the whorls are never evenly spaced.
    const f = (i + .1 * Math.sin(i * 2.9 + tree.seed) * Math.sin(Math.PI * i / 12)) / 12;
    const base = tree.foot + f * (7.955 - tree.foot);
    const radius = tree.width * tree.habit(f) * (tree.bare?.reduce((left, [at, stub]) => Math.abs(f - at) < .045 ? stub : left, 1) ?? 1);
    const count = i < 7 ? 8 : 7;
    const id = nextId();
    // Young growth near the leader still reaches up. Weight and snow
    // have pulled the older limbs down to level and below.
    // The last few needles wrap the leader itself.
    const pitch = 1 - .5 * tree.rise * T.MathUtils.smoothstep(f, .5, .86) * (1 - T.MathUtils.smoothstep(f, .88, 1));
    for (let j = 0; j < count; j++) {
      const angle = i * .758 + (j * tau) / count + random() * .58;
      const lee = Math.cos(angle - tree.lee);
      const short = random() < tree.gaps * (1 - f) + (lee < -.55 ? tree.wind * .55 : 0);
      const length = Math.min(2.06, radius * (.74 + .42 * random() + tree.wind * lee) * (short ? .45 : 1));
      const drop = (.3 + radius * (.27 + .33 * random())) * tree.droop * (short ? .74 : 1) * pitch
        * (.94 + .24 * Math.sin(angle * 3.27 + i * 2.26));
      const colour = tree.tones[(2 * i + j + Math.floor(random() * 3)) % tree.tones.length];
      const height = Math.min(7.96, base + random() * (.315 + .32 * Math.sin(Math.PI * f)));
      const origin = tree.fork && i > 6 && j % 2 ? second(height) : at(height);
      const seed = tree.seed + i * 11 + j;
      boughs.push([origin, angle, length, length * .42 + .048, drop, colour, id, lod, seed,
        .178 - .02 * height, tree.turn * (1 - .6 * f), .87 + .31 * f + .1 * lee * tree.wind, Math.max(0, 1 - .5 * i)]);
      if (painted && seed % 9 === 0 && length > .55) {
        // A few bronze cones hang from the sheltered underside. Mark
        // these as needles so that harvest trees lift them with the shoot.
        const point = shift(origin, .76 * length * Math.sin(angle), -.78 * drop, .76 * length * Math.cos(angle));
        for (let cone = 0; cone < 2; cone++) {
          const p = shift(point, cone * .053 * Math.cos(angle), -.058, -cone * .053 * Math.sin(angle));
          b.sphere(1, cone ? '#925839' : '#6c4331', {
            pos: p, scale: [.032, .084, .031], rot: [.16, angle, cone ? .17 : -.18], kind: K.NEEDLE, flat: true, id,
          }, 5);
        }
      }
    }
  }
  const starts = [];
  // Without the painted sheet a long bough has more needles than a short one, and all of them together as many as the fronds take.
  const each = 45.4, share = one => .22 + one[2] ** 1.2, whole = boughs.reduce((sum, one) => sum + share(one), 0);
  let sum = 0;
  for (const args of boughs) {
    const before = Math.round(each * boughs.length * sum / whole);
    sum += share(args);
    starts.push(b.p.length / 3);
    if (painted || lod?.forest || lod?.coarse || lod?.full) blackSpruce(b, ...args);
    // The plain ink bleaches in full sun, and the top of a harvest tree stands in it alone.
    else spruceSpray(b, ...args.slice(0, 7), ...args.slice(8, 12), Math.round(each * boughs.length * sum / whole) - before);
  }
  if (lod ? !lod.coarse && !lod.forest : painted) socketsLast(b, starts, lod ? 4 : 40);
}
// Every drawing of a spruce ends in one run of its boughs, each from its socket on. The boughs of the close one and of the
// opaque one have more triangles than the run has room for: it holds the first forty or four of each, and the others come before it.
function socketsLast(b, starts, room) {
  const first = starts[0], ends = [...starts.slice(1), b.p.length / 3], run = room * 3;
  for (const [list, size] of [[b.p, 3], [b.n, 3], [b.c, 3], [b.i, 4], [b.t, 4]]) {
    const drawn = list.splice(first * size);
    for (const last of [false, true]) for (const [k, start] of starts.entries()) {
      const [from, to] = last ? [start, start + run] : [start + run, ends[k]];
      list.push(...drawn.slice((from - first) * size, (to - first) * size));
    }
  }
}
const pale = '#f1e7d6';
// The heavier ones of these roots from the middle distance, three faces to each: a ridge that runs out as thin as a wrist, so that no stem
// stands on the ground like a post. They wear old bark. Gives back where they start, how mossy each corner is and how light (`mossy`).
function lakeToes(b, id, toes, seed, metre, colour = '#8a715d', duff = 'birch') {
  const pts = [], tex = [], faces = [], shares = [], tone = [];
  for (const [k, root] of toes.entries()) if (root.heft > .65) {
    const { a, toe, heft } = root, first = pts.length / 3, [x, z] = rootLine(root, .16)(.84), way = Math.atan2(z, x), r = Math.hypot(x, z), thin = .03 * heft / r;
    for (const [at, out, y, run, off, light, moss] of [[a, .13, .24 + .12 * heft, 0, 0, 1.15, 0], [a - .7, .16, -.03, .25, -.2, .55, k % 2 ? .7 : 0], [way - thin, r, -.03, .2 + toe, -.05, .85, 0], [way + thin, r, -.03, .2 + toe, .05, .95, 0], [a + .7, .16, -.03, .25, .2, .55, 0]]) {
      pts.push(out * Math.cos(at), y, out * Math.sin(at));
      tex.push(run, off, .31 * k);
      tone.push(light);
      shares.push(moss);
    }
    faces.push(...[0,2,1, 0,3,2, 0,4,3].map(p => first + p));
  }
  const start = b.c.length / 3;
  shape(b, pts, faces, colour, id, K.BARK, tex, null, seed);
  for (let k = 2; k < faces.length; k += 3) b.i[4 * (start + k)] = THIN;
  return [start, faces.map(v => shares[v]), faces.map(v => tone[v]), () => duffCone(b, id, toes, DUFF[duff], { g0: .15, metre, seed, high: .17 })];
}
// `tones`: how light each corner is under its moss.
function mossy(b, [start, shares, tones], green) {
  const moss = new T.Color(green), colour = new T.Color();
  shares.forEach((share, k) => colour.fromArray(b.c, 3 * (start + k)).multiplyScalar(tones ? tones[k] : 1).lerp(moss, share).toArray(b.c, 3 * (start + k)));
}

// A wild birch can stand a few steps off, set .3 m deep. Its toes leave the paper bark above the ground and go into it dark.
function wildToes(b, id, variant) {
  const pts = [], tex = [], faces = [], light = [], count = variant === 2 ? 6 : 5;
  for (let k = 0; k < count; k++) {
    // The birch that rises in two stems from one stool holds on with three toes to a stem.
    const [x, z] = variant === 2 ? k % 2 ? [-.05, .04] : [.02, -.01] : [0, 0], first = pts.length / 3;
    const a = .7 + tau * (k + .24 * Math.sin(k * 2.9 + variant)) / count, wide = .42 + .1 * Math.sin(k * 3.7), long = .5 + .13 * Math.cos(k * 2.3 + variant);
    for (const [r, y, turn, tone] of [[.105, .7 + .1 * Math.sin(k * 2.1), 0, .95], [.21, .39 + .05 * Math.cos(k * 1.7), .1, .62], [.165, .12, -wide, .04], [.165, .12, wide, .1], [long, -.12, .2, 0]]) {
      pts.push(x + r * Math.cos(a + turn), y, z + r * Math.sin(a + turn));
      tex.push(y, (a + turn) / tau, 10.12);
      light.push(tone);
    }
    faces.push(...[0,1,2, 0,3,1, 1,4,2, 1,3,4].map(p => first + p));
  }
  const start = b.c.length;
  shape(b, pts, faces, pale, id, K.BIRCH, tex);
  const old = new T.Color(OLD_BARK), colour = new T.Color();
  faces.forEach((p, corner) => colour.fromArray(b.c, start + 3 * corner).lerp(old, 1 - light[p]).toArray(b.c, start + 3 * corner));
}

// The crowns of the wild forest keep one number of the grain of a corner (`forest-crowns.ts`). All of the frame of the paper
// bark goes into it: how far up in 64ths of a metre, how far round in 128ths of a turn, and the breadth of the stem in 128ths
// of a metre, 48 of them more on a bough. `forest.ts` reads it. These trees stand almost twice as tall as they are drawn, so
// their bark is as much finer.
function packGrain(b, first, grown = 1.8) {
  for (let n = first; n < b.t.length; n += 4) if (b.i[n + 2] === K.BIRCH && b.t[n + 2] > 5) {
    const breadth = Math.round(128 * grown * (b.t[n + 2] % 10)) + (b.t[n + 2] > 15 ? 48 : 0);
    b.t[n + 3] = (Math.round(64 * grown * (b.t[n] + .5)) * 256 + Math.round(128 * b.t[n + 1])) * 64 + breadth;
  }
}

// The same for the bark of the wild pines and spruces: how far up its grain, and how far across it in 128ths. Without it their plates were laid
// out from where a corner stands, and lay across the side of a stem that faces away from there as one block over the next.
function packBark(b, first, grown = 1.5) {
  for (let n = first; n < b.t.length; n += 4) if (b.i[n + 2] === K.BARK) {
    const up = Math.round(64 * T.MathUtils.clamp(grown * b.t[n] + 1, .1, 15.9)), across = Math.round(128 * T.MathUtils.clamp(grown * (b.t[n + 1] + .87 * b.t[n + 2]) + .7, 0, 1.99));
    b.t[n + 3] = (up * 256 + across) * 64;
  }
}

// Paper bark turns brown on its way out to the twigs. The last ring of a bough has the colour of the twig that closes round
// it, so no pale end sticks out there like the end of a board.
const TWIG = '#8a6047';
function brownOut(b, start, end) {
  const brown = new T.Color(TWIG), tip = new T.Vector3(...end), p = new T.Vector3();
  if (b.root) tip.applyMatrix4(b.root);
  for (let n = start; n < b.c.length; n += 3) if (p.fromArray(b.p, n).distanceTo(tip) < .07) brown.toArray(b.c, n);
}

// Where one stem of a birch parts from another the bark is old and wrinkled, and the rain leaves it dark: dusk in the crotch, on the
// skin of both, fading out over `reach`.
function crotchDusk(b, start, at, reach, share) {
  const p = new T.Vector3(...at), corner = new T.Vector3(), old = new T.Color('#7c5f50'), tone = new T.Color();
  if (b.root) { p.applyMatrix4(b.root); reach *= b.root.elements[5]; }
  for (let n = start; n < b.p.length; n += 3) {
    const near = 1 - corner.fromArray(b.p, n).distanceTo(p) / reach;
    if (near > 0) tone.fromArray(b.c, n).lerp(old, share * T.MathUtils.smoothstep(near, 0, .7)).toArray(b.c, n);
  }
}

// A lenticel follows the curve of the paper bark. Pinch both ends
// into the timber, leaving a sliver of cinnamon on the lower edge.
function birchScar(b, id, rings, sides, along, tilt, h, seed) {
  const pts = [], faces = [], tones = [];
  const arc = .34 + .53 * Math.sin(2.1*seed)**2;
  // Trace the actual rings of the bent stem. Each strip ends just
  // beneath the bark to avoid lifting off at a crook in the branch.
  const firstRow = Math.floor(along);
  const sample = (side) => {
    const i = 3*(firstRow*sides + side%sides);
    return pointBetween(rings.slice(i,i+3),rings.slice(i+sides*3,i+sides*3+3),along-firstRow);
  };
  const centre = pointBetween(sample(0),sample(Math.floor(sides/2)),.5);
  for (let i=0; i<=5; i++) {
    const t = i/5, a = tilt + (2*t-1)*arc;
    const side = ((a/tau+2)%1)*sides;
    const j = Math.floor(side);
    const bark = pointBetween(sample(j),sample(j+1),side-j);
    const pt = pointBetween(centre,bark,i===0 || i===5 ? .86 : 1.021);
    const span = Math.sin(t*Math.PI)**.65 * h;
    const y = .43 * span*Math.sin(i*2.66 + seed) + h*.56*(t-.5);
    for (let row=0; row<3; row++) {
      const k = i*3 + row;
      pts.push(...shift(pt,0,y + span*(row-1),0));
      tones.push([1.61,.52,.8][row]);
      if(i && row) {
        if(i<5) faces.push(k-4,k-1,k);
        if(i>1) faces.push(k-4,k,k-3);
      }
    }
  }
  const first = b.c.length;
  shape(b,pts,faces,'#664035',id,K.PLAIN);
  wash(b,first,faces,tones);

}

// Where on the leader of a birch a stem forks off, the way the leader runs there and how stout it is.
function parting(leader, p) {
  const above = leader.findIndex(q => q[1] > p[1] + .001), low = leader[above - 1], high = leader[above];
  const share = (p[1] - low[1]) / (high[1] - low[1]), after = share < .01 && above > 1 ? leader[above - 2] : low;
  return { at: pointBetween(low, high, share), way: high.map((x, k) => x - after[k]), stout: .151 * (1 - (above - 1 + share) / leader.length) };
}

export function birch(b, lod, variant = 0, painted = false) {
  const r = b.rand,
    first = b.c.length,
    bark = nextId();
  const trunks = [
    [
      [0, 0, 0],
      [0.072, 1.167, -0.02],
      [-0.097, 2.414, 0.021],
      [0.137, 3.38, 0.09],
      [0.16, 4.16, 0],
      [0.41, 5.43, -0.093],
    ],
    [
      [0.038, 0.624, 0.01],
      [-0.11, 1.22, -0.015],
      [-0.46, 1.9, 0.03],
      [-0.82, 2.64, 0.151],
      [-1.02, 3.52, 0.1],
      [-1.194, 4.491, 0.149],
    ],
    [
      [-0.004, 1.96, 0],
      [0.16, 2.42, -0.06],
      [0.62, 2.97, -0.14],
      [1.06, 3.5, -0.05],
      [1.28, 4.27, -0.225],
    ],
  ];
  // The sheltered stand reaches through a gap in the canopy. A higher,
  // short counter-limb carries the weight of the leaning leader.
  if (variant === 1) {
    trunks[0] = [[0,0,0], [-.061,1.167,.025], [.015,2.211,.157],
      [-.386,3.28,.271], [-.479,4.25,.352], [-.955,5.42,.241]];
    trunks[1] = [trunks[0][2], [-.21,2.47,.1], [-.68,2.79,.09],
      [-1.03,3.2,.04], [-1.32,3.76,-.03], [-1.6,4.33,-.15]];
    trunks[2] = [trunks[0][3], [-.2,3.55,.22], [.2,3.83,.13],
      [.58,4.14,.2], [.86,4.65,.088]];
  } else if (variant === 2) {
    // Two stems rise from one stool on the exposed bank. A crook in
    // the windward stem turns its upper sprays out across the water.
    trunks[0] = [[0,0,0], [.108,1.11,-.052], [.33,2.365,-.034],
      [.408,3.07,-.199], [.93,4.012,-.251], [1.156,5.29,-.07]];
    trunks[1] = [[-.018,.048,.025], [-.134,.791,.081], [-.286,1.847,.141],
      [-.62,2.72,.37], [-.83,3.8,.55], [-1.15,4.962,.388]];
    trunks[2] = [trunks[0][2], [.5,2.68,-.02], [.95,2.93,.13],
      [1.42,3.2,.12], [1.82,3.7,-.1]];
  }
  // Wood that grew bends slowly. Every joint of the leader lies a little closer to the line between its neighbours; its foot stays where
  // the peels of the harvest birch hang on it. The other stems are drawn as they grew: close beside the leader at first, in a narrow
  // V, then out, then up into the light.
  const eased0 = new Map();
  for (const [j, stem] of trunks.entries()) {
    const drawn = [...stem];
    if (j) stem[0] = eased0.get(drawn[0]) ?? drawn[0];
    for (let k = j ? stem.length : 3; k < stem.length - 1; k++) {
      stem[k] = pointBetween(drawn[k], pointBetween(drawn[k - 1], drawn[k + 1], .5), .5);
      eased0.set(drawn[k], stem[k]);
    }
  }
  // Individual boughs rather than repeated horizontal tiers. The high
  // fork carries its crown on one side, the exposed one loses its windward
  // tips. The lower limbs sweep out and up from the same bark at each LOD.
  const boughs = [
    [
      [1,3,-.76,.67,-.54,.62], [2,2,.57,.58,-.96,.52],
      [0,3,-.37,-.14,1.07,.58], [1,4,-.78,.16,.39,.68],
      [2,3,.67,.58,.88,.66], [0,4,-.36,.49,-1.1,.62],
      [0,4,.98,.73,.47,.69], [2,4,.21,.69,-.39,.54],
      [1,5,-.41,.56,.51,.61], [0,5,-.89,-.26,.71,.67],
      [0,5,.19,.19,-.13,.73],
    ],
    [
      [1,3,-.38,.14,.81,.54], [2,2,.38,-.2,-.91,.52],
      [0,3,-.24,.48,-1.11,.65], [1,4,-.84,.63,-.48,.61],
      [2,3,.81,.4,-.32,.57], [0,4,.81,.92,-.43,.62],
      [0,4,-.55,.48,.76,.52], [2,4,.39,.47,.84,.57],
      [1,5,-.73,.6,.17,.63], [0,5,-.6,-.27,-.68,.57],
      [0,5,.34,.08,.36,.66],
    ],
    [
      [1,3,-.46,.77,.88,.48], [2,2,.48,.54,-.93,.53],
      [0,3,-.51,.66,-.87,.64], [1,4,-.93,.57,-.53,.64],
      [2,3,.49,.24,1.01,.65], [0,4,.38,.52,-1.19,.63],
      [0,4,-.73,.51,.85,.62], [2,4,.43,.72,-.11,.61],
      [1,5,-.42,.35,-.19,.74], [0,5,-.56,-.07,-.37,.66],
      [0,5,.69,-.52,.62,.61],
    ],
  ][variant ?? 0];
  // Where a bough bends, half way out.
  const elbow = (from, [, , dx, dy, dz]) => {
    const bow = .12 * Math.sin(5*dx - 4*dz + variant);
    return shift(pointBetween(from, shift(from, dx, dy, dz), .51), -dz*bow, .04 - .16*dy + bow, dx*bow);
  };
  // The bough that carries a stem on grows out of its end in one sweep: the end gives way to it a little.
  const leader = j => boughs.filter(([k, at]) => k === j && at === trunks[j].length - 1).sort((one, two) => two[3] - one[3])[0];
  for (const [j, stem] of trunks.entries()) {
    const last = stem.length - 1;
    stem[last] = pointBetween(stem[last], pointBetween(stem[last - 1], elbow(stem[last], leader(j)), .5), .3);
  }
  const toes = painted || lod ? footing('birch', variant, Array.from({length: 5}, () => ({ toe: .16 + 1.02 * .137 * (2.6 + b.rand() * 2.2) }))) : roots(b, bark, [0, 0, 0], 0.137, '#937961', lod);
  // The foot comes after the stem it grows out of (`rootFlare`), and takes no dice. One seed for each piece it was once made of.
  if (painted) for (let k = 0; k < toes.length; k++) b.seedRand();
  const bole = b.c.length, leads = new Set(), axes = [], girths = [];
  // Where a stem and the leader it grows out of come apart.
  const crotch = (stem, girth, { way, stout }) => {
    const rise = stem[1][1] - stem[0][1], out = [0, 1, 2].map(k => (stem[1][k] - stem[0][k]) / rise - way[k] / way[1]), apart = Math.hypot(...out);
    const high = Math.min(.45, (stout + .8 * girth) / apart);
    return stem[0].map((x, k) => x + high * way[k] / way[1] + stout * out[k] / apart);
  };
  let toed;
  for (const [j, stem] of trunks.entries()) {
    const w = j === 0 ? .151 : variant===1 ? (j===1 ? .072 : .055) : j === 1 ? .099 : .077;
    // Keep the main trunk exactly aligned with the peelable bark.
    const sides = j ? 8 : 14;
    // A stem stays as stout as the boughs it ends in.
    const girth = girths[j] = stem.map((_, k) => Math.max(.048 - .002 * k, w * (1 - k / stem.length)));
    // The stem this one forks off, how it runs there and how stout it is.
    const fork = j && stem[0][1] > .1 ? parting(trunks[0], stem[0]) : null;
    const grain = b.t.length;
    // One bent limb runs from the ground into the most upright bough at the top, so no stem ends cut square.
    const top = stem.at(-1), lead = leader(j);
    const rings = painted && limb(b, bark, [...stem, elbow(top, lead)], [...girth, .027], pale, sides, 3, K.BIRCH, !j && (variant ? 'foot' : 'peel'), 10 + girth[0], false, fork);
    if (painted) {
      leads.add(lead);
      brownOut(b, bole, elbow(top, lead));
      if (fork) crotchDusk(b, bole, crotch(stem, girth[0], fork), .3, .34);
    }
    if (painted && !j) {
      const old = new T.Color(OLD_BARK), pigment = new T.Color();
      for (let v = bole; v < b.c.length; v += 3) if (b.p[v + 1] < 1.2)
        pigment.fromArray(b.c, v).lerp(old, agedPaper(b.p[v] - .05 * b.p[v + 1], b.p[v + 1], b.p[v + 2], 2.1 * .194)).toArray(b.c, v);
    }
    if (painted && !j) rootFlare(b, bark, pale, { toes, duff: 'birch', tufts: variant === 1 ? 6 : 4, metre: 1 / treeScale('birch', variant)[1], seed: b.t[grain + 3], stem: barkAt(b, grain / 4), paper: 10 + w, plates: .6, sweep: 0, lit: 1, rate: 1, squat: .72,
      girth: y => y < .389 ? .194 - .125 * y : .151 - .0216 * y, bark: y => .96 * y });
    if (lod?.coarse) {
      // No end of it shows: the lower one stands among the toes, the upper one is thinner than the boughs that leave it.
      limb(b, bark, stem, girth.with(-1, .026), pale, 4, 1, K.BIRCH, false, 0, false);
      if (!j) {
        for (let v = bole; v < b.c.length; v++) if (b.p[v - v % 3 + 1] < .1) b.c[v] *= [.72, .68, .66][v % 3];
        farToes(b, bark, toes.map(root => ({ ...root, toe: .8 * root.toe })), girth[0], .44, OLD_BARK, y => .96 * y, .16);
      }
    }
    const whole = lod && !lod.coarse;
    if (whole) {
      // A ring close above the foot keeps the dusk on the ground. A stem that forks off starts thin inside the other, so
      // that its cut end never shows.
      const fork = stem[0][1] > .1, share = fork ? .2 : .4;
      // An opaque one parts from the other with a shoulder, as the painted one does: a ring where the bark lets it go, one where it is free.
      const from = fork && !lod.forest ? parting(trunks[0], stem[0]) : null, steep = from ? Math.max(.3, new T.Vector3(...stem[1]).sub(new T.Vector3(...stem[0])).cross(new T.Vector3(...from.way).normalize()).length()) : 1;
      const free = from && (from.stout + .5 * girth[0]) / steep, shoulder = from ? (free < .42 ? [1.05, 1.75] : [1.05]).map(k => Math.min(.74, k * free)) : [share];
      // The leader of the opaque one turns away from its first fork in two small bends, not in a corner.
      const soft = !j && lod.full ? [pointBetween(stem[2], stem[1], .14), pointBetween(stem[2], stem[3], .3)] : [stem[2]];
      const path = [stem[0], ...shoulder.map(k => pointBetween(stem[0], stem[1], k)), stem[1], ...soft, ...stem.slice(3), pointBetween(top, elbow(top, lead), .86)];
      const width = [(fork ? .5 : 1) * girth[0], ...shoulder.map(k => T.MathUtils.lerp(girth[0], girth[1], k)), girth[1], ...soft.map(() => girth[2]), ...girth.slice(3), .027];
      leads.add(lead);
      const [axis, widths] = eased(path, width);
      // Beside the water a wild one stands right at the lens. It takes each sharp corner in two small bends.
      if (lod.forest === true) for (let k = axis.length - 2; k > 1; k--) {
        const [p, q, w] = [axis[k - 1], axis[k], axis[k + 1]].map(p => new T.Vector3(...p)), corner = q.clone().sub(p).angleTo(w.clone().sub(q));
        if (corner < .15) continue;
        axis.splice(k, 1, pointBetween(axis[k], axis[k - 1], .3), pointBetween(axis[k], axis[k + 1], .3));
        widths.splice(k, 0, widths[k]);
      }
      // The bark that is there for the taking peels off a swollen stretch of the stem: its head is grown in, and its foot stands free.
      if (variant === null && !j) for (const [y, w] of [[1.46, .146], [1.74, .172], [2.02, .148]]) {
        const k = axis.findIndex(p => p[1] > y), [p, q] = [axis[k - 1], axis[k]];
        axis.splice(k, 0, pointBetween(p, q, (y - p[1]) / (q[1] - p[1])));
        widths.splice(k, 0, w);
      }
      axes.push(axis);
      const wood = b.c.length;
      limb(b, bark, axis, widths, pale, variant === null && !j ? 9 : 4, 1, K.BIRCH, false, lod.forest || lod.full ? 10 + girth[0] : 0, false, from);
      if (!j && lod.forest !== true) toed = lod.forest ? lakeToes(b, bark, toes, b.t[grain + 3], 1 / treeScale('birch', variant)[1])
        : rootSkin(b, bark, pale, toes, y => y ? .128 - .02 * y : .185, 1 / treeScale('birch', variant)[1], undefined, { seed: b.t[grain + 3], plain: variant === 1 }, 'birch', variant === 1 ? 1 : variant === null ? 4 : 2, variant === null ? 14 : 0);
      if (fork) rooted(b, wood, axis[0], axis[1], parting(trunks[0], stem[0]).way, .06, pale);
      if (from) crotchDusk(b, wood, crotch(stem, girth[0], from), .36, .3);
      brownOut(b, wood, axis.at(-1));
    }
    for (let i = 1; i < stem.length; i++) {
      const a = stem[i - 1], z = stem[i];
      const before = girth[i - 1], after = girth[i];
      if (!painted && !lod?.coarse && !whole) branch(b, bark, a, z, before, after, pale, 10);
      if (lod) {
        for (let k = 0; k < 8; k++) r();
        continue;
      }
      for (let k = 0; k < 4; k++) {
        const t = 0.11 + k * 0.218 + r() * 0.093,
          pt = pointBetween(a, z, t);
        const rx = before + (after - before) * t;
        const tilt = k * 2.415 + 1;
        if (painted) {
          const h = .01 + .014*r();
          const seed = variant*31+j*11+i*4+k;
          if (rx>.066 || k===0) {
            birchScar(b,bark,rings,sides,3*(i-1+t),tilt+.87*Math.sin(seed*3.9),Math.min(rx*.16,h),seed);
          }
          continue;
        }
        oval(
          b,
          k % 3 ? '#654d45' : '#4f413b',
          shift(pt, 0.7 * rx * Math.sin(tilt), 0, 0.7 * rx * Math.cos(tilt)),
          [rx * 0.84, 0.012 + r() * 0.028, 0.39 * rx],
          bark,
          [0.076, tilt, 0.078],
          6,
        );
      }
    }
  }
  // Seen from the water the toes are too small to draw. The stem still goes dark where it meets the ground. The harvest birch
  // keeps the lighter foot that its cut marks were painted for.
  if (lod && !lod.coarse) oldFoot(b, bole, lod.forest === true ? .85 : .5, variant === null ? .6 : 1);
  // Moss and dusk lie over that old bark.
  if (toed) mossy(b, toed, MOSS);
  toed?.[3]?.();
  const crownInk = nextId(), floor = clearOfWind(variant);
  const ochres = ['#d68329', '#e6a332', '#d49f41', '#c58136', '#ebc863', '#bda944', '#dab352'];
  const crossed = (centre, size, angle, colour, seed, tint) => {
    const middle = shift(centre, 0, -.12*size, 0);
    const shade = p => 1.2 + .42 * Math.max(-1, Math.min(1, (p[1] - centre[1]) / (.8*size)));
    for (let k = 0; k < 2; k++) {
      const u = Math.cos(angle + k*1.57), v = Math.sin(angle + k*1.57), slant = .12*Math.sin(seed*2.3 + k);
      bunch(b, crownInk, colour, K.LEAF, 5 + (seed + k)%2, (t, side) => shift(centre, size*(1.12*side*u + slant*v*t), size*(.6 - 1.42*t + slant*side), size*(1.12*side*v - slant*u*t)), tint, { heart: middle, radius: .7*size, shade });
    }
  };
  for (const bough of boughs) {
    const [branchIndex, stemIndex, dx, dy, dz, size] = bough;
    const from = trunks[branchIndex][stemIndex], to = shift(from, dx, dy, dz);
    const mid = elbow(from, bough);
    const below = trunks[branchIndex][stemIndex - 1], leading = leads.has(bough), V = p => new T.Vector3(...p);
    // The way it runs at its bend, the same in both halves: no corner shows where the paper bark ends. It leaves the stem at a slant, the
    // lower down the more level it grows.
    const inner = V(mid).sub(V(from)), outer = V(to).sub(V(mid)), on = inner.clone().normalize().add(outer.clone().normalize()).normalize();
    const trunkWay = V(from).sub(V(below)), apart = trunkWay.length(), level = 1 - Math.abs(on.dot(trunkWay.normalize()));
    const heel = pointBetween(from, below, (.06 + .12 * level) / apart), curved = V(mid).addScaledVector(on, -.52 * inner.length()).toArray();
    // One without rings to round it is drawn straighter, or it would show an elbow there.
    const rise = leading ? pointBetween(from, mid, .5) : lod ? pointBetween(curved, pointBetween(heel, mid, .45), .6) : curved;
    const sprayed = lod?.forest || painted || lod?.full, id = sprayed || lod?.coarse ? crownInk : nextId(),
      start = Math.floor(r() * 4);
    for (let j = 0; j < 6 * 16; j++) r();
    // The end of the bough, filled in behind the five shoots below.
    if (lod?.coarse) crossed(shift(to, .3*size*Math.cos(stemIndex), -.1*size, .3*size*Math.sin(stemIndex)), .62*size, stemIndex, ochres[(start + stemIndex) % 7], start + stemIndex, .94);
    const shoots = [0, 1, 2, 3, 4].map(i => {
      // Alternate shoots along the branch rather than fanning all five
      // from its end. They leave the wood at the same places at every distance.
      const socket = i === 0 ? from : i < 3 ? mid : to;
      const sway = .39*Math.sin(stemIndex*1.8 + .72*variant + i*4.32);
      const a = Math.atan2(dz,dx) + [1.53,-1.14,1.05,-.71,.48][i] + sway;
      const reach = .49 + .22*Math.cos(a*2 + .83*i + variant*.8);
      const height = .84*r() + [.13,.29,-.27,.03,.38][i] - .23;
      const tip = shift(socket, size*Math.cos(a)*reach, size*height, size*Math.sin(a)*reach);
      const q = (.33 + .66*r()**1.35) * size * (i===2 ? .86 : 1);
      // The lowest bells hang clear of the walkers, and of the wind (`unlined`).
      const seed = stemIndex*373 + i*23 + start, shape = bellShape(seed, rng(seed));
      tip[1] = Math.max(tip[1], floor + q * Math.max(1, .82 * shape.deep));
      const colour = tip[1] > 4.4 ? [2,4,6][(i+start)%3] : [2,3,5,6][(i+start)%4];
      for (let j = 0; j < 6 * 10 + 3; j++) r();
      return { a, tip, q, seed, colour };
    });
    // The bough sinks a little and then turns up into its last shoot, so that the one runs on in the other.
    const aside = V(shoots[4].tip).sub(V(to)).normalize();
    aside.addScaledVector(on, -aside.dot(on));
    const end = V(mid).addScaledVector(on, .54 * outer.length()).addScaledVector(aside, -.2 * outer.length()).toArray();
    if (lod?.coarse) tipStem(b, bark, from, to, .046);
    else if (lod) {
      // The paper bark ends on the straight, just short of the bend: there the brown wood closes round it.
      const last = leading ? pointBetween(from, mid, .86) : pointBetween(rise, mid, .72), wood = b.c.length;
      if (!leading) {
        const foot = nearestOn(axes[branchIndex], heel);
        limb(b, bark, [foot, rise, last], [.034, .036, .027], '#cdb996', 3, 1, K.BIRCH, false, lod.forest || lod.full ? 20.034 : 0, false);
        rooted(b, wood, foot, rise, from.map((x, k) => x - below[k]), .05, pale);
        // The pen follows the bough out of the stem and lifts before the bend. A line to the end of the pale bark would
        // make a cut plank of it.
        unlined(b, wood + 54, floor, [K.BIRCH]);
      }
      brownOut(b, wood, last);
      // The bend cuts its corner a little. The shoots that grow there still leave the wood.
      const joint = leading ? pointBetween(from, mid, .83) : pointBetween(rise, mid, .66), bend = pointBetween(mid, pointBetween(joint, end, .28), .3);
      limb(b, bark, [joint, bend, end, to], [.0285, .027, .018, .011], TWIG, 3, 1, K.BARK, false, 0, false);
    }
    else if (painted) {
      // The paper bark runs out along the first half of a bough. Past the bend it is brown twig.
      const wood = b.c.length, above = trunks[branchIndex][stemIndex + 1] ?? from;
      const fork = { at: from, way: above.map((x, k) => x - below[k]), stout: girths[branchIndex][stemIndex], skin: pale };
      if (!leading) {
        limb(b, bark, [heel, rise, mid], [Math.min(.04, .72 * fork.stout), .036, .027], '#d9c7a8', 4, 2, K.BIRCH, false, 20.04, false, fork);
        unlined(b, wood + 2 * 72, floor, [K.BIRCH]);
        brownOut(b, wood, mid);
        crotchDusk(b, wood, from.map((x, k) => x + (k === 1 ? .05 : fork.stout * on.getComponent(k))), .15, .36);
      }
      limb(b, bark, [mid, end, to], [.028, .019, .01], TWIG, 4, 2, K.BARK, false, 0, false);
    }
    else {
      branch(b, bark, from, mid, 0.041, 0.026, '#9e815f');
      branch(b, bark, mid, to, 0.029, 0.016, '#836249');
    }
    for (const [i, { a, tip, q, seed, colour }] of shoots.entries()) {
      // Where the shoot leaves the wood, and the way that runs there: one after the other along the bough, never two from one knot.
      const [low, high, share] = [[rise, mid, .12], [rise, mid, .74], [mid, end, .4], [end, to, .5], [end, to, 1]][i];
      const wood = V(high).sub(V(low)).normalize(), root = lod?.coarse ? pointBetween(from, to, [.2, .4, .56, .8, 1][i]) : V(pointBetween(low, high, share)).addScaledVector(wood, -.03).toArray();
      if (lod?.coarse) {
        // Four of the small bunches of the bell hang on for it, close round the end of its twig.
        tuft(b, id, ochres[colour], K.LEAF, tip, q, a, seed, 'far', from);
        birchTwig(b, bark, [root, tip.map((x, k) => x + .3 * (x - root[k]))], .046 * size, '#8d6448', Math.hypot(...tip.map((x, k) => x - root[k])) > .41);
        continue;
      }
      if (sprayed) {
        // Every shoot runs on with its bough first, then turns off it, arches over into its leaves and thins out on the way. A
        // straight cone would read as a thorn, and one that starts as stout as its bough as a peg in it.
        const way = V(tip).sub(V(root)), long = way.length(), sway = (i % 2 ? .05 : -.05);
        const bend = shift(pointBetween(root, tip, .42), .17*long*wood.x - sway*way.z, .17*long*wood.y + .09*long, .17*long*wood.z + sway*way.x);
        if (painted) limb(b, bark, [root, bend, tip], [[.019, .02, .018, .014, .011][i], .012, .006], '#8d6448', 3, i < 4 ? 2 : 1, K.BARK, false, 0, false);
        else birchTwig(b, bark, [root, bend, tip.map((x, k) => x + .3 * (x - bend[k]))], (lod.full ? .028 : .026)*size, '#8d6448', lod.forest !== true && long > (lod.full ? .68 : .72));
        tuft(b,id,ochres[colour],K.LEAF,tip,q,a,seed,lod?.full ? 'full' : !!lod,from);
        continue;
      }
      // The bells of the painted birch, as wide and as deep, without a leaf drawn on them.
      const tufts = q > .5 ? 7 : q > .42 ? 6 : q > .33 ? 5 : 4;
      const random = rng(seed), { broad, deep, lean } = bellShape(seed, random), wide = .86 * q * broad, tall = .94 * q * deep;
      const at = (x, y, z) => shift(tip, wide*(x - lean*Math.min(0, y)*Math.cos(a)), tall*y, wide*(z - lean*Math.min(0, y)*Math.sin(a))), bell = { at, heart: at(0, -.3, 0) };
      const hem = softCap(b, id, ochres[colour], K.LEAF, bell, a, random, tufts + (lod ? 0 : 1));
      // Beside the tree single leaves hang off it, paler and redder than the rest.
      fringe(b, id, ochres[[0, 1, 4][(i + start) % 3]], K.LEAF, bell, a, random, hem, lod ? 2 : 8, .2, lod ? 1 : 2);
    }
  }
  if (lod?.forest === true) {
    wildToes(b, bark, variant);
    packGrain(b, first / 3 * 4);
  }
  unlined(b, first, lod && !lod.forest && !lod.coarse ? -1 : floor);
  if (!lod && !painted) glaze(b, first, tint.near.birch);
}

export const nature = {
  pine: (variant = 0, painted = false) => model(trees.pine[0], (b) => pine(b, null, variant, painted)),
  birch: (variant = 0, painted = false) => model(trees.birch[0], (b) => birch(b, null, variant, painted)),
  fir: (variant = 0, painted = false) => model(trees.spruce[0], (b) => fir(b, null, variant, painted)),
};
