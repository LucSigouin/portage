import { castMetres, HOOK_WINDOW, onTarget, pulling, SWEET } from '../sim/fishing.ts';
import type { Fishing } from '../sim/fishing.ts';
import type { Session } from '../client/session.ts';
import { catchDrawing, illustrations } from './illustrations.ts';
import './fishing.css';

function prompt(f: Fishing): [string, string] {
  switch (f.phase) {
    case 'ready': return ['Hold to cast', 'Release in the green to reach the ripples'];
    case 'power': return [onTarget(f) ? 'Release now!' : 'Release to cast', 'Cast distance'];
    case 'cast': return ['Line away', ''];
    case 'wait': return ['Watch the float', 'Wait for it to go under'];
    case 'bite': return ['Hook it!', 'Press now'];
    case 'fight': return [pulling(f) || f.tension > .75 ? 'Let go!' : 'Hold to reel', 'Line tension'];
    case 'missed': return ['It got away', 'Try again'];
    case 'snapped': return ['Line snapped', 'Try again. Release when the fish pulls.'];
    case 'full': return ['Cargo full', 'Fish released. Make room before you cast.'];
    case 'gone': return ['Spot unavailable', 'Return to shore'];
    case 'caught': return [f.species + '  ·  ' + f.weight.toFixed(1) + ' kg', f.bank ? 'Three fish landed  ·  Return to shore' : 'One fish in cargo  ·  Fish again'];
  }
}

export function mountFishing(session: Session, hud: HTMLElement, preview: boolean) {
  const root = document.createElement('section');
  root.id = 'fishing';
  root.hidden = true;
  root.innerHTML = `
    <div class="rod-mode">${illustrations.fishing_rod}<span></span></div>
    <button class="rod-leave"><kbd>Esc</kbd> Put rod away</button>
    <aside></aside>
    <div class="rod-prompt">
      <div class="rod-title" aria-live="polite"><kbd>Space</kbd><strong></strong></div>
      <div class="rod-caption"><span></span><b></b></div>
      <div class="rod-track"><div></div><i></i></div>
    </div>`;
  hud.after(root);
  const el = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const mode = el('.rod-mode span'), title = el('strong'), key = el('.rod-title kbd');
  const subtitle = el('.rod-caption span'), label = el('b'), track = el('.rod-track');
  const leave = el('button'), band = el('.rod-track div');
  band.style.left = SWEET[0] * 100 + '%';
  band.style.width = (SWEET[1]-SWEET[0]) * 100 + '%';
  if (preview) {
    const next = document.createElement('a');
    const url = new URL(location.href);
    const afloat = url.searchParams.get('shot') === 'fishing';
    url.searchParams.set('shot', afloat ? 'bank' : 'fishing');
    next.href = url.toString();
    next.textContent = afloat ? 'Try shore' : 'Try canoe';
    el('.rod-mode').append(next);
  }
  let pointer: number | undefined;
  leave.onclick = () => session.keyDown('Escape');
  root.onpointerdown = e => {
    if ((e.target as Element).closest('button, a') || e.button !== 0 || pointer !== undefined) return;
    e.preventDefault();
    pointer = e.pointerId;
    root.setPointerCapture(pointer);
    session.keyDown('Space');
  };
  root.onlostpointercapture = e => {
    if (e.pointerId !== pointer) return;
    pointer = undefined;
    session.keyUp('Space');
  };
  const write = (field: HTMLElement, value: string) => {
    if (field.textContent !== value) field.textContent = value;
  };
  return () => {
    const f = session.fishing;
    if (root.hidden === !!f) {
      root.hidden = !f;
      hud.inert = !!f;
      hud.style.visibility = f ? 'hidden' : '';
    }
    if (!f) return;
    const [heading, note] = prompt(f);
    const { phase } = f;
    const inFlight = phase === 'cast' || phase === 'wait';
    const fight = phase === 'fight', power = phase === 'power', bite = phase === 'bite';
    if (root.dataset.phase !== phase) {
      root.dataset.phase = phase;
      if (phase === 'caught') el('aside').innerHTML = catchDrawing(f.species);
    }
    root.classList.toggle('rod-danger', bite || fight && (pulling(f) || f.tension > .75));
    key.hidden = inFlight || power || (fight && (pulling(f) || f.tension > .75));
    track.hidden = !power && !fight && !bite;
    write(mode, f.bank ? 'Shore fishing' : 'Canoe fishing');
    write(title, heading);
    write(subtitle, note);
    write(label, power ? castMetres(f.power).toFixed(1)+' m' : fight ? f.distance.toFixed(1)+' m left' : '');
    if (!track.hidden) {
      const fraction = power ? f.power : fight ? f.tension : 1-f.elapsed/HOOK_WINDOW;
      track.style.setProperty('--value', Math.min(100, fraction*100)+'%');
    }
  };
}
