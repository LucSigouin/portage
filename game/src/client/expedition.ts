/** A screen's field notes sit beside its save. Crew state, replay and network data stay unchanged. */
import { ISLANDS_BY_ID, REGIONS_BY_ID } from '../data/world.ts';
import { LOOT_TABLES, NODES_BY_ID } from '../data/nodes.ts';
import { PLACES_BY_ID } from '../data/places.ts';
import { TUNING } from '../data/tuning.ts';
import type { GameEvent, GameState, PlayerId } from '../sim/types.ts';
import { playerOf } from '../sim/inventory.ts';
import { EXPEDITION_PREFIX } from '../storagekeys.ts';
import type { SessionStorage } from './session.ts';

export const wildlife = {
  loon: ['Common loon', 'The bill points straight ahead. A dive leaves a ring on the water.'],
  heron: ['Great blue heron', 'Look for long legs in shallow water and a folded neck in flight.'],
  beaver: ['Beaver', 'A low head, a broad tail and a fresh cut in the wood along the bank.'],
  otter: ['River otter', 'Follow the curve of its back as it slips under. It can surface a long way off.'],
  moose: ['Moose', 'Long legs carry it through water deep enough to float a canoe.'],
  gull: ['Herring gull', 'A pale back and black wingtips stand out against the dark water.'],
  jay: ['Whisky jack', 'A soft grey coat and a pale forehead. Watch the branches around camp.'],
  raven: ['Raven', 'Look up for a wedge-shaped tail and long fingers at the wingtips.'],
  squirrel: ['Red squirrel', 'A flash of rust against the spruce. Look along the trunk after it disappears.'],
  hare: ['Snowshoe hare', 'The broad hind feet land in front of the smaller forefeet when it bounds.'],
} as const;
export type Species = keyof typeof wildlife;
interface Observation { kind: Species; day: number; where: string }
export interface Logbook {
  fish: number;
  favourites: string[];
  sightings: Observation[];
  /** Day this screen began keeping the log, including for a pre-journal save. */
  since: number;
  temporary: boolean;
}
const catchSize = LOOT_TABLES.fishing_spot.guaranteed.find(drop => drop.itemId === 'raw_fish')!.minimum;
/**
 * Tom's pencil mark in the crew's book. Keep the same place on later trips,
 * even when the crew visits new shores after meeting him on Whistle Rock.
 */
export function reunionNote(state: GameState): string | undefined {
  if (!state.flags.tom_found) return;
  let first: string | undefined;
  for (const id of state.reachedPlaces ?? []) {
    const place = PLACES_BY_ID[id];
    if (place?.kind !== 'island') continue;
    if (place.islandId === 'whistle_rock') break;
    first = place.name;
    if (place.islandId !== 'home_knoll') break;
  }
  if (first) return `Tom drew a little canoe beside ${first} in the notebook. Then he put both of us in it.`;
  if (state.canoe.name) return `Tom wrote “${state.canoe.name}” on the bow of the canoe he drew. Then he put both of us in it.`;
  return;
}

export const visitedIslands = (state: GameState) =>
  (state.reachedPlaces ?? []).filter(id => PLACES_BY_ID[id]?.kind === 'island').length;
export const tripDay = (state: GameState) => Math.floor(state.time / TUNING.time.daySeconds) + 1;
export function tripLocation(state: GameState, playerId: PlayerId): string {
  const player = playerOf(state, playerId);
  if (player.islandId && state.discoveredIslands.includes(player.islandId)) return ISLANDS_BY_ID[player.islandId].name;
  return REGIONS_BY_ID[player.regionId].name;
}
export function tripDistance(metres: number): string {
  return metres < 1000 ? Math.floor(metres) + ' m' : (metres / 1000).toFixed(1) + ' km';
}

export class ExpeditionLog {
  private readonly store: SessionStorage;
  private key: string | null = null;
  private seed = 0;
  private dirty = false;
  private readonly seen = new Set<Species>();
  book: Logbook = { sightings: [], favourites: [], fish: 0, since: 1, temporary: true };

  constructor(store: SessionStorage) {
    this.store = store;
  }

  remove(slot: number): void {
    try {
      this.store.removeItem(EXPEDITION_PREFIX + slot);
    } catch {
      // The slot operation already succeeded and the old journal is guarded by its seed.
    }
  }

  start(state: GameState, slot: number | null, restore = true): void {
    this.key = slot === null ? null : EXPEDITION_PREFIX + slot;
    this.seed = state.seed;
    this.seen.clear();
    this.dirty = !restore;
    this.book = { sightings: [], favourites: [], fish: 0, since: tripDay(state), temporary: !this.key || !!this.store.temporarySaves };
    if (!this.key || !restore) return;
    try {
      const data = JSON.parse(this.store.getItem(this.key) ?? 'null');
      if (data?.seed !== state.seed || !Array.isArray(data.sightings)) return;
      if (Array.isArray(data.favourites)) {
        this.book.favourites = (state.reachedPlaces ?? []).filter(id => data.favourites.includes(id));
      }
      if (Number.isSafeInteger(data.fish) && data.fish >= 0) this.book.fish = data.fish;
      if (Number.isSafeInteger(data.since) && data.since >= 1 && data.since <= tripDay(state)) this.book.since = data.since;
      for (const entry of data.sightings) {
        if (!entry || typeof entry.kind !== 'string' || !Object.hasOwn(wildlife, entry.kind) || this.seen.has(entry.kind)
          || !Number.isSafeInteger(entry.day) || entry.day < 1 || entry.day > tripDay(state)
          || typeof entry.where !== 'string' || entry.where.length > 100) continue;
        this.book.sightings.push({ kind: entry.kind, day: entry.day, where: entry.where });
        this.seen.add(entry.kind);
      }
    } catch {
      // A damaged entry must never prevent loading a game.
    }
  }

  toggleFavourite(state: GameState, id: string): void {
    if (!state.reachedPlaces?.includes(id)) return;
    const list = this.book.favourites;
    const at = list.indexOf(id);
    if (at < 0) list.push(id);
    else list.splice(at, 1);
    this.dirty = true;
  }

  observe(state: GameState, player: PlayerId, kind: Species): void {
    if (this.seen.has(kind)) return;
    this.seen.add(kind);
    this.book.sightings.push({ kind, day: tripDay(state), where: tripLocation(state, player) });
    this.dirty = true;
  }

  record(events: readonly GameEvent[]): void {
    for (const event of events) {
      // The rig and a rod cast also create item_gained events, which include transfers and dropped fish.
      if (event.type === 'fish_caught') this.book.fish++;
      else if (event.type === 'node_depleted' && NODES_BY_ID[event.nodeId]?.typeId === 'fishing_spot') this.book.fish += catchSize;
      else continue;
      this.dirty = true;
    }
  }

  save(): void {
    if (!this.key || !this.dirty) return;
    try {
      this.store.setItem(this.key, JSON.stringify({ seed: this.seed, ...this.book }));
      this.book.temporary = !!this.store.temporarySaves;
      this.dirty = false;
    } catch {
      this.book.temporary = true;
    }
  }
}
