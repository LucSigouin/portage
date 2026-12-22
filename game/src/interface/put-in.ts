/** The game's normal prompt, expanded on the put-in where it also teaches the first crossing. */
import type { PromptModel } from '../client/contracts.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { keyFace } from './keycaps.ts';
import './put-in.css';

export function putInView(prompt: PromptModel): ViewNode {
  const { cue, walk, water, id: phase, intent, notebook } = prompt.shore!;
  const cap = (key: string) => key && key !== 'unbound' ? h('span.iw-key', null, keyFace(key)) : null;
  return h('section.iw-put-in', { key: 'put-in', 'data-phase': phase, 'aria-label': 'Kettle Lake' },
    h('aside.iw-first-camp.iw-paper', { key: 'camp' },
      h('small', null, 'Kettle Lake · August 27'),
      h('h2', null, 'Find Tom’s first camp'),
      cue ? h('p', { key: 'cue', 'aria-live': 'polite' }, cue) : null,
      water === null ? null : h('div.iw-bail-level', { key: 'level' },
        h('span', { 'aria-hidden': 'true' }, h('i', { style: `width:${water}%` })), `${water}% full`)),
    walk ? h('div.iw-steps', { key: 'walk' },
      walk.length <= 10 ? h('span', null, cap(walk), 'Walk') : null,
      h('span', null, h('i.iw-drag', { 'aria-hidden': 'true' }), 'Drag to look')) : null,
    phase === 'look' ? h('div.iw-sighting', { key: 'sight' }, h('span', null, 'The lean-to')) : null,
    h('div.iw-shore-actions', { key: 'actions' },
      control(h('button.iw-shore-step', { type: 'button', tabindex: -1, disabled: prompt.mode === 'blocked' },
        cap(prompt.keyLabel), prompt.text), intent),
      control(h('button.iw-shore-plan', { type: 'button', tabindex: -1 },
        notebook.note ? cap(notebook.note) : null, notebook.label), notebook.intent)));
}
