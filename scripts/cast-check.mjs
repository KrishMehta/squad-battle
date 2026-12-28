// Run with Vite active using node scripts/cast-check.mjs http://127.0.0.1:5173.
// Set CAST_SHOTS to an output folder. CAST_TOUCH=1 checks a coarse pointer
// and the low-detail settings at a landscape phone viewport.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, webkit } from 'playwright';

const url = new URL('/__cast', process.argv[2] ?? 'http://127.0.0.1:5173/');
const shots = process.env.CAST_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const touch = !!process.env.CAST_TOUCH;
const browser = process.env.CAST_BROWSER === 'webkit' ? await webkit.launch() :
  await chromium.launch({
    channel: process.env.CAST_BROWSER === 'chromium' ? undefined : 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });
try {
  const page = await browser.newPage({
    viewport: touch ? { width: 895, height: 415 } : { width: 1280, height: 720 },
    isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1
  });
  const errors = new Set();
  const record = error => errors.add(String(error).slice(0, 500));
  page.on('pageerror', record);
  page.on('console', item => { if (item.type() === 'error') record(item.text()); });
  page.on('response', res => { if (res.status() >= 400) record(res.status() + ' ' + res.url()); });
  await page.route(url.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">' +
      '<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'
  }));
  await page.exposeFunction('saveCast', name => shots && page.screenshot({
    path: join(shots, name + '.jpg'), type: 'jpeg', quality: 96, scale: 'css'
  }).then(() => undefined));
  await page.goto(url.href);
  const results = await page.evaluate(async ({ shots, bench, recon }) => {
    const [{ createEngine, preferences }, { idleInput }, { createHeist }, { heistPlayer }, { openFloor }] =
      await Promise.all([import('/src/engine.ts'), import('/src/contracts.ts'), import('/src/heist/index.ts'),
        import('/scripts/heist-player.ts'), import('/src/heist/space.ts')]);
    const prefs = preferences();
    const engine = await createEngine(document.querySelector('canvas'), prefs);
    const game = await createHeist(engine, { mode: 'story', difficulty: 'standard', seed: 8, rider: 0 });
    const { scene } = game.env;
    const { s } = game.mission;
    const root = scene.getObjectByName('Watch and squad');
    const cast = name => root.getObjectByName(name);
    const at = (actor, bone) => actor.getObjectByName(bone).getWorldPosition(actor.position.clone());
    const check = (ok, info) => { if (!ok) throw Error(info); };
    const ms = x => Math.round(x * 10) / 10;
    const stats = { quality: prefs.quality, shots: 0, positions: 0, audience: 0, support: '', frames: {} };
    const keys = idleInput();
    function verify(label) {
      for (const actor of root.children) {
        if (!actor.visible || !actor.getObjectByName('Head')) continue;
        check(openFloor(actor.position.x, actor.position.z, s.leaves, 0.198), label + ' blocked ' + actor.name);
        const head = at(actor, 'Head');
        check(head.distanceTo(actor.position) < 2.2, label + ' detached head ' + actor.name);
        for (const k of ['L', 'R']) {
          const reach = at(actor, 'Shoulder' + k).distanceTo(at(actor, 'Tips' + k));
          check(reach < 1, label + ' detached hand ' + actor.name + ' ' + reach);
        }
        stats.positions++;
      }
      const crowd = cast('Battle Brief audience');
      check(crowd.visible === (s.stage === 'present'), label + ' audience visibility');
      if (s.stage === 'present') {
        if (label === 'objection' || label === 'testimony') {
          const liam = cast('Liam');
          const head = at(liam, 'Head');
          const hand = at(liam, 'FingersR');
          check(liam.visible && liam.position.x > 32, 'Witness stayed in the row');
          check(label === 'objection' ? hand.y > head.y : hand.y < head.y, 'Witness missed his cue');
          head.project(game.camera);
          const sheet = scene.getObjectByName('Held document');
          check(sheet.visible && Math.abs(head.x) < 0.94 && Math.abs(head.y) < 0.91, 'Witness or map out of view');
          const top = sheet.localToWorld(sheet.position.clone().set(0, 0.5, 0)).project(game.camera);
          if (!prefs.first) check(head.y > top.y, 'Chart covers the witness');
        }
        stats.audience = crowd.children.reduce((n, m) => n + m.count, 0);
        check(stats.audience > 50, 'Empty benches');
        for (let i = 0; i < 4; i++) {
          const prop = cast('Competing submission ' + i);
          check(prop.parent.visible === (i === s.part), 'Wrong speaker for ' + label);
          if (i !== s.part) continue;
          const world = at(prop.parent, prop.name);
          const pos = world.clone().project(game.camera);
          check(Math.max(Math.abs(pos.x), Math.abs(pos.y)) < 1, label + ' prop out of shot');
          for (const side of ['L', 'R']) {
            const d = at(prop.parent, 'Fingers' + side).distanceTo(world);
            check(d > 0.075 && d < 0.301, label + ' grip missed prop ' + d);
          }
        }
      }
      if (label === 'table') {
        for (const [name, key] of [['Imogen', 'TipsL'], ['Nadine', 'TipsR'], ['Quinn', 'TipsL']]) {
          const p = at(cast(name), key);
          check(Math.abs(p.x) < 2.1 && Math.abs(p.z - 99) < 1.275 && p.y > 0.89 && p.y < 0.95,
            name + ' missed table ' + p.toArray().join(', '));
        }
      }
      if (s.folding) {
        check(cast(s.support).visible, 'Helper lost during roll');
        stats.support = s.support;
        const onWall = scene.getObjectByName('Military map').visible;
        const inHand = scene.getObjectByName('Military chart roll').visible;
        check(onWall !== inHand, label + ': the chart must pass directly from the wall to the hands');
        if (label === 'grip-1') {
          const chart = scene.getObjectByName('Military map').position;
          const f = (2.6 - s.folding) / 2.06;
          const seam = chart.z + (s.player.z > chart.z ? -1 : 1) * 2.22 * (1 - f * f * (3 - 2 * f));
          for (const side of ['L', 'R']) {
            const hand = at(cast(s.support), 'Fingers' + side);
            const gap = Math.hypot(hand.x - (chart.x - 0.153), hand.z - seam);
            check(gap < 0.089, s.support + ' missed the roll by ' + gap);
          }
        }
      }
    }
    async function inspect(label) {
      const original = JSON.stringify(s);
      for (const first of [true, false]) {
        prefs.first = first;
        for (let i = 0; i < 5; i++) game.render(0.078);
        check(original === JSON.stringify(s), label + ' render modified the mission');
        verify(label);
        const key = label + (first ? '-first' : '-third');
        if (shots) { await window.saveCast(key); stats.shots++; }
        if (!bench || !['table', 'speaker-1'].includes(label)) continue;
        const times = [], cpu = [];
        let last;
        for (let i = 0; i < 90; i++) {
          const now = await new Promise(resolve => requestAnimationFrame(resolve));
          const start = performance.now();
          game.render(1 / 60);
          if (i >= 12) {
            times.push(now - last);
            cpu.push(performance.now() - start);
          }
          last = now;
        }
        const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
        const p95 = times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)];
        stats.frames[key] = { fps: ms(1000 / mean(times)), ms95: ms(p95), cpu: ms(mean(cpu)) };
      }
    }

    // Use the actual controller and mission clocks. Between captures the
    // simulation may run ahead, including while passing the two brass pins.
    const pilot = heistPlayer(() => s, recon ? { recon, lamps: true, readingWpm: 150 } :
      { route: 'east', style: 'quiet', exit: 'same', diversion: true });
    const select = ['table', 'roster', 'speaker-0', 'speaker-1', 'speaker-2', 'speaker-3', 'reveal', 'objection', 'decision'];
    const samples = [1.89, 1.19, 0.78, 0.55, 0.49, 0.21, 0.055];
    let roll = 0, testified = false;
    for (const cmd of pilot) {
      if (cmd.choose) game.choose(cmd.choose);
      keys.held = new Set(cmd.held);
      keys.pressed = new Set(cmd.pressed);
      keys.x = cmd.x ?? 0;
      keys.y = cmd.y ?? 0;
      keys.lookX = cmd.dx ?? 0;
      keys.lookY = cmd.dy ?? 0;
      for (let i = 0; i < cmd.ticks && s.won == null; i++) {
        game.step(1 / 120, keys);
        keys.pressed.clear();
        const reply = s.recon.appeals?.[0];
        if (reply && !testified && s.elapsed - reply.answered > 1.4) {
          await inspect('testimony');
          testified = true;
        }
        if (s.folding && s.folding < samples[roll]) await inspect('grip-' + roll++);
        if (s.carrying && roll === samples.length) { await inspect('rolled'); roll++; }
      }
      if (select.includes(cmd.frame)) await inspect(cmd.frame);
      if (s.won != null) break;
    }
    if (recon) check(testified, 'The witness was never called');
    check(s.won && roll === samples.length + 1, 'Expected a completed map submission with a helper');
    game.dispose();
    check(!root.parent && !root.children.length && !scene.getObjectByName('Watch and squad'), 'Cast retained');
    return stats;
  }, { shots: !!shots, bench: !!process.env.CAST_BENCH, recon: !!process.env.CAST_RECON });
  console.log(results);
  assert.deepEqual([...errors], []);
} finally {
  await browser.close();
}
