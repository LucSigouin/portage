import { buildCreditsPanel } from '../../src/client/viewmodels/menus.ts';
import { NPCS } from '../../src/data/dialogue.ts';
import { TRIP_DATES, TRIP_PLAN } from '../../src/data/bottles.ts';
import ending from '../../src/interface/last-light/last-light.en.vtt?raw';
import captions from '../../src/interface/first-light/first-light.en.vtt?raw';
import { describe, expect, it } from 'vitest';
import type { CrewView } from '../../src/client/crewlobby.ts';
import { createPanelState } from '../../src/client/panels.ts';
import { buildInterfaceModel } from '../../src/client/viewmodels/index.ts';
import { collectIntents, collectText } from '../../src/interface/dom.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { lobbyView } from '../../src/interface/views.ts';
import type { SlotSummary } from '../../src/save/index.ts';
import { createDefaultSettings } from '../../src/settings/index.ts';

function screen(slot?: Partial<SlotSummary>, crew: CrewView | null = null, full = false) {
  const summary: SlotSummary = {
    slot: 1, empty: true, corrupt: false, refusal: null, savedAt: 0, day: 0, playedSeconds: 0,
    mainQuestId: null, difficulty: '', ...slot,
  };
  const settings = createDefaultSettings();
  settings.audio.master = 0;
  settings.accessibility.reduceCameraMotion = true;
  const { lobby } = buildInterfaceModel({
    panels: createPanelState(), settings, game: null, paused: false, cameraYaw: 0, toasts: [], slots: [summary],
    latestSlot: summary.empty || summary.corrupt ? null : summary.slot, currentSlot: null, now: 0, capture: null,
    bindingNotice: '', progressText: '', debug: null, crew, fullscreen: full ? { active: true } : null,
  });
  if (!lobby) throw new Error('Missing lobby');
  const nodes = lobbyView(lobby);
  const flatten = (node: ViewNode): ViewNode[] => [node, ...node.children.flatMap(flatten)];
  const tree = nodes.flatMap(flatten);
  return {
    lobby, nodes, tree,
    buttons: tree.filter(node => node.tag === 'button'),
    start: tree.find(node => node.attributes['data-kettle-start']),
  };
}

describe('Kettle Lake lobby', () => {
  it('opens with the brother running late on the drive to camp', () => {
    const lines = captions.trim().split(/\r?\n\r?\n/).slice(1).map(cue => cue.split(/\r?\n/).slice(1).join(' '));
    expect(lines[0]).toBe('[Tires on gravel]');
    expect(lines[1]).toBe('Brother — Why do I do this every time?');
    expect(lines[3]).toBe('Brother — I’m three hours late and he doesn’t even know I’m coming.');
    expect(lines[4]).toBe('Brother — He left by himself already, for sure…');
  });

  it('keeps the dates and trip duration out of both films', () => {
    for (const film of [captions, ending]) {
      expect(film).not.toMatch(/August|\b(?:20th|25th|27th)\b|(?:five|5)[ -]days?|two days overdue/i);
    }
  });

  it('starts on New Game with no save, and keeps the true date and save status', () => {
    const { lobby, nodes, buttons, start, tree } = screen();
    expect(lobby.tagline).toContain('Tom');
    expect([lobby.tagline, TRIP_DATES, TRIP_PLAN.text, captions, collectText(nodes)].join(' '))
      .not.toMatch(/(?:five|5) days|two days overdue|25th|August 25/i);
    expect(start?.intent).toEqual({ type: 'open_panel', panel: 'save_slots' });
    expect(buttons[0]?.attributes).toMatchObject({ disabled: true, 'data-kettle': 'status' });
    expect(collectText(nodes)).toContain('No saved game yet');
    expect(collectIntents(nodes)).toEqual(lobby.buttons.map(button => button.intent));
    expect(buttons.some(node => node.attributes['data-kettle'] === 'full')).toBe(false);
    expect(nodes[0]!.attributes['data-kettle-desk']).toBe(true);
    const compass = tree.find(node => node.tag === 'img' && node.classes.split(' ').includes('iw-trip-compass'));
    expect(compass?.attributes.src).toMatch(/\/trip\/compass\.svg$/);
    const keepsakes = buttons.filter(node => node.attributes['data-keepsake']);
    expect(keepsakes.map(node => node.attributes['data-keepsake']).sort()).toEqual(['photo', 'trip']);
    for (const button of keepsakes) expect(button.attributes['aria-haspopup']).toBe('dialog');
    expect(tree.map(node => node.attributes['data-kettle-switch']).filter(Boolean)).toEqual(['sound']);
  });

  it('marks Continue with the actual slot, day and objective alongside the lake', () => {
    const { lobby, start, tree, nodes, buttons } = screen({ empty: false, day: 3, mainQuestId: 'first_haul' });
    expect(start?.intent).toEqual({ type: 'continue_game' });
    expect(start?.attributes['data-kettle']).toBe('line');
    expect(collectText([start!])).toContain('Slot 2: day 3, Quest 2: An edge first');
    expect(collectIntents(nodes)).toEqual(lobby.buttons.map(button => button.intent));
    expect(nodes[0]!.attributes['data-kettle-saved']).toBe(true);
    expect(tree.some(node => node.tag === 'video')).toBe(false);
    expect(tree.some(node => node.classes === 'iw-kettle-lake')).toBe(true);
    expect(buttons.some(node => node.attributes['data-keepsake'])).toBe(false);
    expect(tree.map(node => node.attributes['data-kettle-switch']).filter(Boolean)).toEqual(['sound', 'motion']);
  });

  it('keeps an explanation for a refused save and lets the player pick another slot', () => {
    const { buttons, start, tree } = screen({ empty: false, corrupt: true, refusal: 'other_world' });
    expect(tree.some(node => node.classes === 'iw-kettle-lake')).toBe(false);
    expect(tree.some(node => node.classes.includes('iw-trip-compass'))).toBe(true);
    expect(buttons[0]!.children.find(node => node.classes === 'iw-n')?.attributes.hidden).toBe(false);
    expect(collectText([buttons[0]!])).toContain('The map is new. Start a new game.');
    expect(start?.intent).toEqual({ type: 'open_panel', panel: 'save_slots' });
  });

  it('keeps both crew actions, the open room code and feedback when full screen is active', () => {
    const { tree, nodes, lobby, buttons } = screen({}, {
      name: 'Luc', code: '', inGame: false,
      host: { phase: 'open', code: 'FHJK3M', link: '', guests: 0, failure: null, copied: false },
      join: { phase: 'idle', problem: null, leave: null, hostHere: true },
    }, true);
    expect(collectIntents(nodes)).toEqual(lobby.buttons.map(button => button.intent));
    expect(buttons.filter(button => button.intent).map(button => button.attributes['aria-label'])).toEqual(lobby.buttons.map(button => button.label));
    expect(tree.find(node => node.attributes['data-kettle'] === 'full')?.intent).toEqual({ type: 'toggle_fullscreen' });
    expect(tree.find(node => node.attributes['data-kettle'] === 'feedback')?.intent).toEqual({ type: 'open_panel', panel: 'feedback' });
    const status = tree.find(node => node.classes === 'iw-n' && collectText([node]) === 'Room FHJ-K3M is open');
    expect(status?.attributes.hidden).toBe(false);
  });

  it('runs the saved lake on the world canvas and honours sound and motion settings', () => {
    const { tree, lobby } = screen({ empty: false });
    expect(lobby).toMatchObject({ masterVolume: 0, reduceMotion: true });
    expect(tree.some(node => node.tag === 'video' || node.tag === 'canvas')).toBe(false);
    const sound = tree.find(node => node.attributes['data-kettle-switch'] === 'sound');
    expect(sound?.attributes).toMatchObject({ checked: false, role: 'switch', 'aria-label': 'Game sound' });
    const motion = tree.find(node => node.attributes['data-kettle-switch'] === 'motion');
    expect(motion?.attributes).toMatchObject({ checked: false, role: 'switch', 'aria-label': 'Animated scenery' });
  });
});

it('credits the story in both versions of the credits panel and dates Odile’s sighting', () => {
  for (const completed of [true, false]) expect(buildCreditsPanel(completed).lines).toContain('Story by Ike Chandler');
  expect(NPCS.odile.nodes.meet.text).toContain('two days ago');
});
