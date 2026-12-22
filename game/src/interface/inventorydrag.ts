/** A small movement is still a click. Once the tile lifts, use the inventory's
 * existing commands and never let the release also eat, use or drop the item. */
import type { InterfaceIntent, PanelModel } from '../client/contracts.ts';
import type { TileMenuHost } from './inventorymenu.ts';

type Inventory = Extract<PanelModel, { id: 'inventory' }>;
type Area = 'backpack' | 'cargo' | 'belt' | 'quick';
interface Place { area: Area; index: number; element: HTMLElement }
interface Drag {
  id: number;
  x: number;
  y: number;
  source: Place;
  item: string;
  ghost?: HTMLElement;
  target?: HTMLElement;
}

function placeAt(element: Element | null): Place | null {
  if (!element?.closest('.iw-panel-inventory')) return null;
  const quick = element.closest<HTMLElement>('.iw-supply-place')?.querySelector<HTMLElement>('[data-slot]');
  if (quick) return { area: 'quick', index: Number(quick.dataset.slot), element: quick };
  if (element.closest('.iw-key-tiles')) return null;
  const section = element.closest<HTMLElement>('.iw-inv-pack, .iw-inv-boat, .iw-inv-belt');
  if (!section) return null;
  const area = section.matches('.iw-inv-pack') ? 'backpack' : section.matches('.iw-inv-boat') ? 'cargo' : 'belt';
  const tile = element.closest<HTMLElement>('.iw-tile');
  const index = tile ? [...tile.parentElement!.children].indexOf(tile) : -1;
  return { area, index, element: tile ?? section };
}

function itemAt(panel: Inventory, { area, index }: Place) {
  const slots = area === 'belt' || area === 'quick' ? panel[area] : panel[area].slots;
  return slots[index]?.itemId;
}

/** Resolve again on release. A crewmate may have emptied the canoe during the drag. */
function move(panel: Inventory, drag: Drag, destination: Place): InterfaceIntent | null {
  const { area, index } = drag.source;
  const { area: target, index: to } = destination;
  if (itemAt(panel, drag.source) !== drag.item || (target === area && to === index)) return null;
  if (area === 'belt') {
    if (target !== 'belt') return null;
    return panel.belt[index]?.buttons.find(({ intent, enabled }) => enabled && intent.type === 'command'
      && intent.command.type === 'move_tool' && intent.command.slot === panel.belt[to]?.slot)?.intent ?? null;
  }
  if (area === 'quick') {
    const slot = panel.quick[index];
    if (target === 'belt' || !slot.itemId || (target === 'cargo' && !panel.cargo.accessible)) return null;
    return { type: 'command', command: { type: 'move_quick', slot: index, itemId: slot.itemId, to: target === 'quick' ? to : target } };
  }
  const slot = panel[area].slots[index];
  if (target === 'quick') return slot.assignments?.[to] ?? null;
  if (target === 'belt' || !slot.itemId) return null;
  if (target !== area) return slot.buttons.find(b => b.enabled && b.intent === slot.shift)?.intent ?? null;
  if (to < 0 || (area === 'cargo' && !panel.cargo.accessible)) return null;
  return { type: 'command', command: { type: 'move_stack', from: area, slot: index, to, itemId: slot.itemId } };
}

export class InventoryDrag {
  private readonly host: TileMenuHost;
  private readonly dismiss: () => void;
  private drag: Drag | null = null;

  constructor(host: TileMenuHost, dismiss: () => void) {
    this.host = host;
    this.dismiss = dismiss;
  }

  get active(): boolean { return !!this.drag?.ghost; }

  follow(panel: PanelModel | null): void {
    if (this.drag && (panel?.id !== 'inventory' || itemAt(panel, this.drag.source) !== this.drag.item)) this.cancel();
  }

  private cancel(): void {
    const drag = this.drag;
    if (!drag) return;
    this.drag = null;
    drag.ghost?.remove();
    drag.source.element.removeAttribute('data-lifted');
    drag.target?.removeAttribute('data-receive');
    if (drag.source.element.hasPointerCapture(drag.id)) drag.source.element.releasePointerCapture(drag.id);
  }

  private destination(event: PointerEvent, drag: Drag): InterfaceIntent | null {
    const panel = this.host.panel();
    const target = placeAt(document.elementFromPoint(event.clientX, event.clientY));
    const intent = target && panel?.id === 'inventory' ? move(panel, drag, target) : null;
    const highlight = intent && target ? target.element : undefined;
    if (drag.target !== highlight) {
      drag.target?.removeAttribute('data-receive');
      drag.target = highlight;
      highlight?.setAttribute('data-receive', '');
    }
    return intent;
  }

  listen(root: HTMLElement, signal: AbortSignal): void {
    const options = { signal };
    let swallowClick = false;
    root.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      swallowClick = false;
      const panel = this.host.panel();
      if (panel?.id !== 'inventory' || !(event.target instanceof Element)) return;
      const button = event.target.closest('.iw-item-pick, .iw-slot[data-slot]');
      const source = placeAt(button);
      if (!source || source.index < 0 || button?.matches(':disabled')) return;
      const item = itemAt(panel, source);
      if (item) this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, source, item };
    }, options);
    root.addEventListener('click', event => {
      if (!swallowClick || event.detail === 0) return;
      swallowClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { signal, capture: true });
    window.addEventListener('pointermove', event => {
      const drag = this.drag;
      if (!drag || drag.id !== event.pointerId) return;
      if (!drag.ghost) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < (event.pointerType === 'touch' ? 10 : 6)) return;
        swallowClick = true;
        this.dismiss();
        const tile = drag.source.element;
        if (!tile.isConnected) return this.cancel();
        tile.setPointerCapture(drag.id);
        const ghost = document.createElement('div');
        ghost.className = 'iw-drag-item';
        ghost.setAttribute('aria-hidden', 'true');
        const icon = tile.querySelector('.iw-item-ico, .iw-ico');
        if (icon) ghost.append(icon.cloneNode(true));
        ghost.inert = true;
        root.append(ghost);
        drag.ghost = ghost;
        tile.setAttribute('data-lifted', '');
      }
      drag.ghost.style.left = event.clientX + 'px';
      drag.ghost.style.top = event.clientY + 'px';
      this.destination(event, drag);
    }, options);
    window.addEventListener('pointerup', event => {
      const drag = this.drag;
      if (!drag || drag.id !== event.pointerId) return;
      const intent = drag.ghost ? this.destination(event, drag) : null;
      this.cancel();
      if (intent) this.host.emit(intent);
    }, options);
    for (const name of ['pointercancel', 'lostpointercapture'] as const) {
      root.addEventListener(name, event => {
        if (this.drag?.id === event.pointerId && (name === 'pointercancel' || event.target === this.drag.source.element)) this.cancel();
      }, options);
    }
    window.addEventListener('keydown', event => {
      if (!this.active || event.code !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.cancel();
    }, { signal, capture: true });
    window.addEventListener('blur', () => this.cancel(), options);
    signal.addEventListener('abort', () => this.cancel(), { once: true });
  }
}
