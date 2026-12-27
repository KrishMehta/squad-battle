// Measure the clean title, its cached return, and the first use of every
// stage in an empty profile. Use a local build when no URL is supplied.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

import { summarise } from './play-profile.mjs';
import { serve } from './serve.mjs';

const name = process.env.BROWSER ?? 'chrome';
const touch = process.env.PHONE === '1';
const takeoff = process.env.TAKEOFF;
if (takeoff) assert.ok(['first', 'third'].includes(takeoff));
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const launch = kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {};
const viewport = touch ? { width: 844, height: 390 } : { width: 1440, height: 900 };
const device = { viewport, hasTouch: touch, isMobile: touch && kernel !== firefox, deviceScaleFactor: touch ? 3 : 1 };
// Playwright WebKit's temporary private contexts can request the art again.
// An empty profile path gives us an isolated, disposable disk cache.
const disk = process.env.DISK_CACHE === '1';
const session = disk ? await kernel.launchPersistentContext('', { ...launch, ...device }) : await kernel.launch(launch);
const browser = disk ? session.browser() : session;
const page = disk ? session.pages()[0] ?? await session.newPage() : await session.newPage(device);
const { server, url } = process.argv[2] ? { url: process.argv[2] } : await serve();
const errors = [], report = {};
page.setDefaultTimeout(60000);
page.on('pageerror', error => errors.push(error.message));
page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 220)); });
const wait = selector => page.locator(selector).waitFor();
const click = key => {
  const button = page.locator('#menu [data-key="' + key + '"]');
  return touch ? button.tap() : button.click();
};

async function measure(id, selector, start = 0) {
  await wait(selector);
  const sample = await page.evaluate(async start => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const ms = Math.round(performance.now() - start);
    const files = performance.getEntriesByType('resource').filter(r =>
      r.startTime >= start && r.name.startsWith(location.origin + '/assets/squad-battle/'));
    const bytes = key => files.reduce((n, f) => n + (f[key] || 0), 0);
    const canvas = document.querySelector('#world');
    return { ms, requests: files.length, transferred: bytes('transferSize'), encoded: bytes('encodedBodySize'),
      artwork: files.filter(r => r.name.endsWith('.bin')).length, audio: files.filter(r => r.name.endsWith('.mp3')).length,
      resolution: [canvas.width, canvas.height] };
  }, start);
  report[id] = sample;
  console.log(id, sample.ms + ' ms', sample.transferred + ' B', sample.requests + ' resources', sample.resolution.join('x'));
}

try {
  for (const [label, href] of [['cold', url], ['warm', url + '/']]) {
    const response = await page.goto(href, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200);
    assert.equal(response.request().redirectedFrom(), null);
    assert.equal(page.url(), href);
    await measure(label, '#menu.title:not([hidden])');
    assert.equal(report[label].audio, 0, 'Wait for a user action before loading audio');
    assert.ok(report[label].artwork > 0);
  }
  if (takeoff) {
    await click('settings');
    await click('tab/Camera');
    if (takeoff === 'first') await click('view/race');
    assert.match(await page.locator('#menu [data-key="view/race"]').innerText(), new RegExp(takeoff + ' person', 'i'));
    await click('back');
  }
  for (const leg of ['race', 'mats', 'heist']) {
    if (leg === 'mats') {
      await click('practice');
      await click('event/mats');
    } else if (leg === 'heist') await click('challenges');
    const start = await page.evaluate(() => performance.now());
    await click({ race: 'begin', mats: 'start/practice', heist: 'start/trial' }[leg]);
    await measure(leg, '#hud.stage-' + leg + ':not([hidden])', start);
    if (leg === 'race' && takeoff) {
      // Include the camera turn across the climbing face and the handover
      // to the selected view. Use the same observation on production.
      const intervals = await page.evaluate(async () => {
        const start = await new Promise(requestAnimationFrame);
        let last = start;
        const times = [];
        while (last - start < 12000) {
          const next = await new Promise(requestAnimationFrame);
          times.push(next - last);
          last = next;
        }
        return times;
      });
      assert.match(await page.locator('#hud .time span').textContent(), /\/ 24$/);
      assert.match(await page.locator('#hud .time small').textContent(), /m\/s/);
      report.takeoff = { view: takeoff, ...summarise(intervals) };
      console.log('takeoff', JSON.stringify(report.takeoff));
    }
    await page.keyboard.press('p');
    await wait('#menu.pause');
    await click('home');
    await wait('#menu.title');
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ url, browser: browser.version(), viewport, disk, ...report }));
} finally {
  await session.close();
  server?.close();
}
