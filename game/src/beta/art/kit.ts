/** Review drawings in metres. The camp faces +Z. Shared by the book and the beta. */
import { Matrix4, Vector3, Euler } from 'three';
import { Brush } from '../../look/art/brush.ts';
import { KIND } from '../../look/b2/detail.js';
import { nextId, THIN } from '../../look/b2/geo.js';
import type { Triple } from '../../look/b2/geo.js';
import type { MaterialKind } from '../../look/b2/detail.js';

export { KIND as K, nextId, THIN };
export type P = Triple;
export const tau = Math.PI * 2, half = Math.PI / 2;
export const sides = [-1,1];
export const ink = '#302d33', pine = '#245651', cream = '#ffe9bc', gold = '#e6a743', red = '#be4029',
  hide = '#82412b', bark = '#624031', iron = '#36404a', steel = '#849591', hemp = '#d3a566';
export const seq = <T>(n:number, f:(i:number)=>T) => Array.from({length:n}, (_,i)=>f(i));
export const add = ([x,y,z]:P, u=0,v=0,w=0):P => [x+u,y+v,z+w];
export const polar = (p:P,r:number,t:number,y=0):P => add(p,r*Math.cos(t),y,r*Math.sin(t));
export const sin = Math.sin, cos = Math.cos;
const zero:P = [0,0,0];

export class Pen extends Brush {
  at(pos:P, rot:P, scale:number, fn:()=>void) {
    const prev=this.root;
    this.root=(prev?.clone() ?? new Matrix4()).multiply(new Matrix4().makeRotationFromEuler(new Euler(...rot))
      .scale(new Vector3(scale,scale,scale)).setPosition(...pos));
    fn();
    this.root=prev;
  }
  block(pos:P, size:P, c:string, kind:MaterialKind=KIND.WOOD, rot:P=zero, id?:number) {
    return this.box(...size,c,{pos,rot,kind,id,axis:size[0]>size[2]?0:2});
  }
  oval(pos:P, size:P, c:string, rot:P=zero, id?:number, kind:MaterialKind=KIND.PLAIN, n=12) {
    return this.sphere(1,c,{pos,rot,id,kind,scale:size},n);
  }
  band(pos:P,r:number,t:number,c:string,id=THIN,rot:P=[half,0,0]) {
    this.torus(r,t,c,{pos,rot,id,flat:true},22);
  }
  stroke(ps:P[],w:number,c:string,id=THIN) {
    if (ps.length===2) this.beam(ps[0],ps[1],w,c,{id,flat:true},5);
    else this.tube(ps,w,c,{id,flat:true,steps:ps.length*2},5);
  }
  sheet(n:number,m:number,point:(i:number,j:number)=>P, colour:string|((i:number,j:number)=>string),
      kind:MaterialKind|((i:number,j:number)=>MaterialKind)=KIND.PLAIN,id=nextId(),axis:0|1|2=2) {
    this.grid(seq(n+1,i=>seq(m+1,j=>new Vector3(...point(i,j)))),
      typeof colour==='string'?()=>colour:colour, ()=>id, {kind,axis});
  }
  // Radii, height and centre offset of successive rings. A broken contour reads better than a perfect lathe.
  form(pos:P, rows:[number,number,number,number?,number?][], c:string|((i:number,j:number)=>string),
    kind:MaterialKind=KIND.PLAIN,id=nextId(),n=16) {
    this.sheet(rows.length-1,n,(i,j)=>{
      const [y,rx,rz,x=0,z=0]=rows[i];
      return add(pos,x+rx*cos(j*tau/n),y,z+rz*sin(j*tau/n));
    },c,kind,id);
  }
  nail(p:P,r=.012,c=gold) {
    this.oval(p,[r,r,r],c,zero,THIN,KIND.METAL,6);
  }
  branch(a:P,b:P,r:number,c=bark,end=r*.86) {
    const id=this.beam(a,b,r,c,{kind:KIND.BARK,r2:end},9);
    const dir=new Vector3(...b).sub(new Vector3(...a)).normalize();
    const tip=(d:number):P=>add(b,dir.x*d,dir.y*d,dir.z*d);
    this.beam(b,tip(.003),end*.86,hemp,{id,kind:KIND.WOOD},9);
    this.beam(tip(.003),tip(.004),end*.4,'#ac7241',{id},7);
    return id;
  }
}

export function mug(b:Pen,p:P,s=1,c=red) {
  b.at(p,[0,.12,0],s,()=>{
    // Rolled steel rim, chipped cream lining and a shallow dark tea meniscus.
    b.form([0,0,0],[[0,0,0],[0,.054,.054],[.007,.061,.061],[.016,.063,.063],
      [.115,.067,.067],[.126,.068,.068],[.126,.059,.059],[.101,.058,.058],[.099,0,0]],
      (i,j)=>[iron,iron,'#8f3529',c,j===6||j===13?cream:c,cream,cream,'#593224'][i],KIND.PLAIN,nextId(),22);
    b.band([0,.125,0],.068,.0055,iron);
    b.band([0,.024,0],.063,.0027,cream);
    const handle=nextId();
    b.stroke(seq(11,i=>[.061+.049*sin(tau*i/20),.071+.036*cos(tau*i/20),0]),.008,c,handle);
    b.stroke(seq(5,i=>[.061+.05*sin(tau*i/20),.078+.036*cos(tau*i/20),.003]),.0018,'#f2a273');
    b.stroke(seq(6,i=>[.031+.003*sin(i*.8),.046+i*.012,.056+.0005*i]),.002,'#f1a67c');
  });
}

export function boot(b:Pen,p:P,angle:number) {
  b.at(p,[0,angle,0],1,()=>{
    b.form([0,0,0],[[0,0,0],[0,.081,.158,0,.038],[.03,.087,.164,0,.038],[.042,.084,.16,0,.037],
      [.077,.081,.153,0,.036],[.097,.075,.134,0,.022],[.116,.069,.087,0,-.019],
      [.179,.066,.076,0,-.034],[.221,.076,.083,0,-.033],[.241,.078,.085,0,-.033],
      [.241,.062,.067,0,-.033],[.18,.06,.06,0,-.033],[.16,0,0,0,-.033]],
      i=>[ink,ink,hemp,'#6e3728',hide,'#a1532d','#9b4927',hide,bark,hemp,ink,ink][i],KIND.CLOTH);
    for(let i=0;i<4;i++){
      const y=.112+i*.026,z=.085-.014*i;
      for(const side of sides) b.nail([side*.037,y,z-.016],.008);
      b.stroke([[-.037,y,z-.016],[0,y+.008,z],[.037,y+.01,z-.016]],.004,cream);
    }
    b.stroke([[-.066,.076,.151],[0,.089,.165],[.066,.076,.151]],.003,hemp);
    for(let i=0;i<6;i++) b.block([0,.009,-.079+i*.046],[.158,.018,.017],ink,KIND.PLAIN,zero,THIN);
  });
}

export function leaf(b:Pen,from:P,to:P,width:number,c:string,tilt=0) {
  const v=new Vector3(...to).sub(new Vector3(...from));
  const axis=v.clone().normalize();
  const side=axis.clone().cross(new Vector3(0,1,.12)).normalize().applyAxisAngle(axis,tilt);
  const n=side.clone().cross(axis);
  const shape=(i:number,j:number):P=>{
    const t=i/5, w=sin(Math.PI*t)*width;
    return new Vector3(...from).addScaledVector(v,t).addScaledVector(side,w*(j-1))
      .addScaledVector(n,w*(j===1?.52:.18)).toArray();
  };
  b.sheet(5,2,shape,(_,j)=>j?c:'#538051',KIND.LEAF);
  b.stroke([shape(0,1),shape(2,1),shape(4,1)],width*.046,'#bfbc68');
}

