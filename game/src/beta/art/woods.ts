import { siteOf } from '../../look/world/kit.ts';
import { Pen, type P, K, THIN, nextId, add, polar, seq, sin, cos, tau, sides, ink, cream, hemp, bark, leaf } from './kit.ts';

const rock='#827e7c', char='#393437', ash='#5a5050';
const zero:P=[0,0,0];
const mix=(a:P,b:P,t:number):P=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
function limb(b:Pen,points:P[],r:number,c=bark,end=.014) {
  const id=nextId();
  const width=(i:number)=>r+(end-r)*i/(points.length-1);
  for(let i=1;i<points.length;i++) b.beam(points[i-1],points[i],width(i-1),c,{r2:width(i),id,kind:K.BARK},7);
}
function stone(b:Pen,p:P,r:number,c=rock) {
  b.oval(p,[r,.46*r,.77*r],c,[.06,b.rand()*5,.13],undefined,K.STONE,7);
  if(r>.5)b.oval(add(p,-.12*r,.38*r),[.63*r,.12*r,.41*r],'#99964f',[0,.3,.02],THIN,K.LEAF,7);
}
function roots(b:Pen,p:P,r:number,c=bark){
  for(let i=0;i<9;i++) {
    const a=i*tau/9+.3*b.rand(),q=polar(p,2.1*r,a,.59*r),tip=polar(p,r*(3.2+b.rand()*2),a+.44,-.05);
    limb(b,[add(p,0,1.54*r),q,tip],r*.6,c,.05);
    limb(b,[q,polar(p,3.7*r,a-.29,.11)],r*.23,c);
    if(i%2===0)stone(b,polar(p,r*3.36,a-.52),r*(.5+b.rand()));
  }
}

// Draw each tuft with a ragged skirt of needles and a lighter ridge toward the sky.
const pineWash=['#162f32','#214b43','#326253','#497b5d','#759452','#a1a955'];
const fruitWash=['#284336','#375936','#607e39','#8d9e42','#acb649','#d4bd59'];
function tuft(b:Pen,p:P,r:number,angle:number,tones:string[],light:number,round=false){
  const n=round?13:26,id=nextId();
  const rays=seq(n,()=>.86+b.rand()*.27);
  const shape=(i:number,j:number):P=>{
    const a=j*tau/n,k=rays[j%n],s=round?1:(j%2?.78:1.15);
    const w=[.04,.72,s,.73,.39,0][i]*r*k;
    const x=cos(a)*w,z=sin(a)*w*(round?.92:.67);
    const y=[-.35,-.23,-.08-.12*s,.123,.31,.39][i]*r*(round?1.52:1)
      +r*(k-1)*.72+x*.15;
    return add(p,x*cos(angle)-z*sin(angle),y,z*cos(angle)+x*sin(angle));
  };
  b.sheet(5,n,shape,(i,j)=>tones[Math.min(5,Math.max(0,i-1+light+(rays[j]<.91?-1:0)))],round?K.LEAF:K.NEEDLE,id);
  if(!round)for(let j=0;j<n;j+=4){
    const a=shape(3,j),q=shape(2,j);
    b.beam(a,add(mix(a,q,1.33),0,.095*r),.069*r,tones[light+1],{id,r2:.002},4);
  }
}
function spray(b:Pen,base:P,a:number,len:number,lift:number,light:number){
  const joint=polar(base,len*.45,a+.12,lift*.44-.18);
  const elbow=polar(base,len*.75,a-.06,lift*.56-.13);
  const tip=polar(base,len,a,lift);
  limb(b,[base,joint,elbow,tip],.155,'#583a30',.041);
  for(const s of sides){
    const end=polar(elbow,.28*len,a+s*1.18,lift*.36+.11);
    limb(b,[joint,elbow,end],.061);
    tuft(b,end,len*.33+.21,a+s*.76,pineWash,light);
    tuft(b,polar(end,.41,a+s*1.34,.19),.48,a+s*.9,pineWash,light+1);
  }
  tuft(b,tip,.32*len+.28,a,pineWash,light+1);
  tuft(b,joint,.21*len+.21,a,pineWash,light);
  tuft(b,polar(tip,.42,a,.21),.46,a,pineWash,light+1);
}
function trunk(b:Pen,centre:(t:number)=>P,r:number,c:string[],broken=false){
  const n=15,m=21;
  const radius=(t:number)=>r*(1-.77*t+.39*(1-t)**15);
  const surface=(t:number,j:number,extra=0)=>polar(centre(t),radius(t)*(1+.072*sin(j*3.77))+extra,j*tau/n+.27*sin(t*5));
  b.sheet(m,n,(i,j)=>{
    const t=i/m;
    return surface(broken&&i===m?t+.046*sin((j%n)*2.9):t,j);
  },(_,j)=>c[j%c.length],K.BARK);
  for(let i=0;i<33;i++) {
    const t=b.rand()*.81,a=b.rand()*n;
    b.stroke(seq(6,j=>surface(t+.023*j,a+.075*sin(j+i),.006)),r*(.031+b.rand()*.041),i%3?ink:hemp);
  }
  for(let i=0;i<6;i++){
    const a=i*2.4,t=.21+.056*i;
    const p=centre(t),q=polar(p,r*(1.7+b.rand()),a,.26);
    b.branch(p,q,r*.31,c[1],r*.136);
  }
}
const barkWash=['#624033','#875036','#4e352e','#694331','#82462c'];
export function leaning(b:Pen){
  const f=(t:number):P=>[t+.17*sin(t*6),11.2*t,-4.4*t-5.3*t*t+.23*sin(t*5)];
  stone(b,[0,-.41,.31],2.03,'#746155');
  roots(b,zero,.61);
  trunk(b,f,.58,barkWash);
  // The longest branches are swept out over the lake. Leave the underside open.
  for(const [t,a,len,h] of [[.33,-1.49,2.82,.41],[.395,.94,1.87,1.22],[.5,-2.19,3.18,.33],
    [.56,-.66,2.61,.84],[.62,1.33,2.19,1.47],[.66,2.65,2.42,1.31],[.72,-1.74,3.32,.43],
    [.77,-.4,2.61,1.12],[.85,1.11,2.2,1.69],[.898,-1.98,2.81,.83],[.94,-.35,1.64,1.04],[.986,-1.59,1.73,.79]]){
    spray(b,f(t),a,len,h,t>.75?1:0);
  }
  limb(b,[f(.29),[-.8,3,-3.17],[-1.22,3.13,-4.16],[-1.84,3.43,-4.87]],.14);
  for(let j=0;j<15;j++)leaf(b,[.6,.02,1],polar([.6,0,1],1.12,j,.46+.34*sin(j)),.16,'#93a042');
}

export function blaze(b:Pen){
  const f=(t:number):P=>[t*.77+.143*sin(9*t),t*15.38,.231*sin(7*t)];
  roots(b,zero,.53);
  trunk(b,f,.51,barkWash);
  for(let i=0;i<15;i++){
    const t=.339+i*.046;
    spray(b,f(t),i*2.398,1.55+1.78*sin(i*.217)+.51*cos(i*1.31),.61+.31*sin(i*4.4),+(i>9));
  }
  tuft(b,add(f(1),.36,.29),1.29,.08,pineWash,1);
  tuft(b,add(f(1),-.41,.66),.88,2.6,pineWash,2);
  // A freshly chopped double blaze. Wet sapwood, an amber bevel, and the old scar around the side.
  for(const [cy,w,h,a] of [[2.04,.354,.61,-1.61],[.911,.271,.292,-1.59],[1.319,.19,.34,-.596]]){
    const at=(i:number,j:number)=>{
      const angle=tau*j/12,y=cy+h*Math.sign(sin(angle))*Math.abs(sin(angle))**.49*[0,.78,1,1.18][i];
      const d=w*Math.sign(cos(angle))*Math.abs(cos(angle))**.59*[0,.84,1,1.17][i]*(1+.06*cos(angle*7));
      const distance=.51*(1-.77*y/15.38+.39*(1-y/15.38)**15)+[.132,.133,.174,.062][i]-.32*d*d;
      return polar(polar(f(y/15.38),distance,a),d,a+tau/4);
    };
    b.sheet(3,12,at,i=>a>-.7?['#b78755','#63392b',bark][i]:[cream,'#d98a3e','#391f23'][i],K.WOOD);
    for(const j of [3,4,8,9,10])b.stroke([at(2,j),at(1,j),mix(at(1,j),at(0,j),.31)],.018,'#b2753a');
  }
  for(let i=0;i<18;i++)b.block(polar([0,.044,-.52],.61+.89*b.rand(),i*2.4),[.22,.053,.1],i%3?cream:hemp,K.WOOD,[.18,i,.31]);
  for(let i=0;i<5;i++)stone(b,[-1.12-i*.25,.14,.52*sin(i)],.41+.29*b.rand());
}

function jag(b:Pen,p:P,a:number,length:number,r:number,c:string){
  const knee=polar(p,length*.57,a,.19+.1*length);
  const q=polar(p,length,a+.19,.54+.33*length);
  limb(b,[p,knee,q],r,c,.026);
  limb(b,[knee,polar(knee,.42,a-1,.48),polar(knee,.78,a-1,.92)],r*.46,c);
  limb(b,[mix(knee,q,.71),polar(q,.43,a+1.24,.27)],r*.27,c);
}
export function struck(b:Pen){
  const f=(t:number):P=>[t*t*1.2+.08*sin(7*t),13.46*t,.26*t];
  for(const [x,z,r] of [[0,0,1.82],[1.25,-.33,1.023],[-1.02,.54,.91],[-.51,-1.31,.787]])stone(b,[x,-r*.32,z],r,char);
  roots(b,zero,.62,char);
  trunk(b,f,.59,[char,ash,'#734531',char],true);
  for(let i=0;i<9;i++)spray(b,f(.454+i*.066),1.4*sin(4*i),2.46+1.16*sin(i*.51),.5+.16*i,+ (i>5));
  for(let i=0;i<4;i++)jag(b,f(.26+.13*i),2.89+.29*sin(i),.84+.7*b.rand(),.123,char);
  const torn:P[]=[[-.46,.51,.22],[-2.64,.5,.82],[-5.42,.62,1.42],[-7.1,.85,1.76],[-9.2,.98,2.21]];
  limb(b,torn,.411,char,.145);
  for(let i=0;i<11;i++){
    const j=1+i%3;
    jag(b,mix(torn[j],torn[j+1],i/11),i%2?2:4.4,1.92-.064*i,.12,ash);
    const base=polar(torn[0],.268,i*2.4,.14*sin(i));
    b.beam(base,add(base,.17,.54+b.rand()*1.91,.22*sin(i)),.11,i%3?hemp:cream,{r2:.004},5);
  }
  // A ragged pale cut follows the trunk all the way through the stripped side.
  b.sheet(41,6,(i,j)=>{
    const t=i/42,a=2.643+.33*sin(t*15)+.13*cos(t*49);
    const r=.59*(1-.77*t+.39*(1-t)**15);
    return polar(f(t),r*(1.11+.043*sin(i*4+j)),a+(.33+.11*cos(i))*(j-3));
  },(_,j)=>[ink,'#bc733e',cream,'#f6c275','#9a5932',ink][j],K.WOOD);
  for(let i=0;i<7;i++){
    const p=polar(f(.933),.21,i);
    b.beam(p,add(p,-.22-b.rand()*.76,1.1+b.rand()*1.11,.32*cos(i)),.115,i%2?cream:char,{r2:.008},5);
  }
}

export function snags(b:Pen, onIsland=false){
  const trees=[[-6,-2,11],[-2.5,3,8],[1.5,-3.5,12.5],[4.5,1.5,7],[7,-1,9.5],[-4,6,6],[2,6.5,10]];
  trees.forEach(([x,z,h],i)=>{
    const f=(t:number):P=>[x+t*t*cos(i*13.4)+sin(t*9+i)*.13,h*t,z+t*sin(i)];
    trunk(b,f,.39,[char,'#27242a',ash,'#48403e'],true);
    roots(b,f(0),.44,char);
    for(let j=0;j<6;j++)jag(b,f(.33+.111*j),j*2.37+i,.79+1.37*b.rand(),.13,char);
    for(let j=0;j<4;j++){
      const p=polar(f(.932),.111,1.58*j);
      b.beam(p,polar(p,.41*b.rand(),j,.43+1.24*b.rand()),.091,j%3?char:'#cd9761',{r2:.01},5);
    }
    b.stroke(seq(8,j=>polar(f(.61+j*.051),.39*(1.11-.785*(.61+j*.051)),i+.12*sin(j))),.045,'#bd8c59');
  });
  b.branch([-7,.31,3.5],[3,.39,4.2],.31,ash,.25);
  for(let i=0;i<22;i++){
    // Leave room to gather the spruce between the two eastern snags on Blue Burn.
    const p:P=onIsland && i===21 ? [-7.2,.19,4] : onIsland && i===8 ? [-6,.19,-1]
      : [7.8*sin(i*2.41),.19,5.8*cos(i*4.3)+1.2];
    for(let j=0;j<4;j++){
      const tip=polar(p,.52,j*1.5,.41+b.rand()*.61);
      limb(b,[p,tip],.061);
      tuft(b,tip,.69,j,fruitWash,i%2,true);
      for(let k=0;k<4;k++) b.oval(polar(tip,.59,j+k*.38,.24+.18*sin(k)),[.118,.125,.12],k%2?'#454576':'#65789d',zero,THIN,K.PLAIN,6);
    }
  }
}

function apple(b:Pen,p:P,r:number){
  const c=b.rand()<.19?'#ec8627':b.rand()<.5?'#cd3020':'#af2122';
  b.oval(p,[r,r*.97,r],c,zero,undefined,K.PLAIN,8);
  b.oval(add(p,-.38*r,.42*r,.78*r),[r*.17,r*.26,r*.13],'#ffbb54',zero,THIN,K.PLAIN,6);
  b.stroke([p,add(p,.35*r,1.44*r)],r*.09,bark);
  leaf(b,add(p,0,r),add(p,-1.25*r,1.56*r,.36*r),r*.38,'#82902e',.66);
}

export function orchard(b:Pen){
  const {ground}=siteOf('orchard_rows');
  for(const [x,z,size,d] of [[-4.6,-1.8,1.25,1],[4.2,2.6,1.15,-1]]){
    const p:P=[x,ground(x,z),z],q=add(p,.41*d,1.41*size,.13);
    roots(b,p,.38);
    limb(b,[p,add(p,-.12*d,.71),q],.39,bark,.249);
    for(let j=0;j<7;j++){
      const a=j*2.39+d, tip=polar(q,j===6?.19:size*(1.31+.53*b.rand()),a,j===6?2.67:1.25+.75*b.rand());
      const elbow=add(mix(q,tip,.53),0,-.34,.17*sin(a));
      limb(b,[q,elbow,tip],.18,bark,.083);
      tuft(b,add(tip,0,.22),1.57,a,fruitWash,0,true);
      for(let k=0;k<6;k++){
        const t=a+k*1.06,s=polar(tip,1.15,t,.29+.53*sin(2*k+j));
        limb(b,[elbow,mix(tip,s,.54),s],.068);
        tuft(b,s,.79+.311*b.rand(),t,fruitWash,+(s[1]>tip[1]+.4),true);
        const end=polar(s,.647,t,-.288);
        if(k<3||k===5){
          b.stroke([s,end],.024,bark);
          apple(b,add(end,0,-.205),.166);
          if(k===1)apple(b,add(end,.216,-.124,.21),.132);
        }
        if(k%2===0)for(let u=0;u<5;u++)leaf(b,end,polar(end,.396,u*1.24,.24*cos(u)),.109,'#acb241',u*.77);
      }
    }
    for(let j=0;j<12;j++){
      const at=polar(p,.66+b.rand()*1.88,j*2.4);
      if(j%2)apple(b,add(at,0,.14),.144);
      else for(let k=0;k<7;k++) leaf(b,at,polar(at,.431,k,.22+.17*sin(k)),.094,'#95a546');
    }
  }
  // The ladder, its rungs and the split-ash picking basket sit together at the lower tree.
  const foot:P=[-2.21,ground(-3.2,-.4),.26],top=add(foot,-1.39,3.14,-1.4);
  const at=(s:number,t:number)=>add(mix(foot,top,t),s*.34,0,-s*.23);
  for(const s of sides)b.branch(at(s,0),at(s,1),.069,'#be7333',.06);
  for(let j=1;j<=8;j++)b.branch(at(-1,j*.111),at(1,j*.111),.052,hemp);
  const base=add(foot,.91,0,.21);
  b.form(base,[[0,.31,.31],[.51,.429,.429],[.51,.39,.39],[.3,.32,.32]],(_,j)=>j%2?hemp:'#bb7435',K.CANE);
  for(let j=0;j<5;j++)b.band(add(base,0,.025+j*.12),.319+.028*j,.025,j%2?'#975434':bark);
  b.stroke(seq(13,i=>add(base,.427*cos(i*tau/24),.47+.46*sin(i*tau/24))),.03,bark);
  for(let j=0;j<6;j++)apple(b,polar(base,j===5?0:.266,j*1.256,j===5?.613:.48),.154);
}

export function reeds(b:Pen){
  for(let i=0;i<19;i++){
    const a=i*2.4,r=Math.sqrt((i+.3)/19);
    const p:P=[4.81*r*cos(a),0,3.12*r*sin(a)],h=1.42+.94*b.rand()-.16*p[2];
    for(let j=0;j<18;j++){
      const t=j*2.4,v=polar(p,b.rand()*.446,t),height=h*(.48+.47*b.rand());
      const reach=.29+.77*b.rand(),w=.053+.072*b.rand();
      const c=['#4e672f','#818832','#a8ab42','#c19432','#728539'][j%5];
      const blade=(k:number,l:number):P=>{
        const s=k/8,f=sin(2.02*s)*height;
        const q=polar(v,s**1.7*reach,t,f);
        return polar(add(q,.299*s*s,l===1?w*.37:0),w*(l-1)*(1-s**4),t+1.571);
      };
      b.sheet(8,2,blade,(_,k)=>k?c:'#566d36',K.LEAF,j%4?THIN:nextId());
      if(j%3===0)b.stroke(seq(7,k=>blade(k,1)),.012,hemp);
    }
    for(let j=0;j<3;j++){
      const q=polar(p,.38,j*2.094),end=add(q,.393+.28*cos(i+j*2),h+.36*sin(j*2+i),.22*cos(i));
      b.beam(q,end,.03,'#76873f',{r2:.018,id:THIN});
      const low=mix(q,end,.81),up=mix(q,end,1.016);
      b.beam(low,up,.08,j===0?'#a45a24':'#6b3620',{r2:.072,kind:K.CANE},8);
      b.beam(up,mix(q,end,1.083),.016,hemp,{id:THIN});
      b.stroke([add(low,-.025,.043,.076),add(up,-.026,-.05,.069)],.009,'#d69a4e');
    }
  }
  for(const [x,z] of [[-2,3.34],[-1,2.77],[2,3.03],[4.02,.987],[-4.88,.79],[.697,2.85]]){
    for(let k=0;k<3;k++){
      const p=polar([x,.001*k,z],.53,k*2.1);
      b.sheet(2,19,(i,j)=>polar(p,.36*i,j*.306,.013*i+.02*sin(j)),k%2?'#538052':'#708e46',K.LEAF);
      if(!k){
        for(let j=0;j<9;j++)leaf(b,p,polar(p,.242,j*.697,.186+.14*sin(2.11*j)),.085,cream,j*.25);
        b.oval(add(p,0,.119),[.117,.146,.117],'#ffc644');
      }
    }
  }
}
