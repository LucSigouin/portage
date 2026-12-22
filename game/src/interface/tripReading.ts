/** One audio element for jar pickups, new quests and the player’s Listen buttons. */
import type { BottleId } from '../data/types.ts';
import { recordingFor } from './readingButton.ts';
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

export function installTripReading(root: HTMLElement, levels: () => Levels, voice: HTMLAudioElement) {
  const signal = new AbortController();
  const options = { signal: signal.signal };
  const note = root.querySelector<HTMLElement>('.iw-nb-layer');
  const panel = root.querySelector<HTMLElement>('.iw-veil');
  const lobby = root.querySelector<HTMLElement>('.iw-lobby');
  let control: HTMLButtonElement | null = null;
  let current = '';
  let background = false;
  let blockedJar = false;
  let pendingQuest: string | undefined;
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
    if (!control && !background) return;
    const volume = tripVolume(levels());
    if (voice.volume !== volume) voice.volume = volume;
    if (!volume && (!voice.paused || blockedJar)) pause();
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

  function pause(): void {
    blockedJar = false;
    pendingQuest = undefined;
    attempt++;
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    voice.pause();
  }

  function refresh(): void {
    if (document.hidden || !root.isConnected) pause();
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
      pause();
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
    if (failed && !blockedJar) voice.load();
    failed = false;
    if (voice.ended) voice.currentTime = 0;
    voice.volume = tripVolume(levels());
    if (!voice.volume) return paint();
    if (card) unfold(card, true);
    startVoice();
  }

  function startVoice(): void {
    blockedJar = false;
    failed = false;
    const play = ++attempt;
    void voice.play().catch(error => {
      if (play !== attempt || signal.signal.aborted) return;
      blockedJar = background && current.startsWith('bottle_') && error?.name === 'NotAllowedError';
      failed = true;
      paint();
    });
    if (background) refresh();
    else paint();
  }

  // Pickups arrive on a simulation frame. Some browsers require play() inside a gesture instead.
  function retryJar(event: MouseEvent | KeyboardEvent): void {
    if (!blockedJar || document.hidden || !tripVolume(levels())) return;
    if (event.target instanceof Element && event.target.closest(BUTTON)
      && (event instanceof MouseEvent || event.code === 'Space' || event.code === 'Enter')) return;
    startVoice();
  }
  window.addEventListener('click', retryJar, { ...options, capture: true });
  window.addEventListener('keydown', retryJar, { ...options, capture: true });

  function readAutomatically(id: string | undefined): void {
    if (!id || document.hidden || !tripVolume(levels())) return;
    playReading(id, null, null);
  }

  voice.addEventListener('ended', () => {
    background = false;
    const next = pendingQuest;
    pendingQuest = undefined;
    readAutomatically(next);
  }, options);
  for (const event of ['pause', 'ended', 'playing', 'loadedmetadata']) voice.addEventListener(event, paint, options);
  voice.addEventListener('error', () => {
    if (!current || !voice.error) return;
    failed = true;
    pause();
    paint();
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
    readJar: (id: BottleId) => readAutomatically(id),
    readQuest(description: string): void {
      const id = recordingFor(description);
      // Finishing an objective while walking away shouldn't cut Tom off.
      if (background && current.startsWith('bottle_') && (!voice.paused || blockedJar)) pendingQuest = id;
      else readAutomatically(id);
    },
    stop: pause,
    dispose(): void {
      signal.abort();
      observer.disconnect();
      pause();
      voice.removeAttribute('src');
      voice.load();
    },
  };
}
