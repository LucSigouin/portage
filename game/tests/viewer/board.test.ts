/**
 * The map board's layers (`src/viewer/board.ts`) and its Walk mode (`src/viewer/walk.ts`): every layer read from the
 * game's own data and lying where the game has the thing it marks.
 */
import { DRAW_CARRY, fallsBlock } from '../../src/data/falls.ts';
import { describe, expect, it } from 'vitest';
import { gateTrailDistance, drawTrailDistance } from '../../src/sim/lakes.ts';
import { GATE_CARRY, damBlocks } from '../../src/data/gate.ts';
import { COUNTRY } from '../../src/data/country.ts';
import { NODES } from '../../src/data/nodes.ts';
import { MAIN_QUESTS } from '../../src/data/quests.ts';
import { ISLANDS_BY_ID } from '../../src/data/world.ts';
import { TUNING } from '../../src/data/tuning.ts';
import { parseDebugParameters } from '../../src/client/debug/parameters.ts';
import { terrainHeight } from '../../src/sim/index.ts';
import { shoreGap } from '../../src/sim/country.ts';
import { groundHeight } from '../../src/sim/world.ts';
import { populate } from '../../src/look/animals/habits.ts';
import {
  ANIMAL_KINDS, DEFAULT_LAYERS, LAYER_IDS, ROUTE_DEPTH, animalHomes, carryLines, drape, jarMarkers, keepsakeMarkers,
  layersFromText, layersText, mainRoute, questEntries, questPlaces, questWaters, routeStops,
} from '../../src/viewer/board.ts';
import { badgeBox, stopOffset } from '../../src/viewer/boardview.ts';
import { regionAt } from '../../src/sim/index.ts';
import { QUEST_WORDS, placeWordsOf } from '../../src/data/quests.ts';
import { surfaceAt } from '../../src/viewer/marks.ts';
import { STILL } from '../../src/viewer/flight.ts';
import { EYE_HEIGHT, START_CLEAR, standable, walk, walkStart, walkerAt } from '../../src/viewer/walk.ts';
import { bodyBlocked, solidIndex } from '../../src/sim/solids.ts';

const along = (points: readonly { x: number; z: number }[]): number[] =>
  points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.z - points[index].z));

describe('the switches', () => {
  it('read and say ?layers=, skip unknown words, and fall back to the default only when the address says nothing', () => {
    expect([...layersFromText(null)]).toEqual([...DEFAULT_LAYERS]);
    expect([...layersFromText('none')]).toEqual([]);
    expect([...layersFromText('jars,bogus,labels')].sort()).toEqual(['jars', 'labels']);
    for (const ids of [[], ['route'], ['labels', 'animals'], [...LAYER_IDS]] as const) {
      const text = layersText(new Set(ids));
      expect([...layersFromText(text)].sort()).toEqual([...ids].sort());
    }
    expect(layersText(new Set(['animals', 'labels']))).toBe('labels,animals');
  });
});

describe('the carries', () => {
  const lines = carryLines();

  it('are the six portages of the lake data, each laid on the ground along its own trail', () => {
    const portages = COUNTRY.links.filter((link) => link.kind === 'portage');
    expect(lines.map((line) => line.id)).toEqual(portages.map((link) => link.id));
    expect(lines.length).toBe(6);
    for (const line of lines) {
      const link = portages.find((candidate) => candidate.id === line.id);
      if (!link || link.kind !== 'portage') throw new Error(line.id);
      expect(line.points[0]).toMatchObject({ x: link.path[0].x, z: link.path[0].z });
      expect(line.points[line.points.length - 1]).toMatchObject({ x: link.path[link.path.length - 1].x, z: link.path[link.path.length - 1].z });
      // every trail point is a point of the line, and no gap is longer than 3 m
      for (const point of link.path) expect(line.points.some((drawn) => drawn.x === point.x && drawn.z === point.z)).toBe(true);
      expect(Math.max(...along(line.points))).toBeLessThanOrEqual(3.0001);
      // on the ground, not under it and not floating
      for (const point of line.points) expect(point.y).toBeCloseTo(surfaceAt(point.x, point.z), 6);
      // a carry is walked: its middle is dry ground
      const middle = line.points[Math.floor(line.points.length / 2)];
      expect(terrainHeight(middle.x, middle.z)).toBeGreaterThan(0);
    }
  });

  it('drape keeps a straight line straight and every point on the surface', () => {
    const points = drape([{ x: 0, z: 0 }, { x: 10, z: 0 }], 3);
    expect(points.length).toBe(5);
    expect(points.every((point) => point.z === 0)).toBe(true);
  });
});

const mainTrail = (x: number, z: number) => Math.min(gateTrailDistance(x, z), drawTrailDistance(x, z));

describe('the main route', () => {
  const route = mainRoute();

  it('stops at the spawn, then at each place the main quests name, in quest order, and ends at the cairn', () => {
    const stops = routeStops();
    expect(stops[0]).toMatchObject({ quest: 0, x: COUNTRY.spawn.landing.x, z: COUNTRY.spawn.landing.z });
    expect(stops.filter((stop) => stop.regionId === null).map((stop) => stop.placeId)).toEqual([null, 'home_knoll', 'birch_islet', 'cabin_roofs', 'the_boathouse', 'steeple_rock', 'scrapyard_bar', 'fire_tower_ridge', 'whistle_rock', 'the_beacon']);
    for (let index = 1; index < stops.length; index += 1) expect(stops[index].quest).toBeGreaterThanOrEqual(stops[index - 1].quest);
    // every place a main quest's land objective asks for is a stop
    for (const quest of MAIN_QUESTS) {
      for (const objective of quest.objectives) if (objective.type === 'land') expect(stops.some((stop) => stop.placeId === objective.islandId)).toBe(true);
    }
    expect(questPlaces('the_beacon')).toEqual(['whistle_rock', 'the_beacon']);
  });

  it('stops where it first enters the water a quest asks for, named by the card\'s water word (quest 7, Whitecap Lake)', () => {
    // every enter_region objective of a main quest is a stop
    for (const quest of MAIN_QUESTS) {
      for (const objective of quest.objectives) {
        if (objective.type === 'enter_region') expect(route.stops.some((stop) => stop.quest === quest.order && stop.regionId === objective.regionId)).toBe(true);
      }
    }
    const water = questWaters('steady_now');
    const word = placeWordsOf(QUEST_WORDS.steady_now.objectives[2]).find((candidate) => candidate.kind === 'water');
    expect(water).toEqual([{ regionId: 'reach', waterId: 'whitecap', name: word?.after }]);
    expect(word?.after).toBe('Whitecap Lake');
    const index = route.stops.findIndex((stop) => stop.quest === 7);
    expect(index).toBeGreaterThan(0);
    const stop = route.stops[index];
    expect(stop).toMatchObject({ placeId: null, regionId: 'reach', name: 'Whitecap Lake' });
    // at the route's first point in the reach after quest 6's stop, the point before it still outside
    const at = route.stopAt[index];
    expect(route.points[at]).toMatchObject({ x: stop.x, z: stop.z });
    expect(regionAt(stop.x, stop.z).id).toBe('reach');
    expect(regionAt(route.points[at - 1].x, route.points[at - 1].z).id).not.toBe('reach');
    const before = route.stopAt[index - 1];
    expect(route.stops[index - 1].quest).toBe(6);
    for (let point = before; point < at; point += 1) expect(regionAt(route.points[point].x, route.points[point].z).id).not.toBe('reach');
    expect(route.stops[index + 1].quest).toBe(8);
  });

  it('is one continuous line from the spawn to the cairn, passing each stop at its landing water, in order', () => {
    expect(route.points[0]).toMatchObject({ x: COUNTRY.spawn.landing.x, z: COUNTRY.spawn.landing.z });
    const last = route.points[route.points.length - 1];
    expect(last.x).toBeCloseTo(ISLANDS_BY_ID.the_beacon.approach.x, 6);
    expect(last.z).toBeCloseTo(ISLANDS_BY_ID.the_beacon.approach.z, 6);
    route.stops.forEach((stop, index) => {
      const at = route.points[route.stopAt[index]];
      expect(Math.hypot(at.x - stop.x, at.z - stop.z)).toBeLessThan(0.001);
      if (index > 0) expect(route.stopAt[index]).toBeGreaterThan(route.stopAt[index - 1]);
    });
    // no jump: one line, every gap short
    expect(Math.max(...along(route.points))).toBeLessThan(20);
  });

  it('crosses land only at The Gate and Draw Falls', () => {
    expect(route.points.some(p => p.y > 0 && Math.hypot(p.x - DRAW_CARRY.path[3].x, p.z - DRAW_CARRY.path[3].z) < 1)).toBe(true);
    expect(route.points.some(p => p.y > 0 && Math.hypot(p.x - GATE_CARRY.path[3].x, p.z - GATE_CARRY.path[3].z) < 1)).toBe(true);
    for (const point of route.points) expect(point.y).toBeCloseTo(surfaceAt(point.x, point.z), 5);
    let checked = 0;
    for (let index = 1; index < route.points.length; index += 1) {
      const a = route.points[index - 1];
      const b = route.points[index];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      for (let step = 0; step <= steps; step += 1) {
        const x = a.x + ((b.x - a.x) * step) / Math.max(1, steps);
        const z = a.z + ((b.z - a.z) * step) / Math.max(1, steps);
        if (terrainHeight(x, z) >= 0) {
          expect(damBlocks(x, z)).toBe(false);
          expect(fallsBlock(x, z)).toBe(false);
          expect(mainTrail(x, z)).toBeLessThan(1);
        }
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(2000);
    // away from the landings (which are shallow by nature) it keeps to paddling water
    const deep = route.points.filter((point, index) => mainTrail(point.x, point.z) > 10 && route.stopAt.every((stop) => Math.abs(stop - index) > 8));
    const shallow = deep.filter((point) => terrainHeight(point.x, point.z) > -ROUTE_DEPTH);
    expect(shallow.length / deep.length).toBeLessThan(0.02);
  });

  it('keeps to the middle of the water, as a paddler does, not hugging a shore', () => {
    // shoreGap is negative afloat: metres to the nearest shore. Measured 2026-12-08: the least 10.7 m, one in ten under
    // 27.6 m; a route that takes the shortest way hugs the shores (least 1.8 m, one in ten under 8.1 m).
    const away = route.points.filter((point, index) => mainTrail(point.x, point.z) > 16 && route.stopAt.every((stop) => Math.abs(stop - index) > 8));
    const gaps = away.map((point) => -shoreGap(point.x, point.z)).sort((a, b) => a - b);
    expect(gaps[0]).toBeGreaterThan(6);
    expect(gaps[Math.floor(gaps.length * 0.1)]).toBeGreaterThan(18);
  });
});

describe('the jars and the keepsakes', () => {
  it('a marker stands on each of Tom\'s 27 jars, numbered as the notebook numbers it', () => {
    const jars = jarMarkers();
    const nodes = NODES.filter((node) => node.typeId === 'message_bottle');
    expect(jars.length).toBe(27);
    expect(jars.length).toBe(nodes.length);
    for (const node of nodes) {
      const jar = jars.find((marker) => marker.id === node.id);
      expect(jar).toMatchObject({ x: node.position.x, z: node.position.z, placeId: node.islandId });
      expect(jar?.label).toBe(String(Number(node.bottleId?.slice(7))));
      expect(jar?.y).toBeCloseTo(surfaceAt(node.position.x, node.position.z), 6);
    }
    expect(new Set(jars.map((jar) => jar.label)).size).toBe(27);
  });

  it('a marker stands on the cache of each of Dad\'s five keepsakes, at his five spots', () => {
    const keepsakes = keepsakeMarkers();
    expect(keepsakes.map((marker) => marker.placeId)).toEqual(['heron_marsh', 'blue_burn', 'boom_bay', 'plane_bay', 'leaning_pine']);
    for (const marker of keepsakes) {
      const node = NODES.find((candidate) => candidate.id === marker.id);
      expect(node?.position).toEqual({ x: marker.x, z: marker.z });
      expect(node?.actions[0].lootTableId.startsWith('cache_')).toBe(true);
    }
  });
});

describe('the animals', () => {
  it('every kind has a home, each where the game\'s own animals live', () => {
    const homes = animalHomes();
    for (const kind of ANIMAL_KINDS) expect(homes.some((home) => home.kind === kind)).toBe(true);
    const living = populate().filter((animal) => !animal.sign);
    expect(homes.reduce((sum, home) => sum + home.count, 0)).toBe(living.length);
    for (const home of homes) {
      expect(living.some((animal) => animal.kind === home.kind && animal.home.x === home.x && animal.home.z === home.z)).toBe(true);
    }
  });
});

describe('play quest', () => {
  it('offers the twelve main quests, each opening the game with its own switch for that quest', () => {
    const entries = questEntries();
    expect(entries.map((entry) => entry.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    for (const entry of entries) {
      expect(parseDebugParameters(entry.query).atQuest).toBe(entry.order);
      expect(entry.name).toBe(MAIN_QUESTS.find((quest) => quest.order === entry.order)?.name);
    }
    expect(entries[0].placeName).toBe('First Fire');
    expect(entries[11].placeName).toBe('Whistle Rock');
    // a quest whose goal is a water: the water word on its card
    expect(entries[6].placeName).toBe('Whitecap Lake');
  });

  it('says where a quest heads, not where the game opens: "to <place>" (quest 12 opens at Tower Landing)', () => {
    const entries = questEntries();
    expect(entries[11].where).toBe('to Whistle Rock');
    expect(entries[6].where).toBe('to Whitecap Lake');
    for (const entry of entries) expect(entry.where).toBe(entry.placeName ? `to ${entry.placeName}` : '');
  });
});

describe('walk', () => {
  const firstFire = ISLANDS_BY_ID.home_knoll.center;

  it('starts on ground a walker may stand on, the eye at a walker\'s height over it', () => {
    const start = walkStart(firstFire.x, firstFire.z);
    if (!start) throw new Error('no start at First Fire');
    expect(standable(start.x, start.z)).toBe(true);
    const eye = walkerAt(start.x, start.z, 0);
    expect(eye.y).toBeCloseTo(groundHeight(start.x, start.z) + EYE_HEIGHT, 6);
    // the middle of a lake has nowhere to stand within reach
    const lake = COUNTRY.waters[0].pieces[0];
    expect(walkStart(lake[0], lake[1], 5)).toBeNull();
  });

  it('moves at the game\'s walk, stays at eye height over the ground, and only where the foot rules allow', () => {
    const start = walkStart(firstFire.x, firstFire.z) as { x: number; z: number };
    let flight = walkerAt(start.x, start.z, 0);
    const stepped = walk(flight, { ...STILL, forward: 1 }, 0.1);
    const moved = Math.hypot(stepped.x - flight.x, stepped.z - flight.z);
    expect(moved).toBeLessThanOrEqual(TUNING.foot.walkSpeed * 0.1 + 1e-9);
    // walk a long way each of four ways: never under the ground, never into deep water
    for (let way = 0; way < 4; way += 1) {
      flight = { ...walkerAt(start.x, start.z, (way * Math.PI) / 2) };
      for (let frame = 0; frame < 600; frame += 1) {
        const next = walk(flight, { ...STILL, forward: 1, fast: true }, 0.1);
        expect(next.y).toBeCloseTo(groundHeight(next.x, next.z) + EYE_HEIGHT, 6);
        expect(groundHeight(next.x, next.z)).toBeGreaterThanOrEqual(-TUNING.foot.wadeDepth);
        flight = next;
      }
    }
    // held still, nothing moves
    expect(walk(flight, STILL, 0.1)).toMatchObject({ x: flight.x, z: flight.z });
  });

  /** Birch Point's birches standing alone on open ground: nothing else solid, no water, no bush within 3 m. */
  const loneBirches = (): { x: number; z: number; radius: number }[] => solidIndex().circles.filter((circle) => {
    if (circle.islandId !== 'birch_islet' || circle.kind !== 'birch') return false;
    for (let ring = 0.9; ring <= 3; ring += 0.3) {
      for (let index = 0; index < 24; index += 1) {
        const angle = (index / 24) * Math.PI * 2;
        if (!standable(circle.x + Math.cos(angle) * ring, circle.z + Math.sin(angle) * ring)) return false;
      }
    }
    return true;
  });

  it('goes round a trunk met head-on instead of sticking to it', () => {
    const birches = loneBirches();
    expect(birches.length).toBeGreaterThan(0);
    for (const birch of birches.slice(0, 5)) {
      // due south of the trunk, a step off its bark, facing due north (yaw 0 walks toward -z): every step is straight at it
      let flight = walkerAt(birch.x, birch.z + birch.radius + TUNING.foot.bodyRadius + 0.3, 0);
      for (let frame = 0; frame < 30; frame += 1) flight = walk(flight, { ...STILL, forward: 1 }, 0.1);
      // three seconds later the walker is past it, north of the trunk
      expect(flight.z).toBeLessThan(birch.z - birch.radius);
      expect(bodyBlocked(flight.x, flight.z)).toBe(false);
    }
  });

  it('starts clear of anything solid, so the eye is never against a trunk', () => {
    for (const birch of loneBirches().slice(0, 5)) {
      // a click right on the trunk, and one a hand's width off its bark
      for (const gap of [0, birch.radius + 0.35]) {
        const start = walkStart(birch.x + gap, birch.z) as { x: number; z: number };
        expect(start).not.toBeNull();
        expect(bodyBlocked(start.x, start.z, START_CLEAR)).toBe(false);
        expect(Math.hypot(start.x - birch.x, start.z - birch.z)).toBeGreaterThanOrEqual(birch.radius + START_CLEAR - 1e-9);
      }
    }
  });
});

describe('quest stop badges', () => {
  const touch = (a: { left: number; top: number; right: number; bottom: number }, b: typeof a): boolean =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  it('never touch each other: a badge keeps clear of those already placed, as of the names', () => {
    // five stops crowded within a few pixels, one name over the middle of them
    const names = [{ left: 90, top: 95, right: 150, bottom: 108 }];
    const spots = [[100, 100], [104, 102], [96, 98], [110, 100], [100, 110]];
    const placed: ReturnType<typeof badgeBox>[] = [];
    for (const [x, y] of spots) {
      const offset = stopOffset(x, y, names, placed);
      const box = badgeBox(x + offset.x, y + offset.y);
      for (const other of placed) expect(touch(box, other)).toBe(false);
      for (const name of names) expect(touch(box, name)).toBe(false);
      placed.push(box);
    }
    // a lone badge clear of everything stays on its spot
    expect(stopOffset(400, 400, names, placed)).toEqual({ x: 0, y: 0 });
  });
});
