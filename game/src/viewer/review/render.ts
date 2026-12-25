// Plate generator only. The review itself also works on machines without WebGL.
import { Stage, fitDistance } from '../stage.ts';
import { finish } from '../subjects.ts';
import { models } from '../library/models.ts';
import { Pen } from './kit.ts';
import { bedroll, bench, drying, fire } from './camp.ts';
import { gull, nest, stumps } from './shore.ts';
import { rain, planter, firebox } from './gear.ts';

import { woodInk, orchard, reeds, leaning, struck, snags, blaze } from './woods.ts';

const drawings:Record<string,[(b:Pen)=>void,number,number]>={
  'landmark/orchard_rows':[orchard,-22,14],
  'landmark/leaning_pine':[leaning,96,8],
  'landmark/blaze':[blaze,167,4],
  'landmark/struck_pine':[struck,-26,9],
  'landmark/burn_snags':[snags,5,13],
  'landmark/reed_bed':[reeds,-17,14],
  'landmark/bedroll':[bedroll,58,33],
  'landmark/stump_bench':[bench,22,22],
  'landmark/drying_rack':[drying,14,13],
  'landmark/campfire':[fire,-10,19],
  'animal/gullYoung':[gull,242,10],
  'animal/loonNest':[nest,24,30],
  'animal/beaverStumps':[stumps,-20,21],
  'attachment/planter':[planter,228,19],
  'attachment/rain_catcher':[rain,-36,22],
  'attachment/firebox':[firebox,22,26],
};
export const ids=Object.keys(drawings);
const stage=new Stage();
function trim(frame:HTMLCanvasElement) {
  const {width:w,height:h}=frame;
  const {data}=frame.getContext('2d')!.getImageData(0,0,w,h);
  let l=w,r=0,t=h,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[(y*w+x)*4+3]<48)continue;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  if(r<=l||b<=t||!l||!t||r===w-1||b===h-1)throw Error('Blank or clipped plate');
  return {frame,l,t,w:r-l+1,h:b-t+1};
}

export function render(id:string, spins:boolean) {
  const [draw,yaw,pitch]=drawings[id], pen=new Pen(1984);
  const before=models.find(m=>m.id===id)!.build({});
  draw(pen);
  const mesh=pen.mesh(woodInk(draw));
  const after=finish(mesh,{dispose:()=>mesh.geometry.dispose()});
  const subjects=[before,after];
  const distance=Math.max(...subjects.map(s=>fitDistance(s,1)))*1.32;
  const out:Record<string,string>={};
  const name=id.split('/')[1];
  for(const n of spins?[4]:[1]){
    const side=n===1?1280:640;
    stage.resize(side,side,1);
    const pairs=Array.from({length:n*n},(_,i)=>subjects.map(subject=>{
      stage.setSubject(subject);
      return trim(stage.capture({view:{yaw:yaw+i*360/(n*n),pitch,aim:'centre',distance},light:'day',background:'checker',grid:false}));
    }));
    const width=Math.max(...pairs.flat().map(p=>p.w))+8;
    const height=Math.max(...pairs.flat().map(p=>p.h))+8;
    subjects.forEach((_,index)=>{
      const sheet=document.createElement('canvas');
      sheet.width=width*n;sheet.height=height*n;
      const ctx=sheet.getContext('2d')!;
      pairs.forEach((pair,i)=>{
        const {frame,l,t,w,h}=pair[index];
        ctx.drawImage(frame,l,t,w,h,i%n*width+Math.round((width-w)/2),Math.floor(i/n)*height+Math.round((height-h)/2),w,h);
      });
      out[name+(index?'-after':'-before')+(spins?'-turn':'')]=sheet.toDataURL('image/webp',spins?.89:.96).split(',')[1];
    });
  }
  stage.setSubject(null);
  subjects.forEach(s=>s.dispose());
  return out;
}
