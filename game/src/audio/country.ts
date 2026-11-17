/**
 * The country heard by time and place (`scratch/portage/map/lore/BUILD.md`, section 10, "Sound by time and place";
 * `LORE.md`, section 6, "A country full of life").
 *
 * Nothing here comes from the animals on screen: every call is worked out from the world clock and where the
 * listener stands, so it needs no save, no wire and nothing from `look/`.
 *
 * | Sound | When | Where |
 * |---|---|---|
 * | Wren's bell | 07:00 and 21:00, a toll of seven | Heard from Bell Dock out to about a kilometre |
 * | Three clicks, a gap, three clicks | 19:45, 20:15, 20:45 | The radio aboard, at the canoe, until Tom is found or the fire is lit |
 * | Wolves | Night | Within about 600 m of Wolf Sand or Dad's Lean-To, never close |
 * | Raven | Day | Ashore and near land, more at camps |
 * | Whisky jack | Day | At camps |
 * | Gulls | Day; a burst of alarm when you step ashore among them | Gull Rock and Whistle Rock |
 * | Beaver's tail slap | Dusk and dawn, and once when you come close to the lodge | Trout Dam and Fogbound |
 * | Loon (in `layers.ts`) | Dusk and night on open water; at dusk beside Whistle Rock | |
 * | Crickets (in `layers.ts`) | After dark | At camps; faint elsewhere, none on bare rock |
 *
 * Each call is also a cue in `CUES`, so the sound lab can play it and the self-test can measure it. In the game the
 * calls go out on the ambience bus, at a level and brightness set by the distance.
 */
import { ISLANDS_BY_ID, spotPosition } from '../data/index.ts';
import type { IslandId, LandmarkKind } from '../data/index.ts';
import { hasAttachment } from '../sim/inventory.ts';
import { placeShoreGap } from '../sim/country.ts';
import type { GameState } from '../sim/index.ts';
import type { CueDefinition, CueRequest } from './cues.ts';
import { clamp, noteFrequency, smoothStep } from './graph.ts';
import { hullThump, waterSplash } from './instruments.ts';
import type { VoiceBuilder, VoicePool } from './voices.ts';

// --- Where -------------------------------------------------------------------------

/** The bell is Wren's, on its post at Bell Dock. */
export const BELL_PLACE: IslandId = 'steeple_rock';
/** "Heard from Wolf Sand and Dad's Lean-To. Never seen. A pack howl across the water." */
export const WOLF_PLACES: readonly IslandId[] = ['wolf_sand', 'dads_lean_to'];
/** Gull Rock, white with gulls, and Whistle Rock ("A loon ... Gulls. Nothing else."). */
export const GULL_PLACES: readonly IslandId[] = ['silo_twins', 'whistle_rock'];
/** Trout Dam's lodge, and Fogbound ("A beaver's slap"). Kettle Lake's coves have no place to stand on. */
export const BEAVER_PLACES: readonly IslandId[] = ['heron_marsh', 'fogbound'];
/** Where the clicks come from, and where a loon surfaces each dusk and calls. */
export const WHISTLE_PLACE: IslandId = 'whistle_rock';
/** Bare rock: no grass, so no crickets. Every other place is somebody's camp. */
export const BARE_ROCKS: readonly IslandId[] = ['silo_twins', 'whistle_rock', 'the_beacon'];

/** What the listener is near. Metres; `Infinity` when there is nothing of the kind. */
export interface CountryInputs {
  /** To Wren's bell post. */
  bell: number;
  /** To the nearer of Wolf Sand and Dad's Lean-To. */
  wolves: number;
  /** To the nearer gull rock. */
  gulls: number;
  /** To the nearer beaver lodge. */
  beaver: number;
  /** To Whistle Rock. */
  whistle: number;
  /** To the nearest camp's ground (0 on it). Bare rock is not a camp. */
  camp: number;
  /** The radio is aboard and Tom is still keying his: there are clicks to hear at dusk. */
  radio: boolean;
}

/** Far from everything, no radio: the lobby, the credits, and the lab's plain presets. */
export const QUIET_COUNTRY: CountryInputs = {
  bell: Infinity, wolves: Infinity, gulls: Infinity, beaver: Infinity, whistle: Infinity, camp: Infinity, radio: false,
};

/** Metres from a point to a place's ground (0 on it). */
function groundDistance(islandId: IslandId, x: number, z: number): number {
  return ISLANDS_BY_ID[islandId] ? Math.max(0, -placeShoreGap(islandId, x, z)) : Infinity;
}

/** Metres from a point to a landmark of a place, or to its ground when it has none of that kind. */
function landmarkDistance(islandId: IslandId, kind: LandmarkKind, x: number, z: number): number {
  const island = ISLANDS_BY_ID[islandId];
  if (!island) return Infinity;
  const marks = island.landmarks.filter((entry) => entry.kind === kind);
  if (marks.length === 0) return groundDistance(islandId, x, z);
  return Math.min(...marks.map((entry) => {
    const point = spotPosition(island, entry.spot);
    return Math.hypot(point.x - x, point.z - z);
  }));
}

const nearest = (islands: readonly IslandId[], measure: (islandId: IslandId) => number): number =>
  islands.reduce((best, islandId) => Math.min(best, measure(islandId)), Infinity);

/**
 * What the listener at (x, z) is near. Pure and cheap enough to run four times a second: twenty places, an ellipse
 * test each.
 */
export function countryAt(x: number, z: number, radio: boolean): CountryInputs {
  const camps = (Object.keys(ISLANDS_BY_ID) as IslandId[]).filter((islandId) => !BARE_ROCKS.includes(islandId));
  return {
    bell: landmarkDistance(BELL_PLACE, 'steeple', x, z),
    wolves: nearest(WOLF_PLACES, (islandId) => groundDistance(islandId, x, z)),
    gulls: nearest(GULL_PLACES, (islandId) => groundDistance(islandId, x, z)),
    beaver: nearest(BEAVER_PLACES, (islandId) => landmarkDistance(islandId, 'beaver_lodge', x, z)),
    whistle: groundDistance(WHISTLE_PLACE, x, z),
    camp: nearest(camps, (islandId) => groundDistance(islandId, x, z)),
    radio,
  };
}

/**
 * The radio still has clicks to give: it is aboard, Dad's fire is not lit, and Tom has not been found. `tom_found` is
 * the tom part's flag (wave 7); it is read by name so this file builds before that part is merged.
 */
export function radioHearsTom(state: GameState): boolean {
  const flags = state.flags as Readonly<Record<string, boolean | undefined>>;
  return hasAttachment(state, 'radio') && flags.beacon_lit !== true && flags.tom_found !== true;
}

// --- When --------------------------------------------------------------------------

/** Wren rings the bell morning and night. Game hours. */
export const BELL_HOURS: readonly number[] = [7, 21];
/** "Three whistles at dawn, three clicks at dusk." Three times through the dusk. */
export const CLICK_HOURS: readonly number[] = [19.75, 20.25, 20.75];
/** A step of the clock longer than this is a sleep or a load: what fell inside it was slept through. */
const LONGEST_HEARD_STEP = 0.5;

/** True when the clock passed `mark` going from `before` to `after` (hours, 0 to 24), in one ordinary step. */
export function clockPassed(before: number, after: number, mark: number): boolean {
  const step = after >= before ? after - before : after + 24 - before;
  if (step <= 0 || step > LONGEST_HEARD_STEP) return false;
  return after >= before ? before < mark && mark <= after : before < mark || mark <= after;
}

/** 0 by day to 1 at night (the same edges as the night sky). */
export function nightAt(hour: number): number {
  return hour >= 12 ? smoothStep(20.5, 22, hour) : 1 - smoothStep(4.5, 6, hour);
}

/** 1 through the evening and into the dark, 0 otherwise. */
export function duskAt(hour: number): number {
  return smoothStep(18.5, 19.5, hour) * (1 - smoothStep(21.5, 22.5, hour));
}

/** 1 around sunrise, 0 otherwise. */
export function dawnAt(hour: number): number {
  return smoothStep(4.5, 5.5, hour) * (1 - smoothStep(7.5, 9, hour));
}

/** 1 at `full` metres or closer, 0 at `none` or further, smooth between. */
export function closeness(distance: number, full: number, none: number): number {
  return Number.isFinite(distance) ? 1 - smoothStep(full, none, distance) : 0;
}

/** What the call rates follow. A slice of the layers' own inputs. */
export interface CallConditions {
  hour: number;
  rain: number;
  stormLevel: number;
  fog: number;
  openWater: number;
  onFoot: boolean;
  country: CountryInputs;
}

/** Wind and rain still the birds; a storm stops everything. */
const calm = (conditions: CallConditions): number =>
  (1 - 0.7 * conditions.rain) * (1 - conditions.stormLevel);

/** Calls a minute, each family. Pure, so the tests can check who calls where and when. */
export function callRates(conditions: CallConditions): Record<'wolves' | 'raven' | 'jay' | 'gulls' | 'beaver', number> {
  const { country } = conditions;
  const day = 1 - nightAt(conditions.hour);
  const ashore = conditions.onFoot ? 1 : 1 - conditions.openWater;
  const atCamp = closeness(country.camp, 10, 120);
  // Gulls scream when you land among them.
  const amongGulls = conditions.onFoot && country.gulls < 25 ? 6 : 1;
  return {
    wolves: 0.8 * nightAt(conditions.hour) * closeness(country.wolves, 150, 650) * (1 - conditions.stormLevel)
      * (1 - 0.5 * conditions.rain),
    raven: 0.9 * day * calm(conditions) * ashore * (0.35 + 0.65 * atCamp),
    jay: 1.4 * day * calm(conditions) * atCamp,
    gulls: 2.5 * day * calm(conditions) * closeness(country.gulls, 40, 380) * amongGulls,
    beaver: 1.2 * Math.max(duskAt(conditions.hour), dawnAt(conditions.hour), 0.12)
      * closeness(country.beaver, 40, 220) * (1 - conditions.stormLevel),
  };
}

/** How loud a call is at a distance, 0 to 1: the near level falls away as `reference / (reference + distance)`. */
export function carry(distance: number, reference: number, silentFrom: number): number {
  if (!Number.isFinite(distance)) return 0;
  const metres = Math.max(0, distance);
  return (reference / (reference + metres)) * (1 - smoothStep(silentFrom * 0.8, silentFrom, metres));
}

/** 1 for a close call, falling toward 0.25 far off: the far one loses its top. */
export const brightnessAt = (distance: number): number => 1 - 0.75 * smoothStep(60, 900, distance);

/** How far each call carries: its reference distance and where it goes silent. Metres. */
export const CALL_CARRY = {
  bell: { reference: 160, silentFrom: 1100 },
  wolves: { reference: 400, silentFrom: 900 },
  raven: { reference: 60, silentFrom: 400 },
  jay: { reference: 25, silentFrom: 200 },
  gulls: { reference: 80, silentFrom: 500 },
  beaver: { reference: 40, silentFrom: 300 },
} as const;

// --- The calls ---------------------------------------------------------------------

export type CountryCueName =
  | 'country_bell' | 'country_clicks' | 'country_wolves' | 'country_raven' | 'country_jay' | 'country_gulls'
  | 'country_beaver';

const pitch = (midi: number): number => noteFrequency(midi);
const far = (request: CueRequest): number => brightnessAt(request.distance ?? 0);

/**
 * One stroke of a brass bell tuned to D: hum D4, strike D5, a major-third tierce on F sharp, the quint on A and the
 * nominal D6, so it never leaves the music's five notes. Each partial has a twin a hair off, so it beats as a real
 * bell does.
 */
function bellStroke(voice: VoiceBuilder, at: number, gain: number, bright: number): void {
  const partials = [
    { note: 62, level: 0.5, decay: 6 },
    { note: 74, level: 0.8, decay: 4.2 },
    { note: 78, level: 0.45 * bright, decay: 2.8 },
    { note: 81, level: 0.3 * bright, decay: 2.2 },
    { note: 86, level: 0.28 * bright, decay: 1.6 },
    { note: 90, level: 0.12 * bright, decay: 0.9 },
  ];
  for (const { note, level, decay } of partials) {
    const frequency = pitch(note);
    voice.tone({ at, frequency, gain: gain * level * 0.6, attack: 0.004, decay });
    voice.tone({ at, frequency: frequency * 1.0016, gain: gain * level * 0.4, attack: 0.004, decay: decay * 0.8 });
  }
  // The clapper on brass.
  voice.noise({
    at, gain: gain * 0.25 * bright, attack: 0.0005, decay: 0.03,
    filter: { type: 'bandpass', frequency: 2600, quality: 1.4 },
  });
}

/**
 * Three clicks of a hand radio keyed far off, a gap, three clicks: each a breath of carrier opening the receiver's
 * hiss and closing it. The set's own hiss sits under it.
 */
function clickTriplet(voice: VoiceBuilder, at: number, gain: number): void {
  for (let index = 0; index < 3; index += 1) {
    const start = at + index * 0.3 + voice.random() * 0.03;
    voice.noise({
      at: start, gain: gain * 0.5, attack: 0.002, hold: 0.06, decay: 0.05,
      filter: { type: 'bandpass', frequency: 1900, quality: 0.8 },
      secondFilter: { type: 'lowpass', frequency: 3600 },
    });
    voice.noise({
      at: start, gain: gain * 0.6, attack: 0.0005, decay: 0.006,
      filter: { type: 'bandpass', frequency: 2800, quality: 1.5 },
    });
    voice.noise({
      at: start + 0.11, gain: gain * 0.35, attack: 0.0005, decay: 0.006,
      filter: { type: 'bandpass', frequency: 2400, quality: 1.5 },
    });
  }
}

/** One wolf's howl: a rise, a long held note that wavers, and a fall. Two soft partials, darkened by the distance. */
function howl(voice: VoiceBuilder, at: number, base: number, seconds: number, gain: number, bright: number, pan: number): void {
  const contour = [
    { time: 0.5, frequency: base },
    { time: 0.6 * seconds, frequency: base * 1.04 },
    { time: seconds, frequency: base * 0.72 },
  ];
  for (const [harmonic, level] of [[1, 1], [2, 0.14 * bright]] as const) {
    voice.tone({
      at, frequency: base * 0.78 * harmonic, gain: gain * level, attack: 0.45, hold: seconds - 1.2, decay: 1.1, pan,
      contour: contour.map((point) => ({ time: point.time, frequency: point.frequency * harmonic })),
      vibrato: { rate: 4.2 + voice.random(), depth: base * 0.008 * harmonic, delay: 0.7 },
      filter: { type: 'lowpass', frequency: 900 + 1100 * bright },
    });
  }
}

/** A raven's croak: a low hoarse "kraa", rough with a fast flutter, never shrill. */
function croak(voice: VoiceBuilder, at: number, gain: number, bright: number): void {
  const base = 340 + voice.random() * 60;
  voice.tone({
    at, type: 'sawtooth', frequency: base, glideTo: base * 0.86, gain: gain * 0.5, attack: 0.02, hold: 0.12, decay: 0.16,
    filter: { type: 'bandpass', frequency: 900 + 500 * bright, quality: 1.6 },
    vibrato: { rate: 34, depth: 18 },
  });
  voice.noise({
    at, gain: gain * 0.2, attack: 0.02, hold: 0.1, decay: 0.12,
    filter: { type: 'bandpass', frequency: 1300, quality: 2 },
  });
}

/** A raven's hollow knock, the "tok" between croaks. */
function ravenKnock(voice: VoiceBuilder, at: number, gain: number): void {
  const frequency = 820 + voice.random() * 120;
  voice.tone({ at, frequency, glideTo: frequency * 0.8, glideSeconds: 0.03, gain: gain * 0.45, attack: 0.002, decay: 0.07 });
  voice.tone({ at, frequency: frequency * 2.1, gain: gain * 0.1, attack: 0.002, decay: 0.03 });
}

/** A herring gull's note: a quick climb and a long fall, nasal, a few partials. */
function gullNote(voice: VoiceBuilder, at: number, base: number, length: number, gain: number, bright: number, pan: number): void {
  const contour = [
    { time: 0.05, frequency: base * 1.35 },
    { time: length, frequency: base * 0.9 },
  ];
  for (const [harmonic, level] of [[1, 1], [2, 0.35 * bright], [3, 0.12 * bright]] as const) {
    voice.tone({
      at, type: 'triangle', frequency: base * harmonic, gain: gain * level, attack: 0.015, hold: length * 0.4,
      decay: length * 0.6, pan,
      contour: contour.map((point) => ({ time: point.time, frequency: point.frequency * harmonic })),
      filter: { type: 'lowpass', frequency: 2200 + 2000 * bright },
    });
  }
}

export const COUNTRY_CUES: Record<CountryCueName, CueDefinition> = {
  // Wren's toll: seven strokes, swinging, the odd ones a little stronger.
  country_bell: {
    priority: 3, minimumInterval: 20, reverb: 0.55, gain: 0.42,
    play(voice, request) {
      const bright = far(request);
      for (let stroke = 0; stroke < 7; stroke += 1) {
        const at = stroke * 1.75 + voice.random() * 0.08;
        bellStroke(voice, at, (stroke % 2 === 0 ? 0.2 : 0.16) * (0.95 + voice.random() * 0.1), bright);
      }
    },
  },
  // Three clicks, a gap, three clicks, over the set's hiss. Tink: "three clicks on my set, a gap, three clicks."
  country_clicks: {
    priority: 3, minimumInterval: 10, reverb: 0.05, gain: 2.5,
    play(voice) {
      voice.noise({
        gain: 0.035, attack: 0.25, hold: 3.4, decay: 0.5,
        filter: { type: 'bandpass', frequency: 2000, quality: 0.6 },
        secondFilter: { type: 'lowpass', frequency: 4500 },
      });
      clickTriplet(voice, 0.4, 0.22);
      clickTriplet(voice, 2.4, 0.22);
    },
  },
  // A pack across the water: three to five voices joining, one high and broken.
  country_wolves: {
    priority: 2, minimumInterval: 25, reverb: 0.85, gain: 0.15,
    play(voice, request) {
      const bright = far(request);
      const voices = 3 + Math.floor(voice.random() * 3);
      for (let index = 0; index < voices; index += 1) {
        const base = 380 + voice.random() * 180 + (index === voices - 1 ? 160 : 0);
        const seconds = 2.6 + voice.random() * 2.2;
        const at = index === 0 ? 0 : 0.8 + voice.random() * 3.2;
        howl(voice, at, base, seconds, 0.2 - index * 0.02, bright, (voice.random() * 2 - 1) * 0.5);
      }
    },
  },
  // Two or three croaks, sometimes a knock between.
  country_raven: {
    priority: 1, minimumInterval: 4, reverb: 0.5, gain: 0.5,
    play(voice, request) {
      const bright = far(request);
      const croaks = 2 + Math.floor(voice.random() * 2);
      let at = 0;
      for (let index = 0; index < croaks; index += 1) {
        croak(voice, at, 0.45, bright);
        at += 0.42 + voice.random() * 0.2;
        if (voice.random() < 0.35) {
          ravenKnock(voice, at, 0.4);
          at += 0.25;
        }
      }
    },
  },
  // The whisky jack: a soft whistled "whee-oo", sometimes answered by a quiet chatter.
  country_jay: {
    priority: 1, minimumInterval: 3, reverb: 0.35, gain: 0.17,
    play(voice, request) {
      const bright = far(request);
      const high = 2500 + voice.random() * 250;
      voice.tone({
        frequency: high, gain: 0.35, attack: 0.04, hold: 0.08, decay: 0.28,
        contour: [{ time: 0.12, frequency: high * 1.04 }, { time: 0.4, frequency: high * 0.72 }],
      });
      voice.tone({ frequency: high * 2, gain: 0.04 * bright, attack: 0.04, hold: 0.06, decay: 0.15 });
      if (voice.random() < 0.5) {
        for (let index = 0; index < 4; index += 1) {
          const frequency = 3000 + voice.random() * 500;
          voice.tone({
            at: 0.65 + index * 0.08, frequency, glideTo: frequency * 0.9, gain: 0.12, attack: 0.004, decay: 0.05,
          });
        }
      }
    },
  },
  // Herring gulls: a long call of falling notes, then a few laughing ones, from one to three birds.
  country_gulls: {
    priority: 1, minimumInterval: 2, reverb: 0.45, gain: 0.18,
    play(voice, request) {
      const bright = far(request);
      const birds = 1 + Math.floor(voice.random() * 3);
      for (let bird = 0; bird < birds; bird += 1) {
        const base = 820 + voice.random() * 260;
        const pan = (voice.random() * 2 - 1) * 0.6;
        let at = bird * (0.3 + voice.random() * 0.7);
        gullNote(voice, at, base * 1.1, 0.55, 0.22, bright, pan);
        at += 0.65;
        const laughs = 3 + Math.floor(voice.random() * 4);
        for (let index = 0; index < laughs; index += 1) {
          gullNote(voice, at, base * (1 - index * 0.025), 0.17, 0.17, bright, pan);
          at += 0.2 + voice.random() * 0.03;
        }
      }
    },
  },
  // A beaver's tail on flat water: the smack, the plunge, and the smack again off the far shore.
  country_beaver: {
    priority: 2, minimumInterval: 6, reverb: 0.6, gain: 0.6,
    play(voice, request) {
      const bright = far(request);
      voice.noise({
        gain: 0.45, attack: 0.0005, decay: 0.07,
        filter: { type: 'bandpass', frequency: 900 + 700 * bright, quality: 0.9 },
      });
      hullThump(voice, { frequency: 92, gain: 0.32, decay: 0.16 });
      waterSplash(voice, { at: 0.04, gain: 0.22, size: 0.45 });
      voice.noise({
        at: 0.38, gain: 0.08, attack: 0.002, decay: 0.09,
        filter: { type: 'bandpass', frequency: 700, quality: 0.9 },
      });
    },
  },
};

/** A level the lab and the tests can hold each call to: `clamp` keeps a strange distance from making it loud. */
export function callGain(cue: CountryCueName, distance: number): number {
  const key = {
    country_bell: 'bell', country_clicks: null, country_wolves: 'wolves', country_raven: 'raven', country_jay: 'jay',
    country_gulls: 'gulls', country_beaver: 'beaver',
  }[cue];
  if (key === null) return 1;
  const { reference, silentFrom } = CALL_CARRY[key as keyof typeof CALL_CARRY];
  return clamp(carry(distance, reference, silentFrom), 0, 1);
}

// --- Playing them ------------------------------------------------------------------

/** What the country follows each frame: the call conditions, and whether the radio aboard is in earshot. */
export interface CountryFrame extends CallConditions {
  nearCanoe: boolean;
}

export interface CountrySounds {
  /** Follow the clock and the place: ring what the clock just passed, slap when the lodge comes close. */
  update(frame: CountryFrame): void;
  /** Schedule every call due within `lookahead` seconds. */
  schedule(lookahead: number): void;
}

/** A tail slap as you come this close to a lodge, then not again for a while. Metres, seconds. */
export const BEAVER_ALARM_METRES = 25;
const BEAVER_ALARM_REST = 90;
/** Wolves are never close: a pack heard from the place itself still sings from across the water. */
const WOLVES_NEAREST_METRES = 300;

type CallFamily = 'wolves' | 'raven' | 'jay' | 'gulls' | 'beaver';

const FAMILY_CUE: Record<CallFamily, CountryCueName> = {
  wolves: 'country_wolves', raven: 'country_raven', jay: 'country_jay', gulls: 'country_gulls', beaver: 'country_beaver',
};

/** How far the listener is from the family's place, for its level. */
const familyDistance = (family: CallFamily, country: CountryInputs): number => {
  switch (family) {
    case 'wolves': return Math.max(country.wolves, WOLVES_NEAREST_METRES);
    case 'gulls': return country.gulls;
    case 'beaver': return country.beaver;
    // The raven and the jay are wherever the listener is: a little way off in the trees.
    case 'raven': return 50 + 60 * Math.min(1, country.camp / 120);
    case 'jay': return 12 + country.camp;
  }
};

export function createCountrySounds(
  graph: { now(): number; random(): number }, pool: VoicePool,
): CountrySounds {
  let frame: CountryFrame | null = null;
  let previousHour: number | null = null;
  let lodgeWasNear = false;
  let lastAlarmAt = -Infinity;
  const clocks: Record<CallFamily, { next: number; rate: number }> = {
    wolves: { next: 0, rate: 0 }, raven: { next: 0, rate: 0 }, jay: { next: 0, rate: 0 }, gulls: { next: 0, rate: 0 },
    beaver: { next: 0, rate: 0 },
  };
  const between = (low: number, high: number): number => low + graph.random() * (high - low);

  const call = (cue: CountryCueName, distance: number, delay: number, bus: 'ambience' | 'effects' = 'ambience'): void => {
    const definition = COUNTRY_CUES[cue];
    // The distance, times the call's own trim (the trim is what the lab plays it at, close to).
    const gain = callGain(cue, distance) * (definition.gain ?? 1);
    if (callGain(cue, distance) <= 0.001) return;
    const voice = pool.open({
      bus, label: cue, priority: definition.priority, delay, gain, reverb: definition.reverb,
      pan: bus === 'effects' ? 0.3 : (graph.random() * 2 - 1) * 0.7,
    });
    if (voice) definition.play(voice, { cue, distance });
  };

  return {
    update(next: CountryFrame): void {
      frame = next;
      const hour = next.hour;
      if (previousHour !== null) {
        if (BELL_HOURS.some((mark) => clockPassed(previousHour as number, hour, mark))) {
          call('country_bell', next.country.bell, 0);
        }
        if (next.country.radio && next.nearCanoe && next.stormLevel < 0.9
          && CLICK_HOURS.some((mark) => clockPassed(previousHour as number, hour, mark))) {
          // The radio sits in the stern: it is heard at the canoe, louder the nearer the rock the clicks come from.
          const signal = (0.45 + 0.55 * closeness(next.country.whistle, 150, 3000)) * (COUNTRY_CUES.country_clicks.gain ?? 1);
          const voice = pool.open({ bus: 'effects', label: 'country_clicks', priority: 3, gain: signal, reverb: 0.05, pan: 0.3 });
          if (voice) COUNTRY_CUES.country_clicks.play(voice, { cue: 'country_clicks', distance: next.country.whistle });
        }
      }
      previousHour = hour;
      const lodgeNear = next.country.beaver < BEAVER_ALARM_METRES;
      const now = graph.now();
      if (lodgeNear && !lodgeWasNear && now - lastAlarmAt > BEAVER_ALARM_REST && next.stormLevel < 0.9) {
        lastAlarmAt = now;
        call('country_beaver', next.country.beaver, between(0.3, 0.9));
      }
      lodgeWasNear = lodgeNear;
    },

    schedule(lookahead: number): void {
      if (!frame) return;
      const rates = callRates(frame);
      const now = graph.now();
      for (const family of Object.keys(clocks) as CallFamily[]) {
        const clock = clocks[family];
        const rate = rates[family];
        if (rate < 0.02) {
          clock.next = 0;
          clock.rate = 0;
          continue;
        }
        // A sudden rise (stepping ashore among the gulls) plans afresh instead of waiting out the old gap.
        if (clock.next === 0 || clock.next < now - 1 || rate > 2 * clock.rate) {
          clock.next = now + between(0.15, 1) * (60 / rate);
        }
        clock.rate = rate;
        for (let fired = 0; fired < 4 && clock.next < now + lookahead; fired += 1) {
          call(FAMILY_CUE[family], familyDistance(family, frame.country), Math.max(0, clock.next - now));
          clock.next += Math.max(1, between(0.6, 1.4) * (60 / rate));
        }
      }
    },
  };
}
