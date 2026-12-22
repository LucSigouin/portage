/**
 * The country heard by time and place (`src/audio/country.ts`): the bell, the clicks, the wolves, the birds, the
 * beaver, and the crickets and loon in the layers. Each test was broken once and seen red (wave 7 notes, `redlog`).
 */
import { describe, expect, it } from 'vitest';
import { ISLANDS_BY_ID, spotPosition } from '../../src/data/index.ts';
import { duskClicks, nearRadio } from '../../src/sim/signals.ts';
import { FIXED_STEP } from '../../src/sim/index.ts';
import {
  BELL_HOURS, CLICK_HOURS, QUIET_COUNTRY, callGain, callRates, clockPassed, countryAt, radioHearsTom,
} from '../../src/audio/country.ts';
import type { CallConditions, CountryInputs } from '../../src/audio/country.ts';
import {
  LOBBY_INPUTS, computeLayerLevels, createDeriveMemory, deriveLayerInputs, loonActivity,
} from '../../src/audio/layers.ts';
import type { LayerInputs } from '../../src/audio/layers.ts';
import { createRig, newGame } from './support.ts';

const middleOf = (islandId: keyof typeof ISLANDS_BY_ID): { x: number; z: number } => ISLANDS_BY_ID[islandId].center;

const conditions = (hour: number, country: Partial<CountryInputs>, more: Partial<CallConditions> = {}): CallConditions => ({
  hour, rain: 0, stormLevel: 0, fog: 0, openWater: 0, onFoot: true, country: { ...QUIET_COUNTRY, ...country }, ...more,
});

describe('the clock', () => {
  it('keeps the visual and audible radio cues on the same clock and within earshot', () => {
    expect(duskClicks(19.74, 19.75, 0.4)).toBe(true);
    expect(duskClicks(19.75, 19.76, 0)).toBe(false);
    expect(duskClicks(20.24, 20.26, 0.9)).toBe(false);
    expect(duskClicks(19, 21, 0)).toBe(false);
    const state = newGame();
    const player = state.players[0];
    player.mode = 'foot';
    player.position = { ...state.canoe.position, x: state.canoe.position.x + 7.9 };
    expect(nearRadio(player, state.canoe)).toBe(true);
    player.position.x += .2;
    expect(nearRadio(player, state.canoe)).toBe(false);
  });

  it('passes a mark once, across midnight too, and never across a sleep', () => {
    expect(clockPassed(6.95, 7.01, 7)).toBe(true);
    expect(clockPassed(7, 7.05, 7)).toBe(false);
    expect(clockPassed(6.9, 6.99, 7)).toBe(false);
    expect(clockPassed(23.9, 0.1, 0)).toBe(true);
    expect(clockPassed(23.9, 0.1, 23.95)).toBe(true);
    expect(clockPassed(23.9, 0.1, 21)).toBe(false);
    // Slept from 22:00 to 08:00: the morning bell rang while the player slept.
    expect(clockPassed(22, 8, 7)).toBe(false);
    expect(clockPassed(6.2, 7.2, 7)).toBe(false);
    expect(BELL_HOURS).toEqual([7, 21]);
    expect(CLICK_HOURS.every((hour) => hour >= 19.5 && hour <= 21)).toBe(true);
  });
});

describe('the places', () => {
  it('finds the bell post, the wolves, the gulls, the lodges, Whistle Rock and the camps where the lore puts them', () => {
    const dock = ISLANDS_BY_ID.steeple_rock;
    const post = spotPosition(dock, dock.landmarks.find((entry) => entry.kind === 'steeple')!.spot);
    expect(countryAt(post.x, post.z, false).bell).toBeLessThan(1);

    const sand = middleOf('wolf_sand');
    expect(countryAt(sand.x, sand.z, false).wolves).toBe(0);
    const leanTo = middleOf('dads_lean_to');
    expect(countryAt(leanTo.x, leanTo.z, false).wolves).toBe(0);
    // First Fire is far from the wolves and the gulls, and is a camp.
    const home = middleOf('home_knoll');
    const atHome = countryAt(home.x, home.z, false);
    expect(atHome.wolves).toBeGreaterThan(1500);
    expect(atHome.gulls).toBeGreaterThan(400);
    expect(atHome.camp).toBe(0);

    const gull = middleOf('silo_twins');
    expect(countryAt(gull.x, gull.z, false).gulls).toBe(0);
    const rock = middleOf('whistle_rock');
    const onRock = countryAt(rock.x, rock.z, true);
    expect(onRock.whistle).toBe(0);
    expect(onRock.gulls).toBe(0);
    expect(onRock.radio).toBe(true);
    // Bare rock is no camp: no crickets on Whistle Rock.
    expect(onRock.camp).toBeGreaterThan(30);

    const marsh = ISLANDS_BY_ID.heron_marsh;
    const lodge = spotPosition(marsh, marsh.landmarks.find((entry) => entry.kind === 'beaver_lodge')!.spot);
    expect(countryAt(lodge.x, lodge.z, false).beaver).toBeLessThan(1);
  });

  it('reads them from the game state, four times a second', () => {
    const state = newGame();
    const dock = ISLANDS_BY_ID.steeple_rock;
    const post = spotPosition(dock, dock.landmarks.find((entry) => entry.kind === 'steeple')!.spot);
    const memory = createDeriveMemory();
    expect(deriveLayerInputs(state, memory, FIXED_STEP).country.bell).toBeGreaterThan(500);
    state.players[0].position.x = post.x + 10;
    state.players[0].position.z = post.z;
    // Still the old reading until the slow lookup comes round.
    expect(deriveLayerInputs(state, memory, 0.05).country.bell).toBeGreaterThan(500);
    expect(deriveLayerInputs(state, memory, 0.25).country.bell).toBeLessThan(15);
  });
});

describe('the radio', () => {
  it('hears Tom once it is aboard, until he is found or the fire is lit', () => {
    const state = newGame();
    expect(radioHearsTom(state)).toBe(false);
    state.canoe.attachments.push('radio');
    expect(radioHearsTom(state)).toBe(true);
    (state.flags as Record<string, boolean>).tom_found = true;
    expect(radioHearsTom(state)).toBe(false);
    (state.flags as Record<string, boolean>).tom_found = false;
    state.flags.beacon_lit = true;
    expect(radioHearsTom(state)).toBe(false);
  });
});

describe('who calls, where and when', () => {
  it('wolves sing at night near Wolf Sand and Dad\'s Lean-To, never by day, never far off', () => {
    expect(callRates(conditions(23, { wolves: 0 })).wolves).toBeGreaterThan(0.5);
    expect(callRates(conditions(13, { wolves: 0 })).wolves).toBe(0);
    expect(callRates(conditions(23, { wolves: 800 })).wolves).toBe(0);
    expect(callRates(conditions(23, { wolves: 0 }, { stormLevel: 1 })).wolves).toBe(0);
  });

  it('the whisky jack keeps to camps by day; the raven is ashore by day, more at camps', () => {
    expect(callRates(conditions(11, { camp: 0 })).jay).toBeGreaterThan(1);
    expect(callRates(conditions(11, { camp: 300 })).jay).toBe(0);
    expect(callRates(conditions(1, { camp: 0 })).jay).toBe(0);
    const atCamp = callRates(conditions(11, { camp: 0 })).raven;
    const inBush = callRates(conditions(11, { camp: 300 })).raven;
    expect(inBush).toBeGreaterThan(0.2);
    expect(atCamp).toBeGreaterThan(2 * inBush);
    expect(callRates(conditions(11, { camp: 300 }, { onFoot: false, openWater: 1 })).raven).toBe(0);
    expect(callRates(conditions(1, { camp: 0 })).raven).toBe(0);
  });

  it('gulls by day at their rocks, and a burst when you step ashore among them', () => {
    const offshore = callRates(conditions(13, { gulls: 150 }, { onFoot: false })).gulls;
    expect(offshore).toBeGreaterThan(0.5);
    expect(callRates(conditions(13, { gulls: 10 })).gulls).toBeGreaterThan(5 * offshore);
    expect(callRates(conditions(13, { gulls: 600 })).gulls).toBe(0);
    expect(callRates(conditions(1, { gulls: 0 })).gulls).toBe(0);
  });

  it('the beaver slaps at dusk and dawn near its lodge, now and then by day', () => {
    const dusk = callRates(conditions(20, { beaver: 50 })).beaver;
    const dawn = callRates(conditions(5.5, { beaver: 50 })).beaver;
    const noon = callRates(conditions(13, { beaver: 50 })).beaver;
    expect(dusk).toBeGreaterThan(0.8);
    expect(dawn).toBeGreaterThan(0.8);
    expect(noon).toBeLessThan(dusk / 4);
    expect(callRates(conditions(20, { beaver: 400 })).beaver).toBe(0);
  });

  it('crickets after dark at camps, a trace away from them, none by day', () => {
    const night: LayerInputs = { ...LOBBY_INPUTS, hour: 1, openWater: 0, aboard: false, onFoot: true };
    const atCamp = computeLayerLevels({ ...night, country: { ...QUIET_COUNTRY, camp: 0 } }).crickets;
    const away = computeLayerLevels(night).crickets;
    expect(atCamp).toBeGreaterThan(0.04);
    expect(away).toBeGreaterThan(0);
    expect(atCamp).toBeGreaterThan(5 * away);
    expect(computeLayerLevels({ ...night, hour: 13, country: { ...QUIET_COUNTRY, camp: 0 } }).crickets).toBe(0);
  });

  it('a loon calls at dusk beside Whistle Rock, and all day in fog', () => {
    const dusk: LayerInputs = { ...LOBBY_INPUTS, hour: 20, openWater: 0.2 };
    const byTheRock = loonActivity({ ...dusk, country: { ...QUIET_COUNTRY, whistle: 10 } });
    expect(byTheRock).toBeGreaterThan(2 * loonActivity(dusk));
    const noon: LayerInputs = { ...LOBBY_INPUTS, hour: 13, openWater: 1 };
    expect(loonActivity({ ...noon, fog: 1 })).toBeGreaterThan(5 * loonActivity(noon));
  });

  it('every call is quieter further off, and silent past its reach', () => {
    for (const cue of ['country_bell', 'country_wolves', 'country_raven', 'country_jay', 'country_gulls', 'country_beaver'] as const) {
      expect(callGain(cue, 20), cue).toBeGreaterThan(callGain(cue, 200));
      expect(callGain(cue, 5000), cue).toBe(0);
      expect(callGain(cue, Infinity), cue).toBe(0);
    }
    // The bell carries across a lake.
    expect(callGain('country_bell', 700)).toBeGreaterThan(0.1);
  });
});

describe('the engine plays them', () => {
  const at = (hour: number, country: Partial<CountryInputs>, more: Partial<LayerInputs> = {}): LayerInputs => ({
    ...LOBBY_INPUTS, hour, windSpeed: 0, roughness: 0, country: { ...QUIET_COUNTRY, ...country }, ...more,
  });

  it('rings the bell once as the clock passes seven near Bell Dock, and not from far away or through a sleep', async () => {
    const { context, engine } = await createRig();
    const started = (): number => engine.inspector.voicesStarted('country_bell');
    engine.inspector.applyLayerInputs(at(6.95, { bell: 200 }), 0.05);
    engine.inspector.applyLayerInputs(at(6.99, { bell: 200 }), 0.05);
    expect(started()).toBe(0);
    engine.inspector.applyLayerInputs(at(7.01, { bell: 200 }), 0.05);
    expect(started()).toBe(1);
    engine.inspector.applyLayerInputs(at(7.05, { bell: 200 }), 0.05);
    expect(started()).toBe(1);
    context.advance(30);
    // Far away: nothing at nine at night.
    engine.inspector.applyLayerInputs(at(20.99, { bell: 3000 }), 0.05);
    engine.inspector.applyLayerInputs(at(21.01, { bell: 3000 }), 0.05);
    expect(started()).toBe(1);
    // A sleep from 22:00 to 08:00 skips the morning bell.
    engine.inspector.applyLayerInputs(at(22, { bell: 20 }), 0.05);
    engine.inspector.applyLayerInputs(at(8, { bell: 20 }), 0.05);
    expect(started()).toBe(1);
    engine.dispose();
  });

  it('plays three clicks at dusk with the radio aboard and the canoe in reach, and not without the radio', async () => {
    const { context, engine } = await createRig();
    const started = (): number => engine.inspector.voicesStarted('country_clicks');
    engine.inspector.applyLayerInputs(at(19.7, { radio: false }), 0.05);
    engine.inspector.applyLayerInputs(at(19.8, { radio: false }), 0.05);
    expect(started()).toBe(0);
    context.advance(30);
    engine.inspector.applyLayerInputs(at(20.2, { radio: true }), 0.05);
    engine.inspector.applyLayerInputs(at(20.3, { radio: true }), 0.05);
    expect(started()).toBe(1);
    context.advance(30);
    // Ashore and away from the canoe, the set in its stern is out of earshot.
    engine.inspector.applyLayerInputs(at(20.7, { radio: true }, { nearCanoe: false, aboard: false, onFoot: true }), 0.05);
    engine.inspector.applyLayerInputs(at(20.8, { radio: true }, { nearCanoe: false, aboard: false, onFoot: true }), 0.05);
    expect(started()).toBe(1);
    engine.dispose();
  });

  it('at Trout Dam a quiet arrival is silent, and the common slap time sounds once', async () => {
    const { engine } = await createRig();
    const heard = () => engine.inspector.voicesStarted('country_beaver');
    const apply = (lodge: LayerInputs['lodge']) => engine.inspector.applyLayerInputs(at(19, { beaver: 10 }, { lodge }), .05);
    apply({});
    expect(heard()).toBe(0);
    apply({ slap: 1120, distance: 18 });
    apply({ slap: 1120, distance: 19 });
    expect(heard()).toBe(1);
    engine.dispose();
  });

  it('slaps a tail once as you come close to the lodge, then rests', async () => {
    const { context, engine } = await createRig();
    const started = (): number => engine.inspector.voicesStarted('country_beaver');
    engine.inspector.applyLayerInputs(at(13, { beaver: 60 }), 0.05);
    engine.inspector.applyLayerInputs(at(13, { beaver: 20 }), 0.05);
    expect(started()).toBe(1);
    context.advance(10);
    engine.inspector.applyLayerInputs(at(13, { beaver: 60 }), 0.05);
    engine.inspector.applyLayerInputs(at(13, { beaver: 20 }), 0.05);
    expect(started()).toBe(1);
    context.advance(100);
    engine.inspector.applyLayerInputs(at(13, { beaver: 60 }), 0.05);
    engine.inspector.applyLayerInputs(at(13, { beaver: 20 }), 0.05);
    expect(started()).toBe(2);
    engine.dispose();
  });

  it('schedules wolves on the ambience bus at night by Wolf Sand, and none by day', async () => {
    const { context, engine } = await createRig();
    const run = (inputs: LayerInputs, seconds: number): void => {
      for (let time = 0; time < seconds; time += 0.5) {
        engine.inspector.applyLayerInputs(inputs, 0.5);
        engine.inspector.tick(0.5);
        context.advance(0.5);
      }
    };
    run(at(13, { wolves: 0 }, { aboard: false, onFoot: true }), 240);
    expect(engine.inspector.voicesStarted('country_wolves')).toBe(0);
    run(at(23, { wolves: 0 }, { aboard: false, onFoot: true }), 240);
    expect(engine.inspector.voicesStarted('country_wolves')).toBeGreaterThanOrEqual(1);
    expect(engine.inspector.voicesStarted('country_wolves')).toBeLessThan(10);
    engine.dispose();
  });
});
