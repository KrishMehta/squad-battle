/** Exercise the game mixer through real browser decoders, isolated from the render loop. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';
import { createServer } from 'vite';

const phone = process.argv.includes('--phone');
const name = ['webkit', 'firefox', 'chromium', 'msedge'].find(n => process.argv.includes('--' + n)) ?? 'chrome';
const root = '.work/sound/' + name + (phone ? '-touch' : '');
const engine = { chrome: chromium, msedge: chromium, chromium, firefox, webkit }[name];
const html = String.raw`<!doctype html>
<meta name="viewport" content="width=device-width">
<button id="unlock">Sound</button>
<script type="module">
  import { PerspectiveCamera } from '/node_modules/three/build/three.module.js';
  import { Sound } from '/src/audio/index.ts';
  const sound = new Sound({ muted: true });
  const frame = { scene: 'title' };
  const camera = new PerspectiveCamera();
  const costs = [];
  const peaks = [0, 0, 0];
  const decoded = [];
  const meters = [];
  const signal = new Float32Array(2048);
  const clear = () => peaks.fill(0);
  let previous;
  let count = 0;
  function sample(t) {
    const dt = Math.min(100, t - (previous ?? t)) / 1000;
    previous = t;
    if (frame.scene === 'race') frame.beat = (frame.beat ?? 0) + dt * 3.97;
    if (frame.speech && !sound.paused) frame.speech.age += dt;
    const start = performance.now();
    sound.update(dt, camera, frame);
    costs.push(performance.now() - start);
    if (sound.library) {
      const buffers = [...sound.library.decoded.values()];
      decoded.push(buffers.reduce((n, b) => n + b.length * b.numberOfChannels * 4, 0));
    }
    meters.forEach((analyser, i) => {
      analyser.getFloatTimeDomainData(signal);
      const mean = signal.reduce((n, x) => n + x * x, 0) / signal.length;
      peaks[i] = Math.max(peaks[i], Math.sqrt(mean));
    });
    requestAnimationFrame(sample);
  }
  function pressed() {
    if (count++ === 1) sound.set({ muted: false });
    sound.unlock();
    if (!sound.ctx || meters.length) return;
    // Keep analysers pulling new frames after the last source ends.
    const floor = sound.ctx.createConstantSource();
    floor.offset.value = 1e-10;
    floor.connect(sound.mixer.air);
    floor.start();
    const splitter = sound.ctx.createChannelSplitter(2);
    sound.mixer.master.connect(splitter);
    for (let i = 0; i < 2; i++) {
      meters.push(sound.ctx.createAnalyser());
      splitter.connect(meters[i], i);
    }
    meters.push(sound.ctx.createAnalyser());
    sound.mixer.air.connect(meters[2]);
  }
  document.querySelector('button').onclick = pressed;
  requestAnimationFrame(sample);
  window.lab = { sound, camera, frame, costs, peaks, clear, decoded };
</script>`;

async function run(browser, url) {
  const context = await browser.newContext({
    hasTouch: phone,
    ...(phone && engine !== firefox ? { isMobile: true } : {}),
    viewport: phone ? { width: 844, height: 390 } : { width: 1280, height: 720 }
  });
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if (r.url().endsWith('.mp3')) requests.push(new URL(r.url()).pathname.split('/').at(-1));
  });
  await page.route('**/foley.mp3', route => route.abort(), { times: 1 });
  await page.route('**/voices.mp3', route => route.abort(), { times: 1 });
  await page.route('**/highwall.mp3', async route => {
    const response = await route.fetch();
    const bytes = (await response.body()).subarray(0, 90000);
    await route.fulfill({ body: bytes, contentType: 'audio/mpeg' });
  }, { times: 1 });
  await page.route('**/listen', route => route.fulfill({ contentType: 'text/html', body: html }));
  const press = () => phone ? page.tap('button') : page.click('button');
  const wait = (condition, timeout = 13000) => page.waitForFunction(condition, undefined, { timeout });
  const volume = patch => page.evaluate(values => lab.sound.set(values), patch);
  const scene = (mode, values = {}) => page.evaluate(([mode, values]) => {
    Object.assign(lab.frame, {
      scene: mode, tension: 0, speed: 0, light: false, first: false, carrying: false,
      beat: undefined, study: undefined, speech: undefined, ...values
    });
  }, [mode, values]);
  const heard = () => page.evaluate(() => lab.peaks.slice());
  const expectMusic = track => page.waitForFunction(name => {
    const music = lab.sound.music;
    return music?.name === name && music.level.gain.value > 0.03;
  }, track, { timeout: 13000 });
  try {
    await page.goto(url + 'listen');
    await wait('window.lab');
    await press();
    assert.deepEqual(requests, []);
    assert.equal(await page.evaluate('!!lab.sound.ctx'), false, 'muted gesture');
    await press();
    await wait('lab.sound.library?.decoded.size === 3 && Math.min(...lab.peaks.slice(0,2)) > 0.001');
    assert.equal(requests.filter(n => n === 'foley.mp3').length, 2);
    await expectMusic('standards');
    const rate = await page.evaluate("lab.sound.library.decoded.get('foley').sampleRate");
    const lead = await page.evaluate('lab.sound.library.lead');

    await scene('race', { speed: 32, power: 0.74 });
    await expectMusic('highwall');
    assert.equal(requests.filter(n => n === 'highwall.mp3').length, 2);
    await wait("lab.sound.latest.has('wing')");
    await scene('mats', { room: 'gym', tension: 0.87 });
    await expectMusic('chalk');
    await page.evaluate(() => {
      lab.sound.cue('punch');
      lab.sound.cue('hit', { x: 0.6, y: 0.3, z: -0.6 });
      lab.sound.cue('gasp');
    });
    await wait('[...lab.sound.mixer.voices].filter(v => v.range === 11).length === 2');
    await wait("lab.sound.bed?.name === 'stands' && lab.sound.bed.level.gain.value > 0.47");

    assert.ok(!requests.includes('voices.mp3'), 'the watch is only loaded for the heist');
    // The briefing has no automatic steps or breathing. Isolate the real effects channel.
    await scene('briefing', { room: 'office' });
    await expectMusic('watch');
    await volume({ music: 0, ambience: 0 });
    await wait('!lab.sound.mixer.voices.size');
    await page.waitForTimeout(720);
    await page.evaluate(() => lab.clear());
    await page.waitForTimeout(220);
    assert.ok(Math.max(...await heard()) < 0.001, 'music and room tone off');
    // Turn one guard's head, pass behind a door, pause and resume mid-line.
    await wait("lab.sound.library.decoded.has('voices')");
    assert.equal(requests.filter(n => n === 'voices.mp3').length, 2);
    await page.evaluate(() => {
      lab.clear();
      lab.frame.speech = { voice: 'well', age: 0, blocked: 0, point: { x: 3, y: 0, z: 0 } };
    });
    await wait('lab.sound.mixer.speaker?.anchor.pan.pan.value > 0.7 && lab.peaks[1] > 0.01');
    const talking = await heard();
    assert.ok(talking[1] > 2 * talking[0], JSON.stringify(talking));
    await page.evaluate(() => {
      lab.original = lab.sound.mixer.speaker.node;
      lab.frame.speech.point = { x: -3, y: 0, z: 0 };
    });
    await wait('lab.sound.mixer.speaker?.anchor.pan.pan.value < -0.8');
    await page.evaluate(() => {
      lab.frame.first = true;
      lab.frame.speech.blocked = 0.9;
    });
    await wait('lab.sound.mixer.speaker?.anchor.air.frequency.value < 1000');
    assert.ok(await page.evaluate('lab.original === lab.sound.mixer.speaker.node'));
    assert.ok(await page.evaluate('lab.sound.mixer.speaker.anchor.gain.gain.value < 0.39'));
    await page.evaluate(() => lab.sound.pause(true));
    await wait("lab.sound.ctx.state === 'suspended' && !lab.sound.mixer.speaker");
    await page.evaluate(() => {
      lab.clear();
      lab.frame.speech.age = 2.5;
      lab.frame.speech.blocked = 0;
      lab.sound.pause(false);
    });
    await press();
    await wait('lab.sound.mixer.speaker?.anchor.pan.pan.value < -0.8 && lab.peaks[0] > 0.01');
    const resumed = await heard();
    assert.ok(resumed[0] > 2 * resumed[1], JSON.stringify(resumed));
    assert.ok(await page.evaluate('lab.sound.mixer.speaker.started < lab.sound.ctx.currentTime - 2.4'));
    await page.evaluate(() => {
      lab.frame.first = false;
      lab.frame.speech = undefined;
    });
    await wait('!lab.sound.mixer.speaker && !lab.sound.mixer.voices.size');
    await page.waitForTimeout(360);

    const step = async (angle, obstruction = 0) => {
      await page.evaluate(angle => { lab.camera.rotation.y = angle; }, angle);
      await page.waitForTimeout(130);
      await page.evaluate(obstruction => {
        lab.clear();
        lab.sound.cue('stone', { x: 2.7, y: -0.45, z: 0 }, 1, obstruction);
      }, obstruction);
      await page.waitForTimeout(340);
      return heard();
    };
    const right = await step(0), left = await step(Math.PI), blocked = await step(0, 1);
    assert.ok(right[1] > 2 * right[0] && left[0] > 2 * left[1], JSON.stringify({ right, left }));
    assert.ok(blocked[1] < 0.57 * right[1], JSON.stringify({ right, blocked }));
    await page.evaluate(() => lab.sound.cue('murmur', { x: 4, y: 0, z: 0 }));
    await wait('lab.sound.mixer.voices.size > 0');
    await page.evaluate(() => {
      lab.camera.rotation.y = Math.PI;
      lab.frame.first = true;
    });
    await wait('[...lab.sound.mixer.voices].some(v => v.pan.pan.value < -0.7)');
    await volume({ effects: 0 });
    await page.waitForTimeout(360);
    await page.evaluate(() => lab.clear());
    await page.waitForTimeout(220);
    assert.ok((await heard()).slice(0, 2).every(x => x < 0.0001), 'effects off');

    await volume({ music: 0.7, effects: 0.9, ambience: 0.74 });
    await scene('heist', { room: 'corridor', first: true });
    await expectMusic('ledger');
    await wait("lab.sound.bed?.name === 'night'");
    await wait("lab.sound.library.decoded.has('foley')");
    await scene('heist', { room: 'office', study: true, light: true, first: true, tension: 0.24 });
    await expectMusic('watch');
    await page.evaluate(() => {
      lab.sound.cue('stone');
      lab.sound.cue('stone', { x: -2, y: -0.7, z: 1 }, 1, 0.3);
    });
    await wait("lab.sound.heldBreath > 0 && lab.sound.music.level.gain.value < 0.21");
    await wait("lab.sound.latest.has('stone') && lab.sound.remote.has('stone')");
    await scene('heist', { room: 'stairs', study: false, tension: 0.89 });
    await expectMusic('postern');
    await scene('heist', { room: 'office', light: true });
    await wait('lab.sound.flame?.level.gain.value > 0.02');
    await scene('escape', { room: 'court', effort: 0.73, carrying: true });
    await wait('!lab.sound.flame');
    await expectMusic('postern');
    await scene('presentation', { room: 'hall' });
    await expectMusic('standards');
    await wait("!lab.sound.library.decoded.has('voices')");
    await scene('victory', { room: 'open' });
    await expectMusic('departure');
    assert.equal(await page.evaluate('lab.sound.music.node.loop'), false);
    await page.evaluate(() => {
      lab.sound.cue('victory');
      lab.sound.pause(true);
    });
    await wait("lab.sound.ctx.state === 'suspended'");
    await page.evaluate(() => lab.sound.pause(false));
    await press();
    await wait("lab.sound.ctx.state === 'running'");
    await scene('loss', { room: 'hall' });
    await expectMusic('ledger');
    await volume({ muted: true });
    await wait("lab.sound.ctx.state === 'suspended'");
    const stats = await page.evaluate(() => {
      const sorted = lab.costs.slice().sort((a, b) => a - b);
      const n = sorted.length;
      return {
        frames: n, p95ms: sorted[Math.floor(n * 0.95)], p99ms: sorted[Math.floor(n * 0.99)], maxMs: sorted.at(-1),
        peakDecodedMiB: Math.max(...lab.decoded) / 1048576
      };
    });
    await page.evaluate(() => lab.sound.dispose());
    await wait('!lab.sound.ctx && !lab.sound.library');
    assert.deepEqual(errors, []);
    const summary = { engine: name, version: browser.version(), phone, rate, lead, right, left, blocked, talking, resumed, ...stats, requests };
    await mkdir(root, { recursive: true });
    await writeFile(root + '/check.json', JSON.stringify(summary, null, 2));
    console.log(summary);
  } catch (error) {
    console.log({ errors, requests });
    console.log(await page.evaluate(`window.lab && ({
       state: lab.sound.ctx?.state, read: [...(lab.sound.library?.decoded.keys() ?? [])],
       playing: lab.sound.music?.name, bed: lab.sound.bed?.name, peaks: lab.peaks,
       onsets: lab.sound.mixer?.onsets, time: lab.sound.ctx?.currentTime,
       latest:[...lab.sound.latest], frame: lab.frame, room: lab.sound.mixer?.lastRoom, gain: lab.sound.music?.level.gain.value
    })`));
    throw error;
  } finally {
    await context.close();
  }
}

const server = await createServer({
  configFile: false,
  cacheDir: root + '/vite',
  server: { host: '127.0.0.1', port: 5342, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }
});
await server.listen();
try {
  const launch = name === 'chrome' || name === 'msedge' ? { channel: name } : {};
  if (name === 'msedge' && process.env.EDGE_PATH) {
    delete launch.channel;
    launch.executablePath = process.env.EDGE_PATH;
  }
  if (name === 'chromium' && process.env.CHROMIUM_PATH) launch.executablePath = process.env.CHROMIUM_PATH;
  const browser = await engine.launch(launch);
  try {
    await run(browser, server.resolvedUrls.local[0]);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
