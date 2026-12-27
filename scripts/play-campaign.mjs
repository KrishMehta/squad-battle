// A full run from the title in a local development build. Speed up simulation
// between renders and take input from the same controllers as the stage tests.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, firefox, webkit } from 'playwright';

import { shortInsets, shortScreen, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const view = process.argv[3] ?? 'switch';
const env = process.env;
const name = env.BROWSER ?? 'chrome';
const out = env.CAPTURES;
const compact = env.SHORT_SCREEN === '1';
const touch = compact || env.PHONE === '1';
const recon = env.RECON === 'private' ? 'private' : env.RECON === '1';
const lose = env.ENTRY === 'steel' && !recon;
const frames = env.PROFILE ?? '';
assert(!frames || ['sample', 'all'].includes(frames));
assert(!out || !frames, 'Measure frames in a separate run without screenshots');
const deviceScaleFactor = Number(env.DPR ?? 1);
const slowdown = Number(env.SLOWDOWN ?? 1);
assert.ok(Number.isFinite(deviceScaleFactor) && deviceScaleFactor > 0);
assert.ok(Number.isFinite(slowdown) && slowdown >= 1);
const viewport = compact ? shortScreen : touch ? { width: 844, height: 390 } : { width: 1440, height: 900 };
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});

try {
  assert.ok(['first', 'third', 'switch'].includes(view));
  if (out) await mkdir(out, { recursive: true });
  const errors = [];
  const page = await browser.newPage({ viewport, deviceScaleFactor, hasTouch: touch, isMobile: touch && kernel !== firefox });
  if (slowdown > 1) {
    assert.equal(kernel, chromium, 'CPU slowdown requires a Chromium browser');
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  }
  page.setDefaultTimeout(30000 * slowdown);
  page.on('pageerror', msg => { errors.push(msg.toString()); console.log(msg); });
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 500));
    if (msg.type() === 'error' || msg.text().startsWith('QA ')) console.log(msg.text().slice(0, 500));
  });
  page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
  const capture = async id => {
    if (out) await page.screenshot({ path: join(out, id + '.jpg'), type: 'jpeg', quality: 95, scale: 'css' });
  };
  await page.exposeFunction('saveImage', capture);
  if (touch) await page.exposeFunction('tapChoice', (x, y) => page.touchscreen.tap(x, y));
  await page.exposeFunction('tapCamera', async () => {
    const { x, y } = await touchPoint(page, 'view');
    await page.touchscreen.tap(x, y);
  });
  const choose = async key => {
    const button = page.locator('#menu [data-key="' + key + '"]');
    await (touch ? button.tap() : button.click());
  };
  await page.goto(url);
  if (compact) await page.addStyleTag({ content: shortInsets });
  await page.waitForSelector('#menu.title:not([hidden])');
  await page.waitForTimeout(645);
  await capture('title');
  // Only intercept the app's recurring frame callback. Engine preparation,
  // resource loading and all page changes still use the browser clock.
  await page.evaluate(async () => {
    const { game } = await import('/src/main.ts');
    const schedule = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => fn === game.frame ? 0 : schedule(fn);
    await new Promise(schedule);
  });
  if (view !== 'switch') {
    await choose('settings');
    await choose('tab/Camera');
    for (const leg of view === 'first' ? ['race', 'mats'] : ['heist']) await choose('view/' + leg);
    await choose('back');
  }
  await choose('begin');
  const report = { browser: name, view, viewport, deviceScaleFactor, slowdown, recon, frames, line: env.LINE ?? 'red' };
  for (const stage of ['race', 'mats', 'heist']) {
    await page.waitForSelector('#hud.stage-' + stage + ':not([hidden])');
    const result = await page.evaluate(async params => {
      const { stage, view, take, route, read, line, recon, frames, touch, readingWpm } = params;
      const [{ game }, { raceControls }, { matControls }, { heistPlayer }, { chamber, props }, { profile, actionChecks, observeHead }] = await Promise.all([
        import('/src/main.ts'), import('/scripts/race-player.mjs'), import('/scripts/mats-player.mjs'),
        import('/scripts/heist-player.ts'), import('/src/heist/plan.ts'), import('/scripts/play-profile.mjs')
      ]);
      const activity = game.activity, operation = game.heist?.mission.s;
      const isRace = stage === 'race', isMats = stage === 'mats';
      const check = (v, text) => { if (!v) throw Error(stage + ' ' + text); };
      const frame = () => new Promise(requestAnimationFrame);
      const pov = () => game.prefs.first ? 'first' : 'third';
      check(game.run.leg === stage && (view === 'switch' || pov() === view), 'starting view ' + pov());
      const captured = new Set();
      let ticks = 0, swaps = 0, renderings = 0, selections = 0, nextSwitch = 7 * 120;
      let last = 0, lastShot = -1, roll = false, escaped = false;
      function draw(dt) {
        // Account for real seconds passed in the notice layer even though the
        // app's normal callback is held between capture points.
        if (game.toast > 0 && (game.toast -= dt) <= 0) document.querySelector('#notice').classList.remove('on');
        game.draw(Math.min(dt, 0.1));
        renderings++;
        check(activity.camera.matrixWorld.elements.every(Number.isFinite), 'invalid camera');
        last = ticks;
      }
      async function snap(label) {
        if (!take || !label || captured.has(label) || activity.result) return;
        captured.add(label);
        const state = JSON.stringify(activity.save());
        for (let i = 0; i < 5; i++) draw(0.082);
        check(JSON.stringify(activity.save()) === state, 'render changed simulation at ' + label);
        await frame();
        await window.saveImage(stage + '-' + label + '-' + pov());
        lastShot = ticks;
      }
      const perf = profile(game, frames, draw);
      const shadows = !frames && view !== 'third' ?
        observeHead(game.engine.renderer, (await import('/src/eyes.ts')).HEAD_SHADOW_LAYER) : null;
      const checked = new Set();
      const pilot = operation ? heistPlayer(() => operation, { recon, lamps: params.lamps, readingWpm, route, style: 'quiet', exit: params.exit, read, watchValve: params.watchValve,
        diversion: route === 'east' }) : null;
      const swap = async () => {
        const state = JSON.stringify(activity.save());
        const before = pov();
        if (touch) {
          game.drawGame();
          await window.tapCamera();
          check(game.prefs.device === 'touch', 'touch controls changed');
        } else {
          document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV', bubbles: true }));
          document.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV', bubbles: true }));
        }
        check(before !== pov(), 'no switch at ' + ticks);
        check(state === JSON.stringify(activity.save()), 'swap changed simulation');
        swaps++;
        nextSwitch = ticks + 9 * 120;
      };
      while (!activity.result && ticks < 120 * 3600) {
        const snapBefore = operation ? null : activity.save();
        const here = operation && chamber(operation.player.x, operation.player.z);
        if (view === 'switch') {
          const flags = actionChecks(snapBefore, operation, here, props);
          const action = Object.keys(flags).find(k => flags[k] && !checked.has(k));
          if (action || ticks >= nextSwitch) {
            if (action) checked.add(action);
            await swap();
          }
        }
        if (frames) perf.see(ticks, snapBefore, operation, here);
        const cmd = pilot ? pilot.next().value : { ticks: 20, ...(isRace ? raceControls(snapBefore, line) : matControls(snapBefore)) };
        check(cmd, 'pilot ended early');
        if (cmd.choose) {
          game.drawGame();
          if (take && !['inspect', 'compare'].includes(operation.page)) await snap('page-' + operation.page);
          const button = document.querySelector('#dialog:not([hidden]) [data-key="' + cmd.choose + '"]');
          check(button && !button.disabled && button.offsetHeight, 'missing choice ' + cmd.choose + ' in ' + operation.page);
          if (touch) {
            // A DOM click can reach a button that is covered by a sticky row or a browser toolbar.
            const centre = () => {
              const { x, y, width, height } = button.getBoundingClientRect();
              return [x + width / 2, y + height / 2];
            };
            if (!button.contains(document.elementFromPoint(...centre()))) {
              check(['notes', 'compare'].includes(operation.page), 'Clipped ' + cmd.choose + ' in ' + operation.page);
              button.scrollIntoView({ block: 'center' });
              await frame();
            }
            const point = centre();
            check(button.contains(document.elementFromPoint(...point)), 'Covered ' + cmd.choose);
            await window.tapChoice(...point);
          } else {
            button.scrollIntoView({ block: 'nearest' });
            button.click();
          }
          selections++;
        }
        const input = { x: cmd.x ?? 0, y: cmd.y ?? 0, held: new Set(cmd.held), pressed: new Set(cmd.pressed),
          lookX: cmd.dx ?? 0, lookY: cmd.dy ?? 0 };
        const lean = view === 'switch' && cmd.frame === 'in-office';
        for (let i = 0; i < cmd.ticks && !activity.result; i++) {
          if (lean) {
            if (i < 60) input.held.add('left');
            else input.held.delete('left');
            if (i === 38 && Math.abs(operation.player.lean) > 0.65 && !checked.has('lean')) {
              await swap();
              checked.add('lean');
            }
          }
          game.step(input);
          ticks++;
          input.pressed.clear();
          if (!activity.result && perf.active) {
            if (perf.due(ticks)) await perf.render(ticks);
          } else if (!activity.result && ticks - last >= (operation ? 112 : 184)) {
            draw((ticks - last) / 120);
            if (renderings % 28 === 0) await frame();
          }
          if (take && operation) {
            const { line, passAt, time } = operation;
            if (line.spoken === 'relief' && line.age > 1.05 && line.age < 1.07) await snap('rumour');
            if (passAt != null && time - passAt > 0.87 && time - passAt < 0.89) await snap('pass');
          }
          if (operation?.folding > 0 && !roll && operation.folding < 1.32) {
            roll = true;
            await snap('grip');
          }
        }
        if (!take) continue;
        if (isRace && snapBefore && [2, 7, 15, 25, 36, 42, 52, 60, 66].includes(snapBefore.gate)) {
          await snap('gate-' + snapBefore.gate);
        } else if (isMats && snapBefore) {
          const [us, rival] = snapBefore.players;
          if (snapBefore.phase === 'fight' && Math.hypot(us.x - rival.x, us.z - rival.z) < 1.27) {
            await snap((us.move === 'heavy' ? 'heavy' : rival.move === 'strike' ? 'counter' : 'bout') + '-' + snapBefore.bout);
          }
          if (['tie', 'pin', 'throw'].includes(snapBefore.phase)) await snap(snapBefore.phase);
        } else if (operation) {
          const p = operation.player, room = chamber(p.x, p.z);
          if (cmd.frame) await snap(cmd.frame);
          if (!operation.page && ticks - lastShot > 350 && room && !operation.carrying && operation.plan.set) await snap(room.id);
          if (!escaped && operation.carrying && room?.id === 'gallery') {
            escaped = true;
            await snap('escape');
          }
        }
      }
      check(activity.result, 'timeout');
      const outcome = activity.result;
      draw(1 / 60);
      console.log('QA ' + stage + ' ' + JSON.stringify(outcome));
      const performance = perf.result();
      if (performance) console.log('QA ' + stage + ' ' + performance.fps + ' fps / ' + performance.frames + ' frames');
      if (view === 'switch') console.log('QA swaps ' + [...checked].join(' '));
      const head = shadows?.();
      if (head) check(head.Face && head.Hair, 'Missing first-person head shadow');
      return { outcome, swaps, renderings, selections, ticks, captures: captured.size, checked: [...checked], performance, head };
    }, { stage, view, take: !!out, route: env.ENTRY ?? 'east', read: !!env.READ, touch, frames,
      exit: env.EXIT ?? 'same', watchValve: env.WATCH_VALVE === '1',
      recon, lamps: env.LAMPS === '1', line: report.line, readingWpm: Number(env.WPM ?? 180) });
    report[stage] = result;
    if (stage === 'race') {
      await page.waitForSelector('#menu.result');
      if (out) await page.waitForTimeout(500);
      await capture('race-results');
      await choose('advance');
    }
  }
  assert.equal(report.heist.outcome.won, !lose);
  if (!lose) {
    await page.waitForSelector('#menu.departure');
    await page.evaluate(async () => {
      const { game } = await import('/src/main.ts');
      for (let i = 0; i < 109; i++) {
        game.draw(0.1);
        if (i === 16 || i === 84) await window.saveImage('departure-' + i);
      }
    });
  }
  await page.waitForSelector('#menu.result');
  await page.waitForTimeout(500);
  await capture(lose ? 'loss' : 'victory');
  await choose('board');
  await page.waitForTimeout(500);
  await capture('standings');
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('squad-battle.v1')));
  assert.equal(book.slots.story.standings[0].id, lose ? 12 : 19);
  assert.ok(book.slots.story.finished);
  if (report.heist.outcome.stats.some(([key, value]) => key === 'Submission' && value === 'Classified military map')) {
    assert.deepEqual(book.slots.story.earlier.map(s => s.stage), ['study', 'infiltration', 'scout']);
  }
  assert.equal(book.history.length, 3);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
