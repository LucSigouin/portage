import { chromium } from 'playwright';
import { createServer } from '../../game/node_modules/vite/dist/node/index.js';
import fs from 'node:fs';
import path from 'node:path';
// node e2e/art-history/capture.mjs <archive-folder> <unique-tag> [camera-regexp]
const [, , directory, label, pattern] = process.argv;
if (!directory || !/^[A-Za-z0-9_-]+$/.test(label || '')) throw Error('Expected archive folder and pass tag');
const include = new RegExp(pattern || '.');
const root = path.resolve(import.meta.dirname, '../../game');
const folder = path.resolve(directory);
fs.mkdirSync(folder, { recursive: true });
const metadata = path.join(folder, label + '.capture.json');
if (fs.existsSync(metadata)) throw Error('Already captured ' + label);
const srv = await createServer({
  root,
  mode: 'beta',
  server: { host: '127.0.0.1', port: 5625, open: false },
  logLevel: 'error',
});
let b;
try {
  await srv.listen();
  b = await chromium.launch({ args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e);
    console.log(e);
  });
  page.on('console', (m) => {
    if (['log', 'error'].includes(m.type())) console.log(m.text().slice(0, 800));
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/sample.html*', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0"></body>' }),
  );
  await page.goto(new URL('sample.html?forest=full&rung=0&hold=1', srv.resolvedUrls.local[0]).href);
  const places = await page.evaluate(async () => {
    const { InkWashWorldView } = await import('/src/look/world-view.ts');
    const { createGame } = await import('/src/sim/step.ts');
    const { settleCanoe } = await import('/src/sim/canoe.ts');
    const { point, reaches, creek, trestle } = await import('/src/data/river.ts');
    const { gateLanding } = await import('/src/data/gate.ts');
    const view = new InkWashWorldView();
    view.mount(document.body);
    view.resize(innerWidth, innerHeight, 1);
    view.showStage('game');
    const state = createGame(3);
    const gl = view.renderer.getContext(),
      pixel = new Uint8Array(4);
    const finish = () => {
      view.renderer.setRenderTarget(null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    };
    console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL));
    const { CLEARINGS, onWay } = await import('/src/look/world/clearings.ts');
    const { ISLANDS } = await import('/src/data/index.ts');
    const { shoreGap, bushEdge, walkable } = await import('/src/sim/country.ts');
    const wild = [];
    for (const z of [1210, 891, 610, 380, 44, -265, -415, -640, -870, -1111, -1270]) {
      for (let x = -1000; x < 1000; x += 2) {
        if (Math.abs(shoreGap(x, z)) > 1 || CLEARINGS.some((p) => Math.hypot(p.from.x - x, p.from.z - z) < 155))
          continue;
        const a = shoreGap(x + 4, z) - shoreGap(x - 4, z),
          b = shoreGap(x, z + 4) - shoreGap(x, z - 4);
        const dx = a / Math.hypot(a, b),
          dz = b / Math.hypot(a, b);
        if (shoreGap(x - 23 * dx, z - 23 * dz) > -14) continue;
        wild.push({ from: { x, z }, dx, dz, id: 'wild' + z });
        break;
      }
    }
    const { nearGroundAt } = await import('/src/look/ground.ts');
    for (const path of CLEARINGS) {
      const { dx, dz, end } = path;
      for (const dir of [1, -1]) {
        const at = (t) => ({ x: end.x + dz * dir * t, z: end.z - dx * dir * t });
        let ok = 0;
        for (let i = 0; i < 90; i++) {
          const p = at(i);
          if (bushEdge(p.x, p.z) > 0) {
            if (ok >= 15) wild.push({ from: p, dx: dir * dz, dz: -dir * dx, id: 'rim' + path.id });
            break;
          }
          ok = walkable(p.x, p.z) && nearGroundAt(p.x, p.z) > 0.6 ? ok + 1 : 0;
        }
        if (wild.at(-1)?.id === 'rim' + path.id) break;
      }
    }
    window.run = ([
      d,
      camY,
      k,
      u,
      targY,
      fov,
      reverse,
      time = 545,
      loc,
      depth = 0,
      foot = false,
      dist = 8.3,
      angle = 0,
      weather = 'clear',
    ]) => {
      const { shore, heading } = gateLanding(!!reverse);
      const at = (d, y, k = 0) => ({
        x: shore.x - d * Math.sin(heading) + k * Math.cos(heading),
        z: shore.z + d * Math.cos(heading) + k * Math.sin(heading),
        y,
      });
      const river = [...reaches, creek, trestle];
      const pos = (x, y, z) => ({ ...point(river[reverse - 2], x, z), y });
      const position = reverse >= 2 ? pos(d, camY, k) : at(d, camY, k),
        target = reverse >= 2 ? pos(0, targY, u) : at(0, targY, u);
      if (loc) {
        const { from, dx, dz } = CLEARINGS.concat(wild).find((c) => c.id === loc);
        const at = (t, w) => ({ x: from.x + t * dx + w * dz, z: from.z + t * dz - w * dx });
        Object.assign(position, at(-d, k));
        Object.assign(target, at(depth, u));
        position.y += Math.max(0, nearGroundAt(position.x, position.z));
        target.y += Math.max(0, nearGroundAt(target.x, target.z));
      }
      const hiking = weather === 'hike';
      if (hiking) {
        const place = CLEARINGS.find((c) => c.id === loc);
        const a = onWay(place, -d, k),
          b = onWay(place, depth, u);
        Object.assign(position, a, { y: nearGroundAt(a.x, a.z) + camY });
        Object.assign(target, b, { y: nearGroundAt(b.x, b.z) + targY });
        weather = 'clear';
      }
      const aim = Math.atan2(target.x - position.x, position.z - target.z);
      const p = { x: position.x + dist * Math.sin(aim), y: 0, z: position.z - dist * Math.cos(aim) };
      if (hiking)
        Object.assign(
          p,
          onWay(
            CLEARINGS.find((c) => c.id === loc),
            depth,
            u,
          ),
        );
      if (foot) {
        p.y = nearGroundAt(p.x, p.z);
        if (loc?.startsWith('rim')) Object.assign(target, { ...p, y: p.y + 1.07 });
      }
      state.time = time;
      Object.assign(state.weather, { kind: weather, stormLevel: 0, windSpeed: 3 });
      Object.assign(state.canoe, {
        position: foot ? { x: position.x - 9 * Math.sin(aim), z: position.z + 9 * Math.cos(aim), y: 0 } : p,
        heading: aim + angle,
        beached: foot,
        waterLevel: 0,
      });
      // This tool stages a still without advancing the simulation.
      // Seat the hull on this wave or bank before posing its occupant.
      settleCanoe(state, 1);
      Object.assign(state.players[0], {
        position: { ...p },
        mode: foot ? 'foot' : 'canoe',
        heading: aim + angle,
        paddling: true,
      });
      const draw = () => {
        view.cullDue = true;
        view.settle();
        view.sync(state, {
          frameSeconds: 0.05,
          simulatedSeconds: 0.05,
          elapsedSeconds: time,
          landingSeconds: time,
          paused: true,
          postcard: true,
          panelOpen: false,
          trackedQuestTarget: null,
        });
        view.render({ position, target, fieldOfView: fov });
      };
      for (let j = 0; j < 4; j++) draw();
      const img = document.querySelector('canvas').toDataURL('image/jpeg', 0.96).split(',')[1];
      finish();
      return { img, camera: { position, target, fieldOfView: fov, time, weather }, stats: view.renderStats() };
    };
    return CLEARINGS.concat(wild).map((c) => ({
      id: c.id,
      habitat: c.habitat,
      name: ISLANDS.find((i) => i.id === c.id)?.name,
      from: c.from,
      length: c.length,
    }));
  });
  // The tuple determines the camera, time and player location. Keep this list
  // stable so a change in the art never reframes the earlier view.
  const stats = {};
  const shots = {
    hikedad: [-26, 2.77, -0.4, 0, 1.19, 54, 0, 545, 'dads_lean_to', 31, true, 5, 0, 'hike'],
    hikegranite: [-26, 2.69, -0.35, 0, 1.29, 55, 0, 705, 'quarry_face', 31, true, 5, 0, 'hike'],
    hiketower: [-14, 2.88, 0.5, 0, 1.27, 56, 0, 645, 'fire_tower_ridge', 19, true, 5, 0, 'hike'],
    climblean: [-22, 2.2, 6, 8, 1.3, 52, 0, 545, 'dads_lean_to', 35, true, 4],
    climbquarry: [-23, 2.7, 2, 2, 1.5, 52, 0, 705, 'quarry_face', 35, true, 5],
    climbtower: [-12, 2.3, -4, -4, 1.1, 52, 0, 645, 'fire_tower_ridge', 22, true, 4],
    climbdad: [-43, 2.4, -2, 10, 2, 57, 0, 705, 'dads_lean_to', 54, true, 4],
    trail: [-2, 2.8, 0, 0, 1.5, 56, 0, 545, 'home_knoll', 19, true, 5.9],
    field: [-7, 2.7, 1, 1, 1.55, 52, 0, 590, 'orchard_hill', 22, true, 5.3],
    burn: [-6, 2.4, 0, 0, 1.4, 51, 0, 780, 'blue_burn', 18, true, 5],
    portrait: [-12, 1.58, 0, 0, 1.27, 32, 0, 727, 'home_knoll', 15, true, 2.95, 2.56],
    walk: [-6, 1.51, 0, 0, 1.19, 38, 0, 539, 'birch_islet', 10, true, 3.7, 0.6],
    paddle: [26, 1.96, 0, 0, 0.25, 37, 0, 617, 'home_knoll', -18, false, 5, 0.39],
    launch: [28, 2.23, 1, 1, 0.32, 38, 0, 505, 'the_boathouse', -19, false, 5.4, -0.38],
    first: [-31, 2.35, 0, 0, 1.6, 55, 0, 720, 'home_knoll', 46, true, 6.7],
    dusk: [-32, 2.27, 0, 0, 1.18, 51, 0, 1152, 'home_knoll', 45, true, 6.2],
    landing: [26, 3.9, 1, 0, 2.1, 49, 0, 545, 'home_knoll', 7],
    gear: [-38, 1.68, 1, 0, 1, 45, 0, 628, 'home_knoll', 47, true, 4.3, 0.25],
    marsh: [-2, 2.5, 0, 0, 1.6, 54, 0, 545, 'heron_marsh', 18, true, 5.6],
    gate: [29, 3.45, 0, 0, 2.55, 44],
    island: [27, 3.2, 0, 0, 1.4, 49, 0, 789, 'pylon_line', 6],
    falls: [15, 3, 26, 4, 3.6, 38, 6],
    rail: [21, 3.25, 29, 1, 5.2, 37, 7, 488],
    north: [22, 3.6, 0, 2, 2.8, 51, 0, 588, 'wild-640', 6],
    rocky: [26, 3.2, 1, 0, 2.1, 47, 0, 705, 'quarry_face', 5],
    docks: [-7, 2.55, 1, 0, 1.6, 54, 0, 775, 'the_boathouse', 20, true, 5.4],
    fog: [25, 2.4, 0, 0, 1.6, 51, 0, 498, 'fogbound', 0, false, 7, 0, 'fog'],
  };
  for (const { id, name } of places) {
    if (name) shots['site' + id] = [23, 3.48, 1, 0, 2, 47, 0, 545, id, 7];
    if (id.startsWith('rim')) shots[id] = [11, 2.84, 0, 0, 1.63, 52, 0, 645, id, -1, true, 6.5];
  }
  const selected = Object.entries(shots).filter(([key]) => include.test(key));
  if (!selected.length) throw Error('No matching cameras');
  const filename = (key) => path.join(folder, key + '-' + label + '.jpg');
  for (const [key] of selected) if (fs.existsSync(filename(key))) throw Error('Already captured ' + key);
  const pending = [];
  for (const [key, shot] of selected) {
    const { img, stats: counts, camera } = await page.evaluate((s) => window.run(s), shot);
    pending.push([filename(key), Buffer.from(img, 'base64')]);
    stats[key] = { camera, counts };
  }
  if (errors.length) throw new AggregateError(errors, 'Browser errors');
  for (const [file, bytes] of pending) fs.writeFileSync(file, bytes, { flag: 'wx' });
  fs.writeFileSync(metadata, JSON.stringify(stats, null, 2), { flag: 'wx' });
  console.log(label, selected.length, 'views');
} finally {
  await b?.close();
  await srv.close();
}
