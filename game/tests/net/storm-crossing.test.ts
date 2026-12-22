import { expect, it } from 'vitest';
import { stormBearing } from '../../src/look/weather.ts';
import { deserialize, serialize } from '../../src/save/index.ts';
import { calmGame, createRig } from './rig.ts';

it('shares a saved crossing with a late paddler and restores guest steering mid-storm', () => {
  const saved = calmGame();
  saved.canoe.name = 'Red Pine';
  saved.canoe.hullTier = 2;
  saved.canoe.attachments = ['outrigger_port'];
  // Cross the real weather boundary, including its gradual change in wind.
  Object.assign(saved.weather, { secondsRemaining: 2, nextKind: 'storm', nextSeconds: 180 });
  const restored = deserialize(serialize(saved, 1));
  if (!restored.ok) throw new Error(restored.reason);
  const rig = createRig({ game: restored.state, conditions: { delay: .06 } });
  const { canoe, weather } = rig.game;
  const turnSince = (heading: number) => Math.atan2(Math.sin(canoe.heading - heading), Math.cos(canoe.heading - heading));
  const first = rig.join('Marin');
  rig.run(.6);
  expect(first.link.status).toBe('playing');
  expect(first.link.view()?.canoe.name).toBe('Red Pine');
  const before = canoe.heading;
  const player = first.link.playerId;
  const seat = rig.game.players[player].seat;
  expect(seat).not.toBeNull();

  // The host stays hands off. Only Marin can be responsible for either turn.
  first.input = { paddle: 1, steer: 1 };
  rig.run(1);
  expect(turnSince(before)).toBeGreaterThan(.1);
  expect(canoe.speed).toBeGreaterThan(0);
  expect(weather.kind).toBe('clear');
  const initialWind = weather.windDirection;
  rig.run(.8);
  expect(weather.kind).toBe('storm');
  expect(weather.windDirection).not.toBe(initialWind);
  expect(weather.stormLevel).toBeGreaterThan(0);
  // Even a delayed frame should send the gusts in the same direction as
  // the host as the wind comes round. Bearings can wrap at the meridian.
  const front = stormBearing(weather, 0);
  const guestStorm = first.link.view()!.weather;
  expect(guestStorm.kind).toBe('storm');
  expect(Math.cos(stormBearing(guestStorm, 0) - front)).toBeCloseTo(1, 8);
  const stormAtDrop = weather.stormLevel;
  first.link.close();
  rig.run(.5);
  expect(rig.game.players[player].connected).toBe(false);

  const returning = rig.join('Marin');
  rig.run(.5);
  expect(returning.link.playerId).toBe(player);
  expect(rig.game.players[player]).toMatchObject({ connected: true, mode: 'canoe', seat });
  const late = rig.join('Lou');
  rig.run(.6);
  expect(late.link.playerId).not.toBe(player);
  const after = canoe.heading;
  returning.input = { paddle: 1, steer: -1 };
  rig.run(1);
  expect(turnSince(after)).toBeLessThan(-.1);
  expect(weather.stormLevel).toBeGreaterThan(stormAtDrop);
  expect(rig.settle()).toBe(true);
  rig.stand(.5); // Give the interpolated views time to reach the final snapshot.
  for (const guest of [returning, late]) {
    expect(guest.link.status).toBe('playing');
    const seen = guest.link.view()!;
    expect(seen.canoe.name).toBe('Red Pine');
    expect(seen.canoe.heading).toBeCloseTo(canoe.heading, 5);
    expect(seen.weather).toEqual(weather);
    expect(Math.cos(stormBearing(seen.weather, 0) - front)).toBeCloseTo(1, 8);
    expect(seen.time).toBeCloseTo(rig.game.time, 5);
  }
});
