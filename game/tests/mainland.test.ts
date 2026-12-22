/**
 * The mainland's book-keeping (stage 5 of the lake country).
 *
 * - A canoe may be beached on any shore. Away from every place its beach has no name: `lastBeached.islandId` is
 *   null, and everything that reads it copes.
 * - A fail (a collapse) puts you at the camp you slept at, by its own landing; with the canopy, where the canoe was
 *   last beached, named or not.
 * - A capsize washes you to the nearest landing on the lake you went under on, never across land to another lake.
 * - Swimming out asks "can I wade to the hull", not what the shore is called.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../src/data/country.ts';
import { ISLANDS, TUNING } from '../src/data/index.ts';
import type { IslandId } from '../src/data/index.ts';
import { addPlayer, dispatch, drainEvents, landingBerth, selectInteractable, selectInventory, selectMap, setConnected, SWIM_OUT_PROMPT, terrainHeight } from '../src/sim/index.ts';
import type { GameState } from '../src/sim/index.ts';
import { distanceToHull } from '../src/sim/interact.ts';
import { canoeLandedHere } from '../src/sim/inventory.ts';
import { beachCanoe } from '../src/sim/canoe.ts';
import { islandAt, islandLanding } from '../src/sim/world.ts';
import { afloatIn, bareShores, placesOn, twoBareShores } from './mainland-support.ts';
import type { BareShore } from './mainland-support.ts';
import { build, floatCanoeAt, give, newGame, run, runUntilFail, standOn } from './support.ts';

/** Paddle onto a bare shore of the Reach until the hull grounds. */
function beachOn(state: GameState, shore: BareShore): void {
  floatCanoeAt(state, shore.afloat.x, shore.afloat.z, shore.heading);
  for (let second = 0; second < 20 && !state.canoe.beached; second += 1) run(state, { paddle: 1 }, 1);
}

function capsizeAt(state: GameState, x: number, z: number) {
  floatCanoeAt(state, x, z);
  state.canoe.waterLevel = TUNING.canoe.capsizeLevel;
  return runUntilFail(state, {}, 5);
}

describe('beached on the mainland, no place near', () => {
  it('the beach has no name, and the rules cope: step out, reach the cargo beside the hull, launch again', () => {
    const state = newGame();
    beachOn(state, bareShores()[0]);
    expect(state.canoe.beached).toBe(true);
    expect(state.canoe.lastBeached.islandId).toBeNull();
    expect(selectMap(state).markers.find((marker) => marker.kind === 'respawn')).toMatchObject({ islandId: 'home_knoll' });

    expect(dispatch(state, { type: 'disembark' })).toMatchObject({ ok: true });
    const player = state.players[0];
    expect(player.mode).toBe('foot');
    expect(player.islandId).toBeNull();
    expect(selectMap(state).markers.find((marker) => marker.kind === 'canoe')).toMatchObject({ islandId: null });
    // No place, so no "anywhere on the island": the cargo is reached beside the hull, as on any shore.
    expect(canoeLandedHere(state, player)).toBe(false);
    expect(selectInventory(state).cargoAccessible).toBe(true);
    give(state, 'driftwood', 3);
    expect(dispatch(state, { type: 'stow_backpack' })).toMatchObject({ ok: true });

    expect(dispatch(state, { type: 'board' })).toMatchObject({ ok: true });
    run(state, { paddle: -1 }, 8);
    expect(state.canoe.beached).toBe(false);
  });

  it('a collapse under the canopy wakes you there: the event names no place', () => {
    const state = newGame();
    state.canoe.hullTier = 2;
    build(state, 'canopy', 'outrigger_port');
    beachOn(state, bareShores(0)[0]);
    expect(state.canoe.lastBeached.islandId).toBeNull();
    expect(dispatch(state, { type: 'disembark' })).toMatchObject({ ok: true });
    // Read after stepping out: the hull may slide a centimetre or two on past where it first grounds while the paddle
    // still pushes (1.6 cm on the shore at 23 degrees), and stepping out pulls it up where it lies.
    const beachedAt = { ...state.canoe.lastBeached };
    state.players[0].hunger = 0;
    state.players[0].energy = 1;
    const events = runUntilFail(state, {}, 10);
    expect(events.find((event) => event.type === 'washed_ashore')).toMatchObject({ cause: 'exhausted', islandId: null });
    expect(state.canoe.beached).toBe(true);
    expect(Math.hypot(state.canoe.position.x - beachedAt.x, state.canoe.position.z - beachedAt.z)).toBeLessThan(0.01);
    expect(state.players[0].mode).toBe('foot');
    expect(distanceToHull(state, state.players[0].position.x, state.players[0].position.z)).toBeLessThan(TUNING.canoe.boardRange);
  });
});

describe('beached beside a place, a little way along its shore', () => {
  it('is still beached at the place: its cargo is in reach from the camp, as on the islands', () => {
    // A spot in the shallows 25 to 35 m from a place's landing that `islandAt` does not call the place's.
    let found: { placeId: IslandId; x: number; z: number } | null = null;
    for (const place of ISLANDS) {
      const shore = islandLanding(place.id).shore;
      for (let away = 25; away <= 35 && !found; away += 2.5) {
        for (let angle = 0; angle < 2 * Math.PI && !found; angle += 0.05) {
          const [x, z] = [shore.x + Math.sin(angle) * away, shore.z - Math.cos(angle) * away];
          const height = terrainHeight(x, z);
          if (height < -0.05 && height > -0.3 && islandAt(x, z) === null) found = { placeId: place.id, x, z };
        }
      }
      if (found) break;
    }
    expect(found).not.toBeNull();
    const state = newGame();
    floatCanoeAt(state, found!.x, found!.z);
    beachCanoe(state);
    expect(state.canoe.lastBeached.islandId).toBe(found!.placeId);
  });
});

describe('capsize returns to the last island visited', () => {
  for (const water of COUNTRY.waters) {
    it(`${water.kind} water ${water.id}: a closer shore cannot replace the last stop`, () => {
      const state = newGame();
      const spot = afloatIn(water.id);
      const previous = placesOn(water.id).includes('home_knoll') ? 'cabin_roofs' : 'home_knoll';
      standOn(state, previous);
      const events = capsizeAt(state, spot.x, spot.z);
      expect(state.statistics.fails).toBe(1);
      expect(state.canoe.beached).toBe(true);
      const player = state.players[0];
      expect(player.mode).toBe('foot');
      expect(terrainHeight(player.position.x, player.position.z)).toBeGreaterThanOrEqual(-TUNING.foot.disembarkDepth);
      expect(distanceToHull(state, player.position.x, player.position.z)).toBeLessThan(TUNING.canoe.boardRange);
      expect(events.find(e => e.type === 'washed_ashore')).toMatchObject({ cause: 'capsized', islandId: previous });
      const berth = landingBerth(previous, state.canoe.hullTier);
      expect(Math.hypot(state.canoe.position.x - berth.x, state.canoe.position.z - berth.z)).toBeLessThan(0.01);
      expect(player.islandId).toBe(previous);
    });
  }

  it('the country has side waters, and each holds one place since the side lakes (so a capsize there wakes you at its landing)', () => {
    // Until wave 7 none held a place and the portage-end rule was what they got (the loop above still holds that rule
    // for any water with no place).
    const side = COUNTRY.waters.filter((water) => water.kind === 'side');
    expect(side.length).toBe(5);
    expect(side.map((water) => placesOn(water.id))).toEqual([['heron_marsh'], ['blue_burn'], ['plane_bay'], ['boom_bay'], ['leaning_pine']]);
  });
});

describe('swim out, with no island names to go by', () => {
  it('left wading off a bare shore, the canoe beached on a bare shore across the water: F offers the swim', () => {
    const game = newGame(7);
    const [here, there] = twoBareShores();
    beachOn(game, there);
    expect(game.canoe.lastBeached.islandId).toBeNull();
    const sam = addPlayer(game)!;
    setConnected(game, sam.id, true, true);
    Object.assign(sam, { mode: 'foot', seat: null, islandId: null, position: { x: here.wade.x, y: terrainHeight(here.wade.x, here.wade.z), z: here.wade.z } });
    drainEvents(game);
    expect(distanceToHull(game, sam.position.x, sam.position.z)).toBeGreaterThan(TUNING.canoe.boardRange);
    expect(selectInteractable(game, sam.id)?.prompt ?? null).toBe(SWIM_OUT_PROMPT);
    expect(dispatch(game, { type: 'board' }, sam.id)).toMatchObject({ ok: true });
    expect(sam.mode).toBe('canoe');
  });
});
