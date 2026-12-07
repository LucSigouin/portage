// Check the bench leaves this browser's storage alone: a bench session that saves its settings writes no key.
//   node e2e/bench-storage.mjs   (exit 0 when localStorage is empty after the session)
import { openBench, openBrowser, runVerb, startServer } from './benchlib.mjs';

const server = await startServer(null, { quiet: true });
const { browser, page } = await openBrowser();
let keys = null;
try {
  await openBench(page, server.base);
  await runVerb(page, 'quest', ['the_bellkeeper', 3]);
  await runVerb(page, 'resume');
  await runVerb(page, 'step', [30]);
  await page.evaluate(() => { const session = window.portage.session; session.updateSettings({ ...session.settings }); });
  await page.waitForTimeout(1000);
  keys = await page.evaluate(() => Object.keys(localStorage));
  console.log('localStorage keys after a bench session:', JSON.stringify(keys));
} finally {
  await browser.close();
  server.stop();
}
process.exit(keys && keys.length === 0 ? 0 : 1);
