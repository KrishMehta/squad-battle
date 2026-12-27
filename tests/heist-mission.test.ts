import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput } from '../src/contracts';
import { aim, target } from '../src/heist/focus';
import { dossier, files, pins, podium, table, warMap } from '../src/heist/intelligence';
import { matched, ward, wrap } from '../src/heist/locks';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { mobile } from '../src/heist/movement';
import { pageFor } from '../src/heist/pages';
import { byDoor, doors, spot } from '../src/heist/plan';
import { close, remaining } from '../src/heist/state';
import { distance, heading, openFloor } from '../src/heist/space';
import { mate } from '../src/heist/squad';
import { forget } from '../src/heist/watch';

const setup = { seed: 8, mode: 'story', rider: 0, difficulty: 'standard' } as const;
function play() {
  const game = new Mission(setup);
  const input = idleInput();
  const s = game.s;
  const tick = (n: number) => { for (let i = 0; i < n; i++) game.step(1 / 120, input); };
  const tap = (key: 'use' | 'peek' | 'signal' | 'back' | 'light' | 'plan') => {
    input.pressed.add(key);
    tick(1);
    input.pressed.clear();
  };
  return { game, s, tick, tap, choose: game.choose.bind(game) };
}

test('All documents and mechanisms are reachable from several open positions', () => {
  const { s } = play();
  for (const [id, q] of [...files.map(f => [f.id, f] as const), ['chart', warMap], ['pin0', pins[0]],
    ['pin1', pins[1]], ['podium', podium], ['table', table]] as const) {
    s.drawerOpen = id === 'field';
    s.drawer = Number(s.drawerOpen);
    let count = 0;
    for (let n = 0; n < 24; n++) {
      const a = n * Math.PI / 12;
      const p = s.player = entrant(q.x + 1.29 * Math.sin(a), q.z + 1.29 * Math.cos(a));
      if (!openFloor(p.x, p.z, s.leaves)) continue;
      p.yaw = heading(p, q);
      p.pitch = Math.atan2(q.y - p.y - 1.63, 1.29);
      if (target(s)?.id === id) count++;
    }
    assert.ok(count >= 4, id + ' ' + count);
  }
});

test('A distant loose document can be marked for retrieval without extending hand reach', () => {
  const { s } = play();
  const p = s.player = entrant(-36.9, -55.4);
  const q = dossier.knots;
  p.yaw = heading(p, q);
  p.pitch = Math.atan2(q.y - p.y - 1.63, distance(p, q));
  assert.ok(distance(p, q) > 9);
  assert.notEqual(target(s)?.file, 'knots');
  assert.equal(aim(s).file, 'knots');
  p.yaw += 0.34;
  assert.notEqual(aim(s).file, 'knots');
});

test('Every door latch can be targeted from both sides and the camera never substitutes for the body', () => {
  const { s } = play();
  for (const o of doors) {
    for (const sign of [-1, 1]) {
      const p = s.player = entrant(o.x + (o.side ? 1.45 * sign : 0), o.z + (o.side ? 0 : 1.45 * sign));
      p.yaw = heading(p, o);
      assert.equal(target(s)?.door, o.id, o.id);
    }
  }
  s.player = entrant(0, -105.1);
  assert.equal(target(s)?.id, 'office');
  assert.notEqual(target(s, true)?.file, 'official');
});

test('A reload preserves which patrol routes were planned before the door moved', () => {
  const { s, game } = play();
  s.leaves.armoury.open = 0.57;
  game.field.nav.refresh();
  s.guards[0].version = game.field.nav.version;
  s.guards[1].version = game.field.nav.version - 1;
  const restored = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(game.save())) });
  assert.ok(game.field.nav.version > 1);
  assert.equal(restored.field.nav.version, game.field.nav.version);
  assert.equal(restored.s.guards[0].version, restored.field.nav.version);
  assert.notEqual(restored.s.guards[1].version, restored.field.nav.version);
});

test('Returning to the table gives live orders instead of changing roles that were already deployed', () => {
  const { game, s, tap, choose } = play();
  const choices = () => pageFor(s)!.choices.map(c => c.key);
  tap('use');
  assert.ok(choices().includes('roster'));
  choose('deploy');
  assert.equal(mate(s, 'Imogen').order, 'follow');
  assert.equal(target(s)?.kind, 'table');
  tap('use');
  assert.equal(s.page, 'plan');
  assert.ok(!choices().includes('roster') && choices().includes('signal'));
  const oldSave = { ...game.save(), page: 'assign' };
  const resumed = new Mission({ ...setup, restored: oldSave });
  assert.equal(resumed.s.page, 'plan');
  assert.ok(pageFor(resumed.s)!.choices.some(c => c.key === 'signal'));
  choose('signal');
  choose('select/Imogen');
  choose('order/wait');
  assert.equal(mate(s, 'Imogen').order, 'wait');
  assert.equal(s.page, '');
});

test('Planning affects assignments and slow orders, inspection and the deadline use the same clock', () => {
  const { s, tick, tap, choose } = play();
  assert.equal(remaining(s), '03:00:00');
  tap('use');
  assert.equal(s.page, 'plan');
  tick(1200);
  choose('entry');
  choose('roster');
  choose('role/Liam');
  choose('back');
  choose('deploy');
  assert.equal(s.plan.entry, 'Centre');
  assert.equal(mate(s, 'Liam').order, 'wait');
  tap('signal');
  const before = s.time;
  tick(1200);
  assert.ok(Math.abs(s.time - before - 2.1) < 1e-5);
  tap('back');
  s.time = s.limit - 0.07;
  tick(10);
  assert.equal(s.won, false);
  assert.equal(remaining(s), '00:00:00');
});

for (const id of ['office', 'private', 'cloak']) test('Solve the linked rings at ' + id + ' and open without sounding the alarm', () => {
  const { game, s, tick, tap, choose } = play();
  game.begin();
  s.guards = [];
  const o = byDoor[id];
  const p = s.player = entrant(o.x + (o.side ? Math.sign(o.x) * 1.36 : 0), o.z + (o.side ? 0 : 1.43));
  p.yaw = heading(p, o);
  tap('use');
  assert.equal(s.page, 'ward');
  const w = ward(s, id);
  for (let i = 0; i < 3; i++) {
    choose('ring' + i);
    for (let j = 0; j < 12 && !matched(w, i); j++) choose(wrap(w.targets[i] - w.ticks[i]) <= 6 ? 'cw' : 'ccw');
  }
  assert.equal(s.leaves[id].released, true);
  tap('peek');
  tick(75);
  assert.equal(Math.abs(s.leaves[id].open), 0.16);
  tap('use');
  tick(160);
  assert.equal(Math.abs(s.leaves[id].open), 1);
  assert.equal(s.leaves[id].alarmed, false);
});

for (const keepOpen of [false, true]) test('Nadine can finish a partially aligned ward ' +
  (keepOpen ? 'while Violet is holding it' : 'after Violet steps away'), () => {
  const { s, game, tap, choose, tick } = play();
  game.begin();
  s.guards = [];
  s.items.push('knots');
  s.player = entrant(0, -104.57);
  s.player.yaw = heading(s.player, byDoor.office);
  Object.assign(mate(s, 'Nadine'), mobile(-0.75, -104.7));
  tap('use');
  assert.equal(s.page, 'ward');
  const w = ward(s, 'office');
  choose('ring2');
  for (let j = 0; j < 12 && !matched(w, 2); j++) choose('cw');
  assert.equal(s.leaves.office.released, false);
  tap('back');
  tap('signal');
  if (s.page === 'members') choose('select/Nadine');
  assert.equal(s.selected, 'Nadine');
  choose('order/cast');
  if (keepOpen) tap('use');
  const version = game.field.nav.version;
  tick(4 * 120);
  assert.equal(s.slack.office, 2);
  assert.ok(w.ticks.every((_, i) => matched(w, i)));
  assert.equal(s.leaves.office.released, true);
  assert.equal(s.page, '');
  assert.ok(game.field.nav.version > version);
  assert.equal(s.leaves.office.goal, 0);
  const restored = new Mission({ ...setup, restored: game.save() });
  assert.equal(restored.s.leaves.office.released, true);
  // A save made on the older version can still have three aligned rings behind a closed seal.
  const previous = game.save();
  previous.leaves.office.released = false;
  previous.page = keepOpen ? 'ward' : 'map';
  const resumed = new Mission({ ...setup, restored: previous });
  assert.equal(resumed.s.leaves.office.released, true);
  assert.equal(resumed.s.page, keepOpen ? '' : 'map');
  tap('peek');
  tick(75);
  tap('use');
  assert.equal(Math.abs(s.leaves.office.goal), 1);
  assert.equal(s.leaves.office.alarmed, false);
});

test('An office investigation survives mid-document restore and needs a physical assistant to lift the chart', () => {
  const { game, s, choose, tap, tick } = play();
  s.stage = 'study'; s.plan.set = true; s.intro = 30;
  s.guards = [];
  s.player = entrant(-5.72, -110.91);
  s.player.pitch = -0.77;
  tap('use');
  tick(120);
  assert.equal(s.drawer, 1);
  tap('use');
  assert.equal(s.file, 'field');
  const snapshot = JSON.parse(JSON.stringify(game.save()));
  const fresh = new Mission({ ...setup, restored: snapshot });
  assert.deepEqual(JSON.parse(JSON.stringify(fresh.save())), snapshot);
  fresh.choose('zoom');
  assert.notEqual(fresh.s.zoom, s.zoom);
  choose('back');
  s.player = entrant(5.22, -116.81); s.player.yaw = Math.PI / 2;
  tap('use');
  assert.equal(s.page, 'chart');
  choose('post/1');
  assert.equal(s.trace.length, 0);
  for (const n of [8, 7, 6]) choose('post/' + n);
  choose('proof/1');
  for (const q of pins) {
    s.player = entrant(q.x - 1.13, q.z); s.player.yaw = Math.PI / 2;
    tap('use');
  }
  assert.deepEqual(s.engaged, [0, 1]);
  s.player = entrant(7.01, -116.81); s.player.yaw = Math.PI / 2;
  tap('use');
  assert.equal(s.folding, 0);
  Object.assign(mate(s, 'Rhiannon'), mobile(6, -119.5));
  tap('use');
  tick(324);
  assert.equal(s.carrying, true);
  assert.equal(s.stage, 'escape');
  assert.ok(s.prizes.includes('map') && s.prizes.includes('garrison'));
});

test('The chart clears the wall from either side and can be recovered mid-roll', () => {
  for (const side of [-1, 1]) {
    const { game, s, tap, tick } = play();
    s.stage = 'study';
    s.plan.set = true;
    s.intro = 30;
    s.guards = [];
    s.engaged.push(0, 1);
    s.trace.push(8, 7, 6);
    s.player = entrant(side < 0 ? 6.62 : 8.13, warMap.z + side * 0.33);
    s.player.crouching = side > 0;
    s.player.yaw = Math.PI / 2;
    Object.assign(mate(s, 'Rhiannon'), mobile(6.4, warMap.z - side));
    tap('use');
    assert.ok(s.folding > 2.5);
    let restored: Mission | undefined;
    for (let i = 0; i < 324; i++) {
      const { x, z } = s.player;
      tick(1);
      assert.ok(openFloor(s.player.x, s.player.z, s.leaves));
      assert.ok(Math.hypot(s.player.x - x, s.player.z - z) <= 2.141 / 120);
      assert.equal(s.player.yaw, Math.PI / 2);
      assert.equal(Math.sign(s.player.z - warMap.z), side);
      if (restored) restored.step(1 / 120, idleInput());
      if (i === 131) restored = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(game.save())) });
    }
    assert.deepEqual(restored!.s.player, s.player);
    assert.ok(s.carrying && restored!.s.carrying && !s.player.crouching);
    assert.ok(distance(s.player, warMap) > 1.31 && distance(s.player, warMap) < 1.43);
    assert.equal(s.prizes.filter(id => id === 'map').length, 1);
  }
});

test('Both hands stay on the chart while a retrieval arrives, including across a reload', () => {
  const { game, s, choose, tap, tick } = play();
  s.stage = 'study';
  s.plan.set = true;
  s.intro = 30;
  s.guards = [];
  s.engaged.push(0, 1);
  s.trace.push(8, 7, 6);
  const p = s.player = entrant(7.01, warMap.z);
  Object.assign(mate(s, 'Sawyer'), mobile(6.4, warMap.z + 1));
  Object.assign(mate(s, 'Rhiannon'), mobile(0.28, -117.82));
  const letter = dossier.sealed;
  p.yaw = heading(p, letter);
  p.pitch = Math.atan2(letter.y - p.y - 1.63, distance(p, letter));
  tap('signal');
  assert.equal(s.command.file, 'sealed');
  choose('select/Rhiannon');
  choose('order/cast');
  p.yaw = Math.PI / 2;
  p.pitch = 0;
  tap('use');
  assert.equal(s.support, 'Sawyer');
  tap('signal');
  assert.equal(s.page, '');
  tap('plan');
  assert.equal(s.page, '');
  tick(190);
  assert.equal(mate(s, 'Sawyer').order, 'brace');
  assert.equal(s.pending, 'sealed');
  assert.equal(s.page, '');

  const copy = JSON.parse(JSON.stringify(game.save()));
  // Earlier saves could include open orders and a slower reach clock mid-roll.
  const previous = { ...copy, page: 'orders', lift: 2.22 };
  for (const restored of [copy, previous]) {
    const resumed = new Mission({ ...setup, restored });
    const r = resumed.s;
    assert.equal(r.page, '');
    assert.equal(r.lift, r.folding);
    const input = idleInput();
    for (let i = 0; i < 142; i++) {
      resumed.step(1 / 120, input);
      if (r.folding > 0) assert.equal(r.page, '');
    }
    assert.ok(r.carrying && !r.reach);
    assert.equal(r.page, 'inspect');
    assert.equal(r.file, 'sealed');
    assert.equal(r.pending, '');
    resumed.choose('back');
    input.pressed.add('signal');
    resumed.step(1 / 120, input);
    assert.ok(pageFor(r)?.choices.length);
  }
});

for (const [submission, answers, win] of [
  ['map', [1, 0, 2], true], ['map', [0, 0, 2], false], ['steel', [1], false],
  ['convoy', [2, 1], false], ['garrison', [1, 0], true]
] as const) test('Present ' + submission + ' to the judges and ' + (win ? 'win' : 'lose'), () => {
  const { s, game, tick, tap, choose } = play();
  game.begin();
  s.prizes = [submission];
  s.items = ['field', 'official'];
  s.player = entrant(34, 76);
  s.time = s.limit - 1;
  tap('use');
  assert.equal(s.page, 'lectern');
  const stoppedAt = s.time;
  tick(12 * 120);
  assert.equal(s.time, stoppedAt);
  assert.equal(s.won, undefined);
  choose('submit/' + submission);
  assert.equal(s.returned, stoppedAt);
  for (let i = 0; i < 4; i++) {
    tick(220);
    assert.equal(s.part, i);
    choose('next');
  }
  assert.equal(s.time, stoppedAt);
  choose('offer');
  for (const a of answers) choose('answer/' + a);
  assert.equal(s.page, 'judgement');
  choose('conclude');
  assert.equal(s.won, win);
  assert.equal(s.verdict, win ? 60 : 0);
});

test('Reporting requires a prize, persists across a reload and resumes the clock if you withdraw', () => {
  const { game, s, tap, tick } = play();
  game.begin();
  s.player = entrant(34, 76);
  tap('use');
  assert.equal(s.page, '');
  s.prizes = ['steel'];
  s.time = s.limit - 0.09;
  tap('use');
  const before = remaining(s);
  const resumed = new Mission({ ...setup, restored: game.save() });
  for (let j = 0; j < 240; j++) resumed.step(1 / 120, idleInput());
  assert.equal(remaining(resumed.s), before);
  assert.ok(resumed.s.elapsed > s.elapsed + 1.9);
  assert.equal(resumed.s.page, 'lectern');
  tap('back');
  tick(24);
  assert.equal(s.won, false);
  assert.equal(s.end, 'The third bell');
});

test('The lamp key, officer’s pass and cooling valve give independent routes through the watch', () => {
  for (const [door, item] of [['west', 'key'], ['guard', 'decree'], ['east', 'pump']]) {
    const { game, s, tap } = play();
    game.begin();
    const gate = byDoor[door];
    s.player = entrant(gate.x, gate.z + 1.5);
    tap('use');
    assert.equal(s.leaves[door].released, false);
    s.items.push(item);
    tap('use');
    assert.equal(s.leaves[door].released, true);
    assert.equal(s.leaves[door].alarmed, door === 'guard');
  }
});

test('An explicit document text choice survives both views and ends with the inspection', () => {
  for (const first of [true, false]) {
    let camera = first;
    const game = new Mission(setup, undefined, undefined, () => camera);
    const { s } = game;
    s.items.push('sealed');
    s.page = 'notes';
    game.choose('read/sealed');
    const text = dossier.sealed.text;
    assert.equal(pageFor(s, first)?.body, first ? undefined : text);
    game.choose('text');
    camera = !first;
    assert.equal(pageFor(s, camera)?.body, first ? text : undefined);
    const restored = new Mission({ ...setup, restored: game.save() }, undefined, undefined, () => camera);
    assert.equal(pageFor(restored.s, camera)?.body, first ? text : undefined);
    const input = idleInput();
    input.pressed.add('focus');
    restored.step(1 / 120, input);
    assert.equal(pageFor(restored.s, camera)?.body, first ? undefined : text);
    restored.choose('back');
    restored.choose('read/sealed');
    assert.equal(pageFor(restored.s, camera)?.body, first ? text : undefined);
  }
});

test('A sentry can interrupt reading without losing the report or its text on a reload', () => {
  const { game, s, tick, tap } = play();
  game.begin();
  s.player = entrant(0, -57);
  s.player.pitch = -0.51;
  s.player.flame = true;
  s.guards = s.guards.filter(g => g.name === 'Ward');
  Object.assign(s.guards[0], mobile(0.8, -56.64, -1.1));
  Object.assign(mate(s, 'Imogen'), mobile(-1.6, -56.6));
  tap('use');
  assert.equal(s.page, 'inspect');
  assert.equal(s.file, 'shift');
  tick(305);
  assert.equal(s.detections, 1);
  assert.equal(s.page, '');
  assert.match(s.tip, /Evidence/);
  assert.equal(s.guards[0].mode, 'dazed');
  assert.equal(s.graceUsed, true);
  const resumed = new Mission({ ...setup, restored: game.save() });
  const input = idleInput();
  input.y = -1;
  for (let j = 0; j < 135; j++) resumed.step(1 / 120, input);
  input.y = 0;
  input.pressed.add('plan');
  resumed.step(1 / 120, input);
  resumed.choose('notes');
  assert.ok(pageFor(resumed.s)?.choices.some(c => c.key === 'read/shift'));
  resumed.choose('read/shift');
  assert.equal(resumed.s.page, 'inspect');
  assert.equal(pageFor(resumed.s, true, true)?.body, dossier.shift.text);
  assert.deepEqual(resumed.s.read, ['shift']);
});

test('A retrieval during pursuit goes into Evidence without stopping the sprint', () => {
  const { game, s, tap, choose } = play();
  s.stage = 'study';
  s.plan.set = true;
  s.intro = 30;
  s.drawer = 1;
  s.drawerOpen = true;
  const p = s.player = entrant(-0.68, warMap.z);
  const report = dossier.field;
  p.yaw = heading(p, report);
  p.pitch = Math.atan2(report.y - p.y - 1.63, distance(p, report));
  Object.assign(mate(s, 'Rhiannon'), mobile(-5.5, -110.25));
  tap('signal');
  assert.equal(s.command.file, 'field');
  choose('select/Rhiannon');
  choose('order/cast');
  s.guards = s.guards.filter(g => g.name === 'Captain');
  const captain = s.guards[0];
  Object.assign(captain, mobile(3.59, warMap.z, -Math.PI / 2), { suspicion: 0.99 });
  p.flame = true;
  p.yaw = Math.PI;
  const input = idleInput();
  input.y = 1;
  input.held.add('run');
  for (let i = 0; i < 200; i++) game.step(1 / 120, input);
  assert.ok(captain.pursuing);
  assert.equal(s.page, '');
  assert.ok(p.speed > 4.8);
  assert.match(s.tip, /Evidence/);
  assert.deepEqual(s.prizes, ['garrison']);
  assert.deepEqual(s.read, ['field']);
  assert.equal(s.pending, '');

  forget(captain, 9);
  const resumed = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(game.save())) });
  const plan = idleInput();
  plan.pressed.add('plan');
  resumed.step(1 / 120, plan);
  resumed.choose('notes');
  assert.ok(pageFor(resumed.s)?.choices.some(c => c.key === 'read/field'));
  resumed.choose('read/field');
  assert.equal(pageFor(resumed.s, true, true)?.body, report.text);
  assert.deepEqual(resumed.s.prizes, ['garrison']);
});

test('An exhausted lookout and a single witness cannot silently end the whole mission on first contact', () => {
  const { game, s, tick } = play();
  game.begin();
  s.player = entrant(0, -99.5);
  s.player.flame = true;
  s.guards = s.guards.slice(-1);
  Object.assign(s.guards[0], mobile(0, -98.6));
  Object.assign(mate(s, 'Imogen'), mobile(1.3, -100.12));
  mate(s, 'Liam').reserve = 0;
  tick(370);
  assert.equal(s.detections, 1);
  assert.equal(s.graceUsed, true);
  assert.equal(s.won, undefined);
  assert.ok(s.immunity > 0);
  assert.equal(s.guards[0].mode, 'dazed');
});

test('A capture identifies the sentry and suggests a change that fits the failed approach', () => {
  for (const [lit, carrying, hint] of [[true, false, /flame/], [false, true, /Rhiannon/], [false, false, /covered/]] as const) {
    const { game, s, tick } = play();
    game.begin();
    s.player = entrant(0, -99.5);
    s.player.flame = lit;
    s.carrying = carrying;
    s.graceUsed = true;
    s.guards = s.guards.filter(g => g.name === 'Captain');
    Object.assign(s.guards[0], mobile(0, -98.6), { suspicion: 0.99 });
    tick(470);
    assert.equal(s.won, false);
    assert.match(s.reason, /^The captain caught you\./);
    assert.match(s.reason, hint);
  }
});

test('Showing the night pass preserves the backup and patrol memory, but works just once', () => {
  const { game, s, tick, tap } = play();
  game.begin();
  const paper = dossier.decree;
  s.player = entrant(paper.x, paper.z + 1.24);
  s.player.pitch = -0.47;
  tap('use');
  assert.equal(s.file, 'decree');
  tap('back');
  assert.ok(s.items.includes('decree'));
  assert.notEqual(target(s)?.id, 'decree', 'the pass has left the table');

  s.guards = s.guards.filter(g => g.name === 'Dale');
  s.player = entrant(40, -38);
  const guard = s.guards[0];
  Object.assign(guard, mobile(40, -39.08, Math.PI), { suspicion: 0.99 });
  guard.memory.push('steam valve');
  tick(186);
  assert.equal(guard.mode, 'checking');
  assert.ok(guard.memory.includes('steam valve'));
  assert.equal(s.graceUsed, false);
  assert.ok(s.passAt! < s.time && s.time - s.passAt! < 1);
  assert.match(s.line.line, /Kestrel/);

  const loaded = new Mission({ ...setup, restored: JSON.parse(JSON.stringify(game.save())) });
  const r = loaded.s;
  assert.equal(r.passAt, s.passAt);
  assert.equal(r.guards[0].mode, 'checking');
  const input = idleInput();
  for (let i = 0; i < 1640; i++) loaded.step(1 / 120, input);
  assert.notEqual(r.guards[0].mode, 'checking');
  assert.equal(r.immunity, 0);
  Object.assign(r.guards[0], mobile(40, -39.08, Math.PI), { mode: 'patrol', suspicion: 0.99 });
  for (let i = 0; i < 203; i++) loaded.step(1 / 120, input);
  assert.ok(r.detections >= 2);
  assert.notEqual(r.guards[0].mode, 'checking');
  assert.equal(r.passAt, s.passAt);
  assert.ok(r.graceUsed || r.won === false);
});
