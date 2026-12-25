import { Box3, Ray, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ISLANDS, NODES } from '../../src/data/index.ts';
import { HERON_RADIUS } from '../../src/data/footprints.ts';
import { gear } from '../../src/look/art/residents.js';
import { KIND } from '../../src/look/b2/detail.js';
import { snag } from '../../src/look/b2/flora.js';
import { Builder } from '../../src/look/b2/geo.js';
import { seededRandom } from '../../src/look/scatter.ts';
import { dressingAnchors, TRUNK_RADIUS } from '../../src/sim/solids.ts';

const anchors = ISLANDS.flatMap(dressingAnchors);
const trunks = anchors.filter((p) => p.kind === 'snag');

function drawing(variant: number) {
  const b = new Builder(2430 + variant);
  snag(b, 0, 0, 5 + variant * 2.2, seededRandom(88 + variant));
  return b.geometry();
}

describe('the drowned grove and the catch', () => {
  it('clears the static herons from the drowned trees without reseeding the three clear placements', () => {
    const birds = anchors.filter((p) => p.kind === 'heron');
    expect(birds.map(({ x, z, yaw }) => [x, z, yaw].map((n) => +n.toFixed(6)))).toEqual([
      [-608.400261, 585.184632, 2.057977],
      [-588.335749, 585.122308, 2.850113],
      [-581.824422, 584.581688, 5.171273],
      [-520.446618, 601.489338, 4.089579],
    ]);
    expect(trunks.some((t) => Math.hypot(t.x + 582.214463, t.z - 583.258901) < 0.00001)).toBe(true);
    for (const bird of birds)
      for (const tree of trunks) {
        expect(Math.hypot(bird.x - tree.x, bird.z - tree.z)).toBeGreaterThanOrEqual(
          HERON_RADIUS + TRUNK_RADIUS.snag * tree.scale,
        );
      }
  });

  it.each([0, 1])('holds the wet trunk of variant %i inside its canoe collision circle', (variant) => {
    const g = drawing(variant);
    const p = g.getAttribute('position'),
      normals = g.getAttribute('normal');
    let depth = 0;
    for (let i = 0; i < p.count; i++) {
      expect(Math.hypot(normals.getX(i), normals.getY(i), normals.getZ(i))).toBeCloseTo(1, 4);
      expect(g.getAttribute('aInfo').getZ(i)).toBe(KIND.SNAG);
      if (p.getY(i) < 1.25) expect(Math.hypot(p.getX(i), p.getZ(i))).toBeLessThanOrEqual(TRUNK_RADIUS.snag);
      depth = Math.min(depth, p.getY(i));
    }
    expect(depth).toBeLessThan(-1);
    g.dispose();
  });

  it('keeps leaning crowns apart across every flooded grove', () => {
    const variants = [drawing(0), drawing(1)];
    const boxes = trunks.map((t) => {
      const g = variants[t.variant].clone().rotateY(t.yaw).scale(t.scale, t.scale, t.scale).translate(t.x, 0, t.z);
      g.computeBoundingBox();
      const p = g.getAttribute('position');
      const faces = Array.from({ length: p.count / 3 }, (_, n) => {
        const tri = new Triangle().setFromAttributeAndIndices(p, n * 3, n * 3 + 1, n * 3 + 2);
        const box = new Box3().setFromPoints([tri.a, tri.b, tri.c]);
        return { tri, box };
      });
      g.dispose();
      return { bounds: g.boundingBox!, faces };
    });
    const crossesAbove = (a: Triangle, b: Triangle, stump: number) => {
      const points = [a.a, a.b, a.c, a.a];
      return points.slice(0, 3).some((p, i) => {
        const end = points[i + 1];
        const hit = new Ray(p, end.clone().sub(p).normalize()).intersectTriangle(b.a, b.b, b.c, false, new Vector3());
        return hit && hit.y > stump && hit.distanceTo(p) < p.distanceTo(end);
      });
    };
    let twins = 0;
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        if (!boxes[i].bounds.intersectsBox(boxes[j].bounds)) continue;
        const a = trunks[i],
          b = trunks[j];
        const pair = Math.hypot(a.x - b.x, a.z - b.z) < TRUNK_RADIUS.snag * (a.scale + b.scale);
        if (pair) twins++;
        // Only the two double stems may share wood, below the first forks.
        const stump = pair ? 1.1 : -Infinity;
        const crossed = boxes[i].faces.some((f) =>
          boxes[j].faces.some(
            (g) => f.box.intersectsBox(g.box) && (crossesAbove(f.tri, g.tri, stump) || crossesAbove(g.tri, f.tri, stump)),
          ),
        );
        expect(crossed, 'snags ' + i + ' and ' + j).toBe(false);
      }
    expect(twins).toBe(2);
    for (const g of variants) g.dispose();
  });

  it('hangs three separate fish from the line and leaves the rack behind after use', () => {
    const ready = gear.fishing(false).geometry,
      spent = gear.fishing(true).geometry;
    const rack = spent.getAttribute('position'),
      p = ready.getAttribute('position'),
      ink = ready.getAttribute('aInfo');
    const fish = new Map<number, { left: number; right: number; top: number; bottom: number }>();
    let j = 0;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      if (j < rack.count && x === rack.getX(j) && y === rack.getY(j) && p.getZ(i) === rack.getZ(j)) {
        j++;
        continue;
      }
      const id = ink.getX(i);
      const f = fish.get(id) ?? { left: x, right: x, top: y, bottom: y };
      f.left = Math.min(f.left, x);
      f.right = Math.max(f.right, x);
      f.top = Math.max(f.top, y);
      f.bottom = Math.min(f.bottom, y);
      fish.set(id, f);
    }
    expect(j).toBe(rack.count);
    const catchList = [...fish.values()].sort((a, b) => a.left - b.left);
    expect(catchList.length).toBe(3);
    for (const [i, f] of catchList.entries()) {
      expect(f.top).toBeGreaterThan(1);
      expect(f.bottom).toBeGreaterThan(0.35);
      if (i) expect(f.left - catchList[i - 1].right).toBeGreaterThan(0.045);
    }
    expect(new Set(catchList.map((f) => Math.round((f.top - f.bottom) * 10))).size).toBe(3);
    ready.dispose();
    spent.dispose();
  });

  it('pays for the new branches from the triangles saved on the catch', () => {
    const banks = NODES.filter((n) => n.typeId === 'fishing_spot').length;
    const g = gear.fishing(false).geometry;
    const variants = [drawing(0), drawing(1)];
    const costs = variants.map((m) => m.getAttribute('position').count / 3);
    const total = trunks.reduce((n, t) => n + costs[t.variant], 0) + (banks * g.getAttribute('position').count) / 3;
    expect(total).toBeLessThanOrEqual(88 * trunks.length + 7542 * banks);
    for (const m of [...variants, g]) m.dispose();
  });
});
