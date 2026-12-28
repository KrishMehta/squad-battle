// node --import tsx scripts/chart-check.mjs http://127.0.0.1:5173/
// Compare the pixels the GPU samples with a fresh drawing of the entire map.
import assert from 'node:assert/strict';

import { chromium, firefox, webkit } from 'playwright';

import { namespace } from '../src/archive.ts';
import { newRun } from '../src/campaign.ts';
import { posts } from '../src/heist/intelligence.ts';
import { journey } from './heist-journey.ts';
import { frames, touchPoint } from './input-devices.mjs';

const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const name = process.env.BROWSER ?? 'chrome';
const run = newRun('story', 'heist', 0, 'standard', 8);
const checkpoints = {};
journey(run, { recon: true, lamps: true, readingWpm: 150 }, [], (s, cmd) => {
  if (cmd.frame === 'trace-8' || cmd.frame === 'argument-1') checkpoints[s.page] = structuredClone(s);
});
assert.deepEqual(checkpoints.chart.trace, []);
assert.deepEqual(checkpoints.case.trace, [8, 7, 6]);

const browser = name === 'webkit' ? await webkit.launch() : name === 'firefox' ? await firefox.launch() :
  await chromium.launch({
    channel: name === 'chromium' ? undefined : name,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });

async function verify(page, trace, panel) {
  await page.locator('#dialog.pg-' + panel + ':not([hidden])').waitFor();
  await frames(page, 5);
  const actual = await page.evaluate(async () => {
    const { game } = await import('/src/main.ts');
    const { campaignMap, sheet, traceRoad } = await import('/src/heist/paper.ts');
    const { atlas, mission: { s }, env } = game.heist;
    const map = (s.stage === 'present' ? atlas.paper : env.root.getObjectByName('Military map')).material.map;
    const { width, height } = map.image;
    const reference = sheet(width, height);
    reference.drawImage(campaignMap().canvas, 0, 0);
    traceRoad(reference, s.trace);
    const image = pen => new Uint32Array(pen.getImageData(0, 0, width, height).data.buffer);
    const target = image(reference);
    const flat = document.getElementById('vellum');
    // Keep readbacks off the live canvases. Chromium can otherwise switch
    // their 2D rasterisation to the CPU partway through a trace.
    const pixels = canvas => {
      const copy = sheet(width, height);
      copy.drawImage(canvas, 0, 0);
      return image(copy);
    };
    const ui = flat && pixels(flat);
    const paper = pixels(map.image);
    const gpu = new Uint32Array(width * height);
    const renderer = game.engine.renderer;
    const gl = renderer.getContext();
    const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    const framebuffer = gl.createFramebuffer();
    try {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, framebuffer);
      const texture = renderer.properties.get(map).__webglTexture;
      if (!texture) throw Error('The map has not been drawn');
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Unreadable map');
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(gpu.buffer));
      if (gl.getError() !== gl.NO_ERROR) throw Error('Error reading map pixels');
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
      gl.deleteFramebuffer(framebuffer);
    }
    let uiDiff = 0, paperDiff = 0, gpuDiff = 0;
    for (let y = 0; y < height; y++) {
      const row = (height - y - 1) * width;
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (ui && paper[i] !== ui[i]) uiDiff++;
        if (target[i] !== paper[i]) paperDiff++;
        if (paper[i] !== gpu[row + x]) gpuDiff++;
      }
    }
    return { trace: s.trace, width, height, flat: !!flat, uiDiff, paperDiff, gpuDiff };
  });
  assert.deepEqual(actual, { trace, width: 2048, height: 1280, flat: panel === 'chart', uiDiff: 0, paperDiff: 0, gpuDiff: 0 });
}

async function check(touch, panel) {
  const page = await browser.newPage({
    viewport: touch ? { width: 844, height: 390 } : { width: 1440, height: 900 },
    isMobile: touch && name !== 'firefox', hasTouch: touch
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.addInitScript(({ key, run }) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ slots: { story: run }, last: 'story' }));
    }, { key: namespace, run: { ...run, resume: checkpoints[panel] } });
    const point = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    const click = key => {
      const node = page.locator('#menu [data-key="' + key + '"]');
      return touch ? node.tap() : node.click();
    };
    async function load() {
      await page.goto(url);
      await click('slots');
      await click('load/story');
    }
    async function control(action, key) {
      if (!touch) return page.keyboard.press(key);
      const { x, y } = await touchPoint(page, action);
      await point(x, y);
    }
    async function post(index) {
      const [, u, v] = posts[index];
      const r = await page.locator('#vellum').boundingBox();
      await point(r.x + r.width * u, r.y + r.height * v);
    }
    await load();
    if (panel === 'chart') {
      await verify(page, [], 'chart');
      await post(3);
      await verify(page, [], 'chart');
      await post(8);
      await verify(page, [8], 'chart');
      await control('pause', 'p');
      await page.locator('#menu.pause').waitFor();
      await load();
      await verify(page, [8], 'chart');
      await post(7);
      await verify(page, [8, 7], 'chart');
      await control('view', 'v');
      await verify(page, [8, 7], 'chart');
      await post(6);
      await verify(page, [8, 7, 6], 'proof');
    } else {
      await verify(page, [8, 7, 6], 'case');
      await control('view', 'v');
      await verify(page, [8, 7, 6], 'case');
    }
    assert.deepEqual(errors, []);
    console.log(name, touch ? 'touch' : 'mouse', panel, 'all pixels matched');
  } finally {
    await page.close();
  }
}

try {
  for (const touch of [false, true]) for (const panel of ['chart', 'case']) await check(touch, panel);
} finally {
  await browser.close();
}
