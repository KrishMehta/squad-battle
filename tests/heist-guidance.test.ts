import assert from 'node:assert/strict';
import test from 'node:test';

import { idleInput, type Preferences } from '../src/contracts';
import { aim, target } from '../src/heist/focus';
import { heistHud } from '../src/heist/hud';
import { pins, warMap } from '../src/heist/intelligence';
import { Mission } from '../src/heist/mission';
import { entrant } from '../src/heist/motion';
import { mobile } from '../src/heist/movement';
import { byDoor } from '../src/heist/plan';
import { heading, openFloor } from '../src/heist/space';
import { mate } from '../src/heist/squad';

function scene(x: number, z: number, yaw: number) {
  const m = new Mission({ seed: 8, mode: 'story', rider: 0, difficulty: 'standard' });
  const { s } = m;
  s.plan.set = true;
  s.recon.lead = 'direct';
  s.stage = 'infiltration';
  s.intro = 30;
  s.guards = [];
  s.player = { ...entrant(x, z), yaw, pitch: 0 };
  assert.ok(openFloor(x, z, s.leaves));
  const tick = (frames: number, action?: 'use' | 'peek') => {
    const input = idleInput();
    if (action) input.pressed.add(action);
    for (let i = 0; i < frames; i++) {
      m.step(1 / 120, input);
      input.pressed.clear();
    }
  };
  const hud = (first = true) => heistHud(s, { first, tutorials: true } as Preferences);
  return { s, m, tick, hud };
}

test('The last fastening points back to the centre until the chart is in reach', () => {
  const { s, tick, hud } = scene(7.01, pins[1].z, Math.PI / 2);
  s.items.push('official', 'sealed', 'field');
  s.trace.push(8, 7, 6);
  s.engaged.push(0);
  assert.equal(target(s)?.id, 'pin1');
  tick(1, 'use');
  assert.deepEqual(s.engaged, [0, 1]);
  for (const first of [true, false]) {
    const view = hud(first);
    assert.match(view.objective!, /centre/);
    assert.equal(view.marker?.z, warMap.z);
    assert.doesNotMatch(view.prompt ?? '', /Roll/);
    assert.match(view.hint!, /centre/);
  }
  s.player = { ...entrant(5.08, warMap.z), yaw: Math.PI / 2, pitch: 0.09 };
  assert.ok(aim(s).map, 'A distant order can still target the chart');
  assert.equal(target(s), undefined);
  s.player.x = 7.09;
  assert.match(hud().hint!, /Regroup/);
  tick(1, 'use');
  assert.equal(s.folding, 0);
  Object.assign(mate(s, 'Rhiannon'), mobile(5.64, -117.41));
  assert.match(hud().hint!, /Rhiannon/);
  assert.match(hud().prompt!, /Roll/);
  tick(1, 'use');
  assert.ok(s.folding > 0);
});

test('Exit hints match the inside releases on all three routes without a key, seal or cooling valve', () => {
  for (const [id, way, side] of [
    ['guard', 'Centre', -1], ['office', 'Centre', -1],
    ['west', 'West', -1], ['lobby', 'West', 1], ['private', 'West', 1],
    ['passage', 'East', -1], ['cloak', 'East', -1], ['servants', 'East', -1], ['east', 'East', -1]
  ] as const) {
    const o = byDoor[id];
    const x = o.x + (o.side ? side * 1.5 : 0), z = o.z + (o.side ? 0 : side * 1.5);
    const { s, hud, tick } = scene(x, z, heading({ x, z }, o));
    s.plan.exit = way;
    s.carrying = true;
    s.stage = 'escape';
    assert.equal(target(s)?.door, id);
    assert.match(hud().hint!, /inside/, id);
    assert.doesNotMatch(hud().objective!, /Sawyer|valve|key|ward/, id);
    if (o.alarm) assert.match(hud().hint!, /{peek}/, id);
    tick(1, 'use');
    assert.ok(s.leaves[id].released, id);
    assert.equal(s.leaves[id].alarmed, o.alarm, id);
  }
});

test('The valve changes both entry hints to match the cooled latches', () => {
  for (const id of ['east', 'passage']) {
    const o = byDoor[id];
    const { s, hud, tick } = scene(o.x + (o.side ? 1.5 : 0), o.z + (o.side ? 0 : 1.5), o.side ? -Math.PI / 2 : 0);
    assert.match(hud().hint!, /valve/);
    tick(1, 'use');
    assert.ok(!s.leaves[id].released);
    s.items.push('pump');
    assert.match(hud().hint!, /cooled/);
    tick(1, 'use');
    assert.ok(s.leaves[id].released);
  }
});

test('Using the officers’ gate early after a peek waits for slack, while direct entry still sounds the alarm', () => {
  const { s, tick, hud } = scene(0, -42.5, 0);
  s.items.push('decree');
  const d = s.leaves.guard;
  assert.match(hud().hint!, /{peek}/);
  tick(24, 'peek');
  assert.match(hud().prompt!, /Wait for the thread/);
  assert.doesNotMatch(hud().prompt!, /{use}/);
  tick(1, 'use');
  assert.equal(d.goal, 0.16);
  assert.ok(!d.alarmed && !d.muted);
  tick(45);
  assert.match(hud().prompt!, /{use}.*Open quietly/);
  assert.doesNotMatch(hud().hint ?? '', /{peek}/);
  tick(1, 'use');
  assert.equal(d.goal, 1);
  assert.ok(d.muted && !d.alarmed);
  const direct = scene(0, -42.5, 0);
  direct.s.items.push('decree');
  direct.tick(1, 'use');
  assert.equal(direct.s.leaves.guard.goal, 1);
  assert.ok(direct.s.leaves.guard.alarmed);
});

test('A door opened by the watch prompts both views to step clear without pushing the player', () => {
  for (const side of [-1, 1]) {
    const z = -106 + side * 1.6;
    const { s, m, tick, hud } = scene(0, z, side === 1 ? 0 : Math.PI);
    const door = s.leaves.office;
    door.released = door.muted = true;
    door.goal = -side;
    tick(116);
    assert.ok(Math.abs(door.open) > 0.3 && Math.abs(door.open) < 0.6);
    assert.equal(s.player.z, z);
    for (const first of [true, false]) assert.match(hud(first).hint!, /Step back/);
    const input = idleInput();
    input.y = -1;
    for (let i = 0; i < 66; i++) m.step(1 / 120, input);
    tick(85);
    assert.equal(door.open, -side);
    assert.doesNotMatch(hud().hint ?? '', /Step back/);
    assert.ok(openFloor(s.player.x, s.player.z, s.leaves));
  }
});

test('Relying on the chart guides both cameras to the pins even without the reports', () => {
  const { s, m, tick, hud } = scene(5.22, warMap.z, Math.PI / 2);
  s.stage = 'study';
  s.recon.lead = 'all';
  s.insights.push('office');
  tick(1, 'use');
  for (const id of [8, 7, 6]) m.choose('post/' + id);
  assert.equal(s.page, 'proof');
  m.choose('proof/1');
  for (const first of [true, false]) {
    const panel = hud(first);
    assert.match(panel.objective!, /fastenings/);
    assert.match(panel.hint!, /pins/);
    assert.match(panel.prompt!, /Review/);
    assert.equal(panel.marker?.z, pins[0].z);
  }

  tick(1, 'use');
  assert.equal(s.page, 'proof', 'the decision can be revisited');
  m.choose('proof/0');
  assert.match(hud().objective!, /public return/);
  assert.match(hud().hint!, /public return/);
  s.items.push('bulletin');
  assert.match(hud().objective!, /cabinet/);
  s.items.push('field');
  assert.match(hud().objective!, /fastenings/);
  s.engaged.push(0);
  assert.equal(hud().marker?.z, pins[1].z);
});

test('A teaching copy replaces the reconnaissance route even if the reports are still missing', () => {
  const { s, m, hud, tick } = scene(5.22, warMap.z, Math.PI / 2);
  s.stage = 'study';
  s.recon.lead = 'all';
  s.items.push('teaching', 'clasp', 'familypost');
  s.trace.push(8, 7, 6);
  s.page = 'proof';
  m.choose('mount');
  s.recon.rotation = 0;
  s.recon.offset = [0, 0];
  m.choose('fit');
  assert.equal(s.recon.fitted, true);
  assert.match(hud().objective!, /fastenings/);
  assert.match(hud().hint!, /two brass pins/);
  assert.equal(hud().marker?.z, pins[0].z);
  tick(1, 'use');
  m.choose('proof/0');
  assert.match(hud().objective!, /public return/);
  assert.equal(s.recon.fitted, true, 'looking for evidence leaves the copy in place');
});
