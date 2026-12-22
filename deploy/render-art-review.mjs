// Run against the local Vite server. Pass one or more library IDs to regenerate a subset.
import { chromium } from '../e2e/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = new URL('../game/src/viewer/review/plates/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  page.on('pageerror',console.error);
  await page.goto('http://127.0.0.1:5220/viewer.html');
  const ids = await page.evaluate(async () => {
    const { ids,render } = await import('/src/viewer/review/render.ts');
    window.render=render;
    return ids;
  });
  const requested = process.argv.slice(2);
  const finished = new Map();
  for (const id of requested.length ? requested : ids) {
    if (!ids.includes(id)) throw Error('Unknown asset ' + id);
    for (const spin of process.env.STILLS ? [false] : [false,true]) {
      const plates = await page.evaluate(([id,spin])=>window.render(id,spin), [id,spin]);
      for(const [name,data] of Object.entries(plates)) finished.set(name, Buffer.from(data,'base64'));
    }
    console.log(id);
  }
  for (const [id, bytes] of finished) writeFileSync(new URL(id + '.webp', out), bytes);
} finally {
  await browser.close();
}
