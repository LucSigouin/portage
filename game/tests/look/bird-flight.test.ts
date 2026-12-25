import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/data/index.ts';
import { populate } from '../../src/look/animals/habits.ts';
import type { World } from '../../src/look/animals/habits.ts';
import { peopleOf } from '../../src/look/animals/index.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { CLEARINGS } from '../../src/look/world/clearings.ts';
import { GULL_LEDGES } from '../../src/look/world/landings.ts';
import { bankPlot, plantPlot } from '../../src/look/world/understory.ts';
import { createGame } from '../../src/sim/index.ts';

describe('walking up to the birds', () => {
  it.each(['jay', 'raven'])('gives a %s room to take off, stay clear of a second walker and land after they leave', kind => {
    const state = createGame(3, { crew: 2 });
    const visitor = state.players[1];
    visitor.mode = 'foot';
    const world: World = { state, time: 600, hour: 10, people: [] };
    const birds = populate().filter(a => a.kind === kind && a.id.includes('home_knoll'));
    expect(birds.length).toBeGreaterThan(0);
    for (const bird of birds) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 2) {
        // Find a feeding stop. Approach from four sides and stand on it.
        world.people = [];
        for (let t = 0; t < 170; t++) {
          world.time++;
          if (bird.update(world) && !bird.act.fly) break;
        }
        expect(bird.act.fly).toBe(0);
        const { x, z } = bird.at;
        let low = Infinity, lifted = false;
        for (let i = 0; i <= 45 * 30; i++) {
          const distance = Math.max(0, (kind === 'jay' ? 4 : 9) - i * TUNING.foot.runSpeed / 30);
          visitor.position.x = x + Math.cos(angle) * distance;
          visitor.position.z = z + Math.sin(angle) * distance;
          world.people = peopleOf(state);
          world.time += 1 / 30;
          bird.update(world);
          const height = bird.at.y - nearGroundAt(bird.at.x, bird.at.z);
          if (height > 2 && bird.act.fly) lifted = true;
          if (height < 1.65) low = Math.min(low, Math.hypot(bird.at.x - visitor.position.x, bird.at.z - visitor.position.z));
        }
        expect(low, bird.id).toBeGreaterThan(.62);
        expect(lifted, bird.id).toBe(true);
        world.people = [];
        for (let i = 0; i < 190; i++) {
          world.time++;
          bird.update(world);
          if (!bird.act.fly) break;
        }
        expect(bird.act.fly).toBe(0);
        expect(Math.abs(bird.at.y - nearGroundAt(bird.at.x, bird.at.z))).toBeLessThan(.07);
      }
    }
  });

  it('keeps a feeding jay on its patch while someone walks past camp', () => {
    const jay = populate().find(a => a.id === 'jay.home_knoll.0')!;
    const visitor = { x: -282, z: 1347, afloat: false };
    const world: World = { state: createGame(3), time: 627, hour: 10, people: [visitor] };
    jay.update(world);
    const { x, z } = jay.at;
    for (let i = 0; i < 60; i++) {
      visitor.x += TUNING.foot.walkSpeed / 30;
      world.time += 1 / 30;
      jay.update(world);
      expect(jay.act.fly).toBe(0);
      expect(Math.hypot(jay.at.x - x, jay.at.z - z)).toBeLessThan(.32);
    }
  });

  it('roosts beside both sides of the Gull Rock approach without clipping the scrub', () => {
    const path = CLEARINGS.find(p => p.id === 'silo_twins')!;
    const world: World = { state: createGame(3), time: 630, hour: 10.5, people: [] };
    const birds = populate().filter(a => a.id.startsWith('gull.silo_twins.') && a.update(world) && !a.act.fly);
    expect(birds).toHaveLength(9);
    const sides = new Set<number>();
    const plants = [];
    const col = Math.floor(path.from.x / 20), row = Math.floor(path.from.z / 20);
    for (let i = col - 1; i <= col + 1; i++) for (let j = row - 1; j <= row + 1; j++) {
      plants.push(...bankPlot(i, j).plants, ...plantPlot(i, j));
    }
    expect(GULL_LEDGES).toHaveLength(5);
    for (const { x, z } of GULL_LEDGES) {
      const across = (x - path.from.x) * path.dz - (z - path.from.z) * path.dx;
      expect(Math.abs(across)).toBeGreaterThan(2.5);
      sides.add(Math.sign(across));
      const bird = birds.find(b => Math.hypot(b.at.x - x, b.at.z - z) < .001)!;
      expect(bird.at.y).toBeCloseTo(nearGroundAt(x, z), 2);
      const gap = Math.min(...plants.map(p => Math.hypot(p.x - x, p.z - z) - .5 * p.width));
      expect(gap, bird.id).toBeGreaterThan(.65);
    }
    expect(sides.size).toBe(2);
  });

  it('has neighbours face one another and inspect the stone between calls', () => {
    const world: World = { state: createGame(3), time: 630, hour: 10.5, people: [] };
    const colony = populate().filter(a => a.id.startsWith('gull.silo_twins.') && a.update(world) && !a.act.fly);
    const pair = GULL_LEDGES.slice(2, 4).map(p => colony.find(b => b.at.x === p.x && b.at.z === p.z)!);
    let calls = 0, dips = 0;
    for (let i = 0; i < 160; i++) {
      world.time += .25;
      for (const bird of pair) {
        bird.update(world);
        if (bird.act.lift > .85) calls++;
        if (bird.act.feed > .85) dips++;
        expect(bird.act.lift + bird.act.feed).toBeLessThanOrEqual(1);
      }
      expect(Math.cos(pair[0].at.heading - pair[1].at.heading)).toBeLessThan(-.8);
    }
    expect(dips).toBeGreaterThan(0);
    expect(calls).toBeGreaterThan(0);
  });

  it('keeps each gull colony independent and interrupts a landing even after dark', () => {
    const gull = () => populate().find(a => a.id === 'gull.silo_twins.7')!;
    const a = gull(), b = gull();
    const world: World = { state: createGame(3), time: 1320, hour: 22, people: [] };
    a.update(world);
    const { x, y, z } = a.at;
    world.people = [{ x, z, afloat: false }];
    a.update(world);
    world.time += 2;
    a.update(world);
    b.update({ ...world, people: [] });
    expect(a.at.y - y).toBeGreaterThan(5);
    expect(b.act.fly).toBe(0);
    world.time += 26;
    a.update({ ...world, people: [] });
    const descending = a.at.y;
    expect(descending).toBeGreaterThan(y + 2);
    a.update(world);
    expect(a.at.y).toBeCloseTo(descending);
    world.time += 30;
    a.update({ ...world, people: [] });
    expect(a.at.y).toBe(y);
    expect(a.act.fly).toBe(0);
  });

  it('never launches an absent heron again while someone waits at the rings', () => {
    const heron = populate().find(a => a.kind === 'heron')!;
    const world: World = { state: createGame(3), time: 600, hour: 10, people: [{ ...heron.home, afloat: false }] };
    heron.update(world);
    for (let i = 1; i <= 90; i++) {
      world.time++;
      const present = heron.update(world);
      if (i > 6) expect(present).toBe(false);
    }
    world.people = [];
    world.time += 30;
    expect(heron.update(world)).toBe(true);
    expect(heron.act.fly).toBe(0);
  });
});
