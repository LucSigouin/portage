/**
 * Swim out to the canoe (round 7): in a crew, a player left ashore wades in and boards the canoe from afar with the
 * interact key. The rules, with no wire: who may, from where, and where they are put.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/data/index.ts';
import { SWIM_OUT_PROMPT, addPlayer, dispatch, drainEvents, landingBerth, selectInteractable, setConnected, terrainHeight } from '../src/sim/index.ts';
import { distanceToHull } from '../src/sim/interact.ts';
import type { GameState, PlayerState } from '../src/sim/index.ts';
import { floatCanoeAt, newGame, standOn } from './support.ts';
import { OPEN_WATER, inTheWater, wadeableBeach } from './swimout-support.ts';

const DEEP_ENOUGH = TUNING.foot.swimOutDepth + 0.1;

/** Luc and Sam on Home Knoll. Sam is the one left behind: `where` puts them. The canoe is where `standOn` beached it. */
function crewAshore(): { game: GameState; luc: PlayerState; sam: PlayerState } {
  const game = newGame(7);
  standOn(game, 'home_knoll');
  const sam = addPlayer(game)!;
  setConnected(game, sam.id, true, true);
  Object.assign(sam, { mode: 'foot', seat: null, islandId: 'home_knoll', position: { ...game.players[0].position } });
  drainEvents(game);
  return { game, luc: game.players[0], sam };
}

const put = (player: PlayerState, spot: { x: number; z: number }): void => {
  player.position = { x: spot.x, y: terrainHeight(spot.x, spot.z), z: spot.z };
};

/** Luc takes the canoe out: afloat, a long way off Home Knoll. */
function lucSailsOff(game: GameState): void {
  floatCanoeAt(game, OPEN_WATER.x, OPEN_WATER.z);
  game.players[0].seat = 0;
}

const prompt = (game: GameState, player: PlayerState): string | null => selectInteractable(game, player.id)?.prompt ?? null;

describe('swim out to the canoe', () => {
  it('the wading spot the tests use is a place a walker can stand', () => {
    const spot = inTheWater('home_knoll', DEEP_ENOUGH);
    expect(terrainHeight(spot.x, spot.z)).toBeLessThanOrEqual(-TUNING.foot.swimOutDepth);
    expect(terrainHeight(spot.x, spot.z)).toBeGreaterThanOrEqual(-TUNING.foot.wadeDepth);
    expect(TUNING.foot.swimOutDepth).toBeLessThan(TUNING.foot.wadeDepth);
  });

  it('left behind and wading, with the canoe away and a crewmate aboard: F offers the swim, and they are put in a free seat', () => {
    const { game, luc, sam } = crewAshore();
    lucSailsOff(game);
    put(sam, inTheWater('home_knoll', DEEP_ENOUGH));
    expect(distanceToHull(game, sam.position.x, sam.position.z)).toBeGreaterThan(TUNING.canoe.boardRange);
    expect(prompt(game, sam)).toBe(SWIM_OUT_PROMPT);
    expect(selectInteractable(game, sam.id)).toMatchObject({ kind: 'board', command: { type: 'board' } });
    drainEvents(game);
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: true });
    // Aboard as any boarding leaves them: in the canoe, at the canoe, in a seat of their own.
    expect(sam.mode).toBe('canoe');
    expect(sam.islandId).toBeNull();
    expect(sam.position).toEqual(game.canoe.position);
    expect(sam.heading).toBe(game.canoe.heading);
    expect(sam.seat).not.toBe(luc.seat);
    expect(sam.seat).toBe(1);
    expect(game.events).toContainEqual({ type: 'boarded', playerId: sam.id });
    // The canoe did not move, and Luc is where he was.
    expect(luc.mode).toBe('canoe');
    expect(game.canoe.beached).toBe(false);
  });

  it('ashore and dry: no', () => {
    const { game, sam } = crewAshore();
    lucSailsOff(game);
    expect(terrainHeight(sam.position.x, sam.position.z)).toBeGreaterThan(-TUNING.foot.swimOutDepth);
    expect(prompt(game, sam)).not.toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: false, reason: 'not_at_canoe' });
    expect(sam.mode).toBe('foot');
    // Ankle deep is not in the water either.
    put(sam, inTheWater('home_knoll', TUNING.foot.swimOutDepth - 0.15));
    expect(prompt(game, sam)).not.toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: false, reason: 'not_at_canoe' });
  });

  it('wading with the canoe close: no gap between swimming and boarding', () => {
    const { game, luc, sam } = crewAshore();
    const spot = inTheWater('home_knoll', DEEP_ENOUGH);
    put(sam, spot);
    // Afloat ten metres off: swimming is available as soon as normal boarding is out of reach.
    floatCanoeAt(game, spot.x + 10, spot.z);
    luc.seat = 0;
    expect(prompt(game, sam)).toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, sam.id).ok).toBe(true);
    Object.assign(sam, { mode: 'foot', seat: null, islandId: 'home_knoll' });
    put(sam, spot);
    // Alongside: "Board the canoe", as ever.
    floatCanoeAt(game, spot.x + 1, spot.z);
    expect(prompt(game, sam)).toBe('Board the canoe');
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: true });
  });

  it('alone: no, so a solo player cannot skip a crossing', () => {
    // One player, the canoe adrift far off.
    const solo = newGame(7);
    standOn(solo, 'home_knoll');
    Object.assign(solo.canoe, { position: { x: OPEN_WATER.x, y: 0, z: OPEN_WATER.z }, beached: false });
    put(solo.players[0], inTheWater('home_knoll', DEEP_ENOUGH));
    expect(prompt(solo, solo.players[0])).toBeNull();
    expect(dispatch(solo, { type: 'board' }, 0)).toMatchObject({ ok: false, reason: 'not_at_canoe' });
    // A crewmate who has gone (not connected) does not count.
    const { game, luc, sam } = crewAshore();
    lucSailsOff(game);
    put(sam, inTheWater('home_knoll', DEEP_ENOUGH));
    setConnected(game, luc.id, false);
    expect(prompt(game, sam)).toBeNull();
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: false, reason: 'not_at_canoe' });
  });

  it('requires an away guest with the canoe and water between the host and the hull', () => {
    const { game, luc, sam } = crewAshore();
    const shore = inTheWater('home_knoll', DEEP_ENOUGH);
    put(luc, shore);
    put(sam, shore);
    const berth = landingBerth('cabin_roofs', game.canoe.hullTier);
    Object.assign(game.canoe, { position: { x: berth.x, y: 0, z: berth.z }, heading: berth.heading,
      lastBeached: { ...berth, islandId: 'cabin_roofs' } });
    setConnected(game, sam.id, false);
    // The guest left beside the host, not with the canoe.
    expect(prompt(game, luc)).not.toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, luc.id)).toMatchObject({ ok: false, reason: 'not_at_canoe' });

    Object.assign(sam, { mode: 'canoe', seat: 1, islandId: null, position: { ...game.canoe.position } });
    expect(prompt(game, luc)).toBe(SWIM_OUT_PROMPT);
    const along = wadeableBeach(shore);
    Object.assign(game.canoe.position, along);
    Object.assign(sam.position, along);
    expect(prompt(game, luc)).not.toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, luc.id)).toMatchObject({ ok: false, reason: 'not_at_canoe' });
  });

  it('boards a beached canoe across water or farther along the same shore', () => {
    const { game, sam } = crewAshore();
    const spot = inTheWater('home_knoll', DEEP_ENOUGH);
    put(sam, spot);
    // Luc landed on Cabin Roofs and stepped out. The beach is named as Sam's own shore: the water between still decides.
    const berth = landingBerth('cabin_roofs', game.canoe.hullTier);
    Object.assign(game.canoe, { position: { x: berth.x, y: 0, z: berth.z }, heading: berth.heading, beached: true, lastBeached: { ...berth, islandId: 'home_knoll' } });
    expect(distanceToHull(game, sam.position.x, sam.position.z)).toBeGreaterThan(TUNING.canoe.boardRange);
    expect(prompt(game, sam)).toBe(SWIM_OUT_PROMPT);
    // A hull on Sam's own shore, further than the swim's range, the straight way to it never deeper than a wade.
    const along = wadeableBeach(spot);
    Object.assign(game.canoe, { position: { x: along.x, y: 0, z: along.z }, beached: true, lastBeached: { ...along, heading: 0, islandId: 'cabin_roofs' } });
    expect(distanceToHull(game, sam.position.x, sam.position.z)).toBeGreaterThan(TUNING.canoe.boardRange);
    expect(prompt(game, sam)).toBe(SWIM_OUT_PROMPT);
    // Back across the water, and the swim is on again.
    Object.assign(game.canoe, { position: { x: berth.x, y: 0, z: berth.z }, heading: berth.heading, lastBeached: { ...berth, islandId: 'home_knoll' } });
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: true });
    expect(sam.mode).toBe('canoe');
    expect(sam.position).toEqual(game.canoe.position);
  });

  it('someone already aboard is told so, as before', () => {
    const { game, luc } = crewAshore();
    lucSailsOff(game);
    expect(dispatch(game, { type: 'board' }, luc.id)).toMatchObject({ ok: false, reason: 'already_aboard' });
  });
});
