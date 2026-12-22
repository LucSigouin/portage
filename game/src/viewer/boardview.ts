/**
 * The map board over the country room: a bar of camera modes (Overview, Walk, Play quest), a row of layer switches
 * beside it, and a legend for the layers that are on. The layers are drawn as lines and marks over the picture, each
 * point taken from the game's data (`board.ts`) and put on the screen with the room's own camera every frame, so a
 * carry's line lies on its trail and a jar's mark on its jar from any height.
 *
 * The switches are kept in the address (`?layers=labels,carries,route`), as the camera is (`?at=`).
 * Nothing here changes the game or a save; Play quest opens the game with its own switch (`?at=quest<N>`).
 */
import {
  ANIMAL_KINDS, ANIMAL_NAMES, LAYER_IDS, LAYER_LABELS, animalHomes, carryLines, jarMarkers, keepsakeMarkers,
  layersFromText, layersText, mainRoute, questEntries,
} from './board.ts';
import type { AnimalHome, BoardMarker, BoardPoint, LayerId, MainRoute } from './board.ts';
import type { AnimalKind } from '../look/animals/habits.ts';
import type { BoardRoom } from './country.ts';
import { surfaceAt } from './marks.ts';
import { gameHref } from './rooms.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Plain soft colours, one a kind. */
export const BOARD_COLOURS = {
  carry: '#b07d2c',
  route: '#c0573f',
  jar: '#2f8571',
  keepsake: '#7a5aa6',
} as const;

export const ANIMAL_COLOURS: Record<AnimalKind, string> = {
  squirrel: '#bd5126', hare: '#856240',
  loon: '#3f68a3', heron: '#6fa9c2', beaver: '#9a6a3a', otter: '#c79a2e', moose: '#8a5a8c', gull: '#8e98a3', jay: '#4f9a62', raven: '#3a3e48',
};

/** The picture is this wide or wider (CSS pixels) to hold the legend over its corner, clear of the country. */
const LEGEND_INSIDE = 820;

/** Marks within this far (or three times the camera's height) are drawn, as the room's names are. */
const NEAR = 900;

/** A quest stop's badge: its circle's radius, and the half-width it keeps clear of a place's name (its ring and a gap). */
const STOP_RADIUS = 9;
const STOP_CLEAR = STOP_RADIUS + 3;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const around = (x: number, y: number, half: number): Box => ({ left: x - half, top: y - half, right: x + half, bottom: y + half });

/** The box a badge placed at a point fills: its circle. */
export const badgeBox = (x: number, y: number): Box => around(x, y, STOP_RADIUS);

/**
 * Where a quest stop's badge goes, as an offset from its spot: on the spot when it is clear of every place's name and
 * every badge already placed, else the nearest place just off what it would meet (below, above, left or right of it),
 * clear of all of them; failing that, the nearest clear place on rings round the spot. A stop's spot is its landing
 * water and a place's name stands over the place, so in Overview the two meet; two stops on one lake can meet too.
 * Pure.
 */
export function stopOffset(x: number, y: number, names: readonly Box[], badges: readonly Box[] = []): { x: number; y: number } {
  const avoid = [...names, ...badges];
  const clear = (dx: number, dy: number): boolean => !avoid.some((box) => overlaps(around(x + dx, y + dy, STOP_CLEAR), box));
  if (clear(0, 0)) return { x: 0, y: 0 };
  const tries: { x: number; y: number }[] = [];
  for (const box of avoid) {
    if (!overlaps(around(x, y, STOP_CLEAR), box)) continue;
    tries.push(
      { x: 0, y: box.bottom + STOP_CLEAR - y },
      { x: 0, y: box.top - STOP_CLEAR - y },
      { x: box.left - STOP_CLEAR - x, y: 0 },
      { x: box.right + STOP_CLEAR - x, y: 0 },
    );
  }
  // Rings round the spot, every 6 px out to 90, sixteen ways each: for a badge hemmed in on every side.
  for (let ring = 6; ring <= 90; ring += 6) {
    for (let way = 0; way < 16; way += 1) tries.push({ x: Math.cos((way / 16) * Math.PI * 2) * ring, y: Math.sin((way / 16) * Math.PI * 2) * ring });
  }
  tries.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  return tries.find((offset) => clear(offset.x, offset.y)) ?? tries[0] ?? { x: 0, y: 0 };
}

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

function html<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

interface Line {
  points: readonly BoardPoint[];
  paths: SVGPathElement[];
}

interface Mark {
  at: BoardPoint;
  node: SVGGElement;
  /** A word shown beside it once the camera is low (a jar's number). */
  word: SVGTextElement | null;
  /** A quest stop's badge and the line from its spot to it, moved off a place's name it would sit under. */
  badge?: { node: SVGGElement; leader: SVGLineElement };
}

class Board {
  private readonly room: BoardRoom;
  private readonly on: Set<LayerId>;
  private readonly layer = {} as Record<Exclude<LayerId, 'labels'>, SVGGElement>;
  private readonly lines: Line[] = [];
  private readonly marks = new Map<Exclude<LayerId, 'labels'>, Mark[]>();
  private readonly built = new Set<LayerId>();
  private readonly pills = new Map<LayerId, HTMLButtonElement>();
  private readonly modeButtons: { overview: HTMLButtonElement; walk: HTMLButtonElement; quest: HTMLButtonElement };
  private readonly questMenu: HTMLElement;
  private readonly legend: HTMLElement;
  private readonly drawing: SVGSVGElement;
  /** Over the places' names: the quest stops, so no name hides one. */
  private readonly top: SVGSVGElement;
  private readonly stops: SVGGElement;
  private size = '';
  private route: MainRoute | null = null;
  private drawn = { lines: 0, marks: 0 };

  constructor(room: BoardRoom) {
    this.room = room;
    this.on = layersFromText(new URLSearchParams(window.location.search).get('layers'));

    this.drawing = svg('svg', { class: 'cr-board-drawing', 'aria-hidden': 'true' });
    for (const id of ['carries', 'route', 'jars', 'animals'] as const) {
      this.layer[id] = svg('g', { class: `cr-board-${id}` });
      this.marks.set(id, []);
    }
    // Animals under the rest, the route over the carries, the jars on top.
    this.drawing.append(this.layer.animals, this.layer.carries, this.layer.route, this.layer.jars);
    room.overlay.prepend(this.drawing);
    // The quest stops go over the names (the room puts its names in the overlay first), each moved off a name it meets.
    this.top = svg('svg', { class: 'cr-board-drawing cr-board-top', 'aria-hidden': 'true' });
    this.stops = svg('g', { class: 'cr-board-stops' });
    this.top.append(this.stops);
    room.overlay.append(this.top);

    const bar = html('div', 'cr-board-bar');
    const modes = html('nav', 'cr-board-modes');
    modes.setAttribute('aria-label', 'Camera');
    const button = (text: string, title: string): HTMLButtonElement => {
      const node = html('button', 'cr-board-mode', text);
      node.type = 'button';
      node.title = title;
      return node;
    };
    this.modeButtons = {
      overview: button('Overview', 'The whole country from high up (O)'),
      walk: button('Walk', 'Click the ground, then walk it at eye height with W A S D; Esc comes back'),
      quest: button('Play quest', 'Open the game at the start of a main quest'),
    };
    this.modeButtons.quest.setAttribute('aria-haspopup', 'true');
    this.modeButtons.quest.setAttribute('aria-expanded', 'false');
    this.modeButtons.quest.append(html('span', 'cr-board-caret', '▾'));
    modes.append(this.modeButtons.overview, this.modeButtons.walk, this.modeButtons.quest);

    const switches = html('div', 'cr-board-layers');
    switches.setAttribute('role', 'group');
    switches.setAttribute('aria-label', 'Layers');
    for (const id of LAYER_IDS) {
      const pill = html('button', 'cr-board-pill');
      pill.type = 'button';
      pill.dataset.layer = id;
      pill.append(html('span', 'cr-board-dot'), html('span', '', LAYER_LABELS[id]));
      pill.addEventListener('click', () => this.toggle(id));
      this.pills.set(id, pill);
      switches.append(pill);
    }
    bar.append(modes, switches);

    this.questMenu = html('div', 'cr-board-quests iw-paper');
    this.questMenu.hidden = true;
    this.questMenu.setAttribute('role', 'menu');
    this.questMenu.append(html('p', 'cr-board-quests-note', 'Opens the game at the start of the quest, in a game that saves nothing. A late quest takes a few seconds: the game plays up to it first.'));
    const list = html('ol', 'cr-board-quest-list');
    for (const entry of questEntries()) {
      const item = html('li');
      const link = html('a', 'cr-board-quest');
      link.href = gameHref(entry.query);
      link.setAttribute('role', 'menuitem');
      link.dataset.quest = String(entry.order);
      link.title = 'Opens where the quest before it ends';
      link.append(html('b', '', String(entry.order)), html('span', '', entry.name), html('small', '', entry.where));
      item.append(link);
      list.append(item);
    }
    this.questMenu.append(list);
    bar.append(this.questMenu);

    this.legend = html('aside', 'cr-board-legend');
    this.legend.setAttribute('aria-label', 'Legend');

    // The board's own controls take the mouse: no drag, pick or wheel reaches the picture under them.
    for (const panel of [bar, this.legend]) {
      for (const type of ['pointerdown', 'pointerup', 'wheel', 'contextmenu', 'dblclick'] as const) panel.addEventListener(type, (event) => event.stopPropagation());
    }
    room.stage.append(bar, this.legend);
    // Where the picture is narrow the country fills it to its corners: the legend goes under the picture's
    // bottom-left corner instead of over it, so it covers no part of the map.
    new ResizeObserver(() => this.placeLegend()).observe(room.stage);
    this.placeLegend();

    this.modeButtons.overview.addEventListener('click', () => {
      this.closeQuests();
      room.overview();
    });
    this.modeButtons.walk.addEventListener('click', () => {
      this.closeQuests();
      if (room.mode() === 'overview') room.pickWalk();
      else room.overview();
    });
    this.modeButtons.quest.addEventListener('click', () => {
      if (this.questMenu.hidden) this.openQuests();
      else this.closeQuests();
    });
    window.addEventListener('pointerdown', (event) => {
      if (!this.questMenu.hidden && !this.questMenu.contains(event.target as Node) && !this.modeButtons.quest.contains(event.target as Node)) this.closeQuests();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !this.questMenu.hidden) this.closeQuests();
    });

    room.changed.push(() => this.sync());
    room.afterDraw.push(() => this.place());
    room.setNames(this.on.has('labels'));
    for (const id of this.on) this.build(id);
    this.sync();
  }

  // --- The switches ------------------------------------------------------------------------------------------------

  toggle(id: LayerId): void {
    if (this.on.has(id)) this.on.delete(id);
    else this.on.add(id);
    if (id === 'labels') this.room.setNames(this.on.has('labels'));
    this.build(id);
    this.sync();
    this.room.redraw();
  }

  /** The bar, the pills, the legend and the address, as things are now. */
  private sync(): void {
    // The N key switches the names: the Labels pill follows it.
    if (this.room.namesShown() !== this.on.has('labels')) {
      if (this.room.namesShown()) this.on.add('labels');
      else this.on.delete('labels');
    }
    for (const [id, pill] of this.pills) pill.setAttribute('aria-pressed', String(this.on.has(id)));
    const mode = this.room.mode();
    this.modeButtons.overview.setAttribute('aria-pressed', String(mode === 'overview'));
    this.modeButtons.walk.setAttribute('aria-pressed', String(mode !== 'overview'));
    this.modeButtons.walk.firstChild!.textContent = mode === 'pick' ? 'Walk: click a spot' : 'Walk';
    for (const id of ['carries', 'route', 'jars', 'animals'] as const) this.layer[id].style.display = this.on.has(id) ? '' : 'none';
    this.stops.style.display = this.on.has('route') ? '' : 'none';
    this.fillLegend();
    const search = new URLSearchParams(window.location.search);
    search.set('layers', layersText(this.on));
    const next = `?${search.toString().replace(/%2C/g, ',')}`;
    if (next !== window.location.search) window.history.replaceState(null, '', next);
  }

  private openQuests(): void {
    this.questMenu.hidden = false;
    this.modeButtons.quest.setAttribute('aria-expanded', 'true');
    this.questMenu.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  }

  private closeQuests(): void {
    this.questMenu.hidden = true;
    this.modeButtons.quest.setAttribute('aria-expanded', 'false');
  }

  private fillLegend(): void {
    const groups: HTMLElement[] = [];
    let group: HTMLElement | null = null;
    const start = (): void => {
      group = html('ul', 'cr-board-keys');
      groups.push(group);
    };
    const row = (swatch: HTMLElement, text: string): void => {
      const item = html('li', 'cr-board-key');
      item.append(swatch, html('span', '', text));
      group?.append(item);
    };
    const line = (colour: string, dashed: boolean): HTMLElement => {
      const swatch = html('i', `cr-board-swatch cr-board-swatch-line${dashed ? ' cr-board-swatch-dashed' : ''}`);
      swatch.style.setProperty('--c', colour);
      return swatch;
    };
    const dot = (colour: string, shape = ''): HTMLElement => {
      const swatch = html('i', `cr-board-swatch cr-board-swatch-dot${shape ? ` cr-board-swatch-${shape}` : ''}`);
      swatch.style.setProperty('--c', colour);
      return swatch;
    };
    // One line a layer, in the bar's order.
    if (this.on.has('labels')) {
      start();
      row(html('i', 'cr-board-swatch cr-board-swatch-name', 'Aa'), 'Place');
      row(html('i', 'cr-board-swatch cr-board-swatch-name cr-board-swatch-start', 'Aa'), 'Spawn, goal');
    }
    if (this.on.has('carries')) {
      start();
      row(line(BOARD_COLOURS.carry, true), 'Carry (portage)');
    }
    if (this.on.has('route')) {
      start();
      row(line(BOARD_COLOURS.route, false), 'Main route');
      const stop = dot(BOARD_COLOURS.route, 'stop');
      stop.textContent = '3';
      row(stop, 'Quest stop');
    }
    if (this.on.has('jars')) {
      start();
      row(dot(BOARD_COLOURS.jar), 'Tom’s jar');
      row(dot(BOARD_COLOURS.keepsake, 'diamond'), 'Dad’s keepsake');
    }
    if (this.on.has('animals')) {
      start();
      for (const kind of ANIMAL_KINDS) row(dot(ANIMAL_COLOURS[kind]), ANIMAL_NAMES[kind]);
    }
    this.legend.replaceChildren(...groups);
    this.legend.hidden = groups.length === 0;
  }

  /** Over the picture's bottom-left corner when the picture is wide, under it when it is narrow. */
  private placeLegend(): void {
    const wide = this.room.stage.getBoundingClientRect().width >= LEGEND_INSIDE;
    const under = this.room.stage.parentElement;
    if (wide && this.legend.parentElement !== this.room.stage) this.room.stage.append(this.legend);
    else if (!wide && under && this.legend.parentElement !== under) this.room.stage.after(this.legend);
    this.legend.classList.toggle('cr-board-legend-under', !wide);
  }

  // --- The layers ------------------------------------------------------------------------------------------------

  /** Make a layer's lines and marks the first time it is switched on. */
  private build(id: LayerId): void {
    if (id === 'labels' || this.built.has(id) || !this.on.has(id)) return;
    this.built.add(id);
    if (id === 'carries') {
      for (const carry of carryLines()) this.addLine(this.layer.carries, carry.points, 'cr-board-carry', BOARD_COLOURS.carry);
    } else if (id === 'route') {
      this.route = mainRoute();
      this.addLine(this.layer.route, this.route.points, 'cr-board-route', BOARD_COLOURS.route);
      this.route.stops.forEach((stop, index) => {
        if (stop.quest === 0) return;
        const node = svg('g', { class: 'cr-board-stop' });
        // Its spot, a short line to the badge when the badge is moved off a name, and the badge.
        const leader = svg('line', { class: 'cr-board-leader', x1: 0, y1: 0, x2: 0, y2: 0, stroke: BOARD_COLOURS.route });
        const spot = svg('circle', { class: 'cr-board-spot', r: 2.4, fill: BOARD_COLOURS.route });
        const badge = svg('g', { class: 'cr-board-badge' });
        badge.append(svg('circle', { r: STOP_RADIUS, fill: '#fbf5e6', stroke: BOARD_COLOURS.route, 'stroke-width': 2.2 }));
        const number = svg('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: '#2a2b33' });
        number.textContent = String(stop.quest);
        badge.append(number);
        const title = svg('title');
        title.textContent = `Quest ${stop.quest}: ${stop.name}`;
        node.append(leader, spot, badge, title);
        this.stops.append(node);
        const at = (this.route as MainRoute).points[(this.route as MainRoute).stopAt[index]];
        this.marks.get('route')?.push({ at, node, word: null, badge: { node: badge, leader } });
      });
    } else if (id === 'jars') {
      for (const jar of jarMarkers()) this.addMarker('jars', jar, 'jar');
      for (const keepsake of keepsakeMarkers()) this.addMarker('jars', keepsake, 'keepsake');
    } else if (id === 'animals') {
      for (const home of animalHomes()) this.addAnimal(home);
    }
  }

  private addLine(group: SVGGElement, points: readonly BoardPoint[], className: string, colour: string): void {
    const halo = svg('path', { class: `${className} cr-board-halo` });
    const ink = svg('path', { class: className, stroke: colour });
    group.append(halo, ink);
    this.lines.push({ points, paths: [halo, ink] });
  }

  private addMarker(layer: 'jars', marker: BoardMarker, kind: 'jar' | 'keepsake'): void {
    const node = svg('g', { class: `cr-board-${kind}` });
    const colour = kind === 'jar' ? BOARD_COLOURS.jar : BOARD_COLOURS.keepsake;
    if (kind === 'jar') node.append(svg('circle', { r: 5, fill: colour, stroke: '#fbf5e6', 'stroke-width': 1.6 }));
    else node.append(svg('rect', { x: -5, y: -5, width: 10, height: 10, transform: 'rotate(45)', fill: colour, stroke: '#fbf5e6', 'stroke-width': 1.6 }));
    const title = svg('title');
    title.textContent = kind === 'jar' ? `Tom’s jar ${marker.label}` : marker.label;
    node.append(title);
    let word: SVGTextElement | null = null;
    if (kind === 'jar') {
      word = svg('text', { x: 7, y: 0, 'dominant-baseline': 'central', class: 'cr-board-word' });
      word.textContent = marker.label;
      node.append(word);
    }
    this.layer[layer].append(node);
    this.marks.get(layer)?.push({ at: marker, node, word });
  }

  private addAnimal(home: AnimalHome): void {
    const colour = ANIMAL_COLOURS[home.kind];
    // Where it goes: a faint ring on the ground, for those that roam far.
    if (home.roam >= 15) {
      const ring: BoardPoint[] = [];
      for (let index = 0; index <= 24; index += 1) {
        const angle = (index / 24) * Math.PI * 2;
        const x = home.x + Math.cos(angle) * home.roam;
        const z = home.z + Math.sin(angle) * home.roam;
        ring.push({ x, y: surfaceAt(x, z), z });
      }
      this.addLine(this.layer.animals, ring, 'cr-board-roam', colour);
    }
    const node = svg('g', { class: 'cr-board-animal' });
    node.append(svg('circle', { r: 4 + Math.min(home.count, 4), fill: colour, stroke: '#fbf5e6', 'stroke-width': 1.4 }));
    const title = svg('title');
    title.textContent = `${ANIMAL_NAMES[home.kind]}${home.count > 1 ? ` (${home.count})` : ''}`;
    node.append(title);
    this.layer.animals.append(node);
    this.marks.get('animals')?.push({ at: home, node, word: null });
  }

  /** After every frame: put every line and mark of the layers that are on where the camera now sees it. */
  private place(): void {
    const box = this.fit();
    const flight = this.room.flight();
    const height = flight.y - surfaceAt(flight.x, flight.z);
    const reach = Math.max(NEAR, 3 * height);
    const low = height < 700;
    const sane = (at: { x: number; y: number } | null): at is { x: number; y: number } => at !== null && Math.abs(at.x) < 20_000 && Math.abs(at.y) < 20_000;
    let lines = 0;
    let marks = 0;
    let names: Box[] | null = null;
    // The badges placed so far this frame: a later one keeps clear of them.
    const placed: Box[] = [];
    for (const line of this.lines) {
      if ((line.paths[0].parentNode as SVGGElement).style.display === 'none') continue;
      let d = '';
      let pen = false;
      for (const point of line.points) {
        // From a walker's eye the far country crowds the horizon: a line is drawn as far as the names are.
        const at = Math.hypot(point.x - flight.x, point.z - flight.z) < reach ? this.room.project(point) : null;
        if (!sane(at)) {
          pen = false;
          continue;
        }
        d += `${pen ? 'L' : 'M'}${at.x.toFixed(1)} ${at.y.toFixed(1)}`;
        pen = true;
      }
      for (const path of line.paths) path.setAttribute('d', d);
      if (d) lines += 1;
    }
    for (const [id, list] of this.marks) {
      if (!this.on.has(id)) continue;
      for (const mark of list) {
        const near = Math.hypot(mark.at.x - flight.x, mark.at.z - flight.z) < reach;
        const at = near ? this.room.project(mark.at) : null;
        const shown = sane(at) && at.x > -20 && at.y > -20 && at.x < box.width + 20 && at.y < box.height + 20;
        mark.node.style.display = shown ? '' : 'none';
        if (!shown) continue;
        mark.node.setAttribute('transform', `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
        if (mark.word) mark.word.style.display = low ? '' : 'none';
        if (mark.badge) {
          names ??= this.nameBoxes();
          const offset = stopOffset(at.x, at.y, names, placed);
          placed.push(badgeBox(at.x + offset.x, at.y + offset.y));
          mark.badge.node.setAttribute('transform', `translate(${offset.x.toFixed(1)} ${offset.y.toFixed(1)})`);
          mark.badge.leader.setAttribute('x2', offset.x.toFixed(1));
          mark.badge.leader.setAttribute('y2', offset.y.toFixed(1));
          mark.node.classList.toggle('cr-board-moved', offset.x !== 0 || offset.y !== 0);
        }
        marks += 1;
      }
    }
    this.drawn = { lines, marks };
  }

  /**
   * Both drawings the canvas's own size, one unit a CSS pixel, from its top left: the canvas, not the stage, since the
   * stage's border box is the canvas's size but the overlay (and a drawing sized to it) is the stage's inside, a border
   * smaller each way, and a drawing scaled to that would pull every mark toward the middle.
   */
  private fit(): { width: number; height: number } {
    const canvas = this.room.stage.querySelector('canvas');
    const rect = (canvas ?? this.room.stage).getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const size = `${width} ${height}`;
    if (size !== this.size) {
      this.size = size;
      for (const drawing of [this.drawing, this.top]) {
        drawing.setAttribute('viewBox', `0 0 ${width} ${height}`);
        drawing.setAttribute('preserveAspectRatio', 'none');
        drawing.style.width = `${width}px`;
        drawing.style.height = `${height}px`;
      }
    }
    return { width, height };
  }

  /** The boxes of the places' names shown now, in the drawing's units. */
  private nameBoxes(): Box[] {
    const origin = this.room.overlay.getBoundingClientRect();
    const boxes: Box[] = [];
    for (const name of this.room.overlay.querySelectorAll<HTMLElement>('.cr-name')) {
      if (name.hidden) continue;
      const rect = name.getBoundingClientRect();
      if (rect.width === 0) continue;
      boxes.push({ left: rect.left - origin.left, top: rect.top - origin.top, right: rect.right - origin.left, bottom: rect.bottom - origin.top });
    }
    return boxes;
  }

  /** For the browser tests: each mark drawn now, its spot in the world and where the drawing puts it on the screen. */
  probeMarks(): { layer: string; at: BoardPoint; screen: { x: number; y: number } }[] {
    const found: { layer: string; at: BoardPoint; screen: { x: number; y: number } }[] = [];
    for (const [id, list] of this.marks) {
      if (!this.on.has(id)) continue;
      for (const mark of list) {
        if (mark.node.style.display === 'none') continue;
        const matrix = mark.node.getScreenCTM();
        if (matrix) found.push({ layer: id, at: mark.at, screen: { x: matrix.e, y: matrix.f } });
      }
    }
    return found;
  }

  /** For the browser tests. */
  probe(): { layers: LayerId[]; mode: string; lines: number; marks: number; legend: string[] } {
    return {
      layers: LAYER_IDS.filter((id) => this.on.has(id)),
      mode: this.room.mode(),
      lines: this.drawn.lines,
      marks: this.drawn.marks,
      legend: [...this.legend.querySelectorAll('.cr-board-key span')].map((node) => node.textContent ?? ''),
    };
  }
}

/** Put the map board over the country room. */
export function mountBoard(room: BoardRoom): Board {
  return new Board(room);
}
