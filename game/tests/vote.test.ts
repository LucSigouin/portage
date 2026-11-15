/**
 * The crew votes on canoe builds (Luc, round 7): alone a build runs at once, in a crew it asks first, more than
 * half say yes and it is built, a tie or 20 seconds with no answer and it is not.
 */
import { describe, expect, it } from 'vitest';
import { toastForEvent } from '../src/client/viewmodels/toasts.ts';
import { voteCard, voteKeyCommand } from '../src/client/viewmodels/vote.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import { VOTE, countVote, dispatch, drainEvents, hashState, openVote, setConnected, setPlayerName, voteSteps } from '../src/sim/index.ts';
import type { Command, GameEvent, GameState } from '../src/sim/index.ts';
import { countIn, give, newGame, run, standOn } from './support.ts';

const saves = import.meta.glob<string>('./fixtures/save-*.json', { eager: true, query: '?raw', import: 'default' });

const OUTRIGGER: Command = { type: 'build_attachment', attachmentId: 'outrigger_port' };
const yes: Command = { type: 'vote_build', yes: true };
const no: Command = { type: 'vote_build', yes: false };
const OK = { ok: true, gained: [], spent: [] };

/** A crew at Home Knoll: the canoe landed, player 0 at its bow with everything the outrigger and the next hull cost. */
function crewGame(crew: number): GameState {
  const game = newGame(7, { crew });
  game.weather.secondsRemaining = 99999;
  game.canoe.hullTier = 2;
  standOn(game, 'home_knoll');
  for (const tool of ['hammer', 'saw', 'hatchet', 'wrench'] as const) give(game, tool);
  give(game, 'plank', 40);
  give(game, 'nails', 40);
  give(game, 'rope', 12);
  give(game, 'log', 8);
  give(game, 'hardware', 8);
  give(game, 'pitch', 6);
  give(game, 'metal_sheet', 4);
  setPlayerName(game, 0, 'Luc');
  if (crew > 1) setPlayerName(game, 1, 'Sam');
  drainEvents(game);
  return game;
}

const built = (game: GameState): boolean => game.canoe.attachments.includes('outrigger_port');
const planks = (game: GameState): number => countIn(game.players[0]!.backpack, 'plank');
const ended = (events: GameEvent[]): GameEvent[] => events.filter((event) => event.type === 'vote_ended');

describe('a build on the canoe, alone', () => {
  it('builds at once, as it always did, and the state never holds a vote', () => {
    const game = crewGame(1);
    expect(dispatch(game, OUTRIGGER).ok).toBe(true);
    expect(built(game)).toBe(true);
    expect('vote' in game).toBe(false);
    expect(drainEvents(game).map((event) => event.type)).toContain('attachment_built');
  });

  it('builds at once in a crew of two when the other one is away', () => {
    const game = crewGame(2);
    setConnected(game, 1, false, true);
    expect(dispatch(game, OUTRIGGER).ok).toBe(true);
    expect(built(game)).toBe(true);
    expect(game.vote).toBeUndefined();
  });

  it('answers a vote with "no vote is open"', () => {
    const game = crewGame(1);
    expect(dispatch(game, yes)).toEqual({ ok: false, reason: 'no_vote_open', missing: null });
  });
});

describe('a build on the canoe, in a crew', () => {
  it('asks first: nothing is built or spent, and the vote names the piece, the asker and the step', () => {
    const game = crewGame(2);
    const before = planks(game);
    expect(dispatch(game, OUTRIGGER, 0)).toEqual(OK);
    expect(built(game)).toBe(false);
    expect(planks(game)).toBe(before);
    expect(game.vote).toEqual({ build: OUTRIGGER, asker: 0, tick: game.tick, yes: [0], no: [] });
    expect(drainEvents(game)).toEqual([]);
  });

  it('two players need both', () => {
    const game = crewGame(2);
    const before = planks(game);
    dispatch(game, OUTRIGGER, 0);
    expect(dispatch(game, yes, 1)).toEqual(OK);
    expect(built(game)).toBe(true);
    expect(planks(game)).toBeLessThan(before);
    expect(game.vote).toBeUndefined();
    // The build's own event tells the crew: a vote that built says nothing more.
    const told = drainEvents(game).map((event) => event.type);
    expect(told).toContain('attachment_built');
    expect(told).not.toContain('vote_ended');
  });

  it('three need two', () => {
    const game = crewGame(3);
    dispatch(game, OUTRIGGER, 0);
    expect(countVote(game, openVote(game)!)).toMatchObject({ voters: 3, yes: 1, no: 0, needed: 2 });
    dispatch(game, yes, 2);
    expect(built(game)).toBe(true);
  });

  it('four need three', () => {
    const game = crewGame(4);
    dispatch(game, OUTRIGGER, 0);
    dispatch(game, yes, 1);
    expect(built(game)).toBe(false);
    expect(countVote(game, openVote(game)!)).toMatchObject({ voters: 4, yes: 2, needed: 3 });
    dispatch(game, yes, 3);
    expect(built(game)).toBe(true);
  });

  it('a tie of four fails: two yes, two no, and the crew is told it said no', () => {
    const game = crewGame(4);
    dispatch(game, OUTRIGGER, 0);
    dispatch(game, yes, 1);
    dispatch(game, no, 2);
    expect(openVote(game)).not.toBeNull();
    dispatch(game, no, 3);
    expect(game.vote).toBeUndefined();
    expect(built(game)).toBe(false);
    const events = drainEvents(game);
    expect(events).toEqual([{ type: 'vote_ended', outcome: 'refused', build: OUTRIGGER, who: 0 }]);
    expect(toastForEvent(events[0]!, game, 1)).toMatchObject({ text: 'The crew said no: Port outrigger', tone: 'warning' });
  });

  it('a no that puts a majority out of reach ends it at once', () => {
    const two = crewGame(2);
    dispatch(two, OUTRIGGER, 0);
    dispatch(two, no, 1);
    expect(two.vote).toBeUndefined();
    expect(ended(drainEvents(two))).toMatchObject([{ outcome: 'refused' }]);

    const three = crewGame(3);
    dispatch(three, OUTRIGGER, 0);
    dispatch(three, no, 1);
    expect(openVote(three)).not.toBeNull();
    dispatch(three, no, 2);
    expect(three.vote).toBeUndefined();
    expect(built(three)).toBe(false);
  });

  it('a player may change their answer while the vote is open', () => {
    const game = crewGame(4);
    dispatch(game, OUTRIGGER, 0);
    dispatch(game, no, 1);
    expect(game.vote).toMatchObject({ yes: [0], no: [1] });
    dispatch(game, yes, 1);
    expect(game.vote).toMatchObject({ yes: [0, 1], no: [] });
    dispatch(game, yes, 1);
    expect(game.vote).toMatchObject({ yes: [0, 1], no: [] });
  });

  it('ends after 20 seconds with no answer, counted in steps, and says nobody answered', () => {
    const game = crewGame(3);
    expect(VOTE.seconds).toBe(20);
    expect(voteSteps()).toBe(1200);
    dispatch(game, OUTRIGGER, 0);
    expect(countVote(game, openVote(game)!).secondsLeft).toBe(20);
    run(game, {}, 0.5);
    expect(countVote(game, openVote(game)!).secondsLeft).toBe(20);
    run(game, {}, 0.5);
    expect(countVote(game, openVote(game)!).secondsLeft).toBe(19);
    const early = run(game, {}, 19 - 1 / 60);
    expect(openVote(game)).not.toBeNull();
    expect(countVote(game, openVote(game)!).secondsLeft).toBe(1);
    expect(ended(early)).toEqual([]);
    const late = run(game, {}, 1 / 60);
    expect(game.vote).toBeUndefined();
    expect(built(game)).toBe(false);
    expect(ended(late)).toEqual([{ type: 'vote_ended', outcome: 'unanswered', build: OUTRIGGER, who: 0 }]);
    expect(toastForEvent(ended(late)[0]!, game, 0)?.text).toBe('Nobody answered. Not built: Port outrigger');
  });

  it('time running out on a vote somebody answered reads as a no', () => {
    const game = crewGame(4);
    dispatch(game, OUTRIGGER, 0);
    dispatch(game, yes, 1);
    expect(ended(run(game, {}, VOTE.seconds))).toMatchObject([{ outcome: 'refused' }]);
    expect(built(game)).toBe(false);
  });

  it('the asker going away calls it off', () => {
    const game = crewGame(3);
    dispatch(game, OUTRIGGER, 0);
    setConnected(game, 0, false, true);
    const events = ended(run(game, {}, 1 / 60));
    expect(events).toEqual([{ type: 'vote_ended', outcome: 'asker_left', build: OUTRIGGER, who: 0 }]);
    expect(game.vote).toBeUndefined();
    expect(built(game)).toBe(false);
    expect(toastForEvent(events[0]!, game, 1)).toMatchObject({ text: 'Luc left. Not built: Port outrigger', said: ['Luc'] });
  });

  it('a voter going away no longer counts', () => {
    // Four, two yeses: one short. The second yes goes away: three here, one yes that counts, two needed.
    const game = crewGame(4);
    dispatch(game, OUTRIGGER, 0);
    dispatch(game, yes, 1);
    setConnected(game, 1, false, true);
    run(game, {}, 1 / 60);
    expect(countVote(game, openVote(game)!)).toMatchObject({ voters: 3, yes: 1, needed: 2 });
    expect(built(game)).toBe(false);
    // A no that goes away is no longer in the way either.
    dispatch(game, no, 2);
    setConnected(game, 2, false, true);
    run(game, {}, 1 / 60);
    expect(countVote(game, openVote(game)!)).toMatchObject({ voters: 2, yes: 1, no: 0, needed: 2 });
    dispatch(game, yes, 3);
    expect(built(game)).toBe(true);
  });

  it('builds when everyone else goes away and the asker is the one left', () => {
    const game = crewGame(2);
    dispatch(game, OUTRIGGER, 0);
    setConnected(game, 1, false, true);
    expect(built(game)).toBe(false);
    run(game, {}, 1 / 60);
    expect(built(game)).toBe(true);
    expect(game.vote).toBeUndefined();
  });

  it('checks the cost again at the end: the materials went, nothing is built and everyone is told why', () => {
    const game = crewGame(2);
    dispatch(game, OUTRIGGER, 0);
    game.players[0]!.backpack = game.players[0]!.backpack.filter((stack) => stack.itemId !== 'plank');
    expect(dispatch(game, yes, 1)).toEqual(OK);
    expect(built(game)).toBe(false);
    expect(game.vote).toBeUndefined();
    const events = drainEvents(game);
    expect(events).toMatchObject([{ type: 'vote_ended', outcome: 'failed', who: 0, reason: 'missing_requirements' }]);
    const told = toastForEvent(events[0]!, game, 1)!;
    expect(told.text).toMatch(/^The crew said yes, but Luc could not build the Port outrigger\. Needs 4 more plank\.$/);
    expect(toastForEvent(events[0]!, game, 0)!.text).toMatch(/^The crew said yes, but you could not build/);
  });

  it('one vote at a time: a second ask while one is open is refused, whoever asks', () => {
    const game = crewGame(3);
    dispatch(game, OUTRIGGER, 0);
    expect(dispatch(game, { type: 'upgrade_hull' }, 0)).toEqual({ ok: false, reason: 'vote_open', missing: null });
    expect(dispatch(game, OUTRIGGER, 1)).toEqual({ ok: false, reason: 'vote_open', missing: null });
    expect(game.vote).toMatchObject({ build: OUTRIGGER, asker: 0, yes: [0] });
  });

  it('the asker cannot answer their own vote', () => {
    const game = crewGame(3);
    dispatch(game, OUTRIGGER, 0);
    expect(dispatch(game, no, 0)).toEqual({ ok: false, reason: 'own_vote', missing: null });
    expect(game.vote).toMatchObject({ yes: [0], no: [] });
  });

  it('a build that would be refused anyway opens no vote and says what it always said', () => {
    const game = crewGame(2);
    game.players[0]!.backpack = [];
    expect(dispatch(game, OUTRIGGER, 0)).toMatchObject({ ok: false, reason: 'missing_requirements' });
    expect(game.vote).toBeUndefined();
    // A crewmate still in their seat is not at the builder's spot... but aboard a landed canoe they are at the canoe.
    expect(dispatch(game, { type: 'build_attachment', attachmentId: 'radio' }, 0)).toMatchObject({ ok: false });
    expect(game.vote).toBeUndefined();
  });

  it('the hull asks too', () => {
    const game = crewGame(2);
    const tier = game.canoe.hullTier;
    const asked = dispatch(game, { type: 'upgrade_hull' }, 0);
    if (!asked.ok) throw new Error(`the test crew cannot afford the hull: ${JSON.stringify(asked)}`);
    expect(game.canoe.hullTier).toBe(tier);
    expect(game.vote).toMatchObject({ build: { type: 'upgrade_hull' }, asker: 0 });
    dispatch(game, yes, 1);
    expect(game.canoe.hullTier).toBe(tier + 1);
    expect(drainEvents(game).map((event) => event.type)).toContain('hull_upgraded');
  });
});

describe('the vote card', () => {
  it('shows the asker a waiting card and everyone else Yes and No with their keys', () => {
    const game = crewGame(3);
    expect(voteCard(game, 0)).toBeNull();
    dispatch(game, OUTRIGGER, 0);
    const mine = voteCard(game, 0)!;
    expect(mine).toMatchObject({ title: 'You asked to build', piece: 'Port outrigger', waiting: 'Waiting for the crew.', buttons: [], secondsLeft: 20 });
    const theirs = voteCard(game, 1)!;
    expect(theirs).toMatchObject({ title: 'Luc asks to build', piece: 'Port outrigger', waiting: '', tally: 'Yes 1 of 3. No 0. Needs 2.', said: ['Luc'] });
    expect(theirs.cost.length).toBeGreaterThan(0);
    expect(theirs.buttons.map((button) => [button.label, button.keyCode, button.keyLabel, button.chosen])).toEqual([['Yes', 'KeyY', 'Y', false], ['No', 'KeyN', 'N', false]]);
    expect(voteKeyCommand(theirs, 'KeyY')).toEqual(yes);
    expect(voteKeyCommand(theirs, 'KeyN')).toEqual(no);
    expect(voteKeyCommand(theirs, 'KeyW')).toBeNull();
    expect(voteKeyCommand(mine, 'KeyY')).toBeNull();
    dispatch(game, no, 1);
    expect(voteCard(game, 1)!.buttons.map((button) => button.chosen)).toEqual([false, true]);
    expect(voteCard(game, 2)!.tally).toBe('Yes 1 of 3. No 1. Needs 2.');
  });

  it('never takes a key the player has put on something of their own', () => {
    const game = crewGame(2);
    dispatch(game, OUTRIGGER, 0);
    const card = voteCard(game, 1, ['KeyW', 'KeyN'])!;
    expect(card.buttons.map((button) => button.keyCode)).toEqual(['KeyY', null]);
    expect(voteKeyCommand(card, 'KeyN')).toBeNull();
  });

  it('is not shown to a player who is away', () => {
    const game = crewGame(3);
    dispatch(game, OUTRIGGER, 0);
    setConnected(game, 2, false, true);
    expect(voteCard(game, 2)).toBeNull();
  });
});

describe('a vote and the saves', () => {
  it('a save never keeps an open vote', () => {
    const game = crewGame(2);
    dispatch(game, OUTRIGGER, 0);
    const loaded = deserialize(serialize(game, 0));
    if (!loaded.ok) throw new Error(loaded.reason);
    expect('vote' in loaded.state).toBe(false);
    expect(openVote(game)).not.toBeNull();
    // Apart from the vote, the save is the one a crew that never asked would have written.
    const quiet = crewGame(2);
    expect(serialize(game, 0)).toBe(serialize(quiet, 0));
  });

  it('a vote written into a save by hand is dropped on load', () => {
    const game = crewGame(2);
    const text = serialize(game, 0).replace('"events":[]', '"events":[],"vote":{"build":{"type":"upgrade_hull"},"asker":0,"tick":0,"yes":[0],"no":[]}');
    expect(text).toContain('"vote"');
    const loaded = deserialize(text);
    if (!loaded.ok) throw new Error(loaded.reason);
    expect('vote' in loaded.state).toBe(false);
  });

  it('every old save loads with no vote, and steps on unchanged', () => {
    expect(Object.keys(saves).length).toBeGreaterThan(0);
    for (const [name, text] of Object.entries(saves)) {
      const loaded = deserialize(text);
      if (!loaded.ok) throw new Error(`${name}: ${loaded.reason}`);
      expect('vote' in loaded.state, name).toBe(false);
      run(loaded.state, {}, 0.5);
      expect('vote' in loaded.state, name).toBe(false);
      expect(hashState(loaded.state)).toMatch(/^[0-9a-f]{8}$/);
    }
  });
});

describe('where the vote meets the pins (round 7, the merge)', () => {
  const pinned = (game: GameState): string[] => (game.pinnedBuilds ?? []).map((pin) => pin.piece);

  it('a pinned canoe piece stays pinned while the crew votes, comes down when the vote builds it, and stays up when the vote fails', () => {
    const game = crewGame(2);
    expect(dispatch(game, { type: 'pin_build', piece: 'outrigger_port', pinned: true }, 1).ok).toBe(true);
    expect(dispatch(game, { type: 'pin_build', piece: 'cargo_rack', pinned: true }, 0).ok).toBe(true);
    expect(pinned(game)).toEqual(['outrigger_port', 'cargo_rack']);
    // Asked: nothing is built yet, so the pin holds.
    expect(dispatch(game, OUTRIGGER, 0)).toEqual(OK);
    expect(openVote(game)).not.toBeNull();
    expect(built(game)).toBe(false);
    expect(pinned(game)).toEqual(['outrigger_port', 'cargo_rack']);
    // The crew says no: not built, still pinned.
    expect(dispatch(game, no, 1).ok).toBe(true);
    run(game, {}, 0.1);
    expect(openVote(game)).toBeNull();
    expect(built(game)).toBe(false);
    expect(pinned(game)).toEqual(['outrigger_port', 'cargo_rack']);
    // Asked again, and the crew says yes: built as the asker's, and the crewmate's pin for it comes down. The other pin stays.
    expect(dispatch(game, OUTRIGGER, 0)).toEqual(OK);
    expect(dispatch(game, yes, 1).ok).toBe(true);
    run(game, {}, 0.1);
    expect(built(game)).toBe(true);
    expect(pinned(game)).toEqual(['cargo_rack']);
  });
});
