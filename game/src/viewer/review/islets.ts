// Art-directed miniatures for arrival previews. Placement and scale are illustrative.
// Gameplay terrain, navigation, collisions and all positions in the world stay untouched.
import { Group, Mesh, Box3, Vector3, type BufferGeometry, type Object3D } from 'three';
import { landmarkGeometry, landmarkInk } from '../../look/landmarks.ts';
import type { LandmarkKind } from '../../data/index.ts';
import { drawFlora, drawNode, type FieldNode } from '../../look/art/field.js';
import { inkMaterial } from '../../look/b2/palette.js';
import { finish, animalEntries } from '../subjects.ts';
import { frame, sheet, crop } from './collection.ts';
import { Pen, type P, seq, tau, K, THIN, leaf, sin, cos, sides, polar, add, cream, hemp } from './kit.ts';
import { bench, drying, fire, bedroll } from './camp.ts';
import { woodInk, leaning, blaze, struck, snags, orchard, reeds } from './woods.ts';

const custom:Record<string,(b:Pen)=>void>={bench,drying,fire,bedroll,leaning,blaze,struck,snags,orchard,reeds};
const styles:Record<string,[number,string,number,number]>={
  // relief, cover, forest density, island depth
  home_knoll:[.54,'green',12,3.97],cabin_roofs:[.97,'rust',12,3.74],birch_islet:[.92,'gold',10,4.15],
  orchard_hill:[.86,'green',8,4.08],the_boathouse:[.39,'sand',9,3.68],supper_rock:[.67,'rock',0,3.36],
  heron_marsh:[.26,'marsh',5,3.44],silo_twins:[.65,'white',0,3.47],blue_burn:[.58,'ash',0,3.69],
  steeple_rock:[.53,'green',11,4.09],pylon_line:[.79,'rock',0,3.51],scrapyard_bar:[.52,'rust',7,3.66],
  truss_bridge:[.43,'rock',5,2.92],boom_bay:[.37,'sand',8,3.26],dam_crest:[.41,'rock',0,2.47],
  otter_rock:[.49,'rock',0,3.43],quarry_face:[1.03,'rock',6,3.71],fire_tower_ridge:[1.97,'green',12,3.97],
  plane_bay:[.28,'marsh',6,3.17],fogbound:[.55,'fog',19,3.45],wolf_sand:[.29,'sand',10,3.4],
  leaning_pine:[.83,'rock',0,3.22],dads_lean_to:[1.63,'rust',10,3.86],the_beacon:[.98,'rock',0,3.01],
  whistle_rock:[.36,'rock',0,3.32],
};
const cover:Record<string,string>={green:'#869745',rust:'#ae7647',gold:'#b19648',rock:'#97887c',ash:'#675447',
  sand:'#dba765',white:'#ccc7ad',marsh:'#949d46',fog:'#978875'};
const nearby=['shed','berry_bush','cache','driftwood_pile','beacon_lamp','machinery','crate','boat_wreck','cattail_stand','garden_bed','stone_outcrop','mushroom_log','rain_barrel','fishing_spot'];
const pi=Math.PI;
export function islet(key:string){
  const [h,land,trees,d]=styles[key],seed=Object.keys(styles).indexOf(key)+1;
  const b=new Pen(seed*173),group=new Group(),owned=new Set<BufferGeometry>(),cleanup:(()=>void)[]=[];
  const at=(object:Object3D,x:number,z:number,size:number,yaw:number,y=h)=>{
    object.rotation.y=yaw;
    const box=new Box3().setFromObject(object),ext=box.getSize(new Vector3()),c=box.getCenter(new Vector3());
    const scale=size/Math.max(ext.x,ext.y,ext.z);
    object.scale.multiplyScalar(scale);
    object.position.set(x-c.x*scale,y-box.min.y*scale,z-c.z*scale);
    group.add(object);
  };
  const place=(kind:string,x:number,z:number,size:number,angle=0,y=h-.028)=>{
    let geometry:BufferGeometry;
    if(Object.hasOwn(custom,kind)){
      const pen=new Pen(1984);custom[kind](pen);geometry=pen.geometry();owned.add(geometry);
    }else if(nearby.includes(kind)){
      geometry=drawNode(kind as FieldNode,false);
      const attr=geometry.getAttribute('position');
      for(let i=0;i<attr.count;i++)if(attr.getY(i)<-.05)attr.setY(i,-.05);
      owned.add(geometry);
    }else geometry=landmarkGeometry(kind as LandmarkKind);
    const material = Object.hasOwn(custom,kind) ? woodInk(custom[kind]) : landmarkInk(kind as LandmarkKind);
    at(new Mesh(geometry,material),x,z,size,angle,y);
  };
  const animal=(name:string,x:number,z:number,size:number,angle:number,y=h)=>{
    const entry=animalEntries().find(e=>e.id==='animal/'+name)!;
    const a=entry.build({});cleanup.push(a.dispose);
    const nest=new Group();nest.add(a.object!);at(nest,x,z,size,angle,y);
  };
  const tree=(kind:'spruce'|'birch'|'pine',x:number,z:number,tall:number,y=h-.17)=>{
    const geometry=drawFlora(kind,Math.floor(4*b.rand()));
    owned.add(geometry);
    at(new Mesh(geometry,inkMaterial),x,z,tall,b.rand()*tau,y);
  };
  const rim=(a:number,r:number,y:number):P=>{
    const drift=r*(1+.056*sin(5*a+seed)+.049*cos(3*a+seed*.71)+.022*sin(17*a));
    return [5.26*drift*cos(a)+.39*sin(2*a)*r,y,d*drift*sin(a)];
  };
  // Break the water into short, irregular brush lines around the shoals.
  const shore=(a:number,r:number,y:number):P=>{
    const p=rim(a,r,y);
    return [p[0]+r*.62*cos(a),y,p[2]+r*.76*sin(a)];
  };
  const palette=land==='fog'?['#86a09f','#819b9d','#71949a','#95a9a9']:['#8fb6a3','#69a59e','#46878d','#529198'];
  b.sheet(4,82,(i,j)=>shore(j*tau/82,[0,.962,1.114,1.206,1.256][i],-.022*i),i=>palette[i],K.POND,THIN);
  for(let i=0;i<63;i++){
    const a=i*2.4,p=shore(a,.925+.253*b.rand(),-.012);
    b.stroke([p,add(p,.284+.572*b.rand(),0,.018)],.019+b.rand()*.012,i%6?cream:'#2d7076');
  }
  const stone=land==='white'?'#dfd8c1':land==='sand'?'#c69559':'#736560';
  b.sheet(6,62,(i,j)=>{
    const a=tau*j/62,r=[0,.56,.797,.833,.899,.972,1.04][i];
    const y=[h,h,h,h*.95,h*.62,h*.21,-.08][i];
    return rim(a,r,y+(i>2&&i<6?.038*sin(11*a):0));
  },(i,j)=>i<3?cover[land]:i===3?(land==='rock'?'#baaa92':cover[land]):i===5?'#e1bd83':j%7===1?'#998675':stone,
    ['rock','white'].includes(land)?K.STONE:K.SOIL);
  for(let i=0;i<48;i++){
    const a=i*2.407,r=.11+b.rand()**2*.53;
    const p=rim(a,.842+.142*b.rand(),h*.48);
    if(land==='sand'&&sin(a)>.25)continue;
    b.oval(p,[r,.85*r+.29*h,.77*r],['#82756d',stone,'#a79481','#b6aa91'][i%4],[.17,i,.23],undefined,K.STONE,6);
    if(trees&&i%3!==0){
      const v=rim(a,.741,h);
      for(let j=0;j<6;j++)leaf(b,v,polar(v,.42,j,.29+.18*sin(j)),.109,j%2?'#a9a743':'#647a3a');
    }
  }
  for(let i=0;i<trees;i++){
    const a=pi-.176+(pi+.326)*i/(trees-1),r=.63+b.rand()*.188;
    const [x,,z]=rim(a,r,h);
    tree(land==='gold'&&i%4?'birch':i%6===1?'pine':'spruce',x,z,1.71+2.67*b.rand());
  }
  const jetty=(x:number)=>{
    for(let j=0;j<10;j++)b.block([x,h+.047,d*.49+j*.302],[1.336,.121,.282],j%3?'#bc8146':'#dda95e');
    for(const s of sides)for(const dz of [0,1.43,2.72]){
      const z=d*.49+dz;b.branch([x+s*.63,-.06,z],[x+s*.63,h+.43,z],.098);
      b.band([x+s*.63,h+.25,z],.107,.032,hemp);
    }
  };
  const flourish=(x:number,z:number,s:number)=>place('cattail_stand',x,z,s,.31,.019);
  let pitch=25,yaw=-17;
  switch(key){
    case 'home_knoll':
      place('lean_to',-.93,-.31,4.54,pi+.27);place('bench',2.19,.48,2.47,-.68);
      place('fire',-.67,1.87,2.14,-.26);place('driftwood_pile',-3.31,.99,1.47);break;
    case 'cabin_roofs':
      place('cabin_roof',.4,0,5.98,-.19);place('cache',-2.74,1,1.51);place('crate',1.91,1.89,.84);yaw=22;break;
    case 'birch_islet':
      place('lean_to',1.23,-.09,3.82,pi-.62);place('fire',-.67,1.45,2.16);tree('birch',-2.39,.21,5.43);tree('birch',-3.19,1.32,3.96);break;
    case 'orchard_hill':
      place('farmhouse',-1.24,-.27,5.66,pi+.43);place('orchard',2.54,.38,3.81,-.68);
      place('garden_bed',-.15,2.18,2.17,-.14);place('rain_barrel',-3.01,1.65,1.17);break;
    case 'the_boathouse':
      place('boathouse',-.89,-.47,5.52,.18);jetty(1.53);place('boat_wreck',-1.86,2.55,3.33,1.29,h-.02);place('crate',2.72,.66,1.08);yaw=21;break;
    case 'supper_rock':
      tree('pine',-1.67,-1.01,6.46);place('fire',1.22,.12,3.46);place('bedroll',-1.48,1.25,2.63,.84);
      place('mushroom_log',2.89,-.83,1.48);break;
    case 'heron_marsh':
      place('beaver_lodge',1.34,-.06,4.37);place('beaver_dam',.17,2.78,6.17,-.21,.22);place('reeds',-2.1,.24,4.28);
      flourish(-3.28,2.71,2.21);flourish(3.47,2.14,1.61);break;
    case 'silo_twins':
      for(let i=0;i<9;i++)animal(i%3?'gull':'gullYoung',3.05*cos(i*2.4),1.5*sin(i*2.4),.97+.65*b.rand(),i*4.18);
      animal('gull',0,0,2.11,-2.16);pitch=19;break;
    case 'blue_burn':
      place('snags',0,-.24,7.42);for(let j=0;j<4;j++)place('berry_bush',-2.67+1.61*j,1.99+.37*sin(j),1.63,j);break;
    case 'steeple_rock':
      place('steeple',0,-.21,6.28,-.32);jetty(-1.51);place('bedroll',2.63,1.16,1.81,-.43);yaw=22;break;
    case 'pylon_line':
      place('struck',.04,0,6.34,-.18);place('stone_outcrop',-2.74,-.61,2.36);pitch=18;break;
    case 'scrapyard_bar':
      place('scrap_stack',-1.48,-.64,5.51,pi+.27);place('crane_arm',-2.93,.63,3.44,pi-.49);
      place('forge_hearth',2.02,.1,3.81,pi-.25);place('machinery',.27,1.76,1.18);yaw=13;break;
    case 'truss_bridge':
      place('blaze',.29,-.46,6.77,pi);place('driftwood_pile',-2.66,1.04,2.46);place('stone_outcrop',2.4,.39,2.38);
      for(let i=0;i<9;i++)b.stroke(seq(6,j=>[j*.51-1.31,.016,3.17+i*.109+.084*sin(j+i*.55)]),.028,cream);
      pitch=17;break;
    case 'boom_bay':
      place('boom_logs',-.47,-.5,6.7,.25);
      for(let j=0;j<4;j++){
        const z=.79+j*.4;
        b.branch([-2.85+.23*sin(j),h+.21,z],[2.11+.13*cos(j),h+.21,z],.195);
        for(const x of [-1.84,1.4])b.band([x,h+.21,z],.202,.036,hemp,undefined,[0,pi/2,0]);
      }
      place('machinery',2.92,-.17,2.21);place('cache',-2.89,-.86,1.31);pitch=31;break;
    case 'dam_crest':
      place('drying',0,-.19,7.08,.12);place('driftwood_pile',-2.98,1.14,1.98);pitch=18;break;
    case 'otter_rock':
      b.stroke([[-.02,h+.021,-1],[.48,h+.021,.24],[.16,h+.021,1.65],[.16,h+.021,2.58],[.2,.013,3.41]],.23,'#68452d');
      animal('otter',-.54,.12,3.15,1.45);animal('otter',1.76,2.97,2.07,-1.95,.031);flourish(-3.41,2.36,2.23);pitch=19;break;
    case 'quarry_face':
      place('quarry_cut',-.25,0,7.9,pi+.21,h-.36);place('machinery',2.87,1.06,1.51);yaw=19;break;
    case 'fire_tower_ridge':
      place('fire_tower',.69,-.19,7.69,pi+.31,h-.56);place('ranger_hut',-2.01,.94,3.36,pi+.19,h-.21);pitch=18;break;
    case 'plane_bay':
      place('bush_plane',-.31,.56,7.31,pi-.47,h-.077);flourish(-3.61,1.92,1.53);flourish(2.41,3.18,1.26);flourish(3.47,1.74,1.43);yaw=-23;break;
    case 'fogbound':
      place('driftwood_pile',1.51,.88,2.32);place('stone_outcrop',-1.48,.37,2.51);
      for(let j=0;j<3;j++)flourish(-3.73+.71*j,2.31+.13*j,1.81-.24*j);
      for(let j=0;j<7;j++)b.oval([1.47*sin(j*2.4),1.03+j*.451,-2.87],[3.44,.168,.27],'#b2c1b1',[0,.03,.014],THIN,K.PLAIN,11);
      pitch=19;break;
    case 'wolf_sand':
      for(let j=0;j<8;j++)b.at([-2.68+.74*j,h+.016,1.04+.29*sin(j*4.6)],[0,-1.47,0],1-j*.042,()=>{
        b.oval([0,0,.083],[.19,.039,.18],'#63432e');
        for(let i=0;i<4;i++)b.oval([(i-1.5)*.125,0,i===0||i===3?-.103:-.195],[.052,.034,.086],'#6e4427');
      });
      place('driftwood_pile',2.24,-.79,2.75);pitch=36;break;
    case 'leaning_pine':
      place('leaning',0,-.36,7.38,1.53,h-.23);place('berry_bush',-1.71,1.06,2.02);place('cache',2.43,.23,1.51);pitch=17;break;
    case 'dads_lean_to':
      place('lean_to',.22,-.42,5.42,pi+.14);place('fire',2.03,1.61,1.79);place('bedroll',-1.29,1.36,2.25,.72);yaw=18;break;
    case 'the_beacon':
      place('radio_tower',-.69,-.11,4.76);place('beacon_lamp',2.28,.88,2.56);pitch=18;break;
    case 'whistle_rock':
      place('red_canoe',.08,.05,7.41,4.73);pitch=22;yaw=26;break;
  }
  const base=b.mesh();owned.add(base.geometry);group.add(base);
  const scene=finish(group,{dispose:()=>{for(const f of cleanup)f();for(const g of owned)g.dispose();}});
  const image=sheet([crop(frame(scene,yaw,pitch,1.22,1370,1180))]);scene.dispose();
  return {after:image};
}
