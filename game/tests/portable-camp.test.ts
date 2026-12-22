import { describe, expect, it } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, ITEMS, NPCS, RECIPES, RECIPE_IDS, TOOL_IDS, TUNING, spotPosition } from '../src/data/index.ts';
import type { IslandId, RecipeId } from '../src/data/index.ts';
import { deserialize, serialize } from '../src/save/index.ts';
import {
  CAMP_COSTS, CAMP_PACK_RANGE, CAMP_STATIONS, CAMP_USE_RANGE, FIXED_STEP, NEUTRAL_INPUT,
  addPlayer, bearingBetween, bearingVector, bodyBlocked, dispatch, drainEvents, groundHeight, islandAt, landingBerth,
  removePlayer, selectCamp, selectCraftableRecipes, selectInteractable, selectInventory, selectMeters, setConnected, step, unpackStep,
} from '../src/sim/index.ts';
import type { CampPiece, CampStation, GameState } from '../src/sim/index.ts';
import { trailDistance } from '../src/sim/footways.ts';
import { countIn, give, newGame, teleport, teleportToNode } from './support.ts';

/** Skip the crossing, but take the real step ashore from each berth. */
function land(state: GameState, islandId: IslandId): void {
  const { x, z, heading } = landingBerth(islandId, state.canoe.hullTier);
  state.canoe.position = { x, y: 0, z };
  state.canoe.heading = heading;
  for (const player of state.players) if (player.mode === 'canoe') player.heading = heading;
  expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
  expect(state.players[0].islandId).toBe(islandId);
}

function build(state: GameState, station: CampStation, playerId = 0): void {
  const cost = CAMP_COSTS[station];
  for (const { itemId, count } of cost) give(state, itemId, count, 'cargo');
  const option = selectCamp(state, playerId).options.find((entry) => entry.station === station)!;
  expect(option.blocked).toBeNull();
  expect(dispatch(state, { type: 'build_camp', station }, playerId)).toEqual({ ok: true, spent: cost, gained: [] });
  expect(state.camp.at(-1)).toEqual(option.preview);
  expect(state.canoe.cargo).toEqual([]);
}

function roundTrip(state: GameState): GameState {
  const loaded = deserialize(serialize(state, 123));
  if (!loaded.ok) throw new Error(loaded.reason);
  expect(loaded.state.camp).toEqual(state.camp);
  return loaded.state;
}

function distances(pieces: CampPiece[]): number[] {
  return pieces.flatMap(({ position }, index) => pieces.slice(0, index).map((other) =>
    Math.hypot(position!.x - other.position!.x, position!.z - other.position!.z)));
}

describe('a camp carried between islands', () => {
  it('lets the crew sleep in a portable bed, but never craft there or sleep in a packed bed', () => {
    let state = newGame();
    land(state, 'cabin_roofs');
    build(state, 'bed');
    state = roundTrip(state);
    const bed = state.camp[0].position!;
    teleport(state, 'cabin_roofs', bed.x, bed.z + 1.4);
    expect(selectInteractable(state)).toMatchObject({ kind: 'bed', command: { type: 'sleep' } });
    expect(selectInventory(state).stations).toEqual(['hands']);
    expect(dispatch(state, { type: 'sleep' })).toMatchObject({ reason: 'not_tired' });
    state.time = 21 * 60;
    expect(dispatch(state, { type: 'sleep' }).ok).toBe(true);
    expect(state.time).toBe(30 * 60);
    state.time = 43 * 60;
    expect(dispatch(state, { type: 'pack_camp', station: 'bed' }).ok).toBe(true);
    state = roundTrip(state);
    expect(dispatch(state, { type: 'sleep' })).toMatchObject({ reason: 'no_bed_in_reach' });
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    expect(dispatch(state, { type: 'sleep' }).ok).toBe(true);
  });

  it('keeps Tower Landing open and lets the walker turn between the fire ahead and berries behind', () => {
    const state = newGame();
    const islandId = 'fire_tower_ridge';
    const heading = 1.729;
    teleport(state, islandId, 566.42, -462.69);
    const walker = state.players[0];
    walker.heading = heading;
    // A camp saved on the original route. It should still work in place.
    state.camp = [
      { station: 'fire', owner: walker.id, islandId, heading, position: { x: 568.789, z: -462.312 } },
      { station: 'bench', owner: walker.id, islandId, heading, position: { x: 570.022, z: -459.09 } },
    ];
    const checkFacing = () => {
      expect(selectInteractable(state)).toMatchObject({ kind: 'bench', station: 'fire' });
      walker.heading = heading - Math.PI;
      expect(selectInteractable(state)).toMatchObject({ kind: 'node', nodeId: 'fire_tower_ridge.berry_bush.1' });
      walker.heading = heading;
    };
    checkFacing();
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    const preview = selectCamp(state).preview;
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    expect(state.camp).toEqual(preview);
    for (const { position } of preview) {
      expect(trailDistance(islandId, position.x, position.z)).toBeGreaterThanOrEqual(1.5);
    }
    checkFacing();
    for (let i = 0; i < 115; i++) step(state, { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: heading }, FIXED_STEP);
    expect(walker.position.x).toBeGreaterThan(570.5);
  });

  it('builds both starter stations at every landing without hull work, and leaves the boarding prompt available', () => {
    for (const { id } of ISLANDS) {
      const state = newGame();
      land(state, id);
      build(state, 'fire');
      build(state, 'bench');
      expect(selectInteractable(state)?.kind, id).toBe('board');
      const { position, heading } = state.players[0];
      const forward = bearingVector(heading);
      for (const piece of state.camp) {
        const { x, z } = piece.position!;
        expect(islandAt(x, z)).toBe(id);
        expect(groundHeight(x, z)).toBeGreaterThan(0);
        expect(bodyBlocked(x, z, 0.85)).toBe(false);
        expect((x - position.x) * forward.x + (z - position.z) * forward.z).toBeGreaterThan(0);
      }
      expect(distances(state.camp)[0]).toBeGreaterThan(2.3);
    }
  });

  it('crafts every tool recipe and boat materials at a bare shore, then upgrades the canoe', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    expect(selectInventory(state).stations).toEqual(['hands']);
    for (const station of CAMP_STATIONS) build(state, station);
    expect(state.canoe.attachments).toEqual([]);
    expect(state.canoe.hullTier).toBe(0);
    expect(selectInventory(state).stations).toEqual(['hands', ...CAMP_STATIONS.filter(s => s !== 'bed')]);
    const craft = (recipeId: RecipeId, count = 1): void => {
      for (const stack of RECIPES[recipeId].inputs) give(state, stack.itemId, stack.count * count);
      expect(dispatch(state, { type: 'craft', recipeId, count }).ok, recipeId).toBe(true);
    };
    expect(state.tools).toEqual(['bailing_can']);
    for (const id of RECIPE_IDS.filter((id) => ITEMS[RECIPES[id].output.itemId].category === 'tool')) {
      craft(id);
      expect(state.tools).toContain(RECIPES[id].output.itemId);
    }
    expect([...state.tools].sort()).toEqual([...TOOL_IDS].sort());
    for (const id of ['clean_water', 'smoked_fish', 'plank', 'metal_sheet', 'hardware'] as const) craft(id);
    craft('pitch', 2);
    give(state, 'birch_bark', 3);
    expect(dispatch(state, { type: 'upgrade_hull' }).ok).toBe(true);
    expect(state.canoe.hullTier).toBe(1);
  });

  it('can make both salvage tools before taking the depot bar or meeting Tink, without duplicating either', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    build(state, 'bench');
    build(state, 'forge');
    give(state, 'hammer');
    give(state, 'scrap_metal', 5);
    give(state, 'nails', 2);
    give(state, 'charcoal');
    give(state, 'wire');
    give(state, 'cloth', 3);
    give(state, 'fiber', 2);
    expect(dispatch(state, { type: 'craft', recipeId: 'pry_bar' }).ok).toBe(true);
    expect(dispatch(state, { type: 'craft', recipeId: 'hardware' }).ok).toBe(true);
    expect(dispatch(state, { type: 'craft', recipeId: 'sailcloth' })).toMatchObject({ reason: 'recipe_locked' });
    expect(dispatch(state, { type: 'craft', recipeId: 'wrench' })).toMatchObject({
      reason: 'missing_requirements', missing: { items: [{ itemId: 'sailcloth', count: 1 }] },
    });
    state.flags.wren_taught_sailcloth = true;
    expect(dispatch(state, { type: 'craft', recipeId: 'sailcloth' }).ok).toBe(true);
    expect(dispatch(state, { type: 'craft', recipeId: 'wrench' }).ok).toBe(true);
    expect(state.flags.tink_gave_wrench).toBeUndefined();
    teleportToNode(state, 'the_boathouse.tool_rack');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(countIn(state.players[0].backpack, 'rope')).toBe(2);
    const tink = spotPosition(ISLANDS_BY_ID.scrapyard_bar, NPCS.tink.spot);
    teleport(state, 'scrapyard_bar', tink.x + 1.5, tink.z);
    expect(dispatch(state, { type: 'talk', npcId: 'tink' }).ok).toBe(true);
    expect(dispatch(state, { type: 'choose_dialogue_option', optionIndex: 0 }).ok).toBe(true);
    expect(state.flags.tink_gave_wrench).toBe(true);
    expect(state.tools).toEqual(['bailing_can', 'hammer', 'pry_bar', 'wrench']);
  });

  it('limits each tool to one crew copy and never spends materials on a batch or a stale request', () => {
    for (const recipeId of RECIPE_IDS) {
      const recipe = RECIPES[recipeId];
      if (ITEMS[recipe.output.itemId].category !== 'tool') continue;
      const state = newGame(7, { crew: 2 });
      land(state, 'cabin_roofs');
      build(state, 'bench');
      build(state, 'forge');
      for (const tool of recipe.tools) give(state, tool);
      for (const input of recipe.inputs) give(state, input.itemId, input.count * 2);
      const row = () => selectCraftableRecipes(state).find((entry) => entry.recipeId === recipeId);
      expect(row(), recipeId).toMatchObject({ craftable: true, maximumCount: 1 });
      const before = structuredClone(state);
      expect(dispatch(state, { type: 'craft', recipeId, count: 2 })).toMatchObject({ reason: 'invalid_amount' });
      expect(state).toEqual(before);
      expect(dispatch(state, { type: 'craft', recipeId }).ok).toBe(true);
      expect(row()).toMatchObject({ craftable: false, alreadyOwned: true, maximumCount: 0 });
      const after = structuredClone(state);
      for (const player of state.players) {
        expect(dispatch(state, { type: 'craft', recipeId }, player.id)).toMatchObject({ reason: 'already_built' });
      }
      expect(state).toEqual(after);
    }
  });

  it('keeps a packed camp through a full backpack, boarding, a save and another landing', () => {
    let state = newGame();
    land(state, 'cabin_roofs');
    for (const station of CAMP_STATIONS) build(state, station);
    const spacing = distances(state.camp);
    give(state, 'stone', TUNING.inventory.backpackSlots * TUNING.inventory.stackSize);
    const full = structuredClone(state.players[0].backpack);
    expect(selectCamp(state)).toMatchObject({ packed: 0, placed: 5, packable: 5, packBlocked: null });
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(selectInventory(state).stations).toEqual(['hands']);
    expect(state.camp.every((piece) => !piece.position && !piece.islandId)).toBe(true);
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(false);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(false);
    state = roundTrip(state);
    land(state, 'the_boathouse');
    const before = JSON.stringify(state);
    const { preview } = selectCamp(state);
    expect(preview).toHaveLength(CAMP_STATIONS.length);
    expect(selectCamp(state).preview).toEqual(preview);
    expect(JSON.stringify(state)).toBe(before);
    expect(dispatch(state, { type: 'unpack_camp' })).toEqual({ ok: true, spent: [], gained: [] });
    expect(state.camp).toEqual(preview);
    expect(state.camp.every((piece) => piece.islandId === 'the_boathouse')).toBe(true);
    distances(state.camp).forEach((metres, index) => expect(metres).toBeCloseTo(spacing[index]));
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(false);
    expect(state.players[0].backpack).toEqual(full);
    state = roundTrip(state);
    expect(selectInventory(state).stations).toEqual(['hands', ...CAMP_STATIONS.filter(s => s !== 'bed')]);
    const forward = bearingVector(state.players[0].heading);
    for (const { position, station } of state.camp) {
      teleport(state, 'the_boathouse', position!.x - forward.x * 1.2, position!.z - forward.z * 1.2);
      expect(selectInteractable(state)).toMatchObject(station === 'bed' ? { kind: 'bed' } : { kind: 'bench', station });
    }
  });

  it('can follow the compass advice off a cramped beach with a full pack, even a short or long step', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    for (const station of CAMP_STATIONS) build(state, station);
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    land(state, 'fire_tower_ridge');
    const before = structuredClone(state);
    const advice = unpackStep(state, state.players[0]);
    expect(advice).not.toBeNull();
    expect(state).toEqual(before);
    const { heading, metres } = advice!;
    expect(heading / (Math.PI / 4)).toBeCloseTo(Math.round(heading / (Math.PI / 4)));
    for (const extra of [-.35, 0, .35]) {
      const game = structuredClone(state);
      const { x, z } = game.players[0].position;
      const input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: heading };
      for (let i = 0; i < 300; i++) {
        const p = game.players[0].position;
        if (Math.hypot(p.x - x, p.z - z) >= metres + extra - .12) break;
        step(game, input, FIXED_STEP);
      }
      for (let i = 0; i < 12; i++) step(game, NEUTRAL_INPUT, FIXED_STEP);
      const preview = selectCamp(game).preview;
      expect(preview).toHaveLength(CAMP_STATIONS.length);
      expect(dispatch(game, { type: 'unpack_camp' }).ok).toBe(true);
      expect(game.camp).toEqual(preview);
    }
  });

  it('keeps the entire camp packed on a cramped beach and finds alternate sites for an awkward layout', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    for (const station of CAMP_STATIONS) build(state, station);
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    land(state, 'fire_tower_ridge');
    const packed = structuredClone(state.camp);
    expect(selectCamp(state).unpackBlocked).toContain('clearing');
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(false);
    expect(state.camp).toEqual(packed);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    land(state, 'home_knoll');
    state.camp[1].offset = { x: 14, z: 0 };
    const plan = selectCamp(state).preview;
    expect(plan).toHaveLength(CAMP_STATIONS.length);
    expect(dispatch(state, { type: 'unpack_camp' }).ok).toBe(true);
    expect(state.camp).toEqual(plan);
    expect(Math.min(...distances(state.camp))).toBeGreaterThan(2.3);
  });

  it('refuses invalid sites, missing supplies, invalid ids and duplicates without charging', () => {
    const state = newGame();
    const command = { type: 'build_camp', station: 'fire' } as const;
    expect(dispatch(state, command).ok).toBe(false);
    land(state, 'cabin_roofs');
    give(state, 'driftwood', 2);
    give(state, 'stone', 1);
    expect(dispatch(state, command)).toMatchObject({ ok: false, reason: 'missing_requirements', missing: { items: [{ itemId: 'stone', count: 1 }] } });
    give(state, 'stone', 1, 'cargo');
    const player = state.players[0];
    const position = player.position;
    teleport(state, 'cabin_roofs', state.canoe.position.x, state.canoe.position.z);
    expect(selectCamp(state).options[0].preview).toBeNull();
    expect(dispatch(state, command).ok).toBe(false);
    player.position = position;
    player.mode = 'portage';
    expect(dispatch(state, command)).toMatchObject({ reason: 'hands_full' });
    player.mode = 'foot';
    expect(dispatch(state, { ...command, station: 'hands' as CampStation })).toMatchObject({ reason: 'unknown_id' });
    expect(countIn(player.backpack, 'driftwood')).toBe(2);
    expect(state.camp).toHaveLength(0);
    expect(dispatch(state, command).ok).toBe(true);
    expect(player.backpack).toEqual([]);
    expect(state.canoe.cargo).toEqual([]);
    give(state, 'stone', 2);
    give(state, 'driftwood', 2);
    expect(dispatch(state, command)).toMatchObject({ reason: 'already_built' });
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(dispatch(state, command)).toMatchObject({ reason: 'already_built' });
    expect(countIn(player.backpack, 'stone')).toBe(2);
    expect(state.camp).toHaveLength(1);
  });

  it('uses a station at 6 m, packs at 12 m and leaves a more distant station in place', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    build(state, 'fire');
    build(state, 'bench');
    const fire = state.camp[0].position!;
    const bench = structuredClone(state.camp[1]);
    teleport(state, 'cabin_roofs', fire.x - CAMP_USE_RANGE, fire.z);
    expect(selectInventory(state).stations).toContain('fire');
    expect(selectMeters(state).sheltered).toBe(true);
    teleport(state, 'cabin_roofs', fire.x - CAMP_USE_RANGE - 0.01, fire.z);
    expect(selectInventory(state).stations).not.toContain('fire');
    expect(selectMeters(state).sheltered).toBe(false);
    const away = bench.position!.x >= fire.x ? -1 : 1;
    teleport(state, 'cabin_roofs', fire.x + away * CAMP_PACK_RANGE, fire.z);
    expect(selectCamp(state)).toMatchObject({ packable: 1, placed: 2 });
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    expect(state.camp[0].position).toBeNull();
    expect(state.camp[1]).toEqual(bench);
    expect(selectCamp(state)).toMatchObject({ packed: 1, placed: 1, packable: 0 });
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(false);
  });

  it('lets the crew craft together, keeps separate ownership and gives a reused seat an empty camp', () => {
    let state = newGame(7, { crew: 2 });
    land(state, 'cabin_roofs');
    build(state, 'fire');
    expect(dispatch(state, { type: 'disembark' }, 1).ok).toBe(true);
    expect(selectCamp(state, 1).options[0]).toMatchObject({ inReach: true, piece: null, packable: false });
    give(state, 'dirty_water', 1, 'cargo');
    expect(dispatch(state, { type: 'craft', recipeId: 'clean_water' }, 1).ok).toBe(true);
    state.canoe.cargo = [];
    expect(dispatch(state, { type: 'pack_camp' }, 1).ok).toBe(false);
    build(state, 'fire', 1);
    build(state, 'bench', 1);
    expect(dispatch(state, { type: 'pack_camp' }, 1).ok).toBe(true);
    expect(drainEvents(state)).toContainEqual({ type: 'camp_changed', action: 'pack', stations: ['fire', 'bench'], playerId: 1 });
    setConnected(state, 1, false);
    state = roundTrip(state);
    expect(dispatch(state, { type: 'unpack_camp' }, 1)).toMatchObject({ reason: 'player_away' });
    expect(selectCamp(state, 1).packed).toBe(2);
    expect(selectCamp(state, 0).placed).toBe(1);
    expect(removePlayer(state, 1)).toBe(0);
    expect(dispatch(state, { type: 'pack_camp' }, 1)).toMatchObject({ reason: 'no_such_crewmate' });
    expect(state.pendingRewards).toEqual(CAMP_COSTS.fire);
    expect(selectCamp(state, 0)).toMatchObject({ placed: 1, packed: 1 });
    expect(addPlayer(state)?.id).toBe(1);
    expect(selectCamp(state, 1)).toMatchObject({ placed: 0, packed: 0 });
    expect(roundTrip(state).camp.every((piece) => piece.owner === 0)).toBe(true);
  });

  it('stops a walker at a placed station and frees the path as soon as it is packed', () => {
    const state = newGame();
    land(state, 'cabin_roofs');
    build(state, 'fire');
    const spot = state.camp[0].position!;
    const player = state.players[0];
    player.heading = bearingBetween(player.position.x, player.position.z, spot.x, spot.z);
    const input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: player.heading };
    const gap = () => Math.hypot(spot.x - player.position.x, spot.z - player.position.z);
    for (let frame = 0; frame < 90; frame += 1) {
      step(state, input, FIXED_STEP);
      expect(gap()).toBeGreaterThan(1.14);
    }
    expect(selectInteractable(state)).toMatchObject({ kind: 'bench', station: 'fire' });
    expect(dispatch(state, { type: 'pack_camp' }).ok).toBe(true);
    for (let frame = 0; frame < 20; frame += 1) step(state, input, FIXED_STEP);
    expect(gap()).toBeLessThan(1);
  });
});
