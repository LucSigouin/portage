import { browser, R, base, pageFor, shot, load } from './base.mjs';
import fs from 'node:fs';
for (let variant of ['base', 'trim']) {
  const page = await pageFor(1440, 900);
  if (variant === 'trim')
    await page.route('**/loading/first-light.js', async (r) => {
      const res = await r.fetch();
      const src = await res.text();
      if (
        !src.includes('  const poster = new Image()') ||
        !src.includes('  if (Number(card.dataset.progress) >= 72)')
      )
        throw Error('Loader changed. Recheck preload location.');
      const body =
        src.slice(0, src.indexOf('  const poster = new Image()')) +
        src.slice(src.indexOf('  if (Number(card.dataset.progress) >= 72)'));
      await r.fulfill({
        response: res,
        body,
        headers: { 'content-type': 'application/javascript' },
      });
    });
  await load(page);
  await shot(page, 'startup-' + variant, 1000);
  const costs = await page.evaluate(() => {
    const list = performance
      .getEntriesByType('resource')
      .map((e) => [e.name.split('/').pop(), e.encodedBodySize, e.decodedBodySize]);
    return {
      list,
      total: list.reduce((n, e) => n + e[1], 0),
      raw: list.reduce((n, e) => n + e[2], 0),
      screen: portage.session.screen,
    };
  });
  console.log(variant, JSON.stringify(costs));
  fs.writeFileSync(R + '/' + variant + '.json', JSON.stringify(costs));
  await page.close();
}
await browser.close();
