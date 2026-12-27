// Run against Vite, e.g. node scripts/race-flight.mjs http://127.0.0.1:5173.
// Use a blank intercepted page to exercise the real renderer and activity
// without shipping test controls or a separate HTML entry in production.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, firefox, webkit } from 'playwright';

const url = new URL('/__flight_check', process.argv[2] ?? 'http://127.0.0.1:5173/');
const shots = process.env.RACE_SHOTS;
const kind = process.env.RACE_BROWSER ?? 'chrome';
const type = { chrome: chromium, chromium, firefox, webkit }[kind];
if (shots) await mkdir(shots, { recursive: true });
const browser = await type.launch({
  channel: kind === 'chrome' ? 'chrome' : undefined,
  args: process.platform === 'darwin' && type === chromium ? ['--use-angle=metal'] : []
});
const errors = new Set();
function record(error) {
  if (errors.size < 10) errors.add(String(error).slice(0, 500));
}
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', record);
  page.on('console', m => { if (m.type() === 'error') record(m.text()); });
  page.on('response', r => { if (r.status() >= 400) record(r.status() + ' ' + r.url()); });
  await page.route(url.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'
  }));
  await page.exposeFunction('flightShot', async name => {
    if (shots) await page.screenshot({ path: join(shots, name + '.png') });
  });
  await page.goto(url.href);
  const checks = await page.evaluateHandle(async capture => {
    const [{ createEngine, preferences, Resolution }, { idleInput }, { createRace }, { raceControls }] =
      await Promise.all([import('/src/engine.ts'), import('/src/contracts.ts'),
        import('/src/race/index.ts'), import('/scripts/race-player.mjs')]);
    const prefs = { ...preferences(), quality: 2, reduced: false };
    const engine = await createEngine(document.querySelector('canvas'), prefs);
    const resolution = new Resolution(engine);
    const setup = { mode: 'story', difficulty: 'standard', seed: 145, rider: 0 };
    const dt = 1 / 120;
    const at = engine.lens.camera.position.clone();
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    function check(ok, detail) {
      if (!ok) throw new Error(detail);
    }
    function verify(activity, state, first, face, hair, head) {
      const { camera } = activity;
      check(JSON.stringify(state) === JSON.stringify(activity.save()), 'A view changed the race state');
      check(camera.projectionMatrix.elements.every(Number.isFinite), 'Nonfinite camera');
      check(activity.audio().first === first, 'Incorrect audio perspective');
      if (!state.time) return;
      check(activity.hud().marker.id === state.gate, 'Lost active gate');
      check(face.castShadow && hair.castShadow, 'Missing head shadow');
      for (const part of [face, hair]) {
        check(part.layers.test(camera.layers) !== first, 'Incorrect head visibility');
        check(part.layers.test(engine.stage.sun.shadow.camera.layers), 'Head excluded from the shadow pass');
      }
      if (first) {
        const distance = head.getWorldPosition(at).distanceTo(camera.position);
        check(distance < 0.15, 'View left the head by ' + distance);
      }
    }

    async function cross(mode) {
      prefs.first = mode === 'first';
      const input = idleInput();
      const cues = {};
      let saves = 0, resumed = false, switches = 0, banks = 0, catches = 0;
      let chase = 0, views = 0, previous = 0;
      const scene = engine.stage.scene;
      const count = scene.children.length;
      const ridge = scene.getObjectByName('High alpine ridgeline 1');
      const stone = ridge.material;
      engine.cue = name => { cues[name] = 1 + (cues[name] || 0); };
      engine.checkpoint = () => { saves++; };
      let activity = await createRace(engine, setup);
      const { hero } = engine.flock;
      const face = hero.rider.group.getObjectByName('Face');
      const hair = hero.rider.group.getObjectByName('Hair');
      const head = hero.rider.group.getObjectByName('Head');
      const tail = hero.beast.bones[hero.beast.tail.at(-1)];
      const captured = new Set();
      let state = activity.save();
      activity.render(dt);
      for (let tick = 20; !activity.result && tick <= 120 * 915; tick += 20) {
        // Leave the saddle unbraced for the long drop. From the gorge
        // onward, take the short line and spend the wings on the climbs.
        const pilot = state.gate < 16 ? { held: ['follow'], pressed: [] } : raceControls(state, 'red');
        input.held = new Set(pilot.held);
        input.pressed = new Set(pilot.pressed);
        input.lookX = state.gate === 17 && tick % 480 < 160 ? 0.009 : 0;
        input.lookY = state.gate === 31 && tick % 480 < 100 ? -0.009 : 0;
        for (let i = 0; i < 20; i++) {
          activity.step(dt, input);
          input.pressed.clear();
        }
        state = activity.save();
        const change = previous !== state.gate;
        if (mode === 'switch' && change && state.gate === 23) resolution.configure(0);
        if (mode === 'switch' && change && state.gate === 42) resolution.configure(2);
        if (mode === 'switch' && state.fall?.time > 0.53 && !resumed) {
          activity.dispose();
          activity = await createRace(engine, { ...setup, restored: JSON.parse(JSON.stringify(state)) });
          check(JSON.stringify(activity.save()) === JSON.stringify(state), 'Checkpoint changed the fall');
          resumed = true;
        }
        previous = state.gate;
        if (!change && !state.fall && tick % 120 && !activity.result) continue;
        activity.render(state.fall ? 1 / 6 : 0.42);
        verify(activity, state, prefs.first, face, hair, head);
        views++;
        if (mode === 'switch' && state.time > 0 && (state.fall || change || tick % 720 === 0)) {
          switches++;
          if (Math.abs(state.f.roll) > 0.48) banks++;
          if (state.fall) catches++;
          prefs.first = !prefs.first;
          activity.render(0);
          verify(activity, state, prefs.first, face, hair, head);
        }
        if (mode === 'third' && state.time && !state.fall && ![17, 31].includes(state.gate)) {
          chase++;
          const y = tail.getWorldPosition(at).project(activity.camera).y;
          check(Math.abs(y) < 1, 'Tail out of chase view at gate ' + state.gate);
        }
        if (capture && mode !== 'switch') {
          const name = state.fall?.time > 0.75 ? 'fall' :
            [1, 2, 3, 7, 10, 28, 36, 50, 64, 71].includes(state.gate) && state.time - state.start >= 1.3 ?
              'gate-' + state.gate : '';
          if (name && !captured.has(name)) {
            captured.add(name);
            await window.flightShot(mode + '-' + name);
          }
        }
        if (!(views % 20)) await frame();
      }
      const { result } = activity;
      check(result?.won && result.rank > 0, 'Incomplete flight at ' + state.gate);
      check(saves >= 40 && cues.fall > 0 && cues.catch === cues.fall, 'Missing checkpoint or catch');
      check(cues.wing > 5 && cues.gate > 50, 'Missing rival or gate sounds');
      check(engine.renderer.getContext().getError() === 0, 'WebGL error');
      if (mode === 'switch') check(resumed && banks && catches, 'Failed to switch during a bank and recovery');
      activity.dispose();
      check([face, hair].every(part => part.layers.test(engine.lens.camera.layers)), 'Portrait left masked');
      check(scene.children.length === count && ridge.material === stone, 'Flight scenery leaked between races');
      return { result, cues, saves, views, switches, banks, catches, resumed, chase };
    }

    async function profile({ first, quality }) {
      resolution.configure(quality);
      resolution.resize();
      prefs.first = first;
      engine.cue = engine.checkpoint = () => {};
      const input = idleInput();
      input.held.add('follow');
      const activity = await createRace(engine, setup);
      input.pressed.add('skip');
      activity.step(dt, input);
      input.pressed.clear();
      const samples = [], draws = [], triangles = [];
      const { info } = engine.renderer;
      info.autoReset = false;
      let prior, remainder = 0;
      for (let i = 0; i <= 180; i++) {
        const now = await frame();
        const elapsed = i ? now - prior : 1000 / 60;
        prior = now;
        if (i > 30) samples.push(elapsed);
        info.reset();
        const delta = Math.min(0.1, elapsed / 1000);
        remainder += delta;
        while (remainder >= dt) {
          activity.step(dt, input);
          remainder -= dt;
        }
        activity.render(delta);
        draws.push(info.render.calls);
        triangles.push(info.render.triangles);
      }
      info.autoReset = true;
      check(engine.renderer.getContext().getError() === 0, 'WebGL error while profiling');
      activity.dispose();
      samples.sort((a, b) => a - b);
      const average = a => a.reduce((s, x) => s + x, 0) / a.length;
      return {
        first, quality, width: innerWidth, height: innerHeight, frames: samples.length,
        fps: +(1000 / average(samples)).toFixed(1), p95ms: +samples[Math.floor(0.95 * samples.length)].toFixed(2),
        calls: Math.round(average(draws)), triangles: Math.round(average(triangles))
      };
    }
    return { cross, profile };
  }, !!shots);
  if (!process.env.RACE_PROFILE_ONLY) {
    let reference;
    for (const mode of ['first', 'third', 'switch']) {
      const report = await checks.evaluate((suite, name) => suite.cross(name), mode);
      const { result, saves, cues } = report;
      if (reference) assert.deepEqual({ result, saves, cues }, reference);
      else reference = { result, saves, cues };
      console.log(kind, mode, JSON.stringify(report));
    }
  }
  for (const quality of [2, 0]) {
    if (!quality) await page.setViewportSize({ width: 915, height: 412 });
    for (const first of [false, true]) {
      const result = await checks.evaluate((suite, options) => suite.profile(options), { first, quality });
      console.log(kind, 'profile', JSON.stringify(result));
    }
  }
  assert.deepEqual([...errors], []);
} finally {
  await browser.close();
}
