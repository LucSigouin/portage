// Regenerate the single-file comparison book against the running local Vite server.
// Run node deploy/render-collection.mjs and node deploy/render-collection.mjs . --turn
// to generate any missing plates before export. The book works offline over file://.
import { chromium } from '../e2e/node_modules/playwright/index.mjs';
import { readFileSync, writeFileSync } from 'node:fs';

const file = path => new URL('../game/'+path, import.meta.url);
const read = path => readFileSync(file(path),'utf8');
const embed = (path,type) => 'data:'+type+';base64,'+readFileSync(file(path)).toString('base64');
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const browser=await chromium.launch();
async function gather(){
  try {
    const page=await browser.newPage();
    await page.goto('http://127.0.0.1:5220/art-review.html');
    await page.waitForSelector('#studies a');
    return await page.evaluate(async()=>{
      const {entries}=await import('/src/viewer/review/book.ts');
      const {mark}=await import('/src/viewer/library/marks.ts');
      return {
        logo:document.querySelector('.brand').innerHTML,
        filters:document.querySelector('#iw-inkbleed').closest('svg').outerHTML,
        icons:Object.fromEntries(['left','right','minus','plus','reset'].map(k=>[k,mark(k)])),
        entries,
      };
    });
  } finally { await browser.close(); }
}
const {entries,logo,filters,icons}=await gather();
const groups=[
  ['Camp & canoe',a=>/^(attachment|landmark)\/(bedroll|planter|drying_rack|stump_bench|firebox|campfire|rain_catcher)$/.test(a.id)],
  ['Wildlife',a=>a.id.startsWith('animal/')],
  ['Landmarks',a=>a.id.startsWith('landmark/')],
  ['Arrival prints',a=>a.id.startsWith('map/')],
  ['Gathering spots',a=>a.id.startsWith('node/')],
  ['Trees, plants & rocks',a=>a.id.startsWith('prop/')],
  ['Island miniatures',a=>a.id.startsWith('island/')],
  ['Canoe upgrades',a=>a.id.startsWith('public/upgrades/')],
  ['Interface',a=>a.id.startsWith('interface/')],
];
const num=n=>String(n).padStart(2,'0');
const fonts=read('src/interface/fonts.css').replace(/url\('\.\/fonts\/([^']+)'\)/g,
  (_,name)=>`url('${embed('src/interface/fonts/'+name,'font/woff2')}')`);
const shared=read('src/viewer/library/library.css').split('.workspace {')[0]
  .replace(/^@import[^;]+;/,'')
  .replace('/trip/paper.png',embed('public/trip/paper.png','image/png'))
  .replace('/trip/red-canoe.jpg',embed('public/trip/red-canoe.jpg','image/jpeg'));
const css=`
:root {--mast:92px;--rail:clamp(224px,19.2vw,284px);scroll-padding-top:var(--mast)}
.brand {font-size:clamp(36px,3.15vw,48px)}
.brand svg {max-width:66px}
.lake {width:44%}
.mast h1 {font-size:clamp(23px,2.1vw,35px)}
.mast h1 small {font:17px var(--hand);color:var(--rust);margin-left:10px}
select {display:none;border:1px solid var(--line);border-radius:5px;background:var(--sheet);padding:8px;min-width:0}
.layout {display:grid;grid-template-columns:var(--rail) minmax(0,1fr)}
nav {height:calc(100dvh - var(--mast));border-right:1px solid var(--line);background:#ebdfc85e;overflow:auto;scrollbar-width:thin;position:sticky;top:var(--mast);padding:5px 12px 26px}
nav h2 {font:700 14px/1.25 var(--hand);text-transform:uppercase;letter-spacing:.08em;margin:17px 10px 5px;color:#805332;display:flex;gap:10px;align-items:center}
nav h2:after {content:'';flex:1;border-top:1px solid var(--line)}
nav a {display:flex;align-items:baseline;min-height:clamp(29px,3.3vh,40px);padding:4px 10px 3px;text-align:left;justify-content:start;border-radius:4px;gap:13px;font-size:clamp(16px,1.23vw,20px)}
nav a span {min-width:25px;font:14px/1 var(--hand);opacity:.77}
nav a:hover {background:#e4d8be}
nav [aria-current=true] {background:var(--pine);color:var(--sheet)}
main {margin:0 auto;max-width:1450px;width:100%;padding:0 var(--gap);min-width:0}
section {padding:23px 0 27px;border-bottom:1px solid #ad9d80;--zoom:1;--split:50%}
.heading {display:flex;align-items:center;gap:15px;margin-bottom:15px}
.heading h2 {font-size:clamp(30px,2.85vw,46px)}
.number {font:700 19px var(--hand);color:var(--rust);padding-top:4px}
.modes {display:flex;border-radius:5px;border:1px solid var(--line);background:var(--sheet);margin-left:auto}
.modes button {font-size:17px;padding:8px 15px}
.modes [aria-pressed=true] {color:var(--sheet);background:var(--pine);box-shadow:0 0 0 1px var(--pine);border-radius:4px}
.frame {border:1px solid #c5b89f;border-radius:7px;background:var(--sheet);overflow:hidden}
.view {position:relative;display:flex;user-select:none;touch-action:pan-y;height:clamp(300px,min(37vw,52vh),625px)}
.art {position:relative;flex:1;min-width:0;overflow:hidden}
.art:first-child {border-right:1px solid #d6cab3}
.media {position:absolute;inset:15% 4% 4%;overflow:hidden}
.media>* {width:100%;height:100%;display:block;object-fit:contain;transform:translate(var(--x,0%),var(--y,0%)) scale(var(--zoom));pointer-events:none}
.media :is(img,canvas) {filter:drop-shadow(0 7px 4px #7049211f)}
.media svg>g {filter:url("#review-ink")}
#chapters {display:block;font-size:17px;min-width:178px}
.icon .media {display:grid;place-items:center;grid-template-rows:minmax(0,1fr) 23%}
.icon .media svg {height:65%;width:60%}
.icon .media svg+svg {height:13px;width:13px;transform:none}
.icon :is(.iw-cross,.iw-trend) {fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.6;stroke:var(--iw-ink)}
.icon .iw-cross {stroke:var(--iw-ink-soft)}
.model .view,.zoomed .view {cursor:grab}
.zoomed .view {touch-action:none}
.view .label {position:absolute;top:4%;left:25%;transform:translateX(-50%) rotate(-3deg);font:700 clamp(19px,1.56vw,26px) var(--hand);color:var(--rust);pointer-events:none}
.view .after {left:75%;color:var(--pine)}
.label:after {content:'';position:absolute;left:-9%;right:-9%;bottom:3px;height:3px;background:currentColor;opacity:.43;border-radius:100%;transform:rotate(2deg)}
[data-mode=solo] :is(.before,.art:first-child) {display:none}
[data-mode=solo] .after {left:50%}
[data-mode=wipe] .art {position:absolute;inset:0;border:0;clip-path:inset(0 calc(100% - var(--split)) 0 0)}
[data-mode=wipe] .art:nth-child(2) {clip-path:inset(0 0 0 var(--split))}
.divider,input[type=range] {display:none}
[data-mode=wipe] .divider {position:absolute;display:flex;align-items:center;left:var(--split);width:2px;top:0;bottom:0;background:var(--pine)}
.divider span {display:flex;flex:none;align-items:center;justify-content:center;background:var(--pine);color:white;border-radius:50%;width:36px;height:36px;transform:translateX(-47%);font-size:14px}
[data-mode=wipe] input {display:block;position:absolute;inset:0;margin:0;opacity:0;width:100%;height:100%;cursor:ew-resize}
.view:has(input:focus-visible){outline:3px solid var(--rust);outline-offset:-3px}
.tools {border-top:1px solid #dacfb9;background:#f1e8d554;display:flex;gap:8px;align-items:center;justify-content:center;min-height:47px}
.tools button {width:37px;height:37px;border-radius:50%}
.tools button:enabled:hover {background:#e8dcc6}
.tools span,output {font:16px/1 var(--hand);color:var(--muted);padding-top:4px}
.tools i {height:19px;border-left:1px solid var(--line);margin:0 10px}
output {min-width:43px;text-align:center}
.notes {display:grid;grid-template-columns:1fr 1fr;gap:5%;padding:18px 1% 0}
.notes p {color:#423c31;line-height:1.4;font-size:clamp(17px,1.34vw,21px)}
.notes strong {display:block;color:var(--rust);font:700 19px var(--hand);margin-bottom:2px}
.notes p+p strong {color:var(--pine)}
footer {display:flex;justify-content:space-between;align-items:center;gap:12px;padding:24px 0 36px}
footer span {font:16px var(--hand);color:var(--muted)}
@media(max-width:1000px){
  :root {--mast:84px}
  .heading {gap:10px}
  .modes button {font-size:16px;padding:7px 11px}
  .heading h2 {font-size:27px}
  .mast h1 small {display:none}
}
@media(max-width:860px){
  #chapters {display:none}
  .layout {display:block}
  nav {display:none}
  select {display:block;max-width:44vw;font-size:17px}
  .mast h1 {display:none}
  .lake {width:38%}
  .view {height:43vw}
}
@media(max-width:630px){
  :root {--mast:72px;--gap:14px}
  .mast {justify-content:space-between;padding:0 var(--gap)}
  .brand {width:auto;font-size:30px;gap:6px;padding:0}
  .brand svg {width:42px}
  .brand small {font-size:15px}
  .lake {width:65%}
  .lake img {display:none}
  select {font-size:15px;max-width:54vw;padding-inline:5px}
  section {padding:17px 0 21px}
  .heading {flex-wrap:wrap;gap:10px;margin-bottom:10px}
  .heading h2 {font-size:25px}
  .number {font-size:16px}
  .modes {width:100%}
  .modes button {flex:1;white-space:nowrap;padding:7px 3px;font-size:16px}
  .view {height:51vw}
  section:not([data-mode=pair]) .view {height:76vw}
  .media {inset:19% 2% 4%}
  .view .label {font-size:17px}
  .tools {gap:1px;min-height:42px}
  .tools button {width:32px}
  .tools span,output {font-size:14px}
  .tools i {margin:0 4px}
  .notes {grid-template-columns:1fr;gap:11px;padding-top:15px}
  .notes strong {font-size:17px}
  .notes p {font-size:16px;line-height:1.32}
}
@media(max-width:365px){
  .brand svg,.tools i {display:none}
  .tools span,output {font-size:13px}
  .tools button {width:28px}
  select {max-width:59vw;font-size:14px}
}
@media print {
  :root {--mast:0px;background:white}
  nav,.mast,.tools,.modes,.divider,input,footer,body:after {display:none!important}
  .layout {display:block}
  section {break-inside:avoid;break-after:page}
  .view {height:47vw!important}
  .art {position:relative!important;clip-path:none!important;display:block!important}
  .label.before {display:block!important}
  .view .after {left:75%}
  .media>* {transform:none}
}
`;

function button(icon,label){
  return `<button data-action="${icon}" aria-label="${label}" title="${label}">${icons[icon]}</button>`;
}
function kind(id){
  if(id.startsWith('interface/'))return 'icon';
  if(id.startsWith('map/'))return 'print';
  if(id.startsWith('island/')||id.startsWith('public/'))return 'still';
  return 'model';
}
function steps(id){
  return /^(node|prop)\//.test(id)||['animal/otterSlide','animal/mooseTracks'].includes(id)?8:16;
}
function media(entry,side){
  const {id}=entry;
  if(entry.svg){
    const art=side==='before'?entry.svg:entry.after;
    return kind(id)==='icon'?art+art:art;
  }
  const stem=id.startsWith('public/')?id.split('/').pop().replace('.webp',''):id.replace('/','-');
  const extra='../scratch/art-pass/extra/'+stem+'-'+side;
  if(kind(id)==='still'){
    const path=side==='after'?extra+'.webp':id.startsWith('public/')?id:'src/viewer/library/thumbs/'+stem+'.webp';
    return `<img draggable="false" alt="" src="${embed(path,'image/webp')}">`;
  }
  const base=steps(id)===8?extra:'src/viewer/review/plates/'+id.split('/')[1]+'-'+side;
  return `<img draggable="false" alt="" src="${embed(base+'.webp','image/webp')}" data-turn="${embed(base+'-turn.webp','image/webp')}"><canvas hidden></canvas>`;
}
function section(entry,no){
  const name=escape(entry.name),type=kind(entry.id),flat=type!=='model';
  const art=side=>`<div class="art"><div class="media" role="img" aria-label="${name} ${side}">${media(entry,side)}</div></div>`;
  return `<section id="${entry.id}" class="${type}" data-steps="${steps(entry.id)}" aria-labelledby="name-${no}" data-mode="pair">
    <div class="heading"><span class="number">${no}</span><h2 id="name-${no}">${name}</h2>
      <div class="modes" role="group" aria-label="${name} comparison">
        <button data-display="pair" aria-pressed="true">Side by side</button>
        <button data-display="wipe" aria-pressed="false">Wipe</button>
        <button data-display="solo" aria-pressed="false">After only</button>
      </div>
    </div>
    <div class="frame">
      <div class="view">
        ${art('before')}${art('after')}
        <span class="label before">Before</span><span class="label after">After</span>
        <div class="divider"><span>${icons.left}${icons.right}</span></div>
        <input type="range" value="50" aria-label="Amount of original visible">
      </div>
      <div class="tools">
        ${flat?'':button('left','Turn left')}<span>${flat?'Zoom for detail':'Drag to turn both'}</span>${flat?'':button('right','Turn right')}
        <i></i>${button('minus','Zoom out')}<output>100%</output>${button('plus','Zoom in')}${button('reset','Reset view')}
      </div>
    </div>
    <div class="notes"><p><strong>What needs work</strong>${escape(entry.issue)}</p>
      <p><strong>${escape(entry.label||'Proposed redraw')}</strong>${escape(entry.change)}</p></div>
  </section>`;
}

// This function is embedded verbatim. The stills and chapter links also work with scripting off.
function activate(){
  const sections=Array.from(document.querySelectorAll('section'));
  const nav=document.querySelector('nav'),links=nav.querySelectorAll('a');
  const picker=document.querySelector('#picker'),chapters=document.querySelector('#chapters');
  chapters.onchange=()=>{
    if(chapters.value)location.hash=chapters.value;
    chapters.selectedIndex=0;
  };
  picker.onchange=()=>{location.hash=picker.value;};
  let current=-1,queued=false;
  function track(){
    queued=false;
    const target=document.querySelector('header').offsetHeight+Math.min(180,innerHeight*.26);
    let i=sections.findLastIndex(s=>s.getBoundingClientRect().top<=target);
    if(innerHeight+scrollY>=document.documentElement.scrollHeight-2)i=sections.length-1;
    i=Math.max(0,i);
    if(current===i)return;
    current=i;
    picker.selectedIndex=i;
    links.forEach((link,j)=>link.setAttribute('aria-current',String(i===j)));
    const a=links[i];
    if(a.offsetTop<nav.scrollTop||a.offsetTop+a.offsetHeight>nav.scrollTop+nav.clientHeight)
      nav.scrollTop=a.offsetTop-nav.clientHeight*.43;
  }
  function schedule(){
    if(!queued)requestAnimationFrame(track);
    queued=true;
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  document.fonts.ready.then(track);
  for(const section of sections){
    const view=section.querySelector('.view'),slider=view.querySelector('input');
    const stills=Array.from(view.querySelectorAll('img[data-turn]'));
    const modes=section.querySelectorAll('[data-display]');
    const model=stills.length>0,steps=Number(section.dataset.steps);
    let angle=0,zoom=1,x=0,y=0,drag,turns;
    const mode=()=>section.dataset.mode;
    const pan=()=>{
      section.style.setProperty('--x',x*100+'%');
      section.style.setProperty('--y',y*100+'%');
    };
    const paint=()=>{
      if(angle&&!turns){
        turns=stills.map(img=>{
          const atlas=new Image();
          atlas.onload=paint;
          atlas.src=img.dataset.turn;
          return atlas;
        });
      }
      if(angle&&turns.some(atlas=>!atlas.naturalWidth))return;
      stills.forEach((img,i)=>{
        const canvas=img.nextElementSibling;
        img.hidden=!!angle;
        canvas.hidden=!angle;
        if(!angle)return;
        const atlas=turns[i],w=atlas.naturalWidth/4,h=atlas.naturalHeight/(steps/4);
        canvas.width=w;
        canvas.height=h;
        canvas.getContext('2d').drawImage(atlas,angle%4*w,Math.floor(angle/4)*h,w,h,0,0,w,h);
      });
    };
    function refresh(){
      section.style.setProperty('--zoom',zoom);
      section.classList.toggle('zoomed',zoom>1);
      section.querySelector('output').textContent=Math.round(100*zoom)+'%';
      section.querySelector('[data-action=minus]').disabled=zoom<=1;
      section.querySelector('[data-action=plus]').disabled=zoom>=2.5;
      const hint=model?(mode()==='solo'?'Drag to turn':'Drag to turn both'):'Zoom for detail';
      section.querySelector('.tools span').textContent=mode()==='wipe'?'Slide to compare':zoom>1?'Drag to pan':hint;
      x=y=0;
      pan();
      paint();
    }
    modes.forEach(button=>button.onclick=()=>{
      section.dataset.mode=button.dataset.display;
      modes.forEach(b=>b.setAttribute('aria-pressed',String(button===b)));
      refresh();
    });
    slider.oninput=()=>section.style.setProperty('--split',slider.value+'%');
    section.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>{
      switch(button.dataset.action){
        case 'left':angle=(angle+steps-1)%steps;break;
        case 'right':angle=(angle+1)%steps;break;
        case 'plus':zoom+=.25;break;
        case 'minus':zoom-=.25;break;
        case 'reset':zoom=1;angle=0;slider.value='50';slider.oninput();break;
      }
      refresh();
    });
    view.onpointerdown=e=>{
      if(e.button!==0||drag||mode()==='wipe'||(!model&&zoom===1))return;
      drag={id:e.pointerId,sx:e.clientX,sy:e.clientY,x,y,angle};
      view.setPointerCapture(e.pointerId);
    };
    view.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.sx,dy=e.clientY-drag.sy;
      if(zoom>1){
        const box=view.querySelector('.art:nth-child(2) .media'),limit=(zoom-1)*.5;
        x=Math.min(limit,Math.max(-limit,drag.x+dx/box.clientWidth));
        y=Math.min(limit,Math.max(-limit,drag.y+dy/box.clientHeight));
        pan();
      }else{
        const next=(steps+drag.angle-Math.round(dx/29)%steps)%steps;
        if(next!==angle){angle=next;paint();}
      }
    };
    view.onlostpointercapture=()=>{drag=undefined;};
    refresh();
  }
}

let nav='',options='',content='',chapters='';
const done=new Set();
for(const [title,test] of groups){
  nav+='<h2>'+escape(title)+'</h2>';
  options+='<optgroup label="'+escape(title)+'">';
  const chapter=entries.filter(e=>test(e)&&!done.has(e.id));
  chapters+=`<option value="${chapter[0].id}">${escape(title)} · ${chapter.length}</option>`;
  for(const e of chapter){
    done.add(e.id);
    const no=num(done.size);
    nav+=`<a href="#${e.id}"><span>${no}</span>${escape(e.name)}</a>`;
    options+=`<option value="${e.id}">${no} · ${escape(e.name)}</option>`;
    content+=section(e,no);
  }
  options+='</optgroup>';
}
if(done.size!==entries.length)throw Error('An entry is missing from the comparison book');
const page=`<!doctype html>
<html lang="en-CA">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Portage · All ${done.size} before &amp; afters</title>
<link rel="icon" href="${embed('public/favicon.svg','image/svg+xml')}">
<style>${fonts}${shared}${css}</style>
</head>
<body id="top">
${filters}
<header class="mast">
<a class="brand" href="#top" aria-label="Back to top">${logo}</a>
<h1>Before &amp; after <small>${done.size} comparisons</small></h1>
<select id="chapters" aria-label="Jump to section"><option value="">Jump to section</option>${chapters}</select>
<select id="picker" aria-label="Jump to a comparison">${options}</select>
<div class="lake" aria-hidden="true"><img src="${embed('public/trip/loon.svg','image/svg+xml')}" alt=""></div>
</header>
<div class="layout">
<nav aria-label="All comparisons">${nav}</nav>
<main>${content}<footer><span>Concepts only · Game art unchanged</span><a href="#top">Back to top ↑</a></footer></main>
</div>
<script>(${activate})();</script>
</body>
</html>`;
writeFileSync(file('art-comparisons.html'),page);
console.log('Saved',done.size,'comparisons in',file('art-comparisons.html').pathname);

