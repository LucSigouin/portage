const pw = require('playwright');
const fs = require('fs');
const assert = require('node:assert');
(async () => {
  const b = await pw.webkit.launch();
  try {
    for (const file of process.argv.slice(2)) {
      const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const err = [];
      p.on('pageerror', (e) => err.push(e));
      const source = fs.readFileSync(file + '.html', 'utf8');
      assert(Buffer.byteLength(source) < 20971520);
      await p.setContent(
        '<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts"></iframe>',
      );
      await p.evaluate((h) => (document.querySelector('iframe').srcdoc = h), source);
      const app = p.frames()[1];
      await app.waitForSelector('#after');
      const decode = () => app.evaluate(() => Promise.all([...document.images].map((img) => img.decode())));
      await decode();
      await p.screenshot({ path: file + '-phone.png' });
      await app.evaluate(async () => {
        const strip = document.querySelector('#strip');
        const all = document.querySelector('#all');
        if (!strip.classList.contains('grid')) all.click();
        if (!strip.classList.contains('grid')) throw Error('Missing grid');
        const imgs = [...strip.querySelectorAll('img')].map((i) => i.src);
        if (new Set(imgs).size !== imgs.length) throw Error('Duplicate frame');
        const ten = document.querySelector('#ten');
        if (imgs.length > 10) {
          if (ten.getAttribute('aria-pressed') !== 'true') throw Error('Expected recent passes');
          const visible = () => [...strip.children].filter((b) => !b.hidden).map((b) => b.firstChild.src);
          if (!visible().every((src, i) => src === imgs[imgs.length - 10 + i]) || visible().length !== 10)
            throw Error('Last 10 mismatch');
          all.click();
          if (visible().length !== imgs.length) throw Error('Missing full history');
          ten.click();
          for (let i = 0; i < 10; i++) {
            if (document.querySelector('#after').src !== imgs.at(-1 - i)) throw Error('Wrong recent frame');
            document.querySelector('#back').click();
          }
          if (visible().length !== 10 || !visible().includes(imgs.at(-11))) throw Error('Previous ten missing');
          const ranges = document.querySelector('#ranges');
          const found = new Set();
          for (const option of ranges.options) {
            ranges.value = option.value;
            ranges.dispatchEvent(new Event('change'));
            const group = visible();
            if (group.length !== 10 || group.some((src, i) => src !== imgs[Number(option.value) + i]))
              throw Error('Wrong group of ten');
            if (document.querySelector('#after').src !== group[0]) throw Error('Wrong first render');
            group.forEach(src => found.add(src));
          }
          if (found.size !== imgs.length) throw Error('Pass unreachable from counter');
          ten.click();
          if (visible().at(-1) !== imgs.at(-1)) throw Error('Missing latest pass');
        }
        document.querySelector('#back').click();
        if (document.querySelector('#after').src !== imgs.at(-2)) throw Error('back');
        document.querySelector('#ahead').click();
        if (document.querySelector('#after').src !== imgs.at(-1)) throw Error('ahead');
        all.click();
      });
      for (const [width, height] of [
        [822, 524],
        [613, 524],
        [613, 325],
        [488, 325],
        [488, 225],
        [420, 300],
        [404, 325],
        [375, 250],
        [340, 225],
        [326, 207],
        [304, 190],
        [285, 185],
        [344, 165],
        [326, 147],
        [285, 150],
        [844, 390],
        [390, 844],
      ]) {
        await p.setViewportSize({ width, height });
        await app.evaluate(() => {
          const strip = document.querySelector('#strip');
          if (strip.children.length < 10) return;
          if (!strip.classList.contains('grid')) document.querySelector('#all').click();
          if (strip.children.length > 10 && !strip.classList.contains('recent')) document.querySelector('#ten').click();
          const visible = [...strip.children].filter((b) => !b.hidden);
          if (visible.length !== 10 || visible.some((b) => {
            const box = b.getBoundingClientRect();
            return !box.width || box.left < 0 || box.right > innerWidth || box.bottom > innerHeight;
          }))
            throw Error('Recent passes outside the viewport at ' + innerWidth);
        });
      }
      // Check every featured stop against its own earlier angle. A
      // different view may have been the previous stop on the timeline.
      await app.evaluate(() => {
        const select = document.querySelector('#pick');
        const active = document.querySelector('#strip');
        const group = [...select.children].find(el => el.label === 'Passes by subject');
        if (!group) return;
        const check = (pairs) => {
          if (active.children.length !== pairs.length) throw Error('Study length mismatch');
          const sources = new Set();
          for (let n = 0; n < pairs.length; n++) {
            active.children[n].click();
            const [i,k] = pairs[n];
            const { frames } = shots[i];
            const after = document.querySelector('#after').src;
            if (!k || document.querySelector('#before').src !== frames[k-1].src || after !== frames[k].src)
              throw Error('Mismatched pass at ' + frames[k].tag);
            if (sources.has(after)) throw Error('Duplicate pass at ' + frames[k].tag);
            sources.add(after);
          }
        };
        check(allSteps);
        for (const [i, option] of [...group.children].entries()) {
          select.value = option.value;
          select.dispatchEvent(new Event('change'));
          check(series[i].steps.map(n => allSteps[n]));
        }
      });
      const count = await app.evaluate(async () => {
        const el = document.querySelector('#pick');
        let n = 0;
        for (let i = 0; i < el.options.length; i++) {
          el.selectedIndex = i;
          el.dispatchEvent(new Event('change'));
          await Promise.all([...document.images].map((img) => img.decode()));
          const strip = document.querySelector('#strip');
          const matched = document.querySelector('#base').value === 'auto';
          let previous = strip.lastChild;
          for (const child of strip.children) {
            child.click();
            const l = document.querySelector('#before'),
              r = document.querySelector('#after');
            await Promise.all([l.decode(), r.decode()]);
            const aspect = (image) => image.naturalWidth / image.naturalHeight;
            if (Math.abs(aspect(l) - aspect(r)) > .015) throw Error('Mismatched framing at ' + r.alt);
            if (getComputedStyle(r).objectFit !== 'contain') throw Error('Image would stretch');
            if (l.src === r.src || r.src !== child.firstChild.src) throw Error('wrong image');
            if (matched && l.src !== previous.firstChild.src) throw Error('Previous comparison is from the wrong pass');
            previous = child;
            n++;
          }
          const base = document.querySelector('#base');
          base.selectedIndex = 1;
          base.dispatchEvent(new Event('change'));
          if (document.querySelector('#before').src !== document.querySelector('#strip').children[1].firstChild.src)
            throw Error('wrong pin');
        }
        return n;
      });
      const original = await app.locator('#after').getAttribute('src');
      await app.click('#expand');
      await app.click('#detail');
      const zoomed = () => app.waitForFunction(() => document.querySelector('figure').style.getPropertyValue('--zoom') === '2.5');
      await zoomed();
      await app.evaluate(() => {
        const a = document.querySelector('#before'), b = document.querySelector('#after');
        const left = a.getBoundingClientRect(), right = b.getBoundingClientRect();
        if (left.width !== right.width || left.x !== right.x || left.y !== right.y ||
            left.width < 2.49 * a.parentElement.clientWidth || getComputedStyle(a.parentElement).clipPath === 'none')
          throw Error('Detail framing mismatch');
      });
      await app.click('#prior');
      await zoomed();
      assert(await app.locator('dialog[open] figure').isVisible());
      assert.notEqual(await app.locator('#after').getAttribute('src'), original);
      await app.click('#later');
      assert.equal(await app.locator('#after').getAttribute('src'), original);
      await app.click('#close');
      await app.waitForSelector('main figure');
      assert.equal(await app.locator('#detail').getAttribute('aria-pressed'), 'false');
      for (const v of [0, 100, 46]) await app.click('[data-x="' + v + '"]');
      for (const [width, height] of [
        [375, 812],
        [320, 568],
        [844, 390],
        [1280, 838],
      ]) {
        await p.setViewportSize({ width, height });
        assert(await app.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      assert.deepEqual(err, []);
      console.log(file, 'WebKit sandbox passed', count, 'images across 20 sizes');
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
