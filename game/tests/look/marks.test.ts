/**
 * The marks drawn over the world (`look/marks.ts`): which stand, and which do not.
 *
 * Round 7, from the play testers' notes: no mark on a landing (Luc: "remove the red flags for the islands"),
 * and an island's name only once the island is on the crew's chart ("the moment the island becomes charted is
 * when it's name should appear"): the map's own rule, `islandCharted` in `sim/charted.ts`.
 *
 * The marks are sprites with a drawn canvas each. Here the canvas is a stand-in with no pen, so nothing is
 * drawn: these tests ask only which sprites exist and which are shown.
 */
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ISLANDS, ISLANDS_BY_ID, NPCS, NPC_IDS, TUNING } from '../../src/data/index.ts';
import type { IslandDefinition, IslandId, NodeTypeId } from '../../src/data/index.ts';
import { LOOT_POOL, Marks, islandNameOpacity } from '../../src/look/marks.ts';
import { islandCharted, selectMap } from '../../src/sim/index.ts';
import type { GameState } from '../../src/sim/index.ts';
import { createRig } from '../net/rig.ts';
import { build, floatCanoeAt, newGame, run } from '../support.ts';

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const islandAnchors = () => ISLANDS.map((island) => ({ id: island.id, text: island.name, x: island.center.x, y: island.peakHeight + 8, z: island.center.z }));
const survivorAnchors = () => NPC_IDS.map((npcId, index) => ({ text: NPCS[npcId].name, x: 5000 + index * 100, y: 2, z: 5000 }));

const cameraAt = (x: number, y: number, z: number): THREE.PerspectiveCamera => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 6000);
  camera.position.set(x, y, z);
  return camera;
};
const shown = (marks: Marks): THREE.Object3D[] => marks.scene.children.filter((child) => child.visible);

describe('the marks over the world: no mark on a landing', () => {
  it('fades a supply behind the walker and restores it again as the camera turns', () => {
    const marks = new Marks([], []);
    const boots = { x: 0, y: 0, z: 0 };
    const camp = [{ x: 0, y: 1.2, z: -3 }, { x: 3, y: 1.2, z: -3 }];
    const camera = cameraAt(0, 1.2, 6);
    const aim = () => {
      camera.lookAt(0, 1.2, 0);
      camera.updateMatrixWorld();
      marks.update(camera, boots, false, camp, true, false, () => true);
    };
    aim();
    expect(shown(marks)).toHaveLength(1);
    // The turn reveals the first find. The second has passed the right edge (NDC x=1.21).
    camera.position.set(6, 1.2, 0);
    aim();
    expect(shown(marks).map((sprite) => sprite.position.x)).toEqual([0]);
    camera.position.set(8, 1.2, 0);
    aim();
    expect(shown(marks)).toHaveLength(2);
    marks.dispose();
  });
  it('holds a name for each survivor, the loot ticks, a name for each place once it is found, and nothing else', () => {
    const marks = new Marks(islandAnchors(), survivorAnchors());
    // Was ISLANDS.length more from the start: a place's tag is painted only once its place is on the crew's map.
    expect(marks.scene.children.length).toBe(NPC_IDS.length + LOOT_POOL);
    const eye = { x: 0, y: 30, z: 0 };
    marks.update(cameraAt(0, 30, 0), eye, true, [], true, true, () => true);
    expect(marks.scene.children.length).toBe(ISLANDS.length + NPC_IDS.length + LOOT_POOL);
    marks.dispose();
  });

  it('shows nothing but island names to a paddler afloat with no loot in sight', () => {
    const islands = islandAnchors();
    const marks = new Marks(islands, survivorAnchors());
    const home = islands[0]!;
    // Afloat 150 m off the first island: the old pennant stood on every landing within 420 m.
    const subject = { x: home.x + 150, y: 0, z: home.z };
    marks.update(cameraAt(subject.x + 8, 5, subject.z), subject, true, [], true, true, () => true);
    // The place names are added after the survivors' tags and the loot ticks, as each is first drawn.
    const names = new Set(marks.scene.children.slice(NPC_IDS.length + LOOT_POOL));
    const visible = shown(marks);
    expect(visible.length).toBeGreaterThan(0);
    for (const sprite of visible) expect(names.has(sprite)).toBe(true);
    marks.dispose();
  });
});

describe('field sketches over finds', () => {
  const eye = cameraAt(0, 1.2, 6);
  eye.updateMatrixWorld();
  const subject = { x: 0, y: 0, z: 0 };
  const at = (typeId: NodeTypeId, screenX: number, depth = 12, screenY = 0) => ({
    typeId, x: screenX * depth / eye.projectionMatrix.elements[0], z: 6 - depth,
    y: 1.2 + screenY * depth / eye.projectionMatrix.elements[5],
  });
  const names = (marks: Marks) => shown(marks).map((child) => child.name);

  it('keeps a pinned outcrop distinct from clay, even when it would normally be a distant tip', () => {
    const marks = new Marks([], []);
    const clay = at('clay_bank', -.32);
    const stone = { ...at('stone_outcrop', .36, 46), pinned: true };
    marks.update(eye, subject, false, [clay, at('spruce', .36), stone], true, false, () => false);
    expect(names(marks)).toEqual(['pin-stone', 'clay']);
    const [pin, bank] = shown(marks);
    expect(pin.scale.y).toBeGreaterThan(bank.scale.y);
    stone.pinned = false;
    marks.update(eye, subject, false, [clay, stone], true, false, () => false);
    expect(names(marks)).toEqual(['clay', 'tip']);
    marks.update(eye, subject, false, [{ ...at('spruce', -.32), gum: true }, at('birch', .36)], true, false, () => false);
    expect(names(marks)).toEqual(['gum', 'bark']);
    marks.dispose();
  });

  it('gives one-off finds first claim, then the nearest clear supplies and only two faint distant tips', () => {
    const marks = new Marks([], []);
    const shore = [
      at('spruce', .26), at('berry_bush', -.27), at('stone_outcrop', .46), at('clay_bank', -.49),
      at('message_bottle', .26, 22), // behind the spruce, on exactly the same sightline
      at('cattail_stand', -.16, 42), at('driftwood_pile', .61, 42), at('apple_tree', -.72, 42),
    ];
    marks.update(eye, subject, false, shore, true, false, () => false);
    expect(names(marks)).toEqual(['letter', 'berries', 'stone', 'tip', 'tip']);
    const sprites = shown(marks) as THREE.Sprite[];
    expect(sprites[0].position.toArray()).toEqual([shore[4].x, shore[4].y, shore[4].z]);
    expect(sprites[3].material.opacity).toBeLessThan(sprites[0].material.opacity);
    expect(sprites[3].scale.y).toBeLessThan(sprites[0].scale.y);
    marks.update(eye, subject, false, shore, false, false, () => false);
    expect(shown(marks)).toHaveLength(0);
    marks.dispose();
  });

  it('keeps the first jar glint and bench clear, including the jar reading state', () => {
    const marks = new Marks([], []);
    const note = at('message_bottle', -.32);
    const bench = at('spruce', .33);
    const ready = [note, at('apple_tree', -.35), at('berry_bush', .36), at('fishing_spot', .63)];
    marks.update(eye, subject, false, ready, true, false, () => false, { note, bench, gleam: 1 });
    expect(names(marks)).toEqual(['fish', 'note', 'gleam', 'bench']);
    marks.update(eye, subject, false, [note], true, false, () => false, { note, bench: null, gleam: 0, reading: true });
    expect(shown(marks)).toHaveLength(0);
    marks.dispose();
  });

  it('groups neighbouring garden beds until the view separates them or the closest one is picked', () => {
    const marks = new Marks([], []);
    const near = at('garden_bed', .52, 12);
    const far = at('garden_bed', .51, 19, .16);
    marks.update(eye, subject, false, [near, far], true, false, () => false);
    expect(names(marks)).toEqual(['leaf']);
    expect(shown(marks)[0].position.z).toBe(near.z);
    marks.update(eye, subject, false, [near, at('garden_bed', .76, 19, .16)], true, false, () => false);
    expect(names(marks)).toEqual(['leaf', 'leaf']);
    marks.update(eye, subject, false, [far], true, false, () => false);
    expect(names(marks)).toEqual(['leaf']);
    expect(shown(marks)[0].position.z).toBe(far.z);
    marks.dispose();
  });

  it('keeps name slips, compass and margins clear without using up slots offscreen or behind the eye', () => {
    const marks = new Marks(
      [{ ...at('cache', -.36, 150), id: 'home_knoll', text: 'First Fire' }],
      [{ ...at('cache', .35), text: 'Wren' }],
    );
    const supplies = [
      at('birch', .7, -3), at('berry_bush', 1.2), at('clay_bank', -.995),
      at('stone_outcrop', .14, 12, .8), at('cattail_stand', -.36), at('crate', .35),
      at('rain_barrel', .66), at('garden_bed', -.7), at('mushroom_log', 0),
    ];
    marks.update(eye, subject, true, supplies, true, true, () => true);
    expect(names(marks).filter(Boolean)).toEqual(['water', 'leaf', 'mushroom']);
    expect(shown(marks)).toHaveLength(5);
    marks.dispose();
  });

  it('retains distant cues afloat and clears them beyond reach on shore', () => {
    const marks = new Marks([], []);
    const buoy = at('wreck_buoy', .22, 64);
    marks.update(eye, subject, true, [buoy], true, false, () => false);
    expect(names(marks)).toEqual(['tip']);
    marks.update(eye, subject, false, [buoy], true, false, () => false);
    expect(names(marks)).toEqual([]);
    marks.dispose();
  });

  it('shares each drawing across sprites, reuses it after a turn, and frees even inactive textures once', () => {
    const marks = new Marks([], []);
    const draw = (a: NodeTypeId, b: NodeTypeId) => {
      marks.update(eye, subject, false, [at(a, -.25), at(b, .25)], true, false, () => false);
      return (shown(marks) as THREE.Sprite[]).map((s) => s.material.map!);
    };
    const [log, wood] = draw('spruce', 'driftwood_pile');
    expect(log).toBe(wood);
    const [tools, reeds] = draw('cache', 'cattail_stand');
    expect(names(marks)).toEqual(['cache', 'reed']);
    expect(new Set([tools, reeds, log]).size).toBe(3);
    const disposals = [tools, reeds, log].map((texture) => vi.spyOn(texture, 'dispose'));
    expect(draw('spruce', 'birch')[0]).toBe(log);
    draw('beacon_lamp', 'apple_tree');
    expect(names(marks)).toEqual(['fire', 'apple']);
    marks.dispose();
    for (const spy of disposals) expect(spy).toHaveBeenCalledTimes(1);
  });
});

/** The islands whose name is drawn for an eye `metres` from the name of `island`, aboard, with this state's chart. */
function namesDrawn(marks: Marks, state: GameState, island: IslandDefinition, metres: number, atShore = true): IslandId[] {
  const eye = { x: island.center.x + metres, y: island.peakHeight + 8, z: island.center.z };
  marks.update(cameraAt(eye.x, eye.y, eye.z), eye, true, [], true, atShore, (islandId) => islandCharted(state, islandId));
  return marks.namesShown();
}

/** A spot `metres` from the middle of `island`, on the line toward the first island. */
function spotOff(island: IslandDefinition, metres: number): { x: number; z: number } {
  const home = ISLANDS[0]!.center;
  const length = Math.hypot(home.x - island.center.x, home.z - island.center.z);
  return { x: island.center.x + ((home.x - island.center.x) / length) * metres, z: island.center.z + ((home.z - island.center.z) / length) * metres };
}

/** How far from an island's middle the crew charts it (`updateSurroundings` in `sim/step.ts`). */
const chartRange = (island: IslandDefinition): number => TUNING.world.discoverRange + Math.max(island.radiusX, island.radiusZ);

const DISTANCES = [0, 30, 60, 95, 200, 400, 800, 1200, 1390, 1430];

describe('island names wait for the chart', () => {
  it('draws no name without a chart, at any distance, and a charted name inside its band alone', () => {
    for (const distance of DISTANCES) expect(islandNameOpacity(false, true, distance), `not charted, ${distance} m`).toBe(0);
    expect(islandNameOpacity(true, true, 200)).toBe(1);
    expect(islandNameOpacity(true, true, 1400)).toBe(1);
    expect(islandNameOpacity(true, true, 40)).toBe(0);
    expect(islandNameOpacity(true, true, 1500)).toBe(0);
    // Inland (the shore rule) nothing is named, charted or not.
    expect(islandNameOpacity(true, false, 200)).toBe(0);
  });

  it('names the first island at the start and none of the islands not yet found', () => {
    const state = newGame();
    const marks = new Marks(islandAnchors(), survivorAnchors());
    // Not even painted before it is found: no tag waits in the scene with a name the crew has not earned.
    expect(marks.namesPainted()).toEqual([]);
    namesDrawn(marks, state, ISLANDS[0]!, 300);
    expect(marks.namesPainted()).toEqual(state.discoveredIslands);
    const charted = ISLANDS.filter((island) => islandCharted(state, island.id));
    expect(charted.map((island) => island.id)).toEqual(state.discoveredIslands);
    expect(charted.length).toBe(1);
    for (const island of ISLANDS) {
      for (const distance of DISTANCES) {
        const drawn = namesDrawn(marks, state, island, distance);
        if (islandCharted(state, island.id)) expect(drawn.includes(island.id), `${island.id} at ${distance} m`).toBe(distance >= 60 && distance <= 1430);
        else expect(drawn, `${island.id} at ${distance} m`).not.toContain(island.id);
        // Whatever the eye is near, a name drawn is a name on the chart.
        for (const islandId of drawn) expect(islandCharted(state, islandId)).toBe(true);
      }
    }
    // The shore rule still stands: inland, not even the charted one.
    expect(namesDrawn(marks, state, charted[0]!, 200, false)).toEqual([]);
    marks.dispose();
  });

  it('draws a name from the step its island is charted, and not a step before', () => {
    const state = newGame();
    // Afloat, a name is written on sight only with the map table aboard (Luc's ruling, `tests/visited.test.ts`).
    build(state, 'map_table');
    const marks = new Marks(islandAnchors(), survivorAnchors());
    const island = ISLANDS.find((each) => !islandCharted(state, each.id))!;
    const near = chartRange(island);
    // Just outside the range: paddling there charts nothing, and the name is not drawn though it is well inside its band.
    const outside = spotOff(island, near + 25);
    floatCanoeAt(state, outside.x, outside.z);
    run(state, {}, 1);
    expect(islandCharted(state, island.id)).toBe(false);
    expect(namesDrawn(marks, state, island, near + 25)).not.toContain(island.id);
    // Just inside: charted, and named from the same distance.
    const inside = spotOff(island, near - 5);
    floatCanoeAt(state, inside.x, inside.z);
    const events = run(state, {}, 1);
    expect(events.some((event) => event.type === 'island_discovered' && event.islandId === island.id)).toBe(true);
    expect(islandCharted(state, island.id)).toBe(true);
    expect(namesDrawn(marks, state, island, near - 5)).toContain(island.id);
    marks.dispose();
  });

  it('names no more islands for the map table being built: it writes a name on sight, never all at once', () => {
    // Was "names every island with the map table, as the map shows them all" (Luc's ruling of 2026-11-15 ends that).
    const state = newGame();
    build(state, 'map_table');
    const marks = new Marks(islandAnchors(), survivorAnchors());
    expect(selectMap(state).islands.filter((island) => island.discovered)).toHaveLength(1);
    for (const island of ISLANDS) {
      if (!islandCharted(state, island.id)) expect(namesDrawn(marks, state, island, 300), island.id).not.toContain(island.id);
    }
    marks.dispose();
  });

  it('never disagrees with the map: the names that can be drawn are the islands the map shows', () => {
    const fresh = newGame();
    const found = newGame();
    found.discoveredIslands.push(ISLANDS[2]!.id, ISLANDS[ISLANDS.length - 1]!.id);
    const tabled = newGame();
    build(tabled, 'map_table');
    const marks = new Marks(islandAnchors(), survivorAnchors());
    for (const state of [fresh, found, tabled]) {
      const onMap = selectMap(state).islands.filter((island) => island.discovered).map((island) => island.islandId);
      const named = ISLANDS.filter((island) => namesDrawn(marks, state, island, 300).includes(island.id)).map((island) => island.id);
      expect(named).toEqual(onMap);
    }
    marks.dispose();
  });

  it('gives a guest the crew\'s chart: an island the host charts is charted on the guest\'s screen', () => {
    const rig = createRig();
    const sam = rig.join('Sam');
    rig.run(0.5);
    expect(rig.settle()).toBe(true);
    build(rig.game, 'map_table');
    const island = ISLANDS.find((each) => !islandCharted(rig.game, each.id))!;
    expect(islandCharted(sam.link.truth!, island.id)).toBe(false);
    const inside = spotOff(island, chartRange(island) - 5);
    floatCanoeAt(rig.game, inside.x, inside.z);
    for (const player of rig.game.players) player.position = { ...rig.game.canoe.position };
    rig.run(1);
    expect(rig.settle()).toBe(true);
    expect(islandCharted(rig.game, island.id)).toBe(true);
    expect(islandCharted(sam.link.truth!, island.id)).toBe(true);
    const marks = new Marks(islandAnchors(), survivorAnchors());
    expect(namesDrawn(marks, sam.link.truth!, ISLANDS_BY_ID[island.id], 300)).toContain(island.id);
    marks.dispose();
  });
});
