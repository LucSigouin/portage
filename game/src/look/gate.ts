import * as THREE from 'three';
import type { LakePortage } from '../data/lakes.ts';
import { GATE, GATE_CARRY, trailLanding, gateBow, gatePoint } from '../data/gate.ts';
import { terrainHeight } from '../sim/world.ts';
import { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { THIN, rng } from './b2/geo.js';
import type { Triple } from './b2/geo.js';

/** A yellow portage blaze, the black silhouette of a paddler carrying a canoe.
 * Paint both faces so the sign reads on the return trip too. */
export function blaze(brush: Brush, link: LakePortage, reverse: boolean): void {
  const { shore, heading } = trailLanding(link, reverse);
  const x = shore.x + Math.sin(heading) * 4 + Math.cos(heading) * 2.1;
  const z = shore.z - Math.cos(heading) * 4 + Math.sin(heading) * 2.1;
  brush.root = new THREE.Matrix4().makeRotationY(-heading).setPosition(x, terrainHeight(x, z), z);
  brush.beam([0, -.42, 0], [0, 2.56, 0], .115, '#714429', { kind: KIND.BARK, r2: .086 });
  brush.box(1.37, 1.12, .13, '#402a1c', { pos: [0, 1.98, 0] });
  for (const side of [-1, 1]) {
    const z = side * .085;
    brush.box(1.29, 1.04, .025, '#ffc327', { pos: [0, 1.98, z], glow: .42 });
    const ink = '#282017';
    const stroke = (x: number, y: number, u: number, v: number, r = .04) =>
      brush.beam([x, y, z * 1.28], [u, v, z * 1.28], r, ink, { id: THIN });
    stroke(-.39, 2.31, .39, 2.31, .067);
    for (const s of [-1, 1]) {
      stroke(.35 * s, 2.31, .55 * s, 2.21, .052);
      stroke(0, 2.01, .19 * s, 2.26);
      stroke(0, 1.83, .2 * s, 1.55, .054);
    }
    brush.sphere(.093, ink, { pos: [0, 2.135, z * 1.28], scale: [1, 1, .4] });
    stroke(0, 2.03, 0, 1.81, .081);
  }
  brush.root = null;
}

/** One mesh. The fine mud surface follows the same profile that beaches the hull,
 * including between the much coarser samples of the lake bed. */
export function buildGate(): THREE.Mesh {
  const brush = new Brush(714);
  const rand = rng(3405);
  const spot = (offset: number, across: number, lift: number): Triple => {
    const along = offset + gateBow(across);
    const { x, z } = gatePoint(along, across);
    return [x, terrainHeight(x, z) + lift, z];
  };
  const rows = Array.from({ length: GATE.halfSpan * 2 + 1 }, (_, row) => {
    const across = row - GATE.halfSpan;
    return Array.from({ length: 19 }, (_, col) =>
      new THREE.Vector3(...spot(col - 9, across, .04 + rand() * .14)));
  });
  brush.grid(rows, (_, col) => {
    return Math.abs(col - 8.5) < 2 ? '#735435' : '#604630';
  }, () => THIN, { kind: KIND.SOIL });

  // Waterlogged poles lie along the bank. Shorter limbs criss-cross them,
  // with pale gnawed ends sticking up above the silhouette.
  const bark = ['#492f23', '#75412a', '#87583a', '#a3754a', '#644531'];
  for (let i = 0; i < 1180; i++) {
    const across = (rand() * 2 - 1) * (GATE.halfSpan - 2);
    const offset = (rand() - .5) * 12;
    const long = i % 4 === 0;
    const dx = .38 + rand() * (long ? 1.95 : .92);
    const dz = (rand() - .5) * (long ? 1.65 : 3.6);
    const from = spot(offset - dz, across - dx, .09 + rand() * .17);
    const to = spot(offset + dz, across + dx, .15 + rand() * (long ? .3 : .65));
    const r = long ? .105 + rand() * .08 : .042 + rand() * .063;
    const tone = rand() < .14 ? '#d4aa70' : bark[Math.floor(rand() * bark.length)];
    brush.beam(from, to, r, tone, { kind: KIND.BARK, r2: r * .7 }, 5);
    if (i % 5 === 0) {
      brush.beam(to, [to[0] + .22 * dx, to[1] + .13, to[2] + .22 * dz], r * .72, '#edc789', { kind: KIND.WOOD, r2: .012 }, 5);
    }
  }
  blaze(brush, GATE_CARRY, false);
  blaze(brush, GATE_CARRY, true);
  const mesh = brush.mesh();
  mesh.name = 'The Gate';
  mesh.matrixAutoUpdate = false;
  return mesh;
}
