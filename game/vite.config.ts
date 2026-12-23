import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { PIN_ROUTE, answerPins } from './src/viewer/pinbook.ts';
import type { PinStore } from './src/viewer/pinbook.ts';
import { MARK_ROUTE, answerMark } from './src/bench/marks.ts';

// No Node typings are installed in this project, so the one Node module needed is asked for by a plain string.
const { execFileSync } = (await import('node:child_process' as string)) as {
  execFileSync(file: string, parts: string[], options: { cwd: URL; stdio: string[] }): { toString(): string };
};

/** One git answer about this checkout. Empty without git. */
function git(...parts: string[]): string {
  try {
    return execFileSync('git', parts, { cwd: new URL('.', import.meta.url), stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return '';
  }
}

/** The release a player sees. The number after it counts itself: one more with every commit. */
const RELEASE = '1.0';

/**
 * The version shown in Settings, so a player can say which game they have: "1.0.185 · 931d4b0". The release, the
 * number of commits the build was made from, and the commit. 'unknown' without git.
 */
function buildVersion(): string {
  const count = git('rev-list', '--count', 'HEAD');
  const commit = git('rev-parse', '--short', 'HEAD');
  return count === '' || commit === '' ? 'unknown' : `${RELEASE}.${count} · ${commit}`;
}

/**
 * The build's stamp, for the performance readout (`?perf=1`): the commit it was built from, that commit's
 * date, whether files had changed since, and whether this is a build or the dev server. 'unknown' without git.
 */
function buildStamp(command: string): string {
  const commit = git('rev-parse', '--short', 'HEAD');
  if (commit === '') return 'unknown';
  const changed = git('status', '--porcelain') !== '';
  return `${commit} (${git('log', '-1', '--format=%cs')})${changed ? ' with uncommitted changes' : ''}, ${command === 'build' ? 'built' : 'dev server'}`;
}

/** Where the relay runs on this computer (`relay/`, `npm run dev`). The dev server passes `/relay` on to it. */
const LOCAL_RELAY = 'ws://localhost:8791';
const relayProxy = { '/relay': { target: LOCAL_RELAY, ws: true, rewrite: (path: string): string => path.replace(/^\/relay/, '') } };

/**
 * A folder of the main checkout's `scratch/`, found through git (a worktree's common git folder is the main
 * checkout's .git), so every checkout serves the same one and no path of this Mac is written in.
 */
function scratchFolder(path: string): string {
  const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const root = common ? common.replace(/\/\.git\/?$/, '') : decodeURIComponent(new URL('..', import.meta.url).pathname).replace(/\/$/, '');
  return `${root}/scratch/${path}`;
}

/**
 * The country room's pins (`src/viewer/pinbook.ts`): `/__pins` on the dev server only (`apply: 'serve'`), writing
 * `pins.json` and one picture a pin into the pins folder, so the orchestrator can read them. A build has none of it.
 * PORTAGE_PINS names another folder.
 */
const PINS_FOLDER = scratchFolder('map/pins');
interface PinFiles {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  writeFileSync(path: string, data: Uint8Array): void;
  renameSync(from: string, to: string): void;
  mkdirSync(path: string, options: { recursive: boolean }): void;
}
interface PinIncoming {
  method?: string;
  url?: string;
  on(event: 'data', listener: (chunk: Uint8Array) => void): void;
  on(event: 'end' | 'error', listener: () => void): void;
}
interface PinOutgoing {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body: Uint8Array): void;
}
function pinsPlugin(folder: string) {
  return {
    name: 'portage-pins',
    apply: 'serve' as const,
    async configureServer(server: { middlewares: { use(handler: (request: PinIncoming, response: PinOutgoing, next: () => void) => void): void } }) {
      const files = (await import('node:fs' as string)) as PinFiles;
      const inside = (path: string): string => {
        if (path.split('/').some((part) => part === '..' || part === '')) throw new Error(`not a pin path: ${path}`);
        return `${folder}/${path}`;
      };
      const parentOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));
      const store: PinStore = {
        read: (path) => (files.existsSync(inside(path)) ? new Uint8Array(files.readFileSync(inside(path))) : null),
        write: (path, data) => {
          files.mkdirSync(parentOf(inside(path)), { recursive: true });
          // Written beside and renamed over: a reader never sees half a file.
          files.writeFileSync(`${inside(path)}.writing`, data);
          files.renameSync(`${inside(path)}.writing`, inside(path));
        },
        move: (from, to) => {
          if (!files.existsSync(inside(from))) return;
          files.mkdirSync(parentOf(inside(to)), { recursive: true });
          files.renameSync(inside(from), inside(to));
        },
      };
      server.middlewares.use((request, response, next) => {
        const url = request.url ?? '';
        if (url !== PIN_ROUTE && !url.startsWith(`${PIN_ROUTE}/`) && !url.startsWith(`${PIN_ROUTE}?`)) return next();
        const chunks: Uint8Array[] = [];
        request.on('data', (chunk) => chunks.push(chunk));
        request.on('end', () => {
          const body = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
          let at = 0;
          for (const chunk of chunks) {
            body.set(chunk, at);
            at += chunk.length;
          }
          let reply;
          try {
            reply = answerPins({ method: request.method ?? 'GET', url, body }, store, new Date());
          } catch (error) {
            reply = { status: 500, type: 'application/json', body: new TextEncoder().encode(JSON.stringify({ error: String(error) })) };
          }
          response.statusCode = reply.status;
          response.setHeader('Content-Type', reply.type);
          response.setHeader('Cache-Control', 'no-store');
          response.end(reply.body);
        });
      });
    },
  };
}

/**
 * The bench's marks (`src/bench/marks.ts`): `/__bench/mark` on the dev server only (`apply: 'serve'`). A POST keeps
 * Luc's note, the moment as text and a picture in `<folder>/<number>/` and rewrites `<folder>/index.md`; a GET reads
 * the index. A build has none of it. PORTAGE_BENCH_MARKS names another folder.
 */

interface MarkFiles {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  readdirSync(path: string): string[];
  writeFileSync(path: string, data: Uint8Array): void;
  renameSync(from: string, to: string): void;
  mkdirSync(path: string, options: { recursive: boolean }): void;
}
function benchMarksPlugin(folder: string) {
  return {
    name: 'portage-bench-marks',
    apply: 'serve' as const,
    async configureServer(server: { middlewares: { use(handler: (request: PinIncoming, response: PinOutgoing, next: () => void) => void): void } }) {
      const files = (await import('node:fs' as string)) as MarkFiles;
      const inside = (path: string): string => {
        if (path.split('/').some((part) => part === '..' || part === '' || part.startsWith('.'))) throw new Error(`not a mark path: ${path}`);
        return `${folder}/${path}`;
      };
      const store = {
        list: (): string[] => (files.existsSync(folder) ? files.readdirSync(folder) : []),
        read: (path: string): Uint8Array | null => (files.existsSync(inside(path)) ? new Uint8Array(files.readFileSync(inside(path))) : null),
        write: (path: string, data: Uint8Array): void => {
          const full = inside(path);
          files.mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true });
          files.writeFileSync(`${full}.writing`, data);
          files.renameSync(`${full}.writing`, full);
        },
      };
      server.middlewares.use((request, response, next) => {
        if ((request.url ?? '').split('?')[0] !== MARK_ROUTE) return next();
        const chunks: Uint8Array[] = [];
        request.on('data', (chunk) => chunks.push(chunk));
        request.on('end', () => {
          const body = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
          let at = 0;
          for (const chunk of chunks) {
            body.set(chunk, at);
            at += chunk.length;
          }
          let reply;
          try {
            reply = answerMark({ method: request.method ?? 'GET', body }, store);
          } catch (error) {
            reply = { status: 500, type: 'application/json', body: new TextEncoder().encode(JSON.stringify({ error: String(error) })) };
          }
          response.statusCode = reply.status;
          response.setHeader('Content-Type', reply.type);
          response.setHeader('Cache-Control', 'no-store');
          response.end(reply.body);
        });
      });
    },
  };
}

// Public media has no import graph. The library needs the names only, never the audio or video bytes.
const { readdirSync } = await import('node:fs' as string);
const publicMedia = (readdirSync(new URL('./public/', import.meta.url), { recursive: true }) as string[])
  .map(path => path.replaceAll('\\', '/')).filter(path => /\.(png|webp|jpe?g|svg|mp3|wav|ogg|mp4|webm)$/i.test(path)).sort();

export default defineConfig(({ command, mode }) => {
  // (Read from the environment. The folder named here is this one, so no `.env` file elsewhere is ever opened.)
  const settings = loadEnv(mode, decodeURIComponent(new URL('.', import.meta.url).pathname), 'PORTAGE_');
  return {
  plugins: [pinsPlugin(settings.PORTAGE_PINS || PINS_FOLDER), benchMarksPlugin(settings.PORTAGE_BENCH_MARKS || scratchFolder('revamp/bench/marks'))],
  define: {
    __PORTAGE_PUBLIC_MEDIA__: JSON.stringify(publicMedia),
    __PORTAGE_BUILD__: JSON.stringify(buildStamp(command)),
    __PORTAGE_VERSION__: JSON.stringify(mode === 'beta' ? `1.0.932 · ${git('rev-parse', '--short', 'HEAD')}` : buildVersion()),
    // The one setting that says where the relay is: PORTAGE_RELAY, a `wss://` address or a path on the site's
    // own host (`/relay`). A build made without it has no relay: no crew entries in the lobby and no
    // relay code in the bundle. The dev server points at the relay on this computer.
    __PORTAGE_RELAY__: JSON.stringify(mode === 'opengame' ? 'wss://portage.sigouin.net/relay'
      : settings.PORTAGE_RELAY ?? (command === 'serve' ? '/relay' : '')),
  },
  server: { port: 5220, strictPort: true, proxy: relayProxy },
  preview: { proxy: relayProxy },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 120_000,
    // Show console output from passing tests: the bot test prints its report.
    silent: false,
  },
  };
});
