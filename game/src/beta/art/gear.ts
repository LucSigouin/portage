import { Pen, type P, K, THIN, add, polar, leaf, seq, sides, half, tau, sin, cos, ink, iron, steel, cream, gold, red, hemp, pine, bark } from './kit.ts';

function flower(b:Pen,p:P) {
  for(let i=0;i<5;i++){
    const t=i*tau/5;
    b.oval(add(p,.016*cos(t),.016*sin(t),-.004),[.014,.009,.007],cream,[0,0,t],THIN);
  }
  b.nail(add(p,0,0,-.011),.009,gold);
}

export function planter(b:Pen) {
  b.block([0,.10,0],[.43,.17,.69],'#48302a',K.SOIL);
  for(const s of sides){
    for(let i=0;i<3;i++){
      const c=[pine,'#ba6a3c','#d68c4f'][i],y=.048+.067*i;
      b.block([s*.224,y,0],[.025,.064,.74],c);
      b.block([0,y,s*.358],[.427,.064,.024],c);
    }
    b.block([s*.223,.224,0],[.046,.022,.76],hemp);
    b.block([0,.224,s*.36],[.41,.022,.038],hemp);
    for(const u of sides){
      b.block([s*.235,.106,u*.333],[.015,.193,.049],iron,K.METAL);
      b.block([s*.19,.113,u*.372],[.043,.208,.012],iron,K.METAL);
      for(const y of [.046,.172]){
        b.nail([s*.246,y,u*.333],.009);
        b.nail([s*.19,y,u*.381],.009);
      }
    }
    b.stroke([[-.092,.164,s*.374],[-.081,.112,s*.41],[0,.099,s*.415],[.081,.112,s*.41],[.092,.164,s*.374]],.012,hemp);
    for(const u of sides)b.nail([u*.092,.164,s*.38],.018,bark);
  }
  for(let i=0;i<4;i++){
    const t=i*half+.5;
    b.branch(polar([0,.182,.19],.184,t),polar([0,.857+.046*sin(i),.19],.03,t+3.14),.013,hemp,.009);
  }
  for(let i=0;i<5;i++)b.band([0,.735+i*.013,.19],.037,.007,bark);
  const vine=(i:number)=>polar([0,.221,.19],.176-i*.004,i*.458,i*.016);
  b.stroke(seq(37,vine),.007,pine);
  for(let i=0;i<36;i++){
    const p=vine(i),a=i*.458;
    leaf(b,p,polar(p,.095+.044*cos(i),a+.73*sin(i),.089*cos(i*3)),.039,i%2?'#427048':'#99ac45',sin(i));
    if(i%4===2)flower(b,polar(p,.025,a));
    else if(i%3===1)for(let j=0;j<4;j++)b.oval(polar(p,.025,a+j*.56,-.019-j*.019),[.019,.023,.02],j===3?'#f37e37':red);
  }
  for(let i=0;i<5;i++){
    const p:P=[.123*cos(i*2.56),.182,-.043-.059*i];
    b.oval(p,[.053,.058,.052],i%2?'#ac3241':'#e66a23');
    for(let j=0;j<7;j++)leaf(b,add(p,0,.05),polar(p,.113,j+i,.103+.084*sin(2.4*j+i)),.03,j%2?'#46704a':'#85a547',j*.4);
  }
  // A painted carrot on a nursery marker.
  b.at([-.242,.22,-.143],[.14,-half,-.17],1,()=>{
    b.block([0,0,0],[.021,.21,.012],hemp);
    b.block([0,.081,0],[.116,.122,.014],cream,K.PAINT);
    b.beam([0,.094,.009],[-.021,.044,.009],.02,red,{r2:.003,id:THIN});
    for(const s of sides)b.stroke([[0,.098,.012],[s*.016,.117,.012]],.005,pine);
  });
  b.at([-.311,.013,-.26],[0,2.09,0],1,()=>{
    b.form([0,0,0],[[0,0,0],[0,.078,.078],[.136,.076,.076],[.16,.059,.059],[.16,.043,.043],[.136,.043,.043],[.135,0,0]],
      i=>[iron,'#297671',pine,steel,iron,ink][i],K.METAL);
    for(const y of [.017,.118])b.band([0,y,0],.077,.004,cream);
    b.stroke([[-.057,.148,0],[-.06,.222,0],[0,.245,0],[.057,.22,0],[.06,.147,0]],.009,iron);
    b.beam([.066,.043,0],[.182,.187,0],.029,pine,{r2:.012});
    b.beam([.174,.18,0],[.202,.209,0],.014,gold,{r2:.033});
    for(let i=0;i<8;i++)b.nail([.203+.015*sin(i),.21-.015*sin(i),.023*cos(i)],.003,ink);
  });
}

export function rain(b:Pen, workingPail=false) {
  const edge=(t:number, r:number):P=>{
    const x=cos(t),z=sin(t),k=r/Math.max(Math.abs(x),Math.abs(z));
    return [.32*k*x,.302+.287*r**1.65+.094*(sin(2*t)**8)*r+.008*r*cos(20*t),.24*k*z];
  };
  const n=64;
  b.sheet(12,n,(i,j)=>edge(tau*j/n,.11+i*.89/12),(i,j)=>
    i===11?pine:i===10||i===8?cream:i===9?red:j%16<8?'#d98830':'#efaf44',K.CLOTH);
  for(let j=0;j<8;j++){
    const t=j*tau/8;
    b.stroke(seq(12,i=>edge(t,.11+.081*i)),.004,j%2?bark:hemp);
    if(j%2===0)continue;
    const [x,,z]=edge(t,1),p:P=[x*1.066,.681,z*1.066];
    b.branch([p[0],0,p[2]],add(p,0,.066),.017,bark,.013);
    for(let i=0;i<6;i++)b.band(add(p,0,i*.009-.026),.017,.005,hemp);
    b.stroke([edge(t,.975),add(p,0,.007),edge(t,.933)],.006,cream);
    b.band(edge(t,.948),.018,.005,gold);
    b.stroke([p,add(p,.018,-.091,-.014),add(p,.03,-.112,.013)],.005,hemp);
    b.band([p[0],.053,p[2]],.019,.006,steel);
  }
  for(const s of sides){
    b.branch([s*.341,.074,-.271],[s*.341,.074,.271],.017);
    b.branch([s*.341,.5,-.271],[s*.341,.5,.271],.013);
  }
  b.sheet(4,5,(i,j)=>add(edge(-1.359+i*.059,.49+j*.043),0,.006),pine,K.PATCH);
  for(let j=0;j<5;j++)for(const t of [-1.359,-1.123])
    b.stroke([add(edge(t,.49+.043*j),0,.009),add(edge(t,.513+.043*j),0,.009)],.003,cream);
  b.form([0,0,0],[[.245,.024,.024],[.318,.047,.042],[.325,.049,.044],[.324,.028,.024],[.278,.015,.015]],i=>[steel,gold,iron,ink][i],K.METAL);
  const floor=workingPail ? .009 : .134, radius=workingPail ? .082 : .102;
  b.form([0,0,0],[[0,0,0],[0,.087,.087],[.195,.121,.121],[.195,.112,.112],[floor,radius,radius],[floor,0,0]],
    i=>[iron,'#467e85',cream,iron,workingPail?ink:'#679dae'][i],K.METAL);
  for(const [y,r,c] of [[.015,.089,iron],[.048,.097,cream],[.15,.113,cream],[.195,.121,iron]] as const)b.band([0,y,0],r,.006,c);
  b.stroke(seq(13,i=>[.124*cos(i*tau/24),.155+.094*sin(i*tau/24),.097*sin(i*tau/24)] as P),.005,iron);
  b.stroke([[-.042,.245,.09],[.042,.245,.09]],.009,bark);
  for(const s of sides)b.nail([s*.122,.155,0],.014,gold);
  if(workingPail)return;
  b.band([0,.137,0],.045,.003,cream);
  for(let i=0;i<3;i++)b.oval([0,.153+.036*i,0],[.008,.014,.008],'#91c4cc');
}

export function firebox(b:Pen) {
  b.block([0,.016,0],[.62,.026,.19],'#955232',K.STONE);
  for(let i=0;i<7;i++)b.block([.087*(i-3),.034,0],[.084,.013,.184],i%2?'#c57145':'#bd6d38',K.STONE);
  b.block([0,.069,0],[.536,.058,.153],iron,K.METAL);
  for(const s of sides){
    b.block([0,.103,.076*s],[.557,.013,.015],ink,K.METAL);
    b.block([.264*s,.096,0],[.02,.032,.166],ink,K.METAL);
    for(const u of sides){
      b.block([.246*s,.071,u*.079],[.021,.062,.009],'#8c5635',K.METAL);
      for(const y of [.053,.089])b.nail([.246*s,y,u*.085],.005);
    }
    for(let i=0;i<9;i++){
      const x=(i-4)*.048;
      b.block([x,.069,.077*s],[.033,.025,.004],ink,K.METAL);
      b.block([x,.067,.08*s],[.026,.012,.003],i%3?'#e46621':'#ffac38',K.PLAIN,[0,0,0],THIN);
    }
    b.stroke([[s*.269,.075,-.047],[s*.299,.084,-.048],[s*.299,.084,.048],[s*.269,.075,.047]],.006,iron);
    b.beam([s*.299,.084,-.038],[s*.299,.084,.038],.011,hemp,{kind:K.WOOD});
  }
  for(let i=0;i<14;i++)for(let j=0;j<3;j++){
    const p:P=[(i-6.5)*.036,.101+.006*cos(i+j*9),.044*(j-1)];
    b.oval(p,[.03,.016,.026],(i+j)%3?'#ee5623':'#ffb430',[0,i+3*j,0],THIN,K.STONE,6);
    if((i+j)%4)b.oval(add(p,0,.011),[.02,.008,.019],(i+j)%3?ink:'#726762',[0,i,j*.31],THIN,K.STONE,6);
  }
  for(let i=-4;i<=4;i++){
    const x=.058*i;
    b.stroke([[x,.097,-.078],[x,.134,-.066],[x,.135,.066],[x,.097,.078]],.0065,ink);
    b.stroke([[x,.141,-.071],[x,.141,-.014]],.0016,steel);
  }
  b.block([-.083,.049,.089],[.152,.009,.01],steel,K.METAL);
  b.nail([-.057,.049,.097],.013,gold);
}
