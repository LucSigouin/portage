/**
 * People aboard the soft canoe do not pass through it (the brief's step 5, like the models' own Blender clash test,
 * here on what the game draws): on the ribbed and the long hull with every one of the sixteen the hull can carry,
 * the sail set and furled, a figure on each seat through the paddle clip and the sit clip, the paddle model placed
 * where the soft canoe places it.
 * - The paddle never passes through the hull's rails or shell, on any seat (the clip was made on one hull; the soft
 *   canoe rolls it outboard about the grip where another hull's rails stand wider: `clearRails`).
 * - The stern and bow paddlers (seats 0 and 1): no arm, body or paddle through any of the sixteen.
 * - The kneeling seats (2 and 3) have no clip of their own (the figures have no kneel clip): they hold the sit and
 *   paddle clips at the seat's height, and what they pass through is printed and listed for Luc (NOTES.md), not held.
 * Every crossing is a triangle of one through a triangle of the other (`canoe-files.ts`), read from the shipped files.
 */
import { describe, expect, it } from 'vitest';
import { TriangleGrid, meshTriangles } from './canoe-files.ts';
import type { Triangles } from './canoe-files.ts';
import { canoeScene, carried, seatFigure } from './canoe-scene.ts';
import type { CanoeScene, Seated } from './canoe-scene.ts';

const FRAMES = 12;

const flat = (parts: Iterable<Triangles>): Triangles => {
  const all = [...parts];
  const out = new Float32Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** Smoke is not solid: a station's smoke column may drift through anything. */
const solid = (scene: CanoeScene): Map<string, TriangleGrid> => new Map([...scene.things].map(([key, drawn]) => [
  key, new TriangleGrid(flat(meshTriangles(drawn.root, (mesh) => !/smoke/.test(mesh.name)).values())),
]));

/** Each crossing by what crossed what, over the clip's frames. */
function crossings(scene: CanoeScene, figure: Seated, clip: string, things: Map<string, TriangleGrid> | null): Record<string, number> {
  const hull = meshTriangles(scene.hull.root);
  const hullGrids = (['rails', 'hull'] as const).map((name) => [name, new TriangleGrid(hull.get(name)!)] as const);
  const found: Record<string, number> = {};
  const add = (key: string, count: number): void => {
    if (count) found[key] = (found[key] ?? 0) + count;
  };
  const duration = figure.clips.find((each) => each.name === clip)!.duration;
  const frames = clip === 'paddle' ? FRAMES : 2;
  for (let frame = 0; frame < frames; frame += 1) {
    figure.pose(clip, (frame / frames) * duration);
    const paddle = flat(meshTriangles(figure.paddle.root).values());
    for (const [name, grid] of hullGrids) add(`paddle through the hull's ${name}`, grid.crossings(paddle));
    if (!things) continue;
    const body = flat(figure.skin.flatMap((mesh) => [...meshTriangles(mesh).values()]));
    for (const [key, grid] of things) {
      add(`paddle through ${key}`, grid.crossings(paddle));
      add(`figure through ${key}`, grid.crossings(body));
    }
  }
  return found;
}

describe('people aboard the soft canoe do not pass through it', () => {
  for (const tier of [2, 3]) {
    for (const sailRaised of [true, false]) {
      const name = `${tier === 2 ? 'ribbed' : 'long'} hull, all ${carried(tier).length} things, sail ${sailRaised ? 'set' : 'furled'}`;
      it(`${name}: seats 0 and 1 clear of everything, every seat's paddle clear of the hull`, async () => {
        const scene = await canoeScene(tier, carried(tier), { sailRaised, beached: false });
        const things = solid(scene);
        const kneelers: string[] = [];
        for (const seat of [0, 1, 2, 3]) {
          const figure = await seatFigure(scene, tier, seat);
          for (const clip of ['paddle', 'sit']) {
            const found = crossings(scene, figure, clip, things);
            const hull = Object.fromEntries(Object.entries(found).filter(([key]) => key.includes('hull')));
            expect(hull, `seat ${seat}, ${clip} clip`).toEqual({});
            if (seat < 2) expect(found, `seat ${seat}, ${clip} clip`).toEqual({});
            else if (Object.keys(found).length) kneelers.push(`seat ${seat}, ${clip}: ${JSON.stringify(found)}`);
          }
          figure.remove();
        }
        if (kneelers.length) console.error(`${name}: the kneeling seats (no kneel clip) pass through\n  ${kneelers.join('\n  ')}`);
      });
    }
  }

  it('the check sees a clash: without the outboard roll the long hull\'s bow paddle goes through its rails', async () => {
    const scene = await canoeScene(3, [], { sailRaised: false, beached: false });
    const figure = await seatFigure(scene, 3, 1, { clearRails: false });
    const found = crossings(scene, figure, 'paddle', null);
    expect(found["paddle through the hull's rails"] ?? 0).toBeGreaterThan(0);
  });
});
