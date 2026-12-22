/** The paddler's card at the right of the screen (`client/viewmodels/sideactions.ts`). */
import type { SideActionModel } from '../../client/viewmodels/sideactions.ts';
import { control, h } from '../dom.ts';
import type { ViewNode } from '../dom.ts';
import { keyFace } from '../keycaps.ts';
import line from './line.svg?raw';
import bail from './bail.svg?raw';
import look from './look.svg?raw';
import './sideactions.css';

const ART = { line, bail, look };

export function sideActionsView(actions: SideActionModel[]): ViewNode[] {
  if (!actions.length) return [];
  return [h('div.iw-side', { key: 'side', role: 'group', 'aria-label': 'In the canoe' }, actions.map((action) => {
    const inside = [
      action.keyLabel === 'unbound' ? null : h('kbd', { class: action.keyLabel.length > 6 ? 'iw-long-key' : '' }, keyFace(action.keyLabel)),
      h('i', { html: ART[action.id], 'aria-hidden': 'true' }),
      h('span.iw-side-words', null, h('strong', null, action.text), action.note ? h('small', null, action.note) : null),
    ];
    const names = action.urgent ? 'iw-side-urgent' : '';
    return action.intent
      ? control(h('button.iw-paper.iw-side-act', { key: action.id, type: 'button', tabindex: -1, class: names }, inside), action.intent)
      : h('div.iw-paper.iw-side-act', { key: action.id, class: names }, inside);
  }))];
}
