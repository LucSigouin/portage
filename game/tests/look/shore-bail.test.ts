/** Put the actual crew on the first island and advance the fixed-step put-in. The tin leaves the kit,
 * follows the solved right fist, crosses the waterline inside the canoe and pours clear of the gunwale. */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CHARACTER_IDS } from '../../src/data/index.ts';
import type { CharacterId } from '../../src/data/index.ts';
import { FIXED_STEP, NEUTRAL_INPUT, createGame, groundHeight, step } from '../../src/sim/index.ts';
import { PutInSequence } from '../../src/sim/index.ts';
import type { ShoreView } from '../../src/sim/index.ts';
import { CanoeView } from '../../src/look/canoe.ts';
import type { Crew as Figure } from '../../src/look/b2/canoe.js';
import { CREW_LAYER } from '../../src/look/b2/post.js';
import { crewOf } from '../../src/look/crew.ts';

function arrive(who: CharacterId = 'voyageur', crew = 1) {
  const game = createGame(3, { start: 'island', crew });
  const everyone = crewOf(game);
  const player = everyone.local;
  player.character = who;
  const view = new CanoeView();
  const shore = new PutInSequence(game);
  const draw = (action: ShoreView | undefined = shore, snap = false) => {
    view.sync(game, everyone, snap ? 0 : FIXED_STEP, game.time, true, snap, action);
    view.ashore.updateMatrixWorld(true);
    view.group.updateMatrixWorld(true);
  };
  draw(shore, true);
  const next = () => { step(game, NEUTRAL_INPUT, FIXED_STEP, shore); draw(); };
  const actor = (view as unknown as { members: Map<number, { figure: Figure }> }).members.get(player.id)!.figure;
  const kit = view.group.getObjectByName('Starter kit') as THREE.Mesh;
  expect(kit.geometry.drawRange.start).toBe(0);
  expect(actor.root.getObjectByName('tool:bailing_can')).toBeUndefined();
  shore.press(game, player, false);
  for (let i = 0; i < 300 && shore.phase !== 'ready'; i++) next();
  expect(shore.phase).toBe('ready');
  const tin = actor.root.getObjectByName('tool:bailing_can') as THREE.Mesh;
  expect(tin.visible).toBe(true);
  expect(kit.geometry.drawRange.start).toBeGreaterThan(0);
  return { view, game, everyone, player, shore, draw, next, actor, kit, tin };
}

describe('bailing on foot', () => {
  it.each(CHARACTER_IDS)('%s kneels at the kit, dips the right-hand tin and pours over the rail', (who) => {
    const { view, game, player, shore, draw, next, actor, kit, tin } = arrive(who);
    const { R, L } = actor.paddler;
    const report = () => view.figures()[0]!;
    expect(report()).toMatchObject({ seat: null, paddle: 'canoe', kneeling: true, bailing: 0, holding: 'bailing_can' });
    expect(player.selectedTool).toBeNull();
    const aboveRock = (part: THREE.Mesh) => {
      const p = part.getWorldPosition(new THREE.Vector3());
      return p.y - groundHeight(p.x, p.z);
    };
    expect(aboveRock(R.knee)).toBeCloseTo(0.075, 2);
    expect(aboveRock(L.boot)).toBeCloseTo(0.05, 2);

    // Measure the packed can from the portion of the actual kit hidden by the pickup.
    const stored = new THREE.Box3();
    const vertices = kit.geometry.getAttribute('position');
    for (let i = 0; i < kit.geometry.drawRange.start; i++) stored.expandByPoint(new THREE.Vector3().fromBufferAttribute(vertices, i));
    const packed = kit.localToWorld(stored.getCenter(new THREE.Vector3()));
    draw({ phase: 'kneel', seconds: 0.59, kneel: 0.82, stroke: 0 });
    expect(tin.localToWorld(new THREE.Vector3(0, 0.1, 0.05)).distanceTo(packed)).toBeLessThan(0.02);

    shore.press(game, player, true);
    for (let i = 0; i < 14; i++) next();
    expect(report().bailing).toBe(1);
    expect(tin.position.distanceTo(R.H)).toBeLessThan(1e-6);
    expect(tin.layers.isEnabled(CREW_LAYER)).toBe(true);
    // The bottom lip sits inside the wet bilge, above the hull floor.
    const low = kit.worldToLocal(tin.localToWorld(new THREE.Vector3(0, 0.172, 0.12)));
    expect(Math.abs(low.x)).toBeLessThan(0.1);
    expect(low.y).toBeGreaterThan(0.195);
    expect(low.y).toBeLessThan(0.23);
    for (let i = 14; i < 43; i++) next();
    expect(tin.position.distanceTo(R.H)).toBeLessThan(1e-6);
    const out = kit.worldToLocal(tin.localToWorld(new THREE.Vector3(0, 0.1, 0.12)));
    expect(out.x).toBeGreaterThan(0.45);
    expect(out.y).toBeGreaterThan(0.38);
    expect(R.H.distanceTo(R.S)).toBeLessThan(0.55);
    expect(tin.rotation.x).toBeCloseTo(-1.55);
    expect(actor.root.getObjectByName('Bail water')?.visible).toBe(true);
    view.dispose();
  });

  it('throws three arcs, one batch per frame, with the same result when held or redrawn after a skipped frame', () => {
    const { view, game, player, shore, draw, next, actor, tin, kit } = arrive();
    shore.press(game, player, true);
    let arcs = 0;
    let wet = false;
    let checked = false;
    for (let i = 0; i < 300 && shore.phase !== 'sight'; i++) {
      next();
      const water = actor.root.getObjectByName('Bail water') as THREE.InstancedMesh;
      if (water.visible && !wet) arcs++;
      wet = water.visible;
      if (!checked && wet && water.count === 13) {
        expect(water.isInstancedMesh).toBe(true);
        expect(water.layers.isEnabled(CREW_LAYER)).toBe(true);
        const matrices = water.instanceMatrix.array.slice();
        const boot = actor.paddler.R.boot.quaternion.clone();
        draw(shore, true);
        expect(actor.paddler.R.boot.quaternion.equals(boot)).toBe(true);
        expect(water.instanceMatrix.array).toEqual(matrices);
        draw({ phase: 'bail', seconds: 0.2, kneel: 1, stroke: 0.2 });
        expect(water.visible).toBe(false);
        draw(shore, true);
        expect(water.instanceMatrix.array).toEqual(matrices);
        checked = true;
      }
    }
    expect(checked).toBe(true);
    expect(shore.phase).toBe('sight');
    expect(arcs).toBe(3);
    expect(wet).toBe(false);
    expect(game.canoe.waterLevel).toBe(0);
    expect(tin.visible).toBe(false);
    expect(kit.geometry.drawRange.start).toBe(0);
    expect(view.figures()[0]).toMatchObject({ kneeling: false, bailing: 0, holding: null });
    view.dispose();
  });

  it('only occupies the local hands, and gives back the selected tool when the player steps away', () => {
    const { view, game, everyone, player, shore, draw, next, tin, kit } = arrive('scout', 2);
    player.selectedTool = 'hammer';
    everyone.others[0]!.selectedTool = 'fishing_rod';
    shore.press(game, player, true);
    for (let i = 0; i < 44; i++) next();
    expect(view.figures()[0]).toMatchObject({ kneeling: true, bailing: 1, holding: 'bailing_can' });
    expect(view.figures()[1]).toMatchObject({ kneeling: false, bailing: 0, holding: 'fishing_rod' });
    expect(player.selectedTool).toBe('hammer');
    step(game, { ...NEUTRAL_INPUT, moveX: 1 }, FIXED_STEP, shore);
    draw();
    expect(view.figures()[0]).toMatchObject({ kneeling: false, bailing: 0, holding: 'hammer' });
    expect(tin.visible).toBe(false);
    expect(kit.geometry.drawRange.start).toBe(0);
    expect(view.figureOf(0)?.getObjectByName('Bail water')?.visible).toBe(false);
    view.dispose();
  });
});
