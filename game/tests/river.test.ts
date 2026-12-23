import { describe, expect, it } from 'vitest';
import {
  banks,
  bypasses,
  eddy,
  windGap,
  point,
  reaches,
  roar,
  relative,
  shoal,
  field,
  logPosition,
} from '../src/data/river.ts';
import { riverBlocked, riverFlow, riverVelocity } from '../src/sim/river.ts';
import { dispatch, terrainHeight } from '../src/sim/index.ts';
import { floatCanoeAt, newGame, run } from './support.ts';
import { riverHint } from '../src/client/viewmodels/portage.ts';

describe('the four crossings', () => {
  it('keeps the Gate free of waterfall noise and extra cliff collisions', () => {
    expect(roar(-29.4, 990.2)).toBe(0);
    expect(riverBlocked(-29.4, 990.2, 0.5)).toBe(false);
    for (const r of reaches) expect(roar(r.x, r.z)).toBeGreaterThan(0);
  });
  for (const r of reaches)
    for (const sign of [-1, 1])
      for (const weather of ['clear', 'rain'] as const) {
        it(`${r.name} in ${weather}, direction ${sign}`, () => {
          const state = newGame(3),
            start = point(r, -sign * 35, 0);
          floatCanoeAt(state, start.x, start.z, (sign * Math.PI) / 2 - r.angle);
          state.canoe.hullTier = 3;
          state.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio'];
          state.weather.kind = weather;
          state.weather.windSpeed = 0;
          expect(riverHint(state, state.players[0])).toContain(r.rough ? 'carry' : 'Fast water');
          let seconds = 0;
          for (; seconds < 95; seconds += 0.2) {
            const { x, z } = state.canoe.position;
            if (relative(r, x, z).along * sign >= 35) break;
            run(state, { paddle: 1 }, 0.2);
          }
          expect(seconds).toBeLessThan(95);
          expect(state.statistics.fails).toBe(0);
          expect(state.canoe.beached).toBe(false);
          const exit = point(r, sign * 36, 0);
          const flow = riverFlow(exit.x, exit.z, 500, true);
          expect(Math.hypot(flow.x, flow.z)).toBe(0);
          if (!r.rough && sign === 1) expect(seconds).toBeLessThan(18);
        });
      }
  for (const route of bypasses)
    for (const reverse of [true, false]) {
      it(`can land and carry ${route.id} in reverse = ${reverse}`, () => {
        const path = reverse ? [...route.path].reverse() : route.path;
        const [a, b] = path;
        const angle = Math.atan2(b.x - a.x, a.z - b.z);
        const state = newGame();
        floatCanoeAt(state, a.x - 15 * Math.sin(angle), a.z + 15 * Math.cos(angle), angle);
        state.canoe.attachments = ['outrigger_port', 'outrigger_starboard', 'lantern_mast', 'radio'];
        run(state, { paddle: 1 }, 9);
        expect(state.canoe.beached).toBe(true);
        expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
        expect(dispatch(state, { type: 'portage_lift' }).ok).toBe(true);
        const leader = state.players[0];
        for (const target of path) {
          for (let i = 0; i < 230; i++) {
            const dx = target.x - leader.position.x,
              dz = target.z - leader.position.z;
            if (Math.hypot(dx, dz) < 1.2) break;
            run(state, { moveY: 1, cameraYaw: Math.atan2(dx, -dz) }, 0.1);
          }
          expect(Math.hypot(target.x - leader.position.x, target.z - leader.position.z)).toBeLessThan(1.2);
        }
        const end = path[path.length - 1],
          prev = path[path.length - 2];
        run(state, { moveY: 1, cameraYaw: Math.atan2(end.x - prev.x, prev.z - end.z) }, 2.5);
        expect(dispatch(state, { type: 'portage_set_down' }).ok).toBe(true);
        expect(dispatch(state, { type: 'board' }).ok).toBe(true);
        run(state, { paddle: 1 }, 9);
        expect(state.canoe.beached).toBe(false);
      });
    }
  it('turns a hard strike aside with a little water and allows backing off', () => {
    const r = banks[0][0],
      state = newGame();
    floatCanoeAt(state, r.x - r.radius - 2.02, r.z, Math.PI / 2);
    state.canoe.speed = 3;
    const hit = riverVelocity(state, 3, 0, 0.05, 4, 0.8);
    expect(hit.x).toBeCloseTo(0);
    expect(state.canoe.waterLevel).toBe(4);
    expect(state.canoe.heading).not.toBe(Math.PI / 2);
    expect(riverVelocity(state, -3, 0, 0.05, 4, 0.8).x).toBeLessThan(0);
    expect(riverBlocked(r.x, r.z, 0.5)).toBe(true);
    const p = point(field, 0, 4);
    expect(riverBlocked(p.x, p.z, 0.5)).toBe(true);
  });
  it('rotates around the eddy, pushes across the gap and grounds a canoe on the spit', () => {
    expect(riverFlow(eddy.x + 5, eddy.z, 0, false).z).toBeGreaterThan(0);
    expect(riverFlow(eddy.x - 5, eddy.z, 0, false).z).toBeLessThan(0);
    expect(riverFlow(windGap.x, windGap.z, 0, false).z).toBeLessThan(-0.5);
    expect(terrainHeight(shoal.x, shoal.z)).toBeGreaterThan(0);
    const state = newGame(),
      p = logPosition(state.time);
    floatCanoeAt(state, p.x, p.z + 2.48, 0);
    state.canoe.speed = 3;
    expect(riverVelocity(state, 0, -3, 0.05, 4, 0.8).z).toBeGreaterThan(-0.01);
  });

  it('strengthens the running water in rain and leaves a still pool beyond the rocks', () => {
    for (const r of reaches) {
      const dry = riverFlow(r.x, r.z, 4, false);
      const wet = riverFlow(r.x, r.z, 4, true);
      expect(Math.hypot(wet.x, wet.z)).toBeCloseTo(Math.hypot(dry.x, dry.z) * 1.28);
      expect(Math.hypot(dry.x, dry.z)).toBeGreaterThan(1);
      const exit = point(r, 38, 0);
      expect(riverFlow(exit.x, exit.z, 4, true)).toEqual(riverFlow(exit.x, exit.z, 4, false));
    }
  });
  it('can ground on the sandbar, step ashore, board and back off', () => {
    const state = newGame();
    floatCanoeAt(state, shoal.x, shoal.z - 26, Math.PI);
    state.weather.windSpeed = 0;
    run(state, { paddle: 1 }, 9);
    expect(state.canoe.beached).toBe(true);
    expect(dispatch(state, { type: 'disembark' }).ok).toBe(true);
    expect(dispatch(state, { type: 'board' }).ok).toBe(true);
    run(state, { paddle: -1 }, 6);
    expect(state.canoe.beached).toBe(false);
  });
});
