import { Stage, fitDistance } from '../stage.ts';
import { models } from '../library/models.ts';
import type { Subject } from '../types.ts';
import { field, fieldAngle } from './field.ts';
import { ordered } from '../library/assets.ts';
import { review } from './notes.ts';
import { canonicalBuild } from '../canonical.ts';

const stage=new Stage();
export const ids=ordered.filter(a=>a.kind!=='Audio'&&review(a)[0]==='Preview'&&!!a.model).map(a=>a.id);
export function frame(subject:Subject,yaw:number,pitch:number,scale=1.32,w=1080,h=w){
  if(stage.width!==w||stage.height!==h)stage.resize(w,h,1);
  stage.setSubject(subject);
  const distance=fitDistance(subject,w/h)*scale;
  const image=stage.capture({view:{yaw,pitch,aim:'centre',distance},light:'day',background:'checker',grid:false});
  stage.setSubject(null);
  return image;
}
export function crop(image:HTMLCanvasElement){
  const {width:w,height:h}=image;
  const {data}=image.getContext('2d')!.getImageData(0,0,w,h);
  let l=w,r=0,t=h,b=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    if(data[(y*w+x)*4+3]<48)continue;
    l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
  }
  if(r<=l||b<=t)throw Error('Empty frame');
  return {image,l,t,w:r-l+1,h:b-t+1};
}
export function sheet(frames:ReturnType<typeof crop>[],columns=1){
  const w=Math.max(...frames.map(p=>p.w))+8;
  const h=Math.max(...frames.map(p=>p.h))+8;
  const canvas=document.createElement('canvas');
  canvas.width=w*columns;canvas.height=h*frames.length/columns;
  const ctx=canvas.getContext('2d')!;
  frames.forEach((f,i)=>ctx.drawImage(f.image,f.l,f.t,f.w,f.h,i%columns*w+Math.round((w-f.w)/2),Math.floor(i/columns)*h+Math.round((h-f.h)/2),f.w,f.h));
  return canvas.toDataURL('image/webp',columns===1?.943:.869).split(',')[1];
}
export async function render(id:string,spin=false){
  canonicalBuild();
  if(id.startsWith('island/'))return (await import('./islets.ts')).islet(id.slice(7));
  if(id.startsWith('fit-'))return (await import('./fittings.ts')).fitting(id);
  const original=models.find(m=>m.id===id)!.build({});
  const proposed=field(id);
  const [yaw,pitch]=fieldAngle(id);
  const output:Record<string,string>={};
  for(const [side,object] of [['before',original],['after',proposed]] as const){
    const frames=Array.from({length:spin?8:1},(_,i)=>crop(frame(object,yaw+i*45,pitch,1.31,spin?512:1120)));
    output[side+(spin?'-turn':'')]=sheet(frames,spin?4:1);
    object.dispose();
  }
  return output;
}
