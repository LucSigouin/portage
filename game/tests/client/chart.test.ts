/**
 * The paper map, painted (stage 7a, Luc's pick: `scratch/portage/paper-map/out/ink-wash.png`): the whole country on
 * one hidden sheet, painted once from the list (`interface/papermap.ts`) in its ink layers (`interface/paperink.ts`),
 * with paths only. No word is painted, ever: a place's name is written over the map by the panel, in the page, and
 * only once it is earned. There is no minimap (Luc, 2026-11-16: "you can remove the minimap feature"): the sheet on M
 * is the only map, and it is still painted in the game's first quiet moment.
 *
 * Was "the round chart" (the shores traced from the rules' ground, the fog drawn soft): both went with the fog of war.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ISLANDS, NPCS } from '../../src/data/index.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import type { ChartModel } from '../../src/client/contracts.ts';
import * as chartModule from '../../src/interface/chart.ts';
import { MapChart, paintSheet, paperSheet } from '../../src/interface/chart.ts';
import { gamePaperMap } from '../../src/interface/papermap.ts';
import { paperInk } from '../../src/interface/paperink.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { newGame } from '../support.ts';

const settings = createDefaultSettings();

/** Every call made on a stand-in canvas, with every string handed to it, and every path drawn. */
interface Record { calls: string[]; strings: string[]; paths: string[] }

/** A 2D context that does nothing but note what it is asked: any method, any value set. */
function recorder(record: Record): CanvasRenderingContext2D {
  const note = (value: unknown): void => {
    if (typeof value === 'string') record.strings.push(value);
  };
  return new Proxy({} as Record & object, {
    get(_target, name) {
      if (name === 'createImageData') return (width: number, height: number) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
      if (name === 'createPattern') return () => ({});
      return (...values: unknown[]) => {
        record.calls.push(String(name));
        values.forEach(note);
      };
    },
    set(_target, name, value) {
      record.calls.push(`set ${String(name)}`);
      note(value);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const pages: Record = { calls: [], strings: [], paths: [] };

beforeAll(() => {
  // The browser's Path2D and canvases, as stand-ins that keep what they are given.
  vi.stubGlobal('Path2D', class { constructor(d: string) { pages.paths.push(d); pages.strings.push(d); } });
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 0, height: 0, clientWidth: 0, className: '', textContent: '', getContext: () => recorder(pages),
      setAttribute: () => {}, append: () => {}, remove: () => {},
    }),
  });
  vi.stubGlobal('window', { devicePixelRatio: 1 });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

/** Every place's name and every survivor's: none may ever reach a canvas. */
const NAMES = [...ISLANDS.map((island) => island.name), ...Object.values(NPCS).map((npc) => npc.name)];

describe('the paper map, painted', () => {
  it('is paths only: no word, no letter, nothing measured or written as text', () => {
    const record: Record = { calls: [], strings: [], paths: [] };
    vi.stubGlobal('Path2D', class { constructor(d: string) { record.paths.push(d); record.strings.push(d); } });
    paintSheet(recorder(record), gamePaperMap());
    for (const banned of ['fillText', 'strokeText', 'measureText']) expect(record.calls, banned).not.toContain(banned);
    expect(record.calls).not.toContain('set font');
    // Every path is path data and nothing else: the commands and numbers.
    expect(record.paths.length).toBe(paperInk(gamePaperMap()).filter((layer) => layer.d).length);
    for (const d of record.paths) expect(d).toMatch(/^[MLQTAZHVmlqtazhv0-9 .-]*$/);
    // Each layer is drawn: a fill or a stroke for every path.
    const drawn = record.calls.filter((call) => call === 'fill' || call === 'stroke').length;
    expect(drawn).toBeGreaterThanOrEqual(record.paths.length);
    vi.stubGlobal('Path2D', class { constructor(d: string) { pages.paths.push(d); pages.strings.push(d); } });
  });

  it('never hands a canvas a place\'s name, whatever the crew has found, on the map', () => {
    pages.calls.length = 0;
    pages.strings.length = 0;
    const sheet = paperSheet();
    expect(paperSheet()).toBe(sheet);
    const everything: ChartModel = { pings: [], named: ISLANDS.map((island) => island.id) };
    // The map, open, with every place found.
    const map = new MapChart();
    const mapCanvas = { clientWidth: 380, clientHeight: 518, width: 0, height: 0, parentElement: null, getContext: () => recorder(pages) };
    map.follow({ querySelector: () => mapCanvas, querySelectorAll: () => [] } as unknown as HTMLElement, everything);
    (map as unknown as { measure: () => void }).measure();
    expect(pages.calls).toContain('drawImage');
    for (const name of NAMES) for (const value of pages.strings) expect(value.includes(name), name).toBe(false);
    for (const banned of ['fillText', 'strokeText']) expect(pages.calls, banned).not.toContain(banned);
  });
});

describe('the open map, with the crew\'s pings (the only map: the minimap that repainted on them is gone)', () => {
  const ping = (playerId: number, x: number, z: number) => ({ playerId, x, z, color: '#aa3322' });

  it('paints again when a ping comes, moves or goes, and not while the pings stay the same', () => {
    paperSheet();
    const record: Record = { calls: [], strings: [], paths: [] };
    const map = new MapChart();
    const canvas = { clientWidth: 380, clientHeight: 518, width: 0, height: 0, parentElement: null, getContext: () => recorder(record) };
    const holder = { querySelector: () => canvas, querySelectorAll: () => [] } as unknown as HTMLElement;
    const paints = (): number => record.calls.filter((call) => call === 'drawImage').length;
    const none: ChartModel = { pings: [], named: [] };
    map.follow(holder, none);
    (map as unknown as { measure: () => void }).measure();
    expect(paints()).toBe(1);
    map.follow(holder, none);
    map.follow(holder, none);
    expect(paints()).toBe(1);
    const one: ChartModel = { pings: [ping(1, 100, 900)], named: [] };
    map.follow(holder, one);
    expect(paints()).toBe(2);
    map.follow(holder, one);
    expect(paints()).toBe(2);
    map.follow(holder, { pings: [ping(1, 140, 900)], named: [] });
    expect(paints()).toBe(3);
    map.follow(holder, none);
    expect(paints()).toBe(4);
    map.dispose();
  });
});

describe('no minimap', () => {
  const fileSystemModule = 'node:fs';
  const source = async (path: string): Promise<string> => {
    const { readFileSync } = await import(/* @vite-ignore */ fileSystemModule) as { readFileSync(path: URL, encoding: 'utf8'): string };
    return readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
  };

  it('the HUD model carries no minimap, alone or in a crew', () => {
    for (const crew of [1, 2]) {
      const hud = buildHudModel(newGame(7, { crew }), settings, 0, 0) as unknown as { [key: string]: unknown };
      expect(Object.keys(hud).filter((key) => /mini/i.test(key)), `crew of ${crew}`).toEqual([]);
    }
  });

  it('the chart paints no minimap: nothing of it is exported, and the interface mounts none', async () => {
    expect(Object.keys(chartModule).filter((name) => /mini/i.test(name))).toEqual([]);
    for (const path of ['interface/interface.ts', 'interface/chart.ts', 'interface/theme.css', 'client/viewmodels/types.ts', 'client/viewmodels/hud.ts']) {
      expect(await source(path), path).not.toMatch(/minimap/i);
    }
  });

  it('the paper sheet is still asked for as the HUD is built, so the map (M) never waits on it', async () => {
    expect(await source('interface/interface.ts')).toMatch(/this\.compass = new CompassStrip\(this\.hud\);[\s\S]{0,200}preparePaperSheet\(\);/);
  });
});
