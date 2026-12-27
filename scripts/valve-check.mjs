// node --import tsx scripts/valve-check.mjs https://krishvmehta.com/squad-battle
// Save the approach in two playable missions. All orders after Continue
// go through the device controls and the published interface.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

import { namespace } from '../src/archive.ts';
import { newRun } from '../src/campaign.ts';
import { target } from '../src/heist/focus.ts';
import { mate } from '../src/heist/squad.ts';
import { journey } from './heist-journey.ts';
import { frames, gamepad, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const name = process.env.BROWSER ?? 'chrome';

function checkpoint(manual) {
  const run = newRun('story', 'heist', 0, 'standard', 8);
  const options = { route: 'east', style: 'quiet', exit: 'same', diversion: true, read: manual, watchValve: true };
  journey(run, options, [], s => {
    if (s.page || s.valve || s.player.z > -1 || s.player.z < -3 || Math.abs(s.player.x - 32) > 1) return;
    if (mate(s, 'Ridoc').order === 'cast' || target(s)?.file !== 'pump') return;
    run.resume = structuredClone(s);
  });
  assert.ok(run.resume && !run.resume.valve);
  assert.equal(target(run.resume).approach, !manual);
  return run;
}

const ice = checkpoint(false), steam = checkpoint(true);
const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({ channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });

async function cool(input, manual = false) {
  const touch = input === 'touch';
  const page = await browser.newPage({
    viewport: touch ? { width: 667, height: 375 } : { width: 1194, height: 740 },
    isMobile: touch && name !== 'firefox', hasTouch: touch
  });
  try {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    const pad = input === 'controller' ? await gamepad(page) : null;
    await page.addInitScript(({ key, run }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
    }, { key: namespace, run: manual ? steam : ice });
    const select = async key => {
      if (pad) return pad.select(key);
      const el = page.locator('#menu [data-key="' + key + '"]:visible');
      if (touch) await el.tap();
      else await el.click();
    };
    const act = async (key, control, index) => {
      if (pad) await pad.tap(index);
      else if (touch) {
        const p = await touchPoint(page, control);
        await page.touchscreen.tap(p.x, p.y);
      } else await page.keyboard.press(key);
      await frames(page, 4);
    };
    const confirm = async key => {
      const el = page.locator('#dialog:not([hidden]) [data-key="' + key + '"]:visible');
      await el.waitFor();
      if (touch) await el.tap();
      else {
        assert.equal(await el.evaluate(b => b.classList.contains('lit')), true, key);
        await act('e', 'use', 0);
      }
    };
    const pause = async () => {
      await act('p', 'pause', 9);
      await page.locator('#menu.pause').waitFor();
      return page.evaluate(key => JSON.parse(localStorage.getItem(key)).slots.story.resume, namespace);
    };
    const hud = page.locator('#hud:not([hidden])');
    await page.goto(url);
    await select('slots');
    await select('load/story');
    await hud.getByText(manual ? /turn the steam valve/i : /step closer to turn the valve/i).first().waitFor();
    if (manual) {
      await act('e', 'use', 0);
    } else {
      await act('Tab', 'signal', 3);
      await confirm('select/Ridoc');
      await confirm('order/cast');
    }
    await act('v', 'view', 12);
    await hud.getByText(manual ? /whistle on the landing/i : /no whistle/i).first().waitFor({ timeout: 13000 });
    const s = await pause();
    assert.equal(s.valve.frozen, !manual);
    assert.equal(s.items.filter(id => id === 'pump').length, 1);
    assert.equal(s.actions.includes('Ridoc'), !manual);
    assert.equal(s.guards.some(g => g.memory.includes('steam')), manual);
    await page.reload();
    await select('slots');
    await select('load/story');
    await hud.waitFor();
    await frames(page, 6);
    await act('v', 'view', 12);
    const resumed = await pause();
    assert.deepEqual(resumed.valve, s.valve);
    assert.equal(resumed.casts, s.casts);
    assert.deepEqual(errors, []);
    console.log(name, input, manual ? 'manual pressure release' : 'contextual ice', 'both views, sentry hearing and reload passed');
  } finally {
    await page.close();
  }
}

try {
  await cool('keyboard');
  await cool('controller');
  await cool('touch');
  await cool('touch', true);
} finally {
  await browser.close();
}
