import type { HudModel } from '../../client/contracts.ts';
import { control, h } from '../dom.ts';
import type { ViewNode } from '../dom.ts';
import { keyFace } from '../keycaps.ts';
import pack from './pack.svg?raw';
import craft from './craft.svg?raw';
import build from './build.svg?raw';
import map from './map.svg?raw';
import quests from './quests.svg?raw';
import notebook from './notebook.svg?raw';
import './shortcuts.css';

type Keys = HudModel['shortcutKeys'];

export function crossingView(tip: NonNullable<HudModel['crossingHint']>): ViewNode[] {
  return [h('div.iw-hint.iw-crossing', { key: 'crossing', role: 'status' },
    'Tap ', h('kbd.iw-key', null, keyFace(tip.key)), ' ' + tip.text)];
}

export function shortcutsView(keys: Keys | null, guided?: keyof Keys | null): ViewNode[] {
  if (!keys) return [];
  const tab = (panel: keyof Keys, label: string, art: string): ViewNode => {
    const key = keys[panel];
    const bound = key !== 'unbound';
    return control(h('button.iw-paper.iw-shortcut', {
      class: guided === panel ? 'iw-guided' : '',
      key: panel, type: 'button', tabindex: -1, 'aria-label': label, title: bound ? label + ' (' + key + ')' : label,
    },
    bound && h('kbd', { class: key.length > 6 ? 'iw-long-key' : '' }, keyFace(key)),
    h('i', { html: art, 'aria-hidden': 'true' }),
    h('strong', null, label)), { type: 'open_panel', panel });
  };
  return [
    h('nav.iw-shortcuts.iw-gear', { key: 'gear', 'aria-label': 'Equipment' },
      tab('inventory', 'Pack', pack), tab('crafting', 'Craft', craft), tab('canoe_builder', 'Build', build)),
    h('nav.iw-shortcuts.iw-journey', { key: 'journey', 'aria-label': 'Journey' },
      tab('map', 'Map', map), tab('quest_log', 'Quests', quests), tab('notebook', 'Notebook', notebook)),
  ];
}
