// Refresh transparent thumbnails from the game on the local Vite server.
import { chromium } from '../e2e/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const beta = process.argv[2] === '--beta';
const out = new URL('../game/src/viewer/library/' + (beta ? 'beta-thumbs/' : 'thumbs/'), import.meta.url);
const server = beta ? await (await import('../game/node_modules/vite/dist/node/index.js')).createServer({
  root: new URL('../game/', import.meta.url).pathname, mode: 'beta',
  server: { host: '127.0.0.1', port: 5223, strictPort: true, open: false },
}) : undefined;
await server?.listen();
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.goto(beta ? 'http://127.0.0.1:5223/viewer.html' : 'http://127.0.0.1:5220/viewer.html');
  const ids = await page.evaluate(async () => {
    const { Stage } = await import('/src/viewer/stage.ts');
    const { models, initialView } = await import('/src/viewer/library/models.ts');
    const stage = new Stage();
    stage.resize(560, 450, 1);
    window.preview = id => {
      const subject = models.find(m => m.id === id).build({});
      stage.setSubject(subject);
      const view = initialView(id, subject, stage.aspect);
      const frame = stage.capture({view, light:'day', background:'checker', grid:false});
      stage.setSubject(null);
      subject.dispose();
      // The box includes invisible supports on a few models. Trim to the ink.
      const { width:w, height:h } = frame;
      const { data } = frame.getContext('2d').getImageData(0,0,w,h);
      let l=w, r=0, t=h, b=0;
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        if(data[(y*w+x)*4+3]<48) continue;
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      }
      if(r<=l||b<=t) throw Error('Blank preview ' + id);
      const crop=document.createElement('canvas');
      crop.width=r-l+7;crop.height=b-t+7;
      crop.getContext('2d').drawImage(frame,3-l,3-t);
      return crop.toDataURL('image/webp', .92).split(',')[1];
    };
    return models.map(m=>m.id);
  });
  const requested = process.argv.slice(beta ? 3 : 2);
  const finished = new Map();
  for (const id of requested.length ? requested : ids) {
    if (!ids.includes(id)) throw Error('Unknown asset ' + id);
    const encoded = await page.evaluate(id=>window.preview(id), id);
    finished.set(id, Buffer.from(encoded, 'base64'));
    console.log(id);
  }
  // Writing a new file can trigger a Vite page reload, so finish all captures first.
  for (const [id, bytes] of finished) writeFileSync(new URL(id.replace('/','-') + '.webp', out), bytes);
} finally {
  await browser.close();
  await server?.close();
}
