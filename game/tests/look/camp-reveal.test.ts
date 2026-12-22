import { expect, it } from 'vitest';
import { Effects } from '../../src/look/effects.ts';
import { InkWashWorldView } from '../../src/look/world-view.ts';
import { newGame } from '../support.ts';

it('clears paused crafting smoke on a local pack reveal but keeps gathering effects', () => {
  const effects = new Effects();
  const state = newGame(3, { crew: 2 });
  const view: InkWashWorldView = Object.assign(Object.create(InkWashWorldView.prototype), { state, effects, water: {} });
  const pack = { type: 'camp_changed', action: 'pack' } as const;
  try {
    effects.puff(0, 0, 0);
    view.handleEvents([{ type: 'crafted', recipeId: 'roast_roots', count: 1, playerId: 0 }]);
    effects.update(.35);
    const shown = () => effects.group.children.filter(mesh => mesh.visible).length;
    expect(shown()).toBe(6);
    view.handleEvents([{ ...pack, stations: ['fire'], playerId: 1 }]);
    expect(shown()).toBe(6);
    view.handleEvents([{ ...pack, stations: ['fire'], playerId: 0 }]);
    expect(shown()).toBe(3);
    effects.update(0);
    expect(effects.active).toBe(3);
    expect(shown()).toBe(3);
  } finally { effects.dispose(); }
});
