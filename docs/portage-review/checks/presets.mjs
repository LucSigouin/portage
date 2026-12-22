import { browser, R, load, pageFor, shot } from './base.mjs';
import os from 'node:os';
import fs from 'node:fs';
const p = await pageFor(2560, 1440);
await load(p, '?shot=play&hold=1');
const results = [];
for (let name of ['high', 'medium', 'medium', 'high', 'high', 'medium']) {
  let info = await p.evaluate(async (n) => {
    const { session: s, worldView: v, loop } = portage;
    s.updateSettings({
      ...s.settings,
      graphics: {
        ...s.settings.graphics,
        qualityPreset: n,
        waterDetail: n,
        renderScale: 1,
        shadows: n === 'high' ? 'high' : 'low',
      },
    });
    await new Promise((r) => setTimeout(r, 1400));
    const probe = v.probe(),
      c = probe.quality;
    if (
      !s.frozen ||
      !loop.running ||
      probe.rung !== 0 ||
      probe.drawingWidth !== 2560 ||
      s.settings.graphics.qualityPreset !== n ||
      c.ink !== (n === 'high' ? 2 : 1.5)
    )
      throw Error(
        JSON.stringify([s.frozen, probe.rung, probe.drawingWidth, s.settings.graphics, c]),
      );
    let t = performance.now(),
      f = v.frameCount;
    await new Promise((r) => setTimeout(r, 4250));
    const elapsed = performance.now() - t,
      frames = v.frameCount - f;
    if (!(frames > 2)) throw Error('no frames');
    return {
      n,
      elapsed,
      frames,
      fps: (1000 * frames) / elapsed,
      ms: elapsed / frames,
      quality: c,
      hero: probe.hero.pixelsPerCanvasPixel,
      stats: v.renderStats(),
      position: s.game.canoe.position,
      chip: v.rendererName,
    };
  }, name);
  console.log(os.loadavg(), info);
  results.push(info);
}
fs.writeFileSync(R + '/presets.json', JSON.stringify(results, null, 2));
for (const n of ['medium', 'high']) {
  await p.evaluate((n) => {
    const { session: s } = portage;
    s.updateSettings({
      ...s.settings,
      graphics: {
        ...s.settings.graphics,
        qualityPreset: n,
        waterDetail: n,
        renderScale: 1,
        shadows: n === 'high' ? 'high' : 'low',
      },
    });
  }, n);
  await shot(p, n, 1200);
}
await browser.close();
