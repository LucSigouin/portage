import { MathUtils } from 'three';
import { nearGroundAt } from '../ground.ts';
import type { Placement } from '../scatter.ts';

type Foot = { x: number; z: number; radius: number; amount: number; sx: number; sz: number };
const feet = new Map<string, Foot>();
const tilts = new WeakMap<object, number>();

export function rootTilt(placement: object): number {
  return tilts.get(placement) ?? 0;
}

export function clearRockFeet(): void {
  feet.clear();
}

// Keep each trunk upright, bedding the downhill roots in the rendered
// triangle. Use one placement across all distances, preserving the
// original horizontal footprint and height of the gathering point.
export function plantOnRock(p: Placement): Placement {
  const stone = p.kind === 'boulder' && p.variant > 0;
  if (p.y < 3 || (!stone && p.kind !== 'spruce' && p.kind !== 'pine' && p.kind !== 'birch')) return p;
  const r = (stone ? .44 : .84) * p.scale;
  const dx = nearGroundAt(p.x + r, p.z) - nearGroundAt(p.x - r, p.z);
  const dz = nearGroundAt(p.x, p.z + r) - nearGroundAt(p.x, p.z - r);
  const slope = Math.hypot(dx, dz) / (2 * r);
  if (slope < .43) return p;
  const amount = MathUtils.smoothstep(slope, .43, .89);
  let y = nearGroundAt(p.x, p.z) - (stone ? r * Math.min(1.65, slope) * amount : (.063 + .105 * amount) * p.scale);
  // Store both components of the rise in one unused instance value.
  // Ten bits per axis leave ample precision for a metre of root.
  const pack = (d: number) => Math.round(512 + 128 * MathUtils.clamp(d / (2 * r), -3.99, 3.99));
  const rockSlope = stone ? 0 : pack(dx) * 1024 + pack(dz);
  // At a crease the tangent plane can clear a neighbouring
  // triangle. Bed the root tips on the lower side of that break.
  if (!stone) {
    const sx = Math.floor(rockSlope / 1024) - 512, sz = rockSlope % 1024 - 512;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * i / 5;
      const x = r * Math.cos(a), z = r * Math.sin(a);
      y = Math.min(y, nearGroundAt(p.x + x, p.z + z) - (x * sx + z * sz) / 128 - .05 * p.scale);
    }
  }
  const spread = (stone ? .82 : .91) * p.scale;
  const drift = (stone ? .26 : .041) * amount;
  feet.set(p.x + ',' + p.z, { x: p.x - dx * drift, z: p.z - dz * drift, radius: spread, amount, sx: dx / (2 * r), sz: dz / (2 * r) });
  const planted = { ...p, y: Math.min(p.y, y) };
  if (!stone) tilts.set(planted, rockSlope);
  return planted;
}

// Pool damp peat in the pocket beneath each trunk and embedded stone.
// The litter map already feathers its margins and follows the cliff.
export function stampRockFeet(pixels: Uint8Array, cx: number, cz: number, res: number, metre: number): void {
  for (const foot of feet.values()) {
    const a = (foot.x - cx) * metre + res / 2 - .5;
    const b = (foot.z - cz) * metre + res / 2 - .5;
    const r = foot.radius * metre;
    if (a + r < 0 || b + r < 0 || a - r >= res || b - r >= res) continue;
    for (let j = Math.max(0, Math.ceil(b - r)); j <= Math.min(res - 1, b + r); j++) {
      for (let i = Math.max(0, Math.ceil(a - r)); i <= Math.min(res - 1, a + r); i++) {
        // Include the rise across the patch so the wash does not
        // elongate down the slope at the foot of the rock.
        const x = i - a, z = j - b, y = x * foot.sx + z * foot.sz;
        const d = 1 - (x * x + y * y + z * z) / (r * r);
        if (d <= 0) continue;
        const at = 2 * (j * res + i);
        pixels[at] = Math.max(pixels[at], 255 * foot.amount * d);
      }
    }
  }
}
