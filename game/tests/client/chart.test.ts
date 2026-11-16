/**
 * The paper map, painted (stage 7a, Luc's pick: `scratch/portage/paper-map/out/ink-wash.png`): the whole country on
 * one hidden sheet, painted once from the list (`interface/papermap.ts`) in its ink layers (`interface/paperink.ts`),
 * with paths only. No word is painted, ever: a place's name is written over the map by the panel, in the page, and
 * only once it is earned. And the minimap: a round window onto the sheet that draws only when its player moves a whole
 * pixel or turns a whole degree, with a flag for each quest on that player's card.
 *
 * Was "the round chart" (the shores traced from the rules' ground, the fog drawn soft): both went with the fog of war.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ISLANDS, NPCS } from '../../src/data/index.ts';
import type { QuestId } from '../../src/data/index.ts';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import type { ChartModel, MinimapModel } from '../../src/client/contracts.ts';
import { MapChart, MinimapCard, minimapKey, minimapPlace, minimapView, paintSheet, paperSheet } from '../../src/interface/chart.ts';
import { gamePaperMap } from '../../src/interface/papermap.ts';
import { paperInk } from '../../src/interface/paperink.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { dispatch, selectMap } from '../../src/sim/index.ts';
import { newGame, standOn } from '../support.ts';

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

  it('never hands a canvas a place\'s name, whatever the crew has found, on the map or the minimap', () => {
    pages.calls.length = 0;
    pages.strings.length = 0;
    const sheet = paperSheet();
    expect(paperSheet()).toBe(sheet);
    const everything: ChartModel = { pings: [], named: ISLANDS.map((island) => island.id) };
    // The minimap, with every place found.
    const parent = { appendChild: () => {} } as unknown as HTMLElement;
    const card = new MinimapCard(parent);
    const canvas = (card as unknown as { canvas: { clientWidth: number; getContext: () => CanvasRenderingContext2D } }).canvas;
    canvas.clientWidth = 192;
    (card as unknown as { measure: () => void }).measure();
    card.update({ x: 0, z: 0, headingDegrees: 0, radiusMetres: 360, marks: [] }, everything);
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

describe('the minimap', () => {
  const model = (x: number, z: number, headingDegrees = 90): MinimapModel => ({
    x, z, headingDegrees, radiusMetres: 360,
    marks: [{ kind: 'canoe', label: 'Canoe', x: x + 50, z: z - 20, color: '' }],
  });
  const size = 192;

  it('draws nothing new while its player stands still or drifts under a pixel, and draws again after a pixel or a degree', () => {
    const metresPerPixel = 360 / (size / 2);
    const still = minimapKey(model(100, 200), size, 2);
    expect(minimapKey(model(100, 200), size, 2)).toBe(still);
    expect(minimapKey(model(100 + metresPerPixel * 0.3, 200 - metresPerPixel * 0.3), size, 2)).toBe(still);
    expect(minimapKey(model(100 + metresPerPixel * 1.2, 200), size, 2)).not.toBe(still);
    expect(minimapKey(model(100, 200, 91), size, 2)).not.toBe(still);
    // Its view sits on a whole pixel, so the chart slides in whole pixels.
    const view = minimapView(model(100.3, 200.7), size, 2);
    expect(Number.isInteger(Math.round(view.middleX * view.pixelsPerMetre * 1e6) / 1e6)).toBe(true);
    expect(Number.isInteger(Math.round(view.middleZ * view.pixelsPerMetre * 1e6) / 1e6)).toBe(true);
  });

  it('puts a near mark where it is, and pins a far one to the rim at its bearing', () => {
    const view = minimapView(model(0, 0), size, 1);
    const near = minimapPlace(view, size, 90, 0);
    expect(near).toEqual({ x: size / 2 + 24, y: size / 2, pinned: false });
    const east = minimapPlace(view, size, 2000, 0);
    expect(east.pinned).toBe(true);
    expect(east.y).toBe(size / 2);
    expect(east.x).toBeLessThan(size);
    expect(east.x).toBeGreaterThan(size - 16);
    const northWest = minimapPlace(view, size, -1000, -1000);
    expect(northWest.pinned).toBe(true);
    expect(northWest.x).toBe(northWest.y);
    expect(northWest.x).toBeLessThan(size / 2);
  });

  it('flags only the quests on its player\'s own card, and shows the crewmates and the canoe', () => {
    const state = newGame(7, { crew: 2 });
    state.discoveredIslands = ISLANDS.map((island) => island.id);
    // Ready to hand in: each points at the survivor who gave it.
    for (const questId of ['odile_windfall', 'tink_hot_work', 'wren_bell_rope'] as const) state.quests[questId].status = 'ready';
    // Player 0 ashore on the Knoll, the canoe on its beach; player 1 paddled off to the east.
    standOn(state, 'home_knoll');
    state.players[1]!.position = { x: state.players[0]!.position.x + 200, y: 0, z: state.players[0]!.position.z };
    const flagged = (playerId: number): string[] =>
      buildHudModel(state, settings, 0, playerId).minimap.marks.filter((mark) => mark.kind === 'quest').map((mark) => mark.label);
    const questMarks = selectMap(state, 0).markers.filter((marker) => marker.kind === 'quest');
    const flaggable = questMarks.filter((marker) => marker.questId !== 'bail_out' && marker.questId !== null);
    expect(flaggable.length).toBeGreaterThan(0);
    const extra = flaggable[0]!;
    expect(flagged(0)).not.toContain(extra.label);
    expect(dispatch(state, { type: 'track_quest', questId: extra.questId as QuestId }, 0).ok).toBe(true);
    expect(flagged(0)).toContain(extra.label);
    // Player 1 did not pick it: no flag on their minimap.
    expect(flagged(1)).not.toContain(extra.label);
    expect(dispatch(state, { type: 'track_quest', questId: extra.questId as QuestId, tracked: false }, 0).ok).toBe(true);
    expect(flagged(0)).not.toContain(extra.label);
    const marks = buildHudModel(state, settings, 0, 0).minimap.marks;
    expect(marks.filter((mark) => mark.kind === 'crew')).toHaveLength(1);
    expect(marks.filter((mark) => mark.kind === 'canoe')).toHaveLength(1);
    expect(buildHudModel(state, settings, 0, 0).minimap.radiusMetres).toBe(360);
  });
});
