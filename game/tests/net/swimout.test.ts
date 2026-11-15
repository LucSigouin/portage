/**
 * Swim out to the canoe, over the wire (round 7): a guest left behind on the island wades in, reads the prompt on
 * their own screen, presses the interact key, and is aboard on both screens.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../src/data/index.ts';
import { SWIM_OUT_PROMPT, drainEvents, selectInteractable, setPlayerName, terrainHeight } from '../../src/sim/index.ts';
import { floatCanoeAt, newGame, standOn } from '../support.ts';
import { OPEN_WATER, inTheWater } from '../swimout-support.ts';
import { createRig } from './rig.ts';

describe('swim out to the canoe, host and guest', () => {
  it('a guest left behind presses F in the water and is aboard on both screens', () => {
    const game = newGame(7);
    standOn(game, 'home_knoll');
    game.quests.bail_out.status = 'completed';
    game.weather.secondsRemaining = 99999;
    setPlayerName(game, 0, 'Luc');
    drainEvents(game);
    const rig = createRig({ game });
    const sam = rig.join('Sam');
    rig.run(0.5);
    const [luc, guest] = rig.game.players;
    // Luc takes the canoe out. Sam is left wading off Home Knoll.
    floatCanoeAt(game, OPEN_WATER.x, OPEN_WATER.z);
    luc.seat = 0;
    const spot = inTheWater('home_knoll', TUNING.foot.swimOutDepth + 0.1);
    Object.assign(guest, { mode: 'foot', seat: null, islandId: 'home_knoll', position: { x: spot.x, y: terrainHeight(spot.x, spot.z), z: spot.z } });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    // The guest's own screen offers it, from the state the host sent.
    const seen = sam.link.view()!;
    expect(seen.players[1].mode).toBe('foot');
    expect(seen.canoe.beached).toBe(false);
    expect(selectInteractable(seen, 1)).toMatchObject({ kind: 'board', prompt: SWIM_OUT_PROMPT, command: { type: 'board' } });
    // And the host's does not offer it to Luc, who is aboard.
    expect(selectInteractable(rig.game, 0)?.prompt).not.toBe(SWIM_OUT_PROMPT);
    sam.events.length = 0;
    sam.link.sendCommand({ type: 'board' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    // Aboard on the host's screen and on the guest's, in a seat that is not Luc's.
    expect(guest.mode).toBe('canoe');
    expect(guest.seat).not.toBe(luc.seat);
    const after = sam.link.view()!;
    expect(after.players[1].mode).toBe('canoe');
    expect(after.players[1].seat).toBe(guest.seat);
    expect(Math.hypot(after.players[1].position.x - after.canoe.position.x, after.players[1].position.z - after.canoe.position.z)).toBeLessThan(1);
    expect(sam.events).toContainEqual({ type: 'boarded', playerId: 1 });
  });

  it('a guest standing dry on the shore is refused by the host', () => {
    const game = newGame(7);
    standOn(game, 'home_knoll');
    game.weather.secondsRemaining = 99999;
    drainEvents(game);
    const rig = createRig({ game });
    const sam = rig.join('Sam');
    rig.run(0.5);
    const [luc, guest] = rig.game.players;
    const dry = { ...luc.position };
    floatCanoeAt(game, OPEN_WATER.x, OPEN_WATER.z);
    luc.seat = 0;
    Object.assign(guest, { mode: 'foot', seat: null, islandId: 'home_knoll', position: dry });
    rig.run(0.5);
    sam.link.sendCommand({ type: 'board' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: false, reason: 'not_at_canoe' });
    expect(guest.mode).toBe('foot');
  });
});
