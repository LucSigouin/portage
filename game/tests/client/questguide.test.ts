import { describe, expect, it } from 'vitest';
import { MAIN_QUESTS, QUEST_LIST } from '../../src/data/index.ts';
import type { QuestId } from '../../src/data/index.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';
import { buildCanoeBuilderPanel, buildQuestLogPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { buildHudModel } from '../../src/client/viewmodels/hud.ts';
import { questLines } from '../../src/client/viewmodels/iteminfo.ts';
import { resolveEventCue } from '../../src/audio/cues.ts';
import { toastForEvent } from '../../src/client/viewmodels/toasts.ts';
import { drainEvents } from '../../src/sim/index.ts';
import { updateQuests } from '../../src/sim/quests.ts';
import { give, newGame, teleportToNode } from '../support.ts';

function stage(id: QuestId) {
  const game = newGame();
  for (const q of MAIN_QUESTS) {
    game.quests[q.id].status = q.id === id ? 'active' : 'completed';
    if (q.id === id) break;
  }
  game.players[0].trackedQuestIds = [id];
  return game;
}

describe('next steps', () => {
  for (const q of MAIN_QUESTS) it('guides ' + q.name + ' in the field and the log', () => {
    const s = stage(q.id);
    const hud = buildHudModel(s, createDefaultSettings(), 0);
    const row = buildQuestLogPanel(s).groups[0].quests[0];
    expect(row.questId).toBe(q.id);
    expect(row.tip.length).toBeGreaterThan(12);
    expect(row.tip).not.toMatch(/undefined|null/);
    expect(row.actions.some(a => a.enabled)).toBe(true);
    expect(hud.tracker).toMatchObject({ tip: row.tip, questId: q.id, logKey: 'J' });
  });

  it('teaches pinning at the first fire and updates with supplies, remapped controls and hints', () => {
    const s = stage('first_haul');
    const settings = createDefaultSettings();
    const keys = settings.controls.keyBindings;
    keys.interact = ['KeyG'];
    keys.questLog = ['KeyO'];
    keys.craft = ['KeyK'];
    teleportToNode(s, 'home_knoll.rain_barrel.1');
    const hud = () => buildHudModel(s, settings, 0).tracker!;
    const row = () => buildQuestLogPanel(s, 0, keys, settings.gameplay.hints).groups[0].quests[0];
    expect(row().tip).toMatch(/jar.*\(G\).*knife.*\(O\)/);
    expect(row().actions[0].label).toBe('Pin Stone knife');
    s.bottlesFound.push('bottle_01');
    updateQuests(s);
    expect(hud().tip).toContain('driftwood (G)');
    give(s, 'driftwood', 3);
    updateQuests(s);
    expect(hud().tip).toContain('cattails (G)');
    give(s, 'fiber', 4);
    updateQuests(s);
    expect(hud().tip).toContain('stone outcrop (G)');
    give(s, 'stone', 2);
    expect(hud().tip).toContain('Crafting (K)');
    expect(row().actions[1].intent).toEqual({ type: 'open_panel', panel: 'crafting' });
    settings.gameplay.hints = false;
    expect(hud()).toMatchObject({ tip: '', logKey: '' });
    expect(row().tip).toBe('');
    expect(row().actions.length).toBe(2);
  });

  it('distinguishes food stowed in the canoe from drinking water in the pack', () => {
    const s = stage('the_beacon');
    s.canoe.cargo = [];
    give(s, 'smoked_fish', 6, 'cargo');
    give(s, 'clean_water', 3, 'cargo');
    give(s, 'clean_water', 3);
    expect(buildHudModel(s, createDefaultSettings(), 0).tracker!.tip).toMatch(/Stow clean water.*6\/6.*3\/6/);
  });
});

describe('unanswered leads', () => {
  it('accounts for every hidden quest without revealing the requests or their perks', () => {
    const s = newGame();
    const log = buildQuestLogPanel(s);
    const side = QUEST_LIST.filter(q => q.kind === 'side');
    expect(log.leads.reduce((sum, l) => sum + l.count, 0)).toBe(side.length);
    expect(log.leads).toContainEqual({ clue: expect.stringContaining('Find Odile'), count: 3 });
    expect(log.groups.flatMap(g => g.quests.map(q => q.questId))).toEqual(['bail_out']);
    expect(questLines(s, 'apple')).toEqual([]);
    expect(JSON.stringify(log.leads)).not.toMatch(/Windfall|Hot work|2 extra cargo|carved figurehead/i);
  });

  it('keeps the paint hints indirect before and after reading the ranger’s page', () => {
    const s = newGame();
    for (const id of ['loon', 'bell', 'pilot', 'pilot'] as const) {
      const p = buildCanoeBuilderPanel(s, 0, 'paint', undefined, id).paint!;
      expect(p.hint.length).toBeGreaterThan(20);
      expect(p.hint).not.toMatch(/\d|ring the|press |stand |wait |red circle|tin box|open the|land at/i);
      expect(p.apply.enabled).toBe(false);
      if (id === 'pilot') s.flags.pilot_log = true;
    }
  });

  it('keeps special gifts secret even on an accepted quest while showing the actual perk', () => {
    const s = newGame();
    for (const id of ['wren_bell_rope', 'tink_heavy_lifting'] as const) {
      s.quests[id].status = 'active';
      const row = buildQuestLogPanel(s).groups.flatMap(g => g.quests).find(q => q.questId === id)!;
      expect(row.surprise).toBe(true);
      expect(row.perk).not.toBe('');
      expect(JSON.stringify(row.rewards)).not.toMatch(/flag|figurehead/i);
    }
  });

  it('hides exact ornamental parts, costs and pins until each gift is in hand', () => {
    const s = newGame();
    for (const [id, item] of [['flag', 'signal_flag'], ['figurehead', 'carved_figurehead']] as const) {
      const row = () => buildCanoeBuilderPanel(s).attachments.find(a => a.id === id)!;
      expect(row()).toMatchObject({ costs: [], needs: [], build: null, pin: null });
      expect(row().description).not.toMatch(/Wren|Tink|rope|winch/);
      give(s, item);
      expect(row().costs.length).toBe(1);
      expect(row().pin).toBeTruthy();
    }
  });
});

it('offers the knife before the camp supplies are complete', () => {
  const s = stage('first_haul');
  s.bottlesFound.push('bottle_01');
  give(s, 'driftwood', 1);
  give(s, 'fiber', 2);
  give(s, 'stone', 2);
  updateQuests(s);
  const tracker = buildHudModel(s, createDefaultSettings(), 0).tracker!;
  expect(tracker.tip).toContain('Crafting (C)');
  expect(tracker.objectives[0]).toMatchObject({ done: false, progressText: '1 / 3' });
  expect(tracker.objectives[1].text).toContain('2 spare');
});

it('plays and captions a single intercept for the first radio part after meeting Tink', () => {
  const s = stage('voices');
  s.flags.tink_gave_wrench = true;
  drainEvents(s);
  for (const part of ['battery', 'copper_coil'] as const) {
    give(s, part, 1);
    updateQuests(s);
    const signals = drainEvents(s).filter(e => e.type === 'quest_advanced' && e.tinkSignal);
    if (part === 'battery') {
      expect(signals).toHaveLength(1);
      expect(resolveEventCue(signals[0], { state: s })?.cue).toBe('country_clicks');
      expect(toastForEvent(signals[0], s)?.text).toContain('From the north');
    } else expect(signals).toEqual([]);
  }
});
