/**
 * Browser boot. Everything that touches the DOM lives here or in
 * `look/` and `interface/`: it builds the world view, the UI and the sound, hands
 * them to the app, forwards keys and the mouse, and starts the frame loop.
 *
 * The look comes from `createWorldView()` in `look/index.ts` and the menus from
 * `createGameInterface()` in `interface/index.ts`. Both implement the
 * contracts in `client/contracts.ts`. This file never changes for a new look.
 */
import { mountFishing } from './interface/fishing.ts';
import { createAudioEngine } from './audio/index.ts';
import { createApp } from './client/app.ts';
import { createSilentAudio } from './client/contracts.ts';
import type { AudioEngine } from './client/contracts.ts';
import { parseDebugParameters } from './client/debug/parameters.ts';
import { downloadPostcard } from './interface/postcard.ts';
import { createGameInterface } from './interface/index.ts';
import { showFilm } from './interface/first-light/index.ts';
import type { Film } from './interface/first-light/index.ts';
import { installTripReading } from './interface/tripReading.ts';
import { withCastPictures } from './interface/cast-host.ts';
import { withGraphicsCardWarning } from './interface/graphics-card.ts';
import { rendererNameOfCanvas } from './look/graphics-card.ts';
import { drawCastSketches } from './look/cast-sketch.ts';
import { drawFinishes } from './look/finish-sketch.ts';
import { createWorldView } from './look/index.ts';
import { setLocalPlayerId } from './look/crew.ts';
import { CrewLobby } from './client/crewlobby.ts';
import { FeedbackDesk } from './client/feedback.ts';
import { FullscreenSwitch } from './client/fullscreen.ts';
import { buildFeedbackContext } from './client/viewmodels/feedback.ts';
import { GAME_VERSION } from './client/version.ts';
import { createFrameLoop } from './client/loop.ts';
import type { FrameLoop } from './client/loop.ts';
import type { SessionStorage } from './client/session.ts';
import { hostTabRoom, joinTabRoom } from './net/index.ts';
import { resolveFeedbackAddress } from './net/feedback.ts';
import { resolveRelayAddress } from './net/relay.ts';
import type { SocketLike } from './net/relay.ts';
import { STORAGE_KEYS } from './storagekeys.ts';
import { loadingStep } from './loading.ts';

/** Where the relay is, from the build (`vite.config.ts`). Empty: this build has no relay, and nothing below runs. */
declare const __PORTAGE_RELAY__: string;

// Start the handshake alongside the engine. The standalone site never loads the SDK.
const onOpenGame = import.meta.env.MODE === 'opengame';
const platform = onOpenGame ? import('@opengamehq/sdk').then(async ({ og }) => {
  await og.init();
  return og;
}).catch(() => null) : null;

/** Storage that forgets. The debug switches play in it, so real saves are never touched. */
function createMemoryStorage(): SessionStorage {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  };
}

/** `localStorage`, or memory when the browser blocks it. */
function browserStorage(): SessionStorage {
  try {
    window.localStorage.getItem(STORAGE_KEYS.probe);
    return window.localStorage;
  } catch {
    return { ...createMemoryStorage(), temporarySaves: true };
  }
}

const randomHex = (bytes: number): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, '0')).join('');

/**
 * This browser's secret for a room and a name: the same one every time, so
 * closing the window and joining again gets the same player back.
 */
function crewKey(room: string, name: string): string {
  const slot = `${STORAGE_KEYS.crewKeyPrefix}${room}.${name}`;
  try {
    const kept = window.localStorage.getItem(slot);
    if (kept) return kept;
    const made = randomHex(16);
    window.localStorage.setItem(slot, made);
    return made;
  } catch {
    return randomHex(16);
  }
}

/** The real sound engine, or silence if it cannot be built. The game never fails for want of sound. */
function createAudio(narration: HTMLAudioElement): AudioEngine {
  try {
    return createAudioEngine({ narration });
  } catch (error) {
    console.error('Portage: sound is off, the audio engine could not start.', error);
    return createSilentAudio();
  }
}

function boot(): void {
  loadingStep('code');
  const worldElement = document.querySelector<HTMLElement>('#world');
  const interfaceElement = document.querySelector<HTMLElement>('#interface');
  if (!worldElement || !interfaceElement) throw new Error('index.html is missing #world or #interface');

  const search = new URLSearchParams(window.location.search);
  // OpenGame's ?join= is a relay invite. The standalone debug switch uses a local tab channel.
  if (onOpenGame) search.delete('join');
  const parameters = parseDebugParameters(search.toString());
  // `?perf=1`: the performance readout. It plays in a storage that forgets, so saves and settings are never touched.
  const perf = new URLSearchParams(window.location.search).get('perf') === '1';
  // `?bench=1`: the bench (`bench/`), on the dev server or a build made with VITE_PORTAGE_BENCH=1. A normal build
  // has neither, so the test below is false there and the bundler leaves the bench out. It plays in a storage that forgets.
  const bench = (import.meta.env.DEV || import.meta.env.VITE_PORTAGE_BENCH === '1') && new URLSearchParams(window.location.search).get('bench') === '1';
  const worldView = createWorldView();
  // The pick screen shows the four of the cast (`interface/cast-host.ts`): the interface, with that added.
  // And the note on the menu and the join card when the browser draws without the graphics card (`interface/graphics-card.ts`).
  const gameInterface = withGraphicsCardWarning(withCastPictures(createGameInterface(drawFinishes), { draw: drawCastSketches }), () => ({
    rendererName: rendererNameOfCanvas(worldElement.querySelector('canvas')), userAgent: navigator.userAgent,
    forced: parameters.card, staged: parameters.shot !== null, driven: navigator.webdriver === true,
  }));
  // Silent, temporary roadmap sessions never change a player's saved games or sound settings.
  const fieldTest = search.get('fieldtest') === '1';
  const narration = new Audio();
  narration.muted = fieldTest;
  narration.preload = 'none';
  const audio = fieldTest ? createSilentAudio() : createAudio(narration);
  let platformPaused = false;
  let platformMuted = fieldTest;
  let loop: FrameLoop | null = null;

  const app = createApp({
    worldView,
    gameInterface,
    audio,
    storage: parameters.sandbox || perf || fieldTest ? createMemoryStorage() : browserStorage(),
    // The bench plays in a storage that forgets too: no save or setting of this browser is touched.
    ...(bench ? { storage: createMemoryStorage() } : {}),
    stats: () => loop?.stats ?? { framesPerSecond: 0, frameMilliseconds: 0, workMilliseconds: 0 },
    forceFrameRate: parameters.showFrameRate,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  });
  const session = app.session;
  const fishingPreview = parameters.shot === 'fishing' || parameters.shot === 'bank';
  const drawFishing = mountFishing(session, interfaceElement, fishingPreview);
  // The look draws its camera, prompts and marks for the player this screen plays. A guest learns who that is from the host.
  setLocalPlayerId(session.localPlayerId);
  session.subscribe((signal) => {
    if (signal.type === 'game_started') setLocalPlayerId(session.localPlayerId);
  });

  // `?host=ROOM`: every game this session plays is open to the other tabs of this site.
  if (parameters.host !== null) {
    const roomName = parameters.host;
    let room: { close(): void } | null = null;
    session.playerName = parameters.name;
    session.onShare = (link) => {
      room?.close();
      room = hostTabRoom(roomName, (transport) => link.accept(transport));
    };
  }

  // The relay: "Host a crew" and "Join a crew" in the lobby. Not with the tab switches, which share a game their own way.
  const relayAddress = __PORTAGE_RELAY__ && parameters.host === null && parameters.join === null
    ? resolveRelayAddress(__PORTAGE_RELAY__, window.location.origin) : null;
  if (relayAddress) {
    let link: ((code: string) => string | null) | undefined;
    const crew = new CrewLobby({
      session, address: relayAddress, pageAddress: window.location.origin + window.location.pathname,
      inviteLink: onOpenGame ? code => link?.(code) ?? null : undefined,
      open: (address, protocols) => new WebSocket(address, protocols) as unknown as SocketLike, storage: browserStorage(), invite: parameters.invite,
    });
    session.crew = crew;
    void platform?.then(og => {
      if (!og || parameters.sandbox) return;
      link = code => og.invite.link(code);
      const name = og.player.handle || crew.playerName || `Guest ${randomHex(2)}`;
      if (og.invite.code) crew.joinInvite(og.invite.code, name);
      else if (!crew.playerName && !crew.hosting && !session.guest) crew.setField('name', name);
    });
    // An invite link lands on the join card, with its code filled in.
    if (parameters.invite !== null && !parameters.sandbox) session.handleIntent({ type: 'open_panel', panel: 'crew_join' });
  }

  // A direct link to release notes still opens in the lobby. Crew links and staged games take precedence.
  if (window.location.hash === '#changelog' && !parameters.sandbox && !bench && !perf &&
      parameters.invite === null && parameters.join === null && parameters.host === null) {
    session.handleIntent({ type: 'open_panel', panel: 'changelog' });
  }

  // Feedback: a note for Luc, sent to the relay's store. In every build: with no relay the panel says it is off.
  session.feedback = new FeedbackDesk({
    address: onOpenGame ? null : resolveFeedbackAddress(__PORTAGE_RELAY__, window.location.origin), version: GAME_VERSION,
    fetch: (address, request) => window.fetch(address, request), storage: browserStorage(),
    context: () => buildFeedbackContext(session.game, session.settings, session.localPlayerId),
  });

  // Full screen: a line in the lobby menu and on the pause card. The browser's own Esc or F11 can leave it too, so on
  // every change nothing held carries across (`session.blur`). The view refits by the ResizeObserver below.
  session.fullscreen = new FullscreenSwitch(document);
  document.addEventListener('fullscreenchange', () => session.blur());

  worldView.mount(worldElement);
  loadingStep('world');
  // A screening owns the keyboard before the menu or game can act on it.
  let film: Film | null = null;
  let paintBehindFilm = false;
  let lastLanding: number | undefined;
  const screenFilm = (which: 'opening' | 'ending', replay: boolean, character = session.keptCharacter()): void => {
    if (film) return;
    session.blur();
    narration.pause();
    audio.suspend();
    paintBehindFilm = which === 'opening' && !replay;
    if (paintBehindFilm) session.crew?.setOpeningFilm(true);
    lastLanding = undefined;
    film = showFilm({
      film: which, character, volume: fieldTest ? 0 : session.settings.audio.master, replay, platformMuted,
      platformFullscreen: session.fullscreen === null,
      toggleFullscreen: () => session.fullscreen?.toggle(),
      finished: () => {
        film = null;
        if (which === 'opening' && !replay) session.crew?.setOpeningFilm(false);
        interfaceElement.style.removeProperty('opacity');
        session.blur();
        if (!document.hidden && !platformPaused && !platformMuted) audio.resume();
      },
    });
  };
  // Leave the real card underneath. It owns dismissal and saving, even if playback fails.
  session.subscribe((signal) => {
    if (signal.type === 'ending_reached' && !bench && !parameters.bot && session.isOpen('credits')) {
      screenFilm('ending', false);
    }
  });
  window.addEventListener('keydown', (event) => film?.keyDown(event), { capture: true });
  let savingPostcard = false;
  gameInterface.mount(interfaceElement, (intent) => {
    if (film || platformPaused) return;
    if (intent.type === 'save_postcard') {
      if (session.game && !savingPostcard) app.postcard = true;
      return;
    }
    if (intent.type === 'export_save') {
      const text = session.exportSave();
      if (!text) return;
      const download = document.createElement('a');
      download.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      download.download = `Portage-${Date.now()}.json`;
      download.click();
      setTimeout(() => URL.revokeObjectURL(download.href), 30_000);
      return;
    }
    if (intent.type === 'import_save') {
      const picker = document.createElement('input');
      picker.type = 'file';
      picker.accept = '.json,application/json';
      picker.onchange = async () => {
        const file = picker.files?.[0];
        if (!file) return;
        const text = file.size <= 4 * 1024 * 1024 ? await file.text().catch(() => '') : '';
        session.importSave(intent.slot, text);
      };
      picker.click();
      return;
    }
    if (intent.type === 'replay_intro' || intent.type === 'replay_outro') {
      if (session.isOpen('credits')) screenFilm(intent.type === 'replay_intro' ? 'opening' : 'ending', true);
      return;
    }
    const pick = intent.type === 'cast_confirm' && session.cast?.door.kind === 'new_game' ? session.cast.marked : null;
    session.handleIntent(intent);
    if (pick && session.game && !parameters.shot && !bench) screenFilm('opening', false, pick);
  });
  const reader = installTripReading(interfaceElement, () => fieldTest ? { ...session.settings.audio, master: 0 } : session.settings.audio, narration, {
    on: () => session.settings.audio.voices,
    set: (on) => session.handleIntent({ type: 'change_setting', setting: 'audio.voices', value: on }),
  });
  session.subscribe(signal => {
    if (signal.type === 'screen_changed') reader.stop();
    if (film || bench || perf || parameters.bot) return;
    if (signal.type === 'voice') reader.say(signal.line);
    if (signal.type === 'talk_left') reader.leaveTalk(signal.playerId);
  });

  const resize = (): void => {
    worldView.resize(worldElement.clientWidth, worldElement.clientHeight, window.devicePixelRatio || 1);
    lastLanding = undefined;
  };
  new ResizeObserver(resize).observe(worldElement);
  resize();
  loadingStep('interface');

  // --- Sound -------------------------------------------------------------------
  // Starting the sound engine costs one long frame. It starts on the first click or key anywhere, which
  // is in the lobby (a button there is not part of the world), so the long frame never lands in play.
  window.addEventListener('pointerdown', () => { if (!film) void audio.unlock(); }, { capture: true });

  // --- Keys -------------------------------------------------------------------
  const typingInControl = (event: KeyboardEvent): boolean =>
    event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement;

  window.addEventListener('keydown', (event) => {
    if (platformPaused) return;
    void audio.unlock();
    // Leave browser shortcuts alone.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const capturing = session.input.capture !== null;
    // A focused slider or picker keeps its own keys, except Esc.
    if (typingInControl(event) && !capturing && event.code !== 'Escape') return;
    if (event.code === 'KeyP' && !session.input.handlesKey(event.code) && !event.repeat && !film && !savingPostcard
        && session.game && !session.panels.stack.length && !session.tripPlan) {
      event.preventDefault();
      app.postcard = true;
      return;
    }
    if (session.fishing || session.input.handlesKey(event.code)) event.preventDefault();
    session.keyDown(event.code, event.repeat);
  });
  window.addEventListener('keyup', (event) => session.keyUp(event.code));
  window.addEventListener('blur', () => session.blur());
  // A hidden tab gets no display frames. A host goes on for its guests on a worker's tick instead.
  let ticker: Worker | null = null;
  let tickerFallback: number | null = null;
  let lastTick = 0;
  const tickUnseen = (): void => {
    const now = performance.now();
    const seconds = Math.min(Math.max(now - lastTick, 0) / 1000, 0.25);
    lastTick = now;
    if ((document.hidden || platformPaused) && session.host && session.crewed) app.frameUnseen(seconds);
  };
  const stopTicker = (): void => {
    ticker?.terminate();
    ticker = null;
    if (tickerFallback !== null) window.clearInterval(tickerFallback);
    tickerFallback = null;
  };
  const startTicker = (): void => {
    stopTicker();
    lastTick = performance.now();
    // If the worker cannot start, the page's own timer still ticks, slowly.
    const fallBack = (): void => {
      ticker = null;
      tickerFallback ??= window.setInterval(tickUnseen, 250);
    };
    try {
      ticker = new Worker(new URL('./client/ticker.worker.ts', import.meta.url), { type: 'module' });
      ticker.onmessage = tickUnseen;
      ticker.onerror = fallBack;
    } catch {
      fallBack();
    }
  };
  const followVisibility = (): void => {
    const hidden = document.hidden || platformPaused;
    app.setHidden(hidden);
    if (film || platformMuted) audio.suspend();
    if (hidden && session.host) startTicker();
    else stopTicker();
  };
  void platform?.then(og => {
    if (!og?.env.connected) return;
    // The surrounding page owns fullscreen in an embedded game.
    session.fullscreen = null;
    og.onPause(paused => {
      platformPaused = paused;
      if (paused) film?.pause();
      followVisibility();
    });
    og.audio.onHostMute(muted => {
      platformMuted = fieldTest || muted;
      film?.setPlatformMuted(platformMuted);
      if (platformMuted) audio.suspend();
      else if (!film && !platformPaused && !document.hidden) audio.resume();
    });
  });
  document.addEventListener('visibilitychange', followVisibility);
  window.addEventListener('pagehide', () => session.pageClosing());

  // --- Mouse: drag on the world to orbit, wheel to zoom ---------------------------
  let shoreTap: PointerEvent | null = null;
  worldElement.addEventListener('pointerdown', (event) => {
    shoreTap = event.isPrimary && event.button === 0 && session.shore ? event : null;
    worldElement.setPointerCapture(event.pointerId);
    session.input.pointerDown();
  });
  worldElement.addEventListener('pointermove', (event) => {
    if (shoreTap) {
      const x = event.clientX - shoreTap.clientX, y = event.clientY - shoreTap.clientY;
      if (Math.hypot(x, y) < 5) return;
      shoreTap = null;
      session.input.pointerMove(x, y);
    } else session.input.pointerMove(event.movementX, event.movementY);
  });
  const release = (event: PointerEvent): void => {
    session.input.pointerUp();
    if (event.type === 'pointerup' && event.pointerId === shoreTap?.pointerId && !film) {
      const rect = worldElement.getBoundingClientRect();
      app.tapShore((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, rect.width / rect.height);
    }
    shoreTap = null;
  };
  worldElement.addEventListener('pointerup', release);
  worldElement.addEventListener('pointercancel', release);
  worldElement.addEventListener('wheel', (event) => {
    event.preventDefault();
    session.input.wheel(event.deltaY);
  }, { passive: false });
  worldElement.addEventListener('contextmenu', (event) => event.preventDefault());

  // --- Loop -------------------------------------------------------------------
  let firstFrame = true;
  loop = createFrameLoop({
    clock: {
      requestFrame: (callback) => window.requestAnimationFrame(callback),
      cancelFrame: (handle) => window.cancelAnimationFrame(handle),
      now: () => performance.now(),
    },
    frame: (frameSeconds, dueSeconds) => {
      if (platformPaused && !firstFrame) return;
      if (film && !session.crewed) {
        // Warm one frame, then draw only the visible end of the move. Never
        // advance the simulation or keep redrawing a paused film.
        const landing = film.landing();
        if (paintBehindFilm || lastLanding !== landing) {
          paintBehindFilm = false;
          lastLanding = landing;
          app.frame(0, dueSeconds, landing);
          if (landing !== undefined) {
            const t = Math.min(1, Math.max(0, (landing - 7.23) / .69));
            interfaceElement.style.opacity = String(t * t * (3 - 2 * t));
          }
        }
        return;
      }
      // Keep an unattended preview at its fishing spot. Pressing cast resumes the world clock.
      const rod = fishingPreview && session.fishing;
      const atRest = rod && rod.phase === 'ready' && rod.elapsed > 30;
      app.frame(atRest ? 0 : frameSeconds, dueSeconds);
      drawFishing();
      if (app.postcard) {
        app.postcard = false;
        if (session.game) {
          savingPostcard = true;
          void downloadPostcard(worldElement.querySelector('canvas'), session.game, session.localPlayerId)
            .then(() => app.toasts.add({ text: 'Postcard ready.', tone: 'good' }))
            .catch(() => app.toasts.add({ text: 'Could not save the postcard. Try again.', tone: 'warning' }))
            .finally(() => { savingPostcard = false; });
        }
      }
      if (firstFrame) {
        // The loop first samples the display rate. Wait for an actual draw, then a chance to paint it.
        firstFrame = false;
        loadingStep('frame');
        window.requestAnimationFrame(() => {
          loadingStep('ready');
          void platform?.then(og => og?.ready());
        });
      }
    },
    frameRateCap: () => session.settings.graphics.fpsCap,
  });

  const start = (): void => {
    // A handle for the console and for browser tests.
    (window as unknown as { portage: unknown }).portage = { app, session, worldView, loop, followVisibility, cast: gameInterface.cast };
    loop?.start();
    if (perf) void import('./client/debug/index.ts').then((debug) => debug.runPerfReadout(app, worldView, loop));
    if (bench) void import('./bench/index.ts').then((benchPage) => benchPage.installBench({ app, worldView, worldElement, interfaceElement }));
    // `?join=ROOM&name=...`: ask the host tab for a seat. The lobby shows until it answers.
    if (parameters.join !== null) {
      // A tester's door: no pick screen. It joins as whoever this browser last picked, or the first of the cast.
      session.joinGame(joinTabRoom(parameters.join, randomHex(8)), { name: parameters.name, key: crewKey(parameters.join, parameters.name), character: session.keptCharacter() });
    }
  };

  if (parameters.sandbox || parameters.speed !== 1) {
    void import('./client/debug/index.ts').then((debug) => {
      debug.applyDebugParameters(app, parameters);
      start();
    });
  } else {
    start();
  }
}

// The entry loads asynchronously so the loading screen can animate while WebKit fetches it.
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
else boot();
