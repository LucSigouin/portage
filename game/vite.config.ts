import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import { PIN_ROUTE, answerPins } from './src/viewer/pinbook.ts';
import type { PinStore } from './src/viewer/pinbook.ts';
import { MARK_ROUTE, answerMark } from './src/bench/marks.ts';
import { softModelsShipped } from './src/look/soft/shipped.ts';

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
function buildVersion(beta: boolean): string {
  const count = git('rev-list', '--count', 'HEAD');
  const commit = git('rev-parse', '--short', 'HEAD');
  const version = count === '' || commit === '' ? 'unknown' : `${RELEASE}.${count} · ${commit}`;
  // The beta says so wherever the version is read: under Settings, and on a feedback note.
  return beta ? `${version} · beta` : version;
}

/**
 * Which copy this build is: PORTAGE_CHANNEL=beta makes the beta (`src/channel.ts`), nothing makes the live game.
 * Any other word stops the build: a misspelt beta must never come out as a live game under the beta's address.
 */
function buildChannel(setting: string | undefined): '' | 'beta' {
  if (setting === undefined || setting === '') return '';
  if (setting !== 'beta') throw new Error(`PORTAGE_CHANNEL is "${setting}". It is "beta" or it is not set.`);
  return 'beta';
}

/** The beta's page says so in its title. The live page is left exactly as `index.html` has it. */
const betaTitle = {
  name: 'portage-beta-title',
  transformIndexHtml: (html: string): string => html.replace('<title>Portage</title>', '<title>Portage beta</title>'),
};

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

/**
 * A build without the soft models (PORTAGE_SOFT not set, `src/look/soft/shipped.ts`): `public/soft/` is taken back
 * out of the finished copy, nothing else is touched.
 */
function leaveOutSoftModels() {
  let outDir = '';
  let root = '';
  return {
    name: 'portage-no-soft-models',
    apply: 'build' as const,
    configResolved(config: { root: string; build: { outDir: string } }) {
      root = config.root.replace(/\/$/, '');
      outDir = (config.build.outDir.startsWith('/') ? config.build.outDir : `${root}/${config.build.outDir}`).replace(/\/$/, '');
    },
    async closeBundle() {
      const files = (await import('node:fs' as string)) as { rmSync(path: string, options: { recursive: boolean; force: boolean }): void };
      // Only ever a copy's own folder: never the game's own `public/soft/`.
      if (outDir === '' || outDir === root || outDir === `${root}/public`) throw new Error(`not a build folder: ${outDir}`);
      files.rmSync(`${outDir}/soft`, { recursive: true, force: true });
    },
  };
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
 * Model files for the Tripo trial (branch `asset-model`, `src/look/model/`): `/__models/` on the dev server only
 * (`apply: 'serve'`). `index.json` lists the `.glb` files in the models folder, `<name>.glb` is one of them, and
 * `draco/<file>` is the Draco decoder that ships inside the three package. Nothing is fetched from the internet, and a
 * build has none of it. The folder is outside the repository, so no model file is ever committed. PORTAGE_MODELS
 * names another folder.
 */
const MODELS_FOLDER = scratchFolder('assets/tripo/models');
const DRACO_FOLDER = decodeURIComponent(new URL('./node_modules/three/examples/jsm/libs/draco/gltf/', import.meta.url).pathname);
interface ModelFiles {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  readdirSync(path: string): string[];
  statSync(path: string): { size: number; mtimeMs: number };
}
function modelsPlugin(folder: string) {
  return {
    name: 'portage-models',
    apply: 'serve' as const,
    async configureServer(server: { middlewares: { use(handler: (request: PinIncoming, response: PinOutgoing, next: () => void) => void): void } }) {
      const files = (await import('node:fs' as string)) as ModelFiles;
      const types: Record<string, string> = { glb: 'model/gltf-binary', js: 'text/javascript', wasm: 'application/wasm', json: 'application/json' };
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? '').split('?')[0];
        if (!url.startsWith('/__models/')) return next();
        const rest = url.slice('/__models/'.length);
        const send = (status: number, type: string, body: Uint8Array): void => {
          response.statusCode = status;
          response.setHeader('Content-Type', type);
          response.setHeader('Cache-Control', 'no-store');
          response.end(body);
        };
        const text = (status: number, body: string): void => send(status, 'text/plain', new TextEncoder().encode(body));
        if (rest === 'index.json') {
          const list = files.existsSync(folder) ? files.readdirSync(folder).filter((name) => name.endsWith('.glb')).sort() : [];
          const rows = list.map((name) => ({ name, bytes: files.statSync(`${folder}/${name}`).size }));
          return send(200, types.json, new TextEncoder().encode(JSON.stringify(rows)));
        }
        const draco = /^draco\/(draco_decoder\.js|draco_decoder\.wasm|draco_wasm_wrapper\.js)$/.exec(rest);
        const path = draco ? `${DRACO_FOLDER}${draco[1]}` : /^[\w.-]+\.glb$/.test(rest) ? `${folder}/${rest}` : null;
        if (!path) return text(400, `not a model path: ${rest}`);
        if (!files.existsSync(path)) return text(404, `no such file: ${rest}`);
        return send(200, types[path.split('.').pop() ?? ''] ?? 'application/octet-stream', new Uint8Array(files.readFileSync(path)));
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

export default defineConfig(({ command, mode }) => {
  // (Read from the environment. The folder named here is this one, so no `.env` file elsewhere is ever opened.)
  const settings = loadEnv(mode, decodeURIComponent(new URL('.', import.meta.url).pathname), 'PORTAGE_');
  const channel = buildChannel(settings.PORTAGE_CHANNEL);
  const soft = softModelsShipped(settings.PORTAGE_SOFT, command);
  return {
  plugins: [...(channel === 'beta' ? [betaTitle] : []), ...(soft ? [] : [leaveOutSoftModels()]), pinsPlugin(settings.PORTAGE_PINS || PINS_FOLDER), modelsPlugin(settings.PORTAGE_MODELS || MODELS_FOLDER), benchMarksPlugin(settings.PORTAGE_BENCH_MARKS || scratchFolder('revamp/bench/marks'))],
  define: {
    __PORTAGE_BUILD__: JSON.stringify(buildStamp(command)),
    __PORTAGE_VERSION__: JSON.stringify(buildVersion(channel === 'beta')),
    // The copy this build is: 'beta' or nothing. It gives the beta its own storage names and its own co-op version.
    __PORTAGE_CHANNEL__: JSON.stringify(channel),
    // The one setting that says where the relay is: PORTAGE_RELAY, a `wss://` address or a path on the site's
    // own host (`/relay`). A build made without it has no relay: no crew entries in the lobby and no
    // relay code in the bundle. The dev server points at the relay on this computer.
    // Whether `public/soft/` (the soft look's models) is in this copy: PORTAGE_SOFT=1, or the dev server.
    __PORTAGE_SOFT__: JSON.stringify(soft),
    __PORTAGE_RELAY__: JSON.stringify(settings.PORTAGE_RELAY ?? (command === 'serve' ? '/relay' : '')),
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
