// Change presets through the actual settings menu on a local Vite build.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

import { gamepad, shortInsets, shortScreen, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname));
const name = process.env.BROWSER ?? 'chrome';
const touch = process.env.SHORT_SCREEN === '1';
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});

try {
  const viewport = touch ? shortScreen : { width: 1440, height: 900 };
  const deviceScaleFactor = touch ? 3 : 1;
  const page = await browser.newPage({ viewport, deviceScaleFactor, hasTouch: touch, isMobile: touch && kernel !== firefox });
  const pad = touch ? null : await gamepad(page);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 240)); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  const choose = async key => {
    const button = page.locator('#menu [data-key="' + key + '"]');
    if (touch) await button.tap();
    else await button.click();
  };
  const pause = async () => {
    if (!touch) return page.keyboard.press('p');
    const { x, y } = await touchPoint(page, 'pause');
    await page.touchscreen.tap(x, y);
  };
  const menu = name => page.waitForSelector('#menu.' + name + ':not([hidden])', { timeout: 45000 });
  await page.goto(url);
  if (touch) await page.addStyleTag({ content: shortInsets });
  await menu('title');
  await page.evaluate(async () => {
    const { game } = await import('/src/main.ts');
    const configure = game.resolution.configure.bind(game.resolution);
    const sample = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const render = game.engine.grade.render.bind(game.engine.grade);
    const changes = window.changes = [];
    game.resolution.configure = (...args) => {
      changes.push({ quality: args[0], loading: !document.querySelector('#curtain').hidden });
      configure(...args);
    };
    game.engine.grade.render = (...args) => {
      render(...args);
      const last = changes.at(-1);
      if (!last || last.visible !== undefined || game.page !== 'loading') return;
      const canvas = game.engine.renderer.domElement;
      sample.drawImage(canvas, 0, 0, 48, 30);
      const pixels = sample.getImageData(0, 0, 48, 30).data;
      last.visible = pixels.some((v, i) => i % 4 !== 3 && v > 60);
      last.width = canvas.width;
    };
  });
  const state = () => page.evaluate(async () => {
    const { game } = await import('/src/main.ts');
    return JSON.stringify(game.activity?.save() ?? null);
  });
  for (const scene of ['title', 'race', 'mats', 'heist']) {
    if (scene !== 'title') {
      await choose('practice');
      await choose('event/' + scene);
      await choose('start/practice');
      if (scene !== 'race') await choose('replace');
      await page.waitForSelector('#hud.stage-' + scene + ':not([hidden])', { timeout: 45000 });
      await pause();
      await menu('pause');
    }
    const before = await state();
    const camera = await page.evaluate(async () => {
      const { game } = await import('/src/main.ts');
      window.pausedMission = game.heist?.mission;
      return game.activity?.camera.uuid ?? null;
    });
    const samples = [], uniforms = [];
    for (const count of [4, 1, 1, 1, 1]) {
      await choose('settings');
      await choose('tab/Display');
      const start = await page.evaluate(async () => {
        window.changes.length = 0;
        return (await import('/src/main.ts')).game.prefs.quality;
      });
      const expected = (start + count) % 4;
      for (let i = 0; i < count; i++) await choose('option/quality');
      assert.deepEqual(await page.evaluate(() => window.changes), []);
      const back = page.locator('#menu [data-key="back"]');
      assert.equal((await back.innerText()).trim().toLowerCase(), expected === start ? 'back' : 'apply and return');
      if (touch) {
        const { x, y, width, height } = await back.boundingBox();
        assert.ok(x >= 62 && y >= 11 && x + width <= viewport.width - 62 && y + height <= viewport.height - 21,
          'Covered return button on ' + scene);
        await back.tap();
      } else if (expected % 2) await page.keyboard.press('Escape');
      else if (expected === 2) await pad.tap(1);
      else await back.click();
      await menu(scene === 'title' ? 'title' : 'pause');
      const changes = await page.evaluate(() => window.changes);
      const cap = [1240, 1640, 2100, 2880][expected];
      const width = Math.floor(viewport.width * Math.min(deviceScaleFactor, cap / viewport.width));
      assert.deepEqual(changes, expected === start ? [] : [{ quality: expected, loading: true, visible: true, width }]);
      assert.equal(await state(), before, 'Paused simulation changed in ' + scene);
      const resources = await page.evaluate(async () => {
        const { game } = await import('/src/main.ts');
        const { activity, heist } = game;
        const scene = activity?.scene;
        const mat = scene?.getObjectByName('Hand-stitched competition mat');
        const report = { camera: activity?.camera.uuid ?? null, mat: mat?.material.map.image.width ?? null };
        if (heist) {
          const { moon, pool, poolShadow } = heist.env;
          report.sameMission = window.pausedMission === heist.mission;
          report.ridges = game.engine.stage.world.ridges.filter(
            mesh => scene.getObjectByName(mesh.name)?.geometry === mesh.geometry).length;
          report.lights = pool.length;
          report.moon = moon.shadow.map.width;
          report.lantern = poolShadow.castShadow ? poolShadow.shadow.map.width : 0;
          report.beams = scene.getObjectByName('Moonlit dust').geometry.attributes.position.count;
          report.uniform = scene.getObjectByName('Rhiannon').getObjectByName('Uniform').geometry.attributes.position.count;
        }
        return report;
      });
      assert.equal(resources.camera, camera, 'Replaced live camera on ' + scene);
      if (scene === 'mats' || scene === 'heist') assert.equal(resources.mat, expected ? 2048 : 1024, scene + ' mat texture');
      if (scene === 'heist') {
        assert.equal(resources.sameMission, true);
        assert.equal(resources.ridges, 6, 'Heist windows still use discarded terrain');
        assert.equal(resources.lights, expected ? 6 : 4);
        assert.equal(resources.moon, [768, 1024, 2048, 3072][expected]);
        assert.equal(resources.lantern, [0, 512, 1024, 1536][expected]);
        assert.equal(resources.beams, 3 * (expected ? 12 : 7) * 25 * 9);
        uniforms[expected] = resources.uniform;
      }
      samples.push(...changes.map(r => r.quality));
    }
    if (scene === 'heist') {
      assert.equal(uniforms[1], uniforms[2]);
      assert.ok(uniforms[3] > uniforms[2], 'Cinema cadet uniform should use full geometry');
    }
    if (scene !== 'title') {
      await choose('resume');
      await page.waitForSelector('#hud.stage-' + scene + ':not([hidden])');
      await pause();
      await choose('home');
      await menu('title');
    }
    console.log(name, touch ? 'touch' : 'desktop', scene, 'quality', samples, 'passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
