/** Tom’s compass desk for a first journey. Kettle Lake for a returning player. */
import type { ButtonModel, InterfaceIntent, LobbyModel } from '../client/contracts.ts';
import { createDefaultSettings } from '../settings/index.ts';
import { FULLSCREEN_LABEL } from '../client/viewmodels/fullscreen.ts';
import { control, h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { SEAL } from './icons.ts';
import { handleKeepsake, journalCover, keepsakes, tripDesk } from './tripDesk.ts';
import './kettle.css';

const PADDLE = `<svg aria-hidden="true" viewBox="0 0 450 39">
  <defs>
    <filter id="iw-kettle-bleed" x="-7%" y="-10%" width="114%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency=".041" numOctaves="3" seed="11" result="ink"/>
      <feDisplacementMap in="SourceGraphic" in2="ink" scale="2.5" xChannelSelector="R" yChannelSelector="G" result="inked"/>
      <feTurbulence type="fractalNoise" baseFrequency=".92" numOctaves="1" seed="2" result="press"/>
      <feColorMatrix in="press" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -1.51 1.97" result="paper"/>
      <feComposite in="inked" in2="paper" operator="in"/>
    </filter>
  </defs>
  <path fill="currentColor" d="M8 13Q0 14 4 24q4 6 11-1l272-2c27 1 34 10 58 10l82 1c24 0 25-24 1-24l-75-1c-33 0-37 10-64 10L15 18q-1-8-7-5Z"/>
  <path fill="none" stroke="#fff4d2" opacity=".5" stroke-width="1.5" stroke-linecap="round" d="M318 20C346 16 390 17 433 18M350 22c18 2 46 2 66-1"/>
  <path d="M398 9l-10 10 10 9m6-19-10 10 10 9m11-19-11 10 11 10m6-20-11 10 11 10" fill="none" stroke="#432d1a" stroke-width="2.8" opacity=".57"/>
</svg>`;

const strokes = (drawing: string): string =>
  `<svg aria-hidden="true" viewBox="0 0 32 32" stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${drawing}</svg>`;
const FEEDBACK = strokes('<path d="m6 20.5 15.8-16L27 10 11.2 26 4 28Zm0 0 5.2 5.5M19 7.5l5.1 5.4"/>');
const EXPAND = strokes('<path d="M5 12.2 5 5h7.4M20 5h7v7M27 20v7h-7.4M12 27H5v-7"/>');
const SHRINK = strokes('<path d="M5 12h7V5m15 7h-7V5m7 15h-7v7M5 20h7v7"/>');
const SOUND = strokes(`<path d="M4 12.3h6.2L17 6.1v19.6l-6.8-6.2H4Z"/>
  <path class="on" d="M21 11.2c3.1 2.8 3 6.9 0 9.7m3.6-13.4c5.3 4.6 5.3 12.4.1 17.1"/>
  <path class="off" stroke-width="3" d="m5 4 23 24"/>`);
const MOTION = strokes('<path class="on" stroke-width="3.4" d="M11 7v18M21 7v18"/><path class="off" d="M10 6v20l15-10Z"/>');

export const LOBBY_ART = { paddle: PADDLE, feedback: FEEDBACK, expand: EXPAND, shrink: SHRINK, sound: SOUND, motion: MOTION };

/** One control per model entry. A lost or incompatible save always keeps its explanation. */
function line(button: ButtonModel, start: boolean): ViewNode {
  const { label, note, intent, enabled } = button;
  const panel = intent.type === 'open_panel' ? intent.panel : null;
  const full = intent.type === 'toggle_fullscreen';
  const feedback = panel === 'feedback';
  const resume = intent.type === 'continue_game';
  const crewStatus = (panel === 'crew_host' || panel === 'crew_join') &&
    note !== 'Friends join by a link' && note !== 'With a code from a friend';
  const showNote = resume || feedback || crewStatus;
  const picture = full ? label === FULLSCREEN_LABEL ? EXPAND : SHRINK : feedback ? FEEDBACK : null;
  const place = full ? 'full' : feedback ? 'feedback' : resume && !enabled ? 'status' : 'line';
  return control(h('button.iw-mi', {
    key: panel ?? intent.type, type: 'button', disabled: !enabled, 'data-kettle': place,
    'data-kettle-start': start, 'data-detail-line': Boolean(note && showNote && place === 'line'),
    'aria-label': label, 'aria-description': note, title: full ? label : showNote ? null : note,
  },
  h('span.iw-label', { hidden: full || place === 'status' }, label),
  picture ? h('i', { html: picture, 'aria-hidden': 'true' }) : null,
  note ? h('span.iw-n', { hidden: !showNote }, note) : null), intent);
}

function toggle(which: 'sound' | 'motion', label: string, checked: boolean, title: string): ViewNode {
  return h('label.iw-kettle-toggle', { title },
    h('input', { type: 'checkbox', role: 'switch', 'aria-label': label, 'data-kettle-switch': which, checked }),
    h('i', { html: which === 'sound' ? SOUND : MOTION, 'aria-hidden': 'true' }));
}

/** Keep the model's labels, order and focus targets even for actions moved into the corners. */
export function kettleColumn(lobby: LobbyModel): ViewNode {
  const { buttons, title, tagline, masterVolume } = lobby;
  const first = buttons.find(button => button.enabled);
  const full = buttons.some(button => button.intent.type === 'toggle_fullscreen');
  const saved = buttons.some(button => button.intent.type === 'continue_game' && button.enabled);
  return h('div.iw-lobby-col', { key: 'lobby', 'data-kettle-full': full, 'data-kettle-saved': saved, 'data-kettle-desk': !saved },
    saved ? h('div.iw-kettle-lake', { key: 'lake', 'aria-hidden': 'true' }) : journalCover(),
    h('div.iw-kettle-main', { key: 'actions' },
      h('div.iw-logo-row', null,
        h('h1.iw-logo-holder', { 'aria-describedby': 'iw-kettle-story', title: tagline }, title),
        h('i.iw-kettle-paddle', { html: PADDLE, 'aria-hidden': 'true' }),
        !saved && h('i.iw-book-seal', { html: SEAL, 'aria-hidden': 'true' })),
      h('p.iw-tagline', { id: 'iw-kettle-story', hidden: true }, tagline),
      h('nav.iw-menu', { 'aria-label': 'Main menu' }, buttons.map(button => line(button, button === first)))),
    !saved && tripDesk(SOUND),
    !saved && keepsakes(),
    h('div.iw-kettle-quick', { key: 'quick', role: 'group', 'aria-label': saved ? 'Sound and scenery' : 'Sound' },
      masterVolume !== undefined ? toggle('sound', 'Game sound', masterVolume > 0, masterVolume > 0 ? 'Mute game' : 'Unmute game') : null,
      saved && toggle('motion', 'Animated scenery', false, 'Play scenery')));
}

/* The switch controls the existing world renderer. It never advances the saved journey. */
export class KettleLake {
  private motion: HTMLInputElement | null = null;
  private abort: AbortController | null = null;
  private covered = false;
  private reduced = false;
  private animate = false;
  private volume = createDefaultSettings().audio.master;

  get moving(): boolean { return !!this.motion && this.animate && !this.covered && !document.hidden; }

  follow(surface: HTMLElement, lobby: LobbyModel | null, covered: boolean, emit: (intent: InterfaceIntent) => void): void {
    if (!lobby) return this.dispose();
    this.covered = covered;
    if (lobby.masterVolume) this.volume = lobby.masterVolume;
    const motion = surface.querySelector<HTMLInputElement>('[data-kettle-switch="motion"]');
    if (covered) surface.querySelector<HTMLDialogElement>('dialog.iw-keepsake[open]')?.close();
    if (!this.abort || this.motion !== motion) {
      this.dispose();
      this.motion = motion;
      this.abort = new AbortController();
      const { signal } = this.abort;
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reduced = lobby.reduceMotion === true;
      // Staged pictures hold the first frame.
      const query = new URLSearchParams(location.search);
      const staged = query.has('shot') && query.get('live') !== '1';
      this.animate = !this.reduced && !media.matches && !staged && !lobby.graphicsCard;
      if (!motion) surface.addEventListener('click', handleKeepsake, { signal });
      media.addEventListener('change', () => {
        this.animate = !media.matches && !this.reduced;
        this.sync();
      }, { signal });
      // Native switches keep Tab, Space, touch and accessibility API support.
      surface.addEventListener('change', event => {
        const input = event.target;
        if (!(input instanceof HTMLInputElement)) return;
        if (input.dataset.kettleSwitch === 'motion') {
          this.animate = input.checked;
          this.sync();
        } else if (input.dataset.kettleSwitch === 'sound') {
          emit({ type: 'change_setting', setting: 'audio.master', value: input.checked ? this.volume : 0 });
        }
      }, { signal });
      surface.addEventListener('keydown', event => {
        const input = event.target;
        if ((event.key === 'Enter') && input instanceof HTMLInputElement && input.dataset.kettleSwitch) {
          event.preventDefault();
          if (!event.repeat) input.click();
        }
      }, { signal });
    } else if (this.reduced !== Boolean(lobby.reduceMotion)) {
      this.reduced = Boolean(lobby.reduceMotion);
      this.animate = !this.reduced && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    this.sync();
  }

  private sync(): void {
    if (!this.motion) return;
    this.motion.checked = this.animate;
    this.motion.parentElement!.title = this.animate ? 'Pause scenery' : 'Play scenery';
  }

  dispose(): void {
    this.abort?.abort();
    this.abort = null;
    this.motion = null;
  }
}
