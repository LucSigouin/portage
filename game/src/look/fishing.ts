import * as THREE from 'three';
import type { CameraPose } from '../client/contracts.ts';
import { NODES_BY_ID } from '../data/nodes.ts';
import { FLIGHT, castMetres, pulling } from '../sim/fishing.ts';
import type { Fishing } from '../sim/fishing.ts';
import { nodeYaw, terrainHeight, waterRoughnessAt, waveHeight } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { Builder, THIN } from './b2/geo.js';
import { KIND } from './b2/detail.js';
import type { Water } from './b2/water.js';

const brass = '#edbb61', thread = '#a6341d', iron = '#253637', ivory = '#fff3ce';
const shaft = 2.55;
function cane() {
  const b = new Builder(90);
  b.beam([0,0,.28], [0,0,-.5], .043, '#b97a42', {kind:KIND.WOOD, r2:.036}, 12);
  b.beam([0,0,-.48], [0,0,-shaft], .025, '#d59945', {kind:KIND.WOOD, r2:.006}, 10);
  for (const [z,r] of [[.1,.045],[-.17,.044],[-.38,.042],[-.49,.039],[-.92,.023],[-1.52,.019],[-2.11,.013],[-2.52,.01]]) {
    for (const [offset,length,color] of [[0,1.6,thread],[1.6,.5,brass],[2.1,.55,iron]] as const) {
      b.beam([0,0,z-offset*r],[0,0,z-(offset+length)*r],r,color,{},10);
    }
    if (z < -.6) b.torus(r*1.25,.004,iron,{pos:[0,-r*2,z],id:THIN},12,5);
  }
  b.beam([0,0,-.27],[0,-.085,-.27],.017,iron);
  for (const x of [-.058,.058]) {
    b.cyl(.104,.104,.017,iron,{pos:[x,-.13,-.27],rot:[0,0,1.57]},20);
    b.torus(.099,.009,brass,{pos:[x,-.13,-.27],rot:[0,1.57,0]},20);
  }
  b.cyl(.078,.078,.102,'#9aaf9b',{pos:[0,-.13,-.27],rot:[0,0,1.57]},20);
  b.beam([-.076,-.13,-.27],[-.076,-.08,-.34],.012,brass);
  b.beam([-.076,-.08,-.34],[-.135,-.08,-.34],.021,iron);
  return b.mesh();
}

function bobber() {
  const b = new Builder(91);
  b.beam([0,-.15,0],[0,.32,0],.019,iron);
  b.sphere(.107,ivory,{scale:[1,1.12,1], pos:[0,.036,0]},16);
  b.sphere(.109,'#e33e1d',{scale:[1,.9,1],pos:[0,.102,0],glow:.22},16);
  b.cyl(.023,.023,.086,'#ff5b22',{pos:[0,.31,0],glow:.45},10);
  b.cyl(.024,.024,.045,ivory,{pos:[0,.24,0]},10);
  return b.mesh();
}

/** A line in short, connected sections. Each section uses the same ink geometry. */
function filament() {
  const b = new Builder(92);
  b.beam([0,0,0],[0,0,1],.0035,ivory,{flat:true,glow:.5,id:THIN},5);
  const piece = b.mesh();
  return Array.from({length:16}, () => piece.clone());
}

// Prefer a cast across the port bow, but turn towards the lake if the canoe is close to land.
function openCast(state: GameState, preferred: number): number {
  const { x, z } = state.canoe.position;
  for (const turn of [0, -.7, .7, -1.4, 1.4, -2.1, 2.1, Math.PI]) {
    const angle = preferred + turn;
    let clear = true;
    for (let d = 3; d <= 14; d++) {
      if (terrainHeight(x + Math.sin(angle)*d, z - Math.cos(angle)*d) >= -.05) {
        clear = false;
        break;
      }
    }
    if (clear) return angle;
  }
  return preferred;
}

export class FishingView {
  readonly group = new THREE.Group();
  private rod = cane();
  private float = bobber();
  private line = filament();
  private change: Fishing['phase'] | undefined;
  private bearing = 0;
  private previous = new THREE.Vector3();
  private point = new THREE.Vector3();
  private tip = new THREE.Vector3();

  constructor() {
    this.group.add(this.rod,this.float,...this.line);
    this.group.visible = false;
  }

  sync(state: GameState, f: Fishing | undefined, water: Water): CameraPose | undefined {
    this.group.visible = !!f;
    if (!f) { this.change = undefined; return; }
    const { bank, phase, elapsed: t } = f;
    const origin = bank ? NODES_BY_ID[bank].position : state.canoe.position;
    if (!this.change || (phase === 'ready' && this.change !== 'ready')) {
      this.bearing = bank ? -nodeYaw(bank) : openCast(state, state.canoe.heading - .7);
    }
    const heading = this.bearing;
    const dirX = Math.sin(heading), dirZ = -Math.cos(heading);
    const ahead = bank ? 1.85 : .86;
    const x = origin.x + dirX*ahead, z = origin.z + dirZ*ahead;
    const y = bank ? Math.max(1.65, terrainHeight(x,z)+1.43) : 1.46;
    this.group.position.set(x,y,z);
    this.group.rotation.y = -heading;
    const fighting = phase === 'fight';
    const cast = phase === 'cast';
    const fly = cast ? Math.min(1,t/FLIGHT) : 1;
    const pull = pulling(f);
    const lift = phase === 'power' ? .2*f.power : cast ? .2*f.power*(1-fly)**6 - .19*Math.sin(fly*Math.PI)
      : fighting ? .13*Math.exp(-5*t) - f.tension*.14 + .012*Math.sin(t*19) : 0;
    const swing = fighting ? Math.sin(t*3.1)*.055 : 0;
    this.rod.position.set(.55,-.58,-.72);
    this.rod.rotation.set(.326+lift, -.042+swing, -.17, 'YXZ');
    this.tip.set(0,-.02,-shaft).applyQuaternion(this.rod.quaternion).add(this.rod.position);
    const dangling = phase === 'ready' || phase === 'power';
    const out = phase === 'wait' || phase === 'bite' || fighting;
    const distance = dangling ? 3 : fighting
      ? 3.65 + f.distance * (1 - 3.65 / castMetres(f.power)) : f.distance;
    const side = fighting ? Math.sin(t*3.1)*Math.min(.9,f.distance*.13) : 0;
    const fx = x + dirX*distance - dirZ*side, fz = z + dirZ*distance + dirX*side;
    const wave = waveHeight(fx,fz,state.time,waterRoughnessAt(fx,fz,state.weather.stormLevel));
    const dip = phase === 'bite' ? -.47 : phase === 'wait' && f.wait-t < 1 ? -.125*Math.sin(t*11)**2 : 0;
    this.float.visible = dangling || out || cast;
    this.float.position.set(side,wave-y+.02+dip,-distance);
    if (dangling || cast) {
      const a = dangling ? 0 : fly;
      this.point.set(.05*Math.sin(state.time*2),-.94,.04).add(this.tip);
      this.float.position.lerp(this.point,1-a);
      this.float.position.y += 5*a*(1-a);
    }
    this.float.rotation.z = pull ? .58*Math.sin(t*12) : .09*Math.sin(state.time*3);
    this.previous.copy(this.tip);
    for (const [i,link] of this.line.entries()) {
      link.visible = this.float.visible;
      const u = (i+1)/this.line.length;
      this.point.copy(this.tip).lerp(this.float.position,u);
      this.point.y += .32*u - (fighting ? .09 : out ? .83 : .1)*u*(1-u);
      link.position.copy(this.previous);
      link.scale.z = this.previous.distanceTo(this.point)+.002;
      link.quaternion.setFromUnitVectors(Z, this.previous.subVectors(this.point,this.previous).normalize());
      this.previous.copy(this.point);
    }
    if (out && phase !== this.change) water.ring(fx,fz,1.25,1.2);
    this.change = phase;
    if (out || dangling) {
      const r = dangling ? castMetres(.7) : distance;
      const speed = pull || phase === 'bite' ? 1.7 : .62;
      water.uniforms.uShoreRings.value.forEach((ring,i) => {
        const a = (state.time*speed+i/3)%1;
        ring.set(dangling ? x+dirX*r : fx,dangling ? z+dirZ*r : fz,.15+a*(dangling ? 1.48 : 1.02),1.35*(1-a));
      });
    }
    return { position:{x,y,z}, target:{x:x+dirX*8,y:y-1.17,z:z+dirZ*8}, fieldOfView:46 };
  }

  dispose() {
    this.rod.geometry.dispose();
    this.float.geometry.dispose();
    this.line[0].geometry.dispose();
    this.group.removeFromParent();
  }
}
const Z = new THREE.Vector3(0,0,1);
