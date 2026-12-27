// node --import tsx scripts/results-check.mjs http://127.0.0.1:5173/
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

import { namespace } from '../src/archive.ts';
import { complete, newRun } from '../src/campaign.ts';
import { gamepad } from './input-devices.mjs';

const url = process.argv[2] || 'http://127.0.0.1:5173/';
const slots = {};
for (const mode of ['story', 'challenge']) {
  const run = newRun(mode, 'heist', 0, 'standard', 8);
  // A long result puts the secondary actions below the visible statistics.
  slots[mode] = complete(run, {
    title: 'The strongest intelligence', description: 'The military map', won: true, seconds: 384,
    stats: Array.from({ length: 14 }, (_, i) => ['Discovery', String(i + 1)])
  });
}

const browser = await chromium.launch({
  channel: process.env.BROWSER === 'chromium' ? undefined : (process.env.BROWSER ?? 'chrome'),
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({ key, slots }) => {
    localStorage.setItem(key, JSON.stringify({ slots, last: 'story', options: { muted: true, quality: 0 } }));
  }, { key: namespace, slots });
  const pad = await gamepad(page);
  const menu = name => page.locator('#menu.' + name + ':not([hidden])').waitFor();
  const focus = async key => assert.equal(await page.evaluate(() => document.activeElement.dataset.key), key);
  await page.goto(url);

  for (const mode of ['story', 'challenge']) {
    let controller = mode === 'challenge';
    const press = (key, index) => controller ? pad.tap(index) : page.keyboard.press(key);
    const down = () => press('ArrowDown', 13);
    const up = () => press('ArrowUp', 12);
    const confirm = () => press('Enter', 0);
    const back = () => press('Escape', 1);
    await menu('title');
    await down();
    await focus('begin');
    await down();
    await focus('slots');
    await confirm();
    await menu('slots');
    await down();
    if (mode === 'challenge') await down();
    await focus('load/' + mode);
    await confirm();

    const checkStandings = async () => {
      await menu('result');
      await focus(undefined);
      await confirm();
      assert.equal(await page.locator('#menu.board:visible').count(), 1, mode + ' should open the standings');
      const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)).slots, namespace);
      assert.ok(saved[mode].finished && saved[mode].events.heist.won, 'Keep the completed campaign');
      await back();
      await menu('result');
    };
    await checkStandings();
    // Deliberate navigation still reaches restart and records. Returning from
    // records must not leave a stale selection on the next confirmation.
    await down();
    await focus('board');
    await up();
    await focus('records');
    await up();
    await focus('restart');
    await down();
    await confirm();
    await menu('records');
    await back();
    controller = !controller;
    await checkStandings();
    await back();
    console.log(mode, 'resume, final standings, explicit navigation and saved victory passed');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
