/**
 * Every tree and stone on an island is a scavenge spot (Luc's bugfix list, round 2: "Any tree/collectable on island
 * should be able to count/usable for trees/rocks whatever. Example spruce: there's a bunch of trees but not usable").
 * The wild spruce, pine, birch, boulder and crag work like the placed spot of their kind: the same prompt, tool, loot
 * and ten-minute refill, one tree at a time; they count for quests; a guest uses them like the host.
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS, LOOT_TABLES, NODES, NODES_BY_ID, NODE_TYPES, TUNING, WILD_KINDS, floraMixFor } from '../src/data/index.ts';
import type { IslandId, ItemId, ToolId } from '../src/data/index.ts';
import { addPlayer, dispatch, drainEvents, selectInteractable } from '../src/sim/index.ts';
import type { GameState, PlayerState } from '../src/sim/index.ts';
import { findWildNode, wildIndex, wildNodesNear, wildNodesOn } from '../src/sim/gathering.ts';
import type { WildNode } from '../src/sim/gathering.ts';
import { ISLAND_BOULDERS, keepOutCircles, scatterIsland } from '../src/sim/scatter.ts';
import { approachTo, bodyBlocked, dressingAnchors } from '../src/sim/solids.ts';
import { islandAt, terrainHeight } from '../src/sim/world.ts';
import { toastForEvent } from '../src/client/viewmodels/toasts.ts';
import { countIn, newGame, run, standOn } from './support.ts';

/** Put a player on foot at a point. */
function putAt(player: PlayerState, x: number, z: number): void {
  player.mode = 'foot';
  player.seat = null;
  player.islandId = islandAt(x, z);
  player.position = { x, y: terrainHeight(x, z), z };
}

/**
 * Stand a player a step from a wild thing, on clear dry ground where it is what F would act on. Returns false when
 * no such place is found round it.
 */
function standBy(state: GameState, wild: WildNode, playerId = 0): boolean {
  const player = state.players[playerId];
  for (const circle of wild.circles) {
    for (const out of [0.4, 0.7, 1]) {
      for (let step = 0; step < 24; step += 1) {
        const angle = (step / 24) * Math.PI * 2;
        const x = circle.x + Math.sin(angle) * (circle.radius + out);
        const z = circle.z - Math.cos(angle) * (circle.radius + out);
        if (terrainHeight(x, z) < -TUNING.foot.wadeDepth || bodyBlocked(x, z)) continue;
        putAt(player, x, z);
        const target = selectInteractable(state, playerId);
        if (target?.kind === 'node' && target.nodeId === wild.definition.id) return true;
      }
    }
  }
  return false;
}

/** The first wild thing of a kind on an island that a player can stand by. */
function wildOf(state: GameState, islandId: IslandId, kind: WildNode['kind'], playerId = 0): WildNode {
  for (const wild of wildNodesOn(islandId)) if (wild.kind === kind && standBy(state, wild, playerId)) return wild;
  throw new Error(`no ${kind} to stand by on ${islandId}`);
}

/** Metres from a point to a wild thing's bark or stone, worked out here and not by the rules. */
const bark = (node: WildNode, x: number, z: number): number =>
  Math.min(...node.circles.map((circle) => Math.hypot(circle.x - x, circle.z - z) - circle.radius));

const giveTool = (state: GameState, toolId: ToolId): void => {
  if (!state.tools.includes(toolId)) state.tools.push(toolId);
};

/** A game ashore on Home Knoll, past the first quest, fed and rested. */
function ashore(crew = 1): GameState {
  const state = newGame(7, { crew });
  standOn(state, 'home_knoll');
  state.quests.bail_out.status = 'completed';
  state.quests.first_haul.status = 'active';
  for (const player of state.players) Object.assign(player, { hunger: 100, thirst: 100, energy: 100 });
  drainEvents(state);
  return state;
}

describe('every tree and stone counts', () => {
  it('turns every scattered spruce, pine, birch and boulder, and every crag, into a spot; scrub, reeds and sedge stay scenery', () => {
    for (const island of ISLANDS) {
      const scattered = scatterIsland(island, floraMixFor(island));
      const anchors = dressingAnchors(island);
      const wild = wildNodesOn(island.id);
      const expected = [
        ...scattered.map((placement, at) => ({ kind: placement.kind as string, id: `${island.id}.scatter.${at}` })),
        ...anchors.map((anchor, at) => ({ kind: anchor.kind as string, id: `${island.id}.dressing.${at}` })),
      ].filter((entry) => Object.hasOwn(WILD_KINDS, entry.kind));
      expect(wild.map((node) => node.definition.id), island.id).toEqual(expected.map((entry) => entry.id));
      expect(wild.map((node) => node.kind), island.id).toEqual(expected.map((entry) => entry.kind));
    }
    expect(Object.keys(WILD_KINDS).sort()).toEqual(['birch', 'boulder', 'crag', 'pine', 'spruce']);
    const counts: Record<string, number> = {};
    for (const node of wildIndex().nodes) counts[node.kind] = (counts[node.kind] ?? 0) + 1;
    // The valley as the scatter places it today: hundreds where there were 41 placed trees and outcrops.
    // The valley had { spruce: 387, pine: 104, birch: 131, boulder: 297, crag: 58 }. On the lake country:
    // - boulders 297, the same: each place is brought back to its island's own count (`ISLAND_BOULDERS` in
    //   `sim/scatter.ts`; the shore ring alone found 53, and stone is what the first knife is made of);
    // - trees 360 against 622: the scatter plants by the hectare and the 15 plans are 9.5 ha where the islands were
    //   17.7 ha (37.9 trees a hectare, 35.1 before: `tests/look/scatter.test.ts`). The woods between the places are
    //   stage 4's;
    // - crags 24 against 58: a crag ring goes by the length of a tall place's rim, and the three tall plans are
    //   0.5 to 0.95 ha where their islands were up to 5.2 ha.
    // The lore's places (`BUILD.md`, section 1) took it to these: five plans more, and the dam and the bridge no works
    // (their presets grew no tree), so trees 448 against 360 (spruce 175, pine 69, birch 116 before); boulders 326, the
    // 297 less The Beacon's 46 plus the six new counts in `ISLAND_BOULDERS`; crags 26, Dad's Lean-To's 14 for The
    // Beacon's 12.
    // The merge seated the lore's new landmarks (struck pine, blaze, drying rack, ranger's hut, red canoe, beaver dam and
    // lodge), which turned one spruce into a birch where the scatter's draws moved round their clearings, and left The
    // Cairn's bare rock and Whistle Rock without trees (LORE.md): 442 trees, six fewer (spruce 213, pine 82, birch 147).
    // Lore fix 1 left Drying Rocks bare too ("Bare granite and a drying rack", BUILD.md section 1): its 24 trees went,
    // 418 (spruce 200, pine 79, birch 139). The 22 jars moved none: measured with and without them.
    // The side lakes (wave 7) seated five plans more and moved Trout Dam's marsh to Hourglass Pond: 541 trees (spruce
    // 270, pine 90, birch 181), and boulders 354, the 326 plus the five new counts in `ISLAND_BOULDERS` (28).
    // Today's clearings keep 541 trees, with two more birches and two fewer spruces.
    expect(counts).toEqual({ spruce: 268, pine: 90, birch: 183, boulder: 354, crag: 26 });
    // 41 placed until the lore's places (`BUILD.md`, section 2) gave theirs; 49, and the side lakes' five (wave 7: a
    // spruce and four stone outcrops) make 54.
    expect(NODES.filter((node) => ['spruce', 'birch', 'stone_outcrop'].includes(node.typeId))).toHaveLength(54);
  });

  it('stands each place\'s boulders where its island had them in number, clear of the camp, the way up and every spot', () => {
    for (const island of ISLANDS) {
      const boulders = scatterIsland(island, floraMixFor(island)).filter((placement) => placement.kind === 'boulder');
      expect(boulders.length, island.id).toBe(ISLAND_BOULDERS[island.id]);
      // The ground the game needs clear: the landing's beach, the way up from it, a camp's clearing, landmarks, spots.
      const circles = keepOutCircles(island);
      for (const boulder of boulders) {
        // The shore ring keeps a boulder's middle out of a circle; one put back keeps a metre more.
        expect(circles.some((circle) => Math.hypot(circle.x - boulder.x, circle.z - boulder.z) < circle.radius), `${island.id} at ${boulder.x.toFixed(1)}, ${boulder.z.toFixed(1)}`).toBe(false);
        // Astride the waterline at the lowest, never out in the lake.
        expect(terrainHeight(boulder.x, boulder.z), island.id).toBeGreaterThanOrEqual(-0.35);
      }
    }
  });

  it('gives each a stable id of its island and its place in the seeded scatter, never one a placed spot has', () => {
    const ids = wildIndex().nodes.map((node) => node.definition.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z_]+\.(scatter|dressing)\.\d+$/);
      expect(NODES.some((node) => node.id === id)).toBe(false);
    }
    // Built again from scratch, the same ids land on the same places.
    const knoll = wildNodesOn('home_knoll');
    const again = scatterIsland(ISLANDS.find((island) => island.id === 'home_knoll')!, floraMixFor(ISLANDS.find((island) => island.id === 'home_knoll')!));
    for (const node of knoll.filter((entry) => entry.definition.id.includes('.scatter.'))) {
      const at = Number(node.definition.id.split('.')[2]);
      expect(node.definition.position).toEqual({ x: again[at].x, z: again[at].z });
    }
  });

  it('names a used tree by its id for the screen, the sound and the toasts, and lists only the placed spots', () => {
    const spruce = wildNodesOn('home_knoll').find((node) => node.kind === 'spruce')!;
    expect(NODES_BY_ID[spruce.definition.id]).toBe(spruce.definition);
    expect(spruce.definition.id in NODES_BY_ID).toBe(true);
    expect(NODES_BY_ID['home_knoll.scatter.99999']).toBeUndefined();
    expect(Object.keys(NODES_BY_ID)).toEqual(NODES.map((node) => node.id));
    expect(findWildNode('home_knoll.spruce.1')).toBeUndefined();
  });

  it('can be stood next to and used: every one of them, on foot', () => {
    const state = ashore();
    const shut = wildIndex().nodes.filter((node) => !standBy(state, node)).map((node) => node.definition.id);
    // None. The islands had two spruces on the Beacon that could not be used, one boxed in by its neighbours and one
    // against a crag that was always the nearer. On the plans of the lake country there were three, all against a
    // crag (Fire Tower Ridge's `scatter.14`, the Beacon's `scatter.32` and `scatter.70`), until the scatter kept its
    // trunks 2.5 m off a crag's rock (`CRAG_TREE_GAP`, 2026-11-15).
    expect(shut).toEqual([]);
  });
});

describe('a tree works like a spot', () => {
  it('a spruce: gum by hand, logs with the hatchet, in the words of the spruce spot', () => {
    const state = ashore();
    const spruce = wildOf(state, 'home_knoll', 'spruce');
    expect(selectInteractable(state)).toMatchObject({
      kind: 'node', nodeId: spruce.definition.id, name: 'Spruce', prompt: 'Scrape gum: Spruce', available: true, command: { type: 'scavenge' },
    });
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    const gum = countIn(state.players[0].backpack, 'spruce_gum');
    expect(gum).toBeGreaterThanOrEqual(2);
    expect(gum).toBeLessThanOrEqual(3);
    // The gum is used; the logs need the hatchet, as at the spot.
    expect(selectInteractable(state)).toMatchObject({ nodeId: spruce.definition.id, prompt: 'Spruce needs hatchet', available: false });
    expect(dispatch(state, { type: 'scavenge' })).toMatchObject({ ok: false, reason: 'missing_requirements', missing: { tools: ['hatchet'] } });
    giveTool(state, 'hatchet');
    expect(selectInteractable(state)).toMatchObject({ nodeId: spruce.definition.id, prompt: 'Chop: Spruce', available: true });
    const energy = state.players[0].energy;
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(countIn(state.players[0].backpack, 'log')).toBe(3);
    expect(state.players[0].energy).toBe(energy - NODE_TYPES.spruce.actions[1].energyCost);
  });

  it('a birch: bark with the knife, and says so without it', () => {
    const state = ashore();
    const birch = wildOf(state, 'birch_islet', 'birch');
    expect(selectInteractable(state)).toMatchObject({ nodeId: birch.definition.id, prompt: 'Birch needs stone knife', available: false });
    giveTool(state, 'stone_knife');
    expect(selectInteractable(state)).toMatchObject({ nodeId: birch.definition.id, prompt: 'Peel: Birch', available: true });
    dispatch(state, { type: 'scavenge' });
    expect(countIn(state.players[0].backpack, 'birch_bark')).toBeGreaterThanOrEqual(2);
  });

  it('a boulder and a crag: stone by hand, for the outcrop\'s effort', () => {
    const state = ashore();
    for (const [islandId, kind, name] of [['home_knoll', 'boulder', 'Boulder'], ['quarry_face', 'crag', 'Crag']] as const) {
      const before = countIn(state.players[0].backpack, 'stone');
      const stone = wildOf(state, islandId, kind);
      expect(selectInteractable(state)).toMatchObject({ nodeId: stone.definition.id, prompt: `Break: ${name}`, available: true });
      const energy = state.players[0].energy;
      dispatch(state, { type: 'scavenge' });
      const got = countIn(state.players[0].backpack, 'stone') - before;
      expect(got).toBeGreaterThanOrEqual(3);
      expect(got).toBeLessThanOrEqual(4);
      expect(state.players[0].energy).toBe(energy - NODE_TYPES.stone_outcrop.actions[0].energyCost);
    }
  });

  it('gathers at the outer tree line even after the place name drops off the HUD', () => {
    const state = ashore();
    const player = state.players[0];
    const id = 'home_knoll.scatter.106';
    putAt(player, -253.73, 1294.24);
    expect(bodyBlocked(player.position.x, player.position.z)).toBe(false);
    expect(player.position.y).toBeGreaterThan(0);
    // Walked out of First Fire. The periodic location update clears the cached name.
    player.islandId = 'home_knoll';
    expect(selectInteractable(state)).toMatchObject({ nodeId: id, available: true });
    run(state, {}, .4);
    expect(player.islandId).toBeNull();
    expect(selectInteractable(state)).toMatchObject({ nodeId: id, available: true });
    const before = countIn(player.backpack, 'stone');
    expect(dispatch(state, { type: 'scavenge' }).ok).toBe(true);
    expect(countIn(player.backpack, 'stone')).toBeGreaterThan(before);
    expect(selectInteractable(state)).not.toEqual(expect.objectContaining({ nodeId: id }));
  });

  it('a pine: logs with the hatchet and nothing by hand', () => {
    const state = ashore();
    const pine = wildOf(state, 'home_knoll', 'pine');
    expect(pine.definition.actions.map((action) => action.verb)).toEqual(['Chop']);
    expect(selectInteractable(state)).toMatchObject({ nodeId: pine.definition.id, prompt: 'Pine needs hatchet', available: false });
    giveTool(state, 'hatchet');
    expect(selectInteractable(state)).toMatchObject({ prompt: 'Chop: Pine', available: true });
    dispatch(state, { type: 'scavenge' });
    expect(countIn(state.players[0].backpack, 'log')).toBe(3);
  });

  it('every kind has the actions, tools, loot and refill of the spot it is named for', () => {
    for (const node of wildIndex().nodes) {
      const spot = NODE_TYPES[node.definition.typeId];
      for (const action of node.definition.actions) {
        expect(spot.actions).toContain(action);
        expect(LOOT_TABLES[action.lootTableId]).toBeDefined();
        expect(action.respawnDays).not.toBeNull();
      }
      expect(node.definition.reach).toBe('foot');
    }
  });

  it('refills ten minutes after it is used, one tree at a time, and the state keeps only the trees in use', () => {
    const state = ashore();
    giveTool(state, 'stone_knife');
    const first = wildOf(state, 'birch_islet', 'birch');
    dispatch(state, { type: 'scavenge' });
    expect(Object.keys(state.nodes)).toEqual([first.definition.id]);
    expect(state.nodes[first.definition.id].readyAt).toEqual([state.time + TUNING.nodes.refillSeconds]);
    // A second tree is its own: full, whatever the first one is.
    const second = wildNodesOn('birch_islet').find((node) => node.kind === 'birch' && node !== first && standBy(state, node))!;
    expect(selectInteractable(state)).toMatchObject({ nodeId: second.definition.id, prompt: 'Peel: Birch', available: true });
    expect(standBy(state, first)).toBe(false);
    state.time += TUNING.nodes.refillSeconds - 10;
    expect(standBy(state, first)).toBe(false);
    state.time += 11;
    expect(standBy(state, first)).toBe(true);
    expect(selectInteractable(state)).toMatchObject({ prompt: 'Peel: Birch', available: true });
    // The next harvest anywhere lets the refilled tree go: only the tree just used is kept.
    standBy(state, second);
    dispatch(state, { type: 'scavenge' });
    expect(Object.keys(state.nodes)).toEqual([second.definition.id]);
  });

  it('the nearest wins, a placed spot or a tree: measured from a spot\'s edge where it is solid, and from a tree\'s bark', () => {
    const state = ashore();
    const spot = NODES_BY_ID['home_knoll.spruce.1'];
    const tree = wildNodesOn('home_knoll')
      .filter((node) => node.kind === 'spruce')
      .sort((first, second) => bark(first, spot.position.x, spot.position.z) - bark(second, spot.position.x, spot.position.z))[0];
    // Walk the line from the spot to the nearest tree: at each step the nearer of everything in reach answers.
    const answers: string[] = [];
    for (let share = 0; share <= 1; share += 0.02) {
      const x = spot.position.x + (tree.definition.position.x - spot.position.x) * share;
      const z = spot.position.z + (tree.definition.position.z - spot.position.z) * share;
      if (bodyBlocked(x, z)) continue;
      putAt(state.players[0], x, z);
      const candidates = [
        ...NODES.filter((node) => node.islandId === 'home_knoll' && node.reach === 'foot')
          // A solid spot (Luc, Round 4) is used from its edge: its middle is as deep in as `approachTo` says.
          .map((node) => ({ id: node.id, distance: Math.hypot(x - node.position.x, z - node.position.z) - approachTo(node.position.x, node.position.z).depth, reach: TUNING.foot.nodeRange })),
        ...wildNodesOn('home_knoll').map((node) => ({ id: node.definition.id, distance: bark(node, x, z), reach: TUNING.nodes.wildReach })),
      ].filter((candidate) => candidate.distance <= candidate.reach).sort((first, second) => first.distance - second.distance);
      const target = selectInteractable(state);
      expect(target?.kind === 'node' ? target.nodeId : null).toBe(candidates[0]?.id ?? null);
      if (target?.kind === 'node' && answers.at(-1) !== target.nodeId) answers.push(target.nodeId);
    }
    expect(answers[0]).toBe('home_knoll.spruce.1');
    expect(answers.at(-1)).toBe(tree.definition.id);
  });

  it('a toast and a blocked press name the tree', () => {
    const state = ashore();
    const birch = wildOf(state, 'birch_islet', 'birch');
    dispatch(state, { type: 'scavenge' });
    const events = drainEvents(state);
    const blocked = events.find((event) => event.type === 'harvest_blocked')!;
    expect(blocked).toMatchObject({ nodeId: birch.definition.id });
    expect(toastForEvent(blocked, state)?.text).toBe('Birch: needs stone knife');
    const leftBehind = { type: 'item_left_behind', nodeId: birch.definition.id, itemId: 'birch_bark' as ItemId, count: 2, playerId: 0 } as const;
    expect(toastForEvent(leftBehind, state)?.text).toBe('No room: 2 x Birch bark left at the birch');
  });

  it('keeps loot that does not fit on the tree, to pick up there', () => {
    const state = ashore();
    // On Birch Islet, away from the canoe's cargo: the backpack is all there is.
    giveTool(state, 'stone_knife');
    const birch = wildOf(state, 'birch_islet', 'birch');
    const fillers: ItemId[] = ['stone', 'driftwood', 'fiber', 'clay', 'berries', 'apple', 'mushroom', 'cattail_root'];
    state.players[0].backpack = fillers.map((itemId) => ({ itemId, count: TUNING.inventory.stackSize }));
    dispatch(state, { type: 'scavenge' });
    expect(state.nodes[birch.definition.id].leftover[0].itemId).toBe('birch_bark');
    expect(selectInteractable(state)).toMatchObject({ nodeId: birch.definition.id, prompt: 'Pick up from Birch' });
  });
});

describe('quests and the crew', () => {
  it('counts what a tree gives toward a quest that asks for it, as from a spot', () => {
    const state = ashore();
    state.quests.first_haul.status = 'completed';
    state.quests.stop_the_leak.status = 'active';
    giveTool(state, 'stone_knife');
    wildOf(state, 'home_knoll', 'spruce');
    dispatch(state, { type: 'scavenge' });
    const gum = countIn(state.players[0].backpack, 'spruce_gum');
    wildOf(state, 'home_knoll', 'birch');
    dispatch(state, { type: 'scavenge' });
    const bark = countIn(state.players[0].backpack, 'birch_bark');
    expect(state.quests.stop_the_leak.progress.slice(0, 2)).toEqual([gum, bark]);
  });

  it('a guest sees the same tree, uses it like the host, and the crew shares its refill', () => {
    const state = ashore(1);
    const guestId = addPlayer(state)!.id;
    expect(guestId).toBe(1);
    Object.assign(state.players[1], { hunger: 100, thirst: 100, energy: 100 });
    const birch = wildOf(state, 'home_knoll', 'birch', guestId);
    giveTool(state, 'stone_knife');
    // The guest's own screen works it out from its copy of the state: the same answer.
    const copy = JSON.parse(JSON.stringify(state)) as GameState;
    expect(selectInteractable(copy, guestId)).toEqual(selectInteractable(state, guestId));
    expect(selectInteractable(state, guestId)).toMatchObject({ nodeId: birch.definition.id, prompt: 'Peel: Birch', available: true });
    expect(dispatch(state, { type: 'scavenge' }, guestId).ok).toBe(true);
    expect(countIn(state.players[1].backpack, 'birch_bark')).toBeGreaterThanOrEqual(2);
    expect(countIn(state.players[0].backpack, 'birch_bark')).toBe(0);
    expect(drainEvents(state)).toContainEqual({ type: 'node_depleted', nodeId: birch.definition.id, playerId: guestId });
    // The host, at the same tree, finds it used.
    expect(standBy(state, birch, 0)).toBe(false);
  });
});

describe('cheap', () => {
  it('asks one cell of a grid: at most three wild things to measure from anywhere in the valley', () => {
    let most = 0;
    for (const list of wildIndex().cells.values()) most = Math.max(most, list.length);
    expect(most).toBeLessThanOrEqual(3);
    // And the cell holds every wild thing in reach.
    for (const node of wildIndex().nodes.slice(0, 200)) {
      const circle = node.circles[0];
      for (let step = 0; step < 8; step += 1) {
        const angle = (step / 8) * Math.PI * 2;
        const x = circle.x + Math.sin(angle) * (circle.radius + TUNING.nodes.wildReach - 0.01);
        const z = circle.z - Math.cos(angle) * (circle.radius + TUNING.nodes.wildReach - 0.01);
        expect(wildNodesNear(x, z)).toContain(node);
      }
    }
  });
});
