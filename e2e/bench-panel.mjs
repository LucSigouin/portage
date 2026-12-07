// Try the bench's panel and mark the way Luc would, headless: real key presses and mouse clicks.
// Marks go to a temporary folder (PORTAGE_BENCH_MARKS, read by this script's own dev server), never the real one.
//   node e2e/bench-panel.mjs [--out <folder for the two pictures>]   (exit 0 only if every check holds)
// Its dev server is its own child on a free port, so the marks folder it names is always the one in use.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openBench, openBrowser, readArguments, runVerb, startServer } from './benchlib.mjs';

const { value } = readArguments();
const marks = mkdtempSync(join(tmpdir(), 'bench-marks-'));
process.env.PORTAGE_BENCH_MARKS = marks;
const shotDir = value('out') ? resolve(value('out')) : mkdtempSync(join(tmpdir(), 'bench-panel-'));
mkdirSync(shotDir, { recursive: true });
const checks = [];
const check = (name, holds, detail = '') => { checks.push({ name, holds: Boolean(holds) }); console.log(`${holds ? 'ok  ' : 'FAIL'} ${name}${holds ? '' : `: ${detail}`}`); };

const server = await startServer();
const { browser, page, problems } = await openBrowser({ width: 1280, height: 720 });
try {
  await openBench(page, server.base);
  await runVerb(page, 'reset', [{ seed: 3 }]);
  const panel = page.locator('.bench-panel');
  check('the panel starts hidden', await panel.isHidden());
  await page.mouse.click(640, 360);
  await page.keyboard.press('Backquote');
  check('Backquote shows the panel', await panel.isVisible());

  const placeSelect = panel.locator('select').filter({ has: page.locator('option[value="whistle_rock"]') });
  await placeSelect.selectOption('whistle_rock');
  await panel.getByRole('button', { name: 'Go', exact: true }).click();
  await page.waitForTimeout(800);
  let state = await runVerb(page, 'state');
  check('Go takes you to Whistle Rock', state.where?.place === 'whistle_rock', state.summary);

  const questSelect = panel.locator('select').filter({ has: page.locator('option[value="stop_the_leak"]') });
  await questSelect.selectOption('stop_the_leak');
  const stepSelect = panel.locator('select').filter({ has: page.locator('option[value="4"]') }).last();
  await stepSelect.selectOption('4');
  await panel.getByRole('button', { name: 'Jump', exact: true }).click();
  await page.waitForTimeout(1500);
  state = await runVerb(page, 'state');
  const leak = state.quests?.find?.((quest) => quest.id === 'stop_the_leak');
  check('Jump puts stop_the_leak at step 4 (done)', leak ? leak.step === 4 : !state.quests.some((quest) => quest.id === 'stop_the_leak'), JSON.stringify(state.quests?.slice?.(0, 3)));

  const screenSelect = panel.locator('select').filter({ has: page.locator('option[value="map"]') });
  await screenSelect.selectOption('map');
  await panel.getByRole('button', { name: 'Open', exact: true }).click();
  await page.waitForTimeout(800);
  state = await runVerb(page, 'state');
  check('Open map shows the map', state.screen?.top === 'map', JSON.stringify(state.screen));
  await page.screenshot({ path: join(shotDir, 'panel-open-map.png') });
  await panel.getByRole('button', { name: 'Close', exact: true }).click();
  await page.waitForTimeout(500);
  state = await runVerb(page, 'state');
  check('Close shuts it', state.screen?.top === null, JSON.stringify(state.screen));

  // The mark: Backslash, one line, Enter.
  const box = page.locator('.bench-mark');
  await page.mouse.click(1100, 600);
  await page.keyboard.press('Backslash');
  check('Backslash opens the mark box', await box.isVisible());
  await page.keyboard.type('the canoe looks too small from here');
  await page.screenshot({ path: join(shotDir, 'panel-mark-box.png') });
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.bench-mark')?.hidden === true, null, { timeout: 15000 }).catch(() => {});
  check('Enter keeps the mark and hides the box', await box.isHidden(), await box.textContent());
  const one = join(marks, '1');
  check('marks/1 has note.txt with the line', existsSync(join(one, 'note.txt')) && readFileSync(join(one, 'note.txt'), 'utf8').includes('too small'));
  const saved = existsSync(join(one, 'state.json')) ? JSON.parse(readFileSync(join(one, 'state.json'), 'utf8')) : null;
  check('marks/1 has state.json with the moment', saved?.state?.where?.place !== undefined && typeof saved?.state?.summary === 'string', JSON.stringify(saved)?.slice(0, 200));
  check('marks/1 has a picture over 20 kB', existsSync(join(one, 'picture.jpg')) && statSync(join(one, 'picture.jpg')).size > 20000);

  await page.keyboard.press('Backslash');
  await page.keyboard.type('never mind');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('Esc cancels: box hidden, no marks/2', (await box.isHidden()) && !existsSync(join(marks, '2')));

  await page.keyboard.press('Backslash');
  await page.keyboard.type('second note, newest first');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const index = existsSync(join(marks, 'index.md')) ? readFileSync(join(marks, 'index.md'), 'utf8') : '';
  check('index.md lists mark 2 above mark 1', index.indexOf('## 2:') >= 0 && index.indexOf('## 2:') < index.indexOf('## 1:'), index.slice(0, 300));
  await page.keyboard.press('Backquote');
  check('Backquote hides the panel again', await panel.isHidden());
  check('no page error, no console error', problems.page.length === 0 && problems.console.length === 0, [...problems.page, ...problems.console].join(' | '));
  console.log(`marks folder: ${marks}; pictures: ${shotDir}`);
  console.log(index);
} finally {
  await browser.close();
  server.stop();
}
const failed = checks.filter((entry) => !entry.holds).length;
console.log(failed === 0 ? `PANEL TRY PASS (${checks.length})` : `PANEL TRY FAIL (${failed} of ${checks.length})`);
process.exit(failed === 0 ? 0 : 1);
