/**
 * The soft look's models against the coded shapes they stand for: what is drawn is what blocks. Reads the tracked
 * manifest (`public/soft/models.json`, the loaded table) and each coded shape from the old look's own builders.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { landmarkGeometry, landmarkGeometryAt } from '../../../src/look/landmarks.ts';
import { deckProfile, layDock } from '../../../src/look/soft/dock.ts';
import { ISLANDS } from '../../../src/data/index.ts';
import { nodeGeometry } from '../../../src/look/nodes.ts';
import { finePropLibrary } from '../../../src/look/props.ts';
import { FIT_TOLERANCE, MISFITS, buildTable, fitsByGround, groundFit } from '../../../src/look/soft/table.ts';
import type { Box6, ModelRow } from '../../../src/look/soft/table.ts';
import type { LandmarkKind, NodeTypeId } from '../../../src/data/index.ts';

// No Node typings in this project: the one Node module needed is asked for by a plain string.
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const rows = JSON.parse(readFileSync(new URL('../../../public/soft/models.json', import.meta.url), 'utf8')) as ModelRow[];
const table = buildTable(rows);

/** The coded shape's box for a catalogue id, or null when the old look has no one shape for it. */
function codedBox(id: string): Box6 | null {
  const [group, name] = id.split('/');
  let geometry: THREE.BufferGeometry | undefined;
  if (group === 'landmark') geometry = landmarkGeometry(name as LandmarkKind);
  else if (group === 'node') geometry = nodeGeometry(name as NodeTypeId);
  else if (group === 'prop') {
    const match = /^(.+)-(\d+)$/.exec(name);
    geometry = match ? (finePropLibrary() as Record<string, THREE.BufferGeometry[]>)[match[1]]?.[Number(match[2]) - 1] : undefined;
  }
  if (!geometry) return null;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
}

const exact = [...table.entries()].filter(([id, entry]) => entry.exact && fitsByGround(id));

describe('soft models fit what blocks', () => {
  it('the loaded table has exact props, nodes and landmarks to check', () => {
    expect(exact.length).toBeGreaterThan(40);
  });

  it.each(exact.map(([id, entry]) => [id, entry.row] as const))('%s: refused when its ground is more than 15%% off its coded box, else fitted onto it', (id, row) => {
    const coded = codedBox(id);
    expect(coded, `${id} has a coded shape`).not.toBeNull();
    expect(row.box, `${id} has its file's box in the manifest`).toHaveLength(6);
    const model = row.box!;
    const ratio = [(model[3] - model[0]) / (coded![3] - coded![0]), (model[5] - model[2]) / (coded![5] - coded![2])];
    const within = ratio.every((value) => Math.abs(value - 1) <= FIT_TOLERANCE);
    const fit = groundFit(model, coded!);
    expect(fit.ok, `${id} ground ratio x ${ratio[0].toFixed(2)} z ${ratio[1].toFixed(2)}`).toBe(within);
    if (!fit.ok) return;
    // Fitted: the model's ground box lands on the coded one, x and z, within a centimetre.
    for (const [axis, index] of [[0, 0], [2, 2]] as const) {
      const low = model[axis] * fit.scale[index] + fit.shift[index];
      const high = model[axis + 3] * fit.scale[index] + fit.shift[index];
      expect(Math.abs(low - coded![axis])).toBeLessThan(0.01);
      expect(Math.abs(high - coded![axis + 3])).toBeLessThan(0.01);
    }
  });

  it('refuses a model a fifth too wide and fits one a tenth too wide', () => {
    const coded = [-1, 0, -2, 1, 3, 2];
    expect(groundFit([-1.2, 0, -2, 1.2, 3, 2], coded).ok).toBe(false);
    const fit = groundFit([-1.1, 0, -2, 1.1, 3, 2], coded);
    expect(fit.ok).toBe(true);
    expect(fit.scale[0]).toBeCloseTo(1 / 1.1);
  });

  it('keeps the quarry cut out only while it is named a misfit', () => {
    const quarry = rows.find((row) => row.id === 'landmark/quarry_cut');
    expect(quarry, 'the quarry model is in the manifest').toBeDefined();
    expect(table.has('landmark/quarry_cut')).toBe(!('landmark/quarry_cut' in MISFITS));
  });
});

describe('soft dock laid along each site', () => {
  /** A dock model like dock.glb: 13.5 m of 0.5 m boards 1.9 m wide, deck top 1.95 m, a post every 2.5 m, a boat on the head. */
  function modelDock(): { geometry: THREE.BufferGeometry; name: string }[] {
    const boards: THREE.BufferGeometry[] = [];
    for (let z = -6.7; z < 6.6; z += 0.5) boards.push(new THREE.BoxGeometry(1.9, 0.07, 0.47).translate(0, 1.915, z + 0.25));
    const posts: THREE.BufferGeometry[] = [];
    for (let z = -5; z <= 6; z += 2.5) for (const side of [-0.9, 0.9]) posts.push(new THREE.BoxGeometry(0.17, 2.7, 0.17).translate(side, 1.35, z));
    const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
      const all = list.map((geometry) => geometry.toNonIndexed());
      const out = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) {
        const size = all[0].getAttribute(name).itemSize;
        out.setAttribute(name, new THREE.Float32BufferAttribute(all.flatMap((geometry) => [...(geometry.getAttribute(name).array as Float32Array)]), size));
      }
      return out;
    };
    return [
      { geometry: merge(boards), name: 'deck' },
      { geometry: merge(posts), name: 'posts' },
      { geometry: new THREE.BoxGeometry(1.3, 0.45, 3.8).translate(-1.2, 2.2, 5.8).toNonIndexed(), name: 'boat' },
    ];
  }

  /** A skids model like dock_skids.glb: two timbers 0.3 m wide either side of x = -1.4, sloping, a crib, a pointer. */
  function modelSkids(): { geometry: THREE.BufferGeometry; name: string }[] {
    const timbers = [-1, 1].map((side) => new THREE.BoxGeometry(0.3, 0.16, 14.8).rotateX(0.05).translate(-1.4 + side * 1.1, 1.2, 0).toNonIndexed());
    const merged = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) merged.setAttribute(name, new THREE.Float32BufferAttribute([...timbers[0].getAttribute(name).array, ...timbers[1].getAttribute(name).array], timbers[0].getAttribute(name).itemSize));
    return [
      { geometry: merged, name: 'skids' },
      { geometry: new THREE.BoxGeometry(2.4, 0.5, 1.8).translate(-1.4, 0.4, 3).toNonIndexed(), name: 'crib' },
      { geometry: new THREE.BoxGeometry(1.2, 0.6, 6).translate(-1.4, 1.6, -1).toNonIndexed(), name: 'pointer' },
    ];
  }

  it.each(ISLANDS.flatMap((island) => island.landmarks.filter((landmark) => landmark.kind === 'dock').map((landmark) => [island.id, island, landmark] as const)))('%s: the drawn deck runs the coded dock\'s length, on its planks', (_id, island, landmark) => {
    const coded = landmarkGeometryAt(island, landmark);
    const skids = island.landmarks.some((other) => other.kind === 'boathouse');
    const [band, width] = skids ? [[0.85, 1.5] as const, 0.2] : [[0, 1.0] as const, 0.6];
    const profile = deckProfile(coded, band, width, 0, skids ? 0.45 : Infinity)!;
    const laid = layDock(skids ? modelSkids() : modelDock(), coded, skids ? 'skids' : 'plain');
    expect(laid).not.toBeNull();
    const deck = laid!.find((part) => part.name === (skids ? 'skids' : 'deck'))!.geometry;
    deck.computeBoundingBox();
    // From the bank to the end of the head, within half a metre.
    expect(Math.abs(deck.boundingBox!.min.z - profile.start)).toBeLessThan(0.5);
    expect(Math.abs(deck.boundingBox!.max.z - profile.end)).toBeLessThan(0.5);
    // Every metre of the coded walk, the drawn top is the coded top: within 10 cm on the plain dock; the skids are hewn
    // timbers each its own thickness, sagging and lapped by hand, so within 20 cm and 8 cm on the mean.
    // (The laid surface is split into pieces a metre long at most, some narrower across: any up-facing piece counts.)
    const drawn = deckProfile(deck, band, 0.05, 0, skids ? 0.45 : Infinity)!;
    const off: number[] = [];
    for (let z = profile.start + 0.5; z < profile.end - 2.5; z += 1) off.push(Math.abs(drawn.top(z) - profile.top(z)));
    expect(Math.max(...off), off.map((value) => value.toFixed(2)).join(" ")).toBeLessThan(skids ? 0.2 : 0.1);
    expect(off.reduce((sum, value) => sum + value, 0) / off.length).toBeLessThan(skids ? 0.08 : 0.05);
    // A one-off thing sits once (the plain dock's boat at the head).
    const boat = laid!.find((part) => part.name === (skids ? 'pointer' : 'boat'))!.geometry;
    boat.computeBoundingBox();
    expect(boat.boundingBox!.max.z - boat.boundingBox!.min.z).toBeCloseTo(skids ? 6 : 3.8, 3);
    if (!skids) {
      expect(boat.boundingBox!.max.z).toBeGreaterThan(profile.end - 2);
    }
  });
});
