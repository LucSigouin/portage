import {
  obstacles,
  banks,
  clamp01,
  eddy,
  logPosition,
  overhang,
  point,
  reaches,
  relative,
  timber,
  windGap,
} from '../data/river.ts';
import type { GameState } from './types.ts';
import { WEATHER } from '../data/weather.ts';

export function riverFlow(x: number, z: number, t: number, rain: boolean) {
  for (const r of reaches) {
    if (Math.abs(x - r.x) > 88 || Math.abs(z - r.z) > 88) continue;
    const { along, across } = relative(r, x, z);
    const weight = clamp01((32 - Math.abs(along)) / 8) * clamp01((r.rough ? 70 : 52) - Math.abs(across));
    if (!weight) continue;
    const speed = (r.rough ? 1.65 : 1.1) * (rain ? 1.28 : 1) * weight;
    // A seam of slack water alongside the bank. Even in rain a normal stroke can go upstream.
    const run = speed * clamp01((54 - Math.abs(across)) / 23 + 0.28);
    const push = speed * (r.rough ? 0.54 : 0.22) * Math.sin(along * 0.24 + t * 0.76);
    return {
      x: run * Math.cos(r.angle) + push * Math.sin(r.angle),
      z: -run * Math.sin(r.angle) + push * Math.cos(r.angle),
    };
  }
  const dx = x - eddy.x,
    dz = z - eddy.z;
  const spin = clamp01((21 - Math.hypot(dx, dz)) / 8) * 0.115;
  const gust = clamp01((55 - Math.hypot(x - windGap.x, z - windGap.z)) / 22) * (0.89 + 0.38 * Math.sin(t * 0.74));
  return { x: -dz * spin + Math.sin(windGap.angle) * gust, z: dx * spin + Math.cos(windGap.angle) * gust };
}

export const trunk = Array.from({ length: 10 }, (_, i) => ({ ...point(overhang, 0, 1 + i * 1.7), radius: 1 }));
export function riverBlocked(x: number, z: number, radius: number) {
  for (let i = 0; i < reaches.length; i++) {
    const r = reaches[i];
    if (Math.abs(x - r.x) > 85 || Math.abs(z - r.z) > 85) continue;
    for (const p of banks[i]) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (radius + p.radius) ** 2) return true;
  }
  for (const { r, parts } of obstacles)
    if (Math.abs(x - r.x) < 40 && Math.abs(z - r.z) < 40)
      for (const p of parts) if ((p.x - x) ** 2 + (p.z - z) ** 2 < (radius + p.radius) ** 2) return true;
  return (
    Math.abs(x - overhang.x) < 28 &&
    Math.abs(z - overhang.z) < 28 &&
    trunk.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (radius + p.radius) ** 2)
  );
}

// Sweep the hull centreline against the round rocks and the moving log.
// Strip inward motion and let the canoe slide along the tangent instead of beaching it.
export function riverVelocity(state: GameState, vx: number, vz: number, dt: number, length: number, beam: number) {
  const c = state.canoe,
    { x, z } = c.position;
  const flow = riverFlow(x, z, state.time, WEATHER[state.weather.kind].rain);
  vx += flow.x;
  vz += flow.z;
  const fx = Math.sin(c.heading),
    fz = -Math.cos(c.heading),
    half = (length - beam) * 0.5;
  let impact = 0,
    turn = 0;
  function deflect(p: { x: number; z: number }, radius: number) {
    const a = Math.max(-half, Math.min(half, (p.x - x) * fx + (p.z - z) * fz));
    const dx = x + a * fx - p.x,
      dz = z + a * fz - p.z;
    const contact = radius + beam * 0.5;
    if (dx * dx + dz * dz > (contact + 0.4) ** 2) return;
    const d = Math.hypot(dx, dz) || 0.001,
      nx = dx / d,
      nz = dz / d;
    const inward = -vx * nx - vz * nz;
    if (inward * dt < d - contact) return;
    const push = inward + Math.min(1.6, Math.max(0, (contact - d) / dt));
    vx += push * nx;
    vz += push * nz;
    if (inward > impact) {
      impact = inward;
      turn = nx * fz - nz * fx > 0 ? -1 : 1;
    }
  }
  for (let i = 0; i < reaches.length; i++) {
    const r = reaches[i];
    if (Math.abs(x - r.x) > 85 || Math.abs(z - r.z) > 85) continue;
    for (const p of banks[i]) deflect(p, p.radius);
  }
  for (const { r, parts } of obstacles)
    if (Math.abs(x - r.x) < 40 && Math.abs(z - r.z) < 40) for (const p of parts) deflect(p, p.radius);
  if (Math.abs(x - overhang.x) < 28 && Math.abs(z - overhang.z) < 28) for (const p of trunk) deflect(p, p.radius);
  if (Math.abs(x - timber.x) < 33 && Math.abs(z - timber.z) < 33) {
    const log = logPosition(state.time);
    for (let j = -3; j <= 3; j++) deflect({ x: log.x + j, z: log.z }, 0.55);
  }
  if (impact > 1.65 && Math.abs(c.speed) > 1.45) {
    c.speed *= 0.32;
    c.heading = Math.atan2(Math.sin(c.heading + turn * 0.18), Math.cos(c.heading + turn * 0.18));
    c.waterLevel += Math.min(4, Math.max(0, 88 - c.waterLevel));
  }
  return { x: vx, z: vz };
}
