// Check both camera perspectives on the real heist renderer. Run with
// INTERIOR_SHOTS=.work/interior node scripts/interior-check.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, webkit } from 'playwright';
import { createServer } from 'vite';

const shots = process.env.INTERIOR_SHOTS;
const touch = !!process.env.INTERIOR_TOUCH;
const bench = !!process.env.INTERIOR_BENCH;
const filter = process.env.INTERIOR_ROOMS?.split(',');
const kind = process.env.INTERIOR_BROWSER ?? 'chrome';
const errors = new Set();
const record = message => errors.add(String(message).slice(0, 700));
let server, browser;
try {
  if (shots) await mkdir(shots, { recursive: true });
  if (!process.argv[2]) {
    server = await createServer({
      cacheDir: '.work/interior/vite',
      server: { host: '127.0.0.1', hmr: false, watch: null },
      optimizeDeps: { include: ['three', 'meshoptimizer'], noDiscovery: true }
    });
    await server.listen();
  }
  const url = new URL('/__interior_check', process.argv[2] ?? server.resolvedUrls.local[0]);
  browser = kind === 'webkit' ? await webkit.launch() : await chromium.launch({
    channel: kind === 'chrome' ? 'chrome' : undefined,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });
  const page = await browser.newPage({
    viewport: touch ? { width: 895, height: 415 } : { width: 1200, height: 675 },
    isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1
  });
  page.on('pageerror', record);
  page.on('console', message => { if (message.type() === 'error') record(message.text()); });
  page.on('response', r => { if (r.status() >= 400) record(r.status() + ' ' + r.url()); });
  await page.route(url.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>'
  }));
  await page.exposeFunction('saveRoom', async name => {
    if (shots) await page.screenshot({ path: join(shots, name + '.jpg'), type: 'jpeg', quality: 94, scale: 'css' });
  });
  await page.goto(url.href);
  const result = await page.evaluate(async ({ bench, filter }) => {
    const [{ createEngine }, { createHeist }, { entrant }, { openFloor }, { present, reveal }] =
      await Promise.all([import('/src/engine.ts'), import('/src/heist/index.ts'), import('/src/heist/motion.ts'),
        import('/src/heist/space.ts'), import('/src/heist/presentation.ts')]);
    const engine = await createEngine(document.querySelector('canvas'));
    const { renderer, prefs } = engine;
    const start = performance.now();
    const game = await createHeist(engine, { mode: 'story', difficulty: 'standard', rider: 0, seed: 8 });
    const setup = Math.round(performance.now() - start);
    const { s, field } = game.mission;
    const { scene } = game.env;
    const check = (ok, message) => { if (!ok) throw Error(message); };
    // Send rays into the taller hall's side at and above the gym windows.
    // The two rooms must keep independent backing even after crossing x=36.
    const { rooms, openings, chamber, floorY } = await import('/src/heist/plan.ts');
    const { Box3, Raycaster, Vector3 } = await import('/node_modules/three/build/three.module.js');
    const { spaces } = game.env;
    // A zero normal can invalidate a lit pixel and leave dark bars through
    // the glow around it. Shared buffers may contain unused pole vertices.
    const visited = new Map();
    let vertices = 0;
    for (const [room, { objects, walls }] of spaces) {
      for (const group of [objects, walls]) group.traverse(mesh => {
        if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial) return;
        const normal = mesh.geometry.attributes.normal;
        if (!normal) return;
        const index = mesh.geometry.index;
        if (!visited.has(normal)) visited.set(normal, new Uint8Array(normal.count));
        const seen = visited.get(normal);
        for (let j = 0; j < (index?.count ?? normal.count); j++) {
          const i = index ? index.getX(j) : j;
          if (seen[i]) continue;
          seen[i] = 1;
          vertices++;
          const x = normal.getX(i), y = normal.getY(i), z = normal.getZ(i);
          const n = x * x + y * y + z * z;
          if (!(n > 0.99 && n < 1.01)) throw Error('Invalid normal in ' + [room.id, mesh.name, i, n]);
        }
      });
    }
    check(vertices > 0, 'Missing interior surfaces');
    const { exposure } = await import('/src/heist/lights.ts');
    const leaves = structuredClone(s.leaves);
    for (const [sign, hall] of [[1, rooms.brief], [-1, rooms.lecture]]) {
      const shell = spaces.get(hall).walls;
      shell.updateMatrixWorld(true);
      const ray = new Raycaster(new Vector3(), new Vector3(-sign, 0, 0), 0.02, 1.9);
      for (const y of [1, 4.8, 8.8, hall.height - 0.35]) for (let z = 68.8; z < 91.8; z += 1.5) {
        ray.ray.origin.set(17 * sign, y, z);
        check(ray.intersectObject(shell).length > 0, 'Gap at ' + [hall.id, y, z]);
      }
    }
    // Measure the top of the stone and inlay against the navigation
    // height, and check standing clearance at both handrails.
    const stairs = spaces.get(rooms.grand).walls;
    stairs.updateMatrixWorld(true);
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0.01, 2.04);
    for (let i = 0; i < 36; i++) for (const x of [-5.4, -5.18, -2.26, 0, 2.26, 5.18, 5.4]) {
      const z = rooms.grand.z1 - 2.25 - i * 0.5;
      const height = floorY(x, z);
      check(openFloor(x, z, leaves), 'Grand stair blocked at ' + [x, z]);
      down.ray.origin.set(x, height + 2, z);
      const tread = down.intersectObject(stairs)[0];
      check(tread && Math.abs(tread.point.y - height) < 0.008, 'Obstructed stair tread at ' + [x, z]);
      if (Math.abs(x) === 5.4) {
        // Leave room for the outside arm at the edge of the walking path.
        down.ray.origin.set(x + Math.sign(x) * 0.28, height + 1.57, z);
        const rail = down.intersectObject(stairs)[0];
        check(rail && rail.point.y < height + 0.5, 'Rail intersects rider at ' + [x, z, rail?.object.name, rail?.point.y]);
      }
    }
    for (const first of [true, false]) {
      prefs.first = first;
      const here = entrant(0, -110);
      for (const open of [0, 0.01, 1, 0]) {
        leaves.office.open = open;
        game.env.update(0, here, leaves, []);
        const visible = spaces.get(rooms.gallery).objects.visible;
        check(visible === (open > 0), 'Closed or opening study door lost its sightline');
      }
      for (const leaf of Object.values(leaves)) leaf.open = 1;
      for (const o of openings) {
        const side = o.side;
        const edge = sign => entrant(o.x + (side ? sign : 0), o.z + (side ? 0 : sign));
        for (const sign of [-1, 1]) {
          game.env.update(0, edge(sign), leaves, []);
          const end = edge(-sign), hall = chamber(end.x, end.z);
          const other = hall === rooms.gym ? game.env.gym.root : spaces.get(hall).objects;
          check(other.visible, 'Hidden room across ' + o.id + ' from side ' + sign);
        }
      }
      for (const id of Object.keys(leaves)) leaves[id].open = s.leaves[id].open;
    }
    const { target } = await import('/src/heist/focus.ts');
    const { dossier, pins } = await import('/src/heist/intelligence.ts');
    const targets = {
      desk: [dossier.official, dossier.sealed], letters: [dossier.official, dossier.sealed],
      closed: [dossier.drawer], drawer: [dossier.field], personal: [dossier.familypost],
      map: pins, pin: [pins[0]]
    };
    const positions = {
      keeper: [-56, -2.455, 0, -0.336, true], armed: [-56, -2.455, 0, -0.336, true],
      partial: [-56, -2.455, 0, -0.336], active: [-56, -2.455, 0, -0.336], side: [-54.772, -2.377, -0.792, -0.174, true],
      rear: [-56.533, -5.82, 2.81, -0.21, true],
      table: [0, 101.34, 0, -0.37], gym: [0, 90, 0, 0.12], arcade: [0, 60, -1.53, 0.04],
      enterA: [0, 54.01, 0, 0.09], enterB: [0, 53.99, 0, 0.09],
      exitA: [0, -10.01, Math.PI, 0.11], exitB: [0, -9.99, Math.PI, 0.11],
      gate: [0, 52.6, 0, 0.108], cloister: [-18.6, 35.96, 0.398, 0.13],
      well: [-1.87, 31.1, 0.157, 0.043], bell: [0.132, 26.32, -0.068, -0.221],
      basin: [-0.686, 25.928, 0.184, -0.05, true], edge: [7.1, 18.97, -1.943, 0.127],
      hearth: [-4.61, -5.45, 0.111, 0.14], night: [-2.122, -6.651, Math.PI, 0.144], stairgate: [1.4, 3.474, -0.093, 0.1],
      lower: [0, -15.841, 0, 0.28], turn: [0.695, -21.414, -1.626, 0.28],
      upper: [-0.512, -25.764, 0.109, 0.266], descent: [1.717, -28.94, 3.03, -0.128],
      sidewall: [-5.401, -15.45, 0.045, 0.16], tread: [0, -14.666, 0, -0.476, true],
      court: [3, 49, -0.07, 0.04], stairs: [0, -11, 0, 0.3], tower: [-38, -73, -1.46, 0.21],
      stacks: [-43.26, 33.12, 1.02, 0.063], aisle: [-44.08, 42.61, -0.71, 0],
      library: [-44, 47, -0.16, 0], scribe: [-36, -50, 0.04, -0.08], walk: [4, -37, -1.58, 0.03],
      mess: [44, 13.6, 0, -0.032], gallery: [-18, -100, 1.55, 0.03], door: [-0.6, -103.2, 0, 0.02], hall: [0, -108.5, 0, 0.075],
      office: [-5, -115, 0.72, -0.08], return: [0, -123, Math.PI, 0.08],
      desk: [0, -117.82, 0, -0.28], letters: [-0.08, -118.6, 0, -0.53, true],
      personal: [4.78, -109.574, 0, -0.417], detail: [1.24, -118.513, -0.123, -0.531],
      closed: [-5.72, -110.666, 0, -0.53], drawer: [-5.72, -111, 0, -0.49, true], cabinet: [-6.36, -123, -1.62, 0.1, true],
      cross: [-4.37, -124.92, Math.PI / 2, 0.036],
      windows: [1.2, -122.01, -0.15, 0.3],
      map: [5, -116.81, Math.PI / 2, 0.1], pin: [7.3, -118.85, 1.55, 0, true],
      unhooked: [5, -116.81, Math.PI / 2, 0.1], bare: [5, -116.81, Math.PI / 2, 0.1],
      copy: [5, -116.81, Math.PI / 2, 0.1],
      brief: [43, 78, -1.5, 0.22], lecture: [-40, 78, 1.5, 0.2], speaker: [34, 75.54, Math.PI, 0.012]
    };
    renderer.info.autoReset = false;
    const frames = {};
    const thresholds = {};
    const sample = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rAF = () => new Promise(resolve => requestAnimationFrame(resolve));
    const round = n => Math.round(n * 10) / 10;
    const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
    for (const [label, [x, z, yaw, pitch, flame = false]] of Object.entries(positions)) {
      if (filter && !filter.includes(label)) continue;
      check(openFloor(x, z, s.leaves), label + ' sample is blocked');
      s.engaged = label === 'unhooked' ? [0, 1] : [];
      s.carrying = label === 'bare' || label === 'copy';
      s.recon.fitted = label === 'copy';
      if (label === 'speaker') {
        s.prizes.push('map');
        check(present(s, 'map', field), 'Presentation refused');
        reveal(s, field);
        s.show = 1.8;
      } else {
        s.stage = label === 'table' ? 'planning' : z < -106 ? 'study' : 'scout';
        s.player = { ...entrant(x, z), yaw, pitch, flame };
        s.drawer = Number(label === 'drawer');
        s.elapsed = 35;
      }
      const keeper = ['keeper', 'armed', 'partial', 'active', 'side', 'rear'].includes(label);
      const selected = keeper && label !== 'keeper';
      s.shutters.rows = !selected ? [-1, -1, -1] : label === 'partial' ? [-1, 2, -1] : [1, 0, 2];
      s.shutters.phase = !selected ? 'idle' : label === 'armed' ? 'armed' : 'dark';
      const before = JSON.stringify(s);
      for (const first of [true, false]) {
        prefs.first = first;
        const key = label + (first ? '-first' : '-third');
        for (let n = 0; n < 5; n++) game.render(1 / 15);
        renderer.info.reset();
        game.render(1 / 60);
        const { calls, triangles } = renderer.info.render;
        const { geometries, textures } = renderer.info.memory;
        const stats = frames[key] = { calls, triangles, geometries, textures };
        check(before === JSON.stringify(s), 'Renderer changed the mission in ' + key);
        check(game.camera.matrixWorld.elements.every(Number.isFinite), 'Invalid camera for ' + key);
        check(renderer.getContext().getError() === 0, 'WebGL error in ' + key);
        if (label === 'desk' && prefs.quality > 0) {
          const { poolShadow } = game.env;
          check(poolShadow.intensity > 0 && poolShadow.position.y > 13, 'Unlit study desk');
        }
        if (label === 'letters') {
          const light = scene.getObjectByName('Lesser magic');
          check(light.visible && light.material.uniforms.power.value > 0.95, 'Flame failed to light');
          check(game.env.hand.position.distanceTo(light.position) < 0.095, 'Blue light left the hand');
        }
        // Samples 2 cm apart should retain their lighting on either
        // side of the full outdoor shadow projection.
        if (/^(enter|exit)[AB]$/.test(label)) {
          sample.drawImage(renderer.domElement, 0, 0, 96, 48);
          const image = sample.getImageData(0, 0, 96, 48).data;
          const rgb = image.filter((_, i) => i % 4 !== 3);
          check(mean(rgb) > 3, key + ' is dark');
          const name = label.slice(0, -1) + first;
          const previous = thresholds[name];
          if (previous) {
            stats.delta = round(mean(rgb.map((c, i) => Math.abs(c - previous[i]))));
            check(stats.delta < 5, 'Light jumped at ' + key + ' by ' + stats.delta);
          }
          thresholds[name] = rgb;
        }
        if (keeper) {
          const box = scene.getObjectByName(dossier.shutters.name);
          const bounds = new Box3().setFromObject(box, true);
          check(Math.abs(bounds.min.y - 0.9) < 0.003, 'Keeper’s box sits at ' + bounds.min.y);
          if (x === -56) check(target(s)?.id === 'shutters', 'Patrol lamps unreachable from ' + key);
          for (const [i, wing] of s.shutters.rows.entries()) {
            const slide = box.getObjectByName('Shutter ' + i);
            const carriage = wing === -1 ? 0.431 : (wing - 1) * 0.24;
            check(Math.abs(slide.position.x - carriage) < 0.002, 'Incorrect wing in ' + key);
            // Aim perpendicular to the engraving through each lamp.
            for (let lens = 0; lens < 3; lens++) {
              const origin = new Vector3((lens - 1) * 0.24, slide.position.y, 0.38).applyMatrix4(slide.parent.matrixWorld);
              const direction = new Vector3(0, 0, -1).transformDirection(slide.parent.matrixWorld);
              const hit = new Raycaster(origin, direction, 0, 0.5).intersectObject(box)[0];
              const lit = s.shutters.phase !== 'dark' || wing !== lens;
              check(!!hit && (hit.object.name === 'ember') === lit, key + ' row ' + i + ' lamp ' + lens);
            }
          }
        }
        if (label === 'bell') {
          check(target(s)?.id === 'gong', 'Exercise bell is out of reach in ' + key);
          const origin = game.camera.position, ray = new Raycaster();
          const end = new Vector3().copy(dossier.gong).sub(origin);
          ray.camera = game.camera;
          ray.far = end.length() - 0.004;
          ray.set(origin, end.normalize());
          const block = ray.intersectObject(spaces.get(rooms.court).objects).find(entry => entry.object.isMesh &&
            entry.object.visible && !entry.object.material.transparent);
          check(!block, key + ' bell blocked by ' + block?.object.name + ' at ' + block?.point.toArray());
        }
        if (targets[label]) {
          const objects = spaces.get(rooms.office).objects;
          const origin = game.camera.position, ray = new Raycaster();
          ray.camera = game.camera;
          for (const subject of targets[label]) {
            const v = new Vector3().copy(subject).sub(origin);
            ray.far = v.length() - (subject.id ? 0.003 : 0.093);
            ray.set(origin, v.normalize());
            const block = ray.intersectObject(objects).find(hit => hit.object.isMesh &&
              hit.object.visible && !hit.object.material.transparent);
            check(!block, key + ' blocked ' + (subject.id ?? 'map pin') + ' behind ' + block?.object.name + ' at ' + block?.point.toArray());
          }
        }
        if (label === 'closed' || label === 'drawer') {
          const field = scene.getObjectByName(dossier.field.name);
          check(field.visible === (label === 'drawer'), 'Report visibility disagrees with drawer position');
        }
        if (label === 'copy' || label === 'map' || label === 'bare') {
          const ray = new Raycaster();
          ray.camera = game.camera;
          for (const x of [-1.96, -1.31, -0.65, 0, 0.65, 1.31, 1.96]) {
            ray.set(new Vector3(7.5, 14.05, -116.81 + x), new Vector3(1, 0, 0));
            const hit = ray.intersectObject(spaces.get(rooms.office).objects).find(entry =>
              entry.object.isMesh && entry.object.visible && !entry.object.material.transparent);
            const wanted = label === 'copy' ? 'Classroom chart' : label === 'map' ? 'Military map' : 'timber';
            check(hit?.object.name === wanted, key + ' expected ' + wanted + ' but saw ' + hit?.object.name);
          }
        }
        await window.saveRoom(key);
        if (['night', 'mess', 'gallery', 'office'].includes(label)) {
          const light = exposure(s.player, s.extinguished);
          const brightness = value => {
            prefs.nightLift = value;
            game.render(0);
            sample.drawImage(renderer.domElement, 0, 0, 96, 48);
            const image = sample.getImageData(0, 0, 96, 48).data;
            return mean(image.filter((_, i) => i % 4 !== 3));
          };
          const low = brightness(0), high = brightness(1);
          stats.lift = round(high - low);
          check(high > low + 1, key + ' shadow adjustment did not affect the image');
          check(exposure(s.player, s.extinguished) === light && before === JSON.stringify(s),
            key + ' shadow adjustment changed stealth');
          await window.saveRoom(key + '-lift');
          prefs.nightLift = 0;
        }
        if (!bench || !['table', 'court', 'hall', 'desk', 'speaker'].includes(label)) continue;
        const dt = [], cpu = [];
        let last = await rAF();
        for (let n = 0; n < 64; n++) {
          const time = await rAF();
          const then = performance.now();
          game.render(1 / 60);
          if (n >= 12) {
            dt.push(time - last);
            cpu.push(performance.now() - then);
          }
          last = time;
        }
        stats.fps = round(1000 / mean(dt));
        stats.ms95 = round(dt.sort((a, b) => a - b)[Math.floor(dt.length * 0.95)]);
        stats.cpu = round(mean(cpu));
      }
    }
    game.dispose();
    check(!scene.children.length, 'Interior retained after disposal');
    return { frames, setup, vertices, quality: prefs.quality };
  }, { bench, filter });
  assert.deepEqual([...errors], []);
  console.log({ kind, touch, setupMs: result.setup, vertices: result.vertices, quality: result.quality });
  console.table(result.frames);
} finally {
  await browser?.close();
  await server?.close();
}
