/**
 * Every model the game ships is drawn: the fit check (`table.ts` `groundFit`) refuses, at run time only, an exact
 * prop, node or landmark whose ground is more than 15% off its coded shape's, and the stand-in is drawn instead with
 * no more than a console line. This reads the shipped manifest (`public/soft/models.json`) and fails on any exact
 * model that would be refused, so a refusal is seen here first. A model meant to be left out is named in `MISFITS`.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { landmarkGeometry } from '../../../src/look/landmarks.ts';
import { nodeGeometry } from '../../../src/look/nodes.ts';
import { finePropLibrary } from '../../../src/look/props.ts';
import { MISFITS, buildTable, fitsByGround, groundFit } from '../../../src/look/soft/table.ts';
import type { Box6, ModelRow } from '../../../src/look/soft/table.ts';
import type { LandmarkKind, NodeTypeId } from '../../../src/data/index.ts';

// No Node typings in this project: the one Node module needed is asked for by a plain string.
const { readFileSync } = (await import('node:fs' as string)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const shipped = JSON.parse(readFileSync(new URL('../../../public/soft/models.json', import.meta.url), 'utf8')) as ModelRow[];

/** The coded shape's box for an id, measured as the soft look measures it at run time (`dress.ts` `fitFor`). */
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
  const full = (geometry.userData.full as THREE.BufferGeometry | undefined) ?? geometry;
  full.computeBoundingBox();
  const box = full.boundingBox!;
  return [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
}

/** Each exact model fitted by ground, as the game's table takes them from the shipped rows. */
function refusals(rows: readonly ModelRow[]): string[] {
  const out: string[] = [];
  for (const [id, entry] of buildTable(rows)) {
    if (!entry.exact || !fitsByGround(id)) continue;
    const coded = codedBox(id);
    if (!coded) {
      out.push(`${id}: no coded shape to fit to`);
      continue;
    }
    if (!entry.row.box || entry.row.box.length !== 6) {
      out.push(`${id}: no box in the manifest`);
      continue;
    }
    const fit = groundFit(entry.row.box, coded);
    if (!fit.ok) out.push(`${id} (${entry.row.file}): ground ${fit.ratios.map((ratio) => `${ratio.toFixed(2)}x`).join(' by ')} its coded shape's`);
  }
  return out;
}

describe('the shipped models are all drawn', () => {
  it('the manifest has exact props, nodes and landmarks', () => {
    const exact = [...buildTable(shipped)].filter(([id, entry]) => entry.exact && fitsByGround(id));
    expect(exact.length).toBeGreaterThan(40);
  });

  it('no exact model in the shipped manifest would be refused by the fit check', () => {
    expect(refusals(shipped)).toEqual([]);
  });

  it('a model left out on purpose is named in MISFITS with its reason', () => {
    for (const [id, why] of Object.entries(MISFITS)) expect(why.length, id).toBeGreaterThan(10);
  });

  it('sees a refusal: the farmhouse made 1.3x wide', () => {
    const wide = shipped.map((row) => (row.id === 'landmark/farmhouse' && row.box ? { ...row, box: [row.box[0] * 1.3, row.box[1], row.box[2], row.box[3] * 1.3, row.box[4], row.box[5]] } : row));
    expect(refusals(wide)).toEqual([expect.stringMatching(/^landmark\/farmhouse \(farmhouse\.glb\): ground 1\.\d\dx by /)]);
  });
});
