/**
 * The soft look's model files, on the dev server only (`apply: 'serve'`): a build has none of it, and the soft look
 * then draws every thing as its coded shape in plain lit colour.
 *
 * - `GET /__soft/models.json`: every folder's `models.json` rows in one list, each row with `folder` (its folder's key)
 *   and `url` (where its file is served). Read afresh on every ask, so a model that lands is used at the next load.
 * - `GET /__soft/<folder>/<file>.glb`: one file, read only.
 *
 * The folders: the Blender worker's `scratch/revamp/blender/models/` and the art workers'
 * `scratch/revamp/art/<group>/models/`. Nothing here writes.
 */

interface SoftFiles {
  existsSync(path: string): boolean;
  readFileSync(path: string): Uint8Array;
  readdirSync(path: string): string[];
}
interface Incoming { url?: string; method?: string }
interface Outgoing { statusCode: number; setHeader(name: string, value: string): void; end(body: Uint8Array): void }

/** The folders models are read from, by key, under the revamp's scratch folder. */
export function softFolders(revamp: string, files: Pick<SoftFiles, 'existsSync' | 'readdirSync'>): Record<string, string> {
  const folders: Record<string, string> = { blender: `${revamp}/blender/models` };
  const art = `${revamp}/art`;
  if (files.existsSync(art)) {
    for (const group of files.readdirSync(art).sort()) {
      if (/^[\w-]+$/.test(group) && files.existsSync(`${art}/${group}/models`)) folders[group] = `${art}/${group}/models`;
    }
  }
  return folders;
}

/** Every folder's rows, each told where it came from and where its file is served. A folder whose list does not parse gives none. */
export function softRows(folders: Record<string, string>, files: Pick<SoftFiles, 'existsSync' | 'readFileSync'>): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  for (const [key, folder] of Object.entries(folders)) {
    const listed = `${folder}/models.json`;
    if (!files.existsSync(listed)) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(files.readFileSync(listed)));
    } catch {
      continue;
    }
    const list = Array.isArray(parsed) ? parsed : ((parsed as { models?: unknown[] }).models ?? []);
    for (const row of list) {
      if (!row || typeof row !== 'object' || typeof (row as { file?: unknown }).file !== 'string') continue;
      const file = (row as { file: string }).file;
      if (!/^[\w.-]+\.glb$/.test(file) || !files.existsSync(`${folder}/${file}`)) continue;
      const far = (row as { far?: unknown }).far;
      rows.push({
        ...row, folder: key, url: `/__soft/${key}/${file}`,
        farUrl: typeof far === 'string' && /^[\w.-]+\.glb$/.test(far) && files.existsSync(`${folder}/${far}`) ? `/__soft/${key}/${far}` : null,
      });
    }
  }
  return rows;
}

/** The dev server's plugin. `revamp` is the revamp's scratch folder. */
export function softModelsPlugin(revamp: string) {
  return {
    name: 'portage-soft-models',
    apply: 'serve' as const,
    async configureServer(server: { middlewares: { use(handler: (request: Incoming, response: Outgoing, next: () => void) => void): void } }) {
      const files = (await import('node:fs' as string)) as SoftFiles;
      server.middlewares.use((request, response, next) => {
        const url = (request.url ?? '').split('?')[0];
        if (!url.startsWith('/__soft/')) return next();
        const send = (status: number, type: string, body: Uint8Array): void => {
          response.statusCode = status;
          response.setHeader('Content-Type', type);
          response.setHeader('Cache-Control', 'no-store');
          response.end(body);
        };
        const text = (status: number, words: string): void => send(status, 'text/plain', new TextEncoder().encode(words));
        if (request.method && request.method !== 'GET' && request.method !== 'HEAD') return text(405, 'read only');
        const folders = softFolders(revamp, files);
        const rest = url.slice('/__soft/'.length);
        if (rest === 'models.json') return send(200, 'application/json', new TextEncoder().encode(JSON.stringify(softRows(folders, files))));
        const match = /^([\w-]+)\/([\w.-]+\.glb)$/.exec(rest);
        const folder = match ? folders[match[1]] : undefined;
        if (!match || !folder) return text(404, `no such model: ${rest}`);
        const path = `${folder}/${match[2]}`;
        if (!files.existsSync(path)) return text(404, `no such model: ${rest}`);
        return send(200, 'model/gltf-binary', new Uint8Array(files.readFileSync(path)));
      });
    },
  };
}
