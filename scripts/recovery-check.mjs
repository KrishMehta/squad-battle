// Build once, then test interrupted loads and context loss in a disposable
// browser profile on a private loopback server. No live requests are modified.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

import { serve } from './serve.mjs';

const name = process.env.BROWSER ?? 'chrome';
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});
const { server, url } = await serve();
const namespace = 'squad-battle.v1';
const terrain = '**/build/terrain-*.bin';
const viewport = { width: 1240, height: 775 };
let page = await browser.newPage({ viewport });
const wait = selector => page.locator(selector).waitFor({ timeout: 30000 });
const click = key => page.locator('#menu [data-key="' + key + '"]').click();
const title = () => wait('#menu.title:not([hidden])');
const heist = () => wait('#hud.stage-heist:not([hidden])');
const saved = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), namespace);
const abort = route => route.abort('connectionreset');
const errors = [];
page.on('pageerror', err => errors.push(err.message));

try {
  // A response can end with HTTP 200 despite missing a tail of the file.
  let attempts = 0, fonts = 0;
  await page.route(terrain, async route => {
    if (++attempts > 1) return route.continue();
    await route.fulfill({ status: 200, body: Buffer.alloc(168), contentType: 'application/octet-stream' });
  });
  await page.route('**/*.woff2', route => { fonts++; return abort(route); });
  await page.goto(url);
  await title();
  assert.equal(attempts, 2);
  assert.ok(fonts);
  await page.unrouteAll({ behavior: 'wait' });
  console.log('Recovered from a partial terrain pack and missing fonts');

  await page.evaluate(() => localStorage.setItem('other-game', 'unchanged'));
  await click('challenges');
  await click('start/trial');
  await heist();
  await page.keyboard.press('e');
  await wait('#dialog.pg-plan');
  await page.locator('#dialog [data-key="deploy"]').click();
  await page.keyboard.press('f');
  await page.keyboard.press('v');
  await wait('#notice.on');
  await page.keyboard.down('w');
  await page.waitForTimeout(700);
  await page.keyboard.up('w');
  const lost = await page.evaluate(() => {
    const gl = document.querySelector('#world').getContext('webgl2');
    const ext = gl.getExtension('WEBGL_lose_context');
    ext?.loseContext();
    return !!ext;
  });
  if (lost) {
    await wait('#menu.error');
    // An orientation change must leave the recovery controls usable.
    await page.setViewportSize({ width: 844, height: 390 });
    await wait('#menu.error [data-key="reload"]:visible');
    await page.setViewportSize(viewport);
  } else {
    await page.keyboard.press('p');
    await wait('#menu.pause');
  }
  const snapshot = await saved();
  const run = snapshot.slots.trial;
  assert.ok(run.resume.plan.set && run.resume.player.flame);
  assert.equal(snapshot.options.views.heist, false);
  assert.ok(run.resume.elapsed > run.checkpoint.elapsed);
  console.log(lost ? 'Saved a live mission on graphics context loss' : 'Context loss unavailable, saved on pause');

  for (const pattern of ['**/build/index-*.mjs', '**/build/style-*.css']) {
    await page.route(pattern, abort);
    await page.reload();
    await wait('#boot a');
    assert.deepEqual(await saved(), snapshot);
    await page.unroute(pattern, abort);
  }
  await page.route(terrain, abort);
  await page.locator('#boot a').click();
  await wait('#menu.error');
  assert.deepEqual(await saved(), snapshot);
  await page.unroute(terrain, abort);
  await click('reload');
  await title();
  console.log('Recovered from missing entry code, stylesheet and two failed terrain requests');

  const resume = async () => {
    await click('slots');
    await click('load/trial');
  };
  // Keep the save but start with a cold HTTP cache. WebKit can otherwise
  // reuse the immutable heist module across reloads before the route fires.
  const storageState = await page.context().storageState();
  await page.close();
  page = await browser.newPage({ viewport, storageState });
  page.on('pageerror', err => errors.push(err.message));
  let blocked = 0;
  await page.route('**/build/heist-*.mjs', route => { blocked++; return abort(route); });
  await page.goto(url);
  await title();
  await resume();
  await wait('#menu.error, #hud.stage-heist:not([hidden])');
  assert.ok(blocked > 0, 'The stage import never reached the network');
  await wait('#menu.error');
  assert.deepEqual(await saved(), snapshot);
  await page.unrouteAll({ behavior: 'wait' });
  await click('reload');
  await title();
  await resume();
  await heist();
  await page.keyboard.press('p');
  await wait('#menu.pause');
  const restored = (await saved()).slots.trial;
  assert.equal(restored.seed, run.seed);
  assert.equal(restored.resume.player.flame, true);
  assert.deepEqual(restored.resume.plan, run.resume.plan);
  assert.ok(restored.resume.elapsed >= run.resume.elapsed);
  assert.deepEqual(restored.checkpoint, run.checkpoint);
  assert.equal(await page.evaluate(() => localStorage.getItem('other-game')), 'unchanged');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).sort()), ['other-game', namespace]);
  console.log('Restored the active heist, checkpoint, flame and view after a failed stage import');

  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Blocked for this test', 'SecurityError'); }
  }));
  await page.reload();
  await title();
  await wait('#notice.on');
  assert.match(await page.locator('#notice').textContent(), /storage is unavailable/);
  await click('begin');
  await wait('#hud.stage-race:not([hidden])');
  await page.keyboard.press('p');
  await wait('#menu.pause');
  assert.match(await page.locator('#menu').innerText(), /session|storage/i);
  assert.deepEqual(errors, []);
  console.log('Played with blocked storage, retaining in-session progress in ' + name);
} finally {
  await browser.close();
  server.close();
}
