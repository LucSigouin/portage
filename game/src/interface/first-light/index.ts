/**
 * First Light and Last Light. The movie clock owns captions, controls and the last camera move. The game
 * draws its first playable frame behind the film, with all simulation and input held.
 * Static URL imports put the prints in the site's hashed assets without downloading a
 * movie for Continue, a guest, or someone who just wants to change a setting.
 */
import type { CharacterId } from '../../data/cast.ts';
import { createDefaultSettings } from '../../settings/index.ts';
import firstCaptions from './first-light.en.vtt?raw';
import firstFrame from './frame.jpg';
import firstMp4 from './first-light.mp4';
import firstWebm from './first-light.webm';
import lastCaptions from '../last-light/last-light.en.vtt?raw';
import lastFrame from '../last-light/frame.jpg';
import lastMp4 from '../last-light/last-light.mp4';
import lastWebm from '../last-light/last-light.webm';
import './screen.css';

// Each silent character print contains the drive followed by the eight-second landing.
const DRIVE = 12;
const LANDING = 35;
const shots = import.meta.glob<string>('./{angler,scout,trapper}{.mp4,.webm,.jpg,-drive.jpg}', {
  eager: true, import: 'default', query: '?url',
});

const seconds = (label: string): number => label.split(':').reduce((n, part) => n * 60 + Number(part), 0);
const stamp = (n: number): string => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
const captionsOf = (english: string) => english.trim().split(/\r?\n\r?\n/).slice(1).map((paragraph) => {
  const [timing, ...lines] = paragraph.split(/\r?\n/);
  const [start, end] = timing.split(' --> ').map(seconds);
  const [name, ...words] = lines.join(' ').split(' — ');
  return { start, end, speaker: words.length ? name : '', text: words.length ? words.join(' — ') : name };
});

const prints = {
  opening: { title: 'First Light', length: LANDING + 8, poster: firstFrame, h264: firstMp4, vp9: firstWebm, cues: captionsOf(firstCaptions) },
  ending: { title: 'Last Light', length: 68, poster: lastFrame, h264: lastMp4, vp9: lastWebm, cues: captionsOf(lastCaptions) },
};

interface Screening {
  film: keyof typeof prints;
  character: CharacterId;
  volume: number;
  replay: boolean;
  platformMuted?: boolean;
  platformFullscreen?: boolean;
  toggleFullscreen(): void;
  finished(): void;
}

export interface Film {
  setPlatformMuted(muted: boolean): void;
  pause(): void;
  keyDown(event: KeyboardEvent): void;
  finish(): void;
  /** Called by the game loop, so the picture and the world change on the same paint. */
  landing(): number | undefined;
}

const symbols = {
  play: '<path fill="currentColor" stroke="none" d="M6 3L21 12 6 21Z"/>',
  pause: '<path stroke-width="4" d="M7 5v14m10-14v14"/>',
  mute: '<path d="M3 8h4l6-5v18l-6-5H3zM17 9l5 6m0-6-5 6"/>',
  sound: '<path d="M3 8h4l6-5v18l-6-5H3zM17 9q3 3 0 6m3-9q5 6 0 12"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  next: '<path d="M6 5l7 7-7 7m6-14 7 7-7 7"/>',
};
const icon = (id: keyof typeof symbols): string =>
  `<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${symbols[id]}</svg>`;

/** A browser may ask for a click to hear the automatic screening after the flyover. */
export function showFilm(screening: Screening): Film {
  const { title, length, poster, h264, vp9, cues } = prints[screening.film];
  const opening = screening.film === 'opening';
  const skipLabel = screening.replay ? 'Back to credits' : opening ? 'Skip to shore' : 'Skip to credits';
  const dialog = document.createElement('dialog');
  dialog.className = 'iw-cinema';
  dialog.setAttribute('aria-label', `${title}, the ${screening.film} film for Portage`);
  dialog.innerHTML = `
    <div class="fl-picture">
      <video class="fl-print" playsinline disablepictureinpicture aria-label="${title}"></video>
      <video class="fl-coat" playsinline muted disablepictureinpicture aria-hidden="true" hidden></video>
    </div>
    <div class="fl-caption" aria-live="off" hidden><span><b></b><span></span></span></div>
    <div class="fl-gate" hidden><p role="status"></p><button type="button"></button></div>
    <button class="fl-skip" type="button" title="Skip (Esc)">${skipLabel} ${icon('next')}</button>
    <nav aria-label="Film controls">
      <button class="fl-toggle" type="button"></button>
      <time>0:00</time>
      <input class="fl-seek" aria-label="Film progress" type="range" min="0" max="${length}" step=".01" value="0">
      <time>${stamp(length)}</time>
      <button class="fl-mute" type="button"></button>
      <input class="fl-volume" aria-label="Film volume" type="range" min="0" max="1" step=".02">
      <button class="fl-cc" type="button" aria-label="English captions" aria-pressed="true" title="Captions (C)">CC</button>
      <button class="fl-full" type="button">${icon('full')}</button>
    </nav>`;
  const find = <T extends HTMLElement>(selector: string): T => dialog.querySelector<T>(selector)!;
  const movie = find<HTMLVideoElement>('.fl-print');
  const coat = find<HTMLVideoElement>('.fl-coat');
  const picture = find('.fl-picture');
  const caption = find('.fl-caption');
  const gate = find('.fl-gate');
  const gateButton = find<HTMLButtonElement>('.fl-gate button');
  const seek = find<HTMLInputElement>('.fl-seek');
  const volume = find<HTMLInputElement>('.fl-volume');
  const toggle = find<HTMLButtonElement>('.fl-toggle');
  const mute = find<HTMLButtonElement>('.fl-mute');
  const cc = find<HTMLButtonElement>('.fl-cc');
  const full = find<HTMLButtonElement>('.fl-full');
  const skip = find<HTMLButtonElement>('.fl-skip');
  const support = movie.canPlayType('video/mp4; codecs="avc1.640029, mp4a.40.2"');
  const formats = support ? [h264, vp9] : [vp9, h264];
  let format = 0;
  let done = false;
  let idle = 0;
  let frame = 0;
  let watchdog = 0;
  let last = -1;
  let cue = -1;
  let captions = true;
  let stalled = false;
  let startingCoat = false;
  let coatFormat = -1;
  let triedOtherCoat = false;
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const custom = opening && screening.character !== 'voyageur';
  movie.poster = custom ? shots['./' + screening.character + '-drive.jpg'] : poster;
  volume.value = String(screening.volume);
  movie.muted = !screening.volume;
  coat.muted = true;

  const wake = (): void => {
    dialog.classList.remove('fl-idle');
    window.clearTimeout(idle);
    if (!movie.paused && gate.hidden) idle = window.setTimeout(() => dialog.classList.add('fl-idle'), 2400);
  };
  const fill = (range: HTMLInputElement): void => range.style.setProperty('--pct', Number(range.value) * 100 / Number(range.max) + '%');
  const label = (button: HTMLElement, action: string, symbol?: keyof typeof symbols): void => {
    button.setAttribute('aria-label', action);
    button.title = action;
    if (symbol) button.innerHTML = icon(symbol);
  };
  const loudness = (): void => {
    movie.volume = screening.platformMuted ? 0 : Number(volume.value);
    const off = movie.muted || movie.volume === 0;
    label(mute, off ? 'Unmute' : 'Mute', off ? 'mute' : 'sound');
    volume.setAttribute('aria-valuetext', Math.round(movie.volume * 100) + ' percent');
    fill(volume);
  };
  const sound = (): void => {
    movie.muted = !movie.muted;
    if (Number(volume.value) === 0) {
      volume.value = String(screening.volume || createDefaultSettings().audio.master);
      movie.muted = false;
    }
    loudness();
  };
  const fullLabel = (): void => {
    full.hidden = !!screening.platformFullscreen || !document.fullscreenEnabled;
    label(full, document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  };

  // The main print carries uninterrupted sound and the Voyageur. Only fetch the
  // selected character's extra footage, and use the main drive if it is offline.
  const loadCoat = (index: number): void => {
    coatFormat = index;
    coat.preload = 'auto';
    coat.src = shots['./' + screening.character + (formats[index] === h264 ? '.mp4' : '.webm')];
  };
  const holdCoat = (): void => {
    // Hold the matching still while the main soundtrack continues if both coat formats fail.
    coatFormat = formats.length;
    coat.poster = shots['./' + screening.character + '.jpg'];
    coat.removeAttribute('src');
    coat.load();
  };
  const dress = (t: number): void => {
    if (!custom) return;
    if (coatFormat === -1) loadCoat(format);
    const driving = t < DRIVE;
    if (!driving && t < LANDING) {
      if (!coat.paused) coat.pause();
      coat.hidden = true;
      // Cue the landing while the note and the jar occupy the main picture.
      if (coat.readyState >= 2 && !coat.seeking && Math.abs(coat.currentTime - DRIVE) > .01) coat.currentTime = DRIVE;
      return;
    }
    if (coat.readyState < 2) {
      coat.hidden = driving;
      if (!driving && !coat.poster) coat.poster = shots['./' + screening.character + '.jpg'];
      return;
    }
    const desired = driving ? Math.min(t, DRIVE - 1 / 24) : DRIVE + Math.min(t - LANDING, length - LANDING - 1 / 24);
    const drift = Math.abs(coat.currentTime - desired);
    const wrongShot = (coat.currentTime < DRIVE) !== driving;
    if (!coat.seeking && (wrongShot || drift > (movie.paused ? .035 : .08))) coat.currentTime = desired;
    coat.hidden = coat.seeking && drift > .12;
    // The silent video can lead by a frame. Keep the last driving frame until
    // the soundtrack reaches the shed so the landing never flashes into view.
    const lastDrivingFrame = driving && coat.currentTime >= DRIVE - 1 / 24;
    if (movie.paused || movie.seeking || movie.readyState < 3 || lastDrivingFrame) {
      coat.pause();
    } else if (coat.paused && !coat.ended && !startingCoat) {
      startingCoat = true;
      coat.playbackRate = movie.playbackRate;
      void coat.play().catch((error: DOMException) => {
        if (!done && error.name !== 'AbortError' && !coat.error) holdCoat();
      }).finally(() => { startingCoat = false; });
    }
  };

  const draw = (): void => {
    if (done) return;
    const t = movie.currentTime;
    const next = captions ? cues.findIndex((line) => t >= line.start && t < line.end) : -1;
    if (next !== cue) {
      cue = next;
      caption.hidden = next === -1;
      if (next !== -1) {
        find('.fl-caption b').textContent = cues[next].speaker;
        find('.fl-caption span span').textContent = cues[next].text;
      }
    }
    if (Math.floor(t) !== Math.floor(last)) {
      find('time').textContent = stamp(t);
      seek.setAttribute('aria-valuetext', stamp(t) + ' of ' + stamp(length));
    }
    if (last !== t) {
      seek.value = String(t);
      fill(seek);
      last = t;
    }
    dress(t);
  };
  const loop = (): void => {
    draw();
    if (!done && !movie.paused) frame = requestAnimationFrame(loop);
  };
  const finish = (): void => {
    if (done) return;
    done = true;
    listeners.abort();
    window.clearTimeout(idle);
    window.clearInterval(watchdog);
    cancelAnimationFrame(frame);
    for (const reel of [movie, coat]) {
      reel.pause();
      reel.removeAttribute('src');
      reel.load();
    }
    dialog.close();
    dialog.remove();
    screening.finished();
  };
  const blocked = (message: string, retry: boolean): void => {
    if (done) return;
    movie.pause();
    stalled = retry;
    find('.fl-gate p').textContent = message;
    gateButton.textContent = retry ? 'Try again' : 'Play film';
    gate.hidden = false;
    wake();
  };
  const play = (): void => {
    if (done) return;
    gate.hidden = true;
    stalled = false;
    const url = movie.src;
    void movie.play().catch((error: DOMException) => {
      if (done || url !== movie.src || movie.error || error.name === 'AbortError') return;
      blocked(title, false);
    });
  };
  const start = (from = 0): void => {
    movie.src = formats[format];
    if (from > 0) movie.currentTime = from;
    play();
  };
  const change = (): void => {
    if (stalled) {
      const from = movie.currentTime;
      format = 0;
      start(from);
    } else if (movie.paused) play();
    else movie.pause();
  };
  const subtitles = (): void => {
    captions = !captions;
    cc.setAttribute('aria-pressed', String(captions));
    draw();
  };
  movie.addEventListener('playing', () => {
    gate.hidden = true;
    label(toggle, 'Pause', 'pause');
    wake();
    cancelAnimationFrame(frame);
    loop();
  }, options);
  movie.addEventListener('pause', () => {
    coat.pause();
    cancelAnimationFrame(frame);
    label(toggle, 'Play', 'play');
    wake();
  }, options);
  movie.addEventListener('error', () => {
    if (format + 1 < formats.length) {
      format++;
      start(movie.currentTime);
    } else {
      blocked('The film couldn’t load. You can still skip it.', true);
    }
  }, options);
  movie.addEventListener('ended', finish, options);
  movie.addEventListener('seeked', draw, options);
  movie.addEventListener('timeupdate', draw, options);
  movie.addEventListener('ratechange', () => { coat.playbackRate = movie.playbackRate; }, options);
  coat.addEventListener('error', () => {
    if (triedOtherCoat) return holdCoat();
    triedOtherCoat = true;
    loadCoat(1 - coatFormat);
  }, options);
  coat.addEventListener('loadeddata', draw, options);
  coat.addEventListener('seeked', draw, options);
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); finish(); }, options);
  dialog.addEventListener('pointermove', wake, options);
  dialog.addEventListener('focusin', wake, options);
  dialog.addEventListener('click', (event) => {
    if (event.target === movie || event.target === coat) {
      if (!dialog.classList.contains('fl-idle') || !matchMedia('(pointer: coarse)').matches) change();
    }
    if (event.detail && event.target instanceof Element && event.target.closest('button')) movie.focus({ preventScroll: true });
    wake();
  }, options);
  toggle.onclick = gateButton.onclick = change;
  skip.onclick = finish;
  mute.onclick = sound;
  cc.onclick = subtitles;
  full.onclick = screening.toggleFullscreen;
  seek.oninput = () => { movie.currentTime = Number(seek.value); draw(); wake(); };
  volume.oninput = () => { movie.muted = false; loudness(); wake(); };
  document.addEventListener('fullscreenchange', fullLabel, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) movie.pause(); }, options);

  // A stalled download must never trap the player between choosing a coat and reaching the island.
  let checked = -1;
  watchdog = window.setInterval(() => {
    if (!movie.paused && movie.currentTime === checked && gate.hidden) blocked('Playback stopped. Check your connection or skip the film.', true);
    checked = movie.currentTime;
  }, 10000);

  document.body.append(dialog);
  movie.tabIndex = -1;
  dialog.showModal();
  movie.focus({ preventScroll: true });
  label(toggle, 'Play', 'play');
  fullLabel();
  loudness();
  draw();
  start();

  return {
    finish,
    setPlatformMuted(muted) {
      screening.platformMuted = muted;
      loudness();
    },
    pause: () => movie.pause(),
    landing() {
      if (!opening || screening.replay) return;
      const seconds = movie.currentTime - LANDING;
      dialog.classList.toggle('fl-arriving', seconds >= 6.94 && !movie.paused);
      if (seconds < 6.5) {
        if (picture.style.opacity) picture.style.removeProperty('opacity');
        return;
      }
      // The sweep has turned to the game's bearing. Dissolve only the picture,
      // leaving captions, pause, scrubbing and the soundtrack uninterrupted.
      const t = Math.min(1, Math.max(0, (seconds - 6.85) / .37));
      picture.style.opacity = String(1 - t * t * (3 - 2 * t));
      return seconds;
    },
    keyDown(event): void {
      // This listener sits ahead of the game's own keyboard navigation. Leave Tab and native button activation intact.
      event.stopImmediatePropagation();
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      wake();
      if (event.code === 'Escape') { event.preventDefault(); finish(); return; }
      if (event.target instanceof HTMLInputElement && event.code.startsWith('Arrow')) return;
      if (event.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(event.code)) return;
      switch (event.code) {
        case 'Enter':
        case 'Space': if (!event.repeat) change(); break;
        case 'KeyC': if (!event.repeat) subtitles(); break;
        case 'KeyM': if (!event.repeat) sound(); break;
        case 'ArrowRight': movie.currentTime = Math.min(length, movie.currentTime + 5); break;
        case 'ArrowLeft': movie.currentTime = Math.max(0, movie.currentTime - 5); break;
        default: return;
      }
      event.preventDefault();
    },
  };
}
