import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/data/index.ts';
import { poseBeaver } from '../../src/look/animals/beasts.ts';
import { populate } from '../../src/look/animals/habits.ts';
import { illustratedModel } from '../../src/look/animals/illustrated.ts';
import { act, placement, Pose, writePose } from '../../src/look/animals/rig.ts';
import { createGame, waterRoughnessAt, waveHeight } from '../../src/sim/index.ts';
import { lodgeRun, SLAP_SECONDS } from '../../src/sim/lodge.ts';

describe('the beaver on its lodge run', () => {
  const model = illustratedModel('beaver')!;
  const pose = new Pose(model);
  const turns = model.partNames.map(() => new Matrix4());
  const rows = new Float32Array(turns.length * 16);
  const tail = pose.index('tail');
  const point = new Vector3();

  function blade() {
    let low = Infinity, high = -Infinity;
    for (let i = 0; i < model.vertices; i++) {
      if (model.part[i] !== tail) continue;
      point.fromArray(model.position, i * 3).applyMatrix4(turns[tail]);
      low = Math.min(low, point.y);
      high = Math.max(high, point.y);
    }
    expect(low).toBeLessThan(high);
    return { low, high };
  }

  it('sets all four soles down when the walk stops at any stride phase', () => {
    const at = { ...placement(), y: .164 };
    const skin = model.skin!;
    const paws = model.partNames.flatMap((name, i) => name.startsWith('paw') ? [i] : []);
    expect(paws).toHaveLength(4);
    for (let i = 0; i < 8; i++) {
      poseBeaver(pose, { ...act(), t: i * Math.PI / 56 });
      writePose(pose, at, rows, 0, turns);
      const soles = paws.map(() => Infinity);
      for (let j = 0; j < model.vertices * 3; j += 3) {
        const joint = skin[j];
        const paw = paws.indexOf(joint);
        if (paw < 0) continue;
        point.fromArray(model.position, j).applyMatrix4(turns[joint]);
        soles[paw] = Math.min(soles[paw], point.y);
      }
      for (const y of soles) expect(Math.abs(y)).toBeLessThan(.003);
    }
  });

  it('rests the paddle beside the soles and keeps it down through a full stride', () => {
    const at = placement();
    at.y = .164;
    poseBeaver(pose, act());
    writePose(pose, at, rows, 0, turns);
    expect(Math.abs(blade().low)).toBeLessThan(.003);
    for (let i = 0; i < 64; i++) {
      const phase = 2 * Math.PI * i / 64;
      poseBeaver(pose, { ...act(), t: phase / 14, gait: 1, lift: 1 });
      at.y = .164 + .019 * Math.sin(phase) ** 2;
      at.pitch = .038 * Math.cos(2 * phase);
      at.roll = .064 * Math.sin(phase);
      writePose(pose, at, rows, 0, turns);
      const { low } = blade();
      expect(low).toBeGreaterThan(-.002);
      expect(low).toBeLessThan(.013);
    }
  });

  it('holds a planted hind paw in place as the body advances along the straight trail', () => {
    const paw = pose.index('pawhind1');
    const dawn = 4 * TUNING.time.hourSeconds;
    const centre = Math.round(14 * (dawn + 40) / (2 * Math.PI)) * 2 * Math.PI / 14;
    const samples = [];
    for (let i = -12; i <= 12; i++) {
      const t = centre + i / 140;
      const { z, heading } = lodgeRun(t)!;
      poseBeaver(pose, { ...act(), t, gait: 1, lift: 1 });
      const at = { ...placement(), z, heading, pitch: .038 * Math.cos(t * 28), roll: .064 * Math.sin(t * 14) };
      writePose(pose, at, rows, 0, turns);
      samples.push(point.fromArray(model.pivots, paw * 3).applyMatrix4(turns[paw]).z);
    }
    expect(Math.max(...samples) - Math.min(...samples)).toBeLessThan(.018);
  });

  it('keeps the trailing switch afloat and clear of the flank while the head turns', () => {
    const branch = pose.index('branch');
    const at = placement();
    let left = Infinity, right = -Infinity;
    for (let i = 0; i < 128; i++) {
      poseBeaver(pose, { ...act(), t: i / 12, gait: 1, extra: 1 });
      writePose(pose, at, rows, 0, turns);
      // Centre of the last fork and the crook beside the shoulder.
      point.set(.349, .04, .372).applyMatrix4(turns[branch]);
      expect(Math.abs(point.y)).toBeLessThan(.01);
      point.set(.278, .037, -.058).applyMatrix4(turns[branch]);
      expect(point.x).toBeGreaterThan(.22);
      point.fromArray(model.pivots, 3 * branch).applyMatrix4(turns[branch]);
      left = Math.min(left, point.x);
      right = Math.max(right, point.x);
    }
    expect(right - left).toBeGreaterThan(.08);
  });

  it('holds the bark between the incisors and the lower jaw through a turn', () => {
    const head = pose.index('head'), jaw = pose.index('jaw'), branch = pose.index('branch');
    const centre = new Vector3();
    const at = placement();
    for (let i = 0; i < 16; i++) {
      poseBeaver(pose, { ...act(), t: i * .5, gait: 1, extra: 1 });
      writePose(pose, at, rows, 0, turns);
      centre.fromArray(model.pivots, 3 * branch).applyMatrix4(turns[branch]);
      // Measure the actual ring of bark and the closest painted vertices
      // on both jaws. A little overlap keeps daylight out of the bite.
      let bark = Infinity, upper = Infinity, lower = Infinity;
      for (let j = 0; j < model.vertices; j++) {
        const part = model.part[j];
        if (part !== head && part !== jaw && part !== branch) continue;
        point.fromArray(model.position, j * 3).applyMatrix4(turns[part]);
        const distance = point.distanceTo(centre);
        if (part === branch) bark = Math.min(bark, distance);
        if (part === head) upper = Math.min(upper, distance);
        if (part === jaw) lower = Math.min(lower, distance);
      }
      expect(bark).toBeCloseTo(.011, 3);
      for (const distance of [upper, lower]) {
        expect(distance).toBeLessThan(bark);
        expect(distance).toBeGreaterThan(bark - .003);
      }
    }
  });

  it('only breaks the water with the blade during the alarm, then dives nose first', () => {
    const state = createGame(3);
    const beaver = populate().find(a => a.id === 'beaver.heron_marsh')!;
    const start = 4 * TUNING.time.hourSeconds + 13;
    state.lodgeAlarms = [start];
    function frame(progress: number) {
      const time = start + SLAP_SECONDS * progress;
      state.time = time;
      expect(beaver.update({ state, time, hour: time / TUNING.time.hourSeconds, people: [] })).toBe(true);
      poseBeaver(pose, beaver.act);
      writePose(pose, beaver.at, rows, 0, turns);
      const { x, z } = beaver.at;
      const surface = waveHeight(x, z, time, waterRoughnessAt(x, z, state.weather.stormLevel));
      return { high: blade().high - surface };
    }
    for (let i = -30; i <= 0; i++) expect(frame(i / 10).high).toBeLessThan(.01);
    expect(frame(.36).high).toBeGreaterThan(.23);
    expect(beaver.at.pitch).toBeLessThan(0);
    expect(frame(.68).high).toBeLessThan(.02);
    expect(frame(.98).high).toBeLessThan(-.1);
  });
});
