/**
 * The country room's "go to" list, and what a spot is near: read from the game's own tables (`COUNTRY`, `SEATS`,
 * `ISLANDS`, the rules' landings and ground). Pure: no DOM, no graphics card.
 */
import { COUNTRY, SEATS } from '../data/country.ts';
import { ISLANDS, ISLANDS_BY_ID } from '../data/world.ts';
import type { IslandId } from '../data/types.ts';
import { placeLanding, placeNear, placeShoreGap, shoreGap } from '../sim/country.ts';
import { lakeAt, waterDistances } from '../sim/lakes.ts';
import { terrainHeight } from '../sim/index.ts';

export type MarkKind = 'overview' | 'spawn' | 'goal' | 'place' | 'landing' | 'trail' | 'lake';

export interface Mark {
  /** Stable: `place/home_knoll`, `landing/home_knoll`, `trail/c-p1/start`, `lake/c-foot`, `spawn`, `goal`, `overview`. */
  id: string;
  kind: MarkKind;
  label: string;
  /** A second line: the id in the game's tables, and what it is. */
  note: string;
  x: number;
  z: number;
}

/** The headings of the list, in order. */
export const MARK_GROUPS: { kind: MarkKind; label: string }[] = [
  { kind: 'overview', label: 'The whole country' },
  { kind: 'spawn', label: 'Start and goal' },
  { kind: 'place', label: 'Places' },
  { kind: 'landing', label: 'Landings' },
  { kind: 'trail', label: 'Trail ends' },
  { kind: 'lake', label: 'Lakes' },
];

const middleOf = (pieces: readonly (readonly number[])[]): { x: number; z: number } => {
  let west = Infinity;
  let east = -Infinity;
  let north = Infinity;
  let south = -Infinity;
  for (const [ax, az, , bx, bz] of pieces) {
    west = Math.min(west, ax, bx);
    east = Math.max(east, ax, bx);
    north = Math.min(north, az, bz);
    south = Math.max(south, az, bz);
  }
  return { x: (west + east) / 2, z: (north + south) / 2 };
};

/** Every spot the list offers. */
export function countryMarks(): Mark[] {
  const marks: Mark[] = [];
  marks.push({ id: 'overview', kind: 'overview', label: 'Overview', note: 'the whole lake country from high up', x: 0, z: 0 });
  marks.push({ id: 'spawn', kind: 'spawn', label: 'Spawn', note: `COUNTRY.spawn, on ${COUNTRY.spawn.waterId}`, x: COUNTRY.spawn.x, z: COUNTRY.spawn.z });
  marks.push({ id: 'goal', kind: 'goal', label: 'Goal', note: `COUNTRY.goal, on ${COUNTRY.goal.waterId}`, x: COUNTRY.goal.x, z: COUNTRY.goal.z });
  const seated = ISLANDS.filter((island) => SEATS[island.id] !== undefined);
  for (const island of seated) {
    marks.push({ id: `place/${island.id}`, kind: 'place', label: island.name, note: `${island.id}, slot ${SEATS[island.id].slot}`, x: island.center.x, z: island.center.z });
  }
  for (const island of seated) {
    const landing = placeLanding(island.id);
    marks.push({ id: `landing/${island.id}`, kind: 'landing', label: `${island.name} landing`, note: `${island.id}, where a canoe comes ashore`, x: landing.shore.x, z: landing.shore.z });
  }
  for (const link of COUNTRY.links) {
    if (link.kind !== 'portage') continue;
    const first = link.path[0];
    const last = link.path[link.path.length - 1];
    marks.push({ id: `trail/${link.id}/start`, kind: 'trail', label: `Portage ${link.id}, ${link.from} end`, note: `${link.from} to ${link.to}, first point`, x: first.x, z: first.z });
    marks.push({ id: `trail/${link.id}/end`, kind: 'trail', label: `Portage ${link.id}, ${link.to} end`, note: `${link.from} to ${link.to}, last point`, x: last.x, z: last.z });
  }
  for (const trail of COUNTRY.trails) {
    const first = trail.path[0];
    const last = trail.path[trail.path.length - 1];
    const name = ISLANDS_BY_ID[trail.placeId as IslandId]?.name ?? trail.placeId;
    marks.push({ id: `trail/${trail.id}/start`, kind: 'trail', label: `${name} trail, beach end`, note: `${trail.id}, first point`, x: first.x, z: first.z });
    marks.push({ id: `trail/${trail.id}/end`, kind: 'trail', label: `${name} trail, camp end`, note: `${trail.id}, last point`, x: last.x, z: last.z });
  }
  for (const water of COUNTRY.waters) {
    const middle = middleOf(water.pieces);
    marks.push({ id: `lake/${water.id}`, kind: 'lake', label: `Lake ${water.id}`, note: `${water.kind} water, ${water.regionId}`, x: middle.x, z: middle.z });
  }
  return marks;
}

/** What a pin records about the spot it stands on, from the rules' own ground. */
export interface SpotFacts {
  /** The ground's height (`terrainHeight`): under 0 it is a lake bed. */
  ground: number;
  /** The water's surface is over the ground here. */
  afloat: boolean;
  /** The place whose ground is closest (`placeNear`), and metres outside its plan's rim (negative inside). */
  placeId: IslandId;
  placeName: string;
  placeGap: number;
  /** The lake the spot is on (`lakeAt`), or ashore the one whose drawn water is closest (`waterDistances`); and metres to the nearest shore (`shoreGap`: negative afloat). */
  lakeId: string;
  lakeGap: number;
}

const distances: number[] = [];

export function spotFacts(x: number, z: number): SpotFacts {
  const ground = terrainHeight(x, z);
  const placeId = placeNear(x, z);
  waterDistances(COUNTRY, x, z, distances);
  let lake = 0;
  for (let index = 1; index < COUNTRY.waters.length; index += 1) if (distances[index] < distances[lake]) lake = index;
  const on = lakeAt(COUNTRY, x, z);
  return {
    ground,
    afloat: ground < 0,
    placeId,
    placeName: ISLANDS_BY_ID[placeId].name,
    // placeShoreGap is above 0 inside the plan: a pin says metres outside it.
    placeGap: -placeShoreGap(placeId, x, z),
    lakeId: on ?? COUNTRY.waters[lake].id,
    lakeGap: shoreGap(x, z),
  };
}

/** The surface a camera or a click meets: the ground, or the water's level where the ground lies under it. */
export function surfaceAt(x: number, z: number): number {
  return Math.max(0, terrainHeight(x, z));
}
