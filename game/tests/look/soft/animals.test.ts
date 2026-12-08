/**
 * The animals as their Blender models (`look/soft/animals.ts`): every state the game's habits reach is shown by a clip
 * the shipped model has (its own, or a held one named in `HELD_ANIMAL_CLIPS`), each model is set at its coded size,
 * swimmers sit on their waterline, and the clip-carried states are drawn level.
 */
import { describe, expect, it } from 'vitest';
import { TUNING } from '../../../src/data/index.ts';
import { createGame, terrainHeight } from '../../../src/sim/index.ts';
import { animalMesh } from '../../../src/look/animals/index.ts';
import { MODEL_NAMES, populate } from '../../../src/look/animals/habits.ts';
import { act } from '../../../src/look/animals/rig.ts';
import type { Act } from '../../../src/look/animals/rig.ts';
import { ANIMAL_CLIPS, HELD_ANIMAL_CLIPS, KEEP_CODED, TILT_IN_CLIP, animalScale, animalState, clipOf, waterDrop } from '../../../src/look/soft/animals.ts';
import type { AnimalState, Size3 } from '../../../src/look/soft/animals.ts';

const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: URL, encoding: 'utf8'): string };
interface Row { id: string; clips: string[]; sizeMetres: number[]; water?: { waterline: number } }
const shipped = JSON.parse(readFileSync(new URL('../../../public/soft/models.json', import.meta.url), 'utf8')) as Row[];
const rowOf = (name: string): Row | undefined => shipped.find((row) => row.id === `animal/${name}`);
const with_ = (fields: Partial<Act>): Act => ({ ...act(), ...fields });
const land = { afloat: false, fleeing: false };

function codedSize(name: string): { size: Size3; minY: number } {
  const { mesh, dispose } = animalMesh(name as never, 'rest');
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox!;
  dispose();
  return { size: [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z], minY: box.min.y };
}

describe('the animals as their models', () => {
  it('ships a model for every kind and sign, and every clip the table names is in its model', () => {
    for (const name of MODEL_NAMES) expect(rowOf(name), name).toBeTruthy();
    for (const [model, states] of Object.entries({ ...ANIMAL_CLIPS })) {
      const clips = rowOf(model)!.clips;
      for (const clip of Object.values(states)) expect(clips, `${model}: ${clip}`).toContain(clip);
      for (const clip of Object.values(HELD_ANIMAL_CLIPS[model] ?? {})) expect(clips, `${model} held: ${clip}`).toContain(clip);
    }
  });

  it('reads what the animal does from its act', () => {
    const cases: [string, Partial<Act>, { afloat: boolean; fleeing: boolean }, AnimalState][] = [
      ['loon', { gait: 0.6 }, land, 'swimming'],
      ['loon', { gait: 0.6, feed: 0.4 }, land, 'diving'],
      ['loon', { gait: 0.6, lift: 0.5 }, land, 'stretching'],
      ['heron', { fly: 1, flap: 0 }, land, 'flying'],
      ['heron', { feed: 1 }, land, 'feeding'],
      ['heron', { gait: 1 }, { afloat: true, fleeing: false }, 'wading'],
      ['moose', { gait: 1 }, land, 'walking'],
      ['moose', { gait: 1 }, { afloat: true, fleeing: false }, 'wading'],
      ['moose', { gait: 1 }, { afloat: false, fleeing: true }, 'fleeing'],
      ['moose', { lift: 1 }, land, 'alert'],
      ['moose', { feed: 1 }, land, 'feeding'],
      ['otter', { extra: 1 }, land, 'resting'],
      ['otter', { gait: 1 }, { afloat: true, fleeing: false }, 'swimming'],
      ['beaver', { gait: 0.3, feed: 0.5 }, { afloat: true, fleeing: false }, 'slapping'],
      ['beaver', { gait: 1, extra: 1 }, { afloat: true, fleeing: false }, 'towing'],
      ['gull', { fly: 1, flap: 0 }, land, 'gliding'],
      ['gull', { fly: 1, flap: 1 }, land, 'flying'],
      ['gullYoung', { feed: 0.8 }, land, 'begging'],
      ['jay', { feed: 1 }, land, 'feeding'],
      ['raven', { extra: 0.8 }, land, 'calling'],
      ['raven', { gait: 1 }, land, 'walking'],
    ];
    for (const [model, fields, context, state] of cases) expect(animalState(model, with_(fields), context), `${model} ${JSON.stringify(fields)}`).toBe(state);
  });

  it('shows every state the habits reach over a day by a clip of its model, held states only as listed', () => {
    const state = createGame(7);
    const habits = populate();
    const reached = new Map<string, { clip: string | null; held: boolean }>();
    const day = 2 * TUNING.time.daySeconds;
    for (let seconds = 0; seconds < TUNING.time.daySeconds; seconds += TUNING.time.hourSeconds / 6) {
      const time = day + seconds;
      const hour = seconds / TUNING.time.hourSeconds;
      for (const habit of habits) {
        if (!habit.update({ time, hour, state, people: [] })) continue;
        const afloat = terrainHeight(habit.at.x, habit.at.z) < -0.3;
        const animalStateNow = animalState(habit.model, habit.act, { afloat, fleeing: false });
        const row = rowOf(habit.model)!;
        reached.set(`${habit.model}:${animalStateNow}`, clipOf(habit.model, animalStateNow, row.clips));
      }
    }
    expect(reached.size).toBeGreaterThan(15);
    for (const [key, { clip, held }] of reached) {
      const [model, animalStateNow] = key.split(':');
      const row = rowOf(model)!;
      if (row.clips.length === 0) {
        expect(clip, key).toBeNull();
        continue;
      }
      expect(row.clips, key).toContain(clip);
      // A held clip is one named for that state, never a silent fall back to idle.
      if (held) expect(HELD_ANIMAL_CLIPS[model]?.[animalStateNow as AnimalState], key).toBe(clip);
    }
  });

  it('sets each model at its coded size, and swimmers on their waterline', () => {
    for (const name of MODEL_NAMES) {
      if (name in KEEP_CODED) continue;
      const row = rowOf(name)!;
      const coded = codedSize(name);
      const made = row.sizeMetres as unknown as Size3;
      const scale = animalScale(coded.size, made);
      // The makers kept within 20% of today's: the scale takes the rest out.
      expect(scale, name).toBeGreaterThan(0.8);
      expect(scale, name).toBeLessThan(1.25);
      const flat = coded.size[1] < 0.06;
      const side = flat ? 0 : 1;
      const drawn = Math.hypot(made[2] * scale, made[side] * scale);
      expect(drawn / Math.hypot(coded.size[2], coded.size[side]), name).toBeCloseTo(1, 5);
      const drop = waterDrop(coded.minY, row.water?.waterline ?? null, scale);
      if (name === 'loon' || name === 'loonChick' || name === 'beaver') expect(drop, name).toBeCloseTo(row.water!.waterline * scale, 6);
      else expect(drop, name).toBe(0);
    }
  });

  it('draws the clip-carried states level and keeps whiteRock coded', () => {
    expect([...TILT_IN_CLIP].sort()).toEqual(['diving', 'resting', 'slapping', 'stretching']);
    expect(Object.keys(KEEP_CODED)).toEqual(['whiteRock']);
    expect(clipOf('loonNest', 'standing', [])).toEqual({ clip: null, held: false });
    expect(clipOf('loonChick', 'diving', ['idle', 'swim'])).toEqual({ clip: 'swim', held: true });
  });
});
