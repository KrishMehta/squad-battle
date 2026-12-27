import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput } from '../src/contracts';
import { solution, target } from '../src/heist/focus';
import { dossier, steamVent } from '../src/heist/intelligence';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { mobile } from '../src/heist/movement';
import { pageFor } from '../src/heist/pages';
import { byDoor } from '../src/heist/plan';
import { distance } from '../src/heist/space';
import { intel, mate, ready } from '../src/heist/squad';

const setup = { seed: 8, mode: 'story', difficulty: 'standard', rider: 0 } as const;

function mess(near = true) {
  const mission = new Mission(setup);
  const { s } = mission;
  s.intro = 30;
  s.plan.set = true;
  s.plan.entry = 'East';
  s.stage = 'scout';
  s.insights.push('watch');
  s.player = entrant(32, -2.43);
  s.player.pitch = -0.49;
  if (near) Object.assign(mate(s, 'Ridoc'), mobile(33.36, -1.73));
  return mission;
}

function advance(m: Mission, frames: number, key?: 'use' | 'signal') {
  const input = idleInput();
  if (key) input.pressed.add(key);
  for (let i = 0; i < frames; i++) {
    m.step(1 / 120, input);
    input.pressed.clear();
  }
}

function order(m: Mission, onSignal = false) {
  advance(m, 1, 'signal');
  assert.equal(m.s.command.file, 'pump');
  assert.equal(pageFor(m.s)?.initial, 'select/Ridoc');
  m.choose('select/Ridoc');
  m.choose(onSignal ? 'order/stage' : 'order/cast');
}

function bothLatches(m: Mission) {
  for (const id of ['east', 'passage']) {
    const o = byDoor[id];
    const p = entrant(o.x + (o.side ? 1.5 : 0), o.z + (o.side ? 0 : 1.5));
    m.s.player = p;
    p.yaw = o.side ? -Math.PI / 2 : 0;
    assert.match(solution(m.s, o), /cooled/);
    assert.equal(m.s.leaves[id].released, false);
    advance(m, 1, 'use');
    assert.equal(m.s.leaves[id].released, true);
  }
}

test('Turning the wheel vents steam on the landing and brings the sentry to investigate', () => {
  const m = mess();
  const { s } = m;
  assert.match(target(s)?.hint ?? '', /Ridoc/);
  advance(m, 1, 'use');
  const dale = s.guards.find(g => g.name === 'Dale')!;
  assert.equal(dale.reason, 'steam');
  assert.equal(dale.mode, 'listen');
  assert.deepEqual(dale.last, steamVent);
  assert.equal(s.guards.filter(g => g.reason === 'steam').length, 1);
  assert.equal(s.valve?.frozen, false);
  assert.equal(s.casts, 0);
  assert.notEqual(target(s)?.file, 'pump');
  const start = distance(dale, steamVent);
  advance(m, 240);
  assert.ok(distance(dale, steamVent) < start - 2);
  bothLatches(m);
});

test('Order a silent freeze, hold it for a signal and restore mid-cast and after release', () => {
  const m = mess();
  order(m, true);
  advance(m, 260);
  assert.equal(m.s.valve, undefined);
  assert.equal(mate(m.s, 'Ridoc').reserve, 1);
  advance(m, 1, 'signal');
  m.choose('release');
  advance(m, 113);
  assert.ok(mate(m.s, 'Ridoc').focus > 0.8 && !m.s.items.includes('pump'));
  const restored = new Mission({ ...setup, restored: m.save() });
  advance(m, 85);
  advance(restored, 85);
  const { s } = restored;
  assert.deepEqual(s.valve, m.s.valve);
  assert.ok(s.valve?.frozen && s.items.includes('pump'));
  const ridoc = mate(s, 'Ridoc');
  assert.ok(ridoc.reserve < 0.64 && !ready(ridoc));
  assert.deepEqual(s.actions, ['Ridoc']);
  assert.equal(s.casts, 1);
  assert.ok(s.guards.every(g => !g.memory.includes('steam')));
  const after = new Mission({ ...setup, restored: restored.save() });
  assert.deepEqual(after.s.valve, s.valve);
  advance(after, 1, 'use');
  assert.equal(after.s.items.filter(id => id === 'pump').length, 1);
  bothLatches(after);
});

test('Out of reach, a hand cannot turn the wheel but a signal still works', () => {
  const m = mess();
  m.s.player.z = -1.65;
  assert.ok(target(m.s)?.approach);
  advance(m, 1, 'use');
  assert.ok(!m.s.valve && !m.s.reach && !m.s.items.includes('pump'));
  order(m);
  advance(m, 205);
  assert.equal(m.s.items.includes('pump'), true);
  assert.equal(m.s.casts, 1);
});

test('A reserve cadet walks from the briefing hall before casting at the valve', () => {
  const m = mess(false);
  const ridoc = mate(m.s, 'Ridoc');
  order(m);
  advance(m, 1200);
  assert.ok(distance(ridoc, dossier.pump) > intel.Ridoc.reach);
  assert.equal(ridoc.focus, 0);
  assert.equal(m.s.casts, 0);
  for (let i = 0; i < 4800 && !m.s.valve; i++) advance(m, 1);
  assert.ok(m.s.valve?.frozen);
  assert.ok(distance(ridoc, dossier.pump) <= intel.Ridoc.reach);
  assert.equal(m.s.casts, 1);
});

test('A fixed valve refuses retrieval, exhausted ice and a late spell after a manual turn', () => {
  const m = mess();
  const ridoc = mate(m.s, 'Ridoc');
  ridoc.reserve = 0.05;
  order(m);
  assert.equal(m.s.page, 'orders');
  assert.equal(ridoc.order, 'wait');
  m.choose('back');
  m.choose('select/Rhiannon');
  m.choose('order/cast');
  assert.equal(mate(m.s, 'Rhiannon').order, 'wait');
  assert.match(m.s.line.line, /fixed/);
  m.choose('resume');
  ridoc.reserve = 1;
  order(m);
  advance(m, 60);
  advance(m, 181, 'use');
  assert.equal(m.s.valve?.frozen, false);
  assert.equal(m.s.items.filter(id => id === 'pump').length, 1);
  assert.equal(ridoc.reserve, 1);
  assert.equal(m.s.casts, 0);
});
