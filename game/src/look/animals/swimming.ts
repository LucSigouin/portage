/** Surface motion is local to the view. The clock still decides when each animal
 * appears and dives, but it cannot rewind one to its old track after a near miss. */
import { HULL_TIERS } from '../../data/canoe.ts';
import { BRIDGE, onBridge } from '../../data/road.ts';
import { terrainHeight, waterRoughnessAt, waveHeight } from '../../sim/index.ts';
import type { GameState } from '../../sim/index.ts';

type Course = { x: number; z: number; heading: number };
const clamp = (x: number, m: number) => Math.min(m, Math.max(-m, x));
const bearing = (dx: number, dz: number) => Math.atan2(dx, -dz);

function deep(x: number, z: number): boolean {
  if (onBridge(x, z) && Math.min(z - BRIDGE.north, BRIDGE.south - z) < BRIDGE.ramp) return false;
  return terrainHeight(x, z) < -0.31;
}

export class Swimmer {
  private last = -Infinity;
  private speed = 0;
  private escaping = 0;
  private dip = 0;
  private underUntil = -Infinity;
  private lastDip = -Infinity;
  x = 0;
  z = 0;
  heading = 0;
  surface = 0;

  /** A course supplies the start after a dive and a preferred bearing. Only
   * long excursions outside the home range bias the animal back toward it. */
  advance(state: GameState, time: number, course: Course, pace: number, range: number, family?: Swimmer[]): void {
    const dt = time - this.last;
    this.last = time;
    if (dt === 0) return;
    // A normal dive, night or long cull is a chance to re-enter at the
    // current course. A short browser stall must not rewind a near miss.
    if (dt < 0 || dt >= 10) {
      this.escaping = 0;
      this.dip = 0;
      this.underUntil = this.lastDip = -Infinity;
      this.x = course.x;
      this.z = course.z;
      this.heading = course.heading;
      this.speed = pace;
    } else {
      // Small substeps keep birds out of the shallows even during frame drops.
      const elapsed = Math.min(dt, 2);
      const steps = Math.ceil(elapsed * 12);
      for (let i = 0; i < steps; i++) this.stroke(state, elapsed / steps, course, pace, range, family);
    }
    this.surface = waveHeight(this.x, this.z, time, waterRoughnessAt(this.x, this.z, state.weather.stormLevel));
  }

  /** The put-in birds dive when a moving hull bears down on them. They
   * keep swimming beneath the waves, then rise where they actually are. */
  dive(state: GameState, time: number, ring?: (x: number, z: number) => void): number {
    const dt = Number.isFinite(this.lastDip) ? Math.min(.25, Math.max(0, time - this.lastDip)) : 0;
    this.lastDip = time;
    const boat = state.canoe;
    if (!boat.beached && !boat.portagedBy.length) {
      const dx = this.x - boat.position.x, dz = this.z - boat.position.z;
      const sin = Math.sin(boat.heading), cos = Math.cos(boat.heading);
      const across = Math.abs(dx * cos + dz * sin);
      const along = dx * sin - dz * cos;
      const { length, beam } = HULL_TIERS[boat.hullTier].dimensions;
      const closing = along * boat.speed > 0 ? Math.abs(boat.speed) : 0;
      const inPath = closing > .6 && across < beam / 2 + 1.4 && Math.abs(along) < length / 2 + closing * 1.45;
      const beneath = this.dip > 0 && across < beam / 2 + .7 && Math.abs(along) < length / 2 + .7;
      if (inPath || beneath) this.underUntil = time + 2.6;
    }
    const was = this.dip;
    this.dip = Math.min(1, Math.max(0, was + (time < this.underUntil ? dt / .56 : -dt / .85)));
    if ((was < .6) !== (this.dip < .6)) ring?.(this.x, this.z);
    return this.dip * this.dip * (3 - 2 * this.dip);
  }

  private stroke(state: GameState, dt: number, course: Course, pace: number, range: number, family?: Swimmer[]): void {
    const { x, z } = this;
    let aim = course.heading;
    let speed = pace;
    const home = Math.hypot(x - course.x, z - course.z);
    if ((!family || family[0] === this) && home > range) aim = bearing(course.x - x, course.z - z);
    if (family) {
      const parent = family[0];
      if (parent !== this) {
        const gap = Math.hypot(parent.x - x, parent.z - z);
        if (gap > range) {
          aim = bearing(parent.x - x, parent.z - z);
          speed = Math.min(1.45, pace + (gap - range) * 0.6);
        }
      }
      for (const other of family) {
        if (other === this || Math.hypot(x - other.x, z - other.z) >= 1.14) continue;
        aim = bearing(x - other.x, z - other.z);
        speed = 0.72;
      }
    }

    let urgent = false;
    for (const { mode, position: p } of state.players) {
      if (mode === 'canoe' || Math.hypot(x - p.x, z - p.z) >= 3.3) continue;
      aim = bearing(x - p.x, z - p.z);
      urgent = true;
      speed = 1.95;
    }
    const boat = state.canoe;
    const { length, beam } = HULL_TIERS[boat.hullTier].dimensions;
    // Project the actual bow (or the stern if backing) two strokes ahead.
    // Sidestep the track rather than trying to outrun the canoe along it.
    const dx = x - boat.position.x,
      dz = z - boat.position.z;
    const sin = Math.sin(boat.heading),
      cos = Math.cos(boat.heading);
    const across = dx * cos + dz * sin,
      along = dx * sin - dz * cos;
    const reach = length / 2 + (along * boat.speed > 0 ? Math.abs(boat.speed) * 2.05 : 0);
    if (Math.abs(along) < reach + 1.95 && Math.abs(across) < beam / 2 + 2.12) {
      // A swimmer may still be turning across the centreline. Keep
      // its chosen escape side rather than reversing at each wobble.
      if (!this.escaping || Math.abs(across) > beam * .5) this.escaping = Math.sign(across) || 1;
      aim = boat.heading + (this.escaping * Math.PI) / 2;
      urgent = true;
      speed = 2.16;
    } else this.escaping = 0;
    // Scan ahead for a water route around a point or a timber crib.
    const lead = 0.85 + speed * 0.68;
    if (!deep(x + Math.sin(aim) * lead, z - Math.cos(aim) * lead)) {
      for (const angle of [0.77, -0.77, 1.47, -1.47, 2.2, -2.2, Math.PI]) {
        if (!deep(x + Math.sin(aim + angle) * lead, z - Math.cos(aim + angle) * lead)) continue;
        aim += angle;
        break;
      }
    }
    const difference = aim - this.heading;
    const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
    this.heading += clamp(turn, dt * (urgent ? 4.1 : 1.45));
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt * (urgent ? 5.4 : 1.7)));
    const step = dt * this.speed * Math.max(0.16, Math.cos(turn));
    const nextX = x + step * Math.sin(this.heading),
      nextZ = z - step * Math.cos(this.heading);
    if (deep(nextX, nextZ)) {
      this.x = nextX;
      this.z = nextZ;
    }
  }
}
