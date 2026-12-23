import * as THREE from 'three';
import { DRAW_CARRY } from '../data/falls.ts';
import type { Falls } from '../data/falls.ts';
import { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { THIN, rng } from './b2/geo.js';
import { blaze } from './gate.ts';

// Local x runs up the river, z along the lip. The same curve carries the
// sheets and the white streaks, which accelerate as they fall.
export function buildFalls(f: Falls) {
  const group = new THREE.Group();
  group.name = f.name;
  const rock = new Brush(217);
  const random = rng(f.span);
  const granite = new THREE.DodecahedronGeometry(1);
  const stone = ['#565354', '#716762', '#554e48', '#857b6e', '#434848', '#716861'];
  const slab = (x: number, z: number, top: number, length: number, width: number) => {
    rock.add(granite, stone[Math.floor(random() * stone.length)], {
      pos: [x, top * .36 - .4, z], scale: [length, top * .76 + .6, width],
      rot: [random() * .31, random() * .64, random() * .21], kind: KIND.STONE,
    });
  };
  const draw = f.carry === DRAW_CARRY;
  const runs = draw ? [[-33, -19], [-16, 5], [8, 25]] : [[-10, 2], [3, 10]];
  const crest = (z: number) => f.height + .48 * Math.sin(.32 * z) + .11 * Math.cos(1.6 * z);
  const lip = (z: number) => -3.7 + .65 * Math.sin(.51 * z) + .14 * Math.cos(z * 1.8);
  const drop = (z: number, t: number) => new THREE.Vector3(
    lip(z) - 5.8 * t, crest(z) * (1 - t * t), z);
  // Broken granite at the head and foot. Leave wide, uneven tongues of
  // turquoise between the higher rock spurs.
  for (let z = -f.span + 2; z <= f.span; z += 2.4) {
    const inFlow = runs.some(([a, b]) => z > a && z < b);
    slab(.6, z, crest(z) * (inFlow ? .79 : 1.05), 5, 3.7);
    slab(6.8, z, crest(z) * (.48 + random() * .53), 5.8, 3.6);
    slab(10, z, .8 + random() * 2.6, 3.4, 3.6);
    if (!inFlow) {
      slab(-3.7, z, crest(z) * (.94 + random() * .37), 4.8, 3.9);
      slab(-7.6, z, 1.2 + random() * 3.2, 4.1, 3.1);
    }
    if (random() < .46) slab(-9, z, .35 + random() * 1.6, 2 + random(), 1.5 + random());
  }
  granite.dispose();
  const spray = new Brush(816);
  const flecks: { start: number; end: number; z: number; phase: number; speed: number; splash: boolean }[] = [];
  const tones = ['#337c87', '#5099a0', '#79b5b7', '#94cbca', '#b9dfd9', '#d9f2e8', '#f7fff6'];
  for (const [a, b] of runs) {
    const columns = Math.ceil((b - a) * 5);
    const ribbons = Array.from({ length: columns + 1 }, (_, i) => {
      const z = a + (b - a) * i / columns;
      const h = crest(z);
      return [
        new THREE.Vector3(8, -.4, z), new THREE.Vector3(6, h * .72, z),
        new THREE.Vector3(3, h * .94, z), new THREE.Vector3(-1, h, z),
        ...Array.from({ length: 12 }, (_, j) => drop(z, j / 10)),
      ];
    });
    // Dark folds, finer bright threads and an irregular aerated edge.
    const palette = ribbons.map((_, i) => 2.2 + 1.15 * Math.sin(i * .21) + .52 * Math.cos(i * .6) + random() * 1.3);
    rock.grid(ribbons, (i, j) => {
      const white = Math.max(0, (j - 8) * .65) + (j === 4 ? 1.6 : 0);
      const shade = palette[i] + white + Math.cos(j * .78 + i * .43) * .85 + random() * .65;
      return tones[Math.max(0, Math.min(6, Math.floor(shade)))];
    }, () => THIN, { kind: KIND.PLAIN });
    for (let i = 0; i < columns * 2; i++) {
      const z = a + random() * (b - a);
      const splash = i % 2 === 0;
      const start = spray.p.length / 3;
      const foam = i % 3 ? '#fbfff3' : '#c0ede5';
      if (splash) {
        const x = lip(z) - 5.1 - random() * 1.5;
        rock.sphere(1, foam, { pos: [x, .17, z], scale: [1.1 + random(), .2 + random() * .86, .66], id: THIN, glow: .45 }, 6);
        rock.sphere(1, '#b7e5db', { pos: [x - 1 - random() * 3, .08, z], scale: [.32 + random() * .64, .06, .23], id: THIN }, 5);
        spray.sphere(.07 + random() * .19, foam, { id: THIN, glow: .7 }, 4);
      } else {
        spray.beam([0, 0, 0], [-.39, -.6 - random() * 1.1, 0], .04 + random() * .1, foam,
          { id: THIN, glow: .65, r2: .018 }, 4);
      }
      flecks.push({ start, end: spray.p.length / 3, z, splash, phase: random(), speed: .73 + random() * .32 });
    }
  }
  const terrain = rock.mesh();
  const motion = spray.mesh();
  terrain.position.set(f.x, 0, f.z);
  terrain.rotation.y = f.angle;
  motion.position.copy(terrain.position);
  motion.rotation.copy(terrain.rotation);
  motion.geometry.boundingSphere = terrain.geometry.boundingSphere!.clone();
  const positions = motion.geometry.getAttribute('position') as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const signs = new Brush(592);
  blaze(signs, f.carry, false);
  blaze(signs, f.carry, true);
  group.add(terrain, motion, signs.mesh());

  let lastTime = -1;
  function update(time: number) {
    if (time === lastTime) return;
    lastTime = time;
    for (const p of flecks) {
      const t = (time * p.speed + p.phase) % 1;
      const x = lip(p.z) - (p.splash ? 5.8 + t * 3.8 : 5.8 * t + .29);
      const y = p.splash ? .35 + 5.6 * t * (1 - t) : crest(p.z) * (1 - t * t);
      const size = Math.min(1, t * 10, (1 - t) * 10);
      for (let i = p.start; i < p.end; i++) {
        positions.setXYZ(i, x + spray.p[3 * i] * size, y + spray.p[3 * i + 1] * size, p.z + spray.p[3 * i + 2] * size);
      }
    }
    positions.needsUpdate = true;
  }
  return { group, update, site: f };
}
