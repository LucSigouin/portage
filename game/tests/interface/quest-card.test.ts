import { describe, expect, it } from 'vitest';
import { buildHudModel } from '../../src/client/viewmodels/index.ts';
import type { QuestTrackerModel } from '../../src/client/contracts.ts';
import { collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { notesView } from '../../src/interface/quest-card.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { newGame } from '../support.ts';

const step = (text: string, progressText = '', done = false) => ({ text, progressText, done });
const journey: QuestTrackerModel = {
  questId: 'the_beacon', kind: 'main', name: 'Bring him home', ready: false, tip: '', logKey: 'K',
  objectives: [step('Stock the canoe', '', true), step('Land on Whistle Rock'), step('Find Tom'), step('Find Dad')],
};
const rack: QuestTrackerModel = {
  questId: 'full_rack', kind: 'side', name: 'A full rack', ready: false, tip: '', logKey: '',
  objectives: [step('Smoke fish or apples', '3 / 8')],
};
function visible(nodes: ViewNode[]): ViewNode[] {
  return nodes.filter(node => !node.attributes.hidden).map(node => ({ ...node, children: visible(node.children) }));
}

describe('the illustrated quest card', () => {
  const hud = buildHudModel(newGame(), createDefaultSettings(), 0);
  it('distinguishes step counts from collection totals and respects the log binding', () => {
    const jars: QuestTrackerModel = { ...rack, questId: 'ten_bottles', name: 'Every jar', objectives: [step('Find Tom’s jars', '11 / 27')] };
    const text = collectText(visible(notesView({ ...hud, trackers: [journey, rack, jars] })));
    expect(text).toContain('Tracked quests K');
    expect(text).toContain('Bring him home 1/4 Stock the canoe Land on Whistle Rock');
    expect(text).not.toContain('Find Tom Find Dad');
    expect(text).toContain('A full rack 3/8 Smoke fish or apples');
    expect(text).toContain('Every jar 11/27 Find Tom’s jars');
  });
  it('retains ready hand-ins, counts on unfinished steps and a clear header when no quests remain', () => {
    const handIn: QuestTrackerModel = { ...rack, questId: 'odile_windfall', name: 'Windfall', ready: true, tip: 'Talk to Odile' };
    const lead = { ...journey, objectives: [step('Gather wood', '2 / 3'), step('Build')] };
    const text = collectText(visible(notesView({ ...hud, trackers: [lead, handIn] })));
    expect(text).toContain('2 / 3');
    expect(text).toContain('Windfall Ready');
    expect(text).toContain('Talk to Odile');
    const empty = collectText(notesView({ ...hud, trackers: [] }));
    expect(empty).toContain(hud.weatherText);
    expect(empty).not.toContain('Tracked quests');
  });
});
