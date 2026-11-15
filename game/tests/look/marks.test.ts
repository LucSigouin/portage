/**
 * The marks drawn over the world (`look/marks.ts`): which stand, and which do not.
 *
 * Round 7, from the play testers' notes: no mark on a landing (Luc: "remove the red flags for the islands").
 *
 * The marks are sprites with a drawn canvas each. Here the canvas is a stand-in with no pen, so nothing is
 * drawn: these tests ask only which sprites exist and which are shown.
 */
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ISLANDS, NPCS, NPC_IDS } from '../../src/data/index.ts';
import { LOOT_POOL, Marks } from '../../src/look/marks.ts';

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const islandAnchors = () => ISLANDS.map((island) => ({ id: island.id, text: island.name, x: island.center.x, y: island.peakHeight + 8, z: island.center.z }));
const survivorAnchors = () => NPC_IDS.map((npcId, index) => ({ text: NPCS[npcId].name, x: 5000 + index * 100, y: 2, z: 5000 }));

const cameraAt = (x: number, y: number, z: number): THREE.PerspectiveCamera => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 6000);
  camera.position.set(x, y, z);
  return camera;
};
const shown = (marks: Marks): THREE.Object3D[] => marks.scene.children.filter((child) => child.visible);

describe('the marks over the world: no mark on a landing', () => {
  it('holds a name for each island, a name for each survivor, the loot ticks, and nothing else', () => {
    const marks = new Marks(islandAnchors(), survivorAnchors());
    expect(marks.scene.children.length).toBe(ISLANDS.length + NPC_IDS.length + LOOT_POOL);
    marks.dispose();
  });

  it('shows nothing but island names to a paddler afloat with no loot in sight', () => {
    const islands = islandAnchors();
    const marks = new Marks(islands, survivorAnchors());
    const home = islands[0]!;
    // Afloat 150 m off the first island: the old pennant stood on every landing within 420 m.
    const subject = { x: home.x + 150, y: 0, z: home.z };
    marks.update(cameraAt(subject.x + 8, 5, subject.z), subject, true, [], true, true);
    const names = new Set(marks.scene.children.slice(0, islands.length));
    const visible = shown(marks);
    expect(visible.length).toBeGreaterThan(0);
    for (const sprite of visible) expect(names.has(sprite)).toBe(true);
    marks.dispose();
  });
});
