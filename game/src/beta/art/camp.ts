import { Pen, K, THIN, nextId, half, sides, seq, tau, cos, sin, polar, add, bark, hide, hemp, ink, pine, steel, iron, cream, red, gold, mug, boot } from './kit.ts';
import type { P } from './kit.ts';

function check(i:number,j:number) {
  const a=i%6,b=j%6;
  if(a===5||b===5) return a<2||b<2?'#7c4332':'#dc7451';
  return ['#c3432c','#88312a','#482834'][+(a<2) + +(b<2)];
}

export function bedroll(b:Pen) {
  // The long panel is a continuous strip, sewn over an underquilt, with a doubled cuff.
  b.block([0,.041,0],[.89,.068,1.89],pine,K.CLOTH);
  for (const x of sides) {
    b.stroke(seq(13,i=>[x*(.44+.007*sin(i*7)),.065,-.91+i*.151]),.014,'#819070');
    for(const z of [-.85,.85]) b.band([.438*x,.053,z],.014,.005,gold);
  }
  b.block([0,.086,.20],[.827,.071,1.33],'#872d22',K.CLOTH);
  const quilt=(i:number,j:number):P=>{
    const x=j/18-.5,z=i/30;
    return [.868*x,.16+.018*sin(z*11+3*x)+.012*cos(x*19-z*8)-.087*Math.pow(2*x,10)-.065*z**18,
      -.48+1.385*z+.017*cos(10*x+z*2)];
  };
  b.sheet(30,18,quilt,check,K.CLOTH);
  for(const j of [0,18]) b.stroke(seq(16,i=>quilt(i*2,j)),.009,hide);
  for(const i of [28,29]) b.stroke(seq(10,j=>quilt(i,j*2)),.005,cream);
  b.sheet(5,18,(i,j)=>add(quilt(i*1.1,j),0,.018+.012*sin(i*.65),-.017),
    i=>[cream,'#edcc92',pine,cream,cream][i],K.CLOTH);
  // A canvas roll with a spiral visible in either end, compressed under two harness straps.
  b.at([0,.257,-.705],[0,.035,0],1,()=>{
    const roll=nextId();
    b.sheet(24,22,(i,j)=>{
      const x=(j-11)*.038,t=i*tau/24;
      const r=.189+.004*cos(t*3+x*7)-.009*cos(27*x)+.003*sin(t*5);
      return [x,r*cos(t),r*sin(t)];
    },(i,j)=>j===1||j===20?red:j===3||j===18?pine:i===5?'#c99a64':'#e7c695',K.CLOTH,roll);
    for(const s of sides) {
      b.cyl(.178,.178,.016,'#dcb982',{pos:[s*.419,0,0],rot:[0,0,half],id:roll},20);
      b.stroke(seq(35,i=>[s*.429,(.015+i*.00472)*cos(i*.61),(.015+i*.00472)*sin(i*.61)]),.008,'#884e30');
      const x=.233*s;
      b.cyl(.196,.196,.068,hide,{pos:[x,0,0],rot:[0,0,half],kind:K.CLOTH},24);
      for(const dx of [-.029,.029]) b.band([x+dx,0,0],.197,.003,'#dfa85e',THIN,[0,half,0]);
      b.at([x,.114,.16],[-.62,0,0],1,()=>{
        for (const k of sides) {
          b.block([k*.039,0,.004],[.009,.079,.012],gold,K.METAL);
          b.block([0,k*.036,.004],[.079,.01,.012],gold,K.METAL);
        }
        b.block([0,-.037,.012],[.051,.102,.009],'#9b5735',K.CLOTH);
        b.stroke([[0,.032,.018],[0,-.003,.019]],.006,gold);
        b.nail([0,-.057,.018],.005,ink);
      });
    }
  });
  for(const s of sides) boot(b,[.696+s*.102,0,.586-s*.044],.25+s*.14);
  mug(b,[.636,0,-.13],1.28);
}

function stump(b:Pen,x:number,z:number,h:number,r:number) {
  const p:P=[x,0,z];
  b.form(p,[[0,r*1.32,r*1.25],[.13,r*1.13,r*1.06],[.6*h,r,r],[h,r*.93,r]],
    (_,j)=>[bark,'#835337','#563b30','#714230','#764736'][j%5],K.BARK,nextId(),15);
  for(let i=0;i<11;i++) {
    const a=i*tau/11;
    b.stroke([polar(p,1.22*r,a,.061),polar(p,1.07*r,a+.07,h*.4),polar(p,r*.97,a-.01,h*(.6+b.rand()*.38))],.009,'#423335');
    if(i%2) b.beam(polar(p,r*.79,a,.24),polar(p,r*1.58,a,.025),r*.3,bark,{r2:.015,kind:K.BARK});
  }
  b.cyl(.89*r,.94*r,.028,'#d39c5f',{pos:[x,h,z],kind:K.WOOD},15);
  for(const scale of [.24,.52,.76]) b.band([x+.018,h+.014,z],scale*r,.005,'#9b5b37');
}
export function bench(b:Pen) {
  for(const x of [-.69,.69]) stump(b,x,0,.718,.224);
  for(let i=0;i<3;i++) {
    const z=(i-1)*.224;
    b.block([0,.787,z],[2.12-.044*i,.12,.218],['#b26e3f','#d3924d','#c18143'][i],K.WOOD,[0,.009-i*.006,0]);
    for(const x of [-.75,-.61,.58,.76]) b.nail([x,.849,z],.013,iron);
    for(let j=0;j<6;j++) {
      const x=b.rand()*1.55-.96,y=.85,v=z+.14*b.rand()-.07;
      b.stroke([[x,y,v],[x+.115,y,v+.008],[x+.24,y,v]],.003,'#814726');
    }
  }
  // Two clamps under the split slab. A half-finished canoe paddle rests in the jaws.
  for (const x of [-.73,.73]) {
    b.block([x,.725,.34],[.105,.204,.032],iron,K.METAL);
    for(const y of [.78,.681]) b.nail([x,y,.36],.016,hemp);
  }
  b.at([-.08,.865,.127],[0,.09,0],1,()=>{
    b.beam([-.79,0,0],[.37,0,0],.027,hemp,{kind:K.WOOD});
    b.oval([-.79,0,0],[.039,.032,.083],hide);
    b.oval([.57,0,0],[.339,.032,.105],'#f1bb6f',[0,0,0],undefined,K.WOOD);
    for(const x of [.646,.711]) b.block([x,.031,0],[.031,.008,.174],red,K.PAINT);
  });
  // Bow saw, steel teeth, sharpening file and enamel nail tin.
  for(const x of [-.94,-.21]) b.block([x,1.039,-.22],[.056,.399,.075],hide,K.WOOD,[0,0,x<-.5?-.16:.16]);
  b.block([-.575,1.214,-.22],[.76,.076,.073],red,K.WOOD);
  b.block([-.575,.913,-.22],[.757,.064,.024],steel,K.METAL);
  for(let i=0;i<24;i++) b.cone(.017,.034,steel,{pos:[-.917+i*.03,.881,-.22],rot:[0,0,Math.PI],id:THIN},4);
  for(const x of [-.936,-.215]) b.nail([x,.923,-.177],.019);
  b.cyl(.099,.086,.15,pine,{pos:[.677,.924,-.151],kind:K.METAL});
  b.band([.677,1,-.151],.1,.009,cream);
  for(let i=0;i<9;i++) {
    const point=polar([.677,1.12,-.151],.108,i*2.4,b.rand()*.07);
    b.beam([.677,.88,-.151],point,.009,i%2?iron:hemp);
    b.nail(point,.017,steel);
  }
  for(let j=0;j<4;j++) b.band([.286,.859+j*.022,-.17],.102+j*.005,.014,hemp,nextId());
  stump(b,1.686,.487,.487,.329);
  b.at([1.693,.514,.465],[0,-.25,-.2],1,()=>{
    b.block([0,.082,0],[.247,.175,.077],iron,K.METAL,[0,0,-.19]);
    b.block([-.098,.047,0],[.108,.192,.045],steel,K.METAL,[0,0,-.19]);
    b.stroke([[.055,.102,0],[.104,.242,.016],[.33,.537,.025],[.411,.681,.028]],.042,'#c3813d',nextId());
    b.beam([.315,.51,.025],[.429,.699,.028],.046,red,{kind:K.PAINT});
  });
  for(let i=0;i<22;i++) b.block(polar([1.68,.018,.48],.445+.18*b.rand(),i*2.41),[.081,.018,.03],i%3?hemp:cream,K.WOOD,[.1,i,.28]);
}

export function drying(b:Pen) {
  for(const s of sides) {
    for(let i=0;i<3;i++) {
      const a=i*tau/3+.4;
      b.branch([s*2.08+.64*cos(a),0,.66*sin(a)],[2.08*s-.09*cos(a),2.32-.097*i,-.09*sin(a)],.072,bark,.051);
    }
    for(let i=0;i<4;i++) b.band([s*2.08,1.897+i*.036,0],.125,.023,hemp,THIN,[half+.054*i,0,s*.12]);
  }
  b.branch([-2.47,2.024,0],[2.49,2.024,0],.074,'#925a36');
  b.stroke([[-2.2,1.88,.17],[-.1,1.585,.215],[2.16,1.87,.18]],.014,hemp);
  // Buffalo-check shirt, pinned cuffs and pocket.
  b.at([-.753,2.11,.086],[0,.035,.036],1,()=>{
    const front=(i:number,j:number):P=>[(j-9)*.056,-i*.051+.043*cos(j*.54)*(i/22),.046*sin(j*1.2+i*.14)+.11*cos(i*.084)];
    b.sheet(22,18,front,check,K.CLOTH);
    for(const s of sides) {
      b.sheet(15,6,(i,j)=>[s*(.461+.022*i+(j-3)*.045),-.051*i-.118+j*.017,.031*cos(j*1.3)+.08*sin(i*.24)],
        (i,j)=>i>12?hide:check(i,j),K.CLOTH);
      b.block([s*.113,-.064,.128],[.168,.184,.059],'#862823',K.CLOTH,[0,0,s*.59]);
      b.block([s*.361,-.014,.049],[.046,.222,.289],hemp,K.WOOD,[.19,0,-.1]);
    }
    b.stroke(seq(12,i=>add(front(i*2,9),0,0,.014)),.019,'#632627');
    for(let i=3;i<22;i+=3) b.nail(add(front(i,9),0,0,.042),.017,cream);
    b.block([.267,-.351,.155],[.249,.215,.024],'#87322c',K.CLOTH);
    b.block([.267,-.287,.177],[.251,.061,.023],red,K.CLOTH);
    b.nail([.267,-.314,.194],.018,cream);
  });
  for(const s of sides) b.at([.617+s*.217,1.616+s*.035,.215],[0,-.13,s*.08],1,()=>{
    b.form([0,0,0],[[-.622,0,0,.13],[-.604,.177,.053,.111],[-.53,.207,.063,.11],[-.437,.131,.051,.036],
      [-.367,.09,.038],[-.14,.105,.04],[-.104,.11,.041],[-.07,.11,.04],[-.045,.115,.04],[0,.109,.041],[0,0,0]],
      i=>[pine,pine,cream,cream,cream,red,cream,red,pine,pine][i],K.CLOTH);
    b.block([.014,.001,0],[.047,.172,.119],hemp,K.WOOD,[.09,0,.172]);
  });
  b.sheet(13,12,(i,j)=>[1.122+.054*j,2.093-.081*i,.098+.035*cos(j*1.41+i*.27)],i=>i===10||i===12?cream:pine,K.CLOTH);
  for(const x of [1.208,1.692])b.block([x,2.07,.041],[.042,.165,.231],hemp);
  b.branch([1.71,0,-.71],[1.71,.95,-.71],.038);
  b.at([1.71,1.22,-.71],[Math.PI,0,0],1.47,()=>boot(b,[0,0,0],half));
  b.block([.18,.13,-1.1],[.451,.247,.24],gold,K.CLOTH,[0,.2,0]);
  for(const x of [.06,.302]) b.block([x,.132,-1.1],[.037,.255,.251],hide,K.CLOTH,[0,.2,0]);
  b.oval([-1.655,.102,.73],[.322,.198,.22],'#938573',[0,.3,.17],undefined,K.STONE,8);
}

export function fire(b:Pen) {
  b.oval([0,.02,0],[.587,.049,.54],'#51413a');
  for(let i=0;i<12;i++) {
    const t=i*tau/12;
    const p=polar([0,.094,0],.51,t);
    b.oval(p,[.141,.118+b.rand()*.052,.171],['#8a7a71','#9f9791','#716d6a','#ba9c81'][i%4],[.21,-t,.12],undefined,K.STONE,8);
  }
  for(let i=0;i<8;i++){
    const t=i*tau/8;
    b.branch(polar([0,.145,0],.406,t),polar([0,.363,0],.083,t+.5),.079,'#482c24',.052);
    const p=polar([0,.26,0],.22,t+.43);
    const h=.22+b.rand()*.29;
    b.form(p,[[0,.01,.02],[.058,.081,.093],[h*.56,.056,.051,.032],[h*.8,.031,.031,-.017],[h,0,0,.041]],
      j=>['#d23913','#f15b18','#ffa62a','#ffc340'][j],K.PLAIN,THIN,7);
    b.cone(.076,h*.62,cream,{pos:add(p,0,h*.29,0),glow:1,id:THIN},5);
  }
  for(let i=0;i<3;i++) {
    const t=i*tau/3+.36;
    b.branch(polar([0,0,0],.875,t),polar([0,1.77,0],-.096,t),.042,bark,.029);
  }
  for(let i=0;i<5;i++) b.band([0,1.49+.028*i,0],.079,.017,hemp);
  for(let i=0;i<6;i++) b.band([0,1.481-i*.051,0],.034,.008,iron,THIN,[0,i*half,0]);
  b.stroke([[-.204,.928,0],[-.181,1.099,0],[0,1.222,0],[.181,1.099,0],[.204,.928,0]],.015,ink);
  b.form([0,.679,0],[[0,0,0],[0,.147,.147],[.068,.207,.207],[.212,.218,.218],[.291,.19,.19],[.30,0,0]],
    i=>[ink,iron,pine,'#296e6b',iron][i],K.METAL);
  for(const y of [.767,.928,.973]) b.band([0,y,0],y===.973?.19:.215,.009,y===.973?cream:ink);
  b.oval([0,.989,0],[.201,.031,.201],steel);
  b.cyl(.051,.04,.056,ink,{pos:[0,1.04,0]});
  for(const s of sides) b.nail([s*.21,.93,0],.024);
  for(let i=0;i<5;i++) {
    const x=1.05+(i%3)*.193+(i>=3?.09:0),y=i<3?.104:.261;
    b.branch([x,y,-.275],[x+.012,y,.34+b.rand()*.072],.096,bark,.09);
  }
  b.branch([-1.343,.17,-.691],[-.997,.17,.915],.172);
  mug(b,[-1.185,.347,.114],1.24);
}
