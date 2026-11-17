/**
 * The pin book (`src/viewer/pinbook.ts`): the dev server's answers about pins, on a store in memory. A pin is made
 * with its picture, listed, changed, and deleted into the trash; a bad pin, a bad picture or a bad path is refused.
 */
import { describe, expect, it } from 'vitest';
import { answerPins, draftProblem, pinId } from '../../src/viewer/pinbook.ts';
import type { Pin, PinDraft, PinStore } from '../../src/viewer/pinbook.ts';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const NOW = new Date('2026-11-16T22:15:30Z');

function memory(): PinStore & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    read: (path) => files.get(path) ?? null,
    write: (path, data) => void files.set(path, data),
    move: (from, to) => {
      const data = files.get(from);
      if (!data) return;
      files.delete(from);
      files.set(to, data);
    },
  };
}

function draft(id = 'pin-20261116-221530-abcd'): PinDraft {
  return {
    id, note: 'a gap in the bush here', x: 12.345, z: -678.9, ground: 3.2, afloat: false,
    placeId: 'home_knoll', placeName: 'First Fire', placeGap: 40.5, lakeId: 'c-foot', lakeGap: 12,
    camera: { x: 10, y: 50, z: -600, yaw: 12.5, pitch: -40, fieldOfView: 60 }, world: 'lakes-c-2',
  };
}

const send = (store: PinStore, method: string, url: string, body?: unknown) =>
  answerPins({ method, url, body: new TextEncoder().encode(body === undefined ? '' : JSON.stringify(body)) }, store, NOW);
const json = <T>(answer: { body: Uint8Array }): T => JSON.parse(new TextDecoder().decode(answer.body)) as T;

describe('the pin book', () => {
  it('starts empty, makes a pin with its picture, and lists it', () => {
    const store = memory();
    expect(json<{ pins: Pin[] }>(send(store, 'GET', '/__pins')).pins).toEqual([]);
    const made = send(store, 'POST', '/__pins', { pin: draft(), picture: base64(PNG) });
    expect(made.status).toBe(201);
    const pin = json<Pin>(made);
    expect(pin).toMatchObject({ id: 'pin-20261116-221530-abcd', x: 12.345, z: -678.9, placeId: 'home_knoll', lakeId: 'c-foot', picture: 'pin-20261116-221530-abcd.png', created: NOW.toISOString() });
    expect(store.files.get('pin-20261116-221530-abcd.png')).toEqual(PNG);
    const file = json<{ about: string; pins: Pin[] }>({ body: store.files.get('pins.json') as Uint8Array });
    expect(file.about).toContain('country room');
    expect(file.pins).toHaveLength(1);
    expect(json<{ pins: Pin[] }>(send(store, 'GET', '/__pins')).pins[0].note).toBe('a gap in the bush here');
    const picture = send(store, 'GET', '/__pins/pin-20261116-221530-abcd.png');
    expect(picture.type).toBe('image/png');
    expect(picture.body).toEqual(PNG);
  });

  it('changes a note and deletes a pin into the trash, picture and all', () => {
    const store = memory();
    send(store, 'POST', '/__pins', { pin: draft(), picture: base64(PNG) });
    const changed = send(store, 'PATCH', '/__pins/pin-20261116-221530-abcd', { note: 'move the rock' });
    expect(changed.status).toBe(200);
    expect(json<Pin>(changed).note).toBe('move the rock');
    const gone = send(store, 'DELETE', '/__pins/pin-20261116-221530-abcd');
    expect(gone.status).toBe(200);
    expect(json<{ pins: Pin[] }>(send(store, 'GET', '/__pins')).pins).toEqual([]);
    expect(store.files.has('pin-20261116-221530-abcd.png')).toBe(false);
    expect(store.files.get('trash/pin-20261116-221530-abcd.png')).toEqual(PNG);
    expect(json<Pin & { deleted: string }>({ body: store.files.get('trash/pin-20261116-221530-abcd.json') as Uint8Array }).note).toBe('move the rock');
    expect(send(store, 'DELETE', '/__pins/pin-20261116-221530-abcd').status).toBe(404);
  });

  it('keeps a named book apart from the main one', () => {
    const store = memory();
    send(store, 'POST', '/__pins?book=e2e', { pin: draft(), picture: base64(PNG) });
    expect(store.files.has('e2e/pins.json')).toBe(true);
    expect(store.files.has('pins.json')).toBe(false);
    expect(json<{ pins: Pin[] }>(send(store, 'GET', '/__pins')).pins).toEqual([]);
    expect(json<{ pins: Pin[] }>(send(store, 'GET', '/__pins?book=e2e')).pins).toHaveLength(1);
  });

  it('refuses a bad pin, a picture that is not a PNG, a second pin of one id, and paths out of the folder', () => {
    const store = memory();
    expect(send(store, 'POST', '/__pins', { pin: { ...draft(), x: 'east' }, picture: base64(PNG) }).status).toBe(400);
    expect(send(store, 'POST', '/__pins', { pin: draft(), picture: btoa('not a png at all') }).status).toBe(400);
    expect(send(store, 'POST', '/__pins', { pin: { ...draft(), id: '../../etc' }, picture: base64(PNG) }).status).toBe(400);
    expect(send(store, 'POST', '/__pins', { pin: draft(), picture: base64(PNG) }).status).toBe(201);
    expect(send(store, 'POST', '/__pins', { pin: draft(), picture: base64(PNG) }).status).toBe(409);
    expect(send(store, 'GET', '/__pins?book=../up').status).toBe(400);
    expect(send(store, 'GET', '/__pins/..%2F..%2Fsecret.png').status).toBe(404);
    expect(send(store, 'PATCH', '/__pins/pin-20261116-221530-abcd', { note: 5 }).status).toBe(400);
    expect(send(store, 'PUT', '/__pins').status).toBe(405);
    expect([...store.files.keys()].every((path) => !path.includes('..'))).toBe(true);
  });

  it('names a pin by its moment, with four letters', () => {
    const id = pinId(new Date(2026, 10, 16, 9, 5, 7), () => 0);
    expect(id).toBe('pin-20261116-090507-aaaa');
    expect(draftProblem(draft(id))).toBeNull();
    expect(draftProblem({ ...draft(id), camera: { x: 1 } })).toMatch(/camera/);
  });
});
