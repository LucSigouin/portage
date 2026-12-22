/** The little card at the top right while somebody is being read out loud: pause it, or mute the voices (feedback 66). */
import './voicecard.css';

export interface VoiceCardModel {
  title: string;
  note: string;
  paused: boolean;
  /** False: muted. The line runs on unheard, so unmuting picks it up where the crew is. */
  on: boolean;
  /** How far through, 0 to 1. */
  share: number;
  waiting: number;
}

const glyph = (lines: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true">${lines}</svg>`;
const PAUSE = glyph('<path d="M7 5h3.500v14H7ZM13.500 5H17v14h-3.500Z"/>');
const PLAY = glyph('<path d="M8 4.800 18.500 12 8 19.200Z"/>');
const SOUND = glyph('<path d="M3 9.500h4L12 5v14l-5-4.500H3Z"/><path d="M15 9c1.500 1.800 1.500 4.200 0 6M17.800 6.500c2.900 3.300 2.900 7.700 0 11" class="iw-line"/>');
const MUTED = glyph('<path d="M3 9.500h4L12 5v14l-5-4.500H3Z"/><path d="m15.500 9 6 6m0-6-6 6" class="iw-line"/>');

export function createVoiceCard(root: HTMLElement, on: { pause(): void; mute(): void }, signal: AbortSignal) {
  const card = document.createElement('section');
  card.className = 'iw-voice';
  card.hidden = true;
  card.setAttribute('aria-label', 'Being read out loud');
  card.innerHTML = '<div class="iw-voice-words"><b></b><span></span></div>'
    + '<button type="button" data-voice="pause"></button><button type="button" data-voice="mute"></button><i class="iw-voice-bar"><i></i></i>';
  const [title, note] = [card.querySelector('b')!, card.querySelector('span')!];
  const [pause, mute] = [...card.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement];
  const bar = card.querySelector<HTMLElement>('.iw-voice-bar > i')!;
  card.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button) return;
    event.stopPropagation();
    // A pointer press leaves the keys with the game. A keyboard press keeps its place.
    if (event.detail > 0) button.blur();
    if (button === pause) on.pause();
    else on.mute();
  }, { signal });
  // The keyboard on one of its buttons presses it, and the game never sees the key.
  card.addEventListener('keydown', (event) => {
    if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation();
  }, { signal });
  root.append(card);
  let drawn = '';
  let width = '';
  return {
    show(model: VoiceCardModel | null): void {
      const signature = model ? [model.title, model.note, model.paused, model.on, model.waiting].join('|') : '';
      if (signature !== drawn) {
        drawn = signature;
        card.hidden = !model;
        if (model) {
          title.textContent = model.title;
          const next = model.waiting > 0 ? `+${model.waiting} next` : '';
          note.textContent = [!model.on ? 'Muted' : model.paused ? 'Paused' : '', model.note, next].filter(Boolean).join(' · ');
          pause.innerHTML = model.paused ? PLAY : PAUSE;
          pause.title = model.paused ? 'Go on' : 'Pause for you';
          pause.setAttribute('aria-label', pause.title);
          mute.innerHTML = model.on ? SOUND : MUTED;
          mute.title = model.on ? 'Mute voices for you' : 'Unmute voices';
          mute.setAttribute('aria-label', mute.title);
        }
      }
      const share = model ? `${Math.round(model.share * 100)}%` : '';
      if (share !== width) bar.style.width = width = share;
    },
    remove: () => card.remove(),
  };
}
