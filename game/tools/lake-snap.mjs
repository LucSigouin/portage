// Snaps the rough marks of each lake layout onto its wobbling shores and writes
// game/src/data/lakespots.ts. Run it again after a shape in data/lakes.ts changes:
//
//   node game/tools/lake-snap.mjs            write the file
//   node game/tools/lake-snap.mjs --check    write nothing, exit 1 if the file would change
//
// A rough mark is a point on the water and a heading. The tool walks from the point along
// the heading until it meets the shore, and puts the mark there.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LAKE_LAYOUTS_BY_ID } from '../src/data/lakes.ts';
import { LAKE_SPOTS } from '../src/data/lakespots.ts';
import { lakeAt, shoreDistance } from '../src/sim/lakes.ts';
import { DRAFTS } from './lake-drafts.mjs';

const target = fileURLToPath(new URL('../src/data/lakespots.ts', import.meta.url));
const round = (value) => Math.round(value * 10) / 10;
const point = (x, z) => ({ x: round(x), z: round(z) });
const warnings = [];

/** Walks from (x, z) along (dx, dz) to the first shore: returns the metres walked, or -1. */
function walkToShore(layout, x, z, dx, dz, wantLand, limit = 600) {
  for (let metres = 0; metres <= limit; metres += 0.5) {
    const shore = shoreDistance(layout, x + dx * metres, z + dz * metres);
    if (wantLand ? shore > 0 : shore < 0) return metres;
  }
  return -1;
}

function dry(layout, x, z, room) {
  for (let ring = 0; ring <= 3; ring += 1) {
    for (let turn = 0; turn < 16; turn += 1) {
      const angle = (turn / 16) * Math.PI * 2;
      const reach = (room * ring) / 3;
      if (shoreDistance(layout, x + Math.cos(angle) * reach, z + Math.sin(angle) * reach) <= 0.5) return false;
    }
  }
  return true;
}

function snapShore(layout, label, x, z, headingX, headingZ, room) {
  const length = Math.hypot(headingX, headingZ);
  const dx = headingX / length;
  const dz = headingZ / length;
  if (shoreDistance(layout, x, z) >= 0) warnings.push(`${layout.id} ${label}: the rough point is not on water`);
  const walked = walkToShore(layout, x, z, dx, dz, true);
  if (walked < 0) { warnings.push(`${layout.id} ${label}: no shore along the heading`); return null; }
  for (let inland = room + 3; inland <= room + 45; inland += 2) {
    const spotX = x + dx * (walked + inland);
    const spotZ = z + dz * (walked + inland);
    if (dry(layout, spotX, spotZ, room)) return { spot: point(spotX, spotZ), landing: point(x + dx * (walked - 9), z + dz * (walked - 9)) };
  }
  warnings.push(`${layout.id} ${label}: no dry room of ${room} m behind the shore`);
  return null;
}

function snapIsland(layout, label, island, headingX, headingZ, room) {
  let x = 0; let z = 0;
  for (const piece of island.pieces) { x += (piece[0] + piece[3]) / 2; z += (piece[1] + piece[4]) / 2; }
  x /= island.pieces.length; z /= island.pieces.length;
  // The warp moves the island: look for the driest spot near its drawn middle.
  let best = null;
  for (let stepX = -40; stepX <= 40; stepX += 4) {
    for (let stepZ = -40; stepZ <= 40; stepZ += 4) {
      const shore = shoreDistance(layout, x + stepX, z + stepZ);
      if (!best || shore > best.shore) best = { shore, x: x + stepX, z: z + stepZ };
    }
  }
  if (!dry(layout, best.x, best.z, room)) { warnings.push(`${layout.id} ${label}: island ${island.id} has no dry room of ${room} m (driest ${round(best.shore)})`); return null; }
  const length = Math.hypot(headingX, headingZ);
  const walked = walkToShore(layout, best.x, best.z, headingX / length, headingZ / length, false, 200);
  if (walked < 0) { warnings.push(`${layout.id} ${label}: no water off island ${island.id}`); return null; }
  return { spot: point(best.x, best.z), landing: point(best.x + (headingX / length) * (walked + 9), best.z + (headingZ / length) * (walked + 9)) };
}

function snapPortage(layout, draft) {
  const [id, from, to, startX, startZ, endX, endZ, bend = 0.12] = draft;
  const length = Math.hypot(endX - startX, endZ - startZ);
  const dx = (endX - startX) / length;
  const dz = (endZ - startZ) / length;
  // The warp moves the shores: read the whole rough line, and 90 m past each end, for the last
  // water of `from` and the first water of `to` after it. The trail is the land between.
  let leave = null;
  let arrive = null;
  for (let metres = -90; metres <= length + 90; metres += 0.5) {
    const water = lakeAt(layout, startX + dx * metres, startZ + dz * metres);
    if (water === from && arrive === null) leave = metres;
    if (water === to && leave !== null && arrive === null) arrive = metres;
  }
  if (leave === null || arrive === null) { warnings.push(`${layout.id} ${id}: the rough line does not go from ${from} to ${to}`); return null; }
  const first = { x: startX + dx * (leave + 2.5), z: startZ + dz * (leave + 2.5) };
  const last = { x: startX + dx * (arrive - 2.5), z: startZ + dz * (arrive - 2.5) };
  const span = Math.hypot(last.x - first.x, last.z - first.z);
  // Two bends, so the trail is walked, not ruled.
  const path = [first];
  for (const [along, side] of [[0.33, bend], [0.68, -bend * 0.6]]) {
    path.push({ x: first.x + (last.x - first.x) * along - dz * span * side, z: first.z + (last.z - first.z) * along + dx * span * side });
  }
  path.push(last);
  return { id, kind: 'portage', from, to, path: path.map((spot) => point(spot.x, spot.z)) };
}

function snapEnd(layout, label, draft) {
  const [waterId, x, z, headingX, headingZ] = draft;
  const snapped = snapShore(layout, label, x, z, headingX, headingZ, 4);
  return snapped ? { waterId, x: snapped.spot.x, z: snapped.spot.z, landing: snapped.landing } : null;
}

const spots = { ...LAKE_SPOTS };
for (const [layoutId, draft] of Object.entries(DRAFTS)) {
  const layout = LAKE_LAYOUTS_BY_ID[layoutId];
  if (!layout) { warnings.push(`no layout ${layoutId}`); continue; }
  const places = [];
  for (const [id, waterId, where, x, z, headingX, headingZ, room, onIsland] of draft.places) {
    let snapped;
    if (where === 'shore') snapped = snapShore(layout, id, x, z, headingX, headingZ, room);
    else {
      const island = layout.islands.find((isle) => isle.id === where);
      snapped = island ? snapIsland(layout, id, island, headingX, headingZ, room) : (warnings.push(`${layoutId} ${id}: no island ${where}`), null);
    }
    if (!snapped) continue;
    places.push({ id, waterId, ...(where === 'shore' ? (onIsland ? { islandId: onIsland } : {}) : { islandId: where }), x: snapped.spot.x, z: snapped.spot.z, room, landing: snapped.landing });
  }
  spots[layoutId] = {
    portages: draft.portages.map((portage) => snapPortage(layout, portage)).filter(Boolean),
    places,
    spawn: snapEnd(layout, 'spawn', draft.spawn) ?? LAKE_SPOTS[layoutId].spawn,
    goal: snapEnd(layout, 'goal', draft.goal) ?? LAKE_SPOTS[layoutId].goal,
  };
}

const header = readFileSync(target, 'utf8').split(/const NONE|export const LAKE_SPOTS/)[0];
const line = (value) => JSON.stringify(value).replace(/"([a-zA-Z]+)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=[a-zA-Z{'])/g, ', ').replace(/\{/g, '{ ').replace(/\}/g, ' }');
let text = header;
// The empty entry is written only while a layout has no marks yet: unused, it fails the typecheck.
if (['a', 'b', 'c'].some((layoutId) => !spots[layoutId].spawn.waterId)) text += `const NONE: LakeSpots = {\n  portages: [],\n  places: [],\n  spawn: { waterId: '', x: 0, z: 0, landing: { x: 0, z: 0 } },\n  goal: { waterId: '', x: 0, z: 0, landing: { x: 0, z: 0 } },\n};\n\n`;
text += 'export const LAKE_SPOTS: Record<\'a\' | \'b\' | \'c\', LakeSpots> = {\n';
for (const layoutId of ['a', 'b', 'c']) {
  const entry = spots[layoutId];
  if (!entry.spawn.waterId) { text += `  ${layoutId}: NONE,\n`; continue; }
  text += `  ${layoutId}: {\n    portages: [\n`;
  for (const portage of entry.portages) text += `      ${line(portage)},\n`;
  text += '    ],\n    places: [\n';
  for (const place of entry.places) text += `      ${line(place)},\n`;
  text += `    ],\n    spawn: ${line(entry.spawn)},\n    goal: ${line(entry.goal)},\n  },\n`;
}
text += '};\n';

for (const warning of warnings) console.error(`WARNING ${warning}`);
if (process.argv.includes('--check')) {
  const same = readFileSync(target, 'utf8') === text;
  console.log(same ? 'lakespots.ts is up to date' : 'lakespots.ts would change');
  process.exit(same && warnings.length === 0 ? 0 : 1);
}
writeFileSync(target, text);
for (const layoutId of Object.keys(DRAFTS)) console.log(`${layoutId}: ${spots[layoutId].portages.length} portages, ${spots[layoutId].places.length} places`);
process.exit(warnings.length === 0 ? 0 : 1);
