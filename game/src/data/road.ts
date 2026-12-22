/** Kettle Lake access road. Metres in the same frame as the lake drawing.
 * The wagon faces south toward the launch. The bridge is straight between
 * the two bends so the timber frame and walking surface share one profile. */
export const WAGON = { x: -360.8, z: 1201.6, halfWidth: 0.96, halfLength: 2.42 };
export const BRIDGE = { x: -362, north: 1068, south: 1160, halfWidth: 2.05, rise: 5.6, ramp: 28 };
export const ROAD = { start: 986, barrier: 1046, stop: 1204.15 };

export function roadCentre(z: number): number {
  if (z < BRIDGE.north) {
    const t = BRIDGE.north - z;
    return BRIDGE.x - 0.43 * t * Math.sin(0.042 * t);
  }
  if (z <= BRIDGE.south) return BRIDGE.x;
  const t = (z - BRIDGE.south) / (ROAD.stop - BRIDGE.south);
  return BRIDGE.x - 1.87 * Math.sin(Math.PI * t * 2) ** 3 + 0.56 * t;
}

export function roadRadius(z: number): number {
  return 2.05 + 1.54 * Math.max(0, Math.min(1, (z - 1194) * 0.14));
}

export function onRoad(x: number, z: number, room = 0): boolean {
  return (
    z >= ROAD.start &&
    z <= ROAD.stop + room &&
    Math.abs(x - BRIDGE.x) < 48 &&
    Math.abs(x - roadCentre(z)) < roadRadius(z) + room
  );
}

/** The rail caps meet at each post. A 36 m clear span leaves the
 * raised sail and mast room to pass even in bad weather. */
export function bridgeFloor(z: number): number {
  const fromEnd = Math.min(z - BRIDGE.north, BRIDGE.south - z);
  return 1.31 + BRIDGE.rise * Math.min(1, fromEnd / BRIDGE.ramp);
}

export function onBridge(x: number, z: number): boolean {
  return z >= BRIDGE.north && z <= BRIDGE.south && Math.abs(x - BRIDGE.x) <= BRIDGE.halfWidth;
}

/** Keep the two levels separate even when the ordinary cargo reach is
 * longer than the vertical distance between the keel and the deck. */
export function bridgeBetween(x: number, z: number, y: number, boat: { x: number; y: number; z: number }): boolean {
  return (onBridge(x, z) || onBridge(boat.x, boat.z)) && Math.abs(y - boat.y) > 2;
}

/** Walkers meet the wagon, bridge rails and the closed forestry gate. */
export function roadBlocked(x: number, z: number, radius: number): boolean {
  if (z < ROAD.barrier - 1 || z > ROAD.stop + 1 || Math.abs(x - BRIDGE.x) > 16) return false;
  if (Math.abs(z - WAGON.z) < WAGON.halfLength + radius && Math.abs(x - WAGON.x) < WAGON.halfWidth + radius)
    return true;
  if (Math.abs(z - ROAD.barrier) < 0.12 + radius && Math.abs(x - roadCentre(ROAD.barrier)) < 3 + radius) return true;
  return (
    z >= BRIDGE.north - radius && z <= BRIDGE.south + radius && Math.abs(Math.abs(x - BRIDGE.x) - 1.93) < 0.12 + radius
  );
}
