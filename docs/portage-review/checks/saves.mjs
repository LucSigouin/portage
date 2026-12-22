import { browser, R, pageFor, load, shot, start, skip } from './base.mjs';
const status = async (p) =>
  p.evaluate(() => {
    let s = portage.session;
    return {
      screen: s.screen,
      slot: s.slot,
      phase: s.shore?.phase,
      water: s.game?.canoe.waterLevel,
      keys: typeof window.blocked === 'undefined' ? Object.keys(localStorage) : [],
      refused: s.saveRefused,
      body: document.body.innerText.slice(-340),
      actions: [...document.querySelectorAll('button')]
        .map((n) => n.textContent.trim().slice(0, 30))
        .slice(-12),
    };
  });
for (const fault of ['quota', 'blocked', 'ok']) {
  let p = await pageFor(1366, 768);
  try {
    if (fault === 'blocked')
      await p.addInitScript(() => {
        window.blocked = true;
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Storage blocked', 'SecurityError');
          },
        });
      });
    await load(p);
    await start(p);
    if (fault === 'ok') {
      await p.waitForFunction(() => document.querySelector('.fl-print').readyState > 1);
      await p.locator('.fl-seek').evaluate((s) => {
        s.value = '15';
        s.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await p
        .locator('.fl-caption')
        .getByText(/died last winter/)
        .waitFor();
      await shot(p, 'winter', 120);
    }
    await skip(p);
    await p.keyboard.press('f');
    await p.locator('.iw-put-in[data-phase="ready"]').waitFor();
    await p.keyboard.press('r');
    await p.locator('.iw-put-in[data-phase="sight"]').waitFor();
    if (fault === 'quota')
      await p.evaluate(() => {
        let real = Storage.prototype.setItem;
        window.rejects = 0;
        Storage.prototype.setItem = function (k, v) {
          if (k.startsWith('portage.save.')) {
            window.rejects++;
            throw new DOMException('Write refused', 'QuotaExceededError');
          }
          return real.call(this, k, v);
        };
      });
    console.log(fault, 'before', await status(p));
    await p.keyboard.press('Escape');
    await p.getByRole('button', { name: /Save and quit to the lobby/ }).click();
    await shot(p, 'confirm-' + fault, 100);
    await p.getByRole('button', { name: 'Save and quit', exact: true }).click();
    await shot(p, 'quit-' + fault, 600);
    console.log(fault, 'after', await status(p), await p.evaluate(() => window.rejects));
    await load(p);
    console.log(fault, 'reload', await status(p));
    if (
      await p
        .getByRole('button', { name: 'Continue', exact: true })
        .isEnabled({ timeout: 2000 })
        .catch(() => false)
    ) {
      await p.getByRole('button', { name: 'Continue', exact: true }).click();
      await p.waitForTimeout(900);
      console.log(fault, 'loaded', await status(p));
    }
    await shot(p, 'reload-' + fault);
  } catch (e) {
    process.exitCode = 1;
    console.log(fault, String(e).slice(0, 650), await status(p).catch(() => null));
  }
  await p.close();
}
await browser.close();
