/** The moving cloud banks, mist and far shore must meet across atan's -π/+π boundary.
 * Read the actual dome before paper grain, water, trees or a silhouetted paddler can cover the join. */
import { expect, test } from '@playwright/test';
import type { InkWashWorldView } from '../../game/src/look/world-view.ts';

const BASE = process.env.PORTAGE_URL ?? 'http://localhost:5221';
type SkyView = {
  probe(): { drawingWidth: number };
  sky: { mesh: NonNullable<InkWashWorldView['sky']>['mesh'] & { material: { uniforms: Record<string, { value: number }> } } };
  camera: InkWashWorldView['camera'];
  renderer: NonNullable<InkWashWorldView['renderer']>;
};

test.use({
  viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1,
  launchOptions: { args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] },
});

test('the sky wraps through north as the clouds drift', async ({ page }) => {
  await page.goto(`${BASE}/?shot=play&hold=1&rung=0&seed=3`);
  await page.waitForFunction(() => {
    const view = (window as unknown as { portage?: { worldView?: SkyView } }).portage?.worldView;
    return view?.sky?.mesh && view.probe().drawingWidth > 0 && !document.getElementById('loading');
  });
  const readings = await page.evaluate(() => {
    const { sky, camera, renderer } = (window as unknown as { portage: { worldView: SkyView } }).portage.worldView;
    const eye = camera.clone();
    eye.position.copy(sky.mesh.position);
    eye.rotation.set(.345, 0, 0, 'YXZ');  // look down -z, from the waterline to above the cloud bank
    eye.far = 3000;
    eye.fov = 42;
    eye.aspect = .08; // sample very near the join, with an ordinary vertical field of view
    eye.updateProjectionMatrix();
    const gl = renderer.getContext();
    const height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(6 * height * 4);
    const { uPass, uTime, uOvercast, uDark, uStorm, uVeil } = sky.mesh.material.uniforms;
    const changing = [uPass, uTime, uOvercast, uDark, uStorm, uVeil];
    const saved = changing.map(u => u.value);
    const target = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(null);
      uPass.value = uDark.value = uStorm.value = uVeil.value = 0;
      return [0, 31, 108, 187, 258, 960].map((time, index) => {
        uTime.value = time;
        uOvercast.value = index % 2 ? .3 : 0;
        renderer.clear();
        renderer.render(sky.mesh, eye);
        gl.readPixels(Math.floor(gl.drawingBufferWidth / 2) - 3, 0, 6, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const differences = [0, 0, 0, 0, 0];
        let low = 255, high = 0;
        for (let row = 0; row < height; row++) {
          low = Math.min(low, pixels[row * 24]);
          high = Math.max(high, pixels[row * 24]);
          for (let column = 0; column < 5; column++) {
            const start = (row * 6 + column) * 4;
            for (let i = start; i < start + 3; i++) differences[column] += Math.abs(pixels[i + 4] - pixels[i]) / (3 * height);
          }
        }
        const [a, b, join, c, d] = differences;
        return { time, contrast: high - low, join, beside: (a + b + c + d) / 4, error: gl.getError() };
      });
    } finally {
      changing.forEach((u, i) => { u.value = saved[i]; });
      renderer.setRenderTarget(target);
    }
  });
  for (const { time, contrast, join, beside, error } of readings) {
    expect(error).toBe(0);
    expect(contrast, 'a lit sky with several layers').toBeGreaterThan(20);
    expect(join, `clouds after ${time} seconds, adjacent columns average ${beside}`).toBeLessThan(Math.max(.75, beside * 4));
  }
});
