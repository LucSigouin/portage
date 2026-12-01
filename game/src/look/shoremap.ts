/**
 * The ground as the water shader sees it: one map baked at load from the rules
 * engine's `terrainHeight` and `baseRoughnessAt`, whatever ground they describe.
 * The shader reads it for the shallows, the foam line and the wet sand, and for
 * how rough the drawn waves are.
 *
 * Two levels. The map itself is a 4 m lattice over the whole box: channel 1 is
 * ground height in metres, channel 2 is roughness without weather. A 4 m cell
 * is too coarse where a shore bends inside it (a bank that meets the water at
 * a kink, an islet a few cells wide), so every 8 m block where the 4 m read
 * is wrong near the waterline also gets a detail page: the same ground at a
 * third of a metre. Open water, dry land and straight shores get none.
 *
 * On the lake country no block needs a page: the rules' ground is itself a 4 m
 * lattice read by blend (`sim/country.ts`), and this map's samples stand on the
 * same points, so the 4 m read is the rules' ground everywhere. The pages stay
 * for a ground that bends inside a cell (and the tests bake one).
 *
 * `readShoreGround` and `readShoreRoughness` repeat the shader's read
 * (water.js `groundAt`, `shoreRoughness`) in JavaScript. Keep them in step.
 */
import * as THREE from 'three';
import { COUNTRY_BOX } from '../sim/country.ts';
import { baseRoughnessAt, terrainHeight } from '../sim/index.ts';

/**
 * The box the map covers, metres: the country's own (north is the low z). All the water lies inside it with land
 * to spare, and a read outside it repeats the edge, which is dry land. The ground's tiles cover the same box and a
 * margin (`ground.ts` `GROUND_BOX`).
 */
export const SHORE_BOX = COUNTRY_BOX;
/** Metres between the map's samples. */
export const SHORE_CELL = 4;
/** A detail page covers a block of this many cells each way. */
export const SHORE_BLOCK_CELLS = 2;
/** Samples along a detail page's side: a block at a third of a metre, both edges included. */
export const SHORE_PAGE_SIDE = 25;
/**
 * The heights the water can touch, metres: two metres of shallows under the lowest trough, the highest crest above.
 * Outside this band the shader draws open water or is hidden by the ground, so the 4 m read is enough.
 */
export const SHORE_BAND = { low: -3, high: 1 } as const;
/** A block gets a detail page when the 4 m read is further than this from the ground, inside the band. Metres. */
export const SHORE_PAGE_TOLERANCE = 0.003;

/** How far outside the band a block's lattice points must all lie before it is passed over unwalked. Metres. */
const SCREEN_MARGIN = { deep: 2, dry: 10 } as const;

export interface ShoreDetail {
  /** Cells along a block's side. */
  blockCells: number;
  /** Blocks across and down. */
  columns: number;
  rows: number;
  /** Samples along a page's side. */
  side: number;
  /** Per block, row by row: its page's number, or -1. */
  pageOf: Int32Array;
  /** Per page: `side` × `side` ground heights, row by row, north-west corner first. */
  pages: Float32Array[];
}

export interface ShoreMap {
  /** Per sample, row by row from the north-west corner: ground height (m), roughness without weather. */
  data: Float32Array;
  columns: number;
  rows: number;
  westX: number;
  northZ: number;
  cell: number;
  /** Fine pages for the blocks where a 4 m cell cannot hold the shore. */
  detail: ShoreDetail;
  /**
   * Per sample, row by row: metres from there to the nearest ground the water can touch (`SHORE_BAND.high` or lower),
   * never more than the truth anywhere between samples, read by bilinear blend (`dryMetres`). 0 at and near the water.
   * The mirror reads it: a mirrored point whose reflection would fall farther inland than this is never seen.
   */
  dry: Float32Array;
}

/** Where everything lies in the texture, in texels. The shader is written from this. */
export interface ShoreLayout {
  width: number;
  height: number;
  westX: number;
  northZ: number;
  cell: number;
  columns: number;
  rows: number;
  blockCells: number;
  blockColumns: number;
  blockRows: number;
  /**
   * Left edge of the block index. Per block: its page's slot column + 1 (0: no page), then twice its slot's row,
   * plus one when the page is in the slot's second channel. Two pages share a slot, one in each channel.
   */
  indexX: number;
  /** Left edge of the pages, and how many stand in a row. */
  pagesX: number;
  pagesAcross: number;
  side: number;
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** The 4 m lattice alone, by bilinear blend. `channel` 0 is ground height, 1 is roughness. */
export function readShoreLattice(map: ShoreMap, x: number, z: number, channel: 0 | 1): number {
  const column = clamp((x - map.westX) / map.cell, 0, map.columns - 1);
  const row = clamp((z - map.northZ) / map.cell, 0, map.rows - 1);
  const west = Math.min(Math.floor(column), map.columns - 2);
  const north = Math.min(Math.floor(row), map.rows - 2);
  const alongX = column - west;
  const alongZ = row - north;
  const at = (c: number, r: number): number => map.data[(r * map.columns + c) * 2 + channel];
  return (at(west, north) * (1 - alongX) + at(west + 1, north) * alongX) * (1 - alongZ)
    + (at(west, north + 1) * (1 - alongX) + at(west + 1, north + 1) * alongX) * alongZ;
}

/** water.js `groundAt`, in JavaScript: the ground the water shader sees at a point. */
export function readShoreGround(map: ShoreMap, x: number, z: number): number {
  const { detail } = map;
  const column = clamp((x - map.westX) / map.cell, 0, map.columns - 1);
  const row = clamp((z - map.northZ) / map.cell, 0, map.rows - 1);
  const blockColumn = Math.min(Math.floor(column / detail.blockCells), detail.columns - 1);
  const blockRow = Math.min(Math.floor(row / detail.blockCells), detail.rows - 1);
  const page = detail.pageOf[blockRow * detail.columns + blockColumn];
  if (page < 0) return readShoreLattice(map, x, z, 0);
  const heights = detail.pages[page];
  const side = detail.side;
  const pageX = (column / detail.blockCells - blockColumn) * (side - 1);
  const pageZ = (row / detail.blockCells - blockRow) * (side - 1);
  const west = Math.min(Math.floor(pageX), side - 2);
  const north = Math.min(Math.floor(pageZ), side - 2);
  const alongX = pageX - west;
  const alongZ = pageZ - north;
  const at = (c: number, r: number): number => heights[r * side + c];
  return (at(west, north) * (1 - alongX) + at(west + 1, north) * alongX) * (1 - alongZ)
    + (at(west, north + 1) * (1 - alongX) + at(west + 1, north + 1) * alongX) * alongZ;
}

/** water.js `shoreRoughness`, in JavaScript: how rough the shader draws the water at a point, without weather. */
export function readShoreRoughness(map: ShoreMap, x: number, z: number): number {
  return readShoreLattice(map, x, z, 1);
}

/**
 * Bake the map from any ground. `bakeShoreMap()` is the game's: the rules engine's own ground and roughness.
 * The two functions are arguments so a test can bake a ground of its own.
 */
export function bakeShoreMapFrom(heightAt: (x: number, z: number) => number, roughnessAt: (x: number, z: number) => number): ShoreMap {
  const { westX, northZ } = SHORE_BOX;
  const cell = SHORE_CELL;
  const columns = Math.round((SHORE_BOX.eastX - westX) / cell) + 1;
  const rows = Math.round((SHORE_BOX.southZ - northZ) / cell) + 1;
  const data = new Float32Array(columns * rows * 2);
  for (let row = 0; row < rows; row += 1) {
    const z = northZ + row * cell;
    for (let column = 0; column < columns; column += 1) {
      const x = westX + column * cell;
      const at = (row * columns + column) * 2;
      data[at] = heightAt(x, z);
      data[at + 1] = roughnessAt(x, z);
    }
  }

  const blockCells = SHORE_BLOCK_CELLS;
  const side = SHORE_PAGE_SIDE;
  const blockColumns = Math.ceil((columns - 1) / blockCells);
  const blockRows = Math.ceil((rows - 1) / blockCells);
  const pageOf = new Int32Array(blockColumns * blockRows).fill(-1);
  const pages: Float32Array[] = [];
  const map: ShoreMap = { data, columns, rows, westX, northZ, cell, detail: { blockCells, columns: blockColumns, rows: blockRows, side, pageOf, pages }, dry: new Float32Array(0) };
  const blockMetres = blockCells * cell;
  const step = blockMetres / (side - 1);
  // The check walks each block at 1 m: every lattice point, every cell's middle, and the quarters between.
  const checkEvery = Math.round(1 / step);
  for (let blockRow = 0; blockRow < blockRows; blockRow += 1) {
    for (let blockColumn = 0; blockColumn < blockColumns; blockColumn += 1) {
      // A block whose lattice points all lie under the band or all above it is open water or dry land.
      let lowest = Infinity;
      let highest = -Infinity;
      for (let r = 0; r <= blockCells; r += 1) {
        for (let c = 0; c <= blockCells; c += 1) {
          const height = data[(Math.min(blockRow * blockCells + r, rows - 1) * columns + Math.min(blockColumn * blockCells + c, columns - 1)) * 2];
          if (height < lowest) lowest = height;
          if (height > highest) highest = height;
        }
      }
      // (with room to spare: a steep bank climbs six metres in one cell, and the walk below is the judge)
      if (highest < SHORE_BAND.low - SCREEN_MARGIN.deep || lowest > SHORE_BAND.high + SCREEN_MARGIN.dry) continue;
      const blockX = westX + blockColumn * blockMetres;
      const blockZ = northZ + blockRow * blockMetres;
      // The block needs a page when the water can touch it anywhere and the 4 m read is wrong anywhere in it:
      // a bank that clips one corner is wrong a cell away from the only point where it is wet.
      let touched = false;
      let bent = false;
      for (let r = 0; r < side && !(touched && bent); r += checkEvery) {
        for (let c = 0; c < side; c += checkEvery) {
          const x = blockX + c * step;
          const z = blockZ + r * step;
          const truth = heightAt(x, z);
          const read = readShoreLattice(map, x, z, 0);
          if (Math.min(truth, read) <= SHORE_BAND.high && Math.max(truth, read) >= SHORE_BAND.low) touched = true;
          if (Math.abs(truth - read) > SHORE_PAGE_TOLERANCE) bent = true;
        }
      }
      const needed = touched && bent;
      if (!needed) continue;
      const heights = new Float32Array(side * side);
      for (let r = 0; r < side; r += 1) {
        for (let c = 0; c < side; c += 1) heights[r * side + c] = heightAt(blockX + c * step, blockZ + r * step);
      }
      pageOf[blockRow * blockColumns + blockColumn] = pages.length;
      pages.push(heights);
    }
  }
  map.dry = dryField(map);
  return map;
}

/** One row's squared distance transform (Felzenszwalb and Huttenlocher), in place: `values` in, squared distances out. */
function distanceRow(values: Float64Array, count: number, stride: number, offset: number, scratch: { f: Float64Array; v: Int32Array; z: Float64Array; d: Float64Array }): void {
  const { f, v, z, d } = scratch;
  for (let at = 0; at < count; at += 1) f[at] = values[offset + at * stride];
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < count; q += 1) {
    if (f[q] === Infinity) continue;
    if (f[v[k]] === Infinity) { v[k] = q; continue; }
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k -= 1;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  if (f[v[0]] === Infinity) {
    for (let at = 0; at < count; at += 1) values[offset + at * stride] = Infinity;
    return;
  }
  k = 0;
  for (let q = 0; q < count; q += 1) {
    while (z[k + 1] < q) k += 1;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
  for (let at = 0; at < count; at += 1) values[offset + at * stride] = d[at];
}

/**
 * Metres from each sample to the nearest one the water can touch, less what lies between samples: two cell
 * diagonals (a point in a cell with a wet corner is within one of that corner, and a blend between samples reads
 * up to one diagonal high) and a metre for the half float. So the blended read is never more than the truth. A block
 * with a page counts as wet at all its corners if its page dips to the water anywhere (its ground bends inside a cell).
 */
export function dryField(map: Pick<ShoreMap, 'data' | 'columns' | 'rows' | 'cell' | 'detail'>): Float32Array {
  const { columns, rows, cell, detail } = map;
  const wet = new Uint8Array(columns * rows);
  for (let at = 0; at < columns * rows; at += 1) if (map.data[at * 2] <= SHORE_BAND.high) wet[at] = 1;
  for (let blockRow = 0; blockRow < detail.rows; blockRow += 1) {
    for (let blockColumn = 0; blockColumn < detail.columns; blockColumn += 1) {
      const page = detail.pageOf[blockRow * detail.columns + blockColumn];
      if (page < 0 || !detail.pages[page].some((height) => height <= SHORE_BAND.high)) continue;
      for (let r = 0; r <= detail.blockCells; r += 1) {
        for (let c = 0; c <= detail.blockCells; c += 1) wet[Math.min(blockRow * detail.blockCells + r, rows - 1) * columns + Math.min(blockColumn * detail.blockCells + c, columns - 1)] = 1;
      }
    }
  }
  const squared = new Float64Array(columns * rows);
  for (let at = 0; at < columns * rows; at += 1) squared[at] = wet[at] ? 0 : Infinity;
  const longest = Math.max(columns, rows);
  const scratch = { f: new Float64Array(longest), v: new Int32Array(longest), z: new Float64Array(longest + 1), d: new Float64Array(longest) };
  for (let row = 0; row < rows; row += 1) distanceRow(squared, columns, 1, row * columns, scratch);
  for (let column = 0; column < columns; column += 1) distanceRow(squared, rows, columns, column, scratch);
  const slack = 2 * Math.SQRT2 * cell + 1;
  const dry = new Float32Array(columns * rows);
  // No water anywhere: every sample is as far from it as the map can say.
  for (let at = 0; at < columns * rows; at += 1) dry[at] = Math.max(0, Math.min(60000, Math.sqrt(squared[at]) * cell - slack));
  return dry;
}

/** The mirror's read of `dry` at a point, as the shader does it (palette.js): the 4 m lattice by bilinear blend. */
export function dryMetres(map: ShoreMap, x: number, z: number): number {
  const column = clamp((x - map.westX) / map.cell, 0, map.columns - 1);
  const row = clamp((z - map.northZ) / map.cell, 0, map.rows - 1);
  const west = Math.min(Math.floor(column), map.columns - 2);
  const north = Math.min(Math.floor(row), map.rows - 2);
  const alongX = column - west;
  const alongZ = row - north;
  const at = (c: number, r: number): number => map.dry[r * map.columns + c];
  return (at(west, north) * (1 - alongX) + at(west + 1, north) * alongX) * (1 - alongZ)
    + (at(west, north + 1) * (1 - alongX) + at(west + 1, north + 1) * alongX) * alongZ;
}

/** The game's shore map: the rules engine's ground and its roughness, baked once at load. */
export function bakeShoreMap(): ShoreMap {
  return bakeShoreMapFrom(terrainHeight, baseRoughnessAt);
}

const TEXTURE_WIDTH = 2048;

/** Where the map, the block index and the pages stand in the texture. */
export function shoreLayout(map: ShoreMap): ShoreLayout {
  const { detail } = map;
  const indexX = Math.ceil((map.columns + 1) / 4) * 4;
  const pagesX = indexX + Math.ceil((detail.columns + 1) / 4) * 4;
  const pagesAcross = Math.floor((TEXTURE_WIDTH - pagesX) / detail.side);
  const pageRows = Math.ceil(Math.ceil(detail.pages.length / 2) / pagesAcross);
  return {
    // With no page to hold (the lake country), the texture ends at the block index.
    width: detail.pages.length === 0 ? pagesX : TEXTURE_WIDTH,
    height: Math.max(map.rows, detail.rows, pageRows * detail.side),
    westX: map.westX, northZ: map.northZ, cell: map.cell, columns: map.columns, rows: map.rows,
    blockCells: detail.blockCells, blockColumns: detail.columns, blockRows: detail.rows,
    indexX, pagesX, pagesAcross, side: detail.side,
  };
}

/**
 * The map as one texture of half floats. The lattice stands in the top-left corner (height, roughness, dry metres),
 * the block index beside it, the pages beside that, two to a slot (one in each channel). `userData.shore` is its `ShoreLayout`: `createWater` reads it.
 */
export function shoreMapTexture(map: ShoreMap): THREE.DataTexture {
  const layout = shoreLayout(map);
  const { width, height } = layout;
  const texels = new Uint16Array(width * height * 4);
  const half = THREE.DataUtils.toHalfFloat;
  for (let row = 0; row < map.rows; row += 1) {
    for (let column = 0; column < map.columns; column += 1) {
      const from = (row * map.columns + column) * 2;
      const to = (row * width + column) * 4;
      texels[to] = half(map.data[from]);
      texels[to + 1] = half(map.data[from + 1]);
      texels[to + 2] = half(map.dry[row * map.columns + column]);
    }
  }
  const { detail } = map;
  for (let blockRow = 0; blockRow < detail.rows; blockRow += 1) {
    for (let blockColumn = 0; blockColumn < detail.columns; blockColumn += 1) {
      const page = detail.pageOf[blockRow * detail.columns + blockColumn];
      if (page < 0) continue;
      const to = (blockRow * width + layout.indexX + blockColumn) * 4;
      const slot = page >> 1;
      texels[to] = half((slot % layout.pagesAcross) + 1);
      texels[to + 1] = half(Math.floor(slot / layout.pagesAcross) * 2 + (page & 1));
    }
  }
  detail.pages.forEach((heights, page) => {
    const slot = page >> 1;
    const left = layout.pagesX + (slot % layout.pagesAcross) * detail.side;
    const top = Math.floor(slot / layout.pagesAcross) * detail.side;
    for (let r = 0; r < detail.side; r += 1) {
      for (let c = 0; c < detail.side; c += 1) texels[((top + r) * width + left + c) * 4 + (page & 1)] = half(heights[r * detail.side + c]);
    }
  });
  const texture = new THREE.DataTexture(texels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.userData.shore = layout;
  texture.needsUpdate = true;
  return texture;
}
