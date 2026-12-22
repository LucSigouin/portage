import { ISLANDS_BY_ID, spotPosition } from '../data/world.ts';

/** The shallow water held above the lake at Trout Dam. In the dam's own
 * frame, following the two banks from the lodge through the narrow run to
 * the spill. The drawing and the paddler use exactly the same shoreline. */
const marsh = ISLANDS_BY_ID.heron_marsh;
const dam = marsh.landmarks.find(l => l.kind === 'beaver_dam')!;
const centre = spotPosition(marsh, dam.spot);
const turn = -(marsh.rotation + dam.bearing);
const cos = Math.cos(turn), sin = Math.sin(turn);
const banks = [
  [-26, 7.1, 7.2], [-25.4, 5.6, 9.6], [-24, 4.9, 10.8], [-22, 2.9, 11.2],
  [-20, 2.1, 13.2], [-18.5, 2.5, 12.7], [-17, 2.9, 12.8], [-15.5, 3.9, 10.4],
  [-14.5, 3.7, 7.6], [-13, 3.4, 6.7], [-11, 2.1, 4.2], [-10, 1.5, 3.35],
  [-9, 1.25, 3.2], [-8, .5, 4.45], [-7, -4.6, 4.7], [-6, -6.1, 4.4],
  [-4, -7, 3.6], [-3, -8.6, 4.1], [-1, -9.5, 3.4], [1.5, -8.8, 3.5],
  [3, -7.3, 5.25], [4.5, -7.7, 6.4], [6, -6.6, 6.8], [7, -5.1, 4.9],
  [7.8, -2.6, 3.9], [8.5, -1.2, 1], [9, -.4, -.3],
];
const STEP = .5;
const start = banks[0][0];
export const TROUT_POND = Array.from({ length: 1 + (banks[banks.length - 1][0] - start) / STEP }, (_, i) => {
  const x = start + i * STEP;
  const j = Math.max(1, banks.findIndex(row => row[0] >= x));
  const a = banks[j - 1], b = banks[j];
  const t = (x - a[0]) / (b[0] - a[0]);
  const fray = i && j !== banks.length - 1 ? .22 : 0;
  return {
    x,
    back: a[1] + (b[1] - a[1]) * t + fray * Math.sin(i * 2.3),
    front: a[2] + (b[2] - a[2]) * t + fray * Math.cos(i * 1.72),
  };
});

/** Boot-deep, so crossing it on foot is fine. Keep fire pits on the bank. */
export function inTroutPond(x: number, z: number, radius = 0): boolean {
  const dx = x - centre.x, dz = z - centre.z;
  if (Math.abs(dx) > 30 + radius || Math.abs(dz) > 30 + radius) return false;
  const u = dx * cos - dz * sin, v = dz * cos + dx * sin;
  const along = (u - start) / STEP, last = TROUT_POND.length - 1;
  if (along >= 0 && along <= last) {
    const i = Math.min(last - 1, Math.floor(along)), t = along - i;
    const a = TROUT_POND[i], b = TROUT_POND[i + 1];
    if (a.back + t * (b.back - a.back) <= v && v <= a.front + t * (b.front - a.front)) return true;
  }
  if (!radius) return false;
  // A narrow finger of the stream can slip between the eight ground
  // probes around a stove. Test its full footprint against the two banks.
  const touches = (x: number, z: number, dx: number, dz: number) => {
    const t = Math.min(1, Math.max(0, ((u - x) * dx + (v - z) * dz) / (dx * dx + dz * dz)));
    return (x + t * dx - u) ** 2 + (z + t * dz - v) ** 2 <= radius ** 2;
  };
  for (let i = Math.max(0, Math.floor(along - radius / STEP)); i < last && i <= along + radius / STEP; i++) {
    const a = TROUT_POND[i], b = TROUT_POND[i + 1];
    if (touches(a.x, a.back, STEP, b.back - a.back) || touches(a.x, a.front, STEP, b.front - a.front)) return true;
  }
  return [TROUT_POND[0], TROUT_POND[last]].some(a => touches(a.x, a.back, 0, a.front - a.back));
}
