/** The stations ashore and the packs on the crew’s backs. */
import * as THREE from 'three';
import type { CampStation } from '../data/camp.ts';
import { campFloor } from './ground.ts';
import type { GameState, PlayerId } from '../sim/types.ts';
import type { CanoeView } from './canoe.ts';
import { Builder, THIN } from './b2/geo.js';
import { GU } from './b2/palette.js';
import { ISLAND_BUDGET } from './budget.ts';
import { CREW_LAYER } from './b2/post.js';
import { CAMP_ART, campPack } from './camp-pieces.ts';
import { instancedMesh } from './props.ts';
import { EMBER } from './world/kit.ts';
import { crewOf } from './crew.ts';

const TONGUES = 9;
const SPARKS = 7;

/** An orange curl with a yellow core. Smaller instances are airborne sparks. */
function flame(): THREE.InstancedMesh {
  const b = new Builder(407);
  // Sweep a narrow, curling tip out of a broad low base. Keep the hot
  // streak on one flank so turning the instance changes its silhouette.
  const rings = [
    [0, .053, 0], [.12, .107, -.016], [.29, .099, -.026], [.5, .063, .022],
    [.7, .031, .048], [.86, .013, .032], [1, .001, -.006],
  ];
  const paint = ['#ff6024', '#ff8224', '#ffae36', '#ff922b', '#ff7120', '#ff5e23'];
  const hot = ['#ffbf55', '#fff1a4', '#ffe678', '#ffce55', '#ffab38', '#ff8020'];
  b.grid(rings.map(([y, r, x]) => Array.from({ length: 8 }, (_, j) => {
    const t = j * Math.PI * 2 / 7;
    return new THREE.Vector3(x + r * Math.cos(t), y, r * Math.sin(t) * .74);
  })), (i,j) => (j === 1 || j === 4 || (i < 3 && j === 5) ? hot : paint)[i], () => THIN, { kind: EMBER.kind });
  const geometry = b.geometry();
  const info = geometry.getAttribute('aInfo');
  for (let i = 0; i < info.count; i++) info.setY(i, EMBER.glow);
  const mesh = instancedMesh(geometry, Array.from({ length: TONGUES + SPARKS }, () => ({ x: 0, y: 0, z: 0, yaw: 0, scale: 1 })), 85);
  mesh.name = 'flames';
  mesh.matrixAutoUpdate = true;
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.4);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  return mesh;
}

const brush = new THREE.Object3D();

function burn(mesh: THREE.InstancedMesh, time: number): void {
  const wind = GU.uWind.value;
  const lean = Math.min(0.25, wind.z * 0.04);
  for (let i = 0; i < mesh.count; i++) {
    const angle = i * 2.4;
    const wave = time * (6 + i * 0.54) + angle;
    if (i < TONGUES) {
      const radius = i < 2 ? 0.046 : 0.196 + .029 * Math.sin(angle * 2);
      const length = (i < 2 ? .62 : .47 + .074 * Math.sin(angle)) * (.91 + .15 * Math.sin(wave) + .09 * Math.cos(wave * 1.49));
      brush.position.set(radius * Math.sin(angle), 0, radius * Math.cos(angle));
      brush.scale.set(1, length, 1);
      brush.rotation.set(lean * wind.y + 0.13 * Math.cos(wave), angle + .46 * Math.sin(wave * .54), -lean * wind.x + 0.1 * Math.sin(wave * 0.6), 'XZY');
    } else {
      const age = (time * 0.84 + i / SPARKS) % 1;
      const size = Math.sin(Math.PI * age);
      brush.position.set(0.19 * Math.sin(wave * 0.24) + wind.x * lean * age * 2, 0.49 + age, 0.21 * Math.cos(angle) + wind.y * lean * age * 2);
      brush.rotation.set(0, angle, 0.42 * Math.sin(wave * 0.44));
      brush.scale.set(0.085 * size, 0.059 * size, 0.085 * size);
    }
    brush.updateMatrix();
    mesh.setMatrixAt(i, brush.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/** A single translucent brush stroke. At First Fire it rises above the
 * treetops to guide the crossing. A smoker gets a short curl at its vent. */
function smoke(hearth = false, ahead = false): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { t: { value: 0 }, wind: GU.uWind, fog: GU.uFogDensity, dark: GU.uDark, uPass: GU.uPass, hearth: { value: +hearth }, ahead: { value: +ahead } },
    vertexShader: /* glsl */ `
      uniform float t, fog, hearth, ahead;
      uniform vec3 wind;
      out vec2 at;
      out float opacity;
      void main(){
        float h = uv.y;
        float distanceToFire = distance(cameraPosition, modelMatrix[3].xyz);
        float plume = hearth * smoothstep(9., 85., distanceToFire);
        float height = mix(1.89 + 1.48*h, .64 + (6.3 + (7.2 + 11.*ahead)*plume)*h, hearth);
        vec4 p = modelMatrix * vec4(0., height, 0., 1.);
        p.xz += wind.xy * min(1.25,wind.z*.19) * h*h * (1. + 2.3*hearth + 4.*plume);
        vec4 eye = viewMatrix * p;
        float curl = sin(10.*h - 2.*t) * (.016 + .10*h);
        float rise = t*.68;
        float drift = sin(12.*h - rise) * (.14 + .53*h) + sin(20.*h - 1.63*rise) * .097;
        eye.x += mix(curl, drift*(.53 + 1.18*plume), hearth)
          + position.x*(.126 + .39*h)*(1. + 1.55*hearth + 6.7*plume);
        at = uv;
        opacity = exp(eye.z * fog * (1. - .9*ahead)) * (1. - h) * smoothstep(0., .065, h);
        if(hearth > .5) opacity *= (.52 + 1.9*plume) * (1. - smoothstep(190. + 60.*ahead, 242. + 56.*ahead, distanceToFire));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform float dark, t, hearth, ahead;
      uniform int uPass;
      in vec2 at;
      in float opacity;
      layout(location=0) out vec4 wash;
      void main(){
        if (uPass == 1) discard;
        float x = at.x - .5;
        float time = mix(t, t*.39, hearth);
        float edge = .38 + .084*sin(15.*at.y - 3.*time);
        float body = 1. - smoothstep(edge-.04,edge,abs(x));
        float line = 1. - smoothstep(.028,.055+.06*hearth,abs(x+.22*sin(at.y*12.-time*2.)));
        wash = vec4(mix(vec3(.95,.91,.84), vec3(.47,.49,.53), ahead)*(1.-dark*.5), min(.9,opacity*(.29*body+.35*line)));
      }`,
  });
  const sheet = new THREE.PlaneGeometry(1, 1, 1, ISLAND_BUDGET.smokeSegments);
  sheet.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, hearth ? 7 : 2.6, 0), hearth ? 15 : 2);
  const mesh = new THREE.Mesh(sheet, material);
  mesh.name = 'smoke';
  return mesh;
}

class Station {
  readonly mesh: THREE.Mesh;
  readonly station: CampStation;
  readonly fire?: THREE.InstancedMesh;
  readonly smoke?: ReturnType<typeof smoke>;

  constructor(station: CampStation) {
    this.station = station;
    const b = new Builder(2901);
    CAMP_ART[station](b);
    this.mesh = b.mesh();
    this.mesh.name = 'camp:' + station;
    this.mesh.rotation.order = 'YXZ';
    if (station === 'fire' || station === 'forge') {
      this.fire = flame();
      if (station === 'forge') {
        this.fire.position.set(-0.216, 0.781, -0.112);
        this.fire.scale.set(0.74, 0.32, 0.74);
      } else this.fire.position.y = 0.177;
      this.mesh.add(this.fire);
    } else if (station === 'smoker') {
      this.smoke = smoke();
      this.mesh.add(this.smoke);
    }
  }

  place(x: number, z: number, heading: number, time: number): void {
    const mesh = this.mesh;
    if (!mesh.visible || mesh.position.x !== x || mesh.position.z !== z || mesh.rotation.y !== -heading) {
      mesh.position.set(x, campFloor(x, z), z);
      mesh.rotation.y = -heading;
      if (this.fire) this.fire.rotation.y = heading;
      // Set the low ring and cot flush to the hill. The bench and masonry have deep feet.
      if (this.station === 'fire' || this.station === 'bed') {
        const dx = 0.6 * Math.cos(heading);
        const dz = 0.6 * Math.sin(heading);
        mesh.rotation.z = Math.atan((campFloor(x + dx, z + dz) - campFloor(x - dx, z - dz)) / 1.2);
        mesh.rotation.x = Math.atan((campFloor(x + dz, z - dx) - campFloor(x - dz, z + dx)) / 1.2);
      }
    }
    mesh.visible = true;
    if (this.fire) burn(this.fire, time);
    if (this.smoke) this.smoke.material.uniforms.t.value = time;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.fire?.geometry.dispose();
    this.fire?.dispose();
    this.smoke?.geometry.dispose();
    this.smoke?.material.dispose();
  }
}

export class CampView {
  readonly group = new THREE.Group();
  private readonly stations = new Map<string, Station>();
  private readonly placed = new Set<string>();
  private readonly packs = new Map<PlayerId, THREE.Mesh>();
  private readonly hearths: THREE.InstancedMesh[] = [];
  private readonly trails: ReturnType<typeof smoke>[] = [];

  /** The permanent cooking pots are already lit in the rules and throw
   * light after dusk. Seat the flame on the logs below the hanging pot. */
  addHearth(at: THREE.Vector3, guide = false, yaw = 0): void {
    const fire = flame();
    fire.userData.basis = new THREE.Vector4(at.x, at.z, Math.cos(yaw), Math.sin(yaw));
    fire.position.copy(at);
    fire.position.y += .145;
    fire.scale.set(1.07, .84, 1.07);
    this.hearths.push(fire);
    this.group.add(fire);
    if (guide) {
      // Seen across the big lake against its mist, a pale smoke is no smoke: the second stands taller and greyer.
      const trail = smoke(true, this.trails.length > 0);
      trail.position.copy(at);
      trail.name = this.trails.length ? 'smoke ahead' : 'First Fire smoke';
      this.trails.push(trail);
      this.group.add(trail);
    }
  }

  sync(state: GameState, crew: Pick<CanoeView, 'figureOf'> | null, time: number): void {
    const here = crewOf(state).local.position;
    for (const trail of this.trails) {
      trail.visible = Math.hypot(here.x - trail.position.x, here.z - trail.position.z) < (trail.material.uniforms.ahead.value ? 300 : 265);
      trail.material.uniforms.t.value = time;
    }
    const hearth = GU.uHearth.value;
    hearth.set(0, 0, 0, 0);
    let nearest = 24;
    for (const fire of this.hearths) {
      const distance = Math.hypot(here.x - fire.position.x, here.z - fire.position.z);
      if (import.meta.env?.MODE === 'beta' && distance < nearest) {
        hearth.copy(fire.userData.basis);
        nearest = distance;
      }
      fire.visible = distance < 92;
      if (fire.visible) burn(fire, time);
    }
    const placed = this.placed;
    placed.clear();
    for (const piece of state.camp) {
      if (!piece.position) continue;
      const key = piece.owner + ':' + piece.station;
      placed.add(key);
      let station = this.stations.get(key);
      if (!station) {
        station = new Station(piece.station);
        this.stations.set(key, station);
        this.group.add(station.mesh);
      }
      station.place(piece.position.x, piece.position.z, piece.heading, time + piece.owner * 0.71);
    }
    for (const [key, station] of this.stations) station.mesh.visible = placed.has(key);


    // Each crew member can carry a different set of stations. One pack follows
    // their torso until they board, put it down, go to sleep or leave the crew.
    for (const [id, pack] of this.packs) {
      if (!state.players.some((p) => p.id === id)) {
        pack.removeFromParent();
        pack.geometry.dispose();
        this.packs.delete(id);
      }
    }
    for (const player of state.players) {
      const carried = player.connected && player.mode === 'foot' && !player.asleep
        && state.camp.some((piece) => piece.owner === player.id && !piece.position);
      const figure = carried && crew?.figureOf(player.id);
      let pack = this.packs.get(player.id);
      if (!figure) {
        pack?.removeFromParent();
        continue;
      }
      // createPaddler's first group pivots at the hips, including the jump and landing poses.
      const torso = figure.children.find((child) => child instanceof THREE.Group) ?? figure;
      if (!pack) {
        pack = campPack();
        pack.layers.enable(CREW_LAYER);
        this.packs.set(player.id, pack);
      }
      pack.position.y = torso === figure ? 0.8 : 0;
      if (pack.parent !== torso) torso.add(pack);
    }
  }

  dispose(): void {
    for (const pack of this.packs.values()) {
      pack.removeFromParent();
      pack.geometry.dispose();
    }
    this.packs.clear();
    for (const station of this.stations.values()) station.dispose();
    this.stations.clear();
    for (const fire of this.hearths) {
      fire.geometry.dispose();
      fire.dispose();
    }
    this.hearths.length = 0;
    for (const trail of this.trails) {
      trail.geometry.dispose();
      trail.material.dispose();
    }
    this.trails.length = 0;
    this.group.clear();
  }
}
