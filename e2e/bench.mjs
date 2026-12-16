// The bench from the command line: run its verbs in one headless page, take pictures, print the moment as JSON.
//
//   node bench.mjs --do "goto:whistle_rock; time:19; weather:storm; shot:/abs/out.jpg; state"
//     [--url http://localhost:<port>] a dev server already up (otherwise vite starts as this script's child)
//     [--port <n>]                    the port for that child (default: a free port the system gives)
//     [--keys "KeyW:2000,KeyD:600"]   hold keys after the script (inside it: keys:KeyW:2000)
//     [--gpu | --soft]                draw on the graphics card (the default) or in software
//     [--look greybox] [--setting full|middle|phone]  another look (`?look=greybox`), at a pinned setting
//     [--width 1280] [--height 720]
//     [--quiet]                       print only the state and the problems
//     [--selftest]                    run a fixed script and check its own output; exit 0 only if it all holds
//     [--help]                        this text; an unknown flag prints it too and exits 2, starting nothing
//
// Script lines are `verb:arg,arg` separated by `;`. Verbs: every verb of window.__bench (list, state, frame, goto,
// time, weather, give, giveAll, clearPack, meters, canoe, character, quest, reset, open, close, spawn, build, camera,
// hud, pause, resume, step, speed, scene), and the command line's own: shot:<file> (.jpg or .png), keys:<code>:<ms>,
// wait:<ms>, mark:<note> (kept in scratch/revamp/bench/marks/ through the dev server), viewer:<id> (one entry of the
// asset viewer's catalogue, /viewer.html?thing=<id>: the page leaves the game, so put it last).
// An argument that starts with { or [ is JSON: camera:{"mode":"top","height":200}.
// Prints each verb's answer as a JSON line, `state` in full, then every console error. Exits 1 on a page error or a
// verb that failed, 2 on bad arguments.
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  holdKeys, lookParameters, measurePicture, openBench, openBrowser, parseScript, pictureFault, readArguments, runVerb, showViewerThing, startServer, takePicture, usageOf,
} from './benchlib.mjs';

// An unknown flag, or --help, prints the usage and exits 2 before anything starts.
const { value, flag } = readArguments(process.argv.slice(2), {
  values: ['do', 'url', 'port', 'keys', 'look', 'setting', 'width', 'height'], flags: ['gpu', 'soft', 'quiet', 'selftest'],
  usage: usageOf(import.meta.url),
});
const selftest = flag('selftest');
const script = value('do', '');
if (!selftest && !script) {
  console.error('Usage: node bench.mjs --do "goto:home_knoll; time:12; shot:/abs/a.jpg; state" [--url URL] [--keys "KeyW:2000"] [--soft] [--selftest]');
  process.exit(2);
}

const quiet = flag('quiet');
const print = (line) => { if (!quiet) console.log(line); };

/** Run a script in an open page. Returns what each line gave, the pictures taken and the last state. */
async function runScript(page, lines, base = '') {
  const results = [];
  const pictures = [];
  let state = null;
  let sawVerb = false;
  for (const line of lines) {
    if (line.verb !== 'shot') sawVerb = true;
    const started = Date.now();
    let result;
    if (line.verb === 'shot') {
      const file = line.args[0];
      const buffer = await takePicture(page, file);
      const measure = await measurePicture(page, buffer);
      pictures.push({ file, bytes: statSync(file).size, mean: measure.mean, spread: measure.spread, measure });
      result = { saved: file, bytes: statSync(file).size, mean: measure.mean, spread: measure.spread };
      // A black or blank picture is never what was asked: it fails the script (exit 1), with the reason.
      const fault = pictureFault(measure, null);
      if (fault) {
        const before = sawVerb ? '' : ': no verb ran before this shot, so nothing was drawn yet (start with reset, goto, quest or open)';
        throw new Error(`shot:${file}: the picture is ${fault}${before}`);
      }
    } else if (line.verb === 'keys') {
      await holdKeys(page, line.args[0]);
      result = { held: line.args[0] };
    } else if (line.verb === 'wait') {
      await page.waitForTimeout(Number(line.args[0]) || 0);
      result = { waited: Number(line.args[0]) || 0 };
    } else if (line.verb === 'viewer') {
      result = await showViewerThing(page, base, line.args[0]);
    } else if (line.verb === 'mark') {
      result = await page.evaluate((note) => window.__bench.mark(note), line.args[0]);
    } else {
      result = await runVerb(page, line.verb, line.args);
      if (line.verb === 'state') state = result;
    }
    results.push({ verb: line.verb, args: line.args, result, milliseconds: Date.now() - started });
    if (line.verb === 'state') console.log(JSON.stringify(result, null, 2));
    else print(JSON.stringify({ verb: line.verb, args: line.args, milliseconds: Date.now() - started, result }));
  }
  return { results, pictures, state };
}

/** The selftest: a fixed script, then checks on what came back. Each check names what it proves. */
async function runSelftest(page, problems) {
  const folder = mkdtempSync(join(tmpdir(), 'bench-selftest-'));
  const lines = parseScript([
    'reset:{"seed":3}', 'hud:on', 'goto:home_knoll', 'time:12', 'weather:clear', 'pause', `shot:${folder}/a.jpg`, 'state',
    'quest:stop_the_leak,4', 'goto:lake:shallows', `shot:${folder}/b.jpg`, 'open:map', `shot:${folder}/c.jpg`, 'close',
    'resume', 'state', 'keys:KeyW:1500', 'frame:{"frames":10}', 'state',
  ].join('; '));
  const { results, pictures } = await runScript(page, lines);
  const states = results.filter((entry) => entry.verb === 'state').map((entry) => entry.result);
  const result = (verb, index = 0) => results.filter((entry) => entry.verb === verb)[index]?.result;
  const checks = [];
  const check = (name, holds, detail = '') => checks.push({ name, holds: Boolean(holds), detail });
  check('every verb answered ok', results.every((entry) => entry.result?.ok !== false), results.filter((entry) => entry.result?.ok === false).map((entry) => entry.verb).join(', '));
  check('goto home_knoll stands at First Fire, on foot', states[0]?.where?.place === 'home_knoll' && states[0]?.where?.mode === 'foot', states[0]?.summary);
  check('time 12 reads 12:00', states[0]?.time?.clock === '12:00', states[0]?.time?.clock);
  check('the bench holds the game still', states[0]?.sim?.held === true && states[0]?.sim?.paused === true);
  check('the summary is one readable line', typeof states[0]?.summary === 'string' && states[0].summary.includes('First Fire') && states[0].summary.includes('12:00'), states[0]?.summary);
  check('quest stop_the_leak 4 is done the way the bot played it', result('quest')?.step === 4 && /bot played/.test(result('quest')?.how?.[0] ?? ''), JSON.stringify(result('quest')));
  check('open map shows the map on top', result('open')?.shown?.top === 'map', JSON.stringify(result('open')?.shown?.panels));
  check('after close and resume the game runs, quest 4 is the main one', states[1]?.sim?.held === false && states[1]?.quests?.[0]?.id === 'something_to_eat', states[1]?.summary);
  const moved = Math.hypot((states[2]?.canoe?.x ?? 0) - (states[1]?.canoe?.x ?? 0), (states[2]?.canoe?.z ?? 0) - (states[1]?.canoe?.z ?? 0));
  check('held W paddled the canoe forward (a played moment, not only a posed one)', moved > 0.5, `${moved.toFixed(2)} m`);
  const frame = result('frame');
  check('frame() timed frames and counted draw calls', frame?.frames >= 5 && frame?.drawCalls > 0 && frame?.milliseconds?.total > 0, JSON.stringify(frame));
  check('three pictures, none black, blank or a copy of the one before', pictures.length === 3 && pictures.every((picture, index) => picture.bytes > 5000 && !pictureFault(picture.measure, index > 0 ? pictures[index - 1].measure : null)),
    pictures.map((picture, index) => `${picture.file.split('/').pop()} ${picture.bytes} B mean ${picture.mean} spread ${picture.spread}${pictureFault(picture.measure, index > 0 ? pictures[index - 1].measure : null) ? ` ${pictureFault(picture.measure, index > 0 ? pictures[index - 1].measure : null)}` : ''}`).join('; '));
  check('no page error, no console error', problems.page.length === 0 && problems.console.length === 0, [...problems.page, ...problems.console].join(' | '));
  rmSync(folder, { recursive: true, force: true });
  return checks;
}

let server = null;
let browser = null;
let exitCode = 0;
try {
  const url = value('url');
  const port = (value('port') === null ? null : Number(value('port')));
  server = url ? { base: url.replace(/\/$/, ''), stop: () => {} } : await startServer(port, { quiet });
  const opened = await openBrowser({ gpu: !flag('soft'), width: Number(value('width', 1280)), height: Number(value('height', 720)) });
  browser = opened.browser;
  const { page, problems } = opened;
  await openBench(page, server.base, lookParameters(value));
  if (selftest) {
    const checks = await runSelftest(page, problems);
    for (const entry of checks) console.log(`${entry.holds ? 'ok  ' : 'FAIL'} ${entry.name}${entry.holds || !entry.detail ? '' : `: ${entry.detail}`}`);
    const failed = checks.filter((entry) => !entry.holds).length;
    console.log(failed === 0 ? `SELFTEST PASS (${checks.length} checks)` : `SELFTEST FAIL (${failed} of ${checks.length})`);
    exitCode = failed === 0 ? 0 : 1;
  } else {
    try {
      await runScript(page, parseScript(script), server.base);
      const keys = value('keys');
      if (keys) await holdKeys(page, keys);
    } catch (error) {
      console.error(`verb failed: ${error.message}`);
      exitCode = 1;
    }
    for (const note of problems.driver) console.error(`driver note: ${note}`);
    for (const line of problems.console) console.error(`console error: ${line}`);
    for (const line of problems.page) console.error(`page error: ${line}`);
    if (problems.page.length > 0) exitCode = 1;
    if (problems.console.length === 0 && problems.page.length === 0) console.error('console clean');
  }
} catch (error) {
  console.error(`bench.mjs: ${error.message}`);
  exitCode = 1;
} finally {
  await browser?.close();
  server?.stop();
}
process.exit(exitCode);
