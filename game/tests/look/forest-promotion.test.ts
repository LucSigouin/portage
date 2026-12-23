import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import * as sprays from '../../src/look/art/sprays.ts';
import { buildForest, tileIndexAt } from '../../src/look/forest.ts';
import type { ForestTree } from '../../src/look/forest.ts';
import { TILE_COLUMNS, TILE_ROWS } from '../../src/look/ground.ts';
import { Understory } from '../../src/look/world/understory.ts';
import { InkWashWorldView } from '../../src/look/world-view.ts';

it('refreshes the first shadow and world draws after a turn on the stands and a mid-frame promotion', () => {
  const tiles = Array.from({ length: TILE_COLUMNS * TILE_ROWS }, (): ForestTree[] => []);
  for (const z of [-940, -420, 420, 940]) {
    tiles[tileIndexAt(0, z)].push({ x: 0, y: 0, z, yaw: 0, scale: 1, canopy: true });
  }
  const trees = buildForest(tiles);
  const camera = new THREE.PerspectiveCamera(60, 1, .3, 1700);
  camera.position.y = 4;
  camera.updateMatrixWorld();
  trees.update(camera.position, camera);
  expect(trees.far.instanceMatrix.array[14]).toBe(-940);
  trees.group.visible = false;

  // Drive the real frame order, stubbing the graphics passes and the rung timer.
  const spray = vi.fn();
  const passes: string[] = [];
  const versions: number[] = [];
  const record = (pass: string) => {
    passes.push(pass);
    expect(trees.near.count).toBe(1);
    expect(trees.far.count).toBe(1);
    expect(trees.near.instanceMatrix.array[14]).toBe(420);
    expect(trees.far.instanceMatrix.array[14]).toBe(940);
    versions.push(trees.far.instanceMatrix.version);
  };
  const noop = () => {};
  const view: InkWashWorldView = Object.assign(Object.create(InkWashWorldView.prototype), {
    falls: [{ group: { visible: true }, update: spray }],
    stage: 'game', camera, trees, state: { players: [{ id: 0, mode: 'canoe', position: { x: 0, y: 0, z: 0 } }] },
    inkHidden: [], shadowExclusions: [], quality: { fine: 1, forest: 1 }, ladder: { asking: 1 },
    ground: {}, effects: {}, beams: {}, glows: {}, canoe: { bootPositions: noop }, heroes: new THREE.Group(),
    renderer: { info: { reset: noop } }, water: { follow: noop, renderWake: noop },
    marks: { update: noop }, sky: { update: noop }, shadows: { render: () => record('shadow') },
    post: { render: () => record('world') },
    answerLadder(_asked: number, draw: () => void) {
      trees.group.visible = true;
      draw();
    },
  });
  try {
    view.render({ position: { x: 0, y: 4, z: 0 }, target: { x: 0, y: 4, z: 940 }, fieldOfView: 60 });
    expect(spray).toHaveBeenCalledTimes(1);
    expect(passes).toEqual(['shadow', 'world', 'shadow', 'world']);
    expect(new Set(versions).size).toBe(1);
  } finally {
    trees.dispose();
  }
});

it.each([true, false])('draws matching understory through a timed forest promotion (accepted: %s)', (accepted) => {
  const atlas = vi.spyOn(sprays, 'paintSprays').mockReturnValue(new THREE.CanvasTexture({ height: (sprays.BARK / 4 + 1) * 256 } as HTMLCanvasElement));
  const understory = new Understory(false);
  const update = vi.spyOn(understory, 'update');
  const ladder = { asking: null as number | null };
  const counts: number[] = [];
  const record = () => counts.push(understory.mesh.count);
  const noop = () => {};
  const position = { x: -278, y: 2, z: 1334 };
  const pose = { position: { ...position, z: 1343 }, target: position, fieldOfView: 60 };
  const view: InkWashWorldView = Object.assign(Object.create(InkWashWorldView.prototype), {
    falls: [], stage: 'game', camera: new THREE.PerspectiveCamera(), understory, ladder, forestShown: 'stands',
    state: { players: [{ id: 0, mode: 'foot', position }], camp: [] },
    inkHidden: [], shadowExclusions: [], quality: { fine: 0, forest: 1 },
    ground: {}, effects: {}, beams: {}, glows: {}, canoe: { bootPositions: noop }, heroes: new THREE.Group(),
    renderer: { info: { reset: noop } }, water: { follow: noop, renderWake: noop },
    marks: { update: noop }, sky: { update: noop }, shadows: { render: record }, post: { render: record },
    answerLadder(_asked: number, draw: () => void) {
      this.forestShown = 'full';
      draw();
      draw();
      if (!accepted) this.forestShown = 'stands';
      ladder.asking = null;
    },
  });
  try {
    view.render(pose);
    const light = understory.mesh.count;
    expect(light).toBeGreaterThan(0);
    expect(update).toHaveBeenCalledTimes(1);

    counts.length = 0;
    update.mockClear();
    ladder.asking = 10;
    view.render(pose);
    const full = counts[0];
    expect(full).toBeGreaterThan(light);
    const final = accepted ? full : light;
    expect(counts).toEqual([full, full, full, full, final, final]);
    expect(update).toHaveBeenCalledTimes(accepted ? 1 : 2);

    counts.length = 0;
    update.mockClear();
    view.render(pose);
    expect(counts).toEqual([final, final]);
    expect(update).toHaveBeenCalledTimes(1);
  } finally {
    understory.dispose();
    atlas.mockRestore();
  }
});
