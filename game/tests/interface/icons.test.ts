/**
 * The item icons: one drawing for every item and tool in the game, all in
 * one hand, none of them moving, and each shown wherever the model names its item.
 */
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/client/app.ts';
import type { App } from '../../src/client/app.ts';
import { createSilentAudio } from '../../src/client/contracts.ts';
import type { InterfaceModel } from '../../src/client/contracts.ts';
import { applyDebugParameters } from '../../src/client/debug/index.ts';
import { SHOT_NAMES, parseDebugParameters } from '../../src/client/debug/parameters.ts';
import { ATTACHMENT_IDS, HULL_TIERS, ITEM_IDS, TOOL_IDS } from '../../src/data/index.ts';
import type { ItemId } from '../../src/data/index.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { itemIcon } from '../../src/interface/icons.ts';
import { hotbarView, panelView, toastsView } from '../../src/interface/views.ts';

import { illustrations, hullIcons } from '../../src/interface/illustrations.ts';
import { fittingIcon, STATION_KIND_ICON } from '../../src/interface/stationicons.ts';

describe('the illustrated catalogue', () => {
  const items = [...new Set<ItemId>([...ITEM_IDS, ...TOOL_IDS])];
  it('covers each item and tool, including the keepsakes, with a separate drawing', () => {
    expect(items.length).toBeGreaterThanOrEqual(58);
    expect(new Set(items.map(itemIcon)).size).toBe(items.length);
    for (const id of items) expect(itemIcon(id), id).toBe(illustrations[id]);
  });

  it('covers every hull, fitting, shore station and message jar', () => {
    expect(hullIcons).toEqual(HULL_TIERS.map(t => illustrations[t.id as keyof typeof illustrations]));
    const drawings = [...hullIcons, ...ATTACHMENT_IDS.map(fittingIcon)];
    expect(new Set(drawings).size).toBe(drawings.length);
    for (const id of ['fire', 'bench', 'smoker', 'forge'] as const) {
      expect(STATION_KIND_ICON[id]).toBe(illustrations[id]);
    }
    expect(illustrations.message_bottle).not.toBe(itemIcon('glass_jar'));
  });

  it('uses only static vector primitives with a common square, coloured planes and inked outlines', () => {
    for (const [id, drawing] of Object.entries(illustrations)) {
      expect(drawing, id).toMatch(/^<svg class="iw-ico" viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">/);
      expect(drawing.match(/viewBox/g), id).toHaveLength(1);
      expect(drawing, id).toMatch(/<g transform="translate\(50 50\) scale\([\d.]+\) translate\(-[\d.]+ -[\d.]+\)">.+<\/g><\/svg>$/);
      expect(drawing, id).not.toMatch(/<(?!\/?(?:svg|g|path|ellipse)\b)|style=|filter|\bon[a-z]+=|href|url\(|NaN|undefined|Infinity/i);
      expect(drawing, id).toMatch(/stroke="#302b28" stroke-width="[1-9]/);
      expect(new Set(drawing.match(/#[0-9a-f]{6}/gi)).size, id).toBeGreaterThanOrEqual(3);
    }
  });
});

// --- Shown wherever an item is named ---------------------------------------------------

const worldView = {
  mount: () => {}, resize: () => {}, applyGraphicsSettings: () => {}, showStage: () => {}, sync: () => {},
  handleEvents: () => {}, render: () => {}, dispose: () => {},
};

function modelOfShot(shot: string): InterfaceModel {
  const entries = new Map<string, string>();
  const app: App = createApp({
    worldView,
    gameInterface: { mount: () => {}, update: () => {}, dispose: () => {} },
    audio: createSilentAudio(),
    storage: {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => void entries.set(key, value),
      removeItem: (key) => void entries.delete(key),
    },
    now: () => 5_000,
    randomSeed: () => 42,
  });
  applyDebugParameters(app, parseDebugParameters(`?shot=${shot}`));
  app.frame(1 / 60);
  return app.lastModel!;
}

/** Every `itemId` the model names, in the parts of it the interface shows. */
function itemIdsOf(model: InterfaceModel): ItemId[] {
  const shown = structuredClone(model) as unknown as Record<string, any>;
  // Only the open study or the complete build list is visible at once.
  if (shown.panel?.id === 'canoe_builder') {
    if (shown.panel.upgrades?.list) delete shown.panel.upgrades;
    else { delete shown.panel.hull; delete shown.panel.attachments; }
  }
  const ids: ItemId[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value !== null && typeof value === 'object') {
      for (const [key, entry] of Object.entries(value)) {
        // An intent may carry an item id too: that is what a button does, not a row that names an item.
        // So do the two quick presses of an inventory tile (`shift`, `drop`).
        if (key === 'itemId') { if (entry !== null) ids.push(entry as ItemId); } else if (key !== 'intent' && key !== 'shift' && key !== 'drop' && key !== 'assignments') walk(entry);
      }
    }
  };
  walk({ hotbar: shown.hud?.hotbar, toasts: shown.toasts, panel: shown.panel });
  return ids.sort();
}

/** Every item icon the views draw, checked to be the drawing of the item it is tagged with. */
function iconsShown(nodes: ViewNode[], into: ItemId[] = []): ItemId[] {
  for (const node of nodes) {
    const itemId = node.attributes['data-item'] as ItemId | undefined;
    if (itemId !== undefined) {
      expect(node.html, `the drawing beside ${itemId}`).toBe(itemIcon(itemId));
      into.push(itemId);
    }
    iconsShown(node.children, into);
  }
  return into;
}

const viewsOf = (model: InterfaceModel): ViewNode[] => [
  ...(model.hud ? hotbarView(model.hud.hotbar) : []), ...toastsView(model.toasts), ...(model.panel ? panelView(model.panel) : []),
];

describe('an item\'s icon is shown wherever the model names the item', () => {
  it.each(SHOT_NAMES.map((shot) => ({ shot })))('shot $shot: one icon for each itemId, chosen by the id alone', ({ shot }) => {
    const model = modelOfShot(shot);
    expect(iconsShown(viewsOf(model)).sort()).toEqual(itemIdsOf(model));
  });

  it('draws each cost in the builder overview too', () => {
    const model = modelOfShot('builder');
    if (model.panel?.id !== 'canoe_builder') throw new Error('expected the builder');
    model.panel.upgrades!.list = true;
    expect(iconsShown(viewsOf(model)).sort()).toEqual(itemIdsOf(model));
  });

  it('the staged shots between them name items in every kind of row', () => {
    const count = (shot: string): number => itemIdsOf(modelOfShot(shot)).length;
    const play = structuredClone(modelOfShot('play'));
    Object.assign(play.hud!.hotbar[0], { itemId: 'berries', name: 'Berries', count: 2 });
    expect(iconsShown(viewsOf(play))).toContain('berries');
    expect(count('inventory')).toBeGreaterThan(10); // stacks and the belt
    expect(count('crafting')).toBeGreaterThanOrEqual(9); // outputs and inputs, with empty quick slots
    expect(count('builder')).toBeGreaterThanOrEqual(5); // cost chips, with empty quick slots (6 before the rack moved up, feedback 62)
  });

  it('loot notes, key items and waiting rewards show theirs too', () => {
    const model = structuredClone(modelOfShot('inventory'));
    if (model.panel?.id !== 'inventory') throw new Error('expected the inventory panel');
    model.toasts = [
      { id: 1, text: '+3 Driftwood', tone: 'info', itemId: 'driftwood', life: 1 },
      { id: 2, text: 'Saved', tone: 'good', itemId: null, life: 1 },
    ];
    const kept = model.panel.stow.intent;
    model.panel.keyItems = [
      { itemId: 'lens', name: 'Lens', count: 1, description: 'A lens.', drop: kept, buttons: [] },
      { itemId: 'carved_figurehead', name: 'Carved figurehead', count: 1, description: 'Carved figurehead.', drop: kept, buttons: [] },
    ];
    model.panel.pendingRewards = {
      text: 'Waiting for room: 2 x Plank, 1 x Rope',
      items: [{ itemId: 'plank', name: 'Plank', count: 2 }, { itemId: 'rope', name: 'Rope', count: 1 }],
      claim: model.panel.stow,
    };
    const shown = iconsShown(viewsOf(model)).sort();
    expect(shown).toEqual(itemIdsOf(model));
    for (const id of ['driftwood', 'lens', 'carved_figurehead', 'plank', 'rope'] as const) expect(shown).toContain(id);
  });
});
