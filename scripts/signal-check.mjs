// node --import tsx scripts/signal-check.mjs http://127.0.0.1:5173/
// Confirm the initial highlighted order on an untouched briefing. Use real
// controls and the next checkpoint so the same check works in production.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

import { namespace } from '../src/archive.ts';
import { newRun } from '../src/campaign.ts';
import { idleInput } from '../src/contracts.ts';
import { Mission } from '../src/heist/mission.ts';
import { frames, gamepad } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const name = process.env.BROWSER ?? 'chrome';
const run = newRun('story', 'heist', 0, 'standard', 8);
const mission = new Mission(run);
const skip = idleInput();
skip.pressed.add('skip');
mission.step(1 / 120, skip);
run.resume = mission.save();
assert.equal(run.resume.page, 'plan');
assert.equal(run.resume.plan.target, 'map');

const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({ channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });

try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const pad = await gamepad(page);
  await page.addInitScript(({ key, run }) => {
    localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
  }, { key: namespace, run });
  const state = () => page.evaluate(key => {
    const active = document.activeElement?.dataset.key;
    const screen = document.querySelector('#dialog');
    const saved = JSON.parse(localStorage.getItem(key)).slots.story.resume;
    return { active, open: !screen.hidden, target: screen.querySelector('[data-key="target"]')?.textContent,
      stage: saved.stage, plan: saved.plan };
  }, namespace);
  const results = [];
  for (const key of ['e', 'Enter', 'Space', 'controller', 'held controller']) {
    const usePad = key.endsWith('controller');
    await page.goto(url);
    for (const id of ['slots', 'load/story']) {
      if (usePad) await pad.select(id);
      else await page.locator('#menu [data-key="' + id + '"]').click();
    }
    await page.locator('#dialog.pg-plan:visible [data-key="deploy"].lit').waitFor();
    await frames(page, 3);
    const before = await state();
    assert.match(before.target, /Classified military map/);
    if (key === 'held controller') {
      await pad.tap(1);
      await page.locator('#dialog').waitFor({ state: 'hidden' });
      await pad.hold([13]);
      await page.locator('#dialog.pg-plan:visible').waitFor();
      await frames(page, 5);
      assert.equal((await state()).active, 'deploy', 'Holding Plan moved off the highlighted action');
      await pad.hold();
    }
    if (usePad) await pad.tap(0);
    else await page.keyboard.press(key);
    await frames(page, 6);
    const after = await state();
    results.push({ key, initialFocus: before.active ?? 'none', open: after.open,
      target: after.open ? after.target : after.plan.target, stage: after.stage });
  }
  console.table(results);
  for (const row of results) {
    assert.equal(row.open, false, row.key + ' left the briefing open');
    assert.equal(row.target, 'map');
    assert.equal(row.stage, 'scout');
  }
  await pad.hold([3], [0, -1, 0, 0]);
  await page.locator('#dialog:not([hidden]) .default-action').waitFor();
  await frames(page, 5);
  assert.ok(await page.locator('#dialog .default-action:focus').count(), 'Opening orders while moving changed the target');
  await pad.hold();
  await pad.tap(1);
  if ((await state()).open) await pad.tap(1);
  await page.locator('#dialog').waitFor({ state: 'hidden' });

  // A deliberate second press should navigate. Keep the same choice
  // while switching to and from the held map, then confirm it.
  await pad.tap(13);
  await page.locator('#dialog.held-map').waitFor();
  assert.equal((await state()).active, 'back');
  await pad.tap(13);
  await pad.tap(13);
  assert.equal((await state()).active, 'notes');
  await pad.tap(12);
  await page.locator('#dialog.pg-map:not(.held-map)').waitFor();
  assert.equal((await state()).active, 'notes');
  await pad.tap(12);
  await page.locator('#dialog.held-map').waitFor();
  assert.equal((await state()).active, 'notes');
  await pad.tap(0);
  await page.locator('#dialog.pg-notes:visible').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#dialog.held-map').waitFor();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  assert.equal((await state()).active, 'notes');
  await page.keyboard.press('v');
  await page.locator('#dialog.pg-map:not(.held-map)').waitFor();
  assert.equal((await state()).active, 'notes');
  console.log(name, 'controller held input, keyboard navigation and map focus in both views passed');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
