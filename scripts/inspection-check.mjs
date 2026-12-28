// node --import tsx scripts/inspection-check.mjs http://127.0.0.1:5173/
// Resume an actual document pickup in a fresh browser profile. Read the game
// save at each pause so the same checks can run against the published HTML.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

import { namespace } from '../src/archive.ts';
import { newRun } from '../src/campaign.ts';
import { journey } from './heist-journey.ts';
import { frames, gamepad, touchPoint } from './input-devices.mjs';

const url = process.argv[2] || 'http://127.0.0.1:5173/';
const name = process.env.BROWSER || 'chrome';
const run = newRun('story', 'heist', 0, 'standard', 8);
journey(run, { route: 'east', style: 'quiet', exit: 'same', diversion: true }, [], (s, cmd) => {
  if (cmd.frame === 'file-sealed') run.resume = structuredClone(s);
});
assert.equal(run.resume?.page, 'inspect');
assert.equal(run.resume?.file, 'sealed');

const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({
    channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });

async function inspect(touch) {
  const page = await browser.newPage({
    viewport: touch ? { width: 844, height: 390 } : { width: 1334, height: 810 },
    isMobile: touch && name !== 'firefox', hasTouch: touch
  });
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(({ key, run }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
    }, { key: namespace, run });
    const pad = touch ? null : await gamepad(page);
    const choose = async key => {
      const button = page.locator('[data-key="' + key + '"]:visible');
      if (touch) await button.tap();
      else await button.click();
    };
    const tap = async key => {
      const p = await touchPoint(page, key);
      await page.touchscreen.tap(p.x, p.y);
    };
    const panel = page.locator('#dialog.pg-inspect:not([hidden])');
    const transcript = panel.locator('.decisions p');
    const checkText = async expected => {
      await frames(page, 4);
      assert.equal(await transcript.isVisible(), expected, 'Explicit text choice changed with the camera');
      if (expected) assert.match(await transcript.innerText(), /Glass Ford|wagons as ordered/i);
    };
    const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)).slots.story.resume, namespace);
    const pause = async () => {
      if (touch) await tap('pause');
      else await page.keyboard.press('p');
      await page.locator('#menu.pause').waitFor();
    };
    let changed = false;
    const verify = async (label, predicate) => {
      await frames(page, 4);
      await pause();
      const s = await read();
      assert.equal(s.page, 'inspect');
      assert.equal(s.file, 'sealed');
      assert.ok(predicate(s), label + ' at ' + [s.angle, s.tilt]);
      if (!changed) {
        // Keep a tilted document in hand when the entire interior is rebuilt.
        assert.ok(Math.abs(s.angle) > 0.03);
        await choose('settings');
        await choose('tab/Display');
        const quality = page.locator('[data-key="option/quality"]');
        const target = /light/i.test(await quality.innerText()) ? /high/i : /light/i;
        for (let i = 0; i < 3 && !target.test(await quality.innerText()); i++) await choose('option/quality');
        assert.match(await quality.innerText(), target);
        await choose('back');
        await choose('resume');
        await panel.waitFor();
        await frames(page, 4);
        await pause();
        const after = await read();
        for (const key of ['page', 'file', 'angle', 'tilt', 'zoom', 'items', 'engaged']) assert.deepEqual(after[key], s[key], key);
        changed = true;
      }
      await choose('resume');
      await panel.waitFor();
      await frames(page);
    };
    const reset = s => s.angle === 0 && s.tilt === 0;
    const turned = s => Math.abs(s.angle) > 0.03;
    await page.goto(url);
    await choose('slots');
    await choose('load/story');
    await panel.waitFor();
    await frames(page, 6);
    if (touch) {
      await choose('spin');
      await verify('Rotate on touch', turned);
      await tap('centre');
      await verify('Centre returns the letter to its starting angle', reset);
      await choose('text');
      await checkText(true);
      await tap('view');
      await checkText(true);
      await tap('pause');
      await page.locator('#menu.pause').waitFor();
      await page.reload();
      await choose('slots');
      await choose('load/story');
      await panel.waitFor();
      await checkText(true);
      await choose('text');
      await checkText(false);
      await choose('spin');
      await tap('centre');
      await verify('Third person touch reset', reset);
    } else {
      await page.keyboard.down('d');
      await frames(page, 6);
      await page.keyboard.up('d');
      await verify('Keyboard rotation', turned);
      await page.keyboard.press('z');
      await verify('Keyboard reset', reset);
      await page.keyboard.press('t');
      await checkText(true);
      await pad.hold([], [0.9, 0, 0, 0]);
      await frames(page, 6);
      await pad.hold();
      await verify('Navigating choices must leave the letter still', reset);
      for (const view of ['first', 'third']) {
        if (view === 'third') await pad.tap(12);
        await checkText(true);
        await pad.hold([], [0, 0, 0.95, -0.75]);
        await frames(page, 6);
        await pad.hold();
        assert.match(await panel.locator('footer').innerText(), /right stick/i);
        await verify('Right stick in ' + view, s => turned(s) && s.tilt > 0.01);
        await pad.tap(11);
        await verify('Right stick click in ' + view, reset);
      }
    }
    assert.deepEqual(errors, []);
    console.log(name, touch ? 'touch' : 'keyboard and controller', 'document rotation, preset change, reset, explicit text choice and both views passed');
  } finally {
    await page.close();
  }
}

try {
  await inspect(false);
  await inspect(true);
} finally {
  await browser.close();
}
