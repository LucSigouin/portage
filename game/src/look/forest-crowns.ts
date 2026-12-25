import * as THREE from 'three';
import { KIND } from './b2/detail.js';
import { Builder } from './b2/geo.js';
import { distantTree } from './art/nature.js';

/** A lopsided birch crown, or two windswept tiers over a longer pine
 * trunk. Fold two rings around each clump to give the sky a broken edge. */
function simpleTree(birch: boolean): THREE.BufferGeometry {
  const b = new Builder(794);
  const h = birch ? 5 : 6.1;
  b.add(new THREE.ConeGeometry(.16, h + .3, 4, 1, true), birch ? '#efe1bb' : '#614530',
    { pos: [0, (h - .3) / 2, 0], kind: birch ? KIND.BIRCH : KIND.BARK });

  function crown(x: number, y: number, w: number, r: number, count: number, colour: string) {
    const points = [x - .14 * w, y - r, 0, x + .27 * w, y + r, 0];
    const indices = [];
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count + y;
      const c = Math.cos(a), s = Math.sin(a);
      const width = w * (.85 + .24 * b.rand());
      points.push(x + width * c, y + r * (-.52 + .27 * s), width * s);
      points.push(x + w * (.12 + .72 * c - .32 * s), y + r * (.42 + .32 * c), w * (.72 * s + .32 * c));
      const j = 2 + i * 2, k = 2 + ((i + 1) % count) * 2;
      indices.push(0, j, k, j, j + 1, k, k, j + 1, k + 1, j + 1, 1, k + 1);
    }
    const shell = new THREE.BufferGeometry();
    shell.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    shell.setIndex(indices);
    shell.computeVertexNormals();
    b.add(shell, colour, { kind: birch ? KIND.LEAF : KIND.NEEDLE });
  }
  if (birch) crown(0, 4.49, 2.08, 1.91, 6, '#d19a38');
  else {
    crown(.39, 4.66, 2.28, 1.14, 3, '#36594a');
    crown(-.23, 6.16, 1.98, 1.29, 3, '#54744e');
  }
  return b.geometry();
}

/** Keep a single instanced draw for the whole near forest. Each extra instance
 * draws another strip of the same length as a basic tree. A texture row holds
 * that strip's vertices, three RGBA texels per vertex. Empty triangles at the
 * end collapse to the root. No external assets or per-frame geometry builds. */
export const CROWN_ROWS = 4096;
export const CROWN_RANGE = 94;

export function crownAtlas(triangles: number) {
  const columns = triangles * 3;
  let rows = 0;
  const store = (geometry: THREE.BufferGeometry, kind: 'pine' | 'birch' | 'spruce' | 'simple') => {
    geometry.computeBoundingBox();
    const first = rows;
    const count = Math.ceil(geometry.attributes.position.count / columns);
    rows += count;
    return { geometry, first, count, kind };
  };
  const simple = [store(simpleTree(false), 'simple'), store(simpleTree(true), 'simple')];
  const models = (['spruce', 'spruce', 'spruce', 'spruce', 'pine', 'birch'] as const).map((kind, i) => {
    const builder = new Builder(300 + i);
    distantTree(builder, kind, kind === 'spruce' ? i : 0, false, true);
    return store(builder.geometry(), kind);
  });
  const data = new Float32Array(columns * rows * 12);
  for (const { geometry, kind, first } of [...simple, ...models]) {
    const { position, normal, aColor, aInfo, aTex } = geometry.attributes;
    const height = kind === 'simple' ? 1 : (kind === 'birch' ? 6.4 : 7.45) / geometry.boundingBox!.max.y;
    const width = height * (kind === 'simple' ? 1 : kind === 'birch' ? .85 : kind === 'pine' ? .86 : 1.07);
    for (let v = 0; v < position.count; v++) {
      const offset = (first * columns + v) * 12;
      // Painted tips use the two spare channels for UVs. A negative
      // ink code distinguishes them from the opaque branches.
      const painted = aTex.getZ(v) > 99;
      data.set([position.getX(v) * width, position.getY(v) * height, position.getZ(v) * width, painted ? -1 - aTex.getX(v) : aInfo.getX(v),
        normal.getX(v), normal.getY(v), normal.getZ(v), aInfo.getZ(v),
        aColor.getX(v), aColor.getY(v), aColor.getZ(v), painted ? aTex.getY(v) : aTex.getW(v)], offset);
    }
    geometry.dispose();
  }
  const texture = new THREE.DataTexture(data, columns * 3, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return { texture, models: models.map(({ first, count }) => ({ first, count })) };
}

/** Use continuous patches across tile edges. A few golden birches mark a
 * moist hollow, with open pine crowns among the four black spruce forms. */
export function crownKind(x: number, z: number): number {
  const seed = Math.abs(Math.sin(x * 5 + z * 2.5) * 1052) % 1;
  const wet = Math.sin(z * .18 + x * .14) + .28 * Math.sin(x * .071 - z * .093);
  if (wet > .61 && seed < .63) return 5;
  if (seed > .84) return 4;
  return Math.floor(seed * 4.7);
}
