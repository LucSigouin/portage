/**
 * The country room's pins, on the dev server only (`country.ts` imports this behind `import.meta.env.DEV`, so a
 * build holds none of it). A click on the ground opens a new pin: its spot, what it is near, a picture of the view,
 * and a note. Saved, it goes to the dev server (`/__pins`, `pinbook.ts`), which writes it to disk. The list flies
 * back to any pin, and a pin's note can be changed or the pin deleted.
 */
import { WORLD_ID } from '../data/country.ts';
import type { CountryRoom, Spot } from './country.ts';
import { FIELD_OF_VIEW, FRAMINGS, frameSpot } from './flight.ts';
import type { Flight } from './flight.ts';
import type { SpotFacts } from './marks.ts';
import { PIN_ROUTE, pinId } from './pinbook.ts';
import type { Pin, PinDraft, PinFile } from './pinbook.ts';

function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
const metres = (value: number): string => `${value.toFixed(Math.abs(value) >= 100 ? 0 : 1)} m`;
const degrees = (radians: number): number => Number(((radians * 180) / Math.PI).toFixed(2));

interface Editing {
  /** A pin not saved yet has no record. */
  pin: Pin | null;
  draft: PinDraft;
  picture: Blob | null;
  spot: Spot;
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

class Pins {
  private readonly room: CountryRoom;
  private readonly list: HTMLElement;
  private readonly count: HTMLElement;
  private readonly editor: HTMLElement;
  private readonly markers = new Map<string, HTMLElement>();
  private readonly draftMarker: HTMLElement;
  private pins: Pin[] = [];
  private editing: Editing | null = null;
  private loaded = false;

  constructor(room: CountryRoom) {
    this.room = room;
    const side = room.side;
    side.append(make('h2', '', 'Pins'));
    const where = make('p', 'vw-note cr-pin-where', room.book ? `Book "${room.book}": scratch/portage/map/pins/${room.book}/` : 'Saved to scratch/portage/map/pins/pins.json, a picture each.');
    this.count = make('p', 'vw-count', 'Loading…');
    this.editor = make('form', 'cr-editor');
    this.editor.hidden = true;
    this.list = make('ol', 'cr-pins');
    side.append(where, this.editor, this.count, this.list);
    this.draftMarker = make('span', 'cr-pin cr-pin-draft', '+');
    this.draftMarker.hidden = true;
    room.overlay.append(this.draftMarker);
    room.onPick = (spot, facts) => void this.start(spot, facts);
    room.afterDraw.push(() => this.place());
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.editing) {
        event.preventDefault();
        this.close();
      }
    });
    void this.load();
  }

  private address(tail = ''): string {
    return `${PIN_ROUTE}${tail}${this.room.book ? `?book=${this.room.book}` : ''}`;
  }

  private async load(): Promise<void> {
    try {
      const reply = await fetch(this.address(), { cache: 'no-store' });
      if (!reply.ok) throw new Error(`the dev server said ${reply.status}`);
      this.pins = ((await reply.json()) as PinFile).pins;
      this.loaded = true;
    } catch (error) {
      this.count.textContent = `The pins could not be read: ${error instanceof Error ? error.message : String(error)}`;
      return;
    }
    this.render();
  }

  private render(): void {
    this.count.textContent = this.pins.length === 0 ? 'No pins yet. Click the ground to drop one.' : `${this.pins.length} pin${this.pins.length === 1 ? '' : 's'}`;
    this.list.replaceChildren();
    for (const marker of this.markers.values()) marker.remove();
    this.markers.clear();
    this.pins.forEach((pin, index) => {
      const row = make('li', 'cr-pin-row');
      row.dataset.id = pin.id;
      const go = make('button', 'cr-pin-go');
      go.type = 'button';
      go.title = 'Fly to the camera this pin was dropped from';
      const picture = make('img', 'cr-pin-picture');
      picture.alt = '';
      picture.loading = 'lazy';
      picture.src = this.address(`/${pin.id}.png`);
      const words = make('span', 'cr-pin-words');
      words.append(make('strong', '', `${index + 1}. ${pin.note || '(no note)'}`), make('small', '', `${pin.placeName} · ${pin.lakeId} · x ${pin.x.toFixed(1)}, z ${pin.z.toFixed(1)}`));
      go.append(picture, words);
      go.addEventListener('click', () => this.flyTo(pin));
      const tools = make('span', 'cr-pin-tools');
      const edit = make('button', 'iw-btn iw-small', 'Edit');
      edit.type = 'button';
      edit.addEventListener('click', () => this.edit(pin));
      const remove = make('button', 'iw-btn iw-small cr-pin-delete', 'Delete');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        if (remove.dataset.sure !== 'yes') {
          remove.dataset.sure = 'yes';
          remove.textContent = 'Delete for good?';
          return;
        }
        void this.remove(pin);
      });
      tools.append(edit, remove);
      row.append(go, tools);
      this.list.append(row);
      const marker = make('span', 'cr-pin', String(index + 1));
      marker.title = pin.note;
      this.room.overlay.append(marker);
      this.markers.set(pin.id, marker);
    });
    this.place();
  }

  /** Every pin's mark where its spot is on the picture. */
  private place(): void {
    const width = this.room.overlay.clientWidth;
    const height = this.room.overlay.clientHeight;
    const put = (node: HTMLElement, spot: Spot): void => {
      const at = this.room.project(spot);
      const shown = at !== null && at.x > -20 && at.y > -20 && at.x < width + 20 && at.y < height + 20;
      node.hidden = !shown;
      if (shown) node.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    };
    for (const pin of this.pins) {
      const marker = this.markers.get(pin.id);
      if (marker) put(marker, { x: pin.x, y: Math.max(0, pin.ground), z: pin.z });
    }
    if (this.editing && !this.editing.pin) put(this.draftMarker, this.editing.spot);
    else this.draftMarker.hidden = true;
  }

  private cameraOf(flight: Flight): PinDraft['camera'] {
    return { x: Number(flight.x.toFixed(3)), y: Number(flight.y.toFixed(3)), z: Number(flight.z.toFixed(3)), yaw: degrees(flight.yaw), pitch: degrees(flight.pitch), fieldOfView: FIELD_OF_VIEW };
  }

  private async start(spot: Spot, facts: SpotFacts): Promise<void> {
    const draft: PinDraft = {
      id: pinId(new Date()),
      note: '',
      x: Number(spot.x.toFixed(3)),
      z: Number(spot.z.toFixed(3)),
      ground: Number(facts.ground.toFixed(3)),
      afloat: facts.afloat,
      placeId: facts.placeId,
      placeName: facts.placeName,
      placeGap: Number(facts.placeGap.toFixed(2)),
      lakeId: facts.lakeId,
      lakeGap: Number(facts.lakeGap.toFixed(2)),
      camera: this.cameraOf(this.room.flight()),
      world: WORLD_ID,
    };
    this.editing = { pin: null, draft, picture: null, spot };
    this.open('New pin');
    this.room.redraw();
    // The picture is the view as it is now, the spot marked: taken before the note is typed.
    this.editing.picture = await this.room.capture(spot, `${this.pins.length + 1}`);
  }

  private edit(pin: Pin): void {
    const { created: _created, updated: _updated, picture: _picture, ...draft } = pin;
    this.editing = { pin, draft, picture: null, spot: { x: pin.x, y: Math.max(0, pin.ground), z: pin.z } };
    this.open(`Pin ${this.pins.indexOf(pin) + 1}`);
  }

  private open(title: string): void {
    const editing = this.editing as Editing;
    const { draft } = editing;
    const form = this.editor;
    form.replaceChildren();
    form.hidden = false;
    form.append(make('h3', '', title));
    const facts = make('dl', 'vw-rows cr-pin-facts');
    const rows: [string, string][] = [
      ['Spot', `x ${draft.x.toFixed(2)}, z ${draft.z.toFixed(2)}`],
      ['Ground', draft.afloat ? `water, the bed ${metres(-draft.ground)} down` : metres(draft.ground)],
      ['Near', `${draft.placeName} (${draft.placeId}), ${draft.placeGap <= 0 ? 'on its ground' : `${metres(draft.placeGap)} off`}`],
      ['Lake', `${draft.lakeId}, ${draft.lakeGap < 0 ? `${metres(-draft.lakeGap)} out from the shore` : `${metres(draft.lakeGap)} inland`}`],
    ];
    for (const [name, value] of rows) {
      const row = make('div');
      row.append(make('dt', '', name), make('dd', '', value));
      facts.append(row);
    }
    form.append(facts);
    const label = make('label', 'cr-note');
    label.append(make('span', '', 'What to fix or add here'));
    const note = make('textarea');
    note.rows = 4;
    note.maxLength = 4000;
    note.value = draft.note;
    note.placeholder = 'e.g. a gap in the bush, a rock floating, put the depot here…';
    label.append(note);
    form.append(label);
    const buttons = make('div', 'cr-editor-buttons');
    const save = make('button', 'iw-btn iw-small iw-go', 'Save pin');
    save.type = 'submit';
    const cancel = make('button', 'iw-btn iw-small', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => this.close());
    buttons.append(save, cancel, make('small', 'vw-note', 'Enter saves, Shift+Enter a new line, Esc cancels'));
    form.append(buttons);
    form.onsubmit = (event) => {
      event.preventDefault();
      void this.save(note.value);
    };
    note.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        void this.save(note.value);
      }
    });
    note.focus();
  }

  private close(): void {
    this.editing = null;
    this.editor.hidden = true;
    this.editor.replaceChildren();
    this.room.redraw();
    (document.querySelector('.cr-stage') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  private async save(note: string): Promise<void> {
    const editing = this.editing;
    if (!editing) return;
    try {
      if (editing.pin) {
        const reply = await fetch(this.address(`/${editing.pin.id}`), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note }) });
        if (!reply.ok) throw new Error(((await reply.json()) as { error: string }).error);
        const changed = (await reply.json()) as Pin;
        this.pins = this.pins.map((pin) => (pin.id === changed.id ? changed : pin));
        this.room.say('Pin changed.');
      } else {
        // The picture may still be on its way when Enter comes quickly.
        for (let tries = 0; !editing.picture && tries < 100; tries += 1) await new Promise((resolve) => window.setTimeout(resolve, 50));
        if (!editing.picture) throw new Error('the picture of the view could not be taken');
        const body = JSON.stringify({ pin: { ...editing.draft, note }, picture: await toBase64(editing.picture) });
        const reply = await fetch(this.address(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        if (!reply.ok) throw new Error(((await reply.json()) as { error: string }).error);
        this.pins.push((await reply.json()) as Pin);
        this.room.say(`Pin ${this.pins.length} saved.`);
      }
    } catch (error) {
      this.room.say(`Not saved: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    this.close();
    this.render();
  }

  private async remove(pin: Pin): Promise<void> {
    try {
      const reply = await fetch(this.address(`/${pin.id}`), { method: 'DELETE' });
      if (!reply.ok) throw new Error(((await reply.json()) as { error: string }).error);
    } catch (error) {
      this.room.say(`Not deleted: ${error instanceof Error ? error.message : String(error)}`);
      return;
    }
    this.pins = this.pins.filter((other) => other.id !== pin.id);
    if (this.editing?.pin?.id === pin.id) this.close();
    this.room.say('Pin deleted (kept in the trash folder).');
    this.render();
  }

  /** Back to the camera the pin was dropped from: a cut, not a glide. Without one, a framing of the spot. */
  private flyTo(pin: Pin): void {
    const c = pin.camera;
    const flight: Flight = c ? { x: c.x, y: c.y, z: c.z, yaw: (c.yaw * Math.PI) / 180, pitch: (c.pitch * Math.PI) / 180 } : frameSpot(pin.x, pin.z, Math.max(0, pin.ground), FRAMINGS.pin);
    this.room.jump(flight);
    this.room.say(`At pin ${this.pins.indexOf(pin) + 1}${pin.note ? `: ${pin.note}` : ''}`);
  }

  probe(): { loaded: boolean; pins: Pin[]; editing: boolean; pictureReady: boolean } {
    return { loaded: this.loaded, pins: this.pins.map((pin) => ({ ...pin })), editing: this.editing !== null, pictureReady: this.editing?.picture != null };
  }
}

declare global {
  interface Window {
    pins?: Pins;
  }
}

export function mountPins(room: CountryRoom): void {
  window.pins = new Pins(room);
}
