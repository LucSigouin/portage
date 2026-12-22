/** Geometry of the gravel track and timber trestle on Kettle Lake. */
import { Vector3 } from 'three';
import { BRIDGE, ROAD, WAGON, bridgeFloor, roadCentre, roadRadius } from '../data/road.ts';
import { PUT_IN } from '../data/putin.ts';
import { Builder, THIN } from './b2/geo.js';
import { KIND } from './b2/detail.js';
import { cutawayMaterial } from './b2/palette.js';
import { nearGroundAt as floor } from './ground.ts';

/** Two uneven wheel ruts, fine gravel, and a short worn path to the beach. */
export function gravelTrack() {
  const b = new Builder(427);
  const rand = b.rand;
  const gravel = ['#927d65', '#9b856a', '#a38e76', '#aa927b'];
  const surface = (x: number, z: number, lift = 0.038) => new Vector3(x, floor(x, z) + lift, z);
  function strip(from: number, end: number) {
    const grid: Vector3[][] = [];
    const n = Math.ceil((end - from) / 0.43);
    for (let i = 0; i <= n; i++) {
      const z = from + ((end - from) * i) / n,
        middle = roadCentre(z),
        w = roadRadius(z);
      const rut = 0.74 + 0.042 * Math.sin(z * 1.12);
      const mid = (w + 0.68) / 2;
      const row = [-w, -w + 0.36, -mid, -1.04, -rut, -0.54, 0, 0.54, rut, 1.04, mid, w - 0.36, w];
      grid.push(
        row.map((offset, j) => {
          const x = middle + offset + (rand() - 0.5) * (j === 0 || j === 12 ? 0.39 : 0.113);
          return surface(x, z + (i === 0 || i === n ? 0 : 0.1 * rand()));
        }),
      );
      if (z < 1159 || z > ROAD.stop - 0.3) continue;
      for (let k = 0; k < 8; k++) {
        const x = middle + (rand() * 2 - 1) * (w + 0.15),
          r = 0.025 + 0.054 * rand();
        b.box(2 * r, 0.54 * r, 1.14 * r, ['#d9bf95', '#b6a386', '#78664f'][k % 3], {
          pos: [x, floor(x, z) + 0.024, z],
          rot: [0.1, rand() * 3, 0.05],
          kind: KIND.STONE,
          id: THIN,
        });
      }
    }
    b.grid(
      grid,
      (_, j) => {
        if (j === 3 || j === 4 || j === 7 || j === 8) return j === 3 || j === 7 ? '#7d6854' : '#a18d77';
        if (j === 0 || j === 11) return '#807958';
        return gravel[Math.floor(rand() * gravel.length)];
      },
      () => THIN,
      { kind: KIND.SOIL },
    );
  }
  strip(ROAD.start, BRIDGE.north + 0.1);
  strip(BRIDGE.south - 0.1, ROAD.stop);
  const path: Vector3[][] = [];
  for (let i = 0; i <= 25; i++) {
    const t = i / 25;
    const x = PUT_IN.edge.x + 0.9 + t * 2.94 + 0.49 * Math.cos(t * 5.46);
    const z = PUT_IN.edge.z - 3.3 + t * 4.55;
    const w = (0.97 + 0.36 * Math.cos(Math.PI * t)) * Math.min(1, (1 - t) * 6) * (0.9 + 0.24 * rand());
    path.push([-1, -0.47, -0.32, 0.24, 0.39, 1].map((s) => surface(x + s * w, z - s * w * 0.56, 0.052)));
  }
  b.grid(
    path,
    (_, j) => (j === 1 || j === 3 ? '#8f7960' : '#af997c'),
    () => THIN,
    { kind: KIND.SOIL },
  );
  // The roof and undercarriage still cast a contact shadow when dynamic shadows are off.
  const shade: Vector3[][] = [];
  for (let row = -10; row <= 10; row++) {
    const w = 1.05 * (Math.abs(row) > 9 ? 0.72 : 1);
    shade.push([-1, -0.9, -0.38, 0, 0.38, 0.9, 1].map((dx) => surface(WAGON.x + dx * w, WAGON.z + row * 0.219, 0.057)));
  }
  b.grid(
    shade,
    (i, j) => (i === 0 || i === 19 || j === 0 || j === 5 ? '#74644f' : '#483e36'),
    () => THIN,
    { kind: KIND.SOIL },
  );
  const mesh = b.mesh();
  mesh.name = 'Kettle Lake · gravel and skid marks';
  return mesh;
}

export function timberBridge() {
  const b = new Builder(1995);
  const { x, north, south, ramp, halfWidth: w } = BRIDGE;
  const wood = { kind: KIND.WOOD };
  const timbers = ['#966642', '#ae7953', '#b17a4e', '#9c724b'];
  const dark = '#644635',
    bark = '#76553d',
    rim = '#ca975e',
    bolt = '#403d39';
  const blocks = [north, north + ramp, south - ramp, south];
  // Two closed timber cribs and a high central truss. No piles in the navigation channel.
  for (let k = 0; k < 3; k++) {
    const a = blocks[k],
      c = blocks[k + 1],
      y = bridgeFloor(a),
      h = bridgeFloor(c);
    if (k !== 1) {
      const end = k === 0 ? c : a;
      for (let i = 0; i < 25; i++) {
        const at = bridgeFloor(end) - 0.56 - i * 0.371;
        const width = Math.min(c - a, ((bridgeFloor(end) - at - 0.33) * ramp) / BRIDGE.rise);
        b.box(w * 2, 0.376, width, timbers[i % 4], { pos: [x, at, end + (k === 0 ? -1 : 1) * width * 0.5], ...wood });
      }
    }
    for (let i = 0; i < (c - a) * 2; i++) {
      const z = a + (i + 0.5) * 0.5;
      b.box(2 * w, 0.223, 0.519, timbers[i % 4], {
        pos: [x, bridgeFloor(z) - 0.111, z],
        rot: [-Math.atan2(h - y, c - a), 0, 0],
        ...wood,
      });
    }
    for (const s of [-1, 1]) {
      const side = x + s * 1.92;
      for (const lift of [-0.32, 0.19, 1]) {
        b.plank(
          [side, y + lift, a],
          [side, h + lift, c],
          0.213,
          lift < 0 ? 0.43 : 0.147,
          lift === 1 ? rim : dark,
          wood,
        );
      }
      // Rail posts, diagonal braces, and iron through-bolts.
      for (let z = a; z < c; z += 4) {
        const high = k === 1;
        const foot = bridgeFloor(z);
        b.box(0.223, 1.58, 0.223, bark, { pos: [side, foot + 0.367, z], ...wood });
        b.box(0.255, 0.067, 0.255, bolt, { pos: [side, foot + 1.18, z], kind: KIND.METAL });
        const u = x + s * 2.13;
        if (high) {
          const height = 3.76;
          b.beam([u, foot - 0.4, z], [u, foot + height, z], 0.174, dark, wood, 8);
          b.beam([u, foot + height, z], [u, foot + height, z + 4], 0.189, bark, wood, 8);
          b.beam([u, foot - 0.27, z], [u, foot + height, z + 4], 0.127, timbers[1], wood, 7);
          b.beam([u, foot + height, z], [u, foot - 0.27, z + 4], 0.125, timbers[0], wood, 7);
          b.box(0.184, 0.52, 0.363, bolt, { pos: [u - s * 0.112, foot + height, z], kind: KIND.METAL });
          if (z + 4 === c) b.beam([u, foot - 0.4, c], [u, foot + height, c], 0.174, dark, wood, 8);
        } else {
          b.box(0.24, foot + 2.9, 0.42, dark, { pos: [side + s * 0.089, (foot - 2.9) / 2, z], ...wood });
        }
      }
    }
  }
  const gateX = roadCentre(ROAD.barrier),
    gateZ = ROAD.barrier;
  const at = floor(gateX, gateZ);
  for (const s of [-1, 1]) b.box(0.27, 1.58, 0.32, dark, { pos: [gateX + s * 2.47, at + 0.66, gateZ], ...wood });
  b.box(5.22, 0.28, 0.11, rim, { pos: [gateX, at + 1, gateZ + 0.17], ...wood });
  for (let i = -8; i <= 8; i += 2)
    b.box(0.24, 0.279, 0.015, '#a53d1e', { pos: [gateX + i * 0.27, at + 1, gateZ + 0.23] });
  const mesh = b.mesh(cutawayMaterial);
  mesh.name = 'Kettle Lake · timber bridge';
  return mesh;
}
