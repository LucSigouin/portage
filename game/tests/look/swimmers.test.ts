import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { poseBeaver, poseOtter } from '../../src/look/animals/beasts.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

// Replay joint matrices on the actual painted vertices. A pivot can be
// above the rock even while the rotated claws are buried in it.
function swimmer(name: 'beaver' | 'otter') {
  const model = illustratedModel(name)!;
  const skin = model.skin!;
  const pose = new Pose(model);
  const turns = model.partNames.map(() => new Matrix4());
  const rows = new Float32Array(turns.length * 16);
  const point = new Vector3(), other = new Vector3();
  const paws = model.partNames.flatMap((part, i) => part.startsWith('paw') ? [i] : []);
  expect(paws).toHaveLength(4);
  return (time: number, walking = false) => {
    const step = Math.sin(time * 14);
    const animate = name === 'beaver' ? poseBeaver : poseOtter;
    animate(pose, { ...act(), t: time, lift: walking ? 1 : 0, gait: 1 });
    const at = placement();
    if (walking) {
      at.y = .164 + .019 * step * step;
      at.pitch = .038 * Math.cos(time * 28);
      at.roll = .064 * step;
    }
    writePose(pose, at, rows, 0, turns);
    const lowest = paws.map(() => Infinity);
    let high = -Infinity, low = Infinity;
    for (let i = 0; i < model.vertices * 3; i += 3) {
      const a = skin[i], b = skin[i + 1], weight = skin[i + 2];
      point.fromArray(model.position, i).applyMatrix4(turns[a]);
      if (weight) point.lerp(other.fromArray(model.position, i).applyMatrix4(turns[b]), weight);
      low = Math.min(low, point.y);
      const paw = paws.indexOf(weight > .5 ? b : a);
      if (paw < 0) continue;
      lowest[paw] = Math.min(lowest[paw], point.y);
      high = Math.max(high, point.y);
    }
    return { lowest, low, high };
  };
}

describe('painted swimmers', () => {
  it('plants two paws at a time along a level lodge path', () => {
    const stride = swimmer('beaver');
    const lifted = new Set<number>();
    for (let i = 0; i < 64; i++) {
      const { lowest, low } = stride(2 * Math.PI * i / (64 * 14), true);
      expect(low).toBeGreaterThan(-.002);
      expect(lowest.filter(y => Math.abs(y) < .003).length).toBeGreaterThanOrEqual(2);
      lowest.forEach((y, j) => { if (y > .035) lifted.add(j); });
    }
    expect(lifted.size).toBe(4);
  });

  it.each(['beaver', 'otter'] as const)('keeps the %s paws below the swimming line on the power and return strokes', name => {
    const swim = swimmer(name);
    const water = name === 'beaver' ? 0 : .16;
    for (let i = 0; i < 160; i++) {
      const { high: highest, lowest } = swim(i * .071);
      expect(highest).toBeLessThan(water);
      expect(Math.min(...lowest)).toBeGreaterThan(water - .245);
    }
  });
});
