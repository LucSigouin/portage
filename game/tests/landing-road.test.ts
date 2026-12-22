import { expect, it } from 'vitest';
import { WAGON, BRIDGE, ROAD, roadCentre, bridgeFloor } from '../src/data/road.ts';
import { PUT_IN } from '../src/data/putin.ts';
import { atCanoe, distanceToCanoe } from '../src/sim/inventory.ts';
import { bodyBlocked } from '../src/sim/solids.ts';
import { canWalk } from '../src/sim/foot.ts';
import { build, floatCanoeAt, newGame, run } from './support.ts';
import { createGame, terrainHeight, dispatch } from '../src/sim/index.ts';
import { groundHeight, hullGrounding } from '../src/sim/world.ts';

it('leaves space beside the parked wagon for the party, and between the wagon and canoe', () => {
  const state = createGame(3, { start: 'island', crew: 4 });
  for (const player of state.players) expect(bodyBlocked(player.position.x, player.position.z)).toBe(false);
  expect(bodyBlocked(WAGON.x, WAGON.z)).toBe(true);
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    expect(bodyBlocked(PUT_IN.edge.x * (1 - u) + PUT_IN.knee.x * u, PUT_IN.edge.z * (1 - u) + PUT_IN.knee.z * u)).toBe(
      false,
    );
  }
});

it('keeps the route open across the bridge, between the rails, right up to the forestry gate', () => {
  expect(bodyBlocked(roadCentre(ROAD.barrier), ROAD.barrier)).toBe(true);
  for (let i = 0; i < (1198 - ROAD.barrier - 1) * 10; i++) {
    const z = 1198 - i * 0.1;
    const x = roadCentre(z);
    expect(bodyBlocked(x, z), String(z)).toBe(false);
    expect(canWalk(x, z, roadCentre(z - 0.1), z - 0.1), String(z)).toBe(true);
    expect(canWalk(x, z, roadCentre(z + 0.1), z + 0.1), String(z)).toBe(true);
  }
});

it('separates the walking deck and rails from the full-height sailing channel and solid bridge ends', () => {
  const { x, north, south, ramp } = BRIDGE;
  const z = (north + south) * 0.5;
  expect(groundHeight(x, z)).toBe(bridgeFloor(z));
  expect(bridgeFloor(z)).toBeGreaterThan(6);
  expect(terrainHeight(x, z)).toBeLessThan(-1);
  for (const side of [-1, 1]) expect(bodyBlocked(x + side * 1.77, z)).toBe(true);
  for (const tier of [0, 3]) {
    for (let off = -18; off <= 18; off++) expect(hullGrounding(x + off, z, Math.PI / 2, tier)).toBeLessThan(0);
    for (const end of [north + ramp, south - ramp]) expect(hullGrounding(x, end, Math.PI / 2, tier)).toBeGreaterThan(0);
  }
});

it('sails the fully rigged long hull through the centre of the span in either direction', () => {
  for (const dir of [1, -1]) {
    const state = newGame();
    const z = (BRIDGE.north + BRIDGE.south) / 2;
    state.canoe.hullTier = 3;
    build(state, 'mast_sail', 'rudder', 'lantern_mast');
    floatCanoeAt(state, BRIDGE.x - dir * 16, z, (dir * Math.PI) / 2);
    Object.assign(state.weather, {
      windDirection: state.canoe.heading,
      windSpeed: 6,
      windTarget: 6,
      secondsRemaining: 100,
    });
    expect(dispatch(state, { type: 'set_sail', raised: true }).ok).toBe(true);
    run(state, {}, 8);
    expect((state.canoe.position.x - BRIDGE.x) * dir).toBeGreaterThan(9);
    expect(state.canoe.sailRaised).toBe(true);
    expect(state.canoe.beached).toBe(false);
  }
});

it('keeps a dry carry on the bridge distinct from a passing hull below it', () => {
  const state = newGame();
  const z = (BRIDGE.north + BRIDGE.south) / 2;
  const x = BRIDGE.x;
  floatCanoeAt(state, x, z);
  const walker = state.players[0];
  walker.mode = 'foot';
  walker.seat = null;
  walker.position.y = bridgeFloor(z);
  expect(atCanoe(state, walker)).toBe(false);
  expect(dispatch(state, { type: 'fill_water', count: 1 })).toMatchObject({ ok: false, reason: 'no_water_in_reach' });
  expect(distanceToCanoe(state, walker)).toBe(Infinity);
  expect(dispatch(state, { type: 'board' }).ok).toBe(false);
  walker.mode = 'portage';
  state.canoe.portagedBy = [walker.id];
  expect(dispatch(state, { type: 'portage_set_down' }).ok).toBe(true);
  expect(state.canoe.position.y).toBeGreaterThan(bridgeFloor(z));
  expect(atCanoe(state, walker)).toBe(true);
  const side = Math.sign(x - walker.position.x);
  expect(side).not.toBe(0);
  run(state, { moveX: side, cameraYaw: 0 }, 0.7);
  expect(Math.abs(walker.position.x - x)).toBeGreaterThanOrEqual(0.61);
  expect(dispatch(state, { type: 'board' }).ok).toBe(false);
  expect(dispatch(state, { type: 'portage_lift' }).ok).toBe(true);
});
