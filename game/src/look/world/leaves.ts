/** The cuttings under the lodge and the loose birch leaves share the
 * moving brush used for the insects. No billboards or extra draw calls. */
import type { BufferAttribute } from 'three';
import type { GameState } from '../../sim/index.ts';
import { LODGE_DOOR, lodgeTwigs, waterRoughnessAt, waveHeight } from '../../sim/index.ts';
import { THIN } from '../b2/geo.js';
import { GU } from '../b2/palette.js';
import { nearGroundAt } from '../ground.ts';

type Point = { x: number; z: number };
type P = [number, number, number];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const GOLD = [0xf5be33, 0xf8d951, 0xe99e31, 0xd9912a];
const GREEN = [0xdde153, 0x98bd44, 0xb6d645, 0x64a13c];
const offset = (p: P, x: number, y: number, z: number): P => [p[0]+x, p[1]+y, p[2]+z];

/** 3 twigs of 16 leaves and 2 stems, or 26 loose leaves. */
export const LEAF_TRIANGLES = 3 * (16 * 8 + 2 * 6);
export class Leaves {
  private count = 0;
  private readonly position: BufferAttribute;
  private readonly info: BufferAttribute;
  private readonly colour: BufferAttribute;

  constructor(position: BufferAttribute, info: BufferAttribute, colour: BufferAttribute) {
    this.position = position;
    this.info = info;
    this.colour = colour;
  }

  private triangle(tint: number, a: P, b: P, c: P): void {
    const r = (tint >> 16) / 255, g = (tint >> 8 & 255) / 255, blue = (tint & 255) / 255;
    for (const p of [a,b,c]) {
      const n = this.count++;
      this.position.setXYZ(n, ...p);
      this.info.setXYZW(n, THIN, .17, 0, 0);
      this.colour.setXYZ(n, r, g, blue);
    }
  }

  /** A folded wash and two shadowed margins. */
  private leaf(p: P, a: number, pitch: number, length: number, tint: number): void {
    const c = Math.cos(a) * length, s = Math.sin(a) * length;
    const h = Math.sin(pitch) * length, f = Math.cos(pitch);
    const middle = offset(p, c * f * .4, h * .4 + .081 * length, s * f * .4);
    const tip = offset(p, c * f, h, s * f);
    for (const side of [-1,1]) {
      const rim = offset(middle, -.39 * s * side, -.085 * length, .39 * c * side);
      const outer = offset(rim, -.055 * s * side, -.01 * length, .055 * c * side);
      this.triangle(side < 0 ? tint : tint - 0x192114, p, rim, middle);
      this.triangle(tint, tip, rim, middle);
      this.triangle(0x5b4922, p, rim, outer);
      this.triangle(0x5b4922, rim, outer, tip);
    }
  }

  private stem(a: P, b: P): void {
    const ring = (p: P, i: number, r: number) => offset(p, 0, Math.sin(i * 2.0944) * r, Math.cos(i * 2.0944) * r);
    for (let i = 0; i < 3; i++) {
      const colour = i === 0 ? 0xe6b05a : 0x75452a;
      this.triangle(colour, ring(a,i,.035), ring(a,i+1,.035), ring(b,i,.021));
      this.triangle(colour, ring(b,i,.021), ring(a,i+1,.035), ring(b,i+1,.021));
    }
  }

  private lodge(state: GameState, still: boolean): void {
    const { x, z } = LODGE_DOOR;
    const ground = nearGroundAt(x, z);
    for (const { at, fresh, slot } of lodgeTwigs(state.time, state.lodgeAlarms)) {
      // Keep the same slots as the pile grows. The peeled butt sits in
      // the sticks while the green end leans out over the water.
      const side = slot === 1 ? 1 : -1;
      const base: P = [x + (slot - 1) * .36, ground + .14 + slot * .12, z + 1.16];
      const open = still ? 1 : clamp((state.time - at) * 2.4);
      const length = .36 + .64 * open;
      const join = offset(base, side * .49 * length, (.17 + .06 * slot) * length, -.46 * length);
      this.stem(base, join);
      this.stem(join, offset(join, side * .64 * length, .28 * length, -.17 * length));
      for (let i = 0; i < 16; i++) {
        const k = (i >> 2) * .31;
        const p = offset(join, side * .62 * k * length, .27 * k * length, -.17 * k * length);
        const tone = (i + slot) % 4;
        this.leaf(p, side * (1.18 + 1.67 * i), .14 + (i % 4) * .33,
          (.21 + .05 * Math.cos(i)) * length * Math.sqrt(fresh), fresh > .56 ? GREEN[tone] : GOLD[tone]);
      }
    }
  }

  /** Two overhanging crowns on the north shore of Birch Point. A long
   * downwind arc from each ends in the landing cove, then a quiet drift. */
  private birches(state: GameState, time: number, still: boolean): void {
    const boat = state.canoe;
    const moving = !boat.beached && !boat.portagedBy.length;
    const sx = Math.sin(boat.heading), sz = -Math.cos(boat.heading);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.39996, u = Math.sin(a), v = Math.cos(a);
      const t = (time / (24 + i % 6) + .618034 * i) % 1;
      if (still && t < .48) continue;
      const into = Math.min(1,t / .48);
      const gust = Math.sin(Math.PI * into);
      const float = clamp((t - .48) * 2);
      const startX = (i % 2 ? 212.3 : 218.2) + 2 * u;
      const radius = .21 + .79 * (i % 5) / 4;
      const targetX = 199.1 + radius * 7 * u, targetZ = 1165.3 + radius * 4.4 * v;
      let x = startX + (targetX - startX) * into + gust * Math.sin(a + t * 24) * 1.5 - 2.1 * float;
      let z = 1183.5 + (targetZ - 1183.5) * into + gust * Math.cos(a + t * 31) - 2 * float;
      if (moving && float > 0 && !still) {
        const dx = x - boat.position.x, dz = z - boat.position.z;
        const across = dx * sz - dz * sx, along = dx * sx + dz * sz;
        const wake = clamp(Math.abs(boat.speed) * .29) * clamp((along + 10) / 6) * clamp((4 - along) / 3);
        const spread = (1.1 + 1.5 * wake) * clamp((3 - Math.abs(across)) / 2)
          * clamp((along + 10) / 6) * clamp((4 - along) / 3) * Math.sign(across);
        x += sz * spread;
        z -= sx * spread;
      }
      const water = waveHeight(x,z,state.time,waterRoughnessAt(x,z,state.weather.stormLevel));
      const y = water + .036 + (1 - into) * (7.8 + v * .8) + gust * (.7 + .25 * Math.sin(a + t * 49));
      const size = (.18 + .037 * v) * Math.min(1, t * 16, (1 - t) * 15);
      this.leaf([x,y,z], a + t * 5 + gust * t * 10, .9 * gust * Math.sin(a + t * 87), size, GOLD[i % 4]);
    }
  }

  draw(start: number, centre: Point, state: GameState, time: number): number {
    this.count = start;
    const still = !GU.uBreeze.value;
    if (Math.hypot(centre.x - LODGE_DOOR.x, centre.z - LODGE_DOOR.z) < 46) this.lodge(state, still);
    else if (Math.hypot(centre.x - 205, centre.z - 1173) < 59) this.birches(state, still ? 0 : time, still);
    return this.count;
  }
}
