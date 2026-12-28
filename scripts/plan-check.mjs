// Aim through the moving parchment and select the same rooms on touch.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, firefox, webkit } from 'playwright';

import { checkShortScreen, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.env.CAPTURES;
const name = process.env.BROWSER ?? 'chrome';
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});

try {
  if (out) await mkdir(out, { recursive: true });
  for (const touch of [false, true]) {
    const viewport = touch ? { width: 844, height: 390 } : { width: 1440, height: 900 };
    const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch && kernel !== firefox });
    const errors = [];
    page.setDefaultTimeout(16000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
    const wait = selector => page.locator(selector).waitFor();
    const click = key => {
      const item = page.locator('[data-key="' + key + '"]:visible');
      return touch ? item.tap() : item.click();
    };
    const snap = async label => {
      if (out) await page.screenshot({ path: join(out, label + (touch ? '-phone' : '') + '.jpg'), quality: 96 });
    };
    const plan = async () => page.evaluate(async () => {
      const { game } = await import('/src/main.ts');
      const { env, mission, atlas } = game.heist;
      const position = name => env.root.getObjectByName(name).position.x;
      return { ...mission.s.plan, revision: atlas.paper.material.map.version,
        blue: position('Approach counter'), brass: position('Return counter') };
    });
    const mark = async (x, z, legend = false) => {
      const [left, top] = await page.evaluate(async ([x, z, legend]) => {
        const { mapX, mapY } = await import('/src/heist/campus.ts');
        const { game } = await import('/src/main.ts');
        const u = (legend ? x : mapX(x)) / 1400, v = (legend ? z : mapY(z)) / 920;
        if (document.querySelector('#dialog.held-map')) {
          const { atlas, camera } = game.heist;
          const point = atlas.paper.position.clone().set(u - 0.5, 0.5 - v, 0);
          point.applyMatrix4(atlas.paper.matrixWorld).project(camera);
          return [(1 + point.x) * innerWidth / 2, (1 - point.y) * innerHeight / 2];
        }
        const r = document.querySelector('#vellum').getBoundingClientRect();
        return [r.left + u * r.width, r.top + v * r.height];
      }, [x, z, legend]);
      await (touch ? page.touchscreen.tap(left, top) : page.mouse.click(left, top));
      await page.waitForTimeout(280);
    };
    await page.goto(url);
    await click('challenges');
    await click('start/trial');
    await wait('#hud.stage-heist:not([hidden])');
    await page.waitForTimeout(920);
    await snap('table');
    const use = async key => {
      const { x, y } = await touchPoint(page, key);
      await page.touchscreen.tap(x, y);
    };
    await (touch ? use('use') : page.keyboard.press('e'));
    await wait('#dialog.pg-plan');
    if (touch) {
      await checkShortScreen(page, '#dialog.pg-plan');
      await click('roster');
      await wait('#dialog.pg-assign');
      await checkShortScreen(page, '#dialog.pg-assign');
      await click('back');
      await click('leads');
      await wait('#dialog.pg-leads');
      await checkShortScreen(page, '#dialog.pg-leads');
      await click('back');
    }
    await click('map');
    await wait('#dialog.pg-map');
    if (touch) await checkShortScreen(page, '#dialog.pg-map');
    await page.waitForTimeout(750);
    await snap('plan');
    assert.equal(await page.locator('#dialog.held-map').count(), touch ? 0 : 1);
    const still = await plan();
    await page.waitForTimeout(510);
    assert.equal((await plan()).revision, still.revision, 'An idle planning map was uploaded again');
    for (const [x, wing] of [[38, 'East'], [0, 'Centre'], [-40, 'West']]) {
      const before = await plan();
      await mark(x, 26);
      const state = await plan();
      assert.equal(state.entry, wing);
      if (before.entry !== wing) assert.ok(state.revision > before.revision, 'Approach stayed on the old map');
      assert.ok(Math.abs(state.blue - Math.sign(x) * 0.689) < 0.09);
      assert.ok(Math.abs(state.blue - state.brass) > 0.13);
    }
    const original = await plan();
    await mark(1240, 304, true);
    assert.notEqual((await plan()).entry, original.entry);
    await mark(-40, 26);
    await mark(1240, 457, true);
    assert.notEqual((await plan()).exit, original.exit);
    await click('exit');
    await page.waitForTimeout(280);
    await snap('route');
    await (touch ? use('view') : page.keyboard.press('v'));
    await wait('#dialog.pg-map:not(.held-map)');
    await page.waitForTimeout(450);
    await mark(40, -61);
    assert.equal((await plan()).entry, 'East');
    await snap('third');
    await click('plan');
    await click('deploy');
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    await (touch ? use('plan') : page.keyboard.press('m'));
    await wait('#dialog.pg-map');
    await page.waitForTimeout(440);
    const deployed = await plan();
    await page.waitForTimeout(510);
    assert.ok((await plan()).revision > deployed.revision, 'The live map stopped tracking the squad');
    await snap('deployed');
    await mark(0, -120);
    await wait('#dialog.pg-members');
    const dest = await page.evaluate(async () => {
      const { game } = await import('/src/main.ts');
      const { openFloor } = await import('/src/heist/space.ts');
      const { chamber } = await import('/src/heist/plan.ts');
      const s = game.heist.mission.s;
      const { x, z } = s.command.point;
      return { room: chamber(x, z)?.id, valid: openFloor(x, z, s.leaves) };
    });
    assert.deepEqual(dest, { room: 'office', valid: true });
    if (touch) await checkShortScreen(page, '#dialog.pg-members');
    await click('select/Liam');
    await wait('#dialog.pg-orders');
    if (touch) await checkShortScreen(page, '#dialog.pg-orders');
    await click('order/watch');
    await page.locator('#dialog').waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(name, touch ? 'touch' : 'desktop', 'Selected all three routes and gave a lookout order near the desk');
    await page.close();
  }
} finally {
  await browser.close();
}
