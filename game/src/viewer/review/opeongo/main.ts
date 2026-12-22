import { birch, ice, islands, launch, marsh, paddle, range, wind } from './lake.ts';
import type { Point, Season } from './lake.ts';
import boatHouse from './the_boathouse.webp';
import grove from './birch_islet.webp';
import refuge from './home_knoll.webp';
import reeds from './heron_marsh.webp';

const byId = (id:string) => document.getElementById(id)!;
const canvas=document.querySelector('canvas')!;
const ctx=canvas.getContext('2d')!;
const chart=document.createElement('canvas');
chart.width=canvas.width;chart.height=canvas.height;
const c=chart.getContext('2d')!;
c.scale(2,2);
ctx.scale(2,2);
const keys=new Set<string>();
const ink='#193e3a', paper='#fff4d4';
let boat=launch('autumn');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const plates=[boatHouse,grove,refuge,reeds].map(src=>{
  const img=new Image();
  img.src=src;
  return img;
});
const trail: Point[]=[];
const stories={
  autumn:[
    ['The last lantern','I always light the camp lantern on closing day. Tonight it’s already burning. There’s a second canoe track in the sand at the birches.','Paddle to the birches'],
    ['Two sets of prints','Little boots inside big ones. My sister and her boy must have taken the old trail. The light is still burning across the bay.','Cross to Lantern Camp'],
    ['A new keeper','My nephew has to stand on the wood box to hang the lantern. “Next year,” he says, “I’ll do it without the box.”','Try early winter'],
  ],
  winter:[
    ['One mitten missing','A single red mitten hangs on my paddle. The marsh channel is still open, but the narrows have frozen over. Who came this way?','Take the marsh channel'],
    ['Follow the thread','There’s red wool tied to the reeds, just like Mum used to mark the turn. Keep east of the ice and head for the fire.','Round the ice to camp'],
    ['A pair again','Mum’s on the steps, knitting. She pulls a second mitten from her pocket. “You took long enough. I’ve had time to make a spare.”','Try autumn'],
  ],
};

function drawChart() {
  const winter=boat.season==='winter';
  const wash=c.createLinearGradient(0,0,220,550);
  wash.addColorStop(0,winter?'#b6d3dc':'#b8d2c6');
  wash.addColorStop(.55,winter?'#8bb2c4':'#86b8b6');
  wash.addColorStop(1,winter?'#bddfe3':'#c0d9c4');
  c.fillStyle=wash;c.fillRect(0,0,1000,550);
  let seed=721;
  function random() {
    seed=seed*16807%2147483647;
    return seed/2147483647;
  }
  // Fine grain and broken lines on the chart, painted once per season.
  for(let i=0;i<48000;i++){
    c.fillStyle=i%2?'#f9f4d525':'#26433614';
    c.fillRect(random()*1000,random()*550,random()*2+.6,.9);
  }
  for(let i=0;i<520;i++){
    const x=random()*1000,y=random()*550;
    c.strokeStyle=i%3?'#29646435':'#fff8da75';c.lineWidth=.8;
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+7,y+2,x+random()*26+5,y);c.stroke();
  }
  c.lineWidth=1;
  c.strokeStyle='#25585825';
  for(let x=60;x<1000;x+=110)c.strokeRect(x,-1,110,552);
  for(let y=50;y<550;y+=110)c.strokeRect(-1,y,1002,110);
  const shore=new Path2D('M0 0H1000V550H0Z M31 53 Q180 72 266 38 T514 29 Q611 57 720 41 T959 49 Q948 194 978 280 T948 502 Q865 486 741 518 T485 500 Q397 469 278 510 T38 490 Q14 400 41 288 T31 53Z');
  for(const [width,color] of [[30,'#fbefd830'],[15,'#f7edcd78'],[5,'#f9e1a9'],[2,ink]] as const) {
    c.strokeStyle=color;c.lineWidth=width;c.stroke(shore);
  }
  c.fillStyle=winter?'#cbd5c7':'#aeb782';c.fill(shore,'evenodd');
  c.save();c.clip(shore,'evenodd');
  for(let i=0;i<1700;i++){
    const x=random()*1000,y=random()*580,s=6+random()*19;
    c.fillStyle=(winter?['#567470','#406262','#edf0d9']:['#5b794e','#d29243','#335c4b','#9b572c'])[i%(winter?3:4)];
    c.beginPath();c.moveTo(x,y-s);
    for(const side of [1,-1]){
      for(let j=0;j<4;j++){
        const k=side===1?j:3-j;
        const dx=side*s*(.12+k*.05),dy=y-s*(.65-k*.21);
        if(side<0)c.lineTo(x+dx,dy);
        c.lineTo(x+dx*.47,dy-1);
        if(side>0)c.lineTo(x+dx,dy);
      }
    }
    c.fill();
  }
  c.restore();
  if(winter){
    c.fillStyle='#e0f1eb';c.strokeStyle='#597984';c.lineWidth=2;
    c.beginPath();c.ellipse(ice.x,ice.y,ice.rx,ice.ry,0,0,Math.PI*2);c.fill();c.stroke();
    c.stroke(new Path2D('M572 266l27 29 20 -3 5 43 M721 254l-25 23 10 22 -27 16'));
  }
  c.textAlign='center';c.lineWidth=4;
  const widths=[172,194,199,213];
  islands.forEach(({x,y,rx},i)=>{
    const img=plates[i];
    const w=widths[i],h=w*img.naturalHeight/img.naturalWidth;
    c.strokeStyle='#f8f3deba';c.lineWidth=1.7;
    for(const gap of [0,8]) {
      c.beginPath();c.ellipse(x,y,rx+gap,25+gap,0,0,Math.PI*2);c.stroke();
    }
    c.drawImage(img,x-w/2,y-h+32,w,h);
  });
  function label(name:string,x:number,y:number,size=24){
    c.font='italic '+size+'px "IM Fell English"';
    c.strokeStyle='#e9f0d992';c.lineWidth=4;
    c.strokeText(name,x,y);c.fillStyle=ink;c.fillText(name,x,y);
  }
  label('South Arm',214,164,38);
  label('Put-in',118,513);
  label('Birch Island',384,331);
  label('Lantern Camp',712,185);
  label('Heron Marsh',750,502);
  if(winter)label('Ice',656,296);
  c.save();c.translate(98,127);
  for(let i=0;i<8;i++){
    c.rotate(Math.PI/4);
    c.fillStyle=i%2?ink:'#f5e6bd';
    c.strokeStyle=ink;c.lineWidth=1;
    const needle=new Path2D('M0 0 L-5 -5 L0 '+(i%2?-31:-19)+' L5 -5Z');
    c.fill(needle);c.stroke(needle);
  }
  c.restore();label('N',98,89,20);
}

function updateStory(){
  const [title,story,action]=stories[boat.season][boat.leg];
  byId('title').textContent=title;
  byId('story').textContent=story;
  byId('goal').textContent=action+'  →';
  for(const id of ['autumn','winter'])byId(id).setAttribute('aria-pressed',String(boat.season===id));
}
function reset(season:Season){
  boat=launch(season);
  trail.length=0;
  keys.clear();
  drawChart();
  updateStory();
}
function paintCanoe(){
  ctx.save();ctx.translate(boat.x,boat.y);ctx.rotate(boat.angle);
  ctx.lineJoin='round';ctx.lineCap='round';
  function shape(path:string,color:string,line=1.3){
    const p=new Path2D(path);
    ctx.fillStyle=color;ctx.fill(p);ctx.strokeStyle=ink;ctx.lineWidth=line;ctx.stroke(p);
  }
  const pulse=Math.sin(boat.elapsed*7)*Math.min(1,Math.abs(boat.speed)/40);
  ctx.shadowColor='#17393877';ctx.shadowOffsetY=6;ctx.shadowBlur=4;
  shape('M-28 0Q-4 -17 29 0Q-4 17 -28 0Z','#b23b21',2);
  ctx.shadowColor='transparent';
  shape('M-21 0Q-4 -12 21 0Q-4 12 -21 0Z','#edbd79');
  shape('M7 -5V5M-13 -4V4',ink,2);
  ctx.save();ctx.translate(0,1);ctx.rotate(pulse*.58);
  shape('M1 -5H3V12Q6 13 5 23H-1Q-2 13 1 12Z','#dc9c49');
  ctx.restore();
  shape('M-6 -7L2 -6L3 6L-6 7Z','#ad361d');
  ctx.fillStyle=ink;ctx.beginPath();ctx.arc(-3,0,4.6,0,7);ctx.fill();
  ctx.restore();
}
function render(time:number){
  const t=reduced.matches?0:time;
  ctx.drawImage(chart,0,0,1000,550);
  const duration=boat.season==='autumn'?48:34;
  const left=Math.max(0,duration-boat.elapsed);
  ctx.fillStyle='rgba(60,48,99,'+(.37*(1-left/duration))+')';ctx.fillRect(0,0,1000,550);
  ctx.strokeStyle='#f7fff3a1';ctx.lineWidth=1.6;
  for(let i=0;i<24;i++){
    const y=210+(i*47+t*22)%180,x=302+(i*103)%465;
    if(islands.some(p=>range({x,y},p)<p.rx)||boat.season==='winter'&&range({x,y},ice)<120)continue;
    ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+5,y+5,x+15,y);ctx.stroke();
  }
  const dest=boat.route[boat.leg];
  if(dest){
    ctx.strokeStyle='#713526bc';ctx.lineWidth=2;ctx.setLineDash([4,8]);
    ctx.beginPath();ctx.moveTo(boat.x,boat.y);
    if(boat.season==='winter'&&boat.leg===1&&boat.y>338)ctx.lineTo(804,368);
    ctx.lineTo(dest.x,dest.y);ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(dest.x,dest.y,19+3*Math.sin(t*3),0,7);
    ctx.strokeStyle=paper;ctx.lineWidth=3;ctx.stroke();
    ctx.beginPath();ctx.arc(dest.x,dest.y,12,0,7);ctx.fillStyle='#a23a20';ctx.fill();
    ctx.textAlign='center';ctx.fillStyle=paper;ctx.font='bold 18px Kalam';
    ctx.fillText(String(boat.leg+1),dest.x,dest.y+6);
  }
  if(boat.target&&boat.target!==dest) {
    ctx.strokeStyle=paper;ctx.beginPath();ctx.arc(boat.target.x,boat.target.y,7,0,7);ctx.stroke();
  }
  if(!reduced.matches){
    trail.forEach(({x,y},i)=>{
      ctx.strokeStyle='rgba(255,255,235,'+(i/trail.length)*.67+')';
      ctx.lineWidth=1.6;ctx.beginPath();ctx.ellipse(x,y,23-i*.65,13-i*.35,0,.1,2.95);ctx.stroke();
    });
  }
  paintCanoe();
  const breeze=wind(boat);
  const text=dest ? (breeze ? '↓  Southward drift' : 'Sheltered water') : 'Landed at Lantern Camp';
  if(byId('wind').textContent!==text)byId('wind').textContent=text;
  const light=left ? Math.ceil(left)+'s until dusk' : 'After dusk';
  if(byId('light').textContent!==light)byId('light').textContent=light;
}

let last=0,lastWake=0,lastPaint=0;
function frame(ms:number){
  const step=Math.min(.08,(ms-last)/1000);last=ms;
  const leg=boat.leg;
  const held=(key:string,arrow:string)=>Number(keys.has(key)||keys.has(arrow));
  const drive=held('w','ArrowUp')-held('s','ArrowDown');
  const turn=held('d','ArrowRight')-held('a','ArrowLeft');
  if(!document.hidden && !document.documentElement.hasAttribute('data-tour-hold')){
    for(let i=0;i<4;i++)paddle(boat,step/4,drive,turn);
    if(boat.leg!==leg)updateStory();
    if(ms-lastWake>70){
      if(Math.abs(boat.speed)>8)trail.push({x:boat.x-22*Math.cos(boat.angle),y:boat.y-22*Math.sin(boat.angle)});
      if(trail.length>25 || Math.abs(boat.speed)<=8)trail.shift();
      lastWake=ms;
    }
    // Keep the chart quiet while it waits for a paddler in a background canvas.
    const active=boat.moving || boat.target || keys.size || trail.length;
    if(active || ms-lastPaint>=100){
      render(ms/1000);
      lastPaint=ms;
    }
  }
  requestAnimationFrame(frame);
}

async function start(){
  await Promise.all([...plates.map(img=>img.decode()),document.fonts.load('italic 24px "IM Fell English"'),document.fonts.load('bold 18px Kalam')]);
  reset('autumn');
  byId('autumn').onclick=()=>reset('autumn');
  byId('winter').onclick=()=>reset('winter');
  byId('reset').onclick=()=>reset(boat.season);
  byId('goal').onclick=()=>{
    if(!boat.route[boat.leg]) reset(boat.season==='autumn'?'winter':'autumn');
    else boat.target=boat.route[boat.leg];
  };
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect();
    const pt={x:1000*(e.clientX-rect.left)/rect.width,y:550*(e.clientY-rect.top)/rect.height};
    const goal=boat.route[boat.leg];
    if(!goal)return;
    const shore=goal===birch?islands[1]:goal===marsh?islands[3]:islands[2];
    boat.target=range(pt,shore)<shore.rx||range(pt,goal)<35?goal:pt;
  };
  window.addEventListener('keydown',e=>{
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&['a','d','w','s','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
      keys.add(k);e.preventDefault();
    }
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
  window.addEventListener('blur',()=>keys.clear());
  requestAnimationFrame(frame);
}
void start();
