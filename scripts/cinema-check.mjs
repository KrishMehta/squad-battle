// Run with node scripts/cinema-check.mjs. Supply a running Vite URL if desired.
// Set CINEMA_SHOTS to a directory to retain the desktop and phone frames.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'vite';

const shots = process.env.CINEMA_SHOTS;
const kind = process.env.CINEMA_BROWSER ?? 'chrome';
const type = { chrome: chromium, chromium, firefox, webkit }[kind];
const errors = new Set();
const record = message => errors.add(String(message).slice(0, 500));
let server, browser;
try {
  if (shots) await mkdir(shots, { recursive: true });
  if (!process.argv[2]) {
    server = await createServer({
      cacheDir: '.work/cinema/vite',
      server: { host: '127.0.0.1', hmr: false, watch: null },
      optimizeDeps: { include: ['three', 'meshoptimizer'], noDiscovery: true }
    });
    await server.listen();
  }
  const url = new URL('/__cinema_check', process.argv[2] ?? server.resolvedUrls.local[0]);
  browser = await type.launch({
    channel: kind === 'chrome' ? 'chrome' : undefined,
    args: process.platform === 'darwin' && type === chromium ? ['--use-angle=metal'] : []
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', record);
  page.on('console', message => { if (message.type() === 'error') record(message.text()); });
  page.on('response', r => { if (r.status() >= 400) record(r.status() + ' ' + r.url()); });
  await page.route(url.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'
  }));
  await page.exposeFunction('saveFrame', async name => {
    if (shots) await page.screenshot({ path: join(shots, name + '.png') });
  });
  await page.goto(url.href);
  const run = await page.evaluateHandle(async () => {
    const [{ createEngine, preferences, Resolution }, { Cinema }, routes, { landing }, { presets },
      { bondFor }, { createRace }, { idleInput }] = await Promise.all([
      import('/src/engine.ts'), import('/src/cinema/index.ts'), import('/src/cinema/route.ts'),
      import('/src/scene/field.ts'), import('/src/rider/pose.ts'), import('/src/drake/bonds.ts'),
      import('/src/race/index.ts'), import('/src/contracts.ts')
    ]);
    const prefs = { ...preferences(), quality: 2, reduced: false };
    const engine = await createEngine(document.querySelector('canvas'), prefs);
    const { stage, land, flock, lens, renderer } = engine;
    const cinema = new Cinema(engine);
    const { camera } = cinema;
    const resolution = new Resolution(engine);
    const walls = [];
    stage.world.castle.traverse(o => { if (o.isMesh) walls.push([o, o.material]); });
    const environment = stage.scene.environmentIntensity;
    const sunlight = stage.sun.intensity, fog = stage.scene.fog.color.clone();
    const children = stage.scene.children.length;
    const dt = 1 / 60;
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    function check(ok, message) {
      if (!ok) throw new Error(message);
    }
    async function draw(name, t = 1.4, look) {
      // Seek the real shot in the test page. Never ship a playback hook.
      cinema.clock = t;
      cinema.render(dt, look);
      check(camera.projectionMatrix.elements.every(Number.isFinite), 'Invalid projection ' + name);
      check(camera.matrixWorld.elements.every(Number.isFinite), 'Invalid view ' + name);
      check(renderer.getContext().getError() === 0, 'WebGL error ' + name);
      if (name) await window.saveFrame(name);
    }
    function restored() {
      check(stage.world.night.value === 0 && stage.sun.intensity === sunlight, 'Dusk lights still active');
      check(stage.scene.fog.color.equals(fog), 'Dusk fog still active');
      check(stage.scene.environmentIntensity === environment, 'Sky brightness changed');
      check(walls.every(([mesh, material]) => mesh.material === material), 'Castle shader still active');
      check(stage.scene.children.length === children, 'Scene objects left behind');
      check(flock.hero.rider.group.parent === flock.hero.tack.seat, 'Rider left the saddle');
      check(flock.root.children.every(o => o.visible === (o === flock.hero.root)), 'Cast visible after leaving');
    }
    function clearance() {
      const result = {};
      const sample = (name, p, radius = 0) => {
        const height = p.y - land.top(p.x, p.z, radius);
        result[name] = Math.min(result[name] ?? Infinity, height);
      };
      for (let t = 0; t <= routes.period; t += 0.025) {
        sample('title', routes.titleView(t));
        sample('leader', routes.crossingView(t), 7);
        sample('companion', routes.companionView(t), 5);
        for (let i = 0; i < 3; i++) sample('escort', routes.escort(t, i), 7);
        const p = routes.departureView(t);
        sample('summit', { x: landing.x + p.x, y: landing.y + p.y, z: landing.z + p.z });
        for (const i of [1, 2]) sample('departure', routes.departureEscort(t, i), 7);
      }
      for (const [name, height] of Object.entries(result)) {
        check(height > (name === 'summit' ? 4 : 10), 'Low clearance ' + name + ' ' + height);
        result[name] = +height.toFixed(2);
      }
      return result;
    }
    async function fps() {
      const values = [];
      let last = await frame();
      for (let i = 0; i < 72; i++) {
        cinema.render(dt);
        const now = await frame();
        if (i >= 12) values.push(now - last);
        last = now;
      }
      return +(1000 * values.length / values.reduce((a, b) => a + b)).toFixed(1);
    }
    async function desktop() {
      const origin = lens.camera.position.clone();
      stage.course.root.visible = false;
      const ready = performance.now();
      await cinema.title();
      const setupMs = Math.round(performance.now() - ready);
      await draw('title', 0);
      check(stage.course.root.visible, 'Stage still hidden');
      check(walls.some(([mesh, material]) => mesh.material !== material), 'Castle unlit');
      const titleFps = await fps();
      await draw('valley', 21);
      await draw('keep', 35);
      const vertices = rider => rider.group.getObjectByName('Face').geometry.attributes.position.count;
      const distant = flock.hero.rider;
      const titleVertices = vertices(distant);
      const dragon = flock.hero.beast;
      const cancelled = cinema.inspect(0, 'portrait');
      cinema.leave();
      await cancelled;
      check(flock.hero.rider === distant, 'Cancelled portrait replaced the title rider');
      await cinema.inspect(0, 'rider');
      check(flock.hero.beast === dragon && flock.hero.rider !== distant, 'Close inspection must keep the dragon and upgrade the rider');
      check(vertices(flock.hero.rider) > titleVertices, 'Portrait kept a distant face');
      check(!distant.group.parent, 'Distant rider still in scene');
      cinema.leave();
      restored();
      const saddles = [];
      flock.hero.root.traverse(o => { if (o.name === 'Saddle') saddles.push(o); });
      check(saddles.length === 1, 'Extra saddle left on the mount');
      check(!stage.course.root.visible, 'Did not restore the hidden course');
      stage.course.root.visible = true;
      const old = flock.hero;
      const pending = cinema.inspect(6, 'rider');
      cinema.leave();
      await pending;
      check(flock.hero === old, 'Cancelled selection changed the active mount');
      await Promise.all([cinema.inspect(2, 'rider'), cinema.inspect(8, 'dragon'), cinema.inspect(1, 'rider')]);
      await draw();
      check(flock.hero.spec === bondFor(1)[0], 'Late model load superseded the selection');
      for (let i = 0; i < presets.length; i++) {
        await cinema.inspect(i, 'rider');
        await draw(i === 0 ? 'rider' : '');
        const { hero } = flock;
        check(hero.spec === bondFor(i)[0] && hero.rider.group.name === presets[i].name, 'Incorrect bond');
        check(!hero.root.visible && hero.rider.group.parent === flock.root, 'Rider still in saddle');
        await cinema.inspect(i, 'portrait', true);
        await draw(i === 10 ? 'close' : '');
        const head = hero.rider.group.getObjectByName('Head');
        const screen = head.getWorldPosition(origin.clone()).project(camera);
        check(Math.abs(screen.x) < 1 && Math.abs(screen.y) < 1, 'Portrait out of frame');
        for (const [j, spec] of bondFor(i).entries()) {
          await cinema.inspect(i, j ? 'companion' : 'dragon', true);
          await draw(i === 0 ? spec.name : '');
          const mount = j ? flock.companion : hero;
          check(mount.root.visible && mount.spec === spec, 'Wrong creature');
          check(hero.rider.group.parent === hero.tack.seat, 'Rider detached during orbit');
          await draw(i === 0 && !j ? 'rear' : '', 2, { x: Math.PI - 0.92, y: -0.17, z: -1 });
          check(camera.position.distanceTo(mount.root.position) > 15 * mount.scale, 'Orbit entered the tail');
        }
      }
      const summit = performance.now();
      await cinema.departure();
      const summitMs = Math.round(performance.now() - summit);
      await draw('summit', 0);
      await draw('call', 5.2);
      await draw('departure', 13);
      const departureFps = await fps();
      await draw('wide', 57);
      cinema.leave();
      restored();
      check(origin.equals(lens.camera.position), 'Cinematic moved the gameplay camera');

      const race = await createRace(engine, { rider: 0, mode: 'story', difficulty: 'standard', seed: 145 });
      const input = idleInput();
      input.pressed.add('skip');
      race.step(1 / 120, input);
      const state = JSON.stringify(race.save());
      for (const first of [false, true]) {
        prefs.first = first;
        race.render(dt);
        check(race.camera === lens.camera && race.camera !== camera, 'Cinematic camera still in use');
        check(race.audio().first === first && state === JSON.stringify(race.save()), 'Race handoff failed');
        const face = flock.hero.rider.group.getObjectByName('Face');
        check(face.layers.test(race.camera.layers) !== first, 'Incorrect head mask');
        await window.saveFrame(first ? 'race-first' : 'race-third');
      }
      race.dispose();
      await cinema.inspect(0, 'portrait', true);
      await draw('after-race');
      check(flock.hero.rider.group.getObjectByName('Face').layers.test(camera.layers), 'Head hidden after race');
      cinema.leave();
      restored();
      return { setupMs, summitMs, titleFps, departureFps, clearanceM: clearance() };
    }
    async function phone(tall) {
      prefs.device = 'touch';
      prefs.reduced = true;
      resolution.configure(0);
      const name = tall ? 'upright' : 'landscape';
      for (const shot of ['title', 'departure']) {
        await cinema[shot]();
        await draw(name + '-' + shot, 0);
        const before = camera.projectionMatrix.clone(), pose = camera.matrixWorld.clone();
        await draw('', 30);
        check(camera.projectionMatrix.equals(before) && camera.matrixWorld.equals(pose), 'Reduced camera moved');
      }
      await cinema.inspect(0, 'rider');
      await draw(name + '-rider');
      await cinema.inspect(0, 'rider', true);
      await draw(name + '-close');
      await cinema.inspect(0, 'dragon');
      await draw(name + '-dragon');
      cinema.leave();
      restored();
      prefs.reduced = false;
      await cinema.title();
      const result = await fps();
      cinema.leave();
      restored();
      return result;
    }
    return { desktop, phone, dispose: () => cinema.dispose() };
  });
  const desktop = await run.evaluate(checks => checks.desktop());
  await page.setViewportSize({ width: 393, height: 852 });
  const uprightFps = await run.evaluate(checks => checks.phone(true));
  await page.setViewportSize({ width: 915, height: 412 });
  const landscapeFps = await run.evaluate(checks => checks.phone(false));
  await run.evaluate(checks => checks.dispose());
  assert.deepEqual([...errors], []);
  console.log({ kind, ...desktop, uprightFps, landscapeFps });
} finally {
  await browser?.close();
  await server?.close();
}
