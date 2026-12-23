import * as THREE from 'three';
import type { GameState } from '../sim/types.ts';
import type { Reach } from '../data/river.ts';
import {
  shoal,
  granite,
  birch,
  burn,
  marsh,
  cedar,
  snag,
  trestle,
  chimney,
  chute,
  tower,
  field,
  creek,
} from '../data/river.ts';
import { KIND } from './b2/detail.js';
import { lily, lodge } from './art/places/dam.js';
import { winch } from './art/places/machinery.js';
import { redBoat } from './art/red-canoe.js';
import { places } from './art/places/index.js';
import { inkMaterial } from './b2/palette.js';
import { birch as drawBirch, distantTree } from './art/nature.js';
import { crag, tuft } from './art/shore.js';
import { spruce, snag as drownedTree } from './b2/flora.js';
import { THIN } from './b2/geo.js';
import type { Triple } from './b2/geo.js';
import { falls, floor, part, pine, riverSites, rock, site } from './river-art.ts';
import type { Site, Scene } from './river-art.ts';
import { wildlifeSites } from './river-life.ts';

const bark = '#68432d',
  wood = '#916947';
function stand(r: Reach, charred: boolean, s: Scene) {
  part(s, (b) => {
    const a = b.rand;
    for (let i = 0; i < 34; i++) {
      const x = 45 * a() - 22.5,
        z = -a() * 14,
        y = floor(r, x, z),
        h = 4 + a() * 9;
      if (y < -0.16) continue;
      if (!charred) {
        const scale = h / 6.3;
        b.root = new THREE.Matrix4()
          .makeRotationY(a() * 6.28)
          .scale(new THREE.Vector3(scale, scale, scale))
          .setPosition(x, y - 0.14, z);
        if (z > -4 && i % 2 === 0) drawBirch(b);
        else distantTree(b, 'birch', 1);
        b.root = null;
      } else {
        const lean = (a() - 0.5) * 3.8;
        const top: Triple = [x + lean, y + h, z + 0.64];
        b.beam([x, y - 0.4, z], top, 0.14 + a() * 0.1, '#483633', { r2: 0.053, kind: KIND.BARK });
        b.beam(top, [x + lean + 0.05, y + h + 0.32, z + 0.61], 0.063, '#d4b787', { r2: 0.01 });
        for (let j = 0; j < 12; j++) {
          const f = 0.25 + a() * 0.7,
            dx = (a() - 0.5) * 3.9,
            dz = (a() - 0.5) * 2.7;
          const tip: Triple = [x + lean * f + dx, y + h * f + a() * 1.2, z + 0.64 * f + dz];
          b.beam([x + lean * f, y + h * f, z + 0.64 * f], tip, 0.071, '#352934', { r2: 0.018 });
          if (j % 2) b.beam(tip, [tip[0] + dx * 0.29, tip[1] + 0.46, tip[2] - 0.17], 0.021, '#312a2e', { r2: 0.003 });
        }
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = a() * 44 - 22,
        z = a() * 8 - 7,
        y = floor(r, x, z);
      if (y < -0.12) continue;
      if (i % 3 === 1) rock(b, x, z, 0.44 + a() * 1.33, 0.28 + a(), y);
      else spruce(b, x, y - 0.12, z, charred ? 1 + a() * 2 : 3 + a() * 4, a);
    }
    // Sedge and little spires of fireweed, punctuated by open ground.
    for (let i = 0; i < 120; i++) {
      const x = (a() - 0.5) * 43,
        z = a() * 9 - 6,
        y = floor(r, x, z);
      if (y < -0.09) continue;
      tuft(b, [x, y - 0.05, z], 1.3 + a() * 2.6, a() * 6);
      if (charred && i % 3 !== 0)
        for (let k = 0; k < 4; k++) {
          const xx = x + a() * 0.53,
            zz = z + a() * 0.3,
            h = 0.46 + a() * 1.03;
          b.beam([xx, y - 0.15, zz], [xx - 0.13, y + h, zz], 0.022, '#666f37', { r2: 0.007, id: THIN });
          for (let j = 0; j < 6; j++)
            b.sphere(
              0.061,
              j < 3 ? '#b83f5a' : '#e9878a',
              {
                pos: [xx - 0.09 + 0.043 * Math.sin(j * 2.5), y + h - 0.32 + 0.064 * j, zz],
                scale: [1, 0.83, 0.86],
                id: THIN,
                glow: 0.13,
              },
              4,
            );
        }
    }
  });
}

function wetland(s: Scene) {
  part(s, (b) => {
    const a = b.rand;
    b.root = new THREE.Matrix4().makeTranslation(-3, 0, 3);
    lodge(b);
    b.root = null;
    for (let i = 0; i < 14; i++) {
      const x = a() * 31 - 15;
      if (x < 1 && x > -6) continue;
      drownedTree(b, x, a() * 8 - 2, 1.4 + a() * 4, a);
    }
    for (let i = 0; i < 16; i++) {
      const x = a() * 33 - 16,
        z = 1 + a() * 10;
      for (let j = 0; j < 15; j++)
        lily(b, x + (a() - 0.5) * 6, z + (a() - 0.5) * 3, 0.13 + a() * 0.23, a() * 6.28, a() < 0.085);
    }
    for (let i = 0; i < 62; i++) {
      const x = a() * 34 - 17,
        z = 2 + a() * 4;
      if (Math.abs(x + 1) < 6) continue;
      tuft(b, [x, -0.08, z], 2 + a() * 3, a() * 6.28);
      for (let j = 0; j < 3; j++) {
        const y = 0.57 + a() * 0.85;
        b.beam([x, -0.1, z], [x + 0.17 * j, y, z + 0.08 * j], 0.014, '#7b813d', { id: THIN });
        b.beam([x + 0.17 * j, y, z + 0.08 * j], [x + 0.18 * j, y + 0.24, z + 0.08 * j], 0.032, '#884028');
      }
    }
  });
  const lights = part(s, (b) => {
    for (let i = 0; i < 140; i++)
      b.sphere(
        0.022 + b.rand() * 0.037,
        '#fff98b',
        { pos: [b.rand() * 28 - 14, b.rand() ** 2 * 3 + 0.4, b.rand() * 11], glow: 1, id: THIN },
        5,
      );
  });
  s.animate.push((t) => {
    lights.visible = t % 1440 > 1110 || t % 1440 < 310;
    lights.position.set(Math.sin(t * 0.76), Math.sin(t) * 0.22, Math.cos(t * 0.44));
  });
}

function relic(s: Scene, r: Reach, kind: string) {
  part(s, (b) => {
    const a = b.rand,
      y = floor(r, 0, -2);
    const beam = (p: Triple, q: Triple, w = 0.19) => b.beam(p, q, w, bark, { kind: KIND.WOOD });
    if (kind === 'trestle') {
      for (let j = -3; j <= 3; j++) {
        const x = j * 6,
          top = 10 - Math.abs(j) * 0.68;
        for (const k of [-1, 1]) {
          beam([x + k * 2, -3, 2], [x + k, top, 2], 0.31);
          beam([x + k * 1.8, 0.61, 2], [x - k * 1.25, top * 0.78, 2], 0.18);
          beam([x + k * 2, -3, -0.8], [x + k, top, -0.8], 0.31);
        }
        b.box(4, 0.55, 4, wood, { pos: [x, top, 1], kind: KIND.WOOD });
        for (const k of [-1, 1]) {
          beam([x + k * 1.6, top * 0.37, 2], [x + k * 1.12, top * 0.9, -0.8], 0.11);
          for (const f of [0.31, 0.74, 0.96]) {
            b.box(3.97, 0.25, 0.19, wood, { pos: [x, top * f, 2.29], kind: KIND.WOOD });
            b.bolt(x + k * (2 - f), top * f, 2.39, '#3e3934', 0.081);
          }
        }
        if (j === 0 || j === 3) continue;
        for (const z of [0, 2]) beam([x, top + 0.37, z], [x + 6, top + (j < 0 ? 1.05 : -0.31), z], 0.28);
        for (let i = 0; i < 9; i++)
          b.box(0.35, 0.23, 3.8, bark, { pos: [x + i * 0.67, top + 0.65 + (j < 0 ? 1 : -1) * i * 0.073, 1] });
      }
      for (const z of [0, 2]) {
        b.plank([0, 10, z], [4.2, 4.8, z], 0.22, 0.38, '#5c4133', { kind: KIND.METAL });
        b.tube(
          [
            [-18, 8.7, z],
            [0, 10.88, z],
            [3, 9.2, z + 0.38],
            [6, 10.18, z],
            [18, 8.81, z],
          ],
          0.067,
          '#6d4033',
          { kind: KIND.METAL },
        );
      }
      for (let i = 0; i < 6; i++)
        b.box(0.24, 0.26, 3.5, bark, {
          pos: [0.62 * i, 10.1 - i * 0.78, 0.93],
          rot: [0.11, i * 0.072, -0.83],
          kind: KIND.WOOD,
        });
    }
    if (kind === 'tower') {
      const tower = new THREE.Mesh(places.fire_tower!(), inkMaterial);
      tower.rotation.y = Math.PI - 0.68;
      tower.position.set(0, y - 0.28, -2);
      s.group.add(tower);
      for (let i = 0; i < 28; i++) {
        const x = a() * 31 - 15,
          z = a() * 15 - 10,
          height = floor(r, x, z);
        if (Math.abs(x) > 4 && height > -0.12) spruce(b, x, height - 0.26, z, 2 + a() * 9, a);
      }
      rock(b, 0, -2, 4.8, 1.54, y - 1.64);
    }
    if (kind === 'chimney') {
      for (let j = 0; j < 19; j++) {
        const width = j < 6 ? 5 : 2.33;
        for (let i = 0; i < width; i++) {
          if (j < 4 && i > 0 && i < 4) continue;
          crag(
            b,
            [i - (Math.ceil(width) - 1) * 0.5 + a() * 0.14, y + j * 0.43 - 0.14, -2 + a() * 0.14],
            0.63,
            0.62,
            0.99,
            (a() - 0.5) * 0.24,
            ['#93746a', '#b9a18d', '#655b56'][Math.floor(a() * 3)],
            0.025,
            0,
            false,
          );
        }
      }
      for (let j = 0; j < 27; j++) rock(b, a() * 14 - 7, a() * 3 - 2, 0.35 + a() * 0.49, a() * 0.67, y);
    }
    if (kind === 'chute') {
      for (const k of [-1, 1]) {
        beam([k * 1.86, -1, -4], [k * 1.86, 7, -4], 0.23);
        beam([k * 1.86, 7, -4], [k * 1.86, -0.12, 9], 0.26);
        beam([k * 1.86, 8, -4], [k * 1.86, 0.88, 9], 0.16);
      }
      for (let j = 0; j < 27; j++)
        b.box(3.64, 0.22, 0.61, j % 3 ? wood : bark, {
          pos: [0, 7 - j * 0.27, j * 0.5 - 4],
          rot: [0.5, 0, 0],
          kind: KIND.WOOD,
        });
      b.root = new THREE.Matrix4().makeScale(1.64, 1.64, 1.64).setPosition(5.65, 0.09, 0.33);
      winch(b, [0, 0, 0], -0.81);
      b.root = null;
      for (const side of [-1, 1]) {
        beam([side * 1.8, -1, 3.6], [side * 1.8, 3.18, 3.6], 0.22);
        beam([side * 1.8, 0.18, 3.6], [side * 1.8, 6.6, -4], 0.17);
        beam([side * 1.8, 0.12, -4], [side * 1.8, 3.19, 3.6], 0.21);
        b.tube(
          [
            [side * 1.8, 7.3, -4],
            [side * 1.89, 3.4, 1.42],
            [side * 1.87, 0.6, 8],
          ],
          0.05,
          '#584b48',
          { kind: KIND.ROPE },
        );
      }
      for (let j = 0; j < 12; j++) {
        const x = a() * 26 - 13;
        if (Math.abs(x) > 3) spruce(b, x, floor(r, x, -5) - 0.18, -5 - a() * 3, 4 + a() * 10, a);
      }
      for (let i = 0; i < 13; i++) beam([-6 + a(), -1, i * 1.4], [-6 + a(), 1 + a(), i * 1.4], 0.28);
    }
    if (kind === 'wreck') {
      for (const side of [-1, 1]) {
        rock(b, side * 2.46, 1.6, 1.34, side > 0 ? 1.01 : 0.48);
        rock(b, side * 3.32, 2.1, 1.46, 0.38);
        for (let j = 0; j < 6; j++)
          tuft(b, [side * (1.9 + a()), side > 0 ? 0.93 : 0.43, 1.1 + a() * 0.74], 1.2 + a(), j);
      }
      // Keep the broken end just clear of the water and the exposed ribs visible.
      b.root = new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(0.17, Math.PI / 2, 0.26, 'ZXY'))
        .scale(new THREE.Vector3(1.25, 1.25, 1.25))
        .setPosition(0, 0.62, 2.38);
      redBoat(b);
      b.root = null;
    }
  });
}

export const sites: Site[] = [
  ...riverSites(),
  site('Pine headland', granite, (s) =>
    part(s, (b) => {
      for (let i = -5; i <= 5; i++) {
        const h = [5, 7, 10, 14, 13, 19, 17, 19, 11, 9, 4][i + 5] + b.rand() * 2;
        rock(b, i * 5, -1, 5, h);
        if (i === -4 || i === -1 || i === 0 || i === 3) pine(b, i * 5, h - 0.6, -0.4, 8 + b.rand() * 5, -4.1);
        for (let k = 0; k < 4; k++)
          spruce(b, i * 5 + b.rand() * 4 - 2, h - 1, -1 - b.rand() * 2.8, 2.3 + b.rand() * 5, b.rand);
        rock(b, i * 5, 4.6, 2.4, b.rand() * 3);
        for (let j = 0; j < 5; j++) {
          const x = i * 5 + b.rand() * 4 - 2,
            z = 2 + b.rand() * 2.31;
          const rise = 1.7 + b.rand() * 4.4;
          crag(b, [x, -0.43, z], 1.8, rise, 1.5, 0.3, '#646064', -0.06);
          spruce(b, x, rise - 0.82, z, 1.5 + b.rand() * 4, b.rand);
        }
      }
    }),
  ),
  site('White birches', birch, (s) => stand(birch, false, s)),
  site('Fireweed', burn, (s) => stand(burn, true, s)),
  site('Lily marsh', marsh, wetland),
  site('Split granite', field, (s) =>
    part(s, (b) => {
      for (let i = 0; i < 29; i++) rock(b, b.rand() * 27 - 13, b.rand() * 9, 1 + b.rand() * 3, b.rand() * 3.94 + 0.44);
    }),
  ),
  site('Cold creek', creek, (s) => falls(s, 4.7)),
  site('Old rail', trestle, (s) => relic(s, trestle, 'trestle')),
  site('Last chimney', chimney, (s) => relic(s, chimney, 'chimney')),
  site('Log slide', chute, (s) => relic(s, chute, 'chute')),
  site('Lookout', tower, (s) => relic(s, tower, 'tower'), 300),
  site('Stranded', cedar, (s) => relic(s, cedar, 'wreck')),
  site('Sand spit', shoal, (s) =>
    part(s, (b) => {
      const rows = Array.from({ length: 37 }, (_, i) =>
        Array.from({ length: 17 }, (_, j) => {
          const x = (j - 8) * 0.6,
            z = i * 0.67 - 12;
          return new THREE.Vector3(x, floor(shoal, x, z) + 0.052, z);
        }),
      );
      b.grid(
        rows,
        (i, j) =>
          rows[i][j].y > 0.025 ? (rows[i][j].y < 0.13 ? '#b59568' : rows[i][j].y < 0.21 ? '#c3a171' : '#d4b77e') : null,
        () => THIN,
        { kind: KIND.SOIL },
      );
      for (let i = 0; i < 156; i++) {
        const x = b.rand() * 9 - 4.5,
          z = b.rand() * 18 - 10,
          y = floor(shoal, x, z);
        if (y > 0.08)
          b.sphere(
            0.035 + b.rand() * 0.19,
            i % 3 ? '#cfa45a' : '#8d6043',
            { pos: [x, y, z], scale: [1, 0.45, 1.1] },
            5,
          );
      }
    }),
  ),
  ...wildlifeSites(marsh, cedar, snag, birch),
];

// Build a site on approach, once. Keep dormant groups out of the scene traversal.
export class Wilderness {
  readonly group = new THREE.Group();
  private readonly built = new Map<Site, Scene>();
  update(eye: THREE.Vector3, state: GameState) {
    for (const entry of sites) {
      const distance = Math.hypot(eye.x - entry.x, eye.z - entry.z);
      const range = entry.range ?? 245;
      let scene = this.built.get(entry);
      if (distance > range + 15) {
        if (scene?.group.parent) this.group.remove(scene.group);
        continue;
      }
      if (!scene) {
        scene = { group: new THREE.Group(), animate: [] };
        scene.group.position.set(entry.x, 0, entry.z);
        scene.group.rotation.y = entry.angle;
        scene.group.name = entry.name;
        entry.draw(scene);
        this.built.set(entry, scene);
      }
      if (!scene.group.parent) this.group.add(scene.group);
      scene.group.visible = distance < range;
      if (scene.group.visible) for (const tick of scene.animate) tick(state.time, state);
    }
  }
  dispose() {
    for (const s of this.built.values())
      s.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    this.group.clear();
    this.built.clear();
  }
}
