/**
 * A region is a water. On the islands no walker could change region; on a mainland a walker's nearest water changes
 * as they walk. So "Cross into the Reach" and the "Entering the Reach" note are for a player aboard the canoe afloat.
 */
import { describe, expect, it } from 'vitest';
import { QUESTS } from '../src/data/index.ts';
import { COUNTRY_BOX } from '../src/sim/country.ts';
import { canWalk } from '../src/sim/foot.ts';
import { regionAt, terrainHeight } from '../src/sim/index.ts';
import { crossing } from './country-support.ts';
import { build, floatCanoeAt, newGame, run, teleport } from './support.ts';

const crossIndex = QUESTS.steady_now.objectives.findIndex((objective) => objective.type === 'enter_region' && objective.regionId === 'reach');

/** A dry walk of 8 m on the mainland from ground whose nearest water is the Shallows' to ground whose nearest is the Reach's. */
function walkAcross(): { from: { x: number; z: number }; to: { x: number; z: number } } {
  const dry = (x: number, z: number): boolean => terrainHeight(x, z) > 0.5;
  for (let z = COUNTRY_BOX.northZ + 40; z < COUNTRY_BOX.southZ - 40; z += 8) {
    for (let x = COUNTRY_BOX.westX + 40; x < COUNTRY_BOX.eastX - 40; x += 8) {
      if (!dry(x, z) || regionAt(x, z).id !== 'shallows') continue;
      for (const [toX, toZ] of [[x + 8, z], [x - 8, z], [x, z + 8], [x, z - 8]]) {
        if (!dry(toX, toZ) || regionAt(toX, toZ).id !== 'reach') continue;
        let open = true;
        for (let step = 0; step < 40 && open; step += 1) {
          open = canWalk(x + ((toX - x) * step) / 40, z + ((toZ - z) * step) / 40, x + ((toX - x) * (step + 1)) / 40, z + ((toZ - z) * (step + 1)) / 40);
        }
        if (open) return { from: { x, z }, to: { x: toX, z: toZ } };
      }
    }
  }
  throw new Error('no dry walk from the Shallows\' land to the Reach\'s');
}

describe('crossing into a region', () => {
  it('is not credited to a walker: on the Reach\'s land nothing is ticked and nothing is said', () => {
    expect(crossIndex).toBeGreaterThanOrEqual(0);
    const { from, to } = walkAcross();
    const state = newGame();
    teleport(state, 'home_knoll', from.x, from.z);
    const player = state.players[0];
    run(state, {}, 1);
    expect(player.regionId).toBe('shallows');
    const away = Math.hypot(to.x - from.x, to.z - from.z);
    // Camera yaw 0 looks north: moveX is east, moveY is north (-z).
    const events = run(state, { moveX: (to.x - from.x) / away, moveY: -(to.z - from.z) / away, cameraYaw: 0 }, 6);
    // They did walk onto ground whose nearest water is the Reach's, and their region follows it.
    expect(player.mode).toBe('foot');
    expect(regionAt(player.position.x, player.position.z).id).toBe('reach');
    expect(player.regionId).toBe('reach');
    expect(events.filter((event) => event.type === 'region_entered')).toEqual([]);
    expect(state.quests.steady_now.progress[crossIndex]).toBe(0);
    // Stood there a while longer, and aboard a canoe that is beached there: still nothing.
    run(state, {}, 3);
    player.mode = 'canoe';
    state.canoe.beached = true;
    run(state, {}, 3);
    expect(state.quests.steady_now.progress[crossIndex]).toBe(0);
  });

  it('is credited to a paddler: aboard and afloat through the narrows, it is ticked and "Entering the Reach" is said', () => {
    const way = crossing('shallows', 'reach');
    const start = way.start(40);
    const state = newGame();
    build(state, 'outrigger_port');
    floatCanoeAt(state, start.x, start.z, way.heading);
    run(state, {}, 1);
    expect(state.players[0].regionId).toBe('shallows');
    expect(state.quests.steady_now.progress[crossIndex]).toBe(0);
    const events = run(state, { paddle: 1 }, 60);
    expect(regionAt(state.canoe.position.x, state.canoe.position.z).id).toBe('reach');
    expect(state.players[0].mode).toBe('canoe');
    expect(events.filter((event) => event.type === 'region_entered')).toMatchObject([{ regionId: 'reach' }]);
    expect(state.quests.steady_now.progress[crossIndex]).toBe(1);
  });
});
