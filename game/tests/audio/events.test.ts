import { describe, expect, it } from 'vitest';
import { NODE_TYPES, STATIONS } from '../../src/data/index.ts';
import type { NodeTypeId, StationId } from '../../src/data/index.ts';
import type { GameEvent, GameEventType } from '../../src/sim/index.ts';
import {
  CUES, CUE_NAMES, EVENT_CUES, SCAVENGE_STYLE, SEAM_EVENTS, SILENT_EVENTS, resolveEventCue, scavengeRequest,
} from '../../src/audio/cues.ts';
import type { CueName } from '../../src/audio/cues.ts';
import { inputsOf } from './fake-audio-context.ts';
import { ALL_EVENTS, SAMPLE_EVENTS, SEAM_SAMPLES, createRig, newGame, nodeOfType } from './support.ts';

const EVENT_TYPES = Object.keys(SAMPLE_EVENTS) as GameEventType[];
const SEAM_TYPES = SEAM_SAMPLES.map((event) => event.type as string);
const cueOf = (event: GameEvent): CueName | null => resolveEventCue(event, { state: null })?.cue ?? null;

describe('event cues', () => {
  it('maps every event type, and nothing else', () => {
    // SAMPLE_EVENTS is compiler-checked against the event union; the table must match it key for key.
    expect(Object.keys(EVENT_CUES).sort()).toEqual([...EVENT_TYPES].sort());
    expect([...SEAM_TYPES].sort()).toEqual([...SEAM_EVENTS].sort());
    // 53: the portage's four (51, was 47), then the last act's two (`tom_met`, `plane_passed`, wave 7, now in the union).
    // The camp, earning and applying a finish, and the two loose pages.
    // 58 adds the crew ringing Wren’s bell.
    // 59: a line of a talk, spoken.
    // 61: a line put out or reeled in, and Tom's old paddle lifted down (feedback 63 and 64).
    expect(EVENT_TYPES.length).toBe(61);
  });

  it('plays paper for both pages and one brass catch for the crew reward', () => {
    expect(cueOf(SAMPLE_EVENTS.pilot_read)).toBe('paper_turn');
    expect(cueOf({ ...SAMPLE_EVENTS.pilot_read, type: 'pilot_read', page: 'pilot_log' })).toBe('paper_turn');
    expect(cueOf({ ...SAMPLE_EVENTS.finish_earned, type: 'finish_earned', finish: 'pilot' })).toBe('map_case');
  });

  it('gives every event a known cue or a deliberate silence', () => {
    for (const event of ALL_EVENTS) {
      const cue = cueOf(event);
      if (cue === null) expect(SILENT_EVENTS).toContain(event.type);
      else expect(CUE_NAMES).toContain(cue);
    }
  });

  it('keeps silent only the four bookkeeping events, the arrival card and a crewmate\'s mark on the map', () => {
    // `spot_marked`: told by a note and nothing else (the master review of round 3, finding 4: "with no sound").
    // `spoken`: the voice is a recording, and the reader plays it.
    // The portage's four sound since wave 7 (the sounds part).
    expect([...SILENT_EVENTS].sort()).toEqual(['autosave_requested', 'crew_changed', 'place_reached', 'rewards_pending', 'spoken', 'spot_marked', 'vote_ended', 'weather_changed']);
  });

  it('gives the portage, the plane and Tom their own cues', () => {
    expect(cueOf({ type: 'portage_lifted' })).toBe('portage_lift');
    expect(cueOf({ type: 'portage_held' })).toBe('portage_hold');
    expect(cueOf({ type: 'portage_let_go' })).toBe('portage_let_go');
    expect(cueOf({ type: 'portage_set_down', afloat: false })).toBe('portage_set_down');
    expect(cueOf({ type: 'portage_set_down', afloat: true })).toBe('portage_set_down_afloat');
    expect(SEAM_SAMPLES.map(cueOf)).toEqual(['plane_passed', 'tom_met']);
    // Dad's fire keeps its code name: it plays when the game is completed.
    expect(cueOf({ type: 'game_completed' })).toBe('beacon_lit');
  });

  it('plays a voice on the effects bus for every event that has a cue', async () => {
    const { context, engine, nodes } = await createRig();
    for (const event of ALL_EVENTS) {
      const cue = cueOf(event);
      // Long enough for the previous cue to ring out and for any minimum interval to pass. 20 s since wave 7: the
      // plane crossing rings 14.6 s (it was 12 while the longest cue was under 9).
      context.advance(20);
      engine.inspector.tick();
      expect(inputsOf(nodes.inputs.effects)).toHaveLength(0);
      const before = cue ? engine.inspector.voicesStarted(cue) : 0;
      const sourcesBefore = context.playingSources(context.currentTime + 0.01).length;
      engine.handleEvents([event]);
      if (cue === null) {
        expect(inputsOf(nodes.inputs.effects), event.type).toHaveLength(0);
      } else {
        expect(engine.inspector.voicesStarted(cue), event.type).toBe(before + 1);
        expect(inputsOf(nodes.inputs.effects), event.type).toHaveLength(1);
        expect(context.playingSources(context.currentTime + 0.01).length, event.type).toBeGreaterThan(sourcesBefore);
      }
    }
    engine.dispose();
  });

  it('picks the variant from the event', () => {
    expect(cueOf({ type: 'item_gained', itemId: 'driftwood', count: 1, container: 'cargo' })).toBe('item_gained');
    expect(cueOf({ type: 'item_gained', itemId: 'hatchet', count: 1, container: 'belt' })).toBe('item_gained_special');
    expect(cueOf({ type: 'item_gained', itemId: 'lens', count: 1, container: 'key_items' })).toBe('item_gained_special');
    expect(cueOf({ type: 'lantern_toggled', lit: true })).toBe('lantern_lit');
    expect(cueOf({ type: 'lantern_toggled', lit: false })).toBe('lantern_out');
    expect(cueOf({ type: 'sail_changed', raised: true })).toBe('sail_raised');
    expect(cueOf({ type: 'sail_changed', raised: false })).toBe('sail_lowered');
    expect(cueOf({ type: 'meter_low', meter: 'hunger' })).toBe('meter_hunger');
    expect(cueOf({ type: 'meter_low', meter: 'thirst' })).toBe('meter_thirst');
    expect(cueOf({ type: 'meter_low', meter: 'energy' })).toBe('meter_energy');
    expect(cueOf({ type: 'game_completed' })).toBe('beacon_lit');
  });

  it('picks the crafting cue from the recipe station', () => {
    const byStation: Record<StationId, CueName> = {
      hands: 'craft_hands', fire: 'craft_fire', bench: 'craft_bench', smoker: 'craft_smoker', forge: 'craft_forge',
    };
    const recipes = { hands: 'rope', fire: 'pitch', bench: 'plank', smoker: 'smoked_fish', forge: 'hardware' } as const;
    for (const station of Object.keys(STATIONS) as StationId[]) {
      expect(cueOf({ type: 'crafted', recipeId: recipes[station], count: 1 }), station).toBe(byStation[station]);
    }
  });

  it('gives every node type a scavenging sound, and chops when the hatchet is used', () => {
    for (const typeId of Object.keys(NODE_TYPES) as NodeTypeId[]) {
      expect(SCAVENGE_STYLE[typeId], typeId).toBeDefined();
      expect(scavengeRequest(nodeOfType(typeId), 0), typeId).not.toBeNull();
    }
    const kinds = new Set(Object.values(SCAVENGE_STYLE).map((style) => style.kind));
    expect([...kinds].sort()).toEqual(['chop', 'pick', 'pry', 'rummage', 'splash']);

    const spruce = nodeOfType('spruce');
    expect(scavengeRequest(spruce, 0)?.cue).toBe('scavenge_pick');
    expect(scavengeRequest(spruce, 1)?.cue).toBe('scavenge_chop');
    // The event says which action it was: the chop, not the gum. A pick-up sounds like the first action.
    const state = newGame();
    expect(resolveEventCue({ type: 'harvest_started', nodeId: spruce, actionIndex: 1 }, { state })?.cue).toBe('scavenge_chop');
    expect(resolveEventCue({ type: 'harvest_started', nodeId: spruce, actionIndex: 0 }, { state })?.cue).toBe('scavenge_pick');
    expect(resolveEventCue({ type: 'harvest_started', nodeId: spruce, actionIndex: -1 }, { state })?.cue).toBe('scavenge_pick');
    expect(resolveEventCue({ type: 'harvest_started', nodeId: spruce }, { state })?.cue).toBe('scavenge_pick');
    expect(scavengeRequest('no.such.node', 0)).toBeNull();
  });

  it('can play every cue, each one finite and with something to hear', async () => {
    const { context, engine } = await createRig();
    for (const cue of CUE_NAMES) {
      context.advance(12);
      engine.inspector.tick();
      const sourcesBefore = context.playingSources(context.currentTime + 0.01).length;
      expect(engine.inspector.playCue({ cue }), cue).toBe(true);
      expect(context.playingSources(context.currentTime + 0.01).length, cue).toBeGreaterThan(sourcesBefore);
      expect(CUES[cue].priority, cue).toBeGreaterThanOrEqual(1);
      expect(CUES[cue].priority, cue).toBeLessThanOrEqual(5);
    }
    // Every cue ends: nothing is left sounding a minute later.
    context.advance(60);
    expect(engine.inspector.voiceCount('effects')).toBe(0);
    engine.dispose();
  });

  it('drops events before unlock without throwing', () => {
    expect(() => resolveEventCue(SAMPLE_EVENTS.capsized, { state: null })).not.toThrow();
  });
});
