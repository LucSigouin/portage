/**
 * The dock, laid down each site's own bank. The old look draws each dock on its own ground (`look/landmarks.ts`
 * `FITTED_KINDS`, `world/wilds.ts` `plainDock` and the skids): from the bank out to 10 m past where the ground goes
 * under the water, its deck following the ground and then the water. A model is one length (`dock.glb` 13.5 m, the
 * skids `dock_skids.glb` 14.9 m), so here it is laid along the coded dock instead:
 *
 * - its walking part (the deck, the skids) and what holds it up (posts, cribs) repeat along the coded length, each copy
 *   stretched a little so a whole number of them fill it; the last 2 m (the T-head) is laid once at the water end;
 * - its one-off things (the boat, the gear on the head, the winch, the pointers) sit once, at the end they are near;
 * - every vertex is lifted so the model's walking surface lies on the coded deck's top at that point, bank and water.
 *
 * So a walker on the coded dock stands on drawn planks. Pure: geometry in, geometry out.
 */
import * as THREE from 'three';

/** Which parts of each dock model repeat along the length; the rest are one-off things. The walking part comes first. */
const REPEATED: Record<'plain' | 'skids', readonly string[]> = {
  plain: ['deck', 'posts'],
  skids: ['skids', 'crib'],
};

/** Where the walking surface is, across the dock (distance from its middle line), and how wide a face of it is at least. */
const BAND: Record<'plain' | 'skids', { band: [number, number]; width: number; widest?: number }> = {
  plain: { band: [0, 1.0], width: 0.6 },
  // A timber's top is 0.28 to 0.37 m across: the pointer boat lying on the skids is wider, its gunwales narrower.
  skids: { band: [0.85, 1.5], width: 0.2, widest: 0.45 },
};

const BIN = 0.5;
const HEAD = 2;

/**
 * The top of a walking surface along z: the highest face that looks up, read along its whole length (a plank's or a timber's top, not a post's
 * cap or a rope), in a band across, in bins of half a metre; empty bins take the nearest. The last `HEAD` metres take
 * the value before them (the head is level; a boat on it is not the deck).
 */
export function deckProfile(geometry: THREE.BufferGeometry, band: readonly [number, number], width: number, centre = 0, widest = Infinity): { top(z: number): number; start: number; end: number } | null {
  const position = geometry.getAttribute('position');
  const index = geometry.index;
  const corner = (triangle: number, which: number): number => (index ? index.getX(triangle * 3 + which) : triangle * 3 + which);
  const count = (index ? index.count : position.count) / 3;
  let start = Infinity;
  let end = -Infinity;
  const tops = new Map<number, number>();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let triangle = 0; triangle < count; triangle += 1) {
    a.fromBufferAttribute(position, corner(triangle, 0));
    b.fromBufferAttribute(position, corner(triangle, 1));
    c.fromBufferAttribute(position, corner(triangle, 2));
    const across = Math.abs((a.x + b.x + c.x) / 3 - centre);
    if (across < band[0] || across > band[1]) continue;
    const across3 = Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x);
    if (across3 < width || across3 > widest) continue;
    const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    if (Math.abs(normal.y) < 0.8 * normal.length()) continue;
    // The face's height along its length (its plane at its middle across), every quarter metre: a long timber
    // laid down a slope is read as the slope, not as its two ends.
    const middleX = (a.x + b.x + c.x) / 3;
    const low = Math.min(a.z, b.z, c.z);
    const high = Math.max(a.z, b.z, c.z);
    start = Math.min(start, low);
    end = Math.max(end, high);
    for (let z = low; ; z = Math.min(high, z + BIN / 2)) {
      const y = a.y - (normal.x * (middleX - a.x) + normal.z * (z - a.z)) / normal.y;
      const bin = Math.floor(z / BIN);
      tops.set(bin, Math.max(tops.get(bin) ?? -Infinity, y));
      if (z >= high) break;
    }
  }
  if (!Number.isFinite(start) || end - start < 1) return null;
  const first = Math.floor(start / BIN);
  const last = Math.floor((end - HEAD) / BIN);
  const filled: number[] = [];
  for (let bin = first; bin <= last; bin += 1) {
    let value = tops.get(bin);
    for (let reach = 1; value === undefined && reach <= last - first; reach += 1) value = tops.get(bin - reach) ?? tops.get(bin + reach);
    filled.push(value ?? 0);
  }
  return {
    start, end,
    top: (z) => filled[Math.min(last, Math.max(first, Math.floor(z / BIN))) - first] ?? 0,
  };
}

/**
 * The same surface with no triangle longer than `most` metres along z (each split at its longest edge's middle), so
 * a part laid down a bank bends with it between its corners too. Non-indexed in, non-indexed out; attributes carried.
 */
export function splitAlongZ(geometry: THREE.BufferGeometry, most = 1): THREE.BufferGeometry {
  const names = Object.keys(geometry.attributes);
  const sizes = names.map((name) => geometry.getAttribute(name).itemSize);
  const out: number[][] = names.map(() => []);
  const position = geometry.getAttribute('position');
  const read = (vertex: number): number[][] => names.map((name, at) => {
    const attribute = geometry.getAttribute(name);
    return Array.from({ length: sizes[at] }, (_, channel) => attribute.array[vertex * sizes[at] + channel]);
  });
  const middle = (a: number[][], b: number[][]): number[][] => a.map((values, at) => values.map((value, channel) => (value + b[at][channel]) / 2));
  const emit = (corners: number[][][], depth: number): void => {
    const zs = corners.map((corner) => corner[0][2]);
    const spans = [0, 1, 2].map((edge) => Math.abs(zs[edge] - zs[(edge + 1) % 3]));
    const longest = spans.indexOf(Math.max(...spans));
    if (spans[longest] <= most || depth > 8) {
      for (const corner of corners) corner.forEach((values, at) => out[at].push(...values));
      return;
    }
    const [a, b, c] = [corners[longest], corners[(longest + 1) % 3], corners[(longest + 2) % 3]];
    const split = middle(a, b);
    emit([a, split, c], depth + 1);
    emit([split, b, c], depth + 1);
  };
  for (let vertex = 0; vertex < position.count; vertex += 3) emit([read(vertex), read(vertex + 1), read(vertex + 2)], 0);
  const made = new THREE.BufferGeometry();
  names.forEach((name, at) => made.setAttribute(name, new THREE.Float32BufferAttribute(out[at], sizes[at])));
  return made;
}

export interface DockPart {
  geometry: THREE.BufferGeometry;
  name: string;
  /** Index of the model part it came from (for its material). */
  index: number;
}

/**
 * Lay a dock model along the coded dock drawn by `coded` (the old look's own geometry for that site). `parts` are the
 * model's parts in its own metres (front -z toward the bank, the head at +z). Returns one geometry per model part.
 */
export function layDock(parts: readonly { geometry: THREE.BufferGeometry; name: string }[], coded: THREE.BufferGeometry, kind: 'plain' | 'skids'): DockPart[] | null {
  const codedProfile = deckProfile(coded, BAND[kind].band, BAND[kind].width, 0, BAND[kind].widest);
  const walk = parts.find((part) => part.name === REPEATED[kind][0]);
  if (!codedProfile || !walk) return null;
  // The model's own walking surface: its centre across, its top along z.
  const walkPositions = walk.geometry.getAttribute('position');
  let low = Infinity;
  let high = -Infinity;
  let top = -Infinity;
  for (let at = 0; at < walkPositions.count; at += 1) top = Math.max(top, walkPositions.getY(at));
  for (let at = 0; at < walkPositions.count; at += 1) {
    if (walkPositions.getY(at) < top - 0.3) continue;
    low = Math.min(low, walkPositions.getX(at));
    high = Math.max(high, walkPositions.getX(at));
  }
  const centre = kind === 'plain' ? 0 : (low + high) / 2;
  const modelProfile = deckProfile(walk.geometry, BAND[kind].band, BAND[kind].width, centre, BAND[kind].widest);
  if (!modelProfile) return null;
  // The model's length is its walking part's: the coded dock's walk runs from the bank to the end of the head.
  walk.geometry.computeBoundingBox();
  const box = walk.geometry.boundingBox!;
  const modelStart = box.min.z;
  const modelEnd = box.max.z;
  const codedStart = codedProfile.start;
  const codedEnd = codedProfile.end;
  const bodyModel = Math.max(1, modelEnd - HEAD - modelStart);
  const bodyCoded = Math.max(1, codedEnd - HEAD - codedStart);
  const copies = Math.max(1, Math.round(bodyCoded / bodyModel));
  const stretch = bodyCoded / (copies * bodyModel);
  const middle = (modelStart + modelEnd) / 2;
  const lift = (zModel: number, zCoded: number): number => codedProfile.top(zCoded) - modelProfile.top(zModel);

  return parts.map((part, index) => {
    const source = splitAlongZ(part.geometry.index ? part.geometry.toNonIndexed() : part.geometry);
    const position = source.getAttribute('position');
    const normal = source.getAttribute('normal');
    const uv = source.getAttribute('uv');
    const color = source.getAttribute('color');
    const out = { position: [] as number[], normal: [] as number[], uv: [] as number[], color: [] as number[] };
    const repeated = REPEATED[kind].includes(part.name);
    const push = (vertex: number, x: number, y: number, z: number): void => {
      out.position.push(x, y, z);
      if (normal) out.normal.push(normal.getX(vertex), normal.getY(vertex), normal.getZ(vertex));
      if (uv) out.uv.push(uv.getX(vertex), uv.getY(vertex));
      if (color) for (let channel = 0; channel < color.itemSize; channel += 1) out.color.push(color.array[vertex * color.itemSize + channel]);
    };
    // A one-off part sits whole at the end it is near, lifted as one (it does not bend).
    let oneOff: { shift: number; lift: number } | null = null;
    if (!repeated) {
      source.computeBoundingBox();
      const centreZ = (source.boundingBox!.min.z + source.boundingBox!.max.z) / 2;
      const shift = centreZ > middle ? codedEnd - modelEnd : codedStart - modelStart;
      oneOff = { shift, lift: lift(centreZ, centreZ + shift) };
    }
    for (let triangle = 0; triangle < position.count; triangle += 3) {
      const centroid = (position.getZ(triangle) + position.getZ(triangle + 1) + position.getZ(triangle + 2)) / 3;
      const head = centroid >= modelEnd - HEAD;
      const runs = oneOff || head ? 1 : copies;
      for (let copy = 0; copy < runs; copy += 1) {
        for (let corner = 0; corner < 3; corner += 1) {
          const vertex = triangle + corner;
          const z = position.getZ(vertex);
          let zCoded: number;
          let y: number;
          if (oneOff) {
            zCoded = z + oneOff.shift;
            y = position.getY(vertex) + oneOff.lift;
          } else {
            zCoded = head ? z + (codedEnd - modelEnd) : codedStart + (copy * bodyModel + (z - modelStart)) * stretch;
            y = position.getY(vertex) + lift(z, zCoded);
          }
          push(vertex, position.getX(vertex) - centre, y, zCoded);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    if (normal) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
    if (uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
    if (color) geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.color, color.itemSize));
    geometry.computeBoundingSphere();
    return { geometry, name: part.name, index };
  });
}
