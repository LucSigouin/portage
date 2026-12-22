/*
 * Runs independently of the game bundle so a broken import has a way back.
 * The scene can be dropped at any time. Neither its paint nor its
 * animation is required to start playing. See src/loading.ts for boot milestones.
 */
(() => {
  'use strict';
  const card = document.getElementById('loading');
  if (!card) return;

  const lifeCycle = new AbortController();
  const { signal } = lifeCycle;
  const notice = card.querySelector('.retry span');
  const report = (message) => {
    notice.textContent = message;
    card.dataset.error = '';
  };
  let alarm;
  function step() {
    clearTimeout(alarm);
    if (card.dataset.step === 'ready') {
      lifeCycle.abort();
    } else if (card.dataset.step === 'failed') {
      report('Portage couldn’t start.');
    } else {
      delete card.dataset.error;
      alarm = setTimeout(() => report('Portage is still loading. You can wait or try again.'), 20000);
    }
  }
  function failed() {
    card.dataset.step = 'failed';
    step();
  }
  function milestone(value) {
    if (signal.aborted || value <= Number(card.dataset.progress) || card.dataset.step === 'failed') return;
    card.dataset.progress = String(value);
    card.querySelector('[role="progressbar"]').setAttribute('aria-valuenow', String(value));
    card.style.setProperty('--progress', String(value / 100));
    step();
  }
  card.addEventListener('portage-boot', step, { signal });
  window.addEventListener(
    'error',
    (event) => {
      if (event instanceof ErrorEvent || (event.target instanceof HTMLScriptElement && event.target.type === 'module')) failed();
    },
    { capture: true, signal },
  );
  window.addEventListener('unhandledrejection', failed, { signal });
  // The game module can fail before this independent script runs. A successful
  // bundle enters boot() synchronously, before the document's load event.
  window.addEventListener(
    'load',
    () => {
      if (!card.dataset.step) failed();
    },
    { once: true, signal },
  );
  card.dataset.controller = '';
  step();

  // Staged shots and performance runs skip the drawing.
  const query = new URLSearchParams(location.search);
  if (['shot', 'at', 'bot', 'bench', 'perf'].some((key) => query.has(key))) return;

  if (Number(card.dataset.progress) >= 72) return;
  milestone(12); // The loading controller can now handle a stalled or failed bundle.

  // A static wash and the working progress bar remain if canvas drawing is unavailable.
  try {
    drawKettleLake();
  } catch {
    card.querySelectorAll('canvas').forEach((canvas) => canvas.remove());
  }

  function drawKettleLake() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const current = card.querySelector('#loading-current');
    const currents = current.getContext('2d');
    /*
     * Kettle Lake, 27 August. Ink & Wash opening illustration.
     * All marks are drawn here. The trees, shores and light share a fixed seed.
     * The canoe seal and the colour references come from Portage's B2 art.
     */
    const screen = card.querySelector('#loading-lake');
    const ctx = screen.getContext('2d');
    const { sin, cos, PI, pow, min, max, abs, floor, sqrt } = Math;
    const clamp = (x, low = 0, high = 1) => max(low, min(x, high));
    const ease = (x) => {
      x = clamp(x);
      return x * x * (3 - 2 * x);
    };
    const mix = (a, b, t) => a * (1 - t) + b * t;
    const paper = '#f3ebd9',
      chalk = '#fff6dd',
      ink = '#282e34',
      umber = '#624430',
      deep = '#213943';
    let c, W, H, scale, horizon, sunX, sunY, k, seed, art, field, pencil, banks, washMap, wash, artMask, border;
    let rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    const r = (a = 0, b = 1) => a + (b - a) * rng();
    const pick = (a) => a[floor(r(0, a.length))];
    function hash(x, z = 0) {
      let a = Math.imul(x, 1597334677) ^ Math.imul(z, 3812015801);
      a = Math.imul(a ^ (a >>> 16), 0x7feb352d);
      a = Math.imul(a ^ (a >>> 15), 0x846ca68b);
      return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
    }
    function noise(x, y = 0) {
      const a = floor(x),
        b = floor(y),
        u = ease(x - a),
        v = ease(y - b);
      return mix(mix(hash(a, b), hash(a + 1, b), u), mix(hash(a, b + 1), hash(a + 1, b + 1), u), v);
    }
    function rough(x, n) {
      return (
        (noise(x / 229, n) - 0.5) * 1.08 +
        (noise(x / 103, n + 1) - 0.5) * 0.55 +
        (noise(x / 34, n + 2) - 0.5) * 0.29 +
        (noise(x / 13, n + 3) - 0.5) * 0.12 +
        (noise(x / 4, n + 4) - 0.5) * 0.05
      );
    }
    function tint(hex, n) {
      const z = parseInt(hex.slice(1), 16);
      return 'rgb(' + clamp((z >> 16) + n, 0, 255) + ',' + clamp(((z >> 8) & 255) + n, 0, 255) + ',' + clamp((z & 255) + n, 0, 255) + ')';
    }
    function layer(width = screen.width, height = screen.height) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    }
    function use(target) {
      c = target.getContext('2d');
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      return c;
    }
    function pen(points, fill, stroke, width = 1, alpha = 1) {
      let path;
      if (typeof points === 'string') path = new Path2D(points);
      else if (points instanceof Path2D) path = points;
      else {
        path = new Path2D();
        path.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        if (fill) path.closePath();
      }
      let opacity = c.globalAlpha;
      c.globalAlpha *= alpha;
      if (fill) {
        c.fillStyle = fill;
        c.fill(path);
      }
      if (stroke) {
        c.lineWidth = width;
        c.strokeStyle = stroke;
        c.stroke(path);
      }
      c.globalAlpha = opacity;
      return path;
    }
    function line(points, stroke = ink, width = 1, alpha = 1) {
      return pen(points, null, stroke, width, alpha);
    }
    function box(x, y, w, h, color, alpha = 1) {
      const old = c.globalAlpha;
      c.globalAlpha *= alpha;
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
      c.globalAlpha = old;
    }
    function oval(x, y, rx, ry, fill, stroke = null, width = 1, rotation = 0, alpha = 1) {
      const path = new Path2D();
      path.ellipse(x, y, rx, ry, rotation, 0, 2 * PI);
      return pen(path, fill, stroke, width, alpha);
    }
    function dab(x, y, w, h, color, alpha = 0.2, angle = 0) {
      const points = [],
        cs = cos(angle),
        sn = sin(angle);
      for (let q = 0; q < 18; q++) {
        const a = (q * PI) / 9,
          lx = w * cos(a) * r(0.92, 1.12),
          ly = h * sin(a) * r(0.74, 1.25);
        points.push(x + lx * cs - ly * sn, y + ly * cs + lx * sn);
      }
      pen(points, color, null, 1, alpha);
    }
    function gradient(g, stops) {
      for (const [at, color] of stops) g.addColorStop(at, color);
      return g;
    }
    const vertical = (a, b, stops) => gradient(c.createLinearGradient(0, a, 0, b), stops);
    const radial = (x, y, s, stops) => gradient(c.createRadialGradient(x, y, 0, x, y, s), stops);
    function sky() {
      box(
        0,
        0,
        W,
        H,
        vertical(0, horizon, [
          [0, '#87a9b9'],
          [0.26, '#b7cace'],
          [0.58, '#eddebd'],
          [0.92, '#ffd384'],
          [1, '#f2d59c'],
        ]),
      );
      box(
        0,
        0,
        W,
        horizon + 3,
        radial(W * 0.485, horizon * 0.47, Math.max(W * 0.45, 500), [
          [0, '#fff1d8'],
          [0.39, '#f9edd8e0'],
          [0.76, '#eeeadb4a'],
          [1, '#e3dec700'],
        ]),
      );
      for (let i = 0; i < 135; i++) {
        const x = r(-80, W + 80),
          y = r(-30, horizon * 0.61),
          w = r(28, 260),
          h = r(8, 72);
        dab(x, y, w, h, pick(['#dfdcc1', '#d7ded2', '#e3dfcb', '#ffecd6', '#537c97']), 0.045, r(-0.2, 0.2));
      }
      const cloud = (x, y, w, h, col, opacity = 1) => {
        c.save();
        c.translate(x, y);
        c.scale(w, h);
        c.globalAlpha *= opacity;
        for (let n = 0; n < 3; n++) {
          let edges = [-1, 0.2];
          for (let i = -1; i <= 1; i += 0.05) {
            const ht = 1 - i * i;
            const profile = (noise(i * 6, y) - 0.5) * 0.5 + (noise(i * 22, y) - 0.5) * 0.19 + 0.7;
            edges.push(i, 0.2 - ht * profile + r(-0.07, 0.07));
          }
          for (let i = 1; i >= -1; i -= 0.09) edges.push(i, 0.28 + (1 - i * i) * r(0, 0.22));
          pen(edges, col, null, 1, 0.26);
          c.scale(1.02, 0.94);
          c.translate(0.014, 0.062);
        }
        for (let i = 0; i < 16; i++) {
          let xx = r(-0.88, 0.89);
          dab(xx, 0.33 + r(-0.11, 0.2), r(0.05, 0.58), r(0.008, 0.07), '#fff4d8', r(0.2, 0.5));
        }
        c.restore();
      };
      cloud(W * 0.2, 93, W * 0.24, 64, '#f7e8d0', 0.75);
      cloud(W * 0.91, 138, W * 0.31, 77, '#faf0d7', 0.79);
      cloud(W * 0.9, 190, W * 0.22, 29, '#f5e7cc', 0.64);
      cloud(W * 0.085, 248, W * 0.27, 54, '#fbefd6', 0.92);
      cloud(W * 0.18, horizon * 0.654, W * 0.21, 36, '#d89d74', 0.37);
      cloud(W * 0.85, horizon * 0.57, W * 0.25, 54, '#eaa97e', 0.31);
      cloud(W * 0.425, sunY - 25, W * 0.168, 16, '#ffdb9b', 0.64);
      box(
        0,
        0,
        W,
        horizon + 8,
        radial(sunX, sunY, min(370, W * 0.265), [
          [0, '#ffedab'],
          [0.19, '#ffc870d8'],
          [0.47, '#ffbc64ac'],
          [1, '#ffbb4b00'],
        ]),
      );
      const size = min(48, W * 0.049);
      for (let j = 0; j < 5; j++) dab(sunX, sunY, size * 1.16, size * 1.12, '#fff9d1', 0.05);
      oval(sunX, sunY, size, size * 0.99, '#fffde0', '#fffbe7', 1.7);
      for (let i = 0; i < 13; i++) {
        let x = sunX + r(-130, 170),
          y = sunY + r(17, 49);
        dab(x, y, r(18, 123), r(0.5, 2.9), pick(['#fffbe8', '#ffd39b', '#f2ae7e']), 0.38, -0.01);
      }
    }
    function ridge(points, base, tone, seedBase, depth, trees, shade) {
      const track = (x) => base + points(x / W) + depth * rough(x, seedBase);
      const shape = [-5, horizon + 5];
      for (let x = -6; x <= W + 7; x += 3) shape.push(x, track(x));
      shape.push(W + 7, horizon + 8);
      const path = pen(shape, tone, shade, 1.15, 0.93);
      c.save();
      c.clip(path);
      for (let x = -10; x < W; x += r(2, 18)) {
        let y = track(x) + r(0, 48);
        dab(x, y, r(3, 19), r(20, 87), pick(['#3f5c70', '#f7f0d8']), r(0.025, 0.083), 0.47);
      }
      c.restore();
      if (!trees) return;
      for (let x = -10; x < W; x += r(trees * 0.075, trees * 0.36)) {
        const y = track(x) + 4,
          h = r(trees * 0.31, trees);
        const s = r(0.1, 0.22) * h;
        pen(
          [
            x - s,
            y,
            x - s * 0.45,
            y - h * 0.33,
            x - s * 0.66,
            y - h * 0.32,
            x - s * 0.31,
            y - h * 0.59,
            x - s * 0.48,
            y - h * 0.58,
            x,
            y - h,
            x + s * 0.33,
            y - h * 0.63,
            x + s * 0.21,
            y - h * 0.64,
            x + s * 0.72,
            y - h * 0.24,
            x + s * 0.42,
            y - h * 0.3,
            x + s,
            y,
          ],
          tint(tone, r(-7, 8)),
          null,
          1,
          0.64,
        );
      }
    }
    function farShore() {
      const f = (x) => pow(abs(x - 0.472) * 1.97, 1.19);
      const low = (x) => -f(x) * min(105, W * 0.085);
      ridge((x) => low(x) - 23 * abs(sin(x * 13.9)) * (0.55 + f(x)), horizon - 100, '#baa898', 17, 35, 0, '#aa8f77');
      ridge((x) => low(x) * 0.76 - 33 * pow(cos(x * 12 + 2.6), 2), horizon - 62, '#8293a0', 22, 31, 9, '#768797');
      box(
        0,
        horizon - 170,
        W,
        180,
        vertical(horizon - 170, horizon, [
          [0, '#eed9c000'],
          [1, '#f9dbafe0'],
        ]),
      );
      ridge((x) => low(x) * 0.745 - 16 * sin(x * 23 - 1), horizon - 47, '#698795', 41, 31, 20, '#627b84');
      box(
        0,
        horizon - 160,
        W,
        165,
        vertical(horizon - 160, horizon, [
          [0, '#ead9c000'],
          [0.73, '#ffebcd6b'],
          [1, '#f4d9accc'],
        ]),
      );
      ridge((x) => low(x) * 0.49 - 4 * sin(x * 24), horizon - 8, '#51747a', 63, 14, 37, '#405b64');
      box(
        0,
        horizon - 110,
        W,
        114,
        vertical(horizon - 110, horizon, [
          [0, '#e5ddbe00'],
          [0.78, '#ebd8b73c'],
          [1, '#fff2d983'],
        ]),
      );
      box(
        0,
        horizon - 193,
        W,
        195,
        radial(sunX, sunY, min(242, W * 0.214), [
          [0, '#fff8b952'],
          [0.53, '#ffce7677'],
          [1, '#ffd08800'],
        ]),
      );
    }
    function fir(x, y, h, shadow, light, width = 1, detailed = false) {
      c.save();
      const dir = x < W * 0.5 ? 1 : -1;
      c.translate(x, y);
      c.scale(h / 100, h / 100);
      const lean = r(-5, 5);
      const stroke = detailed ? '#23363a' : null;
      const xat = (v) => lean * v + sin(v * 3) * 0.65;
      pen([-1.8, 0, -0.9, -36, lean, -102, 1.9, -18, 2, 0], detailed ? '#604c3b' : shadow, stroke, 0.43);
      const levels = detailed ? 11 : 8;
      for (let j = 0; j < levels; j++) {
        const normal = j / (levels - 1),
          yy = 20 + normal * 75,
          xx = xat(yy / 100);
        let side = (0.87 - 0.66 * normal) * width * 17 * r(0.83, 1.16);
        for (let s of [-1, 1]) {
          const size = side * r(0.76, 1.17),
            slant = r(0.37, 0.77) * size + 3;
          const a = [
            xx - s,
            -yy - 9,
            xx + s * size * 0.43,
            -yy - 4,
            xx + s * size * 0.73,
            -yy + slant * 0.57,
            xx + s * size,
            -yy + slant,
            xx + s * size * 0.63,
            -yy + slant * 0.77,
            xx + s * size * 0.7,
            -yy + slant * 1.11,
            xx + s * size * 0.32,
            -yy + slant * 0.81,
            xx + s * size * 0.28,
            -yy + slant * 1.04,
            xx - s,
            -yy + slant * 0.54,
          ];
          const tone = dir === s ? light : shadow;
          pen(a, tint(tone, r(-8, 9)), stroke, 0.31);
          if (!detailed) continue;
          pen([a[0], a[1], a[2], a[3], a[6], a[7], a[4] * 0.46 + xx * 0.54, a[3] + 5], tint(tone, 13), null, 1, 0.68);
          line([xx, -yy + 3, xx + s * size * 0.69, -yy + slant * 0.59], ink, 0.3, 0.76);
          if (s === dir) line([a[0], a[1], a[2], a[3], a[4], a[5]], '#f4d897', 0.3, 0.49);
        }
      }
      c.restore();
    }
    function arms(left, x, y, extent, trees, shadow, light, slope) {
      const d = left ? -1 : 1;
      let points = [x, y];
      for (let z = 0; z <= extent + 10; z += 4) {
        const m = z / extent;
        points.push(x + z * d, y - 17 * sqrt(m) - slope * m + rough(z, 34 + (left ? 4 : 0)) * 13);
      }
      points.push(x + (extent + 15) * d, y + 1);
      pen(points, shadow, deep, 0.9);
      for (let i = 0; i < trees * 2; i++) {
        let p = r(0.022, 1),
          s = sqrt(p),
          xx = x + d * extent * p,
          ww = r(8, 22);
        const height = (p * slope + 9 * s + r(18, 52) * s) * min(1, W / 1100);
        pen(
          [
            xx - ww,
            y - 10,
            xx - ww * 0.4,
            y - height * 0.68,
            xx - ww * 0.45,
            y - height * 0.73,
            xx,
            y - height,
            xx + ww * 0.35,
            y - height * 0.71,
            xx + ww * 0.26,
            y - height * 0.77,
            xx + ww,
            y - 10,
          ],
          tint(shadow, r(-5, 11)),
          null,
          0.7,
          0.64,
        );
      }
      for (let i = 0; i < trees; i++) {
        const p = r(0.016, 1);
        const a = x + d * p * extent,
          hill = p * slope + 11 * sqrt(p),
          h = (r(35, 117) + p * 59) * pow(p, 0.27) * min(1, W / 1160);
        fir(a, y - hill + 7, h, shadow, light, r(0.79, 1.48));
      }
      for (let j = 0; j < 80; j++) {
        const p = r(0.03, 1),
          xx = x + d * p * extent,
          yy = y - r(1, 11) - p * slope * 0.65;
        dab(xx, yy, r(4, 28), r(1, 5), pick(['#739488', '#d9b876', '#f2d69d']), r(0.08, 0.32));
      }
      line([x + d * extent, y + 1, x + d * extent * 0.29, y + 2, x, y], chalk, 1.2, 0.71);
    }
    function distantPeninsulas() {
      arms(false, W * 0.584, horizon + 14, W * 0.42, 91, '#405f67', '#668075', 36);
      arms(true, W * 0.373, horizon + 32, W * 0.39, 75, '#344e59', '#52706c', 39);
      const fog = vertical(horizon - 47, horizon + 40, [
        [0, '#fbefcc00'],
        [0.63, '#e1e6d84f'],
        [1, '#d8e4d55c'],
      ]);
      box(0, horizon - 47, W, 87, fog);
    }
    function lake() {
      const top = horizon;
      box(
        0,
        top,
        W,
        H - top,
        vertical(top, H, [
          [0, '#d3d8c6'],
          [0.14, '#9db9b9'],
          [0.42, '#658c9e'],
          [0.81, '#3e647a'],
          [1, '#2c4f66'],
        ]),
      );
      /* The sky colour comes through in horizontal wet brush marks. */
      for (let j = 0; j < 920; j++) {
        const z = r(),
          x = r(-40, W + 30),
          y = top + z * (H - top);
        const long = r(20, 134) * (0.31 + z * 1.18),
          tall = r(2, 19) * (0.14 + z);
        dab(x, y, long, tall, pick(['#254256', '#617985', '#a8b8b1', '#f3ead1', '#dae4ce']), r(0.029, 0.098), r(-0.095, 0.056));
      }
      box(
        0,
        top,
        W,
        H - top,
        radial(sunX, top, 395, [
          [0, '#ffe7a8ae'],
          [0.4, '#ffda931f'],
          [1, '#fff0be00'],
        ]),
      );
      for (let i = 0; i < 930; i++) {
        const z = r() ** 1.68,
          x = sunX + (r() + r() + r() - 1.5) * (101 + z * 208),
          y = top + z * (H - top);
        const color = pick(['#ffdc91', '#fdeebe', '#ffd97f', '#fff5cd', '#fffce8']);
        dab(x, y, r(4, 64) * (0.46 + z * 0.64), r(0.6, 2.4) * (1 + z), color, r(0.21, 0.92) * pow(1 - z, 0.73), r(-0.055, 0.055));
      }
    }
    function reflected(target, y, bottom, opacity) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      const base = Math.round(y * scale),
        end = Math.round(bottom * scale);
      for (let py = base; py < end; ) {
        const t = (py - base) / (end - base);
        const dy = (py - base) / scale;
        const bw = max(1, Math.round(r(1.9, 6.2) * (0.6 + t * 1.6) * scale));
        const offset = (r(-4.1, 4.1) * (1 + 2 * t) + sin(dy * 0.146) * (3 + 14 * t) + sin(dy * 0.54) * 3.5) * scale;
        const sourceY = base - (dy * 1.19 + sin(dy * 0.18) * 2.7) * scale;
        c.globalAlpha = opacity * mix(0.88, 0.31, t) * r(0.92, 1);
        c.drawImage(target, 0, Math.max(0, sourceY - bw), target.width, bw, Math.round(offset), py, target.width, bw);
        py += bw;
      }
      c.restore();
    }
    /* A bedrock ledge, split along the grain. */
    function stone(x, y, w, h, col = '#a18d78', detail = 1) {
      c.save();
      c.translate(x, y);
      const a = [
        -0.52 * w,
        -0.12 * h,
        -0.43 * w,
        -0.75 * h,
        -0.21 * w,
        -h,
        0.205 * w,
        -0.94 * h,
        0.434 * w,
        -0.68 * h,
        0.55 * w,
        -0.21 * h,
        0.41 * w,
        0,
        -0.38 * w,
        0,
      ];
      const path = pen(a, col, ink, detail);
      pen([a[0], a[1], a[2], a[3], a[6] + w * 0.07, a[7] * 0.92, a[8], a[9], 0.08 * w, -0.46 * h, -0.32 * w, -0.61 * h], tint(col, 20));
      pen([a[2], a[3], a[4], a[5], a[6], a[7], 0.33 * w, -0.78 * h, -0.32 * w, -0.62 * h], tint(col, 40));
      pen([0.08 * w, -0.46 * h, a[8], a[9], a[10], a[11], a[12], a[13], -0.19 * w, -0.01 * h], tint(col, -37));
      c.save();
      c.clip(path);
      for (let i = 0; i < 6; i++) {
        const a = r(-0.48, 0.52) * w,
          b = r(-0.98, -0.05) * h,
          d = r(0.07, 0.26) * w;
        line([a, b, a + d * 0.45, b - 0.03 * h, a + d, b - 0.036 * h], r() < 0.66 ? ink : paper, 0.75 * detail, 0.53);
      }
      c.restore();
      line([a[2], a[3], a[4], a[5], a[6], a[7]], '#ffe0a0', 1.38 * detail, 0.67);
      c.restore();
    }
    /* An old white pine rising from a split in the rock. */
    function crown(x, y, w, h, luminous = false) {
      c.save();
      c.translate(x, y);
      const back = pick(['#193940', '#243f40', '#1c3739', '#24403b']);
      const avg = pick(['#315347', '#3c5a47', '#385349', '#2e5145']);
      const front = luminous ? pick(['#8c9661', '#80955b', '#86a063', '#769260']) : pick(['#607c53', '#537152', '#507250', '#657d51']);
      let shape = [-0.51 * w, h * 0.13];
      for (let j = 0; j <= 16; j++) {
        const a = j / 16,
          f = sin(a * PI) ** 0.65;
        shape.push(w * (a - 0.5), h * (0.12 - f * (0.7 + r(-0.15, 0.17)) - 0.14 * a));
      }
      for (let j = 13; j >= 0; j--) {
        const a = j / 13;
        shape.push(w * (a - 0.5), h * (0.04 + sin(a * PI) * r(0.2, 0.56) + r(-0.06, 0.11)));
      }
      pen(shape, back, '#1f3236', 1.15);
      for (let j = 0; j < 11; j++) {
        const a = r(0.068, 0.931),
          t = sin(a * PI),
          cx = w * (a - 0.5),
          ww = w * r(0.05, 0.17),
          cy = h * (r(-0.55, 0.2) * t - 0.04);
        const tone = pick([avg, avg, front, back]);
        pen(
          [
            cx - ww,
            cy + h * 0.115,
            cx - ww * 0.63,
            cy - h * 0.125,
            cx - ww * 0.52,
            cy - h * 0.082,
            cx,
            cy - h * r(0.14, 0.44),
            cx + ww * 0.1,
            cy - h * 0.18,
            cx + ww * 0.42,
            cy - h * 0.26,
            cx + ww * 0.55,
            cy - h * 0.11,
            cx + ww,
            cy + h * 0.03,
            cx + ww * 0.4,
            cy + h * 0.042,
            cx + ww * 0.18,
            cy + h * r(0.125, 0.26),
            cx - ww * 0.18,
            cy + h * 0.088,
            cx - ww * 0.55,
            cy + h * 0.19,
          ],
          tone,
          null,
          1,
          r(0.7, 1),
        );
      }
      for (let i = 0; i < 17; i++) {
        const a = r(0.06, 0.95),
          cx = w * (a - 0.5),
          cy = h * (0.03 - sin(a * PI) * r(0.25, 0.66));
        const j = r(1.9, 6.8);
        line([cx - j, cy + 1, cx - 1, cy - 1, cx + j * 0.35, cy - 3], r() < 0.48 ? front : '#223c36', r(0.8, 1.7), 0.85);
      }
      for (let i = 1; i < 7; i++) {
        const a = (i + r(-0.35, 0.35)) / 8,
          cy = h * (0.08 - sin(a * PI) * 0.67),
          cx = (a - 0.5) * w;
        const light = luminous ? '#eacb78' : '#a4a96a';
        line([cx, cy, cx + 6, cy - 3, cx + 12, cy - 1], light, 1.36, 0.65);
      }
      c.restore();
    }
    function pine(x, y, s) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      const bark = '#523c34';
      const trunk =
        'M-58 1 L-39 -8 Q-23 -26 -24 -61 L-32 -141 Q-40 -183 -40 -229 L-50 -277 Q-58 -317 -68 -341 L-82 -376 L-89 -410 L-110 -448 Q-121 -477 -140 -495 L-162 -534 L-177 -564 L-165 -552 Q-140 -508 -110 -486 L-98 -468 L-70 -426 L-54 -377 L-36 -344 L-22 -305 Q-14 -276 -18 -242 L-14 -190 L-5 -114 L7 -41 L21 -17 L48 -6 L58 2 L13 -4 L-21 5Z';
      pen(trunk, bark, ink, 2.2);
      pen(
        'M-50 -2 Q-24 -12 -21 -38 L-23 -88 -30 -147 -35 -203 -36 -231 -47 -272 -54 -311 -65 -337 -81 -376 -85 -404 -105 -446 -114 -468 -144 -499 -154 -524 -126 -492 -101 -465 -78 -411 -69 -376 -48 -335 -31 -291 -24 -235 -26 -222 -22 -174 -21 -153 -14 -103 -9 -71 -13 -47 -15 -33 -23 -13Z',
        '#91633e',
      );
      line(
        'M-22 -17 L-25 -35 -24 -75 -29 -113 M-33 -154 L-38 -197 -37 -228 -47 -274 M-52 -302 L-64 -341 -78 -373 M-84 -402 L-105 -443',
        '#ecb762',
        2.5,
        0.89,
      );
      for (let j = 0; j < 5; j++) {
        const xx = -20 + j * 5;
        line([xx, -8, xx + r(-3, 7), -57, xx - 12, -117, xx - 15, -160, xx - 23, -214], pick([ink, '#c48655']), r(0.72, 1.62), r(0.25, 0.6));
      }
      const limb = (coords, thickness, n = 0) => {
        const a = [],
          b = [];
        for (let i = 0; i < coords.length; i += 2) {
          const xx = coords[i],
            yy = coords[i + 1],
            t = thickness * (1 - i / (coords.length - 2)) * 0.5;
          a.push(xx - t * 0.4, yy - t);
          b.unshift(xx + t * 0.4, yy + t);
        }
        pen([...a, ...b], bark, ink, 1.4);
        line(a, '#cb9258', 0.93, 0.76);
        for (let i = 2; i < coords.length - 3; i += 2) {
          let xx = coords[i],
            yy = coords[i + 1],
            side = coords[i] - coords[i - 2] < 0 ? -1 : 1;
          const endX = xx + side * r(15, 56),
            endY = yy - r(17, 48);
          line([xx, yy, xx + side * 13, yy - 13, endX, endY], ink, 2.3);
          line([endX, endY, endX + side * 15, endY - 3], ink, 1.35);
          if (n) crown(endX, endY, r(52, 93), r(22, 42), side === -1);
        }
      };
      limb([-28, -140, 13, -191, 43, -202, 80, -245], 7);
      limb([-30, -183, -62, -228, -106, -246, -126, -275], 6);
      limb([-39, -247, -70, -263, -82, -284, -124, -286, -164, -309], 8);
      limb([-49, -316, -93, -346, -147, -354, -199, -372, -253, -373, -282, -402, -304, -414], 16, 1);
      limb([-30, -262, 12, -315, 62, -341, 93, -379, 139, -395], 13, 1);
      limb([-56, -352, -1, -400, 41, -417, 89, -465, 137, -480], 15, 1);
      limb([-77, -386, -140, -431, -163, -426, -222, -455, -266, -458, -301, -483, -345, -496], 15, 1);
      limb([-93, -453, -63, -479, -35, -489, -22, -506, 29, -523, 58, -551], 13, 1);
      limb([-129, -482, -198, -503, -219, -531, -272, -535, -306, -556], 10, 1);
      limb([-148, -521, -141, -551, -157, -589, -199, -617], 10, 1);
      limb([-166, -560, -192, -576, -240, -587, -262, -615], 9, 1);
      const sprays = [
        [-279, -404, 110, 39],
        [-189, -392, 110, 52],
        [-116, -365, 111, 46],
        [-303, -491, 123, 50],
        [-230, -472, 120, 52],
        [-111, -426, 98, 42],
        [39, -376, 151, 51],
        [108, -407, 126, 58],
        [21, -447, 175, 65],
        [111, -481, 151, 68],
        [-190, -518, 133, 61],
        [-84, -496, 114, 48],
        [5, -543, 152, 51],
        [-260, -556, 145, 50],
        [-183, -571, 128, 57],
        [-112, -563, 113, 51],
        [-242, -610, 145, 46],
        [-183, -617, 119, 51],
        [-83, -575, 106, 41],
        [-230, -632, 105, 37],
        [-184, -632, 118, 38],
      ];
      for (const [px, py, w, h] of sprays) crown(px, py, w, h, px < -120);
      for (let n = 0; n < 14; n++) {
        const xx = r(-29, 22),
          yy = r(-58, -9);
        line([xx, yy, xx + r(-16, 15), yy + 18, xx + r(-39, 45), yy + 26], ink, 1.5, 0.52);
      }
      c.restore();
    }
    function birch(x, y, s, lean) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      c.rotate(lean);
      function trunk(xx, yy, h, sgn, ww) {
        c.save();
        c.translate(xx, yy);
        c.scale((sgn * h) / 306, h / 306);
        const path = pen(
          [
            -ww,
            0,
            -ww * 0.67,
            -63,
            -ww * 0.79,
            -107,
            4,
            -165,
            17,
            -211,
            13,
            -258,
            11,
            -299,
            22,
            -264,
            24,
            -207,
            15,
            -177,
            5,
            -103,
            ww * 0.66,
            -5,
            ww * 2,
            1,
            ww * 0.7,
            3,
            0,
            0,
            -ww * 2,
            2,
          ],
          '#f5e3bc',
          ink,
          1.6,
        );
        c.save();
        c.clip(path);
        for (let i = 0; i < 30; i++) {
          const xy = r(-17, 25),
            y = r(-280, 0);
          line([xy - 3, y, xy + 7, y - 1, xy + 14, y - 4], ink, r(0.7, 3.1), r(0.45, 0.88));
        }
        c.restore();
        line([5, -50, 1, -95, 6, -137, 17, -187, 19, -210], ink, 2.3, 0.63);
        for (let j = 0; j < 11; j++) {
          const yy = r(-263, -103),
            xx = yy < -176 ? 18 : 2,
            side = j % 2 ? 1 : -1;
          const end = xx + side * r(36, 87),
            top = yy - r(27, 82);
          line([xx, yy, xx + side * 17, yy - 29, end, top], ink, j < 4 ? 3 : 1.65);
          line([end, top, end + side * r(5, 16), top - 29], ink, 1.15);
          leaves(end, top, r(22, 46), j % 3 === 0);
        }
        leaves(15, -289, 58, true);
        leaves(-31, -274, 45, true);
        leaves(37, -260, 41, true);
        c.restore();
      }
      function leaves(x, y, size, lit) {
        let col = lit ? '#d69a32' : '#aa672e';
        let shape = [];
        for (let j = 0; j < 21; j++) {
          let a = (j / 21) * PI * 2;
          shape.push(x + cos(a) * size * r(0.78, 1.15), y + sin(a) * size * r(0.74, 0.99));
        }
        pen(shape, col, ink, 0.82);
        for (let j = 0; j < 27; j++) {
          const angle = r() * PI * 2,
            mag = pow(r(), 0.52) * size,
            a = x + cos(angle) * mag,
            b = y + sin(angle) * mag * 0.79;
          let w = size * r(0.063, 0.37);
          const fill = b < y ? pick(['#edb940', '#e19d2a', '#d7902a', '#f6cb55', '#f5be44']) : pick(['#dc932e', '#bc7226', '#9a612d', '#cf7625']);
          pen(
            [
              a - w,
              b,
              a - w * 0.7,
              b - w * 0.5,
              a - w * 0.32,
              b - w,
              a + 0.3 * w,
              b - w * 0.86,
              a + w,
              b + 0.04 * w,
              a + w * 0.3,
              b + w * 0.4,
              a,
              b + w * 0.7,
            ],
            fill,
            j % 4 === 1 ? '#6f4d36' : null,
            0.58,
          );
        }
        for (let j = 0; j < 11; j++) {
          let cx = x + r(-size, size),
            cy = y + r(-size * 0.79, size * 0.65),
            d = r(1, 4);
          line([cx, cy, cx + d, cy - d], pick(['#fff4ac', '#683e23', '#e5bf54']), 1.6, 0.8);
        }
      }
      trunk(0, 0, 308, -1, 7.6);
      trunk(6, 0, 265, 1, 5.4);
      c.restore();
    }
    /* First Fire. Green patched tarp, pale binding, mug, lantern and the short pile of dry wood. */
    function camp(x, y, s) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      const stake = (x1, y1, x2, y2, w = 5) => {
        line([x1, y1, x2, y2], ink, w + 2);
        line([x1, y1, x2, y2], '#875434', w);
        line([x1 - 1.5, y1, x2 - 1.5, y2], '#ce9460', 1);
      };
      oval(100, 2, 126, 8, '#2838398a');
      pen('M7 0 L52 -24 222 -17 158 6 75 7Z', '#574b36', ink, 1.3);
      pen('M17 -96 L52 -26 221 -15 124 -83Z', '#243b35', ink, 1.4);
      pen('M12 -93 L27 -84 59 -19 50 -18Z', '#243331');
      for (let i = 0; i < 6; i++) stake(24 + i * 23, -87 - i, 64 + i * 25, -14, 2.2);
      for (let i = 0; i < 7; i++) {
        const xx = 39 + i * 14;
        line([xx, -17, xx + 31, -29, xx + 65, -27], '#5c7342', 4.95);
        line([xx, -18, xx + 31, -29, xx + 65, -27], '#849951', 1.1);
      }
      pen('M55 -9 Q70 -18 97 -16 L140 -13 131 -6 87 -3 62 -5Z', '#84432b', ink, 1.2);
      pen('M95 -11 L126 -17 142 -10 121 -6Z', '#b48458', ink, 0.9);
      line([71, -8, 110, -7, 138, -10], '#c28452', 1.2);
      stake(13, 4, 18, -108, 6.5);
      stake(135, 6, 138, -111, 6.6);
      stake(6, -92, 158, -92, 7);
      stake(212, -9, 219, -28, 3);
      line([0, -96, -42, 0], ink, 1.2);
      line([153, -94, 238, -2], ink, 1.2);
      line([-42, -2, -40, -8], ink, 3.6);
      line([236, 0, 236, -10], ink, 3.6);
      pen('M6 -102 Q60 -95 141 -99 Q180 -49 227 -12 L157 -2 Q142 -30 137 -75 Q98 -82 33 -84 L4 -84Z', '#678350', ink, 1.8);
      pen('M137 -91 L152 -93 226 -12 190 -8 158 -48Z', '#42654c', ink, 1.25);
      pen('M151 -93 L168 -76 225 -13 206 -11 172 -54Z', '#829659');
      pen('M140 -89 Q155 -45 182 -7 L163 -4 Q148 -53 140 -89Z', '#8e9e64');
      line([142, -95, 157, -61, 167, -38, 188, -7], '#354d3e', 1.3);
      line([149, -92, 177, -53, 215, -10], '#e5c38b', 1.08);
      pen('M159 -58 L175 -59 190 -37 175 -35Z', '#b99960', ink, 0.8);
      line([163, -56, 171, -56, 184, -39, 178, -38], '#f0d284', 1.5);
      pen('M3 -98 Q66 -91 142 -97 L153 -88 Q86 -83 46 -89 L10 -89Z', '#8ba368', ink, 1.25);
      line('M1 -99 Q84 -93 144 -100 L154 -89', '#efd090', 2.5);
      line('M5 -88 Q36 -87 60 -86 L147 -86', '#d9b875', 1.8);
      for (let xx of [13, 138]) {
        for (let i = 0; i < 3; i++) line([xx - 2, -89 + i * 2, xx + 7, -86 + i * 2], '#e8c481', 1.25);
      }
      for (let i = 0; i < 6; i++) {
        const px = 5 + (i < 3 ? i * 10 : i < 5 ? (i - 3) * 10 + 5 : 10),
          py = i < 3 ? -4 : i < 5 ? -13 : -22;
        pen([px, py - 5, px + 18, py - 10, px + 21, py - 3, px + 4, py + 4], '#6d3d25', ink, 1);
        oval(px, py, 5.3, 5.2, '#e5ad6c', ink, 1);
        oval(px + 0.2, py + 0.1, 2.8, 2.8, null, '#a5653b', 1);
      }
      pen('M46 -4 L47 -22 66 -22 67 -3Z', '#805430', ink, 1.2);
      oval(56, -22, 9.5, 3.1, '#d69953', ink, 1);
      pen('M51 -31 H59 V-23 H51Z', '#c44e2d', ink, 0.9);
      line('M59 -29 Q66 -30 63 -26 L59 -25', ink, 1);
      line('M51 -31 H59', paper, 1.2);
      line('M99 -84 V-70 Q94 -71 95 -63 M100 -71 Q104 -69 104 -63', ink, 1.3);
      pen('M95 -64 L103 -64 104 -52 94 -52Z', '#ffd77a', ink, 1.3);
      line([94, -64, 96, -67, 102, -67, 105, -64, 94, -64], ink, 2.1);
      line([94, -51, 105, -51], ink, 2.5);
      line([98, -62, 98, -54], '#fff7b8', 1.9);
      box(
        73,
        -85,
        56,
        58,
        radial(99, -58, 26, [
          [0, '#ffca6a75'],
          [1, '#ffca6a00'],
        ]),
      );
      /* Dad’s paddle. */
      c.save();
      c.translate(127, -5);
      c.rotate(0.29);
      line([0, 0, 0, -83], ink, 4);
      line([0, 0, 0, -83], '#ac663c', 2.2);
      line([-2, -82, 3, -82], ink, 3.1);
      pen('M0 -36 C6 -29 8 -18 6 -2 Q3 2 -4 0 C-9 -7 -4 -28 0 -36Z', '#bb7241', ink, 1.2);
      line([0, -32, 1, -4], '#ebbb76', 1.2);
      c.restore();
      c.restore();
    }
    function cedar(x, y, s) {
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      c.rotate(-0.062);
      oval(129, 3, 129, 5, '#102e3b88');
      pen('M1 -41 C76 -26 185 -27 261 -42 Q251 -7 223 0 C164 7 85 6 43 1 Q13 -4 1 -41Z', '#9c5739', ink, 2.25);
      pen('M6 -34 C69 -21 199 -22 256 -38 L246 -24 Q124 -1 16 -17Z', '#bf7747');
      pen('M15 -16 Q110 -2 244 -21 L231 -5 Q129 10 39 0Z', '#754433');
      pen('M4 -39 Q122 -31 263 -42 Q155 -5 4 -39Z', '#4d3b33', ink, 1.4);
      for (let i = 0; i < 14; i++) {
        const t = i / 14,
          xx = 10 + 239 * t;
        line([xx, -37 + sin(t * PI) * 2, xx + 5, -37 + sin(t * PI) * 14], '#d0a369', 2.2);
      }
      line('M6 -40 Q111 -29 258 -41', '#dec28e', 2.1);
      line('M1 -42 C69 -18 188 -14 262 -43', ink, 5.3);
      line('M1 -42 C69 -18 188 -14 262 -43', '#e0b574', 2.9);
      line('M4 -35 Q117 -4 258 -36 M13 -24 Q110 -1 248 -26 M24 -12 Q115 3 238 -14', ink, 0.92, 0.85);
      line('M14 -26 Q115 -5 245 -29 M30 -12 Q108 0 229 -15', '#ebaa65', 1.1, 0.76);
      for (let i = 0; i < 29; i++) {
        let xx = r(22, 237),
          yy = -25 + sin((xx / 260) * PI) * 14 + r(-3, 5);
        line([xx, yy, xx + r(1, 6), yy + r(-0.85, 0.85)], pick(['#d4aa74', '#51372d', '#ae7746']), r(0.85, 1.55), 0.83);
      }
      for (let xx of [37, 227]) {
        const sg = xx < 120 ? 1 : -1;
        for (let i = 0; i < 5; i++) line([xx + i * sg, -32, xx + i * sg + sg * 2, -25], '#e3c690', 1.15);
      }
      line('M56 -16 L80 -12 78 -8 114 -9 M159 -13 L180 -14 183 -10 201 -13', '#302e2d', 1.54);
      line('M60 -18 L81 -14 99 -12 M189 -10 L200 -14', '#dbb891', 1.05);
      line('M222 -37 L231 -32 235 -31', ink, 3.3);
      line('M65 -34 L69 -24 M173 -35 L177 -24', '#cfac71', 4);
      c.restore();
    }
    function shrub(x, y, w, h, col = '#486337') {
      for (let i = 0; i < 10; i++) {
        const xx = r(-1, 1),
          yy = r(0.1, 0.9);
        const hh = h * (1 - xx * xx) * yy;
        const px = x + xx * w * 0.55;
        line([x + xx * w * 0.25, y, px, y - hh], ink, 1.4, 0.68);
        for (let j = 0; j < 5; j++) {
          const a = px + r(-9, 10),
            b = y - hh + r(-7, 7);
          pen([a - 7, b + 4, a - 4, b - 3, a + 2, b - 5, a + 7, b - 2, a + 6, b + 2, a - 1, b + 3], tint(col, r(-23, 28)), ink, 0.58);
          line([a - 3, b, a + 3, b - 4], '#d4c16d', 0.9, 0.58);
        }
      }
    }
    function nearShore() {
      const ground = horizon + 109;
      const anchor = 0.872 * W;
      c.save();
      c.translate(anchor, ground);
      c.scale(k, k);
      const right = max(534, (W - anchor) / k + 100);
      const base = pen(
        [-440, 0, -416, -14, -355, -24, -332, -38, -248, -45, -184, -53, -88, -50, -19, -69, 28, -62, 136, -76, right, -82, right, 3, -434, 3],
        '#8b9760',
        ink,
        2.2,
      );
      c.save();
      c.clip(base);
      for (let j = 0; j < 82; j++) {
        dab(r(-441, right), r(-64, 10), r(12, 75), r(1.5, 7), pick(['#2e4c38', '#48543d', '#e3c370', '#ffdb7f']), r(0.2, 0.53), r(-0.04, 0.03));
      }
      c.restore();
      for (let j = 0; j < 41; j++) {
        let x = r(-331, right),
          y = -38 - clamp((x + 331) / 530) * 28;
        fir(x, y, r(90, 248) * mix(0.46, 1, clamp((x + 331) / 203)), '#304c43', '#536f4d', r(0.8, 1.37));
      }
      fir(-277, -37, 191, '#2c493d', '#435d44', 1, true);
      fir(-230, -42, 231, '#334d39', '#506944', 1.05, true);
      fir(-42, -45, 347, '#1e3b36', '#3c593c', 1.13, true);
      fir(11, -47, 295, '#1b3d3c', '#385742', 0.95, true);
      fir(182, -65, 451, '#1a3936', '#405b3e', 1.18, true);
      birch(88, -62, 1.26, 0.12);
      birch(-129, -49, 0.73, -0.09);
      for (let j = 0; j < 11; j++) {
        const xx = r(-343, right);
        shrub(xx, -44 + 7 * sin(xx / 17), r(34, 88), r(33, 97));
      }
      pine(48, -38, 0.913);
      fireRing(-311, -36);
      camp(-220, -41, 0.935);
      for (let j = 0; j < 27; j++) {
        let xx = r(-428, right),
          sz = r(11, 53);
        if (xx > -300 && xx < -91) continue;
        stone(xx, r(-20, -3), sz, sz * r(0.25, 0.44), pick(['#857965', '#756c5c', '#8f8168', '#6c6257']), 0.93);
      }
      for (const [x, y, w, h, col] of [
        [-411, 3, 69, 17, '#998b76'],
        [-371, -2, 66, 23, '#756c60'],
        [-54, -1, 105, 29, '#817569'],
        [21, -4, 179, 42, '#8b7d6c'],
        [127, 5, 169, 61, '#786c61'],
        [258, 1, 161, 46, '#635e55'],
      ])
        stone(x, y, w, h, col, 1.4);
      shrub(-19, -23, 71, 57);
      shrub(212, -20, 101, 87);
      for (let j = 0; j < 44; j++) {
        const xx = r(-355, -55),
          yy = r(-32, -14);
        line([xx, yy, xx + r(4, 18), yy - 1], pick(['#4b5340', '#e6c173', '#cb8b49']), r(0.7, 1.7), 0.71);
      }
      cedar(-363, 1, 1.033);
      line([-98, -61, -70, -39, -49, -35, -42, -23], '#5c432b', 1.3);
      line([-97, -60, -70, -40, -48, -36], '#ebc887', 0.82);
      c.restore();
      c.save();
      c.translate(0, ground);
      c.scale(k, k);
      pen([-33, 3, -36, -90, 87, -82, 139, -55, 217, -52, 298, -41, 374, -7, 396, 0], '#67754a', '#203339', 1.2);
      for (let j = 0; j < 22; j++) {
        const a = r(-45, 329);
        fir(a, -40, r(105, 301) * (0.52 + clamp((312 - a) / 290)), '#2c4945', '#49674f', r(0.7, 1.14));
      }
      fir(256, -42, 264, '#27413d', '#445f40', 1.26, true);
      fir(193, -43, 301, '#213b35', '#4a6a47', 1.19, true);
      fir(90, -53, 512, '#263e38', '#395c43', 1.22, true);
      birch(132, -44, 1.084, -0.14);
      fir(-9, -46, 678, '#1e3634', '#3b5537', 1.25, true);
      for (let j = 0; j < 13; j++) {
        const xx = r(-7, 300);
        shrub(xx, r(-35, -15), r(30, 94), r(36, 117), '#4a6036');
      }
      for (let j = 0; j < 17; j++) {
        const xx = r(10, 353),
          size = r(27, 71);
        stone(xx, r(-16, 2), size, size * r(0.22, 0.51), '#776c57', 1);
      }
      stone(336, 1, 93, 27, '#655d52', 1.45);
      stone(189, 2, 177, 43, '#706a63', 1.45);
      stone(68, 5, 160, 60, '#625d53', 1.4);
      shrub(214, -2, 67, 41, '#364d32');
      c.restore();
    }
    function fireRing(x, y) {
      c.save();
      c.translate(x, y);
      oval(0, 1, 41, 6, '#483f30');
      for (let j = 0; j < 13; j++) stone(cos((j / 13) * PI * 2) * 34, sin((j / 13) * PI * 2) * 4, 16, r(5, 11), '#9b8a72', 0.9);
      for (let j = -1; j < 2; j++) {
        line([-29 * j, 1, j * 6, -54], ink, 3.5);
        line([-29 * j, 1, j * 6, -54], '#8d5935', 1.2);
      }
      line([-6, -45, 6, -46], '#d5b172', 2.2);
      line([0, -44, 1, -26], ink, 1.55);
      pen('M-8 -21 Q-6 -33 0 -27 Q6 -32 8 -21 Q10 -10 0 -10 Q-11 -10 -8 -21Z', '#2c3030', ink, 1.2);
      line([-8, -20, 9, -20], '#c0b49e', 1.6);
      c.restore();
    }
    function sedge(x, y, h, lean, col, tip) {
      c.save();
      c.translate(x, y);
      c.rotate(lean);
      const point = new Path2D();
      point.moveTo(-4, 0);
      point.bezierCurveTo(-2, -h * 0.48, 7, -h * 0.96, 5, -h);
      point.bezierCurveTo(10, -h * 0.93, 3, -h * 0.37, 4, 0);
      pen(point, col, deep, 0.91);
      if (tip) {
        line([6, -h + 8, 5, -h * 1.18], ink, 1.8);
        line([6, -h + 5, 5, -h * 1.135], ink, 9);
        line([6, -h + 5, 5, -h * 1.135], '#804724', 6);
        line([8, -h - 4, 7, -h * 1.129], '#d99547', 1.6);
      } else line([1, 0, 1, -h * 0.31, 5, -h * 0.9], '#9e9d53', 0.88, 0.91);
      c.restore();
    }
    function foreground() {
      const z = max(0.51, k);
      c.save();
      c.translate(0, H + 38);
      c.scale(z, z);
      stone(40, 7, 460, 121, '#3d4c46', 1.65);
      stone(224, 12, 290, 87, '#52605a', 1.7);
      for (let j = 0; j < 65; j++) {
        let px = r(-24, 247),
          ht = r(39, 342) * (1.23 - px / 265);
        sedge(px, r(-26, 41), ht, r(-0.48, 0.64), pick(['#273d37', '#344733', '#485a35', '#525d3c', '#718047']), r() < 0.14);
      }
      stone(384, 19, 229, 50, '#495754', 1.65);
      c.restore();
      c.save();
      c.translate(W, H + 34);
      c.scale(-z, z);
      stone(12, 10, 367, 108, '#48504d', 1.65);
      for (let j = 0; j < 40; j++) {
        const px = r(-16, 181),
          ht = r(20, 222) * (1.25 - px / 218);
        sedge(px, r(-26, 18), ht, r(-0.34, 0.88), pick(['#243d37', '#344733', '#46583b', '#425747']), r() < 0.09);
      }
      c.restore();
    }
    function trim() {
      /* A broken paper edge echoes Portage's deckled game frame. */
      border = new Path2D();
      const bite = min(W * 0.009, 13);
      const v = (a, z) => bite * (1 + rough(a, z) * 0.79) + r(-1.9, 1.9);
      border.moveTo(bite, bite);
      for (let x = 8; x < W - bite; x += 6) border.lineTo(x, v(x, 62));
      for (let y = bite; y < H - bite; y += 6) border.lineTo(W - v(y, 67), y);
      for (let x = W - bite; x > bite; x -= 6) border.lineTo(x, H - v(x, 72));
      for (let y = H - bite; y > bite; y -= 6) border.lineTo(v(y, 83), y);
      border.closePath();
      const lip = new Path2D();
      lip.rect(-1, -1, W + 2, H + 2);
      lip.addPath(border);
      c.fillStyle = paper;
      c.fill(lip, 'evenodd');
      line(border, ink, 1.65, 0.19);
    }
    function texture() {
      const tile = layer(288, 288),
        g = tile.getContext('2d');
      const data = g.createImageData(tile.width, tile.height);
      for (let i = 0; i < data.data.length; i += 4) {
        const d = (r() + r() + r() - 1.5) * 0.69,
          a = d >= 0 ? 255 : 28;
        data.data[i] = a;
        data.data[i + 1] = a - 5;
        data.data[i + 2] = a - 21;
        data.data[i + 3] = abs(d) * 49;
      }
      g.putImageData(data, 0, 0);
      for (let i = 0; i < 150; i++) {
        const a = r() * PI * 2,
          x = r(0, 288),
          y = r(0, 288),
          len = r(3, 13);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + cos(a) * len, y + sin(a) * len);
        g.strokeStyle = r() < 0.45 ? '#78644812' : '#fef1de29';
        g.lineWidth = 0.62;
        g.stroke();
      }
      card.querySelector('.paper').style.backgroundImage = 'url(' + tile.toDataURL() + ')';
    }
    function drawScene() {
      H = 1080;
      const vw = innerWidth || 1280,
        vh = innerHeight || 720;
      W = H * clamp(vw / vh, 0.28, 4.5);
      scale = min(((devicePixelRatio || 1) * vh) / H, 1920 / W, 1200 / H);
      screen.width = max(1, Math.round(W * scale));
      screen.height = max(1, Math.round(H * scale));
      scale = screen.width / W;
      k = min(1, W / 1570);
      horizon = H * 0.55;
      sunX = W * 0.466;
      sunY = horizon - 142;
      seed = 2708;
      art = layer();
      field = layer();
      banks = layer();
      use(field);
      sky();
      farShore();
      use(art);
      c.drawImage(field, 0, 0, W, H);
      lake();
      reflected(field, horizon, H, 0.22);
      use(field);
      c.clearRect(0, 0, W, H);
      distantPeninsulas();
      use(art);
      reflected(field, horizon + 27, H, 0.63);
      c.drawImage(field, 0, 0, W, H);
      use(banks);
      nearShore();
      use(art);
      reflected(banks, horizon + 111, H, 0.86);
      c.drawImage(banks, 0, 0, W, H);
      for (let j = 0; j < 358; j++) {
        const x = r(-12, W + 12),
          y = r(horizon + 4, H),
          z = (y - horizon) / (H - horizon);
        const l = r(3, 93) * (0.21 + z),
          h = r(0.4, 1.64) * (z + 0.44);
        if (y < horizon + 145 && (x < W * 0.245 || x > W * 0.597)) continue;
        line([x, y, x + l * 0.42, y + r(-2, 1), x + l, y + r(-1, 2)], pick(['#fbf2ce', '#f9e8bd', '#375965', '#b2bbb0']), h, r(0.18, 0.66));
      }
      for (let i = 0; i < 173; i++) {
        const x = r(),
          y = r(705, 720),
          xx = x * W;
        if (x > 0.27 && x < 0.58) continue;
        line([xx, y, xx + r(3, 45), y + r(-1.2, 1.2)], pick(['#e3d9b5', '#ffecbf', '#556453']), r(0.65, 1.85), 0.6);
      }
      foreground();
      trim();
      field.width = banks.width = 1;
      texture();
      makeWash();
    }

    /* Life on the lake. The reflected silhouettes follow the same strokes as the birds. */
    function adult(t, shadow = false) {
      const dark = '#172a38',
        blue = '#1d4349',
        feather = '#f3ecda';
      const nod = sin(t * 1.42) * 0.035 + 0.185 * Math.exp(-((t - 3.3) ** 2) / 0.14);
      pen(
        'M-90 -23 Q-80 -20 -71 -20 Q-49 -35 -25 -36 Q7 -40 31 -33 L47 -47 68 -35 Q75 -13 62 -4 Q42 4 -22 1 Q-53 0 -73 -10Z',
        dark,
        '#152432',
        2.45,
      );
      pen('M-65 -12 Q-25 -9 1 -20 Q25 -34 39 -36 Q63 -26 68 -21 Q74 -12 62 -4 Q43 3 -21 0 Q-46 -1 -65 -12Z', feather, ink, 1.4);
      pen('M-74 -18 Q-15 -24 17 -26 Q0 -12 -12 -7 L-36 -3 -71 -13Z', dark);
      pen('M-78 -18 Q-34 -46 27 -31 Q7 -15 -24 -12 Q-59 -10 -78 -18Z', dark, '#162731', 1.2);
      if (!shadow) {
        line('M-70 -21 Q-36 -39 0 -34 L18 -31', '#659095', 1.7);
        for (let row = 0; row < 3; row++) {
          const count = row === 2 ? 6 : row === 1 ? 9 : 8;
          for (let j = 0; j < count; j++) {
            const a = -56 + j * 8 + row * 1.8,
              b = -30.6 + row * 5.3 + 0.0034 * (a + 16) ** 2;
            pen([a, b, a + 4.5, b - 0.6, a + 5.7, b + 2.3, a + 0.9, b + 3.4], row === 2 ? '#e4e4d7' : feather);
          }
        }
        for (let j = 0; j < 7; j++) line([11 + j * 4, -15 + sin(j) * 1.9, 15 + j * 4, -8 + sin(j) * 2], '#607884', 1.1, 0.75);
        line([-70, -13, -35, -7, -3, -10], feather, 1.25);
      }
      c.save();
      c.translate(44, -31);
      c.rotate(nod);
      pen(
        'M-24 3 C-16 -5 -11 -17 -13 -25 C-16 -40 -8 -51 11 -51 Q26 -52 31 -40 L34 -30 27 -25 Q14 -19 16 -11 Q18 -1 24 8 C16 8 6 7 -3 3 L-13 6Z',
        dark,
        '#172531',
        2.1,
      );
      pen('M-9 -40 C-2 -51 22 -51 27 -39 L21 -33 11 -29 Q-4 -27 -9 -39Z', blue);
      pen('M32 -39 L62 -40 43 -33 30 -30Z', '#303e44', ink, 1.51);
      line([32, -38, 57, -39], '#8e9e9d', 1.3);
      if (!shadow) {
        line('M-12 -31 Q-1 -22 17 -25 Q6 -19 -9 -24', '#406057', 1.85);
        pen('M-14 -17 Q-4 -13 12 -15 L14 -7 Q-1 -3 -16 -10Z', feather);
        for (let j = 0; j < 5; j++) line([-12 + j * 5, -16 + (j === 0 ? -0.8 : 1.5), -14 + j * 5, -9 + (j === 0 ? -0.5 : 1.5)], dark, 1.36);
        oval(16, -39, 4.55, 4.56, '#ad3825', '#14242a', 1.35);
        oval(16.7, -39.1, 2.3, 2.3, '#0b1721');
        oval(18.1, -40.2, 0.79, 0.81, '#fee7b7');
        line('M-10 -40 Q6 -56 25 -45', '#f2d589', 1.14, 0.9);
        line([25, -30, 32, -32], '#7ca29f', 1);
      }
      c.restore();
    }
    function chick(t, shadow = false) {
      const a = sin(t * 2.3) * 0.13;
      pen('M-40 -13 Q-23 -25 -1 -20 Q24 -23 31 -6 Q23 2 -5 1 Q-32 2 -40 -13Z', '#594e43', ink, 1.8);
      pen('M-36 -10 Q-20 -19 -11 -13 L5 -15 25 -17 31 -5 Q18 1 -9 0Z', '#a48b6b');
      pen('M-40 -13 Q-19 -25 10 -16 L3 -10 -6 -9 -21 -7 -31 -8Z', '#66594c');
      c.save();
      c.translate(17, -9);
      c.rotate(a);
      pen('M-12 0 Q-6 -2 -8 -10 Q-11 -26 4 -27 Q17 -28 19 -15 Q17 -1 11 5Z', '#66594b', ink, 1.68);
      pen('M1 -10 L9 -12 18 -11 Q14 -4 11 -1 L4 2Z', '#c3ab83');
      pen('M17 -17 L32 -15 18 -11Z', ink, ink, 1.1);
      if (!shadow) {
        oval(10, -18, 2.62, 2.64, '#1b272b');
        oval(10.8, -19, 0.8, 0.8, paper);
        line('M-7 -19 Q-5 -29 8 -26', '#f2c67d', 1.35);
      }
      c.restore();
      if (!shadow) {
        for (let j = 0; j < 4; j++) line([-26 + 6 * j, -16 - (j % 2), -20 + 6 * j, -14], '#baa079', 1.74);
        line('M-33 -16 Q-18 -24 4 -19', '#ffdf94', 1.1);
      }
    }
    function swimmer(x, y, s, t, isAdult) {
      const draw = isAdult ? adult : chick;
      const w = isAdult ? 83 : 35;
      c.save();
      c.translate(x, y);
      c.scale(s, s);
      const p = sin(t * 3) * 1.18 + 0.58 * cos(t * 1.88);
      c.save();
      c.globalAlpha *= 0.34;
      c.translate(3, 3 - p);
      c.scale(1, -0.64);
      draw(t, true);
      c.restore();
      for (let j = 0; j < 4; j++) {
        const o = 4 + j * 8;
        line(
          [-w + j * 8, o, -w * 0.46 + 4 * cos(t * 1.3 + j), o - 1, w * 0.3 + 6 * cos(t * 1.2 + j), o + 1, w * 0.85, o - 2],
          j % 2 ? '#65889a' : '#9ea9a5',
          1.7 + j * 0.76,
          0.67,
        );
      }
      for (let j = 0; j < 3; j++) {
        const a = (t * 0.45 + j / 3) % 1;
        const length = w * (1.7 + 2 * a);
        const start = -w * 0.16 - a * w * 0.83;
        const opacity = sin(a * PI) * 0.56;
        line(
          [start, 4, start - w * 0.54, 1, start - w * 0.8, -2, start - length * 0.82, -16 * a - 1, start - length, -22 * a - 3],
          paper,
          1.32,
          opacity,
        );
        line(
          [start, 4, start - w * 0.44, 5, start - w * 0.65, 7, start - length * 0.6, 21 * a + 1, start - length * 1.07, 31 * a + 1],
          paper,
          1.28,
          opacity,
        );
        line([start - 7, 4, start - w * 0.72, 9, start - length * 0.92, 31 * a + 3], deep, 1.1, opacity);
      }
      c.save();
      c.translate(0, p);
      c.rotate(0.023 * sin(t * 2.7));
      draw(t);
      c.restore();
      const spread = w * (1.155 + 0.052 * sin(t * 1.5));
      line([-spread, 1, -w * 0.66, -0.34, w * 0.16, 3, w * 0.81, -1, spread + 9, 1], paper, 2.22, 0.94);
      line([-spread - 9, 5, -w * 0.26, 6, w * 0.51, 7, w * 0.81, 3], deep, 1.63, 0.74);
      line([w * 0.98, -3, w * 1.12, -4, w * 1.31, -3], paper, 1.16, 0.88);
      c.restore();
    }
    function geese(t) {
      const flock = [
        [-4, -5, 0.87],
        [44, 18, 1],
        [86, 45, 0.74],
        [84, -9, 0.61],
        [126, 62, 0.62],
        [108, -18, 0.46],
        [148, 67, 0.51],
      ];
      const tall = W / H < 1.18;
      const travel = tall ? 0.148 - 0.014 * t : 0.229 - 0.017 * t;
      if (travel < -0.19) return;
      for (let i = 0; i < flock.length; i++) {
        const [dx, dy, z] = flock[i];
        const x = W * travel + k * dx,
          y = ((tall ? 0.102 : 0.255) - 0.009 * t) * H + k * dy;
        const size = z * (0.71 * k + 0.12);
        c.save();
        c.translate(x, y);
        c.scale(size, size);
        c.rotate(-0.07);
        const up = sin(t * 3.28 + i * 2.23) * 0.82 + 0.23;
        const tip = sin(t * 3.28 + i * 2.23 - 0.45);
        const wing = (side, tile) => {
          const limb = new Path2D();
          limb.moveTo(0, 1.9);
          limb.quadraticCurveTo(7 * side, -9 * up - 5.3, 14 * side, -10 * up - 2.24);
          limb.lineTo(21 * side, -17 * tip - 3);
          limb.lineTo(15 * side, -9 * up + 1);
          limb.quadraticCurveTo(9 * side, -9 * up - 0.5, 1, 3);
          pen(limb, tile, deep, 0.55);
        };
        wing(-1, '#3e5253');
        wing(1, '#294044');
        pen('M-10 1 Q-8 -1 -5 0 Q-1 -1 4 0 L10 -1 L8 2 L11 3 L1 3 Q-4 3 -6 1Z', deep, deep, 0.61);
        c.restore();
      }
    }
    function ripple(t) {
      /* Different lengths on each contour keep the rings broken. */
      for (const [x0, y0, dt] of [
        [0.305, 0.663, 1.4],
        [0.574, 0.789, 3.07],
        [0.668, 0.86, 4.58],
      ]) {
        for (let j = 0; j < 3; j++) {
          const phase = ((t - dt - j * 0.29) % 7.7) * 0.458;
          if (phase <= 0 || phase >= 1) continue;
          const x = x0 * W,
            y = y0 * H,
            opacity = sin(phase * PI) * 0.66;
          const rr = (0.46 + k * 0.54) * phase ** 0.68 * 59;
          const path = new Path2D();
          path.ellipse(x, y, rr, rr * 0.12, 0, 0.46, 2.78);
          path.moveTo(x + rr * cos(3.43), y + rr * 0.12 * sin(3.43));
          path.ellipse(x, y, rr, rr * 0.12, 0, 3.43, 4.98);
          line(path, paper, 1.74, opacity);
        }
      }
    }
    function lakeMotion(t) {
      c.save();
      c.clip(border);
      c.globalAlpha = 0.81;
      const left = min(W * 0.28, 248 * max(0.53, k)),
        right = W - min(W * 0.24, 195 * max(0.53, k));
      const flow = t * 1.8;
      for (let y = 714; y < min(H - 76, 1009); ) {
        const normal = (y - 714) / 305;
        const hh = 2.6 + hash(floor(y), 8) * 5.4;
        const dx = (1.5 + 4.7 * normal) * (sin(flow * 0.7 + y * 0.091) + 0.55 * cos(flow + y * 0.28) + 0.7 * sin(y * 0.241 - flow * 0.71));
        const lift = sin(flow * 0.81 + y * 0.14) * min(0.5 + normal, 1.4);
        c.drawImage(art, (left + dx) * scale, (y + lift) * scale, (right - left) * scale, (hh + 0.2) * scale, left, y, right - left, hh + 0.2);
        y += hh;
      }
      c.restore();
    }
    function shimmer(t) {
      for (let i = 0; i < 143; i++) {
        const a = hash(i, 53),
          pos = hash(i, 1) + hash(i, 2) - 1;
        const x = sunX + pos * (187 + 163 * a) * (0.48 + 0.52 * k) + sin(t * 1.8 + i) * 7;
        const y = horizon + 5 + a ** 1.75 * (H - horizon - 57) + sin(i + t * 0.48) * 1.93;
        const phase = sin(t * (0.8 + hash(i, 16) * 1.25) + i * 2.15) * 0.5 + 0.5;
        const w = (3 + 24 * hash(i, 39)) * phase ** 0.45;
        const o = phase ** 2 * (1 - a * 0.4) * (1 - abs(pos) * 0.43);
        line([x - w, y + 0.61, x, y - 0.72, x + w * 0.51, y + 0.26, x + w, y], chalk, 1.15 + hash(i, 81) * 1.74, o * 0.86);
      }
      for (let j = 0; j < 24; j++) {
        const a = j % 2;
        const xx = (a ? W * 0.802 : W * 0.092) + sin(j * 16.8 + t * 0.77) * 69 * k;
        const yy = horizon + 122 + hash(j, 68) * 226;
        const length = (26 + hash(j, 7) * 32) * (0.46 + 0.52 * k);
        const amount = 0.43 * (sin(t * 1.37 + j * 16) * 0.47 + 0.51);
        line(
          [xx, yy, xx + length * 0.2, yy + 0.9, xx + length * 0.57, yy - 0.27, xx + length, yy + 0.6],
          j % 3 ? '#ffefbe' : '#25516c',
          1.4,
          amount,
        );
      }
    }
    function driftingLeaves(t) {
      for (let j = 0; j < 14; j++) {
        const side = j % 2;
        const a = (t * (0.102 + hash(j, 17) * 0.078) + hash(j, 14)) % 1;
        let x = (side ? 0.85 * W - 60 * k : 135 * k) + (side ? -1 : 1) * k * (a * 191 + sin(a * PI * 4 + j) * 25) + hash(j, 7) * 37;
        let y = (side ? horizon - 110 * k : horizon - 165 * k) + a * 228 * k;
        const alpha = min(1, sin(a * PI) * 1.84);
        c.save();
        c.translate(x, y);
        c.scale(k, k);
        c.rotate(a * PI * 7 + j);
        pen([-4, 0, -2, -2, 2, -2, 5, 0, 0, 2], side ? '#d99a39' : '#d5963c', '#694c30', 0.72, alpha);
        c.restore();
      }
    }
    function life(t, p) {
      c.save();
      c.clip(border);
      geese(t);
      c.restore();
      c = currents;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, current.width, current.height);
      c.setTransform(scale, 0, 0, scale, 0, -H * 0.64 * scale);
      c.lineCap = c.lineJoin = 'round';
      c.save();
      const m = max(0.459, k);
      const x = W * (0.363 + 0.003 * sin(t * 0.46));
      const y = H * 0.772 + 2.6 * sin(0.58 * t);
      c.globalAlpha *= 0.47 + 0.53 * ease((p - 0.075) * 3.4);
      swimmer(x, y, 0.91 * m, t, true);
      swimmer(x - 138 * m + sin(t * 1.83) * 3.82, y + 28 * m + cos(t * 1.86) * 1.87, 0.91 * m, t * 0.94, false);
      c.restore();
      c = ctx;
    }
    function weatherOnLake(t) {
      lakeMotion(t);
      c.save();
      c.clip(border);
      ripple(t);
      shimmer(t);
      driftingLeaves(t);
      c.restore();
    }

    /* A time field, made once, tells the wet pigment how far to travel
       through the fibres. The final frame is the illustration on its own. */
    function makeWash() {
      artMask = card.querySelector('#loading-pencil');
      artMask.width = artMask.height = 1;
      if (reduced.matches || performance.now() - started > 1370) {
        pencil = null;
        return;
      }
      pencil = layer();
      const g = pencil.getContext('2d', { willReadFrequently: true });
      g.drawImage(art, 0, 0);
      const data = g.getImageData(0, 0, pencil.width, pencil.height);
      const raw = data.data;
      const jump = 4 * pencil.width;
      for (let i = 0; i < raw.length; i += 4) {
        const a = i + 4 < raw.length ? i + 4 : i,
          b = i + jump < raw.length ? i + jump : i;
        const luma = raw[i] * 0.26 + raw[i + 1] * 0.61 + raw[i + 2] * 0.13;
        const edge = max(abs(raw[i + 1] - raw[a + 1]), abs(raw[i + 1] - raw[b + 1]));
        const graphite = (228 - luma) * 0.275 + max(0, edge - 7) * 1.12;
        raw[i] = 241 - graphite;
        raw[i + 1] = 232 - graphite * 0.977;
        raw[i + 2] = 211 - graphite * 0.84;
      }
      g.putImageData(data, 0, 0);
      artMask.width = screen.width;
      artMask.height = screen.height;
      artMask.classList.add('bleed');
      const ww = max(156, Math.round(W * 0.257)),
        hh = Math.round(H * 0.257);
      wash = layer(ww, hh);
      const pixels = wash.getContext('2d').createImageData(ww, hh);
      const timeMap = new Float32Array(ww * hh);
      for (let j = 0; j < hh; j++)
        for (let i = 0; i < ww; i++) {
          const x = i / ww,
            y = j / hh;
          const space = sqrt(((x - 0.466) * 1.13) ** 2 + ((y - 0.49) * 0.82) ** 2);
          const wet =
            (noise(i * 0.021, j * 0.031) - 0.5) * 0.16 +
            (noise(i * 0.073, j * 0.082) - 0.5) * 0.072 +
            (noise(i * 0.18, j * 0.3) - 0.5) * 0.046 +
            (noise(i * 0.7, j * 0.7) - 0.5) * 0.019;
          const flood = space * 1.32 + (x - 0.5) * 0.142;
          timeMap[j * ww + i] = clamp(flood - 0.115 + wet, -0.1, 0.87);
          pixels.data[4 * (j * ww + i) + 3] = 255;
        }
      washMap = { timeMap, pixels };
    }
    function drawWash(p) {
      if (!pencil || p > 0.94) return;
      const { timeMap, pixels } = washMap;
      const f = p * 0.84 + ease(p) * 0.14;
      for (let i = 0; i < timeMap.length; i++) {
        const a = clamp((timeMap[i] - f + 0.047) * 11.4);
        pixels.data[4 * i + 3] = a * a * (3 - 2 * a) * 247;
      }
      const g = wash.getContext('2d');
      g.putImageData(pixels, 0, 0);
      const m = artMask.getContext('2d');
      m.globalCompositeOperation = 'copy';
      m.drawImage(wash, 0, 0, screen.width, screen.height);
      m.globalCompositeOperation = 'source-in';
      m.drawImage(pencil, 0, 0);
    }
    let frame = 0;
    let resizeTimer;
    const started = performance.now();
    let previous = -Infinity;
    function paint(now) {
      // Watercolour spreading through paper is decorative. The paddle only follows completed work.
      const t = max(0, (now - started) / 1000);
      const spread = reduced.matches ? 1 : max(0.25 + 0.75 * ease(t / 1.4), Number(card.dataset.progress) / 100);
      c = ctx;
      c.setTransform(scale, 0, 0, scale, 0, 0);
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.drawImage(art, 0, 0, W, H);
      if (!reduced.matches) weatherOnLake(t);
      if (spread < 0.94) drawWash(spread);
      else if (pencil) {
        pencil = wash = washMap = null;
        artMask.width = artMask.height = 1;
      }
      life(reduced.matches ? 0 : t, spread);
    }
    function animate(now) {
      if (signal.aborted || !card.isConnected) return;
      if (now - previous >= 1000 / 27) {
        previous = now;
        paint(now);
      }
      // Leave frames to the renderer once it starts sampling the display.
      if (!reduced.matches && Number(card.dataset.progress) < 72 && !card.hasAttribute('data-error')) {
        frame = requestAnimationFrame(animate);
      }
    }
    function build() {
      cancelAnimationFrame(frame);
      drawScene();
      current.width = Math.ceil(screen.width * 0.67);
      current.height = Math.ceil(screen.height * 0.22);
      card.dataset.paint = '';
      previous = -Infinity;
      animate(performance.now());
    }
    function resize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(build, 125);
    }
    build();
    milestone(22); // The first frame of the lake is on the canvas.
    window.addEventListener('resize', resize, { signal });
    reduced.addEventListener('change', resize, { signal });
    signal.addEventListener(
      'abort',
      () => {
        cancelAnimationFrame(frame);
        clearTimeout(resizeTimer);
        // Give the large backing stores back before the next gameplay frame.
        for (const canvas of [screen, current, art, pencil, wash, artMask]) {
          if (canvas) canvas.width = canvas.height = 1;
        }
      },
      { once: true },
    );
  }
})();
