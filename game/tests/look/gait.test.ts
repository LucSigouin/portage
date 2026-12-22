import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS, TUNING } from '../../src/data/index.ts';
import { createCrew } from '../../src/look/b2/canoe.js';
import { CanoeView } from '../../src/look/canoe.ts';
import { crewOf } from '../../src/look/crew.ts';
import { strideMetres } from '../../src/look/gait.ts';
import { FIXED_STEP, NEUTRAL_INPUT, createGame, step } from '../../src/sim/index.ts';

describe('the cast in motion', () => {
  it.each([30, 45, 50, 60, 90, 120])('keeps walk and run cadence at %i Hz independent of the number of simulation steps per frame', (hz) => {
    const state = createGame(3);
    const view = new CanoeView();
    const player = state.players[0];
    Object.assign(player, { mode: 'foot', seat: null, heading: Math.PI / 2, islandId: 'home_knoll', position: { x: -272, y: 1.1, z: 1306.2 } });
    view.sync(state, crewOf(state), 0, 0, true, true);
    for (const run of [false, true]) {
      const input = { ...NEUTRAL_INPUT, moveY: 1, cameraYaw: Math.PI / 2, run };
      const advance = () => {
        for (let frame = 0; frame < hz; frame++) {
          const last = state.time;
          step(state, input, 1 / hz);
          view.sync(state, crewOf(state), Math.min(1 / hz, state.time - last), state.time, true, false);
        }
      };
      advance(); // Allow for acceleration and the transition between gaits.
      const first = view.figures()[0].stride, x = player.position.x;
      advance();
      const metres = player.position.x - x;
      expect(metres).toBeCloseTo(run ? TUNING.foot.runSpeed : TUNING.foot.walkSpeed, 8);
      expect(view.figures()[0].stride - first).toBeCloseTo(metres * Math.PI * 2 / (run ? 2.3 : 1.5), 8);
    }
    view.dispose();
  });

  for (const who of CHARACTER_IDS) it(`plants the ${who}'s boots and rolls the heel into a longer run`, () => {
    const figure = createCrew(undefined, who);
    const { L, R } = figure.paddler;
    for (const run of [0, 0.5, 1]) {
      let drift = 0, contacts = 0, heel = 0;
      for (let i = 0; i <= 120; i++) {
        const t = i / 120;
        figure.stand(0, t * 2 * Math.PI, 1, 0, false, null, undefined, undefined, run);
        for (const [side, support] of [[L, Math.round(t)], [R, 0.5]] as const) {
          const boot = side.boot;
          if (boot.position.y < 0.050001) {
            contacts++;
            const planted = boot.position.z + (t - support) * strideMetres(run);
            drift = Math.max(drift, Math.abs(planted - 0.045));
          }
          heel = Math.max(heel, boot.rotation.x);
          // The lower boot edge, allowing for the toe rotating down.
          const pitch = boot.rotation.x;
          expect(boot.position.y - 0.05 * Math.cos(pitch) - 0.104 * Math.abs(Math.sin(pitch))).toBeGreaterThan(-1e-6);
          expect(side.thigh.scale.y).toBeCloseTo(0.405, 1);
          expect(side.shin.scale.y).toBeCloseTo(0.38, 1);
        }
      }
      expect(contacts).toBeGreaterThan(50);
      expect(drift).toBeLessThan(0.0001);
      expect(heel).toBeGreaterThan(0.4 + run * 0.5);
    }
  });

  for (const aboard of [false, true]) it(`reduces extra turn motion ${aboard ? 'aboard' : 'ashore'} while preserving the action and the root`, () => {
    const state = createGame(3);
    const player = state.players[0];
    if (aboard) Object.assign(player, { mode: 'canoe', seat: 0, paddling: true });
    else Object.assign(player, { mode: 'foot', seat: null });
    player.heading = state.canoe.heading = 0;
    const view = new CanoeView();
    const sync = (seconds: number, quiet = false, snap = false) => view.sync(state, crewOf(state), seconds, state.time, true, snap, undefined, quiet);
    sync(0, false, true);
    for (let i = 0; i < 75; i++) {
      state.time += FIXED_STEP;
      if (!aboard) player.position.z -= FIXED_STEP * TUNING.foot.runSpeed;
      if (i >= 68) {
        player.heading += FIXED_STEP * TUNING.foot.turnRate;
        state.canoe.heading += FIXED_STEP * TUNING.canoe.turnRate;
      }
      sync(FIXED_STEP);
    }
    const root = view.figureOf(0)!;
    const torso = root.children[0];
    const neck = (torso.children[0] as THREE.SkinnedMesh).skeleton.bones[1];
    const pose = () => [...root.position.toArray(), ...root.quaternion.toArray(), view.figures()[0].stride];
    const base = pose();
    const head = neck.rotation.y;
    const bank = torso.rotation.z;
    sync(0);
    expect(neck.rotation.y).toBe(head);
    expect(torso.rotation.z).toBe(bank);
    sync(0, true);
    expect(pose()).toEqual(base);
    expect(Math.abs(neck.rotation.y - head)).toBeGreaterThan(0.12);
    if (aboard) expect(view.figures()[0].paddling).toBe(1);
    else {
      expect(Math.abs(torso.rotation.z - bank)).toBeGreaterThan(0.07);
      expect(view.figures()[0].walking).toBe(1);
      // The run advances one 2.3 m cycle, even though the turn has settled.
      const stride = view.figures()[0].stride;
      for (let i = 0; i < 60; i++) {
        state.time += FIXED_STEP;
        player.position.z -= FIXED_STEP * TUNING.foot.runSpeed;
        sync(FIXED_STEP, true);
      }
      expect(view.figures()[0].stride - stride).toBeCloseTo(TUNING.foot.runSpeed * Math.PI * 2 / 2.3, 8);
    }
    view.dispose();
  });
});
