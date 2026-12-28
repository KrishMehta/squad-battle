// Drive a full campaign on the browser's own animation clock. Supply only
// inputs and choices. Keep the production scheduling, drawing and saves.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

import { serve } from './serve.mjs';

const [url = 'http://127.0.0.1:5173/', view = 'first'] = process.argv.slice(2);
const name = process.env.BROWSER ?? 'chrome';
const phone = process.env.PHONE === '1';
const slowdown = Number(process.env.SLOWDOWN ?? 1);
assert.ok(Number.isFinite(slowdown) && slowdown >= 1);
assert.ok(['first', 'third', 'switch'].includes(view));
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});

const preview = process.env.RELEASE === '1' ? await serve() : null;
try {
  const viewport = phone ? { width: 844, height: 390 } : { width: 1440, height: 900 };
  const deviceScaleFactor = phone ? 3 : 1;
  const errors = [];
  const page = await browser.newPage({ viewport, hasTouch: phone, isMobile: phone && kernel !== firefox, deviceScaleFactor });
  if (slowdown > 1) {
    assert.equal(kernel, chromium, 'CPU slowdown requires a Chromium browser');
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    page.setDefaultTimeout(30000 * slowdown);
  }
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
    if (msg.type() === 'error' || msg.text().startsWith('QA ')) console.log(msg.text().slice(0, 500));
  });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  if (preview) {
    assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname));
    // Give only this local browser session access to the minified game instance.
    // The files in dist and the public build keep their original exports.
    const entry = new URL('/assets/squad-battle/build/index-*.mjs', preview.url);
    await page.route(entry.href, async route => {
      const response = await route.fetch();
      const code = await response.text();
      const instance = code.match(/getPropertyValue\([`'"]--shade[`'"]\)\s*&&\s*([\w$]+)\.init\(\)/)?.[1];
      assert.ok(instance, 'Missing game entry point in the release build');
      await route.fulfill({ response, body: code + '\nexport { ' + instance + ' as game };' });
    });
  }
  await page.goto(preview?.url ?? url);
  const click = key => {
    const button = page.locator('#menu [data-key="' + key + '"]');
    return phone ? button.tap() : button.click();
  };
  if (view !== 'switch') {
    await click('settings');
    await click('tab/Camera');
    for (const leg of view === 'first' ? ['race', 'mats'] : ['heist']) await click('view/' + leg);
    await click('back');
  }

  await page.evaluate(async ({ view, phone, url, release }) => {
    const load = path => import(new URL(path, url).href);
    const entry = release ? document.querySelector('script[type="module"][src*="/build/index-"]').src : '/src/main.ts';
    const [{ game }, { raceControls }, { matControls }, { heistPlayer }, { summarise, measureSwaps }, plan] = await Promise.all([
      load(entry), load('/scripts/race-player.mjs'), load('/scripts/mats-player.mjs'),
      load('/scripts/heist-player.ts'), load('/scripts/play-profile.mjs'), load('/src/heist/plan.ts')
    ]);
    const renderer = game.engine.renderer;
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL);
    const size = () => [gl.drawingBufferWidth, gl.drawingBufferHeight];
    const draw = game.draw.bind(game);
    const profile = window.runProfile = {};
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    let leg, pilot, input, left, previous, part, parts, ticks, selections, start, frames, pageName, cpu, swaps, settings, slow;
    const nextStage = () => {
      leg = game.run.leg;
      ticks = left = selections = slow = 0;
      previous = 0;
      cpu = 0;
      pageName = '';
      start = performance.now();
      frames = [];
      settings = [];
      parts = new Map();
      pilot = leg === 'heist' ? heistPlayer(() => game.heist.mission.s,
        { recon: true, lamps: true, readingWpm: 150 }) : null;
      const first = view === 'switch' ? leg === 'heist' : view === 'first';
      check(game.prefs.first === first, 'Unexpected view in ' + leg);
      if (phone) check(game.prefs.device === 'touch', 'Missing touch controls in ' + leg);
      swaps = view === 'switch' ? measureSwaps(game, plan.chamber, plan.props) : null;
      console.log('QA begin ' + leg + ' ' + view + ' ' + gpu);
    };
    game.controls.sample = () => {
      if (leg !== game.run.leg) nextStage();
      let frame;
      if (!left) {
        const state = pilot ? null : game.activity.save();
        swaps?.command(ticks, state);
        const cmd = pilot ? pilot.next().value : { ticks: 20,
          ...(leg === 'race' ? raceControls(state, 'ivory') : matControls(state)) };
        check(cmd, 'No controls before the end of ' + leg);
        left = cmd.ticks;
        frame = cmd.frame;
        if (cmd.choose) {
          // Some prompts can open and receive a response in one animation frame.
          game.drawGame();
          const button = document.querySelector('#dialog:not([hidden]) [data-key="' + cmd.choose + '"]');
          check(button && !button.disabled && button.offsetHeight, 'Missing choice ' + cmd.choose);
          button.scrollIntoView({ block: 'nearest' });
          button.click();
          selections++;
        }
        input = { x: cmd.x ?? 0, y: cmd.y ?? 0, held: new Set(cmd.held), pressed: new Set(cmd.pressed),
          lookX: cmd.dx ?? 0, lookY: cmd.dy ?? 0 };
      } else input.pressed.clear();
      swaps?.input(ticks, input, frame);
      left--;
      ticks++;
      if (ticks % 7200 === 0) {
        const last = summarise(frames.slice(-900));
        console.log('QA ' + leg + ' ' + (ticks / 120) + ' s · ' + last.fps + ' fps · p95 ' + last.p95 +
          ' ms · target ' + settings.at(-1)?.target + ' · quality ' + game.prefs.quality + ' · ' + size().join('x') + ' · ' +
          (game.heist?.mission.s.stage ?? game.activity.bout ?? 'flight'));
      }
      return input;
    };

    game.draw = dt => {
      if (!leg || game.page !== 'active' || game.run.leg !== leg) return draw(dt);
      const now = game.framesAt;
      const activity = game.activity;
      const last = settings.at(-1);
      const width = gl.drawingBufferWidth, height = gl.drawingBufferHeight;
      const quality = game.prefs.quality;
      const target = game.prefs.device === 'touch' ? 30 : game.resolution.cadence.target;
      if (!last || last.target !== target || last.quality !== quality || last.width !== width || last.height !== height) {
        settings.push({ ticks, target, quality, width, height });
      }
      const label = game.heist?.mission.s.stage ?? (leg === 'race' ? 'flight' : 'bout-' + activity.bout);
      if (!parts.has(label)) parts.set(label, { data: [], quality, resolution: [width, height] });
      part = parts.get(label);
      if (previous && now > previous) {
        if (now - previous > 34 && (++slow <= 8 || now - previous > 50)) {
          console.log('QA slow ' + leg + ' ' + (ticks / 120).toFixed(2) + ' s · ' +
            (now - previous).toFixed(1) + ' ms · last draw ' + cpu.toFixed(1) + ' ms · ' + pageName);
        }
        frames.push(now - previous);
        part.data.push(now - previous);
      }
      swaps?.frame(previous ? now - previous : 0);
      previous = now;
      part.endQuality = quality;
      part.endResolution = [width, height];
      const s = game.heist?.mission.s;
      pageName = [label, s?.page, s?.file].filter(Boolean).join(' ');
      const frameStart = performance.now();
      draw(dt);
      cpu = performance.now() - frameStart;
      check(activity.camera.matrixWorld.elements.every(Number.isFinite), 'Invalid camera');
      if (!activity.result) return;
      const windows = {};
      for (const [id, { data, ...rest }] of parts) {
        if (data.length) windows[id] = { ...rest, ...summarise(data) };
      }
      const wall = (performance.now() - start) / 1000;
      if (phone) check(game.prefs.device === 'touch', 'Lost touch controls in ' + leg);
      const result = { outcome: activity.result, ticks, selections, wall, performance: {
        gpu, adaptive: game.options.adaptive, ...summarise(frames), settings, windows } };
      if (swaps) result.transitions = swaps.result();
      profile[leg] = result;
      console.log('QA completed ' + leg + ' ' + result.performance.fps + ' fps · ' + wall.toFixed(2) +
        ' s elapsed · ' + ticks + ' simulation ticks');
    };
  }, { view, phone, url, release: !!preview });
  const until = async selector => {
    const state = await page.waitForSelector(selector + ', #menu.error, #menu.pause', { timeout: 3600000 });
    assert.ok(await state.evaluate((element, sel) => element.matches(sel), selector), 'Unexpected interruption ' + errors.join(' '));
  };
  await click('begin');
  await until('#menu.result');
  await click('advance');
  await until('#menu.departure');
  await until('#menu.result');
  await click('board');
  const report = await page.evaluate(() => window.runProfile);
  const book = await page.evaluate(() => JSON.parse(localStorage.getItem('squad-battle.v1')));
  console.log(JSON.stringify({ browser: name, version: browser.version(), release: !!preview, viewport, deviceScaleFactor, slowdown, view, ...report }));
  for (const leg of ['race', 'mats', 'heist']) {
    assert.ok(report[leg].outcome.won);
    assert.ok(report[leg].wall + 0.1 >= report[leg].ticks / 120);
    assert.ok(report[leg].performance.frames > report[leg].wall * 10);
    if (view === 'switch') {
      const transitions = report[leg].transitions;
      assert.ok(transitions.count > 50 && transitions.frames > transitions.count);
      if (leg === 'heist') assert.ok(transitions.actions.includes('lean') && transitions.actions.includes('rolling'));
    }
  }
  assert.equal(book.slots.story.standings[0].id, 19);
  assert.ok(book.slots.story.finished);
  assert.equal(book.history.length, 3);
  assert.deepEqual(errors, []);
} finally {
  preview?.server.close();
  await browser.close();
}
