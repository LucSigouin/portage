// Matched camera studies for the eight pairs of upgrade illustrations.
import { Box3, Vector3 } from 'three';
import { canoeSubject } from '../subjects.ts';
import type { AttachmentId } from '../../data/index.ts';
import { makeHullShape } from '../../look/b2/canoe.js';
import { HULL_TIERS } from '../../data/index.ts';
import { frame } from './collection.ts';
import { Pen, type P, tau, sin, cos, cream, red, K, iron, hemp } from './kit.ts';
import { planter, firebox } from './gear.ts';

const shape=makeHullShape(HULL_TIERS[3].dimensions);
const deck={gunwale:(z:number)=>shape.sheerAt(-z)-shape.HULL.draft,halfBeam:(z:number)=>shape.halfBeamAt(-z)};
const mounts:Record<string,[P,number,number,number,number,number]>={
  // empty bed, half widths, yaw, elevation, camera distance
  firebox:[[0,.103,-1.38],.312,.115,27,53,1.07],
  planter:[[1.1,.357,-.6],.278,.386,126,26,1.74],
  radio:[[.1,deck.gunwale(2.45)+.036,2.45],.283,.165,43,27,1.26],
  winch:[[.25,deck.gunwale(-2.6)+.063,-2.6],.15,.188,56,28,1.82],
  fishing_rig:[[deck.halfBeam(.02),deck.gunwale(.02)+.06,.02],.089,.194,131,29,1.34],
  figurehead:[[0,.484,-3.11],.119,.161,116,18,1.37],
  rudder:[[0,.448,3.072],.141,.176,67,18,1.75],
  lantern_mast:[[0,deck.gunwale(-2.95)+.06,-2.95],.155,.114,62,18,2.09],
};
export function fitting(id:string){
  const [,name,state]=id.split('-');
  const fitted=state==='on',attachments:AttachmentId[]=[];
  if(name==='planter')attachments.push('outrigger_starboard');
  const proposed=name==='planter'||name==='firebox';
  if(fitted&&!proposed)attachments.push(name as AttachmentId);
  const subject=canoeSubject({tier:3,attachments,shown:[],aboard:[],lantern:true,finish:'pines'});
  const [mount,rx,rz,yaw,pitch,distance]=mounts[name];
  const [x,y,z]=mount;
  const b=new Pen(2026);
  if(!fitted){
    // A segmented paint mark on the empty seat. Its gaps leave the joinery visible.
    for(let i=0;i<30;i++){
      const stroke=(t:number,dy:number):P=>[x+rx*cos(t*tau/30),y+dy,z+rz*sin(t*tau/30)];
      b.stroke([stroke(i,.018),stroke(i+1,.018)],.012,cream);
      if(i%3!==2)b.stroke([stroke(i,.031),stroke(i+1,.031)],.009,red);
    }
  }else if(name==='planter'){
    b.at([x,y,z],[0,Math.PI,0],.94,()=>planter(b));
  }else if(name==='firebox'){
    b.block([x,y-.082,z],[.64,.167,.197],'#847668',K.STONE);
    b.at([x,y,z],[0,0,0],.95,()=>firebox(b));
  }else if(name==='fishing_rig'){
    for(const dz of [-.1,.1]){
      b.band([x+.155,y+.246,z+dz+.05],.047,.008,hemp,undefined,[Math.PI/2,0,0]);
      b.stroke([[x+.155,y+.246,z+dz+.067],[x+.206,y+.227,z+dz+.092]],.009,iron);
    }
  }
  const extra=b.p.length?b.mesh():null;
  const boat=subject.object!;
  boat.position.y=0;
  if(extra)boat.add(extra);
  const aim=new Vector3(...mount);
  if(name==='lantern_mast')aim.y+=.63;
  if(name==='winch'){aim.y+=.421;aim.x+=.18;}
  if(name==='planter')aim.y+=.363;
  if(name==='fishing_rig'){aim.x+=.155;aim.y+=.203;}
  if(name==='figurehead'){aim.z-=.36;aim.y+=.068;}
  if(name==='rudder'){aim.z+=.205;aim.y-=.27;}
  if(name==='radio')aim.y+=.122;
  subject.box.copy(new Box3().setFromCenterAndSize(aim,new Vector3(1,1,1)));
  const plate=frame(subject,yaw,pitch,distance/(Math.sqrt(3)*.8),1152,872);
  subject.dispose();
  extra?.geometry.dispose();
  return {after:plate.toDataURL('image/webp',.94).split(',')[1]};
}
