import { Pen, K, THIN, nextId, half, sides, seq, tau, cos, sin, polar, add, bark, hide, hemp, ink, cream, leaf } from './kit.ts';
import type { P } from './kit.ts';

export function gull(b:Pen, joint: 'all' | 'body' | 'fold' | 'head' = 'all') {
  const brown='#87634e', oat='#c3a688', down='#ebd5b1', tip='#48393a', pink='#ce7860';
  const body=nextId();
  if (joint === 'body' || joint === 'all') b.form([0,0,0],[[.109,0,0],[.122,.062,.129,0,-.012],[.162,.093,.184,0,.008],
    [.21,.109,.222,0,.014],[.248,.095,.211,0,.012],[.28,.064,.17,0,-.013],[.293,0,0]],
    i=>i<3?down:oat,K.CLOTH,body);
  // The back feather tips interleave over the tail. Dark shafts stop short of the pale margins.
  for(const s of sides){
    if (joint === 'body' || joint === 'all') b.oval([s*.038,.233,.267],[.044,.019,.113],tip,[-.115,.084*s,0],body);
    if (joint === 'head') continue;
    if (joint !== 'body') {
      b.oval([s*.073,.238,.065],[.047,.069,.188],brown,[-.116,0,0]);
      for(let i=0;i<5;i++) {
        const pos:P=[s*(.09-.009*i),.2+i*.015,.176+i*.025];
        b.oval(pos,[.027,.015,.093],i<2?brown:tip,[-.116,-.12*s,0],body);
        b.oval(add(pos,s*.008,.007,.064),[.013,.009,.018],down,[0,0,0],THIN);
      }
      for(let j=0;j<3;j++) for(let i=0;i<6-j;i++) {
        const z=-.042+i*.04+j*.012,y=.208+.028*j+.12*z;
        const x=s*(.124-(z-.064)**2*.9-(y-.25)**2*4);
        const id=nextId();
        b.oval([x,y,z],[.009,.019,.042],down,[.32,0,0],id);
        b.oval([x+.003*s,y+.004,z-.005],[.009,.016,.036],j===1?brown:'#9b754e',[.32,0,0],id);
        b.oval([x+.011*s,y+.001,z+.006],[.003,.006,.015],tip,[.32,0,0],THIN);
      }
    }
    if (joint === 'fold') continue;
    const x=s*.041;
    b.beam([x,.167,.054],[x,.087,.074],.011,pink,{r2:.008});
    b.beam([x,.087,.074],[x,.014,.038],.008,pink);
    b.nail([x,.087,.074],.011,pink);
    const toes:P[]=[[x-.034,.008,-.016],[x,.005,-.043],[x+.034,.008,-.016]];
    b.sheet(2,1,(i,j)=>j?toes[i]:[x,.01,.039],pink);
    for(const end of toes) b.stroke([[x,.011,.042],end],.005,'#ac604d');
  }
  if (joint !== 'head' && joint !== 'all') return;
  b.form([0,0,0],[[.177,.061,.058,0,-.122],[.228,.084,.084,0,-.127],
    [.297,.07,.065,0,-.174],[.336,.073,.08,0,-.182],[.374,.058,.067,0,-.181],[.394,.033,.041,0,-.177],[.4,0,0,0,-.17]],
    i=>i<3?down:i===3?'#d4b89c':oat,K.CLOTH,body);
  for(const s of sides) {
    b.oval([s*.058,.32,-.191],[.017,.031,.047],down,[0,0,0],body);
    b.oval([s*.07,.345,-.208],[.008,.019,.022],brown);
    b.nail([s*.077,.346,-.209],.013,ink);
    b.nail([s*.087,.352,-.215],.0049,'#fff9eb');
    b.stroke([[.06*s,.365,-.171],[.067*s,.368,-.204],[.05*s,.364,-.235]],.005,cream);
    for(let i=0;i<8;i++) {
      const y=.23+i*.012;
      b.oval([s*(.08-i*.002),y,-.144-i*.005],[.005,.008,.004],brown,[.29,0,0],THIN);
    }
  }
  b.beam([0,.328,-.239],[0,.326,-.318],.023,tip,{r2:.012},8);
  b.beam([0,.326,-.316],[0,.309,-.337],.013,ink,{r2:.002},8);
  b.beam([0,.309,-.237],[0,.313,-.321],.012,ink,{r2:.005});
  for(const s of sides) b.stroke([[s*.02,.318,-.252],[s*.012,.314,-.301]],.0026,'#e2a172');
}

function rushes(b:Pen,p:P,s:number) {
  b.at(p,[0,0,0],s,()=>{
    for(let i=0;i<12;i++){
      const a=i*2.395;
      const h=.09+b.rand()*.215;
      const q=polar([0,0,0],.051,a);
      b.sheet(5,1,(j,k)=>{
        const t=j/5;
        return polar(polar(q,.128*t*t,a,t*h),.015*(k-.5)*(1-t*t),a+half);
      },['#6c8740','#a3a047','#455e36','#b3b45e'][i%4],K.LEAF);
    }
  });
}
export function nest(b:Pen) {
  b.form([0,0,0],[[-.014,0,0],[0,.38,.317],[.084,.326,.287],[.109,.263,.231],
    [.069,.189,.155],[.039,.143,.131],[.024,0,0]],i=>[bark,'#70513a','#89703d',hemp,'#755232','#4e4038'][i],K.SOIL);
  const tones=['#8e682e','#e3b457','#ae843c','#7a7939','#ddba75','#665035'];
  for(let i=0;i<112;i++){
    const start=i*2.4,r=.149+b.rand()*.234;
    const span=.638+b.rand()*.956;
    const height=.105-.6*Math.abs(.269-r)+b.rand()*.032;
    const strand=(t:number,d:number):P=>{
      const a=start+span*t,v=r+d+.023*sin(t*4+i);
      return [v*cos(a),height+.012*sin(t*6+i*.27)+.024*t**4,v*sin(a)*.87];
    };
    b.sheet(7,1,(j,k)=>strand(j/7,(k-.5)*.019*(1-j/10)),tones[i%tones.length],K.CANE,i%6?THIN:nextId());
    if(i%3===0)b.stroke(seq(6,j=>strand(j/5,0)),.0046,tones[(i+1)%tones.length]);
  }
  rushes(b,[-.319,0,-.123],1.07);
  rushes(b,[.285,0,.115],.76);
  for(let j=0;j<3;j++) {
    const x=-.355+.048*j,h=.31+.069*j;
    b.stroke([[x,0,-.151],[x-.044,h,-.16]],.004,'#637438');
    b.beam([x-.044,h-.112,-.16],[x-.058,h+.027,-.16],.013,hide);
  }
  // This August nest is empty. A single pied feather lies on the near lip.
  b.at([.09,.119,.232],[0,.28,0],1,()=>{
    const f=(t:number,k:number):P=>[.192*(t-.5),.031*t+.008*sin(t*6),k*.038*sin(Math.PI*t)**.64];
    b.sheet(16,2,(i,j)=>f(i/16,j-1),i=>i===3||i===6||i===9?cream:ink);
    b.stroke(seq(9,i=>add(f(i/8,0),0,.004)),.003,cream);
  });
}

export function stumps(b:Pen) {
  for(const [x,z,h,r] of [[0,0,.42,.084],[.7,-.3,.3,.063],[-.5,.45,.55,.101]]) {
    const p:P=[x,0,z];
    // Each cut has its own tilt and colour. Stop the bark along a rough scalloped edge.
    const rim=seq(16,i=>.6+.058*sin(4.3*i)+.026*b.rand());
    b.sheet(7,16,(i,j)=>{
      const a=j*tau/16,k=rim[j%16],w=sin(2*a+.7);
      const level=[0,.19,k-.052,k,k+.132,.842+.033*w,.966+.06*w,1][i];
      const width=[1.54,1.14,1,1.04,.759,.51,.25,0][i];
      return polar(p,width*r*(1+.095*sin(5*a)),a,h*level);
    },(i,j)=>i<3?[bark,'#965029','#5e3d32','#814933'][j%4]:[cream,'#e5a75f','#f2d08c','#bc7844'][(j+i*3)%4],K.BARK);
    for(let i=0;i<8;i++) {
      const a=i*tau/8;
      b.beam(polar(p,r*2.09,a,.012),polar(p,r*.939,a+.21,h*.31),.011,bark,{r2:.034});
      b.stroke([polar(p,1.175*r,a,h*.14),polar(p,1.063*r,a-.08,h*.37),polar(p,1.022*r,a,h*.532)],r*.043,'#392d29');
      const y=(.67+.034*(i%3))*h;
      b.stroke([polar(p,.999*r,a,y),polar(p,.835*r,a+.07,y+.034)],.0039,'#89603b');
    }
    for(let i=0;i<27;i++) {
      const a=i*2.399;
      const at=polar(p,r*(1.33+2.6*b.rand()),a,.01);
      b.block(at,[.021+b.rand()*.066,.011,.024],i%3?hemp:cream,K.WOOD,[.22,a,.15]);
    }
    rushes(b,add(p,.12,0,-.115),.781);
    for(let j=0;j<5;j++)leaf(b,p,polar(p,.19,j,.095),.051,'#778f45');
  }
  for(const [x,z,a] of [[-.32,-.488,.264],[.478,.404,-.27]]) {
    b.at([x,.044,z],[0,a,0],1,()=>{
      b.branch([-.489,0,0],[.345,0,.026],.042,'#dbab67',.028);
      b.branch([-.043,.002,.016],[.144,.045,-.105],.021,hemp,.009);
      b.beam([-.413,0,.003],[-.237,0,.008],.043,bark,{kind:K.BARK});
      b.stroke([[-.372,.044,.003],[-.303,.059,.033],[-.205,.045,.091]],.011,'#8f582f');
    });
  }
}


export function tracks(b:Pen) {
  const centre:P=[0,0,0];
  for(let i=0;i<10;i++){
    const p:P=[(i%2?.212:-.212)+.087*sin(1.2*i),.013,1.741-i*.391];
    for(const s of sides){
      const toe=add(p,s*.052);
      b.oval(toe,[.058,.024,.14],'#88613d',[0,s*.229,0],THIN,K.SOIL,9);
      b.oval(add(toe,0,.013,-.009),[.042,.019,.115],'#3a2d28',[0,s*.245,0],THIN,K.SOIL,9);
      b.oval(add(p,s*.073,0,.151),[.025,.012,.038],bark,centre,THIN,K.SOIL,7);
    }
  }
}
