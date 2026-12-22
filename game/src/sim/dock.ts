/** Wren's boardwalk. Local +z runs down the bank, from the corner of
 * the cabin to the overturned skiff. The lake bed stays under the boards. */
import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';
import { countryHeight } from './country.ts';

const island = ISLANDS_BY_ID.steeple_rock;
const dock = island.landmarks.find(l => l.kind === 'dock')!;
const origin = spotPosition(island, dock.spot);
const angle = -(island.rotation + dock.bearing);
const cos = Math.cos(angle), sin = Math.sin(angle);

/** Measured in metres from the inland end of the gangway. */
export function dockPoint(across: number, along: number) {
  return { x: origin.x + across * cos + along * sin, z: origin.z - across * sin + along * cos };
}

function bed(along: number): number {
  return countryHeight(origin.x + along * sin, origin.z + along * cos);
}

/** Same half-metre soundings as the drawing. Its T-head begins ten
 * metres out from the first wet plank. */
export const BELL_SHORE = (() => {
  for (let at = 0; at < 60; at += .5) if (bed(at) < 0) return at;
  return 30;
})();
export const BELL_END = Math.ceil(BELL_SHORE) + 10;
export const BELL_POST = dockPoint(-2.15, 1.25);
export const BELL_PIER = dockPoint(2.59, BELL_END + 1.72);

export function nearDock(x: number, z: number): boolean {
  return Math.abs(x - origin.x) < 52 && Math.abs(z - origin.z) < 52;
}

/** The closest clear plank to a point beside the water end. */
export function nearestPlank(x: number, z: number) {
  const dx = x - origin.x, dz = z - origin.z;
  const along = dx * sin + dz * cos, across = dx * cos - dz * sin;
  const side = Math.max(-.62, Math.min(.62, across));
  const walk = Math.max(BELL_SHORE - 2, Math.min(BELL_END, along));
  const head = Math.max(-2.04, Math.min(2.04, across));
  const ledge = BELL_END + .16;
  return Math.hypot(side - across, walk - along) < Math.hypot(head - across, ledge - along)
    ? dockPoint(side, walk) : dockPoint(head, ledge);
}

/** Put a carried canoe into the water beside its carrier. Leaving it
 * under the boards would pin the hull between the piles. */
export function tieAlongside(x: number, z: number, length: number) {
  if (!onGangway(x, z)) return null;
  const dx = x - origin.x, dz = z - origin.z;
  const along = dx * sin + dz * cos;
  if (along < BELL_SHORE - 1) return null;
  const across = dx * cos - dz * sin;
  if (along > BELL_END - 1.2) {
    return { ...dockPoint(across, BELL_END + 2.02 + length / 2), heading: Math.PI - angle };
  }
  const side = across < 0 ? -1 : 1;
  return { ...dockPoint(side * (1.17 + length / 2), Math.max(BELL_SHORE + 1, along)), heading: side * Math.PI / 2 - angle };
}

/** The clear aisle behind the skiff. Leave room for the posts on either side. */
function onHead(across: number, along: number, margin: number): boolean {
  return along >= BELL_END - .3 - margin && along <= BELL_END + .3 + margin && Math.abs(across) <= 2.11 + margin;
}

/** A narrow walk between the posts, ending at the T-head. */
export function onGangway(x: number, z: number, margin = 0): boolean {
  if (!nearDock(x, z)) return false;
  const dx = x - origin.x, dz = z - origin.z;
  const along = dx * sin + dz * cos, across = dx * cos - dz * sin;
  return onHead(across, along, margin) ||
    (along >= -.72 - margin && along <= BELL_END + margin && Math.abs(across) <= .69 + margin);
}

/** The planks and the short turn up to the porch both need to stay clear. */
export function onBoardwalk(x: number, z: number, margin = 0): boolean {
  if (!nearDock(x, z)) return false;
  const dx = x - origin.x, dz = z - origin.z;
  const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
  return (across >= -.94 - margin && across <= 5.3 + margin && along >= -.66 - margin && along <= .99 + margin)
    || onGangway(x, z, margin);
}

/** Height of the boards where a walker can put a boot. The inshore
 * elbow turns through ninety degrees to the step below the porch. */
export function deckHeight(x: number, z: number, hill: number): number {
  if (!nearDock(x, z)) return hill;
  const dx = x - origin.x, dz = z - origin.z;
  const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
  if (onHead(across, along, 0)) return .647;
  if (along < -1 || along > BELL_END || across < -1.04 || across > 5.3) return hill;
  if (across > .94 && along >= -.66 && along <= .99) {
    return hill + .194 - .023 * (across - 1);
  }
  if (Math.abs(across) > (along < BELL_SHORE - 1 ? .94 : .69)) return hill;
  return Math.max(hill, .645, bed(along) + .335);
}

/** The hull should meet the wharf on its broadside as well as bow
 * first. Separating axes for the two rectangles, expressed in dock
 * coordinates. A positive result is penetration in metres. */
export function dockOverlap(x: number, z: number, heading: number, length: number, beam: number): number {
  if (!nearDock(x, z)) return -Infinity;
  const dx = x - origin.x, dz = z - origin.z;
  const across = dx * cos - dz * sin, along = dx * sin + dz * cos;
  if (Math.abs(across) > 7 || along < BELL_SHORE - 6 || along > BELL_END + 6) return -Infinity;
  const u = Math.sin(heading + angle), v = -Math.cos(heading + angle);
  const a = Math.abs(u), b = Math.abs(v);
  const half = length * .5, radius = beam * .5;
  const overlap = (width: number, start: number, end: number): number => {
    const depth = (end - start) * .5;
    const offset = along - start - depth;
    return Math.min(
      width + a * half + b * radius - Math.abs(across),
      depth + b * half + a * radius - Math.abs(offset),
      half + a * width + b * depth - Math.abs(across * u + offset * v),
      radius + b * width + a * depth - Math.abs(across * v - offset * u),
    );
  };
  return Math.max(overlap(1.05, BELL_SHORE - 2, BELL_END), overlap(2.91, BELL_END - .51, BELL_END + 1.9));
}
