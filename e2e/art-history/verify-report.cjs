const { webkit } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const folder = path.resolve(process.argv[2]);
const file = path.join(folder, 'report.html');
const html = fs.readFileSync(file, 'utf8');
const passBook = JSON.parse(fs.readFileSync(path.join(folder, 'passes.passes.json'), 'utf8'));
const data = JSON.parse(html.split('<script type="application/json" id="data">')[1].split('</script>')[0]);
assert(Buffer.byteLength(html) < 20 * 1024 * 1024);
assert.equal(data.entries.length, passBook.tour.length);
const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'item-pairs.json'), 'utf8'));
for (const e of data.captures) {
  const source = manifest.pairs[e.item];
  assert.equal(source.id, data.catalog[e.shot].id);
  for (const [i, frame] of source.frames.entries()) {
    assert.equal(i ? e.tag : e.from, frame.tag);
    const preview = fs.readFileSync(
      path.join(folder, 'mobile', frame.width + '-' + frame.quality, frame.hash + '.webp'),
      'base64',
    );
    assert.equal(data.pics[e.pair[i]] === preview, true, 'Wrong endpoint for ' + e.item);
  }
}
const hashes = new Set();
for (const [n, [i, k]] of passBook.tour.entries()) {
  const shot = passBook.shots[i],
    e = data.entries[n];
  assert.equal(shot.id, data.catalog[e.shot].id);
  const tags = data.catalog[e.shot].tags;
  assert.equal(tags[tags.indexOf(e.tag) - 1], e.from);
  for (const [p, f] of shot.frames.slice(k - 1, k + 1).entries()) {
    assert.equal(f.tag, p ? e.tag : e.from);
    const src = fs.readFileSync(
      path.join(folder, 'mobile', f.width > 400 ? '380-59' : f.width + '-' + f.quality, f.hash + '.webp'),
      'base64',
    );
    assert.equal(src === data.pics[e.pair[p]], true, 'Mismatched preview at ' + f.tag);
    if (p) hashes.add(src);
  }
}
assert.equal(hashes.size, data.entries.length);
console.log(hashes.size, 'distinct matched comparisons');
(async () => {
  const browser = await webkit.launch();
  try {
    for (const mobile of [true, false]) {
      const page = await browser.newPage({
        viewport: mobile ? { width: 390, height: 844 } : { width: 1240, height: 830 },
        isMobile: mobile,
        hasTouch: mobile,
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('requestfailed', (req) => {
        if (!req.failure()?.errorText?.includes('cancelled')) errors.push(req.url().slice(0, 120));
      });
      page.setDefaultTimeout(4500);
      if (mobile) {
        await page.setContent(
          '<meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0;border:0}iframe{width:100vw;height:100vh}</style><iframe sandbox="allow-scripts"></iframe>',
        );
        await page.evaluate((h) => (document.querySelector('iframe').srcdoc = h), html);
      } else await page.goto(pathToFileURL(file).href);
      const f = page.frames().at(-1);
      await f.waitForSelector('#gallery .wipe');
      const decode = () =>
        f.evaluate(async () => {
          await Promise.all([before.decode(), after.decode()]);
          if (
            !$('#problem').hidden ||
            before.src === after.src ||
            Math.abs(before.naturalWidth / before.naturalHeight - after.naturalWidth / after.naturalHeight) > 0.018
          )
            throw Error('Bad pair ' + list[index].tag);
        });
      const checks = await f.evaluate(async () => {
        if (library.some((rows) => rows.some((row) => !row.list.length))) throw Error('Empty section');
        const checkRows = (rows, field) => {
          const combined = rows.flatMap((row) => row.list);
          if (combined.length !== entries.length || new Set(combined).size !== entries.length)
            throw Error('Missing or duplicate ' + field);
        };
        const cards = [...document.querySelectorAll('#gallery .study')];
        if (cards.length !== byItem.length || new Set(cards.map((c) => c.dataset.item)).size !== byItem.length)
          throw Error('Item gallery missing entries');
        for (const card of cards) {
          const e = byItem.find((r) => r.name === card.dataset.item).summary;
          const shot = catalog[e.shot];
          const imgs = [...card.querySelectorAll('img')];
          for (const [i, img] of imgs.entries()) {
            img.loading = 'eager';
            await img.decode();
            if (
              img.src !==
              (local ? new URL(shot.id + '-' + shot.tags[i] + '.jpg', location.href).href : embedded(e.pair[i]))
            )
              throw Error('Incorrect gallery image for ' + e.item);
          }
          if (
            e.round !== latest ||
            imgs.length !== 2 ||
            imgs[0].src === imgs[1].src ||
            Math.abs(imgs[0].naturalWidth / imgs[0].naturalHeight - imgs[1].naturalWidth / imgs[1].naturalHeight) >
              0.018
          )
            throw Error('Invalid gallery pair for ' + e.item);
          const slider = card.querySelector('input');
          for (const value of [0, 100, 50]) {
            slider.value = value;
            slider.dispatchEvent(new Event('input'));
            if (card.querySelector('.wipe').style.getPropertyValue('--split') !== value + '%')
              throw Error('Slider stuck');
          }
        }
        checkRows(byItem, 'item');
        checkRows(byRound, 'round');
        for (const { list } of byItem)
          for (const n of group(list, 'round')) {
            const a = list.filter((e) => e.round === n),
              b = byRound.find((row) => row.name === 'Round ' + n).list.filter((e) => e.item === a[0].item);
            if (a.length !== b.length || a.some((e, i) => e !== b[i])) throw Error('Round and item disagree');
          }
        if (!local)
          for (let i = 0; i < pics.length; i += 32) {
            await Promise.all(
              pics.slice(i, i + 32).map(async (src) => {
                const img = new Image();
                img.src = 'data:image/webp;base64,' + src;
                await img.decode();
              }),
            );
          }
        return [byItem.length, byRound.length, atlas.length, byBook.length, pics.length];
      });
      console.log(mobile ? 'Sandbox' : 'Desktop', checks);
      const open = async (tab) => {
        if (mobile) await f.click('#browse');
        await f.locator('nav button').nth(tab).click();
      };
      const choose = async (text) => f.locator('#results button').filter({ hasText: text }).first().click();
      const track = f.locator('#gallery input').first();
      const box = await track.boundingBox();
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.5, { steps: 8 });
      await page.mouse.up();
      assert(+(await track.inputValue()) > 72, 'Drag did not move the slider');
      await f.locator('#gallery button').first().click();
      await decode();
      assert.equal(await f.textContent('#current'), 'Round ' + data.captures[0].round);
      await f.click('#returnGrid');
      await open(0);
      await f.fill('#search', 'mooSe');
      await choose('Moose');
      await f.waitForSelector('article:not([hidden]) h1');
      await decode();
      assert.equal(await f.textContent('article h1'), 'Moose');
      await f.selectOption('#scope', '33');
      await decode();
      assert.equal(await f.evaluate(() => list.every((e) => e.item === 'Moose' && e.round === 33)), true);
      await f.click('#earlier');
      await decode();
      await f.click('#later');
      await f.click('#next');
      await decode();
      await f.click('#expand');
      await f.click('#zoom');
      await f.click('#back');
      await decode();
      await f.click('#expand');
      await open(1);
      await choose('Round 40');
      await f.selectOption('#scope', 'Drying rack');
      await decode();
      assert.equal(await f.evaluate(() => list.length), 6);
      await f.click('.choice button:first-child');
      assert.equal(await f.getAttribute('#picture', 'aria-valuenow'), '100');
      await f.click('.choice button:nth-child(2)');
      await f.focus('#picture');
      await page.keyboard.press('ArrowRight');
      assert.equal(await f.getAttribute('#picture', 'aria-valuenow'), '55');
      await open(2);
      await choose('First Fire');
      await decode();
      await open(3);
      await choose('Portage signs');
      await decode();
      if (!mobile) {
        await f.selectOption('#angle', { index: 1 });
        await decode();
        if (await f.isVisible('#baseline')) {
          await f.selectOption('#baseline', { index: 1 });
          await decode();
        }
      }
      await f.click('#home');
      await f.waitForSelector('#gallery .study');
      for (const [width, height] of [
        [320, 568],
        [375, 667],
        [390, 844],
        [430, 932],
        [344, 165],
        [789, 385],
        [812, 375],
        [1024, 768],
        [1280, 840],
      ]) {
        await page.setViewportSize({ width, height });
        const diff = await f.evaluate(() =>
          Math.max(
            ...[document.documentElement, $('main'), $('#gallery')].map((el) => el.scrollWidth - el.clientWidth),
          ),
        );
        assert(diff < 3, 'Overflow at ' + width + ': ' + diff);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
