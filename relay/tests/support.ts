/** Runs the real Worker locally (wrangler's local mode, workerd) and dials it with real WebSockets. */
import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { request } from 'node:http';
import { RELAY_PROTOCOL } from '../src/room.ts';

const RELAY_FOLDER = `${import.meta.dirname}/../`;

export interface LocalRelay {
  port: number;
  stop(): Promise<void>;
  /** Everything the local Worker has written so far, its log lines among them. */
  output(): string;
}

/** Start `wrangler dev` on a port of its own. Not detached: it dies with the test run. */
export async function startRelay(port: number, vars: Record<string, string> = {}): Promise<LocalRelay> {
  const args = [
    'dev', '--cwd', RELAY_FOLDER, '--port', String(port), '--inspector-port', String(port + 500), '--show-interactive-dev-session=false',
    '--persist-to', `${RELAY_FOLDER}.wrangler/test-${port}`,
    ...Object.entries(vars).flatMap(([name, value]) => ['--var', `${name}:${value}`]),
  ];
  const child: ChildProcess = spawn(`${RELAY_FOLDER}node_modules/.bin/wrangler`, args, {
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CLOUDFLARE_API_TOKEN: '', FORCE_COLOR: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout?.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr?.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  const stop = async (): Promise<void> => {
    if (child.exitCode !== null) return;
    const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
    child.kill('SIGTERM');
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 5000))]);
    if (child.exitCode === null) child.kill('SIGKILL');
  };
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`wrangler dev stopped early:\n${output}`);
    try {
      const answer = await fetch(`http://localhost:${port}/health`);
      if (answer.ok) return { port, stop, output: () => output };
    } catch {
      // Not up yet.
    }
    if (Date.now() > deadline) {
      await stop();
      throw new Error(`wrangler dev did not answer on ${port}:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export interface Dialed {
  socket: WebSocket;
  /** Every frame received, parsed. */
  frames: unknown[];
  /** Resolves when the socket is open, or rejects if the handshake was refused. */
  opened: Promise<void>;
  /** Resolves with the close code and reason. A refused handshake closes with 1006. */
  closed: Promise<{ code: number; reason: string }>;
  send(frame: unknown): void;
  /** Wait until `count` frames have arrived. */
  until(count: number, milliseconds?: number): Promise<void>;
  /** Wait for the relay to let this socket go, and give its reason. */
  letGo(milliseconds?: number): Promise<{ code: number; reason: string }>;
}

export interface DialOptions {
  key?: string;
  origin?: string | null;
  path?: string;
  protocols?: string[];
  /**
   * The address the dial claims to come from, sent as `CF-Connecting-IP`. The local Worker believes it;
   * Cloudflare itself sets that header and a script cannot. Left out, the dial comes from this computer.
   */
  address?: string;
}

/** The headers a dial carries beside its protocols. */
const dialHeaders = (options: DialOptions): Record<string, string> => {
  const origin = options.origin === undefined ? 'http://localhost:5222' : options.origin;
  return { ...(origin === null ? {} : { Origin: origin }), ...(options.address ? { 'CF-Connecting-IP': options.address } : {}) };
};

export interface Knock {
  /** 101 when the relay took the socket, or the status it refused the handshake with. */
  status: number;
  /** The words of a refusal. */
  words: string;
  /** The `Retry-After` header of a refusal, or null. */
  retryAfter: string | null;
}

/**
 * One dial written by hand, so the answer can be read: a WebSocket object hides the status and the words of a
 * refused handshake. A socket the relay takes is dropped at once.
 */
export function knock(port: number, code: string, role: string, options: DialOptions = {}): Promise<Knock> {
  const protocols = options.protocols ?? [RELAY_PROTOCOL, ...(options.key ? [`k.${options.key}`] : [])];
  return new Promise((resolve, reject) => {
    const dialing = request({
      host: '127.0.0.1', port, path: `${options.path ?? ''}/room/${code}?role=${role}`,
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        'Sec-WebSocket-Protocol': protocols.join(', '), ...dialHeaders(options),
      },
    });
    dialing.on('upgrade', (answer, socket) => {
      socket.destroy();
      resolve({ status: answer.statusCode ?? 0, words: '', retryAfter: null });
    });
    dialing.on('response', (answer) => {
      let words = '';
      answer.on('data', (chunk: Buffer) => { words += chunk.toString(); });
      answer.on('end', () => {
        const retryAfter = answer.headers['retry-after'];
        resolve({ status: answer.statusCode ?? 0, words: words.trim(), retryAfter: typeof retryAfter === 'string' ? retryAfter : null });
      });
    });
    dialing.on('error', reject);
    dialing.end();
  });
}

/**
 * An address nobody dialled from before, in this run or in the last one. The local stand-in for Cloudflare's
 * counter keeps its counts on disk between runs, so a fixed address would bring the last run's dials into
 * this one whenever two runs fall in the same minute. From 198.18.0.0/15, set aside for tests: nobody's
 * real address.
 */
export function freshAddress(): string {
  return `198.${18 + randomInt(2)}.${randomInt(256)}.${1 + randomInt(254)}`;
}

/** The same for IPv6: the first four groups of a /64 of its own, under 2001:db8::/32 (set aside for examples). */
export function freshLine(): string {
  return `2001:db8:${randomInt(65_536).toString(16)}:${randomInt(65_536).toString(16)}`;
}

/**
 * Wait, if need be, until the clock's minute has at least `seconds` left in it. The local stand-in for
 * Cloudflare's counter starts a new count when the clock's minute turns, so a test that counts dials must
 * not straddle that turn. (Cloudflare does not say where its own windows start.)
 */
export async function awayFromTheMinuteTurn(seconds: number): Promise<void> {
  const left = 60_000 - (Date.now() % 60_000);
  if (left < seconds * 1000) await pause(left + 250);
}

export function dial(port: number, code: string, role: string, options: DialOptions = {}): Dialed {
  const protocols = options.protocols ?? [RELAY_PROTOCOL, ...(options.key ? [`k.${options.key}`] : [])];
  // Node's WebSocket takes headers beside the protocols: a browser sets Origin by itself.
  const init = { protocols, headers: dialHeaders(options) };
  const socket = new WebSocket(`ws://localhost:${port}${options.path ?? ''}/room/${code}?role=${role}`, init as unknown as string[]);
  const frames: unknown[] = [];
  const waiting: (() => void)[] = [];
  socket.addEventListener('message', (event) => {
    frames.push(JSON.parse(String(event.data)));
    for (const wake of waiting.splice(0)) wake();
  });
  const closed = new Promise<{ code: number; reason: string }>((resolve) => {
    socket.addEventListener('close', (event) => resolve({ code: event.code, reason: event.reason }));
  });
  const opened = new Promise<void>((resolve, reject) => {
    socket.addEventListener('open', () => resolve());
    socket.addEventListener('error', () => reject(new Error('the handshake was refused')));
  });
  opened.catch(() => {});
  const waitFor = async (met: () => boolean, milliseconds: number, what: string): Promise<void> => {
    const deadline = Date.now() + milliseconds;
    while (!met()) {
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`waited for ${what}, got ${frames.length} frames: ${JSON.stringify(frames).slice(0, 400)}`);
      await Promise.race([new Promise<void>((resolve) => waiting.push(resolve)), new Promise((resolve) => setTimeout(resolve, left))]);
    }
  };
  const bye = (): { code: number; reason: string } | undefined =>
    frames.find((frame) => (frame as { relay?: unknown }).relay === 'bye') as { code: number; reason: string } | undefined;
  return {
    socket, frames, opened, closed,
    send: (frame) => socket.send(typeof frame === 'string' ? frame : JSON.stringify(frame)),
    until: (count, milliseconds = 5000) => waitFor(() => frames.length >= count, milliseconds, `${count} frames`),
    async letGo(milliseconds = 5000): Promise<{ code: number; reason: string }> {
      await waitFor(() => bye() !== undefined, milliseconds, 'the relay to let go');
      const { code, reason } = bye()!;
      socket.close();
      return { code, reason };
    },
  };
}

export const pause = (milliseconds: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, milliseconds));

/** A room code nobody else in this run uses. */
let codeCount = 0;
export function freshCode(): string {
  const alphabet = 'FHJKLMQRTWXY34679';
  let number = (Date.now() % 1_000_000) * 100 + (codeCount += 1);
  let code = '';
  for (let index = 0; index < 6; index += 1) {
    code += alphabet[number % alphabet.length];
    number = Math.floor(number / alphabet.length);
  }
  return code;
}

export interface HeldLine {
  /** Resolves once the relay took the socket. */
  opened: Promise<void>;
  /** Everything the relay sent down this line, as plain text. Its frames are short and unmasked, so their JSON reads as it is. */
  received(): string;
  /** Wait until the relay has sent `words`. */
  until(words: string, milliseconds?: number): Promise<void>;
  /** The line goes dead for good, with no close: what the relay sees when a cable is pulled. */
  cut(): void;
}

/**
 * A line that goes dead without a word: the WebSocket handshake by hand, then silence. Nothing is ever sent on it,
 * not even the answer to the relay's close, so the relay holds an open socket that nobody is behind, as it does
 * when a player's Wi-Fi drops, the laptop sleeps or the path to Cloudflare changes. `cut` ends it with no close.
 */
export function holdLine(port: number, code: string, role: string, options: DialOptions = {}): HeldLine {
  const protocols = options.protocols ?? [RELAY_PROTOCOL, ...(options.key ? [`k.${options.key}`] : [])];
  let text = '';
  let line: import('node:net').Socket | null = null;
  const waiting: (() => void)[] = [];
  const opened = new Promise<void>((resolve, reject) => {
    const dialing = request({
      host: '127.0.0.1', port, path: `${options.path ?? ''}/room/${code}?role=${role}`,
      headers: {
        Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': randomBytes(16).toString('base64'),
        'Sec-WebSocket-Protocol': protocols.join(', '), ...dialHeaders(options),
      },
    });
    dialing.on('upgrade', (_answer, socket, head) => {
      line = socket;
      const take = (chunk: Buffer): void => {
        text += chunk.toString('latin1');
        for (const wake of waiting.splice(0)) wake();
      };
      take(head);
      socket.on('data', take);
      socket.on('error', () => {});
      resolve();
    });
    dialing.on('response', (answer) => reject(new Error(`the relay refused the handshake: ${answer.statusCode}`)));
    dialing.on('error', reject);
    dialing.end();
  });
  opened.catch(() => {});
  return {
    opened,
    received: () => text,
    async until(words: string, milliseconds = 5000): Promise<void> {
      const deadline = Date.now() + milliseconds;
      while (!text.includes(words)) {
        const left = deadline - Date.now();
        if (left <= 0) throw new Error(`waited for ${words}, the line got: ${JSON.stringify(text).slice(0, 400)}`);
        await Promise.race([new Promise<void>((resolve) => waiting.push(resolve)), new Promise((resolve) => setTimeout(resolve, left))]);
      }
    },
    cut: () => {
      (line as import('node:net').Socket | null)?.destroy();
    },
  };
}
