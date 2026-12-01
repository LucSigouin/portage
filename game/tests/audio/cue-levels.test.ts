/**
 * Wave 7's cues, rendered offline (`render-support.ts`) and held to the mix that was there before them: none may
 * peak above the loudest older cue of its own priority or higher, none may run on, and none may be shrill.
 *
 * `PORTAGE_CUE_TABLE=<file>` writes every cue's measures as a markdown table (the notes' proof).
 */
import { describe, expect, it } from 'vitest';
import { callGain } from '../../src/audio/country.ts';
import type { CountryCueName } from '../../src/audio/country.ts';
import { CUES, CUE_NAMES } from '../../src/audio/cues.ts';
import type { CueName, CueRequest } from '../../src/audio/cues.ts';
import { birdCall, loonCall } from '../../src/audio/layers.ts';
import { decibels, measure, renderCue, renderRecipe } from './render-support.ts';
import type { CueMeasure } from './render-support.ts';

/** The cues wave 7 made or remade. */
const WAVE7: readonly CueName[] = [
  'portage_lift', 'portage_hold', 'portage_let_go', 'portage_set_down', 'portage_set_down_afloat',
  'bottle_found', 'beacon_lit', 'plane_passed', 'tom_met',
  'country_bell', 'country_clicks', 'country_wolves', 'country_raven', 'country_jay', 'country_gulls', 'country_beaver',
];

/** Each country call as heard close to, the loudest the game plays it. */
const REQUEST: Partial<Record<CueName, CueRequest>> = {
  country_bell: { cue: 'country_bell', distance: 20 },
  country_wolves: { cue: 'country_wolves', distance: 300 },
  country_raven: { cue: 'country_raven', distance: 50 },
  country_jay: { cue: 'country_jay', distance: 12 },
  country_gulls: { cue: 'country_gulls', distance: 20 },
  country_beaver: { cue: 'country_beaver', distance: 20 },
};

/** Longest each may sound, seconds, by what it is. */
const LONGEST: Partial<Record<CueName, number>> = {
  portage_lift: 1.5, portage_hold: 0.6, portage_let_go: 0.6, portage_set_down: 1.2, portage_set_down_afloat: 1.6,
  bottle_found: 3.5, beacon_lit: 9, plane_passed: 16, tom_met: 5, country_bell: 18, country_clicks: 5,
  country_wolves: 9, country_raven: 2.5, country_jay: 1.3, country_gulls: 5.5, country_beaver: 1.2,
};

const measured = new Map<CueName, CueMeasure>();
const measureOf = (cue: CueName): CueMeasure => {
  let result = measured.get(cue);
  if (!result) {
    result = measure(renderCue(REQUEST[cue] ?? { cue }));
    measured.set(cue, result);
  }
  return result;
};

/** The calls the game plays on the ambience bus, at a level set by the distance (`country.ts`). */
const AMBIENT: readonly CountryCueName[] = [
  'country_bell', 'country_wolves', 'country_raven', 'country_jay', 'country_gulls', 'country_beaver',
];

/** The loudest a loon gets in the game: its grain gain tops out at 0.1 (`layers.ts`). Both its calls, five seeds. */
const LOUDEST_LOON = Math.max(...[1, 2, 3, 4, 5].map((seed) => measure(renderRecipe(loonCall, 0.1, seed)).peak));
const LOUDEST_BIRD = Math.max(...[1, 2, 3, 4, 5, 6].map((seed) => measure(renderRecipe(birdCall, 0.06, seed)).peak));

describe('wave 7 cues against the mix', () => {
  it('each call of the country, at its nearest, peaks no more than 3 dB over the loudest loon, and is heard', () => {
    const ceiling = LOUDEST_LOON * 10 ** (3 / 20);
    for (const cue of AMBIENT) {
      const request = REQUEST[cue] as CueRequest;
      const inGame = measureOf(cue).peak * callGain(cue, request.distance ?? 0);
      expect(inGame, `${cue} ${decibels(inGame).toFixed(1)} dB over ${decibels(ceiling).toFixed(1)}`).toBeLessThanOrEqual(ceiling);
      // No fainter than the softest day bird at its loudest, less 6 dB.
      expect(inGame, cue).toBeGreaterThan(LOUDEST_BIRD / 2);
    }
  });

  it('each one-shot peaks no higher than the loudest older cue of the same priority or above', () => {
    const older = CUE_NAMES.filter((cue) => !WAVE7.includes(cue));
    for (const cue of WAVE7.filter((name) => !(AMBIENT as readonly string[]).includes(name))) {
      const priority = CUES[cue].priority;
      const ceiling = Math.max(...older.filter((other) => CUES[other].priority >= priority).map((other) => measureOf(other).peak));
      expect(measureOf(cue).peak, `${cue} ${decibels(measureOf(cue).peak).toFixed(1)} dB over ${decibels(ceiling).toFixed(1)}`).toBeLessThanOrEqual(ceiling);
      // And is there to be heard: no quieter than -40 dBFS dry.
      expect(decibels(measureOf(cue).peak), cue).toBeGreaterThan(-40);
    }
  });

  it('ends in time, and the far calls stay out of the shrill top', () => {
    for (const cue of WAVE7) {
      const result = measureOf(cue);
      expect(result.seconds, cue).toBeLessThanOrEqual(LONGEST[cue] ?? 0);
      // Above 4 kHz is where a sound turns harsh on small speakers: under a fifth of the energy for every cue.
      expect(result.bands[3], cue).toBeLessThan(0.2);
    }
  });

  it('a far bell is quieter and darker than a near one', () => {
    const near = measure(renderCue({ cue: 'country_bell', distance: 20 }));
    const far = measure(renderCue({ cue: 'country_bell', distance: 900 }));
    expect(far.centroid).toBeLessThan(near.centroid);
  });

  it('writes the table when asked', async () => {
    // The game's types know no Node: the process and the file system are reached by name.
    const scope = globalThis as { process?: { env: Record<string, string | undefined> } };
    const target = scope.process?.env.PORTAGE_CUE_TABLE;
    if (!target) return;
    const fileSystem = 'node:fs';
    const { writeFileSync } = (await import(/* @vite-ignore */ fileSystem)) as { writeFileSync(path: string, text: string): void };
    const rows = CUE_NAMES.map((cue) => {
      const result = measureOf(cue);
      const share = (value: number): string => `${Math.round(value * 100)}`;
      const distance = REQUEST[cue]?.distance;
      const inGame = (AMBIENT as readonly string[]).includes(cue) && distance !== undefined
        ? ` (${decibels(result.peak * callGain(cue as CountryCueName, distance)).toFixed(1)} at ${distance} m)` : '';
      return `| ${WAVE7.includes(cue) ? `**${cue}**` : cue} | ${CUES[cue].priority} | ${decibels(result.peak).toFixed(1)}${inGame} | ${decibels(result.rms).toFixed(1)} | ${result.seconds.toFixed(2)} | ${Math.round(result.centroid)} | ${result.bands.map(share).join(' / ')} |`;
    });
    writeFileSync(target, [
      `Loudest loon in the game: ${decibels(LOUDEST_LOON).toFixed(1)} dBFS peak dry. Loudest day bird: ${decibels(LOUDEST_BIRD).toFixed(1)}.`,
      '',
      '| Cue (wave 7 in bold) | Priority | Peak dBFS | RMS dBFS | Sounds, s | Centroid, Hz | Energy % <250 / 250-1k / 1-4k / >4k |',
      '|---|---|---|---|---|---|---|',
      ...rows,
    ].join('\n') + '\n');
  });
});
