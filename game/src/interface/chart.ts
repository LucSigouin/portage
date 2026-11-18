/**
 * The paper map, painted: the map panel's (M).
 *
 * The whole country is painted once, on a hidden canvas the size of the sheet (`SHEET_PIXELS_PER_METRE`), from the
 * paper map's list (`papermap.ts`) in its ink and wash layers (`paperink.ts`), then aged: the paper's grain and the
 * wash's blotches. The map panel shows the whole sheet, portrait. No word is ever painted: a place's name is written
 * over the map by the panel, in the page.
 *
 * Nothing here runs on a clock. The sheet is painted when the game has a quiet moment after it starts
 * (`preparePaperSheet`, asked for by the interface as the HUD is built), or at once when the map needs it first.
 */
import './pings.css';
import './papermap.css';
import type { ChartModel, ChartPingModel, InterfaceIntent } from '../client/contracts.ts';
import { gamePaperMap } from './papermap.ts';
import type { PaperMap } from './papermap.ts';
import { PAPER_COLOUR, SHEET_PIXELS_PER_METRE, paperInk } from './paperink.ts';
import type { InkLayer } from './paperink.ts';

// The theme's tokens (theme.css), for a canvas that cannot read them by name.
const INK = '#2a2b33';
const PAPER = '#f3ebd9';

// --- The sheet -------------------------------------------------------------------------------

/** The sheet's edges, world metres: the whole country, north up. */
export interface SheetBox { westX: number; eastX: number; northZ: number; southZ: number }

/** A fixed 0..1 number from two whole numbers: the paper's grain, the same on every run. */
function grain(a: number, b: number): number {
  let hash = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + 0x3c6ef372, 0x85ebca77);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

/** Draw the ink layers on a context whose transform puts world metres on the sheet. Paths only: never a word. */
export function paintInk(
  context: CanvasRenderingContext2D, layers: readonly InkLayer[], pixelsPerMetre: number, soften = true, paths?: readonly (Path2D | null)[],
): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const [index, layer] of layers.entries()) {
    if (!layer.d) continue;
    const path = paths?.[index] ?? new Path2D(layer.d);
    context.globalAlpha = layer.opacity ?? 1;
    context.filter = soften && layer.soften ? `blur(${(layer.soften * pixelsPerMetre).toFixed(2)}px)` : 'none';
    if (layer.fill) {
      context.fillStyle = layer.fill;
      context.fill(path, layer.fillRule ?? 'nonzero');
    }
    if (layer.stroke) {
      context.strokeStyle = layer.stroke;
      context.lineWidth = layer.width ?? 1;
      context.setLineDash(layer.dash ? [...layer.dash] : []);
      context.stroke(path);
    }
  }
  context.setLineDash([]);
  context.filter = 'none';
  context.globalAlpha = 1;
}

/** The paper's two textures for a sheet `width` by `height` pixels: the wash's blotches and the fine grain. */
interface PaperTextures { blotch: HTMLCanvasElement; fine: HTMLCanvasElement }

/** Make the paper's textures. Made of fixed numbers: the same paper every time. */
function paperTextures(width: number, height: number): PaperTextures | null {
  const blotch = document.createElement('canvas');
  blotch.width = Math.ceil(width / 24);
  blotch.height = Math.ceil(height / 24);
  const blotchContext = blotch.getContext('2d');
  const fine = document.createElement('canvas');
  fine.width = 128;
  fine.height = 128;
  const fineContext = fine.getContext('2d');
  if (!blotchContext || !fineContext) return null;
  const coarse = blotchContext.createImageData(blotch.width, blotch.height);
  for (let index = 0; index < blotch.width * blotch.height; index += 1) {
    const column = index % blotch.width;
    const row = (index - column) / blotch.width;
    // Two octaves, so the blotches have edges of their own.
    const value = 0.65 * grain(column >> 2, row >> 2) + 0.35 * grain(column, row + 7000);
    const shade = Math.round(243 + value * 12);
    coarse.data[index * 4] = shade;
    coarse.data[index * 4 + 1] = Math.round(shade * 0.985);
    coarse.data[index * 4 + 2] = Math.round(shade * 0.95);
    coarse.data[index * 4 + 3] = 255;
  }
  blotchContext.putImageData(coarse, 0, 0);
  const speckle = fineContext.createImageData(128, 128);
  for (let index = 0; index < 128 * 128; index += 1) {
    const shade = Math.round(246 + grain(index, 99) * 9);
    speckle.data[index * 4] = shade;
    speckle.data[index * 4 + 1] = shade;
    speckle.data[index * 4 + 2] = Math.round(shade * 0.97);
    speckle.data[index * 4 + 3] = 255;
  }
  fineContext.putImageData(speckle, 0, 0);
  return { blotch, fine };
}

/**
 * Age a painted sheet: broad blotches where the wash dried darker or paler, and the paper's fine grain, both
 * multiplied in, so the colour is never flat. The sheet's top left corner is at `left`, `top` of the canvas and it is
 * `scale` times the size it was painted at (`SHEET_PIXELS_PER_METRE`); the canvas is `width` by `height`.
 */
function laySheetAge(
  context: CanvasRenderingContext2D, textures: PaperTextures, sheetWidth: number, sheetHeight: number,
  left: number, top: number, scale: number, width: number, height: number,
): void {
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'multiply';
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.filter = `blur(${6 * scale}px)`;
  context.drawImage(textures.blotch, left, top, sheetWidth * scale, sheetHeight * scale);
  context.filter = 'none';
  const pattern = context.createPattern(textures.fine, 'repeat');
  if (pattern) {
    if (scale !== 1 || left !== 0 || top !== 0) pattern.setTransform?.(new DOMMatrix([scale, 0, 0, scale, left, top]));
    context.fillStyle = pattern;
    context.fillRect(0, 0, width, height);
  }
  context.restore();
}

/** Age the painted sheet, at the size it is painted at. */
function agePaper(context: CanvasRenderingContext2D, width: number, height: number): void {
  const textures = paperTextures(width, height);
  if (textures) laySheetAge(context, textures, width, height, 0, 0, 1, width, height);
}

/** Paint a paper map on a canvas of the sheet's size. */
export function paintSheet(context: CanvasRenderingContext2D, map: PaperMap, pixelsPerMetre = SHEET_PIXELS_PER_METRE): void {
  const width = Math.round((map.eastX - map.westX) * pixelsPerMetre);
  const height = Math.round((map.southZ - map.northZ) * pixelsPerMetre);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = PAPER_COLOUR;
  context.fillRect(0, 0, width, height);
  context.setTransform(pixelsPerMetre, 0, 0, pixelsPerMetre, -map.westX * pixelsPerMetre, -map.northZ * pixelsPerMetre);
  paintInk(context, paperInk(map), pixelsPerMetre);
  agePaper(context, width, height);
  context.setTransform(1, 0, 0, 1, 0, 0);
}

let sheet: HTMLCanvasElement | null = null;
let waiting: (() => void)[] = [];

/** The game's paper map, painted: made on first call (about a second), then the same canvas. */
export function paperSheet(): HTMLCanvasElement {
  if (sheet) return sheet;
  const map = gamePaperMap();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round((map.eastX - map.westX) * SHEET_PIXELS_PER_METRE);
  canvas.height = Math.round((map.southZ - map.northZ) * SHEET_PIXELS_PER_METRE);
  const context = canvas.getContext('2d');
  if (context) paintSheet(context, map);
  sheet = canvas;
  const told = waiting;
  waiting = [];
  for (const tell of told) tell();
  return sheet;
}

const halves: HTMLCanvasElement[] = [];

/**
 * The painted sheet at about `pixels` wide or more, halved step by step from the full sheet: one big shrink in one
 * draw skips pixels and leaves the forest speckled; halving averages every pixel in. Each half is made once.
 */
function sheetNear(painted: HTMLCanvasElement, pixels: number): HTMLCanvasElement {
  let source = painted;
  let step = 0;
  while (source.width / 2 >= pixels && source.width >= 4) {
    let half = halves[step];
    if (!half) {
      half = document.createElement('canvas');
      half.width = Math.round(source.width / 2);
      half.height = Math.round(source.height / 2);
      const context = half.getContext('2d');
      if (!context) return source;
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, half.width, half.height);
      halves[step] = half;
    }
    source = half;
    step += 1;
  }
  return source;
}

// --- The sheet painted sharp, for a close zoom ---------------------------------------------------

/**
 * A piece of the sheet painted again from its ink at a zoom's own size, for when the painted sheet stretched would
 * blur: the world from `westX`, `northZ` at `pixelsPerMetre`, on a canvas of its own.
 */
export interface SharpPiece { canvas: HTMLCanvasElement; pixelsPerMetre: number; westX: number; northZ: number }

let sharpInk: { layers: readonly InkLayer[]; paths: (Path2D | null)[]; textures: PaperTextures | null; width: number; height: number } | null = null;

/** The ink's layers and their paths, made once: a close zoom paints them again and again. */
function sharpInkOnce(): NonNullable<typeof sharpInk> {
  if (sharpInk) return sharpInk;
  const map = gamePaperMap();
  const layers = paperInk(map);
  const width = Math.round((map.eastX - map.westX) * SHEET_PIXELS_PER_METRE);
  const height = Math.round((map.southZ - map.northZ) * SHEET_PIXELS_PER_METRE);
  sharpInk = { layers, paths: layers.map((layer) => (layer.d ? new Path2D(layer.d) : null)), textures: paperTextures(width, height), width, height };
  return sharpInk;
}

/**
 * Paint the piece of the sheet from `westX`, `northZ`, `width` by `height` pixels at `pixelsPerMetre`, from the ink:
 * the same paper, wash, ink and age as the painted sheet, only drawn at this size, so nothing is stretched.
 */
export function paintSharpPiece(pixelsPerMetre: number, westX: number, northZ: number, width: number, height: number): SharpPiece | null {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d');
  if (!context) return null;
  const ink = sharpInkOnce();
  const box = sheetBox();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = PAPER_COLOUR;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.setTransform(pixelsPerMetre, 0, 0, pixelsPerMetre, -westX * pixelsPerMetre, -northZ * pixelsPerMetre);
  paintInk(context, ink.layers, pixelsPerMetre, true, ink.paths);
  const scale = pixelsPerMetre / SHEET_PIXELS_PER_METRE;
  if (ink.textures) {
    laySheetAge(context, ink.textures, ink.width, ink.height, (box.westX - westX) * pixelsPerMetre, (box.northZ - northZ) * pixelsPerMetre,
      scale, canvas.width, canvas.height);
  }
  context.setTransform(1, 0, 0, 1, 0, 0);
  return { canvas, pixelsPerMetre, westX, northZ };
}

/** The sheet if it is painted, or null; `then` is called once when it is. */
function sheetIfReady(then: () => void): HTMLCanvasElement | null {
  if (sheet) return sheet;
  if (!waiting.includes(then)) waiting.push(then);
  return null;
}

/** Paint the sheet in the game's next quiet moment, so neither map waits on it. */
export function preparePaperSheet(): void {
  if (sheet) return;
  const idle = (globalThis as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(() => void paperSheet(), { timeout: 1500 });
  else setTimeout(() => void paperSheet(), 200);
}

/** The game's sheet box, world metres. */
export function sheetBox(): SheetBox {
  const map = gamePaperMap();
  return { westX: map.westX, eastX: map.eastX, northZ: map.northZ, southZ: map.southZ };
}

// --- Painting a window onto the sheet -------------------------------------------------------

/** What part of the world a canvas shows: the world point at its middle, and its pixels per metre. */
export interface ChartView {
  middleX: number;
  middleZ: number;
  pixelsPerMetre: number;
  /** Device pixels to one CSS pixel: the pens are this much wider. */
  pixelRatio: number;
}

/** The world point to a canvas pixel, on a canvas `width` by `height` (square when one size is given). */
export function toCanvas(view: ChartView, width: number, x: number, z: number, height = width): [number, number] {
  return [width / 2 + (x - view.middleX) * view.pixelsPerMetre, height / 2 + (z - view.middleZ) * view.pixelsPerMetre];
}

/**
 * Lay the sheet under a view on a canvas `width` by `height`: plain paper where the sheet has not been painted yet
 * (it is asked for, and `then` runs when it is ready), and plain paper past the sheet's edge.
 */
function paintWindow(
  context: CanvasRenderingContext2D, width: number, height: number, view: ChartView, then: () => void, sharp: SharpPiece | null = null,
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER_COLOUR;
  context.fillRect(0, 0, width, height);
  // A piece painted sharp that holds the whole view: laid from it, at its own size or near it.
  if (sharp && pieceHolds(sharp, view, width, height)) {
    const scale = view.pixelsPerMetre / sharp.pixelsPerMetre;
    const [left, top] = toCanvas(view, width, sharp.westX, sharp.northZ, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(sharp.canvas, left, top, sharp.canvas.width * scale, sharp.canvas.height * scale);
    return;
  }
  const painted = sheetIfReady(then);
  if (!painted) {
    preparePaperSheet();
    return;
  }
  const box = sheetBox();
  const [left, top] = toCanvas(view, width, box.westX, box.northZ, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  const wide = (box.eastX - box.westX) * view.pixelsPerMetre;
  context.drawImage(sheetNear(painted, wide), left, top, wide, (box.southZ - box.northZ) * view.pixelsPerMetre);
}

/** Whether a sharp piece covers every pixel of a view, and is near enough its size to be laid in its place. */
export function pieceHolds(piece: SharpPiece, view: ChartView, width: number, height: number): boolean {
  const scale = view.pixelsPerMetre / piece.pixelsPerMetre;
  if (scale < 0.75 || scale > 1.34) return false;
  const [left, top] = toCanvas(view, width, piece.westX, piece.northZ, height);
  return left <= 0.5 && top <= 0.5 && left + piece.canvas.width * scale >= width - 0.5 && top + piece.canvas.height * scale >= height - 0.5;
}

/** A close zoom needs the sheet painted sharp when the painted sheet would be stretched more than this. */
const STRETCH_BEFORE_SHARP = 1.15;
/** How long the wheel and the drag rest before the sharp piece is painted, milliseconds. */
const SHARP_REST_MILLISECONDS = 120;

/**
 * The part of the world a sharp piece for `view` paints: the view and half a panel more each way (so a drag shows
 * sharp paper at once), cut at the sheet's edge, in whole pixels of the view's size.
 */
export function sharpPieceBox(box: SheetBox, view: ChartView, width: number, height: number): { westX: number; northZ: number; width: number; height: number } {
  const metresWide = width / view.pixelsPerMetre;
  const metresTall = height / view.pixelsPerMetre;
  const westX = Math.max(box.westX, view.middleX - metresWide);
  const northZ = Math.max(box.northZ, view.middleZ - metresTall);
  const eastX = Math.min(box.eastX, view.middleX + metresWide);
  const southZ = Math.min(box.southZ, view.middleZ + metresTall);
  return {
    westX, northZ,
    width: Math.ceil((eastX - westX) * view.pixelsPerMetre),
    height: Math.ceil((southZ - northZ) * view.pixelsPerMetre),
  };
}

// --- Pings ------------------------------------------------------------------------------------

/**
 * A ping's mark: a glint, a four-pointed star taller than it is wide, in its player's colour with an ink line
 * round it. Half its height, half its width and its waist, in CSS pixels.
 */
export const PING_MARK = { tall: 10.5, wide: 6, waist: 2.1 } as const;

/** A click this near a ping's mark, in CSS pixels, is a click on the mark: it takes the ping down. */
export const PING_GRAB = 12;

function pingPath(context: CanvasRenderingContext2D, x: number, y: number, unit: number): void {
  const tall = PING_MARK.tall * unit;
  const wide = PING_MARK.wide * unit;
  const waist = PING_MARK.waist * unit;
  context.beginPath();
  context.moveTo(x, y - tall);
  context.lineTo(x + waist, y - waist);
  context.lineTo(x + wide, y);
  context.lineTo(x + waist, y + waist);
  context.lineTo(x, y + tall);
  context.lineTo(x - waist, y + waist);
  context.lineTo(x - wide, y);
  context.lineTo(x - waist, y - waist);
  context.closePath();
}

/** Draw a ping's mark at each place, in canvas pixels. `unit` is device pixels to a CSS pixel. */
export function paintPingMarks(context: CanvasRenderingContext2D, places: readonly { x: number; y: number; color: string }[], unit: number): void {
  context.lineJoin = 'round';
  for (const place of places) {
    pingPath(context, place.x, place.y, unit);
    context.fillStyle = place.color || PAPER;
    context.fill();
    context.strokeStyle = INK;
    context.lineWidth = 1.3 * unit;
    context.stroke();
    // An ink dot on the spot itself.
    context.beginPath();
    context.arc(place.x, place.y, 1.1 * unit, 0, Math.PI * 2);
    context.fillStyle = INK;
    context.fill();
  }
}

/** The map panel's view of the world: the whole sheet, filling a canvas `width` by `height`. */
export function mapChartView(box: SheetBox, width: number, height: number, pixelRatio: number): ChartView {
  return {
    middleX: (box.westX + box.eastX) / 2,
    middleZ: (box.northZ + box.southZ) / 2,
    pixelsPerMetre: Math.min(width / (box.eastX - box.westX), height / (box.southZ - box.northZ)),
    pixelRatio,
  };
}

// --- Zoom (Luc, 2026-11-17: "we need to be able to zoom on the map") ---------------------------

/** The closest the map panel zooms: the whole sheet times this. */
export const MAP_ZOOM_MOST = 6;
/** One step of `+` or `-`. */
export const MAP_ZOOM_KEY_STEP = 1.5;
/** A press that moves more than this, in CSS pixels, is a drag: it marks nothing. */
export const MAP_DRAG_SLOP = 5;

/**
 * How the map panel is zoomed: 1 is the whole sheet, `MAP_ZOOM_MOST` the closest; and the world spot at the panel's
 * middle. In world metres, not pixels, so a window of another size keeps the same place in the middle.
 * Each screen's own: never in the save, never on the crew's wire.
 */
export interface MapZoom { zoom: number; middleX: number; middleZ: number }

/** The whole sheet: how the map opens the first time in a game. */
export function wholeSheet(box: SheetBox): MapZoom {
  return { zoom: 1, middleX: (box.westX + box.eastX) / 2, middleZ: (box.northZ + box.southZ) / 2 };
}

/** A metre is how many pixels on a panel `width` by `height`, at the whole sheet. */
const fitPixelsPerMetre = (box: SheetBox, width: number, height: number): number =>
  Math.min(width / (box.eastX - box.westX), height / (box.southZ - box.northZ));

/** One middle, kept so the panel never shows past the sheet's edge: centred on the sheet when the panel is wider. */
function clampMiddle(middle: number, low: number, high: number, half: number): number {
  if (half * 2 >= high - low - 1e-6) return (low + high) / 2;
  return Math.min(high - half, Math.max(low + half, middle));
}

/**
 * A zoom made lawful: between the whole sheet and the closest, and its middle moved just enough that the panel
 * shows only sheet (no empty paper past the edge). A zoom within a hair of 1 is the whole sheet.
 */
export function clampZoom(box: SheetBox, width: number, height: number, wanted: MapZoom): MapZoom {
  let zoom = Math.min(MAP_ZOOM_MOST, Math.max(1, Number.isFinite(wanted.zoom) ? wanted.zoom : 1));
  if (zoom < 1.001) zoom = 1;
  if (!(width > 0) || !(height > 0)) return { zoom, middleX: wanted.middleX, middleZ: wanted.middleZ };
  const pixelsPerMetre = fitPixelsPerMetre(box, width, height) * zoom;
  return {
    zoom,
    middleX: clampMiddle(wanted.middleX, box.westX, box.eastX, width / 2 / pixelsPerMetre),
    middleZ: clampMiddle(wanted.middleZ, box.northZ, box.southZ, height / 2 / pixelsPerMetre),
  };
}

/** The map panel's view at a zoom, on a canvas `width` by `height`. At zoom 1 it is `mapChartView`, exactly. */
export function zoomedChartView(box: SheetBox, width: number, height: number, pixelRatio: number, zoom: MapZoom): ChartView {
  if (zoom.zoom === 1) return mapChartView(box, width, height, pixelRatio);
  return { middleX: zoom.middleX, middleZ: zoom.middleZ, pixelsPerMetre: fitPixelsPerMetre(box, width, height) * zoom.zoom, pixelRatio };
}

/** The world spot under a pixel of a canvas `width` by `height`, in metres (not rounded). */
export function spotUnder(view: ChartView, width: number, height: number, x: number, y: number): { x: number; z: number } {
  return { x: view.middleX + (x - width / 2) / view.pixelsPerMetre, z: view.middleZ + (y - height / 2) / view.pixelsPerMetre };
}

/**
 * Zoom by `factor` (over 1 is closer) toward the pixel `x`, `y` of a panel `width` by `height`: the spot under that
 * pixel stays under it, unless the sheet's edge or the zoom's ends stop it.
 */
export function zoomAt(box: SheetBox, width: number, height: number, from: MapZoom, factor: number, x: number, y: number): MapZoom {
  const start = clampZoom(box, width, height, from);
  const before = zoomedChartView(box, width, height, 1, start);
  const spot = spotUnder(before, width, height, x, y);
  const zoom = Math.min(MAP_ZOOM_MOST, Math.max(1, start.zoom * factor));
  const pixelsPerMetre = fitPixelsPerMetre(box, width, height) * zoom;
  return clampZoom(box, width, height, {
    zoom, middleX: spot.x - (x - width / 2) / pixelsPerMetre, middleZ: spot.z - (y - height / 2) / pixelsPerMetre,
  });
}

/** Move the sheet by a drag of `dx`, `dy` pixels: the paper follows the pointer, and stops at its edge. */
export function panBy(box: SheetBox, width: number, height: number, from: MapZoom, dx: number, dy: number): MapZoom {
  const start = clampZoom(box, width, height, from);
  const pixelsPerMetre = fitPixelsPerMetre(box, width, height) * start.zoom;
  return clampZoom(box, width, height, { zoom: start.zoom, middleX: start.middleX - dx / pixelsPerMetre, middleZ: start.middleZ - dy / pixelsPerMetre });
}

/** The zoom a wheel's turn gives: a notch (100) is about a quarter closer or farther; down is farther. */
export function wheelFactor(deltaY: number, deltaMode = 0): number {
  const pixels = deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-Math.max(-300, Math.min(300, pixels)) * 0.0022);
}

/**
 * What a click on the map panel's sheet asks for. `x`, `y` are from the sheet's top left corner and `width`,
 * `height` its size, all in the same pixels; `grab` is how near a mark counts as on it; `zoom` how the panel is
 * zoomed (the whole sheet when not given).
 * - Off the sheet: nothing.
 * - On a ping's mark (the nearest, when two are close): take that ping down.
 * - Anywhere else: mark that very spot, to the metre. Places pull nothing toward them.
 */
export function chartClick(
  box: SheetBox, pings: readonly ChartPingModel[], width: number, height: number, x: number, y: number, grab = PING_GRAB,
  zoom: MapZoom = wholeSheet(box),
): InterfaceIntent | null {
  if (!(width > 0) || !(height > 0) || x < 0 || y < 0 || x > width || y > height) return null;
  const view = zoomedChartView(box, width, height, 1, clampZoom(box, width, height, zoom));
  let nearest: ChartPingModel | null = null;
  let nearestDistance = grab;
  for (const ping of pings) {
    const [px, py] = toCanvas(view, width, ping.x, ping.z, height);
    const distance = Math.hypot(px - x, py - y);
    if (distance <= nearestDistance) {
      nearest = ping;
      nearestDistance = distance;
    }
  }
  if (nearest) return { type: 'command', command: { type: 'clear_ping', playerId: nearest.playerId } };
  return {
    type: 'command',
    command: {
      type: 'ping',
      x: Math.round(view.middleX + (x - width / 2) / view.pixelsPerMetre),
      z: Math.round(view.middleZ + (y - height / 2) / view.pixelsPerMetre),
    },
  };
}

/**
 * The map panel's sheet: the canvas the panel's view puts under its names and marks. It is painted when a new one
 * appears (the map opened), when it changes size, when a ping changes, when the zoom changes, and when the sheet is
 * first ready.
 *
 * A click on it marks that spot for the crew, or takes down the ping whose mark was clicked (`chartClick`).
 *
 * Zoom (Luc, 2026-11-17): the wheel zooms toward the pointer, a drag moves the sheet, `+` and `-` zoom on the middle
 * and `0` shows the whole sheet again (`zoomKey`, from the interface's keys). A press that moved more than
 * `MAP_DRAG_SLOP` is a drag and marks nothing. The names and marks lie on a layer the size of the sheet at that zoom
 * (`--sheet-left`, `--sheet-top`, `--sheet-width`, `--sheet-height` on the card), so they follow the paper and keep
 * their size. Close in, the paper is painted again from its ink at the zoom's own size a moment after the wheel or the
 * drag stops (`paintSharpPiece`), so it is never stretched blurry for long. The zoom is this screen's own: the map
 * opens on the whole sheet the first time in a game and keeps its zoom when shut and opened again. It is in no save
 * and on no wire.
 *
 * It also keeps the write-on (Luc: a place's name is scribbled on "when you find it"): it follows the crew's named
 * places every frame, the map open or not, and a name written since the map was last open is marked `data-fresh`
 * on the panel the next time it opens, so the page writes it on, once. The names already written when the game
 * started are never written on again.
 */
export class MapChart {
  private canvas: HTMLCanvasElement | null = null;
  private observer: ResizeObserver | null = null;
  private width = 0;
  private height = 0;
  private pixelRatio = 1;
  private pings: readonly ChartPingModel[] | null = null;
  private painted = false;
  private chart: ChartModel | null = null;
  /** The names already shown, and the names written since that the map has not shown yet. */
  private shown: Set<string> | null = null;
  private readonly fresh = new Set<string>();
  /** The card the canvas lies on: the clicks are heard there, so one on a name or a mark over the sheet counts too. */
  private card: HTMLElement | null = null;
  private emit: (intent: InterfaceIntent) => void = () => {};
  /** How the panel is zoomed; null is the whole sheet. Kept while the game lasts, the map open or shut. */
  private zoom: MapZoom | null = null;
  private paintedZoom: MapZoom | null = null;
  /** The sheet painted sharp for a close zoom, and the wait before the next is painted. */
  private sharp: SharpPiece | null = null;
  private sharpTimer: ReturnType<typeof setTimeout> | null = null;
  /** The press under way on the sheet: where it started, and whether it has moved far enough to be a drag. */
  private press: { id: number; x: number; y: number; from: MapZoom; moved: boolean } | null = null;
  private dragged = false;
  /** Whether the layer's zoom is set on the card now (a card new from the page has none). */
  private laid = false;
  /** How long the last paints took, milliseconds: the panel's window, and the last sharp piece. */
  readonly timings = { window: 0, sharp: 0 };

  private readonly onClick = (event: MouseEvent): void => {
    const { canvas, chart } = this;
    // The click that ends a drag marks nothing.
    if (this.dragged) {
      this.dragged = false;
      return;
    }
    if (!canvas || !chart || event.button !== 0) return;
    const box = canvas.getBoundingClientRect();
    const intent = chartClick(sheetBox(), chart.pings, box.width, box.height, event.clientX - box.left, event.clientY - box.top, PING_GRAB,
      this.currentZoom());
    if (intent) this.emit(intent);
  };
  private readonly onWheel = (event: WheelEvent): void => {
    const { canvas } = this;
    if (!canvas || event.ctrlKey) return;
    const box = canvas.getBoundingClientRect();
    const from = this.currentZoom();
    const next = zoomAt(sheetBox(), box.width, box.height, from, wheelFactor(event.deltaY, event.deltaMode),
      event.clientX - box.left, event.clientY - box.top);
    // At the whole sheet a turn outward is not the map's: the panel may scroll on a small screen.
    if (from.zoom === 1 && next.zoom === 1) return;
    event.preventDefault();
    this.setZoom(next);
  };
  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.canvas) return;
    this.dragged = false;
    this.press = { id: event.pointerId, x: event.clientX, y: event.clientY, from: this.currentZoom(), moved: false };
    try {
      this.card?.setPointerCapture(event.pointerId);
    } catch {
      // A pointer the page no longer has: the drag is simply not held.
    }
  };
  private readonly onPointerMove = (event: PointerEvent): void => {
    const { press, canvas } = this;
    if (!press || !canvas || event.pointerId !== press.id) return;
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.moved && Math.hypot(dx, dy) <= MAP_DRAG_SLOP) return;
    if (!press.moved) {
      press.moved = true;
      this.card?.setAttribute('data-dragging', '');
    }
    if (press.from.zoom === 1) return;
    const box = canvas.getBoundingClientRect();
    this.setZoom(panBy(sheetBox(), box.width, box.height, press.from, dx, dy));
  };
  private readonly onPointerUp = (event: PointerEvent): void => {
    const { press } = this;
    if (!press || event.pointerId !== press.id) return;
    this.dragged = press.moved;
    this.press = null;
    this.card?.removeAttribute('data-dragging');
  };
  private readonly repaint = (): void => {
    this.painted = false;
    this.paint();
  };

  /** Where the sheet's clicks go: the interface's own way of sending an intent to the game. */
  listen(emit: (intent: InterfaceIntent) => void): void {
    this.emit = emit;
  }

  /** Call every frame after the panel is drawn, with the panel's element (or null when the map is not open). */
  follow(holder: HTMLElement | null, chart: ChartModel | null): void {
    this.chart = chart;
    // No game: the next one opens its map on the whole sheet.
    if (!chart) this.forgetZoom();
    if (chart) this.noteNames(chart.named);
    const canvas = holder?.querySelector<HTMLCanvasElement>('canvas.iw-chart-canvas') ?? null;
    if (canvas !== this.canvas) {
      this.observer?.disconnect();
      this.observer = null;
      this.hear(false);
      this.card = canvas?.parentElement ?? null;
      this.hear(true);
      this.card?.setAttribute('title', 'Click to mark a spot for the crew. Click a mark to take it down.');
      this.canvas = canvas;
      this.width = 0;
      this.height = 0;
      this.painted = false;
      this.press = null;
      this.dragged = false;
      this.laid = false;
      if (canvas && typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.measure());
        this.observer.observe(canvas);
      }
      this.layLayer();
    }
    if (holder) this.writeOn(holder);
    this.paint();
  }

  /**
   * A zoom key on the open map: `in` and `out` zoom on the middle, `whole` shows the whole sheet. False when the map
   * is not open, so the key is left to the game.
   */
  zoomKey(key: 'in' | 'out' | 'whole'): boolean {
    const { canvas } = this;
    if (!canvas) return false;
    if (key === 'whole') {
      this.setZoom(wholeSheet(sheetBox()));
      return true;
    }
    const { width, height } = canvas.getBoundingClientRect();
    this.setZoom(zoomAt(sheetBox(), width, height, this.currentZoom(), key === 'in' ? MAP_ZOOM_KEY_STEP : 1 / MAP_ZOOM_KEY_STEP, width / 2, height / 2));
    return true;
  }

  /** The zoom now, for a test or a reader: 1 is the whole sheet. */
  zoomNow(): MapZoom {
    return this.currentZoom();
  }

  private currentZoom(): MapZoom {
    return this.zoom ?? wholeSheet(sheetBox());
  }

  private forgetZoom(): void {
    this.zoom = null;
    this.sharp = null;
    if (this.sharpTimer !== null) clearTimeout(this.sharpTimer);
    this.sharpTimer = null;
  }

  private setZoom(next: MapZoom): void {
    const before = this.currentZoom();
    if (next.zoom === before.zoom && next.middleX === before.middleX && next.middleZ === before.middleZ) return;
    this.zoom = next.zoom === 1 ? null : next;
    this.layLayer();
    this.painted = false;
    this.paint();
  }

  /** Listen on the card, or stop. */
  private hear(on: boolean): void {
    const card = this.card;
    if (!card) return;
    const listeners: [string, EventListener][] = [
      ['click', this.onClick as EventListener], ['pointerdown', this.onPointerDown as EventListener],
      ['pointermove', this.onPointerMove as EventListener], ['pointerup', this.onPointerUp as EventListener],
      ['pointercancel', this.onPointerUp as EventListener],
    ];
    for (const [name, listener] of listeners) {
      if (on) card.addEventListener(name, listener);
      else card.removeEventListener(name, listener);
    }
    if (on) card.addEventListener('wheel', this.onWheel, { passive: false });
    else card.removeEventListener('wheel', this.onWheel);
  }

  /**
   * Lay the names' and marks' layer over the sheet at its zoom: CSS pixels on the card. At the whole sheet nothing is
   * set, and the layer is the card itself, as before zoom.
   */
  private layLayer(): void {
    const { card, canvas } = this;
    if (!card || !canvas) return;
    const style = card.style;
    // The canvas's box to the fraction of a pixel, as a click measures it, so a name and a click agree.
    const { width, height } = this.zoom ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
    if (!this.zoom || !(width > 0) || !(height > 0)) {
      if (!this.laid) return;
      for (const name of ['--sheet-left', '--sheet-top', '--sheet-width', '--sheet-height']) style.removeProperty(name);
      card.removeAttribute('data-zoomed');
      this.laid = false;
      return;
    }
    const box = sheetBox();
    const view = zoomedChartView(box, width, height, 1, clampZoom(box, width, height, this.zoom));
    const [left, top] = toCanvas(view, width, box.westX, box.northZ, height);
    style.setProperty('--sheet-left', `${left.toFixed(2)}px`);
    style.setProperty('--sheet-top', `${top.toFixed(2)}px`);
    style.setProperty('--sheet-width', `${((box.eastX - box.westX) * view.pixelsPerMetre).toFixed(2)}px`);
    style.setProperty('--sheet-height', `${((box.southZ - box.northZ) * view.pixelsPerMetre).toFixed(2)}px`);
    card.setAttribute('data-zoomed', '');
    this.laid = true;
  }

  /** Note the names on the crew's map: the first list seen is all shown already; a name added later is fresh. */
  private noteNames(named: readonly string[]): void {
    if (!this.shown) {
      this.shown = new Set(named);
      return;
    }
    for (const id of named) if (!this.shown.has(id)) this.fresh.add(id);
  }

  /** On the open map, mark each fresh name to be written on, once, and count it shown. */
  private writeOn(holder: HTMLElement): void {
    if (this.fresh.size === 0) return;
    for (const element of holder.querySelectorAll<HTMLElement>('.iw-place-name[data-place]')) {
      const id = element.dataset['place'] ?? '';
      if (!this.fresh.has(id)) continue;
      element.setAttribute('data-fresh', '');
      this.fresh.delete(id);
      this.shown?.add(id);
    }
  }

  private measure(): void {
    if (!this.canvas) return;
    const pixelRatio = window.devicePixelRatio || 1;
    const width = Math.round(this.canvas.clientWidth * pixelRatio);
    const height = Math.round(this.canvas.clientHeight * pixelRatio);
    if (width === this.width && height === this.height && pixelRatio === this.pixelRatio) return;
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.canvas.width = width;
    this.canvas.height = height;
    this.painted = false;
    this.layLayer();
    this.paint();
  }

  /** The view the canvas shows now, in its own pixels. */
  private view(): ChartView {
    const box = sheetBox();
    return this.zoom
      ? zoomedChartView(box, this.width, this.height, this.pixelRatio, clampZoom(box, this.width, this.height, this.zoom))
      : mapChartView(box, this.width, this.height, this.pixelRatio);
  }

  private paint(): void {
    const { canvas, chart } = this;
    if (!canvas || !chart || this.width === 0 || this.height === 0) return;
    if (this.painted && chart.pings === this.pings && this.zoom === this.paintedZoom) return;
    this.pings = chart.pings;
    this.paintedZoom = this.zoom;
    const context = canvas.getContext('2d');
    if (!context) return;
    const view = this.view();
    const started = performance.now();
    paintWindow(context, this.width, this.height, view, this.repaint, this.zoom ? this.sharp : null);
    this.painted = sheet !== null;
    // The pings last: any spot of the country can be marked, and its mark shows.
    paintPingMarks(context, chart.pings.map((ping) => {
      const [x, y] = toCanvas(view, this.width, ping.x, ping.z, this.height);
      return { x: Math.round(x), y: Math.round(y), color: ping.color };
    }), this.pixelRatio);
    this.timings.window = performance.now() - started;
    // In the page's own timeline, so a browser test can read what a paint costs.
    if (this.zoom) performance.measure?.('map-zoom-window', { start: started, end: started + this.timings.window });
    if (this.zoom && this.painted && this.needsSharp(view)) this.askSharp();
  }

  /** Whether the view is close enough that the painted sheet is stretched, and no sharp piece of its size holds it. */
  private needsSharp(view: ChartView): boolean {
    if (view.pixelsPerMetre <= SHEET_PIXELS_PER_METRE * STRETCH_BEFORE_SHARP) return false;
    const sharp = this.sharp;
    return !(sharp && sharp.pixelsPerMetre === view.pixelsPerMetre && pieceHolds(sharp, view, this.width, this.height));
  }

  /** Paint a sharp piece once the wheel and the drag have rested a moment, then lay it. */
  private askSharp(): void {
    if (this.sharpTimer !== null) clearTimeout(this.sharpTimer);
    this.sharpTimer = setTimeout(() => {
      this.sharpTimer = null;
      if (!this.canvas || !this.zoom || this.press?.moved) {
        if (this.press?.moved) this.askSharp();
        return;
      }
      const view = this.view();
      if (!this.needsSharp(view)) return;
      const started = performance.now();
      const piece = sharpPieceBox(sheetBox(), view, this.width, this.height);
      this.sharp = paintSharpPiece(view.pixelsPerMetre, piece.westX, piece.northZ, piece.width, piece.height);
      this.timings.sharp = performance.now() - started;
      performance.measure?.('map-zoom-sharp', { start: started, end: started + this.timings.sharp });
      this.repaint();
    }, SHARP_REST_MILLISECONDS);
  }

  dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.hear(false);
    this.card = null;
    this.canvas = null;
    if (this.sharpTimer !== null) clearTimeout(this.sharpTimer);
    this.sharpTimer = null;
  }
}
