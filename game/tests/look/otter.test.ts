import { Matrix4, Vector3 } from 'three';
import { PAINTED } from '../../src/look/animals/sculpt.ts';
import { expect, it } from 'vitest';
import { poseOtter } from '../../src/look/animals/beasts.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose, type Act, type Placement } from '../../src/look/animals/rig.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { createGame } from '../../src/sim/index.ts';

const otter = illustratedModel('otter')!;
const pose = new Pose(otter);
const turns = otter.partNames.map(() => new Matrix4());
const rows = new Float32Array(turns.length * 16);
function contacts(action: Act, at: Placement = placement(), onBank = false) {
  poseOtter(pose, action);
  writePose(pose, at, rows, 0, turns);
  const skin = otter.skin!;
  const point = new Vector3(),
    other = new Vector3();
  const gap: Record<string, number> = {};
  for (let i = 0; i < otter.vertices * 3; i += 3) {
    const a = skin[i],
      b = skin[i + 1],
      weight = skin[i + 2];
    const part = otter.partNames[weight > 0.5 ? b : a];
    if (!part.startsWith('paw')) continue;
    point.fromArray(otter.position, i).applyMatrix4(turns[a]);
    if (weight) point.lerp(other.fromArray(otter.position, i).applyMatrix4(turns[b]), weight);
    const height = point.y - (onBank ? nearGroundAt(point.x, point.z) : 0);
    gap[part] = Math.min(gap[part] ?? Infinity, height);
  }
  return gap;
}
const paws = ['pawlegFR', 'pawlegFL', 'pawlegRR', 'pawlegRL'];
it('plants all four otter paws on a level bank', () => {
  const gap = contacts(act());
  for (const paw of paws) expect(Math.abs(gap[paw])).toBeLessThan(0.002);
});

it('keeps front and back webs against the rock through a doze and stretch', () => {
  const state = createGame(3);
  const family = populate().filter((ot) => ot.kind === 'otter' && !ot.sign);
  const resting = new Set();
  for (const ot of family) {
    for (let i = 0; i < 24; i++) {
      state.time = 758 + i * 0.39;
      if (!ot.update({ state, time: state.time, hour: 12, people: [] }) || !ot.act.extra) break;
      resting.add(ot.id);
      const gap = contacts(ot.act, ot.at, true);
      for (const paw of paws) expect(Math.abs(gap[paw]), ot.id + ' ' + paw).toBeLessThan(0.016);
    }
  }
  expect(resting.size).toBe(6);
});

it('closes the lids on the bank and reopens them on lifting its head', () => {
  const open = act();
  const sleep = { ...open, extra: 1 };
  const lids = (action: Act) => {
    poseOtter(pose, action);
    writePose(pose, placement(), rows, 0, turns);
    const inverse = turns[pose.index('head')].clone().invert();
    const upper = pose.index('upperLid');
    const lower = pose.index('lowerLid');
    const point = new Vector3(),
      other = new Vector3();
    const skin = otter.skin!;
    let min = Infinity,
      max = -Infinity;
    for (let i = 0; i < otter.vertices * 3; i += 3) {
      if (skin[i] !== lower || skin[i + 1] !== upper) continue;
      point.fromArray(otter.position, i).applyMatrix4(turns[lower]);
      point.lerp(other.fromArray(otter.position, i).applyMatrix4(turns[upper]), skin[i + 2]).applyMatrix4(inverse);
      const height = 0.86 * point.y + 0.51 * point.z;
      min = Math.min(min, height);
      max = Math.max(max, height);
    }
    return max - min;
  };
  const awake = lids(open);
  expect(awake).toBeGreaterThan(0.03);
  expect(lids(sleep)).toBeLessThan(0.15 * awake);
  expect(lids({ ...sleep, lift: 1 })).toBeCloseTo(awake, 5);
});

it('stitches the whole coat from neck to all four webbed feet without boundary edges', () => {
  const edges = new Map<string, number>();
  const key = (i: number) => {
    const p = i * 3;
    // A positional weld with different skin weights still opens in motion.
    return [...otter.position.slice(p, p + 3), ...otter.skin!.slice(p, p + 3)].join(',');
  };
  for (let i = 0; i < otter.vertices; i += 3) {
    if (otter.partNames[otter.part[i]] !== 'front' || otter.info[i * 4 + 2] !== PAINTED.OTTER_COAT) continue;
    const v = [key(i), key(i + 1), key(i + 2)];
    for (let j = 0; j < 3; j++) {
      const a = v[j],
        b = v[(j + 1) % 3];
      const edge = a + '>' + b;
      edges.set(edge, (edges.get(edge) ?? 0) + 1);
    }
  }
  expect(edges.size).toBeGreaterThan(1000);
  let open = 0;
  for (const [edge, count] of edges) {
    const [a, b] = edge.split('>');
    if (count !== 1 || edges.get(b + '>' + a) !== 1) open++;
  }
  expect(open).toBe(0);
});

it('sets a sleeping cheek against the forepaw, then lifts it to look', () => {
  const skin = otter.skin!;
  function gap(lift: number) {
    poseOtter(pose, { ...act(), extra: 1, lift });
    writePose(pose, placement(), rows, 0, turns);
    const paw: Vector3[] = [],
      cheek: Vector3[] = [];
    for (let i = 0; i < otter.vertices * 3; i += 3) {
      const a = skin[i],
        b = skin[i + 1],
        weight = skin[i + 2];
      const part = otter.partNames[weight > 0.5 ? b : a];
      const point = new Vector3().fromArray(otter.position, i);
      const face =
        part === 'head' && point.y < 0.32 && point.z < -0.33 && otter.info[(i / 3) * 4 + 2] === PAINTED.OTTER_COAT;
      if (!part.startsWith('pawlegF') && !face) continue;
      point.applyMatrix4(turns[a]);
      if (weight) point.lerp(new Vector3().fromArray(otter.position, i).applyMatrix4(turns[b]), weight);
      (face ? cheek : paw).push(point);
    }
    let closest = Infinity;
    for (const p of paw) for (const q of cheek) closest = Math.min(closest, p.distanceTo(q));
    return closest;
  }
  expect(gap(0)).toBeLessThan(0.012);
  expect(gap(0.44)).toBeGreaterThan(0.04);
});
