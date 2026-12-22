import { FILTER_DEFINITIONS } from '../../interface/icons.ts';
import { groups, matching, normalize, ordered, byId } from '../library/assets.ts';
import { mark, type Mark } from '../library/marks.ts';
import { get, el, picture } from '../library/ui.ts';
import { studies, statuses, review } from './notes.ts';
import { second } from './second.ts';
import { redrawPrint } from './prints.ts';
import reviewedIds from './reviewed.json';

document.body.insertAdjacentHTML('beforeend', FILTER_DEFINITIONS);
// At display scale the default print grain obscures detail. Lighten the grain of
// both enlarged prints equally, keeping the game's displacement and source art.
const bleed=document.getElementById('iw-inkbleed')!;
const enlarged=bleed.cloneNode(true) as SVGFilterElement;
enlarged.id='review-ink';
enlarged.querySelector('feColorMatrix')!.setAttribute('values',
  '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.74 1.28');
bleed.after(enlarged);
document.querySelectorAll<HTMLElement>('[data-mark]').forEach(node=>{node.innerHTML=mark(node.dataset.mark as Mark);});
const library=(id:string)=>'./library.html?asset='+encodeURIComponent(id);
const plates=import.meta.glob<string>('./plates/*.webp',{eager:true,query:'?url&no-inline',import:'default'});
const src=(id:string,side:string,spin=false)=>plates['./plates/'+id.split('/')[1]+'-'+side+(spin?'-turn':'')+'.webp'];
const select=get<HTMLSelectElement>('pick');
// Keep the first ten deep links intact. On narrow screens a single grouped menu
// replaces the rail, including its set switcher.
const sets=[get('new-set'),get('first-set')];
const starts=[0,second.length,studies.length];
const setOf=(i:number)=>i<second.length?0:1;
sets.forEach((b,i)=>b.onclick=()=>{location.hash=studies[starts[i]][0];});
let menu:HTMLOptGroupElement;
const links=studies.map(([id],i)=>{
  if(i===0||i===second.length||id.startsWith('map/')&&!studies[i-1][0].startsWith('map/')){
    const title=i===0?'3D landmarks':i===second.length?'First ten':'Arrival prints';
    const heading=el('h2','',title);
    heading.dataset.set=String(setOf(i));
    get('studies').append(heading);
    menu=el('optgroup');
    menu.label=title;
    select.append(menu);
  }
  const name=byId.get(id)!.name;
  const link=el('a');
  link.href='#'+id;
  link.dataset.set=String(setOf(i));
  if(id.startsWith('map/')) link.innerHTML=redrawPrint(id);
  else {
    const image=el('img');
    image.src=src(id,'after');
    image.alt='';
    link.append(image);
  }
  link.append(el('span','',name));
  get('studies').append(link);
  menu.append(new Option(name,String(i)));
  return link;
});
const view=get('view'), wipe=get<HTMLInputElement>('wipe');
const surfaces=['before','after'].map(side=>get<HTMLCanvasElement>(side));
const prints=surfaces.map(canvas=>{
  const box=el('div','print');
  box.setAttribute('role','img');
  canvas.after(box);
  return box;
});
const flat=()=>view.classList.contains('flat');
let current=-1, step=0, scale=1, x=0, y=0;
let stills:HTMLImageElement[]=[], turns:HTMLImageElement[]=[];
const mode=()=>view.dataset.mode!;
function paint(){
  if(flat()){
    for(const box of prints){
      const svg=box.firstElementChild as SVGElement|null;
      if(svg)svg.style.transform='translate('+x*100+'%,'+y*100+'%) scale('+scale+')';
    }
    return;
  }
  const frames=step?turns:stills;
  if(frames.length!==2||frames.some(f=>!f.naturalWidth))return;
  surfaces.forEach((c,i)=>{
    const frame=frames[i], n=step?4:1;
    const w=frame.naturalWidth/n, h=frame.naturalHeight/n;
    const ratio=Math.min(devicePixelRatio,2);
    c.width=Math.round(c.clientWidth*ratio);
    c.height=Math.round(c.clientHeight*ratio);
    const fit=Math.min(c.width/w,c.height/h)*scale;
    const ctx=c.getContext('2d')!;
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(frame,step%4*w,Math.floor(step/4)*h,w,h,
      (c.width-w*fit)/2+x*c.width,(c.height-h*fit)/2+y*c.height,w*fit,h*fit);
  });
}
function refresh(){
  get('zoom').textContent=Math.round(scale*100)+'%';
  get<HTMLButtonElement>('smaller').disabled=scale===1;
  get<HTMLButtonElement>('larger').disabled=scale===2.5;
  const hint=flat()?'Zoom for detail':mode()==='pair'?'Drag to turn both':'Drag to turn';
  get('guide').textContent=mode()==='wipe'?'Slide to compare':scale>1?'Drag to pan':hint;
  view.classList.toggle('zoomed',scale>1);
  view.style.setProperty('--split',wipe.value+'%');
  paint();
}
function reset(){
  wipe.value='50';
  scale=1;
  step=x=y=0;
  refresh();
}
function show(i:number){
  const [id,problem,fix]=studies[i];
  const name=byId.get(id)!.name;
  const set=setOf(i), changed=current<0||set!==setOf(current);
  current=i;
  sets.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===set)));
  get('studies').querySelectorAll<HTMLElement>('[data-set]').forEach(node=>node.hidden=node.dataset.set!==String(set));
  select.selectedIndex=i;
  links.forEach((link,j)=>link.setAttribute('aria-current',String(i===j)));
  const rail=links[i].closest('aside')!;
  if(changed)rail.scrollTop=0;
  const rect=links[i].getBoundingClientRect();
  if(rect.top<rail.querySelector('.sets')!.getBoundingClientRect().bottom||rect.bottom>rail.getBoundingClientRect().bottom){
    rail.scrollTop=links[i].offsetTop-rail.clientHeight/2;
  }
  get('name').textContent=name;
  get('page').textContent=(i+1-starts[set])+' / '+(starts[set+1]-starts[set]);
  get('issue').textContent=problem;
  get('change').textContent=fix;
  get<HTMLAnchorElement>('source').href=library(id);
  const original=byId.get(id)!.svg;
  view.classList.toggle('flat',!!original);
  get('turn-left').hidden=get('turn-right').hidden=!!original;
  prints.forEach(box=>box.replaceChildren());
  if(original){
    prints[0].innerHTML=original;
    prints[1].innerHTML=redrawPrint(id);
    prints[0].setAttribute('aria-label',name+' before. '+problem);
    prints[1].setAttribute('aria-label',name+' after. '+fix);
    stills=turns=[];
    reset();
    return;
  }
  for(const canvas of surfaces){
    canvas.setAttribute('aria-label',name+' '+canvas.id+'. '+(canvas.id==='before'?problem:fix));
    canvas.getContext('2d')!.clearRect(0,0,canvas.width,canvas.height);
  }
  const load=(spin:boolean)=>surfaces.map(c=>{
    const image=new Image();
    image.onload=paint;
    image.src=src(id,c.id,spin);
    return image;
  });
  stills=load(false);
  turns=load(true);
  reset();
}
const move=(d:number)=>{
  const set=setOf(current),start=starts[set],n=starts[set+1]-start;
  location.hash=studies[start+(current-start+d+n)%n][0];
};
select.onchange=()=>{location.hash=studies[select.selectedIndex][0];};
get('previous').onclick=()=>move(-1);
get('following').onclick=()=>move(1);
const changeMode=(mode:string)=>{
  view.dataset.mode=mode;
  document.querySelectorAll<HTMLButtonElement>('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  x=y=0;
  refresh();
};
document.querySelectorAll<HTMLButtonElement>('button[data-mode]').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode!));
new ResizeObserver(paint).observe(view);
wipe.oninput=()=>view.style.setProperty('--split',wipe.value+'%');
function turn(delta:number){
  step=(step+delta+16)%16;
  refresh();
}
function zoom(delta:number){
  scale=Math.min(2.5,Math.max(1,scale+delta));
  if(scale===1)x=y=0;
  refresh();
}
get('turn-left').onclick=()=>turn(-1);
get('turn-right').onclick=()=>turn(1);
get('smaller').onclick=()=>zoom(-.25);
get('larger').onclick=()=>zoom(.25);
get('home').onclick=reset;
let drag:{id:number;left:number;top:number;angle:number;x:number;y:number}|undefined;
view.onpointerdown=e=>{
  if(mode()==='wipe'||(flat()&&scale===1)||e.button!==0||drag)return;
  view.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,left:e.clientX,top:e.clientY,angle:step,x,y};
};
view.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.left,dy=e.clientY-drag.top;
  if(scale>1){
    const c=flat()?prints[1]:surfaces[1],limit=(scale-1)/2;
    x=Math.max(-limit,Math.min(limit,drag.x+dx/c.clientWidth));
    y=Math.max(-limit,Math.min(limit,drag.y+dy/c.clientHeight));
  }else{
    const next=(drag.angle-Math.round(dx/29)%16+16)%16;
    if(step===next)return;
    step=next;
  }
  paint();
};
view.onlostpointercapture=()=>{drag=undefined;};
view.ondblclick=()=>{if(mode()!=='wipe')zoom(scale===1?.75:-1.5);};

// A snapshot protects new library entries from inheriting a verdict automatically.
const reviewed=new Set(reviewedIds);
const records=ordered.filter(a=>reviewed.has(a.id)).map(a=>{
  const [status,note]=review(a);
  return {a,status,note};
}).sort((a,b)=>statuses.indexOf(a.status)-statuses.indexOf(b.status));
const status=get<HTMLSelectElement>('verdict'),group=get<HTMLSelectElement>('group'),query=get<HTMLInputElement>('query');
const count=(key:string)=>records.filter(r=>r.status===key).length;
get('total').textContent=String(records.length);
get('scope').textContent='I checked the visuals for silhouette, material and detail at library size, sampling six frames per video. Audio got a signal check only. “Listen” flags cues to try in the game. “Preview” flags how the library shows the asset.';
status.add(new Option('All findings ('+records.length+')',''));
for(const key of statuses)status.add(new Option(key+' ('+count(key)+')',key));
for(const [key,label] of Object.entries(groups))group.add(new Option(label,key));
function filter(){
  const match=matching(query.value), term=normalize(query.value);
  const list=records.filter(({a,status:s,note})=>(!status.value||s===status.value)&&(!group.value||a.group===group.value)
    &&(match(a)||normalize(note).includes(term)));
  get('matches').textContent=list.length+' of '+records.length;
  get('clear').hidden=!query.value;
  get('reset-log').hidden=!!list.length;
  const rows=get('rows');
  rows.replaceChildren(...list.map(({a,status:s,note})=>{
    const row=el('a','entry');
    row.href=s==='Redraw'?'#'+a.id:library(a.id);
    const title=el('span','entry-name',a.name);
    title.append(el('small','',groups[a.group]+' · '+a.kind));
    const arrow=el('span');
    arrow.innerHTML=mark('right');
    row.append(picture(a),title,el('span','verdict v'+statuses.indexOf(s),s),el('span','finding',note),arrow);
    return row;
  }));
  if(!list.length)rows.append(el('p','','No assets match these filters.'));
}
query.oninput=filter;
status.onchange=group.onchange=filter;
get('clear').onclick=()=>{query.value='';filter();query.focus();};
get('reset-log').onclick=()=>{query.value=group.value=status.value='';filter();};
function route(){
  const hash=location.hash.slice(1),log=hash==='review';
  get('compare').hidden=log;
  get('log').hidden=!log;
  get('compare-tab').setAttribute('aria-current',String(!log));
  get('log-tab').setAttribute('aria-current',String(log));
  if(log)filter();
  else{
    const i=studies.findIndex(([id])=>id===hash);
    show(i<0?Math.max(0,current):i);
    get<HTMLAnchorElement>('compare-tab').href='#'+studies[current][0];
  }
  window.scrollTo(0,0);
}
window.onhashchange=route;
window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
  if(!get('log').hidden){
    if(e.key==='/'){e.preventDefault();query.focus();}
    return;
  }
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();
    move(e.key==='ArrowLeft'?-1:1);
  }
};
route();
