/**
 * Zoom on the paper map (Luc, 2026-11-17: "we need to be able to zoom on the map"): the arithmetic, pure.
 *
 * - at zoom 1 the view is the whole sheet, exactly as before;
 * - the wheel zooms toward the pointer: the spot under it stays under it;
 * - the zoom stays between the whole sheet and MAP_ZOOM_MOST;
 * - the panel never shows past the sheet's edge, at any zoom and any middle;
 * - a drag moves the paper with the pointer, and stops at the edge;
 * - a click marks the very metre under the pointer at any zoom, and takes down a mark where it is drawn.
 */
import { describe, expect, it } from 'vitest';
import type { InterfaceIntent } from '../../src/client/contracts.ts';
import type { ChartPingModel } from '../../src/client/viewmodels/chart.ts';
import { LAKE_BOX } from '../../src/data/lakes.ts';
import {
  MAP_ZOOM_MOST, MapChart, chartClick, clampZoom, mapChartView, panBy, spotUnder, toCanvas, wheelFactor, wholeSheet,
  zoomAt, zoomedChartView,
} from '../../src/interface/chart.ts';
import type { MapZoom } from '../../src/interface/chart.ts';

const box = LAKE_BOX;
/** The map panel's sheet at 1366 by 768 and at 1920 by 1080, CSS pixels. */
const SIZES = [[378, 516], [530, 724]] as const;

const near = (a: number, b: number, within = 1e-6): boolean => Math.abs(a - b) <= within;
const commandOf = (intent: InterfaceIntent | null) => (intent && intent.type === 'command' ? intent.command : null);

/** A few fixed zooms, from whole to closest, with middles anywhere (some past the edge on purpose). */
const ZOOMS: MapZoom[] = [];
for (const zoom of [1, 1.3, 2, 3.7, MAP_ZOOM_MOST, 9]) {
  for (const [fx, fz] of [[0.5, 0.5], [0, 0], [1, 1], [0.1, 0.9], [-0.4, 1.3]] as const) {
    ZOOMS.push({ zoom, middleX: box.westX + fx * (box.eastX - box.westX), middleZ: box.northZ + fz * (box.southZ - box.northZ) });
  }
}

describe('the view at a zoom', () => {
  it('at zoom 1 is the whole sheet, the very view the map had before zoom', () => {
    for (const [width, height] of SIZES) {
      expect(zoomedChartView(box, width, height, 2, wholeSheet(box))).toEqual(mapChartView(box, width, height, 2));
      // Whatever middle is asked for, zoom 1 is the whole sheet.
      expect(clampZoom(box, width, height, { zoom: 1, middleX: box.westX, middleZ: box.southZ })).toEqual(wholeSheet(box));
    }
  });

  it('is never closer than MAP_ZOOM_MOST nor farther than the whole sheet', () => {
    expect(MAP_ZOOM_MOST).toBe(6);
    expect(clampZoom(box, 378, 516, { ...wholeSheet(box), zoom: 40 }).zoom).toBe(MAP_ZOOM_MOST);
    expect(clampZoom(box, 378, 516, { ...wholeSheet(box), zoom: 0.2 }).zoom).toBe(1);
    expect(clampZoom(box, 378, 516, { ...wholeSheet(box), zoom: Number.NaN }).zoom).toBe(1);
    let zoom = wholeSheet(box);
    for (let notch = 0; notch < 40; notch += 1) zoom = zoomAt(box, 378, 516, zoom, wheelFactor(-100), 100, 100);
    expect(zoom.zoom).toBe(MAP_ZOOM_MOST);
    for (let notch = 0; notch < 40; notch += 1) zoom = zoomAt(box, 378, 516, zoom, wheelFactor(100), 300, 20);
    expect(zoom).toEqual(wholeSheet(box));
  });

  it('never shows past the sheet\'s edge: every corner of the panel is on the sheet, at any zoom and middle', () => {
    for (const [width, height] of SIZES) {
      for (const wanted of ZOOMS) {
        const zoom = clampZoom(box, width, height, wanted);
        const view = zoomedChartView(box, width, height, 1, zoom);
        for (const [x, y] of [[0, 0], [width, 0], [0, height], [width, height]] as const) {
          const spot = spotUnder(view, width, height, x, y);
          const where = `${width}x${height} zoom ${wanted.zoom} middle ${wanted.middleX},${wanted.middleZ} corner ${x},${y}`;
          // One pixel of slack: a panel is never quite the sheet's shape, so the whole sheet leaves a sliver of paper.
          const slack = 1 / view.pixelsPerMetre;
          expect(spot.x >= box.westX - slack && spot.x <= box.eastX + slack, where).toBe(true);
          expect(spot.z >= box.northZ - slack && spot.z <= box.southZ + slack, where).toBe(true);
        }
      }
    }
  });
});

describe('the wheel zooms toward the pointer', () => {
  it('keeps the spot under the pointer under it, in and out, away from the edges', () => {
    for (const [width, height] of SIZES) {
      let zoom = { zoom: 2, middleX: 0, middleZ: 0 } satisfies MapZoom;
      for (const [x, y, factor] of [[width * 0.4, height * 0.45, 1.25], [width * 0.6, height * 0.5, 1.6], [width * 0.5, height * 0.55, 0.8]] as const) {
        const before = spotUnder(zoomedChartView(box, width, height, 1, zoom), width, height, x, y);
        const next = zoomAt(box, width, height, zoom, factor, x, y);
        const after = spotUnder(zoomedChartView(box, width, height, 1, next), width, height, x, y);
        expect(near(next.zoom, zoom.zoom * factor), `zoom ${zoom.zoom} x ${factor}`).toBe(true);
        expect(near(after.x, before.x) && near(after.z, before.z), `${width}x${height} at ${x},${y}`).toBe(true);
        zoom = next;
      }
    }
  });

  it('from the whole sheet, the first notch in keeps the spot under the pointer too', () => {
    const [width, height] = SIZES[0];
    const whole = wholeSheet(box);
    const x = width * 0.45;
    const y = height * 0.52;
    const before = spotUnder(zoomedChartView(box, width, height, 1, whole), width, height, x, y);
    const next = zoomAt(box, width, height, whole, wheelFactor(-100), x, y);
    expect(next.zoom).toBeGreaterThan(1);
    const after = spotUnder(zoomedChartView(box, width, height, 1, next), width, height, x, y);
    expect(near(after.x, before.x) && near(after.z, before.z)).toBe(true);
  });

  it('a notch is about a quarter, in and out alike', () => {
    expect(wheelFactor(-100)).toBeGreaterThan(1.2);
    expect(wheelFactor(-100)).toBeLessThan(1.3);
    expect(near(wheelFactor(-100) * wheelFactor(100), 1)).toBe(true);
    // A notch in lines (Firefox) is about the same as one in pixels.
    expect(Math.abs(wheelFactor(3, 1) - wheelFactor(100))).toBeLessThan(0.02);
  });
});

describe('a drag moves the paper', () => {
  it('with the pointer: the spot under the press is under the release', () => {
    for (const [width, height] of SIZES) {
      const zoom = { zoom: 3, middleX: 50, middleZ: -80 } satisfies MapZoom;
      const press = [width * 0.3, height * 0.6] as const;
      const [dx, dy] = [40, -55];
      const before = spotUnder(zoomedChartView(box, width, height, 1, zoom), width, height, press[0], press[1]);
      const moved = panBy(box, width, height, zoom, dx, dy);
      const after = spotUnder(zoomedChartView(box, width, height, 1, moved), width, height, press[0] + dx, press[1] + dy);
      expect(near(after.x, before.x) && near(after.z, before.z), `${width}x${height}`).toBe(true);
    }
  });

  it('stops at the edge, and does nothing at the whole sheet', () => {
    const [width, height] = SIZES[1];
    expect(panBy(box, width, height, wholeSheet(box), 200, -300)).toEqual(wholeSheet(box));
    // A long drag to the right at zoom 4: the sheet's west edge comes to the panel's left side, and no farther.
    const moved = panBy(box, width, height, { zoom: 4, middleX: 0, middleZ: 0 }, 5000, 0);
    const left = spotUnder(zoomedChartView(box, width, height, 1, moved), width, height, 0, height / 2);
    expect(near(left.x, box.westX, 1e-6)).toBe(true);
  });
});

describe('a click at a zoom', () => {
  it('marks the very metre under the pointer', () => {
    for (const [width, height] of SIZES) {
      for (const wanted of ZOOMS) {
        const zoom = clampZoom(box, width, height, wanted);
        const view = zoomedChartView(box, width, height, 1, zoom);
        for (const [x, y] of [[width * 0.25, height * 0.3], [width * 0.81, height * 0.66], [1, height - 1]] as const) {
          const spot = spotUnder(view, width, height, x, y);
          const command = commandOf(chartClick(box, [], width, height, x, y, undefined, zoom));
          expect(command, `${width}x${height} zoom ${zoom.zoom} at ${x},${y}`).toEqual({ type: 'ping', x: Math.round(spot.x), z: Math.round(spot.z) });
        }
      }
    }
  });

  it('on a mark where it is drawn at that zoom takes it down; where it was drawn on the whole sheet marks a spot', () => {
    const [width, height] = SIZES[0];
    const mark: ChartPingModel = { playerId: 2, x: 210, z: -340, color: '#aa3322' };
    const zoom = clampZoom(box, width, height, { zoom: 5, middleX: 260, middleZ: -300 });
    const [zx, zy] = toCanvas(zoomedChartView(box, width, height, 1, zoom), width, mark.x, mark.z, height);
    expect(zx > 0 && zx < width && zy > 0 && zy < height).toBe(true);
    expect(commandOf(chartClick(box, [mark], width, height, zx + 3, zy - 2, undefined, zoom))).toEqual({ type: 'clear_ping', playerId: 2 });
    const [wx, wy] = toCanvas(mapChartView(box, width, height, 1), width, mark.x, mark.z, height);
    expect(commandOf(chartClick(box, [mark], width, height, wx, wy, undefined, zoom))?.type).toBe('ping');
  });
});

describe('the zoom is this screen\'s own, for the game', () => {
  /** An open map's panel, as the chart sees it: a canvas of the 1366 by 768 size, on no card. */
  const openMap = () => {
    const canvas = {
      clientWidth: 378, clientHeight: 516, width: 0, height: 0, parentElement: null, getContext: () => null,
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 378, height: 516 }),
    };
    return { querySelector: () => canvas, querySelectorAll: () => [] } as unknown as HTMLElement;
  };
  const chart = { pings: [], named: [] };

  it('opens on the whole sheet, keeps its zoom shut and opened again, and forgets it when the game ends', () => {
    const map = new MapChart();
    map.follow(openMap(), chart);
    expect(map.zoomNow()).toEqual(wholeSheet(box));
    expect(map.zoomKey('in')).toBe(true);
    expect(map.zoomNow().zoom).toBeCloseTo(1.5, 9);
    // Shut, then opened again in the same game.
    map.follow(null, chart);
    expect(map.zoomKey('in')).toBe(false);
    map.follow(openMap(), chart);
    expect(map.zoomNow().zoom).toBeCloseTo(1.5, 9);
    // The game over (no chart: the menu), and a new one: the whole sheet.
    map.follow(null, null);
    map.follow(openMap(), chart);
    expect(map.zoomNow()).toEqual(wholeSheet(box));
    // 0 shows the whole sheet; - at the whole sheet stays there.
    map.zoomKey('in');
    map.zoomKey('whole');
    expect(map.zoomNow()).toEqual(wholeSheet(box));
    map.zoomKey('out');
    expect(map.zoomNow()).toEqual(wholeSheet(box));
    map.dispose();
  });
});
