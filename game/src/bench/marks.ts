/**
 * Marks: Luc presses the mark key, writes one line, and the moment is kept for an agent to read. The page sends the
 * note, `state()` and a picture to `MARK_ROUTE`; the dev server (`vite.config.ts`, `apply: 'serve'`, so a build has
 * none of it) writes them with `answerMark` into the marks folder:
 *
 *   marks/<number>/note.txt     his line
 *   marks/<number>/state.json   the moment as text (the bench's state())
 *   marks/<number>/picture.jpg  the world as the screen showed it (the interface layer is not in it)
 *   marks/index.md              every mark, newest first
 *
 * No Node here: the plugin hands in a small store over the folder.
 */
export const MARK_ROUTE = '/__bench/mark';

export interface MarkStore {
  /** Names in the marks folder. */
  list(): string[];
  read(path: string): Uint8Array | null;
  write(path: string, data: Uint8Array): void;
}

export interface MarkReply {
  status: number;
  type: string;
  body: Uint8Array;
}

interface MarkBody {
  note?: unknown;
  state?: unknown;
  picture?: unknown;
  address?: unknown;
  at?: unknown;
}

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const json = (status: number, value: unknown): MarkReply => ({ status, type: 'application/json', body: text(JSON.stringify(value)) });

/** Bytes of a `data:image/jpeg;base64,` address, or null. */
function pictureBytes(address: unknown): Uint8Array | null {
  if (typeof address !== 'string') return null;
  const match = /^data:image\/(?:jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(address);
  if (!match) return null;
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** The marks kept, newest first: number, time, note and where. */
export function markIndex(store: MarkStore): string {
  const numbers = store.list().filter((name) => /^\d+$/.test(name)).map(Number).sort((first, second) => second - first);
  const lines = ['# Marks', '', 'Newest first. Each folder holds note.txt, state.json and picture.jpg (the world only, without the interface layer).', ''];
  for (const number of numbers) {
    const note = new TextDecoder().decode(store.read(`${number}/note.txt`) ?? new Uint8Array()).trim();
    let summary = '';
    let at = '';
    try {
      const saved = JSON.parse(new TextDecoder().decode(store.read(`${number}/state.json`) ?? text('{}'))) as { at?: string; state?: { summary?: string } };
      summary = saved.state?.summary ?? '';
      at = saved.at ?? '';
    } catch {
      summary = '(state.json unreadable)';
    }
    lines.push(`## ${number}: ${note || '(no note)'}`, '', `- when: ${at}`, `- where: ${summary}`, `- folder: ${number}/`, '');
  }
  return `${lines.join('\n')}\n`;
}

/** One request to the marks address: POST saves a mark, GET lists them. */
export function answerMark(request: { method: string; body: Uint8Array }, store: MarkStore): MarkReply {
  if (request.method === 'GET') return { status: 200, type: 'text/markdown', body: text(markIndex(store)) };
  if (request.method !== 'POST') return json(405, { error: 'GET or POST' });
  let body: MarkBody;
  try {
    body = JSON.parse(new TextDecoder().decode(request.body)) as MarkBody;
  } catch {
    return json(400, { error: 'the body is not JSON' });
  }
  const note = typeof body.note === 'string' ? body.note.replace(/[\r\n]+/g, ' ').trim().slice(0, 500) : '';
  const numbers = store.list().filter((name) => /^\d+$/.test(name)).map(Number);
  const number = numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
  store.write(`${number}/note.txt`, text(`${note}\n`));
  store.write(`${number}/state.json`, text(JSON.stringify({ at: typeof body.at === 'string' ? body.at : '', address: body.address ?? '', note, state: body.state ?? null }, null, 2)));
  const picture = pictureBytes(body.picture);
  if (picture) store.write(`${number}/picture.jpg`, picture);
  store.write('index.md', text(markIndex(store)));
  return json(200, { ok: true, number, folder: `${number}/`, picture: picture !== null });
}
