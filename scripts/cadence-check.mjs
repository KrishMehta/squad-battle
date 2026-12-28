// Simulate a browser cap while drawing the heist on a real WebGL context.
// The imposed schedule tests resolution decisions. Use play-live for FPS.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname));
const name = process.env.BROWSER ?? 'chrome';
const delay = process.env.GPU_DELAY === '1';
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 240)); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto(url);
  for (const key of ['settings', 'tab/Camera', 'view/heist', 'back', 'challenges', 'start/trial']) {
    await page.locator('#menu [data-key="' + key + '"]').click();
  }
  await page.waitForSelector('#hud.stage-heist:not([hidden])', { timeout: 45000 });
  const phases = [['normal', 60, 2], ['cap', 30, 18], ['lifted', 60, 3]];
  if (delay) phases.push(['busy', 30, 10]);
  else if (!process.env.CAP_ONLY) phases.push(['slow', 24, 16], ['recovery', 60, 50]);
  const results = await page.evaluate(async phases => {
    const { game } = await import('/src/main.ts');
    if (!game.options.adaptive || game.prefs.first) throw Error('Expected adaptive resolution and chase view');
    const { domElement: canvas } = game.engine.renderer;
    const sampleImage = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const raw = window.requestAnimationFrame.bind(window);
    let time = game.framesAt, due = 0, index = 0, count = 0;
    const samples = {};
    if (phases.some(([name]) => name === 'busy')) {
      // Use the same 30 Hz interval twice. Withhold the first GPU reply
      // during the cap, then withhold both while the GPU appears busy.
      const gl = game.engine.renderer.getContext();
      const wait = gl.clientWaitSync.bind(gl);
      const seen = new WeakMap();
      gl.clientWaitSync = (fence, flags, timeout) => {
        const label = phases[index]?.[0];
        const result = wait(fence, flags, timeout);
        if (!['cap', 'busy'].includes(label)) return result;
        const count = seen.get(fence) ?? 0;
        if (count > 1 || timeout !== 0) throw Error('Excessive GPU polling');
        seen.set(fence, count + 1);
        const key = count ? 'retries' : 'attempts';
        samples[label][key] = (samples[label][key] ?? 0) + 1;
        return label === 'busy' || !count ? gl.TIMEOUT_EXPIRED : result;
      };
    }
    return new Promise((resolve, reject) => {
      // Limit only the game callback. Browser timers, CPU and GPU work
      // and the high resolution clock continue to run normally.
      window.requestAnimationFrame = callback => {
        if (callback !== game.frame) return raw(callback);
        return raw(function tick(now) {
          if (index === phases.length) return;
          if (game.page !== 'active') return reject(Error('Unexpected screen ' + game.page));
          if (now + 3 < due) return raw(tick);
          const [label, hz, seconds] = phases[index];
          const interval = 1000 / hz;
          due = Math.max(due + interval, now + interval - 3);
          const width = canvas.width;
          const start = performance.now();
          callback(time += interval);
          const cost = performance.now() - start;
          const sample = samples[label] ??= { worst: 0, minimumWidth: canvas.width, minimumQuality: game.prefs.quality, blank: 0 };
          if (width !== canvas.width) {
            sampleImage.drawImage(canvas, 0, 0, 48, 30);
            const pixels = sampleImage.getImageData(0, 0, 48, 30).data;
            if (!pixels.some((value, i) => i % 4 !== 3 && value > 60)) sample.blank++;
          }
          sample.worst = Math.max(sample.worst, Math.round(10 * cost) / 10);
          sample.minimumWidth = Math.min(sample.minimumWidth, canvas.width);
          sample.minimumQuality = Math.min(sample.minimumQuality, game.prefs.quality);
          if (++count < hz * seconds) return;
          sample.size = [canvas.width, canvas.height];
          sample.target = game.resolution.cadence.target;
          count = 0;
          if (++index === phases.length) resolve(samples);
        });
      };
    });
  }, phases);
  console.log(name, browser.version(), JSON.stringify(results));
  assert.deepEqual(errors, []);
  for (const [label, sample] of Object.entries(results)) {
    assert.equal(sample.blank, 0, 'Blank frame during ' + label);
    assert.equal(sample.minimumQuality, 2, 'Unexpected preset change during ' + label);
    assert.equal(sample.target, label === 'cap' ? 30 : 60, 'Unexpected target during ' + label);
    if (label === 'busy') {
      assert.ok(sample.minimumWidth < 1440);
      assert.ok(sample.retries && sample.retries <= sample.attempts);
      assert.ok(sample.attempts > 20);
    } else if (label === 'slow') assert.equal(sample.minimumWidth, 792);
    else assert.deepEqual(sample.size, [1440, 900]);
    if (delay && label === 'cap') assert.ok(sample.retries > 0);
    if (['cap', 'lifted'].includes(label)) assert.equal(sample.minimumWidth, 1440);
  }
} finally {
  await browser.close();
}
