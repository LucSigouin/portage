// The atlas: photograph everything in Portage with one command, through the bench (game/src/bench, ?bench=1).
//
//   node atlas.mjs                       every section, into scratch/revamp/bench/atlas/
//   node atlas.mjs --only quests         remake one section, keep the others
//     [--look soft [--setting full|middle|phone]] --out <folder>  (the soft look: --out is required)
//     [--out <folder>]  [--url http://localhost:<port> | --port <n>] (default: its own server on a free port)  [--soft]  [--limit N]  (N pictures a section, for a quick try)
//   node atlas.mjs --help                this text; an unknown flag prints it too and exits 2, starting nothing
//
// Sections, each complete by the bench's list(), never a sample:
//   places     every place and every lake: one wide, one close, at noon, clear; every carry, the canoe carried
//   day        one place (Home Knoll) through the day, at the hours where the light changes, and in every weather
//   screens    every screen, menu, card and sheet (list().screens), each jar's card
//   things     every station, every hull and canoe part on the canoe, every character, every animal (birds close), every
//              tool in the hand, one node of each kind on the ground, and every
//              entry of the asset viewer's catalogue (items as icons, parts alone, nodes, props, landmarks, islands)
//   quests     every quest when it is given (the moment, then the log) and when it is done, the way play gets there
//   first-ten  the first ten minutes of a new game played by the bot's inputs, a picture every 30 seconds
//
// Writes <out>/index.html (one page that opens from the folder with no server), <out>/atlas.json (a row a picture: id,
// section, label, file, thumb, line = the bench line that makes it again, state = the moment in short, fault, errors)
// and <out>/pics/<section>/*.jpg (1280x720) with small copies in <out>/thumbs/. One headless page, in order.
// A picture that is black, blank or the same as the one before it in its section is a fault: named at the end, exit 1.
// In the soft look, so is a frame over its setting's triangle budget.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  HERE, changedCells, gridDifference, lookParameters, measurePicture, openBench, openBrowser, parseScript, pictureFault, readArguments, runVerb, showViewerThing, startServer, usageOf,
} from './benchlib.mjs';

export const SECTIONS = [
  { id: 'places', title: '1. Every place', about: 'Each place and lake of the country: wide from above, then close as the player stands, noon, clear, no interface. Then each carry, the canoe on the shoulders halfway over.' },
  { id: 'day', title: '2. Through the day and the weathers', about: 'Home Knoll through the day (the hours where the light changes), then at noon in each weather the game has.' },
  { id: 'screens', title: '3. Every screen', about: 'Each panel, menu, card and sheet, opened the way the player meets it, mid-story (the bell rung). Then each of Tom\'s jars on its card, as found.' },
  { id: 'things', title: '4. Every thing', about: 'Stations built, hulls and parts on the canoe, the cast, the animals out and about, each tool in the hand, one of each thing on the ground to be taken, then every entry of the asset viewer.' },
  { id: 'quests', title: '5. Every quest', about: 'Each quest when it is given (the world where play stands, with the game\'s New quest note; then the quest log as it reads) and when it is done (the world, where play stands at that moment).' },
  { id: 'first-ten', title: '6. The first ten minutes', about: 'A new game played by the bot\'s own inputs, a picture every 30 seconds of game time.' },
];

// An unknown flag, or --help, prints the usage and exits 2 before anything starts or is deleted.
const { value, flag } = readArguments(process.argv.slice(2), {
  values: ['only', 'limit', 'look', 'setting', 'out', 'url', 'port'], flags: ['soft'], usage: usageOf(import.meta.url),
});
// The soft look's atlas is proof someone hands in: it is written only where --out says, never into a default folder.
if (value('look') && !value('out')) {
  console.error(`--look ${value('look')} needs --out <folder>: a look's atlas never goes into a default folder`);
  process.exit(2);
}
const only = value('only');
if (only && !SECTIONS.some((section) => section.id === only)) {
  console.error(`--only: one of ${SECTIONS.map((section) => section.id).join(', ')}`);
  process.exit(2);
}
const limit = Number(value('limit', 0)) || 0;

/** `--look soft` (with `--setting`): the atlas in the soft look, into scratch/revamp/look-soft/atlas, never the bench's own folder. */
const LOOK = lookParameters(value);
const ATLAS_HOME = ['bench', 'atlas'];
/** The atlas folder: --out, or scratch/revamp/bench/atlas of the repo this script sits in (main checkout or worktree). */
function defaultOut() {
  let folder = resolve(HERE, '..');
  for (let up = 0; up < 6; up += 1) {
    if (existsSync(join(folder, 'scratch', 'revamp'))) return join(folder, 'scratch', 'revamp', ...ATLAS_HOME);
    if (existsSync(join(folder, 'revamp')) && folder.endsWith('scratch')) return join(folder, 'revamp', ...ATLAS_HOME);
    folder = dirname(folder);
  }
  return null;
}
const OUT = value('out') ? resolve(value('out')) : defaultOut();
if (!OUT) {
  console.error('no scratch/revamp folder above this script: pass --out <folder>');
  process.exit(2);
}

/** Sections where two pictures in a row may be the same by design: the bot's own play, which can stand still. */
const SAME_BY_DESIGN = new Set(['first-ten']);

const safe = (text) => String(text).replace(/[^a-zA-Z0-9_.-]+/g, '_');
const WORLD = 'pause; hud:off';

/** Every picture of the atlas, in order, from the bench's list(): { id, section, label, line } (line ends before the shot). */
function plan(listed) {
  const rows = [];
  const add = (section, id, label, line) => rows.push({ section, id: `${section}/${id}`, label, line });

  // 1. Places and lakes.
  for (const place of listed.places) {
    const at = `reset; goto:${place.id}; time:12; weather:clear; close; ${WORLD}`;
    add('places', `${place.id}-wide`, `${place.name} (${place.kind}, ${place.region}): wide`, `${at}; camera:{"mode":"orbit","yaw":3.14,"pitch":0.62,"distance":70}`);
    add('places', `${place.id}-close`, `${place.name} (${place.kind}, ${place.region}): close`, `${at}; camera:{"mode":"play"}`);
  }
  for (const lake of listed.lakes) {
    const at = `reset; goto:lake:${lake.id}; time:12; weather:clear; close; ${WORLD}`;
    // Wide from behind the bow, looking down the water's longest run: facing back (yaw 3.14) looked off the map's
    // edge into the paper at the head lakes (c-head, c-s5).
    // In the Fog region the fog is the region's own (clear weather or not): from 70 m the picture is all fog, so its
    // waters are seen wide from 25 m, inside what the fog lets through.
    const far = lake.region === 'Fog' ? '"pitch":0.5,"distance":25' : '"pitch":0.62,"distance":70';
    add('places', `lake-${lake.id}-wide`, `Water ${lake.id} (${lake.kind}, ${lake.region}): wide${lake.region === 'Fog' ? ', from 25 m (the region\'s fog)' : ''}`, `${at}; camera:{"mode":"orbit","yaw":0,${far}}`);
    add('places', `lake-${lake.id}-close`, `Water ${lake.id} (${lake.kind}, ${lake.region}): close`, `${at}; camera:{"mode":"play"}`);
  }

  for (const carry of listed.carries) {
    const at = `reset; goto:${carry.id}; time:12; weather:clear; close; ${WORLD}`;
    add('places', `carry-${carry.id}-wide`, `Carry ${carry.id} (${carry.from} to ${carry.to}): wide, the canoe carried halfway`, `${at}; camera:{"mode":"orbit","yaw":0.8,"pitch":0.7,"distance":45}`);
    // Close from behind, down the trail: the trail is the one corridor the bush leaves open.
    add('places', `carry-${carry.id}-close`, `Carry ${carry.id} (${carry.from} to ${carry.to}): close, under the canoe`, `${at}; camera:{"mode":"look","at":"canoe","distance":7,"height":3}`);
  }

  // 2. One place through the day and every weather.
  // The game's light is one night look from 22 to 5 and one day look from 7 to 19 (measured: neighbours differ by
  // under 0.3 of 255), so the hours go where the light changes: night, dawn, morning, noon, dusk, late dusk.
  for (const hour of [0, 6, 7, 12, 20, 21]) {
    add('day', `hour-${String(hour).padStart(2, '0')}`, `Home Knoll at ${String(hour).padStart(2, '0')}:00, clear`, `reset; goto:home_knoll; time:${hour}; weather:clear; close; ${WORLD}; camera:{"mode":"orbit","yaw":3.14,"pitch":0.32,"distance":14}`);
  }
  for (const weather of listed.weathers) {
    add('day', `weather-${weather}`, `Home Knoll at noon, ${weather}`, `reset; goto:home_knoll; time:12; weather:${weather}; close; ${WORLD}; camera:{"mode":"orbit","yaw":3.14,"pitch":0.32,"distance":14}`);
  }

  // 3. Every screen.
  for (const screen of listed.screens.filter((screen) => !screen.startsWith('jar_card:'))) {
    add('screens', safe(screen), `Screen ${screen}`, `reset; quest:the_bellkeeper,3; time:12; weather:clear; close; hud:on; camera:{"mode":"play"}; open:${screen}; pause`);
  }
  // Each of Tom's jars on its card, found in a new game (mid-story some are found already).
  for (const [index, jar] of listed.jars.entries()) {
    add('screens', `jar-${String(index + 1).padStart(2, '0')}-${safe(jar)}`, `Jar ${index + 1} of ${listed.jars.length}: ${jar}, its card as found`, `reset; time:12; weather:clear; close; hud:on; camera:{"mode":"play"}; open:jar_card:${jar}; pause`);
  }

  // 4. Things in the game, then the viewer's catalogue.
  for (const station of listed.stations) {
    if (station.id === 'hands') {
      // The hands need nothing built: the station is the crafting panel's hands menu, at the first camp.
      add('things', `station-${station.id}`, `Station: ${station.name}, the crafting panel's hands menu`, `reset; goto:home_knoll; time:12; weather:clear; close; hud:on; camera:{"mode":"play"}; open:crafting; pause`);
      continue;
    }
    add('things', `station-${station.id}`, `Station: ${station.name}, built on the canoe`, `reset; build:${station.id}; goto:lake:shallows; time:12; weather:clear; close; ${WORLD}; camera:{"mode":"orbit","yaw":2.3,"pitch":0.5,"distance":5}`);
    // The fire and the bench stand at every camp too: the camp's own, close.
    if (station.id === 'fire' || station.id === 'bench') add('things', `station-${station.id}-camp`, `Station: ${station.name}, the camp's own at First Fire`, `reset; goto:home_knoll; time:12; weather:clear; close; ${WORLD}; camera:{"mode":"look","at":"camp","distance":4.5,"height":2.2}`);
  }
  for (const hull of listed.canoeParts.hulls) {
    add('things', `hull-${hull.tier}`, `Hull ${hull.tier}: ${hull.name}, bare`, `reset; canoe:{"hull":${hull.tier},"parts":[]}; goto:lake:shallows; time:12; weather:clear; close; ${WORLD}; camera:{"mode":"orbit","yaw":2.3,"pitch":0.5,"distance":5}`);
  }
  for (const part of listed.canoeParts.attachments) {
    add('things', `part-${part.id}`, `On the canoe: ${part.name}`, `reset; canoe:{"parts":["${part.id}"]}; goto:lake:shallows; time:12; weather:clear; close; ${WORLD}; camera:{"mode":"orbit","yaw":2.3,"pitch":0.5,"distance":5}`);
  }
  for (const character of listed.characters) {
    add('things', `character-${character.id}`, `Character: ${character.name}`, `reset; goto:home_knoll; time:12; weather:clear; close; character:${character.id}; ${WORLD}; camera:{"mode":"orbit","yaw":3.14,"pitch":0.2,"distance":4}`);
  }
  // Small birds framed at 2.5 m with a narrow lens (25 degrees), the rest at 5 m with the game's.
  const SMALL = new Set(['jay', 'raven', 'gull']);
  for (const animal of listed.animals) {
    const small = SMALL.has(animal);
    add('things', `animal-${animal}`, `Animal: ${animal}, out and about, ${small ? '2.5 m, narrow lens' : '5 m'}`, `reset; weather:clear; close; camera:{"mode":"play"}; spawn:${animal},{"close":true,"distance":${small ? '2.5,"fov":25' : 5}}; ${WORLD}`);
  }
  for (const tool of listed.tools) {
    add('things', `hand-${tool.id}`, `In the hand: ${tool.name}`, `reset; goto:home_knoll; time:12; weather:clear; close; hold:${tool.id}; ${WORLD}; camera:{"mode":"orbit","yaw":2.2,"pitch":0.18,"distance":2.4}`);
  }
  // A node used up in the game shown before washes back in over about a second of real time (the look's own fade),
  // so each waits 1.5 s before its picture (without it Home Knoll's rain barrel was missing).
  for (const thing of listed.ground) {
    add('things', `ground-${thing.type}`, `On the ground: ${thing.name} (${thing.type}${thing.gives.length ? `, gives ${thing.gives.slice(0, 4).join(', ')}` : ''})`, `reset; goto:${thing.node}; time:12; weather:clear; close; ${WORLD}; camera:{"mode":"look","at":"${thing.node}","distance":4.5,"height":2.2,"side":1.3}; wait:1500`);
  }
  for (const id of listed.viewer) {
    add('things', `viewer-${safe(id)}`, `Viewer: ${id}`, `viewer:${id}`);
  }

  // 5. Every quest, given and done.
  for (const quest of listed.quests) {
    const last = quest.steps.length - 1;
    // Given: the world where play stands when it is given, with the game's "New quest" note; then the quest log.
    if (quest.hidden) {
      // It starts by itself with the game and stays out of the log until its first progress: given unseen, no note.
      add('quests', `${quest.id}-given`, `${quest.name} (${quest.kind}): given unseen at the start (hidden until its first progress)`, `reset; quest:${quest.id},0; weather:clear; close; hud:on; camera:{"mode":"play"}; pause`);
      add('quests', `${quest.id}-done`, `${quest.name} (${quest.kind}): done`, `reset; quest:${quest.id},${last}; weather:clear; close; hud:on; camera:{"mode":"play"}; pause`);
      continue;
    }
    add('quests', `${quest.id}-given`, `${quest.name} (${quest.kind}): given, the moment`, `reset; quest:${quest.id},0; weather:clear; close; hud:on; camera:{"mode":"play"}; pause`);
    add('quests', `${quest.id}-given-log`, `${quest.name} (${quest.kind}): given, the quest log`, `reset; quest:${quest.id},0; weather:clear; close; hud:on; camera:{"mode":"play"}; open:quest_log; pause`);
    add('quests', `${quest.id}-done`, `${quest.name} (${quest.kind}): done`, `reset; quest:${quest.id},${last}; weather:clear; close; hud:on; camera:{"mode":"play"}; pause`);
  }

  // 6. The first ten minutes, by the bot's inputs.
  for (let seconds = 0; seconds <= 600; seconds += 30) {
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    add('first-ten', `t${String(seconds).padStart(3, '0')}`, `Played ${clock} by the bot (seed 3)`, `play:${seconds},{"seed":3}; close; hud:on; camera:{"mode":"play"}; pause`);
  }
  return rows;
}

/** Screens that leave the game for the lobby: no clock or weather to read after them. */
const LOBBY_SCREENS = new Set(['save_slots', 'crew_join', 'character_select', 'credits', 'lobby']);

/**
 * What a line asks for that state() can confirm: the last hour, weather and screen asked. A later verb that sets the
 * clock or the weather itself (a new game, a quest jump, the bot's play, a scene, time running) makes it unknown.
 */
export function askedOf(steps) {
  const asked = { hour: null, weather: null, screen: null };
  for (const { verb, args } of steps) {
    if (verb === 'time') asked.hour = Number(args[0]) % 24;
    else if (verb === 'weather') asked.weather = String(args[0]);
    else if (verb === 'close') asked.screen = 'play';
    else if (verb === 'open') {
      asked.screen = String(args[0]);
      const name = asked.screen.split(':')[0];
      if (LOBBY_SCREENS.has(name) || name === 'trip_plan' || name === 'ending') Object.assign(asked, { hour: null, weather: null });
    } else if (['reset', 'quest', 'play', 'scene', 'viewer'].includes(verb)) Object.assign(asked, { hour: null, weather: null });
    else if (['spawn', 'step', 'resume'].includes(verb)) asked.hour = null;
  }
  return asked;
}

/** Where state() differs from what the line asked: hour, weather, screen. One line, or null. */
async function askedButNot(page, asked, moment) {
  const wrong = [];
  if (asked.hour !== null && moment.time) {
    const off = Math.abs(((moment.time.hour - asked.hour + 36) % 24) - 12);
    if (off > 0.1) wrong.push(`asked hour ${asked.hour}, state says ${moment.time.clock}`);
  }
  if (asked.weather !== null && moment.weather && moment.weather.kind !== asked.weather) wrong.push(`asked weather ${asked.weather}, state says ${moment.weather.kind}`);
  if (asked.screen !== null && !(await page.evaluate((screen) => window.__bench.shows(screen), asked.screen))) wrong.push(`asked screen ${asked.screen}, state shows ${moment.screen?.top ?? moment.screen?.screen ?? 'nothing'}`);
  return wrong.length ? wrong.join('; ') : null;
}

/** Run one row's line in the page. Returns the last result of each verb and the moment in short. */
async function runLine(page, base, line, onGame) {
  const steps = parseScript(line);
  const asked = askedOf(steps);
  let how = null;
  for (const step of steps) {
    if (step.verb === 'viewer') {
      const probe = await showViewerThing(page, base, step.args[0]);
      onGame.value = false;
      how = `viewer entry ${probe.thing}: ${probe.triangles} triangles, ${probe.drawCalls} draw calls${probe.failure ? `, ${probe.failure}` : ''}`;
      continue;
    }
    if (step.verb === 'wait') {
      await page.waitForTimeout(Number(step.args[0]) || 0);
      continue;
    }
    if (!onGame.value) {
      await openBench(page, base, LOOK);
      onGame.value = true;
    }
    const result = await runVerb(page, step.verb, step.args);
    if (result && result.ok === false) how = `${step.verb} said not ok: ${JSON.stringify(result).slice(0, 300)}`;
  }
  if (!onGame.value) return { state: how, refused: null, moment: { where: null } };
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const moment = await runVerb(page, 'state');
  const mismatch = await askedButNot(page, asked, moment);
  if (mismatch) how = how ? `${how}; ${mismatch}` : mismatch;
  return { state: moment.summary, refused: how, moment: { where: moment.where ? { x: moment.where.x, z: moment.where.z, heading: moment.where.heading, mode: moment.where.mode, screen: moment.screen?.top ?? null } : null } };
}

function readOld() {
  try {
    const old = JSON.parse(readFileSync(join(OUT, 'atlas.json'), 'utf8'));
    return Array.isArray(old) ? old : old.pictures ?? [];
  } catch {
    return [];
  }
}

let server = null;
let browser = null;
let exitCode = 0;
const started = Date.now();
try {
  const url = value('url');
  server = url ? { base: url.replace(/\/$/, ''), stop: () => {} } : await startServer((value('port') === null ? null : Number(value('port'))));
  const opened = await openBrowser({ gpu: !flag('soft'), width: 1280, height: 720 });
  browser = opened.browser;
  const { page, problems } = opened;
  await openBench(page, server.base, LOOK);
  const listed = await runVerb(page, 'list');
  await page.goto(`${server.base}/viewer.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.viewer?.probe().frames > 0, null, { timeout: 120_000 });
  listed.viewer = await page.evaluate(() => window.viewer.probe().ids);
  const onGame = { value: false };

  let rows = plan(listed).filter((row) => !only || row.section === only);
  if (limit > 0) rows = SECTIONS.flatMap((section) => rows.filter((row) => row.section === section.id).slice(0, limit));
  const kept = only ? readOld().filter((row) => row.section !== only) : [];
  for (const section of SECTIONS) {
    if (only && section.id !== only) continue;
    rmSync(join(OUT, 'pics', section.id), { recursive: true, force: true });
    rmSync(join(OUT, 'thumbs', section.id), { recursive: true, force: true });
  }
  console.error(`atlas: ${rows.length} pictures into ${OUT}${only ? ` (section ${only}; ${kept.length} kept)` : ''}`);

  const made = [];
  let previous = null;
  let previousSection = null;
  let previousWhere = null;
  const sameView = (first, second) => Boolean(first && second) && Math.hypot(first.x - second.x, first.z - second.z) < 0.5 && Math.abs(first.heading - second.heading) < 0.05 && first.mode === second.mode && first.screen === second.screen;
  for (const [index, row] of rows.entries()) {
    const rowStarted = Date.now();
    const errorsBefore = problems.console.length + problems.page.length;
    const file = `pics/${row.section}/${safe(row.id.split('/')[1])}.jpg`;
    const thumb = `thumbs/${row.section}/${safe(row.id.split('/')[1])}.jpg`;
    const out = { id: row.id, section: row.section, label: row.label, file, thumb, line: `${row.line}; shot:<file>`, state: null, fault: null, errors: [] };
    try {
      const { state, refused, moment } = await runLine(page, server.base, row.line, onGame);
      out.state = state;
      if (refused) out.fault = refused;
      mkdirSync(join(OUT, 'pics', row.section), { recursive: true });
      mkdirSync(join(OUT, 'thumbs', row.section), { recursive: true });
      const buffer = await page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 82 });
      const measured = await measurePicture(page, buffer, { thumb: true });
      writeFileSync(join(OUT, thumb), Buffer.from(measured.thumb, 'base64'));
      const fault = pictureFault(measured, previousSection === row.section ? previous : null);
      // The same picture as before is a fault. Only in the first ten minutes is it true by design (the bot waits at a
      // fire for the evening): there, when the player stood where they stood on the same screen, it is noted, not failed.
      if (fault && fault.startsWith('the same') && SAME_BY_DESIGN.has(row.section) && previousWhere && sameView(previousWhere, moment.where)) out.note = `${fault}: the player had not moved and the same screen showed`;
      else if (fault) out.fault = out.fault ? `${out.fault}; ${fault}` : fault;
      // The soft look: a frame over its setting's triangle budget is a fault.
      const over = await page.evaluate(() => window.portage?.worldView?.softProbe?.().over ?? null).catch(() => null);
      if (over) out.fault = out.fault ? `${out.fault}; ${over}` : over;
      previousWhere = moment.where;
      out.measure = { mean: measured.mean, spread: measured.spread, differenceFromBefore: previousSection === row.section && previous ? Math.round(gridDifference(measured, previous) * 100) / 100 : null, cellsChanged: previousSection === row.section && previous ? changedCells(measured, previous) : null };
      previous = measured;
      previousSection = row.section;
    } catch (error) {
      out.fault = `failed: ${String(error.message).slice(0, 400)}`;
      onGame.value = false;
      previous = null;
      previousWhere = null;
    }
    out.errors = [...problems.console, ...problems.page].slice(errorsBefore);
    out.milliseconds = Date.now() - rowStarted;
    made.push(out);
    const mark = out.fault ? 'FAULT' : out.errors.length ? 'ERRORS' : 'ok';
    console.error(`${String(index + 1).padStart(4)}/${rows.length} ${mark.padEnd(6)} ${row.id}${out.fault ? `: ${out.fault}` : ''}${out.errors.length ? ` [${out.errors.length} console errors]` : ''}`);
  }

  const order = new Map(SECTIONS.map((section, index) => [section.id, index]));
  const all = [...kept, ...made].sort((first, second) => order.get(first.section) - order.get(second.section));
  mkdirSync(OUT, { recursive: true });
  const meta = { made: new Date().toISOString(), base: server.base, seconds: Math.round((Date.now() - started) / 1000), sections: SECTIONS, driverNotes: [...problems.driver] };
  writeFileSync(join(OUT, 'atlas.json'), `${JSON.stringify(all, null, 1)}\n`);
  writeFileSync(join(OUT, 'index.html'), page_(all, meta));

  const faults = made.filter((row) => row.fault);
  const withErrors = made.filter((row) => row.errors.length > 0);
  const counts = Object.fromEntries(SECTIONS.map((section) => [section.id, all.filter((row) => row.section === section.id).length]));
  console.log(`atlas: ${all.length} pictures ${JSON.stringify(counts)} in ${meta.seconds} s -> ${join(OUT, 'index.html')}`);
  for (const row of faults) console.log(`FAULT ${row.id}: ${row.fault}`);
  for (const row of withErrors) console.log(`CONSOLE ${row.id}: ${row.errors.join(' | ').slice(0, 300)}`);
  if (faults.length > 0 || withErrors.length > 0) exitCode = 1;
  console.log(faults.length === 0 && withErrors.length === 0 ? 'atlas clean: no black, blank or repeated picture, no console error' : `atlas: ${faults.length} faults, ${withErrors.length} pictures with console errors`);
} catch (error) {
  console.error(`atlas.mjs: ${error.stack ?? error.message}`);
  exitCode = 1;
} finally {
  await browser?.close();
  server?.stop();
}
process.exit(exitCode);

/** The page: a section menu, a grid of small pictures, a click shows one large with its id, its line and its moment. */
function page_(rows, meta) {
  const data = JSON.stringify({ rows: rows.map(({ id, section, label, file, thumb, line, state, fault, note, errors }) => ({ id, section, label, file, thumb, line, state, fault, note, errors })), sections: meta.sections, made: meta.made })
    .replace(/</g, '\\u003c');
  const faults = rows.filter((row) => row.fault).length;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Portage atlas: ${rows.length} pictures</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px/1.4 -apple-system,system-ui,sans-serif;background:#1d1f22;color:#e8e6e1}
header{position:sticky;top:0;z-index:2;background:#26292d;border-bottom:1px solid #3a3e44;padding:10px 16px}
h1{font-size:17px;margin:0 0 6px}h1 small{font-weight:400;color:#a9a59c}
nav{display:flex;flex-wrap:wrap;gap:6px}nav button{background:#33373c;color:#e8e6e1;border:1px solid #4a4f56;border-radius:4px;padding:5px 10px;font:inherit;cursor:pointer}
nav button.on{background:#e8e6e1;color:#1d1f22}nav input{margin-left:auto;background:#1d1f22;color:#e8e6e1;border:1px solid #4a4f56;border-radius:4px;padding:5px 8px;font:inherit;width:220px}
main{padding:12px 16px}section h2{font-size:15px;margin:18px 0 2px}section p{margin:0 0 8px;color:#a9a59c}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(232px,1fr));gap:10px}
figure{margin:0;background:#26292d;border:1px solid #3a3e44;border-radius:4px;overflow:hidden;cursor:pointer}
figure.bad{border-color:#d9534f;box-shadow:0 0 0 1px #d9534f}figure img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#111}
figcaption{padding:5px 7px;font-size:12px;color:#cfccc4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.big{position:fixed;inset:0;z-index:5;background:rgba(10,11,12,.94);display:none;flex-direction:column;align-items:center;justify-content:center;padding:14px}
.big.on{display:flex}.big img{max-width:96vw;max-height:74vh;border:1px solid #4a4f56}
.big .info{max-width:1280px;width:96vw;margin-top:10px;font-size:13px}.big code{display:block;background:#111;padding:6px 8px;border-radius:4px;white-space:pre-wrap;word-break:break-all;color:#cfe3c4;margin:4px 0}
.big .fault{color:#ff8a80}.big .hint{color:#8d8a83;font-size:12px}
</style></head><body>
<header><h1>Portage atlas <small>${rows.length} pictures, ${faults} faults, made ${meta.made.slice(0, 16).replace('T', ' ')} in about ${Math.round(meta.seconds / 60)} min</small></h1>
<nav id="menu"></nav></header>
<main id="main"></main>
<div class="big" id="big"><img id="bigimg" alt=""><div class="info"><b id="bigid"></b> <span id="biglabel"></span>
<div class="fault" id="bigfault"></div><div>Make it again: <code id="bigline"></code></div><div>The moment: <code id="bigstate"></code></div>
<div class="hint">Left and right arrows: the picture before and after. Esc: back to the grid.</div></div></div>
<script>
const DATA = ${data};
const menu = document.getElementById('menu'), main = document.getElementById('main');
let shown = DATA.rows, at = -1, filter = 'all';
function draw() {
  main.innerHTML = '';
  const words = (document.getElementById('find')?.value || '').toLowerCase();
  shown = DATA.rows.filter((row) => (filter === 'all' || row.section === filter || (filter === 'faults' && row.fault)) && (!words || (row.id + ' ' + row.label).toLowerCase().includes(words)));
  for (const section of DATA.sections) {
    const rows = shown.filter((row) => row.section === section.id);
    if (!rows.length) continue;
    const box = document.createElement('section');
    box.innerHTML = '<h2>' + section.title + ' (' + rows.length + ')</h2><p>' + section.about + '</p>';
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const row of rows) {
      const figure = document.createElement('figure');
      if (row.fault) figure.className = 'bad';
      figure.innerHTML = '<img loading="lazy" alt="">' + '<figcaption></figcaption>';
      figure.querySelector('img').src = row.thumb;
      figure.querySelector('figcaption').textContent = (row.fault ? '! ' : '') + row.label;
      figure.title = row.id;
      figure.onclick = () => open_(shown.indexOf(row));
      grid.appendChild(figure);
    }
    box.appendChild(grid);
    main.appendChild(box);
  }
}
function open_(index) {
  if (index < 0 || index >= shown.length) return;
  at = index;
  const row = shown[index];
  document.getElementById('bigimg').src = row.file;
  document.getElementById('bigid').textContent = row.id;
  document.getElementById('biglabel').textContent = ' ' + row.label;
  document.getElementById('bigfault').textContent = row.fault ? 'Fault: ' + row.fault : (row.errors && row.errors.length ? 'Console: ' + row.errors.join(' | ') : (row.note ? 'Note: ' + row.note : ''));
  document.getElementById('bigline').textContent = 'node e2e/bench.mjs --do ' + JSON.stringify(row.line.replace('<file>', '/abs/out.jpg'));
  document.getElementById('bigstate').textContent = row.state || '';
  document.getElementById('big').classList.add('on');
}
document.getElementById('big').onclick = (event) => { if (event.target.id === 'big' || event.target.id === 'bigimg') document.getElementById('big').classList.remove('on'); };
addEventListener('keydown', (event) => {
  if (!document.getElementById('big').classList.contains('on')) return;
  if (event.key === 'Escape') document.getElementById('big').classList.remove('on');
  if (event.key === 'ArrowRight') open_(at + 1);
  if (event.key === 'ArrowLeft') open_(at - 1);
});
const buttons = [['all', 'All (' + DATA.rows.length + ')'], ...DATA.sections.map((section) => [section.id, section.title + ' (' + DATA.rows.filter((row) => row.section === section.id).length + ')'])];
const faultCount = DATA.rows.filter((row) => row.fault).length;
if (faultCount) buttons.push(['faults', 'Faults (' + faultCount + ')']);
for (const [id, text] of buttons) {
  const button = document.createElement('button');
  button.textContent = text;
  button.onclick = () => { filter = id; for (const other of menu.querySelectorAll('button')) other.classList.toggle('on', other === button); draw(); scrollTo(0, 0); };
  if (id === 'all') button.className = 'on';
  menu.appendChild(button);
}
const find = document.createElement('input');
find.id = 'find';
find.placeholder = 'Find by id or name';
find.oninput = draw;
menu.appendChild(find);
draw();
</script></body></html>
`;
}
