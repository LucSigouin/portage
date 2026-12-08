// The soft look's models, copied into the game so a normal build has them (`game/public/soft/`, tracked in git).
//
//   node game/tools/sync-soft-models.mjs            copy what the model table uses and write the manifest
//   node game/tools/sync-soft-models.mjs --check    exit 1 when the tracked copies differ from the sources (writes nothing)
//     [--from <revamp folder>]  (default: scratch/revamp of the main checkout, found through git from this script's place)
//
// Sources: `<revamp>/blender/models/` and `<revamp>/art/<group>/models/`, each with its `models.json`. Copied: every
// file the table uses (`src/look/soft/table.ts`: rows that name a catalogue id, the first Blender batch by alias), its
// far copy, and its variants (a row's `variants`, e.g. the dock's skids, as id `<id>~<file name>`). Written: one
// manifest `game/public/soft/models.json`, a row a model with its file's own box measured here. A file over 600 KB is
// refused (exit 1, nothing written). Prints the count and the total size. Run from anywhere.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = resolve(HERE, '..');
const OUT = join(GAME, 'public', 'soft');
const MOST_BYTES = 600 * 1024;
const USAGE = 'Usage: node game/tools/sync-soft-models.mjs [--check] [--from <revamp folder>]';

const argv = process.argv.slice(2);
let check = false;
let from = null;
for (let at = 0; at < argv.length; at += 1) {
  if (argv[at] === '--check') check = true;
  else if (argv[at] === '--from' && argv[at + 1] && !argv[at + 1].startsWith('--')) from = resolve(argv[(at += 1)]);
  else {
    console.error(argv[at] === '--help' || argv[at] === '-h' ? USAGE : `unknown: ${argv[at]}\n${USAGE}`);
    process.exit(2);
  }
}

/** The revamp folder: --from, or scratch/revamp of the main checkout (a worktree's common git folder is the main one's .git). */
function revampFolder() {
  if (from) return from;
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: HERE, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return join(common.replace(/\/\.git\/?$/, ''), 'scratch', 'revamp');
  } catch {
    return null;
  }
}
const REVAMP = revampFolder();
if (!REVAMP || !existsSync(REVAMP)) {
  console.error(`no revamp folder (${REVAMP}): pass --from <folder>`);
  process.exit(2);
}

const { buildTable } = await import(pathToFileURL(join(GAME, 'src', 'look', 'soft', 'table.ts')).href);

/** The folders by key, as the game names them in its urls. */
function folders() {
  const found = { blender: join(REVAMP, 'blender', 'models') };
  const art = join(REVAMP, 'art');
  if (existsSync(art)) {
    for (const group of readdirSync(art).sort()) {
      if (/^[\w-]+$/.test(group) && existsSync(join(art, group, 'models', 'models.json'))) found[group] = join(art, group, 'models');
    }
  }
  return found;
}

const FILE = /^[\w.-]+\.glb$/;

/**
 * The canoe group (`art/canoe`): its things move about their own points (a lid on its hinge, the rudder's blade on
 * its pintle, the lantern's glow, the outrigger's aft spar and camp spot, the paddle's grip and hand), and the game
 * reads those points from the file, not from typed numbers. So each canoe row carries `pivots`: every top node of
 * its file that stands off the origin, by name, as [x, y, z] metres in the model's own frame.
 */
export function glbPivots(bytes) {
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
  const scene = json.scenes?.[json.scene ?? 0];
  const pivots = {};
  for (const index of scene?.nodes ?? []) {
    const node = json.nodes[index];
    const at = node.translation ?? [0, 0, 0];
    if (node.name && at.some((value) => Math.abs(value) > 1e-6)) pivots[node.name] = at.map((value) => Math.round(value * 10000) / 10000);
  }
  return pivots;
}

/** What the soft canoe draws from the canoe group: a sync that lost one of these is refused (exit 1). */
export const CANOE_IDS = [
  'hull/leaky_canoe', 'hull/patched_canoe', 'hull/ribbed_canoe', 'hull/long_canoe', 'item/paddle',
  ...['outrigger_port', 'outrigger_starboard', 'mast_sail', 'rudder', 'lantern_mast', 'canopy', 'cargo_rack', 'plank_chest', 'tin_trunk',
    'sea_chest', 'fishing_rig', 'winch', 'map_table', 'radio', 'flag', 'figurehead'].map((key) => `attachment/${key}`),
  ...['firebox', 'workbench', 'smoker', 'forge', 'planter', 'rain_catcher'].flatMap((key) => [`station/${key}`, `attachment/${key}`]),
];

/** A .glb file's box from its accessors' bounds and its nodes' transforms: [min x, y, z, max x, y, z]. */
export function glbBox(bytes) {
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length).toString('utf8'));
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const multiply = (a, b) => {
    const out = new Array(16).fill(0);
    for (let row = 0; row < 4; row += 1) for (let column = 0; column < 4; column += 1) for (let k = 0; k < 4; k += 1) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
    return out;
  };
  const local = (node) => {
    if (node.matrix) return node.matrix;
    const [tx, ty, tz] = node.translation ?? [0, 0, 0];
    const [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1];
    const [sx, sy, sz] = node.scale ?? [1, 1, 1];
    return [
      (1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0,
      2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0,
      2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0,
      tx, ty, tz, 1,
    ];
  };
  const walk = (index, parent) => {
    const node = json.nodes[index];
    const world = multiply(parent, local(node));
    if (node.mesh !== undefined && !node.skin) {
      for (const primitive of json.meshes[node.mesh].primitives) {
        const accessor = json.accessors[primitive.attributes.POSITION];
        if (!accessor?.min || !accessor?.max) continue;
        for (let corner = 0; corner < 8; corner += 1) {
          const point = [0, 1, 2].map((axis) => ((corner >> axis) & 1 ? accessor.max[axis] : accessor.min[axis]));
          for (let axis = 0; axis < 3; axis += 1) {
            const value = world[axis] * point[0] + world[4 + axis] * point[1] + world[8 + axis] * point[2] + world[12 + axis];
            box[axis] = Math.min(box[axis], value);
            box[axis + 3] = Math.max(box[axis + 3], value);
          }
        }
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const scene = json.scenes?.[json.scene ?? 0];
  for (const root of scene?.nodes ?? json.nodes.map((_, index) => index)) walk(root, identity);
  return box.every(Number.isFinite) ? box.map((value) => Math.round(value * 10000) / 10000) : null;
}

/** Every folder's rows, each with its folder key, its url relative to the manifest, and its variants as rows of their own. */
function sourceRows(found) {
  const rows = [];
  for (const [key, folder] of Object.entries(found)) {
    const listed = join(folder, 'models.json');
    if (!existsSync(listed)) continue;
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(listed, 'utf8'));
    } catch {
      console.error(`skipped ${listed}: does not parse`);
      continue;
    }
    const list = Array.isArray(parsed) ? parsed : (parsed.models ?? []);
    for (const row of list) {
      if (!row || typeof row !== 'object' || typeof row.file !== 'string' || !FILE.test(row.file) || !existsSync(join(folder, row.file))) continue;
      const far = typeof row.far === 'string' && FILE.test(row.far) && existsSync(join(folder, row.far)) ? row.far : null;
      const { variants, ...rest } = row;
      rows.push({ ...rest, folder: key, source: join(folder, row.file), farSource: far ? join(folder, far) : null, url: `${key}/${row.file}`, farUrl: far ? `${key}/${far}` : null });
      for (const variant of Array.isArray(variants) ? variants : []) {
        if (typeof row.id !== 'string' || typeof variant?.file !== 'string' || !FILE.test(variant.file) || !existsSync(join(folder, variant.file))) continue;
        const name = variant.file.replace(/\.glb$/, '');
        rows.push({
          ...variant, id: `${row.id}~${name}`, name, variantOf: row.id, folder: key, source: join(folder, variant.file), farSource: null,
          url: `${key}/${variant.file}`, farUrl: null,
        });
      }
    }
  }
  return rows;
}

const rows = sourceRows(folders());
const table = buildTable(rows);
const used = new Set([...table.values()].map((entry) => entry.row));
const files = new Map();
const manifest = [];
for (const row of rows) {
  if (!used.has(row)) continue;
  const { source, farSource, notes, weak, ...kept } = row;
  for (const [url, path] of [[row.url, source], [row.farUrl, farSource]]) if (url && path) files.set(url, path);
  const bytes = readFileSync(source);
  manifest.push({ ...kept, box: glbBox(bytes), farBox: farSource ? glbBox(readFileSync(farSource)) : null, ...(row.folder === 'canoe' ? { pivots: glbPivots(bytes) } : {}) });
}
const lost = CANOE_IDS.filter((id) => !manifest.some((row) => row.id === id && row.folder === 'canoe'));
if (lost.length > 0) {
  console.error(`the canoe group is short of ${lost.length}: ${lost.join(', ')} (art/canoe/models/models.json)`);
  process.exit(1);
}
manifest.sort((a, b) => String(a.id ?? a.name).localeCompare(String(b.id ?? b.name)));

const tooBig = [...files].filter(([, path]) => statSync(path).size > MOST_BYTES);
if (tooBig.length > 0) {
  for (const [url, path] of tooBig) console.error(`refused: ${url} is ${statSync(path).size} bytes, over ${MOST_BYTES}`);
  process.exit(1);
}
const manifestText = `${JSON.stringify(manifest, null, 1)}\n`;
const total = [...files.values()].reduce((sum, path) => sum + statSync(path).size, 0);

/** What is under public/soft now, relative paths. */
function tracked() {
  const out = [];
  const walk = (folder, prefix) => {
    if (!existsSync(folder)) return;
    for (const name of readdirSync(folder)) {
      const path = join(folder, name);
      if (statSync(path).isDirectory()) walk(path, `${prefix}${name}/`);
      else out.push(`${prefix}${name}`);
    }
  };
  walk(OUT, '');
  return out.sort();
}

if (check) {
  const differ = [];
  const have = new Set(tracked());
  for (const [url, path] of files) {
    if (!have.has(url) || !readFileSync(join(OUT, url)).equals(readFileSync(path))) differ.push(url);
    have.delete(url);
  }
  if (!have.has('models.json') || readFileSync(join(OUT, 'models.json'), 'utf8') !== manifestText) differ.push('models.json');
  have.delete('models.json');
  for (const extra of have) differ.push(`${extra} (no longer used)`);
  if (differ.length > 0) {
    console.error(`differ from the sources (${differ.length}): ${differ.join(', ')}`);
    process.exit(1);
  }
  console.log(`same as the sources: ${files.size} files, ${manifest.length} models, ${(total / 1024 / 1024).toFixed(2)} MB`);
  process.exit(0);
}

rmSync(OUT, { recursive: true, force: true });
for (const [url, path] of files) {
  mkdirSync(dirname(join(OUT, url)), { recursive: true });
  writeFileSync(join(OUT, url), readFileSync(path));
}
writeFileSync(join(OUT, 'models.json'), manifestText);
console.log(`copied ${files.size} files for ${manifest.length} models into ${OUT}: ${(total / 1024 / 1024).toFixed(2)} MB (largest ${Math.max(...[...files.values()].map((path) => statSync(path).size))} bytes)`);
