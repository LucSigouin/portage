import { browser, R, pageFor, base } from './base.mjs';
import fs from 'node:fs';
import os from 'node:os';
for (let width of process.argv.length > 2
  ? process.argv.slice(2).map(Number)
  : [1920, 2560, 3840]) {
  const page = await pageFor(width, (width * 9) / 16);
  try {
    console.log('LOAD', os.loadavg(), os.cpus().length, width);
    await page.goto(base + '?perf=1');
    await page.waitForFunction(() => window.portagePerf?.done, null, { timeout: 95000 });
    let result = await page.evaluate(() => window.portagePerf);
    console.log(result.text, '\n', os.loadavg());
    fs.writeFileSync(R + '/perf-' + width + '.json', JSON.stringify(result, null, 2));
  } finally {
    await page.close();
  }
}
await browser.close();
