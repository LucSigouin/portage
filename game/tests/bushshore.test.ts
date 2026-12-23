/**
 * Where the merge of the bush rule (map-s4rules) and beaching anywhere (map-s5) meet: a canoe grounds on any shore,
 * and at each lake divide and place divide the thick bush comes down to the water, where nobody steps out by design.
 * So on every shore of every main lake, a player beached there either steps out onto ground a walker may stand on,
 * or is told why not (the prompt says the bush, and names no key) and can paddle off again.
 */
import { describe, expect, it } from 'vitest';
import { COUNTRY } from '../src/data/country.ts';
import { buildHudModel } from '../src/client/viewmodels/index.ts';
import { createDefaultSettings } from '../src/settings/index.ts';
import { walkable } from '../src/sim/country.ts';
import { dispatch } from '../src/sim/index.ts';
import { hullGrounding } from '../src/sim/world.ts';
import { afloatIn } from './mainland-support.ts';
import { build, floatCanoeAt, newGame, run } from './support.ts';

const HEADINGS = 16;
const MAIN_LAKES = COUNTRY.waters.filter((water) => water.kind === 'main').map((water) => water.id);

interface Tally { out: number; told: number; neither: string[] }

/** A canoe as a player has it: the first hull, bare, or the last hull with everything on it (the fog lake asks the lantern and the radio). */
type Kit = 'bare' | 'full';

function beachEverywhereOn(waterId: string, kit: Kit): Tally {
  const hullTier = kit === 'full' ? 3 : 0;
  const settings = createDefaultSettings();
  const from = afloatIn(waterId);
  const tally: Tally = { out: 0, told: 0, neither: [] };
  for (let step = 0; step < HEADINGS; step += 1) {
    const heading = (step / HEADINGS) * 2 * Math.PI;
    const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
    let ground: { x: number; z: number } | null = null;
    for (let out = 0; out < 1500 && !ground; out += 0.25) {
      if (hullGrounding(from.x + sin * out, from.z - cos * out, heading, hullTier) > 0) ground = { x: from.x + sin * out, z: from.z - cos * out };
    }
    if (!ground) continue;
    const state = newGame();
    state.weather.secondsRemaining = 99999;
    state.canoe.hullTier = hullTier;
    if (kit === 'full') build(state, 'outrigger_port', 'outrigger_starboard', 'mast_sail', 'rudder', 'radio', 'lantern_mast');
    floatCanoeAt(state, ground.x - sin * 4, ground.z + cos * 4, heading);
    for (let second = 0; second < 20 && !state.canoe.beached; second += 1) run(state, { paddle: 1 }, 1);
    if (!state.canoe.beached) continue;
    const where = `${kit} canoe, ${waterId} at ${Math.round((heading * 180) / Math.PI)} degrees, ${state.canoe.position.x.toFixed(0)}, ${state.canoe.position.z.toFixed(0)}`;
    const { hint, prompt } = buildHudModel(state, settings, 0, 0);
    if (dispatch(state, { type: 'disembark' }).ok) {
      const player = state.players[0];
      if (player.mode === 'foot' && walkable(player.position.x, player.position.z)) tally.out += 1;
      else tally.neither.push(`${where}: stepped out into the bush`);
      continue;
    }
    // Paddling astern floats it off: afloat again at some second (it may ground again elsewhere later on).
    let afloat = false;
    for (let second = 0; second < 15 && !afloat; second += 1) {
      run(state, { paddle: -1 }, 1);
      afloat = !state.canoe.beached;
    }
    const bush = prompt && /bush/i.test(prompt.text) && prompt.mode === 'blocked' && prompt.keyLabel === '';
    const barrier = typeof hint === 'string' && /Back off with S.*(Beaver dam|Falls).*Portage beach/.test(hint);
    if ((bush || barrier) && afloat) tally.told += 1;
    else tally.neither.push(`${where}: refused, prompt ${JSON.stringify(prompt)}, afloat again by paddling astern: ${afloat}`);
  }
  return tally;
}

describe('beached on any shore of a main lake', () => {
  it('the country has its five main lakes', () => {
    expect(MAIN_LAKES).toEqual(['c-foot', 'c-braid-south', 'c-waist', 'c-braid-north', 'c-head']);
  });

  it('steps out onto walkable ground, or is warned about the bush or a blocked crossing and can paddle off', () => {
    let told = 0;
    // The bare first canoe on the four lakes below the fog; the full canoe on all five.
    const runs: [string, Kit][] = [...MAIN_LAKES.filter((waterId) => waterId !== 'c-head').map((waterId): [string, Kit] => [waterId, 'bare']),
      ...MAIN_LAKES.map((waterId): [string, Kit] => [waterId, 'full'])];
    for (const [waterId, kit] of runs) {
      const tally = beachEverywhereOn(waterId, kit);
      expect(tally.neither, `${kit} canoe, ${waterId}`).toEqual([]);
      expect(tally.out, `${kit} canoe, ${waterId}: shores stepped out on`).toBeGreaterThan(0);
      told += tally.told;
    }
    // Not empty: some heading of some lake does ground where the bush meets the water.
    expect(told).toBeGreaterThan(0);
  }, 120_000);
});
