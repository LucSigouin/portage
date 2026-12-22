import type { App } from '../../../client/app.ts';
import type { FrameLoop } from '../../../client/loop.ts';
import { scenes, showGame } from './scenes.ts';

type GameWindow = Window & { portage?: {app:App; loop:FrameLoop} };
const el = (id:string) => document.getElementById(id)!;
const game = el('game') as HTMLIFrameElement;
const picker = el('chapters') as HTMLSelectElement;
const art = el('print');
const stage = game.parentElement!;
const play = el('play');
const explore = el('try');
const tracks = scenes.map(([id,title],i)=>{
  picker.add(new Option((i+1)+' · '+title,id));
  const track = document.createElement('button');
  track.title = title;
  track.setAttribute('aria-label',title);
  track.onclick = ()=>jump(i);
  el('tracks').append(track);
  return track;
});

const pad = (i:number)=>String(i).padStart(2,'0');
const handle = ()=>(game.contentWindow as GameWindow).portage;
let index = Math.max(0,scenes.findIndex(([id])=>id===location.hash.slice(1)));
let running = true;
let interactive = false;
let elapsed = 0, last = 0;
let waiting = true;
let tick: ((seconds:number)=>void) | undefined;

function fit() {
  // The game uses desktop controls. Fit its full HUD inside narrow canvas nodes.
  const w = stage.clientWidth, h = stage.clientHeight;
  const reading = ['repair','builder','paint','journal','guide','steer'].includes(scenes[index][0]);
  const scale = Math.min(1,w/970,h/535);
  const height = reading && w<h ? Math.min(h,w*.92) : h;
  game.style.top = (h-height)/2+'px';
  game.style.width = w/scale+'px';
  game.style.height = height/scale+'px';
  game.style.transform = 'scale('+scale+')';
}
new ResizeObserver(fit).observe(stage);
fit();

function transport() {
  const playing = running && !interactive;
  document.body.classList.toggle('stopped',!playing);
  const action = playing ? 'Pause tour' : 'Resume tour';
  play.setAttribute('aria-label',action);
  play.title = action+' (Space)';
  explore.textContent = interactive ? 'Back to tour' : 'Explore';
  explore.title = interactive ? 'Replay this scene and resume the tour' : 'Take control of the current scene';
  const live = !waiting && !document.hidden && (running || interactive);
  game.inert = !interactive;
  game.tabIndex = interactive ? 0 : -1;
  const portage = handle();
  if (portage && !game.contentDocument?.getElementById('loading')) {
    if (live) portage.loop.start();
    else portage.loop.stop();
  }
}

function jump(n:number) {
  index = (n+scenes.length)%scenes.length;
  interactive = false;
  waiting = true;
  elapsed = 0;
  tick = undefined;
  art.hidden = true;
  art.replaceChildren();
  const [id,title,note] = scenes[index];
  history.replaceState(null,'','#'+id);
  picker.value = id;
  el('title').textContent = title;
  el('count').textContent = pad(index+1)+' / '+pad(scenes.length);
  el('note').textContent = note;
  tracks.forEach((track,i)=>{
    track.style.setProperty('--progress',i < index ? '100%' : '0%');
    if (i===index) track.setAttribute('aria-current','step');
    else track.removeAttribute('aria-current');
  });
  fit();
  el('loading').hidden = false;
  transport();
}

function ready() {
  const id = scenes[index][0];
  const portage = handle();
  if (!portage || game.contentDocument?.getElementById('loading')) return;
  tick = showGame(portage.app,game.contentDocument!,id,art);
  waiting = false;
  el('loading').hidden = true;
  transport();
}

function frame(ms:number) {
  const delta = Math.max(0,Math.min(100,ms-last))/1000;
  last = ms;
  try {
    if (waiting) ready();
    else if (running && !interactive && !document.hidden) {
      elapsed += delta;
      tick?.(elapsed);
      const portion = elapsed / scenes[index][3];
      tracks[index].style.setProperty('--progress',100*portion+'%');
      if (portion>=1) jump(index+1);
    }
  } catch (e) {
    console.error(e);
    waiting = running = false;
    el('loading').hidden = true;
    el('note').textContent = 'This scene could not open. Replay it or choose another scene.';
    transport();
  }
  requestAnimationFrame(frame);
}

function toggle() {
  if (interactive) {running=true; jump(index); return;}
  running = !running;
  transport();
}
el('prev').onclick = ()=>jump(index-1);
el('next').onclick = ()=>jump(index+1);
el('replay').onclick = ()=>{running=true; jump(index);};
play.onclick = toggle;
picker.onchange = ()=>jump(picker.selectedIndex);
explore.onclick = ()=>{
  if (interactive) {toggle(); return;}
  if (waiting) return;
  interactive = true;
  art.hidden = true;
  handle()!.app.session.input.releaseAll();
  game.contentDocument!.getElementById('interface')!.style.visibility = '';
  el('note').textContent = 'You have control. Nothing here changes your saved trips.';
  transport();
  game.focus();
};
window.addEventListener('keydown',e=>{
  if (e.target===picker || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key==='ArrowRight') jump(index+1);
  else if (e.key==='ArrowLeft') jump(index-1);
  else if (e.code==='Space' && !(e.target instanceof HTMLButtonElement)) toggle();
  else return;
  e.preventDefault();
});
document.addEventListener('visibilitychange',transport);
window.addEventListener('hashchange',()=>{
  const i=scenes.findIndex(([id])=>id===location.hash.slice(1));
  if(i>=0) jump(i);
});
game.addEventListener('load',()=>{if(!waiting) jump(index);});
jump(index);
requestAnimationFrame(frame);
