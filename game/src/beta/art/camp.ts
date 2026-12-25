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
      const tip:P=[2.08*s-.09*cos(a),2.32-.097*i,-.09*sin(a)];
      const id=b.beam([s*2.08+.64*cos(a),0,.66*sin(a)],tip,.072,bark,{kind:K.BARK,r2:.051},8);
      b.beam(tip,add(tip,-.002*cos(a),.006,-.002*sin(a)),.044,hemp,{kind:K.WOOD,id},7);
    }
    // Four turns around the forks. Only the outside of each coil shows.
    b.sheet(12,10,(i,j)=>{
      const t=j*tau/10, r=.121+(i%3?.024:0);
      return [s*2.08+r*cos(t),1.875+.012*i+s*.015*cos(t)+.01*sin(t),r*sin(t)];
    },i=>['#bc8950','#e7bf80','#a76937'][i%3],K.PLAIN,THIN);
  }
  b.branch([2.49,2.024,0],[-2.563,2.024,0],.074,'#925a36');
  // The landing looks straight down the ridge. A short crosspiece takes
  // a folded wool blanket on the water side of the nearest tripod.
  b.beam([-2.37,1.878,-.987],[-2.37,1.937,.609],.06,'#82502f',{kind:K.BARK,r2:.047},8);
  for (const s of sides) {
    b.tube([[-2.47,2.029,s*.078],[-2.445,2.11,0],[-2.37,2.086,-s*.073],[-2.265,1.995,-s*.088],
      [-2.276,1.857,-s*.044],[-2.37,1.805,0],[-2.466,1.858,s*.019],[-2.47,2.029,s*.078]],
      .017,hemp,{steps:14,id:THIN},4);
    const z=-.23+s*.468;
    b.at([-2.37,1.936+z*.036,z],[.105*s,0,-.15],1,()=>{
      b.block([0,.063,0],[.208,.096,.049],hemp,K.WOOD);
      for(const side of sides) b.block([side*.085,-.044,0],[.039,.139,.049],hemp,K.WOOD,[0,0,side*.068]);
      b.block([0,.056,0],[.211,.019,.05],hide,K.CLOTH);
    });
  }
  b.stroke([[-2.454,1.856,-.05],[-2.489,1.863,0],[-2.449,1.86,.05]],.017,hemp);
  b.stroke([[-2.467,1.855,0],[-2.473,1.794,.039]],.011,hemp);
  const drop = [-.23,-.07,0,.077,.14,.16,.28,.42,.48,.59,.63,.73,.776,.806,.921,.95];
  const fold = (i:number,j:number):P=>{
    const d=drop[i], f=Math.max(0,d)/.95, z=-.846+j*.1;
    const wave=sin(j*1.27+.8*f);
    // The loose end bellies out, then draws taut against the fork.
    const swing=(.068*wave+.021*cos(j*2.5)+.06)*Math.max(0,1-j/10);
    return [i===0?-2.299:i===1?-2.37:-2.44+f*(swing+.018*sin(j*1.6)),
      1.914+z*.036+(i===1?.078:-Math.abs(d))+f*(.043*wave+.106*sin(j*.42-2)-.04),
      z+f*(.086+.04*cos(j*.9))];
  };
  const stripes=[red,red,red,red,'#8e3125',red,red,cream,pine,cream,gold,cream,pine,red,'#8e3125'];
  b.sheet(stripes.length,12,fold,i=>stripes[i],K.CLOTH);
  // Fringes grow from the chords of the hem, even where it curls.
  for(let j=0;j<12;j++) {
    const a=fold(stripes.length,j), btm=fold(stripes.length,j+1);
    for(let n=0;n<3;n++) {
      const k=3*j+n;
      b.sheet(2,1,(i,v)=>{
        const t=(n+.1+v*.64)/3;
        return [a[0]+t*(btm[0]-a[0])+.012*sin(k+i)*i,
          a[1]+t*(btm[1]-a[1])-i*(.034+.011*cos(k*4.1)),a[2]+t*(btm[2]-a[2])+i*.012*sin(k)];
      },i=>i===0?'#daae72':cream,K.CLOTH,THIN);
    }
  }
  b.stroke([[-2.07,1.91,.13],[-1.31,1.782,.32],[.02,1.578,.31],[1.36,1.75,.25],[2.1,1.9,.125]],.014,hemp);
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
    // Sew the pocket to the actual checks so it follows the shirt folds.
    b.sheet(5,4,(i,j)=>add(front(5+i,12+j),0,i===5&&j!==2?.024:0,i<2?.023:.013),
      i=>i===0?red:i===1?'#632627':'#87322c',K.CLOTH);
    b.nail(add(front(6,14),0,0,.033),.018,cream);
  });
  for(const s of sides) b.at([.617+s*.217,1.624+s*.035,.281],[0,-.13,s*.08],1,()=>{
    b.form([0,0,0],[[-.622,0,0,.13],[-.604,.177,.053,.111],[-.53,.207,.063,.11],[-.437,.131,.051,.036],
      [-.367,.09,.038],[-.14,.105,.04],[-.104,.11,.041],[-.07,.11,.04],[-.045,.115,.04],[0,.109,.041],[0,0,0]],
      i=>[pine,pine,cream,cream,cream,red,cream,red,pine,pine][i],K.CLOTH,nextId(),12);
    b.block([.014,.001,0],[.047,.172,.119],hemp,K.WOOD,[.09,0,.172]);
  });
  // Carry the towel over the ridge, then let the two hem stripes buckle.
  const towelTop = [[1.863,-.097],[2.057,-.092],[2.112,-.043],[2.112,.043],[2.057,.092]];
  b.sheet(15,8,(i,j)=>{
    const x=1.122+.081*j;
    if(i<towelTop.length) return [x,towelTop[i][0],towelTop[i][1]];
    const t=(i-4)/11;
    return [x-.048*t,2.057-t*(1+.042*sin(j*.81)),.092+t*(.069*cos(j*1.32+i*.17)+.026)];
  },i=>i===12||i===14?cream:pine,K.CLOTH);
  for(const x of [1.208,1.692]) b.block([x,2.077,0],[.042,.165,.231],hemp);
  b.beam([1.71,0,-.71],[1.66,.96,-.71],.038,bark,{kind:K.BARK},6);
  b.at([1.71,1.22,-.71],[Math.PI,0,0],1.47,()=>boot(b,[0,0,0],half));
  // The little bundled roll lies clear of the line, leather straps sunk in.
  b.at([.18,.126,-1.1],[0,.2,half],1,()=>{
    b.form([0,0,0],[[-.226,0,0],[-.226,.071,.067],[-.216,.128,.12],[-.14,.113,.109],
      [-.106,.113,.109],[0,.134,.123],[.106,.113,.109],[.14,.113,.109],[.216,.128,.12],[.226,.071,.067],[.226,0,0]],
      i=>i===3||i===6?hide:i===0||i===9?'#ac612b':gold,K.CLOTH,nextId(),10);
  });
  b.oval([-1.655,.102,.73],[.322,.198,.22],'#938573',[0,.3,.17],undefined,K.STONE,8);
}

/** A stick of firewood in local coordinates, with its length along Y.
 * Keep the bearing surface round and the cut faces inside the bark. */
function billet(b: Pen, r: number, length: number, seed: number) {
  const id = nextId(), seat = seed===5, n = seat ? 24 : 12;
  const hues = ['#664231', '#835036', '#4e3630', '#704537', '#553932'];
  // The two pieces on top have been riven with the axe. Shave off
  // the upper quadrant without changing the four lower contact points.
  const edge = (t: number): P => {
    const x = cos(t), z = sin(t);
    if (seat) return [x, 0, Math.max(z,-.85)];
    return [x, 0, seed < 3 ? z : Math.max(z, -.36 + (seed===3 ? -.31 : .18)*x)];
  };
  b.sheet(1,n,(i,j) => {
    const [x,,z] = edge(j*tau/n);
    return [r*x, i*length, r*z];
  }, (_,j) => seat && j>=16 && j<20 ? ['#ae6d44','#c88c54','#d09c63','#b67446'][j-16] : !seat && seed>=3 && j>=7 && j<11 ? ['#d99a53','#d6a36a','#f4d197','#c37644'][j-7]
    : hues[(j*3 + seed)%hues.length], (_,j)=>seat && j>=16 && j<20 ? K.PLAIN : K.BARK, id, 1);
  if (seat) {
    // Fine broken fibres, diverting around the knot in the planed face.
    const face = -.85*r;
    for (let i=0;i<34;i++) {
      const start = .02 + (i*.523%1)*1.4;
      const span = Math.min(.08+.28*(.5+.5*cos(i*4)),length-start-.01);
      const line = .071*sin(i*7.6);
      b.sheet(6,1,(k,j) => {
        const t = k/6, y = start+t*span;
        const bend = line*(1+.52*Math.exp(-(((y-.32)/.08)**2)));
        const x = Math.max(-.081,Math.min(.081,bend + .003*sin(i+y*21)));
        return [x+j*.0035*sin(Math.PI*t),y,face-.001];
      },i%3 ? '#9a5e3a' : '#edbd7d',K.PLAIN,id);
    }
    b.sheet(4,14,(i,j)=>{
      const t = tau*j/14, f = [1,.84,.58,.41,0][i];
      return [.021*f*cos(t),.32+.046*f*sin(t),face-.0017];
    },i=>['#ad6b3d','#d59c60','#97563a','#703d2a'][i],K.PLAIN,id);
    // A ring of spilled tea under the mug, darkest at the rolled base.
    b.sheet(5,24,(i,j)=>{
      const t=tau*j/24, f=[1,.95,.89,.79,.69,0][i];
      return [.083*f*cos(t),length/2+.11*f*sin(t)+.009,face-.002];
    },i=>['#b47647','#985838','#84432d','#673529','#41262a'][i],K.PLAIN,id);
  }
  for (const end of sides) {
    const rings = [1,.86,.72,.685,.42,.38,.1,0];
    const colour = [hues[seed%5], '#eac28b','#c28a53','#e2a765','#b3784c','#d9a065','#ae7046'];
    const cut = (t: number, f: number, lift=0): P => {
      const [x,,z] = edge(t);
      const radius = f===1 ? f : f*(1+.071*sin(3*t+seed));
      return [r*(x*radius+.25*(1-f)*cos(seed*3)), (end>0 ? length : 0)+end*lift,
        r*(z*radius+(1-f)*(.19*sin(seed)+(seed>=3?.2:0)))];
    };
    b.sheet(rings.length-1,n,(i,j)=>cut(end*j*tau/n,rings[i]),i=>colour[i],K.PLAIN,id);
    for (let split=0;split<1+seed%2;split++) {
      const t = seed*2.14 + end*.5 + split*3.8;
      b.sheet(3,1,(i,j)=>cut(t+[0,.06,-.06,.09][i]+j*.076,[.96,.71,.56,.2+.18*split][i],.0015),'#744332',K.PLAIN,id);
    }
  }
}

export function fire(b:Pen) {
  b.oval([0,.018,0],[.557,.044,.54],'#51413a');
  // Each stone occupies a different wedge. Vary the shoulder, break of
  // the crown, and tilt while leaving clearance around the charred ends.
  const edge = (i:number) => i*tau/12 + .05*sin(i*tau*5/12);
  const stone = ['#938b82','#bda586','#675f5e','#957665','#9d9991','#716866','#857469'];
  for (let i=0;i<12;i++) {
    const t = (edge(i)+edge(i+1))/2, w = (edge(i+1)-edge(i))*.49;
    const h = .19+.042*sin(i*3.4)+.026*cos(i*7.12);
    const depth = .118+.022*cos(i*2.2);
    b.sheet(4,10,(row,j) => {
      const u = tau*j/10, y = [-.043,.36*h,.79*h,.96*h,h][row];
      const r = [.79,.98,.88,.57,0][row];
      const a = t+w*(r*sin(u)+.22*(1-r)*sin(i));
      const d = .548+depth*(r*cos(u)+.12*(1-r)*cos(i));
      return polar([0,y+r*(.013*sin(2*u+i)+.024*cos(u+i)),0],d,a);
    },(row,j)=>row===0 ? '#5a5150' : j>=4 && j<6 ? '#9f6a51' : stone[i%7],K.STONE);
  }
  // Leave the air over the coals to the moving flames in CampView.
  for (let i=0;i<16;i++) {
    const t = i*2.4, p = polar([0,.056,0],.078*Math.sqrt(i),t);
    b.cyl(.041,.059,.043, i%4 ? '#923827' : '#f0a04a',
      {pos:p, flat:true, rot:[.23*cos(i),t,.18*sin(i)], glow:i%4 ? .22 : .82, id:THIN},6);
  }
  for (let i=0;i<5;i++) {
    const across = i>=3;
    const [x,y,z] = across ? [0,.239,(i-3.5)*.29] : [(i-1)*.19,.112,0];
    const run = across ? .298 : i===1 ? .345 : .279;
    const end = (d:number): P => across ? [d,y,z] : [x,y,d];
    const ash = i%2 ? '#635551' : '#473a35';
    b.beam(end(-run),end(run),.064,ash,{kind:K.BARK},9);
    for (const side of sides) {
      b.beam(end(side*(run-.073)),end(side*(run+.002)),.068,'#2c2223',{kind:K.BARK},9);
      b.beam(end(side*run),end(side*(run+.004)),.045,'#e16834',{glow:.63,id:THIN},8);
    }
  }
  for(let i=0;i<3;i++) {
    const t=i*tau/3+.36;
    b.branch(polar([0,0,0],.875,t),polar([0,1.77,0],-.096,t),.042,bark,.029);
  }
  for(let i=0;i<5;i++) b.band([0,1.49+.028*i,0],.079,.017,hemp);
  for(let i=0;i<6;i++) b.band([0,1.481-i*.051,0],.034,.008,iron,THIN,[0,i*half,0]);
  b.stroke(seq(15,i=>[.216*cos(i*tau/28),.916+.308*sin(i*tau/28),0]),.012,ink);
  // Soot rises unevenly up the enamel. A rolled lip, a shallow domed
  // lid and a turned walnut knob pick up a little of the sky.
  b.form([0,.679,0],[[0,0,0],[0,.132,.132],[.018,.171,.171],[.047,.194,.194],
    [.089,.21,.21],[.16,.218,.218],[.23,.214,.214],[.266,.203,.203],[.286,.192,.192],[.29,0,0]],
    (i,j)=>[ink,'#222330','#292c37','#2d3e48',j%5===0?'#234552':'#1c5360','#1e6171','#27727c','#33838a',iron][i],K.PLAIN,nextId(),24);
  b.band([0,.941,0],.205,.005,cream);
  b.band([0,.929,0],.21,.003,'#e7b95e');
  b.band([0,.966,0],.194,.01,ink);
  b.form([0,.966,0],[[0,0,0],[0,.196,.196],[.009,.199,.199],[.019,.182,.182],
    [.037,.144,.144],[.048,.072,.072],[.048,0,0]],i=>[ink,steel,cream,'#a0b0a8','#bdcac0',steel][i],K.PLAIN,nextId(),24);
  b.form([0,1.012,0],[[0,.037,.037],[.026,.03,.03],[.042,.051,.051],[.054,.049,.049],[.061,.036,.036],[.061,0,0]],
    i=>[ink,'#422d29','#6a4032','#945635',bark][i],K.WOOD,nextId(),12);
  for(const s of sides) {
    b.oval([s*.211,.912,0],[.021,.038,.031],iron);
    b.nail([s*.229,.916,0],.014);
  }
  for(let i=0;i<5;i++) {
    const x=1.05+(i%3)*.188+(i>=3?.094:0),y=i<3?.094:.094+.094*Math.sqrt(3);
    b.at([x,y,-.275+.038*cos(i*7)],[half,0,0],1,()=>billet(b,.094,.635+.065*sin(3.9*i),i));
  }
  // Plane a strip along the crown wide enough for the enamel cup.
  b.at([-1.343,.172,-.691],[half,0,-Math.atan2(.346,1.606)],1,
    ()=>billet(b,.172,Math.hypot(.346,1.606),5));
  mug(b,[-1.17,.172*1.85,.112],1.24);
}

/** Fit the rigid arrangement to the ground beneath its two outer supports.
 * Use the rendered lattice, whose triangles can bridge the level clearing. */
export function hearthFit(x: number, z: number, yaw: number, ground: (x:number, z:number)=>number) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const height = (u:number,v:number) => ground(x+c*u+s*v,z-s*u+c*v);
  const seat = Math.min(height(-1.343,-.691), height(-.997,.915));
  const pile = Math.min(height(1.05,-.25), height(1.426,.34));
  const slope = (pile-seat) / (1.238+1.17);
  return { y: seat + 1.17*slope, roll: Math.atan(slope) };
}
