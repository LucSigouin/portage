/**
 * The crew's vote on a canoe build, between a host and a guest, over the wire (Luc, round 7): the guest asks,
 * both screens show the vote, the host says yes, and the piece is built on both screens, fingerprint for fingerprint.
 */
import { describe, expect, it } from 'vitest';
import { toastsForPlayer } from '../../src/client/viewmodels/toasts.ts';
import { voteCard } from '../../src/client/viewmodels/vote.ts';
import { dispatch, drainEvents, hashState, setPlayerName } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { give, newGame, standOn } from '../support.ts';
import { createRig } from './rig.ts';
import type { Rig, Seat } from './rig.ts';

/** Luc hosts, ashore on Home Knoll by the landed canoe, the crew holding the tools for the outrigger. */
function shoreGame(): GameState {
  const game = newGame(7);
  game.canoe.hullTier = 2;
  standOn(game, 'home_knoll');
  game.quests.bail_out.status = 'completed';
  game.weather.secondsRemaining = 99999;
  setPlayerName(game, 0, 'Luc');
  for (const tool of ['hammer', 'saw'] as const) give(game, tool);
  game.players[0].backpack = [];
  drainEvents(game);
  return game;
}

/** Sam joins and stands a step from Luc at the canoe, with what the outrigger costs in his own backpack. */
function together(): { rig: Rig; sam: Seat } {
  const rig = createRig({ game: shoreGame() });
  const sam = rig.join('Sam');
  rig.run(0.5);
  const [luc, guest] = rig.game.players;
  Object.assign(guest, {
    mode: 'foot', seat: null, islandId: luc.islandId, position: { ...luc.position, x: luc.position.x + 1 },
    backpack: [{ itemId: 'plank', count: 20 }, { itemId: 'nails', count: 20 }, { itemId: 'rope', count: 6 }, { itemId: 'log', count: 4 }],
  });
  rig.run(0.2);
  rig.hostEvents.length = 0;
  sam.events.length = 0;
  return { rig, sam };
}

const built = (state: GameState): boolean => state.canoe.attachments.includes('outrigger_port');

describe('a vote, host and guest', () => {
  it('a guest asks, the host says yes: the piece is built on both screens with the same fingerprint', () => {
    const { rig, sam } = together();
    sam.link.sendCommand({ type: 'build_attachment', attachmentId: 'outrigger_port' });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    // Asked, not built: both screens hold the same open vote, and each player has their own card.
    expect(built(rig.game)).toBe(false);
    expect(rig.game.vote).toMatchObject({ build: { type: 'build_attachment', attachmentId: 'outrigger_port' }, asker: 1, yes: [1], no: [] });
    expect(sam.link.truth!.vote).toEqual(rig.game.vote);
    expect(voteCard(rig.game, 0)).toMatchObject({ title: 'Sam asks to build', said: ['Sam'] });
    expect(voteCard(rig.game, 0)!.buttons.map((button) => button.label)).toEqual(['Yes', 'No']);
    expect(voteCard(sam.link.truth!, 1)).toMatchObject({ title: 'You asked to build', waiting: 'Waiting for the crew.', buttons: [] });

    expect(dispatch(rig.game, { type: 'vote_build', yes: true }, 0).ok).toBe(true);
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(built(rig.game)).toBe(true);
    expect(built(sam.link.truth!)).toBe(true);
    expect(rig.game.vote).toBeUndefined();
    expect('vote' in sam.link.truth!).toBe(false);
    expect(hashState(sam.link.truth!)).toBe(rig.hostHash());
    expect(toastsForPlayer(rig.hostEvents, rig.game, 0).map((note) => note.text)).toContain('Built: Port outrigger');
    expect(toastsForPlayer(sam.events, sam.link.truth!, 1).map((note) => note.text)).toContain('Built: Port outrigger');
  });

  it('the host asks, the guest says no over the wire: nothing is built, and both read that the crew said no', () => {
    const { rig, sam } = together();
    rig.game.players[0].backpack = rig.game.players[1].backpack.map((stack) => ({ ...stack }));
    expect(dispatch(rig.game, { type: 'build_attachment', attachmentId: 'outrigger_port' }, 0).ok).toBe(true);
    rig.run(0.3);
    expect(sam.link.truth!.vote).toMatchObject({ asker: 0 });
    sam.link.sendCommand({ type: 'vote_build', yes: false });
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    expect(built(rig.game)).toBe(false);
    expect(rig.game.vote).toBeUndefined();
    expect(hashState(sam.link.truth!)).toBe(rig.hostHash());
    expect(toastsForPlayer(rig.hostEvents, rig.game, 0).map((note) => note.text)).toEqual(['The crew said no: Port outrigger']);
    expect(toastsForPlayer(sam.events, sam.link.truth!, 1).map((note) => note.text)).toEqual(['The crew said no: Port outrigger']);
  });
});
