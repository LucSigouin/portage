/** Sight lines through Pointer Landing's open shed, in the artist's frame.
 * Each wall travels with its windows, fittings and tools. Dropping a whole
 * section keeps the ink on its ends instead of cutting tunnels in the boards. */
import { MathUtils, Matrix4, Vector3, Vector4 } from 'three';

const { smoothstep } = MathUtils;
const high = 4.4;
// Clip below the floor so the boots of the pike poles and the bottom
// rails of the open doors go with the wall they belong to.
const low = -.22;

// Signed clearance of a sight segment from a box centred on the origin.
// Test the three face normals and the normal to the line in each plane.
// A small positive gap lets the roof recede smoothly around the shoulders.
function gap(x: number, y: number, z: number, dx: number, dy: number, dz: number, w: number, h: number, d: number): number {
  const ax = Math.abs(dx), ay = Math.abs(dy), az = Math.abs(dz);
  return Math.max(
    Math.abs(x + dx / 2) - w - ax / 2,
    Math.abs(y + dy / 2) - h - ay / 2,
    Math.abs(z + dz / 2) - d - az / 2,
    (Math.abs(x * dy - y * dx) - w * ay - h * ax) / Math.max(.001, Math.hypot(dx, dy)),
    (Math.abs(x * dz - z * dx) - w * az - d * ax) / Math.max(.001, Math.hypot(dx, dz)),
    (Math.abs(y * dz - z * dy) - h * az - d * ay) / Math.max(.001, Math.hypot(dy, dz)),
  );
}

// Two tin slopes and the gable ends in depot.js. Keep the space under
// the ridge clear when the camera is looking in through the doors.
const pitch = Math.atan2(1.269, 1.9);
const cos = Math.cos(pitch), sin = Math.sin(pitch);
const halfRun = (1.9 + .361) / (2 * cos);
function roofGap(at: Vector3, dx: number, dy: number, dz: number): number {
  const y = at.y - 3.87, z = at.z + .59;
  let closest = Infinity;
  for (let s = -1; s <= 1; s += 2) {
    closest = Math.min(closest,
      gap(s * at.x * cos - y * sin - halfRun, s * at.x * sin + y * cos - .04, z,
        s * dx * cos - dy * sin, s * dx * sin + dy * cos, dz, halfRun + .09, .19, 2.76),
      gap(at.x, at.y - 3.15, z - s * 2.3, dx, dy, dz, 1.8, .72, .21),
    );
  }
  return closest;
}

export class Depot {
  private readonly inverse: Matrix4;
  private readonly eye = new Vector3();
  private readonly at = new Vector3();
  readonly nail: Vector3;

  constructor(frame: Matrix4) {
    this.inverse = frame.clone().invert();
    this.nail = new Vector3(-1.53, 2.02, .35).applyMatrix4(frame);
  }

  /** Wall heights in artist order, left, right, shelves, double doors.
   * Test the projected eye-to-walker segment against each wall on both
   * ground axes and the normal to the segment, with room for shoulders. */
  section(walker: Vector4, camera: Vector3, walls: Vector4, fittings: Vector4, work: number): void {
    walls.set(high, high, high, high);
    fittings.set(high, high, high, fittings.w);
    if (walker.w <= 0 || Math.hypot(walker.x - this.nail.x, walker.z - this.nail.z) > walker.w + 10) return;
    const eye = this.eye.copy(camera).applyMatrix4(this.inverse);
    const at = this.at.set(walker.x, walker.y, walker.z).applyMatrix4(this.inverse);
    const dx = eye.x - at.x, dz = eye.z - at.z;
    const len = Math.max(.001, Math.hypot(dx, dz));
    const nx = dz / len, nz = -dx / len;
    const room = .43 + work;
    const fade = 1 - smoothstep(walker.w, 21, 24);
    const outside = Math.max(Math.abs(at.x) - 1.9, Math.abs(at.z + .59) - 2.3);
    const inside = 1 - smoothstep(outside - work, -.42, 0);
    // Outside, a wall behind the walker can be close enough to search.
    // Start the wall test just in front of them along the sight line.
    const skip = (1 - inside) * .85 / Math.max(2, len);
    const cover = (x: number, z: number, w: number, d: number) => {
      const clearance = Math.max(
        Math.abs(x - (eye.x + at.x + dx * skip) / 2) - w - Math.abs(dx) * (1 - skip) / 2,
        Math.abs(z - (eye.z + at.z + dz * skip) / 2) - d - Math.abs(dz) * (1 - skip) / 2,
        Math.abs(nx * (x - at.x) + nz * (z - at.z)) - w * Math.abs(nx) - d * Math.abs(nz),
      );
      return 1 - smoothstep(clearance, room, room + .87);
    };
    const ceiling = (amount: number) => high - (high - low) * amount * fade;
    // Looking through the open doorway at shoulder height needs no cut.
    const t = MathUtils.clamp((1.79 - at.z) * dz / Math.max(.04, dz * dz), 0, 1);
    const through = (1 - smoothstep(Math.abs(at.x + dx * t) + work, .5, 1.02))
      * (1 - smoothstep(at.y + (eye.y - at.y) * t, 1.53, 1.97));
    const front = cover(0, 1.88, 2.45, .27) * (1 - through);
    walls.set(
      ceiling(cover(-1.89, -.59, .13, 2.33)),
      ceiling(cover(1.89, -.59, .13, 2.33)),
      ceiling(cover(0, -2.67, 1.96, .29)),
      ceiling(front),
    );
    // Tighten the margin when the whole sight line clears the eaves.
    // Sweep at a constant rate here so a grazing orbit doesn't jump
    // through the middle of the roof. Both ends are beyond the trim.
    const beyond = Math.max(
      Math.abs(at.x + dx / 2) - Math.abs(dx) / 2 - 2.4,
      Math.abs(at.z + .59 + dz / 2) - Math.abs(dz) / 2 - 2.76,
      2.24 - Math.max(at.y, eye.y),
    );
    const roof = 1 - Math.max(
      smoothstep(roofGap(at, dx, eye.y - at.y, dz) - work, 0, .5),
      MathUtils.clamp((beyond - work + .21) / .44, 0, 1),
    );
    // Only an interior cutaway should take the roof with a wall.
    const wallCut = Math.min(walls.x, walls.y, walls.z, walls.w);
    fittings.x = Math.min(ceiling(roof), MathUtils.lerp(high, wallCut, inside));
    // Looking in from behind the board should never put it over the walker.
    // Facing it from inside, keep the bar in plain view until collected.
    fittings.y = ceiling(cover(-1.64, .35, .15, .32) * (1 - smoothstep(eye.x, -1.6, -1.1)));
    fittings.z = ceiling(cover(1.82, 3.14, .49, .45));
  }
}
