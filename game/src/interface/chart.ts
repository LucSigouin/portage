/**
 * The paper map, painted: the map panel's (M) and the minimap's (top right).
 *
 * The whole country is painted once, on a hidden canvas the size of the sheet (`SHEET_PIXELS_PER_METRE`), from the
 * paper map's list (`papermap.ts`) in its ink and wash layers (`paperink.ts`), then aged: the paper's grain and the
 * wash's blotches. The map panel shows the whole sheet, portrait; the minimap is a round window onto it round its
 * player. No word is ever painted: a place's name is written over the map by the panel, in the page.
 *
 * Nothing here runs on a clock. The sheet is painted when the game has a quiet moment after it starts
 * (`preparePaperSheet`), or at once when a map needs it first. The minimap paints when its player moves a whole
 * pixel or turns a whole degree, or a mark on it moves; its window slides in whole pixels, so its lines never shimmer.
 */
import './pings.css';
import './papermap.css';
import type { ChartModel, ChartPingModel, InterfaceIntent, MinimapMarkModel, MinimapModel } from '../client/contracts.ts';
import { gamePaperMap } from './papermap.ts';
import type { PaperMap } from './papermap.ts';
import { PAPER_COLOUR, SHEET_PIXELS_PER_METRE, paperInk } from './paperink.ts';
import type { InkLayer } from './paperink.ts';

// The theme's tokens (theme.css), for a canvas that cannot read them by name.
const INK = '#2a2b33';
const PAPER = '#f3ebd9';
const RUST = '#b5553a';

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
export function paintInk(context: CanvasRenderingContext2D, layers: readonly InkLayer[], pixelsPerMetre: number, soften = true): void {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const layer of layers) {
    if (!layer.d) continue;
    const path = new Path2D(layer.d);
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

/**
 * Age the painted sheet: broad blotches where the wash dried darker or paler, and the paper's fine grain, both
 * multiplied in, so the colour is never flat. Made of fixed numbers: the same paper every time.
 */
function agePaper(context: CanvasRenderingContext2D, width: number, height: number): void {
  const blotch = document.createElement('canvas');
  blotch.width = Math.ceil(width / 24);
  blotch.height = Math.ceil(height / 24);
  const blotchContext = blotch.getContext('2d');
  const fine = document.createElement('canvas');
  fine.width = 128;
  fine.height = 128;
  const fineContext = fine.getContext('2d');
  if (!blotchContext || !fineContext) return;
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
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'multiply';
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.filter = 'blur(6px)';
  context.drawImage(blotch, 0, 0, width, height);
  context.filter = 'none';
  const pattern = context.createPattern(fine, 'repeat');
  if (pattern) {
    context.fillStyle = pattern;
    context.fillRect(0, 0, width, height);
  }
  context.restore();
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
function paintWindow(context: CanvasRenderingContext2D, width: number, height: number, view: ChartView, then: () => void): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = PAPER_COLOUR;
  context.fillRect(0, 0, width, height);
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

// --- The minimap ----------------------------------------------------------------------------

/** Pixels between the rim and a mark pinned to it. */
const RIM_INSET = 9;

/**
 * Where a mark goes on the minimap, in canvas pixels. A mark past the rim is pinned to it, at its bearing from
 * the middle, so it still says which way.
 */
export function minimapPlace(view: ChartView, size: number, x: number, z: number): { x: number; y: number; pinned: boolean } {
  const [px, py] = toCanvas(view, size, x, z);
  const middle = size / 2;
  const reach = middle - RIM_INSET * view.pixelRatio;
  const distance = Math.hypot(px - middle, py - middle);
  if (distance <= reach) return { x: Math.round(px), y: Math.round(py), pinned: false };
  return {
    x: Math.round(middle + ((px - middle) / distance) * reach),
    y: Math.round(middle + ((py - middle) / distance) * reach),
    pinned: true,
  };
}

/**
 * The minimap's view of the world: its player at the middle, snapped to a whole pixel so the chart under them
 * slides in whole pixels.
 */
export function minimapView(model: MinimapModel, size: number, pixelRatio: number): ChartView {
  const pixelsPerMetre = size / 2 / model.radiusMetres;
  return {
    middleX: Math.round(model.x * pixelsPerMetre) / pixelsPerMetre,
    middleZ: Math.round(model.z * pixelsPerMetre) / pixelsPerMetre,
    pixelsPerMetre,
    pixelRatio,
  };
}

/**
 * Everything the minimap's picture depends on, as one string: when it is the same, the picture is the same, and
 * nothing is drawn. Whole pixels and whole degrees only, so standing still, or drifting under a pixel, draws nothing.
 */
export function minimapKey(model: MinimapModel, size: number, pixelRatio: number, pings: readonly ChartPingModel[] = []): string {
  const view = minimapView(model, size, pixelRatio);
  let key = `${size}|${pixelRatio}|${Math.round(view.middleX * view.pixelsPerMetre)}|${Math.round(view.middleZ * view.pixelsPerMetre)}|${model.headingDegrees}`;
  for (const mark of model.marks) {
    const place = minimapPlace(view, size, mark.x, mark.z);
    key += `|${mark.kind}${mark.color}@${place.x},${place.y}`;
  }
  for (const ping of pings) {
    const place = minimapPlace(view, size, ping.x, ping.z);
    key += `|ping${ping.color}@${place.x},${place.y}`;
  }
  return key;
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

function markPath(context: CanvasRenderingContext2D, mark: MinimapMarkModel, x: number, y: number, unit: number): void {
  context.beginPath();
  if (mark.kind === 'crew') {
    context.arc(x, y, 3.6 * unit, 0, Math.PI * 2);
  } else if (mark.kind === 'canoe') {
    // A hull seen from above, bow north.
    context.moveTo(x, y - 6 * unit);
    context.quadraticCurveTo(x + 3 * unit, y, x, y + 6 * unit);
    context.quadraticCurveTo(x - 3 * unit, y, x, y - 6 * unit);
  } else {
    // A flag on its pole, the pole's foot on the place.
    context.moveTo(x, y);
    context.lineTo(x, y - 11 * unit);
    context.lineTo(x + 7 * unit, y - 8.5 * unit);
    context.lineTo(x, y - 6 * unit);
  }
}

/** Paint the whole minimap: its round window onto the sheet, the marks, and the player's arrow at the middle. */
export function paintMinimap(context: CanvasRenderingContext2D, size: number, chart: ChartModel, model: MinimapModel, pixelRatio: number, then: () => void = () => {}): void {
  const view = minimapView(model, size, pixelRatio);
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, size, size);
  context.save();
  context.beginPath();
  context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  context.clip();
  paintWindow(context, size, size, view, then);
  context.restore();
  const unit = pixelRatio;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  // The canoe first, then the quests, then the crew on top: a crewmate is never hidden.
  for (const kind of ['canoe', 'quest', 'crew'] as const) {
    for (const mark of model.marks) {
      if (mark.kind !== kind) continue;
      const place = minimapPlace(view, size, mark.x, mark.z);
      markPath(context, mark, place.x, place.y, unit);
      context.fillStyle = mark.kind === 'crew' ? mark.color || PAPER : RUST;
      context.fill();
      context.strokeStyle = INK;
      context.lineWidth = 1.2 * unit;
      context.stroke();
    }
  }
  // The crew's pings, each where it is, or on the rim at its bearing when it is past it.
  paintPingMarks(context, chart.pings.map((ping) => ({ ...minimapPlace(view, size, ping.x, ping.z), color: ping.color })), unit);
  // The player: an arrow at the middle, pointing the way they face. North is always up.
  const middle = size / 2;
  context.save();
  context.translate(middle, middle);
  context.rotate((model.headingDegrees * Math.PI) / 180);
  context.beginPath();
  context.moveTo(0, -7.5 * unit);
  context.lineTo(5 * unit, 5.5 * unit);
  context.lineTo(0, 3 * unit);
  context.lineTo(-5 * unit, 5.5 * unit);
  context.closePath();
  context.fillStyle = RUST;
  context.fill();
  context.strokeStyle = INK;
  context.lineWidth = 1.3 * unit;
  context.stroke();
  context.restore();
}

/**
 * The minimap card: a round paper card in the top-right corner holding the canvas, with N written at the top.
 * `update` paints only when the picture would change (`minimapKey`), or the sheet has just been painted.
 */
export class MinimapCard {
  readonly element: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly observer: ResizeObserver | null = null;
  private size = 0;
  private pixelRatio = 1;
  private key = '';
  private model: MinimapModel | null = null;
  private chart: ChartModel | null = null;
  /** When the sheet is painted, paint again. */
  private readonly repaint = (): void => {
    this.key = '';
    if (this.model && this.chart) this.update(this.model, this.chart);
  };

  // (A click on the minimap does nothing: it is too small to aim a ping with. The map panel takes the clicks.)
  constructor(parent: HTMLElement) {
    this.element = document.createElement('div');
    this.element.className = 'iw-minimap iw-paper';
    this.element.setAttribute('role', 'img');
    this.element.setAttribute('aria-label', 'Minimap, north up');
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'iw-minimap-chart';
    const north = document.createElement('b');
    north.className = 'iw-minimap-north';
    north.textContent = 'N';
    this.element.append(this.canvas, north);
    parent.appendChild(this.element);
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.measure());
      this.observer.observe(this.canvas);
    }
    preparePaperSheet();
  }

  /** Read the canvas's size from the page, after it changed: never on a frame of its own. */
  private measure(): void {
    const pixelRatio = window.devicePixelRatio || 1;
    const size = Math.round(this.canvas.clientWidth * pixelRatio);
    if (size === this.size && pixelRatio === this.pixelRatio) return;
    this.size = size;
    this.pixelRatio = pixelRatio;
    this.canvas.width = size;
    this.canvas.height = size;
    this.key = '';
    if (this.model && this.chart) this.update(this.model, this.chart);
  }

  update(model: MinimapModel, chart: ChartModel): void {
    this.model = model;
    this.chart = chart;
    if (this.size === 0) return;
    const key = minimapKey(model, this.size, this.pixelRatio, chart.pings);
    if (key === this.key) return;
    // A picture drawn before the sheet was ready is drawn again when it is (`repaint`).
    this.key = sheet ? key : '';
    const context = this.canvas.getContext('2d');
    if (context) paintMinimap(context, this.size, chart, model, this.pixelRatio, this.repaint);
  }

  dispose(): void {
    this.observer?.disconnect();
    this.element.remove();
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

/**
 * What a click on the map panel's sheet asks for. `x`, `y` are from the sheet's top left corner and `width`,
 * `height` its size, all in the same pixels; `grab` is how near a mark counts as on it.
 * - Off the sheet: nothing.
 * - On a ping's mark (the nearest, when two are close): take that ping down.
 * - Anywhere else: mark that very spot, to the metre. Places pull nothing toward them.
 */
export function chartClick(
  box: SheetBox, pings: readonly ChartPingModel[], width: number, height: number, x: number, y: number, grab = PING_GRAB,
): InterfaceIntent | null {
  if (!(width > 0) || !(height > 0) || x < 0 || y < 0 || x > width || y > height) return null;
  const view = mapChartView(box, width, height, 1);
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
 * appears (the map opened), when it changes size, when a ping changes, and when the sheet is first ready.
 *
 * A click on it marks that spot for the crew, or takes down the ping whose mark was clicked (`chartClick`).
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
  private readonly onClick = (event: MouseEvent): void => {
    const { canvas, chart } = this;
    if (!canvas || !chart || event.button !== 0) return;
    const box = canvas.getBoundingClientRect();
    const intent = chartClick(sheetBox(), chart.pings, box.width, box.height, event.clientX - box.left, event.clientY - box.top);
    if (intent) this.emit(intent);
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
    if (chart) this.noteNames(chart.named);
    const canvas = holder?.querySelector<HTMLCanvasElement>('canvas.iw-chart-canvas') ?? null;
    if (canvas !== this.canvas) {
      this.observer?.disconnect();
      this.observer = null;
      this.card?.removeEventListener('click', this.onClick);
      this.card = canvas?.parentElement ?? null;
      this.card?.addEventListener('click', this.onClick);
      this.card?.setAttribute('title', 'Click to mark a spot for the crew. Click a mark to take it down.');
      this.canvas = canvas;
      this.width = 0;
      this.height = 0;
      this.painted = false;
      if (canvas && typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.measure());
        this.observer.observe(canvas);
      }
    }
    if (holder) this.writeOn(holder);
    this.paint();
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
    this.paint();
  }

  private paint(): void {
    const { canvas, chart } = this;
    if (!canvas || !chart || this.width === 0 || this.height === 0) return;
    if (this.painted && chart.pings === this.pings) return;
    this.pings = chart.pings;
    const context = canvas.getContext('2d');
    if (!context) return;
    const view = mapChartView(sheetBox(), this.width, this.height, this.pixelRatio);
    paintWindow(context, this.width, this.height, view, this.repaint);
    this.painted = sheet !== null;
    // The pings last: any spot of the country can be marked, and its mark shows.
    paintPingMarks(context, chart.pings.map((ping) => {
      const [x, y] = toCanvas(view, this.width, ping.x, ping.z, this.height);
      return { x: Math.round(x), y: Math.round(y), color: ping.color };
    }), this.pixelRatio);
  }

  dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
    this.card?.removeEventListener('click', this.onClick);
    this.card = null;
    this.canvas = null;
  }
}
