import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createGame, waterRoughnessAt, waveHeight } from '../../src/sim/index.ts';
import { poseLoon } from '../../src/look/animals/birds.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';

describe('loon chick', () => {
  it('paddles opposite feet below the surface and keeps the toes on their own side', () => {
    const model = illustratedModel('loonChick')!;
    const pose = new Pose(model);
    const joints = model.partNames.map(() => new Matrix4());
    const rows = new Float32Array(16 * joints.length);
    const feet = ['L', 'R'].map(name => pose.index('foot' + name));
    const p = new Vector3();
    const separation: number[] = [];
    for (let frame = 0; frame < 48; frame++) {
      poseLoon(pose, { ...act(), t: frame / 40, gait: 1 });
      writePose(pose, placement(), rows, 0, joints);
      const heels = feet.map((joint, side) => {
        let edge = Infinity, top = -Infinity, count = 0;
        for (let v = 0; v < model.vertices; v++) {
          if (model.part[v] !== joint) continue;
          p.fromArray(model.position, 3 * v).applyMatrix4(joints[joint]);
          top = Math.max(top, p.y);
          edge = Math.min(edge, side ? p.x : -p.x);
          count++;
        }
        expect(count).toBeGreaterThan(0);
        expect(top).toBeLessThan(-.01);
        expect(edge).toBeGreaterThan(0);
        return p.fromArray(model.pivots, 3 * joint).applyMatrix4(joints[joint]).z;
      });
      separation.push(heels[0] - heels[1]);
    }
    expect(Math.min(...separation)).toBeLessThan(-.04);
    expect(Math.max(...separation)).toBeGreaterThan(.04);
  });

  it('stays on the local wave through a parent stretch and goes below it in a dive', () => {
    const state = createGame(3);
    const family = populate();
    const chick = family.find(a => a.model === 'loonChick')!;
    const adult = family.find(a => a.id === chick.id.replace('.chick', '.a'))!;
    let stretched = false, diving = false;
    for (let frame = 0; frame < 2400 && !(stretched && diving); frame++) {
      const time = frame * .25;
      state.time = time;
      if (!chick.update({ state, time, people: [], hour: 9 })) continue;
      const { x, y, z } = chick.at;
      const level = waveHeight(x, z, time, waterRoughnessAt(x, z, state.weather.stormLevel));
      if (adult.act.feed > .6) {
        diving = true;
        expect(chick.act.feed).toEqual(adult.act.feed);
        expect(y).toBeLessThan(level - .2);
      }
      if (adult.act.lift > .7) {
        stretched = true;
        expect(y).toBeLessThan(level);
        expect(y).toBeGreaterThan(level - .02);
      }
    }
    expect(stretched && diving).toBe(true);
  });
});
