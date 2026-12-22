import { expect, it } from 'vitest';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import { collectText } from '../../src/interface/dom.ts';
import { shortcutsView } from '../../src/interface/shortcuts/view.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { newGame } from '../support.ts';

it('uses rebound keys and keeps an unbound menu clickable without a keycap', () => {
  const settings = createDefaultSettings();
  settings.controls.keyBindings.craft = ['KeyP'];
  settings.controls.keyBindings.notebook = [];
  const hud = buildHudModel(newGame(), settings, 0);
  const [gear, journey] = shortcutsView(hud.shortcutKeys);
  const craft = gear.children[1];
  expect(collectText([craft.children[0]])).toBe('P');
  expect(craft.intent).toEqual({ type: 'open_panel', panel: 'crafting' });
  const book = journey.children[2];
  expect(book.children.some(child => child.tag === 'kbd')).toBe(false);
  expect(book.intent).toEqual({ type: 'open_panel', panel: 'notebook' });
});
