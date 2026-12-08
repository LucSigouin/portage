/**
 * The four crafting stations in the rules, ashore since wave B (Luc, 2026-12-08: "place things down on the ground and
 * then interact with them"): the firebox, the workbench, the smoker and the forge craft for whoever stands by one set
 * down, host or guest, from what that player carries; out on the water, or walked off, they are out of reach.
 * (Before wave B they rode the canoe and crafted anywhere on the water: Luc's list, Round 3.)
 */
import { describe, expect, it } from 'vitest';
import type { PlaceableId, RecipeId } from '../src/data/index.ts';
import { accessibleStations, addPlayer, dispatch, islandAt, playerOf, selectInventory } from '../src/sim/index.ts';
import type { GameState, PlayerState } from '../src/sim/index.ts';
import { countIn, floatCanoeAt, give, newGame, standOn, teleport } from './support.ts';
import { HOME, openGround } from './ashore-support.ts';

/** Open water in the middle of the Shallows: no island within reach, no camp, no shore. */
const MID_LAKE = { x: -40, z: 1085 };

/** One recipe per station, with what it eats (put in the pack of the player who makes it) and what it makes. */
const STATIONS: { kind: PlaceableId; station: string; recipeId: RecipeId; inputs: [Parameters<typeof give>[1], number][]; makes: Parameters<typeof give>[1] }[] = [
  { kind: 'firebox', station: 'fire', recipeId: 'pitch', inputs: [['spruce_gum', 2], ['driftwood', 1]], makes: 'pitch' },
  { kind: 'workbench', station: 'bench', recipeId: 'hammer', inputs: [['scrap_metal', 2], ['driftwood', 1], ['rope', 1]], makes: 'hammer' },
  { kind: 'smoker', station: 'smoker', recipeId: 'smoked_fish', inputs: [['raw_fish', 1], ['driftwood', 1]], makes: 'smoked_fish' },
  { kind: 'forge', station: 'forge', recipeId: 'metal_sheet', inputs: [['scrap_metal', 3], ['charcoal', 1]], makes: 'metal_sheet' },
];

/** Home Knoll, the canoe at its landing, one `kind` set down on open ground with the host standing by it. */
function setDown(kind: PlaceableId): { state: GameState; spot: { x: number; z: number } } {
  const state = newGame();
  standOn(state, HOME);
  state.keyItems[kind] = 1;
  const spot = openGround(state, kind);
  expect(dispatch(state, { type: 'place_thing', itemId: kind, x: spot.x, z: spot.z, turn: 0 }).ok).toBe(true);
  return { state, spot };
}

/** Puts a player on foot on Home Knoll at a point. */
function stand(player: PlayerState, x: number, z: number): void {
  Object.assign(player, { mode: 'foot', seat: null, islandId: HOME, position: { x, y: 0, z } });
}

/** Gives a player their own pack of inputs. */
function pack(player: PlayerState, inputs: [Parameters<typeof give>[1], number][]): void {
  for (const [itemId, count] of inputs) player.backpack.push({ itemId, count } as never);
}

const has = (state: GameState, itemId: Parameters<typeof give>[1]): boolean =>
  state.tools.includes(itemId as never) || countIn(state.canoe.cargo, itemId) > 0 || state.players.some((player) => countIn(player.backpack, itemId) > 0);

describe('the stations set down', () => {
  it('stands on open water: the test point is no island', () => {
    expect(islandAt(MID_LAKE.x, MID_LAKE.z)).toBeNull();
  });

  for (const { kind, station, recipeId, inputs, makes } of STATIONS) {
    it(`the ${kind} crafts for the host who stands by it, from the pack, and not out on the water`, () => {
      const { state } = setDown(kind);
      pack(playerOf(state), inputs);
      expect(selectInventory(state).stations).toContain(station);
      expect(dispatch(state, { type: 'craft', recipeId }).ok).toBe(true);
      expect(has(state, makes)).toBe(true);
      // Carried, not set down, out on the water aboard: no such station out there now.
      const afloat = newGame();
      afloat.keyItems[kind] = 1;
      floatCanoeAt(afloat, MID_LAKE.x, MID_LAKE.z);
      for (const [itemId, count] of inputs) give(afloat, itemId, count, 'cargo');
      expect(accessibleStations(afloat, playerOf(afloat))).not.toContain(station);
      expect(dispatch(afloat, { type: 'craft', recipeId })).toMatchObject({ ok: false, reason: 'missing_requirements' });
    });

    it(`the ${kind} crafts for a guest who walks up to it`, () => {
      const { state } = setDown(kind);
      const host = playerOf(state);
      const guest = addPlayer(state)!;
      stand(guest, host.position.x + 0.6, host.position.z);
      pack(guest, inputs);
      expect(selectInventory(state, guest.id).stations).toContain(station);
      expect(dispatch(state, { type: 'craft', recipeId }, guest.id).ok).toBe(true);
      expect(has(state, makes)).toBe(true);
    });
  }

  it('reaches a player on foot by it, and not one who has walked off', () => {
    const { state, spot } = setDown('firebox');
    expect(selectInventory(state).stations).toContain('fire');
    teleport(state, HOME, spot.x + 40, spot.z + 40);
    expect(selectInventory(state).stations).not.toContain('fire');
    give(state, 'spruce_gum', 2);
    give(state, 'driftwood', 1);
    expect(dispatch(state, { type: 'craft', recipeId: 'pitch' })).toMatchObject({ ok: false, missing: { station: 'fire' } });
  });

  it('is each player\'s own reach: a guest across the island is out of reach while the host by it is not', () => {
    const { state, spot } = setDown('workbench');
    const guest = addPlayer(state)!;
    stand(guest, spot.x + 40, spot.z + 40);
    expect(accessibleStations(state, playerOf(state, 0))).toContain('bench');
    expect(accessibleStations(state, guest)).not.toContain('bench');
  });
});
