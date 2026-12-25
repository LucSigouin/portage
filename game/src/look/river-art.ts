import * as THREE from 'three';
import {
  banks,
  bypasses,
  eddy,
  logPosition,
  overhang,
  point,
  reaches,
  timber,
  windGap,
} from '../data/river.ts';
import type { Reach } from '../data/river.ts';
import { terrainHeight } from '../sim/world.ts';
import type { GameState } from '../sim/types.ts';
import { Brush } from './art/brush.ts';
import { airborneMist, fallingWater } from './falls.ts';
import { KIND } from './b2/detail.js';
import { timber as log, wildClump } from './art/places/woodland.js';
import { crag, tuft } from './art/shore.js';
import { pine as drawPine, distantTree } from './art/nature.js';
import { spruce } from './b2/flora.js';
import { rng, THIN } from './b2/geo.js';
import { cutawayMaterial, mistMaterial } from './b2/palette.js';

export type Animate = (t: number, state: GameState) => void;
export type Scene = { group: THREE.Group; animate: Animate[] };
export type Site = Reach & { name: string; draw: (s: Scene) => void; range?: number };
export function site(name: string, r: Reach, draw: Site['draw'], range?: number): Site {
  return { ...r, name, draw, range };
}
export function part(s: Scene, draw: (b: Brush) => void, seed = 57, mist = false) {
  const b = new Brush(seed);
  draw(b);
  const m = b.mesh(mist ? mistMaterial : undefined);
  s.group.add(m);
  return m;
}
export function floor(r: Reach, a: number, b: number) {
  const p = point(r, a, b);
  return terrainHeight(p.x, p.z);
}
// The same mica, seams and warm top planes as the quarry and shore drawings.
const shades = ['#686875', '#a49080', '#998882', '#756970', '#61606a', '#b59c83'];
export function rock(b: Brush, x: number, z: number, r: number, h: number, y = 0) {
  const a = b.rand,
    turn = (a() - 0.5) * 1.1,
    tilt = (a() - 0.52) * 0.32;
  const stone = () => shades[Math.floor(a() * shades.length)];
  const depth = Math.min(0.65, h * 0.31 + 0.17);
  if (r < 3 || h < 2.3) {
    crag(
      b,
      [x, y - depth, z],
      r * 0.98,
      h + depth,
      r * 0.79,
      turn,
      stone(),
      tilt,
      h > 1 && a() < 0.13 ? 1 : 0,
      a() < 0.22,
    );
    if (r > 0.85)
      crag(
        b,
        [x + r * 0.42, y - depth, z + r * 0.48],
        r * 0.63,
        h * 0.43 + depth,
        r * 0.53,
        turn + 0.23,
        stone(),
        -0.08,
      );
    return;
  }
  // A buttress of layered stone with broken ledges, all sharing the same dip.
  const split = 0.38 + a() * 0.23;
  crag(b, [x, y - depth, z], r, h * split + depth, r * 0.96, turn, stone(), tilt, 0, a() < 0.19);
  crag(
    b,
    [x - r * 0.08, y + h * (split - 0.19), z - 0.15 * r],
    r * 0.92,
    h * (1.19 - split),
    r * 0.83,
    turn + 0.09,
    stone(),
    tilt,
    0,
    a() < 0.19,
  );
  for (let i = -1; i <= 1; i++) {
    const w = r * (0.32 + a() * 0.17),
      rise = h * (0.12 + a() * 0.51);
    const xx = x + i * r * 0.62,
      zz = z + (0.65 - 0.15 * Math.abs(i)) * r;
    crag(
      b,
      [xx, y - depth, zz],
      w,
      rise + depth,
      w * 0.87,
      turn + a() * 0.5,
      stone(),
      tilt,
      i === 0 && a() < 0.4 ? 2 : 0,
      a() < 0.14,
    );
    if (h > 4) for (let j = 0; j < 3; j++) tuft(b, [xx + (a() - 0.5) * w, y + rise - 0.04, zz], 1.5 + a() * 2, a() * 6);
  }
}
export function pine(b: Brush, x: number, y: number, z: number, h: number, lean = 0) {
  const old = b.root;
  const scale = h / 8.4,
    mat = new THREE.Matrix4().makeShear(0, 0, lean / h, 0, 0, 0);
  mat.multiply(new THREE.Matrix4().makeRotationY(b.rand() * 2.8 - 0.7));
  mat.scale(new THREE.Vector3(scale * 0.85, scale, scale * 0.85));
  mat.setPosition(x, y - 0.23, z);
  b.root = mat;
  if (h >= 9) drawPine(b);
  else {
    mat.scale(new THREE.Vector3(0.76, 0.76, 0.76));
    distantTree(b, 'pine', 0);
  }
  b.root = old;
}

export function foam(b: Brush, x: number, y: number, z: number, r: number) {
  b.sphere(
    1,
    b.rand() < 0.28 ? '#95d8d5' : '#effff1',
    {
      pos: [x, y, z],
      scale: [r, 0.022 + r * 0.025, r * (0.085 + 0.11 * b.rand())],
      rot: [0, b.rand() * 0.38 - 0.19, 0],
      id: THIN,
      glow: 0.36,
      kind: KIND.POND,
    },
    5,
  );
}

function rapid(s: Scene, index: number) {
  const r = reaches[index];
  part(
    s,
    (b) => {
      for (const p of banks[index]) {
        const dx = p.x - r.x,
          dz = p.z - r.z;
        const x = dx * Math.cos(r.angle) - dz * Math.sin(r.angle),
          z = dx * Math.sin(r.angle) + dz * Math.cos(r.angle);
        rock(b, x, z, p.radius, p.height);
        if (p.height > 6) pine(b, x, p.height - 0.5, z, 5 + b.rand() * 6, 1.6);
        if (p.height > 3 && p.radius > 4) {
          for (let i = 0; i < 4; i++)
            spruce(b, x + (b.rand() - 0.5) * 5, p.height - 0.8, z - 1.5 + b.rand(), 3 + b.rand() * 5, b.rand);
        }
      }
    },
    index + 180,
  );
  // A low standing curl along the upstream lip of the broken water.
  for (let j = 0; j < 3; j++) {
    const crest = part(
      s,
      (b) => {
        for (let k = 0; k < 22; k++) {
          const x = b.rand() * 46 - 23,
            z = (b.rand() - 0.5) * 31,
            span = 0.6 + b.rand() * 2;
          const rows = Array.from({ length: 6 }, (_, i) =>
            Array.from({ length: 13 }, (_, l) => {
              const f = l / 12,
                q = i / 5;
              return new THREE.Vector3(
                x + q * 1.64 + Math.sin(f * Math.PI) * 0.57,
                -0.22 +
                  Math.sin(f * Math.PI) * (0.11 + 0.41 * Math.sin(q * Math.PI) ** 1.5) * (r.rough ? 1 : 0.76) +
                  (b.rand() - 0.5) * 0.14,
                z + (f - 0.5) * span,
              );
            }).reverse(),
          );
          b.grid(
            rows,
            (i) => ['#487285', '#57838f', '#e4f1db', '#8fb9b6', '#48878d'][i],
            () => THIN,
            { kind: KIND.POND },
          );
        }
      },
      j + 18,
    );
    s.animate.push((t, state) => {
      const f = (t * (state.weather.kind === 'rain' || state.weather.kind === 'storm' ? 0.78 : 0.6) + j / 3) % 1;
      crest.position.set(f * 0.56, -0.47 + 0.48 * Math.sin(f * Math.PI), 0);
    });
  }
}

// Cold Creek is scoured along one dipping bed. The lower lip is
// undercut, and each surviving shoulder tapers in a different direction.
function creekRock(
  b: Brush, x: number, z: number, width: number, depth: number, low: number, high: number, dip: number,
) {
  const random = rng(5731 + x * 3953 + z * 6551 + high * 9337);
  const turn = random() * 1.8, lean = .46 * (random() - .5);
  const height = high - low;
  const crown = new THREE.Vector3(0, height, 0);
  const corners = Array.from({ length: 11 }, (_, j) => {
    const angle = turn + (j + .58 * random()) * 2 * Math.PI / 11;
    const r = .78 + .29 * random();
    const shoulder = .56 + random() * .3;
    return [[0, .91], [.26, 1.06], [shoulder, .95], [.94, .71]].map(([t, scale]) => {
      const radius = scale * r * (.89 + random() * .19);
      const dx = width * (radius * Math.cos(angle) + lean * t);
      const dz = depth * (radius * Math.sin(angle) - .16 * t);
      const rise = (dx * dip - .11 * dz) * Math.min(1, height / width);
      return new THREE.Vector3(dx, height * (t + random() * .09) + rise, dz);
    });
  });
  const positions: number[] = [];
  const face = (a: THREE.Vector3, m: THREE.Vector3, c: THREE.Vector3) =>
    positions.push(a.x, a.y, a.z, m.x, m.y, m.z, c.x, c.y, c.z);
  const bottom = new THREE.Vector3();
  corners.forEach((a, i) => {
    const c = corners[(i + 1) % corners.length];
    for (let j = 0; j < a.length - 1; j++) {
      face(a[j], a[j + 1], c[j]);
      face(c[j], a[j + 1], c[j + 1]);
    }
    face(crown, c[3], a[3]);
    face(bottom, a[0], c[0]);
  });
  const stone = new THREE.BufferGeometry();
  stone.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  stone.computeVertexNormals();
  const colours = ['#676463', '#8c7360', '#8b766c', '#736b68', '#756361', '#575757'];
  const start = b.c.length;
  b.add(stone, colours[Math.floor(random() * colours.length)], {
    pos: [x, low, z], kind: KIND.STONE, seed: -.01 - random(),
  });
  // Wet, deep indigo feet. The worn upper lip catches a warmer light
  // even on the shaded bank. Place mineral seams around mid-height.
  const wash = new THREE.Color(), wet = new THREE.Color('#1c3a40'), rim = new THREE.Color('#b49366');
  for (let i = start; i < b.c.length; i += 3) {
    const y = b.p[i + 1];
    const local = (y - low) / height;
    const upper = THREE.MathUtils.smoothstep(local, .71, 1.13);
    const dry = THREE.MathUtils.smoothstep(y, -.45, 1.79);
    const shade = THREE.MathUtils.smoothstep(local, .09, .62);
    b.t[i / 3 * 4 + 1] -= height * .57;
    wash.fromArray(b.c, i).lerp(rim, upper * .53)
      .lerp(wet, .84 * (1 - dry)).multiplyScalar(.42 + .58 * shade).toArray(b.c, i);
  }
  stone.dispose();

  // Moss folds over a lip. Each side stays on its own rock triangle
  // as the velvet gives way to broken ochre tips.
  if (high < 1.2 || z < -1.6) return;
  const origin = new THREE.Vector3(x, low, z);
  corners.forEach((a, i) => {
    const c = corners[(i + 1) % corners.length];
    if (a[3].z + c[3].z < 0 || random() < .32) return;
    const lime = random() < .5 ? '#a09a4b' : '#82863a';
    const moss = Array.from({ length: 13 }, (_, j) => {
      const u = j / 12;
      const edge = a[3].clone().lerp(c[3], u);
      const weight = Math.sin(u * Math.PI);
      const reach = weight * (.09 + .23 * random());
      const top = edge.clone().lerp(crown, reach * .82);
      const drop = edge.clone().lerp(c[2], reach * .73);
      const foot = edge.clone().lerp(c[2], reach * (.21 + .4 * random()));
      edge.y += (.048 + .065 * random()) * weight;
      edge.z += .04 * weight;
      top.y += .012;
      drop.z += .023;
      foot.z += .035;
      return [top, edge, foot, drop].map(p => p.add(origin));
    });
    b.grid(moss, (_, j) => j === 0 ? lime : j === 1 ? '#55642e' : '#424b25', () => THIN, { kind: KIND.PLAIN });
    for (let j = 1; j < moss.length - 1; j++) {
      if (random() < .35) continue;
      const p = moss[j][1].clone().lerp(moss[j][2], random());
      p.lerp(moss[j + 1][1], .44 * random());
      const r = .018 + .046 * random();
      const lichen = [-1, 1].map(side => [-1, 0, 1].map(dx =>
        new THREE.Vector3(p.x + dx * r, p.y + side * r * (dx ? .29 : .69), p.z + r * (dx ? .08 : .56))));
      b.grid(lichen, () => random() < .42 ? '#b9a654' : '#8a8c42', () => THIN, { kind: KIND.PLAIN });
    }
    if (high < 1.9 || random() < .59) return;
    const tuft = moss[5][1];
    for (let j = 0; j < 16; j++) {
      const dx = random() - .5;
      const h = (.24 + .32 * random()) * (1 - .84 * Math.abs(dx));
      const leaf = [-1, 1].map(side => [0, .5, 1].map(t => new THREE.Vector3(
        tuft.x + dx * (.19 + .48 * t * t) + side * .018 * (1 - t),
        tuft.y + h * t - .06, tuft.z + .12 * t * t - .045)));
      const tint = random() < .27 ? '#cdab50' : '#8e954d';
      b.grid(leaf, (_, k) => k === 0 ? '#576337' : tint, () => THIN, { kind: KIND.PLAIN });
    }
  });
}

export function falls(s: Scene, high: number) {
  const cliff = part(s, (b) => {
    const a = rng(607);
    for (let i = -5; i <= 5; i++) {
      const w = Math.abs(i);
      const h = high * [1.36, 1.22, 1.43, 1.2, 1, 1.05, .985, 1.38, 1.52, 1.17, 1.06][i + 5];
      const x = i * 4;
      const dip = i < 0 ? -.17 : .19;
      creekRock(b, x, -1.3, 4.6, 4.8, -1.7, h * .64, dip);
      creekRock(b, x, -1.8, 4.3, 4.35, h * .31, h, dip);
      if (w >= 2) {
        creekRock(b, x + a(), 2.25, 3.7, 2.69, -1.12, h * (.36 + .4 * a()), dip);
        // Wind-torn spruce deepen the two ends, leaving sky over the chute.
        if (w === 4) pine(b, x, h - .61, -2.76, i > 0 ? 8.9 : 10.35, i * .63);
        const size = .78 + .41 * a();
        b.root = new THREE.Matrix4().makeRotationY(i * 1.42)
          .scale(new THREE.Vector3(size * .89, size, size))
          .setPosition(x - .88, h - .78, -2.36);
        distantTree(b, 'spruce', (5 + i) % 3, true);
        b.root = null;
      }
    }
    // A dry spur supports the quest pine behind the lip.
    creekRock(b, -.69, -1.32, 2.38, 1.71, high * .62, high * 1.37, -.17);
    // Short, overlapping shelves leave shadows against the taller wall.
    creekRock(b, 7.32, 2.52, 2.92, 2.07, 1.46, 4.76, .24);
    creekRock(b, 9.68, 4.41, 3.62, 1.93, -.9, 2.93, .25);
    creekRock(b, 12.4, 4.83, 3.21, 1.2, 1.48, 3.52, .25);
    creekRock(b, -7.98, 3.24, 3.51, 2.43, -.8, 3.13, -.26);
    creekRock(b, -9.26, 2.46, 3.62, 2.07, 1.86, 3.66, -.18);
    creekRock(b, -14.7, 3.39, 3.32, 2.2, -.9, 3.14, -.12);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const x = sign * (6.4 + 2.1 * i + a());
        creekRock(b, x, 4.6 + a() * 1.63, 1.24 + a() * 1.58, 1.4 + .55 * a(), -.87, .35 + a() * 1.7, sign * .24);
      }
    }
    // Ice has pried thin plates from the toes. Keep the broken edge
    // within the arc swept out by the existing bank collision circles.
    for (const [x, z, size] of [[-7, 6.89, 1], [-12, 6.4, .8], [6.25, 7.38, .82], [9.95, 6.92, 1], [15.3, 6.7, .93]]) {
      const fall = Math.sign(x);
      for (let i = 0; i < 4; i++) {
        const r = size * (1 - .17 * i);
        creekRock(b, x + fall * i * .69, z + a() * .47, r * 1.47, r * .88, -.61, r * (.39 + .63 * a()), fall * -.26);
      }
    }
    creekRock(b, -1, 4.75, 4.9, 2.25, -1, high * .28, -.16);
    creekRock(b, -3.58, 7, 1.08, 1.16, -.69, high * .225, .14);
    creekRock(b, 4.8, 7.4, 1.46, 1.19, -.69, high * .28, .21);
  });
  cliff.material = cutawayMaterial;
  creekWater(s, high);
}

function creekWater(s: Scene, high: number) {
  const water = new Brush(636);
  // Let each spill carry its own broken white strokes over the ledge.
  // The second coordinate is actual travel time under gravity.
  const sheet = (
    left: number,
    width: number,
    lip: number,
    toe: number,
    back: number,
    front: number,
    seed: number,
    lower = false,
  ) => {
    // A buried return around the back of each lip hides the cut end of the
    // water from either bank. Break the skyline over the raised central sill.
    const columns = Math.ceil(width * 7);
    const forks = Array.from({ length: columns + 1 }, (_, i) => {
      const u = i / columns;
      const x = left + width * u;
      // Both steps share a continuous skin across the middle of the fall.
      // Ease the lower lip down to the right without an exposed cut edge.
      const step = lower ? THREE.MathUtils.smoothstep(x, -.85, .21) : 0;
      const fold = .22 * Math.sin(2.24 * x + seed + step) + .12 * Math.sin(x * 4.6);
      const notch = 1 - THREE.MathUtils.smoothstep(Math.abs(x - 1.7), 0, 1.8);
      // Roll the high spill into the two lower channels. From upstream
      // and in profile, the rock should never end in a square water edge.
      const edge = 1 - THREE.MathUtils.smoothstep(Math.min(u, 1 - u) * width, 0, 1.03);
      const bank = edge * (lip > high ? .84 : .23);
      const crest = lip + .22 * Math.sin(1.25 * x + seed + step) + .48 * fold - .54 * notch - bank - .6 * step;
      const depth = back + .33 * Math.sin(1.48 * x) + fold - .42 * bank;
      const distance = Math.min(8.95, front + .42 * Math.sin(2.31 * x + .8) + .73 * fold - .37 * step) - depth;
      const flight = Math.sqrt(2 * (crest - toe) / 9.81);
      const path = [
        new THREE.Vector3(x, crest * .58, depth - 2.7),
        new THREE.Vector3(x, crest * .96, depth - 1.21),
        ...Array.from({ length: 17 }, (_, j) => {
          const t = j / 16;
          return new THREE.Vector3(
            x + ((u - .5) * .54 + .29 * Math.sin(1.9 * x) - .21 * notch) * t,
            crest + (toe - crest) * t * t,
            depth + distance * t,
          );
        }),
      ];
      return { path, flight, x, distance };
    });
    water.grid(forks.map(f => f.path), () => '#87b6b8', () => THIN, {
      tex: (i, j) => {
        const { x, path, flight, distance } = forks[i];
        const t = j < 2 ? (path[j].z - path[2].z) / distance : (j - 2) / 16;
        const lane = Math.sin(seed + 3 * x + .85 * t);
        const line = x + seed * 23 + .13 * lane + .027 * Math.sin(x * 8 + t * 4);
        // Paint spume directly into the roll of the lower lip. It moves
        // with the underlying current and has no translucent card edges.
        const roll = lower ? 1 - THREE.MathUtils.smoothstep(Math.abs(t - .11 - .06 * lane), .03, .25) : 0;
        const bubbles = t + (.26 * lane - .11) * Math.sin(Math.PI * t)
          + roll * (.63 + .19 * Math.sin(x * 5.3) + .14 * lane);
        return [line, t * flight, bubbles, -Math.min(x - left, left + width - x)];
      },
    });
    // Narrow white nicks run out in a point along the most projecting folds.
    // Each one follows the same parabola and speed as the water underneath.
    for (let i = 1; i < columns; i++) {
      const { path, x, flight } = forks[i];
      if (path[8].z < forks[i - 1].path[8].z || path[8].z < forks[i + 1].path[8].z) continue;
      const first = 2 + Math.floor(water.rand() * 5);
      const stroke = [-1, 1].map(side => [0, .38, 1, .7, .42, .11, 0].map((w, j) => {
        const p = path[first + j].clone();
        p.z += .037;
        p.y += .022;
        p.x += side * w * .029;
        return p;
      }));
      water.grid(stroke, () => '#fff', () => THIN, {
        tex: (_, j) => [x, (first - 2 + j) / 16 * flight, .93, -3],
      });
    }
    return forks;
  };
  const lip = high * 1.16;
  const west = sheet(-5.7, 2.76, lip - .92, -.48, 1.28, 7.34, 1);
  sheet(-3.55, 5.18, lip, -.45, 1.12, 6.45, 2);
  const east = sheet(1.12, 3.9, lip - .68, -.45, 1.36, 8.47, 3);
  const ledge = sheet(-4.21, 6.75, lip * .48, -.41, 5.14, 8.79, 4, true);
  // Follow the outermost waterline, bridging small gaps between the jets.
  // The same impacts drive the spray and trailing foam.
  const feet = [...west, ...ledge, ...east].map(({ path }) => {
    const j = path.findIndex(p => p.y <= 0);
    const a = path[j - 1], b = path[j];
    return a.clone().lerp(b, a.y / (a.y - b.y));
  });
  const impact = (x: number) => {
    let z = 6.86;
    for (const p of feet) z = Math.max(z, p.z - 1.31 * Math.abs(x - p.x));
    return z;
  };
  const face = fallingWater(water, 31);
  face.name = 'Creek cascade';
  s.group.add(face);
  // Turn the local -X current of Draw Falls along the creek's +Z.
  // Let the lake's own waves carry the breaking foam to the contact line.
  const haze = new Brush(581);
  const wake = Array.from({ length: 29 }, (_, i) => {
    const x = (i - 14) * .5;
    return Array.from({ length: 26 }, (_, j) => {
      const d = j * .5 - 1.53;
      return new THREE.Vector3(-impact(x) - d, 0, x * (1 + .036 * d));
    });
  });
  haze.grid(wake, () => '#fff', () => THIN, {
    tex: (i, j) => [wake[i][j].z, j * .64 - 1, -1 - .5 * Math.min(i, 28 - i), 0],
  });
  // A few tall arcs break through the mist. The shorter bursts gather
  // around points of impact instead of spreading evenly across the pool.
  const droplet = (x: number, lift: number, size: number, depth = impact(x), height = 0) => {
    const foot = new THREE.Vector3(-depth - .54 * haze.rand(), height + .04 + .13 * haze.rand(), x);
    const seed = (Math.floor(haze.rand() * 41) + lift) / 41.57;
    haze.grid([[foot, foot], [foot, foot]], () => '#fff', () => THIN, {
      tex: (u, v) => [2 * u - 1, 2 * v - 1, 3 + size, seed],
    });
  };
  for (let i = 0; i < 92; i++) {
    droplet((haze.rand() - .5) * 10.4, haze.rand(), .48 + .83 * haze.rand() ** 2);
  }
  for (const p of feet) {
    if (haze.rand() < .63) continue;
    const count = 3 + Math.floor(haze.rand() * 9);
    for (let i = 0; i < count; i++) {
      droplet(p.x + .52 * (haze.rand() - .5), .42 * haze.rand() ** 2, .33 + .63 * haze.rand());
    }
  }
  // A low veil traces the broken waterline. Bury the base under the
  // troughs and fan the white spray forward, into the first few ripples.
  for (let x = -5.63; x < 5.7; x += .31 + .32 * haze.rand()) {
    const width = .4 + .42 * haze.rand();
    const height = .39 + .45 * haze.rand() + .22 * Math.cos(2.45 * x);
    const burst = [-1, 0, 1].map(side => [0, 1].map(top => {
      const across = x + width * side * (.76 + .24 * top);
      return new THREE.Vector3(-impact(across) - .29 - .65 * top, -.46 + (height + .46) * top, across);
    }));
    haze.grid(burst, () => '#fff', () => THIN, {
      tex: (u, v) => [burst[u][v].z, -1.17 + v * 4.1, 2, u - 1],
    });
  }
  // The highest billows sit just in front of the plunging water.
  // A lower outer fringe breaks into wisps over open water.
  for (let layer = 0; layer < 2; layer++) {
    for (let x = -5.2 + .51 * layer; x < 5.6; x += 1.26) {
      const width = 1.09 + haze.rand() * .82;
      const height = (1.7 + haze.rand() * 1.42) * (1 - .25 * layer);
      const depth = impact(x) + .61 + layer * .69;
      const plume = [-1, 1].map(side => [0, 1].map(top =>
        new THREE.Vector3(-depth - .48 * top + .19 * side, height * top - .2, x + side * width)));
      haze.grid(plume, () => '#fff', () => THIN, {
        tex: (u, v) => [plume[u][v].z, v * 3.42 - .23, layer, 2 * u - 1],
      });
    }
  }
  // A few tiny rebounding droplets catch light on the step itself.
  for (const { path } of ledge) {
    const p = path[3];
    if (p.x < -3.6 || p.x > 1.4 || haze.rand() < .34) continue;
    droplet(p.x, .14 * haze.rand(), .27 + .44 * haze.rand(), p.z, p.y - .11);
  }
  const wash = airborneMist(haze);
  wash.name = 'Creek spray';
  wash.rotation.y = Math.PI / 2;
  s.group.add(wash);
}

export function riverSites(): Site[] {
  const list = reaches.map((r, i) => site(r.name, r, (s) => rapid(s, i)));
  for (const trail of bypasses)
    for (const backwards of [false, true]) {
      const path = backwards ? [...trail.path].reverse() : trail.path;
      const [p, q] = path,
        angle = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI;
      const marker = { ...p, angle };
      list.push(
        site(trail.id + (backwards ? ' return' : ' carry'), marker, (s) =>
          part(s, (b) => {
            const h = floor(marker, 2, -3);
            b.beam([2, h - 1, -3.14], [2, h + 2.85, -3.14], 0.13, '#7c5131', { kind: KIND.BARK });
            b.box(2.24, 1.13, 0.15, '#442c21', { pos: [2, h + 2.37, -3] });
            b.box(2.13, 1.04, 0.17, '#fbc04e', { pos: [2, h + 2.37, -3], glow: 0.21, kind: KIND.PAINT });
            const ink = '#34271f';
            b.stencil('CARRY', [1.37, h + 2.015, -2.906], [1, 0, 0], [0, 1, 0], 0.33, ink);
            const boat = Array.from({ length: 2 }, (_, i) =>
              Array.from({ length: 15 }, (_, j) => {
                const t = j / 7 - 1;
                return new THREE.Vector3(2 + t * 0.76, h + 2.48 + 0.21 * t ** 4 + i * 0.145 * (1 - t ** 4), -2.904);
              }),
            );
            b.grid(
              boat,
              () => ink,
              () => THIN,
            );
            for (const side of [-1, 1]) {
              for (const dy of [-0.37, 0.37]) b.bolt(2 + 0.93 * side, h + 2.37 + dy, -2.91, ink, 0.036);
              for (let i = 0; i < 16; i++) {
                const x = side * (1.7 + b.rand() * 3.4),
                  z = -b.rand() * 9;
                const y = floor(marker, x, z);
                if (y > 0.04) wildClump(b, [x, y - 0.04, z], 0.34 + b.rand() * 0.51);
              }
            }
          }),
        ),
      );
    }
  list.push(
    site('The boil', { ...eddy, angle: 0 }, (s) => {
      // A few leaves carried round above the dark circulating water.
      const m = part(s, (b) => {
        for (let i = 0; i < 42; i++) {
          const r = 3 + b.rand() * 10,
            a = b.rand() * 6.28;
          b.sphere(
            0.095,
            '#dd9545',
            { pos: [r * Math.sin(a), 0.076, r * Math.cos(a)], scale: [1.4, 0.24, 0.73], rot: [0, a, 0], id: THIN },
            5,
          );
        }
      });
      s.animate.push((t) => {
        m.rotation.y = -t * 0.115;
      });
    }),
    site('Wind gap', windGap, (s) => {
      for (let j = 0; j < 2; j++) {
        const m = part(
          s,
          (b) => {
            for (let i = 0; i < 138; i++)
              b.sphere(
                1,
                i % 4 ? '#e0f9ef' : '#dd9234',
                {
                  pos: [b.rand() * 54 - 27, 0.14 + (i % 4 ? 0 : b.rand() * 2), b.rand() * 58 - 29],
                  scale: [0.047, 0.035, i % 4 ? 1.1 : 0.16],
                  id: THIN,
                },
                5,
              );
          },
          34 + j,
        );
        s.animate.push((t) => {
          const f = (t * 0.24 + j * 0.5) % 1;
          m.position.set(0, -0.26 + Math.sin(Math.PI * f) * 0.33, f * 25 - 12);
        });
      }
    }),
    site('Drift timber', { ...timber, angle: 0 }, (s) => {
      const m = part(s, (b) => {
        log(b, [-3.5, 0, 0], [3.5, 0, 0], 0.34, '#624235');
        for (let i = 0; i < 35; i++) {
          const x = b.rand() * 6.4 - 3.5,
            angle = b.rand() * Math.PI;
          const y = 0.33 * Math.sin(angle),
            z = 0.33 * Math.cos(angle);
          b.beam([x, y, z], [x + b.rand() * 0.72, y + 0.01, z], 0.041, i % 3 ? '#483326' : '#bf8b51', {
            r2: 0.011,
            id: THIN,
          });
        }
        for (let i = 0; i < 5; i++)
          b.beam(
            [i - 2, 0, 0],
            [i - 2 + (b.rand() - 0.5) * 1.5, 0.18 + b.rand() * 0.87, b.rand() * 1.5 - 0.75],
            0.1,
            '#693927',
            { r2: 0.055 },
          );
      });
      s.animate.push((t) => {
        const p = logPosition(t);
        m.position.set(p.x - timber.x, 0.09 * Math.sin(t * 2), p.z - timber.z);
        m.rotation.x = 0.14 * Math.sin(t);
      });
    }),
    site('Windthrow', overhang, (s) =>
      part(s, (b) => {
        b.beam([0, 1, -3], [0, 0.24, 17], 0.79, '#53301f', { kind: KIND.BARK, r2: 0.21 }, 10);
        for (let i = 0; i < 54; i++) {
          const a = b.rand() * 6.28,
            r = 0.5 + b.rand() * 2.2;
          const x = r * Math.cos(a),
            y = 1 + r * Math.sin(a),
            z = -2 - b.rand() * 1.85;
          b.tube(
            [
              [0, 1, -2],
              [x * 0.55, y * 0.7, z + 0.31],
              [x, y, z],
              [x * 1.21, y - 0.35, z + 0.34],
            ],
            0.049 + b.rand() * 0.065,
            i % 2 ? '#563d30' : '#98704c',
            { steps: 5 },
            4,
          );
          if (i % 4 === 0) wildClump(b, [x * 0.54, y * 0.7, z + 0.31], 0.46 + b.rand() * 0.32);
        }
        for (let i = 0; i < 29; i++) {
          const j = i % 2 ? 1 : -1,
            root = i < 14;
          const z = root ? -2 : b.rand() * 15;
          b.beam(
            [0, root ? 1 : 0.58, z],
            [j * (0.4 + b.rand() * 2), b.rand() * (root ? 4 : 2), z + (root ? -2 : 2)],
            root ? 0.24 : 0.13,
            '#75472c',
            { r2: 0.03 },
          );
        }
      }),
    ),
  );
  return list;
}
