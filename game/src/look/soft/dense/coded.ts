/**
 * The undergrowth's own coded shapes: what has no model (flowers, fireweed, moss, lily pads, an old fire's ash, a cut
 * stump), and the stand-in for a kind whose model is missing (a build without the models). Each is a few dozen
 * triangles at most, coloured by vertex, base at y = 0, about a metre across or less; the instance's own colour
 * (`setColorAt`) tints it.
 */
import * as THREE from 'three';
import { seededRandom } from '../../../sim/index.ts';

export type CodedShape = 'tuft' | 'flowers' | 'fireweed' | 'moss' | 'lily' | 'ash' | 'stump' | 'lump' | 'fan';

type Builder = { positions: number[]; colours: number[] };

function triangle(out: Builder, a: number[], b: number[], c: number[], colour: THREE.Color, shadeTip = 1): void {
  out.positions.push(...a, ...b, ...c);
  out.colours.push(colour.r * 0.82, colour.g * 0.82, colour.b * 0.82, colour.r * 0.82, colour.g * 0.82, colour.b * 0.82);
  out.colours.push(colour.r * shadeTip, colour.g * shadeTip, colour.b * shadeTip);
}

/** Crossed blades leaning out, `tall` metres, `blades` of them. */
function blades(out: Builder, random: () => number, count: number, tall: number, colour: THREE.Color, width = 0.03): { tips: number[][] } {
  const tips: number[][] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2 + random();
    const lean = 0.06 + random() * 0.14;
    const height = tall * (0.65 + random() * 0.6);
    const cx = Math.cos(angle) * 0.05;
    const cz = Math.sin(angle) * 0.05;
    const tip = [cx + Math.cos(angle) * lean, height, cz + Math.sin(angle) * lean];
    const shade = 0.85 + random() * 0.3;
    const tint = colour.clone().multiplyScalar(shade);
    triangle(out, [cx - width * Math.sin(angle), 0, cz + width * Math.cos(angle)], [cx + width * Math.sin(angle), 0, cz - width * Math.cos(angle)], tip, tint, 1.22);
    tips.push(tip);
  }
  return { tips };
}

/** A flat, ragged patch lying on the ground: `points` round a middle, radius about `radius`. */
function patch(out: Builder, random: () => number, points: number, radius: number, colour: THREE.Color, height = 0.03, rim = 0.6): void {
  const ring: number[][] = [];
  for (let index = 0; index < points; index += 1) {
    const angle = (index / points) * Math.PI * 2;
    const reach = radius * (0.65 + random() * 0.45);
    ring.push([Math.cos(angle) * reach, 0.005, Math.sin(angle) * reach]);
  }
  const middle = [0, height, 0];
  for (let index = 0; index < points; index += 1) {
    const next = ring[(index + 1) % points];
    out.positions.push(...middle, ...next, ...ring[index]);
    out.colours.push(colour.r, colour.g, colour.b, colour.r * rim, colour.g * rim, colour.b * rim, colour.r * rim, colour.g * rim, colour.b * rim);
  }
}

/** A low faceted lump: a squashed eight-sided cone, `radius` across, `tall` high. */
function lump(out: Builder, random: () => number, radius: number, tall: number, colour: THREE.Color, sides = 7): void {
  const ring: number[][] = [];
  for (let index = 0; index < sides; index += 1) {
    const angle = (index / sides) * Math.PI * 2;
    const reach = radius * (0.75 + random() * 0.35);
    ring.push([Math.cos(angle) * reach, tall * (0.2 + random() * 0.25), Math.sin(angle) * reach]);
  }
  const top = [radius * 0.1 * (random() - 0.5), tall, radius * 0.1 * (random() - 0.5)];
  for (let index = 0; index < sides; index += 1) {
    const a = ring[index];
    const b = ring[(index + 1) % sides];
    out.positions.push(...top, ...b, ...a);
    out.colours.push(colour.r * 1.1, colour.g * 1.1, colour.b * 1.1, colour.r * 0.85, colour.g * 0.85, colour.b * 0.85, colour.r * 0.85, colour.g * 0.85, colour.b * 0.85);
    out.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], b[0] * 1.08, 0, b[2] * 1.08, a[0], a[1], a[2], b[0] * 1.08, 0, b[2] * 1.08, a[0] * 1.08, 0, a[2] * 1.08);
    for (let corner = 0; corner < 6; corner += 1) out.colours.push(colour.r * 0.7, colour.g * 0.7, colour.b * 0.7);
  }
}

const built = new Map<CodedShape, THREE.BufferGeometry>();

/** The geometry of a coded shape, made once. */
export function codedGeometry(shape: CodedShape): THREE.BufferGeometry {
  const known = built.get(shape);
  if (known) return known;
  const out: Builder = { positions: [], colours: [] };
  const random = seededRandom(shape.length * 7919 + shape.charCodeAt(0));
  let flatNormals = true;
  switch (shape) {
    case 'tuft': {
      // A patch of short grass: some thirty blades over half a metre, dark at the root and pale at the tip, so a
      // carpet of them reads on the lawn as a sward, not as weeds.
      const root = new THREE.Color('#557632');
      const tipColour = new THREE.Color('#aabd60');
      for (let index = 0; index < 30; index += 1) {
        const angle = random() * Math.PI * 2;
        const lean = 0.03 + random() * 0.1;
        const spot = Math.sqrt(random()) * 0.5;
        const height = 0.12 + random() * random() * 0.3;
        const cx = Math.cos(index * 2.4) * spot;
        const cz = Math.sin(index * 2.4) * spot;
        const width = 0.017;
        out.positions.push(cx - width * Math.sin(angle), 0, cz + width * Math.cos(angle), cx + width * Math.sin(angle), 0, cz - width * Math.cos(angle), cx + Math.cos(angle) * lean, height, cz + Math.sin(angle) * lean);
        const shade = 0.85 + random() * 0.25;
        out.colours.push(root.r, root.g, root.b, root.r, root.g, root.b, tipColour.r * shade, tipColour.g * shade, tipColour.b * shade);
      }
      break;
    }
    case 'flowers': {
      const { tips } = blades(out, random, 7, 0.32, new THREE.Color('#6f8f3a'));
      // White heads: the instance's colour makes them yellow, mauve or pink; the stalks take the same tint, faintly.
      const head = new THREE.Color('#f4f0ea');
      for (const [x, y, z] of tips) {
        const r = 0.04;
        out.positions.push(x - r, y, z, x + r, y, z, x, y + r * 1.4, z, x, y, z - r, x, y, z + r, x, y + r * 1.4, z);
        for (let corner = 0; corner < 6; corner += 1) out.colours.push(head.r, head.g, head.b);
      }
      break;
    }
    case 'fireweed': {
      // Tall stalks with a magenta spike: the first thing to grow back after a fire, and on any cleared ground.
      const stalk = new THREE.Color('#5f7a34');
      const bloom = new THREE.Color('#c8508f');
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2 + random();
        const out1 = 0.05 + random() * 0.12;
        const x = Math.cos(angle) * out1;
        const z = Math.sin(angle) * out1;
        const tall = 0.7 + random() * 0.45;
        triangle(out, [x - 0.025, 0, z], [x + 0.025, 0, z], [x, tall * 0.62, z], stalk, 1.1);
        // Two leaves.
        triangle(out, [x, tall * 0.25, z], [x + 0.16 * Math.cos(angle + 1), tall * 0.32, z + 0.16 * Math.sin(angle + 1)], [x, tall * 0.4, z], stalk, 1.15);
        // The spike: two crossed blades of bloom.
        out.positions.push(x - 0.045, tall * 0.58, z, x + 0.045, tall * 0.58, z, x, tall, z, x, tall * 0.58, z - 0.045, x, tall * 0.58, z + 0.045, x, tall, z);
        for (let corner = 0; corner < 6; corner += 1) out.colours.push(bloom.r * (corner % 3 === 2 ? 1.15 : 0.9), bloom.g, bloom.b);
      }
      break;
    }
    case 'moss': {
      // Moss: a few low cushions together, dark green, rounded enough to catch the light.
      const cushion = new THREE.Color('#47662a');
      // Five cushions of four sides (60 triangles): moss lies by the thousand, so each patch is kept light.
      for (let index = 0; index < 5; index += 1) {
        const angle = index * 2.3 + random();
        const out1 = index === 0 ? 0 : 0.12 + random() * 0.3;
        const before = out.positions.length;
        lump(out, random, 0.08 + random() * 0.08, 0.06 + random() * 0.05, cushion.clone().multiplyScalar(0.8 + random() * 0.35), 4);
        for (let at = before; at < out.positions.length; at += 3) {
          out.positions[at] += Math.cos(angle) * out1;
          out.positions[at + 2] += Math.sin(angle) * out1;
        }
      }
      flatNormals = false;
      break;
    }
    case 'lily': {
      // Three pads on the water, one with a white flower. Flat: they lie on the surface.
      const pad = new THREE.Color('#4f7a33');
      for (const [x, z, r] of [[0, 0, 0.22], [0.38, 0.12, 0.16], [-0.12, 0.34, 0.14]] as const) {
        const sides = 7;
        for (let index = 0; index < sides - 1; index += 1) {
          const a = (index / sides) * Math.PI * 2 + 0.4;
          const b = ((index + 1) / sides) * Math.PI * 2 + 0.4;
          out.positions.push(x, 0, z, x + Math.cos(b) * r, 0, z + Math.sin(b) * r, x + Math.cos(a) * r, 0, z + Math.sin(a) * r);
          for (let corner = 0; corner < 3; corner += 1) out.colours.push(pad.r * (corner === 0 ? 1.1 : 0.9), pad.g * (corner === 0 ? 1.1 : 0.9), pad.b);
        }
      }
      const petal = new THREE.Color('#f4f1e8');
      out.positions.push(-0.05, 0.01, 0, 0.05, 0.01, 0, 0, 0.07, 0, 0, 0.01, -0.05, 0, 0.01, 0.05, 0, 0.07, 0);
      for (let corner = 0; corner < 6; corner += 1) out.colours.push(petal.r, petal.g, petal.b);
      break;
    }
    case 'ash':
      // An old fire: a dark ring of ash with a few black ends of wood.
      patch(out, random, 9, 0.75, new THREE.Color('#3a3530'), 0.03, 0.75);
      for (let index = 0; index < 4; index += 1) {
        const angle = random() * Math.PI * 2;
        const x = Math.cos(angle) * 0.25;
        const z = Math.sin(angle) * 0.25;
        const ex = Math.cos(angle + 0.3) * 0.35;
        const ez = Math.sin(angle + 0.3) * 0.35;
        const black = new THREE.Color('#1c1a18');
        out.positions.push(x, 0.06, z, x + ex, 0.04, z + ez, x + ex * 0.9, 0.11, z + ez * 0.9);
        for (let corner = 0; corner < 3; corner += 1) out.colours.push(black.r, black.g, black.b);
      }
      break;
    case 'stump': {
      // A cut stump: eight sides, grey bark, a pale cut face.
      const bark = new THREE.Color('#5a4a3a');
      const face = new THREE.Color('#b39a76');
      const sides = 8;
      const r = 0.2;
      const tall = 0.28;
      for (let index = 0; index < sides; index += 1) {
        const a = (index / sides) * Math.PI * 2;
        const b = ((index + 1) / sides) * Math.PI * 2;
        const lean = 0.02 * Math.cos(a);
        out.positions.push(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r * 1.25, Math.cos(b) * r * 1.25, 0, Math.sin(b) * r * 1.25, Math.cos(b) * r, tall + lean, Math.sin(b) * r);
        out.positions.push(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r * 1.25, Math.cos(b) * r, tall + lean, Math.sin(b) * r, Math.cos(a) * r, tall + lean, Math.sin(a) * r);
        const shade = 0.75 + 0.3 * Math.max(0, Math.cos(a - 0.8));
        for (let corner = 0; corner < 6; corner += 1) out.colours.push(bark.r * shade, bark.g * shade, bark.b * shade);
        out.positions.push(0, tall + 0.01, 0, Math.cos(b) * r, tall + 0.01, Math.sin(b) * r, Math.cos(a) * r, tall + 0.01, Math.sin(a) * r);
        for (let corner = 0; corner < 3; corner += 1) out.colours.push(face.r, face.g, face.b);
      }
      flatNormals = false;
      break;
    }
    case 'lump':
      lump(out, random, 0.4, 0.35, new THREE.Color('#8a877d'));
      flatNormals = false;
      break;
    case 'fan': {
      // A fern's or a bush's stand-in: leaves fanned out low from the middle.
      const leaf = new THREE.Color('#4d7a2c');
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2 + random() * 0.4;
        const reach = 0.45 + random() * 0.2;
        const tipX = Math.cos(angle) * reach;
        const tipZ = Math.sin(angle) * reach;
        const side = 0.12;
        triangle(out, [0, 0.05, 0], [Math.cos(angle + 0.5) * side + tipX * 0.5, 0.32, Math.sin(angle + 0.5) * side + tipZ * 0.5], [tipX, 0.18, tipZ], leaf, 1.2);
        triangle(out, [0, 0.05, 0], [tipX, 0.18, tipZ], [Math.cos(angle - 0.5) * side + tipX * 0.5, 0.3, Math.sin(angle - 0.5) * side + tipZ * 0.5], leaf, 1.1);
      }
      break;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.colours, 3));
  geometry.computeVertexNormals();
  if (flatNormals) {
    // Blades, pads and patches take the light of the ground they stand on: their normals point up.
    const normal = geometry.getAttribute('normal');
    for (let index = 0; index < normal.count; index += 1) normal.setXYZ(index, 0, 1, 0);
  }
  geometry.computeBoundingSphere();
  built.set(shape, geometry);
  return geometry;
}

/** Triangles of a coded shape. */
export function codedTriangles(shape: CodedShape): number {
  return codedGeometry(shape).getAttribute('position').count / 3;
}
