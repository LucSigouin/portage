/**
 * An old island save in the browser's storage, in a real browser, headless (review of stage 3, fix 7).
 *
 * The lake country refuses a save of the island world (`save/index.ts`, `LOAD_FAILURE_WORDS`). The lobby must say so
 * in the save's own words, at a phone's width and at a desktop's, with nothing clipped and nothing scrolling sideways;
 * it must leave the old save where it is, and draw no canoe from it.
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
const SAVE = process.env.PORTAGE_OLDSAVE_BREAK ? null : ISLAND;
const WORDS = 'The map is new. Your old journey cannot follow.';

test.use({ launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] } });
test.setTimeout(120_000);

/* eslint-disable @typescript-eslint/no-explicit-any */

for (const [width, height] of [[390, 844], [1280, 720]] as const) {
  test(`an old island save in storage: the lobby says the map is new, whole and unclipped, ${width} wide`, async ({ browser }) => {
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
    await page.screenshot({ path: `${SHOTS}-${width}.png` });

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
        // The torn edge of the lobby's page comes no further left than 81% of the page's width (as `lobby.spec.ts` and `interface.spec.ts` hold it).
        pageEdge: Number.parseFloat(getComputedStyle(document.querySelector('.iw-lobby')!, '::before').width) * 0.81,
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
    }, WORDS);
    console.log(`${width} wide: "${seen.said}" at ${seen.fontSize} px on ${seen.lines.length} lines, x ${Math.min(...seen.lines.map((line) => line.left)).toFixed(0)} to ${Math.max(...seen.lines.map((line) => line.right)).toFixed(0)} of ${seen.window.width}, `
      + `y ${Math.min(...seen.lines.map((line) => line.top)).toFixed(0)} to ${Math.max(...seen.lines.map((line) => line.bottom)).toFixed(0)} of ${seen.window.height}; page ${seen.pageWidth} wide, its torn edge at ${seen.pageEdge.toFixed(0)}; menu: ${seen.menu.map((line) => `${line.words} (${line.left.toFixed(0)} to ${line.right.toFixed(0)})`).join(' | ')}`);

    expect(seen.key, 'slot 1 is where this spec put the save').toBe('portage.save.0');
    expect(seen.refusal, 'the save is refused as one of another world').not.toBeNull();
    // The words, whole, and what to do next.
    expect(seen.said, 'the lobby says why').toContain(WORDS);
    expect(seen.said).toContain('Start a new game.');
    expect(seen.shown).toBe(true);
    expect(seen.lines.length).toBeGreaterThan(0);
    // Nothing clipped: every line of the words is inside the window, uncovered, and the note cuts none off.
    for (const line of seen.lines) {
      expect(line.left, 'left edge').toBeGreaterThanOrEqual(0);
      expect(line.right, 'right edge').toBeLessThanOrEqual(seen.window.width);
      expect(line.top, 'top edge').toBeGreaterThanOrEqual(0);
      expect(line.bottom, 'bottom edge').toBeLessThanOrEqual(seen.window.height);
    }
    // The words stay on the lobby's paper page, as every other line of the menu must (`lobby.spec.ts`): past its
    // torn edge they lie on the painting, where the hand-written grey is lost on the water.
    for (const line of seen.lines) expect.soft(line.right, `the words end at ${line.right.toFixed(0)}, the page's torn edge is at ${seen.pageEdge.toFixed(0)}`).toBeLessThanOrEqual(seen.pageEdge);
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
    expect(seen.kept).toBe(ISLAND);
    expect(seen.dressed).toBe(false);
    expect(problems).toEqual([]);
    await context.close();
  });
}
