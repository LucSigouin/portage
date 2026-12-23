/**
 * The map board's layers (`boardview.ts` draws them over the country room): every one read from the game's own data,
 * never a written-down point. Pure: no DOM, no graphics card.
 *
 * - Carries: the six portages (`COUNTRY.links`, kind `portage`), their walked trails laid on the ground.
 * - Main route: the main quest's way up the chain, lake to lake, by water and across The Gate. Its stops are the places
 *   the main quests name, in quest order (`QUEST_WORDS`, `land` objectives), from the spawn's water to the cairn's;
 *   between two stops the line is the way a canoe goes, found over the rules' own ground (water deep enough to paddle),
 *   kept to the middle of the water. A quest whose goal is a water (`enter_region`, quest 7's "Cross into Whitecap
 *   Lake") has its stop where the line first enters that water's region, named by the water word on its card.
 * - Jars: Tom's 27 jars, at their nodes (`NODES`, `message_bottle`).
 * - Keepsakes: Dad's five, each at the node whose cache holds the item `dads_envelope` asks for.
 * - Animals: where each kind lives (`populate` in `look/animals/habits.ts`: the same list the game draws from).
 */
import { GATE_CARRY, trailLanding } from '../data/gate.ts';
import { DRAW_CARRY } from '../data/falls.ts';
import { COUNTRY } from '../data/country.ts';
import { NODES, LOOT_TABLES } from '../data/nodes.ts';
import { DADS_SPOT_QUESTS, MAIN_QUESTS, QUEST_WORDS, placeWordsOf } from '../data/quests.ts';
import { ISLANDS_BY_ID } from '../data/world.ts';
import { ITEMS } from '../data/items.ts';
import type { IslandId, ItemId, RegionId } from '../data/types.ts';
import { LAKE_BOX } from '../data/lakes.ts';
import type { LakePoint } from '../data/lakes.ts';
import { regionAt, terrainHeight } from '../sim/index.ts';
import { ANIMAL_KINDS, populate } from '../look/animals/habits.ts';
import type { AnimalKind } from '../look/animals/habits.ts';
import { surfaceAt } from './marks.ts';

/** A point in the world, metres: `y` is the surface a camera or a click meets there (`surfaceAt`). */
export interface BoardPoint {
  x: number;
  y: number;
  z: number;
}

// --- The switches ------------------------------------------------------------------------------------------------

export const LAYER_IDS = ['labels', 'carries', 'route', 'jars', 'animals'] as const;
export type LayerId = typeof LAYER_IDS[number];

export const LAYER_LABELS: Record<LayerId, string> = {
  labels: 'Labels',
  carries: 'Carries',
  route: 'Main route',
  jars: 'Jars and keepsakes',
  animals: 'Animals',
};

/** On when the address says nothing. */
export const DEFAULT_LAYERS: readonly LayerId[] = ['labels', 'carries', 'route'];

/** Read `?layers=` (`labels,route`, or `none`). Unknown words are skipped; no `layers` at all is the default. */
export function layersFromText(text: string | null): Set<LayerId> {
  if (text === null) return new Set(DEFAULT_LAYERS);
  const words = text.split(',').map((word) => word.trim());
  return new Set(LAYER_IDS.filter((id) => words.includes(id)));
}

/** The switches as `?layers=` says them, in the bar's order. */
export function layersText(on: ReadonlySet<LayerId>): string {
  const ids = LAYER_IDS.filter((id) => on.has(id));
  return ids.length === 0 ? 'none' : ids.join(',');
}

// --- Laying a line on the ground -----------------------------------------------------------------------------------

/** A path of points every `spacing` metres or closer, each at the surface, passing through every point given. */
export function drape(path: readonly LakePoint[], spacing = 3): BoardPoint[] {
  const out: BoardPoint[] = [];
  for (let index = 0; index < path.length; index += 1) {
    const from = path[index];
    out.push({ x: from.x, y: surfaceAt(from.x, from.z), z: from.z });
    const to = path[index + 1];
    if (!to) break;
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / spacing);
    for (let step = 1; step < steps; step += 1) {
      const x = from.x + ((to.x - from.x) * step) / steps;
      const z = from.z + ((to.z - from.z) * step) / steps;
      out.push({ x, y: surfaceAt(x, z), z });
    }
  }
  return out;
}

// --- Carries ---------------------------------------------------------------------------------------------------------

export interface CarryLine {
  id: string;
  from: string;
  to: string;
  /** The trail's own points (the lake data's), first on the shore of `from`. */
  path: readonly LakePoint[];
  /** The same laid on the ground every 3 m. */
  points: BoardPoint[];
  /** Metres along the trail. */
  length: number;
}

export function carryLines(): CarryLine[] {
  const lines: CarryLine[] = [];
  for (const link of COUNTRY.links) {
    if (link.kind !== 'portage') continue;
    let length = 0;
    for (let index = 1; index < link.path.length; index += 1) length += Math.hypot(link.path[index].x - link.path[index - 1].x, link.path[index].z - link.path[index - 1].z);
    lines.push({ id: link.id, from: link.from, to: link.to, path: link.path, points: drape(link.path), length });
  }
  return lines;
}

// --- The main route ------------------------------------------------------------------------------------------------

export interface RouteStop {
  /** The main quest that first names it (0 for the spawn). */
  quest: number;
  /** The place (`null` for the spawn and for a water). */
  placeId: IslandId | null;
  /** For a water stop, the region its quest asks to enter (`null` otherwise). */
  regionId: RegionId | null;
  name: string;
  /** The water a canoe comes in on: the place's `approach`, the spawn's landing, or where the route enters a water. */
  x: number;
  z: number;
}

/** The places a main quest names, in the order its card names them: its words, then its `land` objectives. */
export function questPlaces(questId: string): IslandId[] {
  const quest = MAIN_QUESTS.find((candidate) => candidate.id === questId);
  if (!quest) return [];
  const words = QUEST_WORDS[quest.id];
  const named: IslandId[] = [];
  const add = (id: string): void => {
    if (id in ISLANDS_BY_ID && !named.includes(id as IslandId)) named.push(id as IslandId);
  };
  for (const text of [words.description, ...words.objectives]) for (const word of placeWordsOf(text)) if (word.kind === 'place') add(word.id);
  for (const objective of quest.objectives) if (objective.type === 'land') add(objective.islandId);
  return named;
}

export interface QuestWater {
  /** The region its `enter_region` objective asks for. */
  regionId: RegionId;
  /** The water word's id on the card (`whitecap`). */
  waterId: string;
  /** The water's name as the card says it once named (`Whitecap Lake`). */
  name: string;
}

/**
 * The waters a main quest asks to enter: each `enter_region` objective, named by the first water word of its own text
 * (else of the card's description). An objective with no water word on the card is passed: it has no name to show.
 */
export function questWaters(questId: string): QuestWater[] {
  const quest = MAIN_QUESTS.find((candidate) => candidate.id === questId);
  if (!quest) return [];
  const words = QUEST_WORDS[quest.id];
  const waters: QuestWater[] = [];
  quest.objectives.forEach((objective, index) => {
    if (objective.type !== 'enter_region') return;
    const word = [words.objectives[index] ?? '', words.description].flatMap((text) => placeWordsOf(text)).find((candidate) => candidate.kind === 'water');
    if (word) waters.push({ regionId: objective.regionId, waterId: word.id, name: word.after });
  });
  return waters;
}

/** The spawn's water, then each place the main quests name, in quest order, each once (a place named again is passed). */
function placeStops(): RouteStop[] {
  const stops: RouteStop[] = [{ quest: 0, placeId: null, regionId: null, name: 'Spawn', x: COUNTRY.spawn.landing.x, z: COUNTRY.spawn.landing.z }];
  const seen = new Set<IslandId>();
  for (const quest of [...MAIN_QUESTS].sort((a, b) => a.order - b.order)) {
    for (const placeId of questPlaces(quest.id)) {
      if (seen.has(placeId)) continue;
      seen.add(placeId);
      const place = ISLANDS_BY_ID[placeId];
      stops.push({ quest: quest.order, placeId, regionId: null, name: place.name, x: place.approach.x, z: place.approach.z });
    }
  }
  return stops;
}

/** Every stop of the main route, in quest order: the spawn, the places, and the waters (`mainRoute().stops`). */
export function routeStops(): RouteStop[] {
  return mainRoute().stops;
}

/** Water a canoe paddles: this deep or more, metres (a laden hull draws less; the margin keeps the line off the shallows). */
export const ROUTE_DEPTH = 0.6;
/** The route's grid, metres a cell. */
export const ROUTE_CELL = 8;

interface WaterGrid {
  west: number;
  north: number;
  columns: number;
  rows: number;
  /** 1 where the water is paddling deep. */
  wet: Uint8Array;
  /** Cells to the nearest dry cell (0 on dry ground). */
  room: Uint16Array;
}

let gridCache: WaterGrid | null = null;

function waterGrid(): WaterGrid {
  if (gridCache) return gridCache;
  // Only the waters' own box (and a cell round it): the rest of the country is dry.
  let west = Infinity;
  let east = -Infinity;
  let north = Infinity;
  let south = -Infinity;
  for (const water of [...COUNTRY.waters, ...COUNTRY.links.flatMap((link) => (link.kind === 'narrows' ? [link] : []))]) {
    for (const [ax, az, ar, bx, bz, br] of water.pieces) {
      west = Math.min(west, ax - ar, bx - br);
      east = Math.max(east, ax + ar, bx + br);
      north = Math.min(north, az - ar, bz - br);
      south = Math.max(south, az + ar, bz + br);
    }
  }
  west = Math.max(LAKE_BOX.westX, west - 60);
  north = Math.max(LAKE_BOX.northZ, north - 60);
  east = Math.min(LAKE_BOX.eastX, east + 60);
  south = Math.min(LAKE_BOX.southZ, south + 60);
  const columns = Math.ceil((east - west) / ROUTE_CELL) + 1;
  const rows = Math.ceil((south - north) / ROUTE_CELL) + 1;
  const wet = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      wet[row * columns + column] = terrainHeight(west + column * ROUTE_CELL, north + row * ROUTE_CELL) < -ROUTE_DEPTH ? 1 : 0;
    }
  }
  // Cells to the nearest dry cell, by a breadth-first sweep out from the dry ones.
  const room = new Uint16Array(columns * rows).fill(65535);
  const queue = new Int32Array(columns * rows);
  let head = 0;
  let tail = 0;
  for (let cell = 0; cell < wet.length; cell += 1) {
    if (!wet[cell]) {
      room[cell] = 0;
      queue[tail++] = cell;
    }
  }
  while (head < tail) {
    const cell = queue[head++];
    const column = cell % columns;
    const row = (cell - column) / columns;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = column + dc;
      const r = row + dr;
      if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
      const next = r * columns + c;
      if (room[next] > room[cell] + 1) {
        room[next] = room[cell] + 1;
        queue[tail++] = next;
      }
    }
  }
  gridCache = { west, north, columns, rows, wet, room };
  return gridCache;
}

/** The nearest paddling cell to a point, or -1. */
function nearestWet(grid: WaterGrid, x: number, z: number): number {
  const column = Math.round((x - grid.west) / ROUTE_CELL);
  const row = Math.round((z - grid.north) / ROUTE_CELL);
  for (let reach = 0; reach < 12; reach += 1) {
    let best = -1;
    let bestDistance = Infinity;
    for (let r = row - reach; r <= row + reach; r += 1) {
      for (let c = column - reach; c <= column + reach; c += 1) {
        if (Math.max(Math.abs(r - row), Math.abs(c - column)) !== reach) continue;
        if (c < 0 || r < 0 || c >= grid.columns || r >= grid.rows || !grid.wet[r * grid.columns + c]) continue;
        const distance = Math.hypot(grid.west + c * ROUTE_CELL - x, grid.north + r * ROUTE_CELL - z);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = r * grid.columns + c;
        }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/** The cheapest way over paddling water between two cells, eight ways, dearer near the shore. Cells, or null. */
function paddle(grid: WaterGrid, start: number, goal: number): number[] | null {
  const { columns, rows, wet, room } = grid;
  const cost = new Float64Array(columns * rows).fill(Infinity);
  const from = new Int32Array(columns * rows).fill(-1);
  const heap: [number, number][] = [];
  const push = (cell: number, priority: number): void => {
    heap.push([priority, cell]);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (heap[parent][0] <= heap[index][0]) break;
      [heap[parent], heap[index]] = [heap[index], heap[parent]];
      index = parent;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop() as [number, number];
    if (heap.length > 0) {
      heap[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let least = index;
        if (left < heap.length && heap[left][0] < heap[least][0]) least = left;
        if (right < heap.length && heap[right][0] < heap[least][0]) least = right;
        if (least === index) break;
        [heap[least], heap[index]] = [heap[index], heap[least]];
        index = least;
      }
    }
    return top;
  };
  const goalColumn = goal % columns;
  const goalRow = (goal - goalColumn) / columns;
  const guess = (cell: number): number => {
    const column = cell % columns;
    return Math.hypot(column - goalColumn, (cell - column) / columns - goalRow);
  };
  cost[start] = 0;
  push(start, guess(start));
  while (heap.length > 0) {
    const [, cell] = pop();
    if (cell === goal) break;
    const column = cell % columns;
    const row = (cell - column) / columns;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dc === 0 && dr === 0) continue;
        const c = column + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        const next = r * columns + c;
        if (!wet[next]) continue;
        // A diagonal step may not cut a dry corner.
        if (dc !== 0 && dr !== 0 && (!wet[row * columns + c] || !wet[r * columns + column])) continue;
        // Near the shore a step costs more: the line keeps to the middle of a channel, as a paddler does.
        const step = (dc !== 0 && dr !== 0 ? Math.SQRT2 : 1) * (1 + 4 / Math.min(room[next], 12));
        const total = cost[cell] + step;
        if (total < cost[next]) {
          cost[next] = total;
          from[next] = cell;
          push(next, total + guess(next));
        }
      }
    }
  }
  if (from[goal] < 0 && start !== goal) return null;
  const cells: number[] = [];
  for (let cell = goal; cell !== -1; cell = from[cell]) {
    cells.push(cell);
    if (cell === start) break;
  }
  return cells.reverse();
}

export interface MainRoute {
  stops: RouteStop[];
  /** On the water's level (y 0), from the spawn's water to the cairn's. */
  points: BoardPoint[];
  /** For each stop, the index of the route point nearest it. */
  stopAt: number[];
}

let routeCache: MainRoute | null = null;

/** The main route: computed once (about a second's work on the ground), then kept. */
export function mainRoute(): MainRoute {
  if (routeCache) return routeCache;
  const grid = waterGrid();
  const stops = placeStops();
  const cellPoint = (cell: number): { x: number; z: number } => {
    const column = cell % grid.columns;
    return { x: grid.west + column * ROUTE_CELL, z: grid.north + ((cell - column) / grid.columns) * ROUTE_CELL };
  };
  const points: BoardPoint[] = [];
  const stopAt: number[] = [];
  const paddleTo = (end: LakePoint): void => {
    const start = points[points.length - 1];
    const before = nearestWet(grid, start.x, start.z);
    const there = nearestWet(grid, end.x, end.z);
    const cells = before >= 0 && there >= 0 ? paddle(grid, before, there) : null;
    if (!cells) throw new Error(`No water route from ${start.x},${start.z} to ${end.x},${end.z}`);
    // Every other cell, then two rounds of corner cutting, which keep each point between two of the path's own.
    let leg = cells.filter((_, cellIndex) => cellIndex % 2 === 0 || cellIndex === cells.length - 1).map(cellPoint);
    leg = [start, ...leg, end];
    for (let round = 0; round < 2; round += 1) {
      const cut: { x: number; z: number }[] = [leg[0]];
      for (let point = 0; point < leg.length - 1; point += 1) {
        const a = leg[point];
        const b = leg[point + 1];
        cut.push({ x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 });
      }
      cut.push(leg[leg.length - 1]);
      leg = cut;
    }
    for (const point of leg.slice(1)) points.push({ x: point.x, y: 0, z: point.z });
  };
  points.push({ x: stops[0].x, y: 0, z: stops[0].z });
  stopAt.push(0);
  for (let index = 1; index < stops.length; index += 1) {
    const previous = stops[index - 1].placeId;
    const carry = previous === 'home_knoll' ? GATE_CARRY : previous === 'scrapyard_bar' ? DRAW_CARRY : null;
    if (carry) {
      const near = trailLanding(carry, false).approach, far = trailLanding(carry, true).approach;
      paddleTo(near);
      points.push(...drape([near, ...carry.path, far]).slice(1));
    }
    paddleTo(stops[index]);
    stopAt.push(points.length - 1);
  }
  // The waters a quest asks to enter: a stop where the line first enters the region, after the stops of the quests
  // before it.
  for (const quest of [...MAIN_QUESTS].sort((a, b) => a.order - b.order)) {
    for (const water of questWaters(quest.id)) {
      let after = 0;
      stops.forEach((stop, index) => {
        if (stop.quest < quest.order) after = Math.max(after, stopAt[index]);
      });
      let at = -1;
      for (let index = after + 1; index < points.length; index += 1) {
        if (regionAt(points[index].x, points[index].z).id === water.regionId && regionAt(points[index - 1].x, points[index - 1].z).id !== water.regionId) {
          at = index;
          break;
        }
      }
      if (at < 0) throw new Error(`The main route never enters ${water.name} after quest ${quest.order - 1}`);
      let slot = stops.findIndex((stop, index) => stop.quest > quest.order || stopAt[index] > at);
      if (slot < 0) slot = stops.length;
      stops.splice(slot, 0, { quest: quest.order, placeId: null, regionId: water.regionId, name: water.name, x: points[at].x, z: points[at].z });
      stopAt.splice(slot, 0, at);
    }
  }
  routeCache = { stops, points, stopAt };
  return routeCache;
}

// --- Jars and keepsakes ------------------------------------------------------------------------------------------------

export interface BoardMarker {
  id: string;
  /** What the marker says when it is near: a jar's number, a keepsake's name. */
  label: string;
  /** The place it is at. */
  placeId: IslandId;
  x: number;
  y: number;
  z: number;
}

/** Tom's jars, at their nodes, numbered as the notebook numbers them. */
export function jarMarkers(): BoardMarker[] {
  return NODES.filter((node) => node.typeId === 'message_bottle' && node.bottleId).map((node) => ({
    id: node.id,
    label: String(Number((node.bottleId as string).slice('bottle_'.length))),
    placeId: node.islandId,
    x: node.position.x,
    y: surfaceAt(node.position.x, node.position.z),
    z: node.position.z,
  }));
}

/** The items Dad's envelope asks for: the keepsakes. */
export function keepsakeItems(): ItemId[] {
  const envelope = DADS_SPOT_QUESTS.find((quest) => quest.id === 'dads_envelope');
  return (envelope?.objectives ?? []).flatMap((objective) => (objective.type === 'have_item' ? [objective.itemId] : []));
}

/** Each keepsake at the node whose cache gives it for certain. */
export function keepsakeMarkers(): BoardMarker[] {
  const markers: BoardMarker[] = [];
  for (const itemId of keepsakeItems()) {
    const node = NODES.find((candidate) => candidate.actions.some((action) => LOOT_TABLES[action.lootTableId].guaranteed.some((entry) => entry.itemId === itemId)));
    if (!node) continue;
    markers.push({ id: node.id, label: ITEMS[itemId].name, placeId: node.islandId, x: node.position.x, y: surfaceAt(node.position.x, node.position.z), z: node.position.z });
  }
  return markers;
}

// --- Animals -----------------------------------------------------------------------------------------------------------

export const ANIMAL_NAMES: Record<AnimalKind, string> = {
  squirrel: 'Red squirrel', hare: 'Snowshoe hare',
  loon: 'Loon', heron: 'Heron', beaver: 'Beaver', otter: 'Otter', moose: 'Moose', gull: 'Gull', jay: 'Whisky jack', raven: 'Raven',
};

export interface AnimalHome {
  kind: AnimalKind;
  /** How many of the kind live here. */
  count: number;
  /** Metres it goes from here (the most of those living here). */
  roam: number;
  x: number;
  y: number;
  z: number;
}

/**
 * Where each kind lives: the game's animals (`populate`, the same list the world view draws), their signs left out,
 * those of a kind whose homes lie within 25 m of each other taken as one home.
 */
export function animalHomes(): AnimalHome[] {
  const homes: AnimalHome[] = [];
  for (const animal of populate()) {
    if (animal.sign) continue;
    const near = homes.find((home) => home.kind === animal.kind && Math.hypot(home.x - animal.home.x, home.z - animal.home.z) < 25);
    if (near) {
      near.count += 1;
      near.roam = Math.max(near.roam, animal.roam);
      continue;
    }
    homes.push({ kind: animal.kind, count: 1, roam: animal.roam, x: animal.home.x, y: surfaceAt(animal.home.x, animal.home.z), z: animal.home.z });
  }
  return homes;
}

export { ANIMAL_KINDS };

// --- Play quest --------------------------------------------------------------------------------------------------------

export interface QuestEntry {
  order: number;
  name: string;
  /** The first place its card names, else the first water it asks to enter (`Whitecap Lake`), or '' when neither. */
  placeName: string;
  /**
   * What the menu says of where: "to <the place it heads for>". Not the place the game opens at: `?at=quest<N>` opens
   * where the bot ended the quest before (quest 12 opens at Tower Landing, heading to Whistle Rock).
   */
  where: string;
  /** The game's own switch for it (`client/debug/parameters.ts`): `?at=quest<N>`. */
  query: string;
}

export function questEntries(): QuestEntry[] {
  return [...MAIN_QUESTS].sort((a, b) => a.order - b.order).map((quest) => {
    const first = questPlaces(quest.id)[0];
    const placeName = first ? ISLANDS_BY_ID[first].name : (questWaters(quest.id)[0]?.name ?? '');
    return { order: quest.order, name: quest.name, placeName, where: placeName ? `to ${placeName}` : '', query: `?at=quest${quest.order}` };
  });
}
