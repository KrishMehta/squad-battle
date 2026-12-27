// Exercise the public menus, assets and companion dragon without importing the game.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, firefox, webkit } from 'playwright';

import { frames } from './input-devices.mjs';
import { serve } from './serve.mjs';

const touch = process.env.PHONE === '1';
const shots = process.env.CAPTURES;
const name = process.env.BROWSER ?? 'chrome';
const kernel = name === 'webkit' ? webkit : name === 'firefox' ? firefox : chromium;
const browser = await kernel.launch(kernel === chromium ? {
  channel: name === 'chromium' ? undefined : name, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
} : {});
const { server, url } = process.argv[2] ? { url: process.argv[2] } : await serve();
const roster = [
  ['Violet', 'Tairn'], ['Rhiannon', 'Feirge'], ['Ridoc', 'Aotrom'], ['Sawyer', 'Sliseag'],
  ['Jack', 'Baide'], ['Dain', 'Cath'], ['Imogen', 'Glane'], ['Bodhi', 'Cuir'],
  ['Xaden', 'Sgaeyl'], ['Garrick', 'Chradh'], ['Liam', 'Deigh']
];
try {
  if (shots) await mkdir(shots, { recursive: true });
  const viewport = touch ? { width: 812, height: 375 } : { width: 1440, height: 900 };
  const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch && kernel !== firefox });
  const errors = [], pending = new Set();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.push([r.status(), r.url()]); });
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 280)); });
  page.on('request', r => { if (/\.(bin|glb|webp)$/.test(r.url())) pending.add(r); });
  page.on('requestfinished', r => pending.delete(r));
  page.on('requestfailed', r => pending.delete(r));
  const item = key => page.locator('#menu [data-key="' + key + '"]');
  const choose = key => touch ? item(key).tap() : item(key).click();
  const confirm = async key => {
    await page.locator('#menu .selected[data-key="' + key + '"]').waitFor();
    const end = Date.now() + 30000;
    do {
      await frames(page, 5);
      assert.ok(Date.now() < end, 'Unfinished gallery request');
    } while (pending.size);
    assert.deepEqual(errors, []);
  };
  const photo = async label => {
    if (shots) await page.screenshot({ path: join(shots, label + '.jpg'), quality: 95 });
  };
  await page.goto(url);
  await choose('credits');
  const text = await page.locator('#menu').innerText();
  for (const term of ['unofficial fan game', 'swissALTI3D', 'Rebecca Yarros', 'OpenAI Sound']) {
    assert.ok(text.toLowerCase().includes(term.toLowerCase()), 'Missing credit ' + term);
  }
  const links = await page.locator('#menu a').evaluateAll(links => links.map(a => a.href));
  assert.equal(links.length, 2);
  const credits = [];
  for (const link of links) {
    assert.equal(new URL(link).origin, new URL(url).origin);
    const r = await page.request.get(link, { maxRedirects: 0 });
    assert.equal(r.status(), 200);
    credits.push(await r.text());
  }
  for (const term of ['swisstopo', 'Poly Haven', 'Krish Mehta', 'Mapbox', 'meshoptimizer', 'Kenney', 'Crimson Pro']) {
    assert.ok(credits.join(' ').includes(term), 'Missing notice ' + term);
  }
  await photo('credits');
  await choose('back');
  await choose('gallery');
  assert.equal(await page.locator('.portraits button').count(), roster.length);
  await page.locator('.portraits img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
  for (const [index, [rider, dragon]] of roster.entries()) {
    await choose('pick/' + index);
    await confirm('pick/' + index);
    const caption = page.locator('.chooser');
    assert.ok((await caption.innerText()).toLowerCase().includes(rider.toLowerCase()));
    assert.equal((await item('exhibit/dragon').innerText()).toLowerCase(), dragon.toLowerCase());
    await choose('exhibit/rider');
    await choose('zoom');
    await confirm('exhibit/rider');
    await photo(rider);
    if (touch) await choose('exhibit/dragon');
    else await page.keyboard.press('v');
    await confirm('exhibit/dragon');
    await photo(dragon);
    if (index === 0) {
      if (touch) await choose('exhibit/companion');
      else await page.keyboard.press('v');
      await confirm('exhibit/companion');
      assert.equal((await item('exhibit/companion').innerText()).toLowerCase(), 'andarna');
      await photo('Andarna');
    } else assert.equal(await item('exhibit/companion').count(), 0);
    await choose('exhibit/artwork');
    const image = page.locator('.painting img');
    await image.evaluate(el => el.decode());
    assert.match(await image.getAttribute('alt'), new RegExp('^' + rider));
    await photo(rider + '-portrait');
    await choose('exhibit/rider');
  }
  if (!touch) {
    await page.keyboard.press('e');
    await confirm('pick/0');
    await page.keyboard.press('q');
    await confirm('pick/10');
    await page.keyboard.press('z');
    await frames(page);
  }
  await choose('back');
  await page.locator('#menu.title').waitFor();
  await choose('practice');
  await choose('event/heist');
  await choose('pick/6');
  await choose('start/practice');
  await page.locator('#hud.stage-heist:not([hidden])').waitFor();
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('squad-battle.v1')).slots.practice);
  assert.equal(save.rider, 6);
  assert.equal(save.leg, 'heist');
  await photo('practice');
  assert.deepEqual(errors, []);
  console.log(name, touch ? 'landscape touch' : 'desktop', '11 riders, 11 portraits, 12 dragons, credits and alternate heist rider passed');
} finally {
  await browser.close();
  server?.close();
}
