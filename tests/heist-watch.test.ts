import assert from 'node:assert/strict';
import test from 'node:test';

import { entrant } from '../src/heist/motion';
import { mobile, swingDoors, travel, type Field } from '../src/heist/movement';
import { Navigator } from '../src/heist/navigation';
import { byDoor, spot } from '../src/heist/plan';
import { distance, heading, openFloor, shutDoors } from '../src/heist/space';
import { disturb, forget, observe, patrol, watch, type Patrol } from '../src/heist/watch';

function scenario() {
  const s: Patrol = {
    player: entrant(0, -101), leaves: shutDoors(), guards: watch(8, false).slice(-1), extinguished: [],
    difficulty: 'standard', detections: 0, alerts: 0, time: 0, marked: 0, immunity: 0, captured: false,
    carrying: false, grace: 0, lastAlarm: -10
  };
  const g = s.guards[0];
  Object.assign(g, mobile(0, -97));
  const field: Field = { nav: new Navigator(s.leaves), cue() {}, say() {}, noise() {} };
  const run = (t: number) => {
    for (let i = 0; i < t * 20; i++) {
      s.time += 0.05;
      patrol(s, 0.05, field);
      if (swingDoors(0.05, s.leaves, [s.player, ...s.guards])) field.nav.refresh();
    }
  };
  return { s, p: s.player, g, field, run };
}

test('Guards see physical silhouettes, respect closed doors and turn away from movement behind them', () => {
  const { g, p, s } = scenario();
  const standing = observe(g, p, s.leaves, 1);
  assert.ok(standing > 0.8);
  p.low = 1;
  assert.ok(observe(g, p, s.leaves, 0.1) < standing / 4);
  g.yaw = Math.PI;
  assert.equal(observe(g, p, s.leaves, 1), 0);
  g.yaw = 0;
  Object.assign(p, entrant(0, -109));
  assert.equal(observe(g, p, s.leaves, 1), 0);
  s.leaves.office.open = 1;
  assert.ok(observe(g, p, s.leaves, 1) > 0);
});

test('A desk conceals part of a crouching body and a solid screen hides all of it', () => {
  const { g, p, s } = scenario();
  Object.assign(g, mobile(0, -117));
  Object.assign(p, entrant(0, -121.65));
  const normal = observe(g, p, s.leaves, 1);
  p.low = 1;
  assert.ok(normal > 0 && observe(g, p, s.leaves, 1) < normal / 2);
  Object.assign(g, mobile(7, -55.9, Math.PI / 2));
  Object.assign(p, entrant(13, -55.9));
  assert.equal(observe(g, p, s.leaves, 1), 0);
});

test('Detection gives a chance to break sight or use memory magic before arrest', () => {
  const { g, p, s, run } = scenario();
  p.flame = true;
  run(1.15);
  assert.equal(s.detections, 1);
  assert.equal(s.captured, false);
  Object.assign(p, entrant(0, -114));
  run(6);
  assert.ok(!g.visible && !g.pursuing);
  assert.equal(s.captured, false);
  forget(g, 12);
  Object.assign(p, entrant(g.x, g.z));
  run(8);
  assert.equal(g.mode, 'dazed');
  assert.equal(s.detections, 1);
});

test('A sustained chase at arm’s length ends in capture', () => {
  const { s, p, run } = scenario();
  p.flame = true;
  run(4.2);
  assert.equal(s.detections, 1);
  assert.equal(s.captured, true);
});

test('A guard prioritises a louder disturbance and remembers a recent diversion', () => {
  const { g, s, run, p } = scenario();
  Object.assign(p, entrant(0, -114));
  disturb(s, spot(0, -111), 18, 'steps');
  assert.equal(g.mode, 'patrol');
  disturb(s, spot(7, -99), 14, 'coin');
  assert.equal(g.mode, 'listen');
  disturb(s, spot(0, -96), 5, 'steps');
  assert.equal(g.reason, 'coin');
  disturb(s, spot(-9, -101), 53, 'bell');
  assert.equal(g.reason, 'bell');
  run(7);
  assert.ok(g.x < -5);
  assert.deepEqual(g.memory, ['coin', 'bell']);
});

test('A companion waits outside a locked door, then opens it and enters without crossing the leaf', () => {
  const { s, field } = scenario();
  const mate = mobile(0, -101);
  const destination = spot(0, -115);
  for (let i = 0; i < 240; i++) {
    if (i === 18) {
      s.leaves.office.released = true;
      field.nav.refresh();
    }
    travel(mate, destination, 2.91, 0.05, field);
    if (swingDoors(0.05, s.leaves, [mate])) field.nav.refresh();
    if (i < 18) assert.ok(mate.z > -106);
    assert.ok(openFloor(mate.x, mate.z, s.leaves, 0.285), String(mate.z));
  }
  assert.ok(distance(mate, destination) < 0.5, JSON.stringify(mate));
  assert.equal(s.leaves.office.open, 1);
});

test('A guard and a cadet meeting at a cracked door yield to the swing from either side', () => {
  for (const o of [byDoor.office, byDoor.private, byDoor.armoury]) {
    for (const sign of [-1, 1]) {
      const { s, field } = scenario();
      const door = s.leaves[o.id];
      door.released = true;
      door.open = sign * 0.0055;
      door.goal = sign;
      field.nav.refresh();
      const point = (depth: number, along = 0) => o.side ?
        spot(o.x + sign * depth, o.z + along) : spot(o.x + along, o.z - sign * depth);
      const guard = { ...mobile(0, 0), ...point(0.434, 0.53) };
      const cadet = { ...mobile(0, 0), ...point(-0.49) };
      const inside = point(-3.2), outside = point(3.2);
      for (let i = 0; i < 480; i++) {
        if (swingDoors(1 / 120, s.leaves, [guard, cadet])) field.nav.refresh();
        if (i % 6 === 0) {
          travel(guard, inside, 2.9, 0.05, field, { officer: true });
          travel(cadet, outside, 6.57, 0.05, field);
        }
        assert.ok(openFloor(guard.x, guard.z, s.leaves, 0.285));
        assert.ok(openFloor(cadet.x, cadet.z, s.leaves, 0.285));
      }
      assert.equal(door.open, sign);
      assert.ok(distance(guard, inside) < 0.5);
      assert.ok(distance(cadet, outside) < 0.5);
    }
  }
});

test('An occupied threshold stops the door without moving the player and allows reversal', () => {
  const { s } = scenario();
  const p = entrant(0, -104.91);
  const door = s.leaves.office;
  door.goal = -1;
  for (let i = 0; i < 120; i++) swingDoors(1 / 120, s.leaves, [p]);
  assert.ok(door.open > -1 && door.open < 0);
  assert.ok(openFloor(p.x, p.z, s.leaves));
  door.goal = 0;
  for (let i = 0; i < 120; i++) swingDoors(1 / 120, s.leaves, [p]);
  assert.equal(door.open, 0);
  assert.deepEqual(p, entrant(0, -104.91));
});

test('Even an officer has to wait for ice on an unlocked latch to thaw', () => {
  const { s, field } = scenario();
  const door = s.leaves.office;
  door.released = true;
  door.frozen = 2;
  field.nav.refresh();
  const guard = mobile(0, -105.05);
  const destination = spot(0, -110);
  for (let i = 0; i < 100; i++) {
    travel(guard, destination, 2.9, 0.05, field, { officer: true });
    if (door.frozen > 0) assert.equal(door.goal, 0);
    if (swingDoors(0.05, s.leaves, [guard])) field.nav.refresh();
  }
  assert.equal(door.open, 1);
  assert.ok(distance(guard, destination) < 0.5);
});

test('Every watch circuit runs in both directions without a wall collision', () => {
  for (const seed of [8, 11]) {
    const { s, field, run } = scenario();
    s.guards = watch(seed, true);
    s.player = entrant();
    const all = s.guards.map(g => new Set([g.waypoint]));
    for (let i = 0; i < 210; i++) {
      run(1);
      for (const [j, g] of s.guards.entries()) {
        all[j].add(g.waypoint);
        assert.ok(openFloor(g.x, g.z, s.leaves, 0.28), g.name);
      }
    }
    for (const [i, g] of s.guards.entries()) {
      assert.equal(all[i].size, g.patrol.length, JSON.stringify([g.name, g.waypoint, g.x, g.z, g.path]));
      assert.ok(Number.isFinite(heading(g, s.player)));
    }
    assert.ok(field.nav.version >= 1);
  }
});
