import type { LakePoint, LakePortage } from './lakes.ts';

/** Metres in the narrows above Birch Point. Positive along heads towards
 * Birch Point, positive across heads towards the portage bank. */
export const GATE = { x: -21, z: 1019, halfSpan: 85, width: 7 } as const;

export function gatePoint(along: number, across = 0): LakePoint {
  return { x: GATE.x + .96 * along + .28 * across, z: GATE.z - .28 * along + .96 * across };
}

export function gateCoordinates({ x, z }: LakePoint) {
  const dx = x - GATE.x, dz = z - GATE.z;
  return { along: .96 * dx - .28 * dz, across: .28 * dx + .96 * dz };
}

export function gateBow(across: number): number {
  return .0006 * across * across + .45 * Math.sin(across * .19);
}

function nearDam(x: number, z: number): boolean {
  return Math.abs(x - GATE.x) < 50 && Math.abs(z - GATE.z) < 92;
}

/** Solid logs across the whole face, including where the ends enter the banks. */
export function damBlocks(x: number, z: number, radius = 0): boolean {
  if (!nearDam(x, z)) return false;
  const { along, across } = gateCoordinates({ x, z });
  return Math.abs(across) <= GATE.halfSpan + radius && Math.abs(along - gateBow(across)) <= GATE.width + 3 + radius;
}

/** Raised lake bed for hulls and the waterline. The face is impassable on foot too. */
export function gateSurface(x: number, z: number): number {
  if (!nearDam(x, z)) return -Infinity;
  const { along, across } = gateCoordinates({ x, z });
  if (Math.abs(across) > GATE.halfSpan) return -Infinity;
  const offset = Math.abs(along - gateBow(across));
  const crown = 1.65 + .13 * Math.sin(.52 * across);
  return crown * (1 - offset / GATE.width);
}

// From the upstream beach, through the bush behind the point, to the sheltered cove.
export const GATE_START = { x: -30, z: 1114 };
export const GATE_END = { x: 108, z: 1127 };
export const GATE_CARRY: LakePortage = {
  id: 'the-gate', kind: 'portage', from: 'c-foot', to: 'c-braid-south',
  path: [GATE_START, { x: -10, z: 1127 }, { x: 12, z: 1134 }, { x: 42, z: 1133 },
    { x: 75, z: 1138 }, { x: 98, z: 1137 }, GATE_END],
};

export function gateLanding(reverse: boolean) {
  return trailLanding(GATE_CARRY, reverse);
}

export function trailLanding(link: LakePortage, reverse: boolean) {
  const path = link.path;
  const shore = reverse ? path[path.length - 1] : path[0];
  const inland = reverse ? path[path.length - 2] : path[1];
  const heading = Math.atan2(inland.x - shore.x, shore.z - inland.z);
  const approach = { x: shore.x - 24 * Math.sin(heading), z: shore.z + 24 * Math.cos(heading) };
  return { shore, heading, approach };
}

/** Centre and bearing of the yellow board, shared by art and collision. */
export function blazeFrame(link: LakePortage, reverse: boolean) {
  const { shore, heading } = trailLanding(link, reverse);
  const dx = Math.cos(heading), dz = Math.sin(heading);
  return { x: shore.x + dz * 4 + dx * 2.1, z: shore.z - dx * 4 + dz * 2.1, heading, dx, dz };
}

/** Signed metres beyond the dam, extending the ends into the banks. */
export function gateOffset(point: LakePoint): number {
  const { along, across } = gateCoordinates(point);
  return along - gateBow(Math.max(-GATE.halfSpan, Math.min(GATE.halfSpan, across)));
}

export function beforeGate(point: LakePoint): boolean {
  return Math.abs(gateCoordinates(point).across) < 260 && gateOffset(point) < 0;
}
