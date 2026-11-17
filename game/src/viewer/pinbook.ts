/**
 * The pin book: what a pin is, and the dev server's answers about pins (`/__pins`). Pure: the files are reached
 * through a `PinStore`, which `vite.config.ts` gives on the dev server and the tests give in memory.
 *
 * This file imports nothing of the game, so the dev server's config can load it. Only the dev server and the
 * country room's dev-only pin panel (`pins.ts`) use it: a production build holds none of it.
 *
 * On disk, under the pins folder (`scratch/portage/map/pins/` unless PORTAGE_PINS says):
 *
 * - `pins.json`: `{ "about": ..., "pins": [Pin, ...] }`, oldest first, written whole after every change;
 * - `<id>.png`: the view the pin was dropped from, with the spot marked;
 * - `trash/<id>.json` and `trash/<id>.png`: a deleted pin, kept, so a delete can be undone by hand;
 * - `<book>/...`: the same for a named book (`?book=e2e`, the browser test's), so tests never touch Luc's pins.
 */

/** Where the camera stood when the pin was dropped: metres, degrees. */
export interface PinCamera {
  x: number;
  y: number;
  z: number;
  /** Degrees: the bearing faced, 0 north (-z), 90 east. */
  yaw: number;
  /** Degrees above the level, negative looking down. */
  pitch: number;
  fieldOfView: number;
}

export interface Pin {
  /** `pin-<yyyymmdd>-<hhmmss>-<4 letters>`: also the picture's name, `<id>.png`. */
  id: string;
  note: string;
  /** The spot, world metres, to the centimetre. */
  x: number;
  z: number;
  /** The ground's height there (`terrainHeight`). Under 0 the spot is on the water, over a lake bed. */
  ground: number;
  afloat: boolean;
  /** The nearest place by id and name, and metres outside its plan's rim (negative: on its ground). */
  placeId: string;
  placeName: string;
  placeGap: number;
  /** The lake by id (the one it is on, or ashore the nearest), and metres to the nearest shore (negative: afloat). */
  lakeId: string;
  lakeGap: number;
  camera: PinCamera;
  /** The world the pin was dropped in (`WORLD_ID`): a pin from another world may stand somewhere else now. */
  world: string;
  /** When it was dropped and last edited, ISO 8601, set by the dev server. */
  created: string;
  updated: string;
  /** The picture's file name beside `pins.json`. */
  picture: string;
}

/** What the room sends to make a pin: everything but the times and the picture's name, which the server sets. */
export type PinDraft = Omit<Pin, 'created' | 'updated' | 'picture'>;

export interface PinFile {
  about: string;
  pins: Pin[];
}

export const PIN_ABOUT = 'Pins dropped in the Portage workshop\'s country room (/viewer.html?room=country). x and z are world metres; each pin\'s picture is <id>.png beside this file. Written by the dev server; edit and delete from the room.';
/** The longest note, characters. */
export const NOTE_LIMIT = 4000;
/** The largest picture, bytes. */
export const PICTURE_LIMIT = 12 * 1024 * 1024;
const ID_PATTERN = /^pin-\d{8}-\d{6}-[a-z]{4}$/;
const BOOK_PATTERN = /^[a-z0-9-]{1,32}$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A new pin's id from a moment and four random letters. */
export function pinId(when: Date, random: () => number = Math.random): string {
  const two = (value: number): string => String(value).padStart(2, '0');
  const date = `${when.getFullYear()}${two(when.getMonth() + 1)}${two(when.getDate())}`;
  const time = `${two(when.getHours())}${two(when.getMinutes())}${two(when.getSeconds())}`;
  let letters = '';
  for (let index = 0; index < 4; index += 1) letters += String.fromCharCode(97 + Math.min(25, Math.floor(random() * 26)));
  return `pin-${date}-${time}-${letters}`;
}

/** The files a pin store holds, by path inside the pins folder (`pins.json`, `e2e/pin-....png`). */
export interface PinStore {
  read(path: string): Uint8Array | null;
  write(path: string, data: Uint8Array): void;
  /** Move a file, making the folder it goes to. Nothing if it is not there. */
  move(from: string, to: string): void;
}

export interface PinRequest {
  method: string;
  /** The path and query, e.g. `/__pins/pin-20261116-221530-abcd?book=e2e`. */
  url: string;
  body: Uint8Array;
}

export interface PinAnswer {
  status: number;
  type: string;
  body: Uint8Array;
}

export const PIN_ROUTE = '/__pins';

const text = new TextEncoder();
const words = new TextDecoder();

const answer = (status: number, value: unknown): PinAnswer => ({ status, type: 'application/json; charset=utf-8', body: text.encode(`${JSON.stringify(value, null, 2)}\n`) });
const refuse = (status: number, why: string): PinAnswer => answer(status, { error: why });

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Why a draft is not a pin, or null when it is one. */
export function draftProblem(draft: unknown): string | null {
  if (typeof draft !== 'object' || draft === null) return 'no pin';
  const pin = draft as Record<string, unknown>;
  if (typeof pin.id !== 'string' || !ID_PATTERN.test(pin.id)) return 'the id is not pin-<date>-<time>-<letters>';
  if (typeof pin.note !== 'string' || pin.note.length > NOTE_LIMIT) return `the note is not text of at most ${NOTE_LIMIT} characters`;
  for (const key of ['x', 'z', 'ground', 'placeGap', 'lakeGap']) if (!finite(pin[key])) return `${key} is not a number`;
  if (typeof pin.afloat !== 'boolean') return 'afloat is not true or false';
  for (const key of ['placeId', 'placeName', 'lakeId', 'world']) if (typeof pin[key] !== 'string' || (pin[key] as string).length === 0 || (pin[key] as string).length > 200) return `${key} is not a name`;
  const camera = pin.camera as Record<string, unknown> | undefined;
  if (typeof camera !== 'object' || camera === null) return 'no camera';
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch', 'fieldOfView']) if (!finite(camera[key])) return `camera.${key} is not a number`;
  return null;
}

/** Only the fields a pin has, in a fixed order, so the file reads the same whoever wrote it. */
function cleanPin(draft: PinDraft, created: string, updated: string): Pin {
  const c = draft.camera;
  return {
    id: draft.id, note: draft.note, x: draft.x, z: draft.z, ground: draft.ground, afloat: draft.afloat,
    placeId: draft.placeId, placeName: draft.placeName, placeGap: draft.placeGap, lakeId: draft.lakeId, lakeGap: draft.lakeGap,
    camera: { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, fieldOfView: c.fieldOfView },
    world: draft.world, created, updated, picture: `${draft.id}.png`,
  };
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

function fromBase64(base64: string): Uint8Array | null {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

/** Read the book's `pins.json`, or an empty book. */
export function readBook(store: PinStore, folder: string): PinFile {
  const raw = store.read(`${folder}pins.json`);
  if (!raw) return { about: PIN_ABOUT, pins: [] };
  const parsed = JSON.parse(words.decode(raw)) as PinFile;
  return { about: PIN_ABOUT, pins: Array.isArray(parsed.pins) ? parsed.pins : [] };
}

/**
 * The dev server's answer to one request under `/__pins`. `now` is the moment, for the times on a pin.
 *
 * - `GET /__pins` lists the pins. `GET /__pins/<id>.png` is a pin's picture.
 * - `POST /__pins` with `{ pin: PinDraft, picture: <PNG as base64> }` makes one.
 * - `PATCH /__pins/<id>` with `{ note }` changes its note.
 * - `DELETE /__pins/<id>` moves it and its picture to `trash/`.
 *
 * `?book=<name>` uses the book in the folder of that name instead of the main one.
 */
export function answerPins(request: PinRequest, store: PinStore, now: Date): PinAnswer {
  const address = new URL(request.url, 'http://pins.invalid');
  if (!address.pathname.startsWith(PIN_ROUTE)) return refuse(404, 'not a pin address');
  const book = address.searchParams.get('book');
  if (book !== null && !BOOK_PATTERN.test(book)) return refuse(400, 'a book is named in small letters, digits and dashes');
  const folder = book ? `${book}/` : '';
  const rest = address.pathname.slice(PIN_ROUTE.length).replace(/^\//, '');
  const picture = /^(pin-[0-9a-z-]+)\.png$/.exec(rest);
  const id = rest === '' || picture ? null : rest;
  if (id !== null && !ID_PATTERN.test(id)) return refuse(404, 'no such pin');
  const stamp = now.toISOString();

  if (request.method === 'GET' && rest === '') return answer(200, readBook(store, folder));
  if (request.method === 'GET' && picture) {
    if (!ID_PATTERN.test(picture[1])) return refuse(404, 'no such picture');
    const bytes = store.read(`${folder}${picture[1]}.png`);
    return bytes ? { status: 200, type: 'image/png', body: bytes } : refuse(404, 'no such picture');
  }

  let sent: Record<string, unknown> = {};
  if (request.method === 'POST' || request.method === 'PATCH') {
    try {
      sent = JSON.parse(words.decode(request.body)) as Record<string, unknown>;
    } catch {
      return refuse(400, 'the body is not JSON');
    }
    if (typeof sent !== 'object' || sent === null) return refuse(400, 'the body is not an object');
  }

  if (request.method === 'POST' && rest === '') {
    const problem = draftProblem(sent.pin);
    if (problem) return refuse(400, problem);
    const draft = sent.pin as PinDraft;
    const bytes = typeof sent.picture === 'string' ? fromBase64(sent.picture) : null;
    if (!bytes || !isPng(bytes)) return refuse(400, 'the picture is not a PNG');
    if (bytes.length > PICTURE_LIMIT) return refuse(413, 'the picture is too large');
    const file = readBook(store, folder);
    if (file.pins.some((pin) => pin.id === draft.id)) return refuse(409, 'a pin with that id is already there');
    const pin = cleanPin(draft, stamp, stamp);
    // The picture first: a pin in the list always has its picture.
    store.write(`${folder}${pin.picture}`, bytes);
    file.pins.push(pin);
    store.write(`${folder}pins.json`, answer(200, file).body);
    return answer(201, pin);
  }

  if (id === null) return refuse(405, 'that is not something the pin book does');
  const file = readBook(store, folder);
  const at = file.pins.findIndex((pin) => pin.id === id);
  if (at < 0) return refuse(404, 'no such pin');

  if (request.method === 'PATCH') {
    if (typeof sent.note !== 'string' || sent.note.length > NOTE_LIMIT) return refuse(400, `the note is not text of at most ${NOTE_LIMIT} characters`);
    file.pins[at] = { ...file.pins[at], note: sent.note, updated: stamp };
    store.write(`${folder}pins.json`, answer(200, file).body);
    return answer(200, file.pins[at]);
  }
  if (request.method === 'DELETE') {
    const [gone] = file.pins.splice(at, 1);
    store.write(`${folder}trash/${gone.id}.json`, answer(200, { ...gone, deleted: stamp }).body);
    store.move(`${folder}${gone.picture}`, `${folder}trash/${gone.picture}`);
    store.write(`${folder}pins.json`, answer(200, file).body);
    return answer(200, { deleted: gone.id });
  }
  return refuse(405, 'that is not something the pin book does');
}
