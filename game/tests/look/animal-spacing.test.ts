import { expect, it } from 'vitest';
import { ISLANDS_BY_ID, NODES, spotPosition } from '../../src/data/index.ts';
import { BRIDGE, bridgeFloor } from '../../src/data/road.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { populate } from '../../src/look/animals/habits.ts';
import type { Habit, World } from '../../src/look/animals/habits.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { createGame } from '../../src/sim/index.ts';
import { bodyBlocked } from '../../src/sim/solids.ts';

it('keeps the daily wildlife routes clear of the solid scenery', () => {
  const animals = populate();
  const world: World = { state: createGame(3), time: 0, hour: 0, people: [] };
  const blocked = new Map<string, number>();
  const walking = new Set<string>();
  for (let t = 0; t < TUNING.time.daySeconds; t += .5) {
    world.time = world.state.time = t;
    world.hour = t / TUNING.time.hourSeconds;
    for (const a of animals) {
      if (!a.update(world)) continue;
      const { x, y, z } = a.at;
      const bull = a.model === 'moose';
      if (bull && a.act.gait) walking.add(a.id);
      if (!bodyBlocked(x, z, bull ? 1.1 : .15)) continue;
      // The western beaver passes below the bridge rail. Birds also
      // fly above the band in which the walker's solids are measured.
      if (Math.abs(x - BRIDGE.x) < BRIDGE.halfWidth + .15 && z >= BRIDGE.north && z <= BRIDGE.south
        && y < bridgeFloor(z) - 2) continue;
      if (y > Math.max(0, nearGroundAt(x, z)) + 1.8) continue;
      if (!blocked.has(a.id)) blocked.set(a.id, t);
    }
  }
  expect(walking).toEqual(new Set(['moose.heron_marsh', 'moose.plane_bay', 'moose.wolf_sand']));
  expect(blocked).toEqual(new Map());
});

it('takes the open bank under the hooves and keeps the rack clear of the floatplane', () => {
  const bay = ISLANDS_BY_ID.plane_bay;
  const plane = spotPosition(bay, bay.landmarks.find(l => l.kind === 'bush_plane')!.spot);
  const reeds = NODES.filter(n => n.typeId === 'cattail_stand').map(n => n.position);
  const world: World = { state: createGame(3), time: 0, hour: 0, people: [] };
  for (const bull of populate().filter(a => a.model === 'moose')) {
    let gap = Infinity, error = 0, wing = Infinity;
    // Both directions along the same walk, including the last step ashore.
    for (const hour of [4.5, 8.5]) for (let frame = 0; frame <= 30 * 8; frame++) {
      world.time = world.state.time = hour * TUNING.time.hourSeconds + frame / 8;
      world.hour = world.time / TUNING.time.hourSeconds;
      if (!bull.update(world)) continue;
      const { x, y, z, pitch, heading } = bull.at;
      wing = Math.min(wing, Math.hypot(x - plane.x, z - plane.z));
      for (const p of reeds) gap = Math.min(gap, Math.hypot(x - p.x, z - p.z));
      if (y < 0) continue;
      // Front and rear stance positions on the tilted plane of the stride.
      for (const end of [-.75, .75]) {
        const run = end * Math.cos(pitch);
        const ground = nearGroundAt(x + Math.sin(heading) * run, z - Math.cos(heading) * run);
        error = Math.max(error, Math.abs(y + end * Math.sin(pitch) - ground));
      }
    }
    expect(wing, bull.id).toBeGreaterThan(9);
    expect(gap, bull.id).toBeGreaterThan(1.6);
    expect(error, bull.id).toBeLessThan(.025);
  }
});

it('keeps the Wolf Sand squirrel out of the returning bull’s stride', () => {
  const animals = populate();
  const bull = animals.find(a => a.id === 'moose.wolf_sand')!;
  const squirrel = animals.find(a => a.id === 'squirrel.wolf_sand')!;
  const world: World = { state: createGame(3), time: 0, hour: 0, people: [] };
  // Their clocks drift relative to each other from day to day.
  let closest = Infinity;
  for (let day = 0; day < 10; day++) for (let frame = 0; frame < 30 * 12; frame++) {
    const t = 8.5 * TUNING.time.hourSeconds + frame / 12;
    world.hour = t / TUNING.time.hourSeconds;
    world.time = world.state.time = day * TUNING.time.daySeconds + t;
    if (bull.update(world) && squirrel.update(world)) {
      closest = Math.min(closest, Math.hypot(bull.at.x - squirrel.at.x, bull.at.z - squirrel.at.z));
    }
  }
  expect(Number.isFinite(closest)).toBe(true);
  expect(closest).toBeGreaterThan(2);
});

function closestPair(visible: Habit[]): number {
  let closest = Infinity;
  for (let i = 0; i < visible.length; i++) {
    const a = visible[i].at;
    for (let j = 0; j < i; j++) {
      const b = visible[j].at;
      closest = Math.min(closest, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
    }
  }
  return closest;
}

it('leaves space to hop, flush and land at every camp and gull colony', () => {
  const birds = populate().filter(a => !a.sign && ['jay', 'raven', 'gull'].includes(a.kind));
  const world: World = { state: createGame(3), hour: 7.5, time: 450, people: [] };
  const homes = birds.filter(a => a.id.endsWith('.0') && a.kind !== 'raven');
  expect(homes.some(a => a.id === 'jay.home_knoll.0')).toBe(true);
  expect(homes.some(a => a.kind === 'gull')).toBe(true);
  for (const { home, id, kind } of homes) {
    const flock = birds.filter(a => a.home.x === home.x && a.home.z === home.z);
    expect(flock.filter(a => a.kind === kind), id).toHaveLength(kind === 'jay' ? 2 : 12);
    let closest = Infinity;
    const blocked = new Set<string>();
    for (let frame = 0; frame <= 90 * 24; frame++) {
      const t = frame / 24;
      world.time = world.state.time = 450 + t;
      // Start with the two jays pictured together at Home Knoll. Visit
      // again during the gull colony's three-second return to the rock.
      world.people = (t > 8 && t < 18) || (t > 44 && t < 53)
        ? [{ x: home.x + 3 * Math.cos(t), z: home.z + 3 * Math.sin(t), afloat: false }] : [];
      const visible = flock.filter(a => a.update(world));
      closest = Math.min(closest, closestPair(visible));
      for (const bird of visible) {
        const { x, y, z } = bird.at;
        if (y - nearGroundAt(x, z) < .5 && bodyBlocked(x, z, bird.kind === 'jay' ? .22 : .4)) blocked.add(bird.id);
      }
    }
    expect(blocked, id).toEqual(new Set());
    expect(closest, id).toBeGreaterThan(kind === 'jay' ? .75 : 1.65);
  }
});

it('keeps room for a tail or bill when swimmers pass and resurface', () => {
  const swimmers = populate().filter(a => !a.sign && (a.kind === 'otter' || a.kind === 'loon'));
  const world: World = { state: createGame(3), hour: 8, time: 450, people: [] };
  for (const kind of ['otter', 'loon']) {
    const group = swimmers.filter(a => a.kind === kind);
    let closest = Infinity;
    // Sample the opposing otters at Drying Rocks and the two loons
    // surfacing toward each other at Button Lake several dives later.
    const start = kind === 'otter' ? 450 : 1650;
    for (let frame = 0; frame <= 160 * 15; frame++) {
      world.time = world.state.time = start + frame / 15;
      closest = Math.min(closest, closestPair(group.filter(a => a.update(world))));
    }
    expect(closest, kind).toBeGreaterThan(kind === 'otter' ? 1.3 : .8);
    expect(Number.isFinite(closest), kind).toBe(true);
  }
});
