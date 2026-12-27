// node --import tsx scripts/brief-check.mjs https://krishvmehta.com/squad-battle
// Stop a played mission at the lectern. Use normal browser controls for all
// four rival presentations, the commandant's questions and the final board.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright';

import { namespace } from '../src/archive.ts';
import { newRun, second } from '../src/campaign.ts';
import { journey } from './heist-journey.ts';
import { frames, gamepad, touchPoint } from './input-devices.mjs';

const url = process.argv[2] || 'http://127.0.0.1:5173/';
const name = process.env.BROWSER || 'chrome';
const run = newRun('story', 'heist', 0, 'standard', 8);
journey(run, { recon: true, lamps: true, readingWpm: 150 }, [], (s, command) => {
  if (command.frame === 'lectern') run.resume = structuredClone(s);
});
assert.equal(run.resume?.page, 'lectern');
assert.ok(run.resume.prizes.includes('map') && run.resume.recon.proven.length === 3);

const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({
    channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });

async function hearing(input, win) {
  const touch = input === 'touch';
  const page = await browser.newPage({
    viewport: touch ? { width: 667, height: 375 } : { width: 1280, height: 720 },
    isMobile: touch && name !== 'firefox', hasTouch: touch
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(45000);
  try {
    await page.addInitScript(({ key, run }) => {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
      }
    }, { key: namespace, run });
    const pad = input === 'controller' ? await gamepad(page) : null;
    const choose = async (id, root = '#dialog') => {
      const selector = root + ' [data-key="' + id + '"]:visible';
      const button = page.locator(selector);
      await button.waitFor();
      if (pad) await pad.select(id, root);
      else if (touch) await button.tap();
      else {
        for (let i = 0; i < 20 && !await button.evaluate(b => b === document.activeElement); i++) {
          await page.keyboard.press('ArrowDown');
        }
        assert.ok(await button.evaluate(b => b === document.activeElement), 'Cannot focus ' + id);
        await page.keyboard.press('Enter');
      }
      await frames(page, 3);
    };
    const flip = async () => {
      if (pad) await pad.tap(12);
      else if (touch) {
        const p = await touchPoint(page, 'view');
        await page.touchscreen.tap(p.x, p.y);
      } else await page.keyboard.press('v');
      await frames(page, 4);
    };
    const load = async () => {
      await choose('slots', '#menu');
      await choose('load/story', '#menu');
    };
    await page.goto(url);
    await load();
    await page.locator('#dialog.pg-lectern:visible').waitFor();
    await choose('submit/map');
    const speeches = new Set();
    for (let i = 0; i < 4; i++) {
      const panel = page.locator('#dialog.pg-show:visible');
      await panel.waitFor();
      speeches.add(await panel.innerText());
      await choose('next');
    }
    assert.equal(speeches.size, 4);
    await flip();
    await choose('offer');
    await choose('answer/1');
    await choose('answer/1');
    await page.locator('#dialog.pg-witness:visible').waitFor();
    assert.match(await page.locator('#dialog').innerText(), /Liam/i);
    // Refresh at a live objection and check that the previous answer still counts.
    await page.reload();
    await load();
    await page.locator('#dialog.pg-witness:visible').waitFor();
    await flip();
    await choose(win ? 'witness/call' : 'witness/stand');
    await choose('answer/2');
    const judgement = page.locator('#dialog.pg-judgement:visible');
    await judgement.waitFor();
    assert.match(await judgement.innerText(), win ? /Sixty points to Second Squad/i : /First Squad of Third Wing/i);
    await choose('conclude');
    if (win) await choose('skip', '#menu');
    await page.locator('#menu.result:visible').waitFor();
    const book = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), namespace);
    assert.equal(book.history.length, 1);
    assert.equal(book.history[0].won, win);
    const saved = book.slots.story;
    assert.ok(saved.finished);
    assert.equal(saved.events.heist.won, win);
    assert.equal(saved.standings.length, 24);
    assert.equal(saved.standings[0].id === second, win);
    assert.equal(saved.standings.find(squad => squad.id === second).heist, win ? 60 : 0);
    await choose('board', '#menu');
    await page.locator('#menu.board:visible').waitFor();
    assert.equal(await page.locator('#menu .points .ours').count(), 1);
    assert.deepEqual(errors, []);
    console.log(name, input, win ? 'witness and win' : 'stand by the error and lose', 'reload, both views, 24 squads passed');
  } catch (error) {
    console.error(input, 'hearing state', (await page.locator('body').innerText()).slice(0, 500), errors);
    throw error;
  } finally {
    await page.close();
  }
}

try {
  await hearing('keyboard', true);
  await hearing('controller', false);
  await hearing('touch', true);
} finally {
  await browser.close();
}
