// Local staging folder or live beta. No feedback submissions or crew sessions.
import {chromium} from '../e2e/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {extname,join} from 'node:path';
const [dir, mode = 'local'] = process.argv.slice(2);
const live = mode === 'live';
const origin = live ? 'https://portage.sigouin.net' : 'https://portage.test';
const policy = readFileSync(join(dir,'_headers'),'utf8').match(/Content-Security-Policy: (.+)/)[1];
const types = {'.js':'text/javascript','.html':'text/html','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.jpg':'image/jpeg','.vtt':'text/vtt','.mp3':'audio/mpeg','.webm':'video/webm','.mp4':'video/mp4'};
const browser = await chromium.launch({args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const errors = [];
try {
  const context = await browser.newContext({viewport:{width:1360,height:860}});
  if (!live) await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const relative = url.pathname === '/' ? 'index.html' : url.pathname === '/art-comparisons' ? 'art-comparisons.html' : url.pathname.slice(1);
    const path = join(dir,relative);
    if (!existsSync(path)) return route.fulfill({status:404});
    return route.fulfill({body:readFileSync(path),headers:{'content-type':types[extname(path)] || 'application/octet-stream','content-security-policy':policy,'x-content-type-options':'nosniff'}});
  });
  const p = await context.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type()==='error') errors.push(m.text().slice(0,180)); });
  p.on('response', r => { if (r.status()>=400) errors.push(r.url()+' '+r.status()); });
  p.setDefaultTimeout(live ? 100000 : 35000);
  const go = async path => {
    const response = await p.goto(origin+path,{waitUntil:'domcontentloaded'});
    assert.equal(response.status(),200);
    assert.equal(response.headers()['content-security-policy'],policy);
  };
  await go('/art-comparisons');
  const section = p.locator('section');
  assert.equal(await section.count(),118);
  assert.equal(await p.locator('.art').count(),236);
  assert.equal(await p.locator('.model').count(),55);
  assert.equal(await p.locator('#chapters option').count(),10);
  await p.waitForSelector('nav [aria-current=true]');
  await p.evaluate(()=>document.fonts.ready);
  assert.equal(await p.evaluate(()=>document.fonts.check('18px "IM Fell English"') && document.fonts.check('18px Kalam')),true);
  const result = await p.evaluate(async () => {
    const all = [...document.querySelectorAll('section')];
    const fails = [];
    for (const s of all) {
      const click = selector => s.querySelector(selector).click();
      click('[data-display=wipe]');
      const input = s.querySelector('input');
      input.value = 33;
      input.dispatchEvent(new Event('input'));
      if (s.style.getPropertyValue('--split') !== '33%') fails.push(s.id);
      click('[data-display=solo]'); click('[data-action=plus]');
      if (s.dataset.mode!=='solo' || s.querySelector('output').textContent!=='125%') fails.push(s.id);
      click('[data-action=reset]'); click('[data-display=pair]');
      if (s.dataset.mode!=='pair' || input.value!=='50') fails.push(s.id);
    }
    // Bounded batches to avoid decoding a whole book of turn sheets at once.
    for (let i=0;i<all.length;i+=4) {
      await Promise.all(all.slice(i,i+4).map(async s => {
        for (const img of s.querySelectorAll('img')) {
          img.loading='eager';
          await img.decode();
          if (!img.naturalWidth) fails.push(s.id);
        }
        const left=s.querySelector('[data-action=left]');
        if (!left) return;
        left.click();
        const canvases=[...s.querySelectorAll('canvas')];
        const limit=Date.now()+60000;
        while (canvases.some(c=>c.hidden) && Date.now()<limit) await new Promise(resolve=>setTimeout(resolve,25));
        if (!canvases.every(c=>!c.hidden && c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,j)=>j%4===3&&v>80))) fails.push(s.id);
        s.querySelector('[data-action=right]').click();
      }));
    }
    return {unique:new Set(all.map(s=>s.id)).size, fails};
  });
  assert.deepEqual(result,{unique:118,fails:[]});
  for (const width of [320,390,768,1360]) {
    await p.setViewportSize({width,height:850});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    if (width===390) {
      await p.selectOption('#picker','map/island:the_beacon');
      await p.waitForFunction(()=>Math.abs(document.getElementById('map/island:the_beacon').getBoundingClientRect().top-document.querySelector('header').offsetHeight)<4);
    }
  }
  console.log(mode,'118 pairs, 55 turntables, controls and mobile navigation passed');
  await go('/#changelog');
  await p.waitForSelector('.iw-changelog a[href="/art-comparisons"]');
  assert.equal(await p.locator('.iw-changelog details').count(),16);
  assert.equal(await p.locator('.iw-release-version').first().innerText(),'1.0.931');
  await go('/?at=quest1');
  await p.waitForFunction(()=>window.portage?.session?.game && window.portage.worldView.probe().drawingWidth>0);
  await p.waitForTimeout(1400);
  const position=()=>p.evaluate(()=>{const {x,z}=window.portage.session.game.canoe.position;return [x,z];});
  const start=await position();
  await p.keyboard.down('w');await p.waitForTimeout(3000);await p.keyboard.up('w');
  const end=await position();
  const moved=Math.hypot(end[0]-start[0],end[1]-start[1]);
  assert(moved>1);
  console.log('16 releases, site link, canoe moved',moved.toFixed(2),'m');
  if (!live && process.env.PORTAGE_SHOTS) {
    for (const shot of ['place&id=home_knoll','upgraded']) {
      await go('/?shot='+shot);
      await p.waitForFunction(()=>window.portage?.worldView.probe().drawingWidth>0);
      await p.waitForTimeout(1500);
      await p.screenshot({path:join(process.env.PORTAGE_SHOTS,shot.split('&')[0]+'.jpg')});
    }
  }
  assert.deepEqual(errors,[]);
} finally {console.log('Browser errors', errors.slice(0,6));await browser.close();}
