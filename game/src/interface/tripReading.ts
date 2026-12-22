/**
 * One audio element for everything read out loud: jars, talks and quests as they happen, for the whole crew
 * (`client/voicelines.ts` says what and in what order), and the player's own Listen buttons.
 */
import { admitVoice } from '../client/voicelines.ts';
import type { VoiceLine } from '../client/voicelines.ts';
import { recordingFor } from './readingButton.ts';
import { createVoiceCard } from './voicecard.ts';
import type { Settings } from '../settings/index.ts';
type Levels = Pick<Settings['audio'], 'master' | 'effects'>;

export function tripVolume(levels: Levels): number {
  const limit = (n: number): number => Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
  return limit(levels.master) * limit(levels.effects);
}

const BUTTON = 'button[data-trip-reading]';
type State = 'start' | 'playing' | 'paused' | 'ended' | 'quiet' | 'failed';

function label(button: HTMLButtonElement, state: State): void {
  if (button.dataset.state === state) return;
  const name = button.dataset.readingName!;
  const tom = name.startsWith('Hear Tom');
  const reading = tom ? 'Tom’s reading' : 'narration';
  const labels = {
    start: [tom ? 'Hear Tom' : 'Listen', name],
    playing: ['Pause', 'Pause ' + reading],
    paused: ['Resume', 'Resume ' + reading],
    ended: ['Hear again', name + ' again'],
    quiet: ['Sound off', 'Raise Master and Effects in Settings to hear the reading'],
    failed: ['Try again', 'Try playing ' + reading + ' again'],
  };
  const [word, title] = labels[state];
  button.dataset.state = state;
  button.setAttribute('aria-label', title);
  button.title = title;
  button.disabled = state === 'quiet';
  const text = button.querySelector('.iw-trip-label')?.firstChild;
  if (text) text.nodeValue = word;
  if (state === 'start' || state === 'quiet') button.style.removeProperty('--trip-remaining');
}

export function installTripReading(root: HTMLElement, levels: () => Levels, voice: HTMLAudioElement,
  voices: { on(): boolean; set(on: boolean): void }) {
  const signal = new AbortController();
  const options = { signal: signal.signal };
  const note = root.querySelector<HTMLElement>('.iw-nb-layer');
  const panel = root.querySelector<HTMLElement>('.iw-veil');
  const lobby = root.querySelector<HTMLElement>('.iw-lobby');
  let control: HTMLButtonElement | null = null;
  let current = '';
  let background = false;
  let blocked = false;
  /** The line on the voice card: one that started by itself. Null for a reading the player asked for. */
  let line: VoiceLine | null = null;
  let waiting: VoiceLine[] = [];
  const silenced = voice.muted;
  const card = createVoiceCard(root, { pause: togglePause, mute: () => { voices.set(!voices.on()); paint(); } }, options.signal);
  let frame = 0;
  let failed = false;
  let attempt = 0;

  function sheet(): Element | null {
    if (document.hidden || !root.isConnected || root.classList.contains('iw-holding')
      || root.querySelector('.iw-confirm:not([hidden]), .iw-shown:not([hidden])')) return null;
    if (panel && !panel.hidden) return panel.inert ? null : panel;
    if (lobby && !lobby.hidden) return lobby.querySelector('dialog.iw-keepsake[open]');
    return root.classList.contains('iw-sheet-open') || root.querySelector('.iw-vote-card') ? null : note;
  }

  function paint(): void {
    voice.muted = silenced || (line !== null && !voices.on());
    card.show(line && { title: line.title, note: line.note, paused: voice.paused && !voice.ended, on: voices.on(),
      share: voice.duration ? voice.currentTime / voice.duration : 0, waiting: waiting.length });
    if (!control && !background) return;
    const volume = tripVolume(levels());
    const heard = voice.muted ? 0 : volume;
    if (voice.volume !== heard) voice.volume = heard;
    if (!volume && (!voice.paused || blocked)) stop();
    const playing = !voice.paused && !voice.ended && !failed;
    if (control) {
      label(control, !volume ? 'quiet' : failed ? 'failed' : playing ? 'playing'
        : voice.ended ? 'ended' : voice.currentTime ? 'paused' : 'start');
      const share = voice.duration && !voice.ended ? voice.currentTime / voice.duration : 0;
      control.style.setProperty('--trip-remaining', (100 * (1 - share)).toFixed(1));
    }
    if (!playing) return;
    if (!frame) frame = window.requestAnimationFrame(() => {
      frame = 0;
      if (background || control?.isConnected) paint();
      else refresh();
    });
  }

  /** The player's own hold, from the voice card or its page: what waits goes on waiting. */
  function togglePause(): void {
    if (voice.paused) startVoice();
    else pause();
    paint();
  }

  /** Quiet now, and nothing after. */
  function stop(): void {
    waiting = [];
    line = null;
    background = false;
    pause();
    paint();
  }

  function pause(): void {
    blocked = false;
    attempt++;
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    voice.pause();
  }

  function refresh(): void {
    if (document.hidden || !root.isConnected) {
      waiting = [];
      pause();
    }
    const buttons = sheet()?.querySelectorAll<HTMLButtonElement>(BUTTON) ?? [];
    const next = Array.from(buttons).find(button => button.dataset.tripReading === current) ?? null;
    if (next !== control) {
      // A loose card and its open notebook page are the same reading.
      if (!next && !background) {
        // A jar replay also follows the player back into the world. Turning the page still stops a manual reading.
        if (panel?.hidden && current.startsWith('bottle_') && !voice.paused) background = true;
        else pause();
      }
      control = next;
    }
    if (!next && lobby && !lobby.hidden && !lobby.inert && !buttons.length && current) {
      stop();
      current = '';
      voice.removeAttribute('src');
      voice.load();
    }
    const idle = tripVolume(levels()) ? 'start' : 'quiet';
    for (const button of buttons) if (button !== control) label(button, idle);
    paint();
  }

  function unfold(card: HTMLElement, expanded: boolean): void {
    card.toggleAttribute('data-unfolded', expanded);
    card.querySelector('.iw-trip-fold')?.setAttribute('aria-expanded', String(expanded));
    if (!expanded) {
      pause();
      paint();
    }
  }

  function clicked(event: MouseEvent): void {
    if (!(event.target instanceof Element)) return;
    const toggle = event.target.closest<HTMLButtonElement>('.iw-trip-fold');
    const card = event.target.closest<HTMLElement>('.iw-trip-card');
    if (toggle && card) {
      if (event.detail > 0) toggle.blur();
      unfold(card, !card.hasAttribute('data-unfolded'));
      return;
    }
    const button = event.target.closest<HTMLButtonElement>(BUTTON);
    if (!button || button.disabled || !sheet()?.contains(button) || button.closest('[inert], [hidden]')) return;
    if (event.detail > 0) button.blur();
    playReading(button.dataset.tripReading!, button, card);
  }

  function playReading(id: string, button: HTMLButtonElement | null, card: HTMLElement | null): void {
    if (!button || current !== id) {
      pause();
      if (control) label(control, 'start');
      if (button) {
        line = null;
        waiting = [];
      }
      current = id;
      control = button;
      background = !button;
      failed = false;
      voice.src = import.meta.env.BASE_URL + 'lore/' + id + '.mp3';
    } else if (!voice.paused) {
      pause();
      paint();
      return;
    }
    if (failed && !blocked) voice.load();
    failed = false;
    if (voice.ended) voice.currentTime = 0;
    if (!tripVolume(levels())) return paint();
    if (card) unfold(card, true);
    startVoice();
  }

  function startVoice(): void {
    paint();
    blocked = false;
    failed = false;
    const play = ++attempt;
    void voice.play().catch(error => {
      if (play !== attempt || signal.signal.aborted) return;
      blocked = background && error?.name === 'NotAllowedError';
      failed = true;
      if (line && !blocked) next();
      else paint();
    });
    if (background) refresh();
    else paint();
  }

  // Pickups arrive on a simulation frame. Some browsers require play() inside a gesture instead.
  function retryBlocked(event: MouseEvent | KeyboardEvent): void {
    if (!blocked || document.hidden || !tripVolume(levels())) return;
    if (event.target instanceof Element && event.target.closest(BUTTON)
      && (event instanceof MouseEvent || event.code === 'Space' || event.code === 'Enter')) return;
    startVoice();
  }
  window.addEventListener('click', retryBlocked, { ...options, capture: true });
  window.addEventListener('keydown', retryBlocked, { ...options, capture: true });

  /** What a new line has to reckon with: the line on the card, held or not, or a reading the player asked for. */
  function talking(): VoiceLine | null {
    if (line) return line;
    return !voice.paused && !voice.ended && current ? { kind: 'jar', id: current, title: '', note: '', own: true } : null;
  }

  function start(asked: VoiceLine): void {
    line = asked;
    playReading(asked.id!, null, null);
  }

  /** The line is over: the next one waiting, or nothing. */
  function next(): void {
    background = false;
    line = null;
    const following = waiting.shift();
    if (following && !document.hidden && tripVolume(levels())) start(following);
    else paint();
  }

  function say(asked: VoiceLine): void {
    const id = asked.id ?? recordingFor(asked.words ?? '');
    if (!id || document.hidden || !tripVolume(levels())) return;
    const ready = { ...asked, id };
    const admitted = admitVoice(talking(), waiting, ready);
    waiting = admitted.waiting;
    if (admitted.now) start(ready);
    else paint();
  }

  voice.addEventListener('ended', next, options);
  for (const event of ['pause', 'ended', 'playing', 'loadedmetadata']) voice.addEventListener(event, paint, options);
  voice.addEventListener('error', () => {
    if (!current || !voice.error) return;
    failed = true;
    pause();
    if (line) next();
    else paint();
  }, options);
  const observer = new MutationObserver(refresh);
  observer.observe(root, { childList: true, attributeFilter: ['class', 'inert', 'hidden'] });
  for (const surface of root.querySelectorAll<HTMLElement>('.iw-veil, .iw-nb-layer, .iw-confirm, .iw-shown, .iw-lobby, .iw-vote')) {
    observer.observe(surface, {
      childList: true, attributeFilter: ['hidden', 'inert', 'open'],
      subtree: surface === panel || surface === note || surface === lobby,
    });
  }
  window.addEventListener('keydown', event => {
    if (!panel || panel.hidden || event.ctrlKey || event.metaKey || event.altKey
      || !['PageUp', 'PageDown'].includes(event.code)) return;
    const page = panel.querySelector<HTMLElement>('.iw-nb-page');
    if (!page) return;
    page.scrollTop += page.clientHeight * (event.code === 'PageDown' ? 0.8 : -0.8);
  }, options);
  root.addEventListener('click', clicked, options);
  document.addEventListener('visibilitychange', refresh, options);
  window.addEventListener('pagehide', pause, options);
  refresh();
  return {
    say,
    /** This player walked out of their own talk. An answer being spoken is let finish: it is how they left. */
    leaveTalk(talk: number): void {
      waiting = waiting.filter((other) => other.talk !== talk);
      if (line?.talk !== talk || line.kind !== 'npc') return;
      pause();
      next();
    },
    stop,
    dispose(): void {
      signal.abort();
      observer.disconnect();
      pause();
      card.remove();
      voice.removeAttribute('src');
      voice.load();
    },
  };
}
