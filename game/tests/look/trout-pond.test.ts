import { describe, expect, it } from 'vitest';
import { createDeriveMemory, deriveLayerInputs } from '../../src/audio/layers.ts';
import { CAMP_RADIUS } from '../../src/data/camp.ts';
import { ISLANDS_BY_ID, spotPosition } from '../../src/data/world.ts';
import { nearGroundAt } from '../../src/look/ground.ts';
import { siteOf } from '../../src/look/world/kit.ts';
import { FIXED_STEP, selectCamp, selectInteractable } from '../../src/sim/index.ts';
import { inTroutPond, TROUT_POND } from '../../src/sim/marsh.ts';
import { newGame, teleport } from '../support.ts';

const island = ISLANDS_BY_ID.heron_marsh;
const dam = island.landmarks.find(l => l.kind === 'beaver_dam')!;
const p = spotPosition(island, dam.spot);
const turn = -(island.rotation + dam.bearing);
const point = (u: number, v: number) => ({
  x: p.x + u * Math.cos(turn) + v * Math.sin(turn),
  z: p.z - u * Math.sin(turn) + v * Math.cos(turn),
});

describe('the raised pond at Trout Dam', () => {
  it('connects the spill and lodge over one level terrace, including the narrow run', () => {
    const site = siteOf('beaver_dam');
    for (const { x, front, back } of TROUT_POND) {
      expect(front).toBeGreaterThan(back);
      for (const z of [back, (front + back) / 2, front]) {
        expect(Math.abs(site.ground(x, z, nearGroundAt) - .1)).toBeLessThan(.01);
      }
    }
    const lodge = spotPosition(island, island.landmarks.find(l => l.kind === 'beaver_lodge')!.spot);
    expect(inTroutPond(lodge.x, lodge.z)).toBe(true);
    for (const [u, v] of [[6, 1.26], [-10, 2.4], [-13, 5.7]]) {
      const { x, z } = point(u, v);
      expect(inTroutPond(x, z)).toBe(true);
    }
  });

  it('gives wading footsteps inside the pond and dry ground at the spoon cache', () => {
    const state = newGame();
    for (const [u, v, wet] of [[4.27, 10.7, false], [4.27, 4.2, true], [-9.45, 8.45, false]] as const) {
      const { x, z } = point(u, v);
      teleport(state, island.id, x, z);
      expect(deriveLayerInputs(state, createDeriveMemory(), FIXED_STEP).wading).toBe(wet);
    }
    expect(selectInteractable(state)).toMatchObject({ nodeId: 'heron_marsh.dads_spoon', available: true });
  });

  it('finds dry plots on the bank and keeps every stove edge out of the pond', () => {
    const state = newGame();
    let previews = 0;
    for (let u = -24; u < 9; u++) {
      const { x, z } = point(u, 8);
      teleport(state, island.id, x, z);
      state.players[0].heading = -turn;
      const site = selectCamp(state).options[0].preview?.position;
      if (!site) continue;
      previews++;
      for (let i = 0; i < 36; i++) {
        const a = Math.PI * i / 18;
        expect(inTroutPond(site.x + CAMP_RADIUS * Math.cos(a), site.z + CAMP_RADIUS * Math.sin(a))).toBe(false);
      }
    }
    expect(previews).toBeGreaterThan(8);
  });
});
