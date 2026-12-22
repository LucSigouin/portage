/**
 * The Ink & Wash interface: the game's menus and HUD in the hand Luc approved
 * (art study B2). Paper cards held by tape, handwriting, a field-notes card,
 * a compass strip and a row of supply shortcuts.
 *
 * It draws the interface model and nothing else. Each part of the screen is
 * described by a pure view (`views.ts`) and reconciled into the page only
 * when its piece of the model changed (`dom.ts`), so an idle panel costs a
 * string compare and nothing on screen is ever rebuilt.
 *
 * The only state kept here is what a browser needs: which control has the
 * keyboard, whether the player is steering the menus by key, and which tile
 * of the inventory has its menu open and which one the info panel is about.
 */
import './fonts.css';
import './theme.css';
import './toasts.css';
import type { CompassModel, GameInterface, InterfaceIntent, InterfaceModel, PanelModel, SettingId } from '../client/contracts.ts';
import { wireInstrument, workView } from './fieldwork.ts';
import { workKey } from '../client/fieldwork.ts';
import type { Job } from '../client/fieldwork.ts';
import { arrivalView } from './arrival.ts';
import { notebookView } from './notebook.ts';
import { intentOf, reconcile } from './dom.ts';
import { crossingView, shortcutsView } from './shortcuts/view.ts';
import { DROP_KEY_CODE, quickIntent } from './inventoryview.ts';
import { TileMenu } from './inventorymenu.ts';
import { toastKeyIntent } from './takeback.ts';
import { sideActionsView } from './sideactions/view.ts';
import { voteKeyIntent, voteView } from './vote.ts';
import type { ViewNode } from './dom.ts';
import './edgecards.css';
import { edgeCardsFor, setEdgeCardsHidden } from './edgecards.ts';
import type { EdgeCards } from './edgecards.ts';
import { MapChart, preparePaperSheet } from './chart.ts';
import { MapMotion } from './heldmap.ts';
import { PaintPictures } from './paint.ts';
import type { DrawFinishes } from './paint.ts';

/**
 * The map's zoom keys, by the key's code (or, for a keyboard laid out otherwise, the sign it types): none of them
 * is bound in the game's keys (settings: the tools are 1 to 5), and they are the map's only while it is open.
 */
const MAP_ZOOM_KEYS: Readonly<Record<string, 'in' | 'out' | 'whole'>> = {
  Equal: 'in', NumpadAdd: 'in', 'key:+': 'in', Minus: 'out', NumpadSubtract: 'out', 'key:-': 'out', Digit0: 'whole', Numpad0: 'whole',
};
import { feedbackInputIntent, focusFeedbackNote } from './feedback.ts';
import { castKeyDown, focusMarkedCard } from './cast.ts';
import { COMPASS_PIN, chipLanes } from './chiplanes.ts';
import { FILTER_DEFINITIONS, ICON, MAIN_QUEST_MARK, SIDE_QUEST_MARK, pingIcon, toqueIcon } from './icons.ts';
import { KettleLake } from './kettle.ts';
import { paperTexture, tornPageOutline } from './paper.ts';
import {
  builtView, confirmView, debugView, hintView, hotbarView, lineNoteView, lobbyView, notesView, panelView, pickupsView, promptView, toastsView,
  vitalsView,
} from './views.ts';

type PartName = 'lobby' | 'vitals' | 'notes' | 'hint' | 'prompt' | 'hotbar' | 'side' | 'pickups' | 'toasts' | 'vote' | 'arrival' | 'note' | 'panel' | 'confirm' | 'built' | 'work' | 'debug';

interface Part {
  element: HTMLElement;
  /** What the part was last drawn from. Unchanged means nothing to do. */
  signature: string;
  nodes: ViewNode[];
}

const MARK_ICON: Record<string, string> = { quest: MAIN_QUEST_MARK, side: SIDE_QUEST_MARK, canoe: ICON.canoe, respawn: ICON.camp };

/** The four faces of the notebook. */
const FACES = ['1em "IM Fell English"', 'italic 1em "IM Fell English"', '1em "Kalam"', '700 1em "Kalam"'];
/** The longest the lobby waits for them, the same three seconds a browser holds text back for a face. */
const FACE_WAIT_MILLISECONDS = 3000;

function element(className: string, parent: HTMLElement, tag = 'div'): HTMLElement {
  const created = document.createElement(tag);
  created.className = className;
  parent.appendChild(created);
  return created;
}

/**
 * The compass strip. The ticks are drawn once and the whole track slides by
 * one transform, so turning costs a single style write per frame.
 */
class CompassStrip {
  readonly element: HTMLElement;
  private readonly track: HTMLElement;
  private readonly letters: HTMLElement;
  private readonly marks: HTMLElement;
  private readonly markElements = new Map<string, { root: HTMLElement; text: HTMLElement | null; position: string; label: string; lane: number }>();
  private heading = Number.NaN;
  private lettersSignature = '';

  constructor(parent: HTMLElement) {
    this.element = element('iw-compass', parent);
    const strip = element('iw-strip', this.element);
    strip.dataset.clips = '';
    this.track = element('iw-track', strip);
    // Ticks every 15 degrees over three turns, so the strip never runs out however far it slides.
    let ticks = '';
    for (let degrees = -360; degrees <= 720; degrees += 15) {
      ticks += `<i class="iw-tk${degrees % 45 === 0 ? ' iw-big' : ''}" style="--at:${degrees}"></i>`;
    }
    this.track.innerHTML = ticks;
    this.letters = element('iw-letters', this.track);
    this.marks = element('iw-marks', this.element);
    element('iw-needle', this.element, 'i');
  }

  /** The strip's width in rem. Read again only when the window or the type size changes: a read a frame would cost a layout. */
  private stripRem(): number {
    const key = `${window.innerWidth}x${window.innerHeight}|${document.documentElement.style.cssText}`;
    if (key !== this.measured.key) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const width = this.element.clientWidth / rem;
      if (width === 0) return 30; // not shown yet: measure when it is
      this.measured = { key, width };
    }
    return this.measured.width;
  }
  private measured = { key: '', width: 30 };

  update(compass: CompassModel): void {
    // The strip moves in whole degrees. The model carries fractions, for a strip that slides on a
    // transform; this one restyles every tick and letter when `--heading` changes, and a change every
    // frame cost frames (the look's 55 fps test went red). Round here until the compass is drawn that way.
    const heading = Math.round(compass.headingDegrees) % 360;
    if (heading !== this.heading) {
      this.heading = heading;
      this.track.style.setProperty('--heading', String(heading));
    }

    // The cardinal points ride on the track: they only need drawing when the model's set changes.
    let lettersSignature = '';
    for (const mark of compass.marks) if (mark.kind === 'cardinal') lettersSignature += `${mark.label}@${mark.bearingDegrees};`;
    if (lettersSignature !== this.lettersSignature) {
      this.lettersSignature = lettersSignature;
      this.letters.textContent = '';
      for (const mark of compass.marks) {
        if (mark.kind !== 'cardinal') continue;
        for (const turn of [-360, 0, 360]) {
          const letter = element('iw-lb', this.letters, 'span');
          letter.textContent = mark.label;
          letter.style.setProperty('--at', String(mark.bearingDegrees + turn));
        }
      }
    }

    // Quest, canoe and camp marks move against the strip, so each is placed by its own bearing.
    const wanted = new Set<string>();
    for (const mark of compass.marks) {
      if (mark.kind === 'cardinal') continue;
      wanted.add(mark.id);
      let entry = this.markElements.get(mark.id);
      if (!entry) {
        const root = element(`iw-mark iw-mark-${mark.kind}`, this.marks);
        const holder = element('iw-i', root, 'i');
        if (mark.kind === 'crew') {
          // A crewmate: their toque in their colour, and no chip. The crew list says who and how far.
          holder.innerHTML = toqueIcon(mark.color ?? '');
          root.dataset.player = mark.id;
          root.style.setProperty('--n', String(mark.crewIndex ?? 0));
          entry = { root, text: null, position: '', label: '', lane: 0 };
        } else {
          holder.innerHTML = mark.kind === 'ping' ? pingIcon(mark.color ?? '') : MARK_ICON[mark.kind] ?? ICON.flag;
          entry = { root, text: element('iw-mark-chip', root, 'span'), position: '', label: '', lane: 0 };
        }
        this.markElements.set(mark.id, entry);
      }
      // Whole degrees here too, for the same reason.
      const relative = Math.round(mark.relativeDegrees);
      const beyond = Math.abs(relative) > COMPASS_PIN;
      const side = !beyond ? '' : relative < 0 ? 'left' : 'right';
      const position = `${Math.max(-COMPASS_PIN, Math.min(COMPASS_PIN, relative))}|${side}`;
      if (position !== entry.position) {
        entry.position = position;
        entry.root.style.setProperty('--at', String(Math.max(-COMPASS_PIN, Math.min(COMPASS_PIN, relative))));
        entry.root.classList.toggle('iw-off-left', side === 'left');
        entry.root.classList.toggle('iw-off-right', side === 'right');
      }
      const label = mark.distanceText ? `${mark.label} · ${mark.distanceText}` : mark.label;
      if (label !== entry.label) {
        entry.label = label;
        if (entry.text) entry.text.textContent = label;
        else entry.root.title = label;
      }
    }
    const lanes = chipLanes(compass.marks, this.stripRem());
    for (const [id, lane] of lanes) {
      const entry = this.markElements.get(id);
      if (!entry || entry.lane === lane) continue;
      entry.lane = lane;
      entry.root.style.setProperty('--lane', String(lane));
    }
    for (const [id, entry] of this.markElements) {
      if (wanted.has(id)) continue;
      entry.root.remove();
      this.markElements.delete(id);
    }
  }
}

export class InkInterface implements GameInterface {
  private readonly paint: PaintPictures;

  constructor(drawFinishes?: DrawFinishes) {
    this.paint = new PaintPictures(drawFinishes);
  }

  private root: HTMLElement | null = null;
  private readonly lake = new KettleLake();
  lakeMoving(): boolean { return this.lake.moving; }
  private emit: (intent: InterfaceIntent) => void = () => {};
  private readonly parts = new Map<PartName, Part>();
  private readonly abort = new AbortController();
  private hud: HTMLElement | null = null;
  private compass: CompassStrip | null = null;
  /** The map panel's chart. It paints only when its picture would change. */
  private readonly mapChart = new MapChart();
  private readonly mapMotion = new MapMotion();
  private hovered: Element | null = null;
  private faceTimer: ReturnType<typeof setTimeout> | null = null;

  // What was last applied, so a frame that changes nothing writes nothing.
  private scale = 0;
  private paused: boolean | null = null;
  private covered: boolean | null = null;
  private confirming: boolean | null = null;
  private hudShown: boolean | null = null;
  private dialogue: boolean | null = null;
  /** The edge cards stand aside for a sheet (`edgecards.ts`). */
  private edges: EdgeCards | null = null;
  /** The built view holds the screen: what a click anywhere sends, or null the rest of the time. */
  private builtDismiss: InterfaceIntent | null = null;
  /** The control that had the keyboard when the built view began: it gets it back. */
  private heldBeforeBuilt: HTMLElement | null = null;
  /** The inventory's small menu at a tile, and the tile its info panel is about (`inventorymenu.ts`). Both end with the inventory. */
  private readonly tileMenu = new TileMenu({
    emit: (intent) => this.emit(intent),
    redraw: () => void this.drawPanel(this.lastPanel, true),
    panel: () => this.lastPanel,
    sheet: () => this.parts.get('panel')?.element ?? null,
    byKeys: () => this.keyboardNavigation,
  });
  /** The panel last drawn, so a menu opened by a press is drawn at once, not a frame later. */
  private lastPanel: PanelModel | null = null;
  /** The notes last drawn: one of them may offer a key (takeback.ts). */
  private toasts: InterfaceModel['toasts'] = [];
  private vote: NonNullable<InterfaceModel['vote']> | null = null;

  // The keyboard.
  /** The top thing with controls on it: `confirm`, `panel:<id>`, `lobby`, or nothing. */
  private surface = '';
  private job: Job | null = null;
  /** Screen and open panels, to tell whether the game acted on a key. */
  private stack = '';
  /** True while a key-binding slot waits for its key: every key is the game's then. */
  private capturing = false;
  /** True once the player steers the menus by key, until the pointer is used again. */
  private keyboardNavigation = false;
  /** A Tab press the game has not answered yet. If the game ignores it, it moves the focus. */
  private pendingTab: { backwards: boolean; stack: string } | null = null;

  mount(root: HTMLElement, emit: (intent: InterfaceIntent) => void): void {
    this.root = root;
    this.emit = emit;
    // Sizes are in rem, so the scale of the whole interface is the root font size.
    document.documentElement.classList.add('iw-document');
    root.classList.add('iw');
    root.style.setProperty('--iw-tex', `url(${paperTexture()})`);
    root.style.setProperty('--iw-page-edge', tornPageOutline());
    root.insertAdjacentHTML('beforeend', FILTER_DEFINITIONS);

    const part = (name: PartName, className: string, parent: HTMLElement): void => {
      this.parts.set(name, { element: element(className, parent), signature: '', nodes: [] });
    };
    part('lobby', 'iw-lobby', root);
    this.hud = element('iw-hud', root);
    part('vitals', 'iw-part', this.hud);
    this.compass = new CompassStrip(this.hud);
    // The paper map's sheet is painted in the game's first quiet moment, so the map (M) never waits on it.
    preparePaperSheet();
    this.mapChart.listen(emit);
    part('notes', 'iw-part', this.hud);
    part('hint', 'iw-part', this.hud);
    part('prompt', 'iw-part', this.hud);
    part('hotbar', 'iw-part', this.hud);
    part('side', 'iw-part', this.hud);
    part('pickups', 'iw-pickups', this.hud);
    part('toasts', 'iw-toasts', root);
    part('vote', 'iw-vote', root);
    part('arrival', 'iw-arrival', root);
    part('note', 'iw-nb-layer', root);
    part('panel', 'iw-veil', root);
    part('confirm', 'iw-confirm', root);
    part('built', 'iw-shown', root);
    part('work', 'iw-work-layer', root);
    const layer = this.parts.get('work')!.element;
    layer.hidden = true;
    wireInstrument(layer, emit, this.abort.signal);
    part('debug', 'iw-debug', root);
    for (const name of ['lobby', 'panel', 'confirm', 'built', 'debug'] as const) this.parts.get(name)!.element.hidden = true;
    this.hud.hidden = true;

    const options = { signal: this.abort.signal };
    root.addEventListener('click', (event) => this.onClick(event), options);
    root.addEventListener('change', (event) => this.onChange(event), options);
    root.addEventListener('input', (event) => this.onInput(event), options);
    root.addEventListener('pointerover', (event) => this.onPointerOver(event), options);
    // The keyboard on an inventory tile shows it in the info panel, as the pointer does.
    root.addEventListener('focusin', (event) => this.tileMenu.point(event.target), options);
    root.addEventListener('pointerdown', () => this.setKeyboardNavigation(false), options);
    this.tileMenu.listen(root, this.abort.signal);
    // The built view covers the screen, and a press anywhere on it gives the screen back.
    this.parts.get('built')!.element.addEventListener('pointerdown', () => {
      if (this.builtDismiss) this.emit(this.builtDismiss);
    }, options);
    // A panel's body was scrolled (scroll does not bubble: it is caught on the way down), or the window changed size:
    // the cut mark under it may be due, or done.
    root.addEventListener('scroll', () => this.markCut(), { capture: true, passive: true, signal: this.abort.signal });
    root.addEventListener('toggle', () => this.markCut(), { capture: true, signal: this.abort.signal });
    window.addEventListener('resize', () => this.markCut(), options);
    // A scrolled sheet or a resized window closes the inventory's tile menu: its tile is no longer where it was.
    root.addEventListener('scroll', () => this.tileMenu.dismiss(), { capture: true, passive: true, signal: this.abort.signal });
    window.addEventListener('resize', () => this.tileMenu.dismiss(), options);
    // Before the game's own key handler, to decide which keys work the menus.
    window.addEventListener('keydown', (event) => this.onKeyDown(event), { capture: true, signal: this.abort.signal });
    // An invitation may have drawn its name field while the loading card still held the keys.
    if (root.inert) document.getElementById('loading')?.addEventListener('portage-boot', () => {
      if (!root.inert && this.surface === 'panel:crew_join') this.focusEmptyField();
    }, { signal: this.abort.signal });

    // Fetch the two faces now, not when the first panel that needs the italic opens.
    // Until they are in, the lobby's words are not written at all. A stand-in face is cut wider, so
    // a menu written in it and then in its own face moved as the fonts arrived. Written once, it never moves.
    root.classList.add('iw-faces-pending');
    const written = (): void => {
      this.root?.classList.remove('iw-faces-pending');
      // Words in their own face are another height than in a stand-in.
      this.markCut();
      if (this.faceTimer !== null) clearTimeout(this.faceTimer);
      this.faceTimer = null;
    };
    this.faceTimer = setTimeout(written, FACE_WAIT_MILLISECONDS);
    void Promise.allSettled(FACES.map((face) => document.fonts?.load(face))).then(written);
  }

  // --- Pointer and form controls ---------------------------------------------------

  private onClick(event: MouseEvent): void {
    const plan = event.target instanceof Element ? event.target.closest<HTMLElement>('.iw-camp-plan') : null;
    if (plan && event.detail > 0) {
      const box = plan.getBoundingClientRect();
      const x = 2 * (event.clientX - box.left) / box.width - 1;
      const y = 2 * (event.clientY - box.top) / box.height - 1;
      this.emit({ type: 'aim_camp', x, y });
      plan.focus({ preventScroll: true });
      return;
    }
    // A field that only shows something (the invite link) is selected whole, ready to copy by hand.
    if (event.target instanceof HTMLInputElement && event.target.readOnly) event.target.select();
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    // An inventory tile (its menu opens, or Shift+click moves its stack) or a line of that menu: done there.
    // Any other click closes an open menu and goes on (`inventorymenu.ts`).
    if (this.tileMenu.click(event, button)) return;
    if (!button || button.disabled) return;
    if (button.hasAttribute('data-name-boat')) {
      const field = button.closest('.iw-inscription')?.querySelector<HTMLInputElement>('[data-canoe-name]');
      if (field?.value.trim()) this.emit({ type: 'name_canoe', name: field.value });
      else field?.focus();
      return;
    }
    const tool = button.dataset.chartTool;
    if (tool === 'in' || tool === 'out' || tool === 'whole') {
      this.mapChart.zoomKey(tool);
      return;
    }
    if (tool === 'locate') {
      const player = button.closest('.iw-panel-map')?.querySelector<HTMLElement>('.iw-map-point[data-kind="player"]');
      if (player) this.mapChart.zoomToSpot(player, true);
      return;
    }
    if (tool === 'book') {
      const panel = button.closest('.iw-panel-map')!;
      const folded = panel.toggleAttribute('data-book-away');
      panel.querySelector<HTMLElement>(folded ? '.iw-book-open' : '.iw-book-hide')?.focus({ preventScroll: true });
      return;
    }
    if (button.hasAttribute('data-camp-zoom') || button.hasAttribute('data-map-zoom')) {
      this.mapChart.zoomToSpot(button);
      return;
    }
    const intent = intentOf(button);
    if (!intent) return;
    const copy = button.dataset.copy;
    if (copy !== undefined) {
      // The intent says "copied": it goes out only once the words are on the clipboard.
      void this.copyText(copy, button).then((copied) => {
        if (copied) this.emit(intent);
      });
      return;
    }
    this.emit(intent);
    // A click by pointer hands the keyboard back to the game. A press by key keeps its place.
    if (event.detail > 0) button.blur();
  }

  /**
   * Put text on the clipboard. Where the browser will not let a script do it
   * (a page not served over https), the field beside the button is selected
   * and copied the old way; failing that it stays selected, to copy by hand.
   */
  private async copyText(text: string, from: HTMLElement): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      const field = from.closest('.iw-panel')?.querySelector<HTMLInputElement>('input[data-copy-source]');
      if (!field) return false;
      field.focus();
      field.select();
      try {
        return document.execCommand('copy');
      } catch {
        return false;
      }
    }
  }

  private onChange(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const setting = target.dataset.setting;
    if (!setting) return;
    let value: number | boolean | string;
    if (target instanceof HTMLSelectElement) value = JSON.parse(target.value) as number | string;
    else if (target.type === 'checkbox') value = target.checked;
    else value = Number(target.value);
    this.emit({ type: 'change_setting', setting: setting as SettingId, value });
    // The model has the last word on every control: draw the panel again from it.
    const panel = this.parts.get('panel');
    if (panel) panel.signature = '';
  }

  /** A slider's wash follows the bead while it is dragged. The value is sent when it is let go. */
  private onInput(event: Event): void {
    const target = event.target;
    // The Feedback card's box and its name line (feedback.ts).
    const feedback = feedbackInputIntent(target);
    if (feedback) return void this.emit(feedback);
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type === 'range') this.fillSlider(target);
    // What is typed on a line goes to the model at once, and the model's wording of it comes back next frame.
    const field = target.dataset.field;
    if (field === 'name' || field === 'code') this.emit({ type: 'crew_field', field, value: target.value });
  }

  private fillSlider(slider: HTMLInputElement): void {
    const minimum = Number(slider.min);
    const maximum = Number(slider.max);
    const share = maximum > minimum ? (Number(slider.value) - minimum) / (maximum - minimum) : 0;
    slider.style.setProperty('--v', share.toFixed(4));
  }

  private onPointerOver(event: Event): void {
    this.tileMenu.point(event.target);
    const target = event.target instanceof Element ? event.target.closest('button:not([disabled])') : null;
    if (target === this.hovered) return;
    this.hovered = target;
    if (target) this.emit({ type: 'hover' });
  }

  // --- Keyboard ---------------------------------------------------------------------

  private setKeyboardNavigation(active: boolean): void {
    if (this.keyboardNavigation === active) return;
    this.keyboardNavigation = active;
    this.root?.classList.toggle('iw-by-keys', active);
  }

  /** The element holding the controls the keyboard may reach right now. */
  private topSurface(): HTMLElement | null {
    const name: PartName | null = this.surface === 'work' ? 'work' : this.surface === 'confirm' ? 'confirm' : this.surface.startsWith('panel') ? 'panel'
      : this.surface === 'lobby' ? 'lobby' : null;
    if (!name) return null;
    const surface = this.parts.get(name)!.element;
    return name === 'lobby' ? surface.querySelector<HTMLElement>('dialog.iw-keepsake[open]') ?? surface : surface;
  }

  private focusableControls(): HTMLElement[] {
    // While the inventory's tile menu is open the keyboard walks its lines alone.
    const surface = this.tileMenu.scope(this.topSurface());
    if (!surface) return [];
    return Array.from(surface.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), details > summary'))
      .filter((control) => control.tabIndex >= 0 && control.getClientRects().length > 0);
  }

  private focusEmptyField(): void {
    const fields = Array.from(this.topSurface()?.querySelectorAll<HTMLInputElement>('input[data-field]:not([disabled])') ?? []);
    (fields.find((field) => field.value === '') ?? (this.keyboardNavigation ? this.focusableControls()[0] : undefined))?.focus();
  }

  private moveFocus(backwards: boolean): void {
    const controls = this.focusableControls();
    if (controls.length === 0) return;
    const current = controls.indexOf(document.activeElement as HTMLElement);
    const next = current < 0 ? (backwards ? controls.length - 1 : 0) : (current + (backwards ? -1 : 1) + controls.length) % controls.length;
    controls[next]!.focus();
  }

  /**
   * Keys that work the menus. Esc is never touched: backing out belongs to the session. The one exception is
   * the inventory's tile menu: Esc closes that menu and the inventory stays open.
   *
   * The rule is the one the game already has for sliders: a key pressed on a
   * focused control belongs to the control, and otherwise to the game.
   *
   * - Arrow keys step through the controls of the open menu.
   * - Tab and Shift+Tab do the same once a control has the focus. Before that the
   *   game gets Tab first (it is the inventory key in play), and only a Tab the
   *   game did nothing with moves the focus.
   * - Enter and Space press the focused button, and nothing else.
   * - Page Up and Page Down scroll a long panel.
   */
  private onKeyDown(event: KeyboardEvent): void {
    // While the built view holds the screen every key is the game's: any one of them ends it.
    if (event.ctrlKey || event.metaKey || event.altKey || this.capturing || this.builtDismiss) return;
    const target = event.target instanceof Element ? event.target : null;
    // A note that offers a key (a dropped stack's way back) has it for as long as it stands, in a panel and in play.
    // Not while a line is being typed on, and the game never sees the key.
    if (target instanceof HTMLInputElement && target.hasAttribute('data-canoe-name')
      && event.code !== 'Escape' && event.code !== 'Tab') {
      event.stopImmediatePropagation();
      if (!event.isComposing && event.key === 'Enter') {
        event.preventDefault();
        target.closest('.iw-inscription')?.querySelector<HTMLButtonElement>('[data-name-boat]')?.click();
      }
      return;
    }
    const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    // The vote card's Yes and No keys are the card's while it stands (vote.ts), in a panel and in play.
    const offered = typing ? null : toastKeyIntent(this.toasts, event.code) ?? voteKeyIntent(this.vote, event.code);
    if (offered) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) this.emit(offered);
      return;
    }
    if (this.job) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === 'Tab') {
        this.setKeyboardNavigation(true);
        this.moveFocus(event.shiftKey);
      } else if (this.keyboardNavigation && target instanceof HTMLButtonElement && target.closest('.iw-work')
        && (event.code === 'Enter' || event.code === 'Space')) {
        if (!event.repeat) target.click();
      } else {
        const action = workKey(this.job, event.code, event.repeat);
        if (action) this.emit(action);
      }
      return;
    }
    const camp = this.topSurface()?.querySelector<HTMLElement>('.iw-camp-plan');
    const onPlan = target?.closest('.iw-camp-plan');
    const aiming = camp?.dataset.aim === 'yes';
    if (camp && !typing && ((aiming && event.code === 'Escape')
      || ((aiming || onPlan) && ['KeyQ', 'KeyE'].includes(event.code))
      || (onPlan && event.code.startsWith('Arrow')))) {
      const key = event.code;
      const move = (event.shiftKey ? .5 : .125) / 12;
      if (key === 'Escape' && camp.dataset.aim === 'yes') this.emit({ type: 'aim_camp', clear: true });
      else if (key === 'KeyQ' || key === 'KeyE') this.emit({ type: 'aim_camp', turn: (key === 'KeyQ' ? -1 : 1) * (event.shiftKey ? 1 : 15) });
      else if (key.startsWith('Arrow') && target?.closest('.iw-camp-plan')) this.emit({ type: 'aim_camp',
        dx: key === 'ArrowLeft' ? -move : key === 'ArrowRight' ? move : 0,
        dy: key === 'ArrowDown' ? move : key === 'ArrowUp' ? -move : 0 });
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (event.code === 'Escape' && this.tileMenu.escape()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const surface = this.topSurface();
    if (!surface) return;
    if (surface instanceof HTMLDialogElement && event.code === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      surface.close();
      return;
    }
    // The pick screen (cast.ts): Left and Right move its mark, Enter presses its one button.
    if (this.surface === 'panel:character_select' && this.lastPanel?.id === 'character_select'
      && castKeyDown(surface, this.lastPanel, event, (intent) => this.emit(intent))) {
      this.setKeyboardNavigation(true);
      return;
    }
    // A box of several lines (the Feedback card's) keeps its arrows, its Enter and its Space, as a line does.
    const inField = target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;
    const onControl = target !== null && surface.contains(target) && (inField || target instanceof HTMLButtonElement || target instanceof HTMLElement && target.matches('details > summary'));
    if (!inField && this.surface === 'panel:inventory' && this.tileMenu.quickKey(event)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    // The map's zoom (chart.ts): + and - zoom on the middle, 0 shows the whole sheet. The game never sees them here.
    const zoomKey = this.surface === 'panel:map' && !inField ? MAP_ZOOM_KEYS[event.code] ?? MAP_ZOOM_KEYS[`key:${event.key}`] : undefined;
    if (zoomKey && this.mapChart.zoomKey(zoomKey)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    switch (event.code) {
      case DROP_KEY_CODE: {
        // The drop key with the pointer on an inventory tile drops that stack, and the game never sees the key.
        // Not while a line is being typed on, and not while the key is held down.
        const tile = inField ? null : surface.querySelector<HTMLElement>('.iw-item-pick:hover');
        const drop = tile && tile.dataset.detail !== undefined ? quickIntent(this.lastPanel, tile.dataset.detail, 'drop') : null;
        if (!drop) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!event.repeat) this.emit(drop);
        return;
      }
      case 'Tab':
        event.preventDefault();
        if (onControl) {
          event.stopImmediatePropagation();
          this.setKeyboardNavigation(true);
          this.moveFocus(event.shiftKey);
        } else {
          this.pendingTab = { backwards: event.shiftKey, stack: this.stack };
        }
        return;
      case 'ArrowDown':
      case 'ArrowRight':
      case 'ArrowUp':
      case 'ArrowLeft':
        if (inField && !(target instanceof HTMLInputElement && target.dataset.kettleSwitch)) return; // sliders and pickers use their own arrows
        event.preventDefault();
        this.setKeyboardNavigation(true);
        this.moveFocus(event.code === 'ArrowUp' || event.code === 'ArrowLeft');
        return;
      case 'PageDown':
      case 'PageUp': {
        const body = surface.querySelector<HTMLElement>('.iw-body');
        if (!body) return;
        event.preventDefault();
        body.scrollTop += (event.code === 'PageDown' ? 0.8 : -0.8) * body.clientHeight;
        return;
      }
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (this.surface === 'lobby' && !onControl && !(surface instanceof HTMLDialogElement)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.setKeyboardNavigation(true);
          if (!event.repeat) surface.querySelector<HTMLButtonElement>('[data-kettle-start]')?.click();
          return;
        }
        // Enter on a line that is typed on presses the card's main button.
        if (event.code !== 'Space' && target instanceof HTMLInputElement && target.dataset.field) {
          event.preventDefault();
          event.stopImmediatePropagation();
          this.setKeyboardNavigation(true);
          surface.querySelector<HTMLButtonElement>('button[data-primary]:not([disabled])')?.click();
          return;
        }
        // The focused button takes the press. The game must not also act on the key.
        if (onControl && !inField) {
          this.setKeyboardNavigation(true);
          event.stopImmediatePropagation();
        }
        return;
      default:
    }
  }

  // --- The cut mark -----------------------------------------------------------------

  /**
   * Show the pen mark under the open panel's body while the body goes on below its bottom edge, and hide it when
   * it does not: a panel that fits, or one scrolled to its end. Only ever a flag on a still mark: nothing moves.
   */
  private markCut(): void {
    const veil = this.parts.get('panel')?.element;
    const mark = veil?.querySelector<HTMLElement>('.iw-cut');
    if (!veil || !mark) return;
    const body = veil.querySelector<HTMLElement>('.iw-body');
    // A pixel or two of rounding is not a cut.
    const more = body !== null && !veil.hidden && body.scrollHeight - body.clientHeight - body.scrollTop > 2;
    if (mark.hidden === more) mark.hidden = !more;
    // At large text sizes the dial can fit while its key is below the fold.
    // Read the key's existing box even while a station has focus.
    if (body?.classList.contains('iw-campsite')) {
      const key = body.querySelector<HTMLElement>('.iw-map-key');
      if (key) {
        const clipped = more && key.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom - 2;
        key.parentElement?.toggleAttribute('data-read-above', clipped);
      }
    }
  }

  // --- Drawing ----------------------------------------------------------------------

  private draw(name: PartName, signature: string, build: () => ViewNode[]): boolean {
    const part = this.parts.get(name);
    if (!part || part.signature === signature) return false;
    part.signature = signature;
    const next = signature === '' ? [] : build();
    reconcile(part.element, part.nodes, next);
    part.nodes = next;
    return true;
  }

  /**
   * Draw the panel, if it or what the inventory shows on it changed (the tile whose menu is open, the tile the info
   * panel is about). `force` draws it even when they did not. A tile that is gone (eaten, moved, dropped, given) takes
   * its menu with it, and both are forgotten when the inventory closes.
   */
  private drawPanel(panel: PanelModel | null, force = false): boolean {
    this.lastPanel = panel;
    this.tileMenu.follow(panel);
    const part = this.parts.get('panel');
    if (force && part) part.signature = '';
    const signature = panel ? `${JSON.stringify(panel)}|${this.tileMenu.signature}` : '';
    if (!this.draw('panel', signature, () => panelView(panel!, this.tileMenu.shown))) return false;
    const veil = this.parts.get('panel')!.element;
    veil.hidden = !panel;
    this.paint.sync(veil, panel?.id === 'canoe_builder' ? panel.paint : null);
    for (const slider of veil.querySelectorAll<HTMLInputElement>('input[type="range"]')) this.fillSlider(slider);
    this.capturing = panel?.id === 'settings' && panel.bindings.some((binding) => binding.slots.some((slot) => slot.capturing));
    // What the panel holds changed, so how far it runs may have.
    this.markCut();
    // The inventory's tile menu is put beside its tile, before the browser paints it.
    this.tileMenu.drawn();
    return true;
  }

  private drawToasts(model: InterfaceModel): void {
    const { panel, lobby } = model;
    let toastSignature = '';
    let pickupSignature = '';
    for (const toast of model.toasts) {
      if (toast.pickup?.latest) pickupSignature += `${toast.id}:${toast.pickup.count}|`;
      toastSignature += `${toast.id}|${toast.tone}|${toast.life === 0}|${toast.text}|${toast.action ? `${toast.action.label}|${toast.action.keyLabel}` : ''}\n`;
    }
    const still = model.chart?.reduceMotion ?? lobby?.reduceMotion ?? false;
    const stack = this.parts.get('toasts')!.element;
    stack.classList.toggle('iw-toasts-still', still || panel?.id === 'inventory');
    this.draw('pickups', panel || model.note || model.work || model.built || model.arrival ? '' : pickupSignature,
      () => pickupsView(model.toasts));
    this.parts.get('pickups')!.element.classList.toggle('iw-pickups-still', still);
    // Measure only on a change of order, never on the timer ticks. The button
    // on a dropped stack must stay immediately clickable.
    const shifted = this.toasts.length && model.toasts.length && !panel && !still
      && (this.toasts.length !== model.toasts.length || this.toasts.some((t, i) => t.id !== model.toasts[i]?.id))
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const positions = shifted ? Array.from(stack.children, row => [row, row.getBoundingClientRect().top] as const) : null;
    this.toasts = model.toasts;
    this.draw('toasts', toastSignature, () => toastsView(model.toasts));
    if (!positions) return;
    for (const [row, top] of positions) {
      if (!row.isConnected || row.classList.contains('iw-toast-offer')) continue;
      const dy = top - row.getBoundingClientRect().top;
      if (Math.abs(dy) > 1) row.animate([{ translate: `0 ${dy}px` }, { translate: 'none' }], { duration: 210, easing: 'ease-out' });
    }
  }

  update(model: InterfaceModel): void {
    const root = this.root;
    if (!root || !this.hud || !this.compass) return;
    const rescaled = model.uiScale !== this.scale;
    if (rescaled) {
      this.scale = model.uiScale;
      document.documentElement.style.setProperty('--iw-scale', String(model.uiScale));
    }
    if (model.paused !== this.paused) {
      this.paused = model.paused;
      root.classList.toggle('iw-paused', model.paused);
    }

    const { lobby, hud, panel, confirm, debug } = model;
    const part = (name: PartName): HTMLElement => this.parts.get(name)!.element;

    const lobbyChanged = this.draw('lobby', lobby ? JSON.stringify(lobby) : '', () => lobbyView(lobby!));
    if (lobbyChanged) part('lobby').hidden = !lobby;

    if ((hud !== null) !== this.hudShown) {
      this.hudShown = hud !== null;
      this.hud.hidden = !hud;
    }
    // Which edge cards a sheet leaves up. The health card's slim row is drawn by the view itself: what it leaves out
    // takes the hidden attribute (views.ts), so it is neither on the screen nor read aloud.
    const edges = edgeCardsFor(panel, (hud?.crew.length ?? 0) > 1);
    const vitalsSmall = edges === 'small';
    this.draw('vitals', hud ? JSON.stringify([hud.meters, hud.water, hud.canoeLines, model.patternedMeters, hud.crew, vitalsSmall]) : '',
      () => vitalsView(hud!, model.patternedMeters, vitalsSmall));
    this.draw('notes', hud ? JSON.stringify([hud.clockText, hud.night, hud.weatherText, hud.stormWarning, hud.placeText, hud.trackers, hud.questChange, hud.pins, hud.crew.length]) : '',
      () => notesView(hud!));
    // One standing slip under the prompt: the line's trouble when there is any, the tip otherwise.
    const lineNote = hud?.lineNote ?? null;
    const tip = hud?.crossingHint;
    if (tip) this.draw('hint', JSON.stringify(tip), () => crossingView(tip));
    else this.draw('hint', lineNote !== null ? `line|${lineNote}` : hud?.hint ? `${hud.hintWarning}|${hud.hint}` : '',
      () => (lineNote !== null ? lineNoteView(lineNote) : hintView(hud!.hint!, hud!.hintWarning)));
    this.draw('prompt', hud?.prompt ? JSON.stringify(hud.prompt) : '', () => promptView(hud!.prompt!));
    const shortcuts = hud && !panel && !confirm && !model.note && !model.work && !model.built && !hud.prompt?.shore
      ? hud.shortcutKeys : null;
    this.draw('hotbar', hud ? JSON.stringify([hud.hotbar, shortcuts, tip?.panel]) : '', () => [
      ...hotbarView(hud!.hotbar), ...shortcutsView(shortcuts, tip?.panel),
    ]);
    // The paddler's card stands only over open play: a sheet, a talk, a note or a card in the middle takes the screen.
    const beside = shortcuts && !model.arrival ? hud!.sideActions : [];
    this.draw('side', beside.length ? JSON.stringify(beside) : '', () => sideActionsView(beside));
    if (hud) {
      this.hud.classList.toggle('iw-night', hud.night);
      this.compass.update(hud.compass);
    }

    this.drawToasts(model);
    // The crew's vote on a canoe build (vote.ts): drawn again only when a word or a number on it changes.
    this.vote = model.vote ?? null;
    this.draw('vote', this.vote ? JSON.stringify(this.vote) : '', () => voteView(this.vote!));
    // The arrival card (arrival.ts): its words are written once, and only its ink's styles change from frame to frame.
    this.draw('arrival', model.arrival ? JSON.stringify(model.arrival) : '', () => arrivalView(model.arrival!));
    // Tom's trip plan over the start of a new game (notebook.ts): a card, not a panel. The keys stay the game's.
    this.draw('note', model.note ? JSON.stringify(model.note) : '', () => notebookView(model.note!));

    const panelChanged = this.drawPanel(panel);
    if (!panelChanged && rescaled) this.markCut();
    this.mapChart.follow(panel?.id === 'map' ? part('panel') : null, model.chart, panelChanged || rescaled);
    if (panelChanged) this.mapMotion.follow(root, part('panel').querySelector('.iw-panel-map'),
      !!model.chart?.reduceMotion || !!lobby || (!!panel && panel.id !== 'map'));
    if ((panel?.id === 'dialogue') !== this.dialogue) {
      this.dialogue = panel?.id === 'dialogue';
      part('panel').classList.toggle('iw-veil-clear', this.dialogue);
    }
    if (edges !== this.edges) {
      this.edges = edges;
      setEdgeCardsHidden([part('notes'), part('hint'), part('prompt')], edges !== 'shown');
      setEdgeCardsHidden([part('vitals')], edges === 'hidden');
      root.classList.toggle('iw-sheet-open', edges !== 'shown');
      root.classList.toggle('iw-vitals-small', edges === 'small');
    }
    if (this.draw('confirm', confirm ? JSON.stringify(confirm) : '', () => confirmView(confirm!))) part('confirm').hidden = !confirm;
    this.followBuilt(model, root);
    const work = model.work ?? null;
    this.job = work?.kind ?? null;
    if (this.draw('work', work ? JSON.stringify([work,model.chart?.reduceMotion]) : '', () => workView(work!, !!model.chart?.reduceMotion))) {
      part('work').hidden = !work;
      root.classList.toggle('iw-working', !!work);
    }
    if (this.draw('debug', debug ? JSON.stringify(debug) : '', () => debugView(debug!))) {
      part('debug').hidden = this.parts.get('debug')!.nodes.length === 0;
    }

    // A control that was switched off while it held the keyboard (a name line once the room is open, a
    // button whose turn is over) would swallow every key after it. Let go of it, and hand a player who
    // steers by key the card's main button, or failing that its last control: the way out, never a
    // button that undoes something.
    const held = document.activeElement;
    if (held instanceof HTMLElement && root.contains(held) && (held as HTMLButtonElement | HTMLInputElement).disabled === true) {
      held.blur();
      if (this.keyboardNavigation) {
        (this.topSurface()?.querySelector<HTMLElement>('button[data-primary]:not([disabled])') ?? this.focusableControls().at(-1))?.focus();
      }
    }

    // What lies under a panel or a dialog can be seen but not used.
    const covered = panel !== null || confirm !== null || !!work;
    if (lobbyChanged || (lobby && covered !== this.covered)) this.lake.follow(part('lobby'), lobby, covered, this.emit);
    if (covered !== this.covered) {
      this.covered = covered;
      part('lobby').inert = covered;
      part('lobby').classList.toggle('iw-dim', covered);
      this.hud.inert = covered;
    }
    if ((confirm !== null || !!work) !== this.confirming) {
      this.confirming = confirm !== null || !!work;
      part('panel').inert = this.confirming;
    }

    const surface = work ? 'work' : confirm ? 'confirm' : panel ? `panel:${panel.id}` : lobby ? 'lobby' : '';
    const stack = `${model.screen}|${model.openPanels.join(',')}|${confirm ? 1 : 0}`;
    if (surface !== this.surface) {
      this.surface = surface;
      // A player steering by key lands on the first control of whatever just opened.
      // Back in play with nothing open, the keyboard is the game's again.
      if (!surface || work) this.setKeyboardNavigation(false);
      // A card with a line to type on opens with the caret on the first empty one.
      else if (surface.startsWith('panel:crew_')) this.focusEmptyField();
      else if (surface === 'panel:feedback') focusFeedbackNote(this.topSurface());
      // The pick screen opens with the keyboard on the marked card, not the first one.
      else if (surface === 'panel:character_select' && this.keyboardNavigation) focusMarkedCard(this.topSurface());
      else if (this.keyboardNavigation) this.focusableControls()[0]?.focus();
    } else if (this.pendingTab && this.pendingTab.stack === stack) {
      this.setKeyboardNavigation(true);
      this.moveFocus(this.pendingTab.backwards);
    }
    this.pendingTab = null;
    this.stack = stack;
  }

  /**
   * The built view: while the model carries it, the panel, the HUD and the notes are put away (hidden, not taken
   * down: a long panel keeps its place) and the slip that names the piece is written. All at once, both ways.
   */
  private followBuilt(model: InterfaceModel, root: HTMLElement): void {
    const built = model.built;
    this.draw('built', built ? JSON.stringify([built.kicker, built.title, built.text, built.hint]) : '', () => builtView(built!));
    const holding = built !== null;
    if (holding === (this.builtDismiss !== null)) return;
    this.builtDismiss = built ? built.dismiss : null;
    if (holding) {
      const held = document.activeElement;
      this.heldBeforeBuilt = held instanceof HTMLElement && root.contains(held) ? held : null;
      // Before the controls are hidden: a hidden control that kept the keyboard would press itself on Enter.
      this.heldBeforeBuilt?.blur();
    }
    root.classList.toggle('iw-holding', holding);
    this.parts.get('built')!.element.hidden = !holding;
    if (!holding) {
      // A player steering by key is back on the button they pressed, if it can still be pressed.
      const back = this.heldBeforeBuilt;
      this.heldBeforeBuilt = null;
      if (this.keyboardNavigation && back && back.isConnected && (back as HTMLButtonElement).disabled !== true) back.focus();
    }
  }

  dispose(): void {
    this.abort.abort();
    this.lake.dispose();
    this.paint.dispose();
    if (this.faceTimer !== null) clearTimeout(this.faceTimer);
    this.faceTimer = null;
    document.documentElement.classList.remove('iw-document');
    document.documentElement.style.removeProperty('--iw-scale');
    if (this.root) {
      this.root.classList.remove('iw', 'iw-by-keys', 'iw-paused', 'iw-faces-pending', 'iw-holding');
      this.root.textContent = '';
    }
    this.parts.clear();
    this.mapMotion.dispose();
    this.mapChart.dispose();
    this.hud = null;
    this.compass = null;
    this.root = null;
  }
}
