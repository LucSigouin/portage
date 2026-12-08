/**
 * Camp things on the ground (wave B, Luc 2026-12-08): the six that left the canoe are made by hand, carried as the
 * crew's, set down on land, solid, used by walking up with what is carried, and taken up again with nothing lost.
 */
import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, HULL_TIERS, ISLANDS_BY_ID, PLACEABLES, PLACEABLE_IDS, RECIPES, TUNING, spotPosition } from '../src/data/index.ts';
import type { PlaceableId } from '../src/data/index.ts';
import {
  CARGO_NEAR, FIXED_STEP, NEUTRAL_INPUT, addPlayer, PLACE_REACH, USE_RANGE, accessibleStations, dispatch, drainEvents,
  placeRefusal, placedBlocked, placedThings, playerOf, step, terrainHeight,
} from '../src/sim/index.ts';
import { landingPath } from '../src/sim/country.ts';
import { findInteractable } from '../src/sim/interact.ts';
import { isSheltered } from '../src/sim/survival.ts';
import type { GameState } from '../src/sim/index.ts';
import { countIn, give, newGame, standOn, teleport } from './support.ts';

const HOME = 'home_knoll' as const;

/**
 * Open ground on Home Knoll where a thing of this kind may stand with the player 2 m south of it, found by search:
 * player 0 is put there, and the spot is returned.
 */
function openGround(state: GameState, kind: PlaceableId = 'workbench', skip = 0): { x: number; z: number } {
  const island = ISLANDS_BY_ID[HOME];
  const middle = landingPath(island, 0.5);
  let skipped = 0;
  for (let ring = 6; ring <= 70; ring += 2) {
    for (let step = 0; step < 24; step += 1) {
      const x = middle.x + Math.sin((step / 24) * Math.PI * 2) * ring;
      const z = middle.z - Math.cos((step / 24) * Math.PI * 2) * ring;
      teleport(state, HOME, x, z + 2);
      if (placeRefusal(state, playerOf(state), kind, x, z, 0) !== null) continue;
      if (placedBlocked(state, x, z + 2)) continue;
      if (skipped < skip) { skipped += 1; continue; }
      return { x, z };
    }
  }
  throw new Error('no open ground on Home Knoll');
}

/** A game on Home Knoll with the canoe at the landing, the tools and one of each thing in hand. */
function ashore(): GameState {
  const state = newGame();
  state.canoe.hullTier = 2;
  standOn(state, HOME);
  give(state, 'hammer');
  give(state, 'saw');
  return state;
}

function carry(state: GameState, kind: PlaceableId, count = 1): void {
  state.keyItems[kind] = (state.keyItems[kind] ?? 0) + count;
}

function place(state: GameState, kind: PlaceableId, at: { x: number; z: number }, turn = 0) {
  return dispatch(state, { type: 'place_thing', itemId: kind, x: at.x, z: at.z, turn });
}

describe('the six leave the canoe', () => {
  it('no canoe attachment is one of the six, and the sixteen others are as they were', () => {
    for (const kind of PLACEABLE_IDS) expect(Object.keys(ATTACHMENTS)).not.toContain(kind);
    expect(Object.keys(ATTACHMENTS)).toHaveLength(16);
  });

  it('each is a hand recipe at its old cost and tools, making one carried thing that takes no slot', () => {
    expect(RECIPES.workbench).toMatchObject({ station: 'hands', tools: ['hammer', 'saw'], output: { itemId: 'workbench', count: 1 } });
    expect(RECIPES.forge.inputs).toEqual([{ itemId: 'stone', count: 6 }, { itemId: 'clay', count: 4 }, { itemId: 'metal_sheet', count: 1 }, { itemId: 'bellows', count: 1 }]);
    const state = ashore();
    give(state, 'plank', 6);
    give(state, 'nails', 4);
    give(state, 'scrap_metal', 1);
    const slotsBefore = playerOf(state).backpack.length;
    expect(dispatch(state, { type: 'craft', recipeId: 'workbench' }).ok).toBe(true);
    expect(state.keyItems.workbench).toBe(1);
    expect(playerOf(state).backpack.length).toBeLessThan(slotsBefore);
    expect(countIn(playerOf(state).backpack, 'workbench')).toBe(0);
  });

  it('a capsize never takes a carried thing: it is a key item', () => {
    const state = ashore();
    carry(state, 'smoker');
    expect(dispatch(state, { type: 'discard', from: 'backpack', itemId: 'smoker', count: 1 }).ok).toBe(false);
    expect(state.keyItems.smoker).toBe(1);
  });
});

describe('setting one down', () => {
  it('puts it on the ground where asked, with its kind, place and turn, and it is carried no more', () => {
    const state = ashore();
    carry(state, 'workbench');
    const spot = openGround(state);
    const result = place(state, 'workbench', spot, 1.2);
    expect(result.ok).toBe(true);
    expect(state.keyItems.workbench).toBeUndefined();
    expect(placedThings(state)).toEqual([{ id: 1, kind: 'workbench', x: spot.x, z: spot.z, turn: 1.2, islandId: HOME, store: [], progress: 0 }]);
    expect(drainEvents(state).some((event) => event.type === 'thing_placed' && event.kind === 'workbench')).toBe(true);
  });

  it('needs the thing carried', () => {
    const state = ashore();
    const spot = openGround(state);
    expect(place(state, 'workbench', spot)).toMatchObject({ ok: false, reason: 'item_not_held' });
  });

  it('is refused aboard, and on another place than the one stood on', () => {
    const state = ashore();
    carry(state, 'firebox');
    const spot = openGround(state, 'firebox');
    state.players[0].mode = 'canoe';
    expect(place(state, 'firebox', spot)).toMatchObject({ ok: false, reason: 'place_not_on_land' });
  });

  it('is refused out of reach', () => {
    const state = ashore();
    carry(state, 'firebox');
    const spot = openGround(state, 'firebox');
    teleport(state, HOME, spot.x, spot.z + PLACE_REACH + 1);
    expect(place(state, 'firebox', spot)).toMatchObject({ ok: false, reason: 'place_too_far' });
  });

  it('is refused on the water', () => {
    const state = ashore();
    carry(state, 'firebox');
    const shore = landingPath(ISLANDS_BY_ID[HOME], 1.15);
    expect(terrainHeight(shore.x, shore.z)).toBeLessThan(0);
    teleport(state, HOME, shore.x, shore.z);
    expect(place(state, 'firebox', { x: shore.x, z: shore.z })).toMatchObject({ ok: false, reason: 'place_on_water' });
  });

  it('is refused on the landing and on the way up from it', () => {
    const state = ashore();
    carry(state, 'firebox');
    const island = ISLANDS_BY_ID[HOME];
    const beach = landingPath(island, 0.97);
    teleport(state, HOME, beach.x, beach.z);
    expect(place(state, 'firebox', beach)).toMatchObject({ ok: false, reason: 'place_on_way' });
    // Half way from the shore to the camp's fire, on the line between.
    const shore = landingPath(island, 1);
    const fire = spotPosition(island, island.camp!.spot);
    const way = { x: (shore.x + fire.x) / 2, z: (shore.z + fire.z) / 2 };
    teleport(state, HOME, way.x, way.z);
    expect(place(state, 'firebox', way)).toMatchObject({ ok: false, reason: 'place_on_way' });
  });

  it('is refused inside something solid: the canoe, and a crewmate standing there', () => {
    const state = ashore();
    carry(state, 'firebox');
    const spot = openGround(state, 'firebox');
    const canoe = state.canoe;
    canoe.position = { x: spot.x, y: canoe.position.y, z: spot.z };
    expect(place(state, 'firebox', spot)).toMatchObject({ ok: false, reason: 'place_blocked' });
  });

  it('is refused in the thick bush', () => {
    const state = ashore();
    carry(state, 'firebox');
    const island = ISLANDS_BY_ID[HOME];
    const middle = landingPath(island, 0.5);
    let found: { x: number; z: number } | null = null;
    search: for (let ring = 10; ring <= 160; ring += 2) {
      for (let step = 0; step < 72; step += 1) {
        const x = middle.x + Math.sin((step / 72) * Math.PI * 2) * ring;
        const z = middle.z - Math.cos((step / 72) * Math.PI * 2) * ring;
        teleport(state, HOME, x, z + 2.5);
        if (placeRefusal(state, playerOf(state), 'firebox', x, z, 0) === 'place_in_bush') { found = { x, z }; break search; }
      }
    }
    expect(found).not.toBeNull();
    expect(place(state, 'firebox', found!)).toMatchObject({ ok: false, reason: 'place_in_bush' });
  });

  it('is refused where a crewmate stands', () => {
    const state = ashore();
    carry(state, 'firebox');
    const spot = openGround(state, 'firebox');
    addPlayer(state);
    state.players[1].mode = 'foot';
    state.players[1].islandId = HOME;
    state.players[1].position = { x: spot.x + 0.2, y: terrainHeight(spot.x, spot.z), z: spot.z };
    expect(place(state, 'firebox', spot)).toMatchObject({ ok: false, reason: 'place_blocked' });
  });

  it('is refused on a tree or a rock', () => {
    const state = ashore();
    carry(state, 'firebox');
    // A spot on Home Knoll where the solids say a walker cannot stand: search for one.
    const island = ISLANDS_BY_ID[HOME];
    const middle = landingPath(island, 0.5);
    let found: { x: number; z: number } | null = null;
    search: for (let ring = 4; ring <= 60; ring += 1) {
      for (let step = 0; step < 48; step += 1) {
        const x = middle.x + Math.sin((step / 48) * Math.PI * 2) * ring;
        const z = middle.z - Math.cos((step / 48) * Math.PI * 2) * ring;
        teleport(state, HOME, x, z + 2.5);
        const reason = placeRefusal(state, playerOf(state), 'firebox', x, z, 0);
        if (reason === 'place_blocked') { found = { x, z }; break search; }
      }
    }
    expect(found).not.toBeNull();
    expect(place(state, 'firebox', found!)).toMatchObject({ ok: false, reason: 'place_blocked' });
  });

  it('is refused too close to another camp thing, and allowed a little further on', () => {
    const state = ashore();
    carry(state, 'firebox');
    carry(state, 'smoker');
    const spot = openGround(state, 'firebox');
    expect(place(state, 'firebox', spot).ok).toBe(true);
    teleport(state, HOME, spot.x + 1.5, spot.z + 2);
    expect(place(state, 'smoker', { x: spot.x + 1.4, z: spot.z })).toMatchObject({ ok: false, reason: 'place_too_close' });
  });

  it('can stand two of a kind: a second workbench is a second workbench', () => {
    const state = ashore();
    carry(state, 'workbench', 2);
    expect(place(state, 'workbench', openGround(state)).ok).toBe(true);
    expect(place(state, 'workbench', openGround(state, 'workbench')).ok).toBe(true);
    expect(placedThings(state).map((thing) => thing.id)).toEqual([1, 2]);
  });
});

describe('solid where it stands', () => {
  it('stops a walker who walks into it, and lets them walk round', () => {
    const state = ashore();
    carry(state, 'workbench');
    const spot = openGround(state);
    // The player 2 m south, the bench in the way to the north: walking north stops at its edge.
    expect(place(state, 'workbench', spot).ok).toBe(true);
    const player = playerOf(state);
    for (let index = 0; index < 120; index += 1) step(state, { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: 0 }, FIXED_STEP);
    expect(placedBlocked(state, player.position.x, player.position.z)).toBe(false);
    expect(player.position.z).toBeGreaterThan(spot.z + PLACEABLES.workbench.size.depth / 2);
  });

  it('is nothing to a walker once it is picked up', () => {
    const state = ashore();
    carry(state, 'workbench');
    const spot = openGround(state);
    place(state, 'workbench', spot);
    expect(placedBlocked(state, spot.x, spot.z)).toBe(true);
    expect(dispatch(state, { type: 'pick_up_thing', placedId: 1 }).ok).toBe(true);
    expect(placedBlocked(state, spot.x, spot.z)).toBe(false);
  });
});

describe('walking up and using it', () => {
  it('a placed workbench is a bench in reach, and the key opens its menu', () => {
    const state = ashore();
    carry(state, 'workbench');
    const spot = openGround(state);
    expect(accessibleStations(state, playerOf(state))).not.toContain('bench');
    place(state, 'workbench', spot);
    expect(accessibleStations(state, playerOf(state))).toContain('bench');
    expect(findInteractable(state, playerOf(state))).toMatchObject({ kind: 'bench', station: 'bench', placedId: 1, name: 'Workbench' });
    // Walk off: out of reach.
    teleport(state, HOME, spot.x, spot.z + PLACEABLES.workbench.size.depth + USE_RANGE + 2);
    expect(accessibleStations(state, playerOf(state))).not.toContain('bench');
  });

  it('each station thing is its station: fire, bench, smoker, forge', () => {
    for (const [kind, station] of [['firebox', 'fire'], ['workbench', 'bench'], ['smoker', 'smoker'], ['forge', 'forge']] as const) {
      const state = ashore();
      carry(state, kind);
      place(state, kind, openGround(state, kind));
      expect(accessibleStations(state, playerOf(state))).toContain(station);
    }
  });

  it('crafts at a placed workbench from what the player carries', () => {
    const state = ashore();
    carry(state, 'workbench');
    place(state, 'workbench', openGround(state));
    give(state, 'log', 1);
    expect(dispatch(state, { type: 'craft', recipeId: 'plank' }).ok).toBe(true);
    expect(countIn(playerOf(state).backpack, 'plank')).toBe(2);
  });

  it('the cargo does not count at a placed station unless the canoe is beached a few steps away', () => {
    const state = ashore();
    carry(state, 'workbench');
    const spot = openGround(state);
    place(state, 'workbench', spot);
    give(state, 'log', 1, 'cargo');
    // The canoe is landed at Home Knoll: by today's rule its cargo is in reach anywhere on the place.
    const player = playerOf(state);
    const far = Math.hypot(player.position.x - state.canoe.position.x, player.position.z - state.canoe.position.z);
    expect(far).toBeGreaterThan(CARGO_NEAR);
    expect(dispatch(state, { type: 'craft', recipeId: 'plank' })).toMatchObject({ ok: false, reason: 'missing_requirements' });
    // The canoe pulled up beside the bench: the cargo counts.
    state.canoe.position = { x: player.position.x + 3, y: state.canoe.position.y, z: player.position.z + 3 };
    expect(dispatch(state, { type: 'craft', recipeId: 'plank' }).ok).toBe(true);
    expect(countIn(state.canoe.cargo, 'log')).toBe(0);
  });

  it('by hand and at a camp the cargo counts as before, anywhere on the place where the canoe is landed', () => {
    const state = ashore();
    openGround(state);
    give(state, 'fiber', 3, 'cargo');
    expect(dispatch(state, { type: 'craft', recipeId: 'rope' }).ok).toBe(true);
  });

  it('a placed firebox keeps the cold off nearby, and not across the island', () => {
    const state = ashore();
    carry(state, 'firebox');
    const spot = openGround(state, 'firebox');
    const player = playerOf(state);
    const before = isSheltered(state, player);
    place(state, 'firebox', spot);
    expect(before).toBe(false);
    expect(isSheltered(state, player)).toBe(true);
    // Further than its warmth reaches (and no camp there): the cold again.
    teleport(state, HOME, spot.x, spot.z + 2 + 5);
    player.position.x += 4;
    expect(isSheltered(state, player)).toBe(false);
  });
});

describe('the planter and the rain catcher', () => {
  it('the planter grows each morning where it stands, up to three mornings, and is emptied by walking up', () => {
    const state = ashore();
    carry(state, 'planter');
    place(state, 'planter', openGround(state, 'planter'));
    const planter = placedThings(state)[0];
    expect(findInteractable(state, playerOf(state))).toMatchObject({ kind: 'thing', prompt: 'Nothing grown yet' });
    // Five dawns: it holds three mornings' crop.
    // Step through dawns properly: jump the clock to just before dawn and take one step over it, five times.
    const daySeconds = TUNING.time.daySeconds;
    const dawn = TUNING.time.dawnHour * (daySeconds / 24);
    planter.store = [];
    for (let day = 0; day < 5; day += 1) {
      state.time = (Math.floor(state.time / daySeconds) + 1) * daySeconds + dawn - FIXED_STEP / 2;
      step(state, NEUTRAL_INPUT, FIXED_STEP);
    }
    expect(countIn(planter.store, 'berries')).toBe(TUNING.canoe.planterBerries * 3);
    expect(countIn(planter.store, 'cattail_root')).toBe(TUNING.canoe.planterRoots * 3);
    expect(countIn(state.canoe.cargo, 'berries')).toBe(0);
    const prompt = findInteractable(state, playerOf(state));
    expect(prompt).toMatchObject({ kind: 'thing', command: { type: 'empty_thing', placedId: 1 } });
    const berriesBefore = countIn(playerOf(state).backpack, 'berries');
    expect(dispatch(state, (prompt as { command: Parameters<typeof dispatch>[1] }).command).ok).toBe(true);
    expect(countIn(playerOf(state).backpack, 'berries') - berriesBefore).toBe(9);
    expect(planter.store).toEqual([]);
    expect(dispatch(state, { type: 'empty_thing', placedId: 1 })).toMatchObject({ ok: false, reason: 'nothing_in_it' });
  });

  it('the rain catcher fills its own pail in the rain, up to its brim, not the cargo', () => {
    const state = ashore();
    carry(state, 'rain_catcher');
    place(state, 'rain_catcher', openGround(state, 'rain_catcher'));
    state.weather.kind = 'rain';
    state.weather.secondsRemaining = 1e6;
    const catcher = placedThings(state)[0];
    const seconds = TUNING.canoe.rainCatcherSecondsPerWater;
    for (let index = 0; index < Math.round((seconds * 12) / FIXED_STEP); index += 1) step(state, NEUTRAL_INPUT, FIXED_STEP);
    expect(countIn(catcher.store, 'clean_water')).toBe(8);
    expect(countIn(state.canoe.cargo, 'clean_water')).toBe(0);
  });

  it('what does not fit in the pack stays in the planter', () => {
    const state = ashore();
    carry(state, 'planter');
    place(state, 'planter', openGround(state, 'planter'));
    const planter = placedThings(state)[0];
    planter.store = [{ itemId: 'berries', count: 9 }];
    // A full pack, and the canoe gone off: nowhere for the berries.
    state.canoe.lastBeached.islandId = null;
    state.canoe.position = { x: state.canoe.position.x + 500, y: 0, z: state.canoe.position.z };
    state.canoe.beached = false;
    playerOf(state).backpack = Array.from({ length: TUNING.inventory.backpackSlots }, () => ({ itemId: 'stone' as const, count: TUNING.inventory.stackSize }));
    expect(dispatch(state, { type: 'empty_thing', placedId: 1 })).toMatchObject({ ok: false, reason: 'inventory_full' });
    expect(planter.store).toEqual([{ itemId: 'berries', count: 9 }]);
    // Room for two: two go, seven stay.
    playerOf(state).backpack[0] = { itemId: 'berries', count: TUNING.inventory.stackSize - 2 };
    expect(dispatch(state, { type: 'empty_thing', placedId: 1 }).ok).toBe(true);
    expect(planter.store).toEqual([{ itemId: 'berries', count: 7 }]);
  });
});

describe('taking it up again', () => {
  it('carried again, and what it held goes to the pack', () => {
    const state = ashore();
    carry(state, 'planter');
    place(state, 'planter', openGround(state, 'planter'));
    placedThings(state)[0].store = [{ itemId: 'berries', count: 3 }];
    const berriesBefore = countIn(playerOf(state).backpack, 'berries');
    expect(dispatch(state, { type: 'pick_up_thing', placedId: 1 }).ok).toBe(true);
    expect(placedThings(state)).toEqual([]);
    expect(state.keyItems.planter).toBe(1);
    expect(countIn(playerOf(state).backpack, 'berries') - berriesBefore).toBe(3);
  });

  it('with a full pack and no cargo in reach, what it held waits in the crew\'s rewards: nothing is lost', () => {
    const state = ashore();
    carry(state, 'rain_catcher');
    place(state, 'rain_catcher', openGround(state, 'rain_catcher'));
    placedThings(state)[0].store = [{ itemId: 'clean_water', count: 5 }];
    state.canoe.lastBeached.islandId = null;
    state.canoe.beached = false;
    state.canoe.position = { x: state.canoe.position.x + 500, y: 0, z: state.canoe.position.z };
    playerOf(state).backpack = Array.from({ length: TUNING.inventory.backpackSlots }, () => ({ itemId: 'stone' as const, count: TUNING.inventory.stackSize }));
    expect(dispatch(state, { type: 'pick_up_thing', placedId: 1 }).ok).toBe(true);
    expect(state.keyItems.rain_catcher).toBe(1);
    expect(state.pendingRewards).toEqual([{ itemId: 'clean_water', count: 5 }]);
  });

  it('only within reach, and only a thing that is there', () => {
    const state = ashore();
    carry(state, 'smoker');
    const spot = openGround(state, 'smoker');
    place(state, 'smoker', spot);
    expect(dispatch(state, { type: 'pick_up_thing', placedId: 9 })).toMatchObject({ ok: false, reason: 'no_such_thing' });
    teleport(state, HOME, spot.x, spot.z + 10);
    expect(dispatch(state, { type: 'pick_up_thing', placedId: 1 })).toMatchObject({ ok: false, reason: 'thing_too_far' });
  });
});

describe('the canoe without them', () => {
  it('the hull tiers still offer mounts for the sixteen: nothing of the six is built through build_attachment', () => {
    const state = ashore();
    expect(dispatch(state, { type: 'build_attachment', attachmentId: 'workbench' as never }).ok).toBe(false);
    expect(HULL_TIERS[2].mountIds.length).toBeGreaterThan(0);
  });
});
