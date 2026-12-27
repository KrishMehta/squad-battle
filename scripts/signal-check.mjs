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
  for (const key of ['e', 'Enter', 'Space', 'controller']) {
    await page.goto(url);
    for (const id of ['slots', 'load/story']) {
      if (key === 'controller') await pad.select(id);
      else await page.locator('#menu [data-key="' + id + '"]').click();
    }
    await page.locator('#dialog.pg-plan:visible [data-key="deploy"].lit').waitFor();
    await frames(page, 3);
    const before = await state();
    assert.match(before.target, /Classified military map/);
    if (key === 'controller') await pad.tap(0);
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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
