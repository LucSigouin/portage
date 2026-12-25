import * as THREE from 'three';
import { DRAW_CARRY } from '../data/falls.ts';
import type { Falls } from '../data/falls.ts';
import { WAVES } from './b2/waves.js';
import { cutawayMaterial, GU, NOISE } from './b2/palette.js';
import { Brush } from './art/brush.ts';
import { KIND } from './b2/detail.js';
import { THIN, rng } from './b2/geo.js';
import { blaze } from './gate.ts';

// A current carries its fine hatching across a broad, slower fold.
// The second coordinate measures flight time, so white threads lengthen
// naturally with the water as it drops.
export function fallingWater(sheet: Brush, seed: number) {
  return sheet.mesh(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: { ...GU, modelSeed: { value: seed } }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      in vec4 aTex;
      out vec4 flow;
      out vec3 world;
      uniform float uTime;
      void main() {
        flow = aTex;
        vec3 p = position;
        if (flow.w > .5) {
          // Pin the submerged edges while the aerated crest rolls forward.
          float pulse = max(0., p.y) * (.18 * sin(6.1 * uTime + 4. * p.z)
            + .11 * sin(10.2 * uTime + 7. * p.x - 5. * p.z));
          p.xy += vec2(-.76, 1.) * pulse;
        }
        world = (modelMatrix * vec4(p, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      in vec4 flow;
      in vec3 world;
      uniform vec3 uLight, uFogColor;
      uniform float uTime, uFogDensity, modelSeed;
      uniform int uPass;
      layout(location=0) out vec4 wash;
      void main() {
        if (uPass == 1) {
          wash = vec4(.5, .5, 0., .99609375);
          return;
        }
        if (uPass == 2 && world.y > .08) discard;
        float dist = distance(cameraPosition, world);
        float fog = 1. - exp(-uFogDensity * dist) * (1. - smoothstep(165.,545.,dist));
        if (flow.w > .5) {
          vec2 surge = vec2(flow.x * 2.1, 1.7 * flow.y - 3.8 * uTime);
          float n = fbm(surge);
          float burst = dist > 57. ? .5 : fbm(3.5 * surge + 2.4 * n);
          float foam = smoothstep(.26, .76, .63 * n + .37 * burst + .16 * flow.z);
          vec3 dome = mix(vec3(.54,.79,.77), vec3(.95,.986,.916), foam);
          wash = vec4(mix(dome * uLight, uFogColor, fog), 1.);
          return;
        }
        float t = flow.y;
        float aeration = smoothstep(.1, .89, flow.z);
        float z = flow.x + modelSeed;
        float channel = vnoise(vec2(.37 * z + .14 * sin(4. * t), .8 * t));
        float course = vnoise(vec2(.84 * z + .15 * sin(5. * t + z), t * 1.64));
        vec2 stream = vec2(z, t - uTime);
        float roll = vnoise(stream * vec2(1.21, 2.7));
        float bend = .13 * (roll - .5) + .27 * (course - .5);
        stream.x += bend;
        float line = vnoise(stream * vec2(7.7, 4.18));
        float fine = dist > 61. ? .5 : mix(vnoise(stream * vec2(24., 9.)), .5, smoothstep(23., 61., dist));
        float churn = fbm(stream * vec2(3.9, 11.4) + .53 * line);
        float washout = .26 * channel + .25 * course + .18 * roll + .22 * line + .09 * fine;
        washout = mix(washout, .22 * line + .78 * churn, .56 * aeration);
        float white = smoothstep(.492, .69, washout + .14 * aeration);
        vec3 deep = vec3(.034,.185,.225), clear = vec3(.39,.72,.69);
        vec3 water = mix(deep, clear, smoothstep(.14, .55, washout));
        vec3 froth = mix(vec3(.64,.857,.854), vec3(.96,.979,.88), smoothstep(.24,.64,churn));
        water = mix(water, froth, white);
        float air = smoothstep(.18,.78,flow.z) * smoothstep(.46,.68,.68 * churn + .32 * fine);
        water = mix(water, vec3(.935,.989,.91), air * .79);
        // Shadow along the rock margins pools in the whitewater.
        float shade = (1. - smoothstep(.0, 2.5, flow.w * -1.)) * (.7 + .3 * roll);
        water *= mix(vec3(1.), vec3(.65,.82,.91), shade);
        float lips = 1. - smoothstep(.0, .31, abs(flow.z));
        water = mix(water, vec3(.042,.239,.287), lips * .55 * (1. - white));
        // Cross-light catches the thinning skin where it turns away
        // from the sky before the deep folds pull under.
        float rollLight = 1. - smoothstep(.0,.16,abs(flow.z + .05 + .16 * (roll - .5)));
        water = mix(water, vec3(.876,.957,.844), rollLight * (.15 + .58 * line));
        float shine = smoothstep(.57, .69, .6 * fine + .4 * line);
        water = mix(water, vec3(.96,.985,.89), shine * (.32 + .24 * lips));
        wash = vec4(mix(water * uLight, uFogColor, fog), 1.);
      }`,
  }));
}

// Translucent washes share the game's light, clock and reflection.
// Keep them out of the pen buffer so only the solid riverbank takes ink.
export function airborneMist(brush: Brush) {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, uniforms: GU, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      ${WAVES}
      in vec4 aTex;
      out vec3 at;
      out float depth, coverage;
      uniform int uPass;
      uniform float uTime;
      void main() {
        bool lake = aTex.z < 0.;
        vec4 world = modelMatrix * vec4(position, 1.);
        if (lake) world.y = waveSurface(world.xz) + .043;
        vec4 eye = viewMatrix * world;
        depth = -eye.z;
        at = aTex.xyz;
        coverage = aTex.w;
        // Rounded flecks follow short ballistic arcs without casting
        // polygon outlines in the ink pass.
        if (at.z > 3.) {
          float seed = aTex.w;
          float lift = .48 + 1.24 * fract(seed * 41.57);
          float t = fract(uTime * sqrt(9.81 / (8. * lift)) + seed);
          vec3 arc = vec3(-t * (.9 + 2.3 * seed), 4. * lift * t * (1. - t), t * 2.4 * (fract(seed * 12.7) - .5));
          eye.xyz += mat3(modelViewMatrix) * arc;
          vec2 size = vec2(.027, .051) * (.57 + .84 * seed) * smoothstep(0.,.14,min(t,1.-t));
          // The creek varies scale and leans droplets into their arcs.
          // Keep the unit quad intact so its soft rim is never clipped.
          vec2 fleck = at.xy * size;
          if (at.z != 4.) {
            fleck *= at.z - 3.;
            float along = (modelViewMatrix * vec4(arc.x, 0., arc.z, 0.)).x;
            fleck.x += fleck.y * clamp(along * (1. - 2. * t), -.46, .46);
          }
          eye.xy += fleck;
        }
        gl_Position = (uPass == 1 || (lake && uPass == 2)) ? vec4(0.,0.,2.,1.) : projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE}
      in vec3 at;
      in float depth, coverage;
      uniform vec3 uLight;
      uniform float uTime, uFogDensity;
      layout(location=0) out vec4 wash;
      void main() {
        if (at.z > 3.) {
          float bead = 1. - smoothstep(.18, 1., dot(at.xy, at.xy));
          wash = vec4(vec3(.97,1.,.96) * uLight, bead * .79 * exp(-uFogDensity * depth));
          return;
        }
        if (at.z < 0.) {
          // Local jets converge into long eddies. Narrow broken rims
          // of foam survive several metres past the strongest current.
          float fan = vnoise(vec2(at.x * .7, at.y * .2));
          vec2 flow = vec2(at.x + .68 * fan, at.y - 1.45 * uTime);
          vec2 turn = vnoise4(flow * vec2(1.57, 1.05)).rg;
          vec2 drift = flow + .55 * (turn - .5);
          float tide = fbm(drift * vec2(.9, 1.38));
          float lace = depth > 48. ? .5 : mix(fbm(drift * vec2(3.5, 6.3)), .5, smoothstep(19.,48.,depth));
          float ridge = .74 * tide + .26 * lace;
          float rim = 1. - smoothstep(.008, .047, abs(ridge - .48));
          float white = mix(max(rim, smoothstep(.56, .69, ridge)), .38, smoothstep(35., 93., depth));
          float distanceOut = at.y + (fan - .5) * 6.;
          float spread = smoothstep(0., 1.6, -at.z - 1.);
          float fade = spread * (1. - smoothstep(3., 12., distanceOut)) * smoothstep(-1., .82, at.y);
          vec3 suds = mix(vec3(.51,.74,.72), vec3(.96,.987,.91), white);
          wash = vec4(suds * uLight, (.36 + .64 * white) * fade * exp(-uFogDensity * depth));
          return;
        }
        vec2 q = at.xy + vec2(12.4 * at.z - .22 * uTime, -uTime * .83);
        float fibre = fbm(q * vec2(1.6, 2.3));
        float cloud = 1.21 + 1.88 * fbm(q * .61) - .24 * at.z;
        float above = at.y + .86 * (.5 - fibre);
        float plume = depth > 58. ? .5 : mix(smoothstep(.25,.75,fbm(q*vec2(3.8,4.2) + 1.23*fibre)), .5, smoothstep(31.,58.,depth));
        float alpha = (1. - smoothstep(.21, cloud, above)) * (.32 + .41 * fibre + .58 * plume);
        alpha *= smoothstep(-.18, .26, at.y) * (1. - smoothstep(.04, 1., abs(coverage)));
        vec3 air = mix(vec3(.67,.861,.89), vec3(.998,.989,.906), plume);
        wash = vec4(air * uLight, alpha * exp(-uFogDensity * depth));
      }`,
  });
  return brush.mesh(material);
}

function ledgeGrowth(rock: Brush) {
  const blade = rng(17);
  const spores = rng(5684);
  return (centre: THREE.Vector3, courses: THREE.Vector3[][], tilt: number, lean: number) => {
    // Follow actual top triangles over their bevels. The green breaks
    // into smaller yellow-green flecks going down the wet edge.
    for (let j = 0; j < courses[2].length; j++) {
      const k = (j + 1) % courses[2].length;
      const left = courses[2][j], right = courses[2][k];
      if (left.x > centre.x || spores() < .41) continue;
      const tint = spores() < .5 ? '#747b43' : '#576534';
      const turf = Array.from({ length: 7 }, (_, i) => {
        const u = i / 6;
        const edge = left.clone().lerp(right, u);
        const reach = Math.sin(u * Math.PI) * (.13 + .26 * spores());
        const low = courses[1][j].clone().lerp(courses[1][k], u);
        const top = edge.clone().lerp(centre, reach);
        top.y += .02;
        const fringe = edge.clone().lerp(low, reach * (.11 + .47 * spores()));
        fringe.y += .041;
        edge.y += .035 + .037 * spores();
        return [top, edge, fringe];
      });
      rock.grid(turf, (_, row) => row === 0 ? tint : spores() > .28 ? '#414e2a' : '#686a37',
        () => THIN, { kind: KIND.PLAIN });
      // Round ochre crusts trail away from each moss patch.
      for (let n = 1; n <= 5; n++) {
        const dot = turf[n][0].clone().lerp(centre, (n % 3) * .045);
        const size = Math.min(.13, left.distanceTo(right) * .074);
        const r = size * (n % 2 ? .81 : .57);
        const fleck = [-1, 1].map(side => [-1, 0, 1].map(dx => {
          const dz = side * (dx ? .32 : .95);
          return new THREE.Vector3(dot.x + dx * r, dot.y + (tilt * dx + lean * dz) * r + .01, dot.z + dz * r);
        }));
        rock.grid(fleck, () => n % 2 ? '#988846' : '#75813b', () => THIN, { kind: KIND.PLAIN });
      }
      if (blade() > .58 || left.y < 1.26 || left.distanceTo(right) < 1) continue;
      const tuft = turf[2 + Math.floor(blade() * 3)][1];
      const bladeLength = .34 + blade() * .41;
      for (let n = 0; n < 11; n++) {
        const h = bladeLength * (.39 + .62 * blade()), w = .008 + .013 * blade();
        const x0 = tuft.x + blade() * .15, z0 = tuft.z + (blade() - .5) * .23;
        const bend = (blade() - .5) * 1.08;
        const leaf = [-1, 1].map(side => [
          new THREE.Vector3(x0, tuft.y - .24, z0 + side * w),
          new THREE.Vector3(x0 - .034, tuft.y + h * .54, z0 + bend * .34 + side * w),
          new THREE.Vector3(x0 - .14, tuft.y + h * (1 - Math.abs(bend)), z0 + bend + side * .001),
        ]);
        const tip = blade() < .23 ? '#c6a450' : '#919142';
        rock.grid(leaf, (_, row) => row ? tip : '#566231', () => THIN, { kind: KIND.PLAIN });
      }
    }
  };
}

function buildShelf(
  rock: Brush, f: Falls, runs: number[][], crest: (z: number) => number, random: () => number,
) {
  const splitsChutes = (z: number) => f.carry !== DRAW_CARRY && z > 2 && z < 3;
  const fault = rng(3221);
  const stone = ['#505560', '#776a62', '#595b64', '#857668', '#384955', '#686573'];
  const wet = new THREE.Color('#1c3941'), rim = new THREE.Color('#b69467');
  const pigment = new THREE.Color();
  const cover = ledgeGrowth(rock);
  const toes: number[] = [];
  const slab = (x: number, z: number, top: number, length: number, width: number) => {
    if (x < -7 && x >= -9) toes.push(z);
    // Keep broken rock at the channel margins. Only the lowest tips
    // can stand directly in the impact line.
    if (x <= -9) {
      const clearance = Math.max(...runs.map(([a, b]) => Math.min(z - a, b - z)));
      const scour = THREE.MathUtils.smoothstep(clearance, -.7, 3.8);
      top *= 1 - .81 * scour;
      width *= 1 - .37 * scour;
      length *= 1 - .27 * scour;
    }
    const stoneColour = stone[Math.floor(random() * stone.length)];
    const split = splitsChutes(z) && x < 0;
    const tilt = .48 * (random() - .5), angle = random() * .64, lean = (split ? .21 : .51) * (random() - .5);
    // Fractured bedrock has a common dip and an uneven, bevelled rim.
    // Build the courses from the same joints to leave a step at the seam.
    const perimeter = Array.from({ length: 9 }, (_, j) => {
      const a = angle + (j + .22 * Math.sin(2.63 * j + z)) * Math.PI * 2 / 9;
      const r = .73 + .33 * fault();
      return [Math.cos(a) * length * r, Math.sin(a) * width * r];
    });
    const centre = new THREE.Vector3(x, top, z);
    const layers = x > 0 ? 1 : Math.max(1, Math.round(top / 2.4));
    for (let layer = 0; layer < layers; layer++) {
      const base = layer * (top + .7) / layers - .7;
      const cap = base + (top + .7) / layers;
      const scale = 1 - layer * (split ? .24 : .112);
      const courses = [
        [base - .53, layer ? .85 : 1.24],
        [cap - .56, layer ? .89 : .98],
        [cap, layer ? .64 : .8],
      ].map(([h, r]) =>
        perimeter.map(([dx, dz]) => {
          // River-facing shoulders recede unevenly under the lip.
          const worn = .5 + .5 * Math.cos(dx * .84 + dz + z);
          const bevel = h === cap ? .94 - .23 * worn : 1;
          const k = scale * r * bevel * (.9 + .19 * fault());
          const breakHeight = h < cap && h > base ? Math.min(.7, top * .21) * worn : 0;
          const y = h - breakHeight + tilt * dx + lean * dz + Math.min(.33, top * .36) * fault();
          return new THREE.Vector3(THREE.MathUtils.clamp(x + dx * k, -12.96, 12.96),
            !layer && h < base ? Math.min(-.6, y) : y,
            THREE.MathUtils.clamp(z + dz * k, -f.span, f.span));
        }));
      const vertices: number[] = [];
      const face = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
        vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      const underside = new THREE.Vector3(x, base - .53, z);
      centre.y = cap;
      for (let j = 0; j < perimeter.length; j++) {
        const k = (j + 1) % perimeter.length;
        for (let level = 0; level < 2; level++) {
          const low = courses[level], high = courses[level + 1];
          face(low[j], high[j], low[k]);
          face(low[k], high[j], high[k]);
        }
        face(centre, courses[2][k], courses[2][j]);
        if (layer) face(underside, courses[0][j], courses[0][k]);
      }
      const granite = new THREE.BufferGeometry();
      granite.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      granite.computeVertexNormals();
      const start = rock.c.length;
      rock.add(granite, stoneColour, {
        kind: KIND.STONE, id: x <= -9 && cap < 1.3 ? THIN : undefined,
      });
      // Blue-black wet feet and the occlusion below a projecting ledge.
      for (let i = start; i < rock.c.length; i += 3) {
        // The shared glacial outcrop material expects a negative seed
        // and a metre frame centred on each joint.
        const k = i / 3 * 4;
        const y = rock.p[i + 1];
        rock.t[k] = rock.p[i] - x;
        rock.t[k + 1] = y - .5 * (cap + base);
        rock.t[k + 2] = rock.p[i + 2] - z;
        rock.t[k + 3] = -rock.t[k + 3] - .01;
        const damp = 1 - THREE.MathUtils.smoothstep(y, -.25, 2.2);
        const shadow = 1 - THREE.MathUtils.smoothstep(y, base, cap);
        const lip = THREE.MathUtils.smoothstep(y, cap - .7, cap + .33);
        pigment.fromArray(rock.c, i).lerp(rim, .32 * lip).lerp(wet, .76 * damp)
          .multiplyScalar(1 - .52 * shadow).toArray(rock.c, i);
      }
      granite.dispose();

      if (layer === layers - 1 && cap >= .76 && x <= 0 && length >= 1.25) cover(centre, courses, tilt, lean);
    }
  };
  // Broken granite at the head and foot. Leave wide, uneven tongues of
  // turquoise between the higher rock spurs.
  for (let z = -f.span + 2; z <= f.span; z += 2.4) {
    const inFlow = runs.some(([a, b]) => z > a && z < b);
    slab(.6, z, crest(z) * (inFlow ? .79 : 1.05), 5, 3.7);
    slab(6.8, z, crest(z) * (.48 + random() * .53), 5.8, 3.6);
    slab(10, z, .8 + random() * 2.6, 2.65, 3.6);
    if (!inFlow) {
      slab(-3.7, z, crest(z) * (.94 + random() * .37), 4.8, 3.9);
      const split = splitsChutes(z);
      slab(-7.6, z, 1.2 + random() * 3.2, split ? 3.6 : 4.1, split ? 2.22 : 3.1);
    }
    if (random() < .46) slab(-9, z, .35 + random() * 1.6, 2 + random(), 1.5 + random());
  }
  // Plates loosened from each buttress. Leave the channels between
  // them clear and keep even the tips inside the collision shelf.
  for (const z of toes) {
    const direction = random() < .5 ? -1 : 1;
    const height = .28 + random() ** 2 * 1.13;
    const depth = .63 + .66 * random();
    for (let j = 0; j < 4; j++) {
      const size = 1 - .23 * j;
      const along = -10.45 - random() * .8;
      const across = z + direction * (1.15 + j * .54 + random() * .5);
      if (Math.abs(across) + 1.7 < f.span) {
        slab(along, across, height * size, depth * size, 1.48 * size);
      }
    }
  }
}

// Local x runs up the river, z along the lip. The same curve carries the
// sheets and the white streaks, which accelerate as they fall.
export function buildFalls(f: Falls) {
  const group = new THREE.Group();
  group.name = f.name;
  const rock = new Brush(217);
  const random = rng(f.span);
  const draw = f.carry === DRAW_CARRY;
  const runs = draw ? [[-33, -19], [-16, 5], [8, 25]] : [[-10, 2], [3, 11]];
  const notch = (z: number, centre: number, width: number) =>
    1 - THREE.MathUtils.smoothstep(Math.abs(z - centre), 0, width);
  // A broad chute over the Draw's high centre and a lower side spill.
  // Fishhook forks around a slanted shelf and narrows to the right.
  const crest = (z: number) => f.height + .37 * Math.sin(.32 * z) + .092 * Math.cos(1.6 * z)
    + (draw ? .71 * notch(z, -9, 7.4) - 1.6 * notch(z, 14, 11) - 1.2 * notch(z, -26, 8)
      : .44 * notch(z, -3, 6) - 1.17 * notch(z, 7.4, 6.5));
  const lip = (z: number) => -3.7 + .65 * Math.sin(.51 * z) + .14 * Math.cos(z * 1.8)
    + (draw ? .92 * notch(z, -5, 3.8) - 1.23 * notch(z, -12, 4) : -.84 * notch(z, -2.7, 4.3));
  // Water clears the shelf at different speeds and fans out in the air.
  const reach = (z: number) => (5.3 + .53 * Math.sin(z * .86) + .23 * Math.cos(z * 2.3))
    * Math.sqrt(crest(z) / f.height);
  const drift = (z: number) => .56 * Math.sin(.6 * z) - .35 * Math.cos(1.12 * z);
  const drop = (z: number, t: number) => new THREE.Vector3(
    lip(z) - reach(z) * t, crest(z) * (1 - t * t), z + drift(z) * t * t);
  buildShelf(rock, f, runs, crest, random);
  const spray = new Brush(816);
  const haze = new Brush(471);
  const sheet = new Brush(264);
  const flecks: {
    start: number; end: number; z: number; phase: number; speed: number;
    lip: number; height: number; drift: number; reach: number;
  }[] = [];
  const mist = rng(463);
  for (const [a, b] of runs) {
    const columns = (b - a) * 5;
    const ribbons = Array.from({ length: columns + 1 }, (_, i) => {
      const z = a + (b - a) * i / columns;
      const h = crest(z);
      return [
        new THREE.Vector3(8, -.4, z), new THREE.Vector3(6, h * .72, z),
        new THREE.Vector3(3, h * .94, z), new THREE.Vector3(-1, h, z),
        ...Array.from({ length: 12 }, (_, j) => drop(z, j / 10)),
      ];
    });
    // The moving wash flows along lines of equal travel time. Stretch
    // the marks with the accelerating current instead of tiling the face.
    sheet.grid(ribbons, () => '#81bfb9', () => THIN, {
      kind: KIND.CASCADE,
      tex: (i, j) => {
        const z = ribbons[i][0].z;
        const flight = Math.sqrt(2 * crest(z) / 9.81);
        const d = j < 4 ? (lip(z) - ribbons[i][j].x) / reach(z) : (j - 4) * .1;
        return [z, d * flight, d, -Math.min(z - a, b - z)];
      },
    });
    // A continuous breaking roller follows the impact line, folding
    // over itself in the deeper channels and thinning around the sides.
    const boil = rng(a);
    const jet = Array.from({ length: columns + 1 }, (_, i) => {
      const z = a + i * .2;
      const end = Math.min(1, z - a, b - z);
      const cresting = .5 + .31 * Math.sin(1.42 * z) + .19 * Math.sin(3.24 * z);
      const height = end * (.19 + .34 * cresting + .059 * boil());
      const foot = drop(z, 1);
      const width = 1.19 + .31 * Math.sin(z * 1.34) + .21 * boil();
      return [[-1, -.46], [-.56, .37], [.08, .72], [.35, 1], [.63, .76],
        [.92, .45], [1.24, .31], [1.53, .14], [1.87, -.48]].map(([x, y]) =>
        new THREE.Vector3(foot.x - width * x, y * height, foot.z + (z - foot.z) * .65));
    });
    // Overlapping sprays taper to nothing on both sides, avoiding
    // a continuous translucent wall across the exposed rock faces.
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 2 + layer * 2; i < columns; i += 8) {
        const foot = jet[i][3];
        const x = foot.x - .58 - 1.17 * layer;
        const width = 1.55 + .56 * boil();
        const height = 2.21 + 1.51 * boil();
        const plume = [-1, 1].map(side => [0, 1].map(top =>
          new THREE.Vector3(x - .53 * top + .28 * side, -.23 + top * height, foot.z + side * width)));
        haze.grid(plume, () => '#fff', () => THIN, {
          tex: (u, v) => [plume[u][v].z, v * 3.32 - .23, layer, 2 * u - 1],
        });
      }
    }
    sheet.grid(jet, () => '#d8eee3', () => THIN, {
      tex: (i, j) => [jet[i][j].z, .32 * j, jet[i][j].y, 1],
    });
    // A thin layer follows the same waves as the lake. Distance
    // downstream is measured from each specific point of impact.
    const channels = (b - a + 2) * 2;
    const wake = Array.from({ length: channels + 1 }, (_, i) => {
      const z = a + i * .5 - 1;
      return Array.from({ length: 33 }, (_, j) =>
        new THREE.Vector3(lip(z) - reach(z) - (j * .5 - 1), 0, z));
    });
    haze.grid(wake, () => '#fff', () => THIN, {
      tex: (i, j) => [wake[i][j].z, j * .5 - 1, -1 - .5 * Math.min(i, channels - i), 0],
    });
    for (let i = 0; i < columns; i++) {
      const z = a + mist() * (b - a);
      const foot = drop(z, 1);
      foot.y += .23;
      const seed = mist();
      haze.grid([[foot, foot], [foot, foot]], () => '#fff', () => THIN, {
        tex: (u, v) => [2 * u - 1, 2 * v - 1, 4, seed],
      });
      const start = spray.p.length / 3;
      // Taper both ends of a broken glint. The prototype stores a
      // time offset along its length. Bend it to the parabola below.
      const span = .025 + random() ** 1.4 * .2;
      const width = .009 + random() ** 2 * .028;
      spray.grid([-1, 1].map(side => [0, .28, .64, 1].map((v, j) =>
        new THREE.Vector3(0, v * span, width * side * [.05, 1, .46, .05][j]))),
        () => i % 3 ? '#fbfff3' : '#c0ede5', () => THIN, { kind: KIND.PLAIN });
      flecks.push({
        start, end: spray.p.length / 3, z, phase: random(),
        speed: Math.sqrt(9.81 / (2 * crest(z))),
        lip: lip(z), height: crest(z), drift: drift(z), reach: reach(z),
      });
    }
  }
  const terrain = rock.mesh(cutawayMaterial);
  const motion = spray.mesh();
  terrain.position.set(f.x, 0, f.z);
  terrain.rotation.y = f.angle;
  // Keep pale streaks readable against both the shadowed and lit folds.
  const paint = motion.geometry.getAttribute('aInfo');
  for (const p of flecks) {
    for (let i = p.start; i < p.end; i++) paint.setY(i, .59);
  }
  motion.position.copy(terrain.position);
  motion.rotation.copy(terrain.rotation);
  motion.geometry.boundingSphere = terrain.geometry.boundingSphere!.clone();
  const positions = motion.geometry.getAttribute('position') as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const signs = new Brush(592);
  blaze(signs, f.carry, false);
  blaze(signs, f.carry, true);
  const cloud = airborneMist(haze);
  cloud.position.copy(terrain.position);
  cloud.rotation.copy(terrain.rotation);
  const face = fallingWater(sheet, draw ? 0 : 17);
  face.position.copy(terrain.position);
  face.rotation.copy(terrain.rotation);
  group.add(terrain, motion, signs.mesh(), cloud, face);

  const rest = positions.array.slice();
  let lastTime = -1;
  function update(time: number) {
    if (time === lastTime) return;
    lastTime = time;
    for (const p of flecks) {
      const t = (time * p.speed + p.phase) % 1;
      const h = p.height, r = p.reach, dx = p.lip, dz = p.drift;
      const size = Math.min(1, t * 10, (1 - t) * 10);
      for (let i = p.start; i < p.end; i++) {
        const u = t + rest[3 * i + 1] * size;
        positions.setXYZ(i, dx - (r + .16) * u, h * (1 - u * u) + .065,
          p.z + dz * u * u + rest[3 * i + 2] * size);
      }
    }
    positions.needsUpdate = true;
  }
  return { group, update, site: f };
}
