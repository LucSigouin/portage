/**
 * An old island save in the browser's storage, in a real browser, headless (review of stage 3, fix 7).
 *
 * An old map or broken save gets a short reason in the menu's status line and a full reason on
 * the slot under New Game. Both must fit at phone and desktop widths. The old text stays in
 * storage and a new game over a broken save still asks first.
 *
 * PORTAGE_OLDSAVE_BREAK=1 leaves the save out, to prove the check can fail. OLDSAVE_SHOTS: where the pictures go.
 * Needs the dev server on http://localhost:5220, or PORTAGE_URL.
 */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5220';
const SHOTS = process.env.OLDSAVE_SHOTS ?? 'test-results/oldsave';
/** A save from a live build of the island world, 30 minutes in. */
const ISLAND = readFileSync(new URL('../../game/tests/fixtures/save-live-seed3-min030.json', import.meta.url), 'utf8');
/** A save that is not JSON. */
const BROKEN = '{not json';
/**
 * `words`: what the slot's own row says. `short`: what stands in the menu status line. `first`: the row's first button (a new
 * game goes over an old map's save unasked; over a broken one it asks).
 */
const CASES = [
  { name: 'an old island save in storage: the lobby says the map is new', text: ISLAND, words: 'The map is new. Your old journey cannot follow.', short: 'The map is new. Start a new game.', refusal: 'no_migration', first: 'New game here' },
  { name: 'a broken save in storage: the lobby says it cannot be read', text: BROKEN, words: 'This save cannot be read.', short: 'This save cannot be read.', refusal: 'corrupt', first: 'New game (overwrite)' },
] as const;

test.use({ launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });
test.setTimeout(120_000);

/* eslint-disable @typescript-eslint/no-explicit-any */

for (const { name, text, words: WORDS, short: SHORT, refusal, first } of CASES) for (const [width, height] of [[390, 844], [1280, 720]] as const) {
  const SAVE = process.env.PORTAGE_OLDSAVE_BREAK ? null : text;
  const shot = `${SHOTS}${text === BROKEN ? '-broken' : ''}-${width}`;
  test(`${name}, whole and unclipped, ${width} wide`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height } });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('console', (message) => {
      if ((message.type() === 'error' || message.type() === 'warning') && !message.text().includes('GL Driver Message')) problems.push(`${message.type()}: ${message.text()}`);
    });
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
    // Slot 1's name is checked against the game's own below: this runs before the game does.
    await page.addInitScript((text) => {
      if (text !== null && window.localStorage.getItem('portage.save.0') === null) window.localStorage.setItem('portage.save.0', text);
    }, SAVE);
    await page.goto(BASE);
    await page.waitForFunction(() => (window as any).portage?.worldView?.probe?.().drawingWidth > 0, null, { timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForSelector('.iw-lobby-col .iw-mi');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shot}.png` });

    const seen = await page.evaluate(async (words) => {
      const store = await import('/src/save/index.ts' as string);
      const portage = (window as any).portage;
      // The smallest element that holds the words.
      const holders = [...document.querySelectorAll<HTMLElement>('body *')].filter((element) => element.innerText?.replace(/\s+/g, ' ').includes(words));
      const note = holders.find((element) => !holders.some((other) => other !== element && element.contains(other))) ?? null;
      const boxes = note ? (() => { const range = document.createRange(); range.selectNodeContents(note); return [...range.getClientRects()]; })() : [];
      const style = note ? getComputedStyle(note) : null;
      return {
        key: `${store.SAVE_KEY_PREFIX}0`,
        refusal: store.createSaveStore(window.localStorage).list()[0].refusal as string | null,
        said: note ? note.innerText.replace(/\s+/g, ' ').trim() : null,
        shown: style ? style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.5 : false,
        fontSize: style ? Number.parseFloat(style.fontSize) : 0,
        lines: boxes.map((box) => ({ left: box.left, right: box.right, top: box.top, bottom: box.bottom })),
        // Nothing lies over the words: the middle of each line of them is the note itself (or what it holds).
        covered: boxes.filter((box) => { const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2); return !top || !(note!.contains(top) || top.contains(note!)); }).length,
        // The note cuts none of its own words off.
        cut: (() => {
          let box: HTMLElement | null = note;
          while (box && getComputedStyle(box).display.startsWith('inline')) box = box.parentElement;
          return box ? box.scrollWidth > box.clientWidth + 1 : true;
        })(),
        // The status line shares the bottom edge with Feedback.
        status: note ? note.closest('button')?.dataset.kettle : null,
        overlapsFeedback: boxes.some((box) => {
          const feedback = document.querySelector('[data-kettle="feedback"]')!.getBoundingClientRect();
          return box.left < feedback.right && box.right > feedback.left && box.top < feedback.bottom && box.bottom > feedback.top;
        }),
        window: { width: window.innerWidth, height: window.innerHeight },
        pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        scrolled: window.scrollX,
        menu: [...document.querySelectorAll<HTMLElement>('.iw-lobby-col .iw-mi')].map((line) => {
          const range = document.createRange();
          range.selectNodeContents(line);
          const rects = [...range.getClientRects()];
          return { words: line.innerText.replace(/\s+/g, ' ').trim(), left: Math.min(...rects.map((box) => box.left)), right: Math.max(...rects.map((box) => box.right)) };
        }),
        dressed: portage.session.backdropCanoe.dress !== null,
        kept: window.localStorage.getItem(`${store.SAVE_KEY_PREFIX}0`),
      };
    }, SHORT);
    console.log(`${width} wide: "${seen.said}" at ${seen.fontSize} px on ${seen.lines.length} lines, x ${Math.min(...seen.lines.map((line) => line.left)).toFixed(0)} to ${Math.max(...seen.lines.map((line) => line.right)).toFixed(0)} of ${seen.window.width}, `
      + `y ${Math.min(...seen.lines.map((line) => line.top)).toFixed(0)} to ${Math.max(...seen.lines.map((line) => line.bottom)).toFixed(0)} of ${seen.window.height}; page ${seen.pageWidth} wide; menu: ${seen.menu.map((line) => `${line.words} (${line.left.toFixed(0)} to ${line.right.toFixed(0)})`).join(' | ')}`);

    expect(seen.key, 'slot 1 is where this spec put the save').toBe('portage.save.0');
    expect(seen.refusal, 'the save is refused, and why').toBe(refusal);
    // At the foot of the menu the short reason can wrap on a narrow screen.
    expect(seen.status).toBe('status');
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
    expect(seen.said, 'the lobby says why, and what to do next').toBe(SHORT);
    expect(seen.lines.length).toBeLessThanOrEqual(width < 960 ? 2 : 1);
    expect(seen.shown).toBe(true);
    expect(seen.lines.length).toBeGreaterThan(0);
    // Nothing clipped: every line of the words is inside the window, uncovered, and the note cuts none off.
    for (const line of seen.lines) {
      expect(line.left, 'left edge').toBeGreaterThanOrEqual(0);
      expect(line.right, 'right edge').toBeLessThanOrEqual(seen.window.width);
      expect(line.top, 'top edge').toBeGreaterThanOrEqual(0);
      expect(line.bottom, 'bottom edge').toBeLessThanOrEqual(seen.window.height);
    }
    expect(seen.overlapsFeedback, 'the reason is clear of Feedback').toBe(false);
    expect(seen.covered, 'lines of the words with something over them').toBe(0);
    expect(seen.cut, 'the note cuts its own words').toBe(false);
    // Nothing scrolls sideways, and every line of the menu is inside the window too.
    expect(seen.pageWidth).toBeLessThanOrEqual(seen.window.width);
    expect(seen.scrolled).toBe(0);
    for (const line of seen.menu) {
      expect(line.left, `"${line.words}"`).toBeGreaterThanOrEqual(0);
      expect(line.right, `"${line.words}"`).toBeLessThanOrEqual(seen.window.width);
    }
    // The old journey is left where it is, and the scene behind the menu wears no canoe of it.
    expect(seen.kept).toBe(text);
    expect(seen.dressed).toBe(false);

    // The slot's own row, under New Game: the full sentence, whole, inside its sheet and the window.
    await page.locator('.iw-lobby-col .iw-mi', { hasText: /^\s*New Game/ }).click();
    await page.waitForSelector('.iw-save .iw-save-summary');
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${shot}-slots.png` });
    const row = await page.evaluate(() => {
      const summary = document.querySelector<HTMLElement>('.iw-save.iw-corrupt .iw-save-summary');
      if (!summary) return null;
      const range = document.createRange();
      range.selectNodeContents(summary);
      const boxes = [...range.getClientRects()];
      const sheet = summary.closest('.iw-panel')!.getBoundingClientRect();
      const style = getComputedStyle(summary);
      return {
        said: summary.innerText.replace(/\s+/g, ' ').trim(),
        rows: document.querySelectorAll('.iw-save').length,
        refused: document.querySelectorAll('.iw-save.iw-corrupt').length,
        buttons: [...summary.closest('.iw-save')!.querySelectorAll<HTMLElement>('button')].map((button) => button.innerText.replace(/\s+/g, ' ').trim()),
        shown: style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0.5,
        fontSize: Number.parseFloat(style.fontSize),
        // Cut: a box between the words and their sheet that clips, with a line of the words outside it.
        cut: (() => {
          for (let box = summary as HTMLElement | null; box && !box.classList.contains('iw-panel'); box = box.parentElement) {
            if (getComputedStyle(box).overflow === 'visible') continue;
            const edge = box.getBoundingClientRect();
            if (boxes.some((line) => line.left < edge.left - 1 || line.right > edge.right + 1 || line.top < edge.top - 1 || line.bottom > edge.bottom + 1)) return true;
          }
          return false;
        })(),
        lines: boxes.map((box) => ({ left: box.left, right: box.right, top: box.top, bottom: box.bottom })),
        covered: boxes.filter((box) => { const top = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2); return !top || !(summary.contains(top) || top.contains(summary)); }).length,
        sheet: { left: sheet.left, right: sheet.right, top: sheet.top, bottom: sheet.bottom },
        window: { width: window.innerWidth, height: window.innerHeight },
        pageWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
      };
    });
    expect(row, 'a refused slot has a row of its own').not.toBeNull();
    console.log(`${width} wide, the slot's row: "${row!.said}" at ${row!.fontSize} px on ${row!.lines.length} lines, x ${Math.min(...row!.lines.map((line) => line.left)).toFixed(0)} to ${Math.max(...row!.lines.map((line) => line.right)).toFixed(0)}, `
      + `y ${Math.min(...row!.lines.map((line) => line.top)).toFixed(0)} to ${Math.max(...row!.lines.map((line) => line.bottom)).toFixed(0)}; its sheet x ${row!.sheet.left.toFixed(0)} to ${row!.sheet.right.toFixed(0)}, y ${row!.sheet.top.toFixed(0)} to ${row!.sheet.bottom.toFixed(0)}; buttons ${row!.buttons.join(', ')}`);
    expect(row!.said).toBe(WORDS);
    expect(row!.rows).toBe(3);
    expect(row!.refused).toBe(1);
    expect(row!.buttons[0], 'a new game goes over an old map\'s save unasked, and asks before a broken one').toBe(first);
    expect(row!.shown).toBe(true);
    expect(row!.cut, 'the row cuts its own words').toBe(false);
    expect(row!.covered, 'lines of the row with something over them').toBe(0);
    expect(row!.lines.length).toBeGreaterThan(0);
    for (const line of row!.lines) {
      expect(line.left, 'left edge, on the sheet').toBeGreaterThanOrEqual(row!.sheet.left);
      expect(line.right, 'right edge, on the sheet').toBeLessThanOrEqual(row!.sheet.right);
      expect(line.top, 'top edge, on the sheet').toBeGreaterThanOrEqual(Math.max(0, row!.sheet.top));
      expect(line.bottom, 'bottom edge, on the sheet').toBeLessThanOrEqual(Math.min(row!.window.height, row!.sheet.bottom));
      expect(line.right, 'in the window').toBeLessThanOrEqual(row!.window.width);
    }
    expect(row!.pageWidth).toBeLessThanOrEqual(row!.window.width);
    expect(problems).toEqual([]);
    await context.close();
  });
}
