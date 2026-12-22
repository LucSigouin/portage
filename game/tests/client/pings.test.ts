/**
 * Pings on the maps: a click on the map panel's chart marks that spot (or takes down the mark that was clicked),
 * and each standing ping is a mark in its player's colour on the map. (The minimap, which pinned far pings to its
 * rim, is gone: Luc, 2026-11-16. The map's repaint on a ping is held in chart.test.ts.)
 */
import { describe, expect, it, vi } from 'vitest';
import { CREW_MARKS } from '../../src/data/index.ts';
import { buildInterfaceModel } from '../../src/client/viewmodels/index.ts';
import { chartPings } from '../../src/client/viewmodels/chart.ts';
import { LAKE_BOX } from '../../src/data/lakes.ts';
import type { ChartPingModel } from '../../src/client/viewmodels/chart.ts';
import type { InterfaceIntent } from '../../src/client/contracts.ts';
import { createPanelState } from '../../src/client/panels.ts';
import {
  MapChart, PING_GRAB, PING_MARK, chartClick, mapChartView, paintPingMarks, toCanvas,
} from '../../src/interface/chart.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { dispatch } from '../../src/sim/index.ts';
import type { Command } from '../../src/sim/index.ts';
import { newGame, run } from '../support.ts';

/** The paper map's sheet: the whole country, 2200 m by 3000 m, portrait. */
const box = LAKE_BOX;
/** The map panel's sheet at 1366 by 768 (about 380 by 518 pixels). */
const WIDE = 380;
const TALL = 518;
const middle = { x: (box.westX + box.eastX) / 2, z: (box.northZ + box.southZ) / 2 };

const commandOf = (intent: InterfaceIntent | null): Command | null => (intent && intent.type === 'command' ? intent.command : null);
const ping = (playerId: number, x: number, z: number): ChartPingModel => ({ playerId, x, z, color: CREW_MARKS[playerId]!.toque });

/** Where a world spot is on a sheet `width` by `height`, as the map panel draws it. */
const onChart = (x: number, z: number, width = WIDE, height = TALL): [number, number] =>
  toCanvas(mapChartView(box, width, height, 1), width, x, z, height);

describe('a click on the map panel', () => {
  it('marks the very spot under the pointer, to the metre, all over the country', () => {
    expect(commandOf(chartClick(box, [], WIDE, TALL, WIDE / 2, TALL / 2))).toEqual({ type: 'ping', ...middle });
    for (const [x, z] of [[412, -318], [-907, 1203], [0, 1000], [1050, -25], [-1080, -1480], [1090, 1490]] as const) {
      const [px, py] = onChart(x, z);
      const command = commandOf(chartClick(box, [], WIDE, TALL, px, py));
      expect(command, `${x},${z}`).toEqual({ type: 'ping', x, z });
    }
  });

  it('is the same spot whatever size the sheet is drawn at: a phone\'s, 1366 by 768, 1920 by 1080, a high-density screen', () => {
    for (const [width, height] of [[300, 409], [WIDE, TALL], [460, 627], [920, 1255]] as const) {
      const [px, py] = onChart(-640, 850, width, height);
      expect(commandOf(chartClick(box, [], width, height, px, py)), `${width}`).toEqual({ type: 'ping', x: -640, z: 850 });
    }
  });

  it('does nothing off the sheet, and nothing on a sheet with no size yet', () => {
    expect(chartClick(box, [], WIDE, TALL, -1, 10)).toBeNull();
    expect(chartClick(box, [], WIDE, TALL, 10, TALL + 1)).toBeNull();
    expect(chartClick(box, [], WIDE, TALL, WIDE + 0.5, 10)).toBeNull();
    expect(chartClick(box, [], 0, 0, 0, 0)).toBeNull();
    // Its very corners still mark: the whole sheet is the country.
    expect(commandOf(chartClick(box, [], WIDE, TALL, 0, 0))).toEqual({ type: 'ping', x: box.westX, z: box.northZ });
    expect(commandOf(chartClick(box, [], WIDE, TALL, WIDE, TALL))).toEqual({ type: 'ping', x: box.eastX, z: box.southZ });
  });

  it('takes down the ping whose mark was clicked, a crewmate\'s as well as your own', () => {
    const pings = [ping(0, 300, 300), ping(2, -700, -900)];
    const [ax, ay] = onChart(300, 300);
    const [bx, by] = onChart(-700, -900);
    expect(commandOf(chartClick(box, pings, WIDE, TALL, ax + 3, ay - 4))).toEqual({ type: 'clear_ping', playerId: 0 });
    expect(commandOf(chartClick(box, pings, WIDE, TALL, bx - PING_GRAB + 1, by))).toEqual({ type: 'clear_ping', playerId: 2 });
    // A click past the mark's reach marks a new spot beside it.
    expect(commandOf(chartClick(box, pings, WIDE, TALL, ax + PING_GRAB + 2, ay))?.type).toBe('ping');
  });

  it('picks the nearer of two marks that overlap', () => {
    const pings = [ping(0, 300, 300), ping(1, 330, 300)];
    const [ax, ay] = onChart(300, 300);
    const [bx] = onChart(330, 300);
    expect(bx - ax).toBeLessThan(PING_GRAB);
    expect(commandOf(chartClick(box, pings, WIDE, TALL, ax - 1, ay))).toEqual({ type: 'clear_ping', playerId: 0 });
    expect(commandOf(chartClick(box, pings, WIDE, TALL, bx + 1, ay))).toEqual({ type: 'clear_ping', playerId: 1 });
  });
});

describe('the map panel\'s chart, clicked', () => {
  /** A stand-in for the page: a round card holding a canvas 400 pixels a side, its corner at (100, 50). */
  function page(withCamp = false) {
    const listeners = new Map<string, (event: unknown) => void>();
    const attributes = new Map<string, string>();
    const camp = { dataset: { left: '0.5', top: '0.5' } };
    const card = {
      style: { setProperty() {}, removeProperty() {} },
      contains: (node: unknown) => node === camp,
      querySelector: (name: string) => name === '.iw-chart-layer' ? canvas : null,
      querySelectorAll: () => [],
      removeAttribute: (name: string) => void attributes.delete(name),
      addEventListener: (type: string, listener: (event: unknown) => void) => void listeners.set(type, listener),
      removeEventListener: (type: string) => void listeners.delete(type),
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
    };
    const canvas = {
      parentElement: card,
      ownerDocument: {
        elementFromPoint: (x: number, y: number) => ({
          closest: (selector: string) => withCamp && x === 300 && y === 322.5 && selector === '.iw-site-pin' ? camp : null,
        }),
      },
      getBoundingClientRect: () => ({ left: 100, top: 50, width: 400, height: 545 }),
      getContext: () => null,
    };
    const holder = { querySelector: () => canvas } as unknown as HTMLElement;
    return { holder, listeners, attributes };
  }
  const chartOf = (pings: ChartPingModel[]) => ({ pings, named: [] });

  it('marks the spot on the visible frame of a wheel glide and cancels that glide on press', () => {
    const { holder, listeners } = page();
    const chart = new MapChart();
    const sent: InterfaceIntent[] = [];
    chart.listen(intent => sent.push(intent));
    let now = 0;
    let frame: (() => void) | undefined;
    vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => { frame = callback; return 1; });
    vi.stubGlobal('cancelAnimationFrame', () => { frame = undefined; });
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    try {
      chart.follow(holder, chartOf([]));
      const wheel = { clientX: 300, clientY: 322.5, deltaY: -100, preventDefault() {} };
      listeners.get('wheel')!(wheel);
      listeners.get('wheel')!(wheel);
      now = 40;
      frame!();
      const visible = chart.zoomNow();
      expect(visible.zoom).toBeGreaterThan(1);
      expect(visible.zoom).toBeLessThan(Math.exp(.44));
      const press = { button: 0, pointerId: 1, clientX: 332, clientY: 322.5 };
      listeners.get('pointerdown')!(press);
      expect(frame).toBeUndefined();
      listeners.get('pointerup')!(press);
      listeners.get('click')!(press);
      expect(sent.map(commandOf)).toEqual([{ type: 'ping', x: Math.round(32 * 3000 / (545 * visible.zoom)), z: 0 }]);
      chart.follow(holder, { ...chartOf([]), reduceMotion: true });
      listeners.get('wheel')!({ ...wheel, deltaY: 300 });
      expect(frame).toBeUndefined();
      expect(chart.zoomNow().zoom).toBe(1);
    } finally {
      chart.dispose();
      clock.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('a click captured by the sheet over a camp zooms in and back without moving the shared mark', () => {
    const sent: InterfaceIntent[] = [];
    const chart = new MapChart();
    chart.listen((intent) => void sent.push(intent));
    const { holder, listeners } = page(true);
    chart.follow(holder, chartOf([ping(0, middle.x, middle.z)]));
    const click = () => listeners.get('click')!({ button: 0, clientX: 300, clientY: 322.5 });
    click();
    expect(chart.zoomNow().zoom).toBeGreaterThan(1);
    click();
    expect(chart.zoomNow().zoom).toBe(1);
    expect(sent).toEqual([]);
  });

  it('sends the ping for the spot clicked, and says on the card that it can be clicked', () => {
    const sent: InterfaceIntent[] = [];
    const chart = new MapChart();
    chart.listen((intent) => void sent.push(intent));
    const { holder, listeners, attributes } = page();
    chart.follow(holder, chartOf([]));
    expect(attributes.get('title')).toMatch(/mark a spot/);
    listeners.get('click')!({ button: 0, clientX: 300, clientY: 50 + 545 / 2 });
    expect(sent.map(commandOf)).toEqual([{ type: 'ping', ...middle }]);
    // The secondary button, and a click past the sheet's edge, send nothing.
    listeners.get('click')!({ button: 2, clientX: 300, clientY: 250 });
    listeners.get('click')!({ button: 0, clientX: 98, clientY: 54 });
    expect(sent).toHaveLength(1);
  });

  it('sends the clearing when a mark is clicked, and stops listening when the map closes', () => {
    const sent: InterfaceIntent[] = [];
    const chart = new MapChart();
    chart.listen((intent) => void sent.push(intent));
    const { holder, listeners } = page();
    const [px, py] = onChart(500, -600, 400, 545);
    chart.follow(holder, chartOf([ping(3, 500, -600)]));
    listeners.get('click')!({ button: 0, clientX: 100 + px, clientY: 50 + py });
    expect(sent.map(commandOf)).toEqual([{ type: 'clear_ping', playerId: 3 }]);
    chart.follow(null, chartOf([]));
    expect(listeners.has('click')).toBe(false);
  });
});

describe('the pings as the chart draws them', () => {
  it('gives each ping its player\'s own colour, the one the crew list knows them by', () => {
    const game = newGame(7, { crew: 4 });
    expect(chartPings(game)).toEqual([]);
    dispatch(game, { type: 'ping', x: 100, z: 100 }, 0);
    dispatch(game, { type: 'ping', x: -200, z: 300 }, 3);
    expect(chartPings(game)).toEqual([
      { playerId: 0, x: 100, z: 100, color: CREW_MARKS[0]!.toque },
      { playerId: 3, x: -200, z: 300, color: CREW_MARKS[3]!.toque },
    ]);
    expect(new Set(CREW_MARKS.map((mark) => mark.toque)).size).toBe(4);
  });

  it('is the same array while no ping changes, and a new one when one does', () => {
    const game = newGame(7, { crew: 2 });
    dispatch(game, { type: 'ping', x: 100, z: 900 }, 0);
    const first = chartPings(game);
    run(game, { paddle: 1 }, 2);
    expect(chartPings(game)).toBe(first);
    dispatch(game, { type: 'clear_ping', playerId: 0 }, 1);
    expect(chartPings(game)).not.toBe(first);
    expect(chartPings(game)).toEqual([]);
  });

  it('rides in the interface model beside the chart, for the map', () => {
    const game = newGame(7, { crew: 2 });
    dispatch(game, { type: 'ping', x: 100, z: 900 }, 1);
    const model = buildInterfaceModel({
      panels: createPanelState('game'), settings: createDefaultSettings(), game, paused: false, cameraYaw: 0, toasts: [], slots: [],
      latestSlot: null, currentSlot: null, now: 0, capture: null, bindingNotice: '', progressText: '', debug: null,
    });
    expect(model.chart!.pings).toEqual([{ playerId: 1, x: 100, z: 900, color: CREW_MARKS[1]!.toque }]);
  });
});

describe('a ping\'s mark', () => {
  it('is filled in its player\'s colour with an ink line round it, where it was put', () => {
    const calls: string[] = [];
    let path: [number, number][] = [];
    const context = {
      lineJoin: '', fillStyle: '', strokeStyle: '', lineWidth: 0,
      beginPath: () => { path = []; },
      moveTo: (x: number, y: number) => void path.push([x, y]),
      lineTo: (x: number, y: number) => void path.push([x, y]),
      closePath: () => {},
      arc: (x: number, y: number) => void path.push([x, y]),
      fill() { calls.push(`fill ${this.fillStyle} ${path.length}`); },
      stroke() { calls.push(`stroke ${this.strokeStyle}`); },
    };
    paintPingMarks(context as unknown as CanvasRenderingContext2D, [{ x: 50, y: 60, color: '#d5a542' }, { x: 120, y: 30, color: '#6b8396' }], 2);
    expect(calls).toEqual([
      'stroke #fff7d9', 'fill #d5a542 8', 'stroke #2a2b33', 'fill #ffdc84 1', 'stroke #2a2b33',
      'stroke #fff7d9', 'fill #6b8396 8', 'stroke #2a2b33', 'fill #ffdc84 1', 'stroke #2a2b33',
    ]);
    // Taller than wide, and big enough to hit: its grab reaches past its own points.
    expect(PING_MARK.tall).toBeGreaterThan(PING_MARK.wide);
    expect(PING_GRAB).toBeGreaterThanOrEqual(PING_MARK.tall);
  });
});
