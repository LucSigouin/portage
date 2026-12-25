/**
 * The trees the bull goes round. The rules have no trunks in the thick bush, since nobody can walk in, nor for the single trees along the
 * shore. So that it keeps clear of those that are drawn, these are the same draws as in `forest.ts`: the canopy's for one ground tile at a
 * time, the shore's for the country round one point.
 */
import { COUNTRY } from '../../data/country.ts';
import { fallsBlock } from '../../data/falls.ts';
import { shoal } from '../../data/river.ts';
import { onRoad } from '../../data/road.ts';
import { bushEdge, COUNTRY_BOX, placeAt, shoreGap, TRAIL_HALF_WIDTH } from '../../sim/country.ts';
import { terrainHeight } from '../../sim/index.ts';
import { trailDistance } from '../../sim/lakes.ts';
import { BUSH_FRINGE, CANOPY, CANOPY_LOWEST, SHORE_FOREST_BAND } from '../forest.ts';
import { GROUND_BOX, TILE_COLUMNS, TILE_ROWS, TILE_SIZE } from '../ground.ts';
import { seededRandom } from '../scatter.ts';

/** Where a tree would stand. Whether one does is worked out when somebody first comes by. */
export interface Trunk {
  x: number;
  z: number;
  radius: number;
  stands?: boolean;
}

/** Cells along a tile: the last one runs over its edge, and stays empty there. */
const ACROSS = Math.ceil(TILE_SIZE / CANOPY.spacing);
/** The thickest trunk's radius, metres. */
const THICKEST = 0.2 * CANOPY.scale.most;
const tiles = new Map<number, Trunk[]>();

function trunksOf(column: number, row: number): Trunk[] {
  const index = row * TILE_COLUMNS + column;
  let trunks = tiles.get(index);
  if (!trunks) {
    const draw = seededRandom(90_000 + index), { spacing, scale } = CANOPY;
    trunks = Array.from({ length: ACROSS * ACROSS }, (_, cell) => {
      const x = GROUND_BOX.westX + column * TILE_SIZE + ((cell % ACROSS) + draw()) * spacing;
      const z = GROUND_BOX.northZ + row * TILE_SIZE + (Math.floor(cell / ACROSS) + draw()) * spacing;
      // The third draw is the way it faces.
      draw();
      return { x, z, radius: 0.2 * (scale.least + draw() * (scale.most - scale.least)) };
    });
    tiles.set(index, trunks);
  }
  return trunks;
}

/** Whether one of them stands within so many metres. */
export function trunkNear(x: number, z: number, room: number): boolean {
  const { westX, northZ } = GROUND_BOX, { spacing } = CANOPY, reach = room + THICKEST;
  for (let row = Math.max(0, Math.floor((z - reach - northZ) / TILE_SIZE)); row < TILE_ROWS && northZ + row * TILE_SIZE <= z + reach; row += 1) {
    for (let column = Math.max(0, Math.floor((x - reach - westX) / TILE_SIZE)); column < TILE_COLUMNS && westX + column * TILE_SIZE <= x + reach; column += 1) {
      const west = westX + column * TILE_SIZE, north = northZ + row * TILE_SIZE, trunks = trunksOf(column, row);
      const cell = (metres: number): number => Math.min(ACROSS - 1, Math.max(0, Math.floor(metres / spacing)));
      for (let down = cell(z - reach - north); down <= cell(z + reach - north); down += 1) {
        for (let along = cell(x - reach - west); along <= cell(x + reach - west); along += 1) {
          const trunk = trunks[down * ACROSS + along];
          if (Math.hypot(trunk.x - x, trunk.z - z) >= room + trunk.radius) continue;
          trunk.stands ??= trunk.x < west + TILE_SIZE && trunk.z < north + TILE_SIZE && bushEdge(trunk.x, trunk.z) > 0 && placeAt(trunk.x, trunk.z) === null
            && !fallsBlock(trunk.x, trunk.z, 3) && !onRoad(trunk.x, trunk.z, 1.6) && terrainHeight(trunk.x, trunk.z) > CANOPY_LOWEST;
          if (trunk.stands) return true;
        }
      }
    }
  }
  return false;
}

/** The shore band's cells and how many metres of them are planted at a time, as in `forest.ts`: one run of draws goes over the whole country. */
const BAND = { spacing: 11, chunk: 320 } as const;

/**
 * The single trees along the shore and the young spruce at the bush's waterline that stand within so many metres of a point. Those of one
 * part of the country at a time, so that nobody has to wait for all of them at once.
 */
export function* shoreTrunks(x: number, z: number, reach: number): Generator<Trunk[], undefined> {
  const { westX, northZ, eastX, southZ } = COUNTRY_BOX;
  const close = (px: number, pz: number): boolean => Math.abs(px - x) < reach && Math.abs(pz - z) < reach;
  const draw = seededRandom(4242);
  for (let south = northZ; south < southZ; south += BAND.chunk) {
    for (let east = westX; east < eastX; east += BAND.chunk) {
      const found: Trunk[] = [];
      for (let row = south; row < Math.min(southZ, south + BAND.chunk); row += BAND.spacing) {
        for (let column = east; column < Math.min(eastX, east + BAND.chunk); column += BAND.spacing) {
          const px = column + draw() * BAND.spacing, pz = row + draw() * BAND.spacing;
          draw();
          const scale = 1 + draw() * 0.9;
          if (!close(px, pz) || Math.hypot(px - shoal.x, pz - shoal.z) < 16) continue;
          const gap = shoreGap(px, pz);
          if (gap < SHORE_FOREST_BAND.from || gap > SHORE_FOREST_BAND.to || bushEdge(px, pz) > 0 || placeAt(px, pz) !== null) continue;
          if (terrainHeight(px, pz) > 1 && !fallsBlock(px, pz, 3) && !onRoad(px, pz, 1.25) && trailDistance(COUNTRY, px, pz) >= TRAIL_HALF_WIDTH) found.push({ x: px, z: pz, radius: 0.2 * scale });
        }
      }
      yield found;
    }
  }
  const { spacing, scale } = BUSH_FRINGE, across = Math.ceil(TILE_SIZE / spacing);
  const tile = (metres: number, most: number): number => Math.min(most - 1, Math.max(0, Math.floor(metres / TILE_SIZE)));
  for (let row = tile(z - reach - GROUND_BOX.northZ, TILE_ROWS); row <= tile(z + reach - GROUND_BOX.northZ, TILE_ROWS); row += 1) {
    for (let column = tile(x - reach - GROUND_BOX.westX, TILE_COLUMNS); column <= tile(x + reach - GROUND_BOX.westX, TILE_COLUMNS); column += 1) {
      const west = GROUND_BOX.westX + column * TILE_SIZE, north = GROUND_BOX.northZ + row * TILE_SIZE, young = seededRandom(190_000 + row * TILE_COLUMNS + column);
      const found: Trunk[] = [];
      for (let cell = 0; cell < across * across; cell += 1) {
        const px = west + ((cell % across) + young()) * spacing, pz = north + (Math.floor(cell / across) + young()) * spacing;
        young();
        const size = scale.least + young() * (scale.most - scale.least);
        if (!close(px, pz) || px >= west + TILE_SIZE || pz >= north + TILE_SIZE || shoreGap(px, pz) > BUSH_FRINGE.reach || bushEdge(px, pz) <= 0) continue;
        if (placeAt(px, pz) === null && !fallsBlock(px, pz, 3) && !onRoad(px, pz, 1.6) && terrainHeight(px, pz) > CANOPY_LOWEST) found.push({ x: px, z: pz, radius: 0.2 * size });
      }
      yield found;
    }
  }
  return undefined;
}
