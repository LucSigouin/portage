import { describe, it, expect } from 'vitest';
import { populate } from '../../src/look/animals/habits.ts';
import type { World } from '../../src/look/animals/habits.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { bodyBlocked } from '../../src/sim/solids.ts';
import { newGame } from '../support.ts';

const foragers = () => populate().filter(a => a.kind === 'squirrel' || a.kind === 'hare');

describe('squirrels and snowshoe hares on the trail', () => {
  it('bends through clear ground and visits several feeding spots, on a clock shared by the crew', () => {
    const state = newGame(3);
    const world: World = { state, time: state.time, hour: 11, people: [] };
    const peers = foragers();
    for (const a of foragers()) {
      const b = peers.find(b => b.id === a.id)!;
      const stops = new Set<string>();
      let fastest = 0;
      for (let n = 0; n < 1200; n++) {
        const { x, z } = a.at;
        world.time = state.time + n / 10;
        if (!a.update(world)) throw Error('Missing ' + a.id);
        if (bodyBlocked(a.at.x, a.at.z, .16) || nearGroundAt(a.at.x, a.at.z) <= .13) throw Error('Unsafe run ' + a.id);
        if (n) fastest = Math.max(fastest, Math.hypot(a.at.x - x, a.at.z - z) * 10);
        if (!a.act.gait) stops.add(Math.round(a.at.x * 2) + ',' + Math.round(a.at.z * 2));
        if (n % 137 === 0) {
          b.update(world);
          expect(b.at).toEqual(a.at);
          expect(b.act).toEqual(a.act);
        }
      }
      expect(fastest, a.id).toBeLessThan(8);
      expect(stops.size, a.id).toBeGreaterThan(4);
    }
  });

  it('respects a walker who stays at a feeding spot beyond the trail', () => {
    const state = newGame(3);
    const a = foragers().find(a => a.id === 'squirrel.home_knoll')!;
    let alarms = 0;
    const world: World = { state, time: state.time, hour: 11, people: [], onStartle: () => { alarms++; } };
    for (let i = 0; i < 600; i++) {
      world.time += .1;
      a.update(world);
      if (!a.act.gait && Math.hypot(a.at.x - a.home.x, a.at.z - a.home.z) > 7) break;
    }
    const visitor = { x: a.at.x, z: a.at.z, afloat: false };
    expect(Math.hypot(visitor.x - a.home.x, visitor.z - a.home.z)).toBeGreaterThan(7);
    world.people = [visitor];
    for (let i = 0; i < 350; i++) {
      a.update(world);
      world.time += .1;
      if (i > 40 && Math.hypot(a.at.x - visitor.x, a.at.z - visitor.z) < 4) throw Error('Returned too early');
    }
    expect(alarms).toBe(1);
  });
});
