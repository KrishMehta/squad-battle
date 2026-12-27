// Run against Vite or a release URL in isolated Chrome profiles.
// node scripts/input-check.mjs http://127.0.0.1:5201/ [desktop|touch]
import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { checkShortScreen, checkTouch, frames, gamepad, touchPoint } from './input-devices.mjs';

const [url = 'http://127.0.0.1:5173/', profile = 'both'] = process.argv.slice(2);
assert.ok(['both', 'desktop', 'touch'].includes(profile));
const browser = await chromium.launch({
  channel: process.env.BROWSER === 'chromium' ? undefined : (process.env.BROWSER ?? 'chrome'),
  args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
});

async function run(touch) {
  const context = await browser.newContext({
    viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 800 },
    isMobile: touch, hasTouch: touch
  });
  const page = await context.newPage();
  const cdp = touch ? await context.newCDPSession(page) : null;
  const pad = touch ? null : await gamepad(page);
  const errors = [];
  page.setDefaultTimeout(20000);
  page.on('pageerror', err => errors.push(err.stack ?? err.message));
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  const note = text => console.log((touch ? 'Mobile' : 'Desktop') + ' · ' + text);
  const wait = selector => page.locator(selector).waitFor({ timeout: 45000 });
  const menu = id => wait('#menu.' + id + ':not([hidden])');
  const item = (key, root = '#menu') => page.locator(root + ' [data-key="' + key + '"]');
  const choose = (key, root) => touch ? item(key, root).tap() : item(key, root).click();
  // Touch actions fire on pointerdown and can remove themselves before touchend.
  const hold = async key => {
    const { x, y } = await touchPoint(page, key);
    await page.touchscreen.tap(x, y);
  };
  const press = key => page.keyboard.press(key);
  const stage = leg => wait('#hud.stage-' + leg + ':not([hidden])');
  let dev = false;
  const state = async () => {
    if (!dev) return;
    return page.evaluate(async () => {
      const { game } = await import('/src/main.ts');
      const { activity, controls, sound, run, prefs } = game;
      const s = activity?.save();
      const input = controls.input;
      return {
        source: controls.source, first: prefs.first, leg: run?.leg, seed: run?.seed, rider: run?.rider,
        x: input.x, y: input.y, held: [...input.held],
        clock: s?.elapsed ?? s?.time, intro: s?.intro, phase: s?.phase, gate: s?.gate,
        bank: s?.f?.roll, brace: s?.brace, fighter: s?.players?.[0], player: s?.player,
        panel: s?.page, planned: s?.plan?.set,
        audio: sound.ctx?.state, muted: sound.silent, level: sound.mixer?.master.gain.value
      };
    });
  };
  const verify = async (label, test) => {
    if (!dev) return frames(page);
    const until = Date.now() + 5000;
    let s;
    do {
      await frames(page);
      s = await state();
      if (test(s)) return;
    } while (Date.now() < until);
    assert.fail(label + ' · ' + JSON.stringify(s));
  };
  async function switchView(via) {
    const before = await state();
    await via();
    await page.locator('#notice.on').filter({ hasText: /^(First|Third) person$/ }).waitFor();
    await verify('Toggle perspective', s => s.first !== before.first);
  }

  async function settings() {
    await verify('No audio before an input', s => !s.audio);
    if (touch) await choose('settings');
    else {
      await press('ArrowDown');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.key), 'begin');
      await pad.select('settings');
    }
    await menu('settings');
    await wait(touch ? 'body[data-input="touch"]' : 'body[data-input="pad"]');
    await verify('Sound unlocked', s => s.audio === 'running' && s.level > 0);
    const light = page.locator('input[data-option="nightLift"]');
    assert.equal(Number(await light.inputValue()), 0);
    if (touch) {
      await light.scrollIntoViewIfNeeded();
      const r = await light.boundingBox();
      await page.touchscreen.tap(r.x + 0.7 * r.width, r.y + 0.5 * r.height);
    } else {
      await light.focus();
      await press('End');
    }
    assert.ok(Number(await light.inputValue()) > 0.5, 'Lift the night shadows');
    if (touch) await choose('tab/Sound');
    else await pad.select('tab/Sound');
    const slider = page.locator('input[data-option="master"]');
    const initial = Number(await slider.inputValue());
    if (touch) {
      const rect = await slider.boundingBox();
      await page.touchscreen.tap(rect.x + rect.width * 0.45, rect.y + rect.height / 2);
    } else {
      await pad.select('option/muted');
      await verify('Muted by controller', s => s.audio === 'suspended');
      await pad.tap(0);
      await verify('Sound restored by controller', s => s.audio === 'running');
      await pad.tap(13);
      assert.ok(await slider.evaluate(el => el === document.activeElement));
      await pad.tap(14);
      assert.ok(Number(await slider.inputValue()) < initial);
      await press('ArrowLeft');
      await wait('body[data-input="keys"]');
    }
    const volume = Number(await slider.inputValue());
    assert.ok(volume > 0 && volume < initial, 'Master volume should decrease');
    await verify('Master gain follows the slider', s => Math.abs(s.level - volume) < 0.015);
    if (touch) await choose('back');
    else await pad.tap(1);
    await menu('title');
    await choose('audio');
    await wait('#menu [aria-label="Enable sound"]');
    await verify('Sound suspended', s => s.muted && s.audio === 'suspended');
    if (touch) await choose('audio');
    else await press('u');
    await wait('#menu [aria-label="Mute sound"]');
    await verify('Audio resumes', s => s.audio === 'running');
    note((dev ? 'Audio unlocked, master set to ' : 'Mute controls passed, master set to ') + volume);
    return volume;
  }

  async function start(leg) {
    await menu('title');
    if (leg === 'race') {
      if (touch) await choose('begin');
      else await pad.select('begin');
    } else if (leg === 'mats') {
      await choose('practice');
      await menu('practice');
      if (touch) {
        await choose('event/mats');
        await choose('pick/2');
      } else {
        await pad.select('event/mats');
        await pad.select('pick/2');
      }
      await wait('#menu [data-key="pick/2"].selected');
      await choose('start/practice');
    } else {
      const enter = touch ? choose : pad.select;
      await enter('challenges');
      await menu('challenges');
      await enter('start/trial');
    }
    await stage(leg);
    await verify('Stage selection', s => s.leg === leg && s.rider === (leg === 'mats' ? 2 : 0));
    if (leg === 'race') {
      // The bordered corner is the tip. Check its final screen direction,
      // including the rotation supplied by the deployed stylesheet.
      await page.locator('#bearing').evaluate(marker => {
        const sample = marker.cloneNode(true);
        marker.replaceWith(sample);
        try {
          sample.classList.add('outside');
          sample.hidden = false;
          for (let k = 0; k < 8; k++) {
            const angle = k * Math.PI / 4;
            sample.style.setProperty('--angle', angle + 'rad');
            const style = getComputedStyle(sample.querySelector('i'));
            const transform = new DOMMatrix(style.transform);
            const dx = parseFloat(style.borderRightWidth) - parseFloat(style.borderLeftWidth);
            const dy = parseFloat(style.borderBottomWidth) - parseFloat(style.borderTopWidth);
            const tip = new DOMPoint(dx, dy).matrixTransform(transform);
            const dot = tip.x * Math.cos(angle) + tip.y * Math.sin(angle);
            if (!(dot > Math.hypot(tip.x, tip.y) * 0.999)) throw Error('Wrong arrow direction at ' + angle);
          }
        } finally {
          sample.replaceWith(marker);
        }
      });
    }
    note('Started ' + leg);
  }

  async function mobileActions(leg) {
    const action = { race: 'brace', mats: 'guard', heist: 'run' }[leg];
    if (leg !== 'heist' && await page.locator('#touch [data-hold="skip"]').isVisible()) {
      const release = await checkTouch(page, cdp, action, true);
      try {
        await verify('Held through the opening', s => s.x > 0.4 && s.held.includes(action));
      } finally { await release(); }
    }
    if (leg === 'heist') {
      await hold('use');
      await wait('#dialog.pg-plan');
      await switchView(() => hold('view'));
      await wait('#dialog.pg-plan');
      await choose('roster', '#dialog');
      await choose('role/Liam', '#dialog');
      await choose('back', '#dialog');
      await choose('deploy', '#dialog');
    }
    await switchView(() => hold('view'));
    const before = await state();
    const release = await checkTouch(page, cdp, action);
    try {
      await verify('Simultaneous analog and ' + action, s =>
        s.source === 'touch' && s.x > 0.4 && s.y > 0.15 && s.held.includes(action) &&
        (leg === 'race' ? s.brace > 0.1 : leg === 'mats' ? s.fighter.guard > 0.2 :
          s.player.speed > 0.2 && s.player.yaw !== before.player.yaw));
    } finally { await release(); }
    await verify('Touch release', s => !s.x && !s.y && !s.held.length);
    if (leg === 'heist') {
      await hold('crouch');
      await hold('light');
      await verify('Low stance and mage light', s => s.player.crouching && s.player.flame);
      await hold('plan');
      await choose('notes', '#dialog');
      await choose('back', '#dialog');
      await choose('back', '#dialog');
    }
  }

  async function flight() {
    await press('Enter');
    await verify('Skip takeoff', s => s.clock > 0);
    await page.keyboard.down('d');
    await page.keyboard.down('Space');
    await verify('Bank and brace', s => s.source === 'keys' && s.x === 1 && s.brace > 0.2 && Math.abs(s.bank) > 0.02);
    await page.keyboard.up('Space');
    await page.keyboard.up('d');
    await page.mouse.move(540, 410);
    await page.mouse.down();
    await page.mouse.move(610, 366, { steps: 3 });
    await page.mouse.up();
    await pad.hold([0], [-0.8, 0.4, -0.6, 0]);
    await verify('Controller bank and brace', s => s.source === 'pad' && s.x < -0.5 && s.held.includes('brace'));
    await pad.hold();
    await switchView(() => pad.tap(12));
  }

  async function combat() {
    await pad.tap(13);
    await pad.hold([6], [0.8, 0, 0, 0]);
    await verify('Move and guard on the mat', s => s.phase === 'fight' && s.fighter.guard > 0.2 && s.x > 0.5);
    await pad.hold();
    await page.mouse.move(640, 420);
    await page.mouse.down({ button: 'right' });
    await verify('Guard by mouse', s => s.source === 'keys' && s.held.includes('guard'));
    await page.mouse.up({ button: 'right' });
    await page.mouse.click(640, 420);
    await verify('Strike by mouse', s => s.fighter.move === 'strike');
    await switchView(() => press('v'));
  }

  async function infiltration() {
    await pad.tap(0);
    await pad.select('roster', '#dialog');
    await pad.select('role/Heaton', '#dialog');
    await pad.tap(1);
    await pad.select('deploy', '#dialog');
    await verify('Deploy from controller', s => s.planned && !s.panel);
    await pad.tap(3);
    await wait('#dialog:not([hidden])');
    if (await item('order/cast', '#dialog').isVisible()) await pad.tap(1);
    await pad.select('select/Liam', '#dialog');
    await pad.select('order/follow', '#dialog');
    await pad.tap(1);
    await pad.tap(2);
    await verify('Crouch and light by controller', s => s.player.crouching && s.player.flame);
    await pad.tap(1);
    const before = await state();
    await pad.hold([7], [0.8, 0.5, 0.8, 0]);
    await verify('Look while moving', s => s.player.yaw !== before.player.yaw && s.player.speed > 1 && s.held.includes('run'));
    await pad.hold(null);
    await verify('Release on disconnect', s => !s.x && !s.y && !s.held.length);
    await press('c');
    await page.keyboard.down('s');
    await page.keyboard.down('q');
    await verify('Crouch, lean and move', s => s.source === 'keys' && s.player.crouching && s.player.lean < -0.1 && s.y === -1);
    await page.keyboard.up('s');
    await page.keyboard.up('q');
    const still = await state();
    await page.mouse.move(610, 390);
    await page.mouse.down();
    await frames(page);
    await page.mouse.move(753, 410, { steps: 4 });
    await page.mouse.up();
    await verify('Mouse look', s => Math.abs(s.player.yaw - still.player.yaw) > 0.04);
    await switchView(() => press('v'));
    await press('m');
    await wait('#dialog:not([hidden])');
    await choose('notes', '#dialog');
    await press('Escape');
    await wait('#dialog [data-key="notes"]');
  }

  async function recovery(leg, volume) {
    const mode = { race: 'story', mats: 'practice', heist: 'trial' }[leg];
    const pause = () => touch ? hold('pause') : leg === 'race' ? pad.tap(9) : press('p');
    await pause();
    await menu('pause');
    const saved = await state();
    if (touch) await checkShortScreen(page, '#menu.pause');
    await frames(page, 4);
    if (dev) {
      assert.equal((await state()).clock, saved.clock, 'Paused clock advanced');
      const persisted = await page.evaluate(async () => {
        const { game } = await import('/src/main.ts');
        const archive = JSON.parse(localStorage.getItem('squad-battle.v1'));
        const slot = archive.slots[game.run.mode];
        return slot.leg === game.run.leg && JSON.stringify(slot.resume) === JSON.stringify(game.activity.save());
      });
      assert.ok(persisted, 'Pause should write the current activity to disk');
    }
    await page.reload();
    await menu('title');
    if (leg === 'race') {
      await choose('settings');
      assert.ok(Number(await page.locator('input[data-option="nightLift"]').inputValue()) > 0.5);
      await choose('tab/Sound');
      assert.equal(Number(await page.locator('input[data-option="master"]').inputValue()), volume);
      await choose('tab/Camera');
      assert.match(await item('view/race').innerText(), /first person/i);
      await choose('back');
      await menu('title');
    }
    await choose('slots');
    await menu('slots');
    await choose('load/' + mode);
    await stage(leg);
    if (leg === 'heist' && !touch) await wait('#dialog [data-key="notes"]');
    await verify('Restored stage and view', s => s.seed === saved.seed && s.first === saved.first &&
      s.rider === saved.rider && s.clock >= saved.clock && s.clock < saved.clock + 3 &&
      Math.abs(s.level - volume) < 0.015 && (leg !== 'heist' || s.planned && s.player.flame));
    await pause();
    await menu('pause');
    if (leg === 'race') {
      if (touch) await choose('resume');
      else await pad.select('resume');
      await stage(leg);
      await pause();
      await menu('pause');
    }
    await choose('checkpoint');
    await stage(leg);
    if (dev) {
      const { resume, checkpoint } = await page.evaluate(slot => {
        const saved = JSON.parse(localStorage.getItem('squad-battle.v1')).slots[slot];
        return { resume: saved.resume, checkpoint: saved.checkpoint };
      }, mode);
      assert.ok(checkpoint, 'Missing checkpoint for ' + leg);
      assert.deepEqual(resume, checkpoint, 'Retry did not restore the saved checkpoint');
    }
    await verify('Retry checkpoint', s => s.clock < saved.clock + 0.5 && (leg !== 'heist' || s.planned && !s.player.flame));
    await pause();
    await menu('pause');
    await choose('restart');
    await stage(leg);
    await verify('Restart', s => s.clock < 1.5 && (leg !== 'heist' || !s.planned));
    await pause();
    await menu('pause');
    await choose('home');
    await menu('title');
    note(leg + ' inputs, pause, reload, retry and restart passed');
  }
  try {
    await page.goto(url);
    await menu('title');
    dev = !!await page.locator('script[src*="/@vite/client"]').count();
    note(dev ? 'Vite plus read-only state checks' : 'Release DOM checks');
    const volume = await settings();
    for (const leg of ['race', 'mats', 'heist']) {
      await start(leg);
      if (touch) await mobileActions(leg);
      else await ({ race: flight, mats: combat, heist: infiltration }[leg])();
      await recovery(leg, volume);
      assert.deepEqual(errors, []);
    }
  } catch (err) {
    const visible = await page.locator('body').innerText().catch(() => '');
    console.error('Visible UI', visible.slice(0, 1200), errors);
    throw err;
  } finally {
    await context.close();
  }
}

try {
  if (profile !== 'touch') await run(false);
  if (profile !== 'desktop') await run(true);
} finally {
  await browser.close();
}
