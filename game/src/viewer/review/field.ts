import { tracks } from './shore.ts';
// Close field drawings plus new ground, seasonal colour and site-specific details for the book.
import { Group, Mesh } from 'three';
import { drawNode, drawFlora, type FieldNode, type FieldFlora } from '../../look/art/field.js';
import { inkMaterial } from '../../look/b2/palette.js';
import { finish } from '../subjects.ts';
import { Pen, type P, add, polar, leaf, K, THIN, cream, gold, bark, pine, red, hemp, sides, sin, cos, tau } from './kit.ts';

const centre:P=[0,0,0];
export function pool(b:Pen,p:P,rx:number,rz:number){
  b.sheet(4,58,(i,j)=>{
    const a=j*tau/58,r=i*.25*(1+.053*sin(a*9)+.043*sin(13*a));
    return add(p,rx*r*cos(a),-.008*i,rz*r*sin(a));
  },i=>['#417073','#498484','#71a8a4','#98b8a5'][i],K.POND,THIN);
  for(let j=0;j<20;j++){
    const a=j*2.4,r=.54+.31*b.rand();
    const q=add(p,rx*r*cos(a),.006,rz*r*sin(a));
    b.stroke([q,add(q,rx*(.07+.117*b.rand()))],rx*.006,j%3?cream:'#c2e7d3');
  }
}
function grass(b:Pen,p:P,r:number,flower=false){
  for(let j=0;j<8;j++)leaf(b,p,polar(p,r*(.45+.41*b.rand()),j*2.4,r*(.54+.57*b.rand())),r*.128,
    j%2?'#8c9f42':'#657837',j*.47);
  if(flower){
    const tip=add(p,r*.15,r*1.36);
    b.stroke([p,tip],r*.023,pine);
    for(let j=0;j<6;j++)b.oval(polar(tip,r*.178,j*tau/6),[r*.146,r*.09,r*.143],cream,centre,THIN,K.PLAIN,6);
    b.nail(add(tip,0,r*.053),r*.124,gold);
  }
}
function stones(b:Pen,p:P,r:number){
  for(let i=0;i<6;i++){
    const w=r*(.24+.48*b.rand());
    b.oval(polar(p,r*.69,i*2.4,w*.22),[w,w*.67,w*.71],['#77665a','#b5ab92','#999182'][i%3],[.13,i,.17],undefined,K.STONE,7);
  }
}
function caps(b:Pen,p:P,r:number){
  for(let j=0;j<3;j++){
    const at=polar(p,r*.68,2.17*j);
    const h=r*(1+j*.317);
    b.beam(at,add(at,0,h),r*.19,cream,{r2:r*.136});
    b.oval(add(at,0,h),[h*.515,h*.32,h*.515],j?red:'#df8d35',centre,undefined,K.PLAIN,8);
    for(let k=0;k<6;k++)b.nail(polar(at,.345*h,k,1.23*h),.054*h,cream);
  }
}
function soil(b:Pen,p:P,rx:number,rz:number,colour:string){
  b.sheet(4,32,(i,j)=>{
    const t=tau*j/32,r=[0,.75,.968,1,.92][i]*(1+.047*sin(7*t)+.037*sin(t*12));
    return add(p,r*rx*cos(t),[0,0,-.021,-.068,-.11][i]*Math.min(1,rz),r*rz*sin(t));
  },i=>i<2?colour:i===2?'#8d6d44':'#594034',K.SOIL);
}
function rope(b:Pen,p:P,r:number){
  for(let i=0;i<5;i++)b.band(add(p,0,r*.148*(i+.6)),r*(.92+.1*cos(i)),r*.092,hemp);
  b.stroke([p,add(p,r*.91,.6*r),add(p,r*1.34,.11*r,r*.49),add(p,r*1.71,.1*r,r*.91)],r*.075,hemp);
}

function signs(b:Pen,slide:boolean){
  const z0=slide?.6:0;
  pool(b,[0,-.023,z0-2.08],1.36,.68);
  soil(b,[0,-.006,z0],1.054,2.34,'#bd965e');
  for(let i=0;i<12;i++){
    const x=(i%2?1:-1)*(.64+.17*b.rand()),p:P=[x,0,z0+(i%6-2.5)*.47+.19*sin(i)];
    if(i%3)grass(b,p,.19+.25*b.rand(),i%4===0);
    else stones(b,p,.204);
  }
  if(slide){
    const channel=(t:number):P=>[.095*sin(t*9),.017,2.48-t*3.95];
    b.sheet(22,6,(i,j)=>{
      const t=i/22;
      return add(channel(t),(j-3)*(.057+.057*t+.015*sin(14*t))*Math.min(1,i*.42),
        .015*Math.abs(j-3),0);
    },(_,j)=>['#916444','#67412d','#593d2e','#54372c','#805035','#956039'][j],K.SOIL);
    for(let i=0;i<10;i++)b.stroke([add(channel(.08+i*.086),.077*cos(i),.029),add(channel(.126+i*.086),.077*cos(i),.029)],.009,'#b8b5a0');
    for(const s of sides){
      const p:P=[.48*s,.051,.73*s];
      b.oval(p,[.112,.064,.226],'#738d8d',[0,.2,0]);
      b.nail(add(p,0,.054,.088),.027,'#28242b');
      b.beam(add(p,0,0,-.16),add(p,0,0,-.28),.029,red,{r2:.09},4);
    }
  } else tracks(b);
}
const habitat:Record<string,[number,number,string]>={
  driftwood_pile:[1.62,1,'sand'],cattail_stand:[1.16,.97,'water'],berry_bush:[1.18,.921,'flowers'],
  apple_tree:[1.79,1.43,'fruit'],mushroom_log:[1.21,.63,'caps'],birch:[1.25,.93,'flowers'],
  spruce:[1.49,1.16,'caps'],stone_outcrop:[1.55,1.16,'heath'],clay_bank:[1.56,1.17,'sand'],
  crate:[.803,.614,'rope'],shed:[1.95,1.88,'planks'],junk_heap:[1.44,1.24,'heath'],
  boat_wreck:[1.57,2.42,'sand'],machinery:[1.42,.958,'planks'],rain_barrel:[1.34,.891,'flowers'],
  garden_bed:[1.54,1.17,'planks'],fishing_spot:[1.4,2.32,'water'],wreck_buoy:[1.21,1.09,'water'],
  message_bottle:[.489,.354,'water'],cache:[.816,.619,'heath'],beacon_lamp:[1.45,1.29,'heath'],
};
export function field(id:string){
  const [group,key]=id.split('/'),[k,v]=key.split('-'),variant=+v||1;
  const tree=['birch','spruce','pine'].includes(k);
  const b=new Pen(249+variant*31+k.length), g=new Group();
  if(group==='animal')signs(b,k==='otterSlide');
  else{
    const geo=group==='node'?drawNode(k as FieldNode,false):
      drawFlora(k==='boulder'&&variant>1?'stone':k as FieldFlora,variant-1);
    // Subterranean supports meet the thin soil cutaway in this display.
    if(k==='shed'||k==='machinery'){
      const points=geo.getAttribute('position');
      for(let j=0;j<points.count;j++)points.setY(j,Math.max(-.06,points.getY(j)));
    }
    const item=new Mesh(geo,inkMaterial);
    g.add(item);
    let [w,d,t]=habitat[k]??[1,.82,'heath'];
    if(group==='prop'){
      const n=variant-1;
      if(tree){
        const tall=k==='pine'?1.61:1;
        w=tall*1.55;d=tall*1.24;
        item.rotation.y=n*1.67;
        item.scale.set(1-n*.055,1+.064*n,1+n*.053);
        t=['heath','caps','flowers','sand'][n];
      }else{
        w=k==='sedge'?.721:1.048;d=w*.79;t=k==='sedge'?'water':variant===1?'heath':variant===2?'flowers':'caps';
        item.rotation.y=1.36*n;
        if(k==='boulder'&&!n){
          const ledge=new Mesh(drawFlora('stone'),inkMaterial);
          ledge.scale.set(.72,.71,.64);ledge.position.set(-.14,.011,-.24);g.add(ledge);
          item.scale.setScalar(.7);item.position.set(.24,0,.27);
        }
        if(k==='sedge'){
          for(const side of sides)for(let j=0;j<14;j++){
            const p:P=[.266*side,.02,-.132+.12*cos(j)];
            const a=j*2.4,h=(.33+b.rand()*.47)*(1+.13*n),len=.12+.29*b.rand();
            b.sheet(7,2,(i,l)=>{
              const t=i/7,point=polar(p,t*t*len,a,h*sin(t*1.96));
              return polar(add(point,.11*t*t*(n?-1:1),l===1?.011:0),.032*(l-1)*(1-t**3),a+1.57);
            },(_,j)=>j?'#67843d':n?'#b5a03c':'#99ab4f',K.LEAF,THIN);
          }
        }
        if(k==='boulder'&&n)item.scale.set(.85+.16*n,.68+n*.24,.86);
      }
      // Individual trees keep their branch pattern while catching different late-summer colours.
      const colour=geo.getAttribute('aColor'),info=geo.getAttribute('aInfo');
      for(let i=0;i<colour.count;i++){
        const kind=info.getZ(i);
        if(kind!==K.LEAF&&kind!==K.NEEDLE)continue;
        const r=colour.getX(i),green=colour.getY(i),blue=colour.getZ(i);
        if((k==='birch'||k==='scrub')&&n)colour.setXYZ(i,green*(n===1?1.26:1.62),green*(n===1?.92:.61),blue*.5);
        if(k==='spruce'&&n%2)colour.setXYZ(i,r*.83,green*1.06,blue*1.46);
      }
    }
    const r=Math.min(w,d),offset=k==='fishing_spot'?-1.02:0;
    if(t==='water'){
      pool(b,[0,0,offset],w,d);
      for(let i=0;i<3;i++){
        const at:P=[w*(-.59+.076*i),.02,offset+.16*d*i];
        b.oval(at,[.143*r,.013*r,.097*r],i===1?'#7b943a':'#538253',[0,i,0],THIN,K.LEAF,9);
        if(i===1){
          for(let j=0;j<8;j++)leaf(b,at,polar(at,.077*r,j*tau/8,.058*r),.04*r,cream);
          b.nail(add(at,0,.052*r),r*.026,gold);
        }
      }
    }else{
      soil(b,[0,-.014,0],w,d,t==='sand'?'#d1a364':t==='planks'?'#a37b51':'#727b3d');
      for(let i=0;i<10;i++){
        const a=tau*i/10+.27*b.rand();
        const p:P=[w*.83*cos(a),-.012,d*.84*sin(a)];
        if(i%4===0)stones(b,p,.171*r);
        else if(t==='fruit'&&i%2){
          b.oval(add(p,0,.11),[.124,.126,.121],red);
          leaf(b,add(p,0,.219),add(p,.13,.261,.02),.064,pine);
        }else if(i%2&&t!=='planks')grass(b,p,r*(.133+.136*b.rand()),t==='flowers');
        else b.oval(p,[r*.073,r*.024,r*.054],i%2?'#997457':hemp,[0,i,0],THIN,K.STONE,6);
      }
      if(t==='planks')for(let i=0;i<4;i++)b.block([-.28*w,.018,d*(.64+i*.092)],[.72*w,.056,d*.085],i%2?'#956641':'#bb8e5d',K.WOOD,[0,.057*cos(i),0]);
      if(t==='rope')rope(b,[.426,0,.436],.139);
      if(t==='caps')caps(b,[-w*.53,.022,d*.54],.158*r);
      if(tree)for(let j=0;j<7;j++){
        const a=j*2.4;
        b.beam([0,.26*r,0],polar(centre,r*.68,a),r*.103,bark,{r2:.031*r,kind:K.BARK});
      }
    }
  }
  g.add(b.mesh());
  return finish(g,{dispose:()=>g.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();})});
}
export function fieldAngle(id:string){
  const [group,key]=id.split('/');
  const angles:Record<string,number[]>={boat_wreck:[-57,28],shed:[28,16],machinery:[-31,18],crate:[32,22],
    apple_tree:[30,12],fishing_spot:[-45,26],message_bottle:[29,22],garden_bed:[-31,31],
    mooseTracks:[-52,48],otterSlide:[-49,33],rain_barrel:[-28,18],mushroom_log:[27,18]};
  return angles[key]??(group==='prop'||['birch','spruce'].includes(key)?[26,/spruce|pine|birch/.test(key)?9:22]:[25,20]);
}
