/**
 * The country room (`/viewer.html?room=country`): the whole lake country as the game draws it, with a free camera
 * to fly round it, a "go to" list, and (on the dev server only) pins dropped with a click.
 *
 * It draws with the game's own world view (`InkWashWorldView`): the same ground tiles, forest, places, water, sky,
 * pen and paper, on a game state staged for it. Nothing is redrawn here. The state is a new game held at noon in
 * clear weather and paused, so nothing moves by itself: the picture changes only when the camera does.
 *
 * What the room changes in the world view, through one narrow cast (`WorldInside`), so a camera high over the country
 * sees all of it: every place is drawn however far off (the game stops at 1700 m), the far plane, the sky's dome and
 * the water's sheet grow with the camera's height, and the mist thins with height (the game's own at the ground).
 * Near the ground every one of them is the game's. The crew and the canoe are not drawn.
 *
 * The pins (`pins.ts`) load only on the dev server (`import.meta.env.DEV`): a build has no pin code, and its on-screen
 * words name no pins. The beta's published copy (`rooms.ts`, COUNTRY_ONLY) is such a build: the country, read-only.
 */
import * as THREE from 'three';
import '../interface/fonts.css';
import '../interface/theme.css';
import './viewer.css';
import './country.css';
import { COUNTRY_BOX } from '../sim/country.ts';
import { createGame } from '../sim/index.ts';
import type { GameState } from '../sim/index.ts';
import { TUNING } from '../data/tuning.ts';
import { InkWashWorldView } from '../look/world-view.ts';
import { GU } from '../look/b2/palette.js';
import { mistDensity } from '../look/daylight.ts';
import { THINNEST_MIST } from '../look/weather.ts';
import { createDefaultSettings } from '../settings/index.ts';
import { paperTexture } from '../interface/paper.ts';
import { COUNTRY_ONLY, ROOMS, TOOLS } from './rooms.ts';
import { FIELD_OF_VIEW, FRAMINGS, clampFlight, crossLevel, dragLook, fly, flightFromText, flightText, frameSpot, pickSurface, poseOf, wheelToward } from './flight.ts';
import type { Flight, FlightInput, Framing } from './flight.ts';
import { MARK_GROUPS, countryMarks, spotFacts, surfaceAt } from './marks.ts';
import type { Mark, SpotFacts } from './marks.ts';
import { walk, walkStart, walkerAt } from './walk.ts';
import { mountBoard } from './boardview.ts';

/** A spot in the world, metres. */
export interface Spot {
  x: number;
  y: number;
  z: number;
}

/** What the pin panel (`pins.ts`) is given of the room. */
export interface CountryRoom {
  /** `?book=<name>`: the pins go to that book instead of the main one (the browser test's). */
  readonly book: string | null;
  /** The panel's place on the page, and the layer over the picture for marks. */
  readonly side: HTMLElement;
  readonly overlay: HTMLElement;
  flight(): Flight;
  /** Cut to this camera (no glide). */
  jump(flight: Flight): void;
  /** Where a world spot is on the stage, CSS pixels from its top left, or null behind the camera. */
  project(spot: Spot): { x: number; y: number } | null;
  /** The next frame, drawn now, copied with the spot marked: the pin's picture. */
  capture(spot: Spot, label: string): Promise<Blob | null>;
  /** A click on the ground (not a drag). Set by the pin panel. */
  onPick: ((spot: Spot, facts: SpotFacts) => void) | null;
  /** Called after every frame is drawn, to move marks. */
  readonly afterDraw: (() => void)[];
  /** Draw a frame soon. */
  redraw(): void;
  /** Say something under the picture for a moment. */
  say(text: string): void;
}

/** The camera's mode (the map board's top bar): flying free over the country, choosing a spot to walk from, or walking. */
export type RoomMode = 'overview' | 'pick' | 'walk';

/** What the map board (`boardview.ts`) is given of the room. */
export interface BoardRoom {
  readonly stage: HTMLElement;
  readonly overlay: HTMLElement;
  readonly afterDraw: (() => void)[];
  /** Called when the mode or the names change, by a key or a button. */
  readonly changed: (() => void)[];
  project(spot: Spot): { x: number; y: number } | null;
  flight(): Flight;
  redraw(): void;
  say(text: string): void;
  mode(): RoomMode;
  /** The whole country from high up: leaves Walk. */
  overview(): void;
  /** The next click on the ground picks where to walk from. */
  pickWalk(): void;
  namesShown(): boolean;
  setNames(on: boolean): void;
}

/** The cast: the parts of the world view the room sizes for a high camera. Each one is the game's own object. */
interface WorldInside {
  camera: THREE.PerspectiveCamera;
  sky: { mesh: THREE.Mesh } | null;
  water: { mesh: THREE.Mesh } | null;
  islands: { group: THREE.Object3D }[];
  heroes: THREE.Group;
  heroPass: boolean;
  cull(): void;
  post: { uniforms: { uFrame: { value: number } } } | null;
}

type Mist = 'height' | 'game';

const KEYS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'], up: ['KeyE', 'PageUp'], down: ['KeyQ', 'PageDown'],
  turnLeft: ['ArrowLeft'], turnRight: ['ArrowRight'], lookUp: ['ArrowUp'], lookDown: ['ArrowDown'],
} as const;

/** Pins are the dev server's alone. In a build this is false, so every pin word below falls out of the built files. */
const PINS: boolean = import.meta.env.DEV;

/** What the key strip under the picture says: every key the room answers. */
export const KEY_HELP: [string, string][] = [
  ['W A S D', 'fly'],
  ['E Q', 'up, down'],
  ['Arrows', 'turn, look up and down'],
  ['Shift', 'four times as fast'],
  ['Alt', 'a fifth as fast'],
  ['Drag', 'look round'],
  ['Right drag', 'move the map'],
  ['Wheel', 'toward the pointer, or back'],
  ['Click', PINS ? 'drop a pin (dev server)' : 'name the spot'],
  ['O', 'overview'],
  ['N', 'names'],
  ['M', 'mist'],
  ['/', 'find a spot'],
  ['Esc', PINS ? 'leave Walk; let go of a pin' : 'leave Walk'],
];

/** The key strip in Walk: only the keys a walker's eye answers (E, Q, the wheel and a right drag do nothing there). */
export const WALK_KEY_HELP: [string, string][] = [
  ['W A S D', 'walk'],
  ['Arrows', 'turn, look up and down'],
  ['Shift', 'run'],
  ['Alt', 'a quarter as fast'],
  ['Drag', 'look round'],
  ['Click', PINS ? 'drop a pin (dev server)' : 'name the spot'],
  ['O', 'overview'],
  ['N', 'names'],
  ['M', 'mist'],
  ['/', 'find a spot'],
  ['Esc', 'leave Walk'],
];

const keyItems = (help: [string, string][]): string => help.map(([key, does]) => `<li><kbd>${key}</kbd> ${does}</li>`).join('');

const DUE = 1 / 60;
const query = <T extends Element>(root: ParentNode, selector: string): T => {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`The page is missing ${selector}`);
  return found;
};
function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const metres = (value: number): string => `${value.toFixed(Math.abs(value) >= 100 ? 0 : 1)} m`;

/** The game held still at noon, clear, for the world view to draw. */
function stagedState(): GameState {
  const state = createGame(7, { crew: 1 });
  state.time = 12 * TUNING.time.hourSeconds;
  Object.assign(state.weather, { kind: 'clear', nextKind: 'clear', secondsRemaining: 1e9, nextSeconds: 1e9, stormLevel: 0, windSpeed: 0.5, windTarget: 0.5, windTurn: 0, stormWarned: false });
  for (const player of state.players) player.mode = 'foot';
  return state;
}

class Country implements CountryRoom, BoardRoom {
  readonly book: string | null;
  readonly side: HTMLElement;
  readonly overlay: HTMLElement;
  readonly afterDraw: (() => void)[] = [];
  readonly changed: (() => void)[] = [];
  readonly stage: HTMLElement;
  onPick: ((spot: Spot, facts: SpotFacts) => void) | null = null;

  private readonly root: HTMLElement;
  private readonly host: HTMLElement;
  private readonly canvasHost: HTMLElement;
  private readonly readout: HTMLElement;
  private readonly under: HTMLElement;
  private readonly caption: HTMLElement;
  private readonly world = new InkWashWorldView();
  private readonly inside: WorldInside;
  private readonly state = stagedState();
  private readonly eye = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 16 / 9, 0.3, 40_000);
  private readonly ray = new THREE.Raycaster();
  private readonly marks = countryMarks();
  private readonly names: { mark: Mark; node: HTMLElement; y: number }[] = [];
  private flightNow: Flight;
  private mist: Mist = 'height';
  private showNames = true;
  private modeNow: RoomMode = 'overview';
  private held = new Set<string>();
  private fast = false;
  private slow = false;
  private scheduled = false;
  private flying = false;
  private lastFrameAt = 0;
  private frames = 0;
  private failure = '';
  private captureWanted: { spot: Spot; label: string; done: (blob: Blob | null) => void } | null = null;
  private drag: { id: number; button: number; x: number; y: number; moved: boolean; grab: Spot | null } | null = null;
  private pointer: { x: number; y: number } | null = null;
  private addressTimer = 0;
  private sayTimer = 0;
  /** Frame times while flying, milliseconds: the gap between frames, and the work of one. */
  private readonly gaps: number[] = [];
  private readonly works: number[] = [];
  private lastPick: (Spot & { facts: SpotFacts }) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    const search = new URLSearchParams(window.location.search);
    const book = search.get('book');
    this.book = book && /^[a-z0-9-]{1,32}$/.test(book) ? book : null;
    root.classList.add('vw', 'iw', 'cr');
    root.style.setProperty('--iw-tex', `url(${paperTexture()})`);
    root.insertAdjacentHTML('beforeend', this.skeleton());
    this.host = query(root, '.cr-stage');
    this.stage = this.host;
    this.canvasHost = query(root, '.cr-canvas');
    this.overlay = query(root, '.cr-overlay');
    this.side = query(root, '.cr-side');
    this.readout = query(root, '.cr-readout');
    this.under = query(root, '.cr-under');
    this.caption = query(root, '.cr-caption');
    this.inside = this.world as unknown as WorldInside;

    const box = this.host.getBoundingClientRect();
    this.world.applyGraphicsSettings(createDefaultSettings().graphics);
    this.world.showStage('game');
    this.world.mount(this.canvasHost);
    this.world.resize(Math.max(1, box.width), Math.max(1, box.height), window.devicePixelRatio || 1);
    this.prepareWorld();

    const overview = this.marks.find((mark) => mark.id === 'overview') as Mark;
    this.flightNow = clampFlight(flightFromText(search.get('at')) ?? this.framingOf(overview), COUNTRY_BOX, surfaceAt);
    this.buildList();
    this.buildNames();
    this.bind();
    new ResizeObserver(() => this.resize()).observe(this.host);
    this.redraw();
  }

  // --- The page ----------------------------------------------------------------------------------------------------

  private skeleton(): string {
    const rooms = ROOMS.map((room) => `<a class="iw-tab${room.id === 'country' ? ' iw-on' : ''}" href="${room.href}" title="${room.note}"${room.id === 'country' ? ' aria-current="page"' : ''}>${room.label}</a>`).join('');
    const tools = TOOLS.map((tool) => `<a class="vw-link" href="${tool.href}" title="${tool.note}">${tool.label}</a>`).join('');
    const keys = keyItems(KEY_HELP);
    return `
      <header class="vw-bar">
        <div class="vw-brand"><span class="vw-logo">Portage</span><span class="vw-sub">${COUNTRY_ONLY ? 'beta map' : 'workshop'}</span></div>
        <nav class="vw-rooms" aria-label="Rooms">${rooms}</nav>
        <nav class="vw-tools" aria-label="Tools">${tools}</nav>
      </header>
      <main class="cr-main">
        <section class="cr-goto iw-paper" aria-label="Go to">
          <i class="iw-tape iw-a"></i>
          <h2>Go to</h2>
          <label class="vw-find"><span>Search</span><input class="cr-search" type="search" placeholder="landing, c-p3, spawn…" autocomplete="off" spellcheck="false"></label>
          <div class="cr-marks" role="group" aria-label="Places, landings, trail ends, the spawn and the goal"></div>
        </section>
        <section class="cr-centre" aria-label="The country">
          <div class="cr-stage" tabindex="0" role="application" aria-label="The lake country. Fly with W A S D, E and Q; drag to look; ${PINS ? 'click the ground to pin it' : 'click the ground to name the spot'}.">
            <div class="cr-canvas"></div>
            <div class="cr-overlay" aria-hidden="true"></div>
          </div>
          <p class="cr-readout" aria-live="off"></p>
          <p class="cr-under" aria-live="off"></p>
          <ul class="cr-keys" aria-label="Keys">${keys}</ul>
          <p class="cr-caption" aria-live="polite"></p>
        </section>
        <aside class="cr-side iw-paper" aria-label="${PINS ? 'Pins' : 'About this map'}"><i class="iw-tape iw-b"></i></aside>
      </main>`;
  }

  private buildList(): void {
    const list = query<HTMLElement>(this.root, '.cr-marks');
    for (const group of MARK_GROUPS) {
      const members = this.marks.filter((mark) => mark.kind === group.kind || (group.kind === 'spawn' && mark.kind === 'goal'));
      if (members.length === 0) continue;
      const section = make('section', 'cr-group');
      const heading = make('h3');
      heading.append(make('span', '', group.label), make('small', 'vw-n', String(members.length)));
      section.append(heading);
      for (const mark of members) {
        const button = make('button', 'cr-mark');
        button.type = 'button';
        button.dataset.id = mark.id;
        button.append(make('span', 'cr-mark-name', mark.label), make('small', 'cr-mark-note', mark.note));
        button.title = `${mark.label}: x ${mark.x.toFixed(1)}, z ${mark.z.toFixed(1)}`;
        button.addEventListener('click', () => this.goTo(mark.id));
        section.append(button);
      }
      list.append(section);
    }
    const search = query<HTMLInputElement>(this.root, '.cr-search');
    search.addEventListener('input', () => {
      const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
      for (const button of list.querySelectorAll<HTMLButtonElement>('.cr-mark')) {
        const text = `${button.textContent} ${button.dataset.id}`.toLowerCase();
        button.hidden = !words.every((word) => text.includes(word));
      }
      for (const section of list.querySelectorAll<HTMLElement>('.cr-group')) section.hidden = section.querySelectorAll('.cr-mark:not([hidden])').length === 0;
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        list.querySelector<HTMLButtonElement>('.cr-mark:not([hidden])')?.click();
        this.host.focus({ preventScroll: true });
      } else if (event.key === 'Escape') {
        search.value = '';
        search.dispatchEvent(new Event('input'));
        this.host.focus({ preventScroll: true });
      }
    });
  }

  /** The places' names, as small labels over the picture. Not the game's own tags: those wait until a place is charted. */
  private buildNames(): void {
    for (const mark of this.marks) {
      if (mark.kind !== 'place' && mark.kind !== 'spawn' && mark.kind !== 'goal') continue;
      const node = make('span', `cr-name cr-name-${mark.kind}`, mark.label);
      this.overlay.append(node);
      this.names.push({ mark, node, y: surfaceAt(mark.x, mark.z) + 12 });
    }
  }

  private framingOf(mark: Mark): Flight {
    const framing: Framing = mark.kind === 'overview' ? FRAMINGS.overview : mark.kind === 'place' || mark.kind === 'lake' ? FRAMINGS.place : FRAMINGS.spot;
    return frameSpot(mark.x, mark.z, mark.kind === 'overview' ? 0 : surfaceAt(mark.x, mark.z), framing);
  }

  goTo(id: string): void {
    const mark = this.marks.find((candidate) => candidate.id === id);
    if (!mark) return;
    this.setMode('overview');
    this.jump(this.framingOf(mark));
    this.say(`At ${mark.label}.`);
    for (const button of this.root.querySelectorAll<HTMLButtonElement>('.cr-mark')) {
      if (button.dataset.id === id) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  // --- The world view, sized for a camera high over the country ---------------------------------------------------

  private prepareWorld(): void {
    const inside = this.inside;
    // Nobody is in the country: the crew and the canoe are not drawn, in the world's passes or their own.
    inside.heroes.visible = false;
    inside.heroPass = false;
    // The game draws a place up to 1700 m off. Here every place is drawn: their far trees, never their loot (the game's own rules).
    const gameCull = inside.cull.bind(this.world);
    inside.cull = () => {
      gameCull();
      for (const island of inside.islands) island.group.visible = true;
    };
  }

  /** Grow the far plane, the sky and the water with the camera's height. At the ground every one is the game's. */
  private sizeForHeight(heightOverGround: number): void {
    const inside = this.inside;
    const high = Math.max(0, heightOverGround);
    const far = 1700 + high * 8;
    inside.camera.far = far;
    inside.camera.near = Math.max(0.3, high * 0.02);
    inside.camera.updateProjectionMatrix();
    inside.sky?.mesh.scale.setScalar(Math.max(1, (far * 0.85) / 1300));
    // The water's sheet reaches about 2.4 km round the camera (b2/water.js): wider from high up, where its waves are too small to see.
    const spread = Math.max(1, high / 300);
    inside.water?.mesh.scale.set(spread, 1, spread);
    // The game's mist at the ground, thinning as the camera climbs, so the whole country shows from high up.
    const visibility = this.mist === 'game' ? THINNEST_MIST : THINNEST_MIST + high * 12;
    GU.uFogDensity.value = mistDensity(visibility);
  }

  // --- Drawing ---------------------------------------------------------------------------------------------------

  redraw(): void {
    if (this.scheduled) return;
    this.scheduled = true;
    requestAnimationFrame((now) => this.frame(now));
  }

  private input(): FlightInput {
    const held = (codes: readonly string[]): number => (codes.some((code) => this.held.has(code)) ? 1 : 0);
    return {
      forward: held(KEYS.forward) - held(KEYS.back),
      right: held(KEYS.right) - held(KEYS.left),
      up: held(KEYS.up) - held(KEYS.down),
      turn: held(KEYS.turnRight) - held(KEYS.turnLeft),
      look: held(KEYS.lookUp) - held(KEYS.lookDown),
      fast: this.fast,
      slow: this.slow,
    };
  }

  private frame(now: number): void {
    this.scheduled = false;
    const input = this.input();
    const moving = input.forward !== 0 || input.right !== 0 || input.up !== 0 || input.turn !== 0 || input.look !== 0;
    const seconds = this.flying ? Math.min(0.1, (now - this.lastFrameAt) / 1000) : DUE;
    if (this.flying && moving) {
      this.gaps.push(now - this.lastFrameAt);
      if (this.gaps.length > 600) this.gaps.shift();
    }
    if (moving) this.flightNow = this.modeNow === 'walk' ? walk(this.flightNow, input, seconds) : fly(this.flightNow, input, seconds, COUNTRY_BOX, surfaceAt);
    const started = performance.now();
    this.draw(this.flying ? seconds : DUE, now);
    if (moving) {
      this.works.push(performance.now() - started);
      if (this.works.length > 600) this.works.shift();
    }
    this.lastFrameAt = now;
    this.flying = moving;
    if (moving) this.redraw();
    else this.touchAddress();
  }

  private draw(seconds: number, now: number): void {
    const flight = this.flightNow;
    const ground = surfaceAt(flight.x, flight.z);
    // The one the world view follows stands under the camera, so the water and the ground's near tiles are where the eye is.
    const local = this.state.players[0];
    local.position = { x: flight.x, y: ground, z: flight.z };
    try {
      this.world.sync(this.state, { frameSeconds: seconds, dueSeconds: DUE, simulatedSeconds: 0, elapsedSeconds: now / 1000, paused: true, panelOpen: false, trackedQuestTarget: null });
      this.sizeForHeight(flight.y - ground);
      const pose = poseOf(flight);
      this.world.render(pose);
      this.placeEye();
      if (this.captureWanted) this.finishCapture(this.captureWanted);
      this.captureWanted = null;
    } catch (error) {
      this.failure = error instanceof Error ? error.message : String(error);
      console.error(`The country room could not draw: ${this.failure}`);
    }
    this.frames += 1;
    this.host.dataset.frame = String(this.frames);
    this.placeNames();
    for (const after of this.afterDraw) after();
    this.describe();
  }

  /** The room's own copy of the camera, for pointing and for placing labels. */
  private placeEye(): void {
    const pose = poseOf(this.flightNow);
    const box = this.host.getBoundingClientRect();
    this.eye.aspect = Math.max(1, box.width) / Math.max(1, box.height);
    this.eye.fov = pose.fieldOfView;
    this.eye.position.set(pose.position.x, pose.position.y, pose.position.z);
    this.eye.lookAt(pose.target.x, pose.target.y, pose.target.z);
    this.eye.updateProjectionMatrix();
    this.eye.updateMatrixWorld(true);
  }

  project(spot: Spot): { x: number; y: number } | null {
    const point = new THREE.Vector3(spot.x, spot.y, spot.z);
    const local = point.clone().applyMatrix4(this.eye.matrixWorldInverse);
    if (local.z > -0.05) return null;
    point.project(this.eye);
    const box = this.host.getBoundingClientRect();
    return { x: ((point.x + 1) / 2) * box.width, y: ((1 - point.y) / 2) * box.height };
  }

  private placeNames(): void {
    const box = this.host.getBoundingClientRect();
    const flight = this.flightNow;
    // Names far off crowd the horizon: a name shows within 900 m, or three times the camera's height.
    const reach = Math.max(900, 3 * (flight.y - surfaceAt(flight.x, flight.z)));
    for (const name of this.names) {
      const near = Math.hypot(name.mark.x - flight.x, name.mark.z - flight.z) < reach;
      const at = this.showNames && near ? this.project({ x: name.mark.x, y: name.y, z: name.mark.z }) : null;
      const shown = at !== null && at.x > -40 && at.y > -20 && at.x < box.width + 40 && at.y < box.height + 20;
      name.node.hidden = !shown;
      if (shown) name.node.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    }
  }

  private describe(): void {
    const flight = this.flightNow;
    const ground = surfaceAt(flight.x, flight.z);
    const degrees = (radians: number): string => `${((radians * 180) / Math.PI).toFixed(0)}°`;
    this.readout.textContent = `${this.modeNow === 'walk' ? 'Walking: ' : ''}Camera x ${flight.x.toFixed(1)}, z ${flight.z.toFixed(1)}, ${metres(flight.y - ground)} over the ground, facing ${degrees(flight.yaw)}, ${flight.pitch < 0 ? `looking ${degrees(-flight.pitch)} down` : `looking ${degrees(flight.pitch)} up`} · mist ${this.mist === 'game' ? 'as the game' : 'thinning with height'} · names ${this.showNames ? 'on' : 'off'}`;
    this.host.dataset.x = flight.x.toFixed(2);
    this.host.dataset.z = flight.z.toFixed(2);
  }

  private resize(): void {
    const box = this.host.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return;
    this.world.resize(box.width, box.height, window.devicePixelRatio || 1);
    this.redraw();
  }

  // --- The picture -------------------------------------------------------------------------------------------------

  capture(spot: Spot, label: string): Promise<Blob | null> {
    return new Promise((resolve) => {
      this.captureWanted = { spot, label, done: resolve };
      this.redraw();
    });
  }

  /** Copied straight after the frame is drawn, while its pixels are still there. At most 1600 pixels across. */
  private finishCapture(wanted: { spot: Spot; label: string; done: (blob: Blob | null) => void }): void {
    const source = this.canvasHost.querySelector('canvas');
    if (!source) return wanted.done(null);
    const scale = Math.min(1, 1600 / source.width);
    const copy = document.createElement('canvas');
    copy.width = Math.round(source.width * scale);
    copy.height = Math.round(source.height * scale);
    const context = copy.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage(source, 0, 0, copy.width, copy.height);
    const at = this.project(wanted.spot);
    if (at) {
      const box = this.host.getBoundingClientRect();
      const x = (at.x / box.width) * copy.width;
      const y = (at.y / box.height) * copy.height;
      drawPinMark(context, x, y, wanted.label, Math.max(1, copy.width / 1100));
    }
    copy.toBlob((blob) => wanted.done(blob), 'image/png');
  }

  // --- Input -------------------------------------------------------------------------------------------------------

  /** The ray under a point of the stage, CSS pixels. */
  private rayAt(x: number, y: number): { origin: Spot; direction: Spot } {
    const box = this.host.getBoundingClientRect();
    this.placeEye();
    this.ray.setFromCamera(new THREE.Vector2((x / box.width) * 2 - 1, 1 - (y / box.height) * 2), this.eye);
    const { origin, direction } = this.ray.ray;
    return { origin: { x: origin.x, y: origin.y, z: origin.z }, direction: { x: direction.x, y: direction.y, z: direction.z } };
  }

  /** The ground or water under a point of the stage, or null for the sky. */
  pickAt(x: number, y: number): Spot | null {
    const ray = this.rayAt(x, y);
    const hit = pickSurface(ray.origin, ray.direction, surfaceAt);
    return hit ? { x: hit.x, y: hit.y, z: hit.z } : null;
  }

  private local(event: { clientX: number; clientY: number }): { x: number; y: number } {
    const box = this.host.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private bind(): void {
    const host = this.host;
    const typing = (): boolean => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement || document.activeElement instanceof HTMLSelectElement;
    window.addEventListener('keydown', (event) => {
      this.fast = event.shiftKey;
      this.slow = event.altKey;
      if (typing() || event.metaKey || event.ctrlKey) return;
      const flyKey = Object.values(KEYS).some((codes) => (codes as readonly string[]).includes(event.code));
      if (flyKey) {
        event.preventDefault();
        if (!this.held.has(event.code)) {
          this.held.add(event.code);
          this.redraw();
        }
        return;
      }
      switch (event.code) {
        case 'KeyO': this.goTo('overview'); break;
        case 'KeyN': this.setNames(!this.showNames); break;
        case 'Escape':
          if (this.modeNow === 'walk') this.overview();
          else if (this.modeNow === 'pick') { this.setMode('overview'); this.say('Still in Overview.'); }
          break;
        case 'KeyM': this.mist = this.mist === 'game' ? 'height' : 'game'; this.redraw(); break;
        case 'Slash': event.preventDefault(); query<HTMLInputElement>(this.root, '.cr-search').focus(); break;
        default: break;
      }
    });
    window.addEventListener('keyup', (event) => {
      this.fast = event.shiftKey;
      this.slow = event.altKey;
      this.held.delete(event.code);
    });
    window.addEventListener('blur', () => this.held.clear());

    host.addEventListener('contextmenu', (event) => event.preventDefault());
    host.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.button !== 2 && event.button !== 1) return;
      const at = this.local(event);
      const grab = event.button === 0 ? null : this.pickAt(at.x, at.y);
      this.drag = { id: event.pointerId, button: event.button, x: event.clientX, y: event.clientY, moved: false, grab };
      host.setPointerCapture(event.pointerId);
      host.focus({ preventScroll: true });
    });
    host.addEventListener('pointermove', (event) => {
      this.pointer = this.local(event);
      const drag = this.drag;
      if (!drag || event.pointerId !== drag.id) {
        this.hover();
        return;
      }
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      if (drag.button === 0) {
        this.flightNow = dragLook(this.flightNow, dx, dy);
      } else if (drag.grab && this.modeNow !== 'walk') {
        // The spot grabbed stays under the pointer: the camera moves the other way.
        const ray = this.rayAt(this.pointer.x, this.pointer.y);
        const now = crossLevel(ray.origin, ray.direction, drag.grab.y);
        if (now) this.flightNow = clampFlight({ ...this.flightNow, x: this.flightNow.x + drag.grab.x - now.x, z: this.flightNow.z + drag.grab.z - now.z }, COUNTRY_BOX, surfaceAt);
      }
      drag.x = event.clientX;
      drag.y = event.clientY;
      this.redraw();
    });
    const end = (event: PointerEvent): void => {
      const drag = this.drag;
      if (!drag || drag.id !== event.pointerId) return;
      this.drag = null;
      if (!drag.moved && drag.button === 0 && event.type === 'pointerup') this.click(this.local(event));
      this.touchAddress();
    };
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
    host.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.under.textContent = '';
    });
    host.addEventListener('wheel', (event) => {
      event.preventDefault();
      // A walker's eye stays at a walker's height: the wheel does nothing in Walk.
      if (this.modeNow === 'walk') return;
      const at = this.local(event);
      const hit = this.pickAt(at.x, at.y);
      const lines = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaMode === 2 ? event.deltaY * 400 : event.deltaY;
      this.flightNow = clampFlight(wheelToward(this.flightNow, hit, -lines / 100), COUNTRY_BOX, surfaceAt);
      this.redraw();
      this.touchAddress();
    }, { passive: false });
  }

  private hover(): void {
    if (!this.pointer) return;
    const spot = this.pickAt(this.pointer.x, this.pointer.y);
    if (!spot) {
      this.under.textContent = 'Under the pointer: sky';
      return;
    }
    const facts = spotFacts(spot.x, spot.z);
    this.under.textContent = `Under the pointer: x ${spot.x.toFixed(2)}, z ${spot.z.toFixed(2)}, ${facts.afloat ? `water over a ${metres(-facts.ground)} deep bed` : `ground ${metres(facts.ground)}`} · near ${facts.placeName} (${facts.placeGap <= 0 ? 'on its ground' : `${metres(facts.placeGap)} off`}) · lake ${facts.lakeId} (${facts.lakeGap < 0 ? `${metres(-facts.lakeGap)} from the shore` : `${metres(facts.lakeGap)} inland`})`;
  }

  private click(at: { x: number; y: number }): void {
    const spot = this.pickAt(at.x, at.y);
    if (!spot) {
      this.say('That is the sky: click the ground or the water.');
      return;
    }
    if (this.modeNow === 'pick') {
      this.walkFrom(spot);
      return;
    }
    const facts = spotFacts(spot.x, spot.z);
    this.lastPick = { ...spot, facts };
    if (this.onPick) this.onPick(spot, facts);
    else this.say(`x ${spot.x.toFixed(2)}, z ${spot.z.toFixed(2)}, near ${facts.placeName}.`);
  }

  jump(flight: Flight): void {
    this.flightNow = clampFlight(flight, COUNTRY_BOX, surfaceAt);
    this.redraw();
    this.touchAddress();
  }

  flight(): Flight {
    return { ...this.flightNow };
  }

  // --- The map board's modes ------------------------------------------------------------------------------------

  mode(): RoomMode {
    return this.modeNow;
  }

  private setMode(mode: RoomMode): void {
    if (mode === this.modeNow) return;
    this.modeNow = mode;
    this.host.dataset.mode = mode;
    query<HTMLElement>(this.root, '.cr-keys').innerHTML = keyItems(mode === 'walk' ? WALK_KEY_HELP : KEY_HELP);
    for (const listener of this.changed) listener();
  }

  overview(): void {
    this.goTo('overview');
  }

  pickWalk(): void {
    this.setMode('pick');
    this.say('Walk: click the ground to walk from there. Esc stays in Overview.');
  }

  /** Down to a walker's eye at the nearest spot a walker may stand (the game's foot rules), or say there is none. */
  walkFrom(spot: Spot): void {
    const start = walkStart(spot.x, spot.z);
    if (!start) {
      this.say('No ground to stand on there: click land, or the shore.');
      return;
    }
    this.setMode('walk');
    this.jump(walkerAt(start.x, start.z, this.flightNow.yaw));
    this.say('Walking. W A S D to walk, Shift to run, drag to look round. Esc: back to the overview.');
  }

  namesShown(): boolean {
    return this.showNames;
  }

  setNames(on: boolean): void {
    if (on === this.showNames) return;
    this.showNames = on;
    this.redraw();
    for (const listener of this.changed) listener();
  }

  say(text: string): void {
    window.clearTimeout(this.sayTimer);
    this.caption.textContent = text;
    this.sayTimer = window.setTimeout(() => {
      this.caption.textContent = '';
    }, 6000);
  }

  private touchAddress(): void {
    window.clearTimeout(this.addressTimer);
    this.addressTimer = window.setTimeout(() => {
      const search = new URLSearchParams(window.location.search);
      // The beta's copy is the country room alone: its address needs no room.
      if (!COUNTRY_ONLY) search.set('room', 'country');
      search.set('at', flightText(this.flightNow));
      const next = `?${search.toString().replace(/%2C/g, ',')}`;
      if (next !== window.location.search) window.history.replaceState(null, '', next);
    }, 250);
  }

  /** For the browser tests and the frame measure. */
  probe(): { frames: number; failure: string; flight: Flight; mist: Mist; names: boolean; book: string | null; lastPick: (Spot & { facts: SpotFacts }) | null; gaps: number[]; works: number[]; marks: string[]; mode: RoomMode } {
    return { frames: this.frames, failure: this.failure, flight: this.flight(), mist: this.mist, names: this.showNames, book: this.book, lastPick: this.lastPick, gaps: [...this.gaps], works: [...this.works], marks: this.marks.map((mark) => mark.id), mode: this.modeNow };
  }

  /** For the browser tests: forget the frame times so far. */
  clearTimes(): void {
    this.gaps.length = 0;
    this.works.length = 0;
  }

  /** For the browser tests: a click at a point of the stage, as the mouse would. */
  clickAt(x: number, y: number): void {
    this.click({ x, y });
  }
}

/** The mark a pin wears in its picture: an ink ring with a cross, and its words on a slip of paper. */
export function drawPinMark(context: CanvasRenderingContext2D, x: number, y: number, label: string, scale: number): void {
  const size = Math.max(0.6, scale);
  context.save();
  context.lineCap = 'round';
  context.strokeStyle = '#fbf6e8';
  context.lineWidth = 7 * size;
  context.beginPath();
  context.arc(x, y, 14 * size, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = '#a3322a';
  context.lineWidth = 3.2 * size;
  context.beginPath();
  context.arc(x, y, 14 * size, 0, Math.PI * 2);
  context.moveTo(x - 24 * size, y);
  context.lineTo(x - 6 * size, y);
  context.moveTo(x + 6 * size, y);
  context.lineTo(x + 24 * size, y);
  context.moveTo(x, y - 24 * size);
  context.lineTo(x, y - 6 * size);
  context.moveTo(x, y + 6 * size);
  context.lineTo(x, y + 24 * size);
  context.stroke();
  if (label) {
    context.font = `${Math.round(17 * size)}px Georgia, serif`;
    const width = context.measureText(label).width;
    const left = x + 28 * size;
    const top = y - 30 * size;
    context.fillStyle = 'rgba(251, 246, 232, 0.92)';
    context.fillRect(left - 6 * size, top - 4 * size, width + 12 * size, 26 * size);
    context.fillStyle = '#2b2622';
    context.textBaseline = 'top';
    context.fillText(label, left, top);
  }
  context.restore();
}

declare global {
  interface Window {
    country?: Country;
    board?: ReturnType<typeof mountBoard>;
  }
}

/** Open the room in `root`, and the pin panel on the dev server. A build shows a few words about the map instead. */
export function openCountryRoom(root: HTMLElement): void {
  const room = new Country(root);
  window.country = room;
  window.board = mountBoard(room);
  if (import.meta.env.DEV) {
    void import('./pins.ts').then(({ mountPins }) => mountPins(room));
  } else {
    room.side.append(
      make('h2', '', 'About this map'),
      make('p', 'vw-note', 'The lake country as the game draws it, held still at noon on a clear day. Fly round it as you like: nothing here changes the game or a save.'),
      make('p', 'vw-note', 'A click on the ground or the water names the spot under it.'),
    );
  }
}
