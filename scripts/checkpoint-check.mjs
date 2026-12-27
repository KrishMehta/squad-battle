// node --import tsx scripts/checkpoint-check.mjs https://krishvmehta.com/squad-battle
// Keep the real doors, routes, patrols and possessions of a played heist.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';

import { Archive, namespace } from '../src/archive.ts';
import { advance, complete, newRun } from '../src/campaign.ts';
import { idleInput } from '../src/contracts.ts';
import { remaining } from '../src/heist/clock.ts';
import { Mission } from '../src/heist/mission.ts';
import { outcome } from '../src/heist/presentation.ts';
import { journey } from './heist-journey.ts';
import { frames, gamepad, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const name = process.env.BROWSER ?? 'chrome';
const shots = process.env.CAPTURES;
const run = newRun('story', 'race', 0, 'standard', 8);
const result = { won: true, title: 'Finished', description: '', seconds: 554 };
complete(run, { ...result, rank: 3 });
advance(run);
complete(run, { ...result, stats: [['Bouts won', '4 / 4']] });
advance(run);
const archive = new Archive({}, null);
journey(run, { route: 'east', style: 'quiet', exit: 'same', diversion: true }, [], s => {
  if (s.stage !== 'present' && run.checkpoint?.stage !== s.stage) archive.put(run, structuredClone(s), true);
});
assert.equal(run.checkpoint.stage, 'escape');
assert.deepEqual(run.earlier.map(s => s.stage), ['study', 'infiltration', 'scout']);
const still = idleInput();
const game = new Mission({ ...run, restored: run.checkpoint });
for (let tick = 0; tick < 240000 && game.s.won == null; tick++) game.step(1 / 120, still);
assert.equal(game.s.won, false);
const loss = outcome(game.s);
complete(run, loss);
archive.record(run, loss);

const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({ channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });

async function retry(input, choice) {
  const touch = input === 'touch';
  const page = await browser.newPage({
    viewport: touch ? { width: 667, height: 375 } : { width: 1280, height: 720 },
    isMobile: touch && name !== 'firefox', hasTouch: touch
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(45000);
  const pad = input === 'controller' ? await gamepad(page) : null;
  await page.addInitScript(({ key, run }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
  }, { key: namespace, run });
  const button = id => page.locator('#menu [data-key="' + id + '"]:visible');
  const choose = async id => {
    const el = button(id);
    await el.waitFor();
    if (pad) await pad.select(id);
    else if (touch) await el.tap();
    else {
      for (let i = 0; i < 12 && !await el.evaluate(e => document.activeElement === e); i++) {
        await page.keyboard.press('ArrowDown');
      }
      assert.ok(await el.evaluate(e => document.activeElement === e), 'Cannot focus ' + id);
      await page.keyboard.press('Enter');
    }
    await frames(page, 3);
  };
  const active = () => page.locator('#hud:not([hidden])').waitFor();
  const load = async () => { await choose('slots'); await choose('load/story'); };
  const pause = async () => {
    await active();
    if (pad) await pad.tap(9);
    else if (touch) {
      const p = await touchPoint(page, 'pause');
      await page.touchscreen.tap(p.x, p.y);
    } else await page.keyboard.press('p');
    await page.locator('#menu.pause:visible').waitFor();
  };
  const save = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).slots.story, namespace);
  const photo = async label => {
    if (shots) await page.screenshot({ path: shots + '/' + input + '-' + label + '.jpg', quality: 92 });
  };
  try {
    await page.goto(url);
    await load();
    await page.locator('#menu.result:visible').waitFor();
    await frames(page, 15);
    await photo('loss');
    await choose('earlier');
    await page.locator('#menu.earlier:visible').waitFor();
    await frames(page, 15);
    await photo('checkpoints');
    for (let i = 0; i < 3; i++) {
      const row = button('rewind/' + i);
      assert.ok((await row.innerText()).includes(remaining(run.earlier[i])));
      assert.ok(await row.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'Clipped checkpoint');
    }
    await choose('back');
    assert.ok((await save()).finished);
    await choose('earlier');
    await choose('rewind/' + choice);
    await pause();
    const target = run.earlier[choice];
    const saved = await save();
    assert.deepEqual(saved.events, { race: run.events.race, mats: run.events.mats });
    assert.equal(saved.finished, false);
    assert.equal(saved.resume.stage, target.stage);
    assert.equal(saved.checkpoint.time, target.time);
    assert.equal(saved.checkpoint.carrying, false);
    assert.deepEqual(saved.checkpoint.guards, JSON.parse(JSON.stringify(target.guards)));
    assert.deepEqual(saved.resume.items, target.items);
    assert.deepEqual((saved.earlier ?? []).map(s => s.stage), run.earlier.slice(choice + 1).map(s => s.stage));
    await page.reload();
    await load();
    await pause();
    assert.equal((await save()).resume.stage, target.stage);
    if (choice < 2) {
      await choose('earlier');
      await choose('rewind/0');
      await pause();
      assert.equal((await save()).resume.stage, run.earlier[choice + 1].stage);
    } else assert.equal(await button('earlier').count(), 0);
    assert.deepEqual(errors, []);
    console.log(name, input, loss.title, target.stage, 'retry and reload passed');
  } finally {
    await page.close();
  }
}

try {
  if (shots) await mkdir(shots, { recursive: true });
  await retry('keyboard', 0);
  await retry('touch', 1);
  await retry('controller', 2);
} finally {
  await browser.close();
}
