// Run against Vite with node scripts/hands-check.mjs http://127.0.0.1:5173.
// Pass individual cases such as near_52, roll_88 or reveal_69_t (third person).
// pick-sealed-11 captures frame 11 after pressing Use at 60 fps.
// HAND_MATRIX=1 checks both lens limits, HAND_UI=1 draws the live overlays,
// HAND_TOUCH=1 emulates landscape touch and HAND_SHOTS selects a JPEG folder.
// HAND_PRACTICE=1 equips the larger uniform and gloves.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

import { chromium, webkit } from 'playwright';

const url = new URL('/__hands', process.argv[2] || 'http://127.0.0.1:5173');
const shots = process.env.HAND_SHOTS;
if (shots) await mkdir(shots, { recursive: true });
const touch = !!process.env.HAND_TOUCH;
const ui = !!process.env.HAND_UI;
const [width, height] = (process.env.HAND_VIEW || (touch ? '844x390' : '1152x664')).split('x').map(Number);
const browser = process.env.HAND_BROWSER === 'webkit' ? await webkit.launch() :
  await chromium.launch({
    channel: process.env.HAND_BROWSER === 'chromium' ? undefined : 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []
  });

try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: touch ? 2 : 1, isMobile: touch, hasTouch: touch
  });
  const errors = new Set();
  const record = error => errors.add(String(error).slice(0, 350));
  page.on('pageerror', record);
  page.on('console', message => { if (message.type() === 'error') record(message.text()); });
  page.on('response', response => { if (response.status() >= 400) record(response.status() + ' ' + response.url()); });
  const styles = ['src/ui/base.css', 'src/ui/hud.css', 'src/ui/operations.css',
    'node_modules/@fontsource-variable/cinzel/index.css', 'node_modules/@fontsource-variable/crimson-pro/index.css'];
  await page.route(url.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">' +
      (ui ? styles.map(path => '<link rel="stylesheet" href="/' + path + '">').join('') : '') +
      '<style>body{margin:0}#world{display:block;width:100vw;height:100vh}</style><main id="game">' +
      '<canvas id="world"></canvas><div id="edge"></div><section id="hud" hidden></section>' +
      '<section id="dialog" hidden></section><section id="touch" hidden></section></main>'
  }));
  await page.goto(url.href);
  const study = await page.evaluateHandle(async ({ ui, touch, practice }) => {
    const [{ createEngine, preferences }, { createHeist }, { idleInput }, { heistPlayer }, { entrant },
      { byDoor, props }, { latch, heading, swing, openFloor }, { dossier }] = await Promise.all([
      import('/src/engine.ts'), import('/src/heist/index.ts'), import('/src/contracts.ts'),
      import('/scripts/heist-player.ts'), import('/src/heist/motion.ts'), import('/src/heist/plan.ts'),
      import('/src/heist/space.ts'), import('/src/heist/intelligence.ts')
    ]);
    const prefs = preferences();
    if (touch) prefs.device = 'touch';
    document.body.dataset.input = prefs.device;
    const engine = await createEngine(document.querySelector('canvas'), prefs);
    const rider = practice ? 4 : 0;
    const { presets } = await import('/src/rider/index.ts');
    const game = await createHeist(engine, { mode: practice ? 'practice' : 'story', difficulty: 'standard', seed: 8, rider });
    let hud, tactical;
    if (ui) {
      const [{ Overlay }, { TacticalUI }] = await Promise.all([
        import('/src/ui/hud.ts'), import('/src/ui/tactics.ts')
      ]);
      hud = new Overlay();
      tactical = new TacticalUI(key => game.choose(key));
    }
    const { s } = game.mission;
    const { scene } = game.env;
    const hero = scene.getObjectByName(presets[rider].name);
    const paper = scene.getObjectByName('Held document');
    const roll = scene.getObjectByName('Military chart roll');
    const glow = scene.getObjectByName('Lesser magic');
    const states = new Map();
    const pickups = new Map();
    const input = idleInput(), costs = [];
    const capture = name => states.set(name, game.save());
    const check = (ok, info) => { if (!ok) throw Error(info); };

    // Follow the normal input path to the chart and Battle Brief. Rendering
    // immutable snapshots later allows direct comparisons between FOVs.
    const pilot = heistPlayer(() => s, { route: 'east', style: 'quiet', diversion: true, exit: 'same' });
    const frames = new Set(['table', 'plan', 'door-armoury', 'file-clasp', 'file-decree', 'file-convoy',
      'file-official', 'file-sealed', 'chart', 'return', 'roll', 'reveal', 'decision']);
    for (const cmd of pilot) {
      if (cmd.choose) game.choose(cmd.choose);
      input.held = new Set(cmd.held);
      input.pressed = new Set(cmd.pressed);
      input.x = cmd.x ?? 0;
      input.y = cmd.y ?? 0;
      input.lookX = cmd.dx ?? 0;
      input.lookY = cmd.dy ?? 0;
      for (let i = 0; i < cmd.ticks && s.won == null; i++) {
        const before = input.pressed.has('use') ? game.save() : undefined;
        game.step(1 / 120, input);
        if (before && s.page === 'inspect' && !pickups.has(s.file)) pickups.set(s.file, before);
        input.pressed.clear();
        if (s.folding && s.folding < 1.23 && !states.has('rolling')) capture('rolling');
        if (s.folding && s.folding < 0.31 && !states.has('last')) capture('last');
        if (s.page === 'offer' && s.show > 0.36 && !states.has('unfold')) capture('unfold');
        if (s.stage === 'infiltration' && s.player.flame && !states.has('light')) capture('light');
        if (s.player.gesture > 0.357 && s.player.gesture < 0.46 && !states.has('signal')) capture('signal');
        if (s.carrying && s.stage === 'escape' && s.player.speed > 2.23 && !states.has('escape')) capture('escape');
        if (s.carrying && s.stage === 'escape' && s.reach && s.lastDoor && !states.has('carry-door')) capture('carry-door');
      }
      if (frames.has(cmd.frame)) capture(cmd.frame);
      if (s.won != null) break;
    }
    check(s.won && s.prizes.includes('map'), 'Pilot did not present the map');
    const restore = (name, snapshots = states) => {
      const state = snapshots.get(name);
      check(state, 'Missing study frame ' + name);
      for (const key in s) if (!(key in state)) delete s[key];
      Object.assign(s, structuredClone(state));
    };
    const custom = (name, base, alter) => { restore(base); alter(s, s.player); capture(name); };
    for (const selection of ['convoy', 'garrison', 'steel', 'seal']) {
      custom('offer-' + selection, 'reveal', s => {
        s.selection = selection;
        s.carrying = false;
        s.prizes = [selection];
        s.angle = Math.PI;
        s.zoom = 1;
      });
    }
    custom('feet', 'table', (_, p) => { p.pitch = -1.5; });
    custom('zoom', 'file-sealed', s => { s.zoom = 1; });
    custom('tilt', 'file-official', s => { s.tilt = 0.62; s.angle = -0.69; });
    custom('reverse', 'file-sealed', s => { s.angle = Math.PI; });
    custom('turned', 'zoom', s => { s.tilt = -0.862; s.angle = 0.961; });
    custom('side', 'zoom', s => { s.angle = Math.PI / 2; });
    custom('side-back', 'zoom', s => { s.angle = Math.PI / 2 + 0.21; });
    custom('side-object', 'file-clasp', s => { s.angle = Math.PI / 2 + 0.21; });
    custom('edge', 'zoom', s => { s.angle = 1.868; });
    custom('edge-left', 'zoom', s => { s.angle = -1.387; });
    custom('zoom-back', 'zoom', s => { s.angle = Math.PI; });
    custom('key', 'file-clasp', s => { s.file = 'key'; });
    custom('wax', 'file-clasp', s => { s.file = 'wax'; });
    for (const [label, range, open] of [['near', 0.69, 0], ['far', 1.61, 0], ['crack', 0.92, 0.14],
      ['close', 0.52, 0], ['carry-near', 0.81, 0], ['lamp', 0.62, 0]]) {
      custom(label, 'door-armoury', s => {
        const o = byDoor.armoury;
        s.leaves.armoury.open = open;
        const ring = latch(o, open);
        const p = s.player = entrant(ring.x - (label === 'far' ? 0.79 : 0.21), o.z + range);
        check(openFloor(p.x, p.z, s.leaves), label + ' is not traversable');
        p.yaw = heading(p, ring) - 0.166;
        p.pitch = -Math.atan2(0.514, range);
        p.flame = label === 'lamp';
        s.lastDoor = o.id;
        s.reach = ring;
        s.lift = 0.86;
        s.carrying = label === 'carry-near';
      });
    }
    for (const [label, angle] of [['inside', 0], ['ajar', 0.21]]) {
      custom(label, 'near', s => {
        const o = byDoor.armoury;
        s.leaves.armoury.open = angle;
        const ring = latch(o, angle);
        const p = s.player = entrant(ring.x + 0.08, ring.z - 0.69);
        check(openFloor(p.x, p.z, s.leaves), label + ' is not traversable');
        p.yaw = heading(p, ring) - 0.106;
        p.pitch = -0.758;
        s.reach = ring;
      });
    }
    for (const kind of ['light', 'carry', 'idle', 'walk', 'run', 'low', 'signal']) {
      custom('gallery-' + kind, 'roll', s => {
        const p = s.player = entrant(-20, -100);
        p.yaw = Math.PI / 2;
        p.pitch = -0.071;
        p.gait = 3.176;
        p.crouching = kind === 'low';
        p.low = +p.crouching;
        p.flame = kind === 'light' || kind === 'low';
        p.gesture = kind === 'signal' ? 0.47 : 0;
        p.speed = kind === 'walk' ? 2.34 : kind === 'run' ? 4.95 : 0;
        s.carrying = kind === 'carry';
        s.reach = undefined;
      });
    }

    for (const [name, base] of [['atlas', 'table'], ['atlas-near', 'close'], ['atlas-lean', 'gallery-low']]) {
      custom(name, base, (s, p) => {
        s.page = 'map';
        p.flame = false;
        p.pitch = -0.152;
        p.lean = name === 'atlas-lean' ? -1 : 0;
      });
    }
    for (const [name, base] of [['wall-page', 'file-sealed'], ['wall-zoom', 'zoom'], ['wall-back', 'reverse'],
      ['wall-atlas', 'atlas'], ['shelf-atlas', 'atlas'], ['lean-back', 'reverse']]) {
      custom(name, base, s => {
        const shelf = name === 'shelf-atlas', lean = name === 'lean-back';
        const p = s.player = shelf ? entrant(-7.2, -124) : lean ? entrant(0, -114) : entrant(8.17, -116.8);
        p.yaw = shelf || lean ? 0 : Math.PI / 2;
        p.pitch = -0.152;
        p.crouching = true;
        p.low = 1;
        p.lean = shelf ? -0.55 : lean ? 1 : 0;
        s.reach = undefined;
        if (s.page === 'inspect') s.returnPage = 'notes';
        check(openFloor(p.x, p.z, s.leaves), name + ' is not traversable');
      });
    }
    custom('stride', 'gallery-run', (_, p) => { p.gait = Math.PI - 0.47; });
    custom('guarded', 'gallery-low', (_, p) => { p.flame = false; p.speed = 1.14; p.gait = 0; });
    // Drive both releases through the same interaction and signet paths as play.
    custom('valve', 'file-decree', s => {
      s.page = '';
      s.tipTime = 0;
      s.line.age = s.line.hold;
      s.player = entrant(32, -2.43);
      s.player.pitch = -0.49;
      s.insights.push('watch');
      const ridoc = s.mates.find(c => c.name === 'Ridoc');
      Object.assign(ridoc, { x: 33.36, y: 0, z: -1.73, order: 'wait', tired: 0, reserve: 1 });
    });
    const wheel = idleInput();
    for (const [name, z] of [['wheel', -2.43], ['extended', -2.13], ['far-wheel', -1.65]]) {
      restore('valve');
      s.player.z = z;
      wheel.pressed.add('use');
      for (let i = 0; i <= 122; i++) {
        game.step(1 / 120, wheel);
        wheel.pressed.clear();
        if (i === 21 && name === 'wheel') capture('grasp-wheel');
        if (i === 48) capture(name);
        if (i === 73 && name === 'wheel') capture('turn-wheel');
        if (i === 121 && name === 'wheel') capture('steam');
      }
      if (name === 'far-wheel') {
        check(!s.valve && !s.reach, 'Turned the wheel from beyond arm’s reach');
      } else check(s.valve && !s.valve.frozen, 'The wheel did not open the line');
    }
    restore('valve');
    s.player.z = -1.86;
    s.player.pitch = -0.342;
    wheel.pressed.add('signal');
    game.step(1 / 120, wheel);
    wheel.pressed.clear();
    check(s.selected === 'Ridoc', 'Wrong cadet signalled for valve');
    game.choose('select/Ridoc');
    capture('valve-order');
    game.choose('order/cast');
    for (let i = 0; i < 268; i++) game.step(1 / 120, wheel);
    check(s.valve?.frozen, 'The wheel did not freeze');
    capture('ice');
    custom('ice-away', 'ice', s => { s.player = entrant(44, -39); s.time += 35; });
    custom('ice-return', 'ice', s => { s.time += 180; });
    // The night pass is a one-use way to talk through a real challenge.
    restore('file-decree');
    s.page = '';
    s.player = entrant(40, -38);
    s.player.pitch = -0.135;
    const dale = s.guards.find(g => g.name === 'Dale');
    Object.assign(dale, { x: 40, y: 6, z: -39.08, yaw: Math.PI, suspicion: 0.99 });
    const faceGuard = idleInput();
    for (let tick = 0; tick < 490; tick++) {
      game.step(1 / 120, faceGuard);
      if (s.passAt == null) continue;
      const frame = Math.round((s.time - s.passAt) * 120);
      if (frame === 19) capture('pass-lift');
      if (frame === 106) capture('pass');
      if (frame === 205) capture('pass-wave');
      if (frame === 331) capture('pass-away');
    }
    check(dale.mode === 'checking' && !s.graceUsed, 'failed to show the pass');
    const at = name => hero.getObjectByName(name).getWorldPosition(hero.position.clone());
    const round = v => Math.round(v * 1000) / 1000;
    const checkPickup = (id, frame) => {
      const file = dossier[id];
      const prop = file.kind === 'object' ? scene.getObjectByName(file.name) : paper;
      const label = id + ' frame ' + frame;
      check(s.page === 'inspect' && s.file === id && prop.visible, label + ' wrong item');
      if (frame <= 11) check(prop.position.distanceTo(file) < 0.001, label + ' moved ahead of fingers');
      if (frame >= 11 && frame <= 24) {
        const { x, y, z } = at('FingersR').sub(prop.position).applyQuaternion(prop.quaternion.clone().invert());
        const gap = prop === paper ? Math.hypot(Math.max(0, Math.abs(x) - prop.scale.x / 2),
          Math.max(0, Math.abs(y) - prop.scale.y / 2), z) : Math.hypot(x - 0.083, y - 0.019, z - 0.04);
        check(gap < 0.078, label + ' lost grip by ' + round(gap));
      }
      if (prop !== paper) return;
      const desk = props.find(b => b.kind === 'desk' && Math.abs(file.x - b.x) < b.w / 2 && Math.abs(file.z - b.z) < b.d / 2);
      if (!desk) return;
      const attr = paper.geometry.attributes.position;
      const point = hero.position.clone();
      for (let i = 0; i < attr.count; i++) {
        point.fromBufferAttribute(attr, i).applyMatrix4(paper.matrixWorld);
        if (Math.abs(point.x - desk.x) < desk.w / 2 && Math.abs(point.z - desk.z) < desk.d / 2) {
          check(point.y > desk.y + desk.h, label + ' page through desk by ' + round(desk.y + desk.h - point.y));
        }
      }
    };
    // Measure the skinned leather against the animated triangles, independently
    // of the grip targets. A joint inside the glove is not a contact point.
    const uniform = hero.getObjectByName('Uniform');
    const { skinIndex } = uniform.geometry.attributes;
    const pads = [];
    for (let i = 0; i < skinIndex.count; i++) {
      const bone = uniform.skeleton.bones[skinIndex.getX(i)].name;
      if (/^(Fingers|Tips|Thumb)[LR]$/.test(bone)) {
        pads.push({ i, key: bone.at(-1) + (bone.startsWith('Thumb') ? ' thumb' : ' fingertips') });
      }
    }
    const checkGrip = label => {
      const { widthSegments: nx, heightSegments: ny } = paper.geometry.parameters;
      const pos = paper.geometry.attributes.position;
      const delta = { 'L thumb': Infinity, 'R thumb': Infinity, 'L fingertips': Infinity, 'R fingertips': Infinity };
      const v = hero.position.clone();
      const local = hero.quaternion.clone().invert().multiply(paper.quaternion);
      const front = Math.sign(v.set(0, 0, 1).applyQuaternion(local).z);
      for (const { i, key } of pads) {
        const { x, y, z } = paper.worldToLocal(uniform.localToWorld(uniform.getVertexPosition(i, v)));
        if ((0.5 - Math.abs(x)) * paper.scale.x < 0.001 || (0.5 - Math.abs(y)) * paper.scale.y < 0.001) continue;
        const col = (x + 0.5) * nx, row = (0.5 - y) * ny;
        const u = col % 1, w = row % 1;
        const a = Math.floor(col) + (nx + 1) * Math.floor(row), b = a + nx + 1;
        // The plane's diagonal joins the bottom left and top right corners.
        const depth = u + w <= 1 ?
          pos.getZ(a) * (1 - u - w) + pos.getZ(a + 1) * u + pos.getZ(b) * w :
          pos.getZ(b + 1) * (u + w - 1) + pos.getZ(b) * (1 - u) + pos.getZ(a + 1) * (1 - w);
        const mm = 1000 * front * (z - depth) * paper.scale.z;
        delta[key] = Math.min(delta[key], key.endsWith('thumb') ? mm : -mm);
      }
      for (const [key, mm] of Object.entries(delta)) {
        check(mm >= -1.5 && mm <= 6, label + ' ' + key + ' clearance ' + round(mm) + ' mm');
      }
    };
    const heldOpen = /^(file-(sealed|official|convoy|decree)|tilt|reverse|wall-(page|zoom|back|atlas)|shelf-atlas|lean-back|zoom(-back)?|atlas(-lean|-near)?|reveal|offer-(convoy|garrison))$/;
    return {
      states: [...states.keys()],
      render(name, first, fov, shoulder) {
        const pickup = /^pick-([a-z]+)-(\d+)(-close)?$/.exec(name);
        if (pickup) {
          restore(pickup[1], pickups);
          if (pickup[3]) {
            const p = s.player, file = dossier[pickup[1]];
            p.x = file.x;
            p.z = file.z + 0.79;
            p.yaw = heading(p, file);
            p.pitch = -0.15;
            check(openFloor(p.x, p.z, s.leaves), name + ' is not traversable');
          }
        } else restore(name);
        prefs.first = first;
        prefs.shoulder = shoulder;
        prefs.fov = fov;
        const snapshot = JSON.stringify(game.save());
        // Let posture and grip settle without moving the interaction socket.
        for (let i = 0; i < 9; i++) {
          const start = performance.now();
          game.render(0.072);
          if (i >= 3) costs.push(performance.now() - start);
        }
        check(JSON.stringify(game.save()) === snapshot, name + ' changed the mission');
        if (pickup) {
          const controls = idleInput();
          controls.pressed.add('use');
          for (let i = 0; i < +pickup[2]; i++) {
            game.step(1 / 120, controls);
            controls.pressed.clear();
            game.step(1 / 120, controls);
            const state = JSON.stringify(game.save());
            game.render(1 / 60);
            check(JSON.stringify(game.save()) === state, 'Rendering changed a pickup');
            checkPickup(pickup[1], i + 1);
          }
        }
        const face = hero.getObjectByName('Face');
        check(face.layers.test(game.camera.layers) !== (game.camera.near < 0.05), name + ' incorrect mask');
        for (const light of scene.children) {
          if (light.isLight && light.castShadow) {
            check(face.layers.test(light.shadow.camera.layers), name + ' missing head shadow');
          }
        }
        const screen = v => v.clone().project(game.camera).toArray().slice(0, 2).map(round);
        const info = { left: screen(at('FingersL')), right: screen(at('FingersR')) };
        for (const side of ['L', 'R']) {
          const d = at('Shoulder' + side).distanceTo(at('Fingers' + side));
          check(d < 0.924, name + ' disconnected arm ' + side);
        }
        if (heldOpen.test(name)) {
          check(paper.visible, name + ' missing page');
          checkGrip(name + ' at ' + fov + ' degrees');
        }
        if (paper.visible) {
          const corners = [];
          const attr = paper.geometry.attributes.position;
          for (let i = 0; i < attr.count; i++) {
            const local = hero.position.clone().fromBufferAttribute(attr, i);
            corners.push(screen(paper.localToWorld(local)));
          }
          const x = corners.map(p => p[0]), y = corners.map(p => p[1]);
          info.paper = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
          if (first && /^(zoom|tilt|turned|file-|reveal|unfold|atlas|side|edge)/.test(name)) {
            check(info.paper.every(v => Math.abs(v) < 0.99), name + ' cropped evidence');
          }
          if (s.page === 'inspect' && !pickup) {
            check(info.paper.every(v => Math.abs(v) < 0.99), name + ' document outside frame');
            if (!first && game.camera.near > 0.05) {
              // Test the rendered silhouette. The head joint alone misses the braid.
              const [left, low, right, high] = info.paper;
              const point = hero.position.clone();
              for (const mesh of [face, hero.getObjectByName('Hair')]) {
                for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
                  mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).project(game.camera);
                  if (point.y < low || point.y > high) continue;
                  check(shoulder > 0 ? point.x < left : point.x > right, name + ' document behind ' + mesh.name);
                }
              }
            }
          }
          if (first && (name === 'reveal' || name.startsWith('offer-'))) {
            check(info.paper[2] < -0.28, 'Evidence covers officers');
          }
          if (!first && name === 'reveal') {
            const head = screen(at('Head'));
            const margin = shoulder > 0 ? info.paper[0] - head[0] : head[0] - info.paper[2];
            check(margin > 0.07, 'The braid covers the chart at ' + fov + ' degrees');
            for (const officer of ['War College officer', 'Commandant', 'Wing instructor']) {
              const face = scene.getObjectByName(officer).getObjectByName('Head');
              const [x, y] = screen(face.getWorldPosition(hero.position.clone()));
              check(Math.abs(x) < 0.99 && Math.abs(y) < 0.99, officer + ' outside hearing');
              check(x < info.paper[0] || x > info.paper[2] || y > info.paper[3], 'Chart obscures ' + officer);
            }
          }
          if (first && s.page === 'map') {
            check(info.paper[2] < 0.085 && info.paper[0] < -Math.min(0.83, 1.96 / game.camera.aspect), 'Move map clear of orders');
            const uv = paper.geometry.attributes.uv;
            for (let i = 0; i < uv.count; i += 13) {
              const u = uv.getX(i), v = uv.getY(i);
              if (u < 0.18 || u > 0.82 || v < 0.1 || v > 0.9) continue;
              const point = paper.localToWorld(hero.position.clone().fromBufferAttribute(attr, i));
              point.project(game.camera);
              const hit = game.atlas.project((point.x + 1) / 2, (1 - point.y) / 2, game.camera);
              check(!!hit && Math.hypot(hit[0] - u, 1 - hit[1] - v) < 0.002, 'Missed map at ' + u + '/' + v);
            }
          }
        }
        const visible = point => point.every(v => Math.abs(v) < 1);
        if (first && (s.folding || name === 'far' || name === 'gallery-signal')) {
          check(visible(info.right), name + ' invisible reach');
        }
        if (first && name === 'gallery-carry') {
          check(visible(info.left) && visible(info.right), 'Invisible carry grip');
        }
        if (first && name === 'gallery-light') {
          check(visible(info.left) && visible(screen(glow.position)), 'Invisible light');
        }
        if (name.startsWith('pass')) {
          const pass = scene.getObjectByName('Folded night pass');
          check(pass.visible === (name !== 'pass-away'), 'Incorrect visibility of the pass');
          if (pass.visible) {
            info.pass = screen(pass.position);
            info.contact = round(pass.worldToLocal(at('FingersR')).distanceTo(hero.position.clone().set(0.093, -0.04, 0)));
            check(info.contact < 0.058, name + ' lost grip on the pass');
            if (first && name !== 'pass-lift') {
              check(visible(info.right) && info.pass[0] > 0.15 && info.pass[0] < 0.71, 'Pass covers the sentry');
              check(game.hud().marker === undefined, 'Route marker over the sentry');
            }
          }
        }
        const valve = scene.getObjectByName(dossier.pump.name);
        if (name === 'ice-away') check(!valve.visible, 'The distant bench was not culled');
        if (['valve', 'ice', 'ice-return', 'steam', 'wheel', 'extended', 'turn-wheel', 'grasp-wheel'].includes(name)) {
          check(valve.visible, 'Missing valve in ' + name);
        }
        if (s.valve && valve.visible) {
          const hub = scene.getObjectByName('Valve handwheel');
          const needle = scene.getObjectByName('Pressure needle');
          const cloud = scene.getObjectByName('Escaping steam');
          const frost = scene.getObjectByName('Rime on the valve');
          const grip = hub.localToWorld(hero.position.clone().set(0, 0.354, 0.219));
          info.grip = at('FingersR').sub(grip).toArray().map(round);
          if (s.reach?.x === dossier.pump.x && s.reach.z === dossier.pump.z) {
            check(Math.hypot(...info.grip) < 0.048, name + ' lost grip on the wheel');
          }
          info.needle = round(needle.rotation.z);
          check(frost.visible === s.valve.frozen, 'Ice on the wrong valve');
          if (name === 'steam') check(cloud.visible && info.needle > 1.4, 'No steam or pressure drop');
          if (name === 'ice' || name === 'ice-return') check(info.needle > 1.4, 'Frozen valve still hot');
          if (name === 'ice-return') check(frost.visible && !cloud.visible, 'Cooling effect replayed on return');
        }
        if (roll.visible) info.roll = screen(roll.position);
        if (glow.visible) info.glow = screen(glow.position);
        if (first && /^(side|edge)/.test(name)) check(visible(info.right), 'Lost rotating item');
        if (first && name.startsWith('offer-')) {
          check(visible(info.right) && info.right[0] < -0.222, 'Presentation obscures officers');
        }
        if (s.reach) {
          const delta = at('FingersR').sub(s.reach);
          info.offset = delta.toArray().map(round);
          if (['near', 'close', 'inside', 'ajar', 'lamp', 'carry-near'].includes(name)) {
            const a = swing(byDoor.armoury, s.leaves.armoury.open);
            const x = delta.x * Math.cos(a) - delta.z * Math.sin(a);
            const z = delta.z * Math.cos(a) + delta.x * Math.sin(a);
            const depth = z * (name === 'inside' || name === 'ajar' ? -1 : 1);
            check(depth > 0.164 && depth < 0.27, name + ' missed latch face');
            check(Math.abs(Math.hypot(x, delta.y + 0.08) - 0.104) < 0.042, name + ' missed ring');
          }
        }
        hud?.draw('heist', prefs, game.hud(), game.camera, s.page || '');
        tactical?.draw(game, prefs, false);
        if (ui && info.paper && s.page === 'inspect' && !pickup && innerWidth > innerHeight) {
          const panel = document.querySelector('#dialog .decisions').getBoundingClientRect();
          check((info.paper[2] + 1) * innerWidth / 2 < panel.left, name + ' under the transcript');
        }
        if (first && (name === 'wall-atlas' || name === 'shelf-atlas')) {
          const [left, bottom, right, top] = info.paper;
          const v = hero.position.clone();
          // From either side the thumb must stay in the unprinted margin.
          for (const { i, key } of pads) {
            if (!key.endsWith('thumb')) continue;
            uniform.getVertexPosition(i, v).applyMatrix4(uniform.matrixWorld).project(game.camera);
            const u = (v.x - left) / (right - left);
            if (v.y > bottom && v.y < top) check(u < 0.18 || u > 0.82, name + ' room behind ' + key);
          }
        }
        return info;
      },
      dispose() {
        game.dispose();
        costs.sort((a, b) => a - b);
        const percentile = p => round(costs[Math.floor(costs.length * p)]);
        return { samples: costs.length, medianMs: percentile(0.5), p95Ms: percentile(0.95) };
      }
    };
  }, { ui, touch, practice: !!process.env.HAND_PRACTICE });
  const cases = process.argv.length > 3 ? process.argv.slice(3) : await study.evaluate(s => s.states);
  if (process.env.HAND_MATRIX) {
    const critical = ['wheel', 'extended', 'ice', 'pass', 'pass-wave', 'near', 'inside', 'close', 'ajar', 'far', 'lamp', 'rolling', 'last', 'roll', 'gallery-light',
      'gallery-signal', 'gallery-carry', 'carry-near', 'side', 'side-back', 'edge-left', 'zoom-back', 'key', 'wax',
      'file-clasp', 'file-sealed', 'zoom', 'tilt', 'turned', 'reverse', 'atlas', 'atlas-lean', 'atlas-near', 'reveal',
      'offer-garrison', 'offer-convoy', 'offer-seal', 'offer-steel'];
    for (const label of ['wall-page', 'wall-zoom', 'wall-back', 'lean-back', 'wall-atlas', 'shelf-atlas']) {
      cases.push(label + '_52', label + '_88');
      if (!label.endsWith('atlas')) cases.push(label + '_69_t', label + '_69_left');
    }
    cases.push('file-sealed_52_left', 'reverse_88_left', 'zoom_69_left', 'zoom-back_52_t');
    cases.push('pass_69_left', 'pass-wave_69_left', 'reveal_52_t', 'reveal_88_t', 'reveal_52_left', 'reveal_69_left', 'reveal_88_left');
    cases.push('pick-sealed-11', 'pick-sealed-23', 'pick-clasp-11', 'pick-clasp-23',
      'pick-sealed-34_52', 'pick-sealed-34_88', 'pick-sealed-34_69_t', 'pick-clasp-34_69_t',
      'pick-sealed-34-close_52', 'pick-sealed-34-close_88', 'pick-sealed-34-close_69_t');
    for (const label of critical) cases.push(label + '_52', label + '_88');
    for (const label of ['wheel', 'extended', 'ice', 'pass', 'pass-wave', 'near', 'carry-near', 'file-sealed', 'gallery-light', 'roll', 'reveal', 'offer-steel',
      'atlas', 'atlas-lean', 'zoom', 'reverse', 'offer-garrison', 'offer-convoy']) {
      cases.push(label + '_69_t');
    }
  }
  for (const key of cases) {
    const [name, fov, view] = key.split('_');
    const result = await study.evaluate((s, args) => s.render(...args),
      [name, view !== 't' && view !== 'left', +(fov || 69), view === 'left' ? -1 : 1]);
    console.log(key, JSON.stringify(result));
    if (shots) await page.screenshot({ path: join(shots, key + '.jpg'), type: 'jpeg', quality: 95, scale: 'css' });
  }
  const costs = await study.evaluate(s => s.dispose());
  console.log(cases.length + ' views, render() wall time after warm-up', costs);
  assert.deepEqual([...errors], []);
} finally {
  await browser.close();
}
