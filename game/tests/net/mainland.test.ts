/**
 * Stage 5 over the wire and through a save, with no version change (save 5, co-op 10): a beach with no name is a
 * null where a place's id stood. It must load from a version 5 save and reach a guest as it is.
 */
import { describe, expect, it } from 'vitest';
import { deserialize, serialize, SAVE_VERSION } from '../../src/save/index.ts';
import { PROTOCOL_VERSION } from '../../src/net/messages.ts';
import { drainEvents, selectInteractable, setPlayerName } from '../../src/sim/index.ts';
import { bareShores } from '../mainland-support.ts';
import { floatCanoeAt, newGame, run } from '../support.ts';
import { createRig } from './rig.ts';

function beachedOnABareShore() {
  const game = newGame(7);
  game.weather.secondsRemaining = 99999;
  const shore = bareShores()[0];
  floatCanoeAt(game, shore.afloat.x, shore.afloat.z, shore.heading);
  for (let second = 0; second < 20 && !game.canoe.beached; second += 1) run(game, { paddle: 1 }, 1);
  expect(game.canoe.beached).toBe(true);
  expect(game.canoe.lastBeached.islandId).toBeNull();
  drainEvents(game);
  return game;
}

describe('a beach with no name, kept and sent', () => {
  it('the versions did not move', () => {
    // Stage 5 changes no shape: these are the versions it was merged onto. Stage 7 (the paper map, no fog of war)
    // moved them from 5 and 10 to 6 and 11 in the same wave, and the lore's places co-op to 12; a null beach must still
    // need no move of its own.
    // The portage moved them again, to 7 and 13; the side lakes (wave 7) to 8 and 14.
    // Portable camps moved them to 9 and 15. Painting takes co-op to 16.
    expect(SAVE_VERSION).toBe(10);
    expect(PROTOCOL_VERSION % 1000).toBe(23);
  });

  it('loads from a save as it was written: null, not a place and not a refusal', () => {
    const game = beachedOnABareShore();
    const loaded = deserialize(serialize(game, 0));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.state.canoe.lastBeached).toEqual(game.canoe.lastBeached);
    expect(loaded.state.canoe.lastBeached.islandId).toBeNull();
    // And the loaded game plays on: step out onto the shore.
    expect(selectInteractable(loaded.state, 0)).not.toBeNull();
  });

  it('reaches a guest as null, and the guest can step out beside the host', () => {
    const game = beachedOnABareShore();
    setPlayerName(game, 0, 'Luc');
    const rig = createRig({ game });
    const sam = rig.join('Sam');
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    const seen = sam.link.view()!;
    expect(seen.canoe.beached).toBe(true);
    expect(seen.canoe.lastBeached.islandId).toBeNull();
    expect(seen.canoe.lastBeached).toEqual(rig.game.canoe.lastBeached);
    sam.link.sendCommand({ type: 'disembark' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(sam.results.at(-1)?.result).toMatchObject({ ok: true });
    expect(rig.game.players[1].mode).toBe('foot');
    expect(rig.game.players[1].islandId).toBeNull();
    expect(sam.link.view()!.players[1].islandId).toBeNull();
  });
});
