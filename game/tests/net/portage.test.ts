/**
 * The portage over the wire (stage 6a, `src/sim/portage.ts`, co-op version 13): a guest lifts and leads the carry by
 * its own walk, the host takes hold and it goes faster, the guest's screen keeps the hull over its own figure, and a
 * guest who drops out sets the canoe down at once on the host.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../../src/data/country.ts';
import type { LakePortage } from '../../src/data/lakes.ts';
import { TUNING } from '../../src/data/index.ts';
import { PROTOCOL_VERSION, readCommand } from '../../src/net/messages.ts';
import { FIXED_STEP, NEUTRAL_INPUT, dispatch, drainEvents, terrainHeight } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { newGame } from '../support.ts';
import { createRig } from './rig.ts';

const P1 = COUNTRY.links.find((link): link is LakePortage => link.kind === 'portage')!;
const bearing = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, -(to.z - from.z));

/** The host alone, ashore beside the canoe beached at the head of the first portage, bow up the trail. */
function hostAtTrailHead(): GameState {
  const game = newGame(7);
  const [first, second] = [P1.path[0]!, P1.path[1]!];
  const heading = bearing(first, second);
  game.canoe.position = { x: first.x, y: terrainHeight(first.x, first.z), z: first.z };
  game.canoe.heading = heading;
  game.canoe.beached = true;
  game.canoe.waterLevel = 0;
  game.weather.secondsRemaining = 99999;
  const x = first.x + Math.cos(heading) * 0.8;
  const z = first.z + Math.sin(heading) * 0.8;
  Object.assign(game.players[0]!, { mode: 'foot', seat: null, position: { x, y: terrainHeight(x, z), z }, heading });
  drainEvents(game);
  return game;
}

/** The host and Sam, Sam on foot by the hull (joined into a seat, then stepped out). */
/** A line with a delay each way, so a guest's guess runs ahead of the host's truth as on a real wire. */
const LINE = { delay: 0.12 };

function crewAtTrailHead() {
  const rig = createRig({ game: hostAtTrailHead(), conditions: LINE });
  const sam = rig.join('Sam');
  rig.run(0.5);
  expect(rig.settle()).toBe(true);
  sam.link.sendCommand({ type: 'disembark' });
  rig.run(0.5);
  expect(rig.settle()).toBe(true);
  expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
  const samId = sam.link.playerId;
  expect(rig.game.players.find((player) => player.id === samId)!.mode).toBe('foot');
  return { rig, sam, samId };
}

describe('the portage on the wire', () => {
  it('is co-op version 13 or later, and the two commands are read with no fields and refused with any', () => {
    // 13 came with the portage; the side lakes (wave 7) took it to 14 with no change to these two commands.
    expect(PROTOCOL_VERSION % 1000).toBeGreaterThanOrEqual(13);
    expect(readCommand({ type: 'portage_lift' })).toEqual({ type: 'portage_lift' });
    expect(readCommand({ type: 'portage_set_down' })).toEqual({ type: 'portage_set_down' });
    expect(readCommand({ type: 'portage_lift', leader: 2 })).toBeNull();
    expect(readCommand({ type: 'portage_set_down', playerId: 0 })).toBeNull();
  });

  it('a guest lifts and leads by its own walk; its screen keeps the hull over its own figure; the host agrees', () => {
    const { rig, sam, samId } = crewAtTrailHead();
    sam.link.sendCommand({ type: 'portage_lift' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(rig.game.canoe.portagedBy).toEqual([samId]);

    const start = { ...rig.game.canoe.position };
    sam.input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: bearing(start, P1.path[1]!) };
    // Frame by frame: the guest's guess of its own walk under the canoe never has anything to put right. Same start,
    // same steps, same rule at the same carry speed on both sides (`net/walk.ts`).
    let slip = 0;
    for (let frame = 0; frame < 240; frame += 1) {
      rig.run(FIXED_STEP);
      slip = Math.max(slip, sam.link.walk.slip);
    }
    expect(slip).toBeLessThan(0.01);
    expect(sam.link.walk.cuts).toBe(0);
    // Mid-walk, the guest's own screen: the hull's middle is its own figure's spot (alone, carried by the middle).
    const view = sam.link.view()!;
    const me = view.players.find((player) => player.id === samId)!;
    expect(me.mode).toBe('portage');
    // The figure is the guest's own walk (ahead of the truth by the line), and the hull goes with it.
    const shown = sam.link.walk.shown!;
    expect(me.position.x).toBe(shown.position.x);
    expect(me.position.z).toBe(shown.position.z);
    const truth = rig.game.players.find((player) => player.id === samId)!;
    expect(Math.hypot(view.canoe.position.x - truth.position.x, view.canoe.position.z - truth.position.z)).toBeGreaterThan(0.05);
    expect(Math.hypot(view.canoe.position.x - me.position.x, view.canoe.position.z - me.position.z)).toBeLessThan(1e-6);
    expect(view.canoe.heading).toBeCloseTo(me.heading, 9);
    sam.input = {};
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    // The host walked the guest at the carry's speed: about 1.4 m a second, never a walk's 2.6.
    const moved = Math.hypot(rig.game.canoe.position.x - start.x, rig.game.canoe.position.z - start.z);
    expect(moved).toBeGreaterThan(4 * TUNING.portage.speedByCarriers[0] * 0.75);
    expect(moved).toBeLessThan(4 * TUNING.portage.speedByCarriers[0] * 1.15);
    expect(rig.game.canoe.beached).toBe(false);
  });

  it('the host takes hold, the guest sets it down: the canoe rests beached on the trail on both screens', () => {
    const { rig, sam, samId } = crewAtTrailHead();
    sam.link.sendCommand({ type: 'portage_lift' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(dispatch(rig.game, { type: 'portage_lift' }, 0)).toMatchObject({ ok: true });
    expect(rig.game.canoe.portagedBy).toEqual([samId, 0]);
    sam.input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: bearing(rig.game.canoe.position, P1.path[1]!) };
    rig.run(3);
    sam.input = {};
    sam.link.sendCommand({ type: 'portage_set_down' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(rig.game.canoe.portagedBy).toEqual([]);
    expect(rig.game.canoe.beached).toBe(true);
    expect(rig.game.players.map((player) => player.mode)).toEqual(['foot', 'foot']);
    const seen = sam.link.view()!;
    expect(seen.canoe.beached).toBe(true);
    expect(seen.canoe.portagedBy).toEqual([]);
  });

  it('a guest who drops out while it leads the carry: the host sets the canoe down at once, where it is', () => {
    const { rig, sam, samId } = crewAtTrailHead();
    sam.link.sendCommand({ type: 'portage_lift' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(dispatch(rig.game, { type: 'portage_lift' }, 0)).toMatchObject({ ok: true });
    sam.input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: bearing(rig.game.canoe.position, P1.path[1]!) };
    rig.run(2);
    sam.link.close();
    rig.run(0.2);
    expect(rig.game.players.find((player) => player.id === samId)!.connected).toBe(false);
    expect(rig.game.canoe.portagedBy).toEqual([]);
    expect(rig.game.players[0]!.mode).toBe('foot');
    // The host walks free again: the carry is over for everyone.
    expect(dispatch(rig.game, { type: 'portage_lift' }, 0)).toMatchObject({ ok: true });
  });
});
